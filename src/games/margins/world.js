// SPDX-License-Identifier: AGPL-3.0-or-later
// Envoy Ensemble's seven-nation world, from rules 7 (ruling 198): the ring of seven of waters.js (its land, names and
// water as they are), with the counts of the classic seven-nation game laid on it in a geography of our own:
// 34 supply cities, 22 of them home cities (three for each nation, four for the last), 12 neutral, and a win at 18.
// - Every march keeps its four supply cities: its three ports and its home in the midlands. Its home, middle port and
//   headland are home cities, as on the smaller boards.
// - The last nation (seat 6) holds its far port as a fourth home city, and starts with a fleet there.
// - The upland between each pair of marches is a neutral supply city, except the one between the last nation's march
//   and the first's: six more.
// - The Deep Water laps the tip of every headland, so it reaches a headland on either of its two coasts. A fleet
//   sailing in from the Deep names the coast it lands on; from a headland, on either coast, a fleet may put out
//   into the Deep. A convoy may land from the Deep there too.
// watersOf(7) stays as it is: rules 6 on the shelf play seven seats on it.
import { watersOf } from "./waters.js";

export const WORLD = 7; // the seats this world is for
export const BIG = 6; // the nation with four home cities
let made = null;

/** The board: every field of watersOf(7), and centre[i], home[i] (a seat, or -1), fleetStart[i], out[i] (a headland the Deep laps), centres. */
export function worldOf() {
  if (made) return made;
  const w = watersOf(WORLD), n = w.n;
  const centre = Array(n).fill(false), home = Array(n).fill(-1), fleetStart = Array(n).fill(false), out = Array(n).fill(false);
  for (let s = 0; s < WORLD; s++) {
    const at = (k) => 8 * s + k;
    for (const k of [0, 1, 2, 4]) centre[at(k)] = true;
    for (const k of [0, 1, 4]) home[at(k)] = s;
    fleetStart[at(1)] = true;
    out[at(0)] = true;
    if (s === BIG) { home[at(2)] = s; fleetStart[at(2)] = true; } else centre[at(7)] = true;
  }
  const shores = out.flatMap((o, i) => (o ? [i] : []));
  const near = w.near.map((list, i) => (i === w.deep ? [...list, ...shores].sort((x, y) => x - y) : list));
  made = Object.freeze({ ...w, near, centre, home, fleetStart, out, centres: centre.filter(Boolean).length });
  return made;
}
