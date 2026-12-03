// SPDX-License-Identifier: AGPL-3.0-or-later
// The line this copy runs: one hash over the core and every game's rules, and for each game its version and rules hash.
// Worked out at build time by node tools/manifest.mjs --gen, never in the browser, and read here from line.gen.js.
// Live play compares the hash of the one game being played: two copies may differ in other games and still play this one.
import { LINE, RULES } from "./line.gen.js";

export const DIFFERENT = "You and your friend have different versions of this game. Update, then try again.";
const HASH = /^[0-9a-f]{64}$/;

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
