// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo's screen for story rules 14 (capo-improve.md 1.3 to 1.5, mock-up 3; site/capogrow.js): the province card's tracks and
// Build, the country card, the top bar's rank and age, and the reckoning at the end of an age, against a game shaped as lane A
// is expected to keep rules 14, and against a game before it (nothing new shows).
import { test } from "node:test";
import assert from "node:assert/strict";
import { newWorldGame } from "../src/story/turn.js";
import { newLedger, slotsFor } from "../src/story/develop.js";
import { AGE_CHOICES, WORDS, ageNow, ageOf, ageReckoning, buildOrder, countryBuild, countryCard, fallOn, mightCap, provinceGrowth, r14, rankChip, setAge, setFall, temperWords } from "../site/capogrow.js";

const owners = { "POL-1": "POL", "POL-2": "POL", "POL-3": "POL", "RUS-1": "RUS", "RUS-2": "RUS" };
const geo = { owner: (id) => owners[id], holds: (c) => Object.values(owners).filter((o) => o === c).length };
const R = r14();
// Poland in March 2027, a fort level 2 being built in POL-1 since November (due August), 9 coin
const game = (extra = {}) => ({
  ...newWorldGame("POL", "nation", "s1"), date: "2027-03-14", turn: 14,
  dev: { "POL-1": { works: 2, forts: 1 }, "POL-2": { works: 0, forts: 0 }, "RUS-1": { works: 3, forts: 2 } },
  ledgers: { POL: { ...newLedger(4), coin: 9, running: [{ kind: "fort", id: "POL-1", from: 2026 * 12 + 10, due: 2026 * 12 + 10 + 9, to: 2 }] }, RUS: newLedger(6) },
  tempers: { RUS: ["revanchist", "friends"] },
  ranked: { table: [["RUS", 40, 1], ["POL", 31, 2], ["BLR", 12, 3]], parts: { POL: [["land", 9], ["works", 2]] } },
  years: { POL: { sum: { income: 3, upkeep: 1, net: 2, parts: [["works", 3], ["wars", -1]] }, coin: 9, step: 2 } },
  ...extra,
});

test("before story rules 14 the province card, the country card and the rank show nothing new", () => {
  const g = newWorldGame("POL", "nation", "s1");
  assert.equal(provinceGrowth(g, geo, "POL-1", R), null);
  assert.equal(countryBuild(g, geo, R), null);
  const c = countryCard(g, geo, "RUS", R, { base: 5, parts: [], might: 5 });
  assert.deepEqual([c.temper, c.cap, c.standing, c.year], ["", null, "", ""]);
  // the age is the page's own, so the top bar shows the years left from the first day, 25 by default
  assert.deepEqual(rankChip(g, R).text, "25 years left");
});

test("the province card: works and forts, what is being built with the months left, and Build with cost and months", () => {
  const p = provinceGrowth(game(), geo, "POL-1", R);
  assert.deepEqual([p.works, p.forts, p.fort], [2, 1, -5]);
  assert.deepEqual(p.building, [{ kind: "fort", to: 2, left: 5, months: 9 }], "five months left of nine, as the mock-up");
  const [works, fort] = p.choices;
  assert.deepEqual([works.kind, works.to, works.coin, works.months], ["works", 3, 2, 12]);
  // one slot with three provinces, and the fort already fills it
  assert.equal(slotsFor(3), 1);
  assert.equal(works.ok, false); assert.match(works.why, /already under way/);
  assert.equal(fort.ok, false); assert.equal(fort.why, "after this one");
  assert.deepEqual([p.slots, p.coin, p.word], [{ used: 1, of: 1 }, 9, "sound"]);
  // the button's words, as the mock-up: "Works to 3 · 2 coin · 12 months", "Fort to 3 · after this one"
  assert.equal(WORDS.choice({ ...works, ok: true }), "Works to 3 · 2 coin · 12 months");
  assert.equal(WORDS.choice({ ...fort, to: 3 }), "Fort to 3 · after this one");
  assert.equal(WORDS.building(p.building[0]), "Being built: a fort, level 2. 5 months left of 9.");
  assert.equal(`${WORDS.pips(2)} ${WORDS.level(2)}`, "●●○ 2 of 3");
});

test("Build is open on a free slot, counts this turn's orders as begun, and is never offered on land not the player's", () => {
  const g = game({ ledgers: { POL: { ...newLedger(4), coin: 9, running: [] } } });
  let p = provinceGrowth(g, geo, "POL-2", R);
  assert.deepEqual(p.choices.map((c) => [c.kind, c.to, c.ok]), [["works", 1, true], ["fort", 1, true]]);
  g.orders = [buildOrder(g, "fort", "POL-2", "Mazovia")];
  assert.deepEqual(g.orders[0], { text: "Begin a fort in Mazovia.", verb: "BUILD", target: "POL-2", detail: "fort" });
  p = provinceGrowth(g, geo, "POL-2", R);
  assert.deepEqual(p.choices.map((c) => [c.kind, c.ok, c.why]), [["works", false, "1 project already under way"], ["fort", false, "ordered"]]);
  assert.equal(p.coin, 7, "the order's two coin are spent on the card before the turn");
  assert.deepEqual(provinceGrowth(g, geo, "RUS-1", R).choices, [], "a rival's province shows its tracks and no Build");
  assert.equal(provinceGrowth(g, geo, "POL-2", R, { holder: "RUS" }).choices.length, 0, "land held by the enemy is not built on");
  assert.equal(provinceGrowth({ ...g, mode: "citizen" }, geo, "POL-2", R).choices.length, 0);
});

test("the country's own projects: the army and a fleet, and what the council would choose", () => {
  const g = game({ ledgers: { POL: { ...newLedger(4), coin: 9, running: [], army: 1 } } });
  const b = countryBuild(g, geo, R, { coastal: true, might: 5, mine: [{ id: "POL-1", border: true }, { id: "POL-2" }] });
  assert.deepEqual(b.choices.map((c) => [c.kind, c.to, c.coin, c.months, c.ok]), [["army", 2, 4, 12, true], ["fleet", 1, 3, 12, true]]);
  assert.deepEqual(b.council, { kind: "works", id: "POL-1" }, "at peace the council builds works where they stand highest");
  assert.equal(countryBuild(g, geo, R, { coastal: false }).choices[1].why, "a fleet needs a coast");
  assert.deepEqual(buildOrder(g, "army"), { text: "Begin raising the army.", verb: "BUILD", target: "POL", detail: "army" });
});

test("the country card: temper and aim, might with the cap, the standing and the year's sum", () => {
  const g = game({ treaties: [{ pair: "RUS|BLR", kind: "defence" }, { pair: "RUS|KAZ", kind: "alliance" }] });
  assert.equal(temperWords(g, geo, "RUS", R), "Temper: Revanchist. Aim: A ring of friends, 2 of 3.");
  assert.equal(temperWords(g, geo, "RUS", R, () => ({ have: 1, need: 4 })), "Temper: Revanchist. Aim: A ring of friends, 1 of 4.", "lane A's own count wins");
  assert.equal(temperWords(game({ tempers: { RUS: ["revanchist", "restore"] } }), geo, "RUS", R), "Temper: Revanchist. Aim: What was ours.", "an aim the page cannot count shows no count");
  const s = { base: 9, parts: [["army raised", 1], ["weary of war", -1]], might: 9 };
  const rus = countryCard(g, geo, "RUS", R, s, { line: () => "might 9" });
  assert.deepEqual([rus.strength, rus.cap.words, rus.standing, rus.year], ["might 9", "+1 above the table, +2 at most", "1st among nations this year", ""]);
  const pol = countryCard(g, geo, "POL", R, { base: 5, parts: [], might: 5 });
  assert.equal(pol.standing, "2nd among nations this year");
  assert.equal(pol.year, "the year's sum: works +3, wars -1: +2; coin 9, treasury sound");
  assert.deepEqual(pol.parts, [["land", 9], ["works", 2]]);
  assert.equal(mightCap({ parts: [["army raised", 2]] }).words, "+2 above the table, +2 at most");
});

test("the top bar: the rank among nations and the age's years left", () => {
  const g = game({ age: { years: 25, from: "2026-12-01" } });
  assert.deepEqual(rankChip(g, R), { text: "Ranked 2 of 3 among nations · 24 years left", short: "2 of 3 · 24y", title: "Ranked 2 of 3 among nations, counted at the year's end. The age ends in 2051, 24 years from now.", over: false });
  setAge(g, null);
  assert.equal(rankChip(g, R).text, "Ranked 2 of 3 among nations", "with no end, the rank alone");
});

test("the settings: the age's length from the four choices, and the fall switch, on by default", () => {
  const g = game();
  assert.deepEqual(AGE_CHOICES, [[10, "10 years"], [25, "25 years"], [50, "50 years"], [null, "No end"]]);
  assert.equal(ageOf(g).years, 25);
  assert.equal(setAge(g, 10), true); assert.equal(ageOf(g).years, 10);
  assert.equal(setAge(g, 7), false); assert.equal(ageOf(g).years, 10);
  assert.equal(fallOn(g), true); setFall(g, false); assert.equal(fallOn(g), false);
});

test("the end of an age: reckoned on the turn that crosses it, with the standing table and the ambition's grade", () => {
  const g = game({ age: { years: 10, from: "2017-03-01" }, date: "2027-04-01", goal: { id: "friends", since: "2023-01-01", at: 2024 * 12, need: 3 }, done: [{ id: "grow", said: "Hold 9 provinces", date: "2022-05-01", grade: "gold" }] });
  assert.equal(ageNow(g, "2027-02-01").reckon, true, "the turn that crosses the end reckons");
  assert.equal(ageNow(g, "2027-03-05").reckon, false, "a later turn does not");
  assert.equal(rankChip(g, R).short, "2 of 3 · Age over");
  const e = ageReckoning(g, R);
  assert.deepEqual([e.from, e.to, e.years, e.over, e.of], ["2017-03-01", "2027-03-01", 10, true, 3]);
  assert.deepEqual(e.rows.map((r) => [r.code, r.rank, r.me]), [["RUS", 1, false], ["POL", 2, true], ["BLR", 3, false]]);
  assert.deepEqual(e.ambition.met, [{ title: "A greater country", said: "Hold 9 provinces", date: "2022-05-01", grade: "gold" }]);
  assert.deepEqual(e.ambition.now, { title: "A ring of friends", words: "held 3 of 3 years", grade: "gold", met: true }, "met inside six years of choosing");
  assert.equal(ageReckoning(game({ ranked: { table: Array.from({ length: 14 }, (_, i) => [i === 12 ? "POL" : `C${i}`, 99 - i, i + 1]) } }), R).rows.length, 11, "the top ten and the player's own row");
});
