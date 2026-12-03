// SPDX-License-Identifier: AGPL-3.0-or-later
// The app's saves where a page opens a saved file (site/savelist.js): listed in the app, the file picker on the web.
import test from "node:test";
import assert from "node:assert/strict";
import { listable, pickSave, savesList, sizeWords } from "../site/savelist.js";

/** A small fake page: enough of elements for the list, its buttons, and where the keyboard is. */
function fakeDoc() {
  const doc = { focused: null };
  class E {
    constructor(tag) { Object.assign(this, { tag, kids: [], parent: null, own: "", attrs: {}, style: {}, className: "" }); }
    set textContent(t) { this.own = t; this.kids = []; }
    get textContent() { return this.own + this.kids.map((k) => k.textContent).join(" "); }
    append(...xs) { for (const x of xs) { x.parent?.kids.splice(x.parent.kids.indexOf(x), 1); x.parent = this; this.kids.push(x); } }
    get children() { return this.kids; }
    remove() { if (this.parent) { this.parent.kids.splice(this.parent.kids.indexOf(this), 1); this.parent = null; } }
    get nextSibling() { const k = this.parent?.kids; return k?.[k.indexOf(this) + 1] || null; }
    get previousSibling() { const k = this.parent?.kids; return k?.[k.indexOf(this) - 1] || null; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    all(tag) { return this.kids.flatMap((k) => [...(k.tag === tag ? [k] : []), ...k.all(tag)]); }
    querySelector(sel) { const parts = sel.split(" "); let at = [this]; for (const p of parts) at = at.flatMap((e) => e.all(p)); return at[0] || null; }
    focus() { doc.focused = this; }
    press() { return this.onclick({ target: this }); }
  }
  doc.createElement = (tag) => new E(tag);
  return doc;
}

/** A fake bridge as the desktop shell gives it: saves by id, a read that can fail, a remove that moves to the bin. */
function fakeApp(entries, data = {}) {
  const calls = [];
  const b = {
    info: async () => ({ kind: "desktop", can: ["info", "saves.write", "saves.list", "saves.read", "saves.remove"] }),
    saves: {
      list: async (kind) => { calls.push(["list", kind]); return entries.filter((e) => e.id.startsWith(`${kind}/`)); },
      read: async (id) => { calls.push(["read", id]); return data[id] ?? { error: "damaged" }; },
      remove: async (id) => { calls.push(["remove", id]); return { ok: true }; },
    },
  };
  return { b, calls };
}
const webLike = () => ({ info: async () => ({ kind: "web", can: ["info", "saves.write", "saves.read"] }), saves: {} });
/** A fake window for Remove's second press: a timer, and the presses that put it back. */
function fakeEnv() {
  const timers = [], on = {};
  return { timers, on, setTimeout: (f) => timers.push(f), clearTimeout: () => {}, addEventListener: (k, f) => { on[k] = f; }, removeEventListener: (k) => { delete on[k]; } };
}
const ENTRIES = [
  { id: "table/banners-12.json", name: "banners-12", size: 2048, when: Date.UTC(2026, 11, 3, 10) },
  { id: "table/glass-40.json", name: "glass-40", size: 512, when: Date.UTC(2026, 11, 2, 10) },
  { id: "table/banners-5.json", name: "banners-5", size: 3 * 1024 * 1024, when: Date.UTC(2026, 11, 1, 10) },
  { id: "story/capo-peru-turn-7.json", name: "capo-peru-turn-7", size: 900, when: Date.UTC(2026, 11, 1, 10) },
];
const rows = (v) => v.querySelector("ul").children;
const buttons = (e) => e.all("button");

test("on the web, open is the file picker at once, inside the press, and no list is shown", async () => {
  const b = webLike();
  assert.equal(await listable(b), false);
  let picked = 0, shown = 0;
  pickSave({ kind: "table", b, show: () => { shown++; }, open: () => {}, elsewhere: () => { picked++; } });
  assert.equal(picked, 1, "the picker opens before anything is awaited");
  assert.equal(shown, 0);
});

test("a bridge that cannot answer counts as one that cannot list", async () => {
  assert.equal(await listable({ info: async () => { throw new Error("gone"); } }), false);
});

test("in the app, open lists that kind's saves newest first, each with its name, when and size", async () => {
  const { b, calls } = fakeApp(ENTRIES), doc = fakeDoc();
  let view = null, picked = 0;
  await pickSave({ kind: "table", b, doc, only: (e) => e.name.startsWith("banners-"), show: (v) => { view = v; }, open: () => {}, elsewhere: () => { picked++; } });
  assert.deepEqual(calls, [["list", "table"]]);
  assert.equal(picked, 0);
  const r = rows(view);
  assert.equal(r.length, 2, "another game's saves are left out");
  assert.match(r[0].textContent, /^banners-12 .*2 KB\./);
  assert.match(r[1].textContent, /^banners-5 .*3\.0 MB\./);
  assert.equal(view.querySelector("ul").attrs["aria-label"], "Saves in the app");
  assert.match(view.textContent, /Saves in the app, newest first\./);
  for (const x of buttons(view)) { assert.equal(x.type, "button"); assert.equal(x.style.minHeight, "44px"); }
  assert.deepEqual(buttons(r[0]).map((x) => x.attrs["aria-label"]), ["Open banners-12", "Remove banners-12"]);
  assert.equal(buttons(view).at(-1).textContent, "Open a file from elsewhere");
});

test("Open reads the save and hands its data over, after the list is closed", async () => {
  const { b, calls } = fakeApp(ENTRIES, { "table/banners-12.json": { game: "banners", moves: [] } }), doc = fakeDoc(), seen = [];
  let view = null;
  await pickSave({ kind: "table", b, doc, show: (v) => { view = v; return () => seen.push("closed"); }, open: (data, e) => { seen.push(["open", data, e.name]); }, elsewhere: () => {} });
  await buttons(rows(view)[0])[0].press();
  assert.deepEqual(calls.at(-1), ["read", "table/banners-12.json"]);
  assert.deepEqual(seen, ["closed", ["open", { game: "banners", moves: [] }, "banners-12"]]);
});

test("a damaged save says so and stays listed; nothing is opened", async () => {
  const { b } = fakeApp(ENTRIES), doc = fakeDoc();
  let view = null, opened = 0, closed = 0;
  await pickSave({ kind: "table", b, doc, show: (v) => { view = v; return () => closed++; }, open: () => { opened++; }, elsewhere: () => {} });
  const row = rows(view)[1];
  await buttons(row)[0].press();
  assert.equal(opened + closed, 0);
  assert.equal(rows(view)[1], row, "still listed");
  const note = row.kids.find((k) => k.attrs.role === "status");
  assert.equal(note.textContent, "This save is damaged.");
});

test("a save gone from the folder says so; a save holding a field named error still opens", async () => {
  const doc = fakeDoc(), { b } = fakeApp(ENTRIES, { "table/banners-12.json": { error: "x", game: "banners" } });
  b.saves.read = async (id) => (id === "table/glass-40.json" ? { error: "not found" } : { error: "x", game: "banners" });
  const got = [];
  const view = await savesList({ kind: "table", b, doc, open: (d) => { got.push(d); }, elsewhere: () => {} });
  await buttons(rows(view)[1])[0].press();
  assert.equal(rows(view)[1].kids.at(-1).textContent, "This save is no longer there.");
  await buttons(rows(view)[0])[0].press();
  assert.deepEqual(got, [{ error: "x", game: "banners" }]);
});

test("a list shown in place shows what open says back on that row", async () => {
  const { b } = fakeApp(ENTRIES, { "table/glass-40.json": { not: "a ledger" } }), doc = fakeDoc();
  let view = null;
  await pickSave({ kind: "table", b, doc, show: (v) => { view = v; }, open: () => "This save is not a ledger.", elsewhere: () => {} });
  await buttons(rows(view)[1])[0].press();
  assert.equal(rows(view)[1].kids.at(-1).textContent, "This save is not a ledger.");
});

test("Remove asks for a second press, then moves the save to the bin and the keyboard to the next save", async () => {
  const { b, calls } = fakeApp(ENTRIES), doc = fakeDoc(), env = fakeEnv();
  const view = await savesList({ kind: "table", b, doc, env, open: () => {}, elsewhere: () => {} });
  const [first, second] = rows(view), gone = buttons(first)[1];
  await gone.press();
  assert.equal(gone.textContent, "Remove: press again");
  assert.match(first.textContent, /Press Remove again/);
  assert.ok(!calls.some((c) => c[0] === "remove"), "nothing removed on the first press");
  env.on.pointerdown({ target: gone }); // the second press's own pointerdown does not put it back
  await gone.press();
  assert.deepEqual(calls.at(-1), ["remove", "table/banners-12.json"]);
  assert.equal(rows(view).length, 2);
  assert.equal(rows(view)[0], second);
  assert.equal(doc.focused, buttons(second)[0]);
  assert.match(view.textContent, /banners-12 moved to the app's bin\./);
});

test("Remove's first press is put back by time running out or by any other press", async () => {
  const { b, calls } = fakeApp(ENTRIES), doc = fakeDoc(), env = fakeEnv();
  const view = await savesList({ kind: "table", b, doc, env, open: () => {}, elsewhere: () => {} });
  const gone = buttons(rows(view)[0])[1];
  await gone.press();
  assert.equal(gone.attrs["aria-label"], "Remove: press again, banners-12", "the name holds the words on the button");
  env.timers.pop()();
  assert.equal(gone.textContent, "Remove");
  assert.equal(gone.attrs["aria-label"], "Remove banners-12");
  assert.equal(rows(view)[0].kids.at(-1).textContent, "Not removed.", "putting it back is said");
  await gone.press(); env.on.keydown({ target: {} });
  assert.equal(gone.textContent, "Remove");
  await gone.press();
  assert.equal(gone.textContent, "Remove: press again");
  assert.ok(!calls.some((c) => c[0] === "remove"));
});

test("removing the last save says none are left and gives the keyboard to Open a file from elsewhere", async () => {
  const { b } = fakeApp(ENTRIES), doc = fakeDoc(), env = fakeEnv();
  const view = await savesList({ kind: "story", b, doc, env, open: () => {}, elsewhere: () => {} });
  const gone = buttons(rows(view)[0])[1];
  await gone.press(); await gone.press();
  assert.equal(rows(view).length, 0);
  assert.equal(view.kids[0].textContent, "No saves here in the app yet.");
  assert.equal(doc.focused.textContent, "Open a file from elsewhere");
});

test("a refused remove keeps the save and says so", async () => {
  const { b } = fakeApp(ENTRIES), doc = fakeDoc(), env = fakeEnv();
  b.saves.remove = async () => { throw new Error("no"); };
  const view = await savesList({ kind: "story", b, doc, env, open: () => {}, elsewhere: () => {} });
  const gone = buttons(rows(view)[0])[1];
  await gone.press(); await gone.press();
  assert.equal(rows(view).length, 1);
  assert.match(rows(view)[0].textContent, /Not removed: the app refused it\./);
});

test("Open a file from elsewhere closes the list and opens the file picker", async () => {
  const { b } = fakeApp(ENTRIES), doc = fakeDoc(), seen = [];
  let view = null;
  await pickSave({ kind: "story", b, doc, show: (v) => { view = v; return () => seen.push("closed"); }, open: () => {}, elsewhere: () => seen.push("picker") });
  buttons(view).at(-1).press();
  assert.deepEqual(seen, ["closed", "picker"]);
});

test("an empty kind and a list that fails each say so, and still offer the file picker", async () => {
  const { b } = fakeApp(ENTRIES), doc = fakeDoc();
  const none = await savesList({ kind: "ledger", b, doc, open: () => {}, elsewhere: () => {} });
  assert.equal(none.kids[0].textContent, "No saves here in the app yet.");
  b.saves.list = async () => { throw new Error("no"); };
  const broken = await savesList({ kind: "ledger", b, doc, open: () => {}, elsewhere: () => {} });
  assert.equal(broken.kids[0].textContent, "The app's saves could not be listed.");
  assert.equal(buttons(broken).at(-1).textContent, "Open a file from elsewhere");
});

test("sizes in words", () => {
  assert.equal(sizeWords(900), "900 bytes");
  assert.equal(sizeWords(2048), "2 KB");
  assert.equal(sizeWords(3 * 1024 * 1024), "3.0 MB");
});

test("every page that opens a saved file goes through the list, with its own kind", async () => {
  const { readFile } = await import("node:fs/promises");
  const src = async (f) => readFile(new URL(`../site/${f}`, import.meta.url), "utf8");
  const FLOWS = [["game.js", "story"], ["game.js", "scenario"], ["table.js", "table"], ["legacy.js", "campaign"], ["ledger.js", "ledger"]];
  for (const [f, kind] of FLOWS) assert.match(await src(f), new RegExp(`pickSave\\(\\{\\s*kind: "${kind}"`), `${f} opens ${kind} saves through the list`);
});
