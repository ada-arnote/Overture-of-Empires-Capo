// SPDX-License-Identifier: AGPL-3.0-or-later
// The war's clock (story rules 4 on; split from war.js for story rules 13 so terms.js can read it with no loop of
// imports): weariness, 0 to 6, one point for every six months a war has run and one for every two provinces lost in it;
// and the end of a war, with its truce. war.js says the rest and re-exports these.
import { monthsApart } from "./relations.js";

export const WAR = { step: 6, lost: 2, slow: 3, lead: 3, need: 4, most: 6, truce: 24 };
const pair = (a, b) => [a, b].sort().join("|");
const warOf = (g, a, b) => g.wars.find((w) => w.pair === pair(a, b));
const took = (w, c) => w.took?.[c] || 0;

/** How weary `c` is of its war with `foe` on a date: 0 to 6. */
export function weariness(g, c, foe, date = g.date) {
  const w = warOf(g, c, foe);
  return w ? Math.min(WAR.most, Math.floor(monthsApart(w.since, date) / WAR.step) + Math.floor(took(w, foe) / WAR.lost)) : 0;
}
/** End a war on a date: held land between them goes home (terms.js makePeace moves what the terms name first), a truce begins, and a peace offer between them is spent. */
export function endWar(g, a, b, date = g.date) {
  for (const [id, h] of Object.entries(g.held || {})) if ([a, b].includes(h.by) && [a, b].includes(h.of)) delete g.held[id];
  g.wars = g.wars.filter((w) => w.pair !== pair(a, b));
  g.truce = { ...(g.truce || {}), [pair(a, b)]: date };
  g.offers = (g.offers || []).filter((o) => !(o.kind === "peace" && [a, b].includes(o.from) && [a, b].includes(g.player)));
}
