// SPDX-License-Identifier: AGPL-3.0-or-later
// Each game's icon (ruling 187): AI-made and temporary, reviewed by the owner, and credited as such in CREDITS.csv.
// tools/icons-import.mjs writes the list between the two marks below; nothing else edits it. A game with no row keeps its
// letters on the rail and its pictures on the cards, so the launcher looks as before until icons are imported.
// Each row: key: [sizes in px, the file type]. The files are site/icons/games/<key>-<size>.<type>.

/** The sizes tools/icons-import.mjs makes, smallest first: the rail and the shelf, their 2x, and the cards and covers. */
export const ICON_SIZES = Object.freeze([64, 128, 256]);

// icons: begin (tools/icons-import.mjs)
export const GAME_ICONS = Object.freeze({
});
// icons: end

/**
 * A game's icon to draw at about px CSS pixels: { src, srcset, width, height } for an <img>, or null when it has none.
 * src is the smallest size at least px; srcset adds the one at least twice that, for sharp screens.
 */
export function iconOf(key, px = 64, icons = GAME_ICONS) {
  const row = Object.hasOwn(icons, key) ? icons[key] : null;
  if (!Array.isArray(row) || !Array.isArray(row[0]) || !row[0].length || !/^(webp|png)$/.test(row[1])) return null;
  const sizes = [...row[0]].filter((n) => Number.isInteger(n) && n > 0).sort((a, b) => a - b);
  if (!sizes.length) return null;
  const at = (n) => sizes.find((s) => s >= n) ?? sizes[sizes.length - 1], file = (s) => `icons/games/${key}-${s}.${row[1]}`;
  const one = at(px), two = at(px * 2);
  return { src: file(one), srcset: two > one ? `${file(one)} 1x, ${file(two)} 2x` : `${file(one)} 1x`, width: String(px), height: String(px) };
}
