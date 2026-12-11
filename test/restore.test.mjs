// SPDX-License-Identifier: AGPL-3.0-or-later
// Go back to a round in a table game against bots, and the branches kept (site/restore.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { canon, chance, createMatch, openSave as openCore, seedState } from "../src/core/index.js";
import { banners } from "../src/games/banners/rules.js";
import { choose } from "../src/games/banners/bot.js";
import { glass } from "../src/games/glass/rules.js";
import { choose as glassChoose } from "../src/games/glass/bot.js";
import { MOST, branchName, costOf, goBack, offered, openSave, packTree, pin, pointsOf, readTree, rebuild, rename, rows, saveWith, switchTo, treeFor } from "../site/restore.js";

const KINDS = ["you", "normal", "normal"];
/** A bot's move as the table asks for it (site/table.js next): dice from the seed and the number of moves so far. */
const botMove = (m, pick = choose) => pick(m.position, chance(seedState(`${m.seed}/${m.list.length}`)), "normal");
/** Play on until the game reaches round `round` (or ends, or `cap` moves): every seat, the person too, played as a bot would. */
function playTo(m, round, pick = choose, cap = 4000) {
  while (m.turn !== null && m.position.round < round && m.list.length < cap) m.play(botMove(m, pick));
  return m;
}
const start = (seed = "r1") => createMatch(banners, { seed, options: { seats: 3, style: "classic" } });
const sum = (p) => `Your land: ${p.owner.filter((o) => o === 0).length}.`;

test("the points are the start of each round at the person's turn, before the moment in hand", () => {
  const m = playTo(start(), 4), pts = pointsOf(m, KINDS);
  assert.ok(pts.length >= 3);
  assert.deepEqual(pts.map((p) => p.round), [...new Set(pts.map((p) => p.round))], "one point a round");
  for (const pt of pts) {
    assert.ok(pt.n < m.list.length);
    assert.equal(banners.turn(m.at(pt.n)), 0, "the person is to move");
    assert.ok(pt.n === 0 || banners.turn(m.at(pt.n - 1)) !== 0 || m.at(pt.n - 1).round !== pt.round, "it is the first such moment of its round");
  }
  // a seat played by a bot has no points
  assert.equal(pointsOf(m, ["normal", "normal", "normal"]).length, 0);
});

test("going back gives exactly the position at that round, and the match given is not changed", () => {
  const m = playTo(start(), 4), before = m.fingerprint(), pt = pointsOf(m, KINDS).find((p) => p.round === 2);
  const r = goBack(m, pt.n, sum);
  assert.equal(m.fingerprint(), before);
  assert.equal(r.match.list.length, pt.n);
  assert.equal(canon(r.match.position), canon(m.at(pt.n)));
  assert.equal(r.match.position.round, 2);
  const fresh = rebuild(banners, m, m.list.slice(0, pt.n));
  assert.equal(r.match.fingerprint(), fresh.fingerprint(), "the dice too, not only the board");
  assert.deepEqual(r.match.position, fresh.position);
});

test("continuing from a point is a fresh replay of the same moves: the same dice, the same bots, the same game", () => {
  const m = playTo(start("r2"), 5), pt = pointsOf(m, KINDS).find((p) => p.round === 2), back = goBack(m, pt.n, sum).match;
  const fresh = createMatch(banners, { seed: m.seed, options: m.options });
  for (const mv of m.list.slice(0, pt.n)) fresh.play(mv);
  for (let i = 0; i < 60 && back.turn !== null; i++) { back.play(botMove(back)); fresh.play(botMove(fresh)); assert.equal(back.fingerprint(), fresh.fingerprint(), `move ${pt.n + i + 1}`); }
  // played the same way again, the old line comes back move for move: no dice were spent by having played it once
  const again = goBack(m, pt.n, sum).match;
  while (again.list.length < m.list.length) again.play(botMove(again));
  assert.equal(canon(again.list), canon(m.list));
  assert.equal(again.fingerprint(), m.fingerprint());
});

test("go back, play differently, switch back: the first line is there exactly, and both are kept", () => {
  const m = playTo(start("r3"), 4), end = m.fingerprint(), pt = pointsOf(m, KINDS).find((p) => p.round === 1);
  const b = goBack(m, pt.n, sum).match;
  assert.equal(branchName(b), "Branch 2");
  // the person chooses otherwise: the last move the rules list, not the bot's
  const other = b.legal().map((x) => canon(x)).find((x) => x !== canon(m.list[pt.n]));
  b.play(JSON.parse(other));
  playTo(b, 3);
  const mid = b.fingerprint();
  assert.notEqual(mid, end);
  const listed = rows(b, sum);
  assert.deepEqual(listed.map((x) => [x.id, x.on]), [[1, false], [2, true]]);
  assert.equal(listed[0].round, 4);
  assert.equal(listed[0].moves, m.list.length);
  const one = switchTo(b, 1, sum).match;
  assert.equal(one.fingerprint(), end, "round 4 of the first line, exactly");
  assert.equal(canon(one.list), canon(m.list));
  const two = switchTo(one, 2, sum).match;
  assert.equal(two.fingerprint(), mid);
  assert.equal(switchTo(two, 2).why, "That branch is not there.");
  assert.equal(switchTo(two, 9).why, "That branch is not there.");
});

test("at most eight branches: the oldest unpinned is dropped, with its name said first; all pinned, it cannot be done", () => {
  let m = playTo(start("r4"), 3);
  const n = pointsOf(m, KINDS)[0].n;
  let t = 0;
  const at = () => `2026-12-03T10:00:${String(t++).padStart(2, "0")}Z`;
  for (let i = 0; i < MOST - 1; i++) { m = goBack(m, n, sum, at()).match; playTo(m, 2); }
  assert.equal(treeFor(m).list.length, MOST);
  assert.deepEqual(costOf(m), { name: "Branch 1" });
  const r = goBack(m, n, sum, at());
  assert.equal(r.dropped, "Branch 1");
  assert.equal(treeFor(r.match).list.length, MOST);
  assert.ok(!treeFor(r.match).list.some((b) => b.id === 1));
  // a pinned branch is passed over
  m = r.match; playTo(m, 2);
  pin(m, 2, true);
  assert.deepEqual(costOf(m), { name: "Branch 3" });
  for (const b of treeFor(m).list) pin(m, b.id, true);
  assert.ok(costOf(m).why);
  assert.ok(goBack(m, n, sum).why);
  rename(m, 3, "  The cautious line  ");
  rename(m, 4, "   ");
  assert.equal(rows(m).find((b) => b.id === 3).name, "The cautious line");
  assert.equal(rows(m).find((b) => b.id === 4).name, "Branch 4");
});

test("not offered in live or link play, nor on the clock, nor in a replay or a lesson; each says why or says nothing", () => {
  const base = { demo: false, watching: false, link: false, live: false, realtime: false, lesson: false, kinds: KINDS };
  assert.deepEqual(offered(base), { ok: true, why: "" });
  for (const k of ["link", "live"]) { const o = offered({ ...base, [k]: true }); assert.equal(o.ok, false); assert.match(o.why, /another person/); }
  const clock = offered({ ...base, realtime: true });
  assert.equal(clock.ok, false); assert.match(clock.why, /clock/);
  for (const k of ["demo", "watching", "lesson"]) assert.deepEqual(offered({ ...base, [k]: true }), { ok: false, why: "" });
  assert.deepEqual(offered({ ...base, kinds: ["normal", "easy"] }), { ok: false, why: "" });
});

test("old saves open with one branch, and a save with one branch is written as before", () => {
  const m = playTo(start("r5"), 3), text = m.save(), opened = openSave(text, [banners]).match;
  assert.deepEqual(rows(opened).map((b) => [b.id, b.name, b.on]), [[1, "Branch 1", true]]);
  assert.equal(saveWith(opened), text, "the same bytes as a save without branches");
  assert.equal(packTree(opened), undefined);
  // refusals read as the core's
  assert.throws(() => openSave("{}", [banners]), /not a saved game/);
  assert.throws(() => openSave('{"branches":1}', [banners]), /not a saved game/);
});

test("branches are kept in the save and in the kept game, and come back whole", () => {
  const m = playTo(start("r6"), 4), first = m.fingerprint(), pt = pointsOf(m, KINDS).find((p) => p.round === 2);
  const b = goBack(m, pt.n, sum).match;
  b.play(b.legal().at(-1));
  playTo(b, 3);
  rename(b, 1, "First try");
  pin(b, 1, true);
  const text = saveWith(b), f = JSON.parse(text);
  assert.ok(f.branches);
  const kept = f.branches.list.find((x) => x.id === 1);
  assert.ok(kept.keep <= pt.n + 1 && kept.tail.length === m.list.length - kept.keep, "only the moves after the two lines part");
  assert.equal(openCore(JSON.stringify({ ...f, branches: undefined }), [banners]).match.fingerprint(), b.fingerprint(), "the rest is a plain save");
  const back = openSave(text, [banners]).match;
  assert.equal(back.fingerprint(), b.fingerprint());
  assert.deepEqual(rows(back, sum), rows(b, sum));
  assert.equal(switchTo(back, 1).match.fingerprint(), first);
  // the kept game: the save as before, the branches beside it
  const again = readTree(JSON.parse(JSON.stringify(packTree(b))), openCore(b.save(), [banners]).match);
  assert.deepEqual(again, treeFor(b));
});

test("a damaged branch is let go, not the game; a damaged tree is one branch", () => {
  const m = playTo(start("r7"), 3), b = goBack(m, pointsOf(m, KINDS)[0].n, sum).match, f = JSON.parse(saveWith(b));
  f.branches.list[0].keep = 99999;
  const o = openSave(JSON.stringify(f), [banners]).match;
  assert.deepEqual(rows(o).map((x) => x.id), [2]);
  f.branches = { on: 7, list: [] };
  assert.deepEqual(rows(openSave(JSON.stringify(f), [banners]).match).map((x) => x.id), [1]);
  // moves the rules refuse: the switch says so and nothing changes
  const g = JSON.parse(saveWith(b));
  g.branches.list[0].tail = [{ do: "nonsense" }];
  const p = openSave(JSON.stringify(g), [banners]).match;
  assert.equal(switchTo(p, 1).why, "That branch could not be read.");
});

test("another game: Pastorale of Plenty goes back and on the same way", () => {
  const m = createMatch(glass, { seed: "g1", options: { seats: 3 } });
  playTo(m, 5, glassChoose);
  const pt = pointsOf(m, KINDS).find((p) => p.round === 3), b = goBack(m, pt.n).match;
  assert.equal(canon(b.position), canon(m.at(pt.n)));
  while (b.list.length < m.list.length) b.play(botMove(b, glassChoose));
  assert.equal(b.fingerprint(), m.fingerprint());
});
