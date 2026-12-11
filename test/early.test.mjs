// SPDX-License-Identifier: AGPL-3.0-or-later
// "Marked early" (the slip rule): site/early.js is written from release/standing.json, the mark is off in the repository
// (MARK_EARLY), and on it shows a badge and one plain line on the cards and pages under their bar. Also the download page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KEYS, earlyModule, earlyPages } from "../tools/early.mjs";
import { EARLY } from "../site/early.js";
import { MARK_EARLY } from "../site/config.js";
import { EARLY_LINE, earlyMark, isEarly, markCards, markPage, pageKey, surfaceOf } from "../site/earlymark.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (f) => readFileSync(path.join(root, f), "utf8");
// The release's copy (tools/release.mjs) turns the marks on and switches the download page, from the desktop app's 1.0 on,
// as it turns the trim on: these tests follow that rule, so they pass in the repository and in the release's copy alike.
const shell = (() => { try { return JSON.parse(read("desktop/package.json")); } catch { return null; } })();
const RELEASED = shell ? Number(String(shell.version).split(".")[0]) >= 1 : MARK_EARLY;

/** A small stand-in for the page: elements with a tag, classes, attributes, children and text. */
class El {
  constructor(tag, attrs = {}) { this.tagName = tag; this.attrs = { ...attrs }; this.kids = []; this.parent = null; this._text = ""; }
  get className() { return this.attrs.class || ""; }
  set className(v) { this.attrs.class = v; }
  get id() { return this.attrs.id || ""; }
  getAttribute(n) { return n in this.attrs ? this.attrs[n] : null; }
  set textContent(v) { this.kids = []; this._text = String(v); }
  get textContent() { return this._text + this.kids.map((k) => (typeof k === "string" ? k : k.textContent)).join(""); }
  adopt(k) { if (typeof k !== "string") k.parent = this; return k; }
  append(...k) { this.kids.push(...k.map((x) => this.adopt(x))); }
  prepend(...k) { this.kids.unshift(...k.map((x) => this.adopt(x))); }
  after(k) { const at = this.parent.kids.indexOf(this); this.parent.kids.splice(at + 1, 0, this.parent.adopt(k)); }
  matches(sel) {
    return sel.split(",").map((s) => s.trim()).some((s) => {
      if (s.startsWith("#")) return this.id === s.slice(1);
      if (s.startsWith(".")) return this.className.split(/\s+/).includes(s.slice(1));
      if (s.startsWith("[")) return s.slice(1, -1) in this.attrs;
      return this.tagName === s;
    });
  }
  all(sel, out = []) { for (const k of this.kids) if (typeof k !== "string") { if (k.matches(sel)) out.push(k); k.all(sel, out); } return out; }
  querySelectorAll(sel) { return this.all(sel); }
  querySelector(sel) { return this.all(sel)[0] || null; }
}
function page(...kids) {
  const body = new El("body");
  body.append(...kids);
  return { body, createElement: (t) => new El(t), getElementById: (id) => body.all(`#${id}`)[0] || null, querySelector: (s) => body.querySelector(s), querySelectorAll: (s) => body.querySelectorAll(s) };
}
const card = (key) => { const li = new El("li", { "data-early": key }), h = new El("h3", { "data-early-at": "" }); h.append(key); li.append(h, new El("p")); return li; };

test("site/early.js is written from release/standing.json, and is current", () => {
  const standing = JSON.parse(read("release/standing.json"));
  assert.equal(read("site/early.js"), earlyModule(standing), "run node tools/early.mjs (or node tools/bundle.mjs)");
  assert.deepEqual(EARLY, earlyPages(standing));
  // beta-1's scores: every page in the app is under 8; on the website, Pastorale of Plenty, Capo and the world map are under 7
  assert.deepEqual(EARLY.website, ["glass", "game", "world"]);
  assert.ok(EARLY.desktop.includes("game") && EARLY.desktop.includes("home"), "Capo and the launcher, by their page keys");
  assert.deepEqual(KEYS, { capo: "game", front: "index", launcher: "home" });
});

test("a page with no score yet is early; one at its bar is not; a surface outside the two is refused", () => {
  const s = { as_of: "t", bars: { desktop: 8, website: 7 }, pages: [
    { surface: "desktop", page: "capo", score: 8 }, { surface: "desktop", page: "glass", score: 7.5 },
    { surface: "website", page: "fable", score: 7 }, { surface: "website", page: "front", score: null },
  ] };
  assert.deepEqual(earlyPages(s), { desktop: ["glass"], website: ["index"] });
  assert.match(earlyModule(s), /^export const EARLY = \{ desktop: \["glass"\], website: \["index"\] \};$/m);
  assert.throws(() => earlyPages({ ...s, pages: [{ surface: "phone", page: "x", score: 1 }] }), /not desktop or website/);
});

test("MARK_EARLY is off in the repository, so nothing is marked; on, the pages under their bar are", () => {
  assert.equal(MARK_EARLY, RELEASED, "the switch is turned on only in the release's copy (tools/release.mjs)");
  assert.match(read("site/config.js"), new RegExp(`^export const MARK_EARLY = ${RELEASED};$`, "m"));
  assert.equal(isEarly("website", "glass"), RELEASED && EARLY.website.includes("glass"));
  assert.equal(isEarly("website", "glass", true), true);
  assert.equal(isEarly("website", "fable", true), false);
  assert.equal(isEarly("desktop", "fable", true), true);
  assert.equal(isEarly("elsewhere", "glass", true), false);
  const d = page(card("glass"), card("fable"));
  assert.deepEqual(markCards(d, "website", false), [], "off: no card marked");
  assert.equal(d.querySelectorAll(".early-mark").length, 0);
});

test("the mark: a badge reading Early, and the one plain line; on cards just after the title, once", () => {
  const m = earlyMark(page());
  assert.equal(m.textContent, EARLY_LINE);
  assert.equal(EARLY_LINE, "Early: still being polished");
  assert.equal(m.querySelector(".early-badge").textContent, "Early:");
  const d = page(card("glass"), card("fable"), card("game"));
  assert.deepEqual(markCards(d, "website", true), ["glass", "game"]);
  assert.deepEqual(markCards(d, "website", true), [], "a second call adds nothing");
  const glass = d.querySelectorAll("[data-early]")[0];
  assert.equal(glass.kids[1].className, "early-mark", "just after the card's title");
  assert.deepEqual(markCards(page(card("fable")), "desktop", true), ["fable"], "the app's list is its own");
});

test("a game page marks itself in its footer, or the credit line, from its own address", () => {
  assert.equal(pageKey("/Overture/play/glass.html"), "glass");
  assert.equal(pageKey("C:/x/dist/play-world.html"), "world");
  assert.equal(pageKey("/Overture/site/"), "index");
  assert.equal(surfaceOf({}), "website");
  assert.equal(surfaceOf({ bridge: {} }), "desktop");
  const foot = new El("footer", { id: "foot" }), d = page(foot);
  assert.equal(markPage(d, "glass", "website", false), false, "off: nothing");
  assert.equal(markPage(d, "glass", "website", true), true);
  assert.equal(foot.kids[0].textContent, EARLY_LINE);
  assert.equal(markPage(d, "glass", "website", true), false, "once");
  const credit = new El("span", { class: "credit" }), story = page(credit);
  assert.equal(markPage(story, "game", "website", true), true);
  assert.equal(markPage(page(new El("footer", { id: "foot" })), "fable", "website", true), false, "at its bar");
});

test("the pages are wired: the front page's cards, the game pages' footers, the story game and the world map", () => {
  const front = read("site/index.html");
  for (const k of ["banners", "fable", "glass", "inch", "game"]) assert.match(front, new RegExp(`data-early="${k}"`), k);
  assert.equal((front.match(/data-early-at/g) || []).length, 5);
  assert.match(read("site/main.js"), /markCards\(document, "website"\)/);
  assert.match(read("site/footer.js"), /markPage\(document\)/);
  assert.match(read("site/game.js"), /^markPage\(document\);/m);
  assert.match(read("site/world.js"), /markPage\(document\)/);
  for (const css of ["site/front.css", "site/table.css"]) assert.match(read(css), /\.early-badge \{/, css);
});

test("the download page: not out yet in the repository, with no download link; the first-run note, the checksum, the licence", () => {
  const html = read("site/download.html"), front = read("site/index.html");
  if (RELEASED) {
    // the release's copy: the link to the code host's release, and the front page's box points here
    assert.match(html, /<a class="btn" href="https:\/\/[^"]+\/releases\/download\/desktop-v[\d.]+\/Overture-of-Empires-[\d.]+-windows\.zip">/);
    assert.doesNotMatch(html, /Not out yet|release:download/);
    assert.match(front, /href="download\.html">Download the app</);
    return;
  }
  assert.match(html, /<!-- release:download\b[\s\S]*Not out yet[\s\S]*<!-- \/release:download -->/);
  assert.doesNotMatch(html, /releases\/download|\.zip"/, "no download link until the release");
  assert.doesNotMatch(html, /<script/, "a page of words only");
  assert.match(html, /Windows 10 or Windows 11, 64-bit/);
  assert.match(html, /MB of free disk space/);
  assert.match(html, /MB of free memory/);
  assert.match(html, /Windows protected your PC/);
  assert.match(html, /<b>More info<\/b>[\s\S]*<b>Run anyway<\/b>/);
  assert.match(html, /Get-FileHash \.\\Overture-of-Empires-&lt;version&gt;-windows\.zip/);
  assert.match(html, /SHA256SUMS\.txt/);
  assert.match(html, /GNU Affero General Public License, version 3 or later/);
  assert.match(html, /<a href="https:\/\/github\.com\/[^"]+">the source code<\/a>/);
  assert.match(html, /<meta name="robots" content="noindex">/, "unlisted until the release, like every page");
  assert.match(front, /<!-- release:app\b[\s\S]*href="download\.html"[\s\S]*<!-- \/release:app -->/, "the front page's desktop-app box links it");
});
