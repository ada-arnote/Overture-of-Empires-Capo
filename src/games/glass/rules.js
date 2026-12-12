// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty (working name). Hexes yield goods when their number is rolled. Build routes from hex to hex,
// depots and towns in the hexes they reach, trade, and race to a points total.
// Traditional (rules version 15, ruling 200 adds the traders add-on's fishermen and its later scenarios, off by default, 14 its game for two, 13 its variants, 12 the cities add-on, 11 the seafaring add-on; 10 was ruling 198, 9 added free trading, 8 was ruling 175) is the original's own game on corners and edges, in corner.js: this file hands
// it the work whenever a position says `corner`. The expansions (ships, harbours, seasons) belong to the hex-centre game only;
// Traditional has its own options: `deal`, how its island is laid, `sea`, the seafaring add-on and its scenario, `cities`, the cities add-on in cities.js, and `friendly`, `events` and `master` and `duo`, the traders add-on's variants in traders.js (all off by default). Custom is every switch of the hex-centre game by hand; its normal switches are
// what Traditional was until version 7 (a raid roll that spoils big hands and moves the toll gate, which takes a good; two
// awards; a lean opening; offers that stand, at one for one or up to three for one, and one counter-offer to each).
// Capo adds a market with falling prices and public charters.
import { hexBoard, joined } from "../hex.js";
import { DEALS, LAYOUTS, cornerApply, cornerMoves, cornerPoints, setupCorner } from "./corner.js";
import { SEAWAYS } from "./sea.js";
import { citiesApply, citiesMoves, setupCities } from "./cities.js";
import { setupTraders, tradersApply, tradersMoves, tradersOn } from "./traders.js";
import { exploreApply, exploreMoves, exploreOn, setupExplore } from "./explore.js";

export const NONE = -1, GOODS = ["Grain", "Stone", "Clay", "Timber"], WASTE = -1;
export const COST = { route: [0, 0, 2, 2], depot: [2, 2, 2, 0], town: [0, 4, 0, 4], plan: [1, 2, 0, 2], ship: [0, 2, 0, 2], harbour: [2, 0, 4, 0] }; // a depot gathers from seven hexes, so things cost more
export const PLANS = ["harvest", "works", "toll", "seal"];
/** How many of each plan the deck holds. A plan costs five goods; the toll plans are left out when there is no toll gate. */
export const DECK = { harvest: 5, works: 5, toll: 5, seal: 6 };
/** The least that wins each award: routes in one joined network (the Great Road), toll plans played (the Toll Warden). Each is worth 2. */
export const AWARD = { road: 5, warden: 2 };
/** The numbers that come up most, kept apart on the island. */
export const BUSY = { sum: [6, 8], high: [5, 6] };
/** What an offer may be: so many of one good for so many of another, one side always a single good. */
export const TERMS = [[1, 1], [2, 1], [3, 1], [1, 2], [1, 3]];
const SIZES = { small: { radius: 5, land: 0 }, medium: { radius: 7, land: 0 }, large: { radius: 8, land: 24 } };
/** What the rule sets set. Custom takes each of these as it is given. */
export const SWITCHES = {
  size: { values: Object.keys(SIZES), normal: "medium" }, roll: { values: ["sum", "high"], normal: "sum" }, goal: { values: [8, 9, 10, 11, 12, 14], normal: 10 },
  market: { values: ["fixed", "falling"], normal: "fixed" }, charters: { values: [false, true], normal: false }, gate: { values: [false, true], normal: true },
  plans: { values: [false, true], normal: true }, offers: { values: [0, 1, 2, 3], normal: 2 }, limit: { values: [12, 16, 24, 40], normal: 40 }, actions: { values: [3, 99], normal: 99 },
  order: { values: ["fixed", "rotate"], normal: "fixed" }, // rotate: the first seat moves on each round
  hand: { values: [0, 9, 12, 16], normal: 12 }, // on a raid roll, a hand of more goods than this spoils by half; 0: never
  awards: { values: [false, true], normal: true }, // the Great Road and the Toll Warden
  opening: { values: ["lean", "full"], normal: "lean" }, // the second depot starts you with one of each good beside it, or one for every hex
  spare: { values: [0, 2, 3], normal: 0 }, // the gentle gate: it takes nothing from a seat with this many points or fewer; 0: it takes from anyone
};
// Traditional is not a set of switches: it is the corner game (corner.js). Custom's normal switches are version 7's Traditional.
const SETS = {
  ours: () => ({ size: "small", roll: "high", goal: 14, market: "falling", charters: true, gate: false, plans: false, offers: 1, limit: 16, actions: 3, order: "fixed", hand: 0, awards: false, opening: "full", spare: 0 }),
};
export const EXPANSIONS = ["ships", "harbours", "seasons"];
const off = { values: [false, true], normal: false };

// a small island grows by one ring at six seats, or its land would not fit inside the rim
const radiusOf = (size, seats) => SIZES[size].radius + (size === "small" && seats > 5 ? 1 : 0);
export const boardOf = (p) => hexBoard(p.corner ? LAYOUTS[p.layout].radius : radiusOf(p.rule.size, p.seats));
export const goalOf = (p) => p.rule.goal;
const add = (a, b, k = 1) => a.map((v, i) => v + k * b[i]);
export const canPay = (hand, cost) => hand.every((v, i) => v >= cost[i]);
export const total = (hand) => hand.reduce((n, v) => n + v, 0);
/** A hand after a harvest plan: two more of each of the two goods it holds least of. */
export const harvestOf = (h) => { const need = [0, 1, 2, 3].sort((a, b) => h[a] - h[b] || a - b).slice(0, 2); return h.map((v, g) => v + (need.includes(g) ? 2 : 0)); };
/** The raid roll: a 7 when two dice are added, doubles when the higher die counts. */
export const raidRoll = (rule, [a, b]) => (rule.roll === "sum" ? a + b === 7 : a === b);

/** Points: depots, towns, seals, charters, two for joining two ports, two for each award held. */
export function pointsOf(p, s) {
  if (p.corner) return cornerPoints(p, s); // Traditional: settlements, cities, the two awards and the point cards held
  let n = p.seals[s] + 2 * p.charted[s] + (p.road === s ? 2 : 0) + (p.warden === s ? 2 : 0);
  p.depot.forEach((o, i) => { if (o === s) n += p.town[i] ? 2 : 1; });
  if (p.rule.charters && joinedPorts(p, s)) n += 2;
  return n;
}
/** Does a seat's network join two ports? */
export function joinedPorts(p, s) {
  const { near } = boardOf(p), mine = (i) => p.route[i].includes(s) || p.depot[i] === s;
  const seen = new Set();
  for (let i = 0; i < p.land.length; i++) {
    if (!mine(i) || seen.has(i) || p.port[i] === NONE) continue;
    const g = joined(near, i, mine);
    for (const c of g) seen.add(c);
    if (g.filter((c) => p.port[c] !== NONE).length >= 2) return true;
  }
  return false;
}
/** The most routes a seat has in one joined network of its routes and depots: what the Great Road counts. */
export function roadOf(p, s) {
  const { near } = boardOf(p), mine = (i) => p.route[i].includes(s) || p.depot[i] === s, seen = new Set();
  let most = 0;
  for (let i = 0; i < p.land.length; i++) {
    if (seen.has(i) || !p.route[i].includes(s)) continue;
    const g = joined(near, i, mine);
    for (const c of g) seen.add(c);
    most = Math.max(most, g.filter((c) => p.route[c].includes(s)).length);
  }
  return most;
}
/** Hexes a seat's routes and depots reach. */
export function reachOf(p, s) {
  const out = new Set();
  p.land.forEach((l, i) => { if (p.route[i].includes(s) || p.depot[i] === s) out.add(i); });
  return out;
}
/** Where a seat may put a route: land (or sea with ships) beside what it reaches, without its own route already. */
export function routeSpots(p, s) {
  const { near } = boardOf(p), mine = reachOf(p, s), out = new Set();
  for (const i of mine) for (const m of near[i]) if (!p.route[m].includes(s) && p.depot[m] !== s && (p.land[m] || (p.ships && near[m].some((x) => p.land[x])))) out.add(m);
  return [...out].sort((a, b) => a - b);
}
/** Where a seat may put a depot: land it reaches (or anywhere in the opening), with no depot on it or beside it. */
export function depotSpots(p, s, opening = false) {
  const { near } = boardOf(p), mine = reachOf(p, s);
  return p.land.flatMap((l, i) => (l && p.depot[i] === NONE && near[i].every((m) => p.depot[m] === NONE) && (opening || mine.has(i)) ? [i] : []));
}
/** Rivals the toll gate can take from at a hex: a depot on it or beside it, a good in hand, and more points than the gentle gate spares. */
export function victims(p, s, at) {
  const { near } = boardOf(p), out = new Set();
  for (const c of [at, ...near[at]]) { const o = p.depot[c]; if (o !== NONE && o !== s && total(p.hands[o]) > 0 && pointsOf(p, o) > p.rule.spare) out.add(o); }
  return [...out].sort((a, b) => a - b);
}
/** How many of a good a seat gives at the market for one of any other. */
export function rateOf(p, s, good) {
  let r = p.rule.market === "fixed" ? (p.event === "fair trade" ? 3 : 4) : 99;
  p.depot.forEach((o, i) => { if (o === s && p.port[i] !== NONE) r = Math.min(r, p.port[i] === good ? 2 : 3); if (o === s && p.harbour[i]) r = Math.min(r, 2); });
  return r;
}
/** What one good sells for at a falling market, in coin. */
export const priceOf = (p, good) => Math.max(1, 3 - p.sold[good]);
/** What a seat gets for selling one good: the market price, one more at a port or harbour it holds (two at a port for
 * that good), and one more in a season of fair trade. */
export function sellPrice(p, s, good) {
  let extra = 0;
  p.depot.forEach((o, i) => { if (o === s && p.port[i] !== NONE) extra = Math.max(extra, p.port[i] === good ? 2 : 1); if (o === s && p.harbour[i]) extra = Math.max(extra, 1); });
  return priceOf(p, good) + extra + (p.event === "fair trade" ? 1 : 0);
}

const dealKey = (to, give, get, n, k) => [to, give, get, n, k].join(" ");
/** Goods change hands: n of one good from the one who offered, k of the other back. */
function trade(p, from, to, d) { p.hands[from][d.give] -= d.n; p.hands[from][d.get] += d.k; p.hands[to][d.give] += d.n; p.hands[to][d.get] -= d.k; }
const copy = (p) => ({ ...p, hands: p.hands.map((h) => [...h]), coin: [...p.coin], route: p.route.map((r) => [...r]), depot: [...p.depot], town: [...p.town], harbour: [...p.harbour], deck: [...p.deck], held: p.held.map((h) => [...h]), seals: [...p.seals], charted: [...p.charted], sold: [...p.sold], charter: p.charter.map((c) => [...c]), offers: p.offers, roll: p.roll && [...p.roll], ask: p.ask ? { ...p.ask } : null, rolls: [...p.rolls], gained: p.gained.map((g) => [...g]), tried: [...p.tried], deals: p.deals.map((d) => ({ ...d })), spoil: [...p.spoil], back: p.back ? { ...p.back } : null, tolls: [...p.tolls], lit: [...p.lit] });

/** The harvest. Every hex with the number gives one good to each depot on it or beside it; a town on that hex takes two.
 * (Version 6: a town took two from every hex beside it too, and a four-player game ran 11 rounds at the median.) */
function harvest(p, n, double, events) {
  const { near } = boardOf(p), got = p.hands.map(() => [0, 0, 0, 0]), hexes = [];
  p.land.forEach((l, i) => {
    if (!l || p.num[i] !== n || p.gate === i || p.good[i] === WASTE) return;
    hexes.push(i);
    for (const c of [i, ...near[i]]) if (p.depot[c] !== NONE) got[p.depot[c]][p.good[i]] += (p.town[c] && c === i ? 2 : 1) * (double ? 2 : 1);
  });
  got.forEach((g, s) => { p.hands[s] = add(p.hands[s], g); p.gained[s] = add(p.gained[s], g); });
  p.lit = hexes;
  events.push({ kind: "harvest", n, got, hexes, gate: p.gate !== NONE && p.num[p.gate] === n ? p.gate : NONE });
}
/** The first seat, from `from` on in turn order, that still has goods to lose to spoilage; or NONE. */
function spoiler(p, from) {
  for (let k = 0; k < p.seats; k++) { const s = (from + k) % p.seats; if (p.spoil[s] > 0) return s; }
  return NONE;
}
/** The start of a seat's turn: the roll, the harvest, and on a raid roll spoilage and the toll gate. Changes p. */
function begin(p, dice, events) {
  p.left = p.rule.actions;
  p.offers = p.rule.offers;
  p.played = 0;
  p.free = 0;
  p.tried = [];
  p.sold = p.sold.map((v) => Math.max(0, v - 1));
  const a = dice.die(), b = dice.die(), n = p.rule.roll === "sum" ? a + b : Math.max(a, b), raid = raidRoll(p.rule, [a, b]);
  p.roll = [a, b];
  p.rolls[n]++;
  events.push({ kind: "roll", seat: p.seat, dice: [a, b], n, raid });
  harvest(p, n, p.rule.roll === "high" && a === b, events);
  p.phase = "main";
  if (p.event !== undefined) season(p, dice, events);
  if (!raid) return;
  const next = p.rule.gate ? "toll" : "main";
  p.spoil = p.hands.map((h) => (p.rule.hand && total(h) > p.rule.hand ? Math.floor(total(h) / 2) : 0));
  if (p.spoil.some((v) => v > 0)) {
    events.push({ kind: "spoils", lose: [...p.spoil] });
    p.back = { seat: p.seat, phase: next };
    p.phase = "spoil";
    p.seat = spoiler(p, p.seat);
  } else p.phase = next;
}
function season(p, dice, events) {
  if (p.step !== 0) return;
  p.event = dice.pick(["fair", "fair", "fair", "plenty", "drought", "fair trade"]);
  if (p.event === "plenty") p.hands = p.hands.map((h) => h.map((v, k) => v + (k === p.round % 4 ? 1 : 0)));
  if (p.event === "drought") p.hands = p.hands.map((h) => h.map((v, k) => (k === p.round % 4 ? Math.max(0, v - 1) : v)));
  if (p.event !== "fair") events.push({ kind: "season", what: p.event, good: p.round % 4 });
}
/** The awards go to the seat whose turn it is when it reaches the least or beats the holder. Only its count can have grown. */
function awards(p, events) {
  if (!p.rule.awards) return;
  for (const [key, count] of [["road", (s) => roadOf(p, s)], ["warden", (s) => p.tolls[s]]]) {
    const s = p.seat, was = p[key];
    if (was !== s && count(s) > (was === NONE ? AWARD[key] - 1 : count(was))) {
      p[key] = s;
      events.push({ kind: "award", what: key, seat: s, from: was, n: count(s) });
    }
  }
}
function finish(p, winners, why, events) {
  p.over = { winners, why };
  p.phase = "over";
  events.push({ kind: "end", winners, why });
}
function settle(p, events) {
  if (pointsOf(p, p.seat) >= goalOf(p)) finish(p, [p.seat], "reached the points", events);
}
/** Pass the turn. Offers still standing lapse when the round ends. Changes p. */
function pass(p, dice, events) {
  if (++p.step === p.seats) {
    p.step = 0;
    p.round++;
    if (p.deals.length) { events.push({ kind: "lapse", n: p.deals.length }); p.deals = []; }
    if (p.round > p.rounds) {
      const pts = Array.from({ length: p.seats }, (_, s) => pointsOf(p, s)), most = Math.max(...pts);
      return finish(p, pts.flatMap((v, s) => (v === most ? [s] : [])), "had the most points at the end", events);
    }
  }
  p.seat = (p.first + p.step + (p.rule.order === "rotate" ? p.round - 1 : 0)) % p.seats;
  return begin(p, dice, events);
}

/** The island: land grown from the middle, goods and numbers spread so that no two of the busiest numbers touch. */
/** Land grows with the number of players, so that everyone has room. */
export const landFor = (size, seats) => (size === "small" ? 20 + 8 * seats : 24 + 12 * seats + SIZES[size].land);
function island(rule, dice, seats) {
  const radius = radiusOf(rule.size, seats), land = landFor(rule.size, seats), b = hexBoard(radius), far = ([q, r]) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
  const dry = new Set([b.cells.findIndex((c) => far(c) === 0)]);
  while (dry.size < land) {
    const edge = [...new Set([...dry].flatMap((i) => b.near[i]))].filter((i) => !dry.has(i) && far(b.cells[i]) < radius);
    const v = (i) => b.near[i].filter((m) => dry.has(m)).length * 3 - far(b.cells[i]) + dice.below(6);
    dry.add(edge.map((i) => [v(i), i]).reduce((x, y) => (y[0] > x[0] ? y : x))[1]);
  }
  const cells = dice.shuffle([...dry]), wastes = Math.max(1, Math.round(land / 24)), good = b.cells.map(() => WASTE), num = b.cells.map(() => 0);
  cells.slice(wastes).forEach((c, k) => { good[c] = k % 4; });
  // numbers: how often each comes up, spread over the producing hexes, the busiest kept apart. Two dice added never put
  // a 7 on the island: a 7 is the raid roll.
  const faces = rule.roll === "sum" ? [2, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 12] : [1, 2, 2, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6];
  const busy = BUSY[rule.roll], work = cells.slice(wastes), list = [];
  while (list.length < work.length) list.push(...dice.shuffle(faces));
  const hot = list.slice(0, work.length).filter((x) => busy.includes(x)), cool = dice.shuffle(list.slice(0, work.length).filter((x) => !busy.includes(x)));
  // the busiest go first, on hexes none of which touch: the best of a few tries at picking hexes apart, then the
  // ones left over (only where too many of them come up to keep apart) where they touch the fewest
  let apart = [];
  for (let t = 0; t < 60 && apart.length < hot.length; t++) {
    const got = [], open = new Set(dice.shuffle(work));
    for (const c of open) if (got.length < hot.length && !b.near[c].some((m) => got.includes(m))) got.push(c);
    if (got.length > apart.length) apart = got;
  }
  while (apart.length < hot.length) apart.push(work.filter((c) => !apart.includes(c)).reduce((x, y) => (b.near[y].filter((m) => apart.includes(m)).length < b.near[x].filter((m) => apart.includes(m)).length ? y : x)));
  apart.forEach((c, k) => { num[c] = hot[k]; });
  work.filter((c) => !apart.includes(c)).forEach((c, k) => { num[c] = cool[k]; });
  // then each good about as much as another: swap goods between the most and least made until within 1.5 times
  const ways = (c) => (rule.roll === "sum" ? 6 - Math.abs(7 - num[c]) : 2 * num[c] - 1), made = [0, 1, 2, 3].map((g) => work.reduce((n, c) => n + (good[c] === g ? ways(c) : 0), 0));
  for (let t = 0; t < 40; t++) {
    const hi = made.indexOf(Math.max(...made)), lo = made.indexOf(Math.min(...made)), gap = made[hi] - made[lo];
    if (2 * made[hi] <= 3 * made[lo]) break;
    let best = null;
    for (const x of work) if (good[x] === hi) for (const y of work) if (good[y] === lo) { const d = ways(x) - ways(y); if (d > 0 && d < gap && (!best || Math.abs(gap - 2 * d) < Math.abs(gap - 2 * best[2]))) best = [x, y, d]; }
    if (!best) break;
    [good[best[0]], good[best[1]]] = [lo, hi];
    made[hi] -= best[2];
    made[lo] += best[2];
  }
  // ports on the coast, none beside another: the most of the best of a few tries, topped up only if the coast is short
  const coast = [...dry].filter((i) => b.near[i].length < 6 || b.near[i].some((m) => !dry.has(m))), port = b.cells.map(() => NONE), many = Math.max(4, Math.round(land / 9));
  let ports = [];
  for (let t = 0; t < 20 && ports.length < many; t++) {
    const got = [];
    for (const c of dice.shuffle(coast)) if (got.length < many && !b.near[c].some((m) => got.includes(m))) got.push(c);
    if (got.length > ports.length) ports = got;
  }
  ports.push(...coast.filter((c) => !ports.includes(c)).slice(0, many - ports.length));
  ports.forEach((c, k) => { port[c] = k < 4 ? k : 4; });
  return { land: b.cells.map((_, i) => (dry.has(i) ? 1 : 0)), good, num, port, gate: cells.slice(0, wastes)[0] };
}

export const glass = {
  id: "glass", version: "15",
  /** A plan (or, in Traditional, a development card) comes off a deck shuffled at setup, with no dice thrown: once seen, it is not taken back. */
  draws: (m) => m.do === "plan" || m.do === "card",
  options: {
    style: { values: ["classic", "ours", "custom"], normal: "classic" }, seats: { values: [2, 3, 4, 5, 6], normal: 3 },
    deal: { values: DEALS, normal: "random" }, // Traditional's island: at random, our fixed beginner island, or numbers in a spiral
    sea: { values: ["off", ...SEAWAYS], normal: "off" }, // Traditional's seafaring add-on (ruling 200): off, or one of its scenarios
    cities: { values: ["off", "on"], normal: "off" }, // Traditional's cities add-on (ruling 200)
    friendly: { values: ["off", "on"], normal: "off" }, events: { values: ["off", "on"], normal: "off" }, master: { values: ["off", "on"], normal: "off" }, duo: { values: ["off", "on"], normal: "off" }, fish: { values: ["off", "on"], normal: "off" }, rivers: { values: ["off", "on"], normal: "off" }, caravans: { values: ["off", "on"], normal: "off" }, barbarians: { values: ["off", "on"], normal: "off" }, wagons: { values: ["off", "on"], normal: "off" }, // the traders add-on's variants (duo: two seats only, not with cities)
    explore: { values: ["off", "landfall", "lairs", "fish", "spices", "all"], normal: "off" }, // the exploring add-on (explore.js): off, or a scenario; with it on, sea, cities and the traders' scenarios are ignored
    ...SWITCHES, ...Object.fromEntries(EXPANSIONS.map((x) => [x, off])),
  },
  setup(o, dice) {
    if (exploreOn(o)) return setupExplore(o, dice); // the exploring add-on (explore.js) has its own board and rules
    if (o.style === "classic") {
      const p = o.cities === "on" ? setupCities(setupCorner(o, dice), dice) : setupCorner(o, dice);
      return tradersOn(o) ? setupTraders(p, o, dice) : p;
    }
    const rule = SETS[o.style] ? SETS[o.style](o) : Object.fromEntries(Object.keys(SWITCHES).map((k) => [k, o[k]]));
    const isle = island(rule, dice, o.seats), first = dice.below(o.seats), n = isle.land.length, zero = () => Array(n).fill(0);
    const p = { style: o.style, classic: o.style !== "ours", rule, seats: o.seats, ...isle, gate: rule.gate ? isle.gate : NONE, ships: o.ships, harbours: o.harbours,
      hands: Array.from({ length: o.seats }, () => [0, 0, 0, 0]), coin: Array(o.seats).fill(rule.market === "falling" ? 2 : 0), route: Array.from({ length: n }, () => []), depot: Array(n).fill(NONE), town: zero(), harbour: zero(),
      deck: rule.plans ? dice.shuffle(PLANS.flatMap((k) => (k === "toll" && !rule.gate ? [] : Array(DECK[k]).fill(k)))) : [], held: Array.from({ length: o.seats }, () => []), seals: Array(o.seats).fill(0), charted: Array(o.seats).fill(0),
      sold: [0, 0, 0, 0], charter: rule.charters ? [0, 1, 2].map(() => dice.shuffle([0, 0, 1, 1, 2, 2, 3, 3]).slice(0, 6)) : [], first, seat: first, step: 0, round: 1, rounds: rule.limit, phase: "open", opened: 0, left: 0, offers: 0, played: 0, free: 0, roll: null, ask: null, over: null,
      rolls: Array(13).fill(0), gained: Array.from({ length: o.seats }, () => [0, 0, 0, 0]), tried: [], deals: [], spoil: Array(o.seats).fill(0), back: null, tolls: Array(o.seats).fill(0), road: NONE, warden: NONE, lit: [] };
    if (o.seasons) p.event = "fair";
    return p;
  },
  turn: (p) => (p.over ? null : p.seat),

  moves(p) {
    if (p.ex) return exploreMoves(p);
    if (p.traders) return tradersMoves(p);
    if (p.cities) return citiesMoves(p);
    if (p.corner) return cornerMoves(p);
    const s = p.seat, h = p.hands[s], out = [];
    if (p.phase === "answer") { // the asked player answers for themselves, or counters once: the same good, for another of theirs or on other terms
      const a = p.ask;
      if (a.countered) return [{ do: "accept" }, { do: "refuse" }];
      const list = [{ do: "accept" }, { do: "refuse" }, { do: "hold" }];
      for (let g = 0; g < 4; g++) if (g !== a.give) for (const [n, k] of TERMS) if (p.hands[a.from][a.give] >= n && h[g] >= k && !(g === a.get && n === a.n && k === a.k)) list.push({ do: "counter", get: g, n, k });
      return list;
    }
    if (p.phase === "spoil") return [0, 1, 2, 3].flatMap((good) => (h[good] > 0 ? [{ do: "spoil", good }] : []));
    if (p.phase === "open") {
      const spots = p.opened % 2 ? routeSpots(p, s).filter((i) => p.land[i]) : depotSpots(p, s, true), any = p.land.flatMap((l, i) => (l && p.depot[i] === NONE && !p.route[i].includes(s) ? [i] : [])); // a crowded island: anywhere free
      return (spots.length ? spots : any).map((at) => ({ do: p.opened % 2 ? "route" : "depot", at }));
    }
    if (p.phase === "toll") return p.land.flatMap((l, at) => {
      if (!l || at === p.gate || p.good[at] === WASTE) return [];
      const from = victims(p, s, at);
      return from.length ? from.map((f) => ({ do: "toll", at, from: f })) : [{ do: "toll", at }];
    });
    if (p.phase === "works") return routeSpots(p, s).map((at) => ({ do: "route", at, free: true }));
    out.push({ do: "end" });
    for (const d of p.deals) {
      if (d.from === s) out.push({ do: "withdraw", to: d.to, give: d.give, get: d.get, n: d.n, k: d.k });
      else if ((d.to === s || d.to === NONE) && h[d.get] >= d.k && p.hands[d.from][d.give] >= d.n) out.push({ do: "take", from: d.from, to: d.to, give: d.give, get: d.get, n: d.n, k: d.k });
    }
    if (p.left <= 0) return out;
    for (const at of routeSpots(p, s)) if (canPay(h, p.land[at] ? COST.route : COST.ship)) out.push({ do: "route", at });
    if (canPay(h, COST.depot)) for (const at of depotSpots(p, s)) out.push({ do: "depot", at });
    if (canPay(h, COST.town)) p.depot.forEach((o, at) => { if (o === s && !p.town[at]) out.push({ do: "town", at }); });
    if (p.harbours && canPay(h, COST.harbour)) p.depot.forEach((o, at) => { if (o === s && !p.harbour[at] && boardOf(p).near[at].some((m) => !p.land[m]) ) out.push({ do: "harbour", at }); });
    if (p.rule.plans && p.deck.length && canPay(h, COST.plan)) out.push({ do: "plan" });
    if (!p.played) for (const k of new Set(p.held[s])) out.push({ do: "use", plan: k });
    const mine = p.deals.filter((d) => d.from === s), open = p.offers > 0 && mine.length < p.rule.offers;
    for (let g = 0; g < 4; g++) {
      if (p.rule.market === "fixed") { const r = rateOf(p, s, g); if (h[g] >= r) for (let w = 0; w < 4; w++) if (w !== g) out.push({ do: "swap", give: g, get: w }); }
      else {
        if (h[g] > 0) out.push({ do: "sell", good: g });
        if (p.coin[s] >= 4) out.push({ do: "buy", good: g });
      }
      // an offer to one player, who answers now; or to anyone, which stands until taken, withdrawn or the round ends.
      // n of yours for k of theirs. One turned down is not made again the same turn.
      if (open && h[g] > 0) for (let o = NONE; o < p.seats; o++) if (o !== s) for (let w = 0; w < 4; w++) if (w !== g) for (const [n, k] of TERMS)
        if (h[g] >= n && (o === NONE || p.hands[o][w] >= k) && !mine.some((d) => d.to === o && d.give === g && d.get === w) && !p.tried.includes(dealKey(o, g, w, n, k))) out.push({ do: "offer", to: o, give: g, get: w, n, k });
    }
    if (p.rule.charters) p.charter.forEach((c, k) => { const need = [0, 1, 2, 3].map((g) => c.filter((x) => x === g).length); if (canPay(h, need)) out.push({ do: "charter", k }); });
    return out;
  },

  apply(before, m, dice) {
    if (before.ex) return exploreApply(before, m, dice);
    if (before.traders) return tradersApply(before, m, dice);
    if (before.cities) return citiesApply(before, m, dice);
    if (before.corner) return cornerApply(before, m, dice);
    const p = copy(before), s = p.seat, events = [];
    const spend = (cost) => { p.hands[s] = add(p.hands[s], cost, -1); };
    if (m.do === "depot") {
      p.depot[m.at] = s;
      if (p.phase === "open") {
        if (p.opened >= 2 * p.seats) { // the second depot starts you off: one of each good beside it, or one for each hex
          const got = [0, 0, 0, 0];
          for (const c of [m.at, ...boardOf(p).near[m.at]]) if (p.land[c] && p.good[c] !== WASTE) got[p.good[c]]++;
          p.hands[s] = add(p.hands[s], p.rule.opening === "lean" ? got.map((v) => Math.min(1, v)) : got);
        }
      } else { spend(COST.depot); p.left--; }
      events.push({ kind: "depot", seat: s, at: m.at });
    } else if (m.do === "route") {
      p.route[m.at].push(s);
      p.route[m.at].sort((a, b) => a - b);
      if (p.phase === "main") { spend(p.land[m.at] ? COST.route : COST.ship); p.left--; }
      events.push({ kind: "route", seat: s, at: m.at, sea: !p.land[m.at] });
      if (p.phase === "works" && --p.free <= 0) p.phase = "main";
      awards(p, events);
    } else if (m.do === "town") { spend(COST.town); p.town[m.at] = 1; p.left--; events.push({ kind: "town", seat: s, at: m.at }); }
    else if (m.do === "harbour") { spend(COST.harbour); p.harbour[m.at] = 1; p.left--; events.push({ kind: "harbour", seat: s, at: m.at }); }
    else if (m.do === "toll") { // the gate moves, and takes one good, drawn blind, from a rival beside it
      p.gate = m.at; p.phase = "main";
      let good = NONE;
      if (m.from !== undefined) {
        let r = dice.below(total(p.hands[m.from]));
        good = p.hands[m.from].findIndex((v) => (r -= v) < 0);
        p.hands[m.from][good]--; p.hands[s][good]++;
      }
      events.push({ kind: "toll", seat: s, at: m.at, from: m.from ?? NONE, good });
    } else if (m.do === "spoil") {
      p.hands[s][m.good]--; p.spoil[s]--;
      events.push({ kind: "spoil", seat: s, good: m.good, left: p.spoil[s] });
      const next = spoiler(p, s);
      if (next === NONE) { p.seat = p.back.seat; p.phase = p.back.phase; p.back = null; } else p.seat = next;
      return { position: p, events };
    } else if (m.do === "plan") { spend(COST.plan); const k = p.deck.pop(); if (k === "seal") p.seals[s]++; else p.held[s].push(k); p.left--; events.push({ kind: "plan", seat: s, seal: k === "seal" }); }
    else if (m.do === "use") {
      p.held[s].splice(p.held[s].indexOf(m.plan), 1);
      p.played = 1;
      if (m.plan === "harvest") p.hands[s] = harvestOf(p.hands[s]);
      if (m.plan === "works") { p.free = 2; if (routeSpots(p, s).length) p.phase = "works"; }
      if (m.plan === "toll" && p.gate !== NONE) { p.phase = "toll"; p.tolls[s]++; }
      events.push({ kind: "use", seat: s, plan: m.plan });
      if (m.plan === "toll") awards(p, events);
    } else if (m.do === "swap") { p.hands[s][m.give] -= rateOf(p, s, m.give); p.hands[s][m.get]++; events.push({ kind: "swap", seat: s, give: m.give, get: m.get, n: rateOf(before, s, m.give) }); }
    else if (m.do === "sell") { p.coin[s] += sellPrice(p, s, m.good); p.hands[s][m.good]--; p.sold[m.good]++; events.push({ kind: "sell", seat: s, good: m.good }); }
    else if (m.do === "buy") { p.coin[s] -= 4; p.hands[s][m.good]++; events.push({ kind: "buy", seat: s, good: m.good }); }
    else if (m.do === "offer") {
      p.offers--;
      if (m.to === NONE) { p.deals.push({ from: s, to: NONE, give: m.give, get: m.get, n: m.n, k: m.k }); events.push({ kind: "post", seat: s, to: NONE, give: m.give, get: m.get, n: m.n, k: m.k }); }
      else {
        // an offer to one player is a question: the turn goes to them, they take it, turn it down or leave it open, and it comes back
        p.ask = { from: s, to: m.to, give: m.give, get: m.get, n: m.n, k: m.k, phase: p.phase, countered: false };
        p.phase = "answer"; p.seat = m.to;
        events.push({ kind: "ask", seat: s, to: m.to, give: m.give, get: m.get, n: m.n, k: m.k });
        return { position: p, events };
      }
    } else if (m.do === "counter") { // the asked player names other terms; the one who offered says yes or no, and that is the end of it
      const a = p.ask;
      p.ask = { ...a, get: m.get, n: m.n, k: m.k, countered: true, was: dealKey(a.to, a.give, a.get, a.n, a.k) };
      p.seat = a.from;
      events.push({ kind: "counter", seat: a.to, to: a.from, give: a.give, get: m.get, n: m.n, k: m.k });
      return { position: p, events };
    } else if (m.do === "accept" || m.do === "refuse" || m.do === "hold") {
      const a = p.ask, yes = m.do === "accept" && p.hands[a.from][a.give] >= a.n && p.hands[a.to][a.get] >= a.k;
      if (yes) trade(p, a.from, a.to, a);
      if (m.do === "hold") { p.deals.push({ from: a.from, to: a.to, give: a.give, get: a.get, n: a.n, k: a.k }); events.push({ kind: "post", seat: a.from, to: a.to, give: a.give, get: a.get, n: a.n, k: a.k }); }
      else events.push({ kind: "offer", seat: a.from, to: a.to, give: a.give, get: a.get, n: a.n, k: a.k, yes, countered: a.countered });
      if (m.do === "refuse") p.tried.push(dealKey(a.to, a.give, a.get, a.n, a.k), ...(a.was ? [a.was] : [])); // neither is asked again this turn
      p.seat = a.from; p.phase = a.phase; p.ask = null;
      return { position: p, events };
    } else if (m.do === "take" || m.do === "withdraw") {
      const at = p.deals.findIndex((d) => d.from === (m.do === "take" ? m.from : s) && d.to === m.to && d.give === m.give && d.get === m.get), d = p.deals[at];
      p.deals.splice(at, 1);
      if (m.do === "take") trade(p, d.from, s, d);
      events.push({ kind: m.do, seat: s, from: d.from, to: d.to, give: d.give, get: d.get, n: d.n, k: d.k });
    } else if (m.do === "charter") {
      const c = p.charter[m.k];
      spend([0, 1, 2, 3].map((g) => c.filter((x) => x === g).length));
      p.charted[s]++;
      p.charter[m.k] = dice.shuffle([0, 0, 1, 1, 2, 2, 3, 3]).slice(0, 6);
      p.left--;
      events.push({ kind: "charter", seat: s });
    }
    if (p.phase === "open") {
      p.opened++;
      const round = Math.floor(p.opened / 2), back = round >= p.seats;
      // the second of two starts with one of each
      if (round >= 2 * p.seats) { if (p.seats === 2 && p.style !== "ours") p.hands[(p.first + 1) % 2] = p.hands[(p.first + 1) % 2].map((v) => v + 1); p.seat = p.first; begin(p, dice, events); } else if (p.opened % 2 === 0) p.seat = (p.first + (back ? 2 * p.seats - 1 - round : round)) % p.seats; // there and back, from a first player drawn by dice
      return { position: p, events };
    }
    if (m.do === "end") { events.push({ kind: "done", seat: s }); pass(p, dice, events); } else settle(p, events);
    return { position: p, events };
  },
  result: (p) => p.over,
};

/** Does a seat take a swap, by the plain rule? It gives what it has more of for what it has less of, keeps one, and never gives more goods than it gets. The easy bot answers by this alone. */
export function answer(p, seat, give, get, n = 1, k = 1) {
  const h = p.hands[seat];
  return h[get] >= k + 1 && h[give] <= h[get] - k && k <= n;
}
