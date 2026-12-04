// SPDX-License-Identifier: AGPL-3.0-or-later
// "Open in the desktop app" on the website (site/openapp.js): under the gate's refusal, a link to the same table in the
// app's scheme and a line that the app is coming. In the app, nothing. The table's hook is at the refusal only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { appLink, offerApp } from "../site/openapp.js";
import { WEB_TRIM } from "../site/config.js";
// the trim is due from the desktop app's 1.0 (the rule in tools/release.mjs, trimDue; written here too, since tools/trim-preview.mjs --check runs this file in a copy with no tools/)
const trimDue = (version) => Number(String(version).split(".")[0]) >= 1;

const DATA = "AE1x-_9zQkRt0abcDEF";

/** Just enough of a page: elements with text, children, after() and remove(), and a MutationObserver run by hand. */
function page() {
  const observers = [];
  class El {
    constructor(tag) { this.tag = tag; this.kids = []; this.parent = null; this.ownerDocument = doc; this.own = ""; }
    get textContent() { return this.own + this.kids.map((k) => k.textContent).join(""); }
    set textContent(t) { this.kids = []; this.own = String(t); for (const o of observers) o.pending = true; }
    append(...k) { for (const x of k) { x.parent = this; this.kids.push(x); } }
    after(x) { const s = this.parent.kids; s.splice(s.indexOf(this) + 1, 0, x); x.parent = this.parent; }
    remove() { if (this.parent) this.parent.kids.splice(this.parent.kids.indexOf(this), 1); this.parent = null; }
  }
  const doc = { createElement: (t) => new El(t) };
  class MutationObserver { constructor(fn) { this.fn = fn; observers.push(this); } observe() { this.on = true; } disconnect() { this.on = false; } }
  const flush = () => { for (const o of observers) if (o.on && o.pending) { o.pending = false; o.fn([]); } };
  const body = new El("body"), line = new El("p");
  body.append(line);
  return { body, line, flush, host: { MutationObserver, location: { protocol: "https:" } } };
}

test("the link carries the game and the #t= hash only", () => {
  assert.equal(appLink("fable", `#t=${DATA}`), `overture-of-empires://play/fable#t=${DATA}`);
  assert.equal(appLink("fable", `https://x.org/play/fable.html?y=1#t=${DATA}`), `overture-of-empires://play/fable#t=${DATA}`);
  assert.equal(appLink("fable", "#t=abc"), "");
  assert.equal(appLink("Fable", `#t=${DATA}`), "");
});

test("on the website: the link and the line under the gate's line, gone when the line goes", () => {
  const { body, line, flush, host } = page();
  const box = offerApp(line, "banners", `#t=${DATA}`, host);
  assert.equal(body.kids[1], box);
  assert.equal(box.kids[0].kids[0].href, `overture-of-empires://play/banners#t=${DATA}`);
  assert.equal(box.kids[0].kids[0].textContent, "Open in the desktop app");
  assert.equal(box.kids[1].textContent, "Not out yet: the desktop app is in a private beta. What the desktop app is");
  assert.equal(box.kids[1].kids[0].href, "../site/#app", "the front page says what the app is");
  line.textContent = "This table uses desktop rules. Open it in the desktop app."; flush(); // written a moment later
  assert.equal(body.kids.length, 2);
  line.textContent = ""; flush(); // a new game, or the title page
  assert.equal(body.kids.length, 1);
});

test("a second refusal replaces the first offer", () => {
  const { body, line, host } = page();
  offerApp(line, "banners", `#t=${DATA}`, host);
  const b = offerApp(line, "glass", `#t=${DATA}`, host);
  assert.equal(body.kids.length, 2);
  assert.equal(body.kids[1], b);
});

test("in the app, and with no table link, nothing shows", () => {
  for (const host of [{ bridge: {} }, { location: { protocol: "overture:" } }]) {
    const { body, line } = page();
    assert.equal(offerApp(line, "banners", `#t=${DATA}`, host), null);
    assert.equal(body.kids.length, 1);
  }
  const { body, line, host } = page();
  assert.equal(offerApp(line, "banners", "#continue", host), null);
  assert.equal(body.kids.length, 1);
});

test("the table's hook is at the gate's refusal of a link, and the website keeps everything", async () => {
  const table = await readFile(new URL("../site/table.js", import.meta.url), "utf8");
  assert.match(table, /if \(!said\.ok\) \{ closeSheet\(\); begin\(m, seatsFor\(roles, -1\), null, 0, look, said\.why, purpose === "link"\); offerApp\(gateLine, G\.key, text\); return undefined; \}/);
  assert.equal(table.match(/offerApp\(/g).length, 1);
  const shell = await readFile(new URL("../desktop/package.json", import.meta.url), "utf8").then(JSON.parse, () => null);
  assert.equal(WEB_TRIM, shell ? trimDue(shell.version) : WEB_TRIM, "the website keeps everything until the desktop app's 1.0");
});
