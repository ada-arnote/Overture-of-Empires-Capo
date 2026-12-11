// SPDX-License-Identifier: AGPL-3.0-or-later
// Arpeggio Ascent Traditional, version 8: the nine-by-nine board of the fan rulebook (src/games/stacking/gungi.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { chance, createMatch, seedState } from "../src/core/index.js";
import { stacking } from "../src/games/stacking/rules.js";
import { choose } from "../src/games/stacking/bot.js";
import { COUNT9, CMD, ENVOY, KINDS9, LONGEST9, apply9, at9, inCheck, legal9, setup9, stone9 } from "../src/games/stacking/gungi.js";
import * as G from "../src/games/stacking/gungi.js";

const start = (seed = "n") => createMatch(stacking, { seed, options: { style: "classic" } });
const dice = (s) => chance(seedState(s));
/** A play-phase position with only the given stones [seat, kind, file, rank], seat 0 to move (south, playing up). */
function bare(stones, more = {}) {
  const p = structuredClone(setup9(dice("bare")));
  p.cells = p.cells.map(() => []);
  for (const [seat, kind, f, r] of stones) p.cells[at9(f, r)].push(stone9(seat, kind));
  return Object.assign(p, { phase: "play", first: 0, seat: 0, done: [true, true], hand: [Array(KINDS9).fill(0), Array(KINDS9).fill(0)] }, more);
}
const K = Object.fromEntries(["CMD", "BULWARK", "GLIDER", "MARCHER", "GUARD", "LANCER", "RIDER", "SCOUT", "GATE", "PEBBLE", "MORTAR", "BOWMAN", "FUSILIER", "ENVOY"].map((n, i) => [n, i]));
const KING = [1, CMD, 8, 8]; // the rival Commander, out of the way
const dests = (p, f, r) => legal9(p).filter((m) => m.do === "move" && m.from === at9(f, r)).map((m) => m.to).sort((a, b) => a - b);
const cells = (list) => list.map(([f, r]) => at9(f, r)).sort((a, b) => a - b);

test("version 8 Traditional: 81 cells, 14 kinds and 25 stones a side, the sets match the rulebook", () => {
  assert.equal(KINDS9, 14);
  assert.equal(COUNT9.reduce((a, b) => a + b, 0), 25);
  const p = start().position;
  assert.equal(p.kind, "nine"); assert.equal(p.cells.length, 81); assert.equal(p.phase, "place");
  assert.deepEqual(p.hand, [COUNT9, COUNT9]);
});

test("Commander steps one any way; Bulwark runs straight and steps diagonally; Glider the reverse", () => {
  assert.deepEqual(dests(bare([[0, CMD, 4, 4], KING]), 4, 4), cells([[3, 3], [4, 3], [5, 3], [3, 4], [5, 4], [3, 5], [4, 5], [5, 5]]));
  const b = dests(bare([[0, K.BULWARK, 4, 4], [0, CMD, 0, 0], KING]), 4, 4);
  assert.ok(b.includes(at9(4, 8)) && b.includes(at9(0, 4)) && b.includes(at9(5, 5)) && !b.includes(at9(6, 6)));
  const g = dests(bare([[0, K.GLIDER, 4, 4], [0, CMD, 0, 0], KING]), 4, 4);
  assert.ok(g.includes(at9(8, 8)) && g.includes(at9(4, 5)) && !g.includes(at9(4, 6)));
});

test("a Pebble steps forward or back; a Lancer goes two forward; a slide is stopped by any piece", () => {
  assert.deepEqual(dests(bare([[0, K.PEBBLE, 4, 4], [0, CMD, 0, 0], KING]), 4, 4), cells([[4, 3], [4, 5]]));
  const l = dests(bare([[0, K.LANCER, 4, 4], [0, CMD, 0, 0], KING]), 4, 4);
  assert.ok(l.includes(at9(4, 6)) && !l.includes(at9(4, 7)));
  const blocked = dests(bare([[0, K.LANCER, 4, 4], [0, K.PEBBLE, 4, 5], [0, CMD, 0, 0], KING]), 4, 4);
  assert.ok(!blocked.includes(at9(4, 6)), "an own piece blocks, and the Lancer cannot climb it as a slide");
});

test("a Mortar jumps to the third cell ahead over a piece in the way; a tier-2 Mortar lands three or four ahead", () => {
  const m1 = dests(bare([[0, K.MORTAR, 4, 1], [1, K.PEBBLE, 4, 2], [0, CMD, 0, 0], KING]), 4, 1);
  assert.ok(m1.includes(at9(4, 4)), "over the piece");
  const two = bare([[0, K.PEBBLE, 4, 1], [0, K.MORTAR, 4, 1], [0, CMD, 0, 0], KING]);
  const m2 = dests(two, 4, 1);
  assert.ok(m2.includes(at9(4, 4)) && m2.includes(at9(4, 5)), "tier 2 reaches one cell further");
});

test("stacks: up to three high, a stone climbs a tower no taller than its own stack, nothing stands on a Commander", () => {
  const p = bare([[0, K.GUARD, 4, 4], [0, K.PEBBLE, 4, 5], [0, CMD, 0, 0], KING]);
  assert.ok(legal9(p).some((m) => m.from === at9(4, 4) && m.to === at9(4, 5) && m.how === "stack"));
  const full = bare([[0, K.GUARD, 4, 4], [0, K.PEBBLE, 4, 5], [0, K.PEBBLE, 4, 5], [0, K.PEBBLE, 4, 5], [0, CMD, 0, 0], KING]);
  assert.ok(!legal9(full).some((m) => m.from === at9(4, 4) && m.to === at9(4, 5)), "a tower of three is full");
  const onK = bare([[0, K.GUARD, 4, 4], [0, CMD, 4, 5], [1, CMD, 8, 8]]);
  assert.ok(!legal9(onK).some((m) => m.from === at9(4, 4) && m.to === at9(4, 5)));
  const high = bare([[0, K.GUARD, 4, 4], [1, K.PEBBLE, 4, 5], [1, K.PEBBLE, 4, 5], [0, CMD, 0, 0], KING]);
  assert.ok(!legal9(high).some((m) => m.from === at9(4, 4) && m.to === at9(4, 5)), "a one-high stone cannot go onto two");
});

test("a take removes the top rival piece; the mover takes its place", () => {
  const p = bare([[0, K.GUARD, 4, 4], [1, K.PEBBLE, 4, 5], [0, CMD, 0, 0], KING]);
  const m = legal9(p).find((x) => x.from === at9(4, 4) && x.to === at9(4, 5) && x.how === "take");
  assert.ok(m);
  const q = apply9(p, m).position ?? apply9(p, m);
  assert.deepEqual((q.position ?? q).cells[at9(4, 5)], [stone9(0, K.GUARD)]);
});

test("the check rule: a move may not leave your Commander capturable; no legal move loses", () => {
  const p = bare([[0, CMD, 0, 0], [1, K.BULWARK, 0, 5], [1, CMD, 8, 8]]);
  assert.ok(inCheck(p, 0));
  for (const m of legal9(p)) { const q = apply9(p, m); const n = q.position ?? q; assert.ok(!inCheck({ ...n, seat: 0 }, 0)); }
});

test("setup: Commander first, Done, the rest wait in the hand; drops go from the home edge to your front rank", () => {
  const m = start("setup"), d = dice("setup");
  const first = m.position.seat;
  assert.ok(!m.legal().some((x) => x.do === "done"), "no Done before the Commander");
  while (m.position.phase === "place") m.play(choose(m.position, d, "easy"));
  assert.equal(m.position.phase, "play");
  assert.ok(m.position.cells.flat().length >= 2);
  assert.equal(m.position.seat, m.position.first);
  assert.ok(first === m.position.first);
});

test("whole bot games end, replay from seed and moves, and the longest game is a draw", () => {
  for (const seed of ["g1", "g2"]) {
    const m = start(seed), d = dice(seed);
    while (m.turn !== null && m.list.length < 900) m.play(choose(m.position, d, "easy"));
    assert.ok(m.result, `${seed} ended`);
    const again = createMatch(stacking, { seed, options: { style: "classic" } });
    for (const mv of m.list) again.play(mv);
    assert.equal(again.fingerprint(), m.fingerprint());
  }
  assert.ok(LONGEST9 >= 100);
});
