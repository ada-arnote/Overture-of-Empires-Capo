// SPDX-License-Identifier: AGPL-3.0-or-later
// Traditional's board, flat (src/games/garden/grid.js): a round board of line crossings, four gates at the ends of the
// midlines, four central gardens (two warm, two pale) round the centre point, pieces drawn in code, harmonies as lines.
// Each gardener has their own base (round for the first, square for the second) and each piece its own outline, so colour
// is never the only sign: a warm bloom has a dark heart, a pale bloom a light one, and the petals count its reach.
import { FOX, KNOT, MOON, NONE, RAFT, REACH, ROCK, WHEEL, gridOf, harmoniesOf, warm } from "../src/games/garden/grid.js";
import { RGB } from "./table.js";

const NS = "http://www.w3.org/2000/svg", S = 26, EDGE = "#3a2b1e", SOIL = "#8a6a48", WARM = "#b5654f", PALE = "#d9d2bd", GATE = "#a5845a";
const make = (t, at = {}) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(at)) e.setAttribute(k, String(v)); return e; };
const rgb = (c) => `rgb(${c.join(",")})`;
const inkOf = (c) => (c.reduce((s, v, i) => s + [0.21, 0.72, 0.07][i] * (v / 255) ** 2.2, 0) > 0.19 ? "#1a1411" : "#fdf6e4");
/** Where a point is drawn: x to the right, y up the board (the first gardener sits at the bottom). */
export const spot = (c) => { const [x, y] = gridOf().cells[c]; return [x * S, -y * S]; };

/** A piece's outline about a point, in one ink. Blooms: petals by reach round a heart (dark for warm, light for pale).
 *  The Moonflower a crescent, the Foxglove a stem of bells; the tools a boulder, a pinwheel, a thorny knot, a raft. */
export function pieceGlyph(kind, ink) {
  const g = make("g", { fill: "none", stroke: ink, "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round" });
  const path = (d, fill = false) => g.append(make("path", fill ? { d, fill: ink, stroke: "none" } : { d }));
  if (kind < 6) {
    const n = REACH[kind];
    for (let k = 0; k < n; k++) { const a = (2 * Math.PI * k) / n - Math.PI / 2; g.append(make("ellipse", { cx: (6 * Math.cos(a)).toFixed(1), cy: (6 * Math.sin(a)).toFixed(1), rx: 3.4, ry: 3.4 })); }
    g.append(make("circle", { r: 3, fill: warm(kind) ? ink : "none" }));
  } else if (kind === MOON) path("M3-8A8 8 0 1 0 3 8A6 6 0 1 1 3-8Z", true);
  else if (kind === FOX) { path("M0 9V-9"); for (const y of [-6, -1, 4]) path(`M-1 ${y}c-4 0-5 3-5 4h5z`, true); }
  else if (kind === ROCK) path("M-8 4l3-8 7-3 7 4 0 6-7 4z", true);
  else if (kind === WHEEL) { for (let k = 0; k < 4; k++) g.append(make("path", { d: "M0 0L0-9 5-5Z", fill: ink, stroke: "none", transform: `rotate(${90 * k})` })); }
  else if (kind === KNOT) path("M-8 0Q-4-7 0 0T8 0M-6-5l2 2M6 5l-2-2M-2 5l1-2M2-5l-1 2");
  else if (kind === RAFT) { path("M-9 2h18l-4 5h-10z", true); path("M0 2V-8l6 6H0"); }
  return g;
}
/** A piece on its gardener's base. Tools stand on a smaller base: they belong to whoever set them but act on both. */
export function pieceMark(kind, seat, x = 0, y = 0, size = 1) {
  const g = make("g", { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${size})` }), c = RGB[seat] || [200, 190, 170], ink = inkOf(c), r = kind >= ROCK ? 10 : 11.5;
  const base = seat === 1 ? make("rect", { x: -r, y: -r, width: 2 * r, height: 2 * r, rx: 4 }) : make("circle", { r: r + 0.5 });
  base.setAttribute("fill", rgb(c)); base.setAttribute("stroke", EDGE); base.setAttribute("stroke-width", 2);
  g.append(base, pieceGlyph(kind, ink));
  return g;
}

/** The whole board as an SVG. lit: { cells (rings), dots, ring (the chosen piece), aim }; ring: the winning ring's points. */
export function gridSvg(p, lit, tap, ring = []) {
  const g = gridOf(), R = 8.9 * S, svg = make("svg", { viewBox: `${-R - 4} ${-R - 4} ${2 * R + 8} ${2 * R + 8}`, role: "img" });
  svg.setAttribute("aria-label", "The garden. The lists in the move panel choose places.");
  const ground = make("g"), lines = make("g"), plants = make("g"), marks = make("g", { "pointer-events": "none" });
  ground.append(make("circle", { r: R, fill: SOIL, stroke: EDGE, "stroke-width": 3 }));
  // the four central gardens: triangles between the midlines and the diamond's edge, warm where x and y share a sign
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const pts = [[0, 0], [7 * sx, 0], [0, 7 * sy]].map(([x, y]) => `${x * S},${-y * S}`).join(" ");
    ground.append(make("polygon", { points: pts, fill: sx * sy > 0 ? WARM : PALE, opacity: 0.75 }));
  }
  for (const line of g.lines) {
    const [a, b] = [spot(line[0]), spot(line[line.length - 1])], mid = g.cells[line[0]][0] === g.cells[line[line.length - 1]][0] ? g.cells[line[0]][0] === 0 : g.cells[line[0]][1] === 0;
    ground.append(make("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: EDGE, "stroke-width": mid ? 2.2 : 1, opacity: mid ? 0.9 : 0.55 }));
  }
  for (const c of g.gates) { const [x, y] = spot(c); ground.append(make("rect", { x: x - 12, y: y - 12, width: 24, height: 24, rx: 3, fill: GATE, stroke: EDGE, "stroke-width": 2, transform: `rotate(45 ${x} ${y})` })); }
  g.cells.forEach((_, c) => {
    const [x, y] = spot(c), hit = make("circle", { cx: x, cy: y, r: S / 2, fill: "transparent" });
    hit.addEventListener("click", () => tap(c));
    ground.append(hit);
  });
  const gold = new Set(ring.map((c, k) => `${c}.${ring[(k + 1) % ring.length]}`));
  for (const s of [0, 1]) for (const [a, b] of harmoniesOf(p, s)) {
    const [x1, y1] = spot(a), [x2, y2] = spot(b), won = gold.has(`${a}.${b}`) || gold.has(`${b}.${a}`);
    lines.append(make("line", { x1, y1, x2, y2, stroke: EDGE, "stroke-width": won ? 10 : 7, "stroke-linecap": "round" }), make("line", { x1, y1, x2, y2, stroke: won ? "#f2cf63" : rgb(RGB[s]), "stroke-width": won ? 6 : 4, "stroke-linecap": "round", "stroke-dasharray": s ? "8 4" : "none" }));
  }
  p.owner.forEach((s, c) => {
    if (s === NONE) return;
    const [x, y] = spot(c), m = pieceMark(p.kind[c], s, x, y, g.gate[c] ? 0.85 : 1);
    m.addEventListener("click", () => tap(c));
    plants.append(m);
  });
  for (const c of lit.dots || []) { const [x, y] = spot(c); marks.append(make("circle", { cx: x, cy: y, r: 4.5, fill: "#f6efd8", stroke: EDGE, "stroke-width": 1.4 })); }
  for (const c of lit.cells || []) { const [x, y] = spot(c); marks.append(make("circle", { cx: x, cy: y, r: 15, fill: "none", stroke: "#f2cf63", "stroke-width": 3, "stroke-dasharray": "4 3" })); }
  if (lit.ring >= 0) { const [x, y] = spot(lit.ring); marks.append(make("circle", { cx: x, cy: y, r: 15, fill: "none", stroke: "#f6efd8", "stroke-width": 3.5 })); }
  if (lit.aim >= 0) { const [x, y] = spot(lit.aim); marks.append(make("circle", { cx: x, cy: y, r: 14, fill: "rgba(246,239,216,.3)", stroke: "#f2cf63", "stroke-width": 3.5 })); }
  svg.append(ground, lines, plants, marks);
  return { svg, cells: g.cells.map((_, c) => spot(c)) };
}
