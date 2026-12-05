// SPDX-License-Identifier: AGPL-3.0-or-later
// War on Capo's map, the parts that need no page (capo-improve 3.2, ruling 180): who stands where, the front lines between
// countries at war, the teeth that point at the side under pressure, and a turn's receipt told as a short list of moments.
// Looks only: nothing here is a rule, and no rule, save, link or replay reads it.
//
// The data shapes are story rules 13's (capo-improve 1.2, rules13-api.md 1): g.held = { province: { by, of, since, worth, map } }
// for land held and not owned (by: who holds it), and fronts with postures (hold 1, press 2, main effort 3) or weights, which
// site/game.js lends from fronts.js placeWeight. Older games have neither: then nothing is held, every front is plain, and the
// moments are told from today's facts (war, took, thrown back, peace).

/** Army weight by posture (capo-improve 1.2). */
export const POSTURE = { hold: 1, press: 2, main: 3, "main effort": 3 };
/** At most this many moments are told; the rest are counted ("and 5 more"). */
export const MOST = 8;

/** Land held and not owned: Map province -> holder. Reads g.held as the rules keep it ({ id: { by, of, since } }), or { id: [holder, month] } or { id: holder }. */
export function heldOf(g) {
  const out = new Map();
  for (const [id, v] of Object.entries(g?.held || {})) { const who = Array.isArray(v) ? v[0] : typeof v === "string" ? v : v?.by ?? v?.holder; if (typeof who === "string" && who) out.set(id, who); }
  return out;
}

const pairOf = (e) => (Array.isArray(e.sides) ? e.sides : e.pair ? String(e.pair).split("|") : e.war ? String(e.war).split("|") : [e.a, e.b]);
/**
 * Fronts with army weight on each side: [{ a, b, weight: { [a]: n, [b]: n } }], a before b. Reads g.fronts as a list of
 * { a, b } or { pair: "A|B" } or { sides: [A, B] }, each with weight: { A: n } or posture: { A: "press" }, or as an object
 * keyed "A|B". A side with no weight or posture is left out of weight (the generals decide, which the map does not guess).
 */
export function frontsOf(g) {
  const raw = g?.fronts, list = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? Object.entries(raw).map(([pair, v]) => ({ pair, ...(v || {}) })) : [];
  const out = new Map();
  for (const e of list) {
    if (!e || typeof e !== "object") continue;
    const [x, y] = pairOf(e);
    if (typeof x !== "string" || typeof y !== "string" || !x || !y || x === y) continue;
    const [a, b] = x < y ? [x, y] : [y, x], key = `${a}|${b}`, f = out.get(key) || { a, b, weight: {} };
    for (const c of [a, b]) {
      const w = Number(e.weight?.[c]), p = POSTURE[String(e.posture?.[c] || "").toLowerCase()];
      if (Number.isFinite(w) && w > 0) f.weight[c] = Math.max(f.weight[c] || 0, w); else if (p) f.weight[c] = Math.max(f.weight[c] || 0, p);
    }
    out.set(key, f);
  }
  return [...out.values()];
}

/** The side under pressure on a front: the one with less weight, or null when they are level or not known. */
export function pressed(front) {
  const wa = front?.weight?.[front.a], wb = front?.weight?.[front.b];
  if (!(wa > 0) || !(wb > 0) || wa === wb) return null;
  return wa < wb ? front.a : front.b;
}

/**
 * The front lines: where land held by two countries at war meets. world: the unpacked map (sides, neighbours);
 * holder(id): who stands there; wars: [[a, b], ...]. Returns Map "a|b" (a before b) -> { a, b, arcs: [arc numbers] }.
 */
export function frontArcs(world, holder, wars) {
  const at = new Set(), out = new Map();
  for (const [x, y] of wars || []) if (x && y && x !== y) { at.add(`${x}|${y}`); at.add(`${y}|${x}`); }
  if (!at.size) return out;
  world.sides.forEach((ids, k) => {
    if (ids.length !== 2) return;
    const p = holder(ids[0]), q = holder(ids[1]);
    if (!p || !q || p === q || !at.has(`${p}|${q}`)) return;
    const [a, b] = p < q ? [p, q] : [q, p], key = `${a}|${b}`;
    if (!out.has(key)) out.set(key, { a, b, arcs: [] });
    out.get(key).arcs.push(k);
  });
  return out;
}

/** Is a point inside a province's outline (its rings, even-odd)? */
export function inside(poly, x, y) {
  let hit = false;
  for (const ring of poly || []) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-12) + xi) hit = !hit;
  }
  return hit;
}

const lefts = new WeakMap();
/**
 * Which of an arc's two provinces lies to its left, walking its points in order (left: the normal (-dy, dx)). Worked out once
 * an arc, from a point just off its longest segment, and kept for the world.
 */
export function leftOf(world, k) {
  if (!lefts.has(world)) lefts.set(world, new Map());
  const memo = lefts.get(world);
  if (memo.has(k)) return memo.get(k);
  const pts = world.arcs[k], ids = world.sides[k];
  let best = 0, at = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (d > best) { best = d; at = i; } }
  let who = null;
  if (best > 0 && ids.length === 2) {
    const [x0, y0] = pts[at - 1], [x1, y1] = pts[at], mx = (x0 + x1) / 2, my = (y0 + y1) / 2, e = Math.min(best * 0.25, 0.05);
    const lx = mx - ((y1 - y0) / best) * e, ly = my + ((x1 - x0) / best) * e, p = world.provinces.get(ids[0]);
    who = inside(p?.poly, lx, ly) ? ids[0] : ids[1];
  }
  memo.set(k, who);
  return who;
}

/**
 * Teeth along a line, pointing to one side: small triangles every `gap` units, `size` long, with base `size`.
 * pts: [[x, y], ...]; left: true to point to the line's left ((-dy, dx)), false to its right. Returns [[x0, y0, x1, y1, tx, ty], ...]:
 * the base's two ends and the tip.
 */
export function teeth(pts, { gap, size, left = true }) {
  const out = [], s = left ? 1 : -1;
  if (!(gap > 0) || !(size > 0) || !pts || pts.length < 2) return out;
  let walked = 0, total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  if (total < size) return out;
  let next = (total % gap) / 2 + Math.min(gap, total) / 2; // the teeth sit in the middle of the line, not crowded at one end
  if (next > total) next = total / 2;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], d = Math.hypot(x1 - x0, y1 - y0);
    if (!d) continue;
    const ux = (x1 - x0) / d, uy = (y1 - y0) / d;
    while (next <= walked + d) {
      const t = next - walked, x = x0 + ux * t, y = y0 + uy * t, h = size / 2;
      out.push([x - ux * h, y - uy * h, x + ux * h, y + uy * h, x - uy * size * s, y + ux * size * s]);
      next += gap;
    }
    walked += d;
  }
  return out;
}

/**
 * A turn's receipt told as moments, in its own order (capo-improve 3.2):
 *   war     { a, b }              war declared: a pulse along the border
 *   call    { who, side, foe }    a partner answers a call: a block arrives at the front
 *   taken   { by, from, at }      a push that takes a province: a block travels to it, a ring, then the hatching of held land
 *   back    { by, at }            a push thrown back: the block goes and returns
 *   gave    { by, from, at }      land handed over by agreement or a rising: a ring
 *   peace   { a, b }              pennants
 *   home    { a, b, ids, from }   held land sweeps back to its owner at peace (ruling 180 (4)); from: { id: who held it }
 *   treaty  { a, b }              a line drawn between two capitals
 * before: Map province -> holder (heldOf) as the turn began; stands(id): who stands there now (its holder, else its owner).
 * Together they find the land a peace sends home. At most `most` moments; `more` counts the rest.
 */
export function moments(receipt, { before = new Map(), stands = () => null, most = MOST } = {}) {
  const list = [], standing = new Map(before); // who stands on held land as the turn is told: a province taken this turn and sent home at its peace goes too
  for (const x of receipt || []) {
    const f = Array.isArray(x?.fact) ? x.fact : [];
    if (f[0] === "war" && x.ally) list.push({ kind: "call", who: f[1], side: x.ally[2] || "", foe: f[2] });
    else if (f[0] === "war") list.push({ kind: "war", a: f[1], b: f[2] });
    else if (x?.at && (f[0] === "took" || f[0] === "held")) { list.push({ kind: "taken", by: f[1], from: f[2], at: x.at }); standing.set(x.at, f[1]); }
    else if (x?.at && x.check?.band === "failed") list.push({ kind: "back", by: x.country, at: x.at });
    else if (f[0] === "gave" && x.land) list.push({ kind: "gave", by: f[2], from: f[1], at: x.land });
    else if (f[0] === "peace") {
      const [, a, b] = f, ids = [...standing].filter(([id, who]) => (who === a || who === b) && stands(id) !== who).map(([id]) => id).sort();
      const from = Object.fromEntries(ids.map((id) => [id, standing.get(id)]));
      for (const id of ids) standing.delete(id);
      list.push({ kind: "peace", a, b });
      if (ids.length) list.push({ kind: "home", a, b, ids, from });
    } else if (f[0] === "treaty" || f[0] === "pact") list.push({ kind: "treaty", a: f[1], b: f[2] });
  }
  return { list: list.slice(0, most), more: Math.max(0, list.length - most) };
}
