// SPDX-License-Identifier: AGPL-3.0-or-later
// The table pages' words (site/words.js): the app says "in the app" and goes Home, the website keeps its words;
// a mouse is told to click and scroll, a finger to tap and pinch. And the end chart shows only the seats that played.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { touchOf, wording, wordsFor, wordingReady } from "../site/words.js";

const read = (f) => readFileSync(new URL(`../site/${f}`, import.meta.url), "utf8");

test("the app and the website each get their own words", () => {
  const app = wordsFor(true, false), web = wordsFor(false, false);
  assert.equal(app.here, "in the app");
  assert.equal(web.here, "in this browser");
  assert.equal(app.brand, "Overture of Empires");
  assert.equal(web.brand, "Overture of Empires: Capo");
  assert.equal(app.home, "home.html"); // overture://app/site/home.html, beside the table pages
  assert.equal(web.home, "./");
  assert.equal(app.keeper, "The app");
  assert.equal(web.site, "this site");
});

test("a mouse clicks and scrolls; a finger taps and pinches", () => {
  const mouse = wordsFor(true, false), finger = wordsFor(true, true);
  assert.deepEqual([mouse.tap, mouse.Tap, mouse.Tapping], ["click", "Click", "Clicking"]);
  assert.deepEqual([finger.tap, finger.Tap, finger.Tapping], ["tap", "Tap", "Tapping"]);
  assert.match(mouse.zoom, /^Scroll/);
  assert.match(finger.zoom, /^Pinch/);
  assert.equal(touchOf({ matchMedia: () => ({ matches: true }) }), true);
  assert.equal(touchOf({}), false);
});

test("the bridge says which: desktop is the app, anything else or no answer is the website", async () => {
  assert.equal((await wordingReady({ info: async () => ({ kind: "desktop", can: ["info"] }) }, {})).app, true);
  assert.equal(wording().here, "in the app");
  assert.equal((await wordingReady({ info: async () => ({ kind: "web", can: ["info"] }) }, {})).app, false);
  assert.equal((await wordingReady({ info: () => { throw new Error("no shell"); } }, {})).app, false);
  assert.equal(wording().home, "./");
});

test("the table pages say no browser words of their own and link home through the words", () => {
  const table = read("table.js");
  assert.doesNotMatch(table, /"[^"]*kept only in this browser/);
  assert.doesNotMatch(table, /"Not on this site"/);
  assert.doesNotMatch(table, /\.href = "\.\/"/);
  for (const f of ["banners.js", "fable.js", "inch.js", "inchlive.js", "inchplay.js"]) {
    const text = read(f).split("\n").filter((l) => !/^\s*(\/\/|\/?\*)/.test(l)).join("\n");
    assert.doesNotMatch(text, /["`][^"`]*\b(Tap|tap|Tapping) (a|one|empty|the|Build)\b/, f);
    assert.doesNotMatch(text, /kept in this browser|"(This|Your) browser (cannot|could|took)/, f);
  }
});

test("the end chart is drawn from this game's seats, never the title's demo", () => {
  const table = read("table.js"), begin = table.match(/function begin\(([^)]*)\)/)[1];
  // a parameter named land hid the land-over-time list, so the chart kept the demo's six seats (Plum and Teal in a game for two)
  assert.doesNotMatch(begin, /\bland\b/);
  assert.match(table, /played = land\.map\(\(l\) => l\.slice\(0, seats\)\)/);
  assert.match(table, /real = null; storyN = 0; land = \[\];/); // the demo starts its own list
});

test("the legal line goes to the foot, not under Play", () => {
  const table = read("table.js");
  assert.match(table, /presetKids = \[el\("span", G\.quickText/);
  assert.match(table, /\$\("foot"\)\.prepend\(at\)/);
});
