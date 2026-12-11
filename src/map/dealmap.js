// SPDX-License-Identifier: AGPL-3.0-or-later
// Dealt colours on any graph of who borders whom: the deal Rhapsody of Realms made for its starts (src/map/inkmap.js), lifted out so
// Capo's countries can take it too (capo-improve 3.3). Looks only: nothing here is a rule, and nothing here is read by the rules.
//
// The most crowded are dealt first, while there is most choice; each takes the colour least like its neighbours already dealt.
// A pair that still looks alike gives the later one a second mark (1 to 6, a pattern its neighbours do not wear), so colour
// is never the only sign between two neighbours.

/** Two colours nearer than this (apartRGB) are told apart by a mark as well. */
export const LIKE = 110;

/** A colour from hue (degrees), saturation and lightness, as [r, g, b] 0 to 255. */
export function hsl(h, s, l) {
  const f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)];
}
/** How far apart two colours look, roughly (the "redmean" distance, 0 to about 765). */
export function apartRGB(a, b) {
  const r = (a[0] + b[0]) / 2, d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  return Math.sqrt((2 + r / 256) * d[0] * d[0] + 4 * d[1] * d[1] + (2 + (255 - r) / 256) * d[2] * d[2]);
}
/** A colour as #rrggbb. */
export const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
/**
 * A colour as [r, g, b] from the ways a game writes one: #rrggbb, #rgb, rgb(...) or hsl(...), or null when it is none of these.
 * A scenario's, a custom country's and a founded country's colours are #rrggbb; a map view's may be hsl().
 */
export function parseColour(text) {
  const s = String(text || "").trim().toLowerCase();
  let m;
  if ((m = /^#([0-9a-f]{6})$/.exec(s))) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  if ((m = /^#([0-9a-f]{3})$/.exec(s))) return [...m[1]].map((c) => parseInt(c + c, 16));
  if ((m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(s))) return [m[1], m[2], m[3]].map((v) => Math.max(0, Math.min(255, Math.round(+v))));
  if ((m = /^hsla?\(\s*(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/.exec(s))) return hsl((((+m[1]) % 360) + 360) % 360, Math.min(1, +m[2] / 100), Math.min(1, +m[3] / 100));
  return null;
}

/**
 * The deal. w: for each node, a Map from neighbour to weight (both ways). o.palette: the colours to deal, [[r, g, b], ...].
 * o.fixed: { node: [r, g, b] } colours that are their own; palette colours nearer than o.keep (150) to one are left out.
 * o.group(k): palette slots of one family (same group counts as alike); o.bias(k): a small preference; o.spread: how much a
 * colour already dealt costs again; o.hard: a near twin of a dealt neighbour is refused while any other colour is left.
 * Returns { rgb, mark, slot }: a colour for every node, a second mark (0 none, 1 to 6), and the palette slot (-1 for fixed).
 */
export function dealGraph(w, o) {
  const n = w.length, P = o.palette, group = o.group || ((k) => k), bias = o.bias || (() => 0), spread = o.spread ?? 0.3, fixed = o.fixed || {};
  const slot = Array(n).fill(-1), rgb = Array(n), mark = Array(n).fill(0);
  for (const [s, c] of Object.entries(fixed)) if (s < n) rgb[s] = c;
  const open = P.map((c, k) => k).filter((k) => Object.values(fixed).every((c) => apartRGB(P[k], c) > (o.keep ?? 150)));
  const like = (a, b) => { const d = apartRGB(a, b); return d < 90 ? 6 : d < 160 ? 2 : d < 240 ? 0.5 : 0; };
  const order = Array.from({ length: n }, (_, s) => s).filter((s) => !rgb[s]).sort((a, b) => w[b].size - w[a].size || a - b);
  const used = new Map();
  for (const s of order) {
    let best = -1, cost = Infinity;
    for (const k of open) {
      let c = 0;
      for (const [t, v] of w[s]) if (rgb[t]) c += v * (like(P[k], rgb[t]) + (slot[t] >= 0 && group(slot[t]) === group(k) ? 3 : 0)) + (o.hard && (apartRGB(P[k], rgb[t]) < LIKE || (slot[t] >= 0 && group(slot[t]) === group(k))) ? 1000 : 0);
      c += spread * (used.get(k) || 0) + bias(k);
      if (c < cost - 1e-9) { cost = c; best = k; }
    }
    slot[s] = best; rgb[s] = P[best]; used.set(best, (used.get(best) || 0) + 1);
  }
  for (let s = 0; s < n; s++) {
    if (slot[s] < 0) continue;
    const clash = [...w[s].keys()].some((t) => (t < s || slot[t] < 0) && (apartRGB(rgb[s], rgb[t]) < LIKE || (slot[t] >= 0 && group(slot[t]) === group(slot[s]))));
    if (!clash) continue;
    const taken = new Set([...w[s].keys()].map((t) => mark[t]));
    let k = 1 + (s % 6);
    for (let j = 0; j < 6 && taken.has(k); j++) k = 1 + (k % 6);
    mark[s] = k;
  }
  return { rgb, mark, slot };
}

// ---- Capo's countries ----
/** Capo's palette: ten hues in three lightnesses, gentle enough to lie over the lit land, the middle lightness first. */
export const COUNTRY_HUES = [8, 34, 58, 84, 128, 168, 196, 222, 262, 312], COUNTRY_STEPS = [0.46, 0.34, 0.6];
export const COUNTRY_PALETTE = COUNTRY_HUES.flatMap((h, i) => COUNTRY_STEPS.map((l) => hsl(h, 0.44 + (i % 2) * 0.06, l)));

const FAMILY = new Map(COUNTRY_PALETTE.map((c, k) => [String(c), Math.floor(k / 3)]));
/** Two country colours that read as one on the lit land: near by colour, or one hue of the palette in two lightnesses. */
export function alike(x, y) {
  const a = FAMILY.get(String(x)), b = FAMILY.get(String(y));
  return apartRGB(x, y) < LIKE || (a !== undefined && a === b);
}

/**
 * Countries dealt by a graph of who touches whom at the start: by land (weight 1, more for a long border) or across a narrow
 * sea (0.6). provinces: [{ id, country }]; land and sea: [[a, b, ...], ...] pairs of province ids; fixed: { code: [r, g, b] }.
 * Countries are dealt by how many neighbours they have, then by code, so the deal is the same on every machine.
 * Returns { colour: Map code -> [r, g, b], mark: Map code -> 0..6, near: Map code -> Set of codes }.
 */
export function dealCountries(provinces, land, sea = [], fixed = {}) {
  const of = new Map(provinces.map((p) => [p.id, p.country])), codes = [...new Set(provinces.map((p) => p.country))].sort(), at = new Map(codes.map((c, i) => [c, i]));
  const count = codes.map(() => new Map()), w = codes.map(() => new Map());
  const join = (a, b, v) => { const x = at.get(of.get(a)), y = at.get(of.get(b)); if (x === undefined || y === undefined || x === y) return; count[x].set(y, (count[x].get(y) || 0) + v); count[y].set(x, (count[y].get(x) || 0) + v); };
  for (const [a, b] of land) join(a, b, 1);
  for (const [a, b] of sea) join(a, b, 0.6);
  count.forEach((m, x) => m.forEach((v, y) => w[x].set(y, v >= 1 ? 1 + Math.min(1, Math.log2(v) / 4) : v)));
  const f = Object.fromEntries(Object.entries(fixed).filter(([c]) => at.has(c)).map(([c, rgb]) => [at.get(c), rgb]));
  const d = dealGraph(w, { palette: COUNTRY_PALETTE, fixed: f, group: (k) => Math.floor(k / 3), spread: 0.05, hard: true, keep: LIKE }); // one hue in two lightnesses still reads as one colour on the lit land
  return { colour: new Map(codes.map((c, i) => [c, d.rgb[i]])), mark: new Map(codes.map((c, i) => [c, d.mark[i]])), near: new Map(codes.map((c, i) => [c, new Set([...w[i].keys()].map((j) => codes[j]))])) };
}

/**
 * Second marks once land has changed hands: no country is recoloured mid-game, so where two like dealt colours (alike) have come to
 * touch, the later code of the pair wears a mark. touching: [[a, b], ...] owner pairs that meet; dealtOf(code): its dealt
 * colour, or null where it wears a colour of its own (a scenario's, or a map view's). start: codes marked at the deal.
 */
export function lateMarks(touching, dealtOf, start = []) {
  const out = new Set(start.filter((c) => dealtOf(c)));
  for (const [p, q] of touching) {
    const [a, b] = p < q ? [p, q] : [q, p], x = dealtOf(a), y = dealtOf(b);
    if (a !== b && x && y && alike(x, y)) out.add(b);
  }
  return out;
}
