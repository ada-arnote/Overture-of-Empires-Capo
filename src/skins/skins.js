// SPDX-License-Identifier: AGPL-3.0-or-later
// Game skins: the words a table game shows and the look it wears, never its rules. A skin changes no rule, rule key, save,
// link, replay, match record or hash: it only renames what is shown, and may name a style pack (src/map/style.js) to wear.
// "Our own" is the game as written. "Traditional (for testing)" says each game in the plain words of the family of games it
// grew from, so a player who knows that family can test ours and spot every difference. It uses generic genre words only:
// no other game's title, brand, characters or rulebook text. It is a test skin: shown only when a test flag is on.
// Nothing here touches the page except the one kept choice (localStorage capo-skin), so it is tested in Node.

/** Each game's words, ours (lower case) to the family's. A one-word singular also matches its simple plural, and a word given as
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
  },
  // hex island war games
  fable: {
    scout: "peasant", "a guard": "a spearman", "make a guard": "make a spearman", captain: "knight", marshal: "baron",
    "up to captain": "up to knight", "up to marshal": "up to baron", rank: "level",
    village: "capital", hall: "capital", fort: "castle", cairn: "gravestone",
    coin: "gold", coins: "gold", purse: "treasury", wage: "upkeep", wages: "upkeep",
    wood: "tree", woods: "trees", "clears the wood": "chops the tree", raise: "buy", raises: "buys", raised: "bought",
    "cannot pay": "cannot afford upkeep",
  },
  // settle-and-trade games
  glass: {
    glass: "ore", clay: "brick", salt: "lumber",
    depot: "settlement", town: "city", route: "road",
    "toll gate": "robber", gate: "robber", "great road": "longest road", "toll warden": "largest army",
    plan: "development card", toll: "knight", seal: "victory point card",
    "plays works": "plays road building", "plays harvest": "plays year of plenty", "a harvest": "a year of plenty",
    "raid roll": "robber roll", spoilage: "discard",
  },
  // real-time territory games
  inch: {
    strength: "troops", strengths: "troops",
    "share of your strength": "percentage of your troops", "share of the land": "percentage of the land", "send a share": "attack with a percentage", "send a bigger share": "attack with a bigger percentage",
    pour: "attack", pours: "attacks", poured: "attacked", "empty land": "neutral land", cell: "tile",
    nation: "faction", ink: "trait", inks: "traits", boat: "ship", truce: "ceasefire",
    "call back": "retreat", "called back": "retreated", "attacks under way": "attacks in progress",
    "cut off from home": "cut off from the capital", surrounds: "encircles",
  },
  // secret-orders negotiation games
  margins: {
    port: "supply centre", strength: "units", strengths: "units",
    transport: "convoy", carry: "convoy", carries: "convoys", carried: "convoyed",
    "was taken by": "was dislodged by", "came home": "retreated",
    "grew at its ports": "were built at its supply centres", "were lost past its supply of": "were disbanded past its supply of",
    "the talk": "the negotiation", "the reveal": "the adjudication", "and is out": "and is eliminated",
  },
  // tile-laying landscape games
  tile: {
    "steward on the lane": "thief on the road", "steward on the town": "knight on the city", "steward on the well": "monk on the monastery",
    "steward on the meadow": "farmer on the field", "steward in a meadow": "farmer in a field", "steward to a meadow": "farmer to a field",
    steward: "follower", lane: "road", town: "city", meadow: "field", well: "monastery", "as well": "as well",
    "market flag": "pennant", market: "pennant", finished: "completed", unfinished: "incomplete", finish: "complete", finishes: "completes",
    "come home": "return", "comes home": "returns", "at home": "in supply", "the first tile": "the starting tile",
  },
  // abstract stacking-tower games
  stacking: {
    lodestone: "king", pebble: "pawn", courier: "rook", slinger: "archer", warden: "guard",
    stone: "piece", pouch: "reserve", tier: "level",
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
    gardener: "player", "swap sides": "pie-rule swap", "swaps sides": "makes the pie-rule swap",
  },
};

export const SKINS = {
  ours: { id: "ours", name: "Our own", testOnly: false, style: null, words: {} },
  traditional: { id: "traditional", name: "Traditional (for testing)", testOnly: true, style: "traditional", words: TRADITIONAL },
};
/** Names a skin never changes: the games' own titles and the project's. */
export const TITLES = ["Overture of Empires", "Capo", "Brass and Banners", "The Island Fable", "Grain and Glass", "An Inch of Ink", "Margins of Trust", "Hedge and Highway", "The stacking game", "The Garden", "Arnote Studios"];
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
 *  marked worn when its style is put on, or when it has none; a board without the style leaves it for one that has it. */
export function wearSkin(styles = []) {
  const s = currentSkin(), chosen = kept();
  if (chosen && chosen !== s.id) return null; // a test skin kept while test skins are off (or not known yet): wait, mark nothing
  let w; try { w = globalThis.localStorage?.getItem(WORN_KEY) ?? wornMemo; } catch { w = wornMemo; }
  if ((w ?? "ours") === s.id) return null;
  if (s.style && !(styles || []).some(([k]) => k === s.style)) return null;
  wornMemo = s.id;
  try { globalThis.localStorage?.setItem(WORN_KEY, s.id); } catch { /* this visit only */ }
  return s.style;
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The simple plural: -ies after a consonant and y, -es after s, x, ch or sh, else -s. */
export const plural = (w) => (/[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : /(?:s|x|ch|sh)$/.test(w) ? `${w}es` : `${w}s`);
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
  const m = keys.length ? { re: new RegExp(`\\b(?:${keys.map(esc).join("|")})\\b`, "gi"), to } : null;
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
  return text.split(titles).map((part, i) => (i % 2 ? part : part.replace(m.re, (w) => cased(w, m.to.get(w.toLowerCase()))))).join("");
}
/** A key term for the UI (a piece, resource, building, card or phase): the skin's word for it, in the case of the fallback. */
export function term(game, key, fallback = key, skin = currentSkin()) {
  const k = String(key).toLowerCase(), w = skin.words[game]?.[k];
  return w === undefined ? skinSay(game, fallback, skin) : cased(String(fallback), w);
}
