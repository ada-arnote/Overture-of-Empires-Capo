// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Destiny's pure parts: its acts, counters and battle hooks (ruling 189.6) and what the deck asks of it, in a module
 * that imports only genres.js, so worldrules.js and events.js can use them without the cycles through destiny.js and
 * destinycast.js (which use events.js) that the bundler cannot resolve. destiny.js and destinycast.js re-export them.
 */
import { genreOf } from "./genres.js";

export const COUNTERS = ["bond", "feud", "shame", "resolve"];
export const DESTINY = { armour: 2, least: 6, most: 9, step: 2 };
export const ACTS = [
  ["call", "The call"], ["rise", "The rise"], ["rival", "The rival"], ["ordeal", "The ordeal"], ["low", "The low point"], ["comeback", "The comeback"], ["legacy", "The legacy"],
];
export const ACT_IDS = ACTS.map(([k]) => k);
export const actName = (k) => ACTS.find(([id]) => id === k)?.[1] || k;

// ---- table reach (ruling 189.6): how far Destiny goes into a battle, chosen at setup ----
const ACT_PRESS = { rival: -5, ordeal: -5, comeback: 5 };
/**
 * "Full" reach: the act sets a condition on the player's attack (worldrules.js attackPlan), a part of the sum:
 * the rival's act and the ordeal are harder (-5), the comeback is easier (+5). Shown in the attack's parts on the
 * receipt, never hidden. Returns [label, n] or null.
 */
export function battlePart(g, c) {
  const d = g.destiny;
  if (!d?.on || d.reach !== "full" || c !== g.player || g.mode === "citizen" || d.ended) return null;
  const n = ACT_PRESS[d.act];
  return n ? [`Destiny: ${actName(d.act).toLowerCase()}`, n] : null;
}
/**
 * "Light" or "full" reach: a thrown-back attack of the player's may spend an armour charge. The push is not thrown
 * back: it takes the province as a costly win (the army is spent for the turn), shame +1, and the line says so.
 * Returns the words for the receipt, or "" when nothing is spent.
 */
export function battleArmour(g, c, beat) {
  const d = g.destiny;
  if (!d?.on || d.reach === "story" || c !== g.player || g.mode === "citizen" || beat.band !== "failed" || d.charges <= 0) return "";
  d.charges -= 1;
  d.c.shame = Math.min(DESTINY.most, d.c.shame + 1); d.got.shame += 1;
  beat.band = "costly"; beat.armoured = 1;
  return `; Destiny's armour is spent in the battle, so the push holds as a costly win (shame +1; ${d.charges} of ${d.armour} charge${d.armour === 1 ? "" : "s"} left)`;
}


export function cardCounters(g, dest) {
  const d = g.destiny;
  if (!d?.on || !dest) return [];
  const said = [];
  for (const k of COUNTERS) {
    const n = Math.max(-DESTINY.step, Math.min(DESTINY.step, dest[k] || 0)), to = Math.max(0, Math.min(DESTINY.most, d.c[k] + n));
    if (!n || to === d.c[k]) continue;
    if (n > 0) d.got[k] += to - d.c[k];
    said.push(`${k} ${to > d.c[k] ? "+" : "-"}${Math.abs(to - d.c[k])}`);
    d.c[k] = to;
  }
  return said.length ? [`Destiny: ${said.join(", ")}`] : [];
}

/** The chance in 100 that a month's draw is a Destiny card (events.js drawCard): the genre's, for the act; half after a hard card; none once the arc has ended. */
export function destinyLean(g, afterHard = false) {
  const d = g.destiny;
  if (!d?.on || d.ended) return 0;
  const n = genreOf(d.genre).lean[ACT_IDS.indexOf(d.act)] || 0;
  return afterHard ? Math.floor(n / 2) : n;
}

/** The facts a Destiny card's condition reads (events.js factsFor): none for a plain game. */
export function destinyFacts(g) {
  const d = g.destiny;
  if (!d?.on) return {};
  return { dact: d.act, dgenre: d.genre, dbond: d.c.bond, dfeud: d.c.feud, dshame: d.c.shame, dresolve: d.c.resolve, dlostMentor: !!d.lost.mentor, dlostRival: !!d.lost.rival, dended: !!d.ended, dheirs: d.heirs, dcharges: d.charges };
}

/** The cast for a card: its slots point at the named people, so {person} is the mentor and {person2} the traitor. */
export function castSlots(g, c, x) {
  const d = g.destiny, y = { ...x };
  for (const [slot, role] of Object.entries(c.cast || {})) {
    const who = d?.cast?.[role];
    if (!who) return null;
    if (role === "rival") y[slot] = who.code;
    else if (g.council?.seats?.[who.seat]?.name === who.name) y[slot] = who.seat;
    else return null;
  }
  return y;
}
