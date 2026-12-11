// SPDX-License-Identifier: AGPL-3.0-or-later
// Arpeggio Ascent, Traditional (version 8): the family game on a square board, as its fan rulebook has it (the Advanced
// rule set). Nine files by nine ranks, twenty-five stones a side of fourteen kinds, stacks up to three, free setup, drops
// from the hand, and a trapped Commander ends it. The names, marks and art are ours (ruling 91); the rules are the book's.
// A position is plain JSON: { kind: "nine", cells: 81 stacks (a stone is seat * 14 + kind), hand: [[14], [14]], phase,
// done, seat, ply, began, rule, last, over, seen }. Cell i is rank * 9 + file; seat 0 starts on ranks 0 to 2 and
// plays up the board, the second on ranks 8 to 6 and plays down it. Whole numbers only; no clock, no randomness in play.

export const FILES = 9, CELLS = 81, KINDS9 = 14, TALL = 3;
/** Our names, one to one with the fourteen kinds of the book, in the book's order. */
export const NAMES9 = ["Commander", "Bulwark", "Glider", "Marcher", "Guard", "Lancer", "Rider", "Scout", "Gate", "Pebble", "Mortar", "Bowman", "Fusilier", "Envoy"];
/** The short mark each stone carries on its face. */
export const MARKS9 = ["Cm", "Bu", "Gl", "Ma", "Gd", "La", "Ri", "Sc", "Ga", "Pe", "Mo", "Bo", "Fu", "En"];
export const CMD = 0, BULWARK = 1, GLIDER = 2, MARCHER = 3, GUARD = 4, LANCER = 5, RIDER = 6, SCOUT = 7, GATE = 8, PEBBLE9 = 9, MORTAR = 10, BOWMAN = 11, FUSILIER = 12, ENVOY = 13;
/** How many of each kind a side has: twenty-five in all. */
export const COUNT9 = [1, 1, 1, 2, 2, 3, 2, 2, 2, 4, 1, 2, 1, 1];
/** Plies in a game before the safety end (the book has none; repetition ends the long ones). */
export const LONGEST9 = 700;
/** The same position this many times is a draw. */
export const REPEAT9 = 4;
export const RULE9 = { kind: "nine", stack: TALL, repeat: REPEAT9, free: true, hand: true };

export const stone9 = (seat, kind) => seat * KINDS9 + kind;
export const ownerOf9 = (st) => (st >= KINDS9 ? 1 : 0);
export const kindOf9 = (st) => st % KINDS9;
export const fileOf = (i) => i % FILES;
export const rankOf = (i) => (i / FILES) | 0;
export const at9 = (f, r) => r * FILES + f;
export const nameOf9 = (i) => "abcdefghi"[fileOf(i)] + (rankOf(i) + 1);
export const topOf9 = (c) => (c.length ? c[c.length - 1] : -1);
export const isNine = (p) => p?.kind === "nine";
/** The side a seat sits on, for the board's foot. */
export const sideOf9 = (s) => (s === 0 ? "south" : "north");
const fwd = (s) => (s === 0 ? 1 : -1);

const INF = 9;
const F = [0, 1], B = [0, -1], L = [-1, 0], R = [1, 0], FL = [-1, 1], FR = [1, 1], BL = [-1, -1], BR = [1, -1];
const ORTH = [F, B, L, R], DIAG = [FL, FR, BL, BR], ALL = [...ORTH, ...DIAG];
const slide = (dirs, r) => dirs.map(([x, y]) => [x, y, r]);
const jump = (dirs, lo, hi) => dirs.map(([x, y]) => [x, y, lo, hi]);
/** What a kind may do at the first tier: s, the steps and slides [unit x, unit y, range]; j, the jumps [unit x, unit y, nearest landing, farthest]. y is up the board for its own side. */
export const MOVES9 = [
  { s: slide(ALL, 1), j: [] }, // Commander: one step any way
  { s: [...slide(ORTH, INF), ...slide(DIAG, 1)], j: [] }, // Bulwark: any distance straight, one step slant
  { s: [...slide(DIAG, INF), ...slide(ORTH, 1)], j: [] }, // Glider: any distance slant, one step straight
  { s: [...slide(ORTH, 1), ...slide([FL, FR], 1)], j: [] }, // Marcher
  { s: slide([F, B, FL, FR], 1), j: [] }, // Guard
  { s: [...slide([F], 2), ...slide([FL, FR, B], 1)], j: [] }, // Lancer
  { s: [...slide([F, B], 2), ...slide([L, R], 1)], j: [] }, // Rider
  { s: slide(DIAG, 2), j: [] }, // Scout
  { s: slide([F, L, R, BL, BR], 1), j: [] }, // Gate
  { s: slide([F, B], 1), j: [] }, // Pebble
  { s: slide([L, R, B], 1), j: jump([F], 3, 3) }, // Mortar
  { s: slide([B], 1), j: jump([F, FL, FR], 2, 2) }, // Bowman
  { s: slide([BL, BR], 1), j: jump([F], 2, 2) }, // Fusilier
  { s: slide([FL, FR, B], 1), j: [] }, // Envoy
].map((m) => ({ s: m.s, j: m.j }));

/** Every cell the top stone of cell i can land on (before the height and check rules): fn(to) returns true to stop. */
function reach(cells, i, fn) {
  const c = cells[i], h = c.length, st = c[h - 1], seat = ownerOf9(st), k = kindOf9(st), d = MOVES9[k], f0 = fileOf(i), r0 = rankOf(i), up = fwd(seat);
  for (const [ux, uy, rg] of d.s) {
    const far = rg >= INF ? INF : rg + h - 1;
    for (let n = 1, f = f0, r = r0; n <= far; n++) {
      f += ux; r += uy * up;
      if (f < 0 || f >= FILES || r < 0 || r >= FILES) break;
      const t = r * FILES + f;
      if (fn(t, false)) return true;
      if (cells[t].length) break; // only a jump passes over a stone
    }
  }
  for (const [ux, uy, lo, hi] of d.j) {
    const far = hi + h - 1;
    for (let n = 1, f = f0, r = r0, clear = true; n <= far && clear; n++) {
      f += ux; r += uy * up;
      if (f < 0 || f >= FILES || r < 0 || r >= FILES) break;
      const t = r * FILES + f;
      if (n >= lo && fn(t, true)) return true;
      if (cells[t].length > h) clear = false; // it may jump a stack of its own height or lower
    }
  }
  return false;
}

/** How a stone of height h at cell `from` may meet cell `to`: "step" onto an empty cell, "take" the top stone, "stack" on it. */
function meets(cells, from, to, seat) {
  const h = cells[from].length, g = cells[to].length, out = [];
  if (!g) return ["step"];
  if (g > h) return out; // a taller stack is out of reach
  const top = cells[to][g - 1];
  if (ownerOf9(top) !== seat) out.push("take");
  if (g < TALL && kindOf9(top) !== CMD) out.push("stack"); // nothing stands on a Commander
  return out;
}

export function commanderAt(cells, seat) {
  for (let i = 0; i < CELLS; i++) { const c = cells[i]; if (c.length && c[c.length - 1] === stone9(seat, CMD)) return i; }
  return -1;
}
/** Can a stone of `by` take the top stone of cell `at` right now? */
export function attacked(cells, at, by) {
  for (let i = 0; i < CELLS; i++) {
    const c = cells[i];
    if (!c.length || ownerOf9(c[c.length - 1]) !== by || i === at) continue;
    if (reach(cells, i, (t) => t === at && cells[at].length <= c.length)) return true;
  }
  return false;
}
export const inCheck = (p, seat) => { const m = commanderAt(p.cells, seat); return m >= 0 && attacked(p.cells, m, 1 - seat); };

/** The area a seat may drop into: from its own edge up to its most advanced stone. */
export function dropArea(cells, seat) {
  let edge = seat === 0 ? -1 : FILES;
  for (let i = 0; i < CELLS; i++) if (cells[i].some((st) => ownerOf9(st) === seat)) edge = seat === 0 ? Math.max(edge, rankOf(i)) : Math.min(edge, rankOf(i));
  return edge;
}
const homeRank = (seat, r) => (seat === 0 ? r <= 2 : r >= FILES - 3);

/** Cells after a move (the arrays touched are copied). A move: place, drop, or move with how and turn. */
function applyCells(cells, m, seat) {
  const out = cells.slice();
  if (m.do === "place" || m.do === "drop") { out[m.to] = [...cells[m.to], stone9(seat, m.kind)]; return out; }
  const from = cells[m.from], top = from[from.length - 1];
  out[m.from] = from.slice(0, -1);
  if (m.how === "take") out[m.to] = [...cells[m.to].slice(0, -1), top];
  else {
    let stack = [...cells[m.to], top];
    if (m.turn) { const at = stack.length - 1 - m.turn; stack = stack.slice(); stack[at] = stone9(seat, kindOf9(stack[at])); }
    out[m.to] = stack;
  }
  return out;
}

/** Moves that are open before the check rule: the board moves of the seat's top stones, and drops. */
export function loose(p, seat) {
  const out = [], { cells } = p;
  for (let i = 0; i < CELLS; i++) {
    const c = cells[i];
    if (!c.length || ownerOf9(c[c.length - 1]) !== seat) continue;
    const env = kindOf9(c[c.length - 1]) === ENVOY;
    reach(cells, i, (to) => {
      for (const how of meets(cells, i, to, seat)) {
        out.push({ do: "move", from: i, to, how });
        if (env && how === "stack") for (const turn of [1, 2]) {
          const under = cells[to][cells[to].length - turn];
          if (under !== undefined && ownerOf9(under) !== seat && kindOf9(under) !== CMD && p.hand[seat][kindOf9(under)] > 0) out.push({ do: "move", from: i, to, how, turn });
        }
      }
      return false;
    });
  }
  const area = dropArea(cells, seat);
  for (let to = 0; to < CELLS; to++) {
    const r = rankOf(to), g = cells[to].length;
    if (seat === 0 ? r > area : r < area) continue;
    if (g >= TALL || (g && (ownerOf9(cells[to][g - 1]) !== seat || kindOf9(cells[to][g - 1]) === CMD))) continue;
    for (let k = 0; k < KINDS9; k++) if (p.hand[seat][k] > 0 && k !== CMD) out.push({ do: "drop", kind: k, to });
  }
  return out;
}

/** The legal moves of the seat to move. */
export function legal9(p) {
  if (p.over) return [];
  const seat = p.seat;
  if (p.phase === "place") {
    const out = [];
    for (let to = 0; to < CELLS; to++) {
      const g = p.cells[to].length;
      if (!homeRank(seat, rankOf(to)) || g >= TALL || (g && (ownerOf9(p.cells[to][g - 1]) !== seat || kindOf9(p.cells[to][g - 1]) === CMD))) continue;
      for (let k = 0; k < KINDS9; k++) if (p.hand[seat][k] > 0 && !(k === CMD && g)) out.push({ do: "place", kind: k, to });
    }
    if (commanderAt(p.cells, seat) >= 0) out.push({ do: "done" });
    return out;
  }
  const mine = loose(p, seat), out = [];
  for (const m of mine) {
    const after = applyCells(p.cells, m, seat), me = commanderAt(after, seat);
    if (me >= 0 && attacked(after, me, 1 - seat)) continue; // you may not leave your Commander to be taken
    out.push(m);
  }
  return out;
}

const key = (p) => p.cells.map((c) => c.join(",")).join("/") + "|" + p.hand.map((h) => h.join(",")).join("/") + "|" + p.seat;
function again(p) { const k = key(p); p.seen = { ...p.seen, [k]: (p.seen?.[k] || 0) + 1 }; return p.seen[k]; }

/** The book decides who goes first by dropping a stone at the centre; here the dice do, and that seat sets up first and moves first. */
export function setup9(dice) {
  const first = dice ? dice.below(2) : 0;
  return { kind: "nine", seats: 2, first, seat: first, south: 0, cells: Array.from({ length: CELLS }, () => []), hand: [[...COUNT9], [...COUNT9]], done: [false, false], phase: "place", ply: 0, began: 0, round: 1, quiet: 0, rule: RULE9, last: null, over: null, seen: {} };
}

/** Play a move: { position, events }. Places and drops use a stone of the hand; a move may take, stack, or (an Envoy) turn a stone. */
export function make9(before, m) {
  const p = { ...before, cells: before.cells.slice(), hand: before.hand.map((h) => h.slice()), done: before.done.slice() }, seat = before.seat, events = [];
  p.ply = before.ply + 1;
  if (m.do === "done") {
    p.done[seat] = true;
    events.push({ kind: "done", seat });
    p.seat = p.done[1 - seat] ? seat : 1 - seat;
    if (p.done[0] && p.done[1]) { p.phase = "play"; p.seat = p.first; p.began = p.ply; events.push({ kind: "begin" }); again(p); }
    p.last = null;
    return { position: p, events };
  }
  if (m.do === "place" || m.do === "drop") {
    p.hand[seat][m.kind]--;
    p.cells = applyCells(before.cells, m, seat);
    events.push({ kind: m.do, seat, stone: stone9(seat, m.kind), to: m.to });
    p.last = { from: -1, to: m.to };
    if (m.do === "place") p.seat = p.done[1 - seat] ? seat : 1 - seat;
    else p.seat = 1 - seat;
  } else {
    const top = before.cells[m.from].at(-1);
    if (m.how === "take") events.push({ kind: "take", seat, stone: top, from: m.from, to: m.to, taken: before.cells[m.to].at(-1) });
    else events.push({ kind: m.how === "stack" ? "stack" : "move", seat, stone: top, from: m.from, to: m.to });
    if (m.turn) {
      const under = before.cells[m.to][before.cells[m.to].length - m.turn];
      p.hand[seat][kindOf9(under)]--;
      events.push({ kind: "turn", seat, stone: under, to: m.to });
    }
    p.cells = applyCells(before.cells, m, seat);
    p.last = { from: m.from, to: m.to };
    p.seat = 1 - seat;
  }
  return { position: p, events };
}

/** The game's step: make9, then the ends (a trapped Commander, no move, a fourth repeat, the safety end). */
export function apply9(before, m) {
  const { position: p, events } = make9(before, m);
  if (p.phase === "place") return { position: p, events };
  const end = (winners, why) => { p.over = { winners, why }; events.push({ kind: "end", winners, why }); };
  const check = inCheck(p, p.seat);
  if (check) events.push({ kind: "threat", seat: p.seat });
  if (!legal9(p).length) end([1 - p.seat], check ? "the rival Commander is trapped" : "the rival has no legal move");
  else if (again(p) >= REPEAT9) end([0, 1], `the same position came ${REPEAT9} times`);
  else if (p.ply - p.began >= LONGEST9) end([0, 1], `the game reached its longest, ${LONGEST9 / 2} turns each`);
  return { position: p, events };
}
