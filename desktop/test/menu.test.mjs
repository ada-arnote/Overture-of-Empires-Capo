// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests for desktop/menu.js: the app menu's template and the About box's words.
// Run with: node --test "desktop/test/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { about, LICENCE_URL, menu } from "../menu.js";
import { SOURCE_URL, VERSION } from "../../site/config.js";

const labels = (items) => items.filter((i) => i.type !== "separator").map((i) => i.label.replace("&", ""));
const all = (t) => t.flatMap((m) => m.submenu);

test("the menu: Game, View and Help, with their items", () => {
  const got = [], t = menu({ home: () => got.push("home"), about: () => got.push("about"), source: () => got.push("source"), licence: () => got.push("licence") });
  assert.deepEqual(labels(t), ["Game", "View", "Help"]);
  assert.deepEqual(labels(t[0].submenu), ["Home", "Reload", "Quit"]);
  assert.deepEqual(labels(t[1].submenu), ["Full screen", "Zoom in", "Zoom out", "Actual size"]);
  assert.deepEqual(labels(t[2].submenu), ["About Overture of Empires", "Source code", "Licence"]);
  assert.deepEqual(t[0].submenu.map((i) => i.role).filter(Boolean), ["reload", "quit"]);
  assert.deepEqual(t[1].submenu.map((i) => i.role).filter(Boolean), ["togglefullscreen", "zoomIn", "zoomOut", "resetZoom"]);
  for (const i of all(t)) if (i.click) i.click();
  assert.deepEqual(got, ["home", "about", "source", "licence"]);
});

test("developer tools only when asked for", () => {
  const on = { home() {}, about() {}, source() {}, licence() {} };
  assert.ok(!all(menu(on)).some((i) => i.role === "toggleDevTools"));
  assert.ok(!all(menu(on, { dev: false })).some((i) => /devtools/i.test(i.role || "")));
  assert.equal(all(menu(on, { dev: true })).filter((i) => i.role === "toggleDevTools").length, 1);
});

test("the About box names the app, its maker, versions, licence and source", () => {
  const a = about({ shell: "0.0.1", electron: "45.6.0", chrome: "140.0.1" });
  assert.equal(a.message, "Overture of Empires");
  for (const words of [`Version ${VERSION}`, "Desktop app 0.0.1", "Arnote Studios", "AGPL-3.0-or-later", "version 3 or later", SOURCE_URL, "Electron 45.6.0", "Chromium 140.0.1", "Credits"]) assert.ok(a.detail.includes(words), words);
  assert.deepEqual(a.buttons, ["Close", "Source code", "Credits"]);
  assert.ok(!/claude|anthropic/i.test(JSON.stringify(a)));
  assert.equal(LICENCE_URL, `${SOURCE_URL}/blob/main/LICENSE`);
  assert.match(LICENCE_URL, /^https:/);
});
