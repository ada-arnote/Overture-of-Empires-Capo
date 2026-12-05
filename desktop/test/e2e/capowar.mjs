// SPDX-License-Identifier: AGPL-3.0-or-later
// End to end: Capo's war sheet and peace table (docs/plans/capo-improve.md 1.2, ruling 180, mock-up 1), in the real built app, on
// the launcher's stage. Not part of npm test. The harness is desktop/test/e2e/capostage.mjs's.
//   node desktop/tools/build.mjs --out <folder>/"Overture of Empires" --electron <Electron's dist folder>
//   node desktop/test/e2e/capowar.mjs --exe "<folder>/Overture of Empires/Overture of Empires.exe"
// The checks: a kept game at war shows "At war" on the band; it opens the war sheet; each front is listed with its posture
// control, the generals' choice pressed; the weight and push line, held land and the war score are there; the peace table lists
// its terms each with a price, and the answer before and after as sums; proposing puts a PEACE order in the game; the Game menu
// has "Deal the colours again" and the recording switch, off. The posture chips carry the era's words (warwords.js postureLabel:
// "Leave it to the generals" in a game of today). Run on a copy before story rules 13 it checks the rules 12 stand-in: postures
// other than the generals' are shown and not offered, and the one term is "each keeps the land it holds".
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
    check("Capo opens on the stage", !!f.ctx, await childUrls(a));
    // a kept game: Poland at war with Russia since June, nothing else waiting
    const made = await P(`(async () => {
      const { newWorldGame } = await import("../src/story/turn.js");
      const g = newWorldGame("POL", "nation", "e2ewar");
      g.wars = [{ pair: "POL|RUS", since: "2026-06-01" }];
      localStorage.setItem("capo-accept-1", "1");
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
    if (!band) throw new Error("no war to test");

    // the war sheet
    await E("document.querySelector('#top button.atwar').click()");
    await sleep(400);
    const sheet = await E(`(() => {
      const s = document.querySelector('#sheet.open'), w = s && s.querySelector('.warpart[data-foe=RUS]');
      if (!w) return null;
      const fronts = [...w.querySelectorAll('.fronts > li')].map((li) => ({ label: li.querySelector('.link').textContent, chips: [...li.querySelectorAll('.chip')].map((b) => [b.textContent, b.getAttribute('aria-pressed'), b.disabled]) }));
      return { title: s.querySelector('h2').textContent, fronts, heads: [...w.querySelectorAll('h4')].map((h) => h.textContent), score: w.querySelector('.score').textContent, held: w.querySelector('.held').textContent };
    })()`);
    check("the war sheet opens on the war with Russia", !!sheet && sheet.title === "War", sheet);
    check("each front is named, with its posture control", !!sheet && sheet.fronts.length >= 1 && sheet.fronts.every((x) => /against Russia, \d+ provinces? of yours$/.test(x.label) && x.chips.map((c) => c[0]).join("|") === "Leave it to the generals|Hold|Press|Main effort"), sheet?.fronts);
    const auto = sheet?.fronts.every((x) => x.chips[0][1] === "true");
    check("the generals' choice stands until the player sets one", !!auto, sheet?.fronts);
    const rules12 = sheet?.fronts.every((x) => x.chips.slice(1).every((c) => c[2] === true));
    check("held land, the war score and the peace table are there", !!sheet && ["Fronts", "Held land", "War score", "Peace table"].every((h) => sheet.heads.includes(h)) && !!sheet.score && !!sheet.held, sheet?.heads);

    // the peace table: terms with prices, the answer before and after
    const table = await E(`(() => {
      const t = document.querySelector('#sheet .warpart[data-foe=RUS] .peacetable');
      return t && { terms: [...t.querySelectorAll('.terms li')].map((li) => [li.querySelector('label').textContent.trim(), li.querySelector('.price').textContent, li.querySelector('input').checked]), before: t.querySelector('.before').textContent, after: t.querySelector('.after').textContent, go: [...t.querySelectorAll('button')].map((b) => b.textContent) };
    })()`);
    check("each term has a price in war score", !!table && table.terms.length >= 1 && table.terms.every(([, p]) => /^\d+$/.test(p)), table?.terms);
    check("the answer is shown as a sum, before and after", !!table && /: \d+, needing \d+\. (Yes|No)\.$/.test(table.before) && /: \d+, needing \d+\. (Yes|No)\.$/.test(table.after), table);
    if (rules12) check("before story rules 13: one term, today's", table?.terms.length === 1 && table.terms[0][0] === "Each keeps the land it holds" && table.terms[0][1] === "0", table?.terms);
    await E("[...document.querySelectorAll('#sheet .peacetable button')].find((b) => b.textContent === 'Propose these terms').click()");
    await sleep(400);
    const ordered = await E("(() => { const g = JSON.parse(localStorage.getItem('capo-game-1')).state; return (g.orders || []).filter((o) => o.verb === 'PEACE').map((o) => [o.target, o.text]); })()");
    check("proposing the terms gives a PEACE order", ordered.length === 1 && ordered[0][0] === "RUS" && /^Propose peace to Russia/.test(ordered[0][1]), ordered);
    const again = await E("[...document.querySelectorAll('#sheet .peacetable button')].map((b) => b.textContent)");
    check("and the table says so", again.includes("Terms proposed: change them"), again);

    // the Game menu: the colours dealt again, and the recording switch, off by default
    await E("document.querySelector('#top button.menu').click()");
    await sleep(400);
    const desk = await E(`(() => { const s = document.getElementById('sheet'), box = s.querySelector('.deskpart'), deal = [...s.querySelectorAll('button')].find((b) => b.textContent === 'Deal the colours again'); return { rec: box && box.querySelector('input[type=checkbox]').checked, line: box && box.textContent, deal: !!deal, tag: !!document.querySelector('#top .recording') }; })()`);
    check("the recording switch is off by default, and nothing says it records", !!desk && desk.rec === false && !desk.tag, desk);
    check("Settings has Deal the colours again", !!desk?.deal, desk);
    await E("[...document.querySelectorAll('#sheet button')].find((b) => b.textContent === 'Deal the colours again').click()");
    await sleep(300);
    const toast = await E("document.getElementById('toast').textContent");
    check("dealing again says so", /dealt again/.test(toast), toast);
  } finally {
    await stop(a);
  }
  console.log(failed ? `${failed} failed` : "All clear.");
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
