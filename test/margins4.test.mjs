// SPDX-License-Identifier: AGPL-3.0-or-later
// Envoy Ensemble, Traditional from rules 4 (ruling 177): the land game. One unit a province, simultaneous orders,
// stand-offs, cut support, dislodgement, the retreats, supply centres after autumn, builds and disbands in winter, the
// press switches, written notation, and bots that play it legally to the end. The adjudication cases follow the
// usual cases the hobby's adjudicators test against, in our own words and on our own map.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canon, chance, createMatch, seedState } from "../src/core/index.js";
import { mapOf } from "../src/games/margins/map.js";
import { adjudicate, retreatsOf } from "../src/games/margins/units.js";
import { CENTRES, LETTER, LETTERS, NONE, VERSION, YEARS, alive, boardOf, lettersFor, centresIn, farthest, freeHomes, homeOf, isCentre, margins, mineOf, ordersAt, portsOf, retreatsFor, toWin, unitReason } from "../src/games/margins/rules.js";
import { TIRED, choose, planUnits, stillFor, tiredFor, wantsDraw } from "../src/games/margins/bot.js";
import { judge } from "../src/games/margins/forms.js";
import { ABBR, notation } from "../src/games/margins/notation.js";
import { gameAt } from "../src/shelf/index.js";
import { refused, replays } from "./fixtures/bots.js";

const B = mapOf(4); // 32 provinces: seat s's march is 8s to 8s+7; ports 8s, 8s+1, 8s+2; midlands 8s+3 to 8s+5; uplands 8s+6, 8s+7
const board = (held) => { const u = Array(B.n).fill(NONE); for (const [at, s] of held) u[at] = s; return u; };
const run = (held, sheets) => adjudicate(B, board(held), sheets);
const res = (r, at) => r.results.find((x) => x.at === at);
const mv = (at, to) => ({ at, kind: "move", to }), sup = (at, from, to = from) => ({ at, kind: "support", from, to });
const words = (r) => unitReason(r, (i) => `P${i}`, (s) => `Seat${s}`);
const start = (seats = 3, seed = "u", more = {}) => createMatch(margins, { seed, options: { seats, style: "classic", ...more } });
const quiet = (m) => { while (m.turn !== null && m.position.stage === "talk") m.play({ do: "done" }); };
/** Seal every sheet with the orders given ({ seat: [orders] }), the rest holding. */
const season = (m, sheets = {}) => { quiet(m); while (m.turn !== null && m.position.stage === "write") { const s = m.turn; for (const o of sheets[s] || []) m.play({ do: "order", ...o }); m.play({ do: "done" }); } };

test("the map's centres: four a march, three of them home, one neutral; a unit on each home centre", () => {
  assert.equal(VERSION, "7");
  const m = start(4), p = m.position;
  assert.equal(p.units, true);
  assert.equal(centresIn(p), 16);
  assert.equal(toWin(p), 9);
  for (let s = 0; s < 4; s++) {
    const march = Array.from({ length: 8 }, (_, k) => 8 * s + k);
    assert.equal(march.filter((i) => isCentre(B, i)).length, CENTRES);
    assert.deepEqual(mineOf(p, s), [8 * s, 8 * s + 1, 8 * s + 4], "a unit on each home centre");
    assert.equal(portsOf(p, s), 3);
    assert.equal(p.centre[8 * s + 2], NONE, "the far port starts neutral");
    assert.ok(B.near[8 * s + 2].includes(8 * ((s + 1) % 4)), "and borders the next power's home port");
    for (const i of march) assert.equal(homeOf(i) >= 0, [0, 1, 4].includes(i % 8));
  }
});

test("adjudication: a move into empty land arrives; one unit against a holding one fails", () => {
  const a = run([[4, 0]], [[mv(4, 5)]]);
  assert.equal(res(a, 4).code, "moved");
  assert.deepEqual([a.unit[4], a.unit[5]], [NONE, 0]);
  const b = run([[4, 0], [5, 1]], [[mv(4, 5)], []]);
  assert.equal(res(b, 4).code, "held-off");
  assert.equal(res(b, 5).code, "stood");
  assert.deepEqual([b.unit[4], b.unit[5]], [0, 1]);
  assert.match(words(res(b, 4)), /failed to move to P5: 1 against a hold of 1 by Seat1/);
});

// beside each other on the 4-seat map: 4 borders 1, 2, 3, 5, 6; 5 borders 2, 4, 7, 8, 11; 2 borders 1, 4, 5, 8
test("adjudication: a supported attack dislodges; a supported hold stands", () => {
  const s = run([[4, 0], [2, 0], [5, 1]], [[mv(4, 5), sup(2, 4, 5)], []]);
  assert.equal(res(s, 4).code, "moved");
  assert.equal(res(s, 4).was, 1);
  assert.equal(res(s, 2).code, "given");
  assert.equal(res(s, 2).seat, 0, "a support names the power it backs, for the ledger");
  assert.equal(res(s, 5).code, "dislodged");
  assert.deepEqual(s.dislodged, [{ at: 5, seat: 1, from: 4 }]);
  assert.match(words(res(s, 4)), /moved to P5 with 1 support, dislodging Seat1/);
  assert.match(words(res(s, 5)), /The unit in P5 was dislodged by Seat0 from P4/);
  const h = run([[4, 0], [2, 0], [5, 1], [8, 1]], [[mv(4, 5), sup(2, 4, 5)], [sup(8, 5)]]);
  assert.equal(res(h, 4).code, "held-off", "2 against a hold of 2");
  assert.equal(res(h, 8).code, "given");
  assert.equal(h.dislodged.length, 0);
});

test("adjudication: equal moves into one province stand off, and nobody moves in", () => {
  const r = run([[4, 0], [8, 1]], [[mv(4, 5)], [mv(8, 5)]]);
  assert.deepEqual([res(r, 4).code, res(r, 8).code], ["stood-off", "stood-off"]);
  assert.equal(r.unit[5], NONE);
  assert.deepEqual(r.standoff, [5]);
  assert.match(words(res(r, 4)), /stands off with Seat1 in P5, 1 against 1; neither moves/);
  const f = run([[4, 0], [8, 1], [3, 0]], [[mv(4, 5), mv(3, 4)], [mv(8, 5)]]);
  assert.equal(res(f, 3).code, "own", "its own unit stayed in 4");
  assert.match(words(res(f, 3)), /a unit of its own nation stayed there/);
  const strong = run([[4, 0], [2, 0], [8, 1]], [[mv(4, 5), sup(2, 4, 5)], [mv(8, 5)]]);
  assert.deepEqual([res(strong, 4).code, res(strong, 8).code], ["moved", "stood-off"]);
  assert.match(words(res(strong, 8)), /Seat0 came stronger, 2 against 1/);
});

test("adjudication: head on, equal units both stay; a supported one goes through and dislodges", () => {
  const e = run([[4, 0], [5, 1]], [[mv(4, 5)], [mv(5, 4)]]);
  assert.deepEqual([res(e, 4).code, res(e, 5).code], ["head-on", "head-on"]);
  assert.deepEqual([e.unit[4], e.unit[5]], [0, 1]);
  const w = run([[4, 0], [5, 1], [2, 0]], [[mv(4, 5), sup(2, 4, 5)], [mv(5, 4)]]);
  assert.equal(res(w, 4).code, "moved");
  assert.equal(res(w, 5).code, "head-on");
  assert.equal(res(w, 5).lost, true);
  assert.deepEqual(w.dislodged, [{ at: 5, seat: 1, from: 4 }]);
  const back = retreatsOf(B, w.unit, w.dislodged[0], w.standoff);
  assert.ok(!back.includes(4) && back.includes(7), "never back where the attack came from");
});

test("adjudication: support is cut by an attack from elsewhere, not from where it is aimed unless that dislodges it", () => {
  const cut = run([[4, 0], [2, 0], [5, 1], [1, 2]], [[mv(4, 5), sup(2, 4, 5)], [], [mv(1, 2)]]);
  assert.equal(res(cut, 2).code, "cut");
  assert.equal(res(cut, 2).cutBy, 1);
  assert.equal(res(cut, 4).code, "held-off");
  assert.match(words(res(cut, 2)), /support was cut by an attack from P1/);
  const back = run([[4, 0], [2, 0], [5, 1]], [[mv(4, 5), sup(2, 4, 5)], [mv(5, 2)]]);
  assert.equal(res(back, 2).code, "given", "an attack from where the support is aimed does not cut it");
  assert.equal(res(back, 4).code, "moved");
  assert.equal(res(back, 5).lost, true);
  const own = run([[4, 0], [2, 0], [5, 1], [1, 0]], [[mv(4, 5), sup(2, 4, 5), mv(1, 2)], []]);
  assert.equal(res(own, 2).code, "given", "its own power never cuts it");
  const lost = run([[4, 0], [2, 0], [5, 1], [8, 1]], [[mv(4, 5), sup(2, 4, 5)], [mv(5, 2), sup(8, 5, 2)]]);
  assert.equal(res(lost, 2).code, "cut", "dislodged from where it is aimed: cut");
  assert.equal(res(lost, 5).code, "moved");
});

test("adjudication: a power never dislodges its own unit, nor helps another dislodge one of its own", () => {
  const self = run([[4, 0], [5, 0], [2, 0]], [[mv(4, 5), sup(2, 4, 5)]]);
  assert.equal(res(self, 4).code, "own");
  assert.equal(self.dislodged.length, 0);
  const help = run([[4, 1], [5, 0], [2, 0]], [[sup(2, 4, 5)], [mv(4, 5)]]);
  assert.equal(res(help, 4).code, "held-off", "seat 0's support does not count against seat 0's own unit");
  assert.equal(help.dislodged.length, 0);
});

test("adjudication: a ring of moves goes round; a rival walking into the ring stops it", () => {
  const r = run([[4, 0], [5, 1], [2, 2]], [[mv(4, 5)], [mv(5, 2)], [mv(2, 4)]]);
  assert.deepEqual([res(r, 4).code, res(r, 5).code, res(r, 2).code], ["moved", "moved", "moved"]);
  assert.deepEqual([r.unit[4], r.unit[5], r.unit[2]], [2, 0, 1]);
  const blocked = run([[4, 0], [5, 1], [2, 2], [1, 3]], [[mv(4, 5)], [mv(5, 2)], [mv(2, 4)], [mv(1, 4)]]);
  assert.deepEqual([res(blocked, 2).code, res(blocked, 1).code, res(blocked, 5).code, res(blocked, 4).code], ["held-off", "held-off", "held-off", "held-off"], "4 never empties, so nothing moves");
  assert.equal(blocked.dislodged.length, 0);
});

test("adjudication: a support for something that did not happen is void; a unit leaving lets an attacker in", () => {
  const v = run([[4, 0], [2, 0]], [[sup(2, 4, 5)]]);
  assert.equal(res(v, 2).code, "void");
  assert.match(words(res(v, 2)), /support went unused: Seat0 did not move from P4 to P5/);
  const leave = run([[4, 0], [5, 1]], [[mv(4, 5)], [mv(5, 8)]]);
  assert.deepEqual([res(leave, 4).code, res(leave, 5).code], ["moved", "moved"]);
  const stuck = run([[4, 0], [5, 1], [8, 2]], [[mv(4, 5)], [mv(5, 8)], []]);
  assert.equal(res(stuck, 5).code, "held-off");
  assert.equal(res(stuck, 4).code, "held-off", "the unit that failed to leave still holds with 1");
});

/** A board with units scattered at random, and random legal sheets. */
function randomSeason(seed, seats = 4) {
  const d = chance(seedState(`units-random/${seed}`)), b = mapOf(seats), unit = Array(b.n).fill(NONE);
  for (let i = 0; i < b.n; i++) if (d.below(3)) unit[i] = d.below(seats);
  const p = { seats, owner: unit, str: unit.map((o) => (o >= 0 ? 1 : 0)), units: true }, sheets = Array.from({ length: seats }, () => []);
  for (let i = 0; i < b.n; i++) if (unit[i] >= 0 && d.below(5)) sheets[unit[i]].push(d.pick(ordersAt(p, i)));
  return { b, unit, sheets, d };
}
const CODES = { hold: ["held", "stood", "dislodged"], move: ["moved", "held-off", "stood-off", "head-on", "own"], support: ["given", "cut", "void"] };

test("adjudication: one reason each; any sheet order gives one result; one unit a province; turning the board turns the result", () => {
  for (let seed = 0; seed < 500; seed++) {
    const seats = 3 + (seed % 3), { b, unit, sheets, d } = randomSeason(seed, seats), r = adjudicate(b, unit, sheets);
    assert.deepEqual(r.results.map((x) => x.at), unit.flatMap((o, i) => (o >= 0 ? [i] : [])));
    for (const x of r.results) {
      assert.ok(CODES[x.kind].includes(x.code), `${x.kind}/${x.code}`);
      const t = words(x);
      assert.ok(t.endsWith(".") && !/undefined|NaN/.test(t), t);
      assert.ok(!/undefined/.test(notation(x, (i) => b.names[i])));
    }
    const again = adjudicate(b, unit, sheets.map((l) => d.shuffle(l)));
    assert.equal(canon(again.unit), canon(r.unit));
    const count = (u) => u.filter((o) => o >= 0).length;
    assert.equal(count(r.unit) + r.dislodged.length, count(unit), "every unit is somewhere, or dislodged");
    for (const x of r.dislodged) for (const to of retreatsOf(b, r.unit, x, r.standoff)) assert.ok(r.unit[to] < 0 && to !== x.from && !r.standoff.includes(to));
    const rot = (i) => (i + 8) % b.n, rs = (s) => (s < 0 ? s : (s + 1) % seats), u2 = Array(b.n), sh2 = Array.from({ length: seats }, () => []);
    unit.forEach((o, i) => { u2[rot(i)] = rs(o); });
    sheets.forEach((l, s) => { sh2[rs(s)] = l.map((o) => ({ ...o, at: rot(o.at), ...(o.to !== undefined ? { to: rot(o.to) } : {}), ...(o.from !== undefined ? { from: rot(o.from) } : {}) })); });
    const r2 = adjudicate(b, u2, sh2);
    r.unit.forEach((o, i) => assert.equal(r2.unit[rot(i)], rs(o)));
  }
});

test("a year: centres change hands only after autumn; the retreats; winter builds in free home centres", () => {
  const m = start(3);
  // spring: Amber walks into its neutral port; Blue's home port tries it too and they stand off; Amber's midland goes in instead next
  season(m, { 0: [mv(1, 2)] });
  let p = m.position;
  assert.equal(p.owner[2], 0);
  assert.equal(p.centre[2], NONE, "spring: the centre is still neutral");
  assert.deepEqual([p.half, p.stage], [1, "talk"]);
  season(m, {});
  p = m.position;
  assert.equal(p.centre[2], 0, "after autumn it is Amber's");
  assert.equal(m.events.some((e) => e.kind === "centre" && e.at === 2 && e.seat === 0), true);
  assert.equal(p.stage, "adjust");
  assert.equal(p.need[0], 1);
  assert.deepEqual(freeHomes(p, 0), [1], "the home port it left is free");
  assert.equal(m.turn, 0);
  assert.throws(() => m.play({ do: "order", at: 2, kind: "build" }), refused("illegal"), "build only in a home centre");
  m.play({ do: "order", at: 1, kind: "build" });
  assert.throws(() => m.play({ do: "order", at: 1, kind: "build" }), refused("illegal"), "one build owed");
  const ev = m.play({ do: "done" });
  assert.deepEqual(ev.filter((e) => e.kind === "build"), [{ kind: "build", seat: 0, at: 1 }]);
  p = m.position;
  assert.deepEqual([p.year, p.half, p.stage, mineOf(p, 0).length], [2, 0, "talk", 4]);
});

test("retreats: to an empty neighbour, not whence the attack came nor a stand-off; two to one place both disband", () => {
  const m = start(3), p0 = structuredClone(m.position);
  // Blue's home port (8) attacks Amber's port 2 province? Set the board by hand: Amber holds 5, attacked by Blue from 6 with support
  p0.owner.fill(NONE); p0.str.fill(0);
  for (const [at, s] of [[5, 0], [7, 1], [4, 1], [3, 2], [12, 1]]) { p0.owner[at] = s; p0.str[at] = 1; }
  Object.assign(p0, { stage: "write", done: [false, false, false], seat: 0 });
  let q = p0;
  const play = (mm) => { q = margins.apply(q, mm).position; return q; };
  play({ do: "done" });
  play({ do: "order", at: 7, kind: "move", to: 5 }); play({ do: "order", at: 4, kind: "support", from: 7, to: 5 }); play({ do: "done" });
  play({ do: "done" });
  assert.equal(q.stage, "retreat");
  assert.deepEqual(q.dislodged, [{ at: 5, seat: 0, from: 7, fleet: 0, coast: NONE }]);
  const opts = retreatsFor(q, 0)[0].to;
  assert.ok(!opts.includes(7) && opts.every((t) => q.owner[t] < 0));
  assert.equal(q.seat, 0);
  const moves = margins.moves(q);
  assert.deepEqual(moves.filter((x) => x.do === "order").map((x) => x.kind).sort()[0], "disband");
  play({ do: "order", at: 5, kind: "retreat", to: opts[0] });
  play({ do: "done" });
  assert.equal(q.owner[opts[0]], 0, "retreated");
  assert.equal(q.stage, "talk");
  // a unit given no retreat disbands
  const r = structuredClone(p0);
  q = r;
  play({ do: "done" }); play({ do: "order", at: 7, kind: "move", to: 5 }); play({ do: "order", at: 4, kind: "support", from: 7, to: 5 }); play({ do: "done" }); play({ do: "done" });
  const out = margins.apply(q, { do: "done" });
  assert.deepEqual(out.events.filter((e) => e.kind === "disband"), [{ kind: "disband", seat: 0, at: 5, why: "unordered" }]);
});

test("winter: a power short of centres disbands; any disband not chosen is made for it, farthest from home first", () => {
  const m = start(3), p = structuredClone(m.position);
  p.centre[0] = 1; // Amber has lost a home port to Blue, which has no unit there
  Object.assign(p, { half: 1, stage: "write", done: [false, false, false], seat: 0 });
  let q = p;
  for (let s = 0; s < 3; s++) q = margins.apply(q, { do: "done" }).position;
  assert.equal(q.centre[0], 0, "Amber's unit still stands in it, so it is Amber's again after autumn");
  assert.equal(q.stage, "talk", "nothing to adjust: spring");
  const p2 = structuredClone(m.position);
  p2.owner[0] = NONE; p2.owner[13] = 0; p2.str[0] = 0; p2.str[13] = 1; p2.centre[0] = 1;
  Object.assign(p2, { half: 1, stage: "write", done: [false, false, false], seat: 0 });
  q = p2;
  for (let s = 0; s < 3; s++) q = margins.apply(q, { do: "done" }).position;
  assert.equal(q.stage, "adjust");
  assert.deepEqual(q.need.slice(0, 2), [-1, 1]);
  assert.equal(farthest(q, 0), 13, "the unit in Blue's march is farthest from Amber's homes");
  const seatOf = q.seat;
  assert.equal(seatOf, 0);
  const r = margins.apply(q, { do: "done" });
  assert.deepEqual(r.events.filter((e) => e.kind === "disband"), [{ kind: "disband", seat: 0, at: 13, why: "owed" }]);
});

test("the end: more than half the supply cities at a winter, the only win; no limit of years unless a table sets one", () => {
  assert.equal(YEARS.classic, 0);
  assert.equal(start(3).position.years, 0);
  const short = start(3, "end", { years: 2 });
  while (short.turn !== null) short.play({ do: "done" });
  assert.deepEqual(short.result, { winners: [0, 1, 2], why: "held the most supply cities when the years ran out" });
  const lead = (year) => { const x = structuredClone(start(3).position); x.owner[1] = NONE; x.owner[2] = 0; x.centre[2] = 0; Object.assign(x, { half: 1, year, stage: "write", seat: 0, done: [false, false, false] }); let y = x; for (let s = 0; s < 3; s++) y = margins.apply(y, { do: "done" }).position; return y; };
  assert.equal(lead(3).over, null, "the most alone no longer wins");
  assert.equal(lead(20).over, null, "nor does any year");
  const big = structuredClone(start(3).position);
  for (const at of [2, 10, 18]) { big.centre[at] = 0; }
  big.centre[8] = 0; big.centre[9] = 0; big.owner[8] = NONE; big.owner[9] = NONE;
  Object.assign(big, { half: 1, stage: "write", seat: 0, done: [false, false, false] });
  let y = big;
  for (let s = 0; s < 3; s++) y = margins.apply(y, { do: "done" }).position;
  assert.ok(portsOf(y, 0) >= toWin(y));
  assert.deepEqual(y.over.winners, [0]);
});

test("a draw: written in secret; when every nation still in asks in one season the game ends, shared, before the orders are read", () => {
  const m = start(3, "draw", { press: "none" });
  assert.ok(margins.moves(m.position).some((x) => x.do === "draw"));
  m.play({ do: "draw" });
  assert.ok(!m.isLegal({ do: "draw" }), "once a sheet");
  m.play({ do: "done" }); m.play({ do: "done" }); m.play({ do: "done" });
  assert.equal(m.result, null);
  assert.equal(m.position.vote.filter(Boolean).length, 0, "the asks are wiped each season");
  for (let s = 0; s < 3; s++) { m.play({ do: "order", at: 8 * s + 1, kind: "move", to: 8 * s + 2 }); m.play({ do: "draw" }); m.play({ do: "done" }); }
  assert.deepEqual(m.result, { winners: [0, 1, 2], why: "agreed a draw", draw: true });
  assert.equal(m.position.owner[2], NONE, "the orders were never read");
  const x = structuredClone(start(3).position);
  assert.equal(wantsDraw(x, 0), false);
  x.still = 2; assert.equal(wantsDraw(x, 0), true, "two winters with no city changing hands");
  x.centre = x.centre.map((o, i) => (isCentre(B, i) || o >= 0 ? 0 : o)); assert.equal(wantsDraw(x, 0), false, "not when it is a city from winning");
  assert.equal(wantsDraw(x, 1), false, "nor when a rival is");
  x.year = TIRED; assert.equal(wantsDraw(x, 0), true);
  assert.deepEqual([stillFor(3), tiredFor(3), stillFor(7), tiredFor(7)], [2, TIRED, 10, TIRED + 30], "bigger tables wait longer before a draw");
});

test("press: No talk skips straight to the orders; Public only allows pledges to everyone and nothing else", () => {
  const none = start(3, "none", { press: "none" });
  assert.equal(none.position.stage, "write");
  assert.ok(!margins.moves(none.position).some((x) => x.do === "promise" || x.do === "ask"));
  for (let k = 0; k < 3; k++) none.play({ do: "done" });
  assert.equal(none.position.stage, "write", "autumn too");
  const pub = start(3, "pub", { press: "public" }), list = margins.moves(pub.position);
  assert.ok(list.length > 1 && list.every((x) => x.do === "done" || (x.do === "promise" && x.to === -1)));
  assert.throws(() => pub.play({ do: "promise", form: "no-strike", to: 1 }), refused("illegal"));
  assert.throws(() => pub.play({ do: "ask", form: "no-strike", to: 1 }), refused("illegal"));
  pub.play({ do: "promise", form: "stand", to: -1, at: 4 });
  for (let k = 0; k < 3; k++) pub.play({ do: "done" });
  assert.equal(pub.position.stage, "write", "nobody to answer");
  assert.deepEqual(pub.position.pledges, [{ form: "stand", to: -1, at: 4, by: 0 }]);
});

test("promises are judged on the land game: supports name the unit they back", () => {
  const m = start(3);
  m.play({ do: "promise", form: "back-move", to: 1, at: 2 });
  assert.throws(() => m.play({ do: "promise", form: "carry", to: 1, a: 1, b: 10 }), refused("illegal"), "no transports");
  m.play({ do: "done" }); m.play({ do: "done" }); m.play({ do: "done" });
  assert.equal(m.position.stage, "write");
  m.play({ do: "order", at: 1, kind: "support", from: 8, to: 2 });
  m.play({ do: "done" });
  m.play({ do: "order", at: 8, kind: "move", to: 2 });
  m.play({ do: "done" });
  const ev = m.play({ do: "done" });
  assert.deepEqual(ev.filter((e) => e.kind === "promise").map((e) => e.mark), ["kept"]);
  const results = ev.filter((e) => e.kind === "order").map((e) => e.r);
  assert.equal(judge({ form: "back-move", by: 0, to: 1, at: 2 }, results, m.at(m.list.length - 1).owner), "kept");
  assert.equal(m.position.owner[2], 1, "Blue walked into the neutral port with Amber's support");
});

test("notation: the hobby's short form, with three letters of our own names", () => {
  const name = (i) => B.names[i];
  assert.equal(new Set(Object.values(ABBR)).size, Object.keys(ABBR).length);
  for (const n of B.names) assert.ok(ABBR[n], n);
  const [a, b, c] = [4, 5, 6].map((i) => ABBR[B.names[i]]);
  assert.equal(notation({ at: 4, kind: "hold" }, name), `A ${a} H`);
  assert.equal(notation({ at: 4, kind: "move", to: 5 }, name), `A ${a} - ${b}`);
  assert.equal(notation({ at: 6, kind: "support", from: 4, to: 5 }, name), `A ${c} S A ${a} - ${b}`);
  assert.equal(notation({ at: 6, kind: "support", from: 5, to: 5 }, name), `A ${c} S A ${b}`);
  assert.equal(notation({ at: 4, kind: "retreat", to: 5 }, name), `A ${a} R ${b}`);
  assert.equal(notation({ at: 4, kind: "build" }, name), `Build A ${a}`);
});

/** Bots to the end, every move checked against the full list. */
function botGame(seats, tiers, seed, more = {}) {
  const m = start(seats, seed, more), d = chance(seedState(`bots/${seed}`));
  while (m.turn !== null && m.list.length < 8000) {
    const move = choose(m.position, d, tiers[m.turn % tiers.length]);
    assert.ok(move.do === "promise" || move.do === "ask" ? margins.allows(m.position, move) : m.isLegal(move), `not legal: ${canon(move)} in ${m.position.stage}`);
    m.play(move);
  }
  return m;
}

test("bots play the land game legally to the end at 3, 4 and 5 seats, with every press switch; supports, stand-offs, retreats, builds", () => {
  const seen = { support: 0, standoff: 0, retreat: 0, disband: 0, build: 0, centre: 0 };
  for (const seats of [3, 4, 5]) for (const press of ["full", "public", "none"]) {
    const m = botGame(seats, ["normal", "hard", "easy"], `land/${seats}/${press}`, { press });
    assert.equal(m.turn, null);
    assert.ok(m.result.winners.length >= 1 && m.result.why);
    replays(m, [margins]);
    let q = m.at(0);
    for (const move of m.list) {
      const out = margins.apply(q, move);
      for (const e of out.events) {
        if (e.kind === "order" && e.r.kind === "support" && e.r.code === "given") seen.support++;
        if (e.kind === "order" && e.r.code === "stood-off") seen.standoff++;
        if (e.kind in seen) seen[e.kind]++;
      }
      q = out.position;
    }
  }
  for (const [k, v] of Object.entries(seen)) assert.ok(v > 0, `bots ${k}: ${v}`);
});

test("bots treat every power alike: the same sheet turned to each march keeps the board turned alike", () => {
  const seats = 4, m = start(seats, "fair", { press: "none", years: 8 }), b = mapOf(seats), L = b.n, rot = (i, k) => (i < L ? (i + 8 * k) % L : i < L + seats ? L + ((i - L + k) % seats) : i); // the bays turn with their marches; the Deep stays
  while (m.turn !== null) {
    const p = m.position;
    if (p.stage === "write") {
      const mine = planUnits(p, 0, "normal");
      for (let s = 0; s < seats; s++) { for (const o of mine) m.play({ do: "order", ...o, at: rot(o.at, s), ...(o.to !== undefined ? { to: rot(o.to, s) } : {}), ...(o.from !== undefined ? { from: rot(o.from, s) } : {}) }); m.play({ do: "done" }); }
    } else m.play(choose(p, null, "normal")); // retreats and adjustments by the bot: the same for every power, turned
    const q = m.position;
    for (let i = 0; i < q.owner.length; i++) for (let s = 1; s < seats; s++) {
      assert.equal(q.owner[rot(i, s)], q.owner[i] < 0 ? NONE : (q.owner[i] + s) % seats);
      assert.equal(q.centre[rot(i, s)], q.centre[i] < 0 ? NONE : (q.centre[i] + s) % seats);
    }
  }
  assert.deepEqual(m.result.winners, [0, 1, 2, 3]);
  for (let s = 0; s < seats; s++) assert.ok(alive(m.position, s));
});

test("old games keep their own rules: version 3 is on the shelf, Traditional there still the strength game", () => {
  const v3 = gameAt("margins", "3");
  assert.ok(v3 && v3.version === "3");
  const m = createMatch(v3, { seed: "old", options: { seats: 3, style: "classic" } });
  assert.equal(m.position.units, undefined);
  assert.equal(m.position.str[4], 3);
  assert.equal(v3.frozen.bot.choose(m.position, null, "normal").do !== undefined, true);
});

test("the sea (rules 6): a convoy carries an army across; breaking a convoying fleet leaves the army home; seven nations play only the Traditional rules", async () => {
  const { watersOf } = await import("../src/games/margins/waters.js");
  const { adjudicate: atSea } = await import("../src/games/margins/fleets.js");
  const W = watersOf(4), L = 32, at = (held) => { const u = Array(W.n).fill(NONE), f = Array(W.n).fill(0); for (const [i, s, fl] of held) { u[i] = s; f[i] = fl ? 1 : 0; } return [u, f, Array(W.n).fill(NONE)]; };
  // Amber's army in port 1 crosses to port 17 (two marches on) through its bay, the Deep and that march's bay
  const chain = [[1, 0], [L, 0, 1], [L + 4, 0, 1], [L + 2, 0, 1]], cv = (i) => ({ at: i, kind: "convoy", from: 1, to: 17 });
  let r = atSea(W, ...at(chain), { 0: [mv(1, 17), cv(L), cv(L + 4), cv(L + 2)] });
  assert.equal(res(r, 1).code, "moved");
  assert.equal(r.unit[17], 0);
  // Blue breaks the fleet in the Deep from its bay, with support: the army stays, the Deep is dislodged
  r = atSea(W, ...at([...chain, [L + 1, 1, 1], [L + 3, 1, 1]]), { 0: [mv(1, 17), cv(L), cv(L + 4), cv(L + 2)], 1: [mv(L + 1, L + 4), sup(L + 3, L + 1, L + 4)] });
  assert.equal(res(r, 1).code, "no-convoy");
  assert.equal(r.unit[1], 0);
  assert.deepEqual(r.dislodged.map((d) => d.at), [L + 4]);
  // a start: two armies and a fleet a nation; seven seats only for Traditional
  const p = start(7).position;
  assert.equal(p.sea, true);
  for (let s = 0; s < 7; s++) assert.deepEqual([p.fleet[8 * s + 1], p.fleet[8 * s + 4], p.fleet[8 * s]], [1, 0, 0]);
  assert.throws(() => createMatch(margins, { seed: "x", options: { seats: 7, style: "ours" } }), RangeError);
  const m = botGame(7, ["normal", "hard", "easy"], "sea/7", {});
  assert.equal(m.turn, null);
  replays(m, [margins]);
});

test("rules 7: seven nations play a world of 34 supply cities, 22 at home, a win at 18; version 6 keeps the ring on the shelf", async () => {
  const p = start(7).position, b = boardOf(p);
  assert.equal(p.world, true);
  assert.equal(centresIn(p), 34);
  assert.equal(toWin(p), 18);
  const homes = Array.from({ length: 7 }, (_, s) => b.home.filter((o) => o === s).length);
  assert.deepEqual(homes, [3, 3, 3, 3, 3, 3, 4]);
  assert.equal(b.centre.filter(Boolean).length - homes.reduce((x, y) => x + y), 12);
  for (let s = 0; s < 7; s++) assert.equal(mineOf(p, s).length, homes[s]); // a unit on each home city
  assert.deepEqual([p.owner[55], p.fleet[55]], [6, 0]); // the fourth home: the pass on its march's edge, with an army
  assert.deepEqual([homeOf(55, b), homeOf(50, b), isCentre(b, 50), isCentre(b, 7), isCentre(b, 47)], [6, -1, true, true, false]);
  assert.equal(start(5).position.world, undefined); // three to five keep the sea board of rules 6
  const v6 = gameAt("margins", "6");
  assert.ok(v6 && v6.version === "6");
  const old = createMatch(v6, { seed: "old", options: { seats: 7, style: "classic" } }).position;
  assert.equal(old.world, undefined);
  assert.equal(old.letters, undefined);
  assert.equal((await import("../src/shelf/margins/v6/rules.js")).centresIn(old), 28);
});

test("rules 7: the Deep laps every headland, so a fleet sailing in names its coast; it lands there and moves on from it", async () => {
  const { adjudicate: atSea } = await import("../src/games/margins/fleets.js");
  const { stepsOf } = await import("../src/games/margins/waters.js");
  const m = start(7, "coast", { press: "none" }), b = boardOf(m.position), deep = b.deep, [c1, c2] = b.coasts[0];
  assert.deepEqual(stepsOf(b, deep, 1).filter((x) => x.to === 0).map((x) => x.coast), [c1, c2]);
  assert.ok(stepsOf(b, 0, 1, c2).some((x) => x.to === deep)); // and out again, from either coast
  const p = structuredClone(m.position);
  p.owner[0] = NONE; p.owner[deep] = 0; p.fleet[deep] = 1;
  const moves = ordersAt(p, deep).filter((o) => o.kind === "move" && o.to === 0);
  assert.deepEqual(moves.map((o) => o.coast), [c1, c2]);
  assert.equal(margins.allows(p, { do: "order", at: deep, kind: "move", to: 0 }), false); // the coast must be named
  assert.equal(margins.allows(p, { do: "order", at: deep, kind: "move", to: 0, coast: c2 }), true);
  assert.equal(ordersAt(p, deep).filter((o) => o.kind === "support" && o.to === 0 && o.from === 0).length, 0); // nobody there
  assert.equal(ordersAt(p, 1).filter((o) => o.kind === "support" && o.from === deep && o.to === 0).length, 1); // a support names no coast
  const u = Array(b.n).fill(NONE), f = Array(b.n).fill(0);
  u[deep] = 0; f[deep] = 1;
  const r = atSea(b, u, f, Array(b.n).fill(NONE), { 0: [{ at: deep, kind: "move", to: 0, coast: c2 }] });
  assert.deepEqual([r.unit[0], r.coast[0]], [0, c2]);
  // an army convoyed from the Deep's side: a fleet in the Deep carries it from one headland to another
  const u2 = Array(b.n).fill(NONE), f2 = Array(b.n).fill(0);
  u2[0] = 0; u2[deep] = 0; f2[deep] = 1;
  const r2 = atSea(b, u2, f2, Array(b.n).fill(NONE), { 0: [mv(0, 24), { at: deep, kind: "convoy", from: 0, to: 24 }] });
  assert.equal(r2.unit[24], 0);
});

test("rules 7: letters, free text between players: to one or to all, read only by whom they are to, never in the ledger", () => {
  let p = start(7, "letters").position;
  const say = (q, to, text) => ({ do: "letter", to, text });
  assert.equal(margins.allows(p, say(p, 1, "Meet me at the Deep?")), true);
  assert.equal(margins.allows(p, say(p, 0, "to myself")), false);
  assert.equal(margins.allows(p, say(p, 1, "   ")), false);
  assert.equal(margins.allows(p, say(p, 1, "x".repeat(LETTER + 1))), false);
  assert.equal(margins.allows(p, { do: "letter", to: 1, text: "hi", extra: 1 }), false);
  assert.ok(!margins.moves(p).some((x) => x.do === "letter")); // never offered to the bots
  p = margins.apply(p, say(p, 1, " Meet me at the Deep? ")).position;
  p = margins.apply(p, say(p, -1, "Peace to all.")).position;
  assert.equal(p.seat, 0); // a letter does not end the talk
  assert.deepEqual(lettersFor(p, 1).map((e) => e.text), ["Meet me at the Deep?", "Peace to all."]);
  assert.deepEqual(lettersFor(p, 2).map((e) => e.text), ["Peace to all."]);
  assert.equal(p.ledger.length, 0);
  for (let k = 2; k < LETTERS; k++) p = margins.apply(p, say(p, 2, `note ${k}`)).position;
  assert.equal(margins.allows(p, say(p, 2, "one too many")), false);
  const pub = start(4, "pub", { press: "public" }).position;
  assert.deepEqual([margins.allows(pub, say(pub, 1, "psst")), margins.allows(pub, say(pub, -1, "hear ye"))], [false, true]);
  assert.equal(createMatch(margins, { seed: "o", options: { seats: 3, style: "ours" } }).position.letters, undefined); // Traditional only
});

test("rules 7: a disband not chosen goes farthest from home; of equal ones a fleet first, then the first by name", () => {
  const p = structuredClone(start(7, "far", { press: "none" }).position), one = (units) => { const q = structuredClone(p); q.owner.fill(NONE); q.fleet.fill(0); for (const [i, fl] of units) { q.owner[i] = 0; q.fleet[i] = fl; } return farthest(q, 0); };
  const b = boardOf(p);
  assert.ok(b.names[26] < b.names[25]);
  assert.equal(one([[25, 0], [26, 0]]), 26);
  assert.equal(one([[25, 1], [26, 0]]), 25);
});
