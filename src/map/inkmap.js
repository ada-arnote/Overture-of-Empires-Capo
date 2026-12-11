// SPDX-License-Identifier: AGPL-3.0-or-later
// Rhapsody of Realms, a page you can read (ruling 174, phase C): the sums behind the map's colours, its modes and its live glyph.
// Looks only: nothing here is a rule, and nothing here is read by the rules or the bots. Node can test it; site/inchmap.js uses it.
//
// Colours are dealt, not taken by seat number (folio PHA-06, PHA-07): eight hues, each in three lightnesses, dealt by a graph of
// who starts near whom, so that neighbours never wear the same hue when it can be helped. A nation that still shares its hue with
// a near neighbour also wears a second mark (one of the six seat patterns), so colour is never the only sign between them.
// The deal itself is src/map/dealmap.js, shared with Capo's countries.
import { LIKE, apartRGB, dealGraph, hsl } from "./dealmap.js";

/** The eight hues, as degrees round the wheel, picked to stay apart on paper and on the sea, and the three lightnesses. */
export const HUES = [4, 28, 48, 92, 150, 196, 232, 290], STEPS = [0.56, 0.42, 0.7], SAT = 0.58;
/** How many near starts count as neighbours of a nation's start, at most, and how far apart (in cells) still counts. */
export const NEAR = 6, REACH = 30;
/** Two colours nearer than this (apartRGB) are told apart by a mark as well, as are two lightnesses of one hue (src/map/dealmap.js). */
export { LIKE, apartRGB, hsl } from "./dealmap.js";

/** The 24 colours of the deal: hue by hue, each in its three lightnesses (the middle one first). */
export const PALETTE = HUES.flatMap((h) => STEPS.map((l) => hsl(h, SAT, l)));
/** The hue of a colour, in degrees. */
export function hueOf([r, g, b]) {
  const x = Math.max(r, g, b), d = x - Math.min(r, g, b) || 1;
  return ((x === r ? (g - b) / d + 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60) % 360;
}

/**
 * Who starts near whom: for each start, up to NEAR other starts within REACH cells, nearest first, as [[seat, cells apart], ...].
 * starts: a cell for each seat (-1 for none); apart(i, j): cells between two cells.
 */
export function neighbours(starts, apart, near = NEAR, reach = REACH) {
  return starts.map((a, s) => (a < 0 ? [] : starts.flatMap((b, t) => (t === s || b < 0 ? [] : [[t, apart(a, b)]])).filter(([, d]) => d <= reach).sort((x, y) => x[1] - y[1] || x[0] - y[0]).slice(0, near)));
}

/**
 * The deal. starts and apart as for neighbours; fixed: seats whose colour is their own (you, and a second person), as
 * { seat: [r, g, b] }. Returns { rgb, mark, hue }: a colour for every seat, a second mark for every seat (0 none, 1 to 6 one of the
 * six seat patterns), and the slot of the palette each seat was dealt (-1 for a fixed seat). The same starts always deal the same.
 */
export function dealColours(starts, apart, fixed = {}) {
  const n = starts.length, near = neighbours(starts, apart);
  // symmetric weights: nearer counts more, and a pair either side names counts once
  const w = Array.from({ length: n }, () => new Map());
  near.forEach((list, s) => list.forEach(([t, d], k) => { const v = 1 / (1 + k) + 4 / (4 + d); w[s].set(t, Math.max(w[s].get(t) || 0, v)); w[t].set(s, Math.max(w[t].get(s) || 0, v)); }));
  // the palette, less the colours too like a fixed one (those are yours alone); hues dealt as families, the middle lightness first
  const { rgb, mark, slot } = dealGraph(w, { palette: PALETTE, fixed, group: (k) => Math.floor(k / 3), bias: (k) => (k % 3 ? 0.01 : 0) });
  return { rgb, mark, hue: slot };
}

// ---- map modes and the live glyph (folio PHA-04, PHA-05; lane 6's scheme C) ----
/** The map's modes: the owners, as dealt; and the Blade, the whole map as a heat of each nation's strength for its land. */
export const MODES = [
  { id: "owners", name: "Nations", key: "Each nation in its own colour." },
  { id: "blade", name: "Blade", key: "Strength for the land held: pale is soft to take, deep is hard." },
];
/** The Blade's ramp: pale (soft) to deep (hard). */
export const BLADE = [[242, 228, 206], [226, 170, 132], [196, 96, 70], [128, 32, 34]];
/** A point on the Blade's ramp, t from 0 to 1. */
export function bladeAt(t) {
  const x = Math.max(0, Math.min(1, t)) * (BLADE.length - 1), k = Math.min(BLADE.length - 2, Math.floor(x)), f = x - k;
  return BLADE[k].map((v, i) => Math.round(v + (BLADE[k + 1][i] - v) * f));
}
/** Each nation's strength for its land, on the Blade's ramp: 0 is one strength a cell or less, 1 is forty or more. */
export function bladeOf(troops, land) {
  return troops.map((t, s) => (land[s] > 0 ? Math.max(0, Math.min(1, Math.log2(Math.max(1, t / land[s])) / Math.log2(40))) : 0));
}
/**
 * The live glyph: one pip on a cell where the Blade is winning there now. 1 (pale): yours is taking it; 2 (dark): someone's is
 * taking yours. attacks: [{ by, to }]; owner by cell; near: the cells beside each cell; h: your seat; none: the empty owner.
 * Returns a Map from cell to 1 or 2.
 */
export function pipsOf(attacks, owner, near, h, none = -1) {
  const out = new Map(), mine = attacks.filter((a) => a.by === h && a.to !== none), on = attacks.filter((a) => a.to === h);
  if (!mine.length && !on.length) return out;
  const want = new Set(mine.map((a) => a.to)), from = new Set(on.map((a) => a.by));
  for (let i = 0; i < owner.length; i++) {
    const o = owner[i];
    if (want.has(o) && near[i].some((m) => owner[m] === h)) out.set(i, 1);
    else if (o === h && from.size && near[i].some((m) => from.has(owner[m]))) out.set(i, 2);
  }
  return out;
}
