// SPDX-License-Identifier: AGPL-3.0-or-later
// The replay corpus (test/replays/): every short seeded bot game replays to the fingerprint it holds. The browser
// runs the same files through test/replays.html (node tools/browsers.mjs --replays), and must print the same.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { NAMES, STYLES, GAMES, answerOf, replay } from "./replays/replay.js";

const dir = new URL("./replays/", import.meta.url);
const load = (name) => JSON.parse(readFileSync(new URL(`${name}.json`, dir), "utf8"));

test("replays: the folder holds one small fixture for each game and rule set, and nothing else", () => {
  assert.equal(Object.keys(GAMES).length, 8);
  assert.equal(NAMES.length, 8 * STYLES.length);
  assert.deepEqual(readdirSync(dir).filter((f) => f.endsWith(".json")).sort(), NAMES.map((n) => `${n}.json`).sort());
  for (const n of NAMES) assert.ok(readFileSync(new URL(`${n}.json`, dir)).length < 4000, `${n} is too large`);
});

for (const name of NAMES) {
  test(`replays: ${name} reaches its fingerprint`, () => {
    const r = replay(name, load(name));
    assert.ok(r.ok, `${name}: ${r.why}`);
  });
}

test("replays: a changed move, seed or version is caught", () => {
  const f = load("garden-classic");
  assert.match(replay("x", { ...f, version: "0" }).why, /rules version/);
  assert.equal(replay("x", { ...f, seed: "other" }).ok, false);
  assert.equal(replay("x", { ...f, moves: f.moves.slice(0, -1) }).ok, false);
  assert.equal(replay("x", { ...f, game: "none" }).ok, false);
  const a = answerOf(NAMES.map((n) => replay(n, load(n))));
  assert.equal(Object.keys(a).length, NAMES.length + 1);
  assert.ok(Object.values(a).every((v) => !v.startsWith("FAIL")));
});
