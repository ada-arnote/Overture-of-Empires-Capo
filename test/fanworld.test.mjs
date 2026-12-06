// SPDX-License-Identifier: AGPL-3.0-or-later
// The fan world import (ruling 188 (2) and (4)): a tiny made-up map of five regions on two islands, in flat coordinates,
// goes in; provinces, neighbours, a narrow sea, heights and towns come out, the same each time from the same seed.
import test from "node:test";
import assert from "node:assert/strict";
import { fanWorld, miller, latOf, rasterize, simplify } from "../src/map/fanworld.js";

const box = (x0, y0, x1, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]];
// a western island of three regions (one holding a city too small to draw, given room of its own), a strait, an eastern island of two
const SRC = {
  title: "Test Isles", author: "test", geo: false,
  regions: [
    { name: "Northmark", country: "Kingdom of Ash", polys: [box(0, 0, 40, 30)] },
    { name: "Southmark", country: "Kingdom of Ash", polys: [box(0, 30, 40, 60)] },
    { name: "High Fells", country: "", polys: [box(40, 0, 60, 60)], tags: ["mountain"] },
    { name: "Tiny Town", country: "Kingdom of Ash", polys: [box(10, 10, 10.6, 10.6)] },
    { name: "Eastholm", country: "Free Isles", polys: [box(64, 0, 100, 40)] },
    { name: "Reedmoor Marsh", country: "Free Isles", polys: [box(64, 40, 100, 60)] },
    { name: "Glass Lake", water: true, polys: [box(20, 40, 28, 48)] },
  ],
  colours: { "Kingdom of Ash": "#aa3322" },
};
const make = (seed = "t1") => fanWorld(SRC, { W: 120, seed, reach: 6 });

test("polygons become provinces with countries, names and closed rings", () => {
  const { world, report } = make();
  assert.equal(world.provinces.length, 6, "every land region is kept; the tiny one is given room inside the land round it");
  assert.deepEqual(world.provinces.map((p) => p.name), ["Northmark", "Southmark", "High Fells", "Tiny Town", "Eastholm", "Reedmoor Marsh"]);
  assert.deepEqual(report.merged, []);
  assert.deepEqual(Object.values(world.countries).sort(), ["Free Isles", "High Fells", "Kingdom of Ash"], "a region no country holds is a land of its own");
  const ash = Object.entries(world.countries).find(([, n]) => n === "Kingdom of Ash")[0];
  assert.equal(world.colours[ash], "#aa3322");
  for (const p of world.provinces) {
    assert.match(p.id, /^[A-Z]{3}-\d+$/);
    assert.ok(p.rings.length >= 1 && p.rings.every((r) => r.length >= 1));
    assert.ok(p.label[0] >= 0 && p.label[0] <= world.width && p.label[1] >= 0 && p.label[1] <= world.height);
  }
  assert.ok(world.arcs.every((a) => a.length >= 4 && a.length % 2 === 0));
});

test("neighbours by land, and a narrow sea across the strait", () => {
  const { world } = make();
  const id = (name) => world.provinces.find((p) => p.name === name).id, pair = (a, b) => [id(a), id(b)].sort().join("|");
  const land = new Set(world.neighbours.map((n) => n.join("|"))), sea = new Set(world.sea.map((s) => s.slice(0, 2).join("|")));
  assert.ok(land.has(pair("Northmark", "Southmark")));
  assert.ok(land.has(pair("Northmark", "High Fells")));
  assert.ok(land.has(pair("Eastholm", "Reedmoor Marsh")));
  assert.ok(!land.has(pair("High Fells", "Eastholm")), "the strait is water");
  assert.ok(sea.has(pair("High Fells", "Eastholm")) || sea.has(pair("High Fells", "Reedmoor Marsh")), "the strait is crossed by sea");
  assert.ok(world.sea.every((s) => s[2] > 0));
});

test("relief: sea below 96, land above, the mountain region highest, mountains inland", () => {
  const { raster, world } = make(), { relief, W, H, K, land } = raster;
  assert.equal(relief.w, W * K); assert.equal(relief.h, H * K);
  assert.deepEqual(world.high, [W * 4, H * 4]);
  const at = (x, y) => relief.data[(Math.floor(y * K) * relief.w + Math.floor(x * K)) * 4], cell = (x, y) => land[Math.floor(y) * W + Math.floor(x)];
  let lo = 255, hi = 0, seaHi = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = at(x + 0.5, y + 0.5); if (cell(x, y)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } else seaHi = Math.max(seaHi, v); }
  assert.ok(seaHi <= 100, `the sea stays low (${seaHi})`);
  assert.ok(hi > 150 && hi <= 255, `the land rises (${hi})`);
  assert.equal(world.terrain[world.provinces.find((p) => p.name === "High Fells").id], "mountain");
  assert.equal(world.terrain[world.provinces.find((p) => p.name === "Reedmoor Marsh").id], "marsh");
  // the middle of the western island stands above its coast
  const p = (x) => (x * W) / 100 / 1.08 + W * 0.04;
  assert.ok(at(p(50), p(30)) > at(p(2), p(30)), "inland is higher than the shore");
});

test("towns stand on the land with names from the map; rivers run on it", () => {
  const { cities, world } = make(), ids = new Set(world.provinces.map((p) => p.id));
  assert.ok(cities.cities.length >= 5);
  for (const [name, x, y, rank, at] of cities.cities) { assert.ok(name && ids.has(at)); assert.ok(rank >= 0 && rank <= 3); assert.ok(x >= 0 && y >= 0 && x <= world.width * 10 && y <= world.height * 10); }
  assert.ok(cities.cities.some((c) => c[0] === "Tiny Town"), "the small region has its town");
  assert.ok(cities.cities.some((c) => c[3] === 0), "a country's capital");
});

test("the same source and seed make the same world; another seed another lie of the land", () => {
  const a = make("s1"), b = make("s1"), c = make("s2");
  assert.equal(JSON.stringify(a.world), JSON.stringify(b.world));
  assert.deepEqual([...a.raster.relief.data.slice(0, 4000)], [...b.raster.relief.data.slice(0, 4000)]);
  assert.deepEqual(a.world.provinces.map((p) => p.name), c.world.provinces.map((p) => p.name), "the provinces are the map's, whatever the seed");
  assert.notDeepEqual([...a.raster.relief.data], [...c.raster.relief.data]);
});

test("pieces: rasterize keeps holes as water, simplify keeps ends, Miller round trip", () => {
  const of = rasterize([{ polys: [[[[0, 0], [10, 0], [10, 10], [0, 10]], [[3, 3], [7, 3], [7, 7], [3, 7]]]] }], 10, 10);
  assert.equal(of[5 * 10 + 5], -1); assert.equal(of[1 * 10 + 1], 0);
  assert.deepEqual(simplify([[0, 0], [1, 0.1], [2, 0], [3, 5]], 0.5), [[0, 0], [2, 0], [3, 5]]);
  const [, y] = miller(10, 45, 4000);
  assert.ok(Math.abs(latOf(y, 4000) - 45) < 1e-6);
});
