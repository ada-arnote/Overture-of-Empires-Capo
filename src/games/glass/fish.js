// SPDX-License-Identifier: AGPL-3.0-or-later
// The traders add-on's fishermen scenario (ruling 200), on Traditional without the seafaring or cities add-ons: the desert is
// a lake, fishing grounds lie off the coast, and villages and towns beside them draw fish tokens, which buy small actions.
// traders.js calls in here; nothing here imports it back.
//   - The lake stands where the desert was (moved inland when the deal leaves it on the coast) and yields on 2, 3, 11 and 12.
//   - Fishing grounds, each with a number, lie on sea hexes that touch three coastal corners; ours are every other such hex
//     round the coast (our own placement, not the original's frame).
//   - A village beside a ground or the lake draws 1 token when its number comes up, a town 2. Tokens show 1, 2 or 3 fish;
//     one is an old boot, shown at once: its holder needs one point more to win, and may pass it on after rolling to a player
//     with as many points or more.
//   - Fish are spent (no change given) on: 2 the bandit off the island, 3 a good drawn blind from a rival, 4 a good from the
//     bank, 5 a free road, 7 a free Progress card. Fish are no goods: never taken, lost on a 7 or traded.
import { DESERT, NONE, inner, piecesLeft, roadSpots, shapeFor, shownPoints } from "./corner.js";

const { give, total } = inner;
/** The fish on each kind of token (the old boot is 0), and how many of each the supply holds; 5-6 players add more. */
export const FISH_TOKENS = { 1: 11, 2: 10, 3: 8 }, MORE_TOKENS = { 1: 4, 2: 5, 3: 5 };
export const BOOT = 0, HOLD = 7;
export const GROUND_NUMS = [4, 5, 6, 8, 9, 10], MORE_GROUNDS = [5, 9];
/** The lake's numbers; the second lake of the 5-6 board. unsure rule: the second lake yields on 4 and 10 */
export const LAKE_NUMS = [[2, 3, 11, 12], [4, 10]];
/** What each action costs in fish. */
export const ACTS = { off: 2, rob: 3, pick: 4, road: 5, card: 7 };
/** The game for two: each player starts with two 1s, two 2s and a 3. */
export const DUO_START = [1, 1, 2, 2, 3];
const RES = [0, 1, 2, 3, 4];

export const fishOn = (o) => o.fish === "on" && (o.sea ?? "off") === "off" && o.cities !== "on";
const sum = (h) => h[0] + 2 * h[1] + 3 * h[2];
export const fishTotal = (p, s) => sum(p.fh[s]);
export const tokenCount = (p, s) => p.fh[s][0] + p.fh[s][1] + p.fh[s][2];

/** Our fishing grounds: the sea hexes along three coastal corners, spread evenly round the coast. */
export function groundsOf(sh, n) {
  const bySea = new Map();
  for (const { edge, sea } of sh.coast) if (sea !== NONE) { if (!bySea.has(sea)) bySea.set(sea, new Set()); for (const c of sh.edges[edge].ends) bySea.get(sea).add(c); }
  const sides = [...bySea].filter(([, cs]) => cs.size === 3);
  return Array.from({ length: n }, (_, j) => { const [sea, cs] = sides[Math.floor((j * sides.length) / n)]; return { sea, corners: [...cs].sort((a, b) => a - b) }; });
}

export function setupFish(p, o, dice) {
  const sh = shapeFor(p), good = [...p.good], num = [...p.num];
  const inland = (i) => sh.near[i].length === 6 && sh.near[i].every((j) => p.land[j]);
  const lakes = [];
  for (const d of p.land.flatMap((l, i) => (l && good[i] === DESERT ? [i] : []))) {
    let at = d;
    if (!inland(d)) { // the lake must not touch the sea: it changes places with an inland hex not showing 6 or 8
      const to = dice.pick(p.land.flatMap((l, i) => (l && inland(i) && good[i] !== DESERT && num[i] !== 6 && num[i] !== 8 ? [i] : [])));
      [good[d], good[to], num[d], num[to]] = [good[to], good[d], num[to], num[d]];
      at = to;
    }
    lakes.push({ at, nums: LAKE_NUMS[lakes.length] });
  }
  const big = p.seats > 4, nums = dice.shuffle(big ? [...GROUND_NUMS, ...MORE_GROUNDS] : GROUND_NUMS);
  const grounds = groundsOf(sh, nums.length).map((g, k) => ({ ...g, n: nums[k] }));
  const bag = [BOOT];
  for (const [v, k] of Object.entries(FISH_TOKENS)) for (let j = 0; j < k + (big ? MORE_TOKENS[v] : 0); j++) bag.push(Number(v));
  const fh = Array.from({ length: p.seats }, () => [0, 0, 0]);
  if (p.duo) for (const s of [0, 1]) for (const v of DUO_START) { bag.splice(bag.indexOf(v), 1); fh[s][v - 1]++; }
  return { ...p, good, num, robber: NONE, fish: { lakes, grounds, bag: dice.shuffle(bag), used: [], boot: NONE, goal: p.rule.goal }, fh };
}

/** One token from the supply to a seat (the used tokens shuffled back when it runs out). */
function drawFor(p, s, dice, got, events) {
  const f = p.fish;
  if (!f.bag.length) { f.bag = dice.shuffle(f.used); f.used = []; events.push({ kind: "fishback" }); }
  const v = f.bag.pop();
  if (v === undefined) return;
  if (v === BOOT) { f.boot = s; events.push({ kind: "boot", seat: s }); return; }
  const h = p.fh[s];
  if (tokenCount(p, s) < HOLD) { h[v - 1]++; got.push(v); return; }
  // unsure rule: a player at seven tokens keeps the better of the new one and their smallest, and the other goes back
  const low = h.findIndex((k) => k > 0) + 1;
  if (low < v) { h[low - 1]--; f.used.push(low); h[v - 1]++; got.push(v); } else f.used.push(v);
}
/** Buildings beside a ground or the lake draw tokens when its number comes up. */
export function fishHarvest(p, n, dice, events) {
  const sh = shapeFor(p), need = Array(p.seats).fill(0);
  const by = (corners) => { for (const c of corners) { const o = p.built[c]; if (o !== NONE && o < p.seats) need[o] += p.city[c] ? 2 : 1; } };
  for (const g of p.fish.grounds) if (g.n === n) by(g.corners);
  for (const l of p.fish.lakes) if (l.nums.includes(n) && p.robber !== l.at) by(sh.hexCorners[l.at]); // unsure rule: the bandit on the lake stops its fish
  const want = need.reduce((a, b) => a + b, 0);
  if (!want) return;
  // unsure rule: "not enough tokens" counts the supply and the used tokens together
  if (want > p.fish.bag.length + p.fish.used.length) { events.push({ kind: "nofish", n }); return; }
  for (let k = 0; k < p.seats; k++) {
    const s = (p.active + k) % p.seats, got = [];
    for (let j = 0; j < need[s]; j++) drawFor(p, s, dice, got, events);
    if (need[s]) events.push({ kind: "fish", seat: s, got });
  }
}
/** The second opening village beside a fishing ground draws one token. */
export function fishStart(p, s, at, dice, events) {
  if (!p.fish.grounds.some((g) => g.corners.includes(at))) return;
  const got = [];
  drawFor(p, s, dice, got, events);
  events.push({ kind: "fish", seat: s, got, start: true });
}

/** The cheapest ways to pay: no token can be left out and still cover the cost. */
export function payments(h, cost) {
  const out = [];
  for (let a = 0; a <= h[0]; a++) for (let b = 0; b <= h[1]; b++) for (let c = 0; c <= h[2]; c++) {
    const v = a + 2 * b + 3 * c;
    if (v >= cost && !(a && v - 1 >= cost) && !(b && v - 2 >= cost) && !(c && v - 3 >= cost)) out.push([a, b, c]);
  }
  return out;
}
/** The game for two: the player with fewer points pays one fish less. */
export const actCost = (p, s, act) => ACTS[act] - (p.duo && shownPoints(p, s) < shownPoints(p, 1 - s) ? 1 : 0);
export function fishMoves(p, s) {
  const out = [], h = p.fh[s], pay = (act, extra) => payments(h, actCost(p, s, act)).forEach(([p1, p2, p3]) => out.push({ do: "fish", act, ...extra, p1, p2, p3 }));
  // unsure rule: fish are spent in the main part of a turn only, as often as they last
  if (p.robber !== NONE) pay("off", {});
  for (let o = 0; o < p.seats; o++) if (o !== s && total(p.hands[o]) > 0) pay("rob", { from: o });
  for (const good of RES) if (p.bank[good] > 0) pay("pick", { good });
  if (piecesLeft(p, s).road > 0 && roadSpots(p, s).length) pay("road", {});
  if (p.deck.length) pay("card", {});
  if (p.fish.boot === s) for (let o = 0; o < p.seats; o++) if (o !== s && shownPoints(p, o) >= shownPoints(p, s)) out.push({ do: "boot", to: o });
  return out;
}
export function fishApply(p, m, dice, events) {
  const s = p.seat;
  if (m.do === "boot") { p.fish.boot = m.to; events.push({ kind: "boot", seat: m.to, from: s }); return; }
  const paid = [m.p1, m.p2, m.p3];
  paid.forEach((k, j) => { p.fh[s][j] -= k; for (let x = 0; x < k; x++) p.fish.used.push(j + 1); });
  const fish = sum(paid), e = { kind: "fishact", seat: s, act: m.act, fish };
  if (m.act === "off") p.robber = NONE;
  else if (m.act === "rob") {
    let r = dice.below(total(p.hands[m.from]));
    const good = RES.find((g) => (r -= p.hands[m.from][g]) < 0);
    give(p, m.from, s, good, 1); Object.assign(e, { from: m.from, good });
  } else if (m.act === "pick") { p.hands[s][m.good]++; p.bank[m.good]--; e.good = m.good; }
  else if (m.act === "road") { p.free = 1; p.then = "main"; p.phase = "roads"; }
  else { const k = p.deck.pop(); if (k === "point") p.vp[s]++; else p.fresh[s].push(k); e.what = k; }
  events.push(e);
}
/** After each move: fish for each roll, the opening token, and the boot's higher goal for the player whose turn it is. */
export function fishAfter(p, before, events, from, dice) {
  for (const e of events.slice(from)) {
    if (e.kind === "roll" && e.n !== 7) fishHarvest(p, e.n, dice, events);
    if (e.kind === "start" && before.phase === "open") { const at = events.find((x) => x.kind === "settlement" && x.seat === e.seat)?.at; if (at !== undefined) fishStart(p, e.seat, at, dice, events); }
  }
  p.rule = { ...p.rule, goal: p.fish.goal + (p.fish.boot === p.active ? 1 : 0) };
}
