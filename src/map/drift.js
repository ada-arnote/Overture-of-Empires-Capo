// SPDX-License-Identifier: AGPL-3.0-or-later
// p122: models that move for a moment, looks only: a ship over a sea crossing or a landing, and dice tumbling onto the table on the
// faces the rules threw. Pure: the poses at a moment and which moves go by sea, so they are tested alone (test/shipsdice.test.mjs).
// The board draws them (src/map/board.js, sail and toss); nothing here reads a seed or changes a game.

const clamp01 = (k) => Math.max(0, Math.min(1, k));
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);

/**
 * A ship k of the way (0 to 1) from a to b, each [x, y, z] in board units with z in cell tops: { x, y, z, turn, grow }. It puts
 * out from one shore, rides low on the water with a little rock, and comes in at the other; grow takes it in and out of sight at
 * the ends, so it never stands inside the land. sea: the water's height in cell tops.
 */
export function sailPose(k, a, b, sea = 0.2) {
  k = clamp01(k);
  const e = ease(k), out = Math.sin(Math.PI * k), base = a[2] + (b[2] - a[2]) * e;
  return {
    x: a[0] + (b[0] - a[0]) * e,
    y: a[1] + (b[1] - a[1]) * e,
    z: base * (1 - out) + sea * out + 0.03 * Math.sin(k * Math.PI * 6) * out,
    turn: Math.atan2(b[1] - a[1], b[0] - a[0]) + 0.05 * Math.sin(k * Math.PI * 5), // the bow is +x (src/map/models.js hull)
    grow: Math.min(1, 0.35 + k / 0.12 * 0.65, 0.35 + (1 - k) / 0.12 * 0.65),
  };
}

/**
 * A die k of the way through its tumble (0 to 1): { lift, spin }, lift in cell tops above where it lands, spin added to its turn.
 * It falls, bounces once and settles; at k = 1 both are 0, so it lies exactly as the board stands it, its face the one thrown.
 * i: which die, so that a pair does not spin as one. Before k = 0 it is not on the table at all (null).
 */
export function tossPose(k, i = 0) {
  if (k < 0) return null;
  k = clamp01(k);
  const fall = 0.5, lift = k < fall ? 2.6 * (1 - (k / fall) ** 2) : k < 0.8 ? 0.4 * Math.sin((Math.PI * (k - fall)) / (0.8 - fall)) : 0;
  return { lift, spin: (1 - k) ** 2 * (5 + (i % 3)) * (i % 2 ? -1 : 1) || 0 }; // || 0: never -0 at rest
}

/**
 * Concerto of Conquest: does a move or attack from one province to another go by sea? Only over a crossing, a link that is not a
 * shared border. Returns the crossing's index in b.links, or -1. b: the board (src/games/areas.js finish).
 */
export function crossingOf(b, from, to) {
  if (from === to || !b?.links || b.dry?.[from]?.includes(to)) return -1;
  return b.links.findIndex(([x, y]) => (x === from && y === to) || (x === to && y === from));
}

/**
 * The water a crossing spans on the picture, from the shore of `from` to the shore of `to`: [[x, y], [x, y]], or null when the move
 * is by land. at(fine): a small cell's point on the picture. Over the back of a flat world the ship sails off its own edge.
 */
export function crossingPath(b, at, from, to, width = 0) {
  const k = crossingOf(b, from, to), ends = k >= 0 ? b.ends?.[k] : null;
  if (!ends) return null;
  const [i, j] = b.of?.[ends[0]] === from ? ends : b.of?.[ends[1]] === from ? [ends[1], ends[0]] : ends, a = at(i), c = at(j);
  if (b.flat && width && Math.abs(c[0] - a[0]) > width / 2) return [a, [c[0] > a[0] ? 2 : width - 2, (a[1] + c[1]) / 2]];
  return [a, c];
}

/**
 * Land that changed hands with no foothold beside it: a landing from the sea. was, now: owners by cell (none < 0); near: each cell's
 * neighbours. A group of cells newly taken by one seat, none of them beside land that seat held before, counts once, at its
 * first cell; and only for a seat that held land before (a first spawn is not a landing). [{ seat, at }]
 */
export function landingsOf(was, now, near) {
  const held = new Set(was.filter((o) => o >= 0)), fresh = new Set(), out = [];
  now.forEach((o, i) => { if (o >= 0 && o !== was[i] && held.has(o)) fresh.add(i); });
  const done = new Set();
  for (const i of fresh) {
    if (done.has(i)) continue;
    const s = now[i], group = [i];
    let foothold = false;
    done.add(i);
    for (let g = 0; g < group.length; g++) for (const m of near[group[g]]) {
      if (was[m] === s) foothold = true;
      else if (fresh.has(m) && now[m] === s && !done.has(m)) { done.add(m); group.push(m); }
    }
    if (!foothold) out.push({ seat: s, at: i });
  }
  return out;
}
