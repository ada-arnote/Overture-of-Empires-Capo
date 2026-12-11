// SPDX-License-Identifier: AGPL-3.0-or-later
// Log the Hunter x Hunter wiki's canon places on the fan world (ruling 190): reads tools/fanworld-names/hxh-places.json and adds each
// placed row to maps/worlds/hxh/cities.json as a named place (rank 2), on land near its parent. Safe to run again: a name already there is kept.
//   node tools/hxhplaces.mjs --raw <folder with land.u8>   (the fan world's raw folder, outside the repository)
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const flag = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined; };
const raw = flag("raw") || path.resolve(ROOT, "../../3d-sources/fanworlds/hxh");
const W = 1024, CELL = 4; // the land mask: 1024 across, a cell is 4 map units
const land = readFileSync(path.join(raw, "land.u8"));
const file = path.join(ROOT, "maps/worlds/hxh/cities.json");
const text = readFileSync(file, "utf8"), nl = text.includes("\r\n") ? "\r\n" : "\n";
const doc = JSON.parse(text), world = JSON.parse(readFileSync(path.join(ROOT, "maps/worlds/hxh/world.json"), "utf8"));
const rows = JSON.parse(readFileSync(path.join(ROOT, "tools/fanworld-names/hxh-places.json"), "utf8")).rows;

const lc = (s) => s.toLowerCase();
const at = new Map(doc.cities.map((c) => [lc(c[0]), c])); // name -> city
const prov = new Map(world.provinces.map((p) => [lc(p.name), p]));
const onLand = (x, y) => x >= 0 && y >= 0 && x < W * CELL && land[Math.floor(y / CELL) * W + Math.floor(x / CELL)] === 1;
const apart = (x, y, d) => doc.cities.every((c) => Math.hypot(c[1] / 10 - x, c[2] / 10 - y) >= d);
const hash = (s) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

function home(parent) {
  const c = at.get(lc(parent)); if (c) return { x: c[1] / 10, y: c[2] / 10, id: c[4] };
  const p = prov.get(lc(parent)); if (p) return { x: p.label[0], y: p.label[1], id: p.id };
  const code = Object.keys(world.countries).find((k) => lc(world.countries[k]) === lc(parent)); // a country: the middle of its provinces' labels
  const ps = world.provinces.filter((q) => q.country === code);
  if (ps.length) return { x: ps.reduce((s, q) => s + q.label[0], 0) / ps.length, y: ps.reduce((s, q) => s + q.label[1], 0) / ps.length, id: ps[0].id };
  return null;
}
const report = { added: [], kept: [], unplaced: [], covered: [], failed: [] };
for (const [name, kind, parent, basis] of rows) {
  if (basis === "covered") { report.covered.push(name); continue; }
  if (basis === "unplaced") { report.unplaced.push(name); continue; }
  if (at.has(lc(name))) { report.kept.push(name); continue; }
  const h = home(parent); if (!h) { report.failed.push(`${name} (no parent ${parent})`); continue; }
  let spot = null; const a0 = hash(name) % 360;
  for (let r = kind === "site" ? 6 : 10; r <= 90 && !spot; r += 5)
    for (let k = 0; k < 24 && !spot; k++) {
      const a = ((a0 + k * 15) * Math.PI) / 180, x = Math.round(h.x + r * Math.cos(a)), y = Math.round(h.y + r * Math.sin(a));
      if (onLand(x, y) && apart(x, y, 5)) spot = [x, y];
    }
  if (!spot) { report.failed.push(`${name} (no land near ${parent})`); continue; }
  const c = [name, spot[0] * 10, spot[1] * 10, 2, h.id]; doc.cities.push(c); at.set(lc(name), c); report.added.push(name);
}
doc.cities.sort((a, b) => a[3] - b[3] || (a[4] < b[4] ? -1 : a[4] > b[4] ? 1 : a[0] < b[0] ? -1 : 1));
writeFileSync(file, JSON.stringify(doc).replace(/\n/g, nl)); // JSON.stringify has no newlines: the file keeps its one line
console.log(Object.fromEntries(Object.entries(report).map(([k, v]) => [k, v.length])));
if (report.failed.length) console.log("failed:", report.failed.join("; "));
