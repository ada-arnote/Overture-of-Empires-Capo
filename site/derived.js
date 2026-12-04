// SPDX-License-Identifier: AGPL-3.0-or-later
// The colours the launcher works out from a theme's eleven, and their own check (docs/plans/launcher-themes.md 5.2 and 5.6,
// ruling 167). A theme stays eleven colours: the current row's wash, the hover and the four status marks are mixed from them
// in launcher.css with color-mix(). checkDerived() measures what those mixes give, as the 17 pairs are measured:
//   the wash   ink on the accent at 20 per cent over the surface, at 4.5 to 1. A wash that fails falls back to the raised
//              ground with an accent edge (data-wash="raised" on the root).
//   the marks  your turn (accent), live now (success), waiting (muted ink) and needs you (danger), each against the surface
//              and the raised ground at 3 to 1. A mark that fails gets a 1 px ring in ink (its name in data-ring).
// Nothing here touches the page when imported. watchDerived() keeps the root's two words in step with the painted look.
import { TOKENS, ratio } from "./looks.js";

/** The four status marks, by name: the colour each is drawn in, its shape, and its words. */
export const MARKS = Object.freeze({
  turn: Object.freeze({ token: "accent", shape: "diamond", words: "Your turn" }),
  live: Object.freeze({ token: "success", shape: "filled circle", words: "Live now" }),
  wait: Object.freeze({ token: "muted", shape: "ring", words: "Waiting" }),
  need: Object.freeze({ token: "danger", shape: "square", words: "Needs you" }),
});
/** The current row's wash: the accent's share over the surface. */
export const WASH = 0.2;
const HEX = /^#[0-9a-f]{6}$/i;
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** a at share p over b, as color-mix(in srgb, a p, b) gives it: each channel mixed, as six-digit hex. */
export function mix(a, b, p) {
  const x = rgb(a), y = rgb(b);
  return "#" + x.map((v, i) => Math.round(v * p + y[i] * (1 - p)).toString(16).padStart(2, "0")).join("");
}

/**
 * The derived colours measured: { wash: { colour, ratio, ok }, marks: { turn: { surface, raised, ok }, ... }, ring: [names
 * that fail], ok }. tokens are the eleven as painted (after high contrast's fix, if any).
 */
export function checkDerived(tokens) {
  const colour = mix(tokens.accent, tokens.surface, WASH), r = ratio(tokens.ink, colour);
  const wash = { colour, ratio: r, ok: r >= 4.5 };
  const marks = {}, ring = [];
  for (const [name, m] of Object.entries(MARKS)) {
    const s = ratio(tokens[m.token], tokens.surface), q = ratio(tokens[m.token], tokens.raised), ok = s >= 3 && q >= 3;
    marks[name] = { surface: s, raised: q, ok };
    if (!ok) ring.push(name);
  }
  return { wash, marks, ring, ok: wash.ok && !ring.length };
}

/** Puts checkDerived's answer on an element (the root): data-wash "tint" or "raised", and data-ring the marks to ring.
 *  With no usable colours (forced colours, or none painted yet) both words are taken away. Answers the check, or null. */
export function applyDerived(root, tokens) {
  if (!root?.dataset) return null;
  if (!tokens || TOKENS.some((k) => !HEX.test(tokens[k] || ""))) { delete root.dataset.wash; delete root.dataset.ring; return null; }
  const c = checkDerived(tokens);
  root.dataset.wash = c.wash.ok ? "tint" : "raised";
  if (c.ring.length) root.dataset.ring = c.ring.join(" "); else delete root.dataset.ring;
  return c;
}

const VAR = (k) => "--" + k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
/** The eleven as the look painted them on an element's own style (site/looks.js applyLook), or null. */
export function paintedOn(el) {
  const st = el?.style;
  if (!st?.getPropertyValue) return null;
  const t = Object.fromEntries(TOKENS.map((k) => [k, st.getPropertyValue(VAR(k)).trim().toLowerCase()]));
  return TOKENS.every((k) => HEX.test(t[k])) ? t : null;
}

/** Keeps the root's data-wash and data-ring in step with the look painted on it: now, and each time it is painted again.
 *  Answers a function that stops watching. */
export function watchDerived(doc = globalThis.document) {
  const root = doc?.documentElement;
  if (!root) return () => {};
  const run = () => applyDerived(root, paintedOn(root));
  run();
  const W = doc.defaultView?.MutationObserver || globalThis.MutationObserver;
  if (!W) return () => {};
  const mo = new W(run);
  mo.observe(root, { attributes: true, attributeFilter: ["style"] });
  return () => mo.disconnect();
}
