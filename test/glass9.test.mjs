// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty rules 9 and 10: Traditional's free trading (10: no limit on offers or amounts, counters back and forth) with the player whose turn it is, the building step at five and six
// players, and the three ways to lay the island (at random, our fixed beginner island, numbers in a spiral).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMatch } from "../src/core/index.js";
import { glass } from "../src/games/glass/rules.js";
import { choose } from "../src/games/glass/bot.js";
import { DESERT, LAYOUTS, NONE, SPIRAL, cornerMoves, shapeOf, spiralOf } from "../src/games/glass/corner.js";
import { direct, inList } from "./fixtures/bots.js";

const start = (seats = 4, seed = "c", deal) => createMatch(glass, { seed, options: { style: "classic", seats, ...(deal ? { deal } : {}) } });
const loaded = () => ({ die: () => 1, below: () => 0, pick: (l) => l[0], shuffle: (l) => [...l] });
const play = (p, m) => { assert.ok(inList(glass.moves(p), m), `not listed: ${JSON.stringify(m)}`); return glass.apply(p, m, loaded()); };
/** A position in the main phase after the opening, with hands set by hand. */
function main(seats = 4, hands) {
  const m = start(seats, "trade");
  while (m.position.phase === "open") m.play(m.legal()[0]);
  const p = structuredClone(m.position);
  Object.assign(p, { phase: "main", offers: 0, tried: [], draft: null, ask: null });
  hands.forEach((h, s) => { p.hands[s] = [...h]; });
  return p;
}
/** Draft `give` for `get`, a step at a time, as the listed moves allow. */
function drafted(p, give, get) {
  for (const [side, want] of [["give", give], ["get", get]]) for (let good = 0; good < 5; good++) for (let k = 0; k < want[good]; k++) p = play(p, { do: "put", side, good }).position;
  return p;
}

test("free trading: any goods, any amounts, offered to one player, who takes it", () => {
  let p = main(4, [[3, 0, 2, 0, 1], [0, 4, 0, 0, 0], [0, 0, 0, 0, 0], [1, 1, 1, 1, 1]]);
  const s = p.seat, o = (s + 1) % 4;
  p.hands[o] = [0, 4, 0, 0, 0]; p.hands[s] = [3, 0, 2, 0, 1];
  assert.ok(!inList(glass.moves(p), { do: "offer", to: o }), "nothing to offer while the draft is empty");
  p = drafted(p, [2, 0, 1, 0, 0], [0, 3, 0, 0, 0]);
  assert.ok(!inList(glass.moves(p), { do: "put", side: "give", good: 3 }), "nothing given that the hand lacks");
  assert.ok(!inList(glass.moves(p), { do: "put", side: "get", good: 0 }), "a good is given or asked, not both");
  const r = play(p, { do: "offer", to: o });
  assert.deepEqual(r.events.at(-1), { kind: "ask", seat: s, to: o, give: [2, 0, 1, 0, 0], get: [0, 3, 0, 0, 0] });
  assert.equal(r.position.seat, o, "the one asked answers at once");
  assert.equal(r.position.offers, 1, "offers made this turn are counted, for the bots' own limit");
  const q = play(r.position, { do: "accept" }).position;
  assert.deepEqual([q.hands[s], q.hands[o]], [[1, 3, 1, 0, 1], [2, 1, 1, 0, 0]]);
  assert.equal(q.seat, s); assert.equal(q.phase, "main"); assert.equal(q.draft, null, "a done deal clears the draft");
});

test("counters go back and forth; turned down, the same offer may be made again", () => {
  let p = main(3, [[2, 0, 0, 0, 0], [0, 2, 0, 0, 2], [0, 2, 0, 0, 0]]);
  const s = p.seat, o = (s + 1) % 3;
  p.hands[s] = [2, 0, 0, 0, 0]; p.hands[o] = [0, 2, 0, 0, 2];
  p = drafted(p, [1, 0, 0, 0, 0], [0, 1, 0, 0, 0]);
  p = play(p, { do: "offer", to: o }).position;
  assert.deepEqual(p.ask.draft, { give: [0, 1, 0, 0, 0], get: [1, 0, 0, 0, 0] }, "the counter starts from the offer, seen from the answer's side");
  assert.ok(!inList(glass.moves(p), { do: "counter" }), "a counter must change the terms");
  for (const m of [{ do: "less", side: "give", good: 1 }, { do: "put", side: "give", good: 4 }, { do: "put", side: "get", good: 0 }]) p = play(p, m).position;
  const r = play(p, { do: "counter" });
  assert.deepEqual(r.events.at(-1), { kind: "counter", seat: o, to: s, give: [2, 0, 0, 0, 0], get: [0, 0, 0, 0, 1], from: s });
  assert.equal(r.position.seat, s, "the counter goes back to the one who offered");
  assert.deepEqual(r.position.ask.draft, { give: [2, 0, 0, 0, 0], get: [0, 0, 0, 0, 1] }, "the next counter starts from these terms, from the offerer's side");
  assert.ok(inList(glass.moves(r.position), { do: "accept" }), "the one who offered may take the counter");
  const b = play(r.position, { do: "less", side: "give", good: 0 }).position;
  const back = play(b, { do: "counter" });
  assert.deepEqual(back.events.at(-1), { kind: "counter", seat: s, to: o, give: [1, 0, 0, 0, 0], get: [0, 0, 0, 0, 1], from: s });
  assert.equal(back.position.seat, o, "and back again to the one asked");
  assert.equal(back.position.ask.counters, 2);
  const yes = play(back.position, { do: "accept" });
  assert.deepEqual(yes.events.at(-1), { kind: "offer", seat: s, to: o, give: [1, 0, 0, 0, 0], get: [0, 0, 0, 0, 1], yes: true, countered: true, by: o });
  assert.deepEqual([yes.position.hands[s], yes.position.hands[o]], [[1, 0, 0, 0, 1], [1, 2, 0, 0, 1]]);
  const q = play(r.position, { do: "refuse" }).position;
  assert.equal(q.seat, s);
  q.draft = null;
  const again = drafted(q, [1, 0, 0, 0, 0], [0, 1, 0, 0, 0]);
  assert.ok(inList(glass.moves(again), { do: "offer", to: o }), "turned down, it may be asked again: the original has no such limit");
});

test("no limit on how many offers, nor on amounts beyond what is held and what the game has", () => {
  let p = main(3, [[12, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]]);
  const s = p.seat, o = (s + 1) % 3;
  p.hands[s] = [12, 0, 0, 0, 0];
  p = drafted(p, [12, 0, 0, 0, 0], [0, 0, 0, 0, LAYOUTS.base.bank]);
  assert.ok(!inList(glass.moves(p), { do: "put", side: "give", good: 0 }), "no more than is held");
  assert.ok(!inList(glass.moves(p), { do: "put", side: "get", good: 4 }), "no more than the game has of a good");
  for (let n = 0; n < 15; n++) { p = play(p, { do: "offer", to: o }).position; p = play(p, { do: "refuse" }).position; }
  assert.equal(p.offers, 15);
  assert.ok(inList(glass.moves(p), { do: "offer", to: o }), "still free to offer");
});

test("the building step: at five and six players each other player builds after a turn, in order; not at four", () => {
  for (const [seats, step] of [[4, false], [5, true], [6, true]]) {
    const p = main(seats, Array.from({ length: seats }, () => [5, 5, 5, 5, 5])), s = p.seat;
    let q = play(p, { do: "end" });
    if (!step) { assert.notEqual(q.position.phase, "build"); continue; }
    const order = [];
    while (q.position.phase === "build") {
      order.push(q.position.seat);
      const moves = glass.moves(q.position);
      assert.ok(moves.every((m) => ["road", "settlement", "city", "card", "end"].includes(m.do)), "building and cards only: no trade, no card played");
      q = play(q.position, { do: "end" });
    }
    assert.deepEqual(order, Array.from({ length: seats - 1 }, (_, k) => (s + 1 + k) % seats));
    assert.equal(q.position.seat, (s + 1) % seats, "then the next player's turn");
  }
});

test("the beginner island is the same every game; the spiral lays the usual numbers in order from the coast inward", () => {
  for (const seats of [4, 6]) {
    const a = start(seats, "one", "beginner").position, b = start(seats, "two", "beginner").position;
    assert.deepEqual([a.good, a.num, a.quays], [b.good, b.num, b.quays], `beginner at ${seats}`);
  }
  for (const [seats, name] of [[4, "base"], [6, "big"]]) {
    const sh = shapeOf(name);
    assert.deepEqual([...SPIRAL[name]].sort((x, y) => x - y), [...LAYOUTS[name].tokens].sort((x, y) => x - y), `the ${name} spiral is the usual numbers`);
    for (let k = 0; k < 10; k++) {
      const p = start(seats, `s${k}`, "spiral").position, cells = sh.cells.flatMap((_, i) => (p.land[i] ? [i] : []));
      const fits = cells.some((c) => { const walk = spiralOf(sh, c); return walk.filter((x) => p.good[x] !== DESERT).every((x, j) => p.num[x] === SPIRAL[name][j]); });
      assert.ok(fits, `the numbers follow the spiral (${name}, ${k})`);
      const walk = spiralOf(sh, cells[0]);
      assert.equal(new Set(walk).size, cells.length);
      walk.slice(1).forEach((x, j) => assert.ok(sh.near[x].includes(walk[j]), "each hex of the spiral beside the one before"));
      assert.equal(p.good[p.robber], DESERT);
    }
  }
});

test("bots trade and build in the building step, and every game ends", () => {
  const seen = new Set();
  let most = 0;
  for (const [seats, deal, tiers] of [[5, "spiral", ["normal"]], [6, "beginner", ["easy", "normal"]], [3, "random", ["normal", "easy"]]]) for (let g = 0; g < 4; g++) {
    const r = direct(glass, choose, { seed: `bots${g}`, options: { style: "classic", seats, deal }, tiers, each: (p, ev, m, before) => { seen.add(m.do); if (before.phase === "build" && m.do !== "end") seen.add("built in the step"); most = Math.max(most, p.offers ?? 0); } });
    assert.ok(r.over, `${seats} seats, ${deal}: the game ends`);
    assert.ok(r.position.ask === null && r.position.builder === NONE);
  }
  for (const k of ["put", "offer", "accept", "refuse", "built in the step"]) assert.ok(seen.has(k), k);
  assert.ok(most <= 10, `bots keep their own limit of 10 offers a turn (saw ${most})`);
});
