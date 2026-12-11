// SPDX-License-Identifier: AGPL-3.0-or-later
// About and Keyboard shortcuts (site/about.html): the desktop app's Help menu opens this page in a small window of its own
// over the game (desktop/main.js), so the game stays as it was. It leads with the app's name, version, maker, licence and
// source; the shell's numbers are one Details line at the end. The keys are the window's (the app menu's, desktop/menu.js)
// and each game's own, read from the games' pages (site/table.js and each game's keys()); test/about.test.mjs holds them to
// those pages. On the website the page shows the same words, without the window's keys and the update check.
import { makeBridge } from "./bridge.js";
import { SOURCE_URL, VERSION } from "./config.js";
import { guard } from "./guard.js";
import { launcherMark } from "./gameicons.js";

export const NAME = "Overture of Empires";
export const LICENCE_URL = `${SOURCE_URL}/blob/main/LICENSE`;

/** The app window's keys: the menu's own shortcuts (desktop/menu.js shortcuts()), as [keys, what they do]. Ctrl is Cmd on a Mac. */
export const WINDOW_KEYS = [
  ["Alt+Home", "Home"],
  ["Ctrl+R", "Reload"],
  ["Ctrl+Q", "Quit"],
  ["F11", "Full screen"],
  ["Ctrl+Plus or Ctrl+=", "Zoom in"],
  ["Ctrl+-", "Zoom out"],
  ["Ctrl+0", "Actual size"],
  ["Alt", "Open the menu. Alt and an underlined letter picks an item."],
  ["Alt+F4", "Close the window"],
];

/** Every table game's board, and the letter keys' switch (site/table.js). */
export const TABLE_KEYS = [
  ["Plus and minus", "Zoom the board, when it has the keyboard"],
  ["0", "Back to the opening view of the board"],
  ["Arrows", "Move the board, when it has the keyboard. In a list, choose."],
  ["Home and End", "The first and last place in a list"],
];
export const LETTERS_OFF = "Letter keys can be turned off in each game's Settings, under Letter keys. Enter and Escape still work.";

/** Each game's own keys, grouped by game, in Home's order. From each game's keys() and its own Keys line in the rules. */
export const GAME_KEYS = [
  { key: "banners", name: "Concerto of Conquest", keys: [["Tab and arrows", "Choose"], ["Enter", "Act"], ["R", "Roll once"], ["Plus and minus", "Change how many"], ["E, twice", "End the turn"], ["L", "Every roll of the game"], ["Escape", "Let go"], ["U", "Take back"]] },
  { key: "fable", name: "Shanty of the Shores", keys: [["Tab and arrows", "Choose"], ["Enter", "Act"], ["E, twice", "End the turn"], ["Escape", "Let go"], ["U", "Take back"]] },
  { key: "glass", name: "Pastorale of Plenty", keys: [["Tab and arrows", "Choose"], ["Enter", "Act"], ["T", "Trade"], ["L", "Show the rolls"], ["E, twice", "End the turn"], ["U", "Take back"]] },
  { key: "inch", name: "Rhapsody of Realms", keys: [["Tab and arrows", "Choose where"], ["1, 2, 3 or 4", "Choose how much, in turns"], ["Enter", "Pour"], ["W", "Wait"], ["U", "Take back"], ["1 to 0", "Choose the share, in real time"], ["Space", "Pause, in real time"], ["S", "Say your strength, land and goal, in real time"], ["F", "Find your land, in real time"]] },
  { key: "game", name: "Capo, the story game", keys: [["Escape", "Close the country card or the guide"], ["Enter", "Add an action you typed"], ["Shift+Enter", "A new line in an action"]] },
  { key: "margins", name: "Envoy Ensemble", keys: [["Tab and arrows", "Choose"], ["Enter", "Act"], ["Escape", "Let go"], ["E, twice", "Finish your talk or seal your sheet"], ["N or Right arrow", "Step on, in the reveal"], ["Left arrow", "Step back, in the reveal"]] },
  { key: "stacking", name: "Arpeggio Ascent", keys: [["Tab and arrows", "Choose"], ["Enter", "Act"], ["Escape", "Let go"], ["H", "Ask for a hint"], ["U", "Take back"]] },
  { key: "tile", name: "Masonry Melody", keys: [["Tab and arrows", "Choose"], ["R", "Turn the tile"], ["Enter", "Lay it"], ["H", "Suggest a move"], ["M", "Show the meadows, when the rules count them"]] },
  { key: "garden", name: "Floral Harmony", keys: [["Tab and arrows", "Choose"], ["Enter", "Act"], ["E, twice", "Swap, or let a free sow go"], ["H", "Ask for a hint"], ["Escape", "Let go"], ["U", "Take back"]] },
];

/** Ctrl as a Mac writes it. */
export const forMac = (keys, mac) => (mac ? keys.replace(/\bCtrl\b/g, "Cmd").replace("Alt+F4", "Cmd+W") : keys);

/** The shell's numbers, from the page's own user agent: { electron, chrome }, or null where it does not say. */
export function shellOf(ua = "") {
  return { electron: /\bElectron\/([\d.]+)/.exec(ua)?.[1] || null, chrome: /\bChrome\/([\d.]+)/.exec(ua)?.[1] || null };
}

/** The Details line at the end: the desktop app's own version and what it is built on. Empty on the website. */
export function detailsLine(app, ua) {
  const s = shellOf(ua), parts = [app && `desktop app ${app}`, s.electron && `Electron ${s.electron}`, s.chrome && `Chromium ${s.chrome}`].filter(Boolean);
  return app && parts.length ? `Details: ${parts.join(", ")}.` : "";
}

/** The update check's words for About, and whether Install update is offered. st is the shell's update status. Updates
 *  switched off by the builder (no address set) are not the player's business, so they are not shown. */
export function updateBox(st) {
  if (!st || typeof st !== "object" || typeof st.why !== "string" || st.off) return null;
  return { words: st.why, install: !!st.available };
}

const el = (doc, tag, text, cls) => { const e = doc.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
/** A list of keys: a key, then what it does. */
function keyList(doc, rows, mac) {
  const dl = el(doc, "dl", undefined, "a-keys");
  for (const [k, what] of rows) dl.append(el(doc, "dt", forMac(k, mac)), el(doc, "dd", `${what}.`.replace(/\.\.$/, ".")));
  return dl;
}

/** Fills the page. d: { app (the desktop app's version, or "" on the website), update (status or null), ua, mac, apply() };
 *  d.icons and d.layers stand in for site/gameicons.js's lists. */
export function show(doc, d) {
  const $ = (id) => doc.getElementById(id);
  $("version").textContent = `Version ${VERSION}.`;
  const src = el(doc, "a", "Read the source code"), lic = el(doc, "a", "Read the licence");
  src.href = SOURCE_URL; lic.href = LICENCE_URL;
  $("links").replaceChildren(src, lic);
  const games = $("game-keys");
  games.replaceChildren(el(doc, "h3", "Every table game"), keyList(doc, TABLE_KEYS, d.mac), el(doc, "p", LETTERS_OFF, "a-note"));
  for (const g of GAME_KEYS) games.append(el(doc, "h3", g.name), keyList(doc, g.keys, d.mac));
  if (!d.app) return;
  launcherMark(doc, $("a-mark"), "a-mark", d.icons, d.layers); // the launcher's own icon, once imported; until then nothing shows
  $("window-keys").replaceChildren(el(doc, "h3", "The window"), keyList(doc, WINDOW_KEYS, d.mac));
  $("window-keys").hidden = false;
  if ($("carry")) $("carry").hidden = false; // carry hook: in the app, the way to Home's Bring in games from the website
  $("details").textContent = detailsLine(d.app, d.ua);
  $("close").hidden = false;
  const u = updateBox(d.update);
  if (u) {
    const box = $("update");
    box.replaceChildren(el(doc, "p", u.words));
    if (u.install && d.apply) {
      const b = el(doc, "button", "Install update", "btn small");
      b.type = "button";
      b.onclick = async () => { b.disabled = true; const r = await d.apply().catch(() => null); const said = el(doc, "p", r?.why || "The update was not installed."); said.tabIndex = -1; box.replaceChildren(said); said.focus(); }; // the button goes, so the keyboard lands on what happened
      box.append(b);
    }
    box.hidden = false;
  }
}

if (globalThis.document?.getElementById("game-keys")) {
  guard();
  const mac = /Mac/.test(globalThis.navigator?.platform || ""), up = globalThis.bridge?.update;
  // Escape and Close shut this window; on the website there is no window of its own to shut, so the page stays
  const shut = () => window.close();
  makeBridge().info().catch(() => null).then(async (info) => {
    const app = info?.kind === "desktop" ? String(info.version || "?") : "";
    let update = null;
    if (app && info.can?.includes("update.status") && up?.status) { try { update = await up.status(); } catch { update = null; } }
    show(document, { app, update, ua: navigator.userAgent, mac, apply: info?.can?.includes("update.apply") && up?.apply ? () => up.apply() : null });
    if (app) {
      document.getElementById("close").onclick = shut;
      addEventListener("keydown", (e) => { if (e.key === "Escape") shut(); });
    }
    // Help, Keyboard shortcuts opens #keys; asked again while the window is open, only the hash changes
    const part = () => {
      const keys = location.hash === "#keys", head = document.getElementById(keys ? "keys-h" : "about-h");
      document.title = `${keys ? "Keyboard shortcuts" : "About"} · ${NAME}`;
      head.tabIndex = -1;
      if (keys) document.getElementById("keys").scrollIntoView(); else scrollTo(0, 0);
      head.focus({ preventScroll: true });
    };
    // on the website the browser's own jump to #keys comes at load and takes the focus away, so the heading is focused after it
    if (document.readyState === "complete") part(); else addEventListener("load", () => setTimeout(part), { once: true });
    addEventListener("hashchange", part);
  });
}
