// SPDX-License-Identifier: AGPL-3.0-or-later
// p58: Pastorale of Plenty's feel. Who sees a stolen good, where each harvested good flies from, and the bots' offers kept together.
import test from "node:test";
import assert from "node:assert/strict";
import { hush, hushed, noteOffers, offerBook, offerCard, seenGood, viewerOf, yieldFlights } from "../site/glassview.js";
import { createMatch } from "../src/core/match.js";
import { glass, boardOf } from "../src/games/glass/rules.js";

const GOODS = ["Grain", "Stone", "Clay", "Timber"];

test("a stolen good is seen by the thief and the robbed, never by the other seats", () => {
  const e = { kind: "toll", seat: 1, from: 2, good: 3 };
  assert.equal(seenGood(e, 1), 3);
  assert.equal(seenGood(e, 2), 3);
  assert.equal(seenGood(e, 0), -1);
  assert.equal(seenGood(e, -1), -1, "a screen shared by several people shows no one's");
  assert.equal(viewerOf(["easy", "you", "normal"], true), 1);
  assert.equal(viewerOf(["you", "you"], false), -1);
});

test("each good gathered flies from a hex that paid it, and the counts are exactly what each seat gathered", () => {
  for (const seed of ["feel a", "feel b", "feel c"]) {
    const m = createMatch(glass, { seed, options: { style: "custom", seats: 4 } });
    let checked = 0;
    for (let i = 0; i < 600 && m.turn !== null && checked < 12; i++) {
      const events = m.play(m.legal()[0]);
      const p = m.position, near = (at) => boardOf(p).near[at];
      for (const e of events.filter((x) => x.kind === "harvest")) {
        const units = yieldFlights(e, { goodOf: (at) => p.good[at], near, depot: p.depot, town: p.town });
        e.got.forEach((g, s) => g.forEach((n, good) => assert.equal(units.filter((u) => u.s === s && u.good === good).length, n)));
        for (const u of units) assert.ok(e.hexes.includes(u.at) && p.good[u.at] === u.good, "from a hex of that good that paid");
        const order = units.map((u) => e.hexes.indexOf(u.at));
        assert.deepEqual(order, [...order].sort((a, b) => a - b), "in the order the hexes light up");
        checked++;
      }
    }
    assert.ok(checked > 0, seed);
  }
});

test("a bot's offers in one turn are kept together, with what was said to the earlier ones", () => {
  const book = offerBook();
  noteOffers(book, [{ kind: "ask", seat: 2, to: 0, give: 1, get: 3, n: 1, k: 1 }], 4, 0);
  let card = offerCard(book, { from: 2, to: 0, give: 1, get: 3, n: 1, k: 1, countered: false }, 4, 0, GOODS);
  assert.equal(card.from, 2);
  assert.equal(card.nth, 0);
  assert.deepEqual(card.give, { n: 1, good: 3 }, "from my side: I give what they ask for");
  assert.deepEqual(card.get, { n: 1, good: 1 });
  assert.deepEqual(card.earlier, []);
  noteOffers(book, [{ kind: "offer", seat: 2, to: 0, give: 1, get: 3, n: 1, k: 1, yes: false, countered: false }], 4, 0);
  noteOffers(book, [{ kind: "ask", seat: 2, to: 0, give: 0, get: 2, n: 2, k: 1 }], 4, 0);
  card = offerCard(book, { from: 2, to: 0, give: 0, get: 2, n: 2, k: 1, countered: false }, 4, 0, GOODS);
  assert.equal(card.nth, 1);
  assert.match(card.head, /second offer this turn/);
  assert.deepEqual(card.earlier, ["Your 1 Timber for 1 Stone: turned down."]);
  // another seat's turn starts afresh
  noteOffers(book, [{ kind: "ask", seat: 1, to: 0, give: 0, get: 2, n: 1, k: 1 }], 4, 0);
  assert.equal(offerCard(book, { from: 1, to: 0, give: 0, get: 2, n: 1, k: 1, countered: false }, 4, 0, GOODS).earlier.length, 0);
  // offers between other seats are not mine to answer
  assert.equal(offerCard(book, { from: 1, to: 3, give: 0, get: 2, n: 1, k: 1, countered: false }, 4, 0, GOODS), null);
});

test("a counter to my offer reads from my side", () => {
  const card = offerCard(offerBook(), { from: 0, to: 2, give: 1, get: 2, n: 2, k: 1, countered: true }, 3, 0, GOODS);
  assert.equal(card.from, 2);
  assert.equal(card.countered, true);
  assert.deepEqual(card.give, { n: 2, good: 1 });
  assert.deepEqual(card.get, { n: 1, good: 2 });
});

test("no more offers this turn holds for that seat's turn and that answerer only", () => {
  const book = hush(offerBook(), 5, 2, 0);
  assert.ok(hushed(book, 5, 2, 0));
  assert.ok(!hushed(book, 5, 1, 0), "another bot's turn");
  assert.ok(!hushed(book, 6, 2, 0), "the next round");
  assert.ok(!hushed(book, 5, 2, 1), "another person at the table");
});
