// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty's raids (the traders' barbarian attack scenario, ruling 200): the board, the landings, taken hexes and
// buildings, the march and the victories, and legal bot games at every seat count.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMatch } from "../src/core/index.js";
import { glass } from "../src/games/glass/rules.js";
import { DESERT, NONE, shapeFor } from "../src/games/glass/corner.js";
import { HOLD, KNIGHTS, RAIDERS, barbarianPoints, marchMoves, sync } from "../src/games/glass/barbarians.js";
import { choose } from "../src/games/glass/bot.js";
import { direct } from "./fixtures/bots.js";

const start = (seats, seed = "b") => createMatch(glass, { seed, options: { style: "classic", seats, barbarians: "on" } }).position;

test("the raids' board: castle and waste on the coast, the rules' counts of goods and numbers, raiders on 2 and 12", () => {
  for (const [seats, L, castle, waste, coast] of [[4, "base", 1, 1, 10], [6, "big", 2, 2, 12]]) {
    const p = start(seats), ba = p.ba;
    assert.equal(ba.castle.length, castle); assert.equal(ba.waste.length, waste); assert.equal(ba.coast.length, coast);
    for (const i of [...ba.castle, ...ba.waste]) { assert.equal(p.good[i], DESERT); assert.equal(p.num[i], 0); }
    for (const i of ba.coast) assert.notEqual(p.good[i], DESERT);
    assert.deepEqual(ba.coast.filter((i) => ba.bar[i]).map((i) => p.num[i]).sort((a, b) => a - b), [2, 12]);
    assert.equal(ba.supply, RAIDERS[L] - 2);
    assert.equal(p.robber, NONE); assert.equal(p.deck.length, 0);
    assert.equal(p.rule.goal, 12);
  }
});

test("off by default: no raids in a plain game", () => {
  const p = createMatch(glass, { seed: "b", options: { style: "classic", seats: 4 } }).position;
  assert.equal(p.ba, undefined);
});

test("a taken hex hides its number, and a building with only taken land beside it scores less", () => {
  const p = structuredClone(start(4)), ba = p.ba, sh = shapeFor(p), h = ba.coast[3];
  ba.bar[h] = HOLD; sync(p);
  assert.equal(p.num[h], 0);
  const c = sh.hexCorners[h].find((k) => sh.corners[k].hexes.filter((i) => p.land[i]).length === 1);
  assert.ok(c !== undefined, "a corner touching only this land hex");
  p.built[c] = 0; sync(p);
  assert.equal(ba.fallen[c], 1);
  assert.equal(barbarianPoints(p, 0), -1);
  ba.prisoners[0] = 4;
  assert.equal(barbarianPoints(p, 0), 1);
});

test("the march: a knight leaves the castle, never ends on another knight or a castle edge", () => {
  const p = structuredClone(start(4)), ba = p.ba, sh = shapeFor(p), home = new Set(ba.castle.flatMap((i) => sh.hexEdges[i]));
  const e = [...home][0]; ba.knight[e] = p.seat; ba.march = "turn"; ba.marched = [];
  const ms = marchMoves(p);
  assert.ok(!ms.some((m) => m.do === "halt"), "a knight on the castle that can leave must leave");
  for (const m of ms) { assert.ok(!home.has(m.to)); assert.equal(ba.knight[m.to], NONE); }
});

test("bot games with the raids play legally to the end at every seat count", () => {
  for (const seats of [2, 3, 4, 5, 6]) {
    const seen = new Set();
    const r = direct(glass, choose, { seed: `b${seats}`, options: { style: "classic", seats, barbarians: "on" }, each(p, events) { for (const e of events) seen.add(e.kind); assert.ok(p.ba.knight.filter((o) => o !== NONE).length <= KNIGHTS * seats); } });
    assert.ok(r.over, `${seats} seats finish`);
    for (const k of ["landing", "muster", "bknight"]) assert.ok(seen.has(k), `${seats} seats: ${k}`);
  }
});
