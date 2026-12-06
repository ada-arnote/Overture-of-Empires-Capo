// SPDX-License-Identifier: AGPL-3.0-or-later
// End to end: Capo's screen for story rules 14 (docs/plans/capo-improve.md 1.3 to 1.5, mock-up 3; phase 3, lane F), in the real
// built app, on the launcher's stage. Not part of npm test. The harness is desktop/test/e2e/capowar.mjs's.
//   node desktop/tools/build.mjs --out <folder>/"Overture of Empires" --electron <Electron's dist folder>
//   node desktop/test/e2e/capogrow.mjs --exe "<folder>/Overture of Empires/Overture of Empires.exe"
// The game is kept in the shape lane A is expected to keep rules 14 (site/capogrow.js FIELDS: g.dev, g.ledgers, g.tempers,
// g.ranked, g.years), so the screen is checked before the rules are wired. The checks: the band shows the rank among nations and
// the age's years left; the province card shows works and forts as pips, the fort's part, Build with cost and months, and a
// BUILD order when pressed; a project running shows its months left and the same kind "after this one"; the country sheet shows
// the standing, the year's sum and the army and fleet projects; a rival's card shows its temper and aim; and once the age is
// over the band opens the reckoning: the standing table with the player's row marked, the ambition's grade, and Play on.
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
    const keep = async (extra) => {
      const made = await P(`(async () => {
        const { newWorldGame } = await import("../src/story/turn.js");
        const { newLedger } = await import("../src/story/develop.js");
        const old = JSON.parse(localStorage.getItem("capo-game-1") || "null")?.state;
        const g = old || Object.assign(newWorldGame("POL", "nation", "e2egrow"), { date: "2027-03-14", turn: 14, age: { years: 25, from: "2026-12-01" } });
        Object.assign(g, {
          dev: g.dev || {}, ledgers: g.ledgers || { POL: { ...newLedger(10), coin: 9, running: [] } },
          tempers: Object.fromEntries(["RUS", "BLR", "UKR", "LTU", "DEU", "CZE", "SVK"].map((c) => [c, ["revanchist", "friends"]])),
          ranked: { table: [["RUS", 40, 1], ["POL", 31, 2], ["DEU", 30, 3]], parts: { POL: [["land", 48], ["works", 2]] } },
          years: { POL: { sum: { income: 3, upkeep: 1, net: 2, parts: [["works", 3], ["wars", -1]] }, coin: 9, step: 2 } },
          goal: { id: "friends", since: "2023-01-01", mark: "2023-01-01", base: 16, at: 2024 * 12, need: 3 }, // ambitions.js keepAmbition keeps no at until lane B's saves.js does: held 0 until then
        }, ${JSON.stringify(extra || {})});
        if (g.age.years === 10) g.age.from = "2016-12-01";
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
    await keep();
    const E = (x) => a.page.evaluate(x, f.ctx);

    // the band: the rank among nations and the age's years left
    const rank = await until(() => E("document.querySelector('#top button.rank')?.getAttribute('aria-label') || null"), 100);
    check("the band shows the rank and the age's years left", rank === "Ranked 2 of 3 among nations · 24 years left", rank);

    // the province card: works and forts, and Build with cost and months
    await until(() => E(TAP), 50);
    const card = await E(`(() => { const g = document.querySelector("#card .grow"); return g && { tracks: [...g.querySelectorAll(".tracks li")].map((li) => li.textContent), build: [...g.querySelectorAll(".build button")].map((b) => [b.dataset.build, b.textContent, b.disabled]), note: g.querySelector(".build + .note")?.textContent }; })()`);
    check("the province card shows works and forts, 0 to 3", !!card && card.tracks.length === 2 && /^Works[●○]{3}\d of 3$/.test(card.tracks[0]) && /^Forts[●○]{3}\d of 3/.test(card.tracks[1]), card);
    check("Build is offered with its cost and months", !!card && card.build.map((b) => b[1]).join("|") === "Works to 1 · 2 coin · 12 months|Fort to 1 · 2 coin · 9 months" && card.build.every((b) => !b[2]), card?.build);
    check("the card says the projects running and the treasury", /^Projects running: 0 of [123]\. Treasury: sound \(9 of 20\)\.$/.test(card?.note || ""), card?.note);
    await E("document.querySelector('#card .build button[data-build=works]').click()");
    await sleep(300);
    const order = await E("(JSON.parse(localStorage.getItem('capo-game-1')).state.orders || []).filter((o) => o.verb === 'BUILD')");
    check("pressing Build gives a BUILD order", order.length === 1 && order[0].detail === "works" && /^Begin works in .+\.$/.test(order[0].text), order);
    const pressed = await E("[...document.querySelectorAll('#card .build button')].map((b) => [b.textContent, b.disabled])");
    check("and the card says it is ordered", pressed[0]?.[0] === "Works to 1 · ordered" && pressed[0]?.[1] === true, pressed);

    // a fort being built in the capital: its months left, and another fort "after this one"
    const id = order[0]?.target;
    await keep({ orders: [], actions: [], dev: { [id]: { works: 2, forts: 1 } }, ledgers: { POL: { coin: 9, running: [{ kind: "fort", id, from: 2026 * 12 + 10, due: 2026 * 12 + 19, to: 2 }], army: 0, fleet: 0, worksStart: 10 } } });
    await until(() => E(TAP), 50);
    const running = await E(`(() => { const g = document.querySelector("#card .grow"); return g && { building: g.querySelector(".building")?.textContent, tracks: [...g.querySelectorAll(".tracks li")].map((li) => li.textContent), fort: g.querySelector(".build button[data-build=fort]")?.textContent }; })()`);
    check("a running project shows its months left", running?.building === "Being built: a fort, level 2. 5 months left of 9.", running);
    check("forts show the attacker's part", /^Forts●○○1 of 3 · an attacker here -5$/.test(running?.tracks?.[1] || ""), running?.tracks);
    check("the same kind waits: after this one", running?.fort === "Fort to 2 · after this one", running?.fort);

    // a rival's card: its temper and aim
    const abroad = await E(ABROAD);
    const rival = await E("[...document.querySelectorAll('#card li span')].map((s) => s.textContent).find((t) => t.startsWith('Temper:')) || null");
    check("a rival's card shows its temper and aim", !!abroad && /^Temper: Revanchist\. Aim: A ring of friends, \d of 3\.$/.test(rival || ""), [abroad, rival]);

    // the country sheet: the standing, the year's sum, and the country's own projects
    await E("document.querySelector('#top .who').click()");
    await sleep(400);
    const realm = await E(`(() => { const s = document.getElementById("sheet"), h = [...s.querySelectorAll("h3")].find((x) => x.textContent === "Your country's standing"); return h && { lines: [...h.nextElementSibling.querySelectorAll("li")].map((li) => li.textContent), build: [...s.querySelectorAll(".build button")].map((b) => b.textContent) }; })()`);
    check("the country sheet shows the standing and the year's sum", !!realm && realm.lines.includes("Standing: 2nd among nations this year (land +48, works +2).") && realm.lines.includes("The year's sum: works +3, wars -1: +2; coin 9, treasury sound."), realm?.lines);
    check("and the army, the fleet and the council's choice", realm?.build?.join("|") === "Raise the army to 1 · 4 coin · 12 months|A fleet · 3 coin · 12 months|Let the council choose", realm?.build);

    // the end of the age: the band opens the reckoning
    await keep({ age: { years: 10, from: "2016-12-01" } });
    const over = await until(() => E("document.querySelector('#top button.rank')?.getAttribute('aria-label') || null"), 100);
    check("past the age's end the band says so", over === "Ranked 2 of 3 among nations · the age is over", over);
    await E("document.querySelector('#top button.rank').click()");
    await sleep(400);
    const end = await E(`(() => { const d = document.querySelector("dialog.ending.age[open]"); return d && { h2: d.querySelector("h2").textContent, rows: [...d.querySelectorAll("table.standing tr")].slice(1).map((tr) => [tr.className, tr.textContent]), heads: [...d.querySelectorAll("h3")].map((h) => h.textContent), amb: [...d.querySelectorAll("h3 + ul.list li")].map((li) => li.textContent), go: [...d.querySelectorAll("button")].map((b) => b.textContent) }; })()`);
    check("the reckoning opens with the age's years", end?.h2 === "Poland, 2016 to 2026", end?.h2);
    check("the standing table, the player's row marked", end?.rows?.length === 3 && end.rows[1][0] === "me" && end.rows[1][1] === "2Poland31", end?.rows);
    check("the ambition's grade", !!end && end.amb.some((t) => /^A ring of friends: held \d of 3 years\. (Gold|Silver|Bronze|Not yet met)\.$/.test(t)), end?.amb);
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
