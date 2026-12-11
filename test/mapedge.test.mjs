// SPDX-License-Identifier: AGPL-3.0-or-later
import test from "node:test";
import assert from "node:assert/strict";
import { edgeField } from "../src/map/paint.js";

test("edgeField: 0 on an edge between two cells, rising away from it, 255 at the cap", () => {
  const w = 40, h = 8, ids = new Uint16Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) ids[y * w + x] = x < 20 ? 1 : 2;
  const f = edgeField({ w, h, ids, R: 8 }); // cap: half a radius, 4 px
  const at = (x) => f[3 * w + x];
  assert.equal(at(19), 0); assert.equal(at(20), 0);
  assert.ok(at(18) > 0 && at(18) < at(17));
  assert.equal(at(5), 255); assert.equal(at(35), 255);
});

test("edgeField: one cell alone has no edge inside it", () => {
  const w = 10, h = 10, ids = new Uint16Array(w * h).fill(3);
  assert.ok(edgeField({ w, h, ids, R: 8 }).every((v) => v === 255));
});
