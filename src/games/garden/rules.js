// SPDX-License-Identifier: AGPL-3.0-or-later
// The garden game (working name; early). Two gardeners share a hex bed round a pond. Five kinds of plant stand on one wheel:
// each links with the kinds either side of it, overgrows the kind two steps on, and is overgrown by the kind two steps back.
// A turn sows a plant from your pouch, or shifts one of yours in a straight line; a shift may end on a rival plant it
// overgrows, which goes back to its owner's pouch. Two of your plants on one line with nothing between, of linking kinds,
// are linked, and a shift that makes a new link earns one free sow. Close a chain of links right round the pond to win;
// otherwise, at the turn limit, the count decides. The second gardener may swap sides after the first sow.
// Traditional is the genre as it is remembered: a wide bed, home beds to sow from, long shifts, most links at the end.
// Capo is our own quick game: a smaller bed, sow on any rim cell, short shifts, points at the end. Custom is every switch.
// Version 3: Traditional plays as the original (no swap, the first plant on your own home bed, each kind its own reach); a
// Stone and a Stake for each gardener, set in place of a free sow (pieces); and Custom switches: the opening, entry by gates,
// facing kinds barred, the count when a pouch is empty, and a ring that need not win.
import { hexBoard } from "../hex.js";
import { allowsOf, movesOf, setupOf, stepOf } from "./grid.js";

export const NONE = -1, STONE = 2, KINDS = 5, EACH = 3, POND = 1, WIN = 1000000; // a Stone stands in the bed's owner list as 2, with no kind
/** How far a shift goes, for each kind, when the reach switch says "kind". */
export const REACH = [2, 3, 4, 2, 3];
/** The kinds, in order round the wheel. Working names. */
export const PLANTS = ["Reed", "Fern", "Sedge", "Thistle", "Clover"];
/** Two kinds link when they stand side by side on the wheel. */
export const linking = (a, b) => (a - b + KINDS) % KINDS === 1 || (b - a + KINDS) % KINDS === 1;
/** A kind overgrows the kind two steps on round the wheel. */
export const overgrows = (a, b) => (b - a + KINDS) % KINDS === 2;
/** What the rule sets set. Custom takes each of these as it is given. */
export const SWITCHES = {
  size: { values: [4, 5], normal: 5 }, // the bed's radius: 61 or 91 cells, the pond in the middle
  sowing: { values: ["beds", "rim"], normal: "beds" }, // beds: your three home beds; rim: any empty cell on the edge
  reach: { values: [2, 3, 4, "kind"], normal: 3 }, // how far a shift may go; "kind": each kind its own (REACH)
  span: { values: [3, 4, 5, 10], normal: 10 }, // how far apart two plants may stand and still link: 10 is any length on these beds
  bonus: { values: [true, "any", false], normal: true }, // a shift that makes a new link earns a free sow; with "any", a sow that makes one does too (but not the free sow itself)
  overgrow: { values: ["pouch", "removed", "off"], normal: "pouch" }, // what happens to an overgrown plant
  limit: { values: [16, 24, 32, 40, 60], normal: 40 }, // turns each
  score: { values: ["links", "points"], normal: "links" }, // at the limit: links standing, or 1 a link standing and 2 an overgrowth
  swap: { values: [true, false], normal: true }, // the second gardener may take the first sow as their own
  called: { values: [true, false], normal: true }, // the game says when a gardener can close the ring with one move
  first: { values: [0, 1, 2], normal: 1 }, // at the count, the first gardener adds this much, as the second has the last move
  tie: { values: ["shared", "second"], normal: "second" }, // equal counts: the garden is shared, or goes to the second gardener (with first 1, the first's half link)
  hedge: { values: [false, true], normal: false }, // a link grows a hedge: the rival may not sow on the cells between its plants, or shift onto or through them
  opening: { values: ["any", "home"], normal: "any" }, // the first plant of the game: on any empty cell, or only where you may sow
  pieces: { values: [false, true], normal: false }, // each gardener holds a Stone and a Stake, set in place of a free sow
  entry: { values: ["beds", "gates"], normal: "beds" }, // gates: you may sow only on the corner cell of each of your corners
  facing: { values: [false, true], normal: false }, // no move may leave two opposed kinds on one line with nothing between (a shift that overgrows is let off)
  end: { values: ["limit", "reserve"], normal: "limit" }, // reserve: the count also comes when a gardener ends a turn with an empty pouch
  ring: { values: [true, false], normal: true }, // a ring round the pond wins; off, it does not
};
const normal = () => Object.fromEntries(Object.entries(SWITCHES).map(([k, v]) => [k, v.normal]));
const SETS = {
  // Traditional (classic) plays its fan rule set on its own board (grid.js, ruling 199). The old Traditional on this bed is Custom with
  // swap off, opening "home", reach "kind" and ties shared, and stays playable as it was from the shelf (src/shelf/garden/v3).
  ours: (o) => ({ ...normal(), size: 4, sowing: "rim", reach: 2, limit: o.rounds, score: "points", bonus: "any", hedge: true, first: 0, tie: "shared" }), // tuned by bot series: see tools/garden.mjs
};

// ---- the bed: cells, lines, the pond, the rim, home beds and the six parts round the pond ----
const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]]; // round the compass: d and d + 3 are opposite ways
const beds = new Map();
/** The bed of a radius, worked out once. */
export function bedOf(radius) {
  if (beds.has(radius)) return beds.get(radius);
  const b = hexBoard(radius), at = new Map(b.cells.map(([q, r], i) => [`${q},${r}`, i]));
  const ring = b.cells.map(([q, r]) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)));
  const step = b.cells.map(([q, r]) => DIRS.map(([a, c]) => at.get(`${q + a},${r + c}`) ?? NONE));
  const pond = ring.map((d) => d <= POND), rim = ring.map((d) => d === radius);
  const turn = b.cells.map(([q, r]) => at.get(`${-r},${q + r}`)); // a sixth of a turn round the pond: corner k goes to corner k + 1
  // each gardener's home beds: alternate corners of the rim, each with the rim cells beside it
  const home = [0, 1].map((s) => {
    const mine = b.cells.map(() => false);
    b.corners.forEach((c, k) => { if (k % 2 === s) for (const x of [c, ...b.near[c].filter((m) => rim[m])]) mine[x] = true; });
    return mine;
  });
  // the part round the pond a cell is in: the wedge between direction k and direction k + 1
  const sector = b.cells.map(([q, r]) => {
    for (let k = 0; k < 6; k++) {
      const [x1, y1] = DIRS[k], [x2, y2] = DIRS[(k + 1) % 6], a = q * y2 - r * x2, c = x1 * r - y1 * q; // the determinant is 1
      if (a >= 1 && c >= 0) return k;
    }
    return NONE;
  });
  // the lines of the bed along the three axes, each cut by the pond: a link only ever joins two plants next to each other on one of these
  const segs = [], segOf = [0, 1, 2].map(() => b.cells.map(() => NONE));
  for (let d = 0; d < 3; d++) for (let c = 0; c < b.size; c++) {
    if (pond[c] || segOf[d][c] !== NONE) continue;
    let s = c;
    for (let x = step[s][d + 3]; x !== NONE && !pond[x]; x = step[s][d + 3]) s = x; // back to the start of the line
    const line = [];
    for (let x = s; x !== NONE && !pond[x]; x = step[x][d]) { segOf[d][x] = segs.length; line.push(x); }
    segs.push({ d, cells: line });
  }
  // the gates: the corner cell of each of a gardener's corners
  const gate = [0, 1].map((s) => { const mine = b.cells.map(() => false); b.corners.forEach((c, k) => { if (k % 2 === s) mine[c] = true; }); return mine; });
  const made = Object.freeze({ radius, size: b.size, cells: b.cells, near: b.near, corners: b.corners, ring, step, pond, rim, turn, home, gate, sector, segs, segOf });
  beds.set(radius, made);
  return made;
}
export const boardOf = (p) => bedOf(p.rule.size);
/** Where a gardener may sow after the opening: the flags of their gates, their home beds or the rim. */
export const entryOf = (p, seat) => { const g = boardOf(p); return p.rule.entry === "gates" ? g.gate[seat] : p.rule.sowing === "rim" ? g.rim : g.home[seat]; };
export const nameOf = (p, i) => { const [q, r] = boardOf(p).cells[i], R = p.rule.size; return String.fromCharCode(65 + r + R) + (q + R + 1 + Math.min(0, r)); };

// ---- links, chains and the ring ----
/** The links on one line of the bed: two plants of one gardener next to each other on it, of linking kinds, no further apart than the span. */
function linksOn(p, seat, seg, out) {
  const cells = seg.cells, span = p.rule.span;
  let last = NONE, at = 0;
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (p.owner[c] === NONE) continue;
    if (last !== NONE && p.owner[c] === seat && p.owner[last] === seat && i - at <= span && linking(p.kind[c], p.kind[last])) out.push([last, c, seg.d]);
    last = c; at = i;
  }
  return out;
}
/** A gardener's links: [a, b, direction], each once. Two of their plants on one line with nothing between, of linking kinds. */
export function linksOf(p, seat) {
  const out = [];
  for (const seg of boardOf(p).segs) linksOn(p, seat, seg, out);
  return out;
}
/**
 * Does a link cross the line from a point inside the pond, (1/2, 1/4) in the bed's own coordinates, going on in the first
 * direction? Counted in quarters, so in whole numbers. A chain that closes round the pond crosses it an odd number of times.
 */
export function crosses(g, a, b) {
  const [qa, ra] = g.cells[a], [qb, rb] = g.cells[b];
  if ((ra <= 0) === (rb <= 0)) return 0;
  const x1 = 4 * qa, y1 = 4 * ra, x2 = 4 * qb, y2 = 4 * rb, d = y2 - y1, n = x1 * d + (x2 - x1) * (1 - y1) - 2 * d;
  return n * d > 0 ? 1 : 0;
}
/** A chain of a gardener's links that goes right round the pond, as its cells in order; or null. */
export function ringOf(p, seat, links = linksOf(p, seat)) {
  const g = boardOf(p), near = new Map();
  for (const [a, b] of links) {
    const w = crosses(g, a, b);
    if (!near.has(a)) near.set(a, []);
    if (!near.has(b)) near.set(b, []);
    near.get(a).push([b, w]);
    near.get(b).push([a, w]);
  }
  const side = new Map(), up = new Map();
  const path = (c) => { const out = []; for (let x = c; x !== undefined; x = up.get(x)) out.push(x); return out; };
  for (const start of [...near.keys()].sort((x, y) => x - y)) {
    if (side.has(start)) continue;
    side.set(start, 0);
    const list = [start];
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      for (const [x, w] of near.get(c)) {
        if (!side.has(x)) { side.set(x, side.get(c) ^ w); up.set(x, c); list.push(x); continue; }
        if ((side.get(c) ^ side.get(x) ^ w) === 0) continue;
        // two ways round: the walk from c back to the start and from x back to it, joined where they meet
        const pc = path(c), px = path(x), seen = new Set(pc);
        const meet = px.find((y) => seen.has(y));
        return [...pc.slice(0, pc.indexOf(meet) + 1), ...px.slice(0, px.indexOf(meet)).reverse()];
      }
    }
  }
  return null;
}
/** How far round the pond a gardener's best chain reaches: the six parts it touches, plants and lines both; and the links. */
export function meterOf(p, seat, links = linksOf(p, seat)) {
  const g = boardOf(p), root = new Map(), find = (c) => { while (root.get(c) !== c) c = root.get(c); return c; };
  for (let c = 0; c < p.owner.length; c++) if (p.owner[c] === seat) root.set(c, c);
  for (const [a, b] of links) root.set(find(a), find(b));
  const parts = new Map(), add = (c, k) => { const r = find(c); parts.set(r, (parts.get(r) || 0) | (1 << k)); };
  for (const [a, b, d] of links) for (let x = a; ; x = g.step[x][d]) { add(a, g.sector[x]); if (x === b) break; }
  for (const c of root.keys()) add(c, g.sector[c]);
  let best = 0, mask = 0;
  for (const m of parts.values()) { let n = 0; for (let k = 0; k < 6; k++) if (m & (1 << k)) n++; if (n > best) { best = n; mask = m; } }
  return { links: links.length, parts: best, mask };
}
export const plantsOf = (p, seat) => p.owner.reduce((n, o) => n + (o === seat ? 1 : 0), 0);
export const pouchOf = (p, seat) => p.pouch[seat].reduce((n, k) => n + k, 0);
/** What the count at the limit counts: links standing, and in points 2 for each overgrowth as well. */
export const scoreOf = (p, seat) => linksOf(p, seat).length + (p.rule.score === "points" ? 2 * p.took[seat] : 0) + (seat === 0 ? p.rule.first ?? 0 : 0);

// ---- moves ----
/** The empty cells a gardener may sow on. */
export function sowable(p, seat, hedged = hedgesOf(p, 1 - seat)) {
  const g = boardOf(p), out = [], open = p.rule.opening === "any" && p.done === 0, ok = entryOf(p, seat); // opening "any": the first sow of the game may go on any cell (with the swap on, a choice worth swapping for, or not)
  for (let c = 0; c < p.owner.length; c++) if (p.owner[c] === NONE && !g.pond[c] && !hedged[c] && (open || ok[c])) out.push(c);
  return out;
}
/** The empty cells a gardener may set their Stone on: any but the pond and the cells under their rival's hedges. */
export function stoneCells(p, seat, hedged = hedgesOf(p, 1 - seat)) {
  const g = boardOf(p), out = [];
  for (let c = 0; c < p.owner.length; c++) if (p.owner[c] === NONE && !g.pond[c] && !hedged[c]) out.push(c);
  return out;
}
/** The cells under a gardener's hedges, when hedges are on: the empty cells between two plants they have linked. Their rival may not sow there or shift onto or through them. */
export function hedgesOf(p, seat) {
  const g = boardOf(p), out = new Uint8Array(p.owner.length);
  if (!p.rule.hedge) return out;
  for (const [a, b, d] of linksOf(p, seat)) for (let x = g.step[a][d]; x !== b; x = g.step[x][d]) out[x] = 1;
  return out;
}
/** Where a plant may shift: along a line through empty cells, up to the reach; the last may hold a rival plant it overgrows. */
export function shiftsFrom(p, c, hedged = hedgesOf(p, 1 - p.owner[c])) {
  const g = boardOf(p), out = [], seat = p.owner[c], reach = p.rule.reach === "kind" ? REACH[p.kind[c]] : p.rule.reach;
  for (let d = 0; d < 6; d++) {
    let x = c;
    for (let n = 0; n < reach; n++) {
      x = g.step[x][d];
      if (x === NONE || g.pond[x] || hedged[x]) break;
      if (p.owner[x] === NONE) { out.push(x); continue; }
      // a Stone stops a shift; a staked plant is not overgrown
      if (p.owner[x] !== seat && p.owner[x] !== STONE && p.stake[p.owner[x]] !== x && p.rule.overgrow !== "off" && overgrows(p.kind[c], p.kind[x])) out.push(x);
      break;
    }
  }
  return out;
}
/**
 * Would this sow or shift leave two plants of opposed kinds (one overgrows the other), whoever owns them, on one line with
 * nothing between? Only the pairs it makes are read: the new plant with the first plant each way, and the two plants a vacated
 * cell leaves side by side. A Stone, the pond or the edge is something between. A shift that ends by overgrowing is let off.
 */
export function faces(p, m) {
  if (m.do === "shift" && p.owner[m.to] !== NONE) return false;
  const g = boardOf(p), mine = m.do === "sow" ? m.kind : p.kind[m.from];
  const look = (c) => (c === m.to ? mine : c === m.from ? -1 : p.owner[c] === NONE ? -1 : p.owner[c] === STONE ? -2 : p.kind[c]); // a kind, -1 empty, -2 a Stone
  const first = (c, d) => { for (let x = g.step[c][d]; x !== NONE && !g.pond[x]; x = g.step[x][d]) { const k = look(x); if (k !== -1) return k; } return -2; };
  const opposed = (a, b) => a >= 0 && b >= 0 && (overgrows(a, b) || overgrows(b, a));
  for (let d = 0; d < 6; d++) if (opposed(mine, first(m.to, d))) return true;
  if (m.do === "shift") for (let d = 0; d < 3; d++) if (opposed(first(m.from, d), first(m.from, d + 3))) return true;
  return false;
}
/** Every sow and shift open to a gardener, whether or not it is their turn; with `piece`, their Stone and Stake too (set in place of a free sow). */
export function movesFor(p, seat, { sow = true, shift = true, piece = false } = {}) {
  const out = [], hedged = hedgesOf(p, 1 - seat), bar = p.rule.facing;
  if (sow) {
    const cells = sowable(p, seat, hedged);
    for (let k = 0; k < KINDS; k++) if (p.pouch[seat][k] > 0) for (const to of cells) { const m = { do: "sow", kind: k, to }; if (!bar || !faces(p, m)) out.push(m); }
  }
  if (shift) for (let c = 0; c < p.owner.length; c++) if (p.owner[c] === seat) for (const to of shiftsFrom(p, c, hedged)) { const m = { do: "shift", from: c, to }; if (!bar || !faces(p, m)) out.push(m); }
  if (piece && p.rule.pieces) {
    if (p.held[seat][0]) for (const to of stoneCells(p, seat, hedged)) out.push({ do: "stone", to });
    if (p.held[seat][1]) for (let c = 0; c < p.owner.length; c++) if (p.owner[c] === seat) out.push({ do: "stake", to: c });
  }
  return out;
}
/**
 * Would this sow or shift close a ring for the gardener? Only the lines through the cells it changes are read again, on the
 * bed itself, which is put back as it was before this returns. `base` is the gardener's links as they stand.
 */
function ringsAfter(p, seat, m, base) {
  const g = boardOf(p), cells = m.do === "sow" ? [m.to] : [m.from, m.to], was = cells.map((c) => [p.owner[c], p.kind[c]]);
  if (m.do === "sow") { p.owner[m.to] = seat; p.kind[m.to] = m.kind; } else { p.owner[m.to] = seat; p.kind[m.to] = p.kind[m.from]; p.owner[m.from] = NONE; p.kind[m.from] = NONE; }
  const hit = new Set();
  for (const c of cells) for (let d = 0; d < 3; d++) if (g.segOf[d][c] !== NONE) hit.add(g.segOf[d][c]);
  const links = base.filter(([a, , d]) => !hit.has(g.segOf[d][a]));
  for (const k of hit) linksOn(p, seat, g.segs[k], links);
  const ring = ringOf(p, seat, links);
  cells.forEach((c, i) => { [p.owner[c], p.kind[c]] = was[i]; });
  return !!ring;
}
/** The moves that would close a ring for a gardener at once, if it were their turn. With `one`, stop at the first. */
export function closers(p, seat, one = false) {
  const out = [];
  if (!p.rule.ring || plantsOf(p, seat) + (pouchOf(p, seat) ? 1 : 0) < 4) return out; // the shortest ring has four plants
  const q = { ...p, owner: [...p.owner], kind: [...p.kind], seat }, base = linksOf(q, seat), g = boardOf(p), span = p.rule.span, ends = new Map();
  /** The kinds of the gardener's plants a plant sown on a cell would meet first along its six ways, within the span. */
  const near = (c) => {
    if (ends.has(c)) return ends.get(c);
    const kinds = [];
    for (let d = 0; d < 6; d++) {
      let x = g.step[c][d], n = 1;
      while (x !== NONE && !g.pond[x] && q.owner[x] === NONE) { x = g.step[x][d]; n++; }
      if (x !== NONE && q.owner[x] === seat && n <= span) kinds.push(q.kind[x]);
    }
    ends.set(c, kinds);
    return kinds;
  };
  for (const m of movesFor(q, seat)) {
    // a sow closes a ring only through the new plant, so it must link twice there
    if (m.do === "sow" && near(m.to).filter((k) => linking(k, m.kind)).length < 2) continue;
    if (ringsAfter(q, seat, m, base)) { out.push(m); if (one) break; }
  }
  return out;
}

const copy = (p) => ({ ...p, owner: [...p.owner], kind: [...p.kind], pouch: p.pouch.map((x) => [...x]), took: [...p.took], made: [...p.made], warned: [...p.warned], held: p.held.map((x) => [...x]), stake: [...p.stake] });
const key = (a, b) => (a < b ? `${a}.${b}` : `${b}.${a}`);

/** Put a sow or shift on the bed, nothing more: no turn passes and no ring is looked for. */
function place(before, m) {
  const p = copy(before), s = p.seat, events = [];
  if (m.do === "stone") {
    p.owner[m.to] = STONE; p.held[s][0] = 0;
    events.push({ kind: "stone", seat: s, at: m.to });
    return { position: p, events, fresh: 0 };
  }
  if (m.do === "stake") {
    p.stake[s] = m.to; p.held[s][1] = 0;
    events.push({ kind: "stake", seat: s, at: m.to, plant: p.kind[m.to] });
    return { position: p, events, fresh: 0 };
  }
  if (m.do === "sow") {
    p.owner[m.to] = s; p.kind[m.to] = m.kind; p.pouch[s][m.kind] -= 1;
    events.push({ kind: "sow", seat: s, plant: m.kind, at: m.to });
    const fresh = linksOf(p, s).filter(([a, b]) => a === m.to || b === m.to).length; // every link of the new plant is new
    if (fresh) { p.made[s] += fresh; events.push({ kind: "link", seat: s, n: fresh }); }
    return { position: p, events, fresh };
  }
  const had = new Set(linksOf(before, s).map(([a, b]) => key(a === m.from ? m.to : a, b === m.from ? m.to : b))), plant = p.kind[m.from];
  if (p.owner[m.to] !== NONE) {
    const was = p.owner[m.to], lost = p.kind[m.to];
    if (p.rule.overgrow === "pouch") p.pouch[was][lost] += 1;
    p.took[s] += 1;
    events.push({ kind: "overgrow", seat: s, plant, was, lost, at: m.to, back: p.rule.overgrow === "pouch" });
  }
  p.owner[m.to] = s; p.kind[m.to] = plant; p.owner[m.from] = NONE; p.kind[m.from] = NONE;
  if (p.stake[s] === m.from) p.stake[s] = m.to; // the Stake goes with its plant
  events.unshift({ kind: "shift", seat: s, plant, from: m.from, at: m.to });
  const fresh = linksOf(p, s).filter(([a, b]) => !had.has(key(a, b))).length; // a link carried along by the shifted plant is not new
  if (fresh) { p.made[s] += fresh; events.push({ kind: "link", seat: s, n: fresh }); }
  return { position: p, events, fresh };
}

function finish(p, winners, why, events) {
  p.over = { winners, why };
  events.push({ kind: "end", winners, why });
}

/**
 * One move, with what follows it: the ring, the free sow, the turn passing and the limit. `call` also says when a
 * gardener has come within one move of closing (the bots leave it out: it does not change the game).
 */
export function step(before, m, call = false) {
  let made;
  if (m.do === "swap") {
    // the second gardener takes the first sow as their own: the bed turns a sixth round, so it stands on their side, and the pouches change hands
    const g = boardOf(before), p = copy(before);
    p.owner = p.owner.map(() => NONE); p.kind = p.kind.map(() => NONE);
    before.owner.forEach((o, c) => { if (o !== NONE) { p.owner[g.turn[c]] = o === STONE ? STONE : 1 - o; p.kind[g.turn[c]] = before.kind[c]; } });
    p.pouch = [before.pouch[1], before.pouch[0]].map((x) => [...x]);
    p.held = [before.held[1], before.held[0]].map((x) => [...x]);
    p.stake = [before.stake[1], before.stake[0]].map((c) => (c === NONE ? NONE : g.turn[c]));
    made = { position: p, events: [{ kind: "swap", seat: p.seat }], fresh: 0 };
  } else if (m.do === "skip" || m.do === "pass") made = { position: copy(before), events: [{ kind: m.do, seat: before.seat }], fresh: 0 };
  else made = place(before, m);
  const { position: p, events, fresh } = made, s = p.seat;
  p.offer = false;
  const mine = p.rule.ring ? ringOf(p, s) : null, theirs = mine || !p.rule.ring ? null : ringOf(p, 1 - s);
  if (mine || theirs) {
    const w = mine ? s : 1 - s;
    events.push({ kind: "ring", seat: w, cells: mine || theirs });
    finish(p, [w], "closed a ring round the pond", events);
    return { position: p, events };
  }
  if (fresh && (m.do === "shift" ? p.rule.bonus : p.rule.bonus === "any" && !before.free) && (p.rule.pieces ? movesFor(p, s, { shift: false, piece: true }).length : pouchOf(p, s) && sowable(p, s).length)) { // with pieces, the free sow is a choice: a plant, the Stone or the Stake
    p.free = true;
    events.push({ kind: "free", seat: s });
    return { position: p, events };
  }
  p.free = false;
  if (m.do !== "swap") p.done += 1; // a swap is not counted among the turns: the first gardener, now on the other side, still has the last move
  const spent = p.rule.end === "reserve" && m.do !== "swap" && pouchOf(p, s) === 0; // reserve: the count also comes when a gardener ends a turn with an empty pouch
  if (p.done >= 2 * p.rounds || spent) {
    const a = scoreOf(p, 0), b = scoreOf(p, 1), what = p.rule.score === "points" ? "points" : "links", when = p.done >= 2 * p.rounds ? "at the end" : "once a pouch ran empty";
    const shared = a === b && p.rule.tie !== "second";
    finish(p, shared ? [0, 1] : [a > b ? 0 : 1], shared ? `had as many ${what} ${when}` : a === b ? `had as many ${what} ${when}, and equal counts go to the second gardener` : `had the most ${what} ${when}`, events);
    return { position: p, events };
  }
  p.seat = 1 - s;
  p.round = Math.floor(p.done / 2) + 1;
  p.offer = p.rule.swap && p.done === 1 && m.do !== "swap";
  if (call && p.rule.called) {
    for (const x of [p.seat, 1 - p.seat]) {
      const now = closers(p, x, true).length > 0;
      if (now && !p.warned[x]) events.push({ kind: "threat", seat: x });
      p.warned[x] = now ? 1 : 0;
    }
  }
  return { position: p, events };
}

export const garden = {
  id: "garden", version: "4", // 4: Traditional plays its fan rule set one to one, on its own board (grid.js, ruling 199)
  options: {
    style: { values: ["classic", "ours", "custom"], normal: "ours" }, seats: { values: [2], normal: 2 }, rounds: { values: [16, 24, 32], normal: 24 },
    ...SWITCHES,
  },

  setup(o) {
    if (o.style === "classic") return setupOf(o, { board: "grid" }); // Traditional: the fan rule set's board and pieces
    const rule = SETS[o.style] ? SETS[o.style](o) : Object.fromEntries(Object.keys(SWITCHES).map((k) => [k, o[k]]));
    const g = bedOf(rule.size), none = () => g.cells.map(() => NONE);
    return {
      style: o.style, classic: o.style !== "ours", rule, seats: 2, owner: none(), kind: none(), pouch: [0, 1].map(() => Array(KINDS).fill(EACH)),
      took: [0, 0], made: [0, 0], warned: [0, 0], held: [0, 1].map(() => (rule.pieces ? [1, 1] : [0, 0])), stake: [NONE, NONE], seat: 0, done: 0, round: 1, rounds: rule.limit, free: false, offer: false, over: null,
    };
  },
  turn: (p) => (p.over ? null : p.seat),

  /** A sow or a shift; after a move that made a link, a free sow (with pieces, or a Stone or a Stake) or a skip; for the second gardener's first turn, a swap too. */
  moves(p) {
    if (p.over) return [];
    if (p.grid) return movesOf(p);
    if (p.free) return [...movesFor(p, p.seat, { shift: false, piece: true }), { do: "skip" }];
    const out = movesFor(p, p.seat);
    if (p.offer) out.push({ do: "swap" });
    return out.length ? out : [{ do: "pass" }];
  },

  /** The quick test of one move, the same answer as finding it in the list. */
  allows(p, m) {
    if (p.over || !m || typeof m !== "object" || Array.isArray(m)) return false;
    if (p.grid) return allowsOf(p, m);
    const s = p.seat, keys = Object.keys(m).sort().join(), n = p.owner.length, cell = (c) => Number.isInteger(c) && c >= 0 && c < n;
    if (m.do === "swap") return keys === "do" && !p.free && !!p.offer;
    if (m.do === "skip") return keys === "do" && !!p.free;
    if (m.do === "pass") return keys === "do" && !p.free && !p.offer && movesFor(p, s).length === 0;
    if (m.do === "sow") return keys === "do,kind,to" && Number.isInteger(m.kind) && m.kind >= 0 && m.kind < KINDS && cell(m.to) && p.pouch[s][m.kind] > 0 && sowable(p, s).includes(m.to) && !(p.rule.facing && faces(p, m));
    if (m.do === "shift") return keys === "do,from,to" && !p.free && cell(m.from) && cell(m.to) && p.owner[m.from] === s && shiftsFrom(p, m.from, hedgesOf(p, 1 - s)).includes(m.to) && !(p.rule.facing && faces(p, m));
    if (m.do === "stone") return keys === "do,to" && !!p.free && p.rule.pieces && !!p.held[s][0] && cell(m.to) && stoneCells(p, s).includes(m.to);
    if (m.do === "stake") return keys === "do,to" && !!p.free && p.rule.pieces && !!p.held[s][1] && cell(m.to) && p.owner[m.to] === s;
    return false;
  },
  apply: (before, m) => (before.grid ? stepOf(before, m) : step(before, m, true)),
  result: (p) => p.over,
};
