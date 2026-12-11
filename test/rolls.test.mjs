// SPDX-License-Identifier: AGPL-3.0-or-later
// Dice you can check (ruling 168): the Rolls sheets of Concerto of Conquest and Pastorale of Plenty, counted again from the seed and
// moves, the plain word on a spread, the check block, and node tools/rolls.mjs printing the same totals from a save.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chance, createMatch, openSave, seedState, sha256 } from "../src/core/index.js";
import { banners } from "../src/games/banners/rules.js";
import { choose as bannersBot } from "../src/games/banners/bot.js";
import { glass } from "../src/games/glass/rules.js";
import { choose as glassBot } from "../src/games/glass/bot.js";
import * as B from "../src/games/banners/rolls.js";
import * as G from "../src/games/glass/rolls.js";
import { FACE, LINE, checkOf, chiSquare, spread } from "../src/games/rolls.js";
import { sheetOf } from "../tools/rolls.mjs";
import { botGame } from "./fixtures/bots.js";

const bannersGame = (cap = 400) => botGame(banners, bannersBot, { seed: "rolls b", options: { seats: 3, style: "classic" }, cap });
const glassGame = (cap = 300) => botGame(glass, glassBot, { seed: "rolls g", options: { seats: 3, style: "classic" }, cap });

test("the spread: an even count is 0, a hand-made skew is over the line, and too few rolls say nothing", () => {
  assert.equal(chiSquare([10, 10, 10, 10, 10, 10], FACE), 0);
  assert.equal(chiSquare([20, 10, 10, 10, 10, 0], FACE), 20000); // (100 + 100) / 10, in thousandths
  assert.equal(spread([10, 10, 10, 10, 10, 10], FACE).word, "usual");
  assert.equal(spread([20, 10, 10, 10, 10, 0], FACE).word, "unusual");
  assert.ok(spread([20, 10, 10, 10, 10, 0], FACE).chi > LINE[5]);
  assert.equal(spread([5, 4, 5, 5, 5, 5], FACE).word, "few", "29 dice: under 5 expected for each face");
  const { nums, dice } = { nums: G.numbersOf("sum").nums, dice: G.numbersOf("sum").dice };
  assert.deepEqual(nums, [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(chiSquare(dice.ways.map((w) => w * 10), dice), 0, "360 rolls exactly as the ways fall");
  assert.equal(spread(dice.ways.map((w) => w * 5), dice).word, "usual", "180 rolls: the 2 expects 5");
  assert.equal(spread(dice.ways.map((w) => w * 4), dice).word, "few");
  assert.deepEqual(G.numbersOf("high").dice.ways, [1, 3, 5, 7, 9, 11]);
  for (const words of ["usual", "unusual", "few"]) assert.ok(!/(for|against) (you|them|anyone)/i.test(spread(words === "few" ? [1, 1, 1, 1, 1, 1] : words === "usual" ? [10, 10, 10, 10, 10, 10] : [30, 0, 0, 0, 0, 30], FACE).text), "the word never says for or against whom");
});

test("Concerto of Conquest: the roll list and counts agree, count every die once, and replay the same from a save", () => {
  const m = bannersGame(), r = B.record(m), fights = [];
  const again = createMatch(banners, { seed: m.seed, options: m.options });
  for (const move of m.list) for (const e of again.play(move)) if (e.kind === "fight") fights.push(e);
  assert.equal(r.list.length, fights.reduce((n, e) => n + e.rolls.length, 0), "one entry for each throw");
  assert.ok(r.list.length > 20);
  r.list.forEach((t, i) => { assert.ok(t.move >= 1 && t.move <= m.list.length); if (i) assert.ok(t.move >= r.list[i - 1].move, "in the order thrown"); });
  const dice = r.list.reduce((n, t) => n + t.attack.length + t.defend.length, 0), seats = r.rows.reduce((n, x) => n + x.dice, 0), neutral = r.list.filter((t) => t.was < 0).reduce((n, t) => n + t.defend.length, 0);
  assert.equal(seats + neutral, dice, "every die a seat threw, and the empty land's");
  r.rows.forEach((row, s) => {
    const c = B.countsOf(row);
    assert.equal(c.attack.n, r.list.filter((t) => t.seat === s).reduce((n, t) => n + t.attack.length, 0));
    assert.equal(c.defend.n, r.list.filter((t) => t.was === s).reduce((n, t) => n + t.defend.length, 0));
    assert.equal(c.against.n, r.list.filter((t) => t.seat === s).reduce((n, t) => n + t.defend.length, 0) + r.list.filter((t) => t.was === s).reduce((n, t) => n + t.attack.length, 0));
    assert.equal(c.own.n, c.attack.n + c.defend.n);
    assert.equal(c.own.fair, Math.round((1000 * c.own.n) / 6));
  });
  const opened = openSave(m.save(), [banners]).match;
  assert.deepEqual(B.record(opened), r, "a save gives the same sheet");
  assert.equal(B.recordOf(m), B.recordOf(m), "counted once for a position");
});

test("Pastorale of Plenty: one entry for each roll event, by player, from the events, and the same from a save", () => {
  const m = glassGame(), r = G.record(m), events = [];
  const again = createMatch(glass, { seed: m.seed, options: m.options });
  for (const move of m.list) for (const e of again.play(move)) if (e.kind === "roll") events.push(e);
  assert.deepEqual(r.list.map((x) => [x.seat, x.dice, x.n, x.raid]), events.map((e) => [e.seat, e.dice, e.n, e.raid]));
  assert.ok(r.list.length > 10);
  assert.deepEqual(r.numbers, [...m.position.rolls], "the same as the position's own count of rolls");
  r.rows.forEach((row, s) => { assert.equal(row.rolls, events.filter((e) => e.seat === s).length); assert.equal(row.faces.reduce((a, c) => a + c, 0), 2 * row.rolls); });
  for (const x of r.list) if (!x.raid) assert.ok(Array.isArray(x.got) && x.got.length === 3, "a harvest says what each seat gathered");
  const c = G.countsOf(r);
  assert.equal(c.table.n, r.list.length);
  assert.equal(c.seats.reduce((n, x) => n + x.numbers.n, 0), r.list.length);
  assert.deepEqual(G.record(openSave(m.save(), [glass]).match), r);
});

test("the check block: a seed's fingerprint during play, the seed itself at the end, live salts said", () => {
  const m = createMatch(banners, { seed: "secret seed", options: { seats: 2 } }), c = checkOf(m);
  assert.equal(c.over, false);
  assert.equal(c.seed, null);
  assert.equal(c.print, sha256(new TextEncoder().encode("secret seed")));
  assert.ok(c.lines.some((x) => x.includes(c.print)) && !c.lines.some((x) => x.includes("secret seed")), "in play: the fingerprint, never the seed");
  assert.ok(c.lines.some((x) => x.includes(`Rules version ${banners.version}`) && x.includes(m.fingerprint())));
  assert.ok(c.lines.some((x) => /^Bots see what you see/.test(x)));
  assert.ok(!c.live);
  const done = bannersGame(20000);
  assert.equal(done.turn, null);
  assert.ok(checkOf(done).lines.some((x) => x.includes("The seed: rolls b.")), "at the end: the seed in full");
  const live = createMatch(banners, { seed: "s", options: { seats: 2 }, salts: Array(400).fill("0123abcd") }), bots = chance(seedState("live"));
  while (!live.salts.some(Boolean) && live.turn !== null) live.play(bannersBot(live.position, bots, "normal"));
  assert.ok(checkOf(live).live && checkOf(live).lines.some((x) => x.includes("both players' secrets")), "a live table's salts are said");
});

test("node tools/rolls.mjs prints the same totals as the modules, from a saved file", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "capo-rolls-"));
  try {
    for (const [name, m] of [["b.json", bannersGame()], ["g.json", glassGame()]]) {
      const file = path.join(dir, name), text = m.save();
      writeFileSync(file, text);
      const data = JSON.parse(execFileSync(process.execPath, ["tools/rolls.mjs", file, "--json"], { encoding: "utf8" })), sheet = sheetOf(text);
      assert.deepEqual(data, JSON.parse(JSON.stringify(sheet)));
      if (name === "b.json") assert.deepEqual(data.counts.map((c) => c.own.counts), B.record(m).rows.map((r) => r.faces.slice(1)));
      else assert.deepEqual(data.counts.table.counts, G.countsOf(G.record(m)).table.counts);
      const plain = execFileSync(process.execPath, ["tools/rolls.mjs", file, "--list"], { encoding: "utf8" });
      assert.ok(plain.includes(checkOf(m).fingerprint) && plain.includes("Bots see what you see"));
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
