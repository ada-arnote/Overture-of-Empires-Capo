// SPDX-License-Identifier: AGPL-3.0-or-later
// Traditional's traders add-on (ruling 200): the original's optional variants, each its own switch, on top of Traditional,
// the seafaring add-on or the cities add-on. A position says `traders`; this file wraps the game below it, as cities.js wraps
// corner.js, and hands every move it has no part in to that game.
//   friendly: the bandit may not stand beside a building of a seat with only two points; with nowhere left, it goes to the
//             waste (or stays), and takes nothing from a seat with two points.
//   events:   a deck of 36 number cards instead of the two dice, one card for each way two dice fall. Some cards carry an
//             event, which is settled first; then the card's number is rolled as the dice would have been. Five cards lie
//             under a New Year card: when it comes up, all 36 are shuffled again.
//   master:   the harbourmaster: a village at a harbour is one harbour point, a town two. The first seat with three takes the
//             card (2 points); a seat with more takes it from them. The goal is one higher.
//   duo:      the game for two: two neutral builders (seats 2 and 3, with no hands) start with a village each; building a road
//             or village builds one for a neutral too. Each turn rolls twice, the second sum differing from the first. Trade
//             tokens buy a forced swap of two goods or the bandit's return to the desert. Not with the cities add-on.
//   fish:     the fishermen scenario (fish.js): a lake, fishing grounds and fish tokens that buy small actions. With the game
//             for two, fish replace its tokens. Not with the seafaring or cities add-ons.
//   caravans: the caravans scenario (caravans.js): camels from an oasis, placed by a vote in Wool and Grain; buildings between
//             two camels score a point more, roads on them count twice for the Longest Road. The goal is 2 higher. Not with the
//             fishermen, rivers, seafaring or cities.
//   rivers:   the rivers scenario (rivers.js): rivers with bridges, coins for building beside them, the richest and poorest
//             players. Not with the fishermen, seafaring or cities.
//   barbarians: the barbarian attack scenario (barbarians.js): raiders land on the coast with each building, knights march
//             from the castle to drive them off for prisoners, and a deck of its own replaces the Progress cards. The goal is 2
//             higher. Not with the fishermen, rivers, caravans, seafaring or cities, nor in the game for two.
import { DESERT, LIMITS, NONE, cornerApply, cornerMoves, inner, piecesLeft, roadSpots, robbable, settleSpots, shapeFor, shownPoints } from "./corner.js";
import { citiesApply, citiesMoves } from "./cities.js";
import { fishAfter, fishApply, fishMoves, fishOn, setupFish } from "./fish.js";
import { bidMoves, camelMoves, caravanPoints, caravansAfter, caravansApply, caravansOn, setupCaravans } from "./caravans.js";
import { RAID_MOVES, barbarianPoints, barbariansAfter, barbariansApply, barbariansMoves, barbariansOn, marchMoves, raidAsks, raidEnd, setupBarbarians } from "./barbarians.js";
import { WAGON_MOVES, setupWagons, wagonPoints, wagonsAfter, wagonsAgain, wagonsApply, wagonsBegin, wagonsMoves, wagonsOn, wagonsRefill } from "./wagons.js";
import { riverPoints, riversAfter, riversApply, riversMoves, riversOn, setupRivers } from "./rivers.js";

const { canPay, settle, give } = inner;
const baseMoves = (p) => (p.cities ? citiesMoves(p) : cornerMoves(p));
const baseApply = (p, m, dice) => (p.cities ? citiesApply(p, m, dice) : cornerApply(p, m, dice));
const each = (p) => Array.from({ length: p.seats }, (_, s) => s);
/** Seats from the turn's player round the table. */
const fromActive = (p) => each(p).map((k) => (p.active + k) % p.seats);
const RES = [0, 1, 2, 3, 4];
/** Mending a road the quake broke: a Clay and a Timber. */
export const REPAIR = [0, 0, 1, 1, 0];
export const MASTER = 2, MASTER_AT = 3;

/** The events, by the number on the card: the rest of the cards with that number carry none. A 7 is the bandit's own card. */
const BY_SUM = { 2: ["plenty"], 3: ["conflict"], 4: ["flee", "flee"], 5: ["tourney", "advantage"], 6: ["plague", "quake", "neighbours"], 8: ["plague"], 9: ["calm"], 10: ["assist"], 11: ["assist"], 12: ["calm"] };
// unsure rule: which of the cards with a number carries the event (only what matters with the cities add-on's red die)
export const CARDS = Array.from({ length: 36 }, (_, k) => {
  const a = Math.floor(k / 6) + 1, b = (k % 6) + 1, n = a + b, before = Array.from({ length: k }, (_, j) => Math.floor(j / 6) + (j % 6) + 2).filter((x) => x === n).length;
  return { a, b, n, event: (BY_SUM[n] ?? [])[before] ?? "none" };
});
export const NEWYEAR = 36;
/** The deck, drawn from the end: five cards, the New Year card on them, the other thirty-one on top. */
const stack = (dice) => { const d = dice.shuffle(CARDS.map((_, k) => k)); return [...d.slice(0, 5), NEWYEAR, ...d.slice(5)]; };

/** The game for two: the tokens each starts with, the supply, and what a village by the desert or the coast brings. */
export const TOKENS = 5, TOKEN_SUPPLY = 20, BY_DESERT = 2, BY_COAST = 1, RETIRE = 2;
export const NEUTRALS = [2, 3];
const duoOn = (o) => o.duo === "on" && o.seats === 2 && o.cities !== "on" && !barbariansOn(o) && !wagonsOn(o); // unsure rule: the raids' own game for two is not played
export const tradersOn = (o) => o.friendly === "on" || o.events === "on" || o.master === "on" || duoOn(o) || fishOn(o) || riversOn(o) || caravansOn(o) || barbariansOn(o) || wagonsOn(o);
/** Our own spots for the neutral villages: the corners among three land hexes furthest west and furthest east. */
export function neutralSpots(sh) {
  const xy = (c) => { const [i, k] = sh.corners[c].at, [q, r] = sh.cells[i]; return [2 * q + r + [0, 1, 1, 0, -1, -1][k], 3 * r + [-2, -1, 1, 2, 1, -1][k]]; };
  const inner3 = sh.corners.flatMap((c, n) => (c.hexes.filter((i) => sh.land[i]).length === 3 ? [n] : []));
  const by = (f) => inner3.reduce((a, b) => (f(b) < f(a) ? b : a));
  return [by((c) => xy(c)[0] * 100 + xy(c)[1]), by((c) => -xy(c)[0] * 100 + xy(c)[1])];
}
export function setupTraders(p, o, dice) {
  const t = { traders: 1, tvp: Array(p.seats).fill(0), tq: [] };
  if (o.friendly === "on") t.friendly = 1;
  if (o.master === "on") { t.master = NONE; t.rule = { ...p.rule, goal: p.rule.goal + 1 }; }
  if (o.events === "on") { t.edeck = stack(dice); t.card = NONE; t.quake = Array(p.seats).fill(NONE); }
  if (duoOn(o)) {
    Object.assign(t, { duo: 1, tok: [TOKENS, TOKENS], tbank: TOKEN_SUPPLY - 2 * TOKENS, rolled: 0, firstN: 0, retired: 0 });
    t.built = [...p.built];
    for (const [k, c] of neutralSpots(shapeFor(p)).entries()) t.built[c] = NEUTRALS[k];
  }
  return fishOn(o) ? setupFish({ ...p, ...t }, o, dice) : riversOn(o) ? setupRivers({ ...p, ...t }, o, dice) : caravansOn(o) ? setupCaravans({ ...p, ...t }, o, dice) : barbariansOn(o) ? setupBarbarians({ ...p, ...t }, o, dice) : wagonsOn(o) ? setupWagons({ ...p, ...t }, o, dice) : { ...p, ...t };
}

// unsure rule: "only two points" counts the points everyone can see, and protects the bandit's own player too
const shy = (p, o) => o < p.seats && shownPoints(p, o) <= 2; // the game for two's neutral builders are no players
const deserts = (p) => (p.cv ? [] : p.land.flatMap((l, i) => (l && p.good[i] === DESERT ? [i] : []))); // the caravans' oasis is no desert
function friendly(p, s, all) {
  const sh = shapeFor(p);
  const ok = all.filter((m) => m.do !== "robber" || !sh.hexCorners[m.at].some((c) => p.built[c] !== NONE && shy(p, p.built[c])));
  if (ok.some((m) => m.do === "robber")) return ok;
  if (p.cv) return ok.concat([{ do: "robber", at: NONE }]); // the caravans: with no desert, the bandit leaves the island
  const spots = deserts(p).length ? deserts(p) : [p.robber];
  return ok.concat(spots.flatMap((at) => {
    const from = robbable(p, s, at).filter((o) => !shy(p, o));
    return from.length ? from.map((f) => ({ do: "robber", at, from: f })) : [{ do: "robber", at }];
  }));
}
const resources = (h) => RES.reduce((n, g) => n + h[g], 0);
/** The choices an event asks of one seat. */
function queueMoves(p, t) {
  const s = t.seat, h = p.hands[s];
  switch (t.kind) {
    case "pick": return RES.flatMap((good) => (p.bank[good] > 0 ? [{ do: "tpick", good }] : []));
    case "rob": return each(p).flatMap((from) => (from !== s && resources(p.hands[from]) > 0 ? [{ do: "trob", from }] : []));
    case "give": {
      const to = t.to !== NONE ? [t.to] : each(p).filter((o) => shownPoints(p, o) < shownPoints(p, s));
      return RES.flatMap((good) => (h[good] > 0 ? to.map((o) => ({ do: "tgive", good, to: o })) : []));
    }
    case "quake": return p.road.flatMap((o, at) => (o === s ? [{ do: "quake", at }] : []));
    case "nroad": case "nset": return neutralMoves(p, t.kind);
    case "bid": return bidMoves(p, s);
    case "camel": return camelMoves(p);
    case "knight": case "capture": case "bshift": return raidAsks(p, t);
    default: return [];
  }
}
/** The game for two: the piece a seat builds for a neutral, a road for a road and a village for a village (a road when no
 *  village fits). unsure rule: the piece matches the one just built; free roads from a card bring neutral roads too. */
function neutralMoves(p, kind) {
  const roads = () => NEUTRALS.flatMap((who) => (piecesLeft(p, who).road > 0 ? roadSpots(p, who).map((at) => ({ do: "nbuild", who, what: "road", at })) : []));
  if (kind === "nroad") return roads();
  const sets = NEUTRALS.flatMap((who) => (piecesLeft(p, who).settlement > 0 ? settleSpots(p, who).map((at) => ({ do: "nbuild", who, what: "settlement", at })) : []));
  return sets.length ? sets : roads();
}
function nextAsk(p) {
  while (p.tq.length && !queueMoves(p, p.tq[0]).length) p.tq.shift();
  if (!p.tq.length) { if (p.tback) { p.phase = p.tback.phase; p.seat = p.tback.seat; delete p.tback; } return false; }
  p.phase = "event"; p.seat = p.tq[0].seat;
  return true;
}
/** Asks out of the event phase (the game for two's neutral pieces, a forced swap's goods back): play goes back where it was. */
function askThen(p, items) {
  if (!items.length) return;
  p.tq.push(...items);
  if (!p.tback && p.phase !== "event") p.tback = { phase: p.phase, seat: p.seat };
  nextAsk(p);
}

export function tradersMoves(p) {
  const s = p.seat;
  if (p.phase === "event") return queueMoves(p, p.tq[0]);
  if (p.ba && p.phase === "march") return marchMoves(p);
  if (p.wg && p.phase === "wagon") return wagonsMoves(p, []);
  let out = baseMoves(p);
  if (p.ba) out = barbariansMoves(p, out); // the raids: no bandit, so no friendly bandit either
  else if (p.wg) out = wagonsMoves(p, out); // the wagons: barbarians instead of the bandit
  else if (p.friendly && p.phase === "robber") out = friendly(p, s, out);
  if (p.edeck && p.quake[s] !== NONE && (p.phase === "main" || p.phase === "build")) {
    // unsure rule: a broken road stops roads bought (the free roads of a card still come) and villages at its two ends
    const ends = shapeFor(p).edges[p.quake[s]].ends;
    out = out.filter((m) => m.do !== "road" && !(m.do === "settlement" && ends.includes(m.at)));
    if (canPay(p.hands[s], REPAIR)) out.push({ do: "repair" });
  }
  if (p.duo && p.phase === "main" && !p.fish) out.push(...duoMoves(p, s)); // the game for two with fish: fish replace its tokens
  if (p.fish && p.phase === "main") out.push(...fishMoves(p, s));
  if (p.rv && p.phase !== "event") out = riversMoves(p, out);
  if (p.cv && p.phase === "robber") out = out.filter((m) => m.do !== "robber" || !p.cv.oases.includes(m.at)); // never on an oasis
  return out;
}
/** The game for two: a token action costs 1 when your points are no more than your rival's, else 2. unsure rule: the points
 *  everyone can see, and as many actions a turn as you can pay for. */
export const tokenCost = (p, s) => (shownPoints(p, s) <= shownPoints(p, 1 - s) ? 1 : 2);
function duoMoves(p, s) {
  const out = [], o = 1 - s, cost = tokenCost(p, s);
  if (p.tok[s] >= cost) {
    if (resources(p.hands[o]) > 0) out.push({ do: "force" });
    for (const at of deserts(p)) if (p.robber !== at) out.push({ do: "tdesert", at });
    if (p.cv && p.robber !== NONE) out.push({ do: "tdesert", at: NONE }); // the caravans: off the island, for want of a desert
  }
  if (!p.retired && p.knights[s] > 0 && p.tbank > 0) out.push({ do: "retire" });
  return out;
}

const knightsTop = (p) => { const top = Math.max(...p.knights); return top > 0 ? each(p).filter((o) => p.knights[o] === top) : []; };
const harbours = (p, s) => p.built.filter((o, c) => o === s && p.port[c] !== NONE).length;
/** The event on a drawn card: what happens at once, and the choices it asks for, queued from the turn's player round. */
function happen(p, event, events) {
  const ask = (seats, kind, extra = {}) => { for (const o of fromActive(p)) if (seats.includes(o)) p.tq.push({ seat: o, kind, ...extra }); };
  switch (event) {
    case "plenty": ask(each(p), "pick"); break; // each seat takes a good of its choice
    case "conflict": ask(p.army !== NONE ? [p.army] : knightsTop(p), "rob"); break; // unsure rule: with no army, every seat tied for most knights takes
    case "tourney": ask(knightsTop(p), "pick"); break;
    case "advantage": {
      const roads = each(p).map((o) => p.road.filter((x) => x === o).length), top = Math.max(...roads);
      const who = p.longest !== NONE ? [p.longest] : roads.filter((v) => v === top).length === 1 && top > 0 ? [roads.indexOf(top)] : [];
      ask(who, "rob"); break; // unsure rule: the card taken from the chosen seat is drawn blind
    }
    case "calm": { // unsure rule: harbours counted as buildings at harbours, and every seat tied for most takes
      const n = each(p).map((o) => harbours(p, o)), top = Math.max(...n);
      if (top > 0) ask(each(p).filter((o) => n[o] === top), "pick");
      break;
    }
    case "assist": {
      const pts = each(p).map((o) => shownPoints(p, o)), top = Math.max(...pts);
      if (pts.some((v) => v < top)) ask(each(p).filter((o) => pts[o] === top), "give", { to: NONE });
      break;
    }
    case "neighbours": for (const o of fromActive(p)) p.tq.push({ seat: o, kind: "give", to: (o + 1) % p.seats }); break; // unsure rule: given in turn from the roller, not at once
    case "quake": ask(each(p).filter((o) => p.quake[o] === NONE), "quake"); break;
    case "flee": if (p.fish || p.cv || p.ba || p.wg) { p.robber = NONE; events.push({ kind: "flee", at: NONE }); } // the fishermen: the bandit leaves the island
      else if (deserts(p).length) { p.robber = deserts(p)[0]; events.push({ kind: "flee", at: p.robber }); } break; // unsure rule: with no waste, the bandit stays
    default: break; // the plague is settled in the harvest; the rest carry nothing
  }
}
/** The card's number, rolled as the dice would have been: the game below gets the card's two dice (the cities' event die stays a die). */
function produce(p, events, dice) {
  const c = CARDS[p.card];
  p.phase = "roll"; p.seat = p.active;
  if (c.event === "plague") p.plague = 1;
  const pre = [c.a, c.b];
  const rigged = { below: dice.below, pick: dice.pick, shuffle: dice.shuffle, die: (n) => (pre.length ? pre.shift() : dice.die(n)) };
  const r = baseApply(p, { do: "roll" }, rigged);
  delete r.position.plague;
  return { position: r.position, events: [...events, ...r.events] };
}
function draw(before, dice) {
  const p = structuredClone(before), events = [];
  let k = p.edeck.pop();
  if (k === NEWYEAR) { p.edeck = stack(dice); k = p.edeck.pop(); events.push({ kind: "newyear" }); }
  const c = CARDS[k];
  p.card = k;
  events.push({ kind: "event", seat: p.seat, card: k, event: c.event, n: c.n });
  happen(p, c.event, events);
  if (nextAsk(p)) return { position: p, events };
  return produce(p, events, dice);
}
function answer(before, m, dice) {
  const p = structuredClone(before), s = p.seat, events = [];
  p.tq.shift();
  if (m.do === "tpick") { p.hands[s][m.good]++; p.bank[m.good]--; events.push({ kind: "tpick", seat: s, good: m.good }); }
  else if (m.do === "tgive") { give(p, s, m.to, m.good, 1); events.push({ kind: "tgive", seat: s, to: m.to, good: m.good }); }
  else if (m.do === "trob") {
    let r = dice.below(resources(p.hands[m.from]));
    const good = RES.find((g) => (r -= p.hands[m.from][g]) < 0);
    give(p, m.from, s, good, 1);
    events.push({ kind: "trob", seat: s, from: m.from, good });
  } else if (m.do === "nbuild") {
    (m.what === "road" ? p.road : p.built)[m.at] = m.who;
    events.push({ kind: "nbuild", seat: s, who: m.who, what: m.what, at: m.at });
    inner.award(p, events);
  } else { p.quake[s] = m.at; events.push({ kind: "quake", seat: s, at: m.at }); }
  if (nextAsk(p) || p.phase !== "event") return { position: p, events };
  return produce(p, events, dice);
}

/** The game for two's token actions. */
function tokenAct(before, m, dice) {
  const p = structuredClone(before), s = p.seat, o = 1 - s, events = [];
  if (m.do === "retire") { // a Knight played goes back for two tokens, once a turn; Largest Army is checked again
    p.knights[s]--; p.retired = 1;
    const k = Math.min(RETIRE, p.tbank); p.tok[s] += k; p.tbank -= k;
    events.push({ kind: "retire", seat: s, n: k });
    if (p.army === s && (p.knights[s] < LIMITS.army || p.knights[s] <= p.knights[o])) {
      const now = p.knights[o] >= LIMITS.army && p.knights[o] > p.knights[s] ? o : NONE;
      p.army = now; events.push({ kind: "award", what: "army", seat: now, from: s, n: now === NONE ? p.knights[s] : p.knights[o] });
    }
    return { position: p, events };
  }
  const cost = tokenCost(p, s);
  p.tok[s] -= cost; p.tbank += cost;
  if (m.do === "tdesert") { p.robber = m.at; events.push({ kind: "tdesert", seat: s, at: m.at, cost }); return { position: p, events }; }
  const got = [];
  for (let k = 0; k < 2 && resources(p.hands[o]) > 0; k++) {
    let r = dice.below(resources(p.hands[o]));
    const good = RES.find((g) => (r -= p.hands[o][g]) < 0);
    give(p, o, s, good, 1); got.push(good);
  }
  events.push({ kind: "force", seat: s, from: o, got, cost });
  // unsure rule: with fewer than two goods in hand after the draw, you give back what you have
  askThen(p, [{ seat: s, kind: "give", to: o, why: "force" }, { seat: s, kind: "give", to: o, why: "force" }]);
  return { position: p, events };
}

const harbourPoints = (p, s) => p.built.reduce((n, o, c) => n + (o === s && p.port[c] !== NONE ? (p.city[c] ? 2 : 1) : 0), 0);
/** The harbourmaster changes hands: three harbour points to take it first, then strictly more than the one who holds it. */
function harbourmaster(p, events) {
  const hp = each(p).map((o) => harbourPoints(p, o)), top = Math.max(...hp), was = p.master;
  const lead = each(p).filter((o) => hp[o] === top), pick = () => (lead.includes(was) ? was : lead.includes(p.active) ? p.active : lead[0]);
  let now = was;
  // unsure rule: a holder who falls below three (a town lost to the raiders) gives the card back
  if (was === NONE || hp[was] < MASTER_AT) now = top >= MASTER_AT ? pick() : NONE;
  else if (top > hp[was]) now = pick();
  if (now !== was) { p.master = now; events.push({ kind: "award", what: "harbour", seat: now, from: was, n: now === NONE ? 0 : hp[now] }); }
}
/** The game for two, after each move: tokens for new villages, the neutral piece owed, and the second roll. */
function duoAfter(r, before, m, dice, from = 0) {
  const p = r.position;
  const gain = (s, n) => { const k = Math.min(n, p.tbank); if (k > 0) { p.tok[s] += k; p.tbank -= k; r.events.push({ kind: "tokens", seat: s, n: k }); } };
  const sh = shapeFor(p), owed = [];
  for (const e of r.events.slice(from)) {
    if (e.kind === "settlement" && e.seat < p.seats) {
      const hx = sh.corners[e.at].hexes, coast = hx.filter((i) => p.land[i]).length < 3, desert = hx.some((i) => p.land[i] && p.good[i] === DESERT);
      if (!p.fish) gain(e.seat, (desert ? BY_DESERT : 0) + (coast ? BY_COAST : 0)); // with fish, fish come only from grounds and lakes
      if (before.phase !== "open") owed.push({ seat: e.seat, kind: "nset" });
    }
    if (e.kind === "road" && e.seat < p.seats && before.phase !== "open") owed.push({ seat: e.seat, kind: "nroad" });
  }
  askThen(p, owed);
  if (m.do === "roll" && before.phase === "roll") p.rolled = 1;
  if (p.rolled === 1 && p.phase === "main") { // the second roll, its sum not the first's
    p.firstN = p.edeck ? CARDS[p.card].n : p.roll[0] + p.roll[1];
    p.rolled = 2; p.phase = "roll"; p.seat = p.active;
    r.events.push({ kind: "again", seat: p.active });
    let next;
    if (p.edeck) next = draw(p, dice); // unsure rule: with event cards the second card stands even on the same number
    else {
      let a, b;
      do { a = dice.die(); b = dice.die(); } while (a + b === p.firstN);
      const pre = [a, b];
      next = baseApply(p, { do: "roll" }, { below: dice.below, pick: dice.pick, shuffle: dice.shuffle, die: (n) => (pre.length ? pre.shift() : dice.die(n)) });
    }
    const at = r.events.length;
    r.position = next.position; r.events.push(...next.events);
    return duoAfter(r, { phase: "second" }, { do: "again" }, dice, at);
  }
  if (p.phase === "roll" && p.rolled === 2) { p.rolled = 0; p.firstN = 0; p.retired = 0; }
  return r;
}
function after(r, before, m, dice) {
  if (before?.duo) r = duoAfter(r, before, m, dice);
  const p = r.position;
  if (p.fish) fishAfter(p, before, r.events, 0, dice);
  if (p.rv) riversAfter(p, r.events);
  if (p.cv) askThen(p, caravansAfter(p, before, r.events));
  if (p.ba) barbariansAfter(p, before, m, r.events, dice);
  if (p.wg) wagonsAfter(p, before, m, r.events);
  if (p.master !== undefined) harbourmaster(p, r.events);
  if (p.master !== undefined || p.rv || p.cv || p.ba || p.wg) p.tvp = each(p).map((o) => (p.master === o ? MASTER : 0) + (p.rv ? riverPoints(p, o) : 0) + (p.cv ? caravanPoints(p, o) : 0) + (p.ba ? barbarianPoints(p, o) : 0) + (p.wg ? wagonPoints(p, o) : 0));
  if (p.phase !== "open") settle(p, r.events);
  return r;
}

export function tradersApply(before, m, dice) {
  if (m.do === "roll" && before.edeck) return after(draw(before, dice), before, m, dice);
  if (before.wg) {
    if (m.do === "roll") { // 2 and 12 are rolled again
      let a, b;
      do { a = dice.die(); b = dice.die(); } while (a + b === 2 || a + b === 12);
      const pre = [a, b];
      return after(baseApply(before, m, { below: dice.below, pick: dice.pick, shuffle: dice.shuffle, die: (n) => (pre.length ? pre.shift() : dice.die(n)) }), before, m, dice);
    }
    if (m.do === "end" && before.phase === "main") { const p = structuredClone(before), events = []; wagonsBegin(p, events); return after({ position: p, events }, before, m, dice); }
    if (m.do === "use" && m.card === "second") { const p = structuredClone(before), events = []; wagonsAgain(p, events); return after({ position: p, events }, before, m, dice); }
    if (m.do === "wdone") {
      const p = structuredClone(before), events = [];
      if (p.wg.extra) { wagonsRefill(p, events); return after({ position: p, events }, before, m, dice); }
      p.phase = "main";
      return after(baseApply(p, { do: "end" }, dice), before, m, dice);
    }
    if (WAGON_MOVES.includes(m.do)) { const p = structuredClone(before), events = []; wagonsApply(p, m, events, dice); return after({ position: p, events }, before, m, dice); }
  }
  if (["tpick", "tgive", "trob", "quake", "nbuild"].includes(m.do)) return after(answer(before, m, dice), before, m, dice);
  if (m.do === "repair") {
    const p = structuredClone(before), s = p.seat;
    inner.take(p, s, REPAIR); p.quake[s] = NONE;
    return after({ position: p, events: [{ kind: "repair", seat: s }] }, before, m, dice);
  }
  if (["bridge", "buygood", "buycoin"].includes(m.do)) {
    const p = structuredClone(before), events = [];
    riversApply(p, m, events);
    return after({ position: p, events }, before, m, dice);
  }
  if (m.do === "bid" || m.do === "camel") {
    const p = structuredClone(before), events = [];
    p.tq.shift();
    p.tq.unshift(...caravansApply(p, m, events, p.tq));
    nextAsk(p);
    return after({ position: p, events }, before, m, dice);
  }
  if (RAID_MOVES.includes(m.do)) {
    const p = structuredClone(before), events = [], asked = p.phase === "event";
    if (asked) p.tq.shift();
    const asks = barbariansApply(p, m, events, dice);
    if (asked) { p.tq.unshift(...asks); nextAsk(p); } else askThen(p, asks);
    return after({ position: p, events }, before, m, dice);
  }
  if (before.ba && (m.do === "end" || m.do === "halt")) return after(raidEnd(before, m, dice, baseApply), before, m, dice);
  if (m.do === "fish" || m.do === "boot") {
    const p = structuredClone(before), events = [];
    fishApply(p, m, dice, events);
    return after({ position: p, events }, before, m, dice);
  }
  if (["force", "tdesert", "retire"].includes(m.do)) return after(tokenAct(before, m, dice), before, m, dice);
  return after(baseApply(before, m, dice), before, m, dice);
}
