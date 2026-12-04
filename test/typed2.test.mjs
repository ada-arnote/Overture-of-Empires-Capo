// SPDX-License-Identifier: AGPL-3.0-or-later
// The typed reader's wider tables (story rules 8, text only): more words for the same choices, a "not" that is
// heard, answers to what presses on the player, other names for countries, and still a plain no for the rest.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newWorldGame } from "../src/story/turn.js";
import { rulesCouncil } from "../src/story/lives.js";
import { readTyped, takeTyped } from "../src/story/typed.js";
import { seatsFor } from "../src/story/talk.js";

// the small world of the depth tests: Peru beside Chile, Bolivia and Brazil
const P = { "PER-1": { name: "Tacna", country: "PER" }, "PER-2": { name: "Lima", country: "PER" }, "PER-3": { name: "Cusco", country: "PER" }, "CHL-1": { name: "Arica", country: "CHL" }, "CHL-2": { name: "Iquique", country: "CHL" }, "BOL-1": { name: "La Paz", country: "BOL" }, "BOL-2": { name: "Oruro", country: "BOL" }, "BRA-1": { name: "Acre", country: "BRA" } };
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil" };
const G = { name: (c) => NAMES[c] || c, place: (id) => P[id], owner: (id) => P[id].country, all: Object.keys(P), neighbours: () => [], home: (c) => `${c}-2`, holds: () => 2, known: (c) => !!NAMES[c], might: () => 3 };
const X = { me: "PER", rival: "CHL", ally: "BRA", foe: "BOL", prov: "PER-3", border: "PER-1", home: "PER-2", fig: "Ana Sol" };
const game = (seed, extra = {}) => {
  const g = { ...newWorldGame("PER", "nation", seed), treaties: [{ pair: "BRA|PER", kind: "trade", since: "2026-12-01" }], ...extra };
  g.council = { seats: rulesCouncil(g, seatsFor(g)), trusted: null, former: [] };
  return g;
};
const card = (g, id) => { g.turn = 3; g.event = { id, turn: 2, since: g.date, x: { ...X, person: "home", person2: "foreign" } }; return g; };
// the short label of the choice read (the line itself quotes its full words, rules version 9)
const pick = (g, t) => { const r = readTyped(g, G, t); return r.kind === "card" ? r.label : r.kind; };

test("more words for the same choices, phrases read whole, and the choice left alone when nothing else fits", () => {
  const g = game("t2-words");
  card(g, "census");
  assert.equal(pick(g, "keep the old seats"), "Leave the seats as they are");
  assert.equal(pick(g, "Redistrict the assembly"), "Redraw the seats");
  card(g, "bank");
  assert.equal(pick(g, "let the bank go under"), "Let it fall");
  assert.equal(pick(g, "rescue the savers"), "Bail it out");
  card(g, "strike");
  assert.equal(pick(g, "give the dockers a raise"), "Meet their pay");
  card(g, "harvest");
  assert.equal(pick(g, "do nothing"), "Let prices find their level");
  assert.equal(pick(g, "buy wheat from the Brazilians"), "Buy grain from Brazil");
  card(g, "favour");
  assert.equal(pick(g, "Send our engineers to help Brazil build the port"), "Lend them");
});

test("a 'not' is heard: the refusal, or a question back, never the choice it denies", () => {
  const g = game("t2-not");
  card(g, "favour");
  assert.equal(pick(g, "Tell Brazil we cannot help"), "Refuse politely");
  card(g, "strike");
  const r = readTyped(g, G, "we cannot pay the dockers more");
  assert.equal(r.kind, "none");
  assert.match(r.said, /"Break the dock strike" or "Wait out the striking dockers"/);
});

test("answers to what presses: a demand, an incident, an offer, a call to arms, unrest at home", () => {
  const g = game("t2-press", { crisis: { a: "CHL", b: "PER", id: "PER-1", since: "2026-12-01", due: "2027-03-01", by: "rules" }, incident: { from: "CHL", id: "PER-1", since: "2026-12-01" },
    offers: [{ from: "BRA", kind: "defence", date: "2026-12-01" }], call: { from: "BRA", on: "BOL" }, unrest: { PER: { id: "PER-3", who: "a popular preacher", since: "2026-12-01" } } });
  assert.match(takeTyped(g, G, "Yield Tacna to the Chileans").said, /demand of Chile for Tacna: yield it/);
  assert.equal(g.crisis.answer, "yield");
  takeTyped(g, G, "We will never give up Tacna");
  assert.equal(g.crisis.answer, undefined);
  takeTyped(g, G, "Protest the border incident");
  assert.equal(g.incident.answer, "protest");
  assert.match(takeTyped(g, G, "Accept the Brazilian offer").said, /offer of a defence treaty from Brazil: accept it/);
  assert.ok(g.orders.some((o) => o.verb === "TREATY" && o.target === "BRA" && o.detail === "defence"));
  takeTyped(g, G, "Stay out of Brazil's war");
  assert.ok(!g.orders.some((o) => o.verb === "WAR"));
  takeTyped(g, G, "Meet the preacher's demands");
  assert.ok(g.plans.some((p) => p.kind === "terms") && g.actions.includes("Meet the terms of a popular preacher."));
});

test("other names for countries, accents folded, a question is not an order, and nonsense stays a plain no", () => {
  const g = game("t2-names");
  assert.equal(readTyped(g, G, "Propose a trade deal with the Chileans").order.target, "CHL");
  assert.equal(readTyped(g, G, "Make a defensive pact with Brazil").order.detail, "defence");
  assert.match(readTyped(g, G, "Offer Brazil a trade treaty").said, /you already have a trade treaty with Brazil/);
  assert.equal(readTyped(g, G, "Attack Aríca").kind, "order");
  const before = JSON.stringify(g);
  for (const t of ["Should we raise taxes?", "Ask the council about the army", "write a poem about the sea", "hello there"]) assert.equal(readTyped(g, G, t).kind, "none", t);
  assert.match(readTyped(g, G, "Should we raise taxes?").said, /^That reads as a question/);
  assert.equal(readTyped(g, G, "Tax the rich").id, "raisetax");
  assert.equal(readTyped(g, G, "tighten our belts").id, "austerity");
  assert.equal(JSON.stringify(g), before, "reading changes nothing");
});
