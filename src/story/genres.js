// SPDX-License-Identifier: AGPL-3.0-or-later
// Destiny's genres (ruling 189.2; docs/plans/hero-mode.md option D). Ten presets, chosen once when a game begins.
// A genre is data over the one engine in destiny.js, never a second set of rules:
//   lean   the chance in 100, for each act, that a month's draw is a Destiny card (the receipt names it);
//   tone   weights (tenths) for the kinds of Destiny card: bond, feud, shame, resolve, quiet, war, court, twist;
//   shape  the thresholds of the act windows, over destiny.js BASE;
//   alt    a window of its own for an act, tried before the plain one: (c, got, lines, K) => the reason in words, or "";
//   start  the counters, and the act, a game begins with;
//   final  only the Tragedy: the fall may be final. Every other genre keeps a comeback window (K.lowMax months);
//   fits   the play modes it suits, to say on the setup line (none is refused).
// Nothing here is drawn from an AI. Same seed, genre and answers: same game.
export const REACH = { story: "Story layer only: battles stay fair", light: "Light: armour charges may be spent visibly in a battle", full: "Full: acts may set conditions in a battle" };
export const REACHES = Object.keys(REACH);

// act order: call, rise, rival, ordeal, low, comeback, legacy
export const GENRES = {
  epic: {
    name: "Epic", blurb: "The full seven acts: a call, a rise, a rival, an ordeal, one low point, then triumph.", fits: ["nation", "leader", "citizen"],
    lean: [30, 35, 40, 45, 55, 45, 30], tone: { bond: 10, feud: 10, shame: 10, resolve: 10, quiet: 8, war: 10, court: 10, twist: 10 }, shape: {}, alt: {}, start: {}, final: false,
  },
  underdog: {
    name: "Underdog", blurb: "A small start; early cards favour small wins, and the comeback is the heart of it.", fits: ["citizen", "leader", "nation"],
    lean: [40, 45, 40, 40, 55, 55, 30], tone: { bond: 12, feud: 8, shame: 8, resolve: 16, quiet: 10, war: 7, court: 8, twist: 10 }, shape: { riseFeud: 3, lowMax: 18, backResolve: 2 },
    alt: { rise: (c) => (c.resolve >= 2 ? `small wins add up (resolve ${c.resolve} of 2)` : "") }, start: {}, final: false,
  },
  shonen: {
    name: "Shonen", blurb: "Training and bonds: the rival may become an ally, and power comes from the people you stand with.", fits: ["leader", "citizen", "nation"],
    lean: [35, 45, 50, 45, 50, 50, 30], tone: { bond: 18, feud: 12, shame: 7, resolve: 14, quiet: 7, war: 10, court: 6, twist: 10 }, shape: { lowMax: 18, backResolve: 2 },
    alt: { ordeal: (c) => (c.bond >= 4 && c.feud >= 2 ? `the rival becomes an ally in the making (bond ${c.bond} of 4)` : ""), comeback: (c) => (c.bond >= 5 ? `the bond carries the comeback (bond ${c.bond} of 5)` : "") }, start: {}, final: false,
  },
  tragedy: {
    name: "Tragedy", blurb: "A rise, an ordeal and a fall that is not undone. The only genre where the fall may be final.", fits: ["leader", "nation"],
    lean: [30, 40, 45, 55, 60, 0, 0], tone: { bond: 8, feud: 12, shame: 18, resolve: 6, quiet: 6, war: 10, court: 12, twist: 14 }, shape: { rivalShame: 1, ordealShame: 3, lowMax: 0 },
    alt: {}, start: {}, final: true,
  },
  thriller: {
    name: "Thriller", blurb: "No war needed: promises, leaks and a twist. A story of courts, in four beats: introduce, develop, twist, settle.", fits: ["nation", "leader"],
    lean: [35, 40, 45, 50, 45, 40, 30], tone: { bond: 8, feud: 8, shame: 10, resolve: 8, quiet: 14, war: 3, court: 20, twist: 16 }, shape: { ordealBlows: 1 },
    alt: { rise: (c) => (c.shame >= 1 || c.bond >= 2 ? "something stirs behind the scenes" : ""), rival: (c) => (c.shame >= 2 ? `a leak, a promise broken (shame ${c.shame} of 2)` : "") }, start: {}, final: false,
  },
  redemption: {
    name: "Redemption", blurb: "You begin in shame. Kept promises and made amends are the road; the story closes only when the debt is paid.", fits: ["leader", "nation", "citizen"],
    lean: [45, 45, 35, 40, 50, 55, 35], tone: { bond: 12, feud: 6, shame: 14, resolve: 18, quiet: 12, war: 4, court: 8, twist: 8 }, shape: { backResolve: 4, lowMax: 18 },
    alt: { call: (c, got) => (got.resolve >= 2 ? "the first amends made" : ""), legacy: () => "" }, start: { counters: { shame: 4 } }, final: false,
  },
  usurper: {
    name: "Usurper", blurb: "The seat is held by another. A rival already stands in your way, and the climb is against them.", fits: ["leader", "nation", "citizen"],
    lean: [35, 50, 55, 45, 45, 45, 30], tone: { bond: 8, feud: 18, shame: 8, resolve: 12, quiet: 6, war: 14, court: 14, twist: 10 }, shape: { riseFeud: 3, rivalFeud: 6 },
    alt: {}, start: { counters: { feud: 3 } }, final: false,
  },
  founder: {
    name: "Founder", blurb: "A builder's tale: friends, works and a good peace. Bonds and a long hold, not battles, open each act.", fits: ["nation", "leader", "citizen"],
    lean: [35, 40, 30, 35, 45, 45, 35], tone: { bond: 16, feud: 5, shame: 8, resolve: 14, quiet: 18, war: 4, court: 10, twist: 8 }, shape: { riseFeud: 99, rivalFeud: 99, lowMax: 18 },
    alt: { rise: (c) => (c.bond >= 3 ? `friends gather (bond ${c.bond} of 3)` : ""), rival: (c) => (c.bond >= 4 || c.shame >= 2 ? "the work draws envy" : ""), legacy: () => "" }, start: { counters: { bond: 1, resolve: 1 } }, final: false,
  },
  revenge: {
    name: "Revenge", blurb: "A wrong to answer. The feud is there from the first turn, and the road is long.", fits: ["leader", "nation", "citizen"],
    lean: [40, 45, 55, 45, 45, 50, 30], tone: { bond: 6, feud: 20, shame: 12, resolve: 12, quiet: 4, war: 16, court: 8, twist: 12 }, shape: { riseFeud: 3, backResolve: 3 },
    alt: {}, start: { counters: { feud: 2, shame: 2 } }, final: false,
  },
  exile: {
    name: "Exile", blurb: "The story begins at the low point: you are cast down already, and the work is the road back.", fits: ["leader", "citizen", "nation"],
    lean: [0, 40, 45, 45, 60, 55, 35], tone: { bond: 14, feud: 8, shame: 12, resolve: 18, quiet: 10, war: 6, court: 8, twist: 10 }, shape: { lowMax: 18, backResolve: 2 },
    alt: {}, start: { act: "low", counters: { shame: 3 } }, final: false,
  },
};
export const GENRE_IDS = Object.keys(GENRES);
export const genreOf = (id) => GENRES[id] || GENRES.epic;
/** The choice from a setup or a save: a known genre, or epic. */
export const keepGenre = (id) => (GENRES[id] ? id : "epic");
export const keepReach = (id) => (REACH[id] ? id : "story");
