// SPDX-License-Identifier: AGPL-3.0-or-later
// Restore points and branches (plan phase 4, deeper Capo): a point at the start of every turn, going back to one
// exactly, the line left kept as a branch, the caps and thinning, old saves, and the size of a long game.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { closeTurn, newWorldGame } from "../src/story/turn.js";
import { MOST, RECENT, bare, branchRows, diff, goBack, goBackCost, keepTree, markTurn, patch, pinBranch, pointsOf, rename, switchTo } from "../src/story/branches.js";
import { checkSave, snapGame, takeBack } from "../src/story/saves.js";
import { ROOM, compact, compactNote, pressure } from "../src/story/keep.js";
import { storyOf } from "../src/story/shelf.js";
import { AUTHORED } from "../src/story/authored.js";

// a small world: Peru beside Chile, Bolivia and Brazil
const P = { "PER-1": { name: "Tacna", country: "PER" }, "PER-2": { name: "Lima", country: "PER" }, "CHL-1": { name: "Arica", country: "CHL" }, "CHL-2": { name: "Iquique", country: "CHL" }, "BOL-1": { name: "La Paz", country: "BOL" }, "BOL-2": { name: "Oruro", country: "BOL" }, "BRA-1": { name: "Acre", country: "BRA" }, "BRA-2": { name: "Manaus", country: "BRA" } };
const NB = { "PER-1": ["PER-2", "CHL-1", "BOL-1", "BRA-1"], "PER-2": ["PER-1"], "CHL-1": ["PER-1", "CHL-2", "BOL-1"], "CHL-2": ["CHL-1"], "BOL-1": ["PER-1", "CHL-1", "BRA-1", "BOL-2"], "BOL-2": ["BOL-1"], "BRA-1": ["PER-1", "BOL-1", "BRA-2"], "BRA-2": ["BRA-1"] };
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil" }, MIGHT = { PER: 3, CHL: 4, BOL: 2, BRA: 6 };
const small = (g) => {
  const owner = (id) => g.owners[id] || P[id].country;
  return { name: (c) => NAMES[c] || c, place: (id) => P[id], find: (s) => (P[s] ? s : null), owner, neighbours: (id) => NB[id], across: () => [], coastal: () => false, all: Object.keys(P), home: (c) => `${c}-2`,
    holds: (c) => Object.keys(P).filter((id) => owner(id) === c).length, known: (c) => !!NAMES[c], hasCoast: () => false, might: (c) => MIGHT[c] };
};
const rules = (g) => { const d = new Date(`${g.date}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); return { rules: true, moves: [], events: [], news: [], summary: "", dropped: [], stop: d.toISOString().slice(0, 10) }; };
/** One turn with no AI, as the page plays it: the rules close the turn, then a restore point is kept. */
const turn = (g, geo = small, actions = []) => { closeTurn(g, rules(g), geo(g), actions); markTurn(g); return g; };
const begin = (seed = "br-1") => markTurn(newWorldGame("PER", "nation", seed));
const isProvince = (id) => !!P[id], isCountry = (c) => !!NAMES[c];
const kept = (g) => JSON.parse(JSON.stringify(g)); // what a save holds

test("a change made and applied gives the game back exactly", () => {
  const a = { n: 1, log: [{ turn: 1 }, { turn: 2 }, { turn: 3 }], o: { x: [1, 2], y: "s" }, gone: true };
  const b = { n: 2, log: [{ turn: 2 }, { turn: 3, more: 1 }, { turn: 4 }], o: { x: [1, 2, 3], z: null }, new: { k: [] } };
  assert.equal(diff(a, structuredClone(a)), undefined);
  assert.deepEqual(patch(a, diff(a, b)), b);
  assert.deepEqual(patch(b, diff(b, a)), a);
  assert.deepEqual(a.log, [{ turn: 1 }, { turn: 2 }, { turn: 3 }], "the old one is not changed");
  assert.throws(() => patch([1], { r: [[0, 5]] }), "a run past the end is refused");
  assert.throws(() => patch({}, { q: 1 }));
  assert.deepEqual(Object.getPrototypeOf(patch({}, { o: { ["__proto__"]: { n: { bad: 1 } } } })), Object.prototype, "no key reaches the prototype");
});

test("a restore point at the start of every turn", () => {
  const g = begin();
  assert.deepEqual(pointsOf(g), [{ turn: 1, date: "2026-12-01" }]);
  for (let i = 0; i < 4; i++) turn(g);
  assert.deepEqual(pointsOf(g).map((p) => p.turn), [5, 4, 3, 2, 1]);
  assert.equal(Object.keys(g.tree.pool).length, 5);
  assert.ok(g.tree.pool[g.tree.list[0].pts[0]].k, "the first point is whole");
  assert.ok(g.tree.list[0].pts.slice(1).every((id) => g.tree.pool[id].p), "the rest are what changed");
  // a turn taken back and played again replaces the points from it on
  const back = takeBack(g, snapGame({ ...g, turn: 4 }, "x"));
  assert.equal(back.tree, g.tree, "a take-back keeps the tree");
  assert.equal(snapGame(g, "x").tree, undefined, "a take-back record does not carry it");
});

test("go back restores the state at turn N exactly, and the line left is kept as a branch", () => {
  const g = begin("br-exact"), at = new Map([[1, bare(g)]]);
  g.orders = [{ text: "Propose a trade treaty to Chile (CHL).", verb: "TREATY", target: "CHL", detail: "trade" }];
  for (let i = 0; i < 3; i++) { turn(g, small, i ? [] : ["Propose a trade treaty to Chile (CHL)."]); at.set(g.turn, bare(g)); }
  g.actions = ["Strengthen the army."]; // something done in turn 4 before going back
  const left = bare(g);
  assert.equal(g.turn, 4);
  assert.deepEqual(goBackCost(g), {});
  const r = goBack(g, 2, "2026-12-03T10:00:00Z");
  assert.equal(r.dropped, "");
  assert.deepEqual(bare(r.game), at.get(2), "deep equal to the game at the start of turn 2");
  assert.equal(g.tree.list.length, 1, "the game it came from is not changed");
  assert.deepEqual(branchRows(r.game).map((b) => [b.name, b.on, b.turn]), [["Branch 1", false, 4], ["Branch 2", true, 2]]);
  // the old line comes back as it was left, from what a save holds
  const opened = checkSave(kept(r.game), isProvince, isCountry);
  assert.deepEqual(opened.tree, kept(r.game).tree, "the tree survives a save");
  const s = switchTo(opened, 1);
  assert.deepEqual(bare(s.game), left, "switching back gives turn 4 as it was left, actions and all");
  assert.equal(pointsOf(r.game).length, 2, "the new branch has the points up to turn 2");
});

test("a branch played differently is kept; switching follows the chronicle, people, threads and gazette", () => {
  const g = begin("br-switch");
  for (let i = 0; i < 3; i++) turn(g);
  const b2 = goBack(g, 2).game;
  b2.orders = [{ text: "Propose a trade treaty to Chile (CHL).", verb: "TREATY", target: "CHL", detail: "trade" }];
  turn(b2, small, ["Propose a trade treaty to Chile (CHL)."]);
  b2.people = [{ name: "Ana Ruiz", role: "envoy", country: "CHL", line: "met in Arica" }];
  const second = bare(b2);
  const one = switchTo(b2, 1).game;
  assert.equal(one.turn, 4);
  assert.deepEqual(one.people, []);
  assert.deepEqual(one.chron, bare(g).chron, "the first branch's chronicle");
  assert.deepEqual(one.log, bare(g).log, "and its gazette");
  const two = switchTo(one, 2).game;
  assert.deepEqual(bare(two), second, "the second branch as it was left");
  assert.ok(two.treaties.some((t) => t.pair.includes("CHL")) !== one.treaties.some((t) => t.pair.includes("CHL")) || two.log.at(-1).summary !== one.log.at(-1).summary, "the two lines differ");
  assert.deepEqual(switchTo(two, 2), { why: "That branch is not there." });
  rename(two, 1, "  The quiet road  "); pinBranch(two, 1, true);
  assert.deepEqual(branchRows(two).map((b) => [b.id, b.name, b.pinned, b.head.length > 0]), [[1, "The quiet road", true, true], [2, "Branch 2", false, true]]);
  rename(two, 1, "   ");
  assert.equal(branchRows(two)[0].name, "The quiet road", "an empty name keeps the old one");
});

test("at most 8 branches: the oldest unpinned is dropped, with a warning first", () => {
  let g = begin("br-cap");
  for (let i = 0; i < 3; i++) turn(g);
  let n = 0;
  const at = () => `2026-12-03T10:${String(n++).padStart(2, "0")}:00Z`;
  g = goBack(g, 2, at()).game; turn(g);
  pinBranch(g, 1, true);
  while (g.tree.list.length < MOST) { g = goBack(g, 2, at()).game; turn(g); }
  assert.equal(g.tree.list.length, MOST);
  assert.deepEqual(goBackCost(g), { name: "Branch 2" }, "the oldest unpinned, named before");
  const r = goBack(g, 2, at());
  assert.equal(r.dropped, "Branch 2");
  assert.equal(r.game.tree.list.length, MOST);
  assert.ok(r.game.tree.list.some((b) => b.id === 1), "the pinned one stays");
  g = r.game;
  for (const b of g.tree.list) pinBranch(g, b.id, true);
  assert.deepEqual(goBackCost(g), { why: "All the other branches are pinned. Unpin one first." });
  assert.equal(goBack(g, 2).why, "All the other branches are pinned. Unpin one first.");
  // every branch kept can still be opened
  for (const b of g.tree.list) if (b.id !== g.tree.on) assert.ok(switchTo(g, b.id).game);
});

test("the last 20 turns keep a point each, older ones every 5th, and shared points are not stored twice", () => {
  const g = begin("br-thin");
  for (let i = 0; i < 59; i++) turn(g);
  assert.equal(g.turn, 60);
  const turns = pointsOf(g).map((p) => p.turn);
  assert.deepEqual(turns.filter((t) => t > 60 - RECENT), Array.from({ length: RECENT }, (_, i) => 60 - i));
  assert.deepEqual(turns.filter((t) => t <= 60 - RECENT), [36, 31, 26, 21, 16, 11, 6, 1]);
  assert.equal(Object.keys(g.tree.pool).length, turns.length, "nothing else is kept");
  // a branch from turn 50 shares the points before it
  const b = goBack(g, 50).game;
  assert.equal(Object.keys(b.tree.pool).length, turns.length);
  for (let i = 0; i < 30; i++) turn(b);
  const mine = pointsOf(b).map((p) => p.turn);
  assert.ok(mine.every((t) => t > b.turn - RECENT || (t - 1) % 5 === 0), "the branch offers its own last 20 and every 5th");
  assert.deepEqual(bare(switchTo(b, 1).game).turn, 60, "and the first branch is whole");
});

test("an old save converts in with one branch and no restore points; a bad tree is let go", () => {
  const old = kept(newWorldGame("PER", "nation", "br-old"));
  delete old.tree;
  const g = checkSave(old, isProvince, isCountry);
  assert.equal(Object.hasOwn(g, "tree"), false);
  assert.deepEqual(branchRows(g).map((b) => [b.name, b.on]), [["Branch 1", true]]);
  assert.deepEqual(pointsOf(g), []);
  assert.equal(goBack(g, 1).why, "There is no restore point for that turn.");
  turn(g);
  assert.deepEqual(pointsOf(g).map((p) => p.turn), [2], "the first point comes with the next turn");
  assert.equal(checkSave({ ...old, tree: "junk" }, isProvince, isCountry).tree, undefined);
  const h = begin("br-bad");
  turn(h); turn(h);
  const broken = kept(h);
  broken.tree.pool[broken.tree.list[0].pts[1]].up = 99;
  assert.deepEqual(keepTree(broken.tree).list[0].pts, [], "a broken chain is let go, the game is kept");
  assert.equal(keepTree({ ...broken.tree, on: 5 }), undefined, "no branch in hand: no tree");
});

test("a shared story leaves the tree out; making room thins the points but keeps every branch", () => {
  let g = begin("br-room");
  for (let i = 0; i < 40; i++) turn(g);
  assert.equal(storyOf(g).tree, undefined);
  g = goBack(g, 30).game;
  for (let i = 0; i < 10; i++) turn(g);
  const before = Object.keys(g.tree.pool).length, c = compact(g, [], 1);
  assert.ok(c.points > 0 && Object.keys(g.tree.pool).length < before);
  assert.match(compactNote(c), /\d+ restore points let go/);
  assert.equal(g.tree.list.length, 2);
  assert.equal(switchTo(g, 1).game.turn, 41);
  compact(g, [], 2);
  assert.ok(g.tree.list.every((b) => b.pts.length <= 2));
  assert.equal(switchTo(g, 1).game.turn, 41, "still switchable after the last step");
});

// ---- a long game on the real map ----
const world = JSON.parse(readFileSync(new URL("../maps/world.json", import.meta.url), "utf8"));
const provinces = new Map(world.provinces.map((p) => [p.id, p])), nb = new Map([...provinces.keys()].map((id) => [id, []])), base = {};
for (const [a, b] of world.neighbours) { nb.get(a).push(b); nb.get(b).push(a); }
for (const p of world.provinces) base[p.country] = (base[p.country] || 0) + 1;
const real = (g) => {
  const owner = (id) => g.owners[id] || provinces.get(id).country;
  const holds = (c) => { let n = base[c] || 0; for (const [id, o] of Object.entries(g.owners)) { if (provinces.get(id).country === c) n--; if (o === c) n++; } return n; };
  return { name: (c) => world.countries[c] || c, place: (id) => provinces.get(id), find: (s) => (provinces.has(s) ? s : null), owner, neighbours: (id) => nb.get(id), across: () => [], coastal: () => false, holds, known: (c) => c in base, all: [...provinces.keys()], hasCoast: () => false, might: (c) => g.might?.[c] };
};

test("120 turns with no AI on the real map, with 8 branches: the save stays well under the caps", () => {
  let g = markTurn(newWorldGame("FRA", "nation", "br-long", { scenario: AUTHORED[0] }));
  for (let i = 1; i <= 120; i++) {
    turn(g, real);
    if (i % 15 === 0) g = goBack(g, g.turn - 7).game; // a branch every 15 turns: eight in all
  }
  assert.equal(g.tree.list.length, MOST);
  const size = JSON.stringify({ state: g, past: [] }).length, app = 2 * 1024 * 1024; // the app's cap on one save (desktop/saves.js)
  // story rules 14 keeps every province's works and every country's ledger, and their yearly changes ride in the restore
  // points: about 550 thousand characters here against 350 before, so the bound is a third of the cap, not a quarter
  assert.ok(size < app / 3, `the save is ${size} characters`);
  assert.deepEqual(pressure(size), { pc: Math.floor(size * 100 / ROOM.allow), warn: false, step: 0 }, "no warning in the browser either");
  assert.ok(pointsOf(g).length <= RECENT + Math.ceil(g.turn / 5));
});
