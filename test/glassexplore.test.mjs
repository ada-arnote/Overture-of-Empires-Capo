// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty, Traditional, with the exploring add-on (explore.js, explorebot.js).
import test from "node:test";
import assert from "node:assert/strict";
import { createMatch } from "../src/core/index.js";
import { glass } from "../src/games/glass/rules.js";
import { choose } from "../src/games/glass/bot.js";
import { discovering, landingAt, reach, shipsAt } from "../src/games/glass/explore.js";
import { shapeFor } from "../src/games/glass/corner.js";
import { direct } from "./fixtures/bots.js";

const start = (seats = 3, seed = "x") => structuredClone(createMatch(glass, { seed, options: { style: "classic", seats, explore: "landfall" } }).position);
const dice = (...faces) => { let k = 0; return { die: () => faces[k++ % faces.length], below: () => 0, shuffle: (a) => a, pick: (a) => a[0] }; };
const play = (p, m, d = dice(1)) => glass.apply(p, JSON.parse(JSON.stringify(m)), d);
const listed = (p, m) => glass.moves(p).some((x) => JSON.stringify(x) === JSON.stringify(m));

test("off by default: no add-on state, and the version is unchanged", () => {
  const p = createMatch(glass, { seed: "x", options: { style: "classic", seats: 3 } }).position;
  assert.equal(p.ex, undefined);
  assert.equal(glass.version, "15");
  assert.equal(glass.options.explore.normal, "off");
});

test("setup: each seat has a harbour village, a village, a road and a settler ship; two seats add two neutral colours", () => {
  for (const seats of [2, 3, 4, 5, 6]) {
    const p = start(seats), mine = (s) => p.built.flatMap((o, c) => (o === s ? [c] : []));
    for (let s = 0; s < seats; s++) {
      assert.equal(mine(s).filter((c) => p.city[c]).length, 1, "one harbour village");
      assert.equal(mine(s).filter((c) => !p.city[c]).length, 1, "one village");
      assert.equal(p.road.filter((o) => o === s).length, 1);
      const ships = p.ex.ships.filter((sh) => sh.owner === s);
      assert.equal(ships.length, 1); assert.equal(ships[0].cargo, 1);
      assert.equal(p.ex.gold[s], 2);
    }
    if (seats === 2) assert.deepEqual([2, 3].map((s) => mine(s).length), [2, 2]); else assert.equal(p.built.filter((o) => o >= seats).length, 0);
    assert.equal(p.layout, seats > 4 ? "sea-landfall-large" : "sea-landfall-small");
    assert.equal(p.ex.hide.reduce((a, b) => a + b, 0), seats > 4 ? 24 : 16);
    assert.equal(p.rule.goal, 8);
  }
});

test("no development cards, longest road, knight award, towns or bandit", () => {
  const p = start(4), all = [];
  let q = p;
  for (let k = 0; k < 60 && !q.over; k++) { const ms = glass.moves(q); all.push(...ms.map((m) => m.do)); q = glass.apply(q, choose(q, dice(3, 4, 6, 1), "normal"), dice(3, 4, 5, 2, 6, 6)).position; }
  for (const bad of ["card", "use", "city", "robber", "pirate", "gold"]) assert.ok(!all.includes(bad), bad);
  assert.equal(p.army, -1); assert.equal(p.longest, -1);
});

test("a 7 only makes hands of more than seven discard half, rounded down", () => {
  let p = start(3);
  p.hands[0] = [3, 3, 2, 1, 0]; // nine cards
  const d = { die: (() => { const f = [3, 4]; let k = 0; return () => f[k++ % 2]; })() };
  const r = play(p, { do: "roll" }, d);
  assert.equal(r.position.phase, "discard");
  assert.equal(r.position.need[p.seat === 0 ? 0 : 0], 4);
  let q = r.position;
  while (q.phase === "discard") q = play(q, glass.moves(q)[0]).position;
  assert.equal(q.phase, "main");
  assert.equal(q.seat, p.seat);
});

test("gold compensation: a roll that gives a seat nothing gives it 1 gold", () => {
  const p = start(3);
  p.num = p.num.map((n) => (n === 5 ? 0 : n)); // nothing makes goods on a 5
  p.ex.gold = [0, 0, 0];
  const r = play(p, { do: "roll" }, dice(2, 3));
  assert.deepEqual(r.position.ex.gold, [1, 1, 1]);
});

test("gold buys one good, twice a turn; three alike go to the bank for a good or a gold", () => {
  let p = start(3);
  p.phase = "main"; p.ex.gold[p.seat] = 6; p.hands[p.seat] = [3, 0, 0, 0, 0];
  p = play(p, { do: "xbuy", good: 1 }).position;
  p = play(p, { do: "xbuy", good: 1 }).position;
  assert.equal(p.ex.gold[p.seat], 2);
  assert.ok(!glass.moves(p).some((m) => m.do === "xbuy"), "only twice a turn");
  const q = play(p, { do: "xgold", give: 0 }).position;
  assert.deepEqual([q.hands[p.seat][0], q.ex.gold[p.seat]], [0, 3]);
  const w = play(p, { do: "swap", give: 0, get: 4 }).position;
  assert.deepEqual([w.hands[p.seat][0], w.hands[p.seat][4]], [0, 1]);
});

/** A seat in its sail phase with one empty ship at an edge two steps from a face-down hex. */
function sailing() {
  let p = start(3);
  const s = p.seat, sh = shapeFor(p), x = p.ex, ship = x.ships.find((v) => v.owner === s);
  const edge = (e) => sh.edges[e];
  // the sea routes next to a face-down hex, and one whose end touches it
  const hot = sh.edges.findIndex((_, e) => discovering(p, e) && edge(e).hexes.length > 1 && edge(e).hexes.some((i) => !p.land[i] && !x.hide[i]));
  assert.ok(hot >= 0);
  ship.cargo = 0; ship.at = hot; // placed on it for the checks below; moved back one edge by the caller
  return { p, s, ship, hot };
}

test("discovery: moving onto an edge beside a hidden hex turns it over, pays, and ends the move", () => {
  let { p, s, ship, hot } = sailing();
  const near = shapeFor(p).edges.flatMap((e, n) => (!discovering(p, n) && shapeFor(p).edges[n].ends.some((c) => shapeFor(p).edges[hot].ends.includes(c)) ? [n] : []));
  assert.ok(near.length);
  ship.at = near[0]; ship.mp = 4; p.phase = "sail";
  const m = reach(p, ship).find((r) => r.to === hot);
  assert.ok(m, "the hot edge is in reach");
  const hidden = p.ex.hide.reduce((a, b) => a + b, 0), gold = p.ex.gold[s], goods = p.hands[s].reduce((a, b) => a + b, 0);
  const r = play(p, { do: "xmove", ship: ship.id, to: hot, cost: m.cost });
  const q = r.position, moved = q.ex.ships.find((v) => v.id === ship.id);
  assert.ok(q.ex.hide.reduce((a, b) => a + b, 0) < hidden, "a hex turned over");
  assert.equal(moved.mp, 0); assert.equal(moved.done, 1);
  assert.ok(q.hands[s].reduce((a, b) => a + b, 0) > goods || q.ex.gold[s] === gold + 2, "land gives a good, sea two gold");
  assert.ok(!glass.moves(q).some((v) => v.do === "xmove" && v.ship === ship.id), "the ship cannot move on");
});

test("at most two ships to an edge; a ship may pass a full edge but not stop on it", () => {
  let { p, s, ship } = sailing();
  const sh = shapeFor(p), x = p.ex;
  // find an edge with two free neighbours in a line
  ship.at = sh.corners[p.built.findIndex((o, c) => o === s && p.city[c])].edges.find((e) => !discovering(p, e) && sh.edges[e].hexes.length > 1);
  ship.mp = 4; p.phase = "sail";
  const go = reach(p, ship);
  const target = go.find((r) => r.cost === 1).to;
  x.ships.push({ id: 90, owner: 1, at: target, cargo: 0, mp: 4, boost: 0, done: 0 }, { id: 91, owner: 1, at: target, cargo: 0, mp: 4, boost: 0, done: 0 });
  assert.equal(shipsAt(p).get(target), 2);
  const after = reach(p, ship);
  assert.ok(!after.some((r) => r.to === target), "not onto a full edge");
  assert.ok(after.some((r) => r.cost >= 2), "but past it");
});

test("the Wool boost: 2 more movement, once per ship a turn", () => {
  let { p, s, ship } = sailing();
  p.phase = "sail"; p.hands[s] = [0, 0, 0, 0, 3]; ship.mp = 0;
  assert.ok(listed(p, { do: "xwool", ship: ship.id }));
  p = play(p, { do: "xwool", ship: ship.id }).position;
  const moved = p.ex.ships.find((v) => v.id === ship.id);
  assert.deepEqual([moved.mp, moved.boost, p.hands[s][4]], [2, 1, 2]);
  assert.ok(!glass.moves(p).some((m) => m.do === "xwool" && m.ship === ship.id), "once per ship");
});

test("a harbour village is an upgrade of a coastal village and a settler goes by ship to land a free village", () => {
  let p = start(3);
  const s = p.seat;
  p.phase = "main"; p.hands[s] = [2, 2, 0, 0, 0];
  const up = glass.moves(p).filter((m) => m.do === "xharbour");
  assert.ok(up.every((m) => p.built[m.at] === s && !p.city[m.at]));
  // a settler ship on a free coast lands a village
  const ship = p.ex.ships.find((v) => v.owner === s), sh = shapeFor(p);
  ship.at = sh.edges.findIndex((e, n) => !discovering(p, n) && e.ends.some((c) => landingAt(p, c)) && p.ex.ships.every((v) => v.at !== n));
  assert.ok(ship.at >= 0);
  const free = glass.moves({ ...p, phase: "sail" }).filter((m) => m.do === "xland");
  assert.ok(free.length > 0, "a loaded ship beside free coast may land");
  for (const m of free) {
    const q = play({ ...p, phase: "sail" }, m).position;
    assert.equal(q.built[m.at], s); assert.ok(!q.ex.ships.some((v) => v.id === ship.id), "ship and settler back to the supply");
  }
  assert.ok(sh);
});

test("bot games end by reaching the points at every seat count", () => {
  for (const seats of [2, 3, 4, 5, 6]) for (const seed of ["a", "b"]) {
    const r = direct(glass, choose, { seed, options: { style: "classic", seats, explore: "landfall" } });
    assert.ok(r.over, `no end at ${seats} seats, seed ${seed}`);
    assert.equal(r.over.why, "reached the points", `${seats} seats, seed ${seed}`);
  }
});
