// SPDX-License-Identifier: AGPL-3.0-or-later
// Frozen copy of glass rules version 10 from 262ca81 (src/games/glass/corner.js), changed only in its import paths. Do not edit: npm run check stops when it differs.
// Pastorale of Plenty, Traditional (rules version 10, ruling 198; 9 added free trading, 8 was ruling 175): the settle-and-trade game as its original is played, on
// corners and edges. Nineteen land hexes in a frame of sea (thirty at five and six seats), five goods, settlements and cities on
// the corners where hexes meet and roads on the edges between them, the original's costs, piece counts, bank, card deck, awards
// and thresholds, harbours on the coast and the robber starting on the desert. Version 9 adds free trading (any goods, any
// amounts, with the player whose turn it is), the building step between turns at five and six seats, and three ways to lay the
// island: dealt at random (the two busiest numbers never side by side), our own fixed beginner island, or tiles at random with the
// numbers laid in a spiral. Version 10 drops the trade limits the original has not: offers are as many as wanted, of any size,
// and the two sides may counter back and forth. A link keeps each move as its place in the list of legal moves, so an offer is
// still recorded as steps (one good more or less on a side, then the offer); the table makes it as one offer and plays the steps.
// Capo and Custom keep the hex-centre game in rules.js; this file holds only Traditional, and rules.js hands it the work.
import { chance, seedState } from "../../../core/random.js";
import { hexBoard } from "../../../games/hex.js";

export const NONE = -1, DESERT = -1;
/** Port kinds: a good's own 2:1 harbour (0 to 4), or ANY, the 3:1 harbour. */
export const ANY = 5;
/** Our five goods, as the table names them (the test skin's words: grain, ore, brick, lumber, wool). */
export const WARES = ["Grain", "Stone", "Clay", "Timber", "Wool"];
/** What each build costs, good by good: grain, ore, brick, lumber, wool. */
export const PRICE = { road: [0, 0, 1, 1, 0], settlement: [1, 0, 1, 1, 1], city: [2, 3, 0, 0, 0], card: [1, 1, 0, 0, 1] };
/** Each player's pieces. */
export const PIECES = { road: 15, settlement: 5, city: 4 };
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
  const b = hexBoard(LAYOUTS[name].radius), land = b.cells.map((c) => dryOf(name, c)), centre = b.cells.map(([q, r]) => [2 * q + r, 3 * r]);
  const cellAt = new Map(centre.map(([x, y], i) => [keyOf(x, y), i])), corners = [], edges = [], cornerAt = new Map(), edgeAt = new Map();
  const hexCorners = b.cells.map(() => []), hexEdges = b.cells.map(() => []);
  b.cells.forEach((_, i) => {
    if (!land[i]) return;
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
  const wet = (n) => edges[n].hexes.length === 1, coast = [], first = edges.findIndex((_, n) => wet(n));
  for (let n = first, at = edges[first].ends[1]; n >= 0 && !coast.some((x) => x.edge === n); ) {
    const [i, j] = edges[n].at, [ax, ay] = CORNER[j], [bx, by] = CORNER[(j + 1) % 6];
    coast.push({ edge: n, sea: cellAt.get(keyOf(centre[i][0] + ax + bx, centre[i][1] + ay + by)) ?? NONE });
    const next = corners[at].edges.find((x) => x !== n && wet(x));
    if (next === undefined) break;
    at = edges[next].ends[0] === at ? edges[next].ends[1] : edges[next].ends[0];
    n = next;
  }
  const shape = { name, radius: b.radius, cells: b.cells, near: b.near, land, corners, edges, hexCorners, hexEdges, coast };
  shapes.set(name, shape);
  return shape;
}
export const layoutOf = (seats) => (seats > 4 ? "big" : "base");
export const shapeFor = (p) => shapeOf(p.layout);

const total = (h) => h.reduce((n, v) => n + v, 0);
const canPay = (h, c) => h.every((v, i) => v >= c[i]);
const zero = () => [0, 0, 0, 0, 0];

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

/** The first position of a Traditional game. */
export function setupCorner(o, dice) {
  const layout = layoutOf(o.seats), L = LAYOUTS[layout], sh = shapeOf(layout), how = DEALS.includes(o.deal) ? o.deal : "random", isle = deal(layout, dice, how), first = dice.below(o.seats), seats = o.seats;
  const each = (f) => Array.from({ length: seats }, f);
  return {
    style: o.style, classic: true, corner: true, layout, seats,
    rule: { goal: LIMITS.goal, hand: LIMITS.hand, limit: 40, roll: "sum", awards: true, plans: true, market: "fixed", build: seats >= 5 },
    ...isle,
    hands: each(zero), bank: Array(5).fill(L.bank),
    built: sh.corners.map(() => NONE), city: sh.corners.map(() => 0), road: sh.edges.map(() => NONE),
    deck: dice.shuffle(CARDS.flatMap((k) => Array(L.deck[k]).fill(k))), held: each(() => []), fresh: each(() => []), vp: Array(seats).fill(0), knights: Array(seats).fill(0),
    army: NONE, longest: NONE, first, seat: first, active: first, step: 0, round: 1, rounds: 40,
    phase: "open", opened: 0, last: NONE, then: "main", played: 0, free: 0, offers: 0, tried: [], ask: null, draft: null, builder: NONE, deal: how, need: Array(seats).fill(0),
    roll: null, rolls: Array(13).fill(0), gained: each(zero), lit: [], over: null,
  };
}

/** Pieces a seat has left. */
export function piecesLeft(p, s) {
  let settlement = PIECES.settlement, city = PIECES.city, road = PIECES.road;
  p.built.forEach((o, c) => { if (o === s) { if (p.city[c]) city--; else settlement--; } });
  for (const o of p.road) if (o === s) road--;
  return { settlement, city, road };
}
/** Points anyone can see: settlements, cities and the two awards. */
export function shownPoints(p, s) {
  let n = (p.army === s ? 2 : 0) + (p.longest === s ? 2 : 0);
  p.built.forEach((o, c) => { if (o === s) n += p.city[c] ? 2 : 1; });
  return n;
}
/** All of a seat's points, with the point cards it holds hidden. */
export const cornerPoints = (p, s) => shownPoints(p, s) + p.vp[s];

/** A corner is free to settle: nothing on it, nothing one edge away. */
export const roomAt = (p, c) => p.built[c] === NONE && shapeFor(p).corners[c].near.every((x) => p.built[x] === NONE);
/** Does a seat's road reach this corner, and may it carry on from it (no rival's building stands there)? */
const roadAt = (p, s, c) => shapeFor(p).corners[c].edges.some((e) => p.road[e] === s);
const openAt = (p, s, c) => p.built[c] === NONE || p.built[c] === s;
/** Where a seat may settle: free corners its roads reach (anywhere free in the opening). */
export function settleSpots(p, s, opening = false) {
  const out = [];
  for (let c = 0; c < p.built.length; c++) if (roomAt(p, c) && (opening || roadAt(p, s, c))) out.push(c);
  return out;
}
/** Where a seat may lay a road: a free edge with one end at its own building, or at its own road where no rival has built. */
export function roadSpots(p, s) {
  const sh = shapeFor(p), out = [];
  sh.edges.forEach((e, n) => { if (p.road[n] === NONE && e.ends.some((c) => p.built[c] === s || (openAt(p, s, c) && roadAt(p, s, c)))) out.push(n); });
  return out;
}
/** The longest unbroken path of a seat's roads, in roads; a rival's building on a corner breaks it there. */
export function longestOf(p, s) {
  const sh = shapeFor(p), used = new Set();
  let best = 0;
  const walk = (c, len) => {
    if (len > best) best = len;
    if (len > 0 && p.built[c] !== NONE && p.built[c] !== s) return;
    for (const e of sh.corners[c].edges) {
      if (p.road[e] !== s || used.has(e)) continue;
      used.add(e);
      const [a, b] = sh.edges[e].ends;
      walk(a === c ? b : a, len + 1);
      used.delete(e);
    }
  };
  p.road.forEach((o, e) => { if (o === s) for (const c of sh.edges[e].ends) walk(c, 0); });
  return best;
}
/** How many of a good a seat gives the bank for one: 4, 3 at a 3:1 harbour of theirs, 2 at that good's own harbour. */
export function cornerRate(p, s, good) {
  let r = 4;
  p.built.forEach((o, c) => { if (o === s && p.port[c] !== NONE) r = Math.min(r, p.port[c] === good ? 2 : p.port[c] === ANY ? 3 : r); });
  return r;
}
/** Rivals the robber can rob at a hex: a building on one of its corners, and a card in hand. */
export function robbable(p, s, at) {
  const out = new Set();
  for (const c of shapeFor(p).hexCorners[at]) { const o = p.built[c]; if (o !== NONE && o !== s && total(p.hands[o]) > 0) out.add(o); }
  return [...out].sort((a, b) => a - b);
}

/** The cards a seat may play now: one a turn, never one bought this turn, never a point card (it counts on its own). */
function cardMoves(p, s) {
  if (p.played) return [];
  const out = [], left = piecesLeft(p, s);
  for (const k of new Set(p.held[s])) {
    if (k === "knight") out.push({ do: "use", card: k });
    else if (k === "roads" && left.road > 0 && roadSpots(p, s).length) out.push({ do: "use", card: k });
    else if (k === "plenty") for (let a = 0; a < 5; a++) for (let b = a; b < 5; b++) { if (p.bank[a] >= (a === b ? 2 : 1) && p.bank[b] >= 1) out.push({ do: "use", card: k, a, b }); }
    else if (k === "monopoly") for (let g = 0; g < 5; g++) out.push({ do: "use", card: k, good: g });
  }
  return out;
}
/** An offer's key, to remember one turned down: who was asked, what was given, what was asked for. */
export const dealKey = (to, give, get) => `${to} ${give.join("")} ${get.join("")}`;
export const isEmpty = (v) => v.every((x) => x === 0);
const same = (a, b) => a.every((v, g) => v === b[g]);
const blank = () => ({ give: zero(), get: zero() });
/** An offer's terms from one side of it: what that seat gives and gets. The offer keeps them from the side of the one who made it. */
export const sideOf = (a, s) => (s === a.from ? { give: a.give, get: a.get } : { give: a.get, get: a.give });
/** The steps that change a draft offer, from the drafter's side: one more or one fewer of a good, given or asked for, or start again.
 *  A good is never on both sides; no more can be given than is held, nor asked for than the game has of it. h: the drafter's hand. */
function draftMoves(p, d, h) {
  const out = [], most = LAYOUTS[p.layout].bank;
  for (let good = 0; good < 5; good++) {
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
  if (left.settlement > 0 && canPay(h, PRICE.settlement)) for (const at of settleSpots(p, s)) out.push({ do: "settlement", at });
  if (left.city > 0 && canPay(h, PRICE.city)) p.built.forEach((o, at) => { if (o === s && !p.city[at]) out.push({ do: "city", at }); });
  if (p.deck.length && canPay(h, PRICE.card)) out.push({ do: "card" });
  return out;
}

export function cornerMoves(p) {
  const s = p.seat, h = p.hands[s], sh = shapeFor(p);
  if (p.phase === "open") {
    if (p.opened % 2 === 0) return settleSpots(p, s, true).map((at) => ({ do: "settlement", at }));
    return sh.corners[p.last].edges.filter((e) => p.road[e] === NONE).map((at) => ({ do: "road", at }));
  }
  if (p.phase === "roll") return [{ do: "roll" }, ...cardMoves(p, s)];
  if (p.phase === "discard") return [0, 1, 2, 3, 4].flatMap((good) => (h[good] > 0 ? [{ do: "discard", good }] : []));
  if (p.phase === "robber") return p.land.flatMap((l, at) => {
    if (!l || at === p.robber) return [];
    const from = robbable(p, s, at);
    return from.length ? from.map((f) => ({ do: "robber", at, from: f })) : [{ do: "robber", at }];
  });
  if (p.phase === "roads") return roadSpots(p, s).map((at) => ({ do: "road", at, free: true }));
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
  for (let g = 0; g < 5; g++) {
    const r = cornerRate(p, s, g);
    if (h[g] >= r) for (let w = 0; w < 5; w++) if (w !== g && p.bank[w] > 0) out.push({ do: "swap", give: g, get: w });
  }
  // free trading: any goods for any goods, offered to a player, who answers at once; as many offers as wanted (with no goods in
  // hand there is nothing to offer, so no draft either)
  if (h.some((v) => v > 0) || p.draft) {
    const d = p.draft || blank();
    out.push(...draftMoves(p, d, h));
    if (!isEmpty(d.give) && !isEmpty(d.get) && canPay(h, d.give)) for (let o = 0; o < p.seats; o++) if (o !== s) out.push({ do: "offer", to: o });
  }
  return out;
}

function award(p, events) {
  const len = Array.from({ length: p.seats }, (_, s) => longestOf(p, s)), was = p.longest, top = Math.max(...len), at = len.flatMap((v, s) => (v === top ? [s] : []));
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
  settle(p, events); // ten points reached on another's turn win at the start of your own
}
/** The harvest: each hex with the number, unless the robber stands on it, gives one of its good to each settlement on its corners
 *  and two to each city. When the bank cannot pay everyone a good, nobody gets it, unless only one seat is owed it: they get what is left. */
function harvest(p, n, events) {
  const sh = shapeFor(p), want = p.hands.map(zero), hexes = [];
  p.land.forEach((l, i) => {
    if (!l || p.num[i] !== n || p.good[i] === DESERT || p.robber === i) return;
    hexes.push(i);
    for (const c of sh.hexCorners[i]) if (p.built[c] !== NONE) want[p.built[c]][p.good[i]] += p.city[c] ? 2 : 1;
  });
  const got = p.hands.map(zero), short = [];
  for (let g = 0; g < 5; g++) {
    const asked = want.reduce((t, w) => t + w[g], 0), who = want.flatMap((w, s) => (w[g] ? [s] : []));
    if (asked <= p.bank[g]) who.forEach((s) => { got[s][g] = want[s][g]; });
    else { if (who.length === 1) got[who[0]][g] = p.bank[g]; short.push(g); }
  }
  got.forEach((g, s) => g.forEach((v, k) => { p.hands[s][k] += v; p.gained[s][k] += v; p.bank[k] -= v; }));
  p.lit = hexes;
  events.push({ kind: "harvest", n, got, hexes, gate: p.num[p.robber] === n ? p.robber : NONE, ...(short.length ? { short } : {}) });
}
const nextNeed = (p, from) => { for (let k = 0; k < p.seats; k++) { const s = (from + k) % p.seats; if (p.need[s] > 0) return s; } return NONE; };
const take = (p, s, cost) => cost.forEach((v, g) => { p.hands[s][g] -= v; p.bank[g] += v; });
function give(p, from, to, good, n) { p.hands[from][good] -= n; p.hands[to][good] += n; }

export function cornerApply(before, m, dice) {
  const p = structuredClone(before), s = p.seat, sh = shapeFor(p), events = [];
  if (p.phase === "open") {
    if (m.do === "settlement") {
      p.built[m.at] = s; p.last = m.at;
      events.push({ kind: "settlement", seat: s, at: m.at });
      if (p.opened >= 2 * p.seats) { // the second settlement starts you off: one card for each hex it touches
        const got = zero();
        for (const i of sh.corners[m.at].hexes) if (p.good[i] !== DESERT && p.bank[p.good[i]] > 0) { got[p.good[i]]++; p.bank[p.good[i]]--; }
        p.hands[s] = p.hands[s].map((v, g) => v + got[g]);
        events.push({ kind: "start", seat: s, got });
      }
    } else {
      p.road[m.at] = s;
      events.push({ kind: "road", seat: s, at: m.at });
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
      if (n !== 7) { harvest(p, n, events); p.phase = "main"; break; }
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
      if (next === NONE) { p.seat = p.active; p.phase = "robber"; } else p.seat = next;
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
    case "road": {
      p.road[m.at] = s;
      if (m.free) { if (--p.free <= 0 || !roadSpots(p, s).length || piecesLeft(p, s).road <= 0) { p.free = 0; p.phase = p.then; } }
      else take(p, s, PRICE.road);
      events.push({ kind: "road", seat: s, at: m.at, ...(m.free ? { free: true } : {}) });
      award(p, events);
      break;
    }
    case "settlement": take(p, s, PRICE.settlement); p.built[m.at] = s; events.push({ kind: "settlement", seat: s, at: m.at }); award(p, events); break;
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
      if (m.card === "roads") { p.then = p.phase; p.phase = "roads"; p.free = Math.min(2, piecesLeft(p, s).road); }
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
      const d = p.phase === "answer" ? p.ask.draft : (p.draft ||= blank());
      if (m.do === "clear") { d.give = zero(); d.get = zero(); } else d[m.side][m.good] += m.do === "put" ? 1 : -1;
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
      if (yes) for (let g = 0; g < 5; g++) { give(p, a.from, a.to, g, a.give[g]); give(p, a.to, a.from, g, a.get[g]); }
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
