// SPDX-License-Identifier: AGPL-3.0-or-later
// Envoy Ensemble's Traditional rules from rules 6: the land game of units.js with the water of waters.js, armies and
// fleets. units.js stays as it was (older rules on the shelf read it); this is its adjudication, grown to the sea:
//   hold                    { at, kind: "hold" }
//   move                    { at, kind: "move", to }           a fleet into a headland lands on the coast it sails along
//                           { at, kind: "move", to, coast }    from rules 7, where it could land on either coast: on that one
//   support                 { at, kind: "support", from, to }    from === to: a hold; else the unit at `from` into `to`
//   convoy (fleets at sea)  { at, kind: "convoy", from, to }     carries the army at port `from` to port `to`
// An army's move to a port that is not beside it by land goes by convoy: it moves only if an unbroken chain of fleets
// at sea, each ordered to convoy just that move and none of them dislodged, joins the two shores. A convoyed move
// never meets the move coming the other way head on (they pass at sea), and cuts no support unless its chain holds.
// A convoyed army does not cut a support given to an attack on one of its own convoying fleets. Should orders still
// turn on one another with a convoy among them, the convoyed army stays where it is and has no effect, and the rest
// is resolved again. Everything else is units.js: supports cut by attacks from anywhere but where they are aimed;
// a unit never dislodged by its own nation, nor with a support from the nation being dislodged; rings go round.
// Reason codes as units.js, and for a convoy: carried (its army moved), unused, dislodged. A convoyed move that fails
// for want of its chain has code "no-convoy".
import { seaPath, stepsOf } from "./waters.js";

const UN = 0, GUESS = 1, DONE = 2;

/**
 * b: watersOf(seats). unit[i]: the nation with a unit at node i, or -1; fleet[i]: 1 for a fleet; coast[i]: the bay a
 * fleet on a headland lies on, else -1. sheets[nation]: its orders, already legal. Returns { unit, fleet, coast,
 * results, dislodged: [{ at, seat, from }], standoff, moved: [{ at, to, seat, was }] }.
 */
export function adjudicate(b, unit, fleet, coast, sheets) {
  const n = b.n, at = Array(n).fill(null), orders = [];
  for (let i = 0; i < n; i++) {
    if (unit[i] < 0) continue;
    const s = unit[i], o = (sheets[s] || []).find((x) => x.at === i && ["hold", "move", "support", "convoy"].includes(x.kind));
    const r = o ? { ...o, of: s } : { at: i, kind: "hold", of: s, implicit: true };
    if (r.kind === "move" && !fleet[i] && !b.near[i].includes(r.to)) r.via = "sea";
    orders.push(r);
    at[i] = r;
  }
  const moves = orders.filter((o) => o.kind === "move"), into = Array.from({ length: n }, () => []);
  for (const m of moves) into[m.to].push(m);
  for (const s of orders) {
    if (s.kind !== "support") continue;
    const t = at[s.from];
    s.seat = t ? t.of : -1;
    s.valid = !!t && (s.from === s.to ? t.kind !== "move" : t.kind === "move" && t.to === s.to);
  }
  // a convoy counts only for the army that makes just that move by sea
  for (const c of orders) if (c.kind === "convoy") { const t = at[c.from]; c.valid = !!t && t.kind === "move" && t.via === "sea" && t.to === c.to; }
  const carriers = (m) => orders.filter((c) => c.kind === "convoy" && c.valid && c.from === m.at && c.to === m.to);
  const opposite = (m) => { const o = at[m.to]; return o && o.kind === "move" && o.to === m.at && !o.via && !m.via ? o : null; };
  const helpOf = (m) => orders.filter((s) => s.kind === "support" && s.valid && s.from === m.at && s.to === m.to);
  const holdHelp = (p) => orders.filter((s) => s.kind === "support" && s.valid && s.from === p && s.to === p);

  const landsOn = (m) => m.coast ?? stepsOf(b, m.at, 1, coast[m.at]).find((x) => x.to === m.to)?.coast ?? -1; // named, where it might land on either
  const state = new Map(), result = new Map(), deps = [], stuck = new Set(); // stuck: convoyed moves set aside by a paradox
  const counted = (list, not = -1) => list.filter((s) => s.of !== not && ok(s)).length;
  const lost = (i) => into[i].some((m) => m.of !== unit[i] && ok(m)); // is the unit at i dislodged? (a convoying fleet never moves)
  /** Does a convoyed move's chain hold? */
  const chain = (m) => {
    if (stuck.has(m)) return false;
    const fleets = new Set(carriers(m).map((c) => c.at));
    return seaPath(b, m.at, m.to, (z) => fleets.has(z) && !lost(z));
  };
  const holdStrength = (p) => { const o = at[p]; if (!o) return 0; if (o.kind === "move") return ok(o) ? 0 : 1; return 1 + counted(holdHelp(p)); };
  function attackStrength(m) {
    if (m.via && !chain(m)) return 0;
    const d = at[m.to];
    if (!d || (d.kind === "move" && d.to !== m.at && ok(d)) || (d.kind === "move" && d.to === m.at && (d.via || m.via) && ok(d))) return 1 + counted(helpOf(m));
    if (d.of === m.of) return 0; // never against your own unit
    return 1 + counted(helpOf(m), d.of); // nor with the help of the nation being dislodged
  }
  const defendStrength = (o) => 1 + counted(helpOf(o));
  const preventStrength = (o) => { if (o.via && !chain(o)) return 0; const r = opposite(o); return r && ok(r) ? 0 : 1 + counted(helpOf(o)); };
  function judgeMove(m) {
    if (m.via && !chain(m)) return false;
    const power = attackStrength(m), r = opposite(m);
    if (r ? power <= defendStrength(r) : power <= holdStrength(m.to)) return false;
    return into[m.to].every((o) => o === m || power > preventStrength(o));
  }
  function judgeSupport(s) {
    for (const m of into[s.at]) {
      if (m.of === s.of) continue;
      if (m.via) {
        if (!chain(m)) continue; // a convoy that fails cuts nothing
        if (s.to !== s.from && carriers(m).some((c) => c.at === s.to)) continue; // nor the attack on its own convoy
      }
      if (m.at !== s.to) return false; // cut by any attack but one from where the support is aimed
      if (ok(m)) return false; // from there, only by dislodging it
    }
    return true;
  }
  const judge = (o) => (o.kind === "move" ? judgeMove(o) : judgeSupport(o));
  /** Does this order succeed? Resolved once; an order that depends on itself is tried both ways. */
  function ok(o) {
    const st = state.get(o) || UN;
    if (st === DONE) return result.get(o);
    if (st === GUESS) { if (!deps.includes(o)) deps.push(o); return result.get(o); }
    const old = deps.length;
    state.set(o, GUESS); result.set(o, false);
    const first = judge(o);
    if (deps.length === old) { if (state.get(o) !== DONE) { result.set(o, first); state.set(o, DONE); } return first; }
    if (deps[old] !== o) { deps.push(o); result.set(o, first); return first; }
    for (const d of deps.splice(old)) state.set(d, UN);
    state.set(o, GUESS); result.set(o, true);
    const second = judge(o);
    if (first === second) { for (const d of deps.splice(old)) state.set(d, UN); result.set(o, first); state.set(o, DONE); return first; }
    const ring = deps.splice(old);
    if (!ring.includes(o)) ring.push(o);
    const sea = ring.filter((d) => d.kind === "move" && d.via);
    if (sea.length && !ring.every((d) => d.kind === "move")) { // a paradox with a convoy in it: the convoyed armies stay, and the rest is resolved again
      for (const d of ring) state.set(d, UN);
      for (const d of sea) { stuck.add(d); state.set(d, DONE); result.set(d, false); }
      return ok(o);
    }
    const round = ring.every((d) => d.kind === "move");
    for (const d of ring) { state.set(d, DONE); result.set(d, round); }
    return ok(o);
  }
  for (const o of orders) if (o.kind === "move" || o.kind === "support") ok(o);

  // the board after: movers leave, the dislodged are taken off, movers arrive
  const next = unit.slice(), nextFleet = fleet.slice(), nextCoast = coast.slice(), dislodged = [], moved = [];
  for (const m of moves) if (ok(m)) { next[m.at] = -1; nextFleet[m.at] = 0; nextCoast[m.at] = -1; }
  for (const o of orders) {
    if (o.kind === "move" && ok(o)) continue;
    const win = into[o.at].find((m) => ok(m));
    if (!win) continue;
    o.lost = true; o.with = win.of; o.by = win.at;
    dislodged.push({ at: o.at, seat: o.of, from: win.at, fleet: fleet[o.at] ? 1 : 0, coast: coast[o.at] });
  }
  for (const m of moves) if (ok(m)) {
    const was = unit[m.to] >= 0 && !(at[m.to].kind === "move" && ok(at[m.to])) ? unit[m.to] : -1;
    next[m.to] = m.of; nextFleet[m.to] = fleet[m.at] ? 1 : 0; nextCoast[m.to] = fleet[m.at] ? landsOn(m) : -1;
    moved.push({ at: m.at, to: m.to, seat: m.of, was });
  }
  const standoff = [];
  for (let p = 0; p < n; p++) if (next[p] < 0 && into[p].length && !into[p].some((m) => ok(m))) standoff.push(p);

  // one reason for every order
  for (const o of orders) {
    if (o.kind === "move") {
      if (o.via && !ok(o) && !chain(o)) { o.code = "no-convoy"; continue; }
      const power = attackStrength(o), r = opposite(o), d = at[o.to];
      o.power = power;
      if (ok(o)) { o.code = "moved"; const w = moved.find((x) => x.at === o.at).was; if (w >= 0) o.was = w; continue; }
      if (power === 0 && d && d.of === o.of) { o.code = "own"; continue; }
      if (r && power <= defendStrength(r)) { o.code = "head-on"; o.rival = r.of; o.against = defendStrength(r); continue; }
      const block = into[o.to].find((x) => x !== o && power <= preventStrength(x));
      if (!r && power <= holdStrength(o.to)) { o.code = "held-off"; o.against = holdStrength(o.to); if (d) o.rival = d.of; continue; }
      o.code = "stood-off"; o.against = block ? preventStrength(block) : power; o.rival = block ? block.of : -1;
    } else if (o.kind === "support") {
      if (!o.valid) o.code = "void";
      else if (!ok(o)) { o.code = "cut"; o.cutBy = into[o.at].find((m) => m.of !== o.of).at; } else o.code = "given";
    } else if (o.kind === "convoy") {
      const m = at[o.from];
      o.code = o.lost ? "dislodged" : o.valid && ok(m) ? "carried" : "unused";
    } else {
      const foes = into[o.at].filter((m) => m.of !== o.of);
      o.code = o.lost ? "dislodged" : foes.length ? "stood" : "held";
      if (foes.length) { o.power = Math.max(...foes.map(attackStrength)); o.against = holdStrength(o.at); }
    }
  }
  for (const o of orders) { delete o.valid; if (fleet[o.at]) o.fleet = true; for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k]; } // fleet: the order was a fleet's, for the page's notation
  return { unit: next, fleet: nextFleet, coast: nextCoast, results: orders, dislodged, standoff, moved };
}

/**
 * Where a dislodged unit may retreat, as [{ to, coast }]: a step its kind can take into an empty node, not where its
 * attacker came from, nor where moves stood off.
 */
export const retreatsOf = (b, unit, d, standoff) => stepsOf(b, d.at, d.fleet, d.coast).filter((x) => unit[x.to] < 0 && x.to !== d.from && !standoff.includes(x.to));
