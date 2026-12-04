// SPDX-License-Identifier: AGPL-3.0-or-later
// A bundle with no map inside, imported on the other game's stock world map that the player gives from their own copy
// (plan 5.3). The map here is invented: a stand-in made from our own provinces, with made-up region ids. Overrides win
// over the map's own owners, claims become disputes, a wrong file is refused, the caps hold, and the file never reaches
// the saved scenario.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NO_MAP, STOCK_LINE, finish, importBundle, ourMap } from "../src/import/flow.js";
import { CAP, readStockMap } from "../src/import/bundle.js";
import { checkScenario } from "../src/story/scenarios.js";
import { importView } from "../site/importer.js";
import { inventedBundle, inventedStockMap } from "./fixtures/importbundle.js";

const world = JSON.parse(readFileSync(new URL("../maps/world.json", import.meta.url), "utf8"));
const map = ourMap(world), copy = (x) => JSON.parse(JSON.stringify(x));
const STOCK = inventedStockMap(world);
const idOf = (pred) => world.provinces.map((p, i) => [p, `FAK.${i}_1`]).filter(([p]) => pred(p)).map(([, id]) => id);
const PRT = idOf((p) => p.country === "PRT"), FRA1 = world.provinces.find((p) => p.country === "FRA");
const FRA1_REGION = idOf((p) => p === FRA1)[0];

/** The invented bundle with no map inside, its overrides and claims set on the stand-in's ids. */
function noMapBundle() {
  const b = inventedBundle(world, { geometry: false });
  b.data.world.regionOwnershipOverrides = Object.fromEntries(PRT.map((id) => [id, "Spain"]));
  b.data.world.regionClaimants = { [FRA1_REGION]: ["Germany"] };
  return b;
}
let once = null;
const imported = () => (once ||= importBundle(noMapBundle(), map, copy(STOCK)));
/** Every text in a value, keys too, as one string. */
const allText = (v) => JSON.stringify(v);

test("stock map: with no map given, the import stops and says how to go on, never naming the other game", () => {
  const r = importBundle(noMapBundle(), map);
  assert.equal(r.ok, false); assert.equal(r.stop, "no-map"); assert.equal(r.why, NO_MAP);
  assert.match(NO_MAP, /regions\.geojson/); assert.match(NO_MAP, /the other game/); assert.match(NO_MAP, /not kept/);
  assert.doesNotMatch(NO_MAP + STOCK_LINE, /historia/i);
});

test("stock map: overrides win over the map's own owners, and claims become disputes", () => {
  const r = imported();
  assert.ok(r.ok, r.why);
  const s = r.scenario;
  assert.ok(checkScenario(copy(s), (c) => map.held.has(c), (id) => map.ids.has(id)).ok);
  // the map says Portugal; the bundle's overrides say Spain, and they win
  for (const p of world.provinces.filter((q) => q.country === "PRT")) assert.equal(s.owners[p.id], "ESP", p.id);
  assert.ok(s.alt.gone.includes("PRT"));
  // the rest stands as the map has it: France keeps its land
  for (const p of world.provinces.filter((q) => q.country === "FRA")) assert.equal(s.owners[p.id], undefined, p.id);
  // Germany's claim on a French region: a dispute on our province under it
  const d = s.alt.disputes.add.find((x) => x.name === "France and Germany");
  assert.ok(d, "a France and Germany dispute"); assert.ok(d.provinces.includes(FRA1.id));
  assert.equal(d.note, "Held by France. Claimed by Germany.");
  // the report card and receipt say where the map came from
  assert.equal(r.form.stock, true); assert.equal(r.report.map, "stock-file"); assert.equal(r.report.stock, false);
  assert.ok(r.report.pass); assert.ok(r.report.score >= 95);
  assert.ok(r.receipt.kept.includes("map: the other game's stock world, from your own file; not kept"));
  // Westmark holds no land on the stock world: dropped, and listed
  assert.ok(r.report.dropped.includes("Westmark"));
});

test("stock map: the file never appears in the saved scenario", () => {
  const r = imported(), done = finish({ ...r.scenario, title: "Saved" }, map);
  assert.ok(done.ok, done.why);
  const t = allText(done.scenario);
  for (const bit of ["FAK.", "SEA.", "gid0", "typeId", "Fake ", "Open sea", "regions.geojson", "stock"]) assert.ok(!t.includes(bit), bit);
  // no coordinates either: the only numbers are ours (might, turns)
  assert.ok(!/-?\d+\.\d{3,}/.test(t), "no longitude or latitude");
  // the player's file is not changed by the import
  const mine = copy(STOCK);
  importBundle(noMapBundle(), map, mine);
  assert.deepEqual(mine, STOCK);
});

test("stock map: a wrong file is refused with a plain reason, and the bundle can still be tried again", () => {
  const tries = [
    [inventedBundle(world), /scenario bundle, not the world map/],
    [{ type: "Feature", properties: { id: "x", owner: "France" } }, /not a GeoJSON map/],
    [{ type: "FeatureCollection", features: [] }, /not a GeoJSON map/],
    [{ type: "FeatureCollection", features: [{ properties: { name: "x" }, geometry: null }] }, /an id and an owner/],
    [{ type: "FeatureCollection", features: [{ properties: { id: "x", owner: 7 } }] }, /an id and an owner/],
    [{ type: "FeatureCollection", features: [{ properties: { id: "x", owner: "" } }] }, /no region in it has an owner/],
    [{ type: "FeatureCollection", features: [{ properties: { id: "x", owner: "France" }, geometry: { type: "Point", coordinates: [0, 0] } }] }, /no regions this importer can read/],
    [[1, 2], /not the other game's world map/], ["regions", /not the other game's world map/], [7, /not the other game's world map/],
  ];
  for (const [bad, why] of tries) {
    const r = importBundle(noMapBundle(), map, bad);
    assert.equal(r.ok, false); assert.equal(r.stop, "stock"); assert.match(r.why, why);
    assert.doesNotMatch(r.why, /historia/i);
  }
  // a bundle with its own map ignores a stock map given beside it
  const own = importBundle(inventedBundle(world), map, { nonsense: true });
  assert.ok(own.ok, own.why); assert.equal(own.form.stock, false);
});

test("stock map: the caps and refused key names hold on the player's file", () => {
  // refused key names: left out, noted, nothing polluted
  const p = JSON.parse(`{"type":"FeatureCollection","__proto__":{"polluted":1},"features":[{"properties":{"id":"A.1_1","owner":"France","constructor":{"x":1}},"geometry":{"type":"Polygon","coordinates":[[[0,40],[5,40],[5,45],[0,45],[0,40]]]}}]}`);
  const notes = [];
  const s = readStockMap(p, notes);
  assert.ok(s.ok, s.why); assert.equal({}.polluted, undefined);
  assert.ok(notes.some((n) => /world map.*__proto__ refused/.test(n)));
  assert.ok(notes.some((n) => /constructor refused/.test(n)));
  const pr = importBundle(noMapBundle(), map, p);
  assert.ok(pr.ok, pr.why); assert.equal(pr.report.pass, false, "one small square covers little of ours");
  // the region and point caps cut the map, and say so
  const keep = { ...CAP };
  try {
    CAP.regions = 50;
    const r = importBundle(noMapBundle(), map, copy(STOCK));
    assert.ok(r.ok, r.why); assert.equal(r.form.regions.length, 50); assert.ok(r.receipt.trimmed.includes("map: cut to 50 regions"));
    CAP.regions = keep.regions; CAP.points = 500;
    const q = importBundle(noMapBundle(), map, copy(STOCK));
    assert.ok(q.ok, q.why); assert.ok(q.receipt.trimmed.includes("map: cut at 500 points"));
    // too much text in all: refused whole
    CAP.points = keep.points; CAP.chars = 20000;
    const t = importBundle(noMapBundle(), map, copy(STOCK));
    assert.equal(t.ok, false); assert.equal(t.stop, "stock"); assert.match(t.why, /too big to read safely/);
  } finally { Object.assign(CAP, keep); }
});

// ---- the page: a second file picker on no map, then the receipt ----
class E {
  constructor(tag) { Object.assign(this, { tagName: tag.toUpperCase(), kids: [], attrs: {}, style: {}, value: "", hidden: false, text: "" }); }
  append(...x) { this.kids.push(...x); }
  prepend(...x) { this.kids.unshift(...x); }
  replaceChildren(...x) { this.kids = x; }
  set textContent(t) { this.text = t; this.kids = []; }
  get textContent() { return this.text + this.kids.map((k) => (typeof k === "string" ? k : k.textContent)).join(""); }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener() {}
  focus() { focused = this; }
  click() { this.onclick?.(); }
  all() { return [this, ...this.kids.flatMap((k) => (typeof k === "string" ? [] : k.all()))]; }
  querySelector(sel) { return this.all().slice(1).find((e) => e.tagName === sel.toUpperCase()) || null; }
}
let focused = null;
const el = (tag, text, cls) => { const e = new E(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const button = (text, on, cls = "plain") => { const b = el("button", text, cls); b.onclick = on; return b; };
const fileOf = (name, value) => { const bytes = new TextEncoder().encode(JSON.stringify(value)); return { name, size: bytes.length, arrayBuffer: async () => bytes.buffer }; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test("stock map, the page: on no map it offers a second picker, then shows the receipt with the map line", async () => {
  const was = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => world });
  try {
    let saved = null;
    const v = importView({ el, button, toast() {}, back() {}, save: async (s) => { saved = s; }, ai: null, drafts: { read: () => null, keep() {}, drop() {} } });
    const status = v.all().find((e) => e.getAttribute("role") === "status");
    const bundleInput = v.all().find((e) => e.getAttribute("aria-label") === "Bundle file");
    bundleInput.files = [fileOf("bundle.json", noMapBundle())];
    await bundleInput.onchange();
    assert.equal(status.textContent, NO_MAP);
    const words = "Choose the other game's world map file (regions.geojson)";
    const pick = v.all().find((e) => e.tagName === "BUTTON" && e.textContent === words);
    assert.ok(pick, "the second picker");
    const input = v.all().find((e) => e.getAttribute("aria-label") === "The other game's world map file");
    assert.ok(input && input.type === "file" && input.hidden && /\.geojson/.test(input.accept));
    assert.match(v.textContent, /sent nowhere, and it is not kept/);
    await wait(80); assert.equal(focused, pick, "the keyboard lands on the picker");
    // a wrong file: the reason, and the picker stays
    input.files = [fileOf("regions.geojson", { type: "FeatureCollection", features: [] })];
    await input.onchange();
    assert.match(status.textContent, /not the other game's world map/);
    assert.ok(v.all().some((e) => e.tagName === "BUTTON" && e.textContent === words));
    // the right file: the receipt, with the map line on the report card and in the kept list
    const again = v.all().find((e) => e.getAttribute("aria-label") === "The other game's world map file");
    again.files = [fileOf("regions.geojson", STOCK)];
    await again.onchange();
    assert.match(status.textContent, /^Read: The Westmark Question\./);
    assert.ok(v.textContent.includes(STOCK_LINE));
    assert.ok(v.textContent.includes("map: the other game's stock world, from your own file; not kept"));
    v.all().find((e) => e.tagName === "BUTTON" && e.textContent === "Save the scenario").click();
    await wait(10);
    assert.ok(saved, "saved"); assert.ok(!allText(saved).includes("FAK."), "no region id in the saved scenario");
    assert.equal(saved.owners[world.provinces.find((p) => p.country === "PRT").id], "ESP");
  } finally { globalThis.fetch = was; }
});
