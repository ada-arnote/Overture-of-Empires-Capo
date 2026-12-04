// SPDX-License-Identifier: AGPL-3.0-or-later
// Render quality for a page's board (src/map/tier.js): which tier opens, and the player's choice kept.
// Where the page runs comes from the bridge (info().kind); the first guess, before it answers, is whether a shell is there,
// as site/target.js guesses. The website offers Flat and Standard; the app adds High. Nothing here draws.
import { bridge } from "./bridge.js";
import { HIGH_SLOW, TIERS, TIER_KEY, chooseTier, tiersFor } from "../src/map/tier.js";

/** The guess before the bridge answers: the app's shell puts globalThis.bridge in place before any page code runs. */
export const firstKind = (host = globalThis) => (host.bridge ? "desktop" : "web");
/** Where the page runs, once the bridge has answered: "desktop" or "web". */
export const kindReady = (b = bridge) => Promise.resolve().then(() => b.info()).then((i) => (i?.kind === "desktop" ? "desktop" : "web"), () => "web");
/** p76: is this the desktop app? f(yes) at once by the first guess, and again if the bridge's answer differs. Returns the guess.
 *  The desktop board pass (docs/plans/unified-ui.md 11) changes only the app's boards; the website's stay as they are. */
export function onDesk(f, host = globalThis, b = bridge) {
  const first = firstKind(host) === "desktop";
  f(first);
  kindReady(b).then((k) => { if ((k === "desktop") !== first) f(k === "desktop"); });
  return first;
}

/** localStorage, or nothing when the browser keeps nothing. */
export const kept = (ls = globalThis.localStorage) => ({
  get: (k) => { try { return ls?.getItem(k) ?? null; } catch { return null; } },
  set: (k, v) => { try { ls?.setItem(k, v); } catch { /* this visit only */ } },
});

/** The tier a board opens at. able() is asked only where High could be the answer (the app, with no choice kept). */
export function openTier({ kind, store, weak = false, chose3d = false, able = () => false }) {
  const saved = store.get(TIER_KEY), slow = !!store.get(HIGH_SLOW), offered = tiersFor(kind);
  const may = kind === "desktop" && !(saved && offered.includes(saved)) && !(weak && !chose3d) && !slow;
  return chooseTier({ kind, saved, weak, chose3d, slow, able: may && !!able() });
}

/** The player's choice, kept for every game. */
export const keepTier = (store, tier) => store.set(TIER_KEY, tier);
/** High stepped all the way down here: open at Standard next time, unless the player chose High. */
export const markSlow = (store) => store.set(HIGH_SLOW, "1");

/** The choices Settings shows: [value, name] for each tier this page offers. */
export const tierItems = (kind) => tiersFor(kind).map((k) => [k, TIERS[k]]);
