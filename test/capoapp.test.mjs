// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo and Pastorale of Plenty in the app (p21): what the pages promise, checked where Node can check it. The pages
// themselves need a browser; these read the rules they rest on and the page code that keeps each promise.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chance, createMatch, seedState } from "../src/core/index.js";
import { glass } from "../src/games/glass/rules.js";
import { sayIn, wordsFor } from "../site/words.js";
import { choose } from "../src/games/glass/bot.js";

const src = (f) => readFileSync(new URL(`../site/${f}`, import.meta.url), "utf8");

/** A two-seat game played by bots until seat 0 must lose goods to spoilage, with two or more kinds of good in hand. */
function atSpoilage() {
  for (let k = 0; k < 200; k++) {
    const m = createMatch(glass, { seed: `spoil ${k}`, options: { style: "custom", seats: 2, hand: 9 } });
    for (let i = 0; i < 400 && m.turn !== null; i++) {
      const p = m.position;
      if (p.phase === "spoil" && p.seat === 0 && p.spoil[0] >= 2 && p.hands[0].filter(Boolean).length >= 2) return m;
      m.play(choose(p, chance(seedState(`${m.seed}/${m.list.length}`)), "normal"));
    }
  }
  throw new Error("no spoilage found");
}

test("Pastorale of Plenty: every good to lose, chosen at once and played one move each in order, ends the seat's spoilage", () => {
  const m = atSpoilage(), p = m.position, need = p.spoil[0], hand = [...p.hands[0]];
  // the page's choice: as many as it can from each good in turn, up to the number owed
  let left = need;
  const picks = hand.map((n) => { const k = Math.min(n, left); left -= k; return k; });
  const moves = picks.flatMap((n, good) => Array(n).fill({ do: "spoil", good }));
  assert.equal(moves.length, need);
  for (const mv of moves) {
    assert.equal(m.position.phase, "spoil"); assert.equal(m.position.seat, 0, "the same seat keeps choosing until it is done");
    m.play(mv);
  }
  assert.deepEqual(m.position.hands[0], hand.map((n, g) => n - picks[g]));
  assert.equal(m.position.spoil[0], 0);
  assert.ok(m.position.phase !== "spoil" || m.position.seat !== 0);
});

test("Pastorale of Plenty: the title page's points to win come from the rules", () => {
  const goal = (style) => createMatch(glass, { options: { style } }).position.rule.goal;
  assert.equal(goal("classic"), 10);
  assert.equal(goal("ours"), 14);
  const page = src("glass.js");
  assert.match(page, /const GOALS = Object\.fromEntries\(\["classic", "ours"\]\.map\(\(style\) => \[style, createMatch\(glass/);
  assert.match(page, /\$\{GOALS\.classic\} in Traditional, \$\{GOALS\.ours\} in Capo's own rules\. The short first lesson plays to \$\{LESSON\.options\.goal\}/);
  assert.match(page, /options: \{ style: "custom", seats: 2, size: "small", goal: 8,/, "the lesson plays to 8");
  assert.match(page, /m\.do === "spoils"\) spoilAll\(T, m\.picks\)/, "one press plays every chosen good");
});

test("Capo: the app's Home, the import address, one Next, the ambition jump and the Game menu", () => {
  const page = src("game.js"), html = src("game.html");
  assert.match(page, /const to = either\(null, "\.\.\/site\/home\.html"\); if \(to\) b\.setAttribute\("href", to\);/, "Back to all games goes to the app's Home");
  assert.match(page, /import \{ known as wordsKnown, pick as either, say as said \} from "\.\/words\.js";/, "the app is known from bridge.info(), through site/words.js");
  assert.match(page, /await wordsKnown\(\);/, "the words are known before the first screen is drawn");
  assert.match(page, /if \(location\.hash !== "#import"\) return;/);
  assert.match(page, /\n  importHash\(\); \/\/ game\.html#import/);
  assert.match(page, /nextRow\("Next: you", \(\) => \{ commitTyped\(\); return countryProblem\(\); \}, "you"\)/);
  const step = page.slice(page.indexOf("function stepCountry"), page.indexOf("function toggleOwn"));
  assert.doesNotMatch(step, /pick\.onchange = |el\("datalist"\)/, "choosing a country never redraws the screen under the Next button, and the suggestions are the page's own");
  assert.match(page, /if \(amb\.classList\.contains\("ask"\)\) amb\.onclick = toAmbition;/);
  assert.match(page, /menu\.setAttribute\("aria-label", "Game menu: saves, scenarios and the AI"\)/);
  assert.match(html, /@media \(min-width: 641px\) \{\n  #top \{ flex-wrap: nowrap \}/); // beta-2 review: one row at every width from 641px up
});

test("Capo: in the app the words are the app's", () => {
  // the app with a mouse, and the website with a finger
  const app = (t) => sayIn(wordsFor(true, false), t), web = (t) => sayIn(wordsFor(false, true), t);
  assert.equal(app("Drag to move and pinch or scroll to zoom. Tap any province."), "Drag to move and scroll to zoom. Click any province.");
  assert.equal(app("Continue the game kept in this browser"), "Continue the game kept in the app");
  assert.equal(app("This browser would not keep the scenario."), "The app would not keep the scenario.");
  assert.equal(app("Tap provinces, or tap one on the map."), "Click provinces, or click one on the map.");
  assert.equal(app("Its tapestry"), "Its tapestry");
  assert.equal(web("Tap a country in this browser."), "Tap a country in this browser.");
});
