// SPDX-License-Identifier: AGPL-3.0-or-later
// Overture of Empires, desktop shell: the app menu, and the words of the plain About and Keyboard shortcuts boxes.
// Plain Node, no Electron: menu() gives the template that main.js hands to Menu.buildFromTemplate. Help opens the app's own
// page for About and the keys (site/about.html, in a window of its own); about() and shortcuts() are the system boxes'
// words, for a served copy without that page. The source address and the game's version are the website's own (site/config.js).
import { SOURCE_URL, VERSION } from "../site/config.js";

export const NAME = "Overture of Empires";
export const MAKER = "Arnote Studios";
export const LICENCE_URL = `${SOURCE_URL}/blob/main/LICENSE`;

/**
 * The menu template. on: { home, about, shortcuts, feedback, testers, source, licence }, each a function of no arguments.
 * feedback and testers open Home's Settings at Tell us what happened and For testers (site/kit.js).
 * dev: true adds the developer tools (OVERTURE_DEV=1 only). Roles are Electron's own: they act on the focused window.
 * Every item has a mnemonic (&) and every shortcut is written out, so the Keyboard shortcuts box can list them.
 */
export function menu(on, { dev = false } = {}) {
  return [
    { label: "&Game", submenu: [
      { label: "&Home", accelerator: "Alt+Home", click: () => on.home() },
      { label: "&Reload", role: "reload", accelerator: "CommandOrControl+R" },
      { type: "separator" },
      { label: "&Quit", role: "quit", accelerator: "CommandOrControl+Q" },
    ] },
    { label: "&View", submenu: [
      { label: "&Full screen", role: "togglefullscreen", accelerator: "F11" },
      { type: "separator" },
      { label: "Zoom &in", role: "zoomIn", accelerator: "CommandOrControl+Plus" },
      // Plus needs Shift on many layouts: the same item, hidden, so Ctrl+= zooms in too.
      { label: "Zoom in", role: "zoomIn", accelerator: "CommandOrControl+=", visible: false, acceleratorWorksWhenHidden: true },
      { label: "Zoom &out", role: "zoomOut", accelerator: "CommandOrControl+-" },
      { label: "&Actual size", role: "resetZoom", accelerator: "CommandOrControl+0" },
      ...(dev ? [{ type: "separator" }, { label: "&Developer tools", role: "toggleDevTools", accelerator: "CommandOrControl+Shift+I" }] : []),
    ] },
    { label: "&Help", submenu: [
      { label: `&About ${NAME}`, click: () => on.about() },
      { label: "&Keyboard shortcuts", click: () => on.shortcuts() },
      { type: "separator" },
      { label: "&Tell us what happened", click: () => on.feedback() },
      { label: "&For testers", click: () => on.testers() },
      { type: "separator" },
      { label: "&Source code", click: () => on.source() },
      { label: "&Licence", click: () => on.licence() },
    ] },
  ];
}

/** A shortcut as the player reads it: "CommandOrControl+Plus" is "Ctrl+Plus" (Cmd on a Mac). */
export function keyText(accelerator, platform = process.platform) {
  return accelerator.split("+").map((k) => (k === "CommandOrControl" ? (platform === "darwin" ? "Cmd" : "Ctrl") : k)).join("+");
}

/** The Keyboard shortcuts box's words, from the menu template itself, so the list cannot drift from the menu. */
export function shortcuts(template, platform = process.platform) {
  const lines = [];
  for (const m of template) {
    for (const i of m.submenu) {
      if (i.type === "separator" || !i.accelerator) continue;
      const name = i.label.replace("&", ""), keys = keyText(i.accelerator, platform);
      const same = lines.find((l) => l.name === name);
      if (same) same.keys.push(keys); else lines.push({ name, keys: [keys] });
    }
  }
  return {
    title: "Keyboard shortcuts",
    message: "Keyboard shortcuts",
    detail: [
      ...lines.map((l) => `${l.name}: ${l.keys.join(" or ")}`),
      "",
      "Alt opens the menu. Alt and an underlined letter picks an item.",
      ...(platform === "darwin" ? [] : ["Alt+F4 closes the window."]),
    ].join("\n"),
    buttons: ["Close"],
  };
}

/**
 * The About box's words. v: { shell (the app's version), electron, chrome }.
 * update (optional): the update check's status (updates.js). Its words are shown; when a version is ready,
 * an Install update button is added (the fourth, index 3).
 */
export function about(v = {}, update = null) {
  return {
    title: `About ${NAME}`,
    message: NAME,
    detail: [
      `Version ${VERSION}.`,
      `Made by ${MAKER}.`,
      "",
      "This program is free software under the GNU Affero General Public License, version 3 or later. You may share and change it under those terms. It comes with no warranty.",
      "",
      `Source code: ${SOURCE_URL}`,
      "Credits for the type, icons, maps and models are on the front page, under Credits.",
      ...(update?.why ? ["", update.why] : []),
      "",
      `Details: desktop app ${v.shell || "?"}, Electron ${v.electron || "?"}, Chromium ${v.chrome || "?"}.`,
    ].join("\n"),
    buttons: ["Close", "Source code", "Credits", ...(update?.available ? ["Install update"] : [])],
  };
}
