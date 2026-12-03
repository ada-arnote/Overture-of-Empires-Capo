// SPDX-License-Identifier: AGPL-3.0-or-later
// An Inch of Ink: the fronts, drawn on the map as moving edges. Wherever one nation is attacking another, small chevrons in the
// attacker's colour lie along the border they are fighting over and march into the defender's land; the more strength behind the
// attack, the bolder they are. An attack on you also gets an arrow across its front and a plate with the attacker's name and the
// strength still in it, so where the pressure is and who is pushing can be read off the map, the panel folded or not.
// Looks only: it reads the position and never changes it. With motion reduced, or the clock paused, the chevrons stand still.
import { NONE, dryRank, driedOf } from "../src/games/inch/live.js";

const MOST = 140, ALL = 900; // the most chevrons drawn for one front, and in all
let cv = null, ctx = null, fronts = [], board = null, queued = false, still = false, drawnAt = "";

const calm = () => document.documentElement.classList.contains("still") || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The fronts of a position, worked out once a tick: for each attack between two nations, the pairs of cells (attacker's, defender's)
 *  along the border they share, thinned evenly to at most MOST, the attacks on and by `h` first. */
export function frontsOf(p, b, h) {
  const rank = dryRank(b), k = driedOf(p), which = new Map(), out = [];
  const list = p.attacks.filter((a) => a.to !== NONE && p.land[a.by] && p.land[a.to]).sort((x, y) => (y.to === h || y.by === h) - (x.to === h || x.by === h) || y.left - x.left);
  list.forEach((a, n) => { which.set(a.by * 1000 + a.to, n); out.push({ by: a.by, to: a.to, left: a.left, pairs: [] }); });
  if (!out.length) return out;
  for (const i of b.dry) {
    const o = p.owner[i];
    if (o === NONE || rank[i] < k) continue;
    for (const m of b.near[i]) {
      const x = p.owner[m];
      if (x === NONE || x === o) continue;
      const n = which.get(x * 1000 + o);
      if (n !== undefined) out[n].pairs.push(m, i);
    }
  }
  let room = ALL;
  for (const f of out) {
    const pairs = f.pairs.length / 2, keep = Math.max(0, Math.min(MOST, room, pairs)), step = keep ? pairs / keep : 1, thin = [];
    for (let j = 0; j < keep; j++) { const q = Math.floor(j * step) * 2; thin.push(f.pairs[q], f.pairs[q + 1]); }
    f.pairs = thin;
    room -= keep;
  }
  return out.filter((f) => f.pairs.length);
}

function layer(stage) {
  if (!cv) {
    cv = document.createElement("canvas");
    cv.className = "board-layer inch-fronts";
    cv.setAttribute("aria-hidden", "true");
    cv.style.pointerEvents = "none";
    cv.style.width = cv.style.height = "100%"; // a canvas keeps its own 300 by 150 unless told, whatever its inset
    ctx = cv.getContext("2d");
  }
  if (cv.parentNode !== stage || stage.lastElementChild !== cv) stage.append(cv); // over the board's own layers, under every panel
  return cv;
}

/** Show these fronts on the moving board `b` (the board's place(i) gives a cell's point on the screen). `slot` maps a map cell to the
 *  board's; `rgb` the nations' colours; `names` their names; `h` your nation; `paused` holds the chevrons still. */
export function showFronts(b, stage, list, { slot, rgb, names, h, paused }) {
  board = b;
  still = paused;
  if (!b || !stage) { clearFronts(); return; }
  fronts = list.map((f) => ({ ...f, at: f.pairs.map((c) => slot.get(c) ?? -1), rgb: rgb[f.by] || [200, 190, 170], name: f.by === h ? "You" : names[f.by], mine: f.to === h || f.by === h, on: f.to === h }));
  layer(stage);
  drawnAt = "";
  if (!queued) { queued = true; requestAnimationFrame(draw); }
}
export function clearFronts() {
  fronts = []; board = null; drawnAt = "";
  if (cv) { cv.getContext("2d").clearRect(0, 0, cv.width, cv.height); cv.remove(); }
}

const dark = "rgba(20,15,12,.9)";
function draw(t) {
  queued = false;
  if (!cv || !board || !cv.isConnected || !fronts.length) { if (cv) cv.getContext("2d").clearRect(0, 0, cv.width, cv.height); return; }
  queued = true; requestAnimationFrame(draw); // while there are fronts, every frame: the camera may move under them
  const d = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight, moving = !still && !calm();
  if (!moving) { // standing fronts are drawn again only when the map has moved or they have changed
    const f = fronts[0], a = board.place(f.at[0] >= 0 ? f.at[0] : 0), sig = `${W}x${H}/${a.x.toFixed(1)},${a.y.toFixed(1)},${a.r.toFixed(2)}`;
    if (sig === drawnAt) return;
    drawnAt = sig;
  } else drawnAt = "";
  if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const plates = [];
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const f of fronts) {
    const bold = Math.min(1, Math.log10(f.left + 10) / 3.4), alpha = f.mine ? 1 : 0.78; // 10 strength is thin, 2,500 and more is the boldest
    let mid = null, sx = 0, sy = 0, n = 0;
    for (let j = 0; j < f.at.length; j += 2) {
      if (f.at[j] < 0 || f.at[j + 1] < 0) continue;
      const P = board.place(f.at[j]), Q = board.place(f.at[j + 1]);
      if (!Number.isFinite(P.x) || !Number.isFinite(Q.x)) continue;
      const dx = Q.x - P.x, dy = Q.y - P.y, len = Math.hypot(dx, dy);
      if (len < 2) continue;
      const mx = (P.x + Q.x) / 2, my = (P.y + Q.y) / 2;
      if (mx < -20 || my < -20 || mx > W + 20 || my > H + 20) continue;
      const ux = dx / len, uy = dy / len, s = len * (0.34 + 0.16 * bold), phase = moving ? ((t / 900 + j * 0.037) % 1) - 0.5 : 0, cx = mx + ux * phase * len * 0.6, cy = my + uy * phase * len * 0.6;
      const a = [cx - ux * s * 0.55 - uy * s * 0.7, cy - uy * s * 0.55 + ux * s * 0.7], tip = [cx + ux * s * 0.45, cy + uy * s * 0.45], c = [cx - ux * s * 0.55 + uy * s * 0.7, cy - uy * s * 0.55 - ux * s * 0.7];
      const fade = moving ? 1 - Math.abs(phase) * 1.2 : 1;
      ctx.globalAlpha = alpha * Math.max(0.25, fade);
      ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...tip); ctx.lineTo(...c);
      ctx.lineWidth = Math.max(2.4, len * (0.2 + 0.18 * bold)) + 2; ctx.strokeStyle = dark; ctx.stroke();
      ctx.lineWidth = Math.max(1.4, len * (0.2 + 0.18 * bold)); ctx.strokeStyle = `rgb(${f.rgb})`; ctx.stroke();
      sx += mx; sy += my; n++;
      if (!mid || j === (f.at.length >> 2) * 2) mid = { x: mx, y: my, ux, uy, len };
    }
    if (f.mine && n && mid) plates.push({ f, x: sx / n, y: sy / n, mid });
  }
  ctx.globalAlpha = 1;
  // an attack on you: a bold arrow across its front, and a plate saying who is pushing and with how much; yours: a plate only
  for (const { f, mid } of plates) {
    if (!f.on) continue;
    const L = Math.max(26, Math.min(60, mid.len * 4)), x0 = mid.x - mid.ux * L, y0 = mid.y - mid.uy * L, x1 = mid.x + mid.ux * L * 0.35, y1 = mid.y + mid.uy * L * 0.35, w = 4.5, g = 13, ux = mid.ux, uy = mid.uy;
    const p = (u, v) => [x0 + ux * u - uy * v, y0 + uy * u + ux * v], e = Math.hypot(x1 - x0, y1 - y0);
    ctx.beginPath(); [p(0, -w / 2), p(e - g, -w), p(e - g, -w * 2.3), p(e, 0), p(e - g, w * 2.3), p(e - g, w), p(0, w / 2)].forEach(([i, j], k) => (k ? ctx.lineTo(i, j) : ctx.moveTo(i, j))); ctx.closePath();
    ctx.fillStyle = `rgb(${f.rgb})`; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = dark; ctx.stroke();
  }
  ctx.font = `700 ${innerWidth > 820 ? 13 : 12}px system-ui,"Segoe UI",sans-serif`; ctx.textBaseline = "middle"; ctx.textAlign = "center";
  const laid = [];
  for (const { f, x, y } of plates) {
    const text = f.on ? `${f.name} pushes: ${f.left}` : `You: ${f.left}`, tw = ctx.measureText(text).width + 14, th = 20;
    let px = Math.max(tw / 2 + 4, Math.min(W - tw / 2 - 4, x)), py = Math.max(th + 4, Math.min(H - 4, y - 18));
    for (const r of laid) if (Math.abs(r.x - px) < (r.w + tw) / 2 && Math.abs(r.y - py) < th) py = r.y - th - 2; // plates never sit on each other
    laid.push({ x: px, y: py, w: tw });
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(px - tw / 2, py - th / 2, tw, th, 4) : ctx.rect(px - tw / 2, py - th / 2, tw, th);
    ctx.fillStyle = f.on ? "rgba(32,16,14,.88)" : "rgba(15,26,42,.82)"; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = `rgb(${f.rgb})`; ctx.stroke();
    ctx.fillStyle = "#f6f1e6"; ctx.fillText(text, px, py + 0.5);
  }
}
