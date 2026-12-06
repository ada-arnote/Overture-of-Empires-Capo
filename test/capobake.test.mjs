// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo's map re-baked from the phase 3 downloads (docs/plans/phase3-downloads.md): the rivers' names in maps/waters.json,
// GeoNames' towns in maps/towns.json, and the provinces' label points and date-line boxes in maps/world.json, with every
// province id, border and line as it was, so saves and scenarios open as before. And the relief-high pack: ETOPO's heights
// at 4096 by 3000 for the desktop app.
import { existsSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { inside } from "../src/map/countrylabel.js";
import { facts, layWaters, packRelief, RELIEF_PACK } from "../site/worldclose.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url));
const earth = JSON.parse(read("maps/world.json")), waters = JSON.parse(read("maps/waters.json")), towns = JSON.parse(read("maps/towns.json")).cities;
const ids = new Set(earth.provinces.map((p) => p.id)), byName = new Map(earth.provinces.map((p) => [`${p.country} ${p.name}`, p.id]));
const hash = (x) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 16);
const arcs = earth.arcs.map((d) => { const pts = []; let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; if (i === 0) { x = d[0]; y = d[1]; } pts.push([x, y]); } return pts; });
const polyOf = (p) => p.rings.map((r) => r.flatMap((k) => (k >= 0 ? arcs[k] : arcs[~k].slice().reverse())));

test("the re-bake keeps every province: the same ids in the same order, the same members, lines, borders and narrow seas", () => {
  // pinned from maps/world.json as it shipped before the re-bake (1426bb9): a change here would break saves and scenarios
  assert.equal(earth.provinces.length, 3000);
  assert.equal(hash(earth.provinces.map((p) => p.id)), "43980c4611447da6");
  assert.equal(hash(earth.provinces.map((p) => [p.id, p.country, p.members, p.rings])), "076c5d1d1878222e");
  assert.equal(earth.neighbours.length, 6575); assert.equal(earth.sea.length, 2034); assert.equal(earth.arcs.length, 9159);
});

test("each province's label stands inside it, and the three across the 180 degree line have a box of their larger side", () => {
  let off = 0;
  for (const p of earth.provinces) {
    const poly = polyOf(p), big = poly.reduce((a, r) => (r.length > a.length ? r : a), []);
    const wide = Math.max(...big.map((q) => q[0])) - Math.min(...big.map((q) => q[0])), high = Math.max(...big.map((q) => q[1])) - Math.min(...big.map((q) => q[1]));
    if (Math.min(wide, high) > 6) assert.ok(inside(poly, ...p.label), `${p.id} ${p.name} ${p.label}`); else if (!inside(poly, ...p.label)) off++; // a speck of an island may lose its point to whole units
  }
  assert.ok(off < 450, `${off}`);
  const boxed = earth.provinces.filter((p) => p.box);
  assert.deepEqual(boxed.map((p) => p.id).sort(), ["FJI-2619", "RUS-2321", "USA-3563"]);
  for (const p of boxed) { assert.ok(p.box[2] - p.box[0] < earth.width / 4, p.id); assert.ok(p.label[0] >= p.box[0] && p.label[0] <= p.box[2] && p.label[1] >= p.box[1] && p.label[1] <= p.box[3], p.id); }
});

test("the rivers have names: whole, one to a line, and each province lists the named rivers that run through it", () => {
  assert.equal(waters.of.length, waters.rivers.length);
  assert.ok(waters.names.length > 500, `${waters.names.length}`);
  for (const n of waters.names) assert.ok(n && !/\s\s|�|\0/.test(n), n);
  for (const k of waters.of) assert.ok(k === -1 || (Number.isInteger(k) && k < waters.names.length));
  for (const [id, ks] of Object.entries(waters.by)) { assert.ok(ids.has(id), id); assert.ok(ks.length && ks.every((k) => waters.names[k])); }
  for (const [rank] of waters.rivers) assert.ok([0, 1, 2, 3].includes(rank));
  const of = (place) => (waters.by[byName.get(place)] || []).map((k) => waters.names[k]);
  assert.ok(of("POL Lesser Poland").includes("Vistula"), of("POL Lesser Poland").join());
  assert.ok(of("POL Lubusz").includes("Oder"));
  assert.ok(of("EGY Aswan").includes("Nile") || Object.keys(waters.by).some((id) => id.startsWith("EGY") && waters.by[id].some((k) => waters.names[k] === "Nile")), "the Nile in Egypt");
  assert.ok(gzipSync(read("maps/waters.json")).length < 300 * 1024, "under the map guide, compressed");
});

test("the card's facts and the close band read the names: southern Poland has three towns and a river", () => {
  const world = { width: earth.width, cities: [] };
  layWaters(world, waters);
  world.towns3 = towns.map(([name, x, y, rank, at]) => ({ name, x: x / 10, y: y / 10, rank, at }));
  const id = byName.get("POL Lesser Poland"), f = facts(world, id);
  assert.ok(f.towns.length >= 3, f.towns.join()); assert.deepEqual(f.rivers.slice(0, 1), ["Vistula"]);
  const lines = world.riverLines.filter((r) => r.name === "Vistula");
  assert.ok(lines.length && lines.every((r) => r.band >= 2 && r.box[0] <= r.box[2] && r.pts.length >= 6));
  assert.ok(world.riverLines.some((r) => r.name === "Warta" && r.band === 3), "the lesser rivers named only close in");
  layWaters({}, { rivers: [] }); // an old waters file with no names leaves the world alone
});

test("towns: Natural Earth's and GeoNames' together, each once, in a province, none on top of another, under the map guide", () => {
  assert.ok(towns.length > 12000 && towns.length < 25000, `${towns.length}`);
  for (const [name, x, y, rank, at] of towns) { assert.equal(rank, 3); assert.ok(ids.has(at), at); assert.ok(name && !/\s\s|�/.test(name) && Number.isInteger(x) && Number.isInteger(y), name); }
  const seen = new Set();
  for (const [name, , , , at] of towns) { assert.ok(!seen.has(`${name} ${at}`), `${name} twice in ${at}`); seen.add(`${name} ${at}`); }
  const cell = new Map();
  for (const [, x, y] of towns) { const k = `${Math.floor(x / 40)},${Math.floor(y / 40)}`; cell.set(k, [...(cell.get(k) || []), [x, y]]); }
  let tight = 0;
  for (const [k, list] of cell) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (Math.hypot(list[i][0] - list[j][0], list[i][1] - list[j][1]) < 10) tight++;
  assert.ok(tight < 40, `${tight} pairs closer than a map unit`); // snapped onto land, a pair may come close
  const raw = read("maps/towns.json");
  assert.ok(gzipSync(raw).length < 300 * 1024, `${gzipSync(raw).length} bytes compressed`);
  assert.match(JSON.parse(raw).source, /GeoNames.*CC BY 4\.0/);
  const credits = read("CREDITS.csv").toString(), notices = read("NOTICES.md").toString();
  assert.match(credits, /^maps\/towns\.json,.*GeoNames.*CC-BY-4\.0/m); assert.match(notices, /maps\/towns\.json[^\n]*GeoNames[^\n]*CC BY 4\.0/);
  for (const f of ["maps/world.json", "maps/waters.json"]) assert.match(credits, new RegExp(`^${f.replace(".", "\\.")},`, "m"));
});

test("the relief-high pack: two WebP halves making 4096 by 3000, each under the one-file guide, credited; read only in the app, and only once installed", async () => {
  const size = (b) => [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]; // a WebP with alpha (VP8X): the canvas's size
  let across = 0;
  for (const [f, x] of RELIEF_PACK.parts) {
    const b = read(`packs/relief-high/${f}`);
    assert.equal(b.toString("latin1", 8, 16), "WEBPVP8X", f);
    assert.ok(b.length < 250 * 1000, `${f}: ${b.length} bytes`);
    assert.equal(x, across); const [w, h] = size(b); assert.equal(h, RELIEF_PACK.h); across += w;
  }
  assert.equal(across, RELIEF_PACK.w);
  assert.deepEqual([RELIEF_PACK.w / 2, RELIEF_PACK.h / 2], [2048, 1500], "twice maps/relief.webp each way");
  assert.match(read("CREDITS.csv").toString(), /^packs\/relief-high\/relief-west\.webp,.*ETOPO 2022/m);
  assert.match(read("packs/relief-high/CREDITS.txt").toString(), /ETOPO 2022.*CC0-1\.0/s);
  assert.equal(await packRelief(undefined), null, "the website: no bridge, no pack");
  assert.equal(await packRelief({ packs: { status: async () => ({ packs: [] }), url: () => "x" } }), null, "not installed");
  assert.equal(await packRelief({ packs: { status: async () => { throw new Error("no"); }, url: () => "x" } }), null, "a shell that fails");
  assert.equal(await packRelief({ packs: { status: async () => ({ packs: [{ id: "relief-high", version: "1.0.0", why: "Pack relief-high is not used: broken." }] }), url: () => "x" } }), null, "refused");
  // the app ships the large relief beside the map's own (owner, 6 December 2026: the pack is 388 kB, so it rides in the app until packs are signed)
  const base = "../maps/relief.webp", none = { packs: { status: async () => ({ packs: [] }), url: () => "x" } };
  const got = await packRelief(none, base);
  assert.deepEqual(got, { w: 4096, h: 3000, parts: [["../maps/relief-high-west.webp", 0], ["../maps/relief-high-east.webp", 2048]] }, "the app with no signed pack: its own copy");
  assert.equal(await packRelief(undefined, base), null, "the website keeps the map's own relief");
  assert.deepEqual((await packRelief({ packs: { status: async () => ({ packs: [{ id: "relief-high", version: "1.0.0" }] }), url: (id, f) => `/packs/${id}/${f}` } }, base)).parts[0], ["/packs/relief-high/relief-west.webp", 0], "a signed pack wins");
  for (const side of ["west", "east"]) assert.ok(existsSync(new URL(`../maps/relief-high-${side}.webp`, import.meta.url)), `maps/relief-high-${side}.webp ships`);
  const k = await packRelief({ packs: { status: async () => ({ packs: [{ id: "relief-high", version: "1.0.0", why: "" }] }), url: (id, f) => `overture://app/packs/${id}/${f}` } });
  assert.deepEqual(k, { w: 4096, h: 3000, parts: [["overture://app/packs/relief-high/relief-west.webp", 0], ["overture://app/packs/relief-high/relief-east.webp", 2048]] });
});
