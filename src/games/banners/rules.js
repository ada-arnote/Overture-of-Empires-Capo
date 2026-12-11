// SPDX-License-Identifier: AGPL-3.0-or-later
// Concerto of Conquest. Place strength, attack with dice as often as you like, move once.
// Three sets of rules: Traditional is the genre as it is remembered, Capo is our own quicker game, Coda is every switch by hand.
// Expansions are added to any of them.
import { MAPS, areaBoard, bonusOf as ruleOf, bordersOf } from "../areas.js";
import { atlasBoard } from "../atlas.js";
// what a land pays is kept with the board maker, which reads the same rule to keep lands even; the atlas's lands pay fixed amounts
export { bordersOf } from "../areas.js";
export const bonusOf = (b, land) => (b.pay ? b.pay[land] : ruleOf(b, land));
import { DICE, odds as chanceOf, meet, toll as tollOf } from "./dice.js";
// legacy hook: a campaign's marks, read at the start only
import { applyMarks, checkMarks } from "./marks.js";

export const NONE = -1, HAND = 5, FORT = 4;
const BASE = 3, PER = 3, WILD = 3;
/** What the rule sets set. Coda takes each of these as it is given. */
export const SWITCHES = {
  start: { values: ["dealt", "claimed", "far"], normal: "dealt" },
  dice: { values: Object.keys(DICE), normal: "standard" },
  muster: { values: ["floor", "plus"], normal: "floor" }, // floor: 1 for every three provinces, at least 3; plus: 3 more on top of that
  cards: { values: ["rising", "flat", "none", "standard"], normal: "rising" }, // standard: 4, 6, 8, 10, 12, 15, then 5 more each set, and 2 placed on one province of the set you hold
  armies: { values: ["share", "box"], normal: "share" }, // share: one on each dealt province and as many again (at least 6); box: 40, 35, 30, 25 or 20 in all at 2 to 6 seats (BOX)
  advance: { values: ["one", "dice"], normal: "one" }, // one: a taken province gets 1, then more by choice; dice: at least as many as the dice of the last throw
  third: { values: ["none", "army", "placed"], normal: "none" }, // army: at two seats, dealt, a third army that never moves holds a third of the land, with as many armies as a seat; placed: the official two-player setup, the still army starting with 1 a province and each player then placing 1 of its armies after their own 2
  capital: { values: ["ours", "standard"], normal: "ours" }, // with the capitals expansion; standard: chosen by each player, hold every one to win, no other effect; refused at two seats (ruling 201)
  setup: { values: ["five", "one"], normal: "five" }, // five: claims go back and forth, armies go down five at a time; one: claims and armies go round the table in order, one at a time
  first: { values: ["seat", "drawn"], normal: "seat" }, // drawn: who goes first is drawn by lot, and play goes round from them
  missions: { values: ["ours", "standard"], normal: "ours" }, // with the secret goals expansion; standard: the genre's deck of missions (MISSIONS), won the moment it is done
  goal: { values: [65, 80, 100], normal: 80 },
  rounds: { values: [10, 12, 20, 40, 0], normal: 40 }, // 0: no limit, play until one side wins (a safety stop at SAFETY rounds)
  order: { values: ["fixed", "rotate"], normal: "fixed" }, // rotate: the first seat moves on each round
  opening: { values: ["open", "lean", "grade", "truce"], normal: "open" }, // lean: at two seats the first seat musters a third on its first turn; grade: in round 1 each seat musters its share by its place in the order (1 of n parts, 2 of n, up to all); truce: nobody attacks in the first round
  neutral: { values: [1, 2, 3], normal: 2 },
  spoils: { values: ["trade", "wait"], normal: "trade" }, // trade: put a player out, take their cards, and hand in at once while you hold five or more
  score: { values: ["land", "rounds"], normal: "land" }, // rounds: from round 2 each seat scores what it holds at the start of its turn, and once more at the end; the most points wins when the rounds run out
  luck: { values: ["fair", "bag"], normal: "fair" }, // bag: every die is drawn from an open bag of throws (see BAG), so each face comes up as often as the others
  last: { values: ["out", "stands"], normal: "out" }, // stands: a player's last province cannot be attacked, so nobody is put out and the game runs its rounds
};
/** The bag of throws: six of each face. A die is drawn from what is left; when fewer than LOW are left, a fresh set goes in. */
export const BAG = { each: 6, low: 12 };
// Traditional is won at 80% of the land (version 9: all of it, and a four-player game ran 16 rounds at the median with
// normal bots, 90th percentile 24).
// From version 11, Traditional plays the world on the atlas: our own world at the genre's size, 42 provinces in 6 lands
// (ruling 176; src/games/maps/atlas.js). Capo and Custom keep the world of 57. The map option is unchanged, so a table set
// up under version 10 reads the same under 11 and moves up.
// From version 12, the trailing hand (ruling 170): in Capo and Custom, a player holding the fewest provinces, and fewer than two
// thirds of an equal share of the land, places TRAIL more at the start of their turn, at tables of three or more seats.
// Traditional is unchanged. It is not a
// switch, so the options are those of version 11 and a table set up under 11 but not begun moves up.
export const TRAIL = 2;
// From version 13, Traditional closes its gaps to the genre (ruling 194): the standard scale of sets with 2 on a held province,
// 40 to 20 armies in all by seats, at least the dice thrown moving in, the whole land to win (the safety stop stays), a third,
// still army at two seats, and the atlas's lands regrouped to the genre's sizes and fixed bonuses (src/games/atlas.js "genre").
// Its first turn is now open at two seats too: lean, made for two bare seats, gave the second seat 66% beside the third army. Capo is unchanged. Custom gains the cards value "standard" and the armies, advance and third switches.
/** All the armies a seat starts with under `armies: "box"`, by seats; the dealt provinces' one each among them. */
export const BOX = [0, 0, 40, 35, 30, 25, 20];
/** Ruling 201: the genre's capitals are refused at two seats ("no") and warned of at three ("warn"); Capo's go everywhere. */
export const capitalsAt = (seats, capital) => (capital !== "standard" ? "yes" : seats === 2 ? "no" : seats === 3 ? "warn" : "yes");
// From version 15, Traditional's add-ons follow the genre one to one (ruling 200). Two players: the still army starts with 1 on each
// of its provinces, and each player places 1 of its armies, where they like on its land, after each 2 of their own. Capitals: each
// player chooses one of their own, unseen until all have chosen; hold every capital, your own among them, to win; a lost capital
// does not put you out, and capitals bring no armies or dice. Capo is unchanged; Custom gains the capital switch and third "placed".
// From version 14, Traditional closes what was left (ruling 198): the land is still dealt (claiming it in turn, which some editions
// make the main rule, gave the second player half the games at three to five seats with our bots), armies are placed one at a time
// round the table, who goes first is drawn by lot, cards taken
// from a player put out are handed in only from six, and the secret goals expansion deals the genre's missions (MISSIONS).
// Capo is unchanged. Custom gains the setup, first and missions switches.
/** The genre's missions on any board of six or more regions, by size from the largest (0) down: whole regions in twos, or two and
 * one more of your choice (plus), a share of the land, a share held two deep, and one for every seat's colour of six. A colour that
 * is not at the table, or is your own, is the land share instead; when another player puts your colour out, so is yours. */
export const MISSIONS = { pairs: [[1, 3], [1, 5], [0, 4], [0, 3], [2, 4, 1], [2, 5, 1]], share: 24 / 42, deep: 18 / 42, colours: 6 };
const SETS = {
  classic: { start: "dealt", dice: "standard", muster: "floor", cards: "standard", armies: "box", advance: "dice", third: "placed", setup: "one", first: "drawn", missions: "standard", capital: "standard", goal: 100, rounds: 0, neutral: 2, order: "fixed", opening: "open", spoils: "trade", score: "land", luck: "fair", last: "out" },
  ours: { start: "far", dice: "even", muster: "plus", cards: "flat", armies: "share", advance: "one", third: "none", setup: "five", first: "seat", missions: "ours", capital: "ours", goal: 65, rounds: 10, neutral: 3, order: "fixed", opening: "grade", spoils: "wait", score: "rounds", luck: "fair", last: "stands", trail: TRAIL },
};
export const EXPANSIONS = ["forts", "leaders", "capitals", "secrets", "events"];
const off = { values: [false, true], normal: false };

export const boardOf = (p) => (p.map === "atlas" ? atlasBoard("genre") : areaBoard(p.key, p.map));
/** The board a game is played on: Traditional's world is the atlas. */
export const mapOf = (o) => (o.style === "classic" && o.map === "world" ? "atlas" : o.map);
export const cellsOf = (p, seat) => p.owner.reduce((n, o) => n + (o === seat ? 1 : 0), 0);
export const landOf = (p) => p.owner.length;
export const goalOf = (p) => Math.ceil((p.owner.length * p.rule.goal) / 100);
export const nameOf = (p, i) => p.called?.[i] ?? boardOf(p).names[i]; // legacy hook: a campaign may name a place; names are words, never rules
export const suitOf = (p, card) => (card >= p.owner.length ? WILD : card % 3);
const mineOf = (p, s) => p.owner.flatMap((o, i) => (o === s ? [i] : []));
/** The last stand: under `last: "stands"` a player's only province cannot be attacked. Nobody is put out; they hold on and muster there. */
export const stands = (p, at) => p.rule.last === "stands" && p.owner[at] !== NONE && cellsOf(p, p.owner[at]) === 1;
const living = (p) => Array.from({ length: p.seats }, (_, s) => s).filter((s) => p.owner.includes(s));

/** Places that can be reached from a place now. In a storm nobody crosses water. */
export function nearOf(p, i) {
  const b = boardOf(p);
  return p.event === "storm" ? b.dry[i] : b.near[i];
}
/** The lands a seat holds whole. */
export function wholeOf(p, seat) {
  const b = boardOf(p);
  return b.sizes.map((_, k) => k).filter((k) => p.owner.every((o, i) => b.region[i] !== k || o === seat));
}
/**
 * The trailing hand (ruling 170): a seat still in the game that holds the fewest provinces of those still in it, while some
 * player holds more, and fewer than two thirds of an equal share of the land (the land over the seats at the table). Only at
 * tables of three or more seats, counted at the start: at two seats nobody trails (the owner, after the fairness run).
 */
export function trailing(p, seat) {
  if (p.seats < 3) return false;
  const live = living(p), mine = cellsOf(p, seat);
  if (!live.includes(seat) || !live.some((s) => cellsOf(p, s) > mine) || live.some((s) => cellsOf(p, s) < mine)) return false;
  return 3 * mine * p.seats < 2 * landOf(p);
}
/** What a seat will be given to place at its turn, and why. Cards come on top. */
export function muster(p, seat) {
  const b = boardOf(p), plus = p.rule.muster === "plus", base = plus ? BASE : 0, land = plus ? Math.floor(cellsOf(p, seat) / PER) : Math.max(BASE, Math.floor(cellsOf(p, seat) / PER));
  const lands = wholeOf(p, seat).reduce((n, k) => n + bonusOf(b, k), 0), event = p.event === "harvest" ? 2 : 0, trail = p.rule.trail && trailing(p, seat) ? p.rule.trail : 0;
  return { base, land, lands, event, trail, all: base + land + lands + event + trail };
}
/** What a seat scores for what it holds now, under scored rounds: 1 for every three provinces, each whole land's bonus, 2 for each capital. */
export function gain(p, seat) {
  const b = boardOf(p);
  return Math.floor(cellsOf(p, seat) / PER) + wholeOf(p, seat).reduce((n, k) => n + bonusOf(b, k), 0) + (p.caps && p.rule.capital !== "standard" ? 2 * capsHeld(p, seat) : 0);
}
/** How a fight stands: the dice rule with leaders and forts counted in. */
export function terms(p, from, to) {
  const d = DICE[p.rule.dice], o = p.owner[to];
  return { a: d.a, d: d.d + (p.forts?.[to] ? 1 : 0), tie: d.tie, up: p.leaders && p.leaders[p.seat] === from ? 1 : 0, down: (p.leaders && o !== NONE && p.leaders[o] === to ? 1 : 0) + (p.caps && p.rule.capital !== "standard" && o !== NONE && p.caps[o] === to ? 1 : 0) };
}
/** The chance, in millionths, of taking a place by rolling until it is settled. `att` is the strength able to attack. */
export const odds = (p, from, to, att = p.str[from] - 1) => chanceOf(att, p.str[to], terms(p, from, to));
/** What rolling it out is likely to cost the attacker, in thousandths of one strength. */
export const toll = (p, from, to, att = p.str[from] - 1) => tollOf(att, p.str[to], terms(p, from, to));

// ---- cards ----
/** Sets a seat can hand in: three of a kind, or one of each. A wild card stands for any. One offer for each shape. */
export function setsOf(p, seat) {
  const hand = p.hands[seat], by = [0, 1, 2, WILD].map((k) => hand.filter((c) => suitOf(p, c) === k).sort((a, b) => (p.owner[b] === seat ? 1 : 0) - (p.owner[a] === seat ? 1 : 0) || a - b)), out = [];
  for (let k = 0; k < 3; k++) for (let w = 0; w <= 2; w++) if (by[k].length >= 3 - w && by[WILD].length >= w) out.push([...by[k].slice(0, 3 - w), ...by[WILD].slice(0, w)]);
  for (let w = 0; w <= 2; w++) {
    if (by[WILD].length < w) continue;
    const have = [0, 1, 2].filter((k) => by[k].length);
    if (have.length < 3 - w) continue;
    out.push([...have.slice(0, 3 - w).map((k) => by[k][0]), ...by[WILD].slice(0, w)]);
  }
  const seen = new Set();
  return out.map((s) => s.sort((a, b) => a - b)).filter((s) => { const k = s.join(); if (seen.has(k)) return false; seen.add(k); return true; });
}
/** What a set is worth: more each time anyone hands one in, or always the same. One more for each card of a place you hold;
 * on the standard scale, none: 2 go onto one such place instead (heldOf). */
export function setWorth(p, seat, cards) {
  const kinds = new Set(cards.map((c) => suitOf(p, c)).filter((k) => k !== WILD)).size, t = p.traded;
  if (p.rule.cards === "standard") return t < 6 ? [4, 6, 8, 10, 12, 15][t] : 15 + 5 * (t - 5);
  const base = p.rule.cards === "rising" ? (t < 6 ? [5, 7, 9, 12, 15, 18][t] : 18 + 3 * (t - 5)) : kinds > 1 ? 8 : 5;
  return base + cards.filter((c) => p.owner[c] === seat).length;
}
/** On the standard scale, the province of a set that takes 2 more when it is handed in: the first card's place the seat holds, or NONE. Once a set. */
export const heldOf = (p, seat, cards) => (p.rule.cards === "standard" ? cards.find((c) => c < p.owner.length && p.owner[c] === seat) ?? NONE : NONE);
function draw(p, dice) {
  if (!p.deck.length) { p.deck = dice.shuffle(p.spent); p.spent = []; }
  return p.deck.length ? p.deck.pop() : null;
}

// ---- turns ----
const copy = (p) => ({ ...p, owner: [...p.owner], str: [...p.str], hands: p.hands.map((h) => [...h]), deck: [...p.deck], spent: [...p.spent], reserve: [...p.reserve], outBy: [...p.outBy], back: [...p.back], points: p.points && [...p.points], forts: p.forts && [...p.forts], leaders: p.leaders && [...p.leaders], caps: p.caps && [...p.caps], goals: p.goals && p.goals.map((g) => ({ ...g })), pend: p.pend ? { ...p.pend } : null, bag: p.bag && [...p.bag] });

/** The start of a seat's turn. Changes p. */
function begin(p, events) {
  // who moves first moves with less: lean, at two seats, gives the first seat a third of its fresh armies on its first turn;
  // grade gives each seat in round 1 its place in the order in parts of the whole, so the last to move has all of it
  const s = p.seat, m = muster(p, s), first = p.round === 1, how = p.rule.opening;
  p.left = first && how === "lean" && p.seats === 2 && p.step === 0 ? Math.floor(m.all / 3) : first && how === "grade" ? Math.floor((m.all * (p.seats + p.step)) / (2 * p.seats - 1)) : m.all;
  p.took = 0;
  p.phase = p.left ? "place" : "attack";
  if (p.leaders && p.leaders[s] === NONE && p.round >= p.back[s]) { // a lost leader comes back where the seat is strongest
    const mine = mineOf(p, s);
    p.leaders[s] = mine.reduce((a, b) => (p.str[b] > p.str[a] ? b : a));
    events.push({ kind: "leader", seat: s, at: p.leaders[s] });
  }
  events.push({ kind: "muster", seat: s, ...m });
  // scored rounds: what you still hold when your turn comes round again counts, so every seat is scored after the others have answered
  if (p.points && !first) { const n = gain(p, s); p.points[s] += n; events.push({ kind: "score", seat: s, n, all: p.points[s] }); }
  // what you hold at the start of your own turn counts, so the others have had a round to answer
  if ((p.round > 2 || p.rule.capital === "standard") && p.caps && p.owner[p.caps[s]] === s && capsHeld(p, s) >= capsToWin(p)) finish(p, [s], "held the capitals", events);
  else if ((p.round > 2 || p.rule.missions === "standard") && reached(p, s)) finish(p, [s], "reached a secret goal", events);
}
function finish(p, winners, why, events) {
  p.over = { winners, why };
  p.phase = "over";
  events.push({ kind: "end", winners, why });
}

/** Has a seat reached its secret goal? */
export function reached(p, seat) {
  const g = p.goals?.[seat];
  if (!g) return false;
  if (g.kind === "lands") { const w = wholeOf(p, seat); return g.lands.every((k) => w.includes(k)) && w.length >= g.lands.length + (g.plus ?? 0); }
  if (g.kind === "strong") return p.owner.filter((o, i) => o === seat && p.str[i] >= (g.deep ?? 3)).length >= g.many;
  if (g.kind === "rival" && g.seat !== seat && p.outBy[g.seat] === seat) return true;
  const share = g.kind === "share" ? g.many : g.fall ?? Math.ceil((p.owner.length * 45) / 100);
  return (g.kind === "share" || p.outBy[g.seat] !== NONE) && cellsOf(p, seat) >= share;
}
/** How many capitals win: more than half, your own among them. */
export const capsToWin = (p) => (p.rule.capital === "standard" ? p.seats : Math.floor(p.seats / 2) + 1);
export const capsHeld = (p, seat) => p.caps.filter((c) => p.owner[c] === seat).length;

/** Won already? Changes p. */
function settle(p, events) {
  const s = p.seat, live = living(p);
  if (live.length === 1) finish(p, live, "the only one left", events);
  else if (cellsOf(p, s) >= goalOf(p)) finish(p, [s], "held enough of the land", events);
  else if (p.rule.missions === "standard" && reached(p, s)) finish(p, [s], "reached a secret goal", events);
  else if (p.rule.capital === "standard" && p.caps && capsHeld(p, s) >= capsToWin(p)) finish(p, [s], "held the capitals", events);
}

/** A new turn: the weather, if it is being played with. It changes every turn, so a storm closes the water to the seat
 * that moves in it and to nobody else (version 9: it lasted a round, and at two seats the first seat won 55 games in 100).
 * Unrest comes only with the first turn of a round, as often as it did. Changes p. */
function weather(p, dice, events, fresh) {
  if (p.event === undefined) return;
  p.event = dice.pick(["calm", "calm", "calm", "harvest", "storm", "unrest"]);
  if (p.event === "unrest" && !fresh) p.event = "calm";
  if (p.event === "unrest") {
    const live = living(p), most = live.reduce((a, b) => (cellsOf(p, b) > cellsOf(p, a) ? b : a)), mine = mineOf(p, most);
    if (mine.length > 3) {
      const low = Math.min(...mine.map((i) => p.str[i])), at = dice.pick(mine.filter((i) => p.str[i] === low));
      p.owner[at] = NONE;
      if (p.leaders && p.leaders[most] === at) { p.leaders[most] = NONE; p.back[most] = p.round + 2; }
      events.push({ kind: "event", what: "unrest", at, seat: most });
      return;
    }
    p.event = "calm";
  }
  if (p.event !== "calm") events.push({ kind: "event", what: p.event });
}

/** The end of scored rounds: everyone left scores once more, and the most points wins; level on points, the most land. Changes p. */
function tally(p, live, events) {
  for (const s of live) { const n = gain(p, s); p.points[s] += n; events.push({ kind: "score", seat: s, n, all: p.points[s], last: true }); }
  const top = Math.max(...live.map((s) => p.points[s])), level = live.filter((s) => p.points[s] === top), most = Math.max(...level.map((s) => cellsOf(p, s)));
  return finish(p, level.filter((s) => cellsOf(p, s) === most), "scored the most over the rounds", events);
}
/** A game with no round limit still ends after this many rounds, on the most land, for players who will never break a stalemate. */
export const SAFETY = 100;
/** Pass the turn: seats in a fixed order, or with the first seat moving on each round when the rules say so. Changes p. */
function pass(p, dice, events) {
  const live = living(p);
  let fresh = false;
  if (p.took && p.rule.cards !== "none") {
    const c = draw(p, dice);
    if (c !== null) { p.hands[p.seat].push(c); events.push({ kind: "card", seat: p.seat, card: c }); }
  }
  do {
    if (++p.step === p.seats) {
      p.step = 0;
      p.round++;
      if (p.round > (p.rounds || SAFETY)) {
        if (p.points) return tally(p, live, events);
        const most = Math.max(...live.map((s) => cellsOf(p, s)));
        return finish(p, live.filter((s) => cellsOf(p, s) === most), p.rounds ? "held the most land at the end" : "held the most land when the long war was called off", events);
      }
      fresh = true;
    }
    p.seat = (p.step + (p.first ?? 0) + (p.rule.order === "rotate" ? p.round - 1 : 0)) % p.seats;
  } while (!p.owner.includes(p.seat));
  if (p.round > 1) weather(p, dice, events, fresh);
  begin(p, events);
  return undefined;
}

// ---- the start ----
/** Who claims, or places at the start, next. Changes p. */
function opening(p, dice, events) {
  if (p.phase === "claim") {
    if (p.owner.includes(NONE)) { // back and forth, so that nobody always has the last word
      const c = p.owner.filter((o) => o !== NONE).length, k = c % p.seats;
      p.seat = ((p.rule.setup === "one" ? k : Math.floor(c / p.seats) % 2 ? p.seats - 1 - k : k) + (p.first ?? 0)) % p.seats;
      return;
    }
    p.phase = "setup";
    if (p.rule.setup !== "one") p.seat = (p.seats - 1 + (p.first ?? 0)) % p.seats; // one: on from whoever claimed last
    if (p.rule.armies === "box") p.reserve = p.reserve.map((_, s) => Math.max(0, BOX[p.seats] - cellsOf(p, s)));
  }
  if (p.reserve.some((r) => r > 0)) {
    do p.seat = (p.seat + 1) % p.seats; while (!p.reserve[p.seat]);
    p.left = Math.min(p.still !== undefined ? 2 : p.rule.setup === "one" ? 1 : 5, p.reserve[p.seat]);
    return;
  }
  p.seat = p.first ?? 0;
  if (p.caps && p.rule.capital === "standard") { p.phase = "capital"; p.caps = p.caps.map(() => NONE); return; } // chosen round the table, unseen until all have
  if (p.caps) p.caps = p.caps.map((c, s) => { const mine = mineOf(p, s); return mine.reduce((a, b) => (p.str[b] > p.str[a] ? b : a)); });
  ready(p, events);
}
/** Setting up is over: the first turn begins. Changes p. */
function ready(p, events) {
  if (p.leaders) p.leaders = p.leaders.map((_, s) => { const mine = mineOf(p, s); return mine.reduce((a, b) => (p.str[b] > p.str[a] ? b : a)); });
  events.push({ kind: "ready" });
  begin(p, events);
}

// ---- fights ----
/** Seat `was` has no land left. Changes p. */
function out(p, was, by, events) {
  p.outBy[was] = by;
  p.hands[by].push(...p.hands[was]);
  p.hands[was] = [];
  events.push({ kind: "out", seat: was, by });
}
/** After a knockout, under the trade rule: holding five cards or more with a set to hand in, hand in now and place it before attacking on. Changes p. */
function spoils(p, events) {
  if (p.over || p.rule.spoils !== "trade" || p.hands[p.seat].length < HAND + (p.rule.cards === "standard" ? 1 : 0) || !setsOf(p, p.seat).length) return; // standard: from six, down to four
  p.phase = "place";
  events.push({ kind: "spoils", seat: p.seat, n: p.hands[p.seat].length });
}
/** One die: thrown fair, or drawn from the open bag of throws, which is topped up with a fresh set when it runs low. Changes p. */
function throwOne(p, dice) {
  if (!p.bag) return dice.die();
  if (p.bag.reduce((n, c) => n + c, 0) < BAG.low) p.bag = p.bag.map((c) => c + BAG.each);
  let r = dice.below(p.bag.reduce((n, c) => n + c, 0)), face = 0;
  while (r >= p.bag[face]) r -= p.bag[face++];
  p.bag[face]--;
  return face + 1;
}
/** One volley, or volleys until it is settled. Changes p. */
function fight(p, m, dice, events) {
  const s = p.seat, was = p.owner[m.to], rolls = [], had = p.str[m.from], how = terms(p, m.from, m.to);
  let held = p.str[m.to], thrown = 0;
  do {
    const A = Array.from({ length: Math.min(how.a, p.str[m.from] - 1) }, () => throwOne(p, dice)).sort((x, y) => y - x);
    const D = Array.from({ length: Math.min(how.d, held) }, () => throwOne(p, dice)).sort((x, y) => y - x);
    const [a, d] = meet(A, D, how);
    thrown = A.length;
    p.str[m.from] -= a;
    held = Math.max(0, held - d);
    rolls.push([A, D]);
  } while (m.roll === "all" && held > 0 && p.str[m.from] > 1);
  if (held === 0 && p.str[m.from] < 2) held = 1; // nobody is left to walk in, so one defender holds on
  const won = held === 0, lost = { attacker: had - p.str[m.from], defender: p.str[m.to] - held };
  p.str[m.to] = held;
  events.push({ kind: "fight", seat: s, from: m.from, to: m.to, was, rolls, won, lost });
  if (!won) return;
  const least = p.rule.advance === "dice" ? Math.min(thrown, p.str[m.from] - 1) - 1 : 0; // more to move in on top of the first
  p.owner[m.to] = s;
  p.took++;
  p.str[m.to] = 1;
  p.str[m.from] -= 1;
  events.push({ kind: "take", seat: s, at: m.to, was });
  if (p.leaders && was !== NONE && p.leaders[was] === m.to) { p.leaders[was] = NONE; p.back[was] = p.round + 2; events.push({ kind: "leaderlost", seat: was, by: s }); }
  const knocked = was !== NONE && !p.owner.includes(was);
  if (knocked) out(p, was, s, events);
  else if (was !== NONE && stands(p, p.owner.indexOf(was))) events.push({ kind: "stand", seat: was, at: p.owner.indexOf(was), by: s }); // down to its last province, which nobody can attack
  settle(p, events);
  if (p.over) return;
  if (p.str[m.from] > 1) { p.phase = "occupy"; p.pend = { from: m.from, to: m.to, ...(least > 0 ? { least } : {}), ...(knocked ? { out: was } : {}) }; return; }
  if (p.leaders?.[s] === m.from) p.leaders[s] = m.to;
  if (knocked) spoils(p, events);
}

/** Every amount from one to `n`: a stack can be split exactly. */
export const amounts = (n) => Array.from({ length: Math.max(0, n) }, (_, i) => i + 1);

export const banners = {
  id: "banners", version: "15",
  options: {
    style: { values: ["classic", "ours", "custom"], normal: "classic" }, seats: { values: [2, 3, 4, 5, 6], normal: 4 }, map: { values: MAPS, normal: "world" },
    ...SWITCHES, ...Object.fromEntries(EXPANSIONS.map((x) => [x, off])),
    marks: { check: checkMarks, normal: null }, // legacy hook: an open option, given only to a campaign's games (./legacy.js)
  },

  setup(o, dice) {
    const key = dice.below(0x40000000), map = mapOf(o), b = boardOf({ key, map }), all = b.near.map((_, i) => i);
    const rule = SETS[o.style] ? { ...SETS[o.style] } : { ...Object.fromEntries(Object.keys(SWITCHES).map((k) => [k, o[k]])), trail: TRAIL };
    const third = rule.third !== "none" && o.seats === 2 && rule.start !== "far", each = Math.floor(b.n / (o.seats + (third ? 1 : 0)));
    const p = { classic: true, style: o.style, rule, key, map, seats: o.seats, owner: Array(b.n).fill(NONE), str: Array(b.n).fill(rule.neutral), hands: Array.from({ length: o.seats }, () => []), deck: [], spent: [], traded: 0, reserve: Array(o.seats).fill(0), outBy: Array(o.seats).fill(NONE), seat: 0, step: 0, round: 1, rounds: rule.rounds, phase: "place", left: 0, took: 0, pend: null, over: null, forts: null, leaders: null, back: Array(o.seats).fill(0), caps: null, goals: null, points: rule.score === "rounds" && rule.rounds ? Array(o.seats).fill(0) : null, bag: rule.luck === "bag" ? Array(6).fill(BAG.each) : null };
    if (rule.cards !== "none") p.deck = dice.shuffle([...all, b.n, b.n + 1]);
    if (o.forts) p.forts = all.map(() => 0);
    if (o.leaders) p.leaders = Array(o.seats).fill(NONE);
    if (o.capitals && capitalsAt(o.seats, rule.capital) !== "no") p.caps = Array(o.seats).fill(0);
    if (o.events) p.event = "calm";
    if (o.secrets && rule.missions === "standard" && b.lands.length >= 6) {
      const big = b.lands.map((_, k) => k).sort((x, y) => b.sizes[y] - b.sizes[x] || x - y), share = Math.round(b.n * MISSIONS.share);
      const deck = dice.shuffle([...MISSIONS.pairs.map(([x, y, plus]) => ({ kind: "lands", lands: [big[x], big[y]], ...(plus ? { plus } : {}) })), { kind: "share", many: share }, { kind: "strong", many: Math.round(b.n * MISSIONS.deep), deep: 2 }, ...Array.from({ length: MISSIONS.colours }, (_, c) => ({ kind: "rival", seat: c, fall: share }))]);
      p.goals = deck.slice(0, o.seats).map((g, s) => (g.kind === "rival" && (g.seat >= o.seats || g.seat === s) ? { kind: "share", many: share } : g));
    } else if (o.secrets) {
      const lands = b.lands.map((_, k) => k), pairs = lands.flatMap((x) => lands.filter((y) => y > x && b.sizes[x] + b.sizes[y] >= b.n / 6 && b.sizes[x] + b.sizes[y] <= b.n / 3.4).map((y) => [x, y]));
      const all = dice.shuffle([...dice.shuffle(pairs).slice(0, 5).map((x) => ({ kind: "lands", lands: x })), { kind: "share", many: Math.ceil((b.n * 45) / 100) }, { kind: "strong", many: Math.ceil((b.n * 30) / 100) }, ...Array.from({ length: o.seats > 2 && rule.last !== "stands" ? o.seats : 0 }, (_, s) => ({ kind: "rival", seat: s }))]);
      p.goals = Array.from({ length: o.seats }, (_, s) => { const k = all.findIndex((g) => g.kind !== "rival" || g.seat !== s); return all.splice(k, 1)[0]; });
    }
    if (rule.first === "drawn") p.first = p.seat = dice.below(o.seats);
    if (rule.start === "far") {
      const at = dice.shuffle(b.starts[o.seats]);
      at.forEach((a, s) => { p.owner[a] = s; p.str[a] = 4; });
      if (p.caps) p.caps = [...at];
      if (p.leaders) p.leaders = [...at];
      applyMarks(p, o.marks, at); // legacy hook
      begin(p, []);
      return p;
    }
    p.reserve = Array(o.seats).fill(rule.armies === "box" ? BOX[o.seats] - each : Math.max(6, each));
    applyMarks(p, o.marks); // legacy hook
    if (rule.start === "claimed" && !third) { p.phase = "claim"; p.str = p.str.map(() => 0); p.seat = p.first ?? 0; return p; }
    const dealt = dice.shuffle(all);
    dealt.slice(0, each * o.seats).forEach((i, k) => { p.owner[i] = k % o.seats; p.str[i] = 1; });
    if (third) { // the third army: the next share of the land, with a seat's armies in all spread as evenly as they go
      const still = dice.shuffle(dealt.slice(each * o.seats, each * (o.seats + 1))), many = BOX[2], low = Math.floor(many / still.length);
      if (rule.third === "placed") { still.forEach((i) => { p.str[i] = 1; }); p.still = many - still.length; } // the rest placed by the players
      else still.forEach((i, k) => { p.str[i] = low + (k < many - low * still.length ? 1 : 0); });
    }
    p.phase = "setup";
    p.seat = (o.seats - 1 + (p.first ?? 0)) % o.seats;
    opening(p, dice, []);
    return p;
  },
  turn: (p) => (p.over ? null : p.seat),

  moves(p) {
    const s = p.seat, out = [], mine = mineOf(p, s);
    if (p.phase === "claim") return p.owner.flatMap((o, at) => (o === NONE ? [{ do: "claim", at }] : []));
    if (p.phase === "block") return p.owner.flatMap((o, at) => (o === NONE ? [{ do: "block", at }] : []));
    if (p.phase === "capital") return mine.map((at) => ({ do: "capital", at }));
    if (p.phase === "occupy") return [0, ...amounts(p.str[p.pend.from] - 1)].filter((n) => n >= (p.pend.least ?? 0)).map((n) => ({ do: "occupy", n }));
    const place = () => mine.flatMap((at) => amounts(p.left).map((n) => ({ do: "place", at, n })));
    if (p.phase === "setup") return place();
    if (p.phase === "place") {
      const sets = setsOf(p, s).map((cards) => ({ do: "trade", cards }));
      if (p.hands[s].length >= HAND && sets.length) return sets;
      return [...place(), ...sets, ...(p.forts && p.left >= FORT ? mine.filter((at) => !p.forts[at]).map((at) => ({ do: "fort", at })) : [])];
    }
    const truce = p.rule.opening === "truce" && p.round === 1; // the first round is for placing, not striking
    if (!truce) for (const from of mine) if (p.str[from] > 1) for (const to of nearOf(p, from)) if (p.owner[to] !== s && !stands(p, to)) out.push({ do: "attack", from, to, roll: "once" }, { do: "attack", from, to, roll: "all" });
    for (const from of mine) {
      if (p.str[from] < 2) continue;
      const seen = new Set([from]), list = [from];
      for (let i = 0; i < list.length; i++) for (const m of nearOf(p, list[i])) if (!seen.has(m) && p.owner[m] === s) { seen.add(m); list.push(m); }
      for (const to of list.slice(1).sort((a, b) => a - b)) for (const n of amounts(p.str[from] - 1)) out.push({ do: "move", from, to, n });
    }
    return [{ do: "end" }, ...out];
  },

  apply(before, m, dice) {
    const p = copy(before), events = [], s = p.seat;
    if (m.do === "claim") {
      p.owner[m.at] = s;
      p.str[m.at] = 1;
      events.push({ kind: "claim", seat: s, at: m.at });
      opening(p, dice, events);
    } else if (m.do === "block") { // two players: 1 of the still army's, after your own
      p.str[m.at]++;
      p.still--;
      events.push({ kind: "block", seat: s, at: m.at });
      p.phase = "setup";
      opening(p, dice, events);
    } else if (m.do === "capital") {
      p.caps[s] = m.at;
      events.push({ kind: "capital", seat: s });
      if (p.caps.includes(NONE)) p.seat = (s + 1) % p.seats;
      else { p.seat = p.first ?? 0; events.push({ kind: "capitals", at: [...p.caps] }); ready(p, events); }
    } else if (m.do === "place") {
      p.str[m.at] += m.n;
      p.left -= m.n;
      events.push({ kind: "place", seat: s, at: m.at, n: m.n });
      if (p.phase === "setup") { p.reserve[s] -= m.n; if (!p.left) { if (p.still > 0) p.phase = "block"; else opening(p, dice, events); } } else if (!p.left) { p.phase = "attack"; settle(p, events); }
    } else if (m.do === "trade") {
      const n = setWorth(p, s, m.cards), at = heldOf(p, s, m.cards);
      p.hands[s] = p.hands[s].filter((c) => !m.cards.includes(c));
      p.spent.push(...m.cards);
      p.traded++;
      p.left += n;
      if (at !== NONE) p.str[at] += 2;
      events.push({ kind: "trade", seat: s, n, cards: m.cards, ...(at !== NONE ? { at } : {}) });
    } else if (m.do === "fort") {
      p.forts[m.at] = 1;
      p.left -= FORT;
      events.push({ kind: "fort", seat: s, at: m.at });
      if (!p.left) p.phase = "attack";
    } else if (m.do === "attack") fight(p, m, dice, events);
    else if (m.do === "occupy") {
      const { from, to } = p.pend;
      p.str[from] -= m.n;
      p.str[to] += m.n;
      if (p.leaders?.[s] === from && p.str[to] >= p.str[from]) p.leaders[s] = to; // a leader goes with the larger part
      events.push({ kind: "occupy", seat: s, to, n: m.n + 1 });
      const knocked = p.pend.out !== undefined;
      p.pend = null;
      p.phase = "attack";
      settle(p, events);
      if (knocked) spoils(p, events);
    } else {
      if (m.do === "move") {
        p.str[m.from] -= m.n;
        p.str[m.to] += m.n;
        if (p.leaders?.[s] === m.from && m.n >= p.str[m.from]) p.leaders[s] = m.to;
        events.push({ kind: "move", seat: s, from: m.from, to: m.to, n: m.n });
      } else events.push({ kind: "done", seat: s });
      settle(p, events);
      if (!p.over) pass(p, dice, events);
    }
    return { position: p, events };
  },
  result: (p) => p.over,
};
