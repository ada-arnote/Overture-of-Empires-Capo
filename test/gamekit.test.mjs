// SPDX-License-Identifier: AGPL-3.0-or-later
import test from "node:test";
import assert from "node:assert/strict";
import { aboutLines, tipSpot } from "../site/gamekit.js";
import { barHeight, wantsTitle } from "../site/titlescreen.js";

test("a tooltip sits above its target, below when there is no room, and stays in the window", () => {
  const above = tipSpot({ left: 400, top: 300, width: 40, bottom: 330 }, 100, 30, 1000, 800);
  assert.equal(above.y, 300 - 30 - 10);
  const under = tipSpot({ left: 400, top: 5, width: 40, bottom: 35 }, 100, 30, 1000, 800);
  assert.equal(under.y, 45);
  assert.equal(tipSpot({ left: 0, top: 300, width: 10, bottom: 320 }, 100, 30, 1000, 800).x, 6);
});

test("About carries the licence and no warranty line", () => {
  const a = aboutLines("Concerto of Conquest");
  assert.equal(a.title, "Concerto of Conquest");
  assert.match(a.licence, /Affero/);
  assert.match(a.licence, /no warranty/);
});

test("the title shows once per launch, and never over a game that is reopening", () => {
  const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  assert.equal(wantsTitle(store, ""), true);
  assert.equal(wantsTitle(store, "#play=banners"), false);
  store.setItem("capo-title-seen", "1");
  assert.equal(wantsTitle(store, ""), false);
});

test("the window bar is zero unless the window draws its own", () => {
  assert.equal(barHeight({}), 0);
  assert.equal(barHeight({ windowControlsOverlay: { visible: false } }), 0);
  assert.equal(barHeight({ windowControlsOverlay: { visible: true, getTitlebarAreaRect: () => ({ height: 36 }) } }), 36);
});
