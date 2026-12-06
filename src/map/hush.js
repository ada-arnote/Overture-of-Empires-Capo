// SPDX-License-Identifier: AGPL-3.0-or-later
// Boards at rest while the game is hidden (docs/plans/unified-ui.md 9.2, risk R3): on the desktop app's stage a game hidden in
// the launcher's menus is told so (site/stagelink.js), and nothing on the page that draws the board asks for a frame until it
// is shown again. A drawing loop that would run meanwhile hands itself to whenAwake() instead, once, and runs on waking.
// On the website, and anywhere a game is never hidden this way, nothing here changes how a board draws.
let hushed = false;
const owed = new Set();
/** Hush every board on this page (the game is hidden), or wake them and run what each loop handed in meanwhile. */
export function hushBoards(on) {
  hushed = !!on;
  if (hushed) return;
  const due = [...owed];
  owed.clear();
  for (const f of due) { try { f(); } catch { /* one board's fault stays its own */ } }
}
export const boardsHushed = () => hushed;
/** fn runs when the boards wake; at once if they are awake. The same fn handed in twice runs once. */
export function whenAwake(fn) { if (hushed) owed.add(fn); else fn(); }
