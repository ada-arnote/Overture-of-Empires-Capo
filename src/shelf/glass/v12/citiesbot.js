// SPDX-License-Identifier: AGPL-3.0-or-later
// Frozen copy of glass rules version 12 from cdd3286 (src/games/glass/citiesbot.js), changed only in its import paths. Do not edit: npm run check stops when it differs.
// The bot for Traditional's cities add-on (cities.js). It plays legally and plainly rather than well: the add-on's own choices
// (a card to drop, a town to lose, a knight to move...) by simple rules, then in its turn a few add-on moves when they plainly
// help (raise a track, arm against the raiders, a wall when the hand is big, a card that only gives), and everything else
// as the Traditional bot would (cornerbot.js), held to the add-on's legal moves.
import { shapeFor } from "./corner.js";
import { cornerThinking } from "./cornerbot.js";
import { COST, WARE, citiesMoves, defence, handLimit, raiders } from "./cities.js";

const total = (h) => h.reduce((a, b) => a + b, 0);
const sameMove = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);
const best = (list, score) => list.reduce((a, m) => (a === undefined || score(m) > score(a) ? m : a), undefined);
/** The cards a bot keeps longest, first to last: it drops from the end. */
const KEEP = ["forge", "hoist", "marshal", "physician", "paths", "pedlar", "hoard", "cartel", "canals", "quarry", "mason", "convoy", "abbot", "feast", "factor", "quay", "wrecker", "turncoat", "plot", "informer", "envoy", "surveyor", "diviner"];
const keep = (c) => { const k = KEEP.indexOf(c); return k < 0 ? KEEP.length : k; };

/** One of the add-on's choices out of turn: plain rules, always among the legal moves. */
function choice(p, all) {
  const t = p.todo[0], s = t.seat, h = p.hands[s];
  switch (t.kind) {
    case "drop": return best(all, (m) => keep(m.card));
    case "spy": return best(all, (m) => -keep(m.card));
    case "pillage": return best(all, (m) => -p.wall[m.at]);
    case "deck": return best(all, (m) => p.track[s][m.track] * 10 + p.decks[m.track].length / 100);
    case "hand": case "pay": case "gift": return best(all, (m) => h[m.good]);
    case "take": return best(all, (m) => p.hands[t.from][m.good] + (m.good >= 5 ? 0.5 : 0));
    case "desert": return best(all, (m) => -p.klv[m.at] - p.kon[m.at]);
    case "relay": return all.length > 1 ? all[1] : all[0];
    default: return all[0];
  }
}
/** The add-on's own moves in a turn, when they plainly help; undefined when none does. */
function cityPick(p, s, all) {
  const h = p.hands[s], pick = (kind) => all.filter((m) => m.do === kind);
  // the cards that only give: forge, marshal (with knights to arm), hoist before a rise, the harvest cards, the trader, the fleet
  const prog = pick("prog");
  for (const card of ["forge", "canals", "quarry", "pedlar", "hoard", "cartel", "feast", "factor"]) {
    const ms = prog.filter((m) => m.card === card);
    if (!ms.length) continue;
    if (card === "hoard" || card === "cartel") { const m = best(ms, (x) => p.hands.reduce((n, o, k) => n + (k === s ? 0 : o[x.good]), 0)); if (p.hands.reduce((n, o, k) => n + (k === s ? 0 : o[m.good]), 0) >= 2) return m; continue; }
    if (card === "pedlar") return best(ms, (m) => shapeFor(p).hexCorners[m.at].filter((c) => p.built[c] === s).length);
    return ms[0];
  }
  const rise = pick("rise");
  if (rise.length) return best(rise, (m) => h[WARE[m.track]] - p.track[s][m.track] + (m.at !== undefined ? 5 : 0));
  if (p.raid >= 4) { // the raiders are near: arm knights, and add one if the island is short
    const arm = pick("arm");
    if (arm.length) return arm[0];
    const short = raiders(p) > Array.from({ length: p.seats }, (_, o) => defence(p, o)).reduce((a, b) => a + b, 0);
    const knight = pick("knight");
    if (short && knight.length) return knight[0];
    const marshal = prog.find((m) => m.card === "marshal");
    if (marshal) return marshal;
  }
  const promote = pick("promote").filter(() => p.freeUp > 0);
  if (promote.length) return promote[0];
  const chase = pick("chase").find((m) => shapeFor(p).hexCorners[p.robber].some((c) => p.built[c] === s));
  if (chase) return chase;
  if (total(h) > handLimit(p, s)) {
    const wall = pick("wall"), knight = pick("knight"), arm = pick("arm");
    if (wall.length) return wall[0];
    if (knight.length) return knight[0];
    if (arm.length) return arm[0];
  }
  // a spare Wool and Stone after the turn's main build: a knight, which guards the island and keeps the towns
  if (h[1] > COST.knight[1] + 1 && h[4] > COST.knight[4] + 1) { const knight = pick("knight"); if (knight.length) return knight[0]; }
  return undefined;
}

export function* citiesThinking(p, dice, tier = "normal") {
  const all = citiesMoves(p), s = p.seat;
  if (tier === "random") { yield; return dice.pick(all); }
  if (p.phase === "todo") { yield; return choice(p, all); }
  if (p.phase === "discard") { yield; return best(all, (m) => p.hands[s][m.good] + (m.good >= 5 ? -0.5 : 0)); } // the biggest pile, goods before wares
  if (p.phase === "main" || p.phase === "build") {
    yield;
    const mine = cityPick(p, s, all);
    if (mine && all.some((m) => sameMove(m, mine))) return mine;
  }
  const theirs = yield* cornerThinking(p, dice, tier);
  // asked for goods, it takes the offer or leaves it and never counters: the counter search on eight-wide hands can go back and forth
  if (p.phase === "answer" && theirs.do !== "accept") return all.find((m) => m.do === "refuse") ?? all[0];
  const legal = all.find((m) => sameMove(m, theirs));
  if (legal) return legal;
  // the Traditional bot named a move the add-on does not have (a development card): end the turn, or take the first choice
  return all.find((m) => m.do === "end") ?? all.find((m) => m.do === "roll") ?? all[0];
}
