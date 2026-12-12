// SPDX-License-Identifier: AGPL-3.0-or-later
// The traders add-on's wagons scenario (ruling 200), on Traditional without the fishermen, rivers, caravans, raids, seafaring or
// cities add-ons, and not in the game for two: a wagon of each player hauls wares between a castle, a quarry and a glassworks.
// traders.js calls in here; nothing here imports it back.
//   - Each seat has one wagon on level 1 to 5 (4, 5, 6, 7, 7 move points; 1 to 5 gold for a delivery), set on the corner of the
//     seat's second town, which is a town (it still brings 1 good for each hex). Level 5 scores 1 point. A level costs Clay,
//     Wool and Stone (an extra Clay from level 4), bought in the trading or building part of the turn.
//   - The wagon moves at the end of the turn, after trading and building: 1 Grain buys 2 move points once a turn. A path with
//     no road costs 2 move points, one of your own roads 1, a rival's road 1 and 1 gold to its owner; a barbarian on a path
//     adds 2. Unused points are lost, no move is part-way along a path, and wagons may share a corner.
//   - A wagon must stop on a trade hex's plaza. Arriving with no token takes the top token of that plaza's stack; arriving with
//     the token for that place gives 1 point and gold by level, and takes a new token there.
//   - 3 barbarians stand on paths. Next to one, a wagon of level 2 or more may roll a die: on a number its card shows (level 2:
//     6; 3: 5 or 6; 4: 4 to 6; 5: 3 to 6) the barbarian goes to any empty path; once for each barbarian a turn.
//   - A 7 (after the halving) and a Knight card move a barbarian to any empty path, and onto a road take a card from its owner.
//   - A roll of 2 or 12 is rolled again; the Progress cards are replaced by this scenario's deck; there is no Longest Road.
//   - Gold starts at 5. 2 gold buy a good, twice a turn at most; 4 alike (3 at a 3:1 harbour) buy 1 gold. A 7 does not count
//     gold and the Monopoly card never takes it. The goal is 3 higher (13).
//   - ours: the corner and edge board has no hex centre with spokes, so each trade hex has one corner for its plaza (the inner
//     corner touching three land hexes) and wagons run along edges from corner to corner; the trade hexes (no number, no goods)
//     take the place of the desert, a Wool hex and a Grain hex on the coast, and the 2 and 12 tokens are left out.
//   - unsure rule: the 12 tokens of a stack are split 6 and 6 between its two wares; 18 tokens a stack on the 5-6 board.
//   - unsure rule: the 5-6 board's goal is also 13, the trade hexes there replace one of its two deserts, and its second 2 and
//     12 tokens are swapped for middle numbers (3 to 5, 9 to 11) so that no hex shows a number that is never rolled.
//   - unsure rule: the deck counts as listed (15 Knights, 3 road building, 3 second hauls, 3 points: 24 cards) though the rules
//     call it 25 or 26; the 5-6 board adds 6, 3 and 3. The cards with a 2 or 12 on them keep their events: no re-roll then.
//   - unsure rule: the upgrade costs are the commonest reading (see UPGRADE below).
//   - unsure rule: a wagon with no gold cannot pay a toll, so it cannot use that road; a second haul gives a full new move.
//   - gap: gold cannot be traded between players (as in the raids).
import { DESERT, NONE, inner, shapeFor } from "./corner.js";
import { fishOn } from "./fish.js";
import { caravansOn } from "./caravans.js";
import { barbariansOn } from "./barbarians.js";
import { coinRate, numbersOn, riversOn } from "./rivers.js";

const { take, canPay, total, give } = inner;
export const MOVE = [4, 5, 6, 7, 7], DELIVERY = [1, 2, 3, 4, 5], DRIVE_MIN = [7, 6, 5, 4, 3], MAX_LEVEL = 5;
/** What each level costs, by the level reached (Grain, Stone, Clay, Timber, Wool). unsure rule: levels 2 and 3 cost a Clay, a
 *  Wool and a Stone, levels 4 and 5 two Clay, a Wool and a Stone. */
export const UPGRADE = { 2: [0, 1, 1, 0, 1], 3: [0, 1, 1, 0, 1], 4: [0, 1, 2, 0, 1], 5: [0, 1, 2, 0, 1] };
export const GOLD_START = 5, BUY = 2, BUYS = 2, GOAL = 3, EXTRA_MOVE = 2, BARBARIANS = 3, TOWN_ONE = 1, TOP_LEVEL_POINT = 1;
/** The places and the wares (tools, sand, marble, glass), the place each ware goes to, and the wares each place's stack holds. */
export const PLACES = ["castle", "quarry", "glassworks"], WARES = ["tools", "sand", "marble", "glass"];
export const DEST = [1, 2, 0, 0], STACKS = [[0, 1], [2, 1], [0, 3]];
export const TOKENS = { base: 12, big: 18 };
export const DECK = { base: { knight: 15, roads: 3, second: 3, point: 3 }, big: { knight: 21, roads: 6, second: 6, point: 3 } };
export const WAGON_MOVES = ["wup", "wbuygood", "wbuygold", "wbuy", "wmove", "wdrive", "wplace", "wbar"];

export const wagonsOn = (o) => o.wagons === "on" && !fishOn(o) && !riversOn(o) && !caravansOn(o) && !barbariansOn(o) && (o.sea ?? "off") === "off" && o.cities !== "on";

/** A path: an edge with land beside it. */
const landEdge = (p, sh, e) => sh.edges[e].hexes.some((i) => p.land[i]);
export const pathsOf = (p) => { const sh = shapeFor(p); return sh.edges.flatMap((_, e) => (landEdge(p, sh, e) ? [e] : [])); };
const other = (sh, e, c) => (sh.edges[e].ends[0] === c ? sh.edges[e].ends[1] : sh.edges[e].ends[0]);

export function setupWagons(p, o, dice) {
  const sh = shapeFor(p), big = p.layout === "big", L = big ? "big" : "base", land = (i) => Boolean(p.land[i]);
  const lands = sh.cells.flatMap((_, i) => (land(i) ? [i] : []));
  const coastal = lands.filter((i) => sh.near[i].length < 6 || sh.near[i].some((j) => !land(j)));
  let trade = [];
  for (let t = 0; t < 200 && trade.length < 3; t++) {
    const got = [];
    for (const c of dice.shuffle(coastal)) if (got.length < 3 && !sh.near[c].some((m) => got.includes(m))) got.push(c);
    if (got.length > trade.length) trade = got;
  }
  for (const c of coastal) if (trade.length < 3 && !trade.includes(c)) trade.push(c);
  const pool = lands.map((i) => p.good[i]);
  for (const g of [DESERT, 4, 0]) pool.splice(pool.indexOf(g), 1); // one desert, one Wool hex and one Grain hex go
  const good = [...p.good], num = sh.cells.map(() => 0), left = dice.shuffle(pool);
  for (const i of lands) good[i] = trade.includes(i) ? DESERT : left.pop();
  const tokens = lands.map((i) => p.num[i]).filter((n) => n > 0);
  const keep = tokens.filter((n) => n !== 2 && n !== 12); // no 2 or 12 on the board; unsure rule: the 5-6 board's second 2 and 12 go too, its gaps filled with the middle numbers
  for (let k = 0; keep.length < tokens.length - 2; k++) keep.push([4, 10, 5, 9, 3, 11][k % 6]);
  tokens.splice(0, tokens.length, ...keep);
  numbersOn(sh, lands.filter((i) => !trade.includes(i) && good[i] !== DESERT), tokens, num, dice);
  const plaza = trade.map((h) => { // ours: the inner corner of the hex
    const cs = sh.hexCorners[h], inside = cs.filter((c) => sh.corners[c].hexes.filter(land).length === 3);
    return (inside.length ? inside : cs).slice().sort((a, b) => a - b)[0];
  });
  const st = STACKS.map(([a, b]) => dice.shuffle([...Array(TOKENS[L] / 2).fill(a), ...Array(TOKENS[L] / 2).fill(b)]));
  const bad = new Set(plaza), paths = pathsOf({ ...p, good }).filter((e) => !sh.edges[e].ends.some((c) => bad.has(c)));
  const bar = dice.shuffle(paths).slice(0, BARBARIANS);
  const deck = dice.shuffle(Object.entries(DECK[L]).flatMap(([k, n]) => Array(n).fill(k)));
  const wg = { hex: trade, plaza, st, lvl: Array(p.seats).fill(1), at: Array(p.seats).fill(NONE), carry: Array(p.seats).fill(NONE), gold: Array(p.seats).fill(GOLD_START), pts: Array(p.seats).fill(0), bar, mp: 0, grain: 0, drove: [], place: NONE, extra: 0, spent: 0 };
  return { ...p, good, num, robber: NONE, deck, wg, rule: { ...p.rule, goal: p.rule.goal + GOAL } };
}

/** What a step along a path costs a seat in move points, and the owner of a rival's road to pay a gold to (or NONE). */
export function stepCost(p, s, e) {
  const o = p.road[e], toll = o !== NONE && o !== s ? o : NONE;
  return { cost: (o === NONE ? 2 : 1) + (p.wg.bar.includes(e) ? 2 : 0), toll };
}
export const wagonPoints = (p, s) => p.wg.pts[s] + (p.wg.lvl[s] === MAX_LEVEL ? TOP_LEVEL_POINT : 0);
const plazaOf = (p, c) => p.wg.plaza.indexOf(c);

function barMoves(p) {
  const wg = p.wg, free = pathsOf(p).filter((e) => !wg.bar.includes(e));
  return wg.bar.flatMap((_, k) => free.map((to) => ({ do: "wbar", bar: k, to })));
}
/** The wagon phase's moves. */
function moveMoves(p) {
  const s = p.seat, wg = p.wg, sh = shapeFor(p), out = [], c = wg.at[s], lvl = wg.lvl[s];
  if (wg.place !== NONE) { const free = pathsOf(p).filter((e) => !wg.bar.includes(e)); return free.map((to) => ({ do: "wplace", at: to })); }
  if (c !== NONE) {
    if (p.hands[s][0] > 0 && !wg.grain) out.push({ do: "wbuy" });
    for (const e of sh.corners[c].edges) {
      if (!landEdge(p, sh, e)) continue;
      const { cost, toll } = stepCost(p, s, e);
      if (cost <= wg.mp && (toll === NONE || wg.gold[s] >= 1)) out.push({ do: "wmove", at: e, to: other(sh, e, c) });
      const k = wg.bar.indexOf(e);
      if (k >= 0 && lvl >= 2 && !wg.drove.includes(k)) out.push({ do: "wdrive", bar: k, at: e });
    }
  }
  if (!p.played && p.held[s].includes("second")) out.push({ do: "use", card: "second" });
  out.push({ do: "wdone" });
  return out;
}
/** The add-on's moves in the other phases: upgrades and gold, the barbarian a 7 or a Knight moves. */
export function wagonsMoves(p, out) {
  const s = p.seat, wg = p.wg;
  if (p.phase === "wagon") return moveMoves(p);
  if (p.phase === "robber") return barMoves(p);
  if (s >= p.seats || (p.phase !== "main" && p.phase !== "build")) return out;
  const lvl = wg.lvl[s];
  if (lvl < MAX_LEVEL && canPay(p.hands[s], UPGRADE[lvl + 1])) out.push({ do: "wup" });
  if (p.phase === "main") {
    if (!p.played && p.held[s].includes("second")) out.push({ do: "use", card: "second" });
    if (wg.gold[s] >= BUY && wg.spent < BUYS) for (let g = 0; g < 5; g++) if (p.bank[g] > 0) out.push({ do: "wbuygood", good: g });
    const r = coinRate(p, s);
    for (let g = 0; g < 5; g++) if (p.hands[s][g] >= r) out.push({ do: "wbuygold", give: g });
  }
  return out;
}

/** A wagon arrives on a plaza: a delivery for the place's token, then a token to carry when none is. */
function arrive(p, s, k, events) {
  const wg = p.wg, w = wg.carry[s];
  if (w !== NONE && DEST[w] === k) {
    const gold = DELIVERY[wg.lvl[s] - 1];
    wg.pts[s]++; wg.gold[s] += gold; wg.carry[s] = NONE;
    events.push({ kind: "deliver", seat: s, ware: w, at: k, gold });
  }
  if (wg.carry[s] === NONE && wg.st[k].length) {
    wg.carry[s] = wg.st[k].pop();
    events.push({ kind: "load", seat: s, ware: wg.carry[s], at: k });
  }
}
/** The wagons' own moves. A 7's or a Knight's barbarian ends the bandit phase: the phase goes back to where it was. */
export function wagonsApply(p, m, events, dice) {
  const s = p.seat, wg = p.wg;
  switch (m.do) {
    case "wup": take(p, s, UPGRADE[wg.lvl[s] + 1]); wg.lvl[s]++; events.push({ kind: "wup", seat: s, lvl: wg.lvl[s] }); break;
    case "wbuygood": wg.gold[s] -= BUY; wg.spent++; p.hands[s][m.good]++; p.bank[m.good]--; events.push({ kind: "wbuygood", seat: s, good: m.good }); break;
    case "wbuygold": { const r = coinRate(p, s); p.hands[s][m.give] -= r; p.bank[m.give] += r; wg.gold[s]++; events.push({ kind: "wbuygold", seat: s, give: m.give, n: r }); break; }
    case "wbuy": p.hands[s][0]--; p.bank[0]++; wg.mp += EXTRA_MOVE; wg.grain = 1; events.push({ kind: "wbuy", seat: s }); break;
    case "wmove": {
      const { cost, toll } = stepCost(p, s, m.at);
      wg.mp -= cost; wg.at[s] = m.to;
      if (toll !== NONE) { wg.gold[s]--; wg.gold[toll]++; }
      events.push({ kind: "wmove", seat: s, at: m.at, to: m.to, cost, ...(toll !== NONE ? { toll } : {}) });
      const k = plazaOf(p, m.to);
      if (k >= 0) { wg.mp = 0; arrive(p, s, k, events); } // the wagon stops on a plaza; the rest of its points are lost
      break;
    }
    case "wdrive": {
      const die = dice.die(), ok = die >= DRIVE_MIN[wg.lvl[s] - 1];
      wg.drove.push(m.bar); if (ok) wg.place = m.bar;
      events.push({ kind: "wdrive", seat: s, at: m.at, die, ok });
      break;
    }
    case "wplace": wg.bar[wg.place] = m.at; wg.place = NONE; events.push({ kind: "wplace", seat: s, at: m.at }); break;
    case "wbar": { // a 7's or a Knight's barbarian: on a rival's road it takes a card, drawn blind, from the road's owner
      wg.bar[m.bar] = m.to; p.phase = p.then;
      const o = p.road[m.to];
      let good = NONE;
      if (o !== NONE && o !== s && total(p.hands[o]) > 0) {
        let r = dice.below(total(p.hands[o]));
        good = p.hands[o].findIndex((v) => (r -= v) < 0);
        give(p, o, s, good, 1);
      }
      events.push({ kind: "wbar", seat: s, at: m.to, from: o !== NONE && o !== s ? o : NONE, good });
      break;
    }
    default: throw new Error(`no such wagon move: ${m.do}`);
  }
}

/** After each move: the second town takes the wagon and is a town; gold bought is counted fresh each turn. */
export function wagonsAfter(p, before, m, events) {
  for (const e of [...events]) {
    if (e.kind === "start" && before.phase === "open" && m.do === "settlement") { p.city[m.at] = 1; p.wg.at[e.seat] = m.at; }
    if (e.kind === "done") p.wg.spent = 0;
  }
}
/** The wagon phase opens at the end of the turn. */
export function wagonsBegin(p, events) {
  const wg = p.wg;
  p.phase = "wagon"; wg.mp = MOVE[wg.lvl[p.seat] - 1]; wg.grain = 0; wg.drove = []; wg.place = NONE; wg.extra = 0;
  events.push({ kind: "wagonturn", seat: p.seat, mp: wg.mp });
}
/** The second haul's move, when the first is done. */
export function wagonsRefill(p, events) {
  const wg = p.wg;
  wg.extra = 0; wg.mp = MOVE[wg.lvl[p.seat] - 1]; wg.grain = 0;
  events.push({ kind: "wagonturn", seat: p.seat, mp: wg.mp });
}
/** A second haul (the card): another full move. */
export function wagonsAgain(p, events) {
  const wg = p.wg, s = p.seat;
  p.held[s].splice(p.held[s].indexOf("second"), 1); p.played = 1;
  events.push({ kind: "use", seat: s, card: "second" });
  if (p.phase === "wagon") { wg.mp = MOVE[wg.lvl[s] - 1]; wg.grain = 0; events.push({ kind: "wagonturn", seat: s, mp: wg.mp }); }
  else wg.extra = 1;
}

// ---- the bot's way: haul the token it carries (or fetch one) by the cheapest path; drive off a barbarian in the way
function distances(p, s, from) {
  const sh = shapeFor(p), d = sh.corners.map(() => Infinity), done = sh.corners.map(() => false);
  d[from] = 0;
  for (;;) {
    let c = NONE;
    sh.corners.forEach((_, i) => { if (!done[i] && d[i] < Infinity && (c === NONE || d[i] < d[c])) c = i; });
    if (c === NONE) return d;
    done[c] = true;
    for (const e of sh.corners[c].edges) {
      if (!landEdge(p, sh, e)) continue;
      const n = other(sh, e, c), { cost, toll } = stepCost(p, s, e);
      d[n] = Math.min(d[n], d[c] + cost + (toll !== NONE ? 1 : 0));
    }
  }
}
const best = (list, score) => list.reduce((a, m) => (a === undefined || score(m) > score(a) ? m : a), undefined);
/** The bot's choice among the wagon moves, or none when the move is the base bot's. */
export function wagonPick(p, all, base) {
  const s = p.seat, wg = p.wg, sh = shapeFor(p), c = wg.at[s];
  const rivals = Array.from({ length: p.seats }, (_, o) => o).filter((o) => o !== s);
  const near = (e, o) => wg.at[o] !== NONE && sh.edges[e].ends.includes(wg.at[o]);
  const harm = (e) => rivals.filter((o) => near(e, o)).length * 5 - (c !== NONE && sh.edges[e].ends.includes(c) ? 20 : 0) - (p.road[e] === s ? 5 : 0);
  if (p.phase === "robber") return best(all, (m) => (p.road[m.to] !== NONE && p.road[m.to] !== s && total(p.hands[p.road[m.to]]) > 0 ? 100 : 0) + harm(m.to) - m.to / 1000 - m.bar / 10000);
  if (p.phase === "wagon") {
    const place = all.filter((m) => m.do === "wplace");
    if (place.length) return best(place, (m) => harm(m.at) - m.at / 1000);
    if (c === NONE) return all.find((m) => m.do === "wdone");
    const w = wg.carry[s], maps = wg.plaza.map((pc) => distances(p, s, pc));
    const goal = w !== NONE ? DEST[w] : maps.reduce((a, d, k) => (d[c] < maps[a][c] ? k : a), 0);
    const d = maps[goal];
    let want = null;
    for (const e of sh.corners[c].edges) {
      if (!landEdge(p, sh, e)) continue;
      const n = other(sh, e, c), { cost } = stepCost(p, s, e), v = cost + d[n];
      if (!want || v < want.v) want = { e, n, v };
    }
    if (!want || d[c] === Infinity) return all.find((m) => m.do === "wdone");
    const drive = all.find((m) => m.do === "wdrive" && m.at === want.e);
    if (drive) return drive;
    const step = all.find((m) => m.do === "wmove" && m.at === want.e);
    if (step) return step;
    return all.find((m) => m.do === "wbuy") ?? all.find((m) => m.do === "wdone");
  }
  if (base && base.do !== "end") return null;
  const h = p.hands[s], up = all.find((m) => m.do === "wup");
  if (up && p.phase === "main") return up;
  const buy = best(all.filter((m) => m.do === "wbuygood"), (m) => -h[m.good]);
  if (buy && wg.gold[s] >= 4) return buy;
  return null;
}
