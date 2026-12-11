// SPDX-License-Identifier: AGPL-3.0-or-later
// The hex board for a game's screen: the moving one when the device can draw it, else a still picture that can be tapped.
import { LOOKS, canDraw, canHigh, createBoard } from "../src/map/board.js";
// tier hook: render quality, Flat, Standard or High (src/map/tier.js)
import { firstKind, keepTier, kept as keeper, kindReady, markSlow, onDesk, openTier, tierItems } from "./render.js";
import { STYLES, STYLE_KEY, stylesFor } from "../src/map/style.js";
import { ICONS, RGB } from "./table.js";
// reading hook (p10-reading)
import { legend } from "../src/map/glyphs.js";
// figures hook
import { shelf } from "./shelf.js";

/** The seats' patterns for the still board, the same six as on the moving board and the score bar: /, dots, |, x, \, -. */
function patterns(make, f) {
  const defs = make("defs", {}), ink = "rgba(16,12,10,.45)", line = (d, w) => make("path", { d, stroke: ink, "stroke-width": w, fill: "none" });
  [["M0 8L8 0M-2 2L2-2M6 10L10 6"], [], ["M4 0V8"], ["M0 8L8 0M0 0L8 8"], ["M0 0L8 8M-2 6L2 10M6-2L10 2"], ["M0 4H8"]].forEach((paths, k) => {
    const p = make("pattern", { id: `seat-${k}`, width: 8, height: 8, patternUnits: "userSpaceOnUse", patternTransform: `scale(${f})` }); // about 8 screen pixels
    if (k === 1) p.append(make("circle", { cx: 4, cy: 4, r: 1.6, fill: ink }));
    for (const d of paths) p.append(line(d, 1.5));
    defs.append(p);
  });
  return defs;
}

/** reading hook (p10-reading): what the still board writes on a cell, from all its pieces, as lines [text, rise, size]: a port's rate, a number and its pips, a flag on what can act. */
function stillLines(list) {
  const out = [];
  for (const p of list || []) {
    if (p.kind === "token") { out.push([String(p.n), 1, 15]); if (p.pips) out.push(["•".repeat(p.pips), 14, 13]); }
    else if (p.kind === "port" && p.rate) out.push([p.rate, -14, 10]);
    else if (p.kind === "tower") out.push([`${p.count}⌂${p.buy ? "⚑" : ""}`, 6, 15]);
    else if (p.kind === "unit") out.push([`${"▲".repeat(p.rank)}${p.ready ? "⚑" : ""}`, 6, 15]);
  }
  return out;
}

/**
 * p60: what the still board draws for the pieces that are not words, as the Flat look draws them: routes and the links between
 * them, depots and towns, the toll gate, farms, forts, woods and cairns. Without it a device that cannot draw the moving board
 * (software graphics) showed none of them. make: the SVG maker; list: every piece; mid(i): a cell's middle, or null; S: a hex's size.
 * Returns [links, marks]: the links go under the words, the marks over the cells.
 */
export function stillMarks(make, list, mid, S) {
  const INK = "#1a1411", links = [], marks = [], none = { "pointer-events": "none" };
  const numbered = new Set((list || []).filter((p) => p.kind === "token").map((p) => p.at));
  const shape = (pts, fill, w = 2) => make("polygon", { points: pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "), fill, stroke: INK, "stroke-width": w, "stroke-linejoin": "round", ...none });
  const blob = (cx, cy, rx, ry, fill, w = 1.5) => make("ellipse", { cx: cx.toFixed(1), cy: cy.toFixed(1), rx: rx.toFixed(1), ry: ry.toFixed(1), fill, stroke: INK, "stroke-width": w, ...none });
  for (const p of list || []) {
    const c = mid(p.at);
    if (!c) continue;
    if (p.kind === "edge") { // p84: a road on a hex edge, from near one corner to near the other
      const [ax, ay] = [c[0] + p.a[0] * S, c[1] + p.a[1] * S], [bx, by] = [c[0] + p.b[0] * S, c[1] + p.b[1] * S], k = 0.17;
      if (p.ship) { // ruling 200: a ship, a hull across the edge's middle
        const mx = (ax + bx) / 2, my = (ay + by) / 2, ux = (bx - ax) / 2, uy = (by - ay) / 2, P = (u, v) => [mx + ux * u - uy * v, my + uy * u + ux * v];
        links.push(shape([P(-0.62, 0), P(0.62, 0), P(0.4, 0.22), P(-0.4, 0.22)], `rgb(${p.rgb})`, 2), shape([P(-0.05, 0), P(-0.05, -0.5), P(0.3, -0.05)], "#fdf6e4", 1.5));
        continue;
      }
      for (const [w, stroke] of [[9, INK], [5.5, `rgb(${p.rgb})`]]) links.push(make("line", { x1: (ax + (bx - ax) * k).toFixed(1), y1: (ay + (by - ay) * k).toFixed(1), x2: (bx - (bx - ax) * k).toFixed(1), y2: (by - (by - ay) * k).toFixed(1), stroke, "stroke-width": w, "stroke-linecap": "round", ...none }));
      continue;
    }
    const corner = p.dx !== undefined; // p84: a building on a corner of its hex
    const [x, y] = corner ? [c[0] + p.dx * S, c[1] + p.dy * S] : c, h = S * (corner ? 0.5 : 0.62), kind = { well: "cairn", quay: "port", watch: "fort", archive: "depot" }[p.kind] || p.kind; // Rhapsody of Realms's places
    if (kind === "route") {
      for (const j of p.joins || []) { // a link from hex to hex in the seat's colour, stopping short of a number
        const d = mid(j.to);
        if (!d) continue;
        const dx = d[0] - x, dy = d[1] - y, l = Math.hypot(dx, dy) || 1, off = ((j.lane ?? 0) - ((j.of ?? 1) - 1) / 2) * 7, nx = (-dy / l) * off, ny = (dx / l) * off;
        const a = numbered.has(p.at) ? (S * 0.5) / l : 0, b = 1 - (numbered.has(j.to) ? (S * 0.5) / l : 0);
        for (const [w, stroke] of [[9, INK], [5.5, `rgb(${j.rgb})`]]) links.push(make("line", { x1: (x + dx * a + nx).toFixed(1), y1: (y + dy * a + ny).toFixed(1), x2: (x + dx * b + nx).toFixed(1), y2: (y + dy * b + ny).toFixed(1), stroke, "stroke-width": w, "stroke-linecap": "round", ...none }));
      }
      (p.seats || []).forEach((rgb, k) => { const t = -0.9 + k * 0.55; marks.push(blob(x + Math.cos(t) * h * 0.8, y + Math.sin(t) * h * 0.55 - h * 0.35, h * 0.24, h * 0.13, `rgb(${rgb})`)); }); // a route not yet tied to anything
    } else if (kind === "depot" || kind === "town") { // a house, or a house with a tower, by the hex's number
      const town = kind === "town", X = corner ? x : x + h * 0.78, Y = corner ? y + h * 0.35 : y + h * 0.5, k = town ? 1.15 : 1.05, P = ([u, v]) => [X + u * h * k, Y + v * h * k];
      const outline = town ? [[-0.62, 0], [-0.62, -0.5], [-0.24, -0.86], [0.12, -0.5], [0.12, -1.02], [0.64, -1.02], [0.64, 0]] : [[-0.42, 0], [-0.42, -0.48], [0, -0.88], [0.42, -0.48], [0.42, 0]];
      const halo = shape(outline.map(P), "none", 5.5); halo.setAttribute("stroke", "rgba(253,246,228,.92)");
      marks.push(halo, shape(outline.map(P), p.rgb ? `rgb(${p.rgb})` : "#b9ad93", 2.4));
      if (p.harbour) { const [hx, hy] = P([town ? -0.24 : 0, -0.6]); marks.push(make("circle", { cx: hx.toFixed(1), cy: hy.toFixed(1), r: (h * 0.1).toFixed(1), fill: "#fdf6e4", stroke: INK, "stroke-width": 1.2, ...none })); }
    } else if (kind === "pirate") { // ruling 200: a dark hull with a black sail
      marks.push(shape([[x - h * 0.7, y + h * 0.1], [x + h * 0.7, y + h * 0.1], [x + h * 0.45, y + h * 0.4], [x - h * 0.45, y + h * 0.4]], "#3a2c22", 1.5));
      marks.push(shape([[x - h * 0.05, y + h * 0.1], [x - h * 0.05, y - h * 0.8], [x + h * 0.5, y], [x - h * 0.05, y]], "#1b1b1b", 1.5));
    } else if (kind === "gate") { // two posts and a bar
      marks.push(shape([[x - h * 0.6, y - h * 0.95], [x - h * 0.42, y - h * 0.95], [x - h * 0.42, y - h * 0.05], [x - h * 0.6, y - h * 0.05]], "#3a2c22", 1.5));
      marks.push(shape([[x + h * 0.42, y - h * 0.95], [x + h * 0.6, y - h * 0.95], [x + h * 0.6, y - h * 0.05], [x + h * 0.42, y - h * 0.05]], "#3a2c22", 1.5));
      marks.push(shape([[x - h * 0.6, y - h * 0.75], [x + h * 0.6, y - h * 0.75], [x + h * 0.6, y - h * 0.59], [x - h * 0.6, y - h * 0.59]], "#e9c46a", 1.5));
    } else if (kind === "farm") { for (let k = -1; k <= 1; k++) marks.push(blob(x, y + k * h * 0.28, h * 0.62, h * 0.1 + 1, k ? "#d9b85a" : "#e8cc70")); }
    else if (kind === "fort") {
      marks.push(shape([[-0.55, 0.2], [-0.55, -0.55], [-0.36, -0.55], [-0.36, -0.42], [-0.12, -0.42], [-0.12, -0.55], [0.12, -0.55], [0.12, -0.42], [0.36, -0.42], [0.36, -0.55], [0.55, -0.55], [0.55, 0.2]].map(([u, v]) => [x + u * h, y + v * h]), p.rgb ? `rgb(${p.rgb.map((v) => Math.round(v * 0.55 + 90))})` : "#b9ad93", 2.5));
    } else if (kind === "cairn") { for (const [u, v, r] of [[-0.2, 0.05, 0.2], [0.18, 0.08, 0.18], [0, -0.14, 0.17]]) marks.push(blob(x + u * h, y + v * h, r * h, r * h * 0.8, "#9a9384")); }
    else if (kind === "tree") { for (const [u, v, k] of [[-0.24, 0.1, 0.8], [0.22, 0.14, 0.75], [0, -0.06, 1]]) { const X = x + u * h, Y = y + v * h, t = h * k; marks.push(shape([[X, Y - t * 0.9], [X + t * 0.38, Y + t * 0.22], [X - t * 0.38, Y + t * 0.22]], "#2f5a34", 1.5)); } }
  }
  return [links, marks];
}

/**
 * p76: o.ghost(i), optional: the piece a tap on cell i would put there ({ kind, rgb, seat } or { model, rgb, size }), shown
 * see-through under the pointer in the desktop app.
 * o.picture and o.fine { cells, of } for a board of provinces. Otherwise o: cells (axial), fit (the cells to frame, or all), rough[], sea[], ground(i, style), terrain(i), owner() -> seats or -1 by cell, pieces() -> standing pieces, tap(i), can(i).
 * A board opens tilted, as a model on a table, unless the player chose a look, or this device was found too slow for it (then Flat, which stays one tap away in Settings).
 */
export function hexBoard(T, stage, o) {
  let b = null, svg = null, pat = false, room = {}, given = {}; // layout hook: given, the free part as the shell gave it
  let seatsNow = o.seats || null; // p90: a game's own seat colours (Rhapsody of Realms deals one for every nation), else the seats'
  const seatRGB = (s) => (seatsNow ? seatsNow[s] : RGB[s]) || RGB[s % RGB.length] || [150, 150, 150];
  // reading hook (p10-reading): the key to the symbols on the board, at the foot of the free part of the screen
  const key = o.reading?.key ? legend(o.reading.key) : null;
  if (key) { key.classList.add("paper"); Object.assign(key.style, { position: "absolute", zIndex: 1, padding: "4px 8px", borderRadius: "var(--r-2)", boxShadow: "var(--lift-1)", font: "600 var(--fs-1)/1.2 var(--sans)", pointerEvents: "none" }); }
  // layout hook (p12-layout): beside a zoom row at the foot (a phone on its side, a small window) the key stands beside it, on its line
  const placeKey = (at = given) => { if (!key) return; const low = innerWidth > 700, aside = document.body.classList.contains("side") ? 160 : 0; Object.assign(key.style, { left: `${(at.left || 0) + 10 + aside}px`, bottom: low ? `${(at.bottom || 0) + (aside ? 12 : 10)}px` : "auto", top: low ? "auto" : `${(at.top || 0) + 6}px` }); if (key.parentNode !== stage || key !== stage.lastChild) stage.append(key); }; // a phone: under the seats, clear of the move sheet and its notes
  /** The still picture keeps to the free part of the screen too, clear of the panels. */
  const fit = () => { if (svg) Object.assign(svg.style, { left: `${room.left || 0}px`, top: `${room.top || 0}px`, width: `calc(100% - ${(room.left || 0) + (room.right || 0)}px)`, height: `calc(100% - ${(room.top || 0) + (room.bottom || 0)}px)` }); };
  const kept = T.read(), SLOW = "capo-3d-slow", get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  // styles hook: a game's ground may take the style's own colours (style.js lands), so ground(i) is asked with the style worn
  let worn = get(STYLE_KEY) || "war";
  const ground = (i) => o.ground(i, worn);
  // weak devices by their own account (2 GB or less, under 4 cores, data saver) open flat; the rest are timed as they open
  const weak = firstKind() !== "desktop" /* p148: the desktop app opens in relief on any new install; its boards are still timed while they open and step down if they drag */ && (navigator.deviceMemory <= 2 || navigator.hardwareConcurrency < 4 || !!navigator.connection?.saveData) || !!get(SLOW);
  // tier hook: the tier this board opens at, from where the page runs and what the device can do; Flat is the Flat look
  const store = keeper(), chose3d = !!LOOKS[kept] && kept !== "flat", tierOf = (kind) => openTier({ kind, store, weak, chose3d, able: canHigh });
  let kind = firstKind(), tier = tierOf(kind);
  const toTier = (v) => {
    const was = tier;
    tier = v;
    if (!b) return;
    if (v === "flat") { b.setLook("flat"); return; }
    if (was === "flat" && b.look === "flat") { const k = T.read(); b.setLook(LOOKS[k] && k !== "flat" ? k : "relief"); }
    b.setTier(v);
  };
  const still = () => {
    const list = o.fine ? o.fine.cells : o.cells;
    const ns = "http://www.w3.org/2000/svg", S = 30, W = Math.sqrt(3) * S, owner = o.owner(), make = (t, at) => { const e = document.createElementNS(ns, t); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); return e; };
    const xs = list.map(([q, r]) => W * (q + r / 2)), ys = list.map(([, r]) => S * 1.5 * r), x0 = Math.min(...xs) - W, y0 = Math.min(...ys) - S * 1.5; // the board's own extent, with a margin
    // p60: a board of fine cells is framed by its own extent too; a wide world drawn in a square round the middle was a speck, its pieces unread
    svg = make("svg", { viewBox: `${x0} ${y0} ${Math.max(...xs) + W - x0} ${Math.max(...ys) + S * 1.5 - y0}` });
    const fineSize = Math.max(40, (Math.max(...xs) + W - x0) / 80);
    const grow = o.fine ? fineSize / 15 : Math.max(1, (Math.max(...xs) + W - x0) / 1400);
    const where = new Map(o.pieces().map((p) => [p.at, p])), all = new Map();
    for (const p of o.pieces()) (all.get(p.at) || all.set(p.at, []).get(p.at)).push(p); // reading hook (p10-reading): every piece on a cell is read
    const marked = (s) => (o.rims ? (s >= 0 && o.marks?.[s]) || 0 : pat && s >= 0 ? 1 + (s % 6) : 0); // p90: a game that deals second marks draws those, whatever the setting
    if (pat || (o.rims && o.marks?.some(Boolean))) svg.append(patterns(make, svg.viewBox.baseVal.width / Math.max(240, stage.clientWidth)));
    const words = [], laid = [], rimmed = typeof o.reading?.rim === "function" ? !!o.reading.rim(worn) : !!o.reading?.rim; // styles hook: a style may fill owned land instead
    // p60: the cells' middles, for the pieces drawn as shapes; on a board of fine cells, each place's middle cell, and shapes sized to the map
    const mids = new Map();
    list.forEach(([q, r], k) => { const i = o.fine ? o.fine.of[k] : k; if (i >= 0 && (!o.fine || o.fine.mid[i] === k)) mids.set(i, [W * (q + r / 2), S * 1.5 * r]); });
    const [links, marks] = stillMarks(make, o.pieces(), (i) => mids.get(i) || null, o.fine ? S * grow * 0.8 : S);
    const cellAt = o.rims && o.fine ? new Map(list.map(([q2, r2], k2) => [`${q2},${r2}`, k2])) : null; // p90: the rim's neighbours
    list.forEach(([q, r], k) => {
      const i = o.fine ? o.fine.of[k] : k, x = W * (q + r / 2), y = S * 1.5 * r;
      if (i < 0) return;
      const s = owner[i], p = !o.fine || o.fine.mid[i] === k ? where.get(i) : null, own = s >= 0 ? seatRGB(s) : null, rim = o.fine && s >= 0 ? `rgb(${own})` : o.fine ? `rgb(${ground(i)})` : "#12171a";
      const ring = rimmed && s >= 0, corner = (k, f = 1) => { const a = (Math.PI / 180) * (60 * k - 90); return `${x + S * f * Math.cos(a)},${y + S * f * Math.sin(a)}`; }; // reading hook (p10-reading): rim, not flood
      const g = make("polygon", { points: [0, 1, 2, 3, 4, 5].map((k) => corner(k)).join(" "), fill: `rgb(${s < 0 || ring ? ground(i) : own})`, stroke: rim, "stroke-width": 2 });
      if (o.rims && o.fine && s >= 0) { // p90: one darker rim of the owner's colour on each side where owners differ, none inside
        const at = cellAt, dark = `rgb(${own.map((v) => Math.round(v * 0.5))})`;
        [[1, -1], [1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1]].forEach(([dq, dr], e) => {
          const n = at.get(`${q + dq},${r + dr}`), t = n === undefined ? -1 : o.fine.of[n];
          if (t >= 0 && owner[t] === s) return;
          const [ax, ay] = corner(e, 0.93).split(",").map(Number), [bx, by] = corner(e + 1, 0.93).split(",").map(Number);
          laid.push(make("line", { x1: ax.toFixed(1), y1: ay.toFixed(1), x2: bx.toFixed(1), y2: by.toFixed(1), stroke: dark, "stroke-width": 4, "stroke-linecap": "round", "pointer-events": "none" }));
        });
      }
      if (ring) laid.push(make("polygon", { points: [0, 1, 2, 3, 4, 5].map((k) => corner(k, 0.86)).join(" "), fill: "none", stroke: `rgb(${RGB[s]})`, "stroke-width": 5, "pointer-events": "none" }));
      const over = marked(s) ? make("polygon", { points: g.getAttribute("points"), fill: `url(#seat-${marked(s) - 1})`, "pointer-events": "none" }) : null;
      g.addEventListener("click", (e) => { // p84: and where in the hex, in hex radii from its middle, for a game of corners and edges
        let off = null;
        try { const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(svg.getScreenCTM().inverse()); off = [(q.x - x) / S, (q.y - y) / S]; } catch { /* the hex alone */ }
        o.tap(i, off);
      });
      svg.append(g);
      if (over) laid.push(over);
      const lines = !o.fine || o.fine.mid[i] === k ? stillLines(all.get(i)) : []; // reading hook (p10-reading); p60: a place of fine cells is written once, at its middle
      // p60: on a wide map of small hexes (Rhapsody of Realms's world) the words grow with the map, with a pale edge, so they can be read
      for (const [words2, rise, px] of lines) { const t = make("text", { x, y: y + rise * grow, "text-anchor": "middle", "font-size": px * grow, "font-weight": 700, fill: "#12171a", ...(grow > 1 ? { stroke: "rgba(253,246,228,.9)", "stroke-width": px * grow * 0.16, "paint-order": "stroke" } : {}), "pointer-events": "none" }); t.textContent = words2; words.push(t); }
      const text = lines.length ? "" : (p ? (p.kind === "army" ? String(p.count) : p.kind === "tower" ? `${p.count}⌂` : "▲".repeat(p.rank || 0)) : o.fine ? "" : s >= 0 && !rimmed ? String(s + 1) : o.rough[i] ? "∧" : ""); // reading hook (p10-reading)
      // p60: on a world of fine cells the counts are sized to the map, with a pale edge
      if (text) { const t = make("text", { x, y: y + (o.fine ? fineSize * 0.35 : 6), "text-anchor": "middle", "font-size": o.fine ? fineSize : p ? 15 : 14, "font-weight": 700, fill: "#12171a", ...(o.fine ? { stroke: "rgba(253,246,228,.9)", "stroke-width": fineSize * 0.16, "paint-order": "stroke" } : {}), "pointer-events": "none" }); t.textContent = p && p.kind === "army" && p.seat >= 0 ? `${"◆●■★▲♥"[p.seat]}${text}` : text; words.push(t); }
    });
    svg.append(...laid, ...links, ...marks, ...words);
    stage.replaceChildren(svg);
    placeKey();
    fit();
  };
  const root = document.documentElement, night = matchMedia("(prefers-color-scheme: dark)"), lamp = () => ((root.dataset.theme ? root.dataset.theme === "dark" : night.matches) ? "lamp" : "day");
  const relight = () => b?.setLight(lamp()), seen = new MutationObserver(relight);
  seen.observe(root, { attributes: true, attributeFilter: ["data-theme"] }); night.addEventListener("change", relight);
  if (canDraw()) {
    try {
      b = createBoard(stage, { rims: !!o.rims, hills: o.hills || "model", marks: o.marks || null, size: o.size, picture: o.picture, lands: o.lands, lines: o.lines, labels: o.labels, icons: ICONS, cells: o.cells, fit: o.fit, rough: o.rough, sea: o.sea, seats: o.seats || RGB, ground, terrain: o.terrain, style: get(STYLE_KEY) || "war", reading: o.reading, wood: "textures/walnut.webp", probe: !LOOKS[kept] && !weak, look: tier === "flat" ? "flat" : LOOKS[kept] ? kept : "relief", era: o.era || "", shelf, tier: tier === "high" ? "high" : "standard", desk: firstKind() === "desktop" }); // tier hook // figures hook: era, and the sculpted pieces' shelf
      if (b.style.pack) fetch(`models/${b.style.pack}`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((buf) => { if (buf) b?.pack(buf); }).catch(() => {}); // a style's sculpted models come after the board is up; the code-made ones stand meanwhile
      b.setLight(lamp()); // styles hook: the board's lighting follows the page's Daylight or Lamplight
      b.on("slow", () => { try { localStorage.setItem(SLOW, "1"); } catch { /* it will be timed again next time */ } tier = "flat"; b?.setLook("flat"); });
      b.on("tier", (level) => { if (!level) { markSlow(store); tier = "standard"; } }); // tier hook: High stepped all the way down
      kindReady().then((k) => { if (k !== kind) { kind = k; const t = tierOf(k); if (t !== tier) toTier(t); } }); // tier hook: the bridge's answer, if the first guess was wrong
      b.on("pick", (i, off) => { if (i >= 0) o.tap(i, off); }); // p84: off, where in the hex (reading.spots)
      b.on("hover", (i, off) => { const ok = i >= 0 && T.ready() && o.can(i, off); b?.setCursor(ok); b?.hover(ok ? i : -1, ok ? o.ghost?.(i, off) || null : null); }); // p76: the shared hover ring and preview piece (desktop only)
      onDesk((on) => b?.setDesk(on)); // p76: the desktop board pass, once the bridge says where the page runs
      b.on("lost", () => { b = null; still(); });
    } catch (e) { b = null; console.warn("The moving board did not start:", e); }
  }
  return {
    get looks() { return b ? Object.entries(LOOKS).map(([k, v]) => [k, v.name]) : []; },
    get look() { return b?.look; },
    /** The styles a board can wear, the one it wears, and a change of style (kept for every game). The still picture takes only a
     *  style's ground colours, so it offers the styles that have some (Traditional's genre colours on a device without WebGL). */
    get styles() { return b ? Object.entries(STYLES).map(([k, v]) => [k, v.name]) : stylesFor(); },
    get style() { return b ? b.styleName : worn; },
    setStyle(k) { try { localStorage.setItem(STYLE_KEY, k); } catch { /* this visit only */ } if (STYLES[k]) worn = k; if (key) key.replaceChildren(...legend(o.reading.key).childNodes); /* the key's colours and symbols follow the style */ b?.setStyle(k); if (!b && svg) still(); },
    setLook: (k) => { if (k !== "flat" && tier === "flat") tier = "standard"; b?.setLook(k); }, // a tilted look chosen leaves Flat
    /** tier hook: the render qualities this page offers ([value, name]), the one in force, and a change (kept for every game). */
    get qualities() { return b ? tierItems(kind) : []; },
    get quality() { return b ? tier : null; },
    setQuality(v) { if (!tierItems(kind).some(([k]) => k === v)) return; keepTier(store, v); toTier(v); },
    patterns(on) { pat = !!on; if (b) b.patterns(pat); else if (svg) still(); },
    /** p90: new seat colours at once (a map mode), the live pip by cell, and the second marks by seat; looks only. */
    repaint(list) { seatsNow = list; if (b) b.repaint(list); else if (svg) still(); },
    pips: (map) => b?.pips(map),
    setMarks: (list) => b?.setMarks(list),
    motion: (mode) => b?.motion(mode),
    // layout hook (p12-layout): places it can read at the opening view, a hex or a province 36 px across on a phone and 24 px on a
    // wider screen (a map of fine cells, Inch's world, opens whole, or as tall as the free part on a phone, and its game frames your
    // land); a phone's key is kept off the board
    layout({ phone = false, ...free }) {
      given = free; placeKey();
      const top = key && innerWidth <= 700 && key.offsetHeight ? key.offsetHeight + 10 : 0, fine = (o.fine?.mid?.length || 0) > 300, least = fine ? 0 : phone ? 36 : 24;
      room = { ...free, top: (free.top || 0) + top };
      if (b) b.layout({ ...room, least, tall: phone && fine }); else fit();
    },
    zoom: (f) => b?.zoom(f), pan: (x, y) => b?.pan(x, y), centre: (i) => b?.centre?.(i), come: (i) => !!b?.come?.(i), get bounds() { return b?.bounds || null; },
    // world fill (p59): the whole map, a gentle move, a glide to a point, the view now and its overview, and the parts kept clear of names
    whole: () => b?.whole(), step: (x, y) => b?.step(x, y), lookAt: (x, y) => b?.lookAt(x, y), goTo: (i) => b?.goTo(i), view: () => b?.view() || null, overview: (c) => b?.overview(c), keepClear: (r) => b?.keepClear(r), onView: (f) => b?.on("view", f),
    /** The cell of a seat's nearest the middle of its land: where a map opens and goes home to. */
    focus(seat) {
      const mid = o.picture?.mid || o.cells?.map(([q, r]) => [q + r / 2, r * 0.866]), owner = o.owner(); // layout hook (p12-layout): a board of hexes too
      if (!mid || !(seat >= 0)) return -1;
      const mine = owner.flatMap((s, i) => (s === seat && mid[i] ? [i] : []));
      if (!mine.length) return -1;
      const x = mine.reduce((n, i) => n + mid[i][0], 0) / mine.length, y = mine.reduce((n, i) => n + mid[i][1], 0) / mine.length;
      return mine.reduce((a, i) => (Math.hypot(mid[i][0] - x, mid[i][1] - y) < Math.hypot(mid[a][0] - x, mid[a][1] - y) ? i : a));
    },
    show(order, quick, after = 0) { if (b) return b.show(o.owner(), { pieces: o.pieces(), order, quick, names: o.names?.(), after }); still(); return 0; }, // motion hook p12: after
    light: (cells, chosen) => b?.preview(cells, chosen),
    clear: () => b?.preview([]),
    at: (i) => b?.screenOf(i), // where a cell is on the screen, for the coach
    get moving() { return b; }, // motion hook (site/motion.js): the moving board itself, or null for the still picture
    /** styles hook: the seats' colours changed (Settings, Seat colours): owned land takes the new ones. */
    recolour() { b?.recolour(); if (!b && svg) still(); },
    setEra: (e) => b?.setEra?.(e), // era hook: Banners' era setting, looks only
    destroy() { seen.disconnect(); night.removeEventListener("change", relight); b?.destroy(); key?.remove(); },
  };
}
