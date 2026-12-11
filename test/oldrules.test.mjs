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
  assert.equal(hintBot(OLD.tile.find((g) => g.version === "1"), CURRENT.tile, mine, ["choose", "explain"]), null, "tile 1 suggested no moves");
  assert.equal(hintBot(OLD.garden.find((g) => g.version === "1"), CURRENT.garden, mine, ["thinking", "explain"]), null, "garden 1 gave no hints");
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

test("old review: an old stacking game reviews with its frozen bot on the page; today's reviews as before", () => {
  const old = OLD.stacking[0], mine = { reviewing: stackBot.reviewing };
  assert.equal(hintBot(CURRENT.stacking, CURRENT.stacking, mine, ["reviewing"]), mine, "today's bot today");
  const B = hintBot(old, CURRENT.stacking, mine, ["reviewing"]);
  assert.equal(B, old.frozen.bot);
  assert.notEqual(B.reviewing, stackBot.reviewing, "not today's bot");
  assert.equal(hintBot(old, CURRENT.stacking, mine, ["reviewing", "nothing"]), null, "no review when the old bot lacks it");
  const m = createMatch(old, { seed: "old review stacking", options: { style: "classic", seats: 2 } });
  for (let i = 0; m.turn !== null && i < 30; i++) m.play(drain(old.frozen.bot.thinking(m.position, chance(seedState(`${m.seed}/${m.list.length}`)), "easy")));
  const marks = drain(B.reviewing({ seed: m.seed, options: m.options, moves: m.list }, [0], 200));
  assert.ok(Array.isArray(marks));
  for (const x of marks) assert.ok(m.at(x.n - 1) && x.seat === 0 && x.best, "each mark names a move of seat 0");
  const src = page("stacking.js");
  assert.match(src, /const reviewer = \(T\) => hintBot\(T\.match\.game, stacking, \{ reviewing \}, \["reviewing"\]\);/);
  assert.match(src, /if \(!B \|\| !people\.length/, "no review button without a reviewer");
  assert.match(src, /B\.reviewing === reviewing \? work\(\{ kind: "review", game, people \}, \(\) => reviewing\(game, people\)\) : slowly\(B\.reviewing\(game, people\)\)/, "today's in the worker, the frozen one on the page");
});

test("old help: the note shows only in a game older than the page's, with its version", () => {
  for (const [id, list] of Object.entries(OLD)) {
    for (const old of list) {
      assert.equal(oldNote(old, CURRENT[id]), `This game uses version ${old.version} of the rules; some of this help describes the newer version.`, id);
    }
    assert.equal(oldNote(CURRENT[id], CURRENT[id]), "", `${id} today: no note`);
    assert.equal(oldNote(null, CURRENT[id]), "", `${id} on the title: no note`);
  }
  assert.match(oldNote(OLD.inch[0], CURRENT.inch), /version 13 of the rules/);
  assert.match(page("table.js"), /sheet\("How to play", withOldNote\([\s\S]*?, T\.demo \? null : T\.match\.game, G\.game\)/, "every table game's How to play");
});
