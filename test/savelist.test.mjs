// SPDX-License-Identifier: AGPL-3.0-or-later
// The app's saves where a page opens a saved file (site/savelist.js): listed in the app, the file picker on the web;
// a save handed to a page by id in its address, and the kept game resumed by #continue, both from the app's home.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CONTINUE, SAVE_ID, continueHanded, handed, listable, openHanded, pickSave, savesList, sizeWords } from "../site/savelist.js";
import { KINDS as SHELL_KINDS, MAX_NAME } from "../desktop/saves.js";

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

// ---- a save handed in the address (#open=<kind>/<file>.json), from the app's home ----

/** A page's address: its hash, and what replaceState did to it. */
function fakeAddress(hash) {
  const loc = { pathname: "/play/banners.html", search: "", hash }, hist = { calls: [], replaceState: (s, t, url) => { hist.calls.push(url); loc.hash = ""; } };
  return { loc, hist };
}
const TABLE_ONLY = (key) => new Map([["table", { only: (e) => e.name.startsWith(`${key}-`) && /^\d+$/.test(e.name.slice(key.length + 1)), open: () => {} }]]);

test("a handed id has the shell's shape, a kind the page opens, and is this game's", () => {
  assert.deepEqual(SAVE_ID.source.match(/\(([a-z|]+)\)/)[1].split("|").sort(), SHELL_KINDS.filter((k) => !["theme", "ailog", "report", "skin"].includes(k)).sort(), "the same kinds as the shell, but themes, AI logs, reports and skins, which no game opens");
  assert.equal(MAX_NAME, 64);
  const opens = TABLE_ONLY("banners");
  assert.deepEqual(handed("#open=table/banners-12.json", opens), { id: "table/banners-12.json", kind: "table", name: "banners-12" });
  assert.equal(handed("#open=story/capo-a-turn-2.json", opens), null, "a kind this page does not open");
  assert.equal(handed("#open=table/glass-12.json", opens), null, "an id for another game");
  assert.equal(handed("#open=table/banners-x.json", opens), null, "not one of this game's saves");
  for (const trick of ["#open=table/../banners-12.json", "#open=table/..%2Fbanners-12.json", "#open=table%2Fbanners-12.json", "#open=table\banners-12.json",
    "#open=table/banners-12.json/", "#open=table/banners-12.json?x", "#open=table/banners-12", "#open=/table/banners-12.json", "#open=TABLE/banners-12.json",
    "#open=table/banners 12.json", "#open=table/b.anners-12.json", `#open=table/${"a".repeat(65)}.json`, "#open=", "#t=abc", "", null, 5]) {
    assert.equal(handed(trick, opens), null, `refused: ${trick}`);
  }
  assert.equal(handed("#open=table/banners-12.json", new Map()), null, "a page that opens nothing");
});

test("in the app, a handed save opens the page's own way, and the hash comes off the address", async () => {
  const { b, calls } = fakeApp(ENTRIES, { "table/banners-12.json": { game: "banners" } }), a = fakeAddress("#open=table/banners-12.json"), said = [], got = [];
  const opens = new Map([["table", { ...TABLE_ONLY("banners").get("table"), open: (data, e) => { got.push([data, e.id]); } }]]);
  assert.equal(await openHanded({ b, opens, say: (t) => said.push(t), ...a }), "opened");
  assert.deepEqual(got, [[{ game: "banners" }, "table/banners-12.json"]]);
  assert.deepEqual(calls, [["read", "table/banners-12.json"]], "only the id is read, through the shell");
  assert.deepEqual(a.hist.calls, ["/play/banners.html"], "removed, so a reload does not open it again");
  assert.deepEqual(said, []);
  // what the page's own open says back is shown
  const b2 = fakeApp(ENTRIES, { "ledger/inch-ledger.json": { not: "a list" } }), a2 = fakeAddress("#open=ledger/inch-ledger.json"), said2 = [];
  await openHanded({ b: b2.b, opens: new Map([["ledger", { open: () => "This save is not a ledger." }]]), say: (t) => said2.push(t), ...a2 });
  assert.deepEqual(said2, ["This save is not a ledger."]);
});

test("a missing or damaged save, or one this page does not open, is said plainly and nothing opens", async () => {
  const opens = new Map([["table", { open: () => assert.fail("nothing opens") }]]);
  const run = async (hash, read) => {
    const { b, calls } = fakeApp(ENTRIES), a = fakeAddress(hash), said = [];
    b.saves.read = async (id) => { calls.push(["read", id]); return read(); };
    const did = await openHanded({ b, opens, say: (t) => said.push(t), ...a });
    return { did, said, calls, gone: a.hist.calls.length === 1 };
  };
  let r = await run("#open=table/banners-12.json", () => ({ error: "not found" }));
  assert.deepEqual([r.did, r.said, r.gone], ["failed", ["This save is no longer there."], true]);
  r = await run("#open=table/banners-12.json", () => ({ error: "damaged" }));
  assert.deepEqual([r.did, r.said], ["failed", ["This save is damaged."]]);
  r = await run("#open=table/banners-12.json", () => { throw new Error("refused"); });
  assert.deepEqual([r.did, r.said], ["failed", ["This save is damaged."]]);
  r = await run("#open=story/capo-a-turn-2.json", () => assert.fail("never read"));
  assert.deepEqual([r.did, r.said, r.calls, r.gone], ["refused", ["That save does not open here."], [], true]);
  r = await run("#open=table/../../secrets.json", () => assert.fail("never read"));
  assert.deepEqual([r.did, r.calls, r.gone], ["refused", [], true]);
});

test("on the web the hash is ignored: nothing is read, nothing opens, the address is left alone", async () => {
  const opens = new Map([["table", { open: () => assert.fail("nothing opens") }]]);
  for (const b of [webLike(), { info: async () => { throw new Error("no shell"); }, saves: {} }, { info: async () => ({ kind: "desktop", can: ["info", "saves.list"] }), saves: {} }]) {
    const a = fakeAddress("#open=table/banners-12.json"), said = [];
    assert.equal(await openHanded({ b, opens, say: (t) => said.push(t), ...a }), "web");
    assert.deepEqual([a.hist.calls, said, a.loc.hash], [[], [], "#open=table/banners-12.json"]);
  }
  const { b } = fakeApp(ENTRIES), a = fakeAddress("#t=abcdefabcdefabcdef");
  assert.equal(await openHanded({ b, opens, say: () => assert.fail(), ...a }), "none", "another hash is not touched");
  assert.equal(a.loc.hash, "#t=abcdefabcdefabcdef");
});

test("each page that opens saves takes a handed one, and a link's #t= still arrives in table.js", () => {
  const src = (f) => readFileSync(new URL(`../site/${f}`, import.meta.url), "utf8");
  const table = src("table.js"), game = src("game.js");
  assert.match(table, /wayIn\("table", \{ only: ownSave, open: \(data\) => openSaved\(JSON\.stringify\(data\)\) \}\)/, "the same open as the saves list");
  assert.match(table, /pickSave\(\{ kind: "table", only: ownSave,/);
  assert.match(table, /if \(!location\.hash\.startsWith\("#t="\)\) return;/, "arrive() still takes a link");
  assert.ok(table.indexOf("openHanded(") > table.indexOf("  arrive();\n"), "a link arrives first");
  assert.match(src("legacy.js"), /wayIn\("campaign", \{ open: \(data\) => \{ opened\(JSON\.stringify\(data\)\); \} \}\)/);
  assert.match(src("ledger.js"), /wayIn\("ledger", \{ open: \(list\) => \{ if \(!mergeIn\(list\)\)/);
  assert.match(game, /wayIn\("story", /);
  assert.match(game, /wayIn\("scenario", /);
  assert.match(game, /start\(\)\.then\(\(\) => openHanded\(\{ say: toast \}\)\);/, "the story game opens it once its map is up");
  assert.match(game, /open: \(raw\) => take\(raw, "That save is not a Capo game\."\)/, "its list opens through take() too");
});

// ---- the kept game resumed from the address (#continue), from the app's home ----

/** A table page's own Continue, as table.js's resume(): it resumes only when a game is kept. */
const page = (kept) => { const began = []; return { began, resume: () => { if (!kept) return false; began.push(kept); return true; } }; };

test("#continue resumes the kept game as Continue does, and comes off the address", () => {
  assert.equal(CONTINUE, "#continue");
  const p = page("banners, move 7"), a = fakeAddress("#continue");
  assert.equal(continueHanded({ resume: p.resume, ...a }), true);
  assert.deepEqual(p.began, ["banners, move 7"]);
  assert.deepEqual(a.hist.calls, ["/play/banners.html"], "removed, so a reload does not resume it again");
  assert.equal(continueHanded({ resume: p.resume, ...a }), null, "a reload: nothing to take");
  assert.equal(p.began.length, 1);
});

test("#continue with no kept game is ignored: the title page shows, and the hash still comes off", () => {
  const p = page(null), a = fakeAddress("#continue");
  assert.equal(continueHanded({ resume: p.resume, ...a }), false);
  assert.deepEqual([p.began, a.hist.calls, a.loc.hash], [[], ["/play/banners.html"], ""]);
});

test("#continue leaves #t=, #a= and #open= alone, and they leave it alone", async () => {
  for (const hash of ["#t=abcdefabcdefabcdef", "#t=abcdefabcdefabcdef&o=abcdefabcdefabcdef", "#a=abcdefabcdefabcdef", "#open=table/banners-12.json", "#continued", "#continue=1", ""]) {
    const a = fakeAddress(hash);
    assert.equal(continueHanded({ resume: () => assert.fail("nothing resumes"), ...a }), null, hash);
    assert.deepEqual([a.hist.calls, a.loc.hash], [[], hash]);
  }
  assert.equal(handed(CONTINUE, TABLE_ONLY("banners")), null, "not a handed save");
  const { b, calls } = fakeApp(ENTRIES), a = fakeAddress(CONTINUE);
  assert.equal(await openHanded({ b, opens: TABLE_ONLY("banners"), say: () => assert.fail(), ...a }), "none");
  assert.deepEqual([calls, a.hist.calls], [[], []]);
});

test("table.js reads #continue first in arrive(), through the same resume() as its Continue button", () => {
  const table = readFileSync(new URL("../site/table.js", import.meta.url), "utf8");
  assert.match(table, /const resume = \(\) => \{ const k = kept\(\); if \(!k \|\| !may\(k\.m\.options, \{ purpose: "continue" \}\)\.ok\) return false; begin\(k\.m, k\.kinds, null, -1, k\.look\); return true; \};/);
  assert.match(table, /\$\("resume"\)\.onclick = resume;/, "the button and the hash share one path");
  assert.match(table, /const arrive = \(\) => \{ if \(continueHanded\(\{ resume \}\) !== null\) return; if \(live\.arrive\(location\.hash\)\)/, "first, before a reply or a link");
  assert.ok(table.indexOf("const resume = ") < table.indexOf("  arrive();\n"), "resume() is set before the address is read");
});
