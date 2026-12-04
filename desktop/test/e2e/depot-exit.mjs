// SPDX-License-Identifier: AGPL-3.0-or-later
// Phase 2's exit test, end to end: the depot and the first asset packs, in a real build of the desktop app.
// Not part of npm test. Run from the repository, with Electron's own files (nothing is downloaded):
//   node desktop/test/e2e/depot-exit.mjs --electron <Electron's dist folder> [--work <empty scratch folder>]
// It builds the app into the work folder (a temp folder if left out) as update-start.mjs does, and changes only that
// copy: one throwaway key, About written to a file, and the pack and update addresses pointed at a fake channel this
// script serves on 127.0.0.1 (a random free port from 20000 to 40000). Each start uses its own profile.
// Checks:
//   (a) a test pack downloads through bridge.packs.get, with progress, and its files are served to the page (fetch and
//       an <img>), checked against the manifest; it is still served after a restart; remove takes it away.
//   (b) a pack with one damaged chunk is refused with a plain reason, and nothing is installed.
//   (c) a game update that never starts well is rolled back after two failed starts (update-start.mjs has the rest).
//   (d) an update head with a wrong signature is refused with a reason, and nothing changes.
//   (e) the launcher's Packs and updates place, by keyboard: the channel's offer is listed, Download shows progress and
//       lands on "installed", a damaged pack is refused in plain words, and Remove asks in the page before it removes.
// Exits 1 on the first check that fails. The work folder is kept, to look at.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer as httpServer } from "node:http";
import { createServer as netServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, current, installPack, pack, prepare, titleOf } from "./update-start.mjs";
import { signAssetPack, signPack } from "../../tools/build.mjs";
import { makeKeys } from "../../depot/tools/sign.mjs";
import { CHUNK } from "../../depot/verify.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const SHELL = JSON.parse(readFileSync(path.join(ROOT, "desktop", "package.json"), "utf8")).version;
const SHIPPED_TITLE = readFileSync(path.join(ROOT, "site", "home.html"), "utf8").match(/<title>([^<]*)<\/title>/)[1];
const PICTURE = path.join(ROOT, "site", "textures", "walnut.webp");
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const say = (s) => console.log(s);
const hash = (b) => createHash("sha256").update(b).digest("hex");
/** What the scratch copy's channel offers (packs.js PACK_LIST), for (e). */
const OFFERED = [{ id: "e2e-art", name: "Test art" }, { id: "e2e-bad", name: "Damaged test pack" }];

/** A port from 20000 to 40000 that nothing listens on now. */
async function freePort() {
  for (let n = 0; n < 50; n++) {
    const port = 20000 + Math.floor(Math.random() * 20001);
    const free = await new Promise((ok) => { const s = netServer().once("error", () => ok(false)).listen(port, "127.0.0.1", () => s.close(() => ok(true))); });
    if (free) return port;
  }
  throw new Error("no free port from 20000 to 40000");
}

/** The fake channel: serves work/channel on 127.0.0.1. */
async function serveChannel(dir) {
  const server = httpServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, "http://x").pathname).split("/").filter(Boolean);
    const f = path.join(dir, ...rel);
    if (rel.some((p) => p === ".." || p.startsWith(".")) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": "application/octet-stream" });
    res.end(readFileSync(f));
  });
  for (let n = 0; ; n++) {
    const port = await freePort();
    const ok = await new Promise((done) => server.once("error", () => done(false)).listen(port, "127.0.0.1", () => done(true)));
    if (ok) return { server, base: `http://127.0.0.1:${port}/` };
    if (n > 5) throw new Error("the fake channel found no port");
  }
}

/** On top of update-start.mjs's prepare: the scratch copy's pack and update addresses go to the fake channel. */
function aim(work) {
  const app = path.join(work, "build", "resources", "app", "desktop");
  const edit = (f, from, to) => {
    const p = path.join(app, f), s = readFileSync(p, "utf8");
    if (!s.includes(from)) throw new Error(`${f} changed: the e2e hook "${from.slice(0, 40)}" no longer fits`);
    writeFileSync(p, s.replace(from, to));
  };
  edit("packs.js", 'export const PACKS_URL = "";', 'export const PACKS_URL = "https://packs.e2e.invalid/";');
  edit("packs.js", "export const PACK_LIST = Object.freeze([]);", `export const PACK_LIST = Object.freeze(${JSON.stringify(OFFERED)});`);
  edit("updates.js", 'export const CHANNEL_URL = "";', 'export const CHANNEL_URL = "https://updates.e2e.invalid/";');
  edit("main.js", "const E2E = process.env.OVERTURE_E2E_OUT;\n", "const E2E = process.env.OVERTURE_E2E_OUT;\n"
    + "const e2eFetch = (u, o) => globalThis.fetch(String(u).replace(/^https:\\/\\/(packs|updates)\\.e2e\\.invalid\\//, (_m, k) => `${process.env.OVERTURE_E2E_CHANNEL}${k}/`), o);\n");
  edit("main.js", "shipped: VERSION, fetch: globalThis.fetch });", "shipped: VERSION, fetch: e2eFetch });");
  edit("main.js", "shell: app.getVersion(), fetch: globalThis.fetch });\n", "shell: app.getVersion(), fetch: e2eFetch });\n");
}

/** Copy a signed channel folder to where the fake channel serves it. */
function publish(from, to) {
  rmSync(to, { recursive: true, force: true });
  mkdirSync(path.dirname(to), { recursive: true });
  cpSync(from, to, { recursive: true });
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
 * Start the app on a profile and wait until About is written (the start counted, the update check done). Then each of
 * steps(evaluate) runs; evaluate(js) runs an async expression in the page and answers its value. The app is stopped after.
 */
async function withApp(exe, profile, channel, steps = async () => {}) {
  const port = await freePort(), out = path.join(profile, `about-${Date.now()}.jsonl`);
  mkdirSync(profile, { recursive: true });
  const child = spawn(exe, [`--user-data-dir=${profile}`, `--remote-debugging-port=${port}`], {
    env: { ...process.env, OVERTURE_E2E_OUT: out, OVERTURE_E2E_CHANNEL: channel }, stdio: "ignore",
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
    const { webSocketDebuggerUrl: browser } = await (await fetch(`${at}/json/version`)).json();
    helpers = ((await cdp(browser, "SystemInfo.getProcessInfo")).result?.processInfo ?? []).map((p) => p.id);
    const page = (await (await fetch(`${at}/json/list`)).json()).find((t) => t.type === "page" && t.url.startsWith("overture://app/"));
    if (!page) throw new Error("no app page to read");
    const evaluate = async (js) => {
      const r = await cdp(page.webSocketDebuggerUrl, "Runtime.evaluate", { expression: `(async () => (${js}))()`, awaitPromise: true, returnByValue: true });
      if (r.result?.exceptionDetails) throw new Error(`in the page: ${r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text}`);
      return r.result?.result?.value;
    };
    // the title of the home page as served (the launcher sets document.title to the place it shows, so that is not it)
    const title = await evaluate(`fetch(location.href).then((r) => r.text()).then((t) => t.split("<title>")[1]?.split("<")[0] ?? null)`);
    /** A key pressed in the page, as the keyboard would: down, then up. */
    const press = async (key, shift = false) => {
      const code = { Enter: 13, Tab: 9, Escape: 27 }[key];
      for (const type of ["keyDown", "keyUp"]) await cdp(page.webSocketDebuggerUrl, "Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code, modifiers: shift ? 8 : 0, ...(key === "Enter" && type === "keyDown" ? { text: "\r" } : {}) });
    };
    return await steps(evaluate, { about, title, press });
  } finally {
    try { execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" }); } catch { /* gone already */ }
    await gone;
    for (const id of helpers) { try { process.kill(id); } catch { /* gone already */ } }
    await sleep(500);
  }
}

// What the page does to read a pack file: fetch it and hash it, and show it in an <img>.
const readFile = (id, p) => `(async () => {
  const url = bridge.packs.url(${JSON.stringify(id)}, ${JSON.stringify(p)});
  const r = await fetch(url);
  const sha = r.ok ? [...new Uint8Array(await crypto.subtle.digest("SHA-256", await r.arrayBuffer()))].map((b) => b.toString(16).padStart(2, "0")).join("") : null;
  const width = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.naturalWidth); i.onerror = () => ok(-1); i.src = url; });
  return { url, status: r.status, type: r.headers.get("content-type"), sha, width };
})()`;

async function packs(exe, work, key, channel, base) {
  say("(a) a test pack downloads and its files are served to the page");
  const src = path.join(work, "pack-src"), big = Buffer.alloc(CHUNK * 2 + 4321);
  for (let i = 0; i < big.length; i++) big[i] = (i * 7 + (i >> 22) * 13) & 0xff; // three chunks, each different
  mkdirSync(path.join(src, "img"), { recursive: true }); mkdirSync(path.join(src, "models"), { recursive: true });
  copyFileSync(PICTURE, path.join(src, "img", "walnut.webp"));
  writeFileSync(path.join(src, "models", "big.bin"), big);
  writeFileSync(path.join(src, "LICENCE.txt"), "own work, for tests\n");
  const good = await signAssetPack(src, path.join(work, "pack-art"), { id: "e2e-art", minShell: SHELL, key });
  publish(good.channel, path.join(channel, "packs", "e2e-art"));
  // (b)'s pack: the same files, as e2e-bad, with chunk 1 of models/big.bin damaged on the channel.
  const bad = await signAssetPack(src, path.join(work, "pack-bad"), { id: "e2e-bad", minShell: SHELL, key });
  publish(bad.channel, path.join(channel, "packs", "e2e-bad"));
  const entry = JSON.parse(readFileSync(path.join(bad.channel, "manifest.json"))).files.find((e) => e.path === "models/big.bin");
  const damaged = path.join(channel, "packs", "e2e-bad", "chunks", entry.chunks[1]), b = readFileSync(damaged);
  b[1000] ^= 0xff;
  writeFileSync(damaged, b);

  const profile = path.join(work, "ud-packs"), packsDir = path.join(profile, "depot", "packs");
  const want = hash(readFileSync(PICTURE));
  await withApp(exe, profile, base, async (evaluate) => {
    const before = await evaluate("bridge.packs.status()");
    say(`  status before: ${JSON.stringify(before)}`);
    check(before.off === false && before.packs.length === 0, "no packs at first, and downloads are on");
    const can = (await evaluate("bridge.info()")).can;
    check(["packs.status", "packs.get", "packs.remove"].every((c) => can.includes(c)), "info().can names packs.status, packs.get, packs.remove");
    const got = await evaluate(`(async () => { const steps = []; const r = await bridge.packs.get("e2e-art", { onProgress: (p) => steps.push(p) }); return { r, steps }; })()`);
    say(`  get: ${JSON.stringify(got.r)}; progress steps: ${[...new Set(got.steps.map((p) => p.step))].join(", ")}; last ${JSON.stringify(got.steps.at(-1))}`);
    check(got.r.ok === true && got.r.version === "1.0.0", "e2e-art 1.0.0 is installed");
    check(got.steps.filter((p) => p.step === "download").length >= 4 && got.steps.at(-1).step === "done", "progress came as bridge:packs.progress events, to done");
    check(existsSync(path.join(packsDir, "e2e-art", "1.0.0", "img", "walnut.webp")) && !existsSync(path.join(profile, "depot", "versions")), "it sits in depot/packs/e2e-art/1.0.0/, not among game versions");
    const f = await evaluate(readFile("e2e-art", "img/walnut.webp"));
    say(`  read: ${JSON.stringify(f)}`);
    check(f.status === 200 && f.type === "image/webp" && f.sha === want, "the page fetches img/walnut.webp whole, as image/webp");
    check(f.width > 0, `the page shows it in an <img> (${f.width} px wide)`);
    const m = await evaluate(readFile("e2e-art", "models/big.bin"));
    check(m.status === 200 && m.sha === hash(big), "the page fetches models/big.bin (three chunks) whole");
    const none = await evaluate(`Promise.all(["overture://app/packs/e2e-art/.depot/manifest.json", "overture://app/packs/e2e-art/current", "overture://app/packs/e2e-art/img/nothere.webp", "overture://app/packs/e2e-art/1.0.0/img/walnut.webp"].map((u) => fetch(u).then((r) => r.status)))`);
    check(none.every((s) => s === 404), `nothing else under /packs/ is served (${none.join(", ")})`);

    say("(b) a pack with one damaged chunk is refused, and nothing is installed");
    const r = await evaluate(`bridge.packs.get("e2e-bad")`);
    say(`  get: ${JSON.stringify(r)}`);
    check(r.ok === false && r.why === "Pack e2e-bad was not installed: chunk 1 of models/big.bin is damaged (SHA-256 differs).", "refused, in plain words");
    const s = await evaluate("bridge.packs.status()");
    say(`  status: ${JSON.stringify(s)}`);
    check(s.packs.find((p) => p.id === "e2e-bad")?.version === null && s.packs.find((p) => p.id === "e2e-bad")?.why === r.why, "status names the refusal, with no version");
    check(!existsSync(path.join(packsDir, "e2e-bad", "current")) && !existsSync(path.join(packsDir, "e2e-bad", "1.0.0")), "nothing is installed: no pointer, no version folder");
    check((await evaluate(readFile("e2e-bad", "img/walnut.webp"))).status === 404, "the page gets none of its files");
  });
  // a restart: the pack is still there, checked again; then remove takes it away.
  await withApp(exe, profile, base, async (evaluate) => {
    const f = await evaluate(readFile("e2e-art", "img/walnut.webp"));
    check(f.status === 200 && f.sha === want, "after a restart, the pack is still served");
    const r = await evaluate(`bridge.packs.remove("e2e-art")`);
    check(r.ok === true && (await evaluate(readFile("e2e-art", "img/walnut.webp"))).status === 404 && !existsSync(path.join(packsDir, "e2e-art")), "remove takes it away, folder and all");
  });
}

/** (e) The launcher's own buttons, by keyboard, on a new profile; the channel is the one packs() published. */
async function launcherButtons(exe, work, base) {
  say("(e) the launcher's Packs and updates place: Download, a refusal, and Remove asked in the page");
  const profile = path.join(work, "ud-launcher"), packsDir = path.join(profile, "depot", "packs");
  await withApp(exe, profile, base, async (evaluate, { press }) => {
    const wait = async (js, why, ms = 60000) => {
      for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) { const v = await evaluate(js); if (v) return v; }
      throw new Error(`${why}: not in ${ms / 1000} s`);
    };
    const row = (id) => `document.querySelector('#pack-list [data-pack=${id}]')`;
    const named = () => evaluate("document.activeElement?.getAttribute('aria-label')");
    await evaluate(`(document.getElementById("to-packs").click(), true)`);
    await wait(`${row("e2e-art")}?.querySelector('[data-k=get]')`, "the place lists e2e-art with Download");
    const facts = await evaluate(`[...document.querySelectorAll('#pack-list li')].map((li) => [li.querySelector('h4').textContent, li.querySelector('p').textContent])`);
    say(`  listed: ${JSON.stringify(facts)}`);
    check(facts.length === 2 && facts[0][0] === "Test art" && /^Not installed\. Version 1\.0\.0, \d+(\.\d)? MB\.$/.test(facts[0][1]) && facts[1][0] === "Damaged test pack", "both offered packs are listed with name, version and size, not installed");
    // hear the polite status line, and see the bar, while it downloads
    await evaluate(`(() => { const s = document.querySelector('#pack-list [role=status]'); window.__heard = []; window.__bar = false;
      new MutationObserver(() => { if (s.textContent && s.textContent !== window.__heard.at(-1)) window.__heard.push(s.textContent); if (document.querySelector('#pack-list progress')) window.__bar = true; }).observe(document.getElementById("pack-list"), { subtree: true, childList: true, characterData: true }); return true; })()`);
    await evaluate(`(${row("e2e-art")}.querySelector('[data-k=get]').focus(), true)`);
    check(await named() === "Download Test art", "the Download button is named for its pack");
    await press("Enter");
    const done = await wait(`${row("e2e-art")}?.querySelector('[data-k=said]')?.textContent`, "the download ended");
    const heard = await evaluate("window.__heard"), bar = await evaluate("window.__bar"), at = await evaluate("document.activeElement.textContent");
    say(`  said: ${done}; heard: ${JSON.stringify(heard)}`);
    check(done === "Test art version 1.0.0 is installed." && at === done, "Enter on Download installs it, and the keyboard lands on what happened");
    const tenths = heard.filter((h) => / percent\.$/.test(h));
    check(bar && heard[0] === "Downloading Test art." && tenths.length >= 1 && tenths.length <= 9, "a progress bar showed, and progress was told politely, at most every 10 percent");
    check(existsSync(path.join(packsDir, "e2e-art", "1.0.0", "img", "walnut.webp")), "the pack is on disk");
    check(await evaluate(`[...${row("e2e-art")}.querySelectorAll('button')].map((b) => b.getAttribute('aria-label')).join()`) === "Remove Test art", "installed: Remove, and no Download");

    await evaluate(`(${row("e2e-bad")}.querySelector('[data-k=get]').focus(), true)`);
    await press("Enter");
    const bad = await wait(`${row("e2e-bad")}?.querySelector('[data-k=said]')?.textContent`, "the damaged pack's download ended");
    const detail = await evaluate(`${row("e2e-bad")}.querySelector('.l-note')?.textContent`);
    say(`  refused: ${bad} / ${detail}`);
    check(bad === "Damaged test pack arrived damaged, so nothing was installed. Try again later." && /chunk 1 of models\/big\.bin is damaged/.test(detail), "a damaged pack is refused in plain words, the shell's reason after");
    check(!existsSync(path.join(packsDir, "e2e-bad", "current")), "nothing of it is installed");

    await evaluate(`(${row("e2e-art")}.querySelector('[data-k=remove]').focus(), true)`);
    await press("Enter");
    const q = await evaluate(`(() => { const g = ${row("e2e-art")}.querySelector('[role=group]'); return g && document.getElementById(g.getAttribute('aria-labelledby')).textContent; })()`);
    check(q?.startsWith("Remove Test art?") && await named() === "Keep Test art" && existsSync(path.join(packsDir, "e2e-art")), "Remove asks in the page first, the keyboard on Keep, nothing removed yet");
    await press("Escape");
    check(await named() === "Remove Test art" && existsSync(path.join(packsDir, "e2e-art")), "Escape keeps it, back on Remove");
    await press("Enter");
    await press("Tab", true);
    check(await named() === "Yes, remove Test art", "Shift+Tab reaches Yes, remove");
    await press("Enter");
    const gone = await wait(`(() => { const t = ${row("e2e-art")}?.querySelector('[data-k=said]')?.textContent; return /removed/.test(t || "") && t; })()`, "the removal ended");
    say(`  said: ${gone}`);
    check(gone === "Test art is removed." && !existsSync(path.join(packsDir, "e2e-art")), "Yes removes it, folder and all");
    check(await evaluate(`${row("e2e-art")}.querySelector('[data-k=get]')?.getAttribute('aria-label')`) === "Download Test art", "and it can be downloaded again");
  });
}

async function rollback(exe, work, key, base) {
  say("(c) a bad game build rolls back after two failed starts");
  const profile = path.join(work, "ud-rollback"), v = "60.0.0";
  check((await installPack(profile, await pack(work, key, v, (dir) => rmSync(path.join(dir, "site", "home.html"))), key.pub)).ok, `${v}, without its home page, installs`);
  for (const n of [1, 2]) {
    const title = await withApp(exe, profile, base, async (_e, x) => x.title);
    const c = current(profile);
    say(`  start ${n}: ${JSON.stringify({ title, current: c })}`);
    check(title === SHIPPED_TITLE && c.version === v && c.tries === n, `start ${n}: ${v} is not served, and counted as failed (tries ${n})`);
  }
  const words = `The update to version ${v} did not start twice, so the app went back to its own copy.`;
  const r = await withApp(exe, profile, base, async (evaluate, x) => ({ ...x, status: await evaluate("bridge.update.status()") }));
  const c = current(profile);
  say(`  start 3: ${JSON.stringify({ title: r.title, current: c })}`);
  check(r.title === SHIPPED_TITLE && c.version === null && JSON.stringify(c.bad) === JSON.stringify([v]), `start 3: rolled back to the app's own copy, ${v} marked bad`);
  check(r.about.detail.includes(words) && r.status.why.includes(words), `start 3: About and update.status say "${words}"`);
}

async function wrongSignature(exe, work, key, channel, base) {
  say("(d) an update head with a wrong signature is refused, and nothing changes");
  const profile = path.join(work, "ud-wrongsig"), v = "50.0.0";
  check((await installPack(profile, await pack(work, key, v), key.pub)).ok, `${v} installs, with the right key`);
  // The channel's head: a newer version, its files fine, signed by another throwaway key.
  const strangerDir = path.join(work, "stranger"), newer = path.join(work, "packs", "51.0.0-stranger");
  mkdirSync(strangerDir, { recursive: true });
  const pub = await makeKeys(path.join(strangerDir, "key.pem"));
  const game = path.join(work, "packs", "50.0.0", "game");
  const signed = await signPack(game, newer, { version: "51.0.0", minShell: SHELL, key: { pem: readFileSync(path.join(strangerDir, "key.pem"), "utf8"), pub } });
  publish(signed.channel, path.join(channel, "updates"));
  const snap = () => JSON.stringify({ current: (({ version, previous, bad, issued }) => ({ version, previous, bad, issued }))(current(profile)), versions: readdirSync(path.join(profile, "depot", "versions")).sort() });
  const before = snap();
  const r = await withApp(exe, profile, base, async (evaluate, x) => ({ ...x, status: await evaluate("bridge.update.status()"), apply: await evaluate("bridge.update.apply()") }));
  say(`  title: ${r.title}; update.status: ${JSON.stringify(r.status)}; update.apply: ${JSON.stringify(r.apply)}`);
  const why = "Updates could not be checked: signature does not match any trusted key. The game keeps running this version.";
  check(r.status.available === false && r.status.why === why, `update.status says "${why}"`);
  check(r.apply.ok === false && r.apply.why === why, "update.apply installs nothing, for the same reason");
  check(r.title === titleOf(v) && snap() === before && current(profile).tries === 0, `nothing changed: ${v} still served and current, no version added`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  const electron = arg("--electron");
  if (!electron) { console.error("needs --electron <Electron's dist folder>"); process.exit(2); }
  const work = path.resolve(arg("--work") ?? mkdtempSync(path.join(os.tmpdir(), "overture-depot-exit-")));
  const channel = path.join(work, "channel");
  let server = null;
  try {
    const { exe, key } = await prepare(work, path.resolve(electron));
    aim(work);
    const fake = await serveChannel(channel);
    server = fake.server;
    say(`fake channel at ${fake.base}`);
    await packs(exe, work, key, channel, fake.base);
    await launcherButtons(exe, work, fake.base);
    await rollback(exe, work, key, fake.base);
    await wrongSignature(exe, work, key, channel, fake.base);
    say(`All checks passed. Work folder: ${work}`);
  } catch (err) {
    console.error(err.message);
    appendFileSync(path.join(work, "failed.txt"), `${err.stack}\n`);
    console.error(`Work folder: ${work}`);
    process.exitCode = 1;
  } finally {
    server?.close();
  }
}
