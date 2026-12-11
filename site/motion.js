// SPDX-License-Identifier: AGPL-3.0-or-later
// Motion and sound for the table games: what each game's events look like as they happen, played over the board.
// The rules have already moved when this is called, and the panel already shows where things stand: nothing here holds up a
// person's move or changes a position. The board may wait to recolour a cell until the dice that took it have landed (the
// person can act meanwhile), and a bot waits for the moment to be told (stageLeft) before its next move. With motion reduced
// (the setting, or the system's wish) nothing moves; with the sound off nothing sounds. The camera follows a rival's move only
// while the player has not moved the map lately.
import { build, capture, chip, createMotion, dice, fly, pennants, pulse, raid, sweep, tally, travel } from "../src/map/motion.js";
import { settings } from "./shell.js";
import { voice } from "./sound.js";

let layer = null, touched = -1e9, fight = null, glide = null, RGB = [], ICONS = []; // the seats' colours and emblems, as the table dressed them
let spree = { turn: "", n: 0 }; // the fights of the bot turn being told, to tell the later ones briefly
let ends = 0, run = null, walkIn = 0, gate = { m: null, at: -1 }; // p12: when the moment being told is over; the fight being thrown, and when its army walks in; where the toll gate stood
const PALE = [206, 196, 170], GOODS = [[226, 196, 96], [176, 208, 216], [196, 120, 82], [228, 226, 214]], GOLD = [226, 184, 92];
const still = () => document.documentElement.classList.contains("still");
const rgbOf = (s) => (s >= 0 && RGB[s]) || PALE;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const mark = (ms) => { ends = Math.max(ends, performance.now() + ms); };
/** Dice as big as the free part of the board allows: a share of its shorter side, within bounds. */
const big = (b, k, lo, hi) => clamp(Math.min(b.middle.w, b.middle.h) * k, lo, hi);
/** The part of the board the player can see now: the board's free middle, less the score strip above and a move sheet risen from below (a phone). */
function room(b) {
  const v = b.middle, rect = (id) => document.getElementById(id)?.getBoundingClientRect(), act = rect("act"), seats = rect("seats");
  let top = v.y - v.h / 2, bottom = v.y + v.h / 2;
  if (act?.width > innerWidth * 0.8 && act.top > innerHeight * 0.3) bottom = Math.min(bottom, act.top);
  if (seats?.width > innerWidth * 0.6 && seats.bottom < innerHeight * 0.4) top = Math.max(top, seats.bottom);
  if (bottom - top < 120) { top = v.y - v.h / 2; bottom = v.y + v.h / 2; }
  return { x: v.x, y: (top + bottom) / 2, w: v.w, h: bottom - top };
}

/** Will motion play for a move? Not with motion reduced, not behind the title, not when bots are hurried or set to instant. */
export function moving(T, person = T.human?.()) {
  if (still() || T.demo || T.hurry || T.brisk || T.catching) return false; // brisk: the rest of a bot's long turn (table.js)
  if (!person && settings.speed === "instant") return false;
  return !!T.board?.moving;
}
const pace = (person) => (!person && settings.speed === "fast" ? 0.6 : 1);
function ready() {
  if (layer) return layer;
  layer = createMotion(document.body, { z: 2 });
  // the player's own hand on the map (a drag, a wheel, a zoom button, a map key) stops the camera following for a while
  const mine = () => { touched = performance.now(); glide = null; };
  addEventListener("wheel", mine, { capture: true, passive: true });
  addEventListener("pointerdown", (e) => { if (e.target?.closest?.("#stage, .zoom")) mine(); }, true);
  addEventListener("keydown", (e) => { if (/^(Arrow\w+|\+|-|=|0)$/.test(e.key) && !e.target?.closest?.("input, textarea, select")) mine(); }, true);
  return layer;
}
/** Frame gaps while motion played (ms): for checking smoothness on a slow phone. */
export const frames = () => layer?.frames() || null;
/** How long the moment on the board still needs to be told, in ms: a bot at normal speed waits this long before its next move. */
export const stageLeft = () => Math.max(0, ends - performance.now());

/**
 * The camera drifts to a rival's move, gently, if that place is out of the comfortable middle of the view; never while the
 * player is touching the map or has moved it in the last few seconds, and never at the whole-board zoom.
 */
function follow(b, at, T) {
  if (at < 0 || performance.now() - touched < 6000 || !b.zoomed) return;
  const v = b.middle, p = b.place(at);
  if (Math.abs(p.x - v.x) < v.w * 0.3 && Math.abs(p.y - v.y) < v.h * 0.3) return;
  const mine = glide = { at, t: performance.now() };
  layer.add({ ms: 1100, draw(c, k, now) {
    if (glide !== mine || T?.human?.()) { if (glide === mine) glide = null; return; } // p12: once a person's turn begins, the board's own come-home glide has the camera
    const q = b.place(at), dx = v.x - q.x, dy = v.y - q.y, dt = Math.min(50, now - mine.t);
    mine.t = now;
    if (Math.hypot(dx, dy) < 2) { glide = null; return; }
    const f = 1 - Math.exp(-dt / 160);
    b.nudge(dx * f, dy * f);
  } });
}

/**
 * p122: a ship over the water for a moment, a crossing or a landing: from a to b (points on the board's picture, or cells), putting
 * out from cell ta's height and coming in at tb's. Only in the tilted looks and with motion on (the setting, the look's own Reduce
 * motion, the system's wish): otherwise nothing, and the move is shown as it always was. Returns its ms.
 */
export function sail(T, a, b, { ta = -1, tb = -1, rgb = null, person = T.human?.() } = {}) {
  const board = T.board?.moving;
  if (!board?.sail || document.documentElement.dataset.motion === "reduced" || !moving(T, person)) return 0;
  return board.sail({ a, b, ta, tb, rgb, ms: Math.round(1100 * pace(person)) });
}
/** p122: the model dice under a toss key tumble onto the table on their own faces, unseen until delay; the same rules as sail. */
function toss(T, b, key, ms, delay = 0) {
  if (!b?.toss || !b.solid || document.documentElement.dataset.motion === "reduced") return 0;
  return b.toss(key, { ms: Math.round(ms), delay: Math.round(delay) });
}

/**
 * Dice thrown on the table: from one place, landing at points beside another. sets: [{ faces, rgb, lose }]; land(set, i) -> point.
 * size: a die's side in pixels; total: the number held under them. Returns the time they take to settle.
 */
export function throwDice(T, from, sets, land, { person = T.human?.(), hold = -1, size = 22, total = null, roll = 640, linger = 1100, tag } = {}) {
  if (!moving(T, person)) return 0;
  const b = T.board.moving, f = pace(person), r = Math.round(roll * f);
  if (tag) ready().drop(tag); // a new throw takes the last one's place
  ready().add(Object.assign(dice(sets.map((x, j) => ({ ...x, from: () => from(), land: x.faces.map((_, i) => () => land(j, i)) })), { roll: r, linger: Math.round(linger * f), size, total }), { tag }));
  // the dice that lie on the table as models wait until the thrown ones are gone
  if (b.solid && hold >= 0) queueMicrotask(() => b.hold([hold], r + linger * f, ["model"]));
  return r;
}

/** Each throw's losses, [attacker, defender], made to add up to what the fight cost each side (a leader, fort or capital can shift a die). */
function losses(e, tieBoth) {
  const per = e.rolls.map(([A, D]) => { let a = 0, d = 0; for (let i = 0; i < Math.min(A.length, D.length); i++) { if (A[i] > D[i]) d++; else { a++; if (A[i] === D[i] && tieBoth) d++; } } return [a, d]; });
  for (const [k, sum] of [[0, e.lost.attacker], [1, e.lost.defender]]) {
    let left = sum;
    per.forEach((x, j) => { x[k] = j === per.length - 1 ? Math.max(0, left) : Math.min(x[k], Math.max(0, left)); left -= x[k]; });
  }
  return per;
}

// ---- Concerto of Conquest' own moments (p65): two sides facing over a fight, strength arriving, a land won whole or broken, a set handed in ----
const NONE_SEAT = -1, OUTCOME = { taken: "Taken", held: "Held", off: "Broken off" };
/**
 * Two sides facing over a fight: each side's name and strength in its colour, the chance between them. steps [[ms, a, d, middle]]
 * say when each changes; the last middle is the outcome, said larger. end: "taken", "held" or "off".
 */
function faceOff(at, { aRgb, dRgb, aName, dName, steps, end, ms }) {
  const ink = (rgb) => (rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11 > 150 ? "#1a1411" : "#fdf6e4");
  return {
    ms,
    draw(c, k) {
      const t = k * ms, p = at();
      let now = steps[0], hit = 1e9, i = 0;
      for (const s of steps) if (t >= s[0]) { now = s; hit = t - s[0]; i++; }
      const last = i === steps.length && steps.length > 1, bump = hit < 240 ? 1 + 0.2 * (1 - hit / 240) : 1, was = steps[Math.max(0, i - 2)];
      c.globalAlpha = Math.min(1, k * 12, k > 0.85 ? (1 - k) / 0.15 : 1);
      c.font = '800 15px system-ui,"Segoe UI",sans-serif';
      const left = `${aName} ${now[1]}`, right = `${now[2]} ${dName}`, mid = now[3], px = last ? 17 : 14;
      const lw = c.measureText(left).width + 18, rw = c.measureText(right).width + 18;
      c.font = `800 ${px}px system-ui,"Segoe UI",sans-serif`;
      const mw = c.measureText(mid).width + 18, gap = 6, all = lw + mw + rw + gap * 2, x0 = p.x - all / 2, h = 26;
      const box = (x, w, fill, text, color, size, scale = 1) => {
        c.save(); c.translate(x + w / 2, p.y); c.scale(scale, scale);
        c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, h / 2); c.fillStyle = fill; c.fill(); c.lineWidth = 2; c.strokeStyle = INK; c.stroke();
        c.font = `800 ${size}px system-ui,"Segoe UI",sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = color; c.fillText(text, 0, 1);
        c.restore();
      };
      box(x0, lw, `rgb(${aRgb})`, left, ink(aRgb), 15, now[1] !== was[1] ? bump : 1);
      box(x0 + lw + gap + mw + gap, rw, `rgb(${dRgb})`, right, ink(dRgb), 15, now[2] !== was[2] ? bump : 1);
      box(x0 + lw + gap, mw, last ? (end === "held" ? "#a3271b" : end === "taken" ? tint(GOLD, 1) : "rgba(26,20,17,.9)") : "rgba(26,20,17,.88)", mid, last && end === "taken" ? INK : CREAM, px, last ? bump : 1);
    },
  };
}
/** A point a little below another, and below the line said at the top (the toast) when it is showing there. */
const below = (at, dy) => () => {
  const q = at(), t = document.getElementById("toast"), r = t?.classList.contains("on") ? t.getBoundingClientRect() : null;
  return { x: q.x, y: r && r.height && q.x > r.left - 40 && q.x < r.right + 40 && q.y + dy < r.bottom + 56 ? r.bottom + 56 : q.y + dy };
};
/** A land's middle province, for its chips: the one nearest the middle of its provinces. */
function landMiddle(where, cells) {
  return () => {
    const pts = cells.map((i) => where(i)), x = pts.reduce((n, q) => n + q.x, 0) / pts.length, y = pts.reduce((n, q) => n + q.y, 0) / pts.length;
    return pts.reduce((a, q) => (Math.hypot(q.x - x, q.y - y) < Math.hypot(a.x - x, a.y - y) ? q : a));
  };
}

/**
 * Banners: a fight thrown on the table, every throw of it (the last eight of a long one), as a quick run: big dice between the
 * two provinces, the losers dimmed, each side's strength counting down as its losses fall, the last throw held for a beat.
 * The capture follows (PLANS.banners). Returns whether it plays; the panel's own dice show it either way.
 */
export function bannersDice(T, e, tieBoth) {
  const b = T.board?.moving, person = T.human?.();
  RGB = T.RGB || RGB;
  run = null;
  if (!b || !moving(T, person)) return false;
  ready().drop("fight");
  b.release?.();
  const p = T.match.position, per = losses(e, tieBoth), n = e.rolls.length;
  // a bot's turn is told more briefly as it goes on: its first two fights with their last few throws, later ones by the
  // last throw alone and quicker, so a turn of many fights stays short. Fast shows each bot fight by its last throw.
  if (spree.turn !== `${p.round}/${e.seat}`) spree = { turn: `${p.round}/${e.seat}`, n: 0 };
  const told = person ? 0 : ++spree.n, fast = !person && settings.speed === "fast";
  const keep = person ? 8 : fast || told > 2 ? 1 : 4, f = person ? 1 : fast ? 0.5 : told > 6 ? 0.5 : told > 2 ? 0.7 : 1;
  const first = Math.max(0, n - keep), m = n - first, rest = person ? 500 : 150;
  const aRgb = rgbOf(e.seat), dRgb = rgbOf(e.was), S = big(b, 0.075, 30, 58);
  let a = p.str[e.from] + e.lost.attacker + (e.won ? 1 : 0), d = e.won ? e.lost.defender : p.str[e.to] + e.lost.defender;
  for (let j = 0; j < first; j++) { a -= per[j][0]; d -= per[j][1]; }
  const a0 = a, d0 = d, roll0 = 620 * f, step = m > 1 ? (person ? clamp(2600 / m, 330, 560) : clamp(1500 / m, 300, 440)) * f : 0, rollK = Math.min(step * 0.7, 340 * f);
  const start = (j) => (j ? roll0 + 160 * f + (j - 1) * step : 0), landAt = (j) => start(j) + (j ? rollK : roll0), E = landAt(m - 1);
  const seen = room(b), mid = () => { const x = b.place(e.from), y = b.place(e.to), v = seen; return { x: clamp(lerp(x.x, y.x, 0.62), v.x - v.w / 2 + S * 2.2, v.x + v.w / 2 - S * 2.2), y: clamp(lerp(x.y, y.y, 0.62) - S * 1.1, v.y - v.h / 2 + S * 1.6, v.y + v.h / 2 - S * 1.6) }; };
  const lay = (k, cnt) => (_, i) => () => { const c = mid(); return { x: c.x + (i - (cnt - 1) / 2) * S * 1.18, y: c.y + (k ? 0.62 : -0.62) * S }; };
  const lose = (mine, theirs, tie) => mine.map((v, i) => i < theirs.length && (v < theirs[i] || (v === theirs[i] && tie)));
  const above = (cell) => () => { const q = b.place(cell); return { x: q.x, y: q.y - clamp(q.r * 0.36, 11, 22) * 1.9 }; };
  const go = E + 250 * f, tail = e.won ? go : E + 600 * f, aSteps = [], dSteps = [], times = [];
  // p65: the two sides facing over the dice, their strength ticking off, the chance of taking it before and after each throw
  const hint = T.motionHints || {}, say = hint.say || ((t) => t), n0 = T.match.list.length, before = n0 && T.match.at ? T.match.at(n0 - 1) : null, bt = before && hint.battle ? hint.battle(before, e) : null;
  const outcome = bt ? bt.outcome : e.won ? "taken" : "held", pct = hint.percent || ((v) => String(Math.round(v / 10000)));
  if (bt) {
    const names = T.NAMES || [], steps = [[0, bt.throws[first - 1]?.a ?? bt.a0, bt.throws[first - 1]?.d ?? bt.d0, `${pct(first ? bt.throws[first - 1].chance : bt.chance0)} in 100`]];
    for (let j = 0; j < m; j++) { const t = bt.throws[first + j]; steps.push([landAt(j), t.a, t.d, j === m - 1 ? say(OUTCOME[outcome]) : `${pct(t.chance)} in 100`]); }
    const top = () => { const c = mid(), v = seen; return { x: c.x, y: Math.max(v.y - v.h / 2 + 22, c.y - S * 1.75) }; };
    layer.add(Object.assign(faceOff(top, { aRgb, dRgb, aName: say(names[e.seat] || ""), dName: say(e.was === NONE_SEAT ? "Defenders" : names[e.was] || ""), steps, end: outcome, ms: tail + 500 * f }), { tag: "fight" }));
  }
  for (let j = 0; j < m; j++) {
    const [A, D] = e.rolls[first + j], [la, ld] = per[first + j], last = j === m - 1, t0 = start(j), t1 = landAt(j);
    const fx = dice([{ from: () => b.place(e.from), land: A.map(lay(0, A.length)), faces: A, rgb: aRgb, lose: lose(A, D, true) }, { from: () => b.place(e.to), land: D.map(lay(1, D.length)), faces: D, rgb: dRgb, lose: lose(D, A, tieBoth) }],
      { roll: t1 - t0, linger: last ? 1000 * f : Math.max(60, start(j + 1) - t1), size: S, fadeMs: last ? 260 : 60, total: last ? { text: say(OUTCOME[outcome]), red: outcome === "held" } : null });
    fx.tag = "fight";
    layer.add(fx, t0);
    times.push(t0 / 1000);
    a -= la; d -= ld;
    if (la) { aSteps.push([t1, a]); layer.add(Object.assign(chip(above(e.from), { text: `−${la}`, red: true, ms: 900 }), { tag: "fight" }), t1); }
    if (ld) { dSteps.push([t1, d]); layer.add(Object.assign(chip(above(e.to), { text: `−${ld}`, red: true, ms: 900 }), { tag: "fight" }), t1); }
  }
  // the strength on each side, counting down, stands in for the board's own counters until the run is over
  layer.add(Object.assign(tally((i) => b.place(i), e.from, { rgb: aRgb, start: a0, steps: aSteps, ms: tail }), { tag: "fight" }));
  layer.add(Object.assign(tally((i) => b.place(i), e.to, { rgb: dRgb, start: d0, steps: dSteps, ms: tail }), { tag: "fight" }));
  queueMicrotask(() => { b.hold([e.from], tail, ["army"]); b.hold([e.to], e.won ? go + 440 * f : tail, ["army"]); });
  toss(T, b, "fight", 600 * f, E + 700 * f); // p122: as the thrown dice fade, the same faces tumble onto the table beside the fight, in 3D
  run = { to: e.to, go, times, f };
  mark(e.won ? go + 440 * f + rest : tail + rest * 0.6); // a capture holds the game a moment more before a bot moves on (half a second after a person's)
  return true;
}

/** A seat's card on the screen (the score cards), or the top of the board when it is folded away. side: a point beside it, for a chip. */
function card(b, s, side = false) {
  return () => {
    const li = document.querySelectorAll("#seats > li")[s], r = li?.getBoundingClientRect();
    if (!r || !r.width) { const v = b.middle; return { x: v.x, y: v.y - v.h * 0.42 }; }
    if (!side) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return r.right < innerWidth * 0.4 && r.height > 40 ? { x: r.right + 46, y: r.top + r.height / 2 } : { x: r.left + r.width / 2, y: r.bottom + 22 };
  };
}
/** The card answers when goods reach it: a short glow. */
function glow(s) {
  document.querySelectorAll("#seats > li")[s]?.animate?.([{ boxShadow: "0 0 0 0 rgba(255,226,150,0)" }, { boxShadow: "0 0 0 5px rgba(255,226,150,.9)", offset: 0.3 }, { boxShadow: "0 0 0 0 rgba(255,226,150,0)" }], { duration: 650, easing: "ease-out" });
}

// ---- Pastorale of Plenty's own moments (p58): a number called out, a hex that pays, a count going up, a piece set down ----
const INK = "#1a1411", CREAM = "#fdf6e4", out3 = (k) => 1 - (1 - k) ** 3, tint = (rgb, m, add = 0) => `rgb(${rgb.map((v) => Math.round(clamp(v * m + add, 0, 255)))})`;
let scored = { m: null, at: [] }; // the points each seat had when last told, to show what a move changed
/** A rounded label with its text, centred on x, y. */
function label(c, x, y, text, px, fill, ink) {
  c.font = `800 ${Math.round(px)}px system-ui,"Segoe UI",sans-serif`;
  const w = c.measureText(text).width + px * 0.9, h = px * 1.36;
  c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, h / 2); c.fillStyle = fill; c.fill(); c.lineWidth = Math.max(2, px * 0.08); c.strokeStyle = INK; c.stroke();
  c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = ink; c.fillText(text, x, y + px * 0.05);
}
/** The number thrown, called out: a big numeral on a disc that springs in, what it means on a label over it, then both fade. */
function callout(at, { text, sub = "", red = false, px = 64, ms = 1500 }) {
  return {
    ms,
    draw(c, k) {
      const p = at(), q = clamp(k / 0.16, 0, 1), s = q < 1 ? 0.5 + out3(q) * 0.62 - Math.sin(Math.PI * q) * 0.04 : 1.12 - Math.min(0.12, (k - 0.16) * 0.5);
      c.globalAlpha = Math.min(1, q * 1.5, k > 0.75 ? (1 - k) / 0.25 : 1);
      c.save(); c.translate(p.x, p.y); c.scale(s, s);
      c.beginPath(); c.arc(0, 0, px * 0.78, 0, 7); c.fillStyle = red ? "#a3271b" : "#1d1713"; c.fill();
      c.lineWidth = Math.max(3, px * 0.07); c.strokeStyle = red ? "#f3c0a8" : "rgba(253,246,228,.85)"; c.stroke();
      c.font = `800 ${Math.round(px)}px system-ui,"Segoe UI",sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = CREAM; c.fillText(text, 0, px * 0.06);
      c.restore();
      if (sub) { c.globalAlpha *= clamp((k - 0.1) / 0.12, 0, 1); label(c, p.x, p.y - px * 0.78 * s - px * 0.3, sub, clamp(px * 0.26, 13, 22), red ? "#a3271b" : "rgba(26,20,17,.88)", CREAM); }
    },
  };
}
/** A hex that pays: it flashes in its good's colour, a bright rim draws in, and a softer ring goes out. */
function shine(where, at, { rgb, ms = 1000 }) {
  return {
    ms,
    draw(c, k) {
      const p = where(at), R = clamp(p.r, 12, 60), up = clamp(k / 0.18, 0, 1), a = up < 1 ? out3(up) : 1 - (k - 0.18) / 0.82;
      c.globalAlpha = a * 0.55;
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, R * 1.05); g.addColorStop(0, "rgba(255,248,220,1)"); g.addColorStop(0.55, tint(rgb, 1.15, 30)); g.addColorStop(1, tint(rgb, 1, 0).replace("rgb", "rgba").replace(")", ",0)"));
      c.beginPath(); c.ellipse(p.x, p.y, R * 1.05, R * 1.05 * 0.62, 0, 0, 7); c.fillStyle = g; c.fill();
      c.globalAlpha = a; c.beginPath(); c.ellipse(p.x, p.y, R * (1.25 - out3(up) * 0.3), R * (1.25 - out3(up) * 0.3) * 0.62, 0, 0, 7);
      c.lineWidth = 6; c.strokeStyle = "rgba(20,15,12,.45)"; c.stroke(); c.lineWidth = 3.5; c.strokeStyle = "#fff3cf"; c.stroke();
      const o = clamp((k - 0.12) / 0.6, 0, 1);
      if (o > 0 && o < 1) { c.globalAlpha = (1 - o) * 0.7; c.beginPath(); c.ellipse(p.x, p.y, R * (0.95 + out3(o) * 0.7), R * (0.95 + out3(o) * 0.7) * 0.62, 0, 0, 7); c.lineWidth = 2.5; c.strokeStyle = tint(rgb, 1.2, 40); c.stroke(); }
    },
  };
}
/** A count by a player's card that goes up as each good lands: steps [[ms, text]]; it bumps at each, then rises and fades. */
function counter(at, { steps, ms }) {
  return {
    ms,
    draw(c, k) {
      const t = k * ms, p = at();
      let text = "", hit = 1e9;
      for (const [when, v] of steps) if (t >= when) { text = v; hit = t - when; }
      if (!text) return;
      const left = ms - t, bump = hit < 220 ? 1 + 0.22 * (1 - hit / 220) : 1, rise = left < 500 ? (1 - left / 500) * 20 : 0;
      c.globalAlpha = Math.min(1, left / 400);
      c.save(); c.translate(p.x, p.y - rise); c.scale(bump, bump); label(c, 0, 0, text, 17, tint(GOLD, 0.95), INK); c.restore();
    },
  };
}
/** A piece set down on its hex: it drops from above onto its shadow, lands with a small bounce and a puff of dust. kind: depot, town, route, fort or unit. */
function setDown(where, at, { rgb, kind, ms = 560 }) {
  const puffs = [0.3, 1.4, 2.5, 3.6, 4.7, 5.8];
  return {
    ms,
    draw(c, k) {
      const p = where(at), R = clamp(p.r, 12, 54), land = 0.55, f = clamp(k / land, 0, 1), after = clamp((k - land) / (1 - land), 0, 1);
      const drop = (1 - f * f) * R * 2.2 - (after > 0 ? Math.sin(Math.PI * Math.min(1, after * 2.2)) * R * 0.12 : 0), s = clamp(R * (kind === "town" ? 0.5 : kind === "route" ? 0.42 : 0.4), 7, 26);
      c.globalAlpha = Math.min(1, k * 8, after > 0.7 ? (1 - after) / 0.3 : 1);
      c.beginPath(); c.ellipse(p.x, p.y + s * 0.2, s * (0.6 + f * 0.6), s * (0.25 + f * 0.25), 0, 0, 7); c.fillStyle = `rgba(12,9,7,${0.15 + f * 0.25})`; c.fill();
      const x = p.x, y = p.y - drop;
      c.beginPath();
      if (kind === "unit") { pawn(c, x, y + s * 0.2, s * 0.62, rgb, 1); c.beginPath(); }
      else if (kind === "fort") { c.moveTo(x - s, y + s * 0.2); for (const [u, v] of [[-1, -0.7], [-0.6, -0.7], [-0.6, -0.95], [-0.2, -0.95], [-0.2, -0.7], [0.2, -0.7], [0.2, -0.95], [0.6, -0.95], [0.6, -0.7], [1, -0.7], [1, 0.2]]) c.lineTo(x + u * s, y + v * s); c.closePath(); }
      else if (kind === "route") c.roundRect(x - s * 1.3, y - s * 0.32, s * 2.6, s * 0.64, s * 0.3);
      else if (kind === "town") { c.moveTo(x - s, y + s * 0.2); c.lineTo(x - s, y - s * 0.55); c.lineTo(x - s * 0.4, y - s * 1.1); c.lineTo(x + s * 0.2, y - s * 0.55); c.lineTo(x + s * 0.2, y - s * 0.3); c.lineTo(x + s, y - s * 0.3); c.lineTo(x + s, y + s * 0.2); c.closePath(); }
      else { c.moveTo(x - s * 0.7, y + s * 0.2); c.lineTo(x - s * 0.7, y - s * 0.45); c.lineTo(x, y - s * 1.05); c.lineTo(x + s * 0.7, y - s * 0.45); c.lineTo(x + s * 0.7, y + s * 0.2); c.closePath(); }
      const g = c.createLinearGradient(x - s, y - s, x + s, y + s); g.addColorStop(0, tint(rgb, 1.25, 26)); g.addColorStop(1, tint(rgb, 0.75));
      if (kind !== "unit") { c.fillStyle = g; c.fill(); c.lineWidth = 2.5; c.lineJoin = "round"; c.strokeStyle = INK; c.stroke(); }
      if (after > 0) {
        c.globalAlpha = (1 - after) * 0.8; c.fillStyle = "rgba(236,222,190,1)"; c.strokeStyle = "rgba(60,44,30,.5)"; c.lineWidth = 1;
        for (const a of puffs) { const d = s * (0.8 + out3(after) * 1.1); c.beginPath(); c.arc(p.x + Math.cos(a) * d, p.y + s * 0.15 + Math.sin(a) * d * 0.4, s * 0.16 * (1 - after * 0.5), 0, 7); c.fill(); c.stroke(); }
      }
    },
  };
}
/**
 * p60: a label on the score bar itself, at the end of a seat's fill. The bar stands over the motion layer, so the label is the bar's
 * own (a tag in #land, table.css .bar-tag): it rises over the bar and fades, and never takes a click. delay, ms: when, and how long.
 */
export function barTag(s, { text, down = false, delay = 0, ms = 1900 }) {
  setTimeout(() => {
    const land = document.getElementById("land"), fills = document.getElementById("fills"), i = fills?.children[s];
    if (!land || !i || !land.offsetWidth) return;
    const t = document.createElement("span");
    t.className = down ? "bar-tag down" : "bar-tag"; t.textContent = text; t.setAttribute("aria-hidden", "true");
    t.style.left = `${clamp((100 * (i.offsetLeft + i.offsetWidth)) / land.offsetWidth, 8, 92)}%`; // in the bar's own units, whatever the text size
    land.append(t);
    const a = t.animate?.([{ opacity: 0, transform: "translate(-50%, 4px) scale(.8)" }, { opacity: 1, transform: "translate(-50%, 0) scale(1.08)", offset: 0.12 }, { opacity: 1, transform: "translate(-50%, -4px) scale(1)", offset: 0.75 }, { opacity: 0, transform: "translate(-50%, -12px) scale(1)" }], { duration: ms, easing: "ease-out" });
    if (a) a.onfinish = () => t.remove(); else setTimeout(() => t.remove(), ms);
  }, delay);
}
/** The seat's fill on the score bar brightens a moment as its points change. */
function fillGlow(s) {
  document.querySelectorAll("#fills > i")[s]?.animate?.([{ filter: "brightness(1)" }, { filter: "brightness(1.7)", offset: 0.3 }, { filter: "brightness(1)" }], { duration: 900, easing: "ease-out" });
}

// ---- Shanty of the Shores's own moments (p62): a hex changing hands, a piece falling, land cut off, a rank growing, a move out of sight ----
/** A point just above a cell, for a chip; lift moves it further up. */
const above = (where, at, lift = 0) => () => { const q = where(at); return { x: q.x, y: q.y - clamp(q.r * 0.6, 14, 34) - lift }; };
/** A pawn standing at x, y (its foot), r its size; rank bands on its chest. */
function pawn(c, x, y, r, rgb, rank = 1) {
  c.save(); c.translate(x, y); c.scale(r * 1.6, r * 1.6);
  c.beginPath(); c.moveTo(-0.27, 0); c.quadraticCurveTo(-0.25, -0.34, -0.17, -0.58); c.lineTo(-0.1, -0.62); c.arc(0, -0.8, 0.19, 2.1, 7.32); c.lineTo(0.17, -0.58); c.quadraticCurveTo(0.25, -0.34, 0.27, 0); c.closePath();
  const g = c.createLinearGradient(-0.28, 0, 0.3, 0); g.addColorStop(0, tint(rgb, 1.45, 30)); g.addColorStop(1, tint(rgb, 0.62));
  c.lineWidth = 3 / (r * 1.6); c.lineJoin = "round"; c.strokeStyle = INK; c.stroke(); c.fillStyle = g; c.fill();
  c.fillStyle = CREAM; c.lineWidth = 1.2 / (r * 1.6);
  for (let i = 0; i < Math.min(4, rank); i++) { c.beginPath(); c.rect(-0.14, -0.2 - i * 0.12, 0.28, 0.075); c.fill(); c.stroke(); }
  c.restore();
}
/** A hex taken: a flash of the new colour on it and rings going out, like a stone dropped in water. */
function ripple(where, at, { rgb, ms = 900 }) {
  return {
    ms,
    draw(c, k) {
      const p = where(at), R = clamp(p.r, 12, 60);
      c.globalAlpha = Math.max(0, 1 - k * 2.4) * 0.6; c.beginPath(); c.ellipse(p.x, p.y, R * 0.95, R * 0.95 * 0.62, 0, 0, 7); c.fillStyle = tint(rgb, 1.15, 30); c.fill();
      for (const lag of [0, 0.16, 0.32]) {
        const q = clamp((k - lag) / (1 - lag), 0, 1); if (!q || q >= 1) continue;
        const s = 0.5 + out3(q) * 1.3;
        c.globalAlpha = (1 - q) * 0.9; c.beginPath(); c.ellipse(p.x, p.y, R * s, R * s * 0.6, 0, 0, 7);
        c.lineWidth = 5; c.strokeStyle = "rgba(20,15,12,.4)"; c.stroke(); c.lineWidth = 2.5; c.strokeStyle = tint(rgb, 1.2, 36); c.stroke();
      }
    },
  };
}
/** A unit or a village falls: it stands until `stand` (a share of ms), then tips over, greys and fades in a puff of dust. */
function topple(where, at, { rgb, rank = 1, village = false, ms = 900, stand = 0 }) {
  return {
    ms,
    draw(c, k) {
      const p = where(at), R = clamp(p.r, 12, 54), q = clamp((k - stand) / (1 - stand), 0, 1), turn = out3(Math.min(1, q * 1.6)) * (Math.PI / 2) * 0.95, s = clamp(R * 0.42, 9, 22);
      c.globalAlpha = q < 0.6 ? 1 : (1 - q) / 0.4;
      c.save(); c.translate(p.x + s * 0.3, p.y + s * 0.4); c.rotate(turn);
      const grey = q > 0 ? rgb.map((v, i) => lerp(v, [128, 122, 116][i], Math.min(1, q * 2))) : rgb;
      if (village) { c.beginPath(); c.moveTo(-s * 0.9, 0); c.lineTo(-s * 0.9, -s * 0.8); c.lineTo(-s * 0.3, -s * 1.4); c.lineTo(s * 0.3, -s * 0.8); c.lineTo(s * 0.3, 0); c.closePath(); c.fillStyle = tint(grey, 1); c.fill(); c.lineWidth = 2; c.strokeStyle = INK; c.stroke(); }
      else pawn(c, -s * 0.3, 0, s * 0.62, grey, rank);
      c.restore();
      if (q > 0.35) {
        const d = (q - 0.35) / 0.65; c.globalAlpha = (1 - d) * 0.7; c.fillStyle = "rgba(220,206,180,1)";
        for (const a of [0.2, 1.3, 2.4, 3.5, 4.6, 5.7]) { c.beginPath(); c.arc(p.x + Math.cos(a) * s * (0.6 + d), p.y + s * 0.35 + Math.sin(a) * s * 0.4 * (0.6 + d), s * 0.14 * (1 - d * 0.5), 0, 7); c.fill(); }
      }
    },
  };
}
/** Land cut off from its village: a grey wash over each of its hexes, that comes, holds and goes. */
function wash(where, cells, { ms = 1800 }) {
  return {
    ms,
    draw(c, k) {
      c.globalAlpha = Math.min(1, k / 0.15, (1 - k) / 0.3) * 0.55; c.fillStyle = "rgb(96,92,88)";
      for (const at of cells) { const p = where(at), R = clamp(p.r, 10, 60); c.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; c[i ? "lineTo" : "moveTo"](p.x + Math.cos(a) * R * 0.98, p.y + Math.sin(a) * R * 0.98 * 0.62); } c.closePath(); c.fill(); }
    },
  };
}
/** A higher rank made: a ring round the unit grows out to its new rank's size, one band for each rank, and settles. */
function grow(where, at, { rgb, rank, ms = 800 }) {
  return {
    ms,
    draw(c, k) {
      const p = where(at), R = clamp(p.r, 12, 54), from = 0.45 + (rank - 1) * 0.16, top = 0.45 + rank * 0.16, e = out3(clamp(k / 0.5, 0, 1)), s = lerp(from, top, e) + Math.sin(Math.PI * clamp(k / 0.5, 0, 1)) * 0.08;
      c.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3;
      for (let i = 0; i < rank; i++) {
        const r = R * (s - i * 0.09);
        c.beginPath(); c.ellipse(p.x, p.y, r, r * 0.6, 0, 0, 7); c.lineWidth = i ? 2 : 5; c.strokeStyle = "rgba(20,15,12,.5)"; c.stroke(); c.lineWidth = i ? 1.4 : 3; c.strokeStyle = tint(rgb, 1.25, 40); c.stroke();
      }
    },
  };
}
/** A rival's move out of sight: an arrow at the edge of the free board, in its colour, pointing the way. Nothing when it is in view. */
function edgeArrow(b, at, rgb, f) {
  const v = room(b), q = b.place(at), w = v.w / 2 - 34, h = v.h / 2 - 34, dx = q.x - v.x, dy = q.y - v.y;
  if (Math.abs(dx) < w && Math.abs(dy) < h) return;
  const k = Math.min(w / Math.max(1, Math.abs(dx)), h / Math.max(1, Math.abs(dy))), x = v.x + dx * k, y = v.y + dy * k, a = Math.atan2(dy, dx), ms = Math.round(2200 * f);
  layer.add({ ms, draw(c, t) {
    c.globalAlpha = Math.min(1, t / 0.1, (1 - t) / 0.25); c.save(); c.translate(x, y); c.rotate(a);
    const bob = Math.sin(t * Math.PI * 4) * 3;
    c.beginPath(); c.arc(-4 + bob, 0, 17, 0, 7); c.fillStyle = tint(rgb, 1); c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
    c.beginPath(); c.moveTo(-10 + bob, -7); c.lineTo(4 + bob, 0); c.lineTo(-10 + bob, 7); c.lineWidth = 3; c.strokeStyle = CREAM; c.lineJoin = "round"; c.stroke();
    c.restore();
  } });
}

const PLANS = {
  banners(T, events, move, b, where, f, person, told) {
    const p = T.match.position;
    let focus = -1;
    for (const e of events) {
      if (e.kind === "fight") {
        fight = e; focus = e.to;
        const staged = run?.to === e.to ? run : null;
        if (staged) told.at.throws = staged.times;
        if (!e.won) continue;
        const go = staged ? staged.go : Math.round(360 * f), ms = Math.round(440 * f);
        layer.add(Object.assign(travel(where, e.from, e.to, { rgb: rgbOf(e.seat), label: p.str[e.to], ms }), { tag: "fight" }), go);
        if (!staged) queueMicrotask(() => b.hold([e.to], go + ms, ["army"]));
        layer.add(Object.assign(capture(where, e.to, { rgb: rgbOf(e.seat), icon: ICONS[e.seat] ?? -1, ms: 900 }), { tag: "fight" }), go + ms - 40);
        told.at.capture = (go + ms) / 1000;
        walkIn = performance.now() + go + ms;
        if (staged) told.after = go + ms - 40; // the province takes its new colour as the army walks in, not before the dice land
      } else if (e.kind === "move" || (e.kind === "occupy" && fight?.to === e.to)) {
        const from = e.kind === "move" ? e.from : fight.from, ms = Math.round(420 * f), wait = e.kind === "occupy" ? Math.round(Math.max(0, walkIn - performance.now())) : 0;
        layer.add(travel(where, from, e.to, { rgb: rgbOf(e.seat), label: e.kind === "occupy" && move?.n !== undefined ? move.n : e.n, ms }), wait); // what moves in, not the total
        queueMicrotask(() => b.hold([e.to], wait + ms, ["army"]));
        focus = e.to;
      } else if (e.kind === "place" || e.kind === "claim") { layer.add(pulse(where, e.at, { rgb: rgbOf(e.seat) })); } // placing is followed by the camera only when it comes to a fight
      else if (e.kind === "fort") { layer.add(build(where, e.at, {})); focus = e.at; }
    }
    // p65: a land made whole or broken has its moment once the army has walked in; strength arriving at a turn's start; a set handed in
    const hint = T.motionHints || {}, say = hint.say || ((t) => t), names = T.NAMES || [], board = hint.board ? hint.board(p) : null;
    const after = Math.round((told.at.capture ?? 0.4) * 1000);
    for (const e of events) if (e.kind === "take" && board && hint.shift) for (const s of hint.shift(e, p)) {
      const cells = board.region.flatMap((k, i) => (k === s.k ? [i] : [])), whole = s.kind === "whole", rgb = whole ? rgbOf(s.seat) : [120, 112, 104];
      cells.forEach((c, i) => layer.add(shine(where, c, { rgb, ms: Math.round(1100 * f) }), after + i * Math.round(50 * f)));
      layer.add(chip(landMiddle(where, cells), { text: say(whole ? `${names[s.seat]} holds ${board.lands[s.k].replace(/^the /, "")}` : `${board.lands[s.k].replace(/^the /, "")} broken`), rgb: whole ? rgbOf(s.seat) : PALE, red: !whole, ms: Math.round(2000 * f), px: 18 }), after + Math.round(160 * f));
      mark(after + 1300 * f);
    }
    for (const e of events) if (e.kind === "muster" && board && hint.parts) {
      // the armies arrive: from each land held whole, and from the land itself, tokens fly to the seat's card, and the sum is said
      const s = e.seat, mine = T.kinds?.[s] === "you", g = mine ? 1 : f, to = card(b, s, true), say0 = below(to, 34), at = Math.round(Math.max(mine ? 950 : 120, after > 400 ? after + 300 : 0)); // a person's own after the turn's banner
      let t = at;
      for (const k of board.lands.map((_, x) => x).filter((x) => p.owner.every((o, i) => board.region[i] !== x || o === s))) {
        const cells = board.region.flatMap((x, i) => (x === k ? [i] : [])), from = landMiddle(where, cells);
        layer.add(chip(from, { text: say(`+${hint.bonus(board, k)} ${board.lands[k].replace(/^the /, "")}`), ms: Math.round(1500 * g) }), t);
        for (let i = 0; i < 3; i++) layer.add(fly(from, to, { rgb: rgbOf(s), kind: "army", size: 9, ms: Math.round(620 * g) }), t + Math.round((120 + i * 70) * g));
        t += Math.round(260 * g);
      }
      layer.add(callout(say0, { text: `+${e.all}`, sub: say(mine ? "Armies arrive" : `${names[s]}'s armies`), px: mine ? 40 : 30, ms: Math.round(1700 * g) }), t + Math.round(200 * g));
      mark(t + 900 * g);
    } else if (e.kind === "trade") {
      const s = e.seat, to = below(card(b, s, true), 34), suits = hint.suits || [];
      (e.cards || []).forEach((c, i) => layer.add(chip(() => { const q = to(); return { x: q.x + (i - 1) * 64, y: q.y + 54 }; }, { text: say(suits[hint.suitOf ? hint.suitOf(p, c) : 0] || "Card"), rgb: [236, 226, 200], ms: Math.round(1300 * f) }), i * Math.round(90 * f)));
      layer.add(callout(to, { text: `+${e.n}`, sub: say("Set handed in"), px: 38, ms: Math.round(1600 * f) }), Math.round(380 * f));
      mark(1200 * f);
    }
    if (!person) follow(b, focus, T);
  },
  fable(T, events, move, b, where, f, person, told) {
    // p62: land changing hands, the pay at a turn's start, building and promoting, and a bot's moves out of sight, each a short moment
    const p = T.match.position, n = T.match.list.length, before = n ? T.match.at(n - 1) : null, hint = T.motionHints || {}, say = hint.say || ((t) => t), to = move?.to ?? -1;
    const took = events.find((e) => e.kind === "take" && e.at === to), rgb = rgbOf(p.owner[to]);
    let t0 = 0, end = 0, focus = to;
    if (move?.do === "move" && move.from >= 0) {
      const ms = Math.round((move.sea ? 520 : 320) * f);
      layer.add(travel(where, move.from, to, { rgb, label: before ? before.unit[move.from] : p.unit[to], kind: "unit", ms }));
      queueMicrotask(() => b.hold([to], ms, ["unit"]));
      t0 = ms;
    } else if (move?.do === "raise" || move?.do === "fort" || move?.do === "farm") {
      // the new piece is set down on its hex: it drops onto its shadow and lands with a puff of dust
      const ms = Math.round(520 * f), kind = move.do === "raise" ? "unit" : move.do === "fort" ? "fort" : "depot", merged = move.do === "raise" && before?.unit[to] && before.owner[to] === p.seat;
      if (!merged) {
        layer.add(setDown(where, to, { rgb: move.do === "farm" ? [214, 184, 96] : rgb, kind, ms }));
        queueMicrotask(() => b.hold([to], Math.round(ms * 0.55), [move.do === "raise" ? "unit" : move.do]));
        layer.add(build(where, to, { rgb, small: move.do === "raise", ms: 640 }), Math.round(ms * 0.5));
      } else layer.add(setDown(where, to, { rgb, kind: "unit", ms }));
      t0 = Math.round(ms * 0.55);
    }
    if (took) {
      // the hex takes its new colour as the unit arrives, with a ripple; what stood there falls; land cut away from its village greys
      told.after = t0;
      layer.add(ripple(where, to, { rgb: rgbOf(took.seat), ms: Math.round(900 * f) }), Math.max(0, t0 - 30));
      end = t0 + 420 * f; // a bot moves on once the hex has turned; the rings finish under its next move
      if (took.was >= 0 && before) {
        const lost = hint.fallen ? hint.fallen(before, to) : { rank: before.unit[to], village: !!before.hall[to] }, gone = rgbOf(took.was), ms = Math.round(1000 * f);
        if (lost.rank || lost.village) { layer.add(topple(where, to, { rgb: gone, rank: lost.rank, village: !lost.rank && lost.village, ms: t0 + ms, stand: t0 / (t0 + ms) })); end = Math.max(end, t0 + 700 * f); }
        if (lost.village) layer.add(chip(above(where, to, 10), { text: say("Village falls"), red: true, ms: 1400 }), t0 + 120);
        const cut = hint.cutOff ? hint.cutOff(before, p, took.was) : [];
        if (cut.length) {
          const at = t0 + Math.round((lost.village ? 900 : 260) * f), ms2 = Math.round(1900 * f), mid = cut.reduce((a, c) => { const q = where(c); return { x: a.x + q.x / cut.length, y: a.y + q.y / cut.length }; }, { x: 0, y: 0 });
          layer.add(wash(where, cut, { ms: ms2 }), at);
          for (const c of cut) if (p.unit[c]) layer.add(pulse(where, c, { rgb: [120, 112, 104], out: true, ms: 700 }), at + 300);
          const near = cut.reduce((a, c) => { const q = where(c), r = where(a); return Math.hypot(q.x - mid.x, q.y - mid.y) < Math.hypot(r.x - mid.x, r.y - mid.y) ? c : a; });
          layer.add(chip(above(where, near), { text: say(cut.some((c) => p.unit[c]) ? "Cut off: no pay" : "Cut off"), red: true, ms: ms2 }), at + 200);
          end = Math.max(end, at + ms2 * 0.5);
        }
      }
    }
    // two units on one hex join: the outline grows to the new rank, and the rank is named
    for (const e of events) if (e.kind === "merge") {
      const at = Math.max(t0, 60);
      layer.add(grow(where, e.at, { rgb: rgbOf(e.seat), rank: e.rank, ms: Math.round(820 * f) }), at);
      layer.add(chip(above(where, e.at), { text: say(hint.ranks?.[e.rank] || `Rank ${e.rank}`), ms: 1400 }), at + 160);
      end = Math.max(end, at + 820 * f);
    }
    // a turn begins: each village's pay, coins in and wages out to its units (round tokens), then the purse; a village that cannot pay loses its units one by one
    const rows = before && hint.payday ? hint.payday(before, p) : [];
    let late = Math.round(end);
    for (const r of rows) {
      const tower = () => where(r.hall), coins = Math.min(5, Math.ceil(r.income / 3)), units = r.cells.filter((c) => p.unit[c]);
      for (let i = 0; i < coins; i++) layer.add(fly(() => { const q = tower(); return { x: q.x + (i - (coins - 1) / 2) * 14, y: q.y + 70 }; }, tower, { rgb: GOLD, kind: "army", size: 8, ms: Math.round(520 * f) }), late + i * Math.round(70 * f));
      layer.add(chip(above(where, r.hall), { text: `+${r.income}`, ms: Math.round(1300 * f) }), late + Math.round(200 * f));
      const out = late + Math.round(560 * f);
      units.slice(0, 6).forEach((c, i) => layer.add(fly(tower, () => where(c), { rgb: [214, 150, 96], kind: "army", size: 7, ms: Math.round(480 * f) }), out + i * Math.round(60 * f)));
      if (r.upkeep) layer.add(chip(above(where, r.hall, 26), { text: `−${r.upkeep}`, red: true, ms: Math.round(1300 * f) }), out);
      layer.add(chip(above(where, r.hall, -6), { text: say(`Purse ${r.now}`), rgb: r.broke.length ? [242, 160, 140] : [246, 238, 219], ms: Math.round(1600 * f), rise: 14 }), out + Math.round(520 * f));
      let fall = out + Math.round(700 * f);
      for (const c of r.broke) { layer.add(topple(where, c, { rgb: [150, 142, 134], rank: before.unit[c], ms: Math.round(700 * f), stand: 0.1 }), fall); fall += Math.round(260 * f); }
      if (r.broke.length) { layer.add(chip(above(where, r.hall, 52), { text: say("Cannot pay"), red: true, ms: 1600 }), out + Math.round(600 * f)); focus = r.hall; }
      late = Math.max(late, fall) + Math.round(120 * f);
      end = Math.max(end, fall);
    }
    // units left alone on one hex starve too, one by one
    let lone = Math.round(end);
    for (const e of events) if (e.kind === "stranded") for (const c of e.cells) { layer.add(topple(where, c, { rgb: [150, 142, 134], rank: before?.unit[c] || 1, ms: Math.round(700 * f), stand: 0.1 }), lone); lone += Math.round(260 * f); end = Math.max(end, lone); }
    if (end) mark(end + 200 * f);
    if (!person) { follow(b, focus, T); if (focus >= 0 && move?.do !== "end") edgeArrow(b, focus, rgbOf(T.match.position.owner[focus]), f); }
  },
  glass(T, events, move, b, where, f, person, told) {
    // p58: the roll a clear moment, the yield and the theft seen travelling, each build set down, points shown on the score bar
    const p = T.match.position, hint = T.motionHints || {}, tile = hint.tile || GOODS, say = hint.say || ((t) => t), names = (hint.goods || []).map((g) => say(g));
    const sum = (g, sign) => g.flatMap((v, k) => (v ? [`${sign}${v}${names[k] ? ` ${names[k]}` : ""}`] : [])).join(" ");
    let wait = 0, focus = -1, call = null;
    for (const e of events) {
      if (e.kind === "roll") {
        // two big dice tumble in from the near edge, settle in the middle of the board, and the number is called out above them
        ready().drop("crop"); // what the last roll left (its lights, goods and counts) gives way to this one
        const seen = room(b), v = () => seen, S = clamp(Math.min(seen.w, seen.h) * 0.15, 60, 112), crop = events.find((x) => x.kind === "harvest"), n = crop ? crop.hexes.length : 0;
        wait = throwDice(T, () => ({ x: v().x - v().w * 0.22, y: v().y + v().h * 0.44, r: 40 }), [{ faces: e.dice, rgb: rgbOf(e.seat) }], (_, i) => ({ x: v().x + (i ? 0.64 : -0.64) * S, y: v().y + (i ? 0.1 : -0.06) * S + S * 0.3, r: 50 }),
          { person, size: S, roll: 760, linger: 1350, tag: "roll" });
        toss(T, b, "roll", Math.max(300, wait)); // p122: the same two faces tumble onto the table by the island's near shore, in 3D, and stay there for the turn
        const sub = e.raid ? say(T.match.position.rule.gate ? "Raid roll: the toll gate moves" : "Raid roll") : n ? `${n} ${n === 1 ? "hex pays" : "hexes pay"}` : "Nothing pays";
        call = [Object.assign(callout(() => ({ x: v().x, y: v().y - S * 1.12 }), { text: String(e.n), sub, red: e.raid, px: S * 0.82, ms: Math.round(1500 * f) }), { tag: "roll" }), Math.max(0, wait - 30)]; // added last, so it reads over the lit hexes
        if (e.raid) { layer.add(raid({ ms: Math.round(1500 * f) }), wait); told.at.raid = wait / 1000; }
        mark(wait + 1000 * f);
      } else if (e.kind === "harvest") {
        // the hexes that pay light up one after another; then each good gathered flies from its hex to its player, counted in
        const step = Math.round(190 * f), lit = (i) => wait + Math.round(80 * f) + i * step;
        const crop = (fx) => Object.assign(fx, { tag: "crop" });
        e.hexes.forEach((at, i) => layer.add(crop(shine(where, at, { rgb: tile[p.good[at]] || GOLD, ms: Math.round(1000 * f) })), lit(i)));
        const units = hint.flights ? hint.flights(e, p) : []; // one for each good gathered, from the hex that paid it (site/glassview.js)
        const shown = units.slice(0, 30), ms = Math.round(720 * f), per = new Map(), size = clamp(big(b, 0.02, 10, 15), 10, 15);
        let end = 0;
        const within = new Map();
        shown.forEach((u) => {
          const j = within.get(u.at) || 0, t = lit(Math.max(0, e.hexes.indexOf(u.at))) + Math.round(240 * f) + j * Math.round(75 * f);
          within.set(u.at, j + 1);
          layer.add(crop(fly(() => where(u.at), card(b, u.s), { rgb: tile[u.good] || GOLD, size, ms, end: () => glow(u.s) })), t);
          (per.get(u.s) || per.set(u.s, []).get(u.s)).push([t + ms, u.good]);
          end = Math.max(end, t + ms);
        });
        // the count at each player's card goes up as each good lands, and ends on everything gathered (more than were drawn, on a big harvest)
        for (const [s, list] of per) {
          list.sort((a, c) => a[0] - c[0]);
          const run = (names.length ? names : [0, 0, 0, 0]).map(() => 0), t0 = list[0][0], steps = list.map(([t, good]) => { run[good]++; return [t - t0, sum(run, "+")]; });
          steps[steps.length - 1][1] = sum(e.got[s], "+");
          layer.add(crop(counter(card(b, s, true), { steps, ms: steps[steps.length - 1][0] + Math.round(1500 * f) })), t0);
        }
        if (shown.length) { told.at.gather = (shown.length ? lit(0) + Math.round(240 * f) + ms : 0) / 1000; mark(end + 300 * f); }
      } else if (e.kind === "toll") {
        // the gate is carried to its new hex and comes down hard; then the good it takes passes from one player's card to the other's.
        // Only the thief and the robbed see which good it was: everyone else sees a plain crate
        const was = gate.m === T.match && gate.at >= 0 && gate.at !== e.at ? gate.at : -1, ms = Math.round(820 * f), r = () => clamp(where(e.at).r * 0.5, 16, 30);
        const from = was >= 0 ? () => where(was) : () => { const q = where(e.at); return { x: q.x, y: q.y - 160 }; };
        layer.add(fly(from, () => where(e.at), { rgb: PALE, kind: "gate", size: r(), ms }));
        queueMicrotask(() => b.hold([e.at], ms, ["gate"]));
        layer.add(pulse(where, e.at, { rgb: [192, 57, 43], out: true, ms: 620 }), ms - 40);
        layer.add(pulse(where, e.at, { rgb: [192, 57, 43], out: true, ms: 760 }), ms + 120);
        focus = e.at;
        if (e.from >= 0) {
          const good = hint.sees ? hint.sees(e) : e.good, t = ms + Math.round(200 * f), long = Math.round(1100 * f), name = good >= 0 && names[good] ? ` ${names[good]}` : ` ${say("good")}`;
          layer.add(chip(card(b, e.from, true), { text: `−1${name}`, red: true, ms: 1700 }), t);
          layer.add(fly(card(b, e.from), card(b, e.seat), { rgb: good >= 0 ? tile[good] || GOLD : PALE, label: good >= 0 ? "" : "?", size: 20, ms: long, end: () => glow(e.seat) }), t);
          layer.add(chip(card(b, e.seat, true), { text: `+1${name}`, rgb: GOLD, ms: 1700 }), t + long - 60);
          told.at.steal = t / 1000;
          mark(t + long + 500);
        } else mark(ms + 400);
      } else if (e.kind === "spoil") {
        const name = names[e.good] ? ` ${names[e.good]}` : "";
        layer.add(chip(card(b, e.seat, true), { text: `−1${name}`, red: true, ms: 1100 }));
      } else if (["depot", "town", "harbour", "route"].includes(e.kind)) {
        // the piece is set down: it drops onto its hex, lands with a ring, and stands on the board from then on
        const ms = Math.round(560 * f), kind = e.kind === "harbour" ? "depot" : e.kind;
        layer.add(setDown(where, e.at, { rgb: rgbOf(e.seat), kind, ms }));
        if (e.kind !== "harbour") queueMicrotask(() => b.hold([e.at], Math.round(ms * 0.55), [e.kind]));
        if (e.kind !== "route") layer.add(build(where, e.at, { rgb: rgbOf(e.seat), ms: 700 }), Math.round(ms * 0.5));
        focus = e.at;
        mark(ms + 200);
      }
    }
    if (call) layer.add(...call);
    // points won or lost show on the score bar and the player's card
    if (hint.points) {
      const now = Array.from({ length: p.seats }, (_, s) => hint.points(p, s)), was = scored.m === T.match && scored.at.length === now.length ? scored.at : null;
      if (was) now.forEach((v, s) => {
        const d = v - was[s];
        if (!d) return;
        const text = `${d > 0 ? "+" : "−"}${Math.abs(d)} ${say(Math.abs(d) === 1 ? "point" : "points")}`, t = Math.round(420 * f);
        barTag(s, { text, down: d < 0, delay: t }); // p60: on the bar, not under it
        layer.add(chip(card(b, s, true), { text, rgb: d > 0 ? GOLD : PALE, red: d < 0, ms: 1700 }), t + 120);
        setTimeout(() => fillGlow(s), t);
      });
    }
    if (!person) follow(b, focus, T);
  },
  inch(T, events) {
    if (events.some((e) => e.kind === "age")) layer.add(sweep());
  },
};

/**
 * After a move is shown: its motion, then its sound (timed to the motion). G.key names the game; move is what was played;
 * person: the seat to move was a person's. Returns how long the board may wait before recolouring what the move took (ms).
 */
export function stir(T, key, events, move, person, speed, icons = ICONS) {
  RGB = T.RGB || RGB; ICONS = icons;
  const go = moving(T, person), told = { after: 0, at: {} };
  if (go && PLANS[key]) {
    ready();
    const b = T.board.moving;
    try { PLANS[key](T, events, move, b, (i, dx, dy) => b.place(i, dx, dy), pace(person), person, told); } catch (e) { console.warn("A moment of motion was skipped:", e); }
  }
  if (!T.demo && !T.hurry && speed === "normal") voice(key, events, move, T.match.position, go, told.at);
  if (key === "glass") {
    gate = { m: T.match, at: T.match.position.gate ?? -1 };
    const pts = T.motionHints?.points, p = T.match.position;
    if (pts) scored = { m: T.match, at: Array.from({ length: p.seats }, (_, s) => pts(p, s)) }; // kept with motion off too, so a later move shows only its own change
  }
  run = null;
  return told.after;
}

/** p60: the points each seat holds now, the count a later move's change is shown from: a game begun or opened, or a move taken back. */
export function settle(T) {
  const pts = T.motionHints?.points, p = T.match?.position;
  scored = pts && p ? { m: T.match, at: Array.from({ length: p.seats }, (_, s) => pts(p, s)) } : { m: null, at: [] };
}

/** The end: pennants fall across the winner's card, in the winners' colours. Nothing with motion reduced, or for a loss. */
export function hail(box, colours) {
  if (still() || !colours.length || !box) return;
  box.style.position = "relative"; box.style.overflow = "hidden";
  const own = createMotion(box);
  own.add({ ...pennants(colours, () => ({ x: 0, y: 0, w: box.clientWidth, h: box.clientHeight })), end: () => setTimeout(() => own.destroy(), 50) });
  box.querySelector(".arms")?.animate?.([{ transform: "scale(.6) rotate(-8deg)", opacity: 0 }, { transform: "scale(1.08)", opacity: 1, offset: 0.6 }, { transform: "none", opacity: 1 }], { duration: 620, easing: "ease-out" });
}
