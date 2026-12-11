// SPDX-License-Identifier: AGPL-3.0-or-later
// Outlines that cross or touch themselves, made into simple loops. The land's triangles come from ear clipping (kit.js ears),
// which only holds for a simple outline; the real world's rings, once their corners are rounded, cross themselves here and
// there (Greenland's coast most of all), and a crossed ring clipped as it stands leaves grey wedges and gaps.

const key = (p) => p[0] + "," + p[1];
const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/** The ring with a shared point put into both of any two sides that cross. Returns a new ring of the same shape. */
function cut(ring) {
  const n = ring.length;
  if (n < 4) return ring;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of ring) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  const cols = Math.max(1, Math.min(256, Math.round(Math.sqrt(n)))), w = (x1 - x0) / cols || 1, h = (y1 - y0) / cols || 1;
  const cell = (v, o, s) => Math.max(0, Math.min(cols - 1, Math.floor((v - o) / s)));
  const grid = Array.from({ length: cols * cols }, () => []);
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    const cx0 = cell(Math.min(a[0], b[0]), x0, w), cx1 = cell(Math.max(a[0], b[0]), x0, w), cy0 = cell(Math.min(a[1], b[1]), y0, h), cy1 = cell(Math.max(a[1], b[1]), y0, h);
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) grid[cy * cols + cx].push(i);
  }
  const ins = new Map(), seen = new Int32Array(n).fill(-1);
  const add = (i, t, pt) => { if (!ins.has(i)) ins.set(i, []); ins.get(i).push([t, pt]); };
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    const cx0 = cell(Math.min(a[0], b[0]), x0, w), cx1 = cell(Math.max(a[0], b[0]), x0, w), cy0 = cell(Math.min(a[1], b[1]), y0, h), cy1 = cell(Math.max(a[1], b[1]), y0, h);
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) for (const j of grid[cy * cols + cx]) {
      if (j <= i + 1 || (i === 0 && j === n - 1) || seen[j] === i) continue;
      seen[j] = i;
      const c = ring[j], d = ring[(j + 1) % n];
      const o1 = turn(a, b, c), o2 = turn(a, b, d), o3 = turn(c, d, a), o4 = turn(c, d, b);
      if (!(o1 * o2 < 0 && o3 * o4 < 0)) continue;
      const t = o3 / (o3 - o4), u = o1 / (o1 - o2), pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      add(i, t, pt); add(j, u, pt);
    }
  }
  if (!ins.size) return ring;
  const out = [];
  for (let i = 0; i < n; i++) { out.push(ring[i]); const l = ins.get(i); if (l) for (const [, pt] of l.sort((p, q) => p[0] - q[0])) out.push(pt); }
  return out;
}

/** The simple loops a ring is made of: each place it crosses or touches itself closes one loop off. A simple ring comes back as it is. */
export function loops(ring) {
  const pts = cut(ring), out = [], stack = [], at = new Map();
  for (const p of pts) {
    const k = key(p), s = at.get(k);
    if (s === undefined) { at.set(k, stack.length); stack.push(p); continue; }
    const loop = stack.slice(s);
    for (let i = s + 1; i < stack.length; i++) at.delete(key(stack[i]));
    stack.length = s + 1;
    if (loop.length > 2) out.push(loop);
  }
  if (stack.length > 2) out.push(stack);
  return out;
}
