// SPDX-License-Identifier: AGPL-3.0-or-later
// The desktop app's home (site/home.html): Continue (the games in progress and the newest saves in the app), the games,
// the importer, and the app itself.
// It uses only the bridge calls that info().can names. On the website it is never linked; there the page keeps its
// plain note that it is the app's home, with a link to the front page.
// Saves: each row under Continue links to its game with the save's id in the hash, "#open=<kind>/<file>.json". The page
// checks the id and opens it the way its own list of saves does (site/savelist.js openHanded). Only the id goes in the
// address, never the save itself.
// Games in progress: each page keeps its game in this browser's storage, under the same origin as this page. The story game
// keeps one under STORY_KEY and opens it on its own; each table game keeps one under capo-<key>-2 (site/table.js), and its
// row links with "#continue", which resumes it as the page's own Continue does (site/savelist.js continueHanded).
// Home only reads them: it never writes or removes one.
import { makeBridge, storySaveWords } from "./bridge.js";
import { VERSION } from "./config.js";
import { guard } from "./guard.js";
import { CONTINUE, SAVE_ID, whenWords } from "./savelist.js";
import { bringPart } from "./carryin.js";
import { startLook } from "./looks.js";
import { gamePage } from "./gamepage.js";
import { CHANGELOG_URL, NEWS } from "./news.js";
import { readPlays } from "./plays.js";
import { EARLY_LINE, isEarly } from "./earlymark.js";
import { GAME_ICONS, iconOf, iconTree, launcherMark } from "./gameicons.js";

const PLAY = "../play/";

/** The listed games, in the front page's order, with its pictures. shot: the one picture the library's card and the front page
 *  show; shots: [file, width, height, alt] for each screenshot on the game's page (tools/shots.mjs), its large one first. */
export const GAMES = [
  { key: "banners", name: "Concerto of Conquest", kind: "World conquest, with dice", says: "Take and hold the world map. Against bots or friends.", shot: ["banners.webp", 1692, 741], alt: "The world board of Concerto of Conquest in four players' colours.",
    shots: [["banners-mid.webp", 960, 600, "Concerto of Conquest mid-game: the world map split between four colours, a soldier and a number on every province."], ["banners-fight.webp", 960, 600, "A fight in Concerto of Conquest: three dice beat two, and Plum takes Spice Isle. The panel says what the throw did."], ["banners-open.webp", 960, 600, "Close in on Concerto of Conquest early on: provinces in Africa and Asia, each with its soldier and its strength."], ["banners-end.webp", 960, 600, "The end of a game of Concerto of Conquest: Plum wins with all the land, with each player's place and a chart of land over time."]] },
  { key: "fable", name: "Shanty of the Shores", kind: "Hex island war", says: "Villages, purses and upkeep on a hex island.", shot: ["fable.webp", 720, 450], alt: "Shanty of the Shores: a hex island in six colours, with villages and knights.",
    shots: [["fable-mid.webp", 960, 600, "Shanty of the Shores mid-game: a hex island in three colours, with villages, towers, pawns and their purses."], ["fable-cut.webp", 960, 600, "Shanty of the Shores: Teal takes a hex and cuts Saffron's land in two. The part cut off is marked: no pay."], ["fable-open.webp", 960, 600, "Close in on Shanty of the Shores's first round: village halls with flags, pawns, woods and forts on raised hexes."], ["fable-end.webp", 960, 600, "The end of a game of Shanty of the Shores: Teal wins, the only one left, with a chart of each player's land."]] },
  { key: "glass", name: "Pastorale of Plenty", kind: "Settle and trade", says: "Roll for goods, build and trade. First to the points wins.", shot: ["glass.webp", 720, 450], alt: "Pastorale of Plenty: hexes of grain, clay, glass and salt, with roads and houses.",
    shots: [["glass-mid.webp", 960, 600, "Pastorale of Plenty mid-game: hexes of grain, clay, glass and salt with their numbers, and the players' routes and houses."], ["glass-roll.webp", 960, 600, "A roll in Pastorale of Plenty: the dice show 9, and the eight hexes with a 9 pay their goods."], ["glass-open.webp", 960, 600, "Close in on Pastorale of Plenty early on: numbered hexes, the first houses and the first routes."], ["glass-end.webp", 960, 600, "The end of a game of Pastorale of Plenty: Saffron reaches the points first, with a chart of points over time."]] },
  { key: "inch", name: "Rhapsody of Realms", kind: "Real time", says: "Grab land in real time, among up to fifty nations.", shot: ["inch.webp", 720, 450], alt: "Rhapsody of Realms: Europe and Africa in small hexes, nations in bright inks.",
    shots: [["inch-mid.webp", 960, 600, "Rhapsody of Realms halfway through: Europe, Africa and Asia in small hexes, each nation in its own ink."], ["inch-fall.webp", 960, 600, "Rhapsody of Realms, close in: nations press on each other's borders, and plates show your strength against a neighbour's."], ["inch-open.webp", 960, 600, "Rhapsody of Realms early on: twenty nations spread over the map, with empty land still between them."], ["inch-end.webp", 960, 600, "The end of a game of Rhapsody of Realms: Yarrow holds most of the map. A table lists each nation's land, strength and ink."]] },
  { key: "game", name: "Capo, the story game", kind: "Story game", says: "Lead a country. An AI you bring tells the story, or play by the rules alone.", shot: ["capo.webp", 960, 600], alt: "Capo's relief map of Europe, with armies and fleets as counters.",
    shots: [["capo-card.webp", 960, 600, "Capo's first turn as Poland: the relief map of Poland and its neighbours, with Lublin's card open."], ["capo-council.webp", 960, 600, "Capo's council: each adviser says what they care for, and two of them answer each other on a question."], ["capo-setup.webp", 960, 600, "Starting a game of Capo: the last setup step, Late 2026 as Poland, beside the map."]] },
];

/** The early games: playable, not finished. Their names are the ones their own pages use; shots as in GAMES. */
export const EARLY = [
  { key: "margins", name: "Envoy Ensemble", says: "Make promises, then everyone writes orders at once.",
    shots: [["margins-mid.webp", 960, 600, "Envoy Ensemble: a round board around a still water, its provinces in four colours, each with its strength."], ["margins-reveal.webp", 960, 600, "Envoy Ensemble at a reveal: everyone's orders are shown at once as arrows on the round board."]] },
  { key: "stacking", name: "Arpeggio Ascent", says: "Stack stones. Only the top stone acts.",
    shots: [["stacking-mid.webp", 960, 600, "Arpeggio Ascent mid-game: blue and gold stones on a hex board, some stacked two high."], ["stacking-topple.webp", 960, 600, "Arpeggio Ascent: a stone moves, and the panel reads the tower it stands on from the top."]] },
  { key: "tile", name: "Masonry Melody", says: "Lay tiles to grow roads, towns and fields.",
    shots: [["tile-mid.webp", 960, 600, "Masonry Melody: square tiles laid edge to edge make roads, towns and fields, with outlines where the next can go."], ["tile-score.webp", 960, 600, "Masonry Melody: Azure lays a tile and its road grows to four tiles. The score shows at the top."]] },
  { key: "garden", name: "Floral Harmony", says: "Set blooms in harmony around a pond. Close a ring to win.",
    shots: [["garden-mid.webp", 960, 600, "Floral Harmony: blooms on a hex bed around a pond, with long harmonies between the blooms of each gardener."], ["garden-link.webp", 960, 600, "Floral Harmony: Saffron shifts a clover and makes a new harmony. The panel shows harmonies and pond cells."]] },
];

export const pageOf = (key) => `${PLAY}${key}.html`;
/** The save kinds Home lists under Continue: every kind the app keeps (desktop/saves.js KINDS) but themes, which are a
 *  launcher look exported from Settings (site/settings.js), and reports, the files a tester hands over (site/kit.js). */
export const KINDS = ["table", "story", "campaign", "ledger", "scenario"];
export const NEWEST = 6;
/** Where the story game keeps its game in progress (site/game.js KEEP), and where a table game keeps its own (site/table.js KEY). */
export const STORY_KEY = "capo-game-1";
export const tableKey = (key) => `capo-${key}-2`;
const TABLE_GAMES = [...GAMES, ...EARLY].filter((g) => g.key !== "game");

/** A small element tree: [tag, attributes, ...children], children being trees or text. */
const h = (tag, attrs, ...kids) => [tag, attrs || {}, ...kids.filter((k) => k !== null && k !== undefined && k !== false)];

// data-cell and data-wrap: the parts a row is made of when the launcher's ledger shows a list as a table (site/launcher.js).

/** A game's page in the launcher (site/gamepage.js), by its key: the card's way in. */
export const gameLink = (key) => `#game=${key}`;
/** A tree of a game's icon (site/gameicons.js): a span of its layers, each painted in a theme colour by site/gameicons.css.
 *  Read as one picture with alt; hidden from reading without. Null when it has none. */
const iconImg = (key, px, icons = GAME_ICONS, alt = "") => { const i = iconOf(key, px, icons); return i ? iconTree(i, alt) : null; };
/** One listed game's card: its picture (its icon once imported, ruling 187), name, kind, a line, where a game in progress
 *  stands, and Open, to its page. */
export function card(g, now = null, icons = GAME_ICONS) {
  const [file, w, hh] = g.shot, icon = iconImg(g.key, 128, icons, g.alt);
  return h("li", { class: `h-card g-${g.key}`, "data-key": g.key, "data-play": now?.page || pageOf(g.key), "data-verb": now ? "Continue" : "Play" }, h("article", { class: "h-game", "data-wrap": "" },
    icon ? h("div", { class: "h-pic h-icon" }, icon) : h("div", { class: "h-pic" }, h("img", { src: `shots/${file}`, width: String(w), height: String(hh), alt: g.alt, decoding: "async" })), // not lazy: five pictures, drawn with the card (P2)
    h("div", { class: "h-body", "data-wrap": "" },
      h("h3", { "data-cell": "name" }, g.name),
      // marked early (the slip rule, site/earlymark.js): a game under its bar in the app says so on its card; off until release
      isEarly("desktop", g.key) ? h("p", { class: "early-mark" }, h("span", { class: "early-badge" }, "Early", h("span", { class: "vh" }, ":")), ` ${EARLY_LINE.slice("Early: ".length)}`) : null,
      h("p", { class: "kind", "data-cell": "kind" }, g.kind),
      h("p", { "data-cell": "about" }, g.says),
      h("p", { class: "h-state", "data-cell": "state" }, now?.line ? `In progress: ${now.line}` : ""),
      h("div", { class: "h-go", "data-cell": "open" }, h("a", { class: "btn", href: gameLink(g.key) }, "Open", h("span", { class: "vh" }, ` ${g.name}`))))));
}

/** A game's picture by its page key: the library's for a listed game, the first of its shots for an early one, or null. */
export function shotOf(key) {
  const g = GAMES.find((x) => x.key === key);
  if (g) return { src: `shots/${g.shot[0]}`, width: String(g.shot[1]), height: String(g.shot[2]), alt: g.alt };
  const e = EARLY.find((x) => x.key === key)?.shots?.[0];
  return e ? { src: `shots/${e[0]}`, width: String(e[1]), height: String(e[2]), alt: e[3] } : null;
}
/** A game's cover by its page key: its icon once imported (ruling 187), else its picture (shotOf), or null. An icon has
 *  no src: icon holds iconOf's answer, drawn with coverTree. */
export function coverOf(key, icons = GAME_ICONS) {
  const i = iconOf(key, 256, icons);
  return i ? { icon: i, width: "256", height: "256", alt: `${gameName(key) || "The game"}'s icon.` } : shotOf(key);
}
/** A cover's tree inside its box: the icon's layers, or the picture (extra: more of the img's attributes). Never read. */
const coverTree = (p, extra = {}) => (p.icon ? iconTree(p.icon) : h("img", { src: p.src, width: p.width, height: p.height, alt: "", decoding: "async", ...extra }));
/** A row's picture under Continue: the save's own map when one was drawn (site/mapthumb.js), else its game's cover. Its
 *  words are the row's, so it is not read. */
const thumb = (key, own = null) => { const p = own || coverOf(key); return p ? h("div", { class: p.icon ? "h-pic h-thumb h-icon" : "h-pic h-thumb" }, coverTree(p)) : null; };

/** One early game: a smaller row, marked early, that opens its page; its icon beside its name once imported. */
export function early(g, now = null, icons = GAME_ICONS) {
  return h("li", { class: "h-early", "data-key": g.key, "data-play": now?.page || pageOf(g.key), "data-verb": now ? "Continue" : "Play" },
    h("div", { "data-cell": "name" }, h("a", { href: gameLink(g.key) }, iconImg(g.key, 32, icons), g.name, h("span", { class: "h-tag" }, " (early)"))),
    h("p", { "data-cell": "about" }, g.says));
}

// What each save is and where it opens.
const TABLE = Object.fromEntries([...GAMES, ...EARLY].filter((g) => g.key !== "game").map((g) => [g.key, g.name]));

/** Where one save of the app's list opens: { kind, id, name, when, game, page }, or null for one no page takes.
 *  page holds the hash that hands the save to that page. */
export function where(e) {
  const kind = typeof e?.id === "string" ? e.id.split("/")[0] : "", name = typeof e?.name === "string" ? e.name : "";
  const at = (game, key) => (SAVE_ID.test(e.id) ? { kind, id: e.id, name, when: Number(e.when) || 0, game, key, page: `${pageOf(key)}#open=${e.id}` } : null);
  if (kind === "table") {
    const m = /^([a-z]+)-\d+$/.exec(name);
    return m && TABLE[m[1]] ? at(TABLE[m[1]], m[1]) : null;
  }
  if (kind === "story") return at("Capo, the story game", "game");
  if (kind === "scenario") return at("Capo, a scenario", "game");
  if (kind === "campaign") return at("Concerto of Conquest, a campaign", "banners");
  if (kind === "ledger") return at("Rhapsody of Realms, your record", "inch");
  return null;
}

/** The newest saves over all kinds, newest first, at most n; saves no page takes are left out. */
export function newest(lists, n = NEWEST) {
  return lists.flat().map(where).filter(Boolean).sort((a, b) => b.when - a.when || a.name.localeCompare(b.name)).slice(0, n);
}

const reading = (store, k) => { try { return JSON.parse(store?.getItem(k) || "null"); } catch { return null; } };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** The date as the story game writes it: 4 March 1937. */
export const dateWords = (iso) => { const d = new Date(`${iso}T00:00:00Z`); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); };

/**
 * The games in progress kept in this browser, the story game first, then the table games in Home's order.
 * Each is { key, game, line, page, who }: who is the story game's country code, for its name (see storyLine()), else null.
 * The story game's also carries world (the made world it is played on, or null) and map ({ player, owners }, for its picture).
 * Only what reads as a game is listed; a kept game a page would not offer is left out.
 */
export function going(store) {
  const out = [], story = reading(store, STORY_KEY)?.state;
  const facts = storyFacts(story);
  if (facts) out.push({ key: "game", game: "Capo, the story game", mark: "turn", ...facts, page: pageOf("game") });
  for (const g of TABLE_GAMES) {
    const k = reading(store, tableKey(g.key));
    if (!k || typeof k.save !== "string" || !Array.isArray(k.kinds) || !k.kinds.length || k.kinds.includes("away")) continue;
    let f;
    try { f = JSON.parse(k.save); } catch { continue; }
    if (!f || f.game === undefined || !Array.isArray(f.moves)) continue;
    const n = f.moves.length, against = seatWords(k.kinds);
    // the mark this computer can know: alone against bots, the next move is yours; several people at this screen, it waits for them
    const people = k.kinds.filter((x) => x === "you").length;
    out.push({ key: g.key, game: g.name, mark: people > 1 ? "wait" : "turn", who: null, line: `${against}${n ? `${against ? ", " : ""}${plural(n, "move")} in.` : `${against ? ", just" : "Just"} begun.`}`, page: `${pageOf(g.key)}${CONTINUE}` });
  }
  return out;
}

/** What Continue tells of a story game's state: { who, name, turn, date, made, world, map }, or null when it is not one. */
export function storyFacts(story) {
  if (!story || typeof story !== "object" || !Number.isInteger(story.turn) || typeof story.player !== "string" || !story.player) return null;
  // the country's own name: a custom country's, then one an alternate history or a scenario renamed, then the save's own
  const own = story.custom?.code === story.player ? story.custom.name : story.alt?.lands?.[story.player]?.name || story.lands?.[story.player]?.name || story.playerName; // p117: the save keeps its country's name
  const owners = story.owners && typeof story.owners === "object" ? story.owners : {};
  return { who: story.player, name: typeof own === "string" && own ? own : "", turn: story.turn, date: typeof story.date === "string" ? story.date : "", made: !!story.world, world: story.world || null, map: { player: story.player, owners } };
}

/** Who is at a kept table, in words: "Against 3 bots", "2 players at this screen", "2 players and a bot", or "". */
export function seatWords(kinds) {
  const k = Array.isArray(kinds) ? kinds : [], people = k.filter((x) => x === "you").length, bots = k.length - people;
  const bot = (n) => (n === 1 ? "a bot" : `${n} bots`);
  if (people === 1 && bots) return `Against ${bot(bots)}`;
  if (people > 1 && !bots) return `${people} players at this screen`;
  if (people > 1) return `${people} players and ${bot(bots)}`;
  return "";
}

/** Where a saved game stands, from its file name: "14 moves in", "Turn 12", or its name in words. */
export function saveWords(s) {
  if (typeof s?.say === "string" && s.say) return s.say; // a story save read for its country (gather)
  const n = String(s?.name || "");
  if (s?.kind === "scenario") return scenarioName(n);
  const t = /^[a-z]+-(\d+)$/.exec(n);
  if (s?.kind === "table" && t) return Number(t[1]) ? `${plural(Number(t[1]), "move")} in` : "Just begun";
  const turn = /-turn-(\d+)$/.exec(n);
  if (turn && /^capo-/.test(n)) return storySaveWords(n); // p117: "Poland, turn 17", never "Turn 17" alone
  if (turn) return `Turn ${Number(turn[1])}`;
  if (s?.kind === "ledger") return "Your record of games";
  const c = /-(\d+)-of-(\d+)$/.exec(n);
  if (s?.kind === "campaign" && c) return `${c[1]} of ${c[2]} games played`;
  return n;
}

/** The story game's line, once its country has a name: "Poland, turn 12, 4 March 1937." A code is never shown when the
 *  country has no name to hand: the line says "Your country" instead (beta-2 cold review, launcher 5). */
export function storyLine(s, countries = {}) {
  const named = countries && Object.hasOwn(countries, s.who) && typeof countries[s.who] === "string" ? countries[s.who] : "";
  const who = s.name || named || "Your country";
  return `${who}, turn ${s.turn}${s.date && dateWords(s.date) ? `, ${dateWords(s.date)}` : ""}.`;
}

/** One game in progress under Continue. The story game opens it on its own; a table game's link (#continue) resumes it. */
export function goingRow(g) {
  return h("li", { class: "h-save h-going" }, thumb(g.key, g.pic),
    h("h3", { "data-cell": "name" }, g.game),
    h("p", { "data-cell": "state" }, g.line),
    h("div", { class: "l-acts", "data-cell": "open" }, h("a", { class: "btn small", href: g.page }, "Continue", h("span", { class: "vh" }, `: ${g.game}`)),
      pageLink(g.key, g.game)));
}
/** A row's second action: the game's own page in the launcher, for a game that has one. */
const pageLink = (key, game) => (gameName(key) ? h("a", { class: "btn ghost small", href: gameLink(key) }, "Game page", h("span", { class: "vh" }, `: ${game}`)) : null);

/** A saved scenario's name in words: "capo-scenario-the-amber-coast" is "The amber coast". */
export const scenarioName = (name) => { const w = String(name).replace(/^capo-scenario-/, "").replace(/-+/g, " ").trim(); return w ? w[0].toUpperCase() + w.slice(1) : String(name); };

/** One row under Continue. A saved scenario is a start, not a game in progress: it says Start (cold review M4). */
export function saveRow(s, when = whenWords) {
  const start = s.kind === "scenario", name = saveWords(s), verb = start ? "Start" : "Continue";
  return h("li", { class: "h-save" }, thumb(s.key, s.pic),
    h("h3", { "data-cell": "name" }, s.game),
    h("p", { "data-cell": "state" }, `${name}. Saved ${when(s.when)}.`),
    h("div", { class: "l-acts", "data-cell": "open" }, h("a", { class: "btn ghost small", href: s.page }, verb, h("span", { class: "vh" }, `: ${s.game}, ${name}`)),
      pageLink(s.key, s.game)));
}

/**
 * Home's hero: the game to go back to, or a featured one. The game in progress first, then the newest save, else Capo.
 * Answers { head, tree }: head is the words over it (Last played, Last saved, Featured), tree its card.
 */
export function hero(now = [], saves = [], when = whenWords) {
  const g = now[0], s = !g && saves[0], key = g ? g.key : s ? s.key : "game", pic = (g || s)?.pic || coverOf(key), listed = GAMES.find((x) => x.key === key);
  const start = s && s.kind === "scenario";
  const name = g ? g.game : s ? s.game : listed.name;
  const line = g ? g.line : s ? `${saveWords(s)}. Saved ${when(s.when)}.` : listed.says;
  const verb = g || (s && !start) ? "Continue" : start ? "Start" : "Play", href = g ? g.page : s ? s.page : pageOf("game");
  const head = g ? "Last played" : s ? "Last saved" : "Featured";
  return { head, tree: h("article", { class: `l-hero-card g-${key}` },
    pic ? h("div", { class: pic.icon ? "h-pic l-hero-pic h-icon" : "h-pic l-hero-pic" }, coverTree(pic, { fetchpriority: "high" })) : null,
    h("div", { class: "l-hero-body" },
      h("h3", {}, name),
      listed ? h("p", { class: "kind" }, listed.kind) : null,
      h("p", { class: "l-hero-line" }, line),
      h("a", { class: "btn l-hero-go", href }, verb, h("span", { class: "vh" }, `: ${name}`)))) };
}

/**
 * What the page shows, from the bridge. Each call is made only when can names it.
 * Answers { app: false } on the website, or { app: true, version, can, saves (null when not listable or it failed), update }.
 * countries() answers the real map's names by code. maps, in the app: made(world) answers a made world's names by code,
 * read(b, save) a story save's state (it may keep what it read), and thumb(map, world) its map's picture, or null.
 */
export async function gather(b, store = null, countries = null, maps = null) {
  let info;
  try { info = await b.info(); } catch { info = null; }
  if (!info || info.kind !== "desktop") return { app: false };
  const can = Array.isArray(info.can) ? info.can : [], has = (c) => can.includes(c);
  let saves = null, update = null;
  if (has("saves.list") && b.saves?.list) {
    try { saves = newest(await Promise.all(KINDS.map((k) => b.saves.list(k).catch(() => [])))); } catch { saves = null; }
  }
  if (has("update.status") && b.update?.status) {
    try { update = updateWords(await b.update.status()); } catch { update = null; }
  }
  const now = going(store);
  // the story games, by their country's name and with their own map: the one in progress, and story saves the app can read
  const named = async (x) => {
    if (x.name) return {};
    try { return (x.made ? await maps?.made?.(x.world) : await countries?.()) || {}; } catch { return {}; }
  };
  const pic = async (x) => { try { return (await maps?.thumb?.(x.map, x.world)) || null; } catch { return null; } };
  const story = now.find((g) => g.key === "game");
  if (story) {
    story.line = storyLine(story, await named(story));
    story.pic = await pic(story);
  }
  if (saves && has("saves.read") && b.saves?.read && maps?.read) {
    for (const s of saves.filter((x) => x.kind === "story")) {
      let st = null;
      try { st = await maps.read(b, s); } catch { st = null; }
      const f = storyFacts(st && typeof st === "object" && st.state && typeof st.state === "object" ? st.state : st);
      if (!f) continue;
      s.say = storyLine(f, await named(f)).slice(0, -1);
      s.pic = await pic(f);
    }
  }
  let plays = [];
  try { plays = await readPlays({ b, store }); } catch { plays = []; }
  return { app: true, version: String(info.version || ""), can, saves, update, going: now, plays };
}

/** The update check's words for Home: only news a player can act on. "Off", "not checked yet" and failures stay in About. */
export function updateWords(st) {
  if (!st || typeof st !== "object") return null;
  if (st.available && typeof st.version === "string") return `Version ${st.version} is ready. Install it from Help, About.`;
  return typeof st.why === "string" && /^Version \S+ is installed\./.test(st.why) ? st.why : null;
}

/** What is new, on Home: a short note for players, this version's summary from the changelog (site/news.js), and the
 *  full changelog behind a link. */
export function whatsNew(doc, n, shown = VERSION) {
  const $ = (id) => doc.getElementById(id);
  if (!$("whatsnew") || !n?.lines?.length) return;
  $("new-when").textContent = newsWhen(n, shown);
  $("new-more")?.setAttribute("href", CHANGELOG_URL);
  $("new-lines").replaceChildren(...n.lines.map((t) => build(doc, h("li", {}, t))));
  $("whatsnew").hidden = false;
}

/**
 * The line over What is new. In a release it is the note's own version and day. In a frozen beta the shown version is
 * the beta's (tools/freeze.mjs sets VERSION and stamps each "Version ${VERSION}" with the beta's name and day), and the
 * note is still the last release's, so the line says both (beta-3 cold review, launcher 2: Home said 0.14.0 in 0.15.0-beta.3).
 */
export function newsWhen(n, shown = VERSION) {
  if (shown === n.version) return `Version ${n.version}, ${n.date}.`;
  return `${shown === VERSION ? `Version ${VERSION}` : `Version ${shown}`}. The last release, ${n.version} of ${n.date}, brought:`;
}

/** A game's page, built into the room (site/gamepage.js). d is gather()'s answer. Answers the game's name, or null. */
export function showGame(doc, d, key) {
  const g = [...GAMES, ...EARLY.map((x) => ({ ...x, early: true }))].find((x) => x.key === key);
  if (!g) return null;
  const now = (d.going || []).find((x) => x.key === key), save = (d.saves || []).find((x) => x.key === key);
  const s = save && { ...save, words: `${saveWords(save)}. Saved ${whenWords(save.when)}.` };
  doc.getElementById("game-page").replaceChildren(build(doc, gamePage(g, { now, save: s, plays: d.plays, pageOf, icon: iconOf(g.key, 64) })));
  doc.getElementById("game-h").textContent = g.name;
  return g.name;
}
export const gameName = (key) => [...GAMES, ...EARLY].find((x) => x.key === key)?.name || null;

/** The marks' words (site/derived.js MARKS has their colours and shapes; launcher.css draws them). */
export const MARK_WORDS = Object.freeze({ turn: "Your turn", live: "Live now", wait: "Waiting", need: "Needs you" });
/** A status mark: a shape and a colour, with its words beside it (shown, or read only where the layout has no room). */
export const mark = (m, shown = true) => h("span", { class: "l-mark-at" }, h("span", { class: "l-mark", "data-mark": m }), h("span", { class: shown ? "l-mark-words" : "vh" }, shown ? MARK_WORDS[m] : `: ${MARK_WORDS[m].toLowerCase()}`));
/** A game's monogram for the rail: the first letters of its first two words that count ("Concerto of Conquest" is BB). */
export function monogram(name) {
  const w = String(name).split(",")[0].split(/\s+/).filter((x) => x && !/^(the|of|and|an|a)$/i.test(x));
  return w.length > 1 ? (w[0][0] + w[1][0]).toUpperCase() : (w[0] || "?").slice(0, 2).replace(/^./, (c) => c.toUpperCase());
}
/** One game on the rail: its icon (ruling 187) or, until one is imported, its monogram; its name in full, and its mark when
 *  a game of it is kept. */
export function railItem(g, now = null, icons = GAME_ICONS) {
  const icon = iconImg(g.key, 64, icons);
  return h("li", {}, h("a", { href: gameLink(g.key), "data-game": g.key, title: now?.mark ? `${g.name}: ${MARK_WORDS[now.mark]}` : g.name },
    icon ? h("span", { class: `l-mono l-icon g-${g.key}`, "aria-hidden": "true" }, icon) : h("span", { class: `l-mono g-${g.key}`, "aria-hidden": "true" }, monogram(g.name)),
    h("span", { class: "l-rail-name" }, g.name),
    now?.mark ? mark(now.mark, false) : null));
}
/**
 * At the table (ruling 167.9): what this computer knows of the player's own games, as [{ mark, head, line, href }]. Kept games
 * (your turn, or waiting for the players at this screen), an update ready (needs you), and the newest game finished (no mark).
 * Live now waits for the unified UI's stage, which tells a live table; nothing here is fetched.
 */
export function atTable(d) {
  const out = [];
  for (const g of d.going || []) out.push({ mark: g.mark || "wait", head: g.mark === "turn" ? "Your turn" : "Waiting", line: `${g.game}. ${g.line || ""}`.trim(), href: g.page });
  if (d.update && /is ready/.test(d.update)) out.push({ mark: "need", head: "Update ready", line: d.update, href: "#packs", go: "packs" });
  const done = (d.plays || []).filter((p) => p && !p.lesson && typeof p.game === "string" && gameName(p.game)).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
  if (done) out.push({ mark: null, head: `Finished${dateWords(done.date) ? ` ${dateWords(done.date)}` : ""}`, line: `${gameName(done.game)}${done.result === "won" ? ", you won" : done.result === "lost" ? ", you lost" : ""}.`, href: gameLink(done.game) });
  return out;
}
/** One line of At the table: its mark and words, and a link to where it is. */
export const tableRow = (x) => h("li", { class: "l-mark-row" }, x.mark ? h("span", { class: "l-mark", "data-mark": x.mark }) : h("span", { class: "l-mark l-mark-none" }),
  h("a", x.go ? { href: x.href, "data-go": x.go } : { href: x.href }, h("b", {}, x.head), h("span", { class: "l-mark-line" }, x.line)));

/** Builds a tree into real elements. Text is always text: nothing is read as markup. */
export function build(doc, t) {
  if (typeof t === "string") return doc.createTextNode(t);
  const [tag, attrs, ...kids] = t, e = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  for (const k of kids) e.append(build(doc, k));
  return e;
}

/** Fills the page. d is gather()'s answer. Continue always leads (the launcher's order is fixed, ruling 164); when there is
 *  nothing to go back to, it says so in one line. */
export function show(doc, d) {
  const $ = (id) => doc.getElementById(id), fill = (id, trees) => $(id).replaceChildren(...trees.map((t) => build(doc, t)));
  if (!d.app) return; // the website: the note in the page stays, and nothing else shows
  $("web").hidden = true;
  $("app").hidden = false;
  const now = d.going || [], saves = d.saves || [];
  fill("games", GAMES.map((g) => card(g, now.find((x) => x.key === g.key))));
  fill("early", EARLY.map((g) => early(g, now.find((x) => x.key === g.key))));
  // the rail of games and At the table (Hall and Rooms, Gallery Wall; hidden by the shell elsewhere)
  if ($("rail-list")) fill("rail-list", [...GAMES, ...EARLY].map((g) => railItem(g, now.find((x) => x.key === g.key))));
  if ($("table-list")) {
    const rows = atTable(d);
    fill("table-list", rows.length ? rows.map(tableRow) : [h("li", { class: "l-mark-row" }, h("span", { class: "l-mark l-mark-none" }), h("span", {}, "Nothing at the table yet. A game you start waits here."))]);
  }
  if ($("packs-mark")) $("packs-mark").hidden = !(d.update && /is ready/.test(d.update));
  // the shelf opens inside each game: a table game's page opens it at #shelf, and Capo shows it on its first screen
  fill("shelf-games", [...GAMES, ...EARLY].map((g) => h("li", { class: "l-shelf-game" }, h("a", { href: g.key === "game" ? pageOf(g.key) : `${pageOf(g.key)}#shelf` }, iconImg(g.key, 32), h("span", { class: "l-q-name" }, g.name), h("span", { class: "l-q-sub" }, g.key === "game" ? "On Capo's first screen" : "Open its shelf")))));
  fill("going", now.map(goingRow));
  fill("saves", saves.map((s) => saveRow(s)));
  if ($("hero")) { // Home's hero: what to go back to, or a featured game (cold review P1)
    const x = hero(now, saves);
    $("home-h").textContent = x.head;
    fill("hero", [x.tree]);
    $("hero").hidden = false;
    $("news").hidden = true;
    whatsNew(doc, NEWS);
    const lesson = [...GAMES, ...EARLY].find((x) => x.key === (now[0]?.key || saves[0]?.key)) || GAMES[0], q = lesson.key === "game" ? GAMES[0] : lesson;
    if ($("q-lesson")) { $("q-lesson").setAttribute("href", `${pageOf(q.key)}#lesson`); $("q-lesson-sub").textContent = `Learn ${q.name} by playing`; $("quick").hidden = false; }
  }
  $("to-continue")?.toggleAttribute?.("data-none", !now.length && !saves.length); // Trunk of Tiles: a quiet tile when there is nothing to go back to
  $("going").hidden = !now.length;
  $("saves").hidden = !saves.length;
  $("saves-h").hidden = !saves.length || !now.length; // a heading only to tell the two lists apart
  const none = !now.length && !saves.length;
  $("saves-say").textContent = none
    ? (d.saves === null && d.can.includes("saves.list") ? "No game in progress. The app's saves could not be listed." : "No game in progress or saved yet. Start one from the library and it waits here.")
    : d.saves === null && d.can.includes("saves.list") ? "The app's saves could not be listed." : "";
  $("saves-say").hidden = !$("saves-say").textContent;
  if ($("saves-none")) $("saves-none").hidden = !none; // an empty Continue says what to do, and has the way to do it
  $("version").textContent = `This is version ${VERSION} of Overture of Empires.`;
  $("update").textContent = d.update || "";
  $("update").hidden = !d.update;
  const sub = $("to-continue-sub"); // the Continue tile's second line, in Trunk of Tiles
  if (sub) sub.textContent = now[0]?.game || saves[0]?.game || "Nothing in progress";
}

/**
 * gather()'s maps in the app: a made world's names (src/story/settings.js, made from its seed, only when a game is set on
 * one), a story save read once for each time it was written, and each story game's own map (site/mapthumb.js), drawn once
 * for each state. earthMap() answers the real map's data.
 */
export function storyMaps(doc, earthMap) {
  const reads = new Map(), pics = new Map();
  const made = async (ref) => (await import("../src/story/settings.js")).madeWorld(ref)?.data || null;
  const keep = (m, k, v) => { m.set(k, v); if (m.size > 12) m.delete(m.keys().next().value); return v; };
  return {
    made: async (ref) => (await made(ref))?.countries || {},
    read: async (b, s) => { const k = `${s.id}@${s.when}`; return reads.has(k) ? reads.get(k) : keep(reads, k, await b.saves.read(s.id)); },
    thumb: async (map, ref) => {
      const [mt, dv] = await Promise.all([import("./mapthumb.js"), import("./derived.js")]);
      const colours = mt.thumbColours(dv.paintedOn(doc.documentElement) || {}), k = JSON.stringify([ref, map, colours]); // a new look draws it again
      if (pics.has(k)) return pics.get(k);
      const world = await (ref ? made(ref) : earthMap());
      return keep(pics, k, world ? mt.drawThumb(doc, world, map, { whole: !!ref, colours }) : null);
    },
  };
}

if (globalThis.document?.getElementById("app")) {
  startLook(); // looks hook: the kept look, painted first; nothing on the website (site/looks.js)
  guard();
  let store = null;
  try { store = globalThis.localStorage; } catch { /* storage is off: nothing in progress can be read */ }
  // the story game's country by name, from the map it is played on; only fetched when a story game is in progress or saved
  let earth = null;
  const earthMap = () => (earth ||= fetch("../maps/world.json").then((r) => (r.ok ? r.json() : null)).catch(() => null));
  const countries = () => earthMap().then((w) => w?.countries || {});
  const maps = storyMaps(document, earthMap);
  const b = makeBridge(), $ = (id) => document.getElementById(id);
  let shell = null;
  let last = null; // the newest fill, for a game's page
  let stage = null; // Now playing (site/stage.js), in the app only
  const fill = () => gather(b, store, countries, maps).then((d) => { last = d; show(document, d); if (shell) shell.dress(); stage?.redraw(); return d; });
  // carry hook: Bring in games from the website, under Continue (site/carryin.js); Help, About links here with #bring
  const part = bringPart($("bring"), { store, b, names: countries, done: fill });
  fill().then(async (d) => {
    if (d.app) shell = await launch(d);
    else import("./kit.js").then((k) => k.mountKit(document, $("web-kit"), { b, can: [], store })).catch(() => {}); // tester's kit hook: the website's copy
    if (location.hash === "#bring") { $("bring").scrollIntoView(); part.start.focus(); }
  });
  /** The app: the launcher's places and layout (site/launcher.js). The look comes first, so the page is drawn once in it. */
  async function launch(d) {
    const loaded = location.hash; // the address the launcher loaded at ("#play=<key>" after a reload on the stage), before a place rewrites it
    launcherMark(document, document.querySelector(".top .brand .mk"), "brand-icon"); // the launcher's own icon, once imported (site/gameicons.js)
    const [{ createShell, placeOf, gameOf, say }, places, { createStage }] = await Promise.all([import("./launcher.js"), import("./places.js"), import("./stage.js")]);
    // looks hook: site/looks.js keeps the look and the layout through the bridge (ruling 164.5); without it, this app's storage
    const looks = await import("./looks.js").catch(() => null);
    let look = null;
    try { look = looks?.loadLook ? await looks.loadLook() : null; if (look) looks.applyLook?.(look); } catch { look = null; }
    import("./derived.js").then((x) => x.watchDerived(document)).catch(() => {}); // the wash and the marks' rings (site/derived.js)
    let kept = null;
    try { kept = store?.getItem("capo-launcher-layout"); } catch { kept = null; }
    let desk = false;
    const s = createShell(document, { store, hist: history, gameName, onPlace: (p, g) => {
      if (p === "ai" && !desk) { desk = true; places.mountDesk(document, $("desk")); }
      if (p === "game") showGame(document, last || d, g);
    } });
    // Now playing (ruling 166.5; site/stage.js): a game's page opens in the launcher's stage, and the places stay a press away.
    // Every link to a game's page is the stage's; Alt+Home (Game, Home) switches between the game and the menus.
    let session = null;
    try { session = globalThis.sessionStorage; } catch { /* a reload starts at the launcher */ }
    // the card's picture: the game's own map when it has one (site/mapthumb.js), else its cover (its icon, or its picture)
    const picOf = (k) => (last?.going || []).find((x) => x.key === k)?.pic || coverOf(k);
    stage = createStage(document, { gameName, shotOf: picOf, look, store: session, hist: history, room: () => $("room-h"), say: (w) => say(document, w), onMenus: fill, onClose: fill });
    document.addEventListener("click", (e) => {
      const a = e.target.closest?.("a[href]");
      if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || a.hasAttribute("download")) return;
      if (stage.open(a.href)) e.preventDefault();
    });
    addEventListener("overture-menus", () => { if (!stage.game) s.go("home"); }); // with no game on, Game, Home is Home, as before
    // sounds hook: the launcher's own click and hover sounds, off unless turned on in Settings (site/launchsound.js)
    const snd = await import("./launchsound.js").catch(() => null);
    if (snd) {
      const ui = snd.hookSounds(document, () => snd.soundOn(store));
      const { settings: games } = await import("./shell.js");
      places.mountSound(document, $("sound"), { on: snd.soundOn(store), set: (on) => { snd.keepSound(store, on); ui.wake(); }, volume: games.volume, play: () => setTimeout(() => ui.play("press"), 30) });
    }
    s.setLayout((looks?.canKeep?.() && look?.layout) || kept || "split"); // a look kept through the bridge wins; else this app's storage
    // a look changed from outside Settings (the "Go back to War Tent" toast, site/looks.js welcome) brings its layout
    addEventListener("overture-look", (e) => { const l = e.detail?.layout; if (typeof l === "string" && l !== s.layout) s.setLayout(l); });
    places.mountPacks(document, b, d.can, VERSION);
    places.mountSettings(document, $("look"), { layout: () => s.layout, setLayout: s.setLayout });
    // tester's kit hook: the play record, Tell us what happened and the guide, in For testers (site/kit.js); Help opens #feedback or #testers
    const kit = await import("./kit.js").catch(() => null), part = () => kit?.kitTarget(location.hash);
    try { await kit?.mountKit(document, $("kit"), { b, can: d.can, store }); } catch { /* the place keeps its words */ }
    const at = location.hash === "#bring" ? "continue" : part() ? "testers" : gameOf(location.hash) ? "game" : placeOf(location.hash) || "home", to = part();
    // the window's own bar and the title screen (site/titlescreen.js): the app only, the title once per launch
    const ts = await import("./titlescreen.js").catch(() => null);
    ts?.mountBar(document);
    s.go(at, { focus: null, game: gameOf(location.hash) });
    if (ts?.wantsTitle(session, loaded)) ts.showTitle(document, { store: session, play: () => s.arrive() });
    if (to && $(to)) $(to).focus(); else s.arrive();
    stage.resume(loaded); // after a reload, the game that was on opens again at its Continue
    addEventListener("hashchange", () => { const t = part(), g = gameOf(location.hash); if (t && $(t)) { s.go("testers", { focus: null }); $(t).focus(); } else if (g && g !== s.game) s.go("game", { game: g }); });
    return s;
  }
}
