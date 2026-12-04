// SPDX-License-Identifier: AGPL-3.0-or-later
// A state hash in play: both sides send the fingerprint they reached at set points (every move by turns, every PRINT frames in
// real time) and compare. Games that part stop both sides at once, with both records kept; an older copy plays on unchecked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Refusal, SPLIT, chance, createMatch, createSession, openSave, seedState, splitFile } from "../src/core/index.js";
import { DELAY, PART_WAIT, PRINT, SUM, createLockstep } from "../src/core/lockstep.js";
import { banners } from "../src/games/banners/rules.js";
import { choose } from "../src/games/banners/bot.js";
import { inch, liveBoardFor } from "../src/games/inch/rules.js";
import { liveMovesOf } from "../src/games/inch/live.js";

const OPTIONS = { seats: 2 };
const pick = (m) => choose(m.position, chance(seedState(`${m.seed}/${m.list.length}`)), "easy");
let counter = 0;
const secret = () => (++counter).toString(16).padStart(32, "a");
const tick = () => new Promise((r) => setImmediate(r));

/** Two turn-play sides over a fake channel. old: a side that is an older copy (sends no fingerprints, knows no split).
 *  tamper(from, x): a message changed on the way, or null to lose it. print: a side's own fingerprint, for a fake engine. */
function pair({ tamper = null, old = null, print = {}, hold = false } = {}) {
  const sides = {}, notes = [], sent = { host: [], guest: [] };
  for (const side of ["host", "guest"]) {
    const me = { side, tm: createMatch(banners, { seed: "split", options: OPTIONS }), stopped: false, splits: [] };
    me.s = createSession({
      side, secret,
      owns: (seat) => (side === "host" ? seat === 0 : seat === 1),
      moved: async (mv) => { const n = me.tm.list.length; me.tm.play(mv, await me.s.salt(mv, n)); },
      dealt: (seed) => { me.tm = createMatch(banners, { seed, options: OPTIONS }); },
      adopt: (m) => { me.tm = openSave(m.save(), [banners]).match; },
      trouble: (text, stop) => { notes.push(`${side}: ${text}`); if (stop) { me.stopped = true; if (!hold) setImmediate(() => sides[side === "host" ? "guest" : "host"].s.detach()); } },
      ...(old === side ? {} : { split: (r) => { me.splits.push(r); me.stopped = true; } }),
      ...(print[side] ? { print: (m) => print[side](m) } : {}),
    });
    me.s.start(me.tm);
    sides[side] = me;
  }
  const quiet = (from, x) => (from === old && x.t === "print" ? null : x); // an older copy sends no fingerprints
  for (const [a, b] of [["host", "guest"], ["guest", "host"]]) {
    sides[a].s.attach((x) => {
      let y = quiet(a, JSON.parse(JSON.stringify(x)));
      if (y && tamper) y = tamper(a, y);
      if (!y) return;
      sent[a].push(y);
      setImmediate(() => { if (b === old && (y.t === "print" || y.t === "split")) return; sides[b].s.receive(y); });
    });
  }
  return { ...sides, notes, sent };
}
async function settle() { for (let i = 0; i < 20; i++) await tick(); }
async function playOn(p, moves) { await moves1(p, moves); await settle(); }
async function moves1(p, moves) {
  for (let k = 0; k < moves; k++) {
    const m = p.host.tm;
    if (m.turn === null || p.host.stopped || p.guest.stopped) return;
    const mover = m.turn === 0 ? p.host : p.guest, other = mover === p.host ? p.guest : p.host, n = mover.tm.list.length, mv = pick(mover.tm);
    let salt;
    try { salt = await mover.s.salt(mv, n); } catch (e) { if (e instanceof Refusal) return; throw e; }
    mover.tm.play(mv, salt);
    for (let i = 0; i < 50 && other.tm.list.length <= n && !other.stopped; i++) await tick();
  }
}

test("turns: two copies of the same game send a fingerprint after every move; all match, nothing stops", async () => {
  const p = pair();
  await settle();
  await playOn(p, 80);
  assert.deepEqual(p.notes, []);
  assert.deepEqual([p.host.splits, p.guest.splits], [[], []]);
  const n = p.host.tm.list.length;
  assert.ok(n >= 60, `moves: ${n}`);
  assert.equal(p.host.tm.fingerprint(), p.guest.tm.fingerprint());
  for (const side of ["host", "guest"]) {
    const prints = p.sent[side].filter((x) => x.t === "print");
    assert.ok(prints.length >= n, `${side} sent a fingerprint at every move: ${prints.length}`);
    assert.ok(prints.every((x) => typeof x.f === "string" && Number.isInteger(x.n)), "each with the move it was taken at");
  }
  assert.ok(p.host.s.up() && p.guest.s.up() && !p.host.s.parting);
});

test("turns: a move changed on the way parts the games; both stop at the next checkpoint with both records", async () => {
  let at = -1;
  const p = pair({
    tamper: (from, x) => {
      // the guest is told another move than the host played, once, past the deal
      if (from === "host" && x.t === "move" && at < 0 && x.n >= 6) { at = x.n; return { ...x, i: x.i === 0 ? 1 : 0 }; }
      return x;
    },
  });
  await settle();
  await playOn(p, 60);
  assert.ok(at >= 6, "a move was changed");
  for (const me of [p.host, p.guest]) {
    assert.equal(me.splits.length, 1, `${me.side} stopped once`);
    const r = me.splits[0];
    assert.equal(r.at, at + 1, "caught at the checkpoint right after that move");
    assert.equal(r.unit, "move");
    assert.ok(r.ours.f && r.theirs?.f && r.ours.f !== r.theirs.f, "both fingerprints, apart");
    assert.equal(typeof r.theirs.save, "string", "the other side's whole game came");
    assert.equal(openSave(r.ours.save, [banners]).match.list.length, at + 1);
    const file = JSON.parse(splitFile(r));
    assert.equal(file.split.at, at + 1);
    assert.equal(file.split.theirs.save, r.theirs.save);
    assert.equal(file.moves.length, at + 1);
    assert.ok(!me.s.up() && !me.s.parting && me.s.parted);
  }
  assert.equal(p.host.splits[0].theirs.save, p.guest.splits[0].ours.save, "each holds the other's record");
  assert.deepEqual(p.notes, [], "said once, by the page, with the line");
  assert.match(SPLIT, /no longer match, so it stopped here\. Both records are saved\./);
  // no further moves: a move now is refused, and one from the other side is not taken
  const n = p.host.tm.list.length;
  await assert.rejects(p.host.s.salt(p.host.tm.legal()[0], n), (e) => e instanceof Refusal);
  p.host.s.receive({ t: "move", n, i: 0, r: "c".repeat(32) });
  assert.equal(p.host.s.match.list.length, at + 1);
});

test("turns: a fake engine difference on one side is caught where it begins, on both sides", async () => {
  let from = -1;
  const p = pair({ print: { guest: (m) => { if (m.list.length >= 11 && from < 0) from = m.list.length; return m.list.length >= 11 ? "0".repeat(16) : m.fingerprint(); } } });
  await settle();
  await playOn(p, 40);
  assert.equal(from, 11);
  for (const me of [p.host, p.guest]) {
    assert.equal(me.splits.length, 1, me.side);
    assert.equal(me.splits[0].at, 11);
    assert.ok(me.splits[0].theirs.save, `${me.side} has the other's record`);
  }
  assert.ok(p.host.tm.list.length <= 12, "no further moves");
});

test("turns: an older copy sends no fingerprints; play goes on as before, with nothing said", async () => {
  const p = pair({ old: "guest" });
  await settle();
  await playOn(p, 60);
  assert.deepEqual(p.notes, []);
  assert.deepEqual([p.host.splits, p.guest.splits], [[], []]);
  assert.ok(p.host.tm.list.length >= 50);
  assert.equal(p.host.tm.fingerprint(), p.guest.tm.fingerprint());
  assert.equal(p.sent.guest.filter((x) => x.t === "print").length, 0);
});

test("turns: when the other side's record never comes (an older copy), this side's is kept alone after the wait", async () => {
  // hold: the older copy's own stop does not close the channel here, so this side's wait is what ends it
  const p = pair({ old: "guest", hold: true, print: { host: (m) => (m.list.length >= 9 ? "1".repeat(16) : m.fingerprint()) } });
  await settle();
  await playOn(p, 30);
  // the fingerprint in the older copy's commitment shows the split; no record comes back, so the page gives up waiting
  assert.ok(p.host.s.parting && !p.host.s.up());
  assert.equal(p.host.splits.length, 0);
  p.host.s.detach();
  assert.equal(p.host.splits.length, 1);
  assert.equal(p.host.splits[0].at, 9);
  assert.equal(p.host.splits[0].theirs.save, undefined);
  assert.ok(JSON.parse(splitFile(p.host.splits[0])).split.theirs.f);
});

// real time
const TWO = { style: "custom", live: true, nations: 8, map: "continents", rivals: "even", people: 2 };
const secret2 = (side) => () => `${side === "host" ? "a" : "b"}${(++counter).toString(16).padStart(31, "0")}`;
function lockPair({ play, print = {}, old = null } = {}) {
  const sides = {}, wire = { host: [], guest: [] }, other = (s) => (s === "host" ? "guest" : "host"), sent = { host: [], guest: [] };
  let t = 0;
  for (const side of ["host", "guest"]) {
    const me = { side, seat: side === "host" ? 0 : 1, m: null, stops: [], splits: [] };
    me.lock = createLockstep({
      side, secret: secret2(side), game: inch, options: TWO, now: () => t * 250,
      match: () => me.m,
      play: (mv, salt) => { try { (play?.(me, mv, salt) ?? me.m.play(mv, salt)); return true; } catch (e) { if (e instanceof Refusal) return false; throw e; } },
      clock: (m) => m.position.phase === "play" && !m.position.over,
      dealt: (seed) => { me.m = createMatch(inch, { seed, options: TWO }); },
      adopt: (save) => { me.m = openSave(save, [inch]).match; },
      paused: () => {}, stop: (text) => me.stops.push(text),
      ...(old === side ? {} : { split: (r) => me.splits.push(r) }),
      ...(print[side] ? { print: (m) => print[side](me, m) } : {}),
    });
    sides[side] = me;
  }
  for (const s of ["host", "guest"]) {
    sides[s].lock.attach((x) => {
      let y = JSON.parse(JSON.stringify(x));
      if (s === old && y.t === "s") delete y.p; // an older copy sends sums only
      if (other(s) === old && y.t === "split") return;
      sent[s].push(y);
      wire[other(s)].push({ at: t + 1, x: y });
    });
  }
  const deliver = (all = false) => { for (let again = true; again;) { again = false; for (const s of ["host", "guest"]) while (wire[s].length && (all || wire[s][0].at <= t)) { again = true; sides[s].lock.receive(wire[s].shift().x); } } };
  const frame = (orders) => { t++; deliver(); for (const s of ["host", "guest"]) { orders?.(sides[s]); sides[s].lock.step(); } deliver(); };
  deliver(true);
  return { sides, frame, deliver, sent };
}
const player = (seed) => {
  const d = chance(seedState(seed));
  return (me) => {
    const m = me.m;
    if (!m || m.turn === null || d.below(4)) return;
    const p = m.position, own = liveMovesOf(p, liveBoardFor(p), me.seat).filter((x) => x.do !== "tick");
    if (p.phase === "spawn" ? !p.land[me.seat] && own.length : own.length && d.below(3) === 0) me.lock.order(own[d.below(own.length)]);
  };
};
const both = (a, b) => (me) => (me.side === "host" ? a : b)(me);

test("real time: a fingerprint goes with every fourth sum; two copies in step match and play on", () => {
  const P = lockPair(), { host, guest } = P.sides;
  const go = both(player("sh"), player("sg"));
  for (let k = 0; k < 120; k++) P.frame(go);
  assert.deepEqual([host.stops, guest.stops, host.splits, guest.splits], [[], [], [], []]);
  assert.ok(host.lock.frame >= 110);
  const prints = P.sent.host.filter((x) => x.t === "s" && x.p);
  assert.ok(prints.length >= Math.floor(host.lock.frame / PRINT) - 1, `fingerprints sent: ${prints.length}`);
  assert.ok(prints.every((x) => x.f % PRINT === PRINT - 1 && x.p.length === 16), "each with the frame it was taken at");
  assert.equal(host.m.fingerprint(), guest.m.fingerprint());
});

test("real time: a skewed tick on one side stops both clocks within a second, with both records", () => {
  let skewed = -1;
  const P = lockPair({ play: (me, mv, salt) => { me.m.play(mv, salt); if (me.side === "guest" && mv.do === "tick" && skewed < 0 && me.lock.frame >= 40) { skewed = me.lock.frame; me.m.play({ do: "tick", n: 1 }); } return true; } });
  const { host, guest } = P.sides, go = both(player("kh"), player("kg"));
  for (let k = 0; k < 80 && !(host.stops.length && guest.stops.length); k++) P.frame(go);
  assert.ok(skewed >= 40);
  for (const me of [host, guest]) {
    assert.deepEqual(me.stops, [SPLIT], `${me.side} stopped with the line`);
    assert.equal(me.splits.length, 1);
    const r = me.splits[0];
    assert.equal(r.unit, "frame");
    assert.ok(r.at - skewed <= SUM + DELAY + 1, `caught within a second: skewed at ${skewed}, caught at ${r.at}`);
    assert.equal(typeof r.theirs?.save, "string", "the other side's whole game came");
    assert.ok(JSON.parse(splitFile(r)).split.theirs.save);
    assert.ok(me.lock.stopped && !me.lock.step(), "the clock stands");
  }
  assert.equal(host.splits[0].at, guest.splits[0].at, "both name the same frame");
});

test("real time: a fingerprint that differs where the sums agree is caught at the next fingerprint", () => {
  const P = lockPair({ print: { guest: (me, m) => (me.lock.frame >= 40 ? "2".repeat(16) : m.fingerprint()) } });
  const { host, guest } = P.sides, go = both(player("ph"), player("pg"));
  for (let k = 0; k < 120 && !host.stops.length; k++) P.frame(go);
  for (let k = 0; k < 4; k++) P.frame();
  for (const me of [host, guest]) {
    assert.deepEqual(me.stops, [SPLIT], me.side);
    assert.equal(me.splits[0].at, 47, "the first fingerprint after frame 40");
  }
});

test("real time: an older copy sends sums only; play goes on, and a split it causes is kept here alone after a wait", () => {
  const P = lockPair({ old: "guest" }), { host, guest } = P.sides, go = both(player("oh"), player("og"));
  for (let k = 0; k < 80; k++) P.frame(go);
  assert.deepEqual([host.stops, guest.stops], [[], []]);
  assert.ok(host.lock.figures().checked > 10, "the sums are still compared");
  assert.equal(P.sent.guest.filter((x) => x.p).length, 0);
  // the older copy's sum turns: it stops as it always did; this side waits a little for a record that does not come
  let once = false;
  const Q = lockPair({ old: "guest", play: (me, mv, salt) => { me.m.play(mv, salt); if (me.side === "guest" && mv.do === "tick" && me.lock.frame >= 30 && !once) { once = true; me.m.play({ do: "tick", n: 1 }); } return true; } });
  const go2 = both(player("oh"), player("og"));
  for (let k = 0; k < 160 && !Q.sides.host.stops.length; k++) Q.frame(go2);
  assert.ok(once, "a tick was skewed");
  assert.match(Q.sides.guest.stops[0], /see this game differently/);
  assert.deepEqual(Q.sides.host.stops, [SPLIT]);
  assert.equal(Q.sides.host.splits.length, 1);
  assert.equal(Q.sides.host.splits[0].theirs.save, undefined);
  assert.ok(PART_WAIT <= 12);
});
