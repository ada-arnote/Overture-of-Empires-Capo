// SPDX-License-Identifier: AGPL-3.0-or-later
// Render quality: Flat, Standard (the board as it always was) and High (the desktop app's finer board).
// Looks only: no rule, seed or saved game ever reads it. A page says where it runs (bridge.info().kind) and what the
// device can do; this file says which tier that gives. Nothing here touches a page, so it is tested in Node.

/** The tiers, in order, with their names in Settings. */
export const TIERS = { flat: "Flat", standard: "Standard", high: "High" };
/** Where the player's choice is kept, the same for every game. */
export const TIER_KEY = "capo-render";
/** Set when High had to step all the way down on this device: then it opens at Standard until the player asks again. */
export const HIGH_SLOW = "capo-high-slow";

/** The tiers a page offers: the website keeps to Flat and Standard; the app adds High. */
export const tiersFor = (kind) => Object.keys(TIERS).filter((k) => k !== "high" || kind === "desktop");

/**
 * The tier a board opens at.
 *   kind     bridge.info().kind ("desktop" in the app, else the website)
 *   saved    the player's choice, if any (a tier the page does not offer is ignored)
 *   weak     the device is weak by its own account, or was timed too slow for a moving board
 *   chose3d  the player chose a tilted look in Settings (that choice stands over weak, as before)
 *   able     the device passed High's quick check (WebGL2 features)
 *   slow     High stepped all the way down here before
 */
export function chooseTier({ kind = "web", saved = null, weak = false, chose3d = false, able = false, slow = false } = {}) {
  const offered = tiersFor(kind);
  if (saved && offered.includes(saved)) return saved;
  if (weak && !chose3d) return "flat";
  if (kind === "desktop" && able && !slow) return "high";
  return "standard";
}

/**
 * High's parts, from the most to the least. A board steps down one level at a time while frames drag, and at 0 it is Standard.
 *   msaa   samples for the edges of pieces and buildings (0: none)
 *   march  shadows of raised land and hills, walked toward the lamp
 *   fine   finer light: smoother relief, gentle shade in hollows, softer piece shadows, rounder pieces
 */
export const LEVELS = [
  null,
  { msaa: 0, march: false, fine: true },
  { msaa: 0, march: true, fine: true },
  { msaa: 4, march: true, fine: true },
];
export const TOP = LEVELS.length - 1;

/** The level a frame-time probe leaves: one down when the quickest quarter of frames took longer than `budget` ms. */
export function stepDown(level, frames, budget = 18.5) {
  if (!(level > 0) || frames.length < 8) return level;
  const d = [...frames].sort((a, b) => a - b), q = d[d.length >> 2];
  return q > budget ? level - 1 : level;
}
