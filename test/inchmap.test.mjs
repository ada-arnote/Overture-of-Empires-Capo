// SPDX-License-Identifier: AGPL-3.0-or-later
// Rhapsody of Realms, a page you can read (ruling 174, phase C): the dealt colours, the second marks, the Blade's heat, the live pip and
// what the painter is sent for them. Looks only; nothing here is a rule.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMatch } from "../src/core/index.js";
import { inch, liveBoardFor } from "../src/games/inch/rules.js";
import { apart } from "../src/games/inch/live.js";
import { LIKE, MODES, PALETTE, apartRGB, bladeAt, bladeOf, dealColours, neighbours, pipsOf } from "../src/map/inkmap.js";
import { Painter } from "../src/map/paint.js";

const YOU = [0, 114, 178];
const world = (seed, nations, map = "world") => { const p = createMatch(inch, { seed, options: { style: "classic", map, nations } }).position; return { p, b: liveBoardFor(p) }; };

test("colours are dealt by who starts near whom: near neighbours never look alike without a mark, and the deal is the same each time", () => {
  for (const [map, n] of [["world", 12], ["world", 20], ["world", 50], ["continents", 8], ["islands", 30]]) {
    const { p, b } = world(`deal-${map}-${n}`, n, map), ap = (i, j) => apart(b, i, j), d = dealColours(p.starts, ap, { 0: YOU });
    assert.deepEqual(d.rgb[0], YOU, "your seat keeps its own colour");
    assert.equal(d.rgb.length, n);
    for (let s = 1; s < n; s++) assert.ok(apartRGB(d.rgb[s], YOU) > 150, `${map} ${n}: seat ${s} is not a near twin of yours`);
    neighbours(p.starts, ap).forEach((list, s) => list.slice(0, 3).forEach(([t]) => {
      const alike = apartRGB(d.rgb[s], d.rgb[t]) < LIKE || (d.hue[s] >= 0 && d.hue[t] >= 0 && Math.floor(d.hue[s] / 3) === Math.floor(d.hue[t] / 3));
      if (alike) assert.ok(d.mark[s] || d.mark[t], `${map} ${n}: ${s} and ${t} look alike and neither wears a mark`);
    }));
    assert.ok(d.mark.every((k) => k >= 0 && k <= 6));
    assert.deepEqual(dealColours(p.starts, ap, { 0: YOU }), d, "the same starts deal the same");
  }
});

test("the deal uses the palette's spread: twenty nations wear at least twelve colours", () => {
  const { p, b } = world("spread", 20), d = dealColours(p.starts, (i, j) => apart(b, i, j), { 0: YOU });
  assert.ok(new Set(d.hue.filter((k) => k >= 0)).size >= 12);
  assert.equal(PALETTE.length, 24, "eight hues in three lightnesses");
});

test("the Blade: strength for land as a heat, pale to deep, and two modes", () => {
  assert.deepEqual(MODES.map((m) => m.id), ["owners", "blade"]);
  const t = bladeOf([10, 400, 4000, 50], [10, 10, 10, 0]);
  assert.equal(t[0], 0, "one strength a cell is the palest");
  assert.ok(t[1] > 0.9 && t[2] === 1, "forty a cell and more is the deepest");
  assert.equal(t[3], 0, "no land, no heat");
  const lum = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  assert.ok(lum(bladeAt(0)) > lum(bladeAt(0.5)) && lum(bladeAt(0.5)) > lum(bladeAt(1)), "lightness falls as strength rises");
});

test("the live pip: pale where you are taking land, dark where yours is being taken, nowhere else", () => {
  // a line of six cells: you hold 0 and 1, seat 1 holds 2 and 3, seat 2 holds 4 and 5
  const owner = [0, 0, 1, 1, 2, 2], near = owner.map((_, i) => [i - 1, i + 1].filter((j) => j >= 0 && j < owner.length));
  assert.equal(pipsOf([], owner, near, 0).size, 0);
  const pips = pipsOf([{ by: 0, to: 1 }, { by: 2, to: 0 }, { by: 0, to: -1 }], owner, near, 0);
  assert.deepEqual([...pips], [[2, 1]], "your attack on seat 1: its cell on your border");
  const back = pipsOf([{ by: 1, to: 0 }], owner, near, 0);
  assert.deepEqual([...back], [[1, 2]], "seat 1's attack on you: your cell on its border");
});

test("the painter is sent the pip and the mark beside the cell's middle, which stays where it was", () => {
  const rows = 1, table = new Uint8Array(256 * rows * 4), g = { activeTexture() {}, texSubImage2D() {}, TEXTURE2: 0, TEXTURE_2D: 0, RGBA: 0, UNSIGNED_BYTE: 0 };
  const self = { table, g, rows, m: { mid: [[100.5, 40.25], [1500, 700]] } };
  Painter.prototype.send.call(self, [{ rgb: [1, 2, 3], owner: 0, top: 1, glow: 0, wet: 0, kind: 7, pip: 2, mark: 5 }, { rgb: [4, 5, 6], owner: -1, top: 1, glow: 0, wet: 0 }]);
  const o = (id) => ((id >> 6) * 256 + (id & 63) * 4) * 4, at = (id) => [(table[o(id) + 12] + 256 * table[o(id) + 13]) / 16, (table[o(id) + 14] + 256 * table[o(id) + 15]) / 16];
  assert.equal(table[o(1) + 8], 7); assert.equal(table[o(1) + 10], 2); assert.equal(table[o(1) + 11], 5);
  assert.deepEqual(at(1), [100.5, 40.25]); assert.deepEqual(at(2), [1500, 700]);
  assert.equal(table[o(2) + 10], 0); assert.equal(table[o(2) + 11], 0);
});
