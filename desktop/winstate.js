// SPDX-License-Identifier: AGPL-3.0-or-later
// Overture of Empires, desktop shell: the window's size, place and maximised state, kept between runs.
// Plain Node, no Electron: main.js hands in the displays' work areas, and tests hand in made-up ones.
// On disk: window.json in the data folder, { x, y, width, height, maximized }, written whole or not at all.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { writeWhole } from "./files.js";

export const DEFAULT = Object.freeze({ width: 1440, height: 900 });
export const MIN = Object.freeze({ width: 800, height: 600 });
const GRIP = 32, REACH = 64; // the title bar: this tall, and this much of it on a screen, to be grabbed

const whole = (n) => Number.isFinite(n) && Math.abs(n) < 1e6;
const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/** A saved state, checked: { x, y, width, height, maximized }, or null when it is missing or damaged. */
export function clean(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return null;
  const { x, y, width, height } = d;
  if (![x, y, width, height].every(whole) || width < 1 || height < 1) return null;
  return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height), maximized: d.maximized === true };
}

/** True when enough of the window's title bar lies on one display's work area for the player to grab it. */
export function onScreen(b, areas) {
  if (!b || !Array.isArray(areas)) return false;
  return areas.some((a) => a && overlap(b.x, b.x + b.width, a.x, a.x + a.width) >= Math.min(REACH, b.width)
    && overlap(b.y, b.y + GRIP, a.y, a.y + a.height) >= Math.min(GRIP / 2, b.height));
}

/**
 * The window's starting bounds from a saved state and the displays now connected (their work areas).
 * The place is kept only when it is still on a display; otherwise the window opens centred, at the saved size if it fits.
 * Returns { width, height, x?, y?, maximized }.
 */
export function restore(saved, areas = []) {
  const s = clean(saved);
  if (!s) return { ...DEFAULT, maximized: false };
  const big = areas.reduce((m, a) => ({ width: Math.max(m.width, a?.width || 0), height: Math.max(m.height, a?.height || 0) }), { width: 0, height: 0 });
  const fit = (n, lo, hi) => Math.max(lo, hi > 0 ? Math.min(n, hi) : n);
  const size = { width: fit(s.width, MIN.width, big.width), height: fit(s.height, MIN.height, big.height) };
  if (!onScreen(s, areas)) return { ...size, maximized: s.maximized };
  return { x: s.x, y: s.y, ...size, maximized: s.maximized };
}

/**
 * The state to save. Windows rounds a size or place to whole pixels on a scaled display (125%, say), so a window
 * restored at 1113 wide can measure 1114 or 1119. When every edge is within SLACK of what was asked for, the asked
 * state is kept, so the window does not grow a little with each run. asked: what restore() gave (x and y may be missing).
 */
export const SLACK = 12;
export function settle(asked, now) {
  const s = clean(now);
  if (!s || !asked) return s;
  const near = (a, b) => a === undefined || Math.abs(a - b) <= SLACK;
  if (near(asked.x, s.x) && near(asked.y, s.y) && near(asked.width, s.width) && near(asked.height, s.height))
    return { ...s, width: asked.width, height: asked.height, ...(asked.x !== undefined && { x: asked.x, y: asked.y }) };
  return s;
}

/**
 * The state worth keeping, from the last one kept and the window as it is now: { x, y, width, height, maximized, fullScreen }.
 * In full screen, and while going in or out of it, Windows reports the screen's bounds as normal and maximised as false,
 * so the last state kept outside full screen stands. Answers a clean state, or null when there is none yet.
 */
export function steady(kept, now) {
  if (now && !now.fullScreen) return clean(now) ?? clean(kept);
  return clean(kept);
}

/** root: the data folder (absolute). load() answers the saved state or null; save(state) writes it, one write at a time. */
export function createWinstate(root) {
  if (typeof root !== "string" || !path.isAbsolute(root)) throw new Error("winstate root must be an absolute path");
  const file = path.join(root, "window.json");
  let queue = Promise.resolve();
  async function load() {
    try { return clean(JSON.parse(await readFile(file, "utf8"))); } catch { return null; }
  }
  function save(state) {
    const s = clean(state);
    if (!s) return queue;
    return (queue = queue.then(() => writeWhole(file, Buffer.from(JSON.stringify(s), "utf8"))).catch(() => {}));
  }
  return Object.freeze({ load, save, file });
}
