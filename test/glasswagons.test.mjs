// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty's wagons (the traders' title scenario, ruling 200): the board, the movement costs and tolls, the drive-off,
// upgrades, deliveries, the deck, goal 13, and legal bot games at every seat count.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMatch } from "../src/core/index.js";
import { glass } from "../src/games/glass/rules.js";
import { DESERT, NONE, shapeFor } from "../src/games/glass/corner.js";
import { DECK, DELIVERY, DEST, MOVE, UPGRADE, pathsOf, stepCost, wagonPoints } from "../src/games/glass/wagons.js";
import { choose } from "../src/games/glass/bot.js";
import { direct } from "./fixtures/bots.js";

const start = (seats, seed = "w", extra = {}) => createMatch(glass, { seed, options: { style: "classic", seats, wagons: "on", ...extra } }).position;
/** A position in the wagon phase for seat 0, with a wagon at a plaza's neighbour. */
function ready(seats = 3) {
  const p = structuredClone(start(seats)), sh = shapeFor(p), wg = p.wg;
  p.phase = "wagon"; p.seat = p.active = 0; p.held = p.held.map(() => []);
  wg.mp = 7; wg.drove = []; wg.place = NONE; wg.grain = 0; wg.extra = 0;
  return { p, sh, wg };
}

test("the board: three trade hexes with no number, no 2 or 12, three barbarians, 12 tokens a stack, goal 13", () => {
  for (const [seats, L, tokens, deck] of [[4, "base", 12, 24], [6, "big", 18, 36]]) {
    const p = start(seats), wg = p.wg;
    assert.equal(wg.hex.length, 3);
    for (const h of wg.hex) { assert.equal(p.good[h], DESERT); assert.equal(p.num[h], 0); }
    assert.ok(!p.num.some((n, i) => p.land[i] && (n === 2 || n === 12)));
    assert.equal(wg.bar.length, 3); assert.equal(new Set(wg.bar).size, 3);
    assert.deepEqual(wg.st.map((t) => t.length), [tokens, tokens, tokens]);
    assert.equal(p.deck.length, deck); assert.equal(p.robber, NONE);
    assert.equal(p.rule.goal, 13);
    assert.deepEqual(wg.gold, Array(seats).fill(5));
  }
  assert.equal(start(4, "w", { master: "on" }).rule.goal, 14);
});

test("off by default, and not with the other scenarios", () => {
  assert.equal(createMatch(glass, { seed: "b", options: { style: "classic", seats: 4 } }).position.wg, undefined);
  for (const o of [{ barbarians: "on" }, { rivers: "on" }, { caravans: "on" }, { fish: "on" }]) assert.equal(start(4, "w", o).wg, undefined);
  assert.equal(start(2, "w", { duo: "on" }).duo, undefined, "no game for two");
});

test("the deck has the listed cards and no Longest Road is awarded", () => {
  const p = start(4), n = {};
  for (const k of p.deck) n[k] = (n[k] ?? 0) + 1;
  assert.deepEqual(n, DECK.base);
  const r = direct(glass, choose, { seed: "w4", options: { style: "classic", seats: 4, wagons: "on" }, each(q) { assert.equal(q.longest, NONE); } });
  assert.ok(r.over);
});

test("movement costs: 2 on an empty path, 1 on your road, 1 and a gold on a rival's, 2 more for a barbarian", () => {
  const { p, sh, wg } = ready(), free = pathsOf(p).find((e) => !wg.bar.includes(e) && p.road[e] === NONE);
  assert.deepEqual(stepCost(p, 0, free), { cost: 2, toll: NONE });
  p.road[free] = 0; assert.deepEqual(stepCost(p, 0, free), { cost: 1, toll: NONE });
  p.road[free] = 1; assert.deepEqual(stepCost(p, 0, free), { cost: 1, toll: 1 });
  wg.bar[0] = free; assert.deepEqual(stepCost(p, 0, free), { cost: 3, toll: 1 });
  assert.ok(sh);
});

test("a step along a rival's road pays them a gold, and an empty-handed wagon cannot", () => {
  const { p, sh, wg } = ready(), c = wg.plaza[0], e = sh.corners[c].edges.find((x) => pathsOf(p).includes(x) && !wg.bar.includes(x));
  wg.at[0] = sh.edges[e].ends.find((x) => x !== c); p.road[e] = 1;
  const { tradersMoves, tradersApply } = awaitImport, ms = tradersMoves(p);
  const step = ms.find((m) => m.do === "wmove" && m.at === e);
  assert.ok(step);
  const q = tradersApply(p, step, { die: () => 1, below: () => 0, pick: (a) => a[0], shuffle: (a) => a }).position;
  assert.equal(q.wg.gold[0], 4); assert.equal(q.wg.gold[1], 6); assert.equal(q.wg.mp, 0, "a plaza ends the move");
  p.wg.gold[0] = 0;
  assert.ok(!tradersMoves(p).some((m) => m.do === "wmove" && m.at === e));
});

test("a wagon stops on a plaza: it takes a token, then delivers it for a point and gold by level", () => {
  const { p, sh, wg } = ready(), c = wg.plaza[1], e = sh.corners[c].edges.find((x) => pathsOf(p).includes(x) && !wg.bar.includes(x));
  wg.at[0] = sh.edges[e].ends.find((x) => x !== c); p.road[e] = 0; wg.lvl[0] = 3;
  const d = { die: () => 1, below: () => 0, pick: (a) => a[0], shuffle: (a) => a };
  let q = awaitImport.tradersApply(p, { do: "wmove", at: e, to: c }, d).position;
  const w = q.wg.carry[0];
  assert.ok(w !== NONE); assert.equal(q.wg.mp, 0); assert.equal(q.wg.st[1].length, 11);
  q = structuredClone(q); q.wg.at[0] = sh.edges[e].ends.find((x) => x !== c); q.wg.mp = 7;
  q.wg.carry[0] = 2; // marble goes to the castle, not here
  assert.equal(DEST[2], 0);
  q.wg.carry[0] = 0; // tools go to the quarry, which is here
  const r = awaitImport.tradersApply(q, { do: "wmove", at: e, to: c }, d);
  assert.equal(r.position.wg.pts[0], 1); assert.equal(r.position.wg.gold[0], 5 + DELIVERY[2]);
  assert.ok(r.position.wg.carry[0] !== NONE, "a new token is drawn at the plaza");
  assert.equal(wagonPoints(r.position, 0), 1);
});

test("upgrades cost by level and level 5 scores a point", () => {
  const { p } = ready();
  p.phase = "main"; p.hands[0] = [0, 9, 9, 0, 9];
  const { tradersMoves, tradersApply } = awaitImport, d = { die: () => 1, below: () => 0, pick: (a) => a[0], shuffle: (a) => a };
  let q = p;
  for (let lvl = 2; lvl <= 5; lvl++) {
    const m = tradersMoves(q).find((x) => x.do === "wup"); assert.ok(m, `level ${lvl}`);
    const before = q.hands[0].slice(); q = tradersApply(q, m, d).position;
    assert.equal(q.wg.lvl[0], lvl);
    assert.deepEqual(before.map((v, g) => v - q.hands[0][g]), UPGRADE[lvl]);
  }
  assert.ok(!tradersMoves(q).some((x) => x.do === "wup"));
  assert.equal(q.tvp[0], 1);
});

test("a drive-off needs level 2 and a die on the card; the barbarian is then placed anywhere empty", () => {
  const { p, sh, wg } = ready(), c = wg.at[0] === NONE ? wg.plaza[0] : wg.at[0];
  const e = sh.corners[c].edges.find((x) => pathsOf(p).includes(x)); wg.at[0] = c; wg.bar[0] = e;
  const { tradersMoves, tradersApply } = awaitImport;
  assert.ok(!tradersMoves(p).some((m) => m.do === "wdrive"), "level 1 cannot");
  wg.lvl[0] = 2;
  const drive = tradersMoves(p).find((m) => m.do === "wdrive"); assert.ok(drive);
  const miss = tradersApply(p, drive, { die: () => 5 }).position;
  assert.equal(miss.wg.bar[0], e); assert.ok(!tradersMoves(miss).some((m) => m.do === "wdrive"), "once for each barbarian");
  const hit = tradersApply(p, drive, { die: () => 6 }).position;
  assert.equal(hit.wg.place, 0);
  assert.ok(tradersMoves(hit).every((m) => m.do === "wplace"));
});

test("the move points of each level, and grain buys 2 more once", () => {
  assert.deepEqual(MOVE, [4, 5, 6, 7, 7]);
  const { p } = ready(); p.hands[0][0] = 2; p.wg.at[0] = p.wg.plaza[0];
  const { tradersMoves, tradersApply } = awaitImport, d = { die: () => 1 };
  const q = tradersApply(p, { do: "wbuy" }, d).position;
  assert.equal(q.wg.mp, 9); assert.ok(!tradersMoves(q).some((m) => m.do === "wbuy"));
});

test("a 7: the roller moves a barbarian; onto a rival's road it takes a card", () => {
  const { p, wg } = ready();
  const e = pathsOf(p).find((x) => !wg.bar.includes(x)); p.road[e] = 1; p.hands[1] = [0, 0, 1, 0, 0];
  p.phase = "robber"; p.then = "main";
  const { tradersMoves, tradersApply } = awaitImport;
  const m = tradersMoves(p).find((x) => x.do === "wbar" && x.to === e); assert.ok(m);
  const q = tradersApply(p, m, { below: () => 0 }).position;
  assert.equal(q.phase, "main"); assert.equal(q.hands[0][2], 1); assert.equal(q.hands[1][2], 0);
});

test("gold buys a good twice a turn, and 4 alike buy a gold", () => {
  const { p } = ready(); p.phase = "main"; p.hands[0] = [4, 0, 0, 0, 0];
  const { tradersMoves, tradersApply } = awaitImport, d = { die: () => 1 };
  let q = tradersApply(p, tradersMoves(p).find((m) => m.do === "wbuygold"), d).position;
  assert.equal(q.wg.gold[0], 6);
  for (let k = 0; k < 2; k++) q = tradersApply(q, tradersMoves(q).find((m) => m.do === "wbuygood"), d).position;
  assert.ok(!tradersMoves(q).some((m) => m.do === "wbuygood"));
});

test("bot games with the wagons play legally to the end at every seat count", () => {
  for (const seats of [2, 3, 4, 5, 6]) {
    const seen = new Set();
    const r = direct(glass, choose, { seed: `w${seats}`, options: { style: "classic", seats, wagons: "on" }, each(p, events) { for (const e of events) seen.add(e.kind); } });
    assert.ok(r.over, `${seats} seats finish`);
    for (const k of ["wmove", "load", "deliver", "wbar"]) assert.ok(seen.has(k), `${seats} seats: ${k}`);
  }
});

const awaitImport = await import("../src/games/glass/traders.js");
