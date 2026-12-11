// SPDX-License-Identifier: AGPL-3.0-or-later
// p148: a ring that crosses itself is cut into simple loops before ear clipping, so Greenland's coast has no grey wedges.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ears } from "../src/map/kit.js";
import { loops } from "../src/map/simplering.js";
import { chaikin } from "../src/map/smooth.js";

const area = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(s / 2); };
const filled = (ring) => { let s = 0, loopArea = 0; for (const L of loops(ring)) { const t = ears(L); for (let i = 0; i < t.length; i += 3) s += area([L[t[i]], L[t[i + 1]], L[t[i + 2]]]); loopArea += area(L); } return { s, loopArea }; };

test("a simple ring is left whole", () => {
  const sq = [[0, 0], [4, 0], [4, 4], [0, 4]];
  assert.equal(loops(sq).length, 1);
  assert.equal(filled(sq).s, 16);
});

test("a bow-tie is cut into two triangles at its crossing", () => {
  const bow = [[0, 0], [4, 4], [4, 0], [0, 4]];
  assert.equal(loops(bow).length, 2);
  const { s } = filled(bow);
  assert.ok(Math.abs(s - 8) < 1e-9, `area ${s}`);
});

test("Greenland's provinces are filled to their outline's area", { skip: !fs.existsSync("maps/world.json") }, () => {
  const w = JSON.parse(fs.readFileSync("maps/world.json", "utf8"));
  const arcs = w.arcs.map((d) => { const pts = []; let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; if (i === 0) { x = d[0]; y = d[1]; } pts.push([x, y]); } return chaikin(pts); });
  let rings = 0;
  for (const p of w.provinces.filter((q) => q.id.startsWith("GRL-"))) for (const ring of p.rings) {
    const line = [];
    for (const k of ring) for (const q of k >= 0 ? arcs[k] : arcs[~k].slice().reverse()) { const l = line[line.length - 1]; if (!l || l[0] !== q[0] || l[1] !== q[1]) line.push(q); }
    if (line.length > 1 && line[0][0] === line.at(-1)[0] && line[0][1] === line.at(-1)[1]) line.pop();
    if (line.length < 3) continue;
    const { s, loopArea } = filled(line);
    rings++;
    assert.ok(Math.abs(s - loopArea) / loopArea < 0.005, `${p.id}: filled ${s.toFixed(1)} of ${loopArea.toFixed(1)}`);
  }
  assert.ok(rings > 20);
});
