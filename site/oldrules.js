// SPDX-License-Identifier: AGPL-3.0-or-later
// A table game open at an older version of its rules (the rules shelf, src/shelf): its hints come from the bot frozen beside
// that version (game.frozen.bot), or there are none when that version had none; and How to play says it may describe the newer version.

/** True when the game on the table is at an older version than the page's own. */
export const olderThan = (game, today) => !!game && !!today && game !== today && game.version !== today.version;

/** The bot that gives hints for the game on the table: the page's own for today's version; for an older one, the bot frozen
 *  beside its rules when it has every part the hint needs (needs: its function names); otherwise null, and there is no hint. */
export function hintBot(game, today, bot, needs) {
  if (!olderThan(game, today)) return bot;
  const old = game.frozen?.bot;
  return old && needs.every((k) => typeof old[k] === "function") ? old : null;
}

/** The line at the top of How to play in an older game, or "" in today's. */
export const oldNote = (game, today) => (olderThan(game, today) ? `This game uses version ${game.version} of the rules; some of this help describes the newer version.` : "");

/** How to play's body, with the note above it when the game on the table is older (site/table.js rules). */
export function withOldNote(body, game, today) {
  const text = oldNote(game, today);
  if (!text) return body;
  const box = document.createElement("div"), p = document.createElement("p");
  p.className = "about";
  p.textContent = text;
  box.append(p, body);
  return box;
}
