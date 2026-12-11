// SPDX-License-Identifier: AGPL-3.0-or-later
// Now playing (site/stage.js, the launcher's side; site/stagelink.js, the game's side): which links go on the stage, the card's
// words, one game at a time, the messages and who may send them. On a small fake page; desktop/test/e2e/stage.mjs runs the
// real thing in the built app.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CLOSE_MS, FRAME_SANDBOX, STAGE_KEY, cardWords, createStage, fromStage, newsOf, playHash, playOf, resumeUrl, stagePage } from "../site/stage.js";
import { staged } from "../site/stagelink.js";

const HOME = "overture://app/site/home.html";

test("a link to a game's page goes on the stage; nothing else does", () => {
  assert.deepEqual(stagePage("../play/inch.html", HOME), { key: "inch", url: "overture://app/play/inch.html" });
  assert.deepEqual(stagePage("../play/banners.html#continue", `${HOME}#library`), { key: "banners", url: "overture://app/play/banners.html#continue" });
  assert.equal(stagePage("../play/game.html#open=story/x.json", HOME).key, "game");
  for (const no of ["#library", "#game=inch", "about.html", "../site/inch.html", "../play/", "../play/Inch.html", "https://example.com/play/inch.html", "overture://outside/play/inch.html", "../play/x/y.html", "javascript:void 0"]) assert.equal(stagePage(no, HOME), null, no);
  assert.equal(resumeUrl("inch", HOME), "overture://app/play/inch.html#continue");
  assert.equal(resumeUrl("game", HOME), "overture://app/play/game.html", "the story game resumes by itself");
});

test("the card says how a game stands: a solo clock pauses, a live game runs on and says so", () => {
  assert.deepEqual(cardWords(), { line: "In progress.", flag: "", pause: "" });
  assert.equal(cardWords({ line: "Round 3. Your move.", turn: true }).flag, "Your turn.");
  assert.equal(cardWords({ clock: true }).flag, "Paused while you are in the menus.");
  assert.equal(cardWords({ clock: true, paused: true }).flag, "Paused while you are in the menus.");
  assert.equal(cardWords({ clock: true, paused: false }).flag, "The clock runs while you are in the menus.", "the player set it to run on (p123)");
  assert.deepEqual(cardWords({ live: true, clock: true }), { line: "In progress.", flag: "Live. The clock is running.", pause: "Pause for you both" });
  assert.deepEqual(cardWords({ live: true, clock: true, paused: true }).pause, "Start the clock");
  assert.match(cardWords({ live: true }).flag, /^Live with a friend/);
  assert.equal(cardWords({ live: true }).pause, "", "a turn game with a friend has no clock to pause");
  assert.equal(cardWords({ over: true, turn: true }).flag, "The game is over.");
  assert.equal(newsOf({}, { turn: true }, "Concerto of Conquest"), "Concerto of Conquest: your turn.");
  assert.equal(newsOf({ turn: true }, { turn: true }, "X"), "", "said once");
  assert.equal(newsOf({ line: "a", live: true, clock: true }, { line: "a", live: true, clock: true, paused: true }, "X"), "X: paused for you both.");
  assert.equal(fromStage({ stage: "state" })?.stage, "state");
  for (const no of [null, "ready", { stage: "shown" }, { stage: "eval" }, { x: 1 }]) assert.equal(fromStage(no), null);
});

test("a page joins the stage only under the app's launcher, which is the top page", () => {
  const app = (path, parent) => { const w = { location: { protocol: "overture:", origin: "overture://app", pathname: path } }; w.parent = parent || w; w.top = parent ? parent.top : w; return w; };
  const home = app("/site/home.html");
  assert.equal(staged(app("/play/inch.html", home)), true);
  assert.equal(staged(home), false, "the launcher itself");
  assert.equal(staged(app("/play/inch.html", app("/play/banners.html"))), false, "framed by a game");
  assert.equal(staged(app("/play/inch.html", app("/play/x.html", home))), false, "a frame in a frame");
  const web = { location: { protocol: "https:", origin: "https://example.org", pathname: "/play/inch.html" } }; web.top = web.parent = { location: { protocol: "https:", origin: "https://example.org", pathname: "/site/home.html" } };
  assert.equal(staged(web), false, "the website");
  const away = app("/play/inch.html", { get location() { throw new Error("cross-origin"); } }); away.top = away.parent;
  assert.equal(staged(away), false, "another site's frame");
});

// ---- a small fake page: only what the stage touches ----
class Node {
  constructor(doc, tag) { Object.assign(this, { doc, tagName: tag.toUpperCase(), attrs: new Map(), kids: [], parent: null, on: {}, text: "", dataset: {} }); }
  get id() { return this.attrs.get("id") || ""; } set id(v) { this.attrs.set("id", v); }
  setAttribute(k, v) { this.attrs.set(k, String(v)); } getAttribute(k) { return this.attrs.get(k) ?? null; } hasAttribute(k) { return this.attrs.has(k); } removeAttribute(k) { this.attrs.delete(k); }
  toggleAttribute(k, on) { if (on) this.attrs.set(k, ""); else this.attrs.delete(k); }
  get hidden() { return this.attrs.has("hidden"); } set hidden(v) { this.toggleAttribute("hidden", !!v); }
  get children() { return this.kids; }
  append(...n) { for (const k of n) { if (typeof k === "string") { this.text += k; continue; } k.parent?.kids.splice(k.parent.kids.indexOf(k), 1); k.parent = this; this.kids.push(k); } }
  replaceChildren(...n) { this.kids = []; this.text = ""; this.append(...n); }
  remove() { if (this.parent) { this.parent.kids.splice(this.parent.kids.indexOf(this), 1); this.parent = null; } }
  get textContent() { return this.text + this.kids.map((k) => k.textContent).join(""); } set textContent(t) { this.kids = []; this.text = String(t); }
  querySelector(sel) { const c = sel.replace(/^\./, ""); const walk = (n) => n.kids.find((k) => k.className === c) || n.kids.map(walk).find(Boolean); return walk(this) || null; }
  addEventListener(t, f) { (this.on[t] ||= []).push(f); }
  fire(t, e = {}) { for (const f of this.on[t] || []) f({ preventDefault() { this.prevented = true; }, ...e }); }
  click() { this.fire("click"); }
  focus() { this.doc.active = this; }
  showModal() { this.open = true; } close() { this.open = false; }
}
function page() {
  const sent = [], win = { location: { href: HOME, origin: "overture://app" }, on: {}, addEventListener(t, f) { (this.on[t] ||= []).push(f); }, fire(t, e) { for (const f of this.on[t] || []) f(e); } };
  const doc = { active: null, defaultView: win, documentElement: new Node(null, "html"), createElement: (t) => { const n = new Node(doc, t); if (t === "iframe") n.contentWindow = { postMessage: (d, o) => sent.push([d.stage ?? d.type, o, d]), focus() {}, location: { href: "" } }; return n; }, querySelectorAll: () => [] };
  doc.body = new Node(doc, "body");
  const ids = {};
  const make = (id, tag = "div", parent = doc.body) => { const n = new Node(doc, tag); n.setAttribute("id", id); parent.append(n); ids[id] = n; return n; };
  for (const id of ["top", "places", "main"]) make(id);
  const now = make("now", "section"); now.hidden = true;
  const card = make("now-card", "div", now);
  for (const id of ["now-pic", "now-game", "now-line", "now-flag"]) make(id, "p", card);
  for (const id of ["now-back", "now-pause", "now-close"]) make(id, "button", card);
  const st = make("now-stage", "div", now);
  make("now-title", "p", st); make("now-menus", "button", st); make("room-h", "h1", ids.main);
  doc.getElementById = (id) => ids[id] || null;
  return { doc, win, ids, sent };
}
const shelf = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const NAMES = { inch: "Rhapsody of Realms", banners: "Concerto of Conquest", game: "Capo, the story game" };

test("one game on the stage: Menus hides it and docks the card, Return brings it back, and the frame is made once", () => {
  const { doc, win, ids, sent } = page(), store = shelf(), said = [];
  const s = createStage(doc, { gameName: (k) => NAMES[k] || null, shotOf: () => null, store, room: () => ids["room-h"], say: (w) => said.push(w), later: () => {} });
  assert.equal(s.open("#library"), false);
  assert.equal(s.open("../play/inch.html"), true);
  const frame = s.frame;
  assert.equal(frame.getAttribute("sandbox"), FRAME_SANDBOX);
  assert.ok(!FRAME_SANDBOX.includes("allow-top-navigation"), "the game cannot move the launcher");
  assert.equal(frame.src, "overture://app/play/inch.html");
  assert.equal(frame.title, "Now playing: Rhapsody of Realms");
  assert.equal(frame.parent, ids["now-stage"]);
  assert.equal(doc.documentElement.dataset.now, "stage");
  assert.equal(ids.now.hidden, false);
  assert.equal(ids["now-card"].hidden, true);
  assert.equal(ids.main.inert, true, "the launcher is out of reach on the stage");
  assert.equal(doc.active, frame);
  assert.equal(store.getItem(STAGE_KEY), "inch");
  assert.deepEqual(sent, [], "nothing goes to the frame before its page is ready (its first, empty document would be kept)");
  win.fire("message", { source: frame.contentWindow, origin: "overture://app", data: { stage: "ready" } });

  ids["now-menus"].click();
  assert.equal(s.mode, "menus");
  assert.equal(doc.documentElement.dataset.now, "menus");
  assert.equal(ids["now-card"].hidden, false);
  assert.equal(ids.main.inert, false);
  assert.equal(doc.active, ids["room-h"]);
  assert.equal(s.frame, frame, "the frame stays where it is");
  assert.deepEqual(sent.map(([k]) => k), ["shown", "hidden"]);
  assert.ok(sent.every(([, o]) => o === "overture://app"), "told on the app's origin only");

  // a message from anything but the frame is not heard
  win.fire("message", { source: {}, origin: "overture://app", data: { stage: "menus" } });
  win.fire("message", { source: frame.contentWindow, origin: "overture://outside", data: { stage: "state", turn: true } });
  assert.equal(ids["now-flag"].hidden, true);
  // the game says how it stands: a solo clock is paused in the menus
  win.fire("message", { source: frame.contentWindow, origin: "overture://app", data: { stage: "state", line: "0:42. Choose where.", clock: true } });
  assert.equal(ids["now-line"].textContent, "0:42. Choose where.");
  assert.equal(ids["now-flag"].textContent, "Paused while you are in the menus.");
  assert.equal(ids["now-pause"].hidden, true);
  // a live game runs on and says so, with the shared pause
  win.fire("message", { source: frame.contentWindow, origin: "overture://app", data: { stage: "state", line: "1:10.", clock: true, live: true } });
  assert.equal(ids["now-flag"].textContent, "Live. The clock is running.");
  assert.equal(ids["now-pause"].hidden, false);
  ids["now-pause"].click();
  assert.equal(sent.at(-1)[0], "pause");
  // a page that loads in the frame (a reload of it) is told where it is
  win.fire("message", { source: frame.contentWindow, origin: "overture://app", data: { stage: "ready" } });
  assert.equal(sent.at(-1)[0], "hidden");

  ids["now-back"].click();
  assert.equal(s.mode, "stage");
  assert.equal(doc.active, frame);
  assert.equal(sent.at(-1)[0], "shown");
  // Alt+Home and the game's own All games
  win.fire("overture-menus");
  assert.equal(s.mode, "menus");
  win.fire("overture-menus");
  assert.equal(s.mode, "stage");
  win.fire("message", { source: frame.contentWindow, origin: "overture://app", data: { stage: "menus" } });
  assert.equal(s.mode, "menus");
  // the same game again is a return, not a second game
  assert.equal(s.open("../play/inch.html#continue"), true);
  assert.equal(s.mode, "stage");
  assert.equal(s.frame, frame);
});

test("another game asks first; Save and close waits for the game to keep itself, then takes the frame away", async () => {
  const { doc, win, ids, sent } = page(), store = shelf(), timers = [];
  const s = createStage(doc, { gameName: (k) => NAMES[k] || null, shotOf: () => null, store, room: () => ids["room-h"], later: (f, ms) => timers.push([f, ms]) });
  s.open("../play/inch.html");
  const first = s.frame;
  win.fire("message", { source: first.contentWindow, origin: "overture://app", data: { stage: "ready" } });
  s.menus();
  s.open("../play/banners.html");
  const ask = doc.body.children.find((n) => n.tagName === "DIALOG");
  assert.ok(ask?.open, "the question is asked");
  assert.match(ask.textContent, /Rhapsody of Realms is still on/);
  assert.equal(s.frame, first, "nothing changes until it is answered");
  const [keep] = ask.kids.find((n) => n.className === "now-acts").kids;
  keep.click();
  assert.equal(s.mode, "stage");
  assert.equal(s.game, "inch");
  s.menus();
  s.open("../play/banners.html");
  const ask2 = doc.body.children.find((n) => n.tagName === "DIALOG");
  ask2.kids.find((n) => n.className === "now-acts").kids[1].click();
  assert.equal(sent.at(-1)[0], "close");
  assert.equal(timers.at(-1)[1], CLOSE_MS);
  win.fire("message", { source: first.contentWindow, origin: "overture://app", data: { stage: "closed" } });
  await new Promise((ok) => setImmediate(ok));
  assert.equal(first.parent, null, "the first game's frame is gone");
  assert.equal(s.game, "banners");
  assert.equal(s.frame.src, "overture://app/play/banners.html");
  assert.equal(store.getItem(STAGE_KEY), "banners");
  // Save and close with no answer from the game: the frame goes after CLOSE_MS
  const second = s.frame;
  ids["now-close"].click();
  timers.at(-1)[0]();
  await new Promise((ok) => setImmediate(ok));
  assert.equal(second.parent, null);
  assert.equal(s.game, null);
  assert.equal(ids.now.hidden, true);
  assert.equal(doc.documentElement.dataset.now, undefined);
  assert.equal(store.getItem(STAGE_KEY), null);
});

test("the look goes to the game's page as it loads and whenever it changes (site/tablelook.js paints it)", () => {
  const { doc, win, sent } = page(), rec = { format: "overture-look", name: "Muster Hall" };
  const s = createStage(doc, { gameName: (k) => NAMES[k] || null, look: rec, later: () => {} });
  s.open("../play/inch.html");
  win.fire("message", { source: s.frame.contentWindow, origin: "overture://app", data: { stage: "ready" } });
  assert.deepEqual(sent.filter(([k]) => k === "look").map(([, o, d]) => [o, d.record]), [["overture://app", rec]]);
  const next = { format: "overture-look", name: "Fair Copy" };
  win.fire("overture-look", { detail: next });
  assert.equal(sent.at(-1)[2].record, next);
});

test("after a reload the game that was on opens again at its Continue", () => {
  const { doc, ids } = page(), store = shelf();
  store.setItem(STAGE_KEY, "banners");
  const s = createStage(doc, { gameName: (k) => NAMES[k] || null, store, room: () => ids["room-h"], later: () => {} });
  assert.equal(s.resume(), true);
  assert.equal(s.frame.src, "overture://app/play/banners.html#continue");
  assert.equal(s.resume(), false, "never a second game: one opened while the launcher started stays the one");
  const t = page(), bad = shelf();
  bad.setItem(STAGE_KEY, "../evil");
  assert.equal(createStage(t.doc, { gameName: (k) => NAMES[k] || null, store: bad, later: () => {} }).resume(), false);
});

// history over the fake page: pushState and replaceState write the hash, and go() steps through the entries firing hashchange
function history(win) {
  const list = [win.location.hash || "#home"], log = [];
  let at = 0;
  win.location.hash = list[0];
  const h = {
    log, list: () => list.slice(), get at() { return at; },
    pushState(_, __, u) { list.splice(at + 1, Infinity, u); at += 1; win.location.hash = u; log.push(["push", u]); },
    replaceState(_, __, u) { list[at] = u; win.location.hash = u; log.push(["replace", u]); },
    go(n) { const was = win.location.hash; at = Math.max(0, Math.min(list.length - 1, at + n)); win.location.hash = list[at]; if (list[at] !== was) win.fire("hashchange", {}); },
  };
  return h;
}

test("the address: #play=<key> on the stage, the place's own in the menus; Back shows the menus, Forward the game, a reload reopens it", async () => {
  assert.equal(playHash("banners"), "#play=banners");
  assert.equal(playOf("#play=banners"), "banners");
  assert.equal(playOf("play=inch"), "inch");
  for (const no of ["", "#home", "#game=inch", "#play=", "#play=Inch", "#play=../x", "#play=inch&x"]) assert.equal(playOf(no), null, no);
  const { doc, win, ids } = page(), hist = history(win), store = shelf(), timers = [];
  win.location.hash = "#library"; hist.replaceState(null, "", "#library"); hist.log.length = 0;
  const s = createStage(doc, { gameName: (k) => NAMES[k] || null, shotOf: () => null, store, hist, room: () => ids["room-h"], say: () => {}, later: (f, ms) => timers.push([f, ms]) });
  s.open("../play/inch.html");
  assert.deepEqual(hist.log, [["push", "#play=inch"]], "a new game is one new entry");
  s.menus();
  assert.equal(win.location.hash, "#library", "the menus: the place it was at");
  s.back();
  assert.equal(win.location.hash, "#play=inch");
  assert.deepEqual(hist.list(), ["#library", "#play=inch"], "going to and fro adds no entries");
  // Back: the menus; Forward: the game again
  hist.go(-1);
  assert.equal(s.mode, "menus");
  assert.equal(win.location.hash, "#library");
  hist.go(1);
  assert.equal(s.mode, "stage");
  assert.equal(s.game, "inch");
  // another game's address while one is on asks first, and Escape leaves the address as it was
  s.menus();
  win.location.hash = "#play=banners"; win.fire("hashchange", {});
  const ask = doc.body.children.find((n) => n.tagName === "DIALOG");
  assert.ok(ask?.open);
  ask.fire("cancel");
  assert.equal(win.location.hash, "#library");
  assert.equal(s.game, "inch");
  // Save and close: the place's address again
  s.back();
  ids["now-close"].click();
  timers.at(-1)[0]();
  await new Promise((ok) => setImmediate(ok));
  assert.equal(s.game, null);
  assert.equal(win.location.hash, "#library");
  // a reload at #play=<key>: that game, at its Continue, with no new entry; it wins over the one this window kept
  const t = page(), th = history(t.win), kept = shelf();
  kept.setItem(STAGE_KEY, "inch");
  const r = createStage(t.doc, { gameName: (k) => NAMES[k] || null, store: kept, hist: th, room: () => t.ids["room-h"], later: () => {} });
  assert.equal(r.resume("#play=banners"), true);
  assert.equal(r.frame.src, "overture://app/play/banners.html#continue");
  assert.deepEqual(th.list(), ["#play=banners"], "replaced, not pushed");
  assert.equal(createStage(page().doc, { gameName: (k) => NAMES[k] || null, store: shelf(), later: () => {} }).resume("#play=risk"), false, "no such game");
  // with no game on, Forward to a game's address opens it again
  const u = page(), uh = history(u.win);
  const q = createStage(u.doc, { gameName: (k) => NAMES[k] || null, store: shelf(), hist: uh, room: () => u.ids["room-h"], later: () => {} });
  u.win.location.hash = "#play=fable"; u.win.fire("hashchange", {});
  assert.equal(q.game, null, "a game the launcher does not know stays shut");
  u.win.location.hash = "#play=inch"; u.win.fire("hashchange", {});
  assert.equal(q.game, "inch");
  assert.equal(q.frame.src, "overture://app/play/inch.html#continue");
  // home.js hands the stage history and the address it loaded at, read before a place rewrites it
  const home = readFileSync(new URL("../site/home.js", import.meta.url), "utf8");
  assert.match(home, /const loaded = location\.hash;/);
  assert.match(home, /hist: history/);
  assert.match(home, /stage\.resume\(loaded\)/);
});

test("home.html: the one frame rule, Now playing first after the skip link, and its sheet", () => {
  const html = readFileSync(new URL("../site/home.html", import.meta.url), "utf8");
  assert.match(html, /connect-src 'self'; frame-src 'self'; base-uri/);
  assert.doesNotMatch(html, /child-src/);
  assert.ok(html.indexOf('id="now"') > html.indexOf('class="skip"') && html.indexOf('id="now"') < html.indexOf('<header'), "first after the skip link");
  assert.match(html, /<link rel="stylesheet" href="stage.css">/);
  const css = readFileSync(new URL("../site/stage.css", import.meta.url), "utf8");
  for (const l of ["split", "tabs", "tiles", "ledger", "rail", "hall", "grid"]) assert.match(css, new RegExp(`data-layout=${l}\\]`), `the card docks in ${l}`);
  assert.match(css, /:root\[data-now=menus\] \.now-stage \{ visibility: hidden/, "hidden at its size, never display: none");
});

test("the card's Pause shows only where it does something, and the window's title names what is in front (beta-2 cold review, launcher 8 and 11)", () => {
  const css = readFileSync(new URL("../site/stage.css", import.meta.url), "utf8");
  assert.match(css, /\.now \[hidden\] \{ display: none !important \}/, "a hidden Pause is never drawn by the buttons' own display");
  const { doc, win, ids } = page();
  ids["room-h"].textContent = "Shanty of the Shores";
  const s = createStage(doc, { gameName: (k) => NAMES[k] || null, shotOf: () => null, store: shelf(), room: () => ids["room-h"], later: () => {} });
  s.open("../play/game.html");
  assert.equal(doc.title, "Capo, the story game · Overture of Empires");
  win.fire("message", { source: s.frame.contentWindow, origin: "overture://app", data: { stage: "ready" } });
  win.fire("message", { source: s.frame.contentWindow, origin: "overture://app", data: { stage: "state", line: "Poland, turn 17.", turn: true } });
  s.menus();
  assert.equal(ids["now-pause"].hidden, true, "a turn game waits by itself: no Pause");
  assert.equal(ids["now-flag"].textContent, "Your turn.");
  assert.equal(doc.title, "Shanty of the Shores · Overture of Empires", "the launcher's room, in the menus");
  s.back();
  assert.equal(doc.title, "Capo, the story game · Overture of Empires", "Go back to the game: its name again");
});

test("hidden in the menus, no board on the page draws; shown, each draws what it was asked to, once (risk R3)", async () => {
  const { boardsHushed, hushBoards, whenAwake } = await import("../src/map/hush.js");
  const ran = [], a = () => ran.push("a"), b = () => ran.push("b");
  whenAwake(a);
  assert.deepEqual(ran, ["a"], "awake: at once");
  hushBoards(true);
  assert.equal(boardsHushed(), true);
  whenAwake(a); whenAwake(a); whenAwake(b);
  assert.deepEqual(ran, ["a"], "hushed: nothing draws");
  hushBoards(false);
  assert.deepEqual(ran, ["a", "a", "b"], "woken: each loop once");
  hushBoards(false);
  assert.equal(ran.length, 3);
  // every drawing loop of the table games hands itself in while hushed, and the shared screen hushes them on hidden
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  for (const f of ["src/map/board.js", "src/map/motion.js", "site/inchfronts.js", "site/tiletable.js", "site/squareboard.js"]) assert.match(read(f), /boardsHushed\(\)\) \{[^}]*whenAwake\(/, f);
  const table = read("site/table.js");
  assert.match(table, /onStage\(\(kind\) => \{\s*if \(kind === "hidden" \|\| kind === "shown"\) \{ hushBoards\(kind === "hidden"\); toStage\(\); \}/);
  assert.match(table, /kind === "close" && T\.match && !T\.demo[^\n]*keep\(\)/, "Save and close keeps the game before the page says closed");
});

test("a solo clock pauses in the menus unless the player lets it run on; the setting is kept where the launcher can read it", async () => {
  const { MENUS_CLOCK_KEY, menusClock, menusHold, setMenusClock } = await import("../site/stagelink.js");
  const m = new Map(), host = { localStorage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) } };
  assert.equal(MENUS_CLOCK_KEY, "capo-menus-clock");
  assert.equal(menusClock(host), "pause", "the default");
  setMenusClock("run", host);
  assert.equal(m.get(MENUS_CLOCK_KEY), "run");
  assert.equal(menusClock(host), "run");
  setMenusClock("pause", host);
  assert.equal(m.has(MENUS_CLOCK_KEY), false);
  assert.equal(menusClock({ get localStorage() { throw new Error("blocked"); } }), "pause");
  assert.equal(menusHold(), false, "a page not on the stage never holds its clock for the menus");
  const inch = readFileSync(new URL("../site/inchlive.js", import.meta.url), "utf8");
  assert.match(inch, /paused \|\| menusHold\(\) \|\| p\.phase !== "play"/, "the clock's tick");
  assert.match(inch, /!!net\.paused\(\) : paused \|\| menusHold\(\)/, "the card hears it as paused; a live game with a friend keeps the shared pause");
});
