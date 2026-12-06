// SPDX-License-Identifier: AGPL-3.0-or-later
// The detail of an invented world (capo-improve 3.4): relief, cover, rivers and towns, made from the grid the generator
// worked the world out on (makeWorld(...).grid), not from noise picked by a number. Whole-number maths and fixed orders, so
// one world gives the same detail on every machine. Looks and story flavour only: no rule reads any of it, and the world's
// shapes, names and save data are untouched. A world made by generator version 1 has no detail: it keeps its old look.
//   relief: the heights, raised by each province's terrain word, with every hollow filled so that water always finds the sea
//   cover:  what grows, a class a cell, in the classes maps/cover.webp uses
//   rivers: traced downhill from where the most rain gathers, to the sea or an inland sea, ranked by what flows into them
//   towns:  one to three a province, at the best sites (a coast, a river, low and open ground); the capital at a country's home

/** This detail's own version, beside the generator's: a change that would draw a world differently raises it. */
export const DETAIL = 1;

// how far each terrain word lifts its land, and how much of the ground's own roughness it keeps (in eighths)
const LIFT = { coast: 0, plain: 20, forest: 40, marsh: -10, steppe: 50, desert: 40, hills: 200, mountain: 380 };
const ROUGH = { coast: 2, plain: 2, forest: 2, marsh: 1, steppe: 2, desert: 3, hills: 5, mountain: 10 };
// cover classes by terrain word (maps/cover.webp's: 4 broadleaf, 5 conifer, 8 grassland, 9 flooded grassland, 10 upland
// grass, 12 open country, 13 desert); mountains stand nothing, their heights decide
const COVER = { coast: 12, plain: 12, forest: 4, marsh: 9, steppe: 8, desert: 13, hills: 10, mountain: 0 };
/** How much water makes a stream that is drawn: a cell gathers 4 to 11 of rain. */
export const STREAM = 150;

const hash = (i, k) => { let h = Math.imul(i + 11, 374761393) ^ Math.imul(k + 5, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };

/** A small heap of whole numbers, least first. */
function heap() {
  const a = [];
  return {
    get size() { return a.length; },
    push(v) { a.push(v); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p] <= v) break; a[i] = a[p]; i = p; } a[i] = v; },
    pop() {
      const top = a[0], last = a.pop();
      if (a.length) { let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; const at = (j) => (j === i ? last : a[j]); if (l < a.length && a[l] < at(m)) m = l; if (r < a.length && a[r] < at(m)) m = r; if (m === i) break; a[i] = a[m]; i = m; } a[i] = last; }
      return top;
    },
  };
}

/**
 * The detail of a world made by makeWorld(): { DETAIL, heights (a cell's filled height, 0 to 1000 on land, -1 the sea),
 * relief: { w, h, data } (RGBA, red the height with 96 the sea's surface, as maps/relief.webp), cover: { w, h, data } (RGBA,
 * red 16 times the class), rivers: [{ rank, pts: [[x, y], ...], name, cells }] (rank 0 the greatest to 3 a stream, in map
 * units, the last point in the sea), towns: [{ name, x, y, rank, at }] (as maps/cities.json: rank 0 a capital, 1 a large
 * town, 2 a province's chief town, 3 a lesser one, shown close in) }, or null for a world with no grid or of version 1.
 */
export function worldDetail(world) {
  const g = world?.grid;
  if (!g || g.gen < 2) return null;
  const { W, H, CELL, of, high, wet, terrain, lift } = g, N = W * H, P = world.provinces.length, STEP = g.stream || STREAM;
  const xy = (i) => [i % W, Math.floor(i / W)];
  const around = (i) => { const x = i % W, out = []; if (x > 0) out.push(i - 1); if (x < W - 1) out.push(i + 1); if (i >= W) out.push(i - W); if (i < N - W) out.push(i + W); return out; };
  // how far each cell is from the other side of the coast, in cells
  const dist = new Int32Array(N).fill(-1), queue = [];
  for (let i = 0; i < N; i++) if (around(i).some((j) => (of[j] < 0) !== (of[i] < 0))) { dist[i] = 0; queue.push(i); }
  for (let q = 0; q < queue.length; q++) for (const j of around(queue[q])) if (dist[j] < 0 && (of[j] < 0) === (of[queue[q]] < 0)) { dist[j] = dist[queue[q]] + 1; queue.push(j); }
  // the land's height: its terrain word's lift, a rise from the coast, and the ground's own roughness; then smoothed twice
  let h = new Int32Array(N).fill(-1);
  // a fan world (src/map/fanworld.js) brings its own height a cell, lift, in place of its terrain words' steps
  for (let i = 0; i < N; i++) { if (of[i] < 0) continue; const t = terrain[of[i]]; h[i] = lift ? Math.max(4, 20 + lift[i] + Math.min(5, dist[i]) * 10) : Math.max(4, 20 + (LIFT[t] ?? 20) + Math.min(5, dist[i]) * 10 + ((high[i] * (ROUGH[t] ?? 2)) >> 3)); }
  for (let pass = 0; pass < 2; pass++) {
    const next = new Int32Array(h);
    for (let i = 0; i < N; i++) { if (of[i] < 0) continue; let s = h[i] * 2, n = 2; for (const j of around(i)) if (of[j] >= 0) { s += h[j]; n++; } next[i] = Math.floor(s / n); }
    h = next;
  }
  // every hollow filled, from the sea inward, each cell a step above the one its water runs to: water always finds the sea
  const filled = new Int32Array(N).fill(-1), down = new Int32Array(N).fill(-1), order = [], seen = new Uint8Array(N), pq = heap();
  for (let i = 0; i < N; i++) if (of[i] < 0) { seen[i] = 1; if (around(i).some((j) => of[j] >= 0)) pq.push(i); }
  while (pq.size) {
    const v = pq.pop(), i = v % N, here = Math.floor(v / N), base = of[i] < 0 ? 0 : here;
    if (of[i] >= 0) order.push(i);
    for (const j of around(i)) {
      if (seen[j]) continue;
      seen[j] = 1; down[j] = i; filled[j] = Math.max(h[j], base + 1);
      pq.push(filled[j] * N + j);
    }
  }
  // what gathers in each cell: its own rain and all that runs into it
  const flow = new Int32Array(N);
  for (let i = 0; i < N; i++) if (of[i] >= 0) flow[i] = 4 + (wet[i] >> 5);
  for (let k = order.length - 1; k >= 0; k--) { const i = order[k], d = down[i]; if (d >= 0 && of[d] >= 0) flow[d] += flow[i]; }
  const rankOf = (f) => (f >= STEP * 24 ? 0 : f >= STEP * 8 ? 1 : f >= STEP * 3 ? 2 : 3);
  // rivers: from each mouth up the stem that carries the most water; every other stream that joins it is a branch of its own,
  // traced the same way up from where it joins
  const isRiver = (i) => of[i] >= 0 && flow[i] >= STEP, up = new Map();
  for (const i of order) if (isRiver(i) && down[i] >= 0 && of[down[i]] >= 0) { if (!up.has(down[i])) up.set(down[i], []); up.get(down[i]).push(i); }
  const at = (i) => { const [x, y] = xy(i); return [x * CELL + CELL / 2 + ((hash(i, 1) % 5) - 2), y * CELL + CELL / 2 + ((hash(i, 2) % 5) - 2)]; };
  const byFlow = (a, b) => flow[b] - flow[a] || a - b, todo = order.filter((i) => isRiver(i) && of[down[i]] < 0).sort(byFlow).map((i) => [i, -1]), rivers = [];
  const name = g.names(), taken = new Set(world.provinces.map((p) => p.name));
  const fresh = (c) => { for (let n = 0; n < 40; n++) { const w = name(c); if (!taken.has(w)) { taken.add(w); return w; } } return name(c); };
  while (todo.length) {
    const [start, joint] = todo.shift(), stem = [start];
    for (let c = start; ;) { const kids = (up.get(c) || []).slice().sort(byFlow); if (!kids.length) break; for (const k of kids.slice(1)) todo.push([k, c]); c = kids[0]; stem.push(c); }
    const cells = stem.reverse();
    if (cells.length < 4 && joint >= 0) continue;
    const pts = cells.map(at), ranks = cells.map((c) => rankOf(flow[c]));
    if (joint >= 0) pts.push(at(joint)); // it ends where it joins
    else { const d = down[start], [x, y] = xy(d), [px, py] = pts[pts.length - 1]; pts.push([(px + x * CELL + CELL / 2) / 2, (py + y * CELL + CELL / 2) / 2]); } // its mouth, a little way out
    const big = ranks[ranks.length - 1] <= 1 ? fresh(g.culture[of[start]]) : ""; // a great river is named by the people at its mouth
    // cut where it grows a rank, so a river is drawn finer near its head than near its mouth
    for (let from = 0, k = 1; k <= cells.length; k++) {
      if (k < cells.length && ranks[k] === ranks[from]) continue;
      rivers.push({ rank: ranks[from], pts: pts.slice(from, k + 1), cells: cells.slice(from, k), name: big, mouth: k === cells.length && joint < 0 });
      from = k;
    }
  }
  rivers.sort((a, b) => a.rank - b.rank || a.cells[0] - b.cells[0]);
  // towns: the best sites of each province, kept apart
  const cells = Array.from({ length: P }, () => []);
  for (let i = 0; i < N; i++) if (of[i] >= 0) cells[of[i]].push(i);
  const home = new Set((world.realms || []).map((r) => r.home)), score = (i) => {
    const p = of[i], ns = around(i);
    return 100 + (dist[i] === 0 ? 70 : 0) + (isRiver(i) ? 40 + Math.min(5, Math.floor(flow[i] / STEP)) * 12 : 0) - Math.max(0, filled[i] - 300) / 4 + (ns.every((j) => of[j] === p) ? 25 : 0) + (wet[i] >> 4) + (hash(i, 3) % 7);
  };
  const towns = [], near = new Uint8Array(N), chiefs = [];
  for (let p = 0; p < P; p++) {
    const list = cells[p].map((i) => [score(i), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]), t = terrain[p], size = cells[p].length;
    let want = 1 + (size >= 24 ? 1 : 0) + (size >= 60 ? 1 : 0);
    if (t === "mountain" || t === "desert" || t === "marsh") want = Math.max(1, want - 1);
    const mine = [];
    for (const [sc, i] of list) {
      if (mine.length >= want) break;
      if (mine.length && near[i]) continue;
      const [x, y] = xy(i);
      if (mine.some((j) => { const [u, v] = xy(j); return (u - x) ** 2 + (v - y) ** 2 < 16; })) continue;
      mine.push(i);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const u = x + dx, v = y + dy; if (u >= 0 && v >= 0 && u < W && v < H) near[v * W + u] = 1; }
      const [px, py] = at(i), prov = world.provinces[p], first = mine.length === 1;
      const town = { name: first ? prov.name : fresh(g.culture[p]), x: px, y: py, rank: first ? (home.has(prov.id) ? 0 : 2) : 3, at: prov.id };
      towns.push(town);
      if (first && town.rank) chiefs.push([sc + size, town]);
    }
  }
  // the largest and best placed chief towns are seen from further out
  chiefs.sort((a, b) => b[0] - a[0] || (a[1].at < b[1].at ? -1 : 1)).slice(0, Math.ceil(chiefs.length * 0.15)).forEach(([, t]) => { t.rank = 1; });
  towns.sort((a, b) => a.rank - b.rank || (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  // the pictures: heights four times finer than the cells, blended between them; cover a class a cell
  const K = 4, rw = W * K, rh = H * K, relief = new Uint8ClampedArray(rw * rh * 4), cover = new Uint8ClampedArray(N * 4);
  const byte = (i) => (of[i] >= 0 ? 97 + Math.floor((158 * Math.min(1000, filled[i])) / 1000) : Math.max(16, 92 - 22 * dist[i])); // the sea: a narrow shelf, then deep
  const bytes = new Int32Array(N);
  for (let i = 0; i < N; i++) bytes[i] = byte(i);
  for (let py = 0; py < rh; py++) {
    const fy = Math.max(0, Math.min((H - 1) * 2 * K, 2 * py + 1 - K)), y0 = Math.floor(fy / (2 * K)), y1 = Math.min(H - 1, y0 + 1), ty = fy - y0 * 2 * K;
    for (let px = 0; px < rw; px++) {
      const fx = Math.max(0, Math.min((W - 1) * 2 * K, 2 * px + 1 - K)), x0 = Math.floor(fx / (2 * K)), x1 = Math.min(W - 1, x0 + 1), tx = fx - x0 * 2 * K, D = 2 * K;
      const top = bytes[y0 * W + x0] * (D - tx) + bytes[y0 * W + x1] * tx, bot = bytes[y1 * W + x0] * (D - tx) + bytes[y1 * W + x1] * tx, o = (py * rw + px) * 4;
      relief[o] = relief[o + 1] = relief[o + 2] = Math.floor((top * (D - ty) + bot * ty) / (D * D)); relief[o + 3] = 255;
    }
  }
  for (let k = 0; k < 3; k++) blur(relief, rw, rh, K + 1); // three times, near enough a bell curve, so no cell's square or step shows in the light
  for (let i = 0; i < N; i++) { const t = of[i] >= 0 ? terrain[of[i]] : ""; let k = COVER[t] || 0; if (k === 4 && filled[i] > 260) k = 5; cover[i * 4] = cover[i * 4 + 1] = cover[i * 4 + 2] = k * 16; cover[i * 4 + 3] = 255; }
  return { DETAIL, heights: filled, flow, down, relief: { w: rw, h: rh, data: relief }, cover: { w: W, h: H, data: cover }, rivers, towns };
}

/** A box blur of the red channel of an RGBA picture, across then down, r points each way, in whole numbers. */
function blur(px, w, h, r) {
  const n = 2 * r + 1, line = new Int32Array(Math.max(w, h));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) line[x] = px[(y * w + x) * 4];
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += line[Math.min(w - 1, Math.max(0, k))];
    for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; px[o] = px[o + 1] = px[o + 2] = Math.floor(sum / n); sum += line[Math.min(w - 1, x + r + 1)] - line[Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) line[y] = px[(y * w + x) * 4];
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += line[Math.min(h - 1, Math.max(0, k))];
    for (let y = 0; y < h; y++) { const o = (y * w + x) * 4; px[o] = px[o + 1] = px[o + 2] = Math.floor(sum / n); sum += line[Math.min(h - 1, y + r + 1)] - line[Math.max(0, y - r)]; }
  }
}

/**
 * What the close band adds to a province, in words (limit 12: nothing is canvas-only): its towns, chief first, and the named
 * rivers that run through it. world: the unpacked map, with cities (real or made) and riverNames ({ province id: [names] }).
 */
export function closeFacts(world, id) {
  const towns = (world.cities || []).filter((t) => t.at === id).sort((a, b) => a.rank - b.rank).map((t) => t.name);
  return { towns: [...new Set(towns)].slice(0, 6), rivers: (world.riverNames?.[id] || []).slice(0, 3) };
}

/** The named rivers of a detail, by province id: { id: [names] }, the greater first. */
export function riversBy(world, detail) {
  const out = {}, of = world.grid.of;
  for (const r of detail.rivers) if (r.name) for (const c of r.cells) { const id = world.provinces[of[c]]?.id; if (id) (out[id] ||= []).includes(r.name) || out[id].push(r.name); }
  return out;
}

/**
 * Roads (capo-improve 3.1): thin lines joining each town to its nearest, and to its second nearest when that is not much
 * further, worked out once from the towns. Only between towns of one province or of two provinces that touch by land, so
 * no road crosses a sea, and none longer than `most` map units. towns: [{ x, y, at }]; touch(a, b): whether two provinces
 * share a border. Returns [[i, j], ...] of indexes into towns, i < j, in a fixed order.
 */
export function roadsOf(towns, touch, most = 64) {
  const n = towns.length;
  if (n < 2) return [];
  const S = most, cellOf = (t) => `${Math.floor(t.x / S)},${Math.floor(t.y / S)}`, buckets = new Map();
  towns.forEach((t, i) => { const k = cellOf(t); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(i); });
  const out = new Set();
  towns.forEach((t, i) => {
    const cx = Math.floor(t.x / S), cy = Math.floor(t.y / S), got = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const j of buckets.get(`${cx + dx},${cy + dy}`) || []) if (j !== i) { const d = Math.hypot(towns[j].x - t.x, towns[j].y - t.y); if (d <= most) got.push([d, j]); }
    got.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    got.slice(0, 2).forEach(([d, j], k) => { if ((k === 0 || d <= got[0][0] * 1.8) && (t.at === towns[j].at || touch(t.at, towns[j].at))) out.add(i < j ? `${i},${j}` : `${j},${i}`); });
  });
  return [...out].map((k) => k.split(",").map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}
