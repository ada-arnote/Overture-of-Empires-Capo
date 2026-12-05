// SPDX-License-Identifier: AGPL-3.0-or-later
// Skins, further: a skin chosen anywhere (the launcher too) is worn once on the next board, the website's Testing switch,
// and the helpers that now say their lines in the skin's words (the coach, live play, options, the launcher's Settings).
import { test } from "node:test";
import { PUBLIC_TEST_SKINS } from "../site/config.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

class Shelf { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } clear() { this.m.clear(); } }
Object.defineProperty(globalThis, "localStorage", { value: new Shelf(), configurable: true, writable: true });
const { SKIN_KEY, WORN_KEY, currentSkin, setSkin, setTestSkins, wearSkin } = await import("../src/skins/skins.js");
const { setTestFlag, skinned, testFlag, testSeen, useGame } = await import("../site/words.js");
const ROOT = new URL("../", import.meta.url);
const src = (f) => readFileSync(new URL(f, ROOT), "utf8");
const STYLES = [["paper", "Paper"], ["traditional", "Traditional"]];

test("a skin's look is put on once, on a board that has it", () => {
  localStorage.clear(); setTestSkins(true); setSkin("ours");
  assert.equal(wearSkin(STYLES), null, "our own puts nothing on");
  setSkin("traditional"); // as the launcher's Settings does: no board there
  assert.equal(wearSkin([["paper", "Paper"]]), null, "a board without the style waits");
  assert.equal(localStorage.getItem(WORN_KEY), null);
  assert.equal(wearSkin(STYLES), "traditional", "the next board with it wears it");
  localStorage.setItem("capo-style", "traditional"); // as the board's setStyle keeps it
  assert.equal(wearSkin(STYLES), null, "only once: a board style chosen later stays");
  setSkin("ours");
  assert.equal(wearSkin([["paper", "Paper"]]), null, "a board without the default waits too");
  assert.equal(wearSkin([["war", "War table"], ...STYLES]), "war", "back to our own takes the Traditional look off: the default style again");
  assert.equal(localStorage.getItem(WORN_KEY), "ours");
  assert.equal(wearSkin([["war", "War table"], ...STYLES]), null, "once");
});

test("back to our own keeps a board style the player chose by hand since", () => {
  localStorage.clear(); setTestSkins(true); setSkin("traditional");
  const all = [["war", "War table"], ["campaign", "Campaign map"], ...STYLES];
  assert.equal(wearSkin(all), "traditional");
  localStorage.setItem("capo-style", "campaign"); // chosen in Board style afterwards
  setSkin("ours");
  assert.equal(wearSkin(all), null, "the player's own choice stays");
  assert.equal(localStorage.getItem(WORN_KEY), "ours");
  setSkin("traditional");
  assert.equal(wearSkin(all), "traditional");
  localStorage.setItem("capo-style", "traditional");
  setTestSkins(false);
  assert.equal(wearSkin(all), null, "a kept test skin waits while test skins are off, as before");
  setTestSkins(true); setSkin("ours");
  assert.equal(wearSkin(all), "war");
});

test("a kept test skin waits while test skins are off, and marks nothing", () => {
  localStorage.clear(); setTestSkins(true); setSkin("traditional"); setTestSkins(false);
  assert.equal(currentSkin().id, "ours");
  assert.equal(wearSkin(STYLES), null);
  assert.equal(localStorage.getItem(WORN_KEY), null);
  setTestSkins(true);
  assert.equal(wearSkin(STYLES), "traditional");
  setSkin("ours"); setTestSkins(false);
});

test("the Testing switch: shown once ?test=1 was used, and turns the kept flag off and on", () => {
  const host = { localStorage: new Shelf(), location: { search: "" } };
  assert.equal(testSeen(host), PUBLIC_TEST_SKINS, "everyone sees the switch while test skins are public");
  host.location.search = "?test=1";
  assert.equal(testFlag(host), true);
  assert.equal(testSeen(host), true);
  assert.equal(setTestFlag(false, host), false, "off, even with ?test=1 still in the address");
  assert.equal(testSeen(host), true, "the switch stays to turn it on again");
  host.location.search = "";
  assert.equal(setTestFlag(true, host), true);
  assert.equal(host.localStorage.getItem("capo-test"), "1");
  assert.equal(testSeen({ localStorage: new Shelf() }), PUBLIC_TEST_SKINS);
  if (PUBLIC_TEST_SKINS) {
    const fresh = { localStorage: new Shelf(), location: { search: "" } };
    assert.equal(testFlag(fresh), true, "public: on for a new visitor");
    fresh.location.search = "?test=0";
    assert.equal(testFlag(fresh), false, "?test=0 turns it off in this browser");
    fresh.location.search = "";
    assert.equal(testFlag(fresh), false, "and it stays off");
  }
  const old = { localStorage: new Shelf() }; old.localStorage.setItem("capo-test", "1");
  assert.equal(testSeen(old), true, "a browser given ?test=1 before the switch came sees it too");
  setTestSkins(false);
});

test("helpers say their lines in the page game's skin words", () => {
  setTestSkins(true); setSkin("traditional"); useGame("inch");
  assert.equal(skinned("Pour into empty land."), "Attack into neutral land.");
  assert.equal(skinned("Waiting for your friend at the room's table...", "inch"), "Waiting for your friend at the room's table...");
  useGame(""); setSkin("ours"); setTestSkins(false);
  assert.equal(localStorage.getItem(SKIN_KEY), null);
});

test("the wiring: coach, live play, options, tooltips, the launcher and the table's Testing switch", () => {
  const coach = src("site/coach.js");
  assert.match(coach, /import \{ skinned \} from "\.\/words\.js"/);
  assert.match(coach, /e\.textContent = skinned\(text\)/, "every element the coach makes");
  assert.match(coach, /const text = skinned\(/, "each step's words");
  const play = src("site/inchplay.js");
  assert.match(play, /const inked = \(t\) => skinned\(t, "inch"\)/);
  assert.ok(!/\b(?:say|status)\.textContent = (?!inked\()/.test(play), "every live-play line set straight on the page");
  const table = src("site/table.js");
  assert.match(table, /new Option\(skinned\(t\), String\(v\)\)/, "switch and choice options");
  assert.match(table, /label, own: true, note:/, "the rule sets keep their own names");
  assert.match(table, /b\.append\(own \? label : skinned\(label\)\)/);
  assert.match(table, /if \(testSeen\(\)\) \{\n\s+row\("Testing"/, "the Testing switch, only once seen");
  assert.match(table, /const st = wearSkin\(board\.styles\); if \(st\) board\.setStyle\(st\);/, "a skin chosen in the launcher is worn on the next board");
  assert.match(src("site/stackboard.js"), /box\.title = skinned\(/);
  assert.match(src("site/glass.js"), /if \(more\) c\.title = skinned\(more\)/);
  const settings = src("site/settings.js");
  assert.match(settings, /el\(doc, "legend", \{\}, "Words and look"\)/);
  assert.match(settings, /skinSet\.hidden = shown\.length < 2/, "shown only while test skins are on");
  assert.match(settings, /changes the words and the board look in every game, and nothing else/);
  assert.match(settings, /part\("words", "Words and look", skinSet\)/); // p68: its own part of Settings
});
