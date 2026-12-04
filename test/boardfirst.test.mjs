// SPDX-License-Identifier: AGPL-3.0-or-later
// Board first (p55): on a desktop window the board has most of the screen, and the Classic panel setting gives the columns back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BOARD_FIRST, CHOICES, DEFAULTS, boardFirst, boardRoom, drawerWidth, parseSettings, roomShare } from "../site/shell.js";

test("board first is for desktop windows only, and Classic panel turns it off", () => {
  assert.equal(boardFirst(1280, 800, "board"), true);
  assert.equal(boardFirst(1440, 900, "board"), true);
  assert.equal(boardFirst(1024, 768, "board"), true);
  assert.equal(boardFirst(1023, 768, "board"), false); // a small window keeps its own layout
  assert.equal(boardFirst(1280, 599, "board"), false); // so does a short one
  assert.equal(boardFirst(390, 844, "board"), false); // a phone held upright
  assert.equal(boardFirst(844, 390, "board"), false); // and on its side
  assert.equal(boardFirst(1280, 800, "classic"), false);
});

test("the panel setting is kept, and board first is the default", () => {
  assert.equal(DEFAULTS.panel, "board");
  assert.deepEqual(CHOICES.panel.map(([k]) => k), ["board", "classic"]);
  assert.equal(parseSettings(JSON.stringify({ panel: "classic" })).panel, "classic");
  assert.equal(parseSettings(JSON.stringify({ panel: "sideways" })).panel, "board");
  assert.equal(parseSettings(null).panel, "board");
});

test("the drawer is narrow, and grows a little on a wide screen", () => {
  assert.equal(drawerWidth(1024), 272);
  assert.equal(drawerWidth(1280), 272);
  assert.equal(drawerWidth(1440), 288);
  assert.equal(drawerWidth(2560), 320);
});

test("the board is framed clear of the band, the drawer and the slim bar", () => {
  const open = boardRoom(1280, 800, { top: 60 });
  assert.deepEqual(open, { left: BOARD_FIRST.edge, right: 272 + 2 * BOARD_FIRST.edge, top: 66, bottom: BOARD_FIRST.edge });
  const shut = boardRoom(1280, 800, { top: 60, folded: true });
  assert.equal(shut.right, BOARD_FIRST.edge);
  assert.equal(shut.bottom, BOARD_FIRST.fold + 2 * BOARD_FIRST.edge); // the slim bar along the bottom is never over the board
  assert.ok(roomShare(1280, 800, shut) > roomShare(1280, 800, open)); // folding the drawer gives the board more
});

test("the board has most of a desktop window: 70 per cent or near it with the drawer open, more when folded", () => {
  // the classic columns gave it under half at 1280 by 800 (left 232, right 372, top 86, bottom 6)
  const classic = roomShare(1280, 800, { left: 232, right: 372, top: 86, bottom: 6 });
  assert.ok(classic < 0.5);
  for (const [w, h] of [[1280, 800], [1440, 900], [1920, 1080]]) {
    const open = roomShare(w, h, boardRoom(w, h, { top: 60 })), shut = roomShare(w, h, boardRoom(w, h, { top: 60, folded: true }));
    assert.ok(open >= 0.66, `${w} by ${h}, open: ${open.toFixed(3)}`);
    assert.ok(shut >= 0.78, `${w} by ${h}, folded: ${shut.toFixed(3)}`);
    assert.ok(open > classic + 0.15);
  }
  assert.ok(roomShare(1440, 900, boardRoom(1440, 900, { top: 60 })) >= 0.7);
});

test("a room is never less than nothing", () => {
  assert.equal(roomShare(100, 100, { left: 80, right: 80, top: 0, bottom: 0 }), 0);
});
