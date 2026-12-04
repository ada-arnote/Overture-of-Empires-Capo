// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests for desktop/menu.js: the app menu's template and the About box's words.
// Run with: node --test "desktop/test/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { about, keyText, LICENCE_URL, menu, shortcuts } from "../menu.js";
import { SOURCE_URL, VERSION } from "../../site/config.js";

const labels = (items) => items.filter((i) => i.type !== "separator" && i.visible !== false).map((i) => i.label.replace("&", ""));
const all = (t) => t.flatMap((m) => m.submenu);

test("the menu: Game, View and Help, with their items", () => {
  const got = [], t = menu({ home: () => got.push("home"), about: () => got.push("about"), shortcuts: () => got.push("shortcuts"), feedback: () => got.push("feedback"), testers: () => got.push("testers"), source: () => got.push("source"), licence: () => got.push("licence") });
  assert.deepEqual(labels(t), ["Game", "View", "Help"]);
  assert.deepEqual(labels(t[0].submenu), ["Home", "Reload", "Quit"]);
  assert.deepEqual(labels(t[1].submenu), ["Full screen", "Zoom in", "Zoom out", "Actual size"]);
  assert.deepEqual(labels(t[2].submenu), ["About Overture of Empires", "Keyboard shortcuts", "Tell us what happened", "For testers", "Source code", "Licence"]);
  assert.deepEqual(t[0].submenu.map((i) => i.role).filter(Boolean), ["reload", "quit"]);
  assert.deepEqual(t[1].submenu.map((i) => i.role).filter(Boolean), ["togglefullscreen", "zoomIn", "zoomIn", "zoomOut", "resetZoom"]);
  for (const i of all(t)) if (i.click) i.click();
  assert.deepEqual(got, ["home", "about", "shortcuts", "feedback", "testers", "source", "licence"]);
});

test("every item has its own mnemonic in its menu, and every shortcut is written out", () => {
  for (const m of menu({}, { dev: true })) {
    const shown = m.submenu.filter((i) => i.type !== "separator" && i.visible !== false);
    const letters = shown.map((i) => (i.label.match(/&(\w)/) || [])[1]?.toLowerCase());
    assert.ok(letters.every(Boolean), `${m.label}: ${letters}`);
    assert.equal(new Set(letters).size, letters.length, `${m.label}: ${letters}`);
    for (const i of shown) if (i.role) assert.ok(i.accelerator, i.label);
  }
});

test("Zoom in: Ctrl+Plus shown, and a hidden twin on Ctrl+= for layouts where Plus needs Shift", () => {
  const zoom = menu({})[1].submenu.filter((i) => i.role === "zoomIn");
  assert.deepEqual(zoom.map((i) => [i.accelerator, i.visible !== false]), [["CommandOrControl+Plus", true], ["CommandOrControl+=", false]]);
  assert.equal(zoom[1].acceleratorWorksWhenHidden, true);
});

test("the Keyboard shortcuts box lists the menu's own shortcuts", () => {
  const s = shortcuts(menu({}), "win32");
  assert.equal(s.title, "Keyboard shortcuts");
  for (const line of ["Home: Alt+Home", "Reload: Ctrl+R", "Quit: Ctrl+Q", "Full screen: F11", "Zoom in: Ctrl+Plus or Ctrl+=", "Zoom out: Ctrl+-", "Actual size: Ctrl+0", "Alt opens the menu", "Alt+F4"]) assert.ok(s.detail.includes(line), line);
  assert.ok(!s.detail.includes("Developer tools"));
  assert.ok(shortcuts(menu({}, { dev: true }), "win32").detail.includes("Developer tools: Ctrl+Shift+I"));
  assert.equal(keyText("CommandOrControl+=", "darwin"), "Cmd+=");
  assert.deepEqual(s.buttons, ["Close"]);
});

test("developer tools only when asked for", () => {
  const on = { home() {}, about() {}, source() {}, licence() {} };
  assert.ok(!all(menu(on)).some((i) => i.role === "toggleDevTools"));
  assert.ok(!all(menu(on, { dev: false })).some((i) => /devtools/i.test(i.role || "")));
  assert.equal(all(menu(on, { dev: true })).filter((i) => i.role === "toggleDevTools").length, 1);
});

test("the About box leads with the app, its version, maker, licence and source; the shell's numbers are one Details line at the end", () => {
  const a = about({ shell: "0.0.1", electron: "45.6.0", chrome: "140.0.1" });
  assert.equal(a.message, "Overture of Empires");
  for (const words of [`Version ${VERSION}`, "Arnote Studios", "GNU Affero General Public License", "version 3 or later", SOURCE_URL, "Credits"]) assert.ok(a.detail.includes(words), words);
  const lines = a.detail.split("\n").filter(Boolean);
  assert.equal(lines[0], `Version ${VERSION}.`);
  assert.equal(lines[1], "Made by Arnote Studios.");
  assert.match(lines[2], /^This program is free software/);
  assert.equal(lines[3], `Source code: ${SOURCE_URL}`);
  assert.equal(lines.at(-1), "Details: desktop app 0.0.1, Electron 45.6.0, Chromium 140.0.1.");
  assert.equal(lines.filter((l) => /Electron|Chromium/.test(l)).length, 1, "Electron and Chromium only in Details");
  assert.deepEqual(a.buttons, ["Close", "Source code", "Credits"]);
  // The update check's words, and an Install update button only when a version is ready.
  const off = about({}, { off: true, available: false, why: "Updates are off. No update address is set." });
  assert.ok(off.detail.includes("\n\nUpdates are off. No update address is set.\n\nDetails: "), "the update's words, then Details");
  assert.deepEqual(off.buttons, ["Close", "Source code", "Credits"]);
  const ready = about({}, { available: true, version: "1.2.0", why: "Version 1.2.0 is ready to install." });
  assert.deepEqual(ready.buttons, ["Close", "Source code", "Credits", "Install update"]);
  assert.ok(!/claude|anthropic/i.test(JSON.stringify(a)));
  assert.equal(LICENCE_URL, `${SOURCE_URL}/blob/main/LICENSE`);
  assert.match(LICENCE_URL, /^https:/);
});
