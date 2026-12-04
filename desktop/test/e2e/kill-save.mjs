// SPDX-License-Identifier: AGPL-3.0-or-later
// End to end, before a release: a game saved, the app killed hard mid-write, the save opens (phase 1's exit test).
// Not part of npm test. Run from the repository, with Electron's own files (nothing is downloaded):
//   node desktop/test/e2e/kill-save.mjs --electron <Electron's dist folder> [--rounds 30] [--work <empty scratch folder>]
// It builds the app into the work folder (a temp folder if left out) and starts it on its own profile
// (--user-data-dir) with a free --remote-debugging-port between 20000 and 40000, read with Node's WebSocket.
// A hard kill is taskkill /F /T on the app's process tree (as Task Manager or a power cut would end it), at a random
// moment 0 to 300 ms after the page starts the call. taskkill itself takes about half a second to land, so it is
// started that long ahead (measured as it goes); the log gives when the app's main process really ended, which can be
// a little before the call. The next start must come up normally, and:
//   overwrite: a ~1.9 MB save written over a small one (A): the save is exactly A or exactly the new one (B).
//   new:       a ~1.9 MB save under a new name: absent, or exactly B.
//   remove:    saves.remove: the save is whole, either in its folder or in the bin, once.
// Never in saves.list: a temp file. The file on disk and bridge.saves.read are both checked.
// Prints a tally (before the temp file, temp file written but not renamed, after the rename) and exits 1 on the
// first bad result, keeping the work folder. When all pass, the work folder is deleted.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NAME } from "../../tools/build.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const START = "overture://app/site/home.html";
const SHIPPED_TITLE = readFileSync(path.join(ROOT, "site", "home.html"), "utf8").match(/<title>([^<]*)<\/title>/)[1];
const KIND = "story", MAIN = "kill-test";
const TEMP = /^\..*\.tmp$/;
const WHEN = { before: "before the temp file", during: "temp file not renamed", after: "after the rename" };

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const say = (s) => console.log(s);
function check(ok, what) { if (!ok) throw new Error(`FAILED: ${what}`); }

// A story save, the same every time for a seed. Run here and in the page (passed as its source), so both sides
// know the exact text JSON.stringify makes of it. big: about 1.9 MB of turns, under the 2 MB cap.
function makeSave(seed, big) {
  let x = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x; };
  const words = ["the", "river", "court", "grain", "envoy", "winter", "border", "oath", "harbour", "salt", "crown", "ledger"];
  const line = (n) => { const w = []; for (let i = 0; i < n; i++) w.push(words[rnd() % words.length]); return w.join(" "); };
  const turns = [], count = big ? 2600 : 4;
  for (let t = 0; t < count; t++) turns.push({ turn: t + 1, year: 1400 + t, text: line(big ? 120 : 12), roll: rnd() % 1000 });
  return { format: "story", rules: 1, seed, title: `Kill test ${seed}`, country: "Venice", turns };
}
// FNV-1a over a string, to compare 2 MB in the page without sending it back.
function hash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; }
const text = (seed, big) => JSON.stringify(makeSave(seed, big));

const isFree = (port) => new Promise((ok) => {
  const s = createServer().once("error", () => ok(false)).listen(port, "127.0.0.1", () => s.close(() => ok(true)));
});
async function pickPort() {
  for (;;) { const p = 20000 + Math.floor(Math.random() * 20001); if (await isFree(p)) return p; }
}

/** A DevTools connection over Node's WebSocket. */
async function connect(url) {
  const ws = new WebSocket(url), waiting = new Map();
  let next = 0;
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d); waiting.delete(d.id); };
  const call = (method, params = {}) => new Promise((ok) => { const id = ++next; waiting.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => {
    const r = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(`page: ${r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text}`);
    return r.result?.result?.value;
  };
  return { call, evaluate, close: () => { try { ws.close(); } catch { /* closed */ } } };
}

/** Starts the app on the profile and waits for its home page with the bridge. Answers { child, page, browser, pids }. */
async function start(exe, profile) {
  const port = await pickPort();
  const child = spawn(exe, [`--user-data-dir=${profile}`, `--remote-debugging-port=${port}`], { stdio: "ignore" });
  const gone = new Promise((ok) => child.once("exit", () => ok(performance.now())));
  const at = `http://127.0.0.1:${port}`;
  let page = null;
  for (let i = 0; i < 300 && !page; i++) {
    await sleep(100);
    try {
      const t = (await (await fetch(`${at}/json/list`)).json()).find((p) => p.type === "page" && p.url.startsWith("overture://app/"));
      if (!t) continue;
      const c = await connect(t.webSocketDebuggerUrl);
      const up = await c.evaluate("document.readyState === 'complete' && !!window.bridge").catch(() => false);
      if (up) page = c; else c.close();
    } catch { /* not up yet */ }
  }
  if (!page) { kill({ child }); await gone; throw new Error("FAILED: the app did not come up in 30 seconds"); }
  const { webSocketDebuggerUrl } = await (await fetch(`${at}/json/version`)).json();
  const browser = await connect(webSocketDebuggerUrl);
  const pids = ((await browser.call("SystemInfo.getProcessInfo")).result?.processInfo ?? []).map((p) => p.id);
  browser.close();
  await page.evaluate(`window.__mk = ${makeSave}; window.__h = ${hash}; 1`);
  return { child, gone, page, pids };
}

/** Ends the app's whole process tree at once, then any of its processes that outlived that. */
function kill(app) {
  try { execFileSync("taskkill", ["/F", "/T", "/PID", String(app.child.pid)], { stdio: "ignore" }); } catch { /* gone already */ }
}
/** The same without waiting: answers when taskkill was started. Its own start takes a while (lag, measured). */
function killSoon(app) {
  const t = performance.now();
  spawn("taskkill", ["/F", "/T", "/PID", String(app.child.pid)], { stdio: "ignore" }).on("error", () => {});
  return t;
}
async function reap(app) {
  app.page?.close();
  await app.gone;
  for (const id of app.pids ?? []) {
    let row = "";
    try { row = execFileSync("tasklist", ["/FI", `PID eq ${id}`, "/FO", "CSV", "/NH"], { encoding: "utf8" }); } catch { /* none */ }
    if (row.includes(`"${NAME}.exe"`)) { try { execFileSync("taskkill", ["/F", "/PID", String(id)], { stdio: "ignore" }); } catch { /* gone */ } }
  }
  await sleep(300); // let the profile's files go
}

const tempsIn = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => TEMP.test(f)) : []);
const fileOf = (dir, name) => path.join(dir, `${name}.json`);
const readText = (f) => (existsSync(f) ? readFileSync(f, "utf8") : null);

/** The page comes up normally, and saves.list holds no temp file. */
async function pageIsWell(app) {
  // the address without the launcher's place hash (#home), and the title of the page as served (the launcher sets
  // document.title to the place it shows, so that is not it)
  const seen = await app.page.evaluate("(async () => ({ href: location.href.split('#')[0], title: await fetch(location.href).then((r) => r.text()).then((t) => t.split('<title>')[1]?.split('<')[0] ?? null), info: (await bridge.info()).kind, list: (await bridge.saves.list('story')).map((s) => s.id) }))()");
  check(seen.href === START && seen.title === SHIPPED_TITLE && seen.info === "desktop", `the page starts normally (${JSON.stringify({ href: seen.href, title: seen.title })})`);
  check(seen.list.every((id) => /^story\/[A-Za-z0-9-]{1,64}\.json$/.test(id)), `saves.list holds only saves (${seen.list.filter((id) => /tmp/.test(id)).join(", ")})`);
  return seen.list;
}

/** What bridge.saves.read answers for an id: "A", "B", "missing" or what went wrong. */
async function readAs(app, id, a, b) {
  return app.page.evaluate(`(async () => {
    const r = await bridge.saves.read(${JSON.stringify(id)});
    if (r && r.error) return r.error === "not found" ? "missing" : "error: " + r.error;
    const h = window.__h(JSON.stringify(r));
    return h === ${hash(a)} ? "A" : ${b === null ? "false" : `h === ${hash(b)}`} ? "B" : "other";
  })()`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  const electron = arg("--electron");
  if (!electron) { console.error("needs --electron <Electron's dist folder>"); process.exit(2); }
  const rounds = Math.max(30, Number(arg("--rounds")) || 30), extra = Math.max(10, Math.round(rounds / 3));
  const work = path.resolve(arg("--work") ?? mkdtempSync(path.join(os.tmpdir(), "overture-kill-")));
  const tally = {}, count = (k, when) => { tally[k] ??= { before: 0, during: 0, after: 0 }; tally[k][when]++; };
  let app = null;
  try {
    const build = path.join(work, "build");
    execFileSync(process.execPath, [path.join(ROOT, "desktop", "tools", "build.mjs"), "--out", build, "--electron", path.resolve(electron)], { stdio: "inherit" });
    const exe = path.join(build, `${NAME}.exe`), profile = path.join(work, "profile");
    const dir = path.join(profile, "saves", KIND), bin = path.join(profile, "bin", "saves", KIND);
    const A = text(1, false);

    // First start: a known save (A), written and read back. Then how long a big write takes here.
    app = await start(exe, profile);
    await pageIsWell(app);
    const first = await app.page.evaluate(`bridge.saves.write("story", ${JSON.stringify(MAIN)}, window.__mk(1, false))`);
    check(first.id === `story/${MAIN}.json`, "the first save is written");
    check(await readAs(app, first.id, A, null) === "A" && readText(fileOf(dir, MAIN)) === A, "the first save reads back as A");
    const took = await app.page.evaluate(`(async () => { const d = window.__mk(999, true), t = performance.now(); await bridge.saves.write("story", "kill-timing", d); return performance.now() - t; })()`);
    const bigLen = Buffer.byteLength(text(999, true));
    say(`A big save is ${(bigLen / 1048576).toFixed(2)} MB; writing one takes ${took.toFixed(0)} ms here.`);
    check(bigLen < 2 * 1024 * 1024 && bigLen > 1.8 * 1024 * 1024, "the big save is near the 2 MB cap");
    await app.page.evaluate(`bridge.saves.remove("story/kill-timing.json")`);

    // Each case: set it up, start the call, kill at a random moment, start again, then judge what is on disk.
    const cases = [
      ...Array.from({ length: rounds }, (_, i) => ({ k: "overwrite", seed: 100 + i })),
      ...Array.from({ length: extra }, (_, i) => ({ k: "new", seed: 500 + i })),
      ...Array.from({ length: extra }, (_, i) => ({ k: "remove", seed: 800 + i })),
    ];
    let n = 0, lag = 450; // ms from starting taskkill to the app's end, kept up to date
    for (const c of cases) {
      n++;
      // Half the kills anywhere in 0 to 300 ms; half within the time a write takes, to land on it more often.
      const delay = Math.round(Math.random() * (n % 2 ? 300 : Math.min(300, took + 20)));
      const name = c.k === "overwrite" ? MAIN : `kill-${c.k}-${c.seed}`, id = `story/${name}.json`;
      const B = c.k === "remove" ? null : text(c.seed, true), Ai = c.k === "remove" ? text(c.seed, false) : A;
      if (c.k === "overwrite") await app.page.evaluate(`bridge.saves.write("story", ${JSON.stringify(MAIN)}, window.__mk(1, false))`);
      if (c.k === "remove") await app.page.evaluate(`bridge.saves.write("story", ${JSON.stringify(name)}, window.__mk(${c.seed}, false))`);
      if (c.k !== "remove") await app.page.evaluate(`window.__B = window.__mk(${c.seed}, true); 1`);
      const tempsBefore = new Set(tempsIn(dir));
      const call = c.k === "remove" ? `bridge.saves.remove(${JSON.stringify(id)})` : `bridge.saves.write("story", ${JSON.stringify(name)}, window.__B)`;
      // The app dies about lag ms after taskkill starts, so taskkill starts at (call + delay - lag): before the call
      // when the delay is shorter than the lag. "killed" is when the app's main process ended, after the call.
      let k = null;
      if (delay < lag) { k = killSoon(app); await sleep(lag - delay); }
      const t0 = performance.now();
      await Promise.race([app.page.evaluate(`${call}; 1`).catch(() => {}), app.gone]); // the page may die first
      if (k === null) { await sleep(Math.max(0, delay - lag - (performance.now() - t0))); k = killSoon(app); }
      const died = await app.gone;
      const at = died - t0;
      lag = Math.round(lag * 0.7 + (died - k) * 0.3);
      await reap(app);
      app = null;

      const newTemps = tempsIn(dir).filter((f) => !tempsBefore.has(f));
      const onDisk = readText(fileOf(dir, name));
      const binned = existsSync(bin) ? readdirSync(bin).filter((f) => f.endsWith(`-${name}.json`)) : [];
      app = await start(exe, profile);
      const list = await pageIsWell(app);
      const read = await readAs(app, id, Ai, B);
      let when, what;
      if (c.k === "remove") {
        const inBin = binned.map((f) => readText(path.join(bin, f)));
        check(binned.length + (onDisk === null ? 0 : 1) === 1, `${c.k} ${n}: the save is in one place (${onDisk === null ? "not in its folder" : "in its folder"}, ${binned.length} in the bin)`);
        check(onDisk === null ? inBin[0] === Ai : onDisk === Ai, `${c.k} ${n}: the save is whole`);
        check(read === (onDisk === null ? "missing" : "A"), `${c.k} ${n}: saves.read agrees (${read})`);
        when = onDisk === null ? "after" : "before";
        what = onDisk === null ? "in the bin" : "in its folder";
      } else {
        const sizes = newTemps.map((f) => statSync(path.join(dir, f)).size);
        if (c.k === "overwrite") check(onDisk === Ai || onDisk === B, `${c.k} ${n}: the save is exactly A or exactly B (${onDisk === null ? "missing" : `${onDisk.length} chars, other`})`);
        else check(onDisk === null || onDisk === B, `${c.k} ${n}: the save is absent or exactly B (${onDisk === null ? "absent" : `${onDisk.length} chars, other`})`);
        const want = onDisk === null ? "missing" : onDisk === B ? "B" : "A";
        check(read === want, `${c.k} ${n}: saves.read answers ${want} (${read})`);
        check(!list.includes(id) === (onDisk === null), `${c.k} ${n}: saves.list agrees with the folder`);
        when = onDisk === B ? "after" : newTemps.length ? "during" : "before";
        what = `${want}${newTemps.length ? `, temp ${sizes.join("+")} bytes` : ""}`;
      }
      count(c.k, when);
      say(`  ${c.k} ${n}: ended ${at.toFixed(0)} ms after the call (aimed ${delay}, taskkill lag ${lag}): ${what}; ${WHEN[when]}`);
    }

    // After all of it: the first save still opens, and the stray temp files are only ever on disk.
    say(`Stray temp files left on disk (never listed): ${tempsIn(dir).length}`);
    say("Tally (kills landing before the temp file, with the temp file not yet renamed, after the rename):");
    for (const [k, t] of Object.entries(tally)) say(`  ${k}: ${t.before} before, ${t.during} during, ${t.after} after`);
    say("All checks passed.");
    kill(app); await reap(app); app = null;
    rmSync(work, { recursive: true, force: true });
  } catch (err) {
    console.error(err.message);
    if (app) { kill(app); await reap(app).catch(() => {}); }
    say(`Tally so far: ${JSON.stringify(tally)}`);
    writeFileSync(path.join(work, "failed.txt"), `${err.stack}\n`);
    console.error(`Work folder kept: ${work}`);
    process.exit(1);
  }
}
