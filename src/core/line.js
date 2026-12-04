// SPDX-License-Identifier: AGPL-3.0-or-later
// The line this copy runs: one hash over the core and every game's rules, and for each game its version and rules hash.
// Worked out at build time by node tools/manifest.mjs --gen, never in the browser, and read here from line.gen.js.
// Live play compares the hash of the one game being played: two copies may differ in other games and still play this one.
// A copy may also hold older versions of a game on its rules shelf (src/shelf, in line.gen.js's SHELF): each side sends every
// version it holds, and a table not yet begun runs the newest both hold with the same hash (newestShared).
import { LINE, RULES, SHELF } from "./line.gen.js";
import { shelved } from "./match.js";

export const DIFFERENT = "You and your friend have different versions of this game. Update, then try again.";
/** The page's one-line note for a game played under a version from the rules shelf. */
export const OLDER = "This game uses an older version of the rules.";
const HASH = /^[0-9a-f]{64}$/, VERSION = /^\d{1,9}$/, MOST = 16;

/** This copy's line. */
export const line = () => LINE;
/** This copy's rules for a game: { version, hash }, or null for a game it does not have. */
export const rulesOf = (id) => (Object.hasOwn(RULES, id) ? RULES[id] : null);

/** Null when two copies hold the same rules for a game; else what to say. ours, theirs: { version, hash }, or what an older
 *  copy sent (no hash). The newer side is named only when both versions are plain numbers that differ. */
export function rulesDiffer(ours, theirs) {
  const a = ours?.hash, b = theirs?.hash;
  if (typeof a === "string" && HASH.test(a) && a === b) return null;
  const x = String(ours?.version ?? ""), y = String(theirs?.version ?? "");
  if (!/^\d{1,9}$/.test(x) || !/^\d{1,9}$/.test(y) || x === y) return DIFFERENT;
  return `${DIFFERENT} ${Number(y) > Number(x) ? "Your friend's is newer." : "Yours is newer."}`;
}

/** Every version of a game this copy holds, newest first: its own, then each shelf version whose rules are loaded here.
 *  [{ version, hash }], empty for a game it does not have. */
export function heldOf(id) {
  const own = rulesOf(id);
  if (!own) return [];
  return [own, ...(Object.hasOwn(SHELF, id) ? SHELF[id] : []).filter((s) => shelved(id, s.version))].sort((a, b) => b.version - a.version);
}
/** The list a greeting carries: its list of versions when it sent a good one, else what an older copy sent (one version,
 *  perhaps with no hash) as a list of one. */
export function listOf(h) {
  const ok = Array.isArray(h?.held) && h.held.length >= 1 && h.held.length <= MOST && h.held.every((x) => x && VERSION.test(x.version) && HASH.test(x.hash));
  return ok ? h.held.map((x) => ({ version: x.version, hash: x.hash })) : [{ version: h?.version, hash: h?.rules }];
}
/** The newest version two lists both hold with the same rules hash, or null when they share none. */
export function newestShared(ours, theirs) {
  const both = ours.filter((a) => VERSION.test(String(a?.version)) && HASH.test(String(a?.hash)) && theirs.some((b) => b?.version === a.version && b?.hash === a.hash));
  return both.length ? both.reduce((x, y) => (Number(y.version) > Number(x.version) ? y : x)) : null;
}
