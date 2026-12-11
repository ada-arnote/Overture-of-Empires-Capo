// SPDX-License-Identifier: AGPL-3.0-or-later
// p68, loose ends: lines a game keeps in "Since your last turn", a bot's turn in Concerto of Conquest "from you", and The Island
// Fable's turn line when the last action passes the turn.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { briefOf, closingOf } from "../site/shell.js";
import { passedTurn, tellTurn as fableTurn, turnOf } from "../site/fableview.js";
import { tellTurn } from "../site/bannersview.js";
import { createMatch } from "../src/core/match.js";
import { fable } from "../src/games/fable/rules.js";
import { choose } from "../src/games/fable/bot.js";
import { chance, seedState } from "../src/core/index.js";
import { banners } from "../src/games/banners/rules.js";

const NAMES = ["Ochre", "Rust", "Teal", "Plum"];

test("past five lines, the summary keeps the lines naming the seat and those the game marked", () => {
  const lines = ["Rust places 3 at A.", "Rust ends the turn.", "Rust took 2 provinces from you. Now 9 provinces.", "Teal places 2 at B.", "Teal takes C.", "Teal moves 2.", "Plum takes D from Ochre.", "Plum places 1."];
  const kept = new Set(["Rust took 2 provinces from you. Now 9 provinces."]);
  const { all, show } = briefOf(lines, "Ochre", kept);
  assert.equal(all.length, 7); // the plain "ends the turn" is left out
  assert.deepEqual(show, ["Rust took 2 provinces from you. Now 9 provinces.", "Plum takes D from Ochre."]);
  assert.deepEqual(briefOf(lines, "Ochre").show, ["Plum takes D from Ochre."]); // a game without the hook: as before
  assert.deepEqual(briefOf(lines.slice(0, 4), "Ochre").show, ["Rust places 3 at A.", "Rust took 2 provinces from you. Now 9 provinces.", "Teal places 2 at B."]); // five or fewer: all
  assert.deepEqual(closingOf([[{ k: 1 }, "a"], [{ k: 2 }, "b"]], (e) => e.k === 2), ["b"]);
});

test("Concerto of Conquest tells a bot's turn to the one person playing as 'you', and marks it kept", () => {
  const m = createMatch(banners, { seed: "p68 b", options: { seats: 3 } });
  const start = m.position, after = { ...start, owner: start.owner.map((o, i) => (o === 0 && i === start.owner.indexOf(0) ? 1 : o)) };
  const line = tellTurn(start, after, 1, NAMES, 0);
  assert.match(line, /^Rust took 1 province from you/);
  assert.doesNotMatch(line, /Ochre/);
  const src = readFileSync(new URL("../site/banners.js", import.meta.url), "utf8");
  assert.match(src, /tellTurn\(start, p, e\.seat, NAMES, viewer\(T\)\)/);
  assert.match(src, /keeps: \(T, e\) =>/);
});

test("Shanty of the Shores: a turn that passes on its last action is read back whole, and told in a line", () => {
  let passed = 0, ended = 0;
  for (const seed of ["p68 f1", "p68 f2"]) {
    const m = createMatch(fable, { seed, options: { style: "ours", seats: 2 } });
    for (let i = 0; i < 400 && m.turn !== null; i++) {
      const before = m.position, move = choose(before, chance(seedState(`${seed}/${i}`)), "normal");
      m.play(move);
      const steps = passedTurn(m);
      if (move.do === "end") { ended++; assert.equal(steps, null); continue; }
      if (!steps) { assert.ok(m.position.over || m.position.seat === before.seat); continue; }
      passed++;
      assert.deepEqual(steps.at(-1).move, move);
      for (const x of steps) assert.equal(x.before.seat, before.seat);
      assert.equal(steps.length, turnOf(m, m.list.length).length + 1);
      assert.ok(steps.length <= before.rule.actions);
      const line = fableTurn(steps, m.position, before.seat, NAMES);
      assert.match(line, /Holds \d+ hex(es)?(, \d+ (more|fewer))?\.$/);
      assert.doesNotMatch(line, /undefined|NaN|\bnull\b/);
    }
  }
  assert.ok(passed > 10, `${passed} turns passed on the last action (${ended} ended by hand)`);
  const src = readFileSync(new URL("../site/fable.js", import.meta.url), "utf8"), table = readFileSync(new URL("../site/table.js", import.meta.url), "utf8");
  assert.match(src, /e\.kind === "passed"/);
  assert.match(table, /G\.tail\?\.\(T, events\)/);
  assert.match(table, /closingOf\(said/); // a bot's turn cut short at the table's time limit still shows its closing line
});

test("Capo's papers judge answers against the trend: over 20 games none of the three verdicts is the default", async () => {
  const { verdicts } = await import("../tools/verdicts.mjs");
  const n = verdicts(20, 30), all = n.worked + n.mixed + n.backfired;
  assert.ok(all > 150, `${all} verdicts`);
  for (const [v, k] of Object.entries(n)) assert.ok(k / all > 0.25 && k / all < 0.42, `${v}: ${k} of ${all}`); // before rules 10: worked 94, mixed 74, backfired 39 of 207
});
