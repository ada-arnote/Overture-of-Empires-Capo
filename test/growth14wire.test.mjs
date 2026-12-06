// SPDX-License-Identifier: AGPL-3.0-or-later
// Story rules 14, lane B's wiring (ruling 182; plan capo-improve.md 1.3 and 1.4): a new or older game's growth set up
// in state.js, projects begun and finished month by month, the year's sum, the standing and the fall at each year's
// end, held ambitions, typed build orders, the age and fall settings, and a scenario's own tempers and dev blocks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { beginProject, gaugeOf, growMonths, keepGrowthState, settleState, startGrowth } from "../src/story/state.js";
import { chooseAmbition, keepAmbition, settleAmbition } from "../src/story/ambitions.js";
import { readTyped, settlePolicy, takeTyped } from "../src/story/typed.js";
import { growthOptions, setAge, setFall } from "../src/story/settings.js";
import { checkScenario, scenarioFrom } from "../src/story/scenarios.js";
import { coinStep } from "../src/story/develop.js";
import { settleSelf } from "../src/story/scale.js";

// a small map: Alba (ALB) holds A1 (capital, with a town), A2 and A3 on the coast; Bora (BOR) holds B1 and B2
const OWN = { A1: "ALB", A2: "ALB", A3: "ALB", B1: "BOR", B2: "BOR" };
const NEAR = { A1: ["A2"], A2: ["A1", "A3", "B1"], A3: ["A2", "B2"], B1: ["A2", "B2"], B2: ["B1", "A3"] };
const NAMES = { A1: "Alton", A2: "Brisk", A3: "Coldharbour", B1: "Dun", B2: "Eske" };
function world(owners = OWN) {
  const o = { ...owners };
  return {
    all: Object.keys(o), owner: (id) => o[id], neighbours: (id) => NEAR[id] || [], across: () => [], place: (id) => (NAMES[id] ? { name: NAMES[id], country: OWN[id] } : null),
    name: (c) => ({ ALB: "Alba", BOR: "Bora" })[c] || c, holds: (c) => Object.values(o).filter((x) => x === c).length, known: (c) => c === "ALB" || c === "BOR",
    home: (c) => ({ ALB: "A1", BOR: "B1" })[c], town: (id) => (id === "A1" ? "Alton" : ""), hasCoast: (c) => c === "ALB", might: (c) => ({ ALB: 4, BOR: 3 })[c],
    find: (s) => Object.keys(NAMES).find((id) => NAMES[id].toLowerCase() === String(s).toLowerCase()) || null, claimed: () => [], o,
  };
}
const game = (extra = {}) => ({ player: "ALB", mode: "nation", seed: "seed01", scenario: "today", date: "2027-01-15", turn: 2, wars: [], treaties: [], pacts: [], gauge: {}, cause: {}, owners: {}, log: [], ...extra });

test("state: a new game's growth is set up once, sparse, with ledgers, tempers and a 25-year age", () => {
  const g = game(), geo = world();
  assert.equal(startGrowth(g, geo), true);
  assert.deepEqual(g.dev, { A1: { works: 2, forts: 0 }, B1: { works: 2, forts: 0 } }, "capitals at works 2; nothing else stored at 0");
  assert.deepEqual(Object.keys(g.ledgers), ["ALB", "BOR"]);
  assert.deepEqual([g.ledgers.ALB.coin, g.ledgers.ALB.worksStart], [10, 2]);
  assert.deepEqual(Object.keys(g.tempers), ["BOR"], "the player holds no temper; its neighbour does");
  assert.deepEqual(g.age, { start: "2027-01-15", years: 25 });
  assert.equal(g.grown, "2027-01");
  assert.equal(startGrowth(g, geo), false, "a second call changes nothing");
  // an older game opened under rules 14 is set up by its first turn's end
  const old = game({ gauge: { ALB: { s: [2, "2026-01-01", ""], t: [4, "2026-01-01", ""], m: [2, "2026-01-01", ""] } } });
  settleState(old, [], "2027-02-15", world());
  assert.equal(coinStep(old.ledgers.ALB.coin), 4, "an overflowing treasury keeps its word");
  // the start screen's settings
  const h = game(), o = growthOptions({ age: 10, fall: false });
  startGrowth(h, geo, o);
  assert.deepEqual([h.age.years, h.fall], [10, false]);
  assert.deepEqual(growthOptions({ age: 7 }), { age: 25, fall: true });
});

test("state: a fort is paid for on the day, stands nine months on, and the work runs once a month whoever calls it", () => {
  const g = game(), geo = world();
  startGrowth(g, geo);
  const r = beginProject(g, geo, "ALB", "fort", "A2");
  assert.ok(r.ok, r.why);
  assert.equal(r.line.text, "Alba: begins a fort in Brisk, for 2 coin over 9 months");
  assert.equal(g.ledgers.ALB.coin, 8);
  assert.equal(gaugeOf(g, "ALB", "t"), 2, "8 coin is still sound");
  assert.match(beginProject(g, geo, "ALB", "works", "A1").why, /1 project already under way/);
  assert.match(beginProject(g, geo, "ALB", "fort", "B1").why, /not land Alba holds/);
  assert.deepEqual(growMonths(g, geo, "2027-09-20"), []);
  const done = growMonths(g, geo, "2027-10-20");
  assert.deepEqual(done.map((l) => l.text), ["Alba: a fort stands in Brisk (forts 1)"]);
  assert.deepEqual(g.dev.A2, { works: 0, forts: 1 });
  assert.deepEqual(growMonths(g, geo, "2027-10-20"), [], "the month is not settled twice");
  // a fort begun where the land is then lost: the work stops, its coin gone
  const k = game(), w = world();
  startGrowth(k, w);
  beginProject(k, w, "ALB", "fort", "A3");
  w.o.A3 = "BOR";
  assert.match(growMonths(k, w, "2027-03-20")[0].text, /work stops on a fort in Coldharbour/);
  assert.equal(k.ledgers.ALB.running.length, 0);
});

test("state: a coin spent past a word moves the treasury, and a push to the treasury moves the coin", () => {
  const g = game(), geo = world();
  startGrowth(g, geo);
  g.ledgers.ALB = { ...g.ledgers.ALB, coin: 9 };
  const r = beginProject(g, geo, "ALB", "army");
  assert.match(r.line.text, /begins raising the army, for 4 coin over 12 months; its treasury falls to strained/);
  assert.equal(gaugeOf(g, "ALB", "t"), 1);
  // a policy that raises taxes pushes the treasury a step: four coin follow it
  settleState(g, [{ gauge: [["ALB", "t", 1, "the policy: raise taxes"]] }], "2027-02-15", geo);
  assert.deepEqual([gaugeOf(g, "ALB", "t"), g.ledgers.ALB.coin], [2, 9]);
});

test("state: the year's end counts the sum, ranks every country and says so; a quiet year no longer lifts the treasury by itself", () => {
  const g = game({ date: "2027-11-15", grown: "2027-11" }), geo = world();
  startGrowth(g, geo);
  const lines = settleState(g, [], "2028-01-20", geo);
  const text = lines.map((l) => l.text);
  assert.ok(text.includes("Alba: the year's accounts close with nothing in or out; the treasury stands sound, with 10 coin"), text.join("\n"));
  assert.ok(text.some((t) => /^Alba: ranked [12] of 2 among nations/.test(t)));
  assert.equal(g.rank.year, 2027);
  assert.equal(g.rank.lean.on, true, "a top-three rank: the world leans on it");
  assert.ok(text.some((t) => t.startsWith("The world leans on Alba")));
  // a trade treaty pays one coin a year
  const h = game({ date: "2027-11-15", grown: "2027-11", treaties: [{ pair: "ALB|BOR", kind: "trade", since: "2027-01-01" }] });
  startGrowth(h, geo);
  settleState(h, [], "2028-01-20", geo);
  assert.equal(h.ledgers.ALB.coin, 11);
});

test("state: a mandate rejected at three year-ends brings the government down, and the ambition waits; unless the setting is off", () => {
  const run = (extra) => {
    const g = game({ date: "2026-12-15", grown: "2026-12", goal: { id: "friends", since: "2026-06-01", mark: "2026-06-01", base: 3, need: 3 }, gauge: { ALB: { s: [2, "2026-01-01", ""], t: [2, "2026-01-01", ""], m: [0, "2026-01-01", ""] } }, ...extra }), geo = world();
    startGrowth(g, geo);
    g.ledgers.ALB = { ...g.ledgers.ALB, coin: 10 };
    const a = settleState(g, [], "2027-01-20", geo); g.date = "2027-01-20";
    g.gauge.ALB.m = [0, "2027-01-20", ""];
    g.date = "2028-01-20"; g.gauge.ALB.m = [0, "2028-01-20", ""]; g.goal.at = 300;
    const b = settleState(g, [], "2028-01-20", geo);
    g.date = "2028-01-20"; g.gauge.ALB.m = [0, "2028-01-20", ""];
    const c = settleState(g, [], "2029-01-20", geo);
    settleSelf(g, "2029-01-20");
    return { g, lines: [...a, ...b, ...c].map((l) => l.text) };
  };
  const { g, lines } = run();
  assert.ok(lines.some((t) => t.startsWith("Alba: the government falls; a new council takes its seats")), lines.join("\n"));
  assert.deepEqual([g.goal.id, g.goal.at, g.failed, g.mandates, g.fell.length, gaugeOf(g, "ALB", "m")], ["friends", undefined, undefined, [], 1, 2], "the goal stays; its time held starts again");
  assert.ok(g.ledgers.ALB.coin <= 10, "a year's income is lost");
  const off = run({ fall: false });
  assert.ok(!off.lines.some((t) => /government falls/.test(t)));
  // a leader leaves office and plays on as a citizen
  const leader = run({ mode: "leader" });
  assert.equal(leader.g.mode, "citizen");
});

test("ambitions: three treaties held from year one are met only after three years, with a grade", () => {
  const geo = world(), g = game({ date: "2027-01-15", treaties: [] });
  startGrowth(g, geo);
  assert.ok(chooseAmbition(g, geo, "friends"));
  g.treaties = ["ALB|BOR", "ALB|CCC", "ALB|DDD"].map((pair) => ({ pair, kind: "defence", since: "2027-01-15" }));
  assert.deepEqual(settleAmbition(g, [], "2027-04-15", geo), []);
  assert.equal(g.goal.at, 2027 * 12 + 3);
  assert.deepEqual(settleAmbition(g, [], "2029-12-15", geo), [], "held under three years");
  assert.deepEqual(keepAmbition(JSON.parse(JSON.stringify(g)), () => true).goal.at, g.goal.at, "the save keeps the month");
  assert.deepEqual(settleAmbition(g, [], "2030-03-15", geo), [], "35 months held");
  const met = settleAmbition(g, [], "2030-04-15", geo);
  assert.match(met[0].text, /its ambition is met, "A ring of friends".*graded gold/);
  // slipping clears the month it was first reached
  const h = game();
  startGrowth(h, geo); chooseAmbition(h, geo, "friends");
  h.treaties = g.treaties; settleAmbition(h, [], "2027-04-15", geo);
  h.treaties = []; settleAmbition(h, [], "2027-08-15", geo);
  assert.equal(h.goal.at, undefined);
});

test("typed: build orders are read before the policies, and begun when the turn ends", () => {
  const geo = world(), g = game();
  startGrowth(g, geo);
  assert.match(readTyped(g, geo, "Build a fort in Brisk").said, /^Understood as: a fort in Brisk\. It begins when the turn ends: 2 coin, 9 months\.$/);
  assert.equal(readTyped(g, geo, "fortify Brisk").kind, "build", "not the army policy");
  assert.equal(readTyped(g, geo, "Strengthen the army").build.kind, "army");
  assert.match(readTyped(g, geo, "build a fort in Dun").said, /Nothing in the rules matches|cannot begin/, "Dun is not ours");
  assert.match(readTyped(g, geo, "let the council choose what to build").said, /it chooses works in Alton/);
  takeTyped(g, geo, "Build a fort in Brisk");
  assert.deepEqual(g.build, { kind: "fort", id: "A2", text: "Build a fort in Brisk" });
  const lines = settlePolicy(g, "2027-02-15", geo, g.actions);
  assert.equal(lines[0].text, "Alba: begins a fort in Brisk, for 2 coin over 9 months");
  assert.equal(g.build, undefined);
  // the public works policy begins works and pays in coin, not a treasury step
  const h = game();
  startGrowth(h, geo);
  const r = takeTyped(h, geo, "build new roads and railways");
  assert.match(r.said, /begins works in Alton \(2 coin, 12 months\), and stability \+1/);
  const out = settlePolicy(h, "2027-02-15", geo, h.actions);
  assert.deepEqual(out[0].gauge, [["ALB", "s", 1, "the policy: build roads, railways and bridges"]]);
  assert.match(out[1].text, /begins works in Alton/);
});

test("settings, saves and scenario files: the age, the fall, the growth blocks and a scenario's tempers", () => {
  const g = game(), geo = world();
  startGrowth(g, geo);
  assert.equal(setAge(g, 10), "The age ends in 2037, 10 years from now.");
  assert.equal(setAge(g, 12), "");
  assert.equal(setFall(g, false), "Governments do not fall.");
  assert.equal(g.fall, false);
  setFall(g, true);
  assert.equal(g.fall, undefined);
  const kept = keepGrowthState(JSON.parse(JSON.stringify({ ...g, mandates: [0, 9, 1], age: { start: "2027-01-15", years: 7 } })), (id) => id in OWN, (c) => c in { ALB: 1, BOR: 1 });
  assert.deepEqual([kept.mandates, kept.age, kept.grown, Object.keys(kept.ledgers)], [[0, 1], undefined, "2027-01", ["ALB", "BOR"]]);
  const file = { kind: "capo-scenario", v: 1, title: "Two Shores", start: "2030-01-01", tempers: { BOR: ["merchant", "trade"], XXX: ["merchant", "trade"], ALB: ["nobody", "trade"] }, dev: { A2: { works: 2, forts: 1 }, Q9: { works: 3 } } };
  const s = checkScenario(file, (c) => c === "ALB" || c === "BOR", (id) => id in OWN).scenario;
  assert.deepEqual([s.tempers, s.dev], [{ BOR: ["merchant", "trade"] }, { A2: { works: 2, forts: 1 } }]);
  const h = game();
  startGrowth(h, geo, { scenario: s });
  assert.deepEqual([h.tempers.BOR, h.dev.A2], [["merchant", "trade"], { works: 2, forts: 1 }]);
  const back = scenarioFrom(h, { title: "Saved" });
  assert.deepEqual([back.tempers, back.dev.A2], [h.tempers, { works: 2, forts: 1 }]);
});

test("state: the screen's names: an age set as {years, from}, the whole table and each country's sum", () => {
  const g = game({ date: "2027-11-15", grown: "2027-11", age: { years: 10, from: "2027-11-15" } }), geo = world();
  startGrowth(g, geo);
  assert.deepEqual(g.age, { years: 10, from: "2027-11-15", start: "2027-11-15" });
  settleState(g, [], "2028-01-20", geo);
  assert.deepEqual([g.ranked.year, g.ranked.table.length, Object.keys(g.ranked.parts).sort()], [2027, 2, ["ALB", "BOR"]]);
  assert.deepEqual([g.years.ALB.net, Array.isArray(g.years.ALB.parts), g.years.BOR.parts], [0, true, undefined]);
  const kept = keepGrowthState(JSON.parse(JSON.stringify(g)), () => true, (c) => c === "ALB" || c === "BOR");
  assert.deepEqual([kept.age, kept.ranked.table, kept.years.BOR], [{ start: "2027-11-15", years: 10 }, g.ranked.table, g.years.BOR]);
});
