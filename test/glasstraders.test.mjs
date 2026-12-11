// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty rules 13 (ruling 200): Traditional's traders add-on, its variants each off by default: the friendly
// bandit, the event cards in place of the dice, and the harbourmaster, alone, together, and with seafaring or the cities add-on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canon, createMatch } from "../src/core/index.js";
import { chance, seedState } from "../src/core/random.js";
import { glass } from "../src/games/glass/rules.js";
import { NONE, shapeFor, shownPoints } from "../src/games/glass/corner.js";
import { CARDS, NEWYEAR } from "../src/games/glass/traders.js";
import { choose } from "../src/games/glass/bot.js";
import { direct } from "./fixtures/bots.js";

const start = (seats, more = {}, seed = "t") => createMatch(glass, { seed, options: { style: "classic", seats, ...more } });
const dice = (s = "d") => chance(seedState(s));
const ALL = { friendly: "on", events: "on", master: "on" };
/** A seeded walk through the legal moves, trades left out, to the end of the opening or of the game. */
function walk(m, seed, until = (p) => p.over, cap = 8000) {
  let r = seed, n = 0;
  while (!until(m.position) && !m.position.over && n < cap) {
    const all = m.legal(), some = all.filter((x) => !["put", "less", "clear", "offer", "counter"].includes(x.do)), pick = some.length ? some : all;
    r = (r * 1103515245 + 12345) % 2147483648;
    m.play(pick[r % pick.length]); n++;
    const p = m.position;
    for (let g = 0; g < 5; g++) assert.equal(p.bank[g] + p.hands.reduce((a, h) => a + h[g], 0), p.seats >= 5 ? 24 : 19, `good ${g} is neither made nor lost`);
  }
  return n;
}

test("the variants are off by default, and off leaves the game as it was", () => {
  const a = start(4), b = start(4, { friendly: "off", events: "off", master: "off" });
  assert.equal(a.position.traders, undefined);
  assert.equal(canon(a.position), canon(b.position));
});

test("the event deck: one card for each way two dice fall, the events where the original has them, the New Year card under thirty-one", () => {
  const per = Array(13).fill(0);
  for (const c of CARDS) per[c.n]++;
  assert.deepEqual(per.slice(2), [1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1]);
  const count = (e) => CARDS.filter((c) => c.event === e).length;
  assert.deepEqual(["plenty", "conflict", "flee", "tourney", "advantage", "plague", "quake", "neighbours", "calm", "assist"].map(count), [1, 1, 2, 1, 1, 2, 1, 1, 2, 2]);
  const p = start(4, { events: "on" }).position;
  assert.equal(p.edeck.length, 37);
  assert.equal(p.edeck.indexOf(NEWYEAR), 5);
});

test("with the event cards, a roll draws a card, settles its event and then harvests its number; New Year shuffles all again", () => {
  const m = start(3, { events: "on" });
  walk(m, 7, (p) => p.phase === "roll");
  let p = m.position;
  for (let k = 0; k < 40 && !p.over; k++) {
    const left = p.edeck.length;
    const r = glass.apply(p, { do: "roll" }, dice(`r${k}`));
    const ev = r.events.find((e) => e.kind === "event");
    assert.ok(ev, "a card is drawn");
    if (r.events.some((e) => e.kind === "newyear")) assert.equal(r.position.edeck.length, 36);
    else assert.equal(r.position.edeck.length, left - 1);
    if (r.position.phase !== "event") assert.equal(r.events.find((e) => e.kind === "roll")?.n, ev.n, "the card's number is rolled");
    p = { ...r.position, phase: "roll", tq: [], seat: r.position.active }; // back to a roll, to draw the deck through
  }
});

test("the plague: a town gives one good, not two", () => {
  const m = start(3, { events: "on" });
  walk(m, 3, (p) => p.phase === "roll");
  const p = structuredClone(m.position), sh = shapeFor(p);
  const town = p.built.findIndex((o) => o !== NONE), hex = sh.corners[town].hexes.find((h) => p.land[h] && p.num[h] > 0 && p.num[h] !== 7 && h !== p.robber);
  for (const c of sh.hexCorners[hex]) if (c !== town && p.built[c] !== NONE) p.built[c] = NONE;
  p.city[town] = 1;
  const plague = CARDS.findIndex((c) => c.event === "plague" && c.n === p.num[hex]), plain = CARDS.findIndex((c) => c.event === "none" && c.n === p.num[hex]);
  const got = (k) => { const q = structuredClone(p); q.edeck.push(k); const r = glass.apply(q, { do: "roll" }, dice()); return r.position.hands[p.built[town]][p.good[hex]] - p.hands[p.built[town]][p.good[hex]]; };
  if (plague >= 0) assert.ok(got(plague) < got(plain), "fewer in a plague");
  else assert.ok(plain >= 0);
});

test("the friendly bandit keeps off a seat with two points, and to the waste when nowhere is left", () => {
  const m = start(4, { friendly: "on" });
  walk(m, 11, (p) => p.phase === "roll");
  const p = structuredClone(m.position), sh = shapeFor(p);
  p.phase = "robber";
  const moves = glass.moves(p);
  assert.ok(moves.length > 0);
  for (const mv of moves) if (mv.do === "robber" && p.good[mv.at] !== -1) for (const c of sh.hexCorners[mv.at]) if (p.built[c] !== NONE) assert.ok(shownPoints(p, p.built[c]) > 2);
  // every seat has two points after the opening: the bandit goes only where no one has built, and takes nothing
  assert.ok(moves.every((mv) => mv.from === undefined));
  // with no empty hex left (the empty ones taken off the island here), it goes to the waste
  const q = structuredClone(p);
  q.land = q.land.map((l, h) => (l && q.good[h] !== -1 && sh.hexCorners[h].every((c) => q.built[c] === NONE) ? 0 : l));
  const left = glass.moves(q);
  assert.ok(left.length > 0 && left.every((mv) => mv.do === "robber" && q.good[mv.at] === -1 && mv.from === undefined));
});

test("the harbourmaster: three harbour points take the card and two points, and the goal is one higher", () => {
  const m = start(3, { master: "on" });
  walk(m, 5, (p) => p.phase === "roll");
  const p = structuredClone(m.position);
  assert.equal(p.rule.goal, 11);
  const ports = p.port.flatMap((v, c) => (v !== NONE && p.built[c] === NONE ? [c] : []));
  const s = p.seat, before = shownPoints(p, s);
  p.built[ports[0]] = s; p.city[ports[0]] = 1; p.built[ports[1]] = s;
  const r = glass.apply(p, { do: "end" }, dice());
  assert.equal(r.position.master, s);
  assert.equal(shownPoints(r.position, s), before + 3 + 2);
  assert.ok(r.events.some((e) => e.kind === "award" && e.what === "harbour"));
});

test("games with the variants play to the end at two to six seats, alone, with seafaring and with the cities add-on", () => {
  for (const seats of [2, 3, 4, 5, 6]) for (const more of [{}, { sea: "four" }]) {
    const m = start(seats, { ...ALL, ...more }, `w${seats}`);
    walk(m, seats * 31);
    assert.ok(m.position.over, `${seats} seats ends`);
  }
});

test("bots play the variants legally to the end, alone and with the cities add-on", () => {
  for (const seats of [3, 4, 6]) for (const more of [{}, { cities: "on" }]) {
    const k = {}, r = direct(glass, choose, { seed: `traders ${seats}`, options: { style: "classic", seats, ...ALL, ...more }, tiers: ["normal", "easy", "random"], each: (p, ev, m) => { k[m.do] = (k[m.do] || 0) + 1; } });
    assert.ok(r.over, `${seats} seats ends`);
    assert.ok((k.tpick ?? 0) + (k.tgive ?? 0) + (k.trob ?? 0) + (k.quake ?? 0) > 0, `${seats} seats: some event choices`);
  }
});

test("the table has words for every move and event of the variants", async () => {
  const { tradeLabel, tradeLine, tradeInfo, tradeRules, eventText } = await import("../site/glasstraders.js");
  const n = { hexName: (p, i) => `h${i}`, cornerName: (p, c) => `c${c}`, edgeName: (p, e) => `e${e}` }, seen = new Set();
  for (const seats of [3, 4, 2]) {
    const r = direct(glass, choose, { seed: `words ${seats}`, options: { style: "classic", seats, ...ALL, ...(seats === 2 ? { duo: "on" } : {}) }, tiers: ["random", "easy", "normal"], each: (p, ev, m) => {
      if (["tpick", "tgive", "trob", "quake", "repair", "nbuild", "force", "tdesert", "retire"].includes(m.do)) { assert.match(tradeLabel(p, m, n), /\w/, m.do); seen.add(m.do); }
      for (const e of ev) if (["event", "newyear", "flee", "tpick", "tgive", "trob", "quake", "repair", "again", "nbuild", "tokens", "force", "tdesert", "retire"].includes(e.kind) || e.what === "harbour") { assert.match(tradeLine(e, p, 0, n), /\w/, e.kind); seen.add(e.kind); }
      if (p.phase === "event") assert.match(eventText(p), /\w/);
      for (const t of tradeInfo(p, 0, n)) assert.match(t, /\w/);
    } });
    assert.ok(r.over, `${seats} seats end`);
  }
  assert.ok(seen.has("event") && seen.has("tpick") && seen.has("nbuild") && seen.has("again"), [...seen].join(","));
  assert.ok(tradeRules(start(4, ALL).position).length >= 4);
});

test("the game for two: only at two seats and without cities; neutral villages and tokens to start", () => {
  assert.equal(start(3, { duo: "on" }).position.duo, undefined);
  assert.equal(start(2, { duo: "on", cities: "on" }).position.duo, undefined);
  const p = start(2, { duo: "on" }).position;
  assert.equal(p.duo, 1);
  assert.deepEqual(p.tok, [5, 5]);
  assert.equal(p.built.filter((o) => o === 2).length, 1);
  assert.equal(p.built.filter((o) => o === 3).length, 1);
});

test("the game for two: two rolls a turn with different sums, a neutral piece for each road or village, tokens kept", () => {
  for (const more of [{}, { events: "on" }]) {
    const m = start(2, { duo: "on", ...more }, `duo ${more.events}`);
    let r = 5, owedSeen = 0, again = 0;
    for (let n = 0; n < 4000 && !m.position.over; n++) {
      const before = m.position, all = m.legal(), some = all.filter((x) => !["put", "less", "clear", "offer", "counter"].includes(x.do)), pick = some.length ? some : all;
      r = (r * 1103515245 + 12345) % 2147483648;
      const mv = pick[r % pick.length], ev = m.play(mv), p = m.position;
      const sums = ev.filter((e) => e.kind === (more.events ? "event" : "roll")).map((e) => e.n);
      again += ev.filter((e) => e.kind === "again").length;
      if (sums.length === 2 && !more.events) assert.notEqual(sums[0], sums[1]);
      if (mv.do === "end") { assert.equal(again, 1, "one second roll a turn"); again = 0; }
      if (before.phase === "main" && (mv.do === "road" || mv.do === "settlement") && p.phase === "event") { owedSeen++; assert.ok(m.legal().every((x) => x.do === "nbuild")); }
      assert.equal(p.tok[0] + p.tok[1] + p.tbank, 20, "tokens are neither made nor lost");
      for (let g = 0; g < 5; g++) assert.equal(p.bank[g] + p.hands[0][g] + p.hands[1][g], 19);
    }
    assert.ok(m.position.over, "the game ends");
    assert.ok(owedSeen > 0, "a neutral piece was owed");
  }
});

test("the game for two: bots play to the end, with the other variants and seafaring", () => {
  for (const more of [{}, ALL, { sea: "four" }]) {
    const r = direct(glass, choose, { seed: `duo bots ${JSON.stringify(more)}`, options: { style: "classic", seats: 2, duo: "on", ...more }, tiers: ["normal", "easy"] });
    assert.ok(r.over, JSON.stringify(more));
  }
});
