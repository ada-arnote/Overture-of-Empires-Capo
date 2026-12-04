// SPDX-License-Identifier: AGPL-3.0-or-later
// End to end, before a release: updates installed into a real build of the desktop app, started for real.
// Not part of npm test. Run from the repository, with Electron's own files (nothing is downloaded):
//   node desktop/test/e2e/update-start.mjs --electron <Electron's dist folder> [--work <empty scratch folder>]
// It builds the app into the work folder (a temp folder if left out) and changes only that copy: the update keys
// become one throwaway key, and About's box is written to a file instead of shown (its Close answer, never a yes).
// Each run of the app uses its own profile (--user-data-dir) and a free --remote-debugging-port, read with Node's
// WebSocket. Updates are installed with the depot's install(), from local packs signed with the throwaway key.
// Checks:
//   good:    an update whose home.html title differs is served, a good start is recorded, About names it; twice.
//   missing: an update without site/home.html is never served (the app's own copy from start 1); start 3 marks it bad and
//            says so; current is { version: null, bad: [it] }; it is not installed again; a newer one is, and served.
//   corrupt: the same, with home.html changed on disk after the install (same size, other bytes).
// Exits 1 on the first check that fails. The work folder is kept, to look at.
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NAME, packFiles, signPack } from "../../tools/build.mjs";
import { makeKeys } from "../../depot/tools/sign.mjs";
import { install } from "../../depot/stage.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const SHELL = JSON.parse(readFileSync(path.join(ROOT, "desktop", "package.json"), "utf8")).version;
const SHIPPED = readFileSync(path.join(ROOT, "site", "config.js"), "utf8").match(/VERSION = "([^"]+)"/)[1];
const SHIPPED_TITLE = readFileSync(path.join(ROOT, "site", "home.html"), "utf8").match(/<title>([^<]*)<\/title>/)[1];
const START = "overture://app/site/home.html";
export const titleOf = (v) => `Home ${v} (e2e update)`;

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const say = (s) => console.log(s);
export function check(ok, what) {
  if (!ok) throw new Error(`FAILED: ${what}`);
  say(`  ok: ${what}`);
}

/** Build the app into work/build, and change that copy only: the throwaway key, and About written to a file. */
export async function prepare(work, electron) {
  const build = path.join(work, "build");
  execFileSync(process.execPath, [path.join(ROOT, "desktop", "tools", "build.mjs"), "--out", build, "--electron", electron], { stdio: "inherit" });
  const pub = await makeKeys(path.join(work, "key.pem"));
  const app = path.join(build, "resources", "app", "desktop");
  writeFileSync(path.join(app, "keys", "update-keys.js"), `export const UPDATE_KEYS = Object.freeze([${JSON.stringify(pub)}]);\n`);
  const main = path.join(app, "main.js");
  let src = readFileSync(main, "utf8");
  const at = 'import { loadTokens, makeBridge } from "../tools/capo-mcp.mjs";\n';
  const after = ".then(() => updates.check());";
  if (!src.includes(at) || !src.includes(after)) throw new Error("main.js changed: the e2e hooks no longer fit");
  src = src.replace(at, at + 'import { appendFileSync as e2eWrite } from "node:fs";\n'
    + "const E2E = process.env.OVERTURE_E2E_OUT;\n"
    + "if (E2E) dialog.showMessageBox = async (_w, o) => { e2eWrite(E2E, JSON.stringify({ title: o.title, detail: o.detail }) + \"\\n\"); return { response: o.cancelId ?? 0 }; };\n");
  src = src.replace(after, ".then(() => updates.check()).then(() => { if (E2E) showAbout(); });");
  writeFileSync(main, src);
  return { exe: path.join(build, `${NAME}.exe`), key: { pem: readFileSync(path.join(work, "key.pem"), "utf8"), pub } };
}

/** A signed pack of the game as version v, its home.html titled titleOf(v). change(dir) may break it before signing. */
export async function pack(work, key, v, change = () => {}) {
  const out = path.join(work, "packs", v), dir = path.join(out, "game");
  packFiles(ROOT, dir);
  const edit = (f, from, to) => { const p = path.join(dir, f), s = readFileSync(p, "utf8"); if (!from.test(s)) throw new Error(`${f}: no match`); writeFileSync(p, s.replace(from, to)); };
  edit("site/config.js", /export const VERSION = "[^"]+";/, `export const VERSION = "${v}";`);
  edit("site/home.html", /<title>[^<]*<\/title>/, `<title>${titleOf(v)}</title>`);
  await change(dir);
  return (await signPack(dir, out, { version: v, minShell: SHELL, key })).channel;
}

/** Install a pack into a profile's depot, as the app's update does (depot/stage.js install). */
export async function installPack(profile, channel, pub) {
  const r = (f) => readFile(path.join(channel, f));
  return install(path.join(profile, "depot"), {
    headBytes: await r("head.json"), sigBytes: await r("head.json.sig"), manifestBytes: await r("manifest.json"),
    keys: [pub], channel: "stable", shell: SHELL, fetchChunk: (e, i) => r(path.join("chunks", e.chunks[i])),
  });
}

export const current = (profile) => {
  try { return JSON.parse(readFileSync(path.join(profile, "depot", "current"), "utf8")); } catch { return null; }
};

/** A port from 20000 to 40000 that nothing listens on now, picked at random (other runs may use the ports near it). */
async function freePort() {
  for (let i = 0; i < 50; i++) {
    const port = 20000 + Math.floor(Math.random() * 20001);
    const free = await new Promise((ok) => { const s = createServer().once("error", () => ok(false)).listen(port, "127.0.0.1", () => s.close(() => ok(true))); });
    if (free) return port;
  }
  throw new Error("no free port from 20000 to 40000");
}

/** One DevTools call over Node's WebSocket. */
async function cdp(url, method, params = {}) {
  const ws = new WebSocket(url);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  try {
    return await new Promise((ok) => {
      ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) ok(d); };
      ws.send(JSON.stringify({ id: 1, method, params }));
    });
  } finally { ws.close(); }
}

/**
 * Start the app once on a profile, wait until it is up and About has been written (after the start is counted and
 * the update check has run), read the page, then stop it. Answers { href, title, about, status, current }.
 */
export async function run(exe, profile) {
  const port = await freePort(), out = path.join(profile, `about-${Date.now()}.jsonl`);
  const child = spawn(exe, [`--user-data-dir=${profile}`, `--remote-debugging-port=${port}`], {
    env: { ...process.env, OVERTURE_E2E_OUT: out }, stdio: "ignore",
  });
  const gone = new Promise((ok) => child.once("exit", ok));
  let helpers = [];
  try {
    let about = null;
    for (let i = 0; i < 300 && !about; i++) {
      await sleep(100);
      if (existsSync(out)) about = JSON.parse(readFileSync(out, "utf8").split("\n")[0]);
    }
    if (!about) throw new Error("the app did not come up in 30 seconds");
    const at = `http://127.0.0.1:${port}`;
    // The app's own processes, so a helper that outlives the tree kill is stopped too.
    const { webSocketDebuggerUrl: browser } = await (await fetch(`${at}/json/version`)).json();
    helpers = ((await cdp(browser, "SystemInfo.getProcessInfo")).result?.processInfo ?? []).map((p) => p.id);
    const page = (await (await fetch(`${at}/json/list`)).json()).find((t) => t.type === "page" && t.url.startsWith("overture://app/"));
    if (!page) throw new Error("no app page to read");
    // the title as served: the launcher sets document.title to the place it shows, so that is not it
    const expression = "(async () => ({ href: location.href, title: await fetch(location.href).then((r) => r.text()).then((t) => t.split('<title>')[1]?.split('<')[0] ?? null).catch(() => null), status: window.bridge ? await window.bridge.update.status() : null }))()";
    const seen = (await cdp(page.webSocketDebuggerUrl, "Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
    return { ...seen, about, current: current(profile) };
  } finally {
    try { execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" }); } catch { /* gone already, or part of the tree was */ }
    await gone;
    for (const id of helpers) { try { process.kill(id); } catch { /* gone already */ } }
    await sleep(500); // let the profile's files go
  }
}

const versionLine = (about) => about.detail.split("\n")[0];
const fromUpdate = (v) => `Version ${v}, from an update. The app came with ${SHIPPED}.`;

async function good(exe, work, key) {
  say("good: an update whose home page differs");
  const profile = path.join(work, "ud-good"), v = "50.0.0";
  check((await installPack(profile, await pack(work, key, v), key.pub)).ok, `${v} installs`);
  for (const n of [1, 2]) {
    const r = await run(exe, profile);
    say(`  start ${n}: ${JSON.stringify({ title: r.title, current: r.current })}`);
    check(r.href.split("#")[0] === START && r.title === titleOf(v), `start ${n}: START is served from ${v}`);
    check(r.current.version === v && r.current.tries === 0 && r.current.bad.length === 0, `start ${n}: a good start is recorded (tries 0, nothing bad)`);
    check(versionLine(r.about).startsWith(fromUpdate(v)), `start ${n}: About says "${fromUpdate(v)}"`);
    check(!/did not start/.test(r.about.detail), `start ${n}: no fallback`);
  }
}

// atOnce: the version lacks a page the shell opens by name, so it is never served: the app's own copy from start 1.
async function broken(exe, work, key, name, v, newer, change, damage = () => {}, atOnce = false) {
  say(`${name}: an update that never starts well, then a newer good one`);
  const profile = path.join(work, `ud-${name}`);
  check((await installPack(profile, await pack(work, key, v, change), key.pub)).ok, `${v} installs`);
  damage(path.join(profile, "depot", "versions", v));
  for (const n of [1, 2]) {
    const r = await run(exe, profile);
    say(`  start ${n}: ${JSON.stringify({ title: r.title, current: r.current })}`);
    if (atOnce) check(r.title === SHIPPED_TITLE, `start ${n}: ${v} is not served; the app's own copy is`);
    else check(r.title !== titleOf(v) && r.title !== SHIPPED_TITLE, `start ${n}: the broken home page is hit`);
    check(r.current.version === v && r.current.tries === n, `start ${n}: counted, not good (tries ${n})`);
  }
  const r = await run(exe, profile);
  const words = `The update to version ${v} did not start twice, so the app went back to its own copy.`;
  say(`  start 3: ${JSON.stringify({ title: r.title, current: r.current })}`);
  check(r.title === SHIPPED_TITLE, "start 3: the shipped home page is served");
  check(r.current.version === null && JSON.stringify(r.current.bad) === JSON.stringify([v]) && typeof r.current.issued === "string", `start 3: current is { version: null, bad: [${v}], issued }`);
  check(r.about.detail.includes(words) && r.status?.why.includes(words), `start 3: About and update.status say "${words}"`);
  check(versionLine(r.about).startsWith(`Version ${SHIPPED}.`), `start 3: About names the shipped ${SHIPPED}`);
  const again = await installPack(profile, path.join(work, "packs", v, "channel"), key.pub);
  check(!again.ok && /failed to start twice/.test(again.why), `${v} is not installed again`);
  check((await installPack(profile, await pack(work, key, newer), key.pub)).ok, `the newer ${newer} installs`);
  const s = await run(exe, profile);
  say(`  start 4: ${JSON.stringify({ title: s.title, current: s.current })}`);
  check(s.title === titleOf(newer) && s.current.version === newer && s.current.tries === 0, `start 4: ${newer} is served and starts well`);
  check(versionLine(s.about).startsWith(fromUpdate(newer)), `start 4: About names ${newer}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  const electron = arg("--electron");
  if (!electron) { console.error("needs --electron <Electron's dist folder>"); process.exit(2); }
  const work = path.resolve(arg("--work") ?? mkdtempSync(path.join(os.tmpdir(), "overture-e2e-")));
  try {
    const { exe, key } = await prepare(work, path.resolve(electron));
    await good(exe, work, key);
    await broken(exe, work, key, "missing", "60.0.0", "61.0.0", (dir) => rmSync(path.join(dir, "site", "home.html")), () => {}, true);
    await broken(exe, work, key, "corrupt", "70.0.0", "71.0.0", () => {}, (dir) => {
      const f = path.join(dir, "site", "home.html"), b = readFileSync(f);
      b[b.length - 2] ^= 1; // same size, other bytes: chooseGame takes it, the manifest check refuses it as served
      writeFileSync(f, b);
    });
    say(`All checks passed. Work folder: ${work}`);
  } catch (err) {
    console.error(err.message);
    appendFileSync(path.join(work, "failed.txt"), `${err.stack}\n`);
    console.error(`Work folder: ${work}`);
    process.exit(1);
  }
}
