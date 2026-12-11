// SPDX-License-Identifier: AGPL-3.0-or-later
// Frozen copy of banners rules version 12 from ea56374 (src/games/banners/lead.js), changed only in its import paths. Do not edit: npm run check stops when it differs.
// The leader of Concerto of Conquest (ruling 169): the one definition, read by the page (the mark) and by the bots (who cool toward a
// clear leader). Not imported by rules.js: the mark and the bots are outside the rules hash, so no rules version.
import { NONE, cellsOf } from "./rules.js";

/** A leader holds at least this share of the land, in hundredths, or at least half again the next player's provinces. */
export const LEAD = { share: 40, over: 3, under: 2 };

/** The leader: the one seat with the most provinces, once that is at least 40% of the land or half again the next player's;
 *  else NONE. A tie at the top has no leader. */
export function leaderOf(p) {
  let top = NONE, most = 0, next = 0;
  for (let s = 0; s < p.seats; s++) {
    const n = cellsOf(p, s);
    if (n > most) { next = most; most = n; top = s; } else if (n > next) next = n;
  }
  if (top === NONE || most === next) return NONE;
  return 100 * most >= LEAD.share * p.owner.length || LEAD.under * most >= LEAD.over * next ? top : NONE;
}

/** Whether a seat holds a province beside one of the leader's. */
export function besideOf(p, seat, leader, near) {
  if (leader === NONE || leader === seat) return false;
  for (let i = 0; i < p.owner.length; i++) if (p.owner[i] === seat && near[i].some((j) => p.owner[j] === leader)) return true;
  return false;
}
