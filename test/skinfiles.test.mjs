// SPDX-License-Identifier: AGPL-3.0-or-later
// Skin files (src/skins/skins.js readSkin, writeSkin) and Make my own words (site/skinedit.js): data only, capped, refused
// fields ignored, kept custom skins read again through the reader, and the editor's round trip on a fake page.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CUSTOM_KEY, GAMES, SKINS, SKIN_MAX, addCustomSkin, currentSkin, customSkins, loadCustomSkins, plainWord, readSkin, removeCustomSkin, setSkin, setTestSkins, skinPieces, skinSay, writeSkin } from "../src/skins/skins.js";
import { STYLES, wear, withPieces } from "../src/map/style.js";
import { skinEditor, syncSkins } from "../site/skinedit.js";

const file = (o = {}) => JSON.stringify({ format: "overture-skin", version: 1, name: "Plain", base: "ours", style: null, words: {}, ...o });

test("the reader refuses what is not a skin file", () => {
  assert.equal(readSkin(42).ok, false);
  assert.equal(readSkin("{").ok, false);
  assert.equal(readSkin("[]").ok, false);
  assert.match(readSkin(file({ format: "overture-look" })).why, /overture-skin/);
  assert.match(readSkin(file({ version: 2 })).why, /newer/);
  assert.match(readSkin(file({ base: "elsewhere" })).why, /starts from/);
  assert.match(readSkin(file({ style: "neon" })).why, /board style/);
  assert.match(readSkin(file({ style: "__proto__" })).why, /board style/);
  assert.match(readSkin(file({ words: [] })).why, /words/);
  assert.match(readSkin(" ".repeat(SKIN_MAX + 1)).why, /32 KB/);
  const many = Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`word ${i}`, `shown ${i}`]));
  assert.match(readSkin(file({ words: { glass: many } })).why, /200/);
  assert.equal(readSkin(file({ words: { glass: Object.fromEntries(Object.entries(many).slice(0, 200)) } })).ok, true, "200 is allowed");
});

test("the reader keeps plain words only, drops the rest, and never reads a refused key", () => {
  const got = readSkin(`{"format":"overture-skin","version":1,"name":"<b>Mine</b>","base":"traditional","style":"toys","pieces":"tokens","css":"body{}","script":"x",
    "__proto__":{"polluted":true},"words":{"glass":{"Depot":"  Hut  ","town":"<i>x</i>","route":"see www.example.com","gate":"a/b","seal":"${"x".repeat(41)}","__proto__":"y","constructor":"z","clay":"Mud, wet!"},
    "nogame":{"a":"b"},"constructor":{"a":"b"}}}`);
  assert.ok(got.ok);
  const s = got.skin;
  assert.deepEqual(Object.keys(s), ["format", "version", "name", "base", "style", "pieces", "words"], "unknown fields dropped");
  assert.equal(s.name, "My words", "a name with markup is not plain");
  assert.equal(s.base, "traditional"); assert.equal(s.style, "toys"); assert.equal(s.pieces, "tokens");
  assert.deepEqual(s.words, { glass: { depot: "Hut", clay: "Mud, wet!" } });
  assert.equal(got.dropped, 8);
  assert.equal({}.polluted, undefined);
  assert.equal(readSkin(file({ pieces: "dragons" })).skin.pieces, "style", "an unknown piece set keeps the style's own");
  for (const bad of ["a<b", "x.com", "http://x", "a@b", "tab\there", "..."]) assert.equal(plainWord(bad), bad === "tab\there" ? "tab here" : "", bad);
  assert.equal(plainWord("End."), "End.");
});

test("written and read back, a skin file is the same record", () => {
  const rec = { name: "Market words", base: "ours", style: "campaign", pieces: "models", words: { glass: { depot: "stall" }, banners: { province: "county" } } };
  const back = readSkin(writeSkin(rec));
  assert.ok(back.ok);
  assert.deepEqual(back.skin, { format: "overture-skin", version: 1, ...rec });
  assert.equal(readSkin(writeSkin({ junk: 1 })).ok, true, "anything writes as a plain empty skin");
});

test("custom skins: a test skin, kept through the reader, its words over the base's", () => {
  setTestSkins(false);
  const got = addCustomSkin(file({ name: "Pasture", base: "traditional", pieces: "tokens", words: { tile: { meadow: "pasture" } } }));
  assert.ok(got.ok);
  assert.equal(got.skin.id, "my-pasture");
  assert.equal(got.skin.testOnly, true);
  assert.equal(got.skin.style, "traditional", "no style given: the base's");
  setSkin("my-pasture");
  assert.equal(currentSkin().id, "ours", "hidden while test skins are off");
  setTestSkins(true);
  assert.equal(currentSkin().id, "my-pasture");
  assert.equal(skinPieces(), "tokens");
  assert.equal(skinSay("tile", "A steward in a meadow, by the town."), "A farmer in a field, by the city.", "the base's longer phrase still wins");
  assert.equal(skinSay("tile", "Two meadows."), "Two pastures.");
  // kept: read again from what was stored, and a damaged store is read as nothing
  assert.deepEqual(loadCustomSkins().map((s) => s.id), ["my-pasture"]);
  assert.ok(removeCustomSkin("my-pasture"));
  assert.equal(currentSkin().id, "ours");
  assert.deepEqual(customSkins(), []);
  assert.equal(SKINS["my-pasture"], undefined);
  assert.equal(addCustomSkin(file({ name: "Ours" })).skin.id, "my-ours", "never a built-in's id");
  removeCustomSkin("my-ours");
  assert.equal(removeCustomSkin("traditional"), false);
  assert.equal(CUSTOM_KEY, "capo-skins-custom");
  setTestSkins(false);
});

test("pieces: the default models or the Traditional tokens, on any style", () => {
  assert.equal(withPieces(STYLES.war, null), STYLES.war);
  assert.equal(withPieces(STYLES.war, "tokens").models, STYLES.traditional.models);
  assert.deepEqual(withPieces(STYLES.war, "tokens").sculpt, []);
  assert.deepEqual(withPieces(STYLES.traditional, "models").models, {});
  assert.equal(wear("campaign", "lamp", "models").amb, STYLES.campaign.lamp.amb, "the rest of the style is kept");
  assert.deepEqual(wear("campaign", "day", "models").models, {});
});

/* ---- the editor, on a fake page ---- */
function fakeDoc() {
  class E {
    constructor(tag) { Object.assign(this, { tag, attrs: {}, kids: [], on: {}, hidden: false, own: "", value: "", files: null }); }
    setAttribute(k, v) { this.attrs[k] = v; if (k === "hidden") this.hidden = true; if (k === "value") this.value = v; }
    getAttribute(k) { return this.attrs[k] ?? null; }
    append(...xs) { this.kids.push(...xs); }
    replaceChildren(...xs) { this.kids = xs; }
    addEventListener(t, f) { (this.on[t] ||= []).push(f); }
    querySelector(sel) { return all(this).slice(1).find((e) => e.tag === sel) || null; }
    focus() { doc.activeElement = this; }
    set textContent(t) { this.own = t; this.kids = []; }
    get textContent() { return this.own + this.kids.map((k) => k.textContent).join(""); }
  }
  const doc = { activeElement: null, createElement: (t) => new E(t), createTextNode: (t) => ({ textContent: t }) };
  return doc;
}
const all = (e) => (e.kids ? [e, ...e.kids.flatMap(all)] : []);
const byId = (host, id) => all(host).find((e) => e.attrs?.id === id);
const fire = async (e, type) => { for (const f of e.on[type] || []) await f({ target: e }); };
const button = (host, words) => all(host).find((e) => e.tag === "button" && e.textContent === words);
const inputs = (host) => all(host).filter((e) => e.tag === "input" && e.attrs.type === "text" && /^sk-[wo]-/.test(e.attrs.id || ""));

test("Make my own words: change a word, add and remove rows, save, export, import", async () => {
  setTestSkins(true);
  const doc = fakeDoc(), wrote = [], saved = [];
  const app = { saves: { list: async () => [], read: async () => null, write: async (kind, name, data) => { wrote.push([kind, name, data]); return { id: `${kind}/${name}.json` }; } } };
  const ed = skinEditor(doc, { bridge: app, onSaved: (s) => saved.push(s) });
  const status = all(ed).find((e) => e.attrs.role === "status");
  assert.equal(status.attrs["aria-live"], "polite");
  for (const k of ["which", "name", "base", "style", "pieces", "game"]) assert.ok(all(ed).some((e) => e.tag === "label" && e.attrs.for === `sk-${k}`), `${k} has a label`);
  // Concerto of Conquest first: our words beside the shown ones, each shown word labelled
  const first = inputs(ed);
  assert.ok(first.length >= 10);
  assert.equal(first[0].value, "province");
  assert.equal(first[0].attrs["aria-label"], "Shown word for province");
  first[0].value = "county"; await fire(first[0], "input");
  // another game, a new row, and one removed
  const game = byId(ed, "sk-game"); game.value = "glass"; await fire(game, "change");
  assert.match(status.textContent, /Pastorale of Plenty/);
  await fire(button(ed, "Add a word"), "click");
  const fresh = inputs(ed).filter((e) => /^sk-o-/.test(e.attrs.id)), n = inputs(ed).filter((e) => /^sk-w-/.test(e.attrs.id)).length;
  assert.equal(fresh.length, 1);
  fresh[0].value = "Barrow"; await fire(fresh[0], "input");
  const last = inputs(ed).filter((e) => /^sk-w-/.test(e.attrs.id))[n - 1];
  last.value = "cart"; await fire(last, "input");
  await fire(all(ed).find((e) => e.attrs["aria-label"] === "Remove glass"), "click");
  assert.match(status.textContent, /^Removed glass\./);
  const name = byId(ed, "sk-name"); name.value = "Market day"; await fire(name, "input");
  const pieces = byId(ed, "sk-pieces"); pieces.value = "tokens"; await fire(pieces, "change");
  await fire(button(ed, "Save"), "click");
  assert.match(status.textContent, /^Saved Market day, and chosen/);
  assert.equal(currentSkin().id, "my-market-day");
  assert.deepEqual(currentSkin().record.words, { banners: { province: "county" }, glass: { barrow: "cart" } });
  assert.equal(skinPieces(), "tokens");
  assert.equal(wrote[0][0], "skin"); assert.equal(wrote[0][1], "overture-skin-market-day");
  assert.deepEqual(readSkin(JSON.stringify(wrote[0][2])).skin, currentSkin().record, "the app's copy reads back as the same record");
  assert.equal(saved.length, 1);
  // Export on the web: the text to copy
  const web = skinEditor(doc, { bridge: { saves: { write: async () => ({}) } } });
  const which = byId(web, "sk-which"); which.value = "my-market-day"; await fire(which, "change");
  await fire(button(web, "Export"), "click");
  const out = all(web).find((e) => e.tag === "textarea");
  assert.equal(out.hidden, false);
  assert.deepEqual(readSkin(out.value).skin, currentSkin().record, "exported text is the saved skin");
  // Import: refused, too large, then a good file
  const input = byId(web, "sk-file"), wstatus = all(web).find((e) => e.attrs.role === "status");
  input.files = [{ size: SKIN_MAX + 1, text: async () => "" }]; await fire(input, "change");
  assert.match(wstatus.textContent, /too large/);
  input.files = [{ size: 20, text: async () => "not json" }]; await fire(input, "change");
  assert.match(wstatus.textContent, /^Not imported\. That is not a skin file/);
  input.files = [{ size: 200, text: async () => file({ name: "Harbour", words: { margins: { port: "harbour", "a<b": "c" } } }) }]; await fire(input, "change");
  assert.match(wstatus.textContent, /^Imported Harbour\. 1 word was left out/);
  assert.equal(SKINS["my-harbour"].words.margins.port, "harbour");
  // Remove this skin: back to our own when it was chosen
  setSkin("my-harbour");
  await fire(button(web, "Remove this skin"), "click");
  assert.equal(SKINS["my-harbour"], undefined);
  assert.equal(currentSkin().id, "ours");
  removeCustomSkin("my-market-day");
  setTestSkins(false);
});

test("the app's kept skin files are read back in", async () => {
  const one = JSON.parse(file({ name: "From the folder", words: { inch: { boat: "raft" } } }));
  const app = { saves: { list: async () => [{ id: "skin/a.json" }, { id: "skin/b.json" }], read: async (id) => (id === "skin/a.json" ? one : { error: "damaged" }) } };
  assert.equal(await syncSkins(app), 1);
  assert.equal(SKINS["my-from-the-folder"].words.inch.boat, "raft");
  assert.equal(await syncSkins({ saves: { write: async () => ({}) } }), 0, "the web keeps none");
  removeCustomSkin("my-from-the-folder");
});

test("the editor and the skin files write no markup, and ship only generic words", () => {
  for (const f of ["site/skinedit.js", "src/skins/skins.js"]) {
    const t = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    assert.doesNotMatch(t, /innerHTML|insertAdjacentHTML|document\.write|\beval\(/);
    assert.doesNotMatch(t, /\r/);
  }
  assert.deepEqual(GAMES, ["banners", "fable", "glass", "inch", "margins", "tile", "stacking", "garden"]);
});
