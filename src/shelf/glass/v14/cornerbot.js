// SPDX-License-Identifier: AGPL-3.0-or-later
// Frozen copy of glass rules version 14 from e164839 (src/games/glass/cornerbot.js), changed only in its import paths. Do not edit: npm run check stops when it differs.
// Bots for Pastorale of Plenty, Traditional (corner.js). They settle where the numbers are good and the goods are varied, lay
// roads toward the next good corner, raise cities where grain and ore come in, buy development cards when the hand has
// nothing better to make, play a knight when the robber sits on them or the largest army is in reach, and play the other
// cards when they finish a build. They trade with the bank at their best rate and offer one for one, or two for one, to a
// player who will take it, never to a player two points from winning; an offer of any goods they weigh by how much nearer it
// brings their next build, and counter an offer once at most. In the building step between turns (five and six seats) they build what they can. The robber goes
// where it hurts the leader most. With the seafaring add-on (ruling 200) they play it legally rather than well: they sail ships
// toward a free coast when no road reaches one, take the good their next build lacks from a gold field, and move the pirate as
// they move the robber, where it takes a card; they never move a ship.
import { DESERT, GOLD, LIMITS, NONE, PRICE, WAYS, cornerMoves, cornerRate, dealKey, longestOf, piecesLeft, roomAt, settleSpots, shapeFor, shownPoints, sideOf } from "./corner.js";
/** Offers a bot makes in a turn at most: the rules have no limit (version 10), a bot keeps its own so it never haggles on and on. */
const OFFERS = 10;

const total = (h) => h.reduce((n, v) => n + v, 0);
const lack = (h, cost) => cost.reduce((n, c, k) => n + Math.max(0, c - h[k]), 0);
const one = (g, n) => [0, 1, 2, 3, 4].map((k) => (k === g ? n : 0));
const best = (list, f) => (list.length ? list.reduce((a, b) => (f(b) > f(a) ? b : a)) : undefined);

/** What a seat gathers in 36 rolls, good by good. */
export function incomeOf(p, s) {
  const sh = shapeFor(p), out = [0, 0, 0, 0, 0];
  p.built.forEach((o, c) => {
    if (o !== s) return;
    for (const i of sh.corners[c].hexes) if (p.good[i] !== DESERT && p.good[i] !== GOLD && i !== p.robber) out[p.good[i]] += WAYS[p.num[i]] * (p.city[c] ? 2 : 1);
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
    if (g === GOLD) { n += w * 1.3; continue; } // a gold field pays whatever is lacking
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
/** Seafaring: free coastal corners a seat's ships can reach, with the first ship toward each: from its buildings and the ends of
 *  its ships, over free edges on the sea away from the pirate. */
function reachSea(p, s, most = 6) {
  const sh = shapeFor(p), dist = new Map(), first = new Map(), queue = [];
  const wet = (e) => { const h = sh.edges[e].hexes; return (h.length < 2 || h.some((i) => !p.land[i])) && !(p.pirate !== NONE && h.includes(p.pirate)); };
  p.ship.forEach((o, e) => { if (o === s) for (const c of sh.edges[e].ends) if (p.built[c] === NONE || p.built[c] === s) { dist.set(c, 0); queue.push(c); } });
  p.built.forEach((o, c) => { if (o === s && !dist.has(c)) { dist.set(c, 0); queue.push(c); } });
  for (let k = 0; k < queue.length; k++) {
    const c = queue[k], d = dist.get(c);
    if (d >= most || (d > 0 && p.built[c] !== NONE && p.built[c] !== s)) continue;
    for (const e of sh.corners[c].edges) {
      if (p.road[e] !== NONE || p.ship[e] !== NONE || !wet(e)) continue;
      const [a, b] = sh.edges[e].ends, x = a === c ? b : a;
      if (dist.has(x)) continue;
      dist.set(x, d + 1); first.set(x, d === 0 ? e : first.get(c)); queue.push(x);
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
  if (p.sea && left.settlement > 0 && left.ship > 0) { // no road reaches a free corner: sail toward a free coast
    const { dist, first } = reachSea(p, s), sh = shapeFor(p);
    const goals = [...dist.keys()].filter((c) => dist.get(c) > 0 && roomAt(p, c) && sh.corners[c].hexes.some((i) => p.land[i]));
    const goal = best(goals, (c) => cornerWorth(p, s, c, have) - 3 * dist.get(c));
    if (goal !== undefined) return { cost: PRICE.ship, move: { do: "ship", at: first.get(goal) } };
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
/** Would a seat give the goods `out` for the goods `inn` from `other` (both counted good by good)? When it brings its next build
 *  nearer for less than the bank would ask, or keeps it as near and grows the hand without passing the limit. */
export function wants(p, s, out, inn, other, cost = target(p, s).cost) {
  const h = p.hands[s];
  if (out.some((v, g) => h[g] < v) || (other !== NONE && shownPoints(p, other) >= p.rule.goal - 2)) return false;
  const was = lack(h, cost), now = lack(h.map((v, g) => v - out[g] + inn[g]), cost), o = total(out), i = total(inn);
  if (now < was) return o < (was - now) * Math.min(...out.flatMap((v, g) => (v ? [cornerRate(p, s, g)] : [])));
  return now === was && i > o && total(h) - o + i <= p.rule.hand;
}
/** The plain rule the easy bot answers by: it gives no more than it gets, keeps one of each good it gives, and gives only goods
 *  it holds more of than each good it gets. */
const plain = (p, s, out, inn) => {
  const h = p.hands[s];
  return total(out) <= total(inn) && out.every((v, g) => !v || (h[g] >= v + 1 && inn.every((w, k) => !w || h[g] - v >= h[k])));
};
/** The next step to make a draft (the seat's own, or its counter) say `give` for `get`: take away first, then add; null when it does. */
function stepTo(d, give, get) {
  for (const side of ["give", "get"]) { const want = side === "give" ? give : get; for (let good = 0; good < 5; good++) if (d[side][good] > want[good]) return { do: "less", side, good }; }
  for (const side of ["give", "get"]) { const want = side === "give" ? give : get; for (let good = 0; good < 5; good++) if (d[side][good] < want[good]) return { do: "put", side, good }; }
  return null;
}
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
  if (p.phase === "gold") { const { cost } = target(p, s); return best(all, (m) => cost[m.good] - h[m.good] + p.bank[m.good] / 100); }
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
  if (p.phase === "build") { const town = all.find((m) => m.do === "city"), settle = all.filter((m) => m.do === "settlement"); return town || (settle.length ? best(settle, (m) => cornerWorth(p, s, m.at)) : { do: "end" }); }
  // the longest road, when a road or two takes it
  const roads = all.filter((m) => m.do === "road");
  if (roads.length && tier !== "easy") {
    const mine = longestOf(p, s), need = p.longest === NONE ? LIMITS.road : p.longest === s ? 99 : longestOf(p, p.longest) + 1;
    if (need - mine <= 2 && need - mine > 0) return roadPick(p, s, roads);
  }
  // trade toward the target: an offer to a player who will take it, else the bank at your best rate
  const short = [0, 1, 2, 3, 4].filter((g) => h[g] < cost[g]), spare = [0, 1, 2, 3, 4].filter((g) => h[g] > cost[g]).sort((a, b) => h[b] - h[a]);
  const aims = new Map(), costOf = (o) => { if (!aims.has(o)) aims.set(o, target(p, o).cost); return aims.get(o); };
  const takes = (o, give, get) => shownPoints(p, o) < p.rule.goal - 2 && !p.tried.includes(dealKey(o, give, get)) && (tier === "normal" ? wants(p, o, get, give, s, costOf(o)) : plain(p, o, get, give));
  if (lack(h, cost) <= 2 + (tier === "normal" ? 1 : 0) || total(h) > p.rule.hand) for (const g of short) {
    for (const x of spare) {
      if (p.offers < OFFERS) for (const n of tier === "normal" && h[x] - 2 >= cost[x] && cornerRate(p, s, x) > 2 ? [1, 2] : [1]) {
        const give = one(x, n), get = one(g, 1), to = [...Array(p.seats).keys()].find((o) => o !== s && takes(o, give, get));
        if (to === undefined) continue;
        const step = stepTo(p.draft || { give: one(0, 0), get: one(0, 0) }, give, get) || { do: "offer", to };
        if (has(step)) return step;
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
  if (p.phase === "answer") { // the offer's goods are counted from the side of the one who made it: give is theirs, get is ours
    const a = p.ask, s = p.seat, say = (yes) => ({ do: yes ? "accept" : "refuse" }), h = p.hands[s];
    if (a.countered) { // other terms came back: take them or not, and never counter again (the rules allow it; a bot keeps it short)
      const mine = sideOf(a, s), other = s === a.from ? a.to : a.from;
      return say(tier === "normal" ? wants(p, s, mine.give, mine.get, other) : plain(p, s, mine.give, mine.get));
    }
    if (tier !== "normal") return say(plain(p, s, a.get, a.give));
    const cost = target(p, s).cost;
    if (wants(p, s, a.get, a.give, a.from, cost)) return say(true);
    if (a.give.every((v, g) => !v || h[g] >= cost[g])) return say(false); // nothing offered is wanted
    // a counter: their goods, or those and one more of the good they give most, for one of ours
    const pts = Array.from({ length: p.seats }, (_, o) => shownPoints(p, o)), leads = pts[a.from] >= 5 && pts.every((v, o) => o === a.from || v < pts[a.from]);
    const top = a.give.indexOf(Math.max(...a.give)), more = a.give.map((v, g) => v + (g === top && p.hands[a.from][g] > v ? 1 : 0)), all = cornerMoves(p);
    for (const inn of leads ? [more, a.give] : [a.give, more]) for (let g = 0; g < 5; g++) {
      const out = one(g, 1);
      if (inn[g] || !h[g] || (inn === a.give && g === a.get.findIndex((v) => v > 0) && total(a.get) === 1) || !wants(p, s, out, inn, a.from, cost)) continue;
      const step = stepTo(a.draft, out, inn) || { do: "counter" };
      if (all.some((m) => Object.keys(step).every((k) => m[k] === step[k]) && Object.keys(m).length === Object.keys(step).length)) return step;
    }
    return say(false);
  }
  yield;
  return plan(p, dice, tier);
}
