// SPDX-License-Identifier: AGPL-3.0-or-later
// The table pages' words (site/words.js): the app says "in the app" and goes Home, the website keeps its words;
// a mouse is told to click and scroll, a finger to tap and pinch; say() gives longer lines the same way. And the end
// chart shows only the seats that played.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { known, pick, say, sayIn, touchOf, wording, wordsFor, wordingReady } from "../site/words.js";

const read = (f) => readFileSync(new URL(`../site/${f}`, import.meta.url), "utf8");

test("the app and the website each get their own words", () => {
  const app = wordsFor(true, false), web = wordsFor(false, false);
  assert.equal(app.here, "in the app");
  assert.equal(web.here, "in this browser");
  assert.equal(app.brand, "Overture of Empires");
  assert.equal(web.brand, "Overture of Empires: Capo");
  assert.equal(app.home, "../site/home.html"); // the app's Home: the app opens the built table pages in play/, the source ones are in site/
  for (const page of ["overture://app/play/glass.html", "overture://app/site/glass.html"]) assert.equal(new URL(app.home, page).href, "overture://app/site/home.html", page);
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

test("say: the app's place words, and a mouse's hand words, for longer lines", () => {
  const appMouse = (t) => sayIn(wordsFor(true, false), t);
  const cases = [
    ["Not saved: this browser has no room left. Save the game to a file now.", "Not saved: the app has no room left. Save the game to a file now."],
    ["This browser has no room for the game, so closing the page would lose it.", "The app has no room for the game, so closing the app would lose it."],
    ["Everything this site keeps in this browser: 2 KB.", "Everything the app keeps: 2 KB."],
    ["This site's games fill 60 in 100 of the room this browser gives it.", "The app's games fill 60 in 100 of the room the app gives it."],
    ["most of it by other games and scenarios kept on this site", "most of it by other games and scenarios kept in the app"],
    ["Kept in this browser only.", "Kept in the app only."],
    ["Drag to move, scroll or pinch to zoom, tap a province to see it.", "Drag to move, scroll to zoom, click a province to see it."],
    ["Escape, Close or a tap outside close it; taps and a province tapped.", "Escape, Close or a click outside close it; clicks and a province clicked."],
    ["If the browser still refuses the game, the page says so.", "If the app still refuses the game, the page says so."],
    ["Press Check connection. If your browser asks whether this page may reach devices on your network, allow it.", "Press Check connection."],
    ["Is it running? Your browser may also ask whether this page may reach devices on your network: allow it.", "Is it running?"],
    ["Play live: join your browser straight to Ana's. Live: your browsers are joined directly.", "Play live: join your game straight to Ana's. Live: your games are joined directly."],
  ];
  for (const [web, app] of cases) assert.equal(appMouse(web), app, web);
  assert.equal(appMouse("A tapestry, a trap and Tapper stay."), "A tapestry, a trap and Tapper stay.", "only the word tap changes");
  const line = "Tap a stack, pinch or scroll. Kept in this browser.";
  assert.equal(sayIn(wordsFor(false, true), line), line, "the website with a finger keeps every word");
  assert.equal(sayIn(wordsFor(false, false), line), "Click a stack, scroll. Kept in this browser.", "the website with a mouse keeps its place words");
  assert.equal(sayIn(wordsFor(true, true), line), "Tap a stack, pinch or scroll. Kept in the app.", "the app on a touch screen keeps tap");
});

test("say and pick follow the bridge's answer; known() asks it once", async () => {
  await wordingReady({ info: async () => ({ kind: "desktop" }) }, {});
  assert.equal(say("Kept in this browser."), "Kept in the app.");
  assert.equal(pick("w", "a"), "a");
  await wordingReady({ info: async () => ({ kind: "web" }) }, {});
  assert.equal(pick("w", "a"), "w");
  assert.equal(known(), known());
  assert.equal((await known()).app, false, "no shell in Node: the website");
});
