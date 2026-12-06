// SPDX-License-Identifier: AGPL-3.0-or-later
// A saved story game's own map, small, for Continue, Home's hero and the Now playing card (beta-2 cold review, launcher 12).
// It is drawn from the save alone: the map file the game is played on (maps/world.json, or a world of our own made from its
// seed) and the save's owners. The player's land takes the look's accent; every other country a quiet shade of the raised
// ground, told apart by its code; the sea is the ground. It is cut to the player's country and its neighbours. Drawing needs a canvas: where there is none (the tests, an old engine) it answers null
// and the game's own picture stands.

/** The picture's size: 16 by 10, as the rows' thumbnails and the card's picture are drawn. */
export const THUMB_W = 320, THUMB_H = 200;
const HEX = /^#[0-9a-f]{6}$/i;
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mixHex = (a, b, p) => "#" + rgb(a).map((v, i) => Math.round(v * p + rgb(b)[i] * (1 - p)).toString(16).padStart(2, "0")).join("");
/** A small whole number from a country's code, the same each time: its shade. */
const hashOf = (s) => { let n = 7; for (const c of String(s)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n; };

/** The colours a thumbnail is drawn in, from the look's eleven (or plain ones before a look is painted). */
export function thumbColours(t = {}) {
  const ok = (k, d) => (HEX.test(t[k] || "") ? t[k] : d);
  return { sea: ok("ground", "#10151c"), land: ok("raised", "#2a3340"), line: ok("line", "#3a4656"), muted: ok("muted", "#9aa6b5"), mine: ok("accent", "#d9a441") };
}

/** One arc's points: the first absolute, the rest steps from it (as maps/world.json and a made world keep them). */
function arcPoints(d) {
  const pts = [];
  let x = 0, y = 0;
  for (let i = 0; i < d.length; i += 2) { if (i === 0) { x = d[0]; y = d[1]; } else { x += d[i]; y += d[i + 1]; } pts.push([x, y]); }
  return pts;
}

/**
 * What to draw, without drawing it: { box: [x0, y0, x1, y1], shapes: [{ rings: [[[x, y], ...]], mine, code }] }, or null when
 * the save's country owns nothing on this map. world is a map file's data; state the save ({ player, owners }).
 * whole: a world of our own, which is small: at least half of it is shown around the player's land.
 */
export function thumbPlan(world, state, { whole = false } = {}) {
  if (!world || !Array.isArray(world.provinces) || !Array.isArray(world.arcs) || typeof state?.player !== "string") return null;
  const owners = state.owners && typeof state.owners === "object" ? state.owners : {};
  const ownerOf = (p) => (typeof owners[p.id] === "string" ? owners[p.id] : p.country);
  const cache = new Map(), arc = (k) => { const i = k >= 0 ? k : ~k; if (!cache.has(i)) cache.set(i, Array.isArray(world.arcs[i]) ? arcPoints(world.arcs[i]) : []); const pts = cache.get(i); return k >= 0 ? pts : pts.slice().reverse(); };
  const ringsOf = (p) => (Array.isArray(p.rings) ? p.rings.map((r) => (Array.isArray(r) ? r.flatMap((k) => arc(k)) : [])) : []);
  const mine = world.provinces.filter((p) => ownerOf(p) === state.player);
  if (!mine.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of mine) for (const r of ringsOf(p)) for (const [x, y] of r) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  // the country and its neighbours: three times its size, at 16 by 10, and at least a share of the map's width (half of a
  // world of our own, which is small; a fourteenth of the real one), kept inside the map where the map is the larger
  const W = Number(world.width) || 4000, H = Number(world.height) || 2500, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let w = Math.max((x1 - x0) * 3, whole ? W / 2 : W / 14), h = Math.max((y1 - y0) * 3, w * THUMB_H / THUMB_W);
  w = Math.max(w, h * THUMB_W / THUMB_H); h = w * THUMB_H / THUMB_W;
  const fit = (c, span, max) => (span >= max ? max / 2 : Math.min(Math.max(c, span / 2), max - span / 2));
  const fx = fit(cx, w, W), fy = fit(cy, h, H), box = [fx - w / 2, fy - h / 2, fx + w / 2, fy + h / 2];
  const [bx0, by0, bx1, by1] = box, pad = (bx1 - bx0) * 0.25;
  const near = (p) => !Array.isArray(p.label) || (p.label[0] > bx0 - pad && p.label[0] < bx1 + pad && p.label[1] > by0 - pad && p.label[1] < by1 + pad);
  const shapes = world.provinces.filter(near).map((p) => { const code = ownerOf(p); return { rings: ringsOf(p), mine: code === state.player, code }; });
  return { box, shapes };
}

/**
 * The thumbnail as a picture the page can show: { src, width, height, alt: "" }, or null. doc makes the canvas; colours from
 * thumbColours(). The src is a data address, which the launcher's page rule admits for pictures.
 */
export function drawThumb(doc, world, state, { whole = false, colours = thumbColours() } = {}) {
  let plan, c, x;
  try {
    plan = thumbPlan(world, state, { whole });
    if (!plan) return null;
    c = doc?.createElement?.("canvas");
    x = c?.getContext?.("2d");
  } catch { return null; }
  if (!x || typeof c.toDataURL !== "function") return null;
  // drawn at twice its size, so it stays sharp as Home's hero picture, which is drawn larger than a row's
  const R = 2, CW = THUMB_W * R, CH = THUMB_H * R;
  c.width = CW; c.height = CH;
  const [x0, y0, x1, y1] = plan.box, s = Math.min(CW / (x1 - x0), CH / (y1 - y0));
  const ox = (CW - (x1 - x0) * s) / 2 - x0 * s, oy = (CH - (y1 - y0) * s) / 2 - y0 * s;
  x.fillStyle = colours.sea;
  x.fillRect(0, 0, CW, CH);
  x.lineJoin = "round";
  for (const sh of plan.shapes) {
    x.beginPath();
    for (const r of sh.rings) r.forEach(([px, py], i) => { const X = px * s + ox, Y = py * s + oy; if (i) x.lineTo(X, Y); else x.moveTo(X, Y); });
    x.fillStyle = sh.mine ? colours.mine : mixHex(colours.muted, colours.land, 0.12 + (hashOf(sh.code) % 5) * 0.06);
    x.fill("evenodd");
    x.strokeStyle = sh.mine ? colours.mine : colours.line;
    x.lineWidth = 0.6 * R;
    x.stroke();
  }
  try { return { src: c.toDataURL("image/webp", 0.85), width: String(THUMB_W), height: String(THUMB_H), alt: "" }; } catch { return null; }
}
