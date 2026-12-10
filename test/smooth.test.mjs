// SPDX-License-Identifier: AGPL-3.0-or-later
// p132: the map's lines rounded by Chaikin's corner cutting. Shared borders must still meet, and closed lines stay closed.
import test from "node:test";
import assert from "node:assert/strict";
import { chaikin } from "../src/map/smooth.js";

test("an open line keeps its ends, so arcs still meet at their joints", () => {
  const out = chaikin([[0, 0], [10, 0], [10, 10]]);
  assert.deepEqual(out[0], [0, 0]);
  assert.deepEqual(out.at(-1), [10, 10]);
  assert.ok(out.length > 3);
  assert.ok(!out.some(([x, y]) => x === 10 && y === 0), "the corner is cut away");
});

test("a closed line comes back closed, cut all the way round", () => {
  const out = chaikin([[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], 1);
  assert.deepEqual(out[0], out.at(-1));
  assert.equal(out.length, 9);
});

test("a straight two-point line, and no rounds, are left alone", () => {
  assert.deepEqual(chaikin([[0, 0], [5, 5]]), [[0, 0], [5, 5]]);
  const pts = [[0, 0], [1, 2], [3, 1]];
  assert.equal(chaikin(pts, 0), pts);
});
