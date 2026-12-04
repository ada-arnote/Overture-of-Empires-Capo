// SPDX-License-Identifier: AGPL-3.0-or-later
// A table game open at an older version of its rules (site/oldrules.js): hints ask that version's frozen bot, or are hidden
// when it had none, and How to play carries a note that some of the help describes the newer version.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chance, createMatch, seedState } from "../src/core/index.js";
import { CURRENT, OLD } from "../src/shelf/index.js";
import { hintBot, oldNote } from "../site/oldrules.js";
import * as stackBot from "../src/games/stacking/bot.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const page = (f) => readFileSync(path.join(root, "site", f), "utf8");
const drain = (t) => { for (let n = 0; ; n++) { const s = t.next(); if (s.done) return s.value; assert.ok(n < 5e6, "never stopped"); } };

test("old hints: today's game hints with the page's bot; an old tile or garden game had no hint, so there is none", () => {
  const mine = { choose() {}, explain() {}, thinking() {} };
  for (const id of ["tile", "garden", "stacking"]) assert.equal(hintBot(CURRENT[id], CURRENT[id], mine, ["choose"]), mine, id);
  assert.equal(hintBot(OLD.tile[0], CURRENT.tile, mine, ["choose", "explain"]), null, "tile 1 suggested no moves");
  assert.equal(hintBot(OLD.garden[0], CURRENT.garden, mine, ["thinking", "explain"]), null, "garden 1 gave no hints");
  assert.match(page("tile.js"), /\$\("hint"\)\.hidden = !hinter\(T\);/, "tile hides Suggest a move then");
  assert.match(page("tile.js"), /k === "h" && !\$\("hint"\)\.hidden/, "and H does nothing");
  assert.match(page("garden.js"), /\$\("hint"\)\.hidden = [^;]*!hinter\(T\);/, "garden hides Hint then");
});

test("old hints: an old stacking game hints with its frozen bot, and the move is legal under its own rules", () => {
  const old = OLD.stacking[0], B = hintBot(old, CURRENT.stacking, { hinting: stackBot.hinting }, ["hinting"]);
  assert.equal(B, old.frozen.bot);
  assert.notEqual(B.hinting, stackBot.hinting, "not today's bot");
  const m = createMatch(old, { seed: "old hint stacking", options: { style: "classic", seats: 2 } });
  let hinted = 0;
  for (let i = 0; m.turn !== null && hinted < 3 && i < 200; i++) {
    if (m.position.phase !== "place") {
      const got = drain(B.hinting(m.position, (m.list.length * 7919 + 13) >>> 0));
      assert.ok(got && m.isLegal(got.move), `hint ${hinted} is legal in version ${old.version}`);
      assert.equal(typeof got.why, "string");
      hinted++;
    }
    m.play(drain(old.frozen.bot.thinking(m.position, chance(seedState(`${m.seed}/${m.list.length}`)), "easy")));
  }
  assert.ok(hinted >= 3, "the game reached moves to hint");
  assert.match(page("stacking.js"), /slowly\(B\.hinting\(p, seed\)\)/, "the page runs the frozen hint itself, not in today's worker");
});

test("old help: the note shows only in a game older than the page's, with its version", () => {
  for (const [id, list] of Object.entries(OLD)) {
    for (const old of list) {
      assert.equal(oldNote(old, CURRENT[id]), `This game uses version ${old.version} of the rules; some of this help describes the newer version.`, id);
    }
    assert.equal(oldNote(CURRENT[id], CURRENT[id]), "", `${id} today: no note`);
    assert.equal(oldNote(null, CURRENT[id]), "", `${id} on the title: no note`);
  }
  assert.match(oldNote(OLD.inch[0], CURRENT.inch), /version 12 of the rules/);
  assert.match(page("table.js"), /sheet\("How to play", withOldNote\([\s\S]*?, T\.demo \? null : T\.match\.game, G\.game\)/, "every table game's How to play");
});
