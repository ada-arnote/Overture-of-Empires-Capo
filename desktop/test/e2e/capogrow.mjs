// SPDX-License-Identifier: AGPL-3.0-or-later
// End to end: Capo's screen for story rules 14 (docs/plans/capo-improve.md 1.3 to 1.5, mock-up 3; phase 3, lane F), in the real
// built app, on the launcher's stage. Not part of npm test. The harness is desktop/test/e2e/capowar.mjs's.
//   node desktop/tools/build.mjs --out <folder>/"Overture of Empires" --electron <Electron's dist folder>
//   node desktop/test/e2e/capogrow.mjs --exe "<folder>/Overture of Empires/Overture of Empires.exe"
// Real data (p115, the wiring pass): a new game of Poland is kept with no growth, and the page sets rules 14 up on opening
// (state.js startGrowth). The checks: the band shows the age's years left; the province card shows works and forts as pips,
// Build with cost and months in the era's words, and a BUILD order when pressed; a year's turn begins it and counts the year's
// sum and the standing, and the band shows the rank among every nation; a neighbour's card shows its temper and aim; the
// country sheet shows the standing, the year's sum and the army and fleet projects; and once the age is over the band opens
// the reckoning in lane C's words: the standing table with the player's row marked, the ambition, and Play on.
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

const TAP = `(() => { const c = document.getElementById("map"), r = c.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  for (const type of ["pointerdown", "pointerup"]) c.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: y, bubbles: true }));
  return !!document.querySelector("#card h2"); })()`;
// from the card in hand, walk its land borders until a province of another country's is open
const ABROAD = `(async () => { const seen = new Set();
  for (let i = 0; i < 12; i++) {
    const owner = document.querySelector("#card p.note")?.textContent || "";
    if (!owner.startsWith("Poland")) return owner;
    seen.add(document.querySelector("#card h2").textContent);
    const next = [...document.querySelectorAll("#card .near button")].find((b) => !seen.has(b.textContent));
    if (!next) return null;
    next.click(); await new Promise((ok) => setTimeout(ok, 150));
  }
  return null; })()`;

async function main() {
  const a = await start();
  const P = (x) => a.page.evaluate(x);
  try {
    await P(CLICK("../play/game.html"));
    let f = await framed(a, "/play/game.html");
    check("Capo opens on the stage", !!f.ctx, await childUrls(a));
    const E = (x) => a.page.evaluate(x, f.ctx);
    // keep a game and open it: extra(g) changes the kept one (as a string of code), or a new game of Poland is kept
    const keep = async (extra = "") => {
      const made = await P(`(async () => {
        const { newWorldGame } = await import("../src/story/turn.js");
        const old = JSON.parse(localStorage.getItem("capo-game-1") || "null")?.state;
        const g = old || newWorldGame("POL", "nation", "e2egrow");
        ${extra}
        localStorage.setItem("capo-accept-1", "1"); localStorage.setItem("capo-guide-1", "1");
        localStorage.setItem("capo-game-1", JSON.stringify({ state: g, past: [] }));
        return true;
      })()`).catch((e) => String(e));
      if (made !== true) console.log("could not keep a game:", made);
      await a.page.evaluate("location.reload()", f.ctx).catch(() => true);
      await sleep(1500);
      f = await framed(a, "/play/game.html");
      await until(() => a.page.evaluate("!!document.querySelector('#top button.go')", f.ctx), 150);
    };
    const kept = () => E("JSON.parse(localStorage.getItem('capo-game-1')).state");

    // a new game, opened: the page sets up rules 14's growth (state.js startGrowth) before the first turn
    await keep();
    const band = await until(() => E("document.querySelector('#top button.rank')?.getAttribute('aria-label') || null"), 100);
    check("before the first year's end the band shows the age's years left", band === "25 years left", band);

    // the province card: works and forts from g.dev, and Build with cost and months in the era's words
    await until(() => E(TAP), 50);
    const card = await E(`(() => { const g = document.querySelector("#card .grow"); return g && { name: document.querySelector("#card h2").textContent, tracks: [...g.querySelectorAll(".tracks li")].map((li) => li.textContent), build: [...g.querySelectorAll(".build button")].map((b) => [b.dataset.build, b.textContent, b.disabled]), note: g.querySelector(".build + .note")?.textContent }; })()`);
    check("the province card shows works and forts, 0 to 3", !!card && card.tracks.length === 2 && /^Works[●○]{3}\d of 3$/.test(card.tracks[0]) && /^Forts[●○]{3}\d of 3/.test(card.tracks[1]), card);
    check("a province with a capital or a ranked town starts with works", !!card && !card.tracks[0].startsWith("Works○○○"), card?.tracks);
    check("Build is offered with its cost and months, in today's words", !!card && /^Roads, rail and ports to \d · 2 coin · 12 months$/.test(card.build[0]?.[1]) && /^Fortifications to \d · 2 coin · 9 months$/.test(card.build[1]?.[1]) && card.build.every((b) => !b[2]), card?.build);
    check("the card says the projects running and the treasury", /^Projects running: 0 of [123]\. The treasury is \w+: \d+ coin of 20\.$/.test(card?.note || ""), card?.note);
    await E("document.querySelector('#card .build button[data-build=works]').click()");
    await sleep(300);
    const order = (await kept()).orders?.filter((o) => o.verb === "BUILD") || [];
    check("pressing Build gives a BUILD order as the rules read it", order.length === 1 && order[0].detail === "works" && /^[A-Z]{3}-\d+$/.test(order[0].target) && /^Begin works in .+\.$/.test(order[0].text), order);
    const pressed = await E("[...document.querySelectorAll('#card .build button')].map((b) => [b.textContent, b.disabled])");
    check("and the card says it is ordered", / · ordered$/.test(pressed[0]?.[0] || "") && pressed[0]?.[1] === true, pressed);

    // a year's turn: the rules begin the works, count the year's sum and the standing among nations
    await E("(() => { const j = [...document.querySelectorAll('#top select')].find((s) => [...s.options].some((o) => o.value === '1y')); j.value = '1y'; j.dispatchEvent(new Event('change')); return true; })()");
    await sleep(200);
    await E("document.querySelector('#top button.go').click()");
    const turned = await until(() => E("JSON.parse(localStorage.getItem('capo-game-1')).state.turn > 1 && !!document.querySelector('#top button.go:not([disabled])')"), 1200);
    const g1 = await kept(), id = order[0]?.target, works = g1.ledgers?.POL?.running?.find((r) => r.kind === "works" && r.id === id);
    check("the turn closes", !!turned, g1.turn);
    check("the rules began the works ordered", !!works || (g1.dev?.[id]?.works || 0) > (card ? Number(card.tracks[0].match(/(\d) of 3/)[1]) : 0), [g1.ledgers?.POL?.running, g1.dev?.[id]]);
    check("the year's end counts the player's standing and year", Number.isInteger(g1.rank?.rank) && g1.rank.of > 20 && Number.isInteger(g1.years?.POL?.net), [g1.rank, g1.years?.POL]);
    const ranked = await until(() => E("document.querySelector('#top button.rank')?.getAttribute('aria-label') || null"), 100);
    check("the band shows the rank among every nation and the years left", ranked === `Ranked ${g1.rank?.rank} of ${g1.rank?.of} among nations · 24 years left`, ranked);

    // a rival's card: its temper and aim, counted by the rules
    if (!(await E("!!document.querySelector('#card h2')"))) await until(() => E(TAP), 50);
    const abroad = await E(ABROAD);
    const rival = await E("[...document.querySelectorAll('#card li span')].map((s) => s.textContent).find((t) => t.startsWith('Temper:')) || null");
    check("a neighbour's card shows its temper and aim", !!abroad && /^Temper: [A-Z][a-z]+\. Aim: [^,]+(, \d+ of \d+)?\.$/.test(rival || ""), [abroad, rival]);

    // the country sheet: the standing and the year's sum in the era's words, and the country's own projects
    await E("document.querySelector('#top .who').click()");
    await sleep(500);
    const realm = await E(`(() => { const s = document.getElementById("sheet"), h = [...s.querySelectorAll("h3")].find((x) => x.textContent === "Your country's standing"); return h && { lines: [...h.nextElementSibling.querySelectorAll("li")].map((li) => li.textContent), build: [...s.querySelectorAll(".build button")].map((b) => b.textContent), building: [...s.querySelectorAll("h3")].find((x) => x.textContent === "Projects")?.nextElementSibling?.textContent || "" }; })()`);
    check("the country sheet shows the standing among nations", !!realm && realm.lines.some((t) => new RegExp(`^Poland ranks \\w+ of ${g1.rank?.of} among nations, with a standing of ${g1.rank?.total}: land \\+\\d+`).test(t)), realm?.lines);
    check("and the year's sum with the coin", !!realm && realm.lines.some((t) => /^The year's (accounts|sum) for Poland: .+; the treasury stands \w+, at \d+ coin\.$/.test(t)), realm?.lines);
    check("and the army, the fleet and the council's choice", !!realm && /^A larger army to 1 · /.test(realm.build[0] || "") && /^A fleet · /.test(realm.build[1] || "") && realm.build[2] === "Let the council choose", realm?.build);

    // the end of the age: the age's first day moved back, so it is over; the band opens the reckoning
    await keep(`g.age = { start: "2015-01-01", years: 10 }; delete g.reckoned;`);
    const over = await until(() => E("document.querySelector('#top button.rank')?.getAttribute('aria-label') || null"), 100);
    check("past the age's end the band says so", over === `Ranked ${g1.rank?.rank} of ${g1.rank?.of} among nations · the age is over`, over);
    await E("document.querySelector('#top button.rank').click()");
    await sleep(400);
    const end = await E(`(() => { const d = document.querySelector("dialog.ending.age[open]"); return d && { eyebrow: d.querySelector(".eyebrow").textContent, h2: d.querySelector("h2").textContent, tale: d.querySelector("p.tale")?.textContent, rows: [...d.querySelectorAll("table.standing tr")].slice(1).map((tr) => [tr.className, tr.textContent]), heads: [...d.querySelectorAll("h3")].map((h) => h.textContent), go: [...d.querySelectorAll("button")].map((b) => b.textContent) }; })()`);
    check("the reckoning opens with the age's years", end?.h2 === "Poland, 2015 to 2025" && /^The (reckoning of the age|age is over)$/.test(end?.eyebrow || ""), end && [end.eyebrow, end.h2]);
    check("the reckoning's words, with the rank among every nation", new RegExp(`Poland (ranks \\w+ of ${g1.rank?.of} among nations|\\w+ of ${g1.rank?.of} nations)`).test(end?.tale || ""), end?.tale);
    check("the standing table, the player's row marked", !!end && end.rows.length >= 3 && end.rows.some(([c, t]) => c === "me" && t.startsWith(`${g1.rank?.rank}Poland`)), end?.rows);
    check("the ambition heading", !!end && end.heads.includes("Your ambition"), end?.heads);
    check("and Play on", !!end && end.go[0] === "Play on", end?.go);
    await E("[...document.querySelectorAll('dialog.ending.age button')].find((b) => b.textContent === 'Play on').click()");
    await sleep(300);
    check("Play on closes it and the game goes on", await E("!document.querySelector('dialog.ending.age') && !!document.querySelector('#top button.go:not([disabled])')"), null);
  } finally {
    await stop(a);
  }
  console.log(failed ? `${failed} failed` : "All clear.");
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
