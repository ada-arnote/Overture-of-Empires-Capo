// SPDX-License-Identifier: AGPL-3.0-or-later
// Story rules 13 (ruling 180; docs/plans/capo-improve.md 1.2): fronts with postures placed by the generals, one push a
// front a month, land held and not owned until a peace, a war score with its parts, terms priced in it and answered by a
// sum, held land not named going home, the forced peace, capitulation, and saves from rules 12.
import { test } from "node:test";
import assert from "node:assert/strict";
import { closeTurn, newWorldGame } from "../src/story/turn.js";
import { applyMoves, worldFacts } from "../src/story/worldrules.js";
import { RULES, MOST_PARTS } from "../src/story/check.js";
import { checkSave, convertNote } from "../src/story/saves.js";
import { armyWeight, freeLand, frontLine, frontsOf, holderOf, placeWeight, pushBonus } from "../src/story/fronts.js";
import { TERMS, landCap, forcedPeace, makePeace, priceOf, readTerms, ruleTerms, termList, termsText, warScore } from "../src/story/terms.js";
import { peaceAnswer, plusMonths, settleWars } from "../src/story/war.js";
import { rivalMoves } from "../src/story/rivals.js";
import { heldView } from "../src/story/views.js";

// Peru, Chile, Bolivia, Brazil and Argentina; Argentina touches only Chile
const P = { "PER-1": "PER", "PER-2": "PER", "CHL-1": "CHL", "CHL-2": "CHL", "BOL-1": "BOL", "BRA-1": "BRA", "BRA-2": "BRA", "ARG-1": "ARG" };
const NB = { "PER-1": ["PER-2", "CHL-1", "BOL-1", "BRA-1"], "PER-2": ["PER-1"], "CHL-1": ["PER-1", "CHL-2", "BOL-1", "BRA-1"], "CHL-2": ["CHL-1", "ARG-1"], "BOL-1": ["PER-1", "CHL-1", "BRA-1"], "BRA-1": ["PER-1", "BOL-1", "BRA-2", "CHL-1"], "BRA-2": ["BRA-1"], "ARG-1": ["CHL-2"] };
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil", ARG: "Argentina" }, MIGHT = { PER: 3, CHL: 4, BOL: 2, BRA: 6, ARG: 4 };
const geoOf = (g, might = MIGHT) => {
  const owner = (id) => g.owners[id] || P[id];
  return { name: (c) => NAMES[c] || c, place: (id) => ({ name: id, country: P[id] }), find: (s) => (P[s] ? s : null), owner, neighbours: (id) => NB[id], across: () => [], coastal: () => false, all: Object.keys(P),
    holds: (c) => Object.keys(P).filter((id) => owner(id) === c).length, known: (c) => !!NAMES[c], hasCoast: () => false, might: (c) => might[c], home: (c) => Object.keys(P).find((id) => P[id] === c) };
};
const game = (seed, extra = {}, me = "PER") => ({ ...newWorldGame(me, "nation", seed), ...structuredClone(extra) });
const mv = (country, verb, target, detail = "", action = 0) => ({ action, country, verb, target, detail });
const quiet = (g, months = 1) => ({ rules: true, moves: [], events: [], news: [], summary: "", dropped: [], stop: plusMonths(g.date, months) });
const war = (a, b, by = a) => ({ pair: [a, b].sort().join("|"), since: "2026-12-01", by });

test("story rules 13: the version, a fifth part in a check, and a game saved under 12 is told what changed", () => {
  assert.equal(RULES, 15);
  assert.equal(MOST_PARTS, 6);
  assert.match(convertNote({ rules: 12 }), /^This game was saved under story rules 12\. .*From now on a war is fought on fronts: .*Wars already under way are fought on fronts the generals place, and land taken before today stays as it was\. From now on each province has works and forts, .*every treasury from its word\. From now on a country at war with a clear reason/);
  assert.match(convertNote({ rules: 11 }), /saved under story rules 11\. .* From now on a war is fought on fronts/);
  assert.equal(convertNote({ rules: 15 }), "");
  // a rules-12 game at war opens with the generals placing its fronts and no held land; its annexed land stays
  const old = { ...game("old-12", { wars: [war("CHL", "PER")], owners: { "PER-2": "CHL" } }), rules: 12 };
  const s = checkSave(JSON.parse(JSON.stringify(old)), (id) => !!P[id], (c) => !!NAMES[c]);
  assert.deepEqual([s.rules, s.held, s.owners], [15, undefined, { "PER-2": "CHL" }], "no held land: a war in an older save holds nothing");
  assert.deepEqual(frontsOf(s, geoOf(s), "PER").map((f) => [f.foe, f.set]), [["CHL", "generals"]]);
});

test("army weight and the generals' rule: hold everywhere, then press where it can", () => {
  const g = game("w-1", { wars: [war("BRA", "PER"), war("BRA", "CHL"), war("BRA", "BOL")] }, "ARG"), G = geoOf(g, { ...MIGHT, BRA: 8 });
  assert.deepEqual(armyWeight(g, G, "BRA"), { weight: 5, parts: [["half its might 8, rounded up", 4], ["one more", 1]] });
  // Brazil, weight 5, three fronts: hold on each (3); Bolivia (weight 2) is the only one it is clearly stronger than
  // (a weight lead of 3, owner "All three"), so it is pressed: every second month (slower fronts, owner)
  assert.deepEqual(frontsOf(g, G, "BRA").map((f) => [f.foe, f.posture, f.weight, f.pushes, f.every]), [["BOL", "press", 2, true, 2], ["CHL", "hold", 1, false, 0], ["PER", "hold", 1, false, 0]]);
  assert.equal(frontsOf(g, G, "BRA")[1].why, "held: only 2 more weight than the enemy, and 3 more is needed to press");
  // story rules 15 (ruling 185): Peru, declared on, has a reason, and presses every third month though weaker
  assert.deepEqual(frontsOf(g, G, "PER").map((f) => [f.foe, f.posture, f.every, f.why]), [["BRA", "press", 3, "pressed every third month with a reason, Brazil declared war on it, though 2 less weight than the enemy"]]);
  // with a lead of 4, main effort, every month
  const big = geoOf(g, { ...MIGHT, BRA: 10 });
  assert.deepEqual(frontsOf(g, big, "BRA").filter((f) => f.foe === "BOL").map((f) => [f.posture, f.every, f.why]), [["main", 1, "main effort: 4 more weight than the enemy"]]);
  // on its own soil a pressed front pushes every month, and says so
  const soil = game("w-3", { wars: [war("BRA", "PER")], held: { "PER-2": { by: "BRA", of: "PER", since: "2026-12-01", worth: 2, map: "PER" } } }, "ARG"), S = geoOf(soil);
  const pf = frontsOf(soil, S, "PER")[0];
  assert.deepEqual([pf.posture, pf.every, pf.home, pf.why], ["press", 1, true, "pressed: the enemy stands on its own land"]);
  assert.match(frontLine(pf, 3, (c) => c), /^against BRA, press \(weight 2 of 3, by the generals\), on its own soil, it pushes every month/);
  // the player's own posture is placed first; one too dear is cut to what fits
  const h = game("w-2", { wars: [war("BRA", "PER"), war("BRA", "CHL")] }, "BRA"), H = geoOf(h);
  applyMoves(h, [mv("BRA", "POSTURE", "PER", "main", 1)], H, ["Main effort on Peru"]);
  assert.deepEqual(placeWeight(h, H, "BRA").fronts.map((f) => [f.foe, f.posture, f.set]), [["CHL", "hold", "generals"], ["PER", "main", "you"]]);
  assert.deepEqual(pushBonus(h, H, "BRA", "PER"), ["weight 3 against 2", 5]); // story rules 15: Peru, declared on, presses with a reason
  // the AI never places another country's army
  const r = applyMoves(h, [mv("CHL", "POSTURE", "BRA", "main")], H, []);
  assert.deepEqual([r[0].ok, r[0].text], [false, "Chile: posture refused: the story never places an army; Chile's generals place its weight by rule"]);
});

test("a province taken is held, not owned, and the push gains its weight part", () => {
  const g = game("held-1", { wars: [war("BRA", "PER")] }, "BRA"), G = geoOf(g);
  let r;
  for (let i = 0; i < 12 && !g.held?.["PER-1"]; i++) { r = applyMoves(g, [mv("BRA", "ATTACK", "PER-1", "", 1)], G, ["Attack"], 1); g.date = plusMonths(g.date, 1); }
  assert.deepEqual(g.held["PER-1"], { by: "BRA", of: "PER", since: g.held["PER-1"].since, worth: TERMS.capital, map: "PER" }, "Peru's home province is its capital: 10");
  assert.equal(G.owner("PER-1"), "PER", "the legal owner does not change");
  assert.equal(holderOf(g, G, "PER-1"), "BRA");
  assert.deepEqual(r[0].held, { id: "PER-1", by: "BRA", of: "PER" });
  assert.match(r[0].text, /and takes it from Peru( cleanly|, but its army is spent for the turn), to hold until a peace \(might 6 against 3, its generals \+6, weight 3 against 2 \+5/); // story rules 15: Peru, declared on, presses with its weight 2
  assert.deepEqual(heldView(g, G), new Map([["PER-1", "yours"]]));
  assert.equal(freeLand(g, G, "PER"), 1);
  // Peru takes its own land back: free again, nothing held
  const back = game("held-2", { wars: [war("BRA", "PER")], held: { "PER-1": { by: "BRA", of: "PER", since: "2026-12-01", worth: 10, map: "PER" } } }), B = geoOf(back, { ...MIGHT, PER: 9 });
  let x;
  for (let i = 0; i < 12 && back.held["PER-1"]; i++) { x = applyMoves(back, [mv("PER", "ATTACK", "PER-1", "", 1)], B, ["Attack"], 1); back.date = plusMonths(back.date, 1); }
  assert.equal(x[0].freed, "PER-1");
  assert.match(x[0].text, /takes it back, its own land, from Brazil/);
});

test("the war score, with its parts", () => {
  const g = game("score-1", { wars: [{ ...war("BRA", "PER"), won: { BRA: 2 }, lost: { PER: 3 }, took: { BRA: 2 } }], held: { "PER-1": { by: "BRA", of: "PER", since: "2026-12-01", worth: 10, map: "PER" }, "PER-2": { by: "BRA", of: "PER", since: "2026-12-01", worth: 2, map: "PER" } } }, "BRA");
  const s = warScore(g, "BRA", "PER", geoOf(g));
  assert.deepEqual(s.parts, [["Brazil holds 2 provinces of Peru's", 12], ["2 clean wins for Brazil", 4], ["Peru weary 1 of 6", 1], ["3 attacks by Peru thrown back", 3]]);
  assert.equal(s.score, 20);
  assert.equal(warScore(g, "PER", "BRA").score, -20);
});

test("terms: a fixed list with prices, the rules' own ask, the answer by a sum, and land not named goes home", () => {
  const held = { "PER-1": { by: "BRA", of: "PER", since: "2026-12-01", worth: 10, map: "PER" }, "PER-2": { by: "BRA", of: "PER", since: "2026-12-01", worth: 2, map: "PER" } };
  const g = game("terms-1", { wars: [{ ...war("BRA", "PER"), won: { BRA: 2 }, took: { BRA: 2 } }], held, treaties: [{ pair: "BOL|PER", kind: "trade", since: "2026-12-01" }] }, "BRA"), G = geoOf(g);
  assert.deepEqual(termList(g, G, "BRA", "PER").map((t) => [t.k, t.id || t.with || "", t.price]), [["white", "", 0], ["keep", "PER-1", 10], ["keep", "PER-2", 2], ["tribute", "", 10], ["cut", "BOL", 10]]);
  // score 17 (12 held, 4 for two clean wins, Peru weary 1): the rules ask both, dearest first; with 11, the capital only
  assert.equal(warScore(g, "BRA", "PER").score, 17);
  // the cap (owner, "Cap at a third"): Peru owns 2, so at most 1 changes hands at one peace; uncapped, both fit the score
  assert.deepEqual([landCap(g, G, "PER"), ruleTerms(g, G, "BRA", "PER").map((t) => t.id), ruleTerms(g, G, "BRA", "PER", undefined, { cap: false }).map((t) => t.id)], [1, ["PER-1"], ["PER-1", "PER-2"]]);
  assert.deepEqual(readTerms("keep:PER-1,keep:PER-2", g, G, "BRA", "PER").map((t) => t.id), ["PER-1"], "the peace table cannot ask past the cap");
  assert.deepEqual(ruleTerms(g, G, "BRA", "PER", 11).map((t) => t.id), ["PER-1"]);
  const ask = readTerms("keep:PER-2,tribute,keep:ARG-1,nonsense", g, G, "BRA", "PER");
  assert.deepEqual([termsText(ask), priceOf(ask)], ["keep:PER-2,tribute", 12]);
  // Peru answers: weary 1, 2 behind in land +2, the terms ask 3 less than the score (0): 3, needing 4
  const a = peaceAnswer(g, "BRA", "PER", { terms: ask });
  assert.deepEqual([a.ok, a.why], [false, "weary of war 1 of 6 +1, it is 2 behind and losing land +2: 3, needing 4"]);
  // refused: the war goes on, nothing moves
  const r = applyMoves(g, [mv("BRA", "PEACE", "PER", termsText(ask), 1)], G, ["Peace"]);
  assert.deepEqual([r[0].ok, g.wars.length, Object.keys(g.held).length], [false, 1, 2]);
  assert.match(r[0].text, /asks Peru for peace on terms \(Brazil keeps PER-2 \(2\); Peru pays Brazil tribute for five years \(10\)\), which refuses/);
  // a year on, weary: yes; PER-2 changes owner, PER-1 goes home, tribute is set, and the receipt carries the sum and terms
  g.date = "2027-12-01";
  const ok = peaceAnswer(g, "BRA", "PER", { terms: ask });
  assert.equal(ok.ok, true, ok.why);
  const y = applyMoves(g, [mv("BRA", "PEACE", "PER", termsText(ask), 1)], G, ["Peace"]);
  assert.equal(y[0].ok, true, y[0].text);
  assert.deepEqual([y[0].peace.how, y[0].peace.kept, y[0].peace.home, y[0].peace.price], ["terms", ["PER-2"], ["PER-1"], 12]);
  assert.ok(y[0].text.includes(ok.why), "the receipt's sum is the one the peace table showed");
  assert.deepEqual([g.owners["PER-2"], g.owners["PER-1"], g.held, g.wars.length], ["BRA", undefined, {}, 0]);
  assert.ok(g.pacts.some((p) => p.kind === "tribute" && p.a === "BRA" && p.b === "PER"));
  assert.deepEqual(y[1].fact, ["ceded", "PER", "BRA", 1]);
});

test("the forced peace binds: the side ahead keeps held land up to its score; capitulation keeps up to 100", () => {
  const held = { "PER-1": { by: "BRA", of: "PER", since: "2026-12-01", worth: 10, map: "PER" }, "PER-2": { by: "BRA", of: "PER", since: "2026-12-01", worth: 2, map: "PER" } };
  const g = game("forced-1", { wars: [{ ...war("BRA", "PER"), since: "2024-01-01", took: { BRA: 2 } }], held }, "PER"), G = geoOf(g);
  // nearly three years: Peru weary 6 (5 by time, 1 for two provinces lost), Brazil 5. Brazil's score: 12 held + 6 - 5 = 13, so it keeps both
  const f = forcedPeace(g, G, "BRA", "PER");
  assert.deepEqual([f.due, f.by, f.of, f.terms.map((t) => t.id), f.over.map((t) => t.id), f.score], [true, "BRA", "PER", ["PER-1"], ["PER-2"], 13], "its score keeps both; the cap of a third keeps one");
  const lines = settleWars(g, g.date, (c) => NAMES[c], G);
  assert.deepEqual([lines[0].peace.how, lines[0].peace.capped], ["forced", ["PER-2"]]);
  assert.match(lines[0].text, /; at most a third of its land may change hands at one peace, so PER-2 goes home$/);
  assert.deepEqual([g.owners["PER-1"], g.owners["PER-2"], g.wars.length], ["BRA", undefined, 0], "it binds the player");
  // a country with every province held gives in at once
  const c = game("cap-1", { wars: [war("BRA", "PER")], held: { "PER-2": { by: "BRA", of: "PER", since: "2026-12-01", worth: 2, map: "PER" } } }, "BRA"), C = geoOf(c, { ...MIGHT, BRA: 10 });
  let r = [];
  for (let i = 0; i < 12 && c.wars.length; i++) { r = applyMoves(c, [mv("BRA", "ATTACK", "PER-1", "", 1)], C, ["Attack"], 1); c.date = plusMonths(c.date, 1); }
  const give = r.find((x) => x.peace);
  assert.equal(give.peace.how, "capitulation");
  assert.deepEqual([give.peace.kept, give.peace.capped], [["PER-1"], ["PER-2"]], "up to 100, but a third at most: the capital, and the rest goes home");
  assert.match(give.text, /at most a third of its land may change hands at one peace/);
  assert.ok(!r.some((x) => x.fact?.[0] === "fell"), "Peru keeps a province and stays on the map");
});

test("a foe offers its own terms, and the player takes the offer as made", () => {
  const held = { "PER-2": { by: "CHL", of: "PER", since: "2026-12-01", worth: 2, map: "PER" } };
  const g = game("offer-1", { wars: [{ ...war("CHL", "PER"), since: "2025-06-01", took: { CHL: 1 }, won: { CHL: 1 } }], held }), G = geoOf(g);
  applyMoves(g, [], G, []); // the map this game is played on
  const lines = settleWars(g, g.date, (c) => NAMES[c]);
  const o = g.offers.find((x) => x.kind === "peace");
  assert.ok(o, lines.map((l) => l.text).join(" / "));
  assert.deepEqual(o.terms.map((t) => [t.k, t.id, t.by]), [["keep", "PER-2", "CHL"]]);
  assert.deepEqual(lines[0].terms, o.terms);
  const r = applyMoves(g, [mv("PER", "PEACE", "CHL", "", 1)], G, ["Accept Chile's peace"]);
  assert.equal(r[0].ok, true, r[0].text);
  assert.match(r[0].text, /as offered: Chile keeps PER-2 \(2\)/);
  assert.equal(g.owners["PER-2"], "CHL");
  // a save keeps the offer's terms, held land and both new orders
  const s = checkSave(JSON.parse(JSON.stringify({ ...game("save-1", { held: { "PER-2": { by: "CHL", of: "PER", since: "2026-12-01", worth: 2, map: "PER" }, "XXX-1": { by: "CHL" } }, offers: [{ from: "CHL", kind: "peace", date: "2026-12-01", terms: [{ k: "keep", by: "CHL", of: "PER", id: "PER-2", price: 2 }, { k: "bogus" }] }],
    orders: [{ text: "a", verb: "POSTURE", target: "CHL", detail: "press" }, { text: "b", verb: "PEACE", target: "CHL", detail: "keep:CHL-1,tribute" }, { text: "c", verb: "POSTURE", target: "CHL", detail: "charge" }] }) })), (id) => !!P[id], (c) => !!NAMES[c]);
  assert.deepEqual(Object.keys(s.held), ["PER-2"]);
  assert.deepEqual(s.offers[0].terms, [{ k: "keep", by: "CHL", of: "PER", id: "PER-2", price: 2 }]);
  assert.deepEqual(s.orders.map((x) => x.detail), ["press", "keep:CHL-1,tribute", ""]);
});

test("fronts push by rule once a month, the player's too, and the prompt says so", () => {
  const g = game("push-1", { wars: [war("BRA", "PER")] }, "BRA"), G = geoOf(g, { ...MIGHT, BRA: 10, PER: 1 });
  const moves = rivalMoves(g, G, g.date);
  assert.deepEqual(moves.filter((m) => m.verb === "ATTACK").map((m) => [m.country, m.push, m.reason]), [["BRA", ["BRA", "PER", "main"], undefined], ["PER", ["PER", "BRA", "press"], "Brazil declared war on it"]], "Brazil's generals (weight 6 against 2) make it their main effort; Peru, declared on, presses with a reason (story rules 15)");
  const e = closeTurn(g, quiet(g, 3), G, []);
  for (const x of e.receipt.filter((r) => r.push && r.check?.band === "failed")) assert.match(x.text, /; it rests a month, and pushes again from /);
  const pushes = e.receipt.filter((x) => x.push);
  assert.ok(pushes.length >= 1 && pushes.length <= 4, pushes.map((x) => x.text).join(" / ")); // Brazil's three and Peru's one, every third month
  const facts = worldFacts(g, G).join("\n");
  assert.match(facts, /- Fronts of the player's country \(army weight 6; the player sets them by POSTURE, else its generals do\): against PER, main effort \(weight 3 of 6, by the generals\), pushes every month, next \d{4}-\d{2}-\d{2}/);
  if (Object.keys(g.held || {}).length) assert.match(facts, /- Held in war, not owned: it goes home at peace unless the terms name it/);
  assert.match(facts, /- War score, from the first side named/);
  // played twice, the same game
  const h = game("push-1", { wars: [war("BRA", "PER")] }, "BRA");
  closeTurn(h, quiet(h, 3), geoOf(h, { ...MIGHT, BRA: 10, PER: 1 }), []);
  assert.deepEqual(h, g);
});

test("the review's Poland game, half a year by rule: Russia's generals hold against Poland (weight 6 against 4, needing a lead of 3), and nothing Polish is owned", async () => {
  const { worlds, shape, geoFor } = await import("../tools/storyrun.mjs");
  const { staged } = await import("../src/story/presets.js");
  const w = worlds(), sc = staged(w.presets.find((p) => p.id === "late-2026")), sh = shape(w.earth, w.disputes);
  const g = newWorldGame("POL", "nation", "storyrun poland 1", { scenario: sc });
  g.actions = ["Join Ukraine: declare war on Russia."]; g.orders = [{ text: g.actions[0], verb: "WAR", target: "RUS" }];
  let owned = 0;
  for (let t = 0; t < 6; t++) { closeTurn(g, quiet(g), geoFor(sh, g), g.actions || []); owned += Object.entries(g.owners).filter(([id, c]) => c === "RUS" && sh.byId.get(id).country === "POL").length; }
  assert.equal(owned, 0, "nothing Polish is owned by Russia while the war goes on");
  const f = frontsOf(g, geoFor(sh, g), "RUS").find((x) => x.foe === "POL");
  assert.ok(!f || (f.set === "generals" && f.posture === "hold" && !f.pushes) || Object.values(g.held || {}).some((h) => h.of === "POL" && h.by === "RUS"), JSON.stringify(f));
});

test("ruling 184: a game begun on generator version 1 keeps its world; a new one is made by version 2", async () => {
  const { worldRef, madeWorld } = await import("../src/story/settings.js");
  const { SETTINGS } = await import("../src/map/worlds.js");
  const { GEN, makeWorld } = await import("../src/map/worldgen.js");
  const s = SETTINGS[0], old = worldRef({ setting: s.id, seed: s.seed, gen: 1 }), now = worldRef({ setting: s.id, seed: s.seed });
  assert.deepEqual([GEN, old.gen, now.gen, worldRef({ setting: s.id, seed: s.seed, gen: 3 })], [2, 1, 2, null]);
  assert.deepEqual(madeWorld(old).data.provinces.map((p) => p.name), makeWorld(s, s.seed, 1).provinces.map((p) => p.name));
  assert.deepEqual(madeWorld(now).data.provinces.map((p) => p.name), makeWorld(s, s.seed, 2).provinces.map((p) => p.name));
});
