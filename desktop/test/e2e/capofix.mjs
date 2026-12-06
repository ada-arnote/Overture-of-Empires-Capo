// SPDX-License-Identifier: AGPL-3.0-or-later
// End to end: the beta-2 cold review's Capo screen findings (p117), in the real built app on the launcher's stage. Not part of
// npm test. The harness is desktop/test/e2e/capowar.mjs's.
//   node desktop/tools/build.mjs --out <folder>/"Overture of Empires" --electron <Electron's dist folder>
//   node desktop/test/e2e/capofix.mjs --exe "<folder>/Overture of Empires/Overture of Empires.exe" [--shots <folder>]
// The checks: with "1 to answer" and "At war" on the band and the war sheet open, Advance and Menu are on screen, on one row,
// clear of the panel and the first thing under the pointer, at 1440x900, 1280x800, 1024x768 and a phone's 390x844; a foreign
// card says where you stand and what moves it, with the pacts beside the treaties; zoomed all the way out and quickly in near
// the top edge, the screen still shows land; "Replace the game in progress?" is asked once, even with Begin pressed twice, and
// is gone once the new game has begun on another world. --shots keeps a screenshot of each step.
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
const thrown = []; // every uncaught error in the app's pages while the checks run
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
      if (d.method === "Runtime.exceptionThrown") { const x = d.params.exceptionDetails; thrown.push(`${x.exception?.description || x.text} at ${x.url || ""}:${x.lineNumber}`); }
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


const SHOTS = opt("shots");
async function shot(a, name) {
  if (!SHOTS) return;
  const { mkdirSync, writeFileSync } = await import("node:fs");
  mkdirSync(SHOTS, { recursive: true });
  const s = await a.page.call("Page.captureScreenshot", { format: "png" });
  if (s.result?.data) writeFileSync(path.join(SHOTS, `${name}.png`), Buffer.from(s.result.data, "base64"));
}

// where Advance and Menu are, and whether each is the first thing under the pointer at its middle
const REACH = `(() => {
  const vw = innerWidth, vh = innerHeight, top = document.getElementById("top"), sheet = document.getElementById("sheet"), sr = sheet.classList.contains("open") ? sheet.getBoundingClientRect() : null;
  const one = (sel) => {
    const b = document.querySelector(sel); if (!b) return { there: false };
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, hit = document.elementFromPoint(x, y);
    const under = !!sr && r.right > sr.left && r.left < sr.right && r.bottom > sr.top && r.top < sr.bottom;
    return { there: true, onScreen: r.left >= 0 && r.right <= vw && r.top >= 0 && r.bottom <= vh && r.width > 0, first: !!hit && (hit === b || b.contains(hit)), under, box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] };
  };
  const kids = [...top.children].filter((k) => !k.hidden && getComputedStyle(k).display !== "none").map((k) => k.getBoundingClientRect());
  const rows = new Set(kids.map((r) => Math.round(r.top + r.height / 2) >> 4)).size;
  return { vw, vh, go: one("#top button.go"), menu: one("#top button.menu"), rows, chips: [...top.querySelectorAll("button.needs, button.atwar")].filter((b) => !b.hidden).map((b) => b.textContent), sheet: !!sr };
})()`;

async function main() {
  const a = await start();
  const P = (x) => a.page.evaluate(x);
  try {
    await P(CLICK("../play/game.html"));
    let f = await framed(a, "/play/game.html");
    check("Capo opens on the stage", !!f.ctx, await childUrls(a));
    // a kept game: Ysolde Marrow leading Poland, at war with Russia, and Germany's offer of a trade treaty waiting for an answer
    const made = await P(`(async () => {
      const { newWorldGame } = await import("../src/story/turn.js");
      const g = newWorldGame("POL", "leader", "e2efix", { character: { name: "Ysolde Marrow" } });
      g.wars = [{ pair: "POL|RUS", since: "2026-06-01" }];
      g.offers = [{ from: "DEU", kind: "trade", date: g.date }];
      localStorage.setItem("capo-accept-1", "1");
      localStorage.setItem("capo-rules-ok", "1");
      localStorage.setItem("capo-game-1", JSON.stringify({ state: g, past: [] }));
      return true;
    })()`).catch((e) => String(e));
    if (made !== true) console.log("could not keep a game:", made);
    await a.page.evaluate("location.reload()", f.ctx).catch(() => true);
    await sleep(1500);
    f = await framed(a, "/play/game.html");
    const E = (x) => a.page.evaluate(x, f.ctx);
    const band = await until(() => E("(() => { const b = document.querySelector('#top button.atwar'); return b ? b.textContent : null; })()"), 150);
    check("the band says the player is at war", band === "At war: Russia", band);

    for (const [w, h, mobile] of [[1440, 900, false], [1280, 800, false], [1024, 768, false], [390, 844, true]]) {
      await a.page.call("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
      await sleep(500);
      await E("(() => { document.getElementById('guide')?.classList.remove('open'); if (!document.querySelector('#sheet.open')) document.querySelector('#top button.atwar').click(); return true; })()");
      await sleep(500);
      const r = await E(REACH);
      await shot(a, `capo-${w}x${h}-war-sheet`);
      check(`${w}x${h}: "to answer" and "At war" both show`, r.chips.length === 2, r.chips);
      check(`${w}x${h}: the war sheet is open`, r.sheet, r);
      for (const k of ["go", "menu"]) check(`${w}x${h}: ${k === "go" ? "Advance" : "Menu"} is on screen, clear of the panel and the first thing under the pointer`, r[k].there && r[k].onScreen && r[k].first && !r[k].under, r[k]);
      if (!mobile) check(`${w}x${h}: the band keeps one row`, r.rows === 1, r);
    }
    await a.page.call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(400);

    // a foreign country's card: where you stand and what moves it, and the pacts beside the treaties, not folded away
    await E("(() => { document.querySelector('#sheet.open .head button.ic')?.click(); return true; })()"); await sleep(300);
    const card = await E(`(async () => {
      const c = document.getElementById("map"), r = c.getBoundingClientRect(), wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      const tap = (x, y) => { for (const t of ["pointerdown", "pointerup"]) c.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: r.left + x, clientY: r.top + y, bubbles: true })); };
      for (let y = 160; y < r.height - 160; y += 60) for (let x = 120; x < r.width - 120; x += 80) {
        tap(x, y); await wait(60);
        const k = document.getElementById("card");
        if (k.style.display === "block" && k.querySelector(".relations")) {
          const heads = [...k.querySelectorAll("h3")].map((h) => h.textContent);
          k.querySelector(".relations details")?.setAttribute("open", ""); k.querySelector(".relations").scrollIntoView({ block: "start" });
          return { heads, rel: k.querySelector(".relations").textContent.slice(0, 400), folded: [...k.querySelectorAll("details > summary")].map((x) => x.textContent) };
        }
      }
      return null;
    })()`);
    await shot(a, "capo-card-relations");
    check("a foreign card says where you stand, as a word", !!card && card.heads.some((h) => /^Relations: (hostile|bitter|cool|neutral|warm|friendly|close) \([+-]?\d\)$/.test(h)), card);
    check("and what moves relations, one press away", !!card && card.folded.includes("What moves relations"), card);
    check("the pacts are beside the treaties, not inside What you know", !!card && card.heads.indexOf("Pacts") === card.heads.indexOf("Treaties") + 1 && !card.folded.some((x) => /pacts/.test(x)), card);

    // the zoom void (review C13): all the way out, then quickly in near the frame's top edge; the screenshot shows land, not a blank
    await E(`(async () => {
      document.querySelector("#card .shut")?.click();
      const c = document.getElementById("map"), r = c.getBoundingClientRect(), wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      const wheel = (x, y, d) => c.dispatchEvent(new WheelEvent("wheel", { deltaY: d, clientX: r.left + x, clientY: r.top + y, bubbles: true, cancelable: true }));
      for (let i = 0; i < 8; i++) { wheel(r.width / 2, r.height / 2, 400); await wait(40); }
      await wait(400);
      for (let i = 0; i < 8; i++) { wheel(805, 250, -400); await wait(20); }
      await wait(1200);
      return true;
    })()`);
    await shot(a, "capo-zoom-in-at-the-top-edge");
    const landed = await E(`(async () => {
      const c = document.getElementById("map"), r = c.getBoundingClientRect(), wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), k = document.getElementById("card");
      for (let y = 140; y < r.height - 120; y += 90) for (let x = 60; x < r.width - 60; x += 120) {
        for (const t of ["pointerdown", "pointerup"]) c.dispatchEvent(new PointerEvent(t, { pointerId: 9, clientX: r.left + x, clientY: r.top + y, bubbles: true }));
        await wait(30);
        if (k.style.display === "block") { const name = k.querySelector("h2")?.textContent; k.querySelector(".shut")?.click(); return name || true; }
      }
      return null;
    })()`);
    check("zoomed in fast near the top edge, the screen still shows land", !!landed, landed);

    // "Replace the game in progress?": Menu, New game, Leave; a country; Begin; Save it, then go on. The question must go.
    const clickText = (sel, text) => E(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.textContent.trim().startsWith(${JSON.stringify(text)})); if (!b) return false; b.click(); return true; })()`);
    await E("document.querySelector('#sheet.open .head button.ic')?.click(), true");
    await E("document.querySelector('#top button.menu').click(), true"); await sleep(400);
    check("the Game menu has New game", await clickText("#sheet button", "New game"), null); await sleep(300);
    check("Leave asks first", await clickText("dialog[open] button", "Leave"), null);
    const first = await until(() => E("document.querySelector('#start.open') ? true : null"), 100);
    check("the first screen opens", !!first, first);
    // on another world, as the review's Vacant Throne: the world changes under the question
    check("The Vacant Throne", await clickText("#start .modes label", "The Vacant Throne"), null); await sleep(1500);
    check("Next: your country", await clickText("#start button", "Next: your country"), null); await sleep(300);
    const realm = await E(`(() => { const i = document.querySelector('#start input[type=search]'); i.value = "a"; i.dispatchEvent(new Event("input")); const li = document.querySelector('#country-hints li'); if (!li) return null; li.click(); return li.textContent; })()`);
    check("a realm of that world is chosen", !!realm, realm);
    check("Next: you", await clickText("#start button", "Next: you"), null); await sleep(300);
    check("Next: begin", await clickText("#start button", "Next: begin"), null); await sleep(300);
    // Begin pressed twice before the question is answered (the review drove the app by script): still one question
    check("Begin", await E(`(() => { const b = [...document.querySelectorAll("#start button")].find((x) => x.textContent.trim() === "Begin"); if (!b) return false; b.click(); b.click(); return true; })()`), null); await sleep(400);
    const asked = await E("[...document.querySelectorAll('dialog[open]')].map((d) => d.querySelector('h2')?.textContent || '')");
    check("Begin asks before the kept game is replaced", asked.length === 1 && asked[0] === "Replace the game in progress?", asked);
    await shot(a, "capo-replace-asked");
    check("Save it, then go on", await clickText("dialog[open] button", "Save it, then go on"), null);
    const begun = await until(() => E("(() => { const k = JSON.parse(localStorage.getItem('capo-game-1') || 'null'); return k?.state && k.state.player !== 'POL' ? true : null; })()"), 100);
    check("the new game begins", !!begun, begun);
    await sleep(1500);
    const left = await E("[...document.querySelectorAll('dialog[open]')].map((d) => d.querySelector('h2')?.textContent || d.textContent.slice(0, 60))");
    await shot(a, "capo-replace-after");
    check("no question is left open once the new game has begun", left.length === 0, left);
    check("no page threw an uncaught error", thrown.length === 0, thrown);
  } finally {
    await stop(a);
  }
  console.log(failed ? `${failed} failed` : "All clear.");
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
