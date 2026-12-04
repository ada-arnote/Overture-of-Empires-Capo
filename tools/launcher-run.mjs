// SPDX-License-Identifier: AGPL-3.0-or-later
// The launcher's keyboard run (phase 4b exit test, item 5, in part): the desktop app's Home in a headless Chrome or Edge,
// with a stand-in for the app's bridge, in each of the seven layouts at 1120x680, at 400x720, and at 1120x680 zoomed to 200 per cent. With keys alone (no mouse)
// it resumes a save, starts each of the nine games (its card opens its page, whose New game or Continue is followed), and opens Settings; and it checks that the page never scrolls sideways
// and that the reading order is the same in every layout. Following a game's link is caught as it is clicked, so the run
// stays on Home. Fails on any console error, uncaught exception or page-rule refusal; the look and settings modules
// another lane adds (site/looks.js, site/settings.js) may be missing, and their 404 is allowed.
// node tools/launcher-run.mjs [--browser path]  (or CAPO_BROWSER=path). A new profile on a free port from 20000 to 40000.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeServer } from "./serve.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), env = process.env, started = Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), at = process.argv.indexOf("--browser");
const until = async (test, ms, why) => { for (const end = Date.now() + ms; !(await test()); await sleep(100)) if (Date.now() > end) throw new Error(why); };
const places = process.platform === "win32" ? [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].filter(Boolean).flatMap((d) => ["Microsoft/Edge/Application/msedge.exe", "Google/Chrome/Application/chrome.exe"].map((r) => path.join(d, r)))
  : process.platform === "darwin" ? ["Microsoft Edge", "Google Chrome", "Chromium"].map((n) => `/Applications/${n}.app/Contents/MacOS/${n}`)
  : (env.PATH || "").split(":").flatMap((d) => ["microsoft-edge", "google-chrome", "google-chrome-stable", "chromium", "chromium-browser"].map((n) => path.join(d, n)));
const exe = (at > 0 ? process.argv[at + 1] : env.CAPO_BROWSER) || places.find((p) => existsSync(p));
if (!exe || !existsSync(exe)) { console.log(`No Chrome or Edge found${exe ? " at " + exe : ""}. Give one with --browser path.`); process.exit(1); }

const only = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1].split(",") : null; };
// a size is WIDTHxHEIGHT, and @Z for a zoom: 1120x680@2 is a 1120 by 680 window at 200 per cent, which lays the page out in
// 560 by 340 CSS pixels at two device pixels each, as the browser's own zoom does
const LAYOUTS = only("--layouts") || ["rail", "tabs", "tiles", "split", "ledger", "hall", "grid"], SIZES = (only("--sizes") || ["1120x680", "400x720", "1120x680@2"]).map((x) => { const [wh, z = "1"] = x.split("@"), [w, h] = wh.split("x").map(Number); return [w, h, Number(z)]; });
const sizeName = ([w, h, z]) => `${w}x${h}${z !== 1 ? ` at ${z * 100}%` : ""}`;
const GAMES = ["banners", "fable", "glass", "inch", "game", "margins", "stacking", "tile", "garden"];
const shots = only("--shots")?.[0] || null; // a folder for a picture of each layout's Home, to look at by eye
const ALLOWED = /\/site\/(looks|settings)\.js\b/; // another lane's modules, loaded only if there

/** A port nobody listens on, from 20000 to 40000. */
async function freePort() {
  for (let n = 0; n < 50; n++) {
    const port = 20000 + Math.floor(Math.random() * 20001);
    const free = await new Promise((r) => { const s = createServer().once("error", () => r(false)).once("listening", () => s.close(() => r(true))).listen(port, "127.0.0.1"); });
    if (free) return port;
  }
  throw new Error("no free port from 20000 to 40000");
}

// The stand-in for the app's bridge (desktop/preload.cjs), put in place before the page's own code runs.
const FAKE = `(() => {
  const when = Date.now() - 3600000;
  globalThis.bridge = {
    info: async () => ({ kind: "desktop", version: "1.0.0", can: ["info", "saves.write", "saves.list", "saves.read", "saves.remove", "update.status", "update.apply", "packs.status", "packs.get", "packs.remove"] }),
    saves: { list: async (k) => (k === "story" ? [{ id: "story/capo-pol-turn-12.json", name: "capo-pol-turn-12", when, size: 9 }] : k === "table" ? [{ id: "table/glass-14.json", name: "glass-14", when: when - 60000, size: 9 }] : []), write: async () => ({ id: "x" }), read: async () => null, remove: async () => true },
    update: { status: async () => ({ off: false, why: "This is the newest version." }), apply: async () => ({ why: "Nothing to install." }) },
    packs: { status: async () => ({ off: false, packs: [] }), get: async () => ({ ok: false }), remove: async () => ({ ok: false }), url: () => "" },
  };
  // a game's link, followed, is noted here instead, so the run stays on Home (Enter on a link clicks it)
  addEventListener("click", (e) => { const a = e.target.closest && e.target.closest("a[href*='play/']"); if (a) { e.preventDefault(); globalThis.__went = a.getAttribute("href"); } }, true);
})();`;

const server = makeServer(root), dir = mkdtempSync(path.join(tmpdir(), "capo-launcher-"));
const base = await new Promise((r) => server.listen(0, "127.0.0.1", () => r(`http://127.0.0.1:${server.address().port}/`)));
const port = await freePort();
const flags = ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--mute-audio", "--window-size=1280,800", `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`];
if (process.platform === "linux" && env.CI) flags.push("--no-sandbox");
const child = spawn(exe, [...flags, "about:blank"], { stdio: "ignore" }), stop = setTimeout(() => { console.log("Gave up after 6 minutes"); finish(1); }, 360000);
let gone = "", ws, id = 0, failed = 0;
child.on("exit", (code) => { if (code) gone = `the browser ended with code ${code}`; }).on("error", (e) => { gone = `could not start ${exe}: ${e.message}`; });

const waiting = new Map(), listeners = new Set();
const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
  const n = ++id, timer = setTimeout(() => { waiting.delete(n); no(new Error(`${method} had no answer in 20 s`)); }, 20000);
  waiting.set(n, { ok: (r) => { clearTimeout(timer); ok(r); }, no: (e) => { clearTimeout(timer); no(e); } }), ws.send(JSON.stringify({ id: n, method, params, sessionId }));
});
const run = (expression, sessionId) => send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId).then((r) => { if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; });

// keys as a keyboard gives them
const KEYS = { Tab: [9, "Tab"], Enter: [13, "Enter", "\r"], ArrowUp: [38, "ArrowUp"], ArrowDown: [40, "ArrowDown"], ArrowLeft: [37, "ArrowLeft"], ArrowRight: [39, "ArrowRight"], Home: [36, "Home"], End: [35, "End"], Escape: [27, "Escape"], F6: [117, "F6"] };
async function key(name, s) {
  const [code, k, text] = KEYS[name];
  await send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", key: k, code: k, windowsVirtualKeyCode: code, text }, s);
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code: k, windowsVirtualKeyCode: code }, s);
  await sleep(20);
}
const now = (s) => run(`(() => { const a = document.activeElement; return { id: a?.id || "", tag: a?.tagName || "", href: a?.getAttribute?.("href") || "", list: a?.closest?.("#games, #early, #going, #saves, #place-list")?.id || "", last: (() => { const ul = a?.closest?.("#games, #early, #going, #saves"); if (!ul) return false; const rows = [...ul.children].filter((li) => !li.hidden && !li.hasAttribute("data-head") && li.getClientRects().length); return rows[rows.length - 1]?.contains(a) || false; })() }; })()`, s);

/** Keys alone, from the top of the page, until want(focus) holds; then Enter. The layout says which keys a group takes. */
async function walkTo(s, layout, want, what, fresh = true) {
  if (fresh) await run(`document.activeElement?.blur(); window.__went = null; document.body.focus()`, s);
  let navTries = 0;
  const trail = [];
  for (let n = 0; n < 160; n++) {
    const f = await now(s);
    trail.push(f.id || f.href || f.tag);
    if (want(f)) { await key("Enter", s); return n + 1; }
    if (f.list === "place-list" && /settings/i.test(what) && navTries++ < 10) { await key({ rail: "ArrowDown", tabs: "ArrowRight", tiles: "ArrowRight", hall: "ArrowDown", grid: "ArrowDown" }[layout] || "Tab", s); const g = await now(s); if (g.id !== f.id) continue; }
    if (f.id === "more" && !(await run(`!!document.getElementById("to-settings").getClientRects().length`, s)) && /settings/i.test(what)) { navTries = 0; await key("Enter", s); continue; }
    const group = f.tag === "A" && ["games", "early", "going", "saves"].includes(f.list) && !f.last;
    await key(group && (layout === "tiles" || layout === "grid") ? "ArrowRight" : group && layout === "ledger" ? "ArrowDown" : "Tab", s);
  }
  throw new Error(`${what}: not reached with the keyboard in 160 keys (last: ${trail.slice(-12).join(" ")})`);
}

/** Anything wider than the window that is not inside something that scrolls on its own. */
const SIDEWAYS = `(() => {
  const w = document.documentElement.clientWidth, out = [];
  if (document.documentElement.scrollWidth > w + 1) out.push("the page is " + document.documentElement.scrollWidth + " px wide");
  for (const e of document.body.querySelectorAll("*")) {
    const r = e.getBoundingClientRect(); if (!r.width || r.right <= w + 1) continue;
    let inside = false; for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(x).overflowX)) { inside = true; break; }
    if (!inside) out.push((e.id ? "#" + e.id : e.tagName.toLowerCase() + "." + e.className) + " reaches " + Math.round(r.right));
  }
  return out.slice(0, 3);
})()`;
/** What a reader meets in the room, in order: headings, links, buttons and fields that are drawn; the layouts' own tools
 *  left out. The places themselves are one list in one order; a small window's bar puts some behind More. */
const READING = `[...document.getElementById("main").querySelectorAll("h1, h2, h3, a, button, input")].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && !e.closest("#find, #detail, [data-head], .l-more")).map((e) => { const c = e.cloneNode(true); c.querySelectorAll(".l-sub").forEach((x) => x.remove()); return e.tagName + ": " + c.textContent.replace(/\\s+/g, " ").trim(); })`;

async function visit(layout, [W, H, zoom]) {
  const w = Math.round(W / zoom), h = Math.round(H / zoom);
  const problems = new Set(), say = (t) => problems.add(String(t).replace(/\s+/g, " ").slice(0, 200)), urls = new Map(), done = [];
  const { targetId } = await send("Target.createTarget", { url: "about:blank" }), { sessionId: s } = await send("Target.attachToTarget", { targetId, flatten: true });
  const on = ({ method, params: p, sessionId }) => {
    if (sessionId !== s) return;
    if (method === "Runtime.exceptionThrown") say("uncaught: " + (p.exceptionDetails.exception?.description || p.exceptionDetails.text).split("\n")[0]);
    else if (method === "Runtime.consoleAPICalled" && (p.type === "error" || p.type === "assert")) say("console: " + p.args.map((a) => a.value ?? a.description ?? a.type).join(" "));
    else if (method === "Network.requestWillBeSent") urls.set(p.requestId, p.request.url);
    else if (method === "Network.responseReceived" && p.response.status >= 400 && !ALLOWED.test(p.response.url)) say(`request: ${p.response.status} ${p.response.url}`);
    else if (method === "Log.entryAdded" && p.entry.level === "error" && !ALLOWED.test(p.entry.url || "") && !/status of 404/.test(p.entry.text)) say(`${p.entry.source}: ${p.entry.text}`);
    else if (method === "Network.loadingFailed" && !p.canceled && !ALLOWED.test(urls.get(p.requestId) || "")) say(`request failed: ${p.errorText} ${urls.get(p.requestId) || ""}`);
  };
  listeners.add(on);
  let reading = null;
  try {
    for (const m of ["Page.enable", "Runtime.enable", "Log.enable", "Network.enable"]) await send(m, {}, s);
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: zoom, mobile: false }, s);
    await send("Page.addScriptToEvaluateOnNewDocument", { source: FAKE + `try { localStorage.setItem("capo-launcher-layout", ${JSON.stringify(layout)}); } catch {} addEventListener("securitypolicyviolation", (e) => console.error("page rule refused", e.violatedDirective, e.blockedURI));` }, s);
    const load = async () => {
      await send("Page.navigate", { url: base + "site/home.html" }, s);
      await until(async () => (await run(`document.documentElement.dataset.layout === ${JSON.stringify(layout)} && !document.getElementById("places").hidden && document.querySelectorAll("#games a").length === 5 && document.querySelectorAll("#saves a").length > 0`, s).catch(() => false)), 15000, "the launcher did not draw in 15 s");
      await sleep(150);
    };
    await load();
    if (layout === "split" && !(await run(`!!document.activeElement?.closest("#going, #saves")`, s))) say("Split Desk: the keyboard is not on Continue on arrival");
    if (shots) writeFileSync(path.join(shots, `${layout}-${W}x${H}${zoom !== 1 ? `-${zoom * 100}` : ""}.png`), Buffer.from((await send("Page.captureScreenshot", { format: "png" }, s)).data, "base64"));
    const wide = await run(SIDEWAYS, s);
    if (wide.length) say("sideways at Home: " + wide.join("; "));
    reading = await run(READING, s);
    // resume a save
    let keys = await walkTo(s, layout, (f) => f.tag === "A" && (f.list === "saves" || f.list === "going") && /play\//.test(f.href), "resume a save"); // a row's Continue, not its Game page
    let went = await run("window.__went", s);
    if (!/#open=/.test(went || "")) say(`resume: Enter on Continue went to ${went}`); else done.push(`resumed in ${keys}`);
    // start each game
    let most = 0;
    for (const g of GAMES) {
      await load();
      keys = await walkTo(s, layout, (f) => f.href === `#game=${g}`, `open ${g}'s page`);
      await sleep(60);
      // Gallery Wall with its pane drawn: the keyboard chose the cover, and Enter plays it (a game kept plays on)
      if (layout === "grid" && (await run(`!!document.getElementById("detail").getClientRects().length`, s))) {
        went = await run("window.__went", s);
        if (!(went || "").startsWith(`../play/${g}.html`)) say(`${g}: Enter on its cover went to ${went}`);
        most = Math.max(most, keys);
        continue;
      }
      if (!(await run(`location.hash === "#game=${g}" && !document.getElementById("p-game").hidden`, s))) say(`${g}: its card did not open its page`);
      keys += await walkTo(s, layout, (f) => f.href === `../play/${g}.html`, `start ${g}`, false);
      went = await run("window.__went", s);
      if (went !== `../play/${g}.html`) say(`${g}: Enter went to ${went}`);
      most = Math.max(most, keys);
    }
    done.push(`9 games started, at most ${most} keys`);
    // open Settings
    await load();
    keys = await walkTo(s, layout, (f) => f.id === "to-settings", "open Settings");
    await sleep(100);
    const st = await run(`({ h: document.getElementById("room-h").textContent, shown: !document.getElementById("p-settings").hidden && !!document.getElementById("p-settings").getClientRects().length, radios: document.querySelectorAll("#look input").length })`, s);
    if (st.h !== "Settings" || !st.shown) say(`Settings did not open: ${JSON.stringify(st)}`); else done.push(`Settings in ${keys}`);
    const wide2 = await run(SIDEWAYS, s);
    if (wide2.length) say("sideways in Settings: " + wide2.join("; "));
    // the lifted places draw in the page's own rule: the AI desk (Capo's panel) and Packs and updates
    await run(`document.getElementById("to-ai").click()`, s);
    await until(async () => run(`!!document.querySelector("#desk .aipanel")`, s), 8000, "the AI desk did not draw");
    await run(`document.getElementById("to-packs").click()`, s);
    await until(async () => run(`document.querySelectorAll("#tier input").length === 4 && !/Looking/.test(document.getElementById("pack-list").textContent)`, s), 8000, "Packs and updates did not draw");
    const wide3 = await run(SIDEWAYS, s);
    if (wide3.length) say("sideways in Packs and updates: " + wide3.join("; "));
    done.push("AI desk and packs drawn");
    // targets: every link and button drawn in the places and the room is at least 44 px high (WCAG 2.5.5 kept by the house)
    const small = await run(`[...document.querySelectorAll("#places a, #places button, #app a.btn, #app button, #app input:not([type=radio]):not([type=checkbox])")].filter((e) => e.getClientRects().length).map((e) => [e.id || e.textContent.trim().slice(0, 24), Math.round(e.getBoundingClientRect().height)]).filter(([, h]) => h < 43)`, s);
    if (small.length) say("small targets: " + small.map(([n, h]) => `${n} ${h}px`).join(", "));
  } catch (e) { say(e.message); }
  listeners.delete(on);
  await send("Target.closeTarget", { targetId }).catch(() => {});
  return { problems: [...problems], done: done.join(", "), reading };
}

async function finish(code) {
  clearTimeout(stop);
  try { if (ws?.readyState === 1) await Promise.race([send("Browser.close"), sleep(3000)]); } catch {}
  if (process.platform !== "win32") child.kill("SIGKILL");
  else spawnSync("powershell", ["-NoProfile", "-Command", "Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'msedge.exe','chrome.exe' -and $_.CommandLine -like ('*' + $env:CAPO_RUN + '*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"], { stdio: "ignore", env: { ...env, CAPO_RUN: path.basename(dir) } });
  ws?.close(), server.close(), server.closeAllConnections();
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch { console.log(`(left a temporary folder: ${dir})`); }
  process.exit(code);
}

try {
  // only the browser started here: the port was free a moment before it started, and its first and only page is the blank one it was given
  let answer = null;
  await until(async () => { if (gone) return true; try { answer = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); return true; } catch { return false; } }, 45000, "the browser did not open its DevTools port in 45 s");
  if (gone) throw new Error(gone);
  const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  if (pages.some((t) => t.type === "page" && t.url !== "about:blank")) throw new Error("the browser on that port has pages this run did not open");
  const { webSocketDebuggerUrl } = answer;
  ws = new WebSocket(webSocketDebuggerUrl);
  ws.onmessage = ({ data }) => { const d = JSON.parse(data), w = d.id && waiting.get(d.id); if (w) { waiting.delete(d.id); d.error ? w.no(new Error(d.error.message)) : w.ok(d.result); } else for (const f of listeners) f(d); };
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error("could not reach the browser's DevTools socket")); });
  console.log(`${(await send("Browser.getVersion")).product} at ${base}, port ${port}`);
  const orders = {};
  for (const size of SIZES) for (const layout of LAYOUTS) {
    const t = Date.now(), r = await visit(layout, size), name = `${layout} ${sizeName(size)}`;
    orders[sizeName(size)] ??= { layout, reading: r.reading };
    const first = orders[sizeName(size)];
    if (r.reading && first.reading && JSON.stringify(r.reading) !== JSON.stringify(first.reading)) {
      const i = r.reading.findIndex((x, n) => x !== first.reading[n]);
      r.problems.push(`reading order differs from ${first.layout} at ${i}: "${r.reading[i]}" for "${first.reading[i]}"`);
    }
    if (r.problems.length) failed++;
    console.log(`${r.problems.length ? "FAIL" : "ok  "}  ${name.padEnd(22)} ${((Date.now() - t) / 1000).toFixed(1).padStart(5)} s  ${r.problems.length ? r.problems.join(" | ") : r.done}`);
  }
} catch (e) { console.log("STOP  " + e.message); failed = LAYOUTS.length * SIZES.length; }
console.log(`${LAYOUTS.length * SIZES.length - failed} of ${LAYOUTS.length * SIZES.length} layout runs clean in ${((Date.now() - started) / 1000).toFixed(0)} s.`);
await finish(failed ? 1 : 0);
