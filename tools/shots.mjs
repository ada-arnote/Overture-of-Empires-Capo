// SPDX-License-Identifier: AGPL-3.0-or-later
// Screenshots of our own games, for the launcher's game pages and the website (site/shots/). Each game is played by its own
// bots in a headless Chrome or Edge with the GPU on (WebGL 2), at a fixed size, on a fixed seed, and shot at set moments.
// node tools/shots.mjs [--games banners,fable,...] [--look traditional] [--out folder] [--browser path] [--png]
//   --games  which games (default: all): banners fable glass inch game margins stacking tile garden
//   --look   a style pack to wear (src/map/style.js), e.g. traditional; its shots are named <name>-<look>.webp. Default: the
//            game's own look (the War table).
//   --out    where the WebP files go (default: site/shots). --png also keeps each raw capture beside them.
// How: the page is opened with its randomness fixed (crypto and Math.random seeded per game), a game is begun from the setup,
// every seat is handed to a bot and the game is played out at Instant speed while each kept save is recorded. Each moment is then
// opened from its save with #continue: every seat a person, so nothing moves, for a still; or every seat a bot at Normal speed,
// shot just after the next move lands, for a big moment (a fight, a roll, a capture). The end screen is the bots' last move.
// The page's bars and panels are hidden where a clean board reads better. The browser's own encoder writes WebP
// (canvas.toDataURL("image/webp")), its quality stepped down until the file is under the budget (about 120 kB).
// One browser, a new profile on a free debugging port from 20000 to 40000; it is closed after, and the profile removed.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeServer } from "./serve.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), env = process.env, started = Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const places = process.platform === "win32" ? [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].filter(Boolean).flatMap((d) => ["Microsoft/Edge/Application/msedge.exe", "Google/Chrome/Application/chrome.exe"].map((r) => path.join(d, r)))
  : process.platform === "darwin" ? ["Microsoft Edge", "Google Chrome", "Chromium"].map((n) => `/Applications/${n}.app/Contents/MacOS/${n}`)
  : (env.PATH || "").split(":").flatMap((d) => ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge"].map((n) => path.join(d, n)));
const exe = arg("--browser") || env.CAPO_BROWSER || places.find((p) => existsSync(p));

/** The size every shot is taken at: the page at 1280 by 800, drawn at 1.5 device pixels a CSS pixel, scaled to `out`. */
export const VIEW = { w: 1280, h: 800, dpr: 1.5 };
/** The budget for one picture, in bytes, and the qualities tried, best first. */
export const BUDGET = 76000, QUALITIES = [0.8, 0.74, 0.68, 0.62, 0.56, 0.5, 0.44, 0.38];

/** A port nobody listens on, from 20000 to 40000. */
async function freePort() {
  for (let n = 0; n < 50; n++) {
    const port = 20000 + Math.floor(Math.random() * 20001);
    const free = await new Promise((r) => { const s = createServer().once("error", () => r(false)).once("listening", () => s.close(() => r(true))).listen(port, "127.0.0.1"); });
    if (free) return port;
  }
  throw new Error("no free port from 20000 to 40000");
}

/** In the page, before its own scripts: fixed randomness, quiet settings, a style, and a record of every save the game keeps. */
export const before = ({ seed, key, look, speed = "instant" }) => `(() => {
  if (!/^https?:$/.test(location.protocol)) return;
  let a = 0x9e3779b9 ^ ${JSON.stringify(seed)}.split("").reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const next = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0); };
  Math.random = () => next() / 4294967296;
  const own = Crypto.prototype.getRandomValues;
  Crypto.prototype.getRandomValues = function (v) { if (v instanceof Uint8Array || v instanceof Uint16Array || v instanceof Uint32Array || v instanceof Int32Array) { for (let i = 0; i < v.length; i++) v[i] = next(); return v; } return own.call(this, v); };
  try {
    const set = (k, v) => localStorage.setItem(k, v);
    set("capo-settings", JSON.stringify({ v: 2, sound: "off", volume: 0, speed: ${JSON.stringify(speed)}, motion: "full", patterns: "on", text: "normal", keys: "on", panel: "board" }));
    ${look ? `set("capo-style", ${JSON.stringify(look)});` : `localStorage.removeItem("capo-style");`}
    localStorage.removeItem("capo-3d-slow");
  } catch {}
  globalThis.__kept = [];
  const put = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) { if (k === ${JSON.stringify(`capo-${key}-2`)} && v && v !== "null") globalThis.__kept.push(v); return put.call(this, k, v); };
})();`;

/** The browser and one tab in it, over the DevTools protocol. */
export async function open() {
  if (!exe || !existsSync(exe)) throw new Error(`No Chrome or Edge found${exe ? " at " + exe : ""}. Give one with --browser path.`);
  const server = makeServer(root), dir = mkdtempSync(path.join(tmpdir(), "capo-shots-"));
  const base = await new Promise((r) => server.listen(0, "127.0.0.1", () => r(`http://127.0.0.1:${server.address().port}/`)));
  const port = await freePort();
  const flags = ["--headless=new", "--use-angle=" + (process.platform === "win32" ? "d3d11" : "default"), "--enable-gpu", "--ignore-gpu-blocklist", "--enable-webgl", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--mute-audio", "--hide-scrollbars", `--window-size=${VIEW.w},${VIEW.h}`, `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`];
  if (process.platform === "linux" && env.CI) flags.push("--no-sandbox");
  const child = spawn(exe, [...flags, "about:blank"], { stdio: "ignore" });
  let version = null;
  for (const end = Date.now() + 45000; !version; await sleep(300)) {
    if (Date.now() > end) throw new Error("the browser did not open its DevTools port in 45 s");
    version = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json(), () => null);
  }
  const ws = new WebSocket(version.webSocketDebuggerUrl), waiting = new Map(), listeners = new Set();
  let id = 0;
  ws.onmessage = ({ data }) => { const d = JSON.parse(data), w = d.id && waiting.get(d.id); if (w) { waiting.delete(d.id); d.error ? w.no(new Error(d.error.message)) : w.ok(d.result); } else for (const f of listeners) f(d); };
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error("could not reach the browser's DevTools socket")); });
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
    const n = ++id, timer = setTimeout(() => { waiting.delete(n); no(new Error(`${method} had no answer in 60 s`)); }, 60000);
    waiting.set(n, { ok: (r) => { clearTimeout(timer); ok(r); }, no: (e) => { clearTimeout(timer); no(e); } }), ws.send(JSON.stringify({ id: n, method, params, sessionId }));
  });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" }), { sessionId: s } = await send("Target.attachToTarget", { targetId, flatten: true });
  const problems = [];
  listeners.add(({ method, params: p, sessionId }) => {
    if (sessionId !== s) return;
    if (method === "Page.javascriptDialogOpening") { send("Page.handleJavaScriptDialog", { accept: true }, s).catch(() => {}); return; } // "Leave this page?" as a game is left: yes
    if (method === "Runtime.exceptionThrown") problems.push(`${p.exceptionDetails.url?.split("/").pop() || "page"}: uncaught: ` +  + (p.exceptionDetails.exception?.description || p.exceptionDetails.text).split("\n")[0]);
    else if (method === "Runtime.consoleAPICalled" && p.type === "error") problems.push("console: " + p.args.map((a) => a.value ?? a.description ?? a.type).join(" "));
  });
  for (const m of ["Page.enable", "Runtime.enable"]) await send(m, {}, s);
  await send("Emulation.setDeviceMetricsOverride", { width: VIEW.w, height: VIEW.h, deviceScaleFactor: VIEW.dpr, mobile: false }, s);
  const run = (expression) => send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, s).then((r) => { if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; });
  let script = null;
  const tab = {
    base, run, send: (m, p) => send(m, p, s), problems,
    /** Open a page with what runs before its own scripts; waits for it to load and settle. */
    async go(url, pre, settle = 1500) {
      if (script) await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: script }, s);
      script = pre ? (await send("Page.addScriptToEvaluateOnNewDocument", { source: pre }, s)).identifier : null;
      await send("Page.navigate", { url: "about:blank" }, s);
      const loaded = new Promise((r) => { const f = ({ method, sessionId }) => { if (sessionId === s && method === "Page.loadEventFired") { listeners.delete(f); r(); } }; listeners.add(f); });
      await send("Page.navigate", { url: base + url }, s);
      await Promise.race([loaded, sleep(30000)]);
      await sleep(settle);
    },
    /** Wait until an expression in the page is true. */
    async until(expression, ms, why) { for (const end = Date.now() + ms; !(await run(expression).catch(() => false)); await sleep(150)) if (Date.now() > end) throw new Error(why); },
    /** The window as a PNG, at full device size. */
    async png() { return (await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, s)).data; },
    /** A PNG made into a WebP of w by h (cropped to that shape from the middle, or at `crop` in CSS pixels), under the budget. */
    async webp(png, w, h, crop = null) {
      return run(`(async () => {
        const img = new Image(); img.src = "data:image/png;base64,${png}"; await img.decode();
        const k = ${VIEW.dpr}, c = ${JSON.stringify(crop)} || (() => { const r = ${w / h}, W = img.width, H = img.height; return W / H > r ? { x: (W - H * r) / 2 / k, y: 0, w: H * r / k, h: H / k } : { x: 0, y: (H - W / r) / 2 / k, w: W / k, h: W / r / k }; })();
        // halve while the source is over twice the target, then the last step: a smoother scale than one large step
        let src = img, sx = c.x * k, sy = c.y * k, sw = c.w * k, sh = c.h * k;
        while (sw > ${w} * 2) { const t = document.createElement("canvas"); t.width = Math.round(sw / 2); t.height = Math.round(sh / 2); const g = t.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(src, sx, sy, sw, sh, 0, 0, t.width, t.height); src = t; sx = 0; sy = 0; sw = t.width; sh = t.height; }
        const out = document.createElement("canvas"); out.width = ${w}; out.height = ${h};
        const g = out.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(src, sx, sy, sw, sh, 0, 0, ${w}, ${h});
        let best = null;
        for (const q of ${JSON.stringify(QUALITIES)}) { const u = out.toDataURL("image/webp", q); best = { q, data: u.slice(u.indexOf(",") + 1) }; if (best.data.length * 0.75 <= ${BUDGET}) break; }
        if (!out.toDataURL("image/webp").startsWith("data:image/webp")) throw new Error("this browser writes no WebP");
        return best;
      })()`);
    },
  };
  const close = async () => {
    try { await Promise.race([send("Browser.close"), sleep(3000)]); } catch {}
    if (process.platform === "win32") spawnSync("powershell", ["-NoProfile", "-Command", "Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'msedge.exe','chrome.exe' -and $_.CommandLine -like ('*' + $env:CAPO_SHOTS + '*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"], { stdio: "ignore", env: { ...env, CAPO_SHOTS: path.basename(dir) } });
    else child.kill("SIGKILL");
    ws.close(), server.close(), server.closeAllConnections();
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch { console.log(`(left a temporary folder: ${dir})`); }
  };
  return { tab, close, version: (await send("Browser.getVersion")).product };
}

/* ---- the table games ---- */

/** The page's bars and panels, hidden for a clean board (the board is laid out again for the room this leaves). */
const CLEAN = `#bar, #seats, #act, #toast, #turn, #ticker, #news, #foot, #gate-why, #coach, #overview, .edge-pan, .board-zoom, .cell-tag, #stage > .chip { display: none !important }`;

/** What a clean shot keeps, in CSS pixels: the board above the folded drawer's strip, at the pictures' shape (16 by 10). */
const CLEAN_CROP = { x: 64, y: 0, w: 1152, h: 720 };

/**
 * Each table game: its moments, in the order the game page shows them (the first is its large picture). A moment is
 *   at: a share of the game's moves (0 to 1), or
 *   when: an event type the rules write (src/games/<key>/rules.js), the one nearest `near` (a share), or
 *   end: true, the bots' last move and the end screen.
 * clean: hide the bars and panels. live: let the bots play the next move at Normal speed and shoot `after` ms after it lands.
 * zoom: steps of the page's own zoom (+ is 1, - is -1) before the shot.
 */
export const TABLE = {
  banners: { moments: [
    { name: "banners-mid", at: 0.42, clean: true },
    { name: "banners-fight", when: "out", near: 0.55, live: true, after: 900 },
    { name: "banners-open", at: 0.07, clean: true, zoom: 2 },
    { name: "banners-end", end: true }] },
  fable: { moments: [
    { name: "fable-mid", at: 0.45, clean: true },
    { name: "fable-cut", when: "split", near: 0.4, live: true, after: 700 },
    { name: "fable-open", at: 0.04, clean: true, zoom: 1 },
    { name: "fable-end", end: true }] },
  glass: { moments: [
    { name: "glass-mid", at: 0.55, clean: true },
    { name: "glass-roll", when: "roll", near: 0.65, live: true, after: 900 },
    { name: "glass-open", at: 0.07, clean: true, zoom: 1 },
    { name: "glass-end", end: true }] },
  inch: { moments: [
    { name: "inch-mid", at: 0.5, clean: true },
    { name: "inch-fall", when: "out", near: 0.3, clean: true, zoom: 1 },
    { name: "inch-open", at: 0.12, clean: true },
    { name: "inch-end", end: true }] },
  margins: { moments: [{ name: "margins-mid", at: 0.5, clean: true }, { name: "margins-reveal", when: "reveal", near: 0.5, live: true, after: 1200 }] },
  stacking: { moments: [{ name: "stacking-mid", at: 0.4, clean: true }, { name: "stacking-topple", when: "topple", near: 0.5, live: true, after: 700 }] },
  tile: { moments: [{ name: "tile-mid", at: 0.7, clean: true, zoom: 1 }, { name: "tile-score", when: "score", near: 0.6, live: true, after: 900 }] },
  garden: { moments: [{ name: "garden-mid", at: 0.6, clean: true }, { name: "garden-link", when: "link", near: 0.75, live: true, after: 800 }] },
};

const keyOf = (key) => `capo-${key}-2`;
/** The game's rules, for the events of each move (the bots' game is replayed in Node to find its moments). */
async function rulesOf(key) {
  const mod = await import(`../src/games/${key}/rules.js`);
  return Object.values(mod).find((v) => v && typeof v === "object" && v.id === key && typeof v.setup === "function" && typeof v.apply === "function");
}

/** Play one game between bots on a fixed seed, at Instant speed; the page keeps every save. Answers the last save and its moves. */
async function playOut(tab, key, look, cfg) {
  const pre = before({ seed: `shots ${key}`, key, look });
  await tab.go(`play/${key}.html`, pre, 2500);
  await tab.run(`(() => { document.getElementById("own").open = true; document.getElementById("start").click(); })()`); // the setup as it opens: the game's usual seats, you and bots
  await tab.until(`!!localStorage.getItem(${JSON.stringify(keyOf(key))})`, 15000, `${key}: no game began`);
  const kept = JSON.parse(await tab.run(`localStorage.getItem(${JSON.stringify(keyOf(key))})`));
  kept.kinds = kept.kinds.map(() => "normal");
  await tab.go(`play/${key}.html#continue`, pre + `;try { localStorage.setItem(${JSON.stringify(keyOf(key))}, ${JSON.stringify(JSON.stringify(kept))}); } catch {}`, 500);
  // the end: the bar says so; a real-time game where your nation falls first asks whether to watch, and the bots play on
  for (const end = Date.now() + 900000; ; await sleep(1000)) {
    if (Date.now() > end) throw new Error(`${key}: the bots' game did not end in 15 minutes`);
    const st = await tab.run(`(() => { const b = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Watch" && b.getClientRects().length); if (b) b.click(); return /The end/.test(document.getElementById("bar")?.textContent || ""); })()`);
    if (st) break;
  }
  const last = await tab.run(`(() => { const all = globalThis.__kept; return all[all.length - 1]; })()`);
  return { kept, save: JSON.parse(last).save };
}

/** The move counts of the moments, from the bots' game replayed in Node. */
async function momentsOf(key, saveText, moments) {
  const { createMatch } = await import("../src/core/index.js");
  const game = await rulesOf(key), f = JSON.parse(saveText), m = createMatch(game, { options: f.options, seed: f.seed, salts: f.salts || [] });
  const types = f.moves.map((mv) => m.play(mv).map((e) => e.type ?? e.kind));
  const n = f.moves.length;
  return moments.map((x) => {
    if (x.end) return { ...x, n: n - 1 };
    if (x.at !== undefined) return { ...x, n: Math.round(x.at * n) };
    const hits = types.map((t, i) => (t.includes(x.when) ? i : -1)).filter((i) => i >= 0);
    if (!hits.length) throw new Error(`${key}: no ${x.when} in the bots' game of ${n} moves (${[...new Set(types.flat())].join(" ")})`);
    const i = hits.reduce((a, b) => (Math.abs(b - x.near * n) < Math.abs(a - x.near * n) ? b : a));
    return { ...x, n: i }; // the position before that move; it is played live, or the still is taken after it (below)
  });
}

/** Open the game at the save of n moves, every seat a person (nothing moves) or every seat a bot (live), and shoot. */
async function moment(tab, key, look, kept, x, save) {
  const kinds = kept.kinds.map(() => (x.live || x.end ? "normal" : "you")), n = x.from;
  const pre = before({ seed: `shots ${key} ${x.name}`, key, look, speed: x.live || x.end ? "normal" : "instant" });
  const drawer = x.clean ? `localStorage.setItem("capo-drawer", "shut");` : `localStorage.removeItem("capo-drawer");`; // a clean board: the move drawer folded, so the board has the width
  await tab.go(`play/${key}.html#continue`, pre + `;try { ${drawer} if (!sessionStorage.getItem("shot")) { sessionStorage.setItem("shot", "1"); localStorage.setItem(${JSON.stringify(keyOf(key))}, ${JSON.stringify(JSON.stringify({ save, kinds, look: kept.look }))}); } } catch {}`, 2500);
  await tab.run(`sessionStorage.removeItem("shot")`);
  if (x.end) await tab.until(`/The end/.test(document.getElementById("bar")?.textContent || "") && !!document.querySelector("dialog[open], .sheet:not([hidden])")`, 60000, `${key}: no end screen`);
  else if (x.live) { await tab.until(`globalThis.__kept.some((v) => JSON.parse(JSON.parse(v).save).moves.length > ${n})`, 60000, `${key}: the bot did not move`); await sleep(x.after || 800); }
  if (x.clean) {
    await tab.run(`(() => { const s = document.createElement("style"); s.textContent = ${JSON.stringify(CLEAN)}; document.head.append(s); dispatchEvent(new Event("resize")); })()`);
    await sleep(1800);
  }
  if (x.zoom) { await tab.run(`(() => { const st = document.getElementById("stage"); for (let i = 0; i < ${Math.abs(x.zoom)}; i++) st.dispatchEvent(new KeyboardEvent("keydown", { key: "${x.zoom > 0 ? "+" : "-"}", bubbles: true })); })()`); await sleep(1800); }
  if (x.end) await sleep(1500);
  return tab.png();
}
/** The move count each moment opens at: a live move or the end is played from the save before it; a still of an event is after it. */
const openAt = (x) => (x.live || x.end ? x.n : x.when ? x.n + 1 : x.n);

/** All the shots of one table game: [name, png] for each moment. */
async function tableShots(tab, key, look) {
  const cfg = TABLE[key], { kept, save } = await playOut(tab, key, look, cfg);
  // another look: its large picture only
  const moments = (await momentsOf(key, save, look ? cfg.moments.slice(0, 1) : cfg.moments)).map((x) => ({ ...x, from: openAt(x) }));
  // the saves at those moments, from the ones the page kept while the bots played (in this page's memory: taken before it is left)
  const saves = await tab.run(`(() => { const want = new Set(${JSON.stringify(moments.map((x) => x.from))}), out = {}; for (const v of globalThis.__kept) { const s = JSON.parse(v), n = JSON.parse(s.save).moves.length; if (want.has(n)) out[n] = s.save; } return out; })()`);
  const out = [];
  for (const x of moments) {
    if (!saves[x.from]) throw new Error(`${key}: no save at move ${x.from}`);
    out.push([x.name, await moment(tab, key, look, kept, x, saves[x.from]), { crop: x.clean ? CLEAN_CROP : null, ...x }]);
    console.log(`  ${x.name}: move ${x.from} of the bots' game`);
  }
  return out;
}

/** The main games: with --look, only these are shot, one picture each (beta/shots, for the owner's testing; not shipped). */
const MAIN = ["banners", "fable", "glass", "inch", "game"];
/** The size of every picture made. */
export const SIZE = [960, 600];

async function main() {
  const all = [...Object.keys(TABLE), "game"], look = arg("--look"), only = arg("--games")?.split(",") || (look ? MAIN : all);
  const bad = only.filter((k) => !all.includes(k));
  if (bad.length) { console.log(`No such game: ${bad.join(", ")}. The games: ${all.join(" ")}`); process.exit(1); }
  const out = path.resolve(root, arg("--out") || (look ? `beta/shots` : "site/shots")), png = process.argv.includes("--png");
  mkdirSync(out, { recursive: true });
  const { tab, close, version } = await open();
  console.log(`${version}, ${VIEW.w} by ${VIEW.h} at ${VIEW.dpr}x, into ${path.relative(root, out) || "."}${look ? `, the ${look} look` : ""}`);
  let failed = 0;
  try {
    for (const key of only) {
      console.log(key);
      try {
        const shots = key === "game" ? await capoShots(tab, look) : await tableShots(tab, key, look);
        for (const [name, data, x] of shots) {
          const file = `${name}${look ? `-${look}` : ""}`;
          if (png) writeFileSync(path.join(out, `${file}.png`), Buffer.from(data, "base64"));
          const { q, data: webp } = await tab.webp(data, SIZE[0], SIZE[1], x?.crop || null);
          const bytes = Buffer.from(webp, "base64");
          writeFileSync(path.join(out, `${file}.webp`), bytes);
          console.log(`  ${file}.webp  ${(bytes.length / 1000).toFixed(1)} kB, quality ${Math.round(q * 100)}`);
        }
      } catch (e) { failed++; console.log(`  STOP ${e.message}`); }
    }
    if (tab.problems.length) console.log(`The pages said:\n  ${[...new Set(tab.problems)].join("\n  ")}`);
  } finally { await close(); }
  console.log(`${only.length - failed} of ${only.length} games shot in ${((Date.now() - started) / 1000).toFixed(0)} s.`);
  process.exitCode = failed ? 1 : 0;
}

/* ---- Capo, the story game, and the front page ---- */

/** In the page: press the first button or link on view whose words start with t. */
const PRESS = `globalThis.__press = (t, sel = "button, a, label, [role=tab], summary") => { const e = [...document.querySelectorAll(sel)].filter((b) => b.getClientRects().length && !b.disabled).find((b) => b.textContent.trim().startsWith(t)); if (!e) throw new Error("nothing to press: " + t); e.click(); return true; };`;

/** Capo by the rules alone, as Poland in Late 2026: the setup's last step over the map, a province's card in the first turn, the
 *  council convened, and the website's front page. Its order is the game page's. */
async function capoShots(tab, look) {
  const pre = before({ seed: "shots game", key: "game", look, speed: "normal" }), step = async (js, ms = 1500) => { if (env.SHOTS_DEBUG) console.log("  step", js.slice(0, 60)); await tab.run(`(() => { ${PRESS} ${js} })()`); await sleep(ms); };
  await tab.go("site/", pre, 9000); // the front page first, its live board dealt and playing
  await tab.run(`scrollTo(0, 0)`);
  await sleep(1000);
  const front = await tab.png();
  await tab.go("play/game.html", pre, 5000);
  await step(`__press("Next: your country");`);
  await step(`const i = document.querySelector("input[type=search]"); i.focus(); i.value = "Poland"; i.dispatchEvent(new Event("input", { bubbles: true }));`);
  await step(`__press("Next: you");`);
  await step(`__press("Next");`, 4000);
  const setup = await tab.png();
  await step(`__press("Begin", "button");`, 2500);
  await step(`[...document.querySelectorAll("input[type=checkbox]")].find((e) => e.getClientRects().length).click(); __press("Accept and begin");`, 5000);
  await step(`__press("Skip");`, 2500);
  // a province's card: Lublin, pressed on the map where the first turn opens (the view is the same each time: Poland, whole)
  await tab.run(`document.activeElement?.blur()`);
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: CAPO_PROVINCE[0], y: CAPO_PROVINCE[1], button: "left", clickCount: 1 });
  await sleep(3000);
  const card = await tab.png();
  await step(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); __press("Advisors");`);
  await step(`__press("Form your council");`);
  await step(`const q = document.getElementById("council-question"); q.value = ${JSON.stringify(CAPO_QUESTION)}; q.dispatchEvent(new Event("input", { bubbles: true })); __press("Convene them");`, 4000);
  await tab.run(`(() => { const h = [...document.querySelectorAll("h3")].find((e) => /answered each other/.test(e.textContent)); (h || document.getElementById("council-question"))?.scrollIntoView({ block: "start" }); })()`);
  await sleep(1200);
  const council = await tab.png();
  return [["capo-card", card], ["capo-council", council], ["capo-setup", setup], ["capo-front", front]].slice(0, look ? 1 : 4); // another look: the card only
}
/** Where Lublin lies in the first turn's view, in CSS pixels; and the question the council argues. */
const CAPO_PROVINCE = [776, 478], CAPO_QUESTION = "Should we double the army along the eastern border?";

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
