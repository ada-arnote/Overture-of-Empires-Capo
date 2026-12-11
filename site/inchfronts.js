// SPDX-License-Identifier: AGPL-3.0-or-later
// Rhapsody of Realms: the fronts, drawn on the map as moving edges. Wherever one nation is attacking another, small chevrons in the
// attacker's colour lie along the border they are fighting over and march into the defender's land; the more strength behind the
// attack, the bolder they are. An attack on you also gets an arrow across its front and a plate with the attacker's name and the
// strength still in it, so where the pressure is and who is pushing can be read off the map, the panel folded or not.
// Your own borders are drawn too, as a clear line against each neighbour, with a plate on it: your strength against theirs and a bar
// that shows the balance. The front you aim at is gold and says what the share on the slider would send; a front you push on, or that
// is pushed on, pulses. Land you take flashes and counts up where it falls ("+6"); land you lose flashes red ("-3").
// Looks only: it reads the position and never changes it. With motion reduced, or the clock paused, the chevrons stand still.
import { NONE, dryRank, driedOf } from "../src/games/inch/live.js";
import { boardsHushed, whenAwake } from "../src/map/hush.js";

const MOST = 140, ALL = 900; // the most chevrons drawn for one front, and in all
const EDGE_MOST = 400, EDGE_ALL = 2400, PLATES = 6, NEAR = 7; // border pieces drawn per neighbour and in all; plates at most; a cell this many pixels apart or more shows plates
const FLASH = 700, COUNT = 1500, MERGE = 700; // how long taken land flashes and its count shows, in ms; a count this young takes in the next tick's land
let cv = null, ctx = null, fronts = [], edges = [], gains = [], board = null, queued = false, still = false, drawnAt = "", cellPx = 8, clear = 0;

/** Your borders: for each neighbour (NONE for empty land), the pairs (your cell, theirs) along the border you share, thinned evenly,
 *  with `cells`, how many pairs there were before thinning. Sea and dried land are no one's border. */
export function bordersAlong(p, b, h) {
  if (h < 0 || !p.land[h]) return [];
  const rank = dryRank(b), k = driedOf(p), by = new Map();
  for (const i of b.dry) {
    if (p.owner[i] !== h) continue;
    for (const m of b.near[i]) {
      if (!b.land[m] || rank[m] < k || p.owner[m] === h) continue;
      const o = p.owner[m];
      if (!by.has(o)) by.set(o, []);
      by.get(o).push(i, m);
    }
  }
  const out = [...by].map(([to, pairs]) => ({ to, pairs, cells: pairs.length / 2 })).sort((x, y) => y.cells - x.cells || x.to - y.to);
  let room = EDGE_ALL;
  for (const e of out) {
    const keep = Math.max(0, Math.min(EDGE_MOST, room, e.cells)), step = keep ? e.cells / keep : 1, thin = [];
    for (let j = 0; j < keep; j++) { const q = Math.floor(j * step) * 2; thin.push(e.pairs[q], e.pairs[q + 1]); }
    e.pairs = thin;
    room -= keep;
  }
  return out.filter((e) => e.pairs.length);
}

/** The cells that changed hands to or from `h` between two positions of one game: `took` by whom they were held, `lost` to whom. */
export function landMoved(before, after, h) {
  const took = new Map(), lost = new Map();
  if (!before || !after || before.owner.length !== after.owner.length || after.tick <= before.tick) return { took, lost };
  for (let i = 0; i < after.owner.length; i++) {
    const a = before.owner[i], z = after.owner[i];
    if (a === z) continue;
    if (z === h) { if (!took.has(a)) took.set(a, []); took.get(a).push(i); } else if (a === h) { if (!lost.has(z)) lost.set(z, []); lost.get(z).push(i); }
  }
  return { took, lost };
}
/** Land taken (sign 1) or lost (sign -1) flashes on the map and counts where it falls; `key` gathers one front's ticks into one count. */
export function flashLand(at, sign, key) {
  const now = performance.now(), g = gains.find((x) => x.key === key && x.sign === sign && now - x.born < MERGE);
  const cells = at.filter((c) => c >= 0);
  if (!cells.length) return;
  if (g) { g.n += cells.length; g.at = [...g.at, ...cells].slice(-120); g.born = now; g.cells.push(...cells.map((c) => [c, now])); }
  else gains.push({ key, sign, n: cells.length, at: cells.slice(-120), born: now, cells: cells.map((c) => [c, now]) });
  if (gains.length > 12) gains = gains.slice(-12);
  if (board && !queued) { queued = true; requestAnimationFrame(draw); }
}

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
 *  board's; `rgb` the nations' colours; `names` their names; `h` your nation; `paused` holds the chevrons still. `borders`: your own
 *  borders (bordersAlong), each with what its plate says: { to, pairs, cells, mine, theirs, aim, send, out, in }; `left`: how far
 *  from the left edge a panel covers the map, so that no plate goes under it; `say`: a plate's words in the skin's (site/words.js). */
export function showFronts(b, stage, list, { slot, rgb, names, h, paused, borders = [], left = 0, say = (t) => t }) {
  board = b;
  clear = left;
  still = paused;
  if (!b || !stage) { clearFronts(); return; }
  fronts = list.map((f) => ({ ...f, at: f.pairs.map((c) => slot.get(c) ?? -1), rgb: rgb[f.by] || [200, 190, 170], name: f.by === h ? "You" : names[f.by], mine: f.to === h || f.by === h, on: f.to === h }));
  edges = borders.map((e) => ({ ...e, at: e.pairs.map((c) => slot.get(c) ?? -1), rgb: e.to === NONE ? null : rgb[e.to] || [200, 190, 170], you: rgb[h] || [240, 230, 210], name: e.to === NONE ? say("Empty land") : names[e.to] }));
  layer(stage);
  drawnAt = "";
  if (!queued) { queued = true; requestAnimationFrame(draw); }
}
export function clearFronts() {
  fronts = []; edges = []; gains = []; board = null; drawnAt = "";
  if (cv) { cv.getContext("2d").clearRect(0, 0, cv.width, cv.height); cv.remove(); }
}

const dark = "rgba(20,15,12,.9)";
const wake = () => requestAnimationFrame(draw);
function draw(t) {
  queued = false;
  if (boardsHushed()) { queued = true; whenAwake(wake); return; } // stage hook: hidden in the menus, no frames (risk R3)
  const now = performance.now();
  gains = gains.filter((g) => now - g.born < COUNT);
  if (!cv || !board || !cv.isConnected || (!fronts.length && !edges.length && !gains.length)) { if (cv) cv.getContext("2d").clearRect(0, 0, cv.width, cv.height); return; }
  queued = true; requestAnimationFrame(draw); // while there are fronts, every frame: the camera may move under them
  const d = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight, quiet = calm(), moving = !still && !quiet;
  if (!moving && !gains.length) { // standing fronts are drawn again only when the map has moved or they have changed
    const f = fronts[0] || edges[0], a = board.place(f && f.at[0] >= 0 ? f.at[0] : 0), sig = `${W}x${H}/${a.x.toFixed(1)},${a.y.toFixed(1)},${a.r.toFixed(2)}`;
    if (sig === drawnAt) return;
    drawnAt = sig;
  } else drawnAt = "";
  if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  const tags = borderLines(t, W, H, moving), plates = [];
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
  const laid = borderPlates(tags, W, H);
  for (const { f, x, y } of plates) {
    if (laid.ids.has(f.on ? f.by : f.to)) continue; // the border's own plate already says it
    const text = f.on ? `${f.name} pushes: ${f.left}` : `You: ${f.left}`, tw = ctx.measureText(text).width + 14, th = 20;
    let px = Math.max(tw / 2 + 4, Math.min(W - tw / 2 - 4, x)), py = Math.max(th + 4, Math.min(H - 4, y - 18));
    for (const r of laid) if (Math.abs(r.x - px) < (r.w + tw) / 2 && Math.abs(r.y - py) < th) py = r.y - th - 2; // plates never sit on each other
    laid.push({ x: px, y: py, w: tw });
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(px - tw / 2, py - th / 2, tw, th, 4) : ctx.rect(px - tw / 2, py - th / 2, tw, th);
    ctx.fillStyle = f.on ? "rgba(32,16,14,.88)" : "rgba(15,26,42,.82)"; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = `rgb(${f.rgb})`; ctx.stroke();
    ctx.fillStyle = "#f6f1e6"; ctx.fillText(text, px, py + 0.5);
  }
  landFlashes(now, moving);
}

/** Your borders as clear lines: a dark casing and a pale stroke along every shared edge, gold where you aim, red where you are pushed,
 *  pulsing where an attack is under way. Returns, for each neighbour with a plate to show, where its border can be seen. */
function borderLines(t, W, H, moving) {
  const tags = new Map(), seen = [], pulse = moving ? 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t / 230)) : 1;
  for (const e of edges) {
    const pts = [], hot = e.aim || e.out || e.in, colour = e.aim ? "255,210,90" : e.in ? "255,122,92" : "246,241,230", empty = e.to === NONE;
    ctx.globalAlpha = (empty && !e.aim ? 0.55 : 1) * (hot ? pulse : 1);
    ctx.setLineDash(empty && !e.aim ? [3, 4] : []);
    let gap = 0;
    for (const casing of [true, false]) {
      ctx.beginPath();
      for (let j = 0; j < e.at.length; j += 2) {
        if (e.at[j] < 0 || e.at[j + 1] < 0) continue;
        const P = board.place(e.at[j]), Q = board.place(e.at[j + 1]);
        if (!Number.isFinite(P.x) || !Number.isFinite(Q.x)) continue;
        const dx = Q.x - P.x, dy = Q.y - P.y, len = Math.hypot(dx, dy);
        if (len < 1.5) continue;
        const mx = (P.x + Q.x) / 2, my = (P.y + Q.y) / 2;
        if (mx < -20 || my < -20 || mx > W + 20 || my > H + 20) continue;
        const k = len * 0.3, ux = -dy / len, uy = dx / len; // half the shared edge of two hexes, a little over so the pieces join
        ctx.moveTo(mx - ux * k, my - uy * k); ctx.lineTo(mx + ux * k, my + uy * k);
        if (casing) { pts.push(mx, my); gap = Math.max(gap, len); seen.push(len); }
      }
      const w = empty && !e.aim ? 1.5 : e.aim ? 3.2 : 2.2;
      if (casing && !(empty && !e.aim)) { ctx.lineWidth = w + 3; ctx.strokeStyle = dark; ctx.stroke(); } else if (!casing) { ctx.lineWidth = w; ctx.strokeStyle = `rgb(${colour})`; ctx.stroke(); }
    }
    ctx.setLineDash([]);
    if (pts.length && gap >= NEAR && (!empty || e.aim)) tags.set(e.to, { e, pts });
  }
  ctx.globalAlpha = 1;
  if (seen.length) cellPx = seen.sort((a, b) => a - b)[seen.length >> 1]; // how far apart two cells are on the screen now
  return tags;
}

/** A plate on each border that has one to show, most pressing first: the one you aim at, then any pushed on, then the longest.
 *  It sits on the visible piece of the border nearest the middle of what can be seen. Returns where the plates lie. */
function borderPlates(tags, W, H) {
  const laid = [], ids = new Set(), list = [...tags.values()].sort((x, y) => !!y.e.aim - !!x.e.aim || !!y.e.in - !!x.e.in || !!y.e.out - !!x.e.out || y.pts.length - x.pts.length).slice(0, PLATES);
  const big = innerWidth > 820 ? 13 : 12;
  for (const { e, pts } of list) {
    let cx = 0, cy = 0;
    for (let j = 0; j < pts.length; j += 2) { cx += pts[j]; cy += pts[j + 1]; }
    cx /= pts.length / 2; cy /= pts.length / 2;
    let x = pts[0], y = pts[1];
    for (let j = 2; j < pts.length; j += 2) if (Math.hypot(pts[j] - cx, pts[j + 1] - cy) < Math.hypot(x - cx, y - cy)) { x = pts[j]; y = pts[j + 1]; }
    const empty = e.to === NONE, head = empty ? e.name : `You ${e.mine}  vs  ${e.name} ${e.theirs}`, foot = e.send || (e.in ? `${e.name} pushes at you: ${e.in}` : e.out ? `Your push: ${e.out}` : ""); // the empty side's name and the send line come in the skin's words
    ctx.font = `700 ${big}px system-ui,"Segoe UI",sans-serif`;
    const w1 = ctx.measureText(head).width;
    ctx.font = `600 ${big - 1}px system-ui,"Segoe UI",sans-serif`;
    const w2 = foot ? ctx.measureText(foot).width : 0, tw = Math.max(w1, w2, 60) + 16, th = (empty ? 18 : 26) + (foot ? 16 : 0);
    let px = Math.max(clear + tw / 2 + 4, Math.min(W - tw / 2 - 4, x)), py = Math.max(th / 2 + 4, Math.min(H - th / 2 - 4, y - th / 2 - 8));
    for (let k = 0; k < 8; k++) { const hit = laid.find((r) => Math.abs(r.x - px) < (r.w + tw) / 2 + 2 && Math.abs(r.y - py) < (r.h + th) / 2 + 2); if (!hit) break; py = hit.y - (hit.h + th) / 2 - 3; } // plates never sit on each other
    laid.push({ x: px, y: py, w: tw, h: th });
    ids.add(e.to);
    const left = px - tw / 2, top = py - th / 2;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(left, top, tw, th, 5) : ctx.rect(left, top, tw, th);
    ctx.fillStyle = e.in ? "rgba(32,16,14,.9)" : "rgba(15,22,34,.88)"; ctx.fill();
    ctx.lineWidth = e.aim ? 2.5 : 1.5; ctx.strokeStyle = e.aim ? "rgb(255,210,90)" : e.in ? "rgb(255,122,92)" : "rgba(246,241,230,.55)"; ctx.stroke();
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#f6f1e6";
    ctx.font = `700 ${big}px system-ui,"Segoe UI",sans-serif`;
    ctx.fillText(head, px, top + 10);
    if (!empty) { // the balance: your colour against theirs, in proportion to your strength and theirs
      const bx = left + 8, bw = tw - 16, by = top + 19, share = e.mine + e.theirs > 0 ? e.mine / (e.mine + e.theirs) : 0.5;
      ctx.fillStyle = `rgb(${e.you})`; ctx.fillRect(bx, by, bw * share, 4);
      ctx.fillStyle = `rgb(${e.rgb})`; ctx.fillRect(bx + bw * share, by, bw * (1 - share), 4);
      ctx.fillStyle = "#f6f1e6"; ctx.fillRect(bx + bw / 2 - 0.5, by - 1, 1, 6); // the middle: even
    }
    if (foot) { ctx.font = `600 ${big - 1}px system-ui,"Segoe UI",sans-serif`; ctx.fillStyle = e.aim ? "rgb(255,214,110)" : e.in ? "rgb(255,160,135)" : "#d8d2c4"; ctx.fillText(foot, px, top + th - 9); }
  }
  laid.ids = ids;
  return laid;
}

/** Land just taken flashes pale, land just lost flashes red, and each front's count rises and fades where it fell. */
function landFlashes(now, moving) {
  if (!gains.length) return;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (const g of gains) {
    const age = now - g.born;
    for (const [c, at] of g.cells) {
      const a = now - at;
      if (a >= FLASH) continue;
      const P = board.place(c);
      if (!Number.isFinite(P.x)) continue;
      ctx.globalAlpha = 0.7 * (1 - a / FLASH);
      ctx.fillStyle = g.sign > 0 ? "#fffaf0" : "#ff5a3c";
      ctx.beginPath(); ctx.arc(P.x, P.y, Math.max(2, cellPx * 0.6), 0, 7); ctx.fill();
    }
    g.cells = g.cells.filter(([, at]) => now - at < FLASH);
    let sx = 0, sy = 0, n = 0;
    for (const c of g.at) { const P = board.place(c); if (Number.isFinite(P.x)) { sx += P.x; sy += P.y; n++; } }
    if (!n) continue;
    const rise = moving ? (age / COUNT) * 22 : 0, text = `${g.sign > 0 ? "+" : "-"}${g.n}`;
    ctx.globalAlpha = Math.min(1, 1.6 * (1 - age / COUNT));
    ctx.font = `800 ${innerWidth > 820 ? 17 : 15}px system-ui,"Segoe UI",sans-serif`;
    ctx.lineWidth = 4; ctx.strokeStyle = dark; ctx.strokeText(text, sx / n, sy / n + 14 - rise);
    ctx.fillStyle = g.sign > 0 ? "#fffaf0" : "#ff8a70"; ctx.fillText(text, sx / n, sy / n + 14 - rise);
  }
  ctx.globalAlpha = 1;
}
