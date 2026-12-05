// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo's turn told in moments on the map (capo-improve 3.2): war declared, a push, a province taken, a push thrown back,
// a call answered, a peace, held land going home, a treaty. The table games' motion layer (src/map/motion.js) draws them.
// Looks only: the rules have already moved and the receipt is already on screen when this runs; nothing here changes a game.
// A province's colour waits for the march (the map shows it as it was until its block lands); the player can act meanwhile.
// Nothing moves with motion reduced (the setting, the system's wish or the page's .still), at Instant speed, on the Flat
// tier or a map judged slow, or while the game is hidden (o.still): the map then shows the end of the turn at once.
// The frame budget: frames are timed while moments play, and a turn that drags steps the next ones down, first to rings
// only (no marches), then to none, as src/map/tier.js steps High down.
import { capture, createMotion, pennants, pulse, travel } from "../src/map/motion.js";
import { TIER_KEY, stepDown } from "../src/map/tier.js";
import { heldOf, moments } from "../src/map/warmap.js";
import { settings } from "./shell.js";

const FULL = 2, BRIEF = 1, NONE = 0, FLAT = "capo-map-flat";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k);
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const known = new Map();
const rgbOf = (css) => {
  if (known.has(css)) return known.get(css);
  const c = document.createElement("canvas").getContext("2d"); c.fillStyle = "#000"; c.fillStyle = css || "#888";
  const h = c.fillStyle, v = h[0] === "#" ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : h.match(/[\d.]+/g).slice(0, 3).map(Number);
  known.set(css, v); return v;
};

/** Is motion reduced here: the player's setting, the system's wish, or the page marked still? */
export function reduced() {
  if (document.documentElement.classList.contains("still")) return true;
  if (settings.motion === "reduced") return true;
  if (settings.motion === "full") return false;
  try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
}
/** Flat mode: the player chose the Flat tier, or the map was judged too slow to light. Motion then never plays. */
export function flatMode() {
  if (read(TIER_KEY) === "flat") return true;
  const v = read(FLAT);
  return !!v && v !== "1"; // "1" is the player's own flat map, which may still move; anything else is a slow verdict
}

/**
 * Motion for Capo's map. map: worldMap()'s handle (place, spot, frame, spotOf, lines, paintHeld, hold, let, ownerAt, holderAt,
 * colourOf, near, ids). o.still(): the game is hidden (the same as the map's own). Returns { before, play, again, stop, busy, frames, level }.
 */
export function capoMotion(map, o = {}) {
  let layer = null, last = null, level = FULL, timer = 0;
  const hidden = () => !!o.still?.() || document.hidden;
  const ready = () => {
    if (layer) return layer;
    layer = createMotion(document.body, { z: 1 });
    // the layer lies just over the map, under every bar, sheet and card
    const cv = document.querySelectorAll("canvas.motion-layer"), mine = cv[cv.length - 1], under = document.getElementById("map");
    if (mine && under) { under.after(mine); mine.style.zIndex = "auto"; }
    return layer;
  };
  const where = (q) => (Array.isArray(q) ? { x: q[0], y: q[1], r: 18 } : map.place(q) || { x: -999, y: -999, r: 10 });
  const rgb = (code) => rgbOf(map.colourOf(code));
  /** The middle of a front on the screen: the middle point of its middle line, or null. */
  const frontMid = (a, b) => { const ls = map.lines(a, b); if (!ls.length) return null; const l = ls[ls.length >> 1], p = l[l.length >> 1]; return map.spot(p[0], p[1]); };
  /** Where a push sets out from: a neighbour of the province its side stood on before the turn, else its country's name. */
  const origin = (by, at, before) => {
    for (const n of map.near(at)) if ((before.holder.get(n) || before.owner.get(n)) === by) return n;
    const s = map.spotOf(by); return s ? [s.x, s.y] : at;
  };

  /** Who owned and who stood where, just before the turn closes. Call it before closeTurn(). */
  function before(g) {
    const owner = new Map(), holder = new Map(), ids = map.ids();
    for (const id of ids) { owner.set(id, map.ownerAt(id)); const h = map.holderAt(id); if (h !== owner.get(id)) holder.set(id, h); }
    return { owner, holder, held: heldOf(g) };
  }

  /** An effect that draws a province's held stripes fading in (k up) or out. */
  const fadeHeld = (ids, code, up, ms) => ({ ms, draw(c, k) { map.paintHeld(c, ids, code, up ? smooth(k) : 1 - smooth(k)); } });
  /** A line drawn between two points of the screen, gold edged in ink, as a treaty is signed. */
  const signLine = (a, b, ms) => ({
    ms,
    draw(c, k) {
      const p = a(), q = b(); if (!p || !q) return;
      const e = smooth(Math.min(1, k * 1.6)), x = lerp(p.x, q.x, e), y = lerp(p.y, q.y, e);
      c.globalAlpha = k > 0.8 ? (1 - k) / 0.2 : 1; c.lineCap = "round";
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(x, y); c.lineWidth = 5; c.strokeStyle = "rgba(20,15,12,.6)"; c.stroke(); c.lineWidth = 2.4; c.strokeStyle = "rgb(226,184,92)"; c.stroke();
    },
  });
  /** War declared: the border between the two glows and fades. */
  const warGlow = (a, b, ms) => ({
    ms,
    draw(c, k) {
      const ls = map.lines(a, b); if (!ls.length) return;
      const [A, E, X, Y] = map.frame(), w = Math.sin(Math.PI * k);
      c.save(); c.transform(A, 0, 0, E, X, Y); c.lineJoin = "round"; c.lineCap = "round";
      for (const [lw, style] of [[10 + 8 * w, `rgba(196,58,48,${0.35 * w})`], [3, `rgba(255,226,170,${0.9 * w})`]]) { c.lineWidth = lw / A; c.strokeStyle = style; for (const l of ls) { c.beginPath(); l.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); } }
      c.restore();
    },
  });
  /** A box on the screen round two countries, for pennants. */
  const boxOf = (a, b) => () => {
    const ps = [map.spotOf(a), map.spotOf(b)].filter(Boolean);
    if (!ps.length) return { x: innerWidth * 0.25, y: innerHeight * 0.2, w: innerWidth * 0.5, h: innerHeight * 0.5 };
    const x0 = Math.min(...ps.map((p) => p.x)) - 160, x1 = Math.max(...ps.map((p) => p.x)) + 160, y0 = Math.min(...ps.map((p) => p.y)) - 160, y1 = Math.max(...ps.map((p) => p.y)) + 120;
    return { x: clamp(x0, 0, innerWidth - 200), y: clamp(y0, 0, innerHeight - 200), w: clamp(x1 - x0, 200, innerWidth), h: clamp(y1 - y0, 200, innerHeight) };
  };

  /** Lay one moment on the layer from `t` ms; returns when it is told. */
  function tell(m, t, pace, was, brief) {
    const L = layer, ms = (n) => Math.round(n * pace), add = (e, at) => L.add(e, at);
    const shown = (id) => ({ owner: was.owner.get(id), holder: was.holder.get(id) || was.owner.get(id) });
    if (m.kind === "war") {
      add(warGlow(m.a, m.b, ms(1000)), t);
      for (const c of [m.a, m.b]) { const s = map.spotOf(c); if (s) add(pulse(() => s, 0, { rgb: rgb(c), ms: ms(600), out: true }), t); }
      return t + ms(brief ? 700 : 1000);
    }
    if (m.kind === "taken" || m.kind === "gave") {
      // what the province shows once the block lands: its owner by the game now, with the taker standing there. That is the end of
      // the turn, unless a later moment (a peace) sends it home, and then it is held at this until that moment is told.
      const now = { owner: map.ownerAt(m.at), holder: map.holderAt(m.at) }, mid = { owner: now.owner, holder: m.by }, done = mid.holder === now.holder;
      const settle = () => (done ? map.let(m.at) : map.hold(m.at, mid)), hatch = mid.holder !== mid.owner;
      map.hold(m.at, shown(m.at));
      let land = t;
      if (m.kind === "taken" && !brief) { const from = origin(m.by, m.at, was); add(travel(where, from, m.at, { rgb: rgb(m.by), ms: ms(760) }), t); land = t + ms(760); }
      const ring = ms(brief ? 520 : 720), fade = ms(560);
      // the colour waits for the march; a held province's stripes fade in first, and then the map shows them
      if (!hatch) add({ ms: 1, draw() {}, end: settle }, land);
      add(capture(where, m.at, { rgb: rgb(m.by), ms: ring }), land);
      if (hatch) { add(fadeHeld([m.at], m.by, true, fade), land + ms(120)); add({ ms: 1, draw() {}, end: settle }, land + ms(120) + fade); }
      return land + Math.max(ring, hatch ? fade + ms(120) : 0);
    }
    if (m.kind === "back") {
      if (brief) { add(pulse(where, m.at, { rgb: rgb(m.by), ms: ms(520) }), t); return t + ms(520); }
      const from = origin(m.by, m.at, was), there = ms(520), owner = map.holderAt(m.at);
      add(travel(where, from, m.at, { rgb: rgb(m.by), ms: there }), t);
      add(pulse(where, m.at, { rgb: rgb(owner), ms: ms(360) }), t + there);
      add(travel(where, m.at, from, { rgb: rgb(m.by), ms: there }), t + there);
      return t + there * 2;
    }
    if (m.kind === "call") {
      const to = frontMid(m.side, m.foe) || map.spotOf(m.side), from = map.spotOf(m.who);
      if (!to || !from || brief) { const s = map.spotOf(m.who); if (s) add(pulse(() => s, 0, { rgb: rgb(m.who), ms: ms(520), out: true }), t); return t + ms(520); }
      add(travel(where, [from.x, from.y], [to.x, to.y], { rgb: rgb(m.who), ms: ms(900) }), t);
      add(pulse(() => to, 0, { rgb: rgb(m.who), ms: ms(400) }), t + ms(900));
      return t + ms(1100);
    }
    if (m.kind === "peace") {
      add(pennants([rgb(m.a), rgb(m.b)], boxOf(m.a, m.b), { ms: ms(brief ? 1200 : 2000), many: brief ? 14 : 26 }), t);
      return t + ms(brief ? 900 : 1400);
    }
    if (m.kind === "home") {
      // held land sweeps back to its owner: the stripes fade as the province shows its own colour again
      const by = new Map();
      for (const id of m.ids) { const h = m.from?.[id] || shown(id).holder; if (!by.has(h)) by.set(h, []); by.get(h).push(id); map.hold(id, shown(id)); }
      add({ ms: 1, draw() {}, end() { map.let(m.ids); } }, t);
      for (const [h, ids] of by) add(fadeHeld(ids, h, false, ms(900)), t);
      m.ids.slice(0, 6).forEach((id, i) => add(pulse(where, id, { rgb: rgb(map.ownerAt(id)), ms: ms(520) }), t + ms(120 * i)));
      return t + ms(1000);
    }
    if (m.kind === "treaty") {
      add(signLine(() => map.spotOf(m.a), () => map.spotOf(m.b), ms(1000)), t);
      return t + ms(brief ? 600 : 900);
    }
    return t;
  }

  /**
   * Tell a turn. receipt: the turn's receipt (closeTurn's); was: before(g) from just before the turn; g: the game now.
   * Returns { told, more, ms }: the moments told (the list, even when nothing moves), how many more were left untold, and how
   * long the telling takes (0 when nothing moves; the map then shows the end of the turn at once).
   */
  function play(receipt, was, g) {
    stop();
    const stands = (id) => map.holderAt(id), { list, more } = moments(receipt, { before: was?.held || new Map(), stands });
    last = { receipt, was, g, list, more };
    if (!was || !list.length || hidden() || reduced() || flatMode() || settings.speed === "instant" || level === NONE) return { told: list, more, ms: 0 };
    const L = ready(), pace = settings.speed === "fast" ? 0.6 : 1, brief = level === BRIEF, gaps = [];
    let t = 120, prev = 0;
    for (const m of list) t = tell(m, t, pace, was, brief) + Math.round(180 * pace);
    // a clock over the whole telling: frames are timed for the budget, and a hidden game ends it at once
    L.add({ ms: t, tag: "clock", draw(c, k, now) { if (prev) gaps.push(now - prev); prev = now; if (hidden()) setTimeout(stop, 0); }, end() { map.let(); level = stepDown(level, gaps); } }, 0);
    clearTimeout(timer); timer = setTimeout(() => { if (map.waiting) map.let(); }, t + 1500); // nothing waits for ever, whatever happens to the frames
    return { told: list, more, ms: t };
  }

  /** Show the last turn again ("Show the turn again"): its provinces go back as they were, and the moments play once more. */
  function again() { if (!last) return { told: [], more: 0, ms: 0 }; return play(last.receipt, last.was, last.g); }
  /** Stop at once: every province shows the end of the turn. */
  function stop() { layer?.clear(); clearTimeout(timer); map.let(); }

  return {
    before, play, again, stop,
    get busy() { return !!layer?.busy; },
    frames: () => layer?.frames() || null,
    /** 2 full, 1 rings only, 0 none: where the frame budget has left the telling. */
    get level() { return level; },
    set level(v) { level = clamp(Math.round(v), NONE, FULL); },
  };
}
