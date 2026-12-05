// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo phase 2 wired together: the sheets read story rules 13's own forced peace and cap, the map reads held land as the
// rules keep it, a peace's ceded land counts as land won or lost, a scenario's voice reaches the game, and someone the
// rules invent is marked so.
import test from "node:test";
import assert from "node:assert/strict";
import { peaceTable, rules13From } from "../site/caposheets.js";
import { heldOf } from "../src/map/warmap.js";
import { settleAmbition } from "../src/story/ambitions.js";
import { factWords, factsOf } from "../src/story/chronicle.js";
import { remember } from "../src/story/events.js";
import { newWorldGame } from "../src/story/turn.js";

const name = (c) => ({ POL: "Poland", RUS: "Russia" })[c] || c;
const game = () => ({ date: "2027-05-01", player: "POL", mode: "nation", wars: [{ pair: "POL|RUS", since: "2027-01-01" }] });
const lane = (seen = {}) => ({
  frontsOf: () => [], placeWeight: () => ({ weight: 4, used: 0, fronts: [] }),
  heldList: (g, c) => { seen.held = c; return [{ id: "RUS-1", by: "POL", of: "RUS", since: "2027-02-01" }, { id: "RUS-2", by: "POL", of: "RUS", since: "2027-03-01" }]; },
  warScore: () => ({ score: 30, parts: [] }),
  termList: () => [{ k: "white", price: 0 }, { k: "keep", id: "RUS-1", of: "RUS", price: 2 }, { k: "keep", id: "RUS-2", of: "RUS", price: 2 }],
  termWords: (t) => t.k, termsText: (ts) => ts.filter((t) => t.k !== "white").map((t) => `${t.k}:${t.id}`).join(","),
  peaceAnswer: (g, from, to, x) => { seen.asked = x.terms.map((t) => t.id || t.k); return { ok: true, score: 5, need: 4, parts: [], why: "" }; },
  weariness: (g, c) => (c === "RUS" ? 6 : 2), ruleTerms: () => [],
  forcedPeace: () => ({ due: true, by: "POL", of: "RUS", terms: [{ k: "keep", id: "RUS-1" }], over: [{ k: "keep", id: "RUS-2" }], full: [], score: 30 }),
  capTerms: (g, geo, ts) => ({ terms: ts.filter((t) => t.id !== "RUS-2"), over: ts.filter((t) => t.id === "RUS-2") }),
  CAP_WORDS: "at most a third of its land may change hands at one peace",
  termLabel: (g, geo, t) => `era:${t.k}`,
});

test("the sheets read lane A's own forced peace, the cap and heldList(g, c)", () => {
  const seen = {}, R = rules13From(lane(seen)), geo = { name };
  const t = peaceTable(game(), geo, "POL", "RUS", ["keep:RUS-1", "keep:RUS-2"], R);
  assert.equal(seen.held, "POL", "heldList is asked by country, as fronts.js has it");
  assert.deepEqual(t.terms.map((x) => x.label), ["era:white", "era:keep", "era:keep"], "terms are worded in the game's era");
  assert.deepEqual(seen.asked, ["RUS-1"], "land past the cap is not asked");
  assert.deepEqual(t.capped, ["RUS-2"]);
  assert.ok(t.home.includes("RUS-2"), "and it goes home");
  assert.equal(t.cap, "at most a third of its land may change hands at one peace");
  assert.deepEqual(t.forced, { due: true, who: "RUS", ahead: "POL", keeps: ["RUS-1"], over: ["RUS-2"], terms: [{ k: "keep", id: "RUS-1" }], score: 30 });
});

test("the map reads held land as the rules keep it: { by, of, since, worth, map }", () => {
  assert.deepEqual([...heldOf({ held: { "RUS-1": { by: "POL", of: "RUS", since: "2027-02-01", worth: 2, map: "RUS" } } })], [["RUS-1", "POL"]]);
});

test("a peace's ceded land counts as land won or lost; land held in war does not", () => {
  const g = { player: "POL", date: "2027-05-01", turn: 3 }, geo = { holds: () => 9, name };
  settleAmbition(g, [{ fact: ["took", "POL", "RUS", 1], held: { id: "RUS-1", by: "POL", of: "RUS" } }, { fact: ["ceded", "RUS", "POL", 2], ceded: ["RUS-1", "RUS-2"] }, { fact: ["ceded", "POL", "RUS", 1] }], "2027-06-01", geo);
  assert.equal(g.tally.won, 2);
  assert.equal(g.tally.lost, 1);
  const f = factsOf([{ fact: ["ceded", "RUS", "POL", 2] }]);
  assert.equal(factWords(f, name), "Russia ceded 2 provinces to Poland by the peace");
});

test("a scenario's era voice is kept by the game, and a person the rules invent is marked made", () => {
  const g = newWorldGame("POL", "nation", "seed", { scenario: { id: "x", start: "0912-03-01", opening: "", voice: { tier: "old" } } });
  assert.deepEqual(g.voice, { tier: "old" });
  assert.equal(newWorldGame("POL", "nation", "seed").voice, undefined);
  const h = { turn: 2, people: [] };
  remember(h, { name: "Ana Ruiz", role: "governor", made: true });
  remember(h, { name: "Ben Ito", role: "envoy" });
  assert.deepEqual(h.people.map((p) => [p.name, !!p.made]), [["Ana Ruiz", true], ["Ben Ito", false]]);
});
