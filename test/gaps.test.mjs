// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo with no AI, the last gaps (story rules version 9): every choice quoted in full words, places named as places,
// up to three orders in one typed line, papers that judge an earlier answer by how it turned out, the succession's
// loser sent abroad, the Treasurer handed the rumours on the exchange, and a game saved under 8 that opens.
import { test } from "node:test";
import assert from "node:assert/strict";
import { closeTurn, newWorldGame } from "../src/story/turn.js";
import { DECK, answerCard, canChoose, cardOf, choicesOf, drawCard, fillCard, fullOf } from "../src/story/events.js";
import { cardViews, rulesCouncil } from "../src/story/lives.js";
import { readTyped, takeTyped } from "../src/story/typed.js";
import { frontPage, noteOutcome } from "../src/story/front.js";
import { keepMore } from "../src/story/more.js";
import { checkSave, convertNote } from "../src/story/saves.js";
import { RULES } from "../src/story/check.js";
import { placeName, townName } from "../src/story/names.js";
import { seatsFor } from "../src/story/talk.js";

const P = { "PER-1": { name: "Tacna", country: "PER" }, "PER-2": { name: "Lima", country: "PER" }, "PER-3": { name: "Cusco", country: "PER" }, "CHL-1": { name: "Arica", country: "CHL" }, "CHL-2": { name: "Iquique", country: "CHL" }, "BOL-1": { name: "La Paz", country: "BOL" }, "BOL-2": { name: "Oruro", country: "BOL" }, "BRA-1": { name: "Acre", country: "BRA" }, "BRA-2": { name: "Manaus", country: "BRA" } };
const NB = { "PER-1": ["PER-2", "CHL-1", "BOL-1", "BRA-1"], "PER-2": ["PER-1", "PER-3"], "PER-3": ["PER-2"], "CHL-1": ["PER-1", "CHL-2", "BOL-1"], "CHL-2": ["CHL-1"], "BOL-1": ["PER-1", "CHL-1", "BRA-1", "BOL-2"], "BOL-2": ["BOL-1"], "BRA-1": ["PER-1", "BOL-1", "BRA-2"], "BRA-2": ["BRA-1"] };
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil" }, MIGHT = { PER: 3, CHL: 4, BOL: 2, BRA: 6 };
const known = (c) => !!NAMES[c], isProvince = (id) => !!P[id];
const geoOf = (g, more = {}) => {
  const owner = (id) => g.owners[id] || P[id].country;
  return { name: (c) => NAMES[c] || c, place: (id) => P[id], find: (s) => (P[s] ? s : null), owner, neighbours: (id) => NB[id], across: () => [], coastal: () => false, all: Object.keys(P), home: (c) => `${c}-2`,
    holds: (c) => Object.keys(P).filter((id) => owner(id) === c).length, known, hasCoast: () => false, might: (c) => MIGHT[c], ...more };
};
const game = (seed, extra = {}) => ({ ...newWorldGame("PER", "nation", seed), treaties: [{ pair: "BRA|PER", kind: "trade", since: "2026-12-01" }], ...extra });
const council = (g) => { g.council = { seats: rulesCouncil(g, seatsFor(g)), trusted: null, former: [] }; return g; };
const rules = (g) => { const d = new Date(`${g.date}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 3); return { rules: true, moves: [], events: [], news: [], summary: "", dropped: [], stop: d.toISOString().slice(0, 10) }; };
const turn = (g) => closeTurn(g, rules(g), geoOf(g), g.actions || []);
const save = (g) => keepMore(checkSave(JSON.parse(JSON.stringify(g)), isProvince, known), isProvince, known);
const X = { me: "PER", rival: "CHL", ally: "BRA", foe: "BOL", prov: "PER-3", border: "PER-1", home: "PER-2", fig: "Ana Sol" };
const setCard = (g, id, x = {}) => { g.turn = Math.max(g.turn, 2); const names = Object.fromEntries(["person", "person2"].filter((s) => x[s]).map((s) => [s, g.council.seats[x[s]].name])); g.event = { id, turn: g.turn - 1, since: g.date, x: { ...X, ...x, names } }; };
const BARE = /^(lend|refuse|decline|grant|host|forbid|negotiate|build|pass|abolish|halve|keep|store|sell|shelve|ignore|stand firm|make do|move on|strike first|do nothing)\b(?: (it|them|him|her|one|politely|firmly))?$/i;

test("rules version 9, and a game saved under 8 opens, is told what changed, and plays on", () => {
  assert.equal(RULES, 13);
  assert.match(convertNote({ rules: 8 }), /^This game was saved under rules version 8\. It has been brought up to date: its past turns keep the results they had\. .*quoted in full words.*worked or backfired.*three orders.*treasurer.*sent abroad\.$/);
  const g = council(game("gap-old8")); for (let i = 0; i < 4; i++) { if (g.event) answerCard(g, choicesOf(g, geoOf(g))[0].k); turn(g); }
  const old = JSON.parse(JSON.stringify(g)); old.rules = 8;
  for (const t of old.log) for (const r of t.receipt) if (r.event) { delete r.event.was; delete r.event.fx; } // version 8 kept neither
  const back = save(old);
  assert.equal(back.rules, 13);
  for (let i = 0; i < 4; i++) { const e = turn(back); frontPage(back, e, geoOf(back)); } // an old answer is never judged, and nothing breaks
  assert.ok(back.log.slice(-4).every((t) => !t.after || t.after.turn > 4));
});

test("every choice has full words that name what it acts on, and they ask for no slot the card leaves empty", () => {
  let fulls = 0;
  for (const c of DECK) c.choices.forEach((y, k) => {
    const words = y.full || y.label;
    if (y.full) fulls++;
    assert.doesNotMatch(words, BARE, `${c.id} ${k}: "${words}" names nothing`);
    assert.ok(words.split(" ").length >= 3 || /\{\w+\}/.test(words), `${c.id} ${k}: "${words}" is too short to stand alone`);
    assert.doesNotMatch(words, /\b(it|them|him)$/i, `${c.id} ${k}: "${words}" ends on a pronoun`);
    assert.match(words, /^[{A-Z]/);
  });
  assert.ok(fulls >= 134, `${fulls} full forms`);
  // the full words fall back to the label when a slot they name is empty
  const c = cardOf("mediator");
  assert.equal(fullOf(c, 1, { ...X }), "Decline {ally}'s offer to mediate");
  assert.equal(fullOf(c, 1, { ...X, ally: "" }), "Decline with thanks");
});

test("the full words are what the receipt, the paper, the council and the typed reader quote; the button keeps its label", () => {
  const g = council(game("gap-quote"));
  setCard(g, "favour", { person: "foreign" });
  const ch = choicesOf(g, geoOf(g));
  assert.equal(ch[0].label, "Lend them");
  assert.equal(ch[0].full, "Lend Brazil engineers and money for its port");
  assert.ok(cardViews(g, geoOf(g)).some((v) => /Lend Brazil engineers|Refuse Brazil's request/i.test(v.text)));
  const r = readTyped(g, geoOf(g), "send our engineers to help Brazil build the port");
  assert.equal(r.kind, "card");
  assert.match(r.said, /: Lend Brazil engineers and money for its port\.$/);
  answerCard(g, 0);
  const e = turn(g), line = e.receipt.find((x) => x.event?.how === "done");
  assert.match(line.text, /chose lend Brazil engineers and money for its port;/, "names keep their capitals");
  assert.deepEqual(line.fact.slice(2), ["the partner's favour", "lend Brazil engineers and money for its port"]);
  const f = frontPage(g, e, geoOf(g));
  if (/the partner's favour/.test(f.editorial.text)) assert.match(f.editorial.text, /“Lend Brazil engineers and money for its port”/);
});

test("places read as places: adjectives become the land's name or a region, and a heartland with no town takes the capital", () => {
  assert.equal(placeName("Pomeranian"), "Pomerania");
  assert.equal(placeName("Subcarpathian"), "the Subcarpathian region");
  assert.equal(placeName("Kuyavian-Pomeranian"), "Kuyavia and Pomerania");
  assert.equal(placeName("Plzeňský"), "the Plzeň region");
  assert.equal(placeName("Zadarska"), "the Zadarska region");
  for (const n of ["Lima", "Gelderland", "Alaska", "Kentucky", "Fujian", "Masovian Plain"]) assert.equal(placeName(n), n === "Masovian Plain" ? n : n);
  const g = council(game("gap-place")), adj = { ...P, "PER-3": { name: "Subcarpathian", country: "PER" }, "PER-2": { name: "Gelderland", country: "PER" } };
  const plain = geoOf(g, { place: (id) => adj[id] }), towns = geoOf(g, { place: (id) => adj[id], town: () => "", capital: (c) => (c === "PER" ? "Lima" : "") });
  assert.equal(fillCard("Floods in {prov}. {prov} is under water. Fog lies on the river at {home}.", X, plain, g), "Floods in the Subcarpathian region. The Subcarpathian region is under water. Fog lies on the river at Gelderland.");
  assert.equal(fillCard("Fog lies on the river at {home}.", X, towns, g), "Fog lies on the river at Lima.");
  assert.equal(townName(towns, "PER-3", "PER"), "the Subcarpathian region", "only the heartland borrows the capital");
  assert.equal(townName(geoOf(g, { town: (id) => (id === "PER-2" ? "Callao" : "") }), "PER-2", "PER"), "Callao", "a town of its own comes first");
});

test("one typed line may hold up to three orders, each confirmed; 'and' splits only where both sides are orders", () => {
  const g = council(game("gap-many"));
  let r = takeTyped(g, geoOf(g), "Cut taxes and propose a trade treaty to Chile");
  assert.equal(r.kind, "many");
  assert.match(r.said, /^Understood as a policy: cut taxes\. .* Understood as the order: Propose a trade treaty to Chile \(CHL\)\.$/);
  assert.ok(g.policy?.id === "cuttax" && g.orders.some((o) => o.verb === "TREATY" && o.target === "CHL"));
  const h = council(game("gap-many2"));
  r = takeTyped(h, geoOf(h), "Declare war on Bolivia. Offer Brazil an alliance; then spend on hospitals and propose a pact to Chile");
  assert.equal((r.said.match(/Understood as/g) || []).length, 3);
  assert.match(r.said, /At most 3 orders are read from one line, so the rest was left: "propose a pact to Chile"\.$/);
  // "schools and hospitals" is one policy; "peace with Bolivia and Chile" one order; nonsense stays one plain no
  const k = council(game("gap-one", { wars: [{ pair: "BOL|PER", since: "2026-12-01" }] }));
  assert.equal(takeTyped(k, geoOf(k), "Spend on schools and hospitals").kind, "policy");
  assert.equal(readTyped(k, geoOf(k), "Make peace with Bolivia and Chile").order.target, "BOL");
  assert.equal(takeTyped(k, geoOf(k), "Make peace with Bolivia and Chile").kind, "order");
  assert.equal(takeTyped(k, geoOf(k), "Paint the palace purple and sing").kind, "none");
  // two answers to the same card in one line are read together, never as two answers
  setCard(k, "fam-3", { person: "home" });
  r = takeTyped(k, geoOf(k), "Send both food and soldiers");
  assert.notEqual(r.kind, "many");
});

test("the paper judges an earlier answer by how it turned out, once, and says the same whenever it is read", () => {
  const g = council(game("gap-after")), was = { s: 1, t: 2, m: 2, rel: {} };
  const ev = { how: "done", id: "bank", k: 0, band: "", x: { me: "PER", home: "PER-2" }, said: "", was, fx: { t: -1, s: 1 } };
  // before: the player's gauges kept on the turn two before the answer (rules version 10), for the trend it came into
  // turns of a month each: turn n runs from month n - 1 to month n (the window is counted in months, JUDGE)
  const d = (n) => `2027-${String(n + 1).padStart(2, "0")}-01`;
  const judge = (s, band = "", before = null) => { const h = JSON.parse(JSON.stringify(g)); h.turn = 5; h.gauge = { PER: { s: [s, h.date], t: [2, h.date], m: [2, h.date] } }; h.log = [...(before ? [{ turn: 1, from: d(0), to: d(1), receipt: [], gs: before }] : []), { turn: 3, from: d(2), to: d(3), receipt: [{ ok: true, event: { ...ev, band } }] }]; const e = { turn: 5, from: d(4), to: d(5), receipt: [], rules: 1 }; h.log.push(e); return [noteOutcome(h, e), e, h]; };
  assert.equal(judge(2)[0], "worked", "stability rose past what the answer pushed");
  assert.equal(judge(0)[0], "backfired");
  assert.equal(judge(1)[0], "backfired", "the push did not hold: stability is back where it was");
  // rules version 10: against the trend. Stability was falling a step a turn before the answer
  assert.equal(judge(1, "", [2, 2, 2])[0], "worked", "the slide stopped");
  assert.equal(judge(0, "", [2, 2, 2])[0], "backfired", "the slide went on, and the push was lost");
  assert.equal(judge(2, "", [1, 2, 2])[0], "worked", "flat before, higher now");
  assert.notEqual(judge(2, "", [0, 2, 2])[0], "worked", "it was rising anyway: no credit for that");
  assert.equal(judge(3, "", [0, 2, 2])[0], "worked", "it rose faster than it was rising");
  const at = { turn: 4, from: d(3), to: d(4), receipt: [] }, h4 = JSON.parse(JSON.stringify(g)); h4.log = [{ turn: 3, from: d(2), to: d(3), receipt: [{ ok: true, event: ev }] }, at];
  assert.equal(noteOutcome(h4, at), "", "not judged a month after: two to six months on");
  assert.deepEqual(at.gs, [2, 2, 2], "each turn keeps the player's gauges");
  assert.equal(judge(3, "failed")[0], "backfired", "a failed gamble backfired, whatever else moved");
  const [, e, h] = judge(0);
  assert.deepEqual(e.after, { turn: 3, id: "bank", k: 0, x: ev.x, v: "backfired" });
  const next = { turn: 6, from: d(5), to: d(6), receipt: [], rules: 1 }; h.log.push(next); h.turn = 6;
  assert.equal(noteOutcome(h, next), "", "an answer is judged once");
  const f = frontPage(h, e, geoOf(h));
  assert.match(f.editorial.text, /bail(?:ed)? out the failed bank|Bail out the failed bank/i);
  assert.match(f.editorial.text, /not gone as hoped|not borne fruit|backfired|as this paper warned|Look where it has left us|cost more than it brought|gone badly|warning/);
  assert.equal(frontPage(h, e, geoOf(h)).editorial.text, f.editorial.text);
  // in play: an answered card is judged by a later turn's paper, from the state then
  const p = council(game("gap-after-play"));
  let judged = null;
  for (let i = 0; i < 16 && !judged; i++) { if (p.event) answerCard(p, choicesOf(p, geoOf(p))[0].k); const t = turn(p); if (t.after) judged = t; }
  assert.ok(judged, "some later turn judged an answer");
  assert.ok(["worked", "backfired", "mixed"].includes(judged.after.v));
  assert.equal(save(p).log.find((t) => t.turn === judged.turn).after.v, judged.after.v, "the verdict is kept in the save");
});

test("the succession: only the one passed over is sent abroad; the rumours on the exchange go to the Treasurer", () => {
  const g = council(game("gap-heir")), c = cardOf("heir-3");
  assert.deepEqual([undefined, "person", "person2"].map((won) => [1, 3].filter((k) => canChoose(c, k, { ...X, person: "home", person2: "foreign", won }))), [[], [1], [3]]);
  // played through: naming {person} heir carries who won to the last card, and through a save
  setCard(g, "heir-1", { person: "home", person2: "foreign" });
  answerCard(g, 0);
  turn(g);
  assert.equal(g.follow?.x.won, "person");
  for (let i = 0; i < 8 && g.event?.id !== "heir-3"; i++) { if (g.event) answerCard(g, choicesOf(g, geoOf(g)).at(-1).k); turn(g); }
  if (g.event?.id === "heir-3") {
    const back = save(g), ch = choicesOf(back, geoOf(back));
    assert.ok(ch.some((x) => x.k === 1) && !ch.some((x) => x.k === 3));
    assert.match(ch.find((x) => x.k === 1).full, /who lost the succession, abroad as an ambassador$/);
  }
  // a card about the treasury reaches the Treasurer even while someone else at court schemes
  for (let i = 0; i < 400; i++) {
    const h = council(game(`gap-pan-${i}`)); h.turn = 4; h.cards = [[ "x", 0 ]];
    for (const [k, m] of Object.entries(h.council.seats)) if (m && k !== "treasury") { m.favour = -2; break; }
    h.gauge = { PER: { t: [1, h.date], s: [2, h.date], m: [2, h.date] } };
    const got = drawCard(h, geoOf(h));
    if (got?.card.id === "pan-1") { assert.equal(got.x.person, "treasury"); return; }
  }
  assert.fail("no seed drew the rumours on the exchange");
});
