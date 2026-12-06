// SPDX-License-Identifier: AGPL-3.0-or-later
// Each game's icon (ruling 187): AI-made and temporary, reviewed by the owner, and credited as such in CREDITS.csv (Capo's
// own, drawn from the Ancient Kingdom shield by tools/icons-shield.py, is our own work).
// tools/icons-import.mjs writes the lists between the two marks below; nothing else edits them. A game with no row keeps its
// letters on the rail and its pictures on the cards, so the launcher looks as before until icons are imported.
// An icon is up to four layers, each an alpha mask (site/icons/games/<key>-<set>-<n>.webp) that site/gameicons.css paints in
// a theme colour (--ic1 to --ic4, site/looks.js iconTones). There are two sets, emblem and line; the player picks one in
// Settings, and a game without the one picked draws its other.
// GAME_ICONS: key: [the sets it has]. ICON_LAYERS: key: [every layer any of its sets has].

/** The two sets of icons, the default first (site/looks.js ICON_SETS). */
export const SETS = Object.freeze(["emblem", "line"]);
const ALL = [1, 2, 3, 4];

// icons: begin (tools/icons-import.mjs)
export const GAME_ICONS = Object.freeze({
  banners: ["emblem", "line"],
  fable: ["emblem", "line"],
  glass: ["emblem", "line"],
  inch: ["emblem", "line"],
  game: ["emblem", "line"],
  margins: ["emblem", "line"],
  stacking: ["emblem", "line"],
  tile: ["emblem", "line"],
  garden: ["emblem", "line"],
  world: ["emblem", "line"],
  overture: ["emblem", "line"],
});
export const ICON_LAYERS = Object.freeze({
  banners: [1, 2, 3, 4],
  fable: [1, 2, 3, 4],
  glass: [1, 2, 3, 4],
  inch: [1, 2, 3, 4],
  game: [1, 2, 3, 4],
  margins: [1, 2, 3],
  stacking: [1, 3],
  tile: [1, 2, 3],
  garden: [1, 2, 3, 4],
  world: [1, 2, 3, 4],
  overture: [1, 2, 3, 4],
});
// icons: end

/**
 * A game's icon to draw at about px CSS pixels: { g, sets, layers, width, height }, or null when it has none. g is its key
 * (the element's data-g), sets the sets it has, and layers the layers to draw (all four when the list does not say).
 */
export function iconOf(key, px = 64, icons = GAME_ICONS, layers = ICON_LAYERS) {
  const row = Object.hasOwn(icons, key) ? icons[key] : null;
  const sets = Array.isArray(row) ? SETS.filter((s) => row.includes(s)) : [];
  if (!sets.length) return null;
  const own = Object.hasOwn(layers, key) && Array.isArray(layers[key]) ? ALL.filter((n) => layers[key].includes(n)) : [];
  return { g: key, sets, layers: own.length ? own : [...ALL], width: String(px), height: String(px) };
}

/** An icon's element tree, [tag, attributes, ...children]: a span of the layers, each an <i> its mask paints. With alt it
 *  is read as one picture; without, it is hidden from reading (the words beside it say the game). */
export function iconTree(i, alt = "", cls = "") {
  const a = { class: cls ? `g-icon ${cls}` : "g-icon", "data-g": i.g, ...(alt ? { role: "img", "aria-label": alt } : { "aria-hidden": "true" }) };
  return ["span", a, ...i.layers.map((n) => ["i", { class: `g-l${n}` }])];
}

/** The launcher's own icon slot: Overture of Empires, the launcher, imported as any game's is, under this key. */
export const LAUNCHER = "overture";
/**
 * The launcher's mark, where it shows (the brand at the top or on the rail, About): el is today's mark, which the launcher's
 * icon replaces once one is imported. With none, el stays as it is. Answers the element in its place. Never a style attribute.
 */
export function launcherMark(doc, el, cls = "", icons = GAME_ICONS, layers = ICON_LAYERS) {
  const i = el ? iconOf(LAUNCHER, 32, icons, layers) : null;
  if (!i) return el;
  const [tag, attrs, ...kids] = iconTree(i, "", cls), span = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) span.setAttribute(k, v);
  for (const [t, a] of kids) { const x = doc.createElement(t); x.className = a.class; span.append(x); }
  el.replaceWith(span);
  return span;
}
