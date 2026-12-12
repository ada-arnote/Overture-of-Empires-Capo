// SPDX-License-Identifier: AGPL-3.0-or-later
// The flat square board for the tile game (its first look): every tile painted in code from its features, the tile in
// hand held over its place as a ghost, the places it fits outlined, stewards in their seats' colours. Drag to move,
// the wheel or two fingers to zoom, a tap to choose a place. Nothing here is drawn from a picture file.
import { KINDS } from "../src/games/tile/tiles.js";
import { towerAt } from "../src/map/tilemodels.js";
import { boardsHushed, whenAwake } from "../src/map/hush.js";
import { STYLE_KEY, groundOf, wear } from "../src/map/style.js";

const C = { meadow: "#93ad62", meadow2: "#86a157", lane: "#efe4c6", laneEdge: "#9c8763", town: "#d2b48a", wall: "#6c5235", roof: "#a9543a", roof2: "#8a4330", well: "#4f7690", stone: "#a19e96", grid: "rgba(40, 30, 18, .45)", flag: "#2f5f9e", river: "#5a9ccf", riverEdge: "#3f6f98", leaf: "#4c7d3b", leaf2: "#6f9c4a", fruit: "#b8432f", spot: "rgba(255, 236, 170, .85)" };
const MID = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], CORNER = [[0, 0], [1, 0], [1, 1], [0, 1]];
/** The point of each meadow half, a little in from its edge. */
const HALF = [[0.25, 0.14], [0.75, 0.14], [0.86, 0.25], [0.86, 0.75], [0.75, 0.86], [0.25, 0.86], [0.14, 0.75], [0.14, 0.25]];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** Where a lane between two edges bends: through the middle when they face, else nearer the corner between them. */
const bend = ([a, b]) => ((a - b + 4) % 2 === 0 ? [0.5, 0.5] : mix([0.5, 0.5], CORNER[(a + 1) % 4 === b ? b : a], 0.4));

/** Is a run of town edges one block going round the tile? Returns its first edge and length, or null (two edges facing). */
function run(edges) {
  if (edges.length === 4) return [0, 4];
  for (let s = 0; s < 4; s++) if (edges.every((e) => (e - s + 4) % 4 < edges.length)) return [s, edges.length];
  return null;
}
/** The outline of a town on a tile of side 1: along its edges, and curved back across the tile where it ends. */
function townPath(g, edges) {
  const r = run(edges);
  g.beginPath();
  if (!r) { // two edges facing: a band across the middle
    const [a] = edges, horizontal = a % 2 === 1;
    if (horizontal) { g.moveTo(1, 0); g.lineTo(1, 1); g.quadraticCurveTo(0.5, 0.62, 0, 1); g.lineTo(0, 0); g.quadraticCurveTo(0.5, 0.38, 1, 0); }
    else { g.moveTo(0, 0); g.lineTo(1, 0); g.quadraticCurveTo(0.62, 0.5, 1, 1); g.lineTo(0, 1); g.quadraticCurveTo(0.38, 0.5, 0, 0); }
    g.closePath();
    return;
  }
  const [s, n] = r;
  g.moveTo(...CORNER[s]);
  for (let i = 1; i <= n; i++) g.lineTo(...CORNER[(s + i) % 4]);
  if (n < 4) {
    const towards = n === 1 ? MID[s] : n === 2 ? CORNER[(s + 1) % 4] : MID[(s + 3) % 4], k = n === 3 ? -0.16 : n === 2 ? -0.08 : -0.14;
    g.quadraticCurveTo(0.5 + (towards[0] - 0.5) * k * 2, 0.5 + (towards[1] - 0.5) * k * 2, ...CORNER[s]);
  }
  g.closePath();
}
/** Where a feature's steward stands, on the tile unturned. */
export function anchorOf(k, f) {
  const F = KINDS[k].feats[f];
  if (F.kind === "well") return [0.5, 0.5];
  if (F.kind === "orchard") { const m = KINDS[k].feats.find((M) => M.kind === "meadow"); return m ? meadowSpot(m, 0.1) : [0.5, 0.5]; } // in the tile's meadow, off the middle where a lane or town runs through it
  if (F.kind === "town") {
    const r = run(F.edges);
    if (!r || r[1] >= 3) return [0.5, 0.5];
    return r[1] === 1 ? mix(MID[r[0]], [0.5, 0.5], 0.28) : mix(CORNER[(r[0] + 1) % 4], [0.5, 0.5], 0.42);
  }
  if (F.kind === "lane" || F.kind === "river") {
    if (F.edges.length === 1) return mix(MID[F.edges[0]], [0.5, 0.5], 0.42);
    const [a, b] = F.edges.map((e) => MID[e]), m = bend(F.edges);
    return [0.25 * a[0] + 0.5 * m[0] + 0.25 * b[0], 0.25 * a[1] + 0.5 * m[1] + 0.25 * b[1]];
  }
  return meadowSpot(F, 0.2);
}
/** Where a meadow's piece lies: the middle of its halves, kept off the middle of the tile (nearer than `near` and it takes its first half's point). */
function meadowSpot(F, near) {
  if (!F.halves.length) return [0.5, 0.5]; // a field with no edge: the middle of the tile
  const pts = F.halves.map((h) => HALF[h]), avg = [pts.reduce((n, q) => n + q[0], 0) / pts.length, pts.reduce((n, q) => n + q[1], 0) / pts.length];
  const apart = pts.length === 2 && Math.abs(F.halves[0] - F.halves[1]) > 1 && Math.abs(F.halves[0] - F.halves[1]) < 7;
  return Math.abs(avg[0] - 0.5) + Math.abs(avg[1] - 0.5) < near || apart ? pts[0] : avg;
}
/** Where a lane's tavern stands: in the field nearest the lane, a little off it. */
function tavernSpot(K, k, f) {
  const a = anchorOf(k, f), near = K.feats.filter((M) => M.kind === "meadow" && M.halves.length).map((M) => meadowSpot(M, 0.2)).sort((p, q) => Math.hypot(p[0] - a[0], p[1] - a[1]) - Math.hypot(q[0] - a[0], q[1] - a[1]))[0];
  return near ? mix(a, near, 0.6) : a;
}
/** A lake's boat: a hull across the lake from one joined road's end to the other's. */
function paintBoat(g, x, y, k, r, b, s, toScreen, P) {
  const K = KINDS[k], lanes = K.feats.flatMap((F, f) => (F.kind === "lane" ? [f] : [])), pairs = [];
  for (let i = 0; i < lanes.length; i++) for (let j = i + 1; j < lanes.length; j++) pairs.push([lanes[i], lanes[j]]);
  const [a, c] = pairs[b].map((f) => { const [mx, my] = MID[K.feats[f].edges[0]]; return turned([0.5 + (mx - 0.5) * 0.3, 0.5 + (my - 0.5) * 0.3], r); });
  const [ax, ay] = toScreen(x + a[0], y + a[1]), [cx, cy] = toScreen(x + c[0], y + c[1]);
  g.save(); g.lineCap = "round";
  g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo((toScreen(x + 0.5, y + 0.5)[0] + (ax + cx) / 2) / 2, (toScreen(x + 0.5, y + 0.5)[1] + (ay + cy) / 2) / 2, cx, cy);
  g.strokeStyle = P.wall; g.lineWidth = Math.max(2, s * 0.09); g.stroke();
  g.strokeStyle = P.lane; g.lineWidth = Math.max(1, s * 0.05); g.stroke();
  g.restore();
}
/** A point on a tile turned r times. */
export const turned = ([x, y], r) => { for (let i = 0; i < r; i++) [x, y] = [1 - y, x]; return [x, y]; };

/** The meadows overlay's tints: one for each meadow, in turn, soft enough to read the tile through. */
export const TINTS = [[255, 214, 90], [110, 200, 255], [255, 130, 200], [170, 255, 150], [200, 160, 255], [255, 160, 100]];
/** The parts of a tile of side 1, unturned, that a meadow feature covers: a triangle from each of its edge halves to the middle. */
export function wedges(k, f) {
  return KINDS[k].feats[f].halves.map((h) => { const e = h >> 1, a = CORNER[e], b = CORNER[(e + 1) % 4], t = (h & 1) * 0.5; return [mix(a, b, t), mix(a, b, t + 0.5), [0.5, 0.5]]; });
}
/** The style worn, kept for every game. */
const worn = () => { try { return localStorage.getItem(STYLE_KEY) || "war"; } catch { return "war"; } };
/** styles hook: the flat tiles' colours in a style: our own, with the style's own for this game over them (style.js lands.tile.flat). Looks only. */
export const tileColours = (st = worn()) => { const f = groundOf(st, "tile", "flat", null); return f ? { ...C, ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, `rgb(${v})`])) } : C; };
/** Paint one tile, of side 1, into a context already moved and scaled to it. tint(f): a meadow feature's overlay colour, or none. P: the colours. */
export function paintTile(g, k, r, tint = null, P = tileColours()) {
  const K = KINDS[k], w = 1 / 64;
  g.save();
  g.translate(0.5, 0.5); g.rotate((r * Math.PI) / 2); g.translate(-0.5, -0.5);
  g.fillStyle = P.meadow; g.fillRect(0, 0, 1, 1);
  g.fillStyle = P.meadow2; // a few tufts, the same on every tile of a kind
  for (let i = 0; i < 5; i++) { const a = ((k * 7 + i * 13) % 17) / 17, b = ((k * 5 + i * 11) % 19) / 19; g.fillRect(0.1 + a * 0.8, 0.1 + b * 0.8, 0.05, 0.02); }
  if (K.block) { // a tile of the walled city: town everywhere but its fields, walled where a field meets it
    const mine = new Set(K.feats.flatMap((F) => (F.kind === "meadow" ? F.halves : []))), pt = (h) => mix(CORNER[h >> 1], CORNER[((h >> 1) + 1) % 4], (h & 1) * 0.5);
    g.fillStyle = P.town; g.fillRect(0, 0, 1, 1);
    g.fillStyle = P.meadow;
    for (const h of mine) { g.beginPath(); g.moveTo(...pt(h)); g.lineTo(...pt((h + 1) % 8)); g.lineTo(0.5, 0.5); g.closePath(); g.fill(); }
    g.strokeStyle = P.wall; g.lineWidth = 4 * w; g.lineCap = "round"; g.beginPath();
    for (const h of mine) { if (!mine.has((h + 7) % 8)) { g.moveTo(...pt(h)); g.lineTo(0.5, 0.5); } if (!mine.has((h + 1) % 8)) { g.moveTo(...pt((h + 1) % 8)); g.lineTo(0.5, 0.5); } }
    g.stroke();
    g.fillStyle = P.roof2; for (let i = 0; i < 3; i++) { const a = ((k * 5 + i * 7) % 11) / 11, b = ((k * 3 + i * 5) % 13) / 13, [x, y] = [0.15 + a * 0.6, 0.15 + b * 0.6]; if (!mine.size || !K.feats.some((F) => F.kind === "meadow")) g.fillRect(x, y, 0.1, 0.07); }
  }
  // tile hook: the meadows overlay, under the lanes and towns
  if (tint) K.feats.forEach((F, f) => { const rgb = F.kind === "meadow" && tint(f); if (!rgb) return; g.fillStyle = `rgba(${rgb}, .55)`; for (const [a, b, c] of wedges(k, f)) { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.closePath(); g.fill(); } });
  const ends = K.feats.filter((F) => F.kind === "lane" && F.edges.length === 1 && F.gate < 0).length, well = K.feats.some((F) => F.kind === "well");
  for (const F of K.feats) { // the river, under any lane that crosses it: a blue band with a darker bank, or a pool where it begins or ends
    if (F.kind !== "river") continue;
    g.beginPath();
    if (F.edges.length === 2) { const [a, b] = F.edges.map((e) => MID[e]); g.moveTo(...a); g.quadraticCurveTo(...bend(F.edges), ...b); } else for (const e of F.edges) { g.moveTo(...MID[e]); g.lineTo(0.5, 0.5); } // a fork: each arm to the middle
    g.lineCap = "butt"; g.strokeStyle = P.riverEdge; g.lineWidth = 0.22; g.stroke();
    g.strokeStyle = P.river; g.lineWidth = 0.16; g.stroke();
    if (F.edges.length === 1) { const pool = /pond/i.test(K.name) ? 0.21 : 0.12; g.beginPath(); g.arc(0.5, 0.5, pool, 0, 7); g.fillStyle = P.river; g.fill(); g.strokeStyle = P.riverEdge; g.lineWidth = 3 * w; g.stroke(); }
  }
  for (const F of K.feats) {
    if (F.kind !== "lane" || F.span) continue; // a causeway is drawn over everything below
    g.beginPath();
    if (F.edges.length === 2) { const [a, b] = F.edges.map((e) => MID[e]); g.moveTo(...a); g.quadraticCurveTo(...bend(F.edges), ...b); }
    else { const end = F.gate >= 0 ? mix([0.5, 0.5], MID[K.feats[F.gate].edges[0]], 0.5) : [0.5, 0.5]; g.moveTo(...MID[F.edges[0]]); g.lineTo(...end); }
    g.lineCap = "butt"; g.strokeStyle = P.laneEdge; g.lineWidth = 0.17; g.stroke();
    g.strokeStyle = P.lane; g.lineWidth = 0.12; g.stroke();
  }
  K.feats.forEach((F, f) => { // a tavern: a small house by a round pond, beside its lane
    if (!F.inn) return;
    const [ix, iy] = tavernSpot(K, k, f);
    g.beginPath(); g.arc(ix + 0.04, iy + 0.03, 0.06, 0, 7); g.fillStyle = P.river; g.fill(); g.strokeStyle = P.riverEdge; g.lineWidth = 2 * w; g.stroke();
    g.fillStyle = P.roof; g.fillRect(ix - 0.08, iy - 0.07, 0.08, 0.07); g.strokeStyle = P.wall; g.lineWidth = 1.5 * w; g.strokeRect(ix - 0.08, iy - 0.07, 0.08, 0.07);
  });
  if (K.knoll || K.vine) { // a knoll (a low mound) or vines (rows of grapes), in a corner with no town either side
    const c = [0, 1, 2, 3].find((q) => !K.feats.some((F) => F.kind === "town" && (F.edges.includes(q) || F.edges.includes((q + 1) % 4)))) ?? 1, [cx, cy] = [[0.76, 0.24], [0.76, 0.76], [0.24, 0.76], [0.24, 0.24]][c];
    if (K.knoll) { g.beginPath(); g.ellipse(cx, cy + 0.04, 0.16, 0.1, 0, Math.PI, 0); g.closePath(); g.fillStyle = P.meadow2; g.fill(); g.strokeStyle = P.wall; g.lineWidth = 1.5 * w; g.stroke(); }
    else { g.fillStyle = "#6b3d7a"; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(cx - 0.06 + (i % 3) * 0.06, cy - 0.04 + ((i / 3) | 0) * 0.08, 0.022, 0, 7); g.fill(); } }
  }
  for (const e of K.split || []) { const [mx, my] = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]][e]; g.beginPath(); g.moveTo(mx, my); g.lineTo(mx + (0.5 - mx) * 0.4, my + (0.5 - my) * 0.4); g.strokeStyle = "#3f5f2a"; g.lineWidth = 4 * w; g.stroke(); } // a hedge: the two fields either side stay apart
  if (K.lake) { g.beginPath(); g.arc(0.5, 0.5, 0.16, 0, 7); g.fillStyle = P.river; g.fill(); g.strokeStyle = P.riverEdge; g.lineWidth = 3 * w; g.stroke(); } // a lake the roads end at
  if (K.tent) { g.beginPath(); g.moveTo(0.36, 0.62); g.lineTo(0.5, 0.36); g.lineTo(0.64, 0.62); g.closePath(); g.fillStyle = "#c8452f"; g.fill(); g.strokeStyle = P.wall; g.lineWidth = 2 * w; g.stroke(); g.beginPath(); g.moveTo(0.5, 0.36); g.lineTo(0.5, 0.62); g.stroke(); } // a pavilion the roads end at
  if (K.tumble) { g.beginPath(); g.arc(0.5, 0.5, 0.14, 0, 7); g.fillStyle = P.meadow2; g.fill(); g.setLineDash([0.03, 0.03]); g.strokeStyle = P.wall; g.lineWidth = 2 * w; g.stroke(); g.setLineDash([]); } // a tumblers' green
  if (ends >= 2 && !well && !K.fair && !K.lake && !K.tent && !K.tumble) { g.fillStyle = P.roof; g.fillRect(0.4, 0.4, 0.2, 0.2); g.strokeStyle = P.wall; g.lineWidth = 2 * w; g.strokeRect(0.4, 0.4, 0.2, 0.2); }
  for (const F of K.feats) {
    if (F.kind !== "town" || F.city) continue; // the walled city is drawn above
    townPath(g, F.edges);
    g.fillStyle = P.town; g.fill();
    g.strokeStyle = P.wall; g.lineWidth = 3 * w; g.stroke();
    const [ax, ay] = anchorOf(k, K.feats.indexOf(F));
    g.fillStyle = P.roof2; g.fillRect(ax - 0.17, ay - 0.04, 0.09, 0.07); g.fillRect(ax + 0.08, ay - 0.06, 0.08, 0.06);
    if (F.hall) { g.fillStyle = P.stone; g.fillRect(ax - 0.07, ay - 0.1, 0.14, 0.2); g.strokeStyle = P.wall; g.lineWidth = 2 * w; g.strokeRect(ax - 0.07, ay - 0.1, 0.14, 0.2); g.beginPath(); g.moveTo(ax - 0.09, ay - 0.1); g.lineTo(ax, ay - 0.2); g.lineTo(ax + 0.09, ay - 0.1); g.closePath(); g.fillStyle = P.roof; g.fill(); g.stroke(); } // the great hall: a tall stone hall with a steep roof
    if (F.ware !== undefined) { // goods: a jar of wine, a sheaf of wheat, a bale of wool
      const [gx, gy] = [ax - 0.06, ay + 0.1];
      g.fillStyle = WARE[F.ware]; g.strokeStyle = P.wall; g.lineWidth = 1.5 * w; g.beginPath();
      if (F.ware === 0) { g.arc(gx, gy + 0.01, 0.045, 0, 7); g.rect(gx - 0.02, gy - 0.065, 0.04, 0.035); }
      else if (F.ware === 1) { g.moveTo(gx - 0.045, gy - 0.06); g.lineTo(gx + 0.045, gy - 0.06); g.lineTo(gx + 0.015, gy); g.lineTo(gx + 0.045, gy + 0.06); g.lineTo(gx - 0.045, gy + 0.06); g.lineTo(gx - 0.015, gy); g.closePath(); }
      else g.rect(gx - 0.05, gy - 0.04, 0.1, 0.08);
      g.fill(); g.stroke();
    }
    for (let b = 0; b < +F.market; b++) { const bx = ax - b * 0.13; g.fillStyle = P.flag; g.beginPath(); g.moveTo(bx + 0.02, ay + 0.02); g.lineTo(bx + 0.02, ay + 0.17); g.lineTo(bx + 0.13, ay + 0.06); g.closePath(); g.fill(); g.strokeStyle = P.wall; g.lineWidth = 2 * w; g.beginPath(); g.moveTo(bx + 0.02, ay + 0.02); g.lineTo(bx + 0.02, ay + 0.22); g.stroke(); } // a banner, or two side by side
  }
  for (const F of K.feats) if (F.span) { // a causeway: a road between stone parapets, straight across
    const [a, b] = F.edges.map((e) => MID[e]);
    g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineCap = "butt";
    g.strokeStyle = P.wall; g.lineWidth = 0.2; g.stroke(); g.strokeStyle = P.stone; g.lineWidth = 0.17; g.stroke(); g.strokeStyle = P.lane; g.lineWidth = 0.11; g.stroke();
  }
  if (K.siege) { // a town under siege: two crossed spears by its wall, dark against the roofs
    g.strokeStyle = P.wall; g.lineWidth = 3 * w; g.lineCap = "round"; g.beginPath(); g.moveTo(0.24, 0.06); g.lineTo(0.38, 0.2); g.moveTo(0.38, 0.06); g.lineTo(0.24, 0.2); g.stroke();
    g.fillStyle = P.stone; for (const [sx, sy] of [[0.24, 0.06], [0.38, 0.06]]) { g.beginPath(); g.arc(sx, sy, 0.018, 0, 7); g.fill(); }
  }
  if (K.fair) { // a fair: a striped stall in the middle of the tile
    g.fillStyle = P.lane; g.fillRect(0.4, 0.48, 0.2, 0.12); g.strokeStyle = P.wall; g.lineWidth = 1.5 * w; g.strokeRect(0.4, 0.48, 0.2, 0.12);
    g.beginPath(); g.moveTo(0.36, 0.49); g.lineTo(0.5, 0.36); g.lineTo(0.64, 0.49); g.closePath(); g.fillStyle = P.roof; g.fill(); g.stroke();
    g.fillStyle = P.flag; g.beginPath(); g.moveTo(0.5, 0.36); g.lineTo(0.47, 0.49); g.lineTo(0.53, 0.49); g.closePath(); g.fill();
  }
  if (K.fount) { g.fillStyle = P.stone; g.fillRect(0.22, 0.22, 0.56, 0.56); g.strokeStyle = P.wall; g.lineWidth = 2 * w; g.strokeRect(0.22, 0.22, 0.56, 0.56); g.beginPath(); g.arc(0.5, 0.5, 0.2, 0, 7); g.fillStyle = P.river; g.fill(); g.strokeStyle = P.riverEdge; g.stroke(); } // the fountain square: paving round a basin, the chapel in it
  if (well) { g.beginPath(); g.arc(0.5, 0.5, 0.12, 0, 7); g.fillStyle = P.stone; g.fill(); g.strokeStyle = P.wall; g.lineWidth = 2 * w; g.stroke(); g.beginPath(); g.arc(0.5, 0.5, 0.065, 0, 7); g.fillStyle = P.well; g.fill(); }
  if (K.hermit) { // a hermitage: a pointed stone hood over its well
    g.beginPath(); g.moveTo(0.39, 0.42); g.lineTo(0.5, 0.27); g.lineTo(0.61, 0.42); g.closePath(); g.fillStyle = P.stone; g.fill(); g.strokeStyle = P.wall; g.lineWidth = 2 * w; g.stroke();
  }
  if (K.hill) { g.beginPath(); g.moveTo(0.62, 0.3); g.lineTo(0.76, 0.08); g.lineTo(0.92, 0.3); g.closePath(); g.fillStyle = P.wall; g.fill(); g.fillStyle = P.stone; g.beginPath(); g.arc(0.76, 0.05, 0.035, 0, 7); g.fill(); } // a smoking hill by the pond
  if (K.ring) { g.beginPath(); g.arc(0.8, 0.8, 0.075, 0, 7); g.strokeStyle = P.stone; g.lineWidth = 2.5 * w; g.stroke(); g.beginPath(); g.arc(0.8, 0.8, 0.045, 0, 7); g.fillStyle = "rgba(160, 130, 225, .8)"; g.fill(); } // a stone ring, glowing
  if (K.tower) { const [fx, fy] = towerAt(K); g.fillStyle = P.stone; g.strokeStyle = P.wall; g.lineWidth = 1.5 * w; g.fillRect(fx - 0.08, fy - 0.08, 0.16, 0.16); g.strokeRect(fx - 0.08, fy - 0.08, 0.16, 0.16); } // a tower footing: a square of stone
  if (K.wyrm) { g.beginPath(); g.moveTo(0.1, 0.84); g.bezierCurveTo(0.15, 0.72, 0.21, 0.94, 0.27, 0.8); g.lineTo(0.31, 0.77); g.strokeStyle = P.fruit; g.lineWidth = 2.5 * w; g.stroke(); } // a wyrm's mark: a red coil
  if (K.lady !== undefined) { const [lx, ly] = anchorOf(k, K.lady), cx = lx - 0.1, cy = ly + 0.08; g.beginPath(); g.moveTo(cx - 0.05, cy + 0.03); g.lineTo(cx - 0.05, cy - 0.03); g.lineTo(cx - 0.025, cy); g.lineTo(cx, cy - 0.045); g.lineTo(cx + 0.025, cy); g.lineTo(cx + 0.05, cy - 0.03); g.lineTo(cx + 0.05, cy + 0.03); g.closePath(); g.fillStyle = "#e2b43c"; g.fill(); g.strokeStyle = P.wall; g.lineWidth = w; g.stroke(); } // the lady's crown, in her town
  const herd = K.feats.find((F) => F.herd);
  if (herd) { const [hx, hy] = meadowSpot(herd, 0.2); g.fillStyle = P.fruit; for (const [dx, dy] of [[0, 0], [0.07, 0.04], [-0.06, 0.05], [0.02, 0.09]]) { g.beginPath(); g.ellipse(hx + dx, hy + dy, 0.03, 0.02, 0, 0, 7); g.fill(); } } // a herd of pigs in its field
  const orchard = K.feats.findIndex((F) => F.kind === "orchard");
  if (orchard >= 0) { // three round trees with fruit, in the tile's meadow
    const [ox, oy] = anchorOf(k, orchard);
    for (const [dx, dy, sz] of [[0, -0.075, 1.05], [-0.085, 0.05, 1], [0.085, 0.05, 0.95]]) {
      const x = ox + dx, y = oy + dy, rr = 0.075 * sz;
      g.fillStyle = P.wall; g.fillRect(x - 0.012, y, 0.024, 0.07);
      g.beginPath(); g.arc(x, y - 0.005, rr, 0, 7); g.fillStyle = P.leaf; g.fill(); g.strokeStyle = P.wall; g.lineWidth = 1.5 * w; g.stroke();
      g.beginPath(); g.arc(x - rr * 0.3, y - rr * 0.35, rr * 0.45, 0, 7); g.fillStyle = P.leaf2; g.fill();
      g.fillStyle = P.fruit;
      for (const [fx, fy] of [[0.35, 0.2], [-0.4, 0.3], [0.05, -0.45]]) { g.beginPath(); g.arc(x + fx * rr, y + fy * rr, 0.014, 0, 7); g.fill(); }
    }
  }
  g.restore();
  g.strokeStyle = P.grid; g.lineWidth = w; g.strokeRect(0, 0, 1, 1);
}
/** A steward in a seat's colour: standing on a lane, town or well, lying down in a meadow. */
/** The traders' goods, in the order the rules number them: wine, wheat, wool. */
const WARE = ["#7a2b55", "#d9b445", "#f1ece0"];
/** A granary on a tile corner: a little barn with a pitched roof, in its owner's colour. */
function paintGranary(g, x, y, size, rgb) {
  g.save(); g.translate(x, y);
  g.fillStyle = `rgb(${rgb})`; g.strokeStyle = "#1b140e"; g.lineWidth = Math.max(1, size / 40);
  g.beginPath(); g.rect(-size * 0.09, -size * 0.04, size * 0.18, size * 0.12); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-size * 0.12, -size * 0.04); g.lineTo(0, -size * 0.14); g.lineTo(size * 0.12, -size * 0.04); g.closePath(); g.fillStyle = "#7a3b22"; g.fill(); g.stroke();
  g.restore();
}
/** Knolls and flocks: a herder (a crook beside a small figure) and the sheep in its flock, as a number. */
function paintHerder(g, x, y, s, rgb, n) {
  g.save(); g.translate(x + s * 0.13, y);
  g.fillStyle = `rgb(${rgb})`; g.strokeStyle = "#1b140e"; g.lineWidth = Math.max(1, s / 40);
  g.beginPath(); g.moveTo(-s * 0.05, s * 0.08); g.lineTo(0, -s * 0.05); g.lineTo(s * 0.05, s * 0.08); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.arc(0, -s * 0.08, s * 0.035, 0, 7); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(s * 0.07, s * 0.08); g.lineTo(s * 0.07, -s * 0.1); g.arc(s * 0.09, -s * 0.1, s * 0.02, Math.PI, 0); g.stroke();
  if (n) { g.fillStyle = "#f4efe2"; g.beginPath(); g.arc(-s * 0.09, s * 0.06, s * 0.05, 0, 7); g.fill(); g.stroke(); g.fillStyle = "#1b140e"; g.font = `bold ${Math.round(s * 0.07)}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), -s * 0.09, s * 0.062); }
  g.restore();
}
function paintSteward(g, [x, y], rgb, lying, size, keeper = false, elder = false, aide = 0, role = 0) {
  g.save();
  g.translate(x, y);
  if (elder) size *= 1.4; // the elder: a steward half again as big
  g.fillStyle = `rgb(${rgb})`; g.strokeStyle = "#1b140e"; g.lineWidth = Math.max(1, size / 40);
  if (role === 2) { // the cart: a box on two wheels
    g.beginPath(); g.rect(-size * 0.11, -size * 0.07, size * 0.22, size * 0.09); g.fill(); g.stroke();
    for (const dx of [-0.065, 0.065]) { g.beginPath(); g.arc(size * dx, size * 0.04, size * 0.035, 0, 7); g.fillStyle = "#3a2a1c"; g.fill(); g.stroke(); }
    g.restore();
    return;
  }
  if (role === 1) { // the reeve: a tall figure with a broad hat
    g.beginPath(); g.moveTo(-size * 0.07, size * 0.1); g.lineTo(-size * 0.04, -size * 0.06); g.lineTo(size * 0.04, -size * 0.06); g.lineTo(size * 0.07, size * 0.1); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.arc(0, -size * 0.1, size * 0.04, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.rect(-size * 0.075, -size * 0.15, size * 0.15, size * 0.025); g.rect(-size * 0.035, -size * 0.2, size * 0.07, size * 0.05); g.fill(); g.stroke();
    g.restore();
    return;
  }
  if (role === 3) g.globalAlpha *= 0.5; // the shade: a see-through steward
  if (role === 4) { g.beginPath(); g.moveTo(-size * 0.05, -size * 0.2); g.lineTo(size * 0.05, -size * 0.2); g.lineTo(0, -size * 0.3); g.closePath(); g.fillStyle = "#e8c547"; g.fill(); g.stroke(); g.fillStyle = `rgb(${rgb})`; } // the showman: a tall gold hat
  if (aide) { // the mason (a squared block of stone with a peak) or the hog (a round body, a snout, short legs), beside the steward it came with
    g.translate(size * 0.15, size * 0.1);
    g.beginPath();
    if (aide === 1) { g.rect(-size * 0.07, -size * 0.04, size * 0.14, size * 0.12); g.moveTo(-size * 0.09, -size * 0.04); g.lineTo(0, -size * 0.12); g.lineTo(size * 0.09, -size * 0.04); g.closePath(); }
    else { g.ellipse(0, 0, size * 0.1, size * 0.065, 0, 0, 7); g.moveTo(size * 0.135, 0); g.arc(size * 0.11, 0, size * 0.025, 0, 7); for (const dx of [-0.06, 0.05]) g.rect(size * dx, size * 0.05, size * 0.025, size * 0.04); }
    g.fill(); g.stroke();
    g.restore();
    return;
  }
  if (keeper) { // the keeper: a robed figure in a pale ring, so it is never taken for a steward
    g.beginPath(); g.arc(0, size * 0.02, size * 0.2, 0, 7); g.strokeStyle = "#fff4d6"; g.lineWidth = Math.max(1.5, size / 28); g.stroke();
    g.strokeStyle = "#1b140e"; g.lineWidth = Math.max(1, size / 40);
    g.beginPath(); g.moveTo(0, -size * 0.12); g.lineTo(size * 0.12, size * 0.14); g.lineTo(-size * 0.12, size * 0.14); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.arc(0, -size * 0.17, size * 0.05, 0, 7); g.fill(); g.stroke();
    g.restore();
    return;
  }
  g.beginPath();
  if (lying) g.ellipse(0, 0, size * 0.15, size * 0.08, 0, 0, 7); else { g.arc(0, -size * 0.04, size * 0.07, 0, 7); g.moveTo(size * 0.1, size * 0.1); g.arc(0, size * 0.1, size * 0.1, 0, Math.PI, true); g.closePath(); }
  g.fill(); g.stroke();
  g.restore();
}

/** The wyrm: a coiled red body with a head and a wing, in the middle of its tile. */
function paintWyrm(g, x, y, size) {
  g.save(); g.translate(x, y); g.scale(size, size);
  g.lineWidth = 0.025; g.strokeStyle = "#1b140e"; g.fillStyle = "#b0302a";
  g.beginPath(); g.moveTo(-0.02, -0.02); g.lineTo(0.16, -0.2); g.lineTo(0.12, -0.02); g.closePath(); g.fillStyle = "#7d1f1b"; g.fill(); g.stroke(); // the wing
  g.beginPath(); g.ellipse(0, 0.04, 0.17, 0.09, -0.2, 0, 7); g.fillStyle = "#b0302a"; g.fill(); g.stroke(); // the body
  g.beginPath(); g.arc(-0.17, -0.06, 0.06, 0, 7); g.fill(); g.stroke(); // the head
  g.beginPath(); g.arc(-0.185, -0.075, 0.012, 0, 7); g.fillStyle = "#ffd46a"; g.fill(); // an eye
  g.restore();
}
/** A tower: its pieces stacked as courses of stone (six at most drawn), its height written under it past one. */
function paintTower(g, x, y, size, h) {
  g.save(); g.translate(x, y); g.scale(size, size);
  g.lineWidth = 0.01; g.strokeStyle = "#3a3128";
  for (let i = 0; i < Math.min(h, 6); i++) { g.fillStyle = i % 2 ? "#a99c86" : "#c4b79f"; g.fillRect(-0.075, 0.05 - (i + 1) * 0.035, 0.15, 0.035); g.strokeRect(-0.075, 0.05 - (i + 1) * 0.035, 0.15, 0.035); }
  if (h > 1) { g.font = "bold 0.1px sans-serif"; g.textAlign = "center"; g.lineWidth = 0.025; g.strokeStyle = "#fff8e8"; g.strokeText(String(h), 0, 0.15); g.fillStyle = "#1b140e"; g.fillText(String(h), 0, 0.15); }
  g.restore();
}
/** The sprite: a small bright star, beside the steward it stands by. */
function paintSprite(g, x, y, size) {
  g.save(); g.translate(x, y); g.scale(size, size);
  g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, d = i % 2 ? 0.025 : 0.06; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.closePath();
  g.fillStyle = "#fff1a8"; g.fill(); g.strokeStyle = "#a07a1a"; g.lineWidth = 0.012; g.stroke();
  g.restore();
}

/** One tile on a small canvas, for the move panel. */
export function tilePicture(canvas, k, r) {
  const g = canvas.getContext("2d"), n = canvas.width;
  g.setTransform(n, 0, 0, n, 0, 0);
  g.clearRect(0, 0, 1, 1);
  paintTile(g, k, r);
}

/** A plate with a meadow's worth and who leads it, drawn at a point on the screen. */
export function plate(g, x, y, m, names, rgbs, size) {
  const text = `${m.worth}${m.leaders.length ? ` ${m.leaders.map((s) => names[s]).join(", ")}` : ""}`, h = Math.max(14, Math.min(22, size * 0.22));
  g.save();
  g.font = `700 ${Math.round(h * 0.68)}px system-ui, sans-serif`;
  const w = g.measureText(text).width + h * 0.9 + (m.leaders.length ? h * 0.5 : 0);
  g.fillStyle = "rgba(250, 244, 228, .94)"; g.strokeStyle = `rgb(${TINTS[m.n % TINTS.length]})`; g.lineWidth = 2.5;
  g.beginPath(); if (g.roundRect) g.roundRect(x - w / 2, y - h / 2, w, h, h / 2); else g.rect(x - w / 2, y - h / 2, w, h); g.fill(); g.stroke();
  let tx = x - w / 2 + h * 0.45;
  if (m.leaders.length) { g.fillStyle = `rgb(${rgbs[m.leaders[0]]})`; g.beginPath(); g.arc(tx + h * 0.2, y, h * 0.22, 0, 7); g.fill(); tx += h * 0.5; }
  g.fillStyle = "#1b140e"; g.textBaseline = "middle"; g.fillText(text, tx, y + 1);
  g.restore();
}
/** A cell as one number, for the coach to point at: decoded by the boards' at(). */
export const cellCode = (x, y) => (x + 2048) * 4096 + (y + 2048);
export const cellOf = (n) => [Math.floor(n / 4096) - 2048, (n % 4096) - 2048];

/**
 * o: state() -> { laid, men: [[tile, feature, seat]], last }, tap(x, y), meadows() -> { list, by } or null (the overlay).
 * The page lights the places a tile fits, and the ghost (x, y, k, r, put, seat), with light(); the shell asks for layout,
 * show, zoom, pan and clear; the coach asks at(cell code) where a cell is on the screen.
 */
export function squareBoard(T, stage, o) {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  Object.assign(c.style, { position: "absolute", inset: "0", width: "100%", height: "100%", touchAction: "none", cursor: "pointer" });
  stage.append(c);
  let room = { left: 0, right: 0, top: 0, bottom: 0 }, W = 1, H = 1, dpr = 1, view = { x: 0.5, y: 0.5, s: 60 }, manual = false, places = [], ghost = null, drop = null, still = false, raf = 0, shown = 0;
  const mid = () => [(room.left + W - room.right) / 2, (room.top + H - room.bottom) / 2];
  const toScreen = (x, y) => { const [mx, my] = mid(); return [mx + (x - view.x) * view.s, my + (y - view.y) * view.s]; };
  const toWorld = (sx, sy) => { const [mx, my] = mid(); return [view.x + (sx - mx) / view.s, view.y + (sy - my) / view.s]; };
  function fit() {
    const { laid } = o.state(), xs = laid.map((t) => t[0]), ys = laid.map((t) => t[1]);
    const x0 = Math.min(...xs) - 1.45, x1 = Math.max(...xs) + 2.45, y0 = Math.min(...ys) - 1.45, y1 = Math.max(...ys) + 2.45; // the cloth and its hem (p63)
    const fw = Math.max(80, W - room.left - room.right - 56), fh = Math.max(80, H - room.top - room.bottom - 56);
    view = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, s: Math.max(16, Math.min(110, fw / (x1 - x0), fh / (y1 - y0))) };
  }
  function size() {
    W = stage.clientWidth || innerWidth; H = stage.clientHeight || innerHeight; dpr = Math.min(3, devicePixelRatio || 1);
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
  }
  function draw(now = performance.now()) {
    raf = 0;
    if (boardsHushed()) { whenAwake(() => redraw()); return; } // stage hook: hidden in the menus, no frames (risk R3)
    const { laid, men, last } = o.state(), s = view.s;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const M = o.meadows?.() || null, P = tileColours(); // tile hook: the meadows overlay; styles hook: the tiles' colours in the style worn
    cloth(laid, s);
    const tileAt = (x, y, k, r, alpha = 1, grow = 1, tint = null) => {
      const [sx, sy] = toScreen(x + 0.5, y + 0.5), n = s * grow;
      if (sx < -n || sy < -n || sx > W + n || sy > H + n) return;
      g.save(); g.globalAlpha = alpha; g.setTransform(dpr * n, 0, 0, dpr * n, dpr * (sx - n / 2), dpr * (sy - n / 2)); paintTile(g, k, r, tint, P); g.restore();
    };
    let t = 1;
    if (drop) { t = Math.min(1, (now - drop) / 240); if (t < 1) raf = requestAnimationFrame(draw); else drop = null; }
    laid.forEach(([x, y, k, r], i) => tileAt(x, y, k, r, i === laid.length - 1 && t < 1 ? 0.4 + 0.6 * t : 1, i === laid.length - 1 && t < 1 ? 1.25 - 0.25 * t : 1, M && ((f) => TINTS[M.by.get(i * 16 + f) % TINTS.length])));
    for (const [x, y, k, r, b] of laid) if (b >= 0 && KINDS[k].lake) paintBoat(g, x, y, k, r, b, s, toScreen, P); // lake boats, on their lakes
    if (last) { const [sx, sy] = toScreen(last[0], last[1]); g.strokeStyle = "rgba(255, 244, 214, .9)"; g.lineWidth = 2; g.strokeRect(sx + 1, sy + 1, s - 2, s - 2); }
    for (const [t2, f, seat, kp, eld, aide, role] of men) { const [x, y, k, r] = laid[t2], a = turned(anchorOf(k, f), r); paintSteward(g, toScreen(x + a[0], y + a[1]), T.RGB[seat], KINDS[k].feats[f].kind === "meadow", s, !!kp, !!eld, aide || 0, role || 0); }
    const P0 = o.state();
    for (const [u, st] of Object.entries(P0.stacks || {})) { if (!laid[u]) continue; const [sx, sy] = toScreen(laid[u][0] + 0.5, laid[u][1] + 0.5); st.forEach((seat, i) => paintSteward(g, [sx + (i === 2 ? 0 : i ? 0.09 : -0.09) * s, sy + (i === 2 ? -0.12 : 0.05) * s], T.RGB[seat], false, s * 0.8)); } // tumblers, stacked on their greens
    if (P0.tent && laid[P0.tent.t]) { const [sx, sy] = toScreen(laid[P0.tent.t][0] + 0.5, laid[P0.tent.t][1] + 0.3); g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx, sy - 0.16 * s); g.lineTo(sx + 0.1 * s, sy - 0.12 * s); g.lineTo(sx, sy - 0.08 * s); g.strokeStyle = "#1b140e"; g.lineWidth = 1.5; g.fillStyle = "#e8c547"; g.fill(); g.stroke(); } // the pennant over the standing pavilion
    (P0.herd || []).forEach((h, seat) => { if (!h || !laid[h[0]]) return; const [x, y, k, r] = laid[h[0]], a = turned(anchorOf(k, h[1]), r), [sx, sy] = toScreen(x + a[0], y + a[1]); paintHerder(g, sx, sy, s, T.RGB[seat], h[2].reduce((u, v) => u + v, 0)); }); // herders, by their fields
    for (const [t2, , seat, c] of P0.barns || []) { const [x, y] = laid[t2], [sx, sy] = toScreen(x + (c === 1 || c === 2 ? 1 : 0), y + (c >= 2 ? 1 : 0)); paintGranary(g, sx, sy, s, T.RGB[seat]); } // granaries, on their corners
    if (P0.tall) for (const [o2, h] of Object.entries(P0.tall)) { // towers, and the steward on top of any that is finished
      if (!laid[o2]) continue;
      const [x, y, k, r] = laid[o2], a = turned(towerAt(KINDS[k]), r), [sx, sy] = toScreen(x + a[0], y + a[1]), top = P0.tops.find(([t2]) => t2 === +o2);
      paintTower(g, sx, sy, s, h);
      if (top) paintSteward(g, [sx, sy + s * (0.05 - Math.min(h, 6) * 0.035 - 0.06)], T.RGB[top[1]], false, s, false, !!top[2], 0);
    }
    if (P0.sprite && P0.sprite[1] >= 0) { const [t2, f] = P0.sprite, [x, y, k, r] = laid[t2], a = turned(anchorOf(k, f), r), [sx, sy] = toScreen(x + a[0], y + a[1]); paintSprite(g, sx - s * 0.13, sy - s * 0.16, s); }
    if (P0.wyrm !== null && P0.wyrm !== undefined && laid[P0.wyrm]) { const [x, y] = laid[P0.wyrm], [sx, sy] = toScreen(x + 0.5, y + 0.5); paintWyrm(g, sx, sy, s); }
    g.setLineDash([Math.max(3, s / 10), Math.max(3, s / 12)]);
    for (const [x, y] of places) { const [sx, sy] = toScreen(x, y); g.fillStyle = "rgba(255, 236, 170, .12)"; g.fillRect(sx + 3, sy + 3, s - 6, s - 6); g.strokeStyle = C.spot; g.lineWidth = 2; g.strokeRect(sx + 3, sy + 3, s - 6, s - 6); }
    g.setLineDash([]);
    if (ghost) {
      tileAt(ghost.x, ghost.y, ghost.k, ghost.r, 0.88);
      const [sx, sy] = toScreen(ghost.x, ghost.y);
      g.strokeStyle = "#fff4d6"; g.lineWidth = 3; g.strokeRect(sx, sy, s, s);
      if (ghost.put >= 0) { const a = turned(anchorOf(ghost.k, ghost.put), ghost.r); paintSteward(g, toScreen(ghost.x + a[0], ghost.y + a[1]), T.RGB[ghost.seat], KINDS[ghost.k].feats[ghost.put].kind === "meadow", s, !!ghost.keeper, !!ghost.elder, ghost.mason ? 1 : ghost.hog ? 2 : 0); }
    }
    if (M && s >= 26) for (const m of M.list) { // each meadow's plate, on its first tile, where something is worth reading
      if (!m.worth && !m.leaders.length) continue;
      const t2 = m.cells[0], [x, y, k, r] = laid[t2], f = KINDS[k].feats.findIndex((F, ff) => F.kind === "meadow" && M.by.get(t2 * 16 + ff) === m.n), a = turned(anchorOf(k, f), r);
      plate(g, ...toScreen(x + a[0], y + a[1]), m, T.NAMES, T.RGB, s);
    }
  }
  /** The cloth the countryside lies on (p63): the style's baize, a hem past the ring of places, a rule round it and a soft shadow. */
  function cloth(laid, s) {
    const xs = laid.map((t) => t[0]), ys = laid.map((t) => t[1]), hem = 0.45, st = wear(worn(), "day", null, "tile").table; // styles hook: the style's cloth, or its own for this game
    const [ax, ay] = toScreen(Math.min(...xs) - 1 - hem, Math.min(...ys) - 1 - hem), [bx, by] = toScreen(Math.max(...xs) + 2 + hem, Math.max(...ys) + 2 + hem);
    const box = (x0, y0, x1, y1, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x0, y0, x1 - x0, y1 - y0, r); else g.rect(x0, y0, x1 - x0, y1 - y0); };
    g.save();
    g.shadowColor = "rgba(0, 0, 0, .45)"; g.shadowBlur = 24; g.shadowOffsetY = 6;
    g.fillStyle = `rgb(${st.baize})`; box(ax, ay, bx, by, s * 0.18); g.fill();
    g.shadowColor = "transparent";
    const r = s * 0.22; g.strokeStyle = `rgba(${st.rule}, .7)`; g.lineWidth = Math.max(1, s * 0.025); box(ax + r, ay + r, bx - r, by - r, s * 0.08); g.stroke();
    g.restore();
  }
  const redraw = () => { if (!raf) raf = requestAnimationFrame(draw); };
  // drag to move, wheel or two fingers to zoom, a tap to choose
  const down = new Map();
  let drag = null, pinch = 0;
  const zoomAt = (f, sx, sy) => { const [wx, wy] = toWorld(sx, sy); view.s = Math.max(12, Math.min(220, view.s * f)); const [nx, ny] = toWorld(sx, sy); view.x += wx - nx; view.y += wy - ny; manual = true; redraw(); };
  c.onpointerdown = (e) => {
    c.setPointerCapture?.(e.pointerId);
    down.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (down.size === 1) drag = { x: e.offsetX, y: e.offsetY, moved: false };
    else { const [a, b] = [...down.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); if (drag) drag.moved = true; }
  };
  c.onpointermove = (e) => {
    if (!down.has(e.pointerId)) return;
    const was = down.get(e.pointerId);
    down.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (down.size >= 2) { const [a, b] = [...down.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch > 0) zoomAt(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; return; }
    if (!drag) return;
    if (!drag.moved && Math.abs(e.offsetX - drag.x) + Math.abs(e.offsetY - drag.y) < 8) return;
    drag.moved = true; manual = true;
    view.x -= (e.offsetX - was[0]) / view.s; view.y -= (e.offsetY - was[1]) / view.s;
    redraw();
  };
  c.onpointerup = c.onpointercancel = (e) => {
    down.delete(e.pointerId);
    if (down.size < 2) pinch = 0;
    if (e.type === "pointerup" && drag && !drag.moved && !down.size) { const [x, y] = toWorld(e.offsetX, e.offsetY); o.tap(Math.floor(x), Math.floor(y)); }
    if (!down.size) drag = null;
  };
  c.onwheel = (e) => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.offsetX, e.offsetY); };
  const resized = () => { size(); if (!manual) fit(); draw(); };
  addEventListener("resize", resized);
  size(); fit();
  return {
    looks: [["flat", "Flat"]], look: "flat", setLook() {},
    layout(free) { room = free; size(); if (!manual) fit(); draw(); },
    /** A new position: the last tile drops into place, unless motion is reduced or the moment is hurried. */
    show(order, quick) {
      const n = o.state().laid.length, fresh = n > shown && shown > 0;
      shown = n;
      if (!manual) fit();
      drop = fresh && !quick && !still ? performance.now() : null;
      draw();
      return drop ? 260 : 0;
    },
    light(cells, { ghost: gh = null } = {}) { places = cells; ghost = gh; redraw(); },
    /** Where a cell's middle is on the stage, for the coach. */
    at(n) { const [x, y] = cellOf(n), [sx, sy] = toScreen(x + 0.5, y + 0.5); return { x: sx, y: sy }; },
    redraw,
    clear() { places = []; ghost = null; redraw(); },
    zoom(f) { if (!f) { manual = false; fit(); draw(); return; } const [mx, my] = mid(); zoomAt(f, mx, my); },
    pan(dx, dy) { view.x += (dx * W) / view.s; view.y += (dy * H) / view.s; manual = true; redraw(); },
    patterns() {},
    motion(mode) { still = mode === "reduced" || (mode === "system" && matchMedia("(prefers-reduced-motion: reduce)").matches); },
    get moving() { return null; },
    destroy() { cancelAnimationFrame(raf); removeEventListener("resize", resized); c.remove(); },
  };
}
