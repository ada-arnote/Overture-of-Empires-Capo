// SPDX-License-Identifier: AGPL-3.0-or-later
// World fill (p59): a map much wider than its room opens as tall as the room, on your own land, and pans. The sums are here, so
// Node can test them; src/map/board.js and site/table.js use them.

// p76: the desktop board pass (docs/plans/unified-ui.md 11). Looks only, and only in the desktop app.
/** Where a hex's number sits when a building stands on it (Pastorale of Plenty): toward the front left, a little smaller, as
 *  [dx, dy, size] in cell radii; and where the building's foot is, toward the right, so neither covers the other. */
export const DISC = [-0.36, 0.2, 0.8], HOUSE = [0.4, 0.36];
/** Text sizes on the map in pixels: the lands' names and the places' names at their smallest, and how much wider than its place a
 *  place's name may be. At desktop sizes nothing is under 13 px (the cold review found 11 px names at the whole map). */
export const deskSizes = (desk) => (desk ? { land: 15, place: 13, room: 1.5 } : { land: 11, place: 10.5, room: 1.25 });

/** The tile game's frame on the desktop: the laid tiles [[x, y, ...], ...] and the ring of places round them, with a little table,
 *  as [x0, y0, x1, y1] in cells. The camera fits it as the countryside grows. */
export function tileFrame(laid, hem = 0.2) {
  const xs = laid.map((t) => t[0]), ys = laid.map((t) => t[1]);
  return [Math.min(...xs) - 1 - hem, Math.min(...ys) - 1 - hem, Math.max(...xs) + 2 + hem, Math.max(...ys) + 2 + hem];
}

/** The opening zoom for a map that leaves the room's height empty: as tall as the room, at most `most`. 1 (the whole map) when it would gain under `least`. */
export function fillZoom(room, drawn, { least = 1.3, most = 3 } = {}) {
  const k = room / Math.max(1, drawn);
  return k >= least ? Math.min(most, k) : 1;
}

/**
 * How far to move a view that shows lo..hi (board units, on one axis) so it stays on a map 0..n: none while it is inside, back to
 * the edge when it runs past one, and to the middle when the view is wider than the map.
 */
export function holdSpan(lo, hi, n) {
  if (hi - lo >= n) return n / 2 - (lo + hi) / 2;
  if (lo < 0) return -lo;
  if (hi > n) return n - hi;
  return 0;
}

/** Which ways a view lo..hi on each axis can still move on the map (a little slack, so a view at the edge does not offer to move). */
export function canMove([x0, x1], [y0, y1], w, h, slack = 0.5) {
  return { left: x0 > slack && x1 - x0 < w, right: x1 < w - slack && x1 - x0 < w, up: y0 > slack && y1 - y0 < h, down: y1 < h - slack && y1 - y0 < h };
}

/**
 * Where an edge marker stands for a point off the room: on the room's edge, `inset` inside it, on the line from the room's middle
 * toward the point, with the angle it points. null when the point is in the room.
 */
export function edgeSpot(x, y, room, inset = 22) {
  const { left, top, right, bottom } = room; // the room as screen edges
  if (x >= left && x <= right && y >= top && y <= bottom) return null;
  const cx = (left + right) / 2, cy = (top + bottom) / 2, dx = x - cx, dy = y - cy;
  const hw = Math.max(1, (right - left) / 2 - inset), hh = Math.max(1, (bottom - top) / 2 - inset);
  const k = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  return { x: cx + dx * k, y: cy + dy * k, angle: Math.atan2(dy, dx) };
}

/** The overview's size: the map's shape, as wide as `wide` unless that makes it taller than `high`. */
export function miniSize(w, h, wide, high) {
  const k = Math.min(wide / w, high / h);
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

/** The area of a polygon ([x, y] points) inside a rectangle { left, top, right, bottom } (screen edges), by clipping it to each side. */
export function clippedArea(poly, r) {
  let pts = poly;
  const sides = [[(p) => p[0] - r.left, 0, r.left], [(p) => r.right - p[0], 0, r.right], [(p) => p[1] - r.top, 1, r.top], [(p) => r.bottom - p[1], 1, r.bottom]];
  for (const [inside, axis, at] of sides) {
    const out = [];
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length], a = inside(p) >= 0, b = inside(q) >= 0;
      if (a) out.push(p);
      if (a !== b) { const t = (at - p[axis]) / (q[axis] - p[axis]), c = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; c[axis] = at; out.push(c); }
    });
    pts = out;
    if (!pts.length) return 0;
  }
  let a = 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; });
  return Math.abs(a) / 2;
}

/** How much of a window of w by h the drawn map (its outline on the screen) covers inside the board's room, from 0 to 1. */
export function drawnShare(poly, room, w, h) {
  return clippedArea(poly, { left: room.left, top: room.top, right: w - room.right, bottom: h - room.bottom }) / (w * h);
}
