// SPDX-License-Identifier: AGPL-3.0-or-later
// Frozen copy of margins rules version 6 from 119380d (src/games/margins/units.js), changed only in its import paths. Do not edit: npm run check stops when it differs.
// The land game of Envoy Ensemble's Traditional rules (rules 4, ruling 177): one unit a province, every unit equal,
// strength only from support. Every order is read at once and resolved together:
//   hold                    { at, kind: "hold" }
//   move                    { at, kind: "move", to }            into a neighbour
//   support a hold          { at, kind: "support", from, to }   from === to: the unit there, staying where it is
//   support a move          { at, kind: "support", from, to }   the unit at `from` moving into `to`, a neighbour of `at`
// A unit with no order holds. A move succeeds when its strength (1, plus supports) beats what holds the province,
// beats the unit coming the other way head on, and beats every other move into the same province; two equal moves
// stand off and both stay. A support is cut by an attack from any province but the one it is aimed into, by another
// power; from that province, only when the supporter is dislodged. A unit is never dislodged by its own power, and a
// power's support never helps dislodge its own unit. A ring of moves that all succeed together goes round.
// Resolved by the usual guess-and-check method (each order resolved by trying it both ways where orders depend on
// each other in a ring), so the result never depends on the order the sheets are read in.
// Reason codes, for a hold: held, stood, dislodged. For a move: moved, held-off, stood-off, head-on, own.
// For a support: given, cut, void. Any unit dislodged also carries lost: true, with: the power, by: where from.

const UN = 0, GUESS = 1, DONE = 2;

/**
 * map: { n, near }. unit[i]: the power with a unit in province i, or -1. sheets[power]: its orders, already legal.
 * Returns { unit, results, dislodged: [{ at, seat, from }], standoff: [province], moved: [{ at, to, seat, was }] }:
 * results has one entry per unit, in province order; standoff lists the provinces left empty where moves stood off.
 */
export function adjudicate(map, unit, sheets) {
  const n = map.n, at = Array(n).fill(null), orders = [];
  for (let i = 0; i < n; i++) {
    if (unit[i] < 0) continue;
    const s = unit[i], o = (sheets[s] || []).find((x) => x.at === i && (x.kind === "hold" || x.kind === "move" || x.kind === "support"));
    const r = o ? { ...o, of: s } : { at: i, kind: "hold", of: s, implicit: true };
    orders.push(r);
    at[i] = r;
  }
  const moves = orders.filter((o) => o.kind === "move"), into = Array.from({ length: n }, () => []);
  for (const m of moves) into[m.to].push(m);
  // a support is for something only when the unit it names does just that: holds (or supports), or makes that move
  for (const s of orders) {
    if (s.kind !== "support") continue;
    const t = at[s.from];
    s.seat = t ? t.of : -1;
    s.valid = !!t && (s.from === s.to ? t.kind !== "move" : t.kind === "move" && t.to === s.to);
  }
  const opposite = (m) => { const o = at[m.to]; return o && o.kind === "move" && o.to === m.at ? o : null; };
  const helpOf = (m) => orders.filter((s) => s.kind === "support" && s.valid && s.from === m.at && s.to === m.to);
  const holdHelp = (p) => orders.filter((s) => s.kind === "support" && s.valid && s.from === p && s.to === p);

  const state = new Map(), result = new Map(), deps = [];
  const counted = (list, not = -1) => list.filter((s) => s.of !== not && ok(s)).length;
  const holdStrength = (p) => { const o = at[p]; if (!o) return 0; if (o.kind === "move") return ok(o) ? 0 : 1; return 1 + counted(holdHelp(p)); };
  function attackStrength(m) {
    const d = at[m.to];
    if (!d || (d.kind === "move" && d.to !== m.at && ok(d))) return 1 + counted(helpOf(m));
    if (d.of === m.of) return 0; // never against your own unit
    return 1 + counted(helpOf(m), d.of); // nor with the help of the power being dislodged
  }
  const defendStrength = (o) => 1 + counted(helpOf(o));
  const preventStrength = (o) => { const r = opposite(o); return r && ok(r) ? 0 : 1 + counted(helpOf(o)); };
  function judgeMove(m) {
    const power = attackStrength(m), r = opposite(m);
    if (r ? power <= defendStrength(r) : power <= holdStrength(m.to)) return false;
    return into[m.to].every((o) => o === m || power > preventStrength(o));
  }
  function judgeSupport(s) {
    for (const m of into[s.at]) {
      if (m.of === s.of) continue;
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
    // both answers hold: on land this is a ring of moves, which goes round; anything else stays put
    const ring = deps.splice(old);
    if (!ring.includes(o)) ring.push(o);
    const round = ring.every((d) => d.kind === "move");
    for (const d of ring) { state.set(d, DONE); result.set(d, round); }
    return ok(o);
  }
  for (const o of orders) if (o.kind !== "hold") ok(o);

  // the board after: movers leave, the dislodged are taken off, movers arrive
  const next = unit.slice(), dislodged = [], moved = [];
  for (const m of moves) if (ok(m)) next[m.at] = -1;
  for (const o of orders) {
    if (o.kind === "move" && ok(o)) continue;
    const win = into[o.at].find((m) => ok(m));
    if (!win) continue;
    o.lost = true; o.with = win.of; o.by = win.at;
    dislodged.push({ at: o.at, seat: o.of, from: win.at });
  }
  for (const m of moves) if (ok(m)) { const was = unit[m.to] >= 0 && !(at[m.to].kind === "move" && ok(at[m.to])) ? unit[m.to] : -1; next[m.to] = m.of; moved.push({ at: m.at, to: m.to, seat: m.of, was }); }
  const standoff = [];
  for (let p = 0; p < n; p++) if (next[p] < 0 && into[p].length && !into[p].some((m) => ok(m))) standoff.push(p);

  // one reason for every order
  for (const o of orders) {
    if (o.kind === "move") {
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
    } else {
      const foes = into[o.at].filter((m) => m.of !== o.of);
      o.code = o.lost ? "dislodged" : foes.length ? "stood" : "held";
      if (foes.length) { o.power = Math.max(...foes.map(attackStrength)); o.against = holdStrength(o.at); }
    }
  }
  for (const o of orders) { delete o.valid; for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k]; }
  return { unit: next, results: orders, dislodged, standoff, moved };
}

/** Where a dislodged unit may retreat: an empty neighbour, not where its attacker came from, nor where moves stood off. */
export const retreatsOf = (map, unit, d, standoff) => map.near[d.at].filter((j) => unit[j] < 0 && j !== d.from && !standoff.includes(j));
