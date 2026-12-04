// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules shelf: every game in its current version, and each older version that a released website served, frozen
// (src/shelf/<game>/v<N>/, made by node tools/manifest.mjs --freeze; npm run check stops if one is edited). An old save or
// link opens and plays on under its own rules, never converted (ruling 143: the previous rules version stays loadable),
// and a shared table runs the newest version both sides hold (src/core/line.js).
// Loading a game's shelf module puts its versions on the engine's shelf (src/core/match.js shelve), so openSave and
// unpackGame find them. Node and the tools load this whole index; a game page carries only its own game's shelf module,
// added by tools/bundle.mjs.
import { shelve, shelved } from "../core/match.js";
import { banners } from "../games/banners/rules.js";
import { fable } from "../games/fable/rules.js";
import { garden } from "../games/garden/rules.js";
import { glass } from "../games/glass/rules.js";
import { inch } from "../games/inch/rules.js";
import { margins } from "../games/margins/rules.js";
import { stacking } from "../games/stacking/rules.js";
import { tile } from "../games/tile/rules.js";
import { VERSIONS as BANNERS } from "./banners/index.js";
import { VERSIONS as FABLE } from "./fable/index.js";
import { VERSIONS as GARDEN } from "./garden/index.js";
import { VERSIONS as GLASS } from "./glass/index.js";
import { VERSIONS as INCH } from "./inch/index.js";
import { VERSIONS as MARGINS } from "./margins/index.js";
import { VERSIONS as STACKING } from "./stacking/index.js";
import { VERSIONS as TILE } from "./tile/index.js";

/** Each game in its current version. */
export const CURRENT = { banners, fable, garden, glass, inch, margins, stacking, tile };
shelve(...Object.values(CURRENT)); // so a live table can move up to the current version too (src/core/session.js)
/** Each game's older versions on the shelf, newest first. */
export const OLD = { banners: BANNERS, fable: FABLE, garden: GARDEN, glass: GLASS, inch: INCH, margins: MARGINS, stacking: STACKING, tile: TILE };

/** The game for an id and version: the current one, a frozen one from the shelf, or null. */
export function gameAt(id, version) {
  const now = Object.hasOwn(CURRENT, id) ? CURRENT[id] : null;
  if (!now) return null;
  return now.version === version ? now : shelved(id, version);
}
/** Every version of a game this copy holds, newest first, as games (the list openSave and unpackGame take). */
export const versionsOf = (id) => (Object.hasOwn(CURRENT, id) ? [CURRENT[id], ...(OLD[id] || [])] : []);
