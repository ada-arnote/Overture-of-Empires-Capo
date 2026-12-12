// SPDX-License-Identifier: AGPL-3.0-or-later
// Masonry Melody (working name), the tile game: its tiles, features, scores, end, replay and first bot.
// Scores are checked on boards built by hand; no win rates or whole-game fingerprints are written down here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canon, createMatch } from "../src/core/index.js";
import { KINDS, LENGTHS, MIX, ORDER, PAIRS, RIVER, RIVER_KINDS, ROTS, START, edgeOf, featAt } from "../src/games/tile/tiles.js";
import { HEAD, NONE, SPARE, fits, freeOf, regions, shape, spots, tile, worth } from "../src/games/tile/rules.js";
import { TIERS, choose } from "../src/games/tile/bot.js";
import { SLOW, botGame, ended, inList, replays, sameEachStep } from "./fixtures/bots.js";

const K = (name) => { const k = KINDS.findIndex((x) => x.name === name); assert.ok(k >= 0, name); return k; };
const feat = (name, kind, n = 0) => KINDS[K(name)].feats.map((F, f) => [F, f]).filter(([F]) => F.kind === kind)[n][1];
/** A position to build by hand: a real setup, thawed, with the board, stewards and tiles given. Custom at its normal
 *  switches: our own scores, as Traditional played them until version 4. */
function board(laid, { men = [], row, bag = [], spare = [], seats = 2, style = "custom", seat = 0, home } = {}) {
  const p = structuredClone(createMatch(tile, { seed: "hand", options: { seats, style } }).position);
  return Object.assign(p, { laid, men, row: row ?? p.row, bag, spare, seat, score: Array(seats).fill(0), home: home ?? Array(seats).fill(p.rule.stewards) });
}
/** The hand-built boards start from a town edge with a lane along it (the first tile until version 2). */
const TL = K("Town edge and road");
const rootOf = (p, t, f) => shape(p.laid).find(t * 16 + f);
const infoOf = (p, t, f) => shape(p.laid).info.get(rootOf(p, t, f));
const lay = (p, m) => { assert.ok(tile.allows(p, m), `not allowed: ${canon(m)}`); assert.ok(inList(tile.moves(p), m), `not listed: ${canon(m)}`); return tile.apply(p, m); };

test("every tile is whole: each port belongs to one feature, and a field edge is one field", () => {
  assert.equal(MIX, 76);
  assert.equal(ORDER.length, MIX);
  KINDS.forEach((Kd, k) => {
    if (Kd.block) return assert.equal(Kd.count, 0, Kd.name); // the walled city's tiles: never in the box, and their inner walls join nothing (its own test)
    assert.ok(Kd.port.every((f, i) => (f >= 0 && f < Kd.feats.length) || (f === -1 && i % 3 === 1 && Kd.split?.includes((i - 1) / 3))), Kd.name); // a split edge's middle joins nothing
    assert.ok(Kd.feats.length <= 16, `${Kd.name}: a node holds 16 features a tile`);
    for (let e = 0; e < 4 && !Kd.fount; e++) { // the fountain square has no edges of its own: it closes those round it
      const p3 = [0, 1, 2].map((q) => Kd.port[e * 3 + q]), kinds = p3.map((f) => Kd.feats[f]?.kind);
      if (Kd.edge[e] === 2) assert.ok(kinds.every((x) => x === "town") && p3[0] === p3[2], `${Kd.name} edge ${e}`);
      else if (Kd.edge[e] === 1) assert.deepEqual(kinds, ["meadow", "lane", "meadow"], `${Kd.name} edge ${e}`);
      else if (Kd.edge[e] === RIVER) assert.deepEqual(kinds, ["meadow", "river", "meadow"], `${Kd.name} edge ${e}`);
      else if (Kd.split?.includes(e)) assert.ok(p3[1] === -1 && p3[0] !== p3[2] && [p3[0], p3[2]].every((f) => Kd.feats[f].kind === "meadow"), `${Kd.name} edge ${e}`); // two fields, split by a hedge
      else assert.ok(kinds.every((x) => x === "meadow") && p3[0] === p3[1] && p3[1] === p3[2], `${Kd.name} edge ${e}`);
    }
    Kd.feats.forEach((F, f) => { if (F.kind !== "well" && F.kind !== "orchard" && !(F.kind === "meadow" && !F.halves.length)) assert.ok(Kd.ports[f].length, `${Kd.name}: feature ${f} reaches an edge`); }); // but a field ringed by towns (taverns and great halls)
    assert.equal(ORDER.filter((x) => x === k).length, Kd.count, `${Kd.name}: the mix order holds the whole mix`);
    assert.ok(ROTS[k].length >= 1 && ROTS[k][0] === 0);
  });
  // tiles that look the same turned are offered once
  for (const [name, n] of [["Straight road", 2], ["Four roads meet", 1], ["Chapel in a field", 1], ["Walled town with a banner", 1], ["Two town edges, facing", 2], ["Town across", 2], ["Bending road", 4]]) assert.equal(ROTS[K(name)].length, n, name);
  assert.equal(START, K("Straight road"), "the countryside starts from a plain road, with no town for the first seat to close (version 2)");
  // the even order: any bag of 36 or more from it has every kind the full mix has at least twice of
  const short = ORDER.slice(0, LENGTHS.short[0]);
  KINDS.forEach((Kd, k) => { if (Kd.count >= 2) assert.ok(short.includes(k), `${Kd.name} in a short bag`); });
});

test("every gap with one or two edges set can be filled by at least three kinds", () => {
  for (let a = 0; a < 4; a++) for (let b = a; b < 4; b++) for (const ta of [0, 1, 2]) for (const tb of [0, 1, 2]) {
    if (a === b && ta !== tb) continue;
    const n = KINDS.filter((_, k) => [0, 1, 2, 3].some((r) => edgeOf(k, r, a) === ta && edgeOf(k, r, b) === tb)).length;
    assert.ok(n >= 3, `edges ${a}:${ta} ${b}:${tb}: ${n} kinds`);
  }
});

test("a straight road between two junctions finishes, scores 1 a tile, and its steward comes home", () => {
  const three = K("Three roads meet");
  let p = board([[0, 0, TL, 0]], { row: [three], bag: [three, three] });
  // the junction east of the start: its west lane joins the start's lane; a steward goes on it
  const west = KINDS[three].feats.findIndex((F) => F.kind === "lane" && F.edges[0] === 3);
  p = lay(p, { pick: 0, at: [1, 0], rot: 0, put: west }).position;
  assert.deepEqual(p.home, [5, 6]);
  assert.equal(p.men.length, 1);
  // the second junction, to the west, closes it: three tiles, 3 points
  const { position: q, events } = lay(p, { pick: 0, at: [-1, 0], rot: 0, put: NONE });
  assert.deepEqual(q.score, [3, 0]);
  assert.deepEqual(q.home, [6, 6]);
  assert.equal(q.men.length, 0);
  const s = events.find((e) => e.kind === "score");
  assert.ok(s && s.what === "lane" && s.points === 3 && s.done && s.when === "now" && canon(s.seats) === "[0]");
});

test("a town finished by the tile that claims it scores 2 a tile at once", () => {
  const edge = K("Town edge");
  const { position: q, events } = lay(board([[0, 0, TL, 0]], { row: [edge], bag: [edge] }), { pick: 0, at: [0, -1], rot: 2, put: feat("Town edge", "town") });
  assert.deepEqual(q.score, [4, 0]);
  assert.deepEqual(q.home, [6, 6], "the steward came straight home");
  assert.equal(events.filter((e) => e.kind === "score").length, 1);
});

test("a shared town pays each leader in full; more stewards take it alone; a claimed town takes no more", () => {
  const edge = K("Town edge"), across = K("Town across");
  const laid = [[0, 0, TL, 0], [0, -2, edge, 2]];
  const tie = board(laid, { row: [across], bag: [edge], men: [[0, 0, 0], [1, 0, 1]], home: [5, 5] });
  // the town across, turned once, joins the start's town to the one above: three tiles, closed
  assert.ok(!tile.moves(tie).some((m) => m.at[0] === 0 && m.at[1] === -1 && m.put === feat("Town across", "town")), "the joined town is claimed");
  const { position: q } = lay(tie, { pick: 0, at: [0, -1], rot: 1, put: NONE });
  assert.deepEqual(q.score, [6, 6]);
  assert.deepEqual(q.home, [6, 6]);
  const lead = board(laid, { row: [across], bag: [edge], men: [[0, 0, 0], [1, 0, 0], [1, 0, 1]], home: [4, 5] });
  const { position: r } = lay(lead, { pick: 0, at: [0, -1], rot: 1, put: NONE });
  assert.deepEqual(r.score, [6, 0], "two stewards against one: the lead alone");
  assert.deepEqual(r.home, [6, 6]);
});

test("worth: finished, half, one a tile and nothing, with banners and a road between two gates", () => {
  const walled = K("Walled town with a banner"), gate = K("Town gate");
  const p = board([[0, 0, TL, 0], [0, -1, walled, 0]]);
  const R = regions(p), town = infoOf(p, 0, 0);
  assert.equal(town.tiles, 2); assert.equal(town.markets, 1); assert.equal(town.open, 3);
  assert.equal(worth(R, town, "done"), 6); assert.equal(worth(R, town, "half"), 3); assert.equal(worth(R, town, "tile"), 3); assert.equal(worth(R, town, "none"), 0);
  const lane = infoOf(p, 0, feat("Town edge and road", "lane"));
  assert.equal(lane.open, 2); assert.equal(worth(R, lane, "done"), 1); assert.equal(worth(R, lane, "half"), 0);
  // two gates, one lane between them: closed by its own ends, worth double
  const g = board([[0, 0, gate, 0], [0, 1, gate, 2]]), L = infoOf(g, 0, feat("Town gate", "lane"));
  assert.equal(L.open, 0); assert.equal(L.gates.length, 2); assert.equal(worth(regions(g), L, "done"), 4);
});

test("a chapel scores 1 for itself and each tile round it; surrounded, it scores 9 at once", () => {
  const well = K("Chapel in a field"), w = feat("Chapel in a field", "well");
  const ring = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1]];
  const p = board([[0, 0, well, 0], ...ring.map(([x, y]) => [x, y, well, 0])], { row: [well], bag: [well], men: [[0, w, 1]], seat: 0, home: [6, 5] });
  const i = infoOf(p, 0, w);
  assert.equal(i.tiles, 8); assert.equal(i.open, 1);
  assert.equal(worth(regions(p), i, "tile"), 8); assert.equal(worth(regions(p), i, "half"), 4);
  const { position: q, events } = lay(p, { pick: 0, at: [-1, 0], rot: 0, put: NONE });
  assert.deepEqual(q.score, [0, 9], "the chapel's steward scores, whoever laid the last tile");
  assert.ok(events.some((e) => e.kind === "score" && e.what === "well" && e.points === 9));
});

test("a field pays 2 for each finished town it touches and 1 for each chapel in it", () => {
  const edge = K("Town edge"), well = K("Chapel in a field");
  const p = board([[0, 0, TL, 0], [0, -1, edge, 2], [1, -1, well, 0]]);
  const north = infoOf(p, 0, feat("Town edge and road", "meadow", 0)), south = infoOf(p, 0, feat("Town edge and road", "meadow", 1));
  assert.equal(north.towns.length, 1); assert.equal(south.towns.length, 0);
  assert.equal(worth(regions(p), north), 2);
  assert.equal(worth(regions(p), south), 0);
  const above = infoOf(p, 1, feat("Town edge", "meadow"));
  assert.equal(above.wells, 1, "the chapel's field joins the field of the tile beside it");
  assert.equal(worth(regions(p), above), 3);
  // with meadows off, no steward goes to one
  const off = board([[0, 0, TL, 0]], { style: "ours", row: [well] });
  assert.ok(tile.moves(off).every((m) => m.put === NONE || KINDS[well].feats[m.put].kind !== "meadow"));
});

test("a tile that fits nowhere is set aside and the next one drawn; the last tile ends the game", () => {
  const edge = K("Town edge"), walled = K("Walled town with a banner"), straight = K("Straight road");
  const p = board([[0, 0, TL, 0]], { row: [edge], bag: [straight, walled] });
  const { position: q, events } = lay(p, { pick: 0, at: [0, -1], rot: 2, put: NONE }); // closes the only town: nothing walled fits now
  assert.ok(events.some((e) => e.kind === "discard" && e.tile === walled));
  assert.deepEqual(q.row, [straight]);
  assert.deepEqual(q.gone, [walled]);
  assert.equal(q.over, null);
  // with a spare in hand, the spare takes the place of the tile set aside and the bag keeps its tiles for the turns to come
  const bend = K("Bending road"), withSpare = lay(board([[0, 0, TL, 0]], { row: [edge], bag: [straight, walled], spare: [bend] }), { pick: 0, at: [0, -1], rot: 2, put: NONE }).position;
  assert.deepEqual([withSpare.row, withSpare.bag, withSpare.spare, withSpare.gone], [[bend], [straight], [], [walled]]);
  // the last tile: claimed features score as the rules say (Traditional: one a tile), then the end
  const last = board([[0, 0, TL, 0]], { row: [straight], bag: [], men: [[0, feat("Town edge and road", "town"), 1]], home: [6, 5] });
  const { position: r, events: ev } = lay(last, { pick: 0, at: [1, 0], rot: 1, put: NONE });
  assert.deepEqual(r.score, [0, 1]);
  assert.deepEqual(r.over.winners, [1]);
  assert.equal(tile.turn(r), null);
  assert.ok(ev.some((e) => e.kind === "score" && e.when === "end") && ev.at(-1).kind === "end");
  const tied = board([[0, 0, TL, 0]], { row: [straight], bag: [] });
  assert.deepEqual(lay(tied, { pick: 0, at: [1, 0], rot: 1, put: NONE }).position.over.winners, [0, 1]);
});

test("the feature finder agrees with a plain flood fill over every port, on bot boards", () => {
  for (const seed of ["f1", "f2", "f3"]) {
    const m = botGame(tile, choose, { seed, options: { seats: 3 }, tiers: ["random"] }), laid = m.position.laid, at = new Map(laid.map(([x, y], t) => [`${x},${y}`, t]));
    // nodes: a port of a tile, or a well; joined inside a tile when one feature holds them, and across an edge port to port
    const node = (t, i) => t * 13 + i, edges = new Map(), link = (a, b) => { for (const [u, v] of [[a, b], [b, a]]) { if (!edges.has(u)) edges.set(u, []); edges.get(u).push(v); } };
    laid.forEach(([x, y, k, r], t) => {
      for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) if (featAt(k, r, i) === featAt(k, r, j)) link(node(t, i), node(t, j));
      [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([dx, dy], e) => { const o = at.get(`${x + dx},${y + dy}`); if (o !== undefined) for (let q = 0; q < 3; q++) link(node(t, e * 3 + q), node(o, ((e + 2) % 4) * 3 + 2 - q)); });
    });
    const S = shape(laid), group = new Map();
    laid.forEach((_, t) => {
      for (let i = 0; i < 12; i++) {
        if (group.has(node(t, i))) continue;
        const seen = new Set([node(t, i)]), todo = [node(t, i)];
        while (todo.length) for (const v of edges.get(todo.pop()) || []) if (!seen.has(v)) { seen.add(v); todo.push(v); }
        for (const v of seen) group.set(v, node(t, i));
      }
    });
    // the same partition both ways: two ports share a flood group exactly when they share a found feature
    const ports = laid.flatMap(([, , k, r], t) => Array.from({ length: 12 }, (_, i) => [t, i, S.find(t * 16 + featAt(k, r, i))]));
    const byRoot = new Map(), byFlood = new Map();
    for (const [t, i, root] of ports) {
      const g = group.get(node(t, i));
      if (byRoot.has(root)) assert.equal(byRoot.get(root), g, `seed ${seed}: tile ${t} port ${i}`); else byRoot.set(root, g);
      if (byFlood.has(g)) assert.equal(byFlood.get(g), root, `seed ${seed}: tile ${t} port ${i}`); else byFlood.set(g, root);
    }
  }
});

test("the quick check and the list of moves agree, and a move is refused anywhere else", () => {
  const m = createMatch(tile, { seed: "q", options: { seats: 2 } });
  for (let n = 0; n < 12; n++) {
    const p = m.position, list = tile.moves(p);
    assert.ok(list.length && list.every((x) => tile.allows(p, x)));
    for (const bad of [{ ...list[0], at: [99, 99] }, { ...list[0], put: 7 }, { ...list[0], pick: 5 }, { ...list[0], rot: 4 }, { ...list[0], extra: 1 }, { pick: 0, at: [0, 0], rot: 0, put: NONE }])
      assert.equal(tile.allows(p, bad), inList(list, bad), canon(bad));
    for (const [x, y] of spots(p.laid)) for (let r = 0; r < 4; r++) {
      const want = list.some((x2) => x2.at[0] === x && x2.at[1] === y && x2.rot === r && x2.put === NONE);
      assert.equal(want, ROTS[p.row[0]].includes(r) && fits(p.laid, x, y, p.row[0], r));
    }
    m.play(list[(n * 7) % list.length]);
  }
});

test("the score shown before a placement is the score the placement gives", () => {
  const m = createMatch(tile, { seed: "preview", options: { seats: 3 } });
  while (m.turn !== null && m.list.length < 30) {
    const p = m.position, mv = choose(p, { below: () => 0, pick: (l) => l[0] }, "normal"), shown = tile.apply(p, mv).position.score;
    m.play(mv);
    assert.deepEqual(m.position.score, shown);
  }
});

const SEATS = SLOW ? [2, 3, 4, 5] : [2, 4];
for (const style of ["classic", "ours", "custom"]) for (const seats of SEATS) {
  test(`bots play complete legal games: ${style}, ${seats} seats`, () => {
    const m = botGame(tile, choose, { seed: `${style}${seats}`, options: { style, seats, ...(style === "custom" ? { choice: 2, seasons: 3, stewards: 5, length: "short", rest: "none" } : {}) }, tiers: TIERS.slice(1) });
    const r = ended(m, seats), p = m.position;
    const box = p.rule.length === "full"; // the whole box: no spares, and not whole rounds (version 4)
    assert.equal(p.laid.length - 1 + Math.max(0, p.gone.length - (box ? 0 : SPARE)), p.total, "the whole bag is laid, a spare for each tile set aside");
    if (!box) assert.equal(m.list.length % seats, 0, "every seat lays as many tiles");
    assert.ok(p.gone.length * 20 <= p.total, "few tiles set aside");
    assert.ok(p.score.every((v) => Number.isInteger(v) && v >= 0));
    assert.deepEqual(r.winners, p.score.flatMap((v, s) => (v === Math.max(...p.score) ? [s] : [])));
    assert.ok(m.list.some((x) => x.put !== NONE), "the bots send stewards");
    replays(m, [tile]);
  });
}

test("each move keeps the pieces whole; Capo's seasons send every steward home; a replay matches at every step", () => {
  const m = botGame(tile, choose, { seed: "season", options: { style: "ours", seats: 3 }, each(match) {
    const p = match.position;
    for (let s = 0; s < p.seats; s++) assert.equal(p.home[s] + p.men.filter((x) => x[2] === s).length, p.rule.stewards, `seat ${s}`);
    for (const [t, f] of p.men) assert.ok(t < p.laid.length && f < KINDS[p.laid[t][2]].feats.length);
    assert.ok(p.row.length <= p.rule.choice);
    if (match.events.some((e) => e.kind === "season")) assert.equal(p.men.length, 0);
  } });
  ended(m);
  assert.equal(m.position.season, 3);
  sameEachStep(m);
  // the random bot is legal too
  ended(botGame(tile, choose, { seed: "rand", options: { seats: 2, length: "short", style: "custom" }, tiers: ["random"] }));
});

test("options: each switch is used, and rule sets set their own", () => {
  const at = (options) => createMatch(tile, { seed: "o", options }).position;
  assert.equal(at({ style: "ours", seats: 3 }).row.length, 3);
  for (const seats of [2, 3, 4, 5]) assert.equal(at({ style: "classic", seats }).total, 71, "Traditional: the whole box but the start, at every number of seats");
  const T = at({ style: "classic", seats: 2 });
  assert.deepEqual([T.home[0], T.spare.length, KINDS[T.laid[0][2]].name, T.bag.includes(K("Town gate"))], [7, 0, "Town edge and road", false]);
  assert.equal(T.bag.filter((k) => k === K("Town edge, three roads meet")).length, 3);
  assert.equal(at({ style: "custom", seats: 2, mix: "original", length: "full" }).total, 71);
  assert.equal(at({ style: "custom", seats: 3, length: "full" }).total, MIX - 1);
  assert.equal(at({ style: "custom", seats: 4 }).total, 76);
  for (const [k, list] of Object.entries(LENGTHS)) list.forEach((n, i) => assert.equal(n % (i + 2), 0, `${k} bag for ${i + 2} seats is whole rounds`));
  assert.equal(at({ style: "custom", seats: 2, choice: 2, length: "long" }).row.length, 2);
  assert.equal(at({ style: "custom", seats: 2, length: "long" }).total, 64);
  assert.equal(at({ style: "custom", seats: 2, stewards: 4 }).home[0], 4);
  assert.notDeepEqual(at({ seats: 2 }).bag, createMatch(tile, { seed: "other", options: { seats: 2 } }).position.bag, "the seed shuffles the bag");
  assert.deepEqual(at({ seats: 2 }).bag, at({ seats: 2 }).bag, "and the same seed shuffles it the same");
});

// p11: the trap warning, the meadows overlay, the bots' reasons, the hard bot and the tabletop's models
test("the trap warning names a steward no tile left can free, and only then", async () => {
  const { traps } = await import("../src/games/tile/hints.js");
  const lane = feat("Straight road", "lane"), move = { pick: 0, at: [1, 0], rot: 1, put: lane };
  const stuckBag = board([[0, 0, TL, 0]], { row: [K("Straight road")], bag: [K("Walled town with a banner")] });
  assert.deepEqual(traps(tile, stuckBag, move), [{ kind: "lane", tiles: 2, fresh: true }], "only a walled town is left, and it fits no road end");
  assert.deepEqual(traps(tile, stuckBag, { ...move, put: NONE }), [], "no steward, no warning");
  const openBag = board([[0, 0, TL, 0]], { row: [K("Straight road")], bag: [K("Straight road"), K("Bending road")] });
  assert.deepEqual(traps(tile, openBag, move), [], "a road tile is left for each end");
});

test("the trap warning is never wrong: a feature found stuck is never finished", async (t) => {
  const { leftOf, stuck } = await import("../src/games/tile/hints.js");
  let found = 0;
  for (const [seed, style, seats] of [["trap a", "classic", 2], ["trap b", "classic", 4], ["trap c", "ours", 3]]) {
    const marks = [];
    const m = botGame(tile, choose, { seed, options: { style, seats }, tiers: ["normal", "easy"], each(match) {
      const p = match.position, R = regions(p), left = leftOf(p);
      for (const [root] of R.men) if (stuck(p, R, root, left)) { const [tt, f] = p.men.find(([a, b]) => R.find(a * 16 + b) === root); marks.push(tt * 16 + f); }
    } });
    ended(m, seats);
    const S = shape(m.position.laid);
    for (const node of marks) assert.ok(S.info.get(S.find(node)).open > 0, `${seed}: a feature found stuck was finished`);
    found += marks.length;
  }
  t.diagnostic(`${found} sightings of a stuck feature, none finished`);
  assert.ok(found > 0, "the bot games found some stuck features to check");
});

test("the fields overlay: every field on every tile is mapped, with its worth and leaders", async () => {
  const { meadows } = await import("../src/games/tile/hints.js");
  const m = botGame(tile, choose, { seed: "field map", options: { seats: 3 }, cap: 40 });
  const p = m.position, R = regions(p), M = meadows(p, worth);
  p.laid.forEach(([, , k], tt) => KINDS[k].feats.forEach((F, f) => {
    if (F.kind !== "meadow") return;
    const n = M.by.get(tt * 16 + f), root = R.find(tt * 16 + f);
    assert.ok(Number.isInteger(n));
    assert.equal(M.list[n].root, root);
    assert.equal(M.list[n].worth, worth(R, R.info.get(root)));
    const counts = R.men.get(root) || Array(p.seats).fill(0), top = Math.max(...counts);
    assert.deepEqual(M.list[n].leaders, top ? counts.flatMap((c, s) => (c === top ? [s] : [])) : []);
  }));
  assert.equal(new Set(M.list.map((x) => x.root)).size, M.list.length, "one entry a field");
});

test("every bot move can say why in one plain sentence; the hard bot plays legal games", async () => {
  const { explain } = await import("../src/games/tile/bot.js");
  const names = ["Red", "Blue", "Gold"];
  const m = botGame(tile, choose, { seed: "why", options: { seats: 3 }, tiers: ["hard", "normal", "easy"] });
  ended(m, 3);
  const p0 = createMatch(tile, { seed: "why", options: { seats: 3 } });
  for (const mv of m.list) {
    const text = explain(p0.position, mv, names), mine = explain(p0.position, mv, names, true);
    assert.match(text, /^It [^—]+\.$/, text);
    assert.match(mine, /^This [^—]+\.$/, mine);
    assert.ok(!/\bits\b/.test(mine), mine);
    p0.play(mv);
  }
});

test("the tabletop's models: one for every tile kind, whole triangles, every corner a number", async () => {
  const { tileModels, spotOf } = await import("../src/map/tilemodels.js");
  const models = tileModels(KINDS);
  for (const k of KINDS.keys()) assert.ok(models[`tile${k}`], `tile ${k}`);
  for (const name of ["steward", "lying", "frame", "mark", "table"]) assert.ok(models[name], name);
  for (const [name, { buf, n }] of Object.entries(models)) {
    assert.ok(n > 0 && n % 3 === 0, name);
    assert.ok(new Float32Array(buf).every((v, i) => i % 5 > 2 || Number.isFinite(v)), `${name}: a corner is not a number`);
  }
  for (const K2 of KINDS) K2.feats.forEach((_, f) => { for (const r of [0, 1, 2, 3]) { const [x, y] = spotOf(K2, f, r); assert.ok(Math.abs(x) <= 0.5 && Math.abs(y) <= 0.5, `${K2.name} ${f} ${r}`); } });
});

test("seasons end with the round, and the seat furthest behind starts the next", () => {
  for (const seats of [2, 3, 4, 5]) {
    let seasons = 0;
    const m = botGame(tile, choose, { seed: `season start ${seats}`, options: { style: "ours", seats }, each(match) {
      const e = match.events.find((x) => x.kind === "season");
      if (!e) return;
      seasons++;
      const p = match.position, low = Math.min(...p.score);
      assert.equal(p.score[e.next], low, "the seat furthest behind starts");
      assert.equal(p.seat, e.next);
      assert.equal(p.lead, 0);
    } });
    ended(m, seats);
    assert.equal(seasons, 2, `${seats} seats: two season ends before the last`);
    assert.equal(m.list.length % seats, 0, `${seats} seats: every seat lays as many tiles`);
    const per = Array(seats).fill(0);
    const again = createMatch(tile, { seed: m.seed, options: m.options });
    for (const mv of m.list) { per[again.position.seat]++; again.play(mv); }
    assert.ok(per.every((n) => n === per[0]), `${seats} seats: ${per.join(" / ")} tiles`);
  }
});

test("in a game of one season with the head start on, everyone but the last player starts with 3 points (version 3)", () => {
  assert.equal(HEAD, 3);
  for (const seats of [2, 3, 4, 5]) for (const seed of ["h1", "h2", "h3"]) {
    const p = createMatch(tile, { seed, options: { style: "custom", seats } }).position, last = (p.first + seats - 1) % seats;
    assert.deepEqual(p.score, Array.from({ length: seats }, (_, s) => (s === last ? 0 : HEAD)), `${seats} seats, ${seed}`);
    assert.deepEqual(createMatch(tile, { seed, options: { style: "classic", seats } }).position.score, Array(seats).fill(0), "Traditional has none (version 4)");
    assert.deepEqual(createMatch(tile, { seed, options: { style: "custom", seats, head: false } }).position.score, Array(seats).fill(0));
    assert.deepEqual(createMatch(tile, { seed, options: { style: "ours", seats } }).position.score, Array(seats).fill(0), "Capo's seasons have their own fix");
  }
});

test("version 4 scores: no double road between gates, original fields, and older scoring", () => {
  const G = K("Town gate"), g = board([[0, 0, G, 0], [0, 1, G, 2]], { style: "custom" });
  const L = infoOf(g, 0, feat("Town gate", "lane"));
  assert.equal(worth(regions(g), L, "done"), 4, "our scores: a road between two gates is worth 2 a tile");
  g.rule = { ...g.rule, gates: false };
  assert.equal(worth(regions(g), L, "done"), 2, "without the gate bonus, 1 a tile");
  // a two-tile town: 2 a tile now, 1 a tile in older scoring
  const t = board([[0, 0, TL, 0], [0, -1, TL, 2]]), town = infoOf(t, 0, feat("Town edge and road", "town"));
  assert.equal(town.open, 0);
  assert.equal(worth(regions(t), town, "done"), 4);
  t.rule = { ...t.rule, scoring: "older" };
  assert.equal(worth(regions(t), town, "done"), 2);
  // a meadow by a finished town: 2 in ours, 3 in the original; a well in it counts only in ours
  const m = board([[0, 0, TL, 0], [0, -1, TL, 2]]), below = infoOf(m, 0, feat("Town edge and road", "meadow", 0));
  assert.equal(below.towns.length, 1);
  assert.equal(worth(regions(m), below), 2);
  m.rule = { ...m.rule, fields: "original" };
  assert.equal(worth(regions(m), below), 3);
  m.rule = { ...m.rule, scoring: "older" };
  assert.equal(worth(regions(m), below), 0, "older scoring pays by the town instead, at the end");
});

test("older scoring: each finished town pays 4 to whoever leads the fields around it, at the end", () => {
  const mf = feat("Town edge and road", "meadow", 0); // the meadow beside the town, on each of the two tiles: two meadows, one town
  const p = board([[0, 0, TL, 0], [0, -1, TL, 2]], { men: [[0, mf, 0], [1, mf, 1], [1, mf, 1]], row: [], bag: [] });
  p.rule = { ...p.rule, scoring: "older" };
  const before = structuredClone(p);
  // end the game by laying the last tile anywhere it fits
  const k = K("Straight road"), q = Object.assign(before, { row: [k] });
  const mv = tile.moves(q).find((x) => x.put === NONE);
  const { position, events } = tile.apply(q, mv);
  assert.ok(position.over);
  const fed = events.filter((e) => e.kind === "score" && e.what === "meadow" && e.points === 4);
  assert.equal(fed.length, 1, "one finished town");
  assert.deepEqual(fed[0].seats, [1], "seat 1 has two stewards in the fields round it, seat 0 one");
});

test("the river: laid first from its source, every tile at its open end, never two bends the same way, the pond last", () => {
  for (const seats of [2, 3, 4]) for (const style of ["classic", "custom"]) {
    const m = botGame(tile, choose, { seed: `river${seats}${style}`, options: { style, seats, river: true, ...(style === "custom" ? { length: "short" } : {}) }, tiers: TIERS.slice(1) });
    ended(m, seats);
    const p = m.position, river = new Set(RIVER_KINDS.map(([k]) => k));
    assert.equal(p.laid[0][2], RIVER_KINDS[0][0], "the source starts the countryside");
    assert.equal(p.laid[11][2], RIVER_KINDS.at(-1)[0], "the pond is the twelfth tile");
    assert.ok(p.laid.slice(1, 11).every(([, , k]) => river.has(k)) && p.laid.slice(12).every(([, , k]) => !river.has(k)));
    assert.equal(p.river, 0); assert.deepEqual(p.mouths, []);
    if (style === "custom") assert.equal(m.list.length % seats, 0, "whole rounds still");
    // no feature of the river may hold a steward, and the river is one piece
    const S = shape(p.laid), roots = new Set();
    p.laid.forEach(([, , k], t) => KINDS[k].feats.forEach((F, f) => { if (F.kind === "river") roots.add(S.find(t * 16 + f)); }));
    assert.equal(roots.size, 1);
    assert.ok(p.laid.every(([, , k]) => KINDS[k].edge.every((e) => e !== RIVER) || river.has(k)));
    replays(m, [tile]);
  }
  const q = createMatch(tile, { seed: "r", options: { style: "classic", seats: 2, river: true } }).position;
  assert.equal(q.row.length, 1); assert.equal(q.total, 83);
  assert.equal(createMatch(tile, { seed: "r", options: { style: "ours", seats: 2, river: true } }).position.rule.river, false, "Capo has no river");
});

test("orchards and keepers (Custom since version 5): a keeper only for a chapel or orchard, called home to score it, one each", () => {
  for (const style of ["custom", "classic"]) assert.equal(createMatch(tile, { seed: "k", options: { style, seats: 2, abbey: true } }).position.rule.abbey, style === "custom", "our orchards are Custom's alone");
  const p0 = createMatch(tile, { seed: "k", options: { style: "custom", seats: 2, abbey: true } }).position;
  assert.ok(p0.bag.some((k) => KINDS[k].feats.some((F) => F.kind === "orchard")));
  assert.deepEqual(p0.keeper, [true, true]);
  const m = botGame(tile, choose, { seed: "keepers", options: { style: "custom", seats: 3, abbey: true }, tiers: TIERS.slice(1), each(match) {
    const p = match.position;
    for (let s = 0; s < p.seats; s++) {
      const out = p.men.filter((x) => x[2] === s && x[3]).length;
      assert.equal(out + (p.keeper[s] ? 1 : 0), 1, "one keeper a seat");
      assert.equal(p.home[s] + p.men.filter((x) => x[2] === s && !x[3]).length, p.rule.stewards);
    }
    for (const [t, f, , kp] of p.men) { const kind = KINDS[p.laid[t][2]].feats[f].kind; assert.ok(kp ? kind === "well" || kind === "orchard" : kind !== "orchard" && kind !== "river"); }
  } });
  ended(m, 3);
  assert.ok(m.list.some((x) => x.keeper) && m.list.some((x) => x.back), "the bots send keepers and call them home");
  for (const mv of tile.moves(p0)) assert.deepEqual(Object.keys(mv).sort(), ["at", "back", "keeper", "pick", "put", "rot"]);
  assert.ok(!tile.allows(p0, { ...tile.moves(p0)[0], back: true }), "no keeper out to call home");
  replays(m, [tile]);
});

test("the gardens (version 5): Traditional's keeper add-on, the box's own eight garden tiles, one each of eight kinds", async () => {
  const { GARDEN_OF, MIXES } = await import("../src/games/tile/tiles.js");
  const names = Object.keys(GARDEN_OF).map((k) => KINDS[k].name).sort();
  assert.deepEqual(names, ["Bending road", "Straight road", "Town corner", "Town corner with a banner", "Town edge", "Town on three sides", "Two town edges, at a corner", "Two town edges, facing"]);
  const p0 = createMatch(tile, { seed: "g", options: { style: "classic", seats: 2, gardens: true } }).position;
  const all = [...p0.bag, ...p0.row, p0.laid[0][2]], count = (k) => all.filter((x) => x === +k).length;
  assert.equal(all.length, 72, "still the whole box");
  for (const [k, [o, n]] of Object.entries(GARDEN_OF)) { assert.equal(count(o), n, KINDS[o].name); assert.equal(count(k) + count(o), MIXES.original.counts[k], KINDS[k].name); }
  assert.deepEqual(p0.keeper, [true, true]);
  assert.equal(p0.rule.abbey, false);
  const m = botGame(tile, choose, { seed: "gardens", options: { style: "classic", seats: 4, gardens: true, river: true }, tiers: TIERS.slice(1), each(match) {
    for (const [t, f, , kp] of match.position.men) { const kind = KINDS[match.position.laid[t][2]].feats[f].kind; assert.ok(kp ? kind === "well" || kind === "orchard" : kind !== "orchard" && kind !== "river"); }
  } });
  ended(m, 4);
  assert.ok(m.list.some((x) => x.keeper), "the bots send keepers");
  assert.equal(createMatch(tile, { seed: "g", options: { style: "ours", seats: 2, gardens: true } }).position.keeper, undefined, "Capo has none");
  replays(m, [tile]);
});

test("the forked river (version 5): a spring, the fork next, two branches that never meet, the smoking hill's pond last; with the river too, one river", async () => {
  const { RIVER2_KINDS } = await import("../src/games/tile/tiles.js");
  const wet = (k) => KINDS[k].edge.includes(RIVER), hill = RIVER2_KINDS.at(-1)[0], fork = RIVER2_KINDS[1][0];
  for (const [opts, n] of [[{ river2: true }, 11], [{ river2: true, river: true }, 21]]) {
    const p0 = createMatch(tile, { seed: "f", options: { style: "classic", seats: 3, ...opts } }).position;
    assert.equal(p0.river, n, "every river tile but the spring");
    assert.deepEqual(p0.row, [fork], "the fork first");
    assert.equal(p0.bag[p0.bag.length - (n - 1)], hill, "the smoking hill's pond last");
    assert.equal(p0.bag.filter(wet).length + p0.row.length, n);
    for (const seed of ["f1", "f2", "f3"]) {
      const m = botGame(tile, choose, { seed, options: { style: "classic", seats: 3, ...opts }, tiers: TIERS.slice(1), each(match) {
        const q = match.position, cells = new Set(q.laid.map(([x, y]) => `${x},${y}`));
        for (const [x, y] of q.mouths || []) assert.ok(!cells.has(`${x},${y}`), "an open end is an empty place");
        assert.equal(new Set((q.mouths || []).map(([x, y]) => `${x},${y}`)).size, (q.mouths || []).length, "two branches never meet at one place");
      } });
      ended(m, 3);
      const laid = m.position.laid.map((x) => x[2]), river = laid.filter(wet);
      assert.equal(laid[1], fork);
      assert.ok(laid.slice(0, river.length).every(wet), "the river is laid before anything else");
      assert.ok(!m.position.men.some(([t, f]) => KINDS[laid[t]].feats[f].kind === "river"));
      if (river.includes(hill)) assert.equal(river.at(-1), hill);
      replays(m, [tile]);
    }
  }
  // the herd: its field scores 1 more for each finished town
  const herd = KINDS.findIndex((K) => K.feats.some((F) => F.herd));
  assert.ok(herd > 0 && KINDS[herd].feats.find((F) => F.herd).kind === "meadow");
});

test("taverns and great halls (version 5): 18 more tiles, a tavern or great hall worth more finished and nothing unfinished, an elder that counts as two", async () => {
  const { TAVERN_KINDS } = await import("../src/games/tile/tiles.js");
  assert.equal(TAVERN_KINDS.reduce((n, [k, c]) => (assert.ok(k >= 0), n + c), 0), 18);
  const ring = KINDS[K("Four town edges around a field")].feats.find((F) => F.kind === "meadow");
  assert.deepEqual([ring.halves, ring.towns], [[], [0, 1, 2, 3]], "the field with no edge touches all four towns");
  assert.deepEqual(KINDS[K("Town edge and a town corner with a banner")].feats.map((F) => F.market ?? -1), [0, 1, -1], "the banner on the second town");
  const R = { rule: { taverns: true } }, lane = { kind: "lane", tiles: 3, inns: 1, gates: [] }, town = { kind: "town", tiles: 4, markets: 1, halls: 1 };
  assert.deepEqual(["done", "half", "tile"].map((h) => worth(R, lane, h)), [6, 0, 0]);
  assert.deepEqual(["done", "half", "tile"].map((h) => worth(R, town, h)), [15, 0, 0]);
  assert.deepEqual(["done", "tile"].map((h) => worth({ rule: {} }, lane, h)), [3, 3], "without the add-on a tavern is only a drawing");
  const p0 = createMatch(tile, { seed: "t", options: { style: "classic", seats: 3, taverns: true } }).position;
  assert.equal(p0.bag.length + p0.row.length, 72 + 18 - 1);
  assert.deepEqual(p0.elder, [true, true, true]);
  const lf = feat("Town edge and road", "lane"), q = structuredClone(p0);
  q.men = [[0, lf, 0, 0, 1], [0, lf, 1]];
  assert.deepEqual(regions(q).men.get(rootOf(q, 0, lf)), [2, 1, 0], "the elder counts as two stewards");
  const m = tile.moves(p0).find((x) => x.elder && KINDS[p0.row[x.pick]].feats[x.put].kind === "meadow"); // a meadow: it stays out till the end
  assert.ok(m && !tile.allows(p0, { ...m, elder: true, keeper: true }));
  const after = tile.apply(p0, m).position;
  assert.deepEqual([after.elder[p0.seat], after.home[p0.seat]], [false, p0.home[p0.seat]], "the elder goes out, the stewards stay home");
  assert.ok(!tile.moves(after).some((x) => x.elder) || after.seat !== p0.seat);
  for (const seed of ["t1", "t2"]) {
    const g = botGame(tile, choose, { seed, options: { style: "classic", seats: 3, taverns: true, gardens: true }, tiers: TIERS.slice(1), each(match) {
      const w = match.position;
      for (let s = 0; s < 3; s++) assert.equal(w.men.filter((x) => x[2] === s && x[4]).length, w.elder[s] ? 0 : 1, "one elder each, home or out");
    } });
    ended(g, 3);
    replays(g, [tile]);
  }
});
test("traders (version 5): 24 more tiles with 9 wine, 6 wheat and 5 wool, goods to whoever finishes the town, a mason for a second tile, a hog for 1 more a town", async () => {
  const { TRADER_KINDS } = await import("../src/games/tile/tiles.js");
  assert.equal(TRADER_KINDS.reduce((n, [k, c]) => (assert.ok(k >= 0), n + c), 0), 24);
  const wares = [0, 0, 0];
  for (const [k, c] of TRADER_KINDS) for (const F of KINDS[k].feats) if (F.ware !== undefined) { assert.equal(F.kind, "town"); wares[F.ware] += c; }
  assert.deepEqual(wares, [9, 6, 5]);
  const p0 = createMatch(tile, { seed: "tr", options: { style: "classic", seats: 3, traders: true } }).position;
  assert.equal(p0.bag.length + p0.row.length, 72 + 24 - 1);
  assert.deepEqual([p0.mason, p0.hog, p0.goods, p0.part], [[true, true, true], [true, true, true], [[0, 0, 0], [0, 0, 0], [0, 0, 0]], 0]);
  assert.ok(!tile.moves(p0).some((m) => m.mason || m.hog), "nobody has a steward out yet, so no mason or hog may go");
  const lf = feat("Town edge and road", "lane"), q = structuredClone(p0);
  q.men = [[0, lf, 0], [0, lf, 0, 0, 0, 1], [0, lf, 1]];
  assert.deepEqual(regions(q).men.get(rootOf(q, 0, lf)), [1, 1, 0], "a mason counts for nobody");
  // play on until a seat's mason brings a second tile: the same seat lays it, and it never brings a third
  let p = p0, seen = 0;
  const pick = (w, ms, i) => (w.part ? null : ms.find((m) => m.put === NONE && tile.apply(w, m).events.some((e) => e.kind === "again"))) ?? ms.find((m) => m.mason) ?? ms.find((m) => m.put >= 0 && !m.hog) ?? ms[i % ms.length];
  for (let i = 0; !p.over && seen < 3; i++) {
    const s = p.seat, part = p.part, r = tile.apply(p, pick(p, tile.moves(p), i));
    for (const m of tile.moves(p)) assert.ok(tile.allows(p, m));
    if (r.events.some((e) => e.kind === "again")) { seen++; assert.deepEqual([r.position.seat, r.position.part, part], [s, 1, 0]); }
    if (part === 1) assert.ok(r.position.over || r.position.seat !== s, "the second tile ends the turn");
    for (const e of r.events) if (e.kind === "goods") assert.equal(e.seat, s, "the goods go to whoever laid the tile");
    p = r.position;
  }
  assert.ok(seen > 0, "a mason brought a second tile");
  for (const seed of ["tr1", "tr2"]) {
    const g = botGame(tile, choose, { seed, options: { style: "classic", seats: 3, traders: true, taverns: true }, tiers: TIERS.slice(1), each(match) {
      const w = match.position;
      for (let s = 0; s < 3; s++) for (const [aide, home] of [[1, w.mason], [2, w.hog]]) assert.equal(w.men.filter((x) => x[2] === s && x[5] === aide).length, home[s] ? 0 : 1, "one mason and one hog each, home or out");
    } });
    ended(g, 3);
    replays(g, [tile]);
  }
});
test("the lady and the wyrm (version 5): 30 tiles, the wyrm set aside till a smoking hill, its hunt, the sprite, the lady and the stone ring", async () => {
  const { WYRM_KINDS } = await import("../src/games/tile/tiles.js");
  const count = (flag) => WYRM_KINDS.reduce((n, [k, c]) => n + (KINDS[k][flag] !== undefined ? c : 0), 0);
  assert.equal(WYRM_KINDS.reduce((n, [k, c]) => (assert.ok(k >= 0), n + c), 0), 30);
  assert.deepEqual([count("wyrm"), count("hill"), count("ring"), count("lady")], [12, 6, 6, 6]);
  const p0 = createMatch(tile, { seed: "wy", options: { style: "classic", seats: 3, wyrm: true } }).position;
  assert.equal(p0.bag.length + p0.row.length + p0.aside.length, 72 + 30 - 1);
  assert.deepEqual([p0.wyrm, p0.sprite, p0.hunt], [null, null, null]);
  assert.ok(!p0.row.some((k) => KINDS[k].wyrm), "no wyrm tile is drawn before a smoking hill");
  // a board by hand: the start tile, two straight roads east of it, the wyrm on the last; a wyrm tile to lay west
  const road = K("Straight road"), wy = K("Straight road, a wyrm"), q = structuredClone(p0), s = q.seat, o = (s + 1) % 3;
  const meadow = feat("Straight road", "meadow"), lane = feat("Straight road", "lane");
  q.laid = [q.laid[0], [1, 0, road, 1], [2, 0, road, 1]];
  q.wyrm = 2;
  q.row = [wy];
  q.men = [[1, meadow, o]];
  q.home[o]--;
  const lay = tile.moves(q).find((m) => m.at[0] === -1 && m.at[1] === 0 && m.put === lane && m.far === NONE);
  let r = tile.apply(q, lay);
  assert.ok(r.events.some((e) => e.kind === "hunt"));
  assert.deepEqual([r.position.seat, r.position.hunt.left], [s, 6]);
  assert.ok(!r.events.some((e) => e.kind === "score"), "nothing scores before the hunt");
  assert.deepEqual(tile.moves(r.position), [{ step: 3 }], "only west: the wyrm never goes back along its path");
  r = tile.apply(r.position, { step: 3 });
  assert.deepEqual(r.events.find((e) => e.kind === "step").eaten, [[o, 0]], "the steward on the tile it enters goes home");
  assert.deepEqual([r.position.seat, r.position.home[o], r.position.men.length], [o, q.home[o] + 1, 1]);
  r = tile.apply(r.position, { step: 3 }); // onto the start tile, then onto the tile just laid, eating its layer's steward
  r = tile.apply(r.position, { step: 3 });
  assert.ok(r.events.some((e) => e.kind === "rest"), "a dead end ends the hunt");
  assert.deepEqual([r.position.hunt, r.position.men.length, r.position.wyrm, r.position.seat], [null, 0, 3, (s + 1) % 3]);
  // the sprite: 1 at the start of each of its seat's turns, 3 when its steward's feature scores, most or not
  const q2 = structuredClone(q);
  q2.wyrm = null; q2.row = [road]; q2.men = [[1, lane, o], [2, lane, s]]; q2.sprite = [1, lane];
  r = tile.apply(q2, tile.moves(q2).find((m) => m.at[0] === 3 && m.put === NONE && !m.sprite && !m.oust));
  assert.ok(r.events.some((e) => e.kind === "score" && e.what === "sprite" && e.points === 1 && e.seats[0] === o));
  assert.ok(tile.moves(q2).some((m) => m.sprite && m.sprite[0] === 2), "the seat may move the sprite to its own steward");
  assert.ok(!tile.moves(q2).some((m) => m.sprite && m.put !== NONE), "and then places nothing");
  // the stone ring: a steward to a feature on any tile laid that nobody holds
  const ring = K("Three roads meet, a stone ring"), q3 = structuredClone(q2);
  q3.row = [ring]; q3.men = []; q3.sprite = null;
  const far = tile.moves(q3).filter((m) => m.far >= 0);
  assert.ok(far.some((m) => m.far === 1 && m.put === lane), "the road far east, through the ring");
  r = tile.apply(q3, far.find((m) => m.far === 1 && m.put === lane));
  assert.deepEqual(r.position.men, [[1, lane, s]]);
  // the lady: send home a steward of the town her tile joins, instead of placing
  const lady = K("Town edge, three roads meet, a lady"), q4 = structuredClone(q3);
  q4.men = [[0, feat(KINDS[q4.laid[0][2]].name, "town"), o]]; // in the start tile's town, open to the north
  q4.row = [lady];
  const oust = tile.moves(q4).filter((m) => m.oust);
  assert.ok(oust.length > 0 && oust.every((m) => m.put === NONE && !m.sprite));
  r = tile.apply(q4, oust[0]);
  assert.deepEqual([r.position.men.length, r.events.find((e) => e.kind === "oust").of], [0, o]);
  for (const seed of ["wy1", "wy2"]) {
    const g = botGame(tile, choose, { seed, options: { style: "classic", seats: 3, wyrm: true, traders: true }, tiers: TIERS.slice(1), each(match) {
      const w = match.position;
      if (w.wyrm !== null) assert.ok(!w.men.some(([t]) => t === w.wyrm), "nobody shares the wyrm's tile");
      if (w.wyrm === null) assert.ok(!w.row.some((k) => KINDS[k].wyrm));
    } });
    ended(g, 3);
    replays(g, [tile]);
  }
});
test("the original mix is the base game's 72 tiles, kind by kind (ruling 198)", async () => {
  const { MIXES } = await import("../src/games/tile/tiles.js");
  const want = [4, 2, 8, 9, 4, 1, 5, 4, 3, 3, 0, 3, 2, 3, 2, 3, 2, 1, 2, 3, 1, 1, 2, 1, 3];
  assert.deepEqual(MIXES.original.counts.slice(0, want.length), want);
  assert.ok(MIXES.original.counts.slice(want.length).every((n) => n === 0), "no river or orchard tiles in the base box");
  assert.equal(MIXES.original.size, 72);
  assert.equal(KINDS[MIXES.original.start].name, "Town edge and road");
});

test("towers (version 5): 18 tiles, tower pieces, a capture in reach, prisoners, ransom, a swap and a steward on top", async () => {
  const { TOWER_KINDS } = await import("../src/games/tile/tiles.js");
  const { STONES, RANSOM, reach } = await import("../src/games/tile/rules.js");
  assert.equal(TOWER_KINDS.reduce((n, [k, c]) => (assert.ok(KINDS[k].tower), n + c), 0), 18);
  assert.equal(TOWER_KINDS.length, 15);
  const p0 = createMatch(tile, { seed: "tw", options: { style: "classic", seats: 3, tower: true } }).position;
  assert.equal(p0.bag.length + p0.row.length, 72 + 18 - 1);
  assert.deepEqual([p0.stones, p0.jail, p0.tops, p0.tall], [[9, 9, 9], [[], [], []], [], {}]);
  assert.deepEqual([2, 3, 4, 5].map((n) => STONES[n]), [10, 9, 7, 6]);
  // by hand: a tower footing south of the start tile, a rival's steward on the start tile's road
  const field = K("A tower in a field"), road = K("Straight road"), q = structuredClone(p0), s = q.seat, o = (s + 1) % 3;
  const lane = KINDS[q.laid[0][2]].feats.findIndex((F) => F.kind === "lane");
  q.laid = [q.laid[0], [0, 1, field, 0]];
  q.row = [road];
  q.men = [[0, lane, o]];
  q.home[o]--;
  const ups = tile.moves(q).filter((m) => m.tower >= 0);
  assert.ok(ups.length && ups.every((m) => m.tower === 1 && m.put === NONE), "a tower piece goes on the one footing, instead of a steward");
  assert.ok(!tile.moves(q).some((m) => m.top >= 0), "a footing with no tower piece yet cannot be topped");
  let r = tile.apply(q, ups.find((m) => m.at[0] === 1 && m.at[1] === 0));
  assert.deepEqual([r.position.tall[1], r.position.stones[s], r.position.seat], [1, 8, s]);
  assert.deepEqual(reach(r.position, 1).sort(), [0, 1], "a tower 1 tall reaches the tiles next to it, the new one not");
  assert.deepEqual(tile.moves(r.position), [{ capture: null }, { capture: [0, lane] }]);
  r = tile.apply(r.position, { capture: [0, lane] });
  assert.deepEqual([r.position.men, r.position.jail[s], r.position.home[o], r.position.grab, r.position.seat], [[], [[o, 0]], q.home[o], null, (s + 1) % 3]);
  // the owner buys it back, once a turn, if it has the points
  const q2 = structuredClone(r.position);
  assert.ok(!tile.moves(q2).some((m) => m.ransom !== undefined), "no ransom without 3 points");
  q2.score[o] = 5;
  const buy = tile.moves(q2).filter((m) => m.ransom !== undefined);
  assert.deepEqual(buy, [{ ransom: s, piece: 0 }]);
  r = tile.apply(q2, buy[0]);
  assert.deepEqual([r.position.score[o], r.position.score[s], r.position.home[o], r.position.jail[s], r.position.seat, r.position.paid], [5 - RANSOM, RANSOM, q.home[o] + 1, [], o, true]);
  assert.ok(!tile.moves(r.position).some((m) => m.ransom !== undefined), "and only once a turn");
  // two seats that each hold one of the other's give them back at once
  const q3 = structuredClone(q);
  q3.jail[o] = [[s, 0]];
  q3.home[s]--;
  r = tile.apply(q3, ups.find((m) => m.at[0] === 1 && m.at[1] === 0));
  r = tile.apply(r.position, { capture: [0, lane] });
  assert.ok(r.events.some((e) => e.kind === "swap"));
  assert.deepEqual([r.position.jail[s], r.position.jail[o], r.position.home[s], r.position.home[o]], [[], [], q.home[s], q.home[o] + 1]);
  // a steward on top: the tower is finished, and its steward stays there through a season's tally
  const q4 = structuredClone(q);
  q4.tall = { 1: 2 };
  q4.men = [];
  q4.home[o]++;
  const tops = tile.moves(q4).filter((m) => m.top >= 0);
  assert.ok(tops.length && tops.every((m) => m.top === 1));
  r = tile.apply(q4, tops[0]);
  assert.deepEqual([r.position.tops, r.position.home[s]], [[[1, s, 0]], q4.home[s] - 1]);
  assert.ok(!tile.moves({ ...r.position, seat: s }).some((m) => m.tower === 1), "a topped tower grows no more");
});

test("reeves and carts (version 5): 12 tiles, a reeve as strong as its banners, holes for the fountain square, and every piece in play", async () => {
  const { REEVE_KINDS, FOUNT } = await import("../src/games/tile/tiles.js");
  const { MAYOR, GRANARY, holes, corners } = await import("../src/games/tile/rules.js");
  assert.equal(REEVE_KINDS.reduce((n, [k, c]) => (assert.ok(k >= 0), n + c), 0), 12);
  assert.ok(KINDS[FOUNT].fount && KINDS[FOUNT].feats.length === 1 && KINDS[FOUNT].feats[0].kind === "well");
  const p0 = createMatch(tile, { seed: "rv", options: { style: "classic", seats: 3, reeve: true } }).position;
  assert.equal(p0.bag.length + p0.row.length, 72 + 12 - 1);
  assert.deepEqual([p0.mayor, p0.cart, p0.barn, p0.fount, p0.barns, p0.roll, p0.coda], [[true, true, true], [true, true, true], [true, true, true], [true, true, true], [], null, null]);
  assert.equal(GRANARY, 4);
  // the reeve counts its town's banners: none on the start tile's town, two on the walled town, and it still holds the town
  const q = structuredClone(p0), town = KINDS[q.laid[0][2]].feats.findIndex((F) => F.kind === "town"), walled = K("Walled town with two banners");
  q.laid = [q.laid[0], [5, 5, walled, 0]];
  q.men = [[0, town, 0, 0, 0, 0, MAYOR], [1, 0, 1, 0, 0, 0, MAYOR]];
  const R = regions(q), a = R.find(town), b = R.find(16);
  assert.deepEqual([R.men.get(a)[0], R.who.get(a), R.men.get(b)[1], R.who.get(b)], [0, 1, 2, 2]);
  // a hole is an empty cell with a tile on all four sides; a lone tile has no corner four fields meet at
  assert.deepEqual(holes([[0, 0, 0, 0], [1, 1, 0, 0], [-1, 1, 0, 0], [0, 2, 0, 0]]), [[0, 1]]);
  assert.deepEqual(holes([[0, 0, 0, 0], [1, 1, 0, 0], [-1, 1, 0, 0]]), []);
  assert.deepEqual(corners(p0, 0, 1, K("Road to a house"), 0), []);
  // seeded play that leans on the new pieces: every move allowed, every game ends, and each piece is used
  const seen = { fount: 0, mayor: 0, cart: 0, barn: 0, roll: 0, granary: 0 };
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let g = 0; g < 8; g++) {
    let p = createMatch(tile, { seed: "rv" + g, options: { style: "classic", seats: 3, reeve: true } }).position;
    for (let n = 0; !p.over; n++) {
      assert.ok(n < 2000, "the game ends");
      const ms = tile.moves(p), lean = ms.filter((m) => m.pick === NONE || m.mayor || m.cart || m.barn >= 0 || m.roll);
      const m = lean.length && rnd() < 0.5 ? lean[(rnd() * lean.length) | 0] : ms[(rnd() * ms.length) | 0];
      assert.ok(tile.allows(p, m));
      if (m.pick === NONE) seen.fount++;
      if (m.mayor) seen.mayor++;
      if (m.cart) seen.cart++;
      if (m.barn >= 0) seen.barn++;
      if (m.roll) seen.roll++;
      const r = tile.apply(p, m);
      seen.granary += r.events.filter((e) => e.what === "granary").length;
      p = r.position;
    }
  }
  for (const [x, n] of Object.entries(seen)) assert.ok(n > 0, `${x} is used`);
});
test("the crown and the bandit (version 5): 5 tiles; each goes to whoever finishes a bigger town or lane, and scores each finished one at the end", async () => {
  const { CROWN_KINDS } = await import("../src/games/tile/tiles.js");
  assert.equal(CROWN_KINDS.reduce((n, [k, c]) => (assert.ok(k >= 0), n + c), 0), 5);
  const p0 = createMatch(tile, { seed: "cr", options: { style: "classic", seats: 3, crown: true } }).position;
  assert.equal(p0.bag.length + p0.row.length, 72 + 5 - 1);
  assert.deepEqual(p0.crown, [null, null]);
  assert.equal(createMatch(tile, { seed: "cr", options: { style: "classic", seats: 3 } }).position.crown, undefined);
  // the crossing towns stay two towns, each ringed by both fields
  const X = KINDS[K("Two towns crossing")];
  assert.deepEqual(X.feats.map((F) => F.kind), ["town", "town", "meadow", "meadow"]);
  let taken = 0;
  for (let g = 0; g < 4; g++) {
    let p = createMatch(tile, { seed: "cr" + g, options: { style: "classic", seats: 2 + g, crown: true, reeve: g % 2 === 1 } }).position;
    const best = [0, 0];
    while (!p.over) {
      const ms = tile.moves(p), r = tile.apply(p, ms[(g * 7 + p.laid.length * 13) % ms.length]);
      for (const e of r.events.filter((x) => x.kind === "crown")) {
        const w = e.what === "town" ? 0 : 1;
        assert.ok(e.size > best[w], "only a bigger one takes it");
        best[w] = e.size;
        assert.equal(e.seat, p.seat);
        taken++;
      }
      p = r.position;
      if (p.over) {
        const R = regions(p), n = (kind) => [...R.info.values()].filter((i) => i.kind === kind && i.open === 0).length;
        for (const [w, what, kind] of [[0, "crown", "town"], [1, "bandit", "lane"]]) {
          const ev = r.events.find((e) => e.what === what);
          if (p.crown[w] && n(kind)) assert.deepEqual([ev.seats, ev.points], [[p.crown[w][0]], n(kind)]);
          else assert.equal(ev, undefined);
        }
      }
    }
  }
  assert.ok(taken > 0);
});

test("the walled city (version 5): twelve tiles laid first, one finished town; stewards go in, join what scores, and go out at the end", async () => {
  const { COUNT_KINDS } = await import("../src/games/tile/tiles.js");
  const { QUARTERS, inQuarter } = await import("../src/games/tile/rules.js");
  const p0 = createMatch(tile, { seed: "ct", options: { style: "classic", seats: 3, count: true } }).position, plain = createMatch(tile, { seed: "ct", options: { style: "classic", seats: 3 } }).position;
  assert.equal(p0.laid.length, 12);
  assert.deepEqual(p0.city, { at: 0, men: [] });
  assert.equal(plain.city, undefined);
  assert.equal(p0.bag.length + p0.row.length, plain.bag.length + plain.row.length); // the start tile stays in the box
  const R = shape(p0.laid), towns = new Set(p0.laid.flatMap(([, , k], t) => KINDS[k].feats.flatMap((F, f) => (F.city ? [R.find(t * 16 + f)] : []))));
  assert.equal(towns.size, 1);
  const city = R.info.get([...towns][0]);
  assert.equal(city.open, 0);
  assert.equal(city.tiles, 10); // the two middle tiles touch no field, so hold no part of it: no one scores the city itself
  assert.deepEqual(QUARTERS, ["town", "lane", "well", "meadow"]);
  // with the forked river its spring lies below the city, and the river is laid first from there
  const wet = createMatch(tile, { seed: "ct", options: { style: "classic", seats: 2, count: true, river2: true } }).position;
  assert.equal(wet.laid.length, 13);
  assert.deepEqual(wet.laid[12].slice(0, 2), [-1, 2]);
  assert.ok(COUNT_KINDS.every(([k, x, y], i) => wet.laid[i][2] === k && wet.laid[i][0] === x && wet.laid[i][1] === y));
  // whole games: every steward is home, on the board or in the city; the city's choices all come up
  const seen = { join: 0, enter: 0, land: 0 };
  for (let g = 0; g < 10; g++) {
    let p = createMatch(tile, { seed: "ct" + g, options: { style: "classic", seats: 2 + (g % 4), count: true, river2: g === 9 } }).position, n = 0;
    const dice = { pick: (a) => a[(n * 7 + g) % a.length] };
    while (!p.over && n++ < 4000) {
      const all = tile.moves(p), m = g % 2 ? dice.pick(all) : choose(p, { below: () => 0, pick: (a) => a[0], shuffle: (a) => a }, "normal");
      const r = lay(p, m);
      for (const e of r.events) if (seen[e.kind] !== undefined) seen[e.kind]++;
      p = r.position;
      if (p.city && !p.over) for (let s = 0; s < p.seats; s++) assert.equal(p.home[s] + p.men.filter(([, , o]) => o === s).length + p.city.men.filter(([o]) => o === s).length, p.rule.stewards);
      if (p.ward?.step === "join") assert.ok(inQuarter(p, p.ward.list[0][0], p.ward.list[0][3]) > 0);
    }
    assert.ok(p.over, `game ${g} ended`);
    assert.equal(p.city.men.length, 0);
  }
  assert.ok(seen.enter > 0 && seen.join > 0 && seen.land > 0, JSON.stringify(seen));
});
test("causeways, manors and fairs (version 5): 12 tiles, 3 causeways and 3 manors each (2 at five), the fair's market, and every piece in play", async () => {
  const { FAIR_KINDS, SPANS } = await import("../src/games/tile/tiles.js");
  assert.equal(FAIR_KINDS.reduce((a, [, n]) => a + n, 0), 12);
  assert.equal(FAIR_KINDS.filter(([k]) => KINDS[k].fair).reduce((a, [, n]) => a + n, 0), 8);
  // a causeway turns a kind into its variant with one more lane, straight from field edge to field edge
  for (const [k, sp] of SPANS.entries()) for (const v of sp) if (v >= 0) {
    const F = KINDS[v].feats.filter((x) => x.span);
    assert.equal(F.length, 1, KINDS[v].name);
    assert.equal(Math.abs(F[0].edges[0] - F[0].edges[1]), 2);
    assert.equal(KINDS[v].feats.length, KINDS[k].feats.length + 1);
  }
  const on = createMatch(tile, { seed: "bz", options: { style: "classic", seats: 3, fair: true } }).position, off = createMatch(tile, { seed: "bz", options: { style: "classic", seats: 3 } }).position;
  assert.equal(on.bag.length + on.row.length, off.bag.length + off.row.length + 12);
  assert.deepEqual([on.spans, on.manor], [[3, 3, 3], [3, 3, 3]]);
  assert.equal(off.spans, undefined);
  const five = createMatch(tile, { seed: "bz", options: { style: "classic", seats: 5, fair: true } }).position;
  assert.deepEqual([five.spans, five.manor], [[2, 2, 2, 2, 2], [2, 2, 2, 2, 2]]);
  // whole games: stewards are home, on the board or in an unscored manor; points sum with the market's trades
  const seen = { causeway: 0, manor: 0, sale: 0, bid: 0, bought: 0, scored: 0 };
  for (let g = 0; g < 4; g++) {
    let p = createMatch(tile, { seed: "bz" + g, options: { style: "classic", seats: 2 + g, fair: true } }).position, n = 0;
    while (!p.over && n++ < 4000) {
      const all = tile.moves(p), m = g ? all[(n * 7 + g) % all.length] : choose(p, { below: () => 0, pick: (a) => a[0], shuffle: (a) => a }, "normal");
      const r = lay(p, m);
      for (const e of r.events) { if (seen[e.kind] !== undefined) seen[e.kind]++; if (e.kind === "score" && e.what === "manor") seen.scored++; }
      p = r.position;
      if (!p.over) for (let s = 0; s < p.seats; s++) assert.equal(p.home[s] + p.men.filter(([, , o]) => o === s).length + p.manors.filter((x) => x.seat === s && !x.done).length, p.rule.stewards);
    }
    assert.ok(p.over, `game ${g} ended`);
    assert.equal(p.bag.length, 0);
  }
  assert.ok(Object.values(seen).every((v) => v > 0), JSON.stringify(seen));
});

test("besieged towns (version 5): 4 tiles, a town under siege scores 1 a tile finished and nothing unfinished, twice in fields, and a piece may get out by a chapel", async () => {
  const { SIEGE_KINDS, SPANS } = await import("../src/games/tile/tiles.js");
  const { ripe } = await import("../src/games/tile/rules.js");
  assert.deepEqual(SIEGE_KINDS.map(([k, n]) => [KINDS[k].siege, n]), [[1, 1], [1, 1], [1, 1], [1, 1]]);
  assert.ok(SIEGE_KINDS.some(([k]) => SPANS[k].some((v) => v >= 0 && KINDS[v].siege))); // a causeway keeps the siege
  // scoring by hand: a town of three tiles and a banner
  const town = (sieges, open, halls = 0) => ({ kind: "town", tiles: 3, markets: 1, sieges, open, gates: [], halls, inns: 0, wares: [0, 0, 0] });
  const on = { rule: { siege: true } }, off = { rule: { siege: false } };
  assert.deepEqual([worth(on, town(1, 0), "done"), worth(on, town(1, 2), "tile"), worth(off, town(1, 0), "done"), worth({ rule: { siege: true, taverns: true } }, town(1, 0, 1), "done")], [4, 0, 8, 8]);
  const R = { rule: { siege: true }, info: new Map([[1, town(1, 0)], [2, town(0, 0)], [3, town(1, 1)]]) };
  assert.equal(ripe(R, [1, 2, 3]), 3);
  assert.equal(worth(R, { kind: "meadow", towns: [1, 2, 3], wells: 0, herds: 0 }), 6); // our fields: 2 a finished town, 4 for the besieged one
  assert.equal(worth({ ...R, rule: { siege: true, fields: "original" } }, { kind: "meadow", towns: [1], wells: 0, herds: 0 }), 6); // the original's: 6
  const a = createMatch(tile, { seed: "sg", options: { style: "classic", seats: 3, siege: true } }).position, b = createMatch(tile, { seed: "sg", options: { style: "classic", seats: 3 } }).position;
  assert.equal(a.bag.length + a.row.length, b.bag.length + b.row.length + 4);
  assert.equal(b.flee, undefined);
  // whole games with the others' pieces in too: every piece is home or on the board, and some get out
  const seen = { flee: 0, stay: 0 };
  for (let g = 0; g < 4; g++) {
    let p = createMatch(tile, { seed: "sg" + g, options: { style: "classic", seats: 2 + g, siege: true, length: "full", ...(g === 3 ? { reeve: true, taverns: true } : {}) } }).position, n = 0;
    while (!p.over && n++ < 4000) {
      const all = tile.moves(p), m = g ? (p.flee ? all[n % all.length] : all[(n * 7 + g) % all.length]) : choose(p, { below: () => 0, pick: (x) => x[0], shuffle: (x) => x }, "normal");
      const r = lay(p, m);
      for (const e of r.events) if (seen[e.kind] !== undefined) seen[e.kind]++;
      p = r.position;
      if (!p.over) for (let s = 0; s < p.seats; s++) assert.equal(p.home[s] + p.men.filter(([, , o, k, e, aide, role]) => o === s && !k && !e && !aide && !role).length, p.rule.stewards);
    }
    assert.ok(p.over, `game ${g} ended`);
  }
  assert.ok(seen.flee > 0 && seen.stay > 0, JSON.stringify(seen));
});
test("hermitages (version 5): 5 tiles, never one beside two chapels nor a chapel beside two, and a steward on one finished first sends the other home with nothing", async () => {
  const { HERMIT_KINDS, SPANS } = await import("../src/games/tile/tiles.js");
  assert.deepEqual(HERMIT_KINDS.map(([k, n]) => [KINDS[k].hermit, n]), [[1, 1], [1, 1], [1, 1], [1, 1], [1, 1]]);
  assert.ok(HERMIT_KINDS.some(([k]) => SPANS[k].some((v) => v >= 0 && KINDS[v].hermit)));
  const C = K("Chapel in a field"), H = K("Hermitage in a field"), laid = [[0, 0, C, 0], [1, 0, H, 0]];
  assert.equal(fits(laid, 2, 0, C, 0), false); // the hermitage would have two chapels beside it
  assert.equal(fits(laid, -1, 0, H, 0), false); // the chapel would have two hermitages beside it
  assert.equal(fits(laid, 1, 1, C, 0), false);
  assert.equal(fits(laid, 2, 0, H, 0), true); // two hermitages side by side are fine
  assert.equal(fits([[0, 0, C, 0]], 1, 0, C, 0), true);
  const a = createMatch(tile, { seed: "hm", options: { style: "classic", seats: 3, hermit: true } }).position, b = createMatch(tile, { seed: "hm", options: { style: "classic", seats: 3 } }).position;
  assert.equal(a.bag.length + a.row.length, b.bag.length + b.row.length + 5);
  const seen = { duel: 0 };
  for (let g = 0; g < 8; g++) {
    let p = createMatch(tile, { seed: "hm" + g, options: { style: "classic", seats: 2 + (g % 4), hermit: true, length: "full", ...(g === 3 ? { siege: true, reeve: true } : {}) } }).position, n = 0;
    while (!p.over && n++ < 4000) {
      const all = tile.moves(p), holy = (x) => x.put >= 0 && KINDS[p.row[x.pick]]?.feats[x.put]?.kind === "well", near = (x) => p.laid.some(([lx, ly, o]) => Math.max(Math.abs(lx - x.at[0]), Math.abs(ly - x.at[1])) === 1 && KINDS[o].feats.some((F) => F.kind === "well") && !KINDS[o].hermit !== !KINDS[p.row[x.pick]].hermit);
      const fill = (x) => p.men.some(([t, f]) => KINDS[p.laid[t][2]].feats[f].kind === "well" && Math.max(Math.abs(p.laid[t][0] - x.at[0]), Math.abs(p.laid[t][1] - x.at[1])) === 1);
      const m = all.find((x) => holy(x) && near(x)) ?? all.find((x) => x.put < 0 && fill(x)) ?? all.find(holy) ?? all[(n * 7 + g) % all.length]; // stewards to chapels and hermitages beside others, then tiles round them
      const r = lay(p, m);
      for (const e of r.events) if (seen[e.kind] !== undefined) seen[e.kind]++;
      p = r.position;
      if (!p.over) for (let s = 0; s < p.seats; s++) assert.equal(p.home[s] + p.men.filter(([, , o, k, e, aide, role]) => o === s && !k && !e && !aide && !role).length, p.rule.stewards);
    }
    assert.ok(p.over, `game ${g} ended`);
  }
  assert.ok(seen.duel > 0, JSON.stringify(seen));
});
test("shades (version 5): each seat's second steward, sent after the first to another free feature of the same tile, last of the turn, and home as a steward", () => {
  const seen = { shade: 0, noshade: 0, back: 0 };
  for (let g = 0; g < 6; g++) {
    let p = createMatch(tile, { seed: "sh" + g, options: { style: "classic", seats: 2 + (g % 4), shade: true, length: "full", ...(g === 2 ? { wyrm: true, reeve: true } : g === 4 ? { siege: true, traders: true } : {}) } }).position, n = 0;
    assert.deepEqual(p.shade, Array(p.seats).fill(true));
    while (!p.over && n++ < 4000) {
      const all = tile.moves(p);
      let m;
      if (p.wisp) {
        const t = p.wisp.t, firsts = p.men.filter(([mt, , o, , , aide, role]) => mt === t && o === p.wisp.by && !aide && role !== 3);
        for (const x of all) if (x.shade && x.shade[0] === t) assert.ok(!firsts.some(([, f]) => f === x.shade[1]), "never the first piece's feature");
        assert.ok(all.some((x) => x.shade === null));
        m = all.length > 1 && (n + g) % 3 ? all[1 + ((n * 5) % (all.length - 1))] : all[0];
      } else m = all[(n * 7 + g) % all.length];
      const was = p.shade ? [...p.shade] : null, r = lay(p, m);
      for (const e of r.events) if (seen[e.kind] !== undefined) seen[e.kind]++;
      p = r.position;
      if (was && p.shade) for (let s = 0; s < p.seats; s++) if (!was[s] && p.shade[s]) seen.back++;
      if (!p.over) for (let s = 0; s < p.seats; s++) {
        assert.equal((p.shade[s] ? 1 : 0) + p.men.filter(([, , o, , , , role]) => o === s && role === 3).length, 1, "one shade a seat");
        assert.equal(p.home[s] + p.men.filter(([, , o, k, e, aide, role]) => o === s && !k && !e && !aide && !role).length, p.rule.stewards);
      }
    }
    assert.ok(p.over, `game ${g} ended`);
  }
  assert.ok(seen.shade > 0 && seen.noshade > 0 && seen.back > 0, JSON.stringify(seen));
  // the shade counts as a steward: two of a seat's pieces in one town outweigh one of another's
  const R = regions({ seats: 2, laid: [[0, 0, K("Chapel in a field"), 0]], men: [[0, feat("Chapel in a field", "well"), 0, 0, 0, 0, 3]] });
  assert.deepEqual([...R.men.values()][0], [1, 0]);
});
test("lake boats (version 5): eight lake tiles, a boat on each joining two of its roads, moved by roads laid on to it", () => {
  const a = createMatch(tile, { seed: "lb", options: { style: "classic", seats: 3, boat: true } }).position, b = createMatch(tile, { seed: "lb", options: { style: "classic", seats: 3 } }).position;
  assert.equal(a.bag.length + a.row.length, b.bag.length + b.row.length + 8);
  const seen = { boat: 0, row: 0 };
  for (let g = 0; g < 6; g++) {
    let p = createMatch(tile, { seed: "lb" + g, options: { style: "classic", seats: 2 + (g % 4), boat: true, length: "full", ...(g === 2 ? { shade: true, wyrm: true } : g === 4 ? { siege: true, traders: true } : {}) } }).position, n = 0;
    while (!p.over && n++ < 5000) {
      const all = tile.moves(p);
      if (p.raft) { const o = p.raft.list[0]; assert.ok(PAIRS[p.laid[o][2]]); assert.equal(all.length, PAIRS[p.laid[o][2]].length); }
      const m = p.raft ? all[(n * 5 + g) % all.length] : all[(n * 7 + g) % all.length];
      const r = tile.apply(p, m);
      for (const e of r.events) if (seen[e.kind] !== undefined) seen[e.kind]++;
      p = r.position;
      if (p.over || "pick" in tile.moves(p)[0]) p.laid.forEach(([, , k, , boat]) => { if (PAIRS[k]) assert.ok(boat >= 0 && boat < PAIRS[k].length, "every lake laid has its boat"); });
      if (!p.over) for (let s = 0; s < p.seats; s++) assert.equal(p.home[s] + p.men.filter(([, , o, k, e, aide, role]) => o === s && !k && !e && !aide && !role).length, p.rule.stewards);
    }
    assert.ok(p.over, `game ${g} ended`);
  }
  assert.ok(seen.boat > 0 && seen.row > 0, JSON.stringify(seen));
  // a boat joins the two roads it is set across into one; the others end at the lake
  const L = KINDS.findIndex((K) => K.name === "Four roads to a lake"), R = shape([[0, 0, L, 0, 0]]), [f0, f1, f2] = PAIRS[L][0].concat(PAIRS[L][5][0]);
  assert.equal(R.find(f0), R.find(f1));
  assert.notEqual(R.find(f0), R.find(f2));
});

test("knolls and flocks (version 5): 18 tiles, a herder per seat whose flock grows or comes home, knolls that bury a tile and break ties, vines round chapels", async () => {
  const { shape, worth } = await import("../src/games/tile/rules.js");
  const a = createMatch(tile, { seed: "hs", options: { style: "classic", seats: 3, flock: true } }).position, b = createMatch(tile, { seed: "hs", options: { style: "classic", seats: 3 } }).position;
  assert.equal(a.bag.length + a.row.length, b.bag.length + b.row.length + 18);
  const seen = { flock: 0, wolf: 0, under: 0, pen: 0 };
  for (let g = 0; g < 6; g++) {
    let p = createMatch(tile, { seed: "hs" + g, options: { style: "classic", seats: 2 + (g % 4), flock: true, length: "full", ...(g === 2 ? { wyrm: true, boat: true } : g === 4 ? { shade: true, traders: true } : {}) } }).position, n = 0;
    while (!p.over && n++ < 5000) {
      const all = tile.moves(p), herders = all.filter((m) => m.shepherd >= 0);
      const m = p.drove ? all[(n + g) % 2] : herders.length && n % 3 === 0 ? herders[n % herders.length] : all[(n * 7 + g) % all.length];
      assert.ok(tile.allows(p, m));
      const r = tile.apply(p, m);
      for (const e of r.events) { if (seen[e.kind] !== undefined) seen[e.kind]++; if (e.kind === "score" && e.what === "flock") seen.pen++; }
      p = r.position;
      assert.equal(p.fold.length + p.herd.reduce((x, h) => x + (h ? h[2].length : 0), 0), 18, "every token is in the bag or a flock");
      if (!p.over) for (let s = 0; s < p.seats; s++) assert.equal(p.home[s] + p.men.filter(([, , o, k, e, aide, role]) => o === s && !k && !e && !aide && !role).length, p.rule.stewards);
    }
    assert.ok(p.over, `game ${g} ended`);
  }
  assert.ok(seen.flock > 0 && seen.wolf > 0 && seen.under > 0 && seen.pen > 0, JSON.stringify(seen));
  // the eighteen names are their own, and the split edge keeps its two fields apart from one another
  const K2 = (name) => { const i = KINDS.findIndex((X) => X.name === name); assert.equal(KINDS.findLastIndex((X) => X.name === name), i, name); return i; };
  const S = K2("Town edge, the field split, with vines"), M = K2("Three roads meet, with vines"), C = K2("A road to a chapel, and a road bending north to east");
  const R0 = shape([[0, 0, S, 0], [0, 1, S, 2]]), mead = KINDS[S].feats.flatMap((F, f) => (F.kind === "meadow" ? [f] : []));
  assert.notEqual(R0.find(mead[0]), R0.find(mead[1]));
  assert.notEqual(R0.find(16 + mead[0]), R0.find(16 + mead[1]));
  // a finished chapel with three tiles of vines round it scores 9 + 9
  const ring = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].map(([x, y], i) => [x, y, i < 3 ? M : K2("Two road ends, facing, on a knoll"), 0]);
  const R1 = shape([[0, 0, C, 0], ...ring]), well = KINDS[C].feats.findIndex((F) => F.kind === "well"), info = R1.info.get(R1.find(well));
  assert.equal(info.vines, 3);
  assert.equal(worth(R1, info, "done"), 18);
});

test("fairs and tumblers (version 5): 20 tiles, the pavilion's acts, tumblers stacked three high, a showman per seat", () => {
  const a = createMatch(tile, { seed: "bt", options: { style: "classic", seats: 3, tent: true } }).position, b = createMatch(tile, { seed: "bt", options: { style: "classic", seats: 3 } }).position;
  assert.equal(a.bag.length + a.row.length, b.bag.length + b.row.length + 20);
  const seen = { act: 0, tent: 0, tumblers: 0, showman: 0, tumbler: 0, show: 0, cheer: 0 };
  for (let g = 0; g < 6; g++) {
    let p = createMatch(tile, { seed: "bt" + g, options: { style: "classic", seats: 2 + (g % 4), tent: true, length: "full", ...(g === 2 ? { flock: true, boat: true } : g === 4 ? { shade: true, traders: true } : {}) } }).position, n = 0;
    while (!p.over && n++ < 5000) {
      const all = tile.moves(p), extra = all.filter((m) => m.tumbler >= 0 || m.cheer >= 0 || m.show);
      const m = p.drove ? all[(n + g) % 2] : extra.length && n % 2 === 0 ? extra[n % extra.length] : all[(n * 7 + g) % all.length];
      assert.ok(tile.allows(p, m));
      if (m.tumbler >= 0) seen.tumbler++;
      if (m.show) seen.show++;
      if (m.cheer >= 0) { seen.cheer++; assert.equal(p.stacks[m.cheer].length, 3); }
      const r = tile.apply(p, m);
      for (const e of r.events) { if (e.kind === "act" || e.kind === "tent") seen[e.kind]++; if (e.kind === "score" && (e.what === "tumblers" || e.what === "showman")) seen[e.what]++; }
      p = r.position;
      assert.ok(Object.values(p.stacks).every((st) => st.length <= 3));
      assert.ok(p.show.length === p.seats && p.men.filter((x) => x[6] === 4).length + p.show.filter(Boolean).length === p.seats, "one showman a seat");
      if (!p.over) for (let s = 0; s < p.seats; s++) assert.equal(p.home[s] + p.men.filter(([, , o, k, e, aide, role]) => o === s && !k && !e && !aide && !role).length + Object.values(p.stacks).flat().filter((o) => o === s).length, p.rule.stewards);
    }
    assert.ok(p.over, `game ${g} ended`);
    assert.equal(Object.keys(p.stacks).length, 0, "every tumbler came home at the end");
  }
  assert.ok(Object.values(seen).every((v) => v > 0), JSON.stringify(seen));
  // the twenty names are their own; a road ends at the pavilion; the town corner's west-side field meets the town
  const K2 = (name) => { const i = KINDS.findIndex((X) => X.name === name); assert.equal(KINDS.findLastIndex((X) => X.name === name), i, name); return i; };
  const C = KINDS[K2("Town corner, two road ends, and a pavilion")], G = KINDS[K2("Two road ends at a corner, at a tumblers' green")];
  assert.ok(C.tent && G.tumble && !C.tumble);
  assert.deepEqual(C.feats.filter((F) => F.kind === "meadow").map((F) => F.towns.length), [1, 0, 1]);
  assert.equal(G.feats.filter((F) => F.kind === "lane").length, 2);
});
