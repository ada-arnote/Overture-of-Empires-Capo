// SPDX-License-Identifier: AGPL-3.0-or-later
// The look in every game (ruling 166, docs/plans/unified-ui.md 3.1, option A1): the token map. In the desktop app a game's
// page takes the launcher's kept look: its eleven colours, its type and its shape, and the player's density, corners and
// text size (ruling 167 point 5), mapped onto the role names every game page draws from (site/table.css). A look draws the
// bars, menus, panels, dialogs, sheets and paper; it never draws a board, a seat colour, a rule, a save, a link or a replay.
// One switch, off by default, lets the table's cloth and rule take the look's ground and line (ruling 166 point 2).
// On the website nothing here runs: there is no kept look, and the page keeps its one look (ruling 164 point 10).
//
// The --text clash: a look's own properties (site/looks.js properties()) set --text to a font family, and the games use
// --text for the colour of text. applyLook is therefore never called on a game page; this map sets the games' names only,
// and the look's faces go to --display, --serif and --sans.
//
// Entry points:
//   startTableLook({ bridge, skin }) - a game page's one call (site/table.js): paints the kept look, repaints on a change,
//     and answers a controller. In a frame of the app's own launcher it also takes the launcher's { type: "look", record }
//     message (the stage's "look", unified-ui.md 4, B1).
//   paintTable(record, root, sys)    - paints one record onto an element and answers what was drawn; nothing is kept.
//   paintClearSheet(el, state, sys) - a game's Settings sheet in Clear on the page's ground (guard 7); unpaintClearSheet(el).
//   tableLook(record, sys)           - the record resolved and mended, with the guards run: no page needed.
//   tableProperties(state)           - the custom properties for that state.
//   seatRing(rgb, state)             - whether a seat's colour needs a ring in ink on the chrome (guard 3).
import { RADIUS_PX, canKeep, check, fixAll, hsl, needOf, normalise, presetRecord, ratio, readLook, resolve, system, unhsl } from "./looks.js";
import { clothOver } from "../src/map/style.js";

const rgbOf = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const hexOf = (a) => "#" + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
/** a toward b by k (0 to 1), as one six-digit colour. */
const mix = (a, b, k) => { const x = rgbOf(a), y = rgbOf(b); return hexOf(x.map((v, i) => v + (y[i] - v) * k)); };
const alpha = (h, a) => `rgba(${rgbOf(h).join(", ")}, ${a})`;

/** How solid the panels over the board are under a look (guard 2): the surface at 94 per cent. */
export const LACQUER = 0.94;
/** The pairs drawn on a panel over the board, and the bar each needs. */
const ON_PANEL = Object.freeze([["ink", 4.5], ["muted", 4.5], ["accent", 4.5], ["focus", 3]]);
/** The panel as it shows over the darkest and the lightest board: the surface at 94 per cent over black and over white. */
export const panelOver = (t) => [mix("#000000", t.surface, LACQUER), mix("#ffffff", t.surface, LACQUER)];
/** Guard 2 (unified-ui.md 3.6): every pair on a panel over the board passes over black and over white alike; a colour that
 *  fails is pushed away from the worse of the two, keeping its hue. Answers new tokens. */
export function guardPanels(tokens, { hc = false } = {}) {
  const t = { ...tokens };
  const worst = (k) => panelOver(t).reduce((a, b) => (ratio(t[k], a) <= ratio(t[k], b) ? a : b));
  for (const [k, bar] of ON_PANEL) {
    const need = needOf(bar, hc);
    // the text keeps its side of the surface (darker or lighter) and steps away from it, keeping its hue; once it has no
    // room left, the surface steps the other way too
    const dark = hsl(t[k])[2] < hsl(t.surface)[2], d = dark ? -0.01 : 0.01;
    for (let i = 0; i < 202 && ratio(t[k], worst(k)) < need; i++) {
      const [H, S, l] = hsl(t[k]), m = Math.max(0, Math.min(1, l + d));
      if (m !== l) { t[k] = unhsl(H, S, m); continue; }
      const [h2, s2, l2] = hsl(t.surface);
      t.surface = unhsl(h2, s2, Math.max(0, Math.min(1, l2 - d)));
    }
  }
  return t;
}
/** Every pair on a panel over the board: [{ a, over, ratio, need, ok }], over "black" or "white". */
export function checkPanels(tokens, { hc = false } = {}) {
  const [b, w] = panelOver(tokens);
  return ON_PANEL.flatMap(([a, bar]) => [["black", b], ["white", w]].map(([over, bg]) => { const r = ratio(tokens[a], bg), need = needOf(bar, hc); return { a, over, ratio: r, need, ok: r >= need }; }));
}

/** Guard 3 (unified-ui.md 3.6): a seat's colour on the chrome is a mark, read at 3 to 1 against the surface and the raised
 *  ground. A seat that falls short gets a ring in ink (table.css .ring); the seat's own colour never changes. rgb: [r, g, b];
 *  state: what tableLook() answered. Never under forced colours, where the system's colours hold. */
export const SEAT_NEED = 3;
export function seatRing(rgb, state) {
  if (!state?.tokens || state.forced || !Array.isArray(rgb)) return false;
  const h = hexOf(rgb);
  return ratio(h, state.tokens.surface) < SEAT_NEED || ratio(h, state.tokens.raised) < SEAT_NEED;
}

/** A record as a game draws it (guards 1, 2, 4 and 5 of unified-ui.md 3.6): resolve() for the system's light, contrast and
 *  motion; then, if any of the seventeen pairs fails, the mended copy (fixAll), so what a game draws always passes; then
 *  the panels over the board. The paper surfaces take the look's other ground (Dim counts as dark), itself a measured set.
 *  Answers resolve()'s answer with tokens, paper, dark, scale and mended (the pairs that failed before the mend). */
export function tableLook(record, sys = {}) {
  const r = resolve(record, sys), hc = r.hc;
  const mended = check(r.tokens, { hc }).filter((p) => !p.ok).map((p) => `${p.a} on ${p.b}`);
  let tokens = mended.length ? fixAll(r.tokens, { hc }) : { ...r.tokens };
  for (let n = 0; n < 3; n++) { // the panel guard only moves text away from the surface; the fix runs again if it moved one too far
    tokens = guardPanels(tokens, { hc });
    if (check(tokens, { hc }).every((p) => p.ok)) break;
    tokens = fixAll(tokens, { hc });
  }
  const dark = r.ground !== "light";
  let paper = { ...(dark ? r.look.light : r.look.dark) };
  if (hc || check(paper).some((p) => !p.ok)) paper = fixAll(paper, { hc });
  const scale = +(((r.scale || 100) * (r.look.size || 100)) / 10000).toFixed(4);
  return { ...r, tokens, paper, dark, scale, mended };
}

/** The radius of the look, or of the player's corners, in pixels. */
const radiusOf = (s) => (s.radius && s.radius !== "look" ? RADIUS_PX[s.radius] : s.look.r);
/** The custom properties a game page takes from a state of tableLook(): the colour roles of site/table.css (unified-ui.md
 *  3.1), the type, the shape, the row height of the density, and the motion. Under forced colours the colours stand down
 *  and the system's hold. Never a board's, a seat's or a hand's own size. */
export function tableProperties(s) {
  const t = s.tokens, p = s.paper, L = s.look, out = {};
  if (!s.forced) {
    const plate = mix(t.ground, s.dark ? "#000000" : t.ink, 0.2);
    Object.assign(out, {
      "--ground": t.ground, "--ground-2": t.raised, "--slate": t.raised, "--lacquer": alpha(t.surface, LACQUER), "--plate": plate, "--shade": rgbOf(plate).join(", "),
      "--text": t.ink, "--text-2": t.muted, "--text-3": t.muted,
      "--edge": alpha(t.muted, 0.6), "--edge-soft": t.line, "--raise": alpha(t.ink, 0.06), "--sheen": alpha(t.ink, 0.07), "--accent-wash": alpha(t.accent, 0.15),
      "--accent": t.accent, "--accent-hi": t.accent, "--accent-lo": mix(t.accent, t.muted, 0.5), "--on-accent": t.accentInk,
      "--focus": t.focus, "--halo": t.ground, "--danger": t.danger, "--danger-wash": alpha(t.danger, 0.16), "--good": t.success, "--lose": t.muted,
      // paper: the look's other ground, and its inks (the news, the coach, the cards in hand)
      "--paper": p.ground, "--paper-edge": p.line, "--paper-ink": p.ink, "--paper-soft": p.muted, "--paper-accent": p.accent, "--paper-danger": p.danger,
      "--paper-scheme": s.dark ? "light" : "dark",
    });
  }
  const r = radiusOf(s), hc = s.hc;
  Object.assign(out, {
    "--display": L.fd, "--serif": L.ft, "--sans": L.fu,
    "--r-1": `${Math.round((r * 2) / 3)}px`, "--r-2": `${r}px`, "--r-3": `${Math.round((r * 5) / 3)}px`,
    "--bw": `${hc ? Math.max(2, L.bw) : L.bw}px`, "--bs": hc ? "solid" : L.bs,
    // density: list rows and row buttons only (ruling 167 point 7); never the board, never a hand of cards
    "--row": s.density === "compact" ? "34px" : "44px",
  });
  if (s.reduced) Object.assign(out, { "--t-1": "0s", "--t-2": "0s", "--t-3": "0s" }); // the chrome's fades; the board keeps the game's own motion setting
  return out;
}

const SET = new WeakMap(); // per element: the properties painted there, so a later paint (or forced colours) can take them back
/** Paints a record onto an element (the page's root by default) through the CSS object model. Marks the root with
 *  data-tablelook (the look's key), data-ground (light or dark) and data-density, which the scoped rules of table.css
 *  read. Answers the state of tableLook(). */
export function paintTable(record, root = globalThis.document?.documentElement, sys = system(root?.ownerDocument?.defaultView || globalThis)) {
  const s = tableLook(record, sys);
  if (!root?.style) return s;
  const props = tableProperties(s), was = SET.get(root) || new Set();
  for (const k of was) if (!(k in props)) root.style.removeProperty(k);
  for (const [k, v] of Object.entries(props)) root.style.setProperty(k, v);
  SET.set(root, new Set(Object.keys(props)));
  if (s.forced) root.style.removeProperty("color-scheme"); else root.style.setProperty("color-scheme", s.dark ? "dark" : "light");
  Object.assign(root.dataset, { tablelook: s.look.key, ground: s.dark ? "dark" : "light", density: s.density });
  if (s.forced) delete root.dataset.tablelook; // the scoped rules stand down with the colours
  return s;
}
/** Takes a look off an element again: as the website draws it. */
export function unpaintTable(root = globalThis.document?.documentElement) {
  if (!root?.style) return;
  for (const k of SET.get(root) || []) root.style.removeProperty(k);
  SET.delete(root);
  root.style.removeProperty("color-scheme");
  for (const k of ["tablelook", "ground", "density"]) delete root.dataset[k];
}

/* ---- Settings stays readable (unified-ui.md 3.6 guard 7) ---- */
/** Paints an element (a game's Settings sheet) in Clear on the ground the page wears, through the CSS object model, so the
 *  way back is never lost under a hard-to-read theme. Only that element takes the tokens; the page keeps the look. Under
 *  forced colours the system's hold. state: what tableLook() answered for the page. Answers the Clear state, or null. */
export function paintClearSheet(el, state, sys = {}) {
  if (!el?.style || !state || state.forced) { unpaintTable(el); return null; }
  return paintTable(presetRecord("clear", state.dark ? "dark" : "light", { highContrast: !!state.hc }), el, { ...sys, dark: !!state.dark, hc: !!state.hc, forced: false });
}
/** Takes the Clear tokens off a sheet again. */
export const unpaintClearSheet = unpaintTable;

/* ---- Table cloth follows the look (ruling 166 point 2), off by default ---- */
/** Where the switch is kept: this app's storage, shared by the launcher and every game, as the board style is. */
export const CLOTH_KEY = "capo-cloth";
/** The switch's two words: the board style's own cloth (the default), or the look's ground and line. */
export const CLOTHS = Object.freeze([["style", "The board style's"], ["look", "Follows the look"]]);
const storeOf = (host) => { try { return host.localStorage || null; } catch { return null; } };
export const clothChosen = (host = globalThis) => { try { return storeOf(host)?.getItem(CLOTH_KEY) === "look" ? "look" : "style"; } catch { return "style"; } };
/** The cloth and rule a state gives the table, as [r, g, b]: its ground and its line. */
export const clothOf = (s) => ({ baize: rgbOf(s.tokens.ground), rule: rgbOf(s.tokens.line) });

/** A game page's one call. In the desktop app (a bridge that keeps settings) the kept look is painted at once, and again
 *  when the system's light, contrast or motion changes, when Look and layout says so (an "overture-look" event), or when
 *  the launcher that frames this page sends { type: "look", record }. On the website it paints nothing. skin: whether the
 *  worn words and look are the project's own; under a test skin the cloth switch is ignored (unified-ui.md 11, guard 1).
 *  Answers a controller:
 *    active    - a look is painted
 *    state     - what tableLook() answered, or null
 *    scale     - the look's text size as a factor (1 on the website), for the chrome's zoom
 *    cloth     - the switch's word; setCloth(word) keeps it and applies it
 *    clothWorn - "" while the board wears its style's own cloth, else the look's ground and line as one word
 *    recloth() - weighs the cloth again (after the worn skin changes) and tells the listeners
 *    on(fn)    - fn(state) after every paint and every cloth change; answers a function that stops it
 *    ready     - a promise of the controller once the kept look has been read */
export function startTableLook({ host = globalThis, bridge = host.bridge, skin = () => true } = {}) {
  const doc = host.document, root = doc?.documentElement, heard = new Set();
  let record = null;
  const c = {
    active: false, state: null, scale: 1, clothWorn: "",
    get cloth() { return clothChosen(host); },
    setCloth(word) { try { const st = storeOf(host); if (word === "look") st?.setItem(CLOTH_KEY, "look"); else st?.removeItem(CLOTH_KEY); } catch { /* kept for this page only */ } dress(); tell(); },
    on(fn) { heard.add(fn); return () => heard.delete(fn); },
    recloth() { dress(); tell(); },
    ready: null,
  };
  const tell = () => { for (const fn of heard) try { fn(c.state); } catch { /* one listener's fault stays its own */ } };
  // the cloth: the look's ground and line while the switch is on, a look is painted, and the project's own skin is worn
  const dress = () => {
    const on = c.active && !c.state?.forced && clothChosen(host) === "look" && skin();
    clothOver(on ? clothOf(c.state) : null);
    c.clothWorn = on ? `${c.state.tokens.ground}${c.state.tokens.line}` : "";
  };
  const paint = () => {
    if (!record) return;
    c.state = paintTable(record, root, system(host));
    c.active = true; // under forced colours the colours stand down, but the type and shape are still the look's
    c.scale = c.state.scale;
    dress();
    tell();
  };
  const take = (d) => { const n = normalise(d); if (!n.ok) return false; record = n.record; paint(); return true; };
  const inApp = canKeep(bridge);
  let framed = false;
  try { framed = host.parent && host.parent !== host && host.parent.location.origin === host.location.origin; } catch { framed = false; }
  if (!inApp && !framed) { c.ready = Promise.resolve(c); return c; } // the website: nothing changes
  for (const q of ["(prefers-color-scheme: dark)", "(prefers-contrast: more)", "(prefers-reduced-motion: reduce)", "(forced-colors: active)"]) {
    try { host.matchMedia?.(q).addEventListener("change", paint); } catch { /* an old engine: the look stands as painted */ }
  }
  host.addEventListener?.("overture-look", (e) => take(e.detail));
  // the stage (unified-ui.md 4, B1): the launcher that frames this page, and only it, may send the look it now wears
  if (framed) host.addEventListener?.("message", (e) => { if (e.source === host.parent && e.origin === host.location.origin && e.data?.type === "look") take(e.data.record); });
  c.ready = inApp ? readLook(bridge).then(({ record: r }) => { if (!record) take(r); return c; }, () => c) : Promise.resolve(c);
  return c;
}
