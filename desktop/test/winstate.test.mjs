// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests for desktop/winstate.js: the window's size, place and maximised state, and the on-screen check.
// Run with: node --test "desktop/test/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { clean, createWinstate, DEFAULT, MIN, onScreen, restore } from "../winstate.js";

const ONE = [{ x: 0, y: 0, width: 1920, height: 1040 }]; // one screen, the taskbar below
const TWO = [...ONE, { x: 1920, y: -200, width: 2560, height: 1400 }]; // a second, larger screen to the right, set higher

test("clean keeps whole numbers and refuses damaged states", () => {
  assert.deepEqual(clean({ x: 10.4, y: 20, width: 1000, height: 700, maximized: true, extra: 1 }), { x: 10, y: 20, width: 1000, height: 700, maximized: true });
  assert.equal(clean({ x: 0, y: 0, width: 1000, height: 700, maximized: "yes" }).maximized, false);
  for (const bad of [null, [], "x", {}, { x: 0, y: 0, width: 0, height: 700 }, { x: NaN, y: 0, width: 900, height: 700 }, { x: 0, y: "1", width: 900, height: 700 }, { x: 1e9, y: 0, width: 900, height: 700 }]) assert.equal(clean(bad), null, JSON.stringify(bad));
});

test("on screen: the title bar must be on one display, enough to grab it", () => {
  assert.equal(onScreen({ x: 100, y: 100, width: 1000, height: 700 }, ONE), true);
  assert.equal(onScreen({ x: 3000, y: 100, width: 1000, height: 700 }, ONE), false, "on a screen that is gone");
  assert.equal(onScreen({ x: 3000, y: 100, width: 1000, height: 700 }, TWO), true, "on the second screen");
  assert.equal(onScreen({ x: 1880, y: 100, width: 1000, height: 700 }, ONE), false, "only 40 pixels of it on the screen");
  assert.equal(onScreen({ x: 1850, y: 100, width: 1000, height: 700 }, ONE), true, "70 pixels: enough to grab");
  assert.equal(onScreen({ x: 100, y: -600, width: 1000, height: 700 }, ONE), false, "the title bar above the screen, though the rest shows");
  assert.equal(onScreen({ x: 100, y: 1030, width: 1000, height: 700 }, ONE), false, "the title bar under the taskbar");
  assert.equal(onScreen({ x: 2000, y: -150, width: 1000, height: 700 }, TWO), true, "a screen set higher than the first");
  assert.equal(onScreen({ x: 100, y: 100, width: 1000, height: 700 }, []), false, "no displays");
  assert.equal(onScreen(null, ONE), false);
});

test("restore keeps the place only on a connected display, and the size where it fits", () => {
  const saved = { x: 3000, y: 50, width: 1600, height: 1000, maximized: false };
  assert.deepEqual(restore(saved, TWO), { x: 3000, y: 50, width: 1600, height: 1000, maximized: false });
  assert.deepEqual(restore(saved, ONE), { width: 1600, height: 1000, maximized: false }, "the screen is gone: centred, same size");
  assert.deepEqual(restore({ ...saved, x: 10, width: 3000, height: 2000, maximized: true }, ONE), { x: 10, y: 50, width: 1920, height: 1040, maximized: true }, "too big: cut to the screen");
  assert.deepEqual(restore({ x: 10, y: 10, width: 300, height: 200 }, ONE), { x: 10, y: 10, width: MIN.width, height: MIN.height, maximized: false }, "never under the minimum");
  assert.deepEqual(restore(null, ONE), { ...DEFAULT, maximized: false });
  assert.deepEqual(restore({ x: "a" }, ONE), { ...DEFAULT, maximized: false });
});

test("the state is written whole to window.json and read back; a damaged file reads as none", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "oe-win-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const w = createWinstate(root);
  assert.equal(await w.load(), null, "nothing saved yet");
  await w.save({ x: 5, y: 6, width: 1200, height: 800, maximized: true });
  assert.deepEqual(JSON.parse(await readFile(w.file, "utf8")), { x: 5, y: 6, width: 1200, height: 800, maximized: true });
  assert.deepEqual(await w.load(), { x: 5, y: 6, width: 1200, height: 800, maximized: true });
  await Promise.all([w.save({ x: 1, y: 1, width: 900, height: 700 }), w.save({ x: 2, y: 2, width: 901, height: 701 })]);
  assert.equal((await w.load()).width, 901, "writes go in order");
  await w.save({ x: "bad" });
  assert.equal((await w.load()).width, 901, "a bad state is not written");
  assert.deepEqual((await readdir(root)).filter((f) => f.endsWith(".tmp")), [], "no temp files left");
  await writeFile(w.file, "{ not json");
  assert.equal(await w.load(), null);
  assert.throws(() => createWinstate("relative"), /absolute/);
});

test("settle: a size or place a few pixels off what was asked (rounding on a scaled display) saves as asked", async () => {
  const { settle, SLACK } = await import("../winstate.js");
  const asked = { x: 230, y: 170, width: 1113, height: 778, maximized: false };
  assert.deepEqual(settle(asked, { x: 230, y: 170, width: 1119, height: 783, maximized: false }), asked, "no creep from run to run");
  assert.deepEqual(settle(asked, { x: 231, y: 170, width: 1114, height: 779, maximized: true }), { ...asked, maximized: true });
  assert.deepEqual(settle(asked, { x: 230, y: 170, width: 1113 + SLACK + 1, height: 778, maximized: false }), { x: 230, y: 170, width: 1113 + SLACK + 1, height: 778, maximized: false }, "a real resize is kept");
  assert.deepEqual(settle(asked, { x: 600, y: 170, width: 1119, height: 783, maximized: false }), { x: 600, y: 170, width: 1119, height: 783, maximized: false }, "a real move is kept");
  assert.deepEqual(settle({ width: 1440, height: 900, maximized: false }, { x: 816, y: 414, width: 1447, height: 907, maximized: false }), { x: 816, y: 414, width: 1440, height: 900, maximized: false }, "centred: the place it got, the size asked");
  assert.equal(settle(asked, { x: "a" }), null);
  assert.deepEqual(settle(null, { x: 1, y: 2, width: 900, height: 700 }), { x: 1, y: 2, width: 900, height: 700, maximized: false });
});

test("steady: full screen never saves as the window's own size, and keeps it maximised", async () => {
  const { steady } = await import("../winstate.js");
  const tiled = { x: 1038, y: 1178, width: 1030, height: 545, maximized: false };
  assert.deepEqual(steady(null, { ...tiled, fullScreen: false }), tiled, "outside full screen: as it is");
  const max = { ...tiled, maximized: true };
  // Maximised, then F11: Windows says normal bounds are the screen and maximised is false.
  assert.deepEqual(steady(max, { x: 0, y: 0, width: 3072, height: 1728, maximized: false, fullScreen: true }), max, "in full screen: the last state kept");
  assert.deepEqual(steady(max, { ...max, fullScreen: false }), max, "back out: as it is");
  assert.equal(steady(null, { x: 0, y: 0, width: 3072, height: 1728, fullScreen: true }), null, "nothing kept yet: nothing to save");
  assert.deepEqual(steady(tiled, { x: "bad", fullScreen: false }), tiled, "a bad reading keeps the last");
  assert.deepEqual(steady(tiled, null), tiled);
});
