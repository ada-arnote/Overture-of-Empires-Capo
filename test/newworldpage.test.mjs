// SPDX-License-Identifier: AGPL-3.0-or-later
// The new-world offer on the import screen (site/importer.js): a far map's report card says so, the status line
// announces the offer, the button is a real button, and the new world shows what it holds and saves. Invented data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importView } from "../site/importer.js";
import { OFFER } from "../src/import/newworld.js";

const world = JSON.parse(readFileSync(new URL("../maps/world.json", import.meta.url), "utf8"));
const sq = (x, y) => [[[x, y], [x + 4, y], [x + 4, y + 4], [x, y + 4], [x, y]]];
const far = (projection) => ({
  schema: "sample-scenario-bundle/2", hubOrigin: { author: "Q. Maker", title: "The Glass Sea" }, license: { id: "CC-BY-4.0" },
  scenario: { name: "The Glass Sea", description: "Two crowns fight over a sea of glass." },
  data: { game: { startDate: "1600-04-01" }, world: { polityOverrides: { Velaria: { color: "#c02020" } }, ...(projection ? { projection } : {}) } },
  assets: { regionsGeojson: { data: { type: "FeatureCollection", features: [{ properties: { owner: "Velaria" }, geometry: { type: "Polygon", coordinates: sq(-30, 5) } }] } } },
});

// a small fake page, as in importdraft.test.mjs
class E {
  constructor(tag) { Object.assign(this, { tagName: tag.toUpperCase(), kids: [], attrs: {}, style: {}, on: {}, value: "", checked: false, hidden: false, text: "" }); }
  append(...x) { this.kids.push(...x); }
  prepend(...x) { this.kids.unshift(...x); }
  replaceChildren(...x) { this.kids = x; }
  set textContent(t) { this.text = t; this.kids = []; }
  get textContent() { return this.text + this.kids.map((k) => (typeof k === "string" ? k : k.textContent)).join(""); }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, f) { (this.on[t] ||= []).push(f); }
  focus() {}
  click() { return this.onclick?.(); }
  querySelector(t) { return this.all().slice(1).find((e) => e.tagName === t.toUpperCase()) || null; }
  all() { return [this, ...this.kids.flatMap((k) => (typeof k === "string" ? [] : k.all()))]; }
}
const el = (tag, text, cls) => { const e = new E(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const button = (text, on, cls = "plain") => { const b = el("button", text, cls); b.onclick = on; return b; };
const find = (root, words) => root.all().find((e) => e.tagName === "BUTTON" && e.textContent === words && !e.hidden);
const status = (root) => root.all().find((e) => e.attrs.role === "status");
const pick = async (v, raw) => {
  const file = v.all().find((e) => e.type === "file"), bytes = new TextEncoder().encode(JSON.stringify(raw));
  file.files = [{ size: bytes.length, name: "glass.json", arrayBuffer: async () => bytes.buffer }];
  await file.onchange();
};

test("import screen: a far map's report card offers a new world, announced, and it saves as a scenario with its setting and credit", async () => {
  const was = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => world });
  try {
    const saved = [], v = importView({ el, button, toast() {}, back() {}, save: async (s) => saved.push(s), ai: null, drafts: { read: () => null, keep() {}, drop() {} } });
    await pick(v, far());
    assert.match(status(v).textContent, /This map is too far from ours\. You can make a new world in the same spirit instead\./);
    assert.match(v.textContent, /This map is too far from ours\./);
    const go = find(v, OFFER);
    assert.ok(go, "the offer is a button, so the keyboard reaches it");
    await go.click();
    assert.match(status(v).textContent, /^Made: The Glass Sea, a new world\./);
    assert.match(v.textContent, /A new world in the spirit of The Glass Sea\. It is not the same map\./);
    assert.match(v.textContent, /Velaria \(red\)/);
    assert.match(v.textContent, /From The Glass Sea by Q\. Maker, CC BY 4\.0\. Changes were made by import\./);
    await find(v, "Save the scenario").click();
    assert.equal(saved.length, 1);
    assert.equal(saved[0].world.setting.kind, "capo-setting"); assert.equal(saved[0].credit.author, "Q. Maker");
    // Back returns to the report card, offer and all
    v.all().filter((e) => e.tagName === "BUTTON" && e.textContent === "Back").at(-1).click(); // the Back under Save
    assert.ok(find(v, OFFER));
    // a projection we cannot read: the stop line, then the offer
    await pick(v, far({ type: "robinson", laidOut: true }));
    assert.match(status(v).textContent, /projection we cannot read yet .* You can make a new world in the same spirit instead\./);
    assert.ok(find(v, OFFER));
  } finally { globalThis.fetch = was; }
});
