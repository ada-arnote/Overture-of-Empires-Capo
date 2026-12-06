// SPDX-License-Identifier: AGPL-3.0-or-later
// Story rules 15 (ruling 185, "Rivals with a reason act"): a rival at war with a clear reason presses its front every
// third month without the weight lead of 3, the reason on the receipt and the front; a country given a cause for war
// sometimes declares, the cause on the receipt; a tribute set at a peace runs five years in the pact, the papers and
// the Promises ledger; and a game saved under 14 is told what changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newWorldGame } from "../src/story/turn.js";
import { applyMoves } from "../src/story/worldrules.js";
import { RULES } from "../src/story/check.js";
import { checkSave, convertNote } from "../src/story/saves.js";
import { FRONT, frontLine, placeWeight, reasonFor } from "../src/story/fronts.js";
import { TERMS, makePeace, termWords } from "../src/story/terms.js";
import { rivalMoves } from "../src/story/rivals.js";
import { settlePacts, yearsOf } from "../src/story/pacts.js";
import { settlePromises } from "../src/story/promises.js";
import { keepMore } from "../src/story/more.js";
import { EVENT } from "../src/story/events.js";

// the small map of capo14war.test.mjs: Peru (the player), Chile, Bolivia, Brazil, Argentina
const P = { "PER-1": "PER", "PER-2": "PER", "CHL-1": "CHL", "CHL-2": "CHL", "BOL-1": "BOL", "BRA-1": "BRA", "BRA-2": "BRA", "ARG-1": "ARG" };
const NB = { "PER-1": ["PER-2", "CHL-1", "BOL-1", "BRA-1"], "PER-2": ["PER-1"], "CHL-1": ["PER-1", "CHL-2", "BOL-1", "BRA-1"], "CHL-2": ["CHL-1", "ARG-1"], "BOL-1": ["PER-1", "CHL-1", "BRA-1"], "BRA-1": ["PER-1", "BOL-1", "BRA-2", "CHL-1"], "BRA-2": ["BRA-1"], "ARG-1": ["CHL-2"] };
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil", ARG: "Argentina" }, MIGHT = { PER: 3, CHL: 4, BOL: 2, BRA: 6, ARG: 4 };
const geoOf = (g, might = MIGHT, claims = []) => {
  const owner = (id) => g.owners[id] || P[id];
  return { name: (c) => NAMES[c] || c, place: (id) => ({ name: id, country: P[id] }), find: (s) => (P[s] ? s : null), owner, neighbours: (id) => NB[id], across: () => [], coastal: () => false, all: Object.keys(P),
    holds: (c) => Object.keys(P).filter((id) => owner(id) === c).length, known: (c) => !!NAMES[c], hasCoast: () => false, might: (c) => might[c], home: (c) => Object.keys(P).find((id) => P[id] === c),
    claims: (id, c) => claims.some(([i, w]) => i === id && w === c) && owner(id) !== c, claimed: () => claims.filter(([id, c]) => owner(id) !== c) };
};
const game = (seed, extra = {}) => ({ ...newWorldGame("PER", "nation", seed), ...structuredClone(extra) });
const war = (a, b, by = a) => ({ pair: [a, b].sort().join("|"), since: "2026-12-01", by });

test("story rules 15: the version, and a game saved under 14 or 13 is told what changed", () => {
  assert.equal(RULES, 15);
  assert.match(convertNote({ rules: 14 }), /^This game was saved under story rules 14\. .*presses its front every third month.*sometimes declares.*five years the peace said/);
  assert.match(convertNote({ rules: 13 }), /story rules 13\. .*works and forts.*every third month/);
  assert.match(convertNote({ rules: 14 }), /a card rests three years.*your other games showed lately/, "the cards lane's draw changes are rules 15's too");
  assert.equal(convertNote({ rules: 15 }), "");
});

test("a clear reason: a claim, a cause the rules keep, a war declared on it, its aim; never the player's own generals", () => {
  const g = game("r1", { wars: [war("BRA", "CHL", "CHL")] });
  assert.equal(reasonFor(g, geoOf(g), "BRA", "CHL"), "Chile declared war on it");
  assert.equal(reasonFor(g, geoOf(g), "CHL", "BRA"), "", "the side that declared has no grudge of its own");
  assert.equal(reasonFor(g, geoOf(g, MIGHT, [["CHL-1", "BRA"]]), "BRA", "CHL"), "it claims CHL-1", "a claim comes first");
  g.cause = { "CHL>BRA": ["tribute refused in 2026", "2026-11-01"] };
  assert.equal(reasonFor(g, geoOf(g), "CHL", "BRA"), "tribute refused in 2026");
  g.cause["CHL>BRA"][1] = "2020-01-01";
  assert.equal(reasonFor(g, geoOf(g), "CHL", "BRA"), "", "a kept cause lasts five years");
  g.tempers = { CHL: ["merchant", "grow"] };
  assert.equal(reasonFor(g, geoOf(g), "CHL", "BRA"), "its aim, a greater country");
  const h = game("r2", { wars: [war("PER", "CHL", "CHL")] });
  assert.equal(reasonFor(h, geoOf(h), "PER", "CHL"), "", "the player's generals keep rules 13's bar");
});

test("a rival with a reason presses without the lead of 3, every third month, and says why on the front and the receipt", () => {
  const plain = game("p1", { wars: [war("BRA", "CHL", "BRA")] }), geo0 = geoOf(plain);
  const f0 = placeWeight(plain, geo0, "BRA").fronts.find((f) => f.foe === "CHL");
  assert.equal(f0.posture, "hold", "a lead of 1 and no reason: it holds, as in rules 14");
  const g = game("p2", { wars: [war("BRA", "CHL", "CHL")] }), geo = geoOf(g), placed = placeWeight(g, geo, "BRA"), f = placed.fronts.find((x) => x.foe === "CHL");
  assert.deepEqual([f.posture, f.every, f.reason, f.pushes], ["press", FRONT.reason, "Chile declared war on it", true]);
  assert.match(f.why, /^pressed every third month with a reason, Chile declared war on it, though only 1 more weight/);
  assert.match(frontLine(f, placed.weight, geo.name), /pushes every third month, with a reason: Chile declared war on it/);
  const moves = rivalMoves(g, geo, "2027-01-01"), push = moves.find((m) => m.country === "BRA" && m.verb === "ATTACK");
  assert.equal(push.reason, "Chile declared war on it");
  const r = applyMoves(g, [{ ...push, rule: 0 }], geo, []), line = r.find((x) => x.country === "BRA" && x.verb === "ATTACK");
  assert.match(line.text, /^Brazil: presses with a reason \(Chile declared war on it\): attacks CHL-1/);
  assert.equal(line.reason, "Chile declared war on it");
  const w = g.wars.find((x) => x.pair === "BRA|CHL");
  assert.ok(w.next.BRA >= "2027-03-01", `the next push waits ${FRONT.reason} months, or more after a setback (${w.next.BRA})`);
});

test("a country given a cause sometimes declares, with the cause on the receipt; never when it is not ahead by its edge", () => {
  let found = null, weak = 0;
  for (let n = 0; n < 400 && !found; n++) {
    const g = game(`c${n}`, { cause: { "BRA>CHL": ["tribute refused in 2026", "2026-11-01"] } }), geo = geoOf(g);
    const m = rivalMoves(g, geo, "2027-01-01").find((x) => x.verb === "WAR" && x.cause);
    if (m) found = { g, geo, m };
    const h = game(`c${n}`, { cause: { "BRA>CHL": ["tribute refused in 2026", "2026-11-01"] } });
    if (rivalMoves(h, geoOf(h, { ...MIGHT, BRA: 5 }), "2027-01-01").some((x) => x.verb === "WAR" && x.cause)) weak++;
  }
  assert.ok(found, "some month brings the war");
  assert.deepEqual([found.m.country, found.m.target, found.m.cause], ["BRA", "CHL", "tribute refused in 2026"]);
  const r = applyMoves(found.g, [{ ...found.m, rule: 0 }], found.geo, []), line = r.find((x) => x.verb === "WAR");
  assert.match(line.text, /^Brazil: declares war on Chile, with a cause: tribute refused in 2026/);
  assert.equal(line.cause, "tribute refused in 2026");
  assert.equal(weak, 0, "a lead of 1 is short of the edge of 2: no war");
});

test("a tribute set at a peace runs five years: the pact, the words, the promise and its end agree", () => {
  const g = game("t1", { wars: [war("BRA", "CHL")] }), geo = geoOf(g);
  const t = { k: "tribute", by: "BRA", of: "CHL", price: TERMS.tribute };
  assert.match(termWords(t, geo), /Chile pays Brazil tribute for five years/);
  makePeace(g, geo, "BRA", "CHL", { terms: [t], date: "2027-11-01" });
  const p = g.pacts.find((x) => x.kind === "tribute");
  assert.deepEqual([p.years, yearsOf(p), yearsOf({ kind: "tribute" })], [5, 5, 10], "a demanded tribute keeps its ten");
  g.player = "PER"; settlePromises(g, [], "2027-11-01", geo);
  const pr = g.promises.find((x) => x.kind === "pay");
  assert.equal(pr.due, "2032-11-01", "Promises says five years, as the peace did");
  const lines = settlePacts(g, [], "2032-11-01", { ...geo, might: (c) => ({ ...MIGHT, CHL: 2 })[c] });
  assert.ok(!g.pacts.some((x) => x.kind === "tribute"), "it ends after five years");
  assert.deepEqual(lines, [], "not the player's: no line");
  settlePromises(g, [], "2032-11-01", geo);
  assert.equal(g.promises.find((x) => x.id === pr.id).status, "kept");
});

test("a rules-14 save: a tribute made at a peace (its day the truce's) gets its five years, its promise too; a demanded one keeps ten", () => {
  const isProvince = (id) => !!P[id], isCountry = (c) => !!NAMES[c];
  const g = game("s1", { rules: 14, truce: { "BRA|CHL": "2027-11-01" }, pacts: [{ kind: "tribute", a: "BRA", b: "CHL", since: "2027-11-01" }, { kind: "tribute", a: "CHL", b: "ARG", since: "2027-05-01" }],
    promises: [{ id: "p1", status: "open", kind: "pay", from: "CHL", to: "BRA", since: "2027-11-01", due: "2037-11-01", source: "tribute", key: "tribute|BRA|CHL|2027-11-01" }], promiseN: 1 });
  const s = checkSave(JSON.parse(JSON.stringify(g)), isProvince, isCountry);
  assert.deepEqual(s.pacts.map((p) => p.years), [5, undefined]);
  assert.equal(s.promises[0].due, "2032-11-01");
  assert.equal(s.rules, 15);
  const again = checkSave(JSON.parse(JSON.stringify(s)), isProvince, isCountry);
  assert.deepEqual(again.pacts, s.pacts, "a rules-15 save is left as it is");
});

test("a save keeps g.lately, the cards the player's other games showed lately, through checkSave and keepMore", () => {
  const isProvince = (id) => !!P[id], isCountry = (c) => !!NAMES[c];
  const g = game("l1", { rules: 14, lately: ["harvest", "nonsense", "flood", 3, "harvest"] });
  const s = keepMore(checkSave(JSON.parse(JSON.stringify(g)), isProvince, isCountry), isProvince, isCountry);
  assert.deepEqual(s.lately, ["harvest", "flood"]);
  assert.ok(s.lately.length <= EVENT.lately);
  const none = keepMore(checkSave(JSON.parse(JSON.stringify(game("l2"))), isProvince, isCountry), isProvince, isCountry);
  assert.equal(none.lately, undefined, "a game with none has none");
});
