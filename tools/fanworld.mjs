// SPDX-License-Identifier: AGPL-3.0-or-later
// Import a fan world map into Capo (ruling 188 (2) and (4)): one command a world. The map goes in as regions drawn as
// polygons (a Pax Historia preset capture, or GeoJSON in lon and lat or in any flat coordinates) or as a painted region
// map (an image with a colour a region, read by tools/fanworld.py segment); a Capo world comes out in maps/worlds/<id>/:
//   world.json   provinces, countries, neighbours and narrow seas, in the shape of maps/world.json, with the fan map's credit
//   cities.json  towns, as maps/cities.json: each province's chief town by its name, and the map's own named places
//   waters.json  rivers, traced downhill on the heights, as maps/waters.json
//   relief.webp, relief-high-west.webp, relief-high-east.webp   the heights, as maps/ has them (the large one 4096 across)
//   cover.webp   what grows, in maps/cover.webp's classes
// It lists the world in maps/worlds/index.json and gives each file its row in CREDITS.csv. The sources, and what is read
// out of them, are kept outside the repository, in --raw (by default ../3d-sources/fanworlds/<id>/).
//   node tools/fanworld.mjs <id> --pax <capture.json> [--seed s]
//   node tools/fanworld.mjs <id> --geojson <file> [--lonlat] --title "<preset title>"
//   node tools/fanworld.mjs <id> --painted <image> --hints <hints.json>
// Options: --names <file> (the world's own names over the source's: tools/fanworld-names/), --redraw <cells> (move every
// line by smooth noise, so no outline of the source ships: ruling 188 (5)), --seed <text>, --raw <folder>.
// A painted map's hints: { title, preset, crop: [x0, y0, x1, y1], mask: [[x0, y0, x1, y1], ...] (legends, titles),
// names: [[x, y, "name"], ...] (a point inside each named region, in the image's pixels), countries: { "name": ["region", ...] },
// places: [[x, y, "name"], ...], fill: [{ name, rg, rb }] (one-colour land that is one place) }. Needs Python with NumPy, SciPy and Pillow for the pictures.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rows } from "./check.mjs";
import { fanWorld } from "../src/map/fanworld.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATE = new Date().toISOString().slice(0, 10);
/** How every fan map's maker is named: the owner's licences forbid naming the authors, so no name, user id or link is kept. */
export const LICENSED = "licensed fan map (author not named, by the licence)";

/** The command line: { id, flags }. */
function args(argv) {
  const [id, ...rest] = argv, flags = {};
  for (let i = 0; i < rest.length; i++) if (rest[i].startsWith("--")) { const k = rest[i].slice(2), v = rest[i + 1] && !rest[i + 1].startsWith("--") ? rest[++i] : true; flags[k] = v; }
  return { id, flags };
}

/** A Pax Historia preset as captured (documents read from its store): its regions, countries, places and credit. */
export function fromPax(cap) {
  const docs = cap.documents || {}, key = (re) => Object.keys(docs).find((k) => re.test(k));
  const base = docs[key(/^simplePresets\/[^/]+$/)] || {}, ver = docs[key(/^simplePresets\/[^/]+\/versions\/[^/]+$/)] || {}, round = docs[key(/\/rounds\/0$/)] || {}, geo = docs[key(/^map-geometry\//)];
  if (!geo?.geometry) throw new Error("This capture has no map-geometry document: the regions' shapes are not in it.");
  const title = (base.title || ver.title || "").replace(/^Copy of /, "");
  const owner = new Map(), colours = {};
  for (const [name, c] of Object.entries(round.countryDescriptions || {})) { for (const r of c.regionsOwned || []) owner.set(String(r), name.trim()); if (c.color) colours[name.trim()] = c.color; }
  const regions = Object.keys(geo.geometry).sort((a, b) => Number(a) - Number(b) || (a < b ? -1 : 1)).map((k) => {
    const g = geo.geometry[k], shape = typeof g.geometry === "string" ? JSON.parse(g.geometry) : g.geometry, mid = typeof g.centroid === "string" ? JSON.parse(g.centroid) : g.centroid;
    const polys = shape.type === "Polygon" ? [shape.coordinates] : shape.type === "MultiPolygon" ? shape.coordinates : [];
    const info = ver.regionData?.[k] || {}, water = g.type === "Ocean" || g.type === "Strait";
    return { key: k, name: (info.name || `Region ${k}`).trim(), country: water ? "" : owner.get(k) || "", water, polys, tags: [...(info.tags || []), g.type === "Mountain" ? "mountain" : ""].filter(Boolean), mid: mid?.coordinates };
  });
  const places = Object.values(round.mapFeatures || {}).filter((f) => f.type === "coordinate" && f.location && f.name && !(f.tags || []).includes("battalion")).map((f) => ({ name: f.name.trim(), at: [f.location.longitude, f.location.latitude] }));
  return { title, preset: title, author: LICENSED, geo: true, regions, colours, places, credit: `Fan map from the Pax Historia preset ${title}: ${LICENSED}. Fair-use fan content for the beta (ruling 33 as amended).` };
}

/** GeoJSON: each feature a region, properties.name and properties.country (or nation, owner); water: properties.water. */
export function fromGeoJson(gj, o) {
  const regions = gj.features.filter((f) => /Polygon/.test(f.geometry?.type)).map((f, k) => {
    const p = f.properties || {}, g = f.geometry;
    return { key: String(k), name: String(p.name || p.NAME || `Region ${k + 1}`).trim(), country: String(p.country || p.nation || p.owner || "").trim(), water: !!p.water, tags: [].concat(p.tags || p.terrain || []), polys: g.type === "Polygon" ? [g.coordinates] : g.coordinates };
  });
  // a flat map's y runs down the page; GeoJSON's runs up
  if (!o.lonlat) for (const r of regions) r.polys = r.polys.map((poly) => poly.map((ring) => ring.map(([x, y]) => [x, -y])));
  return { title: o.title || "Fan map", preset: o.preset || "", author: LICENSED, geo: !!o.lonlat, regions, colours: {}, credit: `Fan map from the Pax Historia preset ${o.title}: ${LICENSED}. Fair-use fan content for the beta (ruling 33 as amended).` };
}

/** A painted map, read into cells by tools/fanworld.py segment: its regions named from the hints. */
export function fromPainted(seg, hints) {
  const { W, H } = seg, of = Int32Array.from(seg.of), names = seg.regions.map(() => ""), [x0, y0, x1, y1] = seg.crop, sx = W / (x1 - x0), sy = H / (y1 - y0);
  const cell = ([x, y]) => [Math.floor((x - x0) * sx), Math.floor((y - y0) * sy)];
  const tags = seg.regions.map(() => []);
  for (const [x, y, name, more] of hints.names || []) {
    const [cx, cy] = cell([x, y]); let k = cx >= 0 && cy >= 0 && cx < W && cy < H ? of[cy * W + cx] : -1;
    for (let r = 1; k < 0 && r <= 3; r++) for (let dy = -r; dy <= r && k < 0; dy++) for (let dx = -r; dx <= r && k < 0; dx++) { const u = cx + dx, v = cy + dy; if (u >= 0 && v >= 0 && u < W && v < H) k = of[v * W + u]; } // a label just off its land
    if (k >= 0 && !names[k]) { names[k] = name.trim(); tags[k] = [].concat(more || []); }
  }
  // fill: land painted in one colour that is a single named place, not islands (One Piece's Red Line): every region still unnamed
  // whose painted colour has red at least rg over green and rb over blue takes that name (hints.fill: [{ name, rg, rb, except: [region numbers that are brown islands] }])
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(String(h || "#000000").slice(i, i + 2), 16));
  for (const f of hints.fill || []) seg.regions.forEach((r, k) => { const [R, G, B] = rgb(r.colour); if (!names[k] && !(f.except || []).includes(k) && R - G >= f.rg && R - B >= f.rb) names[k] = f.name; });
  const country = new Map();
  for (const [c, list] of Object.entries(hints.countries || {})) for (const n of list) country.set(n, c);
  let unnamed = 0;
  const regions = seg.regions.map((r, k) => ({ key: String(k), name: names[k] || `Unnamed land ${++unnamed}`, country: country.get(names[k]) || "", water: false, tags: [...(r.tags || []), ...tags[k]], polys: [] }));
  return {
    title: hints.title, preset: hints.preset || hints.title, author: LICENSED, geo: false, regions, colours: {},
    places: (hints.places || []).map(([x, y, name]) => ({ name, at: cell([x, y]).map((v) => v + 0.5) })),
    grid: { W, H, of, rough: Uint8Array.from(seg.rough) },
    credit: `Fan map: ${hints.title}, ${LICENSED}. Fair-use fan content for the beta (ruling 33 as amended).`,
  };
}

/**
 * A world's own names over the source's (ruling 188 (7) and (8)): names = { regions: { source number or old name: new name },
 * countries: { old: new }, canon: [region or country names that are the series' own] }. With canon given, every region is
 * marked canon or fan.
 */
export function rename(src, names) {
  const reg = names.regions || {}, cty = names.countries || {}, canon = new Set(names.canon || []);
  for (const r of src.regions) {
    r.name = reg[r.key] || reg[r.name] || r.name;
    if (r.country) r.country = cty[r.country] || r.country;
    if (names.canon) r.origin = canon.has(r.name) || canon.has(r.country) ? "canon" : "fan";
  }
  src.colours = Object.fromEntries(Object.entries(src.colours || {}).map(([c, v]) => [cty[c] || c, v]));
  return src;
}

/** The world's rows in CREDITS.csv, one a file: added, or made again where the file's row is there. */
function credit(id, src, files) {
  const at = path.join(ROOT, "CREDITS.csv"), text = readFileSync(at, "utf8"), nl = text.includes("\r\n") ? "\r\n" : "\n";
  const q = (s) => (/[",]/.test(s) ? `"${String(s).replace(/"/g, '""')}"` : String(s));
  const maker = LICENSED, from = `fan map from the Pax Historia preset ${src.title}, ${LICENSED}`;
  const what = {
    "world.json": [`The provinces of the ${src.title} fan world`, "regions laid on a grid of cells and traced into provinces, countries, neighbours and narrow seas by tools/fanworld.mjs"],
    "cities.json": [`Towns of the ${src.title} fan world`, "each province's chief town at its best site, named after it, and the map's own named places, by tools/fanworld.mjs"],
    "waters.json": [`Rivers of the ${src.title} fan world`, "traced downhill on the made heights by tools/fanworld.mjs; no river is from the fan map"],
    "relief.webp": [`Heights of the ${src.title} fan world for Capo's relief map`, "made from the fan map's coastlines (high inland, low at the coast) and its terrain hints by tools/fanworld.mjs and tools/fanworld.py, at half the large relief's size"],
    "relief-high-west.webp": [`The western half of the ${src.title} fan world's large relief`, "as relief.webp, at 4096 across, the western half"],
    "relief-high-east.webp": [`The eastern half of the ${src.title} fan world's large relief`, "as relief.webp, at 4096 across, the eastern half"],
    "cover.webp": [`What grows on the ${src.title} fan world`, "a class a point from each province's ground word (and its latitude on a map of the globe), by tools/fanworld.mjs"],
  };
  const keep = text.split(/\r?\n/).filter((l) => l.trim() && !files.some((f) => rows(l)[0]?.[0] === `maps/worlds/${id}/${f}`)); // other rows exactly as they stand
  for (const f of files) keep.push([`maps/worlds/${id}/${f}`, what[f][0], maker, "fan content, fair use (beta)", from, DATE, what[f][1]].map(q).join(","));
  writeFileSync(at, keep.join(nl) + nl);
}

/** maps/worlds/index.json: every fan world, by id, with its title and size. */
function list(id, src, world) {
  const at = path.join(ROOT, "maps", "worlds", "index.json"), old = existsSync(at) ? JSON.parse(readFileSync(at, "utf8")) : { worlds: [] };
  const entry = { id, title: src.title, preset: src.preset, author: LICENSED, provinces: world.provinces.length, countries: Object.keys(world.countries).length, url: `maps/worlds/${id}/world.json` };
  const worlds = [...old.worlds.filter((w) => w.id !== id), entry].sort((a, b) => (a.id < b.id ? -1 : 1));
  writeFileSync(at, JSON.stringify({ about: "Fan worlds for the beta (ruling 33 as amended, ruling 188): made by tools/fanworld.mjs from fan maps, credited in CREDITS.csv", worlds }, null, 1) + "\n");
}

function python(...a) {
  for (const py of [process.env.PYTHON, "python", "python3"].filter(Boolean)) {
    try { return execFileSync(py, ["-I", path.join(ROOT, "tools", "fanworld.py"), ...a], { stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 26 }).toString(); } catch (e) { if (e.code !== "ENOENT") throw e; }
  }
  throw new Error("Python was not found: the pictures need tools/fanworld.py (NumPy, SciPy, Pillow).");
}

async function main() {
  const { id, flags } = args(process.argv.slice(2));
  if (!id || !/^[a-z0-9-]{2,24}$/.test(id) || !(flags.pax || flags.geojson || flags.painted)) {
    console.log("node tools/fanworld.mjs <id> --pax <capture.json> | --geojson <file> [--lonlat] --title T | --painted <image> --hints <hints.json>  [--seed s] [--raw dir]");
    process.exit(1);
  }
  const raw = path.resolve(flags.raw || path.join(ROOT, "..", "..", "3d-sources", "fanworlds", id)), out = path.join(ROOT, "maps", "worlds", id);
  mkdirSync(raw, { recursive: true }); mkdirSync(out, { recursive: true });
  let src;
  if (flags.pax) src = fromPax(JSON.parse(readFileSync(flags.pax, "utf8")));
  else if (flags.geojson) src = fromGeoJson(JSON.parse(readFileSync(flags.geojson, "utf8")), { lonlat: !!flags.lonlat, title: flags.title, preset: flags.preset });
  else {
    const hints = JSON.parse(readFileSync(flags.hints, "utf8"));
    python("segment", path.resolve(flags.painted), path.resolve(flags.hints), raw, String(flags.cells || 1024));
    const seg = JSON.parse(readFileSync(path.join(raw, "segments.json"), "utf8"));
    seg.of = new Int32Array(readFileSync(path.join(raw, "segments.i32")).buffer.slice(0));
    seg.rough = new Uint8Array(readFileSync(path.join(raw, "rough.u8")));
    src = fromPainted(seg, hints);
  }
  if (flags.names) rename(src, JSON.parse(readFileSync(flags.names, "utf8")));
  // what was read out of the source, kept beside it for the record
  writeFileSync(path.join(raw, "regions.json"), JSON.stringify({ title: src.title, preset: src.preset, author: src.author, regions: src.regions.map((r) => ({ name: r.name, country: r.country, water: r.water, tags: r.tags })) }, null, 1));
  const made = fanWorld(src, { seed: flags.seed || id, redraw: Number(flags.redraw) || 0 });
  const { W, H, K, relief, land, cover, ice } = made.raster, grey = new Uint8Array(relief.w * relief.h);
  for (let i = 0; i < grey.length; i++) grey[i] = relief.data[i * 4];
  writeFileSync(path.join(raw, "relief.u8"), grey); writeFileSync(path.join(raw, "land.u8"), land); writeFileSync(path.join(raw, "cover.u8"), cover); writeFileSync(path.join(raw, "ice.u8"), ice);
  writeFileSync(path.join(raw, "meta.json"), JSON.stringify({ W, H, K, geo: !!src.geo, seed: made.world.fan.seed }));
  python("relief", raw, out);
  writeFileSync(path.join(out, "world.json"), JSON.stringify(made.world));
  writeFileSync(path.join(out, "cities.json"), JSON.stringify(made.cities));
  writeFileSync(path.join(out, "waters.json"), JSON.stringify(made.waters));
  list(id, src, made.world);
  credit(id, src, ["world.json", "cities.json", "waters.json", "relief.webp", "relief-high-west.webp", "relief-high-east.webp", "cover.webp"]);
  console.log(JSON.stringify({ id, out: path.relative(ROOT, out), raw, ...made.report, merged: made.report.merged.length, lost: made.report.lost }, null, 1));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message || e); process.exit(1); });
