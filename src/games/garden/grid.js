// SPDX-License-Identifier: AGPL-3.0-or-later
// Floral Harmony, Traditional (rules version 4, ruling 199): the garden game as its family's most widely played fan rule set
// plays it, one to one, under our own names. Two gardeners on a round board of line crossings, 17 points across, with four
// gates at the ends of the midlines and a ring of central gardens, two warm and two pale, round a centre point.
// Each gardener has six blooms of three each on a circle of harmony (three warm, three pale; each reaches its own distance),
// two rare blooms (one of each), and four garden tools chosen before play from two of each kind.
// A turn plants a bloom from the reserve in an open gate, or arranges a bloom on the board: up, down, left and right along
// the lines, turning as it likes, never over another piece, never onto a gate, and never to rest wholly inside a garden of
// the other colour. Two of a gardener's blooming pieces of neighbouring places on the circle, on one line with nothing
// between, are in harmony; blooms opposite on the circle clash, and no move may leave any two clashing on an open line. A
// bloom may capture a rival bloom it clashes with by landing on it; captured pieces leave the game. An arrangement that
// makes a new harmony earns one bonus: a tool, a rare bloom in an open gate, or (with nothing growing in a gate) a bloom.
// The first to close a chain of harmonies right round the centre point, without touching it, wins; when a gardener plays
// their last bloom, the gardener with more harmonies across the midlines wins. Names, outlines and look are ours.
// Readings where the fan rules are silent or unsure (see docs/decisions.md, ruling 199): the gardens are the diamond of
// points no more than 7 steps from the centre, split by the midlines, its edge and the midlines open to every bloom; a rare
// bloom traps and harmonises whether or not it is in a gate (only blooming pieces form harmony); a gardener who cannot move
// passes; a game still going after 150 turns each is decided as if a last bloom had been played.

export const NONE = -1;
/** The pieces: 0 to 5 the six blooms in order round the circle of harmony (0 to 2 warm, 3 to 5 pale; reach 3, 4, 5 in each
 *  colour), 6 and 7 the two rare blooms, 8 to 11 the four tools. Our own names. */
export const NAMES = ["Poppy", "Peony", "Dahlia", "Daisy", "Yarrow", "Snowdrop", "Moonflower", "Foxglove", "Stone", "Pinwheel", "Bramble", "Raft"];
export const BLOOMS = 6, MOON = 6, FOX = 7, ROCK = 8, WHEEL = 9, KNOT = 10, RAFT = 11, PIECES = 12, TOOLS = [ROCK, WHEEL, KNOT, RAFT];
export const REACH = [3, 4, 5, 3, 4, 5, 2, 6];
export const EACH = 3, TOOLS_EACH = 2, TOOLS_CHOSEN = 4, LIMIT = 150;
export const warm = (k) => k >= 0 && k < 3, pale = (k) => k >= 3 && k < 6, basic = (k) => k >= 0 && k < BLOOMS, flower = (k) => k >= 0 && k < ROCK;
/** Neighbours on the circle of harmony are in harmony; opposites clash. Rare blooms and tools never clash. */
export const harmonious = (a, b) => basic(a) && basic(b) && ((a - b + 6) % 6 === 1 || (b - a + 6) % 6 === 1);
export const clashing = (a, b) => basic(a) && basic(b) && (a - b + 6) % 6 === 3;

// ---- the board: 249 points in rows of 9, 11, 13, 15 and then 17, top to bottom; the first gardener sits at the bottom ----
const HALF = [4, 5, 6, 7, 8, 8, 8, 8, 8, 8, 8, 8, 8, 7, 6, 5, 4]; // half the width of each row, from y = 8 down to y = -8
const ROUND = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]]; // the eight points round one, clockwise from the top
let board = null;
/** The board, worked out once. Zones: "gate", "warm", "pale" (wholly inside a central garden), "open" (the neutral garden, the gardens' edge and the midlines). */
export function gridOf() {
  if (board) return board;
  const cells = [], at = new Map();
  HALF.forEach((h, r) => { const y = 8 - r; for (let x = -h; x <= h; x++) { at.set(`${x},${y}`, cells.length); cells.push([x, y]); } });
  const id = (x, y) => at.get(`${x},${y}`) ?? NONE;
  const gate = cells.map(([x, y]) => (x === 0 && Math.abs(y) === 8) || (y === 0 && Math.abs(x) === 8));
  const zone = cells.map(([x, y], i) => (gate[i] ? "gate" : Math.abs(x) + Math.abs(y) >= 7 || x === 0 || y === 0 ? "open" : x * y > 0 ? "warm" : "pale"));
  const step = cells.map(([x, y]) => [id(x, y + 1), id(x + 1, y), id(x, y - 1), id(x - 1, y)]);
  const round = cells.map(([x, y]) => ROUND.map(([a, b]) => id(x + a, y + b)));
  const lines = [];
  for (let y = 8; y >= -8; y--) lines.push(cells.map((_, i) => i).filter((i) => cells[i][1] === y)); // rows, left to right
  for (let x = -8; x <= 8; x++) lines.push(cells.map((_, i) => i).filter((i) => cells[i][0] === x).sort((a, b) => cells[b][1] - cells[a][1])); // columns, top to bottom
  const row = cells.map(([, y]) => 8 - y), col = cells.map(([x]) => 17 + x + 8);
  const gates = cells.map((_, i) => i).filter((i) => gate[i]), centre = id(0, 0);
  const home = [id(0, -8), id(0, 8)]; // the gate nearest each gardener
  board = Object.freeze({ grid: true, size: cells.length, cells, id, gate, zone, step, round, lines, row, col, gates, centre, home });
  return board;
}
/** May this piece rest on this point, by the gardens? Only the six blooms are kept out of the other colour's gardens. */
export const fits = (g, k, c) => !(warm(k) && g.zone[c] === "pale") && !(pale(k) && g.zone[c] === "warm");
/** A point's name: a letter for the row from the top, a number for the column from the left. */
export const pointName = (c) => { const [x, y] = gridOf().cells[c]; return String.fromCharCode(65 + 8 - y) + (x + 9); };

// ---- what stands where ----
export const blooming = (p, c) => p.owner[c] !== NONE && flower(p.kind[c]) && !gridOf().gate[c];
export const growing = (p, seat) => gridOf().gates.some((c) => p.owner[c] === seat && flower(p.kind[c]));
const wild = (p, seat) => p.owner.some((o, c) => o === seat && p.kind[c] === MOON && blooming(p, c)); // a gardener's Foxglove runs wild while their Moonflower blooms
/** Rival blooms on the eight points round a gardener's Foxglove are trapped: they may not be arranged. */
export function trapped(p, c) {
  const g = gridOf(), seat = p.owner[c];
  return flower(p.kind[c]) && g.round[c].some((x) => x !== NONE && p.kind[x] === FOX && p.owner[x] === 1 - seat);
}
/** May the piece on `a` capture the piece on `b` by landing on it? */
export function captures(p, a, b) {
  const ka = p.kind[a], kb = p.kind[b], sa = p.owner[a];
  if (p.owner[b] !== 1 - sa || !flower(kb) || !blooming(p, b)) return false;
  if (ka === FOX && wild(p, sa)) return true; // a wild Foxglove captures any rival bloom
  if (kb === FOX && wild(p, 1 - sa)) return flower(ka); // and any rival bloom may capture it
  return clashing(ka, kb);
}

/** Walk each line, calling back with each two pieces on it with nothing between (an empty gate counts as something between). */
function pairs(p, each) {
  const g = gridOf();
  for (let l = 0; l < g.lines.length; l++) {
    let last = NONE;
    for (const c of g.lines[l]) {
      if (p.owner[c] !== NONE) { if (last !== NONE) each(last, c, l); last = c; } else if (g.gate[c]) last = NONE;
    }
  }
}
/** Is any pair of blooming blooms clashing on an open line, whoever owns them? */
export function clash(p) {
  let found = false;
  pairs(p, (a, b) => { if (!found && clashing(p.kind[a], p.kind[b]) && blooming(p, a) && blooming(p, b)) found = true; });
  return found;
}
/** The harmonies standing for a gardener, as [a, b, line]: blooming, on a line with no Stone, neither beside a Bramble. A
 *  Moonflower is in harmony with every bloom on its line, whoever's, and the harmony is the bloom's owner's. */
export function harmoniesOf(p, seat) {
  const g = gridOf(), stoned = new Set(), knotted = new Uint8Array(g.size), out = [];
  p.kind.forEach((k, c) => {
    if (k === ROCK) { stoned.add(g.row[c]); stoned.add(g.col[c]); }
    if (k === KNOT) for (const x of g.round[c]) if (x !== NONE) knotted[x] = 1;
  });
  pairs(p, (a, b, l) => {
    if (stoned.has(l) || knotted[a] || knotted[b] || !blooming(p, a) || !blooming(p, b)) return;
    const ka = p.kind[a], kb = p.kind[b];
    const both = p.owner[a] === seat && p.owner[b] === seat && harmonious(ka, kb);
    const moon = (ka === MOON && basic(kb) && p.owner[b] === seat) || (kb === MOON && basic(ka) && p.owner[a] === seat);
    if (both || moon) out.push([a, b, l]);
  });
  return out;
}
/** Does a harmony cross the ray from the centre going right (and a hair up)? Only an up-and-down harmony right of the centre can. */
const crossing = (g, a, b) => { const [xa, ya] = g.cells[a], [xb, yb] = g.cells[b]; return xa === xb && xa > 0 && Math.min(ya, yb) <= 0 && Math.max(ya, yb) > 0 ? 1 : 0; };
const touches = (g, a, b) => { const [xa, ya] = g.cells[a], [xb, yb] = g.cells[b]; return (ya === 0 && yb === 0 && xa * xb <= 0) || (xa === 0 && xb === 0 && ya * yb <= 0); };
/** A chain of a gardener's harmonies right round the centre point, not touching it, as its points in order; or null. */
export function ringOf(p, seat, list = harmoniesOf(p, seat)) {
  const g = gridOf(), near = new Map(), add = (a, b, w) => { if (!near.has(a)) near.set(a, []); near.get(a).push([b, w]); };
  for (const [a, b] of list) if (!touches(g, a, b)) { const w = crossing(g, a, b); add(a, b, w); add(b, a, w); }
  const side = new Map(), up = new Map(), path = (c) => { const out = []; for (let x = c; x !== undefined; x = up.get(x)) out.push(x); return out; };
  for (const start of [...near.keys()].sort((x, y) => x - y)) {
    if (side.has(start)) continue;
    side.set(start, 0);
    const queue = [start];
    for (let i = 0; i < queue.length; i++) {
      const c = queue[i];
      for (const [x, w] of near.get(c)) {
        if (!side.has(x)) { side.set(x, side.get(c) ^ w); up.set(x, c); queue.push(x); continue; }
        if ((side.get(c) ^ side.get(x) ^ w) === 0) continue;
        const pc = path(c), px = path(x), seen = new Set(pc), meet = px.find((y) => seen.has(y));
        return [...pc.slice(0, pc.indexOf(meet) + 1), ...px.slice(0, px.indexOf(meet)).reverse()];
      }
    }
  }
  return null;
}
/** Harmonies across the midlines: the two pieces in neighbouring quarters of the board, neither on a midline. */
export function acrossOf(p, seat, list = harmoniesOf(p, seat)) {
  const g = gridOf();
  return list.filter(([a, b]) => { const [xa, ya] = g.cells[a], [xb, yb] = g.cells[b]; return xa && ya && xb && yb && (Math.sign(xa) !== Math.sign(xb) || Math.sign(ya) !== Math.sign(yb)); }).length;
}
/** Which quarter a point is in (0 to 3), or -1 on a midline. */
const quarter = (g, c) => { const [x, y] = g.cells[c]; return x && y ? (x > 0 ? (y > 0 ? 0 : 1) : y > 0 ? 3 : 2) : -1; };
/** The most quarters of the board any one chain of a gardener's harmonies reaches: four is a ring's worth. */
export function quartersOf(p, seat, list = harmoniesOf(p, seat)) {
  const g = gridOf(), up = new Map(), root = (c) => { while (up.get(c) !== c) c = up.get(c); return c; };
  for (const [a, b] of list) { if (!up.has(a)) up.set(a, a); if (!up.has(b)) up.set(b, b); up.set(root(a), root(b)); }
  const seen = new Map();
  for (const c of up.keys()) { const q = quarter(g, c); if (q < 0) continue; const r = root(c); seen.set(r, (seen.get(r) || 0) | (1 << q)); }
  let best = 0;
  for (const m of seen.values()) best = Math.max(best, [0, 1, 2, 3].filter((k) => m & (1 << k)).length);
  return best;
}
export const bloomsLeft = (p, seat) => p.reserve[seat].slice(0, BLOOMS).reduce((n, k) => n + k, 0);

// ---- moves ----
/** Where a piece on `c` may be arranged to: along the lines through empty points (an empty gate may be passed but not rested
 *  on), turning as it likes, up to its reach; the last step may land on a rival piece it captures. */
export function arrangesFrom(p, c) {
  const g = gridOf(), k = p.kind[c], reach = REACH[k], out = [];
  if (!flower(k) || trapped(p, c)) return out;
  const dist = new Map([[c, 0]]), queue = [c], hit = new Set();
  for (let i = 0; i < queue.length; i++) {
    const x = queue[i], d = dist.get(x);
    if (d >= reach) continue;
    for (const y of g.step[x]) {
      if (y === NONE || dist.has(y)) continue;
      if (p.owner[y] !== NONE) { if (!hit.has(y) && captures(p, c, y) && fits(g, k, y)) { hit.add(y); out.push(y); } continue; }
      dist.set(y, d + 1); queue.push(y);
      if (!g.gate[y] && fits(g, k, y)) out.push(y);
    }
  }
  return out;
}
const copy = (p) => ({ ...p, owner: [...p.owner], kind: [...p.kind], reserve: p.reserve.map((x) => [...x]), took: [...p.took], made: [...p.made] });

/** Put one move on a copy of the board, nothing more. Returns the copy, its events, and what was captured or swept away. */
function put(before, m) {
  const g = gridOf(), p = copy(before), s = p.seat, events = [];
  if (m.do === "plant") {
    p.owner[m.to] = s; p.kind[m.to] = m.kind; p.reserve[s][m.kind] -= 1;
    events.push({ kind: "plant", seat: s, piece: m.kind, at: m.to });
  } else if (m.do === "arrange") {
    const piece = p.kind[m.from];
    events.push({ kind: "arrange", seat: s, piece, from: m.from, at: m.to });
    if (p.owner[m.to] !== NONE) { events.push({ kind: "capture", seat: s, piece, was: p.owner[m.to], lost: p.kind[m.to], at: m.to }); p.took[s] += 1; }
    p.owner[m.to] = s; p.kind[m.to] = piece; p.owner[m.from] = NONE; p.kind[m.from] = NONE;
  } else if (m.do === "tool") {
    p.reserve[s][m.kind] -= 1;
    events.push({ kind: "tool", seat: s, piece: m.kind, at: m.to, ...(m.dest !== undefined ? { dest: m.dest } : {}) });
    if (m.kind === WHEEL) {
      const ring = g.round[m.to], was = ring.map((x) => [p.owner[x], p.kind[x]]);
      ring.forEach((x) => { p.owner[x] = NONE; p.kind[x] = NONE; });
      ring.forEach((x, i) => { if (was[i][0] !== NONE) { const y = ring[(i + 1) % 8]; p.owner[y] = was[i][0]; p.kind[y] = was[i][1]; } });
      p.owner[m.to] = s; p.kind[m.to] = WHEEL;
    } else if (m.kind === RAFT) {
      if (m.dest === undefined) { events.push({ kind: "swept", lost: p.kind[m.to], was: p.owner[m.to], at: m.to }); p.owner[m.to] = NONE; p.kind[m.to] = NONE; } // a Raft on a tool takes both away
      else { p.owner[m.dest] = p.owner[m.to]; p.kind[m.dest] = p.kind[m.to]; p.owner[m.to] = s; p.kind[m.to] = RAFT; }
    } else { p.owner[m.to] = s; p.kind[m.to] = m.kind; }
  }
  return { position: p, events };
}
/** Can a gardener make any move at all, here? An open gate and a bloom to plant is enough; otherwise any arrangement. */
function canMove(p, seat) {
  const g = gridOf();
  if (bloomsLeft(p, seat) > 0 && g.gates.some((c) => p.owner[c] === NONE)) return true;
  const q = { ...p, seat };
  for (let c = 0; c < g.size; c++) if (p.owner[c] === seat) for (const to of arrangesFrom(p, c)) if (!clash(put(q, { do: "arrange", from: c, to }).position)) return true;
  return false;
}
/** A move is legal when it leaves no clash and leaves the rival a move to make. */
const fair = (p, m) => { const q = put(p, m).position; return !clash(q) && canMove(q, 1 - p.seat); };
/** Is this point free for a tool? Empty and not a gate. */
const open = (p, c) => p.owner[c] === NONE && !gridOf().gate[c];
/** Would a Pinwheel on `c` turn the eight points round it legally: no Stone among them, nothing turned off the board, onto
 *  or out of a gate, or a bloom into the other colour's garden (the clash is checked after). */
function turns(p, c) {
  const g = gridOf(), ring = g.round[c];
  for (let i = 0; i < 8; i++) {
    const x = ring[i];
    if (x === NONE || p.owner[x] === NONE) continue;
    const y = ring[(i + 1) % 8];
    if (p.kind[x] === ROCK || y === NONE || g.gate[x] || g.gate[y] || !fits(g, p.kind[x], y)) return false;
  }
  return !ring.some((x) => x !== NONE && p.kind[x] === ROCK);
}
/** The bonus choices open to the gardener to move, before the clash and the rival's move are checked. */
function bonusMoves(p) {
  const g = gridOf(), s = p.seat, out = [], gates = g.gates.filter((c) => p.owner[c] === NONE);
  for (const k of [0, 1, 2, 3, 4, 5, MOON, FOX]) if (p.reserve[s][k] > 0 && (k >= BLOOMS || !growing(p, s))) for (const to of gates) out.push({ do: "plant", kind: k, to });
  for (const k of TOOLS) {
    if (!p.reserve[s][k]) continue;
    if (k === RAFT) {
      for (let c = 0; c < g.size; c++) {
        if (p.owner[c] === NONE) continue;
        if (p.kind[c] >= ROCK) out.push({ do: "tool", kind: RAFT, to: c });
        else if (blooming(p, c)) for (const d of g.round[c]) if (d !== NONE && open(p, d) && fits(g, p.kind[c], d)) out.push({ do: "tool", kind: RAFT, to: c, dest: d });
      }
    } else for (let c = 0; c < g.size; c++) if (open(p, c) && (k !== WHEEL || turns(p, c))) out.push({ do: "tool", kind: k, to: c });
  }
  return out;
}
/** Every legal move for the gardener to move. */
export function movesOf(p) {
  if (p.over) return [];
  const s = p.seat, g = gridOf();
  if (p.phase === "tools") {
    const out = [];
    for (let a = 0; a <= 2; a++) for (let b = 0; b <= 2; b++) for (let c = 0; c <= 2; c++) { const d = TOOLS_CHOSEN - a - b - c; if (d >= 0 && d <= 2) out.push({ do: "tools", pick: [a, b, c, d] }); }
    return out;
  }
  if (p.phase === "opening") return [0, 1, 2, 3, 4, 5].map((k) => ({ do: "open", kind: k }));
  if (p.bonus) return [...bonusMoves(p).filter((m) => fair(p, m)), { do: "skip" }];
  const out = [];
  if (bloomsLeft(p, s) > 0) for (const to of g.gates) if (p.owner[to] === NONE) for (let k = 0; k < BLOOMS; k++) if (p.reserve[s][k] > 0) { const m = { do: "plant", kind: k, to }; if (fair(p, m)) out.push(m); }
  for (let c = 0; c < g.size; c++) if (p.owner[c] === s) for (const to of arrangesFrom(p, c)) { const m = { do: "arrange", from: c, to }; if (fair(p, m)) out.push(m); }
  return out.length ? out : [{ do: "pass" }];
}
const same = (a, b) => a.do === b.do && a.kind === b.kind && a.to === b.to && a.from === b.from && a.dest === b.dest && (a.pick || []).join() === (b.pick || []).join();
/** The quick test of one move: the same answer as finding it in the list. */
export function allowsOf(p, m) {
  if (!m || typeof m !== "object" || Array.isArray(m)) return false;
  return movesOf(p).some((x) => same(x, m) && Object.keys(x).length === Object.keys(m).length);
}

const key = (a, b) => (a < b ? `${a}.${b}` : `${b}.${a}`);
function finish(p, winners, why, events) { p.over = { winners, why }; events.push({ kind: "end", winners, why }); }
/** The count when a last bloom is played (or the turns run out): more harmonies across the midlines wins; equal is a tie. */
function count(p, why, events) {
  const a = acrossOf(p, 0), b = acrossOf(p, 1);
  events.push({ kind: "count", across: [a, b] });
  finish(p, a === b ? [0, 1] : [a > b ? 0 : 1], a === b ? `had as many harmonies across the midlines ${why}` : `had more harmonies across the midlines ${why}`, events);
}
/** One move and what follows it: the rings, the bonus, the last bloom, the turn passing. */
export function stepOf(before, m) {
  const g = gridOf(), s = before.seat;
  if (m.do === "tools") {
    const p = copy(before);
    m.pick.forEach((n, i) => { p.reserve[s][TOOLS[i]] = n; });
    const events = [{ kind: "tools", seat: s, pick: [...m.pick] }];
    if (s === 1) p.seat = 0; else p.phase = "opening";
    return { position: p, events };
  }
  if (m.do === "open") {
    const p = copy(before);
    for (const x of [0, 1]) { p.owner[g.home[x]] = x; p.kind[g.home[x]] = m.kind; p.reserve[x][m.kind] -= 1; }
    p.phase = "play";
    return { position: p, events: [{ kind: "open", seat: s, piece: m.kind, at: [...g.home] }] };
  }
  const bonus = before.bonus;
  const had = m.do === "arrange" ? new Set(harmoniesOf(before, s).map(([a, b]) => key(a === m.from ? m.to : a, b === m.from ? m.to : b))) : null;
  const { position: p, events } = m.do === "skip" || m.do === "pass" ? { position: copy(before), events: [{ kind: m.do, seat: s }] } : put(before, m);
  p.bonus = false;
  const rings = [0, 1].map((x) => ringOf(p, x));
  if (rings[0] || rings[1]) {
    const w = rings[s] && rings[1 - s] ? [0, 1] : rings[s] ? [s] : [1 - s];
    for (const x of w) events.push({ kind: "ring", seat: x, cells: rings[x] });
    finish(p, w, w.length === 2 ? "both closed a ring round the centre" : "closed a ring round the centre", events);
    return { position: p, events };
  }
  if (had) {
    const fresh = harmoniesOf(p, s).filter(([a, b]) => !had.has(key(a, b))).length;
    if (fresh) {
      p.made[s] += fresh;
      events.push({ kind: "harmony", seat: s, n: fresh });
      if (bonusMoves(p).some((x) => fair(p, x))) { p.bonus = true; events.push({ kind: "bonus", seat: s }); return { position: p, events }; }
    }
  }
  if (m.do === "plant" && m.kind < BLOOMS && bloomsLeft(p, s) === 0) { count(p, "once a last bloom was played", events); return { position: p, events }; }
  p.done += 1;
  if (p.done >= 2 * LIMIT) { count(p, `after ${LIMIT} turns each`, events); return { position: p, events }; }
  p.seat = 1 - s;
  p.round = Math.floor(p.done / 2) + 1;
  if (bonus && m.do !== "skip" && m.do !== "pass") { /* the bonus was the end of the turn */ }
  return { position: p, events };
}
/** A new game: the second gardener chooses their tools first, then the first; the first chooses the opening bloom and moves first. */
export function setupOf(o, rule) {
  const g = gridOf(), none = () => g.cells.map(() => NONE), reserve = () => [...Array(BLOOMS).fill(EACH), 1, 1, 0, 0, 0, 0];
  return { grid: true, style: o.style, classic: true, rule, seats: 2, owner: none(), kind: none(), reserve: [reserve(), reserve()], took: [0, 0], made: [0, 0], phase: "tools", seat: 1, done: 0, round: 1, rounds: LIMIT, bonus: false, over: null };
}
