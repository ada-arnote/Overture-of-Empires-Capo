// SPDX-License-Identifier: AGPL-3.0-or-later
// Overture of Empires, desktop shell: the app menu and the About box.
// Plain Node, no Electron: menu() gives the template that main.js hands to Menu.buildFromTemplate, and about() the
// About box's words. The source address and the game's version are the website's own (site/config.js).
import { SOURCE_URL, VERSION } from "../site/config.js";

export const NAME = "Overture of Empires";
export const MAKER = "Arnote Studios";
export const LICENCE_URL = `${SOURCE_URL}/blob/main/LICENSE`;

/**
 * The menu template. on: { home, about, source, licence }, each a function of no arguments.
 * dev: true adds the developer tools (OVERTURE_DEV=1 only). Roles are Electron's own: they act on the focused window.
 */
export function menu(on, { dev = false } = {}) {
  return [
    { label: "&Game", submenu: [
      { label: "Home", accelerator: "Alt+Home", click: () => on.home() },
      { label: "Reload", role: "reload" },
      { type: "separator" },
      { label: "Quit", role: "quit" },
    ] },
    { label: "&View", submenu: [
      { label: "Full screen", role: "togglefullscreen" },
      { type: "separator" },
      { label: "Zoom in", role: "zoomIn" },
      { label: "Zoom out", role: "zoomOut" },
      { label: "Actual size", role: "resetZoom" },
      ...(dev ? [{ type: "separator" }, { label: "Developer tools", role: "toggleDevTools" }] : []),
    ] },
    { label: "&Help", submenu: [
      { label: `About ${NAME}`, click: () => on.about() },
      { type: "separator" },
      { label: "Source code", click: () => on.source() },
      { label: "Licence", click: () => on.licence() },
    ] },
  ];
}

/** The About box's words. v: { shell (the app's version), electron, chrome }. */
export function about(v = {}) {
  return {
    title: `About ${NAME}`,
    message: NAME,
    detail: [
      `Version ${VERSION}. Desktop app ${v.shell || "?"}.`,
      `Made by ${MAKER}.`,
      "",
      "This program is free software under the GNU Affero General Public License, version 3 or later (AGPL-3.0-or-later). You may share and change it under those terms. It comes with no warranty.",
      "",
      `Source code: ${SOURCE_URL}`,
      "Credits for the type, icons, maps and models are on the home page, under Credits.",
      "",
      `Electron ${v.electron || "?"}. Chromium ${v.chrome || "?"}.`,
    ].join("\n"),
    buttons: ["Close", "Source code", "Credits"],
  };
}
