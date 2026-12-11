// SPDX-License-Identifier: AGPL-3.0-or-later
// The traders add-on's barbarian attack scenario (ruling 200), on Traditional without the seafaring or cities add-ons, the
// fishermen, the rivers or the caravans: raiders land on the coast each time someone builds, take hexes and the buildings
// beside them, and the players' knights march out from the castle to drive them off. traders.js calls in here; nothing here
// imports it back.
//   - The board: the castle and the desert (on the 5-6 board a castle of two hexes, a desert and an oasis, which is a second
//     desert) sit on the outer ring, ours: the castle where the walk round the coast starts, the waste hexes spread round it.
//     The other outer hexes are the coastal hexes; the inner hexes produce as ever. Their goods and numbers are the rules'
//     own counts, laid at random (the 6s and 8s apart, as in a dealt island).
//   - No bandit, no Largest Army, no Progress cards: the scenario's own deck of 26 instead (14 to place a knight at the
//     castle, 4 to place one anywhere, 4 to move 2 raiders and take 2 gold, 4 to take a raider prisoner), each played the
//     moment it is bought and then laid aside; the laid-aside cards are shuffled again when the deck runs out.
//   - Setup: one raider each on the coastal hexes showing 2 and 12. The second opening building is a town, still giving one
//     good a hex. The goal is 2 higher.
//   - Each village built or raised to a town (not in the opening) brings a landing: three rolls, each not 7 and none the same,
//     each putting a raider on the coastal hex with that number (both of them, for a 5 or 9 on the 5-6 board), unless it
//     holds three. 30 raiders (42 on the 5-6 board); with none left in the supply, none land.
//   - A coastal hex with three raiders is taken: its number is hidden, it yields nothing, takes no more raiders, and no road
//     may be built on its edges or village on its corners. A building with no untaken land hex beside it (the castle and the
//     waste are never taken) is taken too: it scores nothing and its harbour cannot be used.
//   - At the end of the turn, after trading and building, each of the player's knights may march up to 3 edges (5 for 1
//     Grain), passing any piece but ending on no knight and on no castle edge. Then each coastal hex, round from the one
//     beside the castle, is won when its knights outnumber its raiders: the raiders become prisoners (one player alone takes
//     them all; several take one each, a roll deciding who goes without when there are too few, and the one with the most
//     knights there, by a roll on a tie, the last one), the losers of a roll take 3 gold, the hex is free, and a die picks one
//     of its three pairs of parallel edges: the knights there fall, each bringing its owner 3 gold. Every 2 prisoners score 1.
//   - A 7: hands over seven are halved as ever, then the roller takes a good, drawn blind, from a player of their choice.
//   - Gold: 2 buy a good, twice a turn, in the main part of the turn; 4 alike (3 at a 3:1 harbour) buy 1. A 7 and the
//     bandit's raids never count or take it.
//   - Five and six: the march and the victories come before the building phase; a knight placed in the building phase
//     marches off the castle at the end of that player's building turn; no gold is spent in it.
// unsure rule: a knight shares an edge with a road or ship (it may not end on another knight only).
// unsure rule: a knight card with no free edge or no knight left in the box is laid aside with nothing placed.
// unsure rule: the raider-moving card must be used in full when it can; a raider comes from the supply only when no hex
//   other than the ones already used holds one.
// gap: gold cannot be traded between players.
import { ANY, DESERT, NONE, PRICE, inner, shapeFor, spiralOf } from "./corner.js";
import { caravansOn } from "./caravans.js";
import { fishOn } from "./fish.js";
import { numbersOn, riversOn } from "./rivers.js";

const { take, canPay, settle } = inner;
export const KNIGHTS = 6, HOLD = 3, RAIDERS = { base: 30, big: 42 }, RAID_GOAL = 2, ROLLS = 3, STEPS = 3, LONG_STEPS = 5;
export const PAY = 3, SHIFT_GOLD = 2, GOLD_BUY = 2, GOLD_BUYS = 2, PER_POINT = 2, GRAIN = 0;
/** The scenario's deck: knight at the castle, knight anywhere, move two raiders, take a prisoner. */
export const RAID_DECK = { dub: 14, swift: 4, shift: 4, capture: 4 };
/** The coastal and inner hexes' goods, counted good by good (Grain, Stone, Clay, Timber, Wool), and their numbers. */
const COAST_TILES = { base: [2, 1, 2, 2, 3], big: [2, 2, 3, 3, 2] }, INNER_TILES = { base: [2, 2, 1, 1, 1], big: [4, 3, 2, 2, 3] };
const COAST_NUMS = { base: [2, 3, 4, 5, 6, 8, 9, 10, 11, 12], big: [2, 3, 4, 5, 5, 6, 8, 9, 9, 10, 11, 12] };
const INNER_NUMS = { base: [3, 4, 5, 6, 8, 9, 10], big: [3, 3, 4, 4, 5, 6, 6, 8, 8, 9, 10, 10, 11, 11] };
/** Where the castle and the waste sit on the walk round the coast (ours). */
const CASTLE_AT = { base: [0], big: [0, 1] }, WASTE_AT = { base: [6], big: [7, 11] };
export const RAID_MOVES = ["muster", "bknight", "bshift", "capture", "paygold", "getgold", "march"];

export const barbariansOn = (o) => o.barbarians === "on" && !fishOn(o) && !riversOn(o) && !caravansOn(o) && (o.sea ?? "off") === "off" && o.cities !== "on";

export function setupBarbarians(p, o, dice) {
  const sh = shapeFor(p), L = p.layout === "big" ? "big" : "base", land = (i) => Boolean(p.land[i]);
  const shore = sh.cells.flatMap((_, i) => (land(i) && (sh.near[i].length < 6 || sh.near[i].some((j) => !land(j))) ? [i] : []));
  const ring = spiralOf(sh, Math.min(...shore)).slice(0, shore.length);
  const castle = CASTLE_AT[L].map((k) => ring[k]), waste = WASTE_AT[L].map((k) => ring[k]);
  const coast = ring.filter((i) => !castle.includes(i) && !waste.includes(i)), mid = sh.cells.flatMap((_, i) => (land(i) && !ring.includes(i) ? [i] : []));
  const good = sh.cells.map(() => NONE), pile = (t) => dice.shuffle(t.flatMap((n, g) => Array(n).fill(g)));
  const ct = pile(COAST_TILES[L]), it = pile(INNER_TILES[L]);
  coast.forEach((i) => { good[i] = ct.pop(); }); mid.forEach((i) => { good[i] = it.pop(); });
  const hot = (num, i) => num[i] === 6 || num[i] === 8;
  let num;
  for (let t = 0; t < 60; t++) { // the 6s and 8s apart across the two rings too, when a try finds it
    num = sh.cells.map(() => 0);
    numbersOn(sh, coast, [...COAST_NUMS[L]], num, dice);
    numbersOn(sh, mid, [...INNER_NUMS[L]], num, dice);
    if (!mid.some((i) => hot(num, i) && sh.near[i].some((j) => hot(num, j)))) break;
  }
  const bar = sh.cells.map(() => 0);
  let supply = RAIDERS[L];
  for (const i of coast) if (num[i] === 2 || num[i] === 12) { bar[i] = 1; supply--; }
  const deck = dice.shuffle(Object.entries(RAID_DECK).flatMap(([k, n]) => Array(n).fill(k)));
  const ba = { castle, waste, coast, nums: [...num], bar, supply, knight: sh.edges.map(() => NONE), prisoners: Array(p.seats).fill(0), gold: Array(p.seats).fill(0), spent: 0, deck, laid: [], march: null, marched: [], back: null, shift: [], fallen: sh.corners.map(() => 0) };
  return { ...p, good, num, robber: NONE, deck: [], ba, rule: { ...p.rule, goal: p.rule.goal + RAID_GOAL } };
}

/** The hexes taken, the numbers hidden on them, and the buildings taken with them. */
export function sync(p) {
  const ba = p.ba, sh = shapeFor(p);
  for (const i of ba.coast) p.num[i] = ba.bar[i] >= HOLD ? 0 : ba.nums[i];
  ba.fallen = sh.corners.map((c) => { const hx = c.hexes.filter((i) => p.land[i]); return hx.length && hx.every((i) => ba.bar[i] >= HOLD) ? 1 : 0; });
}
export const taken = (p, i) => p.ba.bar[i] >= HOLD;
/** A seat's points from the raids: 1 for every 2 prisoners, less what its taken buildings would score. */
export const barbarianPoints = (p, s) => Math.floor(p.ba.prisoners[s] / PER_POINT) - p.built.reduce((n, o, c) => n + (o === s && p.ba.fallen[c] ? (p.city[c] ? 2 : 1) : 0), 0);
export const knightsLeft = (p, s) => KNIGHTS - p.ba.knight.filter((o) => o === s).length;
export const castleEdges = (p) => new Set(p.ba.castle.flatMap((i) => shapeFor(p).hexEdges[i]));
export const goldRate = (p, s) => (p.built.some((o, c) => o === s && p.port[c] === ANY && !p.ba.fallen[c]) ? 3 : 4);
const landEdge = (p, e) => shapeFor(p).edges[e].hexes.some((i) => p.land[i]);

/** Edges a knight reaches from `from`, with the fewest steps to each, up to five. */
function reach(p, from) {
  const sh = shapeFor(p), d = new Map([[from, 0]]), q = [from];
  while (q.length) {
    const e = q.shift();
    if (d.get(e) >= LONG_STEPS) continue;
    for (const c of sh.edges[e].ends) for (const f of sh.corners[c].edges) if (!d.has(f) && landEdge(p, f)) { d.set(f, d.get(e) + 1); q.push(f); }
  }
  return d;
}
/** The march: each knight once, up to 3 edges or 5 for a Grain; in the building phase, only the knights on the castle. The
 *  player stops when no knight left on a castle edge can still leave it. */
export function marchMoves(p) {
  const s = p.seat, ba = p.ba, home = castleEdges(p), out = [];
  let stuck = false;
  ba.knight.forEach((o, e) => {
    if (o !== s || ba.marched.includes(e) || (ba.march === "build" && !home.has(e))) return;
    const go = [];
    for (const [to, n] of reach(p, e)) if (n > 0 && ba.knight[to] === NONE && !home.has(to)) {
      if (n <= STEPS) go.push({ do: "march", from: e, to });
      else if (p.hands[s][GRAIN] > 0) go.push({ do: "march", from: e, to, grain: 1 });
    }
    if (home.has(e) && go.length) stuck = true;
    out.push(...go);
  });
  if (!stuck) out.push({ do: "halt" });
  return out;
}

/** The add-on's changes to the moves of the game below: the 7 takes from a player, nothing on taken hexes, the scenario's
 *  cards, and gold. */
export function barbariansMoves(p, out) {
  const s = p.seat, ba = p.ba, sh = shapeFor(p);
  if (p.phase === "robber") {
    const from = Array.from({ length: p.seats }, (_, o) => o).filter((o) => o !== s && p.hands[o].some((v) => v > 0));
    return from.length ? from.map((f) => ({ do: "robber", at: NONE, from: f })) : [{ do: "robber", at: NONE }];
  }
  out = out.filter((m) => !(m.do === "road" && sh.edges[m.at].hexes.some((i) => taken(p, i))) && !(m.do === "settlement" && p.phase !== "open" && sh.corners[m.at].hexes.some((i) => taken(p, i))));
  if ((p.phase === "main" || p.phase === "build") && s < p.seats) {
    if ((ba.deck.length || ba.laid.length) && canPay(p.hands[s], PRICE.card)) out.push({ do: "muster" });
  }
  if (p.phase === "main") {
    if (ba.gold[s] >= GOLD_BUY && ba.spent < GOLD_BUYS) for (let g = 0; g < 5; g++) if (p.bank[g] > 0) out.push({ do: "paygold", good: g });
    const r = goldRate(p, s);
    for (let g = 0; g < 5; g++) if (p.hands[s][g] >= r) out.push({ do: "getgold", give: g });
  }
  return out;
}

/** The choices a card asks of the one who bought it. */
export function raidAsks(p, t) {
  const ba = p.ba, sh = shapeFor(p);
  if (t.kind === "knight") {
    if (knightsLeft(p, t.seat) <= 0) return [];
    const where = t.where === "castle" ? [...castleEdges(p)] : sh.edges.map((_, e) => e).filter((e) => landEdge(p, e));
    return where.filter((e) => ba.knight[e] === NONE).sort((a, b) => a - b).map((at) => ({ do: "bknight", at }));
  }
  if (t.kind === "capture") return ba.coast.filter((i) => ba.bar[i] > 0).map((at) => ({ do: "capture", at }));
  if (t.kind === "bshift") {
    const used = ba.shift.flatMap((x) => [x.from, x.to]), held = ba.coast.filter((i) => ba.bar[i] > 0 && !used.includes(i));
    const froms = held.length ? held : ba.supply > 0 ? [NONE] : [];
    return froms.flatMap((from) => ba.coast.filter((to) => to !== from && !used.includes(to) && ba.bar[to] < HOLD).map((to) => ({ do: "bshift", from, to })));
  }
  return [];
}

/** A card from the scenario's deck, the laid-aside cards shuffled again when it runs out. */
function drawCard(p, dice) {
  const ba = p.ba;
  if (!ba.deck.length) { ba.deck = dice.shuffle(ba.laid); ba.laid = []; }
  return ba.deck.pop();
}
/** A move of the add-on's own. Returns the asks to queue (a card's choices). */
export function barbariansApply(p, m, events, dice) {
  const ba = p.ba, s = p.seat;
  switch (m.do) {
    case "muster": {
      take(p, s, PRICE.card);
      let k = drawCard(p, dice);
      // a prisoner card with no raider on the coast is laid aside and another drawn (unless only such cards are left)
      for (let n = ba.deck.length + ba.laid.length; k === "capture" && !ba.coast.some((i) => ba.bar[i] > 0) && n > 0; n--) { ba.laid.push(k); events.push({ kind: "muster", seat: s, card: k, again: true }); k = drawCard(p, dice); }
      ba.laid.push(k);
      events.push({ kind: "muster", seat: s, card: k });
      if (k === "dub" || k === "swift") return [{ seat: s, kind: "knight", where: k === "dub" ? "castle" : "any" }];
      if (k === "shift") { ba.gold[s] += SHIFT_GOLD; ba.shift = []; return [{ seat: s, kind: "bshift" }, { seat: s, kind: "bshift" }]; }
      return [{ seat: s, kind: "capture" }];
    }
    case "bknight": ba.knight[m.at] = s; events.push({ kind: "bknight", seat: s, at: m.at }); return [];
    case "capture": ba.bar[m.at]--; ba.prisoners[s]++; events.push({ kind: "capture", seat: s, at: m.at }); sync(p); return [];
    case "bshift":
      if (m.from === NONE) ba.supply--; else ba.bar[m.from]--;
      ba.bar[m.to]++; ba.shift.push({ from: m.from, to: m.to });
      events.push({ kind: "bshift", seat: s, from: m.from, at: m.to });
      sync(p); return [];
    case "paygold": ba.gold[s] -= GOLD_BUY; ba.spent++; p.hands[s][m.good]++; p.bank[m.good]--; events.push({ kind: "paygold", seat: s, good: m.good }); return [];
    case "getgold": { const r = goldRate(p, s); p.hands[s][m.give] -= r; p.bank[m.give] += r; ba.gold[s]++; events.push({ kind: "getgold", seat: s, give: m.give, n: r }); return []; }
    case "march":
      ba.knight[m.from] = NONE; ba.knight[m.to] = s; ba.marched.push(m.to);
      if (m.grain) take(p, s, [1, 0, 0, 0, 0]);
      events.push({ kind: "march", seat: s, from: m.from, at: m.to, ...(m.grain ? { grain: true } : {}) });
      return [];
    default: throw new Error(`no such move: ${m.do}`);
  }
}

/** A landing: three rolls, each not 7 and none the same; a raider on each untaken coastal hex with that number. */
function landing(p, events, dice) {
  const ba = p.ba, rolls = [], at = [];
  if (ba.supply <= 0) return;
  while (rolls.length < ROLLS) { const n = dice.die() + dice.die(); if (n !== 7 && !rolls.includes(n)) rolls.push(n); }
  for (const n of rolls) for (const i of ba.coast) if (ba.nums[i] === n && ba.bar[i] < HOLD && ba.supply > 0) { ba.bar[i]++; ba.supply--; at.push(i); }
  sync(p);
  events.push({ kind: "landing", seat: p.seat, rolls, at, fell: [...new Set(at)].filter((i) => taken(p, i)) });
}
/** After each move: the opening's second building a town, a landing for each building, gold spent this turn cleared. */
export function barbariansAfter(p, before, m, events, dice) {
  for (const e of [...events]) {
    if (e.kind === "start" && before.phase === "open" && m.do === "settlement") p.city[m.at] = 1;
    if ((e.kind === "settlement" || e.kind === "city") && e.seat < p.seats && before.phase !== "open") landing(p, events, dice);
    if (e.kind === "done") p.ba.spent = 0;
  }
}

/** The victories, round the coast from the hex beside the castle. */
function victories(p, events, dice) {
  const ba = p.ba, sh = shapeFor(p), seats = Array.from({ length: p.seats }, (_, k) => (p.active + k) % p.seats);
  for (const i of ba.coast) {
    const n = ba.bar[i], eds = sh.hexEdges[i], on = eds.filter((e) => ba.knight[e] !== NONE);
    if (!n || on.length <= n) continue;
    const count = (o) => on.filter((e) => ba.knight[e] === o).length, who = seats.filter((o) => count(o) > 0);
    const got = Array(p.seats).fill(0), paid = Array(p.seats).fill(0);
    if (who.length === 1) got[who[0]] = n;
    else if (n >= who.length) {
      for (const o of who) got[o] = 1;
      if (n > who.length) { // the last one: the most knights there, a roll on a tie
        const top = Math.max(...who.map(count)), tops = who.filter((o) => count(o) === top), w = tops.length === 1 ? tops[0] : dice.pick(tops);
        got[w]++;
        for (const o of tops) if (o !== w) paid[o] += PAY;
      }
    } else { const order = dice.shuffle(who); order.forEach((o, k) => { if (k < n) got[o] = 1; else paid[o] += PAY; }); }
    ba.bar[i] = 0;
    const pair = dice.die() - 1, fell = on.filter((e) => eds.indexOf(e) % 3 === pair % 3);
    for (const e of fell) { paid[ba.knight[e]] += PAY; ba.knight[e] = NONE; }
    got.forEach((v, o) => { ba.prisoners[o] += v; ba.gold[o] += paid[o]; });
    events.push({ kind: "victory", at: i, got, paid, pair: pair % 3, fell: fell.length });
  }
  sync(p);
}
/** The end of a turn: the march (when the player has a knight to move), then the victories, then the game below ends the
 *  turn. endBase is the game below's apply. */
export function raidEnd(before, m, dice, endBase) {
  const p = structuredClone(before), ba = p.ba, events = [];
  if (m.do === "end") {
    ba.march = p.phase === "main" ? "turn" : "build"; ba.marched = []; ba.back = p.phase;
    if (marchMoves(p).some((x) => x.do === "march")) { p.phase = "march"; events.push({ kind: "marching", seat: p.seat }); return { position: p, events }; }
  }
  p.phase = ba.back;
  if (ba.march === "turn") {
    const was = p.tvp.map((_, o) => barbarianPoints(p, o));
    victories(p, events, dice);
    p.tvp = p.tvp.map((v, o) => v + barbarianPoints(p, o) - was[o]); // prisoners won on your own turn count at once
    settle(p, events);
  }
  ba.march = null; ba.marched = []; ba.back = null;
  if (p.over) return { position: p, events };
  const r = endBase(p, { do: "end" }, dice);
  return { position: r.position, events: [...events, ...r.events] };
}
