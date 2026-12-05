// SPDX-License-Identifier: AGPL-3.0-or-later
// Where a country's name goes (capo-improve 3.1, option A): the middle of its largest body joined by land.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { areaOf, bodiesOf, inside, nameSpot } from "../src/map/countrylabel.js";

const earth = JSON.parse(readFileSync(new URL("../maps/world.json", import.meta.url), "utf8"));
const arcs = earth.arcs.map((d) => { const pts = []; let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; if (i === 0) { x = d[0]; y = d[1]; } pts.push([x, y]); } return pts; });
const info = new Map(earth.provinces.map((p) => { const poly = p.rings.map((r) => r.flatMap((k) => (k >= 0 ? arcs[k] : arcs[~k].slice().reverse()))); return [p.id, { poly, area: areaOf(poly), label: p.label }]; }));
const near = new Map(earth.provinces.map((p) => [p.id, []]));
for (const [a, b] of earth.neighbours) { near.get(a).push(b); near.get(b).push(a); }
const spotOf = (code) => nameSpot(earth.provinces.filter((p) => p.country === code).map((p) => p.id), (id) => near.get(id), (id) => info.get(id));
const lon = (x) => (x / earth.width) * 360 - 180;
const within = (s) => s.ids.some((id) => inside(info.get(id).poly, ...s.at));

test("Russia is named over Siberia, west of 120 degrees east and inside its largest body, not in Chukotka", () => {
  const s = spotOf("RUS");
  assert.ok(lon(s.at[0]) < 120 && lon(s.at[0]) > 40, `at ${lon(s.at[0]).toFixed(0)} degrees`);
  assert.ok(within(s), "inside the body");
  assert.ok(s.ids.length > 70 && s.area > 0.8 * s.total, "the mainland is the body");
});

test("the United States are named over the lower 48, not Alaska; an island country over its largest island", () => {
  const us = spotOf("USA");
  assert.ok(lon(us.at[0]) > -125 && lon(us.at[0]) < -70 && within(us));
  const id = spotOf("IDN"); // Borneo's provinces, the largest body of the archipelago
  assert.ok(within(id) && id.ids.length < 33);
  for (const c of ["FRA", "CHL", "NOR", "DNK", "CAN", "BRA", "CHN", "AUS"]) { const s = spotOf(c); assert.ok(within(s) || s.ids.some((k) => String(info.get(k).label) === String(s.at)), c); }
});

test("bodies by land, largest first, and a crescent falls back to a province of its own", () => {
  const sq = (x, y) => ({ area: 1, label: [x + 0.5, y + 0.5], poly: [[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]]] });
  // a ring of eight round an empty middle: the weighted middle is the hole, so the name sits on the province nearest it
  const cells = { a: sq(0, 0), b: sq(1, 0), c: sq(2, 0), d: sq(2, 1), e: sq(2, 2), f: sq(1, 2), g: sq(0, 2), h: sq(0, 1), z: sq(9, 9) };
  const ring = ["a", "b", "c", "d", "e", "f", "g", "h"], nb = (id) => (id === "z" ? [] : [ring[(ring.indexOf(id) + 1) % 8], ring[(ring.indexOf(id) + 7) % 8]]);
  assert.deepEqual(bodiesOf([...ring, "z"], nb, () => 1).map((b) => b.ids.length), [8, 1]);
  const s = nameSpot([...ring, "z"], nb, (id) => cells[id]);
  assert.ok(ring.some((id) => inside(cells[id].poly, ...s.at)), "on the ring, not in its hole");
  assert.equal(s.total, 9);
  assert.equal(nameSpot([], nb, (id) => cells[id]), null);
  assert.equal(areaOf([[[0, 0], [2, 0], [2, 3], [0, 3]]]), 6);
});
