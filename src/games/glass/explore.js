// SPDX-License-Identifier: AGPL-3.0-or-later
// unsure: roads and ships may share an edge; load, unload and land are allowed in the main and the sail phase; settlers are the only cargo (no transfer between ships); the first village in each unexplored area by settler ship holds because roads cannot cross the sea.
// Pastorale of Plenty, Traditional, with the exploring add-on (option explore, first scenario "landfall"). Part 1: the engine.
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
import { LAYOUTS, NONE, PRICE, cornerApply, cornerPoints, draftMoves, inner, isEmpty, piecesLeft, roomAt, shapeFor, shapeOf, sideOf, WAYS } from "./corner.js";
import { SEA_MAPS, seaBoard, seaName } from "./sea.js";

/** What a ship moves in a turn, what a Wool buys on top, what a gold buys, and how often a turn. */
export const MOVE = 4, BOOST = 2, GOLD_COST = 2, BUYS = 2, SHIPS = 3, SETTLERS = 2, SEA = -2;
/** A harbour village's price: an upgrade of a village. */
export const HARBOUR = [2, 2, 0, 0, 0];
const CORNER = [[0, -2], [1, -1], [1, 1], [0, 2], [-1, 1], [-1, -1]]; // as corner.js lays out a hex's corners

// ours: the board. Rows of letters as in sea.js: ~ sea, h the start island, f a hidden hex (an unexplored area's), a row for each r from -R to R.
// The start island is the middle three rows, a strait of one sea row on each side, and an unexplored area beyond: north and south,
// of 8 hexes (6 land, 2 sea) on the small board, 12 (9 land, 3 sea) on the large one for five and six seats (about one and a half times as big).
const ROWS = {
  small: ["~ f f f ~", "f f f f f ~", "~ ~ ~ ~ ~ ~ ~", "~ ~ h h h ~ ~ ~", "~ ~ h h h h ~ ~ ~", "~ ~ h h h ~ ~ ~", "~ ~ ~ ~ ~ ~ ~", "f f f f f ~", "~ f f f ~"],
  large: ["~ f f f f ~", "~ f f f f f ~", "~ ~ f f f ~ ~ ~", "~ ~ ~ ~ ~ ~ ~ ~ ~", "~ ~ ~ h h h h ~ ~ ~", "~ ~ h h h h h h ~ ~ ~", "~ ~ ~ h h h h h ~ ~", "~ ~ ~ ~ ~ ~ ~ ~ ~", "~ ~ f f f ~ ~ ~", "~ f f f f f ~", "~ f f f f ~"],
};
// ours: the island's goods and numbers in reading order (top row to bottom, left to right); the stacks' land by good (Grain, Stone,
// Clay, Timber, Wool) and numbers, and how many of each stack is sea.
// unsure: the stacks' make-up (the original's is not known to us): the north one heavy in Timber, the south one in Grain.
const SETS = {
  small: { goods: [3, 0, 2, 4, 1, 3, 0, 2, 4, 1], nums: [8, 5, 10, 3, 9, 6, 4, 11, 5, 9], north: [1, 1, 1, 2, 1], south: [2, 1, 1, 1, 1], nNums: [2, 5, 6, 8, 9, 11], sNums: [3, 4, 5, 9, 10, 12], sea: 2 },
  large: { goods: [3, 0, 2, 4, 1, 3, 0, 4, 2, 1, 4, 2, 1, 3, 0], nums: [8, 5, 10, 9, 3, 6, 4, 11, 5, 9, 4, 10, 8, 6, 3], north: [2, 1, 2, 3, 1], south: [3, 1, 1, 2, 2], nNums: [2, 4, 5, 6, 8, 9, 10, 11, 12], sNums: [2, 3, 4, 5, 6, 8, 9, 10, 11], sea: 3 },
};
// the boards join the seafaring ones' tables, so the shape code builds them (their goods and numbers are dealt here, not there)
SEA_MAPS.landfall = { goal: 8, bonus: 0, opening: "home" };
for (const size of ["small", "large"]) {
  SEA_MAPS.landfall[size] = { radius: size === "small" ? 4 : 5, rows: ROWS[size] };
  const L = size === "small" ? LAYOUTS.base : LAYOUTS.big;
  LAYOUTS[`sea-landfall-${size}`] = { radius: SEA_MAPS.landfall[size].radius, deck: L.deck, bank: L.bank, ports: [], sea: true };
}

export const exploreOn = (o) => o.style === "classic" && o.explore === "landfall";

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
const roadAt = (p, s, c) => shapeFor(p).corners[c].edges.some((e) => p.road[e] === s);
const openAt = (p, s, c) => p.built[c] === NONE || p.built[c] === s;
export const shipsAt = (p) => { const n = new Map(); for (const sh of p.ex.ships) n.set(sh.at, (n.get(sh.at) ?? 0) + 1); return n; };
export const pipsAt = (p, c) => shapeFor(p).corners[c].hexes.reduce((n, i) => n + (p.land[i] ? WAYS[p.num[i]] : 0), 0);
export const mineOf = (p, s) => p.ex.ships.filter((sh) => sh.owner === s);
/** Settlers a seat has on the board: in its basins and holds. */
export const settlersOut = (p, s) => p.built.reduce((n, o, c) => n + (o === s ? p.ex.basin[c] : 0), 0) + mineOf(p, s).reduce((n, sh) => n + sh.cargo, 0);

/** Where a seat may lay a road: a free edge beside land and no hidden hex, from its own building, or its own road past no rival's. */
export function roadSpots(p, s) {
  const sh = shapeFor(p), out = [];
  sh.edges.forEach((e, n) => {
    if (p.road[n] !== NONE || !e.hexes.some((i) => p.land[i]) || e.hexes.some((i) => p.ex.hide[i])) return;
    if (e.ends.some((c) => p.built[c] === s || (openAt(p, s, c) && roadAt(p, s, c)))) out.push(n);
  });
  return out;
}
/** Where a seat may put a village by road: land corners its roads reach, with room, and no hidden hex beside. (Roads cannot cross the sea, so
 *  the first village in an unexplored area can only come by a settler ship.) */
export function villageSpots(p, s) {
  const sh = shapeFor(p), out = [];
  for (let c = 0; c < p.built.length; c++) if (roomAt(p, c) && roadAt(p, s, c) && sh.corners[c].hexes.some((i) => p.land[i]) && !hiddenAt(p, c)) out.push(c);
  return out;
}
/** Where a settler may land from a ship: a land corner with room, and no hidden hex beside it. */
export const landingAt = (p, c) => roomAt(p, c) && !hiddenAt(p, c) && shapeFor(p).corners[c].hexes.some((i) => p.land[i]);
/** Where a seat may put a ship: a free sea route beside one of its harbour villages and no hidden hex, with room (two ships to an edge). */
export function shipSpots(p, s) {
  const sh = shapeFor(p), n = shipsAt(p), out = [];
  sh.edges.forEach((e, k) => { if ((n.get(k) ?? 0) < 2 && seaRoute(p, k) && !e.hexes.some((i) => p.ex.hide[i]) && e.ends.some((c) => p.built[c] === s && p.city[c])) out.push(k); });
  return out;
}
/** Where a ship may go this turn: edges within its movement, over full edges (it may not stop on one) but not past an edge where it turns
 *  hexes over: it stops there, and cannot go on to an edge that is full. */
export function reach(p, ship) {
  const sh = shapeFor(p), near = adj(sh), count = shipsAt(p), dist = new Map([[ship.at, 0]]), queue = [ship.at], out = [];
  for (let k = 0; k < queue.length; k++) {
    const e = queue[k], d = dist.get(e);
    if (d >= ship.mp || (e !== ship.at && discovering(p, e))) continue;
    for (const n of near[e]) {
      if (dist.has(n) || !seaRoute(p, n)) continue;
      const full = (count.get(n) ?? 0) >= 2;
      if (full && discovering(p, n)) continue;
      dist.set(n, d + 1); queue.push(n);
      if (!full) out.push({ to: n, cost: d + 1 });
    }
  }
  return out;
}
/** Edge distances over sea routes from a set of edges (a multi-source search). */
export function seaDist(p, from) {
  const near = adj(shapeFor(p)), dist = new Map(from.map((e) => [e, 0])), queue = [...from];
  for (let k = 0; k < queue.length; k++) for (const n of near[queue[k]]) if (!dist.has(n) && seaRoute(p, n)) { dist.set(n, dist.get(queue[k]) + 1); queue.push(n); }
  return dist;
}
const harbourAt = (p, s, ship) => shapeFor(p).edges[ship.at].ends.filter((c) => p.built[c] === s && p.city[c]);

// ---- the first position -------------------------------------------------------------------------------------------------------
export function setupExplore(o, dice) {
  const seats = o.seats, layout = seaName("landfall", seats), L = LAYOUTS[layout], sh = shapeOf(layout), sb = seaBoard(layout), set = SETS[seats > 4 ? "large" : "small"];
  const n = sh.cells.length, zero = () => [0, 0, 0, 0, 0], duo = seats === 2, made = seats + (duo ? 2 : 0);
  const land = Array(n).fill(0), hide = Array(n).fill(0), area = Array(n).fill(0), good = Array(n).fill(NONE), num = Array(n).fill(0);
  const order = sh.cells.map((_, i) => i).filter((i) => sb.letter[i] === "h").sort((a, b) => sh.cells[a][1] - sh.cells[b][1] || sh.cells[a][0] - sh.cells[b][0]);
  if (order.length !== set.goods.length) throw new Error(`${layout}: ${order.length} island hexes`);
  order.forEach((i, k) => { land[i] = 1; good[i] = set.goods[k]; num[i] = set.nums[k]; });
  sh.cells.forEach(([, r], i) => { if (sb.letter[i] === "f") { hide[i] = 1; area[i] = r < 0 ? 1 : 2; } });
  const stack = (counts) => dice.shuffle([...counts.flatMap((k, g) => Array(k).fill(g)), ...Array(set.sea).fill(SEA)]);
  const first = dice.below(seats), each = (f) => Array.from({ length: seats }, f);
  const p = {
    style: o.style, classic: true, corner: true, layout, seats,
    rule: { goal: 8, hand: 7, limit: 40, roll: "sum", awards: false, plans: false, market: "fixed", build: seats >= 5 },
    land, good, num, port: sh.corners.map(() => NONE), quays: [], robber: NONE,
    hands: each(zero), bank: Array(5).fill(L.bank),
    built: sh.corners.map(() => NONE), city: sh.corners.map(() => 0), road: sh.edges.map(() => NONE),
    deck: [], held: each(() => []), fresh: each(() => []), vp: Array(seats).fill(0), knights: Array(seats).fill(0),
    army: NONE, longest: NONE, first, seat: first, active: first, step: 0, round: 1, rounds: 80,
    phase: "roll", opened: 0, last: NONE, then: "main", played: 0, free: 0, offers: 0, tried: [], ask: null, draft: null, builder: NONE, deal: "random", need: Array(seats).fill(0),
    roll: null, rolls: Array(13).fill(0), gained: each(zero), lit: [], over: null,
    ex: { name: "landfall", hide, area, tiles: [stack(set.north), stack(set.south)], nums: [dice.shuffle([...set.nNums]), dice.shuffle([...set.sNums])], ships: [], nextId: 0, basin: sh.corners.map(() => 0), gold: Array(seats).fill(2), bought: 0, cur: NONE },
  };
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
      p.ex.ships.push({ id: p.ex.nextId++, owner: s, at: lane[0], cargo: 1, mp: MOVE, boost: 0, done: 0 });
    }
  });
  return p;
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
    p.built.forEach((o, at) => { if (o === s && p.city[at] && !x.basin[at]) out.push({ do: "xsettler", at }); });
    for (const sh of mineOf(p, s)) if (!sh.cargo && harbourAt(p, s, sh).length) out.push({ do: "xsettler", ship: sh.id });
  }
  return out;
}
/** Loading, unloading and landing, which cost nothing: a settler in a basin beside an empty ship goes aboard (and back), a settler ship lands a village. */
function portMoves(p, s, out) {
  const left = piecesLeft(p, s), sh = shapeFor(p);
  for (const ship of mineOf(p, s)) {
    const here = harbourAt(p, s, ship);
    if (!ship.cargo && here.some((c) => p.ex.basin[c])) out.push({ do: "xload", ship: ship.id });
    if (ship.cargo && here.some((c) => !p.ex.basin[c])) out.push({ do: "xunload", ship: ship.id });
    if (ship.cargo && left.settlement > 0) for (const c of sh.edges[ship.at].ends) if (landingAt(p, c)) out.push({ do: "xland", ship: ship.id, at: c });
  }
  return out;
}
function sailMoves(p, s) {
  const h = p.hands[s], x = p.ex, out = [{ do: "end" }];
  if (x.cur !== NONE) out.push({ do: "xstop" });
  for (const ship of mineOf(p, s)) {
    if (ship.done || (x.cur !== NONE && ship.id !== x.cur)) continue;
    if (ship.mp > 0) for (const r of reach(p, ship)) out.push({ do: "xmove", ship: ship.id, to: r.to, cost: r.cost });
    if (!ship.boost && h[4] >= 1) out.push({ do: "xwool", ship: ship.id });
  }
  return portMoves(p, s, out);
}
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
  if (p.phase === "build") return buildMoves(p, s, [{ do: "end" }]); // building only: no trading, no gold buys, no sailing
  if (p.phase === "sail") return sailMoves(p, s); // once sailing starts: no trading and no building, but a settler may land
  const out = buildMoves(p, s, [{ do: "end" }]);
  if (mineOf(p, s).length) out.push({ do: "xsail" });
  portMoves(p, s, out);
  for (let g = 0; g < 5; g++) if (h[g] >= 3) {
    out.push({ do: "xgold", give: g });
    for (let w = 0; w < 5; w++) if (w !== g && p.bank[w] > 0) out.push({ do: "swap", give: g, get: w });
  }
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
  const sh = shapeFor(p), want = p.hands.map(() => [0, 0, 0, 0, 0]), hexes = [];
  p.land.forEach((l, i) => {
    if (!l || p.num[i] !== n) return;
    hexes.push(i);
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
  events.push({ kind: "harvest", n, got, hexes, gate: NONE, ...(short.length ? { short } : {}) });
  p.hands.forEach((_, s) => { if (inner.total(got[s]) === 0) { p.ex.gold[s]++; events.push({ kind: "comfort", seat: s, gold: 1 }); } });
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
    p.land[i] = 1; p.good[i] = tile; p.num[i] = x.nums[a].pop() ?? 0;
    let got = NONE;
    if (p.bank[tile] > 0) { p.hands[s][tile]++; p.bank[tile]--; got = tile; }
    events.push({ kind: "discover", seat: s, at: i, good: tile, num: p.num[i], got });
  }
}
/** A ship with nothing left to move (and no Wool to buy more) is done for the turn. */
function tidy(p, s, ship) {
  if (ship.mp <= 0 && (ship.boost || p.hands[s][4] < 1)) { ship.done = 1; if (p.ex.cur === ship.id) p.ex.cur = NONE; }
}
export function exploreApply(before, m, dice) {
  if (["put", "less", "clear", "offer", "counter", "accept", "refuse"].includes(m.do)) return cornerApply(before, m, dice);
  const p = structuredClone(before), s = p.seat, x = p.ex, events = [], shipOf = () => x.ships.find((sh) => sh.id === m.ship);
  switch (m.do) {
    case "roll": {
      const a = dice.die(), b = dice.die(), n = a + b;
      p.roll = [a, b]; p.rolls[n]++;
      events.push({ kind: "roll", seat: s, dice: [a, b], n, raid: n === 7 });
      if (n !== 7) { harvest(p, n, events); p.phase = "main"; break; }
      p.lit = []; // a 7: hands of more than seven lose half, rounded down, and nothing else happens
      p.need = p.hands.map((h) => (inner.total(h) > p.rule.hand ? Math.floor(inner.total(h) / 2) : 0));
      if (p.need.some((v) => v > 0)) { events.push({ kind: "spoils", lose: [...p.need] }); p.phase = "discard"; p.seat = inner.nextNeed(p, s); } else p.phase = "main";
      break;
    }
    case "discard": {
      p.hands[s][m.good]--; p.bank[m.good]++; p.need[s]--;
      events.push({ kind: "spoil", seat: s, good: m.good, left: p.need[s] });
      const next = inner.nextNeed(p, s);
      if (next === NONE) { p.seat = p.active; p.phase = "main"; } else p.seat = next;
      return { position: p, events };
    }
    case "road": inner.take(p, s, PRICE.road); p.road[m.at] = s; events.push({ kind: "road", seat: s, at: m.at }); break;
    case "settlement": inner.take(p, s, PRICE.settlement); p.built[m.at] = s; events.push({ kind: "settlement", seat: s, at: m.at }); break;
    case "xharbour": inner.take(p, s, HARBOUR); p.city[m.at] = 1; events.push({ kind: "harbour", seat: s, at: m.at }); break;
    case "xship": {
      inner.take(p, s, PRICE.ship);
      if (m.off !== undefined) x.ships = x.ships.filter((sh) => sh.id !== m.off);
      x.ships.push({ id: x.nextId++, owner: s, at: m.at, cargo: 0, mp: MOVE, boost: 0, done: 0 }); // a ship built this turn may sail
      events.push({ kind: "ship", seat: s, at: m.at, ...(m.off !== undefined ? { off: m.off } : {}) });
      break;
    }
    case "xsettler": {
      inner.take(p, s, PRICE.settlement);
      if (m.ship !== undefined) shipOf().cargo = 1; else x.basin[m.at] = 1;
      events.push({ kind: "settler", seat: s, ...(m.ship !== undefined ? { ship: m.ship } : { at: m.at }) });
      break;
    }
    case "xgold": p.hands[s][m.give] -= 3; p.bank[m.give] += 3; x.gold[s]++; events.push({ kind: "swap", seat: s, give: m.give, get: NONE, n: 3 }); break;
    case "swap": p.hands[s][m.give] -= 3; p.bank[m.give] += 3; p.hands[s][m.get]++; p.bank[m.get]--; events.push({ kind: "swap", seat: s, give: m.give, get: m.get, n: 3 }); break;
    case "xbuy": x.gold[s] -= GOLD_COST; x.bought++; p.hands[s][m.good]++; p.bank[m.good]--; events.push({ kind: "buy", seat: s, good: m.good }); break;
    case "xsail": p.phase = "sail"; p.draft = null; x.cur = NONE; events.push({ kind: "sailing", seat: s }); break;
    case "xmove": {
      const ship = shipOf(), from = ship.at;
      ship.at = m.to; ship.mp -= m.cost; x.cur = ship.id;
      events.push({ kind: "sail", seat: s, ship: ship.id, from, at: m.to, cost: m.cost });
      if (discovering(p, m.to)) { discover(p, s, m.to, events); ship.mp = 0; ship.done = 1; x.cur = NONE; } else tidy(p, s, ship); // turning hexes over ends the move
      break;
    }
    case "xwool": { const ship = shipOf(); p.hands[s][4]--; p.bank[4]++; ship.mp += BOOST; ship.boost = 1; events.push({ kind: "wool", seat: s, ship: ship.id }); break; }
    case "xstop": { const ship = x.ships.find((sh) => sh.id === x.cur); ship.done = 1; x.cur = NONE; events.push({ kind: "stop", seat: s, ship: ship.id }); break; }
    case "xload": case "xunload": {
      const ship = shipOf(), c = harbourAt(p, s, ship).find((k) => (m.do === "xload" ? x.basin[k] : !x.basin[k]));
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
      x.bought = 0;
      for (const ship of x.ships) if (ship.owner === p.active) { ship.mp = MOVE; ship.boost = 0; ship.done = 0; }
      inner.start(p, events);
      return { position: p, events };
    }
    default: throw new Error(`no such move: ${m.do}`);
  }
  inner.settle(p, events);
  return { position: p, events };
}
