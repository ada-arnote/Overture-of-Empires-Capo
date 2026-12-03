// SPDX-License-Identifier: AGPL-3.0-or-later
// needs on saves and links: readers first (ruling 161). Old files and links are unchanged byte for byte;
// new ones that carry needs open everywhere, and needs comes back to the caller for the gate.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMatch, openSave, packGame, unpackGame } from "../src/core/index.js";
import { readNeeds } from "../src/core/needs.js";
import { fable } from "../src/games/fable/rules.js";

const look = [[0, 0], [4, 1]];
function game() {
  const m = createMatch(fable, { seed: "needs", options: { seats: 2 } });
  for (let i = 0; i < 6 && m.legal().length; i++) m.play(m.legal()[0]);
  return m;
}

test("readNeeds takes up to 8 short lower-case names, no repeats", () => {
  assert.deepEqual(readNeeds([]), []);
  assert.deepEqual(readNeeds(["custom-map", "deep-story"]), ["custom-map", "deep-story"]);
  for (const bad of [null, "custom-map", [1], ["Custom"], ["a b"], ["-x"], ["x".repeat(33)], ["a", "a"], Array.from({ length: 9 }, (_, i) => `n${i}`)]) assert.equal(readNeeds(bad), null, JSON.stringify(bad));
});

test("a link with no needs is byte for byte what it was, and reads back needs []", () => {
  const m = game(), plain = packGame(m, ["host", "easy"], look);
  assert.deepEqual(packGame(m, ["host", "easy"], look, []), plain);
  assert.ok(!new TextDecoder().decode(plain).includes('"n":'));
  assert.deepEqual(unpackGame(plain, [fable]).needs, []);
});

test("a link that carries needs opens, the same game, with its needs", () => {
  const m = game(), link = packGame(m, ["host", "easy"], look, ["custom-map"]);
  const back = unpackGame(link, [fable]);
  assert.deepEqual(back.needs, ["custom-map"]);
  assert.equal(back.match.fingerprint(), m.fingerprint());
});

test("a link whose needs is not a list of names is refused as broken", () => {
  const m = game();
  assert.throws(() => packGame(m, ["host", "easy"], look, ["Bad Name"]), TypeError);
  const link = packGame(m, ["host", "easy"], look, ["custom-map"]);
  const text = new TextDecoder("latin1").decode(link).replace('"custom-map"', '"CUSTOM-MAP"');
  assert.throws(() => unpackGame(Uint8Array.from(text, (c) => c.charCodeAt(0)), [fable]));
});

test("a save with no needs is unchanged and opens with needs []", () => {
  const m = game(), text = m.save();
  assert.equal(m.save([]), text);
  assert.ok(!JSON.parse(text).needs);
  assert.deepEqual(openSave(text, [fable]).needs, []);
});

test("a save that carries needs opens, the same game, with its needs", () => {
  const m = game(), text = m.save(["custom-map", "deep-story"]);
  const back = openSave(text, [fable]);
  assert.deepEqual(back.needs, ["custom-map", "deep-story"]);
  assert.equal(back.match.fingerprint(), m.fingerprint());
});

test("a save whose needs is not a list of names is not a save", () => {
  const f = JSON.parse(game().save());
  for (const needs of ["custom-map", ["Bad"], [1]]) assert.throws(() => openSave(JSON.stringify({ ...f, needs }), [fable]), /not a saved game/);
});

test("any other unknown key is still refused", () => {
  const f = JSON.parse(game().save());
  assert.throws(() => openSave(JSON.stringify({ ...f, extra: 1 }), [fable]), /not a saved game/);
});
