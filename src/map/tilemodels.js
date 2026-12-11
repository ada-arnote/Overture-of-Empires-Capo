// SPDX-License-Identifier: AGPL-3.0-or-later
// tile hook: the tile game's models for the tabletop look, made in code with the geometry kit (our own work). Each tile
// kind is one model: a bevelled slab of meadow with its lanes as raised cobbled strips, its towns as walled plateaus with
// roofed houses, wells of stone, flags for markets and a few trees. Side 1, middle at (0, 0), +y toward the player, z up.
// Stewards: an enamel pawn on a pewter ring, standing, or lying down for a meadow. Looks only: no rule reads a model.
// The kinds come in as data (the game's tile list: edges, ports, features), so the 3D layer knows no game.
import { bake, box, lathe, move, prism } from "./kit.js";

/** The palette the tabletop paints with, by slot. */
export const TILE_PAL = [
  [118, 148, 78], [96, 128, 64], [226, 212, 176], [160, 140, 106], [218, 196, 156], [148, 124, 96], [164, 74, 52], [72, 66, 60],
  [58, 102, 132], [170, 166, 156], [50, 92, 58], [104, 76, 52], [48, 92, 164], [70, 48, 34], [255, 232, 160], [128, 104, 74],
];
const S = { meadow: 0, grass: 1, lane: 2, cobble: 3, plaster: 4, wall: 5, roof: 6, dark: 7, water: 8, stone: 9, pine: 10, trunk: 11, flag: 12, table: 13, light: 14, earth: 15 };
/** The palette's slots by name, so a style may give its own colour for any of them (style.js lands.tile.pal). */
export const TILE_SLOT = Object.freeze({ ...S });
const c = (slot, shade = 128) => [S[slot], shade, 0], UP = Math.PI / 2;
/** The slab's top: everything on a tile stands on it. */
export const TOP = 0.08;

const HALF = [[0.25, 0.14], [0.75, 0.14], [0.86, 0.25], [0.86, 0.75], [0.75, 0.86], [0.25, 0.86], [0.14, 0.75], [0.14, 0.25]];
const MID = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], CORNER = [[0, 0], [1, 0], [1, 1], [0, 1]];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const bend = ([a, b]) => ((a - b + 4) % 2 === 0 ? [0.5, 0.5] : mix([0.5, 0.5], CORNER[(a + 1) % 4 === b ? b : a], 0.4));
const curve = (a, m, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * m[0] + t * t * b[0], u * u * a[1] + 2 * u * t * m[1] + t * t * b[1]]; });
const run = (edges) => { if (edges.length === 4) return [0, 4]; for (let s = 0; s < 4; s++) if (edges.every((e) => (e - s + 4) % 4 < edges.length)) return [s, edges.length]; return null; };
/** The outline of a town on a tile, as points (the same shape as the flat board's). */
function townOutline(edges) {
  const r = run(edges);
  if (!r) {
    const horizontal = edges[0] % 2 === 1;
    return horizontal ? [[1, 0], ...curve([1, 1], [0.5, 0.62], [0, 1], 8).slice(0, -1), [0, 1], ...curve([0, 0], [0.5, 0.38], [1, 0], 8).slice(0, -1)]
      : [[0, 0], ...curve([1, 0], [0.62, 0.5], [1, 1], 8).slice(0, -1), [1, 1], ...curve([0, 1], [0.38, 0.5], [0, 0], 8).slice(0, -1)];
  }
  const [s, n] = r, pts = [];
  for (let i = 0; i <= n; i++) pts.push(CORNER[(s + i) % 4]);
  if (n === 4) return pts.slice(0, 4);
  const towards = n === 1 ? MID[s] : n === 2 ? CORNER[(s + 1) % 4] : MID[(s + 3) % 4], k = n === 3 ? -0.16 : n === 2 ? -0.08 : -0.14;
  pts.push(...curve(CORNER[(s + n) % 4], [0.5 + (towards[0] - 0.5) * k * 2, 0.5 + (towards[1] - 0.5) * k * 2], CORNER[s], 10).slice(1, -1));
  return pts;
}
/** Where a feature's piece stands on the tile, unturned, from 0 to 1 (the flat board's rule). */
function anchor(K, f) {
  const F = K.feats[f];
  if (F.kind === "well") return [0.5, 0.5];
  if (F.kind === "orchard") { const m = K.feats.find((M) => M.kind === "meadow"); return m ? meadowSpot(m, 0.1) : [0.5, 0.5]; } // in the tile's meadow, off the middle where a lane or town runs through it
  if (F.kind === "town") { const r = run(F.edges); if (!r || r[1] >= 3) return [0.5, 0.5]; return r[1] === 1 ? mix(MID[r[0]], [0.5, 0.5], 0.28) : mix(CORNER[(r[0] + 1) % 4], [0.5, 0.5], 0.42); }
  if (F.kind === "lane" || F.kind === "river") { if (F.edges.length === 1) return mix(MID[F.edges[0]], [0.5, 0.5], 0.42); const [a, b] = F.edges.map((e) => MID[e]), m = bend(F.edges); return [0.25 * a[0] + 0.5 * m[0] + 0.25 * b[0], 0.25 * a[1] + 0.5 * m[1] + 0.25 * b[1]]; }
  return null;
}
/** Where a meadow's piece lies: the middle of its halves, kept off the middle of the tile (nearer than `near` and it takes its first half's point). */
function meadowSpot(F, near) {
  if (!F.halves.length) return [0.5, 0.5]; // a field with no edge: the middle of the tile
  const pts = F.halves.map((h) => HALF[h]), avg = [pts.reduce((n, q) => n + q[0], 0) / pts.length, pts.reduce((n, q) => n + q[1], 0) / pts.length], apart = pts.length === 2 && Math.abs(F.halves[0] - F.halves[1]) > 1 && Math.abs(F.halves[0] - F.halves[1]) < 7;
  return Math.abs(avg[0] - 0.5) + Math.abs(avg[1] - 0.5) < near || apart ? pts[0] : avg;
}
/** A strip along a line of points, w wide, raised from z0 to z1. */
function strip(o, line, w, z0, z1, col) {
  const left = [], right = [];
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    left.push([p[0] + nx * w / 2, p[1] + ny * w / 2]); right.push([p[0] - nx * w / 2, p[1] - ny * w / 2]);
  });
  return prism(o, [...left, ...right.reverse()], z0, z1, col);
}
/** A gable roof over a box 2w by 2d, ridge along y. */
const gable = (o, w, d, z, rise, col) => move(o, prism([], [[-w, 0], [w, 0], [0, rise]], -d, d, col), 0, 0, z, 1, 0, UP);
function house(o, x, y, s = 1, turn = 0) {
  const p = [];
  box(p, -0.06, -0.05, 0, 0.06, 0.05, 0.07, c("plaster", 150));
  gable(p, 0.068, 0.058, 0.07, 0.06, c("roof"));
  return move(o, p, x, y, TOP + 0.04, s, turn);
}
/** A fruit tree for an orchard: a round crown on a short trunk, with a few red fruit. */
function fruitTree(o, x, y, s = 1) {
  const p = lathe([], [[0.02, 0], [0.018, 0.05]], 5, c("trunk"), 0, true);
  lathe(p, [[0.03, 0.05], [0.07, 0.085], [0.08, 0.13], [0.06, 0.18], [0.02, 0.205], [0, 0.21]], 9, c("grass", 150), 0, true, 0.2);
  for (const [fx, fy, fz] of [[0.06, 0.02, 0.12], [-0.05, 0.05, 0.15], [0.01, -0.07, 0.11]]) box(p, fx - 0.012, fy - 0.012, fz, fx + 0.012, fy + 0.012, fz + 0.024, c("roof"));
  return move(o, p, x, y, TOP, s);
}
const tree = (o, x, y, s = 1) => { const p = lathe([], [[0.018, 0], [0.016, 0.05]], 5, c("trunk"), 0, true); lathe(p, [[0.07, 0.04], [0.05, 0.1], [0, 0.2]], 7, c("pine"), 0, true, 0.3); return move(o, p, x, y, TOP, s); };

/** One tile kind's model. */
function tileModel(K, k) {
  const o = [], at = ([x, y]) => [x - 0.5, y - 0.5];
  box(o, -0.49, -0.49, 0, 0.49, 0.49, TOP, c("meadow"), 0, 0.012);
  box(o, -0.47, -0.47, -0.02, 0.47, 0.47, 0.002, c("earth")); // the underside, a little in from the edge
  // grass tufts, the same on every tile of a kind
  for (let i = 0; i < 6; i++) { const a = ((k * 7 + i * 13) % 17) / 17, b = ((k * 5 + i * 11) % 19) / 19; box(o, -0.4 + a * 0.8, -0.4 + b * 0.8, TOP - 0.002, -0.37 + a * 0.8, -0.39 + b * 0.8, TOP + 0.01, c("grass")); }
  for (const F of K.feats) { // the river lies in a channel a little lower than the lanes, so a lane across it reads as a bridge
    if (F.kind !== "river") continue;
    const line = F.edges.length === 2 ? curve(MID[F.edges[0]], bend(F.edges), MID[F.edges[1]], 12) : [MID[F.edges[0]], [0.5, 0.5]], pts = line.map(at);
    strip(o, pts, 0.24, TOP - 0.004, TOP + 0.004, c("stone"));
    strip(o, pts, 0.19, TOP - 0.004, TOP + 0.008, c("water"));
    if (F.edges.length === 1) { const pool = /pond/i.test(K.name) ? 0.22 : 0.13; lathe(o, [[pool + 0.025, TOP - 0.004], [pool + 0.025, TOP + 0.004], [0, TOP + 0.004]], 16, c("stone")); lathe(o, [[pool, TOP + 0.004], [pool, TOP + 0.009], [0, TOP + 0.009]], 16, c("water")); }
  }
  for (const F of K.feats) { // a causeway: a straight road on a low stone bank, over whatever it crosses
    if (!F.span) continue;
    const pts = F.edges.map((e) => at(MID[e]));
    strip(o, pts, 0.19, TOP - 0.004, TOP + 0.03, c("stone"));
    strip(o, pts, 0.12, TOP - 0.004, TOP + 0.036, c("lane"));
  }
  for (const F of K.feats) {
    if (F.kind !== "lane" || F.span) continue;
    const line = F.edges.length === 2 ? curve(MID[F.edges[0]], bend(F.edges), MID[F.edges[1]], 12) : [MID[F.edges[0]], F.gate >= 0 ? mix([0.5, 0.5], MID[K.feats[F.gate].edges[0]], 0.5) : [0.5, 0.5]];
    const pts = line.map(at);
    strip(o, pts, 0.17, TOP - 0.004, TOP + 0.012, c("cobble"));
    strip(o, pts, 0.11, TOP - 0.004, TOP + 0.018, c("lane"));
  }
  const ends = K.feats.filter((F) => F.kind === "lane" && F.edges.length === 1 && F.gate < 0).length, well = K.feats.some((F) => F.kind === "well");
  if (ends >= 2 && !well) house(o, 0, 0, 1.1, 0.4);
  K.feats.forEach((F, f) => { // a tavern: a small house by a round pond, in the field nearest its lane
    if (!F.inn) return;
    const a = anchor(K, f), near = K.feats.filter((M) => M.kind === "meadow" && M.halves.length).map((M) => meadowSpot(M, 0.2)).sort((p, q) => Math.hypot(p[0] - a[0], p[1] - a[1]) - Math.hypot(q[0] - a[0], q[1] - a[1]))[0];
    const [ix, iy] = at(near ? mix(a, near, 0.6) : a);
    move(o, lathe([], [[0.06, 0], [0.06, 0.006], [0, 0.006]], 12, c("water")), ix + 0.04, iy + 0.03, TOP);
    house(o, ix - 0.04, iy - 0.04, 0.8, 0);
  });
  K.feats.forEach((F, f) => {
    if (F.kind !== "town") return;
    if (F.city) { // a tile of the walled city: walls and roofs everywhere but its fields
      const mine = new Set(K.feats.flatMap((M) => (M.kind === "meadow" ? M.halves : []))), pt = (h) => mix(CORNER[h >> 1], CORNER[((h >> 1) + 1) % 4], (h & 1) * 0.5);
      for (let h = 0; h < 8; h++) if (!mine.has(h)) { const tri = [pt(h), pt((h + 1) % 8), [0.5, 0.5]].map(at); prism(o, tri, TOP - 0.004, TOP + 0.05, c("wall"), 0, 0.012); prism(o, tri, TOP + 0.04, TOP + 0.052, c("plaster"), 0, 0.045); }
      if (!mine.size) { house(o, ...at([0.35, 0.4]), 1, 0.2); house(o, ...at([0.62, 0.6]), 1.2, -0.4); }
      return;
    }
    const outline = townOutline(F.edges).map(at);
    prism(o, outline, TOP - 0.004, TOP + 0.05, c("wall"), 0, 0.012);
    prism(o, outline, TOP + 0.04, TOP + 0.052, c("plaster"), 0, 0.045);
    const [ax, ay] = at(anchor(K, f)), many = F.edges.length;
    house(o, ax - 0.1, ay - 0.02, 1, 0.2);
    house(o, ax + 0.1, ay - 0.04, 0.9, -0.3);
    if (many >= 2) house(o, ax, ay + 0.1, 1, 1.4);
    if (many >= 3) { house(o, ax - 0.16, ay + 0.16, 0.9, 0.9); house(o, ax + 0.18, ay + 0.14, 1, -1.1); }
    if (F.hall) { house(o, ax, ay - 0.12, 1.5, 0); house(o, ax, ay - 0.12, 1.1, Math.PI / 2); } // the great hall: a big hall crossed by another
    if (F.ware !== undefined) { // the traders' goods: a jar of wine, a sheaf of wheat, a bale of wool
      const gx = ax - 0.08, gy = ay + 0.13;
      if (F.ware === 0) move(o, lathe([], [[0.03, 0], [0.045, 0.04], [0.03, 0.08], [0.018, 0.1], [0, 0.1]], 10, c("roof")), gx, gy, TOP);
      else if (F.ware === 1) move(o, lathe([], [[0.035, 0], [0.015, 0.05], [0.04, 0.11], [0, 0.12]], 8, c("light")), gx, gy, TOP);
      else box(o, gx - 0.05, gy - 0.035, TOP, gx + 0.05, gy + 0.035, TOP + 0.06, c("lane"));
    }
    for (let b = 0; b < +(F.market || 0); b++) { // a banner, or two side by side
      const bx = ax + 0.02 - b * 0.13;
      move(o, lathe([], [[0.008, 0], [0.008, 0.2], [0, 0.21]], 5, c("dark")), bx, ay + 0.02, TOP + 0.05);
      move(o, prism([], [[0, 0], [0.11, -0.01], [0.09, -0.04], [0.11, -0.07], [0, -0.075]], -0.005, 0.005, c("flag")), bx, ay + 0.02, TOP + 0.25, 1, 0, UP);
    }
  });
  if (K.hill) move(o, lathe([], [[0.17, 0], [0.11, 0.09], [0.05, 0.16], [0.03, 0.15], [0, 0.15]], 10, c("dark")), 0.27, -0.29, TOP); // a smoking hill
  if (K.ring) move(o, lathe([], [[0.085, 0], [0.085, 0.03], [0.05, 0.03], [0.05, 0.004], [0, 0.004]], 12, c("stone")), 0.3, 0.3, TOP); // a stone ring
  if (K.tower) { const [fx, fy] = towerAt(K); box(o, fx - 0.58, fy - 0.58, TOP, fx - 0.42, fy - 0.42, TOP + 0.01, c("stone")); } // a tower footing: a square of stone
  if (K.wyrm) box(o, -0.36, 0.28, TOP, -0.22, 0.32, TOP + 0.012, c("roof")); // a wyrm's mark: a red bar in the field
  if (K.lady !== undefined) { const [lx, ly] = at(anchor(K, K.lady)); move(o, lathe([], [[0.04, 0], [0.04, 0.05], [0.025, 0.035], [0, 0.04]], 6, c("light")), lx - 0.1, ly + 0.08, TOP + 0.05); } // the lady's crown
  if (K.fount) { // the fountain square: paving round a basin of water
    box(o, -0.28, -0.28, TOP, 0.28, 0.28, TOP + 0.012, c("cobble"));
    lathe(o, [[0.2, TOP], [0.2, TOP + 0.05], [0.17, TOP + 0.05], [0.17, TOP + 0.02], [0, TOP + 0.02]], 16, c("stone"));
    lathe(o, [[0.168, TOP + 0.021], [0, TOP + 0.021]], 16, c("water"));
    lathe(o, [[0.03, TOP + 0.02], [0.025, TOP + 0.12], [0.05, TOP + 0.13], [0, TOP + 0.14]], 8, c("stone"));
  }
  if (well) {
    lathe(o, [[0.11, TOP], [0.11, TOP + 0.06], [0.08, TOP + 0.06], [0.08, TOP + 0.03], [0, TOP + 0.03]], 12, c("stone"));
    lathe(o, [[0.078, TOP + 0.031], [0, TOP + 0.031]], 12, c("water"));
  }
  K.feats.forEach((F, f) => {
    if (F.kind !== "orchard") return;
    const [ax, ay] = at(anchor(K, f));
    fruitTree(o, ax, ay - 0.07, 1.05); fruitTree(o, ax - 0.085, ay + 0.05, 1); fruitTree(o, ax + 0.085, ay + 0.05, 0.95);
  });
  // trees in meadow corners: where both halves either side of a corner are meadow
  const meadowHalf = (h) => { const port = (h >> 1) * 3 + (h & 1 ? 2 : 0), f = K.port[port]; return f >= 0 && K.feats[f].kind === "meadow"; };
  [[7, 0, [0.14, 0.14]], [1, 2, [0.86, 0.14]], [3, 4, [0.86, 0.86]], [5, 6, [0.14, 0.86]]].forEach(([a, b, p], i) => {
    if (!meadowHalf(a) || !meadowHalf(b) || (k + i) % 3 === 0) return;
    tree(o, p[0] - 0.5, p[1] - 0.5, 0.9 + ((k + i) % 3) * 0.12);
  });
  return o;
}
/** A steward: a pewter ring, an enamel body (the owner's colour), a head. Standing about 0.3 high. */
function steward() {
  const o = [];
  lathe(o, [[0.085, 0], [0.09, 0.012], [0.08, 0.024], [0, 0.024]], 12, c("stone"), 2);
  lathe(o, [[0.075, 0.024], [0.07, 0.04], [0.045, 0.07], [0.03, 0.16], [0.045, 0.18], [0.03, 0.19]], 12, c("plaster"), 1);
  lathe(o, [[0.03, 0.19], [0.05, 0.21], [0.055, 0.24], [0.045, 0.27], [0, 0.285]], 10, c("plaster"), 1);
  return o;
}
/** A keeper: a pewter ring, a robed body in the owner's colour that flares to the ground, and a tall hat, so it is never taken for a steward. About 0.34 high. */
function keeper() {
  const o = [];
  lathe(o, [[0.1, 0], [0.105, 0.012], [0.095, 0.024], [0, 0.024]], 12, c("stone"), 2);
  lathe(o, [[0.085, 0.024], [0.07, 0.07], [0.045, 0.15], [0.032, 0.2]], 12, c("plaster"), 1);
  lathe(o, [[0.032, 0.2], [0.05, 0.215], [0.045, 0.245], [0, 0.255]], 10, c("plaster"), 1);
  lathe(o, [[0.06, 0.245], [0.04, 0.255], [0.02, 0.33], [0, 0.34]], 10, c("dark"));
  return o;
}
/** A mason: a pewter ring and a squared block of stone in the owner's colour, stepped at the top. About 0.17 high. */
function mason() {
  const o = [];
  lathe(o, [[0.075, 0], [0.08, 0.012], [0.07, 0.024], [0, 0.024]], 12, c("stone"), 2);
  box(o, -0.055, -0.045, 0.024, 0.055, 0.045, 0.12, c("plaster"));
  box(o, -0.035, -0.03, 0.12, 0.035, 0.03, 0.17, c("plaster"));
  return o;
}
/** A hog: a long body in the owner's colour on four short legs, with a snout. About 0.12 high. */
function hog() {
  const o = [];
  box(o, -0.085, -0.045, 0.04, 0.075, 0.045, 0.12, c("plaster"));
  box(o, 0.075, -0.022, 0.06, 0.1, 0.022, 0.1, c("plaster"));
  for (const [x, y] of [[-0.07, -0.04], [-0.07, 0.025], [0.045, -0.04], [0.045, 0.025]]) box(o, x, y, 0, x + 0.02, y + 0.015, 0.04, c("plaster"));
  return o;
}
/** A reeve: a pewter ring, a straight coat in the owner's colour and a broad-brimmed hat. About 0.33 high. */
function reeve() {
  const o = [];
  lathe(o, [[0.09, 0], [0.095, 0.012], [0.085, 0.024], [0, 0.024]], 12, c("stone"), 2);
  lathe(o, [[0.06, 0.024], [0.05, 0.18], [0.035, 0.2]], 12, c("plaster"), 1);
  lathe(o, [[0.035, 0.2], [0.045, 0.22], [0.04, 0.25], [0, 0.26]], 10, c("plaster"), 1);
  lathe(o, [[0.075, 0.25], [0.075, 0.262], [0.035, 0.262], [0.035, 0.33], [0, 0.33]], 12, c("dark"));
  return o;
}
/** A cart: a box in the owner's colour on two dark wheels, with a shaft. About 0.13 high. */
function cart() {
  const o = [];
  box(o, -0.08, -0.05, 0.045, 0.08, 0.05, 0.12, c("plaster"), 1);
  for (const y of [-0.055, 0.055]) move(o, lathe([], [[0.045, -0.008], [0.045, 0.008], [0, 0.008]], 10, c("dark")), 0, y, 0.045, 1, 0, UP);
  box(o, 0.08, -0.008, 0.06, 0.17, 0.008, 0.07, c("trunk"));
  return o;
}
/** A granary: a little barn in the owner's colour under a dark pitched roof. About 0.16 high. */
function granary() {
  const o = [];
  box(o, -0.07, -0.05, 0, 0.07, 0.05, 0.09, c("plaster"), 1);
  gable(o, 0.08, 0.06, 0.09, 0.07, c("roof"));
  return o;
}
/** The wyrm: a long dark red body, a raised head and two wings. About 0.3 high. */
function wyrm() {
  const o = [];
  box(o, -0.14, -0.05, 0, 0.12, 0.05, 0.09, c("roof"));
  box(o, -0.2, -0.03, 0.06, -0.12, 0.03, 0.2, c("roof"));
  box(o, -0.26, -0.035, 0.17, -0.17, 0.035, 0.23, c("roof"));
  for (const s of [-1, 1]) box(o, -0.06, s > 0 ? 0.05 : -0.2, 0.09, 0.06, s > 0 ? 0.2 : -0.05, 0.11, c("dark"));
  box(o, 0.12, -0.02, 0.02, 0.24, 0.02, 0.05, c("roof"));
  return o;
}
/** A tower piece: a course of stone, 0.05 high. */
function stone() {
  const o = [];
  box(o, -0.075, -0.075, 0, 0.075, 0.075, 0.046, c("stone"));
  box(o, -0.065, -0.065, 0.046, 0.065, 0.065, 0.05, c("dark"));
  return o;
}
/** The sprite: a small bright drop on a thin stem. About 0.2 high. */
function sprite() {
  return lathe([], [[0.006, 0], [0.006, 0.12], [0.035, 0.15], [0.03, 0.19], [0, 0.21]], 8, c("light"));
}
/** A thin frame round a cell, lying on the table: where a tile may go. */
function frame(w = 0.04) {
  const o = [], a = 0.46;
  box(o, -a, -a, 0, a, -a + w, 0.012, c("light"));
  box(o, -a, a - w, 0, a, a, 0.012, c("light"));
  box(o, -a, -a + w, 0, -a + w, a - w, 0.012, c("light"));
  box(o, a - w, -a + w, 0, a, a - w, 0.012, c("light"));
  return o;
}

/** Every model the tabletop uses, baked, for a list of kinds: tile0 to tileN, the steward (standing and lying), the frames, the table, its cloth and the cloth's rule. */
export function tileModels(kinds) {
  const out = {};
  kinds.forEach((K, k) => { out[`tile${k}`] = bake(tileModel(K, k)); });
  const man = steward();
  out.steward = bake(man);
  out.keeper = bake(keeper());
  out.mason = bake(mason());
  out.hog = bake(hog());
  out.reeve = bake(reeve());
  out.cart = bake(cart());
  out.granary = bake(granary());
  out.wyrm = bake(wyrm());
  out.sprite = bake(sprite());
  out.stone = bake(stone());
  out.lying = bake(move([], man, 0, -0.14, 0.088, 1, 0, -UP));
  out.frame = bake(frame());
  out.mark = bake(frame(0.025));
  // the table: drawn very large, so kept thin and just under the tiles; boards of walnut, each a little lighter or darker (p63)
  const wood = [];
  for (let i = 0; i < 100; i++) box(wood, -0.5, -0.5 + i / 100, -0.00004, 0.5, -0.5 + (i + 1) / 100 - 0.0002, -0.00001, c("table", [128, 121, 134, 125, 131, 119, 129, 124][(i * 5) % 8])); // planks a cell and a bit wide, the gaps between them dark
  out.table = bake(wood);
  // the cloth the countryside lies on and the rule round it: in the colours each instance is given (the style's baize and rule)
  out.cloth = bake(box([], -0.5, -0.5, -0.0004, 0.5, 0.5, -0.000002, c("table"), 3));
  out.rule = bake(box([], -0.5, -0.012, -0.0001, 0.5, 0.012, 0.0002, c("light"), 3));
  return out;
}
/** The lanes (as lines) and towns (as outlines) of a kind, unturned, from 0 to 1: what the meadows overlay keeps clear of. */
export function shapesOf(K) {
  return {
    lanes: K.feats.filter((F) => F.kind === "lane" || F.kind === "river").map((F) => (F.edges.length === 2 ? curve(MID[F.edges[0]], bend(F.edges), MID[F.edges[1]], 8) : [MID[F.edges[0]], F.gate >= 0 ? mix([0.5, 0.5], MID[K.feats[F.gate].edges[0]], 0.5) : [0.5, 0.5]])),
    towns: K.feats.filter((F) => F.kind === "town" && !F.city).map((F) => townOutline(F.edges)),
  };
}
/** Where a tile's tower footing lies, on a tile of side 1 not turned: the middle, or a corner of the field by a chapel. */
export const towerAt = (K) => (K.feats.some((F) => F.kind === "well") ? [0.78, 0.78] : [0.5, 0.5]);
/** Where a tower stands, from the tile's middle, on a tile of side 1 turned r times. */
export function towerSpot(K, r) {
  let [x, y] = towerAt(K);
  for (let i = 0; i < r; i++) [x, y] = [1 - y, x];
  return [x - 0.5, y - 0.5];
}
/** Where a feature's piece stands, from the tile's middle, on a tile of side 1 turned r times. */
export function spotOf(K, f, r) {
  const F = K.feats[f];
  let p = anchor(K, f);
  if (!p) { // a meadow: the middle of its halves, kept off the middle of the tile
    p = meadowSpot(F, 0.2);
  }
  let [x, y] = p;
  for (let i = 0; i < r; i++) [x, y] = [1 - y, x];
  return [x - 0.5, y - 0.5];
}
