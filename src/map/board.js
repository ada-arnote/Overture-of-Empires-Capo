// SPDX-License-Identifier: AGPL-3.0-or-later
// A hex board on a page: the painted surface, standing pieces and emblems, picking, looks and animation.
// It never changes a game. It is told what to show and says which cell was pointed at.
import { Camera, pick } from "./camera.js";
import { hexPicture } from "./hexes.js";
import { Meshes } from "./mesh.js";
import { models, unpack } from "./models.js";
// figures hook
import { figures } from "./figures.js";
import { Painter } from "./paint.js";
import { boardsHushed, whenAwake } from "./hush.js";
import { STYLES, styleOf, wear } from "./style.js";
// reading hook (p10-reading): the goods, pips, ports, links and flags; names and plates that keep clear of each other
import { drawLinks, flag, linkModels, pips, portPlate, stageLinks, stamp } from "./glyphs.js";
import { drawNames, spread, tie } from "./labels.js";
// tier hook: High, the desktop app's finer board (src/map/tier.js)
import { LEVELS, TOP, stepDown } from "./tier.js";
// world fill (p59): a wide map opens as tall as its room and pans, kept on the map
import { canMove, fillZoom, holdSpan } from "./view.js";
// p76: the desktop board pass: one hover and selection language, preview pieces, number discs clear of buildings
import { GHOST, ringAt, ringRound } from "./marks.js";
// p122: a ship over a crossing and dice tumbling onto the table, for a moment (looks only)
import { sailPose, tossPose } from "./drift.js";
import { DISC, HOUSE, deskSizes } from "./view.js";
// p126: the table under the board, felt and a wooden edge, sized from the board (looks only)
import { boundsOf, tableOf } from "./table.js";

const DEG = Math.PI / 180;
export const LOOKS = {
  relief: { name: "Tilted relief", tilt: 44 * DEG, yaw: 0, near: 0.55, relief: 1, rise: 0.75 },
  blocks: { name: "Raised blocks", tilt: 48 * DEG, yaw: 0, near: 0.55, relief: 0.6, rise: 1.6 },
  isometric: { name: "Isometric", tilt: 54.7 * DEG, yaw: 45 * DEG, near: 0, relief: 0.6, rise: 1.6 },
  flat: { name: "Flat", tilt: 0, yaw: 0, near: 0, relief: 0.75, rise: 0 },
};
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const ease = (t) => t * t * (3 - 2 * t);

/** Emblems stand on the ground as a second sign beside colour. Drawn about a middle of (0, 0), size about 1. */
const poly = (list) => (c) => { list.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
export const EMBLEMS = [
  ["Drop", (c) => { c.moveTo(0, -0.5); c.bezierCurveTo(0.2, -0.16, 0.36, 0, 0.36, 0.18); c.arc(0, 0.18, 0.36, 0, Math.PI); c.bezierCurveTo(-0.36, 0, -0.2, -0.16, 0, -0.5); }],
  ["Diamond", poly([[0, -0.46], [0.44, 0], [0, 0.46], [-0.44, 0]])],
  ["Cross", poly([[-0.13, -0.44], [0.13, -0.44], [0.13, -0.13], [0.44, -0.13], [0.44, 0.13], [0.13, 0.13], [0.13, 0.44], [-0.13, 0.44], [-0.13, 0.13], [-0.44, 0.13], [-0.44, -0.13], [-0.13, -0.13]])],
  ["Star", poly(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.2 : 0.48, a = (i * Math.PI) / 5; return [Math.sin(a) * r, -Math.cos(a) * r]; }))],
  ["Ring", (c) => { c.arc(0, 0, 0.44, 0, 7); c.moveTo(0.22, 0); c.arc(0, 0, 0.22, 0, 7, true); }],
  ["Peak", poly([[0, -0.46], [0.48, 0.4], [-0.48, 0.4]])],
  ["Block", poly([[-0.38, -0.38], [0.38, -0.38], [0.38, 0.38], [-0.38, 0.38]])],
  ["Moon", (c) => { c.arc(0, 0, 0.44, 0.7, 5.6); c.arc(0.2, 0, 0.34, 5.2, 1.1, true); c.closePath(); }],
  ["Crown", poly([[-0.44, 0.34], [-0.44, -0.3], [-0.2, 0], [0, -0.42], [0.2, 0], [0.44, -0.3], [0.44, 0.34]])],
  ["Tree", poly([[0, -0.48], [0.34, 0.02], [0.18, 0.02], [0.4, 0.3], [0.08, 0.3], [0.08, 0.48], [-0.08, 0.48], [-0.08, 0.3], [-0.4, 0.3], [-0.18, 0.02], [-0.34, 0.02]])],
  ["Bolt", poly([[0.12, -0.5], [-0.32, 0.08], [-0.04, 0.08], [-0.12, 0.5], [0.32, -0.1], [0.04, -0.1]])],
  ["Heart", (c) => { c.moveTo(0, 0.44); c.bezierCurveTo(-0.7, -0.06, -0.34, -0.58, 0, -0.22); c.bezierCurveTo(0.34, -0.58, 0.7, -0.06, 0, 0.44); }],
];
export function emblem(ctx, icon, x, y, size, flat = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size * flat);
  ctx.beginPath();
  EMBLEMS[icon % EMBLEMS.length][1](ctx);
  ctx.restore();
}
/** The six seat patterns for things drawn on the page, the same as the painter's: /, dots, |, x, \, -. Light lines on dark colours. */
const TILES = new Map();
/**
 * bold (Pastorale of Plenty): a depot or a town drawn large beside the hex's number, in the seat's colour with a dark edge and a pale
 * halo, so it reads on any ground. A depot is one house; a town is a wider hall with a tall tower, a different shape at a glance.
 * p76: foot, where it stands when the desktop seats it beside its number (screen pixels); else beside the middle, as always.
 */
function building(ctx, kind, s, x, y, h, pat, foot = null) {
  const town = kind === "town", X = foot ? foot[0] : x + h * 0.78, Y = foot ? foot[1] : y + h * 0.5, k = town ? 1.15 : 1.05, P = (u, v) => [X + u * h * k, Y + v * h * k];
  const outline = town
    ? [[-0.62, 0], [-0.62, -0.5], [-0.24, -0.86], [0.12, -0.5], [0.12, -1.02], [0.2, -1.02], [0.2, -1.12], [0.32, -1.12], [0.32, -1.02], [0.44, -1.02], [0.44, -1.12], [0.56, -1.12], [0.56, -1.02], [0.64, -1.02], [0.64, 0]]
    : [[-0.42, 0], [-0.42, -0.48], [0, -0.88], [0.42, -0.48], [0.42, 0]];
  ctx.beginPath(); outline.forEach(([u, v], i) => ctx[i ? "lineTo" : "moveTo"](...P(u, v))); ctx.closePath();
  ctx.lineJoin = "round"; ctx.lineWidth = 5.5; ctx.strokeStyle = "rgba(253,246,228,.92)"; ctx.stroke();
  ctx.fillStyle = `rgb(${s.rgb})`; ctx.fill(); if (pat && s.seat >= 0) { ctx.fillStyle = seatPattern(ctx, s.seat, s.rgb); ctx.fill(); }
  ctx.lineWidth = 2.4; ctx.strokeStyle = "#1a1411"; ctx.stroke();
  ctx.beginPath(); // a door, and on a town a window in the tower
  ctx.rect(...P(town ? -0.32 : -0.1, -0.3), 0.2 * h * k, 0.3 * h * k);
  if (town) ctx.rect(...P(0.3, -0.78), 0.12 * h * k, 0.2 * h * k);
  ctx.fillStyle = "#1a1411"; ctx.fill();
  if (s.harbour) { ctx.beginPath(); ctx.arc(...P(town ? -0.24 : 0, -0.6), h * 0.1, 0, 7); ctx.fillStyle = "#fdf6e4"; ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke(); }
}

export function seatPattern(ctx, seat, rgb) {
  const k = seat % 6, light = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255 > 0.45, key = k * 2 + light;
  if (!TILES.has(key)) {
    const t = document.createElement("canvas"), c = t.getContext("2d");
    t.width = t.height = 8;
    c.strokeStyle = c.fillStyle = light ? "rgba(24,20,18,.5)" : "rgba(250,244,228,.5)"; c.lineWidth = 1.4;
    const lines = [[[0, 8, 8, 0], [-2, 2, 2, -2], [6, 10, 10, 6]], [], [[4, 0, 4, 8]], [[0, 8, 8, 0], [0, 0, 8, 8]], [[0, 0, 8, 8], [-2, 6, 2, 10], [6, -2, 10, 2]], [[0, 4, 8, 4]]][k];
    for (const [a, b, x, y] of lines) { c.beginPath(); c.moveTo(a, b); c.lineTo(x, y); c.stroke(); }
    if (k === 1) { c.beginPath(); c.arc(4, 4, 1.5, 0, 7); c.fill(); }
    TILES.set(key, t);
  }
  return ctx.createPattern(TILES.get(key), "repeat");
}
const tower = (c) => { c.beginPath(); [[-0.3, 0], [-0.22, -0.62], [-0.31, -0.7], [-0.31, -1.04], [-0.17, -1.04], [-0.17, -0.92], [-0.07, -0.92], [-0.07, -1.04], [0.07, -1.04], [0.07, -0.92], [0.17, -0.92], [0.17, -1.04], [0.31, -1.04], [0.31, -0.7], [0.22, -0.62], [0.3, 0]].forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };

// stage hook (unified-ui.md 9.2, risk R3): while the game is hidden in the launcher's menus no board draws a frame (src/map/hush.js)
export { hushBoards } from "./hush.js";

/** Can this device draw the moving board at all? */
export function canDraw() {
  const c = document.createElement("canvas");
  let g = null;
  try { g = c.getContext("webgl2", { failIfMajorPerformanceCaveat: true }); } catch { return false; }
  if (!g) return false;
  const x = g.getExtension("WEBGL_debug_renderer_info"), name = String(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : "");
  g.getExtension("WEBGL_lose_context")?.loseContext();
  return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

let able = null;
/** tier hook: can this device try High? WebGL2 with many samples, large pictures and enough textures; asked once. Then the board times itself. */
export function canHigh() {
  if (able !== null) return able;
  able = false;
  if (!canDraw()) return able;
  const c = document.createElement("canvas");
  try {
    const g = c.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    if (g) able = g.getParameter(g.MAX_SAMPLES) >= 4 && g.getParameter(g.MAX_TEXTURE_SIZE) >= 4096 && g.getParameter(g.MAX_RENDERBUFFER_SIZE) >= 4096 && g.getParameter(g.MAX_TEXTURE_IMAGE_UNITS) >= 8;
    g?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch { able = false; }
  return able;
}

/**
 * terrain(i): what the land of a cell is, shown as a shape on its top (2 grain, 3 clay, 4 sand, 5 salt, 6 rock, 7 hills). wood: kept for callers; p126 makes the table's wood in code. probe: time the first frames and say "slow" if they drag.
 * reading (p10-reading): goods(i) the good a cell yields (its symbol is drawn on it), colours the goods' own colours (for a port's plate),
 * places [{ at, text }] names printed where there is room, rim: an owner's colour as each tile's rim and sides rather than a flood
 * (or rim(style), so a style may fill owned land instead); glyphs(style): the symbol each good shows in that style, if not its own.
 * ground(i, style): a cell's colour in the style worn. game: whose board this is, so a style's own table and surface for it are worn (style.js lands).
 * p90 (Rhapsody of Realms, ruling 174), looks only: rims, one darker rim of each owner's colour where owners differ and no line inside
 * an owner's land; hills "mark", hills drawn as a pen mark on the land, never as a lump in its owner's colour; marks, a second mark
 * by seat (0 none, 1 to 6 a seat pattern) drawn whatever the seat patterns setting, where a game deals one.
 */
export function createBoard(host, { cells, rough = [], sea = [], seats, ground, look = "relief", picture = null, lands = null, lines = [], labels = [], icons = [0, 1, 2, 3, 4, 5], size = 44, fit = null, terrain = null, probe = false, style = "painted", reading = {}, era = "", shelf = null, tier = "standard", game = "", desk = false, rims = false, hills = "model", marks: seatMarks = null }) {
  const under = host.appendChild(document.createElement("canvas")), over = host.appendChild(document.createElement("canvas")), ctx = over.getContext("2d");
  for (const c of [under, over]) c.className = "board-layer";
  over.style.pointerEvents = "none";
  const m = picture || hexPicture(cells, rough, sea, size), painter = new Painter(under), cam = new Camera(), system = matchMedia("(prefers-reduced-motion: reduce)");
  painter.load(m);
  const ends = m.ends || (fit ? fit.map((i) => m.mid[i]) : m.mid).flatMap(([x, y]) => [[x - m.R, y], [x + m.R, y], [x, y - m.R], [x, y + m.R]]); // fit: the cells worth framing (an island without most of its sea)
  let styleName = STYLES[style] ? style : "war";
  const show = m.mid.map((_, i) => ({ land: lands?.[i], kind: sea[i] ? 1 : terrain?.(i) || 0, rgb: ground(i, styleName), from: ground(i, styleName), to: ground(i, styleName), owner: -1, top: sea[i] ? 0.2 : 1, topTo: sea[i] ? 0.2 : 1, glow: 0, wet: 0, start: 0, ends: 0 }));
  const table = tableOf(boundsOf(m), m.R); // p126: the table the board lies on, sized once from its cells (wood: no longer a picture, the edge is made in code)
  let timed = probe ? [] : null;
  // The mesh layer: real shapes for scenery and pieces, in every look but Flat (where the drawn pieces stay, as the plain and accessible view).
  let light = "day", pieces = null, look3 = wear(style, light, null, game); // styles hook: worn in daylight or lamplight
  /** styles hook: is an owner shown as a rim here (the reading's choice, which a style may answer), and a good's symbol in the style worn. */
  const rimmed = () => (typeof reading.rim === "function" ? !!reading.rim(styleName) : !!reading.rim), markOf = (g) => reading.glyphs?.(styleName)?.[g] ?? g;
  const lift = () => 9 * L.rise;
  let meshes = null, staged = false;
  // tier hook: High's level (0 is Standard), its first frames timed, and frames in motion watched; each step down is said (on "tier")
  let level = tier === "high" ? TOP : 0, trial = level ? [] : null, gaps = [], last = 0, pack = null;
  const fine = () => !!LEVELS[level]?.fine;
  try { meshes = new Meshes(painter.g, { ...models(look3.kit, fine()), ...linkModels() }); } catch (e) { console.warn("The models did not start; the drawn pieces stay:", e); } // reading hook (p10-reading): the links between hexes
  const fig = figures(era, shelf, (got) => { if (meshes && alive) { meshes.add(got); staged = false; redraw(); } }); // figures hook: sculpted pieces, fetched when first shown in 3D
  /** tier hook: put a level in force: the ground's shader, the many samples, the shadow picture, rounder pieces. A device that cannot is left at Standard. */
  function setLevel(n) {
    const was = fine();
    level = n;
    try { painter.tier(LEVELS[level]); meshes?.tier(LEVELS[level]); } catch (e) { console.warn("High did not start; Standard stays:", e); level = 0; painter.tier(null); meshes?.tier(null); }
    if (meshes && fine() !== was) { meshes.add(models(look3.kit, fine())); if (pack) meshes.add(unpack(pack, fine())); fig.smooth = fine(); }
    staged = false; dirty = true; redraw();
  }
  const solid = () => L.rise > 0 && !!meshes;
  /** Pieces on a map of small cells are made larger, so that they read when the whole board is in view (they still grow as you zoom in). */
  const grown = () => Math.max(1, Math.min(picture ? 3.2 : 1.25, 24 / (m.R * base))); // on a board of hexes a piece must still fit its own hex
  /** What stands on the board, as models: scenery from what the land is, then the pieces the game lists. Sizes are in cell radii. */
  function stage() {
    tossers = [];
    const out = [], R = m.R, big = grown(), rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
    const put = (name, at, dx = 0, dy = 0, s = 1, rgb = null, t = 0, dim = 1) => (look3.models[name] ?? name) && out.push({ m: fig.pick(look3.models[name] ?? name, show[at].kind, look3, solid()), x: m.mid[at][0] + dx * R * big, y: m.mid[at][1] + dy * R * big, z: show[at].top, s: s * R * big * look3.scale, rgb, t, dim });
    show.forEach((c, i) => {
      if (c.kind === 7) { if (hills !== "mark") put("hill", i, 0, 0, (R < 20 ? 0.62 : 0.9) / big, c.rgb.map((v) => v * 0.94), rnd(i, 1) * 6); } // p90: or a pen mark, drawn on the ground
      else if (c.kind === 6 || c.kind === 10) put("peak", i, 0, -0.05, c.kind === 6 ? 0.62 : 1, null, rnd(i, 2) * 6);
      else if (c.kind === 2) put("hut", i, -0.5, -0.42, 0.62, null, 0.3 + rnd(i, 3));
      else if (c.kind === 9) put("sheep", i, 0, 0, 0.9, null, rnd(i, 4) * 6);
      else if (c.kind === 8) for (let k = 0; k < 4; k++) put(k % 2 ? "oak" : "tree", i, (rnd(i, k) - 0.5) * 1.1, (rnd(i, k + 9) - 0.5) * 1.0, 0.6 + rnd(i, k + 5) * 0.3, null, rnd(i, k) * 6);
    });
    for (const s of spots) {
      const at = s.at, rgb = s.rgb;
      if (s.kind === "tree") [[-0.36, 0.14, 0.95], [0.32, 0.22, 0.9], [0.02, -0.24, 1.2]].forEach(([x, y, k], n) => put(s.palm ? "palm" : rnd(at, n) > 0.7 ? "oak" : "tree", at, x + (rnd(at, n + 3) - 0.5) * 0.14, y, k * (0.9 + rnd(at, n + 6) * 0.2), null, rnd(at, n) * 6)); // p76: palm, a shore tree (Shanty of the Shores)
      else if (["cairn", "farm", "fort", "gate", "well", "quay", "watch", "archive"].includes(s.kind)) put(s.kind === "watch" ? "tower" : s.kind, at, 0, 0, s.kind === "farm" ? 0.8 : 0.95);
      else if (s.kind === "tower") put("hall", at, 0, 0, 1.25, rgb);
      else if (s.kind === "unit") { if (!reading.figures) put(`unit${Math.min(4, s.rank)}`, at, 0, 0.08, 1.02 + s.rank * 0.05, rgb, s.rank === 3 ? -0.5 : 0, s.tired ? 0.66 : 1); }
      else if (s.kind === "army") {
        if (s.fort) put("wall", at, 0, 0, 0.82);
        if (s.cap) put("castle", at, -0.62, -0.5, 0.8, rgb);
        if (s.leader) put("unit4", at, 0.62, -0.3, 0.74, rgb);
        if (s.seat >= 0) put(s.count >= 10 ? "gun" : s.count >= 5 ? "horse" : "foot", at, 0, 0, 0.92, rgb, s.count >= 5 ? -0.45 : 0);
      } else if (s.kind === "token") { const d = discOf(at); put("token", at, d ? d[0] / big : 0, d ? d[1] / big : 0, 1.18 * (d ? d[2] : 1)); } // p76: aside for a building
      else if (s.kind === "edge" || (reading.bold && ["route", "depot", "town"].includes(s.kind))) continue; // p84: an edge piece (a road on a hex edge) is drawn over the board // bold (Pastorale of Plenty): routes and buildings are drawn over the board, outlined, so they read at a glance in every look
      else if (s.kind === "route") { if (s.joins) stageLinks(out, s, m, show); s.seats.forEach((c, k) => { const a = -0.9 + k * 0.62; put("bar", at, Math.cos(a) * 0.62, Math.sin(a) * 0.62 - 0.1, 1, c, a + Math.PI / 2); }); } // reading hook (p10-reading): links, and a short bar for a seat whose route joins nothing yet
      else if (s.kind === "depot" || s.kind === "town") put(s.kind, at, R < 20 ? 0 : 0.5, R < 20 ? 0 : 0.36, R < 20 ? 0.8 : 0.72, rgb, 0.35);
      else if (s.kind === "port" && s.toward) put("port", at, (s.toward[0] * 0.6) / big, (s.toward[1] * 0.6) / big, 0.7, null, Math.atan2(s.toward[0], -s.toward[1])); // reading hook (p10-reading): the jetty runs out to the sea it serves
      else if (s.kind === "port") put("port", at, -0.55, -0.3, 0.7, null, 2.4);
      else if (s.kind === "ship") put("ship", at, 0, 0, 0.9, rgb, s.turn || 0);
      else if (s.kind === "model") { const n = out.length; put(s.name, at, s.dx || 0, s.dy || 0, s.size || 1, rgb, s.turn || 0, s.dim ?? 1); if (s.toss && tossed.has(s.toss) && out.length > n) tossers.push({ i: out.pop(), key: s.toss, n: tossers.filter((x) => x.key === s.toss).length }); } // any model by name: dice on the table, a ship at sea; p122: dice being tossed are drawn a frame at a time (afloat)
    }
    stood = out;
    meshes.set(out);
    // p76: a preview piece, see-through, where the pointer is (a game that names a model for it)
    meshes.ghosts(mark >= 0 && ghost?.model && look3.models ? (() => { const n = out.length; put(ghost.model, mark, ghost.dx || 0, ghost.dy || 0, ghost.size || 1, ghost.rgb || null, ghost.turn || 0); return out.splice(n); })() : []);
    staged = true;
  }
  const tops = new Float32Array(m.n + 1), listeners = { pick: [], hover: [] };
  let L = LOOKS[look], lookName = look, motion = "system", pat = false, queued = false, dirty = true, alive = true, spots = [], hovering = -1, swing = null, until = 0, lit = 0, marks = [], point = null;
  // p76 (desktop only): desk, the desktop app's board pass is on; mark, the place under the pointer that can be chosen, and ghost,
  // what would stand there ({ kind, rgb, seat } drawn as the Flat look draws it, or { model, rgb, size } in 3D); built, the places
  // whose number sits aside for a building (Pastorale of Plenty), a preview building's place too
  let deskOn = !!desk, mark = -1, ghost = null, built = new Set();
  let pipAt = null; // p90: the live pip by cell (1 pale, 2 dark), or null
  const rebuild = () => { built = new Set(deskOn && reading.bold ? spots.flatMap((s) => ((s.kind === "depot" || s.kind === "town") && s.dx === undefined ? [s.at] : [])) : []); if (deskOn && reading.bold && mark >= 0 && (ghost?.kind === "depot" || ghost?.kind === "town") && ghost.dx === undefined) built.add(mark); }; // p84: a building on a corner (dx, dy) leaves the number where it is
  /** Where a hex's number sits: [dx, dy] in cell radii and its size, aside when a building stands on the hex (desktop only). */
  const discOf = (at) => (built.has(at) ? DISC : null);
  let holds = []; // motion hook (src/map/motion.js): standing pieces held off the board while a travelling one is on its way to them
  // p122: ships on their way over the water ({ m, a, b, t0, ms, s, rgb }), dice keys being tossed (key -> { t0, ms }), the dice
  // that wear a tossed key as staged, and what stands still as staged; while any of these move, only they are placed again each frame
  let sails = [], tossed = new Map(), tossers = [], stood = [];
  /** p122: the moving models at a moment, laid over what stands still; true while any still move. */
  function afloat(t) {
    const out = [];
    sails = sails.filter((x) => t < x.t0 + x.ms);
    const ship = look3.models.ship ?? "ship";
    for (const x of sails) { if (t < x.t0 || !ship) continue; const q = sailPose((t - x.t0) / x.ms, x.a, x.b); out.push({ m: fig.pick(ship, 0, look3, true), x: q.x, y: q.y, z: q.z, s: x.s * q.grow, rgb: x.rgb, t: q.turn, dim: 1 }); }
    let ended = false;
    for (const [key, v] of tossed) if (t >= v.t0 + v.ms) { tossed.delete(key); ended = true; }
    for (const d of tossers) { const v = tossed.get(d.key), q = v ? tossPose((t - v.t0) / v.ms, d.n) : null; if (q) out.push({ ...d.i, z: d.i.z + q.lift, t: d.i.t + q.spin }); }
    if (ended) staged = false; // a die that has landed stands with the rest again
    else meshes.set(out.length ? stood.concat(out) : stood);
    return sails.length > 0 || tossed.size > 0;
  }
  if (level) setLevel(level); // tier hook

  /** Reduced motion is the player's choice, or the system's when they follow it. Changes then fade quickly in place instead of moving. */
  const calm = () => motion === "reduced" || (motion === "system" && system.matches);
  const unit = () => 9 * L.rise * cam.s, most = () => unit() * 2.2, dpr = () => Math.min(2, Math.max(1.5, devicePixelRatio || 1)); // thin lines need the extra samples on a plain screen
  function redraw() { if (!alive) return; if (boardsHushed()) { whenAwake(redraw); return; } if (!queued) { queued = true; requestAnimationFrame(frame); } }

  function frame(t) {
    queued = false;
    if (!alive) return;
    if (boardsHushed()) { whenAwake(redraw); return; } // a frame already asked for when the game was hidden
    let moving = t < until;
    if (holds.length) { for (const h of holds.filter((x) => t >= x.until)) { holds.splice(holds.indexOf(h), 1); spots = spots.concat(h.list.filter((x) => !spots.some((y) => y.at === x.at && y.kind === x.kind))); staged = false; } } // motion hook; p12: a timer brings a held piece back (hold), so the board is not drawn every frame meanwhile
    if (timed && L.rise) { // the first frames, timed: a device that drags is told so, and the page can open flat instead
      timed.push(t);
      if (timed.length < 16 && !document.hidden) moving = true;
      else { const d = timed.slice(4).map((v, i) => v - timed[i + 3]).sort((a, b) => a - b); if (timed.length > 15 && d[d.length >> 2] > 24) (listeners.slow || []).forEach((f) => f()); timed = null; } // the quickest quarter is judged, so a busy moment on the page is not taken for a slow graphics card
    }
    if (trial) { // tier hook: High's first frames, timed; too slow, and it steps down a level and is timed again
      trial.push(t);
      if (trial.length < 20 && !document.hidden) moving = true;
      else {
        const next = trial.length >= 20 ? stepDown(level, trial.slice(5).map((v, i) => v - trial[i + 4])) : level;
        trial = null;
        if (next !== level) { setLevel(next); (listeners.tier || []).forEach((f) => f(level)); if (level) trial = []; }
      }
    }
    show.forEach((c, i) => {
      if (c.start > t) { /* motion hook p12: a change waiting for the dice is not drawn until it starts (show's timer) */ }
      else if (c.start || c.ends) {
        const k = t <= c.start ? 0 : t >= c.ends ? 1 : (t - c.start) / (c.ends - c.start);
        c.rgb = mix(c.from, c.to, ease(k));
        c.top = c.topFrom + (c.topTo - c.topFrom) * ease(k) + Math.sin(k * Math.PI) * c.hop;
        c.wet = c.soak ? Math.max(0, 1 - Math.max(0, t - c.start) / 1500) * (k > 0 ? 1 : 0) : 0;
        if (k < 1 || c.wet > 0) moving = true;
        else { c.start = c.ends = 0; c.soak = false; }
        dirty = true; staged = false; // what stands on a cell rides with it
      }
      tops[i + 1] = c.top;
    });
    if (swing && zoom !== 1 && !swing.keep) { zoom = 1; }
    if (swing) {
      const k = Math.min(1, (t - swing.t) / 420), e = ease(k);
      cam.set({ tilt: swing.a.tilt + (swing.lean - swing.a.tilt) * e, yaw: swing.a.yaw + (L.yaw - swing.a.yaw) * e, q: swing.a.q + (near() - swing.a.q) * e });
      cam.fit(ends, 14);
      base = cam.s;
      if (swing.keep) { cam.s = base * swing.keep.zoom; cam.cx = swing.keep.cx; cam.cy = swing.keep.cy; } // layout hook (p12-layout): a change of look keeps the view
      if (k >= 1) { const keep = swing.keep; swing = null; layout(asked); restore(keep); } else moving = true; // shell hook (p8-shell): a new look settles at the home zoom, not the whole board
    }
    if (glide) { // layout hook (p12-layout): the camera on its way to a place, gently
      const k = Math.max(0, Math.min(1, (t - glide.t) / (glide.d || 650))), e = ease(k);
      cam.cx = glide.from[0] + (glide.to[0] - glide.from[0]) * e; cam.cy = glide.from[1] + (glide.to[1] - glide.from[1]) * e;
      if (k >= 1) glide = null; else moving = true;
    }
    if (!swing) hold();
    const beat = calm() || !lit ? 0 : Math.max(0, 1.5 - (t - lit) / 1000); // a preview pulses briefly, then the board is still
    if (beat > 0) moving = true;
    if (dirty) { if (seatMarks || pipAt) show.forEach((c, i) => { c.mark = seatMarks && c.owner >= 0 ? seatMarks[c.owner] || 0 : 0; c.pip = pipAt?.get(i) || 0; }); painter.send(show); if (deskOn) painter.shore(show); dirty = false; } // p76: the sea's distance from land, made once // p90: marks and the live pip
    const on = solid();
    if (on) { if (!staged) stage(); if (sails.length || tossed.size) { const go = afloat(t); if (!staged) { stage(); afloat(t); } if (go) moving = true; } meshes.cast([-72, -72, m.w + 144, m.h + 144], lift(), look3.sun); }
    painter.draw(cam, dpr(), { style: look3, lamp: on ? (u) => meshes.lamp(u, true, look3.sun) : null, unit: unit(), most: L.rise ? most() : 0, relief: L.relief, time: beat, pat, bevel: L.rise ? Math.max(1.5, Math.min(5, m.R * 0.1)) : 0, table: L.rise > 0 ? table : null, ink: [24, 20, 18], pale: [250, 244, 228], wall: [34, 27, 24], glow: [226, 233, 241], land: [255, 226, 150], rim: rimmed() ? seats : null, water: deskOn, rims, hills }); // p76: water: the sea as one body with a shore, desktop only // reading hook (p10-reading): rim // silver marks what can be chosen; the lands keep their own line
    if (on) meshes.draw(cam, lift(), look3);
    painter.resolve(); // tier hook: High's many samples onto the canvas
    drawOver(t);
    if (level && !trial && last && t - last < 100) { // tier hook: frames in motion that drag step High down too
      gaps.push(t - last);
      if (gaps.length >= 48) { const next = stepDown(level, gaps, 20); gaps = []; if (next !== level) { setLevel(next); (listeners.tier || []).forEach((f) => f(level)); } }
    }
    last = moving ? t : 0;
    if (moving) redraw();
    const seen = `${cam.cx.toFixed(2)} ${cam.cy.toFixed(2)} ${cam.s.toFixed(4)} ${cam.W} ${cam.H} ${cam.tilt.toFixed(3)}`;
    if (seen !== viewed) { viewed = seen; (listeners.view || []).forEach((f) => f()); } // world fill (p59): the overview and the edge buttons follow the camera
  }

  /** A standing figure. Its rank shows as bars on its chest; one that has acted is dimmed. */
  function figure(s, x, y, h) {
    ctx.beginPath(); ctx.ellipse(x + h * 0.08, y, h * 0.34, h * 0.13, 0, 0, 7); ctx.fillStyle = "rgba(12,9,7,.42)"; ctx.fill();
    if (s.now) { ctx.beginPath(); ctx.ellipse(x, y, h * 0.42, h * 0.17, 0, 0, 7); ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(238,243,248,.95)"; ctx.stroke(); }
    ctx.save(); ctx.translate(x, y); ctx.scale(h, h);
    const c = s.rgb, d = s.tired ? 0.72 : 1, ink = "rgba(20,15,12,.95)", pale = `rgb(${c.map((v) => Math.round(Math.min(255, v * 1.2 + 40) * d))})`;
    // each rank its own outline, behind the pawn: a guard's shield, a captain's spear and pennant, a marshal's banner (and crown)
    ctx.lineJoin = "round";
    if (s.rank >= 3) { ctx.beginPath(); ctx.moveTo(-0.36, 0.02); ctx.lineTo(-0.36, -1.22); ctx.lineWidth = 0.07; ctx.strokeStyle = ink; ctx.stroke(); ctx.beginPath(); ctx.moveTo(-0.36, -1.22); ctx.lineTo(s.rank >= 4 ? -0.86 : -0.72, s.rank >= 4 ? -1.08 : -1.12); ctx.lineTo(-0.36, s.rank >= 4 ? -0.92 : -1.0); ctx.closePath(); ctx.fillStyle = pale; ctx.fill(); ctx.lineWidth = 2.4 / h; ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-0.27, 0); ctx.quadraticCurveTo(-0.25, -0.34, -0.17, -0.58); ctx.lineTo(-0.1, -0.62); ctx.arc(0, -0.8, 0.19, 2.1, 7.32); ctx.lineTo(0.17, -0.58); ctx.quadraticCurveTo(0.25, -0.34, 0.27, 0); ctx.closePath();
    ctx.lineWidth = 3.2 / h; ctx.strokeStyle = ink; ctx.stroke();
    const g = ctx.createLinearGradient(-0.28, 0, 0.3, 0);
    g.addColorStop(0, `rgb(${c.map((v) => Math.round(Math.min(255, v * 1.45 + 30) * d))})`); g.addColorStop(1, `rgb(${c.map((v) => Math.round(v * 0.62 * d))})`);
    ctx.fillStyle = g; ctx.fill();
    ctx.fillStyle = s.tired ? "#cfc4aa" : "#fff6dd"; ctx.strokeStyle = "rgba(20,15,12,.9)"; ctx.lineWidth = 1.2 / h;
    for (let i = 0; i < Math.min(3, s.rank); i++) { ctx.beginPath(); ctx.rect(-0.14, -0.2 - i * 0.14, 0.28, 0.085); ctx.fill(); ctx.stroke(); }
    if (s.rank >= 2) { ctx.beginPath(); ctx.moveTo(0.14, -0.5); ctx.lineTo(0.46, -0.5); ctx.lineTo(0.46, -0.24); ctx.quadraticCurveTo(0.44, -0.06, 0.3, 0.02); ctx.quadraticCurveTo(0.16, -0.06, 0.14, -0.24); ctx.closePath(); ctx.fillStyle = pale; ctx.fill(); ctx.lineWidth = 2.6 / h; ctx.strokeStyle = ink; ctx.stroke(); ctx.beginPath(); ctx.moveTo(0.3, -0.46); ctx.lineTo(0.3, -0.04); ctx.moveTo(0.18, -0.3); ctx.lineTo(0.42, -0.3); ctx.lineWidth = 1.8 / h; ctx.stroke(); }
    if (s.rank >= 4) { ctx.beginPath(); [[-0.17, -0.96], [-0.17, -1.12], [-0.08, -1.03], [0, -1.15], [0.08, -1.03], [0.17, -1.12], [0.17, -0.96]].forEach(([u, v], i) => ctx[i ? "lineTo" : "moveTo"](u, v)); ctx.closePath(); ctx.fillStyle = "#ffd76a"; ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }

  /** A piece and how strong the place is: foot, horse from five, a gun from ten. Land that is nobody's has the number only. */
  function army(s, x, y, r) {
    ctx.lineJoin = "round";
    if (s.fort) { ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 + 0.39; ctx[i ? "lineTo" : "moveTo"](x + Math.cos(a) * r * 1.25, y + Math.sin(a) * r * 1.05); } ctx.closePath(); ctx.lineWidth = Math.max(3, r * 0.22); ctx.strokeStyle = "#1a1411"; ctx.stroke(); ctx.lineWidth = Math.max(1.5, r * 0.11); ctx.strokeStyle = "#d8c9a0"; ctx.stroke(); }
    if (s.seat >= 0) {
      const h = r * 1.65, X = x - r * 0.1, Y = y - r * 0.5;
      ctx.save(); ctx.translate(X, Y); ctx.scale(h, h);
      ctx.beginPath();
      if (s.count >= 10) { ctx.moveTo(-0.5, -0.2); ctx.lineTo(0.5, -0.52); ctx.lineTo(0.56, -0.36); ctx.lineTo(0.02, -0.14); ctx.arc(-0.08, 0, 0.2, -0.9, Math.PI * 1.4); ctx.lineTo(-0.5, -0.04); ctx.closePath(); } // a gun on its wheel
      else if (s.count >= 5) { [[-0.34, 0.02], [-0.3, -0.34], [-0.06, -0.62], [0.02, -0.78], [0.1, -0.64], [0.3, -0.5], [0.4, -0.26], [0.3, -0.18], [0.1, -0.28], [0.06, -0.2], [0.26, 0.02]].forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v))); ctx.closePath(); } // a horse's head
      else { ctx.moveTo(-0.22, 0.02); ctx.lineTo(-0.15, -0.42); ctx.lineTo(-0.08, -0.5); ctx.arc(0, -0.64, 0.14, 2.2, 7.2); ctx.lineTo(0.15, -0.42); ctx.lineTo(0.22, 0.02); ctx.closePath(); } // a soldier
      ctx.lineWidth = 4 / h; ctx.strokeStyle = "#1a1411"; ctx.stroke();
      const g = ctx.createLinearGradient(0, -0.8, 0, 0.1); g.addColorStop(0, `rgb(${s.rgb.map((v) => Math.round(Math.min(255, v * 1.3 + 26)))})`); g.addColorStop(1, `rgb(${s.rgb.map((v) => Math.round(v * 0.72))})`);
      ctx.fillStyle = g; ctx.fill();
      ctx.restore();
    }
    const q = Math.max(9.5, r * (s.seat < 0 ? 0.56 : 0.68));
    ctx.beginPath(); ctx.arc(x, y, q, 0, 7); ctx.fillStyle = s.seat < 0 ? "rgba(214,202,172,.94)" : s.now ? "#dfe8f3" : "#f6eedb"; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = s.seat < 0 ? "#1a1411" : `rgb(${s.rgb.map((v) => Math.round(v * 0.45))})`; ctx.stroke();
    if (s.seat >= 0) { emblem(ctx, icons[s.seat], x + q * 1.15, y - q * 0.15, q * 0.95); ctx.lineWidth = 2.5; ctx.strokeStyle = "#1a1411"; ctx.stroke(); ctx.fillStyle = "#fdf6e4"; ctx.fill("evenodd"); }
    if (s.cap) { emblem(ctx, 3, x - q * 1.2, y - q * 0.1, q * 1.1); ctx.lineWidth = 2.5; ctx.strokeStyle = "#1a1411"; ctx.stroke(); ctx.fillStyle = "#ffd76a"; ctx.fill(); }
    if (s.leader) { emblem(ctx, 8, x, y - r * 2.15, q * 1.1); ctx.lineWidth = 2.5; ctx.strokeStyle = "#1a1411"; ctx.stroke(); ctx.fillStyle = "#ffd76a"; ctx.fill(); }
    ctx.fillStyle = "#1a1411"; ctx.font = `700 ${Math.round(q * (s.count > 99 ? 0.85 : 1.15))}px system-ui,"Segoe UI",sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(s.count), x, y + 0.5);
  }
  /** A number on its plate: round for short numbers, and it grows sideways so that five digits still fit. */
  function plate(text, x, y, r, fill) {
    ctx.font = `700 ${Math.round(r * 1.12)}px system-ui,"Segoe UI",sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const w = Math.max(0, ctx.measureText(text).width / 2 - r * 0.62);
    ctx.beginPath(); ctx.arc(x - w, y, r, Math.PI / 2, Math.PI * 1.5); ctx.arc(x + w, y, r, -Math.PI / 2, Math.PI / 2); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = "#1a1411"; ctx.stroke();
    ctx.fillStyle = "#1a1411"; ctx.fillText(text, x, y + 0.5);
  }
  function arrow(a, b) {
    cam.projectTo(m.mid[a][0], m.mid[a][1], show[a].top * unit()); const x = cam.px, y = cam.py; cam.projectTo(m.mid[b][0], m.mid[b][1], show[b].top * unit());
    const X = cam.px, Y = cam.py, long = Math.hypot(X - x, Y - y) || 1, u = (X - x) / long, v = (Y - y) / long, w = 5, g = 15, p = (t, n) => [x + u * t - v * n, y + v * t + u * n], s = Math.min(16, long / 4), e = Math.max(s + 2, long - 17);
    ctx.beginPath(); [p(s, -w / 2), p(e - g, -w), p(e - g, -w * 2.2), p(e, 0), p(e - g, w * 2.2), p(e - g, w), p(s, w / 2)].forEach(([i, j], k) => (k ? ctx.lineTo(i, j) : ctx.moveTo(i, j))); ctx.closePath();
    ctx.fillStyle = "rgba(232,238,245,.94)"; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = "#1a1411"; ctx.stroke();
  }

  /** p76: where a building stands when its number sits beside it: toward the back right of the hex, on the screen. */
  function footOf(at) { cam.projectTo(m.mid[at][0] + HOUSE[0] * m.R, m.mid[at][1] + HOUSE[1] * m.R, show[at].top * unit()); return [cam.px, cam.py]; }
  /** p76: the shared hover ring on a place that can be chosen, and the preview piece the game names for it, see-through. */
  function hoverMark(flat, size, bold) {
    const i = mark;
    cam.projectTo(m.mid[i][0], m.mid[i][1], show[i].top * unit());
    const x = cam.px, y = cam.py, k = cam.pk, h = size * 0.62 * k;
    if (ghost && ghost.dx !== undefined && !ghost.model) { // p84: a corner or an edge of the hex: a small ring there, and the piece see-through
      cam.projectTo(m.mid[i][0] + ghost.dx * m.R, m.mid[i][1] + ghost.dy * m.R, show[i].top * unit());
      const gx = cam.px, gy = cam.py;
      ringAt(ctx, gx, gy, Math.max(9, size * 0.22 * k), flat);
      ctx.save(); ctx.globalAlpha = GHOST;
      if (ghost.kind === "edge") edgeAt(ghost, i, size);
      else building(ctx, ghost.kind === "town" ? "town" : "depot", { ...ghost, seat: ghost.seat ?? -1, rgb: ghost.rgb || [200, 190, 170] }, gx, gy, h * 0.8, false, [gx, gy + h * 0.3]);
      ctx.restore();
      return;
    }
    if (size * k >= 12 && !spots.some((s) => s.kind === "ring" && s.at === i)) { // a province: a ring round its middle; a hex: its own outline
      if (picture) ringAt(ctx, x, y, Math.max(12, spacing() * 0.3 * cam.s * k), flat);
      else ringRound(ctx, [0, 1, 2, 3, 4, 5].map((n) => { const a = (Math.PI / 3) * n - Math.PI / 2; cam.projectTo(m.mid[i][0] + Math.cos(a) * m.R * 0.9, m.mid[i][1] + Math.sin(a) * m.R * 0.9, show[i].top * unit()); return [cam.px, cam.py]; }));
    }
    if (!ghost || ghost.model) return; // a model is drawn by the mesh layer
    ctx.save(); ctx.globalAlpha = GHOST; ctx.lineJoin = "round"; ctx.lineWidth = 2; ctx.strokeStyle = "#1a1411";
    const g = { ...ghost, seat: ghost.seat ?? -1, rgb: ghost.rgb || [200, 190, 170] };
    if ((g.kind === "depot" || g.kind === "town") && (bold || reading.bold)) building(ctx, g.kind, g, x, y, h, false, built.has(i) ? footOf(i) : null);
    else if (g.kind === "depot" || g.kind === "town") { ctx.beginPath(); [[-0.4, 0], [-0.4, -0.45], [0, -0.85], [0.4, -0.45], [0.4, 0]].forEach(([u, v], n) => ctx[n ? "lineTo" : "moveTo"](x + h * 0.55 + u * h, y + h * 0.45 + v * h)); ctx.closePath(); ctx.fillStyle = `rgb(${g.rgb})`; ctx.fill(); ctx.stroke(); }
    else if (g.kind === "route") { ctx.beginPath(); ctx.ellipse(x, y - h * 0.2, h * 0.55, h * 0.2, -0.5, 0, 7); ctx.fillStyle = `rgb(${g.rgb})`; ctx.fill(); ctx.lineWidth = 2.5; ctx.stroke(); }
    else if (g.kind === "gate") { ctx.beginPath(); ctx.rect(x - h * 0.6, y - h * 0.95, h * 0.18, h * 0.9); ctx.rect(x + h * 0.42, y - h * 0.95, h * 0.18, h * 0.9); ctx.fillStyle = "#3a2c22"; ctx.fill(); ctx.beginPath(); ctx.rect(x - h * 0.6, y - h * 0.75, h * 1.2, h * 0.16); ctx.fillStyle = "#e9c46a"; ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }
  /** p84: a road on a hex's edge: a thick bar in the seat's colour from a little past one corner to a little short of the other. */
  function edgeAt(s, at, size) {
    const end = (u) => { cam.projectTo(m.mid[at][0] + u[0] * m.R, m.mid[at][1] + u[1] * m.R, show[at].top * unit()); return [cam.px, cam.py]; };
    const [x0, y0] = end(s.a), [x1, y1] = end(s.b), cut = 0.17, w = Math.min(12, Math.max(4.5, size * 0.15));
    ctx.beginPath(); ctx.moveTo(x0 + (x1 - x0) * cut, y0 + (y1 - y0) * cut); ctx.lineTo(x1 - (x1 - x0) * cut, y1 - (y1 - y0) * cut);
    ctx.lineCap = "round";
    ctx.lineWidth = w + 7; ctx.strokeStyle = "rgba(253,246,228,.8)"; ctx.stroke();
    ctx.lineWidth = w + 3; ctx.strokeStyle = "#1a1411"; ctx.stroke(); ctx.lineWidth = w; ctx.strokeStyle = `rgb(${s.rgb})`; ctx.stroke();
    ctx.lineCap = "butt";
  }
  function drawOver(t) {
    const d = dpr(), W = Math.round(cam.W * d), H = Math.round(cam.H * d);
    if (over.width !== W || over.height !== H) { over.width = W; over.height = H; }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, cam.W, cam.H);
    const flat = Math.max(0.5, cam.ct), size = m.R * cam.s;
    marks.forEach((k, i) => { // emblems lie on the ground
      if (!k || k.home || m.R < 20 || icons[k.seat] === undefined) return; // no emblems on very small cells
      k.seen = show[i].ends ? Math.max(0, Math.min(1, (t - show[i].start) / 260)) : 1;
      if (!k.seen) return;
      cam.projectTo(m.mid[i][0], m.mid[i][1], show[i].top * unit());
      emblem(ctx, icons[k.seat], cam.px, cam.py, size * 0.42 * cam.pk, flat);
      // ink by the ground's brightness: dark marks on light colours, light marks on dark ones, so both read
      const [r, g, b] = show[i].rgb, bright = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.5;
      ctx.fillStyle = bright ? `rgba(24,18,14,${0.62 * k.seen})` : `rgba(252,247,234,${0.62 * k.seen})`;
      ctx.fill("evenodd");
      ctx.lineWidth = 1; ctx.strokeStyle = bright ? `rgba(252,247,234,${0.4 * k.seen})` : `rgba(20,16,14,${0.4 * k.seen})`; ctx.stroke();
    });
    for (const [a, b] of lines) { // crossings over water
      cam.projectTo(a[0], a[1], 0.6 * unit()); const x = cam.px, y = cam.py; cam.projectTo(b[0], b[1], 0.6 * unit());
      ctx.setLineDash([7, 6]); ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(250,240,214,.8)"; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(cam.px, cam.py); ctx.stroke(); ctx.setLineDash([]);
    }
    const chosen = new Set(spots.flatMap((s) => (s.kind === "dot" && !s.small && s.dx === undefined ? [s.at] : []))), numbered = new Set(spots.flatMap((s) => (s.kind === "token" ? [s.at] : [])));
    const on = solid(), R3 = m.R * grown();
    // reading hook (p10-reading): the links flat (models stand for them in the tilted looks), each good's symbol at the top of its hex
    const bold = !!reading.bold && on; // bold: the tilted looks draw routes and buildings as the Flat look does, larger
    if (!on || bold) drawLinks(ctx, cam, m, show, unit(), spots, size, bold ? numbered : null);
    if (reading.goods) show.forEach((c, i) => {
      const g = reading.goods(i);
      if (!(g >= 0)) return;
      cam.projectTo(m.mid[i][0], m.mid[i][1] - m.R * 0.64, c.top * unit());
      const gs = size * 0.3 * cam.pk;
      if (gs >= 7) stamp(ctx, markOf(g), cam.px, cam.py - gs * 0.1, Math.min(40, Math.max(9, gs)));
    });
    for (const s of spots) { // things that grow or are built on the ground
      const kind = { well: "cairn", quay: "port", watch: "fort", archive: "depot" }[s.kind] || s.kind; // Rhapsody of Realms's places, as they are drawn flat
      if (kind === "edge") { edgeAt(s, s.at, size); continue; } // p84: roads on edges, under the buildings that follow them
      if (!["tree", "cairn", "farm", "fort", "token", "route", "depot", "town", "gate", "port"].includes(kind) || (on && kind !== "token" && !(bold && ["route", "depot", "town"].includes(kind)))) continue;
      const d = s.kind === "token" ? discOf(s.at) : null, dx = d ? d[0] * m.R : (s.dx ?? 0) * m.R, dy = d ? d[1] * m.R : (s.dy ?? 0) * m.R; // p76: a number aside for a building; p84: a building on a corner
      cam.projectTo(m.mid[s.at][0] + dx, m.mid[s.at][1] + dy, show[s.at].top * unit());
      const x = cam.px, y = cam.py, h = size * 0.62 * cam.pk;
      ctx.lineJoin = "round"; ctx.lineWidth = 2; ctx.strokeStyle = "#1a1411";
      if (s.kind === "token") { // the hex's number, red when it comes up often
        const r = Math.min(size * 0.4 * cam.pk, Math.max(10, h * 0.46)) * (d ? d[2] : 1); // never so big that the ground's colour is lost, or tokens touch on a small screen
        if (chosen.has(s.at) && size * cam.pk >= 30) { ctx.beginPath(); ctx.arc(x, y, r + Math.max(3, r * 0.3), 0, 7); ctx.lineWidth = 5; ctx.strokeStyle = "#1a1411"; ctx.stroke(); ctx.lineWidth = 2.5; ctx.strokeStyle = "#eef2f6"; ctx.stroke(); ctx.strokeStyle = "#1a1411"; } // can be chosen: a ring round the number, which stays in view (small hexes have only their bright edge, so the ground still shows)
        if (on) { cam.projectTo(m.mid[s.at][0] + dx, m.mid[s.at][1] + dy, show[s.at].top * unit() + m.R * 0.09 * cam.s * (d ? d[2] : 1)); ctx.fillStyle = s.hot ? "#b0302a" : "#1a1411"; ctx.font = `700 ${Math.round(r * 1.05)}px Georgia,serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.save(); ctx.translate(cam.px, cam.py); ctx.scale(1, Math.max(0.62, cam.ct)); if (s.lit) { ctx.beginPath(); ctx.arc(0, 0, r * 1.08, 0, 7); ctx.lineWidth = Math.max(3, r * 0.3); ctx.strokeStyle = "#f6f8fb"; ctx.stroke(); } ctx.fillText(String(s.n), 0, s.pips ? -r * 0.14 : 1); pips(ctx, s.pips, 0, r * 0.56, r, s.hot); ctx.restore(); continue; } // the disc is a model; its number lies on it, and its pips under it (reading hook, p10-reading)
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = "#f3e7c6"; ctx.fill();
        ctx.lineWidth = 1.5; ctx.stroke();
        if (s.lit) { const b = Math.max(4, r * 0.4); ctx.beginPath(); ctx.arc(x, y, r + b / 2, 0, 7); ctx.lineWidth = b + 3; ctx.strokeStyle = "#1a1411"; ctx.stroke(); ctx.lineWidth = b; ctx.strokeStyle = "#f6f8fb"; ctx.stroke(); } // it yielded on the last roll: a bright band round the number
        ctx.fillStyle = s.hot ? "#b0302a" : "#1a1411"; ctx.font = `700 ${Math.round(r * 1.05)}px Georgia,serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(s.n), x, s.pips ? y - r * 0.14 : y + 1);
        pips(ctx, s.pips, x, y + r * 0.56, r, s.hot); // reading hook (p10-reading)
        continue;
      }
      if (kind === "route") { s.seats.forEach((rgb, k) => { const a = -0.9 + k * 0.55; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * h * 0.8, y + Math.sin(a) * h * 0.55 - h * 0.35, h * 0.2, h * 0.11, a, 0, 7); ctx.fillStyle = `rgb(${rgb})`; ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke(); }); continue; }
      if (kind === "depot" || kind === "town") { // a house, or a house with a hall
        if (s.dx !== undefined) { building(ctx, kind, s, x, y, h * 0.8, pat, [x, y + h * 0.3]); continue; } // p84: standing on its corner
        if (reading.bold) { building(ctx, kind, s, x, y, h, pat, built.has(s.at) ? footOf(s.at) : null); continue; } // p76: beside its number
        const X = x + h * 0.55, Y = y + h * 0.45, k = kind === "town" ? 1.25 : 0.9;
        ctx.beginPath(); [[-0.4, 0], [-0.4, -0.45], [0, -0.85], [0.4, -0.45], [0.4, 0]].forEach(([u, v], i) => ctx[i ? "lineTo" : "moveTo"](X + u * h * k, Y + v * h * k)); ctx.closePath();
        if (kind === "town") { ctx.moveTo(X + 0.4 * h * k, Y); ctx.lineTo(X + 0.95 * h * k, Y); ctx.lineTo(X + 0.95 * h * k, Y - 0.35 * h * k); ctx.lineTo(X + 0.4 * h * k, Y - 0.35 * h * k); }
        ctx.fillStyle = `rgb(${s.rgb})`; ctx.fill(); if (pat && s.seat >= 0) { ctx.fillStyle = seatPattern(ctx, s.seat, s.rgb); ctx.fill(); } ctx.lineWidth = 2.2; ctx.stroke();
        if (s.harbour) { ctx.beginPath(); ctx.arc(X, Y - 0.32 * h * k, h * 0.1, 0, 7); ctx.fillStyle = "#fdf6e4"; ctx.fill(); }
        continue;
      }
      if (kind === "gate") { ctx.beginPath(); ctx.rect(x - h * 0.6, y - h * 0.95, h * 0.18, h * 0.9); ctx.rect(x + h * 0.42, y - h * 0.95, h * 0.18, h * 0.9); ctx.fillStyle = "#3a2c22"; ctx.fill(); ctx.beginPath(); ctx.rect(x - h * 0.6, y - h * 0.75, h * 1.2, h * 0.16); ctx.fillStyle = "#e9c46a"; ctx.fill(); ctx.stroke(); continue; }
      if (kind === "port" && s.toward) { cam.projectTo(m.mid[s.at][0] + s.toward[0] * m.R * 0.62, m.mid[s.at][1] + s.toward[1] * m.R * 0.62, show[s.at].top * unit()); const fx = cam.px + h * 0.18, fy = cam.py + h * 0.3; ctx.beginPath(); ctx.moveTo(fx, fy - h * 0.62); ctx.lineTo(fx, fy); ctx.lineWidth = 2; ctx.stroke(); ctx.beginPath(); ctx.moveTo(fx, fy - h * 0.62); ctx.lineTo(fx + h * 0.36, fy - h * 0.5); ctx.lineTo(fx, fy - h * 0.38); ctx.closePath(); ctx.fillStyle = "#fdf6e4"; ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke(); continue; } // reading hook (p10-reading): the flag stands by the sea it serves, its plate beside it
      if (kind === "port") { ctx.beginPath(); ctx.moveTo(x - h * 0.7, y - h * 0.62); ctx.lineTo(x - h * 0.7, y - h * 0.18); ctx.lineWidth = 2; ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - h * 0.7, y - h * 0.62); ctx.lineTo(x - h * 0.36, y - h * 0.5); ctx.lineTo(x - h * 0.7, y - h * 0.38); ctx.closePath(); ctx.fillStyle = s.good === 4 ? "#fdf6e4" : ["#e2c460", "#b0d0d8", "#c47852", "#e4e2d6"][s.good]; ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke(); continue; }
      if (kind === "farm") { for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.ellipse(x, y + k * h * 0.28 * flat, h * 0.62, h * 0.1 * flat + 1, 0, 0, 7); ctx.fillStyle = k ? "#d9b85a" : "#e8cc70"; ctx.fill(); ctx.stroke(); } continue; }
      if (kind === "cairn") { for (const [u, v, r] of [[-0.2, 0.05, 0.2], [0.18, 0.08, 0.18], [0, -0.14, 0.17]]) { ctx.beginPath(); ctx.ellipse(x + u * h, y + v * h, r * h, r * h * 0.8, 0, 0, 7); ctx.fillStyle = "#9a9384"; ctx.fill(); ctx.stroke(); } continue; }
      if (kind === "fort") {
        ctx.beginPath(); [[-0.55, 0.2], [-0.55, -0.55], [-0.36, -0.55], [-0.36, -0.42], [-0.12, -0.42], [-0.12, -0.55], [0.12, -0.55], [0.12, -0.42], [0.36, -0.42], [0.36, -0.55], [0.55, -0.55], [0.55, 0.2]].forEach(([u, v], i) => ctx[i ? "lineTo" : "moveTo"](x + u * h, y + v * h)); ctx.closePath();
        ctx.fillStyle = s.rgb ? `rgb(${s.rgb.map((v) => Math.round(v * 0.55 + 90))})` : "#b9ad93"; ctx.fill(); ctx.lineWidth = 2.5; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - h * 0.14, y + h * 0.2); ctx.lineTo(x - h * 0.14, y - h * 0.08); ctx.arc(x, y - h * 0.08, h * 0.14, Math.PI, 0); ctx.lineTo(x + h * 0.14, y + h * 0.2); ctx.fillStyle = "#3a2c22"; ctx.fill();
        continue;
      }
      for (const [u, v, k] of [[-0.24, 0.1, 0.8], [0.22, 0.14, 0.75], [0, -0.06, 1]]) { // a wood: three dark trees
        const X = x + u * h, Y = y + v * h, t = h * k;
        ctx.beginPath(); ctx.moveTo(X, Y - t * 0.9); ctx.lineTo(X + t * 0.32, Y - t * 0.15); ctx.lineTo(X + t * 0.14, Y - t * 0.15); ctx.lineTo(X + t * 0.38, Y + t * 0.22); ctx.lineTo(X - t * 0.38, Y + t * 0.22); ctx.lineTo(X - t * 0.14, Y - t * 0.15); ctx.lineTo(X - t * 0.32, Y - t * 0.15); ctx.closePath();
        ctx.fillStyle = "#2f5a34"; ctx.fill(); ctx.stroke();
      }
    }
    for (const s of spots) { // reading hook (p10-reading): a port's rate on a plate over the water beside its flag
      if (s.kind !== "port" || !s.toward) continue;
      cam.projectTo(m.mid[s.at][0] + s.toward[0] * m.R * 1.22, m.mid[s.at][1] + s.toward[1] * m.R * 1.22, show[s.at].top * unit());
      portPlate(ctx, cam.px, cam.py, Math.min(22, Math.max(11, size * 0.4 * cam.pk)), s.good, reading.colours?.[s.good] || [240, 232, 210], markOf(s.good), s.own); // p84: own, a 2:1 port where the good's number does not say
    }
    for (const s of spots) if (s.kind === "dot" && s.dx !== undefined) { // p84: a corner or edge that can be chosen, a bright pin; the one aimed at, ringed
      cam.projectTo(m.mid[s.at][0] + s.dx * m.R, m.mid[s.at][1] + s.dy * m.R, show[s.at].top * unit());
      const r = Math.max(4, size * 0.09);
      ctx.beginPath(); ctx.ellipse(cam.px, cam.py, r, r * flat, 0, 0, 7); ctx.fillStyle = "rgba(238,243,248,.95)"; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(24,20,18,.85)"; ctx.stroke();
      if (s.aim) ringAt(ctx, cam.px, cam.py, Math.max(9, size * 0.22), flat, true);
    }
    for (const s of spots) if (s.kind === "dot" && s.dx === undefined && !numbered.has(s.at)) { // a numbered hex is ringed round its number instead
      cam.projectTo(m.mid[s.at][0], m.mid[s.at][1], show[s.at].top * unit());
      const held = spots.some((x) => x.at === s.at && (x.kind === "unit" || x.kind === "tower" || x.kind === "army")), r = size * (held ? 0.62 : s.small ? 0.1 : reading.figures ? 0.24 : 0.15); // reading.figures (Fable): a step played on the map is lit large
      ctx.beginPath(); ctx.ellipse(cam.px, cam.py, r, r * flat, 0, 0, 7);
      if (held) { ctx.lineWidth = 5; ctx.strokeStyle = "rgba(24,20,18,.55)"; ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = "rgba(238,243,248,.95)"; ctx.stroke(); continue; }
      ctx.fillStyle = "rgba(238,243,248,.95)"; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(24,20,18,.8)"; ctx.stroke();
    }
    for (const s of spots) if (s.kind === "ring") {
      cam.projectTo(m.mid[s.at][0], m.mid[s.at][1], show[s.at].top * unit());
      ctx.beginPath(); ctx.ellipse(cam.px, cam.py, size * 0.7, size * 0.7 * flat, 0, 0, 7); ctx.fillStyle = s.aim ? "rgba(255,255,255,.25)" : "rgba(226,233,241,.28)"; ctx.fill();
      if (deskOn) { ringAt(ctx, cam.px, cam.py, size * 0.7, flat, true); continue; } // p76: the chosen place, the shared ring drawn heavy
      ctx.lineWidth = 4; ctx.strokeStyle = s.aim ? "#ffffff" : "#dfe6ee"; ctx.stroke(); if (s.aim) { ctx.lineWidth = 1.5; ctx.strokeStyle = "#1a1411"; ctx.stroke(); }
    }
    const stand = spots.filter((s) => s.kind === "tower" || s.kind === "unit" || s.kind === "army").map((s) => { cam.projectTo(m.mid[s.at][0], m.mid[s.at][1], show[s.at].top * unit()); return { s, x: cam.px, y: cam.py, k: cam.pk }; }).sort((a, b) => a.y - b.y);
    // reading hook (p10-reading): every plate (and, flat, every army) is placed first, so a crowded one moves aside, tied back to its piece
    const lay = new Map();
    for (const { s, x, y, k } of stand) {
      if (s.kind === "unit") continue;
      if (on) {
        const army = s.kind === "army", tall = army ? 0 : 1.5;
        cam.projectTo(m.mid[s.at][0], m.mid[s.at][1] + (army && s.seat >= 0 ? R3 * 0.52 : 0), show[s.at].top * unit() + tall * R3 * cam.s); // an army's number lies at its foot, toward the player; a hall's floats over its roof
        const r = Math.max(8.5, Math.min(15, R3 * cam.s * 0.3 * k)), py = cam.py - r * (tall ? 1.15 : 0);
        ctx.font = `700 ${Math.round(r * 1.12)}px system-ui,"Segoe UI",sans-serif`;
        const half = Math.max(r, ctx.measureText(String(s.count)).width / 2 + r * 0.38);
        lay.set(s, { x: cam.px, y: py, ax: cam.px, ay: py, rad: r, l: half, r: army && s.seat >= 0 ? r * 2.4 : half, t: r, b: r });
      } else if (s.kind === "army") { const r = Math.max(16, size * 0.52 * k); lay.set(s, { x, y, ax: x, ay: y, rad: r, l: r * 1.3, r: r * 1.55, t: r * 1.6, b: r * 0.75 }); }
    }
    const taken = lay.size ? spread([...lay].sort(([a], [b]) => (b.now ? 1 : 0) - (a.now ? 1 : 0) || (b.count || 0) - (a.count || 0)).map(([, v]) => v), cam.W, cam.H) : [];
    for (const p of lay.values()) if (p.moved) tie(ctx, p.ax, p.ay, p.x, p.y);
    // the lands' names, laid out after the plates: a name that would sit under a number moves just above or below it, or a little aside
    const sizes = deskSizes(deskOn), inked = [], px = Math.max(sizes.land, Math.min(30, size * 0.62)), font = `italic 600 ${px}px "Palatino Linotype",Palatino,Georgia,serif`;
    ctx.font = font;
    const named = labels.map((l) => { cam.projectTo(l.at[0], l.at[1], unit()); const w = ctx.measureText(l.text).width / 2 + 2, h = px * 0.6; return { l, it: { x: cam.px, y: cam.py, l: w, r: w, t: h, b: h, spots: [[0, 0], [0, -2.1 * h], [0, 2.1 * h], [-w * 0.6, 0], [w * 0.6, 0], [0, -3.6 * h], [0, 3.6 * h]] } }; });
    spread(named.map((n) => n.it), cam.W, cam.H, taken.concat(clear)); // world fill (p59): clear of the drawer, the ticker and the overview too
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    for (const { l, it } of named) { // names printed on the map
      ctx.font = font;
      if (!l.sea) { ctx.lineWidth = px * 0.22; ctx.strokeStyle = "rgba(252,245,222,.62)"; ctx.strokeText(l.text, it.x, it.y); }
      ctx.fillStyle = l.sea ? "rgba(244,236,210,.92)" : "rgba(40,26,18,.86)"; ctx.fillText(l.text, it.x, it.y);
      if (reading.places) inked.push({ x0: it.x - it.l, x1: it.x + it.r, y0: it.y - it.t, y1: it.y + it.b });
    }
    for (const { s, x, y, k } of stand) {
      if (on) { // the piece is a model: the page adds what must stay sharp, its number on a plate above it, and the owner's sign
        if (s.kind === "unit" && reading.figures) { const H = Math.max(36, size * (0.86 + s.rank * 0.12) * k), foot = y + size * 0.24 * flat; ctx.beginPath(); ctx.ellipse(x, foot, H * 0.4, H * 0.16, 0, 0, 7); ctx.fillStyle = "rgba(246,238,219,.92)"; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = "rgba(20,15,12,.85)"; ctx.stroke(); figure(s, x, foot, H); if (s.ready) flag(ctx, x + H * 0.06, foot - H * 1.0, Math.min(28, Math.max(18, H * 0.5)), "ready"); continue; } // reading.figures: units drawn as the Flat look draws them, larger, in every look
        if (s.kind === "unit") {
          if (s.now) { ctx.beginPath(); ctx.ellipse(x, y + size * 0.08 * flat, size * 0.36 * k, size * 0.36 * k * flat, 0, 0, 7); ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(238,243,248,.95)"; ctx.stroke(); }
          if (s.ready) { cam.projectTo(m.mid[s.at][0] + R3 * 0.16, m.mid[s.at][1] + R3 * 0.08, show[s.at].top * unit() + R3 * look3.scale * cam.s * (0.92 + s.rank * 0.05)); flag(ctx, cam.px, cam.py, Math.min(28, Math.max(18, size * 0.42 * k)), "ready"); } // reading hook (p10-reading)
          continue;
        }
        const p = lay.get(s), r = p.rad;
        plate(String(s.count), p.x, p.y, r, s.warn ? "#f2a08c" : s.seat < 0 ? "rgba(214,202,172,.94)" : s.now ? "#dfe8f3" : "#f6eedb");
        if (s.kind === "army" && s.seat >= 0) { emblem(ctx, icons[s.seat], p.x + r * 1.9, p.y, r * 0.9); ctx.lineWidth = 2.5; ctx.strokeStyle = "#1a1411"; ctx.stroke(); ctx.fillStyle = `rgb(${s.rgb})`; ctx.fill("evenodd"); }
        if (s.buy) { const fh = Math.min(28, Math.max(18, r * 2.1)); flag(ctx, p.x - p.l - fh * 0.7 - 3, p.y + r, fh, "buy"); } // reading hook (p10-reading)
        continue;
      }
      if (s.kind === "army") { const p = lay.get(s); army(s, p.x, p.y, p.rad); continue; }
      if (s.kind === "unit") { const H = Math.max(26, size * (0.6 + s.rank * 0.1) * k), foot = y + size * 0.2 * flat; figure(s, x, foot, H); if (s.ready) flag(ctx, x + H * 0.06, foot - H * 1.0, Math.min(28, Math.max(18, H * 0.5)), "ready"); continue; } // reading hook (p10-reading): ready flag
      const h = Math.max(36, size * 0.95 * k), foot = y + size * 0.22 * flat;
      ctx.beginPath(); ctx.ellipse(x + h * 0.1, foot, h * 0.4, h * 0.15, 0, 0, 7); ctx.fillStyle = "rgba(12,9,7,.42)"; ctx.fill();
      ctx.save(); ctx.translate(x, foot); ctx.scale(h, h);
      const g = ctx.createLinearGradient(-0.32, 0, 0.36, 0), c = s.rgb;
      g.addColorStop(0, `rgb(${c.map((v) => Math.min(255, Math.round(v * 1.45 + 24)))})`); g.addColorStop(1, `rgb(${c.map((v) => Math.round(v * 0.62))})`);
      tower(ctx); ctx.lineWidth = 3.4 / h; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(20,15,12,.95)"; ctx.stroke(); ctx.fillStyle = g; ctx.fill(); ctx.restore();
      const r = Math.max(10.5, h * 0.26), by = foot - h * 0.34;
      plate(String(s.count), x, by, r, s.warn ? "#f2a08c" : s.now ? "#dfe8f3" : "#f6eedb");
      if (s.buy) { const fh = Math.min(28, Math.max(18, r * 2.1)); ctx.font = `700 ${Math.round(r * 1.12)}px system-ui,"Segoe UI",sans-serif`; flag(ctx, x - Math.max(r, ctx.measureText(String(s.count)).width / 2 + r * 0.38) - fh * 0.7 - 3, by + r, fh, "buy"); } // reading hook (p10-reading)
    }
    if (reading.places) drawNames(ctx, cam, m, show, unit(), reading.places, taken.concat(inked, clear), hovering, new Map([...lay].map(([s, p]) => [s.at, p])), R3 * look3.scale * 0.95, sizes); // reading hook (p10-reading); p76: desktop sizes
    if (mark >= 0 && deskOn) hoverMark(flat, size, bold); // p76: the place under the pointer, and what would stand there
    if (point) arrow(...point);
  }

  const near = () => L.near / Math.max(cam.H, cam.W * 0.8);
  // layout hook (p12-layout): one camera policy for every table game (site/table.js gives the free part of the screen).
  // 1. Home (the opening view, the home button, the 0 key, a new size): the whole board, fitted to the free part of the screen.
  //    Where a place would then be under `least` pixels across (a phone), the view comes in until it is not, centred on `at`, your land.
  // 2. Your turn starts: come(at) glides to your land when it is out of the middle of the view; never at the whole-board view and
  //    never within HAND ms of your own pan, drag, wheel, pinch or zoom button. The motion layer follows a rival only when zoomed (ruling 154).
  // 3. A change of look keeps the view; a change of the panels' size keeps a zoomed view's middle; anything else stays where you put it.
  const HAND = 6000;
  let rest = 1, asked = {}, hand = -1e9, glide = null, apart = 0;
  /** How far apart neighbouring places are, in the board's own units: a hex across, or the usual gap between provinces' middles. */
  function spacing() {
    if (apart) return apart;
    if (!picture) return (apart = Math.sqrt(3) * m.R);
    const pts = m.mid.filter((p) => p && Number.isFinite(p[0])), step = Math.max(1, Math.floor(pts.length / 120)), gaps = [];
    for (let k = 0; k < pts.length; k += step) { let d = Infinity; for (const q of pts) { const e = Math.hypot(q[0] - pts[k][0], q[1] - pts[k][1]); if (e > 1e-6 && e < d) d = e; } if (d < Infinity) gaps.push(d); }
    gaps.sort((a, b) => a - b);
    return (apart = gaps[gaps.length >> 1] || m.R * 2);
  }
  function layout(free = {}) {
    const { least = 0, tall = false, fill = false, at = -1, phone, ...room } = (asked = free); // phone: the shell's word to a game's own board, not the camera's
    const kept = zoom > 1 && zoom !== rest ? [cam.cx, cam.cy] : null; // hook (Inch lane, p8): a view zoomed away from its opening keeps its middle when the panels change size
    cam.set({ W: host.clientWidth || 1, H: host.clientHeight || 1, left: 0, right: 0, top: 0, bottom: 0, ...room });
    cam.set({ tilt: leanOf(L), yaw: L.yaw, q: near() });
    cam.fit(ends, 14);
    base = cam.s; staged = false; home = [cam.cx, cam.cy];
    const was = rest, fx = cam.cx, fy = cam.cy, clamp = (z) => Math.max(1, Math.min(7, z));
    rest = 1;
    if (least > 0) { // measured on the screen as the tilt and the perspective draw it, at the far edge of the view, and tried again until it holds
      let z = clamp(least / (spacing() * cam.s));
      for (let k = 0; k < 3; k++) { cam.s = base * z; if (at >= 0 && at < m.mid.length) [cam.cx, cam.cy] = aim(at); const px = across(); if (!(px > 0)) break; z = clamp(z * least / px); }
      rest = z;
    } else if (tall) { const b = extent(); rest = clamp(Math.min(3, (cam.H - cam.top - cam.bottom) / Math.max(1, b.bottom - b.top))); } // a map of fine cells: as tall as the free part
    cam.s = base; cam.cx = fx; cam.cy = fy;
    if (fill && !deskOn) { const b = extent(); rest = Math.max(rest, clamp(fillZoom(cam.H - cam.top - cam.bottom - 8, b.bottom - b.top))); } // world fill (p59): a map much wider than its room fills its height, and pans
    zoomed(zoom === 1 || zoom === was ? rest : zoom);
    if (zoom === rest) centre(at); else if (kept) { cam.cx = kept[0]; cam.cy = kept[1]; }
    under.style.width = over.style.width = cam.W + "px";
    under.style.height = over.style.height = cam.H + "px";
    redraw();
  }
  /**
   * The tilt a look takes in the room it has: its own, or less, down to half, when the board is much wider than the room is tall,
   * so that a wide map stands up into the height it would leave empty (Concerto of Conquest' world at 1280 by 800). Changes the camera.
   */
  function leanOf(look) {
    const room = cam.H - cam.top - cam.bottom - 28, tall = (t) => { cam.set({ tilt: t, yaw: look.yaw, q: look.near / Math.max(cam.H, cam.W * 0.8) }); cam.fit(ends, 14); const b = extent(); return b.bottom - b.top; };
    if (!look.tilt || look.yaw || tall(look.tilt) >= room * 0.8) return look.tilt;
    let lo = look.tilt * 0.5, hi = look.tilt;
    if (tall(lo) < room * 0.9) return lo;
    for (let i = 0; i < 10; i++) { const t = (lo + hi) / 2; if (tall(t) >= room * 0.9) lo = t; else hi = t; }
    return lo;
  }
  /** How many pixels apart two neighbouring places are drawn at the far (top) edge of the free part, where they are smallest. */
  function across() {
    cam.unprojectTo(cam.left + (cam.W - cam.left - cam.right) / 2, cam.top, 0);
    const x = cam.ox, y = cam.oy, h = spacing() / 2;
    cam.projectTo(x - h, y, 0); const ax = cam.px, ay = cam.py; cam.projectTo(x + h, y, 0);
    return Math.hypot(cam.px - ax, cam.py - ay);
  }
  /** Where the whole board lies on the screen, at the camera as it is. */
  function extent() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of ends) { cam.projectTo(x, y, 0); x0 = Math.min(x0, cam.px); x1 = Math.max(x1, cam.px); y0 = Math.min(y0, cam.py); y1 = Math.max(y1, cam.py); }
    return { left: x0, right: x1, top: y0, bottom: y1 };
  }
  /** Where the camera's middle goes to put a cell in the middle of the free part of the screen, as far as the map's edges allow. */
  function aim(i) {
    const hw = (cam.W - cam.left - cam.right) / 2 / cam.s, hh = (cam.H - cam.top - cam.bottom) / 2 / cam.s / Math.max(0.3, cam.ct), keep = (v, h, n) => (n > 2 * h ? Math.max(h, Math.min(n - h, v)) : n / 2);
    return [keep(m.mid[i][0], hw, m.w), keep(m.mid[i][1], hh, m.h)];
  }
  /** shell hook (p8-shell): put a cell in the middle of the free part of the screen, as far as the map's edges allow, when zoomed in. */
  function centre(i) {
    if (!(i >= 0 && i < m.mid.length) || zoom <= 1) return;
    glide = null;
    [cam.cx, cam.cy] = aim(i); redraw();
  }
  /** layout hook (p12-layout): rule 2, the camera comes back to a cell (your land) at the start of your turn. True if it moves. */
  function come(i) {
    if (!(i >= 0 && i < m.mid.length) || zoom <= 1 || swing || performance.now() - hand < HAND) return false;
    cam.projectTo(m.mid[i][0], m.mid[i][1], show[i].top * unit());
    const w = cam.W - cam.left - cam.right, h = cam.H - cam.top - cam.bottom;
    if (Math.abs(cam.px - cam.mx) < w * 0.3 && Math.abs(cam.py - cam.my) < h * 0.3) return false; // in the comfortable middle already
    const to = aim(i);
    if (calm()) { glide = null; [cam.cx, cam.cy] = to; redraw(); return true; } // reduced motion: there at once, without travel
    glide = { t: performance.now(), from: [cam.cx, cam.cy], to }; redraw();
    return true;
  }
  /** The player's own hand on the map: it stops a glide, and holds off the next for a while. */
  const touched = () => { hand = performance.now(); glide = null; };
  /** A change of look puts back the zoom and middle it had (rule 3). */
  function restore(keep) { if (!keep) return; zoomed(keep.zoom); cam.cx = keep.cx; cam.cy = keep.cy; redraw(); }
  // Zoom with the wheel or two fingers, then drag. At the widest the whole board is in view.
  let base = 1, zoom = 1, dragged = false, home = null; // home: the middle of the whole board's view
  const fingers = new Map();
  function zoomed(z, sx = cam.mx, sy = cam.my) {
    z = Math.max(1, Math.min(7, z));
    if (z === 1) { if (zoom !== 1) { zoom = 1; cam.fit(ends, 14); base = cam.s; } redraw(); return; }
    const out = z < zoom, from = zoom;
    cam.unprojectTo(sx, sy, 0);
    const x = cam.ox, y = cam.oy;
    zoom = z;
    cam.s = base * z;
    cam.unprojectTo(sx, sy, 0);
    slide(x - cam.ox, y - cam.oy);
    if (out) settle(from);
  }
  /** Zooming out draws the view back toward the whole board's middle, all the way there at the widest, so the map never drifts off to one side. */
  function settle(from) {
    const k = from > 1 ? Math.max(0, Math.min(1, (zoom - 1) / (from - 1))) : 0; // the share of the way to the widest view still left
    if (!home) return;
    cam.cx = home[0] + (cam.cx - home[0]) * k; cam.cy = home[1] + (cam.cy - home[1]) * k;
    redraw();
  }
  function slide(dx, dy) { cam.cx = Math.max(0, Math.min(m.w, cam.cx + dx)); cam.cy = Math.max(0, Math.min(m.h, cam.cy + dy)); redraw(); }
  // world fill (p59): a filled map is kept on the table. The room's edges are found on the board (the tilt makes its far edge wider),
  // and the camera is moved back by what runs past the map's edges; a view wider than the map stays in its middle.
  let viewed = "", clear = []; // clear: parts of the screen the page keeps for itself, where no name is printed ({ x0, y0, x1, y1 })
  /** The board under the room's four edges, at their middles: [[left, right], [top, bottom]] in board units. */
  function spans() {
    const x0 = cam.left, x1 = cam.W - cam.right, y0 = cam.top, y1 = cam.H - cam.bottom, at = (x, y) => { cam.unprojectTo(x, y, 0); return [cam.ox, cam.oy]; };
    const l = at(x0, y0)[0], r = at(x1, y0)[0], t = at(cam.mx, y0)[1], b = at(cam.mx, y1)[1]; // the far edge is the widest
    return [[Math.min(l, at(x0, y1)[0]), Math.max(r, at(x1, y1)[0])], [t, b]];
  }
  function hold() {
    if (!asked.fill || zoom <= 1 || rest <= 1) return;
    for (let k = 0; k < 2; k++) {
      const [[l, r], [t, b]] = spans(), dx = holdSpan(l, r, m.w), dy = holdSpan(t, b, m.h);
      if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) return;
      cam.cx += dx; cam.cy += dy;
      if (glide) glide.to = [glide.to[0] + dx, glide.to[1] + dy];
    }
  }
  /** A gentle move by a share of the room (an arrow key, an edge button); reduced motion goes at once. Presses add up. */
  function stepView(fx, fy) {
    touched();
    if (zoom <= 1) return;
    const from = [cam.cx, cam.cy], to0 = glide?.to || from, w = (cam.W - cam.left - cam.right) / cam.s, h = (cam.H - cam.top - cam.bottom) / cam.s / Math.max(0.3, cam.ct);
    lookAt(to0[0] + fx * w, to0[1] + fy * h, 260);
  }
  /** Glide the middle of the room to a point on the board (the overview's click), or go there at once with reduced motion. */
  function lookAt(x, y, d = 420) {
    if (zoom <= 1) zoomed(rest > 1 ? rest : 1.4);
    glide = null;
    const from = [cam.cx, cam.cy];
    cam.cx = x; cam.cy = y; hold(); // where it may go
    const to = [cam.cx, cam.cy];
    if (calm()) { glide = null; redraw(); return; }
    cam.cx = from[0]; cam.cy = from[1];
    glide = { t: performance.now(), from, to, d }; redraw();
  }
  const spot = (e) => { const r = under.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  under.style.touchAction = "none";
  under.addEventListener("wheel", (e) => { e.preventDefault(); touched(); zoomed(zoom * Math.exp(-e.deltaY * 0.0016), ...spot(e)); }, { passive: false });
  under.addEventListener("pointerdown", (e) => { if (!fingers.size) dragged = false; fingers.set(e.pointerId, spot(e)); });
  addEventListener("pointerup", (e) => fingers.delete(e.pointerId));
  addEventListener("pointercancel", (e) => fingers.delete(e.pointerId));
  under.addEventListener("pointermove", (e) => {
    const was = fingers.get(e.pointerId), now = spot(e);
    if (!was) return;
    if (fingers.size === 2) {
      const other = [...fingers].find(([k]) => k !== e.pointerId)[1], d = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]) || 1;
      dragged = true; touched();
      zoomed((zoom * d(now)) / d(was), (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
    } else {
      if (!dragged && Math.hypot(now[0] - was[0], now[1] - was[1]) < 6) return; // a tap may wobble
      if (zoom === 1) return;
      dragged = true; touched();
      cam.unprojectTo(...was, 0);
      const x = cam.ox, y = cam.oy;
      cam.unprojectTo(...now, 0);
      slide(x - cam.ox, y - cam.oy);
    }
    fingers.set(e.pointerId, now);
  });
  const at = (e) => { const r = under.getBoundingClientRect(); return pick(cam, m, e.clientX - r.left, e.clientY - r.top, tops, unit(), L.rise ? most() : 0); };
  /** p84: where in hex i a pointer is, in hex radii from its middle (for a game whose places are corners and edges, reading.spots). */
  const inside = (e, i) => { if (i < 0) return null; const r = under.getBoundingClientRect(); cam.unprojectTo(e.clientX - r.left, e.clientY - r.top, show[i].top * unit()); return [(cam.ox - m.mid[i][0]) / m.R, (cam.oy - m.mid[i][1]) / m.R]; };
  under.addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; const i = at(e); if (i !== hovering || (reading.spots && i >= 0)) { hovering = i; const off = reading.spots ? inside(e, i) : null; listeners.hover.forEach((f) => f(i, off)); if (reading.places) redraw(); } }); // reading hook (p10-reading): the place under the pointer is named
  under.addEventListener("pointerleave", () => { if (hovering !== -1) { hovering = -1; listeners.hover.forEach((f) => f(-1)); if (reading.places) redraw(); } });
  under.addEventListener("click", (e) => { if (dragged) { dragged = false; return; } const i = at(e), off = inside(e, i); listeners.pick.forEach((f) => f(i, off)); });
  under.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    if (!alive) return; // a board put away on purpose also reports its graphics as lost
    alive = false;
    (listeners.lost || []).forEach((f) => f());
  });

  return {
    layout, get look() { return lookName; },
    /** Zoom and move without a wheel, a pinch or a drag: by a factor about the middle (0 shows the whole board), by a share of the board. */
    zoom(f) { touched(); zoomed(f ? zoom * f : rest); if (!f) centre(asked.at ?? -1); }, pan(dx, dy) { touched(); if (zoom > 1) slide((dx * m.w) / zoom, (dy * m.h) / zoom); }, on(what, f) { (listeners[what] ||= []).push(f); },
    centre, come, // layout hook (p12-layout): rule 2 of the camera policy; bounds, where the whole board lies on the screen now
    get bounds() { if (!swing) hold(); return extent(); },
    // world fill (p59): the whole map at once, a gentle move by a share of the room, a glide to a point, and what the view shows now
    whole() { touched(); glide = null; zoomed(1); },
    step: stepView, lookAt(x, y) { touched(); lookAt(x, y); }, goTo(i) { if (i >= 0 && i < m.mid.length) { touched(); lookAt(m.mid[i][0], m.mid[i][1]); } }, keepClear(list) { clear = list || []; redraw(); },
    view() {
      if (!swing) hold();
      const [xs, ys] = spans(), corner = (x, y) => { cam.unprojectTo(x, y, 0); return [cam.ox, cam.oy]; }, out = [];
      for (const [x, y] of [[0, 0], [m.w, 0], [m.w, m.h], [0, m.h]]) { cam.projectTo(x, y, 0); out.push([cam.px, cam.py]); }
      const x0 = cam.left, x1 = cam.W - cam.right, y0 = cam.top, y1 = cam.H - cam.bottom;
      return { zoom, rest, fill: !!asked.fill && rest > 1, w: m.w, h: m.h, room: [corner(x0, y0), corner(x1, y0), corner(x1, y1), corner(x0, y1)], map: out, can: zoom > 1 ? canMove(xs, ys, m.w, m.h) : { left: false, right: false, up: false, down: false } };
    },
    /** The whole map, small and flat, in each place's colour now (the overview in a corner). */
    overview(canvas) {
      const W = canvas.width, H = canvas.height, g = canvas.getContext("2d"), img = g.createImageData(W, H), d = img.data;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const id = m.ids[Math.min(m.h - 1, Math.floor(((y + 0.5) * m.h) / H)) * m.w + Math.min(m.w - 1, Math.floor(((x + 0.5) * m.w) / W))], c = id ? show[id - 1].to : null, k = (y * W + x) * 4;
        if (c) { d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255; }
      }
      g.putImageData(img, 0, 0);
    },
    setLook(name) { if (!LOOKS[name]) return; const a = { tilt: cam.tilt, yaw: cam.yaw, q: cam.q }, keep = zoom > 1 ? { zoom, cx: cam.cx, cy: cam.cy } : null; lookName = name; L = LOOKS[name]; glide = null; if (calm()) { layout(asked); restore(keep); for (const c of [under, over]) c.animate?.([{ opacity: 0.25 }, { opacity: 1 }], { duration: 180, easing: "ease-out" }); return; } const was = { tilt: cam.tilt, yaw: cam.yaw, q: cam.q, s: cam.s, cx: cam.cx, cy: cam.cy }, lean = leanOf(L); cam.set(was); swing = { t: performance.now(), a, keep, lean }; redraw(); }, // layout hook (p12-layout): keep, the view it had
    /** Seat patterns over owned land, so colour is never the only sign of whose it is. */
    patterns(on) { pat = !!on; redraw(); },
    /** "system" (the default) follows the system's reduced-motion wish, "reduced" and "full" override it. */
    motion(mode) { motion = mode === "reduced" || mode === "full" ? mode : "system"; redraw(); },
    setCursor(on) { under.style.cursor = on ? "pointer" : "default"; },
    /**
     * Show a position. owner[i] is a seat or -1. `order` lists cells that change first to last, so ink spreads.
     * Returns how long the change takes, in milliseconds.
     */
    /** p76: the desktop app's board pass on or off (the bridge may answer after the board is up). */
    setDesk(on) { if (deskOn === !!on) return; deskOn = !!on; mark = -1; ghost = null; rebuild(); staged = false; dirty = true; layout(asked); },
    /** p76: the place under the pointer that can be chosen (-1: none) and the piece that would stand there, or null. Desktop only. */
    hover(i, g = null) { if (!deskOn) i = -1; const same = i === mark && JSON.stringify(g) === JSON.stringify(ghost); if (same) return; mark = i; ghost = i >= 0 ? g : null; rebuild(); staged = false; redraw(); },
    show(owner, { pieces = [], order = [], quick = false, names = null, after = 0 } = {}) { // motion hook p12: after, ms the cells in `order` wait (the dice that take them land first)
      if (names) labels = names;
      const homes = new Set(pieces.filter((p) => p.kind === "tower").map((p) => p.at)), held = new Set(pieces.map((p) => p.at));
      const t = performance.now(), slow = !quick && !calm(), fade = !quick && !slow, step = Math.min(90, 900 / Math.max(1, order.length)), place = new Map(order.map((c, i) => [c, i]));
      let last = 0;
      owner.forEach((o, i) => {
        const c = show[i], to = o < 0 || rimmed() ? ground(i, styleName) : mix(seats[o], ground(i, styleName), rough[i] ? 0.1 : 0), tall = sea[i] ? 0.2 : (homes.has(i) ? 1.5 : o < 0 ? 0.75 : 1.2) + (c.kind === 7 && hills !== "mark" ? 0.3 : 0); // hills stand a little above the plain (p90: or lie flat, marked in ink)
        if (c.owner === o && c.topTo === tall) return;
        const wait = slow && place.has(i) ? place.get(i) * step + after : 0, long = slow ? 320 : fade ? 200 : 1; // reduced motion: all at once, a quick fade, no hop
        Object.assign(c, { from: c.rgb, to, topFrom: slow ? c.top : tall, topTo: tall, hop: slow ? 0.5 : 0, start: t + wait, ends: t + wait + long, soak: slow && o >= 0 && c.owner !== o });
        c.owner = o;
        last = Math.max(last, wait + long);
        marks[i] = o < 0 ? null : { seat: o, seen: 1, home: held.has(i) };
      });
      owner.forEach((o, i) => { if (marks[i]) marks[i].home = held.has(i); });
      // motion hook: a new position puts every piece where it stands; p12: except one still on its way (a person may move on while a fight is thrown), which takes its new count
      const now = performance.now(), away = (p) => holds.some((h) => h.list.some((x) => x.at === p.at && x.kind === p.kind));
      holds = holds.filter((h) => h.until > now);
      for (const h of holds) h.list = h.list.map((x) => pieces.find((p) => p.at === x.at && p.kind === x.kind)).filter(Boolean);
      spots = spots.filter((s) => s.kind === "dot" || s.kind === "ring").concat(pieces.filter((p) => !away(p)));
      mark = -1; ghost = null; hovering = -1; rebuild(); // p76: a new position clears the preview; the next move of the pointer asks again
      staged = false;
      until = t + last - (last > after ? after : 0); // p12: the wait itself is not drawn frame by frame
      if (after > 0 && last > after) setTimeout(redraw, after);
      dirty = true;
      redraw();
      return last;
    },
    /** Light up cells a move would take. */
    preview(list, { ring = -1, aim = -1, dots = [], arrow: to = null, pins = [] } = {}) { // p84: pins, corners and edges that can be chosen ({ at, dx, dy, aim })
      point = to;
      const on = new Set(list);
      show.forEach((c, i) => { c.glow = on.has(i) ? 1 : 0; });
      lit = list.length ? performance.now() : 0;
      spots = spots.filter((s) => s.kind !== "dot" && s.kind !== "ring").concat([...on, ...dots].map((c) => ({ kind: "dot", at: c, small: !on.has(c) })), ring >= 0 ? [{ kind: "ring", at: ring }] : [], aim >= 0 ? [{ kind: "ring", at: aim, aim: true }] : [], pins.map((x) => ({ kind: "dot", at: x.at, dx: x.dx, dy: x.dy, aim: !!x.aim })));
      dirty = true;
      redraw();
    },
    // motion hook (src/map/motion.js): a piece held back for `ms` (it is on its way), a point by a cell in pieces' own units with the size of a piece there, and a pan by screen pixels
    hold(cells, ms, kinds) { const list = spots.filter((x) => cells.includes(x.at) && kinds.includes(x.kind)); if (!list.length) return; spots = spots.filter((x) => !list.includes(x)); holds.push({ until: performance.now() + ms, list }); staged = false; redraw(); setTimeout(redraw, ms + 20); }, // p12: the timer brings it back
    release() { const t = performance.now(); for (const h of holds) h.until = Math.min(h.until, t); redraw(); }, // motion hook p12: every held piece back at once (a new fight replaces the last one's)
    place(i, dx = 0, dy = 0) { const k = m.R * grown(); cam.projectTo(m.mid[i][0] + dx * k, m.mid[i][1] + dy * k, show[i].top * unit()); return { x: cam.px, y: cam.py, r: k * cam.s * cam.pk }; },
    nudge(dx, dy) { if (zoom <= 1) return; cam.unprojectTo(cam.mx, cam.my, 0); const x = cam.ox, y = cam.oy; cam.unprojectTo(cam.mx + dx, cam.my + dy, 0); slide(x - cam.ox, y - cam.oy); },
    get zoomed() { return zoom > 1; }, get middle() { return { x: cam.mx, y: cam.my, w: cam.W - cam.left - cam.right, h: cam.H - cam.top - cam.bottom }; },
    screenOf(i) { if (!swing) hold(); cam.projectTo(m.mid[i][0], m.mid[i][1], show[i].top * unit()); return { x: cam.px, y: cam.py }; },
    destroy() { alive = false; painter.destroy(); under.remove(); over.remove(); },
    get solid() { return solid(); },
    /**
     * p122: a ship sails over the water for a moment, from a to b: each [x, y] on the picture, or a cell's index. ta, tb: the cells
     * whose height it puts out from and comes in at. Not with motion reduced, nor in Flat or without the mesh layer. Returns its ms.
     */
    sail({ a, b, ta = -1, tb = -1, rgb = null, ms = 1100, delay = 0, size = 1.15 }) {
      if (calm() || !solid()) return 0;
      const pt = (v, c) => { const i = typeof v === "number" ? v : c, xy = typeof v === "number" ? m.mid[v] : v; return xy ? [xy[0], xy[1], i >= 0 && show[i] ? show[i].top : 0.2] : null; };
      const from = pt(a, ta), to = pt(b, tb);
      if (!from || !to || sails.length > 5) return 0;
      if (look3.models.ship ?? "ship") fig.pick(look3.models.ship ?? "ship", 0, look3, true); // the era's sculpted ship is asked for now, so it is likely here by the next crossing
      sails.push({ a: from, b: to, t0: performance.now() + delay, ms, s: size * m.R * grown() * look3.scale, rgb });
      redraw();
      return delay + ms;
    },
    /** p122: the model pieces that wear this toss key tumble onto the table, unseen until delay ms, landing in ms on the faces they show. Not with motion reduced. */
    toss(key, { ms = 700, delay = 0 } = {}) {
      if (calm() || !solid()) return 0;
      tossed.set(key, { t0: performance.now() + delay, ms });
      staged = false; redraw();
      return delay + ms;
    },
    /** A style's pack of sculpted models, once fetched: they take the place of the code-made ones of the same names. */
    pack(buffer) { if (meshes) { pack = buffer; meshes.add(unpack(buffer, fine())); staged = false; redraw(); } },
    /** stacking hook: models of a game's own, made in code (src/map/stones.js); false when this board draws no models. */
    add(more) { if (!meshes) return false; meshes.add(more); staged = false; redraw(); return true; },
    get style() { return look3; }, get styleName() { return styleName; },
    /** Another style: the same board and pieces, in other materials. */
    setStyle(name) { if (!STYLES[name]) return; const kit = models(look3.kit, fine()); styleName = name; look3 = wear(name, light, pieces, game); show.forEach((c) => { c.owner = -2; }); /* a style may give a game's ground its own colours: every cell takes them at the next show */ if (meshes && models(look3.kit, fine()) !== kit) meshes.add(models(look3.kit, fine())); staged = false; dirty = true; redraw(); },
    /** styles hook: "day" or "lamp", the style's lighting for the page's Daylight or Lamplight. */
    setLight(v) { light = v === "lamp" ? "lamp" : "day"; look3 = wear(styleName, light, pieces, game); staged = false; dirty = true; redraw(); },
    /** skins hook: which pieces stand ("models", "tokens", or null for the style's own); looks only (src/map/style.js withPieces). */
    setPieces(p) { pieces = p === "models" || p === "tokens" ? p : null; look3 = wear(styleName, light, pieces, game); staged = false; dirty = true; redraw(); },
    /** p90: the seats' colours, changed at once with no ripple (a map mode): every owned cell takes its new colour now. */
    repaint(list) {
      seats = list;
      show.forEach((c, i) => { if (c.owner < 0) return; const to = rimmed() ? ground(i, styleName) : mix(seats[c.owner] || c.to, ground(i, styleName), rough[i] ? 0.1 : 0); if (c.start || c.ends) c.to = to; else c.rgb = c.from = c.to = to; });
      dirty = true; redraw();
    },
    /** p90: the live pip, a Map from cell to 1 (pale) or 2 (dark), or null for none; and the second marks by seat. */
    pips(map) { pipAt = map && map.size ? map : null; dirty = true; redraw(); },
    setMarks(list) { seatMarks = list; dirty = true; redraw(); },
    /** styles hook: the seats' colours have changed; owned land takes them at the next show. */
    recolour() { show.forEach((c) => { if (c.owner >= 0) c.owner = -2; }); },
    /** era hook: which era's sculpted pieces stand in 3D (a key of ERAS in figures.js); looks only. */
    setEra(e) { fig.era = e; staged = false; redraw(); },
    /** tier hook: "high" or "standard" (Flat is a look, chosen by the page). High is timed again from the top. */
    setTier(name) { const n = name === "high" ? TOP : 0; gaps = []; trial = n ? [] : null; if (n !== level) setLevel(n); else redraw(); },
    get tier() { return level ? "high" : "standard"; }, get level() { return level; },
  };
}
