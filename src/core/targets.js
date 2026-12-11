// SPDX-License-Identifier: AGPL-3.0-or-later
// What each build offers, as plain data: the games, rule sets, expansions, open options and modes.
// The website ships every rules.js whole; this list, read by gate.js, decides what it lets you start or join.
// It lives in src/core so the gate imports nothing else, and so the site, the desktop app and the tests read one copy.
//
// CATALOGUE names every rule set, expansion and open option each game has, so the gate can tell them apart in a
// game's options without importing the game. test/gate.test.mjs checks it against every rules.js, so a new set,
// expansion or open option cannot slip through unlisted.
//   sets        the values of the "style" option ("classic" is Traditional, "ours" is Capo, "custom" is Custom)
//   normal      the set a game takes when its options name none (readOptions fills in the normal value)
//   expansions  options that turn an expansion on (true) or off (false)
//   open        open options: present only when given (a legacy campaign's marks, live play for two, a puzzle)
// MODES: how a table is played. bots: on one device, people and bots; link: by link, a move at a time; live: two
// browsers at once.
// needs: names of desktop-only features that a save, link or shelf entry may carry. None are named yet.

export const MODES = ["bots", "link", "live"];

export const CATALOGUE = {
  banners: { sets: ["classic", "ours", "custom"], normal: "classic", expansions: ["forts", "leaders", "capitals", "secrets", "events"], open: ["marks"] },
  fable: { sets: ["classic", "ours", "custom"], normal: "classic", expansions: ["farms", "boats", "gales"], open: [] },
  glass: { sets: ["classic", "ours", "custom"], normal: "classic", expansions: ["ships", "harbours", "seasons"], open: [] },
  inch: { sets: ["classic", "ours", "custom"], normal: "classic", expansions: ["cities", "boats"], open: ["people"] },
  garden: { sets: ["classic", "ours", "custom"], normal: "ours", expansions: [], open: [] },
  stacking: { sets: ["classic", "ours", "custom"], normal: "classic", expansions: [], open: ["puzzle"] },
  tile: { sets: ["classic", "ours", "custom"], normal: "classic", expansions: [], open: [] },
  margins: { sets: ["classic", "ours"], normal: "classic", expansions: [], open: [] },
};

// Traditional only, with no expansion on, as Play starts it. people stays: two people live in Rhapsody of Realms is played on the site today.
const traditional = (open = []) => ({ sets: ["classic"], expansions: [], open });

/** Each target: games (by id, each with what it offers), modes, and needs it can meet (null: any). */
export const TARGETS = {
  // the desktop app: every game, set, expansion, open option and mode
  desktop: { games: CATALOGUE, modes: MODES, needs: null },
  // the website: the listed games only (the early ones and the legacy campaigns are left off)
  web: {
    games: { banners: traditional(), fable: traditional(), glass: traditional(), inch: traditional(["people"]) },
    modes: MODES,
    needs: [],
  },
};
