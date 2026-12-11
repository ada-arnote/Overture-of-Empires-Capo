// SPDX-License-Identifier: AGPL-3.0-or-later
// Rhapsody of Realms, a page you can read (ruling 174, phase C; folio "Fill, rim, pip"). Display only: no rule, save or bot reads this.
// The map's colours, dealt by who starts near whom (src/map/inkmap.js); its two modes, Nations and Blade, with one live pip; the
// leaderboard and the map's chips kept at the top of the move panel on a wide screen, so they never fall off the foot at 1080p;
// and on a phone, a strip with the whole page and your window on it, tapped to look elsewhere.
// Room is left at the foot of the screen for the share bar (lane p89): nothing here sits along the bottom edge.
import { MODES, bladeAt, bladeOf, dealColours, hueOf, pipsOf } from "../src/map/inkmap.js";
import { $, RGB, el, radio, toast } from "./table.js";

const MODE_KEY = "capo-inch-mode";
let mode = (() => { try { const v = localStorage.getItem(MODE_KEY); return MODES.some((m) => m.id === v) ? v : "owners"; } catch { return "owners"; } })();
/** The map's mode now: "owners" or "blade". */
export const modeNow = () => mode;

// ---- colours ----
const dealtMemo = new Map();
/** The colours of the old deal, by seat number round the wheel: kept for a game whose rules engine has no dealt starts. */
function wheel(n) {
  const mine = hueOf(RGB[0]);
  return Array.from({ length: n }, (_, s) => {
    if (s === 0) return RGB[0];
    let h = (s * 137.508) % 360;
    if (Math.min(Math.abs(h - mine), 360 - Math.abs(h - mine)) < 28) h = (h + 56) % 360;
    const l = Math.floor(s / 6) % 2 ? 0.42 : 0.58, f = (k0) => { const k = (k0 + h / 30) % 12; return Math.round(255 * (l - 0.3 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return [f(0), f(8), f(4)];
  });
}
/**
 * Every nation's colour and second mark for a position: you in your seat's colour (and a second person in theirs), the rest dealt
 * by where they start, so neighbours differ. The same game always deals the same. apart(i, j): cells between two cells.
 */
export function dealt(p, apart) {
  const n = p.troops.length, fixed = p.people ? { 0: RGB[0], 1: RGB[1] } : { 0: RGB[0] };
  if (!Array.isArray(p.starts) || p.starts.length !== n) return { rgb: wheel(n).map((c, s) => fixed[s] || c), mark: Array(n).fill(0) };
  const key = `${p.map}|${p.key}|${p.starts.join(",")}|${Object.values(fixed).flat().join(",")}`;
  if (!dealtMemo.has(key)) { if (dealtMemo.size > 8) dealtMemo.clear(); dealtMemo.set(key, dealColours(p.starts, apart, fixed)); }
  return dealtMemo.get(key);
}

// ---- the board: its mode, the pip, the marks ----
let shown = { board: null, key: "", pips: null, at: null };
/** The colours the board wears in a mode: the dealt colours, or the Blade's heat of strength for land (in twelve steps, so a small
 *  change of strength does not repaint the page). The dried page keeps its own last colour. */
export function paintOf(p, cs, extra = []) {
  if (mode !== "blade") return [...cs, ...extra];
  return [...bladeOf(p.troops, p.land).map((t) => bladeAt(Math.round(t * 12) / 12)), ...extra];
}
/**
 * Called with each position the panel shows: the board takes the mode's colours when they change, and the live pip on every cell
 * where an attack is taking land (pale: you are taking it; dark: yours is being taken). slot: a cell to the board's own number.
 */
export function mapNow(T, p, b, cs, slot, extra) {
  const B = T.board;
  if (!B?.repaint) return;
  const list = paintOf(p, cs, extra), key = `${mode}|${list.map((c) => c.join(",")).join(";")}`;
  if (shown.board !== B) shown = { board: B, key: "", pips: null, at: null };
  if (key !== shown.key) { shown.key = key; B.repaint(list); }
  if (shown.at !== p) {
    shown.at = p;
    const on = p.phase === "play" && !p.over ? pipsOf(p.attacks, p.owner, b.near, p.human, -1) : new Map(), out = new Map();
    for (const [i, v] of on) if (slot.has(i)) out.set(slot.get(i), v);
    const sig = [...out].join(";");
    if (sig !== shown.pips) { shown.pips = sig; B.pips(out); }
  }
  chips(T);
  strip(T);
  standings();
}

// ---- the chips: Nations and Blade, with a key for the Blade ----
let chipBox = null;
function chips(T) {
  if (!chipBox) {
    chipBox = el("div", undefined, "inch-map");
    chipBox.id = "inch-map";
    const row = el("div", undefined, "pick small"), key = el("p", "", "inch-key");
    row.setAttribute("role", "radiogroup"); row.setAttribute("aria-label", "The map shows");
    chipBox.append(el("span", "Map", "inch-map-h"), row, key);
    Object.assign(chipBox, { row, key });
  }
  const at = MODES.find((m) => m.id === mode);
  if (chipBox.dataset.mode !== mode) {
    chipBox.dataset.mode = mode;
    radio(chipBox.row, MODES.map((m) => ({ value: m.id, label: m.name })), mode, (v) => setMode(T, v));
    chipBox.key.textContent = mode === "blade" ? at.key : "";
    chipBox.key.hidden = mode !== "blade";
  }
}
/** Change the map's mode, keep it in this browser, and say it. */
export function setMode(T, v) {
  if (!MODES.some((m) => m.id === v) || v === mode) return;
  mode = v;
  try { localStorage.setItem(MODE_KEY, v); } catch { /* this visit only */ }
  const m = MODES.find((x) => x.id === v);
  toast(`The map shows: ${m.name}. ${m.key}`);
  if (chipBox) chipBox.dataset.mode = "";
  T.refresh();
}
/** M switches the map's mode. */
export function mapKey(T, k) {
  if (k !== "m") return false;
  setMode(T, MODES[(MODES.findIndex((x) => x.id === mode) + 1) % MODES.length].id);
  return true;
}

// ---- the leaderboard and the chips at the top of the panel on a wide screen ----
let top = null;
function standings() {
  const box = $("live"), list = $("leaders");
  if (!box || !list || !chipBox) return;
  const wide = innerWidth > 820;
  if (!top) { top = el("div", undefined, "inch-top"); top.id = "inch-top"; }
  if (wide) {
    if (top.parentNode !== box || box.firstChild !== top) box.prepend(top);
    if (chipBox.parentNode !== top) top.append(chipBox);
    if (list.parentNode !== top) top.append(list);
  } else {
    if (chipBox.parentNode !== box || box.firstChild !== chipBox) box.prepend(chipBox);
    if (list.parentNode !== box || box.lastChild !== list) box.append(list);
    top.remove();
  }
  const about = $("live-about");
  if (about) { about.tabIndex = wide ? 0 : -1; if (about.title !== about.textContent) about.title = about.textContent; } // the figures fold to two lines; the rest on hover or focus
}

// ---- the phone's strip: the whole page, your window on it ----
let strip0 = null, flatAt = 0;
function strip(T) {
  const B = T.board, v = B?.view?.(), phone = innerWidth <= 820 && !document.body.classList.contains("bf");
  if (!strip0) {
    const b = el("button", undefined, "inch-strip"), pic = document.createElement("canvas"), flat = document.createElement("canvas");
    b.type = "button"; b.id = "inch-strip"; b.hidden = true; b.append(pic);
    b.setAttribute("aria-label", "The whole page, with your window as a box. Tap to look there.");
    b.onclick = (e) => { const w = B0()?.view?.(); if (!w) return; const r = pic.getBoundingClientRect(); if (!e.detail) { B0()?.whole?.(); return; } B0()?.lookAt?.(((e.clientX - r.left) / r.width) * w.w, ((e.clientY - r.top) / r.height) * w.h); };
    document.body.append(b);
    strip0 = { b, pic, flat, T };
  }
  strip0.T = T;
  const show = phone && !!v && v.zoom > 1.01 && !T.demo && T.match?.position.live;
  strip0.b.hidden = !show;
  if (!show) return;
  const W = Math.min(150, Math.round(innerWidth * 0.36)), H = Math.max(28, Math.round((W * v.h) / v.w)), k = Math.min(2, devicePixelRatio || 1), { pic, flat } = strip0;
  if (flat.width !== W || flat.height !== H || performance.now() - flatAt > 1000) { flat.width = W; flat.height = H; B.overview(flat); flatAt = performance.now(); }
  if (pic.width !== Math.round(W * k)) { pic.width = Math.round(W * k); pic.height = Math.round(H * k); }
  pic.style.width = `${W}px`; pic.style.height = `${H}px`;
  const seats = $("seats")?.getBoundingClientRect(), bar = $("bar")?.getBoundingClientRect(), at = Math.max(seats && !$("seats").hidden ? seats.bottom : 0, bar ? bar.bottom : 0) + 8;
  strip0.b.style.top = `${Math.round(at)}px`;
  const g = pic.getContext("2d"), sx = pic.width / v.w, sy = pic.height / v.h;
  g.clearRect(0, 0, pic.width, pic.height);
  g.drawImage(flat, 0, 0, pic.width, pic.height);
  g.beginPath();
  v.room.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](Math.max(k, Math.min(pic.width - k, x * sx)), Math.max(k, Math.min(pic.height - k, y * sy))));
  g.closePath();
  g.fillStyle = "rgba(255,250,236,.18)"; g.fill();
  g.lineJoin = "round"; g.lineWidth = 2.5 * k; g.strokeStyle = "rgba(18,14,10,.9)"; g.stroke();
  g.lineWidth = 1.2 * k; g.strokeStyle = "#fbf3dc"; g.stroke();
}
const B0 = () => strip0?.T?.board;
/** A game left: the strip goes. */
export function mapLeave() { if (strip0) strip0.b.hidden = true; shown = { board: null, key: "", pips: null, at: null }; }
