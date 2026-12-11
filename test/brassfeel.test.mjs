// SPDX-License-Identifier: AGPL-3.0-or-later
// p65: Concerto of Conquest' feel. A battle throw by throw, the strength a turn brings and why, lands won whole or broken, the hand
// at a glance, a bot's turn in one line, and how the game turned, all read from real bot games.
import test from "node:test";
import assert from "node:assert/strict";
import { battleOf, battleText, handView, landShift, musterLine, musterParts, percent, shiftLine, storyFor, storyOf, tellTurn, turnOf } from "../site/bannersview.js";
import { chance, createMatch, seedState } from "../src/core/index.js";
import { NONE, banners, boardOf, cellsOf, muster, odds, wholeOf } from "../src/games/banners/rules.js";
import { choose } from "../src/games/banners/bot.js";

const NAMES = ["Ochre", "Rust", "Teal", "Plum", "Sky", "Moss"];
/** A bot game, every position kept. */
function game(seed, options, tiers = ["hard", "normal", "easy", "normal"], max = 5000) {
  const m = createMatch(banners, { seed, options }), steps = [];
  for (let i = 0; i < max && m.turn !== null; i++) {
    const before = m.position, move = choose(before, chance(seedState(`${seed}/${i}`)), tiers[before.seat % tiers.length]), events = m.play(move);
    steps.push({ before, after: m.position, events, move, n: m.list.length });
  }
  return { m, steps };
}
const games = [game("brass 1", { style: "classic", seats: 3, map: "isles" }), game("brass 2", { style: "ours", seats: 3 }), game("brass 3", { style: "classic", seats: 4, map: "grown" })];

test("a battle throw by throw: the losses add up to the fight's, the chance runs from before to after, and the end is named", () => {
  const seen = { taken: 0, held: 0, off: 0 };
  for (const { steps } of games) for (const { before, events } of steps) for (const e of events.filter((x) => x.kind === "fight")) {
    const bt = battleOf(before, e);
    assert.equal(bt.a0, before.str[e.from]);
    assert.equal(bt.d0, before.str[e.to]);
    assert.equal(bt.chance0, odds(before, e.from, e.to));
    assert.equal(bt.throws.length, e.rolls.length);
    assert.equal(bt.a0 - bt.a, e.lost.attacker, "the attacker's losses tick off to what the fight cost");
    assert.equal(bt.d0 - bt.d, e.lost.defender);
    let a = bt.a0, d = bt.d0;
    for (const t of bt.throws) { assert.ok(t.la >= 0 && t.ld >= 0); a -= t.la; d -= t.ld; assert.equal(t.a, a); assert.equal(t.d, d); assert.ok(t.chance >= 0 && t.chance <= 1000000); }
    assert.equal(bt.outcome, e.won ? "taken" : bt.a <= 1 ? "held" : "off");
    assert.equal(bt.chance1, e.won ? 1000000 : bt.outcome === "held" ? 0 : bt.throws.at(-1).chance);
    seen[bt.outcome]++;
    const text = battleText(bt, NAMES, "Here");
    assert.match(text, /throws?: /);
    assert.match(text, e.won ? /Here is taken\./ : bt.outcome === "held" ? /Here held\./ : /Broken off/);
    assert.doesNotMatch(text, /undefined|NaN/);
  }
  assert.ok(seen.taken > 50 && seen.held > 3, JSON.stringify(seen));
});

test("a turn's strength is said with its reasons, and the reasons add up", () => {
  let told = 0, lands = 0;
  for (const { steps } of games) for (const { after, events } of steps) for (const e of events.filter((x) => x.kind === "muster")) {
    const parts = musterParts(e, after);
    assert.equal(parts.reduce((n, [v]) => n + v, 0), e.all, "the parts add up to what is given");
    assert.deepEqual(muster(after, e.seat), { base: e.base, land: e.land, lands: e.lands, event: e.event, trail: e.trail, all: e.all });
    const line = musterLine(e, after, NAMES, 0);
    assert.match(line, e.seat === 0 ? /^You get \d+: / : /^\w+ gets \d+: /);
    if (e.lands) { lands++; assert.match(line, /for holding the /); }
    told++;
  }
  assert.ok(told > 30 && lands > 3, `${told} ${lands}`);
});

test("a land made whole or broken is found at the take that did it", () => {
  let whole = 0, broken = 0;
  for (const { steps } of games) for (const { before, after, events } of steps) for (const e of events.filter((x) => x.kind === "take")) {
    for (const s of landShift(e, after)) {
      if (s.kind === "whole") { whole++; assert.ok(wholeOf(after, e.seat).includes(s.k)); assert.ok(!wholeOf(before, e.seat).includes(s.k)); }
      else { broken++; assert.ok(wholeOf(before, s.seat).includes(s.k)); assert.ok(!wholeOf(after, s.seat).includes(s.k)); }
      assert.match(shiftLine(s, after, NAMES, e.seat), s.kind === "whole" ? /holds the .+ whole: \d+ more a turn\./ : /breaks \w+'s hold on the /);
    }
    // every land that changed hands whole at this take is named
    const b = boardOf(after), k = b.region[e.at];
    if (wholeOf(after, e.seat).includes(k)) assert.ok(landShift(e, after).some((s) => s.kind === "whole" && s.k === k));
    if (e.was !== NONE && wholeOf(before, e.was).includes(k)) assert.ok(landShift(e, after).some((s) => s.kind === "broken" && s.k === k));
  }
  assert.ok(whole > 3 && broken > 1, `${whole} ${broken}`);
});

test("the hand at a glance: each kind counted, and the best set's worth when one is ready", () => {
  let ready = 0;
  for (const { steps } of games) for (const { after } of steps.filter((_, i) => i % 7 === 0)) {
    for (let s = 0; s < after.seats; s++) {
      const v = handView(after, s);
      assert.equal(v.count.reduce((n, c) => n + c, 0), after.hands[s].length);
      if (v.best) { ready++; assert.match(v.line, new RegExp(`A set is ready, worth ${v.best.worth}\\.`)); }
      else assert.match(v.line, /No set yet|No cards/);
    }
  }
  assert.ok(ready > 3);
});

test("a bot's turn in one line: what it took and from whom, the lands it made whole, and what it holds", () => {
  let lines = 0;
  for (const { m, steps } of games) for (const { after, events, n } of steps) {
    const end = events.find((e) => e.kind === "done" || e.kind === "move");
    if (!end) continue;
    const turn = turnOf(m, n), start = turn.length ? turn[0].before : m.at(n - 1), seat = end.seat;
    const took = start.owner.filter((o, i) => o !== seat && after.owner[i] === seat).length;
    const line = tellTurn(start, after, seat, NAMES, 0);
    assert.match(line, new RegExp(`^${NAMES[seat]} took ${took ? `${took} province` : "no province"}`));
    assert.match(line, new RegExp(`Now ${cellsOf(after, seat)} provinces?\\.$`));
    if (seat !== 0 && start.owner.some((o, i) => o === 0 && after.owner[i] === seat)) assert.match(line, /from you|\d+ from you/);
    for (const k of wholeOf(after, seat).filter((x) => !wholeOf(start, seat).includes(x))) assert.ok(line.includes(`${boardOf(after).lands[k]}`));
    assert.doesNotMatch(line, /undefined|NaN/);
    for (const t of turn) assert.equal(t.before.seat, seat);
    lines++;
  }
  assert.ok(lines > 30);
});

test("how the game turned: who led, the turning-point battle by the winner, the land held longest", () => {
  for (const { m } of games) {
    assert.equal(m.turn, null, "played to the end");
    const st = storyOf(m);
    if (st.win >= 0) {
      assert.ok(m.position.over.winners.includes(st.win));
      if (st.turning) assert.equal(st.turning.seat, st.win, "the winner's own battle");
    }
    assert.ok(st.land.length > 1, "land over time, round by round");
    for (const r of st.land) assert.equal(r.land.length, m.position.seats);
    if (st.longest) { assert.ok(st.longest.rounds >= 1); assert.match(st.longest.name, /^the /); }
    const lines = storyFor(m, NAMES);
    assert.ok(lines.length >= 2);
    for (const l of lines) assert.doesNotMatch(l, /undefined|NaN|null/);
    if (st.turning) assert.ok(lines.some((l) => l.startsWith("The turning point: in round")));
  }
  assert.equal(percent(1000000), "100");
  assert.equal(percent(999000), "over 99");
  assert.equal(percent(1000), "under 1");
});
