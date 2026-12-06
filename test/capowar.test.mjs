// SPDX-License-Identifier: AGPL-3.0-or-later
// Story rules 12 (ruling 181; docs/plans/capo-improve.md 1.1 and 1.4): allies who answer a call by a sum, the second
// call when a partner's first province falls, a refusal that costs a rung, one clock by the calendar month, an enemy
// that rests, dearer treaties, claims that age, and the harness that measures it all (tools/storyrun.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { closeTurn, newWorldGame } from "../src/story/turn.js";
import { applyMoves, comeLines, frontPushes, nextPush } from "../src/story/worldrules.js";
import { CALL, callAnswer, canReach, comeWords, whoWouldCome } from "../src/story/allies.js";
import { monthKey, monthsIn, plusMonths, stopOf } from "../src/story/war.js";
import { MONTHS, bestAttack, rivalMoves } from "../src/story/rivals.js";
import { NEED, treatyAnswer, waitUntil } from "../src/story/relations.js";
import { demandAnswer } from "../src/story/crisis.js";
import { RULES } from "../src/story/check.js";
import { checkSave, convertNote } from "../src/story/saves.js";
import { keepPressure } from "../src/story/pressure.js";
import { storyrun, bars } from "../tools/storyrun.mjs";

// Peru, Chile, Bolivia, Brazil and Argentina; Argentina touches only Chile
const P = { "PER-1": "PER", "PER-2": "PER", "CHL-1": "CHL", "CHL-2": "CHL", "BOL-1": "BOL", "BRA-1": "BRA", "BRA-2": "BRA", "ARG-1": "ARG" };
const NB = { "PER-1": ["PER-2", "CHL-1", "BOL-1", "BRA-1"], "PER-2": ["PER-1"], "CHL-1": ["PER-1", "CHL-2", "BOL-1", "BRA-1"], "CHL-2": ["CHL-1", "ARG-1"], "BOL-1": ["PER-1", "CHL-1", "BRA-1"], "BRA-1": ["PER-1", "BOL-1", "BRA-2", "CHL-1"], "BRA-2": ["BRA-1"], "ARG-1": ["CHL-2"] };
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil", ARG: "Argentina" }, MIGHT = { PER: 3, CHL: 4, BOL: 2, BRA: 6, ARG: 4 };
const geoOf = (g, might = MIGHT) => {
  const owner = (id) => g.owners[id] || P[id];
  return { name: (c) => NAMES[c] || c, place: (id) => ({ name: id, country: P[id] }), find: (s) => (P[s] ? s : null), owner, neighbours: (id) => NB[id], across: () => [], coastal: () => false,
    all: Object.keys(P), holds: (c) => Object.keys(P).filter((id) => owner(id) === c).length, known: (c) => !!NAMES[c], hasCoast: () => false, might: (c) => might[c], home: (c) => Object.keys(P).find((id) => P[id] === c) };
};
// story rules 14: no tempers here (these sums are story rules 12 and 13's; capo14war.test.mjs tests the tempers)
const game = (seed, extra = {}, me = "PER") => ({ ...newWorldGame(me, "nation", seed), tempers: {}, ...structuredClone(extra) });
const mv = (country, verb, target, detail = "", action = 0) => ({ action, country, verb, target, detail });
const quiet = (g, months = 1) => ({ rules: true, moves: [], events: [], news: [], summary: "", dropped: [], stop: plusMonths(g.date, months) });

test("story rules 12: the version, and a game saved under 11 is told what changed", () => {
  assert.equal(RULES, 15);
  assert.match(convertNote({ rules: 11 }), /^This game was saved under story rules 11\. It has been brought up to date: its past turns keep the results they had\. From now on a partner called to a war answers by a sum/);
  assert.equal(convertNote({ rules: 15 }), "");
  const old = { ...game("old-11"), rules: 11, log: [{ turn: 1, from: "2026-12-01", to: "2027-01-01", receipt: [] }], turn: 2, date: "2027-01-01", calls: { "PER>BRA>CHL": "2027-01-01", "PER>ZZZ>CHL": "2027-01-01", junk: 1 } };
  delete old.opened;
  const s = checkSave(JSON.parse(JSON.stringify(old)), (id) => !!P[id], (c) => !!NAMES[c]);
  assert.deepEqual([s.rules, s.opened], [15, "2026-12-01"], "the day it began is read from its first turn");
  assert.deepEqual(keepPressure(old, (c) => !!NAMES[c], (id) => !!P[id]).calls, { "PER>BRA>CHL": "2027-01-01" }, "calls off the map are dropped");
});

test("a call is answered by a sum, with its parts, as a treaty is", () => {
  // Chile declares war on Peru; Peru has a defence treaty with Brazil and an alliance with Bolivia
  const g = game("call-1", { wars: [{ pair: "CHL|PER", since: "2026-12-01", by: "CHL" }], treaties: [{ pair: "BRA|PER", kind: "defence", since: "2026-12-01" }, { pair: "BOL|PER", kind: "alliance", since: "2026-12-01" }] }), G = geoOf(g);
  const bra = callAnswer(g, G, "PER", "BRA", "CHL");
  assert.deepEqual([bra.ok, bra.score, bra.need, bra.kind], [true, 5, 4, "defence"]);
  assert.equal(bra.why, "relations warm +2, Peru was declared on +2, at least 2 stronger than Chile +1: 5, needing 4");
  assert.deepEqual(bra.parts, [["relations warm", 2], ["Peru was declared on", 2], ["at least 2 stronger than Chile", 1]], "the same shape as a treaty's answer");
  assert.equal(callAnswer(g, G, "PER", "BOL", "CHL").why, "relations warm +2, Peru was declared on +2, Chile is the stronger -2: 2, needing 3", "the harness-tuned part: an enemy stronger than the partner, -2");
  // a war the caller declared: a defence treaty does not cover it; an alliance asks no such question
  const h = game("call-2", { wars: [{ pair: "CHL|PER", since: "2026-12-01", by: "PER" }], treaties: g.treaties }), H = geoOf(h);
  assert.equal(callAnswer(h, H, "PER", "BRA", "CHL").why, "relations warm +2, Peru declared the war, and a defence treaty does not cover that -2, at least 2 stronger than Chile +1: 1, needing 4");
  assert.equal(callAnswer(h, H, "PER", "BOL", "CHL").ok, false, "an alliance needs 3: relations warm +2 and a stronger enemy -2 are not enough");
  // its own land held by the enemy (+3), wars of its own (-1 each), a strained treasury (-1), no way to reach the enemy (-3)
  const k = game("call-3", { wars: [{ pair: "CHL|PER", since: "2026-12-01", by: "PER" }, { pair: "BRA|BOL", since: "2026-12-01", by: "BRA" }], owners: { "PER-1": "CHL" }, treaties: [{ pair: "BRA|PER", kind: "alliance", since: "2026-12-01" }, { pair: "ARG|PER", kind: "alliance", since: "2026-12-01" }], gauge: { BRA: { t: [1, "2026-12-01"] } } }), K = geoOf(k);
  assert.equal(callAnswer(k, K, "PER", "BRA", "CHL").why, "relations warm +2, Chile holds PER-1, Peru's own +3, 1 war of its own -1, its treasury strained -1: 3, needing 3", "Chile, a third larger, is 5 today: Brazil (6) is no longer 2 stronger");
  assert.deepEqual([canReach(k, K, "BRA", "CHL"), canReach(k, K, "ARG", "PER")], [true, false], "Argentina touches only Chile");
  assert.equal(callAnswer(k, K, "PER", "ARG", "CHL").why, "relations warm +2, Chile holds PER-1, Peru's own +3, Chile is the stronger -2: 3, needing 3", "Argentina borders Chile; Chile, a third larger, is 5 to its 4");
  const far = game("call-3b", { wars: [{ pair: "BRA|PER", since: "2026-12-01", by: "BRA" }], treaties: [{ pair: "ARG|PER", kind: "alliance", since: "2026-12-01" }] });
  assert.equal(callAnswer(far, geoOf(far), "PER", "ARG", "BRA").why, `relations warm +2, Peru was declared on +2, Brazil is the stronger ${CALL.weak}, no way to reach Brazil ${CALL.far}: -1, needing 3`);
  // who cannot be asked at all, and why
  const n = game("call-4", { wars: [{ pair: "CHL|PER", since: "2026-12-01", by: "CHL" }], treaties: [{ pair: "BRA|PER", kind: "defence", since: "2026-12-01" }, { pair: "BRA|CHL", kind: "trade", since: "2026-12-01" }, { pair: "BOL|PER", kind: "trade", since: "2026-12-01" }] }), N = geoOf(n);
  assert.match(callAnswer(n, N, "PER", "BRA", "CHL").no, /bound by treaty to Chile as well/);
  assert.match(callAnswer(n, N, "PER", "BOL", "CHL").no, /no defence treaty or alliance/);
  // "Who would come", for the war card and the prompt
  assert.deepEqual(whoWouldCome(g, G, "PER", "CHL").map((x) => [x.partner, x.ok]), [["BOL", false], ["BRA", true]]);
  assert.equal(comeWords(whoWouldCome(h, H, "PER", "CHL"), (c) => NAMES[c]), "Bolivia no (0, needing 3); Brazil no (1, needing 4)");
  assert.deepEqual(comeLines(h, H), ["- If the player's country called its partners against CHL (a CALL move): BOL no (0, needing 3); BRA no (1, needing 4)"]);
});

test("declared on, a country calls its partners at once: a yes joins, a no costs a rung and gives a cause; one step only", () => {
  // Chile declares war on Bolivia; Bolivia's alliance with Brazil answers yes, its defence treaty with Argentina no (no way to reach), its alliance with Peru (the player) waits for the player
  // Argentina is bound to Chile by a pact of non-aggression
  const g = game("decl-1", { treaties: [{ pair: "BOL|BRA", kind: "alliance", since: "2026-12-01" }, { pair: "ARG|BOL", kind: "defence", since: "2026-12-01" }, { pair: "BOL|PER", kind: "alliance", since: "2026-12-01" }], pacts: [{ kind: "peace", a: "ARG", b: "CHL", since: "2026-06-01" }] }), G = geoOf(g);
  const preview = whoWouldCome(g, G, "BOL", "CHL", { by: "CHL" });
  const r = applyMoves(g, [mv("CHL", "WAR", "BOL")], G, [], 1);
  assert.deepEqual(r.map((x) => x.text), [
    "Chile: declares war on Bolivia",
    "Argentina: called by Bolivia, refuses to join the war against Chile (relations warm +2, Bolivia was declared on +2, a pact with Chile -2: 2, needing 4); their defence treaty is cut back to a trade treaty, and Bolivia holds a cause",
    "Brazil: called by Bolivia, joins the war against Chile (relations warm +2, Bolivia was declared on +2, at least 2 stronger than Chile +1: 5, needing 3)",
  ]);
  const arg = preview.find((x) => x.partner === "ARG"), bra = preview.find((x) => x.partner === "BRA");
  // the receipt carries the same sums the preview showed before war was declared
  for (const x of [arg, bra]) assert.ok(r.some((y) => y.ally && y.ally[1] === x.partner && y.text.includes(x.why)), `${x.partner}: ${x.why}`);
  assert.equal(g.treaties.find((t) => t.pair === "ARG|BOL").kind, "trade", "a no cuts the treaty back one rung");
  assert.match(g.cause["BOL>ARG"][0], /its call against Chile refused in 2026/);
  assert.ok(g.calls["BOL>ARG>CHL"], "and is remembered for two years");
  assert.ok(!g.wars.some((w) => w.pair === "BOL|PER" || w.pair === "CHL|PER"), "the player is never drawn in by the rules");
  // a war joined at a call: nobody is called into it in turn
  const joined = g.wars.find((w) => w.join);
  if (joined) {
    const [a, b] = joined.pair.split("|"), x = a === "CHL" ? b : a;
    assert.match(applyMoves(g, [mv(x, "CALL", "BOL", "CHL")], G, [], 1)[0].text, /joined at a partner's call|cannot be asked|nobody/);
  }
});

test("the second call: when the first of a partner's own provinces falls, its partners are asked again, once", () => {
  // Peru (the player) called Brazil at the start and was refused; Chile takes PER-1, and Peru's alliance with Bolivia is asked again
  const g = game("again-1", { wars: [{ pair: "CHL|PER", since: "2026-12-01", by: "PER" }], treaties: [{ pair: "BOL|PER", kind: "alliance", since: "2026-12-01" }], calls: { "PER>BOL>CHL": "2026-12-01" } }), G = geoOf(g, { ...MIGHT, CHL: 9 });
  const before = callAnswer(g, G, "PER", "BOL", "CHL");
  assert.equal(before.ok, false);
  let r = [];
  for (let i = 0; i < 12 && !g.held?.["PER-1"] && !g.held?.["PER-2"]; i++) { r = applyMoves(g, [mv("CHL", "ATTACK", "PER-1")], G, [], 1); g.date = plusMonths(g.date, 1); }
  assert.ok(g.held["PER-1"].by === "CHL", "Chile took Peru's land (story rules 13: held, not owned)");
  const again = r.find((x) => x.ally);
  assert.ok(again, r.map((x) => x.text).join(" / "));
  assert.match(again.text, /^Bolivia: asked again by Peru as its land falls, (joins|refuses to join) the war against Chile \(relations warm \+2, Chile holds PER-1, Peru's own \+3/);
  assert.ok(g.wars.find((w) => w.pair === "CHL|PER").asked.PER, "once a war");
});

test("the player calls by order; the two-year rule; a partner of the player's is sent a call to arms", () => {
  const g = game("pcall-1", { wars: [{ pair: "CHL|PER", since: "2026-12-01", by: "CHL" }], treaties: [{ pair: "BRA|PER", kind: "defence", since: "2026-12-01" }] }), G = geoOf(g);
  const r = applyMoves(g, [mv("PER", "CALL", "BRA", "CHL", 1)], G, ["Call Brazil"], 1);
  assert.equal(r[0].text, "Peru: calls on Brazil to join its war against Chile");
  assert.match(r[1].text, /^Brazil: called by Peru, joins the war against Chile \(relations warm \+2, Peru was declared on \+2, at least 2 stronger than Chile \+1: 5, needing 4\)$/);
  assert.ok(g.wars.some((w) => w.pair === "BRA|CHL" && w.join === "PER"));
  const h = game("pcall-2", { wars: [{ pair: "CHL|PER", since: "2026-12-01", by: "PER" }], treaties: [{ pair: "BRA|PER", kind: "defence", since: "2026-12-01" }] }), H = geoOf(h);
  applyMoves(h, [mv("PER", "CALL", "BRA", "", 1)], H, ["Call Brazil"], 1);
  assert.equal(h.treaties[0].kind, "trade", "refused, and cut back");
  h.treaties[0].kind = "defence";
  assert.match(applyMoves(h, [mv("PER", "CALL", "BRA", "CHL", 1)], H, ["Call Brazil"], 1)[0].text, /less than two years ago/);
  // a rival calls the player: a call to arms the player answers (pressure.js), never a sum answered for them
  const p = game("pcall-3", { wars: [{ pair: "BOL|CHL", since: "2026-12-01", by: "CHL" }], treaties: [{ pair: "BOL|PER", kind: "alliance", since: "2026-12-01" }] }), PG = geoOf(p);
  const c = applyMoves(p, [mv("BOL", "CALL", "PER", "CHL")], PG, [], 1);
  assert.equal(c[0].text, "Bolivia: calls on Peru to join its war against Chile; it is for you to answer");
  assert.deepEqual(p.call, { from: "BOL", on: "CHL", since: "2026-12-01" });
  assert.ok(!p.wars.some((w) => w.pair.includes("PER")));
});

test("one clock: months are calendar months, one push a month on each front, whatever the turn's length", () => {
  assert.deepEqual(monthsIn("2026-12-01", "2027-01-01"), ["2027-01"]);
  assert.deepEqual(monthsIn("2026-12-08", "2026-12-15"), [], "a week inside a month crosses none");
  assert.deepEqual(monthsIn("2026-12-29", "2027-01-05"), ["2027-01"]);
  assert.equal(monthsIn("2026-12-01", "2027-06-01").length, 6);
  assert.deepEqual(monthsIn("0911-12-15", "0912-01-15"), ["0912-01"], "years before 1000 keep four digits");
  assert.equal(stopOf("2026-12-01", 31 / 30.44), "2027-01-01");
  assert.deepEqual([monthKey({ branch: 0 }, "2027-03-15"), monthKey({ branch: 2 }, "2027-03")], ["2027-03", "2027-03b2"]);
  // the player: a week's turns bring one push a month, not four
  const g = game("clock-1", { wars: [{ pair: "CHL|PER", since: "2026-12-01", by: "CHL" }] }), G = geoOf(g, { ...MIGHT, PER: 9 });
  assert.equal(frontPushes(g, "PER", "CHL", "2027-06-01"), 6);
  const week = (n) => { const out = []; for (let i = 0; i < n; i++) { const t = (g.held?.["CHL-1"]?.by || G.owner("CHL-1")) === "CHL" ? "CHL-1" : "CHL-2"; out.push(applyMoves(g, [mv("PER", "ATTACK", t, "", 1)], G, ["Attack"], 7 / 30.44)[0]); g.date = stopOf(g.date, 7 / 30.44); } return out; };
  const four = week(4);
  assert.equal(four.filter((x) => x.check).length, 1, four.map((x) => x.text).join(" / "));
  assert.match(four[1].text, /one push a month on each front, and this front's next push is due 2027-01-01/);
  assert.equal(nextPush(g, "PER", "CHL") <= "2027-01-01", true);
  // a rival's attack is keyed by its calendar month and rests after a costly victory
  const r = game("clock-2", { wars: [{ pair: "BOL|CHL", since: "2026-12-01", by: "CHL" }] }), R = geoOf(r, { ...MIGHT, CHL: 6 });
  const one = applyMoves(r, [mv("CHL", "ATTACK", "BOL-1")], R, [], 1)[0];
  assert.match(one.check.key, /^2026-12:attack:BOL-1:CHL/);
});

test("the rivals draw once a calendar month: a week's turn rarely, six months' six times; the enemy rests and picks no target by map order", () => {
  // slower fronts: Chile must be clearly stronger (weight 6 against 3) for its generals to push
  const run = (months, n) => { const g = game("months-1", { wars: [{ pair: "BOL|CHL", since: "2026-12-01", by: "CHL" }] }); let pushes = 0; for (let i = 0; i < n; i++) { const e = closeTurn(g, quiet(g, months), geoOf(g, { ...MIGHT, CHL: 9, BOL: 3 }), []); pushes += e.receipt.filter((x) => x.verb === "ATTACK").length; if (!g.wars.length) break; } return { g, pushes }; };
  const monthly = run(1, 6), half = run(6, 1);
  assert.ok(monthly.pushes >= 1 && monthly.pushes <= 6, `${monthly.pushes} pushes in six months of monthly turns`);
  assert.ok(half.pushes >= 1 && half.pushes <= 6, `${half.pushes} pushes in one turn of six months`);
  assert.equal(half.g.clock, "2027-06-01", "the rivals' clock stands at the next month to draw");
  const g = game("months-2", { wars: [{ pair: "BOL|CHL", since: "2026-12-01", by: "CHL" }] });
  assert.deepEqual(rivalMoves(g, geoOf(g)).at(-1), MONTHS, "a turn's draw carries the mark that runs its months");
  assert.ok(rivalMoves(g, geoOf(g), "2027-01-01").every((m) => m.rule), "a month's moves are marked as the rules' own");
  // weekly: four weeks, at most one month's moves
  const w = game("months-3", { wars: [{ pair: "BOL|CHL", since: "2026-12-01", by: "CHL" }] });
  let weekly = 0; for (let i = 0; i < 4; i++) weekly += closeTurn(w, { ...quiet(w), stop: stopOf(w.date, 7 / 30.44) }, geoOf(w, { ...MIGHT, CHL: 9, BOL: 3 }), []).receipt.filter((x) => x.verb === "ATTACK").length;
  assert.ok(weekly <= 2, `${weekly} pushes in four weekly turns`); // one month's: a push on each side at most (Bolivia, declared on, presses with a reason: story rules 15)
  // the tie-break: its own lost land first, then a draw from the seed, never the first on the map
  const t = game("tie-1", { wars: [{ pair: "CHL|PER", since: "2026-12-01", by: "CHL" }], owners: { "CHL-1": "PER" } }), T = geoOf(t, { ...MIGHT, CHL: 9 });
  assert.equal(bestAttack(t, T, "CHL", "PER").id, "CHL-1", "Chile wins back its own first");
});

test("dearer treaties: trade needs warm and lifts once; a step up waits two years", () => {
  assert.deepEqual(NEED, { trade: 1, defence: 2, alliance: 4 });
  const g = game("treaty-1"), G = geoOf(g), might = (c) => MIGHT[c];
  assert.equal(treatyAnswer(g, "PER", "CHL", "trade", might).ok, false);
  g.rel = { "CHL|PER": [1, g.date] };
  const r = applyMoves(g, [mv("CHL", "TREATY", "BOL", "trade"), mv("PER", "TREATY", "CHL", "trade", 1)], G, ["Trade with Chile"], 1);
  assert.match(r[0].text, /refuses \(relations neutral 0: 0, needing 1\)/);
  assert.match(r[1].text, /signs a trade treaty with Chile, which agrees \(relations warm \+2: 2, needing 1\)/);
  assert.equal(waitUntil(g, "PER", "CHL", "defence"), "2028-12-01");
  // trade alone holds nobody warm: a pair with only trade cools as any pair does
  g.rel = { "CHL|PER": [0, g.date] }; delete g.rel["CHL|PER"];
  assert.equal(treatyAnswer(g, "PER", "CHL", "defence", might).why, "relations neutral 0: 0, needing 2; and a step up waits two years from their last treaty, until 2028-12-01");
});

test("a demand weighs the partner behind the country asked, reads strength today, and an old claim counts half", () => {
  const claims = { claims: () => false, claimed: () => [["PER-2", "CHL"]] };
  const g = game("claim-1"), G = { ...geoOf(g, { ...MIGHT, CHL: 6 }), ...claims };
  assert.equal(demandAnswer(g, G, "CHL", "PER", "PER-2").why, "might 6 against 3 +3, a cause (it claims PER-2) +2: 5, needing 4");
  g.opened = "2026-12-01"; g.date = "2037-01-01";
  assert.equal(demandAnswer(g, G, "CHL", "PER", "PER-2").why, "might 6 against 3 +3, a cause (it claims PER-2, an old claim) +1: 4, needing 4", "ten years on, a claim counts half");
  // a partner that would answer a call against the asker stands behind the country asked, however strong
  const h = game("claim-2", { treaties: [{ pair: "BOL|PER", kind: "alliance", since: "2026-12-01" }], rel: { "BOL|PER": [3, "2026-12-01"] } }), H = { ...geoOf(h, { ...MIGHT, CHL: 6 }), ...claims };
  assert.match(demandAnswer(h, H, "CHL", "PER", "PER-2").why, /Bolivia stands behind it -2/);
});

test("the harness: a short run plays, measures and replays", () => {
  const r = storyrun({ ids: ["today"], kinds: ["sit"], games: 1, turns: 4 });
  assert.equal(r.rows.length, 1);
  assert.deepEqual(r.replays, [1, 1]);
  assert.equal(r.rows[0].player.length, 3);
  assert.match(bars(r.rows, r.replays)[0], /^replays: 1 of 1$/);
});

test("the Poland game (plan 1.1's light test): Russia takes a Polish province, and each partner's answer is the one the war card showed", async () => {
  const { worlds, shape, geoFor } = await import("../tools/storyrun.mjs");
  const { staged } = await import("../src/story/presets.js");
  const w = worlds(), sc = staged(w.presets.find((p) => p.id === "late-2026")), sh = shape(w.earth, w.disputes);
  const play = () => {
    const g = { ...newWorldGame("POL", "nation", "poland-1", { scenario: sc }), tempers: {} }, G = geoFor(sh, g), act = ["Join Ukraine: declare war on Russia."];
    // Poland joins Ukraine's war; the war card shows who would come, by the same sums
    const card = whoWouldCome(g, G, "POL", "RUS", { by: "POL" });
    applyMoves(g, [mv("POL", "WAR", "RUS", "", 1)], G, act, 1);
    const shown = whoWouldCome(g, G, "POL", "RUS");
    // story rules 13 (owner, "All three"): Russia's generals hold against Poland (weight 6 against 4), so the story's move pushes
    const e = closeTurn(g, { ...quiet(g), moves: [mv("RUS", "ATTACK", bestAttack(g, geoFor(sh, g), "RUS", "POL").id)] }, geoFor(sh, g), []);
    return { g, card, shown, lines: e.receipt.filter((x) => x.ally && x.ally[2] === "POL" && x.ally[3] === "RUS") };
  };
  const one = play(), two = play();
  assert.deepEqual(one.card.map((x) => [x.partner, x.score]), one.shown.map((x) => [x.partner, x.score]), "the card before the war and the sum after it agree");
  assert.equal(one.lines.length, 3, "Russia takes Poland's first province, and Germany, Lithuania and the United States are each asked again");
  for (const l of one.lines) {
    const before = one.shown.find((x) => x.partner === l.ally[1]);
    assert.match(l.text, /asked again by Poland as its land falls/);
    // the same parts the card showed, and the one the fallen province adds
    for (const [label, n] of before.parts) assert.ok(l.text.includes(`${label} ${n > 0 ? "+" : ""}${n}`), `${l.text} / ${label}`);
    assert.match(l.text, /Russia holds [^,]+, Poland's own \+3/);
  }
  assert.deepEqual(two.g, one.g, "played twice, the same game");
});

test("relations warm without a treaty (ruling 181 amended): a pact held two years, or a shared enemy, one step a year, with its reason", async () => {
  const { WARM, warmRelations, relOf } = await import("../src/story/relations.js");
  const name = (c) => NAMES[c] || c;
  const g = game("warm-1", { pacts: [{ kind: "peace", a: "BOL", b: "CHL", since: "2026-12-01" }], wars: [{ pair: "BRA|PER", since: "2026-12-01", by: "BRA" }, { pair: "ARG|BRA", since: "2026-12-01", by: "BRA" }] });
  assert.deepEqual(WARM, { pact: 24, every: 12 });
  assert.deepEqual(warmRelations(g, "2027-01-01", name).map((x) => x.text), ["Argentina and Peru: both are at war with Brazil, so their relations warm to warm (+1)"]);
  assert.deepEqual(warmRelations(g, "2027-06-01", name), [], "warm already, and at most a step a year");
  g.rel["ARG|PER"] = [-1, "2027-06-01"];
  assert.deepEqual(warmRelations(g, "2027-06-01", name), [], "a step a year, even after a fall");
  assert.equal(warmRelations(g, "2028-01-01", name).length, 1);
  assert.equal(relOf(g, "ARG", "PER"), 0, "a step toward warm, not to it");
  assert.deepEqual(warmRelations(g, "2028-12-01", name).map((x) => x.text), ["Bolivia and Chile: their pact of non-aggression has held for 2 years, so their relations warm to warm (+1)"]);
  // and a turn says so in its receipt
  const t = game("warm-2", { pacts: [{ kind: "peace", a: "BOL", b: "CHL", since: "2024-12-01" }] });
  assert.ok(closeTurn(t, quiet(t), geoOf(t), []).receipt.some((x) => x.warm && /pact of non-aggression has held for 2 years/.test(x.text)));
});

test("the war card's short reason: who would come, and why not", async () => {
  const { comeSay } = await import("../src/story/allies.js");
  const name = (c) => NAMES[c] || c;
  const g = game("say-1", { treaties: [{ pair: "BRA|PER", kind: "defence", since: "2026-12-01" }, { pair: "ARG|PER", kind: "alliance", since: "2026-12-01" }, { pair: "BOL|PER", kind: "defence", since: "2026-12-01" }, { pair: "BOL|CHL", kind: "trade", since: "2026-12-01" }] }), G = geoOf(g);
  const card = whoWouldCome(g, G, "PER", "CHL", { by: "PER" }).map((x) => comeSay(x, x.partner, "PER", "CHL", name, "PER"));
  assert.deepEqual(card, [
    "Argentina would not come: its reasons add up to 2, needing 3",
    "Bolivia cannot be called: Bolivia is bound by treaty to Chile as well",
    "Brazil would not come: you declared this war, and a defence treaty does not cover that",
  ]);
  assert.equal(comeSay(callAnswer(g, G, "PER", "BRA", "CHL", { by: "CHL" }), "BRA", "PER", "CHL", name, "PER"), "Brazil would come (5, needing 4)");
});
