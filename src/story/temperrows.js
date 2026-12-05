// SPDX-License-Identifier: AGPL-3.0-or-later
// The tempers and aims of each start's leading countries, for story rules 14 (ruling 182 (4); plan capo-improve.md
// 1.5). Data only, read by nothing yet. A row is [temper, aim] from tempers.js. Every country a start does not name
// here is dealt one from the game's seed (dealTempers), so a clean slate and an invented world need no rows at all.
// Fiction, every one: a temper is a plain word for how a country plays in this game, read from the start's own text
// and balance note, not a claim about the real country. Each row is reviewed with its scenario's text (ruling 149).
import { dealTempers, keepTempers } from "./tempers.js";

export const TEMPER_ROWS = {
  // the clean slate names nothing: every row is dealt from the seed
  today: {},
  // Late 2026: a war in its fifth year, Taiwan called a province to be brought home, tariffs, Europe re-arming
  "late-2026": {
    USA: ["guardian", "friends"], CHN: ["revanchist", "restore"], RUS: ["revanchist", "restore"], IND: ["merchant", "trade"],
    DEU: ["merchant", "golden"], FRA: ["guardian", "sphere"], GBR: ["guardian", "friends"], JPN: ["guardian", "friends"],
    BRA: ["merchant", "trade"], IRN: ["isolationist", "golden"], ISR: ["guardian", "friends"], ITA: ["merchant", "golden"],
    KOR: ["guardian", "peace"], TUR: ["opportunist", "sphere"], PAK: ["guardian", "friends"], UKR: ["guardian", "restore"], PRK: ["isolationist", "golden"],
  },
  // The Nile and the Horn: a landlocked giant that wants a port, a river running low, everyone's patrons watching
  "nile-horn-2027": {
    ETH: ["expansionist", "grow"], EGY: ["guardian", "friends"], ERI: ["isolationist", "peace"], SOM: ["revanchist", "restore"],
    SOL: ["guardian", "friends"], SDN: ["isolationist", "golden"], TUR: ["opportunist", "sphere"], ARE: ["merchant", "trade"],
    SAU: ["merchant", "sphere"], KEN: ["merchant", "trade"], DJI: ["merchant", "trade"], UGA: ["guardian", "golden"], SDS: ["isolationist", "peace"],
  },
  // A Cold Peace: an armistice line, three armed blocs, India trading with all of them
  "cold-peace-2029": {
    RUS: ["revanchist", "restore"], CHN: ["expansionist", "sphere"], USA: ["guardian", "friends"], IND: ["merchant", "trade"],
    DEU: ["guardian", "friends"], FRA: ["guardian", "sphere"], POL: ["guardian", "friends"], UKR: ["guardian", "restore"],
    JPN: ["guardian", "friends"], KOR: ["guardian", "peace"], TUR: ["opportunist", "trade"], SAU: ["merchant", "trade"],
    IDN: ["merchant", "golden"], GBR: ["guardian", "friends"], PAK: ["guardian", "friends"], IRN: ["isolationist", "golden"],
  },
  // The Kaiser's Peace: Germany with the most to guard; Russia, France and Italy each with a grievance
  "althist-kaiser": {
    DEU: ["guardian", "sphere"], GBR: ["merchant", "trade"], USA: ["isolationist", "golden"], FRA: ["revanchist", "restore"],
    JPN: ["expansionist", "grow"], RUS: ["revanchist", "restore"], ITA: ["revanchist", "restore"], AHE: ["guardian", "peace"],
    TUR: ["guardian", "golden"], POL: ["revanchist", "restore"], SAU: ["revanchist", "restore"], RAJ: ["isolationist", "golden"],
    CHN: ["isolationist", "golden"], SRB: ["revanchist", "restore"], ROU: ["revanchist", "restore"],
  },
  // The Imperial Federation: a third great power stretched across the world, pressed from inside
  "althist-federation": {
    GBR: ["guardian", "friends"], USA: ["guardian", "friends"], CHN: ["expansionist", "sphere"], RUS: ["revanchist", "restore"],
    IND: ["merchant", "trade"], FRA: ["merchant", "golden"], DEU: ["merchant", "golden"], JPN: ["guardian", "peace"],
  },
  // Two Chinas: near equals, each claiming the other's river provinces
  "althist-yangtze": {
    CHN: ["revanchist", "restore"], TWN: ["revanchist", "restore"], USA: ["guardian", "friends"], RUS: ["opportunist", "sphere"],
    JPN: ["guardian", "peace"], IND: ["merchant", "trade"], KOR: ["guardian", "peace"],
  },
  // The Union Treaty: a great army, an empty treasury, and a contest to stay whole
  "althist-union": {
    SOV: ["guardian", "golden"], USA: ["guardian", "friends"], CHN: ["merchant", "trade"], POL: ["guardian", "friends"],
    IND: ["merchant", "trade"], SRB: ["guardian", "peace"], DEU: ["merchant", "golden"], GBR: ["guardian", "friends"],
    FRA: ["guardian", "sphere"], JPN: ["merchant", "trade"], KOR: ["guardian", "peace"],
  },
  // The Four Quarters: a mountain state hard to attack; Chile and Argentina claiming land it holds
  "althist-cusco": {
    TAW: ["guardian", "golden"], CHL: ["revanchist", "restore"], ARG: ["revanchist", "restore"], BRA: ["merchant", "sphere"],
    BOL: ["isolationist", "peace"], USA: ["guardian", "friends"],
  },
  // The European Federation: a great power on land; Russia facing a far stronger west
  "althist-europe": {
    EUF: ["guardian", "friends"], RUS: ["revanchist", "restore"], GBR: ["merchant", "trade"], USA: ["guardian", "friends"],
    CHN: ["expansionist", "sphere"], TUR: ["opportunist", "sphere"], UKR: ["guardian", "friends"], IND: ["merchant", "trade"], JPN: ["guardian", "peace"],
  },
};

/**
 * The tempers and aims for a game's tempered countries: {code: [temper, aim]}. Rows come, first to last, from the
 * scenario file's own `tempers` block (a player's or the shelf's), then this table, then the seed. known(code) keeps
 * a block's rows to countries on the map.
 */
export function tempersFor(scenario, seed, codes, known = () => true) {
  const own = keepTempers(scenario?.tempers, known), rows = keepTempers(TEMPER_ROWS[scenario?.id] || {}, known);
  return dealTempers(seed, codes, { ...rows, ...own });
}
