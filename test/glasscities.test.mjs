// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty rules 12 (ruling 200): Traditional's cities add-on, off by default. Wares, the three tracks and their
// capitals, walls, knights, the raiders and the Progress decks, at two to six players, alone or with seafaring.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canon, createMatch } from "../src/core/index.js";
import { glass } from "../src/games/glass/rules.js";
import { DECKS, POINT_CARDS, handLimit } from "../src/games/glass/cities.js";
import { choose } from "../src/games/glass/bot.js";
import { direct } from "./fixtures/bots.js";

const start = (seats, more = {}, seed = "c") => createMatch(glass, { seed, options: { style: "classic", seats, ...more } });
/** A plain seeded walk through the legal moves, trades left out so the game moves on. */
function walk(m, seed, cap = 6000) {
  let r = seed, n = 0;
  while (!m.position.over && n < cap) {
    const all = m.legal(), some = all.filter((x) => !["put", "less", "clear", "offer", "counter"].includes(x.do)), pick = some.length ? some : all;
    r = (r * 1103515245 + 12345) % 2147483648;
    m.play(pick[r % pick.length]); n++;
    const p = m.position;
    for (let g = 5; g < 8; g++) assert.equal(p.bank[g] + p.hands.reduce((a, h) => a + h[g], 0), 12, `ware ${g} is neither made nor lost`);
  }
  return n;
}

test("cities are off by default, and off leaves the game as it was", () => {
  const a = start(4), b = start(4, { cities: "off" });
  assert.equal(a.position.cities, undefined);
  assert.equal(canon(a.position), canon(b.position));
  assert.equal(canon(a.legal()), canon(b.legal()));
});

test("the three Progress decks hold eighteen cards each, two of them point cards", () => {
  const p = start(4, { cities: "on" }).position;
  assert.deepEqual(DECKS.map((d) => Object.values(d).reduce((a, b) => a + b, 0)), [18, 18, 18]);
  assert.deepEqual(p.decks.map((d) => d.length), [18, 18, 18]);
  assert.equal(p.decks.flat().filter((c) => POINT_CARDS.includes(c)).length, 2);
  assert.equal(p.rule.goal, 13);
  assert.deepEqual(p.bank.slice(5), [12, 12, 12]);
  assert.equal(p.deck.length, 0, "no development deck");
  assert.equal(handLimit(p, 0), 7);
});

test("the second opening piece is a town", () => {
  const m = start(3, { cities: "on" });
  while (m.position.phase === "open") m.play(m.legal()[0]);
  for (let s = 0; s < 3; s++) assert.equal(m.position.built.filter((o, c) => o === s && m.position.city[c]).length, 1, `seat ${s}`);
});

test("games play to the end at two to six seats, alone and with seafaring, and no good or ware is made or lost", () => {
  for (const seats of [2, 3, 4, 5, 6]) for (const sea of [undefined, "outer"]) {
    const m = start(seats, { cities: "on", ...(sea ? { sea } : {}) }, `w${seats}${sea}`);
    const goods = (p) => [0, 1, 2, 3, 4].map((g) => p.bank[g] + p.hands.reduce((a, h) => a + h[g], 0));
    const before = goods(m.position);
    walk(m, 7 * seats + (sea ? 1 : 0));
    assert.ok(m.position.over, `${seats} seats ${sea ?? "land"} ends`);
    assert.deepEqual(goods(m.position), before, "goods kept");
  }
});

test("bots play the add-on legally to the end at three to six seats, alone and with seafaring", () => {
  for (const seats of [3, 4, 5, 6]) for (const sea of [undefined, "four"]) {
    const k = {}, r = direct(glass, choose, { seed: `cities ${seats} ${sea}`, options: { style: "classic", seats, cities: "on", ...(sea ? { sea } : {}) }, tiers: ["normal", "easy", "random"], each: (p, ev, m) => { k[m.do] = (k[m.do] || 0) + 1; } });
    assert.ok(r.over, `${seats} seats ${sea ?? "land"} ends`);
    for (const kind of ["rise", "knight", "prog"]) assert.ok(k[kind] > 0, `${seats} seats: some ${kind}`);
  }
});
