// SPDX-License-Identifier: AGPL-3.0-or-later
// p122: ships over the water and dice on the table, the pure parts. Which Banners moves go by sea, where a crossing's ship sails,
// land taken from the sea in Rhapsody of Realms, and that the dice on the table show exactly the faces the rules threw. Looks only.
import test from "node:test";
import assert from "node:assert/strict";
import { crossingOf, crossingPath, landingsOf, sailPose, tossPose } from "../src/map/drift.js";
import { fightDice } from "../site/bannersview.js";
import { diceShore, rollDice } from "../site/glassview.js";
import { chance, createMatch, seedState } from "../src/core/index.js";
import { NONE, banners, boardOf } from "../src/games/banners/rules.js";
import { choose } from "../src/games/banners/bot.js";
import { glass, boardOf as glassBoard } from "../src/games/glass/rules.js";
import { areaPicture } from "../src/map/areas.js";

const RGB = [[1, 2, 3], [4, 5, 6], [7, 8, 9], [10, 11, 12]];
/** A bot game of Banners, with every fight and move event and the position before it. */
function bannersGame(seed, options, max = 1500) {
  const m = createMatch(banners, { seed, options }), out = [];
  for (let i = 0; i < max && m.turn !== null; i++) {
    const before = m.position, events = m.play(choose(before, chance(seedState(`${seed}/${i}`)), "normal"));
    for (const e of events) out.push({ before, e });
  }
  return { m, out };
}
const name = (n) => `die${n}`;

test("a Banners move or attack goes by sea exactly when it uses a crossing, never over a shared border", () => {
  for (const options of [{ style: "classic", seats: 3, map: "isles" }, { style: "classic", seats: 4 }, { style: "ours", seats: 3 }]) {
    const { m, out } = bannersGame(`ships ${options.map || options.style}`, options), b = boardOf(m.position);
    for (let i = 0; i < b.n; i++) for (const j of b.near[i]) {
      const k = crossingOf(b, i, j);
      if (b.dry[i].includes(j)) assert.equal(k, -1, "a shared border is crossed on foot");
      else { assert.ok(k >= 0, "a link that is not a border is a crossing"); assert.deepEqual([...b.links[k]].sort(), [i, j].sort()); }
    }
    assert.equal(crossingOf(b, 0, 0), -1);
    let crossed = 0, walked = 0;
    for (const { e } of out.filter((x) => x.e.kind === "fight" || x.e.kind === "move")) {
      const k = crossingOf(b, e.from, e.to);
      if (e.kind === "fight") assert.ok(b.near[e.from].includes(e.to), "a fight is between neighbours");
      if (k >= 0) crossed++; else walked++;
      if (b.near[e.from].includes(e.to)) assert.equal(k >= 0, !b.dry[e.from].includes(e.to));
    }
    assert.ok(walked > 0, `${options.map || options.style}: some moves go on foot`);
    if (options.map === "isles") assert.ok(crossed > 0, "on the isles some fights go by sea");
  }
});

test("a crossing's ship puts out from the mover's shore and comes in at the other", () => {
  const { m } = bannersGame("ships path", { style: "classic", seats: 3, map: "isles" }, 1), b = boardOf(m.position), pic = areaPicture(b.fine, b.of, b.mid, b.flat ? 11 : 26, b.flat);
  assert.ok(b.links.length > 0);
  for (const [x, y] of b.links) for (const [from, to] of [[x, y], [y, x]]) {
    const path = crossingPath(b, (i) => pic.at[i], from, to, pic.w);
    if (b.dry[from].includes(to)) { assert.equal(path, null); continue; }
    const start = b.ends[crossingOf(b, from, to)].find((i) => b.of[i] === from), end = b.ends[crossingOf(b, from, to)].find((i) => b.of[i] === to);
    if (start !== undefined) assert.deepEqual(path[0], pic.at[start], "from the mover's own shore");
    if (end !== undefined) assert.deepEqual(path[1], pic.at[end]);
  }
  for (let i = 0; i < b.n; i++) for (const j of b.dry[i]) assert.equal(crossingPath(b, (c) => pic.at[c], i, j, pic.w), null, "no ship on foot");
});

test("land taken with no foothold beside it is a landing; a step from your own land, a soaked pocket or a first spawn is not", () => {
  // a line of cells 0 to 9
  const near = Array.from({ length: 10 }, (_, i) => [i - 1, i + 1].filter((j) => j >= 0 && j < 10));
  const was = [0, 0, -1, -1, -1, -1, 1, 1, -1, -1];
  assert.deepEqual(landingsOf(was, [0, 0, 0, -1, -1, -1, 1, 1, -1, -1], near), [], "a step beside your own land");
  assert.deepEqual(landingsOf(was, [0, 0, -1, -1, -1, -1, 1, 1, -1, 0], near), [{ seat: 0, at: 9 }], "a far coast");
  assert.deepEqual(landingsOf(was, [0, 0, -1, -1, -1, -1, 1, 1, 0, 0], near), [{ seat: 0, at: 8 }], "a landing and the step after it count once");
  assert.deepEqual(landingsOf(was, [0, 0, -1, -1, -1, -1, 0, 1, -1, -1], near), [{ seat: 0, at: 6 }], "a landing on a rival's coast");
  assert.deepEqual(landingsOf(was, [0, 0, -1, 2, -1, -1, 1, 1, -1, -1], near), [], "a nation's first land is a spawn");
  assert.deepEqual(landingsOf([0, -1, 0, 0, 1, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 1, 1, 1, 1, 1], near), [], "a pocket soaked from all round");
});

test("the dice beside a Banners fight are the faces of its last throw, the attacker's row first, in each side's colour", () => {
  const { out } = bannersGame("ships dice", { style: "classic", seats: 4 });
  const fights = out.filter((x) => x.e.kind === "fight").map((x) => x.e);
  assert.ok(fights.length > 10);
  for (const e of fights) {
    const [A, D] = e.rolls[e.rolls.length - 1], dice = fightDice(e, RGB);
    assert.deepEqual(dice.map((d) => d.name), [...A, ...D].map(name), "the rules' own faces, never thrown again");
    assert.ok(dice.every((d) => d.kind === "model" && d.at === e.to && d.toss === "fight"));
    dice.forEach((d, i) => assert.deepEqual(d.rgb, i < A.length ? RGB[e.seat] : e.was === NONE ? [206, 196, 170] : RGB[e.was]));
  }
  assert.deepEqual(fightDice(null, RGB), []);
  assert.deepEqual(fightDice({ rolls: [] }, RGB), []);
});

test("the Pastorale of Plenty roll lies on the table as its own two faces, in the sea by the island's near shore", () => {
  for (const style of ["custom", "classic"]) {
    const m = createMatch(glass, { seed: `ships ${style}`, options: { style, seats: 3 } });
    const b0 = glassBoard(m.position), sea = b0.cells.map((_, i) => !m.position.land[i]), shore = diceShore(b0.cells, sea, b0.near);
    assert.ok(shore >= 0 && sea[shore] && b0.near[shore].some((j) => !sea[j]), "a sea hex beside the island");
    const lowest = Math.max(...b0.cells.filter((_, i) => sea[i] && b0.near[i].some((j) => !sea[j])).map(([, r]) => r));
    assert.equal(b0.cells[shore][1], lowest, "on the near edge");
    let rolls = 0;
    for (let i = 0; i < 400 && m.turn !== null && rolls < 20; i++) {
      const events = m.play(m.legal()[0]), p = m.position;
      for (const e of events.filter((x) => x.kind === "roll")) {
        rolls++;
        assert.deepEqual(p.roll, e.dice);
        const dice = rollDice(p.roll, shore, RGB[p.seat]);
        assert.deepEqual(dice.map((d) => d.name), e.dice.map(name), "the rules' own roll, never a fresh one");
        assert.ok(dice.every((d) => d.at === shore && d.toss === "roll"));
      }
    }
    assert.ok(rolls > 0, style);
  }
  assert.deepEqual(rollDice(null, 4), [], "no roll yet, no dice");
  assert.deepEqual(rollDice([3, 5], -1), [], "no sea, no dice");
});

test("a tossed die lands still on its face and a ship ends where it was sent", () => {
  assert.equal(tossPose(-0.1), null, "not on the table before its toss");
  for (const i of [0, 1, 2, 3]) {
    assert.deepEqual(tossPose(1, i), { lift: 0, spin: 0 });
    assert.deepEqual(tossPose(5, i), { lift: 0, spin: 0 });
    assert.ok(tossPose(0, i).lift > 1 && tossPose(0.3, i).lift > 0);
  }
  assert.notEqual(Math.sign(tossPose(0.2, 0).spin), Math.sign(tossPose(0.2, 1).spin), "a pair does not spin as one");
  const a = [10, 20, 1.2], b = [110, 20, 0.75], s0 = sailPose(0, a, b), s1 = sailPose(1, a, b), mid = sailPose(0.5, a, b);
  assert.deepEqual([s0.x, s0.y, s0.z], a);
  assert.deepEqual([s1.x, s1.y], [b[0], b[1]]);
  assert.ok(Math.abs(s1.z - b[2]) < 1e-9);
  assert.ok(Math.abs(mid.z - 0.2) < 0.05, "on the water halfway");
  assert.ok(Math.abs(mid.turn) < 0.1, "bow toward where it sails (+x)");
  assert.ok(s0.grow < 1 && mid.grow === 1 && s1.grow < 1, "in and out of sight at the shores");
});
