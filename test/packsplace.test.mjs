// SPDX-License-Identifier: AGPL-3.0-or-later
// The launcher's Packs and updates place (site/places.js mountPacks) on a fake page built from site/home.html, with a
// fake bridge: downloads off, packs offered, a download with progress, done, refused, and Remove asked first in the page.
// desktop/test/e2e/depot-exit.mjs presses the same buttons in the real app.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mountPacks, offerWords, packFacts, packRows, refusalWords, sizeWords, updateWords } from "../site/places.js";

const html = readFileSync(new URL("../site/home.html", import.meta.url), "utf8");
const MB = 1024 * 1024;

// ---- a small fake page: elements, text, attributes, events and focus (as test/launcher.test.mjs has it) ----
const VOID = new Set(["meta", "link", "input", "br", "img", "hr"]), FOCUS = new Set(["a", "button", "input", "select", "textarea"]);
class Text { constructor(t) { this.nodeType = 3; this.data = t; Object.defineProperty(this, "parentElement", { value: null, writable: true, enumerable: false }); } get textContent() { return this.data; } set textContent(t) { this.data = t; } }
class El {
  constructor(doc, tag) {
    Object.assign(this, { tagName: tag.toUpperCase(), tag, attrs: new Map(), nodes: [], value: "", disabled: false });
    for (const [k, v] of [["doc", doc], ["parentElement", null], ["on", {}]]) Object.defineProperty(this, k, { value: v, writable: true, enumerable: false });
  }
  get id() { return this.attrs.get("id") || ""; } set id(v) { this.attrs.set("id", v); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  removeAttribute(k) { this.attrs.delete(k); }
  hasAttribute(k) { return this.attrs.has(k); }
  get hidden() { return this.attrs.has("hidden"); } set hidden(v) { if (v) this.attrs.set("hidden", ""); else this.attrs.delete("hidden"); }
  get href() { return this.getAttribute("href") || ""; } set href(v) { this.setAttribute("href", v); }
  get className() { return this.attrs.get("class") || ""; } set className(v) { this.attrs.set("class", v); }
  get classList() { const list = () => this.className.split(/\s+/).filter(Boolean); return { contains: (c) => list().includes(c), add: (c) => { if (!list().includes(c)) this.className = [...list(), c].join(" "); }, remove: (c) => { this.className = list().filter((x) => x !== c).join(" "); } }; }
  get dataset() { const kebab = (k) => "data-" + k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()); return new Proxy({}, { get: (_, k) => this.getAttribute(kebab(k)) ?? undefined, set: (_, k, v) => { this.setAttribute(kebab(k), v); return true; } }); }
  get tabIndex() { return this.attrs.has("tabindex") ? Number(this.attrs.get("tabindex")) : FOCUS.has(this.tag) && (this.tag !== "a" || this.attrs.has("href")) ? 0 : -1; } set tabIndex(v) { this.attrs.set("tabindex", String(v)); }
  get children() { return this.nodes.filter((n) => n instanceof El); }
  get textContent() { return this.nodes.map((n) => n.textContent).join(""); } set textContent(t) { this.replaceChildren(new Text(String(t))); }
  adopt(n) { if (typeof n === "string") n = new Text(n); if (n.parentElement) n.parentElement.nodes = n.parentElement.nodes.filter((x) => x !== n); n.parentElement = this; return n; }
  append(...ns) { for (const n of ns) this.nodes.push(this.adopt(n)); }
  replaceChildren(...ns) { for (const n of this.nodes) n.parentElement = null; this.nodes = []; this.append(...ns); }
  *all() { for (const n of this.children) { yield n; yield* n.all(); } }
  matches(sel) { return sel.split(",").some((s) => one(this, s.trim())); }
  querySelectorAll(sel) { return [...this.all()].filter((e) => e.matches(sel)); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  closest(sel) { for (let e = this; e instanceof El; e = e.parentElement) if (e.matches(sel)) return e; return null; }
  contains(x) { for (let e = x; e; e = e.parentElement) if (e === this) return true; return false; }
  addEventListener(type, fn) { (this.on[type] ||= []).push(fn); }
  focus() { this.doc.activeElement = this; }
  click() { if (!this.disabled) fire(this, "click"); }
}
function one(e, s) {
  const m = /^([a-z0-9]*)((?:#[\w-]+|\.[\w-]+|\[[\w-]+(?:="?[^\]"]*"?)?\])*)$/.exec(s);
  if (!m) throw new Error(`the fake page reads no selector like ${s}`);
  if (m[1] && e.tag !== m[1]) return false;
  for (const [, kind, name, val] of m[2].matchAll(/([#.[])([\w-]+)(?:="?([^\]"]*)"?)?\]?/g)) {
    if (kind === "#" && e.id !== name) return false;
    if (kind === "." && !e.classList.contains(name)) return false;
    if (kind === "[" && (!e.hasAttribute(name) || (val !== undefined && e.getAttribute(name) !== val))) return false;
  }
  return true;
}
function fire(target, type, more = {}) {
  const ev = { type, target, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...more };
  for (let e = target; e; e = e.parentElement) for (const fn of e.on[type] || []) fn(ev);
  return ev;
}
function page() {
  const doc = { on: {}, activeElement: null };
  doc.createElement = (t) => new El(doc, t);
  const root = new El(doc, "#root");
  let at = root;
  for (const [, comment, close, open, attrs, text] of html.matchAll(/(<!--[\s\S]*?-->|<!doctype[^>]*>)|<\/([a-z0-9]+)>|<([a-z0-9]+)((?:\s+[^\s=>]+(?:="[^"]*")?)*)\s*>|([^<]+)/gi)) {
    if (comment) continue;
    if (close) { at = at.parentElement; continue; }
    if (text !== undefined) { if (text.trim()) at.append(new Text(text)); continue; }
    const e = new El(doc, open.toLowerCase());
    for (const [, k, v] of attrs.matchAll(/([^\s=]+)(?:="([^"]*)")?/g)) e.setAttribute(k, v ?? "");
    at.append(e);
    if (!VOID.has(e.tag)) at = e;
  }
  doc.documentElement = root.children[0];
  doc.body = doc.documentElement.querySelector("body");
  doc.getElementById = (id) => doc.documentElement.querySelector(`#${id}`);
  return doc;
}
/** Shown within a part: nothing between it and the part is hidden (the place itself shows once the shell goes there). */
const shown = (e, part) => { for (let x = e; x && x !== part; x = x.parentElement) if (x.hidden) return false; return true; };
/** What Tab reaches inside a part of the page, in order. */
const tabbable = (part) => [...part.all()].filter((e) => e.tabIndex >= 0 && !e.disabled && shown(e, part) && (FOCUS.has(e.tag) || e.hasAttribute("tabindex")));
/** A key, as a browser takes it: the page hears it first; then Tab moves on within the part, and Enter presses a button. */
function press(doc, key, part, more = {}) {
  const t = doc.activeElement, ev = fire(t, "keydown", { key, ...more });
  if (ev.defaultPrevented) return;
  if (key === "Tab") { const all = tabbable(part), i = all.indexOf(t); all[more.shiftKey ? (i <= 0 ? all.length - 1 : i - 1) : (i + 1) % all.length].focus(); }
  if (key === "Enter" && t.tag === "button") t.click();
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const CAN = ["info", "update.status", "packs.status", "packs.get", "packs.remove"];

/**
 * A fake packs bridge. offered: what the channel offers; have: id -> installed version. get answers when let go:
 * go(answer) with progress first sent through step(e). Calls are counted.
 */
function fakeBridge({ off = false, offered = [], have = {}, broken = {} } = {}) {
  const calls = { status: 0, get: [], remove: [] };
  let pending = null;
  const packs = {
    status: async () => {
      calls.status++;
      const installed = [...Object.entries(have).map(([id, version]) => ({ id, version, size: offered.find((o) => o.id === id)?.size || 1000, files: 2, why: "" })),
        ...Object.entries(broken).map(([id, why]) => ({ id, version: null, size: 0, files: 0, why }))];
      return { off, why: off ? "Downloads are off. No pack address is set." : "", packs: installed, offered: off ? [] : offered };
    },
    get: (id, o) => { calls.get.push(id); return new Promise((resolve) => { pending = { id, resolve, onProgress: o?.onProgress }; }); },
    remove: async (id) => { calls.remove.push(id); if (!have[id] && !broken[id]) return { ok: false, why: `Pack ${id} is not installed.` }; delete have[id]; delete broken[id]; return { ok: true, why: `Pack ${id} is removed.` }; },
  };
  return {
    b: { packs, update: { status: async () => ({ off: true, available: false, why: "Updates are off. No update address is set." }) } },
    calls, have,
    step: (e) => pending.onProgress({ id: pending.id, ...e }),
    go: (answer) => { if (answer.ok) have[pending.id] = answer.version; pending.resolve(answer); },
  };
}
async function place(bridge, can = CAN) {
  const doc = page(), $ = (id) => doc.getElementById(id);
  await mountPacks(doc, bridge, can, "1.0.0");
  const list = $("pack-list");
  const row = (id) => list.querySelector(`[data-pack=${id}]`);
  const status = list.querySelector("[role=status]");
  return { doc, $, list, row, status, buttons: () => list.querySelectorAll("button") };
}
const ART = { id: "art", name: "Test art", version: "1.0.0", size: Math.round(8.4 * MB), files: 3, why: "" };
const FIG = { id: "figures", name: "Figures", version: "1.2.0", size: 120 * MB, files: 40, why: "" };

test("words: sizes, facts, refusals and update states read plainly", () => {
  assert.equal(sizeWords(Math.round(8.4 * MB)), "8.4 MB");
  assert.equal(sizeWords(120 * MB), "120 MB");
  assert.equal(sizeWords(12 * 1024), "12 KB");
  assert.equal(sizeWords(0), "size not known");
  const rows = packRows({ off: false, packs: [{ id: "figures", version: "1.1.0", size: 100, files: 1, why: "" }, { id: "old", version: "2.0.0", size: 2048, files: 1, why: "" }], offered: [ART, FIG] });
  assert.deepEqual(rows.map((r) => [r.id, r.name, packFacts(r)]), [
    ["art", "Test art", "Not installed. Version 1.0.0, 8.4 MB."],
    ["figures", "Figures", "Installed: version 1.1.0. Version 1.2.0 is offered, 120 MB."],
    ["old", "old", "Installed: version 2.0.0, 2 KB."],
  ], "offered first, then installed packs the channel does not offer");
  assert.equal(refusalWords("Bad", "Pack bad was not installed: chunk 1 of models/big.bin is damaged (SHA-256 differs)."), "Bad arrived damaged, so nothing was installed. Try again later.");
  assert.equal(refusalWords("Bad", "Pack bad was not installed: signature does not match any trusted key."), "Bad is not signed with this app's key, so nothing was installed.");
  assert.equal(refusalWords("Bad", "Pack bad was not installed: head has expired."), "The channel's copy of Bad is out of date, so nothing was installed. Try again later.");
  assert.equal(offerWords("Art", "The channel could not be read for art: fetch failed."), "The pack channel could not be reached for Art. Try again later.");
  assert.equal(updateWords({ off: true, why: "Updates are off. No update address is set." }), "Updates are off until this copy has an update address and a signing key.");
  assert.equal(updateWords({ off: true, why: "The update to version 2.0.0 did not start twice, so the app went back to its own copy. Updates are off. No signing key is set yet." }),
    "The update to version 2.0.0 did not start twice, so the app went back to its own copy. Updates are off until this copy has an update address and a signing key.");
  assert.equal(updateWords({ off: false, available: true, why: "Version 2.0.0 is ready to install." }), "Version 2.0.0 is ready to install.");
  assert.equal(updateWords(null), "No update to tell of. The app checks as it starts.");
});

test("off: one plain line why, and no dead buttons; an installed pack can still be removed", async () => {
  const f = fakeBridge({ off: true, offered: [ART] });
  const { list, buttons, $ } = await place(f.b);
  assert.equal(list.querySelector("p").textContent, "Pack downloads are off until this copy has a pack address and a signing key. No asset packs are installed.");
  assert.equal(buttons().length, 0, "no Download while off");
  assert.equal($("upd").textContent, "Updates are off until this copy has an update address and a signing key.", "the update place says off plainly too");
  const g = fakeBridge({ off: true, have: { art: "1.0.0" } });
  const p = await place(g.b);
  assert.equal(p.list.querySelector("p").textContent, "Pack downloads are off until this copy has a pack address and a signing key.");
  assert.deepEqual(p.buttons().map((x) => x.getAttribute("aria-label")), ["Remove art"], "Remove still works; Download does not show");
});

test("offered: name, size, version, installed or not, and buttons named per pack, 44 px, in reading order", async () => {
  const f = fakeBridge({ offered: [ART, FIG], have: { figures: "1.1.0" } });
  const { list, row, buttons } = await place(f.b);
  assert.equal(row("art").querySelector("h4").textContent, "Test art");
  assert.match(row("art").textContent, /Not installed\. Version 1\.0\.0, 8\.4 MB\./);
  assert.match(row("figures").textContent, /Installed: version 1\.1\.0\. Version 1\.2\.0 is offered, 120 MB\./);
  assert.deepEqual(buttons().map((x) => [x.textContent, x.getAttribute("aria-label")]), [
    ["Download", "Download Test art"], ["Download version 1.2.0", "Download version 1.2.0 of Figures"], ["Remove", "Remove Figures"]]);
  assert.ok(buttons().every((x) => x.type === "button" && x.classList.contains("btn") && x.classList.contains("small")), "every button is a .btn.small");
  const front = readFileSync(new URL("../site/front.css", import.meta.url), "utf8"), css = readFileSync(new URL("../site/launcher.css", import.meta.url), "utf8");
  assert.match(front, /\.btn\.small \{ min-height: 44px/, ".btn.small is at least 44 px high");
  assert.match(css, /\.l-pack-do \.btn \{ min-width: 44px \}/, "and at least 44 px wide");
  assert.equal(row("art").getAttribute("aria-labelledby"), row("art").querySelector("h4").id, "each pack is a group named by its heading");
  assert.deepEqual(tabbable(list).map((x) => x.getAttribute("aria-label")), ["Download Test art", "Download version 1.2.0 of Figures", "Remove Figures"], "Tab reaches every button, in order");
  assert.equal(list.querySelector("[role=status]").getAttribute("class"), "vh", "one polite status line, read but not shown");
});

test("downloading by keyboard: progress in words and a bar, told every 10 percent; done lands on what happened", async () => {
  const f = fakeBridge({ offered: [ART, FIG] });
  const { doc, list, row, status } = await place(f.b);
  const go = row("art").querySelector("[data-k=get]");
  go.focus();
  press(doc, "Enter", list);
  assert.deepEqual(f.calls.get, ["art"]);
  assert.equal(doc.activeElement, row("art").querySelector("[data-k=now]"), "the button went, so the keyboard lands on the progress words");
  assert.equal(doc.activeElement.textContent, "Asking the channel for Test art.");
  assert.equal(row("art").querySelector("button"), null, "no Download or Remove while it downloads");
  const told = [status.textContent];
  const total = ART.size;
  f.step({ step: "head", bytes: 0, total: 0 });
  for (let pc = 0; pc <= 100; pc++) {
    f.step({ step: "download", bytes: Math.round((total * pc) / 100), total });
    if (status.textContent !== told.at(-1)) told.push(status.textContent);
  }
  f.step({ step: "check", bytes: total, total });
  told.push(status.textContent);
  assert.deepEqual(told, ["Downloading Test art.", ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `Test art: ${n * 10} percent.`), "Checking every file of Test art."], "told every 10 percent, not every step");
  const bar = row("art").querySelector("progress");
  assert.equal(bar.getAttribute("aria-label"), "Download of Test art");
  assert.equal(bar.getAttribute("value"), String(total));
  assert.equal(bar.getAttribute("max"), String(total));
  assert.equal(row("art").querySelector("[data-k=now]").textContent, "Checking every file of Test art.");
  f.step({ step: "download", bytes: Math.ceil(total * 0.38), total });
  assert.equal(row("art").querySelector("[data-k=now]").textContent, "Downloading Test art: 3.2 MB of 8.4 MB, 38 percent.", "the words say how far, in sizes and percent");
  f.go({ ok: true, why: "Pack art version 1.0.0 is installed.", version: "1.0.0" });
  await tick(); await tick();
  assert.equal(doc.activeElement.textContent, "Test art version 1.0.0 is installed.", "the keyboard lands on what happened");
  assert.match(row("art").textContent, /Installed: version 1\.0\.0, 8\.4 MB\./);
  assert.deepEqual(row("art").querySelectorAll("button").map((x) => x.getAttribute("aria-label")), ["Remove Test art"], "done: no Download, and Remove");
  assert.equal(row("art").querySelector("progress"), null);
});

test("a download finishing while the keyboard is elsewhere leaves it there and says so politely", async () => {
  const f = fakeBridge({ offered: [ART, FIG] });
  const { doc, row, status, $ } = await place(f.b);
  row("art").querySelector("[data-k=get]").click();
  const radio = $("tier").querySelector("input");
  radio.focus();
  f.go({ ok: true, why: "", version: "1.0.0" });
  await tick(); await tick();
  assert.equal(doc.activeElement, radio, "the keyboard is not taken");
  assert.equal(status.textContent, "Test art version 1.0.0 is installed.");
});

test("refused: a damaged pack or a wrong signature, in plain words, with the shell's reason after; it can be tried again", async () => {
  const f = fakeBridge({ offered: [ART] });
  const { doc, row } = await place(f.b);
  row("art").querySelector("[data-k=get]").click();
  f.step({ step: "download", bytes: 100, total: ART.size });
  f.step({ step: "refused", bytes: 0, total: 0 });
  const why = "Pack art was not installed: chunk 1 of models/big.bin is damaged (SHA-256 differs).";
  f.go({ ok: false, why });
  await tick(); await tick();
  assert.equal(doc.activeElement.textContent, "Test art arrived damaged, so nothing was installed. Try again later.");
  assert.equal(row("art").querySelector(".l-note").textContent, why);
  assert.match(row("art").textContent, /Not installed\./);
  assert.deepEqual(row("art").querySelectorAll("button").map((x) => x.textContent), ["Download"], "Download is there to try again; nothing to remove");
  row("art").querySelector("[data-k=get]").click();
  f.go({ ok: false, why: "Pack art was not installed: signature does not match any trusted key." });
  await tick(); await tick();
  assert.equal(doc.activeElement.textContent, "Test art is not signed with this app's key, so nothing was installed.");
  // a refusal the shell kept from before, read from status, and a pack that is on disk but fails its check
  const g = fakeBridge({ offered: [ART], broken: { old: "Pack old is not used: version 1.0.0 is refused: signature does not match any trusted key." } });
  const p = await place(g.b);
  assert.equal(p.row("old").querySelector(".l-pack-why").textContent, "old is on this computer but is not used: it did not pass its check.");
  assert.deepEqual(p.row("old").querySelectorAll("button").map((x) => x.getAttribute("aria-label")), ["Remove old"], "a broken pack can be removed");
  const h = fakeBridge({ offered: [{ id: "art", name: "Test art", version: null, size: 0, files: 0, why: "The channel could not be read for art: fetch failed." }] });
  const q = await place(h.b);
  assert.equal(q.row("art").querySelector(".l-pack-why").textContent, "The pack channel could not be reached for Test art. Try again later.");
  assert.equal(q.buttons().length, 0, "no Download for an offer that could not be read");
});

test("remove asks first, in the page; yes removes it and lands on what happened", async () => {
  const was = globalThis.confirm;
  globalThis.confirm = () => { throw new Error("no confirm(): the page asks"); };
  try {
    const f = fakeBridge({ offered: [ART], have: { art: "1.0.0" } });
    const { doc, list, row } = await place(f.b);
    const rm = row("art").querySelector("[data-k=remove]");
    rm.focus();
    press(doc, "Enter", list);
    assert.deepEqual(f.calls.remove, [], "nothing removed yet");
    assert.match(row("art").textContent, /Remove Test art\? Its files leave this computer\. You can download it again later\./);
    const ask = row("art").querySelector("[role=group]");
    assert.equal(doc.getElementById(ask.getAttribute("aria-labelledby")).textContent.startsWith("Remove Test art?"), true, "the question names the group");
    assert.equal(doc.activeElement.getAttribute("aria-label"), "Keep Test art", "the keyboard starts on the safe answer");
    press(doc, "Tab", list, { shiftKey: true });
    assert.equal(doc.activeElement.getAttribute("aria-label"), "Yes, remove Test art");
    press(doc, "Enter", list);
    press(doc, "Enter", list); // a second press does not remove twice
    await tick(); await tick();
    assert.deepEqual(f.calls.remove, ["art"]);
    assert.equal(doc.activeElement.textContent, "Test art is removed.");
    assert.match(row("art").textContent, /Not installed\. Version 1\.0\.0, 8\.4 MB\./);
    assert.deepEqual(row("art").querySelectorAll("button").map((x) => x.getAttribute("aria-label")), ["Download Test art"], "it can be downloaded again");
    // a pack the channel does not offer: its row goes, and the words stay in the list
    const g = fakeBridge({ have: { old: "2.0.0" } });
    const p = await place(g.b);
    p.row("old").querySelector("[data-k=remove]").click();
    p.row("old").querySelector("[data-k=yes]").click();
    await tick(); await tick();
    assert.equal(p.row("old"), null);
    assert.equal(p.doc.activeElement.textContent, "old is removed.");
    assert.match(p.list.textContent, /The pack channel offers no packs yet\./);
  } finally { globalThis.confirm = was; }
});

test("remove cancelled: Escape or Keep it keeps the pack, and the keyboard goes back to Remove", async () => {
  const f = fakeBridge({ offered: [ART], have: { art: "1.0.0" } });
  const { doc, list, row, status } = await place(f.b);
  row("art").querySelector("[data-k=remove]").focus();
  press(doc, "Enter", list);
  press(doc, "Escape", list);
  assert.deepEqual(f.calls.remove, []);
  assert.equal(doc.activeElement.getAttribute("aria-label"), "Remove Test art");
  assert.equal(status.textContent, "Test art is kept.");
  assert.equal(row("art").querySelector("[role=group]"), null, "the question is gone");
  press(doc, "Enter", list);
  press(doc, "Enter", list); // Keep it
  assert.deepEqual(f.calls.remove, []);
  assert.equal(doc.activeElement.getAttribute("aria-label"), "Remove Test art");
  assert.match(row("art").textContent, /Installed: version 1\.0\.0/);
});

test("without packs in info().can: no call and no buttons", async () => {
  const f = fakeBridge({ offered: [ART] });
  const { list, buttons } = await place(f.b, ["info"]);
  assert.equal(f.calls.status, 0);
  assert.equal(list.textContent, "This copy of the app has no asset packs.");
  assert.equal(buttons().length, 0);
  const g = fakeBridge({ offered: [ART], have: { art: "1.0.0" } });
  const p = await place(g.b, ["info", "packs.status"]);
  assert.equal(p.buttons().length, 0, "status alone: the packs are listed, with nothing to press");
  assert.match(p.list.textContent, /Installed: version 1\.0\.0/);
});
