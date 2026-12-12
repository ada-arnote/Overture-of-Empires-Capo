// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty rules 8 (ruling 175): Traditional on corners and edges, as the original; Capo and Custom as they were.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canon, createMatch, openSave } from "../src/core/index.js";
import { glass, pointsOf } from "../src/games/glass/rules.js";
import { choose } from "../src/games/glass/bot.js";
import { ANY, DESERT, LAYOUTS, LIMITS, NONE, PIECES, PRICE, cornerMoves, longestOf, piecesLeft, roadSpots, settleSpots, shapeOf, shownPoints } from "../src/games/glass/corner.js";
import { gameAt } from "../src/shelf/index.js";
import { botGame, inList } from "./fixtures/bots.js";

const start = (seats = 4, seed = "c") => createMatch(glass, { seed, options: { style: "classic", seats } });
const count = (list) => list.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map());
const sorted = (m) => [...m.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0])));
const loaded = (faces = [1, 2]) => { let k = 0; return { die: () => faces[k++ % faces.length], below: () => 0, pick: (l) => l[0], shuffle: (l) => [...l] }; };
const play = (p, m, dice = loaded()) => { assert.ok(inList(glass.moves(p), m), `not listed: ${JSON.stringify(m)}`); return glass.apply(p, m, dice); };
/** Play the opening with the first listed move. */
const opened = (seats = 4, seed = "c") => { const m = start(seats, seed); while (m.position.phase === "open") m.play(m.legal()[0]); return m; };
const thaw = (m) => structuredClone(m.position);

test("the board: 19 land hexes (30 at five and six), corners and edges, the standard tiles and numbers, no 6 beside an 8", () => {
  assert.deepEqual([shapeOf("base").corners.length, shapeOf("base").edges.length, shapeOf("base").coast.length], [54, 72, 30]);
  for (const [seats, layout] of [[3, "base"], [6, "big"]]) {
    const L = LAYOUTS[layout], land = layout === "base" ? 19 : 30;
    for (let k = 0; k < 40; k++) {
      const p = start(seats, `board ${k}`).position, sh = shapeOf(p.layout), dry = p.land.flatMap((l, i) => (l ? [i] : []));
      assert.equal(p.layout, layout);
      assert.equal(dry.length, land);
      assert.deepEqual(sorted(count(dry.map((i) => p.good[i]))), sorted(new Map([[DESERT, L.deserts], ...L.tiles.map((n, g) => [g, n])])));
      assert.deepEqual(dry.filter((i) => p.good[i] !== DESERT).map((i) => p.num[i]).sort((a, b) => a - b), [...L.tokens].sort((a, b) => a - b));
      assert.ok(dry.every((i) => (p.good[i] === DESERT) === (p.num[i] === 0)), "numbers on producing hexes only");
      for (const i of dry) if ([6, 8].includes(p.num[i])) assert.ok(sh.near[i].every((j) => ![6, 8].includes(p.num[j])), "a 6 or 8 beside another");
      assert.equal(p.good[p.robber], DESERT, "the robber starts on the desert");
      assert.deepEqual(sorted(count(p.quays.map(([, kind]) => kind))), sorted(count(L.ports)));
      const ported = p.quays.flatMap(([e]) => sh.edges[e].ends);
      assert.equal(new Set(ported).size, ported.length, "no corner on two harbours");
      assert.ok(p.quays.every(([e]) => sh.edges[e].hexes.length === 1), "harbours on the coast");
      assert.deepEqual(sorted(count(p.deck)), sorted(count(Object.entries(L.deck).flatMap(([c, n]) => Array(n).fill(c)))));
      assert.deepEqual(p.bank, Array(5).fill(L.bank));
    }
  }
  assert.equal(LAYOUTS.base.deck.knight + LAYOUTS.base.deck.point + LAYOUTS.base.deck.roads + LAYOUTS.base.deck.plenty + LAYOUTS.base.deck.monopoly, 25);
});

test("the opening: a settlement anywhere free, a road touching it, there and back; the second settlement pays a card a hex", () => {
  const m = start(3, "open"), order = [];
  while (m.position.phase === "open") {
    const p = m.position;
    if (p.opened % 2 === 0) { order.push(p.seat); m.play(m.legal()[0]); continue; }
    const sh = shapeOf(p.layout);
    for (const x of m.legal()) assert.ok(sh.edges[x.at].ends.includes(p.last), "the opening road touches the settlement just placed");
    m.play(m.legal()[0]);
  }
  const f = m.position.first;
  assert.deepEqual(order, [0, 1, 2, 2, 1, 0].map((k) => (f + k) % 3));
  const p = m.position, sh = shapeOf(p.layout);
  for (let s = 0; s < 3; s++) {
    const mine = p.built.flatMap((o, c) => (o === s ? [c] : [])), second = mine.find((c) => m.list.findIndex((x) => x.do === "settlement" && x.at === c) >= 3 * 2);
    const want = [0, 0, 0, 0, 0];
    for (const i of sh.corners[second].hexes) if (p.good[i] !== DESERT) want[p.good[i]]++;
    assert.deepEqual(p.hands[s], want, `seat ${s} starts with one card for each hex beside its second settlement`);
  }
  assert.equal(p.phase, "roll");
  assert.deepEqual(m.legal(), [{ do: "roll" }], "nothing to play before the first roll");
});

test("building: the distance rule, roads that join, the original's costs, piece limits", () => {
  const m = opened(4, "build"), p = thaw(m), s = p.seat, sh = shapeOf(p.layout);
  p.phase = "main";
  p.hands[s] = [0, 0, 0, 0, 0];
  assert.deepEqual(cornerMoves(p).filter((x) => x.do !== "end" && x.do !== "offer"), [], "nothing without goods");
  p.hands[s] = [5, 5, 5, 5, 5];
  for (const c of settleSpots(p, s)) assert.ok(sh.corners[c].near.every((x) => p.built[x] === NONE) && sh.corners[c].edges.some((e) => p.road[e] === s));
  for (const e of roadSpots(p, s)) assert.ok(sh.edges[e].ends.some((c) => p.built[c] === s || sh.corners[c].edges.some((x) => p.road[x] === s)));
  const road = roadSpots(p, s)[0], { position: q } = play(p, { do: "road", at: road });
  assert.deepEqual(q.hands[s], [5, 5, 4, 4, 5], "a road is 1 brick and 1 lumber");
  const town = p.built.findIndex((o) => o === s), { position: r } = play(p, { do: "city", at: town });
  assert.deepEqual(r.hands[s], [3, 2, 5, 5, 5], "a city is 2 grain and 3 ore");
  assert.equal(pointsOf(r, s), pointsOf(p, s) + 1);
  assert.deepEqual(PRICE.settlement, [1, 0, 1, 1, 1]);
  assert.deepEqual(PRICE.card, [1, 1, 0, 0, 1]);
  assert.deepEqual(PIECES, { road: 15, settlement: 5, city: 4 });
  // out of roads: no road is listed
  const full = structuredClone(p);
  let n = 0;
  full.road = full.road.map((o) => (o === NONE && n++ < 13 ? s : o));
  assert.equal(piecesLeft(full, s).road, 0);
  assert.ok(!cornerMoves(full).some((x) => x.do === "road"));
});

test("a 7: hands over 7 lose half, rounded down, then the robber must move and takes a card from a rival beside it", () => {
  const m = opened(3, "seven"), p = thaw(m), s = p.seat;
  p.hands = [[3, 3, 3, 0, 0], [2, 2, 2, 2, 0], [1, 1, 1, 1, 1]].map((h, k) => (k === s ? h : h));
  let { position: q } = play(p, { do: "roll" }, loaded([3, 4]));
  const big = [0, 1, 2].filter((o) => p.hands[o].reduce((a, v) => a + v, 0) > 7);
  assert.deepEqual(q.need, [0, 1, 2].map((o) => (big.includes(o) ? Math.floor(p.hands[o].reduce((a, v) => a + v, 0) / 2) : 0)));
  while (q.phase === "discard") q = play(q, glass.moves(q)[0]).position;
  assert.equal(q.phase, "robber");
  assert.ok(glass.moves(q).every((x) => x.at !== q.robber), "the robber must move");
  assert.ok(glass.moves(q).some((x) => q.good[x.at] === DESERT) || q.good[q.robber] === DESERT, "the desert is a choice");
  const steal = glass.moves(q).find((x) => x.from !== undefined);
  if (steal) {
    const { position: r } = play(q, steal);
    assert.equal(r.hands[s].reduce((a, v) => a + v, 0), q.hands[s].reduce((a, v) => a + v, 0) + 1);
    assert.equal(r.phase, "main");
  }
});

test("development cards: none played the turn bought, one a turn, before the roll too; largest army at 3 knights", () => {
  const m = opened(3, "cards"), p = thaw(m), s = p.seat;
  p.phase = "main"; p.hands[s] = [1, 1, 0, 0, 1]; p.deck.push("knight");
  let { position: q } = play(p, { do: "card" });
  assert.deepEqual(q.fresh[s], ["knight"]);
  assert.ok(!glass.moves(q).some((x) => x.do === "use"), "not the turn it was bought");
  q = play(q, { do: "end" }).position;
  while (q.seat !== s || q.phase !== "roll") q = glass.apply(q, choose(q, loaded(), "easy"), loaded([2, 3])).position;
  assert.ok(inList(glass.moves(q), { do: "use", card: "knight" }), "playable before the roll on a later turn");
  q.knights[s] = 2;
  const { position: r, events } = play(q, { do: "use", card: "knight" });
  assert.equal(r.phase, "robber");
  assert.equal(r.army, s);
  assert.ok(events.some((e) => e.kind === "award" && e.what === "army"));
  assert.equal(LIMITS.army, 3);
  const back = play(r, glass.moves(r)[0]).position;
  assert.equal(back.phase, "roll", "the knight before the roll comes back to the roll");
  assert.ok(!glass.moves(back).some((x) => x.do === "use"), "one card a turn");
});

test("point cards count, hidden: shown points leave them out, and they win on their holder's own turn", () => {
  const m = opened(3, "points"), p = thaw(m), s = p.seat;
  p.phase = "main"; p.vp[s] = 3;
  assert.equal(pointsOf(p, s), shownPoints(p, s) + 3);
  p.vp[s] = LIMITS.goal - shownPoints(p, s);
  const { position: q } = play(p, { do: "end" });
  assert.equal(q.over, null, "not on another's turn");
  let r = q;
  for (let k = 0; r.over === null && k < 2000; k++) r = glass.apply(r, choose(r, loaded(), "easy"), loaded([1, 1])).position;
  assert.equal(r.active, s, "won at the start of its own turn");
  assert.deepEqual(r.over.winners, [s]);
});

test("longest road: 5 roads in an unbroken line takes it; a rival's settlement on the line breaks it", () => {
  const p = thaw(opened(3, "road")), sh = shapeOf(p.layout);
  p.road = p.road.map(() => NONE); p.built = p.built.map(() => NONE); p.city = p.city.map(() => 0);
  // a path of 5 edges, corner to corner
  const path = [0], edges = [];
  while (edges.length < 5) { const c = path[path.length - 1], e = sh.corners[c].edges.find((x) => !edges.includes(x) && !path.includes(sh.edges[x].ends.find((y) => y !== c))); edges.push(e); path.push(sh.edges[e].ends.find((y) => y !== c)); }
  edges.forEach((e) => { p.road[e] = 0; });
  assert.equal(longestOf(p, 0), 5);
  p.built[path[2]] = 1;
  assert.equal(longestOf(p, 0), 3, "cut at the rival's settlement");
  p.built[path[2]] = 0;
  assert.equal(longestOf(p, 0), 5, "one's own settlement does not cut");
});

test("bots play every seat count to an end with legal moves, and the save opens again", () => {
  for (const seats of [2, 3, 4, 5, 6]) {
    const m = botGame(glass, choose, { seed: `bots ${seats}`, options: { style: "classic", seats }, tiers: ["normal", "easy", "normal"] });
    assert.equal(m.turn, null, `${seats} seats end`);
    assert.ok(m.result.winners.every((w) => pointsOf(m.position, w) >= 1));
    assert.equal(openSave(m.save(), [glass]).match.fingerprint(), m.fingerprint());
  }
  const r = botGame(glass, choose, { seed: "random", options: { style: "classic", seats: 3 }, tiers: ["random"] });
  assert.equal(r.turn, null);
});

test("Capo and Custom play as at rules 7, and a game begun under 7 opens and plays under 7", () => {
  const v7 = gameAt("glass", "7");
  assert.ok(v7 && v7.version === "7");
  for (const options of [{ style: "custom", seats: 3 }, { style: "ours", seats: 4 }, { style: "custom", seats: 2, size: "small" }]) {
    const a = createMatch(glass, { seed: "same", options }), b = createMatch(v7, { seed: "same", options });
    for (let k = 0; k < 300 && a.turn !== null; k++) {
      assert.equal(canon(a.position), canon(b.position));
      const mv = a.legal()[k % a.legal().length];
      a.play(mv); b.play(mv);
    }
  }
  const old = createMatch(v7, { seed: "old", options: { style: "classic", seats: 3 } });
  assert.ok(!old.position.corner, "Traditional under 7 is the hex game");
  for (let k = 0; k < 40; k++) old.play(old.legal()[0]);
  assert.equal(openSave(old.save(), [glass, v7]).match.game.version, "7");
  assert.deepEqual(Object.keys(glass.options).filter((k) => !["deal", "sea", "cities", "friendly", "events", "master", "duo", "fish", "rivers", "caravans", "barbarians", "wagons", "explore"].includes(k)), Object.keys(v7.options), "the same options but Traditional's deal (version 9), seafaring (11), cities (12) and the traders' variants (13), the game for two (14) and the fishermen (15), so a table not yet begun moves up");
  for (const [k, o] of Object.entries(v7.options)) assert.deepEqual([o.values, o.normal], [glass.options[k].values, glass.options[k].normal], k);
});

test("Traditional words: the five goods and the original's card and award names", async () => {
  const { SKINS } = await import("../src/skins/skins.js");
  const w = SKINS.traditional.words.glass;
  assert.deepEqual([w.grain ?? "grain", w.glass, w.clay, w.salt, w.fleece], ["grain", "ore", "brick", "lumber", "wool"]);
  assert.deepEqual([w.depot, w.town, w.route, w.plan, w["toll plan"], w["great road"], w["toll warden"], w["toll gate"]], ["settlement", "city", "road", "development card", "knight", "longest road", "largest army", "robber"]);
  assert.equal(ANY, 5);
});
