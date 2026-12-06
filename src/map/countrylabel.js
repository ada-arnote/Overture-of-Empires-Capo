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

/**
 * The spine a country's name is written along (capo-improve 3.1, option B): a gentle curve through the middle of its largest
 * body, along that body's long axis. spot: what nameSpot() gave; info(id): { area, label }. Returns { at, angle, half, sag,
 * path } in map units: the name's middle, the axis's angle in radians (between -60 and 60 degrees, so it is never read
 * upside down), half the body's length along the axis, how far the ends bow from the middle (map units), and
 * seventeen points along the curve from one end to the other, left to right. A round body gets a straight, level spine.
 */
export function nameCurve(spot, info) {
  if (!spot) return null;
  const [ax, ay] = spot.at, pts = spot.ids.map((id) => { const p = info(id); return [p.label[0] - ax, p.label[1] - ay, Math.max(p.area || 0, 1e-6)]; });
  let w = 0, mx = 0, my = 0;
  for (const [x, y, a] of pts) { w += a; mx += x * a; my += y * a; }
  mx /= w; my /= w;
  let sxx = 0, syy = 0, sxy = 0;
  for (const [x, y, a] of pts) { sxx += a * (x - mx) ** 2; syy += a * (y - my) ** 2; sxy += a * (x - mx) * (y - my); }
  // the long axis, and how much longer it is than the short one
  const tr = sxx + syy, det = sxx * syy - sxy * sxy, gap = Math.sqrt(Math.max(0, (tr * tr) / 4 - det)), l1 = tr / 2 + gap, l2 = Math.max(1e-9, tr / 2 - gap);
  const long = Math.sqrt(l1 / l2);
  let angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  if (angle > Math.PI / 2) angle -= Math.PI; if (angle < -Math.PI / 2) angle += Math.PI;
  // a round body reads level; a long one follows its axis, but never steeper than sixty degrees
  const lean = Math.max(0, Math.min(1, (long - 1.3) / 0.9));
  angle = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, angle * lean));
  const ux = Math.cos(angle), uy = Math.sin(angle);
  // along the axis (t) and across it (v); the body's length is its weighted spread, so a stray island does not stretch it
  const tv = pts.map(([x, y, a]) => [x * ux + y * uy, -x * uy + y * ux, a]);
  let st = 0; for (const [t, , a] of tv) st += a * t * t;
  const sd = Math.sqrt(st / w), half = Math.max(Math.sqrt(spot.area) * 0.35, Math.min(sd * 1.9, Math.sqrt(spot.area) * 1.4));
  // v = c * t * t through the middle, fitted by weighted least squares; then held gentle
  let num = 0, den = 0;
  if (lean > 0 && tv.length > 2) for (const [t, v, a] of tv) { num += a * t * t * v; den += a * t ** 4; }
  let c = den > 0 ? (num / den) * lean : 0;
  const most = (0.22 * half) / (half * half);
  c = Math.max(-most, Math.min(most, c));
  const path = [];
  for (let i = 0; i <= 16; i++) { const t = -half + (2 * half * i) / 16, v = c * (t * t - (half * half) / 3); path.push([ax + t * ux - v * uy, ay + t * uy + v * ux]); }
  return { at: [ax, ay], angle, half, sag: c * half * half, path };
}

/**
 * Letters along a spine on the screen: where each one stands and how it turns. pts: the spine in screen points; widths: each
 * letter's width; spacing: extra room between letters. Returns [{ x, y, a }] for the middle of each letter, or null where the
 * spine is too short for the name (then it is printed straight).
 */
export function lettersAlong(pts, widths, spacing = 0) {
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = len[len.length - 1], need = widths.reduce((s, x) => s + x, 0) + spacing * Math.max(0, widths.length - 1);
  if (!(total > 0) || need > total) return null;
  const out = [];
  let d = (total - need) / 2, j = 1;
  for (const wd of widths) {
    const m = d + wd / 2;
    while (j < len.length - 1 && len[j] < m) j++;
    const a = pts[j - 1], b = pts[j], k = (m - len[j - 1]) / Math.max(1e-9, len[j] - len[j - 1]);
    out.push({ x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, a: Math.atan2(b[1] - a[1], b[0] - a[0]) });
    d += wd + spacing;
  }
  return out;
}
