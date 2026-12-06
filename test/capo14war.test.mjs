// SPDX-License-Identifier: AGPL-3.0-or-later
// Story rules 14, the war rules' side (ruling 182; docs/plans/rules14-handoff.md 2, 4 to 8): strength from the army
// raised and works grown, forts in the attack, a fleet across open sea, works sacked by a costly win, the BUILD move, the
// tempers in the rivals' intents, the generals' postures, the terms, calls and treaty answers, and saves from rules 13.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newWorldGame } from "../src/story/turn.js";
import { applyMoves, attackPlan, ownMoves, temperView, worldFacts } from "../src/story/worldrules.js";
import { RULES, MOST_PARTS } from "../src/story/check.js";
import { checkSave, convertNote } from "../src/story/saves.js";
import { placeWeight } from "../src/story/fronts.js";
import { ruleTerms, temperTerms } from "../src/story/terms.js";
import { strength } from "../src/story/war.js";
import { intentFor, rivalMoves, aimView } from "../src/story/rivals.js";
import { callAnswer } from "../src/story/allies.js";
import { treatyAnswer } from "../src/story/relations.js";
import { temperOf, worksNow } from "../src/story/growth.js";
import { startGrowth } from "../src/story/state.js";
import { monthOf } from "../src/story/score.js";

// Peru, Chile, Bolivia, Brazil and Argentina (as capo13.test.mjs); Argentina touches only Chile
const P = { "PER-1": "PER", "PER-2": "PER", "CHL-1": "CHL", "CHL-2": "CHL", "BOL-1": "BOL", "BRA-1": "BRA", "BRA-2": "BRA", "ARG-1": "ARG" };
const NB = { "PER-1": ["PER-2", "CHL-1", "BOL-1", "BRA-1"], "PER-2": ["PER-1"], "CHL-1": ["PER-1", "CHL-2", "BOL-1", "BRA-1"], "CHL-2": ["CHL-1", "ARG-1"], "BOL-1": ["PER-1", "CHL-1", "BRA-1"], "BRA-1": ["PER-1", "BOL-1", "BRA-2", "CHL-1"], "BRA-2": ["BRA-1"], "ARG-1": ["CHL-2"] };
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil", ARG: "Argentina" }, MIGHT = { PER: 3, CHL: 4, BOL: 2, BRA: 6, ARG: 4 };
const geoOf = (g, might = MIGHT, coast = false) => {
  const owner = (id) => g.owners[id] || P[id];
  return { name: (c) => NAMES[c] || c, place: (id) => ({ name: id, country: P[id] }), find: (s) => (P[s] ? s : null), owner, neighbours: (id) => NB[id], across: () => [], coastal: () => coast, all: Object.keys(P),
    holds: (c) => Object.keys(P).filter((id) => owner(id) === c).length, known: (c) => !!NAMES[c], hasCoast: () => coast, might: (c) => might[c], home: (c) => Object.keys(P).find((id) => P[id] === c) };
};
const game = (seed, extra = {}, me = "PER") => ({ ...newWorldGame(me, "nation", seed), ...structuredClone(extra) });
const grown = (g, geo, tempers = {}) => { startGrowth(g, geo); g.tempers = tempers; return g; };
const war = (a, b, by = a) => ({ pair: [a, b].sort().join("|"), since: "2026-12-01", by });

test("story rules 14: the version, a sixth part in a check, and a game saved under 13 is told what changed", () => {
  assert.equal(RULES, 15);
  assert.equal(MOST_PARTS, 6);
  assert.match(convertNote({ rules: 13 }), /^This game was saved under story rules 13\. .*works and forts.*a temper and an aim.*every treasury from its word\. From now on a country at war with a clear reason/);
  assert.equal(convertNote({ rules: 15 }), "");
});

test("growth is made where missing: every province's works, a ledger a country, tempers never for the player", () => {
  const g = game("s1"), geo = geoOf(g);
  assert.ok(startGrowth(g, geo));
  assert.deepEqual(g.dev["PER-1"], { works: 2, forts: 0 }, "a capital (the home province) starts at works 2");
  assert.equal(g.ledgers.PER.coin, 10, "a sound treasury: coin 10");
  assert.equal(g.ledgers.PER.worksStart, 2);
  assert.equal(temperOf(g, "PER"), "", "the player has no temper");
  assert.ok(Object.keys(g.tempers).length >= 4, "the player's neighbours are tempered");
  assert.equal(startGrowth(g, geo), false, "never made twice");
  g.owners["BOL-1"] = "PER";
  assert.equal(worksNow(g, geo, "PER"), 2 + g.dev["BOL-1"].works);
});

test("strength: an army raised and works grown lift might, 2 at most with the other parts", () => {
  const g = grown(game("s2"), geoOf(game("s2"))), geo = geoOf(g);
  g.ledgers.BRA = { ...g.ledgers.BRA, army: 1 };
  assert.deepEqual(strength(g, geo, "BRA").parts, [["army raised", 1]]);
  g.dev = { ...g.dev, "BRA-2": { works: 3, forts: 0 } }; // works 2 -> 5, grown by half
  assert.deepEqual(strength(g, geo, "BRA"), { base: 6, parts: [["army raised", 1], ["its works", 1]], might: 8 });
  g.ledgers.BRA.army = 2;
  assert.equal(strength(g, geo, "BRA").might, 8, "2 above the table at most");
});

test("forts take 5 a level from an attacker's chance; a fleet crosses open sea", () => {
  const g = grown(game("s3", { wars: [war("CHL", "PER")] }), geoOf(game("s3"))), geo = geoOf(g);
  const before = attackPlan(g, geo, "CHL", "PER-1");
  g.dev = { ...g.dev, "PER-1": { works: 2, forts: 2 } };
  const after = attackPlan(g, geo, "CHL", "PER-1");
  assert.ok(after.plan.parts.some(([l, n]) => l === "fortified" && n === -10));
  assert.equal(after.chance, before.chance - 10);
  // Argentina (might 4) reaches Peru only by open sea, with a fleet
  const h = grown(game("s4", { wars: [war("ARG", "PER")] }), geoOf(game("s4"), MIGHT, true)), sea = geoOf(h, MIGHT, true);
  assert.equal(attackPlan(h, sea, "ARG", "PER-2").ok, false);
  h.ledgers.ARG.fleet = 1;
  assert.equal(attackPlan(h, sea, "ARG", "PER-2").way, "sea");
  assert.ok(placeWeight(h, sea, "ARG").fronts.some((f) => f.foe === "PER" && f.way === "sea"), "and the front reaches it");
});

test("a province taken by a costly win loses a level of works, and the line says so", () => {
  let seen = 0;
  for (let k = 0; k < 120 && seen < 1; k++) {
    const g = grown(game(`sack${k}`, { wars: [war("CHL", "PER")] }), geoOf(game(`sack${k}`))), geo = geoOf(g);
    const r = applyMoves(g, [{ action: 0, country: "CHL", verb: "ATTACK", target: "PER-1", detail: "" }], geo, []);
    const line = r.find((x) => x.verb === "ATTACK");
    if (line?.check?.band !== "costly") continue;
    seen++;
    assert.equal(g.dev["PER-1"].works, 1);
    assert.equal(line.sacked, "PER-1");
    assert.match(line.text, /its works are sacked \(works 1\)/);
  }
  assert.equal(seen, 1, "some seed gives a costly win");
});

test("BUILD: the player's order begins a project and pays for it; one past the treasury is refused", () => {
  const g = grown(game("s5"), geoOf(game("s5"))), geo = geoOf(g), actions = ["Build a fort in PER-1", "Raise the army"];
  g.orders = [{ text: actions[0], verb: "BUILD", target: "PER-1", detail: "fort" }, { text: actions[1], verb: "BUILD", target: "PER", detail: "army" }];
  g.ledgers.PER.coin = 5;
  const r = applyMoves(g, ownMoves(g, [], actions, geo), geo, actions);
  const [fort, army] = r.filter((x) => x.verb === "BUILD");
  assert.ok(fort.ok, fort.text);
  assert.match(fort.text, /^Peru: begins a fort in PER-1, for 2 coin over 9 months; its treasury falls to empty$/);
  assert.deepEqual(fort.build, { how: "begin", kind: "fort", id: "PER-1", level: 1, by: "PER", due: monthOf(g.date) + 9 });
  assert.equal(g.ledgers.PER.coin, 3);
  assert.equal(army.ok, false);
  assert.match(army.text, /raising the army refused: 1 project already under way|costs 4 coin/);
  const z = applyMoves(g, [{ action: 0, country: "BRA", verb: "BUILD", target: "PER-2", detail: "works" }], geo, []);
  assert.match(z[0].text, /refused: it does not hold PER-2/);
});

test("tempers in the rivals: a build by temper, named; a war intent carries its bar", () => {
  const g = grown(game("s6"), geoOf(game("s6")), { BRA: ["expansionist", "golden"] }), geo = geoOf(g);
  const moves = rivalMoves(g, geo, "2027-01-01").filter((m) => m.country === "BRA");
  const b = moves.find((m) => m.verb === "BUILD");
  assert.ok(b, JSON.stringify(moves));
  const r = applyMoves(g, [{ ...b, rule: 0 }], geo, []);
  assert.ok(r[0].ok, r[0].text);
  assert.match(r[0].text, /^Brazil: begins (raising the army|works in BRA-\d|a fort in BRA-\d).*\(Expansionist: wants more land\)$/);
  assert.equal(r[0].temper, "expansionist");
  const h = grown(game("s7", { rel: { "BOL|BRA": [-2, "2026-12-01"] } }), geoOf(game("s7")), { BRA: ["expansionist", "grow"] });
  const x = intentFor(h, geoOf(h), "BRA");
  assert.equal(x.kind, "war");
  assert.equal(x.on, "BOL");
  assert.ok(x.gate.some(([l]) => /^Expansionist: /.test(l)));
  const w = applyMoves(h, [{ action: 0, country: "BRA", verb: "WAR", target: "BOL", detail: "", gate: x.gate }], geoOf(h), []);
  assert.match(w[0].text, /declares war on Bolivia \(Expansionist: quicker to quarrel \+1, Expansionist: wants a smaller lead in strength -1\)/);
  assert.deepEqual(aimView(h, geoOf(h), "BRA", "grow"), { have: 2, need: 4 });
});

test("tempers on the fronts: a Guardian's generals hold; an Expansionist's press with a lead of 2", () => {
  const might = { ...MIGHT, BRA: 8 }; // weight 5 against Peru's 3
  const g = grown(game("s8", { wars: [war("BRA", "PER")] }), geoOf(game("s8"), might)), geo = geoOf(g, might);
  assert.equal(placeWeight(g, geo, "BRA").fronts[0].posture, "hold", "untempered: a lead of 3 is needed");
  g.tempers = { BRA: ["expansionist", "grow"] };
  const f = placeWeight(g, geo, "BRA").fronts[0];
  assert.equal(f.posture, "press");
  assert.match(f.why, /Expansionist, wants more land$/);
  g.tempers = { BRA: ["guardian", "friends"] };
  assert.match(placeWeight(g, geo, "BRA").fronts[0].why, /^held: Guardian, it holds unless the enemy stands on its own land/);
  g.tempers = { BRA: ["revanchist", "restore"] };
  assert.equal(placeWeight(g, geo, "BRA").fronts[0].posture, "hold", "a Revanchist off its own land keeps the untempered bar of 3");
});

test("tempers in the answers: terms, calls and treaties each carry the temper's part", () => {
  const g = grown(game("s9", { wars: [{ ...war("BRA", "PER"), won: { BRA: 6 } }] }), geoOf(game("s9")), { BRA: ["guardian", "friends"] }), geo = geoOf(g);
  g.held = { "PER-2": { by: "BRA", of: "PER", since: "2027-01-01", worth: 2, map: "PER" } };
  const t = temperTerms(g, geo, "BRA", "PER");
  assert.equal(t[0].k, "tribute", "a Guardian asks tribute first");
  assert.equal(t.why, "Guardian: asks tribute first");
  g.tempers = {};
  assert.deepEqual(temperTerms(g, geo, "BRA", "PER"), ruleTerms(g, geo, "BRA", "PER"), "untempered: the rules' own ask");
  const h = grown(game("s10", { wars: [war("BOL", "CHL", "BOL")], treaties: [{ pair: "BRA|CHL", kind: "defence", since: "2020-01-01" }] }), geoOf(game("s10")), { BRA: ["guardian", "friends"] });
  assert.ok(callAnswer(h, geoOf(h), "CHL", "BRA", "BOL").parts.some(([l, n]) => l === "Guardian: stands by its word" && n === 1));
  h.tempers = { BRA: ["merchant", "trade"] };
  assert.ok(callAnswer(h, geoOf(h), "CHL", "BRA", "BOL").parts.some(([l, n]) => l === "Merchant: slow to answer" && n === -1));
  assert.ok(treatyAnswer(h, "ARG", "BRA", "trade", () => 4).parts.some(([l, n]) => l === "Merchant: trade first" && n === 1), "the side asked");
  assert.ok(!treatyAnswer(h, "BRA", "ARG", "trade", () => 4).parts.some(([l]) => /Merchant/.test(l)), "not the asker");
});

test("the prompt and the country card: projects, tempers near the player, the card's line", () => {
  const g = grown(game("s11"), geoOf(game("s11")), { BRA: ["revanchist", "restore"] }), geo = geoOf(g);
  g.ledgers.PER.running = [{ kind: "fort", id: "PER-1", from: monthOf(g.date), due: monthOf(g.date) + 9, to: 1 }];
  const facts = worldFacts(g, geo, ["BRA", "CHL"]).join("\n");
  assert.match(facts, /- Projects of the player's country \(coin 10 of 20; .*\): a fort in PER-1 PER-1, due 2027-09/);
  assert.match(facts, /- Tempers of the countries near the player .*: BRA Revanchist \(land that was its own\), aim What was ours/);
  assert.deepEqual(temperView(g, geo, "BRA", (c, aim) => aimView(g, geo, c, aim)).line, "Temper: Revanchist. Aim: What was ours, 0 of 0.");
  assert.equal(temperView(g, geo, "PER"), null);
});

test("saves keep growth, tempers, BUILD orders and the year's record, and drop what does not fit", () => {
  const g = grown(game("s12"), geoOf(game("s12")), { BRA: ["revanchist", "restore"], ZZZ: ["guardian", "peace"], CHL: ["nobody", "peace"] }), geo = geoOf(g);
  Object.assign(g, { rules: 13, orders: [{ text: "a fort", verb: "BUILD", target: "PER-1", detail: "fort" }, { text: "a navy", verb: "BUILD", target: "PER", detail: "fleet" }, { text: "bad", verb: "BUILD", target: "PER", detail: "fort" }],
    grown: "2027-01", age: { start: "2026-12-01", years: 25 }, mandates: [0, 1, 9], rank: { year: 2027, rank: 2, of: 5, total: 30, parts: [["land", 6]], lean: { on: true, why: "ranked 2 among nations", pact: 2, fear: 1 } }, fall: true });
  g.dev["XXX-1"] = { works: 1, forts: 0 };
  const isProvince = (id) => !!P[id], isCountry = (c) => !!NAMES[c];
  const s = checkSave(JSON.parse(JSON.stringify(g)), isProvince, isCountry);
  assert.equal(s.rules, 15);
  assert.deepEqual(s.tempers, { BRA: ["revanchist", "restore"] });
  assert.equal(s.dev["XXX-1"], undefined);
  assert.deepEqual(s.ledgers.PER, g.ledgers.PER);
  assert.deepEqual(s.orders.map((o) => o.detail), ["fort", "fleet"]);
  assert.deepEqual(s.mandates, [0, 1]);
  assert.equal(s.rank.year, 2027);
  assert.equal(s.rank.lean.on, true);
  assert.equal(s.fall, undefined, "on");
  const f = checkSave(JSON.parse(JSON.stringify({ ...g, age: { from: "2026-12-01", years: 10 }, fall: false, ranked: { table: [["PER", 9, 1], ["ZZZ", 3, 2]], parts: { PER: [["land", 6]] } }, years: { PER: { income: 2, upkeep: 1, net: 1, parts: [["works", 2]] } }, build: { kind: "fort", id: "PER-1", text: "a fort" } })), isProvince, isCountry);
  assert.deepEqual([f.age, f.fall, f.ranked.table, f.years.PER.net, f.build], [{ start: "2026-12-01", years: 10 }, false, [["PER", 9, 1]], 1, { kind: "fort", id: "PER-1", text: "a fort" }], "the screen's age.from is read as its start");
  const old = checkSave(JSON.parse(JSON.stringify(game("s13", { rules: 13 }))), isProvince, isCountry);
  assert.equal(old.dev, undefined, "a rules-13 save gets its growth on its first turn");
});

// ---- the owner's tuning (rules 14): rarer falls that pause the ambition, a golden age of works and might, forts after the ceiling ----
test("forts count after the ceiling of 75: a fort always lowers the chance shown", async () => {
  const { chanceOf, checkLine, check, replays } = await import("../src/story/check.js");
  const p = { skill: 9, difficulty: 2, parts: [["its generals", 6], ["fortified", -10, "after"]] };
  assert.equal(chanceOf(p).chance, 65, "held at 75, then the fort");
  assert.equal(chanceOf({ ...p, parts: [["its generals", 6]] }).chance, 75);
  assert.equal(chanceOf({ skill: 1, difficulty: 9, parts: [["fortified", -15, "after"]] }).chance, 10, "never below 10");
  const beat = check("s", { ...p, turn: 1, mission: "m" });
  assert.ok(replays("s", beat));
  assert.match(checkLine(beat, "might"), /fortified -10: chance 65/);
  const might = { ...MIGHT, BRA: 10 }, g = grown(game("s20", { wars: [war("BRA", "PER")] }), geoOf(game("s20"), might)), geo = geoOf(g, might);
  const top = attackPlan(g, geo, "BRA", "PER-1").chance;
  g.dev = { ...g.dev, "PER-1": { works: 2, forts: 1 } };
  assert.equal(top, 75);
  assert.equal(attackPlan(g, geo, "BRA", "PER-1").chance, 70);
});

test("a fall comes after three rejected year-ends, and the ambition waits rather than fails", async () => {
  const { fallCheck, fallLine, FALL } = await import("../src/story/score.js");
  assert.equal(FALL.years, 3);
  assert.equal(fallCheck([0, 0], true, "nation").falls, false);
  const f = fallCheck([0, 0, 0], true, "nation");
  assert.equal(f.falls, true);
  assert.equal(f.then.ambition, "paused");
  assert.match(fallLine("Peru", "nation"), /the time the ambition has been held starts again/);
});

test("a golden age counts works grown and might above the table, with its parts", async () => {
  const { chooseAmbition, progress, GOLDEN, ambitionLines } = await import("../src/story/ambitions.js");
  const g = grown(game("s21"), geoOf(game("s21"))), geo = geoOf(g);
  assert.ok(chooseAmbition(g, geo, "golden"));
  assert.equal(g.goal.need, GOLDEN.need);
  g.dev = { ...g.dev, "PER-2": { works: 3, forts: 0 } }; // works 2 -> 5: grown by half, so "its works" +1
  g.ledgers.PER = { ...g.ledgers.PER, army: 1 };
  const p = progress(g, geo);
  assert.deepEqual(p.parts, [["works grown", 3], ["might above the table", 2]]);
  assert.equal(p.have, 5);
  assert.match(ambitionLines(g, geo)[0], /now 5 of 12: works grown 3, might above the table 2/);
  const old = grown(game("s22"), geoOf(game("s22")));
  old.goal = { id: "golden", since: old.date, mark: old.date, base: 2, need: 3 };
  assert.equal(progress(old, geoOf(old)).need, 12, "a golden age chosen under rules 13 counts from today, to the new need");
});
