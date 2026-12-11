// SPDX-License-Identifier: AGPL-3.0-or-later
// Concerto of Conquest, as its rules stand. These check what should survive coming tweaks to dice and turn order:
// no win rates, dice sequences, turn orders or whole-game fingerprints are written down here. The genre rules that
// ruling 119 fixed for Traditional (3 dice against 2, a muster floor of 3, land bonuses by size and borders, trading
// at once after a knockout) are checked as rules, not as outcomes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chance, createMatch, seedState } from "../src/core/index.js";
import { BAG, EXPANSIONS, HAND, NONE, SAFETY, SWITCHES, TRAIL, amounts, banners, stands, trailing, boardOf, bonusOf, bordersOf, cellsOf, gain, goalOf, muster, nearOf, odds, setWorth, setsOf, toll, wholeOf } from "../src/games/banners/rules.js";
import { DICE, fair, meet, odds as diceOdds, toll as diceToll } from "../src/games/banners/dice.js";
import { areaBoard } from "../src/games/areas.js";
import { TIERS, choose } from "../src/games/banners/bot.js";
import { SLOW, botGame, ended, inList, passive, refused, replays, same, sameEachStep, slowOnly } from "./fixtures/bots.js";

const STYLES = ["classic", "custom", "ours"]; // Traditional, Custom with its normal switches, Capo
const start = (seats = 2, style = "ours", seed = "b") => createMatch(banners, { seed, options: { seats, style } });
/** A bare board in the attack phase: hand out places as [province, seat, strength]. Everything else is neutral, strength 1. */
function made(list, { seats = 2, style = "ours", ...over } = {}) {
  const p = structuredClone(start(seats, style).position), n = b.near.length; // every rule set on the world of 57 (Traditional's own is the atlas)
  Object.assign(p, { map: "world", owner: Array(n).fill(NONE), str: Array(n).fill(1), seat: 0, first: 0, step: 0, round: 1, phase: "attack", left: 0, took: 0, pend: null, over: null, hands: p.hands.map(() => []), outBy: Array(seats).fill(NONE) });
  for (const [i, s, n] of list) { p.owner[i] = s; p.str[i] = n; }
  return Object.assign(p, over);
}
const b = boardOf(start().position), A = 0, B = b.near[A][0];
const apart = (...xs) => b.near.findIndex((n, i) => !xs.includes(i) && xs.every((x) => !n.includes(x)));
const far = apart(A, B), far2 = apart(A, B, far);
/** Fight until the attack is settled; strength 40 against 1 takes the place every time it is tried here. */
const roller = (seed) => chance(seedState(seed));
const win = (p, from, to, seed = "w") => banners.apply(p, { do: "attack", from, to, roll: "all" }, chance(seedState(seed)));

/** What must hold after every move of any game. */
function sound(m) {
  const p = m.position;
  p.owner.forEach((o, i) => {
    assert.ok(o === NONE || (Number.isInteger(o) && o >= 0 && o < p.seats));
    assert.ok(Number.isInteger(p.str[i]) && p.str[i] >= (o === NONE ? 0 : 1), `province ${i}: strength ${p.str[i]}`);
  });
  if (p.over) return;
  assert.ok(p.owner.includes(p.seat) || p.phase === "claim", "the seat to move still holds land");
  assert.ok(["claim", "setup", "block", "capital", "place", "attack", "occupy"].includes(p.phase));
  assert.ok(Number.isInteger(p.left) && p.left >= 0);
  if (p.phase === "occupy") assert.ok(p.owner[p.pend.from] === p.seat && p.owner[p.pend.to] === p.seat);
}

test("every rule set and seat count: bots play to an end within the cap, every move legal, and the save replays", () => {
  const seats = SLOW ? [2, 3, 4, 5, 6] : [2, 3, 4];
  for (const style of STYLES) for (const n of seats) {
    const m = botGame(banners, choose, { seed: `all ${style} ${n}`, options: { seats: n, style }, tiers: n === 2 ? ["normal", "easy"] : ["normal", "easy", "normal"], each: sound });
    const r = ended(m, n);
    for (const w of r.winners) assert.ok(cellsOf(m.position, w) > 0, "a winner holds land");
    replays(m, [banners]);
  }
});
test("expansions: a game with all of them on, in each rule set, plays to an end and replays", () => {
  const all = Object.fromEntries(EXPANSIONS.map((x) => [x, true]));
  for (const style of STYLES) {
    const m = botGame(banners, choose, { seed: "x " + style, options: { seats: 3, style, ...all }, tiers: ["normal", "easy", "normal"], each: sound });
    ended(m, 3);
    replays(m, [banners]);
  }
});
test("random play in each rule set stays sound and replays", { skip: slowOnly }, () => {
  for (const style of STYLES) for (const n of [2, 4]) {
    const m = botGame(banners, choose, { seed: "r " + style, options: { seats: n, style }, tiers: ["random"], each: sound });
    ended(m, n);
    replays(m, [banners]);
  }
});
test("the same seed and bots play the same game, and replaying the moves passes through the same positions", () => {
  const run = (seed) => botGame(banners, choose, { seed, options: { seats: 3, style: "ours" }, tiers: TIERS });
  const a = run("same"), c = run("same");
  assert.ok(same(a.list, c.list));
  assert.equal(a.fingerprint(), c.fingerprint());
  assert.notEqual(run("other").fingerprint(), a.fingerprint());
  sameEachStep(a);
});
test("rule sets: Traditional and Capo fix their own rules; Custom takes each switch as given", () => {
  const odd = Object.fromEntries(Object.entries(SWITCHES).map(([k, o]) => [k, o.values.find((v) => v !== o.normal)]));
  const rule = (o) => createMatch(banners, { seed: "s", options: o }).position.rule;
  // the trailing hand is not a switch: Custom always has it (ruling 170)
  assert.deepEqual(rule({ style: "custom", ...odd }), { ...odd, trail: TRAIL });
  assert.deepEqual(rule({ style: "custom" }), { ...Object.fromEntries(Object.entries(SWITCHES).map(([k, o]) => [k, o.normal])), trail: TRAIL });
  for (const style of ["classic", "ours"]) assert.deepEqual(rule({ style, ...odd }), rule({ style }));
  assert.notDeepEqual(rule({ style: "classic" }), rule({ style: "ours" }));
});
test("illegal moves are refused and change nothing", () => {
  const m = start(2, "ours"), p = m.position, before = m.fingerprint(), mine = p.owner.indexOf(p.seat), theirs = p.owner.findIndex((o) => o !== NONE && o !== p.seat);
  assert.equal(p.phase, "place");
  for (const bad of [{ do: "attack", from: mine, to: b.near[mine][0], roll: "all" }, { do: "end" }, { do: "place", at: theirs, n: 1 }, { do: "place", at: NONE, n: 1 }, { do: "place", at: mine, n: p.left + 1 }, { do: "place", at: mine, n: 0 }, { do: "place", at: mine, n: 1, extra: 1 }, { do: "occupy", n: 1 }, { do: "claim", at: mine }, { do: "fly" }]) {
    assert.throws(() => m.play(bad), refused("illegal"), JSON.stringify(bad));
  }
  for (const bad of [undefined, 0.5, () => 1]) assert.throws(() => m.play(bad), refused("shape"));
  assert.equal(m.fingerprint(), before);
  assert.equal(m.list.length, 0);
});
test("an attack needs two strength, goes to a neighbour, and never at your own province", () => {
  let looked = 0, tried = 0;
  botGame(banners, choose, {
    seed: "own", options: { seats: 3, style: "classic" }, tiers: ["normal", "easy", "normal"], cap: 1500,
    each(m) {
      const p = m.position;
      if (p.phase !== "attack" || looked > 30) return;
      looked++;
      const list = m.legal();
      for (const a of list.filter((x) => x.do === "attack")) {
        assert.equal(p.owner[a.from], p.seat); assert.ok(p.str[a.from] >= 2); assert.ok(nearOf(p, a.from).includes(a.to)); assert.notEqual(p.owner[a.to], p.seat);
      }
      const own = p.owner.flatMap((o, from) => (o === p.seat && p.str[from] >= 2 ? nearOf(p, from).filter((to) => p.owner[to] === p.seat).map((to) => ({ do: "attack", from, to, roll: "all" })) : []));
      for (const x of own) assert.ok(!inList(list, x), "an attack at your own province is offered");
      if (own.length && tried < 3) { tried++; const f = m.fingerprint(); assert.throws(() => m.play(own[0]), refused("illegal")); assert.equal(m.fingerprint(), f); }
    },
  });
  assert.ok(looked > 5 && tried > 0, `looked at ${looked}, tried ${tried}`);
});
test("placing: what is mustered is offered only on your own land, and placing all of it starts the attack", () => {
  const m = createMatch(banners, { seed: "b", options: { seats: 3, style: "custom", start: "far" } }), p = m.position; // a full first turn
  assert.equal(p.left, muster(p, p.seat).all);
  for (const x of m.legal().filter((x) => x.do === "place")) { assert.equal(p.owner[x.at], p.seat); assert.ok(x.n >= 1 && x.n <= p.left); }
  const at = p.owner.indexOf(p.seat);
  m.play({ do: "place", at, n: p.left });
  assert.equal(m.position.phase, "attack"); assert.equal(m.position.left, 0); assert.equal(m.position.str[at], p.str[at] + p.left);
});
test("a won fight moves one in, offers the rest from none to all but one, and moving it keeps every unit", () => {
  const p = made([[A, 0, 40], [B, 1, 1], [far, 1, 3]]), { position: q, events } = win(p, A, B);
  assert.ok(events.find((e) => e.kind === "fight").won);
  assert.equal(q.owner[B], 0); assert.equal(q.str[B], 1); assert.equal(q.phase, "occupy");
  const lost = events.find((e) => e.kind === "fight").lost.attacker;
  assert.equal(q.str[A] + q.str[B], 40 - lost);
  const n = banners.moves(q).map((x) => x.n);
  assert.equal(n[0], 0); assert.equal(n.at(-1), q.str[A] - 1);
  const r = banners.apply(q, { do: "occupy", n: n.at(-1) }).position;
  assert.equal(r.str[A], 1); assert.equal(r.str[B], q.str[A]); assert.equal(r.phase, "attack"); assert.equal(r.pend, null);
});
test("putting a seat out hands its cards to the one who did it, and the turn passes it by", () => {
  const p = made([[A, 0, 40], [B, 1, 1], [far, 2, 3], [far2, 2, 3]], { seats: 3, style: "custom", hands: [[], [5, 6], []] });
  const q = win(p, A, B).position;
  assert.equal(q.outBy[1], 0); assert.deepEqual(q.hands[1], []); assert.ok([5, 6].every((c) => q.hands[0].includes(c))); assert.equal(q.over, null);
  let r = banners.apply(q, { do: "occupy", n: 0 }).position;
  const d = chance(seedState("pass"));
  for (let i = 0; i < 12 && !r.over; i++) {
    r = banners.apply(r, r.phase === "attack" ? { do: "end" } : banners.moves(r).at(-1), d).position;
    assert.notEqual(r.seat, 1, "a seat with no land is passed over");
  }
});
test("the last one left wins, and so does holding enough of the land", () => {
  const two = made([[A, 0, 40], [B, 1, 1]], { style: "custom" }), q = win(two, A, B).position;
  assert.deepEqual(q.over.winners, [0]); assert.equal(banners.turn(q), null);
  const p = made([[A, 0, 40], [B, NONE, 1], [far, 1, 3]], { style: "custom" }), need = goalOf(p) - 1;
  let given = 1;
  for (let i = 0; i < p.owner.length && given < need; i++) if (p.owner[i] === NONE && i !== B) { p.owner[i] = 0; given++; }
  assert.equal(cellsOf(p, 0), need); assert.equal(p.owner[far], 1);
  assert.equal(win(p, A, B).position.over?.winners?.[0], 0);
});
test("cards: a full hand with a set must trade; trading adds to what is placed and spends the cards", () => {
  const m = start(2, "classic"), p = structuredClone(m.position);
  Object.assign(p, { phase: "place", hands: p.hands.map((h, s) => (s === p.seat ? [0, 3, 6, 1, 4] : [])) });
  assert.equal(p.hands[p.seat].length, HAND);
  const list = banners.moves(p);
  assert.ok(list.length && list.every((x) => x.do === "trade"));
  for (const x of list) assert.ok(inList(setsOf(p, p.seat).map((cards) => ({ do: "trade", cards })), x));
  const cards = list[0].cards, q = banners.apply(p, list[0]).position;
  assert.equal(q.left, p.left + setWorth(p, p.seat, cards)); assert.ok(cards.every((c) => !q.hands[p.seat].includes(c) && q.spent.includes(c)));
  assert.ok(setWorth(p, p.seat, cards) > 0);
});
test("a game nobody attacks in ends after its rounds, or at the safety end with no limit; each round every seat moves once; most land wins", () => {
  /** Everything placed at once on the first place offered; no fights, no marches. */
  const quiet = (list) => list.filter((x) => x.do !== "place" || x.at === list[0].at).reduce((a, x) => (x.do === "place" && a.do === "place" && x.n > a.n ? x : a));
  for (const [start, style, rounds] of [...SWITCHES.start.values.map((x) => [x, "custom", 12]), ["dealt", "classic", 0]]) {
    const m = createMatch(banners, { seed: `quiet ${start} ${style}`, options: { seats: 3, style, start, rounds } }), turns = new Map();
    passive(m, quiet, (events) => { for (const e of events) if (e.kind === "muster") { const r = m.position.round; turns.set(r, [...(turns.get(r) || []), e.seat]); } });
    const p = m.position, most = Math.max(...[0, 1, 2].map((s) => cellsOf(p, s)));
    assert.ok(p.over, start); assert.equal(p.rounds, rounds, "Traditional has no round limit, only the safety end"); assert.equal(p.round, (p.rounds || SAFETY) + 1);
    assert.deepEqual(m.result.winners, [0, 1, 2].filter((s) => cellsOf(p, s) === most));
    for (let r = 2; r <= p.rounds; r++) assert.deepEqual([...turns.get(r)].sort(), [0, 1, 2], `round ${r}`);
  }
});
test("the odds shown are the odds thrown, for every dice rule", () => {
  for (const dice of SWITCHES.dice.values) {
    const how = DICE[dice];
    assert.equal(diceOdds(0, 3, how), 0); assert.equal(diceOdds(3, 0, how), 1000000);
    for (let d = 1; d < 7; d++) for (let a = 1; a < 10; a++) { assert.ok(diceOdds(a + 1, d, how) >= diceOdds(a, d, how)); assert.ok(diceOdds(a, d + 1, how) <= diceOdds(a, d, how)); }
    const d = chance(seedState("odds " + dice));
    for (const [att, def] of [[3, 3], [6, 4]]) {
      const p = made([[A, 0, att + 1], [B, 1, def], [far, 1, 1]]);
      p.rule = { ...p.rule, dice };
      let won = 0;
      for (let i = 0; i < 2000; i++) if (banners.apply(p, { do: "attack", from: A, to: B, roll: "all" }, d).events.find((e) => e.kind === "fight").won) won++;
      assert.ok(Math.abs(won / 2000 - odds(p, A, B) / 1000000) < 0.04, `${dice}, ${att} v ${def}: ${won / 2000} thrown, ${odds(p, A, B)} shown`);
    }
  }
});
test("amounts: every one from one to the whole, so a stack can be split exactly", () => {
  for (const n of [1, 5, 12, 13, 17, 40, 99]) assert.deepEqual(amounts(n), Array.from({ length: n }, (_, i) => i + 1));
  assert.deepEqual(amounts(0), []);
});
test("moving in after a conquest: any number from none to all but one may follow, exactly", () => {
  const p = made([[A, 0, 19], [B, 1, 1], [far, 1, 1]]), q = win(p, A, B).position;
  assert.equal(q.phase, "occupy");
  const spare = q.str[A] - 1, list = banners.moves(q).map((m) => m.n);
  assert.deepEqual(list, Array.from({ length: spare + 1 }, (_, i) => i), "every amount is offered, 7 and 13 among them");
  for (const n of [0, 7, spare]) {
    const r = banners.apply(q, { do: "occupy", n }, roller("o")).position;
    assert.equal(r.str[B], 1 + n); assert.equal(r.str[A], q.str[A] - n); assert.equal(r.phase, "attack");
  }
  // placing and the last move are exact too
  const put = Object.assign(structuredClone(p), { phase: "place", left: 23 });
  assert.deepEqual(banners.moves(put).filter((m) => m.at === A).map((m) => m.n), amounts(23));
  const after = banners.apply(q, { do: "occupy", n: 0 }, roller("o")).position;
  assert.deepEqual(banners.moves(after).filter((m) => m.do === "move" && m.from === A && m.to === B).map((m) => m.n), amounts(after.str[A] - 1));
});
test("dice luck, an open bag: off by default in every rule set; on in Custom, every die is drawn from the bag, which never runs dry and replays", () => {
  for (const style of STYLES) assert.equal(start(2, style).position.bag, null, style);
  assert.equal(SWITCHES.luck.normal, "fair");
  const m = createMatch(banners, { seed: "bag", options: { seats: 2, style: "custom", luck: "bag", start: "far" } });
  assert.deepEqual(m.position.bag, Array(6).fill(BAG.each));
  const p = made([[A, 0, 40], [B, 1, 30]], { style: "custom" });
  p.bag = Array(6).fill(BAG.each);
  const before = p.bag.reduce((n, c) => n + c, 0), r = banners.apply(p, { do: "attack", from: A, to: B, roll: "once" }, roller("b1"));
  const e = r.events.find((x) => x.kind === "fight"), thrown = e.rolls.flat(2);
  assert.equal(r.position.bag.reduce((n, c) => n + c, 0), before - thrown.length, "each die thrown leaves the bag");
  for (let f = 0; f < 6; f++) assert.equal(r.position.bag[f], BAG.each - thrown.filter((v) => v === f + 1).length, `face ${f + 1}`);
  assert.deepEqual(r, banners.apply(p, { do: "attack", from: A, to: B, roll: "once" }, roller("b1")), "the same seed draws the same dice");
  // a long fight: the bag is topped up and never empties, and over many throws each face comes up as often as the others, within a fresh set
  const q = made([[A, 0, 800], [B, 1, 700]], { style: "custom" });
  q.bag = Array(6).fill(BAG.each);
  const long = banners.apply(q, { do: "attack", from: A, to: B, roll: "all" }, roller("b2")), faces = Array(7).fill(0);
  for (const [x, y] of long.events.find((x) => x.kind === "fight").rolls) for (const v of [...x, ...y]) faces[v]++;
  const all = faces.reduce((n, c) => n + c, 0);
  assert.ok(all > 600, `${all} dice`);
  for (let f = 1; f <= 6; f++) assert.ok(Math.abs(faces[f] - all / 6) <= 6 * BAG.each, `face ${f}: ${faces[f]} of ${all}`);
  assert.ok(long.position.bag.every((c) => c >= 0) && long.position.bag.reduce((n, c) => n + c, 0) >= BAG.low - 1);
  const g = botGame(banners, choose, { seed: "bag game", options: { seats: 3, style: "custom", luck: "bag" }, tiers: ["normal"], each: sound });
  ended(g, 3);
  replays(g, [banners]);
});

test("3 against 2: Traditional throws at most 3 dice against 2, highest meets highest, and the odds shown count every throw", () => {
  const how = DICE[start(2, "classic").position.rule.dice];
  assert.equal(how.a, 3); assert.equal(how.d, 2); assert.equal(how.tie, "attacker");
  // the chance worked out again the slow way: every face of every die, one throw at a time
  const faces = (n) => (n ? faces(n - 1).flatMap((t) => [1, 2, 3, 4, 5, 6].map((v) => [...t, v])) : [[]]), slow = new Map();
  const chanceOf = (a, d) => {
    if (a <= 0) return 0;
    if (d <= 0) return 1;
    const k = `${a}/${d}`;
    if (!slow.has(k)) {
      const X = faces(Math.min(a, how.a)), Y = faces(Math.min(d, how.d));
      let sum = 0;
      for (const x of X) for (const y of Y) { const [l, w] = meet(x, y, how); sum += chanceOf(a - l, d - w); }
      slow.set(k, sum / (X.length * Y.length));
    }
    return slow.get(k);
  };
  for (let a = 1; a <= 6; a++) for (let d = 1; d <= 6; d++) assert.ok(Math.abs(diceOdds(a, d, how) / 1000000 - chanceOf(a, d)) < 0.00002, `${a} v ${d}: ${diceOdds(a, d, how)} shown, ${chanceOf(a, d)} counted`); // the shown odds round down at each step
  const d = roller("throws");
  for (const [att, def] of [[1, 1], [2, 1], [5, 1], [5, 4], [9, 9]]) {
    const p = made([[A, 0, att + 1], [B, 1, def], [far, 1, 1]], { style: "classic" });
    for (let i = 0; i < 40; i++) {
      const f = banners.apply(p, { do: "attack", from: A, to: B, roll: "once" }, d).events.find((e) => e.kind === "fight"), [X, Y] = f.rolls[0];
      assert.equal(X.length, Math.min(3, att)); assert.equal(Y.length, Math.min(2, def));
      assert.equal(f.lost.attacker + f.lost.defender, Math.min(X.length, Y.length), "one loss for each pair of dice");
    }
  }
});
test("muster: Traditional gives one for every three provinces with a floor of 3, Capo 3 more on top, and whole lands pay their bonus", () => {
  for (const style of ["classic", "ours", "custom"]) {
    const p = made([], { style }), board = boardOf(p), plus = p.rule.muster === "plus";
    for (let k = 1; k <= board.n - 2; k++) {
      p.owner = p.owner.map((_, i) => (i < k ? 0 : 1));
      const m = muster(p, 0), lands = wholeOf(p, 0).reduce((n, x) => n + bonusOf(board, x), 0);
      assert.equal(m.lands, lands);
      assert.equal(m.all, (plus ? 3 + Math.floor(k / 3) : Math.max(3, Math.floor(k / 3))) + lands + m.trail, `${style}, ${k} provinces`);
      assert.equal(m.trail, style !== "classic" && p.seats >= 3 && 3 * k * p.seats < 2 * board.n ? TRAIL : 0, `${style}, ${k} provinces: the trailing hand`);
    }
  }
});
test("land bonuses on every map: a third of the size and half the border provinces, halves down; more exposure never pays less", () => {
  const boards = [areaBoard(0, "world"), ...[1, 2, 3, 4].flatMap((k) => [areaBoard(k, "grown"), areaBoard(k, "isles")])];
  for (const board of boards) {
    board.sizes.forEach((size, k) => {
      const mine = board.near.map((_, i) => i).filter((i) => board.region[i] === k), edge = mine.filter((i) => board.near[i].some((m) => board.region[m] !== k)).length;
      assert.equal(bordersOf(board, k), edge); assert.ok(edge >= 1 && edge <= size);
      const v = bonusOf(board, k), six = 2 * size + 3 * edge; // six times the exact value
      assert.ok(Number.isInteger(v) && v >= 1); assert.ok(six - 6 * v <= 3 && 6 * v - six <= 2, `${board.lands[k]}: ${size} provinces, ${edge} on the border, pays ${v}`);
    });
    for (const x of board.sizes.keys()) for (const y of board.sizes.keys()) if (board.sizes[x] >= board.sizes[y] && bordersOf(board, x) >= bordersOf(board, y)) assert.ok(bonusOf(board, x) >= bonusOf(board, y));
  }
});
test("a knockout hands over the cards; at five or more Traditional must hand in at once and place it, then attacks on", () => {
  const set = [0, 3, 6]; // three of one suit
  for (const style of ["classic", "ours"]) for (const moveIn of [true, false]) {
    const p = made([[A, 0, moveIn ? 40 : 2], [B, 1, 1], [far, 2, 3], [far2, 2, 3]], { seats: 3, style, hands: [[...set], [1, 4, ...(style === "classic" ? [7] : [])], []] }); // Traditional's standard cards: from six
    p.rule = { ...p.rule, last: "out" }; // Capo's cards after a knockout, as Custom plays them with Capo's other rules
    let q, events, tries = 0;
    do ({ position: q, events } = win(p, A, B, `ko ${tries++}`)); while (q.owner[B] !== 0 && tries < 50); // 2 against 1 can fail: try other dice
    assert.equal(q.owner[B], 0); assert.equal(q.outBy[1], 0); assert.equal(q.hands[0].length, HAND + (style === "classic" ? 1 : 0));
    assert.equal(q.phase, moveIn ? "occupy" : style === "classic" ? "place" : "attack");
    if (moveIn) ({ position: q, events } = banners.apply(q, { do: "occupy", n: 0 }));
    if (q.rule.spoils === "wait") { assert.equal(q.phase, "attack"); assert.ok(!events.some((e) => e.kind === "spoils")); continue; }
    assert.equal(q.phase, "place"); assert.equal(q.left, 0); assert.ok(events.some((e) => e.kind === "spoils" && e.seat === 0));
    const list = banners.moves(q);
    assert.ok(list.length && list.every((x) => x.do === "trade"), "only sets may be handed in");
    const r = banners.apply(q, list[0]).position;
    assert.equal(r.phase, "place"); assert.ok(r.left > 0); assert.ok(r.hands[0].length < HAND);
    const t = banners.apply(r, { do: "place", at: B, n: r.left }).position;
    assert.equal(t.phase, "attack"); assert.equal(t.seat, 0); assert.ok(banners.moves(t).some((x) => x.do === "end"));
  }
  // under five cards there is nothing to hand in yet
  const p = made([[A, 0, 40], [B, 1, 1], [far, 2, 3], [far2, 2, 3]], { seats: 3, style: "classic", hands: [[0], [1], []] });
  assert.equal(banners.apply(win(p, A, B).position, { do: "occupy", n: 0 }).position.phase, "attack");
});
test("the last stand: in Capo a player's last province cannot be attacked, so nobody is put out; Traditional still knocks out", () => {
  assert.equal(start(2, "ours").position.rule.last, "stands");
  for (const style of ["classic", "custom"]) assert.equal(start(2, style).position.rule.last, "out");
  const p = made([[A, 0, 40], [B, 1, 1], [far, 1, 3]]);
  assert.ok(banners.moves(p).some((x) => x.do === "attack" && x.to === B), "two provinces: both can be attacked");
  const alone = made([[A, 0, 40], [B, 1, 1]]);
  assert.ok(stands(alone, B) && stands(alone, A) && !stands(p, B), "a seat with one province stands there");
  assert.ok(!banners.moves(alone).some((x) => x.do === "attack" && x.to === B), "the last province is never offered");
  assert.ok(banners.moves(alone).some((x) => x.do === "attack" && x.to !== B), "the rest of the map still is");
  for (const tier of TIERS) for (let i = 0; i < 8; i++) assert.ok(inList(banners.moves(alone), choose(alone, roller(`stand ${tier} ${i}`), tier)), `${tier} bot chooses a legal move`);
  // taking the second-last province says so, and leaves the seat in the game
  const { position: q, events } = win(p, A, B);
  assert.equal(q.owner[B], 0); assert.equal(q.outBy[1], NONE); assert.equal(q.over, null);
  assert.ok(events.some((e) => e.kind === "stand" && e.seat === 1 && e.at === far && e.by === 0));
  assert.ok(!events.some((e) => e.kind === "out"));
  assert.ok(!banners.moves(q.phase === "occupy" ? banners.apply(q, { do: "occupy", n: 0 }).position : q).some((x) => x.to === far));
  // under Custom's normal rule the same attack is offered and puts the seat out
  const old = made([[A, 0, 40], [B, 1, 1]], { style: "custom" });
  assert.ok(banners.moves(old).some((x) => x.do === "attack" && x.to === B));
  // secret goals never ask you to put a rival out when nobody can be
  for (let i = 0; i < 6; i++) assert.ok(createMatch(banners, { seed: `goal ${i}`, options: { style: "ours", seats: 6, secrets: true } }).position.goals.every((g) => g.kind !== "rival"));
});
test("the last stand: Capo games run their ten rounds or end on 65% of the land, never on a knockout", () => {
  for (const n of [2, 3]) for (let i = 0; i < 4; i++) {
    const m = botGame(banners, choose, { seed: `stand ${n} ${i}`, options: { seats: n, style: "ours" }, tiers: Array(n).fill("normal"), each: sound });
    const r = ended(m, n);
    assert.ok(["scored the most over the rounds", "held enough of the land"].includes(r.why), r.why);
    assert.ok(m.position.outBy.every((x) => x === NONE), "nobody was put out");
    for (let s = 0; s < n; s++) assert.ok(cellsOf(m.position, s) >= 1, "every seat still holds a province");
  }
});
test("first turns: under grade each seat in round 1 musters more the later it moves, the first at least half and the last all of it; under lean the first of two musters a third", () => {
  const firsts = (options) => {
    const m = createMatch(banners, { seed: "first " + JSON.stringify(options), options }), got = [];
    while (m.turn !== null && m.position.round === 1) {
      const p = m.position;
      if (p.phase === "place" && got[p.step] === undefined) got[p.step] = [p.left, muster(p, p.seat).all];
      else if (p.phase === "attack" && got[p.step] === undefined) got[p.step] = [0, muster(p, p.seat).all];
      m.play(p.phase === "attack" ? { do: "end" } : { do: "place", at: p.owner.indexOf(p.seat), n: p.left });
    }
    return got;
  };
  for (const seats of [2, 3, 5]) {
    const got = firsts({ seats, style: "custom", start: "far", opening: "grade" });
    got.forEach(([left, all], i) => assert.equal(left, Math.floor((all * (seats + i)) / (2 * seats - 1)), `${seats} seats, place ${i + 1}`));
    got.forEach(([left, all], i) => { assert.ok(2 * left + 1 >= all, "nobody starts with less than half, rounded down"); if (i) assert.ok(left >= got[i - 1][0]); });
    assert.equal(got.at(-1)[0], got.at(-1)[1]);
  }
  const lean = firsts({ seats: 2, style: "custom", start: "far", opening: "lean" });
  assert.equal(lean[0][0], Math.floor(lean[0][1] / 3)); assert.equal(lean[1][0], lean[1][1]);
  for (const [left, all] of firsts({ seats: 3, style: "custom", start: "far", opening: "lean" })) assert.equal(left, all, "lean is for two seats only");
});

test("scored rounds: Capo is ten of them; from round 2 each seat scores what it holds as its turn starts, everyone once more at the end, and the most points wins", () => {
  const quiet = (list) => list.filter((x) => x.do !== "place" || x.at === list[0].at).reduce((a, x) => (x.do === "place" && a.do === "place" && x.n > a.n ? x : a));
  const m = start(3), scored = [0, 0, 0], times = [0, 0, 0];
  assert.equal(m.position.rule.score, "rounds"); assert.equal(m.position.rounds, 10); assert.deepEqual(m.position.points, [0, 0, 0]);
  passive(m, quiet, (events) => {
    for (const e of events) if (e.kind === "score") {
      assert.ok(m.position.round > 1, "nothing is scored in round 1");
      assert.ok(Number.isInteger(e.n) && e.n >= 0);
      scored[e.seat] += e.n; times[e.seat]++;
      assert.equal(e.all, scored[e.seat]);
    }
  });
  const p = m.position;
  assert.deepEqual(p.points, scored);
  assert.deepEqual(times, [10, 10, 10], "nine turn starts and the end");
  assert.equal(p.over.why, "scored the most over the rounds");
  assert.ok(p.over.winners.every((s) => p.points[s] === Math.max(...p.points)));
  // what is scored is what is held: 1 for every three provinces, a whole land's bonus, 2 for a capital when capitals are played
  const q = made([[A, 0, 2], [B, 0, 2], [far, 0, 2], [far2, 1, 2]]);
  assert.equal(gain(q, 0), 1); assert.equal(gain(q, 1), 0);
  const land = boardOf(q).region[A], whole = made(boardOf(q).region.flatMap((k, i) => (k === land ? [[i, 0, 1]] : [])));
  assert.equal(gain(whole, 0), Math.floor(cellsOf(whole, 0) / 3) + bonusOf(boardOf(whole), land));
  assert.equal(gain({ ...q, caps: [A, far2] }, 1), 2);
  // level on points, the most land wins; and land rules keep no points at all
  for (const style of ["classic", "custom"]) assert.equal(start(2, style).position.points, null);
  assert.equal(createMatch(banners, { seed: "s", options: { style: "custom", score: "rounds", rounds: 0 } }).position.points, null, "scoring needs a last round");
});
test("scored rounds: a seat is scored after the others have answered, and holding enough land still wins at once", () => {
  const p = made([[A, 0, 40], [B, 1, 1], [far, 1, 1], [far2, 0, 1]], { round: 2, points: [0, 0], step: 0 });
  const took = win(p, A, B).position, done = banners.apply(banners.apply(took, { do: "occupy", n: 0 }, roller("o")).position, { do: "end" }, roller("e"));
  assert.deepEqual(done.position.points[0], 0, "taking land scores nothing until your turn comes round again");
  assert.ok(done.events.some((e) => e.kind === "score" && e.seat === 1), "the next seat is scored as its turn starts");
  const all = made(b.near.map((_, i) => [i, i === far ? 1 : 0, i === A ? 40 : 1]).filter(([i]) => i !== B).concat([[B, 1, 1]]), { round: 2, points: [0, 9] });
  const end = win(all, A, B).position;
  assert.deepEqual(end.over.winners, [0]); assert.equal(end.over.why, "held enough of the land");
});
test("what a fight is likely to cost: nothing against nobody, never more than was sent, more against more; one throw's fair share adds up", () => {
  for (const [name, d] of Object.entries(DICE)) {
    const how = { ...d, up: 0, down: 0 };
    assert.equal(diceToll(5, 0, how), 0); assert.equal(diceToll(0, 5, how), 0);
    for (const a of [1, 3, 8, 20]) for (const dn of [1, 2, 6]) {
      const t = diceToll(a, dn, how);
      assert.ok(Number.isInteger(t) && t >= 0 && t <= 1000 * a, `${name} ${a} against ${dn}: ${t}`);
      if (a >= 20) assert.ok(diceToll(a, dn + 3, how) > t, "a larger garrison costs more to take");
    }
    for (let a = 1; a <= d.a; a++) for (let dn = 1; dn <= d.d; dn++) {
      const [x, y] = fair(a, dn, how), pairs = Math.min(a, dn);
      assert.ok(x >= 0 && y >= 0 && x + y >= 1000 * pairs - 2 && x + y <= 2000 * pairs, `${name} ${a} dice against ${dn}`);
      if (d.tie === "attacker") assert.ok(Math.abs(x + y - 1000 * pairs) <= 2, "each pair of dice costs one side exactly one");
    }
  }
  const p = made([[A, 0, 9], [B, 1, 3]]);
  assert.equal(toll(p, A, B), diceToll(8, 3, { ...DICE[p.rule.dice], up: 0, down: 0 }));
});
test("the hard bot plays whole legal games in every rule set, the same way from the same seed", () => {
  assert.ok(TIERS.includes("hard"));
  for (const style of STYLES) {
    const run = () => botGame(banners, choose, { seed: "hard " + style, options: { seats: 3, style }, tiers: ["hard", "normal", "hard"], each: sound });
    const m = run();
    ended(m, 3);
    if (style === "ours") assert.equal(run().fingerprint(), m.fingerprint());
  }
  const all = Object.fromEntries(EXPANSIONS.map((x) => [x, true]));
  ended(botGame(banners, choose, { seed: "hard all", options: { seats: 4, style: "ours", ...all }, tiers: ["hard"], each: sound }), 4);
});

// p81 (ruling 169): the leader, and bots that cool toward a clear leader. Bot only: no rules version.
test("the leader: the most provinces, at 40% of the land or half again the next; a tie at the top has none", async () => {
  const { leaderOf } = await import("../src/games/banners/lead.js");
  const n = b.near.length, all = b.near.map((_, i) => i), deal = (counts) => { let k = 0; return made(counts.flatMap((c, s) => all.slice(k, (k += c)).map((i) => [i, s, 2])), { seats: 3, style: "classic" }); };
  assert.equal(leaderOf(deal([2, 2])), NONE, "level: no leader");
  assert.equal(leaderOf(deal([3, 2])), 0, "3 is half again 2");
  assert.equal(leaderOf(deal([3, 4, 1])), NONE, "4 is not half again 3, and far below 40%");
  const k = Math.ceil((n * 40) / 100);
  assert.equal(leaderOf(deal([k - 1, k])), 1, "40% of the land leads, even a single province ahead");
  assert.equal(leaderOf(deal([k - 2, k - 1])), NONE, "a province short of 40%, and not half again: no leader");
});
test("bots beside a clear leader do not pick on a much weaker player; with no leader they do", async () => {
  const { leaderOf } = await import("../src/games/banners/lead.js");
  const others = b.near.map((_, i) => i).filter((i) => ![A, B, far].includes(i) && !b.near[B].includes(i) && !b.near[far].includes(i));
  const mine = others.filter((i) => !b.near[A].includes(i)).slice(0, 3), rest = b.near.map((_, i) => i).filter((i) => ![A, B, far, ...mine].includes(i));
  // seat 1 holds two provinces, B beside the bot's A; everything else is the leader's, too strong to attack from A
  const lead = made([[A, 0, 6], ...mine.map((i) => [i, 0, 1]), [B, 1, 1], [far, 1, 1], ...rest.map((i) => [i, 2, 30])], { seats: 3, style: "classic" });
  assert.equal(leaderOf(lead), 2);
  for (const tier of ["easy", "normal", "hard"]) for (let i = 0; i < 6; i++) {
    const m = choose(lead, roller(`cool ${tier} ${i}`), tier);
    assert.ok(inList(banners.moves(lead), m), `${tier}: a legal move`);
    assert.ok(!(m.do === "attack" && lead.owner[m.to] === 1), `${tier}: no attack on the two-province player beside the leader`);
  }
  // the same, the big holding split level between two seats: no leader, so the weak player's province is fair game
  const split = rest.filter((_, k) => k < rest.length - (rest.length % 2)), level = made([[A, 0, 6], ...mine.map((i) => [i, 0, 1]), [B, 1, 1], [far, 1, 1], ...split.map((i, k) => [i, 2 + (k % 2), 30])], { seats: 4, style: "classic" });
  assert.equal(leaderOf(level), NONE);
  const m = choose(level, roller("cool level"), "normal");
  assert.deepEqual([m.do, m.to], ["attack", B]);
});

// ruling 176: Traditional plays the world at the genre's size, on our own atlas; Capo and Custom keep the world of 57.
test("the atlas: 42 provinces in 6 lands of our own, joined, with crossings only over water and bonuses in the genre's range", async () => {
  const { readOptions, shelved } = await import("../src/core/match.js");
  await import("../src/shelf/index.js");
  const a = boardOf(start(4, "classic").position);
  assert.equal(a.n, 42);
  assert.equal(a.lands.length, 6);
  assert.equal(a.sizes.reduce((x, y) => x + y, 0), 42);
  assert.ok(Math.min(...a.sizes) >= 4 && Math.max(...a.sizes) <= 12, "a small land and a sprawling one");
  const pay = a.lands.map((_, k) => bonusOf(a, k));
  assert.ok(Math.min(...pay) >= 2 && Math.max(...pay) <= 7, `bonuses ${pay}`);
  assert.equal(new Set(a.names).size, 42, "every name its own");
  for (const [x, y] of a.links) assert.ok(!a.dry[x].includes(y), `${a.names[x]} and ${a.names[y]} cross water, not land`);
  const seen = new Set([0]), list = [0];
  for (let i = 0; i < list.length; i++) for (const m of a.near[list[i]]) if (!seen.has(m)) { seen.add(m); list.push(m); }
  assert.equal(seen.size, 42, "every province can be reached");
  for (const style of ["ours", "custom"]) assert.equal(boardOf(start(4, style).position).n, 57, `${style} keeps the world of 57`);
  // the map option is the same in both versions, so a table set up under 10 reads alike under 11 and moves up onto the atlas
  const old = shelved("banners", "10");
  assert.ok(old, "rules 10 is on the shelf");
  const o = readOptions(old, { style: "classic", seats: 3 }), same = (x) => Object.fromEntries(Object.keys(o).map((k) => [k, x[k]])); // rules 13 adds switches
  assert.deepEqual(same(readOptions(banners, o)), o);
  assert.equal(createMatch(old, { seed: "v10", options: o }).position.owner.length, 57, "a game begun under 10 keeps its world");
  assert.equal(createMatch(banners, { seed: "v10", options: o }).position.owner.length, 42);
  for (const seats of [2, 3, 4, 5, 6]) { const p = start(seats, "classic").position; assert.equal(p.owner.filter((x) => x === NONE).length, seats === 2 ? 14 : 42 % seats, `${seats} seats: the rest stays neutral`); }
});

// ruling 170: the trailing hand, in Capo and Custom from rules 12. Traditional is unchanged.
test("the trailing hand: the fewest provinces, under two thirds of an equal share, places 2 more; never in Traditional", async () => {
  const { readOptions, shelved } = await import("../src/core/match.js");
  await import("../src/shelf/index.js");
  const at = (counts, style = "ours") => made(counts.flatMap((n, s) => Array.from({ length: n }, (_, k) => [counts.slice(0, s).reduce((x, y) => x + y, 0) + k, s, 2])), { seats: counts.length, style });
  // 57 provinces at 3 seats: an equal share is 19, two thirds of it 12.67, so 12 or fewer trails
  const p = at([2, 20, 5]);
  assert.equal(TRAIL, 2);
  assert.ok(trailing(p, 0) && !trailing(p, 1) && !trailing(p, 2));
  assert.equal(muster(p, 0).trail, 2);
  assert.equal(muster(p, 0).all, muster({ ...p, rule: { ...p.rule, trail: 0 } }, 0).all + 2);
  assert.equal(muster(p, 2).trail, 0, "not the fewest");
  assert.ok(trailing(at([12, 20, 20]), 0) && !trailing(at([13, 20, 20]), 0), "under two thirds of an equal share, not at it");
  assert.ok(trailing(at([4, 4, 20]), 0) && trailing(at([4, 4, 20]), 1), "tied for the fewest, both trail");
  assert.ok(!trailing(at([3, 3, 3]), 0), "level: nobody trails");
  assert.equal(muster(at([2, 20, 5], "custom"), 0).trail, 2, "Custom too");
  assert.equal(muster(at([2, 20, 5], "classic"), 0).trail, 0, "never in Traditional");
  // only at three or more seats, counted at the start: at two seats nobody trails, and a three-seat game with one put out still does
  assert.ok(!trailing(at([2, 40]), 0) && !trailing(at([2, 40], "custom"), 0), "two seats: nobody trails");
  assert.equal(muster(at([2, 40]), 0).trail, 0);
  assert.ok(trailing(at([2, 40, 0], "custom"), 0), "three seats at the start, one out: the trailing hand still counts");
  assert.equal(start(3, "classic").position.rule.trail, undefined, "Traditional's rules are as they were");
  // not a switch: the options are those of rules 11, so a table set up under 11 but not begun moves up, and a game begun keeps 11
  const old = shelved("banners", "11");
  assert.ok(old, "rules 11 is on the shelf");
  assert.deepEqual(Object.keys(old.options), Object.keys(shelved("banners", "12").options));
  for (const style of STYLES) { const o = readOptions(old, { style, seats: 3 }); assert.deepEqual(readOptions(shelved("banners", "12"), o), o); }
  assert.equal(createMatch(old, { seed: "v11", options: { style: "ours", seats: 3 } }).position.rule.trail, undefined, "a game begun under 11 has no trailing hand");
});

// ruling 194: from rules 13 Traditional closes its gaps to the genre. Capo is unchanged.
test("Traditional 13: the standard set scale with 2 on a held province, 40 to 20 armies, dice-many move in, all the land, a still third army at two, the genre's lands", async () => {
  const { BOX, heldOf } = await import("../src/games/banners/rules.js");
  const scale = (p, n) => setWorth({ ...p, traded: n }, 0, [0, 1, 2]);
  const c = made([], { style: "classic" });
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((n) => scale(c, n)), [4, 6, 8, 10, 12, 15, 20, 25]);
  assert.deepEqual([0, 1, 6].map((n) => scale(made([], { style: "ours" }), n)), [8, 8, 8], "Capo's flat cards are as they were");
  const t = made([[A, 0, 3], [B, 0, 2]], { style: "classic", phase: "place", hands: [[A, B, 7], []] }), set = [A, B, 7];
  assert.equal(heldOf(t, 0, set), Math.min(A, B));
  const q = banners.apply(t, { do: "trade", cards: set }).position;
  assert.equal(q.left, scale(t, 0)); assert.equal(q.str[Math.min(A, B)], t.str[Math.min(A, B)] + 2); assert.equal(q.str[Math.max(A, B)], t.str[Math.max(A, B)], "once a set");
  // starting armies: all of BOX by seats, dealt provinces among them; at two seats a third, still army holds a third of the land
  for (const seats of [2, 3, 4, 5, 6]) {
    const p = start(seats, "classic", `box ${seats}`).position, all = (s) => p.str.reduce((n, v, i) => n + (p.owner[i] === s ? v : 0), 0) + p.reserve[s];
    assert.equal(BOX[seats], [0, 0, 40, 35, 30, 25, 20][seats]);
    for (let s = 0; s < seats; s++) assert.equal(all(s), BOX[seats], `${seats} seats, seat ${s}`);
    if (seats === 2) { const still = p.owner.flatMap((o, i) => (o === NONE ? [p.str[i]] : [])); assert.equal(still.length, 14); assert.equal(still.reduce((x, y) => x + y, 0) + p.still, BOX[2], "with what the players place for it (Traditional 15)"); assert.ok(Math.max(...still) - Math.min(...still) <= 1); }
  }
  assert.equal(start(2, "ours").position.owner.filter((o) => o !== NONE).length, 2, "Capo still starts alone");
  // dice-many move in: after a three-dice win, at least 3 move in (1 and 2 more)
  const w = win(made([[A, 0, 40], [B, 1, 1], [far, 1, 3]], { style: "classic" }), A, B).position;
  assert.equal(w.pend.least, 2); assert.equal(Math.min(...banners.moves(w).map((x) => x.n)), 2);
  assert.equal(win(made([[A, 0, 40], [B, 1, 1], [far, 1, 3]], { style: "ours" }), A, B).position.pend.least, undefined);
  // all of it to win, and the lands
  const g = start(4, "classic").position, a = boardOf(g);
  assert.equal(goalOf(g), 42);
  assert.deepEqual(a.sizes, [9, 4, 7, 6, 12, 4]);
  assert.deepEqual(a.lands.map((_, k) => bonusOf(a, k)), [5, 2, 5, 3, 7, 2]);
});

// ruling 198: from rules 14 Traditional closes what was left. Capo is unchanged.
test("Traditional 14: armies one at a time round the table from a drawn first player (claims too, in Custom), cards from six after a knockout, the genre's missions", async () => {
  const { MISSIONS, reached } = await import("../src/games/banners/rules.js");
  const firsts = new Set();
  for (const seed of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
    const m = createMatch(banners, { seed, options: { seats: 4, style: "custom", start: "claimed", setup: "one", first: "drawn" } }), f = m.position.first, order = [], n = m.position.owner.length;
    firsts.add(f);
    assert.equal(m.position.phase, "claim");
    while (m.position.phase === "claim") { order.push(m.position.seat); m.play(banners.moves(m.position)[0]); }
    order.forEach((s, k) => assert.equal(s, (f + k) % 4, "claims go round in order"));
    assert.equal(m.position.seat, (f + n) % 4, "armies go on from whoever claimed last");
    assert.equal(m.position.left, 1, "one army at a time");
    while (m.position.phase === "setup") m.play(banners.moves(m.position)[0]);
    assert.equal(m.position.seat, f, "the first player moves first");
  }
  assert.ok(firsts.size > 1, "who goes first is drawn");
  for (const seed of ["a", "b", "c"]) { // Traditional: the land dealt, then armies one at a time from the first player
    const m = start(4, "classic", seed), f = m.position.first;
    assert.equal(m.position.phase, "setup"); assert.equal(m.position.left, 1); assert.equal(m.position.seat, f, "the first player places first");
    while (m.position.phase === "setup") m.play(banners.moves(m.position)[0]);
    assert.equal(m.position.seat, f, "and moves first");
  }
  assert.equal(start(3, "ours").position.first, undefined, "Capo keeps its order");
  // a knockout with five cards in hand waits for the next turn; six must be handed in at once (the knockout test covers six)
  const p = made([[A, 0, 2], [B, 1, 1], [far, 2, 3]], { seats: 3, style: "classic", hands: [[0, 3, 6], [1, 4], []] });
  let q, tries = 0;
  do q = win(p, A, B, `five ${tries++}`).position; while (q.owner[B] !== 0 && tries < 50);
  assert.equal(q.hands[0].length, HAND); assert.equal(q.phase, "attack");
  // the missions: the genre's deck, a colour that is yours or not at the table is the land share, won the moment it is done
  const share = Math.round(42 * MISSIONS.share);
  for (const seed of ["m1", "m2", "m3", "m4", "m5", "m6"]) {
    const g = createMatch(banners, { seed, options: { seats: 3, style: "classic", secrets: true } }).position.goals;
    g.forEach((x, s) => {
      assert.ok(["lands", "share", "strong", "rival"].includes(x.kind));
      if (x.kind === "rival") assert.ok(x.seat < 3 && x.seat !== s && x.fall === share);
      if (x.kind === "share") assert.equal(x.many, share);
      if (x.kind === "strong") assert.deepEqual([x.many, x.deep], [18, 2]);
    });
  }
  const t = made([], { style: "classic" });
  t.owner = t.owner.map((_, i) => (i < 20 ? 0 : 1)); t.str = t.str.map(() => 2);
  assert.ok(reached({ ...t, goals: [{ kind: "strong", many: 18, deep: 2 }] }, 0));
  assert.ok(!reached({ ...t, goals: [{ kind: "strong", many: 18, deep: 3 }] }, 0));
  assert.ok(!reached({ ...t, goals: [{ kind: "rival", seat: 1, fall: 20 }] }, 0), "the colour is still at the table");
  assert.ok(reached({ ...t, outBy: [NONE, 2], goals: [{ kind: "rival", seat: 1, fall: 20 }] }, 0), "put out by another: the land share");
  const w = wholeOf(t, 0);
  if (w.length) {
    assert.ok(reached({ ...t, goals: [{ kind: "lands", lands: [w[0]] }] }, 0));
    assert.equal(reached({ ...t, goals: [{ kind: "lands", lands: [w[0]], plus: 1 }] }, 0), w.length > 1);
  }
  const done = made([[A, 0, 3], [B, 1, 1], [far, 1, 3]], { style: "classic" });
  done.goals = [{ kind: "share", many: 1 }, { kind: "share", many: 99 }]; done.rule = { ...done.rule, goal: 100 };
  done.phase = "place"; done.left = 1;
  assert.deepEqual(banners.apply(done, { do: "place", at: A, n: 1 }).position.over?.winners, [0], "and the moment it is done");
});
test("Traditional 15: two players place the still army's armies, 1 after each 2 of their own; capitals are chosen, all must be held, and bring nothing else", async () => {
  const { BOX, capsHeld, capsToWin } = await import("../src/games/banners/rules.js");
  for (const seed of ["a", "b", "c"]) {
    const m = start(2, "classic", seed), still = () => m.position.owner.reduce((n, o, i) => n + (o === NONE ? m.position.str[i] : 0), 0);
    assert.ok(m.position.owner.includes(NONE) && m.position.owner.every((o, i) => o !== NONE || m.position.str[i] === 1), "it starts with 1 on each of its provinces");
    assert.equal(m.position.left, 2, "two of your own a turn");
    let own = 0;
    while (m.position.phase === "setup" || m.position.phase === "block") {
      const p = m.position;
      if (p.phase === "block") { assert.equal(own, 2, "after two of your own"); own = 0; const mv = banners.moves(p); assert.ok(mv.every((x) => p.owner[x.at] === NONE)); m.play(mv[0]); continue; }
      own += 1; m.play({ do: "place", at: banners.moves(p)[0].at, n: 1 });
      if (m.position.phase === "setup" && m.position.seat !== p.seat) assert.fail("the seat changes only after the still army's turn");
    }
    assert.equal(still(), BOX[2], "all its armies are out");
    for (const s of [0, 1]) assert.equal(m.position.str.reduce((n, v, i) => n + (m.position.owner[i] === s ? v : 0), 0), BOX[2]);
    assert.equal(m.position.phase, "place");
  }
  // capitals: chosen round the table from the first player, among your own provinces
  const m = createMatch(banners, { seed: "caps", options: { seats: 3, style: "classic", capitals: true } });
  while (m.position.phase === "setup") m.play(banners.moves(m.position)[0]);
  assert.equal(m.position.phase, "capital"); assert.equal(m.position.seat, m.position.first);
  for (let k = 0; k < 3; k++) {
    const p = m.position;
    assert.equal(p.seat, (p.first + k) % 3);
    assert.ok(banners.moves(p).every((x) => x.do === "capital" && p.owner[x.at] === p.seat));
    m.play(banners.moves(p)[0]);
  }
  assert.equal(m.position.phase, "place"); assert.ok(m.position.caps.every((c, s) => m.position.owner[c] === s));
  assert.equal(capsToWin(m.position), 3, "every capital");
  // holding every one wins at once, in round 1; the capital brings no armies and no die
  const p = made([[A, 0, 40], [B, 1, 1], [far, 0, 3], [far2, 2, 3]], { seats: 3, style: "classic", capitals: true, caps: [A, B, far] });
  assert.equal(muster(p, 0).all, muster({ ...p, caps: null }, 0).all, "no armies for capitals");
  assert.equal(gain({ ...p, rule: { ...p.rule, capital: "ours" } }, 0) - gain(p, 0), 2 * capsHeld(p, 0), "no points either; Capo's capitals score 2");
  assert.deepEqual(odds(p, A, B), odds({ ...p, caps: null }, A, B), "no die for the defender");
  let q, tries = 0;
  do q = win(p, A, B, `cap ${tries++}`).position; while (q.owner[B] !== 0 && tries < 50);
  assert.deepEqual(q.over?.winners, [0], "won the moment the last one falls");
  const lost = made([[A, 1, 3], [B, 1, 1], [far, 0, 40], [far2, 2, 3]], { seats: 3, style: "classic", capitals: true, caps: [A, B, far2] });
  assert.equal(banners.apply(lost, { do: "end" }).position.over, null, "a lost capital does not put you out");
});
test("ruling 201: the genre's capitals are refused at two seats and warned of at three; Capo's stay everywhere", async () => {
  const { capitalsAt } = await import("../src/games/banners/rules.js");
  assert.equal(capitalsAt(2, "standard"), "no"); assert.equal(capitalsAt(3, "standard"), "warn");
  for (const n of [4, 5, 6]) assert.equal(capitalsAt(n, "standard"), "yes");
  for (const n of [2, 3]) assert.equal(capitalsAt(n, "ours"), "yes");
  const two = createMatch(banners, { seed: "c2", options: { seats: 2, style: "classic", capitals: true } });
  assert.ok(!two.position.caps, "Traditional at two seats: capitals fall back to off");
  while (two.position.phase === "setup" || two.position.phase === "block") two.play(banners.moves(two.position)[0]);
  assert.equal(two.position.phase, "place", "no capital to choose");
  assert.ok(createMatch(banners, { seed: "c3", options: { seats: 3, style: "classic", capitals: true } }).position.caps, "offered at three");
  assert.ok(createMatch(banners, { seed: "c2o", options: { seats: 2, style: "ours", capitals: true } }).position.caps, "Capo's at two");
});
