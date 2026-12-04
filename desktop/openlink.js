// SPDX-License-Identifier: AGPL-3.0-or-later
// "Open in the desktop app" links: the app's own URL scheme, read strictly. No Electron here, so the tests run in Node.
// A link carries only what a table link already carries, or a page name from a fixed list:
//   overture-of-empires://play/<game>[/][#t=<data>]   a table game, with its link (site/link.js makeLink)
//   overture-of-empires://page/<name>[/]              a page of the app: home, or capo (the story game)
// game: one of GAMES; data: base64url, 12 to MOST_DATA characters; nothing else at all: no query, no percent signs,
// no other path, no user, no port. Anything else is refused (null), and the app then opens nothing.
// The app opens only the address openTarget builds here, under its own origin (overture://app).

export const SCHEME = "overture-of-empires";
/** The table games, by their page's name (play/<game>.html), as site/home.js lists them. Capo is a page, not a table. */
export const GAMES = ["banners", "fable", "glass", "inch", "margins", "stacking", "tile", "garden"];
/** The pages a link may name, and where each is. */
export const PAGES = { home: "site/home.html", capo: "play/game.html" };
// A Windows command line holds at most 32,767 characters, so a longer link could not reach the app whole anyway.
export const MOST_DATA = 30000;
const MOST = MOST_DATA + 64; // the data and the words around it
const PLAY = new RegExp(`^${SCHEME}://play/([a-z]{1,16})/?(?:#t=([A-Za-z0-9_-]{12,${MOST_DATA}}))?$`);
const PAGE = new RegExp(`^${SCHEME}://page/([a-z]{1,16})/?$`);

/** What a link asks for: { game, hash } or { page }, or null when it is not one of ours, word for word. */
export function readOpenLink(text) {
  if (typeof text !== "string" || text.length > MOST) return null;
  // the scheme's case is not the link's: Windows and browsers may hand it either way; the rest is as written
  if (text.slice(0, SCHEME.length + 1).toLowerCase() !== `${SCHEME}:`) return null;
  const t = SCHEME + text.slice(SCHEME.length);
  let m = t.match(PLAY);
  if (m) return GAMES.includes(m[1]) ? { game: m[1], hash: m[2] ? `#t=${m[2]}` : "" } : null;
  m = t.match(PAGE);
  if (m && Object.hasOwn(PAGES, m[1])) return { page: m[1] };
  return null;
}

/** The app's address for a link (overture://app/...), or null. */
export function openTarget(text, origin = "overture://app") {
  const r = readOpenLink(text);
  if (!r) return null;
  return r.page ? `${origin}/${PAGES[r.page]}` : `${origin}/play/${r.game}.html${r.hash}`;
}

/** A command line's link: the first argument in our scheme, read as above. Any other argument is never looked at. */
export function targetFromArgs(args, origin) {
  if (!Array.isArray(args)) return null;
  const a = args.find((x) => typeof x === "string" && x.slice(0, SCHEME.length + 1).toLowerCase() === `${SCHEME}:`);
  return a === undefined ? null : openTarget(a, origin);
}

/** The link for a table game and its #t= hash (the website's side builds the same in site/openapp.js). */
export function makeOpenLink(game, hash = "") {
  const link = `${SCHEME}://play/${game}${hash}`;
  return readOpenLink(link) ? link : null;
}
