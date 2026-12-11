// SPDX-License-Identifier: AGPL-3.0-or-later
// The traders add-on's rivers scenario (ruling 200), on Traditional without the seafaring or cities add-ons: rivers run from
// a marsh across the island to the sea, building beside them earns coins, and coins buy goods and the richest player a point.
// traders.js calls in here; nothing here imports it back.
//   - Our own rivers: each starts inland, runs hex to hex without doubling back, and reaches the sea at its last hex; the
//     first hex of the first two is a marsh (a desert in the rules: no number, and the bandit's start). Two rivers of 4 and 3
//     hexes on the base board; a third of 3, with no marsh, on the 5-6 board.
//   - A crossing is an edge where a river passes from hex to hex or out to sea: no road may be built there, only a bridge
//     (2 Clay and 1 Timber, 3 a player, never from a Progress card), which counts as a road and earns 3 coins.
//   - A village on a corner touching a river hex earns 1 coin (a town upgrade earns none), a road on an edge touching one 1.
//   - Coins buy a good of your choice for 2, at most twice a turn, in the main part of your turn; 4 alike from the hand (3 at
//     a 3:1 harbour) buy 1 coin. The bandit and the Monopoly card never take coins, and a 7 does not count them.
//   - The player alone with the most coins scores 1 point (lost as soon as another has as many); every player with the
//     fewest (even all of them, even at 0) loses 2 points.
//   - The base board: the hex showing 12 also yields on 2, and no other hex shows 2.
import { ANY, DESERT, HOT, LAYOUTS, NONE, inner, shapeFor } from "./corner.js";
import { fishOn } from "./fish.js";

const { take, total, harvest, award } = inner;
export const BRIDGE = [0, 0, 2, 1, 0], BRIDGES = 3, BRIDGE_COINS = 3, BUY = 2, BUYS = 2, RICH = 1, POOR = 2;
/** Each river's length and whether it starts in a marsh: base board, then the 5-6 board. */
export const RIVERS = { base: [[4, 1], [3, 1]], big: [[4, 1], [3, 1], [3, 0]] };
/** The goods on the river hexes, and the hexes the river board leaves out of the usual pile (counted good by good: Grain, Stone,
 *  Clay, Timber, Wool). unsure rule: the base board's five river hexes are 2 Stone, 1 Clay and 2 Wool. */
export const RIVER_TILES = { base: [0, 2, 1, 0, 2], big: [0, 3, 2, 0, 3] }, LEFT_OUT = { base: [0, 2, 2, 0, 2], big: [0, 3, 2, 0, 3] };

export const riversOn = (o) => o.rivers === "on" && !fishOn(o) && (o.sea ?? "off") === "off" && o.cities !== "on";

/** Our rivers: random walks from an inland hex to the coast, no hex used twice, no three hexes of a river round one corner. */
export function riversOf(sh, land, lens, dice) {
  const inland = (i) => sh.near[i].length === 6 && sh.near[i].every((j) => land[j]);
  const shared = (a, b) => sh.hexEdges[a].find((e) => sh.hexEdges[b].includes(e));
  const mouthsOf = (path) => {
    const last = path[path.length - 1], inside = path.length > 1 ? sh.edges[shared(path[path.length - 2], last)].ends : [];
    const all = sh.coast.filter(({ edge }) => sh.edges[edge].hexes.includes(last)).map(({ edge }) => edge);
    const apart = all.filter((e) => !sh.edges[e].ends.some((c) => inside.includes(c))); // a crossing's corners keep a road free
    return apart.length ? apart : all;
  };
  for (let t = 0; t < 500; t++) {
    const used = new Set(), out = [];
    for (const [len] of lens) {
      const path = [dice.pick(land.flatMap((l, i) => (l && inland(i) && !used.has(i) ? [i] : [])))];
      while (path.length < len && path[0] !== undefined) {
        const last = path[path.length - 1], before = path[path.length - 2], end = path.length + 1 === len;
        const next = sh.near[last].filter((j) => land[j] && !used.has(j) && !path.includes(j) && (before === undefined || !sh.near[before].includes(j)) && (end ? !inland(j) : inland(j)));
        if (!next.length) break;
        path.push(dice.pick(next));
      }
      if (path.length < len || path[0] === undefined) break;
      for (const i of path) used.add(i);
      const sites = path.slice(1).map((i, k) => shared(path[k], i));
      out.push({ hexes: path, sites: [...sites, dice.pick(mouthsOf(path))] });
    }
    if (out.length === lens.length) return out;
  }
  throw new Error("no rivers fit this board");
}

/** The river board: the usual deal's harbours, with our rivers drawn and the hexes dealt again round them. */
/** Lays number tokens on the hexes in `work` as in the usual deal: the 6s and 8s first, never side by side, then the rest. */
export function numbersOn(sh, work, tokens, num, dice) {
  const hot = tokens.filter((t) => HOT.includes(t)), cool = dice.shuffle(tokens.filter((t) => !HOT.includes(t)));
  let apart = [];
  for (let t = 0; t < 200 && apart.length < hot.length; t++) {
    const got = [];
    for (const c of dice.shuffle(work)) if (got.length < hot.length && !sh.near[c].some((m) => got.includes(m))) got.push(c);
    if (got.length > apart.length) apart = got;
  }
  for (const c of work) if (apart.length < hot.length && !apart.includes(c)) apart.push(c);
  apart.forEach((c, k) => { num[c] = hot[k]; });
  work.filter((c) => !apart.includes(c)).forEach((c, k) => { num[c] = cool[k]; });
}
export function setupRivers(p, o, dice) {
  const sh = shapeFor(p), big = p.layout === "big", L = LAYOUTS[p.layout], lens = RIVERS[big ? "big" : "base"];
  const land = sh.cells.map((_, i) => Boolean(p.land[i])), rivers = riversOf(sh, land, lens, dice);
  const UNDEALT = 99, good = sh.cells.map(() => UNDEALT), num = sh.cells.map(() => 0), marsh = [];
  rivers.forEach((r, k) => { if (lens[k][1]) { good[r.hexes[0]] = DESERT; marsh.push(r.hexes[0]); } });
  const pile = (counts) => counts.flatMap((n, g) => Array(n).fill(g));
  const onRiver = dice.shuffle(pile(RIVER_TILES[big ? "big" : "base"])), rest = dice.shuffle(pile(L.tiles.map((n, g) => n - LEFT_OUT[big ? "big" : "base"][g])));
  for (const r of rivers) for (const i of r.hexes) if (good[i] === UNDEALT) good[i] = onRiver.pop();
  land.forEach((l, i) => { if (good[i] === UNDEALT) good[i] = l ? rest.pop() : NONE; });
  // the numbers as in the usual deal, 6 and 8 never side by side; the base board sets one 2 aside for the 12's hex
  const tokens = big ? [...L.tokens] : L.tokens.filter((t, k) => !(t === 2 && L.tokens.indexOf(2) === k));
  const work = land.flatMap((l, i) => (l && good[i] !== DESERT ? [i] : []));
  numbersOn(sh, work, tokens, num, dice);
  const both = big ? NONE : work.find((c) => num[c] === 12);
  const rv = { rivers, marsh, both, sites: rivers.flatMap((r) => r.sites), coins: Array(p.seats).fill(0), rich: NONE, poor: Array(p.seats).fill(1), spent: 0 };
  return { ...p, good, num, robber: dice.pick(marsh), rv };
}

const riverHexes = (p) => p.rv.rivers.flatMap((r) => r.hexes);
export const byRiverCorner = (p, c) => shapeFor(p).corners[c].hexes.some((i) => riverHexes(p).includes(i));
export const byRiverEdge = (p, e) => shapeFor(p).edges[e].hexes.some((i) => riverHexes(p).includes(i));
export const bridgesOf = (p, s) => p.rv.sites.filter((e) => p.road[e] === s).length;
/** The coin a seat pays 4 (or 3 at a 3:1 harbour) alike for; a 2:1 harbour does not help. */
export const coinRate = (p, s) => (p.built.some((o, c) => o === s && p.port[c] === ANY) ? 3 : 4);

/** The add-on's moves: no road on a crossing; bridges in the main part or the building turn; coins spent in the main part only
 *  (unsure rule: the twice-a-turn limit of the traders' coins holds here too). */
export function riversMoves(p, out) {
  const s = p.seat, sites = new Set(p.rv.sites);
  out = out.filter((m) => !((m.do === "road" || m.do === "nbuild") && sites.has(m.at) && m.what !== "settlement"));
  if ((p.phase === "main" || p.phase === "build") && s < p.seats && bridgesOf(p, s) < BRIDGES && inner.canPay(p.hands[s], BRIDGE)) {
    const sh = shapeFor(p);
    const mine = (c, e) => p.built[c] === s || ((p.built[c] === NONE) && sh.corners[c].edges.some((f) => f !== e && p.road[f] === s));
    for (const e of p.rv.sites) if (p.road[e] === NONE && sh.edges[e].ends.some((c) => mine(c, e))) out.push({ do: "bridge", at: e });
  }
  if (p.phase === "main") {
    if (p.rv.coins[s] >= BUY && p.rv.spent < BUYS) for (let g = 0; g < 5; g++) if (p.bank[g] > 0) out.push({ do: "buygood", good: g });
    const r = coinRate(p, s);
    for (let g = 0; g < 5; g++) if (p.hands[s][g] >= r) out.push({ do: "buycoin", give: g });
  }
  return out;
}
export function riversApply(p, m, events) {
  const s = p.seat, rv = p.rv;
  if (m.do === "bridge") {
    take(p, s, BRIDGE); p.road[m.at] = s; rv.coins[s] += BRIDGE_COINS;
    events.push({ kind: "bridge", seat: s, at: m.at, coins: BRIDGE_COINS });
    award(p, events);
  } else if (m.do === "buygood") {
    rv.coins[s] -= BUY; rv.spent++; p.hands[s][m.good]++; p.bank[m.good]--;
    events.push({ kind: "buygood", seat: s, good: m.good });
  } else {
    const r = coinRate(p, s);
    p.hands[s][m.give] -= r; p.bank[m.give] += r; rv.coins[s]++;
    events.push({ kind: "buycoin", seat: s, give: m.give, n: r });
  }
}
/** After each move: coins for building by a river, the 12's hex on a 2, and the richest and poorest players. */
export function riversAfter(p, events, from = 0) {
  const rv = p.rv;
  for (let k = from; k < events.length; k++) {
    const e = events[k];
    if (e.kind === "done") rv.spent = 0;
    if (e.seat === undefined || e.seat === NONE || e.seat >= p.seats) continue;
    if ((e.kind === "settlement" && byRiverCorner(p, e.at)) || (e.kind === "road" && byRiverEdge(p, e.at))) {
      rv.coins[e.seat]++;
      events.push({ kind: "coin", seat: e.seat, n: 1 });
    }
  }
  const two = events.findIndex((e, k) => k >= from && e.kind === "harvest" && e.n === 2);
  if (two >= 0 && rv.both !== NONE) { // nothing else shows 2: the harvest is made again with the 12's hex yielding
    p.num[rv.both] = 2;
    const again = [];
    harvest(p, 2, again);
    p.num[rv.both] = 12;
    events.splice(two, 1, ...again.map((e) => ({ ...e, both: rv.both })));
  }
  const c = rv.coins, top = Math.max(...c), low = Math.min(...c), tops = c.flatMap((v, s) => (v === top ? [s] : []));
  const rich = tops.length === 1 ? tops[0] : NONE, poor = c.map((v) => (v === low ? 1 : 0));
  if (rich !== rv.rich) { events.push({ kind: "rich", seat: rich, from: rv.rich }); rv.rich = rich; }
  if (poor.some((v, s) => v !== rv.poor[s])) { events.push({ kind: "poor", seats: poor.flatMap((v, s) => (v ? [s] : [])) }); rv.poor = poor; }
}
/** The points the rivers add to a seat. */
export const riverPoints = (p, s) => (p.rv.rich === s ? RICH : 0) - (p.rv.poor[s] ? POOR : 0);
export const coinTotal = (p) => total(p.rv.coins);
