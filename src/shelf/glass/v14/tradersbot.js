// SPDX-License-Identifier: AGPL-3.0-or-later
// Frozen copy of glass rules version 14 from e164839 (src/games/glass/tradersbot.js), changed only in its import paths. Do not edit: npm run check stops when it differs.
// The bot for Traditional's traders add-on (traders.js). It plays legally and plainly: an event's choices by simple rules
// (the good it has least of, the richest rival, the good it has most of), a broken road mended when it can pay, and everything
// else as the bot of the game below would (citiesbot.js or cornerbot.js), held to the add-on's legal moves. In the game for two
// it builds the neutral pieces where they block its rival, sends the bandit home from its own hexes and forces a swap with a
// rival who holds many goods.
import { citiesThinking } from "./citiesbot.js";
import { WAYS, settleSpots, shapeFor } from "./corner.js";
import { cornerThinking } from "./cornerbot.js";
import { tradersMoves } from "./traders.js";

const sameMove = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);
const best = (list, score) => list.reduce((a, m) => (a === undefined || score(m) > score(a) ? m : a), undefined);
const handOf = (h) => h.slice(0, 5).reduce((a, b) => a + b, 0);

export function* tradersThinking(p, dice, tier = "normal") {
  const all = tradersMoves(p), s = p.seat, h = p.hands[s];
  if (tier === "random") { yield; return dice.pick(all); }
  if (p.phase === "event") {
    yield;
    switch (all[0].do) {
      case "tpick": return best(all, (m) => -h[m.good]);
      case "trob": return best(all, (m) => handOf(p.hands[m.from]));
      case "tgive": return best(all, (m) => h[m.good] * 10 - m.to / 10);
      case "nbuild": { // a neutral piece: where it takes a spot the rival could settle, else on rich land
        const sh = shapeFor(p), theirs = new Set(settleSpots(p, 1 - s)), pips = (c) => sh.corners[c].hexes.reduce((n, i) => n + (p.land[i] ? WAYS[p.num[i]] ?? 0 : 0), 0);
        return best(all, (m) => (m.what === "settlement" ? (theirs.has(m.at) ? 100 : 0) + pips(m.at) : sh.edges[m.at].ends.reduce((n, c) => n + (theirs.has(c) ? 10 : 0) + sh.corners[c].near.filter((x) => theirs.has(x)).length, 0)));
      }
      default: return all[0];
    }
  }
  if ((p.phase === "main" || p.phase === "build") && all.some((m) => m.do === "repair")) { yield; return all.find((m) => m.do === "repair"); }
  if (p.duo && p.phase === "main") {
    const sh = shapeFor(p), mine = (i) => sh.hexCorners[i].some((c) => p.built[c] === s);
    const home = all.find((m) => m.do === "tdesert"), force = all.find((m) => m.do === "force");
    if (home && p.robber !== -1 && mine(p.robber)) { yield; return home; }
    if (force && handOf(p.hands[1 - s]) >= 5 && handOf(h) <= 7) { yield; return force; }
  }
  const theirs = p.cities ? yield* citiesThinking(p, dice, tier) : yield* cornerThinking(p, dice, tier);
  const legal = all.find((m) => sameMove(m, theirs));
  if (legal) return legal;
  // the bot below chose a move the add-on takes away (a bandit's hex near a seat with two points, a road while one is broken)
  if (p.phase === "robber") return best(all, (m) => (m.from === undefined ? 0 : 1 + handOf(p.hands[m.from])));
  return all.find((m) => m.do === "end") ?? all.find((m) => m.do === "roll") ?? all[0];
}
