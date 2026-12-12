// SPDX-License-Identifier: AGPL-3.0-or-later
// Frozen copy of glass rules version 13 from 1082a0b (src/games/glass/cities.js), changed only in its import paths. Do not edit: npm run check stops when it differs.
// Pastorale of Plenty, Traditional, the cities add-on (rules version 12, ruling 200), off unless chosen. It plays as its original
// does, in our own words: towns make wares (Linen, Silver, Parchment) beside goods, wares raise three tracks (trade, politics,
// science) with a capital for the first to the fourth level, walls lift the hand limit, knights guard the island against raiders
// whose ship sails on the event die, and the event die's gates hand out Progress cards from three decks of eighteen. There is
// no development deck and no Largest Army; 13 points win. This file builds on corner.js (which never imports it): rules.js hands
// a position here whenever it says `cities`, and everything else stays corner.js's work.
import { DESERT, GOLD, NONE, cornerApply, cornerMoves, cornerPoints, inner, piecesLeft, roadSpots, shapeFor } from "./corner.js";

const { award, settle, harvest, goldStep, take, give, nextNeed, total, canPay, freeLeft } = inner;
/** The three tracks: trade, politics, science; the ware each is raised with (Linen, Silver, Parchment), as hand indices. */
export const TRACKS = ["trade", "politics", "science"];
export const WARE = [5, 6, 7];
/** The raiders' ship sails this many steps to the island; then it attacks. */
export const RAID = 7;
/** Most Progress cards a hand may hold (point cards are shown at once and never held). */
export const HOLD = 4;
/** The decks, card by card, as the original counts them (18 each). Our names: quay (a harbour deal), factor (a merchant's pick),
 *  pedlar (the trader), convoy (a fleet), hoard and cartel (the two monopolies); abbot, charter, turncoat, envoy, plot, wrecker,
 *  informer, marshal, feast; diviner, surveyor, hoist, mason, canals, physician, quarry, archive, paths, forge. */
export const DECKS = [
  { quay: 2, factor: 2, pedlar: 6, convoy: 2, hoard: 4, cartel: 2 },
  { abbot: 2, charter: 1, turncoat: 2, envoy: 2, plot: 2, wrecker: 2, informer: 3, marshal: 2, feast: 2 },
  { diviner: 2, surveyor: 2, hoist: 2, mason: 1, canals: 2, physician: 2, quarry: 2, archive: 1, paths: 2, forge: 2 },
];
export const POINT_CARDS = ["charter", "archive"];
export const trackOf = (card) => DECKS.findIndex((d) => card in d);
/** Costs, good by good (Grain, Stone, Clay, Timber, Wool). */
export const COST = { knight: [0, 1, 0, 0, 1], arm: [1, 0, 0, 0, 0], promote: [0, 1, 0, 0, 1], wall: [0, 0, 2, 0, 0], physician: [1, 2, 0, 0, 0] };
/** Each seat's knights: two of each level; walls: three. */
export const KNIGHTS = 2, WALLS = 3;

/** The cities add-on on a Traditional position just set up: eight-wide hands and bank (12 of each ware), no development deck,
 *  the tracks, walls, knights, the raiders, the Progress decks and the goal of 13 (with seafaring, its goal and 3 more). */
export function setupCities(p, dice) {
  const each = (f) => Array.from({ length: p.seats }, f), corners = p.built.map(() => NONE), zeros = () => p.built.map(() => 0);
  return {
    ...p, cities: 1, rounds: 60,
    // unsure rule: the goal with seafaring as well; we take the scenario's goal and 3 more, as the cities' 13 is the base 10 and 3
    rule: { ...p.rule, goal: p.sea ? p.rule.goal + 3 : 13 },
    hands: p.hands.map((h) => [...h, 0, 0, 0]), gained: p.gained.map((h) => [...h, 0, 0, 0]), bank: [...p.bank, 12, 12, 12], deck: [],
    track: each(() => [0, 0, 0]), capital: [NONE, NONE, NONE], wall: zeros(), kn: corners, klv: zeros(), kon: zeros(), kfresh: zeros(), kup: zeros(),
    raid: 0, attacked: 0, decks: DECKS.map((d) => dice.shuffle(Object.entries(d).flatMap(([k, n]) => Array(n).fill(k)))), prog: each(() => []), cvp: Array(p.seats).fill(0),
    trader: { seat: NONE, at: NONE }, fleet: [], hoist: 0, freeUp: 0, fixed: null, omen: 0, todo: [], todoBack: null, noRob: 0,
    ...(p.sea ? {} : { owed: Array(p.seats).fill(0), goldBack: null }),
  };
}

const sh = shapeFor;
const towns = (p, s) => p.built.flatMap((o, c) => (o === s && p.city[c] ? [c] : []));
const plainTowns = (p, s) => towns(p, s).filter((c) => !p.capital.includes(c));
const wallsOf = (p, s) => towns(p, s).filter((c) => p.wall[c]).length;
/** A seat's hand limit on a 7: seven, and two more for each wall. */
export const handLimit = (p, s) => p.rule.hand + 2 * wallsOf(p, s);
const knightsAt = (p, s, lv) => p.kn.filter((o, c) => o === s && p.klv[c] === lv).length;
export const defence = (p, s) => p.kn.reduce((n, o, c) => n + (o === s && p.kon[c] ? p.klv[c] : 0), 0);
/** Towns on the island: the raiders' strength. */
export const raiders = (p) => p.built.filter((o, c) => o !== NONE && p.city[c]).length;
const ownRoadAt = (p, s, c) => sh(p).corners[c].edges.some((e) => p.road[e] === s);
const freeCorner = (p, c) => p.built[c] === NONE && p.kn[c] === NONE;
/** Where a seat may put a new knight: a free corner its roads reach. */
export const knightSpots = (p, s) => p.built.flatMap((_, c) => (freeCorner(p, c) && ownRoadAt(p, s, c) ? [c] : []));
/** Corners a knight at c reaches along its owner's roads; a rival's building or any other knight stops the way (it may end there). */
function reach(p, s, c) {
  const seen = new Set([c]), out = [], todo = [c];
  while (todo.length) {
    const x = todo.pop();
    for (const e of sh(p).corners[x].edges) {
      if (p.road[e] !== s) continue;
      const y = sh(p).edges[e].ends.find((k) => k !== x);
      if (seen.has(y)) continue;
      seen.add(y); out.push(y);
      const blocked = (p.built[y] !== NONE && p.built[y] !== s) || p.kn[y] !== NONE;
      if (!blocked) todo.push(y);
    }
  }
  return out;
}
/** A road is open when one of its ends has none of its owner's other roads, buildings or knights (the envoy may take it up). */
const openRoad = (p, e) => {
  const s = p.road[e];
  return s !== NONE && sh(p).edges[e].ends.some((c) => p.built[c] !== s && p.kn[c] !== s && !sh(p).corners[c].edges.some((x) => x !== e && p.road[x] === s));
};
const landNear = (p, s) => [...new Set(p.built.flatMap((o, c) => (o === s ? sh(p).corners[c].hexes.filter((i) => p.land[i]) : [])))];
const rivals = (p, s) => Array.from({ length: p.seats }, (_, k) => (s + 1 + k) % p.seats).filter((o) => o !== s);

/** What a seat may build or buy with the add-on, in its main step or the building step: knights, their arming and promotion, walls, tracks. */
function cityBuilds(p, s, out) {
  const h = p.hands[s];
  if (knightsAt(p, s, 1) < KNIGHTS && canPay(h, COST.knight)) for (const at of knightSpots(p, s)) out.push({ do: "knight", at });
  p.kn.forEach((o, at) => {
    if (o !== s) return;
    if (!p.kon[at] && canPay(h, COST.arm)) out.push({ do: "arm", at });
    const lv = p.klv[at];
    if (lv < 3 && !p.kup[at] && knightsAt(p, s, lv + 1) < KNIGHTS && (lv < 2 || p.track[s][1] >= 3) && (p.freeUp > 0 || canPay(h, COST.promote))) out.push({ do: "promote", at });
  });
  if (wallsOf(p, s) < WALLS && canPay(h, COST.wall)) for (const at of towns(p, s)) if (!p.wall[at]) out.push({ do: "wall", at });
  if (towns(p, s).length) for (let t = 0; t < 3; t++) {
    const lv = p.track[s][t] + 1, cost = Math.max(0, lv - (p.hoist ? 1 : 0)), free = plainTowns(p, s);
    if (lv > 5 || h[WARE[t]] < cost) continue;
    // unsure rule: the fourth and fifth levels need a town without a capital, whether or not the capital comes with them
    if (lv >= 4 && !free.length) continue;
    const holder = p.capital[t] === NONE ? NONE : p.built[p.capital[t]];
    const gains = (lv === 4 && p.capital[t] === NONE) || (lv === 5 && holder !== s && (holder === NONE || p.track[holder][t] < 5));
    if (gains) for (const at of free) out.push({ do: "rise", track: t, at });
    else out.push({ do: "rise", track: t });
  }
  return out;
}
/** What a seat's active knights may do: go along its roads, oust a weaker rival knight, or chase the bandit off a hex beside them. */
function knightActs(p, s, out) {
  p.kn.forEach((o, c) => {
    if (o !== s || !p.kon[c] || p.kfresh[c]) return;
    for (const at of reach(p, s, c)) {
      if (freeCorner(p, at)) out.push({ do: "go", from: c, at });
      else if (p.kn[at] !== NONE && p.kn[at] !== s && p.klv[at] < p.klv[c]) out.push({ do: "oust", from: c, at });
    }
    // unsure rule: the bandit may be chased only after the first raid, as it stays put until then
    if (p.attacked && sh(p).corners[c].hexes.includes(p.robber)) out.push({ do: "chase", from: c });
  });
  return out;
}
/** The Progress cards a seat may play now, each with what it needs named. Point cards are shown when drawn and never held. */
function progMoves(p, s, out) {
  const h = p.hands[s], me = cornerPoints(p, s);
  for (const card of new Set(p.prog[s])) {
    const M = (x = {}) => out.push({ do: "prog", card, ...x });
    if (card === "diviner") continue; // before the roll only
    else if (card === "surveyor") {
      const ok = p.land.flatMap((l, i) => (l && p.num[i] && ![2, 12, 6, 8].includes(p.num[i]) ? [i] : []));
      for (let x = 0; x < ok.length; x++) for (let y = x + 1; y < ok.length; y++) if (p.num[ok[x]] !== p.num[ok[y]]) M({ a: ok[x], b: ok[y] });
    } else if (card === "hoist") { if (!p.hoist && towns(p, s).length) M(); }
    else if (card === "mason") { if (wallsOf(p, s) < WALLS) for (const at of towns(p, s)) if (!p.wall[at]) M({ at }); }
    else if (card === "canals" || card === "quarry") M();
    else if (card === "physician") { if (piecesLeft(p, s).city > 0 && canPay(h, COST.physician)) p.built.forEach((o, at) => { if (o === s && !p.city[at]) M({ at }); }); }
    else if (card === "paths") { if (freeLeft(p, s)) M(); }
    else if (card === "forge") { if (p.kn.some((o, c) => o === s && p.klv[c] < 3)) M(); }
    else if (card === "quay") { if (h.slice(0, 5).some((v) => v > 0) && rivals(p, s).some((o) => p.hands[o].slice(5).some((v) => v > 0))) M(); }
    else if (card === "factor") { for (const from of rivals(p, s)) if (cornerPoints(p, from) > me && total(p.hands[from])) M({ from }); }
    else if (card === "pedlar") { for (const at of landNear(p, s)) if (p.good[at] !== DESERT && p.good[at] !== GOLD) M({ at }); }
    else if (card === "convoy") { for (let good = 0; good < 8; good++) if (!p.fleet.includes(good)) M({ good }); }
    else if (card === "hoard") { for (let good = 0; good < 5; good++) M({ good }); }
    else if (card === "cartel") { for (let good = 5; good < 8; good++) M({ good }); }
    else if (card === "abbot") { if (p.attacked) p.land.forEach((l, at) => { if (l && at !== p.robber) M({ at }); }); } // unsure rule: only once the bandit is loose
    else if (card === "turncoat") { for (const from of rivals(p, s)) if (p.kn.includes(from)) M({ from }); }
    else if (card === "envoy") { p.road.forEach((o, at) => { if (o !== NONE && openRoad(p, at)) M({ at }); }); }
    else if (card === "plot") { p.kn.forEach((o, at) => { if (o !== NONE && o !== s && ownRoadAt(p, s, at)) M({ at }); }); }
    else if (card === "wrecker") { if (rivals(p, s).some((o) => cornerPoints(p, o) >= me && total(p.hands[o]) > 1)) M(); }
    else if (card === "informer") { for (const from of rivals(p, s)) if (p.prog[from].length) M({ from }); }
    else if (card === "marshal") { if (p.kn.some((o, c) => o === s && !p.kon[c])) M(); }
    else if (card === "feast") { if (rivals(p, s).some((o) => cornerPoints(p, o) > me && total(p.hands[o]))) M(); }
  }
  return out;
}

/** The moves of the head of the queue of choices the add-on asks for out of turn (a fifth card, a pillaged town, a fled knight...). */
function todoMoves(p, t) {
  const h = p.hands[t.seat];
  switch (t.kind) {
    case "drop": return [...new Set(p.prog[t.seat])].map((card) => ({ do: "drop", card }));
    case "pillage": return plainTowns(p, t.seat).map((at) => ({ do: "pillage", at }));
    case "deck": return [0, 1, 2].flatMap((track) => (p.decks[track].length ? [{ do: "deck", track }] : []));
    case "flee": { const to = reach(p, t.seat, t.from).filter((c) => freeCorner(p, c)); return to.length ? to.map((at) => ({ do: "flee", at })) : [{ do: "flee", at: NONE }]; }
    case "quay": return p.hands[t.to].slice(5).some((v) => v > 0) ? h.slice(0, 5).flatMap((v, good) => (v > 0 ? [{ do: "hand", good }] : [])) : [];
    case "pay": return h.flatMap((v, good) => (good >= 5 && v > 0 ? [{ do: "pay", good }] : []));
    case "gift": return h.flatMap((v, good) => (v > 0 ? [{ do: "gift", good }] : []));
    case "take": return p.hands[t.from].flatMap((v, good) => (v > 0 ? [{ do: "take", good }] : []));
    case "spy": return [...new Set(p.prog[t.from])].map((card) => ({ do: "spy", card }));
    case "desert": return p.kn.flatMap((o, at) => (o === t.seat ? [{ do: "desert", at }] : []));
    case "enlist": { const lv = enlistLevel(p, t.seat, t.lv); return lv ? knightSpots(p, t.seat).map((at) => ({ do: "enlist", at })) : []; }
    case "relay": return [{ do: "pass" }, ...roadSpots(p, t.seat).map((at) => ({ do: "relay", at }))];
    default: throw new Error(`no such choice: ${t.kind}`);
  }
}
/** The turncoat's knight: of the same level as the one that left, or the strongest lower one the seat still has. */
const enlistLevel = (p, s, lv) => { for (let k = lv; k >= 1; k--) if (knightsAt(p, s, k) < KNIGHTS) return k; return 0; };

export function citiesMoves(p) {
  const s = p.seat;
  if (p.phase === "todo") return todoMoves(p, p.todo[0]);
  if (p.phase === "roll") {
    const out = [{ do: "roll" }];
    if (p.prog[s].includes("diviner") && !p.fixed) for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) out.push({ do: "prog", card: "diviner", a, b });
    return out;
  }
  // unsure rule: the building step at five and six seats lets knights, walls and tracks be bought too, but no knight act or card
  if (p.phase === "build") return cityBuilds(p, s, cornerMoves(p));
  if (p.phase !== "main") return cornerMoves(p);
  return progMoves(p, s, knightActs(p, s, cityBuilds(p, s, cornerMoves(p))));
}

/** Into the queue of choices: the head's seat chooses, then play goes back where it was. Choices with nothing to choose are skipped. */
function nextTodo(p) {
  while (p.todo.length && !todoMoves(p, p.todo[0]).length) p.todo.shift();
  if (p.todo.length) {
    if (p.phase !== "todo") { p.todoBack = { phase: p.phase, seat: p.seat }; p.phase = "todo"; }
    p.seat = p.todo[0].seat;
  } else if (p.phase === "todo") { p.phase = p.todoBack.phase; p.seat = p.todoBack.seat; p.todoBack = null; }
}
/** A card off a deck into a hand: a point card is shown at once and counts; a fifth card in hand means one goes back. */
function draw(p, s, t, events) {
  const card = p.decks[t].pop();
  if (card === undefined) return;
  if (POINT_CARDS.includes(card)) { p.cvp[s]++; events.push({ kind: "draw", seat: s, track: t, card, point: true }); return; }
  p.prog[s].push(card);
  events.push({ kind: "draw", seat: s, track: t, card });
  if (p.prog[s].length > HOLD) p.todo.push({ seat: s, kind: "drop" });
}
const toBottom = (p, card) => p.decks[trackOf(card)].unshift(card);
/** The raiders land: their strength is every town on the island, against every active knight. Lose, and the weakest defenders
 *  with a town not a capital each lose one (it falls to a village, its wall with it); win, and the strongest alone takes a
 *  Defender point, or each tied for strongest draws a Progress card of their choice. Then every knight stands down. */
function attack(p, events) {
  const strength = raiders(p), def = Array.from({ length: p.seats }, (_, s) => defence(p, s)), all = def.reduce((a, b) => a + b, 0);
  const ev = { kind: "raid", strength, def, won: all >= strength };
  if (all < strength) {
    const open = def.flatMap((_, s) => (plainTowns(p, s).length ? [s] : [])), low = Math.min(...open.map((s) => def[s]));
    ev.lost = open.filter((s) => def[s] === low);
    for (const s of ev.lost) p.todo.push({ seat: s, kind: "pillage" });
  } else {
    const top = Math.max(...def), who = def.flatMap((v, s) => (v === top ? [s] : []));
    // unsure rule: the Defender points are not limited in number here
    if (who.length === 1) { p.cvp[who[0]]++; ev.defender = who[0]; } else { ev.tied = who; for (const s of who) p.todo.push({ seat: s, kind: "deck" }); }
  }
  events.push(ev);
  p.kon = p.kon.map(() => 0); p.raid = 0; p.attacked = 1;
}
/** Points of the turn's player decide the game at once; on another's turn they wait for that seat's own turn (as corner.js does). */
const done = (p, events) => { settle(p, events); return { position: p, events }; };

export function citiesApply(before, m, dice) {
  if (!["roll", "drop", "pillage", "deck", "flee", "hand", "pay", "gift", "take", "spy", "desert", "enlist", "relay", "pass", "knight", "arm", "promote", "go", "oust", "chase", "wall", "rise", "prog"].includes(m.do)) {
    const r = cornerApply(before, m, dice);
    return r;
  }
  const p = structuredClone(before), s = p.seat, events = [];
  const head = p.phase === "todo" ? p.todo.shift() : null;
  switch (m.do) {
    case "roll": { // the event die first, then the harvest (or, on a 7, lost goods and the bandit once the raiders have come)
      const [a, b] = p.fixed ?? [dice.die(), dice.die()], e = dice.die(), n = a + b;
      p.fixed = null; p.roll = [a, b]; p.omen = e; p.rolls[n]++;
      events.push({ kind: "roll", seat: s, dice: [a, b], n, raid: n === 7, omen: e });
      if (e <= 3) {
        p.raid++;
        events.push({ kind: "raiders", step: p.raid });
        if (p.raid >= RAID) attack(p, events);
      } else {
        const t = e - 4;
        for (const o of [s, ...rivals(p, s)]) if (p.track[o][t] >= 1 && b <= p.track[o][t] + 1) draw(p, o, t, events);
      }
      if (n !== 7) {
        const got = harvest(p, n, events);
        // the aqueduct (science 3): a seat that got nothing chooses one good
        for (let o = 0; o < p.seats; o++) if (p.track[o][2] >= 3 && got[o].every((v) => v === 0)) p.owed[o]++;
        p.phase = "main";
        goldStep(p, events);
      } else {
        p.lit = []; p.then = "main"; p.noRob = p.attacked ? 0 : 1;
        p.need = p.hands.map((h, o) => (total(h) > handLimit(p, o) ? Math.floor(total(h) / 2) : 0));
        if (p.need.some((v) => v > 0)) { events.push({ kind: "spoils", lose: [...p.need] }); p.phase = "discard"; p.seat = nextNeed(p, s); }
        else p.phase = p.noRob ? "main" : "robber";
      }
      break;
    }
    case "drop": p.prog[s].splice(p.prog[s].indexOf(m.card), 1); toBottom(p, m.card); events.push({ kind: "drop", seat: s, card: m.card }); break;
    case "pillage": p.city[m.at] = 0; p.wall[m.at] = 0; events.push({ kind: "pillage", seat: s, at: m.at }); break; // unsure rule: it falls to a village even with no village piece left
    case "deck": draw(p, s, m.track, events); break;
    case "flee": {
      if (m.at !== NONE) { p.kn[m.at] = s; p.klv[m.at] = head.lv; p.kon[m.at] = head.on; }
      events.push({ kind: "flee", seat: s, from: head.from, at: m.at });
      award(p, events);
      break;
    }
    case "hand": give(p, s, head.to, m.good, 1); p.todo.unshift({ seat: head.to, kind: "pay", to: s }); events.push({ kind: "quay", seat: s, to: head.to, good: m.good }); break;
    case "pay": give(p, s, head.to, m.good, 1); events.push({ kind: "paid", seat: s, to: head.to, good: m.good }); break;
    case "gift": give(p, s, head.to, m.good, 1); events.push({ kind: "gift", seat: s, to: head.to, good: m.good }); if (head.n > 1) p.todo.unshift({ ...head, n: head.n - 1 }); break;
    case "take": give(p, head.from, s, m.good, 1); events.push({ kind: "took", seat: s, from: head.from, good: m.good }); if (head.n > 1) p.todo.unshift({ ...head, n: head.n - 1 }); break;
    case "spy": {
      p.prog[head.from].splice(p.prog[head.from].indexOf(m.card), 1); p.prog[s].push(m.card);
      events.push({ kind: "spied", seat: s, from: head.from, card: m.card });
      if (p.prog[s].length > HOLD) p.todo.unshift({ seat: s, kind: "drop" });
      break;
    }
    case "desert": { // the rival takes one of its knights off; the one who played the card puts one of theirs on
      // unsure rule: the new knight comes in standing down, whatever the one that left was doing
      const lv = p.klv[m.at];
      p.kn[m.at] = NONE; p.klv[m.at] = 0; p.kon[m.at] = 0;
      events.push({ kind: "desert", seat: s, at: m.at, lv });
      award(p, events);
      p.todo.unshift({ seat: head.to, kind: "enlist", lv });
      break;
    }
    case "enlist": p.kn[m.at] = s; p.klv[m.at] = enlistLevel(p, s, head.lv); p.kon[m.at] = 0; events.push({ kind: "knight", seat: s, at: m.at, free: true }); award(p, events); break;
    case "relay": p.road[m.at] = s; events.push({ kind: "road", seat: s, at: m.at, free: true }); award(p, events); break;
    case "pass": break;
    case "knight": take(p, s, COST.knight); p.kn[m.at] = s; p.klv[m.at] = 1; p.kon[m.at] = 0; events.push({ kind: "knight", seat: s, at: m.at }); award(p, events); break;
    case "arm": take(p, s, COST.arm); p.kon[m.at] = 1; p.kfresh[m.at] = 1; events.push({ kind: "arm", seat: s, at: m.at }); break;
    case "promote": if (p.freeUp > 0) p.freeUp--; else take(p, s, COST.promote); p.klv[m.at]++; p.kup[m.at] = 1; events.push({ kind: "promote", seat: s, at: m.at, lv: p.klv[m.at] }); break;
    case "go": case "oust": {
      const { from, at } = m, lv = p.klv[from];
      if (m.do === "oust") { p.todo.push({ seat: p.kn[at], kind: "flee", lv: p.klv[at], on: p.kon[at], from: at }); events.push({ kind: "oust", seat: s, from, at, who: p.kn[at] }); }
      else events.push({ kind: "go", seat: s, from, at });
      p.kn[from] = NONE; p.klv[from] = 0; p.kon[from] = 0; p.kup[at] = p.kup[from]; p.kup[from] = 0;
      p.kn[at] = s; p.klv[at] = lv; p.kon[at] = 0; // a knight that acts stands down
      award(p, events);
      break;
    }
    case "chase": p.kon[m.from] = 0; p.then = p.phase; p.phase = "robber"; events.push({ kind: "chase", seat: s, from: m.from }); break;
    case "wall": take(p, s, COST.wall); p.wall[m.at] = 1; events.push({ kind: "wall", seat: s, at: m.at }); break;
    case "rise": {
      const t = m.track, lv = p.track[s][t] + 1, cost = Math.max(0, lv - (p.hoist ? 1 : 0));
      p.hands[s][WARE[t]] -= cost; p.bank[WARE[t]] += cost; p.hoist = 0; p.track[s][t] = lv;
      events.push({ kind: "rise", seat: s, track: t, lv });
      if (m.at !== undefined) { const was = p.capital[t] === NONE ? NONE : p.built[p.capital[t]]; p.capital[t] = m.at; events.push({ kind: "capital", seat: s, track: t, at: m.at, from: was }); }
      break;
    }
    case "prog": {
      p.prog[s].splice(p.prog[s].indexOf(m.card), 1); toBottom(p, m.card);
      events.push({ kind: "prog", seat: s, ...m });
      play(p, s, m, dice, events);
      break;
    }
    default: throw new Error(`no such move: ${m.do}`);
  }
  nextTodo(p);
  return done(p, events);
}

/** A Progress card's effect. */
function play(p, s, m, dice, events) {
  const bump = (g, n) => { const k = Math.min(n, p.bank[g]); p.hands[s][g] += k; p.bank[g] -= k; return k; };
  switch (m.card) {
    case "diviner": p.fixed = [m.a, m.b]; break;
    case "surveyor": [p.num[m.a], p.num[m.b]] = [p.num[m.b], p.num[m.a]]; break;
    case "hoist": p.hoist = 1; break;
    case "mason": p.wall[m.at] = 1; break;
    case "canals": case "quarry": { const g = m.card === "canals" ? 0 : 1; events.push({ kind: "gain", seat: s, good: g, n: bump(g, 2 * landNear(p, s).filter((i) => p.good[i] === g).length) }); break; }
    case "physician": take(p, s, COST.physician); p.city[m.at] = 1; events.push({ kind: "city", seat: s, at: m.at }); break;
    case "paths": { const left = piecesLeft(p, s); p.then = p.phase; p.phase = "roads"; p.free = Math.min(2, left.road + (p.sea ? left.ship : 0)); break; }
    case "forge": p.freeUp = 2; break;
    case "quay": for (const to of rivals(p, s)) p.todo.push({ seat: s, kind: "quay", to }); break;
    case "factor": p.todo.push({ seat: s, kind: "take", from: m.from, n: 2 }); break;
    case "pedlar": p.trader = { seat: s, at: m.at }; break;
    case "convoy": p.fleet.push(m.good); break;
    case "hoard": case "cartel": {
      let n = 0;
      for (const o of rivals(p, s)) { const k = Math.min(m.card === "hoard" ? 2 : 1, p.hands[o][m.good]); n += k; give(p, o, s, m.good, k); }
      events.push({ kind: "gain", seat: s, good: m.good, n });
      break;
    }
    case "abbot": { // the bandit moves; one good, drawn blind, from each rival beside it
      p.robber = m.at;
      const from = new Set(sh(p).hexCorners[m.at].map((c) => p.built[c]).filter((o) => o !== NONE && o !== s && total(p.hands[o]) > 0));
      for (const o of [...from].sort((x, y) => x - y)) {
        let r = dice.below(total(p.hands[o]));
        const good = p.hands[o].findIndex((v) => (r -= v) < 0);
        give(p, o, s, good, 1);
        events.push({ kind: "toll", seat: s, at: m.at, from: o, good });
      }
      break;
    }
    case "turncoat": p.todo.push({ seat: m.from, kind: "desert", to: s }); break;
    case "envoy": {
      const o = p.road[m.at];
      p.road[m.at] = NONE;
      events.push({ kind: "unroad", seat: s, at: m.at, from: o });
      award(p, events);
      if (o === s) p.todo.push({ seat: s, kind: "relay" });
      break;
    }
    case "plot": { const o = p.kn[m.at]; p.todo.push({ seat: o, kind: "flee", lv: p.klv[m.at], on: p.kon[m.at], from: m.at }); p.kn[m.at] = NONE; p.klv[m.at] = 0; p.kon[m.at] = 0; events.push({ kind: "oust", seat: s, at: m.at, who: o }); break; }
    case "wrecker": {
      const me = cornerPoints(p, s);
      p.need = p.hands.map((h, o) => (o !== s && cornerPoints(p, o) >= me ? Math.floor(total(h) / 2) : 0));
      if (p.need.some((v) => v > 0)) { p.then = p.phase; p.noRob = 1; p.phase = "discard"; p.seat = nextNeed(p, s); events.push({ kind: "spoils", lose: [...p.need] }); }
      break;
    }
    case "informer": p.todo.push({ seat: s, kind: "spy", from: m.from }); break;
    case "marshal": p.kn.forEach((o, c) => { if (o === s && !p.kon[c]) { p.kon[c] = 1; p.kfresh[c] = 1; } }); break;
    case "feast": { const me = cornerPoints(p, s); for (const o of rivals(p, s)) if (cornerPoints(p, o) > me) p.todo.push({ seat: o, kind: "gift", to: s, n: 2 }); break; }
    default: throw new Error(`no such card: ${m.card}`);
  }
}
