// SPDX-License-Identifier: AGPL-3.0-or-later
// End to end, phase 4's exit test in the app: an invented bundle imported in the desktop app, saved as a scenario file
// in the app's own saves, opened again from the app's list, and its credit checked at each step.
// Not part of npm test. Run from the repository (nothing is downloaded):
//   node desktop/test/e2e/import-trial.mjs --electron <Electron's dist folder> [--bundle <bundle.json>] [--work <empty folder>]
// It builds the app into the work folder (a temp folder if left out) and starts it on its own profile (--user-data-dir)
// with a free --remote-debugging-port between 20000 and 40000, read with Node's WebSocket. It connects only to that port.
// In the app: Capo's import screen (game.html#import, as Home links it). The bundle goes into the screen's own file
// input through DevTools (DOM.setFileInputFiles: the same change event a chosen file gives; the system's file dialog is
// not driven). Save the scenario writes it through the bridge into the app's saves. Then the page is reloaded with the
// scenario forgotten by the page, and Open a scenario file opens it from the app's list, by its Open button.
// The credit must be the same, byte for byte, as Node's importer makes it: in the file on disk, in bridge.saves.read,
// and in the scenario the page keeps after opening it; and the first screen must show the credit line.
// Only the processes started here are stopped, by their own ids. The work folder is deleted unless a check failed.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NAME } from "../../tools/build.mjs";
import { importBundle, ourMap } from "../../../src/import/flow.js";
import { creditLine, creditWhere } from "../../../src/story/scenarios.js";
import { SAVE_NAMES } from "../../../site/bridge.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const GAME = "overture://app/site/game.html";
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const say = (s) => console.log(s);
function check(ok, what) {
  if (!ok) throw new Error(`FAILED: ${what}`);
  say(`  ok: ${what}`);
}
const block = (c) => JSON.stringify(c ?? null);

/** A free port between 20000 and 40000, picked at random and tried first. */
async function freePort() {
  for (let i = 0; i < 50; i++) {
    const port = 20000 + Math.floor(Math.random() * 20001);
    const free = await new Promise((ok) => { const s = createServer().once("error", () => ok(false)).listen(port, "127.0.0.1", () => s.close(() => ok(true))); });
    if (free) return port;
  }
  throw new Error("no free port between 20000 and 40000");
}

/** One DevTools connection to a page, kept open across its navigations. */
async function attach(url) {
  const ws = new WebSocket(url), waiting = new Map();
  let id = 0;
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error(`DevTools: cannot connect to ${url}`)); });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); const w = waiting.get(d.id); if (w) { waiting.delete(d.id); w(d); } };
  const send = (method, params = {}) => new Promise((ok, no) => {
    const n = ++id, t = setTimeout(() => { waiting.delete(n); no(new Error(`DevTools: ${method} gave no answer`)); }, 60000);
    waiting.set(n, (d) => { clearTimeout(t); if (d.error) no(new Error(`${method}: ${d.error.message}`)); else ok(d.result); });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  /** The value of an expression in the page; a thrown error throws here. */
  const run = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`in the page: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  };
  return { send, run, close: () => ws.close() };
}

/** Waits until fn() answers something truthy, or throws with what. */
async function until(fn, what, ms = 30000) {
  const end = Date.now() + ms;
  for (;;) {
    let v;
    try { v = await fn(); } catch (e) { if (Date.now() > end) throw e; }
    if (v) return v;
    if (Date.now() > end) throw new Error(`FAILED: ${what} (waited ${ms / 1000} s)`);
    await sleep(150);
  }
}

/** Starts the app on its own profile, and answers its first page with the bridge, and how to stop it. */
async function startApp(exe, profile) {
  const port = await freePort();
  const child = spawn(exe, [`--user-data-dir=${profile}`, `--remote-debugging-port=${port}`], { stdio: "ignore" });
  const gone = new Promise((ok) => child.once("exit", ok));
  child.once("error", () => {});
  const at = `http://127.0.0.1:${port}`;
  let helpers = [];
  const stop = async () => {
    try { execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" }); } catch { /* gone already */ }
    await Promise.race([gone, sleep(5000)]);
    for (const p of helpers) {
      let row = "";
      try { row = execFileSync("tasklist", ["/FI", `PID eq ${p}`, "/FO", "CSV", "/NH"], { encoding: "utf8" }); } catch { /* none */ }
      if (row.includes(`"${NAME}.exe"`)) { try { process.kill(p); } catch { /* gone already */ } }
    }
    await sleep(500); // let the profile's files go
  };
  try {
    const t = await until(async () => (await (await fetch(`${at}/json/list`)).json()).find((p) => p.type === "page" && p.url.startsWith("overture://app/")), "the app comes up", 60000);
    const { webSocketDebuggerUrl } = await (await fetch(`${at}/json/version`)).json();
    const b = await attach(webSocketDebuggerUrl);
    helpers = ((await b.send("SystemInfo.getProcessInfo")).processInfo ?? []).map((p) => p.id).filter((p) => p !== child.pid);
    b.close();
    const page = await attach(t.webSocketDebuggerUrl);
    await until(() => page.run("document.readyState === 'complete' && !!window.bridge"), "the home page and its bridge");
    return { page, stop };
  } catch (e) { await stop(); throw e; }
}

// In-page helpers: a visible button by its first words, pressed; the page's text.
const H = `const shown = (e) => !!e && e.getClientRects().length > 0;
const btn = (text, root = document) => [...root.querySelectorAll("button")].find((b) => (b.textContent.trim().startsWith(text) || (b.getAttribute("aria-label") || "") === text) && !b.disabled && shown(b));
const press = (text, root) => { const b = btn(text, root); if (b) b.click(); return !!b; };
`;
const inPage = (body) => `(() => { ${H} ${body} })()`;

/** Loads the page at url and waits until it is whole. */
async function go(page, url, ready) {
  await page.send("Page.navigate", { url });
  await until(() => page.run(`location.href.startsWith(${JSON.stringify(url.split("#")[0])}) && document.readyState === 'complete' && (${ready})`), `${url} loads`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  const electron = arg("--electron");
  if (!electron) { console.error("needs --electron <Electron's dist folder>"); process.exit(2); }
  const bundle = path.resolve(arg("--bundle") ?? path.join(ROOT, "test", "fixtures", "import", "amber-coast.json"));
  const work = path.resolve(arg("--work") ?? mkdtempSync(path.join(os.tmpdir(), "overture-import-")));
  let app = null;
  try {
    // what Node's importer makes of the bundle: the credit every later step must give back, byte for byte
    const map = ourMap(JSON.parse(readFileSync(path.join(ROOT, "maps", "world.json"), "utf8")));
    const want = importBundle(JSON.parse(readFileSync(bundle, "utf8")), map);
    check(want.ok && want.scenario.credit, `Node imports ${path.basename(bundle)} with a credit: ${want.ok ? creditLine(want.scenario.credit) : want.why}`);
    const credit = want.scenario.credit, name = SAVE_NAMES.scenario(want.scenario), id = `scenario/${name}.json`;

    const build = path.join(work, "build");
    execFileSync(process.execPath, [path.join(ROOT, "desktop", "tools", "build.mjs"), "--out", build, "--electron", path.resolve(electron)], { stdio: "inherit" });
    const exe = path.join(build, `${NAME}.exe`), profile = path.join(work, "profile");
    check(existsSync(exe), `the app is built: ${exe}`);
    app = await startApp(exe, profile);
    const { page } = app;
    check((await page.run("bridge.info().then((i) => i.kind)")) === "desktop", "the page has the app's bridge");

    say("import: the bundle in the import screen");
    await go(page, `${GAME}#import`, "!!document.querySelector('input[type=file][aria-label=\"Bundle file\"]')");
    check(await page.run(inPage("return [...document.querySelectorAll('h2')].some((h) => h.textContent === 'Import a scenario from another game');")), "the import screen is open");
    const input = await page.send("Runtime.evaluate", { expression: "document.querySelector('input[type=file][aria-label=\"Bundle file\"]')" });
    await page.send("DOM.enable");
    await page.send("DOM.setFileInputFiles", { files: [bundle], objectId: input.result.objectId });
    await until(() => page.run(inPage("return [...document.querySelectorAll('h3')].some((h) => h.textContent === 'Report card');")), "the receipt shows", 60000);
    const shown = await page.run("document.querySelector('.importer').innerText");
    check(shown.includes(`Score: ${want.report.score} in 100.`), `the report card gives the same score as Node: ${want.report.score}`);
    check(shown.includes(creditLine(credit)) && shown.includes(creditWhere(credit)), "the receipt shows the credit and where the work is");
    check(/lets you share it on the community shelf/.test(shown), "the receipt says the licence lets it be shared");

    say("save: Save the scenario, into the app's saves");
    check(await page.run(inPage("return press('Save the scenario');")), "Save the scenario is pressed");
    await until(() => page.run(`bridge.saves.list("scenario").then((l) => l.some((e) => e.id === ${JSON.stringify(id)}))`), `the app lists ${id}`);
    const onDisk = JSON.parse(readFileSync(path.join(profile, "saves", "scenario", `${name}.json`), "utf8"));
    check(block(onDisk.credit) === block(credit), "the file on disk holds the credit, byte for byte");
    const read = await page.run(`bridge.saves.read(${JSON.stringify(id)})`);
    check(block(read.credit) === block(credit), "bridge.saves.read gives the credit, byte for byte");

    say("reopen: the page forgets it, then Open a scenario file opens it from the app's list");
    await page.run("localStorage.removeItem('capo-scenarios-1'); 1");
    await go(page, GAME, `!!document.querySelector('#start.open')`);
    check(await page.run("!(JSON.parse(localStorage.getItem('capo-scenarios-1') || '[]')).length"), "the page keeps no opened scenario now");
    check(await page.run(inPage("return press('Open a scenario file');")), "Open a scenario file is pressed");
    await until(() => page.run(inPage(`return !!btn(${JSON.stringify(`Open ${name}`)});`)), "the app's list of scenarios shows the saved one");
    check(await page.run(inPage(`return press(${JSON.stringify(`Open ${name}`)});`)), `Open ${name} is pressed`);
    const kept = await until(() => page.run("(JSON.parse(localStorage.getItem('capo-scenarios-1') || '[]')).find((s) => s.title === " + JSON.stringify(want.scenario.title) + ") || null"), "the scenario opens");
    check(block(kept.credit) === block(credit), "the reopened scenario keeps the credit, byte for byte");
    const first = await until(() => page.run("document.querySelector('#start-box')?.innerText || ''").then((t) => (t.includes(creditLine(credit)) ? t : "")), "the first screen shows the credit line");
    check(first.includes(creditWhere(credit)), "the first screen shows where the work and its licence are, as plain text");
    check(await page.run(`!document.querySelector('#start-box a[href^="https://example.org"]')`), "the credit's address is not a link");

    say("All checks passed.");
    await app.stop(); app = null;
    rmSync(work, { recursive: true, force: true });
  } catch (err) {
    console.error(err.message);
    if (app) await app.stop().catch(() => {});
    writeFileSync(path.join(work, "failed.txt"), `${err.stack}\n`);
    console.error(`Work folder kept: ${work}`);
    process.exit(1);
  }
}
