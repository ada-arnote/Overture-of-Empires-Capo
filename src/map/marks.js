// SPDX-License-Identifier: AGPL-3.0-or-later
// p76: one hover and selection language for the boards in the desktop app (docs/plans/unified-ui.md 11.3). A mark is drawn in
// the style's two fixed inks together, a dark line inside a pale one, so it reads on any land and any seat colour; the chosen
// place is the same ring drawn heavier. A preview piece is the piece itself, see-through. Looks only: no rule reads any of it.

/** The two inks every mark is drawn in, always together. */
export const MARK_DARK = "#1a1411", MARK_PALE = "rgba(246,248,251,.96)";
/** How solid a preview piece is: enough to see what would stand there, little enough to see that it does not yet. */
export const GHOST = 0.62;
/** A ring's two widths, in pixels: [pale, dark]. Heavier for the chosen place, so weight, not colour, tells them apart. */
export const ringWidths = (heavy) => (heavy ? [8, 3.5] : [5.5, 2]);

/** The double ring round a path the caller has begun (an ellipse, a hex, a square): pale outside, dark inside. */
export function ring(ctx, path, heavy = false) {
  const [pale, dark] = ringWidths(heavy);
  ctx.save();
  ctx.lineJoin = "round"; ctx.setLineDash([]);
  path(); ctx.lineWidth = pale; ctx.strokeStyle = MARK_PALE; ctx.stroke();
  path(); ctx.lineWidth = dark; ctx.strokeStyle = MARK_DARK; ctx.stroke();
  ctx.restore();
}
/** The ring as an ellipse about (x, y), squashed by the tilt (flat: 1 seen from above). */
export const ringAt = (ctx, x, y, r, flat = 1, heavy = false) => ring(ctx, () => { ctx.beginPath(); ctx.ellipse(x, y, r, r * flat, 0, 0, 7); }, heavy);
/** The ring round a polygon of screen points. */
export const ringRound = (ctx, pts, heavy = false) => ring(ctx, () => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }, heavy);
