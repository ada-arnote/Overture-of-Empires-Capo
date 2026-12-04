// SPDX-License-Identifier: AGPL-3.0-or-later
// Makes the three invented bundles in this folder for the import trial (tools/import-trial.mjs, test/import-trial.test.mjs).
// All of it is our own: the text is written here, and each map is drawn from our own maps/world.json, as plain shapes in
// true longitude and latitude. Run it again only to change them: node test/fixtures/import/make.mjs
//   amber-coast.json   a map inside, CC BY 4.0, an invented country on real coordinates
//   salt-roads.zip     the bundle and its map as two files in a zip, CC BY 4.0
//   no-licence.json    a map inside (base64), no licence: it imports for your own use, and the shelf refuses it
// Each map is one shape a country (or a piece of one): the hull of the land its provinces hold, joined by land.
// The hulls overlap at the edges; the smallest comes first in the file, so it wins where they meet.
import { readFileSync, writeFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import { ourProvinces } from "../../../src/import/flow.js";
import { crc32 } from "../../../src/import/zip.js";
import { unmiller } from "../importbundle.js";

const here = new URL("./", import.meta.url);
const world = JSON.parse(readFileSync(new URL("../../../maps/world.json", import.meta.url), "utf8"));

/** The convex hull of points, by the monotone chain. */
function hull(points) {
  const p = [...new Map(points.map((q) => [`${q[0]},${q[1]}`, q])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of [...p].reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
}
const area = (r) => Math.abs(r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0)) / 2;
const r3 = (n) => Math.round(n * 1000) / 1000;

/** Our world as hull shapes: [{owner (a country's name), ring (lon, lat)}], smallest first. rename: {code: their name}. */
function shapes(rename = {}) {
  const provs = ourProvinces(world), byId = new Map(provs.map((p) => [p.id, p])), near = new Map(provs.map((p) => [p.id, []]));
  for (const [a, b] of world.neighbours) { near.get(a).push(b); near.get(b).push(a); }
  const seen = new Set(), out = [];
  for (const p of provs) {
    if (seen.has(p.id)) continue;
    const group = [p]; seen.add(p.id);
    for (let i = 0; i < group.length; i++) for (const n of near.get(group[i].id)) { const q = byId.get(n); if (q.country === p.country && !seen.has(n)) { seen.add(n); group.push(q); } }
    const pts = (ps) => ps.flatMap((q) => q.rings.flat());
    const xs = pts(group).map(([x]) => x), wide = Math.max(...xs) - Math.min(...xs) > world.width / 3; // across the date line: one shape a province
    for (const part of wide ? group.map((q) => [q]) : [group]) {
      const ring = hull(pts(part));
      if (ring.length >= 3) out.push({ owner: rename[p.country] || world.countries[p.country], ring, size: area(ring) });
    }
  }
  return out.sort((a, b) => a.size - b.size || (a.owner < b.owner ? -1 : 1)).map(({ owner, ring }) => ({ owner, ring: [...ring, ring[0]].map(([x, y]) => unmiller(x, y, world.width).map(r3)) }));
}
/** A GeoJSON map from shapes, with invented boxes (lon, lat) put first so they win where they lie. */
function mapOf(list, boxes = []) {
  const box = ([w, s, e, n]) => [[w, s], [e, s], [e, n], [w, n], [w, s]];
  return { type: "FeatureCollection", features: [...boxes.map((b) => ({ owner: b.owner, ring: box(b.box) })), ...list].map((f, i) => ({ type: "Feature", properties: { id: `r${i + 1}`, owner: f.owner }, geometry: { type: "Polygon", coordinates: [f.ring] } })) };
}

const CC_BY = { id: "CC-BY-4.0", name: "Creative Commons Attribution 4.0", url: "https://creativecommons.org/licenses/by/4.0/" };

const amber = {
  schema: "sample-scenario-bundle/2", version: 2, mode: "full", exportedAt: "2026-12-01T09:00:00Z", license: CC_BY,
  hubOrigin: { postId: 4101, author: "M. Okafor-Lind", title: "The Amber Coast", bundleUrl: "https://example.org/bundles/amber-coast.json" },
  scenario: {
    name: "The Amber Coast", description: "A trading league holds the Baltic shore. Its neighbours want the ports, and the league wants to stay rich and free.",
    music: { game: [{ id: "tune-1" }] },
    features: { worldDirection: { scriptedEvents: "1925-06-01 The league calls its towns to a meeting in Riga." } },
  },
  data: {
    game: { country: "Amber League", startDate: "1925-03-01" },
    world: {
      ownerSchema: 4, author: "M. Okafor-Lind",
      startingTimelineText: "After the war the Baltic towns joined as one league. They trade in grain, timber and amber. Germany and Poland watch them closely.",
      simulationRules: "Trade matters more than armies here.",
      polityOverrides: { "Amber League": { name: "Amber League", color: "#d9a43a", note: "A league of merchant towns." } },
      relations: [{ a: "Amber League", b: "Poland", score: -50 }, { a: "Germany", b: "Poland", score: -30 }],
      agreements: [{ type: "Trade Agreement", parties: ["Amber League", "Sweden"] }],
      wars: [],
      countryStats: { "Amber League": { militaryPower: 20 }, Poland: { militaryPower: 60 }, Germany: { militaryPower: 80 } },
      units: [{ id: 1 }],
    },
  },
  assets: { regionsGeojson: { mode: "embedded", data: mapOf(shapes({ LVA: "Amber League", EST: "Amber League" })) }, cover: { mode: "embedded" } },
};

const salt = {
  schema: "sample-scenario-bundle/2", version: 2, mode: "full", exportedAt: "2026-12-01T10:00:00Z", license: CC_BY,
  hubOrigin: { postId: 4102, author: "J. Arvelo", title: "The Salt Roads", bundleUrl: "https://example.org/bundles/salt-roads.zip" },
  scenario: { name: "The Salt Roads", description: "Caravan towns on the edge of the desert band together to guard the salt roads." },
  data: {
    game: { country: "Saltmark", startDate: "1890-01-01" },
    world: {
      ownerSchema: 4, author: "J. Arvelo", mapCredit: "J. Arvelo",
      startingTimelineText: "The salt trade crosses the desert. A new league of caravan towns has just been founded in the south of Morocco and Algeria.",
      polityOverrides: { Saltmark: { name: "Saltmark", color: "#b07a43" } },
      wars: [{ a: "Saltmark", b: "Morocco" }],
    },
  },
  assets: { regionsGeojson: { mode: "embedded", path: "maps/regions.geojson" } },
};
const saltMap = mapOf(shapes(), [{ owner: "Saltmark", box: [-6, 27, 2, 30] }]);

const free = {
  schema: "sample-scenario-bundle/2", version: 2, mode: "full", exportedAt: "2026-12-01T11:00:00Z",
  hubOrigin: { postId: 4103, author: "T. Wendell", title: "A Quiet Century", bundleUrl: "https://example.org/bundles/quiet-century.json" },
  scenario: { name: "A Quiet Century", description: "A long peace in Europe, and what it costs to keep it." },
  data: { game: { country: "Switzerland", startDate: "1900-01-01" }, world: { ownerSchema: 4, author: "T. Wendell", startingTimelineText: "No great war has come. The old empires still stand, and talk instead of fight." } },
  assets: { regionsGeojson: { mode: "embedded", encoding: "base64", data: Buffer.from(JSON.stringify(mapOf(shapes()))).toString("base64") } },
};

/** A zip of [name, text] files, deflated, built byte by byte. */
function zipOf(files) {
  const enc = new TextEncoder(), locals = [], central = [];
  let at = 0;
  for (const [n, text] of files) {
    const data = enc.encode(text), packed = new Uint8Array(deflateRawSync(data)), name = enc.encode(n), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(8, 8, true); h.setUint32(14, crc, true); h.setUint32(18, packed.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(10, 8, true); c.setUint32(16, crc, true); c.setUint32(20, packed.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, at, true);
    locals.push(new Uint8Array(h.buffer), name, packed); central.push(new Uint8Array(c.buffer), name);
    at += 30 + name.length + packed.length;
  }
  const size = central.reduce((s, b) => s + b.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  return Buffer.concat([...locals, ...central, new Uint8Array(e.buffer)]);
}

writeFileSync(new URL("amber-coast.json", here), JSON.stringify(amber));
writeFileSync(new URL("salt-roads.zip", here), zipOf([["bundle.json", JSON.stringify(salt)], ["maps/regions.geojson", JSON.stringify(saltMap)]]));
writeFileSync(new URL("no-licence.json", here), JSON.stringify(free));
console.log("Wrote amber-coast.json, salt-roads.zip and no-licence.json.");
