// SPDX-License-Identifier: AGPL-3.0-or-later
// The launcher's accessibility run (phase 4b, piece H; docs/plans/launcher-ui.md sections 3.3 and 6, exit test 5 and 6): the
// desktop app's Home in a headless Chrome or Edge, with a stand-in for the app's bridge that keeps a look (prefs), in parts:
//   tree     The accessibility tree (Accessibility.getFullAXTree) in every layout and every place: landmarks there and
//            named, one h1, no heading level skipped, every control named, the tab list, lists and tables in their right
//            roles, the current place marked, live regions where things change, nothing focusable hidden. And the
//            Settings place: the eleven pickers and hex fields named, the contrast table a real table, Pass and Fail
//            in words, each Fix named for its pair, and a failing theme said aloud in Settings and on Home.
//   zoom     200 per cent (1120x680 at two device pixels a CSS pixel): no sideways scroll in any place, and every stop the
//            Tab key reaches is drawn, in the window and not covered by anything (a fixed bar).
//   motion   Reduced motion, by the system and by the record: no transition or animation runs, before or after moving about.
//   contrast Every look on both grounds, in every layout and place: the computed colour of each piece of text against the
//            computed colour behind it, 4.5 to 1 (3 to 1 for large text); and with high contrast on, 7 to 1 for all text.
//            The focus ring of each Tab stop against what is behind it: 3 to 1, or 4.5 to 1 with high contrast on.
//   forced   Forced colours (Windows high contrast): every Tab stop shows a ring, and the current place is told apart
//            by more than colour.
// node tools/launcher-a11y.mjs [--browser path] [--parts tree,zoom,motion,contrast,forced] [--looks tent,clear]
// A new profile on a free port from 20000 to 40000; the run closes the browser it started.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeServer } from "./serve.mjs";
import { LOOKS, presetRecord } from "../site/looks.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), env = process.env, started = Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), at = process.argv.indexOf("--browser");
const until = async (test, ms, why) => { for (const end = Date.now() + ms; !(await test()); await sleep(80)) if (Date.now() > end) throw new Error(why); };
const places = process.platform === "win32" ? [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].filter(Boolean).flatMap((d) => ["Microsoft/Edge/Application/msedge.exe", "Google/Chrome/Application/chrome.exe"].map((r) => path.join(d, r)))
  : process.platform === "darwin" ? ["Microsoft Edge", "Google Chrome", "Chromium"].map((n) => `/Applications/${n}.app/Contents/MacOS/${n}`)
  : (env.PATH || "").split(":").flatMap((d) => ["microsoft-edge", "google-chrome", "google-chrome-stable", "chromium", "chromium-browser"].map((n) => path.join(d, n)));
const exe = (at > 0 ? process.argv[at + 1] : env.CAPO_BROWSER) || places.find((p) => existsSync(p));
if (!exe || !existsSync(exe)) { console.log(`No Chrome or Edge found${exe ? " at " + exe : ""}. Give one with --browser path.`); process.exit(1); }

const only = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1].split(",") : null; };
const LAYOUTS = ["rail", "tabs", "tiles", "split", "ledger"];
const PLACES = ["home", "continue", "library", "shelf", "ai", "packs", "settings", "testers", "coda"];
const PARTS = only("--parts") || ["tree", "zoom", "motion", "contrast", "forced"];
const LOOK_KEYS = only("--looks") || LOOKS.map((l) => l.key);

/** A port nobody listens on, from 20000 to 40000. */
async function freePort() {
  for (let n = 0; n < 50; n++) {
    const port = 20000 + Math.floor(Math.random() * 20001);
    const free = await new Promise((r) => { const s = createServer().once("error", () => r(false)).once("listening", () => s.close(() => r(true))).listen(port, "127.0.0.1"); });
    if (free) return port;
  }
  throw new Error("no free port from 20000 to 40000");
}

// The stand-in for the app's bridge, as tools/launcher-run.mjs has it, with prefs: the look kept is the record given.
const fake = (record) => `(() => {
  const when = Date.now() - 3600000;
  let kept = ${JSON.stringify(record)};
  globalThis.bridge = {
    info: async () => ({ kind: "desktop", version: "1.0.0", can: ["info", "saves.write", "saves.list", "saves.read", "saves.remove", "update.status", "update.apply", "packs.status", "packs.get", "packs.remove", "prefs.get", "prefs.set"] }),
    saves: { list: async (k) => (k === "story" ? [{ id: "story/capo-pol-turn-12.json", name: "capo-pol-turn-12", when, size: 9 }] : k === "table" ? [{ id: "table/glass-14.json", name: "glass-14", when: when - 60000, size: 9 }] : []), write: async () => ({ id: "x" }), read: async () => null, remove: async () => true },
    update: { status: async () => ({ off: false, why: "This is the newest version." }), apply: async () => ({ why: "Nothing to install." }) },
    packs: { status: async () => ({ off: false, packs: [] }), get: async () => ({ ok: false }), remove: async () => ({ ok: false }), url: () => "" },
    prefs: { get: async () => kept, set: async (n, d) => { kept = d; return true; } },
  };
  addEventListener("click", (e) => { const a = e.target.closest && e.target.closest("a[href*='play/']"); if (a) { e.preventDefault(); globalThis.__went = a.getAttribute("href"); } }, true);
  addEventListener("securitypolicyviolation", (e) => console.error("page rule refused", e.violatedDirective, e.blockedURI));
})();`;

const server = makeServer(root), dir = mkdtempSync(path.join(tmpdir(), "capo-a11y-"));
const base = await new Promise((r) => server.listen(0, "127.0.0.1", () => r(`http://127.0.0.1:${server.address().port}/`)));
const port = await freePort();
const flags = ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--mute-audio", "--window-size=1280,800", `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`];
if (process.platform === "linux" && env.CI) flags.push("--no-sandbox");
const child = spawn(exe, [...flags, "about:blank"], { stdio: "ignore" }), stop = setTimeout(() => { console.log("Gave up after 20 minutes"); finish(1); }, 1200000);
let gone = "", ws, id = 0, failed = 0, ran = 0;
child.on("exit", (code) => { if (code) gone = `the browser ended with code ${code}`; }).on("error", (e) => { gone = `could not start ${exe}: ${e.message}`; });

const waiting = new Map(), listeners = new Set();
const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
  const n = ++id, timer = setTimeout(() => { waiting.delete(n); no(new Error(`${method} had no answer in 20 s`)); }, 20000);
  waiting.set(n, { ok: (r) => { clearTimeout(timer); ok(r); }, no: (e) => { clearTimeout(timer); no(e); } }), ws.send(JSON.stringify({ id: n, method, params, sessionId }));
});
const run = (expression, sessionId) => send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId).then((r) => { if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; });
const KEYS = { Tab: [9, "Tab"], Enter: [13, "Enter", "\r"] };
async function key(name, s, shift = false) {
  const [code, k, text] = KEYS[name], modifiers = shift ? 8 : 0;
  await send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", key: k, code: k, windowsVirtualKeyCode: code, text, modifiers }, s);
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code: k, windowsVirtualKeyCode: code, modifiers }, s);
}

/* ---- in the page ---- */
// colours: the computed value as [r, g, b, a] (0 to 255, alpha 0 to 1), whatever form the browser writes it in
const COLOUR = `
const parse = (s) => { let m = /rgba?\\(([^)]+)\\)/.exec(s); if (m) { const p = m[1].split(/[\\s,\\/]+/).filter(Boolean).map(parseFloat); return [p[0], p[1], p[2], p[3] ?? 1]; }
  m = /color\\(srgb ([^)]+)\\)/.exec(s); if (m) { const p = m[1].split(/[\\s\\/]+/).filter(Boolean).map(parseFloat); return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1]; }
  return null; };
const over = (top, under) => { const a = top[3]; return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1); };
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const ratio = (a, b) => { const x = lum(a) + 0.05, y = lum(b) + 0.05; return Math.max(x, y) / Math.min(x, y); };
const hex = (c) => "#" + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
/** What is behind an element: every background from the page down, laid over each other; null if a picture is among them. */
const behind = (e) => { const chain = []; for (let x = e; x; x = x.parentElement) chain.unshift(x);
  let c = [255, 255, 255, 1];
  for (const x of chain) { const cs = getComputedStyle(x); if (cs.backgroundImage !== "none" && !/^(html|body)$/i.test(x.tagName)) return null; const b = parse(cs.backgroundColor); if (b && b[3] > 0) c = over(b, c); }
  return c; };
const drawn = (e) => { for (let x = e; x; x = x.parentElement) { if (x.hidden) return false; } const cs = getComputedStyle(e); return e.getClientRects().length > 0 && cs.visibility !== "hidden" && Number(cs.opacity) > 0; };
const named = (e) => e.id ? "#" + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\\s+/).join(".") : "") + ' "' + (e.textContent || e.value || "").replace(/\\s+/g, " ").trim().slice(0, 30) + '"';
`;
/** Every piece of text drawn, against what is behind it. need: the bar for text; big: the bar for large text. */
const TEXT = (need, big) => `(() => { ${COLOUR}
  const out = [], seen = new Set(), skipped = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const els = [];
  for (let t; (t = walk.nextNode());) if (t.data.trim()) { const e = t.parentElement; if (!seen.has(e)) { seen.add(e); els.push(e); } }
  els.push(...document.querySelectorAll("input[type=text], input[type=search], textarea"));
  for (const e of els) {
    if (e.closest(".vh, [aria-hidden=true], .lk-sample, script, style, noscript, title") || !drawn(e)) continue;
    if (/^(INPUT|TEXTAREA)$/.test(e.tagName) && !e.value) continue;
    const cs = getComputedStyle(e), bg = behind(e), fg = parse(cs.color);
    if (!bg || !fg) { skipped.push(named(e)); continue; }
    const f = over(fg, bg), r = ratio(f, bg), size = parseFloat(cs.fontSize), bold = Number(cs.fontWeight) >= 700;
    const bar = size >= 24 || (size >= 18.66 && bold) ? ${big} : ${need};
    if (r < bar - 0.005) out.push(named(e) + " " + hex(f) + " on " + hex(bg) + " is " + r.toFixed(2) + " to 1, needs " + bar);
  }
  return { out, skipped, n: els.length };
})()`;
/** Anything wider than the window that is not inside something that scrolls on its own (as tools/launcher-run.mjs). */
const SIDEWAYS = `(() => {
  const w = document.documentElement.clientWidth, out = [];
  if (document.documentElement.scrollWidth > w + 1) out.push("the page is " + document.documentElement.scrollWidth + " px wide in a " + w + " px window");
  for (const e of document.body.querySelectorAll("*")) {
    const r = e.getBoundingClientRect(); if (!r.width || r.right <= w + 1) continue;
    let inside = false; for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(x).overflowX)) { inside = true; break; }
    if (!inside) out.push((e.id ? "#" + e.id : e.tagName.toLowerCase() + "." + e.className) + " reaches " + Math.round(r.right));
  }
  return out.slice(0, 3);
})()`;
/** The element with focus: drawn, in the window, on top at its own centre, its ring (style, width, colour against what is
 *  behind it), and whether a box that clips its overflow cuts the ring. */
const STOP = `(async () => { ${COLOUR}
  // a smooth scroll to the stop ends first: still for three frames with the stop in the window, or a second and a half
  const e = document.activeElement, inView = () => { const b = e?.getBoundingClientRect(); return !b || (b.bottom > 0 && b.top < innerHeight); };
  for (let i = 0, y = -1, x = -1, still = 0; i < 90 && (still < 3 || !inView()); i++) { still = y === scrollY && x === scrollX ? still + 1 : 0; y = scrollY; x = scrollX; await new Promise((r) => requestAnimationFrame(r)); }
  if (!e || e === document.body || e === document.documentElement) return null;
  const r = e.getBoundingClientRect(), cs = getComputedStyle(e), W = innerWidth, H = innerHeight;
  const cx = Math.min(Math.max(r.left + r.width / 2, 0), W - 1), cy = Math.min(Math.max(r.top + Math.min(r.height, 40) / 2, 0), H - 1);
  const top = document.elementFromPoint(cx, cy);
  const covered = !!top && top !== e && !e.contains(top) && !top.contains(e);
  const coverer = covered ? named(top.closest("nav, header, [id]") || top) : "";
  const inWindow = r.bottom > 0 && r.top < H && r.right > 0 && r.left < W && r.width > 0 && r.height > 0;
  const width = parseFloat(cs.outlineWidth) || 0, off = parseFloat(cs.outlineOffset) || 0, ring = cs.outlineStyle !== "none" && width >= 2;
  let under = behind(e.parentElement || e);
  const sh = /(rgba?\\([^)]+\\)|color\\([^)]+\\)) 0px 0px 0px ([\\d.]+)px/.exec(cs.boxShadow);
  if (sh && parseFloat(sh[2]) >= off + width && under) under = over(parse(sh[1]), under);
  const oc = parse(cs.outlineColor), seen = ring && oc && under ? ratio(over(oc, under), under) : 0;
  let clipped = "";
  const out = { l: r.left - off - width, t: r.top - off - width, r: r.right + off + width, b: r.bottom + off + width };
  for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) {
    const xs = getComputedStyle(x); if (xs.display === "contents" || !/auto|scroll|hidden|clip/.test(xs.overflowX + xs.overflowY)) continue;
    const q = x.getBoundingClientRect(), cut = [out.l < q.left - 0.5, out.t < q.top - 0.5, out.r > q.right + 0.5, out.b > q.bottom + 0.5].filter(Boolean).length;
    if (cut) { clipped = named(x); break; }
  }
  return { box: [r.left, r.top, r.right, r.bottom].map(Math.round).join(","), name: named(e), id: e.id, fv: e.matches(":focus-visible"), inWindow, covered, coverer, ring, width, style: cs.outlineStyle, colour: oc ? hex(oc) : cs.outlineColor, seen, clipped };
})()`;
/** In the page: go to a place by its link, as a click does, and wait for it to draw. */
const GO = (place) => `(async () => {
  document.getElementById("to-${place}").click();
  const ready = () => ${place === "ai" ? `!!document.querySelector("#desk .aipanel, #desk a")` : place === "packs" ? `document.querySelectorAll("#tier input").length === 4 && !/Looking/.test(document.getElementById("pack-list").textContent)` : place === "settings" ? `document.querySelectorAll("#look input").length > 10` : "true"};
  for (let i = 0; i < 100 && !ready(); i++) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return ready();
})()`;

/* ---- one page ---- */
/** A new tab on Home with the record kept, at a size, with media features; answers { s, say, problems, close }. */
async function open(record, { w = 1120, h = 680, zoom = 1, media = [] } = {}) {
  const problems = new Set(), say = (t) => problems.add(String(t).replace(/\s+/g, " ").slice(0, 260)), urls = new Map();
  const { targetId } = await send("Target.createTarget", { url: "about:blank" }), { sessionId: s } = await send("Target.attachToTarget", { targetId, flatten: true });
  const on = ({ method, params: p, sessionId }) => {
    if (sessionId !== s) return;
    if (method === "Runtime.exceptionThrown") say("uncaught: " + (p.exceptionDetails.exception?.description || p.exceptionDetails.text).split("\n")[0]);
    else if (method === "Runtime.consoleAPICalled" && (p.type === "error" || p.type === "assert")) say("console: " + p.args.map((a) => a.value ?? a.description ?? a.type).join(" "));
    else if (method === "Network.requestWillBeSent") urls.set(p.requestId, p.request.url);
    else if (method === "Network.responseReceived" && p.response.status >= 400) say(`request: ${p.response.status} ${p.response.url}`);
    else if (method === "Network.loadingFailed" && !p.canceled) say(`request failed: ${p.errorText} ${urls.get(p.requestId) || ""}`);
  };
  listeners.add(on);
  for (const m of ["Page.enable", "Runtime.enable", "Network.enable"]) await send(m, {}, s);
  await send("Emulation.setDeviceMetricsOverride", { width: Math.round(w / zoom), height: Math.round(h / zoom), deviceScaleFactor: zoom, mobile: false }, s);
  if (media.length) await send("Emulation.setEmulatedMedia", { features: media }, s);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: fake(record) }, s);
  await send("Page.navigate", { url: base + "site/home.html" }, s);
  await until(async () => (await run(`document.documentElement.dataset.layout === ${JSON.stringify(record.layout)} && !document.getElementById("places").hidden && document.querySelectorAll("#games a").length === 5 && document.querySelectorAll("#saves a").length > 0`, s).catch(() => false)), 15000, "the launcher did not draw in 15 s");
  await sleep(120);
  const close = async () => { listeners.delete(on); await send("Target.closeTarget", { targetId }).catch(() => {}); };
  return { s, say, problems, close };
}
/** Paints another record on the open page, as Settings does: the look through startLook, the layout through the shell. */
const repaint = (s, record) => run(`(async () => {
  dispatchEvent(new CustomEvent("overture-look", { detail: ${JSON.stringify(record)} }));
  (await import(new URL("launcher.js", location.href).href)).setLayout(${JSON.stringify(record.layout)});
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
})()`, s);

/** Tab from the top of the page until focus comes round again; check(stop) for each stop. Answers the stops. */
async function tabWalk(s, check, most = 140) {
  await run(`document.activeElement?.blur(); window.scrollTo({ top: 0, left: 0, behavior: "instant" }); document.body.focus()`, s);
  const seen = new Set(), stops = [];
  for (let n = 0; n < most; n++) {
    await key("Tab", s);
    const st = await run(STOP, s);
    if (!st) { if (n > 0) break; continue; }
    const k = st.name + "|" + st.id;
    if (seen.has(k)) break;
    seen.add(k), stops.push(st), check(st);
  }
  return stops;
}

/* ---- the parts ---- */
const rec = (key, ground, more = {}) => presetRecord(key, ground, { layout: "split", ...more });

/** The accessibility tree of the page as it is now: answers the problems found. */
async function treeCheck(s, layout, place) {
  const out = [];
  const { nodes } = await send("Accessibility.getFullAXTree", {}, s);
  const live = nodes.filter((n) => !n.ignored);
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const role = (n) => n.role?.value || "", name = (n) => (n.name?.value || "").trim(), prop = (n, k) => n.properties?.find((p) => p.name === k)?.value?.value;
  const kids = (n) => (n.childIds || []).map((c) => byId.get(c)).filter(Boolean);
  /** The nearest descendants that are not ignored or generic. */
  const under = (n) => kids(n).flatMap((c) => (c.ignored || role(c) === "generic" || role(c) === "none" ? under(c) : [c]));
  // landmarks
  const lm = (r) => live.filter((n) => role(n) === r);
  if (lm("main").length !== 1) out.push(`${lm("main").length} main landmarks`);
  if (lm("banner").length > 1) out.push(`${lm("banner").length} banners`);
  for (const r of ["navigation", "complementary", "region", "form", "search"]) for (const n of lm(r)) if (!name(n)) out.push(`a ${r} landmark with no name`);
  if (!lm("navigation").some((n) => name(n) === "Places")) out.push("no navigation landmark named Places");
  // headings
  const hs = live.filter((n) => role(n) === "heading").map((n) => ({ level: Number(prop(n, "level")), name: name(n) }));
  const ones = hs.filter((x) => x.level === 1);
  if (ones.length !== 1) out.push(`${ones.length} h1: ${ones.map((x) => x.name).join(", ")}`);
  for (let i = 1; i < hs.length; i++) if (hs[i].level > hs[i - 1].level + 1) out.push(`heading level skipped: h${hs[i - 1].level} "${hs[i - 1].name}" then h${hs[i].level} "${hs[i].name}"`);
  if (hs[0] && hs[0].level !== 1) out.push(`the first heading is h${hs[0].level} "${hs[0].name}"`);
  // names
  const CONTROLS = ["link", "button", "tab", "checkbox", "radio", "textbox", "searchbox", "combobox", "ColorWell", "menuitem", "switch", "slider", "spinbutton", "listbox", "option", "PopUpButton"];
  for (const n of live) if (CONTROLS.includes(role(n)) && !name(n)) out.push(`a ${role(n)} with no name`);
  const fixes = live.filter((n) => role(n) === "button" && /^Fix /.test(name(n)) && name(n) !== "Fix it");
  if (new Set(fixes.map(name)).size !== fixes.length) out.push("two Fix buttons with the same name");
  // roles by layout
  const tablist = live.filter((n) => role(n) === "tablist"), tabs = live.filter((n) => role(n) === "tab");
  if (layout === "tabs") {
    if (tablist.length !== 1) out.push(`${tablist.length} tab lists`);
    const sel = tabs.filter((n) => prop(n, "selected") === true);
    if (sel.length !== 1) out.push(`${sel.length} tabs selected`);
    else if (name(sel[0]).split(" ")[0] !== (await run(`document.getElementById("room-h").textContent`, s)).split(" ")[0]) out.push(`the selected tab "${name(sel[0])}" is not the room`);
    for (const t of tablist) if (under(t).some((c) => role(c) !== "tab")) out.push("the tab list holds more than tabs: " + under(t).filter((c) => role(c) !== "tab").map(role).join(", "));
    const panel = live.filter((n) => role(n) === "tabpanel");
    if (panel.length !== 1 || !name(panel[0])) out.push(`the tab panel: ${panel.length}, named "${panel[0] ? name(panel[0]) : ""}"`);
  } else if (tablist.length || tabs.length) out.push("tab roles outside Banner Row");
  const tables = live.filter((n) => role(n) === "table");
  for (const t of tables) {
    const rows = live.filter((n) => role(n) === "row" && (() => { for (let p = n; p; p = byId.get(p.parentId)) if (p === t) return true; return false; })());
    const head = rows.filter((r) => under(r).some((c) => role(c) === "columnheader"));
    if (!name(t)) out.push("a table with no name");
    if (head.length !== 1) { out.push(`table "${name(t)}": ${head.length} header rows`); continue; }
    const cols = under(head[0]).length;
    for (const r of rows) {
      const cells = under(r);
      if (cells.some((c) => !["cell", "rowheader", "columnheader", "gridcell"].includes(role(c)))) out.push(`table "${name(t)}": a row holds ${cells.filter((c) => !["cell", "rowheader", "columnheader", "gridcell"].includes(role(c))).map(role).join(", ")}`);
      if (r !== head[0] && cells.length !== cols && layout !== "ledger") out.push(`table "${name(t)}": a row of ${cells.length} cells under ${cols} headers`);
    }
  }
  if (layout === "ledger" && ["home", "continue", "library"].includes(place) && !tables.length) out.push("the ledger has no table");
  // Settings holds two tables by right: the look's contrast pairs and the play record (site/kit.js)
  if (layout !== "ledger" && tables.some((t) => !/Contrast/.test(name(t)) && !/pair/i.test(name(t)) && !/last finish/i.test(name(t)))) out.push("a table outside the ledger: " + tables.map(name).join(", "));
  // the current place, as the page marks it
  const cur = await run(`(() => { const t = [...document.querySelectorAll("#place-list a")].filter((a) => a.getAttribute("aria-current") === "page" || a.getAttribute("aria-selected") === "true"); return { n: t.length, to: t[0]?.dataset.to || "", room: document.getElementById("room-h").textContent, title: document.title }; })()`, s);
  if (cur.n !== 1 || cur.to !== place) out.push(`the current place is marked on ${cur.n} links (${cur.to}), not ${place}`);
  if (!cur.title.startsWith(cur.room)) out.push(`the title "${cur.title}" does not name the room "${cur.room}"`);
  // focusable but hidden
  const hid = await run(`[...document.querySelectorAll("a[href], button, input, select, textarea, [tabindex]")].filter((e) => e.tabIndex >= 0 && !e.disabled && e.closest("[aria-hidden=true]") && e.getClientRects().length).map((e) => e.id || e.tagName)`, s);
  if (hid.length) out.push("focusable inside aria-hidden: " + hid.join(", "));
  // live regions
  const lives = live.filter((n) => ["polite", "assertive"].includes(prop(n, "live")));
  if (layout === "ledger" && ["home", "continue", "library"].includes(place) && !(await run(`document.getElementById("found").getAttribute("role") === "status" && !!document.getElementById("found").getClientRects().length`, s))) out.push("the ledger's filter count is not a drawn live region");
  if (["packs", "ai", "settings"].includes(place) && !lives.length) out.push("no live region in " + place);
  return out;
}

/** The Settings place, read as a screen reader reads it, and a failing theme said aloud. */
async function settingsCheck(s) {
  const out = [];
  const { nodes } = await send("Accessibility.getFullAXTree", {}, s);
  const live = nodes.filter((n) => !n.ignored), role = (n) => n.role?.value || "", name = (n) => (n.name?.value || "").trim();
  const byDom = await run(`(() => { const o = {}; for (const e of document.querySelectorAll("#look [id^=lk-c-], #look [id^=lk-x-]")) o[e.id] = e.id; return Object.keys(o); })()`, s);
  if (byDom.length !== 22) out.push(`${byDom.length} pickers and hex fields, not 22`);
  // the name of each by its DOM id: resolve through DOM.describeNode would be slow, so ask the page for the computed name
  for (const idv of byDom) {
    const { node } = await send("DOM.describeNode", { objectId: (await send("Runtime.evaluate", { expression: `document.getElementById(${JSON.stringify(idv)})` }, s)).result.objectId }, s);
    const ax = live.find((n) => n.backendDOMNodeId === node.backendNodeId);
    if (!ax || !name(ax)) out.push(`${idv} has no name`);
  }
  const pickNames = live.filter((n) => byDom.length && /colour picker/i.test(name(n))).map(name), hexNames = [];
  for (const idv of byDom.filter((x) => x.startsWith("lk-x-"))) {
    const { node } = await send("DOM.describeNode", { objectId: (await send("Runtime.evaluate", { expression: `document.getElementById(${JSON.stringify(idv)})` }, s)).result.objectId }, s);
    hexNames.push(name(live.find((n) => n.backendDOMNodeId === node.backendNodeId) || {}));
  }
  if (new Set(pickNames).size !== 11) out.push(`the pickers' names are not eleven and different: ${pickNames.join(", ")}`);
  if (new Set(hexNames).size !== 11 || hexNames.some((n, i) => pickNames.includes(n))) out.push(`the hex fields' names are not eleven, different, and apart from the pickers': ${hexNames.join(", ")}`);
  // the contrast table
  const t = live.find((n) => role(n) === "table" && /contrast/i.test(name(n)));
  if (!t) out.push("the contrast table is not a named table");
  const byNode = new Map(nodes.map((n) => [n.nodeId, n])), inT = (n) => { for (let p = n; p; p = byNode.get(p.parentId)) if (p === t) return true; return false; };
  const cols = live.filter((n) => role(n) === "columnheader" && inT(n)).map(name), rhs = live.filter((n) => role(n) === "rowheader" && inT(n)).map(name);
  if (cols.join("|") !== "Pair|Ratio|Needs|Result|Mend") out.push("the contrast table's column headers: " + cols.join("|"));
  if (rhs.length !== 17) out.push(`${rhs.length} row headers in the contrast table, not 17`);
  const words = await run(`[...document.querySelectorAll(".lk-pairs tbody tr")].map((r) => r.querySelector(".lk-res").textContent)`, s);
  if (words.some((w) => !/\b(Pass|Fail)\b/.test(w))) out.push("a result not said as Pass or Fail");
  // break a pair by hand: the warning is said, each Fix is named for its pair, and Fix mends it
  await run(`(() => { const x = document.getElementById("lk-x-muted"); x.focus(); x.value = "#777777"; x.dispatchEvent(new Event("input", { bubbles: true })); x.blur(); })()`, s);
  await sleep(150);
  const after = await run(`(() => ({ status: document.querySelector("#look .lk-status")?.textContent || "", fixes: [...document.querySelectorAll(".lk-pairs button")].map((b) => b.getAttribute("aria-label") || b.textContent), standing: document.getElementById("lk-standing")?.textContent || "", standingRole: document.getElementById("lk-standing")?.getAttribute("role") || "" }))()`, s);
  if (!/hard to read|fail/i.test(after.status)) out.push(`a colour that breaks a pair is not said: the status says "${after.status}"`);
  if (!after.fixes.length || after.fixes.some((f) => !/^Fix \w/.test(f) || f === "Fix")) out.push("Fix buttons not named per pair: " + after.fixes.join(", "));
  if (!/hard to read/.test(after.standing)) out.push("the launcher's standing warning does not show after a change in Settings");
  const liveBefore = await run(`(() => { const b = document.getElementById("lk-standing"); return !!b && b.getAttribute("role") === "status"; })()`, s);
  if (!liveBefore) out.push("the standing warning is not a live region");
  // the standing warning was in the page before its words: a live region made with its words is not read
  if (!(await run(`!!window.__standingEarly`, s))) out.push("the standing warning's live region is made together with its words, so it is not read out");
  await run(`document.querySelector(".lk-check > .lk-btn")?.click()`, s);
  await sleep(150);
  const mended = await run(`({ status: document.querySelector("#look .lk-status")?.textContent || "", standing: document.getElementById("lk-standing")?.textContent || "" })`, s);
  if (!/Every pair passes/.test(mended.status)) out.push(`Fix every failing pair: the status says "${mended.status}"`);
  if (/hard to read/.test(mended.standing)) out.push("the standing warning stays after the fix");
  // the layout, changed in Settings, is said
  await run(`document.getElementById("lk-layout-tabs").click()`, s);
  await sleep(100);
  const lay = await run(`document.querySelector("#look .lk-status")?.textContent || ""`, s);
  if (!/Banner Row/.test(lay)) out.push(`a layout picked in Settings is not said: "${lay}"`);
  await run(`document.getElementById("lk-layout-split").click()`, s);
  return out;
}

async function partTree() {
  for (const layout of LAYOUTS) {
    const t = Date.now(), pg = await open(rec("tent", "dark", { layout }));
    const out = [];
    try {
      // the standing warning's region: note whether it is in the page, empty, before any words come
      await run(`window.__standingEarly = false; new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.id === "lk-standing" && !n.textContent.trim()) window.__standingEarly = true; }).observe(document.body, { childList: true }); if (document.getElementById("lk-standing") && !document.getElementById("lk-standing").textContent.trim()) window.__standingEarly = true;`, pg.s);
      for (const place of PLACES) {
        if (!(await run(GO(place), pg.s))) { out.push(`${place} did not draw`); continue; }
        for (const p of await treeCheck(pg.s, layout, place)) out.push(`${place}: ${p}`);
        if (place === "settings" && layout === "split") for (const p of await settingsCheck(pg.s)) out.push(`settings: ${p}`);
      }
      // the ledger's filter, said
      if (layout === "ledger") {
        await run(GO("home"), pg.s);
        await run(`(() => { const f = document.getElementById("filter"); f.value = "glass"; f.dispatchEvent(new Event("input")); })()`, pg.s);
        const found = await run(`document.getElementById("found").textContent`, pg.s);
        if (!/of \d+ shown/.test(found)) out.push(`the filter count says "${found}"`);
      }
    } catch (e) { out.push(e.message); }
    report(`tree ${layout}`, [...pg.problems, ...out], t, "landmarks, headings, names, roles, current place, live regions" + (layout === "split" ? ", Settings" : ""));
    await pg.close();
  }
}

async function partZoom() {
  for (const layout of LAYOUTS) {
    const t = Date.now(), pg = await open(rec("tent", "dark", { layout }), { zoom: 2 });
    const out = [];
    let stops = 0;
    try {
      for (const place of PLACES) {
        if (!(await run(GO(place), pg.s))) { out.push(`${place} did not draw`); continue; }
        const wide = await run(SIDEWAYS, pg.s);
        if (wide.length) out.push(`${place}: sideways: ${wide.join("; ")}`);
        if (!["home", "settings", "packs"].includes(place)) continue;
        const walked = await tabWalk(pg.s, (st) => {
          if (!st.inWindow) out.push(`${place}: ${st.name} has focus outside the window (at ${st.box})`);
          else if (st.covered) out.push(`${place}: ${st.name} has focus under ${st.coverer}`);
        });
        stops += walked.length;
      }
    } catch (e) { out.push(e.message); }
    report(`zoom ${layout} 200%`, [...pg.problems, ...out], t, `9 places without sideways scroll, ${stops} Tab stops in view and uncovered`);
    await pg.close();
  }
}

const MOVING = `(() => { const out = [];
  for (const e of [document.documentElement, ...document.querySelectorAll("*")]) for (const p of [null, "::before", "::after"]) {
    const cs = getComputedStyle(e, p), tr = cs.transitionDuration.split(",").map(parseFloat), an = cs.animationName !== "none" && cs.animationDuration.split(",").some((d) => parseFloat(d) >= 0.01);
    if (tr.some((d) => d >= 0.01) || an) out.push((e.id ? "#" + e.id : e.tagName.toLowerCase() + "." + String(e.className).trim().split(/\\s+/).join(".")) + (p || "") + (an ? " animates " + cs.animationName : " moves in " + cs.transitionDuration + " (" + cs.transitionProperty + ")"));
  }
  return [...new Set(out)];
})()`;
async function partMotion() {
  const ways = [["system", { media: [{ name: "prefers-reduced-motion", value: "reduce" }] }, {}], ["record", { media: [{ name: "prefers-reduced-motion", value: "no-preference" }] }, { motion: "reduced" }]];
  for (const [how, opts, more] of ways) for (const layout of LAYOUTS) {
    const t = Date.now(), pg = await open(rec("lamp", "dark", { layout, ...more }), opts);
    const out = [];
    try {
      await run(`document.getAnimations().forEach((a) => a.finish())`, pg.s).catch(() => {});
      for (const place of PLACES) {
        await run(GO(place), pg.s);
        const moving = await run(MOVING, pg.s);
        if (moving.length) out.push(`${place}: ${moving.slice(0, 4).join("; ")}${moving.length > 4 ? ` and ${moving.length - 4} more` : ""}`);
        // move about: a pointer over a button, Tab, and the place again
        const b = await run(`(() => { const r = [...document.querySelectorAll("#app .btn, #app button, #place-list a")].find((e) => e.getClientRects().length)?.getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2] : null; })()`, pg.s);
        if (b) await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: b[0], y: b[1] }, pg.s);
        await key("Tab", pg.s); await key("Tab", pg.s);
        const running = await run(`document.getAnimations().filter((a) => a.playState === "running").map((a) => (a.animationName || a.transitionProperty || "an animation") + " on " + (a.effect?.target?.id || a.effect?.target?.tagName || "?"))`, pg.s);
        if (running.length) out.push(`${place}: running: ${running.join(", ")}`);
      }
    } catch (e) { out.push(e.message); }
    report(`motion ${layout} (${how})`, [...pg.problems, ...out], t, "nothing moves in 9 places");
    await pg.close();
  }
}

const STILL = [{ name: "prefers-reduced-motion", value: "reduce" }];
async function partContrast() {
  for (const key of LOOK_KEYS) for (const ground of ["dark", "light"]) for (const hc of [false, true]) {
    // colours are read as they end, not part way through a change: motion is stilled for this part
    const t = Date.now(), first = rec(key, ground, { layout: "rail", highContrast: hc }), pg = await open(first, { media: STILL });
    const out = [], need = hc ? 7 : 4.5, big = hc ? 7 : 3, ring = hc ? 4.5 : 3;
    let n = 0;
    try {
      for (const layout of LAYOUTS) {
        if (layout !== "rail") await repaint(pg.s, { ...first, layout });
        for (const place of layout === "split" ? PLACES : ["home"]) {
          await run(GO(place), pg.s);
          if (layout === "ledger") await run(`document.querySelector("#games a")?.focus()`, pg.s); // the detail pane
          const r = await run(TEXT(need, big), pg.s);
          n += r.n;
          for (const p of r.out) out.push(`${layout} ${place}: ${p}`);
          if (r.skipped.length) out.push(`${layout} ${place}: not measured (a picture behind): ${r.skipped.slice(0, 3).join(", ")}`);
        }
        // the rings: the same rule draws them in every layout, so they are walked where the grounds behind them differ
        for (const place of layout === "split" ? ["home", "settings"] : layout === "tiles" ? ["home"] : []) {
          await run(GO(place), pg.s);
          await tabWalk(pg.s, (st) => {
            if (!st.ring) out.push(`${layout} ${place}: ${st.name} has no focus ring (${st.style} ${st.width}px)`);
            else if (st.seen < ring - 0.005) out.push(`${layout} ${place}: the focus ring on ${st.name} is ${st.seen.toFixed(2)} to 1 (${st.colour}), needs ${ring}`);
            if (st.clipped) out.push(`${layout} ${place}: the focus ring on ${st.name} is cut by ${st.clipped}`);
          });
        }
      }
    } catch (e) { out.push(e.message); }
    const uniq = [...new Set(out)];
    report(`contrast ${key} ${ground}${hc ? " high" : ""}`, [...pg.problems, ...uniq], t, `${n} pieces of text at ${need} to 1, focus rings at ${ring} to 1, 5 layouts`);
    await pg.close();
  }
  // the system's own request for more contrast lifts the bars as the record's switch does
  const t = Date.now(), pg = await open(rec("tent", "dark", { layout: "split" }), { media: [{ name: "prefers-contrast", value: "more" }, ...STILL] });
  const out = [];
  for (const place of PLACES) { await run(GO(place), pg.s); for (const p of (await run(TEXT(7, 7), pg.s)).out) out.push(`${place}: ${p}`); }
  report("contrast system more", [...pg.problems, ...out], t, "the system's high contrast: text at 7 to 1 in 9 places");
  await pg.close();
}

async function partForced() {
  for (const layout of LAYOUTS) {
    const t = Date.now(), pg = await open(rec("tent", "dark", { layout }), { media: [{ name: "forced-colors", value: "active" }, { name: "prefers-color-scheme", value: "dark" }] });
    const out = [];
    let stops = 0;
    try {
      if (!(await run(`matchMedia("(forced-colors: active)").matches`, pg.s))) out.push("forced colours were not emulated");
      for (const place of ["home", "settings", "packs"]) {
        await run(GO(place), pg.s);
        const walked = await tabWalk(pg.s, (st) => { if (!st.ring) out.push(`${place}: ${st.name} has no focus ring (${st.style} ${st.width}px, ${st.fv ? "" : "not "}focus-visible)`); else if (st.seen < 3) out.push(`${place}: the ring on ${st.name} is ${st.seen.toFixed(2)} to 1`); });
        stops += walked.length;
      }
      // the current place: told apart from the others by more than a colour the system takes away
      await run(GO("library"), pg.s);
      const diff = await run(`(() => { const a = [...document.querySelectorAll("#place-list a")].filter((x) => x.getClientRects().length), cur = a.find((x) => x.dataset.to === "library") || a[0], other = a.find((x) => x !== cur && !x.classList.contains("l-later"));
        if (!cur || !other) return "none drawn";
        const k = ["borderTopStyle", "borderTopWidth", "borderTopColor", "borderBottomStyle", "borderBottomWidth", "borderBottomColor", "borderLeftWidth", "borderLeftStyle", "borderLeftColor", "outlineStyle", "fontWeight", "textDecorationLine", "backgroundColor", "color"];
        const p = getComputedStyle(cur), q = getComputedStyle(other); return k.filter((x) => p[x] !== q[x]).map((x) => x + " " + p[x]).join(", "); })()`, pg.s);
      if (!diff || /^(backgroundColor|color)/.test(diff) && !/border|outline|font|text/.test(diff)) out.push(`the current place is not told apart under forced colours (${diff || "no difference"})`);
    } catch (e) { out.push(e.message); }
    report(`forced ${layout}`, [...pg.problems, ...out], t, `${stops} Tab stops with a ring, the current place marked`);
    await pg.close();
  }
}

function report(name, problems, t, done) {
  ran++;
  if (problems.length) failed++;
  console.log(`${problems.length ? "FAIL" : "ok  "}  ${name.padEnd(28)} ${((Date.now() - t) / 1000).toFixed(1).padStart(5)} s  ${problems.length ? problems.slice(0, 12).join(" | ") + (problems.length > 12 ? ` | and ${problems.length - 12} more` : "") : done}`);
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
  ws = new WebSocket(answer.webSocketDebuggerUrl);
  ws.onmessage = ({ data }) => { const d = JSON.parse(data), w = d.id && waiting.get(d.id); if (w) { waiting.delete(d.id); d.error ? w.no(new Error(d.error.message)) : w.ok(d.result); } else for (const f of listeners) f(d); };
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error("could not reach the browser's DevTools socket")); });
  console.log(`${(await send("Browser.getVersion")).product} at ${base}, port ${port}`);
  const PART = { tree: partTree, zoom: partZoom, motion: partMotion, contrast: partContrast, forced: partForced };
  for (const p of PARTS) await PART[p]();
} catch (e) { console.log("STOP  " + e.message); failed++; ran++; }
console.log(`${ran - failed} of ${ran} accessibility runs clean in ${((Date.now() - started) / 1000).toFixed(0)} s.`);
await finish(failed ? 1 : 0);
