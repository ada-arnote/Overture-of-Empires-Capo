// SPDX-License-Identifier: AGPL-3.0-or-later
// Frozen copy of glass rules version 8 from ea56374 (src/games/glass/cornerbot.js), changed only in its import paths. Do not edit: npm run check stops when it differs.
// Bots for Pastorale of Plenty, Traditional (corner.js). They settle where the numbers are good and the goods are varied, lay
// roads toward the next good corner, raise cities where grain and ore come in, buy development cards when the hand has
// nothing better to make, play a knight when the robber sits on them or the largest army is in reach, and play the other
// cards when they finish a build. They trade with the bank at their best rate and offer one for one, or two for one, to a
// player who will take it, never to a player two points from winning. The robber goes where it hurts the leader most.
import { DESERT, LIMITS, NONE, PRICE, WAYS, cornerMoves, cornerRate, longestOf, piecesLeft, roomAt, settleSpots, shapeFor, shownPoints } from "./corner.js";

const total = (h) => h.reduce((n, v) => n + v, 0);
const lack = (h, cost) => cost.reduce((n, c, k) => n + Math.max(0, c - h[k]), 0);
const best = (list, f) => (list.length ? list.reduce((a, b) => (f(b) > f(a) ? b : a)) : undefined);

/** What a seat gathers in 36 rolls, good by good. */
export function incomeOf(p, s) {
  const sh = shapeFor(p), out = [0, 0, 0, 0, 0];
  p.built.forEach((o, c) => {
    if (o !== s) return;
    for (const i of sh.corners[c].hexes) if (p.good[i] !== DESERT && i !== p.robber) out[p.good[i]] += WAYS[p.num[i]] * (p.city[c] ? 2 : 1);
  });
  return out;
}
/** How good a corner is to settle for a seat: the dice behind its hexes, more for goods it lacks, more for new kinds, a harbour. */
export function cornerWorth(p, s, c, have = incomeOf(p, s)) {
  const sh = shapeFor(p), early = total(have) < 12;
  let n = 0;
  const kinds = new Set();
  for (const i of sh.corners[c].hexes) {
    if (p.good[i] === DESERT) continue;
    const g = p.good[i], w = WAYS[p.num[i]] * (i === p.robber ? 0.6 : 1);
    // early on brick and lumber build the next settlements; later grain and ore make cities
    const lean = early ? [1.1, 0.9, 1.15, 1.15, 1] : [1.15, 1.2, 0.9, 0.9, 0.95];
    n += w * lean[g] * (have[g] === 0 ? 1.6 : have[g] < 5 ? 1.2 : 1);
    if (!have[g]) kinds.add(g);
  }
  n += kinds.size * 1.5;
  if (p.port[c] !== NONE) n += p.port[c] < 5 ? (have[p.port[c]] >= 5 ? 3 : 1) : 1.5;
  return n;
}
/** Free corners a seat's network can reach by laying roads, with how many roads each takes and the first road toward it. */
function reach(p, s, most = 3) {
  const sh = shapeFor(p), dist = new Map(), first = new Map(), queue = [];
  const mine = new Set();
  p.road.forEach((o, e) => { if (o === s) for (const c of sh.edges[e].ends) if (p.built[c] === NONE || p.built[c] === s) mine.add(c); });
  p.built.forEach((o, c) => { if (o === s) mine.add(c); });
  for (const c of mine) { dist.set(c, 0); queue.push(c); }
  for (let k = 0; k < queue.length; k++) {
    const c = queue[k], d = dist.get(c);
    if (d >= most) continue;
    if (d > 0 && p.built[c] !== NONE && p.built[c] !== s) continue;
    for (const e of sh.corners[c].edges) {
      if (p.road[e] !== NONE) continue;
      const [a, b] = sh.edges[e].ends, x = a === c ? b : a;
      if (dist.has(x)) continue;
      dist.set(x, d + 1);
      first.set(x, d === 0 ? e : first.get(c));
      queue.push(x);
    }
  }
  return { dist, first };
}
/** The next thing worth building: { cost, move, why }. */
function target(p, s) {
  const left = piecesLeft(p, s), have = incomeOf(p, s), h = p.hands[s];
  const spots = left.settlement > 0 ? settleSpots(p, s) : [], towns = left.city > 0 ? p.built.flatMap((o, c) => (o === s && !p.city[c] ? [c] : [])) : [];
  const town = towns.length ? best(towns, (c) => cornerWorth(p, s, c, have)) : undefined, cityMove = town === undefined ? null : { do: "city", at: town };
  if (spots.length) {
    const at = best(spots, (c) => cornerWorth(p, s, c, have));
    if (cityMove && lack(h, PRICE.city) < lack(h, PRICE.settlement)) return { cost: PRICE.city, move: cityMove };
    return { cost: PRICE.settlement, move: { do: "settlement", at } };
  }
  if (cityMove && lack(h, PRICE.city) <= 2) return { cost: PRICE.city, move: cityMove };
  if (left.settlement > 0 && left.road > 0) { // reach toward the best free corner within three roads
    const { dist, first } = reach(p, s);
    const goals = [...dist.keys()].filter((c) => dist.get(c) > 0 && roomAt(p, c));
    const goal = best(goals, (c) => cornerWorth(p, s, c, have) - 4 * dist.get(c));
    if (goal !== undefined) return { cost: PRICE.road, move: { do: "road", at: first.get(goal) } };
  }
  if (cityMove) return { cost: PRICE.city, move: cityMove };
  return { cost: PRICE.card, move: { do: "card" } };
}
/** The best road to lay when one is wanted with no corner in view: the one that makes the longest road longer, else toward open land. */
function roadPick(p, s, list) {
  const now = longestOf(p, s), { dist, first } = reach(p, s), have = incomeOf(p, s);
  const toward = new Map();
  for (const [c, d] of dist) if (d > 0 && roomAt(p, c)) { const e = first.get(c), v = cornerWorth(p, s, c, have) - 4 * d; if (!toward.has(e) || toward.get(e) < v) toward.set(e, v); }
  return best(list, (m) => { const q = { ...p, road: p.road.map((o, e) => (e === m.at ? s : o)) }; return (longestOf(q, s) - now) * 3 + (toward.get(m.at) ?? -20); });
}
/** Would a seat give `out` of good `a` for `inn` of good `b` from `other`? When it brings its next build nearer and beats the bank. */
export function wants(p, s, a, out, b, inn, other, cost = target(p, s).cost) {
  const h = p.hands[s];
  if (h[a] < out || (other !== NONE && shownPoints(p, other) >= p.rule.goal - 2)) return false;
  const was = lack(h, cost), now = lack(h.map((v, g) => v - (g === a ? out : 0) + (g === b ? inn : 0)), cost);
  return now < was ? out < cornerRate(p, s, a) : now === was && inn > out && total(h) - out + inn <= p.rule.hand;
}
/** The plain rule the easy bot answers by: it gives what it has more of for what it has less of, and keeps one. */
const plain = (p, s, give, get, n, k) => { const h = p.hands[s]; return h[get] >= k + 1 && h[give] <= h[get] - k && k <= n; };
/** Where the robber hurts most: rivals' dice on the hex, more for the leader, never one of your own; then the card it takes. */
function robberPick(p, s, all) {
  const sh = shapeFor(p), hurt = (at) => {
    if (p.good[at] === DESERT) return 0;
    let n = 0;
    for (const c of sh.hexCorners[at]) if (p.built[c] !== NONE) n += (p.built[c] === s ? -4 : 1 + shownPoints(p, p.built[c]) / 2) * (p.city[c] ? 2 : 1);
    return n * WAYS[p.num[at]];
  };
  return best(all, (m) => hurt(m.at) + (m.from === undefined ? 0 : 6 + 2 * shownPoints(p, m.from) + Math.min(6, total(p.hands[m.from]))));
}

function plan(p, dice, tier) {
  const all = cornerMoves(p), s = p.seat, h = p.hands[s], has = (m) => all.find((x) => Object.keys(m).every((k) => x[k] === m[k]));
  if (tier === "random") return dice.pick(all);
  const noise = () => (tier === "easy" ? dice.below(8) : 0);
  if (p.phase === "open") {
    if (all[0].do === "settlement") { const have = incomeOf(p, s); return best(all, (m) => cornerWorth(p, s, m.at, have) + noise()); }
    // the opening road: toward the best corner two steps on
    const sh = shapeFor(p), have = incomeOf(p, s);
    return best(all, (m) => { const [a, b] = sh.edges[m.at].ends, far = a === p.last ? b : a; return Math.max(0, ...sh.corners[far].near.filter((c) => c !== p.last && roomAt(p, c)).map((c) => cornerWorth(p, s, c, have))) + noise(); });
  }
  if (p.phase === "discard") { const { cost } = target(p, s); return best(all, (m) => h[m.good] - cost[m.good] + (h[m.good] > cost[m.good] ? 0.1 * h[m.good] : 0)); }
  if (p.phase === "robber") return tier === "easy" ? dice.pick(all) : robberPick(p, s, all);
  if (p.phase === "roads") return roadPick(p, s, all);
  const mineBlocked = p.robber !== NONE && shapeFor(p).hexCorners[p.robber].some((c) => p.built[c] === s) && p.good[p.robber] !== DESERT;
  const knight = has({ do: "use", card: "knight" });
  const armyNear = () => p.army !== s && p.knights[s] + 1 >= Math.max(LIMITS.army, p.army === NONE ? 0 : p.knights[p.army] + 1);
  if (p.phase === "roll") {
    if (knight && tier !== "easy" && (mineBlocked || (armyNear() && p.knights[s] + 1 >= LIMITS.army))) return knight;
    return { do: "roll" };
  }
  // the main part of the turn
  const { cost, move } = target(p, s), go = has(move);
  const win = all.find((m) => (m.do === "settlement" && shownPoints(p, s) + p.vp[s] + 1 >= p.rule.goal) || (m.do === "city" && shownPoints(p, s) + p.vp[s] + 1 >= p.rule.goal));
  if (win) return win;
  if (knight && tier !== "easy" && (mineBlocked || armyNear())) return knight;
  if (!p.played) {
    const plenty = all.filter((m) => m.do === "use" && m.card === "plenty");
    if (plenty.length) { const pick = best(plenty, (m) => -lack(h.map((v, g) => v + (g === m.a ? 1 : 0) + (g === m.b ? 1 : 0)), cost)); if (lack(h, cost) <= 2 || total(h) < 3) return pick; }
    const mono = all.filter((m) => m.do === "use" && m.card === "monopoly");
    if (mono.length) {
      const haul = (g) => p.hands.reduce((n, x, o) => n + (o === s ? 0 : x[g]), 0), pick = best(mono, (m) => haul(m.good) * (cost[m.good] > h[m.good] ? 2 : 1));
      if (haul(pick.good) >= (tier === "easy" ? 2 : 4)) return pick;
    }
    const roads = has({ do: "use", card: "roads" });
    if (roads && (move.do === "road" || piecesLeft(p, s).road >= 2) && !settleSpots(p, s).length) return roads;
  }
  if (go) return go;
  // the longest road, when a road or two takes it
  const roads = all.filter((m) => m.do === "road");
  if (roads.length && tier !== "easy") {
    const mine = longestOf(p, s), need = p.longest === NONE ? LIMITS.road : p.longest === s ? 99 : longestOf(p, p.longest) + 1;
    if (need - mine <= 2 && need - mine > 0) return roadPick(p, s, roads);
  }
  // trade toward the target: an offer to a player who will take it, else the bank at your best rate
  const short = [0, 1, 2, 3, 4].filter((g) => h[g] < cost[g]), spare = [0, 1, 2, 3, 4].filter((g) => h[g] > cost[g]).sort((a, b) => h[b] - h[a]);
  const aims = new Map(), costOf = (o) => { if (!aims.has(o)) aims.set(o, target(p, o).cost); return aims.get(o); };
  const takes = (m) => shownPoints(p, m.to) < p.rule.goal - 2 && (tier === "normal" ? wants(p, m.to, m.get, m.k, m.give, m.n, s, costOf(m.to)) : plain(p, m.to, m.give, m.get, m.n, m.k));
  if (lack(h, cost) <= 2 + (tier === "normal" ? 1 : 0) || total(h) > p.rule.hand) for (const g of short) {
    for (const x of spare) {
      for (const n of tier === "normal" && h[x] - 2 >= cost[x] && cornerRate(p, s, x) > 2 ? [1, 2] : [1]) {
        const offer = all.find((m) => m.do === "offer" && m.give === x && m.get === g && m.n === n && m.k === 1 && takes(m));
        if (offer) return offer;
      }
      const swap = has({ do: "swap", give: x, get: g });
      if (swap && h[x] - cornerRate(p, s, x) >= cost[x]) return swap;
    }
  }
  // a development card from goods the next build does not need, or a hand about to be halved
  const card = has({ do: "card" });
  if (card) {
    const after = lack(h.map((v, k) => v - PRICE.card[k]), cost) - lack(h, cost);
    if (move.do === "card" || after <= 0 || total(h) > p.rule.hand || (tier === "normal" && after <= 1 && total(h) >= 6)) return card;
  }
  const town = all.find((m) => m.do === "city");
  if (town) return town;
  const settle = all.filter((m) => m.do === "settlement");
  if (settle.length) return best(settle, (m) => cornerWorth(p, s, m.at));
  if (total(h) > p.rule.hand) { // over seven: build what can be built, or swap the biggest pile for the smallest
    if (roads.length) return roadPick(p, s, roads);
    const most = [0, 1, 2, 3, 4].reduce((a, b) => (h[b] - cost[b] > h[a] - cost[a] ? b : a)), least = [0, 1, 2, 3, 4].reduce((a, b) => (h[b] - cost[b] < h[a] - cost[a] ? b : a));
    const swap = has({ do: "swap", give: most, get: least });
    if (swap) return swap;
  }
  return { do: "end" };
}

export function* cornerThinking(p, dice, tier = "normal") {
  if (p.phase === "answer") {
    const a = p.ask, s = p.seat, say = (yes) => ({ do: yes ? "accept" : "refuse" });
    if (a.countered) return say(tier === "normal" ? wants(p, s, a.give, a.n, a.get, a.k, a.to) : plain(p, s, a.get, a.give, a.k, a.n));
    if (tier !== "normal") return say(plain(p, s, a.give, a.get, a.n, a.k));
    const cost = target(p, s).cost;
    if (wants(p, s, a.get, a.k, a.give, a.n, a.from, cost)) return say(true);
    if (p.hands[s][a.give] >= cost[a.give]) return say(false);
    const pts = Array.from({ length: p.seats }, (_, o) => shownPoints(p, o)), leads = pts[a.from] >= 5 && pts.every((v, o) => o === a.from || v < pts[a.from]);
    for (const [n, k] of leads ? [[2, 1], [1, 1]] : [[1, 1], [2, 1]]) {
      const c = cornerMoves(p).find((m) => m.do === "counter" && m.n === n && m.k === k && wants(p, s, m.get, k, a.give, n, a.from, cost));
      if (c) return c;
    }
    return say(false);
  }
  yield;
  return plan(p, dice, tier);
}
