// SPDX-License-Identifier: AGPL-3.0-or-later
// Bots for Traditional's board (grid.js). Each move is tried on a copy and the board is read in whole numbers; no clock, so a
// seed replays. Easy reads one move with a lot of noise. Normal reads one move and, among its best, takes the first that
// leaves the rival no ring to close at once. Hard reads its best few against every reply the rival has.
// The board read: harmonies and harmonies across the midlines, chains reaching round the centre (by the quarters they
// touch), blooms kept and blooms lost, and blooms a rival could capture next.
import { BLOOMS, MOON, quartersOf, NAMES, NONE, acrossOf, arrangesFrom, bloomsLeft, blooming, gridOf, harmoniesOf, movesOf, pointName, stepOf } from "./grid.js";

const WIN = 100000;
const wins = (q, s) => !!q.over && q.over.winners.length === 1 && q.over.winners[0] === s;
/** Blooms of `seat` that a rival piece could capture with its next arrangement. */
function exposed(p, seat) {
  const g = gridOf(), hit = new Set(), q = { ...p, seat: 1 - seat };
  for (let c = 0; c < g.size; c++) if (p.owner[c] === 1 - seat && p.kind[c] < 8) for (const to of arrangesFrom(q, c)) if (p.owner[to] === seat) hit.add(to);
  return hit.size;
}
const held = (p, s) => 0.6 * bloomsLeft(p, s) + p.owner.reduce((n, o, c) => n + (o === s && p.kind[c] < BLOOMS ? 1 : 0), 0);
const out = (p, s) => p.owner.reduce((n, o, c) => n + (o === s && blooming(p, c) ? 1 : 0), 0);
/** How good the board is for `me`, in whole numbers. */
export function value(p, me) {
  const them = 1 - me;
  if (p.over) return p.over.winners.length === 2 ? 0 : p.over.winners[0] === me ? WIN : -WIN;
  const h = [harmoniesOf(p, me), harmoniesOf(p, them)];
  const side = (s, l) => 18 * l.length + 30 * acrossOf(p, s, l) + [0, 0, 20, 70, 160][quartersOf(p, s, l)] + Math.round(45 * held(p, s)) + 4 * out(p, s);
  return side(me, h[0]) - side(them, h[1]) - 25 * exposed(p, me) + 12 * exposed(p, them);
}
/** Can the gardener to move close a ring now? */
const ringNext = (q) => !q.over && movesOf(q).some((m) => m.do !== "pass" && m.do !== "skip" && wins(stepOf(q, m).position, q.seat));
/** Play out a pending bonus the plain way (the best by the board read), so the rival's turn is what is read next. */
function settle(q, me) {
  while (!q.over && q.seat === me && q.bonus) {
    let best = null, v = -Infinity;
    for (const m of movesOf(q)) { const r = stepOf(q, m).position, w = value(r, me); if (w > v) { v = w; best = r; } }
    q = best;
  }
  return q;
}

export function* thinking(p, dice, tier = "normal") {
  const all = movesOf(p), me = p.seat;
  if (all.length === 1) return all[0];
  if (p.phase === "tools") return tier === "easy" || tier === "random" ? dice.pick(all) : all.find((m) => m.pick.join() === "1,1,1,1");
  if (p.phase === "opening") return dice.pick(all);
  if (tier === "random") return dice.pick(all.filter((m) => m.do !== "skip")) || all[0];
  const noise = tier === "easy" ? 120 : tier === "hard" ? 3 : 10, list = [];
  let n = 0;
  for (const m of all) {
    const q = stepOf(p, m).position;
    if (wins(q, me)) return m;
    list.push({ m, q, v: value(q, me) + dice.below(noise) });
    if (++n % 16 === 0) yield;
  }
  list.sort((x, y) => y.v - x.v);
  if (tier === "easy") return list[0].m;
  if (tier === "normal") {
    for (const c of list.slice(0, 5)) { if (!ringNext(settle(c.q, me))) return c.m; yield; }
    return list[0].m;
  }
  let best = list[0], score = -Infinity;
  for (const c of list.slice(0, 6)) {
    const q = settle(c.q, me);
    let v = value(q, me);
    if (!q.over) { v = Infinity; for (const r of movesOf(q)) { v = Math.min(v, value(settle(stepOf(q, r).position, q.seat), me)); } }
    v += dice.below(noise);
    if (v > score) { score = v; best = c; }
    yield;
  }
  return best.m;
}
export function choose(p, dice, tier) {
  const t = thinking(p, dice, tier);
  for (;;) { const s = t.next(); if (s.done) return s.value; }
}

/** One plain sentence on why a move is good. */
export function explain(p, m) {
  const me = p.seat, them = 1 - me;
  if (m.do === "tools") return `Take ${m.pick.map((k, i) => `${k} ${NAMES[8 + i]}${k === 1 ? "" : "s"}`).join(", ")}: one of each keeps every answer to hand.`;
  if (m.do === "open") return `Open with ${NAMES[m.kind]}: any bloom is a fair start.`;
  if (m.do === "skip") return "Let the bonus go: no bonus helps just now.";
  if (m.do === "pass") return "There is no move: pass.";
  const q = stepOf(p, m).position;
  if (wins(q, me)) return q.over.why.includes("ring") ? "This closes a ring of harmonies round the centre and wins." : "This plays your last bloom while you lead the count across the midlines, and wins.";
  const what = m.do === "plant" ? `Plant ${NAMES[m.kind]} at ${pointName(m.to)}` : m.do === "tool" ? `Set the ${NAMES[m.kind]} at ${pointName(m.to)}` : p.owner[m.to] !== NONE ? `${NAMES[p.kind[m.from]]} captures ${NAMES[p.kind[m.to]]}` : `Move ${NAMES[p.kind[m.from]]} to ${pointName(m.to)}`;
  if (ringNext(settle(p, me)) && !ringNext(settle(q, me))) return `${what}: it stops the ring your rival could close next.`;
  if (q.seat === me && q.bonus) return `${what}: it makes a new harmony and earns a bonus.`;
  if (p.owner[m.to] !== NONE && m.do === "arrange") return `${what}: the rival loses a bloom for good.`;
  const a = quartersOf(p, me), b = quartersOf(q, me);
  if (b > a) return `${what}: your harmonies then reach ${b} of the 4 quarters round the centre.`;
  if (harmoniesOf(q, them).length < harmoniesOf(p, them).length) return `${what}: it breaks a rival harmony.`;
  if (exposed(q, me) < exposed(p, me)) return `${what}: it takes a bloom out of reach of capture.`;
  if (m.do === "plant" && m.kind === MOON) return `${what}: the ${NAMES[MOON]} is in harmony with every bloom on its lines.`;
  return `${what}: it keeps your blooms safe and your options open.`;
}
