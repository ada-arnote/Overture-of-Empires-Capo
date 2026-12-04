// SPDX-License-Identifier: AGPL-3.0-or-later
// "Marked early" (the slip rule, RELEASING.md): a small badge and one plain line on a page under its bar. Which pages are
// early is in site/early.js (written by tools/early.mjs from release/standing.json). Nothing is shown until MARK_EARLY in
// site/config.js is on: off in the repository, on in the release's copy (tools/release.mjs).
import { MARK_EARLY } from "./config.js";
import { EARLY } from "./early.js";

/** The one plain line the mark reads as. */
export const EARLY_LINE = "Early: still being polished";

/** True when a page is to be shown as early: surface "desktop" or "website", key a page key (glass, game, index, home). */
export function isEarly(surface, key, on = MARK_EARLY, early = EARLY) {
  return !!on && !!early[surface]?.includes(key);
}

/** Where this page runs: in the desktop app (its shell gives the page a bridge), or on the website. */
export const surfaceOf = (win = globalThis) => (win.bridge ? "desktop" : "website");

/** This page's key from its address: play/glass.html, dist/play-glass.html and site/glass.html all give "glass". */
export function pageKey(at = globalThis.location?.pathname || "") {
  const m = /(?:^|\/)(?:play-)?([\w-]+)\.html$/.exec(at);
  return m ? m[1] : "index";
}

/** The mark: a badge reading "Early", then the line. Its text is EARLY_LINE. */
export function earlyMark(doc, tag = "p") {
  const p = doc.createElement(tag), b = doc.createElement("span"), colon = doc.createElement("span");
  p.className = "early-mark";
  b.className = "early-badge";
  colon.className = "vh";
  colon.textContent = ":";
  b.append("Early", colon);
  p.append(b, ` ${EARLY_LINE.slice("Early: ".length)}`);
  return p;
}

/**
 * Marks every element with data-early="<key>" whose page is early on this surface, once: the mark goes just after its
 * [data-early-at] child (a card's title), or at its end. Answers the keys marked.
 */
export function markCards(doc, surface = "website", on = MARK_EARLY, early = EARLY) {
  const done = [];
  for (const el of doc.querySelectorAll("[data-early]")) {
    const key = el.getAttribute("data-early");
    if (!isEarly(surface, key, on, early) || el.querySelector(".early-mark")) continue;
    const slot = el.querySelector("[data-early-at]");
    if (slot) slot.after(earlyMark(doc)); else el.append(earlyMark(doc));
    done.push(key);
  }
  return done;
}

/** A game page's own mark, first in its footer (#foot, or the credit line), when the page is early here. Answers true when marked. */
export function markPage(doc, key = pageKey(), surface = surfaceOf(), on = MARK_EARLY, early = EARLY) {
  const at = doc.getElementById("foot") || doc.querySelector("footer, .credit"); // the story game and the world map have a credit line
  if (!at || !isEarly(surface, key, on, early) || at.querySelector(".early-mark")) return false;
  at.prepend(earlyMark(doc, "span"));
  return true;
}
