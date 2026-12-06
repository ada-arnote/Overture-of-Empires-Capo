// SPDX-License-Identifier: AGPL-3.0-or-later
// The beta-3 cold review's Capo findings, within story rules 15: a white peace proposed from the peace table is
// answered as a white peace, not taken as the enemy's offer (Capo 1); a typed build order is carried by the rules
// with no AI, as the card's is (Capo 2); a partner that joined at a call leaves the war when its partner's war ends
// (Capo 3); and a partner fights a war it joined only where its land, or a narrow sea, meets the enemy's (Capo 4).
import { test } from "node:test";
import assert from "node:assert/strict";
import { closeTurn, newWorldGame } from "../src/story/turn.js";
import { applyMoves, attackPlan } from "../src/story/worldrules.js";
import { makePeace } from "../src/story/terms.js";
import { plusMonths } from "../src/story/war.js";
import { checkSave } from "../src/story/saves.js";
import { contacts } from "../src/story/fronts.js";
import { canReach } from "../src/story/allies.js";
import { byRules, readTyped, takeTyped } from "../src/story/typed.js";
import { startGrowth } from "../src/story/state.js";

// the small map of capo13.test.mjs: Peru (the player), Chile, Bolivia, Brazil, Argentina; Argentina touches only Chile
const P = { "PER-1": "PER", "PER-2": "PER", "CHL-1": "CHL", "CHL-2": "CHL", "BOL-1": "BOL", "BRA-1": "BRA", "BRA-2": "BRA", "ARG-1": "ARG" };
const NB = { "PER-1": ["PER-2", "CHL-1", "BOL-1", "BRA-1"], "PER-2": ["PER-1"], "CHL-1": ["PER-1", "CHL-2", "BOL-1", "BRA-1"], "CHL-2": ["CHL-1", "ARG-1"], "BOL-1": ["PER-1", "CHL-1", "BRA-1"], "BRA-1": ["PER-1", "BOL-1", "BRA-2", "CHL-1"], "BRA-2": ["BRA-1"], "ARG-1": ["CHL-2"] };
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil", ARG: "Argentina" }, MIGHT = { PER: 3, CHL: 4, BOL: 2, BRA: 6, ARG: 4 };
// every province on the coast, and every country with one: Brazil (might 6) may cross open sea in its own wars
const geoOf = (g, might = MIGHT) => {
  const owner = (id) => g.owners[id] || P[id];
  return { name: (c) => NAMES[c] || c, place: (id) => ({ name: id, country: P[id] }), find: (s) => (P[s] ? s : Object.keys(P).find((id) => id.toLowerCase() === String(s).toLowerCase()) || null), owner, neighbours: (id) => NB[id], across: () => [], coastal: () => true, all: Object.keys(P),
    holds: (c) => Object.keys(P).filter((id) => owner(id) === c).length, known: (c) => !!NAMES[c], hasCoast: () => true, might: (c) => might[c], home: (c) => Object.keys(P).find((id) => P[id] === c), claimed: () => [] };
};
const game = (seed, extra = {}, me = "PER") => ({ ...newWorldGame(me, "nation", seed), ...structuredClone(extra) });
const mv = (country, verb, target, detail = "", action = 0) => ({ action, country, verb, target, detail });
const quiet = (g, months = 1) => ({ rules: true, moves: [], events: [], news: [], summary: "", dropped: [], stop: plusMonths(g.date, months) });
const war = (a, b, by = a, more = {}) => ({ pair: [a, b].sort().join("|"), since: "2026-12-01", by, ...more });

test("Capo 1: a white peace proposed while the enemy's offer stands is answered as a white peace, not taken as the offer", () => {
  // Chile holds Peru's PER-2 and has offered peace on its own terms (it keeps PER-2); Chile is weary enough to take a white peace
  const held = { "PER-2": { by: "CHL", of: "PER", since: "2026-06-01", worth: 2, map: "PER" } };
  const offer = { from: "CHL", kind: "peace", date: "2026-12-01", terms: [{ k: "keep", by: "CHL", of: "PER", id: "PER-2", price: 2 }] };
  const g = game("white-1", { wars: [{ ...war("CHL", "PER"), since: "2024-08-01", took: { CHL: 1 } }], held, offers: [offer] }), G = geoOf(g);
  applyMoves(g, [], G, []);
  // the peace table's "Propose a white peace instead": the detail says white, so it is a proposal, not an acceptance
  const r = applyMoves(g, [mv("PER", "PEACE", "CHL", "white", 1)], G, ["Propose peace to Chile (CHL): a white peace."]);
  assert.equal(r[0].ok, true, r[0].text);
  assert.match(r[0].text, /a white peace, which agrees/);
  assert.equal(g.owners["PER-2"], undefined, "PER-2 goes home to Peru: the offer's terms are not what was proposed");
  assert.equal(r[0].peace.how, "white");
  // accepting the offer (no detail) still takes it as made
  const h = game("white-2", { wars: [{ ...war("CHL", "PER"), since: "2024-08-01", took: { CHL: 1 } }], held, offers: [offer] }), H = geoOf(h);
  applyMoves(h, [], H, []);
  const a = applyMoves(h, [mv("PER", "PEACE", "CHL", "", 1)], H, ["Accept Chile's offer of peace."]);
  assert.match(a[0].text, /as offered: Chile keeps PER-2/);
  // refused, a white peace leaves the war on: never the offer in its place
  const k = game("white-3", { wars: [{ ...war("CHL", "PER"), since: "2026-10-01", took: { CHL: 1 } }], held, offers: [offer] }), K = geoOf(k);
  applyMoves(k, [], K, []);
  const no = applyMoves(k, [mv("PER", "PEACE", "CHL", "white", 1)], K, ["Propose peace to Chile (CHL): a white peace."]);
  assert.equal(no[0].ok, false);
  assert.match(no[0].text, /asks Chile for a white peace, which refuses .*; the war goes on/);
  assert.ok(k.wars.length === 1 && k.held["PER-2"]);
  // a save keeps the white peace order
  const s = checkSave(JSON.parse(JSON.stringify({ ...game("save-w"), orders: [{ text: "w", verb: "PEACE", target: "CHL", detail: "white" }] })), (id) => !!P[id], (c) => !!NAMES[c]);
  assert.equal(s.orders[0].detail, "white");
});

test("Capo 2: a typed build order is carried by the rules with no AI, as the card's order is", () => {
  const g = game("build-1"), G = geoOf(g);
  startGrowth(g, G);
  g.ledgers.PER.coin = 20;
  const said = readTyped(g, G, "Build works in PER-2").said;
  assert.match(said, /^Understood as: works in PER-2\. It begins when the turn ends/);
  takeTyped(g, G, "Build works in PER-2");
  // the page keeps an action the rules do not carry for a turn told by an AI: this one the rules carry
  assert.ok(byRules(g).has("Build works in PER-2"), "the typed build is one of the orders the rules carry");
  const e = closeTurn(g, quiet(g), G, g.actions);
  assert.ok(e.receipt.some((x) => /^Peru: begins works in PER-2/.test(x.text)), e.receipt.map((x) => x.text).join(" / "));
  assert.ok(g.ledgers.PER.running.some((p) => p.kind === "works" && p.id === "PER-2"), "the project runs");
});

test("Capo 3: a partner that joined at a call leaves the war when its partner's war ends in a peace", () => {
  // Peru declared on Chile; Brazil joined at Chile's call and holds PER-1; Chile and Peru make peace
  const held = { "PER-1": { by: "BRA", of: "PER", since: "2026-12-01", worth: 10, map: "PER" } };
  const g = game("join-1", { wars: [war("PER", "CHL"), war("BRA", "PER", "BRA", { join: "CHL", took: { BRA: 1 } })], held }), G = geoOf(g);
  applyMoves(g, [], G, []);
  const p = makePeace(g, G, "PER", "CHL", { how: "white" });
  assert.deepEqual(g.wars, [], "Brazil's war, joined at Chile's call, ends with Chile's");
  const line = p.lines.find((l) => l.fact?.[0] === "peace" && l.fact.includes("BRA"));
  assert.ok(line, p.lines.map((l) => l.text).join(" / "));
  assert.match(line.text, /Brazil joined the war at Chile's call, and with Chile at peace it leaves it/);
  assert.equal(line.peace.how, "joined");
  assert.equal(g.owners["PER-1"], "BRA", "the peace follows the war score, as a forced peace does: Brazil keeps what its score covers");
  assert.ok(g.truce[["BRA", "PER"].sort().join("|")], "a truce follows");
  // a war of its own is not ended by another's peace
  const h = game("join-2", { wars: [war("PER", "CHL"), war("BRA", "PER")] }), H = geoOf(h);
  makePeace(h, H, "PER", "CHL", { how: "white" });
  assert.deepEqual(h.wars.map((w) => w.pair), ["BRA|PER"]);
});

test("Capo 4: a partner fights a war it joined only where its land, or a narrow sea, meets the enemy's", () => {
  // Brazil (might 6, a coast) joined Chile's war on Argentina at Chile's call; Argentina touches only Chile
  const g = game("reach-1", { wars: [war("CHL", "ARG"), war("BRA", "ARG", "BRA", { join: "CHL" })] }, "PER"), G = geoOf(g);
  applyMoves(g, [], G, []);
  const a = attackPlan(g, G, "BRA", "ARG-1");
  assert.equal(a.ok, false, "no open sea for a partner's war");
  assert.match(a.why, /joined at Chile's call/);
  assert.equal(contacts(g, G, "BRA").has("ARG"), false, "no front by open sea in a war joined at a call");
  assert.equal(canReach(g, G, "BRA", "ARG"), false, "a call counts no way to reach Argentina");
  // in a war of its own Brazil still crosses the sea
  const h = game("reach-2", { wars: [war("BRA", "ARG")] }, "PER"), H = geoOf(h);
  applyMoves(h, [], H, []);
  assert.equal(attackPlan(h, H, "BRA", "ARG-1").way, "sea");
});
