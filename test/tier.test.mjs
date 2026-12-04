// SPDX-License-Identifier: AGPL-3.0-or-later
// Render quality (src/map/tier.js, site/render.js): which tier a board opens at, the choice kept, and Standard left as it was.
import { test } from "node:test";
import assert from "node:assert/strict";
import { HIGH_SLOW, LEVELS, TIER_KEY, TOP, chooseTier, stepDown, tiersFor } from "../src/map/tier.js";
import { firstKind, keepTier, kindReady, markSlow, openTier, tierItems } from "../site/render.js";
import { models, unpack } from "../src/map/models.js";
import { withParts } from "../src/map/mesh.js";
import { lathe } from "../src/map/kit.js";

const memory = (start = {}) => { const m = new Map(Object.entries(start)); return { get: (k) => m.get(k) ?? null, set: (k, v) => m.set(k, v), m }; };

test("the website never opens at High, whatever the device; the app does when the device passes the check", () => {
  assert.equal(chooseTier({ kind: "web", able: true }), "standard");
  assert.equal(chooseTier({ kind: "web", able: true, saved: "high" }), "standard"); // a choice the website does not offer is ignored
  assert.equal(chooseTier({ kind: "desktop", able: true }), "high");
  assert.equal(chooseTier({ kind: "desktop", able: false }), "standard");
  assert.equal(chooseTier({ kind: "desktop", able: true, slow: true }), "standard"); // High stepped all the way down here before
  assert.equal(chooseTier(), "standard");
  assert.deepEqual(tiersFor("web"), ["flat", "standard"]);
  assert.deepEqual(tiersFor("desktop"), ["flat", "standard", "high"]);
  assert.deepEqual(tierItems("web").map(([k]) => k), ["flat", "standard"]);
  assert.deepEqual(tierItems("desktop"), [["flat", "Flat"], ["standard", "Standard"], ["high", "High"]]);
});

test("a weak device opens Flat, on the website and in the app, unless the player chose a tilted look", () => {
  for (const kind of ["web", "desktop"]) {
    assert.equal(chooseTier({ kind, weak: true, able: true }), "flat");
    assert.equal(chooseTier({ kind, weak: true, chose3d: true, able: true }), kind === "desktop" ? "high" : "standard");
  }
  assert.equal(openTier({ kind: "desktop", store: memory(), weak: true, able: () => true }), "flat");
});

test("the player's choice is kept and wins over the default", () => {
  const store = memory();
  assert.equal(openTier({ kind: "desktop", store, able: () => true }), "high");
  keepTier(store, "standard");
  assert.equal(store.m.get(TIER_KEY), "standard");
  assert.equal(openTier({ kind: "desktop", store, able: () => true }), "standard");
  keepTier(store, "flat");
  assert.equal(openTier({ kind: "web", store }), "flat");
  keepTier(store, "high");
  assert.equal(openTier({ kind: "desktop", store, weak: true, able: () => false }), "high"); // chosen, so it is tried (and steps down if it drags)
  assert.equal(openTier({ kind: "web", store, able: () => true }), "standard");
});

test("the device check is asked only where High could be the answer", () => {
  let asked = 0;
  const able = () => { asked++; return true; };
  openTier({ kind: "web", store: memory(), able });
  openTier({ kind: "desktop", store: memory({ [TIER_KEY]: "standard" }), able });
  openTier({ kind: "desktop", store: memory(), weak: true, able });
  const slow = memory(); markSlow(slow);
  assert.equal(slow.m.get(HIGH_SLOW), "1");
  assert.equal(openTier({ kind: "desktop", store: slow, able }), "standard");
  assert.equal(asked, 0);
  assert.equal(openTier({ kind: "desktop", store: memory(), able }), "high");
  assert.equal(asked, 1);
});

test("where the page runs comes from the bridge: the shell's answer, else the website", async () => {
  assert.equal(firstKind({}), "web");
  assert.equal(firstKind({ bridge: {} }), "desktop");
  assert.equal(await kindReady({ info: async () => ({ kind: "desktop" }) }), "desktop");
  assert.equal(await kindReady({ info: async () => ({ kind: "web" }) }), "web");
  assert.equal(await kindReady({ info: () => { throw new Error("no shell"); } }), "web");
});

test("High steps down one level at a time when frames drag, and never below Standard", () => {
  assert.equal(LEVELS[0], null);
  assert.equal(LEVELS[TOP].msaa, 4);
  const quick = Array(20).fill(16.7), slow = Array(20).fill(33.3);
  assert.equal(stepDown(TOP, quick), TOP);
  assert.equal(stepDown(TOP, slow), TOP - 1);
  assert.equal(stepDown(1, slow), 0);
  assert.equal(stepDown(0, slow), 0);
  assert.equal(stepDown(TOP, slow.slice(0, 4)), TOP); // too few frames to judge
  assert.equal(stepDown(TOP, [...Array(15).fill(16.7), ...Array(5).fill(80)]), TOP); // a few busy frames are not a slow card
  for (let n = 1; n <= TOP; n++) assert.ok(Object.keys(LEVELS[n]).every((k) => k in LEVELS[TOP]));
});

test("Standard is left as it was: the same shaders and the same models", () => {
  const text = "#version 300 es\nprecision highp float;\nvoid main(){}";
  assert.equal(withParts(text), text);
  assert.equal(withParts(text, []), text);
  assert.equal(withParts(text, ["FINE", "MARCH"]), "#version 300 es\n#define FINE\n#define MARCH\nprecision highp float;\nvoid main(){}");
  const plain = models({}), fine = models({}, true);
  assert.equal(models({}), plain); // made once
  assert.notEqual(fine, plain);
  assert.deepEqual(Object.keys(fine), Object.keys(plain));
  assert.ok(fine.unit1.n > plain.unit1.n); // rounder turned shapes
  assert.equal(fine.tree.n, plain.tree.n); // faceted ones keep their facets
  assert.equal(lathe([], [[1, 0], [1, 1]], 6, [0, 128, 0]).length, 6 * 2 * 3 * 10); // the kit is back to Standard after a fine bake
});

/** A pack of one model: a roof of two faces meeting at a shallow ridge, and a wall at a right angle to one of them. */
function pack() {
  const pts = [[0, 0, 0], [10, 0, 1], [0, 10, 0], [10, 10, 1], [20, 0, 0], [20, 10, 0], [10, 0, -9]], tris = [[0, 1, 2], [2, 1, 3], [1, 4, 3], [3, 4, 5], [0, 6, 1]];
  const name = "roof", buf = new ArrayBuffer(6 + 1 + name.length + 8 + pts.length * 6 + tris.length * 9), d = new DataView(buf);
  d.setUint32(0, 0x4341504d); d.setUint8(4, 2); d.setUint8(5, 1);
  let at = 6;
  d.setUint8(at, name.length); [...name].forEach((ch, i) => d.setUint8(at + 1 + i, ch.charCodeAt(0))); at += 1 + name.length;
  d.setFloat32(at, 0.01, true); d.setUint16(at + 4, pts.length, true); d.setUint16(at + 6, tris.length, true); at += 8;
  for (const p of pts) { p.forEach((v, i) => d.setInt16(at + i * 2, v, true)); at += 6; }
  for (const t of tris) { t.forEach((v, i) => d.setUint16(at + i * 2, v, true)); d.setUint8(at + 6, 2); d.setUint8(at + 7, 0); d.setUint8(at + 8, 128); at += 9; }
  return buf;
}
test("High's sculpted pieces: shallow ridges share their light, sharp edges keep it apart", () => {
  const flat = unpack(pack()).roof, smooth = unpack(pack(), true).roof;
  assert.equal(flat.n, smooth.n);
  const normal = (m, k) => Array.from(new Int8Array(m.buf, k * 20 + 12, 3));
  // corner 1 of the first face is point 1 on the ridge: flat, it faces as its face does; smooth, it leans toward the other slope
  assert.notDeepEqual(normal(smooth, 1), normal(flat, 1));
  // the wall (the last face) meets the roof at a right angle: its corners keep their own facing
  for (const k of [12, 13, 14]) assert.deepEqual(normal(smooth, k), normal(flat, k));
});
