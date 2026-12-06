// SPDX-License-Identifier: AGPL-3.0-or-later
// beta-1 review: Capo's first Advance with no AI, the map's colours and the phone, read from the page's own source. The same
// was driven in a headless browser at 1280x800, 375x812 and 812x375 when it was fixed.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { RELATION } from "../site/court.js";

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const game = src("site/game.js"), body = (name) => { const i = game.indexOf(`function ${name}(`); assert.ok(i >= 0, name); return game.slice(i, game.indexOf("\n}\n", i)); };

test("with no AI, one press of Advance plays the turn by the rules: no question first, no connect form", () => {
  assert.match(body("advance"), /if \(!connected\(route\)\) return rulesOnly\(\);/);
  assert.doesNotMatch(body("rulesOnly"), /rulesAsk|open\("actions"\)/);
  assert.doesNotMatch(game, /rulesAskBox|rulesFirst|Play a sample turn|Move the world, or connect an AI/);
  assert.match(body("connectLink"), /if \(connected\(route\)\) return \[\];/, "Connect an AI is beside Advance from the first turn, so the tour's word holds");
  const tour = game.slice(game.indexOf("const GUIDE = ["), game.indexOf("];", game.indexOf("const GUIDE = [")));
  assert.doesNotMatch(tour, /first Advance asks/);
});

test("with no AI, Actions offers no ideas the rules ignore, and reads words in your own words by rule (rules version 8)", () => {
  const a = body("actions");
  assert.match(a, /if \(ai\) for \(const t of \["Strengthen the army\."/);
  assert.match(a, /with no AI the rules read it at once/);
  assert.match(a, /takeTyped\(state, geo\(\), t\)/);
  assert.match(a, /\.\.\.\(ai \? \[el\("h3", "Ideas"\), ideas\] : \[\]\)/);
});

test("the lit map lays each owner's colour clearly, and friends and foes has its own colours and a legend", () => {
  const map = src("site/worldmap.js");
  assert.match(map, /tint: o\.landTint\?\.\(style\.map\.tint\) \?\? style\.map\.tint/, "the per-province tint is no longer read as the owner-colour strength");
  assert.match(game, /landTint: \(base\) => Math\.max\(base, 0\.78\)/);
  assert.match(map, /else if \(lit\) litColours\(false\);/, "a map view chosen repaints the lit map's colours");
  assert.equal(new Set(Object.values(RELATION)).size, Object.keys(RELATION).length, "each kind of relation its own colour");
  assert.match(src("site/court.js"), /shown\(\) === "relations" \? \[""/);
});

test("the phone: two rows that hold still, the map view menu clear of the zoom, and the panel beside the dock on its side", () => {
  const html = src("site/game.html"), phone = html.slice(html.indexOf("@media (max-width: 640px) {"), html.indexOf("@media (max-height: 500px)"));
  assert.match(phone, /#top \.mode:not\(\.sandbox\), #top button\.connect \{ display: none \}/);
  assert.match(phone, /#top button\.menu span \{ display: none \}/);
  assert.match(phone, /#view \{ top: auto; bottom: 78px; left: 8px; right: auto/);
  assert.match(html, /@media \(max-height: 500px\) and \(min-width: 641px\) \{\n  #sheet \{ top: calc\(var\(--top-h, 56px\) \+ 8px\); bottom: 8px; left: auto; right: 60px/); // beta-2 review: under the band at its measured height
  assert.match(src("site/worldmap.js"), /the place in the middle stays in the middle when the window changes size/);
});
