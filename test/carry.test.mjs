// SPDX-License-Identifier: AGPL-3.0-or-later
// Take your games to the desktop app (site/carry.js, site/carryin.js): the export never holds a key, every record kind goes
// there and back, a hostile or damaged file is refused whole, and an app's own game is replaced only when the player says so.
import test from "node:test";
import assert from "node:assert/strict";
import { CARRY, KEYISH, KIND, TABLES, cleanValue, exportGames, exportOf, fileName } from "../site/carry.js";
import { MOST, asks, bringIn, compare, doneWords, readExport } from "../site/carryin.js";
import { STORY_KEY, tableKey } from "../site/home.js";
import { SETTINGS_KEY } from "../site/shell.js";
import { DRAFT_KEY } from "../site/importer.js";
import { SEATS_KEY, STYLE_KEY } from "../src/map/style.js";
import { scrub } from "../site/ai.js";
import { newWorldGame } from "../src/story/turn.js";
import { scenarioFrom } from "../src/story/scenarios.js";
import { createMatch } from "../src/core/index.js";
import { beginCampaign, writeCampaign } from "../src/core/campaign.js";
import { LEGACY } from "../src/games/banners/legacy.js";
import { banners } from "../src/games/banners/rules.js";
import { fable } from "../src/games/fable/rules.js";
import { glass } from "../src/games/glass/rules.js";
import { inch } from "../src/games/inch/rules.js";
import { margins } from "../src/games/margins/rules.js";
import { stacking } from "../src/games/stacking/rules.js";
import { tile } from "../src/games/tile/rules.js";
import { garden } from "../src/games/garden/rules.js";

const RULES_BY_KEY = { banners, fable, glass, inch, margins, stacking, tile, garden };

/** A store as localStorage is, over a plain object. */
function storeOf(o = {}) {
  return { o, get length() { return Object.keys(o).length; }, key: (i) => Object.keys(o)[i] ?? null, getItem: (k) => (Object.hasOwn(o, k) ? o[k] : null), setItem: (k, v) => { o[k] = String(v); }, removeItem: (k) => { delete o[k]; } };
}
/** A desktop bridge with a saves folder in memory. */
function app(have = {}) {
  const folder = { ...have }, writes = [];
  return {
    folder, writes,
    info: async () => ({ kind: "desktop", can: ["info", "saves.write", "saves.list", "saves.read", "saves.remove"] }),
    saves: {
      list: async (kind) => Object.keys(folder).filter((id) => id.startsWith(`${kind}/`)).map((id) => ({ id, name: id.slice(kind.length + 1, -5), size: 1, when: 1 })),
      write: async (kind, name, data) => { const id = `${kind}/${name}.json`; folder[id] = JSON.parse(JSON.stringify(data)); writes.push(id); return { id }; },
    },
  };
}

const STATE = newWorldGame("POL", "nation", "carry01");
const story = () => JSON.stringify({ state: { ...STATE, turn: 12 }, past: [] });
const tableOf = (key, seed = "carry", seats = 2) => JSON.stringify({ save: createMatch(RULES_BY_KEY[key], { seed, options: { seats } }).save(), kinds: ["you", ...Array(seats - 1).fill("normal")], look: [] });
const CAMPAIGN = writeCampaign(beginCampaign(LEGACY, { id: "carry001", length: 5, seats: 3, who: ["you", "normal", "normal"] }));
const SCEN = scenarioFrom(STATE, { title: "The Carry War", blurb: "A test.", opening: "It begins." });
const LEDGER = JSON.stringify([{ seed: "a1", map: "world", rivals: "even", ticks: 300, ink: 1, mark: 0, nations: 20, won: true }]);
const FAKE = ["sk-or-v1-0123456789abcdefSECRET", "sk-ant-api03-abcdefghijklmnopSECRET", "gsk_abcdefghijklmnopqrstSECRET", "AIzaSyABCDEFGHIJKLMNOPSECRET"];

/** Everything a player could have kept on the website, plus keys and other sites' things that must never go. */
function website() {
  return storeOf({
    [STORY_KEY]: story(),
    ...Object.fromEntries(TABLES.map(([k]) => [tableKey(k), tableOf(k, `carry-${k}`, k === "margins" ? 3 : 2)])),
    "capo-banners-campaign": CAMPAIGN,
    "capo-inch-ledger": LEDGER,
    "capo-scenarios-1": JSON.stringify([SCEN]),
    [DRAFT_KEY]: JSON.stringify({ step: 1, text: "my own world" }),
    [SETTINGS_KEY]: JSON.stringify({ sound: "off", v: 2 }),
    "capo-ai": JSON.stringify({ route: "address", preset: "openrouter", model: "m", key: FAKE[0], remember: true }),
    "capo-ai-key": JSON.stringify({ openrouter: FAKE[1], groq: FAKE[2] }),
    "capo-ai-log": JSON.stringify({ log: [{ preset: "groq", note: `said ${FAKE[3]}` }], days: {} }),
    "capo-tent-theme": "dark",
    "capo-link-abc": JSON.stringify({ game: "banners", pass: "x" }),
    "capo-room-XYZ": "{}",
    "capo-3d-slow": "1",
    "someone-else": FAKE[0],
  });
}

test("the export holds only this site's own keys, and never a key or anything shaped like one", () => {
  const session = storeOf({ "capo-ai-key": JSON.stringify({ openrouter: FAKE[0] }) });
  const f = exportOf(website(), session, new Date(2026, 11, 3)), text = JSON.stringify(f);
  assert.equal(f.kind, KIND);
  assert.equal(f.v, 1);
  for (const k of FAKE) assert.ok(!text.includes(k.slice(0, 14)), `no ${k.slice(0, 6)}...`);
  assert.ok(!text.includes("SECRET"));
  for (const k of Object.keys(f.items)) assert.ok(CARRY.has(k), `${k} is on the list`);
  for (const k of ["capo-ai-key", "capo-link-abc", "capo-room-XYZ", "capo-3d-slow", "someone-else"]) assert.ok(!(k in f.items), `${k} is left out`);
  const ai = JSON.parse(f.items["capo-ai"]);
  assert.equal(ai.key, undefined, "the AI settings lose their old key field");
  assert.equal(ai.preset, "openrouter", "and keep the rest");
  assert.match(f.items["capo-ai-log"], /\[a key\]/, "a key in a value is scrubbed");
  assert.equal(fileName(new Date(2026, 11, 3)), "overture-export-2026-12-03");
  for (const k of CARRY.keys()) assert.ok(!KEYISH.test(k), `${k} does not sound like a key`);
  assert.equal(cleanValue("capo-ai-key", "{}"), null, "a key's place is never read, even by name");
  assert.equal(scrub(FAKE[0]), "[a key]", "ai.js's scrub is the one used");
});

test("the list is the pages' own keys", () => {
  for (const k of [STORY_KEY, SETTINGS_KEY, DRAFT_KEY, SEATS_KEY, STYLE_KEY, ...TABLES.map(([k]) => tableKey(k))]) assert.ok(CARRY.has(k), k);
  assert.ok(CARRY.get(STORY_KEY).game === "story");
});

test("every record kind goes there and back", async () => {
  const web = website(), f = exportOf(web, null), r = readExport(JSON.stringify(f));
  assert.ok(r.ok, r.why);
  assert.equal(r.items.filter((x) => x.c.game).length, 1 + TABLES.length, "the story game and every table game");
  const words = r.words({ POL: "Poland" });
  assert.match(words, /^Capo: Poland, turn 12; Concerto of Conquest: an unfinished game; /);
  assert.match(words, /a campaign, 0 of 5 games played; Rhapsody of Realms: the ledger, 1 game; 1 scenario; your own scenario, half made; \d+ settings\.$/);
  const mine = storeOf(), b = app(), rows = compare(r.items, mine);
  assert.deepEqual(asks(rows), [], "an empty app is asked nothing");
  const done = await bringIn(rows, mine, new Set(), b);
  for (const k of Object.keys(f.items)) assert.equal(mine.o[k], f.items[k], `${k} came in whole`);
  assert.deepEqual(b.writes.sort(), ["campaign/banners-campaign-carry001-0-of-5.json", "ledger/inch-ledger-from-the-website.json", "scenario/capo-scenario-the-carry-war.json"]);
  assert.deepEqual(b.folder["scenario/capo-scenario-the-carry-war.json"], JSON.parse(JSON.stringify(SCEN)));
  assert.equal(done.failed.length, 0);
  assert.match(doneWords(done), /^Brought in: Capo, the story game, Concerto of Conquest, .* and \d+ settings\. Saved in the app: 3 saves\.$/);
  // the same file again changes nothing and saves nothing twice
  const again = await bringIn(compare(r.items, mine), mine, new Set(), b);
  assert.equal(b.writes.length, 3);
  assert.equal(doneWords(again), "Nothing new: the app already has all of it.");
});

test("a hostile or damaged file is refused whole, in plain words", () => {
  const good = exportOf(website(), null), items = good.items;
  const bad = [
    ["not json", "{", /not an export/],
    ["another kind", { ...good, kind: "capo-scenario" }, /not an export/],
    ["a newer version", { ...good, v: 2 }, /newer version/],
    ["no version", { ...good, v: "1" }, /not an export/],
    ["an extra field", { ...good, run: "x" }, /damaged/],
    ["items as a list", { ...good, items: [] }, /damaged/],
    ["nothing in it", { ...good, items: {} }, /holds no games/],
    ["a key's place", { ...good, items: { ...items, "capo-ai-key": "{}" } }, /does not know/],
    ["an unknown key", { ...good, items: { ...items, "capo-everything": "1" } }, /does not know/],
    ["a key in a value", { ...good, items: { ...items, "capo-tent-theme": FAKE[1] } }, /shaped like an AI key/],
    ["a number for text", { ...good, items: { ...items, "capo-tent-theme": 3 } }, /not text/],
    ["too large", { ...good, items: { ...items, "capo-tent-theme": "x".repeat(70000) } }, /too large/],
    ["a damaged story", { ...good, items: { ...items, [STORY_KEY]: JSON.stringify({ state: { v: 1 } }) } }, /Capo's game could not be read/],
    ["a story not JSON", { ...good, items: { ...items, [STORY_KEY]: "{{" } }, /damaged/],
    ["another game's save", { ...good, items: { ...items, [tableKey("fable")]: items[tableKey("banners")] } }, /Shanty of the Shores's game could not be read/],
    ["a seat by link", { ...good, items: { ...items, [tableKey("glass")]: JSON.stringify({ ...JSON.parse(items[tableKey("glass")]), kinds: ["you", "away"] }) } }, /Pastorale of Plenty's game/],
    ["a changed campaign", { ...good, items: { ...items, "capo-banners-campaign": CAMPAIGN.replace('"length":5', '"length":10') } }, /campaign could not be read/],
    ["a strange scenario", { ...good, items: { ...items, "capo-scenarios-1": JSON.stringify([{ kind: "capo-scenario", v: 1 }]) } }, /scenarios could not be read/],
    ["a strange ledger", { ...good, items: { ...items, "capo-inch-ledger": "[1]" } }, /ledger could not be read/],
    ["a prototype", `{"kind":"overture-export","v":1,"items":{"__proto__":"x"}}`, /does not know/],
  ];
  for (const [what, file, why] of bad) {
    const r = readExport(typeof file === "string" ? file : JSON.stringify(file));
    assert.equal(r.ok, false, what);
    assert.match(r.why, why, what);
    assert.ok(r.why.length < 200 && /\.$/.test(r.why), `${what}: one plain sentence or two`);
  }
  assert.equal(readExport("x".repeat(MOST + 1)).ok, false, "a file too large is not even read");
});

test("replacing the app's own asks first; what is not replaced is kept, and its game saved instead", async () => {
  const web = website(), r = readExport(exportOf(web, null));
  assert.ok(r.ok, r.why);
  const theirs = tableOf("banners", "the-apps-own"), mine = storeOf({ [tableKey("banners")]: theirs, [STORY_KEY]: story(), [SETTINGS_KEY]: "{}" });
  const rows = compare(r.items, mine), qs = asks(rows);
  assert.deepEqual(qs.map((q) => q.id), [tableKey("banners"), "settings"], "the same story game is not asked about; the other game and the settings are");
  assert.match(qs[0].words, /^Put the website's Concerto of Conquest game in place of the app's\.$/);
  let b = app({ "table/banners-0.json": {} });
  let done = await bringIn(rows, mine, new Set(), b);
  assert.equal(mine.o[tableKey("banners")], theirs, "not replaced without a yes");
  assert.equal(mine.o[SETTINGS_KEY], "{}");
  assert.ok(b.writes.includes("table/banners-0-web.json"), "the website's game is saved in the app instead, beside the app's own");
  assert.equal(JSON.stringify(b.folder["table/banners-0-web.json"]), JSON.parse(r.items.find((x) => x.key === tableKey("banners")).text).save);
  assert.match(doneWords(done), /Kept the app's own Concerto of Conquest and the app's settings\./);
  b = app();
  done = await bringIn(compare(r.items, mine), mine, new Set([tableKey("banners"), "settings"]), b);
  assert.equal(mine.o[tableKey("banners")], web.o[tableKey("banners")], "replaced after a yes");
  assert.equal(mine.o[SETTINGS_KEY], web.o[SETTINGS_KEY]);
  assert.ok(!b.writes.some((id) => id.startsWith("table/")));
});

test("Export my games writes one download, and says so", async () => {
  const wrote = [], b = { saves: { write: async (kind, name, data) => { wrote.push([kind, name, data]); return { id: `${name}.json` }; } } };
  const said = await exportGames({ local: website(), session: null, now: new Date(2026, 0, 9), b });
  assert.equal(wrote.length, 1);
  assert.equal(wrote[0][1], "overture-export-2026-01-09");
  assert.equal(wrote[0][2].kind, KIND);
  assert.match(said, /^Exported to overture-export-2026-01-09\.json\. In the desktop app, open Home and choose Bring in games from the website\.$/);
  assert.match(await exportGames({ local: storeOf(), session: null, b }), /^Nothing to export yet/);
  assert.match(await exportGames({ local: website(), session: null, b: { saves: { write: async () => { throw new Error("no"); } } } }), /^Not exported/);
});
