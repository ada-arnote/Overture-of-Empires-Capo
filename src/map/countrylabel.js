// SPDX-License-Identifier: AGPL-3.0-or-later
// Where a country's name goes (capo-improve 3.1, option A): straight, in the middle of its largest body joined by land, so
// "Russia" is printed over Siberia, not in Chukotka, and the United States over the lower 48, not in Alaska.
// Pure, and the same on every machine; site/worldmap.js works it out again only when land changes hands.

/** The area of a province's outline rings, [[[x, y], ...], ...], in square map units. */
export function areaOf(poly) {
  let a = 0;
  for (const r of poly) { let s = 0; for (let i = 0; i < r.length; i++) { const [x, y] = r[i], [u, v] = r[(i + 1) % r.length]; s += x * v - u * y; } a += Math.abs(s) / 2; }
  return a;
}
/** Whether a point lies inside rings (even-odd, as the map fills them). */
export function inside(poly, x, y) {
  let k = false;
  for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [c, d] = r[j]; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) k = !k; }
  return k;
}

/**
 * The bodies of a country: its provinces grouped by land, largest first. ids: the provinces it holds; near(id): their land
 * neighbours; area(id): each one's area. Returns [{ ids, area }], ties by the first id, so the order is fixed.
 */
export function bodiesOf(ids, near, area) {
  const mine = new Set(ids), seen = new Set(), out = [];
  for (const id of [...mine].sort()) {
    if (seen.has(id)) continue;
    const body = [id]; seen.add(id);
    for (let i = 0; i < body.length; i++) for (const m of near(body[i]) || []) if (mine.has(m) && !seen.has(m)) { seen.add(m); body.push(m); }
    out.push({ ids: body, area: body.reduce((s, b) => s + area(b), 0) });
  }
  return out.sort((a, b) => b.area - a.area || (a.ids[0] < b.ids[0] ? -1 : 1));
}

/**
 * Where a country's name goes: the middle by area of its largest body (the provinces' label points, weighted by area). If that
 * point falls outside the body (a crescent, a ring round a sea), the label point of the body's province nearest to it.
 * info(id): { area, label: [x, y], poly? }. Returns { at: [x, y], area, total, ids } or null for a country with no land.
 */
export function nameSpot(ids, near, info) {
  if (!ids.length) return null;
  const bodies = bodiesOf(ids, near, (id) => info(id).area), body = bodies[0], total = bodies.reduce((s, b) => s + b.area, 0);
  let sx = 0, sy = 0, sw = 0;
  for (const id of body.ids) { const p = info(id), a = p.area || 1e-6; sx += p.label[0] * a; sy += p.label[1] * a; sw += a; }
  const x = sx / sw, y = sy / sw;
  if (body.ids.some((id) => info(id).poly && inside(info(id).poly, x, y))) return { at: [x, y], area: body.area, total, ids: body.ids };
  let best = null, bd = Infinity;
  for (const id of body.ids) { const [u, v] = info(id).label, d = (u - x) ** 2 + (v - y) ** 2; if (d < bd) { bd = d; best = [u, v]; } }
  return { at: best, area: body.area, total, ids: body.ids };
}
