// SPDX-License-Identifier: AGPL-3.0-or-later
// Frozen copy of tile rules version 4 from 262ca81 (src/games/tile/hints.js), changed only in its import paths. Do not edit: npm run check stops when it differs.
// Help for players that changes no rule: which features can no longer be finished by the tiles left (the trap warning),
// and the meadows as a map (which tiles each meadow covers, what it is worth now, who leads it).
// Whole numbers and plain counts; nothing here is random.
import { KINDS } from "./tiles.js";
import { fits, gridOf, regions } from "./rules.js";

const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
const RING = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
const key = (x, y) => (x + 4096) * 8192 + (y + 4096);

/** The tiles that may still come into play, bag, row and the hidden spares together, as a count for each kind. */
export function leftOf(p) {
  const n = KINDS.map(() => 0);
  for (const k of [...p.bag, ...p.row, ...(p.spare || [])]) n[k]++;
  return n;
}

/** The empty cells a lane, town or well needs filled before it is finished: [[x, y], ...], each once. */
export function openCells(laid, R, root) {
  const g = gridOf(laid), out = [], seen = new Set(), add = (x, y) => { const c = key(x, y); if (!g.has(c) && !seen.has(c)) { seen.add(c); out.push([x, y]); } };
  const i = R.info.get(root);
  for (const t of i.cells) {
    const [x, y, k, r] = laid[t];
    KINDS[k].feats.forEach((F, f) => {
      if (R.find(t * 8 + f) !== root) return;
      if (F.kind === "well") for (const [dx, dy] of RING) add(x + dx, y + dy);
      else for (const b of F.edges || []) { const e = (b + r) % 4; add(x + DX[e], y + DY[e]); }
    });
  }
  return out;
}

/** Does an empty cell touch the countryside on a side, so that what may be laid there is already held to something? */
export function touching(laid, x, y) { const g = gridOf(laid); return DX.some((dx, e) => g.has(key(x + dx, y + DY[e]))); }

/**
 * Can a lane, town or well never be finished now? True only when it is sure: some cell it needs, beside the countryside,
 * fits none of the tiles left, or it needs more cells than there are tiles left. A cell only gets harder to fill as tiles are laid round it and
 * the tiles left only get fewer, so a feature found stuck stays stuck: the warning is never wrong when it is shown.
 */
export function stuck(p, R, root, left = leftOf(p)) {
  const i = R.info.get(root);
  if (!i || i.kind === "meadow" || i.open === 0) return false;
  const cells = openCells(p.laid, R, root), total = left.reduce((a, b) => a + b, 0);
  if (cells.length > total) return true;
  // a cell that touches no tile yet (a corner round a well) is held to nothing so far, so it proves nothing
  return cells.some(([x, y]) => touching(p.laid, x, y) && !left.some((n, k) => n > 0 && [0, 1, 2, 3].some((r) => fits(p.laid, x, y, k, r))));
}

/**
 * What a move would trap: the features holding the mover's stewards after it that could be finished before it and
 * cannot after, including the one a new steward joins. [{ kind, tiles, fresh }], fresh when it holds the new steward.
 */
export function traps(game, p, m) {
  const s = p.seat, q = game.apply(p, m).position, before = regions(p), after = regions(q), leftBefore = leftOf(p), leftAfter = leftOf(q), out = [];
  const t = q.laid.length - 1;
  for (const [root, counts] of after.men) {
    if (!counts[s]) continue;
    const i = after.info.get(root);
    if (i.kind === "meadow" || !stuck(q, after, root, leftAfter)) continue;
    const fresh = m.put >= 0 && after.find(t * 8 + m.put) === root;
    // was it already stuck before this tile? then this move did not trap it (unless a new steward walks in)
    const olds = q.men.filter(([tt, f, ss]) => ss === s && tt < t && after.find(tt * 8 + f) === root).map(([tt, f]) => before.find(tt * 8 + f));
    if (!fresh && olds.length && olds.every((r) => stuck(p, before, r, leftBefore))) continue;
    out.push({ kind: i.kind, tiles: i.tiles, fresh });
  }
  return out;
}

/**
 * The meadows as a map: for every meadow feature on every tile, which meadow it is (by), and for each meadow its
 * tiles, its worth now, the stewards in it and who leads it. Numbered in the order their first tile was laid.
 */
export function meadows(p, worth) {
  const R = regions(p), list = [], index = new Map(), by = new Map();
  p.laid.forEach(([, , k], t) => KINDS[k].feats.forEach((F, f) => {
    if (F.kind !== "meadow") return;
    const root = R.find(t * 8 + f);
    if (!index.has(root)) {
      const i = R.info.get(root), counts = R.men.get(root) || Array(p.seats).fill(0), top = Math.max(0, ...counts);
      index.set(root, list.length);
      list.push({ n: list.length, root, cells: i.cells, worth: worth(R, i), counts, leaders: top > 0 ? counts.flatMap((n, s2) => (n === top ? [s2] : [])) : [] });
    }
    by.set(t * 8 + f, index.get(root));
  }));
  return { list, by };
}
