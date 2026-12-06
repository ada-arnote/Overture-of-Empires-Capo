// SPDX-License-Identifier: AGPL-3.0-or-later
// The close band of Capo's map (capo-improve 3.1 and 3.4), split from site/worldmap.js: what an invented world's own detail
// gives the map (relief, cover, rivers and towns from src/map/worlddetail.js), the smaller towns of the real world fetched
// when first needed, roads between towns, and names written along a curve: a country's along its land, a river's along
// its course. Looks only: no rule reads any of it.
import { closeFacts, riversBy, roadsOf, worldDetail } from "../src/map/worlddetail.js";
import { lettersAlong } from "../src/map/countrylabel.js";

/**
 * An invented world's detail, laid on its unpacked map: rivers by rank as paths (as maps/waters.json gives the real one),
 * no lakes, its towns as its cities, the named rivers of each province, and the relief and cover as pictures for the lit
 * ground. w: the world as made (makeWorld), world: as unpacked. A world of generator version 1 is left as it was.
 */
export function layDetail(w, world) {
  const d = worldDetail(w);
  if (!d) return null;
  world.rivers = [0, 1, 2, 3].map(() => new Path2D()); world.lakes = new Path2D(); world.lakeRings = [];
  for (const r of d.rivers) smooth(world.rivers[r.rank], r.pts);
  world.cities = d.towns; world.riverNames = riversBy(w, d);
  world.riverLines = d.rivers.filter((r) => r.name && r.pts.length > 5).map((r) => ({ name: r.name, rank: r.rank, pts: r.pts }));
  world.made = { relief: d.relief, cover: d.cover };
  return d;
}

/**
 * The real world's river names (maps/waters.json from tools/relief.py --waters): names, the greater first; of, each river
 * line's name (an index, or -1); by, each province's named rivers. Gives the card's facts their rivers, and the close band
 * its names along a river's course: a line is named once the map draws its rank (band), from the region band on.
 */
export function layWaters(world, waters) {
  if (!Array.isArray(waters?.names) || !Array.isArray(waters.of)) return;
  const names = waters.names;
  world.riverNames = Object.fromEntries(Object.entries(waters.by || {}).map(([id, ks]) => [id, ks.map((k) => names[k]).filter(Boolean)]));
  world.riverLines = [];
  waters.rivers.forEach(([rank, ...d], i) => {
    const name = names[waters.of[i]];
    if (!name || d.length < 12) return;
    const pts = [];
    let x = 0, y = 0;
    for (let k = 0; k < d.length; k += 2) { x += d[k]; y += d[k + 1]; pts.push([x / 10, y / 10]); }
    world.riverLines.push({ name, rank, band: Math.max(2, rank), pts, box: boxOf(pts) });
  });
}

/** The box round a line's points: [x0, y0, x1, y1]. */
export const boxOf = (pts) => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);

/** A line through points, rounded at its corners (through the middle of each step), so a river made on cells does not zigzag. */
function smooth(path, pts) {
  path.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) path.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  path.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
}

/** A picture ({ w, h, data } RGBA) as a canvas, for the lit ground and the dressing. */
export function pictureOf(p) {
  const c = document.createElement("canvas");
  c.width = p.w; c.height = p.h;
  c.getContext("2d").putImageData(new ImageData(p.data, p.w, p.h), 0, 0);
  return c;
}

/**
 * The real world's smaller towns (maps/towns.json, rank 3), fetched once when the map first comes that close; done() is
 * called when they are in. Kept apart from world.cities, so a province's town and a country's capital read as before.
 */
export function fetchTowns(world, done) {
  if (!world.townsUrl || world.towns3) return;
  world.towns3 = [];
  fetch(world.townsUrl).then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (!j) return;
    world.towns3 = j.cities.map(([name, x, y, rank, at]) => ({ name, x: x / 10, y: y / 10, rank, at }));
    world.roads = null; done();
  }).catch(() => { /* the band shows the larger cities only */ });
}

/**
 * capo-relief: the real world's relief at twice the size, from the desktop app's relief-high pack (tools/relief.py
 * --large), as two halves side by side: { w, h, parts: [[url, x], ...] }, or null where the pack is not installed or
 * there is no app (the website). b: the page's bridge. Never throws.
 */
export const RELIEF_PACK = Object.freeze({ id: "relief-high", w: 4096, h: 3000, parts: [["relief-west.webp", 0], ["relief-east.webp", 2048]] });
/** The large relief that ships with the desktop app (maps/relief-high-*.webp, the relief-high pack's files): beside the map's
 *  own maps/relief.webp. base: that relief's address. Only in the app (b.packs); the website keeps the map's own relief. */
export function bundledRelief(b, base, size = null) {
  if (!b?.packs || typeof base !== "string" || !base) return null;
  // a fan world (maps/worlds/<id>/) brings its own large relief beside its own relief.webp, at the size its world.json gives
  const k = size ? { w: size[0], h: size[1], parts: [["relief-west.webp", 0], ["relief-east.webp", size[0] / 2]] } : RELIEF_PACK, at = (f) => base.replace(/[^/]+$/, `relief-high-${f.replace(/^relief-/, "")}`);
  return { w: k.w, h: k.h, parts: k.parts.map(([f, x]) => [at(f), x]) };
}
/** The large relief: the signed relief-high pack when one is installed, else the copy the app ships (bundledRelief), else null. */
export function packRelief(b, base = "") {
  if (!b?.packs?.status || !b.packs.url) return Promise.resolve(bundledRelief(b, base));
  const k = RELIEF_PACK;
  return Promise.resolve().then(() => b.packs.status()).then((st) => ((st?.packs || []).some((p) => p.id === k.id && p.version && !p.why)
    ? { w: k.w, h: k.h, parts: k.parts.map(([f, x]) => [b.packs.url(k.id, f), x]) } : bundledRelief(b, base)), () => bundledRelief(b, base));
}

/** Every town on a world: its cities and, once fetched, its smaller towns. */
export const townsOn = (world) => (world.towns3?.length ? [...(world.cities || []), ...world.towns3] : world.cities || []);

/** The roads of a world, as one path, worked out once its towns are in (src/map/worlddetail.js roadsOf). */
export function roadsPath(world) {
  const list = townsOn(world);
  if (world.roads && world.roads.n === list.length) return world.roads.path;
  const touch = (a, b) => (world.neighbours.get(a) || []).includes(b), path = new Path2D();
  for (const [i, j] of roadsOf(list, touch, world.width / (world.made ? 20 : 130))) { // about 300 km on the real map; a made world's towns stand further apart
    const a = list[i], b = list[j], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = Math.hypot(b.x - a.x, b.y - a.y), bend = (((i * 7 + j * 13) % 5) - 2) * 0.05 * d;
    path.moveTo(a.x, a.y); path.quadraticCurveTo(mx - ((b.y - a.y) / (d || 1)) * bend, my + ((b.x - a.x) / (d || 1)) * bend, b.x, b.y); // a road bends a little, never a ruled line
  }
  world.roads = { n: list.length, path };
  return path;
}

/** What the close band adds to a province's card, in words: { towns, rivers }. */
export const facts = (world, id) => closeFacts({ ...world, cities: townsOn(world) }, id);

/**
 * A name written letter by letter along a line on the screen. ctx: set to the device's pixels; pts: the line in screen
 * points; px: the letters' size; taken: boxes already used, so nothing is printed over anything else. Returns false where the
 * line is too short or the room is taken (the caller may print it straight instead).
 */
export function writeAlong(ctx, text, pts, px, weight, taken, { fill = "#f3ead2", ink = "rgba(14,20,22,.85)", spacing = 0.18, italic = false } = {}) {
  ctx.font = `${italic ? "italic " : ""}${weight} ${px}px Georgia, serif`;
  const chars = [...text], widths = chars.map((ch) => ctx.measureText(ch).width);
  // read left to right: a line that runs right to left is turned round
  if (pts[pts.length - 1][0] < pts[0][0]) pts = pts.slice().reverse();
  const at = lettersAlong(pts, widths, px * spacing);
  if (!at) return false;
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of at) { box[0] = Math.min(box[0], p.x - px * 0.6); box[1] = Math.min(box[1], p.y - px * 0.6); box[2] = Math.max(box[2], p.x + px * 0.6); box[3] = Math.max(box[3], p.y + px * 0.6); }
  if (taken.some((b) => b[0] < box[2] && box[0] < b[2] && b[1] < box[3] && box[1] < b[3])) return false;
  taken.push(box);
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
  for (const pass of [0, 1]) chars.forEach((ch, i) => {
    const p = at[i];
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
    if (pass) { ctx.fillStyle = fill; ctx.fillText(ch, 0, 0); } else { ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.strokeText(ch, 0, 0); }
    ctx.restore();
  });
  return true;
}
