// SPDX-License-Identifier: AGPL-3.0-or-later
// Frozen copy of glass rules version 13 from 1082a0b (src/games/glass/sea.js), changed only in its import paths. Do not edit: npm run check stops when it differs.
// Pastorale of Plenty, Traditional: the seafaring add-on's boards (ruling 200, rules version 11). Three scenarios, each with a
// board for two to four seats and a larger one for five and six. The boards are our own layouts, sized near the original's: a
// home island with isles beyond a strait (the outer isles), four (six) islands of a size (the four isles), and a home island
// facing mist that hides land and sea until a road or ship comes beside it (the misty isles). The rules live in corner.js; this
// file holds only the maps, the tile pools for each, and the islands they make. It imports nothing of corner.js.
import { hexBoard } from "./src/games/hex.js";

/** The scenarios, as the option names them, in order. */
export const SEAWAYS = ["outer", "four", "mist"];
/**
 * Each scenario: points to win; points for the first village on each island where the seat had none after the opening (0: none);
 * where the openings go (home: on the home island; any: anywhere); and its two boards. A board: rows of letters, one a hex, a row
 * for each r from -R to R and q from left to right (each indented by |r| so the rows draw the board): ~ sea, h land from the home
 * pool, d a desert, i land from the isles' pool, g a gold field, f mist. Pools count tiles good by good (grain, ore, brick,
 * lumber, wool); numbers count tokens by number. Mist hides a pile of tiles (land by good, gold fields and sea) and its own numbers.
 */
export const SEA_MAPS = {
  outer: { goal: 14, bonus: 2, opening: "home",
    small: { radius: 4, home: [4, 3, 3, 4, 4], isle: [3, 3, 3, 3, 2], numbers: { 2: 2, 3: 4, 4: 4, 5: 4, 6: 3, 8: 3, 9: 4, 10: 4, 11: 4, 12: 2 }, rows: [
      "    i i i ~ i",
      "   ~ ~ ~ ~ ~ g",
      "  ~ ~ h h h ~ i",
      " ~ ~ h h h h ~ ~",
      "i ~ h h d h h ~ i",
      " i ~ h h h h ~ i",
      "  ~ ~ h h h ~ ~",
      "   i ~ ~ ~ ~ i",
      "    i g ~ i i"] },
    large: { radius: 5, home: [6, 5, 5, 6, 6], isle: [4, 4, 4, 4, 4], numbers: { 2: 3, 3: 6, 4: 6, 5: 6, 6: 5, 8: 5, 9: 6, 10: 6, 11: 5, 12: 2 }, rows: [
      "     i i i ~ i g",
      "    ~ ~ ~ ~ ~ ~ i",
      "   i ~ h h h ~ ~ ~",
      "  i ~ h h h h ~ ~ i",
      " ~ ~ h h h h h ~ ~ i",
      "i ~ h h h d h h ~ ~ i",
      " i ~ h h h h d ~ ~ ~",
      "  i ~ h h h h ~ ~ i",
      "   ~ ~ h h h ~ ~ i",
      "    i ~ ~ ~ ~ ~ ~",
      "     i i ~ g i i"] } },
  four: { goal: 13, bonus: 2, opening: "any",
    small: { radius: 4, home: [6, 6, 6, 6, 6], numbers: { 2: 2, 3: 3, 4: 3, 5: 4, 6: 3, 8: 3, 9: 4, 10: 3, 11: 3, 12: 2 }, rows: [
      "    h h ~ h h",
      "   h h ~ ~ h h",
      "  h d h ~ h h h",
      " ~ ~ h ~ ~ h ~ ~",
      "~ ~ ~ ~ ~ ~ ~ ~ ~",
      " ~ ~ h ~ ~ h ~ ~",
      "  h h h ~ h d h",
      "   h h ~ ~ h h",
      "    h h ~ h h"] },
    large: { radius: 5, home: [9, 9, 9, 9, 8], numbers: { 2: 3, 3: 5, 4: 5, 5: 5, 6: 4, 8: 4, 9: 5, 10: 5, 11: 5, 12: 3 }, rows: [
      "     h h ~ ~ h h",
      "    h h h ~ h h h",
      "   ~ h h ~ ~ h h ~",
      "  h ~ ~ ~ ~ ~ ~ ~ h",
      " h h ~ ~ ~ ~ ~ ~ h h",
      "h d h ~ ~ ~ ~ ~ h d h",
      " h h ~ ~ ~ ~ ~ ~ h h",
      "  h ~ ~ ~ ~ ~ ~ ~ h",
      "   ~ h h ~ ~ h h ~",
      "    h h h ~ h h h",
      "     h h ~ ~ h h"] } },
  mist: { goal: 12, bonus: 0, opening: "home",
    small: { radius: 4, home: [3, 3, 2, 3, 3], numbers: { 2: 1, 3: 1, 4: 2, 5: 2, 6: 1, 8: 2, 9: 2, 10: 1, 11: 1, 12: 1 },
      mist: { land: [2, 2, 2, 2, 2], gold: 1, sea: 6, numbers: { 3: 1, 4: 1, 5: 1, 6: 1, 8: 1, 9: 2, 10: 2, 11: 1, 12: 1 } }, rows: [
      "    ~ f f f ~",
      "   ~ f f f f ~",
      "  ~ f f ~ f f ~",
      " ~ f f f f f f ~",
      "~ ~ ~ ~ ~ ~ ~ ~ ~",
      " ~ h h h h h h ~",
      "  ~ h h d h h ~",
      "   ~ h h h h ~",
      "    ~ ~ ~ ~ ~"] },
    large: { radius: 5, home: [5, 4, 4, 4, 4], numbers: { 2: 1, 3: 2, 4: 2, 5: 3, 6: 2, 8: 2, 9: 3, 10: 2, 11: 2, 12: 2 },
      mist: { land: [3, 2, 2, 3, 2], gold: 1, sea: 7, numbers: { 2: 1, 3: 1, 4: 2, 5: 1, 6: 1, 8: 1, 9: 1, 10: 2, 11: 2, 12: 1 } }, rows: [
      "     ~ f f f f ~",
      "    ~ f f ~ f f ~",
      "   ~ f f f f f f ~",
      "  ~ f f f ~ f f f ~",
      " ~ ~ ~ ~ ~ ~ ~ ~ ~ ~",
      "~ ~ h h h h h h h ~ ~",
      " ~ ~ h h h d h h h ~",
      "  ~ ~ h h h h h ~ ~",
      "   ~ ~ h h d h ~ ~",
      "    ~ ~ ~ ~ ~ ~ ~",
      "     ~ ~ ~ ~ ~ ~"] } },
};
/** A board's name: the scenario and its size. */
export const seaName = (way, seats) => `sea-${way}-${seats > 4 ? "large" : "small"}`;
/** Numbers counted by number, as a list. */
export const numbersOf = (counts) => Object.entries(counts).flatMap(([n, k]) => Array(k).fill(Number(n)));

const read = new Map();
/** A board read from its rows: the letter on each cell of hexBoard(radius), and the islands (each land cell's island, NONE (-1) on
 *  sea and mist: land found in the mist is not counted as an island of its own). */
export function seaBoard(name) {
  if (read.has(name)) return read.get(name);
  const [, way, size] = name.split("-"), map = SEA_MAPS[way][size], R = map.radius, b = hexBoard(R);
  const letter = b.cells.map(([q, r]) => {
    const row = map.rows[r + R].trim().split(/\s+/);
    if (row.length !== 2 * R + 1 - Math.abs(r)) throw new Error(`${name}: row ${r} has ${row.length} hexes`);
    return row[q - Math.max(-R, -R - r)];
  });
  const dry = (i) => "hdig".includes(letter[i]), island = b.cells.map(() => -1);
  let n = 0;
  b.cells.forEach((_, i) => {
    if (!dry(i) || island[i] >= 0) return;
    const queue = [i];
    island[i] = n;
    for (let k = 0; k < queue.length; k++) for (const m of b.near[queue[k]]) if (dry(m) && island[m] < 0) { island[m] = n; queue.push(m); }
    n++;
  });
  const out = { name, way, size, map, radius: R, letter, island, islands: n };
  read.set(name, out);
  return out;
}
