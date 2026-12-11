// SPDX-License-Identifier: AGPL-3.0-or-later
// The garden game (early), as its rules stand: the bed, the wheel, sowing, shifting, overgrowth, links, the span, hedges, the
// ring round the pond, the free sow, the swap and the opening, the called ring and the count at the limit; replay from seed
// and moves; bots that finish, the hard bot's look-ahead, the hint, the book's swap and the lesson's gentle bot.
// No win rates are asserted here: they are measured by tools/garden.mjs (1,000 games a rule set) and written in the CHANGELOG.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chance, createMatch, seedState } from "../src/core/index.js";
import { EACH, KINDS, NONE, PLANTS, REACH, STONE, bedOf, closers, garden, hedgesOf, linking, linksOf, meterOf, movesFor, overgrows, ringOf, scoreOf, shiftsFrom, sowable, step } from "../src/games/garden/rules.js";
import { BOOK, TIERS, choose, explain, gapOf, hint, openingOf, value } from "../src/games/garden/bot.js";
import { botGame, ended, inList, replays, sameEachStep } from "./fixtures/bots.js";

// The old Traditional on the hex bed (rules 3) lives on as these Custom switches; Traditional itself now plays its fan rule set (grid.js, ruling 199,
// tested in gardengrid.test.mjs). "hex" below is that Custom set.
const HEX = { style: "custom", swap: false, opening: "home", reach: "kind", tie: "shared" };
const start = (style = "ours", seed = "g", over = {}) => createMatch(garden, { seed, options: style === "hex" ? { ...HEX, ...over } : { style, ...over } });
/** A bare bed from a rule set: plants given as [q, r, seat, kind], the turn after the opening. */
function made(plants, { style = "ours", seat = 0, ...over } = {}) {
  const p = structuredClone(start(style).position), g = bedOf(p.rule.size), at = (q, r) => g.cells.findIndex(([a, b]) => a === q && b === r);
  for (const [q, r, s, k] of plants) { const c = at(q, r); assert.ok(c >= 0, `${q},${r} is on the bed`); p.owner[c] = s; p.kind[c] = k; p.pouch[s][k] -= 1; }
  Object.assign(p, { seat, done: 2, round: 2 }, over);
  return { p, at };
}

test("the wheel: each kind links with its two neighbours, overgrows one and is overgrown by one", () => {
  assert.equal(PLANTS.length, KINDS);
  for (let a = 0; a < KINDS; a++) {
    assert.deepEqual([...Array(KINDS).keys()].filter((b) => linking(a, b)).sort(), [(a + 1) % KINDS, (a + KINDS - 1) % KINDS].sort());
    assert.deepEqual([...Array(KINDS).keys()].filter((b) => overgrows(a, b)), [(a + 2) % KINDS]);
    assert.deepEqual([...Array(KINDS).keys()].filter((b) => overgrows(b, a)), [(a + KINDS - 2) % KINDS]);
  }
});

test("the bed: a pond of seven cells in the middle, the rim, three home beds each and six parts round the pond", () => {
  for (const R of [4, 5]) {
    const g = bedOf(R);
    assert.equal(g.size, 3 * R * R + 3 * R + 1);
    assert.equal(g.pond.filter(Boolean).length, 7);
    assert.equal(g.rim.filter(Boolean).length, 6 * R);
    for (const s of [0, 1]) assert.equal(g.home[s].filter(Boolean).length, 9);
    assert.ok(g.home[0].every((x, i) => !x || !g.home[1][i]), "the home beds do not overlap");
    // a sixth of a turn carries the first gardener's home beds onto the second's, and six of them go all the way round
    g.home[0].forEach((x, i) => { if (x) assert.ok(g.home[1][g.turn[i]]); });
    g.cells.forEach((_, i) => { let c = i; for (let k = 0; k < 6; k++) c = g.turn[c]; assert.equal(c, i); });
    for (let k = 0; k < 6; k++) assert.equal(g.sector.filter((x) => x === k).length, (g.size - 1) / 6);
  }
});

test("both rule sets start empty with full pouches, and the first move is a sow", () => {
  for (const style of ["ours", "hex", "custom"]) {
    const m = start(style), p = m.position;
    assert.ok(p.owner.every((o) => o === NONE));
    assert.deepEqual(p.pouch, [Array(KINDS).fill(EACH), Array(KINDS).fill(EACH)]);
    assert.ok(m.legal().every((x) => x.do === "sow"));
    assert.equal(m.turn, 0);
  }
  assert.equal(start("ours").position.rule.size, 4);
  assert.equal(start("hex").position.rule.size, 5);
  assert.equal(start("ours", "g", { rounds: 16 }).position.rounds, 16);
  // with the swap on, the first sow may go on any cell of the bed; after it, Capo sows on any empty rim cell and Traditional only on your own home beds
  const capo = start("ours"), g = bedOf(4);
  assert.equal(new Set(capo.legal().map((x) => x.to)).size, g.size - 7);
  capo.play({ do: "sow", kind: 0, to: g.cells.findIndex(([q, r]) => q === 2 && r === 0) });
  assert.ok(capo.legal().every((x) => x.do === "swap" || g.rim[x.to]));
  // the old Traditional: no swap, and the first plant on one of your own home beds
  const trad = start("hex"), h = bedOf(5);
  assert.ok(trad.legal().every((x) => h.home[0][x.to]));
  trad.play(trad.legal()[0]);
  assert.ok(!inList(trad.legal(), { do: "swap" }));
  assert.ok(trad.legal().every((x) => x.do !== "sow" || h.home[1][x.to]));
  const off = start("custom", "g", { swap: false, opening: "home" });
  assert.ok(off.legal().every((x) => h.home[0][x.to]), "opening home: the first plant on your own beds");
  assert.equal(new Set(start("custom", "g", { swap: false }).legal().map((x) => x.to)).size, h.size - 7, "opening any: anywhere, swap or not");
});

test("a shift goes in a straight line through empty cells, never into the pond, and may end on a plant it overgrows", () => {
  // Reed at (3,0); Sedge (overgrown by Reed) of the rival at (4,0) on the rim; Thistle (which overgrows Reed) of the rival at (3,-1)
  const { p, at } = made([[3, 0, 0, 0], [4, -1, 1, 2], [2, 1, 1, 3]], { style: "hex" });
  const to = movesFor(p, 0, { sow: false }).filter((m) => m.from === at(3, 0)).map((m) => m.to);
  assert.ok(to.includes(at(4, -1)), "it may overgrow the Sedge");
  assert.ok(!to.includes(at(2, 1)), "it may not take the Thistle");
  assert.ok(to.includes(at(2, 0)) && !to.includes(at(1, 0)), "a shift towards the pond stops at its edge");
  assert.ok(to.every((c) => !bedOf(5).pond[c]));
  const { position: q, events } = step(p, { do: "shift", from: at(3, 0), to: at(4, -1) });
  assert.equal(q.owner[at(4, -1)], 0);
  assert.equal(q.kind[at(4, -1)], 0);
  assert.equal(q.owner[at(3, 0)], NONE);
  assert.equal(q.pouch[1][2], EACH, "the Sedge is back in its owner's pouch");
  assert.equal(q.took[0], 1);
  assert.ok(events.some((e) => e.kind === "overgrow" && e.was === 1 && e.lost === 2));
});

test("links join two plants of linking kinds on one line with nothing between; a rival plant or the pond blocks them", () => {
  const { p, at } = made([[2, 0, 0, 0], [4, 0, 0, 1]]);
  assert.equal(linksOf(p, 0).length, 1);
  const blocked = structuredClone(p);
  blocked.owner[at(3, 0)] = 1; blocked.kind[at(3, 0)] = 4;
  assert.equal(linksOf(blocked, 0).length, 0);
  const same = made([[2, 0, 0, 0], [4, 0, 0, 0]]).p;
  assert.equal(linksOf(same, 0).length, 0, "two Reeds do not link");
  const across = made([[2, 0, 0, 0], [-2, 0, 0, 1]]).p;
  assert.equal(linksOf(across, 0).length, 0, "no line crosses the pond");
});

/** The six corners of the ring of cells two from the middle, with kinds that link all the way round. */
const SIX = [[2, 0], [0, 2], [-2, 2], [-2, 0], [0, -2], [2, -2]];
test("a chain right round the pond is a ring, and wins; a chain that does not go round is not", () => {
  const { p } = made(SIX.map(([q, r], i) => [q, r, 0, i % 2]));
  assert.equal(linksOf(p, 0).length, 6);
  assert.equal(ringOf(p, 0).length, 6);
  assert.equal(meterOf(p, 0).parts, 6);
  const open = made(SIX.slice(0, 5).map(([q, r], i) => [q, r, 0, i % 2])).p;
  assert.equal(ringOf(open, 0), null);
  assert.ok(meterOf(open, 0).parts < 6);
  // a closed loop beside the pond that does not go round it: a small triangle of lines on the rim side
  const side = made([[2, 0, 0, 0], [3, 0, 0, 1], [3, -1, 0, 0], [2, -1, 0, 1]]).p;
  assert.equal(linksOf(side, 0).length, 4);
  assert.equal(ringOf(side, 0), null, "a loop beside the pond is not a ring");
  // the last plant of the ring, sown: the game ends and that gardener wins
  const near = made([...SIX.slice(0, 5).map(([q, r], i) => [q, r, 0, i % 2])]);
  const g = bedOf(4), c = g.cells.findIndex(([a, b]) => a === 2 && b === -2);
  const done = step(near.p, { do: "sow", kind: 1, to: c }); // not a rim cell, so not a legal sow in Capo: the rules here only check the ring
  assert.deepEqual(done.position.over.winners, [0]);
  assert.ok(done.events.some((e) => e.kind === "ring"));
});

test("a ring in one move is called, and a shift that makes a new link earns a free sow", () => {
  // five plants of a ring, the sixth corner empty, and a Fern one step away on the line to it
  const { p, at } = made([...SIX.slice(0, 5).map(([q, r], i) => [q, r, 0, i % 2]), [3, -3, 0, 1]], { seat: 1 });
  const close = closers(p, 0);
  assert.ok(close.some((m) => m.do === "shift" && m.from === at(3, -3) && m.to === at(2, -2)));
  // the rival moves; the game then says the first gardener can close
  const q = step(p, { do: "sow", kind: 0, to: at(-4, 4) }, true);
  assert.ok(q.events.some((e) => e.kind === "threat" && e.seat === 0));
  assert.equal(q.position.warned[0], 1);
  // a shift that makes a link and does not close: one free sow, or a skip
  const { p: f, at: fa } = made([[2, 0, 0, 0], [4, -1, 0, 1]]);
  assert.equal(linksOf(f, 0).length, 0);
  const r = step(f, { do: "shift", from: fa(4, -1), to: fa(4, 0) });
  assert.ok(r.events.some((e) => e.kind === "link"));
  assert.equal(r.position.free, true);
  assert.equal(r.position.seat, 0);
  const list = garden.moves(r.position);
  assert.ok(list.every((m) => m.do === "sow" || m.do === "skip"));
  assert.ok(inList(list, { do: "skip" }));
  const after = step(r.position, { do: "skip" }).position;
  assert.equal(after.seat, 1);
  assert.equal(after.free, false);
});

test("the second gardener may swap after the first sow: the plant turns a sixth round and changes hands", () => {
  const m = start("custom", "swap", { swap: true, opening: "home" }), home = bedOf(5).home[0];
  m.play(m.legal().find((x) => home[x.to]));
  const before = m.position, sown = before.owner.findIndex((o) => o === 0);
  assert.ok(inList(m.legal(), { do: "swap" }));
  m.play({ do: "swap" });
  const p = m.position, g = bedOf(5);
  assert.equal(p.owner[g.turn[sown]], 1);
  assert.equal(p.kind[g.turn[sown]], before.kind[sown]);
  assert.ok(g.home[1][g.turn[sown]], "it stands on the second gardener's home bed");
  assert.equal(p.owner.filter((o) => o === 0).length, 0);
  assert.deepEqual(p.pouch[1], before.pouch[0]);
  assert.equal(m.turn, 0);
  assert.equal(p.done, 1, "the swap is not counted among the turns");
  assert.equal(p.round, 1);
  assert.ok(!inList(m.legal(), { do: "swap" }), "only once");
  const off = start("custom", "noswap", { swap: false });
  off.play(off.legal()[0]);
  assert.ok(!inList(off.legal(), { do: "swap" }));
});

test("at the limit the count decides: links in Traditional, points in Capo, and equal shares", () => {
  const { p } = made([[2, 0, 0, 0], [4, 0, 0, 1], [-2, 0, 1, 2], [-4, 0, 1, 3]], { done: 47, seat: 1, rounds: 24, took: [2, 0] });
  assert.equal(scoreOf(p, 0), 1 + 4);
  assert.equal(scoreOf(p, 1), 1);
  const end = step(p, { do: "pass" }).position;
  assert.deepEqual(end.over.winners, [0]);
  assert.match(end.over.why, /points/);
  const tie = structuredClone(p);
  tie.took = [0, 0];
  assert.deepEqual(step(tie, { do: "pass" }).position.over.winners, [0, 1]);
  const links = structuredClone(tie);
  links.rule.score = "links";
  assert.match(step(links, { do: "pass" }).position.over.why, /links/);
  // Traditional: the first gardener adds 1 at the count, as the second has the last move, and equal counts are shared (tuned by the bot series,
  // not the second gardener's as before)
  assert.equal(start("hex").position.rule.first, 1);
  assert.equal(start("hex").position.rule.tie, "shared");
  assert.equal(start("ours").position.rule.first, 0);
  assert.equal(start("ours").position.rule.tie, "shared");
  links.rule.first = 1;
  assert.equal(scoreOf(links, 0), 2);
  assert.deepEqual(step(links, { do: "pass" }).position.over.winners, [0]);
  const even = structuredClone(links);
  even.rule.tie = "second";
  even.rule.first = 0;
  const done = step(even, { do: "pass" }).position.over;
  assert.deepEqual(done.winners, [1]);
  assert.match(done.why, /second gardener/);
});

test("the rules are whole numbers and the same every time: a seed and the move list replay to the same garden", () => {
  for (const style of ["ours", "classic"]) {
    const options = { style, rounds: 16 }, tiers = style === "ours" ? ["easy", "normal"] : ["easy", "easy"]; // short, for time: the hard and normal bots have their own tests
    const m = botGame(garden, choose, { seed: `replay-${style}`, options, tiers });
    ended(m, 2);
    replays(m, [garden]);
    sameEachStep(m);
    const again = botGame(garden, choose, { seed: `replay-${style}`, options, tiers });
    assert.equal(again.save(), m.save());
  }
});

test("bots of every tier play legal, complete games at both rule sets and in Custom", () => {
  const games = [["ours", {}, ["easy", "easy"]], ["ours", { rounds: 16 }, ["normal", "hard"]], ["ours", {}, ["normal", "normal"]], ["custom", { ...HEX }, ["normal", "easy"]], ["custom", { size: 4, sowing: "beds", reach: 4, overgrow: "removed", limit: 16, score: "points", bonus: false }, ["hard", "normal"]], ["custom", { size: 5, overgrow: "off", limit: 16 }, ["easy", "normal"]]];
  for (const [style, over, tiers] of games) {
    for (const seed of ["a"]) {
      const m = botGame(garden, choose, { seed: `${style}-${seed}`, options: { style, ...over }, tiers, each: (x, move) => { assert.ok(x.position.pouch.every((k) => k.every((n) => n >= 0 && n <= EACH))); assert.ok(move); } });
      const r = ended(m, 2);
      assert.ok(m.list.length <= 2 * 2 * m.position.rounds + 2 * m.position.rounds, "within the limit, free sows included");
      assert.ok(typeof r.why === "string");
    }
  }
});

test("a bot takes a ring when it can, and stops one when it must", () => {
  const { p, at } = made([...SIX.slice(0, 5).map(([q, r], i) => [q, r, 0, i % 2]), [3, -3, 0, 1]]);
  const d = chance(seedState("ring"));
  for (const tier of TIERS) {
    const m = choose(p, d, tier);
    assert.ok(ringOf(step(p, m).position, 0), `${tier} closes the ring`);
  }
  // the rival's turn: a normal or hard bot keeps the ring from closing
  // the rival has one Clover beside the Fern, which it overgrows: that is the only way to stop the ring
  const them = structuredClone(p);
  them.seat = 1;
  them.owner[at(4, -4)] = 1; them.kind[at(4, -4)] = 4; them.pouch[1][4] -= 1;
  them.pouch[0] = [0, 0, 0, 0, 0]; // nothing left to sow, or a rim cell would close a larger ring
  them.rule.overgrow = "removed"; // and the Fern gone for good, or it would be sown again
  assert.equal(closers(them, 0).length, 1);
  for (const tier of ["normal", "hard"]) {
    const m = choose(them, d, tier), q = step(them, m).position;
    if (q.over) continue;
    assert.equal(closers(q, 0).length, 0, `${tier} blocks: ${JSON.stringify(m)} at ${at(2, -2)}`);
  }
  assert.ok(value(p, 0) > value(p, 1));
});

test("a link reaches no further than the span", () => {
  // Reed and Fern four apart on one line, then five apart
  const four = made([[-2, -2, 0, 0], [2, -2, 0, 1]], { style: "custom" }).p, five = made([[-3, -2, 0, 0], [2, -2, 0, 1]], { style: "custom" }).p;
  four.rule = { ...four.rule, span: 4 }; five.rule = { ...five.rule, span: 4 };
  assert.equal(linksOf(four, 0).length, 1);
  assert.equal(linksOf(five, 0).length, 0);
  five.rule = { ...five.rule, span: 10 };
  assert.equal(linksOf(five, 0).length, 1);
});

test("hedges: the rival may not sow on, shift onto or across the cells under a link; the owner may, and an overgrowth still breaks it", () => {
  // the first gardener's Reed and Fern on the rim, three cells apart; the rival's Thistle beside the line, and its Clover on the rim further along
  const { p, at } = made([[4, -4, 0, 0], [4, -1, 0, 1], [3, -2, 1, 3], [4, 0, 1, 4]]);
  assert.equal(p.rule.hedge, true, "Capo has hedges");
  const under = [at(4, -3), at(4, -2)], hedged = hedgesOf(p, 0);
  assert.deepEqual(under.map((c) => hedged[c]), [1, 1]);
  const rival = { ...p, seat: 1 };
  assert.ok(under.every((c) => !sowable(rival, 1).includes(c)), "the rival cannot sow under the hedge");
  assert.ok(under.every((c) => sowable(p, 0).includes(c)), "the owner can");
  assert.ok(!shiftsFrom(rival, at(3, -2)).some((c) => under.includes(c)), "nor shift onto it");
  // without hedges the rival may block
  const open = structuredClone(p);
  open.rule.hedge = false;
  assert.ok(sowable({ ...open, seat: 1 }, 1).includes(at(4, -2)));
  // the rival Clover overgrows the Fern (Clover is two steps on from... Clover overgrows Fern): the link is gone
  assert.ok(overgrows(4, 1));
  const q = step(rival, { do: "shift", from: at(4, 0), to: at(4, -1) }).position;
  assert.equal(linksOf(q, 0).length, 0);
});

test("a free sow after any new link in Capo, but the free sow earns none; after a shift only, where the switch says so", () => {
  const { p, at } = made([[4, -4, 0, 0]]);
  assert.equal(p.rule.bonus, "any");
  const r = step(p, { do: "sow", kind: 1, to: at(4, 0) });
  assert.ok(r.events.some((e) => e.kind === "link") && r.events.some((e) => e.kind === "free"));
  assert.equal(r.position.free, true);
  // the free sow makes a link too: no second free sow
  const z = step(r.position, { do: "sow", kind: 4, to: at(0, -4) });
  assert.ok(z.events.some((e) => e.kind === "link"));
  assert.equal(z.position.free, false);
  assert.equal(z.position.seat, 1);
  const trad = made([[4, -4, 0, 0]]).p;
  trad.rule = { ...trad.rule, bonus: true };
  const t = step(trad, { do: "sow", kind: 1, to: at(4, 0) });
  assert.ok(t.events.some((e) => e.kind === "link"));
  assert.equal(t.position.free, false, "a sow earns nothing when only shifts do");
});

test("the ring gap: plants still wanted for a ring, and the hard bot's reading", () => {
  const ring5 = made([...SIX.slice(0, 5).map(([q, r], i) => [q, r, 0, i % 2])]).p;
  assert.equal(gapOf(ring5, 0), 1, "one more plant: on the sixth corner, or on the rim where two long lines meet");
  assert.equal(gapOf(ring5, 1), 6, "a gardener with no plants is far from one");
  const four = made([...SIX.slice(0, 4).map(([q, r], i) => [q, r, 0, i % 2])]).p, one = made([[2, 0, 0, 0]]).p;
  assert.ok(gapOf(one, 0) > gapOf(four, 0));
  // a rival plant on the sixth corner, and on the lines into it: the ring must go round some other way
  const blocked = made([...SIX.slice(0, 5).map(([q, r], i) => [q, r, 0, i % 2]), [2, -2, 1, 3]]).p;
  assert.ok(gapOf(blocked, 0) > gapOf(ring5, 0));
  assert.ok(value(ring5, 0) > value(four, 0));
});

test("the hint is the hard bot's move, legal, with one plain sentence on why", () => {
  const { p, at } = made([...SIX.slice(0, 5).map(([q, r], i) => [q, r, 0, i % 2]), [3, -3, 0, 1]]);
  const h = hint(p, chance(seedState("hint")));
  assert.ok(inList(garden.moves(p), h.move));
  assert.match(h.why, /closes the ring/);
  // the rival can close: the hint stops it
  const them = structuredClone(p);
  them.seat = 1;
  them.owner[at(4, -4)] = 1; them.kind[at(4, -4)] = 4; them.pouch[1][4] -= 1;
  them.pouch[0] = [0, 0, 0, 0, 0];
  them.rule.overgrow = "removed";
  const b = hint(them, chance(seedState("hint")));
  assert.match(b.why, /stops the ring/);
  assert.equal(closers(step(them, b.move).position, 0).length, 0);
  for (const m of garden.moves(start("ours").position).slice(0, 5)) assert.ok(typeof explain(start("ours").position, m) === "string");
  assert.ok(!/\u2014/.test(explain(p, h.move)), "no long dashes");
});

test("the swap follows the book: the bot swaps an opening that favours its maker, declines one that does not, and opens near even", () => {
  const capo = start("ours", "book"), g = bedOf(4), d = chance(seedState("book"));
  const cell = (k) => g.cells.findIndex((_, i) => !g.pond[i] && openingOf(capo.position, i) === k);
  const after = (k) => { const m = start("ours", "book"); m.play({ do: "sow", kind: 0, to: cell(k) }); return m.position; };
  const strong = Object.keys(BOOK.ours).map(Number).find((k) => BOOK.ours[k] > 60), weak = Object.keys(BOOK.ours).map(Number).find((k) => BOOK.ours[k] < 40);
  assert.deepEqual(choose(after(strong), d, "normal"), { do: "swap" });
  assert.notDeepEqual(choose(after(weak), d, "normal"), { do: "swap" });
  assert.notDeepEqual(choose(after(strong), d, "gentle"), { do: "swap" }, "the lesson's bot never swaps");
  // the opening: the bot picks one the book finds within a point of the nearest to even
  const near = Math.min(...Object.values(BOOK.ours).map((v) => Math.abs(v - 50)));
  for (let i = 0; i < 6; i++) {
    const m = choose(capo.position, chance(seedState(`open ${i}`)), "normal");
    assert.ok(Math.abs(BOOK.ours[openingOf(capo.position, m.to)] - 50) <= near + 1);
  }
});

test("the lesson: its rules are a real Custom game, and the gentle bot takes nothing and never swaps", () => {
  const options = { style: "custom", size: 4, sowing: "rim", reach: 2, span: 10, bonus: "any", overgrow: "pouch", limit: 16, score: "points", swap: false, called: true, hedge: true, first: 0, tie: "shared" };
  const m = createMatch(garden, { seed: "lesson 1", options });
  // the learner sows the first kind it can on the first cell it can, and shifts when it cannot
  while (m.turn !== null) {
    if (m.turn === 0) { const all = m.legal(); m.play(all.find((x) => x.do === "sow") || all.find((x) => x.do === "skip") || all[0]); continue; }
    const before = m.position.took[1], events = m.play(choose(m.position, chance(seedState(`${m.seed}/${m.list.length}`)), "gentle"));
    assert.equal(m.position.took[1], before, "the gentle bot overgrows nothing");
    assert.ok(!events.some((e) => e.kind === "ring" && e.seat === 1 && m.position.round < 12), "and closes no ring early");
  }
  ended(m, 2);
});

// ---- rules 3: Traditional as the original, the Stone and the Stake, and the new Custom switches ----
const ruleOf = (style, extra = {}) => start(style, "g", extra).position.rule;
/** A bed with the rule set's own switches (and the Stone and Stake in hand when it has pieces). */
function rigged(extra, plants, { style = "custom", ...over } = {}) {
  const r = made(plants, { style, rule: ruleOf(style, extra), ...over });
  if (r.p.rule.pieces) r.p.held = [[1, 1], [1, 1]];
  return r;
}
const sowAt = (p, at) => movesFor(p, p.seat).filter((m) => m.do === "sow" && m.to === at);

test("rules 3: Traditional shifts by kind, REACH cells, and Capo and the other switches keep their old number", () => {
  assert.deepEqual(REACH, [2, 3, 4, 2, 3]);
  for (let k = 0; k < KINDS; k++) {
    const { p, at } = made([[-1, -3, 0, k]], { style: "hex" }), c = at(-1, -3), along = shiftsFrom(p, c).filter((x) => at(-1 + 1, -3) === x || [1, 2, 3, 4, 5].some((n) => at(-1 + n, -3) === x));
    assert.equal(along.length, REACH[k], `${PLANTS[k]} goes ${REACH[k]}`);
  }
  assert.equal(typeof ruleOf("ours").reach, "number");
  assert.equal(ruleOf("hex").reach, "kind");
});

test("rules 3: a Stone is no one's, stops a sow, a shift and a link, and is set in place of a free sow", () => {
  const { p, at } = rigged({ pieces: true, sowing: "rim" }, [[0, -5, 0, 0], [2, -5, 0, 1]]);
  assert.equal(linksOf(p, 0).length, 1);
  const free = { ...structuredClone(p), free: true };
  const moves = garden.moves(free);
  assert.ok(moves.some((m) => m.do === "stone" && m.to === at(1, -5)) && moves.some((m) => m.do === "stake" && m.to === at(0, -5)));
  assert.ok(!moves.some((m) => m.do === "stake" && m.to === at(1, -5)), "a Stake goes on your own plant only");
  const r = step(free, { do: "stone", to: at(1, -5) }).position;
  assert.equal(r.owner[at(1, -5)], STONE);
  assert.deepEqual(r.held[0], [0, 1]);
  assert.equal(r.seat, 1);
  assert.equal(linksOf(r, 0).length, 0, "no link runs across a Stone");
  assert.ok(!sowable(r, 1).includes(at(1, -5)) && !sowable(r, 0).includes(at(1, -5)));
  assert.ok(!shiftsFrom(r, at(0, -5)).includes(at(1, -5)) && !shiftsFrom(r, at(0, -5)).includes(at(2, -5)), "no shift onto or across it");
  assert.ok(!garden.moves({ ...structuredClone(r), free: true, seat: 0 }).some((m) => m.do === "stone"), "the Stone is used once");
  assert.equal(garden.moves({ ...structuredClone(p), free: true }).some((m) => m.do === "stone"), true);
  assert.ok(!movesFor(rigged({ sowing: "rim" }, [[0, -5, 0, 0]]).p, 0, { piece: true }).some((m) => m.do === "stone"), "no pieces, no Stone");
});

test("rules 3: a Stake keeps a plant from being overgrown and moves with it", () => {
  const { p, at } = rigged({ pieces: true, sowing: "rim" }, [[-1, -3, 0, 0], [1, -3, 1, 2]]);
  assert.ok(shiftsFrom(p, at(-1, -3)).includes(at(1, -3)), "Reed overgrows Sedge");
  const free = { ...structuredClone(p), free: true, seat: 1 };
  const s = step(free, { do: "stake", to: at(1, -3) }).position;
  assert.equal(s.stake[1], at(1, -3));
  assert.deepEqual(s.held[1], [1, 0]);
  assert.ok(!shiftsFrom(s, at(-1, -3)).includes(at(1, -3)), "a staked plant is not overgrown");
  const m = step({ ...s, seat: 1 }, { do: "shift", from: at(1, -3), to: at(1, -2) }).position;
  assert.equal(m.stake[1], at(1, -2), "the Stake moves with the plant");
});

test("rules 3: the bonus is a choice of sow, Stone, Stake or skip, and only with pieces", () => {
  const w = rigged({ pieces: true, sowing: "rim" }, [[0, -5, 0, 0]]).p, off = rigged({ sowing: "rim" }, [[0, -5, 0, 0]]).p;
  const kinds = (p) => new Set(garden.moves({ ...structuredClone(p), free: true }).map((m) => m.do));
  assert.deepEqual([...kinds(w)].sort(), ["skip", "sow", "stake", "stone"]);
  assert.deepEqual([...kinds(off)].sort(), ["skip", "sow"]);
  // a sow that makes a link offers the choice
  const { p, at } = rigged({ pieces: true, sowing: "rim", bonus: "any" }, [[0, -5, 0, 0]]);
  const r = step(p, { do: "sow", kind: 1, to: at(1, -5) }).position;
  assert.equal(r.free, true);
  assert.ok(garden.moves(r).some((m) => m.do === "stake"));
});

test("rules 3: entry gates: only the corner cell of your own corners, shut by a plant of either side", () => {
  const { p } = rigged({ entry: "gates" }, []), g = bedOf(p.rule.size);
  for (const s of [0, 1]) {
    const open = sowable(p, s);
    assert.ok(open.length > 0 && open.every((c) => g.gate[s][c]));
    assert.equal(open.length, g.gate[s].filter(Boolean).length);
  }
  const gate = sowable(p, 0)[0], shut = rigged({ entry: "gates" }, [[...g.cells[gate], 1, 0]]).p;
  assert.ok(!sowable(shut, 0).includes(gate));
});

test("rules 3: facing: no move leaves two opposed kinds on a line with nothing between, but a shift that overgrows is let off", () => {
  const rows = [[0, -5, 1, 0]], on = rigged({ facing: true, sowing: "rim" }, rows), off = rigged({ sowing: "rim" }, rows);
  const at = on.at(2, -5);
  assert.equal(sowAt(on.p, at).filter((m) => m.kind === 2).length, 0, "Sedge facing Reed is barred");
  assert.equal(sowAt(off.p, at).filter((m) => m.kind === 2).length, 1);
  assert.ok(sowAt(on.p, at).some((m) => m.kind === 1), "a linking kind is let be");
  const stone = rigged({ facing: true, sowing: "rim", pieces: true }, [[0, -5, 1, 0]]);
  stone.p.owner[stone.at(1, -5)] = STONE;
  assert.equal(sowAt(stone.p, at).filter((m) => m.kind === 2).length, 1, "a Stone between them is something between");
  const over = rigged({ facing: true }, [[-1, -3, 0, 0], [1, -3, 1, 2]]);
  assert.ok(movesFor(over.p, 0).some((m) => m.do === "shift" && m.to === over.at(1, -3)), "overgrowing is let off");
});

test("rules 3: end reserve: the count also comes when a gardener ends a turn with an empty pouch", () => {
  const go = (end) => rigged({ end, sowing: "rim", limit: 40 }, [[0, -5, 0, 0]], { pouch: [[1, 0, 0, 0, 0], [3, 3, 3, 3, 3]] });
  const r = step(go("reserve").p, { do: "sow", kind: 0, to: go("reserve").at(3, -5) }).position;
  assert.ok(r.over, "the pouch ran empty");
  assert.doesNotMatch(r.over.why, /ring/);
  assert.ok(!step(go("limit").p, { do: "sow", kind: 0, to: go("limit").at(3, -5) }).position.over);
});

test("rules 3: ring off: closing a ring no longer wins", () => {
  const SIXR = [...SIX.slice(0, 5).map(([q, r], i) => [q, r, 0, i % 2])];
  const on = made(SIXR, { style: "custom", rule: ruleOf("custom", { sowing: "rim" }) }), off = made(SIXR, { style: "custom", rule: ruleOf("custom", { sowing: "rim", ring: false }) });
  const c = on.at(2, -2);
  assert.ok(step(on.p, { do: "sow", kind: 1, to: c }).position.over, "with the ring on it wins");
  const r = step(off.p, { do: "sow", kind: 1, to: c });
  assert.ok(!r.position.over && !r.events.some((e) => e.kind === "ring"));
  assert.equal(closers(off.p, 0).length, 0);
});

test("rules 3: allows says what moves() says, for plain and piece moves, and refuses what is not a move", () => {
  for (const extra of [{ pieces: true, facing: true, entry: "gates" }, { pieces: true, sowing: "rim" }]) {
    const { p, at } = rigged(extra, [[0, -5, 0, 0], [2, -5, 0, 1], [3, -4, 1, 3]]);
    for (const free of [false, true]) {
      const q = { ...structuredClone(p), free }, list = garden.moves(q), key = (m) => JSON.stringify(m);
      for (const m of list) assert.ok(garden.allows(q, m), key(m));
      const cells = q.owner.length, tried = [];
      for (let to = 0; to < cells; to++) {
        tried.push({ do: "stone", to }, { do: "stake", to });
        for (let k = 0; k < KINDS; k++) tried.push({ do: "sow", kind: k, to });
        for (const from of [at(0, -5), at(2, -5), at(3, -4)]) tried.push({ do: "shift", from, to });
      }
      for (const m of tried) assert.equal(garden.allows(q, m), list.some((x) => key(x) === key(m)), key(m));
      assert.equal(garden.allows(q, { do: "stone", to: 0, extra: 1 }), false);
    }
  }
});

test("rules 3: bots play the new moves and say why; the gentle bot does not crash with pieces", () => {
  const { p, at } = rigged({ pieces: true, sowing: "rim" }, [[0, -5, 0, 0], [2, -5, 0, 1], [3, -5, 1, 2]], { free: true });
  for (const tier of [...TIERS, "gentle"]) {
    const m = choose(p, chance(seedState("t " + tier)), tier);
    assert.ok(garden.allows(p, m), `${tier}: ${JSON.stringify(m)}`);
  }
  for (const m of [{ do: "stone", to: at(1, -5) }, { do: "stake", to: at(0, -5) }]) assert.equal(typeof explain({ ...p, seat: 0 }, m), "string");
  const g = botGame(garden, choose, { seed: "pieces", options: { ...HEX, pieces: true }, tiers: ["easy", "normal"] });
  assert.ok(g.position.over, "a game with pieces finishes");
});
