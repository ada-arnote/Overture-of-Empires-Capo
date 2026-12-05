// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo's dealt colours (capo-improve 3.3): neighbours never share a colour, the deal is the same everywhere, a game's own
// colours are dealt round, and land that changes hands brings a second mark, never a new colour. Looks only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COUNTRY_PALETTE, LIKE, alike, apartRGB, dealCountries, dealGraph, lateMarks } from "../src/map/dealmap.js";
import { makeWorld } from "../src/map/worldgen.js";
import { SETTINGS } from "../src/map/worlds.js";

const earth = JSON.parse(readFileSync(new URL("../maps/world.json", import.meta.url), "utf8"));
const clashes = (d) => [...d.near].flatMap(([c, s]) => [...s].filter((x) => c < x && alike(d.colour.get(c), d.colour.get(x)) && !d.mark.get(c) && !d.mark.get(x)).map((x) => `${c}/${x}`));

test("the real world: no two countries that touch by land or a narrow sea look alike, and the deal is the same each time", () => {
  const d = dealCountries(earth.provinces, earth.neighbours, earth.sea);
  assert.deepEqual(clashes(d), []);
  assert.equal(d.colour.size, Object.keys(earth.countries).length);
  for (const [a, b] of [["BLR", "SVK"], ["BLR", "GBR"], ["SVK", "GBR"]]) assert.ok(!alike(d.colour.get(a), d.colour.get(b)), `${a} and ${b} differ (the review: all magenta-purple)`);
  for (const [a, b] of [["POL", "DEU"], ["POL", "BLR"], ["RUS", "UKR"], ["FRA", "ESP"], ["GBR", "FRA"], ["POL", "LTU"]]) assert.ok(!alike(d.colour.get(a), d.colour.get(b)), `${a} and ${b} touch`);
  assert.ok(alike(COUNTRY_PALETTE[0], COUNTRY_PALETTE[2]), "one hue in two lightnesses counts as alike");
  assert.deepEqual(dealCountries(earth.provinces, earth.neighbours, earth.sea), d, "the same world deals the same");
  assert.deepEqual(dealCountries([...earth.provinces].reverse(), [...earth.neighbours].reverse(), earth.sea), d, "whatever order the file lists them in");
  assert.ok(new Set([...d.colour.values()].map(String)).size >= 24, "the palette is spread over the page");
  assert.equal(COUNTRY_PALETTE.length, 30);
});

test("a game's own colours keep theirs, and the deal works round them", () => {
  const mine = [201, 85, 63], d = dealCountries(earth.provinces, earth.neighbours, earth.sea, { POL: mine, NOPE: [0, 0, 0] });
  assert.deepEqual(d.colour.get("POL"), mine);
  for (const c of d.near.get("POL")) assert.ok(apartRGB(d.colour.get(c), mine) >= LIKE, `${c} is not a near twin of Poland's own colour`);
  assert.deepEqual(clashes(d), []);
});

test("invented worlds deal as well, over several seeds", () => {
  for (const s of SETTINGS.slice(0, 3)) for (const seed of [s.seed, "other", "third"]) {
    const w = makeWorld(s, seed), d = dealCountries(w.provinces, w.neighbours, w.sea || []);
    assert.deepEqual(clashes(d), [], `${s.id} ${seed}`);
  }
});

test("land changing hands never recolours: where two like colours come to touch, the later code wears a second mark", () => {
  const d = dealCountries(earth.provinces, earth.neighbours, earth.sea), of = (c) => d.colour.get(c);
  // a country takes a province beside someone wearing its own colour's near twin
  const [a, b] = [...d.colour.keys()].flatMap((x) => [...d.colour.keys()].filter((y) => x < y && alike(of(x), of(y))).map((y) => [x, y]))[0];
  assert.deepEqual([...lateMarks([[b, a], ["POL", "DEU"]], of)], [b], "only the pair that looks alike, and the later code of it");
  assert.equal(lateMarks([[a, b]], (c) => (c === a ? null : of(c))).size, 0, "a country in a colour of its own (a scenario's, a map view's) needs no mark");
  assert.deepEqual([...lateMarks([], of, ["POL"])], ["POL"], "a mark from the deal is kept");
});

test("the shared deal on a small graph: the crowded node chooses first, and a fixed colour keeps its own", () => {
  const w = [new Map([[1, 1], [2, 1], [3, 1]]), new Map([[0, 1]]), new Map([[0, 1]]), new Map([[0, 1]])], P = [[200, 40, 40], [40, 200, 40], [40, 40, 200], [200, 200, 40]];
  const d = dealGraph(w, { palette: P, hard: true, keep: LIKE });
  assert.equal(d.slot[0], 0, "the most crowded first, and the first colour");
  for (const t of [1, 2, 3]) assert.ok(apartRGB(d.rgb[0], d.rgb[t]) >= LIKE);
  const f = dealGraph(w, { palette: P, fixed: { 0: [210, 50, 50] }, keep: LIKE });
  assert.deepEqual(f.rgb[0], [210, 50, 50]); assert.equal(f.slot[0], -1); assert.ok(f.slot.slice(1).every((k) => k > 0), "the colour like the fixed one is left out");
});
