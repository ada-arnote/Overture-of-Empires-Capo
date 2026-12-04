// SPDX-License-Identifier: AGPL-3.0-or-later
// End to end: the launcher's look kept through bridge.prefs, and the window's ground colour read from it at start.
// Not part of npm test. Run from the repository, with Electron's own files (nothing is downloaded):
//   node desktop/test/e2e/prefs.mjs --electron <Electron's dist folder> [--work <empty scratch folder>]
// It builds the app into the work folder (a temp folder if left out) and starts it on its own profile
// (--user-data-dir) with a free --remote-debugging-port between 20000 and 40000, read with Node's WebSocket.
//   1. A fresh profile: info().can names prefs.get and prefs.set, get("look") is null, a bad look and an unknown name
//      are refused, and the window's ground is Muster Hall dark (#17191c).
//   2. A look is set from the page (with a field the shell drops), the app is ended and started again: get("look")
//      answers the record identical, the file on disk is that record, and the window's ground is its colour.
// The window's ground is read where the page paints nothing: the home page's own colours are taken away for a moment
// (through the style object, as the policy allows), with no scroll bar, and one pixel of the window's corner is taken
// from a screenshot.
// Exits 1 on the first bad result and keeps the work folder; when all pass, the work folder is deleted.
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { inflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { NAME } from "../../tools/build.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const START = "overture://app/site/home.html";

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const say = (s) => console.log(s);
function check(ok, what) { if (!ok) throw new Error(`FAILED: ${what}`); say(`  ok: ${what}`); }

// Parchment and Ink on its light ground (plan 5.2), so the window's colour is plainly not the default.
const LOOK = {
  format: "overture-look", version: 2, name: "Clerk's page", base: "parchment", layout: "split", ground: "light", highContrast: false, motion: "reduced",
  density: "cozy", radius: "look", scale: 100, panel: "show", tokens: { ground: "#efe4cb", surface: "#f6eedb", raised: "#fbf6e9", ink: "#2a2118", muted: "#5c4d3a", accent: "#8a2a1c", accentInk: "#fdf6e6", focus: "#1f4f7a", danger: "#9a1f14", success: "#2f5f2a", line: "#c9b78f" },
};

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

/** Starts the app on the profile and waits for its home page with the bridge. Answers { child, gone, page, pids }. */
async function start(exe, profile) {
  const port = await pickPort();
  const child = spawn(exe, [`--user-data-dir=${profile}`, `--remote-debugging-port=${port}`], { stdio: "ignore" });
  const gone = new Promise((ok) => child.once("exit", ok));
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
  const app = { child, gone, page, pids: [] };
  if (!page) { kill(app); await gone; throw new Error("FAILED: the app did not come up in 30 seconds"); }
  const { webSocketDebuggerUrl } = await (await fetch(`${at}/json/version`)).json();
  const browser = await connect(webSocketDebuggerUrl);
  app.pids = ((await browser.call("SystemInfo.getProcessInfo")).result?.processInfo ?? []).map((p) => p.id);
  browser.close();
  return app;
}

function kill(app) {
  try { execFileSync("taskkill", ["/F", "/T", "/PID", String(app.child.pid)], { stdio: "ignore" }); } catch { /* gone already */ }
}
/** Ends the app and any of its processes that outlived it, then lets the profile's files go. */
async function stop(app) {
  app.page?.close();
  kill(app);
  await app.gone;
  for (const id of app.pids) {
    let row = "";
    try { row = execFileSync("tasklist", ["/FI", `PID eq ${id}`, "/FO", "CSV", "/NH"], { encoding: "utf8" }); } catch { /* none */ }
    if (row.includes(`"${NAME}.exe"`)) { try { execFileSync("taskkill", ["/F", "/PID", String(id)], { stdio: "ignore" }); } catch { /* gone */ } }
  }
  await sleep(300);
}

/** The first pixel of a PNG, as #rrggbb. Every PNG filter leaves the first pixel of the first row as it is. */
export function firstPixel(png) {
  const width = png.readUInt32BE(16), depth = png[24], type = png[25];
  if (depth !== 8 || (type !== 2 && type !== 6)) throw new Error(`unexpected PNG: depth ${depth}, type ${type}`);
  const parts = [];
  for (let i = 8; i < png.length;) {
    const len = png.readUInt32BE(i), kind = png.toString("latin1", i + 4, i + 8);
    if (kind === "IDAT") parts.push(png.subarray(i + 8, i + 8 + len));
    i += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(parts));
  if (!width) throw new Error("empty PNG");
  return `#${[raw[1], raw[2], raw[3]].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** The window's ground: on the home page, the page's own colours are taken away for a moment through the style
 *  object (the policy allows it), so what shows is the window's; one pixel near the bottom right corner is read, inside
 *  the scrollbars (the launcher's Home is taller than the window, and a scrollbar is not the window's ground). */
export async function windowGround(app) {
  // First the window settles: shown, and its size the same for half a second (it is shown, and may be maximised,
  // after the page is up; a frame taken while it is resized can be Chromium's own dark grey, not the window's ground).
  let last = "", same = 0;
  for (let i = 0; i < 100 && same < 5; i++) {
    await sleep(100);
    const now = await app.page.evaluate("document.visibilityState + ' ' + innerWidth + 'x' + innerHeight");
    same = now.startsWith("visible ") && now === last ? same + 1 : 0;
    last = now;
  }
  if (same < 5) throw new Error(`FAILED: the window did not settle in 10 seconds (${last})`);
  const { w, h } = await app.page.evaluate(`(async () => {
    for (const el of [document.documentElement, document.body]) {
      el.style.setProperty("background", "transparent", "important");
      el.style.setProperty("color-scheme", "only light", "important");
      el.style.setProperty("visibility", "hidden", "important");
      el.style.setProperty("overflow", "hidden", "important"); // no scroll bar where the pixel is read
    }
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    return { w: document.documentElement.clientWidth, h: document.documentElement.clientHeight };
  })()`);
  await sleep(200);
  const shot = await app.page.call("Page.captureScreenshot", { format: "png", clip: { x: w - 8, y: h - 8, width: 1, height: 1, scale: 1 } });
  const colour = firstPixel(Buffer.from(shot.result.data, "base64"));
  await app.page.evaluate(`for (const el of [document.documentElement, document.body]) for (const p of ["background", "color-scheme", "visibility", "overflow"]) el.style.removeProperty(p); 1`);
  return colour;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  const electron = arg("--electron");
  if (!electron) { console.error("needs --electron <Electron's dist folder>"); process.exit(2); }
  const work = path.resolve(arg("--work") ?? mkdtempSync(path.join(os.tmpdir(), "overture-prefs-")));
  let app = null;
  try {
    const build = path.join(work, "build");
    execFileSync(process.execPath, [path.join(ROOT, "desktop", "tools", "build.mjs"), "--out", build, "--electron", path.resolve(electron)], { stdio: "inherit" });
    const exe = path.join(build, `${NAME}.exe`), profile = path.join(work, "profile");

    say("First start, a fresh profile:");
    app = await start(exe, profile);
    const can = (await app.page.evaluate("bridge.info()")).can;
    check(can.includes("prefs.get") && can.includes("prefs.set"), "info().can names prefs.get and prefs.set");
    check(await app.page.evaluate('bridge.prefs.get("look")') === null, 'prefs.get("look") is null before any is set');
    const bad = await app.page.evaluate(`(async () => {
      const why = async (p) => { try { await p; return "accepted"; } catch (e) { return String(e.message); } };
      return { name: await why(bridge.prefs.set("theme", {})), look: await why(bridge.prefs.set("look", { ...${JSON.stringify(LOOK)}, base: "Neon Lights!" })),
        big: await why(bridge.prefs.set("look", { ...${JSON.stringify(LOOK)}, pad: "x".repeat(5000) })) };
    })()`);
    check(/refused: unknown prefs name/.test(bad.name), `an unknown name is refused (${bad.name.replace(/^.*refused/, "refused")})`);
    check(/refused: base must be a short look word/.test(bad.look), `a look whose base is not a look word is refused with a reason (${bad.look.replace(/^.*refused/, "refused")})`);
    check(/refused: record larger than 4 KB/.test(bad.big), "a look over 4 KB is refused");
    check(await app.page.evaluate('bridge.prefs.get("look")') === null, "nothing was kept from the refused calls");
    const first = await windowGround(app);
    check(first === "#17191c", `the window's ground is Muster Hall dark with no record (${first})`);
    const set = await app.page.evaluate(`bridge.prefs.set("look", { ...${JSON.stringify(LOOK)}, extra: "dropped" })`);
    check(set.ok === true && JSON.stringify(set.data) === JSON.stringify(LOOK), "prefs.set keeps the look, with the unknown field dropped");
    await stop(app); app = null;

    say("Second start, the same profile:");
    app = await start(exe, profile);
    const back = await app.page.evaluate('bridge.prefs.get("look")');
    check(JSON.stringify(back) === JSON.stringify(LOOK), "prefs.get answers the look identical");
    const onDisk = readFileSync(path.join(profile, "prefs", "look.json"), "utf8");
    check(onDisk === JSON.stringify(LOOK), "prefs/look.json holds exactly that record");
    const second = await windowGround(app);
    check(second === LOOK.tokens.ground, `the window's ground is the look's (${second})`);
    await stop(app); app = null;

    say("All checks passed.");
    rmSync(work, { recursive: true, force: true });
  } catch (err) {
    console.error(err.message);
    if (app) await stop(app).catch(() => {});
    writeFileSync(path.join(work, "failed.txt"), `${err.stack}\n`);
    console.error(`Work folder kept: ${work}`);
    process.exit(1);
  }
}
