// SPDX-License-Identifier: AGPL-3.0-or-later
// Frozen copy of banners rules version 13 from 119380d (src/games/atlas.js), changed only in its import paths. Do not edit: npm run check stops when it differs.
// The atlas: the world at the genre's size, 42 provinces in 6 lands of our own on the same real coast (ruling 176), which
// Concerto of Conquest' Traditional plays from rules 11 on (src/games/banners/rules.js mapOf). Made the way areas.js makes the
// world, in the same board shape, so the page draws it as it draws the world. It is kept apart from areas.js on purpose:
// older rules versions on the shelf read areas.js, and their rules hashes stay as they were.
import { chance, seedState } from "../../../../../core/index.js";
import { starts, steps } from "./areas.js";
import { CELLS, COLS, CROSSINGS, LANDS, MARKS, NAMES, REGION } from "./maps/atlas.js";

const SIGNS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const far = ([q, r]) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
const made = {};
/**
 * The lands as they are grouped. "first" is rules 11 and 12: lands of 8, 5, 6, 7, 11 and 5 paying what areas.js's rule on
 * size and borders gives. "genre" is rules 13 on (ruling 194): three border provinces change lands (Anahuac to the Frost March,
 * Atlas to the Old Kingdoms, Sunda to the Silk Lands), so the lands hold the genre's 9, 4, 7, 6, 12 and 4, and each pays the
 * genre's fixed 5, 2, 5, 3, 7 and 2. The coast, the provinces and their borders are our own and stay as they are.
 */
const GROUPS = { first: { moves: [], pay: null }, genre: { moves: [[8, 0], [19, 2], [37, 4]], pay: [5, 2, 5, 3, 7, 2] } };

/** The closest two cells of two groups of cells. */
function closest(cells, A, B) {
  let best = null;
  for (const i of A) for (const j of B) { const d = far([cells[i][0] - cells[j][0], cells[i][1] - cells[j][1]]); if (!best || d < best[0]) best = [d, i, j]; }
  return best;
}

/** The atlas board, in the shape areaBoard gives (src/games/areas.js), made once for each grouping of its lands. */
export function atlasBoard(group = "first") {
  if (made[group]) return made[group];
  const { moves, pay } = GROUPS[group], region = [...REGION];
  for (const [i, k] of moves) region[i] = k;
  const cells = [], of = [], at = new Map();
  CELLS.forEach((line, r) => {
    let c = 0, many = "";
    const put = (o) => { for (let k = 0; k < (Number(many) || 1); k++) { const q = c - (r - (r & 1)) / 2; at.set(q * 1000 + r, cells.length); cells.push([q, r]); of.push(o); c++; } many = ""; };
    for (let i = 0; i < line.length; i++) {
      const s = line[i];
      if (s === "~") put(SIGNS.indexOf(line[++i]));
      else if (s >= "0" && s <= "9") many += s;
      else put(s === "." ? -1 : SIGNS.indexOf(s));
    }
    while (c < COLS) put(-1);
  });
  const fine = cells.map(([q, r]) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]].map(([x, y]) => at.get((q + x) * 1000 + r + y)).filter((x) => x !== undefined));
  const n = NAMES.length, mine = NAMES.map(() => []), touch = NAMES.map(() => new Set());
  of.forEach((o, i) => { if (o >= 0) { mine[o].push(i); for (const m of fine[i]) if (of[m] >= 0 && of[m] !== o) touch[o].add(of[m]); } });
  const links = CROSSINGS, ends = links.map(([x, y]) => closest(cells, mine[x], mine[y]).slice(1));
  const dry = touch.map((s) => [...s].sort((x, y) => x - y));
  const near = dry.map((list, i) => [...new Set([...list, ...links.flatMap(([x, y]) => (x === i ? [y] : y === i ? [x] : []))])].sort((x, y) => x - y));
  const sizes = LANDS.map((_, k) => region.filter((x) => x === k).length), apart = (i, j) => far([cells[i][0] - cells[j][0], cells[i][1] - cells[j][1]]);
  // the middle of a province: the cell farthest from its border, then nearest its other cells; then away from its neighbours' middles
  const deep = [], mid = mine.map((list, k) => {
    const edge = list.filter((i) => fine[i].length < 6 || fine[i].some((m) => of[m] !== k)), d = steps(fine, edge, (m) => of[m] === k);
    deep[k] = d;
    const gap = (i) => list.reduce((s, m) => s + apart(i, m), 0);
    return list.reduce((x, y) => ((d[y] - d[x] || gap(x) - gap(y)) > 0 ? y : x));
  });
  for (let pass = 0; pass < 3; pass++) {
    for (let k = 0; k < n; k++) {
      const v = (i) => 5 * Math.min(4, ...near[k].map((o) => apart(mid[o], i))) + 3 * deep[k][i];
      for (const i of mine[k]) if (v(i) > v(mid[k])) mid[k] = i;
    }
  }
  const b = { n, near, dry, links, ends, region, sizes, fine: cells, of, mid, names: NAMES, lands: LANDS, flat: true, marks: MARKS }, dice = chance(seedState("areas/atlas/0"));
  b.starts = {};
  for (const s of [2, 3, 4, 5, 6]) b.starts[s] = starts(b, s, dice).at;
  if (pay) b.pay = pay;
  made[group] = Object.freeze({ ...b, tries: 1 });
  return made[group];
}
