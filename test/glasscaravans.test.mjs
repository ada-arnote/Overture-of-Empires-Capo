// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty, Traditional's traders add-on: the caravans scenario (ruling 200), rules version 15. The oasis, the
// vote in Wool and Grain after a turn with building, the camels and their caravans, and what camels are worth.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canon, createMatch } from "../src/core/index.js";
import { glass } from "../src/games/glass/rules.js";
import { DESERT, NONE, longestOf, shapeFor } from "../src/games/glass/corner.js";
import { CAMELS, caravanPoints } from "../src/games/glass/caravans.js";
import { choose } from "../src/games/glass/bot.js";
import { direct } from "./fixtures/bots.js";

const start = (seats, more = {}, seed = "c") => createMatch(glass, { seed, options: { style: "classic", seats, caravans: "on", ...more } });

test("the caravans are off by default, and only without the fishermen, rivers, seafaring or cities", () => {
  const a = createMatch(glass, { seed: "c", options: { style: "classic", seats: 4 } }), b = createMatch(glass, { seed: "c", options: { style: "classic", seats: 4, caravans: "off" } });
  assert.equal(canon(a.position), canon(b.position));
  for (const more of [{ cities: "on" }, { sea: "four" }, { fish: "on" }, { rivers: "on" }]) assert.equal(start(4, more).position.cv, undefined, canon(more));
});

test("setup: the oasis in the middle, the bandit off the island, the starts, the goal 2 higher", () => {
  for (const [seats, oases, camels] of [[4, 1, CAMELS.base], [3, 1, CAMELS.base], [6, 2, CAMELS.big]]) {
    const p = start(seats).position, sh = shapeFor(p), cv = p.cv, plain = createMatch(glass, { seed: "c", options: { style: "classic", seats } }).position;
    assert.equal(cv.oases.length, oases);
    for (const o of cv.oases) { assert.equal(p.good[o], DESERT); assert.equal(p.num[o], 0); assert.ok(sh.near[o].every((j) => p.land[j])); }
    assert.equal(p.land.filter((l, i) => l && p.good[i] === DESERT).length, oases);
    assert.equal(p.robber, NONE);
    assert.equal(cv.starts.length, 3 * oases);
    for (const st of cv.starts) assert.ok(sh.edges[st.edge].ends.includes(st.at) && !cv.oases.some((o) => sh.hexEdges[o].includes(st.edge)));
    assert.equal(cv.left, camels);
    assert.equal(p.rule.goal, plain.rule.goal + 2);
  }
  assert.equal(start(4, { master: "on" }).position.rule.goal, 13);
});

test("walks: votes after building, camels on legal edges, caravans never branch, the points and the road follow the camels", () => {
  for (const [seats, more] of [[4, {}], [5, {}], [2, { duo: "on" }], [3, { events: "on", friendly: "on" }]]) {
    let votes = 0;
    const r = direct(glass, choose, { seed: `caravan walk ${seats}`, options: { style: "classic", seats, caravans: "on", ...more }, tiers: ["random", "normal"], each: (p, ev, m, before) => {
      const cv = p.cv, sh = shapeFor(p);
      assert.ok(!cv.oases.includes(p.robber));
      assert.equal(new Set(cv.camels).size, cv.camels.length);
      assert.equal(cv.camels.length + cv.left, CAMELS[seats > 4 ? "big" : "base"]);
      for (const c of sh.corners.keys()) assert.ok(sh.corners[c].edges.filter((e) => cv.camels.includes(e)).length <= 3);
      for (let s = 0; s < seats; s++) assert.equal(p.tvp[s], (p.master === s ? 2 : 0) + caravanPoints(p, s));
      if (m.do === "camel") assert.ok(before.phase === "event" && before.tq[0].kind === "camel");
      if (m.do === "bid") { assert.ok(p.hands.every((h) => h.every((v) => v >= 0))); }
      for (const e of ev) if (e.kind === "vote") { votes++; assert.equal(p.phase, "event"); assert.equal(p.tq[0].kind, "bid"); }
    } });
    assert.ok(r.over && votes > 0, `${seats}: ${votes} votes`);
  }
});

test("a road on a camel's edge counts 2 for the Longest Road", () => {
  const p = structuredClone(start(4).position), sh = shapeFor(p), e = p.cv.starts[0].edge;
  p.road[e] = 0;
  assert.equal(longestOf(p, 0), 1);
  p.cv.camels.push(e);
  assert.equal(longestOf(p, 0), 2);
  const c = sh.edges[e].ends[0]; p.built[c] = 0;
  assert.equal(caravanPoints(p, 0), 0);
  p.cv.camels.push(sh.corners[c].edges.find((x) => x !== e));
  assert.equal(caravanPoints(p, 0), 1);
});

test("bots play the caravans legally to the end, alone, with the variants, at five and six and for two", () => {
  for (const [seats, more] of [[4, {}], [3, { events: "on", master: "on", friendly: "on" }], [5, {}], [6, {}], [2, { duo: "on" }]]) {
    const r = direct(glass, choose, { seed: `caravan bots ${seats}`, options: { style: "classic", seats, caravans: "on", ...more }, tiers: ["random", "easy", "normal"] });
    assert.ok(r.over, `${seats} seats end`);
  }
});

test("the table has words for every caravan move and event", async () => {
  const { tradeLabel, tradeLine, tradeInfo, tradeRules } = await import("../site/glasstraders.js");
  const n = { hexName: (p, i) => `h${i}`, cornerName: (p, c) => `c${c}`, edgeName: (p, e) => `e${e}` }, seen = new Set();
  for (const [seats, more] of [[3, {}], [2, { duo: "on" }]]) direct(glass, choose, { seed: "caravan words", options: { style: "classic", seats, caravans: "on", ...more }, tiers: ["random", "normal", "normal"], each: (p, ev) => {
    for (const x of glass.moves(p)) if (["bid", "camel"].includes(x.do)) { assert.match(tradeLabel(p, x, n), /\w/, x.do); seen.add(x.do); }
    for (const e of ev) if (["vote", "bid", "votes", "camel"].includes(e.kind)) { assert.match(tradeLine(e, p, 0, n), /\w/, e.kind); seen.add(`e${e.kind}`); }
    for (const t of tradeInfo(p, 0, n)) assert.match(t, /\w/);
  } });
  for (const k of ["bid", "camel", "evote", "ebid", "evotes", "ecamel"]) assert.ok(seen.has(k), `${k}: ${[...seen].join(",")}`);
  assert.ok(tradeRules(start(4).position).some((t) => /oasis/.test(t)));
  assert.ok(tradeRules(start(2, { duo: "on" }).position).some((t) => /2 camels/.test(t)));
});
