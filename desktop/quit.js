// SPDX-License-Identifier: AGPL-3.0-or-later
// Overture of Empires, desktop shell: leaving promptly. Plain Node, no Electron, so tests can run it.
// main.js hands each save being written to track(). On quit, leave() waits for those writes and the shell's own
// steps (the Capo bridge stopping, storage flushed), but never longer than the deadline, then calls go().
// A write cut short by that is still safe: saves.write renames a whole temp file over the old one, so the old file
// stays whole until the new one is complete.

export const DEADLINE = 1500; // ms: the longest a quit waits for writes and steps

const later = (ms) => new Promise((ok) => { const t = setTimeout(ok, ms); t.unref?.(); });

/** go: what ends the app (called once). deadline: ms. now: a clock, for tests. */
export function createQuit({ go, deadline = DEADLINE, now = Date.now }) {
  if (typeof go !== "function") throw new Error("quit needs go()");
  const pending = new Set();
  let leaving = null;

  /** Keeps p in view until it settles, and answers p unchanged. */
  function track(p) {
    const q = Promise.resolve(p);
    pending.add(q);
    q.then(() => pending.delete(q), () => pending.delete(q));
    return p;
  }

  /** Runs the steps, waits for them and every tracked write (also writes that start meanwhile), then go(). Once. */
  function leave(steps = []) {
    if (leaving) return leaving;
    const end = now() + deadline;
    leaving = (async () => {
      const ran = steps.map((s) => Promise.resolve().then(s).catch(() => {}));
      await Promise.race([Promise.allSettled(ran), later(Math.max(0, end - now()))]);
      while (pending.size && now() < end) await Promise.race([Promise.allSettled([...pending]), later(end - now())]);
      const left = pending.size;
      go();
      return { left }; // writes still going when the deadline came
    })();
    return leaving;
  }

  return Object.freeze({ track, leave, get busy() { return pending.size; }, get leaving() { return !!leaving; } });
}
