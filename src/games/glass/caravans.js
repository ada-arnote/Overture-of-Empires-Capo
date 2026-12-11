// SPDX-License-Identifier: AGPL-3.0-or-later
// The traders add-on's caravans scenario (ruling 200), on Traditional without the seafaring or cities add-ons, the fishermen
// or the rivers: camels walk out from an oasis, the players bid Wool and Grain on where each goes, and a building between two
// camels is worth a point more. traders.js calls in here; nothing here imports it back.
//   - The oasis takes the desert's place at the middle of the island (ours: the land hex nearest everything); on the 5-6
//     board two oases (ours: the two inland hexes, not side by side, nearest everything). It has no number and never holds
//     the bandit, which starts off the island and comes on at the first 7.
//   - Three caravans start at each oasis, from three of its corners (every other one, ours), each along the edge leading away.
//   - After a turn in which its player built or raised a village (not in the opening), one camel is placed. With five or six,
//     another after the building phase if anyone built in it. Each player, from the one whose turn it was, bids once: any
//     Wool and Grain from the hand, one vote a card. The player with the most votes places the camel; with no one alone at
//     the top, the player whose turn it was. All bid cards go to the bank.
//   - A camel goes on a free edge at the head of a caravan, or on a start edge still free; a caravan never branches and
//     ends when its head has no free edge. Two caravans whose heads meet go on as one. 22 camels (33 on the 5-6 board).
//   - A village or town on a corner with two or more camels is worth 1 point more; a road on a camel's edge counts 2 for
//     the Longest Road (corner.js asks `p.cv`). The goal is 2 higher.
//   - The game for two: each vote places 2 camels on two different caravans; on a tie each places one, from the player
//     whose turn it was.
// unsure rule: the rules let players with a joint majority agree on the camel's place; with no table talk here, that step
//   is left out, so the most votes alone (else the player whose turn it was) decide.
import { DESERT, LAYOUTS, NONE, shapeFor } from "./corner.js";
import { fishOn } from "./fish.js";
import { numbersOn, riversOn } from "./rivers.js";

export const CAMELS = { base: 22, big: 33 }, GOAL_UP = 2, WOOL = 4, GRAIN = 0;
export const caravansOn = (o) => o.caravans === "on" && !fishOn(o) && !riversOn(o) && (o.sea ?? "off") === "off" && o.cities !== "on";

/** Our oases: the inland hexes nearest every land hex (by the farthest walk), one on the base board, two apart on the big. */
export function oasesOf(sh, land, n) {
  const cells = sh.cells.flatMap((_, i) => (land[i] ? [i] : []));
  const dist = (a) => { const d = new Map([[a, 0]]), q = [a]; while (q.length) { const i = q.shift(); for (const j of sh.near[i]) if (land[j] && !d.has(j)) { d.set(j, d.get(i) + 1); q.push(j); } } return d; };
  const far = new Map(cells.map((i) => [i, dist(i)])), ecc = (i) => Math.max(...far.get(i).values());
  const inland = cells.filter((i) => sh.near[i].length === 6 && sh.near[i].every((j) => land[j]));
  if (n === 1) return [inland.reduce((a, i) => (ecc(i) < ecc(a) ? i : a))];
  let best = null;
  for (const a of inland) for (const b of inland) if (a < b && far.get(a).get(b) >= 2) {
    const score = ecc(a) + ecc(b) + far.get(a).get(b) / 100;
    if (!best || score < best[0]) best = [score, a, b];
  }
  return best.slice(1);
}

export function setupCaravans(p, o, dice) {
  const sh = shapeFor(p), big = p.layout === "big", L = LAYOUTS[p.layout], land = sh.cells.map((_, i) => Boolean(p.land[i]));
  const oases = oasesOf(sh, land, L.deserts), good = sh.cells.map(() => NONE), num = sh.cells.map(() => 0);
  const tiles = dice.shuffle(L.tiles.flatMap((n, g) => Array(n).fill(g)));
  land.forEach((l, i) => { if (l) good[i] = oases.includes(i) ? DESERT : tiles.pop(); });
  numbersOn(sh, land.flatMap((l, i) => (l && good[i] !== DESERT ? [i] : [])), [...L.tokens], num, dice);
  const starts = oases.flatMap((o) => [0, 2, 4].map((k) => { const at = sh.hexCorners[o][k]; return { at, edge: sh.corners[at].edges.find((e) => !sh.hexEdges[o].includes(e)), used: 0 }; }));
  const cv = { oases, starts, vans: [], camels: [], left: CAMELS[big ? "big" : "base"], due: 0, who: NONE, bids: Array(p.seats).fill(0), just: NONE };
  return { ...p, good, num, robber: NONE, cv, rule: { ...p.rule, goal: p.rule.goal + GOAL_UP } };
}

const camelsAt = (p, c) => shapeFor(p).corners[c].edges.filter((e) => p.cv.camels.includes(e)).length;
/** The points a seat's buildings between two camels bring. */
export const caravanPoints = (p, s) => p.built.reduce((n, o, c) => n + (o === s && camelsAt(p, c) >= 2 ? 1 : 0), 0);
export const caravansLive = (p) => p.cv.vans.filter((h) => h !== NONE).length + p.cv.starts.filter((st) => !st.used).length;

/** Where the next camel may go: a free start edge, or a free edge at a live caravan's head (in the game for two, the
 *  second camel of a vote not on the caravan the first went on). */
export function camelMoves(p) {
  const cv = p.cv, sh = shapeFor(p), out = [];
  if (cv.left <= 0) return out;
  cv.starts.forEach((st, start) => { if (!st.used && !cv.camels.includes(st.edge)) out.push({ do: "camel", at: st.edge, start }); });
  cv.vans.forEach((h, van) => { if (h !== NONE && van !== cv.just) for (const e of sh.corners[h].edges) if (!cv.camels.includes(e)) out.push({ do: "camel", at: e, van }); });
  return out;
}
export function bidMoves(p, s) {
  const out = [];
  for (let wool = 0; wool <= p.hands[s][WOOL]; wool++) for (let grain = 0; grain <= p.hands[s][GRAIN]; grain++) out.push({ do: "bid", wool, grain });
  return out;
}

/** After each move: a build marks a camel due; the end of the turn (with five or six, of the building phase) opens the vote.
 *  Returns the asks to queue, in bidding order. */
export function caravansAfter(p, before, events) {
  const cv = p.cv;
  for (const e of events) if ((e.kind === "settlement" || e.kind === "city") && e.seat < p.seats && before.phase !== "open") cv.due = 1;
  const done = events.find((e) => e.kind === "done");
  if (!done || !cv.due || (done.build && p.phase === "build")) return [];
  cv.due = 0;
  if (!camelMoves({ ...p, cv: { ...cv, just: NONE } }).length) return [];
  cv.who = before.active; cv.bids = Array(p.seats).fill(0); cv.just = NONE;
  events.push({ kind: "vote", seat: cv.who });
  return Array.from({ length: p.seats }, (_, k) => ({ seat: (cv.who + k) % p.seats, kind: "bid" }));
}

/** A bid or a camel. After the last bid, returns the camel asks to put first in the queue. */
export function caravansApply(p, m, events, queue) {
  const cv = p.cv, s = p.seat, sh = shapeFor(p);
  if (m.do === "bid") {
    p.hands[s][WOOL] -= m.wool; p.bank[WOOL] += m.wool; p.hands[s][GRAIN] -= m.grain; p.bank[GRAIN] += m.grain;
    cv.bids[s] = m.wool + m.grain;
    events.push({ kind: "bid", seat: s, wool: m.wool, grain: m.grain });
    if (queue.some((t) => t.kind === "bid")) return [];
    const top = Math.max(...cv.bids), at = cv.bids.flatMap((v, o) => (v === top ? [o] : [])), alone = top > 0 && at.length === 1;
    const chooser = alone ? at[0] : cv.who;
    events.push({ kind: "votes", seat: chooser, bids: [...cv.bids], alone });
    if (!p.duo) return [{ seat: chooser, kind: "camel" }];
    return alone ? [{ seat: chooser, kind: "camel" }, { seat: chooser, kind: "camel" }] : [{ seat: cv.who, kind: "camel" }, { seat: 1 - cv.who, kind: "camel" }];
  }
  cv.camels.push(m.at); cv.left--;
  const [a, b] = sh.edges[m.at].ends;
  let van;
  if (m.start !== undefined) { const st = cv.starts[m.start]; st.used = 1; van = cv.vans.length; cv.vans.push(a === st.at ? b : a); }
  else { van = m.van; cv.vans[van] = a === cv.vans[van] ? b : a; }
  const head = cv.vans[van], other = cv.vans.findIndex((h, k) => k !== van && h === head);
  if (other >= 0) cv.vans[other] = NONE; // two caravans meet: they go on as one
  cv.vans = cv.vans.map((h) => (h !== NONE && sh.corners[h].edges.some((e) => !cv.camels.includes(e)) ? h : NONE));
  if (cv.left <= 0) cv.vans = cv.vans.map(() => NONE);
  cv.just = p.duo ? van : NONE;
  events.push({ kind: "camel", seat: s, at: m.at, merged: other >= 0 });
  return [];
}
