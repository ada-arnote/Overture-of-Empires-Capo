// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty, Traditional's traders add-on: the rivers scenario (ruling 200), rules version 15. Our own rivers, the
// crossings and bridges, coins for building by a river, the richest and poorest players, and the 12's hex yielding on 2.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canon, createMatch } from "../src/core/index.js";
import { glass } from "../src/games/glass/rules.js";
import { DESERT, NONE, cornerPoints, shapeFor } from "../src/games/glass/corner.js";
import { BRIDGES, riversAfter } from "../src/games/glass/rivers.js";
import { choose } from "../src/games/glass/bot.js";
import { direct } from "./fixtures/bots.js";

const start = (seats, more = {}, seed = "r") => createMatch(glass, { seed, options: { style: "classic", seats, rivers: "on", ...more } });

test("the rivers are off by default, and only without the fishermen, seafaring or cities", () => {
  const a = createMatch(glass, { seed: "r", options: { style: "classic", seats: 4 } }), b = createMatch(glass, { seed: "r", options: { style: "classic", seats: 4, rivers: "off" } });
  assert.equal(canon(a.position), canon(b.position));
  for (const more of [{ cities: "on" }, { sea: "four" }, { fish: "on" }]) assert.equal(start(4, more).position.rv, undefined, canon(more));
});

test("setup: our rivers from inland to the sea, the crossings, the marshes, the goods and numbers", () => {
  for (const [seats, sites, numbered, goods] of [[4, 7, 17, [4, 3, 2, 4, 4]], [3, 7, 17, [4, 3, 2, 4, 4]], [6, 10, 28, [6, 5, 5, 6, 6]]]) {
    for (const seed of ["a", "b", "c"]) {
      const p = start(seats, {}, seed).position, sh = shapeFor(p), rv = p.rv, inland = (i) => sh.near[i].length === 6 && sh.near[i].every((j) => p.land[j]);
      assert.equal(rv.sites.length, sites);
      assert.equal(new Set(rv.sites).size, sites);
      assert.equal(rv.marsh.length, 2);
      assert.ok(rv.marsh.includes(p.robber));
      for (const r of rv.rivers) {
        r.hexes.forEach((h, k) => assert.equal(inland(h), k < r.hexes.length - 1, `river hex ${k} of ${r.hexes.length}`));
        r.hexes.slice(1).forEach((h, k) => assert.ok(sh.near[r.hexes[k]].includes(h)));
      }
      const land = p.land.flatMap((l, i) => (l ? [i] : []));
      assert.deepEqual(land.filter((i) => p.good[i] === DESERT).sort(), [...rv.marsh].sort());
      assert.deepEqual([0, 1, 2, 3, 4].map((g) => land.filter((i) => p.good[i] === g).length), goods);
      assert.equal(land.filter((i) => p.num[i] > 0).length, numbered);
      if (seats <= 4) { assert.ok(!p.num.includes(2)); assert.equal(p.num[rv.both], 12); } else assert.equal(rv.both, NONE);
      assert.deepEqual(rv.coins, Array(seats).fill(0));
      assert.ok(rv.poor.every((v) => v === 1), "all at 0 coins: everyone the poorest");
    }
  }
});

test("walks: no road on a crossing, 3 bridges at most, coins never below 0, the points follow the coins", () => {
  for (const [seats, more] of [[4, {}], [6, {}], [2, { duo: "on" }], [3, { master: "on", events: "on" }]]) {
    direct(glass, choose, { seed: `rivers walk ${seats}`, options: { style: "classic", seats, rivers: "on", ...more }, tiers: ["random", "normal"], each: (p) => {
      const rv = p.rv;
      for (const m of glass.moves(p)) assert.ok(!(m.do === "road" && rv.sites.includes(m.at)), "a road offered on a crossing");
      for (let s = 0; s < seats; s++) assert.ok(rv.sites.filter((e) => p.road[e] === s).length <= BRIDGES);
      assert.ok(rv.coins.every((c) => c >= 0));
      const top = Math.max(...rv.coins), low = Math.min(...rv.coins);
      assert.equal(rv.rich, rv.coins.filter((c) => c === top).length === 1 ? rv.coins.indexOf(top) : NONE);
      assert.deepEqual(rv.poor, rv.coins.map((c) => (c === low ? 1 : 0)));
      for (let s = 0; s < seats; s++) assert.equal(p.tvp[s], (p.master === s ? 2 : 0) + (rv.rich === s ? 1 : 0) - (rv.poor[s] ? 2 : 0));
    } });
  }
});

test("the 12's hex yields on a 2 too", () => {
  const p = structuredClone(start(4).position), sh = shapeFor(p), c = sh.hexCorners[p.rv.both][0];
  p.built[c] = 0; p.robber = p.rv.marsh[0];
  const before = p.hands[0][p.good[p.rv.both]], events = [{ kind: "roll", n: 2 }, { kind: "harvest", n: 2, got: [], hexes: [] }];
  riversAfter(p, events);
  assert.equal(p.hands[0][p.good[p.rv.both]], before + 1);
  assert.ok(events.some((e) => e.kind === "harvest" && e.both === p.rv.both));
  assert.ok(cornerPoints(p, 0) >= 0);
});

test("bots play the rivers legally to the end, alone, with the variants, at five and six and for two", () => {
  for (const [seats, more] of [[4, {}], [3, { events: "on", master: "on", friendly: "on" }], [5, {}], [6, {}], [2, { duo: "on" }]]) {
    const r = direct(glass, choose, { seed: `rivers bots ${seats}`, options: { style: "classic", seats, rivers: "on", ...more }, tiers: ["random", "easy", "normal"] });
    assert.ok(r.over, `${seats} seats end`);
  }
});

test("the table has words for every river move and event", async () => {
  const { tradeLabel, tradeLine, tradeInfo, tradeRules } = await import("../site/glasstraders.js");
  const n = { hexName: (p, i) => `h${i}`, cornerName: (p, c) => `c${c}`, edgeName: (p, e) => `e${e}` }, seen = new Set();
  direct(glass, choose, { seed: "rivers words", options: { style: "classic", seats: 3, rivers: "on" }, tiers: ["random", "normal", "normal"], each: (p, ev, m) => {
    for (const x of glass.moves(p)) if (["bridge", "buygood", "buycoin"].includes(x.do)) { assert.match(tradeLabel(p, x, n), /\w/, x.do); seen.add(x.do); }
    for (const e of ev) if (["bridge", "coin", "buygood", "buycoin", "rich", "poor"].includes(e.kind)) { assert.match(tradeLine(e, p, 0, n), /\w/, e.kind); seen.add(e.kind); }
    for (const t of tradeInfo(p, 0, n)) assert.match(t, /\w/);
  } });
  for (const k of ["bridge", "buygood", "coin", "rich", "poor"]) assert.ok(seen.has(k), `${k}: ${[...seen].join(",")}`);
  assert.ok(tradeRules(start(4).position).some((t) => /drawn by us/.test(t)));
});
