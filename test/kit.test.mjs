// SPDX-License-Identifier: AGPL-3.0-or-later
// The tester's kit: the play record (site/plays.js) and each game's end hook, the play report and the feedback form
// (site/kit.js) on a fake page with fake bridges, the guide in beta/, and that nothing in them sends anything anywhere.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { MOST, NINE, STORE_KEY, addPlay, capoEnd, checkPlay, dayOf, finishedOf, readPlays, recordOf, recordPlay, shortId, tableEnd } from "../site/plays.js";
import { GUIDE, HOW_BAD, REPORT_FOLDER, feedbackOf, feedbackText, kitTarget, mountKit, reportOf, reportText } from "../site/kit.js";
import { EARLY, GAMES } from "../site/home.js";
import { TABLES } from "../site/carry.js";
import { VERSION } from "../site/config.js";
import { endingOf } from "../site/keyless.js";
import { settleAmbition } from "../src/story/ambitions.js";

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const line = (o = {}) => ({ game: "fable", ruleSet: "classic", seats: 3, result: "won", moves: 120, minutes: 18, version: "0.11.1", date: "2026-12-04", id: "abc123", ...o });

// ---- fakes: a bridge that keeps prefs and saves in memory, a browser store, and a small page ----
function fakeBridge({ prefs = true, failPrefs = false } = {}) {
  const kept = {}, wrote = [];
  return {
    kept, wrote,
    info: async () => ({ kind: "desktop", can: ["saves.write", "saves.list", "prefs.get", "prefs.set"] }),
    saves: { write: async (kind, name, data) => { wrote.push([kind, name, JSON.parse(JSON.stringify(data))]); return { id: `${kind}/${name}.json` }; } },
    ...(prefs && { prefs: { get: async (n) => { if (failPrefs) throw new Error("refused: unknown prefs name"); return kept[n] ?? null; }, set: async (n, d) => { if (failPrefs) throw new Error("refused: unknown prefs name"); kept[n] = JSON.parse(JSON.stringify(d)); return { ok: true, data: d }; } } }),
  };
}
const fakeStore = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };

class Node { constructor(doc, tag) { Object.assign(this, { doc, tag, kids: [], attrs: {}, on: {}, parent: null, value: "", checked: false, disabled: false, hidden: false }); }
  get textContent() { return this.tag === "#text" ? this.text : this.kids.map((k) => k.textContent).join(""); }
  set textContent(t) { const n = new Node(this.doc, "#text"); n.text = String(t); this.replaceChildren(n); }
  append(...ns) { for (const n of ns) { const x = typeof n === "string" ? Object.assign(new Node(this.doc, "#text"), { text: n }) : n; x.parent = this; this.kids.push(x); } }
  replaceChildren(...ns) { this.kids = []; this.append(...ns); }
  setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return this.attrs[k] ?? null; } removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, f) { (this.on[t] ||= []).push(f); }
  async fire(t) { const e = { type: t, preventDefault() { this.stopped = true; } }; for (const f of this.on[t] || []) await f(e); return e; }
  *all() { for (const k of this.kids) { if (k.tag !== "#text") { yield k; yield* k.all(); } } }
  querySelectorAll(tag) { return [...this.all()].filter((e) => e.tag === tag); }
  querySelector(tag) { return this.querySelectorAll(tag)[0] || null; }
  byId(id) { return [...this.all()].find((e) => e.id === id) || null; }
  focus() { this.doc.activeElement = this; }
  select() {}
}
function fakeDoc() {
  const clip = [];
  const doc = { activeElement: null, clip, createElement: (tag) => new Node(doc, tag), defaultView: { navigator: { clipboard: { writeText: async (t) => { clip.push(t); } } } } };
  return doc;
}
const settle = () => new Promise((r) => setTimeout(r, 0));
const button = (host, words) => host.querySelectorAll("button").find((b) => b.textContent === words);

// ---- the record ----
test("the nine games are Home's nine, in Home's order", () => {
  assert.deepEqual(NINE.map(([k]) => k), [...GAMES, ...EARLY].map((g) => g.key));
  assert.deepEqual(NINE.map(([, n]) => n), [...GAMES, ...EARLY].map((g) => g.name));
});

test("a line keeps only its known fields; a bad one is refused", () => {
  assert.deepEqual(checkPlay(line({ name: "Sam", host: "pc-1", note: "hi" })), line());
  assert.deepEqual(checkPlay(line({ lesson: true })), line({ lesson: true }));
  for (const bad of [line({ game: "chess" }), line({ result: "draw" }), line({ seats: 0 }), line({ moves: -1 }), line({ minutes: 1.5 }), line({ version: "dev" }), line({ version: "0.12.0-<b>" }), line({ version: "0.12.0-" }), line({ date: "2026-12-04T10:00" }), line({ ruleSet: "" }), line({ ruleSet: "<script>" }), line({ id: "A B" }), null, [], "x"]) assert.equal(checkPlay(bad), null, JSON.stringify(bad));
});

test("the same game at its end twice counts once; the record keeps the newest 200", () => {
  let r = addPlay([], line());
  r = addPlay(r, line());
  assert.equal(r.length, 1);
  for (let i = 0; i < MOST + 5; i++) r = addPlay(r, line({ id: `n${i}` }));
  assert.equal(r.length, MOST);
  assert.equal(r[r.length - 1].id, `n${MOST + 4}`);
  assert.deepEqual(recordOf({ format: "overture-plays", version: 1, plays: [line(), { bad: 1 }] }), [line()]);
  // a beta's version counts: the frozen beta-1 is 0.12.0-beta.1, and its finished games were once all refused (cold review S2)
  assert.deepEqual(checkPlay(line({ version: "0.12.0-beta.1" })), line({ version: "0.12.0-beta.1" }));
  assert.deepEqual(recordOf("nonsense"), []);
});

test("the app keeps the record through the bridge's prefs, written whole", async () => {
  const b = fakeBridge(), store = fakeStore();
  assert.deepEqual(await recordPlay(line(), { b, store }), line());
  await recordPlay(line({ id: "two", game: "garden", seats: 2 }), { b, store });
  assert.deepEqual(b.kept.plays, { format: "overture-plays", version: 1, plays: [line(), line({ id: "two", game: "garden", seats: 2 })] });
  assert.equal(store.m.size, 0, "the browser's storage is not used in the app");
  assert.equal((await readPlays({ b, store })).length, 2);
  assert.equal(await recordPlay(line({ game: "nope" }), { b, store }), null, "a bad line is not kept");
  assert.equal(b.kept.plays.plays.length, 2);
});

test("the website keeps it in this browser's storage; an older shell without plays falls back to it", async () => {
  const store = fakeStore();
  await recordPlay(line(), { b: null, store });
  assert.deepEqual(JSON.parse(store.m.get(STORE_KEY)).plays, [line()]);
  const old = fakeBridge({ failPrefs: true }), store2 = fakeStore();
  await recordPlay(line(), { b: old, store: store2 });
  assert.equal(JSON.parse(store2.m.get(STORE_KEY)).plays.length, 1);
  assert.deepEqual(await readPlays({ b: old, store: store2 }), [line()]);
  const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
  assert.equal(await recordPlay(line(), { b: null, store: broken }), null, "storage that is off: nothing kept, nothing thrown");
});

// ---- each game's end hook ----
const tableGame = (key, o = {}) => ({ key, ...o });
const match = (o = {}) => ({ result: { winners: [0], why: "held the most" }, list: Array(42).fill(0), seed: "s1", options: { style: "classic", seats: 3 }, position: {}, ...o });

test("every table game's end makes a line: won, lost, tie, a lesson; nothing when nobody played", () => {
  const now = Date.UTC(2026, 11, 4, 12, 0), began = now - 25 * 60000;
  for (const [key] of TABLES) {
    const T = { match: match(), kinds: ["you", "normal", "hard"] };
    const won = tableEnd(tableGame(key), T, { people: true, lost: false, began, now });
    assert.deepEqual(checkPlay(won), won, key);
    assert.equal(won.game, key); assert.equal(won.result, "won"); assert.equal(won.seats, 3); assert.equal(won.moves, 42); assert.equal(won.minutes, 25); assert.equal(won.ruleSet, "classic"); assert.equal(won.version, VERSION);
    assert.equal(tableEnd(tableGame(key), { ...T, match: match({ result: { winners: [1] } }) }, { people: true, lost: true, began, now }).result, "lost");
    assert.equal(tableEnd(tableGame(key), { ...T, match: match({ result: { winners: [0, 1] } }) }, { people: true, lost: false, began, now }).result, "tie");
    assert.equal(tableEnd(tableGame(key), { ...T, kinds: ["easy", "easy", "easy"] }, { people: false, lost: false, began, now }), null, "the bots alone");
    assert.equal(tableEnd(tableGame(key), { ...T, watching: true }, { people: true, lost: false, began, now }), null, "a replay watched");
    const lesson = tableEnd(tableGame(key, { lesson: { seed: "s1" } }), T, { people: true, lost: false, began, now });
    assert.equal(lesson.ruleSet, "lesson"); assert.equal(lesson.lesson, true);
  }
  // a real-time map names its nations and says which is the person's
  const inch = tableEnd(tableGame("inch"), { match: match({ position: { names: Array(30).fill("x"), human: 4 }, result: { winners: [4] } }), kinds: ["you"] }, { people: true, lost: false, began, now });
  assert.equal(inch.seats, 30); assert.equal(inch.result, "won");
  assert.equal(tableEnd(tableGame("glass"), { match: match(), kinds: ["you"] }, { people: true, lost: false, began, now }).id, tableEnd(tableGame("glass"), { match: match(), kinds: ["you"] }, { people: true, lost: false, began: began + 1, now: now + 9e5 }).id, "the same game reopened at its end has the same id");
});

test("Capo's endings make a line: an ambition met or a country lost", () => {
  const now = Date.UTC(2026, 11, 4, 12, 0), state = { turn: 51, player: "POL", mode: "nation", seed: "x" };
  const won = capoEnd(state, "won", { rules: true, began: now - 3600000, now });
  assert.deepEqual(checkPlay(won), won);
  assert.deepEqual([won.game, won.result, won.moves, won.minutes, won.seats, won.ruleSet], ["game", "won", 51, 60, 1, "nation, rules alone"]);
  assert.equal(capoEnd(state, "lost", { now }).ruleSet, "nation, with an AI");
  assert.equal(capoEnd(state, "", { now }), null);
  assert.notEqual(capoEnd(state, "won", { now }).id, capoEnd({ ...state, turn: 52 }, "won", { now }).id);
});

test("beta-1 review S2: a met ambition is counted in a beta build (0.12.0-beta.1), from the receipt the rules wrote", async () => {
  const g = { turn: 12, player: "POL", mode: "nation", seed: "s2", date: "2032-02-01", wars: [], treaties: [], goal: { id: "peace", since: "2027-01-01", mark: "2027-01-01", base: 16, need: 5 } };
  const geo = { holds: () => 16, name: () => "Poland", place: () => null, owner: () => "POL" };
  const receipt = settleAmbition(g, [], g.date, geo);
  assert.equal(receipt.length, 1, "the long peace is met after five years");
  assert.equal(endingOf({ receipt }), "won");
  assert.equal(endingOf({ receipt: [{ ok: true, text: "x", over: 1 }] }), "lost");
  assert.equal(endingOf({ receipt: [] }), "");
  for (const version of ["0.12.0-beta.1", "0.12.0-rc.2", "1.0.0"]) {
    const store = fakeStore(), kept = await recordPlay(capoEnd(g, endingOf({ receipt }), { rules: true, began: 0, now: Date.UTC(2026, 11, 4), version }), { store });
    assert.ok(kept, `${version}: kept`);
    assert.deepEqual(finishedOf(await readPlays({ store })).find(([k]) => k === "game")[2], 1, `${version}: Capo counts as finished`);
  }
  for (const version of ["0.12.0-beta", "0.12.0-alpha.1", "0.12", "v1.0.0"]) assert.equal(checkPlay(line({ version })), null, version);
  assert.equal(checkPlay(line({ version: VERSION })).version, VERSION, "this copy's own version is always taken");
});

test("the hooks sit where each game ends: the table's finish (all eight table games) and Capo's endings", () => {
  const table = src("site/table.js"), finish = table.slice(table.indexOf("function finish()"), table.indexOf("function moment("));
  assert.match(finish, /recordPlay\(tableEnd\(G, T, \{ people, lost, began: T\.began \}\), \{ b: bridge \}\)/);
  assert.match(table.slice(table.indexOf("function begin("), table.indexOf("function chosen(")), /T\.began = Date\.now\(\)/);
  for (const [key] of TABLES) {
    const page = src(`site/${key}.js`);
    assert.match(page, /createTable\(/, `${key} ends through the table's finish`);
    assert.match(page, new RegExp(`key: "${key}"`), key);
  }
  const game = src("site/game.js"), settle = game.slice(game.indexOf("function settleTurn("), game.indexOf("function settleTurn(") + 1200);
  assert.match(settle, /const how = endings\(X, /);
  assert.match(settle, /if \(how\) recordPlay\(capoEnd\(state, how, \{ rules: !!r\.rules, began: opened \}\), \{ b: bridge \}\)/);
  assert.match(src("site/keyless.js"), /return how;\n\}/, "endings says which ending opened");
});

test("finished counts each of the nine once it has a line, lessons left out", () => {
  const plays = [line(), line({ id: "b" }), line({ game: "game", id: "c" }), line({ game: "tile", lesson: true, id: "d", ruleSet: "lesson" })];
  const f = finishedOf(plays);
  assert.deepEqual(f.filter(([, , n]) => n).map(([k, , n]) => [k, n]), [["fable", 2], ["game", 1]]);
});

// ---- the play report ----
test("Save a report writes one small file through the bridge's save call, with only the record and the note", async () => {
  const b = fakeBridge(), doc = fakeDoc(), host = new Node(doc, "div"), now = new Date(2026, 11, 4, 14, 5);
  b.kept.plays = { format: "overture-plays", version: 1, plays: [line(), line({ game: "game", id: "c", ruleSet: "nation, with an AI", seats: 1, moves: 50 })] };
  await mountKit(doc, host, { b, can: ["saves.write", "saves.list"], now: () => now });
  assert.match(host.textContent, /You have finished 2 of the 9 games\./);
  const table = host.querySelector("table"), rows = table.querySelectorAll("tr");
  assert.equal(rows.length, 10, "a header and the nine games");
  assert.deepEqual(rows[0].querySelectorAll("th").map((th) => th.scope), Array(7).fill("col"));
  assert.match(rows[2].textContent, /The Island Fable1 timewonclassic12018/);
  const note = host.byId("kit-note");
  assert.equal(host.querySelectorAll("label").find((l) => l.getAttribute("for") === "kit-note").textContent.startsWith("A note for the report (optional)"), true);
  note.value = "  The garden was lovely.  ";
  await button(host, "Save a report").fire("click");
  assert.equal(b.wrote.length, 1);
  const [kind, name, data] = b.wrote[0];
  assert.equal(kind, "report"); assert.equal(name, "play-report-2026-12-04-1405");
  assert.deepEqual(Object.keys(data).sort(), ["app", "finished", "format", "games", "made", "note", "of", "plays", "version"]);
  assert.deepEqual([data.format, data.finished, data.of, data.note, data.app, data.made], ["overture-play-report", 2, 9, "The garden was lovely.", VERSION, "2026-12-04"]);
  assert.ok(JSON.stringify(data).length < 4000, "small");
  const said = host.querySelectorAll("p").find((p) => p.getAttribute("role") === "status" && /Saved as/.test(p.textContent));
  assert.match(said.textContent, /play-report-2026-12-04-1405\.json, in the app's folder for reports/);
  assert.equal(said.getAttribute("aria-live"), "polite");
  const copy = host.byId("kit-report-text");
  assert.equal(copy.readOnly, true); assert.equal(copy.parent.hidden, false);
  assert.match(copy.value, /Finished 2 of the 9 games\./);
  await button(copy.parent, "Copy the text").fire("click");
  assert.equal(doc.clip[0], copy.value);
});

test("the report on the website is a download through the same save call; a failed write still shows the text", async () => {
  const doc = fakeDoc(), host = new Node(doc, "div"), store = fakeStore(), wrote = [];
  store.setItem(STORE_KEY, JSON.stringify({ format: "overture-plays", version: 1, plays: [line()] }));
  await mountKit(doc, host, { b: { saves: { write: async (...a) => { wrote.push(a); throw new Error("no"); } } }, can: [], store });
  assert.match(host.textContent, /finished 1 of the 9/);
  await button(host, "Save a report as a download").fire("click");
  assert.equal(wrote.length, 1);
  assert.match(host.textContent, /could not be saved\. Its text is below to copy\./);
  assert.match(host.byId("kit-report-text").value, /Shanty of the Shores, classic, 3 seats: won/);
});

test("reportOf and reportText: the record as it is, and a note cut to 2,000 characters", () => {
  const r = reportOf([line()], "x".repeat(3000), new Date(2026, 11, 4));
  assert.equal(r.note.length, 2000);
  assert.deepEqual(r.games.map((g) => g.game), NINE.map(([k]) => k));
  assert.match(reportText(reportOf([], "", new Date(2026, 11, 4))), /Finished 0 of the 9 games\./);
});

// ---- Tell us what happened ----
test("the feedback form: labelled, asks for what went wrong and how bad, says so, and writes a file in the app", async () => {
  const b = fakeBridge(), doc = fakeDoc(), host = new Node(doc, "div"), now = new Date(2026, 11, 4, 9, 30);
  await mountKit(doc, host, { b, can: ["saves.write", "saves.list"], now: () => now });
  const form = host.querySelector("form"), doing = host.byId("kit-doing"), wrong = host.byId("kit-wrong"), radios = form.querySelectorAll("input");
  for (const id of ["kit-doing", "kit-wrong"]) assert.ok(host.querySelectorAll("label").some((l) => l.getAttribute("for") === id), `${id} has a label`);
  assert.equal(form.getAttribute("aria-labelledby"), "kit-feedback-h");
  assert.deepEqual(radios.map((r) => r.value), HOW_BAD.map(([k]) => k));
  assert.ok(radios.every((r) => r.name === "kit-how" && r.type === "radio"));
  assert.equal(form.querySelector("legend").textContent, "How bad was it?");
  assert.equal(button(form, "Save the feedback file").type, "submit");
  // nothing written yet: what went wrong first
  let e = await form.fire("submit");
  assert.ok(e.stopped, "the form never leaves the page");
  const said = host.byId("kit-feedback").kids.find((k) => k.getAttribute?.("role") === "status");
  assert.equal(said.textContent, "Write what went wrong or felt off first.");
  assert.equal(doc.activeElement, wrong); assert.equal(wrong.getAttribute("aria-invalid"), "true");
  wrong.value = "The board froze after a battle.";
  await form.fire("submit");
  assert.equal(said.textContent, "Choose how bad it was first.");
  assert.equal(doc.activeElement, radios[0]);
  assert.equal(b.wrote.length, 0);
  doing.value = "Playing Concerto of Conquest against three bots.";
  radios[0].checked = true;
  await form.fire("submit");
  assert.equal(wrong.getAttribute("aria-invalid"), null);
  assert.equal(b.wrote.length, 1);
  const [kind, name, data] = b.wrote[0];
  assert.deepEqual([kind, name], ["report", "feedback-2026-12-04-0930"]);
  assert.deepEqual(data, { format: "overture-feedback", version: 1, app: VERSION, on: "desktop app", made: "2026-12-04", doing: "Playing Concerto of Conquest against three bots.", wrong: "The board froze after a battle.", how: "blocking" });
  assert.match(said.textContent, /^Thank you\. Saved as feedback-2026-12-04-0930\.json/);
  assert.match(host.byId("kit-feedback-text").value, /How bad: Blocking\./);
});

test("on the website the feedback is text to copy, and nothing is written", async () => {
  const doc = fakeDoc(), host = new Node(doc, "div"), wrote = [];
  await mountKit(doc, host, { b: { saves: { write: async (...a) => wrote.push(a) } }, can: [], store: fakeStore() });
  const form = host.querySelector("form");
  assert.ok(button(form, "Make the text to copy"));
  host.byId("kit-wrong").value = "Text too small on my phone.";
  form.querySelectorAll("input")[2].checked = true;
  await form.fire("submit");
  assert.equal(wrote.length, 0);
  const t = host.byId("kit-feedback-text");
  assert.equal(t.parent.hidden, false);
  assert.match(t.value, /website/); assert.match(t.value, /How bad: Small\./); assert.match(t.value, /What I was doing: \(not said\)/);
});

test("feedbackOf takes no more than it is given: no name, no machine details", () => {
  const r = feedbackOf({ doing: "a", wrong: "b", how: "small", who: "Sam", agent: "Windows" }, new Date(2026, 11, 4));
  assert.deepEqual(Object.keys(r.data).sort(), ["app", "doing", "format", "how", "made", "on", "version", "wrong"]);
  assert.match(feedbackText(r.data), /What went wrong: b/);
  assert.equal(feedbackOf({ wrong: "   ", how: "small" }).field, "wrong");
});

// ---- the guide ----
// ---- the session log for a test (site/sessionlog.js, ruling 173) ----
test("the session log: off to begin with; the switch, Save as a file and Wipe sit beside the play record", async () => {
  const b = fakeBridge(), doc = fakeDoc(), host = new Node(doc, "div"), now = new Date(2026, 11, 4, 14, 5);
  await mountKit(doc, host, { b, can: ["saves.write", "saves.list"], now: () => now });
  const part = host.byId("kit-session"), sw = part.byId("kit-session-on");
  assert.equal(sw.type, "checkbox"); assert.equal(sw.checked, false, "off by default");
  assert.equal(part.querySelectorAll("label").find((l) => l.getAttribute("for") === "kit-session-on").textContent.trim(), "Keep a session log for a test");
  assert.match(part.textContent, /Off unless you switch it on\..*never what you type.*Nothing is sent\./);
  assert.match(part.textContent, /Off\. Nothing kept\./);
  assert.equal(b.kept.session, undefined, "drawing the kit writes nothing");
  sw.checked = true; await sw.fire("change");
  assert.deepEqual(b.kept.session, { format: "overture-session", version: 1, on: true, lines: [] });
  assert.match(part.textContent, /It starts the next time Capo's page opens\./);
  b.kept.session = { ...b.kept.session, lines: [{ t: 0, e: "page" }, { t: 75, e: "first-advance" }] };
  await button(part, "Save the session log as a file").fire("click");
  const [kind, name, data] = b.wrote.at(-1);
  assert.deepEqual([kind, name], ["report", "session-log-2026-12-04-1405"]);
  assert.deepEqual(data, { format: "overture-session-log", version: 1, app: VERSION, made: "2026-12-04", lines: [{ t: 0, e: "page" }, { t: 75, e: "first-advance" }] });
  assert.match(part.byId("kit-session-text").value, /1:15 {2}the first Advance/);
  await button(part, "Wipe the session log").fire("click");
  assert.deepEqual(b.kept.session.lines, []); assert.equal(b.kept.session.on, true, "a wipe leaves the switch");
  sw.checked = false; await sw.fire("change");
  assert.equal(b.kept.session.on, false);
  assert.match(part.textContent, /Off\. Nothing kept\./);
});

test("the guide: in the page, in beta/TESTERS.md, and Help's hashes land on it", async () => {
  const doc = fakeDoc(), host = new Node(doc, "div");
  await mountKit(doc, host, { b: fakeBridge(), can: ["saves.list"] });
  for (const [head, lines] of GUIDE) { assert.ok(host.querySelectorAll("h4").some((h) => h.textContent === head), head); for (const l of lines) assert.ok(host.textContent.includes(l)); }
  assert.deepEqual(host.kids.map((s) => [s.id, s.getAttribute("aria-labelledby")]), [["kit-plays", "kit-plays-h"], ["kit-session", "kit-session-h"], ["kit-feedback", "kit-feedback-h"], ["kit-testers", "kit-testers-h"]]);
  for (const s of host.kids) assert.equal(s.querySelector("h3").id, s.getAttribute("aria-labelledby"));
  assert.equal(kitTarget("#feedback"), "kit-feedback-h"); assert.equal(kitTarget("#session"), "kit-session-h"); assert.equal(kitTarget("#testers"), "kit-testers-h"); assert.equal(kitTarget("#settings"), null);
  const md = src("beta/TESTERS.md");
  for (const [head] of GUIDE) assert.ok(md.includes(head), `TESTERS.md has ${head}`);
  assert.ok(md.includes(REPORT_FOLDER), "the same folder");
  assert.ok(existsSync(new URL("../beta/OWNER-PLAY.md", import.meta.url)));
  const owner = src("beta/OWNER-PLAY.md");
  for (const [, name] of NINE) assert.ok(owner.includes(name), `the owner's list has ${name}`);
  assert.match(owner, /fifty/i);
});

test("beta/ ships nowhere: not served by the app, not in the gate's shipped folders, not in the website's pack", () => {
  assert.doesNotMatch(src("desktop/main.js").match(/const SHIPPED = new Set\(\[([^\]]*)\]\)/)[1], /beta/);
  assert.doesNotMatch(src("tools/check.mjs").match(/const SHIPPED = \[([^\]]*)\]/)[1], /beta/);
  assert.doesNotMatch(src("tools/pack.mjs"), /["'`]beta/);
});

// ---- nothing is sent ----
test("the play record and the kit send nothing: no fetch, no beacon, no socket, no request of any kind", () => {
  const files = ["site/plays.js", "site/kit.js", "site/sessionlog.js"];
  for (const f of files) {
    const code = src(f);
    for (const word of [/\bfetch\s*\(/, /sendBeacon/, /XMLHttpRequest/, /WebSocket/, /EventSource/, /RTCPeerConnection/, /new Image\b/, /navigator\.(?!clipboard)\w+/, /https?:\/\//, /import\(/, /\.src\s*=/, /\.href\s*=/]) assert.doesNotMatch(code, word, `${f}: ${word}`);
  }
  // and the hooks added to the game pages are only the record's own calls
  for (const f of ["site/table.js", "site/game.js"]) for (const l of src(f).split("\n").filter((x) => x.includes("play record hook") || x.includes("session log hook"))) assert.doesNotMatch(l, /fetch|sendBeacon|XMLHttpRequest|WebSocket/, l);
});

test("dayOf is the local day, and shortId is short and steady", () => {
  assert.equal(dayOf(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
  assert.equal(shortId("a|b"), shortId("a|b"));
  assert.match(shortId("anything at all"), /^[0-9a-z]{1,7}$/);
});
