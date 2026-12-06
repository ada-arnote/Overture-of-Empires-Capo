// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo's map, phase 3 (capo-improve 3.1 and 3.4): curved country names, the close band's towns, roads and forts, and an
// invented world's own relief, rivers and towns. The parts that run without a graphics card.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { areaOf, inside, lettersAlong, nameCurve, nameSpot } from "../src/map/countrylabel.js";
import { makeWorld } from "../src/map/worldgen.js";
import { SETTINGS } from "../src/map/worlds.js";
import { DETAIL, closeFacts, riversBy, roadsOf, worldDetail } from "../src/map/worlddetail.js";
import { mapPieces } from "../site/mappieces.js";

const earth = JSON.parse(readFileSync(new URL("../maps/world.json", import.meta.url), "utf8"));
const arcs = earth.arcs.map((d) => { const pts = []; let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; if (i === 0) { x = d[0]; y = d[1]; } pts.push([x, y]); } return pts; });
const info = new Map(earth.provinces.map((p) => { const poly = p.rings.map((r) => r.flatMap((k) => (k >= 0 ? arcs[k] : arcs[~k].slice().reverse()))); return [p.id, { poly, area: areaOf(poly), label: p.label }]; }));
const near = new Map(earth.provinces.map((p) => [p.id, []]));
for (const [a, b] of earth.neighbours) { near.get(a).push(b); near.get(b).push(a); }
const curveOf = (code) => { const s = nameSpot(earth.provinces.filter((p) => p.country === code).map((p) => p.id), (id) => near.get(id), (id) => info.get(id)); return { s, c: nameCurve(s, (id) => info.get(id)) }; };
const deg = (a) => (a * 180) / Math.PI;

test("a country's name follows its land: Chile and Norway steep, Italy leaning south-east, France level, Russia long and gentle", () => {
  for (const code of ["CHL", "ARG"]) assert.ok(Math.abs(deg(curveOf(code).c.angle)) >= 45, code);
  assert.ok(deg(curveOf("NOR").c.angle) < -25, "Norway rises to the north-east");
  assert.ok(deg(curveOf("ITA").c.angle) > 25, "Italy runs down to the south-east");
  assert.ok(Math.abs(deg(curveOf("FRA").c.angle)) < 10, "France is round: level");
  const { s, c } = curveOf("RUS");
  assert.ok(Math.abs(deg(c.angle)) < 20 && c.half > 300, "Russia: a long, nearly level spine");
  assert.ok(s.ids.some((id) => inside(info.get(id).poly, ...c.path[8])), "the spine's middle is on Russia's land");
  for (const code of ["RUS", "USA", "CAN", "BRA", "CHN", "AUS", "IND", "JPN", "GBR"]) {
    const { c: k } = curveOf(code);
    assert.equal(k.path.length, 17, code);
    assert.ok(Math.abs(k.sag) <= 0.23 * k.half + 1e-9, `${code}: a gentle bow`);
    assert.ok(k.path[16][0] > k.path[0][0], `${code}: read left to right`);
  }
  assert.equal(nameCurve(null, () => null), null);
});

test("letters along a line: evenly spaced and turned with it; none where the line is too short", () => {
  const at = lettersAlong([[0, 0], [50, 50], [100, 100]], [10, 10, 10], 2);
  assert.equal(at.length, 3);
  assert.ok(Math.abs(at[1].x - 50) < 1e-6 && Math.abs(at[1].y - 50) < 1e-6, "centred");
  assert.ok(at.every((p) => Math.abs(p.a - Math.PI / 4) < 1e-9), "turned with the line");
  assert.ok(Math.abs(Math.hypot(at[1].x - at[0].x, at[1].y - at[0].y) - 12) < 1e-6, "a letter's width and the spacing apart");
  assert.equal(lettersAlong([[0, 0], [20, 0]], [10, 10, 10]), null);
});

// twenty worlds: the five starter settings on four seeds each
const worlds = SETTINGS.flatMap((s) => ["", "-b", "-c", "-d"].map((k) => [s, `${s.seed}${k}`]));
const made = worlds.map(([s, seed]) => { const w = makeWorld(s, seed), t0 = performance.now(), d = worldDetail(w); return { s, seed, w, d, ms: performance.now() - t0 }; });

test("over twenty invented worlds every river runs downhill to the sea or the river it joins, and never climbs", () => {
  for (const { seed, w, d } of made) {
    const { of, W } = w.grid, H = d.heights;
    assert.ok(d.rivers.length > 5, `${seed}: rivers`);
    for (const r of d.rivers) {
      for (let k = 1; k < r.cells.length; k++) assert.ok(H[r.cells[k]] < H[r.cells[k - 1]], `${seed}: a river climbs`);
      const last = r.cells[r.cells.length - 1], next = d.down[last];
      assert.ok(next >= 0, `${seed}: a river ends nowhere`);
      if (r.mouth) assert.ok(of[next] < 0, `${seed}: a mouth on land`);
      else assert.ok(of[next] < 0 || d.rivers.some((q) => q !== r && q.cells.includes(next)) || r.cells.length < 2 || H[next] < H[last], `${seed}: a river that joins nothing`);
      for (const c of r.cells) assert.ok(of[c] >= 0 && c < W * w.grid.H, `${seed}: a river at sea`);
    }
    assert.ok(d.rivers.some((r) => r.mouth), `${seed}: some river reaches the sea`);
  }
});

test("mountains stand higher than hills, and hills than plains; the relief and cover pictures are whole", () => {
  for (const { seed, w, d } of made) {
    const sum = {}, { of, terrain } = w.grid;
    for (let i = 0; i < of.length; i++) if (of[i] >= 0) { const t = terrain[of[i]], e = (sum[t] ||= [0, 0]); e[0] += d.heights[i]; e[1]++; }
    const mean = (t) => (sum[t] ? sum[t][0] / sum[t][1] : null);
    assert.ok(mean("mountain") > mean("hills") && mean("hills") > mean("plain"), `${seed}: ${mean("mountain")} ${mean("hills")} ${mean("plain")}`);
    assert.equal(d.relief.data.length, d.relief.w * d.relief.h * 4);
    assert.equal(d.cover.data.length, d.cover.w * d.cover.h * 4);
    let land = 0; for (let i = 0; i < d.relief.data.length; i += 4) if (d.relief.data[i] > 96) land++;
    assert.ok(land > d.relief.w * d.relief.h * 0.08, `${seed}: land in the relief`);
  }
});

test("towns: one at least in every province, the capital at each country's home, names that read as names", () => {
  const stutter = /(.{1,3})\1\1/i;
  for (const { seed, w, d } of made) {
    const ids = new Set(w.provinces.map((p) => p.id)), by = new Map();
    for (const t of d.towns) { assert.ok(ids.has(t.at), `${seed}: ${t.at}`); by.set(t.at, (by.get(t.at) || 0) + 1); assert.ok(!stutter.test(t.name) && t.name.length >= 4, `${seed}: ${t.name}`); }
    assert.equal(by.size, ids.size, `${seed}: a province with no town`);
    for (const r of w.realms) assert.ok(d.towns.some((t) => t.at === r.home && t.rank === 0), `${seed}: ${r.code} has no capital`);
    assert.ok(d.towns.some((t) => t.rank === 3), `${seed}: lesser towns`);
    for (const r of d.rivers) if (r.name) assert.ok(!stutter.test(r.name), r.name);
    const p = w.provinces.find((x) => d.towns.filter((t) => t.at === x.id).length > 1), f = closeFacts({ cities: d.towns, riverNames: riversBy(w, d) }, p.id);
    assert.equal(f.towns[0], p.name, "the chief town shares its province's name");
    assert.ok(f.towns.length > 1);
  }
});

test("the detail is the same on every machine, quick, and leaves the world's own data alone; version 1 worlds keep their look", () => {
  const [s] = SETTINGS, a = makeWorld(s, "same"), b = makeWorld(s, "same");
  assert.deepEqual(worldDetail(a).towns, worldDetail(b).towns);
  assert.deepEqual(worldDetail(a).rivers.map((r) => r.pts), worldDetail(b).rivers.map((r) => r.pts));
  assert.ok(!Object.keys(a).includes("grid") && !JSON.stringify(a).includes("names"), "the grid is not part of the map data");
  assert.equal(worldDetail(makeWorld(s, "same", 1)), null);
  assert.equal(DETAIL, 1);
  const slow = made.map((m) => m.ms).sort((x, y) => x - y)[made.length >> 1];
  assert.ok(slow < 500, `${slow} ms`);
});

test("roads join near towns of one province or of neighbours, never across to land that does not touch", () => {
  const towns = [{ x: 0, y: 0, at: "A" }, { x: 10, y: 0, at: "A" }, { x: 20, y: 0, at: "B" }, { x: 30, y: 0, at: "C" }, { x: 40, y: 0, at: "C" }];
  const roads = roadsOf(towns, (a, b) => (a === "A" && b === "B") || (a === "B" && b === "A"));
  assert.deepEqual(roads, [[0, 1], [1, 2], [3, 4]]); // each to its nearest, and its second when not much further; B and C do not touch
  assert.deepEqual(roadsOf(towns, () => true, 5), [], "none longer than the most");
  assert.deepEqual(roadsOf(towns.slice(0, 1), () => true), []);
});

test("the real world's smaller towns: rank 3, each in a province of the map, none on top of a city", () => {
  const towns = JSON.parse(readFileSync(new URL("../maps/towns.json", import.meta.url), "utf8")).cities, cities = JSON.parse(readFileSync(new URL("../maps/cities.json", import.meta.url), "utf8")).cities;
  const ids = new Set(earth.provinces.map((p) => p.id));
  assert.ok(towns.length > 3000, `${towns.length}`);
  for (const [name, x, y, rank, at] of towns) { assert.equal(rank, 3); assert.ok(ids.has(at), at); assert.ok(name && Number.isInteger(x) && Number.isInteger(y)); }
  const big = new Map(); for (const c of cities) big.set(`${Math.floor(c[1] / 120)},${Math.floor(c[2] / 120)}`, c);
  for (const [, x, y] of towns.slice(0, 400)) for (const c of cities) assert.ok(Math.hypot(c[1] - x, c[2] - y) >= 11, "a town on a city");
  void big;
});

test("pieces: a made world stands its own towns, the lesser close in as the era's houses; forts stand where they are built", () => {
  const w = makeWorld(SETTINGS[0], "pieces"), d = worldDetail(w);
  const provinces = new Map(w.provinces.map((p, n) => [p.id, { ...p, n, box: [p.label[0] - 20, p.label[1] - 20, p.label[0] + 20, p.label[1] + 20], terrain: w.terrain[p.id] }]));
  const neighbours = new Map([...provinces.keys()].map((id) => [id, []]));
  const world = { width: w.width, height: w.height, provinces, neighbours, coast: new Set(), sides: [], arcs: [], made: {}, cities: d.towns };
  const homes = new Map(w.realms.map((r) => [r.code, { id: r.home, a: r.size }])), owner = (id) => provinces.get(id).country, fort = w.provinces[3].id;
  const out = mapPieces({ world, homes, owner, might: () => 3, g: { dev: { [fort]: { works: 1, forts: 2 } } } });
  const close = out.filter((p) => p.band === 3);
  assert.ok(close.length && close.every((p) => p.m === "depot" && p.name && p.rank === 3));
  assert.ok(out.some((p) => p.m === "keep" && p.name), "the capital is named");
  assert.ok(out.some((p) => p.m === "fort" && p.at === fort && p.band === 2));
  assert.ok(!out.some((p) => p.m === "hamlet"), "no made-up hamlets where the world has its own towns");
});
