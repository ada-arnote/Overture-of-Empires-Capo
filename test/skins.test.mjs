// SPDX-License-Identifier: AGPL-3.0-or-later
// Game skins change shown words and the look, never the rules: the same game under every skin keeps the same hash and save.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { chance, createMatch, packGame, seedState } from "../src/core/index.js";
import { SKINS, TITLES, addCustomSkin, currentSkin, plural, removeCustomSkin, setSkin, setTestSkins, skinSay, skinStyle, skinsShown, term } from "../src/skins/skins.js";

const GAMES = ["banners", "fable", "glass", "inch", "margins", "tile", "stacking", "garden"];
const ROOT = new URL("../", import.meta.url);

test("the skins: our own, and Traditional for testing", () => {
  assert.deepEqual(Object.keys(SKINS), ["ours", "traditional"]);
  assert.deepEqual(SKINS.ours, { id: "ours", name: "Our own", testOnly: false, style: null, words: {} });
  assert.equal(SKINS.traditional.name, "Traditional (for testing)");
  assert.equal(SKINS.traditional.testOnly, true);
  assert.equal(SKINS.traditional.style, "traditional");
  for (const g of GAMES) assert.ok(Object.keys(SKINS.traditional.words[g] || {}).length >= 10, `${g} has a Traditional word table`);
});

test("a test skin shows and is worn only while test skins are on", () => {
  setTestSkins(false);
  assert.equal(setSkin("nothing"), false);
  assert.equal(setSkin("traditional"), true);
  assert.equal(currentSkin().id, "ours");
  assert.deepEqual(skinsShown().map((s) => s.id), ["ours"]);
  assert.equal(skinStyle(), null);
  setTestSkins(true);
  assert.equal(currentSkin().id, "traditional");
  assert.deepEqual(skinsShown().map((s) => s.id), ["ours", "traditional"]);
  assert.equal(skinStyle(), "traditional");
  setSkin("ours");
  assert.equal(currentSkin().id, "ours");
  assert.equal(skinSay("banners", "Choose a province."), "Choose a province.");
});

test("words: whole words, case and simple plurals kept, titles never changed", () => {
  const t = SKINS.traditional;
  assert.equal(skinSay("banners", "Choose one of your own provinces.", t), "Choose one of your own territories.");
  assert.equal(skinSay("banners", "Province 3, PROVINCE", t), "Territory 3, TERRITORY");
  assert.equal(skinSay("glass", "Build a depot, then two towns and a route.", t), "Build a settlement, then two cities and a road.");
  assert.equal(skinSay("glass", "The toll gate moves.", t), "The robber moves.");
  assert.equal(skinSay("glass", "Grain and Glass: trade glass.", t), "Grain and Glass: trade ore.");
  assert.equal(skinSay("glass", "townsfolk", t), "townsfolk");
  assert.equal(skinSay("tile", "A well, and a lane as well.", t), "A monastery, and a road as well.");
  assert.equal(skinSay("tile", "Saffron lays a tile with a steward on the town.", t), "Saffron lays a tile with a knight on the city.");
  assert.equal(skinSay("inch", "An Inch of Ink: your ink.", t), "An Inch of Ink: your trait.");
  assert.equal(skinSay("nogame", "A depot.", t), "A depot.");
  assert.equal(skinSay("glass", 7, t), 7);
  assert.equal(term("glass", "depot", "Depot", t), "Settlement");
  assert.equal(term("glass", "depot", "depot", t), "settlement");
  assert.equal(term("glass", "dice", "Dice", t), "Dice");
  assert.equal(term("glass", "depot", "Depot", SKINS.ours), "Depot");
  assert.equal(plural("territory"), "territories");
  assert.equal(plural("church"), "churches");
});

test("each Traditional table: said twice is said once, and only genre words", () => {
  const t = SKINS.traditional;
  for (const g of GAMES) {
    for (const [k, v] of Object.entries(t.words[g])) {
      assert.equal(k, k.toLowerCase(), `${g}: ${k} is lower case`);
      if (k !== v) assert.equal(skinSay(g, skinSay(g, k, t), t), skinSay(g, k, t), `${g}: "${k}" settles at once`);
    }
  }
  const text = readFileSync(new URL("src/skins/skins.js", ROOT), "utf8");
  for (const name of ["meeple", "Risk", "Catan", "Settlers", "Carcassonne", "Diplomacy", "Slay", "Antiyoy", "territorial.io", "Hive", "Santorini"]) assert.ok(!new RegExp(`\\b${name}\\b`, "i").test(text.replace(/^\/\/.*$/gm, "")), `no ${name}`);
  for (const title of TITLES) assert.equal(skinSay("glass", title, t), title);
});

/** A game played by bots: its save, link and hash, with every event said in the skin's words as a page would. */
async function played(key, seats, skin) {
  const { [key]: game } = await import(`../src/games/${key}/rules.js`), { choose } = await import(`../src/games/${key}/bot.js`);
  setSkin(skin);
  const m = createMatch(game, { seed: `skins-${key}`, options: { seats } }), said = [];
  for (let k = 0; k < 24 && m.turn !== null; k++) {
    const mv = choose(m.position, chance(seedState(`${m.seed}/${m.list.length}`)), "easy");
    if (mv === undefined || mv === null) break;
    said.push(...m.play(mv).map((e) => skinSay(key, JSON.stringify(e))));
  }
  return { save: m.save(), hash: m.fingerprint(), link: JSON.stringify(packGame(m, [], [])), n: m.list.length, said: said.length };
}

test("a game played under each skin gives the same hash and the same save", async () => {
  setTestSkins(true);
  const SEATS = { banners: 2, fable: 2, glass: 3, inch: 2, margins: 3, tile: 2, stacking: 2, garden: 2 };
  for (const key of GAMES) {
    const ours = await played(key, SEATS[key], "ours"), trad = await played(key, SEATS[key], "traditional");
    assert.equal(currentSkin().id, "traditional");
    assert.ok(ours.n > 0, `${key}: moves were played`);
    assert.deepEqual(trad, ours, `${key}: the skin changed nothing kept`);
  }
  setSkin("ours");
  setTestSkins(false);
});

test("a custom skin, too, gives the same hash, save and link", async () => {
  setTestSkins(true);
  const got = addCustomSkin({ format: "overture-skin", version: 1, name: "Test words", base: "traditional", style: "toys", pieces: "tokens", words: Object.fromEntries(GAMES.map((g) => [g, { province: "patch", depot: "hut", coin: "shell", strength: "might" }])) });
  assert.ok(got.ok);
  const SEATS = { banners: 2, fable: 2, glass: 3, inch: 2, margins: 3, tile: 2, stacking: 2, garden: 2 };
  for (const key of GAMES) {
    const ours = await played(key, SEATS[key], "ours"), mine = await played(key, SEATS[key], got.skin.id);
    assert.equal(currentSkin().id, got.skin.id);
    assert.deepEqual(mine, ours, `${key}: the custom skin changed nothing kept`);
  }
  assert.equal(skinSay("banners", "Choose a province.", got.skin), "Choose a patch.");
  assert.equal(skinSay("glass", "Build a town.", got.skin), "Build a city.", "the base's words stay under the file's");
  assert.ok(removeCustomSkin(got.skin.id));
  assert.equal(currentSkin().id, "ours");
  setTestSkins(false);
});

test("no rules code reads a skin", () => {
  const walk = (d) => readdirSync(new URL(d, ROOT), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}${e.name}/`) : e.name.endsWith(".js") ? [`${d}${e.name}`] : []));
  for (const f of [...walk("src/core/"), ...walk("src/games/"), ...walk("src/shelf/")]) assert.ok(!/skins/.test(readFileSync(new URL(f, ROOT), "utf8")), `${f} does not import skins`);
});
