// SPDX-License-Identifier: AGPL-3.0-or-later
// The Rolls sheet of Pastorale of Plenty (ruling 168): every harvest roll of a game counted again from its seed and moves, from the
// roll events (who rolled, the two dice, the number, a raid), so a save, a replay and node tools/rolls.mjs give the same numbers.
// The counts come from the events, never from fields added to the position (that would change the rules hash). Display only:
// rules.js does not import this.
import { createMatch } from "../../core/index.js";
import { FACE, spread } from "../rolls.js";

/** How many ways in 36 each number comes up: two dice added (2 to 12), or the higher die (1 to 6). */
export const WAYS = { sum: [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1], high: [0, 1, 3, 5, 7, 9, 11] };
/** The numbers a roll can make, and their chances, for the spread. */
export const numbersOf = (mode) => { const ways = WAYS[mode], nums = ways.flatMap((w, n) => (w ? [n] : [])); return { nums, dice: { ways: nums.map((n) => ways[n]), den: 36 } }; };

/**
 * Every roll of a match in order ({ move, round, seat, dice, n, raid, got }: got is the goods each seat gathered from it), and
 * for each seat its numbers and its single dice. Returns { mode, list, rows: [{ rolls, numbers, faces }], numbers }.
 */
export function record(m) {
  const again = createMatch(m.game, { seed: m.seed, options: m.options, salts: m.salts }), seats = m.options.seats, mode = again.position.rule.roll;
  const rows = Array.from({ length: seats }, () => ({ rolls: 0, numbers: Array(13).fill(0), faces: [0, 0, 0, 0, 0, 0, 0] })), numbers = Array(13).fill(0), list = [];
  m.list.forEach((move, k) => {
    const round = again.position.round;
    let roll = null;
    for (const e of again.play(move)) {
      if (e.kind === "roll") {
        const r = rows[e.seat];
        r.rolls++; r.numbers[e.n]++; numbers[e.n]++;
        for (const v of e.dice) r.faces[v]++;
        roll = { move: k + 1, round, seat: e.seat, dice: e.dice, n: e.n, raid: e.raid, got: null };
        list.push(roll);
      } else if (e.kind === "harvest" && roll && !roll.got) roll.got = e.got.map((g) => g.reduce((a, v) => a + v, 0));
    }
  });
  return { mode, list, rows, numbers };
}

/** Counts against fair dice: for the table and each seat, the numbers rolled (and what fair dice give, in thousandths) with the
 *  word on their spread, and each seat's single dice, face by face, with theirs. */
export function countsOf(r) {
  const { nums, dice } = numbersOf(r.mode);
  const of = (all) => { const counts = nums.map((n) => all[n]), n = counts.reduce((a, c) => a + c, 0); return { nums, counts, n, fair: dice.ways.map((w) => Math.round((1000 * n * w) / 36)), spread: spread(counts, dice) }; };
  const faces = (f) => { const counts = f.slice(1), n = counts.reduce((a, c) => a + c, 0); return { counts, n, fair: Math.round((1000 * n) / 6), spread: spread(counts, FACE) }; };
  return { table: of(r.numbers), seats: r.rows.map((row) => ({ numbers: of(row.numbers), faces: faces(row.faces) })) };
}

const cache = new WeakMap();
/** The record, counted once for each position a match reaches, not on every open. */
export function recordOf(m) {
  const key = `${m.list.length}/${m.fingerprint()}`, had = cache.get(m);
  if (had?.key === key) return had.value;
  const value = record(m);
  cache.set(m, { key, value });
  return value;
}
