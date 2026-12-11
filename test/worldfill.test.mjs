// SPDX-License-Identifier: AGPL-3.0-or-later
// World fill (p59): a map much wider than its room opens as tall as the room and pans, kept on the map (src/map/view.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { canMove, clippedArea, drawnShare, edgeSpot, fillZoom, holdSpan, miniSize } from "../src/map/view.js";
import { boardRoom } from "../site/shell.js";

test("a wide map fills the room's height; a board near the room's shape stays whole", () => {
  assert.equal(fillZoom(700, 333), 700 / 333); // Concerto of Conquest' world at 1280 by 800, drawer open
  assert.equal(fillZoom(700, 600), 1); // gains too little to hide the rest of the board
  assert.equal(fillZoom(700, 700), 1);
  assert.equal(fillZoom(900, 200), 3); // never past three times
  assert.equal(fillZoom(700, 0), 3); // an empty extent is no reason to fail
  assert.equal(fillZoom(700, 300, { least: 3 }), 1);
});

test("a filled map at 1280 by 800 and 1440 by 900 is drawn over most of the room", () => {
  for (const [w, h] of [[1280, 800], [1440, 900]]) for (const folded of [false, true]) {
    const r = boardRoom(w, h, { top: 60, folded }), rw = w - r.left - r.right, rh = h - r.top - r.bottom;
    const whole = rw / 2.8, k = fillZoom(rh - 8, whole); // a world about 2.8 times as wide as it is tall, fitted to the room's width
    assert.ok(k > 1.3, `${w} by ${h}${folded ? ", folded" : ""}: ${k.toFixed(2)}`);
    const drawn = Math.min(rh, whole * k), before = drawnShare([[r.left, r.top], [w - r.right, r.top], [w - r.right, r.top + whole], [r.left, r.top + whole]], r, w, h);
    const after = drawnShare([[r.left - 400, r.top], [w - r.right + 400, r.top], [w - r.right + 400, r.top + drawn], [r.left - 400, r.top + drawn]], r, w, h);
    assert.ok(after > before * 1.3 && after > 0.6, `${w} by ${h}: ${before.toFixed(3)} to ${after.toFixed(3)}`);
  }
});

test("panning keeps the view on the map", () => {
  assert.equal(holdSpan(10, 50, 100), 0); // inside: left alone
  assert.equal(holdSpan(-20, 20, 100), 20); // past the left edge: back to it
  assert.equal(holdSpan(80, 130, 100), -30); // past the right edge
  assert.equal(holdSpan(-10, 120, 100), -5); // wider than the map: its middle
  assert.equal(holdSpan(0, 100, 100), 0);
});

test("the edge buttons are offered only where the view can move", () => {
  assert.deepEqual(canMove([0, 40], [0, 50], 100, 50), { left: false, right: true, up: false, down: false });
  assert.deepEqual(canMove([30, 70], [5, 45], 100, 50), { left: true, right: true, up: true, down: true });
  assert.deepEqual(canMove([60, 100], [0, 50], 100, 50), { left: true, right: false, up: false, down: false });
  assert.deepEqual(canMove([-5, 105], [0, 50], 100, 50), { left: false, right: false, up: false, down: false }); // the whole map
});

test("a move out of sight is marked on the room's edge, pointing to it", () => {
  const room = { left: 12, top: 66, right: 984, bottom: 788 };
  assert.equal(edgeSpot(500, 400, room), null); // in sight: no marker
  const right = edgeSpot(2000, 427, room);
  assert.equal(Math.round(right.x), 984 - 22);
  assert.ok(Math.abs(right.angle) < 0.01);
  const left = edgeSpot(-900, 100, room);
  assert.ok(left.x >= 12 && left.x <= 40 && left.y > 66 && left.y < 427);
  assert.ok(Math.abs(left.angle) > Math.PI / 2);
  const up = edgeSpot(498, -500, room);
  assert.equal(Math.round(up.y), 66 + 22);
  for (const p of [right, left, up]) assert.ok(p.x >= room.left && p.x <= room.right && p.y >= room.top && p.y <= room.bottom);
});

test("the overview keeps the map's shape inside its corner", () => {
  assert.deepEqual(miniSize(2000, 1000, 200, 150), { w: 200, h: 100 });
  assert.deepEqual(miniSize(1000, 1000, 200, 150), { w: 150, h: 150 });
});

test("the drawn share counts only the map inside the room", () => {
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10]];
  assert.equal(clippedArea(sq, { left: 0, top: 0, right: 10, bottom: 10 }), 100);
  assert.equal(clippedArea(sq, { left: 5, top: 5, right: 20, bottom: 20 }), 25);
  assert.equal(clippedArea(sq, { left: 20, top: 20, right: 30, bottom: 30 }), 0);
  assert.equal(clippedArea([[0, 0], [10, 0], [0, 10]], { left: 0, top: 0, right: 10, bottom: 10 }), 50); // a tilted edge
  assert.equal(drawnShare(sq, { left: 0, top: 0, right: 0, bottom: 0 }, 10, 10), 1);
});
