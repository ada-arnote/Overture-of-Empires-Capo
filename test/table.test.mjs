// SPDX-License-Identifier: AGPL-3.0-or-later
// p126: the table under a 3D board (src/map/table.js), the pure parts. Its size comes from the board's bounds, with a hem so no
// cell lies on the edge; the felt's tones come from the cloth, which is the style's own, or the look's ground and line when
// "Table cloth follows the look" is on (style.js clothOver, site/tablelook.js clothOf). Looks only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boundsOf, feltOf, tableOf } from "../src/map/table.js";
import { presetRecord } from "../site/looks.js";
import { clothOf, tableLook } from "../site/tablelook.js";
import { STYLES, clothOver, wear } from "../src/map/style.js";

const rgbOf = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };

test("a board's bounds: the box round every cell in its picture, or the whole picture when it holds none", () => {
  const w = 10, h = 8, ids = new Uint16Array(w * h);
  assert.deepEqual(boundsOf({ w, h, ids }), [0, 0, 10, 8]);
  ids[2 * w + 3] = 1; ids[5 * w + 7] = 2; ids[4 * w + 1] = 3;
  assert.deepEqual(boundsOf({ w, h, ids }), [1, 2, 8, 6]);
});

test("the table's size follows the board: the felt holds every cell with a hem, the rule and the edge stay clear of them", () => {
  for (const [b, R] of [[[0, 0, 300, 260], 22], [[40, 10, 2400, 1300], 14], [[0, 0, 80, 80], 30]]) {
    const t = tableOf(b, R), [x0, y0, x1, y1] = t.felt, span = Math.max(b[2] - b[0], b[3] - b[1]), hem = b[0] - x0;
    assert.ok(hem >= R * 1.6 - 1e-9 && hem >= span * 0.07 - 1e-9, "a hem of a cell and a half at least, and more on a large board");
    assert.deepEqual([b[0] - x0, b[1] - y0, x1 - b[2], y1 - b[3]].map((v) => +v.toFixed(6)), Array(4).fill(+hem.toFixed(6)), "the same hem on every side");
    assert.ok(t.rule > 0 && t.rule < hem, "the rule runs on the felt, between its edge and the cells");
    assert.ok(t.round <= hem, "a corner never rounds into the cells");
    assert.ok(t.rail > 0 && t.rise < t.rail, "a low edge, outside the felt");
  }
  const small = tableOf([0, 0, 100, 100], 20), big = tableOf([0, 0, 1000, 1000], 20);
  assert.ok(big.rail > small.rail && big.felt[2] - 1000 > small.felt[2] - 100, "a larger board, a larger table");
});

test("the felt's tones bracket its cloth, and a near-black cloth is lifted enough to read as cloth", () => {
  for (const s of Object.values(STYLES)) {
    const baize = wear(Object.keys(STYLES).find((k) => STYLES[k] === s)).table.baize, f = feltOf(baize);
    baize.forEach((v, i) => { assert.ok(f.lo[i] <= v && f.hi[i] >= v, `${s.name}: channel ${i}`); });
  }
  const dark = feltOf([14, 27, 51]), mid = feltOf([120, 120, 120]);
  assert.ok(dark.hi[2] - 51 > 18, "the War table's navy cloth has room to show its nap");
  assert.equal(mid.hi[0], Math.round(120 * 1.3 + 8));
});

test("each style picks its cloth, and the cloth follows the look's ground and line only through the one hook", () => {
  clothOver(null);
  assert.deepEqual(wear("war").table.baize, STYLES.war.table.baize);
  assert.deepEqual(wear("traditional", "day", null, "garden").table.baize, STYLES.traditional.lands.garden.table.baize, "Traditional's own cloth for a game");
  for (const [key, tone] of [["clear", "dark"], ["parchment", "light"], ["tent", "dark"]]) {
    const s = tableLook(presetRecord(key, tone), {});
    clothOver(clothOf(s));
    for (const [name, game] of [["war", ""], ["traditional", "stacking"], ["traditional", "garden"]]) {
      const st = wear(name, "day", null, game).table;
      assert.deepEqual(st.baize, rgbOf(s.tokens.ground), `${name} ${game}: the cloth is the look's ground`);
      assert.deepEqual(st.rule, rgbOf(s.tokens.line), `${name} ${game}: the rule is the look's line`);
      const f = feltOf(st.baize);
      st.baize.forEach((v, i) => assert.ok(f.lo[i] <= v && f.hi[i] >= v));
    }
  }
  clothOver(null);
  assert.deepEqual(wear("traditional", "day", null, "stacking").table.baize, STYLES.traditional.lands.stacking.table.baize, "off again: the style's own");
});

test("the painter draws the table from these parts, only in the tilted looks, with no picture", () => {
  const paint = readFileSync(new URL("../src/map/paint.js", import.meta.url), "utf8"), board = readFileSync(new URL("../src/map/board.js", import.meta.url), "utf8");
  assert.match(paint, /feltOf\(st\.baize\)/, "the felt from the worn cloth");
  assert.doesNotMatch(paint, /uWood/, "no wood picture: the edge is made in code");
  assert.match(board, /table: L\.rise > 0 \? table : null/, "Flat draws no table");
  assert.match(board, /tableOf\(boundsOf\(m\), m\.R\)/, "sized once from the board");
});
