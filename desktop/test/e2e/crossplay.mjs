// SPDX-License-Identifier: AGPL-3.0-or-later
// End to end, phase 3's exit test: the same replay reaches the same hash in Node, a browser and the app; a web tab and
// the app finish one live game on the shared line. Not part of npm test. Run from the repository (nothing is downloaded):
//   node desktop/test/e2e/crossplay.mjs --electron <Electron's dist folder> [--edge <msedge.exe>] [--moves 160] [--work <empty folder>]
// It builds the app into the work folder (a temp folder if left out) and changes nothing in it.
// Replays: test/replays in Node; in headless Edge, test/replays.html from tools/serve.mjs's server; in the built app, the
// same test/replays/replay.js handed to the page over DevTools, its imports read from the app's own src/ (the build ships
// no test files, and OVERTURE_DEV is ignored in a packaged build). The three combined fingerprints must be equal.
// Live: the website (play/banners.html from the same server) in headless Edge makes a game of Concerto of Conquest, Traditional,
// 2 seats, a friend by link, and asks to play live. Its invitation is pasted into the app's Link games box; the app takes the
// friend's seat and answers; its reply is pasted into the website's box, as players copy them. Both then play by the panel's
// own buttons, to the end or --moves moves, and both pages must say the browsers joined, deal live, and keep the same game (each
// side's kept save is opened in Node: the game pages' policy lets no other script run there).
// Each browser has its own new profile and a free DevTools port between 20000 and 40000. Only the processes started here
// are stopped, by their own ids. The work folder is deleted unless a check failed. Exits 1 on failure.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEALT, openSave } from "../../../src/core/index.js";
import { banners } from "../../../src/games/banners/rules.js";
import { NAMES, answerOf, replay } from "../../../test/replays/replay.js";
import { makeServer } from "../../../tools/serve.mjs";
import { NAME } from "../../tools/build.mjs";
import { LIVE_ADDRESSES } from "../../../site/config.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const say = (s) => console.log(s);
function check(ok, what) {
  if (!ok) throw new Error(`FAILED: ${what}`);
  say(`  ok: ${what}`);
}

/** A free port between 20000 and 40000, picked at random and tried first. */
export async function freePort() {
  for (let i = 0; i < 50; i++) {
    const port = 20000 + Math.floor(Math.random() * 20000);
    const free = await new Promise((ok) => { const s = createServer().once("error", () => ok(false)).listen(port, "127.0.0.1", () => s.close(() => ok(true))); });
    if (free) return port;
  }
  throw new Error("no free port between 20000 and 40000");
}

/** One DevTools connection to a page, kept open across its navigations. */
export async function attach(url) {
  const ws = new WebSocket(url), waiting = new Map(), heard = new Map();
  let id = 0;
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error(`DevTools: cannot connect to ${url}`)); });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id === undefined) { for (const f of heard.get(d.method) ?? []) f(d.params); return; }
    const w = waiting.get(d.id); if (w) { waiting.delete(d.id); w(d); }
  };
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
  /** Hears a DevTools event, such as Runtime.exceptionThrown, with its params. */
  const on = (method, fn) => heard.set(method, [...(heard.get(method) ?? []), fn]);
  return { send, run, on, close: () => ws.close() };
}

/** Waits until fn() answers something truthy, or throws with what. */
export async function until(fn, what, ms = 30000) {
  const end = Date.now() + ms;
  for (;;) {
    let v;
    try { v = await fn(); } catch (e) { if (Date.now() > end) throw e; }
    if (v) return v;
    if (Date.now() > end) throw new Error(`FAILED: ${what} (waited ${ms / 1000} s)`);
    await sleep(150);
  }
}

/** Starts a Chromium (Edge or the app) with a DevTools port, and answers its first page whose address starts with prefix. */
export async function startBrowser(exe, args, prefix, name) {
  const port = await freePort();
  const child = spawn(exe, [...args, `--remote-debugging-port=${port}`], { stdio: "ignore" });
  const gone = new Promise((ok) => child.once("exit", ok));
  child.once("error", () => {});
  const at = `http://127.0.0.1:${port}`;
  const stop = async () => {
    try { execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" }); } catch { /* gone already */ }
    await Promise.race([gone, sleep(5000)]);
    for (const p of helpers) { try { process.kill(p); } catch { /* gone already */ } }
    await sleep(500); // let the profile's files go
  };
  let helpers = [];
  try {
    const page = await until(async () => (await (await fetch(`${at}/json/list`)).json()).find((t) => t.type === "page" && t.url.startsWith(prefix)), `${name} comes up`, 60000);
    const { webSocketDebuggerUrl } = await (await fetch(`${at}/json/version`)).json();
    const b = await attach(webSocketDebuggerUrl);
    helpers = ((await b.send("SystemInfo.getProcessInfo")).processInfo ?? []).map((p) => p.id).filter((p) => p !== child.pid);
    b.close();
    return { page: await attach(page.webSocketDebuggerUrl), stop };
  } catch (e) { await stop(); throw e; }
}

/** test/replays/replay.js as one expression for a page: its imports become import() of the page's own files under base. */
export function replayExpression(source, base, fixtures) {
  const body = source
    .replace(/^import\s*\{([^}]*)\}\s*from\s*"([^"]+)";[ \t]*$/gm, (_, names, spec) => `const {${names.replace(/\s+as\s+/g, ": ")}} = await import(${JSON.stringify(new URL(spec, base).href)});`)
    .replace(/^export\s+(?=const |function |async function )/gm, "");
  if (/^\s*(import|export)\b/m.test(body)) throw new Error("replay.js has an import or export this test does not understand");
  return `(async () => {\n${body}\nconst F = ${JSON.stringify(fixtures)};\nreturn answerOf(NAMES.map((n) => replay(n, F[n])));\n})()`;
}

const differs = (want, got) => (got?.error ? [got.error] : Object.keys(want).filter((k) => got?.[k] !== want[k]));

async function replays(edge, app, serverAt, answered) {
  say("replays: test/replays in Node, in Edge and in the app");
  const fixtures = Object.fromEntries(NAMES.map((n) => [n, JSON.parse(readFileSync(path.join(ROOT, "test", "replays", `${n}.json`), "utf8"))]));
  const want = answerOf(NAMES.map((n) => replay(n, fixtures[n])));
  say(`  Node ${process.version}: ${want.all} (${NAMES.length} replays)`);
  check(!Object.values(want).some((v) => String(v).startsWith("FAIL")), "every replay passes in Node");

  await edge.send("Page.navigate", { url: `${serverAt}/test/replays.html` });
  const got = await Promise.race([answered, sleep(90000).then(() => ({ error: "no answer in 90 seconds" }))]);
  say(`  Edge: ${got.all ?? got.error}`);
  check(differs(want, got).length === 0, `Edge agrees with Node${differs(want, got).length ? `: ${differs(want, got).join(", ")}` : ""}`);

  const expr = replayExpression(readFileSync(path.join(ROOT, "test", "replays", "replay.js"), "utf8"), "overture://app/test/replays/", fixtures);
  const inApp = await app.run(expr);
  say(`  app: ${inApp?.all}`);
  check(differs(want, inApp).length === 0, `the app agrees with Node${differs(want, inApp).length ? `: ${differs(want, inApp).join(", ")}` : ""}`);
  check(want.all === got.all && got.all === inApp.all, `one combined fingerprint in all three: ${want.all}`);
}

// In-page helpers: find a visible button by its first words, and record what the toast and the sheet say.
export const H = `const $ = (id) => document.getElementById(id);
const shown = (e) => !!e && e.getClientRects().length > 0;
const btn = (text, root = document) => [...root.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith(text) && !b.disabled && shown(b));
const press = (text, root) => { const b = btn(text, root); if (b) b.click(); return !!b; };
`;
export const LISTEN = `(() => { if (window.__said) return true; window.__said = [];
  const note = (t) => { t = t.trim(); if (t && window.__said.at(-1) !== t) window.__said.push(t); };
  for (const id of ["toast", "sheet-title"]) { const e = document.getElementById(id); if (!e) return false; new MutationObserver(() => note(e.textContent)).observe(e, { childList: true, subtree: true, characterData: true }); }
  const s = document.getElementById("sheet"); new MutationObserver(() => { if (s.open) note("sheet: " + document.getElementById("sheet-title").textContent + ": " + document.getElementById("sheet-body").textContent.slice(0, 200)); }).observe(s, { attributes: true });
  return true; })()`;

// One step of a person's turn, by the panel's own buttons: hand in cards when nothing else can be done, attack at most
// three times a turn where the odds are even or better, else end the turn; place, claim and move in as offered.
// Answers "move" (a move was sent), "pick" (a choice made), "wait", "over", or "sheet: ..." / "stuck: ...".
export const STEP = `(() => { ${H}
  if ($("sheet").open) return "sheet: " + $("sheet-title").textContent;
  if (!$("after").hidden) return "over";
  if ($("choice").hidden || $("act").hidden) return "wait";
  const radios = (id) => $(id).hidden ? [] : [...$(id).querySelectorAll("[role=radio]")].filter((b) => !b.disabled);
  const checked = (id) => radios(id).find((b) => b.getAttribute("aria-checked") === "true");
  const move = (b) => { window.__tried = new Set(); b.click(); return "move"; };
  const tried = window.__tried || (window.__tried = new Set());
  if (!radios("sources").length && $("trades").querySelector("button")) return move($("trades").querySelector("button"));
  if (shown($("end"))) {
    window.__fights = window.__fights || 0;
    const end = () => { window.__fights = 0; return move($("end")); };
    if (window.__fights >= 3) return end();
    if (!checked("targets")) {
      const good = radios("targets").find((b) => { const m = (b.querySelector("small")?.textContent || "").match(/(\\d+|over 99|under 1) in 100/); return m && !/move/.test(b.textContent) && (m[1] === "over 99" || Number(m[1]) >= 50); });
      if (good) { good.click(); return "pick"; }
      const now = checked("sources"); if (now) tried.add(now.textContent);
      const from = radios("sources").find((b) => /at the front/.test(b.textContent) && !tried.has(b.textContent));
      if (!from) return end();
      tried.add(from.textContent); from.click(); return "pick";
    }
    if (!$("do").disabled && /Roll it out/.test($("do").textContent)) { window.__fights++; return move($("do")); }
    return end();
  }
  if (!$("do").disabled) return move($("do"));
  const s = radios("sources")[0];
  if (s) { s.click(); return "pick"; }
  return "stuck: " + $("status").textContent + " / " + $("info").textContent;
})()`;

/** The link game kept by the page (site/link.js linkGames). The game pages' policy allows only their own inline script, so
 *  the page cannot import the engine again here: each side's save is opened in Node, and the two must be the same game. */
export const KEPT = `(() => {
  const k = Object.keys(localStorage).filter((x) => x.startsWith("capo-link-"));
  if (k.length !== 1) return { error: k.length + " link games kept" };
  return { id: k[0], save: JSON.parse(localStorage.getItem(k[0])).save };
})()`;
export const opened = (r) => { const m = openSave(r.save, [banners]).match; return { ...r, moves: m.list.length, over: m.turn === null, fingerprint: m.fingerprint(), seed: m.seed }; };

/** The addresses a page finds for live play with the site's STUN service: "host" always, "srflx" when STUN answered. */
const GATHER = `(async () => {
  const pc = new RTCPeerConnection({ iceServers: ${JSON.stringify(LIVE_ADDRESSES.map((a) => ({ urls: a.url })))} }), kinds = new Set();
  pc.onicecandidate = (e) => { if (e.candidate?.type) kinds.add(e.candidate.type); };
  pc.createDataChannel("probe");
  await pc.setLocalDescription(await pc.createOffer());
  await new Promise((ok) => { const t = setTimeout(ok, 8000); pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); ok(); } }; });
  pc.close();
  return [...kinds].sort();
})()`;

/** The app's shell cancels the pages' web requests; STUN is not one, so the app must find what the website finds. */
async function stun(web, app) {
  const [w, a] = [await web.run(GATHER), await app.run(GATHER)];
  say(`  addresses found with ${LIVE_ADDRESSES.map((x) => x.url).join(", ")}: website ${w.join(", ") || "none"}; app ${a.join(", ") || "none"}`);
  check(a.includes("host"), "the app can make WebRTC addresses");
  if (!w.includes("srflx")) { say("  (no STUN answer for the website either: offline here, so the outside address is not compared)"); return; }
  check(a.includes("srflx"), "the app reaches the STUN service as the website does");
}

export async function live(web, app, serverAt, cap, { names = ["website", "app"], makerPage = `${serverAt}/play/banners.html`, joinerPage = "overture://app/play/banners.html", checkStun = true } = {}) {
  const [mk, jn] = names, MK = mk[0].toUpperCase() + mk.slice(1);
  say(`live: Concerto of Conquest, Traditional, 2 seats, the ${mk} against the ${jn}, to the end or ${cap} moves`);
  // The website makes the game: you, and a friend by link.
  await web.send("Page.navigate", { url: makerPage });
  await until(() => web.run(`(() => { ${H} return !!$("start") && $("count").querySelectorAll("[role=radio]").length > 0 && !!$("who").querySelector("select"); })()`), `the ${mk}'s Concerto of Conquest opens`);
  await until(() => web.run(LISTEN), `the ${mk}'s page is listened to`);
  await until(() => web.run(`(() => { ${H} const b = [...$("style").children].find((x) => x.textContent.startsWith("Traditional")); b?.click(); return b?.getAttribute("aria-checked") === "true"; })()`), "Traditional is chosen");
  await until(() => web.run(`(() => { ${H} const b = [...$("count").children].find((x) => x.textContent.trim() === "2"); b?.click(); return b?.getAttribute("aria-checked") === "true"; })()`), "2 players are chosen");
  await until(() => web.run(`(() => { ${H} const s = [...$("who").querySelectorAll("select")]; if (s.length !== 2) return false;
    s[0].value = "you"; s[0].dispatchEvent(new Event("change")); s[1].value = "away"; s[1].dispatchEvent(new Event("change")); return !$("start").disabled; })()`), "you and a friend by link");
  await web.run(`(() => { ${H} $("start").click(); })()`);
  await until(() => web.run(`(() => { ${H} return $("title").hidden; })()`), `the ${mk}'s game begins`);
  await until(() => web.run(`(() => { ${H} if (!$("sheet").open) $("menu").click(); const t = [...document.querySelectorAll("[role=tab]")].find((x) => x.textContent === "Link play"); if (t && t.getAttribute("aria-selected") !== "true") t.click(); return press("Play live", $("sheet-body")); })()`), `the ${mk} offers Play live in Link play`);
  const invitation = await until(() => web.run(`document.querySelector('textarea[aria-label="invitation"]')?.value || ""`), `the ${mk} makes an invitation`);
  check(/\/play\/banners\.html#t=[\w-]+&o=[\w-]+$/.test(invitation), `the ${mk}'s invitation carries the game and an offer (${invitation.length} characters)`);

  // The app's player pastes it into Link games, takes the friend's seat and answers.
  await app.run(`location.href = ${JSON.stringify(joinerPage)}`);
  await until(() => app.run(`(() => { ${H} return location.href.startsWith(${JSON.stringify(joinerPage)}) && !!btn("Link games"); })()`), `the ${jn}'s Concerto of Conquest opens`);
  await until(() => app.run(LISTEN), `the ${jn}'s page is listened to`);
  if (checkStun) await stun(web, app);
  await app.run(`(() => { ${H} press("Link games"); })()`);
  await until(() => app.run(`(() => { ${H} const t = document.querySelector('#sheet-body textarea[placeholder="Paste it here"]'); if (!t) return false; t.value = ${JSON.stringify(invitation)}; return press("Open the link", $("sheet-body")); })()`), `the ${jn} opens the pasted invitation`);
  await until(() => app.run(`(() => { ${H} if (!$("sheet").open) return false; const b = [...$("sheet-body").querySelectorAll("button")].find((x) => shown(x) && !/who made the game|Only watch/.test(x.textContent)); b?.click(); return !!b; })()`), `the ${jn} offers the friend's seat`);
  await until(() => app.run(`(() => { ${H} return $("sheet").open && press("Play live", $("sheet-body")); })()`), `the ${jn} asks to play live, from the pasted invitation`);
  const reply = await until(() => app.run(`document.querySelector('textarea[aria-label="reply"]')?.value || ""`), `the ${jn} makes a reply`);
  check(reply.startsWith("overture://app/play/banners.html#a="), `the ${jn}'s reply is a reply link (${reply.length} characters)`);

  // The website's player pastes the reply and joins.
  await until(() => web.run(`(() => { ${H} const t = document.querySelector('textarea[placeholder="Paste the reply here"]'); if (!t) return false; t.value = ${JSON.stringify(reply)}; return press("Join", $("sheet-body")); })()`), `the ${mk} takes the reply`);
  const joined = (p) => p.run(`(window.__said || []).some((t) => t.startsWith("Live with"))`);
  try {
    await until(async () => (await joined(web)) && (await joined(app)), "both pages say the browsers are joined directly", 45000);
  } catch (e) {
    say(`  ${mk} said: ${JSON.stringify(await web.run("window.__said"))}`);
    say(`  ${jn} said: ${JSON.stringify(await app.run("window.__said"))}`);
    throw e;
  }
  say("  ok: both pages say they are joined directly");
  const apart = async (p) => (await p.run("window.__said")).filter((t) => /Different versions|rules differ|Playing by links/.test(t));
  check((await apart(web)).length === 0 && (await apart(app)).length === 0, "the handshake passed on the shared line: no different-versions or by-links sheet");
  await until(async () => (await web.run(`(window.__said || []).some((t) => t.startsWith("Dealt live"))`)) && (await app.run(`(window.__said || []).some((t) => t.startsWith("Dealt live"))`)), "both pages say the deal was drawn live");
  say("  ok: both pages dealt live");

  // Play, each side by its own buttons, until the end or the cap.
  let moves = 0, told = 0, idle = Date.now(), last = "";
  const sides = [[mk, web], [jn, app]];
  while (moves < cap) {
    let acted = false, over = 0;
    for (const [name, p] of sides) {
      const s = await p.run(STEP);
      if (s === "move") { moves++; acted = true; } else if (s === "pick") acted = true;
      else if (s === "over" || /^sheet: (Victory|Defeat|The end)$/.test(s)) over++; // the end, its sheet still open
      else if (s.startsWith("stuck") || s.startsWith("sheet")) {
        if (s !== last) say(`  ${name}: ${s}`);
        last = s;
        if (s.startsWith("sheet")) await p.run(`(() => { ${H} press("Close", $("sheet")) || press("Resume", $("sheet")); })()`);
      }
    }
    if (over === 2) break;
    if (acted) idle = Date.now();
    else if (Date.now() - idle > 60000) throw new Error(`FAILED: no move for 60 seconds after ${moves} moves`);
    await sleep(acted ? 60 : 200);
    if (moves % 40 === 0 && moves > told) { told = moves; say(`  ${moves} moves`); }
  }
  say(`  played ${moves} moves by the buttons`);

  // Both keep the game every ten moves and at the end: wait until both hold the same move count, then compare.
  const [a, b] = await until(async () => {
    const x = await web.run(KEPT), y = await app.run(KEPT);
    if (x.error || y.error) return null;
    const [ox, oy] = [opened(x), opened(y)];
    return ox.moves === oy.moves && ox.moves >= moves - 10 ? [ox, oy] : null;
  }, "both pages keep the game at the same move", 60000);
  say(`  ${mk}: ${a.moves} moves${a.over ? ", over" : ""}, ${a.fingerprint}`);
  say(`  ${jn}: ${b.moves} moves${b.over ? ", over" : ""}, ${b.fingerprint}`);
  check(a.id === b.id, "the same game on both sides");
  check(a.seed.startsWith(DEALT) && a.seed === b.seed, "the game was dealt live, the same seed on both sides");
  check(a.moves >= 40, `a long game: ${a.moves} moves kept`);
  check(a.fingerprint === b.fingerprint, `the final match fingerprint is equal on both sides: ${a.fingerprint}`);
  check(a.save === b.save, "the two saves are the same, salts and all");
  check((await apart(web)).length === 0 && (await apart(app)).length === 0, "live play never fell back to links");
  return { moves: a.moves, over: a.over, fingerprint: a.fingerprint };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  const electron = arg("--electron");
  if (!electron) { console.error("needs --electron <Electron's dist folder>"); process.exit(2); }
  const edgeExe = arg("--edge") ?? [process.env["ProgramFiles(x86)"], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean).map((d) => path.join(d, "Microsoft", "Edge", "Application", "msedge.exe")).find(existsSync);
  if (!edgeExe) { console.error("no Edge found; give --edge <msedge.exe>"); process.exit(2); }
  const cap = Number(arg("--moves") ?? 160);
  const work = path.resolve(arg("--work") ?? mkdtempSync(path.join(os.tmpdir(), "overture-crossplay-")));
  mkdirSync(work, { recursive: true });
  let server, edge, app, failed = false;
  try {
    let give;
    const answered = new Promise((ok) => { give = ok; });
    server = makeServer(ROOT, async (req, res) => {
      if (req.method !== "POST" || req.url !== "/answer") return false;
      let text = "";
      for await (const c of req) { text += c; if (text.length > 50000) break; }
      res.writeHead(204).end();
      try { give(JSON.parse(text)); } catch { give({ error: "unreadable answer" }); }
      return true;
    });
    const port = await freePort();
    await new Promise((ok, no) => server.once("error", no).listen(port, "127.0.0.1", ok));
    const serverAt = `http://127.0.0.1:${port}`;
    say(`The website: ${serverAt} (tools/serve.mjs)`);

    say("Building the app");
    execFileSync(process.execPath, [path.join(ROOT, "desktop", "tools", "build.mjs"), "--out", path.join(work, "build"), "--electron", path.resolve(electron)], { stdio: "ignore" });
    const exe = path.join(work, "build", `${NAME}.exe`);
    check(existsSync(exe) && !existsSync(path.join(work, "build", "resources", "app", "test")), "a real build, without the test folder");

    edge = await startBrowser(edgeExe, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", `--user-data-dir=${path.join(work, "edge")}`, "about:blank"], "about:blank", "Edge");
    app = await startBrowser(exe, [`--user-data-dir=${path.join(work, "app")}`], "overture://app/site/home.html", "the app");
    await until(() => app.page.run("document.readyState === 'complete'"), "the app's home page loads");
    await replays(edge.page, app.page, serverAt, answered);
    const r = await live(edge.page, app.page, serverAt, cap);
    say(`All checks passed: one replay fingerprint in Node, Edge and the app; one live game of ${r.moves} moves${r.over ? " to its end" : ""}, ${r.fingerprint} on both sides.`);
  } catch (err) {
    failed = true;
    console.error(err.message);
    try { writeFileSync(path.join(work, "failed.txt"), `${err.stack}\n`); } catch { /* the folder went */ }
    console.error(`Work folder kept: ${work}`);
    process.exitCode = 1;
  } finally {
    for (const b of [edge, app]) { b?.page.close(); await b?.stop(); }
    server?.close(); server?.closeAllConnections();
    // headless Edge lets its profile go some seconds after it ends, so the delete is tried for up to 20 seconds
    if (!failed) { try { rmSync(work, { recursive: true, force: true, maxRetries: 40, retryDelay: 500 }); } catch { say(`(left the work folder: ${work})`); } }
  }
}
