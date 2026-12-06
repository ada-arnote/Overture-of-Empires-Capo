// SPDX-License-Identifier: AGPL-3.0-or-later
// A fan world map made into a Capo world (ruling 188 (2) and (4)): regions drawn as polygons in any flat coordinates (or
// lon and lat), or a painted region map already read into a grid of cells, go in; the world comes out in the shape of
// maps/world.json, with its towns, rivers, cover and heights for the relief. The map is laid on a grid of cells and worked
// out there with the invented worlds' own steps (src/map/worldgen.js: borders traced into arcs, neighbours, narrow seas;
// src/map/worlddetail.js: heights filled so water finds the sea, rivers, towns), so a fan world is drawn, lit and dressed
// by the same code as every other world. Plain code and fixed orders: one source and one seed give the same world.
// tools/fanworld.mjs reads the sources and writes the files; tools/fanworld.py paints the large relief.
import { coder, dice, groups, linesOf, seasOf, soft } from "./worldgen.js";
import { worldDetail } from "./worlddetail.js";

/** The fan maker's own version: a change that would make a source give another world raises it. */
export const FAN = 1;
/** The terrain words a fan world's provinces may have (as an invented world's, src/map/worldgen.js TERRAIN). */
const WORDS = ["coast", "plain", "hills", "forest", "marsh", "steppe", "desert", "mountain"];
// a region's name or tags that say what its ground is, the first that matches wins
const HINTS = [
  [/mount|peak|volcan|summit|ridge|crag|cliff|lava|magma|kukuroo/i, "mountain"],
  [/hill|highland|plateau|upland|stone|rock|iron|steel|metal/i, "hills"],
  [/desert|sand|dune|waste|dust|salt|gorteau|gordeau|sahara|arabia/i, "desert"],
  [/marsh|swamp|wetland|bog|fen|mud|numere|leech/i, "marsh"],
  [/forest|wood|jungle|grove|bamboo|tree|leaf|kite/i, "forest"],
  [/steppe|plain|prairie|pampa|grass|field|meadow|dakota|ogallala/i, "steppe"],
  [/coast|harbou?r|port|bay|beach|island|isle|shore/i, "coast"],
];
const COLD = /ice|icy|snow|frost|glacier|frozen|polar|winter|blizzard|tundra|avalanche|iceberg|icicle|penguin|walrus|north pole|arctic/i;
// what grows, by terrain word, in maps/cover.webp's classes (src/map/dress.js COVER): 4 broadleaf, 6 boreal, 8 grassland,
// 9 flooded grassland, 10 upland grass, 11 tundra, 12 open country, 13 desert, 1 tropical forest, 7 savanna, 15 rock and ice
const COVER = { coast: 12, plain: 12, forest: 4, marsh: 9, steppe: 8, desert: 13, hills: 10, mountain: 10 };

/** Miller's projection, as the real world's map (tools/provinces.py), at a width of w map units: [x, y]. */
export function miller(lon, lat, w) {
  const y = 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * ((Math.max(-89.9, Math.min(89.9, lat)) * Math.PI) / 180)));
  return [((lon + 180) / 360) * w, ((2.3034125 - y) / (2 * Math.PI)) * w];
}
/** The latitude at a height y of a Miller map w wide (the inverse of miller()). */
export const latOf = (y, w) => (2.5 * (Math.atan(Math.exp(0.8 * (2.3034125 - (y * 2 * Math.PI) / w))) - Math.PI / 4) * 180) / Math.PI;

/** Every ring of a region set: [[x, y], ...] lists. A polygon is [outer, ...holes]; a region holds several. */
const ringsOf = (polys) => polys.flat();

/**
 * Fill a grid with regions: of[cell] is the region's place in the list, -1 the sea. Each cell takes the region whose rings hold
 * its middle (even-odd, so holes stay open); larger land first, so an enclave drawn inside another stays its own; water
 * regions (lakes, inner seas) last, as sea. regions: [{ polys (in grid units: a cell is 1 by 1), water }].
 */
export function rasterize(regions, W, H) {
  const of = new Int32Array(W * H).fill(-1), area = (r) => Math.abs(ringsOf(r.polys).reduce((s, ring) => s + ring.reduce((t, p, i) => { const q = ring[(i + 1) % ring.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0), 0));
  const order = regions.map((r, k) => [r.water ? 1 : 0, -area(r), k]).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  const xs = [];
  for (const [water, , k] of order) {
    const rings = ringsOf(regions[k].polys);
    let y0 = Infinity, y1 = -Infinity;
    for (const r of rings) for (const p of r) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    for (let j = Math.max(0, Math.floor(y0 - 0.5)); j <= Math.min(H - 1, Math.ceil(y1)); j++) {
      const y = j + 0.5; xs.length = 0;
      for (const r of rings) for (let i = 0, n = r.length; i < n; i++) { const a = r[i], b = r[(i + 1) % n]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])); }
      xs.sort((a, b) => a - b);
      for (let m = 0; m + 1 < xs.length; m += 2) for (let x = Math.max(0, Math.ceil(xs[m] - 0.5)); x <= Math.min(W - 1, Math.floor(xs[m + 1] - 0.5)); x++) of[j * W + x] = water ? -1 : k;
    }
  }
  return of;
}

const near4 = (i, W, N) => { const x = i % W, out = []; if (x > 0) out.push(i - 1); if (x < W - 1) out.push(i + 1); if (i >= W) out.push(i - W); if (i < N - W) out.push(i + W); return out; };
/** The most common label among a cell's four neighbours other than its own (ties: the lowest), or its own where there is none. */
function commonAround(of, i, W, N, skip) {
  const n = new Map();
  for (const m of near4(i, W, N)) if (of[m] !== skip) n.set(of[m], (n.get(of[m]) || 0) + 1);
  let best = skip, c = 0;
  for (const [k, v] of [...n].sort((a, b) => a[0] - b[0])) if (v > c) { best = k; c = v; }
  return best;
}

/**
 * Tidy a grid of regions: specks of a region cut off from its main land go to their neighbours; small closed puddles the
 * drawing left between regions are filled; a region too small to hold its own (fewer than `least` cells) joins the region
 * round it and is kept as a named place there, or, alone in the sea, is given a few cells of its own. Returns
 * { of, places: [{ name, x, y, at (region) }] } in grid units. names[k]: region k's name; mids[k]: its middle [x, y].
 */
export function tidy(of, W, H, names, mids, least = 6) {
  const N = W * H, places = [], guests = [], K = names.length;
  // specks: each region keeps its larger pieces; a piece under 3 cells goes to what is round it
  const pieces = new Map(), own = new Int32Array(N).fill(-1);
  let ids = 0;
  for (let i = 0; i < N; i++) {
    if (of[i] < 0 || own[i] >= 0) continue;
    const list = [i], k = of[i]; own[i] = ids;
    for (let j = 0; j < list.length; j++) for (const m of near4(list[j], W, N)) if (own[m] < 0 && of[m] === k) { own[m] = ids; list.push(m); }
    ids++; if (!pieces.has(k)) pieces.set(k, []); pieces.get(k).push([list.length, list]);
  }
  for (const [, list] of pieces) {
    const big = Math.max(...list.map((p) => p[0]));
    for (const [n, cells] of list) if (n < 3 && n < big) for (const c of cells) of[c] = commonAround(of, c, W, N, of[c]);
  }
  // puddles: water closed in by land, under 24 cells, that touches no edge of the map
  const [sg, ss] = groups((i) => of[i] < 0, { W, H, N }), edge = new Set();
  for (let x = 0; x < W; x++) { edge.add(sg[x]); edge.add(sg[N - W + x]); }
  for (let y = 0; y < H; y++) { edge.add(sg[y * W]); edge.add(sg[y * W + W - 1]); }
  const fill = [];
  for (let i = 0; i < N; i++) if (of[i] < 0 && !edge.has(sg[i]) && ss[sg[i]] < 24) fill.push(i);
  for (let pass = 0; fill.length && pass < 30; pass++) for (let j = fill.length - 1; j >= 0; j--) { const c = fill[j], k = commonAround(of, c, W, N, -1); if (k >= 0) { of[c] = k; fill.splice(j, 1); } }
  // too small to hold: joined to the land round it as a place, or given a little island
  const count = new Int32Array(K);
  for (let i = 0; i < N; i++) if (of[i] >= 0) count[of[i]]++;
  for (let k = 0; k < K; k++) {
    if (count[k] >= least || !mids[k]) continue;
    const [mx, my] = mids[k], cx = Math.max(0, Math.min(W - 1, Math.floor(mx))), cy = Math.max(0, Math.min(H - 1, Math.floor(my)));
    const round = new Map();
    for (let i = 0; i < N; i++) if (of[i] === k) for (const m of near4(i, W, N)) if (of[m] !== k) round.set(of[m], (round.get(of[m]) || 0) + 1);
    const under = of[cy * W + cx];
    let host = under !== k && under >= 0 ? under : -1;
    if (host < 0) { let best = 0; for (const [h, v] of [...round].sort((a, b) => a[0] - b[0])) if (h >= 0 && v > best) { best = v; host = h; } }
    const landRound = [...round].filter(([h]) => h >= 0).reduce((s, [, v]) => s + v, 0), seaRound = round.get(-1) || 0;
    if (host >= 0 && (under >= 0 && under !== k || landRound >= seaRound)) {
      for (let i = 0; i < N; i++) if (of[i] === k) of[i] = host;
      count[host] += count[k]; count[k] = 0;
      guests.push([k, host, mx, my]);
    } else {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = cx + dx, y = cy + dy; if (x >= 0 && y >= 0 && x < W && y < H && of[y * W + x] < 0) { of[y * W + x] = k; count[k]++; } }
      if (!count[k]) of[cy * W + cx] = k;
    }
  }
  // a small region inside a larger one keeps a little land of its own there (ruling 188 (5): every region of the map stays),
  // its spot pushed apart from its fellows so each has room; where the host is too small to share, it is a named place
  const byHost = new Map();
  for (const g of guests) { if (!byHost.has(g[1])) byHost.set(g[1], []); byHost.get(g[1]).push(g); }
  for (const [host, list] of [...byHost].sort((a, b) => a[0] - b[0])) {
    const room = [];
    for (let i = 0; i < N; i++) if (of[i] === host) room.push(i);
    if (room.length < least * (list.length + 2)) { for (const [k, , x, y] of list) places.push({ name: names[k], x, y, at: host }); continue; }
    const spot = list.map(([, , x, y]) => [x, y]), gap = Math.max(3, Math.sqrt((least * 2) / Math.PI) * 2);
    for (let it = 0; it < 60; it++) {
      for (let a = 0; a < spot.length; a++) for (let b = a + 1; b < spot.length; b++) {
        let dx = spot[b][0] - spot[a][0], dy = spot[b][1] - spot[a][1], d = Math.hypot(dx, dy);
        if (d >= gap) continue;
        if (d < 1e-6) { dx = Math.cos(a + b); dy = Math.sin(a + b); d = 1; }
        const push = (gap - d) / 2 / d; spot[a][0] -= dx * push; spot[a][1] -= dy * push; spot[b][0] += dx * push; spot[b][1] += dy * push;
      }
      // each spot stays on its host's land: the nearest cell of it
      for (const q of spot) { let best = room[0], bd = Infinity; for (const i of room) { const d = ((i % W) + 0.5 - q[0]) ** 2 + (Math.floor(i / W) + 0.5 - q[1]) ** 2; if (d < bd) { bd = d; best = i; } } if (bd > 0.6) { q[0] = (best % W) + 0.5; q[1] = Math.floor(best / W) + 0.5; } }
    }
    const r2 = (gap / 2) ** 2;
    for (const i of room) {
      const x = (i % W) + 0.5, y = Math.floor(i / W) + 0.5;
      let best = -1, bd = r2;
      spot.forEach((q, j) => { const d = (x - q[0]) ** 2 + (y - q[1]) ** 2; if (d <= bd) { bd = d; best = j; } });
      if (best >= 0) of[i] = list[best][0];
    }
  }
  return { of, places };
}

/**
 * Redraw a grid's lines as our own (ruling 188 (5)): every cell takes what lies a little way off, by smooth noise, so coasts
 * and borders keep the regions' extents and layout but none of the source's drawn outline. amp: how far, in cells.
 */
export function redraw(of, W, H, amp, salt) {
  const out = new Int32Array(W * H), S = Math.max(1, Math.round(W / 192));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = (k, s) => soft(x, y, s * S, salt + k) / 255 - 0.5;
    const dx = amp * (2 * n(61, 9) + 0.8 * n(62, 3) + 0.5 * n(63, 1)), dy = amp * (2 * n(64, 9) + 0.8 * n(65, 3) + 0.5 * n(66, 1));
    const u = Math.max(0, Math.min(W - 1, Math.round(x + dx))), v = Math.max(0, Math.min(H - 1, Math.round(y + dy)));
    out[y * W + x] = of[v * W + u];
  }
  return out;
}

/** A line's points kept within tol of it (Douglas and Peucker), its ends always kept. */
export function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    let far = -1, at = -1;
    for (let i = a + 1; i < b; i++) { const [px, py] = pts[i], d = len ? Math.abs(dx * (ay - py) - dy * (ax - px)) / len : Math.hypot(px - ax, py - ay); if (d > far) { far = d; at = i; } }
    if (far > tol) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const decode = (d) => { const out = []; let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { if (i) { x += d[i]; y += d[i + 1]; } else { x = d[0]; y = d[1]; } out.push([x, y]); } return out; };
const encode = (pts) => pts.flatMap((q, i) => (i ? [q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]] : q));

/** How far each cell is from a cell of another kind (is(i) differs), in steps, by a walk outward from the edges. */
function reach(W, H, same) {
  const N = W * H, d = new Int32Array(N).fill(-1), q = [];
  for (let i = 0; i < N; i++) if (near4(i, W, N).some((m) => !same(i, m))) { d[i] = 0; q.push(i); }
  for (let j = 0; j < q.length; j++) for (const m of near4(q[j], W, N)) if (d[m] < 0 && same(q[j], m)) { d[m] = d[q[j]] + 1; q.push(m); }
  for (let i = 0; i < N; i++) if (d[i] < 0) d[i] = Math.max(W, H);
  return d;
}

/**
 * Make a fan world. src: { title, author, preset (its name on the source site), credit (one line), geo (lon and lat),
 * regions: [{ name, country (a name, or "" for a region of its own), water, polys: [[ring of [x, y]], ...], tags }],
 * colours: { country name: "#rrggbb" }, places: [{ name, at: [x, y] }] (named spots in the source's coordinates),
 * grid: { W, H, of (a region a cell, -1 the sea), rough (0 to 255 a cell, how hatched the painting is) } for a painted map,
 * in place of polys }. o: { W (cells across, 1024), cell (map units a cell, 4), seed, least (cells a region needs, 6),
 * reach (cells of water a narrow sea may cross, 10), km (km a map unit, 10), redraw (cells the lines are moved by, 0) }.
 * A region may carry key (the source's number, kept in its id) and origin ("canon" or "fan").
 * Returns { world (as maps/world.json), cities (as maps/cities.json), waters (as maps/waters.json), raster: { W, H, K,
 * relief (grey, K times finer than the grid), land, cover, ice (a byte a cell) }, report }.
 */
export function fanWorld(src, o = {}) {
  const CELL = o.cell || 4, seed = String(o.seed || src.title || "fan"), roll = dice(`${seed}/fan`), salt = roll(1 << 20);
  let W, H, of, px, py;
  const regions = src.regions || [], K = regions.length;
  if (src.grid) {
    ({ W, H } = src.grid); of = Int32Array.from(src.grid.of);
    px = (x) => x; py = (y) => y; // places in grid units already
  } else {
    W = o.W || 1024;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const flat = src.geo ? (p) => miller(p[0], p[1], W) : (p) => p;
    if (!src.geo) for (const r of regions) for (const ring of ringsOf(r.polys)) for (const p of ring) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    // a flat map is fitted into the grid with a margin of sea; lon and lat are laid on Miller's projection, the whole globe
    const m = src.geo ? 0 : 0.04, s = src.geo ? 1 : (W * (1 - 2 * m)) / Math.max(1e-9, x1 - x0);
    H = src.geo ? Math.round((W * 2929) / 4000) : Math.round((y1 - y0) * s + 2 * m * W);
    const fit = src.geo ? flat : (p) => [(p[0] - x0) * s + m * W, (p[1] - y0) * s + m * W];
    px = (x, y) => fit([x, y])[0]; py = (x, y) => fit([x, y])[1];
    of = rasterize(regions.map((r) => ({ water: r.water, polys: r.polys.map((poly) => poly.map((ring) => ring.map(fit))) })), W, H);
    if (o.redraw) of = redraw(of, W, H, o.redraw, salt);
  }
  const N = W * H, G = { W, H, N, CELL };
  // each region's middle, from its cells, or from its outline where it has none
  const mids = regions.map((r, k) => {
    if (r.mid) return [px(...r.mid), py(...r.mid)];
    let sx = 0, sy = 0, n = 0;
    for (let i = 0; i < N; i++) if (of[i] === k) { sx += i % W; sy += Math.floor(i / W); n++; }
    if (n) return [sx / n + 0.5, sy / n + 0.5];
    const pts = ringsOf(r.polys || [])[0] || [];
    return pts.length ? [pts.reduce((s, p) => s + px(...p), 0) / pts.length, pts.reduce((s, p) => s + py(...p), 0) / pts.length] : null;
  });
  const done = tidy(of, W, H, regions.map((r) => r.name), mids, o.least || 6);
  of = done.of;
  // the provinces: every land region that kept cells, in the source's order
  const count = new Int32Array(K);
  for (let i = 0; i < N; i++) if (of[i] >= 0) count[of[i]]++;
  const keep = []; const place = new Int32Array(K).fill(-1);
  regions.forEach((r, k) => { if (!r.water && count[k] > 0) { place[k] = keep.length; keep.push(k); } });
  const cells = new Int16Array(N);
  for (let i = 0; i < N; i++) cells[i] = of[i] >= 0 ? place[of[i]] : -1;
  const P = keep.length;
  // countries: the source's own, and each region no country holds as a land of its own name
  const code = coder(), countries = {}, colours = {}, codeOf = new Map();
  const owner = keep.map((k) => regions[k].country || regions[k].name);
  for (const c of owner) if (!codeOf.has(c)) { const cc = code(c); codeOf.set(c, cc); countries[cc] = c; if (src.colours?.[c]) colours[cc] = src.colours[c]; }
  // a province's id is its owner's code and the source's own number for the region, so renaming a region keeps its id
  const ids = keep.map((k, p) => `${codeOf.get(owner[p])}-${/^\d+$/.test(regions[k].key || "") ? Number(regions[k].key) : k + 1}`);
  // borders, neighbours and narrow seas, as an invented world's
  const lines = linesOf(cells, P, salt, G), sea = seasOf(cells, P, lines.pairs, o.reach || 10, G);
  const arcs = lines.arcs.map((d) => encode(simplify(decode(d), 0.9)));
  // a province's name stands at the point furthest inside it
  const inner = reach(W, H, (a, b) => cells[a] === cells[b]), best = new Int32Array(P).fill(-1);
  for (let i = 0; i < N; i++) { const p = cells[i]; if (p >= 0 && (best[p] < 0 || inner[i] > inner[best[p]])) best[p] = i; }
  const label = [...best].map((i) => [(i % W) * CELL + (CELL >> 1), Math.floor(i / W) * CELL + (CELL >> 1)]);

  // ---- the lie of the land: high inland, low at the coasts, ridges where the ground is rough ----
  const coastD = reach(W, H, (a, b) => (cells[a] >= 0) === (cells[b] >= 0)), [lg, ls] = groups((i) => cells[i] >= 0, G);
  const hint = keep.map((k) => { const r = regions[k], t = `${r.name} ${(r.tags || []).join(" ")}`; return (HINTS.find(([re]) => re.test(t)) || [])[1] || ""; });
  const cold = keep.map((k) => COLD.test(`${regions[k].name} ${(regions[k].tags || []).join(" ")}`));
  const rough = src.grid?.rough || null, lift = new Int32Array(N), wet = new Uint8Array(N), high = new Uint8Array(N);
  const S = Math.max(1, Math.round(W / 192)); // the noise is laid at the invented worlds' scale, so a finer grid is not a rougher land
  for (let i = 0; i < N; i++) {
    const x = i % W, y = (i - x) / W, p = cells[i];
    wet[i] = Math.floor((2 * soft(x, y, 34 * S, salt + 40) + soft(x, y, 11 * S, salt + 41)) / 3);
    if (p < 0) continue;
    const span = Math.max(4, Math.min(70, Math.floor(Math.sqrt(ls[lg[i]]) / 2.5))), inland = Math.min(1, coastD[i] / span);
    const ridge = 255 - Math.abs(2 * soft(x, y, 18 * S, salt + 3) - 255), lumps = (3 * soft(x, y, 28 * S, salt) + 2 * soft(x, y, 9 * S, salt + 1) + soft(x, y, 3 * S, salt + 2)) / 6;
    const t = hint[p], up = t === "mountain" ? 1 : t === "hills" ? 0.55 : t === "marsh" || t === "coast" ? 0.05 : t === "desert" || t === "steppe" ? 0.2 : 0.3;
    const hatch = rough ? rough[i] / 255 : 0;
    let h = 40 + 300 * inland ** 0.8 * (0.5 + lumps / 255) + ((ridge * ridge) / 255) * 2.4 * inland * (up + 0.6 * hatch) + 260 * hatch * inland;
    if (t === "marsh") h = Math.min(h, 60 + lumps / 4);
    lift[i] = Math.max(0, Math.min(900, Math.floor(h)));
    high[i] = Math.min(255, lift[i] >> 2);
  }
  // terrain words: a hint in the name or tags first, else by rank as an invented world's (the highest tenth mountain,
  // the next sixth hills; of the rest the driest eighth desert, the next eighth steppe, the wettest third forest)
  const sum = Array.from({ length: P }, () => [0, 0, 0]);
  for (let i = 0; i < N; i++) { const p = cells[i]; if (p >= 0) { sum[p][0] += lift[i]; sum[p][1] += wet[i]; sum[p][2]++; } }
  const rank = (k, list) => new Map(list.slice().sort((a, b) => sum[a][k] * sum[b][2] - sum[b][k] * sum[a][2] || a - b).map((p, i) => [p, Math.floor((i * 100) / Math.max(1, list.length))]));
  const all = [...Array(P).keys()], hi = rank(0, all), low = all.filter((p) => hi.get(p) < 73), damp = rank(1, low);
  const terrain = all.map((p) => hint[p] || (hi.get(p) >= 90 ? "mountain" : hi.get(p) >= 73 ? "hills" : damp.get(p) < 12 ? "desert" : damp.get(p) < 25 ? "steppe" : damp.get(p) >= 67 ? (lines.coast.has(p) && damp.get(p) >= 85 ? "marsh" : "forest") : lines.coast.has(p) ? "coast" : "plain"));

  // ---- capitals: each country's largest province; then heights, rivers and towns as an invented world's ----
  const home = new Map();
  for (let p = 0; p < P; p++) { const c = codeOf.get(owner[p]), h = home.get(c); if (h === undefined || sum[p][2] > sum[h][2]) home.set(c, p); }
  const provinces = all.map((p) => ({ id: ids[p], name: regions[keep[p]].name, country: codeOf.get(owner[p]), members: [ids[p]], label: label[p], rings: lines.rings[p] }));
  const made = { provinces, realms: [...home].map(([c, p]) => ({ code: c, home: ids[p] })) };
  made.grid = { W, H, CELL, of: cells, high, wet, lift, gen: 2, seed, terrain, culture: [], stream: Math.floor(150 * (N / (192 * 120)) ** 0.5), names: () => () => "" };
  const d = worldDetail(made);
  // only named towns stand: a province's chief town carries its name, and the source's own places beside it
  const cities = d.towns.filter((t) => t.name).map((t) => [t.name, Math.round(t.x * 10), Math.round(t.y * 10), t.rank, t.at]);
  const named = [...done.places.map((q) => ({ name: q.name, x: q.x, y: q.y, at: q.at })), ...(src.places || []).map((q) => ({ name: q.name, x: px(...q.at), y: py(...q.at) }))];
  for (const q of named) {
    const cx = Math.max(0, Math.min(W - 1, Math.floor(q.x))), cy = Math.max(0, Math.min(H - 1, Math.floor(q.y))), p = cells[cy * W + cx];
    if (p < 0 || cities.some((c) => c[0] === q.name)) continue;
    cities.push([q.name, Math.round(q.x * CELL * 10), Math.round(q.y * CELL * 10), 2, ids[p]]);
  }
  cities.sort((a, b) => a[3] - b[3] || (a[4] < b[4] ? -1 : a[4] > b[4] ? 1 : a[0] < b[0] ? -1 : 1));
  const rivers = d.rivers.filter((r) => r.pts.length > 2).map((r) => [r.rank, ...encode(simplify(r.pts.map(([x, y]) => [Math.round(x * 10), Math.round(y * 10)]), 6))]);
  // what grows and where the ice lies, a cell each: by the terrain word, and by latitude on a map of the globe
  const cover = new Uint8Array(N), ice = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const p = cells[i]; if (p < 0) continue;
    const lat = src.geo ? Math.abs(latOf((Math.floor(i / W) + 0.5) * CELL, W * CELL)) : 30, t = terrain[p];
    let k = COVER[t];
    if (lat > 70 || cold[p]) k = lift[i] > 420 || lat > 78 ? 15 : 11;
    else if (lat > 55 && (k === 4 || k === 12 || k === 8)) k = 6;
    else if (lat < 18 && k === 4) k = 1;
    else if (lat < 18 && (k === 8 || k === 12)) k = 7;
    if (k === 4 && lift[i] > 330) k = 5;
    cover[i] = k; ice[i] = (lat > 76 && src.geo) || (cold[p] && lift[i] > 520) ? 1 : 0;
  }
  const byId = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1);
  const world = {
    source: src.credit || `Fan map: ${src.title}. Fan content for the beta (ruling 33 as amended).`,
    width: W * CELL, height: H * CELL, view: [50, 50, src.geo ? 86 : 100], countries, provinces,
    neighbours: [...lines.pairs].map((k) => [ids[Math.floor(k / P)], ids[k % P]].sort()).sort(byId),
    sea: sea.map(([a, b, dd]) => [...[ids[a], ids[b]].sort(), Math.round(dd * CELL * (o.km || 10))]).sort(byId), arcs,
    // beside the map's own parts: who made it, the large relief's size, each province's ground word, the source's colours
    fan: { v: FAN, title: src.title, preset: src.preset || "", author: src.author || "", seed }, high: [W * 4, H * 4],
    terrain: Object.fromEntries(all.map((p) => [ids[p], terrain[p]])), colours,
  };
  // where the source says so, whether each province is the series' own (canon) or the fan map's invention (fan)
  if (keep.some((k) => regions[k].origin)) world.origin = Object.fromEntries(all.map((p) => [ids[p], regions[keep[p]].origin || "fan"]));
  const report = { regions: K, provinces: P, countries: Object.keys(countries).length, merged: done.places.map((q) => q.name), lost: regions.filter((r, k) => !r.water && count[k] === 0 && !done.places.some((q) => q.name === r.name)).map((r) => r.name), neighbours: world.neighbours.length, sea: world.sea.length, towns: cities.length, rivers: rivers.length };
  return { world, cities: { source: world.source, cities }, waters: { source: world.source, rivers, lakes: [], names: [], of: rivers.map(() => -1), by: {} }, raster: { W, H, K: 4, relief: d.relief, land: Uint8Array.from(cells, (p) => (p >= 0 ? 1 : 0)), cover, ice }, report };
}

/** The words a fan world's province may be, for the story (as TERRAIN). */
export const FAN_TERRAIN = WORDS;
