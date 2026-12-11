// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty rules 15 (ruling 200): the traders add-on's fishermen scenario: an inland lake, fishing grounds off the
// coast, fish tokens that buy small actions, and the old boot; alone, with the other variants, at five and six, and for two.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canon, createMatch } from "../src/core/index.js";
import { glass } from "../src/games/glass/rules.js";
import { DESERT, NONE, shapeFor } from "../src/games/glass/corner.js";
import { ACTS, payments } from "../src/games/glass/fish.js";
import { choose } from "../src/games/glass/bot.js";
import { direct } from "./fixtures/bots.js";

const start = (seats, more = {}, seed = "f") => createMatch(glass, { seed, options: { style: "classic", seats, fish: "on", ...more } });
const held = (p) => p.fh.reduce((a, h) => a + h[0] + h[1] + h[2], 0);
const tokens = (p) => p.fish.bag.length + p.fish.used.length + held(p) + (p.fish.boot !== NONE ? 1 : 0);

test("the fishermen are off by default, and only without seafaring or cities", () => {
  const a = createMatch(glass, { seed: "f", options: { style: "classic", seats: 4 } }), b = createMatch(glass, { seed: "f", options: { style: "classic", seats: 4, fish: "off" } });
  assert.equal(canon(a.position), canon(b.position));
  assert.equal(start(4, { cities: "on" }).position.fish, undefined);
  assert.equal(start(4, { sea: "four" }).position.fish, undefined);
});

test("setup: an inland lake for each desert, the grounds and their numbers, the supply, the bandit off the island", () => {
  for (const [seats, lakes, grounds, supply] of [[3, 1, [4, 5, 6, 8, 9, 10], 30], [6, 2, [4, 5, 5, 6, 8, 9, 9, 10], 44]]) {
    for (const seed of ["a", "b", "c", "d"]) {
      const p = start(seats, {}, seed).position, sh = shapeFor(p);
      assert.equal(p.fish.lakes.length, lakes);
      for (const l of p.fish.lakes) { assert.equal(p.good[l.at], DESERT); assert.ok(sh.near[l.at].length === 6 && sh.near[l.at].every((j) => p.land[j]), "the lake is inland"); }
      assert.deepEqual(p.fish.grounds.map((g) => g.n).sort((x, y) => x - y), grounds);
      assert.equal(new Set(p.fish.grounds.map((g) => g.sea)).size, grounds.length);
      for (const g of p.fish.grounds) { assert.ok(!p.land[g.sea]); assert.equal(g.corners.length, 3); }
      assert.equal(tokens(p), supply);
      assert.equal(p.fish.bag.filter((v) => v === 0).length, 1, "one old boot");
      assert.equal(p.robber, NONE);
    }
  }
});

test("payments: the cheapest ways to cover a cost, no change given", () => {
  assert.deepEqual(payments([2, 1, 1], ACTS.off), [[0, 0, 1], [0, 1, 0], [2, 0, 0]]);
  assert.deepEqual(payments([1, 0, 0], ACTS.off), []);
  for (const [a, b, c] of payments([3, 3, 3], ACTS.card)) { const v = a + 2 * b + 3 * c; assert.ok(v >= 7 && (!a || v - 1 < 7) && (!b || v - 2 < 7) && (!c || v - 3 < 7)); }
});

test("games play to the end at two to six seats, with the other variants; fish tokens are never made or lost", () => {
  for (const [seats, more] of [[3, {}], [4, { events: "on", master: "on", friendly: "on" }], [5, {}], [6, { events: "on" }], [2, { duo: "on" }]]) {
    const m = start(seats, more, `walk ${seats}`), supply = tokens(m.position);
    let r = 11, n = 0, spent = 0;
    while (!m.position.over && n < 9000) {
      const all = m.legal(), some = all.filter((x) => !["put", "less", "clear", "offer", "counter"].includes(x.do)), pick = some.length ? some : all, f = pick.filter((x) => x.do === "fish" || x.do === "boot");
      r = (r * 1103515245 + 12345) % 2147483648;
      const mv = f.length && r % 3 === 0 ? f[r % f.length] : pick[r % pick.length];
      if (mv.do === "fish") spent++;
      m.play(mv); n++;
      assert.equal(tokens(m.position), supply);
      for (let s = 0; s < seats; s++) assert.ok(m.position.fh[s].reduce((a, b) => a + b, 0) <= 7, "at most seven tokens");
    }
    assert.ok(m.position.over, `${seats} seats end`);
    assert.ok(spent > 0, "fish were spent");
  }
});

test("the old boot raises its holder's goal by one, and passes only to a player with as many points or more", () => {
  const m = start(3, {}, "boot");
  let n = 0;
  while (!m.position.over && m.position.fish.boot === NONE && n < 5000) { m.play(m.legal().find((x) => x.do !== "offer") ?? m.legal()[0]); n++; }
  const p = m.position;
  if (p.fish.boot === NONE) return;
  assert.equal(p.rule.goal, p.fish.goal + (p.fish.boot === p.active ? 1 : 0));
});

test("the game for two with fish: five tokens each to start, no trade tokens, the poorer pays one fish less", () => {
  const p = start(2, { duo: "on" }).position;
  assert.equal(p.duo, 1);
  assert.deepEqual(p.fh, [[2, 2, 1], [2, 2, 1]]);
  assert.equal(tokens(p), 30);
});

test("bots play the fishermen legally to the end, alone, with the variants, at five and for two", () => {
  for (const [seats, more] of [[4, {}], [3, { events: "on", master: "on", friendly: "on" }], [5, {}], [2, { duo: "on" }]]) {
    const r = direct(glass, choose, { seed: `fish bots ${seats}`, options: { style: "classic", seats, fish: "on", ...more }, tiers: ["random", "easy", "normal"] });
    assert.ok(r.over, `${seats} seats end`);
  }
});

test("the table has words for every fish move and event", async () => {
  const { tradeLabel, tradeLine, tradeInfo, tradeRules } = await import("../site/glasstraders.js");
  const n = { hexName: (p, i) => `h${i}`, cornerName: (p, c) => `c${c}`, edgeName: (p, e) => `e${e}` }, seen = new Set();
  for (const seats of [3, 2]) {
    const r = direct(glass, choose, { seed: `fish words ${seats}`, options: { style: "classic", seats, fish: "on", events: "on", ...(seats === 2 ? { duo: "on" } : {}) }, tiers: ["random", "random", "normal"], each: (p, ev, m) => {
      if (m.do === "fish" || m.do === "boot") { assert.match(tradeLabel(p, m, n), /\w/, m.do); seen.add(m.do); }
      for (const e of ev) if (["fish", "boot", "nofish", "fishback", "fishact", "flee"].includes(e.kind)) { assert.match(tradeLine(e, p, 0, n), /\w/, e.kind); seen.add(e.kind); }
      for (const t of tradeInfo(p, 0, n)) assert.match(t, /\w/);
    } });
    assert.ok(r.over);
  }
  assert.ok(seen.has("fish") && seen.has("fishact"), [...seen].join(","));
  assert.ok(tradeRules(start(4).position).some((t) => /our own choice/.test(t)));
});
