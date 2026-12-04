// SPDX-License-Identifier: AGPL-3.0-or-later
// World fill (p59): board first, a map much wider than its room opens as tall as the room, on your own land (src/map/board.js fill).
// This is what the page adds round it: a Whole map button in the zoom row, an overview in a corner (the whole world, your view as a
// box: click to go there), buttons at the room's edges to move the view, and a marker at the edge for a move made out of sight.
import { edgeSpot, miniSize } from "../src/map/view.js";

const NS = "http://www.w3.org/2000/svg";
/** A small line icon, drawn in the button's own colour. */
function icon(d, ring = false) {
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true");
  if (ring) { const c = document.createElementNS(NS, "circle"); for (const [k, v] of [["cx", 12], ["cy", 12], ["r", 8]]) c.setAttribute(k, v); s.append(c); }
  const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); s.append(p);
  return s;
}
const EDGES = [["left", "Look further left", -1, 0, "M15 5l-7 7 7 7"], ["right", "Look further right", 1, 0, "M9 5l7 7-7 7"], ["up", "Look further up", 0, -1, "M5 15l7-7 7 7"], ["down", "Look further down", 0, 1, "M5 9l7 7 7-7"]];

/**
 * T: the table; board(): the board now; on(): is the page board first now; room(): the board's room as { left, top, right, bottom }
 * from each edge of the window (what table.js gave the board); zoom: the zoom row; el: the page's element maker.
 */
export function worldView({ T, board, on, room, zoom, el }) {
  const whole = el("button", undefined, "quiet whole");
  whole.type = "button"; whole.hidden = true; whole.title = "Whole map"; whole.setAttribute("aria-label", "Whole map");
  whole.append(icon("M4 12h16M12 4c3.2 3 3.2 13 0 16M12 4c-3.2 3-3.2 13 0 16", true));
  whole.onclick = () => board()?.whole?.();
  zoom.append(whole);
  // the overview: a button, so the keyboard reaches it. A click goes to that point; Enter shows the whole map; arrows move the view
  const over = el("button", undefined, "overview"), pic = document.createElement("canvas"), flat = document.createElement("canvas");
  over.type = "button"; over.id = "overview"; over.hidden = true; over.append(pic);
  over.setAttribute("aria-label", "The whole map, with your view as a box. Arrows move your view. Enter shows the whole map.");
  over.onclick = (e) => {
    const b = board(), v = b?.view?.();
    if (!v) return;
    if (!e.detail) { b.whole(); document.getElementById("stage").focus({ preventScroll: true }); return; } // Enter or Space: the overview goes with the whole map in view, so the keyboard goes to the board
    const r = pic.getBoundingClientRect();
    b.lookAt(((e.clientX - r.left) / r.width) * v.w, ((e.clientY - r.top) / r.height) * v.h);
  };
  over.onkeydown = (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; board()?.step?.(d[0] * 0.25, d[1] * 0.25); e.preventDefault(); e.stopPropagation(); };
  document.body.append(over);
  const edges = EDGES.map(([k, name, dx, dy, d]) => {
    const b = el("button", undefined, `edge-pan ${k}`);
    b.type = "button"; b.hidden = true; b.setAttribute("aria-label", name); b.title = name; b.append(icon(d));
    b.onclick = () => board()?.step?.(dx * 0.5, dy * 0.5);
    document.body.append(b);
    return [k, b];
  });
  /** Moves made out of sight: one marker a seat, at the room's edge, pointing to where it was; it goes when that place comes into view, or after a while. */
  const marks = [];
  let flatAt = 0, cleared = "";
  /** The view of a filled map, board first, or null. */
  const filled = () => { if (!on() || T.demo) return null; const v = board()?.view?.(); return v?.fill ? v : null; };
  const edgesOf = () => { const f = room(); return { left: f.left, top: f.top, right: innerWidth - f.right, bottom: innerHeight - f.bottom }; };
  const stageAt = () => document.getElementById("stage").getBoundingClientRect();
  function refresh() {
    const v = filled(), r = edgesOf(), w = r.right - r.left, h = r.bottom - r.top;
    whole.hidden = !v;
    document.body.classList.toggle("filled", !!v);
    const shown = !!v && w >= 700 && h >= 420 && v.zoom > 1.01 && !T.catching; // on a small window, or at the whole map, it would only cover the map
    over.hidden = !shown;
    if (shown) paint(v, r, w, h);
    for (const [k, b] of edges) {
      b.hidden = !v || !v.can[k] || T.catching;
      if (b.hidden) continue;
      const x = k === "left" ? r.left + 8 : r.right - 48, y = k === "up" ? r.top + 8 : k === "down" ? r.bottom - 48 : (r.top + r.bottom) / 2 - 20;
      b.style.left = `${Math.round(x)}px`; b.style.top = `${Math.round(y)}px`;
    }
    placeMarks(v, r);
    keepClear();
  }
  function paint(v, r, w, h) {
    const size = miniSize(v.w, v.h, Math.max(150, Math.min(240, w * 0.2)), Math.max(80, h * 0.24)), k = Math.min(2, devicePixelRatio || 1);
    if (flat.width !== size.w || flat.height !== size.h || performance.now() - flatAt > 1000) { flat.width = size.w; flat.height = size.h; board().overview(flat); flatAt = performance.now(); }
    if (pic.width !== Math.round(size.w * k)) { pic.width = Math.round(size.w * k); pic.height = Math.round(size.h * k); }
    pic.style.width = `${size.w}px`; pic.style.height = `${size.h}px`;
    over.style.left = `${Math.round(r.left + 8)}px`; over.style.top = `${Math.round(r.bottom - 8 - size.h - 8)}px`;
    const g = pic.getContext("2d"), sx = pic.width / v.w, sy = pic.height / v.h;
    g.clearRect(0, 0, pic.width, pic.height);
    g.drawImage(flat, 0, 0, pic.width, pic.height);
    g.beginPath();
    v.room.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](Math.max(1.5 * k, Math.min(pic.width - 1.5 * k, x * sx)), Math.max(1.5 * k, Math.min(pic.height - 1.5 * k, y * sy))));
    g.closePath();
    g.fillStyle = "rgba(255,250,236,.16)"; g.fill();
    g.lineJoin = "round"; g.lineWidth = 3 * k; g.strokeStyle = "rgba(18,14,10,.85)"; g.stroke();
    g.lineWidth = 1.5 * k; g.strokeStyle = "#fbf3dc"; g.stroke();
  }
  /** A move out of sight: cells (the board's own numbers), in a seat's colour and name. */
  function offView(cells, rgb, name) {
    const b = board();
    if (!filled() || !cells?.length || !b?.at) return;
    const s = stageAt(), pts = cells.map((i) => [i, b.at(i)]).filter(([, q]) => q && Number.isFinite(q.x));
    if (!pts.length) return;
    const mx = pts.reduce((n, [, q]) => n + q.x, 0) / pts.length, my = pts.reduce((n, [, q]) => n + q.y, 0) / pts.length;
    const at = pts.reduce((a, p) => (Math.hypot(p[1].x - mx, p[1].y - my) < Math.hypot(a[1].x - mx, a[1].y - my) ? p : a))[0]; // the place nearest the middle of the move
    if (!edgeSpot(mx + s.left, my + s.top, edgesOf())) return; // in plain sight
    let m = marks.find((x) => x.name === name);
    if (!m) {
      const node = el("button", undefined, "edge-mark"), arrow = icon("M5 12h12M12 6l6 6-6 6");
      node.type = "button"; node.append(arrow); document.body.append(node);
      m = { name, node, arrow };
      node.onclick = () => { board()?.goTo?.(m.at); drop(m); };
      marks.push(m);
    }
    Object.assign(m, { at, until: performance.now() + 8000 });
    m.node.style.setProperty("--seat", `rgb(${rgb})`);
    m.node.setAttribute("aria-label", `${name} moved out of sight. Look there.`); m.node.title = `${name} moved out of sight`;
    refresh();
  }
  function drop(m) { m.node.remove(); marks.splice(marks.indexOf(m), 1); }
  function placeMarks(v, r) {
    const b = board(), s = stageAt(), now = performance.now();
    for (const m of [...marks]) {
      const q = v && now < m.until ? b?.at?.(m.at) : null, spot = q && Number.isFinite(q.x) ? edgeSpot(q.x + s.left, q.y + s.top, r, 26) : null;
      if (!spot) { drop(m); continue; } // gone, come into view, or the map is no longer filled
      m.node.style.left = `${Math.round(spot.x - 18)}px`; m.node.style.top = `${Math.round(spot.y - 18)}px`;
      m.arrow.style.transform = `rotate(${spot.angle}rad)`;
    }
  }
  /** Names on the map keep clear of the page's own parts over the board: the drawer, the ticker, the log, the overview, the buttons. */
  function keepClear() {
    const b = board();
    if (!b?.keepClear) return;
    const list = on() && !T.demo ? ["act", "ticker", "record", "overview"].map((id) => document.getElementById(id)).concat(edges.map(([, e]) => e), marks.map((m) => m.node)).filter((e) => e && !e.hidden && e.getClientRects().length).map((e) => { const q = e.getBoundingClientRect(); return { x0: q.left - 4, y0: q.top - 4, x1: q.right + 4, y1: q.bottom + 4 }; }) : [];
    const key = JSON.stringify(list.map((q) => [q.x0, q.y0, q.x1, q.y1].map(Math.round)));
    if (key !== cleared) { cleared = key; b.keepClear(list); }
  }
  /** Is a point on the screen under the overview? Then it steps aside while that place is chosen, so it never covers play. */
  function under(x, y) {
    if (over.hidden) return;
    const q = over.getBoundingClientRect(), hit = x > q.left - 12 && x < q.right + 12 && y > q.top - 12 && y < q.bottom + 12;
    over.classList.toggle("under", hit);
  }
  setInterval(() => { if (!document.hidden && (!over.hidden || marks.length)) refresh(); }, 1000);
  return { refresh, offView, under, clear: () => { over.classList.remove("under"); } };
}
