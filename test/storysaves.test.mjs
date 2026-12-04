// SPDX-License-Identifier: AGPL-3.0-or-later
// beta-1 review B1: nothing replaces Capo's game in progress without asking. The web's list of saved games (site/storysaves.js),
// and the one guard every way into a new game goes through (site/game.js replaceKept), read from the page's source.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MOST, SAVES_KEY, addSave, listSaves, readSave, removeSave } from "../site/storysaves.js";
import { CARRY } from "../site/carry.js";

const store = (room = Infinity) => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { if (String(v).length > room) throw new Error("full"); m.set(k, String(v)); }, removeItem: (k) => m.delete(k) }; };
const game = (seed, turn = 3) => ({ seed, turn, player: "POL", date: "2027-03-01", log: [] });

test("saved games: added, listed newest first, read back whole, removed", () => {
  const s = store();
  assert.deepEqual(listSaves(s), []);
  assert.deepEqual(addSave(s, game("a"), "Poland, turn 3", 1), { ok: true, why: "" });
  assert.equal(addSave(s, game("b", 9), "Chile, turn 9", 2).ok, true);
  assert.deepEqual(listSaves(s).map((x) => x.label), ["Chile, turn 9", "Poland, turn 3"]);
  assert.deepEqual(readSave(s, "a-3"), game("a"));
  assert.equal(addSave(s, game("a"), "Poland, turn 3, again", 3).ok, true, "the same game at the same turn is saved once");
  assert.equal(listSaves(s).length, 2);
  removeSave(s, "a-3");
  assert.deepEqual(listSaves(s).map((x) => x.id), ["b-9"]);
  removeSave(s, "b-9");
  assert.equal(s.getItem(SAVES_KEY), null, "an empty list leaves nothing behind");
});

test("saved games: never dropped to make room; a full list or a full browser says so in plain words", () => {
  const s = store();
  for (let i = 0; i < MOST; i++) assert.equal(addSave(s, game(`g${i}`), `Game ${i}`, i).ok, true);
  const full = addSave(s, game("late"), "Late", 99);
  assert.equal(full.ok, false);
  assert.match(full.why, /full/);
  assert.equal(listSaves(s).length, MOST, "nothing was dropped");
  const tight = store(10), r = addSave(tight, game("x"), "X");
  assert.deepEqual(r, { ok: false, why: "This browser has no room for another saved game." });
  assert.deepEqual(listSaves(null), [], "no storage reads as an empty list");
  assert.equal(addSave(null, game("x"), "X").ok, false);
  const junk = store(); junk.setItem(SAVES_KEY, "{{");
  assert.deepEqual(listSaves(junk), []);
});

test("saved games go in the export for the desktop app", () => {
  assert.ok(CARRY.has(SAVES_KEY));
  assert.equal(CARRY.get(SAVES_KEY).what, "keep");
});

test("one guard: every way a new game takes the kept game's place asks first, in the page, with the offer to save it", () => {
  const src = readFileSync(new URL("../site/game.js", import.meta.url), "utf8");
  const body = (name) => { const i = src.indexOf(`function ${name}(`); assert.ok(i >= 0, name); return src.slice(i, src.indexOf("\n}\n", i)); };
  assert.doesNotMatch(src, /\bconfirm\(/, "never the browser's confirm box");
  // only claim() and the guarded save take the slot; every new game is made inside replaceKept's go
  assert.match(body("begin"), /replaceKept\("A new game", beginNow\)/);
  assert.match(body("beginNow"), /claim\(\)/);
  assert.match(body("takeStory"), /replaceKept\(/);
  assert.match(body("take"), /replaceKept\(/);
  assert.match(src, /wayIn\("story", \{ open: \(raw\) => take\(raw/);
  // a save of a game with another seed than the one kept is held back and asked about
  assert.match(src, /if \(state && holding && state\.seed !== holding\) return replaceKept\(/);
  const guard = body("replaceKept");
  for (const words of ["Save it, then go on", "Go on without saving", "Not now", "dialog"]) assert.ok(guard.includes(words), words);
  // a new game's state is only ever set inside a guarded path: begin, a story, a save, a branch of the same game, a take-back
  const sets = [...src.matchAll(/\bstate = (?!null|restore\(|g;|good;|s;|markTurn\(\{ \.\.\.g)([^;]+)/g)].map((m) => m[1]);
  assert.deepEqual(sets.map((x) => x.slice(0, 13)), ["newWorldGame("], "the only fresh game is begun in beginNow");
});
