// SPDX-License-Identifier: AGPL-3.0-or-later
// A game's page on the launcher's stage (ruling 166.5; docs/plans/unified-ui.md, B1): its side of the messages. The launcher's
// side is site/stage.js. A page joins only when the desktop app's launcher (overture://app/site/home.html) is its parent and
// the top page; anywhere else (the website, a page at the top, any other frame) nothing here runs, and site/guard.js still
// refuses to be shown in a frame.
// The messages are window messages on the app's own origin, from a fixed list; no bridge call is added (ruling 166.6).
//   launcher to game: shown, hidden (the menus are open), close (Save and close), pause (the card's Pause, for a live game's
//                     shared pause). The look goes as its own message, { type: "look", record }, which site/tablelook.js takes.
//   game to launcher: ready, state ({ line, turn, live, clock, paused, over }), menus (All games or Home in the game), closed
// A game listens with onStage(fn) and tells how it stands with tellStage(state); stageHidden() is true while the menus are open.
// The whole protocol, field by field, is in docs/plans/unified-ui-protocol.md.

const IN = ["shown", "hidden", "close", "pause"];
let joined = false, hidden = false, last = "";
const hear = new Set();

/** Is this page framed by the app's launcher, which is the top page? */
export function staged(w = globalThis) {
  try {
    return w.location.protocol === "overture:" && w.parent !== w && w.parent === w.top && w.parent.location.origin === w.location.origin
      && w.parent.location.pathname === "/site/home.html";
  } catch { return false; }
}
/** Whether this page is on the stage, and whether the menus are open over it. */
export const onTheStage = () => joined;
export const stageHidden = () => joined && hidden;
/** fn(kind) hears each message from the launcher: shown, hidden, close or pause. */
export const onStage = (fn) => { hear.add(fn); return () => hear.delete(fn); };

/** A game alone on a clock pauses while the menus are open, unless the player sets it to run on (unified-ui.md 4.5). Kept in
 *  this app's storage, which the launcher shares: "run" runs on; anything else, or nothing, pauses. A live game with a friend
 *  never pauses by itself, whatever this says. */
export const MENUS_CLOCK_KEY = "capo-menus-clock";
export const MENUS_CLOCK = Object.freeze([["pause", "Pauses"], ["run", "Runs on"]]);
export const menusClock = (host = globalThis) => { try { return host.localStorage?.getItem(MENUS_CLOCK_KEY) === "run" ? "run" : "pause"; } catch { return "pause"; } };
export function setMenusClock(word, host = globalThis) {
  try { if (word === "run") host.localStorage?.setItem(MENUS_CLOCK_KEY, "run"); else host.localStorage?.removeItem(MENUS_CLOCK_KEY); } catch { /* kept for this page only */ }
}
/** Is a solo clock held by the menus now? */
export const menusHold = () => stageHidden() && menusClock() !== "run";

const post = (data) => { try { parent.postMessage(data, location.origin); } catch { /* the launcher has gone */ } };

/** How the game stands, for the card; sent only when it changes. line: words; turn, live, clock, paused, over: flags. */
export function tellStage(st = {}) {
  if (!joined) return;
  const s = { line: String(st.line || "").slice(0, 160), turn: !!st.turn, live: !!st.live, clock: !!st.clock, paused: !!st.paused, over: !!st.over };
  const k = JSON.stringify(s);
  if (k === last) return;
  last = k;
  post({ stage: "state", ...s });
}

/** Joins the stage, once, if this page is on it. Answers whether it did. */
export function joinStage() {
  if (joined || !staged()) return false;
  joined = true;
  addEventListener("message", (e) => {
    if (e.source !== parent || e.origin !== location.origin) return;
    const kind = e.data?.stage;
    if (!IN.includes(kind)) return;
    if (kind === "hidden") hidden = true;
    if (kind === "shown") hidden = false;
    for (const fn of hear) { try { fn(kind); } catch { /* one listener never stops the rest */ } }
    if (kind === "close") post({ stage: "closed" }); // each game keeps itself as it goes; the frame's pagehide follows
  });
  // All games and Home inside the game: the launcher's menus, not the launcher inside itself
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.("a[href]");
    if (!a || e.defaultPrevented) return;
    let u;
    try { u = new URL(a.href); } catch { return; }
    if (u.origin === location.origin && u.pathname === "/site/home.html") { e.preventDefault(); post({ stage: "menus" }); }
  }, true);
  post({ stage: "ready" });
  return true;
}
