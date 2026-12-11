// SPDX-License-Identifier: AGPL-3.0-or-later
// The water of Envoy Ensemble's Traditional rules from rules 6: the inner sea of map.js, split into one bay off each
// march's shore and the Deep in the middle, so that fleets have somewhere to sail. Laid over mapOf(seats), which stays
// as it is (older rules on the shelf read it): the land keeps its numbers 0..8*seats-1, then come the bays (one a
// seat, in seat order) and last the Deep.
// Each bay spans its march's shore moved on by half a port, so the first port of every march stands on a headland
// between two bays: a province with two coasts, where a fleet is on one coast or the other and moves along that one.
// The other two ports have one coast, on their own bay. Bays touch the bays either side and the Deep; the Deep touches
// every bay and no shore.
// Seven seats: the ring of seven marches (the owner's choice, ruling 194), with land and place names of our own for
// the two marches that map.js has no names for.
import { RINGS, mapOf } from "./map.js";

export const DEEP = "the Deep Water";
// names for the places map.js runs out of past forty (six and seven seats); three letters each, none like another
export const MORE_NAMES = ["Barrowdene", "Candlewick", "Dovecote Hill", "Emberfield", "Foxhollow", "Gorsebeck", "Hazelmere", "Ivoryhythe", "Kestrelby", "Larkspur Down", "Mossgate", "Nightjar Fen", "Orchardine", "Plumtree Hollow", "Ravensgill", "Slatebrook"];
const MORE_LANDS = ["the Parchment Wolds", "the Signet Hills"];
const made = new Map();

/** Do two spans of the circle share some length? (as map.js: spans may run past U; the circle wraps) */
function overlap(a0, a1, b0, b1, U) {
  for (const k of [-U, 0, U]) if (Math.min(a1, b1 + k) - Math.max(a0, b0 + k) > 0) return true;
  return false;
}

/**
 * The board with its water: every field of mapOf(seats), over all n nodes (land, then the bays, then the Deep), and
 * provinces (how many are land), bays (their nodes), deep (its node), sea[i], coasts[i] (the bays a port touches: none
 * inland, one, or two on a headland). near[i] is still the land's own for land (where an army goes); for water, the
 * water and shores a fleet there can reach. A bay's ring is -1, the Deep's -2.
 */
/** A node's neighbours both ways: on the sea board a port's bays are in coasts, not near; on land just near. */
export const linksOf = (b, i) => (b.coasts ? [...b.near[i], ...watersAt(b, i)] : b.near[i]);
/** The water a port touches: its bays, and on a board where the Deep laps a headland (b.out, world.js), the Deep. */
export const watersAt = (b, i) => (b.out?.[i] ? [...b.coasts[i], b.deep] : b.coasts[i]);

export function watersOf(seats) {
  if (made.has(seats)) return made.get(seats);
  const m = mapOf(seats), L = m.n, U = m.U, n = L + seats + 1, deep = L + seats, bays = Array.from({ length: seats }, (_, s) => L + s);
  const lands = [...m.lands, ...MORE_LANDS].slice(0, seats);
  const names = [...m.names.map((x, i) => (i >= 40 ? MORE_NAMES[i - 40] : x)), ...lands.map((l) => `${l.split(" ")[1]} Bay`), DEEP];
  const ring = [...m.ring, ...bays.map(() => -1), -2], from = [...m.from, ...bays.map((_, s) => 6 * s + 1), 0], to = [...m.to, ...bays.map((_, s) => 6 * s + 7), U];
  const land = [...m.land, ...bays.map((_, s) => s), -1], port = [...m.port, ...bays.map(() => false), false], sea = ring.map((r) => r < 0);
  const coasts = Array.from({ length: n }, (_, i) => (i < L && m.port[i] ? bays.filter((z) => overlap(m.from[i], m.to[i], from[z], to[z], U)) : []));
  const near = Array.from({ length: n }, (_, i) => (i < L ? [...m.near[i]] : []));
  for (const z of bays) {
    const s = z - L;
    near[z].push(L + ((s + seats - 1) % seats), L + ((s + 1) % seats), deep);
    for (let i = 0; i < L; i++) if (coasts[i].includes(z)) near[z].push(i);
  }
  near[deep].push(...bays);
  for (const list of near) list.sort((x, y) => x - y);
  const homes = m.homes, starts = m.starts;
  const map = Object.freeze({ ...m, n, provinces: L, rings: RINGS, ring, from, to, near, port, land, names, lands, homes, starts, bays, deep, sea, coasts });
  made.set(seats, map);
  return map;
}

/** Is node i water? */
export const isSea = (b, i) => i >= b.provinces;
/** Does a province have two coasts? */
export const twoCoasts = (b, i) => (b.coasts[i] || []).length > 1;

/**
 * Where a unit at `at` may go in one step, as [{ to, coast }]: coast is the bay it arrives on when `to` has two
 * coasts, else -1. An army walks the land (near); a fleet sails the water and the shores along its coast: in port,
 * its bay and the ports beside it on that bay; at sea, the water beside and every shore on it.
 */
export function stepsOf(b, at, fleet, coast = -1) {
  const on = (q, c) => ({ to: q, coast: twoCoasts(b, q) ? c : -1 });
  if (!fleet) return at < b.provinces ? b.near[at].map((to) => ({ to, coast: -1 })) : [];
  // water that laps a headland off both its bays (the Deep on a b.out board) reaches it on either coast: one step each
  if (b.sea[at]) return b.near[at].flatMap((q) => (b.sea[q] ? [{ to: q, coast: -1 }] : b.coasts[q].includes(at) ? [on(q, at)] : b.coasts[q].map((c) => on(q, c))));
  if (!b.port[at]) return [];
  const c = coast >= 0 ? coast : b.coasts[at][0];
  return [{ to: c, coast: -1 }, ...(b.out?.[at] ? [{ to: b.deep, coast: -1 }] : []), ...b.near[at].filter((q) => b.port[q] && b.coasts[q].includes(c)).map((q) => on(q, c))];
}

/** The coasts a unit at `at` may reach `to` on, when it may reach it on more than one: then its order must name one. */
export const coastsTo = (b, at, fleet, coast, to) => { const list = stepsOf(b, at, fleet, coast).filter((x) => x.to === to).map((x) => x.coast); return list.length > 1 ? list : []; };
/** May a unit at `at` reach `to` in one step (on any coast)? */
export const reaches = (b, at, fleet, coast, to) => stepsOf(b, at, fleet, coast).some((x) => x.to === to);

/**
 * Is there a way by water from port `a` to port `c` through water where open(z) says yes? The way leaves from a bay
 * on a's shore and lands from a bay on c's shore; the Deep joins every bay.
 */
export function seaPath(b, a, c, open) {
  if (!b.port[a] || !b.port[c] || a === c) return false;
  const seen = new Set(), todo = watersAt(b, a).filter(open), ends = watersAt(b, c);
  for (const z of todo) seen.add(z);
  while (todo.length) {
    const z = todo.pop();
    if (ends.includes(z)) return true;
    for (const y of b.near[z]) if (b.sea[y] && !seen.has(y) && open(y)) { seen.add(y); todo.push(y); }
  }
  return false;
}
