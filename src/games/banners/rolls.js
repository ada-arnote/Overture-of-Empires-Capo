// SPDX-License-Identifier: AGPL-3.0-or-later
// The Rolls sheet of Concerto of Conquest (ruling 168): every fight of a game counted again from its seed and moves, so a game opened
// from a save, a replay and node tools/rolls.mjs give the same numbers. The battle record (moved here from site/banners.js),
// every throw in the order thrown, and each player's faces against fair dice. Display only: rules.js does not import this.
import { createMatch } from "../../core/index.js";
import { NONE, odds, terms } from "./rules.js";
import { fair, meet } from "./dice.js";
import { FACE, spread } from "../rolls.js";

const blank = () => [0, 0, 0, 0, 0, 0, 0]; // by face, 1 to 6 (0 unused)
/**
 * The battle record of a match: for each seat its faces, dice, throws, fights won, provinces taken and lost, strength struck down
 * and fallen, and luck (the strength its dice won or saved beyond the odds, in thousandths); the boldest win; and every throw in
 * order. Each seat's faces are also split: thrown attacking, thrown defending, and thrown against it by the other side.
 */
export function record(m) {
  const again = createMatch(m.game, { seed: m.seed, options: m.options, salts: m.salts }), seats = m.options.seats;
  const rows = Array.from({ length: seats }, () => ({ faces: blank(), attack: blank(), defend: blank(), against: blank(), dice: 0, throws: 0, fights: 0, won: 0, taken: 0, gone: 0, struck: 0, fallen: 0, luck: 0 }));
  const list = [];
  let bold = null;
  m.list.forEach((move, k) => {
    const p = again.position;
    for (const e of again.play(move)) {
      if (e.kind === "take") { rows[e.seat].taken++; if (e.was !== NONE) rows[e.was].gone++; }
      if (e.kind !== "fight") continue;
      const how = terms(p, e.from, e.to), me = rows[e.seat], you = e.was === NONE ? null : rows[e.was], chance = odds(p, e.from, e.to);
      me.fights++; if (e.won) me.won++;
      me.struck += e.lost.defender; me.fallen += e.lost.attacker;
      if (you) { you.struck += e.lost.attacker; you.fallen += e.lost.defender; }
      if (e.won && move.roll === "all" && (!bold || chance < bold.chance)) bold = { chance, seat: e.seat, at: e.to };
      e.rolls.forEach(([A, D], i) => {
        const [a, d] = meet(A, D, how), [ea, ed] = fair(A.length, D.length, how), swing = 1000 * (d - a) - (ed - ea); // how far the throw went the attacker's way, past what the odds give
        for (const v of A) { me.faces[v]++; me.attack[v]++; me.dice++; if (you) you.against[v]++; }
        me.luck += swing; me.throws++;
        for (const v of D) { me.against[v]++; if (you) { you.faces[v]++; you.defend[v]++; you.dice++; } }
        if (you) { you.luck -= swing; you.throws++; }
        list.push({ move: k + 1, round: p.round, seat: e.seat, was: e.was, from: e.from, to: e.to, attack: A, defend: D, lost: [a, d], won: e.won && i === e.rolls.length - 1 });
      });
    }
  });
  return { rows, bold, list };
}

/** A seat's counts against fair dice: for each of attacking, defending, against it, and all its own dice, the count of each face
 *  (1 to 6), how many, what fair dice give in thousandths, and the word on the spread. */
export function countsOf(row) {
  const one = (faces) => { const counts = faces.slice(1), n = counts.reduce((a, c) => a + c, 0); return { counts, n, fair: Math.round((1000 * n) / 6), spread: spread(counts, FACE) }; };
  return { own: one(row.faces), attack: one(row.attack), defend: one(row.defend), against: one(row.against) };
}

const cache = new WeakMap();
/** The record, counted once for each position a match reaches (a long game replays thousands of moves), not on every open. */
export function recordOf(m) {
  const key = `${m.list.length}/${m.fingerprint()}`, had = cache.get(m);
  if (had?.key === key) return had.value;
  const value = record(m);
  cache.set(m, { key, value });
  return value;
}
