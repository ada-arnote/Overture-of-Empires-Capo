// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules the worker checks moves with: the very modules the pages play, and each game's older versions from the rules
// shelf (src/shelf), bundled in at deploy time. The versions and rules hashes come from the shared line (src/core/line.gen.js,
// made by node tools/manifest.mjs --gen): nothing here is kept by hand. test/room.test.mjs fails if a game's module and the
// line ever disagree. A version the pages have and the worker does not is refused by name, so deploy again after each rules change.
import { LINE, RULES, SHELF } from "../../src/core/line.gen.js";
import { banners } from "../../src/games/banners/rules.js";
import { fable } from "../../src/games/fable/rules.js";
import { glass } from "../../src/games/glass/rules.js";
import { inch } from "../../src/games/inch/rules.js";
import { VERSIONS as BANNERS } from "../../src/shelf/banners/index.js";
import { VERSIONS as FABLE } from "../../src/shelf/fable/index.js";
import { VERSIONS as GLASS } from "../../src/shelf/glass/index.js";
import { VERSIONS as INCH } from "../../src/shelf/inch/index.js";

/** The table games rooms serve, each in its current version. */
export const CURRENT = [banners, fable, glass, inch];
/** Every game object the worker holds: the current versions first, then the shelf's older ones. */
export const GAMES = [...CURRENT, ...BANNERS, ...FABLE, ...GLASS, ...INCH];
export { LINE };

/** The line's { version, hash } for a game's version, or null when the line does not name it. */
export function lineOf(id, version) {
  const v = String(version);
  if (Object.hasOwn(RULES, id) && RULES[id].version === v) return { version: v, hash: RULES[id].hash };
  const old = Object.hasOwn(SHELF, id) ? SHELF[id].find((x) => x.version === v) : null;
  return old ? { version: v, hash: old.hash } : null;
}

/** What a list of games holds of one game, newest first: [{ version, hash }]. A game the line does not name has no hash. */
export function heldIn(games, id) {
  return games.filter((g) => g.id === id).map((g) => lineOf(id, g.version) || { version: String(g.version), hash: null }).sort((a, b) => Number(b.version) - Number(a.version));
}

/** What /health reports: the line, and for each game its current version and every version held, with their rules hashes. */
export function lineReport(games = GAMES) {
  const ids = [...new Set(games.map((g) => g.id))];
  const current = (id) => games.find((g) => g.id === id);
  return {
    line: LINE,
    games: Object.fromEntries(ids.map((id) => [id, String(current(id).version)])),
    rules: Object.fromEntries(ids.map((id) => [id, { ...(lineOf(id, current(id).version) || { version: String(current(id).version), hash: null }), held: heldIn(games, id) }])),
  };
}
