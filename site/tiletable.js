// SPDX-License-Identifier: AGPL-3.0-or-later
// tile hook: the tile game's board. The tabletop look stands every tile on the table as a model of its own, drawn by the
// shared 3D layer (src/map: the camera, the mesh layer with its lamp and shadows, the geometry kit), with the stewards as
// enamel pawns and the tile in hand held above its place. The flat painted board (squareboard.js) is the other look, and
// the one a device that cannot draw in 3D always gets. Drag to move, the wheel or two fingers to zoom, a tap to choose.
import { Camera } from "../src/map/camera.js";
import { boardsHushed, whenAwake } from "../src/map/hush.js";
import { Meshes } from "../src/map/mesh.js";
import { STYLES, STYLE_KEY, groundOf, wear } from "../src/map/style.js";
import { TILE_PAL, TILE_SLOT, TOP, shapesOf, spotOf, tileModels, towerSpot } from "../src/map/tilemodels.js";
import { KINDS } from "../src/games/tile/tiles.js";
import { TINTS, cellOf, plate, squareBoard, wedges } from "./squareboard.js";
// p76: the desktop board pass: the camera frames the countryside, a see-through tile under the pointer, the shared rings
import { ringRound } from "../src/map/marks.js";
import { tileFrame } from "../src/map/view.js";
import { onDesk } from "./render.js";

const U = 64, TILT = (40 * Math.PI) / 180, NEAR = 0.5, KEY_SLOW = "capo-3d-slow";
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
/** Can this device draw the tabletop: WebGL2 on a real graphics card, not a software one. */
function canTable() {
  const c = document.createElement("canvas");
  let g = null;
  try { g = c.getContext("webgl2", { failIfMajorPerformanceCaveat: true }); } catch { return false; }
  if (!g) return false;
  const x = g.getExtension("WEBGL_debug_renderer_info"), name = String(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : "");
  g.getExtension("WEBGL_lose_context")?.loseContext();
  return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}
const ease = (t) => t * t * (3 - 2 * t);
/** How far the cloth reaches past the ring of lit places, and how far in from its edge the rule runs, in cells (p63). */
const HEM = 0.45, RULE_IN = 0.22, WALNUT = [132, 88, 58];
/** The cloth under the countryside: the laid tiles, the ring of places round them, and a hem, as [x0, y0, x1, y1] in cells. */
const clothOf = (laid) => { const xs = laid.map((t) => t[0]), ys = laid.map((t) => t[1]); return [Math.min(...xs) - 1 - HEM, Math.min(...ys) - 1 - HEM, Math.max(...xs) + 2 + HEM, Math.max(...ys) + 2 + HEM]; };
/** Squares of one size that together cover a rectangle (a model takes one size, not two), as [x, y, side] in cells. */
function cover([x0, y0, x1, y1]) {
  const w = x1 - x0, h = y1 - y0, side = Math.min(w, h), n = Math.ceil(Math.max(w, h) / side - 1e-6), out = [];
  for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0.5; out.push(w >= h ? [x0 + side / 2 + t * (w - side), y0 + h / 2, side] : [x0 + w / 2, y0 + side / 2 + t * (h - side), side]); }
  return out;
}
/** A line of cell-long pieces from a to b (overlapping at the last), as [x, y] middles: the rule is built of them. */
function along(a, b) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(len - 1e-6)), out = [];
  for (let i = 0; i < n; i++) { const t = n > 1 ? (0.5 + (i * (len - 1)) / (n - 1)) / len : 0.5; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  return out;
}

/** The tabletop: o as for squareBoard, and lost() when the graphics card drops the board. */
function tabletop(T, stage, o) {
  const cv = document.createElement("canvas"), over = document.createElement("canvas"), ctx = over.getContext("2d");
  for (const c of [cv, over]) Object.assign(c.style, { position: "absolute", inset: "0", width: "100%", height: "100%" });
  Object.assign(cv.style, { touchAction: "none", cursor: "pointer" });
  over.style.pointerEvents = "none";
  const g = cv.getContext("webgl2", { antialias: true, depth: true, alpha: false, premultipliedAlpha: false });
  if (!g) throw new Error("no WebGL2");
  stage.append(cv, over);
  const meshes = new Meshes(g, tileModels(KINDS)), cam = new Camera(), root = document.documentElement, night = matchMedia("(prefers-color-scheme: dark)");
  let room = { left: 0, right: 0, top: 0, bottom: 0 }, W = 1, H = 1, dpr = 1, manual = false, places = [], ghost = null, drop = 0, still = false, raf = 0, shown = 0, alive = true;
  // p76 (desktop only): desk, the pass is on; hand, the tile in hand ({ k, seat, rot(x, y) }) for the preview; over, the lit place under the pointer
  let desk = false, hand = null, over0 = null;
  const lamp = () => ((root.dataset.theme ? root.dataset.theme === "dark" : night.matches) ? "lamp" : "day");
  const lost = (e) => { e.preventDefault(); alive = false; o.lost?.(); };
  cv.addEventListener("webglcontextlost", lost);
  function size() {
    W = stage.clientWidth || innerWidth; H = stage.clientHeight || innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); over.width = cv.width; over.height = cv.height;
    cam.set({ W, H, ...room, tilt: TILT, yaw: 0, q: NEAR / Math.max(H, W * 0.8) });
  }
  function fit() {
    const laid = o.state().laid, [x0, y0, x1, y1] = desk ? tileFrame(laid) : clothOf(laid); // the whole cloth in view, with a margin of table round it; p76: on the desktop, the countryside and one tile round it
    cam.set({ cx: ((x0 + x1) / 2) * U, cy: ((y0 + y1) / 2) * U });
    cam.fit([[x0 * U, y0 * U], [x1 * U, y0 * U], [x1 * U, y1 * U], [x0 * U, y1 * U]], 28);
    cam.s = Math.min(cam.s, (desk ? Math.max(110, Math.min(W - room.left - room.right, H - room.top - room.bottom) / 4.2) : 110) / U); // p76: a first tile a quarter of the room, not a ninth
  }
  const project = (x, y, z = 0) => { cam.projectTo(x * U, y * U, z * U * cam.s); return [cam.px, cam.py]; };
  /** What stands on the table now: the tiles, the newest dropping into place, the stewards, the lit places and the tile in hand. */
  function stage3(now, table) {
    const { laid, men, last } = o.state(), out = [], t = drop ? Math.min(1, (now - drop) / 260) : 1, fall = (1 - ease(t)) * 0.6 * U;
    const xs = laid.map((q) => q[0]), ys = laid.map((q) => q[1]), mx = (Math.min(...xs) + Math.max(...xs) + 1) / 2, my = (Math.min(...ys) + Math.max(...ys) + 1) / 2;
    out.push({ m: "table", x: mx * U, y: my * U, z: 0, s: U * 120 });
    // the cloth and its rule, grown with the countryside (p63): the style's baize and rule, as the other games' tables have
    const C = clothOf(laid), [a, b, c, d] = [C[0] + RULE_IN, C[1] + RULE_IN, C[2] - RULE_IN, C[3] - RULE_IN];
    for (const [x, y, side] of cover(C)) out.push({ m: "cloth", x: x * U, y: y * U, z: 0, s: side * U, rgb: table.baize });
    for (const [p, q, turn] of [[[a, b], [c, b], 0], [[a, d], [c, d], 0], [[a, b], [a, d], Math.PI / 2], [[c, b], [c, d], Math.PI / 2]])
      for (const [x, y] of along(p, q)) out.push({ m: "rule", x: x * U, y: y * U, z: 0, s: U, t: turn, rgb: table.rule });
    laid.forEach(([x, y, k, r], i) => out.push({ m: `tile${k}`, x: (x + 0.5) * U, y: (y + 0.5) * U, z: i === laid.length - 1 ? fall : 0, s: U, t: (r * Math.PI) / 2 }));
    for (const [tt, f, seat, kp, eld, aide, role] of men) {
      const [x, y, k, r] = laid[tt], [sx, sy] = spotOf(KINDS[k], f, r), lying = KINDS[k].feats[f].kind === "meadow", [dx, dy] = aide ? [sx + 0.15, sy + 0.1] : [sx, sy]; // a mason or hog stands beside the steward's spot
      out.push({ m: role === 1 ? "reeve" : role === 2 ? "cart" : aide === 1 ? "mason" : aide === 2 ? "hog" : kp ? "keeper" : lying ? "lying" : "steward", x: (x + 0.5 + dx) * U, y: (y + 0.5 + dy) * U, z: TOP * U + (tt === laid.length - 1 ? fall : 0), s: eld ? U * 1.4 : U, rgb: T.RGB[seat] });
    }
    const P0 = o.state();
    for (const [tt, , seat, cr] of P0.barns || []) { const [x, y] = laid[tt]; out.push({ m: "granary", x: (x + (cr === 1 || cr === 2 ? 1 : 0)) * U, y: (y + (cr >= 2 ? 1 : 0)) * U, z: TOP * U, s: U, rgb: T.RGB[seat] }); } // granaries, on their corners
    if (P0.wyrm !== null && P0.wyrm !== undefined && laid[P0.wyrm]) out.push({ m: "wyrm", x: (laid[P0.wyrm][0] + 0.5) * U, y: (laid[P0.wyrm][1] + 0.5) * U, z: TOP * U, s: U * 1.2 });
    if (P0.tall) for (const [o2, h] of Object.entries(P0.tall)) { // towers, a course of stone a piece, and the steward on top of any that is finished
      if (!laid[o2]) continue;
      const [x, y, k, r] = laid[o2], [sx, sy] = towerSpot(KINDS[k], r), top = P0.tops.find(([t2]) => t2 === +o2);
      for (let i = 0; i < h; i++) out.push({ m: "stone", x: (x + 0.5 + sx) * U, y: (y + 0.5 + sy) * U, z: (TOP + 0.01 + i * 0.05) * U, s: U });
      if (top) out.push({ m: "steward", x: (x + 0.5 + sx) * U, y: (y + 0.5 + sy) * U, z: (TOP + 0.01 + h * 0.05) * U, s: top[2] ? U * 1.4 : U, rgb: T.RGB[top[1]] });
    }
    if (P0.sprite && P0.sprite[1] >= 0) { const [tt, f] = P0.sprite, [x, y, k, r] = laid[tt], [sx, sy] = spotOf(KINDS[k], f, r); out.push({ m: "sprite", x: (x + 0.5 + sx - 0.12) * U, y: (y + 0.5 + sy - 0.1) * U, z: TOP * U, s: U }); }
    for (const [x, y] of places) out.push({ m: "frame", x: (x + 0.5) * U, y: (y + 0.5) * U, z: 0.2, s: U });
    if (last && t >= 1) out.push({ m: "mark", x: (last[0] + 0.5) * U, y: (last[1] + 0.5) * U, z: TOP * U + 0.6, s: U * 1.02 });
    // p76: the tile in hand, see-through, on the lit place under the pointer, turned a way it fits there
    const peek = desk && over0 && hand && !(ghost && ghost.x === over0[0] && ghost.y === over0[1]) ? hand.rot(over0[0], over0[1]) : -1;
    meshes.ghosts(peek >= 0 ? [{ m: `tile${hand.k}`, x: (over0[0] + 0.5) * U, y: (over0[1] + 0.5) * U, z: 0.05 * U, s: U, t: (peek * Math.PI) / 2 }] : []);
    if (ghost) {
      const lift = 0.3 * U, gx = (ghost.x + 0.5) * U, gy = (ghost.y + 0.5) * U;
      out.push({ m: `tile${ghost.k}`, x: gx, y: gy, z: lift, s: U, t: (ghost.r * Math.PI) / 2 });
      if (ghost.put >= 0) { const [dx, dy] = spotOf(KINDS[ghost.k], ghost.put, ghost.r); out.push({ m: ghost.mason ? "mason" : ghost.hog ? "hog" : ghost.keeper ? "keeper" : KINDS[ghost.k].feats[ghost.put].kind === "meadow" ? "lying" : "steward", x: gx + dx * U, y: gy + dy * U, z: lift + TOP * U, s: ghost.elder ? U * 1.4 : U, rgb: T.RGB[ghost.seat] }); }
    }
    meshes.set(out);
    const x0 = Math.min(...xs) - 2, y0 = Math.min(...ys) - 2;
    return [[x0 * U, y0 * U, (Math.max(...xs) + 3 - x0) * U, (Math.max(...ys) + 3 - y0) * U], t < 1];
  }
  function draw(now = performance.now()) {
    raf = 0;
    if (!alive) return;
    if (boardsHushed()) { whenAwake(() => redraw()); return; } // stage hook: hidden in the menus, no frames (risk R3)
    const name = get(STYLE_KEY) || "war", worn = wear(name, lamp(), null, "tile"), st = worn.table, wood = WALNUT.map((v, i) => Math.round((v + (st.tone[i] - v) * st.wood[1]) * st.wood[0]));
    const own = groundOf(name, "tile", "pal", {}), mine = TILE_PAL.map((x) => x); // styles hook: the style's own colours for the tiles, by slot
    for (const [k, rgb] of Object.entries(own)) if (TILE_SLOT[k] >= 0) mine[TILE_SLOT[k]] = rgb;
    const pal = mine.map((x, i) => (i === 13 ? wood : x)), look = { ...worn, pal, outline: 0 }, [win, moving] = stage3(now, st); // the table's wood as the style tones it
    meshes.cast(win, 1, look.sun, 0.9 * U);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.viewport(0, 0, cv.width, cv.height);
    g.clearColor((wood[0] * 0.6) / 255, (wood[1] * 0.6) / 255, (wood[2] * 0.6) / 255, 1); // past the table's far edge: the wood in shadow
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    meshes.draw(cam, 1, look);
    overlay();
    if (moving) raf = requestAnimationFrame(draw); else drop = 0;
  }
  /** On a flat picture over the table: the meadows overlay with its plates, and the outline of the place the tile in hand will go. */
  function overlay() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const M = o.meadows?.(), { laid } = o.state(), s = cam.s * U;
    if (M) {
      const path = (pts, x, y, r) => { ctx.beginPath(); pts.forEach(([u, v], i) => { for (let n = 0; n < r; n++) [u, v] = [1 - v, u]; const [px, py] = project(x + u, y + v, TOP); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }); };
      laid.forEach(([x, y, k, r], t) => {
        KINDS[k].feats.forEach((F, f) => {
          if (F.kind !== "meadow") return;
          ctx.fillStyle = `rgba(${TINTS[M.by.get(t * 16 + f) % TINTS.length]}, .5)`;
          for (const tri of wedges(k, f)) { path(tri, x, y, r); ctx.closePath(); ctx.fill(); }
        });
        // the lanes and towns stand clear of the tint
        const { lanes, towns } = shapesOf(KINDS[k]);
        ctx.save(); ctx.globalCompositeOperation = "destination-out"; ctx.lineWidth = 0.15 * s; ctx.lineCap = "butt";
        for (const line of lanes) { path(line, x, y, r); ctx.stroke(); }
        for (const town of towns) { path(town, x, y, r); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      });
      if (s >= 26) for (const m of M.list) {
        if (!m.worth && !m.leaders.length) continue;
        const t = m.cells[0], [x, y, k, r] = laid[t], f = KINDS[k].feats.findIndex((F, ff) => F.kind === "meadow" && M.by.get(t * 16 + ff) === m.n), [dx, dy] = spotOf(KINDS[k], f, r);
        plate(ctx, ...project(x + 0.5 + dx, y + 0.5 + dy, TOP + 0.3), m, T.NAMES, T.RGB, s);
      }
    }
    const square = (x, y, z = 0.01) => [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => project(x + u, y + v, z));
    if (desk) { // p76: the shared marks: the lit place under the pointer ringed, the chosen place ringed heavier
      if (over0 && !(ghost && ghost.x === over0[0] && ghost.y === over0[1])) ringRound(ctx, square(...over0));
      if (ghost) ringRound(ctx, square(ghost.x, ghost.y), true);
    } else if (ghost) {
      ctx.strokeStyle = "rgba(255, 244, 214, .95)"; ctx.lineWidth = 2.5; ctx.setLineDash([6, 4]);
      ctx.beginPath();
      [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v], i) => { const [px, py] = project(ghost.x + u, ghost.y + v, 0.01); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
      ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  const redraw = () => { if (!raf && alive) raf = requestAnimationFrame(draw); };
  const relight = () => redraw(), seen = new MutationObserver(relight);
  seen.observe(root, { attributes: true, attributeFilter: ["data-theme"] }); night.addEventListener("change", relight);
  /** The board point under a screen point, at the height of a tile's top. */
  const under = (sx, sy, z = TOP) => { cam.unprojectTo(sx, sy, z * U * cam.s); return [cam.ox / U, cam.oy / U]; };
  const zoomAt = (f, sx, sy) => { const [ax, ay] = under(sx, sy, 0); cam.s = Math.max(12 / U, Math.min(220 / U, cam.s * f)); const [bx, by] = under(sx, sy, 0); cam.set({ cx: cam.cx + (ax - bx) * U, cy: cam.cy + (ay - by) * U }); manual = true; redraw(); };
  const down = new Map();
  let drag = null, pinch = 0;
  cv.onpointerdown = (e) => {
    cv.setPointerCapture?.(e.pointerId);
    down.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (down.size === 1) drag = { x: e.offsetX, y: e.offsetY, moved: false };
    else { const [a, b] = [...down.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); if (drag) drag.moved = true; }
  };
  cv.onpointermove = (e) => {
    if (!down.has(e.pointerId)) { if (desk && e.pointerType !== "touch") peekAt(e.offsetX, e.offsetY); return; } // p76: the preview follows the pointer
    const was = down.get(e.pointerId);
    down.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (down.size >= 2) { const [a, b] = [...down.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch > 0) zoomAt(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; return; }
    if (!drag) return;
    if (!drag.moved && Math.abs(e.offsetX - drag.x) + Math.abs(e.offsetY - drag.y) < 8) return;
    drag.moved = true; manual = true;
    const [ax, ay] = under(was[0], was[1], 0), [bx, by] = under(e.offsetX, e.offsetY, 0);
    cam.set({ cx: cam.cx + (ax - bx) * U, cy: cam.cy + (ay - by) * U });
    redraw();
  };
  cv.onpointerup = cv.onpointercancel = (e) => {
    down.delete(e.pointerId);
    if (down.size < 2) pinch = 0;
    if (e.type === "pointerup" && drag && !drag.moved && !down.size) {
      // a lit place lies on the table, a laid tile a little higher: try the table first, so a tap on a lit place is never taken by the tile behind it
      const [lx, ly] = under(e.offsetX, e.offsetY, 0), cx = Math.floor(lx), cy = Math.floor(ly);
      if (places.some(([x, y]) => x === cx && y === cy)) o.tap(cx, cy);
      else { const [x, y] = under(e.offsetX, e.offsetY); o.tap(Math.floor(x), Math.floor(y)); }
    }
    if (!down.size) drag = null;
  };
  /** p76: the lit place under a screen point, at the table's height, becomes the preview's place (or none). */
  function peekAt(sx, sy) {
    const [lx, ly] = under(sx, sy, 0), cx = Math.floor(lx), cy = Math.floor(ly), hit = places.some(([x, y]) => x === cx && y === cy) ? [cx, cy] : null;
    if (String(hit) === String(over0)) return;
    over0 = hit; cv.style.cursor = hit || !desk ? "pointer" : "grab"; redraw();
  }
  cv.addEventListener("pointerleave", () => { if (over0) { over0 = null; redraw(); } });
  onDesk((on) => { desk = on; over0 = null; if (!manual) fit(); redraw(); });
  cv.onwheel = (e) => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.offsetX, e.offsetY); };
  const resized = () => { size(); if (!manual) fit(); draw(); };
  addEventListener("resize", resized);
  size(); fit();
  return {
    layout(free) { room = free; size(); if (!manual) fit(); draw(); },
    show(order, quick) {
      const n = o.state().laid.length, fresh = n > shown && shown > 0;
      shown = n;
      if (!manual) fit();
      drop = fresh && !quick && !still ? performance.now() : 0;
      draw();
      return drop ? 280 : 0;
    },
    light(cells, { ghost: gh = null, hand: hd = null } = {}) { places = cells; ghost = gh; hand = hd; if (over0 && !cells.some(([x, y]) => x === over0[0] && y === over0[1])) over0 = null; redraw(); }, // p76: hand, the tile in hand, for the preview
    clear() { places = []; ghost = null; hand = null; over0 = null; redraw(); },
    zoom(f) { if (!f) { manual = false; fit(); draw(); return; } zoomAt(f, (room.left + W - room.right) / 2, (room.top + H - room.bottom) / 2); },
    pan(dx, dy) { cam.set({ cx: cam.cx + (dx * W) / cam.s, cy: cam.cy + (dy * H) / cam.s }); manual = true; redraw(); },
    at(n) { const [x, y] = cellOf(n), [px, py] = project(x + 0.5, y + 0.5, TOP); return { x: px, y: py }; },
    motion(mode) { still = mode === "reduced" || (mode === "system" && matchMedia("(prefers-reduced-motion: reduce)").matches); },
    redraw,
    destroy() { alive = false; cancelAnimationFrame(raf); seen.disconnect(); night.removeEventListener("change", relight); removeEventListener("resize", resized); cv.removeEventListener("webglcontextlost", lost); g.getExtension("WEBGL_lose_context")?.loseContext(); cv.remove(); over.remove(); },
  };
}

/**
 * The board the page asks for: the tabletop where the device can draw it, else the flat board; either look one choice
 * away in Settings, kept by the shell. A device that says it is weak (2 GB or less, under 4 cores, data saver, or found
 * slow before) opens flat. o as for squareBoard.
 */
export function tileBoard(T, stage, o) {
  const can = canTable(), weak = navigator.deviceMemory <= 2 || navigator.hardwareConcurrency < 4 || !!navigator.connection?.saveData || !!get(KEY_SLOW), kept = T.read();
  let look = !can ? "flat" : kept === "table" || kept === "flat" ? kept : weak ? "flat" : "table", b = null, room = null, lit = null, mode = "system", pat = false;
  function make() {
    b?.destroy();
    stage.replaceChildren();
    if (look === "table") {
      try { b = tabletop(T, stage, { ...o, lost: () => { look = "flat"; make(); b.show([], true); } }); } catch (e) { console.warn("The tabletop did not start; the flat board stands:", e); look = "flat"; stage.replaceChildren(); }
    }
    if (look === "flat") b = squareBoard(T, stage, o);
    b.motion?.(mode); b.patterns?.(pat);
    if (room) b.layout(room);
    if (lit) b.light(...lit);
  }
  make();
  return {
    get looks() { return can ? [["table", "Tabletop"], ["flat", "Flat"]] : []; },
    get look() { return look; },
    /** styles hook: the styles the board can wear (the tabletop takes a style's light, cloth and the game's own colours; Flat its cloth and colours), kept for every game. */
    get styles() { return Object.entries(STYLES).map(([k, v]) => [k, v.name]); },
    get style() { return get(STYLE_KEY) || "war"; },
    setStyle(k) { if (!STYLES[k]) return; try { localStorage.setItem(STYLE_KEY, k); } catch { /* this visit only */ } b.redraw(); },
    setLook(k) { if (k === look || (k === "table" && !can) || !["table", "flat"].includes(k)) return; look = k; make(); b.show([], true); },
    layout(free) { room = free; b.layout(free); },
    show: (order, quick) => b.show(order, quick),
    light(cells, opt) { lit = [cells, opt]; b.light(cells, opt); },
    clear() { lit = null; b.clear(); },
    zoom: (f) => b.zoom(f),
    pan: (x, y) => b.pan(x, y),
    at: (n) => b.at(n),
    redraw: () => b.redraw(),
    patterns(on) { pat = !!on; b.patterns?.(pat); },
    motion(m) { mode = m; b.motion?.(m); },
    get moving() { return null; },
    destroy() { b?.destroy(); },
  };
}
