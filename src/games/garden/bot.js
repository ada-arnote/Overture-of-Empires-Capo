// SPDX-License-Identifier: AGPL-3.0-or-later
// Bots for the garden game. Each move is tried on a copy and the bed is read in whole numbers; no clock, so a seed replays.
// Easy reads one move with a lot of noise and never looks at the rival's reply. Normal reads one move, stops a ring the
// rival could close straight after, and blocks one already called. Hard reads its best moves against the rival's best replies,
// with the free sow in between, and counts a ring it could close next turn as nearly won.
// The gentle bot is the lesson's: it plays as easy, but overgrows nothing and lets rings be.
// The swap: the first gardener opens where its book says the game is nearest even, and the second swaps only when the
// opening it was given wins more often than not for the one who made it (the book is from bot games with the swap off).
import { NONE, PLANTS, STONE, WIN, boardOf, closers, crosses, entryOf, garden, hedgesOf, linksOf, meterOf, nameOf, plantsOf, scoreOf, shiftsFrom, step } from "./rules.js";

import { explain as gridExplain, thinking as gridThinking } from "./gridbot.js";

export const TIERS = ["easy", "normal", "hard"];

/** Plants of a gardener that a rival plant could overgrow with its next shift. */
function exposed(p, seat) {
  if (p.rule.overgrow === "off") return 0;
  const hit = new Set();
  for (let c = 0; c < p.owner.length; c++) if (p.owner[c] === 1 - seat) for (const x of shiftsFrom(p, c)) if (p.owner[x] === seat) hit.add(x);
  return hit.size;
}
/**
 * How many more plants a gardener needs for a ring, at the fewest (6 or more is given as 6). A ring runs along straight
 * lines and needs a plant only where it turns: one of theirs costs nothing, an empty cell they may sow on costs 1, one they
 * can reach only by a shift costs 2, a rival plant stops the line. Kinds are not read. Found from each of their plants by
 * a shortest way back to it that winds round the pond, as the ring test counts winding.
 */
export function gapOf(p, seat) {
  const g = boardOf(p), n = g.size, hedged = hedgesOf(p, 1 - seat), span = p.rule.span, rival = 1 - seat;
  const cost = new Int8Array(n);
  const entry = entryOf(p, seat);
  for (let c = 0; c < n; c++) cost[c] = g.pond[c] || p.owner[c] === rival || p.owner[c] === STONE || hedged[c] ? -1 : p.owner[c] === seat ? 0 : entry[c] ? 1 : 2; // a Stone is no cell to turn at or cross
  // the straight lines out of each cell a ring could turn at, to the cells it could turn at next, each with whether it winds
  const ways = [];
  for (let c = 0; c < n; c++) {
    const out = [];
    if (cost[c] >= 0) for (let d = 0; d < 6; d++) {
      let x = g.step[c][d];
      for (let len = 1; x !== NONE && !g.pond[x] && len <= span; len++, x = g.step[x][d]) {
        if (p.owner[x] === rival || p.owner[x] === STONE) break;
        if (cost[x] >= 0) out.push(2 * x + crosses(g, c, x));
        if (p.owner[x] === seat) break;
      }
    }
    ways.push(out);
  }
  const dist = new Int8Array(2 * n), buckets = [[], [], [], [], [], [], []];
  let best = 6;
  for (let s = 0; s < n && best > 0; s++) {
    if (p.owner[s] !== seat) continue;
    dist.fill(7);
    for (const b of buckets) b.length = 0;
    dist[2 * s] = 0; buckets[0].push(2 * s);
    for (let k = 0; k < best; k++) {
      const list = buckets[k];
      for (let i = 0; i < list.length; i++) {
        const node = list[i], c = node >> 1, w = node & 1;
        if (dist[node] !== k) continue;
        if (c === s && w === 1) { best = k; break; }
        for (const e of ways[c]) {
          const x = e >> 1, to = (e & ~1) + (w ^ (e & 1)), nd = k + (x === s ? 0 : cost[x]);
          if (nd < dist[to] && nd < best) { dist[to] = nd; buckets[nd].push(to); }
        }
      }
    }
  }
  return best;
}
/** What it is worth to need that many more plants for a ring. */
const NEAR = [WIN, 520, 230, 95, 35, 10, 0];
const wins = (q, seat) => !!q.over && q.over.winners.length === 1 && q.over.winners[0] === seat;

/**
 * How good a position is for one gardener, in whole numbers. With `deep`, a ring the gardener to move could close at once
 * counts as nearly won (it is read only when their best chain already reaches four parts of the six, as it costs more).
 */
export function value(p, seat, deep = false) {
  if (p.over) return p.over.winners.length > 1 ? 0 : p.over.winners[0] === seat ? WIN : -WIN;
  const them = 1 - seat, a = meterOf(p, seat), b = meterOf(p, them), ring = p.rule.ring; // with the ring off, the pond and the ring's gap are worth nothing
  if (deep && ring) {
    const mover = p.seat, m = mover === seat ? a : b;
    if (m.parts >= 4 && closers(p, mover, true).length) return mover === seat ? WIN / 2 : -WIN / 2;
  }
  let v = 0;
  if (ring) {
    v += 12 * a.parts * a.parts - 14 * b.parts * b.parts; // how far round the pond each best chain reaches
    v += NEAR[gapOf(p, seat)] - Math.floor((NEAR[gapOf(p, them)] * 23) / 20); // the ring is the goal: fewer plants still wanted is worth more and more
  }
  v += 30 * a.links - 30 * b.links;
  v += 6 * plantsOf(p, seat) - 6 * plantsOf(p, them);
  v -= 14 * exposed(p, seat) - 10 * exposed(p, them);
  if (p.rule.score === "points") v += 40 * (p.took[seat] - p.took[them]);
  // the count at the limit weighs more as the limit nears
  v += Math.floor((60 * p.done * (scoreOf(p, seat) - scoreOf(p, them))) / (2 * p.rounds));
  if (p.free && p.seat === seat) v += 20; // a free sow still to come
  v += 5 * (p.held[seat][0] + p.held[seat][1] - p.held[them][0] - p.held[them][1]); // a Stone or a Stake in hand is worth keeping for when it pays
  return v;
}

// ---- the opening and the swap ----
/** Where an opening sow stands, as the book counts it: ten for each ring in from the rim, and one for each cell along its ring from the nearest corner. */
export function openingOf(p, c) {
  const g = boardOf(p), [q, r] = g.cells[c];
  return 10 * (g.radius - g.ring[c]) + Math.min(Math.abs(q), Math.abs(r), Math.abs(q + r)); // on Capo's rim: 0 a corner, then 1, 2 along the edge; 10 a corner one ring in
}
/** The book: for each rule set and each opening, the first gardener's share of wins in hundredths, from bot games with the swap off. */
export const BOOK = { ours: { 0: 42, 1: 31, 2: 57, 10: 33, 11: 75, 20: 57, 21: 54 } }; // Traditional has none: its home beds make openings of one kind unlike, so its swap is a toss-up // node tools/garden.mjs --style custom --set <Capo's switches>,swap=false --open <k>
const bookOf = (p) => (p.style === "custom" ? null : BOOK[p.style]);

/** The first sow: on the opening the book finds nearest even, any kind (they are alike on the wheel at the start). */
function opening(p, dice, tier) {
  const all = garden.moves(p), book = bookOf(p);
  if (!book || tier === "easy" || tier === "gentle") return null;
  let near = Infinity;
  for (const m of all) near = Math.min(near, Math.abs((book[openingOf(p, m.to)] ?? 50) - 50));
  return dice.pick(all.filter((m) => Math.abs((book[openingOf(p, m.to)] ?? 50) - 50) <= near + 1));
}
/** Swap when the first gardener's opening wins more often than not for them; near even, either. */
function swaps(p, dice, tier) {
  const book = bookOf(p), c = p.owner.findIndex((o) => o !== NONE), share = book?.[openingOf(p, c)];
  if (tier === "gentle") return false;
  if (share === undefined) return dice.below(2) === 1; // no book for these rules: either is as likely
  const v = share + (tier === "easy" ? dice.below(21) - 10 : 0);
  return Math.abs(v - 50) <= 4 ? dice.below(2) === 1 : v > 50; // near even by the book (within what a few hundred games can tell): a toss-up
}

// ---- the search ----
/** The free sow, when a move earned one: the best by a one-move reading (or none). */
function settle(q, me) {
  if (q.over || q.seat !== me || !q.free) return q;
  let best = null, score = -Infinity;
  for (const m of garden.moves(q)) {
    const z = step(q, m).position;
    if (wins(z, me)) return z;
    const v = value(z, me);
    if (v > score) { score = v; best = z; }
  }
  return best;
}
/** The rival's best replies to a position, read from my side: their few best by a quick reading, then each read again more deeply. */
function worst(q, me, few = 3) {
  const them = 1 - me, list = [];
  for (const r of garden.moves(q)) {
    const z = step(q, r).position;
    if (wins(z, them)) return -WIN;
    list.push({ z, v: value(z, me) });
  }
  list.sort((a, b) => a.v - b.v);
  let low = Infinity;
  for (const { z } of list.slice(0, few)) low = Math.min(low, value(settle(z, them), me, true));
  return low;
}

/** Choose a move a little at a time. `dice` breaks ties and adds the easy bot's noise. */
export function* thinking(p, dice, tier = "normal") {
  if (p.grid) return yield* gridThinking(p, dice, tier === "gentle" ? "easy" : tier); // Traditional's own board
  const all = garden.moves(p), me = p.seat, them = 1 - me;
  if (all.length === 1) return all[0];
  if (tier === "random") return dice.pick(all.filter((m) => m.do !== "skip" && m.do !== "pass")) || all[0];
  if (p.offer) { if (swaps(p, dice, tier)) return { do: "swap" }; }
  else if (p.done === 0) { const o = opening(p, dice, tier); if (o) return o; }
  const gentle = tier === "gentle", noise = tier === "easy" || gentle ? 90 : tier === "hard" ? 3 : 12, list = [];
  let n = 0;
  for (const m of all) {
    if (m.do === "swap") continue;
    const q = step(p, m).position;
    if (gentle && q.took[me] > p.took[me]) continue; // the lesson's bot takes nothing
    if (wins(q, me) && !(gentle && p.round < 12)) return m; // a ring now
    list.push({ m, q, v: value(q, me) + dice.below(noise) });
    if (++n % 12 === 0) yield;
  }
  if (!list.length) return all.find((m) => m.do !== "swap") || all[0];
  list.sort((x, y) => y.v - x.v);
  if (tier === "easy" || gentle) return list[0].m;
  const threat = (q) => !q.over && closers(q, them, true).length > 0;
  // a ring the rival could close at once, if it were their turn now: only moves that stop it are worth reading
  let pool = list;
  if (closers(p, them, true).length) {
    const safe = [];
    for (const c of list) { if (!threat(settle(c.q, me))) safe.push(c); if (++n % 6 === 0) yield; }
    if (safe.length) pool = safe;
  }
  if (tier === "normal") {
    for (const c of pool.slice(0, 6)) { if (!threat(settle(c.q, me))) return c.m; yield; }
    for (const c of pool.slice(6)) { if (!threat(settle(c.q, me))) return c.m; if (++n % 6 === 0) yield; }
    return pool[0].m;
  }
  // hard: its best ten against the rival's best replies
  let best = pool[0], score = -Infinity;
  for (const c of pool.slice(0, 10)) {
    const q = settle(c.q, me), v = q.over ? value(q, me) : worst(q, me) + dice.below(noise);
    if (v > score) { score = v; best = c; }
    yield;
  }
  return best.m;
}

export function choose(p, dice, tier) {
  const t = thinking(p, dice, tier);
  for (;;) { const s = t.next(); if (s.done) return s.value; }
}

// ---- the hint ----
/** One plain sentence on why a move is good, from what it does to the bed. */
export function explain(p, m) {
  if (p.grid) return gridExplain(p, m);
  const me = p.seat, them = 1 - me, q = step(p, m).position, name = (c) => PLANTS[p.kind[c]];
  if (m.do === "swap") return "Swap: by the bots' book this opening favours whoever made it, so take it as your own.";
  if (m.do === "skip") return "Let the free sow go: no sow helps just now.";
  if (m.do === "pass") return "There is no move: pass.";
  if (wins(q, me)) return "This closes the ring round the pond and wins.";
  if (p.done === 0 && p.rule.swap && m.do === "sow") return `Sow ${PLANTS[m.kind]}: by the bots' book an opening here is near even, so your rival gains little by swapping.`;
  const before = closers(p, them, true).length > 0, after = !q.over && closers(settle(q, me), them, true).length > 0;
  if (before && !after) return "This stops the ring your rival could close next.";
  if (m.do === "stake") return `Stake your ${name(m.to)} at ${nameOf(p, m.to)}: ${exposed(p, me) > exposed(q, me) ? "a rival bloom could capture it, and now it never can be" : "it can never be captured now"}.`;
  if (m.do === "stone") {
    const cut = linksOf(p, them).length - linksOf(q, them).length, gap = gapOf(q, them) - gapOf(p, them);
    return `Set the Stone at ${nameOf(p, m.to)}: ${cut > 0 ? "it cuts your rival's harmony" : gap > 0 && p.rule.ring ? "it blocks your rival's way round the pond" : "no bloom may be sown there or cross it now"}.`;
  }
  const what = m.do === "sow" ? `Sow ${PLANTS[m.kind]}` : p.owner[m.to] !== NONE ? `${name(m.from)} captures ${PLANTS[p.kind[m.to]]}` : `Shift ${name(m.from)}`;
  const a = meterOf(p, me).parts, b = meterOf(q, me).parts, links = linksOf(q, me).length - linksOf(p, me).length;
  if (!q.over && q.seat === me && q.free) return `${what}: it makes a new harmony and earns a free sow.`;
  if (!q.over && closers(q, me, true).length) return `${what}: it leaves you one move from closing the ring.`;
  if (p.owner[m.to] !== NONE && m.do === "shift") return `${what}: the rival loses a bloom${p.rule.score === "points" ? " and you score 2" : ""}.`;
  if (b > a) return `${what}: your best chain then reaches ${b} of the 6 parts round the pond.`;
  if (links > 0) return `${what}: it makes ${links === 1 ? "a new harmony" : `${links} new harmonies`}.`;
  if (meterOf(q, them).parts < meterOf(p, them).parts || linksOf(q, them).length < linksOf(p, them).length) return `${what}: it cuts into your rival's chain.`;
  return `${what}: it keeps your blooms safe and your options open.`;
}
/** The hard bot's move for the gardener to move, and why. */
export function hint(p, dice) {
  const m = choose(p, dice, "hard");
  return { move: m, why: explain(p, m) };
}
