// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo's war sheet, peace table and the AI desk's estimate and recording switch (capo-improve.md 1.2 and 2.6, rulings 180 and
// 183 (2); site/caposheets.js): against story rules 12's stand-in, and against a stand-in shaped as story rules 13 is expected.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newWorldGame } from "../src/story/turn.js";
import { peaceAnswer } from "../src/story/war.js";
import { POSTURES, answerLine, canTake, estimate, frontLabel, peaceTable, postureWords, recording, rules13From, scoreLine, standIn, tokensOf, warSheet, weightLine } from "../site/caposheets.js";

const NAMES = { POL: "Poland", RUS: "Russia", BLR: "Belarus" };
const name = (c) => NAMES[c] || c;
// a small map: POL-1 and POL-2 touch RUS-1 by land, POL-3 faces RUS-2 across a narrow sea, BLR-1 touches POL-1
const owners = { "POL-1": "POL", "POL-2": "POL", "POL-3": "POL", "RUS-1": "RUS", "RUS-2": "RUS", "BLR-1": "BLR" };
const land = { "POL-1": ["RUS-1", "BLR-1", "POL-2"], "POL-2": ["RUS-1", "POL-1"], "POL-3": [], "RUS-1": ["POL-1", "POL-2"], "RUS-2": [], "BLR-1": ["POL-1"] };
const sea = { "POL-3": ["RUS-2"], "RUS-2": ["POL-3"], "POL-1": ["RUS-2"] };
const geo = { all: Object.keys(owners), owner: (id) => owners[id], neighbours: (id) => land[id] || [], across: (id) => sea[id] || [], holds: (c) => Object.values(owners).filter((o) => o === c).length };
const game = (extra = {}) => ({ ...newWorldGame("POL", "nation", "s1"), date: "2027-03-14", turn: 14, wars: [{ pair: "POL|RUS", since: "2026-09-01" }], ...extra });

/** An R as the sheet reads it, with fixed numbers: two fronts, to test the sheet's sums apart from any rules. */
const rules13 = (o = {}) => ({
  ready: true,
  fronts: () => [{ id: "bug", label: "The Bug line", sea: false, mine: ["POL-1", "POL-2"], theirs: ["RUS-1"] }, { id: "baltic", sea: true, mine: ["POL-3"], theirs: ["RUS-2"] }],
  weight: (g, G, c) => ({ total: 4, placed: c === "POL" ? 3 : 4 }),
  posture: (g, G, c, f) => (c === "POL" ? (f === "bug" ? { posture: "press", placed: "press", weight: 2, by: "player" } : { posture: "hold", placed: "hold", weight: 1, by: "player" }) : { posture: "generals", placed: "main", weight: 3, by: "generals" }),
  nextPush: (g, G, c, f) => (f === "bug" ? "2027-04-01" : ""),
  held: () => [{ id: "RUS-1", holder: "POL", since: "2027-01" }, { id: "POL-3", holder: "RUS", since: "2027-02" }, { id: "RUS-2", holder: "POL", since: "2027-03" }],
  score: () => ({ score: 19, parts: [["two provinces held", 8], ["three clean wins", 6], ["their weariness 5 of 6", 5]] }),
  terms: () => [{ key: "white", label: "White peace", price: 0, kind: "white" }, { key: "keep:RUS-1", label: "Keep Brest, which you hold", price: 5, kind: "keep", province: "RUS-1" }, { key: "tribute", label: "Tribute for five years", price: 10, kind: "tribute" }],
  answer: (g, G, me, foe, keys) => { const price = keys.reduce((s, k) => s + ({ "keep:RUS-1": 5, tribute: 10 })[k] || s, 0), score = 5 + 1 + Math.floor((19 - price) / 10); return { ok: score >= 4, score, need: 4, parts: [["weary of war", 5], ["another war to fight", 1], ["score over the price", Math.floor((19 - price) / 10)]], why: "" }; },
  forced: () => null,
  ...o,
});

test("the war sheet before story rules 13: one front a foe from the map, and nothing placed, held or scored", () => {
  const s = warSheet(game(), geo, "POL", standIn(peaceAnswer), name);
  assert.equal(s.ready, false);
  assert.equal(s.wars.length, 1);
  const w = s.wars[0];
  assert.equal(w.foe, "RUS");
  assert.deepEqual(w.fronts.map((f) => [f.id, f.way, f.mine, f.theirs]), [["RUS", "land", ["POL-1", "POL-2"], ["RUS-1"]]], "by land where the border is land");
  assert.equal(w.fronts[0].label, "The land border against Russia, 2 provinces of yours");
  assert.deepEqual(w.fronts.map((f) => f.posture), ["generals"]);
  const bySea = { ...geo, neighbours: () => [] };
  assert.equal(warSheet(game(), bySea, "POL", standIn(peaceAnswer), name).wars[0].fronts[0].label, "By a narrow sea against Russia, 2 provinces of yours");
  assert.equal(w.weight, null);
  assert.equal(w.score, null);
  assert.deepEqual(w.held, { mine: [], theirs: [] });
  assert.match(weightLine(w.weight), /generals place the army by rule/);
  assert.match(scoreLine(w.score), /comes with story rules 13/);
  assert.deepEqual(warSheet(game({ mode: "citizen" }), geo, "POL", standIn(peaceAnswer)).wars, [], "a citizen commands no army");
  assert.deepEqual(warSheet(game({ wars: [] }), geo, "POL", standIn(peaceAnswer)).wars, []);
});

test("the war sheet with story rules 13: postures and weight each side, the next push, held land each way, the score's parts", () => {
  const w = warSheet(game(), geo, "POL", rules13(), name).wars[0];
  assert.deepEqual(w.fronts.map((f) => [f.label, f.posture, f.weight, f.foeWeight, f.push]), [
    ["The Bug line against Russia, 2 provinces of yours", "press", 2, 3, "2027-04-01"],
    ["By a narrow sea against Russia, 1 province of yours", "hold", 1, 3, ""],
  ]);
  assert.equal(w.push, "2027-04-01", "the next push is the soonest of any front");
  assert.deepEqual(w.weight, { total: 4, placed: 3, free: 1 });
  assert.equal(weightLine(w.weight), "Weight placed: 3 of 4. One push a month on a front that presses.");
  assert.deepEqual(w.held, { mine: ["RUS-1", "RUS-2"], theirs: ["POL-3"] });
  assert.equal(scoreLine(w.score), "+19: two provinces held +8, three clean wins +6, their weariness 5 of 6 +5");
  // a posture fits the weight that is free, counting back what the front has now
  assert.equal(canTake(w.fronts[0], w.weight, "main"), true, "press to main asks one more, and one is free");
  assert.equal(canTake(w.fronts[1], w.weight, "main"), false, "hold to main asks two more");
  assert.equal(canTake(w.fronts[1], w.weight, "generals"), true);
  assert.deepEqual(POSTURES.map(([k]) => k), ["generals", "hold", "press", "main"]);
  assert.equal(postureWords("thin"), "Thin");
  assert.equal(postureWords("main"), "Main effort");
});

test("a rules fault never stops the sheet", () => {
  const bad = rules13({ score: () => { throw new Error("x"); }, held: () => { throw new Error("y"); } });
  const w = warSheet(game(), geo, "POL", bad, name).wars[0];
  assert.equal(w.score, null);
  assert.deepEqual(w.held, { mine: [], theirs: [] });
});

test("the peace table: the fixed list priced, the answer before and after, what goes home", () => {
  const R = rules13();
  const none = peaceTable(game(), geo, "POL", "RUS", [], R);
  assert.deepEqual(none.terms.map((t) => [t.label, t.price, t.on]), [["White peace", 0, false], ["Keep Brest, which you hold", 5, false], ["Tribute for five years", 10, false]]);
  assert.equal(none.asked, 0);
  assert.deepEqual(none.home, ["RUS-1", "RUS-2"], "with no terms, all held land goes home");
  const t = peaceTable(game(), geo, "POL", "RUS", ["keep:RUS-1", "tribute", "nonsense"], R);
  assert.deepEqual(t.picked, ["keep:RUS-1", "tribute"], "a key not on the list is let go");
  assert.equal(t.asked, 15);
  assert.equal(t.over, false);
  assert.equal(t.before.score, 7);
  assert.equal(t.after.score, 6);
  assert.equal(answerLine(t.after), "weary of war +5, another war to fight +1, score over the price +0: 6, needing 4. Yes.");
  assert.deepEqual(t.home, ["RUS-2"], "land held and not named goes home");
  assert.deepEqual(peaceTable(game(), geo, "POL", "RUS", ["white", "tribute"], R).picked, ["tribute"], "white peace and terms are never both picked");
  assert.equal(peaceTable(game(), geo, "POL", "RUS", ["keep:RUS-1", "tribute", "white"], rules13({ score: () => ({ score: 12, parts: [] }) })).over, true);
  const forced = peaceTable(game(), geo, "POL", "RUS", [], rules13({ forced: () => ({ due: true, why: "Russia is weary of war 6 of 6", keeps: ["RUS-1"] }) })).forced;
  assert.deepEqual(forced.keeps, ["RUS-1"]);
});

test("the peace table before story rules 13: one term, today's answer, both before and after", () => {
  const g = game();
  const t = peaceTable(g, geo, "POL", "RUS", ["white"], standIn(peaceAnswer));
  assert.equal(t.ready, false);
  assert.deepEqual(t.terms.map((x) => [x.label, x.price, x.on]), [["Each keeps the land it holds", 0, true]]);
  assert.deepEqual(t.before, peaceAnswer(g, "POL", "RUS"));
  assert.deepEqual(t.after, t.before);
  assert.equal(t.forced, null);
});

test("the AI desk's estimate: tokens, a price where one is known, the game so far and fifty turns, a stale row", () => {
  assert.equal(tokensOf("x".repeat(24_000)), 6000);
  assert.equal(tokensOf(""), 100);
  const none = estimate({ prompt: "x".repeat(24_800), outMax: 1800 });
  assert.equal(none.line, "This turn: about 6,200 tokens in, up to 1,800 out; no price known.");
  assert.equal(none.cost, null);
  assert.equal(none.game, "");
  const row = { service: "openai", model: "gpt-x", in: 2, out: 8, checked: "2026-11-20" };
  const e = estimate({ inTok: 6200, outMax: 1800, row, spent: { cost: 0.5, turns: 20 }, today: "2026-12-05" });
  assert.equal(e.cost, (6200 * 2 + 1800 * 8) / 1e6);
  assert.equal(e.line, "This turn: about 6,200 tokens in, up to 1,800 out; about $0.027.");
  assert.equal(e.game, "This game so far: $0.50 over 20 turns. At this rate, fifty turns: about $1.25.");
  assert.equal(e.stale, false);
  assert.match(estimate({ inTok: 1, outMax: 1, row, today: "2027-04-01" }).note, /may be out of date/);
});

test("the recording switch: off by default, and says so while it is on", () => {
  assert.deepEqual(recording(false), { label: "Record prompts and replies", line: "", on: false });
  assert.equal(recording(undefined).on, false);
  assert.match(recording(true).line, /^Recording: .*your own data folder/);
});

test("front labels name the foe and count the provinces", () => {
  assert.equal(frontLabel({ mine: ["a"], sea: false }, "RUS", name), "The land border against Russia, 1 province of yours");
});

// lane A's exports as docs/plans/rules13-api.md gives them, with fixed numbers
const laneA = (o = {}) => {
  const seen = [];
  return {
    seen,
    frontsOf: (g, G, c) => (c === "POL" ? [{ foe: "RUS", way: "land", posture: "press", weight: 2, set: "you", pushes: true, next: "2027-04-01", why: "" }] : [{ foe: "POL", way: "land", posture: "main", weight: 3, set: "generals", pushes: true, next: "2027-04-01", why: "" }]),
    placeWeight: (g, G, c) => ({ weight: 4, used: c === "POL" ? 2 : 3, fronts: [] }),
    heldList: () => [{ id: "RUS-1", by: "POL", of: "RUS", since: "2027-01-01", worth: 2 }, { id: "BLR-1", by: "POL", of: "BLR", since: "2027-01-01", worth: 2 }, { id: "POL-3", by: "RUS", of: "POL", since: "2027-02-01", worth: 2 }],
    warScore: (g, a, b) => ({ score: a === "POL" ? 9 : -9, parts: [["holds Brest", 2], ["3 clean wins", 6], ["Russia weary 1 of 6", 1]], a, b }),
    termList: () => [{ k: "white", price: 0 }, { k: "keep", id: "RUS-1", price: 2 }, { k: "tribute", price: 10 }],
    termWords: (t) => ({ white: "white peace (0)", keep: "keeps Brest (2)", tribute: "tribute for five years (10)" })[t.k],
    termsText: (ts) => ts.map((t) => (t.id ? `${t.k}:${t.id}` : t.k)).join(","),
    peaceAnswer: (g, from, to, x) => { seen.push(x.terms.map((t) => t.k)); const price = x.terms.reduce((s, t) => s + t.price, 0), over = Math.trunc((9 - price) / 10); return { ok: 5 + over >= 4, score: 5 + over, need: 4, parts: [["weary of war 4 of 6", 4], ["another war to fight", 1], [`the terms ask ${price}`, over]], why: "" }; },
    weariness: (g, c) => (c === "RUS" ? (o.tired ?? 4) : 1),
    ruleTerms: () => [{ k: "keep", id: "RUS-1", price: 2 }],
  };
};

test("story rules 13 through rules13From: one front a foe, postures each side, held land of this war only, priced terms", () => {
  const A = laneA(), R = rules13From(A);
  const w = warSheet(game(), geo, "POL", R, name).wars[0];
  assert.equal(R.ready, true);
  assert.deepEqual(w.fronts.map((f) => [f.id, f.way, f.posture, f.placed, f.by, f.weight, f.foeWeight, f.push]), [["RUS", "land", "press", "press", "player", 2, 3, "2027-04-01"]]);
  assert.deepEqual(w.weight, { total: 4, placed: 2, free: 2 });
  assert.deepEqual(w.held, { mine: ["RUS-1"], theirs: ["POL-3"] }, "land held from Belarus is another war's");
  assert.equal(scoreLine(w.score), "+9: holds Brest +2, 3 clean wins +6, Russia weary 1 of 6 +1");
  const t = peaceTable(game(), geo, "POL", "RUS", ["keep:RUS-1", "tribute"], R);
  assert.deepEqual(t.terms.map((x) => [x.key, x.label, x.price]), [["white", "white peace (0)", 0], ["keep:RUS-1", "keeps Brest (2)", 2], ["tribute", "tribute for five years (10)", 10]]);
  assert.equal(t.asked, 12);
  assert.equal(t.over, true);
  assert.equal(t.before.score, 5);
  assert.equal(t.after.score, 5, "12 asked of 9: short by less than ten");
  assert.deepEqual(A.seen, [["white"], ["keep", "tribute"]], "the answer is asked of the terms themselves");
  assert.deepEqual(t.home, [], "Brest is named, so nothing goes home");
  assert.equal(t.picked.join(","), "keep:RUS-1,tribute", "the PEACE order's detail is termsText of the terms");
  assert.equal(t.forced, null);
  const forced = rules13From(laneA({ tired: 6 })).forced(game(), geo, "POL", "RUS");
  assert.deepEqual(forced, { due: true, who: "RUS", ahead: "POL", keeps: ["RUS-1"] });
  // the generals' own front: the chip on "Let the generals decide", and the posture they chose still said
  const gen = rules13From({ ...A, frontsOf: () => [{ foe: "RUS", way: "strait", posture: "thin", weight: 0, set: "generals", pushes: false, next: "" }] });
  const f = warSheet(game(), geo, "POL", gen, name).wars[0].fronts[0];
  assert.deepEqual([f.posture, f.placed, f.push], ["generals", "thin", ""]);
});
