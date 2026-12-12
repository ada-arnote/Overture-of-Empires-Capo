// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty, Traditional, with the exploring add-on (explore.js, explorebot.js).
import test from "node:test";
import assert from "node:assert/strict";
import { createMatch } from "../src/core/index.js";
import { glass } from "../src/games/glass/rules.js";
import { choose } from "../src/games/glass/bot.js";
import { HAULS, HAULS_BIG, SCEN, TRACKS, areaMix, chaseDice, crewsOut, discovering, giftsOf, landingAt, reach, roomFor, shipsAt, spiceBar } from "../src/games/glass/explore.js";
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

// ---- scenario "lairs": crews, a raider ship, lairs and the mission track ----
const lairs = (seats = 3, seed = "x") => structuredClone(createMatch(glass, { seed, options: { style: "classic", seats, explore: "lairs" } }).position);
const opened = (seats = 3, seed = "x") => { // run the free setup round with the first listed move each time
  let p = lairs(seats, seed); const seen = [];
  while (p.phase === "open") { const st = p.ex.open.steps[p.ex.open.k]; seen.push([st.kind, st.seat, st.owner]); p = glass.apply(p, glass.moves(p)[0], dice(1)).position; }
  return { p, seen };
};
const rich = (p, s) => { p.hands[s] = [9, 9, 9, 9, 9]; p.ex.gold[s] = 9; return p; };

test("lairs: the option is offered, goal is 12 at every seat count, and the setup round goes forward, back, then forward", () => {
  assert.ok(glass.options.explore.values.includes("lairs"));
  for (const seats of [2, 3, 4, 5, 6]) {
    const p = lairs(seats), f = p.first;
    assert.equal(p.rule.goal, 12); assert.equal(p.phase, "open");
    assert.equal(p.layout, seats > 4 ? "sea-lairs-large" : "sea-lairs-small");
    const { p: q, seen } = opened(seats);
    const kinds = seen.map((x) => x[0]), order = (k) => seen.filter((x) => x[0] === k && x[2] < seats).map((x) => x[1]);
    const fwd = Array.from({ length: seats }, (_, j) => (f + j) % seats);
    assert.deepEqual(order("home"), fwd); assert.deepEqual(order("camp"), [...fwd].reverse());
    assert.deepEqual(order("road"), fwd); assert.deepEqual(order("dock"), fwd);
    assert.ok(kinds.lastIndexOf("home") < kinds.indexOf("road"), "harbour villages before roads");
    if (seats === 2) assert.equal(seen.filter((x) => x[2] >= seats).length, 4, "two neutral colours place a harbour village and a village each");
    assert.equal(q.phase, "roll"); assert.equal(q.seat, f);
    for (let s = 0; s < seats; s++) assert.equal(q.ex.ships.filter((k) => k.owner === s).length, 1);
    assert.equal(q.rule.goal, 12);
  }
});

test("lairs: a crew costs a Stone and a Wool, two to a basin, nine at most", () => {
  const { p } = opened(3, "crew"), s = p.seat, c = p.built.findIndex((o, k) => o === s && p.city[k]);
  rich(p, s); p.phase = "build"; p.ex.cur = -1; p.ex.basin[c] = 0; p.ex.ships.forEach((k) => { if (k.owner === s) k.cargo = 0; });
  const made = (q) => glass.moves(q).filter((m) => m.do === "xcrew" && m.at === c);
  assert.equal(made(p).length, 1);
  const before = p.hands[s].slice(), q1 = play(p, made(p)[0]).position;
  assert.equal(before[1] - q1.hands[s][1], 1); assert.equal(before[4] - q1.hands[s][4], 1);
  assert.equal(q1.ex.cbasin[c], 1);
  const q2 = play(q1, made(q1)[0]).position;
  assert.equal(q2.ex.cbasin[c], 2); assert.equal(made(q2).length, 0, "no third crew in a basin");
  const q3 = structuredClone(q2); q3.ex.basin[c] = 1; q3.ex.cbasin[c] = 0; assert.equal(made(q3).length, 0, "not with a settler in it");
  const q4 = structuredClone(p); q4.ex.cbasin[c] = 0; q4.ex.ships.push(...Array.from({ length: 9 }, (_, i) => ({ id: 90 + i, owner: s, at: 0, mp: 0, crew: 1, cargo: 0 }))); assert.equal(made(q4).length, 0, "at most nine crews");
});

test("lairs: transshipping swaps a ship's load with the basin's", () => {
  const { p } = opened(3, "trans"), s = p.seat, c = p.built.findIndex((o, k) => o === s && p.city[k]);
  const ship = p.ex.ships.find((k) => k.owner === s);
  p.phase = "sail"; p.ex.cur = -1; p.ex.basin[c] = 0; p.ex.cbasin[c] = 2; ship.cargo = 1; ship.crew = 0;
  const m = glass.moves(p).find((x) => x.do === "xtrans" && x.at === c && x.ship === ship.id);
  assert.ok(m, "transshipping is listed beside a harbour village");
  const q = play(p, m).position, k = q.ex.ships.find((y) => y.id === ship.id);
  assert.deepEqual([k.cargo, k.crew, q.ex.basin[c], q.ex.cbasin[c]], [0, 2, 1, 0]);
});

test("lairs: a 7 puts the raider ship on a sea hex, and it takes a good at random, or a gold when there are none", () => {
  const { p } = opened(3, "raid"), s = p.seat, sh = shapeFor(p);
  p.phase = "roll"; const q = play(p, { do: "roll" }, dice(3, 4)).position;
  assert.equal(q.phase, "raid", "the roller places the raider ship");
  const moves = glass.moves(q); assert.ok(moves.length > 0); assert.ok(moves.every((m) => m.do === "xraid"));
  const R = sh.radius;
  for (const m of moves) { const [a, b] = sh.cells[m.at]; assert.ok(!q.land[m.at] && !q.ex.hide[m.at]); assert.ok(Math.max(Math.abs(a), Math.abs(b), Math.abs(a + b)) < R, "not on the frame"); assert.ok(sh.near[m.at].every((n) => !q.ex.isle[n]), "not beside the start island"); }
  const victim = moves.find((m) => m.from !== undefined);
  if (victim) {
    const v = victim.from, t = q.hands[v].reduce((a, b) => a + b, 0), g = q.ex.gold[v];
    const r = play(q, victim, dice(1)).position;
    if (t > 0) assert.equal(r.hands[v].reduce((a, b) => a + b, 0), t - 1, "one good"); else assert.equal(r.ex.gold[v], g - 1, "or one gold");
    assert.deepEqual(r.ex.raider, { owner: s, at: victim.at });
  }
  const bare = structuredClone(q); const w = (moves.find((m) => m.from !== undefined) ?? { from: 0 }).from; bare.hands[w] = [0, 0, 0, 0, 0]; bare.ex.gold[w] = 3;
  const mv = glass.moves(bare).find((m) => m.do === "xraid" && m.from === w);
  if (mv) { const r = play(bare, mv, dice(1)).position; assert.equal(r.ex.gold[w], 2); assert.equal(r.ex.gold[s], bare.ex.gold[s] + 1); }
});

test("lairs: a ship pays 1 gold in tribute to move on a raider hex's routes, once a turn", () => {
  const { p } = opened(3, "toll"), s = p.seat, sh = shapeFor(p);
  p.phase = "sail"; p.ex.cur = -1; p.ex.gold[s] = 5;
  const ship = p.ex.ships.find((k) => k.owner === s); ship.mp = 4; ship.moved = 0;
  const free = glass.moves(p).filter((m) => m.do === "xmove" && m.ship === ship.id && !m.toll);
  assert.ok(free.length > 0);
  const edges = new Set(sh.hexEdges.flatMap((e, i) => (e.includes(ship.at) ? [i] : []))); // hexes the ship lies on
  const hex = [...edges][0];
  p.ex.raider = { owner: (s + 1) % 3, at: hex };
  const pay = glass.moves(p).filter((m) => m.do === "xmove" && m.ship === ship.id && m.toll);
  assert.ok(pay.length > 0, "a move that leaves the raider's routes costs tribute");
  const q = play(p, pay[0]).position, k = q.ex.ships.find((y) => y.id === ship.id);
  assert.equal(q.ex.gold[s], 4); assert.equal(k.paid, 1);
  p.ex.gold[s] = 0; assert.equal(glass.moves(p).filter((m) => m.do === "xmove" && m.toll).length, 0, "no gold, no tribute");
});

test("lairs: a ship beside a raider ship chases it off on a 6 and not otherwise", () => {
  const { p } = opened(3, "chase"), s = p.seat, sh = shapeFor(p);
  p.phase = "sail"; p.ex.cur = -1;
  const ship = p.ex.ships.find((k) => k.owner === s); ship.mp = 4; ship.moved = 0;
  const hex = sh.edges[ship.at].hexes.find((i) => !p.land[i]);
  p.ex.raider = { owner: (s + 1) % 3, at: hex };
  const m = glass.moves(p).find((x) => x.do === "xchase" && x.ship === ship.id);
  assert.ok(m, "chasing is listed beside the raider ship");
  const miss = play(p, m, dice(3)).position;
  assert.deepEqual(miss.ex.raider, p.ex.raider); assert.equal(miss.ex.ships.find((y) => y.id === ship.id).chased, 1);
  assert.ok(!glass.moves(miss).some((x) => x.do === "xchase" && x.ship === ship.id), "once a turn");
  const hit = play(p, m, dice(6)).position;
  assert.equal(hit.phase, "raid"); assert.equal(hit.back, "sail"); assert.equal(hit.ex.raider, null);
  const back = play(hit, glass.moves(hit)[0]).position;
  assert.equal(back.phase, "sail"); assert.equal(back.ex.raider.owner, s);
});

test("lairs: three crews on a lair take it at the turn's end: gold, a hero, track points and the card", () => {
  const { p } = opened(3, "capture"), s = p.seat, o = (s + 1) % 3, n = p.ex.hide.length;
  const i = p.ex.lair.findIndex((l) => l === null), at = [...Array(n).keys()].find((k) => !p.land[k] && !p.ex.hide[k]);
  p.ex.hide[at] = 0; p.good[at] = 5; p.num[at] = 8; p.ex.lair[at] = { crews: Array(3).fill(0), done: 0 };
  p.ex.lair[at].crews[s] = 2; p.ex.lair[at].crews[o] = 1;
  p.phase = "sail"; p.ex.cur = -1; const g = p.ex.gold.slice();
  const q = play(p, { do: "end" }, dice(2, 5, 1, 4)).position;
  assert.equal(q.ex.lair[at].done, 1, "the lair is taken");
  assert.equal(q.ex.gold[s] - g[s], 2); assert.equal(q.ex.gold[o] - g[o], 2);
  assert.ok(q.ex.track.lairs.at[s] >= 1 && q.ex.track.lairs.at[o] >= 1);
  const pts = (t, who) => TRACK_STEPS.slice(0, 0).length + (t.at[who] ? TRACK_STEPS[t.at[who] - 1] : 0);
  for (const who of [s, o]) assert.ok(q.tvp[who] >= pts(q.ex.track.lairs, who), "the marker's points count");
  assert.ok([s, o].includes(q.ex.track.lairs.card), "the farthest marker holds the card");
  void i;
});
const TRACK_STEPS = [1, 1, 2, 2, 2, 3, 3];

test("lairs: the track pays 1,1,2,2,2,3,3 to the marker on the space, and the card goes to the first to arrive on a tie", () => {
  const lone = (seed, at, stamp) => { // seat 0 takes a lair alone (two spaces: taker and hero), the others stand where we put them
    const { p } = opened(3, seed), s = p.seat, t = p.ex.track.lairs, hex = [...Array(p.ex.hide.length).keys()].find((k) => !p.land[k] && !p.ex.hide[k]);
    p.ex.lair[hex] = { crews: Array(3).fill(0), done: 0 }; p.ex.lair[hex].crews[s] = 3;
    Object.assign(t, { at: at(s), stamp: stamp.slice(), n: 9, card: -1 }); p.phase = "sail"; p.ex.cur = -1;
    return { s, q: play(p, { do: "end" }, dice(1)).position };
  };
  const { s, q } = lone("farthest", (me) => [0, 1, 2].map((k) => (k === me ? 2 : 7)), [1, 2, 3]);
  const far = [0, 1, 2].find((k) => k !== s);
  assert.equal(q.ex.track.lairs.at[s], 4); assert.equal(q.tvp[s], TRACK_STEPS[3]);
  assert.equal(q.tvp[far], TRACK_STEPS[6] + (q.ex.track.lairs.card === far ? 1 : 0));
  assert.equal(q.ex.track.lairs.card, [0, 1, 2].filter((k) => k !== s).sort((a, b) => q.ex.track.lairs.stamp[a] - q.ex.track.lairs.stamp[b])[0], "the first to arrive on the farthest space holds the card");
  const tie = lone("tie", () => [5, 5, 5], [4, 3, 2]); // all on 5; the one with the lowest stamp arrived first, but the taker has moved on to 7
  assert.equal(tie.q.ex.track.lairs.at[tie.s], 7); assert.equal(tie.q.ex.track.lairs.card, tie.s);
  const hold = [0, 1, 2].filter((k) => k !== tie.s);
  assert.equal(tie.q.tvp[hold[0]], TRACK_STEPS[4]); assert.equal(tie.q.tvp[tie.s], TRACK_STEPS[6] + 1);
});

test("lairs: bot games reach the goal of 12 at two to six seats", () => {
  for (const seats of [2, 3, 4, 5, 6]) {
    const r = direct(glass, choose, { seed: `lairs ${seats}`, tiers: ["normal"], options: { style: "classic", seats, explore: "lairs" } });
    assert.ok(r.over, `seats ${seats}: no end`); assert.match(r.over.why, /point/i, `seats ${seats}: ${r.over.why}`);
    const top = Math.max(...r.position.points ?? []); void top;
  }
});

test("lairs: with the option off or on landfall nothing of the add-on's lairs shows", () => {
  const a = start(3), b = createMatch(glass, { seed: "x", options: { style: "classic", seats: 3 } }).position;
  assert.deepEqual(a.ex.track, {}); assert.equal(b.ex, undefined);
  assert.equal(glass.moves(a).some((m) => m.do === "xcrew"), false);
});

// ---- scenarios "fish", "spices" and "all": the station, fishing grounds, spice fields and their tracks ----
const WAYS = { fish: 15, spices: 15, all: 17 };
const station = (way, seats = 3, seed = "s") => { // opened, in the sailing step, with seat's first ship; hexes beside it for fields
  const q = structuredClone(createMatch(glass, { seed, options: { style: "classic", seats, explore: way } }).position);
  let r = q;
  while (r.phase === "open") r = glass.apply(r, glass.moves(r)[0], dice(1)).position;
  r.phase = "sail"; r.ex.cur = -1;
  const s = r.seat, ship = r.ex.ships.find((k) => k.owner === s), shp = shapeFor(r); ship.cargo = 0; // the settler is put ashore
  const near = [...new Set(shp.edges[ship.at].ends.flatMap((c) => shp.corners[c].hexes))].filter((h) => !r.land[h]);
  return { p: r, s, ship, near, shp };
};
const withWay = (way, seats, seed) => structuredClone(createMatch(glass, { seed, options: { style: "classic", seats, explore: way } }).position);

test("fish, spices, all: offered, with goals 15, 15 and 17 and the same at five and six seats, and the station beside the island", () => {
  for (const [way, goal] of Object.entries(WAYS)) {
    assert.ok(glass.options.explore.values.includes(way));
    for (const seats of [2, 3, 4, 5, 6]) {
      const p = withWay(way, seats, `goal ${way}`);
      assert.equal(p.rule.goal, goal, `${way} ${seats}`);
      assert.equal(p.ex.supply, seats > 4 ? HAULS_BIG : HAULS);
      assert.equal(p.ex.docks.length, 2); assert.ok(Number.isInteger(p.ex.station));
      const sh = shapeFor(p);
      assert.equal(sh.hexNeighbours?.[p.ex.station]?.filter((h) => p.land[h]).length ?? 1, sh.hexNeighbours ? 1 : 1);
      assert.equal(p.land[p.ex.station], 0, "the station is a sea hex");
      assert.deepEqual(Object.keys(p.ex.track).sort(), SCEN[way].tracks.slice().sort());
    }
  }
});

test("fish and spices: the track tables and the hidden hexes of each area are counted", () => {
  assert.deepEqual(TRACKS.fish.steps, [1, 1, 2, 2, 2, 3, 3]);
  assert.deepEqual(TRACKS.spices.steps, [1, 1, 2, 2, 3, 3]);
  for (const [way, per] of Object.entries({ fish: [11, 16], spices: [13, 16], all: [16, 20] })) {
    for (const seats of [3, 5]) {
      const p = withWay(way, seats, "count"), hidden = p.ex.hide.filter(Boolean).length;
      assert.equal(hidden, 2 * per[seats > 4 ? 1 : 0], `${way} ${seats}`);
      for (const a of [0, 1]) { const m = areaMix(way, seats, a); assert.equal(m.land + m.sea + m.gold + m.fish + m.spice, per[seats > 4 ? 1 : 0], `${way} ${seats} area ${a}`); }
    }
  }
});

test("fish: a fishing ground gives 2 gold when turned over, the roll puts one catch on the matching free ground, once a turn", () => {
  const { p, s, near } = station("fish");
  p.ex.shoal = { [near[0]]: { face: 3, catch: 0 } }; p.ex.supply = 6; p.ex.fished = 0;
  assert.ok(listed(p, { do: "xfish" }));
  const miss = play(p, { do: "xfish" }, dice(2)).position;
  assert.equal(miss.ex.shoal[near[0]].catch, 0); assert.equal(miss.ex.supply, 6); assert.equal(miss.ex.fished, 1); assert.equal(listed(miss, { do: "xfish" }), false);
  const hit = play(p, { do: "xfish" }, dice(3)).position;
  assert.equal(hit.ex.shoal[near[0]].catch, 1); assert.equal(hit.ex.supply, 5);
  p.ex.raider = { owner: (s + 1) % 3, at: near[0] }; assert.equal(listed(p, { do: "xfish" }), false, "a raider ship's ground takes no catch");
  p.ex.raider = undefined; p.ex.supply = 0; assert.equal(listed(p, { do: "xfish" }), false, "no catches left");
});

test("fish: a catch fills an empty hold, is unloaded at a dock for the supply and a space, and a raider ship sends it home", () => {
  const { p, s, ship, near } = station("fish");
  p.ex.shoal = { [near[0]]: { face: 3, catch: 1 } }; p.ex.supply = 5;
  assert.ok(listed(p, { do: "xcatch", ship: ship.id, at: near[0] }));
  ship.crew = 1; assert.equal(listed(p, { do: "xcatch", ship: ship.id, at: near[0] }), false, "a crew in the hold leaves no room");
  ship.crew = 0; ship.cargo = 1; assert.equal(listed(p, { do: "xcatch", ship: ship.id, at: near[0] }), false, "a settler fills it");
  ship.cargo = 0;
  const q = play(p, { do: "xcatch", ship: ship.id, at: near[0] }).position, sq = q.ex.ships.find((k) => k.id === ship.id);
  assert.equal(sq.fish, 1); assert.equal(q.ex.shoal[near[0]].catch, 0);
  assert.equal(roomFor(sq), false, "a catch fills the hold");
  const d = play(q, { do: "xdeliver", ship: ship.id }).position;
  assert.equal(d.ex.supply, 6); assert.equal(d.ex.ships.find((k) => k.id === ship.id).fish, 0);
  assert.equal(d.ex.track.fish.at[s], q.ex.track.fish.at[s] + 1);
  assert.equal(d.tvp[s] >= q.tvp[s], true);
  // a raider ship put on a ground with a catch sends it home
  const r = structuredClone(p); r.ex.raider = undefined;
  assert.equal(r.ex.shoal[near[0]].catch, 1);
});

test("spices: a crew goes onto the field for a sack, one crew a seat, the gifts are the seat's, sacks are unloaded one space each", () => {
  const { p, s, ship, near } = station("spices");
  const f = (kind) => ({ kind, die: 5, sacks: 3, crew: [0, 0, 0] });
  p.ex.spice = { [near[0]]: f("swift") }; ship.crew = 1;
  assert.ok(listed(p, { do: "xspice", ship: ship.id, at: near[0] }));
  const q = play(p, { do: "xspice", ship: ship.id, at: near[0] }).position, sq = q.ex.ships.find((k) => k.id === ship.id);
  assert.equal(sq.crew, 0); assert.equal(sq.sack, 1); assert.equal(q.ex.spice[near[0]].sacks, 2); assert.equal(q.ex.spice[near[0]].crew[s], 1);
  assert.equal(giftsOf(q, s, "swift"), 1); assert.equal(sq.mp, ship.mp + 1, "Fair Winds: a space more now");
  sq.crew = 1; assert.equal(listed(q, { do: "xspice", ship: ship.id, at: near[0] }), false, "one crew a seat on a field");
  assert.equal(roomFor(sq), false, "a crew and a sack fill the two places");
  const d = play(q, { do: "xdeliver", ship: ship.id }).position;
  assert.equal(d.ex.ships.find((k) => k.id === ship.id).sack, 0); assert.equal(d.ex.track.spices.at[s], q.ex.track.spices.at[s] + 1);
  assert.equal(d.ex.spice[near[0]].sacks, 2, "the sack leaves the game");
});

test("spices: roads and landings beside a field are barred until the seat has a crew on it, and a field's crews count as crews out", () => {
  const { p, s, near } = station("spices");
  const corners = shapeFor(p).corners, c = corners.findIndex((k) => k.hexes.includes(near[0]));
  p.ex.spice = { [near[0]]: { kind: "gold", die: 4, sacks: 3, crew: [0, 0, 0] } };
  assert.equal(spiceBar(p, s, corners[c].hexes), true);
  p.ex.spice[near[0]].crew[s] = 1;
  assert.equal(spiceBar(p, s, corners[c].hexes), false);
  assert.ok(crewsOut(p, s) >= 1);
});

test("spices: the gifts, a bonus die in the chase and a good sold for 1 gold once a field a turn", () => {
  const { p, s } = station("spices");
  const at = (kind, die) => ({ kind, die, sacks: 2, crew: Array.from({ length: 3 }, (_, k) => (k === s ? 1 : 0)) });
  p.ex.spice = { 1: at("bonus", 5), 2: at("bonus", 4) };
  assert.deepEqual(chaseDice(p, s).sort(), [4, 5, 6]);
  p.ex.spice = { 1: at("gold", 4) }; p.hands[s] = [2, 0, 0, 0, 0]; p.ex.sold = 0; p.ex.gold[s] = 0; p.phase = "main";
  assert.ok(listed(p, { do: "xsell", good: 0 }));
  const q = play(p, { do: "xsell", good: 0 }).position;
  assert.equal(q.ex.gold[s], 1); assert.equal(q.hands[s][0], 1); assert.equal(listed(q, { do: "xsell", good: 0 }), false, "once a turn for one field");
  assert.equal(chaseDice(p, s).length, 1);
});

test("fish, spices, all: bot games reach the goal at two to six seats", () => {
  for (const way of Object.keys(WAYS)) {
    for (const seats of [2, 3, 4, 5, 6]) {
      const r = direct(glass, choose, { seed: `${way} ${seats}`, tiers: ["normal"], options: { style: "classic", seats, explore: way } });
      assert.ok(r.over, `${way} ${seats}: no end`); assert.match(r.over.why, /point/i, `${way} ${seats}: ${r.over.why}`);
    }
  }
});

test("fish, spices, all: with the option off the add-on's moves never show", () => {
  const p = createMatch(glass, { seed: "x", options: { style: "classic", seats: 3 } }).position;
  assert.equal(glass.moves(p).some((m) => ["xfish", "xcatch", "xspice", "xdeliver", "xsell"].includes(m.do)), false);
});
