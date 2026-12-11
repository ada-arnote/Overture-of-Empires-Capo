// SPDX-License-Identifier: AGPL-3.0-or-later
// The bot for Traditional's traders add-on (traders.js). It plays legally and plainly: an event's choices by simple rules
// (the good it has least of, the richest rival, the good it has most of), a broken road mended when it can pay, and everything
// else as the bot of the game below would (citiesbot.js or cornerbot.js), held to the add-on's legal moves. In the game for two
// it builds the neutral pieces where they block its rival, sends the bandit home from its own hexes and forces a swap with a
// rival who holds many goods. With the fishermen it passes the old boot to the leader and spends fish on a Progress card,
// on sending the bandit away from its own hexes, and on a road or a good when it holds plenty.
// With the rivers it builds a bridge when it can, and buys the good it has least of while it keeps 4 coins or more.
// With the caravans it bids 1 Wool when it holds 3 or more, and puts a camel where it brings its own buildings a point.
import { citiesThinking } from "./citiesbot.js";
import { WAYS, settleSpots, shapeFor, shownPoints } from "./corner.js";
import { fishTotal } from "./fish.js";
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
      case "bid": { const w = h[4] >= 3 ? 1 : 0; return all.find((m) => m.wool === w && m.grain === 0); }
      case "camel": { // a camel that puts a second camel beside its own building, not a rival's; a road of its own on it next
        const sh = shapeFor(p), at = (c) => sh.corners[c].edges.filter((e) => p.cv.camels.includes(e)).length;
        return best(all, (m) => sh.edges[m.at].ends.reduce((n, c) => n + (at(c) === 1 && p.built[c] !== -1 ? (p.built[c] === s ? 10 : -10) : 0), 0) + (p.road[m.at] === s ? 2 : 0) - m.at / 1000);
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
  if (p.fish && p.phase === "main") { // the fishermen: pass the boot on, then spend fish on the dearest thing they buy
    const boot = all.filter((m) => m.do === "boot");
    if (boot.length) { yield; return best(boot, (m) => shownPoints(p, m.to)); }
    const fish = all.filter((m) => m.do === "fish"), mine = (i) => i !== -1 && shapeFor(p).hexCorners[i].some((c) => p.built[c] === s);
    const pick = (act) => best(fish.filter((m) => m.act === act), (m) => -(m.p1 + 2 * m.p2 + 3 * m.p3) * 10 - (m.good !== undefined ? h[m.good] : 0) + (m.from !== undefined ? handOf(p.hands[m.from]) / 100 : 0));
    const go = pick("card") ?? (mine(p.robber) ? pick("off") : undefined) ?? (fishTotal(p, s) >= 6 ? pick("road") ?? pick("pick") : undefined);
    if (go) { yield; return go; }
  }
  if (p.rv && (p.phase === "main" || p.phase === "build")) { // the rivers: a bridge first, then a good for spare coins
    const go = all.find((m) => m.do === "bridge") ?? (p.rv.coins[s] >= 4 ? best(all.filter((m) => m.do === "buygood"), (m) => -h[m.good]) : undefined);
    if (go) { yield; return go; }
  }
  const theirs = p.cities ? yield* citiesThinking(p, dice, tier) : yield* cornerThinking(p, dice, tier);
  const legal = all.find((m) => sameMove(m, theirs));
  if (legal) return legal;
  // the bot below chose a move the add-on takes away (a bandit's hex near a seat with two points, a road while one is broken)
  if (p.phase === "robber") return best(all, (m) => (m.from === undefined ? 0 : 1 + handOf(p.hands[m.from])));
  return all.find((m) => m.do === "end") ?? all.find((m) => m.do === "roll") ?? all[0];
}
