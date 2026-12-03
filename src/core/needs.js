// SPDX-License-Identifier: AGPL-3.0-or-later
// needs: an optional list on saves and links naming the desktop-only features a table uses ("custom-map", say).
// Readers learned it before any writer uses it (ruling 161), so a desktop save or link opens in every build that
// came after. The gate (gate.js) judges it; everything else carries it and ignores it.
// It is advisory: a link's check covers its moves, not its header. Taking needs away only leaves the options to judge.

const NAME = /^[a-z][a-z0-9-]{0,31}$/, MOST = 8;

/** The list as given, checked: up to 8 short lower-case names, no repeats. Returns null if it is not one. */
export function readNeeds(x) {
  if (!Array.isArray(x) || x.length > MOST || !x.every((n) => typeof n === "string" && NAME.test(n))) return null;
  return new Set(x).size === x.length ? [...x] : null;
}
