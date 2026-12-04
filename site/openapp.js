// SPDX-License-Identifier: AGPL-3.0-or-later
// "Open in the desktop app": where the gate refuses a table on the website (site/table.js, openLink), a link to the
// same table in the app's own scheme, read by desktop/openlink.js. It carries the game and its #t= hash, nothing else.
// In the app there is nothing to open, so nothing shows.

const SCHEME = "overture-of-empires", MOST_DATA = 30000; // as desktop/openlink.js
/** The front page's part on the desktop app: what it is, and that it cannot be downloaded yet. From site/ and play/ alike. */
export const ABOUT_APP = "../site/#app";
let shown = null; // { box, watch }: the one offer on the page

/** The link to this table in the app, or "" when the text holds no table link it can carry. */
export function appLink(game, text) {
  const m = String(text).match(/#t=([\w-]+)/); // as site/link.js readLink finds it
  if (!/^[a-z]{1,16}$/.test(String(game)) || !m || m[1].length < 12 || m[1].length > MOST_DATA) return "";
  return `${SCHEME}://play/${game}#t=${m[1]}`;
}

/** Puts the offer under the gate's line; it goes when the line is cleared or says something else. */
export function offerApp(line, game, text, host = globalThis) {
  if (shown) { shown.watch?.disconnect(); shown.box.remove(); shown = null; }
  const href = appLink(game, text), doc = line?.ownerDocument;
  if (!href || !doc || host.bridge || host.location?.protocol === "overture:") return null;
  const box = doc.createElement("div"), p = doc.createElement("p"), a = doc.createElement("a"), soon = doc.createElement("p"), what = doc.createElement("a");
  box.className = "gate-app";
  a.href = href; a.textContent = "Open in the desktop app";
  p.append(a);
  soon.textContent = "Not out yet: the desktop app is in a private beta. ";
  what.href = ABOUT_APP; what.target = "_blank"; what.rel = "noopener"; what.textContent = "What the desktop app is";
  soon.append(what);
  box.append(p, soon);
  line.after(box);
  let said = line.textContent; // the gate writes its line a moment later: the first words written are the ones kept
  const watch = typeof host.MutationObserver === "function" ? new host.MutationObserver(() => {
    const now = line.textContent;
    if (!said) { said = now; return; }
    if (now === said) return;
    watch.disconnect(); box.remove(); if (shown?.box === box) shown = null;
  }) : null;
  watch?.observe(line, { childList: true, characterData: true, subtree: true });
  shown = { box, watch };
  return box;
}
