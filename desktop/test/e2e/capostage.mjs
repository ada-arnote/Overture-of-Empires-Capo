// SPDX-License-Identifier: AGPL-3.0-or-later
// End to end: Capo, the story game, on the launcher's stage (ruling 166; docs/plans/capo-improve.md 4), in the real built app. Not
// part of npm test. Adapted from desktop/test/e2e/stage.mjs.
//   node desktop/tools/build.mjs --out <folder>/"Overture of Empires" --electron <Electron's dist folder>
//   node desktop/test/e2e/capostage.mjs --exe "<folder>/Overture of Empires/Overture of Empires.exe"
// The checks: Capo opens on the stage with a kept game; the Now playing card reads its line and its count; the band's count opens
// the drawer on "Needs your answer"; a change of look draws Capo's chrome and not its map; Menus hides it and its map draws no
// frame while hidden (risk R3), and one when shown; Return puts the focus back in it; Save and close keeps it and goes.
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer as netServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
// --exe runs a built app; --electron <Electron's dist folder> builds one first into --work (or a temp folder), as all.mjs runs it
const EXE = opt("exe") || (() => {
  const electron = opt("electron");
  if (!electron) { console.error("needs --exe <the built app> or --electron <Electron's dist folder>"); process.exit(2); }
  const root = fileURLToPath(new URL("../../..", import.meta.url)), build = path.join(path.resolve(opt("work") ?? mkdtempSync(path.join(os.tmpdir(), "overture-capo-"))), "build");
  execFileSync(process.execPath, [path.join(root, "desktop", "tools", "build.mjs"), "--out", build, "--electron", path.resolve(electron)], { stdio: "inherit" });
  return path.join(build, "Overture of Empires.exe");
})();
const START = "overture://app/site/home.html";
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
let failed = 0;
const check = (name, ok, got) => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `: ${JSON.stringify(got)}`}`); };

const isFree = (port) => new Promise((ok) => { const s = netServer().once("error", () => ok(false)).listen(port, "127.0.0.1", () => s.close(() => ok(true))); });
async function pickPort() { for (;;) { const p = 20000 + Math.floor(Math.random() * 20001); if (await isFree(p)) return p; } }

/** DevTools over a WebSocket, with every page's own execution context remembered by frame. */
async function connect(url) {
  const ws = new WebSocket(url), waiting = new Map(), contexts = new Map();
  let next = 0;
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id === undefined) {
      if (d.method === "Runtime.executionContextCreated") { const c = d.params.context; if (c.auxData?.isDefault) contexts.set(c.auxData.frameId, c.id); }
      if (d.method === "Runtime.executionContextDestroyed") for (const [f, id] of contexts) if (id === d.params.executionContextId) contexts.delete(f);
      if (d.method === "Runtime.executionContextsCleared") contexts.clear();
      return;
    }
    waiting.get(d.id)?.(d); waiting.delete(d.id);
  };
  const call = (method, params = {}) => new Promise((ok) => { const id = ++next; waiting.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression, contextId) => {
    const r = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, ...(contextId && { contextId }) });
    if (r.error) throw new Error(`devtools: ${r.error.message}`);
    if (r.result?.exceptionDetails) throw new Error(`page: ${r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text}`);
    return r.result?.result?.value;
  };
  return { call, evaluate, contexts, close: () => { try { ws.close(); } catch { /* closed */ } } };
}

async function start() {
  const port = await pickPort(), profile = mkdtempSync(path.join(os.tmpdir(), "stage-e2e-"));
  const child = spawn(EXE, [`--user-data-dir=${profile}`, `--remote-debugging-port=${port}`], { stdio: "ignore" });
  const gone = new Promise((ok) => child.once("exit", ok));
  let page = null;
  for (let i = 0; i < 300 && !page; i++) {
    await sleep(100);
    try {
      const t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((p) => p.type === "page" && p.url.startsWith(START));
      if (!t) continue;
      const c = await connect(t.webSocketDebuggerUrl);
      // the launcher is up once its places show (site/home.js launch), which comes after the stage takes the links
      if (await c.evaluate("document.readyState === 'complete' && !!window.bridge && !!document.documentElement.dataset.layout && !document.getElementById('places').hidden").catch(() => false)) page = c; else c.close();
    } catch { /* not up yet */ }
  }
  if (!page) throw new Error("the app did not come up");
  await page.call("Runtime.enable"); await page.call("Page.enable");
  return { child, gone, page, profile };
}
async function stop(a) {
  a.page?.close();
  try { execFileSync("taskkill", ["/F", "/T", "/PID", String(a.child.pid)], { stdio: "ignore" }); } catch { /* gone */ }
  await a.gone; await sleep(500);
  rmSync(a.profile, { recursive: true, force: true, maxRetries: 5 });
}

/** The stage frame's own context, once its page has loaded: { frameId, ctx, url }, or nulls. */
async function framed(a, want = null) {
  for (let i = 0; i < 200; i++) {
    await sleep(100);
    const kids = (await a.page.call("Page.getFrameTree")).result?.frameTree?.childFrames ?? [];
    const c = kids.find((k) => !want || k.frame.url.split("#")[0].endsWith(want));
    if (c && a.page.contexts.has(c.frame.id)) {
      const ctx = a.page.contexts.get(c.frame.id);
      if (await a.page.evaluate("document.readyState === 'complete'", ctx).catch(() => false)) return { frameId: c.frame.id, ctx, url: c.frame.url };
    }
  }
  return { frameId: null, ctx: null, url: null };
}
const childUrls = async (a) => ((await a.page.call("Page.getFrameTree")).result?.frameTree?.childFrames ?? []).map((c) => ({ url: c.frame.url, kids: (c.childFrames ?? []).map((n) => n.frame.url) }));


const CLICK = (href) => `(() => { const a = document.createElement("a"); a.href = ${JSON.stringify(href)}; a.textContent = "x"; document.getElementById("app").append(a); a.click(); a.remove(); return true; })()`;
const until = async (f, n = 60) => { for (let i = 0; i < n; i++) { const v = await f().catch(() => null); if (v) return v; await sleep(100); } return null; };

async function main() {
  const a = await start();
  const P = (x) => a.page.evaluate(x);
  try {
    await P(CLICK("../play/game.html"));
    let f = await framed(a, "/play/game.html");
    check("Capo opens on the stage", !!f.ctx && (await P("document.documentElement.dataset.now")) === "stage", await childUrls(a));
    // a kept game: Poland, with one offer waiting, then the page again
    // made in the launcher's page (same origin, same storage): the bundled game page imports no modules
    const made = await P(`(async () => {
      const { newWorldGame } = await import("../src/story/turn.js");
      const g = newWorldGame("POL", "nation", "e2e1");
      g.offers = [{ from: "DEU", kind: "trade", date: g.date }];
      localStorage.setItem("capo-accept-1", "1");
      localStorage.setItem("capo-game-1", JSON.stringify({ state: g, past: [] }));
      return true;
    })()`).catch((e) => String(e));
    if (made !== true) console.log("could not keep a game:", made);
    await a.page.evaluate("location.reload()", f.ctx).catch(() => true);
    await sleep(1500);
    f = await framed(a, "/play/game.html");
    const E = (x) => a.page.evaluate(x, f.ctx);
    const shown = await until(() => E("!document.getElementById('top').hidden && !!document.querySelector('#top button.needs')"), 150);
    check("the kept game plays on the stage", !!shown, await E("[document.getElementById('toast').textContent, (localStorage.getItem('capo-game-1') || '').slice(0, 200)]").catch((e) => String(e)));
    if (!shown) throw new Error("no game to test");

    // the card's line and the band's count
    const line = await until(() => P("(() => { const t = document.getElementById('now-line').textContent; return /turn 1\\./.test(t) ? t : null; })()"));
    check("the card reads Capo's line and count", /^Poland, December 2026, turn 1\. 1 matter needs your answer\.$/.test(line || ""), line);
    const chip = await E("(() => { const b = document.querySelector('#top button.needs'); return [b.hidden, b.textContent]; })()");
    check("the band shows the count", chip[0] === false && chip[1] === "1 to answer", chip);
    await E("document.querySelector('#top button.needs').click()");
    await sleep(300);
    const needs = await E("(() => { const s = document.querySelector('#sheet.open .needs'); return s ? [s.querySelector('h3').textContent, [...s.querySelectorAll('li')].map((l) => l.textContent)] : null; })()");
    check("the drawer opens on Needs your answer", !!needs && /^Needs your answer/.test(needs[0]) && needs[1].length === 1 && /Germany offers/.test(needs[1][0]), needs);

    // a change of look draws Capo's chrome, never its map
    const before = await E("[getComputedStyle(document.getElementById('sheet')).backgroundColor, document.documentElement.dataset.tablelook || '', document.documentElement.dataset.theme || '']");
    await P(`(async () => { const { LOOKS, defaultRecord } = await import("./looks.js"); const L = LOOKS.find((l) => l.key === "faircopy"); dispatchEvent(new CustomEvent("overture-look", { detail: { ...defaultRecord(), name: L.name, base: L.key, ground: "light", tokens: { ...L.light } } })); return true; })()`);
    await sleep(500);
    const after = await E("[getComputedStyle(document.getElementById('sheet')).backgroundColor, document.documentElement.dataset.tablelook || '', document.documentElement.dataset.theme || '', document.documentElement.style.getPropertyValue('--accent')]");
    check("a change of look draws Capo's chrome", after[1] === "faircopy" && after[0] !== before[0] && !!after[3], { before, after });
    check("and not its map", after[2] === before[2], { before, after });

    // hidden: the map draws no frame; shown: it draws again
    await E("window.__draws = 0; { const d = CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage = function (...x) { if (this.canvas && this.canvas.id === 'map') window.__draws++; return d.apply(this, x); }; } window.__heard = []; addEventListener('message', (e) => { if (e.source === parent) window.__heard.push(e.data && e.data.stage); })");
    await P("document.getElementById('now-menus').click()");
    await sleep(400);
    await E("window.__draws = 0; document.getElementById('home').click(); document.getElementById('in').click()");
    await sleep(1200);
    const hiddenDraws = await E("window.__draws");
    check("hidden, the map draws nothing", hiddenDraws === 0 && (await E("window.__heard")).includes("hidden"), { hiddenDraws, heard: await E("window.__heard") });
    await P("document.getElementById('now-back').click()");
    await sleep(800);
    const back = await P("({ now: document.documentElement.dataset.now, focus: document.activeElement?.className })");
    const shownDraws = await E("window.__draws");
    check("shown, it draws again, and the focus is back in the game", shownDraws > 0 && back.now === "stage" && back.focus === "now-frame", { shownDraws, back });

    // Save and close: kept, then gone, well inside the stage's wait
    await P("document.getElementById('now-menus').click()");
    await sleep(300);
    const t0 = Date.now();
    await P("document.getElementById('now-close').click()");
    const gone = await until(() => P("!document.querySelector('.now-frame')"), 40);
    const took = Date.now() - t0;
    check("Save and close keeps Capo and goes", !!gone && took < 1400 && (await P("sessionStorage.getItem('capo-stage')")) === null, { gone, took });
  } finally {
    await stop(a);
  }
  console.log(failed ? `${failed} failed` : "All clear.");
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
