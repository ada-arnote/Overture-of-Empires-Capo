// SPDX-License-Identifier: AGPL-3.0-or-later
// Write your own (site/importer.js): the text is a draft kept through Back, in the page's memory and in storage, and only
// Discard, asked first, throws it away. And an opened scenario says where it came from.
import test from "node:test";
import assert from "node:assert/strict";
import { DRAFT_KEY, cameFrom, cleanDraft, drafts, importView } from "../site/importer.js";

test("an opened scenario says where it came from, by its id", () => {
  assert.equal(cameFrom("own-the-long-peace"), "Written by you");
  assert.equal(cameFrom("own-world-x"), "Written by you");
  assert.equal(cameFrom("import-old-world"), "Imported");
  assert.equal(cameFrom("shelf-abc"), "From the community shelf");
  assert.equal(cameFrom("file-x"), "From a file");
  assert.equal(cameFrom(undefined), "From a file");
});

/** A store as localStorage is; broken: every call throws, as when storage is off. */
function storeOf(broken = false) {
  const m = new Map(), no = () => { throw new Error("off"); };
  return broken ? { getItem: no, setItem: no, removeItem: no } : { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

test("a draft is kept in memory and in storage; one with nothing typed is no draft", () => {
  const s = storeOf(), d = drafts(s);
  d.drop();
  assert.equal(d.read(), null);
  d.keep({ title: "The Long Peace", start: "", world: "Calm", rules: "", countries: "", invented: true, extra: "<b>" });
  assert.deepEqual(JSON.parse(s.getItem(DRAFT_KEY)), { title: "The Long Peace", start: "", world: "Calm", rules: "", countries: "", invented: true });
  assert.equal(drafts(storeOf()).read().title, "The Long Peace", "the page's memory holds it for the session");
  d.keep({ title: "  ", world: "" });
  assert.equal(s.getItem(DRAFT_KEY), null, "emptied by hand: nothing kept");
  assert.equal(cleanDraft({ title: 5, world: ["x"] }), null);
  assert.equal(cleanDraft({ title: "x".repeat(5000) }).title.length < 5000, true, "cut to the field's length");
  // storage off: the session's memory still keeps it, and nothing throws
  const off = drafts(storeOf(true));
  off.keep({ title: "Kept in memory" });
  assert.equal(off.read().title, "Kept in memory");
  off.drop();
  assert.equal(off.read(), null);
});

test("a draft left in storage comes back in a new session", () => {
  const s = storeOf();
  drafts(s).drop();
  s.setItem(DRAFT_KEY, JSON.stringify({ title: "From yesterday", countries: "France: tired" }));
  assert.equal(drafts(s).read().title, "From yesterday");
  drafts(s).drop();
  s.setItem(DRAFT_KEY, "{not json");
  assert.equal(drafts(s).read(), null, "a broken draft is no draft");
});

// ---- the form itself, on a small fake page ----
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
  put(v) { this.value = v; for (const f of this.on.input || []) f(); }
  focus() { focused = this; }
  click() { this.onclick?.(); }
  querySelector() { return null; }
  all() { return [this, ...this.kids.flatMap((k) => (typeof k === "string" ? [] : k.all()))]; }
}
let focused = null;
const el = (tag, text, cls) => { const e = new E(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const button = (text, on, cls = "plain") => { const b = el("button", text, cls); b.onclick = on; return b; };
const press = (root, words, last = false) => { const all = root.all().filter((e) => e.tagName === "BUTTON" && e.textContent === words && !e.hidden), b = last ? all.at(-1) : all[0]; assert.ok(b, `a ${words} button`); b.click(); };
const byId = (root, id) => root.all().find((e) => e.id === id);

test("Write your own: Back keeps what was typed, and Discard asks before it throws the text away", () => {
  const s = storeOf(), d = drafts(s), said = [];
  d.drop();
  let backs = 0;
  const o = { el, button, toast: (t) => said.push(t), back: () => backs++, save: async () => {}, ai: null, drafts: d };
  let v = importView(o);
  press(v, "Write your own");
  byId(v, "own-title").put("The Long Peace");
  byId(v, "own-countries").put("France: tired of war");
  press(v, "Back", true); // the form's own Back, under the text
  assert.equal(backs, 1);
  assert.deepEqual(said, ["Your text is kept as a draft."]);
  assert.equal(JSON.parse(s.getItem(DRAFT_KEY)).title, "The Long Peace");

  // coming back: the button says so, and the form holds the text as it was left
  v = importView(o);
  press(v, "Go on with your draft");
  assert.equal(byId(v, "own-title").value, "The Long Peace");
  assert.equal(byId(v, "own-countries").value, "France: tired of war");

  // Discard asks first; Keep it keeps it
  press(v, "Discard the draft");
  assert.match(v.textContent, /Discard your text\? It cannot be brought back\./);
  press(v, "Keep it");
  assert.equal(d.read().title, "The Long Peace");
  press(v, "Discard the draft");
  press(v, "Discard it");
  assert.equal(d.read(), null);
  assert.equal(s.getItem(DRAFT_KEY), null);
  assert.equal(byId(v, "own-title").value, "");
  assert.equal(focused, byId(v, "own-title"));
  assert.ok(!v.all().some((e) => e.tagName === "BUTTON" && e.textContent === "Discard the draft" && !e.hidden), "nothing left to discard");
  v = importView(o);
  press(v, "Write your own");
});
