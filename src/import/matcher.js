// SPDX-License-Identifier: AGPL-3.0-or-later
// The area matcher: which owner holds each of our provinces, judged by area. Plain code, no AI.
// Their regions and our provinces do not line up, so each of our provinces goes to the owner whose regions cover
// the largest share of it. A province split between owners goes to the largest, and the split is reported.
// Shares are counted, not measured: each province is sampled on a whole-number grid, and each sample point is
// tested against the regions with whole-number arithmetic only. The same input gives the same answer everywhere.
// It is slow on purpose for now: correct and repeatable first.

/** The flat map our provinces are drawn on (tools/provinces.py): Miller, 4000 units wide. */
export const PLANE = { width: 4000 };
/** Our plane from true longitude and latitude, in our map units (not rounded). */
export function miller(lon, lat) {
  const w = PLANE.width, l = Math.max(-89.9, Math.min(89.9, lat)) * Math.PI / 180;
  const y = 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * l));
  return [(lon + 180) / 360 * w, (2.3034125 - y) / (2 * Math.PI) * w];
}
/** True longitude and latitude from a point laid out on the Web Mercator plane, in metres. */
export function unmercator(x, y) {
  const R = 6378137;
  return [x / R * 180 / Math.PI, (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * 180 / Math.PI];
}

export const MATCH = {
  fine: 8, // grid units to one map unit: points are rounded to an eighth of a map unit
  samples: 400, // about this many sample points a province
  split: 25, // a second owner holding at least this share, in percent, makes the province disputed
  pass: 60, // a report card below this score says the map is too far from ours
};

const ring = (r) => Array.isArray(r) && r.length >= 3;
/** Every ring of a GeoJSON Polygon or MultiPolygon's coordinates, or a plain list of rings, flattened. Holes work by even-odd. */
export function ringsOf(coords) {
  if (!Array.isArray(coords) || !coords.length) return [];
  if (typeof coords[0]?.[0] === "number") return ring(coords) ? [coords] : []; // one ring
  if (typeof coords[0]?.[0]?.[0] === "number") return coords.filter(ring); // a polygon
  return coords.flatMap((p) => (Array.isArray(p) ? p.filter(ring) : [])); // a multipolygon
}

/** A shape on the grid: integer rings and their box. Points that cannot be read are skipped. */
function shape(rings, project) {
  const out = [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rings) {
    const pts = [];
    for (const p of r) {
      if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
      const q = project(p[0], p[1]);
      if (!q || !Number.isFinite(q[0]) || !Number.isFinite(q[1])) continue;
      const x = Math.round(q[0] * MATCH.fine), y = Math.round(q[1] * MATCH.fine);
      if (pts.length && pts[pts.length - 1][0] === x && pts[pts.length - 1][1] === y) continue;
      pts.push([x, y]);
      if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
    }
    if (pts.length >= 3) out.push(pts);
  }
  return out.length ? { rings: out, box: [x0, y0, x1, y1] } : null;
}

/** Whether a grid point is inside a shape, by even-odd crossings. Whole numbers only, so every machine agrees. */
function inside(s, px, py) {
  const [x0, y0, x1, y1] = s.box;
  if (px < x0 || px > x1 || py < y0 || py > y1) return false;
  let c = false;
  for (const r of s.rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i], [xj, yj] = r[j];
      if ((yi > py) === (yj > py)) continue;
      // px < xi + (py - yi) * (xj - xi) / (yj - yi), multiplied out with the sign of (yj - yi)
      const l = (px - xi) * (yj - yi), m = (py - yi) * (xj - xi);
      if (yj > yi ? l < m : l > m) c = !c;
    }
  }
  return c;
}

const overlaps = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
const before = (a, b) => (a < b ? -1 : a > b ? 1 : 0); // plain order, never the language's

/**
 * Match our provinces to their regions.
 * provinces: [{id, rings, country?}] in our plane (map units); regions: [{id?, owner, rings}] in their coordinates;
 * project(x, y) -> [x, y] in our plane (map units). Use `miller` for true lon/lat, or a composed one for laid-out maps.
 * isKnown(owner): whether an owner is a country we know. Options: {split, samples} override MATCH.
 * Returns {owners: {province: owner}, regions: {province: region id}, disputes: [{province, shares: [[owner, percent]]}],
 *   unmatched: [province], unknown: [owner], dropped: [owner], score, matched, split, provinces}.
 */
export function matchAreas(provinces, regions, project, isKnown = () => true, opts = {}) {
  const split = Number.isInteger(opts.split) ? opts.split : MATCH.split, want = Number.isInteger(opts.samples) ? opts.samples : MATCH.samples;
  const ours = (x, y) => [x, y];
  const theirs = [];
  for (const [i, r] of (Array.isArray(regions) ? regions : []).entries()) {
    if (!r || typeof r.owner !== "string" || !r.owner) continue;
    const s = shape(ringsOf(r.rings), project);
    if (s) theirs.push({ ...s, owner: r.owner, id: typeof r.id === "string" ? r.id : `#${i}` });
  }
  const owners = {}, where = {}, disputes = [], unmatched = [], held = new Set(), unknown = new Set();
  let total = 0, won = 0, matched = 0, splits = 0, count = 0;
  for (const p of Array.isArray(provinces) ? provinces : []) {
    if (!p || typeof p.id !== "string") continue;
    count++;
    const s = shape(ringsOf(p.rings), ours);
    if (!s) { unmatched.push(p.id); continue; }
    const [x0, y0, x1, y1] = s.box, near = theirs.filter((t) => overlaps(s.box, t.box));
    // a step so the province gets about `want` samples; the first point sits half a step in
    const area = (x1 - x0 + 1) * (y1 - y0 + 1), step = Math.max(1, Math.floor(Math.sqrt(area / want)));
    const byOwner = new Map(), byRegion = new Map();
    let here = 0;
    for (let y = y0 + (step >> 1); y <= y1; y += step) {
      for (let x = x0 + (step >> 1); x <= x1; x += step) {
        if (!inside(s, x, y)) continue;
        here++;
        // the first region (in file order) holding the point counts it once, so overlapping regions do not double it
        const t = near.find((r) => inside(r, x, y));
        if (!t) continue;
        byOwner.set(t.owner, (byOwner.get(t.owner) || 0) + 1);
        byRegion.set(t.id, (byRegion.get(t.id) || 0) + 1);
      }
    }
    if (!here) { // smaller than one step: its first point decides
      here = 1;
      const [x, y] = s.rings[0][0], t = near.find((r) => inside(r, x, y));
      if (t) { byOwner.set(t.owner, 1); byRegion.set(t.id, 1); }
    }
    total += here;
    // largest share first; equal shares go to the owner that sorts first, so ties never depend on order
    const ranked = [...byOwner].sort((a, b) => b[1] - a[1] || before(a[0], b[0]));
    if (!ranked.length) { unmatched.push(p.id); continue; }
    const [top, n] = ranked[0];
    owners[p.id] = top; held.add(top); won += n; matched++;
    where[p.id] = [...byRegion].sort((a, b) => b[1] - a[1] || before(a[0], b[0]))[0][0];
    if (!isKnown(top)) unknown.add(top);
    const pct = (k) => Math.floor((k * 100) / here);
    if (ranked.length > 1 && pct(ranked[1][1]) >= split) {
      splits++;
      disputes.push({ province: p.id, shares: ranked.filter(([, k], i) => !i || pct(k) >= split).map(([o, k]) => [o, pct(k)]) });
    }
  }
  const dropped = [...new Set(theirs.map((t) => t.owner))].filter((o) => !held.has(o)).sort(before);
  return { owners, regions: where, disputes, unmatched, unknown: [...unknown].sort(before), dropped, score: total ? Math.floor((won * 100) / total) : 0, matched, split: splits, provinces: count };
}
