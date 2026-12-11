// SPDX-License-Identifier: AGPL-3.0-or-later
// The launcher shell (site/launcher.js) on a fake page built from site/home.html itself: every place reachable by keyboard
// in all five layouts, the same reading order in each, and each layout's keyboard model. The page's own fill (site/home.js
// show) puts in the games and the saves first. tools/launcher-run.mjs does the same walk in a real headless browser.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_LAYOUT, LAYOUTS, LISTS, PLACES, TOAST_MS, along, createShell, gameOf, gridMove, layoutOf, matches, nextRegion, placeOf, say, shows, toast, typing } from "../site/launcher.js";
import { mountDesk, mountPacks, mountSettings, mountSound } from "../site/places.js";
import { EARLY, GAMES, atTable, gameName, monogram, newsWhen, seatWords, show, showGame, where, whatsNew } from "../site/home.js";
import { ABOUT, recordWords } from "../site/gamepage.js";
import { CHANGELOG_URL, NEWS, summaryLines } from "../site/news.js";
import { patchShown } from "../tools/trim-preview.mjs";
import { VERSION } from "../site/config.js";
import { gainOf, soundOn } from "../site/launchsound.js";

const html = readFileSync(new URL("../site/home.html", import.meta.url), "utf8");

// ---- a small fake page: elements, text, attributes, events and focus. Markup is read once, from home.html. ----
const VOID = new Set(["meta", "link", "input", "br", "img", "hr"]), FOCUS = new Set(["a", "button", "input", "select", "textarea"]);
class Text { constructor(t) { this.nodeType = 3; this.data = t; Object.defineProperty(this, "parentElement", { value: null, writable: true, enumerable: false }); } get textContent() { return this.data; } set textContent(t) { this.data = t; } }
class El {
  constructor(doc, tag) {
    Object.assign(this, { tagName: tag.toUpperCase(), tag, attrs: new Map(), nodes: [], value: "", disabled: false });
    for (const [k, v] of [["doc", doc], ["parentElement", null], ["on", {}]]) Object.defineProperty(this, k, { value: v, writable: true, enumerable: false }); // a failed assertion prints only the element's own branch
  }
  get nodeType() { return 1; }
  get id() { return this.attrs.get("id") || ""; } set id(v) { this.attrs.set("id", v); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  removeAttribute(k) { this.attrs.delete(k); }
  hasAttribute(k) { return this.attrs.has(k); }
  get hidden() { return this.attrs.has("hidden"); } set hidden(v) { if (v) this.attrs.set("hidden", ""); else this.attrs.delete("hidden"); }
  get href() { return this.getAttribute("href") || ""; } set href(v) { this.setAttribute("href", v); }
  get className() { return this.attrs.get("class") || ""; } set className(v) { this.attrs.set("class", v); }
  get classList() { const list = () => this.className.split(/\s+/).filter(Boolean); return { contains: (c) => list().includes(c), add: (c) => { if (!list().includes(c)) this.className = [...list(), c].join(" "); }, remove: (c) => { this.className = list().filter((x) => x !== c).join(" "); } }; }
  get dataset() { const kebab = (k) => "data-" + k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()); return new Proxy({}, { get: (_, k) => this.getAttribute(kebab(k)) ?? undefined, set: (_, k, v) => { this.setAttribute(kebab(k), v); return true; }, deleteProperty: (_, k) => { this.removeAttribute(kebab(k)); return true; }, has: (_, k) => this.hasAttribute(kebab(k)) }); }
  get tabIndex() { return this.attrs.has("tabindex") ? Number(this.attrs.get("tabindex")) : FOCUS.has(this.tag) && (this.tag !== "a" || this.attrs.has("href")) ? 0 : -1; } set tabIndex(v) { this.attrs.set("tabindex", String(v)); }
  get children() { return this.nodes.filter((n) => n instanceof El); }
  get textContent() { return this.nodes.map((n) => n.textContent).join(""); } set textContent(t) { this.replaceChildren(new Text(String(t))); }
  adopt(n) { if (typeof n === "string") n = new Text(n); if (n.parentElement) n.parentElement.nodes = n.parentElement.nodes.filter((x) => x !== n); n.parentElement = this; return n; }
  append(...ns) { for (const n of ns) { const x = this.adopt(n); this.nodes.push(x); } }
  prepend(...ns) { const xs = ns.map((n) => this.adopt(n)); this.nodes.unshift(...xs); }
  replaceChildren(...ns) { for (const n of this.nodes) n.parentElement = null; this.nodes = []; this.append(...ns); }
  *all() { for (const n of this.children) { yield n; yield* n.all(); } }
  matches(sel) { return sel.split(",").some((s) => one(this, s.trim())); }
  querySelectorAll(sel) { return [...this.all()].filter((e) => e.matches(sel)); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  closest(sel) { for (let e = this; e instanceof El; e = e.parentElement) if (e.matches(sel)) return e; return null; }
  contains(x) { for (let e = x; e; e = e.parentElement) if (e === this) return true; return false; }
  addEventListener(type, fn) { (this.on[type] ||= []).push(fn); }
  focus() { this.doc.activeElement = this; fire(this, "focusin"); }
  click() { fire(this, "click"); }
  scrollIntoView() {}
  [Symbol.for("nodejs.util.inspect.custom")]() { return `<${this.tag}${this.id ? "#" + this.id : ""}> ${this.textContent.trim().slice(0, 40)}`; }
}
function one(e, s) {
  const m = /^([a-z0-9]*)((?:#[\w-]+|\.[\w-]+|\[[\w-]+(?:="?[^\]"]*"?)?\])*)$/.exec(s);
  if (!m) throw new Error(`the fake page reads no selector like ${s}`);
  if (m[1] && e.tag !== m[1]) return false;
  for (const [, kind, name, val] of m[2].matchAll(/([#.[])([\w-]+)(?:="?([^\]"]*)"?)?\]?/g)) {
    if (kind === "#" && e.id !== name) return false;
    if (kind === "." && !e.classList.contains(name)) return false;
    if (kind === "[" && (!e.hasAttribute(name) || (val !== undefined && e.getAttribute(name) !== val))) return false;
  }
  return true;
}
function fire(target, type, more = {}) {
  const ev = { type, target, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...more };
  for (let e = target; e; e = e.parentElement) for (const fn of e.on[type] || []) fn(ev);
  for (const fn of target.doc.on[type] || []) fn(ev);
  return ev;
}
function page() {
  const doc = { on: {}, title: "", activeElement: null, addEventListener(type, fn) { (this.on[type] ||= []).push(fn); } };
  doc.createElement = (t) => new El(doc, t);
  doc.createTextNode = (t) => new Text(t);
  const root = new El(doc, "#root");
  let at = root;
  for (const [, comment, close, open, attrs, text] of html.matchAll(/(<!--[\s\S]*?-->|<!doctype[^>]*>)|<\/([a-z0-9]+)>|<([a-z0-9]+)((?:\s+[^\s=>]+(?:="[^"]*")?)*)\s*>|([^<]+)/gi)) {
    if (comment) continue;
    if (close) { at = at.parentElement; continue; }
    if (text !== undefined) { if (text.trim()) at.append(new Text(text)); continue; }
    const e = new El(doc, open.toLowerCase());
    for (const [, k, v] of attrs.matchAll(/([^\s=]+)(?:="([^"]*)")?/g)) e.setAttribute(k, v ?? "");
    at.append(e);
    if (!VOID.has(e.tag)) at = e;
  }
  doc.documentElement = root.children[0];
  doc.body = doc.documentElement.querySelector("body");
  doc.getElementById = (id) => doc.documentElement.querySelector(`#${id}`);
  return doc;
}

/** Shown: no ancestor hidden, and not a part the stylesheet draws only in a small window (More, the tiles' second lines). */
const shownIn = (e) => { for (let x = e; x instanceof El; x = x.parentElement) if (x.hidden || x.classList.contains("l-more") || (x.classList.contains("l-sub") && x.doc.documentElement.dataset.layout !== "tiles")) return false; return true; };
const tabbable = (doc) => [...doc.body.all()].filter((e) => e.tabIndex >= 0 && !e.disabled && shownIn(e) && (FOCUS.has(e.tag) || e.hasAttribute("tabindex")));
/** A key, as a browser would take it: the page hears it first; then Tab moves on and Enter follows a link or presses a button. */
function press(doc, key, more = {}) {
  const t = doc.activeElement || doc.body, ev = fire(t, "keydown", { key, ...more });
  if (ev.defaultPrevented) return;
  if (key === "Tab") { const all = tabbable(doc), i = all.indexOf(t); all[more.shiftKey ? (i <= 0 ? all.length - 1 : i - 1) : (i + 1) % all.length].focus(); }
  if (key === "Enter" && (t.tag === "a" || t.tag === "button")) t.click();
}
/** Boxes for the tiles' grids: four columns, the place list's Continue two wide. */
function box(e) {
  const li = e.closest("li"), ul = li.parentElement, items = ul.children.filter((x) => !x.hasAttribute("data-head") && !x.hidden);
  let col = 0, row = 0;
  for (const x of items) {
    const w = ul.id === "place-list" && x === ul.children[1] ? 2 : 1;
    if (col + w > 4) { col = 0; row++; }
    if (x === li) return { x: col * 100, y: row * 100, w: w * 100 - 10, h: 90 };
    col += w;
  }
  return null;
}

const STORY = { key: "game", game: "Capo, the story game", line: "Poland, turn 12.", page: "../play/game.html" };
const BANNERS = { key: "banners", game: "Concerto of Conquest", line: "42 moves in.", page: "../play/banners.html#continue" };
/** home.html in the app, filled by home.js, with the shell over it. */
const PLAYS = [{ game: "banners", ruleSet: "classic", seats: 4, result: "won", moves: 200, minutes: 30, version: "1.0.0", date: "2026-12-02", id: "a" }, { game: "banners", ruleSet: "ours", seats: 3, result: "lost", moves: 90, minutes: 21, version: "1.0.0", date: "2026-12-03", id: "b" }, { game: "banners", ruleSet: "lesson", seats: 2, result: "won", moves: 9, minutes: 3, version: "1.0.0", date: "2026-12-03", id: "c", lesson: true }];
function launcher(layout) {
  const doc = page(), kept = new Map(), moves = [];
  const d = { app: true, version: "1.0.0", can: ["info", "saves.list"], update: null, going: [STORY, BANNERS], saves: [where({ id: "table/fable-12.json", name: "fable-12", when: 5 })], plays: PLAYS };
  show(doc, d);
  const s = createShell(doc, { box, gameName, store: { setItem: (k, v) => kept.set(k, v) }, hist: { replaceState: (_a, _b, u) => moves.push(u) }, onPlace: (p, g) => { if (p === "game") showGame(doc, d, g); } });
  s.setLayout(layout);
  s.go("home", { focus: null });
  return { doc, s, kept, moves, $: (id) => doc.getElementById(id) };
}
/** An element's words, without the tiles' second lines (Trunk of Tiles adds them to its tiles). */
const said = (e) => e.nodes.map((n) => (n instanceof El ? (n.classList.contains("l-sub") ? "" : said(n)) : n.textContent)).join("");
/** What a reader meets, in order: headings, links, buttons and fields that show. The ledger's own filter, header rows and
 *  detail pane, the small window's More, and the rail of games and At the table (Hall and Rooms, Gallery Wall) are the
 *  layout's tools, not the content, and are left out. */
const reading = (doc) => [...doc.body.all()].filter((e) => shownIn(e) && /^(h[1-3]|a|button|input)$/.test(e.tag) && !e.closest("#find") && !e.closest("#detail") && !e.closest("[data-head]") && !e.closest("#rail") && !e.closest("#table")).map((e) => `${e.tag}: ${said(e).trim()}`);
// the pane (#detail-body) says a chosen row again; it moves nothing
const order = (doc) => [...doc.body.all()].filter((e) => !e.closest("[data-head]") && !e.closest("#detail-body")).map((e) => e.id || (e.tag === "h3" ? `h3 ${e.textContent}` : e.tag));
const focused = (doc) => doc.activeElement;

test("the plain parts: places, layouts, and the moves of each keyboard model", () => {
  assert.deepEqual(PLACES.map(([k]) => k), ["home", "continue", "library", "shelf", "ai", "packs", "settings", "testers", "coda"], "the fixed order (ruling 164)");
  assert.deepEqual(LAYOUTS.map(([k]) => k), ["rail", "tabs", "tiles", "split", "ledger", "hall", "grid"]);
  assert.equal(DEFAULT_LAYOUT, "split", "War Tent with Split Desk (ruling 164.3)");
  assert.equal(layoutOf("ledger"), "ledger");
  assert.equal(layoutOf("map"), "split", "a layout not shipped yet falls back to the default");
  assert.equal(placeOf("#packs"), "packs");
  assert.equal(placeOf("#bring"), null);
  assert.ok(shows("home", "continue") && shows("home", "library") && !shows("home", "shelf") && shows("shelf", "shelf") && !shows("library", "continue"));
  assert.equal(along(8, 0, "ArrowUp"), 7, "the rail wraps");
  assert.equal(along(8, 7, "ArrowDown"), 0);
  assert.equal(along(8, 3, "End"), 7);
  assert.equal(along(8, 3, "ArrowLeft"), -1, "not the rail's key");
  assert.equal(along(8, 0, "ArrowLeft", ["ArrowLeft"], ["ArrowRight"]), 7);
  const boxes = [[0, 0, 2], [2, 0, 1], [3, 0, 1], [0, 1, 1], [1, 1, 1], [2, 1, 1]].map(([c, r, w]) => ({ x: c * 100, y: r * 100, w: w * 100 - 10, h: 90 }));
  assert.equal(gridMove(boxes, 0, "ArrowRight"), 1);
  assert.equal(gridMove(boxes, 0, "ArrowDown"), 3, "down from the wide tile: the nearest below its middle... the first under it");
  assert.equal(gridMove(boxes, 2, "ArrowDown"), 5, "down to the nearest in the next row");
  assert.equal(gridMove(boxes, 4, "ArrowUp"), 0);
  assert.equal(gridMove(boxes, 4, "Home"), 3);
  assert.equal(gridMove(boxes, 3, "End"), 5);
  assert.equal(gridMove(boxes, 5, "ArrowDown"), 5, "the edge holds");
  assert.equal(gridMove(boxes, 0, "Enter"), -1);
  assert.ok(matches("Rhapsody of Realms Real time", "inch REAL") && !matches("Floral Harmony", "ink") && matches("x", ""));
  assert.ok(typing({ key: "g" }) && !typing({ key: "ArrowDown" }) && !typing({ key: "a", ctrlKey: true }) && !typing({ key: " " }));
  assert.equal(nextRegion(3, -1), 0);
  assert.equal(nextRegion(3, 2), 0);
  assert.equal(nextRegion(3, 0, true), 2);
});

test("the reading order and the elements' order are the same in all five layouts", () => {
  const base = launcher("split"), want = reading(base.doc), shape = order(base.doc);
  assert.equal(want[0], "a: Skip to the page");
  const at = (t) => want.findIndex((x) => x.startsWith(t));
  assert.ok(at("a: Home") < at("h1: Home") && at("h1: Home") < at("h2: Continue") && at("h2: Continue") < at("h2: Library"), want.slice(0, 14).join(" | "));
  for (const [l] of LAYOUTS) {
    const { doc } = launcher(l);
    assert.deepEqual(reading(doc), want, l);
    assert.deepEqual(order(doc), shape, `${l}: no element is moved`);
  }
  // after a sort in the ledger, leaving it puts the rows back as listed
  const L = launcher("ledger");
  L.$("games").querySelector(".l-sort").click();
  assert.notDeepEqual(order(L.doc), shape, "sorted by name");
  L.s.setLayout("rail");
  assert.deepEqual(order(L.doc), shape, "as listed again");
});

/** Reaches a place from the keyboard alone, in a layout: Tab to the places, the layout's keys, then Enter. */
function reach(doc, s, place) {
  const target = doc.getElementById(`to-${place}`);
  doc.getElementById("main").focus();
  for (let n = 0; n < 80 && !doc.getElementById("place-list").contains(focused(doc)); n++) press(doc, "Tab", { shiftKey: true });
  const key = { rail: "ArrowDown", tabs: "ArrowRight", tiles: "ArrowRight", split: "Tab", ledger: "Tab", hall: "ArrowDown", grid: "ArrowDown" }[s.layout];
  if (s.layout === "tiles") { press(doc, "ArrowUp"); press(doc, "ArrowUp"); }
  if (["rail", "tabs", "tiles", "hall", "grid"].includes(s.layout)) press(doc, "Home");
  for (let n = 0; n < 120 && focused(doc) !== target; n++) press(doc, key);
  assert.equal(focused(doc), target, `${s.layout}: the keyboard reaches ${place}`);
  if (s.layout !== "tabs") press(doc, "Enter");
}

test("every place is reached and opened from the keyboard, in every layout", () => {
  for (const [l] of LAYOUTS) {
    const { doc, s, $, moves } = launcher(l);
    for (const [p, name] of [...PLACES.slice(1), PLACES[0]]) {
      reach(doc, s, p);
      assert.equal(s.place, p, `${l}: ${p}`);
      assert.equal($("room-h").textContent, name);
      assert.equal(doc.title, `${name} · Overture of Empires`);
      for (const sec of $("app").querySelectorAll("[data-place]")) assert.equal(sec.hidden, !shows(p, sec.dataset.place), `${l}: ${p} shows ${sec.dataset.place}?`);
      assert.equal(focused(doc), l === "tabs" ? $(`to-${p}`) : $("room-h"), `${l}: the keyboard lands ${l === "tabs" ? "on the tab" : "in the room"}`);
    }
    assert.equal(moves.at(-1), "#home", "the address keeps the place");
  }
});

test("each game is started from the keyboard in every layout: its card opens its page, whose way in is followed", () => {
  for (const [l] of LAYOUTS) {
    const { doc, s, $ } = launcher(l);
    s.go("library", { focus: "room" });
    const want = [...GAMES, ...EARLY].map((g) => `../play/${g.key}.html`), seen = new Set(), opened = new Set();
    for (let n = 0; n < 200 && seen.size < want.length; n++) {
      const a = focused(doc), g = a?.tag === "a" && !a.closest("#rail") && gameOf(a.getAttribute("href"));
      if (g && !opened.has(g) && l === "grid") {
        // Gallery Wall: the cover is chosen as the keyboard lands on it, and Enter plays: the pane's Play is followed
        opened.add(g);
        assert.equal($("detail").dataset.game, g, `grid: ${g} is chosen`);
        let went = null;
        const hear = (e) => { went = e.target.getAttribute("href"); };
        doc.addEventListener("click", hear);
        press(doc, "Enter");
        doc.on.click = doc.on.click.filter((f) => f !== hear);
        assert.equal(s.place, "library", "grid: Enter plays, it does not open the page");
        assert.match(went || "", new RegExp(`^\.\./play/${g}\.html`), `grid: Enter plays ${g}`);
        if (went === `../play/${g}.html`) seen.add(went);
        else { $("detail-body").querySelectorAll("a").find((x) => /Game page/.test(x.textContent)).click(); assert.equal(s.game, g); for (let k = 0; k < 60; k++) { press(doc, "Tab"); const b = focused(doc); if (b?.getAttribute("href") === `../play/${g}.html`) { seen.add(b.getAttribute("href")); break; } } press(doc, "Escape"); assert.equal(focused(doc), a); }
      } else if (g && !opened.has(g)) {
        opened.add(g);
        press(doc, "Enter");
        assert.equal(s.place, "game", `${l}: ${g}'s card opens its page`);
        assert.equal($("room-h").textContent, gameName(g));
        for (let k = 0; k < 60; k++) { press(doc, "Tab"); const b = focused(doc); if (b?.getAttribute("href") === `../play/${g}.html`) { seen.add(b.getAttribute("href")); break; } }
        press(doc, "Escape");
        assert.equal(s.place, "library");
        assert.equal(focused(doc), a, `${l}: Escape goes back to ${g}'s card`);
      }
      const row = a?.tag === "a" && a.closest("#games, #early");
      if (["tiles", "ledger", "grid"].includes(l) && row && a.closest("ul").querySelectorAll("li").filter((li) => !li.hidden && !li.hasAttribute("data-head")).at(-1).contains(a)) { press(doc, "Tab"); continue; }
      press(doc, (l === "tiles" || l === "grid") && row ? "ArrowRight" : l === "ledger" && row ? "ArrowDown" : "Tab");
    }
    assert.deepEqual([...seen].sort(), [...want].sort(), `${l}: all nine games`);
    assert.equal($("games").querySelectorAll("a").filter((a) => a.tabIndex >= 0).length, ["tiles", "ledger", "grid"].includes(l) ? 1 : GAMES.length, `${l}: one tab stop for the group, or one a game`);
  }
});

test("Side Rail: one tab stop, Up and Down along the rail, Right or Enter into the room", () => {
  const { doc, s, $ } = launcher("rail");
  const stops = tabbable(doc).filter((e) => $("place-list").contains(e));
  assert.deepEqual(stops, [$("to-home")], "one stop, on the place shown");
  $("to-home").focus();
  press(doc, "ArrowDown"); press(doc, "ArrowDown");
  assert.equal(focused(doc), $("to-library"));
  assert.equal(s.place, "home", "moving along the rail opens nothing");
  press(doc, "ArrowUp"); press(doc, "ArrowUp"); press(doc, "ArrowUp");
  assert.equal(focused(doc), $("to-coda"), "wraps");
  press(doc, "ArrowRight");
  assert.equal(s.place, "coda");
  assert.equal(focused(doc), $("room-h"));
  assert.equal($("to-coda").getAttribute("aria-current"), "page");
  assert.equal($("place-list").getAttribute("role"), null, "a plain list in a navigation landmark");
  assert.equal($("more").textContent, "More");
});

test("Banner Row: a real tab list with one tab stop; Left, Right, Home and End change the place", () => {
  const { doc, s, $ } = launcher("tabs");
  assert.equal($("place-list").getAttribute("role"), "tablist");
  const tabs = $("place-list").querySelectorAll("a");
  assert.ok(tabs.every((a) => a.getAttribute("role") === "tab" && a.getAttribute("aria-controls") === "app"));
  assert.ok($("place-list").children.every((li) => li.getAttribute("role") === "presentation"));
  assert.equal($("app").getAttribute("role"), "tabpanel");
  assert.equal($("app").getAttribute("aria-labelledby"), "to-home", "the panel is named by its tab");
  assert.deepEqual(tabbable(doc).filter((e) => $("place-list").contains(e)), [$("to-home")]);
  $("to-home").focus();
  press(doc, "ArrowRight");
  assert.equal(s.place, "continue");
  assert.equal(focused(doc), $("to-continue"));
  assert.equal($("to-continue").getAttribute("aria-selected"), "true");
  assert.equal($("to-home").getAttribute("aria-selected"), "false");
  assert.equal($("app").getAttribute("aria-labelledby"), "to-continue");
  press(doc, "End");
  assert.equal(s.place, "coda");
  press(doc, "ArrowRight");
  assert.equal(s.place, "home", "wraps");
  press(doc, "ArrowLeft");
  assert.equal(s.place, "coda");
  assert.equal($("more").textContent, "Places", "the one menu button of a small window");
  $("more").click();
  assert.equal($("more").getAttribute("aria-expanded"), "true");
  assert.equal(focused(doc), $("to-coda"), "the menu opens on the place shown");
  press(doc, "Escape");
  assert.equal($("more").getAttribute("aria-expanded"), "false");
  assert.equal(focused(doc), $("more"));
  s.setLayout("split");
  assert.ok(tabs.every((a) => a.getAttribute("role") === null && a.getAttribute("aria-selected") === null), "no tab roles in another layout");
  assert.equal($("app").getAttribute("role"), null);
});

test("Trunk of Tiles: each group one grid, the arrows move four ways, Home and End along a row", () => {
  const { doc, $ } = launcher("tiles");
  assert.deepEqual(tabbable(doc).filter((e) => $("place-list").contains(e)), [$("to-home")]);
  $("to-home").focus();
  press(doc, "ArrowRight");
  assert.equal(focused(doc), $("to-continue"), "Continue, the wide tile");
  press(doc, "ArrowRight");
  assert.equal(focused(doc), $("to-library"));
  press(doc, "ArrowDown");
  assert.equal(focused(doc), $("to-settings"), "straight down");
  press(doc, "Home");
  assert.equal(focused(doc), $("to-shelf"), "the start of the row");
  press(doc, "ArrowUp");
  assert.equal(focused(doc), $("to-home"));
  assert.equal($("to-home").tabIndex, 0, "the stop follows the keyboard");
  const games = $("games").querySelectorAll("a");
  assert.deepEqual(games.map((a) => a.tabIndex), [0, -1, -1, -1, -1], "the games: one stop");
  games[0].focus();
  press(doc, "ArrowDown");
  assert.equal(focused(doc), games[4], "under the first game, the fifth");
  press(doc, "End");
  assert.equal(focused(doc), games[4]);
  assert.equal($("to-continue").textContent, "ContinueCapo, the story game", "the Continue tile names the game to go back to");
});

test("Split Desk: Continue first on arrival, and F6 between the places, Continue and the library", () => {
  const { doc, s, $ } = launcher("split");
  s.arrive();
  const first = $("going").querySelector("a");
  assert.equal(focused(doc), first, "Enter on arrival resumes the last game");
  assert.equal(first.getAttribute("href"), "../play/game.html");
  press(doc, "F6");
  assert.ok($("play").contains(focused(doc)), "the library");
  press(doc, "F6");
  assert.equal(focused(doc), $("to-home"), "the places");
  press(doc, "F6");
  assert.ok($("p-home").contains(focused(doc)) || $("go").contains(focused(doc)), "the room's first region");
  press(doc, "F6", { shiftKey: true });
  assert.equal(focused(doc), $("to-home"), "Shift+F6 goes back");
  assert.equal(tabbable(doc).filter((e) => $("place-list").contains(e)).length, PLACES.length, "each place its own stop");
  s.setLayout("rail");
  first.focus();
  press(doc, "F6");
  assert.equal(focused(doc), first, "F6 is Split Desk's alone");
});

test("Quartermaster's Ledger: real tables, Up and Down by row, typing filters, a sort and a detail pane", () => {
  const { doc, s, $ } = launcher("ledger");
  assert.equal($("find").hidden, false);
  for (const [id, cols] of Object.entries(LISTS)) {
    const ul = $(id), [head, ...rows] = ul.children;
    assert.equal(ul.getAttribute("role"), "table", id);
    assert.ok(ul.getAttribute("aria-label"), `${id} is named`);
    assert.equal(head.getAttribute("role"), "row");
    assert.deepEqual(head.children.map((c) => [c.getAttribute("role"), c.textContent]), cols.map((c) => ["columnheader", c]));
    for (const r of rows) {
      assert.equal(r.getAttribute("role"), "row");
      const cells = r.querySelectorAll("[data-cell]");
      assert.equal(cells.length, cols.length, `${id}: a cell for each column`);
      assert.equal(cells[0].getAttribute("role"), "rowheader");
      assert.ok(cells.slice(1).every((c) => c.getAttribute("role") === "cell"));
      assert.ok(r.querySelectorAll("[data-wrap]").every((w) => w.getAttribute("role") === "none"));
    }
  }
  const games = $("games").querySelectorAll("a");
  games[0].focus();
  assert.equal($("detail").hidden, false, "the detail pane shows the row in hand");
  assert.equal($("detail-body").querySelector("h3").textContent, "Concerto of Conquest");
  assert.match($("detail-body").textContent, /In progress: 42 moves in\./);
  press(doc, "ArrowDown");
  assert.equal(focused(doc), games[1]);
  assert.equal($("detail-body").querySelector("h3").textContent, "Shanty of the Shores");
  press(doc, "ArrowUp"); press(doc, "ArrowUp");
  assert.equal(focused(doc), games[0], "the first row holds");
  press(doc, "i");
  assert.equal(focused(doc), $("filter"), "typing goes to the filter");
  assert.equal($("filter").value, "i");
  $("filter").value = "inch";
  fire($("filter"), "input");
  const left = Object.keys(LISTS).flatMap((id) => $(id).children.filter((li) => !li.hidden && !li.hasAttribute("data-head")));
  assert.deepEqual(left.map((li) => li.querySelector("[data-cell=name]").textContent), ["Rhapsody of Realms"]);
  assert.match($("found").textContent, /^1 of \d+ shown\.$/);
  press(doc, "ArrowDown");
  assert.equal(focused(doc).getAttribute("href"), "#game=inch", "Down from the filter to the first row left");
  press(doc, "Enter");
  assert.equal(s.place, "game", "Enter opens the game's page");
  const sortBy = $("games").querySelector(".l-sort"), th = sortBy.parentElement;
  $("filter").value = ""; fire($("filter"), "input");
  sortBy.click();
  assert.equal(th.getAttribute("aria-sort"), "ascending");
  assert.deepEqual($("games").querySelectorAll("[data-cell=name]").map((c) => c.textContent), ["Rhapsody of Realms", "Concerto of Conquest", "Capo, the story game", "Pastorale of Plenty", "Shanty of the Shores"]);
  sortBy.click();
  assert.equal(th.getAttribute("aria-sort"), "descending");
  sortBy.click();
  assert.equal(th.getAttribute("aria-sort"), null, "then as listed");
  assert.deepEqual($("games").querySelectorAll("[data-cell=name]").map((c) => c.textContent), GAMES.map((g) => g.name));
  $("filter").value = "garden"; fire($("filter"), "input");
  s.setLayout("tiles");
  assert.equal($("filter").value, "", "another layout clears the filter");
  assert.ok(Object.keys(LISTS).every((id) => $(id).children.every((li) => li.hasAttribute("data-head") ? li.hidden : !li.hidden)), "every row shows again, the header rows go");
  assert.ok(["games", "early", "going", "saves"].every((id) => $(id).getAttribute("role") === null && $(id).querySelectorAll("[data-cell]").every((c) => c.getAttribute("role") === null)), "no table roles in another layout");
  assert.equal($("detail").hidden, true);
  assert.equal($("find").hidden, true);
});

test("the layout is kept, and a refill keeps the layout's roles", () => {
  const { doc, s, kept, $ } = launcher("ledger");
  assert.equal(kept.get("capo-launcher-layout"), "ledger");
  assert.equal(doc.documentElement.dataset.layout, "ledger");
  assert.equal(s.setLayout("nothing"), "split");
  s.setLayout("ledger");
  show(doc, { app: true, version: "1.0.0", can: ["info"], update: null, going: [STORY], saves: [] });
  s.dress();
  assert.ok($("games").children.filter((li) => !li.hasAttribute("data-head")).every((li) => li.getAttribute("role") === "row"), "new rows are rows too");
  assert.equal($("games").children.filter((li) => li.hasAttribute("data-head")).length, 1, "one header row");
});

test("Settings: site/settings.js's view when it is there, told to change the layout; the layout alone when not", async () => {
  const { doc, s, $ } = launcher("split");
  let got = null;
  const told = [];
  doc.defaultView = { CustomEvent: class { constructor(type, o) { Object.assign(this, { type, detail: o.detail }); } }, dispatchEvent: (e) => told.push(e) };
  assert.equal(await mountSettings(doc, $("look"), { layout: () => s.layout, setLayout: s.setLayout, load: async () => ({ settingsView: (host, o) => { got = { host, o }; } }) }), "looks");
  assert.equal(got.host, $("look"));
  got.o.onChange({ base: "tent", layout: "rail" });
  assert.equal(s.layout, "rail");
  assert.deepEqual(told.map((e) => [e.type, e.detail.base]), [["overture-look", "tent"]], "the page's look is told, so the launcher repaints at once");
  delete doc.defaultView;
  assert.equal(await mountSettings(doc, $("look"), { layout: () => s.layout, setLayout: s.setLayout, load: async () => null }), "layout");
  const radios = $("look").querySelectorAll("input");
  assert.deepEqual(radios.map((r) => r.value), LAYOUTS.map(([k]) => k));
  assert.equal(radios.find((r) => r.checked).value, "rail");
  const tabs = radios.find((r) => r.value === "tabs");
  tabs.checked = true; fire(tabs, "change");
  assert.equal(s.layout, "tabs");
  assert.match($("look").textContent, /Banner Row\. The places and their order stay the same\./);
});

test("Packs and updates: About's update and Install update, the tier for every game, and the packs", async () => {
  const { doc, $ } = launcher("split");
  let applied = 0;
  const b = { update: { status: async () => ({ available: true, version: "2.0.0", why: "Version 2.0.0 is ready to install." }), apply: async () => { applied++; return { why: "Installed. It is used from the next start." }; } }, packs: { status: async () => ({ off: false, packs: [{ id: "figures", version: "1.2.0", files: 3, why: "" }, { id: "broken", version: null, files: 0, why: "Pack broken is not used: a chunk did not match." }] }) } };
  await mountPacks(doc, b, ["info", "update.status", "update.apply", "packs.status"], "1.0.0");
  assert.match($("version").textContent, /version 1\.0\.0/);
  assert.match($("upd").textContent, /Version 2\.0\.0 is ready to install\./);
  const go = $("upd").querySelector("button");
  assert.equal(go.textContent, "Install update");
  go.click();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(applied, 1);
  assert.equal(focused(doc).textContent, "Installed. It is used from the next start.", "the keyboard lands on what happened");
  assert.deepEqual($("tier").querySelectorAll("input").map((i) => i.value), ["", "flat", "standard", "high"], "the app offers High");
  assert.deepEqual($("pack-list").querySelectorAll("li").map((li) => li.querySelector("p").textContent), ["Installed: version 1.2.0, size not known.", "Not installed."], "test/packsplace.test.mjs has the rest");
  assert.equal($("pack-list").querySelector(".l-pack-why").textContent, "broken is on this computer but is not used: it did not pass its check.");
  await mountPacks(doc, {}, ["info"], "1.0.0");
  assert.match($("upd").textContent, /No update to tell of/);
  assert.equal($("upd").querySelector("button"), null, "nothing named in can: no call and no button");
  assert.match($("pack-list").textContent, /no asset packs/);
});

test("AI desk: Capo's own panel, or a way to it when it cannot open", async () => {
  const { doc, $ } = launcher("split");
  const panel = doc.createElement("section");
  await mountDesk(doc, $("desk"), async () => ({ aiPanel: (r, say) => { say("Kept."); panel.route = r; return panel; }, loadRoute: () => ({ preset: "openrouter" }) }));
  assert.equal($("desk").children[0], panel);
  assert.equal(panel.route.preset, "openrouter");
  assert.equal($("desk").textContent, "Kept.");
  await mountDesk(doc, $("desk"), async () => { throw new Error("gone"); });
  assert.equal($("desk").querySelector("a").getAttribute("href"), "../play/game.html", "said plainly, with the way to Capo");
});

test("the website's Home is untouched: no layout, the places hidden", () => {
  const doc = page();
  show(doc, { app: false });
  assert.equal(doc.getElementById("places").hidden, true);
  assert.equal(doc.getElementById("app").hidden, true);
  assert.equal(doc.documentElement.dataset.layout, undefined);
  const css = readFileSync(new URL("../site/launcher.css", import.meta.url), "utf8");
  for (const rule of css.replace(/\/\*[\s\S]*?\*\//g, "").split("}").map((r) => r.trim()).filter((r) => r.includes("{") && !r.startsWith("@"))) {
    const sel = rule.split("{")[0].replace(/^@media[^{]*\{/, "").trim();
    if (!sel || /^\./.test(sel) || sel.startsWith("#shelf-games")) continue; // the launcher's own classes, which the website never has
    assert.match(sel, /data-layout/, `waits for the app: ${sel}`);
  }
  const colours = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/var\(--[\w-]+, #[0-9a-f]{6}\)/gi, "");
  assert.doesNotMatch(colours, /#[0-9a-f]{3,8}\b|rgba?\(/i, "colours come only from the look's tokens");
});

test("a game's page: under the Library, its pictures, pitch, rules at a glance, your record and its ways in", () => {
  for (const [l] of LAYOUTS) {
    const { doc, s, $, moves } = launcher(l);
    s.go("library", { focus: null });
    $("games").querySelector("a").click();
    if (l === "grid") { assert.equal(s.place, "library", "grid: a click chooses the cover"); $("detail-body").querySelectorAll("a")[1].click(); }
    assert.equal(s.place, "game");
    assert.equal(s.game, "banners");
    assert.equal(moves.at(-1), "#game=banners", "the address names the game");
    assert.equal($("room-h").textContent, "Concerto of Conquest");
    assert.equal(doc.title, "Concerto of Conquest · Overture of Empires");
    assert.equal(focused(doc), $("room-h"));
    const mark = l === "tabs" ? "aria-selected" : "aria-current";
    assert.equal($("to-library").getAttribute(mark), l === "tabs" ? "true" : "page", `${l}: the Library stays marked`);
    for (const sec of $("app").querySelectorAll("[data-place]")) assert.equal(sec.hidden, sec.dataset.place !== "game", `${l}: only the page shows`);
    const pg = $("game-page"), hrefs = [pg.querySelector("a"), ...pg.querySelector(".gp-acts").querySelectorAll("a")].map((a) => a.getAttribute("href"));
    assert.deepEqual(hrefs, ["#library", "../play/banners.html#continue", "../play/banners.html", "../play/banners.html#lesson"], "Back, Continue, New game, Lesson");
    assert.ok(pg.querySelectorAll("img").length >= 1, "its pictures");
    assert.match(pg.textContent, /Traditional, Capo, our own, Custom/);
    assert.match(pg.textContent, /Forts, Leaders, Capitals, Secret goals, Seasons/);
    assert.match(pg.textContent, /Finished twice: won 1, lost 1\. Last: lost, Capo, 21 minutes, on 3 December 2026\./, "the lesson is not counted");
    assert.equal(pg.querySelectorAll("li").length, 3, "how it plays, in three lines");
    pg.querySelector("a").click();
    assert.equal(s.place, "library", "Back to the library");
    assert.equal(focused(doc), $("games").querySelector("a"), "on the game's card");
  }
  // an early game is marked early and shows its own screenshots, each with its words; a game with a save offers it; Capo has no lesson
  const { doc, s, $ } = launcher("split");
  s.go("game", { game: "garden" });
  assert.match($("game-page").textContent, /Early.*This game is early/);
  const pics = $("game-page").querySelectorAll("img");
  assert.equal(pics.length, 2, "the early game's two screenshots");
  for (const img of pics) assert.ok(/^shots\/garden-[a-z]+\.webp$/.test(img.getAttribute("src")) && img.getAttribute("alt").length > 20, img.getAttribute("src"));
  assert.ok(!$("game-page").querySelector(".gp-plate"), "no plate where there are pictures");
  s.go("game", { game: "banners" });
  assert.ok($("game-page").querySelector(".gp-many"), "a main game shows its four screenshots, not two closer views of one");
  assert.ok(!$("game-page").querySelector(".gp-near1"));
  s.go("game", { game: "fable" });
  assert.equal($("game-page").querySelector(".gp-acts").querySelector("a").getAttribute("href"), "../play/fable.html#open=table/fable-12.json", "the newest save, continued");
  assert.match($("game-page").textContent, /12 moves in\. Saved /);
  assert.match($("game-page").textContent, /No finished game yet\./);
  s.go("game", { game: "game" });
  const capo = $("game-page").querySelectorAll("a").map((a) => a.getAttribute("href"));
  assert.ok(capo.includes("../play/game.html") && !capo.some((h) => /#lesson/.test(h)), "Continue, and no lesson");
  assert.equal(s.go("game", { game: "nothing" }), "home", "a game there is not: Home");
  assert.equal(gameOf("#game=tile"), "tile");
  assert.equal(gameOf("#games"), null);
  // every game has its words, three lines of how it plays, and no other game's name
  for (const g of [...GAMES, ...EARLY]) {
    const a = ABOUT[g.key];
    assert.ok(a && a.pitch && a.how.length === 3 && a.rules.length, g.key);
    assert.doesNotMatch(JSON.stringify(a), /Risk|Catan|Carcassonne|Diplomacy|Slay|Twixt|Tak\b|Hive|Steam|Paradox/, `${g.key} names no other game`);
  }
  assert.deepEqual(recordWords([], "inch"), ["No finished game yet.", "Play one to its end, won or lost, and it counts here."]);
  assert.equal(seatWords(["you", "normal", "hard"]), "Against 2 bots");
  assert.equal(seatWords(["you", "you"]), "2 players at this screen");
  assert.equal(seatWords(["you", "you", "normal"]), "2 players and a bot");
});

test("Home: the hero, What is new as a short note from the changelog's summary, quick ways in, and a move that fades in", () => {
  const { doc, s, $ } = launcher("split");
  assert.equal($("whatsnew").hidden, false);
  assert.equal($("new-lines").children.length, NEWS.lines.length);
  assert.equal($("quick").hidden, false);
  assert.equal($("q-lesson").getAttribute("href"), "../play/banners.html#lesson", "the lesson of the game in progress (Capo has none)");
  const shelf = $("quick").querySelector("a[data-go=shelf]");
  shelf.click();
  assert.equal(s.place, "shelf");
  assert.equal($("app").dataset.enter, "", "the room fades in (not with motion reduced: site/launcher.css)");
  assert.equal(NEWS.version, VERSION, "What is new is this version's");
  const log = readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8"), p = summaryLines(log, VERSION);
  assert.deepEqual(p.lines, NEWS.lines, "the note is the changelog's summary for this version");
  assert.equal(new Date(`${p.date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }), NEWS.date);
  // a short note for players (beta-2 cold review, launcher 1): at most three lines, no rulings, rules versions or code
  assert.ok(NEWS.lines.length >= 1 && NEWS.lines.length <= 3);
  for (const l of NEWS.lines) { assert.doesNotMatch(l, /ruling|rules \d|`|\(/i, l); assert.ok(l.length <= 200, l); }
  assert.equal($("new-more").getAttribute("href"), CHANGELOG_URL, "the full changelog behind a link");
  assert.match($("new-when").textContent, /^Version \d+\.\d+\.\d+, \d+ \w+ \d{4}\.$/);
  // beta-3 cold review, launcher 2: a frozen beta shows its own version over the last release's note, stamped as the footers are
  assert.equal(newsWhen(NEWS, NEWS.version), `Version ${NEWS.version}, ${NEWS.date}.`);
  assert.equal(newsWhen({ version: "0.14.0", date: "4 December 2026" }, "0.15.0-beta.3"), "Version 0.15.0-beta.3. The last release, 0.14.0 of 4 December 2026, brought:");
  const home = readFileSync(new URL("../site/home.js", import.meta.url), "utf8"), stamped = patchShown(home, "beta-3, frozen 2026-12-06").text;
  assert.match(stamped, /`Version \$\{VERSION\} \(beta-3, frozen 2026-12-06\)`\s*:\s*`Version \$\{shown\}`\}\. The last release/, "the freeze stamps What is new's version too");
  assert.deepEqual(summaryLines(["## v1.0.0 (2026-01-02): t", "", "One thing; two things; and three; four.", "", "- **x**", ""].join("\n"), "1.0.0").lines, ["One thing.", "Two things.", "Three."]);
  assert.equal(summaryLines(["## v1.0.0 (2026-01-02): t", "- **x**", ""].join("\n"), "1.0.0"), null, "no summary: nothing");
  assert.equal(summaryLines(log, "0.0.1"), null);
  const css = readFileSync(new URL("../site/launcher.css", import.meta.url), "utf8");
  assert.match(css, /prefers-reduced-motion: no-preference\) \{\s*\[data-layout\] #app\[data-enter\]/, "the fade only where motion is welcome");
  assert.match(css, /:root\[data-motion=reduced\]\[data-layout\] \*/, "the look's Reduce motion stops it too");
  const empty = page();
  show(empty, { app: true, version: "1.0.0", can: ["info", "saves.list"], update: null, going: [], saves: [] });
  assert.equal(empty.getElementById("saves-none").hidden, false, "an empty Continue says what to do and has the way");
  whatsNew(empty, { lines: [] });
});

test("Settings, Sounds: off by default, kept when turned on, at the games' volume", () => {
  const { doc, $ } = launcher("split"), kept = new Map(), store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  assert.equal(soundOn(store), false, "off unless turned on");
  let played = 0;
  mountSound(doc, $("sound"), { on: soundOn(store), set: (on) => store.setItem("capo-launcher-sound", on ? "on" : "off"), volume: 60, play: () => played++ });
  const [off, on] = $("sound").querySelectorAll("input");
  assert.equal(off.checked, true);
  on.checked = true; fire(on, "change");
  assert.equal(soundOn(store), true);
  assert.equal(played, 1, "a sample of the sound");
  assert.match($("sound").textContent, /games' volume, now 60 of 100/);
  assert.ok(gainOf(60) > 0 && gainOf(60) < gainOf(100) && gainOf(0) === 0);
});

test("Hall and Rooms: the rail of games, the places, the room and At the table; F6 between them, Up and Down along each", () => {
  const { doc, s, $ } = launcher("hall");
  assert.equal($("rail").hidden, false, "the rail of games is drawn");
  assert.equal($("table").hidden, false, "At the table is drawn");
  const rail = $("rail").querySelectorAll("a");
  assert.equal(rail.length, GAMES.length + EARLY.length, "every game on the rail");
  assert.ok(rail.every((a) => a.textContent.includes(gameName(a.dataset.game))), "each named in full");
  assert.deepEqual(rail.filter((a) => a.tabIndex === 0).length, 1, "one tab stop on the rail");
  assert.equal($("place-list").querySelectorAll("a").filter((a) => a.tabIndex === 0).length, 1, "one tab stop on the places");
  // F6: rail, places, room, At the table, and round again
  $("main").focus();
  press(doc, "F6");
  assert.equal(focused(doc), $("table-h"), "from the room to At the table");
  press(doc, "F6");
  assert.ok($("rail").contains(focused(doc)), "then the rail");
  press(doc, "F6");
  assert.equal(focused(doc), $("to-home"), "then the places, on the place shown");
  press(doc, "F6");
  assert.equal(focused(doc), $("room-h"), "then the room");
  press(doc, "F6", { shiftKey: true });
  assert.equal(focused(doc), $("to-home"), "Shift+F6 goes back");
  // the places: Up and Down, Enter or Right goes in
  press(doc, "ArrowDown");
  assert.equal(focused(doc), $("to-continue"));
  press(doc, "ArrowRight");
  assert.equal(s.place, "continue");
  // the rail: Up and Down along it, Enter opens the game's page and marks it
  rail[0].focus();
  press(doc, "ArrowDown");
  assert.equal(focused(doc), rail[1]);
  press(doc, "End");
  assert.equal(focused(doc), rail.at(-1));
  press(doc, "Home");
  press(doc, "Enter");
  assert.equal(s.place, "game");
  assert.equal(s.game, rail[0].dataset.game);
  assert.equal(rail[0].getAttribute("aria-current"), "page");
  assert.equal(rail[1].getAttribute("aria-current"), null);
  // At the table: the kept games with their marks, each a link
  const rows = $("table-list").querySelectorAll("li");
  assert.equal(rows.length, 3, "two kept games and the newest finished");
  assert.ok(rows.slice(0, 2).every((li) => ["turn", "wait"].includes(li.querySelector(".l-mark").dataset.mark)), "each kept game has its mark");
  assert.match(rows[0].textContent, /Capo, the story game/);
  rows.at(-1).querySelector("a").click();
  assert.equal(s.place, "game", "a finished game's line opens its page");
  // every other layout hides the rail and the panel
  for (const l of ["rail", "tabs", "tiles", "split", "ledger"]) { s.setLayout(l); assert.ok($("rail").hidden && $("table").hidden, l); }
  s.setLayout("grid");
  assert.ok(!$("rail").hidden && $("table").hidden, "Gallery Wall keeps the rail as its library list, without the panel");
});

test("Gallery Wall: covers move four ways, the chosen one fills the pane and is said, Enter plays, a click chooses", () => {
  const { doc, s, $ } = launcher("grid");
  s.go("library", { focus: null });
  const covers = $("games").querySelectorAll("li").map((li) => li.querySelector("a"));
  assert.equal(covers.filter((a) => a.tabIndex === 0).length, 1, "one tab stop for the wall");
  assert.equal($("detail").hidden, false, "the pane shows the first game at once");
  assert.equal($("detail").dataset.game, "banners");
  covers[0].focus();
  press(doc, "ArrowRight");
  assert.equal(focused(doc), covers[1], "Right along the row");
  assert.equal($("detail").dataset.game, "fable", "the keyboard chooses as it lands");
  assert.match($("detail-body").textContent, /Shanty of the Shores/);
  assert.match($("l-status").textContent, /^Shanty of the Shores, Hex island war\./, "said politely, once");
  press(doc, "ArrowDown");
  assert.equal(focused(doc), covers[4], "Down to the row below");
  let went = null;
  doc.addEventListener("click", (e) => { went = e.target.getAttribute("href"); });
  press(doc, "Enter");
  assert.equal(went, "../play/game.html", "Enter plays: Capo's Continue, since a story game is kept");
  assert.equal(s.place, "library");
  covers[2].click();
  assert.equal($("detail").dataset.game, "glass", "a click chooses");
  assert.equal(focused(doc), covers[2]);
  assert.equal(s.place, "library");
  const page = $("detail-body").querySelectorAll("a").find((a) => /Game page/.test(a.textContent));
  page.click();
  assert.equal(s.place, "game", "the pane's Game page opens it");
  s.setLayout("split");
  assert.equal($("detail").hidden, true, "leaving the wall puts the pane away");
});

test("the shared parts: a toast never takes the keyboard, says its words once, and goes unless it waits for an answer", () => {
  const { doc, $ } = launcher("hall");
  $("main").focus();
  const timers = [];
  const t = toast(doc, "Your turn in Concerto of Conquest.", { later: (f, ms) => timers.push([f, ms]) });
  assert.equal(focused(doc), $("main"), "the keyboard stays where it was");
  assert.equal($("l-status").textContent, "Your turn in Concerto of Conquest.");
  assert.equal($("toasts").children.length, 1);
  assert.equal(timers[0][1], TOAST_MS);
  timers[0][0]();
  assert.equal($("toasts").children.length, 0, "gone after six seconds");
  let did = 0;
  const w = toast(doc, "Five new themes are in Settings.", { label: "Show me", act: () => did++, later: () => assert.fail("a toast with an answer stays") });
  assert.deepEqual(w.el.querySelectorAll("button").map((b) => b.textContent), ["Show me", "Put away"]);
  w.el.querySelector("button").click();
  assert.equal(did, 1);
  assert.equal($("toasts").children.length, 0, "answered, it goes");
  say(doc, "Again.");
  assert.equal($("l-status").textContent, "Again.");
});

test("the rail's monograms and At the table: only what this computer knows", () => {
  assert.deepEqual(GAMES.map((g) => monogram(g.name)), ["BB", "IF", "GG", "II", "Ca"]);
  assert.equal(monogram("Floral Harmony"), "Ga");
  const d = { going: [{ key: "banners", game: "Concerto of Conquest", mark: "turn", line: "Against 3 bots, 9 moves in.", page: "../play/banners.html#continue" }, { key: "fable", game: "Shanty of the Shores", mark: "wait", line: "2 players at this screen, just begun.", page: "../play/fable.html#continue" }],
    update: "Version 9.9.9 is ready. Install it from Help, About.", plays: [{ game: "glass", result: "won", date: "2026-12-01" }, { game: "inch", result: "lost", date: "2026-12-03" }, { game: "banners", result: "won", date: "2026-12-04", lesson: true }] };
  const t = atTable(d);
  assert.deepEqual(t.map((x) => [x.mark, x.head.replace(/^Finished .*/, "Finished")]), [["turn", "Your turn"], ["wait", "Waiting"], ["need", "Update ready"], [null, "Finished"]]);
  assert.match(t[3].line, /^Rhapsody of Realms, you lost\.$/, "the newest finished game; a lesson is not one");
  assert.equal(t[2].go, "packs");
  assert.deepEqual(atTable({}), [], "nothing known, nothing said: no live table is made up");
});
