// SPDX-License-Identifier: AGPL-3.0-or-later
// The bots for Traditional (the nine-by-nine game of gungi.js). A search to a count of positions, never to time, so the same
// position and seed give the same move on any device, in a worker or not: iterative deepening of a negamax with alpha-beta,
// on loose moves (a move that leaves the Commander open is answered by taking it), moves tried by what they take.
// Setup is a plain plan: the book's usual shape, mirrored by the dice, with a stone or two kept back to drop.
import { BULWARK, CELLS, CMD, ENVOY, FILES, FUSILIER, GATE, GLIDER, GUARD, KINDS9, LANCER, MARCHER, MORTAR, BOWMAN, PEBBLE9, RIDER, SCOUT, at9, attacked, commanderAt, dropArea, kindOf9, legal9, make9, nameOf9, NAMES9, ownerOf9, rankOf, inCheck } from "./gungi.js";
import { loose } from "./gungi.js";

export const WIN9 = 1000000;
/** What a stone is worth, by kind. */
export const WORTH9 = [0, 90, 82, 46, 40, 36, 36, 34, 30, 12, 46, 40, 36, 52];

/** The setup plan: [kind, file, rows in from the own edge]; the Mortar waits in the hand. */
const PLAN = [
  [CMD, 4, 0], [GLIDER, 3, 0], [BULWARK, 5, 0], [GUARD, 2, 0], [GUARD, 6, 0], [SCOUT, 1, 0], [SCOUT, 7, 0], [RIDER, 0, 0], [RIDER, 8, 0],
  [ENVOY, 4, 1], [GATE, 3, 1], [GATE, 5, 1], [MARCHER, 2, 1], [MARCHER, 6, 1], [FUSILIER, 1, 1], [BOWMAN, 7, 1], [LANCER, 0, 1], [LANCER, 8, 1],
  [LANCER, 4, 2], [PEBBLE9, 1, 2], [PEBBLE9, 3, 2], [PEBBLE9, 5, 2], [PEBBLE9, 7, 2], [BOWMAN, 2, 2],
];
/** One placement or the Done: the next stone of the plan not yet on the board (mirrored by the dice at the first stone). */
export function placing9(p, dice) {
  const s = p.seat, all = legal9(p), glider = p.cells.findIndex((c) => c.includes(s * KINDS9 + GLIDER));
  const mirror = glider >= 0 ? (glider % FILES === 5 ? 1 : 0) : dice.below(2); // the Glider settles which way the plan is drawn
  const cellOf = (f, d) => at9(mirror ? FILES - 1 - f : f, s === 0 ? d : FILES - 1 - d);
  for (const [kind, f, d] of PLAN) {
    const to = cellOf(f, d), has = p.cells[to].some((st) => ownerOf9(st) === s && kindOf9(st) === kind);
    if (has) continue;
    const m = all.find((x) => x.do === "place" && x.kind === kind && x.to === to);
    if (m) return m;
  }
  const filled = all.find((x) => x.do === "place");
  if (filled && p.hand[s].reduce((a, b) => a + b, 0) > 1 && !p.cells.some((c, i) => c.length === 0 && rankOf(i) === (s === 0 ? 2 : 6))) return filled;
  return all.find((x) => x.do === "done") ?? all[0];
}

const advance = (seat, i) => (seat === 0 ? rankOf(i) : FILES - 1 - rankOf(i));
/** The count of a position for the seat to move: stones (kind, tier, hand), a little for advancing and the middle. */
export function evaluate9(p, seat = p.seat) {
  let v = 0;
  for (let i = 0; i < CELLS; i++) {
    const c = p.cells[i];
    for (let k = 0; k < c.length; k++) {
      const st = c[k], o = ownerOf9(st), kd = kindOf9(st), top = k === c.length - 1;
      let x = kd === CMD ? 0 : WORTH9[kd] * (top ? 1 : 0.6) + (top ? 7 * k : 0);
      if (top && kd !== CMD && kd !== BULWARK && kd !== GLIDER) x += 1.5 * advance(o, i) + 2 * (4 - Math.abs(4 - (i % FILES)));
      if (top && kd === CMD) x -= 3 * advance(o, i);
      v += o === seat ? x : -x;
    }
  }
  for (let k = 1; k < KINDS9; k++) v += 0.8 * WORTH9[k] * (p.hand[seat][k] - p.hand[1 - seat][k]);
  return Math.round(v);
}

const order = (p, ms) => {
  const score = (m) => {
    if (m.do === "drop") return 8;
    if (m.how === "take") return 100 + WORTH9[kindOf9(p.cells[m.to].at(-1))] - WORTH9[kindOf9(p.cells[m.from].at(-1))] / 8 + (m.turn ? 5 : 0);
    if (m.turn) return 60;
    if (m.how === "stack") return 20;
    return 10;
  };
  return ms.map((m) => [score(m), m]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
};

function stream(seed) {
  let a = seed >>> 0 || 0x9e3779b9;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return (t ^ (t >>> 14)) >>> 0; };
}

/** The search: o { depth, budget, noise, seed }. Returns { move, score } and yields now and then so a page can draw. */
export function* thinking9(p, o = {}) {
  const roots = legal9(p);
  if (!roots.length) return { move: null, score: -WIN9 };
  const rnd = stream(o.seed || 1), noise = o.noise || 0, jit = new Map(roots.map((m) => [m, noise ? rnd() % (noise + 1) : 0]));
  let nodes = 0, best = roots[0], bestScore = -Infinity, stop = false;
  const budget = o.budget || 1e9;
  const seen = p.seen || {};
  function search(q, depth, alpha, beta, ply) {
    nodes++;
    const me = q.seat;
    const foe = commanderAt(q.cells, 1 - me);
    if (foe >= 0 && attacked(q.cells, foe, me)) return WIN9 - ply; // their Commander can be taken
    if (depth <= 0) return evaluate9(q, me);
    if (nodes > budget) { stop = true; return evaluate9(q, me); }
    let ms = loose(q, me);
    if (!ms.length) return -WIN9 + ply;
    ms = order(q, ms);
    let top = -Infinity;
    for (const m of ms) {
      const r = make9(q, m).position;
      const v = -search(r, depth - 1, -beta, -alpha, ply + 1);
      if (stop) return top === -Infinity ? v : top;
      if (v > top) top = v;
      if (top > alpha) alpha = top;
      if (alpha >= beta) break;
    }
    return top;
  }
  const maxDepth = o.depth || 8;
  for (let d = 1; d <= maxDepth; d++) {
    let rb = null, rs = -Infinity, alpha = -Infinity;
    for (const m of order(p, roots)) {
      const r = make9(p, m).position;
      // a position that has been seen is worth a draw to the one who would repeat it
      const rep = (seen[repKey(r)] || 0) >= 2;
      const v = rep ? 0 : -search(r, d - 1, -WIN9 * 2, -alpha, 1) + jit.get(m);
      if (stop) break;
      if (v > rs) { rs = v; rb = m; }
      if (rs > alpha) alpha = rs - noise;
      yield;
    }
    if (stop) break;
    best = rb; bestScore = rs;
    if (Math.abs(rs) > WIN9 - 100 || nodes > budget) break;
  }
  if (bestScore === -Infinity) { // not even depth one finished: take the first order
    best = order(p, roots)[0]; bestScore = 0;
  }
  return { move: best, score: bestScore };
}
const repKey = (p) => p.cells.map((c) => c.join(",")).join("/") + "|" + p.hand.map((h) => h.join(",")).join("/") + "|" + p.seat;

/** A sentence for a hint: why a move is good. */
export function why9(p, m) {
  const q = make9(p, m).position, name = (st) => NAMES9[kindOf9(st)], s = p.seat;
  const parts = [];
  if (!legal9(q).length && inCheck(q, 1 - s)) return "It traps the rival Commander: they have no legal move left.";
  if (inCheck(p, s)) parts.push("your Commander is open, and this makes it safe");
  if (m.how === "take") parts.push(`it takes their ${name(p.cells[m.to].at(-1))} on ${nameOf9(m.to)}`);
  if (m.turn) parts.push(`the Envoy turns the ${name(p.cells[m.to].at(-m.turn))} to your side`);
  else if (m.how === "stack") parts.push(`it climbs to tier ${p.cells[m.to].length + 1}, so its reach grows`);
  if (m.do === "drop") parts.push(`it brings a ${NAMES9[m.kind]} back from your hand to ${nameOf9(m.to)}`);
  if (inCheck(q, 1 - s)) parts.push("it puts the rival Commander in reach, so they must answer");
  if (!parts.length) return "Nothing to take this turn; this is the bot's best by its count of the board.";
  const text = parts.join(", and ");
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}
