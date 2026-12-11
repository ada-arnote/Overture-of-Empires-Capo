// SPDX-License-Identifier: AGPL-3.0-or-later
// Traditional's own board (src/games/garden/grid.js, ruling 199): the round board and its gardens, choosing tools and the opening,
// harmony, clash and capture, the tools that cancel harmony, the ring round the centre and a bot game that replays.
// No win rates here: tools/garden.mjs --style classic measures them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chance, createMatch, seedState } from "../src/core/index.js";
import { garden } from "../src/games/garden/rules.js";
import { choose } from "../src/games/garden/bot.js";
import { EACH, NONE, ROCK, acrossOf, allowsOf, arrangesFrom, clash, gridOf, harmoniesOf, movesOf, pointName, ringOf, stepOf } from "../src/games/garden/grid.js";
import { botGame, ended, replays, sameEachStep } from "./fixtures/bots.js";

const g = gridOf(), at = (x, y) => g.id(x, y);
/** A board in play after both gardeners took one of each tool and opened with Poppy, then cleared, with these pieces: [x, y, seat, kind]. */
function board(pieces, seat = 0) {
  let p = createMatch(garden, { seed: "grid", options: { style: "classic" } }).position;
  for (const m of [{ do: "tools", pick: [1, 1, 1, 1] }, { do: "tools", pick: [1, 1, 1, 1] }, { do: "open", kind: 0 }]) p = stepOf(p, m).position;
  p = { ...p, owner: p.owner.map(() => NONE), kind: p.kind.map(() => NONE), seat };
  for (const [x, y, s, k] of pieces) { p.owner[at(x, y)] = s; p.kind[at(x, y)] = k; }
  return p;
}

test("the board: 249 points, a gate at each end of the midlines, and as many warm points as pale", () => {
  assert.equal(g.size, 249);
  assert.deepEqual(g.gates.map(pointName).sort(), ["A9", "I1", "I17", "Q9"]);
  assert.equal(pointName(g.centre), "I9");
  assert.equal(g.zone.filter((z) => z === "warm").length, g.zone.filter((z) => z === "pale").length);
  assert.ok(g.zone[at(2, 2)] === "warm" && g.zone[at(-2, 2)] === "pale" && g.zone[at(0, 3)] === "open" && g.zone[at(4, 4)] === "open");
});

test("setup: the second gardener chooses tools first, then the first opens with one bloom in both home gates", () => {
  let p = createMatch(garden, { seed: "grid", options: { style: "classic" } }).position;
  assert.equal(p.phase, "tools");
  assert.equal(p.seat, 1);
  assert.equal(movesOf(p).length, 19, "four tools from two of each: 19 ways");
  p = stepOf(p, { do: "tools", pick: [2, 2, 0, 0] }).position;
  assert.equal(p.seat, 0);
  p = stepOf(p, { do: "tools", pick: [0, 1, 1, 2] }).position;
  assert.equal(p.phase, "opening");
  p = stepOf(p, { do: "open", kind: 4 }).position;
  assert.deepEqual(g.home.map((c) => [p.owner[c], p.kind[c]]), [[0, 4], [1, 4]]);
  assert.deepEqual(p.reserve.map((r) => r[4]), [EACH - 1, EACH - 1]);
  assert.deepEqual(p.reserve[1].slice(8), [2, 2, 0, 0]);
  assert.equal(p.seat, 0);
});

test("harmony with neighbours on the circle, clash three apart; a Stone cancels harmony on its lines", () => {
  const p = board([[-3, 4, 0, 0], [3, 4, 0, 1]]);
  assert.equal(harmoniesOf(p, 0).length, 1);
  assert.equal(acrossOf(p, 0), 1, "it crosses a midline");
  const stone = structuredClone(p);
  stone.owner[at(0, 4)] = 1; stone.kind[at(0, 4)] = ROCK;
  assert.equal(harmoniesOf(stone, 0).length, 0);
  assert.ok(clash(board([[-3, 4, 0, 0], [3, 4, 1, 3]])), "Poppy and Daisy clash on an open line");
});

test("a bloom moves along the lines up to its reach and may capture the bloom it clashes with", () => {
  const p = board([[4, 4, 0, 0], [4, 1, 1, 3], [1, 4, 1, 1]]);
  const to = arrangesFrom(p, at(4, 4));
  assert.ok(to.includes(at(4, 1)), "Poppy (reach 3) captures the Daisy three points away");
  assert.ok(!to.includes(at(1, 4)), "but not the Peony");
  assert.ok(!to.includes(at(4, 0)), "nor past the Daisy");
  const after = stepOf(p, { do: "arrange", from: at(4, 4), to: at(4, 1) }).position;
  assert.deepEqual([after.owner[at(4, 1)], after.kind[at(4, 1)], after.took[0]], [0, 0, 1]);
  for (const m of movesOf(p)) assert.ok(allowsOf(p, m));
  assert.equal(allowsOf(p, { do: "arrange", from: at(4, 4), to: at(1, 4) }), false);
});

test("a ring of harmonies round the centre wins", () => {
  const p = board([[4, 4, 0, 0], [-4, 4, 0, 1], [-4, -4, 0, 0], [4, -3, 0, 1]]);
  assert.ok(!ringOf(p, 0), "three sides are not a ring");
  const r = stepOf(p, { do: "arrange", from: at(4, -3), to: at(4, -4) });
  assert.ok(ringOf(r.position, 0));
  assert.deepEqual(r.position.over.winners, [0]);
});

test("bots finish Traditional games, and a seed and the move list replay them", () => {
  const m = botGame(garden, choose, { seed: "grid bots", options: { style: "classic" }, tiers: ["easy", "easy"] });
  ended(m, 2);
  replays(m, [garden]);
  sameEachStep(m);
  const p = m.position;
  assert.ok(p.grid && p.over);
  assert.equal(typeof choose(board([[4, 4, 0, 0], [4, 1, 1, 3]]), chance(seedState("grid")), "hard").do, "string");
});
