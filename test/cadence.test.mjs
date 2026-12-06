// SPDX-License-Identifier: AGPL-3.0-or-later
// Cards by the calendar month (ruling 181 point 4, story rules 12): the length of a turn does not change how often
// event cards come. A week inside one month draws none; each month a turn enters gives one draw; a turn earns two
// cards at most, the second owed to the next; follow-ups and rests are counted in months.
import { test } from "node:test";
import assert from "node:assert/strict";
import { closeTurn, newWorldGame } from "../src/story/turn.js";
import { DECK, EVENT, answerCard, choicesOf, drawCard, fxWords, keepEvents, monthOf, monthsIn } from "../src/story/events.js";
import { rulesCouncil } from "../src/story/lives.js";
import { seatsFor } from "../src/story/talk.js";

// the small world of the depth tests: Peru beside Chile, Bolivia and Brazil
const P = { "PER-1": { name: "Tacna", country: "PER" }, "PER-2": { name: "Lima", country: "PER" }, "PER-3": { name: "Cusco", country: "PER" }, "CHL-1": { name: "Arica", country: "CHL" }, "CHL-2": { name: "Iquique", country: "CHL" }, "BOL-1": { name: "La Paz", country: "BOL" }, "BOL-2": { name: "Oruro", country: "BOL" }, "BRA-1": { name: "Acre", country: "BRA" }, "BRA-2": { name: "Manaus", country: "BRA" } };
const NB = { "PER-1": ["PER-2", "CHL-1", "BOL-1", "BRA-1"], "PER-2": ["PER-1", "PER-3"], "PER-3": ["PER-2"], "CHL-1": ["PER-1", "CHL-2", "BOL-1"], "CHL-2": ["CHL-1"], "BOL-1": ["PER-1", "CHL-1", "BRA-1", "BOL-2"], "BOL-2": ["BOL-1"], "BRA-1": ["PER-1", "BOL-1", "BRA-2"], "BRA-2": ["BRA-1"] };
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil" }, MIGHT = { PER: 3, CHL: 4, BOL: 2, BRA: 6 };
const known = (c) => !!NAMES[c], isProvince = (id) => !!P[id];
const geoOf = (g) => {
  const owner = (id) => g.owners[id] || P[id].country;
  return { name: (c) => NAMES[c] || c, place: (id) => P[id], find: (s) => (P[s] ? s : null), owner, neighbours: (id) => NB[id], across: () => [], coastal: () => false, all: Object.keys(P), home: (c) => `${c}-2`,
    holds: (c) => Object.keys(P).filter((id) => owner(id) === c).length, known, hasCoast: () => false, might: (c) => MIGHT[c] };
};
const game = (seed) => { const g = { ...newWorldGame("PER", "nation", seed), treaties: [{ pair: "BRA|PER", kind: "trade", since: "2026-12-01" }] }; g.council = { seats: rulesCouncil(g, seatsFor(g)), trusted: null, former: [] }; return g; };
const stopOf = (iso, days, months) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + months); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const turn = (g, days, months) => { const G = geoOf(g); if (g.event) { const ch = choicesOf(g, G); answerCard(g, ch[(g.turn * 7) % ch.length].k); } return closeTurn(g, { rules: true, moves: [], events: [], news: [], summary: "", dropped: [], stop: stopOf(g.date, days, months) }, G, []); };
/** Cards opened a year, over several seeds, for turns of the given length, played for `years`. */
function rate(days, months, years = 6, seeds = 8) {
  let opened = 0, most = 0;
  for (let i = 0; i < seeds; i++) {
    const g = game(`cadence-${days}-${months}-${i}`), end = monthOf(g.date) + years * 12;
    while (monthOf(g.date) < end) { const n = turn(g, days, months).receipt.filter((r) => r.event?.how === "open").length; opened += n; most = Math.max(most, n); }
  }
  return { perYear: opened / (years * seeds), most };
}

test("cadence: a turn's months are the calendar months it enters", () => {
  assert.equal(monthsIn({ date: "2027-01-01" }, "2027-01-08"), 0, "a week inside January");
  assert.equal(monthsIn({ date: "2027-01-29" }, "2027-02-05"), 1, "a week across the turn of the month");
  assert.equal(monthsIn({ date: "2027-01-15" }, "2027-02-15"), 1);
  assert.equal(monthsIn({ date: "2027-01-15" }, "2027-07-15"), 6);
  assert.equal(monthsIn({ date: "2027-11-15" }, "2028-02-15"), 3, "across the new year");
  assert.equal(monthsIn({}, undefined), 1, "with no dates, one month, as a turn always counted");
  assert.equal(monthOf("2027-03-09") - monthOf("2026-12-31"), 3);
});

test("cadence: weekly turns no longer flood the cards; long turns no longer starve them", () => {
  const week = rate(7, 0), month = rate(0, 1), quarter = rate(0, 3), half = rate(0, 6);
  // a month's turn keeps its draw at even odds: about six cards a year, as before
  assert.ok(month.perYear >= 4.5 && month.perYear <= 8, `monthly ${month.perYear}`);
  // a week's turn: before, a draw every week (twenty and more a year); now the same months, the same pace
  assert.ok(week.perYear >= 4 && week.perYear <= 8, `weekly ${week.perYear}`);
  assert.ok(Math.abs(week.perYear - month.perYear) <= 1.5, `weekly ${week.perYear} against monthly ${month.perYear}`);
  // three and six months: before, two cards a year and one; now more, though one opens a turn
  assert.ok(quarter.perYear >= 3, `quarterly ${quarter.perYear}`);
  assert.ok(half.perYear >= 1.6, `half-yearly ${half.perYear}`);
  for (const r of [week, month, quarter, half]) assert.ok(r.most <= 1, "one card opens at a turn's end");
});

test("cadence: a week inside one month opens no card, but the game's first; a second card earned is owed", () => {
  const g = game("cadence-week"), G = geoOf(g);
  g.date = "2027-01-01";
  assert.ok(drawCard(g, G, "2027-01-08"), "the first card of a game comes on its first turn, however short");
  g.cards = [["harvest", 1, monthOf("2026-12-01")]];
  assert.equal(drawCard(g, G, "2027-01-08"), null, "no month turned, nothing owed: no card");
  g.owed = 1;
  const owed = drawCard(g, G, "2027-01-08");
  assert.ok(owed && owed.owed === 0, "a card owed opens with no draw, and is paid");
  delete g.owed;
  // a six-month turn: six draws; find one that earns two, and see the second owed
  let two = null;
  for (let i = 0; i < 40 && !two; i++) { const h = game(`cadence-six-${i}`); h.cards = [["harvest", 1, 0]]; h.date = "2027-01-15"; const got = drawCard(h, geoOf(h), "2027-07-15"); if (got?.owed === 1) two = h; }
  assert.ok(two, "a long turn may earn two cards");
  for (let i = 0; i < 40; i++) { const h = game(`cadence-six-${i}`); h.cards = [["harvest", 1, 0]]; h.date = "2027-01-15"; const got = drawCard(h, geoOf(h), "2027-07-15"); assert.ok(!got || got.owed <= EVENT.most - 1); }
});

test("cadence: the owed card, a follow-up's month and a card's month survive a save; older saves still read", () => {
  const kept = keepEvents({ owed: 1, follow: { id: "loandue", x: { me: "PER", home: "PER-2" }, at: 4, due: 24290 }, cards: [["harvest", 3, 24288], ["flood", 2]] }, known, isProvince);
  assert.equal(kept.owed, 1);
  assert.equal(kept.follow.due, 24290);
  assert.deepEqual(kept.cards, [["harvest", 3, 24288], ["flood", 2]]);
  assert.equal(keepEvents({ owed: 7 }, known, isProvince).owed, undefined, "only one card may be owed");
  // a card kept with no month rests as many turns as a card with one rests months: every card drawn at turn 1 still rests at turn 5
  const g = game("cadence-old"), G = geoOf(g);
  g.turn = 5; g.date = "2027-01-15"; g.cards = DECK.filter((c) => !c.only).map((c) => [c.id, 1]);
  assert.equal(drawCard(g, G, "2027-02-15"), null);
  // with months, the same cards drawn three years and four months ago have rested (fifteen months before the beta-2 review)
  g.cards = DECK.filter((c) => !c.only).map((c) => [c.id, 1, monthOf("2023-10-01")]);
  let any = false;
  for (let i = 0; i < 10 && !any; i++) { g.seed = `cadence-old-${i}`; any = !!drawCard(g, G, "2027-02-15"); }
  assert.ok(any, "a card rested three years may come again");
});

test("cadence: a follow-up's delay reads in months", () => {
  assert.equal(fxWords({ then: "loandue", after: 3 }, { x: {} }, geoOf(game("w")), game("w")), "more to come, in a few months");
});
