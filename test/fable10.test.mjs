// SPDX-License-Identifier: AGPL-3.0-or-later
// Shanty of the Shores, rules 10: Traditional takes the numbers of the game it is inspired by (a scout costs 10, wages
// 2/6/18/54, a fort 15), a marshal cannot take what a marshal guards, and woods are pines and palms with their growth rules.
// Capo plays as before, and a version 9 save opens and plays on under version 9.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chance, createMatch, openSave, seedState } from "../src/core/index.js";
import { CAIRN, NONE, WOOD, beats, boardOf, coastal, fable, palmAt, raiseOf, upkeepOf } from "../src/games/fable/rules.js";
import { choose } from "../src/games/fable/bot.js";
import { gameAt, versionsOf } from "../src/shelf/index.js";

const start = (style, seats = 2, seed = "ten") => createMatch(fable, { seed, options: { style, seats } }).position;
const at = (p, q, r) => boardOf(p).cells.findIndex(([a, b]) => a === q && b === r);

test("rules 10: Traditional's numbers are the original's; Capo's are its own, unchanged", () => {
  assert.equal(fable.version, "10");
  const p = start("classic");
  assert.equal(raiseOf(p), 10);
  assert.deepEqual([1, 2, 3, 4].map((r) => upkeepOf(p, r)), [2, 6, 18, 54]);
  assert.equal(p.rule.fort, 15);
  assert.equal(p.rule.top, "stronger");
  assert.equal(p.rule.woods, "two");
  assert.ok(Array.isArray(p.palm) && p.palm.length === p.tree.length);
  const q = start("ours");
  assert.deepEqual([raiseOf(q), q.rule.wages, q.rule.fort, q.rule.woods, q.rule.ranks, q.rule.top], [5, "mild", 0, "none", 3, undefined]);
  const c = createMatch(fable, { seed: "ten", options: { style: "custom", seats: 2 } }).position; // Custom's normal switches: rules 9's Traditional
  assert.deepEqual([raiseOf(c), c.rule.wages, c.rule.fort, c.rule.woods, c.rule.top], [8, "harsh", 12, "slow", undefined]);
  assert.ok(beats(c, 4, 4), "in Custom the top rank still takes anything");
  assert.equal(q.palm, undefined, "no tree kinds without woods");
});

test("rules 10: a marshal cannot take what a marshal guards, unless the top rank takes anything", () => {
  const p = start("classic");
  assert.ok(!beats(p, 4, 4));
  assert.ok(beats(p, 4, 3) && !beats(p, 3, 3) && !beats(p, 2, 2));
  assert.ok(beats({ ...p, rule: { ...p.rule, top: "any" } }, 4, 4));
  assert.ok(beats({ ...p, rule: { ...p.rule, top: undefined } }, 4, 4), "a position without it (Custom, or from before rules 10) keeps the old rule");
  // on the board: a marshal beside a hex guarded by a rival marshal is not offered the take
  const q = structuredClone(p), zero = () => q.owner.map(() => 0);
  Object.assign(q, { water: zero(), owner: q.owner.map(() => NONE), unit: zero(), moved: zero(), hall: zero(), purse: zero(), tree: zero(), palm: zero(), fort: zero(), farm: zero(), seat: 0, step: 0, round: 2, left: 99, over: null });
  const [a, b, c, d] = [at(q, -2, 0), at(q, -1, 0), at(q, 0, 0), at(q, 1, 0)];
  q.owner[a] = q.owner[b] = 0; q.owner[c] = q.owner[d] = 1;
  q.hall[a] = 1; q.purse[a] = 50; q.hall[d] = 1; q.purse[d] = 50;
  q.unit[b] = 4; q.unit[c] = 4;
  const takes = (x) => fable.moves(x).some((m) => m.do === "move" && m.from === b && m.to === c);
  assert.ok(!takes(q));
  assert.ok(takes({ ...q, rule: { ...q.rule, top: "any" } }));
});

test("rules 10: pines fill a hex with two pines beside it; palms spread along the coast; a cairn grows by where it is", () => {
  const p = structuredClone(start("classic")), zero = () => p.owner.map(() => 0);
  Object.assign(p, { water: zero(), owner: p.owner.map(() => NONE), unit: zero(), moved: zero(), hall: zero(), purse: zero(), tree: zero(), palm: zero(), fort: zero(), farm: zero(), seat: 1, step: 1, round: 2, left: 99, over: null });
  p.owner[at(p, 0, -5)] = 0; p.owner[at(p, 0, 5)] = 1; // two live seats, far from the woods
  const pine = (q, r) => { p.tree[at(p, q, r)] = WOOD; }, palm = (q, r) => { p.tree[at(p, q, r)] = WOOD; p.palm[at(p, q, r)] = 1; };
  pine(1, 0); pine(-1, 0); // (0, 0) has both beside it; every other hex has one at most
  palm(7, 0); // on the edge: (7, -1) and (6, 1) are coast beside it, (6, 0) is inland
  p.tree[at(p, -7, 0)] = CAIRN; p.tree[at(p, 0, 3)] = CAIRN;
  const before = p.tree.map((t) => t);
  const { position: q, events } = fable.apply(p, { do: "end" }, chance(seedState("woods")));
  assert.equal(q.round, 3);
  const grown = q.tree.flatMap((t, i) => (t === WOOD && before[i] !== WOOD ? [i] : [])).sort((x, y) => x - y);
  const want = [[0, 0], [7, -1], [6, 1], [-7, 0], [0, 3]].map(([a, b]) => at(q, a, b)).sort((x, y) => x - y);
  assert.deepEqual(grown, want, "no dice: exactly the hexes the rules name");
  assert.deepEqual(events.find((e) => e.kind === "woods").cells.slice().sort((x, y) => x - y), want);
  assert.ok(!palmAt(q, at(q, 0, 0)) && palmAt(q, at(q, 7, -1)) && palmAt(q, at(q, 6, 1)));
  assert.ok(palmAt(q, at(q, -7, 0)) && coastal(q, at(q, -7, 0)), "a cairn on the coast grows a palm");
  assert.ok(!palmAt(q, at(q, 0, 3)) && !coastal(q, at(q, 0, 3)), "a cairn inland grows a pine");
  assert.equal(q.tree[at(q, 6, 0)], 0, "a palm does not spread inland");
});

test("rules 10: a whole Traditional game keeps palms only on woods, and clears them with the wood", () => {
  for (const seats of [3]) {
    let p = start("classic", seats, `ten ${seats}`);
    const dice = chance(seedState("ten rules")), bots = chance(seedState("ten bots"));
    let palms = 0, cleared = 0;
    for (let n = 0; fable.turn(p) !== null && n < 4000; n++) {
      const { position, events } = fable.apply(p, choose(p, bots, "normal"), dice);
      for (const e of events) if (e.kind === "clear" && p.palm[e.at]) cleared++;
      p = position;
      p.palm.forEach((x, i) => { if (x) { palms++; assert.equal(p.tree[i], WOOD, `a palm flag at ${i} without a wood`); } });
    }
    assert.ok(palms > 0, "palms grow");
    assert.ok(cleared > 0, "palms are cleared");
  }
});

test("rules 10: a version 9 save opens and plays on under version 9's rules, a version 10 save under 10's", () => {
  const v9 = gameAt("fable", "9");
  assert.equal(v9.version, "9");
  for (const [game, want] of [[v9, { price: 8, wages: "harsh", fort: 12 }], [fable, { price: 10, wages: "steep", fort: 15 }]]) {
    const m = createMatch(game, { seed: "ten save", options: { style: "classic", seats: 3 } }), bots = chance(seedState("ten save bots"));
    const bot = game === fable ? choose : game.frozen.bot.choose;
    for (let i = 0; i < 30 && m.turn !== null; i++) m.play(bot(m.position, bots, "easy"));
    const got = openSave(m.save(), versionsOf("fable")).match;
    assert.equal(got.game.version, game.version);
    assert.equal(got.fingerprint(), m.fingerprint());
    const r = got.position.rule;
    assert.deepEqual({ price: r.price, wages: r.wages, fort: r.fort }, want);
    if (game === v9) { assert.equal(r.top, undefined); assert.equal(r.woods, "slow"); assert.equal(got.position.palm, undefined); }
    got.play(got.legal().find((x) => x.do === "end")); // and plays on
    assert.equal(got.game.version, game.version);
  }
});
