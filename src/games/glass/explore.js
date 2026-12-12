// SPDX-License-Identifier: AGPL-3.0-or-later
// unsure: roads and ships may share an edge; load, unload and land are allowed in the main and the sail phase; settlers are the only cargo (no transfer between ships); the first village in each unexplored area by settler ship holds because roads cannot cross the sea.
// Pastorale of Plenty, Traditional, with the exploring add-on (option explore, scenarios "landfall", "lairs", "fish", "spices" and "all"). Part 1: the engine.
// "fish", "spices" and "all" (the third to fifth scenarios) add to "lairs": the station (a sea hex off the start island's east shore, with two docks;
// no raider ship may stand on it), fishing grounds (sea hexes with a die face; a roll may put a catch on one, a ship beside it takes the catch
// to a dock for a space on the fishing track), spice fields (land hexes with a village, no number: a ship with a crew beside one trades the crew for
// a spice sack and the field's gift, and takes the sack to a dock for a space on the spice track) and each scenario's own goal and board.
// "fish" plays lairs and fishing (15 points); "spices" fishing and spices, no lairs (15); "all" the three (17). Moves they add: xfish xcatch xdeliver xspice xsell.
// "lairs" (the second scenario) adds crews (1 Stone + 1 Wool; two to a basin or a hold), transshipping between a ship and a harbour
// village, one raider ship a game on a sea hex (a 7 places it and steals), tribute (1 gold a ship that moves on a raider hex's routes),
// chasing a raider ship off (a die of 6 for each battle-ready ship), lairs on the gold fields found in the hidden areas (3 crews
// capture one: 2 gold each, a hero roll, mission points), gold fields that pay 2 gold, the mission track (TRACKS: a table, so the
// next scenarios add theirs), and a forward-and-back free setup round. The goal is 12 points. Moves it adds: xhome xcamp xdock (setup,
// with the Traditional road), xcrew xcload xcunload xtrans xtake xlair xchase xraid.
// A start island lies across a strait from two unexplored areas; their hexes are dealt face down, and ships sail the sea routes to
// turn them over. Each seat starts with a harbour village (a city that scores 2 and keeps a settler basin), a settler ship beside
// it, and a village and road inland. Settlers go by ship to land a free village on new coasts.
// With it on, the seafaring add-on ("sea"), the cities add-on ("cities") and the traders' scenarios are ignored. It takes the place of
// those: no development cards, longest road, knight award, towns or bandit (a 7 only makes hands of more than seven discard half,
// rounded down); no harbours with trading rates (3 alike to the bank, or gold); the goal is 8 points, won on your own turn.
// All of its state is in p.ex; a game with it off never reaches this file, so plays exactly as before.
// Moves (new names, all starting x): xsail xmove xstop xwool xload xunload xland xsettler xharbour xship xgold xbuy; the rest
// are the Traditional names (roll discard road settlement swap end, and the offers put less clear offer counter accept refuse).
// The goods are indexed as everywhere in this game: 0 Grain, 1 Stone, 2 Clay, 3 Timber, 4 Wool.
import { GOLD, LAYOUTS, NONE, PRICE, cornerApply, cornerPoints, draftMoves, inner, isEmpty, piecesLeft, roomAt, shapeFor, shapeOf, sideOf, WAYS } from "./corner.js";
import { SEA_MAPS, seaBoard, seaName } from "./sea.js";

/** What a ship moves in a turn, what a Wool buys on top, what a gold buys, and how often a turn. */
export const MOVE = 4, BOOST = 2, GOLD_COST = 2, BUYS = 2, SHIPS = 3, SETTLERS = 2, SEA = -2, CREWS = 9, HOLD = 2, LAIR_CREWS = 3, REWARD = 2;
/** A harbour village's price: an upgrade of a village. A crew costs a Stone and a Wool. */
export const HARBOUR = [2, 2, 0, 0, 0], CREW = [0, 1, 0, 0, 1];
const CORNER = [[0, -2], [1, -1], [1, 1], [0, 2], [-1, 1], [-1, -1]]; // as corner.js lays out a hex's corners
/** The scenarios: the goal, whether crews, raider ships and lairs are in, and which mission tracks are played. */
export const SCEN = {
  landfall: { goal: 8, crews: false, raider: false, tracks: [], round: false },
  lairs: { goal: 12, crews: true, raider: true, tracks: ["lairs"], round: true },
  fish: { goal: 15, crews: true, raider: true, tracks: ["lairs", "fish"], round: true, station: true, fish: true, spice: false },
  spices: { goal: 15, crews: true, raider: true, tracks: ["fish", "spices"], round: true, station: true, fish: true, spice: true },
  all: { goal: 17, crews: true, raider: true, tracks: ["lairs", "fish", "spices"], round: true, station: true, fish: true, spice: true },
};
/** The fishing grounds' hauls (6, 8 at five and six seats), the two docks of the station, and the tile values the hidden stacks hold besides goods. */
export const HAULS = 6, HAULS_BIG = 8, FISH = -3, SPICE = 6;
/** The spice fields' gifts (kept for a seat once it has a crew on the field): swift (site name Fair Winds: +1 movement for each ship), bonus (Sharp Eyes: chase a
 *  raider ship off on the field's own die, 5 in the north area and 4 in the south, as well as a 6) and gold (Quick Coin: sell a good for 1 gold, once a turn for each field).
 *  unsure: the die of a bonus field is ours (the original's is not known to us); one crew a seat on a field; the gift is the seat's for as long as the crew stays. */
export const SPICE_KINDS = ["swift", "bonus", "gold"];
/** The mission tracks (a table, so the next scenarios add theirs): the points the marker is worth on each space after the start, and
 *  the card (1 point) for the farthest marker (ties go to the first to arrive). A marker stays on the last space once there. */
export const TRACKS = {
  lairs: { name: "Lairs", steps: [1, 1, 2, 2, 2, 3, 3] },
  fish: { name: "Fishing", steps: [1, 1, 2, 2, 2, 3, 3] }, // unsure: the fishing track's 7 spaces and what they are worth are our reading (medium confidence)
  spices: { name: "Spices", steps: [1, 1, 2, 2, 3, 3] }, // unsure: the spice track's 6 spaces and what they are worth are our reading (medium confidence)
};

// ours: the board. Rows of letters as in sea.js: ~ sea, h the start island, f a hidden hex (an unexplored area's), a row for each r from -R to R.
// The start island is the middle three rows, a strait of one sea row on each side, and an unexplored area beyond: north and south,
// of 8 hexes (6 land, 2 sea) on the small board, 12 (9 land, 3 sea) on the large one for five and six seats (about one and a half times as big).
const ROWS = {
  small: ["~ f f f ~", "f f f f f ~", "~ ~ ~ ~ ~ ~ ~", "~ ~ h h h ~ ~ ~", "~ ~ h h h h ~ ~ ~", "~ ~ h h h ~ ~ ~", "~ ~ ~ ~ ~ ~ ~", "f f f f f ~", "~ f f f ~"],
  large: ["~ f f f f ~", "~ f f f f f ~", "~ ~ f f f ~ ~ ~", "~ ~ ~ ~ ~ ~ ~ ~ ~", "~ ~ ~ h h h h ~ ~ ~", "~ ~ h h h h h h ~ ~ ~", "~ ~ ~ h h h h h ~ ~", "~ ~ ~ ~ ~ ~ ~ ~ ~", "~ ~ f f f ~ ~ ~", "~ f f f f f ~", "~ f f f f ~"],
};
/** ours: a board drawn by rule: mark(r, x) is the letter of the hex in row r whose centre is x (two to a hex width, as corner.js lays them out). */
const grid = (R, mark) => Array.from({ length: 2 * R + 1 }, (_, k) => {
  const r = k - R, q0 = Math.max(-R, -R - r), n = 2 * R + 1 - Math.abs(r);
  return Array.from({ length: n }, (_, j) => mark(r, 2 * (q0 + j) + r)).join(" ");
}).join("|").split("|");
// ours: the second scenario's boards. A start island of 18 hexes (21 for five and six seats), a strait row on each side, and an unexplored
// area beyond each: 8 hexes (3 gold fields, 3 land, 2 sea) on the small board, 12 (4 gold fields, 5 land, 3 sea) on the large one.
const LAIRS_ROWS = {
  small: grid(5, (r, x) => (r === -1 || r === 1 ? (x >= -5 && x <= 5 ? "h" : "~") : r === 0 ? (x >= -6 && x <= 4 ? "h" : "~") : Math.abs(r) === 3 ? (x >= -5 && x <= 3 ? "f" : "~") : Math.abs(r) === 4 ? (x >= -4 && x <= 0 ? "f" : "~") : "~")),
  large: grid(6, (r, x) => (r === -1 || r === 1 ? (x >= -7 && x <= 5 ? "h" : "~") : r === 0 ? (x >= -6 && x <= 6 ? "h" : "~") : Math.abs(r) === 3 ? (x >= -5 && x <= 5 ? "f" : "~") : Math.abs(r) === 4 ? (x >= -4 && x <= 2 ? "f" : "~") : Math.abs(r) === 5 ? (x >= -3 && x <= -1 ? "f" : "~") : "~")),
};
// ours: the island's goods and numbers in reading order (top row to bottom, left to right); the stacks' land by good (Grain, Stone,
// Clay, Timber, Wool) and numbers, and how many of each stack is sea (and, in the second scenario, gold fields).
// unsure: the stacks' make-up (the original's is not known to us): the north one heavy in Timber, the south one in Grain.
const SETS = {
  landfall: {
    small: { goods: [3, 0, 2, 4, 1, 3, 0, 2, 4, 1], nums: [8, 5, 10, 3, 9, 6, 4, 11, 5, 9], north: [1, 1, 1, 2, 1], south: [2, 1, 1, 1, 1], nNums: [2, 5, 6, 8, 9, 11], sNums: [3, 4, 5, 9, 10, 12], sea: 2, gold: 0 },
    large: { goods: [3, 0, 2, 4, 1, 3, 0, 4, 2, 1, 4, 2, 1, 3, 0], nums: [8, 5, 10, 9, 3, 6, 4, 11, 5, 9, 4, 10, 8, 6, 3], north: [2, 1, 2, 3, 1], south: [3, 1, 1, 2, 2], nNums: [2, 4, 5, 6, 8, 9, 10, 11, 12], sNums: [2, 3, 4, 5, 6, 8, 9, 10, 11], sea: 3, gold: 0 },
  },
  // ours: the lairs' island (Grain 4, Stone 3, Clay 3, Timber 4, Wool 4; five and six seats 5, 4, 4, 4, 4), the numbers of the base game's
  // spread, the hidden areas' goods, and where the gold fields lie (dealt face down with the rest, so a lair is found where the stack puts it).
  // The gold fields take their numbers from their area's stack as the other hexes do (the original prints them on the lair token).
  lairs: {
    small: { goods: [3, 0, 4, 2, 1, 3, 1, 4, 3, 0, 2, 4, 0, 2, 4, 1, 3, 0], nums: [9, 6, 3, 11, 5, 10, 4, 8, 12, 5, 9, 3, 8, 10, 2, 6, 4, 11], north: [0, 1, 1, 1, 0], south: [1, 0, 0, 1, 1], nNums: [2, 5, 6, 8, 9, 11], sNums: [3, 4, 5, 9, 10, 12], sea: 2, gold: 3 },
    large: { goods: [3, 0, 4, 2, 1, 3, 0, 4, 1, 0, 3, 2, 4, 1, 2, 3, 0, 4, 1, 0, 2], nums: [9, 6, 3, 11, 5, 10, 4, 8, 12, 5, 9, 3, 10, 6, 4, 2, 8, 12, 9, 5, 11], north: [1, 1, 1, 2, 0], south: [2, 0, 1, 0, 2], nNums: [2, 4, 5, 6, 8, 9, 10, 11, 12], sNums: [2, 3, 4, 5, 6, 8, 9, 10, 11], sea: 3, gold: 4 },
  },
};
// ours: the third to fifth scenarios' boards: the lairs' island, the station (letter s, a sea hex touching the island's east shore at one hex only,
// with a dock at each of its two free east corners) and bigger unexplored areas beyond the strait: 11 hexes each on the small fish board (the
// original's 22 in all), 13 on the small spices board (26), 16 on the small board of all three (32) and on the large fish and spices boards
// (32), and 20 on the large board of all three (40). Rows 3, 4 and 5 away from the middle row hold the areas; AREA_X is their x range.
const AREA_X = {
  fish: { small: { 3: [-5, 5], 4: [-4, 4] }, large: { 3: [-7, 5], 4: [-6, 4], 5: [-3, 1] } },
  spices: { small: { 3: [-7, 5], 4: [-6, 4] }, large: { 3: [-7, 5], 4: [-6, 4], 5: [-3, 1] } },
  all: { small: { 3: [-7, 5], 4: [-6, 4], 5: [-3, 1] }, large: { 3: [-7, 7], 4: [-6, 6], 5: [-5, 3] } },
};
const AREA_R = { fish: { small: 5, large: 6 }, spices: { small: 6, large: 6 }, all: { small: 6, large: 6 } };
const stationRows = (way, size) => {
  const big = size === "large", ax = AREA_X[way][size], [sr, sx] = big ? [0, 8] : [1, 7];
  return grid(AREA_R[way][size], (r, x) => {
    if (r === sr && x === sx) return "s";
    if (r === 0 ? (big ? x >= -6 && x <= 6 : x >= -6 && x <= 4) : Math.abs(r) === 1 && (big ? x >= -7 && x <= 5 : x >= -5 && x <= 5)) return "h";
    const a = ax[Math.abs(r)];
    return Math.abs(r) >= 3 && a && x >= a[0] && x <= a[1] ? "f" : "~";
  });
};
// ours: the stacks of the new scenarios, by area (the north stack's goods are Stone, Clay and Timber, the south's Grain, Timber and Wool; with
// the lairs' island). Each area also holds some lairs (gold fields), shoals (nFish) and spice fields (nSpice), and sea.
// unsure: the original's stacks are not known to us; counts of hexes per area are its, the make-up is ours.
const NEW_SETS = {
  fish: {
    small: { north: [0, 2, 2, 2, 0], south: [2, 0, 0, 2, 2], nGold: 3, sGold: 2, nFish: 2, sFish: 3, nSpice: 0, sSpice: 0, sea: 0, nNums: [2, 3, 4, 5, 6, 8, 9, 10, 11], sNums: [3, 4, 5, 6, 8, 9, 10, 12] },
    large: { north: [1, 2, 2, 3, 1], south: [3, 1, 1, 2, 2], nGold: 4, sGold: 4, nFish: 3, sFish: 3, nSpice: 0, sSpice: 0, sea: 0, nNums: [2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 5, 6, 9], sNums: [2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 4, 8, 10] },
  },
  spices: {
    small: { north: [0, 2, 2, 2, 0], south: [2, 0, 0, 2, 2], nGold: 0, sGold: 0, nFish: 3, sFish: 3, nSpice: 3, sSpice: 3, sea: 1, nNums: [2, 5, 6, 8, 9, 11], sNums: [3, 4, 5, 9, 10, 12] },
    large: { north: [1, 2, 2, 3, 1], south: [3, 1, 1, 2, 2], nGold: 0, sGold: 0, nFish: 3, sFish: 3, nSpice: 3, sSpice: 3, sea: 1, nNums: [2, 4, 5, 6, 8, 9, 10, 11, 12], sNums: [2, 3, 4, 5, 6, 8, 9, 10, 11] },
  },
  all: {
    small: { north: [0, 2, 2, 2, 0], south: [2, 0, 0, 2, 2], nGold: 3, sGold: 3, nFish: 3, sFish: 3, nSpice: 3, sSpice: 3, sea: 1, nNums: [2, 3, 5, 6, 8, 9, 10, 11, 4], sNums: [3, 4, 5, 6, 8, 9, 10, 12, 11] },
    large: { north: [1, 2, 2, 3, 1], south: [3, 1, 1, 2, 2], nGold: 4, sGold: 4, nFish: 3, sFish: 3, nSpice: 3, sSpice: 3, sea: 1, nNums: [2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 5, 6, 9], sNums: [2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 4, 8, 10] },
  },
};
for (const [way, sizes] of Object.entries(NEW_SETS)) SETS[way] = { small: { ...SETS.lairs.small, ...sizes.small }, large: { ...SETS.lairs.large, ...sizes.large } };
// the boards join the seafaring ones' tables, so the shape code builds them (their goods and numbers are dealt here, not there)
for (const way of Object.keys(SCEN)) {
  SEA_MAPS[way] = { goal: SCEN[way].goal, bonus: 0, opening: "home" };
  for (const size of ["small", "large"]) {
    SEA_MAPS[way][size] = AREA_R[way] ? { radius: AREA_R[way][size], rows: stationRows(way, size) } : { radius: way === "lairs" ? (size === "small" ? 5 : 6) : size === "small" ? 4 : 5, rows: (way === "lairs" ? LAIRS_ROWS : ROWS)[size] };
    const L = size === "small" ? LAYOUTS.base : LAYOUTS.big;
    LAYOUTS[`sea-${way}-${size}`] = { radius: SEA_MAPS[way][size].radius, deck: L.deck, bank: L.bank, ports: [], sea: true };
  }
}

/** What an area of a scenario holds beyond what it shows: the counts of land, gold fields (lairs), sea, fishing grounds and spice fields (a: 0 north, 1 south). */
export const areaMix = (name, seats, a) => {
  const set = SETS[name][seats > 4 ? "large" : "small"], land = (a ? set.south : set.north).reduce((n, v) => n + v, 0);
  return { land, gold: (a ? set.sGold : set.nGold) ?? set.gold, sea: set.sea, fish: (a ? set.sFish : set.nFish) ?? 0, spice: (a ? set.sSpice : set.nSpice) ?? 0 };
};
export const exploreOn = (o) => o.style === "classic" && Object.hasOwn(SCEN, o.explore);
/** The scenario a position plays. */
export const scenOf = (p) => SCEN[p.ex.name];

// ---- the board's places -------------------------------------------------------------------------------------------------------
const adjOf = new Map();
/** For each edge, the edges that share a corner with it. */
function adj(sh) {
  if (!adjOf.has(sh.name)) adjOf.set(sh.name, sh.edges.map((e, n) => [...new Set(e.ends.flatMap((c) => sh.corners[c].edges))].filter((x) => x !== n)));
  return adjOf.get(sh.name);
}
/** A sea route: an edge with a sea hex (turned over, or open) on a side, or on the rim. */
export const seaRoute = (p, e) => { const h = shapeFor(p).edges[e].hexes; return h.length < 2 || h.some((i) => !p.land[i] && !p.ex.hide[i]); };
export const hiddenAt = (p, c) => shapeFor(p).corners[c].hexes.some((i) => p.ex.hide[i]);
/** An edge where a ship stops to turn hexes over: one end is a corner of a hidden hex. */
export const discovering = (p, e) => shapeFor(p).edges[e].ends.some((c) => hiddenAt(p, c));
/** A village may stand where a hex is sea, or on the rim, a harbour village's own kind of place. */
export const coastal = (p, c) => { const h = shapeFor(p).corners[c].hexes; return h.length < 3 || h.some((i) => !p.land[i] && !p.ex.hide[i]); };
/** A lair stands on a gold field until captured: nothing may be built beside it. */
export const lairOn = (p, i) => Boolean(p.ex.lair?.[i] && !p.ex.lair[i].done);
export const lairAt = (p, c) => Boolean(p.ex.lair) && shapeFor(p).corners[c].hexes.some((i) => lairOn(p, i));
/** The seat's crews on a lair, and everyone's. */
export const crewsOn = (p, i) => p.ex.lair[i].crews.reduce((n, v) => n + v, 0);
/** Crews a seat has out: in basins, in holds and on lairs (it has CREWS in all). */
export const crewsOut = (p, s) => p.built.reduce((n, o, c) => n + (o === s ? p.ex.cbasin[c] : 0), 0) + mineOf(p, s).reduce((n, sh) => n + sh.crew, 0) + p.ex.lair.reduce((n, l) => n + (l ? l.crews[s] : 0), 0) + Object.values(p.ex.spice ?? {}).reduce((n, f) => n + f.crew[s], 0);
const roadAt = (p, s, c) => shapeFor(p).corners[c].edges.some((e) => p.road[e] === s);
const openAt = (p, s, c) => p.built[c] === NONE || p.built[c] === s;
/** The hold (two places): a settler or a catch fills it, a crew or a sack takes one place each.
 *  unsure: the original's hold is read this way (it says a ship carries one settler, one catch, or up to two crews and sacks). */
export const emptyHold = (sh) => !sh.cargo && !sh.crew && !sh.fish && !sh.sack;
export const roomFor = (sh) => !sh.cargo && !sh.fish && sh.crew + (sh.sack ?? 0) < HOLD;
/** A spice field is dealt to a seat only once it has a crew there: no road beside it and no village or landing at its corners before. */
export const spiceBar = (p, s, hexes) => hexes.some((i) => { const f = p.ex.spice?.[i]; return f && !f.crew[s]; });
/** The seat's fields by gift: those where it has a crew. */
export const giftsOf = (p, s, kind) => Object.values(p.ex.spice ?? {}).filter((f) => f.kind === kind && f.crew[s] > 0).length;
/** The dice that chase a raider ship off for a seat: a 6, and the number of each Raider Bonus field it has a crew on. */
export const chaseDice = (p, s) => [6, ...Object.values(p.ex.spice ?? {}).filter((f) => f.kind === "bonus" && f.crew[s] > 0).map((f) => f.die)];
/** The edges beside a dock of the station (where a ship unloads a catch or sacks). */
export const dockEdges = (p) => (p.ex.docks ? [...new Set(p.ex.docks.flatMap((c) => shapeFor(p).corners[c].edges))] : []);
export const shipsAt = (p) => { const n = new Map(); for (const sh of p.ex.ships) n.set(sh.at, (n.get(sh.at) ?? 0) + 1); return n; };
export const pipsAt = (p, c) => shapeFor(p).corners[c].hexes.reduce((n, i) => n + (p.land[i] ? WAYS[p.num[i]] : 0), 0);
export const mineOf = (p, s) => p.ex.ships.filter((sh) => sh.owner === s);
/** Settlers a seat has on the board: in its basins and holds. */
export const settlersOut = (p, s) => p.built.reduce((n, o, c) => n + (o === s ? p.ex.basin[c] : 0), 0) + mineOf(p, s).reduce((n, sh) => n + sh.cargo, 0);

/** Where a seat may lay a road: a free edge beside land and no hidden hex, from its own building, or its own road past no rival's. */
export function roadSpots(p, s) {
  const sh = shapeFor(p), out = [];
  sh.edges.forEach((e, n) => {
    if (p.road[n] !== NONE || !e.hexes.some((i) => p.land[i]) || e.hexes.some((i) => p.ex.hide[i] || lairOn(p, i)) || spiceBar(p, s, e.hexes)) return;
    if (e.ends.some((c) => p.built[c] === s || (openAt(p, s, c) && roadAt(p, s, c)))) out.push(n);
  });
  return out;
}
/** Where a seat may put a village by road: land corners its roads reach, with room, and no hidden hex beside. (Roads cannot cross the sea, so
 *  the first village in an unexplored area can only come by a settler ship.) */
export function villageSpots(p, s) {
  const sh = shapeFor(p), out = [];
  for (let c = 0; c < p.built.length; c++) if (roomAt(p, c) && roadAt(p, s, c) && sh.corners[c].hexes.some((i) => p.land[i]) && !hiddenAt(p, c) && !lairAt(p, c) && !spiceBar(p, s, sh.corners[c].hexes)) out.push(c);
  return out;
}
/** Where a settler may land from a ship: a land corner with room, and no hidden hex beside it. */
export const landingAt = (p, c, s) => roomAt(p, c) && !hiddenAt(p, c) && !lairAt(p, c) && shapeFor(p).corners[c].hexes.some((i) => p.land[i]) && (s === undefined || !spiceBar(p, s, shapeFor(p).corners[c].hexes));
/** Where a seat may put a ship: a free sea route beside one of its harbour villages and no hidden hex, with room (two ships to an edge). */
export function shipSpots(p, s) {
  const sh = shapeFor(p), n = shipsAt(p), out = [];
  sh.edges.forEach((e, k) => { if ((n.get(k) ?? 0) < 2 && seaRoute(p, k) && !e.hexes.some((i) => p.ex.hide[i]) && e.ends.some((c) => p.built[c] === s && p.city[c])) out.push(k); });
  return out;
}
/** The routes where a seat's ship pays tribute: the sea routes of a hex held by another seat's raider ship. */
export function tollEdges(p, s) {
  const r = p.ex.raider;
  return r && r.owner !== s ? new Set(shapeFor(p).hexEdges[r.at]) : new Set();
}
/** Where a ship may go this turn: edges within its movement, over full edges (it may not stop on one) but not past an edge where it turns
 *  hexes over: it stops there, and cannot go on to an edge that is full. A move onto, along or off the routes of a rival's raider hex
 *  costs 1 gold (once for the ship that turn): such a way is listed with toll 1, beside a free one when the free one is longer. */
export function reach(p, ship) {
  const sh = shapeFor(p), near = adj(sh), count = shipsAt(p), tolls = tollEdges(p, ship.owner), gold = p.ex.gold[ship.owner], start = ship.paid ? 1 : 0;
  const key = (e, f) => e * 2 + f, dist = new Map([[key(ship.at, start), 0]]), queue = [[ship.at, start]], found = [];
  for (let k = 0; k < queue.length; k++) {
    const [e, f] = queue[k], d = dist.get(key(e, f));
    if (d >= ship.mp || (e !== ship.at && discovering(p, e))) continue;
    for (const n of near[e]) {
      if (!seaRoute(p, n)) continue;
      const pay = !f && (tolls.has(e) || tolls.has(n)), g = f || pay ? 1 : 0;
      if (pay && gold < 1) continue;
      if (dist.has(key(n, g))) continue;
      const full = (count.get(n) ?? 0) >= 2;
      if (full && discovering(p, n)) continue;
      dist.set(key(n, g), d + 1); queue.push([n, g]);
      if (!full && n !== ship.at) found.push({ to: n, cost: d + 1, toll: g && !start ? 1 : 0 });
    }
  }
  const free = new Map();
  for (const r of found) if (!r.toll && !free.has(r.to)) free.set(r.to, r.cost);
  return found.filter((r) => !r.toll || !free.has(r.to) || free.get(r.to) > r.cost);
}
/** Edge distances over sea routes from a set of edges (a multi-source search). */
export function seaDist(p, from) {
  const near = adj(shapeFor(p)), dist = new Map(from.map((e) => [e, 0])), queue = [...from];
  for (let k = 0; k < queue.length; k++) for (const n of near[queue[k]]) if (!dist.has(n) && seaRoute(p, n)) { dist.set(n, dist.get(queue[k]) + 1); queue.push(n); }
  return dist;
}
const harbourAt = (p, s, ship) => shapeFor(p).edges[ship.at].ends.filter((c) => p.built[c] === s && p.city[c]);

/** A new ship: a settler (cargo), a catch (fish), or up to two crews and sacks (crew, sack) in its hold, and what it has done this turn. */
const newShip = (p, owner, at, cargo = 0) => ({ id: p.ex.nextId++, owner, at, cargo, crew: 0, fish: 0, sack: 0, mp: MOVE, boost: 0, done: 0, paid: 0, moved: 0, chased: 0 });
// ---- the first position -------------------------------------------------------------------------------------------------------
export function setupExplore(o, dice) {
  const name = o.explore, sc = SCEN[name], seats = o.seats, layout = seaName(name, seats), L = LAYOUTS[layout], sh = shapeOf(layout), sb = seaBoard(layout), set = SETS[name][seats > 4 ? "large" : "small"];
  const n = sh.cells.length, zero = () => [0, 0, 0, 0, 0], duo = seats === 2, made = seats + (duo ? 2 : 0);
  const land = Array(n).fill(0), hide = Array(n).fill(0), area = Array(n).fill(0), good = Array(n).fill(NONE), num = Array(n).fill(0);
  const order = sh.cells.map((_, i) => i).filter((i) => sb.letter[i] === "h").sort((a, b) => sh.cells[a][1] - sh.cells[b][1] || sh.cells[a][0] - sh.cells[b][0]);
  if (order.length !== set.goods.length) throw new Error(`${layout}: ${order.length} island hexes`);
  order.forEach((i, k) => { land[i] = 1; good[i] = set.goods[k]; num[i] = set.nums[k]; });
  sh.cells.forEach(([, r], i) => { if (sb.letter[i] === "f") { hide[i] = 1; area[i] = r < 0 ? 1 : 2; } });
  const stack = (counts, gold, fish, spice) => dice.shuffle([...counts.flatMap((k, g) => Array(k).fill(g)), ...Array(gold).fill(GOLD), ...Array(set.sea).fill(SEA), ...Array(fish).fill(FISH), ...Array(spice).fill(SPICE)]);
  const tiles = [stack(set.north, set.nGold ?? set.gold, set.nFish ?? 0, set.nSpice ?? 0), stack(set.south, set.sGold ?? set.gold, set.sFish ?? 0, set.sSpice ?? 0)];
  for (const a of [0, 1]) if (sc.station && tiles[a].length !== area.filter((v) => v === a + 1).length) throw new Error(`${layout}: area ${a + 1} has ${area.filter((v) => v === a + 1).length} hexes for ${tiles[a].length} tiles`);
  const faces = dice.shuffle([1, 2, 3, 4, 5, 6]), nF = set.nFish ?? 0, first = dice.below(seats), each = (f) => Array.from({ length: seats }, f);
  const p = {
    style: o.style, classic: true, corner: true, layout, seats,
    rule: { goal: sc.goal, hand: 7, limit: 40, roll: "sum", awards: false, plans: false, market: "fixed", build: seats >= 5 },
    land, good, num, port: sh.corners.map(() => NONE), quays: [], robber: NONE,
    hands: each(zero), bank: Array(5).fill(L.bank),
    built: sh.corners.map(() => NONE), city: sh.corners.map(() => 0), road: sh.edges.map(() => NONE),
    deck: [], held: each(() => []), fresh: each(() => []), vp: Array(seats).fill(0), knights: Array(seats).fill(0),
    army: NONE, longest: NONE, first, seat: first, active: first, step: 0, round: 1, rounds: 80,
    phase: "roll", opened: 0, last: NONE, then: "main", played: 0, free: 0, offers: 0, tried: [], ask: null, draft: null, builder: NONE, deal: "random", need: Array(seats).fill(0),
    roll: null, rolls: Array(13).fill(0), gained: each(zero), lit: [], over: null,
    ex: { name, hide, area, tiles, nums: [dice.shuffle([...set.nNums]), dice.shuffle([...set.sNums])], ships: [], nextId: 0, track: {}, isle: sb.letter.map((l) => (l === "h" ? 1 : 0)), marked: [], open: null, basin: sh.corners.map(() => 0), cbasin: sh.corners.map(() => 0), lair: Array(n).fill(null), raider: null, back: null, gold: Array(seats).fill(2), bought: 0, cur: NONE },
  };
  if (sc.station) { // the station, its two docks, the shoals' faces, the spice fields' gifts, the catches (6, 8 at five and six seats) and the sells and rolls of a turn
    const at = sb.letter.indexOf("s"), docks = [sh.hexCorners[at][1], sh.hexCorners[at][2]];
    Object.assign(p.ex, { station: at, docks, shoal: {}, spice: {}, faces: [faces.slice(0, nF), faces.slice(nF, nF + (set.sFish ?? 0))], kinds: [dice.shuffle([...SPICE_KINDS]), dice.shuffle([...SPICE_KINDS])], supply: seats > 4 ? HAULS_BIG : HAULS, fished: 0, sold: 0 });
  }
  if (sc.round) return openRound(p, { sh, sb, order, made, duo, seats });
  // ours: the places. A coast corner of the island touching the strait (a sea row beside the island's rows) is a place for a harbour
  // village; they are taken in order round the coast (the top from left to right, then the bottom from right to left) and spread evenly,
  // none beside another. Seat j takes the j-th; at two seats the neutral colours take the ones between. A village goes at the nearest corner
  // with three land hexes round it, a road from it toward the harbour village, and a settler ship on a sea route at the harbour village.
  const at = (c) => { const [i, k] = sh.corners[c].at, [q, r] = sh.cells[i]; return [2 * q + r + CORNER[k][0], 3 * r + CORNER[k][1]]; };
  const mid = order.reduce((t, i) => t + 3 * sh.cells[i][1], 0), top = (c) => at(c)[1] * order.length < mid;
  const cand = sh.corners.map((_, c) => c).filter((c) => sh.corners[c].hexes.some((i) => land[i]) && sh.corners[c].hexes.some((i) => Math.abs(sh.cells[i][1]) === 2 && sb.letter[i] === "~"));
  cand.sort((a, b) => (top(a) === top(b) ? (top(a) ? 1 : -1) * (at(a)[0] - at(b)[0]) || at(a)[1] - at(b)[1] || a - b : top(a) ? -1 : 1));
  const spots = [];
  for (let j = 0; j < made; j++) {
    const t = Math.floor(((2 * j + 1) * cand.length) / (2 * made));
    for (let k = 0; k < cand.length; k++) { const c = cand[(t + k) % cand.length]; if (!spots.includes(c) && sh.corners[c].near.every((x) => !spots.includes(x))) { spots.push(c); break; } }
  }
  if (spots.length < made) throw new Error(`${layout}: ${spots.length} places for harbour villages`);
  const placed = Array.from({ length: made }, (_, s) => spots[duo ? [0, 2, 1, 3][s] : s]), dealt = dice.shuffle([...placed.slice(0, seats)]);
  const home = [...dealt, ...placed.slice(seats)]; // the seats' (and neutrals') harbour villages; the seats' places are dealt at random, as colours are chosen in the original
  // (its first scenario fixes the places, with no setup round, so the turn-order spread at three seats, about 44/32/23, is its own: ruling 199)
  home.forEach((c, s) => { p.built[c] = s; p.city[c] = 1; });
  const dist2 = (a, b) => (at(a)[0] - at(b)[0]) ** 2 + (at(a)[1] - at(b)[1]) ** 2;
  home.forEach((hc, s) => {
    const full = (c) => roomAt(p, c) && sh.corners[c].hexes.filter((i) => land[i]).length === 3, some = (c) => roomAt(p, c) && sh.corners[c].hexes.filter((i) => land[i]).length >= 2;
    let pool = sh.corners.map((_, c) => c).filter(full);
    if (!pool.length) pool = sh.corners.map((_, c) => c).filter(some);
    const vc = pool.reduce((a, b) => (a === undefined || dist2(b, hc) < dist2(a, hc) || (dist2(b, hc) === dist2(a, hc) && pipsAt(p, b) > pipsAt(p, a)) ? b : a), undefined);
    p.built[vc] = s;
    const ways = sh.corners[vc].edges.filter((e) => p.road[e] === NONE && sh.edges[e].hexes.some((i) => land[i]) && !sh.edges[e].hexes.some((i) => hide[i]));
    const other = (e) => sh.edges[e].ends.find((c) => c !== vc);
    p.road[ways.reduce((a, b) => (a === undefined || dist2(other(b), hc) < dist2(other(a), hc) ? b : a), undefined)] = s;
    if (s < seats) {
      for (const i of sh.corners[vc].hexes) if (land[i] && p.bank[good[i]] > 0) { p.hands[s][good[i]]++; p.bank[good[i]]--; }
      const calm = sh.corners[hc].edges.filter((e) => seaRoute(p, e) && !sh.edges[e].hexes.some((i) => hide[i]) && !sh.edges[e].ends.some((c) => sh.corners[c].hexes.some((i) => hide[i])));
      const lane = calm.length ? calm : sh.corners[hc].edges.filter((e) => seaRoute(p, e));
      p.ex.ships.push(newShip(p, s, lane[0], 1));
    }
  });
  return p;
}

/** ours: the lairs' free setup round (the forward-and-back one): the harbour villages go on marked coast places in turn order (a marked place
 *  is a coast corner of the island on the strait's side), then a village anywhere in reverse order (its starting goods from the hexes
 *  round it), then each seat in turn order lays a road from its village and puts a settler ship at its harbour village. The two-seat game's
 *  neutral colours put a harbour village and a village each, placed by the seats in turn.
 *  unsure: the neutral colours' pieces come after the seats' harbour villages and before their villages; a neutral village gets no road. */
function openRound(p, { sh, sb, made, duo, seats }) {
  const x = p.ex, first = p.first, seatAt = (j) => (first + j) % seats, steps = [];
  x.marked = sh.corners.map((_, c) => c).filter((c) => sh.corners[c].hexes.some((i) => sb.letter[i] === "h") && sh.corners[c].hexes.some((i) => Math.abs(sh.cells[i][1]) === 2 && sb.letter[i] === "~"));
  p.tvp = Array(seats).fill(0);
  for (const key of SCEN[x.name].tracks) x.track[key] = { at: Array(seats).fill(0), stamp: Array(seats).fill(0), n: 0, card: NONE };
  for (let j = 0; j < seats; j++) steps.push({ kind: "home", seat: seatAt(j), owner: seatAt(j) });
  if (duo) { for (let j = 0; j < 2; j++) steps.push({ kind: "home", seat: seatAt(j), owner: seats + j }); for (let j = 0; j < 2; j++) steps.push({ kind: "camp", seat: seatAt(j), owner: seats + j }); }
  for (let j = seats - 1; j >= 0; j--) steps.push({ kind: "camp", seat: seatAt(j), owner: seatAt(j) });
  for (let j = 0; j < seats; j++) { steps.push({ kind: "road", seat: seatAt(j), owner: seatAt(j) }); steps.push({ kind: "dock", seat: seatAt(j), owner: seatAt(j) }); }
  x.open = { steps, k: 0 };
  p.phase = "open"; p.seat = steps[0].seat;
  return p;
}
/** What the free setup round asks of the seat now: its step (a harbour village, a village, a road or a settler ship) and the places for it. */
export function openMoves(p) {
  const st = p.ex.open.steps[p.ex.open.k], s = st.owner, sh = shapeFor(p);
  if (st.kind === "home") {
    const free = (c) => roomAt(p, c) && !hiddenAt(p, c) && !lairAt(p, c) && sh.corners[c].hexes.some((i) => p.land[i]);
    let list = p.ex.marked.filter(free);
    if (!list.length) list = sh.corners.map((_, c) => c).filter((c) => free(c) && coastal(p, c)); // unsure: with no marked place left, any coast place
    return list.map((at) => ({ do: "xhome", at }));
  }
  if (st.kind === "camp") return sh.corners.map((_, c) => c).filter((c) => roomAt(p, c) && !hiddenAt(p, c) && sh.corners[c].hexes.some((i) => p.land[i])).map((at) => ({ do: "xcamp", at })); // unsure: a village anywhere, near a harbour village or not
  if (st.kind === "road") return roadSpots(p, s).filter((e) => sh.edges[e].ends.some((c) => p.built[c] === s && !p.city[c])).map((at) => ({ do: "road", at }));
  return shipSpots(p, s).map((at) => ({ do: "xdock", at }));
}
// ---- the moves ----------------------------------------------------------------------------------------------------------------
const canPay = inner.canPay;
const same = (a, b) => a.every((v, g) => v === b[g]);
/** What a seat may build: in its main step, or in the building step between turns (five and six seats). */
function buildMoves(p, s, out) {
  const h = p.hands[s], left = piecesLeft(p, s), x = p.ex;
  if (left.road > 0 && canPay(h, PRICE.road)) for (const at of roadSpots(p, s)) out.push({ do: "road", at });
  if (left.settlement > 0 && canPay(h, PRICE.settlement)) for (const at of villageSpots(p, s)) out.push({ do: "settlement", at });
  if (left.city > 0 && canPay(h, HARBOUR)) p.built.forEach((o, at) => { if (o === s && !p.city[at] && coastal(p, at)) out.push({ do: "xharbour", at }); });
  if (canPay(h, PRICE.ship)) {
    const mine = mineOf(p, s), spots = shipSpots(p, s);
    for (const at of spots) { if (mine.length < SHIPS) out.push({ do: "xship", at }); else for (const sh of mine) out.push({ do: "xship", at, off: sh.id }); } // all out: one taken off (its cargo lost) goes back to the supply
  }
  if (canPay(h, PRICE.settlement) && settlersOut(p, s) < SETTLERS) { // a settler: the village's price, into an empty basin or an empty hold beside a harbour village
    p.built.forEach((o, at) => { if (o === s && p.city[at] && !x.basin[at] && !x.cbasin[at]) out.push({ do: "xsettler", at }); });
    for (const sh of mineOf(p, s)) if (emptyHold(sh) && harbourAt(p, s, sh).length) out.push({ do: "xsettler", ship: sh.id });
  }
  if (scenOf(p).crews && canPay(h, CREW) && crewsOut(p, s) < CREWS) { // a crew: a Stone and a Wool, into a basin or a hold (two to one) with no settler in it
    p.built.forEach((o, at) => { if (o === s && p.city[at] && !x.basin[at] && x.cbasin[at] < HOLD) out.push({ do: "xcrew", at }); });
    for (const sh of mineOf(p, s)) if (roomFor(sh) && harbourAt(p, s, sh).length) out.push({ do: "xcrew", ship: sh.id });
  }
  return out;
}
/** Loading, unloading and landing, which cost nothing: a settler in a basin beside an empty ship goes aboard (and back), a settler ship lands a village. */
function portMoves(p, s, out) {
  const left = piecesLeft(p, s), sh = shapeFor(p);
  for (const ship of mineOf(p, s)) {
    const here = harbourAt(p, s, ship);
    if (emptyHold(ship) && here.some((c) => p.ex.basin[c])) out.push({ do: "xload", ship: ship.id });
    if (ship.cargo && here.some((c) => !p.ex.basin[c] && !p.ex.cbasin[c])) out.push({ do: "xunload", ship: ship.id });
    if (scenOf(p).crews) for (const c of here) { // crews: aboard one at a time, off again, or the hold and the basin swap (transshipping)
      const bc = p.ex.cbasin[c], bs = p.ex.basin[c];
      if (roomFor(ship) && bc) out.push({ do: "xcload", ship: ship.id, at: c });
      if (ship.crew && !bs && bc < HOLD) out.push({ do: "xcunload", ship: ship.id, at: c });
      if (!ship.fish && !ship.sack && (ship.cargo || ship.crew) && (bs || bc) && (ship.cargo !== bs || ship.crew !== bc)) out.push({ do: "xtrans", ship: ship.id, at: c });
    }
    if ((ship.fish || ship.sack) && sh.edges[ship.at].ends.some((c) => p.ex.docks?.includes(c))) out.push({ do: "xdeliver", ship: ship.id }); // a catch or sacks, unloaded at a dock
    if (ship.cargo && left.settlement > 0) for (const c of sh.edges[ship.at].ends) if (landingAt(p, c, s)) out.push({ do: "xland", ship: ship.id, at: c });
  }
  return out;
}
/** A ship's crews at sea (the sailing step only, before it moves, or after: it needs only to be beside the hex): a crew on a lair, a crew picked
 *  up from a captured lair's hex, and chasing off a rival's raider ship (a die of 6, once for a ship that has not moved or chased). */
function crewMoves(p, s, ship) {
  const sh = shapeFor(p), x = p.ex, out = [], ends = sh.edges[ship.at].ends, hexes = [...new Set(ends.flatMap((c) => sh.corners[c].hexes))];
  if (!scenOf(p).crews) return out;
  for (const i of hexes) {
    const l = x.lair[i];
    if (!l) continue;
    if (!l.done && ship.crew > 0 && crewsOn(p, i) < LAIR_CREWS) out.push({ do: "xlair", ship: ship.id, at: i });
    if (l.done && l.crews[s] > 0 && roomFor(ship)) out.push({ do: "xtake", ship: ship.id, at: i });
  }
  for (const i of hexes) { // the fishing grounds and spice fields: a catch into an empty hold; a crew traded for a sack (one crew a seat on a field)
    const g = x.shoal?.[i], f = x.spice?.[i];
    if (g?.catch && emptyHold(ship)) out.push({ do: "xcatch", ship: ship.id, at: i });
    if (f && ship.crew > 0 && f.sacks > 0 && !f.crew[s]) out.push({ do: "xspice", ship: ship.id, at: i });
  }
  const r = x.raider;
  if (r && r.owner !== s && !ship.moved && !ship.chased && hexes.includes(r.at)) out.push({ do: "xchase", ship: ship.id });
  return out;
}
function sailMoves(p, s) {
  const h = p.hands[s], x = p.ex, out = [{ do: "end" }];
  if (x.cur !== NONE) out.push({ do: "xstop" });
  else if (canFish(p)) out.push({ do: "xfish" });
  for (const ship of mineOf(p, s)) {
    if (ship.done || (x.cur !== NONE && ship.id !== x.cur)) continue;
    if (ship.mp > 0) for (const r of reach(p, ship)) out.push({ do: "xmove", ship: ship.id, to: r.to, cost: r.cost, ...(r.toll ? { toll: 1 } : {}) });
    if (!ship.boost && h[4] >= 1) out.push({ do: "xwool", ship: ship.id });
    if (x.cur === NONE) for (const m of crewMoves(p, s, ship)) out.push(m);
  }
  return portMoves(p, s, out);
}
/** Whether a seat may roll for a catch: once a turn, between ships' moves, with a fishing ground turned over that has no catch and no raider ship,
 *  and a catch left in the supply. unsure: the roll is offered only when some face could place a catch (the original lets one roll in any case). */
const freeShoals = (p) => Object.entries(p.ex.shoal ?? {}).filter(([i, g]) => !g.catch && !(p.ex.raider && p.ex.raider.at === Number(i))).map(([i]) => Number(i));
const canFish = (p) => Boolean(scenOf(p).fish) && !p.ex.fished && p.ex.supply > 0 && freeShoals(p).length > 0;
/** Where the raider ship may be placed: a sea hex turned face up, not on the board's frame, not beside the start island, and not where the placing
 *  seat's own raider already stands; with a rival's ship on its routes, from whom to take. */
function raidMoves(p) {
  const s = p.seat, sh = shapeFor(p), x = p.ex, out = [], R = sh.radius;
  sh.cells.forEach(([q, r], i) => {
    if (p.land[i] || x.hide[i] || Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) >= R || sh.near[i].some((n) => x.isle[n]) || (x.raider && x.raider.owner === s && x.raider.at === i)) return;
    const on = new Set(sh.hexEdges[i]), who = [...new Set(x.ships.filter((k) => k.owner !== s && on.has(k.at)).map((k) => k.owner))];
    if (who.length) for (const from of who) out.push({ do: "xraid", at: i, from }); else out.push({ do: "xraid", at: i });
  });
  return out;
}
/** Whether a 7 (or a chase) can place the raider ship at all. */
const canRaid = (p) => Boolean(scenOf(p).raider) && raidMoves(p).length > 0;
export function exploreMoves(p) {
  const s = p.seat, h = p.hands[s], x = p.ex;
  if (p.phase === "discard") return h.flatMap((v, good) => (v > 0 ? [{ do: "discard", good }] : []));
  if (p.phase === "roll") return [{ do: "roll" }];
  if (p.phase === "answer") { // the one asked takes it, turns it down, or drafts other terms and sends them back
    const a = p.ask, mine = sideOf(a, s), list = canPay(h, mine.give) ? [{ do: "accept" }, { do: "refuse" }] : [{ do: "refuse" }], d = a.draft;
    list.push(...draftMoves(p, d, h));
    if (!isEmpty(d.give) && !isEmpty(d.get) && canPay(h, d.give) && !(same(d.give, mine.give) && same(d.get, mine.get))) list.push({ do: "counter" });
    return list;
  }
  if (p.phase === "open") return openMoves(p);
  if (p.phase === "raid") return raidMoves(p);
  if (p.phase === "build") return buildMoves(p, s, [{ do: "end" }]); // building only: no trading, no gold buys, no sailing
  if (p.phase === "sail") return sailMoves(p, s); // once sailing starts: no trading and no building, but a settler may land
  const out = buildMoves(p, s, [{ do: "end" }]);
  if (mineOf(p, s).length) out.push({ do: "xsail" });
  portMoves(p, s, out);
  for (let g = 0; g < 5; g++) if (h[g] >= 3) {
    out.push({ do: "xgold", give: g });
    for (let w = 0; w < 5; w++) if (w !== g && p.bank[w] > 0) out.push({ do: "swap", give: g, get: w });
  }
  if (giftsOf(p, s, "gold") > (x.sold ?? 0)) for (let g = 0; g < 5; g++) if (h[g] > 0) out.push({ do: "xsell", good: g }); // Fast Gold: a good for 1 gold, once a field a turn
  if (x.gold[s] >= GOLD_COST && x.bought < BUYS) for (let w = 0; w < 5; w++) if (p.bank[w] > 0) out.push({ do: "xbuy", good: w });
  // unsure: trading gold with the other players (the original lets a seat) is left out; goods go for goods as in the base game
  if (h.some((v) => v > 0) || p.draft) {
    const d = p.draft || { give: [0, 0, 0, 0, 0], get: [0, 0, 0, 0, 0] };
    out.push(...draftMoves(p, d, h));
    if (!isEmpty(d.give) && !isEmpty(d.get) && canPay(h, d.give)) for (let o = 0; o < p.seats; o++) if (o !== s) out.push({ do: "offer", to: o });
  }
  return out;
}

// ---- playing a move -----------------------------------------------------------------------------------------------------------
/** A roll that is not a 7: each hex with the number gives one of its good to each village and harbour village (one, not two) on its
 *  corners, unless the bank cannot pay everyone, then nobody (unless only one is owed). A seat that gets nothing gets 1 gold. */
function harvest(p, n, events) {
  const sh = shapeFor(p), want = p.hands.map(() => [0, 0, 0, 0, 0]), hexes = [], fields = p.hands.map(() => 0);
  p.land.forEach((l, i) => {
    if (!l || p.num[i] !== n) return;
    hexes.push(i);
    if (p.good[i] === GOLD) { // a gold field with no lair on it: 2 gold to each village or harbour village on its corners
      if (lairOn(p, i)) return;
      for (const c of sh.hexCorners[i]) if (p.built[c] !== NONE && p.built[c] < p.seats) { p.ex.gold[p.built[c]] += REWARD; fields[p.built[c]] += REWARD; }
      return;
    }
    for (const c of sh.hexCorners[i]) if (p.built[c] !== NONE && p.built[c] < p.seats) want[p.built[c]][p.good[i]]++;
  });
  const got = p.hands.map(() => [0, 0, 0, 0, 0]), short = [];
  for (let g = 0; g < 5; g++) {
    const asked = want.reduce((t, w) => t + w[g], 0), who = want.flatMap((w, s) => (w[g] ? [s] : []));
    if (asked <= p.bank[g]) who.forEach((s) => { got[s][g] = want[s][g]; });
    else { if (who.length === 1) got[who[0]][g] = p.bank[g]; short.push(g); }
  }
  got.forEach((g, s) => g.forEach((v, k) => { p.hands[s][k] += v; p.gained[s][k] += v; p.bank[k] -= v; }));
  p.lit = hexes;
  events.push({ kind: "harvest", n, got, hexes, gate: NONE, ...(short.length ? { short } : {}), ...(fields.some((v) => v) ? { fields } : {}) });
  p.hands.forEach((_, s) => { if (inner.total(got[s]) === 0 && !fields[s]) { // unsure: gold from a gold field counts as getting something
    p.ex.gold[s]++; events.push({ kind: "comfort", seat: s, gold: 1 }); } });
}
/** The points of a mission track for a seat: the marker's space is worth its number, and the farthest marker holds the 1-point card. */
export const trackPoints = (p, key, s) => { const t = p.ex.track[key], st = TRACKS[key].steps; return (t.at[s] > 0 ? st[t.at[s] - 1] : 0) + (t.card === s ? 1 : 0); };
function syncPoints(p) {
  for (const key of Object.keys(p.ex.track)) {
    const t = p.ex.track[key];
    let best = NONE;
    for (let s = 0; s < p.seats; s++) if (t.at[s] > 0 && (best === NONE || t.at[s] > t.at[best] || (t.at[s] === t.at[best] && t.stamp[s] < t.stamp[best]))) best = s;
    t.card = best;
  }
  p.tvp = Array.from({ length: p.seats }, (_, s) => Object.keys(p.ex.track).reduce((n, key) => n + trackPoints(p, key, s), 0));
}
/** A seat's marker goes one space on (and stays on the last space once there). */
function advance(p, key, s, events) {
  const t = p.ex.track[key];
  t.at[s] = Math.min(t.at[s] + 1, TRACKS[key].steps.length); t.stamp[s] = ++t.n;
  syncPoints(p);
  events.push({ kind: "track", seat: s, track: key, at: t.at[s], card: t.card });
}
/** A ship turns over every hidden hex at an end of its edge: land gives its owner one of its good, taken from the area's stack with a
 *  number from the area's numbers; sea gives 2 gold. */
function discover(p, s, edge, events) {
  const sh = shapeFor(p), x = p.ex;
  for (const c of sh.edges[edge].ends) for (const i of sh.corners[c].hexes) {
    if (!x.hide[i]) continue;
    x.hide[i] = 0;
    const a = x.area[i] - 1, tile = x.tiles[a].pop();
    if (tile === undefined || tile === SEA) { x.gold[s] += 2; events.push({ kind: "discover", seat: s, at: i, good: NONE, gold: 2 }); continue; }
    if (tile === FISH) { // a fishing ground: a sea hex with a die face; the finder gets 2 gold
      x.shoal[i] = { face: x.faces[a].pop(), catch: 0 }; x.gold[s] += 2;
      events.push({ kind: "discover", seat: s, at: i, good: NONE, gold: 2, shoal: x.shoal[i].face });
      continue;
    }
    if (tile === SPICE) { // a spice field: land with no number and a gift (one of each kind in an area), a sack for each seat; the finder gets 2 gold
      p.land[i] = 1; p.good[i] = NONE; p.num[i] = 0;
      x.spice[i] = { kind: x.kinds[a].pop(), die: a === 0 ? 5 : 4, sacks: p.seats, crew: Array(p.seats).fill(0) }; x.gold[s] += 2;
      events.push({ kind: "discover", seat: s, at: i, good: NONE, gold: 2, spice: x.spice[i].kind });
      continue;
    }
    p.land[i] = 1; p.good[i] = tile; p.num[i] = x.nums[a].pop() ?? 0;
    if (tile === GOLD) { // a gold field with a lair on it, until three crews take it; the finder gets 2 gold
      x.lair[i] = { crews: Array(p.seats).fill(0), done: 0 }; x.gold[s] += 2;
      events.push({ kind: "discover", seat: s, at: i, good: GOLD, num: p.num[i], gold: 2, lair: true });
      continue;
    }
    let got = NONE;
    if (p.bank[tile] > 0) { p.hands[s][tile]++; p.bank[tile]--; got = tile; }
    events.push({ kind: "discover", seat: s, at: i, good: tile, num: p.num[i], got });
  }
}
/** A ship with nothing left to move (and no Wool to buy more) is done for the turn. */
function tidy(p, s, ship) {
  if (ship.mp <= 0 && (ship.boost || p.hands[s][4] < 1)) { ship.done = 1; if (p.ex.cur === ship.id) p.ex.cur = NONE; }
}
/** After a 7 (and the discards) the raider ship goes to a sea hex, where the game has one; then play goes on in the step it came from. */
function afterSeven(p, back) {
  if (canRaid(p)) { p.phase = "raid"; p.back = back; } else p.phase = back;
}
/** The capture of a lair with three crews on it, settled when a turn ends: every seat with crews there gets 2 gold and a space on the track;
 *  the crews roll a die each (plus the crews they have there) for the hero, who gets one more space and loses one crew to the supply.
 *  unsure: ties in the hero roll go to the seat with more crews there, then roll again; the crews left stay on the hex until fetched. */
function capture(p, i, events, dice) {
  const x = p.ex, l = x.lair[i], who = [];
  for (let k = 0; k < p.seats; k++) { const o = (p.active + k) % p.seats; if (l.crews[o] > 0) who.push(o); }
  l.done = 1;
  for (const o of who) { x.gold[o] += REWARD; advance(p, "lairs", o, events); }
  let hero = who[0], rolls = [];
  if (who.length > 1) {
    let pool = who;
    for (let k = 0; k < 20 && pool.length > 1; k++) {
      const r = pool.map((o) => dice.die() + l.crews[o]), top = Math.max(...r);
      rolls = pool.map((o, j) => ({ seat: o, die: r[j] }));
      pool = pool.filter((o, j) => r[j] === top);
      if (pool.length > 1) { const most = Math.max(...pool.map((o) => l.crews[o])); pool = pool.filter((o) => l.crews[o] === most); }
    }
    hero = pool[0];
  }
  advance(p, "lairs", hero, events); l.crews[hero]--;
  events.push({ kind: "capture", at: i, seats: who, hero, rolls });
}
/** A move of the free setup round: the piece goes down at no price; the villages' starting goods come from the hexes round them. */
function openApply(before, m) {
  const p = structuredClone(before), x = p.ex, st = x.open.steps[x.open.k], o = st.owner, events = [], sh = shapeFor(p);
  if (!openMoves(before).some((v) => v.do === m.do && v.at === m.at)) throw new Error(`no such move: ${m.do}`);
  if (m.do === "xhome") { p.built[m.at] = o; p.city[m.at] = 1; events.push({ kind: "harbour", seat: o, at: m.at, free: true }); }
  else if (m.do === "xcamp") {
    p.built[m.at] = o; events.push({ kind: "settlement", seat: o, at: m.at, free: true });
    if (o < p.seats) for (const i of sh.corners[m.at].hexes) if (p.land[i] && p.good[i] !== GOLD && p.bank[p.good[i]] > 0) { p.hands[o][p.good[i]]++; p.bank[p.good[i]]--; }
  } else if (m.do === "road") { p.road[m.at] = o; events.push({ kind: "road", seat: o, at: m.at, free: true }); }
  else { x.ships.push(newShip(p, o, m.at, 1)); events.push({ kind: "ship", seat: o, at: m.at, free: true }); }
  if (++x.open.k < x.open.steps.length) p.seat = x.open.steps[x.open.k].seat;
  else { x.open = null; p.seat = p.active = p.first; p.step = 0; inner.start(p, events); }
  return { position: p, events };
}
export function exploreApply(before, m, dice) {
  if (["put", "less", "clear", "offer", "counter", "accept", "refuse"].includes(m.do)) return cornerApply(before, m, dice);
  if (before.phase === "open") return openApply(before, m);
  const p = structuredClone(before), s = p.seat, x = p.ex, events = [], shipOf = () => x.ships.find((sh) => sh.id === m.ship), shipOf2 = (id) => x.ships.find((sh) => sh.id === id);
  switch (m.do) {
    case "roll": {
      const a = dice.die(), b = dice.die(), n = a + b;
      p.roll = [a, b]; p.rolls[n]++;
      events.push({ kind: "roll", seat: s, dice: [a, b], n, raid: n === 7 });
      if (n !== 7) { harvest(p, n, events); p.phase = "main"; break; }
      p.lit = []; // a 7: hands of more than seven lose half, rounded down, and nothing else happens
      p.need = p.hands.map((h) => (inner.total(h) > p.rule.hand ? Math.floor(inner.total(h) / 2) : 0));
      if (p.need.some((v) => v > 0)) { events.push({ kind: "spoils", lose: [...p.need] }); p.phase = "discard"; p.seat = inner.nextNeed(p, s); } else afterSeven(p, "main");
      break;
    }
    case "discard": {
      p.hands[s][m.good]--; p.bank[m.good]++; p.need[s]--;
      events.push({ kind: "spoil", seat: s, good: m.good, left: p.need[s] });
      const next = inner.nextNeed(p, s);
      if (next === NONE) { p.seat = p.active; afterSeven(p, "main"); } else p.seat = next;
      return { position: p, events };
    }
    case "road": inner.take(p, s, PRICE.road); p.road[m.at] = s; events.push({ kind: "road", seat: s, at: m.at }); break;
    case "settlement": inner.take(p, s, PRICE.settlement); p.built[m.at] = s; events.push({ kind: "settlement", seat: s, at: m.at }); break;
    case "xharbour": inner.take(p, s, HARBOUR); p.city[m.at] = 1; events.push({ kind: "harbour", seat: s, at: m.at }); break;
    case "xship": {
      inner.take(p, s, PRICE.ship);
      if (m.off !== undefined) { if (shipOf2(m.off)?.fish) x.supply++; x.ships = x.ships.filter((sh) => sh.id !== m.off); } // its load is lost; a catch goes back to the supply
      x.ships.push(newShip(p, s, m.at, 0)); // a ship built this turn may sail
      events.push({ kind: "ship", seat: s, at: m.at, ...(m.off !== undefined ? { off: m.off } : {}) });
      break;
    }
    case "xsettler": {
      inner.take(p, s, PRICE.settlement);
      if (m.ship !== undefined) shipOf().cargo = 1; else x.basin[m.at] = 1;
      events.push({ kind: "settler", seat: s, ...(m.ship !== undefined ? { ship: m.ship } : { at: m.at }) });
      break;
    }
    case "xcrew": {
      inner.take(p, s, CREW);
      if (m.ship !== undefined) shipOf().crew++; else x.cbasin[m.at]++;
      events.push({ kind: "crew", seat: s, ...(m.ship !== undefined ? { ship: m.ship } : { at: m.at }) });
      break;
    }
    case "xcload": shipOf().crew++; x.cbasin[m.at]--; events.push({ kind: "cload", seat: s, ship: m.ship, at: m.at }); break;
    case "xcunload": shipOf().crew--; x.cbasin[m.at]++; events.push({ kind: "cunload", seat: s, ship: m.ship, at: m.at }); break;
    case "xtrans": {
      const ship = shipOf(), c = m.at, a = [ship.cargo, ship.crew], b = [x.basin[c], x.cbasin[c]];
      [ship.cargo, ship.crew] = b; [x.basin[c], x.cbasin[c]] = a;
      events.push({ kind: "trans", seat: s, ship: m.ship, at: c });
      break;
    }
    case "xlair": shipOf().crew--; x.lair[m.at].crews[s]++; events.push({ kind: "lair", seat: s, ship: m.ship, at: m.at, crews: crewsOn(p, m.at) }); break;
    case "xtake": shipOf().crew++; x.lair[m.at].crews[s]--; events.push({ kind: "fetch", seat: s, ship: m.ship, at: m.at }); break;
    case "xfish": { // the roll for a catch: the shoal with the face (if turned over and free) gets one from the supply
      const die = dice.die(), at = freeShoals(p).find((i) => x.shoal[i].face === die);
      x.fished = 1;
      if (at !== undefined) { x.shoal[at].catch = 1; x.supply--; }
      events.push({ kind: "fishroll", seat: s, die, ...(at !== undefined ? { at } : {}) });
      break;
    }
    case "xcatch": { const ship = shipOf(); x.shoal[m.at].catch = 0; ship.fish = 1; events.push({ kind: "catch", seat: s, ship: ship.id, at: m.at }); break; }
    case "xspice": {
      const ship = shipOf(), f = x.spice[m.at];
      ship.crew--; ship.sack++; f.crew[s] = 1; f.sacks--;
      if (f.kind === "swift") for (const k of mineOf(p, s)) if (!k.done) k.mp++; // Swift Voyage: a space more for each of the seat's ships, now and every turn
      events.push({ kind: "spice", seat: s, ship: ship.id, at: m.at, gift: f.kind });
      break;
    }
    case "xdeliver": {
      const ship = shipOf(), fish = ship.fish, sacks = ship.sack;
      if (fish) { x.supply++; advance(p, "fish", s, events); } // the catch goes back to the supply and the marker one space on
      for (let k = 0; k < sacks; k++) advance(p, "spices", s, events); // each sack is a space on the spice track and leaves the game
      ship.fish = 0; ship.sack = 0;
      events.push({ kind: "deliver", seat: s, ship: ship.id, fish, sacks });
      break;
    }
    case "xsell": p.hands[s][m.good]--; p.bank[m.good]++; x.gold[s]++; x.sold = (x.sold ?? 0) + 1; events.push({ kind: "sell", seat: s, good: m.good }); break;
    case "xchase": {
      const ship = shipOf(), die = dice.die(), off = chaseDice(p, s).includes(die);
      ship.chased = 1; // a ship that chased may still move as usual afterwards (the rulebook says so)
      events.push({ kind: "chase", seat: s, ship: ship.id, die, off });
      if (off) { x.raider = null; if (canRaid(p)) { p.phase = "raid"; p.back = "sail"; } } // the raider ship is chased away, and the chaser puts it down again
      break;
    }
    case "xraid": {
      x.raider = { owner: s, at: m.at };
      if (x.shoal?.[m.at]?.catch) { x.shoal[m.at].catch = 0; x.supply++; } // a raider ship on a fishing ground sends its catch back to the supply
      const ev = { kind: "raid", seat: s, at: m.at };
      if (m.from !== undefined) {
        const v = m.from, t = inner.total(p.hands[v]);
        if (t > 0) { // one good at random from the one robbed
          let k = dice.below(t), g = 0;
          for (; g < 5; g++) { if (k < p.hands[v][g]) break; k -= p.hands[v][g]; }
          p.hands[v][g]--; p.hands[s][g]++; Object.assign(ev, { from: v, got: g });
        } else if (x.gold[v] > 0) { x.gold[v]--; x.gold[s]++; Object.assign(ev, { from: v, gold: 1 }); } // nothing in hand: 1 gold
        else ev.from = v;
      }
      events.push(ev);
      p.phase = p.back; p.back = null; x.cur = NONE;
      break;
    }
    case "xgold": p.hands[s][m.give] -= 3; p.bank[m.give] += 3; x.gold[s]++; events.push({ kind: "swap", seat: s, give: m.give, get: NONE, n: 3 }); break;
    case "swap": p.hands[s][m.give] -= 3; p.bank[m.give] += 3; p.hands[s][m.get]++; p.bank[m.get]--; events.push({ kind: "swap", seat: s, give: m.give, get: m.get, n: 3 }); break;
    case "xbuy": x.gold[s] -= GOLD_COST; x.bought++; p.hands[s][m.good]++; p.bank[m.good]--; events.push({ kind: "buy", seat: s, good: m.good }); break;
    case "xsail": p.phase = "sail"; p.draft = null; x.cur = NONE; events.push({ kind: "sailing", seat: s }); break;
    case "xmove": {
      const ship = shipOf(), from = ship.at;
      ship.at = m.to; ship.mp -= m.cost; x.cur = ship.id; ship.moved = 1;
      if (m.toll) { x.gold[s]--; ship.paid = 1; } // tribute: 1 gold for the ship that moves on a rival raider hex's routes
      events.push({ kind: "sail", seat: s, ship: ship.id, from, at: m.to, cost: m.cost, ...(m.toll ? { toll: 1 } : {}) });
      if (discovering(p, m.to)) { discover(p, s, m.to, events); ship.mp = 0; ship.done = 1; x.cur = NONE; } else tidy(p, s, ship); // turning hexes over ends the move
      break;
    }
    case "xwool": { const ship = shipOf(); p.hands[s][4]--; p.bank[4]++; ship.mp += BOOST; ship.boost = 1; events.push({ kind: "wool", seat: s, ship: ship.id }); break; }
    case "xstop": { const ship = x.ships.find((sh) => sh.id === x.cur); ship.done = 1; x.cur = NONE; events.push({ kind: "stop", seat: s, ship: ship.id }); break; }
    case "xload": case "xunload": {
      const ship = shipOf(), c = harbourAt(p, s, ship).find((k) => (m.do === "xload" ? x.basin[k] : !x.basin[k] && !x.cbasin[k]));
      x.basin[c] = m.do === "xload" ? 0 : 1; ship.cargo = m.do === "xload" ? 1 : 0;
      events.push({ kind: m.do === "xload" ? "load" : "unload", seat: s, ship: ship.id, at: c });
      break;
    }
    case "xland": { // a free village; the ship and its settler go back to the supply
      x.ships = x.ships.filter((sh) => sh.id !== m.ship);
      if (x.cur === m.ship) x.cur = NONE;
      p.built[m.at] = s;
      events.push({ kind: "land", seat: s, ship: m.ship, at: m.at });
      break;
    }
    case "end": {
      events.push({ kind: "done", seat: s, ...(p.phase === "build" ? { build: true } : {}) });
      x.cur = NONE;
      if (p.phase !== "build" && scenOf(p).crews) { // three crews on a lair settle it as the turn ends
        x.lair.forEach((l, i) => { if (l && !l.done && crewsOn(p, i) >= LAIR_CREWS) capture(p, i, events, dice); });
        inner.settle(p, events);
        if (p.over) return { position: p, events };
      }
      // five and six seats: after each turn every other player in order may build, but not trade, buy with gold or sail
      if (p.rule.build && (p.phase !== "build" || p.builder < p.seats - 1)) {
        p.builder = p.phase === "build" ? p.builder + 1 : 1; p.phase = "build"; p.draft = null; p.roll = null; p.lit = [];
        p.seat = (p.active + p.builder) % p.seats;
        events.push({ kind: "building", seat: p.seat });
        return { position: p, events };
      }
      p.builder = NONE;
      if (++p.step === p.seats) {
        p.step = 0; p.round++;
        if (p.round > p.rounds) {
          const pts = Array.from({ length: p.seats }, (_, o) => cornerPoints(p, o)), most = Math.max(...pts);
          inner.finish(p, pts.flatMap((v, o) => (v === most ? [o] : [])), "had the most points at the end", events);
          return { position: p, events };
        }
      }
      p.seat = p.active = (p.first + p.step) % p.seats;
      x.bought = 0; x.fished = 0; x.sold = 0;
      for (const ship of x.ships) if (ship.owner === p.active) { ship.mp = MOVE + giftsOf(p, p.active, "swift"); ship.boost = 0; ship.done = 0; ship.paid = 0; ship.moved = 0; ship.chased = 0; }
      inner.start(p, events);
      return { position: p, events };
    }
    default: throw new Error(`no such move: ${m.do}`);
  }
  inner.settle(p, events);
  return { position: p, events };
}
