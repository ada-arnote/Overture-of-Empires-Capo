// SPDX-License-Identifier: AGPL-3.0-or-later
// The province map for Capo's story worlds: maps/world.json drawn on one canvas, with drag, wheel, pinch and tap.
// The file holds arcs (shared lines, drawn once) and provinces made of arcs, so neighbours always meet exactly.
// Where the device can, the world is a lit relief map on a table (src/map/world.js) with pieces standing on it, sharing the
// table games' camera, lamp and models; this canvas then carries only what must stay sharp: lines, names, the chosen
// province. Where it cannot, or the player chooses Flat, the whole map is drawn here in 2D as before.
import { canDraw } from "../src/map/board.js";
import { Camera } from "../src/map/camera.js";
import { Dressing, capoModels } from "../src/map/dress.js";
import { Meshes } from "../src/map/mesh.js";
import { models } from "../src/map/models.js";
import { STYLE_KEY, wear } from "../src/map/style.js";
import { WorldGround } from "../src/map/world.js";
import { dealCountries, hex, lateMarks, parseColour } from "../src/map/dealmap.js";
import { frontArcs, frontsOf, leftOf, pressed, teeth } from "../src/map/warmap.js";
import { areaOf, nameCurve, nameSpot } from "../src/map/countrylabel.js";
import { chaikin } from "../src/map/smooth.js";
import { boxOf, bundledRelief, facts, fetchTowns, layDetail, layWaters, packRelief, pictureOf, roadsPath, writeAlong } from "./worldclose.js";
import { bridge } from "./bridge.js";
import { VERSION } from "./config.js";
// figures hook
import { eraOf, figures } from "../src/map/figures.js";
import { shelf } from "./shelf.js";

/** Fetch and unpack a world: absolute points for every arc, a path, box and middle for every province. */
export async function loadWorld(url, disputesUrl = "") {
  // disputed areas are drawn over the map; if their file is missing the map still works
  const disputes = disputesUrl ? await fetch(disputesUrl).then((r) => (r.ok ? r.json() : { areas: [] })).catch(() => ({ areas: [] })) : { areas: [] };
  const res = await fetch(url);
  if (!res.ok) throw new Error(`The map could not be loaded (${res.status}).`);
  const world = unpackWorld(await res.json(), disputes);
  // the real world brings its relief (heights baked from open data, a picture) and its rivers and lakes; without them the map still works
  world.relief = url.replace(/[^/]+$/, "relief.webp");
  world.cover = url.replace(/[^/]+$/, "cover.webp"); // mapdata hook: what grows on the land, and the real cities (tools/mapdata.py)
  world.townsUrl = url.replace(/[^/]+$/, "towns.json"); // capomap3: the smaller towns, fetched when the map first comes that close
  const near = (name) => fetch(url.replace(/[^/]+$/, name)).then((r) => (r.ok ? r.json() : null)).catch(() => null), [waters, towns] = await Promise.all([near("waters.json"), near("cities.json")]);
  if (towns) world.cities = towns.cities.map(([name, x, y, rank, at]) => ({ name, x: x / 10, y: y / 10, rank, at })); // mapdata hook
  if (waters) {
    const line = (d, path, close) => { let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; if (i) path.lineTo(x / 10, y / 10); else path.moveTo(x / 10, y / 10); } if (close) path.closePath(); };
    const river = (d, path) => { const pts = []; let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; pts.push([x / 10, y / 10]); } chaikin(pts).forEach(([px, py], i) => (i ? path.lineTo(px, py) : path.moveTo(px, py))); }; // p132: rivers rounded, not pointy
    world.rivers = [0, 1, 2, 3].map(() => new Path2D()); world.lakes = new Path2D(); world.lakeRings = [];
    for (const [rank, ...d] of waters.rivers) river(d, world.rivers[rank]);
    for (const d of waters.lakes) { line(d, world.lakes, true); const ring = []; let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; ring.push([x / 10, y / 10]); } world.lakeRings.push(ring); } // capomap: lakes as outlines too, for the lit ground
    layWaters(world, waters); // capobake: the rivers' names, for the card and the close band
  }
  return world;
}
/** A world as the page uses it, from the plain data of a map file or of a world made from a seed. */
export function unpackWorld(w, disputes = { areas: [] }) {
  const arcs = w.arcs.map((d) => { const pts = []; let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; if (i === 0) { x = d[0]; y = d[1]; } pts.push([x, y]); } return chaikin(pts); }); // p132: corners cut once here, so fills, borders, coasts and the lit ground all round alike
  const sides = arcs.map(() => []);
  const byId = new Map();
  w.provinces.forEach((p, n) => {
    const path = new Path2D(), poly = [];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const ring of p.rings) {
      let first = true;
      const line = [];
      poly.push(line);
      for (const k of ring) {
        const pts = k >= 0 ? arcs[k] : arcs[~k].slice().reverse();
        sides[k >= 0 ? k : ~k].push(p.id);
        for (const [x, y] of pts) {
          const l = line[line.length - 1];
          if (!l || l[0] !== x || l[1] !== y) line.push([x, y]); // arcs meet end to end, so the joint comes twice
          if (first) { path.moveTo(x, y); first = false; } else path.lineTo(x, y);
          if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
        }
      }
      path.closePath();
      if (line.length > 1 && line[0][0] === line[line.length - 1][0] && line[0][1] === line[line.length - 1][1]) line.pop();
    }
    byId.set(p.id, { ...p, n, path, poly, box: p.box || [x0, y0, x1, y1], span: [x0, y0, x1, y1], area: areaOf(poly) }); // n: its number, for the lit map's colours. poly: its outline as points, for its triangles. area: for where a name goes. capobake: box, its larger side where the 180 degree line splits it (tools/provinces.py); span, all of it, for finding and drawing
  });
  const lines = arcs.map((pts) => { const l = new Path2D(); pts.forEach(([x, y], i) => (i ? l.lineTo(x, y) : l.moveTo(x, y))); return l; });
  const neighbours = new Map([...byId.keys()].map((id) => [id, []]));
  for (const [a, b] of w.neighbours) { neighbours.get(a).push(b); neighbours.get(b).push(a); }
  // narrow seas: coasts close across water, far apart by land
  const across = new Map([...byId.keys()].map((id) => [id, []]));
  for (const [a, b, km] of w.sea || []) { across.get(a).push(b); across.get(b).push(a); void km; }
  const straits = new Path2D();
  for (const [a, b] of w.sea || []) { const p = byId.get(a).label, q = byId.get(b).label; if (Math.abs(p[0] - q[0]) < w.width / 2) { straits.moveTo(p[0], p[1]); straits.lineTo(q[0], q[1]); } }
  // a province on the coast has a line with nobody on the other side
  const coast = new Set(sides.filter((ids) => ids.length === 1).map((ids) => ids[0]));
  const areas = disputes.areas.map((a) => {
    const path = new Path2D(); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const r of a.rings) { for (let i = 0; i < r.length; i += 2) { const x = r[i], y = r[i + 1]; if (i) path.lineTo(x, y); else path.moveTo(x, y); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } path.closePath(); }
    return { ...a, path, box: [x0, y0, x1, y1] };
  });
  const world = { width: w.width, height: w.height, view: w.view, countries: w.countries, source: w.source, provinces: byId, lines, arcs, sides, neighbours, across, straits, coast, disputes: areas, relief: w.relief };
  if (w.fan) Object.assign(world, { fan: w.fan, high: w.high, terrain: w.terrain, origin: w.origin }); // a fan world (tools/fanworld.mjs): its credit, its large relief's size, its ground words
  if (w.grid) layDetail(w, world); // capomap3: an invented world's own relief, cover, rivers and towns (generator version 2 on)
  dealWorld(world);
  return world;
}

/** The colours dealt for the world on show (capo-improve 3.3), or null for the old colours by code. */
let dealt = null;
/**
 * Deal the world's countries their colours by who touches whom at the start, by land or a narrow sea, so neighbours never
 * share one. fixed: { code: colour } colours that are their own (a scenario's, a custom country's, a founded one's; #rrggbb,
 * #rgb, rgb() or hsl()); the deal works round them. owner(id), if given, says who holds each province at the game's start
 * (a scenario's owners, a custom country's land), so the graph is the game's and not the map file's; else the file's countries.
 */
export function dealWorld(world, fixed = {}, owner = null) {
  const pairs = (m) => [...m].flatMap(([a, bs]) => bs.filter((b) => a < b).map((b) => [a, b])), fx = {};
  for (const [c, v] of Object.entries(fixed || {})) { const rgb = parseColour(v); if (rgb) fx[c] = rgb; }
  const list = typeof owner === "function" ? [...world.provinces.values()].map((p) => ({ id: p.id, country: owner(p.id) || p.country })) : [...world.provinces.values()];
  const d = dealCountries(list, pairs(world.neighbours), pairs(world.across), fx);
  world.dealt = { ...d, css: new Map([...d.colour].map(([c, rgb]) => [c, hex(rgb)])) };
  return (dealt = world.dealt);
}

let tile = null;
function hatch() {
  if (tile) return tile;
  tile = document.createElement("canvas"); tile.width = tile.height = 8;
  const c = tile.getContext("2d");
  c.strokeStyle = "rgba(255,244,214,.55)"; c.lineWidth = 1.4;
  c.beginPath(); c.moveTo(0, 8); c.lineTo(8, 0); c.moveTo(-2, 2); c.lineTo(2, -2); c.moveTo(6, 10); c.lineTo(10, 6); c.stroke();
  return tile;
}

const stripeTiles = new Map();
/**
 * Held land (ruling 180 (2)): broad stripes in the holder's colour, edged in ink, laid over the owner's colour. k undoes the
 * map's scale, so the stripes are the same size on screen at every zoom.
 */
function stripes(c, css, k) {
  if (!stripeTiles.has(css)) {
    const t = document.createElement("canvas"), x = t.getContext("2d"), n = 12;
    t.width = t.height = n;
    const band = (w, style) => { x.strokeStyle = style; x.lineWidth = w; x.beginPath(); for (const o of [-n, 0, n]) { x.moveTo(o, n); x.lineTo(o + n, 0); } x.stroke(); };
    band(6.4, "rgba(14,10,8,.55)"); band(4.2, css);
    stripeTiles.set(css, t);
  }
  const pat = c.createPattern(stripeTiles.get(css), "repeat");
  pat.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0]));
  return pat;
}

let dots = null;
/** The second mark: fine dots, for a country that has come to touch a neighbour of a like colour. */
function dotted() {
  if (dots) return dots;
  dots = document.createElement("canvas"); dots.width = dots.height = 6;
  const c = dots.getContext("2d");
  c.fillStyle = "rgba(14,20,22,.5)"; c.fillRect(1, 1, 2, 2); c.fillStyle = "rgba(255,244,214,.55)"; c.fillRect(4, 4, 1.5, 1.5);
  return dots;
}

/** A gentle colour for every owner code, the same on every machine: the dealt one where the world on show has dealt it. */
export function ownerColour(code) {
  const c = dealt?.css.get(code);
  if (c) return c;
  let h = 0;
  for (const c of code) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `hsl(${(h * 137.508) % 360} ${34 + (h % 5) * 6}% ${36 + (h % 7) * 3}%)`;
}

/**
 * Draw a world on a canvas and keep it moving.
 * o.owner(id) gives each province's owner code; o.pick(province) is called on a tap; o.picked() names the chosen one.
 * o.still(), if given, holds every frame while it returns true (the game hidden behind the launcher); the page calls redraw() after.
 * o.holder(id), if given, says who stands on a province held and not owned (story rules 13, ruling 180): it is hatched in the
 * holder's colour over the owner's, and fronts run between holders. o.fronts() gives the fronts' weights (rules 13's g.fronts),
 * for the teeth that point at the side under pressure. o.fixed(), if given, gives the game's own colours ({ code: colour }) and
 * the colours are dealt round them by o.owner, when the map starts and when it shows another world.
 */
/**
 * How far to move a view so it keeps to the land, along one axis (beta-2 review, Capo 6): a and b are the screen's edges and lo
 * and hi the land's, in the world's units. A screen narrower than the land keeps each edge within the land but for a margin of
 * a sixth of the screen; a wider one keeps the land whole on it. Answers the step (0 when the view is fine).
 */
export function onLand(a, b, lo, hi) {
  const half = (b - a) / 2, m = half / 3, c = (a + b) / 2;
  let l = lo - m + half, h = hi + m - half;
  if (l > h) [l, h] = [h, l];
  return Math.max(l, Math.min(h, c)) - c;
}
export function worldMap(canvas, world, o) {
  const ctx = canvas.getContext("2d"), probe = document.createElement("canvas").getContext("2d");
  const base = document.createElement("canvas"), bctx = base.getContext("2d");
  const WARM = 30, CLOSE = 16, view = { x: 0, y: 0, s: 1 }, touches = new Map(), FLAT = "capo-map-flat", read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  let queued = false, moved = 0, last = null, pinch = null, drawn = null, settle = 0, layers = null, signature = "", later = 0, wide = 1, lit = null, timed = [], pieces = null, ratio = devicePixelRatio || 1, tries = 0, retry = 0, held = false;
  const dealFor = (w) => (o.fixed ? dealWorld(w, o.fixed() || {}, o.owner) : w.dealt || dealWorld(w));
  dealt = dealFor(world);
  // capomotion: what a province shows until its moment is told ({ owner, holder }), so its colour waits for the march
  const staged = new Map();
  let stagedKey = 0;
  const ownerNow = (id) => (staged.has(id) ? staged.get(id).owner : o.owner(id));
  const holderNow = (id) => (staged.has(id) ? staged.get(id).holder || staged.get(id).owner : o.holder?.(id) || o.owner(id));
  const colourOf = (who) => o.colour?.(who) || ownerColour(who);
  /** Flat for now: the player's own choice is kept; a slow verdict only for this version and thirty days, then tried again. */
  const flatNow = () => {
    const v = read(FLAT);
    if (!v) return false;
    if (v === "1") return true;
    let j = null; try { j = JSON.parse(v); } catch { /* an old verdict, kept with no date: tried again */ }
    if (j?.v === VERSION && Date.now() - Date.parse(j.slow) < 30 * 864e5) return true;
    try { localStorage.removeItem(FLAT); } catch { /* tried again next time too */ }
    return false;
  };

  // ---- the lit map: its own canvas under this one ----
  const theme = document.documentElement.dataset.theme, style = wear(read(STYLE_KEY), (theme ? theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches) ? "lamp" : "day"), cam = new Camera(); // the same style as the table games wear, in the page's light (styles hook)
  function light() {
    if (lit || flatNow() || !canDraw()) return;
    const under = document.createElement("canvas");
    try {
      under.setAttribute("aria-hidden", "true");
      Object.assign(under.style, { position: "fixed", inset: "0", width: "100%", height: "100%", display: "block" });
      const ground = new WorldGround(under), meshes = new Meshes(ground.g, { ...models(style.kit), ...capoModels() }); // capomap: Capo's own models beside the shared ones;
      canvas.before(under);
      lit = { under, ground, meshes, rgb: new Map(), key: "", fig: figures(eraOf(o.year?.() ?? 9999), shelf, (got) => { if (lit?.meshes === meshes) { meshes.add(got); redraw(); } }) }; // figures hook: sculpted ships by the year
      under.addEventListener("webglcontextlost", (e) => { e.preventDefault(); dark(); again(0); }); // a lost context is lit again when it comes back, or tried once more after five seconds
      under.addEventListener("webglcontextrestored", () => again(1));
      const wood = new Image(); wood.onload = () => { if (lit) { lit.ground.wood(wood); redraw(); } }; wood.src = "textures/walnut.webp";
      shape();
    } catch (e) { under.remove(); lit = null; console.warn("The lit map did not start; the drawn map stays:", e); }
  }
  function dark() { if (!lit) return; lit.under.remove(); lit.ground.destroy(); lit = null; drawn = null; redraw(); }
  /** Light the map again after a lost context: at once when it is restored, else after five seconds; twice a page at most. */
  function again(now) {
    clearTimeout(retry);
    if (tries >= 2) return;
    retry = setTimeout(() => { if (lit || flatNow()) return; tries++; timed = null; light(); if (lit) { layers = null; signature = ""; drawn = null; redraw(); mark(); } }, now ? 0 : 5000);
  }
  /** The world's shapes, sent once a world: every province's triangles, and the coast's cut edge. */
  function shape() {
    const list = [...world.provinces.values()].sort((a, b) => a.n - b.n), num = new Map(list.map((p) => [p.id, p.n]));
    const coast = world.sides.flatMap((ids, k) => (ids.length === 1 ? [[num.get(ids[0]), world.arcs[k]]] : []));
    lit.ground.load([world.width, world.height], list.map((p) => ({ rings: p.poly })), coast, (world.arcs.length % 97) / 7);
    lit.ground.relief(null); lit.key = ""; lit.ground.lakes(world.lakeRings); lit.dress = null; lit.heights = null; // capomap: lakes; the dressing is made when first needed
    lit.fine = 1; // capo-relief: 2 once the desktop pack's relief, twice the size, is on the ground
    if (world.relief) { const img = new Image(), w = world; img.onload = () => { if (lit && world === w) { if (lit.fine < 2) lit.ground.relief(img); lit.heights = img; redraw(); } }; img.src = world.relief; }
    if (world.relief && !world.made && (world.width === 4000 || world.high)) { // capo-relief: the real world, and a fan world with its own large relief; the dressing keeps reading the small picture
      const w = world, load = ([src, x]) => new Promise((ok, no) => { const img = new Image(); img.onload = () => ok([img, x]); img.onerror = no; img.src = src; });
      (world.high ? Promise.resolve(bundledRelief(bridge, world.relief, world.high)) : packRelief(bridge, world.relief)).then((k) => k && Promise.all(k.parts.map(load)).then((p) => { if (lit && world === w && lit.ground.reliefParts(p, k.w, k.h)) { lit.fine = 2; redraw(); } })).catch(() => { /* the map's own relief stays */ });
    }
    lit.ground.cover(null); lit.covers = null; // mapdata hook: what grows, on the real world
    if (world.made) { lit.ground.relief(pictureOf(world.made.relief)); lit.ground.cover(pictureOf(world.made.cover)); } // capomap3: an invented world's heights and cover, made from its own grid
    if (world.cover) { const img = new Image(), w = world; img.onload = () => { if (lit && world === w) { lit.ground.cover(img); lit.covers = img; redraw(); } }; img.src = world.cover; }
  }
  /** A colour as three numbers, whatever way it was written. */
  const rgbOf = (text) => {
    if (!lit.rgb.has(text)) { probe.fillStyle = "#000"; probe.fillStyle = text; const h = probe.fillStyle; lit.rgb.set(text, h[0] === "#" ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : h.match(/[\d.]+/g).slice(0, 3).map(Number)); }
    return lit.rgb.get(text);
  };
  /** The map tilts as it comes close: flat for the whole world, a model of the country you look at. */
  /** How far the land stands above the sea, in the world's own units: about six screen points, never a cliff. */
  const rise = (s = view.s) => (lit ? Math.min(2.4, 6 / s) : 0);
  const tilt = (s = view.s) => (lit ? Math.max(0, Math.min(1, (s / wide - 1.25) / 3.2)) * 0.62 : 0);
  /** 0 the world, 1 a region, 2 a country, 3 a province (the close band): what is drawn and named depends on it. */
  const band = (s = view.s) => (s < wide * 2.2 ? 0 : s < wide * 6.5 ? 1 : s < wide * CLOSE ? 2 : 3);
  // The page's own lines lie on the land's top; the camera has no vanishing point here, so one plain transform places them.
  const frame = (v, d) => { const t = tilt(v.s), ct = Math.cos(t), my = canvas.clientHeight / 2; return [d * v.s, d * v.s * ct, -v.x * v.s * d, d * (my - (v.y * v.s + my) * ct - rise(v.s) * v.s * Math.sin(t))]; };
  const lay = (c, v, d) => { const [a, e, x, y] = frame(v, d); c.setTransform(a, 0, 0, e, x, y); };
  const spot = (mx, my) => { const [a, e, x, y] = frame(view, 1); return [a * mx + x, e * my + y]; };
  const size = () => { const r = canvas.getBoundingClientRect(), d = (ratio = devicePixelRatio || 1); canvas.width = base.width = Math.round(r.width * d); canvas.height = base.height = Math.round(r.height * d); drawn = null; return [r.width, r.height]; };
  // the whole world on a wide screen; on a tall phone, the middle of it at a size that can be read
  const fit = () => {
    // a made world says where its middle is and how much of its height to show, in hundredths; the real one is fitted by eye
    const [cw, ch] = size(), tall = cw < ch, [px, py, ph] = world.view || [54, 42, 86], high = (world.height * ph) / 100;
    wide = Math.min(cw / world.width, ch / high);
    view.s = tall ? (ch / high) * 0.62 : wide;
    const [mx, my] = [(world.width * px) / 100, (world.height * py) / 100];
    view.x = mx - cw / 2 / view.s; view.y = my - ch / 2 / view.s;
    // side to side the world is never cut on one edge and left short on the other: centred when it fits, edge to edge when it is wider
    const span = cw / view.s;
    view.x = span >= world.width ? (world.width - span) / 2 : Math.max(0, Math.min(world.width - span, view.x));
    clamp();
  };
  // beta-2 review (Capo 6): the view is kept on the land, so no zoom or drag leaves the screen blank. Zoomed in, each edge of the
  // screen stays within the land's bounds but for a small margin; zoomed out past the land, the land stays whole on the screen.
  // Measured on the screen as drawn (at(), tilt and all), so a tilted close view is held as surely as a flat one.
  let landFor = null, landBox = null;
  const land = () => {
    if (landFor !== world) { landFor = world; const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of world.provinces.values()) { const q = p.span || p.box; b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[2]); b[3] = Math.max(b[3], q[3]); } landBox = b[0] < b[2] && b[1] < b[3] ? b : [0, 0, world.width, world.height]; }
    return landBox;
  };
  const clamp = () => {
    const [cw, ch] = [canvas.clientWidth, canvas.clientHeight];
    view.s = Math.max(Math.min(cw / world.width, ch / world.height) * 0.9, Math.min(view.s, 60));
    if (!cw || !ch) return;
    view.x = Math.max(-world.width, Math.min(2 * world.width, view.x)); view.y = Math.max(-world.height, Math.min(2 * world.height, view.y)); // a view far off is first brought near
    const [x0, y0] = at(0, 0), [x1, y1] = at(cw, ch), L = land();
    view.x += onLand(x0, x1, L[0], L[2]); view.y += onLand(y0, y1, L[1], L[3]); // a step of the view moves what is shown by the same step, tilt or not
    const [dx, dy] = seaStep(); view.x += dx; view.y += dy;
  };
  /** Close in, open sea fills the screen with no name on it (the review's blank map): the view steps to the nearest land. */
  function seaStep() {
    if (band() < 2) return [0, 0]; // out far, the land's bounds keep land in sight
    const [x0, y0] = at(0, 0), [x1, y1] = at(canvas.clientWidth, canvas.clientHeight), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const near = [...world.provinces.values()].filter((p) => { const b = p.span || p.box; return b[2] >= x0 && b[0] <= x1 && b[3] >= y0 && b[1] <= y1; }); // a wide box may hold only sea here
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) { // is any of the screen land, on a grid of seven by seven?
      const mx = x0 + ((x1 - x0) * i) / 6, my = y0 + ((y1 - y0) * j) / 6;
      if (near.some((p) => { const b = p.span || p.box; return mx >= b[0] && mx <= b[2] && my >= b[1] && my <= b[3] && probe.isPointInPath(p.path, mx, my, "evenodd"); })) return [0, 0];
    }
    // none: the nearest point of any coast or border comes to the middle of the screen, the nearest boxes searched first
    const gapTo = (b) => { const ex = Math.max(b[0] - cx, 0, cx - b[2]), ey = Math.max(b[1] - cy, 0, cy - b[3]); return ex * ex + ey * ey; };
    let best = null, gap = Infinity;
    for (const [g, p] of [...world.provinces.values()].map((p) => [gapTo(p.span || p.box), p]).sort((a, b) => a[0] - b[0])) {
      if (g >= gap) break;
      for (const ring of p.poly || []) for (const [x, y] of ring) { const d = (x - cx) ** 2 + (y - cy) ** 2; if (d < gap) { gap = d; best = [x, y]; } }
    }
    return best ? [best[0] - cx, best[1] - cy] : [0, 0];
  }

  const at = (cx, cy) => { const [a, e, x, y] = frame(view, 1); return [(cx - x) / a, (cy - y) / e]; };

  // One path per owner and three line sets, made again only when someone's land changes hands.
  function build() {
    const owners = new Map(), fills = new Map(), holders = new Map(), held = new Map();
    const grow = (m, who, p) => {
      if (!m.has(who)) m.set(who, { path: new Path2D(), box: [Infinity, Infinity, -Infinity, -Infinity] });
      const f = m.get(who); f.path.addPath(p.path);
      const b = p.span || p.box; f.box = [Math.min(f.box[0], b[0]), Math.min(f.box[1], b[1]), Math.max(f.box[2], b[2]), Math.max(f.box[3], b[3])];
    };
    for (const p of world.provinces.values()) {
      const who = ownerNow(p.id), on = holderNow(p.id); owners.set(p.id, who); holders.set(p.id, on);
      grow(fills, who, p);
      if (on !== who) grow(held, on, p); // held, not owned: hatched in the holder's colour (ruling 180 (2))
    }
    const inner = new Path2D(), outer = new Path2D(), coast = new Path2D(), mine = new Path2D(), me = o.mine?.();
    // fronts: where land held by two countries at war meets, each drawn in both sides' colours, with teeth toward the side under pressure
    const weights = new Map(frontsOf({ fronts: o.fronts?.() }).map((f) => [`${f.a}|${f.b}`, f]));
    const fronts = [...frontArcs(world, (id) => holders.get(id), o.wars?.() || []).values()].map((f) => {
      const path = new Path2D(); for (const k of f.arcs) path.addPath(world.lines[k]);
      return { ...f, path, pressed: pressed(weights.get(`${f.a}|${f.b}`)) };
    });
    const ally = new Path2D(), friends = new Set(o.allies?.() || []); // keyless hook: the outer edge of the countries pledged to the player
    world.sides.forEach((ids, k) => {
      (ids.length < 2 ? coast : owners.get(ids[0]) === owners.get(ids[1]) ? inner : outer).addPath(world.lines[k]);
      // the edge of the player's land, coast included, outlined in silver
      if (me && ids.some((id) => owners.get(id) === me) && !(ids.length === 2 && owners.get(ids[0]) === owners.get(ids[1]))) mine.addPath(world.lines[k]);
      if (friends.size && ids.some((id) => friends.has(owners.get(id))) && !(ids.length === 2 && owners.get(ids[0]) === owners.get(ids[1]))) ally.addPath(world.lines[k]); // keyless hook
    });
    // a second mark where land changing hands has brought two like dealt colours together: the later code wears fine dots
    const dealtOf = (who) => (o.colour?.(who) ? null : dealt?.colour.get(who)), pairs = new Map();
    world.sides.forEach((ids) => { if (ids.length === 2) { const a = owners.get(ids[0]), b = owners.get(ids[1]); if (a !== b) pairs.set(a < b ? `${a}|${b}` : `${b}|${a}`, [a, b]); } });
    const marked = lateMarks(pairs.values(), dealtOf, [...(dealt?.mark || [])].filter(([, k]) => k).map(([c]) => c));
    const dotsPath = new Path2D();
    for (const who of marked) if (fills.has(who)) dotsPath.addPath(fills.get(who).path);
    // where each country's name goes: the middle of its largest body joined by land
    const spots = new Map(), lands = new Map();
    for (const [id, who] of owners) { if (!lands.has(who)) lands.set(who, []); lands.get(who).push(id); }
    for (const [who, ids] of lands) { const at = nameSpot(ids, (id) => world.neighbours.get(id), (id) => world.provinces.get(id)); spots.set(who, at && { ...at, curve: nameCurve(at, (id) => world.provinces.get(id)) }); } // capomap3: and the curve its name follows
    layers = { owners, holders, fills, held, inner, outer, coast, mine, fronts, ally, dots: marked.size ? dotsPath : null, spots };
    if (lit) litColours(true);
  }
  /** The lit map's colours, one texel a province: painted again when land changes hands, or when the page's colours change
   *  (a map view chosen: beta-1 review S5, friends and foes looked the same as the countries' own colours). */
  function litColours(now) {
    const owners = layers.owners, key = [...layers.fills.keys()].map((w) => o.colour?.(w) || "").join();
    if (!now && key === lit.colours) return;
    const bytes = new Uint8Array(world.provinces.size * 4);
    for (const p of world.provinces.values()) { const c = rgbOf(o.colour?.(owners.get(p.id)) || ownerColour(owners.get(p.id))); bytes.set([c[0], c[1], c[2], 255], p.n * 4); }
    lit.ground.paint(bytes); lit.bytes = bytes; lit.colours = key;
  }
  /** What stands on the lit map: the page's pieces, each the same size on the screen whatever the zoom (a little larger close in). */
  function stage(box) {
    lit.fig.era = eraOf(o.year?.() ?? 9999); // figures hook
    const b = band(), phone = canvas.clientWidth < 600, k = ((phone ? 28 : 36) / view.s) * Math.pow(view.s / wide, 0.22), list = [], pad = k * 2;
    for (const p of (pieces ||= o.pieces?.() || [])) {
      if ((p.band || 0) > b || (p.until ?? 9) < b) continue;
      if (p.fit) { const r = world.provinces.get(p.at)?.box; if (!r || Math.max(r[2] - r[0], r[3] - r[1]) * view.s < p.fit) continue; } // capomap: a town waits until its province is large enough to hold it
      const q = Array.isArray(p.at) ? p.at : world.provinces.get(p.at)?.label;
      if (!q || q[0] < box[0] - pad || q[0] > box[2] + pad || q[1] < box[1] - pad || q[1] > box[3] + pad) continue; // capomap: only what is in view
      const one = { m: lit.fig.pick(p.m, p.kind || 0, style, true), x: q[0] + (p.dx || 0) * k, y: q[1] + (p.dy || 0) * k, z: p.sea ? 0 : 1, s: k * (p.size || 1) * style.scale, t: p.turn || 0, rgb: p.owner ? rgbOf(o.colour?.(p.owner) || ownerColour(p.owner)) : p.rgb || null };
      list.push(one);
      if (p.pips && b > 0) list.push({ ...one, m: `${p.sea ? "f" : ""}pips${p.pips}`, rgb: null }); // capomap: strength pips, from the region band
    }
    // capomap: the land's dressing, close in: forest, hills, peaks, dunes, marsh, grass and ice, from the province's terrain or the real heights
    if (b === 3) fetchTowns(world, () => { pieces = null; drawn = null; redraw(); }); // capomap3: the smaller towns, once
    if (b >= 2) {
      if (!lit.dress) lit.dress = new Dressing(world);
      if (lit.heights && !lit.dress.heights) lit.dress.relief(heightsOf(lit.heights));
      if (lit.covers && !lit.dress.covers) lit.dress.cover(coverOf(lit.covers)); // mapdata hook
      list.push(...lit.dress.stand([box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad], view.s, k, b === 3 ? (phone ? 360 : 900) : phone ? 260 : 520, phone ? 66 : b === 3 ? 58 : 76, style.models || {})); // capomap3: denser close in
    }
    lit.meshes.set(list);
    return k;
  }
  /** capomap: the relief picture read back at a smaller size, heights and ice only, for the dressing. */
  function heightsOf(img) {
    const c = document.createElement("canvas"), w = 1024, h = Math.round((1024 * img.height) / img.width), x = c.getContext("2d", { willReadFrequently: true });
    c.width = w; c.height = h; x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, r = new Uint8Array(w * h), a = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) { r[i] = d[i * 4]; a[i] = d[i * 4 + 3]; }
    return { w, h, r, a };
  }
  /** mapdata hook: the land cover picture read back, one class a point. */
  function coverOf(img) {
    const c = document.createElement("canvas"), w = img.width, h = img.height, x = c.getContext("2d", { willReadFrequently: true });
    c.width = w; c.height = h; x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, w, h).data, k = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) k[i] = Math.min(15, (d[i * 4] + 8) >> 4);
    return { w, h, k };
  }
  /** One frame of the lit map. */
  function shine() {
    const d = Math.min(2, ratio), cw = canvas.clientWidth, ch = canvas.clientHeight, t = tilt(), [x0, y0] = at(0, 0), [x1, y1] = at(cw, ch);
    cam.set({ W: cw, H: ch, s: view.s, cx: view.x + cw / 2 / view.s, cy: view.y + ch / 2 / view.s, tilt: t, yaw: 0, q: 0 });
    const k = stage([x0, y0, x1, y1]), pad = k * 2;
    lit.meshes.cast([x0 - pad, y0 - pad, x1 - x0 + pad * 2, y1 - y0 + pad * 2], rise(), style.sun, k * 1.4);
    // capomap: close in, fine relief takes over where the picture runs out, so the heights stay lit more strongly than before
    const detail = Math.max(0, Math.min(1, (view.s / wide - 3.5) / 5));
    lit.ground.draw(cam, d, { style, relief: Math.max(0.2 + 0.25 * detail, Math.min(1, (wide * 2.4 * (lit.fine || 1)) / view.s)), detail, octaves: cw < 600 ? 3 : 4, rise: rise(), tint: o.landTint?.(style.map.tint) ?? style.map.tint, lamp: (u) => lit.meshes.lamp(u, true, style.sun) });
    lit.meshes.draw(cam, rise(), style);
  }

  // The whole map is painted into a hidden picture; moving and zooming slide and stretch that picture,
  // and the map is painted again once things are still.
  function paint() {
    const t0 = performance.now(), d = ratio, cw = base.width / d, ch = base.height / d, s = view.s, c = bctx;
    const sig = `${o.mine?.() || ""}:${o.wars?.() || ""}:${o.allies?.() || ""}:${stagedKey}:${o.fronts ? JSON.stringify(o.fronts() || null) : ""}:${[...world.provinces.keys()].map((id) => (o.holder ? `${ownerNow(id)}/${holderNow(id)}` : ownerNow(id))).join()}`;
    if (!layers || sig !== signature) { build(); signature = sig; pieces = null; }
    else if (lit) litColours(false);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, base.width, base.height);
    if (!lit) { c.fillStyle = "#16242b"; c.fillRect(0, 0, base.width, base.height); }
    lay(c, view, d);
    const [vx0, vy0] = at(0, 0), [vx1, vy1] = at(cw, ch), near = band();
    if (!lit) for (const [who, f] of layers.fills) {
      if (f.box[2] < vx0 || f.box[0] > vx1 || f.box[3] < vy0 || f.box[1] > vy1) continue;
      c.fillStyle = o.colour?.(who) || ownerColour(who); c.fill(f.path, "evenodd");
    }
    if (layers.dots) { const pat = c.createPattern(dotted(), "repeat"), k = 1 / (d * s); pat.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0])); c.fillStyle = pat; c.fill(layers.dots, "evenodd"); } // the second mark (capo-improve 3.3)
    if (o.tint) for (const p of world.provinces.values()) { const b = p.span || p.box, t = !(b[2] < vx0 || b[0] > vx1 || b[3] < vy0 || b[1] > vy1) && o.tint(p.id); if (t) { c.fillStyle = t; c.fill(p.path, "evenodd"); } } // features hook: a map view may tint single provinces
    // lakes, and rivers by rank: the great ones always, the lesser as the map comes close
    if (world.lakes) {
      if (lit) { c.strokeStyle = "rgba(30,52,64,.55)"; c.lineWidth = 0.7 / s; c.stroke(world.lakes); } else { c.fillStyle = "#16242b"; c.fill(world.lakes); } // capomap: the lit ground draws its own lakes; a fine shore line here
      c.strokeStyle = lit ? "rgba(62,104,128,.9)" : "rgba(22,36,43,.9)"; c.lineJoin = "round"; c.lineCap = "round";
      world.rivers.forEach((path, rank) => { if (rank <= near + (s > wide * 1.4 ? 1 : 0)) { c.lineWidth = Math.max(0.5, 1.9 - rank * 0.45) / s; c.stroke(path); } });
    }
    // capomap3: roads between towns, close in (a made world shows its few from the country band)
    if (lit && near >= (world.made ? 2 : 3)) { c.setLineDash([3 / s, 2 / s]); c.strokeStyle = "rgba(78,52,28,.72)"; c.lineWidth = 1.5 / s; c.stroke(roadsPath(world)); c.setLineDash([]); }
    // province lines faint, lines between owners stronger, the coast dark
    c.lineJoin = "round"; c.lineCap = "round";
    if (lit ? near > 0 : s > 0.6) { c.strokeStyle = lit ? "rgba(30,24,18,.3)" : "rgba(255,244,214,.16)"; c.lineWidth = 0.8 / s; c.stroke(layers.inner); } // province hairlines come with the zoom
    c.strokeStyle = "rgba(10,16,18,.55)"; c.lineWidth = 1.1 / s; c.stroke(layers.coast);
    // narrow seas, as faint dotted lines once the map is close enough to read them
    if (s > 1.4 && world.straits) { c.strokeStyle = "rgba(226,184,102,.45)"; c.lineWidth = 1.2 / s; c.setLineDash([2 / s, 4 / s]); c.stroke(world.straits); c.setLineDash([]); }
    // disputed areas: hatched, with a dashed edge, so they read as unsettled whatever the colours underneath
    if (world.disputes?.length) {
      // the pattern is undone from the map's scale so its lines stay the same size on screen at every zoom
      const pat = c.createPattern(hatch(), "repeat"), k = 1 / (d * s);
      pat.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0]));
      c.fillStyle = pat; c.strokeStyle = "rgba(255,244,214,.75)"; c.lineWidth = 1 / s; c.setLineDash([4 / s, 3 / s]);
      for (const a of world.disputes) {
        if (a.box[2] < vx0 || a.box[0] > vx1 || a.box[3] < vy0 || a.box[1] > vy1) continue;
        c.fill(a.path, "evenodd"); c.stroke(a.path);
      }
      c.setLineDash([]);
    }
    // held land: the holder's stripes over the owner's colour (ruling 180 (2)), under the borders
    for (const [who, f] of layers.held) {
      if (f.box[2] < vx0 || f.box[0] > vx1 || f.box[3] < vy0 || f.box[1] > vy1) continue;
      c.fillStyle = stripes(c, colourOf(who), 1 / (d * s)); c.fill(f.path, "evenodd");
    }
    if (lit) { c.strokeStyle = "rgba(24,18,14,.5)"; c.lineWidth = 3 / s; c.stroke(layers.outer); } // a firm border: ink under a pale line
    c.strokeStyle = lit ? "rgba(250,242,220,.86)" : "rgba(255,244,214,.7)"; c.lineWidth = (lit ? 1.2 : 1.4) / s; c.stroke(layers.outer);
    fronts(c, s, near);
    if (o.allies) { c.strokeStyle = "rgba(8,34,20,.7)"; c.lineWidth = 4.6 / s; c.stroke(layers.ally); c.strokeStyle = "#84f2ae"; c.lineWidth = 2.4 / s; c.stroke(layers.ally); } // keyless hook: pledged partners in green
    if (o.mine?.()) { c.strokeStyle = "#dfe5ec"; c.lineWidth = 2.2 / s; c.stroke(layers.mine); }
    threads(c, s);
    labels(c, cw, ch, layers.owners);
    drawn = { ...view };
    canvas.dataset.paintMs = Math.round(performance.now() - t0); // how long a full paint takes, for checking on slow phones
  }

  /**
   * The front lines (capo-improve 3.2): ink under, then the two sides' colours in turn along the line; from the region band,
   * teeth in the pressing side's colour point at the side under pressure. The line bows by itself when a province falls,
   * as it runs between holders.
   */
  function fronts(c, s, near) {
    const dash = 9 / s;
    c.lineJoin = "round"; c.lineCap = "butt";
    for (const f of layers.fronts) {
      c.strokeStyle = "rgba(14,10,8,.82)"; c.lineWidth = 7 / s; c.stroke(f.path);
      c.lineWidth = 4.2 / s; c.setLineDash([dash, dash]);
      c.strokeStyle = colourOf(f.a); c.lineDashOffset = 0; c.stroke(f.path);
      c.strokeStyle = colourOf(f.b); c.lineDashOffset = dash; c.stroke(f.path);
      c.setLineDash([]); c.lineDashOffset = 0;
      if (!f.pressed || near < 1) continue;
      const tri = new Path2D(), by = f.pressed === f.a ? f.b : f.a;
      for (const k of f.arcs) {
        const left = leftOf(world, k), into = left && layers.holders.get(left) === f.pressed;
        for (const [x0, y0, x1, y1, tx, ty] of teeth(world.arcs[k], { gap: 24 / s, size: 8 / s, left: !!into })) { tri.moveTo(x0, y0); tri.lineTo(tx, ty); tri.lineTo(x1, y1); tri.closePath(); }
      }
      c.fillStyle = colourOf(by); c.fill(tri); c.strokeStyle = "rgba(14,10,8,.85)"; c.lineWidth = 1.1 / s; c.stroke(tri);
    }
    c.lineCap = "round";
  }

  /** capomap: a mission's thread, home to where it goes: a dotted arc in the pin's colour, on the lit map and the flat one. */
  function threads(c, s) {
    const list = (pieces ||= o.pieces?.() || []).threads || [];
    c.setLineDash([4 / s, 4 / s]);
    for (const [a, b, rgb] of list) {
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(mx, my - d * 0.22, b[0], b[1]);
      c.strokeStyle = "rgba(14,20,22,.6)"; c.lineWidth = 3.4 / s; c.stroke(); c.strokeStyle = `rgb(${rgb.join(",")})`; c.lineWidth = 1.8 / s; c.stroke(); // dark under the colour, so it reads on any land
    }
    c.setLineDash([]);
  }

  function draw(now) {
    queued = false;
    if (o.still?.()) { held = true; return; } // the page is hidden (lane F: game.js passes still): nothing is drawn; redraw() once shown
    held = false;
    // the overlay follows the pixel ratio as well as the size (moving the window between screens), so its lines stay on the fill
    { const r = canvas.getBoundingClientRect(); if ((devicePixelRatio || 1) !== ratio || canvas.width !== Math.round(r.width * ratio) || canvas.height !== Math.round(r.height * ratio)) resized(); }
    const d = ratio, still = touches.size === 0 && performance.now() - settle > 140;
    if (!drawn || (still && (drawn.x !== view.x || drawn.y !== view.y || drawn.s !== view.s))) paint();
    else if (!still) { clearTimeout(later); later = setTimeout(redraw, 160); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (lit) {
      shine();
      // the first frames are timed: a device that drags gets the drawn map instead, and is remembered
      // (the quickest quarter of them is judged, so a busy moment on the page is not taken for a slow graphics card)
      // the first thirty frames are not judged (shaders compiling), nor any while the page is hidden; a verdict of slow is kept
      // with its date and this version, and the map is tried again when either changes
      if (timed && typeof now === "number") {
        if (document.hidden) timed.length = 0;
        else {
          timed.push(now);
          if (timed.length < WARM + 16) redraw();
          else { const t = timed.slice(WARM), gaps = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b), slow = gaps[gaps.length >> 2] > 30; timed = null; if (slow) { try { localStorage.setItem(FLAT, JSON.stringify({ slow: new Date().toISOString().slice(0, 10), v: VERSION })); } catch { /* timed again next time */ } dark(); return; } }
        }
      }
    } else { ctx.fillStyle = "#16242b"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    // the picture, slid and stretched to where the view is now
    const [a0, e0, x0, y0] = frame(drawn, d), [a1, e1, x1, y1] = frame(view, d), kx = a1 / a0, ky = e1 / e0;
    ctx.setTransform(kx, 0, 0, ky, x1 - x0 * kx, y1 - y0 * ky);
    ctx.drawImage(base, 0, 0);
    const chosen = o.picked?.(), hit = chosen && world.provinces.get(chosen);
    if (hit) { const s = view.s; lay(ctx, view, d); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.6 / s; ctx.stroke(hit.path); }
  }

  // country names when far out, province names when close in; nothing printed over anything else
  let lctx = null, ltaken = [];
  function labels(ctx, cw, ch, owners) {
    const d = ratio, s = view.s, taken = [], near = band(), chosen = o.picked?.();
    lctx = ctx; ltaken = taken;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    const put = (text, mx, my, px, weight, sure, lift = 0) => {
      const [x, y0] = spot(mx, my), y = y0 - lift;
      if (x < -40 || y < -20 || x > cw + 40 || y > ch + 20) return false;
      ctx.font = `${weight} ${px}px Georgia, serif`;
      const w = ctx.measureText(text).width, box = [x - w / 2 - 3, y - px / 2 - 2, x + w / 2 + 3, y + px / 2 + 2];
      if (!sure && taken.some((b) => b[0] < box[2] && box[0] < b[2] && b[1] < box[3] && box[1] < b[3])) return false;
      taken.push(box);
      ctx.strokeStyle = "rgba(14,20,22,.85)"; ctx.lineWidth = 3; ctx.strokeText(text, x, y);
      ctx.fillStyle = "#f3ead2"; ctx.fillText(text, x, y);
      return true;
    };
    // the chosen province is always named; then countries by size; then provinces, as the zoom allows
    const hit = chosen && world.provinces.get(chosen);
    if (hit && near > 0) put(hit.name, hit.label[0], hit.label[1], 12, 600, true, lit ? 13 : 0);
    let left = near ? 400 : 30; // the whole world names its thirty largest countries at most
    const said = new Map(), once = (text, mx, my, ...a) => { const [x, y] = spot(mx, my), was = said.get(text) || []; if (was.some(([u, v]) => Math.hypot(u - x, v - y) < 160) || !put(text, mx, my, ...a)) return false; said.set(text, [...was, [x, y]]); return true; }; // mapdata hook: a name is not printed twice side by side
    // a country's name, straight, in the middle of its largest body joined by land (capo-improve 3.1 A): Russia over Siberia
    // capomap3: written along a gentle curve through its land when the land is long enough on the screen to carry it, sized to it
    for (const [who, { area: a, at: q, curve }] of [...layers.spots].filter(([, v]) => v).sort((m, n) => n[1].area - m[1].area || (m[0] < n[0] ? -1 : 1))) {
      if (left <= 0 || a * s * s <= (near ? 700 : 1500)) continue;
      const text = o.name?.(who) || world.countries[who] || who;
      if (curve && near < 3 && curved(text, curve, cw, ch)) { left--; continue; }
      if (once(text, q[0], q[1], near > 1 ? 14 : 12, 600)) left--;
    }
    // mapdata hook: the real cities that stand are named under them, capitals and the larger first, the rest after the provinces
    const towns = lit && near > 0 ? (pieces ||= o.pieces?.() || []).filter((p) => p.name && (p.band || 0) <= near && (p.until ?? 9) >= near) : [], town = (p) => once(p.name, p.at[0], p.at[1], p.rank > 1 ? 10 : 11, p.rank > 1 ? "italic 500" : "italic 600", false, -11);
    for (const p of towns) if (p.rank < 2) town(p);
    if (near > 0) {
      const least = near > 1 ? 46 : 110; // a region names only its large provinces
      for (const p of world.provinces.values()) { const [x0, y0, x1, y1] = p.box; if ((x1 - x0) * s > least && (y1 - y0) * s > 14) once(p.name, p.label[0], p.label[1], 11, 500, false, lit ? 13 : 0); } // capomap: above the town that stands there
    }
    for (const p of towns) if (p.rank > 1) town(p); // mapdata hook
    // capomap3: rivers named along their course, from the country band; capobake: the real world's too, once their rank is drawn, each name once in a stretch of screen
    if (near > 1 && world.riverLines) {
      const writ = new Map();
      for (const r of world.riverLines) {
        if (near < (r.band || 2)) continue;
        const b = (r.box ||= boxOf(r.pts)), [bx0, by0] = spot(b[0], b[1]), [bx1, by1] = spot(b[2], b[3]);
        if (bx1 < 0 || by1 < 0 || bx0 > cw || by0 > ch) continue;
        const pts = r.pts.map(([x, y]) => spot(x, y)), len = pts.reduce((n, q, i) => (i ? n + Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) : 0), 0);
        if (len < 90 || pts.every(([x, y]) => x < 0 || y < 0 || x > cw || y > ch)) continue;
        const seen = pts.map(([x, y], i) => (x > 40 && y > 40 && x < cw - 40 && y < ch - 40 ? i : -1)).filter((i) => i >= 0);
        if (!seen.length) continue;
        const mid = seen[seen.length >> 1], part = pts.slice(Math.max(0, mid - 4), mid + 5), was = writ.get(r.name) || []; // the middle of what is on the screen, not of the whole line
        if (was.some(([u, v]) => Math.hypot(u - pts[mid][0], v - pts[mid][1]) < 280)) continue;
        if (writeAlong(ctx, r.name, part, 11, 500, taken, { fill: "#cfe6f2", ink: "rgba(12,30,40,.8)", italic: true, spacing: 0.3 })) writ.set(r.name, [...was, pts[mid]]);
      }
    }
  }
  /** capomap3: a country's name along its curve, its size by the length of its land on the screen; false where it will not fit. */
  function curved(text, curve, cw, ch) {
    const pts = curve.path.map(([x, y]) => spot(x, y)), len = Math.hypot(pts[16][0] - pts[0][0], pts[16][1] - pts[0][1]);
    if (pts.every(([x, y]) => x < -40 || y < -20 || x > cw + 40 || y > ch + 20)) return false;
    const px = Math.max(12, Math.min(band() > 1 ? 30 : 26, (len * 0.7) / (text.length * 0.95)));
    if (len < text.length * px * 0.75) return false;
    return writeAlong(lctx, text, pts, px, 600, ltaken, { spacing: 0.22 + Math.min(0.5, len / (text.length * px) / 6), fill: "rgba(243,234,210,.94)" });
  }

  // a page out of sight may get no animation frames, so a timer stands in when none comes
  const redraw = () => { if (queued) return; queued = true; const run = (t) => { if (queued) draw(t); }; requestAnimationFrame(run); setTimeout(run, 250); };
  const zoom = (f, cx, cy) => { settle = performance.now(); const [mx, my] = at(cx, cy); view.s *= f; clamp(); view.x = view.y = 0; const [x0, y0] = at(cx, cy); view.x = mx - x0; view.y = my - y0; clamp(); redraw(); }; // the point under the finger stays under it, tilt and all
  function pickAt(cx, cy) {
    const [mx, my] = at(cx, cy), inside = (b) => mx >= b[0] && mx <= b[2] && my >= b[1] && my <= b[3];
    const areas = (world.disputes || []).filter((a) => inside(a.box) && probe.isPointInPath(a.path, mx, my, "evenodd"));
    for (const p of world.provinces.values()) if (inside(p.span || p.box) && probe.isPointInPath(p.path, mx, my, "evenodd")) return { ...p, disputes: areas };
    return null;
  }
  const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener("pointerdown", (e) => { try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer the page did not see start */ } touches.set(e.pointerId, local(e)); moved = 0; last = local(e); if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  canvas.addEventListener("pointermove", (e) => {
    if (!touches.has(e.pointerId)) return;
    const p = local(e), before = touches.get(e.pointerId);
    touches.set(e.pointerId, p);
    if (touches.size === 2 && pinch) {
      const [a, b] = [...touches.values()], gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
      zoom(gap / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = gap; moved += 10; return;
    }
    moved += Math.abs(p[0] - before[0]) + Math.abs(p[1] - before[1]);
    settle = performance.now();
    view.x -= (p[0] - before[0]) / view.s; view.y -= (p[1] - before[1]) / view.s / Math.cos(tilt()); clamp(); redraw();
  });
  const up = (e) => {
    touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
    if (e.type === "pointerup" && moved < 6 && last) { const hit = pickAt(...last); o.pick?.(hit); redraw(); }
    last = null;
  };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0015), ...local(e)); }, { passive: false });
  canvas.addEventListener("dblclick", (e) => zoom(2, ...local(e)));
  // the place in the middle stays in the middle when the window changes size or a phone turns (beta-1 review: it jumped away)
  let was = [canvas.clientWidth, canvas.clientHeight];
  function resized() { const [ow, oh] = was, mx = view.x + ow / view.s / 2, my = view.y + oh / view.s / 2; size(); const cw = canvas.clientWidth, ch = canvas.clientHeight; if (ow && oh) { view.x = mx - cw / view.s / 2; view.y = my - ch / view.s / 2; } was = [cw, ch]; clamp(); redraw(); }
  addEventListener("resize", resized);
  // a change of pixel ratio with no resize (the window moved to another screen, the page zoomed): a query for the ratio now, set again each time
  const ratioWatch = () => { try { matchMedia(`(resolution: ${devicePixelRatio || 1}dppx)`).addEventListener("change", () => { resized(); ratioWatch(); }, { once: true }); } catch { /* the size check in draw() still catches it */ } };
  ratioWatch();
  if (typeof ResizeObserver === "function") { // the canvas's size in device pixels: it changes with the ratio too, where the browser can say so
    const watch = new ResizeObserver(() => { const r = canvas.getBoundingClientRect(); if ((devicePixelRatio || 1) !== ratio || canvas.width !== Math.round(r.width * ratio) || canvas.height !== Math.round(r.height * ratio)) resized(); });
    try { watch.observe(canvas, { box: "device-pixel-content-box" }); } catch { watch.observe(canvas); }
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && ((lit && timed) || held)) { held = false; redraw(); } });
  light(); fit(); redraw();
  // the switch between the lit map and the flat one, where the page has one (it is hidden where the device cannot light the map)
  const sw = document.getElementById("relief"), mark = () => { if (sw) { sw.hidden = !canDraw(); sw.setAttribute("aria-pressed", String(!!lit)); sw.setAttribute("aria-label", lit ? "Relief map with pieces. Press for the flat map." : "Flat map. Press for the relief map with pieces."); } };
  if (sw) sw.onclick = () => { api.flat(!!lit); mark(); };
  mark();
  const api = {
    redraw,
    /** Show another world on the same canvas. */
    world(w) { world = w; dealt = dealFor(w); staged.clear(); stagedKey++; pieces = null; layers = null; signature = ""; drawn = null; if (lit) shape(); fit(); redraw(); },
    /** The lit relief map, or the plain drawn one: the player's choice, kept. */
    get lit() { return !!lit; },
    flat(on) { try { if (on) localStorage.setItem(FLAT, "1"); else localStorage.removeItem(FLAT); } catch { /* this visit only */ } if (on) dark(); else { timed = null; light(); layers = null; signature = ""; drawn = null; redraw(); } },
    /**
     * Deal the colours again round a game's own (fixed: { code: colour }: a scenario's, a custom country's, a founded one's),
     * by who holds what at the game's start (start(id); the map's own owner when not given), or false for the old colours by
     * code (an older game).
     */
    deal(fixed = {}, start = o.owner) { dealt = fixed === false ? null : dealWorld(world, fixed, start); if (fixed === false) world.dealt = null; layers = null; signature = ""; drawn = null; redraw(); },
    // ---- for site/capomotion.js: where things are on the screen, and a province's colour held until its moment is told ----
    /** A province on the screen, in CSS pixels: its middle and about half its size. */
    place(id) { const p = world.provinces.get(id); if (!p) return null; const [x, y] = spot(p.label[0], p.label[1]); return { x, y, r: Math.max(8, Math.min(60, (Math.min(p.box[2] - p.box[0], p.box[3] - p.box[1]) * view.s) / 2)) }; },
    /** A point of the map on the screen, in CSS pixels. */
    spot: (mx, my) => spot(mx, my),
    /** The map's transform to CSS pixels now: [a, e, x, y] for setTransform(a, 0, 0, e, x, y). */
    frame: () => frame(view, 1),
    /** Where a country's name stands, on the screen (the middle of its largest body), or null. */
    spotOf(code) { const q = layers?.spots.get(code)?.at; if (!q) return null; const [x, y] = spot(q[0], q[1]); return Object.assign([x, y], { x, y, r: 24 }); }, // read as a point or as [x, y]
    /** capomap3: what the close band adds to a province's card, in words: { towns: [names, the chief first], rivers: [names] }. */
    facts: (id) => facts(world, id),
    /** The front between two countries at war as it is drawn now: its lines, each [[x, y], ...] in map units. */
    lines(a, b) { const f = layers?.fronts.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a)); return f ? f.arcs.map((k) => world.arcs[k]) : []; },
    /** Paint provinces with a holder's stripes on another canvas (one whose transform is its own pixel ratio), at alpha. */
    paintHeld(c, ids, code, alpha = 1) {
      const d = c.getTransform().a, [a, e, x, y] = frame(view, 1), path = new Path2D();
      for (const id of ids) { const p = world.provinces.get(id); if (p) path.addPath(p.path); }
      c.save(); c.globalAlpha *= alpha; c.transform(a, 0, 0, e, x, y); c.fillStyle = stripes(c, colourOf(code), 1 / (d * view.s)); c.fill(path, "evenodd"); c.restore();
    },
    /** A province's neighbours by land, and every province's id. */
    near: (id) => world.neighbours.get(id) || [],
    ids: () => [...world.provinces.keys()],
    /** Who owns and who stands on a province by the game now (not what is shown while a moment waits). */
    ownerAt: (id) => o.owner(id),
    holderAt: (id) => o.holder?.(id) || o.owner(id),
    /** A country's colour on the map now. */
    colourOf: (code) => colourOf(code),
    /** Show a province as it was ({ owner, holder }) until let(): its colour waits for the march. */
    hold(id, shown) { if (!world.provinces.has(id) || !shown) return; staged.set(id, shown); stagedKey++; drawn = null; redraw(); },
    /** Show provinces as the game has them now: the ids given, or every one held back. */
    let(ids) { const list = ids === undefined ? [...staged.keys()] : [].concat(ids); let n = 0; for (const id of list) if (staged.delete(id)) n++; if (n) { stagedKey++; drawn = null; redraw(); } return n; },
    /** How many provinces wait for their moment. */
    get waiting() { return staged.size; },
    /** Paint again now: land has changed hands, so the picture is out of date. */
    refresh: () => { drawn = null; pieces = null; redraw(); },
    zoomBy: (f) => zoom(f, canvas.clientWidth / 2, canvas.clientHeight / 2),
    reset: () => { fit(); redraw(); },
    /** Centre on a province and zoom so it fills about a third of the screen. */
    show(id) {
      const p = world.provinces.get(id); if (!p) return;
      const [x0, y0, x1, y1] = p.box, cw = canvas.clientWidth, ch = canvas.clientHeight;
      view.s = Math.min(cw / (x1 - x0), ch / (y1 - y0)) / 3; clamp();
      view.x = (x0 + x1) / 2 - cw / 2 / view.s; view.y = (y0 + y1) / 2 - ch / 2 / view.s; clamp(); settle = 0; redraw();
    },
  };
  Object.defineProperty(canvas, "capoMap", { value: api, configurable: true }); // the handle, for shots and checks in a browser (tools/shots.mjs)
  return api;
}
