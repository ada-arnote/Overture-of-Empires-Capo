// SPDX-License-Identifier: AGPL-3.0-or-later
// Game skins: the words a table game shows and the look it wears, never its rules. A skin changes no rule, rule key, save,
// link, replay, match record or hash: it only renames what is shown, and may name a style pack (src/map/style.js) to wear.
// "Our own" is the game as written. "Traditional (for testing)" says each game in its inspiration's own words for pieces, cards,
// phases and scores (ruling 175), so a player who knows the original can test ours and spot every difference. Words only: no
// other game's title, logo, art or rulebook text, and the "inspired by" and not-affiliated lines stay as written (ruling 81). The
// stacking game and Floral Harmony keep their family's plain words (ruling 91). It is a test skin: shown only when a test flag is on.
// A player may make a skin of their own: a skin file (format overture-skin, version 1), data only, read by readSkin below. Custom
// skins are test skins too, and are kept in localStorage capo-skins-custom (the app also keeps each as a save of kind "skin").
// Nothing here touches the page except those kept choices, so it is tested in Node.
import { STYLES, STYLE_KEY } from "../map/style.js";

/** Each game's words, ours (lower case) to the inspiration's (the family's, for the stacking game and Floral Harmony). A one-word singular also matches its simple plural, and a word given as
 *  itself keeps a phrase as it is (so "as well" is never a feature). Longer phrases are matched first. */
const TRADITIONAL = {
  // world-conquest dice games
  banners: {
    province: "territory", "last province": "last territory",
    lands: "continents", "the lands": "the continents", "whole land": "whole continent", "every land": "every continent", "each land": "each continent", "a land": "a continent", "a land's": "a continent's", "each whole land's": "each whole continent's",
    "new strength": "new armies", "more strength": "more armies", "place strength": "place armies", "place new strength": "place new armies", "what you muster": "your reinforcements",
    "hand in": "trade in", "hands in": "trades in", "handed in": "traded in", "hand them in": "trade them in", crown: "wild card",
    "put a player out": "eliminate a player", "is out": "is eliminated",
    fight: "battle", "struck down": "killed", struck: "killed",
    soldier: "infantry", soldiers: "infantry", horse: "cavalry", horses: "cavalry", gun: "artillery", guns: "artillery",
    // the card suits, said through term() by site/banners.js: as "drum suit" and so on, so a place named Drum or a banner keeps its name
    "drum suit": "infantry", "drum suits": "infantry", "horn suit": "cavalry", "horn suits": "cavalry", "banner suit": "artillery", "banner suits": "artillery",
    "move once": "fortify once", "moves once": "fortifies once", "roll it out": "attack until done",
    "1 strong": "1 army", strong: "armies",
    // ruling 175: the original's own words for strength, cards, phases and the knocked-out
    strength: "armies", "full strength": "full strength", "for land": "for territories", "a neighbour that is not yours": "an adjacent territory that is not yours",
    "three alike": "three of a kind", "secret goal": "secret mission", "secret goals": "secret missions",
    "moving ends your turn": "fortifying ends your turn", "moving once also ends it": "fortifying also ends it",
    knockout: "elimination", "is put out": "is eliminated", "you are out": "you are eliminated",
  },
  // hex island war games
  fable: {
    scout: "peasant", "a guard": "a spearman", "make a guard": "make a spearman", captain: "knight", marshal: "baron",
    "up to captain": "up to knight", "up to marshal": "up to baron", rank: "level",
    village: "capital", hall: "capital", fort: "castle", cairn: "grave",
    // the original's income and wages; a territory that cannot pay them goes bankrupt
    coin: "gold", coins: "gold", purse: "treasury", upkeep: "wages", "cannot pay": "goes bankrupt",
    wood: "tree", woods: "trees", "clears the wood": "chops the tree", "clearing a wood": "chopping down a tree", "clear woods": "chop down trees", raise: "buy", raises: "buys", raised: "bought",
  },
  // settle-and-trade games
  glass: {
    glass: "ore", clay: "brick", salt: "lumber", fleece: "wool", waste: "desert",
    "toll plan": "knight", "works plan": "road building", "harvest plan": "year of plenty", "market plan": "monopoly", // Traditional's development cards (ruling 175)
    depot: "settlement", town: "city", route: "road",
    "toll gate": "robber", gate: "robber", "great road": "longest road", "toll warden": "largest army",
    plan: "development card", toll: "knight", seal: "victory point card",
    "plays works": "plays road building", "plays harvest": "plays year of plenty", "a harvest": "a year of plenty",
    "raid roll": "robber roll", spoilage: "discard",
    // the add-ons by the original's titles, here only (ruling 200)
    seafaring: "Seafarers", "towns and knights": "Cities & Knights", raids: "Barbarian Attack", raiders: "barbarians", exploring: "Explorers & Pirates", harbourmaster: "harbormaster", "friendly bandit": "friendly robber",
  },
  // real-time territory games
  inch: {
    strength: "troops", strengths: "troops",
    "share of your strength": "percentage of your troops", "share of the land": "percentage of the land", "send a share": "attack with a percentage", "send a bigger share": "attack with a bigger percentage",
    pour: "attack", pours: "attacks", poured: "attacked", "empty land": "neutral land", cell: "tile",
    ink: "trait", inks: "traits", truce: "ceasefire", // nation and boat are already the genre's own words
    "call back": "retreat", "called back": "retreated", "attacks under way": "attacks in progress",
    "cut off from home": "cut off from the capital", surrounds: "encircles",
    share: "percentage", tower: "capital", "are out": "are eliminated", "is out": "is eliminated",
  },
  // secret-orders negotiation games
  margins: {
    port: "supply centre", strength: "units", strengths: "units",
    transport: "convoy", carry: "convoy", carries: "convoys", carried: "convoyed",
    "was taken by": "was dislodged by", "came home": "retreated",
    "grew at its ports": "were built at its supply centres", "were lost past its supply of": "were disbanded past its supply of",
    "the talk": "the diplomatic phase", "the reveal": "the order resolution", "and is out": "and is eliminated",
    // ruling 175: the powers, the seasons, support, standoffs and builds (lane p88 adds the new phase and order words)
    seat: "power", seats: "powers", autumn: "fall", "back a move": "support a move", "back the hold": "support the hold", carrier: "convoy",
    bounce: "standoff", bounces: "stands off", bounced: "stood off", "meet head on": "meet head-to-head", "grows 1": "builds 1", "port grows 1": "supply centre builds 1",
    "strength past supply is lost": "units past supply are disbanded", "strength past it is lost": "units past it are disbanded",
  },
  // tile-laying landscape games
  tile: {
    "steward on the lane": "thief on the road", "steward on the town": "knight on the city", "steward on the well": "monk on the monastery",
    "steward on the meadow": "farmer on the field", "steward in a meadow": "farmer in a field", "steward to a meadow": "farmer to a field",
    steward: "follower", lane: "road", town: "city", meadow: "field", well: "monastery", "as well": "as well",
    // ruling 194: our words are now road, field, chapel and banner
    "steward on the road": "thief on the road", "steward on the chapel": "monk on the monastery", "steward on the field": "farmer on the field",
    "steward in a field": "farmer in a field", "steward to a field": "farmer to a field", chapel: "monastery", banner: "pennant",
    "market flag": "pennant", market: "pennant", finished: "completed", unfinished: "incomplete", finish: "complete", finishes: "completes",
    "come home": "return", "comes home": "returns", "at home": "in supply", "the first tile": "the starting tile",
    junction: "crossing", lay: "place", lays: "places", laid: "placed", laying: "placing", "final scores": "final scoring",
    // ruling 200: the original expansions' own titles and pieces, here only
    "forked river": "the River II", "taverns and great halls": "Inns & Cathedrals", "great halls": "cathedrals", "great hall": "cathedral",
    taverns: "inns", tavern: "inn", elders: "large followers", elder: "large follower",
    "traders and masons": "Traders & Builders", masons: "builders", mason: "builder", hogs: "pigs", hog: "pig",
    wheat: "grain", wool: "cloth",
    "the lady and the wyrm": "Princess & Dragon", wyrm: "dragon", sprite: "fairy", lady: "princess",
    "towers and prisoners": "The Tower", footings: "foundations", footing: "foundation",
    "stone rings": "magic portals", "stone ring": "magic portal", "smoking hills": "volcanoes", "smoking hill": "volcano",
    "reeves and carts": "Abbey & Mayor", reeves: "mayors", reeve: "mayor", carts: "wagons", cart: "wagon",
    granaries: "barns", granary: "barn", "fountain squares": "abbeys", "fountain square": "abbey",
    "the crown and the bandit": "Count, King & Robber", crown: "King", bandit: "Robber Baron",
    "the walled city": "the City", provost: "Count", "chapter house": "cathedral", forge: "blacksmith", citadel: "castle",
    "causeways, manors and fairs": "Bridges, Castles & Bazaars", causeways: "bridges", causeway: "bridge", manors: "castles", manor: "castle", fairs: "bazaars", fair: "bazaar", "besieged towns": "The Cathars", "under siege": "besieged by Cathars", hermitages: "Shrines & Heretics", hermitage: "shrine", "a hermitage": "a shrine", shades: "The Phantom", shade: "phantom", "lake boats": "The Ferries", boats: "ferries", boat: "ferry",
      "fairs and tumblers": "Under the Big Top", pavilions: "big tops", pavilion: "big top", tumblers: "acrobats", tumbler: "acrobat", showmen: "ringmasters", showman: "ringmaster", "knolls and flocks": "Hills & Sheep", herders: "shepherds", herder: "shepherd", knolls: "hills", knoll: "hill", vines: "vineyards",
  },
  // abstract stacking-tower games
  stacking: {
    lodestone: "king", pebble: "pawn", courier: "rook", slinger: "archer", warden: "guard",
    stone: "piece", pouch: "reserve", tier: "level",
    commander: "king", hand: "reserve", // ruling 194: our words are now commander and hand
    strike: "capture", struck: "captured", sling: "shoot", topple: "knock down", topples: "knocks down", toppled: "knocked down",
    "climb onto": "stack onto", "climbs onto": "stacks onto", trapped: "checkmated", "trap the": "checkmate the",
    "swap sides": "pie-rule swap", "swaps sides": "makes the pie-rule swap",
  },
  // abstract connection games on a hex board
  garden: {
    "free sow": "bonus placement", sow: "place", sows: "places", sown: "placed", sowing: "placing",
    shift: "slide", plant: "stone", "home bed": "home corner", bed: "board", rim: "edge", pouch: "reserve",
    "link with": "connect with", "links with": "connects with",
    overgrow: "capture", overgrows: "captures", overgrown: "captured", overgrew: "captured", overgrowing: "capturing", overgrowth: "capture",
    bloom: "stone", gate: "home corner", "is in harmony with": "connects with", harmony: "connection", harmonies: "connections", // ruling 194
    gardener: "player", "swap sides": "pie-rule swap", "swaps sides": "makes the pie-rule swap",
  },
};

export const SKINS = {
  ours: { id: "ours", name: "Our own", testOnly: false, style: null, words: {} },
  traditional: { id: "traditional", name: "Traditional (for testing)", testOnly: true, style: "traditional", words: TRADITIONAL },
};
/** The games a skin may name words for, and the terms each one has (our words, as the Traditional table lists them). */
export const GAMES = Object.freeze(Object.keys(TRADITIONAL));
export const gameTerms = (game) => Object.keys(TRADITIONAL[game] || {}).filter((k) => TRADITIONAL[game][k] !== k);
/** Names a skin never changes: the games' own titles and the project's. */
export const TITLES = ["Overture of Empires", "Capo", "Concerto of Conquest", "Shanty of the Shores", "Pastorale of Plenty", "Rhapsody of Realms", "Envoy Ensemble", "Masonry Melody", "Arpeggio Ascent", "Floral Harmony", "Arnote Studios"];
export const SKIN_KEY = "capo-skin";

let tests = false, memo = null;
/** Test skins on or off: the page turns them on for a test build or a test flag (site/words.js). */
export const setTestSkins = (on) => { tests = !!on; };
export const testSkins = () => tests;
const kept = () => { try { return globalThis.localStorage?.getItem(SKIN_KEY) ?? memo; } catch { return memo; } };
/** The skins a player may choose now. */
export const skinsShown = () => Object.values(SKINS).filter((s) => !s.testOnly || tests);
/** The skin in use: the kept choice, if it exists and may be shown, or our own. */
export function currentSkin() { const s = SKINS[kept()]; return s && (!s.testOnly || tests) ? s : SKINS.ours; }
/** Choose a skin, kept for every page (the desktop's pages share it). Answers whether it was a skin. */
export function setSkin(id) {
  if (!Object.hasOwn(SKINS, id)) return false;
  memo = id;
  try { if (id === "ours") globalThis.localStorage?.removeItem(SKIN_KEY); else globalThis.localStorage?.setItem(SKIN_KEY, id); } catch { /* this visit only */ }
  return true;
}
/** The style pack the skin wears (a key of src/map/style.js STYLES), or null to keep the current look. */
export const skinStyle = () => currentSkin().style;

/** Which skin's look was last put on the boards (localStorage capo-skin-worn): a skin chosen anywhere, the launcher too, is worn once. */
export const WORN_KEY = "capo-skin-worn";
let wornMemo = null;
/** The style pack to put on a board now, once after the skin changed, or null. `styles` is the board's [key, name] list. A skin is
 *  marked worn when its style is put on, or when it has none; a board without the style leaves it for one that has it. A skin that
 *  names no style takes off the one the last skin put on: the default style again, unless the player chose another since. */
export function wearSkin(styles = []) {
  const s = currentSkin(), chosen = kept();
  if (chosen && chosen !== s.id) return null; // a test skin kept while test skins are off (or not known yet): wait, mark nothing
  let w; try { w = globalThis.localStorage?.getItem(WORN_KEY) ?? wornMemo; } catch { w = wornMemo; }
  if ((w ?? "ours") === s.id) return null;
  const was = SKINS[w ?? "ours"]?.style || null;
  let now = was; try { if (globalThis.localStorage) now = globalThis.localStorage.getItem(STYLE_KEY); } catch { /* not kept: as the last skin left it */ }
  const want = s.style || (was && now === was ? "war" : null);
  if (want && !(styles || []).some(([k]) => k === want)) return null;
  wornMemo = s.id;
  try { globalThis.localStorage?.setItem(WORN_KEY, s.id); } catch { /* this visit only */ }
  return want;
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The simple plural: -ies after a consonant and y, -es after s, x, ch or sh, else -s. */
export const plural = (w) => (/[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : /(?:s|x|ch|sh)$/.test(w) ? `${w}es` : `${w}s`);
/** "a" or "an" before a word, by how it is said: an ore, a unit, a one-off, an hour. */
export function aOrAn(word) {
  const w = String(word).trim().toLowerCase();
  if (/^(?:hour|honest|honou?r|heir)/.test(w)) return "an";
  if (/^(?:uni|use|usu|uti|ura|eu|ewe|one\b|once)/.test(w)) return "a";
  return /^[aeiou]/.test(w) ? "an" : "a";
}
/** The article for `word`, in the case of the one it replaces (`like`): "An" to "A", "AN" to "A". */
const articled = (like, word) => { const a = aOrAn(word); return like.length > 1 && like === like.toUpperCase() ? a.toUpperCase() : /^[A-Z]/.test(like) ? a[0].toUpperCase() + a.slice(1) : a; };
// verbs that follow a singular word the skin makes plural ("strength grows" to "troops grow"), with their plural form
const VERBS = { is: "are", was: "were", has: "have", does: "do", goes: "go", grows: "grow", comes: "come", refills: "refill", reads: "read", falls: "fall", rises: "rise", stays: "stay", keeps: "keep", returns: "return", drains: "drain", holds: "hold", stands: "stand", runs: "run", drops: "drop", shrinks: "shrink", flows: "flow", counts: "count", builds: "build" };
const VERB_RE = Object.keys(VERBS).join("|");
/** Is `to` a plural shown for one singular word (strength to troops)? */
const madePlural = (from, to) => !/\s/.test(from) && !/s$/i.test(from) && !/\s/.test(to) && /[^s]s$/i.test(to);
const compiled = new Map();
function matcher(skin, game) {
  const id = `${skin.id}/${game}`;
  if (compiled.has(id)) return compiled.get(id);
  const table = skin.words[game], to = new Map();
  if (table) {
    for (const [k, v] of Object.entries(table)) to.set(k, v);
    for (const [k, v] of Object.entries(table)) if (!/\s|s$/.test(k) && !to.has(plural(k))) to.set(plural(k), plural(v));
  }
  const keys = [...to.keys()].sort((a, b) => b.length - a.length);
  // an article just before a swapped word is chosen again by the shown word, and a verb after a word made plural agrees with it
  const m = keys.length ? { re: new RegExp(`\\b(?:(an?)(\\s+))?(${keys.map(esc).join("|")})\\b(?:(\\s+)(${VERB_RE})\\b)?`, "gi"), to } : null;
  compiled.set(id, m);
  return m;
}
const titles = new RegExp(`(${TITLES.map(esc).join("|")})`);
/** The case of `like` put on `word`: all capitals, a first capital, or as written. */
const cased = (like, word) => (like.length > 1 && like === like.toUpperCase() && like !== like.toLowerCase() ? word.toUpperCase() : /^[A-Z]/.test(like) ? word[0].toUpperCase() + word.slice(1) : word);
/** A shown line in the current skin's words for a game: whole words and phrases, case kept, titles never changed. */
export function skinSay(game, text, skin = currentSkin()) {
  if (typeof text !== "string" || !game) return text;
  const m = matcher(skin, game);
  if (!m) return text;
  return text.split(titles).map((part, i) => (i % 2 ? part : part.replace(m.re, (all, art, sp, w, sp2, verb) => {
    const shown = cased(w, m.to.get(w.toLowerCase())), changed = shown.toLowerCase() !== w.toLowerCase();
    const before = art ? `${changed ? articled(art, shown) : art}${sp}` : "";
    const after = verb ? `${sp2}${changed && madePlural(w, shown) ? cased(verb, VERBS[verb.toLowerCase()]) : verb}` : "";
    return `${before}${shown}${after}`;
  }))).join("");
}
/** A key term for the UI (a piece, resource, building, card or phase): the skin's word for it, in the case of the fallback. */
export function term(game, key, fallback = key, skin = currentSkin()) {
  const k = String(key).toLowerCase(), w = skin.words[game]?.[k];
  return w === undefined ? skinSay(game, fallback, skin) : cased(String(fallback), w);
}

/* ---- skin files and custom skins ---- */
// A skin file: { format: "overture-skin", version: 1, name, base: "ours" | "traditional", style: a style pack id (or null for the
// base's), pieces: "style" | "models" | "tokens", words: { <game>: { <our word>: <shown word> } } }. Data only: plain words, no
// markup, no addresses. The words override the base skin's. A custom skin is always a test skin.
export const SKIN_FORMAT = "overture-skin";
export const SKIN_MAX = 32 * 1024;
export const WORD_MAX = 40;
export const WORDS_PER_GAME = 200;
export const CUSTOM_KEY = "capo-skins-custom";
export const CUSTOM_MAX = 24;
/** The piece sets a skin may ask for: the board style's own, the default models, or the Traditional tokens. */
export const PIECES = Object.freeze({ style: "As the board style has them", models: "The default models", tokens: "Simple tokens" });
const BASES = ["ours", "traditional"];
const REFUSED = new Set(["__proto__", "constructor", "prototype"]);
// letters, digits, spaces and simple punctuation; a dot only at the end of a word, so no address
const WORD = /^[\p{L}\p{N} '’,.!?:;()&-]+$/u;
const own = (o, k) => (o && typeof o === "object" && !Array.isArray(o) && Object.hasOwn(o, k) ? o[k] : undefined);
/** A plain word: trimmed, one space between, at most 40 characters, or "" when it is not plain text. */
export function plainWord(w) {
  if (typeof w !== "string") return "";
  const t = w.replace(/\s+/g, " ").trim();
  if (!t || t.length > WORD_MAX || !WORD.test(t) || /\.[^\s.]/u.test(t) || /\.\./.test(t)) return "";
  return t;
}
const slugOf = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "skin";

/** A skin record from anything: only known fields, plain words. Answers { ok, skin, dropped } or { ok: false, why }. */
export function normaliseSkin(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return { ok: false, why: "That is not a skin file." };
  if (own(d, "format") !== SKIN_FORMAT) return { ok: false, why: "That is not a skin file: it does not say overture-skin." };
  if (own(d, "version") !== 1) return { ok: false, why: "That skin file is from a newer version of the app." };
  const base = own(d, "base") ?? "ours";
  if (!BASES.includes(base)) return { ok: false, why: "That skin file starts from a skin this app does not have." };
  const style = own(d, "style") ?? null;
  if (style !== null && (typeof style !== "string" || !Object.hasOwn(STYLES, style))) return { ok: false, why: "That skin file names a board style this app does not have." };
  const pieces = Object.hasOwn(PIECES, own(d, "pieces") ?? "") ? own(d, "pieces") : "style";
  const raw = own(d, "words") ?? {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, why: "That skin file's words are not a list of games." };
  const words = {};
  let dropped = 0;
  for (const g of Object.keys(raw)) {
    const table = own(raw, g);
    if (REFUSED.has(g) || !GAMES.includes(g) || !table || typeof table !== "object" || Array.isArray(table)) { dropped++; continue; }
    const keys = Object.keys(table);
    if (keys.length > WORDS_PER_GAME) return { ok: false, why: `That skin file has more than ${WORDS_PER_GAME} words for one game.` };
    const out = {};
    for (const k of keys) {
      const ours = plainWord(k).toLowerCase(), shown = plainWord(own(table, k));
      if (REFUSED.has(k) || REFUSED.has(ours) || !ours || !shown) { dropped++; continue; }
      out[ours] = shown;
    }
    if (Object.keys(out).length) words[g] = out;
  }
  const name = plainWord(own(d, "name")) || "My words";
  return { ok: true, dropped, skin: { format: SKIN_FORMAT, version: 1, name, base, style, pieces, words } };
}
/** Reads a skin file's text. Data only: JSON, at most 32 KB. Answers { ok, skin, dropped } or { ok: false, why }. */
export function readSkin(text) {
  if (typeof text !== "string") return { ok: false, why: "That is not a skin file." };
  if (new TextEncoder().encode(text).length > SKIN_MAX) return { ok: false, why: "That file is too large to be a skin. A skin is at most 32 KB." };
  let d;
  try { d = JSON.parse(text); } catch { return { ok: false, why: "That is not a skin file: it could not be read." }; }
  return normaliseSkin(d);
}
/** A skin record as skin file text (only what it says, in order). */
export function writeSkin(record) {
  const n = normaliseSkin({ format: SKIN_FORMAT, version: 1, ...record });
  return JSON.stringify(n.ok ? n.skin : normaliseSkin({ format: SKIN_FORMAT, version: 1 }).skin, null, 1);
}
/** The id a custom skin takes: from its name, never a built-in's. */
export const customId = (name) => `my-${slugOf(name)}`;
/** A record as a skin: the base's words for each game, the record's over them. */
function skinOf(rec) {
  const b = SKINS[rec.base] || SKINS.ours, words = {};
  for (const g of new Set([...Object.keys(b.words), ...Object.keys(rec.words)])) words[g] = { ...b.words[g], ...rec.words[g] };
  return Object.freeze({ id: customId(rec.name), name: rec.name, testOnly: true, custom: true, base: rec.base, style: rec.style ?? b.style, pieces: rec.pieces, words, record: rec });
}
const forget = (id) => { for (const k of [...compiled.keys()]) if (k.startsWith(`${id}/`)) compiled.delete(k); };
let customMemo = null;
const keptCustom = () => {
  let t;
  try { t = globalThis.localStorage?.getItem(CUSTOM_KEY) ?? customMemo; } catch { t = customMemo; }
  try { const a = JSON.parse(t || "[]"); return Array.isArray(a) ? a : []; } catch { return []; }
};
const keepCustom = () => {
  const text = JSON.stringify(customSkins().map((s) => s.record));
  customMemo = text;
  try { globalThis.localStorage?.setItem(CUSTOM_KEY, text); } catch { /* this visit only */ }
};
/** The custom skins, in the order they were made. */
export const customSkins = () => Object.values(SKINS).filter((s) => s.custom);
/** Adds (or replaces, by name) a custom skin from a record or file text. Answers { ok, skin, dropped } or { ok: false, why }. */
export function addCustomSkin(rec, keep = true) {
  const n = typeof rec === "string" ? readSkin(rec) : normaliseSkin(rec);
  if (!n.ok) return n;
  const id = customId(n.skin.name);
  if (!Object.hasOwn(SKINS, id) && customSkins().length >= CUSTOM_MAX) return { ok: false, why: `There are already ${CUSTOM_MAX} skins of your own. Remove one first.` };
  forget(id);
  SKINS[id] = skinOf(n.skin);
  if (keep) keepCustom();
  return { ok: true, skin: SKINS[id], dropped: n.dropped };
}
/** Removes a custom skin; the choice goes back to our own if it was in use. */
export function removeCustomSkin(id) {
  if (!SKINS[id]?.custom) return false;
  if (kept() === id) setSkin("ours");
  forget(id);
  delete SKINS[id];
  keepCustom();
  return true;
}
/** Reads the kept custom skins again (each through the reader: what was kept is never trusted). */
export function loadCustomSkins() {
  for (const s of customSkins()) { forget(s.id); delete SKINS[s.id]; }
  for (const r of keptCustom().slice(0, CUSTOM_MAX)) addCustomSkin(r, false);
  return customSkins();
}
loadCustomSkins();
/** The piece set the current skin asks for: "models", "tokens", or null to keep the board style's own. */
export const skinPieces = (skin = currentSkin()) => (skin.pieces === "models" || skin.pieces === "tokens" ? skin.pieces : null);
