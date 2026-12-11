// SPDX-License-Identifier: AGPL-3.0-or-later
// p62: Shanty of the Shores's feel. The pay at a turn's start, land cut off, a bot's turn in a line, and how the game turned.
import test from "node:test";
import assert from "node:assert/strict";
import { aheadLine, aheadOf, began, cutOff, fallen, payLine, payday, storyLines, storyOf, tellTurn, turnOf } from "../site/fableview.js";
import { createMatch } from "../src/core/match.js";
import { fable, cellsOf, groupsOf, territories } from "../src/games/fable/rules.js";
import { choose } from "../src/games/fable/bot.js";
import { chance, seedState } from "../src/core/index.js";

const NAMES = ["Ochre", "Rust", "Teal", "Plum"];
/** A bot game, every position kept: { m, steps: [{ before, after, events, move }] }. */
function game(seed, seats = 2, max = 900) {
  const m = createMatch(fable, { seed, options: { style: "classic", seats } }), steps = [];
  for (let i = 0; i < max && m.turn !== null; i++) {
    const before = m.position, move = choose(before, chance(seedState(`${seed}/${i}`)), "normal"), events = m.play(move);
    steps.push({ before, after: m.position, events, move, n: m.list.length });
  }
  return { m, steps };
}
const games = ["feel 1", "feel 2", "feel 3"].map((s, i) => game(s, 2 + (i % 2)));

test("the pay at a turn's start: what each village held, earned and paid comes to its purse now, or its units disband", () => {
  let paid = 0, broke = 0;
  for (const { steps } of games) for (const { before, after } of steps) {
    const rows = payday(before, after);
    if (began(before, after) < 0) { assert.deepEqual(rows, []); continue; }
    for (const r of rows) {
      if (r.broke.length) { broke++; assert.equal(r.now, 0); assert.ok(r.was + r.income - r.upkeep < 0); }
      else { paid++; assert.equal(r.now, r.was + r.income - r.upkeep, `${r.name}`); }
    }
    const line = payLine(rows);
    if (rows.length) assert.match(line, /^Income \d+, upkeep \d+, purse \d+\./);
  }
  assert.ok(paid > 20, "many paydays seen");
  assert.ok(broke >= 0);
});

test("a warning a turn ahead: a village that can pay next turn but not the one after", () => {
  const p = games[0].steps[30].after, t = territories(p, p.seat)[0];
  assert.ok(t);
  const q = { ...p, purse: [...p.purse], unit: [...p.unit] };
  const cell = t.cells.find((c) => c !== t.hall && !q.unit[c]);
  q.unit[cell] = 4; // a marshal's wages are more than the land earns
  const net = territories(q, q.seat).find((x) => x.hall === t.hall).net;
  assert.ok(net < 0);
  q.purse[t.hall] = -net; // enough for one turn, not two
  assert.equal(aheadOf(q, q.seat).length, 1);
  assert.match(aheadLine(q, q.seat), /pays out more than it earns\. Next turn it can pay; the turn after, its units disband\./);
  q.purse[t.hall] = -net * 3;
  assert.equal(aheadLine(q, q.seat), "");
});

test("land cut off: a split leaves the cut part without its purse; a take that cuts nothing leaves none", () => {
  let splits = 0, plain = 0;
  for (const { steps } of games) for (const { before, after, events } of steps) for (const e of events) {
    if (e.kind !== "take" || e.was < 0) continue;
    const cut = cutOff(before, after, e.was), was = fallen(before, e.at);
    assert.equal(was.seat, e.was);
    if (events.some((x) => x.kind === "split" && x.seat === e.was)) { splits++; assert.ok(cut.length > 0, "a split cuts something off"); }
    else if (!was.village) { plain++; assert.equal(cut.length, groupsOf(after, e.was).filter((g) => g.length === 1 && groupsOf(before, e.was).some((x) => x.length > 1 && x.includes(g[0]))).flat().length); }
    for (const c of cut) assert.equal(after.owner[c], e.was);
  }
  assert.ok(splits > 0 && plain > 0);
});

test("a bot's turn in one line, and the turn's moves read back from the match", () => {
  let told = 0;
  for (const { m, steps } of games) for (const { move, after, n, before } of steps) {
    if (move.do !== "end") continue;
    const list = turnOf(m, n);
    for (const x of list) assert.equal(x.before.seat, before.seat);
    const line = tellTurn(list, after, before.seat, NAMES);
    assert.ok(line.startsWith(NAMES[before.seat]) || /^Holds/.test(line) === false);
    assert.match(line, /Holds \d+ hex(es)?(, \d+ (more|fewer))?\.$/);
    assert.doesNotMatch(line, /undefined|NaN|\bnull\b/);
    told++;
  }
  assert.ok(told > 10);
});

test("how the game turned: the leader, the decisive fight and who held out longest", () => {
  let ended = 0;
  for (const { m } of games) {
    if (m.turn !== null) continue;
    ended++;
    const st = storyOf(m), lines = storyLines(st, NAMES);
    assert.ok(st.decisive, "a fight was fought");
    assert.ok(st.decisive.round >= 1 && st.decisive.was !== st.decisive.seat);
    assert.ok(lines.length >= 2);
    for (const l of lines) assert.doesNotMatch(l, /undefined|NaN|\bnull\b|  /);
    if (st.held?.round) assert.ok(st.held.round <= st.rounds);
    assert.equal(cellsOf(m.position, st.win) > 0, true);
    assert.ok(m.position.over.winners.includes(st.decisive.seat), "the decisive fight is the winner's");
  }
  assert.ok(ended > 0, "a game was played to its end");
});
