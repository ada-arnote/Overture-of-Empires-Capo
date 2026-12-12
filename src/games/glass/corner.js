// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty, Traditional (rules version 10, ruling 198; 9 added free trading, 8 was ruling 175): the settle-and-trade game as its original is played, on
// corners and edges. Nineteen land hexes in a frame of sea (thirty at five and six seats), five goods, settlements and cities on
// the corners where hexes meet and roads on the edges between them, the original's costs, piece counts, bank, card deck, awards
// and thresholds, harbours on the coast and the robber starting on the desert. Version 9 adds free trading (any goods, any
// amounts, with the player whose turn it is), the building step between turns at five and six seats, and three ways to lay the
// island: dealt at random (the two busiest numbers never side by side), our own fixed beginner island, or tiles at random with the
// numbers laid in a spiral. Version 10 drops the trade limits the original has not: offers are as many as wanted, of any size,
// and the two sides may counter back and forth. A link keeps each move as its place in the list of legal moves, so an offer is
// still recorded as steps (one good more or less on a side, then the offer); the table makes it as one offer and plays the steps.
// Version 11 adds the seafaring add-on (ruling 200), off unless chosen: ships on the sea as roads are on land, moved one a turn
// from the open end of a line of them, a pirate on the sea beside the robber, gold fields that pay the good of your choice, a
// bonus for the first village on each new island, and mist that hides land and sea until a road or ship comes beside it. Every
// rule of it is gated on p.sea, so a game without it plays exactly as version 10 did. Its boards and tiles are in sea.js.
// Version 12 adds the cities add-on (ruling 200), off unless chosen: its turn, cards, knights and raiders are in cities.js, which
// builds on this file; here are only its small hooks, each gated on p.cities (eight goods, knights that block, its points).
// Capo and Custom keep the hex-centre game in rules.js; this file holds only Traditional, and rules.js hands it the work.
import { chance, seedState } from "../../core/random.js";
import { hexBoard } from "../hex.js";
import { SEAWAYS, SEA_MAPS, numbersOf, seaBoard, seaName } from "./sea.js";

export const NONE = -1, DESERT = -1;
/** Port kinds: a good's own 2:1 harbour (0 to 4), or ANY, the 3:1 harbour. */
export const ANY = 5;
/** A gold field's good: it pays any good the owner chooses (the seafaring add-on). */
export const GOLD = 5;
/** Our five goods, as the table names them (the test skin's words: grain, ore, brick, lumber, wool). */
export const WARES = ["Grain", "Stone", "Clay", "Timber", "Wool"];
/** What each build costs, good by good: grain, ore, brick, lumber, wool. */
export const PRICE = { road: [0, 0, 1, 1, 0], settlement: [1, 0, 1, 1, 1], city: [2, 3, 0, 0, 0], card: [1, 1, 0, 0, 1], ship: [0, 0, 0, 1, 1] };
/** Each player's pieces (ships only with the seafaring add-on). */
export const PIECES = { road: 15, settlement: 5, city: 4 };
/** Seafaring (ruling 200): ships each seat has. */
export const SHIPS = 15;
/** The development cards: a knight moves the robber, two free roads, two goods from the bank, every card of one good, a point. */
export const CARDS = ["knight", "roads", "plenty", "monopoly", "point"];
/** Thresholds: largest army at 3 knights, longest road at 5 roads, a hand of more than 7 halves on a 7, 10 points to win. */
export const LIMITS = { army: 3, road: 5, hand: 7, goal: 10 };
/** How the island is laid: dealt at random, our own fixed beginner island, or tiles at random and numbers in a spiral. */
export const DEALS = ["random", "beginner", "spiral"];
/** The numbers in the order the spiral lays them, from a corner of the coast inward, the desert skipped. The base island's is the
 *  usual one; the larger island's is ours: the base order, then one more of each number. */
export const SPIRAL = {
  base: [5, 2, 6, 3, 8, 10, 9, 12, 11, 4, 8, 10, 9, 4, 5, 6, 3, 11],
  big: [5, 2, 6, 3, 8, 10, 9, 12, 11, 4, 8, 10, 9, 4, 5, 6, 3, 11, 2, 5, 4, 6, 3, 9, 8, 11, 10, 12],
};
/** The two boards: the base island for two to four seats, the larger one for five and six. Tiles are counted good by good. */
export const LAYOUTS = {
  base: { radius: 3, tiles: [4, 3, 3, 4, 4], deserts: 1, tokens: [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12], deck: { knight: 14, roads: 2, plenty: 2, monopoly: 2, point: 5 }, bank: 19, ports: [ANY, ANY, ANY, ANY, 0, 1, 2, 3, 4] },
  big: { radius: 4, tiles: [6, 5, 5, 6, 6], deserts: 2, tokens: [2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12], deck: { knight: 20, roads: 3, plenty: 3, monopoly: 3, point: 5 }, bank: 24, ports: [ANY, ANY, ANY, ANY, ANY, 0, 1, 2, 3, 4, 4] },
};
/** Ways in 36 that two dice make each number. */
export const WAYS = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1];
export const HOT = [6, 8];

/** The six corners of a hex about its middle, k = 0 at the top and on clockwise, in whole steps: across, half a hex's width
 *  (its width is 2 of them); down, a quarter of its height (its height is 4). Whole numbers keep the rules the same on every machine. */
const CORNER = [[0, -2], [1, -1], [1, 1], [0, 2], [-1, 1], [-1, -1]];
const keyOf = (x, y) => `${x},${y}`;
// the seafaring boards: each scenario's two sizes, with the base game's deck, bank and harbours for its size
for (const way of SEAWAYS) for (const size of ["small", "large"]) {
  const L = size === "small" ? LAYOUTS.base : LAYOUTS.big;
  LAYOUTS[`sea-${way}-${size}`] = { radius: SEA_MAPS[way][size].radius, deck: L.deck, bank: L.bank, ports: L.ports, sea: true };
}
const shapes = new Map();
/** Is a cell land on this board? The base island is the hexagon of 19; the larger one has rows of 3, 4, 5, 6, 5, 4 and 3. */
function dryOf(name, [q, r]) {
  if (name === "base") return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= 2;
  const L = 6 - Math.abs(r), lo = -(L + r) / 2;
  return Math.abs(r) <= 3 && q >= lo && q < lo + L;
}
/**
 * The board's places, worked out once for each layout: its cells (hexBoard), which are land, the corners where land hexes meet
 * (each with the hexes it touches, the corners one edge away, its edges, and [cell, k] to draw it by: corner k of that cell, at
 * angle 60k - 90 degrees), the edges (two corners, the hexes beside it, [cell, side]: side j runs from corner j to corner j + 1),
 * each land cell's six corners and edges, and the coast in order round the island, each edge with the sea cell beyond it.
 */
export function shapeOf(name) {
  if (shapes.has(name)) return shapes.get(name);
  const sea = Boolean(LAYOUTS[name].sea), letter = sea ? seaBoard(name).letter : null;
  const b = hexBoard(LAYOUTS[name].radius), land = b.cells.map((c, i) => (sea ? "hdig".includes(letter[i]) : dryOf(name, c))), centre = b.cells.map(([q, r]) => [2 * q + r, 3 * r]);
  const cellAt = new Map(centre.map(([x, y], i) => [keyOf(x, y), i])), corners = [], edges = [], cornerAt = new Map(), edgeAt = new Map();
  const hexCorners = b.cells.map(() => []), hexEdges = b.cells.map(() => []);
  b.cells.forEach((_, i) => {
    if (!land[i] && !sea) return; // on a seafaring board every hex is in play, sea as well as land
    const ids = CORNER.map(([dx, dy], k) => {
      const id = keyOf(centre[i][0] + dx, centre[i][1] + dy);
      if (!cornerAt.has(id)) { cornerAt.set(id, corners.length); corners.push({ hexes: [], near: [], edges: [], at: [i, k] }); }
      corners[cornerAt.get(id)].hexes.push(i);
      return cornerAt.get(id);
    });
    hexCorners[i] = ids;
    for (let j = 0; j < 6; j++) {
      const a = Math.min(ids[j], ids[(j + 1) % 6]), c = Math.max(ids[j], ids[(j + 1) % 6]), id = `${a} ${c}`;
      if (!edgeAt.has(id)) { edgeAt.set(id, edges.length); edges.push({ ends: [a, c], hexes: [], at: [i, j] }); }
      edges[edgeAt.get(id)].hexes.push(i);
      hexEdges[i].push(edgeAt.get(id));
    }
  });
  edges.forEach((e, n) => { const [a, c] = e.ends; corners[a].near.push(c); corners[c].near.push(a); corners[a].edges.push(n); corners[c].edges.push(n); });
  // the coast, walked round from its first edge: each coastal corner joins two coastal edges
  const wet = (n) => edges[n].hexes.length === 1, coast = [], first = sea ? -1 : edges.findIndex((_, n) => wet(n));
  for (let n = first, at = first < 0 ? NONE : edges[first].ends[1]; n >= 0 && !coast.some((x) => x.edge === n); ) {
    const [i, j] = edges[n].at, [ax, ay] = CORNER[j], [bx, by] = CORNER[(j + 1) % 6];
    coast.push({ edge: n, sea: cellAt.get(keyOf(centre[i][0] + ax + bx, centre[i][1] + ay + by)) ?? NONE });
    const next = corners[at].edges.find((x) => x !== n && wet(x));
    if (next === undefined) break;
    at = edges[next].ends[0] === at ? edges[next].ends[1] : edges[next].ends[0];
    n = next;
  }
  const shape = { name, radius: b.radius, cells: b.cells, near: b.near, land, corners, edges, hexCorners, hexEdges, coast, ...(sea ? { sea, letter } : {}) };
  shapes.set(name, shape);
  return shape;
}
export const layoutOf = (seats) => (seats > 4 ? "big" : "base");
export const shapeFor = (p) => shapeOf(p.layout);

const total = (h) => h.reduce((n, v) => n + v, 0);
const canPay = (h, c) => c.every((v, i) => h[i] >= v); // a cost may be shorter than a hand (the cities add-on's hands are eight wide)
const zero = () => [0, 0, 0, 0, 0];
/** Cities: goods are eight, the five and three wares made in towns (Linen, Silver, Parchment); else five. */
const width = (p) => (p.cities ? 8 : 5);
const zeroOf = (p) => Array(width(p)).fill(0);
/** Cities: the ware a town makes on each hex instead of its second good (Wool gives Linen, Stone Silver, Timber Parchment). */
export const MAKES = [NONE, 6, NONE, 7, 5];

/** The land cells in spiral order: ring by ring from the coast inward, each ring walked the same way round, starting at `start`
 *  and each inner ring beside where the last one ended. Whole numbers only: the turn is the sign of a cross product. */
export function spiralOf(sh, start) {
  const left = new Set(sh.cells.flatMap((_, i) => (sh.land[i] ? [i] : []))), out = [], X = (i) => 2 * sh.cells[i][0] + sh.cells[i][1], Y = (i) => sh.cells[i][1];
  let from = start;
  while (left.size) {
    const ring = [...left].filter((c) => sh.near[c].length < 6 || sh.near[c].some((m) => !left.has(m))), N = ring.length;
    const gx = ring.reduce((t, c) => t + X(c), 0), gy = ring.reduce((t, c) => t + Y(c), 0);
    const turn = (c, m) => (N * X(c) - gx) * (Y(m) - Y(c)) - (N * Y(c) - gy) * (X(m) - X(c));
    let c = ring.includes(from) ? from : ring.find((x) => sh.near[x].includes(from)) ?? ring[0];
    const order = [c];
    for (;;) {
      const next = sh.near[c].filter((m) => ring.includes(m) && !order.includes(m));
      if (!next.length) break;
      c = next.find((m) => turn(c, m) > 0) ?? next[0];
      order.push(c);
    }
    for (const x of ring) if (!order.includes(x)) order.push(x); // never needed on these islands; kept so the walk always finishes
    out.push(...order);
    for (const x of order) left.delete(x);
    from = order[order.length - 1];
  }
  return out;
}
/** The island, dealt from the standard counts: tiles shuffled onto the land, the 6s and 8s first on hexes none of which touch,
 *  the rest of the numbers shuffled onto the other producing hexes, the robber on a desert, the harbours spaced round the coast.
 *  The beginner island is this deal from a fixed seed, the same every game; the spiral deals the tiles and harbours so, and lays
 *  the numbers in SPIRAL order from a corner of the coast, skipping the desert (busy numbers may then touch, as they may there). */
function deal(name, dice, how = "random") {
  if (how === "beginner") return deal(name, chance(seedState(`pastorale beginner ${name}`)));
  const L = LAYOUTS[name], sh = shapeOf(name), cells = sh.cells.flatMap((_, i) => (sh.land[i] ? [i] : []));
  const tiles = dice.shuffle([...L.tiles.flatMap((n, g) => Array(n).fill(g)), ...Array(L.deserts).fill(DESERT)]), good = sh.cells.map(() => NONE), num = sh.cells.map(() => 0);
  cells.forEach((c, k) => { good[c] = tiles[k]; });
  const work = cells.filter((c) => good[c] !== DESERT), hot = L.tokens.filter((t) => HOT.includes(t)), cool = dice.shuffle(L.tokens.filter((t) => !HOT.includes(t)));
  let apart = [];
  for (let t = 0; t < 200 && apart.length < hot.length; t++) {
    const got = [];
    for (const c of dice.shuffle(work)) if (got.length < hot.length && !sh.near[c].some((m) => got.includes(m))) got.push(c);
    if (got.length > apart.length) apart = got;
  }
  for (const c of work) if (apart.length < hot.length && !apart.includes(c)) apart.push(c); // never needed on these boards; kept so a deal always finishes
  apart.forEach((c, k) => { num[c] = hot[k]; });
  work.filter((c) => !apart.includes(c)).forEach((c, k) => { num[c] = cool[k]; });
  if (how === "spiral") { // the corners of the coast are the hexes with the most sea beside them
    const sea = (c) => sh.near[c].filter((m) => !sh.land[m]).length + 6 - sh.near[c].length, most = Math.max(...cells.map(sea));
    spiralOf(sh, dice.pick(cells.filter((c) => sea(c) === most))).filter((c) => good[c] !== DESERT).forEach((c, k) => { num[c] = SPIRAL[name][k]; });
  }
  const C = sh.coast.length, kinds = dice.shuffle(L.ports), from = dice.below(C), port = sh.corners.map(() => NONE), quays = [];
  kinds.forEach((kind, k) => {
    const { edge, sea } = sh.coast[(from + Math.floor((k * C) / kinds.length)) % C];
    quays.push([edge, kind, sea]);
    for (const c of sh.edges[edge].ends) port[c] = kind;
  });
  return { land: sh.land.map((v) => (v ? 1 : 0)), good, num, port, quays, robber: cells.find((c) => good[c] === DESERT) };
}

/** A seafaring board, dealt: each pool shuffled onto its own letters, the 6s and 8s on producing hexes none of which touch, the
 *  rest of the numbers shuffled onto the others, the mist's tiles and numbers shuffled face down, the robber on a desert, the
 *  pirate off the board, and the harbours on coasts facing open sea (the home island's, or every island's where openings may be
 *  anywhere), no two at one corner or side by side. */
function dealSea(name, dice) {
  const sb = seaBoard(name), map = sb.map, sh = shapeOf(name), L = LAYOUTS[name], n = sh.cells.length;
  const good = Array(n).fill(NONE), num = Array(n).fill(0), land = Array(n).fill(0), fog = Array(n).fill(0);
  const pool = (counts) => dice.shuffle(counts.flatMap((k, g) => Array(k).fill(g)));
  const home = pool(map.home), isle = map.isle ? pool(map.isle) : [];
  sb.letter.forEach((l, i) => {
    if (l === "h") good[i] = home.pop(); else if (l === "i") good[i] = isle.pop(); else if (l === "g") good[i] = GOLD; else if (l === "d") good[i] = DESERT;
    if ("hdig".includes(l)) land[i] = 1; else if (l === "f") fog[i] = 1;
  });
  const work = sh.cells.flatMap((_, i) => (land[i] && good[i] !== DESERT ? [i] : [])), tokens = numbersOf(map.numbers);
  const hot = tokens.filter((t) => HOT.includes(t)), cool = dice.shuffle(tokens.filter((t) => !HOT.includes(t)));
  let apart = [];
  for (let t = 0; t < 200 && apart.length < hot.length; t++) {
    const got = [];
    for (const c of dice.shuffle(work)) if (got.length < hot.length && !sh.near[c].some((m) => got.includes(m))) got.push(c);
    if (got.length > apart.length) apart = got;
  }
  for (const c of work) if (apart.length < hot.length && !apart.includes(c)) apart.push(c);
  apart.forEach((c, k) => { num[c] = hot[k]; });
  work.filter((c) => !apart.includes(c)).forEach((c, k) => { num[c] = cool[k]; });
  const mist = map.mist ? { fogTiles: dice.shuffle([...pool(map.mist.land), ...Array(map.mist.gold ?? 0).fill(GOLD), ...Array(map.mist.sea).fill(NONE - 1)]), fogNums: dice.shuffle(numbersOf(map.mist.numbers)) } : { fogTiles: [], fogNums: [] };
  // harbours: a coast side with one land hex the openings may use and open sea (not mist) beyond it
  const opens = (i) => (map.opening === "home" ? "hd".includes(sb.letter[i]) : land[i] === 1);
  const coast = dice.shuffle(sh.edges.flatMap((e, k) => (e.hexes.length === 2 && e.hexes.some(opens) && e.hexes.some((i) => sb.letter[i] === "~") ? [k] : [])));
  const port = sh.corners.map(() => NONE), quays = [], used = new Set();
  for (const kind of dice.shuffle(L.ports)) {
    const k = coast.find((x) => sh.edges[x].ends.every((c) => !used.has(c) && sh.corners[c].near.every((m) => !used.has(m))));
    if (k === undefined) break;
    const e = sh.edges[k];
    quays.push([k, kind, e.hexes.find((i) => sb.letter[i] === "~")]);
    for (const c of e.ends) { port[c] = kind; used.add(c); }
  }
  return { land, good, num, port, quays, robber: sh.cells.findIndex((_, i) => good[i] === DESERT && land[i]), fog, ...mist };
}

/** The first position of a Traditional game. */
export function setupCorner(o, dice) {
  const sea = SEAWAYS.includes(o.sea) ? o.sea : null;
  const layout = sea ? seaName(sea, o.seats) : layoutOf(o.seats), L = LAYOUTS[layout], sh = shapeOf(layout), how = DEALS.includes(o.deal) ? o.deal : "random", isle = sea ? dealSea(layout, dice) : deal(layout, dice, how), first = dice.below(o.seats), seats = o.seats;
  const each = (f) => Array.from({ length: seats }, f);
  return {
    style: o.style, classic: true, corner: true, layout, seats,
    rule: { goal: sea ? SEA_MAPS[sea].goal : LIMITS.goal, hand: LIMITS.hand, limit: 40, roll: "sum", awards: true, plans: true, market: "fixed", build: seats >= 5 },
    ...isle,
    hands: each(zero), bank: Array(5).fill(L.bank),
    built: sh.corners.map(() => NONE), city: sh.corners.map(() => 0), road: sh.edges.map(() => NONE),
    deck: dice.shuffle(CARDS.flatMap((k) => Array(L.deck[k]).fill(k))), held: each(() => []), fresh: each(() => []), vp: Array(seats).fill(0), knights: Array(seats).fill(0),
    army: NONE, longest: NONE, first, seat: first, active: first, step: 0, round: 1, rounds: 40,
    phase: "open", opened: 0, last: NONE, then: "main", played: 0, free: 0, offers: 0, tried: [], ask: null, draft: null, builder: NONE, deal: how, need: Array(seats).fill(0),
    roll: null, rolls: Array(13).fill(0), gained: each(zero), lit: [], over: null,
    ...(sea ? { sea, rounds: 60, ship: sh.edges.map(() => NONE), pirate: NONE, isles: each(() => []), bonus: Array(seats).fill(0), owed: Array(seats).fill(0), goldBack: null, sailed: 0, newShips: [] } : {}),
  };
}

/** Pieces a seat has left. */
export function piecesLeft(p, s) {
  let settlement = PIECES.settlement, city = PIECES.city, road = PIECES.road;
  p.built.forEach((o, c) => { if (o === s) { if (p.city[c]) city--; else settlement--; } });
  p.road.forEach((o, e) => { if (o === s && !p.rv?.sites.includes(e)) road--; }); // the rivers' bridges are pieces of their own
  if (!p.sea) return { settlement, city, road };
  let ship = SHIPS;
  for (const o of p.ship) if (o === s) ship--;
  return { settlement, city, road, ship };
}
/** Points anyone can see: settlements, cities, the two awards, and island bonuses (seafaring). */
export function shownPoints(p, s) {
  let n = (p.army === s ? 2 : 0) + (p.longest === s ? 2 : 0) + (p.sea ? p.bonus[s] : 0);
  p.built.forEach((o, c) => { if (o === s) n += p.city[c] ? 2 : 1; });
  if (p.cities) n += 2 * p.capital.filter((c) => c !== NONE && p.built[c] === s).length + p.cvp[s] + (p.trader.seat === s ? 1 : 0); // capitals, open point cards, the trader
  if (p.tvp) n += p.tvp[s]; // the traders add-on's points (traders.js)
  return n;
}
/** All of a seat's points, with the point cards it holds hidden. */
export const cornerPoints = (p, s) => shownPoints(p, s) + p.vp[s];

/** A corner is free to settle: nothing on it, nothing one edge away. */
export const roomAt = (p, c) => p.built[c] === NONE && (!p.cities || p.kn[c] === NONE) && shapeFor(p).corners[c].near.every((x) => p.built[x] === NONE);
/** Does a seat's road reach this corner, and may it carry on from it (no rival's building stands there)? */
const roadAt = (p, s, c) => shapeFor(p).corners[c].edges.some((e) => p.road[e] === s);
const openAt = (p, s, c) => (p.built[c] === NONE || p.built[c] === s) && (!p.cities || p.kn[c] === NONE || p.kn[c] === s); // cities: a rival's knight blocks too
/** Seafaring: does a seat's ship reach this corner (leaving one ship out, when it is the one being moved)? */
const shipAt = (p, s, c, skip = NONE) => shapeFor(p).corners[c].edges.some((e) => e !== skip && p.ship[e] === s);
/** Seafaring: an edge holds nothing; a road may go there (land, or mist, beside it); a ship may (sea or mist beside it, or the
 *  board's rim, which is open sea); the pirate stands beside it. */
const freeEdge = (p, n) => p.road[n] === NONE && (!p.sea || p.ship[n] === NONE);
const roadWay = (p, n) => shapeFor(p).edges[n].hexes.some((i) => p.land[i] || p.fog[i]);
const shipWay = (p, n) => { const h = shapeFor(p).edges[n].hexes; return h.length < 2 || h.some((i) => !p.land[i]); };
const byPirate = (p, n) => p.pirate !== NONE && shapeFor(p).edges[n].hexes.includes(p.pirate);
/** Seafaring: where the openings may go (the home island's corners, or any land's), and the island a corner is on (NONE off any). */
const openingAt = (p, c) => shapeFor(p).corners[c].hexes.some((i) => (SEA_MAPS[p.sea].opening === "home" ? "hd".includes(shapeFor(p).letter[i]) : p.land[i]));
export const islandAt = (p, c) => { const isl = seaBoard(p.layout).island; return shapeFor(p).corners[c].hexes.map((i) => isl[i]).find((x) => x >= 0) ?? NONE; };
/** Where a seat may settle: free corners its roads reach (anywhere free in the opening). Seafaring: by road or ship, beside land. */
export function settleSpots(p, s, opening = false) {
  const out = [];
  if (p.sea) {
    const sh = shapeFor(p);
    for (let c = 0; c < p.built.length; c++) if (roomAt(p, c) && sh.corners[c].hexes.some((i) => p.land[i]) && (opening ? openingAt(p, c) : roadAt(p, s, c) || shipAt(p, s, c))) out.push(c);
    return out;
  }
  for (let c = 0; c < p.built.length; c++) if (roomAt(p, c) && (opening || roadAt(p, s, c))) out.push(c);
  return out;
}
/** Where a seat may lay a road: a free edge with one end at its own building, or at its own road where no rival has built. */
export function roadSpots(p, s) {
  const sh = shapeFor(p), out = [];
  sh.edges.forEach((e, n) => { if (freeEdge(p, n) && (!p.sea || roadWay(p, n)) && e.ends.some((c) => p.built[c] === s || (openAt(p, s, c) && roadAt(p, s, c)))) out.push(n); });
  return out;
}
/** Seafaring: where a seat may put a ship: a free edge on the sea, not beside the pirate, with one end at its own building, or at
 *  its own ship where no rival has built. Roads and ships join only at a building. skip: a ship being moved, counted as gone. */
export function shipSpots(p, s, skip = NONE) {
  const sh = shapeFor(p), out = [];
  sh.edges.forEach((e, n) => { if (freeEdge(p, n) && shipWay(p, n) && !byPirate(p, n) && e.ends.some((c) => p.built[c] === s || (openAt(p, s, c) && shipAt(p, s, c, skip)))) out.push(n); });
  return out;
}
/** Seafaring: the ships a seat may move: not built this turn, not beside the pirate, and at the open end of a line (one end has
 *  neither its building nor another of its ships), each with the edges it may go to. */
export function sailMoves(p, s) {
  const sh = shapeFor(p), out = [];
  p.ship.forEach((o, e) => {
    if (o !== s || p.newShips.includes(e) || byPirate(p, e)) return;
    if (!sh.edges[e].ends.some((c) => p.built[c] !== s && !shipAt(p, s, c, e))) return;
    for (const to of shipSpots(p, s, e)) out.push({ do: "sail", from: e, to });
  });
  return out;
}
/** The longest unbroken path of a seat's roads, in roads; a rival's building on a corner breaks it there. Seafaring: roads and
 *  ships count together, and the path turns from road to ship, or back, only at its own building. */
export function longestOf(p, s) {
  const sh = shapeFor(p), used = new Set(), kind = (e) => (p.road[e] === s ? 1 : p.sea && p.ship[e] === s ? 2 : 0);
  let best = 0;
  const walk = (c, len, k) => {
    if (len > best) best = len;
    if (len > 0 && ((p.built[c] !== NONE && p.built[c] !== s) || (p.cities && p.kn[c] !== NONE && p.kn[c] !== s))) return;
    for (const e of sh.corners[c].edges) {
      const kk = kind(e);
      if (!kk || used.has(e) || (k && kk !== k && p.built[c] !== s)) continue;
      used.add(e);
      const [a, b] = sh.edges[e].ends;
      walk(a === c ? b : a, len + (p.cv?.camels.includes(e) ? 2 : 1), kk); // the caravans: a road on a camel's edge counts 2
      used.delete(e);
    }
  };
  sh.edges.forEach((_, e) => { if (kind(e)) for (const c of sh.edges[e].ends) walk(c, 0, 0); });
  return best;
}
/** How many of a good a seat gives the bank for one: 4, 3 at a 3:1 harbour of theirs, 2 at that good's own harbour. */
export function cornerRate(p, s, good) {
  let r = 4;
  if (p.cities) { // the 2:1 harbours are for the five goods only (a ware's index may equal ANY); the trading house, the trader and the fleet card
    p.built.forEach((o, c) => { if (o === s && p.port[c] !== NONE) r = Math.min(r, p.port[c] === ANY ? 3 : p.port[c] === good && good < 5 ? 2 : r); });
    if ((good >= 5 && p.track[s][0] >= 3) || (p.trader.seat === s && p.good[p.trader.at] === good) || p.fleet.includes(good)) r = 2;
    return r;
  }
  p.built.forEach((o, c) => { if (o === s && p.port[c] !== NONE && !p.ba?.fallen[c]) r = Math.min(r, p.port[c] === good ? 2 : p.port[c] === ANY ? 3 : r); }); // the raids: no harbour for a taken building
  return r;
}
/** Seafaring: rivals the pirate can rob at a sea hex: a ship on one of its sides, and a card in hand. */
export function pirateFrom(p, s, at) {
  const out = new Set();
  for (const e of shapeFor(p).hexEdges[at]) { const o = p.ship[e]; if (o !== NONE && o !== s && total(p.hands[o]) > 0) out.add(o); }
  return [...out].sort((a, b) => a - b);
}
/** Seafaring: may a seat still lay a free piece (the two-roads card lays roads or ships, in any mix)? */
function freeLeft(p, s) {
  const left = piecesLeft(p, s);
  return (left.road > 0 && roadSpots(p, s).length > 0) || (p.sea && left.ship > 0 && shipSpots(p, s).length > 0);
}
/** Rivals the robber can rob at a hex: a building on one of its corners, and a card in hand. */
export function robbable(p, s, at) {
  const out = new Set();
  for (const c of shapeFor(p).hexCorners[at]) { const o = p.built[c]; if (o !== NONE && o !== s && o < p.seats && total(p.hands[o]) > 0) out.add(o); }
  return [...out].sort((a, b) => a - b);
}

/** The cards a seat may play now: one a turn, never one bought this turn, never a point card (it counts on its own). */
function cardMoves(p, s) {
  if (p.played) return [];
  const out = [], left = piecesLeft(p, s);
  for (const k of new Set(p.held[s])) {
    if (k === "knight") out.push({ do: "use", card: k });
    else if (k === "roads" && freeLeft(p, s)) out.push({ do: "use", card: k });
    else if (k === "plenty") for (let a = 0; a < 5; a++) for (let b = a; b < 5; b++) { if (p.bank[a] >= (a === b ? 2 : 1) && p.bank[b] >= 1) out.push({ do: "use", card: k, a, b }); }
    else if (k === "monopoly") for (let g = 0; g < 5; g++) out.push({ do: "use", card: k, good: g });
  }
  return out;
}
/** An offer's key, to remember one turned down: who was asked, what was given, what was asked for. */
export const dealKey = (to, give, get) => `${to} ${give.join("")} ${get.join("")}`;
export const isEmpty = (v) => v.every((x) => x === 0);
const same = (a, b) => a.every((v, g) => v === b[g]);
const blank = (p) => ({ give: zeroOf(p), get: zeroOf(p) });
/** An offer's terms from one side of it: what that seat gives and gets. The offer keeps them from the side of the one who made it. */
export const sideOf = (a, s) => (s === a.from ? { give: a.give, get: a.get } : { give: a.get, get: a.give });
/** The steps that change a draft offer, from the drafter's side: one more or one fewer of a good, given or asked for, or start again.
 *  A good is never on both sides; no more can be given than is held, nor asked for than the game has of it. h: the drafter's hand. */
export function draftMoves(p, d, h) {
  const out = [];
  for (let good = 0; good < width(p); good++) {
    const most = good < 5 ? LAYOUTS[p.layout].bank : WARE_BANK;
    if (!d.get[good] && d.give[good] < h[good]) out.push({ do: "put", side: "give", good });
    if (!d.give[good] && d.get[good] < most) out.push({ do: "put", side: "get", good });
    if (d.give[good]) out.push({ do: "less", side: "give", good });
    if (d.get[good]) out.push({ do: "less", side: "get", good });
  }
  if (!isEmpty(d.give) || !isEmpty(d.get)) out.push({ do: "clear" });
  return out;
}
/** What a seat may build now: in its main step, or in the building step between turns at five and six seats. */
function buildMoves(p, s, out) {
  const h = p.hands[s], left = piecesLeft(p, s);
  if (left.road > 0 && canPay(h, PRICE.road)) for (const at of roadSpots(p, s)) out.push({ do: "road", at });
  if (p.sea && left.ship > 0 && canPay(h, PRICE.ship)) for (const at of shipSpots(p, s)) out.push({ do: "ship", at });
  if (left.settlement > 0 && canPay(h, PRICE.settlement)) for (const at of settleSpots(p, s)) out.push({ do: "settlement", at });
  if (left.city > 0 && canPay(h, PRICE.city)) p.built.forEach((o, at) => { if (o === s && !p.city[at]) out.push({ do: "city", at }); });
  if (p.deck.length && canPay(h, PRICE.card)) out.push({ do: "card" });
  return out;
}

export function cornerMoves(p) {
  const s = p.seat, h = p.hands[s], sh = shapeFor(p);
  if (p.phase === "open") {
    if (p.opened % 2 === 0) return settleSpots(p, s, true).map((at) => ({ do: "settlement", at }));
    if (p.sea) return sh.corners[p.last].edges.filter((e) => freeEdge(p, e)).flatMap((at) => [...(roadWay(p, at) ? [{ do: "road", at }] : []), ...(shipWay(p, at) && !byPirate(p, at) ? [{ do: "ship", at }] : [])]);
    return sh.corners[p.last].edges.filter((e) => p.road[e] === NONE).map((at) => ({ do: "road", at }));
  }
  if (p.phase === "gold") return [0, 1, 2, 3, 4].flatMap((good) => (p.bank[good] > 0 ? [{ do: "gold", good }] : []));
  if (p.phase === "roll") return [{ do: "roll" }, ...cardMoves(p, s)];
  if (p.phase === "discard") return h.flatMap((v, good) => (v > 0 ? [{ do: "discard", good }] : []));
  if (p.phase === "robber") return p.land.flatMap((l, at) => {
    if (!l || at === p.robber) return [];
    const from = robbable(p, s, at);
    return from.length ? from.map((f) => ({ do: "robber", at, from: f })) : [{ do: "robber", at }];
  }).concat(p.sea ? p.land.flatMap((l, at) => { // or the pirate, to open sea
    if (l || p.fog[at] || at === p.pirate) return [];
    const from = pirateFrom(p, s, at);
    return from.length ? from.map((f) => ({ do: "pirate", at, from: f })) : [{ do: "pirate", at }];
  }) : []);
  if (p.phase === "roads") {
    if (!p.sea) return roadSpots(p, s).map((at) => ({ do: "road", at, free: true }));
    const left = piecesLeft(p, s);
    return [...(left.road > 0 ? roadSpots(p, s).map((at) => ({ do: "road", at, free: true })) : []), ...(left.ship > 0 ? shipSpots(p, s).map((at) => ({ do: "ship", at, free: true })) : [])];
  }
  if (p.phase === "answer") { // the one asked takes it, turns it down, or drafts other terms and sends them back, as often as the two like
    const a = p.ask, mine = sideOf(a, s), list = canPay(h, mine.give) ? [{ do: "accept" }, { do: "refuse" }] : [{ do: "refuse" }];
    const d = a.draft;
    list.push(...draftMoves(p, d, h));
    if (!isEmpty(d.give) && !isEmpty(d.get) && canPay(h, d.give) && !(same(d.give, mine.give) && same(d.get, mine.get))) list.push({ do: "counter" });
    return list;
  }
  if (p.phase === "build") return buildMoves(p, s, [{ do: "end" }]); // building only: no trading, no cards played
  const out = buildMoves(p, s, [{ do: "end" }]);
  out.push(...cardMoves(p, s));
  if (p.sea && !p.sailed) out.push(...sailMoves(p, s));
  for (let g = 0; g < width(p); g++) {
    const r = cornerRate(p, s, g);
    if (h[g] >= r) for (let w = 0; w < width(p); w++) if (w !== g && p.bank[w] > 0) out.push({ do: "swap", give: g, get: w });
  }
  // free trading: any goods for any goods, offered to a player, who answers at once; as many offers as wanted (with no goods in
  // hand there is nothing to offer, so no draft either)
  if (h.some((v) => v > 0) || p.draft) {
    const d = p.draft || blank(p);
    out.push(...draftMoves(p, d, h));
    if (!isEmpty(d.give) && !isEmpty(d.get) && canPay(h, d.give)) for (let o = 0; o < p.seats; o++) if (o !== s) out.push({ do: "offer", to: o });
  }
  return out;
}

function award(p, events) { // the traders' game for two: a neutral may hold it too
  if (p.wg) return; // the wagons: no Longest Road
  const len = Array.from({ length: p.seats + (p.duo ? 2 : 0) }, (_, s) => longestOf(p, s)), was = p.longest, top = Math.max(...len), at = len.flatMap((v, s) => (v === top ? [s] : []));
  // the holder keeps it while still among the longest; otherwise one seat alone at the top with 5 or more takes it, and a tie sets it aside
  const now = was !== NONE && len[was] === top && top >= LIMITS.road ? was : top >= LIMITS.road && at.length === 1 ? at[0] : NONE;
  if (now === was) return;
  p.longest = now;
  events.push({ kind: "award", what: "road", seat: now, from: was, n: now === NONE ? (was === NONE ? 0 : len[was]) : len[now] });
}
function finish(p, winners, why, events) {
  p.over = { winners, why };
  p.phase = "over";
  events.push({ kind: "end", winners, why });
}
function settle(p, events) {
  if (!p.over && pointsOfAll(p, p.active) >= p.rule.goal) finish(p, [p.active], "reached the points", events);
}
const pointsOfAll = cornerPoints;
function start(p, events) {
  p.phase = "roll"; p.played = 0; p.free = 0; p.offers = 0; p.tried = []; p.draft = null; p.roll = null; p.lit = [];
  if (p.sea) { p.sailed = 0; p.newShips = []; }
  if (p.cities) { p.kfresh = p.kfresh.map(() => 0); p.kup = p.kup.map(() => 0); p.hoist = 0; p.fleet = []; p.freeUp = 0; p.fixed = null; }
  settle(p, events); // ten points reached on another's turn win at the start of your own
}
/** The harvest: each hex with the number, unless the robber stands on it, gives one of its good to each settlement on its corners
 *  and two to each city. When the bank cannot pay everyone a good, nobody gets it, unless only one seat is owed it: they get what is left. */
function harvest(p, n, events) {
  const sh = shapeFor(p), want = p.hands.map(() => zeroOf(p)), hexes = [];
  p.land.forEach((l, i) => {
    if (!l || p.num[i] !== n || p.good[i] === DESERT || p.robber === i) return;
    hexes.push(i);
    if (p.good[i] === GOLD) { for (const c of sh.hexCorners[i]) if (p.built[c] !== NONE && p.built[c] < p.seats) p.owed[p.built[c]] += p.city[c] && !p.plague ? 2 : 1; return; } // chosen after
    for (const c of sh.hexCorners[i]) if (p.built[c] !== NONE && p.built[c] < p.seats) { // the traders' game for two: neutral builders take nothing
      const o = p.built[c], g = p.good[i], ware = p.cities && p.city[c] && !p.plague ? MAKES[g] : NONE;
      if (ware !== NONE) { want[o][g]++; want[o][ware]++; } else want[o][g] += p.city[c] && !p.plague ? 2 : 1; // cities: a town makes a ware where it can; traders: a town gives one in a plague
    }
  });
  const got = p.hands.map(() => zeroOf(p)), short = [];
  for (let g = 0; g < width(p); g++) {
    const asked = want.reduce((t, w) => t + w[g], 0), who = want.flatMap((w, s) => (w[g] ? [s] : []));
    if (asked <= p.bank[g]) who.forEach((s) => { got[s][g] = want[s][g]; });
    else { if (who.length === 1) got[who[0]][g] = p.bank[g]; short.push(g); }
  }
  got.forEach((g, s) => g.forEach((v, k) => { p.hands[s][k] += v; p.gained[s][k] += v; p.bank[k] -= v; }));
  p.lit = hexes;
  events.push({ kind: "harvest", n, got, hexes, gate: p.num[p.robber] === n ? p.robber : NONE, ...(short.length ? { short } : {}) });
  return got;
}
/** Seafaring: goods owed from gold fields are chosen seat by seat, from the one whose turn it is; then play goes back to where it was.
 *  A seat owed more than the bank holds gets what there is. */
const nextOwed = (p, from) => { for (let k = 0; k < p.seats; k++) { const s = (from + k) % p.seats; if (p.owed[s] > 0) return s; } return NONE; };
function goldStep(p, events) {
  if (p.bank.slice(0, 5).every((v) => v === 0)) p.owed = p.owed.map(() => 0);
  const next = nextOwed(p, p.active);
  if (next === NONE) return;
  events.push({ kind: "gold", owed: [...p.owed] });
  p.goldBack = { phase: p.phase, seat: p.seat }; p.phase = "gold"; p.seat = next;
}
/** Seafaring: a road or ship laid beside mist lifts it from every hex touching its ends: land gives its layer one of its good (a
 *  gold field, one of their choice), and takes a number from the mist's own pile; sea stays sea. Not in the opening. */
function lift(p, s, edge, events, opening) {
  const sh = shapeFor(p);
  for (const c of sh.edges[edge].ends) for (const i of sh.corners[c].hexes) {
    if (!p.fog[i]) continue;
    p.fog[i] = 0;
    const g = p.fogTiles.pop();
    if (g === undefined || g < DESERT) { events.push({ kind: "mist", seat: s, at: i, good: NONE }); continue; }
    p.land[i] = 1; p.good[i] = g; p.num[i] = p.fogNums.pop() ?? 0;
    let got = NONE;
    if (!opening && g === GOLD) p.owed[s]++;
    else if (!opening && p.bank[g] > 0) { p.hands[s][g]++; p.bank[g]--; got = g; }
    events.push({ kind: "mist", seat: s, at: i, good: g, num: p.num[i], got });
  }
}
/** Seafaring: a village on an island where the seat had none: from the opening on it counts as home, after it scores the bonus. */
function landfall(p, s, c, events, opening) {
  const isl = islandAt(p, c);
  if (isl === NONE || p.isles[s].includes(isl)) return;
  p.isles[s].push(isl);
  const n = SEA_MAPS[p.sea].bonus;
  if (!opening && n) { p.bonus[s] += n; events.push({ kind: "isle", seat: s, at: c, n }); }
}
const nextNeed = (p, from) => { for (let k = 0; k < p.seats; k++) { const s = (from + k) % p.seats; if (p.need[s] > 0) return s; } return NONE; };
const take = (p, s, cost) => cost.forEach((v, g) => { p.hands[s][g] -= v; p.bank[g] += v; });
function give(p, from, to, good, n) { p.hands[from][good] -= n; p.hands[to][good] += n; }

/** For cities.js, which builds on this file: the turn's inner steps. */
export const inner = { award, finish, settle, start, harvest, goldStep, take, give, nextNeed, total, canPay, zeroOf, width, freeLeft };
export const WARE_BANK = 12;

export function cornerApply(before, m, dice) {
  const p = structuredClone(before), s = p.seat, sh = shapeFor(p), events = [];
  if (p.phase === "open") {
    if (m.do === "settlement") {
      p.built[m.at] = s; p.last = m.at;
      events.push({ kind: "settlement", seat: s, at: m.at });
      if (p.sea) landfall(p, s, m.at, events, true);
      if (p.opened >= 2 * p.seats) { // the second settlement starts you off: one card for each hex it touches
        if (p.cities) { p.city[m.at] = 1; events.push({ kind: "city", seat: s, at: m.at }); } // cities: the second opening piece is a town
        const got = zeroOf(p);
        for (const i of sh.corners[m.at].hexes) if (p.good[i] !== DESERT && p.good[i] !== GOLD && p.bank[p.good[i]] > 0) { got[p.good[i]]++; p.bank[p.good[i]]--; }
        p.hands[s] = p.hands[s].map((v, g) => v + got[g]);
        events.push({ kind: "start", seat: s, got });
      }
    } else if (m.do === "ship") {
      p.ship[m.at] = s;
      events.push({ kind: "ship", seat: s, at: m.at });
      lift(p, s, m.at, events, true);
    } else {
      p.road[m.at] = s;
      events.push({ kind: "road", seat: s, at: m.at });
      if (p.sea) lift(p, s, m.at, events, true);
    }
    p.opened++;
    const round = Math.floor(p.opened / 2), back = round >= p.seats;
    if (round >= 2 * p.seats) { award(p, events); p.seat = p.active = p.first; p.last = NONE; start(p, events); }
    else if (p.opened % 2 === 0) p.seat = p.active = (p.first + (back ? 2 * p.seats - 1 - round : round)) % p.seats; // there and back
    return { position: p, events };
  }
  switch (m.do) {
    case "roll": {
      const a = dice.die(), b = dice.die(), n = a + b;
      p.roll = [a, b]; p.rolls[n]++;
      events.push({ kind: "roll", seat: s, dice: [a, b], n, raid: n === 7 });
      if (n !== 7) { harvest(p, n, events); p.phase = "main"; if (p.sea) goldStep(p, events); break; }
      p.lit = []; p.then = "main";
      p.need = p.hands.map((h) => (total(h) > p.rule.hand ? Math.floor(total(h) / 2) : 0));
      if (p.need.some((v) => v > 0)) { events.push({ kind: "spoils", lose: [...p.need] }); p.phase = "discard"; p.seat = nextNeed(p, s); }
      else p.phase = "robber";
      break;
    }
    case "discard": {
      p.hands[s][m.good]--; p.bank[m.good]++; p.need[s]--;
      events.push({ kind: "spoil", seat: s, good: m.good, left: p.need[s] });
      const next = nextNeed(p, s);
      if (next === NONE) { p.seat = p.active; p.phase = p.noRob ? p.then : "robber"; } else p.seat = next; // cities: no bandit before the first raid, nor after the wrecker
      return { position: p, events };
    }
    case "robber": { // the robber moves, and takes one card, drawn blind, from a rival beside it
      p.robber = m.at; p.phase = p.then;
      let good = NONE;
      if (m.from !== undefined) {
        let r = dice.below(total(p.hands[m.from]));
        good = p.hands[m.from].findIndex((v) => (r -= v) < 0);
        give(p, m.from, s, good, 1);
      }
      events.push({ kind: "toll", seat: s, at: m.at, from: m.from ?? NONE, good });
      break;
    }
    case "pirate": { // seafaring: the pirate moves on the sea, and takes one card, drawn blind, from a rival with a ship beside it
      p.pirate = m.at; p.phase = p.then;
      let good = NONE;
      if (m.from !== undefined) {
        let r = dice.below(total(p.hands[m.from]));
        good = p.hands[m.from].findIndex((v) => (r -= v) < 0);
        give(p, m.from, s, good, 1);
      }
      events.push({ kind: "pirate", seat: s, at: m.at, from: m.from ?? NONE, good });
      break;
    }
    case "road": case "ship": {
      (m.do === "road" ? p.road : p.ship)[m.at] = s;
      if (m.free) { if (--p.free <= 0 || !freeLeft(p, s)) { p.free = 0; p.phase = p.then; } }
      else take(p, s, PRICE[m.do]);
      if (m.do === "ship") p.newShips.push(m.at);
      events.push({ kind: m.do, seat: s, at: m.at, ...(m.free ? { free: true } : {}) });
      if (p.sea) lift(p, s, m.at, events, false);
      award(p, events);
      if (p.sea) goldStep(p, events);
      break;
    }
    case "sail": { // seafaring: one ship a turn moves from the open end of its line
      p.ship[m.from] = NONE; p.ship[m.to] = s; p.sailed = 1;
      events.push({ kind: "sail", seat: s, from: m.from, at: m.to });
      lift(p, s, m.to, events, false);
      award(p, events);
      goldStep(p, events);
      break;
    }
    case "gold": { // seafaring: one good of the seat's choice for each owed
      p.hands[s][m.good]++; p.bank[m.good]--; p.owed[s]--;
      events.push({ kind: "chose", seat: s, good: m.good });
      if (p.bank.slice(0, 5).every((v) => v === 0)) p.owed = p.owed.map(() => 0);
      const next = nextOwed(p, s);
      if (next === NONE) { p.phase = p.goldBack.phase; p.seat = p.goldBack.seat; p.goldBack = null; } else p.seat = next;
      return { position: p, events };
    }
    case "settlement": take(p, s, PRICE.settlement); p.built[m.at] = s; events.push({ kind: "settlement", seat: s, at: m.at }); if (p.sea) landfall(p, s, m.at, events, false); award(p, events); break;
    case "city": take(p, s, PRICE.city); p.city[m.at] = 1; events.push({ kind: "city", seat: s, at: m.at }); break;
    case "card": {
      take(p, s, PRICE.card);
      const k = p.deck.pop();
      if (k === "point") p.vp[s]++; else p.fresh[s].push(k);
      events.push({ kind: "card", seat: s, what: k });
      break;
    }
    case "use": {
      p.held[s].splice(p.held[s].indexOf(m.card), 1);
      p.played = 1;
      const ev = { kind: "use", seat: s, card: m.card };
      if (m.card === "knight") {
        p.knights[s]++;
        p.then = p.phase; p.phase = "robber";
        events.push(ev);
        const was = p.army;
        if (was !== s && p.knights[s] >= LIMITS.army && (was === NONE || p.knights[s] > p.knights[was])) { p.army = s; events.push({ kind: "award", what: "army", seat: s, from: was, n: p.knights[s] }); }
        break;
      }
      if (m.card === "roads") { const left = piecesLeft(p, s); p.then = p.phase; p.phase = "roads"; p.free = Math.min(2, left.road + (p.sea ? left.ship : 0)); }
      else if (m.card === "plenty") { for (const g of [m.a, m.b]) { p.hands[s][g]++; p.bank[g]--; } Object.assign(ev, { a: m.a, b: m.b }); }
      else if (m.card === "monopoly") {
        let n = 0;
        for (let o = 0; o < p.seats; o++) if (o !== s) { n += p.hands[o][m.good]; give(p, o, s, m.good, p.hands[o][m.good]); }
        Object.assign(ev, { good: m.good, n });
      }
      events.push(ev);
      break;
    }
    case "swap": {
      const r = cornerRate(p, s, m.give);
      p.hands[s][m.give] -= r; p.bank[m.give] += r; p.hands[s][m.get]++; p.bank[m.get]--;
      events.push({ kind: "swap", seat: s, give: m.give, get: m.get, n: r });
      break;
    }
    case "put": case "less": case "clear": { // a step in drafting an offer, or a counter: nothing changes hands yet
      const d = p.phase === "answer" ? p.ask.draft : (p.draft ||= blank(p));
      if (m.do === "clear") { d.give = zeroOf(p); d.get = zeroOf(p); } else d[m.side][m.good] += m.do === "put" ? 1 : -1;
      return { position: p, events };
    }
    case "offer": { // an offer is a question: the turn goes to the one asked, who answers, and it comes back
      p.offers++; // offers made this turn, for the bots' own limit
      const d = p.draft;
      p.ask = { from: s, to: m.to, give: [...d.give], get: [...d.get], phase: p.phase, countered: false, counters: 0, was: [], draft: { give: [...d.get], get: [...d.give] } };
      p.phase = "answer"; p.seat = m.to;
      events.push({ kind: "ask", seat: s, to: m.to, give: [...d.give], get: [...d.get] });
      return { position: p, events };
    }
    case "counter": { // other terms, sent back to the other side; the offer keeps them from the side of the one who made it
      const a = p.ask, d = a.draft, back = s === a.from ? a.to : a.from, terms = s === a.from ? { give: d.give, get: d.get } : { give: d.get, get: d.give };
      p.ask = { ...a, give: [...terms.give], get: [...terms.get], countered: true, counters: (a.counters ?? 0) + 1, was: [...(a.was ?? []), dealKey(a.to, a.give, a.get)] };
      const next = sideOf(p.ask, back);
      p.ask.draft = { give: [...next.give], get: [...next.get] };
      p.seat = back;
      events.push({ kind: "counter", seat: s, to: back, give: [...p.ask.give], get: [...p.ask.get], from: a.from });
      return { position: p, events };
    }
    case "accept": case "refuse": {
      const a = p.ask, yes = m.do === "accept" && canPay(p.hands[a.from], a.give) && canPay(p.hands[a.to], a.get);
      if (yes) for (let g = 0; g < width(p); g++) { give(p, a.from, a.to, g, a.give[g]); give(p, a.to, a.from, g, a.get[g]); }
      events.push({ kind: "offer", seat: a.from, to: a.to, give: a.give, get: a.get, yes, countered: a.countered, by: s });
      if (m.do === "refuse") p.tried.push(dealKey(a.to, a.give, a.get), ...(a.was ?? [])); // remembered for the bots, which do not ask again this turn
      if (yes) p.draft = null;
      p.seat = a.from; p.phase = a.phase; p.ask = null;
      return { position: p, events };
    }
    case "end": {
      events.push({ kind: "done", seat: s, ...(p.phase === "build" ? { build: true } : {}) });
      p.held[s].push(...p.fresh[s]); p.fresh[s] = [];
      // five and six seats: after each turn every other player in order may build (and buy cards), but not trade or play cards
      if (p.rule.build && (p.phase === "main" || p.builder < p.seats - 1)) {
        p.builder = p.phase === "main" ? 1 : p.builder + 1; p.phase = "build"; p.draft = null; p.roll = null; p.lit = [];
        p.seat = (p.active + p.builder) % p.seats;
        events.push({ kind: "building", seat: p.seat });
        return { position: p, events };
      }
      p.builder = NONE;
      if (++p.step === p.seats) {
        p.step = 0; p.round++;
        if (p.round > p.rounds) {
          const pts = Array.from({ length: p.seats }, (_, o) => cornerPoints(p, o)), most = Math.max(...pts);
          finish(p, pts.flatMap((v, o) => (v === most ? [o] : [])), "had the most points at the end", events);
          return { position: p, events };
        }
      }
      p.seat = p.active = (p.first + p.step) % p.seats;
      start(p, events);
      return { position: p, events };
    }
    default: throw new Error(`no such move: ${m.do}`);
  }
  settle(p, events);
  return { position: p, events };
}
