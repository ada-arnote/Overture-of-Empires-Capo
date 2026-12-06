// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo's screen for story rules 14 (capo-improve.md 1.3 to 1.5, mock-up 3; site/capogrow.js): the province card's tracks and
// Build, the country card, the top bar's rank and age, and the reckoning at the end of an age, against a game shaped as rules 14
// keeps it (rules14-api.md, "After the merge"), in lane C's words (buildwords.js), and against a game before it (nothing new shows).
import { test } from "node:test";
import assert from "node:assert/strict";
import { newWorldGame } from "../src/story/turn.js";
import { newLedger, slotsFor } from "../src/story/develop.js";
import { AGE_CHOICES, WORDS, ageNow, ageOf, ageReckoning, buildOrder, countryBuild, countryCard, fallOn, mightCap, provinceGrowth, r14, rankChip, setAge, setFall, temperWords, yearFrom } from "../site/capogrow.js";

const owners = { "POL-1": "POL", "POL-2": "POL", "POL-3": "POL", "RUS-1": "RUS", "RUS-2": "RUS" };
const NAMES = { POL: "Poland", RUS: "Russia", BLR: "Belarus" }, PLACES = { "POL-1": "Lublin", "POL-2": "Mazovia", "POL-3": "Silesia", "RUS-1": "Smolensk", "RUS-2": "Pskov" };
const geo = { all: Object.keys(owners), owner: (id) => owners[id], holds: (c) => Object.values(owners).filter((o) => o === c).length, name: (c) => NAMES[c] || c, place: (id) => ({ name: PLACES[id], country: owners[id] }), neighbours: () => [], home: (c) => `${c}-1` };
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
  assert.deepEqual(p.building, [{ kind: "fort", id: "POL-1", to: 2, due: 2026 * 12 + 19, left: 5, months: 9 }], "five months left of nine, as the mock-up");
  const [works, fort] = p.choices;
  assert.deepEqual([works.kind, works.to, works.coin, works.months], ["works", 3, 2, 12]);
  // one slot with three provinces, and the fort already fills it
  assert.equal(slotsFor(3), 1);
  assert.equal(works.ok, false); assert.match(works.why, /already under way/);
  assert.equal(fort.ok, false); assert.equal(fort.why, "after this one");
  assert.deepEqual([p.slots, p.coin, p.word], [{ used: 1, of: 1 }, 9, "sound"]);
  // the button's words, as the mock-up, in the era's words (buildwords.js projectName): today's works are roads, rail and ports
  const g = game();
  assert.equal(WORDS.choice(g, { ...works, ok: true }), "Roads, rail and ports to 3 · 2 coin · 12 months");
  assert.equal(WORDS.choice(g, { ...fort, to: 3 }), "Fortifications to 3 · after this one");
  assert.equal(WORDS.building(g, geo, p.building[0]), "Fortifications at Lublin; done in August 2027 (to 2). 5 months left of 9.");
  assert.equal(WORDS.slots(g, p.slots, p.coin), "Projects running: 1 of 1. The treasury is sound: 9 coin of 20.");
  // in 912 the same fort is walls
  assert.equal(WORDS.choice({ ...g, date: "0912-03-01" }, { ...fort, to: 3 }), "Walls to 3 · after this one");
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
  assert.equal(temperWords(g, geo, "RUS", R, () => ({ have: 1, need: 4 })), "Temper: Revanchist. Aim: A ring of friends, 1 of 4.", "the rules' own count (rivals.js aimView) wins");
  assert.equal(temperWords({ ...g, date: "0912-03-01" }, geo, "RUS", R), "Temper: Bent on what was lost. Aim: A ring of friends, 2 of 3.", "before the papers, the temper in plain words");
  assert.equal(temperWords(game({ tempers: { RUS: ["revanchist", "restore"] } }), geo, "RUS", R), "Temper: Revanchist. Aim: What was ours.", "an aim the page cannot count shows no count");
  const s = { base: 9, parts: [["army raised", 1], ["weary of war", -1]], might: 9 };
  const rus = countryCard(g, geo, "RUS", R, s, { line: () => "might 9" });
  assert.deepEqual([rus.strength, rus.cap.words, rus.standing, rus.year], ["might 9", "The strength of Russia stands 1 above its table, from an army raised +1. It may rise 1 more.", "Russia ranks first of 3 among nations, with a standing of 40.", ""]);
  const pol = countryCard(g, geo, "POL", R, { base: 5, parts: [], might: 5 });
  assert.equal(pol.standing, "Poland ranks second of 3 among nations, with a standing of 31: land +9, works +2.");
  assert.match(pol.year, /^The year's (accounts|sum) for Poland: its works \+3, its wars -1: \+2 in all; the treasury stands sound, at 9 coin\.$/);
  assert.deepEqual(pol.parts, [["land", 9], ["works", 2]]);
  assert.equal(mightCap(g, geo, "POL", { parts: [["army raised", 2]] }).words, "The strength of Poland stands 2 above its table, from an army raised +2. That is the most it may rise by building.");
  assert.equal(mightCap(g, geo, "POL", { parts: [["weary of war", -1]] }), null);
});

test("rules 14's g.years reads as the year's sum, with the ledger's coin", () => {
  const g = game({ years: { POL: { income: 3, upkeep: 1, net: 2, parts: [["works", 3], ["wars", -1]] }, RUS: { income: 4, upkeep: 0, net: 4 } } });
  assert.deepEqual(yearFrom(g, "POL"), { sum: { income: 3, upkeep: 1, net: 2, parts: [["works", 3], ["wars", -1]] }, coin: 9, step: 2 });
  assert.deepEqual(yearFrom(g, "RUS").sum.parts, [["income", 4]], "another country's year, kept without its parts");
  assert.equal(yearFrom(g, "BLR"), null);
});

test("the top bar: the rank among nations and the age's years left", () => {
  const g = game({ age: { start: "2026-12-01", years: 25 } });
  assert.deepEqual(rankChip(g, R), { text: "Ranked 2 of 3 among nations · 24 years left", short: "2 of 3 · 24y", title: "Ranked 2 of 3 among nations, counted at the year's end. The age ends in 2051, 24 years from now.", over: false });
  assert.equal(rankChip({ ...g, date: "0912-03-01", age: { start: "0900-01-01", years: 25 } }, R).text, "Second of 3 realms · 12 years left", "before the papers");
  assert.equal(rankChip(game({ age: { start: "2026-12-01", years: 25 }, rank: { year: 2026, rank: 50, of: 250, total: 59 } }), R).short, "50 of 250 · 24y", "the player's own count (g.rank), not the rows the table keeps");
  assert.equal(rankChip(game({ age: { years: 25, from: "2026-12-01" } }), R).text, "Ranked 2 of 3 among nations · 24 years left", "an older screen's from is read as the start");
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
  assert.equal(g.fall, false, "lane B's own switch: g.fall false when off"); setFall(g, true); assert.equal("fall" in g, false, "and absent when on");
});

test("the end of an age: reckoned on the turn that crosses it, with the standing table and the ambition's grade", () => {
  const g = game({ age: { years: 10, from: "2017-03-01" }, date: "2027-04-01", goal: { id: "friends", since: "2023-01-01", at: 2024 * 12, need: 3 }, done: [{ id: "grow", said: "Hold 9 provinces", date: "2022-05-01", grade: "gold" }] });
  assert.equal(ageNow(g, "2027-02-01").reckon, true, "the turn that crosses the end reckons");
  assert.equal(ageNow(g, "2027-03-05").reckon, false, "a later turn does not");
  assert.equal(rankChip(g, R).short, "2 of 3 · Age over");
  const e = ageReckoning(g, R, geo);
  assert.deepEqual([e.from, e.to, e.years, e.over, e.of], ["2017-03-01", "2027-03-01", 10, true, 3]);
  assert.deepEqual(e.rows.map((r) => [r.code, r.rank, r.me]), [["RUS", 1, false], ["POL", 2, true], ["BLR", 3, false]]);
  assert.deepEqual(e.ambition.met, [{ title: "A greater country", said: "Hold 9 provinces", date: "2022-05-01", grade: "gold", line: "A greater country: met, with gold." }]);
  assert.deepEqual(e.ambition.now, { title: "A ring of friends", words: "held 3 of 3 years", grade: "gold", met: true, line: "A ring of friends: met, with gold." }, "met inside six years of choosing");
  assert.equal(e.standing, "Poland ranks second of 3 among nations, with a standing of 31: land +9, works +2.");
  assert.match(e.words.head, /^The (reckoning of the age|age is over)$/);
  assert.match(e.words.text, /Poland (ranks second of 3 among nations|second of 3 nations)/);
  assert.match(e.words.text, /A greater country \(gold\)/);
  assert.equal(ageReckoning(game({ ranked: { table: Array.from({ length: 14 }, (_, i) => [i === 12 ? "POL" : `C${i}`, 99 - i, i + 1]) } }), R).rows.length, 11, "the top ten and the player's own row");
});
