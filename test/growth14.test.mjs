// SPDX-License-Identifier: AGPL-3.0-or-later
// Groundwork for story rules 14 (ruling 182): development, tempers and the standing, as data and pure functions.
// Nothing here is wired into a turn yet; these tests hold the numbers the plan names (capo-improve.md 1.3 to 1.5).
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEV, PROJECTS, afterYear, canBuild, coinOf, coinStep, dueProjects, fortChance, mightParts, sacked, slotsFor, startDev, yearSum } from "../src/story/develop.js";
import { AIMS, TEMPERS, TEMPER_IDS, dealTempers, keepTempers, nextBuild, temperLine, temperPart, temperedOf } from "../src/story/tempers.js";
import { AGE, ageEnd, ageOver, falls, fallOf, holdState, holdWords, leaning, ranks, standing } from "../src/story/score.js";
import { AMBITIONS } from "../src/story/ambitions.js";

test("develop: tracks start from the capital and the cities, and projects cost what the plan says", () => {
  assert.deepEqual(startDev({ capital: true }), { works: 2, forts: 0 });
  assert.deepEqual(startDev({ ranked: true, might: 7 }), { works: 2, forts: 0 });
  assert.deepEqual(startDev({ capital: true, might: 9 }), { works: 3, forts: 0 });
  assert.deepEqual(startDev(), { works: 0, forts: 0 });
  assert.deepEqual([PROJECTS.works.coin, PROJECTS.works.months, PROJECTS.fort.coin, PROJECTS.fort.months, PROJECTS.army.coin, PROJECTS.fleet.coin], [2, 12, 2, 9, 4, 3]);
  assert.deepEqual([slotsFor(5), slotsFor(12), slotsFor(29), slotsFor(30)], [1, 2, 2, 3]);
  assert.deepEqual([0, 3, 4, 15, 16, 20].map(coinStep), [0, 0, 1, 3, 4, 4]);
  for (let s = 0; s <= 4; s++) assert.equal(coinStep(coinOf(s)), s, "an older game's coin reads as the word it had");
});

test("develop: the year's sum is income less upkeep, with each part named; coin stays 0 to 20", () => {
  const sum = yearSum({ works: 7, trade: 1, army: 1, wars: 1 });
  assert.deepEqual(sum, { income: 3, upkeep: 2, net: 1, parts: [["works", 2], ["trade treaties", 1], ["the army above its table", -1], ["wars", -1]] });
  assert.equal(yearSum({ works: 6, held: 3 }).income, 1, "a held province pays nothing");
  assert.equal(afterYear(19, { net: 4 }), DEV.coin);
  assert.equal(afterYear(1, { net: -4 }), 0);
});

test("develop: a project needs a slot, the coin and room on its track; it is done in its months", () => {
  assert.equal(canBuild("fort", { coin: 5, provinces: 4, id: "P-1" }, { works: 0, forts: 1 }, 100).project.due, 109);
  assert.match(canBuild("fort", { coin: 1, provinces: 4, id: "P-1" }, { works: 0, forts: 0 }).why, /costs 2 coin/);
  assert.match(canBuild("works", { coin: 9, provinces: 4, running: [{ kind: "army" }], id: "P-1" }, { works: 0, forts: 0 }).why, /already under way/);
  assert.match(canBuild("works", { coin: 9, provinces: 4, id: "P-1" }, { works: 3, forts: 0 }).why, /the most/);
  assert.match(canBuild("works", { coin: 9, provinces: 4 }).why, /needs a province/);
  assert.equal(canBuild("army", { coin: 9, provinces: 4, army: 1 }).ok, true);
  assert.equal(canBuild("army", { coin: 9, provinces: 4, army: 2 }).ok, false, "the army rises 2 at most");
  assert.equal(canBuild("fleet", { coin: 9, provinces: 4, coastal: true, might: 4 }).ok, true);
  assert.equal(canBuild("fleet", { coin: 9, provinces: 4, coastal: true, might: 6 }).ok, false);
  assert.equal(canBuild("fleet", { coin: 9, provinces: 4, coastal: false, might: 3 }).ok, false);
  const d = dueProjects([{ kind: "fort", due: 10 }, { kind: "army", due: 12 }], 11);
  assert.deepEqual([d.done.length, d.running.length], [1, 1]);
  assert.deepEqual([fortChance(0), fortChance(2), fortChance(9)], [0, -10, -15]);
  assert.deepEqual(mightParts({ army: 2, works: 9, worksStart: 6 }), [["army raised", 2]], "2 above the table at most");
  assert.deepEqual(mightParts({ army: 1, works: 9, worksStart: 6 }), [["army raised", 1], ["its works", 1]]);
  assert.deepEqual(mightParts({ works: 8, worksStart: 6 }), []);
  assert.equal(sacked({ works: 0, forts: 1 }).works, 0);
});

test("tempers: six rows, dealt from the seed the same every time, authored rows kept, named parts only", () => {
  assert.deepEqual(TEMPER_IDS, ["expansionist", "revanchist", "guardian", "merchant", "opportunist", "isolationist"]);
  for (const a of AIMS) assert.ok(AMBITIONS[a], `aim ${a} is an ambition`);
  for (const t of Object.values(TEMPERS)) assert.deepEqual([...t.builds].sort(), Object.keys(PROJECTS).sort());
  const codes = ["AAA", "BBB", "CCC", "DDD", "EEE", "FFF", "GGG", "HHH"], a = dealTempers("s1", codes), b = dealTempers("s1", codes);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, dealTempers("s2", codes));
  assert.ok(new Set(Object.values(a).map(([t]) => t)).size >= 3, "a spread of tempers");
  assert.deepEqual(dealTempers("s1", ["RUS"], { RUS: ["revanchist", "restore"] }).RUS, ["revanchist", "restore"]);
  assert.deepEqual(keepTempers({ RUS: ["revanchist", "restore"], XXX: ["guardian", "grow"], POL: ["brave", "grow"] }, (c) => c !== "XXX"), { RUS: ["revanchist", "restore"] });
  assert.deepEqual(temperPart("revanchist", "land", { own: true }), ["Revanchist: land that was its own", 1]);
  assert.equal(temperPart("revanchist", "land", { own: false }), null);
  assert.deepEqual(temperPart("guardian", "call"), ["Guardian: stands by its word", 1]);
  assert.equal(nextBuild("merchant", ["fort", "works"]), "works");
  assert.equal(temperLine("revanchist", "What was ours", 2, 4), "Temper: Revanchist. Aim: What was ours, 2 of 4.");
  const might = { A: 9, B: 8, C: 1, P: 10 };
  assert.deepEqual(temperedOf(["A", "B", "C", "P"], (c) => might[c], "P", ["C"]), ["A", "B", "C"]);
});

test("score: a standing from what the rules keep, ranks, the age, held ambitions, leaning and a fall", () => {
  const s = standing({ land: 4, works: 3, treaties: 2, kept: 1, broken: 1, won: 1, gauges: [3, 2, 1] });
  assert.equal(s.total, 12 + 3 + 4 + 2 - 3 + 4);
  assert.deepEqual(ranks({ B: 5, A: 5, C: 9 }), [["C", 9, 1], ["A", 5, 2], ["B", 5, 2]]);
  assert.equal(AGE.years, 25);
  assert.equal(ageEnd("2026-12-04"), "2051-12-04");
  assert.equal(ageEnd("2028-02-29", 10), "2038-02-28");
  assert.equal(ageEnd("2026-12-04", null), null);
  assert.equal(ageOver("2026-12-04", 10, "2036-12-04"), true);
  assert.equal(ageOver("2026-12-04", null, "2999-01-01"), false);
  // "A ring of friends" in five quarterly turns no longer counts: three treaties in year one are held, not met
  const since = 0;
  assert.deepEqual(holdState("friends", since, 6, 15), { held: 9, need: 36, met: false, grade: null });
  assert.equal(holdWords(holdState("friends", since, 6, 15)), "held 0 of 3 years");
  assert.equal(holdState("friends", since, 6, 42).met, true);
  assert.equal(holdState("friends", since, 6, 42).grade, "gold");
  assert.equal(holdState("grow", since, 0, 30).met, false, "never inside three years of choosing");
  assert.equal(holdState("grow", since, 100, 112).grade, "silver");
  assert.equal(holdState("friends", since, null, 99).met, false);
  assert.deepEqual(leaning({ rank: 2 }), { on: true, why: "ranked 2 among nations", pact: 2, fear: 1 });
  assert.equal(leaning({ rank: 9, land: 8, landStart: 6 }).why, "its land has grown by a third");
  assert.equal(leaning({ rank: 9, land: 7, landStart: 6 }).on, false);
  assert.equal(falls([2, 0, 0]), false, "owner, rarer falls: three year-ends, not two");
  assert.equal(falls([2, 0, 0, 0]), true);
  assert.equal(falls([0, 1, 0]), false);
  assert.equal(falls([0, 0, 0], false), false, "the setting turns it off");
  assert.deepEqual(fallOf("leader"), { citizen: true });
});
