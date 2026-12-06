// SPDX-License-Identifier: AGPL-3.0-or-later
// The beta-2 cold review's Capo screen findings (p117): the band that keeps Advance and Menu in reach, relations made visible,
// named saves with the country's name, the map kept on the land, ranks counted out of every nation, and the data slips.
// The band's layout and the replace question are checked in the real app by desktop/test/e2e/capofix.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { newWorldGame } from "../src/story/turn.js";
import { RELATION_RULES, monthsOn, relationView } from "../site/capostage.js";
import { onLand } from "../site/worldmap.js";
import { SAVE_NAMES, storySaveWords } from "../site/bridge.js";
import { MOST, addSave, listSaves } from "../site/storysaves.js";
import { standOf } from "../site/capogrow.js";
import { knownWhy } from "../site/court.js";

const NAMES = { POL: "Poland", RUS: "Russia", DEU: "Germany", BLR: "Belarus", LTU: "Lithuania" };
const name = (c) => NAMES[c] || c;
const game = (extra = {}) => ({ ...newWorldGame("POL", "nation", "fix1"), date: "2027-03-01", turn: 9, ...extra });

test("relations: the word, why it stands there, and when a pact warms it next", () => {
  const g = game({ pacts: [{ kind: "peace", a: "POL", b: "DEU", since: "2026-01-01" }], rel: { "DEU|POL": [0, "2026-01-01"] } });
  const v = relationView(g, "POL", "DEU", { name });
  assert.equal(v.word, "neutral"); assert.equal(v.sign, "0");
  assert.ok(v.now.includes("A pact of non-aggression since 2026-01-01."), v.now);
  assert.ok(v.next.includes("It warms a step from 2028-01-01, once the pact has held two years."), v.next);
  const held = relationView({ ...g, date: "2028-02-01" }, "POL", "DEU", { name });
  assert.ok(held.next.some((t) => /^It warms a step when this turn ends \(the pact has held two years\)/.test(t)), held.next);
  const once = relationView({ ...g, date: "2028-02-01", warmed: { "DEU|POL": "2027-06-01" } }, "POL", "DEU", { name });
  assert.ok(once.next.includes("It warms a step from 2028-06-01, once the pact has held two years."), "once a year at most");
});

test("relations: war, a common enemy, drift and the wait for a stronger treaty", () => {
  const war = relationView(game({ wars: [{ pair: "POL|RUS", since: "2026-06-01" }] }), "POL", "RUS", { name });
  assert.equal(war.word, "hostile"); assert.match(war.now[0], /^At war/); assert.deepEqual(war.next, []);
  const both = relationView(game({ wars: [{ pair: "POL|RUS", since: "2026-06-01" }, { pair: "LTU|RUS", since: "2026-06-01" }] }), "POL", "LTU", { name });
  assert.ok(both.now.includes("Both at war with Russia."), both.now);
  assert.ok(both.next.some((t) => /^It warms a step when this turn ends \(a common enemy\)/.test(t)), both.next);
  const bitter = relationView(game({ rel: { "BLR|POL": [-2, "2026-11-01"] } }), "POL", "BLR", { name });
  assert.equal(bitter.word, "bitter");
  assert.ok(bitter.next.includes("Left alone, it eases to cool from 2027-11-01."), bitter.next);
  const trade = relationView(game({ treaties: [{ pair: "DEU|POL", kind: "trade", since: "2026-09-01" }], rel: { "DEU|POL": [1, "2026-09-01"] } }), "POL", "DEU", { name });
  assert.equal(trade.word, "warm");
  assert.ok(trade.next.includes("With no defence treaty or alliance, it cools to neutral from 2028-09-01 unless something lifts it."), trade.next);
  assert.ok(trade.next.includes("A stronger treaty waits until 2028-09-01, two years after this one."), trade.next);
  const quiet = relationView(game(), "POL", "DEU", { name });
  assert.match(quiet.next[0], /^Nothing warms it on its own/);
  assert.ok(RELATION_RULES.length >= 6 && RELATION_RULES.some((t) => /pact of non-aggression held 2 years/.test(t)));
  assert.equal(monthsOn("2026-11-01", 14), "2028-01-01");
});

test("the map keeps to the land: no zoom or drag leaves the screen blank", () => {
  assert.equal(onLand(10, 30, 0, 100), 0, "a view inside the land stays");
  assert.ok(onLand(-60, -40, 0, 100) > 0, "a view off the land's top is brought back");
  const step = onLand(-60, -40, 0, 100); // half 10, margin 10/3: the edge may stand a sixth of the screen past the land
  assert.ok(Math.abs(-60 + step - (0 - 10 / 3)) < 1e-9, step);
  assert.ok(onLand(120, 160, 0, 100) < 0, "and off its bottom");
  assert.equal(onLand(-100, 200, 0, 100), 0, "zoomed out past the land, the land stays whole on the screen");
  assert.ok(onLand(50, 350, 0, 100) < 0, "and is never pushed off it");
});

test("saves are named by the country, never its code, and several named saves stand side by side", () => {
  const g = { player: "RHL", playerName: "Barony of Reihald", turn: 20, seed: "s9" };
  assert.equal(SAVE_NAMES.story(g), "capo-Barony-of-Reihald-turn-20");
  assert.equal(SAVE_NAMES.story(g, "The long war!"), "capo-The-long-war-turn-20");
  assert.equal(SAVE_NAMES.story({ player: "peru", turn: 7 }), "capo-peru-turn-7", "an older game with no name keeps its file name");
  assert.equal(storySaveWords("capo-Barony-of-Reihald-turn-20"), "Barony of Reihald, turn 20");
  assert.equal(storySaveWords("capo-POL-turn-17", { POL: "Poland" }), "Poland, turn 17", "an older save named by its code is named by its country");
  assert.equal(storySaveWords("something-else"), "something-else");
  const kept = new Map(), store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
  assert.equal(addSave(store, g, "Before the war, turn 20", 1, true).ok, true);
  assert.equal(addSave(store, g, "After the war, turn 20", 2, true).ok, true);
  assert.equal(addSave(store, g, "Barony of Reihald, turn 20, October 1, 913", 3).ok, true);
  assert.deepEqual(listSaves(store).map((x) => x.label), ["Barony of Reihald, turn 20, October 1, 913", "After the war, turn 20", "Before the war, turn 20"]);
  assert.equal(addSave(store, g, "After the war, turn 20", 4, true).ok, true);
  assert.equal(listSaves(store).length, 3, "the same name again replaces its own slot");
  assert.ok(MOST >= 10);
});

test("ranks: another country is counted out of every nation, as the player is", () => {
  const g = { player: "POL", rank: { rank: 41, of: 250, total: 30 } };
  const R = { rank: (x, c) => (c === x.player ? { rank: x.rank.rank, of: x.rank.of, total: x.rank.total } : null), table: () => [["RUS", 90, 1], ["DEU", 80, 2], ["POL", 30, 41]] };
  assert.deepEqual(standOf(g, R, "RUS"), { rank: 1, of: 250, total: 90 });
  assert.deepEqual(standOf(g, R, "POL"), { rank: 41, of: 250, total: 30 });
});

test("data slips: how a country is known reads as English", () => {
  assert.equal(knownWhy("a neighbour, and your Envoy"), "as a neighbour, and through your Envoy");
  assert.equal(knownWhy("no border, treaty or talks"), "with no border, treaty or talks");
  assert.equal(knownWhy("an old report"), "through an old report");
});

test("the band: one row from 641px up, with Advance and Menu never shrunk, and the panel under it at its measured height", () => {
  const html = readFileSync(new URL("../site/game.html", import.meta.url), "utf8"), js = readFileSync(new URL("../site/game.js", import.meta.url), "utf8");
  assert.match(html, /@media \(min-width: 641px\) \{\n\s+#top \{ flex-wrap: nowrap \}/);
  assert.match(html, /#top :is\(button\.go, button\.menu\) \{ flex: none \}/);
  assert.match(html, /#sheet \{ position: fixed; left: 8px; top: calc\(var\(--top-h, 62px\) \+ 8px\)/);
  assert.match(js, /setProperty\("--top-h"/);
  assert.match(js, /if \(replacing\) return;/, "one replace question at a time");
  assert.match(js, /const claim = \(\) => \{ replacing\?\.\(\);/, "and it goes when the new game takes the place");
});

test("the cards lane's hooks are read guarded: examples in the era, and the cards seen in other games", () => {
  const js = readFileSync(new URL("../site/game.js", import.meta.url), "utf8");
  assert.match(js, /typeof VOICE\.examplesFor === "function"/);
  for (const f of ["ask", "act", "fact", "person", "title"]) assert.ok(js.includes(`example("${f}", `), f);
  assert.match(js, /typeof DECK\.seenIn === "function"\) \{ try \{ .*state\.lately = DECK\.seenIn\(others\)/);
});
