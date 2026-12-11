// SPDX-License-Identifier: AGPL-3.0-or-later
// p126: the table a 3D board lies on, looks only: a felt top the size of the board and a wooden edge round it, made in code (no
// picture). Pure: the table's size from a board's bounds and the felt's two tones from its cloth, so they are tested alone
// (test/table.test.mjs). The painter draws it (src/map/paint.js, the table branch) under every board made by createBoard:
// Concerto of Conquest, Shanty of the Shores, Pastorale of Plenty, Rhapsody of Realms, the stacking game and Floral Harmony. Flat draws no table.
// The cloth's colour is the style's (style.js table.baize and table.rule), or the look's when "Table cloth follows the look" is on
// (style.js clothOver, set by site/tablelook.js): nothing here chooses a colour of its own.

/** The board's bounds in its picture ({ w, h, ids }, src/map/hexes.js): the box round every cell, [x0, y0, x1, y1]; the whole
 *  picture when it holds no cell. Read once, when the board is made. */
export function boundsOf({ w, h, ids }) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let a = -1, b = -1;
    for (let x = 0; x < w; x++) if (ids[row + x]) { if (a < 0) a = x; b = x; }
    if (a < 0) continue;
    if (a < x0) x0 = a;
    if (b > x1) x1 = b;
    if (y < y0) y0 = y;
    y1 = y;
  }
  return x1 < 0 ? [0, 0, w, h] : [x0, y0, x1 + 1, y1 + 1];
}

/**
 * The table under a board with these bounds ([x0, y0, x1, y1] in picture units) and cells of radius R:
 *   felt   - the cloth, [x0, y0, x1, y1]: the bounds and a hem round them, so no cell ever lies on the edge
 *   rail   - how wide the wooden edge is, outside the felt
 *   round  - the felt's corner radius (the edge follows it)
 *   rise   - how high the edge stands above the felt (low, so it never hides the board's own edge)
 *   rule   - how far in from the felt's edge the rule runs, inside the hem and clear of the cells
 * Everything grows with the board, so a small board and a world map sit alike; the camera is never asked.
 */
export function tableOf([x0, y0, x1, y1], R = 20) {
  const span = Math.max(x1 - x0, y1 - y0, 1), r = Math.max(1, R);
  const hem = Math.max(r * 1.6, span * 0.07), rail = Math.max(r * 0.75, span * 0.035);
  return { felt: [x0 - hem, y0 - hem, x1 + hem, y1 + hem], rail, round: Math.min(hem, rail * 1.4), rise: rail * 0.3, rule: hem * 0.38 };
}

const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
/** The felt's two tones from its cloth ([r, g, b], 0 to 255): lo, where the nap lies away from the lamp, and hi, where it
 *  catches it. The cloth sits between them, so the style's (or the look's) colour is what reads; a very dark cloth is
 *  given a little more lift, so it reads as cloth and not as empty space. */
export function feltOf(baize) {
  const lum = (0.2126 * baize[0] + 0.7152 * baize[1] + 0.0722 * baize[2]) / 255, lift = lum < 0.12 ? 10 * (1 - lum / 0.12) : 0;
  return { lo: baize.map((v) => clamp(v * 0.7)), hi: baize.map((v) => clamp(v * 1.3 + 8 + lift)) };
}
