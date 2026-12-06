// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo's saved games in this browser: the website's save list. The game in progress is kept on its own (site/game.js KEEP);
// before another game takes its place the player may save it here and open it again from the Game menu or the first screen.
// In the desktop app a game is saved into the app's own saves instead (site/bridge.js saveTo), so this list is the web's.
// The record: { v: 1, saves: [{ id, label, when, state }] }, newest last, at most MOST. Nothing is ever dropped to make room:
// when the browser refuses, the save fails and the page offers a file instead.

export const SAVES_KEY = "capo-story-saves-1";
export const MOST = 10; // beta-2 review (Capo 5): several named saves, not one game at a time

const read = (store) => {
  try {
    const r = JSON.parse(store?.getItem(SAVES_KEY) || "null");
    return Array.isArray(r?.saves) ? r.saves.filter((x) => x && typeof x.id === "string" && typeof x.label === "string" && Number.isFinite(x.when) && x.state && typeof x.state === "object") : [];
  } catch { return []; }
};

/** The saves, newest first, without their games: [{ id, label, when, size }]. */
export function listSaves(store) {
  return read(store).map((x) => ({ id: x.id, label: x.label, when: x.when, size: JSON.stringify(x.state).length })).reverse();
}

/**
 * Saves a game under a label. The same game (its seed) at the same turn is saved once, unless `named`: a save the player
 * named is its own slot, and saving under the same name again replaces it. Answers { ok, why }: why is a plain sentence
 * when it could not be saved (the list is full, or the browser has no room).
 */
export function addSave(store, state, label, now = Date.now(), named = false) {
  const slot = String(label).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  const list = read(store), id = named && slot ? `${state.seed}-n-${slot}` : `${state.seed}-${state.turn}`;
  const next = [...list.filter((x) => x.id !== id), { id, label: String(label).slice(0, 120), when: now, state }];
  if (next.length > MOST) return { ok: false, why: `This browser's list of saved games is full (${MOST} games).` };
  try { store.setItem(SAVES_KEY, JSON.stringify({ v: 1, saves: next })); return { ok: true, why: "" }; }
  catch { return { ok: false, why: "This browser has no room for another saved game." }; }
}

/** One saved game, or null. */
export const readSave = (store, id) => read(store).find((x) => x.id === id)?.state || null;

/** Takes one save off the list. */
export function removeSave(store, id) {
  const next = read(store).filter((x) => x.id !== id);
  try { if (next.length) store.setItem(SAVES_KEY, JSON.stringify({ v: 1, saves: next })); else store.removeItem(SAVES_KEY); } catch { /* left as it was */ }
}
