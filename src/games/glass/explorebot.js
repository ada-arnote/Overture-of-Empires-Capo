// SPDX-License-Identifier: AGPL-3.0-or-later
// Bots for Pastorale of Plenty with the exploring add-on (explore.js). They play it legally rather than well: they build a village
// where the numbers are best, upgrade one to a harbour village, lay a road toward a free corner, buy a settler and a ship when a free
// coast is in reach, make up a lack from gold or three alike, and sail: a settler ship toward the nearest corner it may land on, an
// empty ship toward the nearest hex still face down (or toward a settler waiting in a basin). They never offer a trade and turn down
// any offer, and never spend Wool to sail farther. With the station: a ship takes a catch from a fishing ground (and rolls for one first),
// a crew to a spice field it has none on, and what it holds to a dock; with lairs, crews go to a lair. They never sell for gold.
import { NONE, PRICE, inner, piecesLeft, shapeFor } from "./corner.js";
import { CREW, HARBOUR, LAIR_CREWS, TRACKS, coastal, crewsOn, crewsOut, dockEdges, scenOf, exploreMoves, hiddenAt, landingAt, mineOf, pipsAt, reach, roadSpots, seaDist, seaRoute, settlersOut, shipSpots, shipsAt, villageSpots } from "./explore.js";

const total = (h) => h.reduce((n, v) => n + v, 0);
const best = (list, f) => list.reduce((a, m) => (a === undefined || f(m) > f(a) ? m : a), undefined);

/** Corners a settler may land on now, and the sea edges beside them. */
function landings(p, s) {
  if (piecesLeft(p, s).settlement <= 0) return [];
  const sh = shapeFor(p), out = [];
  for (let c = 0; c < p.built.length; c++) if (landingAt(p, c, s) && sh.corners[c].edges.some((e) => seaRoute(p, e))) out.push(c);
  return out;
}
/** Edges (not full) where a ship could stand to land on one of these corners. */
const landEdges = (p, cs) => { const sh = shapeFor(p), n = shipsAt(p); return [...new Set(cs.flatMap((c) => sh.corners[c].edges))].filter((e) => seaRoute(p, e) && (n.get(e) ?? 0) < 2); };
/** Edges where a ship turns hexes over. */
const faceDown = (p) => { const sh = shapeFor(p), n = shipsAt(p); return sh.edges.flatMap((e, k) => (seaRoute(p, k) && (n.get(k) ?? 0) < 2 && e.ends.some((c) => hiddenAt(p, c)) ? [k] : [])); };

/** Lairs still standing that want crews: with the edges round them where a ship may stand. */
const lairs = (p) => p.ex.lair.flatMap((l, i) => (l && !l.done && crewsOn(p, i) < LAIR_CREWS ? [i] : []));
/** Spice fields where the seat has no crew yet and a sack is left, and the catches waiting on fishing grounds. */
const spices = (p, s) => Object.entries(p.ex.spice ?? {}).flatMap(([i, f]) => (f.sacks > 0 && !f.crew[s] && open(p, s, "spices") ? [Number(i)] : []));
const catches = (p, s) => (open(p, s, "fish") ? Object.entries(p.ex.shoal ?? {}).flatMap(([i, g]) => (g.catch ? [Number(i)] : [])) : []);
/** Whether a track has a space left for the seat (a full track earns nothing more: the bot leaves its fishing and spices alone). */
const open = (p, s, key) => Boolean(p.ex.track[key]) && p.ex.track[key].at[s] < TRACKS[key].steps.length;
const hexEdgesOf = (p, hexes) => { const sh = shapeFor(p), n = shipsAt(p); return [...new Set(hexes.flatMap((i) => sh.hexEdges[i]))].filter((e) => seaRoute(p, e) && (n.get(e) ?? 0) < 2); };
const dockSpots = (p) => { const n = shipsAt(p); return dockEdges(p).filter((e) => seaRoute(p, e) && (n.get(e) ?? 0) < 2); };
const lairEdges = (p) => { const sh = shapeFor(p), n = shipsAt(p); return [...new Set(lairs(p).flatMap((i) => sh.hexEdges[i]))].filter((e) => seaRoute(p, e) && (n.get(e) ?? 0) < 2); };
/** The ship step toward where its work is: a loaded ship to a landing, an empty one to a hex face down, or to a settler in a basin. */
function shipStep(p, s) {
  const x = p.ex, cs = landings(p, s), sh = shapeFor(p);
  const toLand = seaDist(p, landEdges(p, cs)), toHex = seaDist(p, faceDown(p)), toLair = seaDist(p, lairEdges(p)), toSpice = seaDist(p, hexEdgesOf(p, spices(p, s))), toDock = seaDist(p, dockSpots(p)), toCatch = seaDist(p, hexEdgesOf(p, catches(p, s)));
  const basins = cs.length ? p.built.flatMap((o, c) => (o === s && p.city[c] && x.basin[c] ? sh.corners[c].edges.filter((e) => seaRoute(p, e)) : [])) : [];
  const toBasin = seaDist(p, basins);
  const mine = mineOf(p, s).filter((ship) => !ship.done && ship.mp > 0 && (x.cur === NONE || x.cur === ship.id)).sort((a, b) => b.cargo + b.crew - a.cargo - a.crew || a.id - b.id);
  for (const ship of mine) {
    const near = (maps) => maps.filter((m) => m.has(ship.at)).sort((a, b) => a.get(ship.at) - b.get(ship.at))[0]; // the nearest of the places a crew is wanted
    const map = ship.fish || (ship.sack && !(ship.crew && toSpice.size)) ? toDock : ship.cargo ? toLand : ship.crew && (toLair.size || toSpice.size) ? near([toLair, toSpice]) ?? toLair : toCatch.size ? toCatch : toHex.size ? toHex : toBasin, d0 = map?.get(ship.at);
    if (d0 === undefined) continue;
    const step = best(reach(p, ship).filter((r) => map.has(r.to) && map.get(r.to) < d0), (r) => -map.get(r.to) * 100 - r.cost);
    if (step) return { do: "xmove", ship: ship.id, to: step.to, cost: step.cost, ...(step.toll ? { toll: 1 } : {}) };
  }
  return undefined;
}

/** What a seat would build, in order, with its price, and what stands in the way: the moves that do it come from the list. */
function wishes(p, s) {
  const left = piecesLeft(p, s), x = p.ex, mine = mineOf(p, s), cs = landings(p, s), out = [];
  if (left.settlement > 0 && villageSpots(p, s).length) out.push({ kind: "settlement", cost: PRICE.settlement });
  if (left.city > 0 && p.built.some((o, c) => o === s && !p.city[c] && coastal(p, c))) out.push({ kind: "xharbour", cost: HARBOUR });
  if (left.road > 0 && !villageSpots(p, s).length && roadSpots(p, s).some((e) => roadWorth(p, s, e) > 0)) out.push({ kind: "road", cost: PRICE.road });
  if (cs.length && settlersOut(p, s) < 2 && (p.built.some((o, c) => o === s && p.city[c] && !x.basin[c]) || mine.some((sh) => !sh.cargo))) out.push({ kind: "xsettler", cost: PRICE.settlement });
  if (scenOf(p).crews && (lairs(p).length || spices(p, s).length) && crewsOut(p, s) < (spices(p, s).length ? 6 : 3) && mine.length) out.push({ kind: "xcrew", cost: CREW });
  if (mine.length < 2 && (cs.length || faceDown(p).length) && shipSpots(p, s).length) out.push({ kind: "xship", cost: PRICE.ship });
  return out;
}
/** A road is worth laying when it ends at a corner with room beside land. */
function roadWorth(p, s, e) {
  const sh = shapeFor(p);
  return Math.max(...sh.edges[e].ends.map((c) => (p.built[c] === NONE && landingAt(p, c) ? pipsAt(p, c) : 0)));
}
function pickFor(p, s, kind, all) {
  const list = all.filter((m) => m.do === kind && m.off === undefined);
  if (!list.length) return undefined;
  if (kind === "settlement" || kind === "xharbour") return best(list, (m) => pipsAt(p, m.at));
  if (kind === "road") return best(list, (m) => roadWorth(p, s, m.at));
  if (kind === "xcrew") return list.find((m) => m.ship !== undefined) ?? list[0];
  if (kind === "xsettler") return list.find((m) => m.ship !== undefined) ?? list[0];
  return list[0];
}

export function* exploreThinking(p, dice, tier = "normal") {
  const all = exploreMoves(p), s = p.seat, h = p.hands[s], x = p.ex;
  if (tier === "random") { yield; return dice.pick(all); }
  yield;
  const has = (f) => all.find(f);
  if (p.phase === "roll") return all[0];
  if (p.phase === "open") return best(all, (m) => (m.do === "xhome" || m.do === "xcamp" ? pipsAt(p, m.at) : m.do === "road" ? roadWorth(p, s, m.at) : 0));
  if (p.phase === "raid") return best(all, (m) => (m.from === undefined ? 0 : 1 + inner.total(p.hands[m.from]))); // a seat with something to take
  if (p.phase === "answer") return has((m) => m.do === "refuse");
  if (p.phase === "discard") return best(all, (m) => h[m.good] * 10 - m.good);
  const drop = all.find((m) => m.do === "xdeliver") ?? all.find((m) => m.do === "xcatch" && open(p, s, "fish")) ?? all.find((m) => m.do === "xspice") ?? all.find((m) => m.do === "xfish" && open(p, s, "fish"));
  if (drop) return drop;
  const lair = all.find((m) => m.do === "xlair") ?? (lairs(p).length ? all.find((m) => m.do === "xtake") : undefined);
  if (lair) return lair;
  const chase = all.find((m) => m.do === "xchase");
  if (chase) return chase;
  const land = best(all.filter((m) => m.do === "xland"), (m) => pipsAt(p, m.at));
  if (land) return land;
  const cs = landings(p, s);
  if (p.phase === "main" || p.phase === "sail") {
    const crewed = (lairs(p).length || spices(p, s).length) && has((m) => m.do === "xcload");
    if (crewed) return crewed;
    const load = has((m) => m.do === "xload"), unload = has((m) => m.do === "xunload");
    if (load && cs.length) return load;
    if (unload && !cs.length) return unload;
  }
  if (p.phase === "sail") {
    const step = shipStep(p, s);
    if (step && all.some((m) => m.do === "xmove" && m.ship === step.ship && m.to === step.to)) return step;
    return x.cur !== NONE ? { do: "xstop" } : { do: "end" };
  }
  const list = wishes(p, s);
  for (const w of list) { const m = pickFor(p, s, w.kind, all); if (m) return m; }
  if (p.phase === "main") {
    // a lack made up from gold or from three alike that the wish does not need; a full hand turns three alike into gold
    for (const w of list) {
      const lackOf = w.cost.map((c, g) => Math.max(0, c - h[g])), need = lackOf.reduce((n, v) => n + v, 0);
      const spare = h.map((v, g) => Math.floor(Math.max(0, v - w.cost[g]) / 3)), gold = Math.min(Math.floor(x.gold[s] / 2), 2 - x.bought);
      if (!need || need > gold + spare.reduce((n, v) => n + v, 0)) continue;
      const g = lackOf.findIndex((v) => v > 0);
      const buy = has((m) => m.do === "xbuy" && m.good === g);
      if (buy) return buy;
      const from = spare.findIndex((v) => v > 0), swap = has((m) => m.do === "swap" && m.give === from && m.get === g);
      if (swap) return swap;
    }
    if (total(h) > 7) {
      const g = h.findIndex((v, k) => v >= 3 && (!list.length || v - list[0].cost[k] >= 3));
      const gold = has((m) => m.do === "xgold" && m.give === g);
      if (gold) return gold;
    }
    if (mineOf(p, s).length && shipStep(p, s) && has((m) => m.do === "xsail")) return { do: "xsail" };
  }
  return { do: "end" };
}
