// SPDX-License-Identifier: AGPL-3.0-or-later
// End to end, before a release: every game and rule set the desktop app offers, started for real in a real build.
// Not part of npm test. Run from the repository, with Electron's own files (nothing is downloaded):
//   node desktop/test/e2e/all-sets.mjs --electron <Electron's dist folder> [--work <empty scratch folder>] [--only banners,glass,capo,...]
// --only takes game keys from src/core/targets.js's CATALOGUE, and "campaign" (Concerto of Conquest' legacy campaign) and
// "capo" (the story game). Left out, all of them run. Split a long run with --only.
// It builds the app into the work folder (a temp folder if left out), starts it once with its own profile
// (--user-data-dir) and a free --remote-debugging-port, and drives the window with Node's WebSocket (DevTools).
// For each table game, reached from Home's own link:
//   the setup offers exactly the catalogue's rule sets, and its expansions across the sets (nothing missing, nothing extra);
//   each rule set, with no expansion and with each expansion alone, at the fewest and the most seats, starts from
//   "Choose your own" and Begin, with every seat a bot (the bots play) or, where the page plays one person alone (An Inch
//   of Ink in real time), the first move the page offers; a few moves are played; the saved options are the ones chosen;
//   the board draws (a canvas, WebGL or flat, or the flat SVG board); no console errors.
//   For one combination a game: Save to a file, Leave to the title, then Open a saved game from the app's list.
// Mode: bots only. Link and live need a second person and are skipped.
// Concerto of Conquest' legacy campaign: begun from its own sheet, a few moves played.
// The Capo story game: each built-in start, and one world rolled from a new seed, begun through the wizard, one turn
// advanced by the rules alone (no AI); one of them saved and opened again from the app's list.
// Prints a table: game, set, expansion, seats, result. Exits 1 on any failure; the work folder is then kept.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOGUE } from "../../../src/core/targets.js";
import { PRESETS } from "../../../src/story/presets.js";
import { SCENARIOS } from "../../../src/story/scenarios.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const NAME = "Overture of Empires";
const APP = "overture://app/";
const HOME = `${APP}site/home.html`;
const STYLES = { classic: "Traditional", ours: "Capo", custom: "Custom" };
const MOVES = 4; // moves to see played in each start

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const say = (s) => console.log(s);

/** A random free port between 20000 and 40000. */
async function freePort() {
  for (let i = 0; i < 50; i++) {
    const p = 20000 + Math.floor(Math.random() * 20000);
    const ok = await new Promise((done) => { const s = createServer().once("error", () => done(false)).listen(p, "127.0.0.1", () => s.close(() => done(true))); });
    if (ok) return p;
  }
  throw new Error("no free port found");
}

/** One DevTools connection to the app's page: calls, and events kept for whoever asks. */
async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0;
  const wait = new Map(), on = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && wait.has(d.id)) { const w = wait.get(d.id); wait.delete(d.id); if (d.error) w.no(new Error(`${d.error.message}`)); else w.ok(d.result); return; }
    for (const f of on) f(d);
  };
  const send = (method, params = {}) => new Promise((ok, no) => { const n = ++id; wait.set(n, { ok, no }); ws.send(JSON.stringify({ id: n, method, params })); });
  return { send, on: (f) => on.push(f), close: () => ws.close() };
}

// What runs in the page: small helpers to find and press what a person would.
const H = String.raw`
const $ = (id) => document.getElementById(id);
const vis = (e) => !!e && e.getClientRects().length > 0 && !e.closest("[hidden]");
const txt = (e) => (e?.textContent || "").replace(/\s+/g, " ").trim();
const own = (b) => [...b.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join("").trim();
const btn = (text, root = document) => [...root.querySelectorAll("button")].find((b) => vis(b) && !b.disabled && (txt(b) === text || txt(b).startsWith(text)));
const press = (text, root) => { const b = btn(text, root); if (!b) throw new Error("no button " + JSON.stringify(text)); b.click(); return true; };
const pick = (sel, value) => { const s = document.querySelector(sel); if (!s) throw new Error("no " + sel); s.value = String(value); s.dispatchEvent(new Event("change")); };
const board = (root) => {
  const all = [...root.querySelectorAll("canvas, svg")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 40 && r.height > 40; });
  for (const c of all) if (c.tagName === "CANVAS") { if (c.getContext("webgl2") || c.getContext("webgl")) return "webgl"; }
  if (all.some((c) => c.tagName === "CANVAS")) return "flat canvas";
  return all.length ? "flat svg" : "";
};
`;

/** The app, started on its own profile; the page's connection, and the errors it reports. */
export async function startApp(exe, profile) {
  const port = await freePort();
  const child = spawn(exe, [`--user-data-dir=${profile}`, `--remote-debugging-port=${port}`], { stdio: "ignore" });
  const gone = new Promise((ok) => child.once("exit", ok));
  const at = `http://127.0.0.1:${port}`;
  let page = null;
  for (let i = 0; i < 300 && !page; i++) {
    await sleep(100);
    try { page = (await (await fetch(`${at}/json/list`)).json()).find((t) => t.type === "page" && t.url.startsWith(APP)); } catch { /* not up yet */ }
  }
  if (!page) { try { execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" }); } catch { /* gone */ } throw new Error("the app did not come up in 30 seconds"); }
  const { webSocketDebuggerUrl: browser } = await (await fetch(`${at}/json/version`)).json();
  const b = await connect(browser);
  const helpers = ((await b.send("SystemInfo.getProcessInfo")).processInfo ?? []).map((p) => p.id);
  b.close();
  const c = await connect(page.webSocketDebuggerUrl);
  const errors = [];
  c.on((d) => {
    if (d.method === "Runtime.exceptionThrown") errors.push(`exception: ${d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text}`.slice(0, 400));
    else if (d.method === "Runtime.consoleAPICalled" && (d.params.type === "error" || d.params.type === "assert")) errors.push(`console.${d.params.type}: ${d.params.args.map((a) => a.value ?? a.description ?? "").join(" ")}`.slice(0, 400));
    else if (d.method === "Log.entryAdded" && d.params.entry.level === "error") errors.push(`log: ${d.params.entry.text} ${d.params.entry.url || ""}`.slice(0, 400));
    else if (d.method === "Page.javascriptDialogOpening") { errors.push(`a ${d.params.type} box: ${d.params.message}`); c.send("Page.handleJavaScriptDialog", { accept: false }).catch(() => {}); }
  });
  for (const m of ["Runtime.enable", "Log.enable", "Page.enable"]) await c.send(m);
  const ev = async (code) => {
    const r = await c.send("Runtime.evaluate", { expression: `(async () => { ${H}\n${code}\n})()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`in the page: ${r.exceptionDetails.exception?.description?.split("\n")[0] || r.exceptionDetails.text}`);
    return r.result.value;
  };
  const until = async (code, ms, what) => {
    const end = Date.now() + ms;
    let last;
    for (;;) {
      try { last = await ev(code); } catch (e) { last = undefined; if (Date.now() > end) throw e; }
      if (last) return last;
      if (Date.now() > end) throw new Error(`waited ${ms / 1000} s for ${what}`);
      await sleep(150);
    }
  };
  const go = async (url) => {
    await c.send("Page.navigate", { url });
    // the address without its hash: the launcher's Home writes its place there (#home) as it loads
    await until(`return location.href.split("#")[0] === ${JSON.stringify(url.split("#")[0])} && document.readyState === "complete"`, 20000, `${url} to load`);
  };
  const stop = async () => {
    c.close();
    try { execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" }); } catch { /* gone already */ }
    await gone;
    for (const id of helpers) { try { process.kill(id); } catch { /* gone already */ } }
    await sleep(500);
  };
  return { ev, until, go, errors, stop, pid: child.pid };
}

const rows = [];
function row(game, set, exp, seats, result) { rows.push({ game, set, exp, seats, result }); say(`  ${[game, set, exp, seats].join(" / ")}: ${result}`); }

/** What a table game's stored game says: moves so far and the options, from the page's own keeping (table.js keep()). */
const keptOf = (key) => `const s = JSON.parse(localStorage.getItem("capo-${key}-2") || "null"); if (!s) return null; const f = typeof s.save === "string" ? JSON.parse(s.save) : s.save; return { moves: f.moves.length, options: f.options, seed: f.seed, list: f.moves };`;
const overNow = `($("after") && !$("after").hidden) || ($("sheet").open && $("sheet").classList.contains("end"))`;

/** The title card: the sets, the expansions and the seat counts it offers now. */
const offered = `
  const sets = [...$("style").querySelectorAll("button")].filter((b) => b.getAttribute("aria-disabled") !== "true").map(own);
  const exps = [...document.querySelectorAll(".exps button")].map((b) => b.getAttribute("aria-describedby").slice(4));
  const seats = vis($("count")) ? [...$("count").querySelectorAll("button")].map((b) => Number(own(b))) : [];
  return { sets, exps, seats };`;

/** Choose a set (and Rhapsody of Realms's clock) on the title card. */
const chooseSet = (set, live) => `
  if (!$("own").open) $("own").querySelector("summary").click();
  const b = [...$("style").querySelectorAll("button")].find((x) => own(x) === ${JSON.stringify(STYLES[set])});
  if (!b) throw new Error("the set is not offered");
  if (b.getAttribute("aria-checked") !== "true") b.click();
  ${live === undefined ? "" : `pick('select[name="live"]', ${JSON.stringify(String(live))});`}
  return true;`;

/** The game is on: the title gone, the board drawn. */
const begun = `return document.body.classList.contains("menu") ? false : !$("bar").hidden;`;

async function tableGame(app, key, work) {
  const cat = CATALOGUE[key];
  say(`${key}:`);
  await app.go(HOME);
  const href = await app.until(`const a = [...document.querySelectorAll("#games a, #early a")].find((x) => x.getAttribute("href").endsWith("/${key}.html")); return a && a.href;`, 15000, `Home's link to ${key}`);
  await app.go(href);
  await app.until(`return $("style") && $("style").children.length > 0 && !!$("stage").firstChild`, 20000, "the title card");
  // what the setup offers, set by set (and, in Rhapsody of Realms's Custom, clock by clock)
  const variants = [];
  const first = await app.ev(offered);
  const sets = first.sets.map((l) => Object.keys(STYLES).find((k) => STYLES[k] === l) ?? l);
  const want = [...cat.sets].sort().join(","), got = [...sets].sort().join(",");
  const expsSeen = new Set();
  for (const set of sets.filter((s) => STYLES[s])) {
    for (const live of key === "inch" && set === "custom" ? [true, false] : [undefined]) {
      await app.ev(chooseSet(set, live));
      await sleep(150);
      const o = await app.ev(offered);
      o.exps.forEach((x) => expsSeen.add(x));
      variants.push({ set, live, exps: o.exps, seats: o.seats });
    }
  }
  const expWant = [...cat.expansions].sort().join(","), expGot = [...expsSeen].sort().join(",");
  const setupOk = want === got && expWant === expGot;
  row(key, "setup", "-", "-", setupOk ? `ok: sets ${got}; expansions ${expGot || "none"}` : `FAIL: sets ${got} (catalogue ${want}); expansions ${expGot || "none"} (catalogue ${expWant || "none"})`);
  app.errors.length = 0;
  let saved = false;
  for (const v of variants) {
    const seatsList = v.seats.length ? [...new Set([Math.min(...v.seats), Math.max(...v.seats)])] : [null];
    for (const exp of [null, ...v.exps]) {
      for (const seats of seatsList) {
        const set = v.live === undefined ? v.set : `${v.set} (${v.live ? "real time" : "turns"})`;
        let result;
        try {
          const r = await startTable(app, key, v, exp, seats, !saved, work);
          if (r.saved) saved = true;
          result = `ok: ${r.moves} moves${r.over ? ", over" : ""}, ${r.board}${r.saved ? ", saved and opened again" : ""}`;
        } catch (e) { result = `FAIL: ${e.message}`; }
        row(key, set, exp || "none", seats ?? "1 + nations", result);
      }
    }
  }
}

/** One start: set up through the title card, Begin, play, check. */
async function startTable(app, key, v, exp, seats, trySave, work) {
  await app.go(await app.ev("return location.href.split('#')[0]"));
  await app.until(`return $("style") && $("style").children.length > 0 && !!$("stage").firstChild`, 20000, "the title card");
  app.errors.length = 0;
  await app.ev(chooseSet(v.set, v.live));
  if (seats !== null) await app.ev(`const b = [...$("count").querySelectorAll("button")].find((x) => own(x) === "${seats}"); if (!b) throw new Error("no seat count ${seats}"); b.click(); return true;`);
  // each expansion off but the one asked for
  await app.ev(`for (let i = 0; i < 12; i++) { const b = [...document.querySelectorAll(".exps button")].find((x) => (x.getAttribute("aria-pressed") === "true") !== (x.getAttribute("aria-describedby") === "exp-${exp}")); if (!b) return true; b.click(); } throw new Error("the expansions would not set");`);
  // every seat a bot (the bots play), unless the page plays one person alone
  await app.ev(`if (!vis($("who"))) return true; [...$("who").querySelectorAll("select")].forEach((s) => { s.value = "easy"; s.dispatchEvent(new Event("change")); }); return true;`);
  await app.ev(`press("Begin", $("title")); return true;`);
  await sleep(200);
  await app.ev(`if ($("sheet").open && txt($("sheet-title")) === "Replace your game?") press("Start the new game", $("sheet")); return true;`);
  await app.until(begun, 15000, "the game to begin");
  // a person alone (real time): the first move the page offers, then on, until the moves are made
  const end = Date.now() + 40000;
  let k = null, over = false;
  for (;;) {
    k = await app.ev(keptOf(key));
    over = await app.ev(`return !!(${overNow})`);
    if (over || (k && k.moves >= MOVES)) break;
    if (Date.now() > end) throw new Error(`only ${k?.moves ?? 0} moves in 40 s`);
    await app.ev(`
      if ($("sheet").open && !$("sheet").classList.contains("end") && vis($("sheet-close"))) { $("sheet-close").click(); return; }
      const list = $("live-list"), go = $("live-go");
      if (list && vis(list) && go && !go.disabled) { const r = list.querySelector("[role=radio]:not(:disabled)"); if (r && !list.querySelector("[aria-checked=true]")) r.click(); go.click(); }`);
    await sleep(300);
  }
  const b = await app.ev(`return board($("stage"))`);
  if (!b) throw new Error("no board drawn");
  // the options kept are the ones chosen (a game over keeps nothing: then the moves were seen instead)
  if (k) {
    const o = k.options;
    if ((o.style ?? CATALOGUE[key].normal) !== v.set) throw new Error(`the game kept set ${o.style}, not ${v.set}`);
    for (const x of CATALOGUE[key].expansions) if (!!o[x] !== (x === exp)) throw new Error(`the game kept ${x} ${!!o[x]}`);
    if (seats !== null && o.seats !== seats) throw new Error(`the game kept ${o.seats} seats, not ${seats}`);
    if (v.live !== undefined && !!o.live !== v.live) throw new Error(`the game kept live ${o.live}`);
  }
  await sleep(300);
  if (app.errors.length) throw new Error(`console: ${app.errors.join(" | ")}`);
  let savedOk = false;
  if (trySave && k && !over) { await saveAndOpen(app, key, work); savedOk = true; }
  return { moves: over ? "all" : k.moves, over, board: b, saved: savedOk };
}

/** The save just written into the app's saves folder (the page's toast may be replaced by a bot's move at once). */
async function newSave(dir, prefix, since) {
  for (let i = 0; i < 100; i++) {
    const fresh = existsSync(dir) ? readdirSync(dir).filter((f) => f.startsWith(prefix) && f.endsWith(".json") && statSync(path.join(dir, f)).mtimeMs >= since) : [];
    if (fresh.length) return fresh.sort((a, b) => statSync(path.join(dir, b)).mtimeMs - statSync(path.join(dir, a)).mtimeMs)[0].slice(0, -5);
    await sleep(100);
  }
  throw new Error("no save written to the app's saves folder in 10 s");
}

/** Save to a file from the menu, Leave to the title, then open it from the app's own list; the same game comes back. */
async function saveAndOpen(app, key, work) {
  await app.ev(`$("menu").click(); return true;`);
  await app.until(`return !!btn("Save to a file", $("sheet"))`, 5000, "the menu");
  const dir = path.join(work, "profile", "saves", "table"), before = Date.now() - 1000;
  await app.ev(`press("Save to a file", $("sheet")); return true;`);
  const name = await newSave(dir, `${key}-`, before);
  const file = JSON.parse(readFileSync(path.join(dir, `${name}.json`), "utf8"));
  const data = typeof file === "string" ? JSON.parse(file) : file;
  await app.ev(`$("menu").click(); return true;`);
  await app.until(`return !!btn("Leave to the title", $("sheet"))`, 5000, "the menu again");
  await app.ev(`press("Leave to the title", $("sheet")); press("Leave to the title", $("sheet")); return true;`);
  await app.until(`return !document.body.classList.contains("menu") ? false : !$("title").hidden`, 5000, "the title");
  await app.ev(`$("open").click(); return true;`);
  await app.until(`return !!document.querySelector('#sheet button[aria-label="Open ${name}"]')`, 10000, `${name} in the app's list`);
  await app.ev(`document.querySelector('#sheet button[aria-label="Open ${name}"]').click(); return true;`);
  await sleep(300);
  await app.ev(`if ($("sheet").open && txt($("sheet-title")) === "Replace your game?") press("Open the saved game", $("sheet")); return true;`);
  await app.until(begun, 10000, "the saved game to open");
  const k = await app.until(keptOf(key).replace(/return \{/, "return f.seed === " + JSON.stringify(data.seed) + " && {"), 10000, "the opened game to be kept");
  if (JSON.stringify(k.list.slice(0, data.moves.length)) !== JSON.stringify(data.moves)) throw new Error("the opened game's moves differ from the save's");
  if (!(await app.ev(`return board($("stage"))`))) throw new Error("no board drawn after opening");
  await sleep(300);
  if (app.errors.length) throw new Error(`console after opening: ${app.errors.join(" | ")}`);
}

/** Concerto of Conquest' legacy campaign: begun from its sheet with bots in every seat, a few moves played. */
async function campaign(app) {
  say("campaign:");
  let result;
  try {
    await app.go(`${APP}play/banners.html`);
    await app.until(`return $("style") && $("style").children.length > 0`, 20000, "the title card");
    app.errors.length = 0;
    await app.ev(`if (!$("own").open) $("own").querySelector("summary").click(); $("campaign").click(); return true;`);
    await app.until(`return txt($("sheet-title")) === "Campaign (early)"`, 5000, "the campaign sheet");
    await app.ev(`if (btn("Start a new campaign in its place", $("sheet"))) { press("Start a new campaign in its place", $("sheet")); press("Start a new campaign in its place", $("sheet")); } return true;`);
    await app.until(`return !!btn("Begin the campaign", $("sheet"))`, 5000, "a new campaign's form");
    await app.ev(`[...$("sheet").querySelectorAll("select")].forEach((s) => { s.value = "easy"; s.dispatchEvent(new Event("change")); }); press("Begin the campaign", $("sheet")); return true;`);
    await app.until(begun, 15000, "the campaign's first game");
    const k = await app.until(`const k = (() => { ${keptOf("banners")} })(); return (k && k.moves >= ${MOVES} && k) || (${overNow})`, 40000, `${MOVES} moves`);
    if (k !== true && !k.options.marks) throw new Error("the game has no campaign marks");
    if (!(await app.ev(`return localStorage.getItem("capo-banners-campaign")`))) throw new Error("no campaign kept");
    const b = await app.ev(`return board($("stage"))`);
    if (!b) throw new Error("no board drawn");
    await sleep(300);
    if (app.errors.length) throw new Error(`console: ${app.errors.join(" | ")}`);
    result = `ok: ${k === true ? "over" : `${k.moves} moves`}, ${b}`;
  } catch (e) { result = `FAIL: ${e.message}`; }
  row("banners", "legacy campaign", "-", "3", result);
}

/** The Capo story game: each built-in start and one rolled world, begun through the wizard, one turn by the rules alone. */
async function story(app, work) {
  say("capo:");
  const starts = [...SCENARIOS, ...PRESETS];
  await app.go(`${APP}play/game.html`);
  await leaveStory(app);
  const ids = await app.ev(`return [...document.querySelectorAll("input[name=scenario]")].map((r) => r.value)`);
  const missing = starts.map((s) => s.id).filter((id) => !ids.includes(id)), extra = ids.filter((id) => !starts.some((s) => s.id === id));
  row("capo", "starts", "-", "-", missing.length || extra.length ? `FAIL: missing ${missing.join(", ") || "none"}; extra ${extra.join(", ") || "none"}` : `ok: ${ids.length} starts`);
  const rolled = starts.find((s) => s.world && !Object.keys(s.owners || {}).length);
  const runs = [...starts.map((s) => ({ id: s.id })), ...(rolled ? [{ id: rolled.id, roll: true }] : [])];
  let saved = false;
  for (const r of runs) {
    let result;
    try {
      const turn = await storyStart(app, r);
      result = `ok: turn ${turn}`;
      if (!saved) { await storySave(app, work); saved = true; result += ", saved and opened again"; }
    } catch (e) { result = `FAIL: ${e.message}`; }
    row("capo", r.roll ? `${r.id}, a new seed` : r.id, "-", "-", result);
  }
}

/** The story page, back at its first screen: a game in play is left from the Game menu's New game. */
async function leaveStory(app) {
  await app.until(`return vis($("top")) || $("start").classList.contains("open")`, 30000, "the story page");
  if (await app.ev(`return vis($("top"))`)) {
    await app.ev(`document.querySelector("#top button.menu").click(); return true;`);
    await app.until(`return !!btn("New game", $("sheet"))`, 5000, "the Game menu");
    await app.ev(`press("New game", $("sheet")); return true;`);
    await app.until(`return !!btn("Leave", document.querySelector("dialog[open]"))`, 5000, "the question");
    await app.ev(`press("Leave", document.querySelector("dialog[open]")); return true;`);
    await app.until(`return $("start").classList.contains("open") && !!document.querySelector("input[name=scenario]")`, 30000, "the first screen");
  }
}

async function storyStart(app, r) {
  await app.go(`${APP}play/game.html`);
  await leaveStory(app);
  app.errors.length = 0;
  await app.ev(`const i = document.querySelector('input[name=scenario][value="${r.id}"]'); if (!i) throw new Error("no start ${r.id}"); i.checked = true; i.dispatchEvent(new Event("change")); return true;`);
  await app.until(`const i = document.querySelector('input[name=scenario][value="${r.id}"]'); return i && i.checked && !!btn("Next: your country")`, 30000, "the start to be chosen");
  if (r.roll) {
    const was = await app.ev(`return document.querySelector('input[aria-label="This world\\'s seed"]').value`);
    await app.ev(`press("Roll a new world"); return true;`);
    await app.until(`const s = document.querySelector('input[aria-label="This world\\'s seed"]'); return s && s.value !== ${JSON.stringify(was)}`, 30000, "a new world");
  }
  await app.ev(`press("Next: your country"); return true;`);
  await app.until(`return !!document.querySelector('input[aria-label="Your country"]')`, 10000, "the country step");
  await app.ev(`const p = document.querySelector('input[aria-label="Your country"]'); p.value = "a"; p.dispatchEvent(new Event("input")); const li = document.querySelector("#country-hints li"); if (!li) throw new Error("no country offered"); li.click(); return true;`);
  await app.ev(`press("Next: you"); return true;`);
  await app.until(`return !!btn("Next: begin")`, 10000, "the you step");
  await app.ev(`press("Next: begin"); return true;`);
  await app.until(`return !!btn("Begin", $("start-box"))`, 10000, "the begin step");
  await app.ev(`press("Begin", $("start-box")); return true;`);
  await sleep(300);
  await app.ev(`const t = $("accept-adult"); if (t) { t.checked = true; press("Accept and begin"); } return true;`);
  await app.until(`return vis($("top")) && txt($("top")).includes("Turn 1")`, 30000, "the game to begin");
  await app.ev(`press("Advance", $("top")); return true;`);
  const end = Date.now() + 30000;
  while (!(await app.ev(`return txt($("top")).includes("Turn 2")`))) {
    if (Date.now() > end) throw new Error("no second turn in 30 s");
    await app.ev(`const s = $("sheet"); for (const t of ["Play by the rules, no AI", "Advance by the rules"]) if (btn(t, s)) { press(t, s); break; } return true;`);
    await sleep(300);
  }
  const b = await app.ev(`return board(document.body)`);
  if (!b) throw new Error("no map drawn");
  await sleep(300);
  if (app.errors.length) throw new Error(`console: ${app.errors.join(" | ")}`);
  return 2;
}

/** The story game in play: Save to a file, then Open a file from the app's list; the same game comes back. */
async function storySave(app, work) {
  const menu = async () => {
    await app.ev(`if (!btn("Save to a file", $("sheet"))) document.querySelector("#top button.menu").click(); return true;`);
    await app.until(`return !!btn("Save to a file", $("sheet"))`, 5000, "the Game menu");
  };
  await menu();
  const dir = path.join(work, "profile", "saves", "story"), before = Date.now() - 1000;
  await app.ev(`press("Save to a file", $("sheet")); return true;`);
  const name = await newSave(dir, "capo-", before);
  const data = JSON.parse(readFileSync(path.join(dir, `${name}.json`), "utf8"));
  await menu();
  await app.ev(`press("Open a file", $("sheet")); return true;`);
  await app.until(`return !!btn("Choose a file", document.querySelector("dialog[open]"))`, 5000, "the question");
  await app.ev(`press("Choose a file", document.querySelector("dialog[open]")); return true;`);
  await app.until(`return !!document.querySelector('dialog[open] button[aria-label="Open ${name}"]')`, 10000, `${name} in the app's list`);
  await app.ev(`document.querySelector('dialog[open] button[aria-label="Open ${name}"]').click(); return true;`);
  const k = await app.until(`const s = JSON.parse(localStorage.getItem("capo-game-1") || "null"); return s && s.state && s.state.turn === ${data.turn} && s.state.player === ${JSON.stringify(data.player)} && s.state.seed === ${JSON.stringify(data.seed)} && s.state.turn`, 15000, "the opened game to be kept");
  if (!(await app.ev(`return vis($("top")) && txt($("top")).includes("Turn ${k}")`))) throw new Error("the opened game is not in play");
  await sleep(300);
  if (app.errors.length) throw new Error(`console after opening: ${app.errors.join(" | ")}`);
}

/** The game, once: Bot speed Fast and Motion Reduced, through a table page's own Settings. */
async function settle(app) {
  await app.go(`${APP}play/glass.html`);
  await app.until(`return !!btn("Settings", $("title"))`, 20000, "the title card");
  await app.ev(`press("Settings", $("title")); return true;`);
  await app.until(`return !!$("sheet").querySelector('[aria-label="Bot speed"]')`, 5000, "the settings");
  await app.ev(`for (const [row, v] of [["Bot speed", "Fast"], ["Motion", "Reduced"], ["Sound", "Off"]]) { const b = [...$("sheet").querySelector('[aria-label="' + row + '"]').querySelectorAll("button")].find((x) => own(x) === v); b.click(); } $("sheet-close").click(); return true;`);
  const s = await app.ev(`return JSON.parse(localStorage.getItem("capo-settings") || "{}")`);
  if (s.speed !== "fast" || s.motion !== "reduced") throw new Error("the settings did not take");
}

function table() {
  const head = ["game", "set", "expansion", "seats", "result"], all = [head, ...rows.map((r) => [r.game, r.set, r.exp, String(r.seats), r.result])];
  const w = head.map((_, i) => Math.max(...all.map((r) => (i < 4 ? r[i].length : 0))));
  for (const r of all) say(r.map((c, i) => (i < 4 ? c.padEnd(w[i]) : c)).join("  "));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  const electron = arg("--electron");
  if (!electron) { console.error("needs --electron <Electron's dist folder>"); process.exit(2); }
  const games = Object.keys(CATALOGUE), every = [...games, "campaign", "capo"];
  const only = arg("--only") ? arg("--only").split(",") : every;
  const unknown = only.filter((x) => !every.includes(x));
  if (unknown.length) { console.error(`unknown: ${unknown.join(", ")}; known: ${every.join(", ")}`); process.exit(2); }
  const work = path.resolve(arg("--work") ?? mkdtempSync(path.join(os.tmpdir(), "overture-e2e-sets-")));
  let app = null, failed = false;
  try {
    execFileSync(process.execPath, [path.join(ROOT, "desktop", "tools", "build.mjs"), "--out", path.join(work, "build"), "--electron", path.resolve(electron)], { stdio: "inherit" });
    app = await startApp(path.join(work, "build", `${NAME}.exe`), path.join(work, "profile"));
    await settle(app);
    for (const g of games) if (only.includes(g)) await tableGame(app, g, work);
    if (only.includes("campaign")) await campaign(app);
    if (only.includes("capo")) await story(app, work);
  } catch (e) {
    rows.push({ game: "run", set: "-", exp: "-", seats: "-", result: `FAIL: ${e.message}` });
    console.error(e.stack);
  } finally {
    if (app) await app.stop();
  }
  say("");
  table();
  failed = rows.some((r) => r.result.startsWith("FAIL"));
  say(`\n${rows.length} rows, ${rows.filter((r) => r.result.startsWith("FAIL")).length} failed.`);
  if (failed) { writeFileSync(path.join(work, "failed.txt"), rows.filter((r) => r.result.startsWith("FAIL")).map((r) => JSON.stringify(r)).join("\n") + "\n"); say(`Work folder kept: ${work}`); process.exit(1); }
  rmSync(work, { recursive: true, force: true });
}
