// SPDX-License-Identifier: AGPL-3.0-or-later
// Frozen copy of inch rules version 14 from 119380d (src/games/inch/bot.js), changed only in its import paths. Do not edit: npm run check stops when it differs.
// Bots for Rhapsody of Realms. They see only what a player sees and choose from the legal moves.
import { NONE, cellsOf, inch } from "./rules.js";

export const TIERS = ["random", "easy", "normal"];
const FUTURES = 24, DEPTH = 6; // how many possible futures normal looks at, and how many moves deep

/** How good a position is for one seat, in whole numbers. */
export function value(p, seat) {
  if (p.over) return p.over.winners.includes(seat) ? (p.over.winners.length === 1 ? 20000 : 8000) : -20000;
  if (p.home[seat] === NONE) return -18000;
  let rivals = 0;
  for (let s = 0; s < p.pool.length; s++) if (s !== seat && p.home[s] !== NONE) rivals += cellsOf(p, s);
  return 160 * cellsOf(p, seat) - 60 * rivals + 12 * p.pool[seat];
}

const after = (p, m, dice) => inch.apply(p, m, dice).position;

/** The position after the move that looks best straight away, for whoever is to move. */
function quick(p, dice) {
  let best = null, score = -Infinity;
  for (const m of inch.moves(p)) {
    const q = after(p, m, dice), v = value(q, p.seat);
    if (v > score || (v === score && dice.below(2))) { score = v; best = q; } // no seat is picked on for its number
  }
  return best;
}

/** Choose a move a little at a time, so a page can draw between steps. `dice` breaks ties, drives random and draws the futures. */
export function* thinking(p, dice, tier = "normal") {
  if (p.live) return p.phase === "spawn" ? dice.pick(inch.moves(p)) : { do: "tick", n: 2 }; // in real time the bots act inside the clock
  const moves = inch.moves(p), me = p.seat;
  if (tier === "random" || moves.length === 1) return dice.pick(moves);
  let best = moves[0], score = -Infinity;
  for (const m of moves) {
    const q = after(p, m, dice);
    let v = value(q, me);
    if (tier === "normal" && !q.over) {
      // People are neither perfect nor careless: half the moves in each future are sensible, half are any move.
      let sum = 0;
      for (let k = 0; k < FUTURES; k++) {
        let r = q;
        for (let d = 0; d < DEPTH && !r.over; d++) r = dice.below(2) ? quick(r, dice) : after(r, dice.pick(inch.moves(r)), dice);
        sum += value(r, me);
        yield;
      }
      v = Math.trunc(sum / FUTURES);
    }
    v = v * 100 + dice.below(60);
    if (v > score) { score = v; best = m; }
  }
  return best;
}

/** Choose a move all at once. */
export function choose(p, dice, tier) {
  const t = thinking(p, dice, tier);
  for (;;) { const s = t.next(); if (s.done) return s.value; }
}
