// SPDX-License-Identifier: AGPL-3.0-or-later
// The gate: may this build start, join or open this table? The answer is the same everywhere, from targets.js.
// A save is never refused: the gate applies to starting and joining, not to going on with a game you have.
// A table outside the target opens as a replay to watch, with the line in WHY.
//
// Where it is called (site/target.js picks the target; WEB_TRIM in site/config.js keeps the website whole until release):
//   new       site/table.js: launch(), reached from Start and from Play (quick), before createMatch.
//   join      site/table.js: openLink(), once readLink has opened the game; and site/livelink.js, where a live offer arrives.
//   link      site/table.js: arrive(), which reads #t= from the address and hands it to openLink().
//   continue  site/table.js: openSaved() and Continue (resume). Always allowed.
import { CATALOGUE, TARGETS } from "./targets.js";

export const WHY = "This table uses desktop rules. Open it in the desktop app.";
const PURPOSES = ["new", "join", "link", "continue"];
const no = (because) => ({ ok: false, as: "replay", why: WHY, because });

/**
 * gate(target, game, options, { needs, purpose, mode })
 *   target   "web" or "desktop"
 *   game     the game's id, as in its rules.js
 *   options  the options as given (a save's or link's own), before or after readOptions
 *   needs    the list of desktop-only features the save, link or shelf entry names (absent on old ones)
 *   purpose  "new", "join", "link" or "continue"
 *   mode     "bots", "link" or "live", when the caller knows it
 * Returns { ok: true }, or { ok: false, as: "replay", why, because } where because says what is outside the target.
 */
export function gate(target, game, options = {}, { needs = [], purpose, mode } = {}) {
  const t = TARGETS[target];
  if (!t) throw new TypeError(`no target "${target}"`);
  if (!PURPOSES.includes(purpose)) throw new TypeError(`no purpose "${purpose}"`);
  if (purpose === "continue") return { ok: true };
  const offer = t.games[game], all = CATALOGUE[game];
  if (!offer || !all) return no(`game ${game}`);
  const o = options && typeof options === "object" ? options : {};
  const style = Object.hasOwn(o, "style") ? o.style : all.normal;
  if (!offer.sets.includes(style)) return no(`set ${style}`);
  for (const x of all.expansions) if (o[x] === true && !offer.expansions.includes(x)) return no(`expansion ${x}`);
  for (const x of all.open) if (Object.hasOwn(o, x) && o[x] !== null && !offer.open.includes(x)) return no(`option ${x}`);
  if (mode !== undefined && !t.modes.includes(mode)) return no(`mode ${mode}`);
  const asked = Array.isArray(needs) ? needs : needs == null ? [] : [needs];
  if (t.needs) for (const n of asked) if (!t.needs.includes(n)) return no(`needs ${n}`);
  return { ok: true };
}
