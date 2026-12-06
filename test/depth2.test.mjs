// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo with no AI, second depth pass (rules version 8): a deck of over a hundred cards told in several ways,
// storylines of linked cards over several turns (some reaching land by the rules in place), advisers who argue,
// actions in the player's own words read by rule, and an idle game that does not drift into revolt from cards.
import { test } from "node:test";
import assert from "node:assert/strict";
import { closeTurn, newWorldGame } from "../src/story/turn.js";
import { DECK, answerCard, cardOf, choicesOf, monthOf, textOf } from "../src/story/events.js";
import { cardDebate, cardViews, rulesCouncil } from "../src/story/lives.js";
import { POLICY, readTyped, takeTyped } from "../src/story/typed.js";
import { keepMore } from "../src/story/more.js";
import { checkSave, convertNote } from "../src/story/saves.js";
import { RULES } from "../src/story/check.js";
import { gaugeOf } from "../src/story/state.js";
import { seatsFor } from "../src/story/talk.js";

// the small world of depth.test.mjs: Peru beside Chile, Bolivia and Brazil, a trade treaty with Brazil
const P = { "PER-1": { name: "Tacna", country: "PER" }, "PER-2": { name: "Lima", country: "PER" }, "PER-3": { name: "Cusco", country: "PER" }, "CHL-1": { name: "Arica", country: "CHL" }, "CHL-2": { name: "Iquique", country: "CHL" }, "BOL-1": { name: "La Paz", country: "BOL" }, "BOL-2": { name: "Oruro", country: "BOL" }, "BRA-1": { name: "Acre", country: "BRA" }, "BRA-2": { name: "Manaus", country: "BRA" } };
const NB = { "PER-1": ["PER-2", "CHL-1", "BOL-1", "BRA-1"], "PER-2": ["PER-1", "PER-3"], "PER-3": ["PER-2"], "CHL-1": ["PER-1", "CHL-2", "BOL-1"], "CHL-2": ["CHL-1"], "BOL-1": ["PER-1", "CHL-1", "BRA-1", "BOL-2"], "BOL-2": ["BOL-1"], "BRA-1": ["PER-1", "BOL-1", "BRA-2"], "BRA-2": ["BRA-1"] };
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil" }, MIGHT = { PER: 3, CHL: 4, BOL: 2, BRA: 6 };
const known = (c) => !!NAMES[c], isProvince = (id) => !!P[id];
const geoOf = (g) => {
  const owner = (id) => g.owners[id] || P[id].country;
  return { name: (c) => NAMES[c] || c, place: (id) => P[id], find: (s) => (P[s] ? s : null), owner, neighbours: (id) => NB[id], across: () => [], coastal: () => false, all: Object.keys(P), home: (c) => `${c}-2`,
    holds: (c) => Object.keys(P).filter((id) => owner(id) === c).length, known, hasCoast: () => false, might: (c) => MIGHT[c] };
};
const game = (seed, extra = {}) => ({ ...newWorldGame("PER", "nation", seed), treaties: [{ pair: "BRA|PER", kind: "trade", since: "2026-12-01" }], ...extra });
const council = (g) => { g.council = { seats: rulesCouncil(g, seatsFor(g)), trusted: null, former: [] }; return g; };
const rules = (g, months = 3) => { const d = new Date(`${g.date}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + months); return { rules: true, moves: [], events: [], news: [], summary: "", dropped: [], stop: d.toISOString().slice(0, 10) }; };
const turn = (g) => closeTurn(g, rules(g), geoOf(g), g.actions || []);
const play = (g, n, answer = true) => { const out = []; for (let i = 0; i < n; i++) { if (answer && g.event) { const ch = choicesOf(g, geoOf(g)); answerCard(g, ch[(g.turn * 7) % ch.length].k); } out.push(turn(g)); } return out; };
const save = (g) => keepMore(checkSave(JSON.parse(JSON.stringify(g)), isProvince, known), isProvince, known);
const fxOf = (x) => [x.fx, x.win, x.lose].filter(Boolean);
// a card set before the player with every slot of this little world filled
const X = { me: "PER", rival: "CHL", ally: "BRA", prov: "PER-3", border: "PER-1", home: "PER-2", fig: "Ana Sol" };
const setCard = (g, id, x = {}) => { g.turn = Math.max(g.turn, 2); const names = Object.fromEntries(["person", "person2"].filter((s) => x[s]).map((s) => [s, g.council.seats[x[s]].name])); g.event = { id, turn: g.turn - 1, since: g.date, x: { ...X, ...x, names } }; };

test("rules version 8, and a game saved under 7 is told what changed", () => {
  assert.equal(RULES, 15);
  assert.match(convertNote({ turn: 9, rules: 7 }), /^This game was saved under rules version 7\..*own words.*into revolt. .*only the one passed over can be sent abroad.$/);
});

test("the deck: over a hundred cards, eighty and more drawn, each told three or more ways", () => {
  const drawn = DECK.filter((c) => !c.only);
  assert.ok(DECK.length >= 100, `${DECK.length} cards`);
  assert.ok(drawn.length >= 80, `${drawn.length} drawn`);
  for (const c of DECK) {
    assert.ok([].concat(c.text).length >= 3, `${c.id}: ${[].concat(c.text).length} texts`);
    for (const x of c.choices) if (!x.risk) assert.ok([].concat(x.said).length >= 2, `${c.id}: "${x.label}" has one telling`);
  }
  // the text a card opens with is drawn from the seed and kept: three openings give three texts
  const c = cardOf("harvest"), seen = new Set([0, 1, 2].map((v) => textOf(c, { v })));
  assert.equal(seen.size, 3);
  // a result is told three or more ways across games: its telling and a second sentence fitted to the state
  const results = new Set();
  for (let i = 0; i < 30; i++) {
    const g = council(game(`said-${i}`)); setCard(g, "harvest"); answerCard(g, 0);
    results.add(turn(g).receipt.find((r) => r.event?.how === "done").event.said);
  }
  assert.ok(results.size >= 3, [...results].join(" | "));
  for (const r of results) assert.match(r, /^[A-Z].*\.$/);
});

test("storylines: at least twelve, three to five linked cards each, the next card coming the months later it says", () => {
  const arcs = new Map();
  for (const c of DECK.filter((k) => k.arc)) arcs.set(c.arc, [...(arcs.get(c.arc) || []), c]);
  assert.ok(arcs.size >= 12, `${arcs.size} arcs`);
  for (const [arc, cards] of arcs) {
    assert.ok(cards.length >= 2 && cards.length <= 5, `${arc}: ${cards.length} cards`);
    assert.equal(cards.filter((c) => !c.only).length, 1, `${arc} begins with one drawn card`);
  }
  assert.ok([...arcs.values()].filter((c) => c.length >= 3).length >= 12, "twelve run to three cards or more");
  // the war loan's follow-up still comes at once; an arc's comes after its delay in months (story rules 12), with no draw
  const start = DECK.find((c) => c.arc && !c.only && c.choices.some((x) => x.fx?.then && x.fx.after >= 2 && !x.risk));
  assert.ok(start, "an arc with a delay of two turns or more");
  const k = start.choices.findIndex((x) => x.fx?.then && x.fx.after >= 2 && !x.risk), { then, after } = start.choices[k].fx;
  let done = null;
  for (let i = 0; i < 20 && !done; i++) {
    const g = council(game(`arc-${i}`)); setCard(g, start.id, { person: start.seat || "home", person2: "foreign" });
    if (!choicesOf(g, geoOf(g)).some((x) => x.k === k)) continue;
    answerCard(g, k); const t0 = g.turn; turn(g);
    assert.equal(g.follow?.id, then); assert.equal(g.follow.at, t0 + after); assert.equal(g.follow.due, monthOf(g.date) + after); const due = g.follow.due;
    for (let n = 0; n < after + 1 && g.event?.id !== then; n++) { g.event = null; turn(g); }
    if (g.event?.id === then) done = { g, t0, due };
  }
  assert.ok(done, `${start.id} led on to ${then}`);
  // three-month turns: a delay of two months is met at the end of the next turn, the first to reach its month
  assert.equal(done.g.event.turn, done.t0 + 1, "it opened on the first turn that reached its month");
  const at = monthOf(done.g.event.since);
  assert.ok(at >= done.due && at - 3 < done.due, "in the turn that reached the month it was due, and no later");
  assert.equal(done.g.follow, undefined);
});

test("storylines reach land by the rules in place: a demand, a border incident, a push on a rival, an order of war", () => {
  const find = (key) => { for (const c of DECK) for (const [k, x] of c.choices.entries()) if (!x.risk && x.fx[key]) return [c, k]; return null; };
  const effects = new Set(DECK.flatMap((c) => c.choices.flatMap((x) => fxOf(x).flatMap((f) => Object.keys(f)))));
  for (const k of ["demand", "incident", "hit", "war"]) assert.ok(effects.has(k), k);
  const run = (key) => { const [c, k] = find(key), g = council(game(`land-${key}`)); setCard(g, c.id, { person: c.seat || "home", person2: "foreign" }); assert.equal(answerCard(g, k), "", `${c.id} offers ${k}`); return { g, e: turn(g), c }; };
  { const { g, e } = run("demand"); assert.equal(g.crisis?.a, "CHL"); assert.equal(g.crisis.id, "PER-1"); assert.match(e.receipt.map((r) => r.text).join(" / "), /Chile demands Tacna/); }
  { const { g } = run("incident"); assert.equal(g.incident?.from, "CHL"); }
  { const { g, e } = run("hit"); assert.ok(e.receipt.some((r) => (r.gauge || []).some((p) => p[0] === "CHL")) || g.gauge.CHL, "a push on Chile's gauges"); }
  { const { g } = run("war"); assert.deepEqual(g.orders.map((o) => [o.verb, o.target]), [["WAR", "CHL"]]); assert.deepEqual(g.actions, ["Declare war on Chile."]); assert.equal(g.queue, undefined); }
});

test("advisers speak in two or three sentences, in their own voice, and answer each other on the card", () => {
  let shown = null;
  for (let i = 0; i < 20 && !shown; i++) {
    const g = council(game(`voice-${i}`)); setCard(g, "strike"); g.event.turn = g.turn;
    const q = cardDebate(g, geoOf(g)); if (q.length) shown = { g, q };
  }
  assert.ok(shown, "on some seed the council is divided");
  const { g, q } = shown, views = cardViews(g, geoOf(g));
  for (const v of views) assert.ok(v.text.split(/(?<=\.) /).length >= 2, v.text);
  for (const d of q) { assert.notEqual(views.find((v) => v.seat === d.seat).k, views.find((v) => v.seat === d.to).k, "they back different choices"); assert.match(d.text, /^[A-Z].*[.]$/); assert.ok(d.text.includes(d.toName)); }
  assert.deepEqual(cardDebate(g, geoOf(g)), q, "the same every time");
});

test("actions in the player's own words: the card, an order, a policy, or a plain no", () => {
  const g = council(game("typed-1", { wars: [{ pair: "BOL|PER", since: "2026-12-01", by: "BOL" }] })), G = geoOf(g);
  setCard(g, "harvest"); g.event.turn = g.turn;
  let r = takeTyped(g, G, "Open the granaries to the hungry.");
  assert.equal(r.kind, "card"); assert.equal(g.event.pick, 0); assert.match(r.said, /^Understood as your answer to "A failed harvest in Cusco": Open the state granaries\.$/);
  assert.equal(readTyped(g, G, "Choose option 2").k, 1);
  r = takeTyped(g, G, "Declare war on Chile!");
  assert.equal(r.kind, "order"); assert.match(r.said, /^Understood as the order: Declare war on Chile\.$/);
  assert.deepEqual(g.orders.at(-1), { text: "Declare war on Chile.", verb: "WAR", target: "CHL", detail: "" });
  assert.ok(g.actions.includes("Declare war on Chile."));
  assert.equal(readTyped(g, G, "Seek peace with Bolivia").order.verb, "PEACE");
  assert.equal(readTyped(g, G, "make peace").order.target, "BOL", "the only enemy");
  assert.deepEqual([readTyped(g, G, "Offer Brazil an alliance").order.verb, readTyped(g, G, "Offer Brazil an alliance").order.detail], ["TREATY", "alliance"]);
  assert.equal(readTyped(g, G, "Sign a non-aggression pact with Chile").order.verb, "PACT");
  assert.deepEqual(readTyped(g, G, "Attack La Paz").order, { text: "Attack La Paz (BOL-1), steady.", verb: "ATTACK", target: "BOL-1", seat: "", approach: "steady" });
  assert.match(readTyped(g, G, "Attack Oruro").said, /^Understood as an order, but the rules cannot give it: /, "too far from our land");
  assert.match(readTyped(g, G, "Make peace with Chile").said, /cannot give it: you are not at war with Chile/);
  g.event = null;
  r = takeTyped(g, G, "Raise taxes on luxury goods");
  assert.equal(r.kind, "policy"); assert.match(r.said, /^Understood as a policy: raise taxes\. When the turn ends: treasury \+1, stability -1\.$/);
  assert.match(readTyped(g, G, "Build new schools").said, /one is already set this turn/);
  const e = turn(g), line = e.receipt.find((x) => x.fact?.[0] === "policy");
  assert.match(line.text, /^Peru: taxes are raised; treasury \+1, stability -1$/);
  assert.equal(g.policies.raisetax, e.turn); assert.equal(g.policy, undefined);
  assert.match(readTyped(g, G, "Raise taxes again").said, new RegExp(`rests ${POLICY.rest} turns`));
  const before = JSON.stringify(g);
  r = takeTyped(g, G, "Paint the palace purple and sing.");
  assert.equal(r.kind, "none"); assert.match(r.said, /^Nothing in the rules matches that, so nothing is done\./);
  assert.equal(JSON.stringify(g), before, "nothing changed");
  assert.equal(readTyped({ ...game("cit"), mode: "citizen" }, G, "Declare war on Chile").kind, "none");
});

test("the same seed plays the same game, typed words and storylines included; a save reopens to it", () => {
  const run = (g) => { const out = []; for (let i = 0; i < 24; i++) { if (i === 3) takeTyped(g, geoOf(g), "Spend on hospitals"); if (g.event) { const ch = choicesOf(g, geoOf(g)); answerCard(g, ch[(g.turn * 5) % ch.length].k); } out.push(turn(g).receipt.map((r) => r.text)); } return out; };
  const a = council(game("same-1")), b = council(game("same-1"));
  assert.deepEqual(run(a), run(b));
  assert.deepEqual(a.cards, b.cards);
  // a save taken with a storyline waiting, a policy set and a card open, played on: the same as the game in hand
  let g = null;
  for (let i = 0; i < 40 && !g; i++) { const h = council(game(`keep2-${i}`)); for (let t = 0; t < 30 && !(h.follow?.at > h.turn); t++) play(h, 1); if (h.follow?.at > h.turn) g = h; }
  assert.ok(g, "a storyline waits on some seed");
  takeTyped(g, geoOf(g), "Cut taxes for farmers");
  const back = save(g);
  assert.deepEqual(back.follow, g.follow); assert.deepEqual(back.policy, g.policy); assert.deepEqual(back.event, g.event);
  if (g.event) assert.equal(back.event.v, g.event.v);
  const x = []; const y = [];
  for (let i = 0; i < 6; i++) { x.push(turn(g).receipt.map((r) => r.text)); y.push(turn(back).receipt.map((r) => r.text)); }
  assert.deepEqual(y, x);
});

test("an old save (rules version 7: no text drawn, no delay, no policy) opens and plays on by the new rules", () => {
  const g = council(game("old7-1")); play(g, 4);
  const old = JSON.parse(JSON.stringify(g));
  old.rules = 7; delete old.policies; delete old.policy; delete old.typed; delete old.queue;
  if (old.event) delete old.event.v;
  old.follow = { id: "loandue", x: { me: "PER", home: "PER-2" } }; // a follow-up from rules 7: no day set, so it comes at once
  assert.match(convertNote(old), /rules version 7/);
  const back = save(old);
  assert.equal(back.rules, 15);
  assert.equal(back.follow.at, undefined);
  if (back.event) assert.match(textOf(cardOf(back.event.id), back.event), /\./, "a card opened under 7 reads its first text");
  back.event = null;
  const e = turn(back);
  assert.equal(back.event?.id, "loandue", e.receipt.map((r) => r.text).join(" / "));
  play(back, 6);
});

test("an idle game, fifty turns on eight seeds: cards never push the country into revolt", () => {
  const avg = (deck) => {
    let revolt = 0, s = 0, low = 0, n = 0;
    for (let i = 0; i < 8; i++) {
      const g = council(game(`idle-${i}`, { deck }));
      for (let t = 0; t < 50; t++) {
        const e = turn(g);
        // an unanswered card's push never takes a gauge below its second step
        for (const r of e.receipt.filter((x) => x.event?.how === "done" && /left unanswered/.test(x.text))) for (const p of r.gauge || []) if (p[2] < 0) assert.equal(p[5], 1, r.text);
        const v = gaugeOf(g, "PER", "s"); s += v; n++; if (!v) revolt++; if (v <= 1) low++;
      }
    }
    return { revolt, s: s / n, low };
  };
  const on = avg(true), off = avg(false);
  assert.equal(on.revolt, 0, `turns in revolt with cards: ${on.revolt}`);
  assert.ok(on.s >= off.s - 0.25, `stability on average ${on.s.toFixed(2)} with cards, ${off.s.toFixed(2)} without`);
});
