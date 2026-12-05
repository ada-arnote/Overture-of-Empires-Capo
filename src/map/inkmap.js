// SPDX-License-Identifier: AGPL-3.0-or-later
// An Inch of Ink, a page you can read (ruling 174, phase C): the sums behind the map's colours, its modes and its live glyph.
// Looks only: nothing here is a rule, and nothing here is read by the rules or the bots. Node can test it; site/inchmap.js uses it.
//
// Colours are dealt, not taken by seat number (folio PHA-06, PHA-07): eight hues, each in three lightnesses, dealt by a graph of
// who starts near whom, so that neighbours never wear the same hue when it can be helped. A nation that still shares its hue with
// a near neighbour also wears a second mark (one of the six seat patterns), so colour is never the only sign between them.

/** The eight hues, as degrees round the wheel, picked to stay apart on paper and on the sea, and the three lightnesses. */
export const HUES = [4, 28, 48, 92, 150, 196, 232, 290], STEPS = [0.56, 0.42, 0.7], SAT = 0.58;
/** How many near starts count as neighbours of a nation's start, at most, and how far apart (in cells) still counts. */
export const NEAR = 6, REACH = 30;
/** Two colours nearer than this (apartRGB) are told apart by a mark as well, as are two lightnesses of one hue. */
export const LIKE = 110;

/** A colour from hue (degrees), saturation and lightness, as [r, g, b] 0 to 255. */
export function hsl(h, s, l) {
  const f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)];
}
/** The 24 colours of the deal: hue by hue, each in its three lightnesses (the middle one first). */
export const PALETTE = HUES.flatMap((h) => STEPS.map((l) => hsl(h, SAT, l)));
/** How far apart two colours look, roughly (the "redmean" distance, 0 to about 765). */
export function apartRGB(a, b) {
  const r = (a[0] + b[0]) / 2, d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  return Math.sqrt((2 + r / 256) * d[0] * d[0] + 4 * d[1] * d[1] + (2 + (255 - r) / 256) * d[2] * d[2]);
}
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
  const n = starts.length, near = neighbours(starts, apart), hue = Array(n).fill(-1), rgb = Array(n), mark = Array(n).fill(0);
  // symmetric weights: nearer counts more, and a pair either side names counts once
  const w = Array.from({ length: n }, () => new Map());
  near.forEach((list, s) => list.forEach(([t, d], k) => { const v = 1 / (1 + k) + 4 / (4 + d); w[s].set(t, Math.max(w[s].get(t) || 0, v)); w[t].set(s, Math.max(w[t].get(s) || 0, v)); }));
  for (const [s, c] of Object.entries(fixed)) if (s < n) rgb[s] = c;
  // the palette, less the colours too like a fixed one: those are yours alone
  const open = PALETTE.map((c, k) => k).filter((k) => Object.values(fixed).every((c) => apartRGB(PALETTE[k], c) > 150));
  const like = (a, b) => { const d = apartRGB(a, b); return d < 90 ? 6 : d < 160 ? 2 : d < 240 ? 0.5 : 0; };
  // the most crowded first, so the hard places choose while there is most choice
  const order = Array.from({ length: n }, (_, s) => s).filter((s) => !rgb[s]).sort((a, b) => w[b].size - w[a].size || a - b);
  const used = new Map();
  for (const s of order) {
    let best = -1, cost = Infinity;
    for (const k of open) {
      let c = 0;
      for (const [t, v] of w[s]) if (rgb[t]) c += v * (like(PALETTE[k], rgb[t]) + (hue[t] >= 0 && Math.floor(hue[t] / 3) === Math.floor(k / 3) ? 3 : 0));
      c += 0.3 * (used.get(k) || 0) + (k % 3 ? 0.01 : 0); // spread the palette over the page, the middle lightness first
      if (c < cost - 1e-9) { cost = c; best = k; }
    }
    hue[s] = best; rgb[s] = PALETTE[best]; used.set(best, (used.get(best) || 0) + 1);
  }
  // a second mark where a near neighbour still looks alike: the later seat of the pair wears it, a pattern its neighbours do not
  for (let s = 0; s < n; s++) {
    if (hue[s] < 0) continue;
    const clash = [...w[s].keys()].some((t) => (t < s || hue[t] < 0) && (apartRGB(rgb[s], rgb[t]) < LIKE || (hue[t] >= 0 && Math.floor(hue[t] / 3) === Math.floor(hue[s] / 3))));
    if (!clash) continue;
    const taken = new Set([...w[s].keys()].map((t) => mark[t]));
    let k = 1 + (s % 6);
    for (let j = 0; j < 6 && taken.has(k); j++) k = 1 + (k % 6);
    mark[s] = k;
  }
  return { rgb, mark, hue };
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
