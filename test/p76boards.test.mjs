// SPDX-License-Identifier: AGPL-3.0-or-later
// p76: the desktop board pass, part 1 (docs/plans/unified-ui.md 11): the sums behind the cameras, the text sizes, the number
// discs beside buildings, the sea drawn as water, the shared marks and the desktop switch. Looks only; nothing here is a rule.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DISC, HOUSE, deskSizes, tileFrame } from "../src/map/view.js";
import { hexPicture } from "../src/map/hexes.js";
import { joinSea, shoreField } from "../src/map/paint.js";
import { GHOST, ringWidths } from "../src/map/marks.js";
import { onDesk } from "../site/render.js";

test("names on the map are 13 px or more at desktop sizes, and as before on the website", () => {
  const desk = deskSizes(true), web = deskSizes(false);
  assert.ok(desk.land >= 14 && desk.place >= 13, JSON.stringify(desk));
  assert.deepEqual(web, { land: 11, place: 10.5, room: 1.25 });
});

test("a number beside a building: neither covers the other in any building's width", () => {
  // in cell radii: the disc's reach (as drawn, 0.285 of a radius at full size) and a town's, the wider building (0.44 left of its foot)
  const disc = 0.285 * DISC[2], right = DISC[0] + disc, townLeft = HOUSE[0] - 0.62 * 0.62 * 1.15;
  assert.ok(right < townLeft, `${right.toFixed(3)} against ${townLeft.toFixed(3)}`);
  assert.ok(DISC[0] - disc > -0.866, "the disc stays on its hex");
  assert.ok(DISC[2] < 1 && DISC[2] >= 0.75, "a little smaller, still readable");
});

test("the tile game's frame is the countryside and the ring of places round it, and grows with it", () => {
  assert.deepEqual(tileFrame([[0, 0, 1, 0]], 0), [-1, -1, 2, 2]); // one tile: a three by three frame
  const [x0, y0, x1, y1] = tileFrame([[0, 0], [1, 0], [2, 0], [2, 1]]);
  assert.ok(x0 < -1 && x1 > 4 && y0 < -1 && y1 > 3);
});

test("the sea is one body: the gaps between sea cells are sea, the gaps at the coast stay", () => {
  const cells = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1]], sea = [true, true, false, true, true], m = hexPicture(cells, cells.map(() => false), sea, 30);
  const kinds = sea.map((s) => ({ kind: s ? 1 : 0 })), { ids, height } = joinSea(m, kinds);
  assert.equal(ids.length, m.ids.length);
  assert.equal(height.length, m.height.length);
  const between = (a, b) => { const [x, y] = [(m.mid[a][0] + m.mid[b][0]) / 2, (m.mid[a][1] + m.mid[b][1]) / 2].map(Math.floor); return y * m.w + x; };
  assert.equal(m.ids[between(0, 1)], 0, "a gap in the picture as made");
  assert.ok([1, 2].includes(ids[between(0, 1)]), "filled with one of the two seas");
  assert.equal(ids[between(1, 2)], m.ids[between(1, 2)], "sea beside land keeps its gap");
  for (let k = 0; k < ids.length; k++) if (m.ids[k]) assert.equal(ids[k], m.ids[k]); // a cell is never changed
});

test("the distance from land: 0 on land, rising out to sea, far where no land is", () => {
  const cells = [[0, 0], [1, 0], [2, 0], [3, 0]], sea = [false, true, true, true], m = hexPicture(cells, cells.map(() => false), sea, 30);
  const d = shoreField(m, sea.map((s) => ({ kind: s ? 1 : 0 }))), at = (i) => d[Math.floor(m.mid[i][1]) * m.w + Math.floor(m.mid[i][0])];
  assert.equal(at(0), 0);
  assert.ok(at(1) > 0 && at(1) < at(2) && at(2) <= at(3), [at(1), at(2), at(3)].join(" "));
  const none = shoreField(m, sea.map(() => ({ kind: 1 })));
  assert.ok(none.every((v) => v === 255), "all sea: far everywhere");
});

test("one mark language: the chosen ring is heavier than the hover ring; a preview piece is see-through", () => {
  const [a, b] = [ringWidths(false), ringWidths(true)];
  assert.ok(b[0] > a[0] && b[1] > a[1]);
  assert.ok(a[0] > a[1], "the pale ring is wider than the dark one inside it");
  assert.ok(GHOST > 0.4 && GHOST < 0.8);
});

test("the desktop switch: the first guess at once, the bridge's answer when it differs", async () => {
  const said = [];
  onDesk((v) => said.push(v), {}, { info: async () => ({ kind: "desktop" }) });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(said, [false, true]);
  const kept = [];
  onDesk((v) => kept.push(v), { bridge: {} }, { info: async () => ({ kind: "desktop" }) });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(kept, [true]);
  const web = [];
  onDesk((v) => web.push(v), {}, { info: async () => { throw new Error("no shell"); } });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(web, [false]);
});

test("the website's boards are left as they were: every change is behind the desktop switch", () => {
  const board = readFileSync(new URL("../src/map/board.js", import.meta.url), "utf8"), tiles = readFileSync(new URL("../site/tiletable.js", import.meta.url), "utf8");
  assert.match(board, /if \(fill && !deskOn\)/); // the world opens whole on the desktop; filled to its height on the website
  assert.match(board, /water: deskOn/);
  assert.match(board, /if \(!deskOn\) i = -1/); // no hover marks on the website
  assert.match(tiles, /desk \? tileFrame\(laid\) : clothOf\(laid\)/);
});
