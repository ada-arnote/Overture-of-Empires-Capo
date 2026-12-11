// SPDX-License-Identifier: AGPL-3.0-or-later
// Envoy Ensemble: three to five seats round an inner sea (Traditional also seven). Each season has three stages. Talk: each seat in turn may
// make promises, in the fixed forms of forms.js, to one seat or to everyone, and ask promises of a seat in return.
// Answers: a seat asked for something accepts or declines each bargain (accepted, both sides' promises stand;
// declined, neither does). Orders: every seat writes one order for each province it holds, in secret; when the last
// sheet is sealed, all are revealed and resolved at once (resolve.js), each order with its reason, and every promise
// in force is marked kept, broken or void in the ledger. Spring, autumn, then winter: ports grow, supply trims.
// Whole numbers only, no dice, no clock. The game records promises; it never enforces one.
//
// Talk: { do: "promise", form, to, at | a, b } and { do: "ask", form, to, at | a, b }, at most WORDS a season, then
// { do: "done" }. Answers: { do: "answer", from, yes }. Orders: one order a move ({ do: "order", at, kind, ... }), then
// { do: "done" } seals the sheet. In each stage the seat to act is the lowest one still in that has not finished.
// Unordered provinces hold.
//   hold                      { kind: "hold" }
//   move n to a neighbour     { kind: "move", to, n }      leaving at least 1; port to port across the sea needs a transport
//   support a seat            { kind: "support", to, seat } its move into `to`, or its hold of `to` if it holds it
//   transport (ports only)    { kind: "transport", a, b }  carries a move between two ports, a < b
// Traditional, from rules 4 (ruling 177), is the land game of the classic shape, played on the same ring (units.js):
// one unit a province, every unit equal, strength only from support. Each march has four supply cities: its three
// ports and its home; the home, the middle port and the port before it are home cities, where its units start (armies
// in the home and the port before it, a fleet in the middle port), and the port after it is neutral. Orders: hold,
// move, support, and for a fleet at sea, convoy.
// The sea (rules 6; waters.js, fleets.js): each march faces a bay, which touches its ports, the bays either side and
// the Deep Water in the middle. Armies keep to land; fleets go between a port and its bays, along a coast between
// ports that share a bay, and from water to water. The first port of each march is a headland on two bays, and a
// fleet there is on one coast, the one it came by. An army may move port to port across water when fleets at sea,
// each ordered { kind: "convoy", from, to }, link the two; a fleet dislodged on the way, the army stays.
// A home port may build a fleet as well as an army ({ kind: "build", fleet: true, coast } on a headland).
// Rules 7 (ruling 198), Traditional: seven nations play a wider world (world.js): 34 supply cities, 22 of them home
// cities (three each, four for one nation, which also starts a second fleet), a win at 18. The Deep Water there reaches
// every headland between its two bays, so a fleet sailing from the Deep onto one names its coast:
//   { do: "order", at, kind: "move", to, coast } (and a retreat likewise), wherever it could land on either.
// Letters: free text between players, { do: "letter", to, text } (to -1: everyone), up to LETTERS a season of LETTER
// characters, sent in the talk without ending it; lettersFor(p, s) is what a seat may read. Bots never read them and
// the ledger never marks them. A disband in civil disorder takes the unit farthest from home, then a fleet, then by name.
// Moves that stand off stay; a dislodged unit retreats or disbands in its own step, the retreats:
//   retreat  { do: "order", at, kind: "retreat", to }   to an empty neighbour, not whence the attack came, nor a stand-off
//   disband  { do: "order", at, kind: "disband" }       (and any unit with no retreat ordered, or two retreating to one place)
// Supply cities change hands only after autumn (and its retreats): each goes to whoever has a unit in it. Then winter,
// the adjustments: each nation builds (in its own free home cities) or disbands until its units match its centres:
//   build    { do: "order", at, kind: "build" }    disband { do: "order", at, kind: "disband" }
// Builds may be left unused; disbands not ordered are made for you, the units farthest from home first.
// To win (rules 5, ruling 194): hold more than half the supply cities after a winter's count; the first to do so wins
// alone, as does the last nation still in. There is no limit of years and no win for merely leading. A table may set
// a house limit of years: when it runs
// out, the most supply cities wins, ties shared. A nation with no units and no supply cities is out.
// A draw: { do: "draw" } on the sheet, in secret. When every nation still in has written one, the game ends before the
// orders are read, shared by all of them; otherwise only how many asked is told.
// The press option: "full" (talk and bargains), "public" (pledges to everyone only, no asks), "none" (no talk at all).
// Capo: points at each winter (1 a port; in each land, 3 for the most provinces and 1 for the next); the most after
// the last winter wins; ties go to more ports, then fewer promises broken, then more provinces, then more strength.
import { CAST, FORMS, judge } from "./forms.js";
import { bySea, mapOf } from "./map.js";
import { resolve } from "./resolve.js";
import { adjudicate, retreatsOf } from "./units.js";
import { adjudicate as adjudicateSea, retreatsOf as retreatsAtSea } from "./fleets.js";
import { coastsTo, linksOf, seaPath, stepsOf, watersAt, watersOf } from "./waters.js";
import { WORLD, worldOf } from "./world.js";

export { mapOf, bySea } from "./map.js";
export const VERSION = "7";
export const NONE = -1;
export const YEARS = { classic: 0, ours: 4 }; // 0: no limit (Traditional plays until a majority or an agreed draw)
export const HALVES = ["Spring", "Autumn"];
export const KINDS = ["hold", "move", "support", "transport"];
export const STAGES = ["talk", "answer", "write", "retreat", "adjust"];
export const PRESS = ["full", "public", "none"];
export const WORDS = 6; // promises and asks one seat may make in a season
export const LETTERS = 6, LETTER = 280; // letters one seat may write in a season, and the most characters in one

export const boardOf = (p) => (p.world ? worldOf() : p.sea ? watersOf(p.seats) : mapOf(p.seats));
export const nameOf = (p, i) => boardOf(p).names[i];
/** The provinces a seat holds: with the land game, where its units stand. */
export const mineOf = (p, s) => p.owner.flatMap((o, i) => (o === s ? [i] : []));
/** Ports held; with the land game, supply cities held. */
export const portsOf = (p, s) => (p.units ? p.centre.reduce((n, o) => n + (o === s ? 1 : 0), 0) : p.owner.reduce((n, o, i) => n + (o === s && boardOf(p).port[i] ? 1 : 0), 0));
export const strengthOf = (p, s) => p.owner.reduce((n, o, i) => n + (o === s ? p.str[i] : 0), 0);
/** Still in: holds land; with the land game, has a unit or a supply city. */
export const alive = (p, s) => p.owner.includes(s) || (!!p.units && p.centre.includes(s));
/** Supply: what a seat may keep through winter. 1 for each province, 2 more for each port; with the land game, one unit a centre. */
export const supplyOf = (p, s) => (p.units ? portsOf(p, s) : mineOf(p, s).length + 2 * portsOf(p, s));
/** What is counted to win: ports, or with the land game supply cities; and how many there are. */
export const centresIn = (p) => (p.units ? boardOf(p).centres ?? CENTRES * p.seats : boardOf(p).ports);
export const toWin = (p) => Math.floor(centresIn(p) / 2) + 1;
// the land game's centres, by place in each march of 8 (map.js PLAN): ports 0, 1, 2 and the home, 4
export const CENTRES = 4, HOMES = [4, 1, 0], NEUTRAL = 2;
/** Is a province a supply city in the land game? */
export const isCentre = (b, i) => (b.centre ? !!b.centre[i] : !b.sea?.[i] && (b.port[i] || i % 8 === 4));
/** Whose home city a province is, or -1. Give the board where i may be water. */
export const homeOf = (i, b) => (b?.home ? b.home[i] ?? NONE : HOMES.includes(i % 8) && !b?.sea?.[i] ? Math.floor(i / 8) : NONE);
/** A seat's home cities it still owns and that stand empty: where it may build. */
export const freeHomes = (p, s) => { const b = boardOf(p); return p.centre.flatMap((o, i) => (o === s && homeOf(i, b) === s && p.owner[i] < 0 ? [i] : [])); };
/** The units a seat lost this season that may retreat, and where each may go. */
export const retreatsFor = (p, s) => p.dislodged.filter((d) => d.seat === s).map((d) => ({ ...d, to: p.sea ? [...new Set(retreatsAtSea(boardOf(p), p.owner, d, p.standoff).map((x) => x.to))] : retreatsOf(boardOf(p), p.owner, d, p.standoff) }));
/** The retreat orders open to a dislodged unit d (from retreatsFor): one a place, or one a coast where it may land on either. */
export const retreatOrders = (p, d) => d.to.flatMap((to) => { const c = p.sea ? coastsTo(boardOf(p), d.at, d.fleet, d.coast, to) : []; return c.length ? c.map((coast) => ({ at: d.at, kind: "retreat", to, coast })) : [{ at: d.at, kind: "retreat", to }]; });
/** Is the letter-for-letter order o (with do) one of the list? */
const sameOrder = (x, o) => { const k = Object.keys(o).filter((q) => q !== "do"); return k.length === Object.keys(x).length && k.every((q) => x[q] === o[q]); };
/** Is the unit at i a fleet? */
export const isFleet = (p, i) => !!p.fleet?.[i];
export const seasonText = (p) => `${HALVES[p.half]}, year ${p.year}${p.years ? ` of ${p.years}` : ""}`;
/** Has every nation still in written a draw on its sheet this season? */
export const drawAgreed = (p) => !!p.vote && Array.from({ length: p.seats }, (_, s) => s).every((s) => !alive(p, s) || p.vote[s]);
/** The ledger as one seat may see it: public pledges, and private promises it made or was made. */
export const ledgerFor = (p, s) => p.ledger.filter((e) => e.to < 0 || e.by === s || e.to === s);
/** The letters one seat may read: those to everyone, and those it wrote or was sent (rules 7). */
export const lettersFor = (p, s) => (p.letters || []).filter((e) => e.to < 0 || e.by === s || e.to === s);
/** A seat's word: the promises it broke, counted against it (0 or less); a promise kept adds nothing, so pledging what one does anyway buys no tie-break. */
export const wordOf = (p, s) => p.ledger.reduce((n, e) => n - (e.by === s && e.mark === "broken" ? 1 : 0), 0);

// the ledger only grows, by a new list each season, so it is shared between copies and never changed in place
const copy = (p) => ({ ...p, owner: [...p.owner], str: [...p.str], orders: p.orders.map((l) => l.map((o) => ({ ...o }))), done: [...p.done], points: p.points && [...p.points], talk: p.talk.map((l) => l.map((w) => ({ ...w }))), replies: p.replies.map((r) => ({ ...r })), pledges: p.pledges.map((f) => ({ ...f })), ...(p.units ? { centre: [...p.centre], dislodged: p.dislodged.map((d) => ({ ...d })), standoff: [...p.standoff], need: p.need && [...p.need], gone: [...p.gone], vote: [...p.vote] } : {}), ...(p.sea ? { fleet: [...p.fleet], coast: [...p.coast] } : {}) });
const next = (p) => { for (let s = 0; s < p.seats; s++) if (!p.done[s]) return s; return NONE; };
const isInt = (v) => Number.isSafeInteger(v);

/** Every order one province may be given now, by the seat that holds it. */
export function ordersAt(p, at) {
  const b = boardOf(p), s = p.owner[at], out = [{ at, kind: "hold" }], str = p.str[at];
  if (s < 0) return [];
  if (p.sea) return seaOrdersAt(p, at);
  if (p.units) {
    for (const to of b.near[at]) out.push({ at, kind: "move", to });
    for (const to of b.near[at]) {
      if (p.owner[to] >= 0) out.push({ at, kind: "support", from: to, to });
      for (const from of b.near[to]) if (from !== at && p.owner[from] >= 0) out.push({ at, kind: "support", from, to });
    }
    return out;
  }
  for (let to = 0; to < b.n; to++) {
    if (!(b.near[at].includes(to) || bySea(b, at, to))) continue;
    for (let n = 1; n < str; n++) out.push({ at, kind: "move", to, n });
  }
  for (const to of b.near[at]) for (let k = 0; k < p.seats; k++) if (alive(p, k)) out.push({ at, kind: "support", to, seat: k });
  if (b.port[at]) for (let a = 0; a < b.n; a++) for (let c = a + 1; c < b.n; c++) if (bySea(b, a, c)) out.push({ at, kind: "transport", a, b: c });
  return out;
}

/** A quick yes or no for one order, the same answer the full list gives. */
export function orderOk(p, o) {
  if (p.units) return unitOk(p, o);
  const b = boardOf(p), s = p.seat, keys = Object.keys(o).sort().join();
  if (!o || p.stage !== "write" || !isInt(o.at) || o.at < 0 || o.at >= b.n || p.owner[o.at] !== s || p.orders[s].some((x) => x.at === o.at)) return false;
  if (o.kind === "hold") return keys === "at,do,kind";
  if (o.kind === "move") return keys === "at,do,kind,n,to" && isInt(o.to) && isInt(o.n) && o.n >= 1 && o.n < p.str[o.at] && o.to >= 0 && o.to < b.n && (b.near[o.at].includes(o.to) || bySea(b, o.at, o.to));
  if (o.kind === "support") return keys === "at,do,kind,seat,to" && isInt(o.to) && isInt(o.seat) && b.near[o.at].includes(o.to) && o.seat >= 0 && o.seat < p.seats && alive(p, o.seat);
  if (o.kind === "transport") return keys === "a,at,b,do,kind" && b.port[o.at] && isInt(o.a) && isInt(o.b) && o.a < o.b && o.a >= 0 && o.b < b.n && bySea(b, o.a, o.b);
  return false;
}

/** The land game's orders, in every stage that has them: the season's, the retreats and the builds. */
function unitOk(p, o) {
  const b = boardOf(p), s = p.seat, keys = Object.keys(o || {}).sort().join();
  if (!o || !isInt(o.at) || o.at < 0 || o.at >= b.n || p.orders[s].some((x) => x.at === o.at)) return false;
  if (p.stage === "write") {
    if (p.owner[o.at] !== s) return false;
    if (p.sea) return ["hold", "move", "support", "convoy"].includes(o.kind) && ordersAt(p, o.at).some((x) => sameOrder(x, o));
    if (o.kind === "hold") return keys === "at,do,kind";
    if (o.kind === "move") return keys === "at,do,kind,to" && isInt(o.to) && b.near[o.at].includes(o.to);
    if (o.kind === "support") return keys === "at,do,from,kind,to" && isInt(o.to) && isInt(o.from) && b.near[o.at].includes(o.to) && o.from >= 0 && o.from < b.n && p.owner[o.from] >= 0 && o.from !== o.at && (o.from === o.to || b.near[o.from].includes(o.to));
    return false;
  }
  if (p.stage === "retreat") {
    const d = retreatsFor(p, s).find((x) => x.at === o.at);
    if (!d) return false;
    if (o.kind === "disband") return keys === "at,do,kind";
    return o.kind === "retreat" && retreatOrders(p, d).some((x) => sameOrder(x, o));
  }
  if (p.stage === "adjust") {
    const need = p.need[s], made = p.orders[s].length;
    if (p.sea && o.kind === "build") return need > made && freeHomes(p, s).includes(o.at) && buildsAt(p, o.at).some((x) => Object.keys(x).sort().join() === keys.replace("do,", "") && x.coast === o.coast);
    if (keys !== "at,do,kind") return false;
    if (o.kind === "build") return need > made && freeHomes(p, s).includes(o.at);
    if (o.kind === "disband") return -need > made && p.owner[o.at] === s;
  }
  return false;
}
/** Every order seat s may still write in the land game's present stage. */
function unitMoves(p, s) {
  const written = new Set(p.orders[s].map((o) => o.at)), out = [];
  if (p.stage === "write") for (const at of mineOf(p, s)) { if (!written.has(at)) out.push(...ordersAt(p, at)); }
  else if (p.stage === "retreat") for (const d of retreatsFor(p, s)) { if (!written.has(d.at)) out.push({ at: d.at, kind: "disband" }, ...retreatOrders(p, d)); }
  else if (p.stage === "adjust") {
    const need = p.need[s], made = p.orders[s].length;
    if (need > made) for (const at of freeHomes(p, s)) if (!written.has(at)) out.push(...(p.sea ? buildsAt(p, at) : [{ at, kind: "build" }]));
    if (-need > made) for (const at of mineOf(p, s)) if (!written.has(at)) out.push({ at, kind: "disband" });
  }
  return out;
}

// ---- the sea (rules 6): armies and fleets, waters.js and fleets.js ----
/** Where an army at port a may go by convoy now: every other port, not beside it by land, joined to it through water held by fleets. */
function convoyedFrom(p, b, a) {
  if (p.owner[a] < 0 || p.fleet[a] || !b.port[a]) return [];
  const held = (z) => p.owner[z] >= 0 && !!p.fleet[z];
  return b.port.flatMap((q, c) => (q && c !== a && !b.near[a].includes(c) && seaPath(b, a, c, held) ? [c] : []));
}
/** Where the unit at i may move now: a step of its kind, or for an army in port, a crossing by convoy. */
const goesTo = (p, b, i) => [...stepsOf(b, i, !!p.fleet[i], p.coast[i]).map((x) => x.to), ...convoyedFrom(p, b, i)];
function seaOrdersAt(p, at) {
  const b = boardOf(p), out = [{ at, kind: "hold" }], goes = new Map(), reach = (i) => goes.get(i) || goes.set(i, goesTo(p, b, i)).get(i);
  for (const to of new Set(reach(at))) { const c = coastsTo(b, at, !!p.fleet[at], p.coast[at], to); if (c.length) for (const coast of c) out.push({ at, kind: "move", to, coast }); else out.push({ at, kind: "move", to }); }
  for (const to of new Set(stepsOf(b, at, !!p.fleet[at], p.coast[at]).map((x) => x.to))) {
    if (p.owner[to] >= 0) out.push({ at, kind: "support", from: to, to });
    for (let from = 0; from < b.n; from++) if (from !== at && from !== to && p.owner[from] >= 0 && reach(from).includes(to)) out.push({ at, kind: "support", from, to });
  }
  if (p.fleet[at] && b.sea[at]) { // a convoy: any army in port carried across water joined to this fleet's through fleets
    const seen = new Set([at]), list = [at];
    for (let k = 0; k < list.length; k++) for (const z of b.near[list[k]]) if (b.sea[z] && !seen.has(z) && p.owner[z] >= 0 && p.fleet[z]) { seen.add(z); list.push(z); }
    const touches = (i) => watersAt(b, i).some((z) => seen.has(z));
    for (let a = 0; a < b.provinces; a++) {
      if (p.owner[a] < 0 || p.fleet[a] || !b.port[a] || !touches(a)) continue;
      for (let c = 0; c < b.provinces; c++) if (c !== a && b.port[c] && !b.near[a].includes(c) && touches(c)) out.push({ at, kind: "convoy", from: a, to: c });
    }
  }
  return out;
}
/** The builds open in a free home city: an army; in a port, a fleet too, on either coast of a headland. */
export const buildsAt = (p, at) => {
  const b = boardOf(p), coasts = b.coasts[at];
  return [{ at, kind: "build" }, ...coasts.map((c) => (coasts.length > 1 ? { at, kind: "build", fleet: true, coast: c } : { at, kind: "build", fleet: true }))];
};

// ---- talk ----
const sorted = (set) => [...set].sort((x, y) => x - y);
const wordKey = (w) => `${w.form}/${w.at ?? ""}/${w.a ?? ""}/${w.b ?? ""}`;
const WORD_KEYS = { carry: "a,b,do,form,to", "no-strike": "do,form,to" };

/** Every promise seat `by` may make to `to` (a seat, or -1 for everyone) on this board, as { form, to, at | a, b }. */
export function formsOf(p, by, to) {
  const b = boardOf(p), mine = mineOf(p, by), out = [];
  if (!alive(p, by) || to === by || to < -1 || to >= p.seats || (to >= 0 && !alive(p, to))) return out;
  const near = new Set(mine.flatMap((i) => linksOf(b, i))), reach = new Set(near);
  if (!p.units) for (const i of mine) if (b.port[i]) for (let j = 0; j < b.n; j++) if (bySea(b, i, j)) reach.add(j);
  for (const at of sorted(reach)) if (p.owner[at] !== by) out.push({ form: "keep-out", to, at });
  if (to >= 0) {
    for (const at of sorted(near)) if (p.owner[at] !== by && p.owner[at] !== to && (!p.units || linksOf(b, at).some((j) => p.owner[j] === to))) out.push({ form: "back-move", to, at });
    for (const at of sorted(near)) if (p.owner[at] === to) out.push({ form: "back-hold", to, at });
  }
  for (const at of mine) out.push({ form: "stand", to, at });
  out.push({ form: "no-strike", to });
  if (to >= 0 && !p.units && mine.some((i) => b.port[i])) for (let a = 0; a < b.n; a++) for (let c = a + 1; c < b.n; c++) if (bySea(b, a, c) && (p.owner[a] === to || p.owner[c] === to)) out.push({ form: "carry", to, a, b: c });
  return out;
}

/** What seat s may still say this season: promises to a seat or to everyone, and asks of a seat. */
function wordsOf(p, s) {
  if (p.talk[s].length >= WORDS) return [];
  if (p.press === "public") return formsOf(p, s, -1).map((f) => ({ do: "promise", ...f })).filter((m) => !p.talk[s].some((w) => w.say === "promise" && w.to === -1 && wordKey(w) === wordKey(m)));
  const said = new Set(p.talk[s].map((w) => `${w.say}|${w.to}|${wordKey(w)}`)), out = [];
  for (let to = -1; to < p.seats; to++) {
    if (to === s || (to >= 0 && !alive(p, to))) continue;
    for (const f of formsOf(p, s, to)) out.push({ do: "promise", ...f });
    if (to >= 0) for (const f of formsOf(p, to, s)) out.push({ do: "ask", ...f, to });
  }
  return out.filter((m) => !said.has(`${m.do}|${m.to}|${wordKey(m)}`));
}

function wordOk(p, m) {
  const s = p.seat, keys = Object.keys(m).sort().join();
  if (p.stage !== "talk" || p.talk[s].length >= WORDS || !isInt(m.to) || keys !== (WORD_KEYS[m.form] || "at,do,form,to") || !Object.hasOwn(FORMS, m.form)) return false;
  if (m.do === "ask" && (m.to < 0 || m.to === s)) return false;
  if (p.press === "public" && (m.do !== "promise" || m.to !== -1)) return false;
  if (p.talk[s].some((w) => w.say === m.do && w.to === m.to && wordKey(w) === wordKey(m))) return false;
  const list = m.do === "ask" ? formsOf(p, m.to, s) : formsOf(p, s, m.to);
  return list.some((f) => wordKey(f) === wordKey(m));
}

/**
 * A letter (rules 7): free text from the seat in turn to one seat, or to everyone (-1), in the talk; with the press
 * option "public", to everyone only. At most LETTERS a season, of 1 to LETTER characters. Letters bind no one: they
 * never enter the ledger, and the bots neither write nor read them (the page offers them between players).
 */
function letterOk(p, m) {
  const s = p.seat;
  if (!p.letters || p.stage !== "talk" || Object.keys(m).sort().join() !== "do,text,to" || typeof m.text !== "string" || !isInt(m.to)) return false;
  const text = m.text.trim();
  if (!text || text.length > LETTER || m.to === s || m.to < -1 || m.to >= p.seats || (m.to >= 0 && !alive(p, m.to))) return false;
  if (p.press === "public" && m.to !== -1) return false;
  return p.letters.filter((e) => e.by === s && e.year === p.year && e.half === p.half).length < LETTERS;
}

/** The seats whose bargains seat t has still to answer: each asked t for something this season. */
export function pending(p, t) {
  const out = [];
  for (let s = 0; s < p.seats; s++) if (s !== t && p.talk[s].some((w) => w.say === "ask" && w.to === t) && !p.replies.some((r) => r.from === s && r.to === t)) out.push(s);
  return out;
}

/** A bargain s offered t: what s promises t and what s asks of t. */
export function offerOf(p, s, t) {
  const words = p.talk[s].filter((w) => w.to === t), strip = ({ say: _, ...w }) => w;
  return { give: words.filter((w) => w.say === "promise").map(strip), ask: words.filter((w) => w.say === "ask").map(strip) };
}

/** The talk is over: the bargains answered become the promises in force this season. */
function settle(p, events) {
  const out = [];
  for (let s = 0; s < p.seats; s++) for (let t = -1; t < p.seats; t++) {
    if (t === s) continue;
    const { give, ask } = offerOf(p, s, t), yes = !ask.length || p.replies.some((r) => r.from === s && r.to === t && r.yes);
    if (!yes) continue;
    for (const w of [...give.map((w) => ({ ...w, by: s, to: t })), ...ask.map((w) => ({ ...w, by: t, to: s }))]) if (!out.some((f) => f.by === w.by && f.to === w.to && wordKey(f) === wordKey(w))) out.push(w); // the same promise twice is one promise
  }
  p.pledges = out;
  events.push({ kind: "talked", open: out.filter((f) => f.to < 0).length, closed: out.filter((f) => f.to >= 0).length });
  toWrite(p, events);
}

/** The orders: every seat still in writes, but a nation with no units has nothing to write. */
function toWrite(p, events) {
  p.stage = "write";
  p.done = Array.from({ length: p.seats }, (_, s) => !alive(p, s)); // a nation with centres but no units still writes: it may agree a draw
  if (p.units) p.vote = p.vote.map(() => false);
  p.seat = next(p);
  if (p.seat === NONE) season(p, events);
}

/** A new season: the talk, or with no press straight to the orders. */
function openSeason(p, events) {
  p.orders = p.orders.map(() => []);
  Object.assign(p, { talk: p.talk.map(() => []), replies: [], pledges: [] });
  if (p.press === "none") { toWrite(p, events); return; }
  p.stage = "talk";
  p.done = Array.from({ length: p.seats }, (_, s) => !alive(p, s));
  p.seat = next(p);
}

function toAnswers(p, events) {
  p.stage = "answer";
  p.done = Array.from({ length: p.seats }, (_, s) => !alive(p, s) || !pending(p, s).length);
  p.seat = next(p);
  if (p.seat === NONE) settle(p, events);
}

/** Winter: each port held grows 1 there; then strength past supply is lost from the strongest provinces, never below 1
 * (of equal ones, the first counting round the sea from the seat's own march). */
function winter(p, events) {
  const b = boardOf(p);
  for (let s = 0; s < p.seats; s++) {
    if (!alive(p, s)) continue;
    let grew = 0, lost = 0;
    for (let i = 0; i < b.n; i++) if (p.owner[i] === s && b.port[i]) { p.str[i]++; grew++; }
    const cap = supplyOf(p, s);
    for (let over = strengthOf(p, s) - cap; over > 0; over--) {
      let top = -1;
      for (let k = 0; k < b.n; k++) { const i = (k + 8 * s) % b.n; if (p.owner[i] === s && p.str[i] > 1 && (top < 0 || p.str[i] > p.str[top])) top = i; } // counted from the seat's own march, so ties fall alike for every seat
      if (top < 0) break;
      p.str[top]--;
      lost++;
    }
    events.push({ kind: "winter", seat: s, grew, lost, supply: cap });
  }
  if (p.points) {
    const got = Array(p.seats).fill(0);
    for (let s = 0; s < p.seats; s++) got[s] = portsOf(p, s);
    for (let k = 0; k < b.lands.length; k++) {
      const held = Array(p.seats).fill(0);
      p.owner.forEach((o, i) => { if (o >= 0 && b.land[i] === k) held[o]++; });
      const ranks = [...new Set(held.filter((v) => v > 0))].sort((x, y) => y - x);
      const first = held.flatMap((v, s) => (v > 0 && v === ranks[0] ? [s] : []));
      if (first.length === 1) {
        got[first[0]] += 3;
        if (ranks[1]) { const second = held.flatMap((v, s) => (v === ranks[1] ? [s] : [])); if (second.length === 1) got[second[0]] += 1; }
      } else for (const s of first) got[s] += 1; // a tie for the most: each scores as the next
    }
    for (let s = 0; s < p.seats; s++) if (alive(p, s)) { p.points[s] += got[s]; events.push({ kind: "score", seat: s, n: got[s], all: p.points[s] }); }
  }
}

/** The most of a figure, and who has it. */
const most = (p, f) => { const v = Array.from({ length: p.seats }, (_, s) => (alive(p, s) ? f(s) : -1)), top = Math.max(...v); return v.flatMap((x, s) => (x === top ? [s] : [])); };

function ending(p, winterNow) {
  const left = Array.from({ length: p.seats }, (_, s) => s).filter((s) => alive(p, s));
  if (left.length === 1) return { winners: left, why: p.units ? "is the last nation standing" : "is the last one holding land" };
  if (!winterNow) return null;
  if (p.style === "classic") { // a majority of the supply cities, the only way to win; or a house limit of years, if one was set
    const big = left.find((s) => portsOf(p, s) >= toWin(p));
    if (big !== undefined) return { winners: [big], why: `held ${portsOf(p, big)} of the ${centresIn(p)} supply cities at a winter` };
    if (p.years && p.year >= p.years) return { winners: most(p, (s) => portsOf(p, s)), why: "held the most supply cities when the years ran out" };
    return null;
  }
  if (p.year < p.years) return null;
  // ties: more ports, then fewer promises broken, then more provinces, then more strength
  let best = most(p, (s) => p.points[s]), why = "scored the most points";
  for (const [f, said] of [[(s) => portsOf(p, s), "scored the most points, and held more ports"], [(s) => wordOf(p, s), "scored the most points, and broke fewer promises"], [(s) => mineOf(p, s).length, "scored the most points, and held more provinces"], [(s) => strengthOf(p, s), "scored the most points, and had more strength"]]) {
    if (best.length < 2) break;
    const top = Math.max(...best.map(f)), fewer = best.filter((s) => f(s) === top);
    if (fewer.length < best.length) { best = fewer; why = said; }
  }
  return { winners: best, why: best.length > 1 ? "share the most points, ports, word, provinces and strength" : why };
}

/** All sheets are in: reveal them, then winter after autumn, then the next season. */
function season(p, events) {
  if (p.units) { unitSeason(p, events); return; }
  const b = boardOf(p), r = resolve(b, p.owner, p.str, p.orders);
  events.push({ kind: "reveal", year: p.year, half: p.half });
  for (const x of r.results) events.push({ kind: "order", seat: x.of, r: x });
  for (const t of r.takes) events.push({ kind: "take", ...t });
  const marks = p.pledges.map((f) => ({ year: p.year, half: p.half, ...f, mark: judge(f, r.results, p.owner) }));
  for (const e of marks) events.push({ kind: "promise", ...e });
  p.ledger = [...p.ledger, ...marks];
  const was = Array.from({ length: p.seats }, (_, s) => alive(p, s));
  p.owner = r.owner;
  p.str = r.str;
  const winterNow = p.half === 1;
  if (winterNow) winter(p, events);
  for (let s = 0; s < p.seats; s++) if (was[s] && !alive(p, s)) events.push({ kind: "out", seat: s });
  p.over = ending(p, winterNow);
  if (p.over) { Object.assign(p, { seat: NONE, orders: p.orders.map(() => []), talk: p.talk.map(() => []), replies: [], pledges: [] }); return; }
  if (winterNow) { p.year++; p.half = 0; } else p.half = 1;
  p.round++;
  openSeason(p, events);
}

// ---- the land game: the reveal, the retreats, the supply cities after autumn, the builds ----
const finish = (p) => Object.assign(p, { seat: NONE, orders: p.orders.map(() => []), talk: p.talk.map(() => []), replies: [], pledges: [], dislodged: [], standoff: [], need: null });

function unitSeason(p, events) {
  if (drawAgreed(p)) { // every nation still in wrote a draw: the game ends before the orders are read
    const left = Array.from({ length: p.seats }, (_, s) => s).filter((s) => alive(p, s));
    events.push({ kind: "draw", seats: left });
    p.over = { winners: left, why: "agreed a draw", draw: true };
    finish(p);
    return;
  }
  const votes = p.vote.filter(Boolean).length;
  if (votes) events.push({ kind: "draw-votes", n: votes }); // how many asked for a draw, never who
  const b = boardOf(p), r = p.sea ? adjudicateSea(b, p.owner, p.fleet, p.coast, p.orders) : adjudicate(b, p.owner, p.orders);
  events.push({ kind: "reveal", year: p.year, half: p.half });
  for (const x of r.results) events.push({ kind: "order", seat: x.of, r: x });
  for (const m of r.moved) events.push({ kind: "take", ...m });
  for (const d of r.dislodged) events.push({ kind: "dislodged", ...d });
  const marks = p.pledges.map((f) => ({ year: p.year, half: p.half, ...f, mark: judge(f, r.results, p.owner) }));
  for (const e of marks) events.push({ kind: "promise", ...e });
  p.ledger = [...p.ledger, ...marks];
  p.owner = r.unit;
  if (p.sea) { p.fleet = r.fleet; p.coast = r.coast; }
  p.str = r.unit.map((o) => (o >= 0 ? 1 : 0));
  p.dislodged = r.dislodged;
  p.standoff = r.standoff;
  p.orders = p.orders.map(() => []);
  p.pledges = [];
  const waits = (s) => retreatsFor(p, s).some((d) => d.to.length);
  if (p.dislodged.length) {
    events.push({ kind: "retreats", n: p.dislodged.length });
    p.stage = "retreat";
    p.done = Array.from({ length: p.seats }, (_, s) => !waits(s));
    p.seat = next(p);
    if (p.seat !== NONE) return;
    retreated(p, events);
    return;
  }
  afterMoves(p, events);
}

/** The retreats are written: each goes where it was sent, unless two go to one place; the rest disband. */
function retreated(p, events) {
  const b = boardOf(p), sent = p.dislodged.map((d) => { const o = p.orders[d.seat].find((x) => x.at === d.at); return o?.kind === "retreat" ? o.to : NONE; });
  p.dislodged.forEach((d, k) => {
    const to = sent[k], open = p.sea ? retreatsAtSea(b, p.owner, d, p.standoff) : retreatsOf(b, p.owner, d, p.standoff);
    if (to >= 0 && sent.filter((x) => x === to).length === 1) { p.owner[to] = d.seat; p.str[to] = 1; if (p.sea) { p.fleet[to] = d.fleet; p.coast[to] = p.orders[d.seat].find((x) => x.at === d.at)?.coast ?? open.find((x) => x.to === to)?.coast ?? -1; } events.push({ kind: "retreat", seat: d.seat, at: d.at, to }); return; }
    const o = p.orders[d.seat].find((x) => x.at === d.at);
    events.push({ kind: "disband", seat: d.seat, at: d.at, why: to >= 0 ? "clash" : o ? "ordered" : open.length ? "unordered" : "nowhere" });
  });
  p.dislodged = [];
  p.standoff = [];
  p.orders = p.orders.map(() => []);
  afterMoves(p, events);
}

/** After the moves (and any retreats): after autumn, the supply cities change hands and winter's builds follow. */
function afterMoves(p, events) {
  const b = boardOf(p), winterNow = p.half === 1;
  if (winterNow) {
    let moved = 0;
    for (let i = 0; i < b.n; i++) if (isCentre(b, i) && p.owner[i] >= 0 && p.centre[i] !== p.owner[i]) { events.push({ kind: "centre", at: i, seat: p.owner[i], was: p.centre[i] }); p.centre[i] = p.owner[i]; moved++; }
    p.still = moved ? 0 : (p.still || 0) + 1; // winters in a row with no supply city changing hands
  }
  for (let s = 0; s < p.seats; s++) if (!alive(p, s) && !p.gone.includes(s)) { p.gone = [...p.gone, s]; events.push({ kind: "out", seat: s }); }
  p.over = ending(p, winterNow);
  if (p.over) { finish(p); return; }
  if (!winterNow) { p.half = 1; p.round++; openSeason(p, events); return; }
  p.need = Array.from({ length: p.seats }, (_, s) => (alive(p, s) ? portsOf(p, s) - mineOf(p, s).length : 0));
  const acts = (s) => p.need[s] < 0 || (p.need[s] > 0 && freeHomes(p, s).length > 0);
  for (let s = 0; s < p.seats; s++) if (p.need[s]) events.push({ kind: "winter", seat: s, need: p.need[s], supply: portsOf(p, s), free: freeHomes(p, s).length });
  p.stage = "adjust";
  p.done = Array.from({ length: p.seats }, (_, s) => !acts(s));
  p.seat = next(p);
  if (p.seat === NONE) adjusted(p, events);
}

/** How far a province is from a seat's nearest home city, in steps over land. */
function fromHome(b, s, i) {
  const d = Array(b.n).fill(-1), list = b.home ? b.home.flatMap((o, h) => (o === s ? [h] : [])) : HOMES.map((k) => 8 * s + k);
  for (const h of list) d[h] = 0;
  const by = (j) => linksOf(b, j); // with the sea, water counts as a step from its shores
  for (let k = 0; k < list.length; k++) for (const j of by(list[k])) if (d[j] < 0) { d[j] = d[list[k]] + 1; list.push(j); }
  return d[i];
}
/**
 * The unit a nation disbands when it does not choose: the farthest from its home cities, counting steps through any
 * province, land or water. Of equal ones, from rules 7, a fleet before an army, then the first by name in the
 * alphabet (as the classic rules have it); before, the first counting from its own march.
 */
export function farthest(p, s) {
  const b = boardOf(p), far = (i) => fromHome(b, s, i), fleet = (i) => (isFleet(p, i) ? 1 : 0);
  const before = (i, j) => far(i) !== far(j) ? far(i) > far(j) : fleet(i) !== fleet(j) ? fleet(i) > fleet(j) : b.names[i] < b.names[j];
  let best = NONE;
  for (let i = 0; i < b.n; i++) if (p.owner[i] === s && (best < 0 || before(i, best))) best = i;
  return best;
}

/** The adjustments are written: builds and disbands made, any disbands still owed made for the nation; then spring. */
function adjusted(p, events) {
  const b = boardOf(p);
  for (let s = 0; s < p.seats; s++) {
    for (const o of p.orders[s]) {
      if (o.kind === "build") { p.owner[o.at] = s; p.str[o.at] = 1; if (p.sea) { p.fleet[o.at] = o.fleet ? 1 : 0; p.coast[o.at] = o.coast ?? (o.fleet && b.coasts[o.at].length > 1 ? b.coasts[o.at][0] : -1); } events.push({ kind: "build", seat: s, at: o.at, ...(o.fleet ? { fleet: true } : {}) }); } else { p.owner[o.at] = NONE; p.str[o.at] = 0; if (p.sea) { p.fleet[o.at] = 0; p.coast[o.at] = NONE; } events.push({ kind: "disband", seat: s, at: o.at, why: "ordered" }); }
    }
    for (let owe = -p.need[s] - p.orders[s].length; owe > 0; owe--) { const at = farthest(p, s); if (at < 0) break; p.owner[at] = NONE; p.str[at] = 0; if (p.sea) { p.fleet[at] = 0; p.coast[at] = NONE; } events.push({ kind: "disband", seat: s, at, why: "owed" }); }
  }
  p.need = null;
  p.year++; p.half = 0; p.round++;
  openSeason(p, events);
}

/** Each seat's character, drawn without repeats; past six seats (seven), a second deal for the rest. */
function castOf(dice, seats) {
  const deal = dice.shuffle(CAST.map((_, i) => i)).slice(0, seats);
  if (seats > CAST.length) deal.push(...dice.shuffle(CAST.map((_, i) => i)).slice(0, seats - CAST.length));
  return deal;
}

export const margins = {
  id: "margins", version: VERSION,
  options: { style: { values: ["classic", "ours"], normal: "classic" }, seats: { values: [3, 4, 5, 7], normal: 4 }, years: { values: [0, 2, 3, 4, 6, 8], normal: 0 }, press: { values: PRESS, normal: "full" } },

  setup(o, dice) {
    // key: drawn from the seed, for the bots' own choices; the land and the starts are the same in every game
    // cast: each seat's character, for a bot that sits there (forms.js CAST), drawn without repeats
    if (o.seats > 5 && o.style !== "classic") throw new RangeError("Capo is for three to five nations; seven play only the Traditional rules");
    const b = o.style === "classic" ? (o.seats === WORLD ? worldOf() : watersOf(o.seats)) : mapOf(o.seats), p = { key: dice.below(0x40000000), cast: castOf(dice, o.seats), style: o.style, classic: o.style === "classic", seats: o.seats, years: o.years || YEARS[o.style], year: 1, half: 0, round: 1, owner: Array(b.n).fill(NONE), str: Array(b.n).fill(0), orders: Array.from({ length: o.seats }, () => []), done: Array(o.seats).fill(false), seat: 0, points: o.style === "ours" ? Array(o.seats).fill(0) : null, over: null, stage: "talk", talk: Array.from({ length: o.seats }, () => []), replies: [], pledges: [], ledger: [] };
    p.press = o.press;
    if (o.style === "classic") {
      // the land game: a unit on each home city; every port and every home a supply city, the homes' owned from the start
      // from rules 6, with the sea: an army in the home and the headland, a fleet in the middle port
      // from rules 7, seven nations play the world of world.js, and players may write letters (free text) to each other
      if (o.seats === WORLD) p.world = true;
      Object.assign(p, { letters: [], units: true, sea: true, centre: Array(b.n).fill(NONE), dislodged: [], standoff: [], need: null, gone: [], vote: Array(o.seats).fill(false), still: 0, fleet: Array(b.n).fill(0), coast: Array(b.n).fill(NONE) });
      for (let i = 0; i < b.n; i++) if (homeOf(i, b) >= 0) { p.centre[i] = homeOf(i, b); p.owner[i] = homeOf(i, b); p.str[i] = 1; p.fleet[i] = (b.fleetStart ? b.fleetStart[i] : i % 8 === 1) ? 1 : 0; }
    } else b.starts.forEach((list, s) => { for (const [at, n] of list) { p.owner[at] = s; p.str[at] = n; } });
    if (p.press === "none") toWrite(p, []);
    return p;
  },
  turn: (p) => (p.over ? null : p.seat),
  moves(p) {
    if (p.over) return [];
    if (p.stage === "talk") return [{ do: "done" }, ...wordsOf(p, p.seat)];
    if (p.stage === "answer") return pending(p, p.seat).flatMap((from) => [{ do: "answer", from, yes: true }, { do: "answer", from, yes: false }]);
    if (p.units) return [{ do: "done" }, ...(p.stage === "write" && !p.vote[p.seat] ? [{ do: "draw" }] : []), ...unitMoves(p, p.seat).map((o) => ({ do: "order", ...o }))];
    const s = p.seat, written = new Set(p.orders[s].map((o) => o.at));
    return [{ do: "done" }, ...mineOf(p, s).filter((at) => !written.has(at)).flatMap((at) => ordersAt(p, at).map((o) => ({ do: "order", ...o })))];
  },
  allows(p, m) {
    if (p.over || !m || typeof m !== "object") return false;
    if (m.do === "done") return Object.keys(m).length === 1 && p.stage !== "answer";
    if (m.do === "promise" || m.do === "ask") return wordOk(p, m);
    if (m.do === "letter") return letterOk(p, m);
    if (m.do === "draw") return Object.keys(m).length === 1 && !!p.units && p.stage === "write" && !p.vote[p.seat];
    if (m.do === "answer") return p.stage === "answer" && Object.keys(m).sort().join() === "do,from,yes" && typeof m.yes === "boolean" && pending(p, p.seat).includes(m.from);
    return m.do === "order" && orderOk(p, m);
  },
  apply(before, m) {
    const p = copy(before), events = [], s = p.seat;
    if (m.do === "promise" || m.do === "ask") { const { do: say, ...w } = m; p.talk[s].push({ say, ...w }); return { position: p, events }; } // said in private until the answers
    if (m.do === "letter") { p.letters = [...p.letters, { by: s, to: m.to, text: m.text.trim(), year: p.year, half: p.half }]; return { position: p, events }; } // read at once by whom it is to
    if (m.do === "draw") { p.vote[s] = true; return { position: p, events }; } // sealed with the sheet, like an order
    if (m.do === "answer") {
      p.replies.push({ from: m.from, to: s, yes: m.yes });
      if (!pending(p, s).length) { p.done[s] = true; p.seat = next(p); if (p.seat === NONE) settle(p, events); }
      return { position: p, events };
    }
    if (p.stage === "talk") {
      p.done[s] = true;
      p.seat = next(p);
      if (p.seat === NONE) toAnswers(p, events);
      return { position: p, events };
    }
    if (m.do === "order") {
      const { do: _, ...o } = m;
      p.orders[s].push(o);
      return { position: p, events }; // a sealed sheet says nothing until the reveal
    }
    p.done[s] = true;
    events.push({ kind: "sealed", seat: s });
    p.seat = next(p);
    if (p.seat === NONE) (p.stage === "retreat" ? retreated : p.stage === "adjust" ? adjusted : season)(p, events);
    return { position: p, events };
  },
  result: (p) => p.over,
};

/** One plain sentence for an order's outcome. name(i): a place's name; who(s): a seat's name. */
export function reason(r, name, who) {
  const at = name(r.at), to = r.to !== undefined ? name(r.to) : "";
  const home = r.kind === "move" && r.code !== "took" && r.code !== "joined" && r.code !== "fell" ? (r.gone ? ` ${at} was taken meanwhile, so they were lost.` : r.back ? ` ${r.back} came home to ${at}.` : " None came home: a bounce costs 1.") : "";
  const by = r.by !== undefined ? name(r.by) : "";
  switch (`${r.kind}/${r.code}`) {
    case "hold/held": return `${at} held. Nobody attacked it.`;
    case "hold/stood": return `${at} held: attacked with ${r.power}, defended with ${r.against}.`;
    case "hold/lost": return `${at} was taken by ${who(r.with)}: ${r.power} against ${r.against}.`;
    case "move/took": return `${r.n} moved from ${at}${r.sea ? " by sea" : ""} and took ${to}${r.was >= 0 ? ` from ${who(r.was)}` : ""}: ${r.power} against ${r.against}.`;
    case "move/joined": return `${r.n} moved from ${at} into ${to}, already yours.`;
    case "move/fell": return `${r.n} moved from ${at} into ${to}, but ${to} fell to ${who(r.with)} and they fell with it.`;
    case "move/held-off": return `${r.n} from ${at} bounced off ${to}: ${r.power} against a defence of ${r.against}.${home}`;
    case "move/tie": return `${r.n} from ${at} bounced off ${to}: tied with ${who(r.with)} at ${r.power}.${home}`;
    case "move/outdone": return `${r.n} from ${at} bounced off ${to}: ${who(r.with)} came stronger, ${r.against} against ${r.power}.${home}`;
    case "move/swap": return `${r.n} from ${at} bounced: ${who(r.with)} moved from ${to} the other way, ${r.against} against ${r.power}.${home}`;
    case "move/no-transport": return `${r.n} from ${at} could not cross to ${to}: ${r.by !== undefined ? `the transport at ${by} was cut` : "no transport stood for that crossing"}.${home}`;
    case "support/given": return r.hold ? `${at} supported ${who(r.seat)}'s hold of ${to}: 1 more to defend.` : `${at} supported ${who(r.seat)}'s move into ${to}: 1 more to attack.`;
    case "support/cut": return `${at}'s support was cut: ${at} was attacked from ${by}.`;
    case "support/void": return `${at}'s support went unused: ${who(r.seat)} neither moved into nor held ${to}.`;
    case "transport/carried": return `${at} carried the crossing between ${name(r.a)} and ${name(r.b)}.`;
    case "transport/cut": return `${at}'s transport was cut: ${at} was attacked from ${by}.`;
    case "transport/void": return `${at} stood ready to carry between ${name(r.a)} and ${name(r.b)}, but nobody crossed.`;
    default: return `${at}: ${r.kind}.`;
  }
}

/** One plain sentence for a land-game order's outcome (units.js codes). name(i): a place's name; who(s): a nation's name. */
export function unitReason(r, name, who) {
  const at = name(r.at), to = r.to !== undefined ? name(r.to) : "";
  const lost = r.lost && r.kind !== "hold" ? ` Then the unit in ${at} was dislodged by ${who(r.with)} from ${name(r.by)}.` : "";
  const helped = r.power > 1 ? ` with ${r.power - 1} support${r.power === 2 ? "" : "s"}` : "";
  switch (`${r.kind}/${r.code}`) {
    case "hold/held": return `${at} held. Nobody attacked it.`;
    case "hold/stood": return `${at} held: attacked with ${r.power}, held with ${r.against}.`;
    case "hold/dislodged": return `The unit in ${at} was dislodged by ${who(r.with)} from ${name(r.by)}.`;
    case "move/moved": return `The unit in ${at} moved to ${to}${helped}${r.was >= 0 ? `, dislodging ${who(r.was)}` : ""}.`;
    case "move/held-off": return `The unit in ${at} failed to move to ${to}: ${r.power} against a hold of ${r.against}${r.rival >= 0 ? ` by ${who(r.rival)}` : ""}.${lost}`;
    case "move/stood-off": return r.against > r.power ? `The unit in ${at} failed to move to ${to}: ${who(r.rival)} came stronger, ${r.against} against ${r.power}.${lost}` : `The unit in ${at} stands off with ${who(r.rival)} in ${to}, ${r.power} against ${r.against}; neither moves.${lost}`;
    case "move/head-on": return `The unit in ${at} met ${who(r.rival)} head on from ${to} and stayed: ${r.power} against ${r.against}.${lost}`;
    case "move/own": return `The unit in ${at} could not move to ${to}: a unit of its own nation stayed there.${lost}`;
    case "support/given": return `${at} supported ${who(r.seat)}'s ${r.from === r.to ? `hold of ${to}` : `move from ${name(r.from)} to ${to}`}.${lost}`;
    case "support/cut": return `${at}'s support was cut by an attack from ${name(r.cutBy)}.${lost}`;
    case "move/no-convoy": return `The army in ${at} could not cross to ${to}: no unbroken line of fleets carried it.`;
    case "convoy/carried": return `The fleet in ${at} carried the army from ${name(r.from)} to ${to}.`;
    case "convoy/unused": return `The fleet in ${at} stood ready to carry ${name(r.from)} to ${to}, but no army crossed.`;
    case "convoy/dislodged": return `The fleet in ${at} was dislodged by ${who(r.with)} from ${name(r.by)}, and carried nobody.`;
    case "support/void": return `${at}'s support went unused: ${r.seat >= 0 ? `${who(r.seat)} did not ${r.from === r.to ? `hold ${to}` : `move from ${name(r.from)} to ${to}`}` : `no unit stood in ${name(r.from)}`}.${lost}`;
    default: return `${at}: ${r.kind}.`;
  }
}

/** An order as written, in a few words. */
export function orderText(o, name, who) {
  if (o.kind === "move" && o.n === undefined) return `Move to ${name(o.to)}${o.coast !== undefined ? ` on ${name(o.coast)}` : ""}`;
  if (o.kind === "support" && o.from !== undefined) return o.from === o.to ? `Support the hold of ${name(o.to)}` : `Support ${name(o.from)} to ${name(o.to)}`;
  if (o.kind === "retreat") return `Retreat to ${name(o.to)}${o.coast !== undefined ? ` on ${name(o.coast)}` : ""}`;
  if (o.kind === "disband") return "Disband";
  if (o.kind === "convoy") return `Carry ${name(o.from)} to ${name(o.to)}`;
  if (o.kind === "build") return o.fleet ? `Build a fleet in ${name(o.at)}${o.coast !== undefined ? ` on ${name(o.coast)}` : ""}` : `Build in ${name(o.at)}`;
  if (o.kind === "move") return `Move ${o.n} to ${name(o.to)}`;
  if (o.kind === "support") return `Support ${who(o.seat)} at ${name(o.to)}`;
  if (o.kind === "transport") return `Carry ${name(o.a)} to ${name(o.b)}`;
  return "Hold";
}
