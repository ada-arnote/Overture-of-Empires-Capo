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
  assert.equal(skinSay("glass", "Pastorale of Plenty: trade glass.", t), "Pastorale of Plenty: trade ore.");
  assert.equal(skinSay("glass", "townsfolk", t), "townsfolk");
  assert.equal(skinSay("tile", "A well, and a lane as well.", t), "A monastery, and a road as well.");
  assert.equal(skinSay("tile", "Saffron lays a tile with a steward on the town.", t), "Saffron places a tile with a knight on the city.");
  assert.equal(skinSay("inch", "Rhapsody of Realms: your ink.", t), "Rhapsody of Realms: your trait.");
  assert.equal(skinSay("nogame", "A depot.", t), "A depot.");
  assert.equal(skinSay("glass", 7, t), 7);
  assert.equal(term("glass", "depot", "Depot", t), "Settlement");
  assert.equal(term("glass", "depot", "depot", t), "settlement");
  assert.equal(term("glass", "dice", "Dice", t), "Dice");
  assert.equal(term("glass", "depot", "Depot", SKINS.ours), "Depot");
  assert.equal(plural("territory"), "territories");
  assert.equal(plural("church"), "churches");
});

test("each Traditional table: said twice is said once, and no other game's name", () => {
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

test("a or an by the shown word, and verbs that agree with a word made plural", async () => {
  const { aOrAn } = await import("../src/skins/skins.js");
  assert.deepEqual(["ore", "archer", "infantry", "unit", "one", "hour", "house", "European", "artillery", "trait"].map(aOrAn), ["an", "an", "an", "a", "a", "an", "a", "a", "an", "a"]);
  const t = SKINS.traditional;
  assert.equal(skinSay("stacking", "Place a Slinger: a slinger stays put.", t), "Place an Archer: an archer stays put.");
  assert.equal(skinSay("garden", "An overgrown stone. AN OVERGROWN STONE.", t), "A captured stone. A CAPTURED STONE.");
  assert.equal(skinSay("banners", "A soldier is 1 to 4, a gun 10 or more.", t), "An infantry is 1 to 4, an artillery 10 or more.");
  assert.equal(skinSay("inch", "Pick an ink.", t), "Pick a trait.");
  assert.equal(skinSay("glass", "A glass cup, a toll.", t), "An ore cup, a knight.");
  assert.equal(skinSay("glass", "An apple, a grain.", t), "An apple, a grain.", "an article before a word the skin keeps stays");
  assert.equal(skinSay("inch", "Your strength grows. Strength comes back; its strength is low and strength pips show it.", t), "Your troops grow. Troops come back; its troops are low and troops pips show it.");
  assert.equal(skinSay("margins", "Its strength was 3.", t), "Its units were 3.");
  assert.equal(skinSay("inch", "A share of your strength is sent.", t), "A percentage of your troops is sent.", "a phrase keeps its own verb");
});

test("the leaks the fidelity review found: Banners suits, fortify and armies; Inch keeps nation and boat; Fable and Hedge", () => {
  const t = SKINS.traditional;
  assert.deepEqual(["drum suit", "horn suit", "banner suit", "crown"].map((k, i) => term("banners", k, ["Drum", "Horn", "Banner", "Crown"][i], t)), ["Infantry", "Cavalry", "Artillery", "Wild card"]);
  assert.equal(term("banners", "banner suits", "Banners", SKINS.ours), "Banners");
  assert.equal(skinSay("banners", "Hold the Drum Country, and raise your banner.", t), "Hold the Drum Country, and raise your banner.", "a place or a banner keeps its word");
  assert.equal(skinSay("banners", "Attack, move once, or end your turn. 6 strong, 1 strong. Press Roll it out.", t), "Attack, fortify once, or end your turn. 6 armies, 1 army. Press Attack until done.");
  assert.equal(skinSay("inch", "Empty land, about 12 cells. A nation's boat.", t), "Neutral land, about 12 tiles. A nation's boat.");
  assert.equal(skinSay("inch", "Iron gall ink", t), "Iron gall trait");
  assert.equal(skinSay("fable", "Choose a village or unit", t), "Choose a capital or unit");
  assert.equal(skinSay("tile", "Saffron lays a tile, with a steward on the lane.", t), "Saffron places a tile, with a thief on the road.");
  const src = (f) => readFileSync(new URL(f, ROOT), "utf8");
  assert.match(src("site/banners.js"), /const suitName = \(k, many = false\) => term\(/);
  assert.ok(!/SUITS\[suitOf\(p, c\)\]|`\$\{SUITS\[k\]\}:|suits: SUITS\b/.test(src("site/banners.js")), "every suit shown is said through the skin");
  assert.match(src("site/banners.js"), /landText: \(c, goal\) => `\$\{c\}, goal \$\{goal\}`/);
  assert.match(src("site/inchlive.js"), /skinned\(`\$\{i\.name\} ink`\)/, "the leaderboard");
  assert.match(src("site/inchlive.js"), /say: \(t\) => skinned\(t, "inch"\)/, "the border plates");
  assert.match(src("site/fable.js"), /\$\("do"\)\.replaceChildren\(skinned\(/);
  assert.match(src("site/tile.js"), /\$\("men-cap"\)\.textContent = skinned\(/, "the pieces' heading (it names whichever pieces are on)");
  assert.match(src("site/glass.js"), /name: skinned\(name\)/, "the goods key");
});

test("the inspiration, named only in test builds, in the rules description and How to play", () => {
  const table = readFileSync(new URL("site/table.js", ROOT), "utf8");
  const want = { banners: "Risk", inch: "Territorial.io and OpenFront.io", glass: "Catan", fable: "Slay", margins: "Diplomacy", tile: "Carcassonne", stacking: "the family of stacking chess-like games", garden: "the family of garden-harmony tile games" };
  for (const [g, x] of Object.entries(want)) assert.ok(table.includes(`${g}: "${x}"`), `${g}: Traditional (inspired by ${x})`);
  assert.match(table, /inspiredCaption = \(key, on = testSkins\(\)\) => \(on && /, "only while test skins are on");
  assert.match(table, /caption = !none && setup\.style === "classic" \? inspiredCaption\(G\.key\) : ""/, "the rules description");
  assert.match(table, /caption = classic \? inspiredCaption\(G\.key\) : ""/, "How to play");
  assert.equal((table.match(/inspiredCaption\(G\.key\)/g) || []).length, 2, "nowhere else");
  assert.match(table, /attribution\(x\) \? plain\("span", x\) : el\("span", x\)/, "the rules card in the skin's words, attribution as written");
  for (const name of ["Gungi", "Pai Sho"]) assert.ok(!table.includes(name), `ruling 91: no ${name}`);
  assert.match(readFileSync(new URL("site/fable.js", ROOT), "utf8"), /classic: "Traditional: inspired by Slay\./);
  assert.match(readFileSync(new URL("site/glass.js", ROOT), "utf8"), /Traditional rules are inspired by Catan\. Not affiliated with or endorsed by its makers\. Our own island, names and art\./);
});

test("ruling 175: Traditional says each game in its inspiration's own words; the stacking game and Floral Harmony keep the family's", () => {
  const t = SKINS.traditional;
  assert.equal(skinSay("banners", "Each turn: hand in cards if you like, place new strength, attack as often as you like, then move once or end your turn.", t), "Each turn: trade in cards if you like, place new armies, attack as often as you like, then fortify once or end your turn.");
  assert.equal(skinSay("banners", "Then a neighbour that is not yours. Strength is low; Full strength. Three alike. Your secret goal. Knockouts. Lose your last province and you are out.", t), "Then an adjacent territory that is not yours. Armies are low; Full strength. Three of a kind. Your secret mission. Eliminations. Lose your last territory and you are eliminated.");
  assert.equal(skinSay("fable", "Income 12, upkeep 9, purse 23. If it cannot pay, its units disband and leave a cairn. A scout, a guard, a captain, a marshal, a fort.", t), "Income 12, wages 9, treasury 23. If it goes bankrupt, its units disband and leave a grave. A peasant, a spearman, a knight, a baron, a castle.");
  assert.equal(skinSay("tile", "A lane ends at a junction. Lay it, with a steward. Final scores.", t), "A road ends at a crossing. Place it, with a follower. Final scoring.");
  assert.equal(skinSay("margins", "Two seats meet head on: the weaker bounces. Winter, after autumn: each port grows 1; strength past supply is lost. Back a move into. On to the talk.", t), "Two powers meet head-to-head: the weaker stands off. Winter, after fall: each supply centre builds 1; units past supply are disbanded. Support a move into. On to the diplomatic phase.");
  assert.equal(skinSay("inch", "Choose a share. If your tower is taken, it moves. You are out.", t), "Choose a percentage. If your capital is taken, it moves. You are eliminated.");
  assert.equal(skinSay("stacking", "A pebble strikes.", t), "A pawn captures.", "the stacking game: family words, unchanged by this ruling");
  assert.equal(skinSay("garden", "Sow a plant.", t), "Place a stone.", "Floral Harmony: family words, unchanged by this ruling");
});
