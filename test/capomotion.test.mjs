// SPDX-License-Identifier: AGPL-3.0-or-later
// War on Capo's map (capo-improve 3.2, ruling 180), the parts that run without a page: a turn told in moments, held land,
// fronts and their weights, the teeth toward the side under pressure, the colours dealt round a game's own, and the motion
// that stays still when motion is reduced. Looks only.
import test from "node:test";
import assert from "node:assert/strict";
import { MOST, POSTURE, frontArcs, frontsOf, heldOf, inside, leftOf, moments, pressed, teeth } from "../src/map/warmap.js";
import { alike, dealCountries, parseColour } from "../src/map/dealmap.js";
import { mapPieces } from "../site/mappieces.js";

/** A row of square provinces, left to right, each `size` across: arcs between each pair and round the outside. */
function row(ids, size = 10) {
  const provinces = new Map(), neighbours = new Map(ids.map((id) => [id, []])), arcs = [], sides = [];
  ids.forEach((id, i) => {
    const x = i * size;
    provinces.set(id, { id, n: i, country: id.slice(0, 1), label: [x + size / 2, size / 2], box: [x, 0, x + size, size], poly: [[[x, 0], [x + size, 0], [x + size, size], [x, size]]] });
    if (i) { arcs.push([[x, 0], [x, size]]); sides.push([ids[i - 1], id]); neighbours.get(id).push(ids[i - 1]); neighbours.get(ids[i - 1]).push(id); }
  });
  return { width: ids.length * size, height: size, provinces, neighbours, arcs, sides, across: new Map(), coast: new Set() };
}

// the shapes story rules 13 writes (capo-improve 1.2), as a test feed until rules13-api.md lands
const feed = {
  held: { R2: ["P", 3], P3: ["R", 4] },
  fronts: [{ pair: "P|R", posture: { P: "press", R: "hold" } }, { sides: ["R", "U"], weight: { R: 1, U: 3 } }, { a: "D", b: "F" }],
};

test("a receipt with one war, two captures and a peace gives five moments in order; held land goes home", () => {
  const receipt = [
    { ok: true, text: "Poland: declares war on Russia", fact: ["war", "P", "R"] },
    { ok: true, text: "Poland: attacks Minsk and takes it", at: "R1", check: { band: "clean" }, fact: ["took", "P", "R", 1] },
    { ok: true, text: "Poland: attacks Smolensk and takes it", at: "R2", check: { band: "costly" }, fact: ["took", "P", "R", 1] },
    { ok: true, text: "a line with no fact" },
    { ok: true, text: "Poland and Russia make peace", fact: ["peace", "P", "R"] },
  ];
  // after the peace Russia stands on its own land again, all but Minsk, which the terms gave Poland
  const stands = (id) => ({ R1: "P", R2: "R", P3: "P" })[id];
  const { list, more } = moments(receipt, { before: heldOf(feed), stands });
  assert.deepEqual(list.map((m) => m.kind), ["war", "taken", "taken", "peace", "home"]);
  assert.equal(more, 0);
  assert.deepEqual(list[1], { kind: "taken", by: "P", from: "R", at: "R1" });
  assert.deepEqual(list[4].ids, ["P3", "R2"], "Smolensk (taken this turn) and the Polish province Russia held go home; Minsk was bought");
  assert.deepEqual(list[4].from, { P3: "R", R2: "P" });
});

test("today's rules: a capture changes the owner, so a peace sends nothing home; thrown back, calls, gifts and treaties", () => {
  const receipt = [
    { at: "R1", check: { band: "clean" }, fact: ["took", "P", "R", 1] },
    { at: "R2", country: "P", check: { band: "failed" } },
    { fact: ["war", "L", "R"], ally: ["join", "L", "P", "R"] },
    { fact: ["gave", "R", "P", 1], land: "R3" },
    { fact: ["gave", "R", "P", 1] },
    { fact: ["treaty", "D", "F", "trade"] },
    { fact: ["pact", "D", "P"] },
    { fact: ["peace", "P", "R"] },
  ];
  const { list } = moments(receipt, { stands: (id) => (id === "R1" ? "P" : "R") });
  assert.deepEqual(list.map((m) => m.kind), ["taken", "back", "call", "gave", "treaty", "treaty", "peace"]);
  assert.deepEqual(list[2], { kind: "call", who: "L", side: "P", foe: "R" });
  assert.deepEqual(list[3], { kind: "gave", by: "P", from: "R", at: "R3" });
});

test("a long turn is not a long film: eight moments at most, and the rest counted", () => {
  const receipt = Array.from({ length: 13 }, (_, i) => ({ at: `R${i}`, check: { band: "clean" }, fact: ["took", "P", "R", 1] }));
  const { list, more } = moments(receipt);
  assert.equal(list.length, MOST);
  assert.equal(MOST, 8);
  assert.equal(more, 5);
  assert.deepEqual(moments(null), { list: [], more: 0 });
});

test("held land and fronts are read from story rules 13's shapes, and an older game has neither", () => {
  assert.deepEqual([...heldOf(feed)], [["R2", "P"], ["P3", "R"]]);
  assert.deepEqual([...heldOf({ held: { A1: "B", A2: { holder: "C" }, A3: [] } })], [["A1", "B"], ["A2", "C"]]);
  assert.equal(heldOf({}).size, 0);
  assert.equal(heldOf(null).size, 0);
  const f = frontsOf(feed);
  assert.deepEqual(f, [{ a: "P", b: "R", weight: { P: POSTURE.press, R: POSTURE.hold } }, { a: "R", b: "U", weight: { R: 1, U: 3 } }, { a: "D", b: "F", weight: {} }]);
  assert.deepEqual(frontsOf({ fronts: { "X|W": { posture: { W: "main", X: "Hold" } } } }), [{ a: "W", b: "X", weight: { W: 3, X: 1 } }], "fronts keyed by pair, postures in any case");
  assert.deepEqual(frontsOf({}), []);
  assert.equal(pressed(f[0]), "R", "Russia holds where Poland presses: the teeth point at Russia");
  assert.equal(pressed(f[1]), "R");
  assert.equal(pressed(f[2]), null, "no weights: the generals decide, and no teeth are drawn");
  assert.equal(pressed({ a: "A", b: "B", weight: { A: 2, B: 2 } }), null);
});

test("the front runs between holders, so it bows when a province falls; teeth point into the side under pressure", () => {
  const w = row(["P1", "P2", "R1", "R2", "U1"]), owner = (id) => w.provinces.get(id).country;
  const by = (held) => (id) => held[id] || owner(id), wars = [["P", "R"], ["R", "U"]];
  const before = frontArcs(w, by({}), wars);
  assert.deepEqual([...before.keys()], ["P|R", "R|U"]);
  assert.deepEqual(before.get("P|R").arcs, [1]);
  const after = frontArcs(w, by({ R1: "P" }), wars);
  assert.deepEqual(after.get("P|R").arcs, [2], "Poland holds R1: the line moves one province east");
  assert.equal(frontArcs(w, owner, []).size, 0);
  // which side is left of each arc, and teeth toward Russia on the Polish-Russian line
  const k = 1, left = leftOf(w, k);
  assert.ok(["P2", "R1"].includes(left));
  const into = left === "R1", list = teeth(w.arcs[k], { gap: 3, size: 1, left: into });
  assert.equal(list.length, 3, "a line 10 long, a tooth every 3");
  for (const [, , , , tx, ty] of list) assert.ok(inside(w.provinces.get("R1").poly, tx, ty), "each tip lies in Russia's province");
  assert.deepEqual(teeth([[0, 0]], { gap: 1, size: 1 }), []);
  assert.deepEqual(teeth([[0, 0], [1, 0]], { gap: 0, size: 1 }), []);
});

test("a war's blocks stand where the holders meet, with pips for the army weight on that front", () => {
  const w = row(["P1", "P2", "R1", "R2"]), owner = (id) => w.provinces.get(id).country;
  const homes = new Map([["P", { id: "P1", a: 100 }], ["R", { id: "R2", a: 100 }]]);
  const g = { held: { R1: ["P", 2] }, fronts: [{ pair: "P|R", posture: { P: "main", R: "hold" } }] };
  const out = mapPieces({ world: w, homes, owner, might: () => 2, wars: [["P", "R"]], g });
  const blocks = out.filter((p) => p.m === "army");
  assert.deepEqual(blocks.map((p) => [p.owner, p.at, p.pips]), [["P", "R1", 3], ["R", "R2", 1]], "Poland's block stands on the province it holds");
  const old = mapPieces({ world: w, homes, owner, might: () => 2, wars: [["P", "R"]], g: {} }).filter((p) => p.m === "army");
  assert.deepEqual(old.map((p) => [p.owner, p.at]), [["P", "P2"], ["R", "R1"]], "an older game: blocks at the owners' border, pips for strength");
});

test("colours are dealt round a scenario's, a custom country's and a founded country's, by the game's own owners at the start", () => {
  assert.deepEqual(parseColour("#c9553f"), [201, 85, 63]);
  assert.deepEqual(parseColour("#fff"), [255, 255, 255]);
  assert.deepEqual(parseColour("rgb(10, 20, 30)"), [10, 20, 30]);
  assert.deepEqual(parseColour("hsl(0 100% 50%)"), [255, 0, 0]);
  assert.equal(parseColour("tomato"), null);
  assert.equal(parseColour(""), null);
  // a map file of four countries in a row; the game's start gives a custom country (ZZC) A's two eastern provinces, and a
  // founded country (NEW) all of D
  const w = row(["A1", "A2", "A3", "B1", "C1", "D1"]), file = [...w.provinces.values()];
  const start = { A2: "ZZC", A3: "ZZC", D1: "NEW" }, game = file.map((p) => ({ id: p.id, country: start[p.id] || p.country }));
  const land = w.sides.filter((s) => s.length === 2);
  const red = parseColour("#c9553f"), fixed = { ZZC: red, NEW: parseColour("#4f9a6b") };
  const d = dealCountries(game, land, [], fixed);
  assert.deepEqual(d.colour.get("ZZC"), red, "the custom country keeps its own colour");
  assert.ok(!d.colour.has("D"), "the map file's D is not in the game");
  assert.ok(!alike(d.colour.get("A"), red) && !alike(d.colour.get("B"), red), "its neighbours in the game are dealt away from it");
  assert.ok(!alike(d.colour.get("C"), fixed.NEW), "the founded country's neighbour too");
  const byFile = dealCountries(file, land, [], fixed);
  assert.ok(!byFile.near.get("A").has("ZZC") && d.near.get("A").has("ZZC"), "the map file alone does not know who borders the custom country");
});

test("with motion reduced, the same turn shows no motion and the same final map", async () => {
  const saved = { document: globalThis.document, matchMedia: globalThis.matchMedia };
  const marks = new Set(["still"]);
  globalThis.document = { documentElement: { classList: { contains: (c) => marks.has(c) } }, hidden: false };
  try {
    const { capoMotion } = await import("../site/capomotion.js");
    const holds = new Map(), map = {
      ids: () => ["R1", "R2"], near: () => [], ownerAt: () => "R", holderAt: (id) => (id === "R1" ? "P" : "R"),
      hold: (id, s) => holds.set(id, s), let: (ids) => { for (const id of ids === undefined ? [...holds.keys()] : [].concat(ids)) holds.delete(id); },
      get waiting() { return holds.size; }, place: () => null, spotOf: () => null, lines: () => [], colourOf: () => "#888",
    };
    const m = capoMotion(map), was = m.before({ held: {} });
    const r = m.play([{ fact: ["war", "P", "R"] }, { at: "R1", check: { band: "clean" }, fact: ["held", "P", "R", 1] }], was, { held: { R1: ["P", 1] } });
    assert.deepEqual(r.told.map((x) => x.kind), ["war", "taken"], "the moments are still listed, for the ticker");
    assert.equal(r.ms, 0, "nothing moves");
    assert.equal(map.waiting, 0, "no province waits: the map shows the end of the turn at once");
    assert.ok(!m.busy);
    const still = capoMotion(map, { still: () => true });
    marks.clear();
    assert.equal(still.play([{ fact: ["war", "P", "R"] }], was).ms, 0, "a hidden game moves nothing either");
  } finally { Object.assign(globalThis, saved); }
});
