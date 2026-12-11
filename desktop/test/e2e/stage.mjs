// SPDX-License-Identifier: AGPL-3.0-or-later
// End to end: Now playing, the launcher's stage (ruling 166; docs/plans/unified-ui.md, B1), in the real built app. Not part of npm
// test. Adapted from the p78 spike's script (docs/plans/unified-ui-spike.md).
//   node desktop/tools/build.mjs --out <folder>/"Overture of Empires" --electron <Electron's dist folder>
//   node desktop/test/e2e/stage.mjs --exe "<folder>/Overture of Empires/Overture of Empires.exe"
// It starts the app on a new profile (--user-data-dir) with a free DevTools port, drives it over DevTools with Node's WebSocket,
// prints one line a check and stops only the processes it started. Streamed answers come from a local stand-in for an AI service
// on 127.0.0.1 (the custom preset); nothing outside this computer is called.
// The checks: a game link opens on the stage (not over the launcher); the game page runs there, unguarded, with its bridge (saves,
// prefs, a streamed answer that reaches the frame and only the frame); Menus hides it at its size and docks the card, and the game
// hears "hidden"; the card shows the game's state; Return and Alt+Home's event bring it back with the focus in it; the frame cannot
// move the launcher; another game asks first; the frame rule stops the launcher inside itself and a frame inside a game; a frame
// that navigates or is closed mid-answer has its ask dropped; a reload opens the game again; a link from a second launch goes to
// the stage, which asks first; Help's places open in the launcher with the game kept (the shell's script, desktop/frames.js).
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer as netServer } from "node:net";
import { createServer as httpServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { stageScript } from "../../frames.js";

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const EXE = opt("exe");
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

/** A local stand-in for a chat-completions service that streams slowly, answering with the prompt's tag; it counts connections
 *  closed before the answer ended (an ask dropped by the shell). */
function mockAi() {
  const seen = { cut: [] };
  const srv = httpServer(async (req, res) => {
    let body = ""; for await (const b of req) body += b;
    let tag = "x", parts = 8, gap = 100;
    try { const u = JSON.parse(body).messages?.at(-1)?.content ?? ""; const m = /tag=(\w+) parts=(\d+) gap=(\d+)/.exec(u); if (m) [tag, parts, gap] = [m[1], +m[2], +m[3]]; } catch { /* plain */ }
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    let ended = false;
    res.on("close", () => { if (!ended) seen.cut.push(tag); });
    for (let i = 0; i < parts; i++) {
      if (res.destroyed) return;
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: `${tag}${i} ` } }] })}\n\n`);
      await sleep(gap);
    }
    res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 3, completion_tokens: parts } })}\n\ndata: [DONE]\n\n`);
    ended = true; res.end();
  });
  return new Promise((ok) => srv.listen(0, "127.0.0.1", () => ok({ srv, seen, base: `http://127.0.0.1:${srv.address().port}/v1` })));
}
const ASK = (tag, parts, gap) => `(() => {
  window.__ask ??= {};
  const r = window.__ask[${JSON.stringify(tag)}] = { parts: [], end: null, err: null };
  window.bridge.ai.ask({ preset: "custom", model: "m" }, "tag=${tag} parts=${parts} gap=${gap}", { kind: "turn", onText: (p) => r.parts.push(typeof p === "string" ? p : JSON.stringify(p)) })
    .then((x) => { r.end = x; }, (e) => { r.err = String(e && e.message || e); });
  return true;
})()`;
/** Clicks a link to a page as the launcher draws one, so the launcher's own handler takes it. */
const CLICK = (href) => `(() => { const a = document.createElement("a"); a.href = ${JSON.stringify(href)}; a.textContent = "x"; document.getElementById("app").append(a); a.click(); a.remove(); return true; })()`;

async function main() {
  const ai = await mockAi(), a = await start();
  const P = (x) => a.page.evaluate(x);
  try {
    // 1. A game link opens on the stage, under the launcher, which stays the top page
    await P(CLICK("../play/inch.html"));
    let f = await framed(a, "/play/inch.html");
    check("a game link opens on the stage", !!f.ctx && (await P("location.pathname")) === "/site/home.html" && (await P("document.documentElement.dataset.now")) === "stage" && (await P("document.querySelectorAll('iframe').length")) === 1, { f, now: await P("document.documentElement.dataset.now"), frames: await childUrls(a), els: await P("[...document.querySelectorAll('iframe')].map((x) => [x.parentElement?.id, x.className, x.getAttribute('src')])") });
    const E = (x) => a.page.evaluate(x, f.ctx);
    // the guard replaces the whole body with one line; a page it stood aside for keeps its own
    check("the game page runs unguarded, with its bridge", (await E("document.body.children.length > 1 && typeof window.bridge")) === "object", await E("[document.body.children.length, typeof window.bridge]"));
    const info = await E("window.bridge.info().then((i) => i.kind)");
    const saves = await E(`(async () => { const b = window.bridge.saves, w = await b.write("table", "inch-1", { from: "frame" }); const list = await b.list("table"); const id = list.find((x) => /inch-1/.test(x.id))?.id; const back = await b.read(id); await b.remove(id); return JSON.stringify(back).includes('"frame"'); })()`);
    const prefs = await E("window.bridge.prefs.set('nope', {}).then(() => 'accepted', () => 'refused')");
    check("the frame's bridge: info, saves and prefs", info === "desktop" && saves === true && prefs === "refused", { info, saves, prefs });
    await E("window.__heard = []; addEventListener('message', (e) => { if (e.source === parent) window.__heard.push(e.data && e.data.stage); })");

    // 2. Streamed answers reach the frame that asked, and only it
    await E(`window.bridge.ai.setAddress("custom", ${JSON.stringify(ai.base)})`);
    await E(ASK("FRAME", 8, 80)); await P(ASK("TOP", 8, 80));
    await sleep(2000);
    const fr = await E("window.__ask.FRAME"), top = await P("window.__ask.TOP");
    const own = (r, tag) => r.parts.length > 0 && r.parts.every((p) => p.includes(tag) && !p.includes(tag === "FRAME" ? "TOP" : "FRAME"));
    check("a streamed answer reaches the frame that asked, and only it", own(fr, "FRAME") && own(top, "TOP") && !fr.err && !top.err, { frame: fr.parts.length, top: top.parts.length, ferr: fr.err, terr: top.err });

    // 3. The frame cannot move the launcher
    const moved = await E(`(() => { try { top.location.href = "overture://app/site/index.html"; return "no error"; } catch (e) { return e.name; } })()`);
    await sleep(800);
    check("the frame cannot navigate the window", moved !== "no error" && (await P("location.pathname")) === "/site/home.html", moved);

    // 4. Menus hides the stage at its size and docks the card; the game hears it
    const size = await P("(() => { const r = document.querySelector('.now-frame').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })()");
    await P("document.getElementById('now-menus').click()");
    await sleep(300);
    const menus = await P("(() => { const f = document.querySelector('.now-frame'), r = f.getBoundingClientRect(), c = document.getElementById('now-card'); return { now: document.documentElement.dataset.now, vis: getComputedStyle(document.getElementById('now-stage')).visibility, size: [Math.round(r.width), Math.round(r.height)], card: !c.hidden && c.getBoundingClientRect().height > 0, title: document.getElementById('now-game').textContent, focus: document.activeElement.id, mainInert: document.getElementById('main').inert }; })()");
    check("Menus hides the stage at its size and docks the card", menus.now === "menus" && menus.vis === "hidden" && Math.abs(menus.size[0] - size[0]) <= 20 && menus.size[1] === size[1] && menus.card && menus.title === "Rhapsody of Realms" && menus.focus === "room-h" && !menus.mainInert, { size, menus });
    check("the game is told it is hidden", (await E("window.__heard")).includes("hidden"), { heard: await E("window.__heard"), href: await E("location.href"), staged: await E("[parent === top, parent.location.pathname]"), src: await P("document.querySelector('.now-frame').getAttribute('src')") });
    // the card docks in every layout, the frame unmoved
    const docks = await P(`(async () => { const { setLayout } = await import("./launcher.js"); const out = {}; const f = document.querySelector(".now-frame"); for (const l of ["split", "rail", "tabs", "tiles", "ledger", "hall", "grid"]) { setLayout(l); await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); const r = document.getElementById("now-card").getBoundingClientRect(); out[l] = r.width > 100 && r.height > 40 && r.top >= 0 && document.querySelector(".now-frame") === f; } setLayout("split"); return out; })()`);
    check("the card docks in all seven layouts", Object.values(docks).every(Boolean) && Object.keys(docks).length === 7, docks);
    // the game's state reaches the card: a solo clock is paused, a live game runs on and says so
    await E(`parent.postMessage({ stage: "state", line: "0:42. Choose where.", clock: true }, location.origin)`);
    await sleep(200);
    const solo = await P("document.getElementById('now-flag').textContent");
    await E(`parent.postMessage({ stage: "state", line: "1:10.", clock: true, live: true }, location.origin)`);
    await sleep(200);
    const live = await P("[document.getElementById('now-flag').textContent, document.getElementById('now-pause').hidden]");
    check("the card: a solo clock pauses, a live game runs on and says so", solo === "Paused while you are in the menus." && live[0] === "Live. The clock is running." && live[1] === false, { solo, live });

    // 5. Return, and Alt+Home's switch, bring it back with the focus in it
    await P("document.getElementById('now-back').click()");
    await sleep(300);
    const back = await P("({ now: document.documentElement.dataset.now, focus: document.activeElement?.className, vis: getComputedStyle(document.getElementById('now-stage')).visibility, mainInert: document.getElementById('main').inert })");
    check("Return brings the game back, the focus in it", back.now === "stage" && back.focus === "now-frame" && back.vis === "visible" && back.mainInert, back);
    await P("dispatchEvent(new Event('overture-menus'))"); await sleep(150);
    const m1 = await P("document.documentElement.dataset.now");
    await P("dispatchEvent(new Event('overture-menus'))"); await sleep(150);
    check("Alt+Home switches between the game and the menus", m1 === "menus" && (await P("document.documentElement.dataset.now")) === "stage", m1);
    check("the game heard shown and hidden in turn", (await E("window.__heard.join(' ')")).endsWith("hidden shown hidden shown"), await E("window.__heard"));
    // All games inside the game is the menus, not the launcher inside itself
    await E(`(() => { const x = document.createElement("a"); x.href = "../site/home.html"; document.body.append(x); x.click(); x.remove(); })()`);
    await sleep(300);
    check("All games in the game opens the menus", (await P("document.documentElement.dataset.now")) === "menus" && (await childUrls(a)).length === 1, await childUrls(a));

    // 6. The frame rule: the launcher inside itself, and a frame inside a game, never load
    await P(`(() => { const g = document.createElement("iframe"); g.id = "x1"; g.src = "home.html"; document.body.append(g); })()`);
    await E(`(() => { const g = document.createElement("iframe"); g.src = "../site/about.html"; document.body.append(g); })()`);
    await sleep(1500);
    const tree = await childUrls(a);
    check("the frame rule: no launcher in a frame, no frame in a game", !tree.some((t) => /\/site\/home\.html/.test(t.url)) && tree.every((t) => !t.kids.some((u) => /about\.html/.test(u))), tree);
    await P("document.getElementById('x1')?.remove()");

    // 7. One game at a time: another asks first
    await P(CLICK("../play/banners.html"));
    await sleep(300);
    const asked = await P("(() => { const d = document.querySelector('dialog.now-ask'); return d && d.open ? d.textContent : null; })()");
    check("another game asks first", /Rhapsody of Realms is still on/.test(asked || "") && (await childUrls(a)).length === 1, asked);
    await P("document.querySelector('dialog.now-ask button').click()"); // Go back to Rhapsody of Realms
    await sleep(300);
    check("Go back keeps the first game", (await P("document.documentElement.dataset.now")) === "stage" && (await framed(a, "/play/inch.html")).ctx !== null, await childUrls(a));

    // 8. A frame that navigates mid-answer has its ask dropped
    f = await framed(a, "/play/inch.html");
    await a.page.evaluate(ASK("NAV", 60, 150), f.ctx); await sleep(1000);
    await a.page.evaluate(`(() => { const x = document.createElement("a"); x.href = "../play/garden.html"; document.body.append(x); x.click(); })()`, f.ctx);
    await sleep(2500);
    check("a frame that navigates mid-answer has its ask dropped", ai.seen.cut.includes("NAV"), ai.seen.cut);
    f = await framed(a, "/play/garden.html");
    await sleep(500);
    check("the card follows the page the frame went to", (await P("document.getElementById('now-title').textContent")) === "Floral Harmony", await P("document.getElementById('now-title').textContent"));

    // 9. A reload opens the game again at its Continue
    await a.page.call("Page.reload");
    await sleep(1500);
    for (let i = 0; i < 100 && !(await P("!!document.querySelector('.now-frame')").catch(() => false)); i++) await sleep(100);
    const re = await framed(a, "/play/garden.html");
    const src = await P("document.querySelector('.now-frame')?.getAttribute('src')");
    check("a reload opens the game again at its Continue", !!re.ctx && /\/play\/garden\.html#continue$/.test(src) && (await P("document.documentElement.dataset.now")) === "stage", { re, src });

    // 10. The shell's trips (desktop/frames.js goTo): a link from a second launch goes to the stage, which asks before it replaces
    // the game; Help's For testers opens in the launcher, the game kept and hidden
    const second = spawn(EXE, [`--user-data-dir=${a.profile}`, "overture-of-empires://play/inch"], { stdio: "ignore" });
    await new Promise((ok) => { second.once("exit", ok); setTimeout(ok, 10000); });
    let linkAsk = null;
    for (let i = 0; i < 50 && !linkAsk; i++) { await sleep(100); linkAsk = await P("(() => { const d = document.querySelector('dialog.now-ask'); return d && d.open ? d.textContent : null; })()"); }
    check("a link from a second launch goes to the stage, which asks first", /Floral Harmony is still on/.test(linkAsk || "") && /Rhapsody of Realms/.test(linkAsk || "") && (await P("location.pathname")) === "/site/home.html" && (await childUrls(a)).length === 1, { linkAsk, tree: await childUrls(a) });
    await P("document.querySelector('dialog.now-ask button').click()"); // Go back to Floral Harmony
    await sleep(300);
    await P(stageScript("hash", `${START}#testers`));
    await sleep(500);
    const testers = await P("({ now: document.documentElement.dataset.now, hash: location.hash, focus: document.activeElement?.id, frame: !!document.querySelector('.now-frame'), path: location.pathname })");
    check("Help's For testers opens in the launcher with the game kept", testers.now === "menus" && testers.hash === "#testers" && testers.focus === "kit-testers-h" && testers.frame && testers.path === "/site/home.html", testers);
    await P(stageScript("hash", START)); await sleep(200);
    check("a link to Home with the menus open leaves the game where it is", (await P("document.documentElement.dataset.now")) === "menus", await P("document.documentElement.dataset.now"));
    await P("document.getElementById('now-back').click()"); await sleep(300);

    // 11. Save and close mid-answer: the game is asked to keep, the frame goes and its ask is dropped
    await a.page.evaluate(ASK("GONE", 60, 150), re.ctx); await sleep(1000);
    await P("dispatchEvent(new Event('overture-menus'))"); await sleep(150);
    await P("document.getElementById('now-close').click()");
    await sleep(2500);
    const closed = await P("({ now: document.documentElement.dataset.now ?? null, frame: !!document.querySelector('.now-frame'), hidden: document.getElementById('now').hidden, kept: sessionStorage.getItem('capo-stage') })");
    check("Save and close takes the game off and drops its ask", closed.now === null && !closed.frame && closed.hidden && closed.kept === null && ai.seen.cut.includes("GONE"), { closed, cut: ai.seen.cut });
  } finally {
    await stop(a); ai.srv.close();
  }
  console.log(failed ? `${failed} failed` : "All clear.");
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
