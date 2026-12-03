// SPDX-License-Identifier: AGPL-3.0-or-later
// Zip bundles: the zip's directory read by our own code and entries inflated with DecompressionStream. The test zips
// are built here, byte by byte, with node:zlib for the deflated ones. Invented data only.
import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { ZIP, bundleFromZip, crc32, isZip, plainPath, readZip } from "../src/import/zip.js";

/** A zip from [{name, data (string or bytes), deflate, flags, size (a lie), crc (a lie)}]. */
function zipOf(files) {
  const enc = new TextEncoder(), locals = [], central = [];
  let at = 0;
  for (const f of files) {
    const data = typeof f.data === "string" ? enc.encode(f.data) : f.data, packed = f.deflate ? new Uint8Array(deflateRawSync(data)) : data, name = enc.encode(f.name);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, f.flags || 0, true); h.setUint16(8, f.deflate ? 8 : 0, true);
    h.setUint32(14, f.crc ?? crc32(data), true); h.setUint32(18, packed.length, true); h.setUint32(22, f.size ?? data.length, true); h.setUint16(26, name.length, true);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, f.flags || 0, true); c.setUint16(10, f.deflate ? 8 : 0, true);
    c.setUint32(16, f.crc ?? crc32(data), true); c.setUint32(20, packed.length, true); c.setUint32(24, f.size ?? data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, at, true);
    locals.push(new Uint8Array(h.buffer), name, packed); central.push(new Uint8Array(c.buffer), name);
    at += 30 + name.length + packed.length;
  }
  const size = central.reduce((n, b) => n + b.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  const parts = [...locals, ...central, new Uint8Array(e.buffer)], out = new Uint8Array(parts.reduce((n, b) => n + b.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const BUNDLE = { schema: "invented-scenario-bundle/2", scenario: { name: "Zipped" }, data: { game: { startDate: "1900-01-01" } }, assets: { regionsGeojson: { path: "maps/regions.geojson" } } };
const GEO = { type: "FeatureCollection", features: [{ properties: { owner: "France" }, geometry: { type: "Polygon", coordinates: [[[0, 40], [5, 40], [5, 45], [0, 45], [0, 40]]] } }] };

test("zip: a stored entry and a deflated one read back the same; the map file named by the bundle is read too", async () => {
  for (const deflate of [false, true]) {
    const z = zipOf([{ name: "readme.txt", data: "hello", deflate }, { name: "maps/", data: "" }, { name: "maps/regions.geojson", data: JSON.stringify(GEO), deflate }, { name: "my-bundle.json", data: JSON.stringify(BUNDLE), deflate }]);
    assert.ok(isZip(z));
    const r = await bundleFromZip(z);
    assert.ok(r.ok, r.why);
    assert.equal(r.name, "my-bundle.json"); assert.equal(r.raw.scenario.name, "Zipped");
    assert.deepEqual(r.raw.assets.regionsGeojson.data, GEO); assert.deepEqual(r.files, ["my-bundle.json", "maps/regions.geojson"]);
  }
  // several .json at the top: the one named bundle.json
  const two = await bundleFromZip(zipOf([{ name: "notes.json", data: "{}" }, { name: "bundle.json", data: JSON.stringify(BUNDLE), deflate: true }]));
  assert.ok(two.ok); assert.equal(two.name, "bundle.json");
  assert.match((await bundleFromZip(zipOf([{ name: "a.json", data: "{}" }, { name: "b.json", data: "{}" }]))).why, /several \.json/);
  assert.match((await bundleFromZip(zipOf([{ name: "deep/bundle.json", data: "{}" }]))).why, /no \.json file at the top/);
  assert.match((await bundleFromZip(zipOf([{ name: "bundle.json", data: "not json" }]))).why, /not JSON/);
});

test("zip: bombs are refused, by ratio before inflating and by counting while inflating", async () => {
  const zeros = new Uint8Array(20 * 1024 * 1024);
  const bomb = readZip(zipOf([{ name: "bundle.json", data: zeros, deflate: true }]));
  assert.equal(bomb.ok, false); assert.match(bomb.why, /zip bomb/);
  // a header that lies about the size: caught while inflating, before the output grows past it
  const liar = await bundleFromZip(zipOf([{ name: "bundle.json", data: new Uint8Array(500000).fill(32), deflate: true, size: 1000 }]));
  assert.equal(liar.ok, false); assert.match(liar.why, /zip bomb/);
  // a wrong check sum: refused as damaged
  const damaged = await bundleFromZip(zipOf([{ name: "bundle.json", data: JSON.stringify(BUNDLE), deflate: true, crc: 12345 }]));
  assert.equal(damaged.ok, false); assert.match(damaged.why, /damaged/);
  // more than 200 MB, all told, by the headers
  const big = readZip(zipOf([{ name: "a.json", data: "x", size: 150 * 1024 * 1024 }, { name: "b.json", data: "y", size: 150 * 1024 * 1024 }]));
  assert.equal(big.ok, false);
  assert.equal(ZIP.in, 80 * 1024 * 1024); assert.equal(ZIP.out, 200 * 1024 * 1024); assert.equal(ZIP.entries, 2000);
});

test("zip: bad paths, encrypted entries and too many entries are refused", async () => {
  for (const name of ["../bundle.json", "/etc/bundle.json", "a/../../b.json", "C:/x.json", "a\\b.json", "./b.json", "a//b.json"]) {
    assert.equal(plainPath(name), false, name);
    const r = readZip(zipOf([{ name, data: "{}" }]));
    assert.equal(r.ok, false, name); assert.match(r.why, /path/);
  }
  assert.ok(plainPath("maps/regions.geojson"));
  const enc = readZip(zipOf([{ name: "bundle.json", data: "{}", flags: 1 }]));
  assert.equal(enc.ok, false); assert.match(enc.why, /encrypted/);
  const twice = readZip(zipOf([{ name: "a.json", data: "{}" }, { name: "a.json", data: "{}" }]));
  assert.equal(twice.ok, false); assert.match(twice.why, /twice/);
  const many = readZip(zipOf([...Array(ZIP.entries + 1)].map((_, i) => ({ name: `f${i}.txt`, data: "" }))));
  assert.equal(many.ok, false); assert.match(many.why, /2000/);
  for (const junk of [new Uint8Array(0), new Uint8Array(100), new TextEncoder().encode("PK\x03\x04 not really")]) assert.equal(readZip(junk).ok, false);
  assert.equal(readZip(new Uint8Array(ZIP.in + 1)).ok, false);
});

test("zip: a zipped bundle imports exactly like its JSON", async () => {
  const { readFileSync } = await import("node:fs");
  const { importBundle, ourMap } = await import("../src/import/flow.js");
  const { inventedBundle } = await import("./fixtures/importbundle.js");
  const world = JSON.parse(readFileSync(new URL("../maps/world.json", import.meta.url), "utf8")), map = ourMap(world), b = inventedBundle(world);
  const z = await bundleFromZip(zipOf([{ name: "westmark.json", data: JSON.stringify(b), deflate: true }]));
  assert.ok(z.ok, z.why);
  const a = importBundle(JSON.parse(JSON.stringify(b)), map), c = importBundle(z.raw, map);
  assert.ok(a.ok && c.ok); assert.deepEqual(c.scenario, a.scenario);
});
