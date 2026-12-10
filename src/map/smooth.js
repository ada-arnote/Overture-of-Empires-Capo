// SPDX-License-Identifier: AGPL-3.0-or-later
// Smoothing for the map's lines (p132): Chaikin's corner cutting, done once when a map is unpacked, so province fills,
// borders, coasts and rivers come out rounded instead of pointy. Looks only: no rule reads any of it, and the map file
// is untouched, so province ids, neighbours and saves are as before.

/**
 * A line with its corners cut, rounds times: each segment's quarter and three-quarter points take the place of its ends.
 * An open line keeps its two ends exactly, so arcs that meet at a joint still meet there and shared borders stay shared.
 * A closed line (first point equal to the last) is cut all the way round and closed again. pts: [[x, y], ...].
 */
export function chaikin(pts, rounds = 2) {
  let line = pts;
  for (let n = 0; n < rounds && line.length > 2; n++) {
    const closed = line[0][0] === line[line.length - 1][0] && line[0][1] === line[line.length - 1][1];
    const out = closed ? [] : [line[0]], last = line.length - 2;
    for (let i = 0; i <= last; i++) {
      const [ax, ay] = line[i], [bx, by] = line[i + 1];
      if (closed || i > 0) out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25]);
      if (closed || i < last) out.push([ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    out.push(closed ? out[0] : line[line.length - 1]);
    line = out;
  }
  return line;
}
