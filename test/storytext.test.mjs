// SPDX-License-Identifier: AGPL-3.0-or-later
// Story text with no AI (plan 2.5, lane C): a councillor's quoted line follows the kind of choice they back, and the
// rule chat answers more topics (joining a war, troops, aid, a third country, praise, insults, apologies, aims, news).
import { test } from "node:test";
import assert from "node:assert/strict";
import { closeTurn, newWorldGame } from "../src/story/turn.js";
import { DECK, answerCard, choicesOf } from "../src/story/events.js";
import { JUDGE, noteOutcome } from "../src/story/front.js";
import { hash32 } from "../src/story/line.js";
import { KINDS, cardViews, kindOf, quotesFor, rulesAsk, rulesCouncil, voiceOf } from "../src/story/lives.js";
import { rulesChat, topicOf } from "../src/story/rulestalk.js";
import { seatsFor } from "../src/story/talk.js";
import { ERAS, outOfEra, sourcesFor, voiceFor } from "../src/story/voice.js";
import { papers } from "../src/story/beats.js";

const P = { "PER-1": { name: "Tacna", country: "PER" }, "PER-2": { name: "Lima", country: "PER" }, "PER-3": { name: "Cusco", country: "PER" }, "CHL-1": { name: "Arica", country: "CHL" }, "CHL-2": { name: "Iquique", country: "CHL" }, "BOL-1": { name: "La Paz", country: "BOL" }, "BOL-2": { name: "Oruro", country: "BOL" }, "BRA-1": { name: "Acre", country: "BRA" }, "BRA-2": { name: "Manaus", country: "BRA" } };
const NB = { "PER-1": ["PER-2", "CHL-1", "BOL-1", "BRA-1"], "PER-2": ["PER-1", "PER-3"], "PER-3": ["PER-2"], "CHL-1": ["PER-1", "CHL-2", "BOL-1"], "CHL-2": ["CHL-1"], "BOL-1": ["PER-1", "CHL-1", "BRA-1", "BOL-2"], "BOL-2": ["BOL-1"], "BRA-1": ["PER-1", "BOL-1", "BRA-2"], "BRA-2": ["BRA-1"] };
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil" }, MIGHT = { PER: 3, CHL: 4, BOL: 2, BRA: 6 };
const geoOf = (g) => {
  const owner = (id) => g.owners[id] || P[id].country;
  return { name: (c) => NAMES[c] || c, place: (id) => P[id], find: (s) => (P[s] ? s : null), owner, neighbours: (id) => NB[id], across: () => [], coastal: () => false, all: Object.keys(P), home: (c) => `${c}-2`,
    holds: (c) => Object.keys(P).filter((id) => owner(id) === c).length, known: (c) => !!NAMES[c], hasCoast: () => false, might: (c) => MIGHT[c] };
};
const game = (seed, extra = {}) => ({ ...newWorldGame("PER", "nation", seed), treaties: [{ pair: "BRA|PER", kind: "defence", since: "2026-12-01" }], ...extra });
const council = (g) => { g.council = { seats: rulesCouncil(g, seatsFor(g)), trusted: null, former: [] }; return g; };
const X = { me: "PER", rival: "CHL", ally: "BRA", foe: "CHL", prov: "PER-3", border: "PER-1", home: "PER-2", fig: "Ana Sol" };
const VOICES = ["bold", "proud", "careful", "sharp", "warm", "blunt", "plain"];
const quoteOf = (text) => /In their words: "(.*)"$/.exec(text)?.[1];
const poolOf = (voice, kind) => [...quotesFor(voice, kind), ...quotesFor(voice, kind, true)];

test("every voice has two sure lines and one torn line for each of the eight kinds, none said twice", () => {
  assert.deepEqual(KINDS, ["act", "wait", "spend", "save", "yield", "refuse", "fight", "peace"]);
  for (const v of VOICES) {
    const all = KINDS.flatMap((k) => { assert.equal(quotesFor(v, k).length, 2, `${v} ${k}`); assert.equal(quotesFor(v, k, true).length, 1); return poolOf(v, k); });
    assert.equal(new Set(all).size, all.length, `${v}: a line in two kinds`);
    for (const line of all) assert.match(line, /^[A-Z].*[.!?]$/);
  }
});

test("a choice's kind comes from what it does: the idle choice waits, a war order fights, money spent spends", () => {
  assert.equal(kindOf({ idle: true, fx: { s: -1 } }), "wait");
  assert.equal(kindOf({ fx: {} }), "wait");
  assert.equal(kindOf({ fx: { war: "rival" } }), "fight");
  assert.equal(kindOf({ risk: 2, win: { m: 1 }, lose: { s: -1 } }), "act");
  assert.equal(kindOf({ fx: { t: -1, s: 1 } }), "spend");
  assert.equal(kindOf({ fx: { t: 1, s: -1 } }), "save");
  assert.equal(kindOf({ fx: { rel: { rival: 1 } } }), "peace");
  assert.equal(kindOf({ fx: { rel: { rival: 1 }, t: -1 } }), "yield");
  assert.equal(kindOf({ fx: { m: 1, rel: { rival: -1 } } }), "refuse");
  assert.equal(kindOf({ label: "Refuse it", fx: { m: 1, s: -1 } }), "refuse");
  assert.equal(kindOf({ fx: { s: 1, m: -1 } }), "yield");
  const seen = new Set(DECK.flatMap((c) => c.choices.map(kindOf)));
  for (const k of KINDS) assert.ok(seen.has(k), `some card choice is "${k}"`);
});

test("for every card and seat over many seeds, the quote is from the pool of the kind backed: never 'act' after waiting", () => {
  let checked = 0, idle = 0;
  for (let i = 0; i < 24; i++) {
    const g = council(game(`quote-${i}`)), G = geoOf(g);
    for (const c of DECK) {
      const names = Object.fromEntries(["person", "person2"].map((s, j) => [s, Object.values(g.council.seats)[j].name]));
      g.event = { id: c.id, turn: g.turn, since: g.date, x: { ...X, person: "war", person2: "treasury", names } };
      let views; try { if (!choicesOf(g, G).length) continue; views = cardViews(g, G); } catch { continue; }
      for (const v of views) {
        const kind = kindOf(c.choices[v.k]), q = quoteOf(v.text);
        assert.equal(v.kind, kind);
        assert.ok(poolOf(v.voice, kind).includes(q), `${c.id}/${v.seat}: "${q}" is not a ${v.voice} ${kind} line`);
        if (kind === "wait") { idle++; assert.ok(!poolOf(v.voice, "act").includes(q)); }
        if (v.word === "unclear") assert.deepEqual([q], quotesFor(v.voice, kind, true));
        checked++;
      }
    }
  }
  assert.ok(checked > 2000 && idle > 100, `${checked} quotes, ${idle} after a choice to wait`);
});

test("asked in their own words, an adviser for a war speaks to fighting, one against it to peace", () => {
  let fors = 0, againsts = 0;
  for (let i = 0; i < 30; i++) {
    const g = council(game(`ask-${i}`)), G = geoOf(g), says = rulesAsk(g, G, Object.entries(g.council.seats), "Should we declare war on Chile?");
    for (const s of says) {
      const voice = voiceOf(g.council.seats[s.seat]), q = quoteOf(s.text);
      if (s.word === "favourable") { fors++; assert.ok(quotesFor(voice, "fight").includes(q), s.text); }
      if (s.word === "against") { againsts++; assert.ok(quotesFor(voice, "peace").includes(q), s.text); }
      if (s.word === "unclear") assert.deepEqual([q], quotesFor(voice, "fight", true));
    }
  }
  assert.ok(fors > 0 && againsts > 0, `${fors} for, ${againsts} against`);
});

test("the rule chat reads more topics, and joining a war comes before peace and threats", () => {
  const cases = { "Join us in the war against Chile!": "join", "Will you honour your pledge?": "join", "Send soldiers to the border.": "troops", "We need grain.": "aid", "Help us.": "aid",
    "What do you think of Bolivia?": "opinion", "Thank you, friends.": "praise", "You are cowards.": "insult", "We apologise for the raid.": "apology", "What are your plans?": "intent", "Any news?": "news",
    "Let us talk peace.": "peace", "We will attack you.": "threat", "A trade deal?": "trade", "Good morning.": "talk" };
  for (const [text, topic] of Object.entries(cases)) assert.equal(topicOf(text), topic, text);
});

test("asked to join a war, a partner answers from its pledge and the war as it stands, or from the call's sum", () => {
  const chat = (c) => ({ id: "c1", with: [c], person: "", messages: [] });
  // Peru declared on Chile: Brazil's defence treaty does not cover it
  const g = game("join-1", { wars: [{ pair: "CHL|PER", since: "2026-12-01", by: "PER" }, { pair: "BOL|CHL", since: "2026-12-01", by: "BOL" }] }), G = geoOf(g);
  assert.match(rulesChat(g, G, chat("BRA"), "Join us in the war against Chile!")[0].text, /^Brazil (says its defence treaty binds it to defend Peru, not to follow Peru into a war Peru began against Chile|answers that Peru chose this war with Chile)/);
  assert.match(rulesChat(g, G, chat("BOL"), "Will you join the war?")[0].text, /^Bolivia (reminds Peru that it is already at war with Chile|says it is in the fight against Chile already)/);
  assert.match(rulesChat(g, G, chat("CHL"), "Honour your pledge.")[0].text, /^Chile (answers that it is the one Peru is fighting|says it is already in this war, on the other side)/);
  // no pledge at all
  const h = game("join-2", { treaties: [], wars: [{ pair: "CHL|PER", since: "2026-12-01", by: "CHL" }] });
  assert.match(rulesChat(h, geoOf(h), chat("BRA"), "Send troops.")[0].text, /^Brazil (has given Peru no pledge of arms|answers that a trade treaty is not a promise to fight)/);
  // no war to join
  const k = game("join-3");
  assert.match(rulesChat(k, geoOf(k), chat("BRA"), "Send soldiers.")[0].text, /^Brazil (asks what its soldiers would be for|says it keeps its soldiers at home)/);
  // the call's sum, when the caller passes one (rules 12, lane A's callAnswer)
  const said = rulesChat(g, G, chat("BRA"), "Join us against Chile", { callAnswer: (gg, geo, from, to, foe) => { assert.deepEqual([from, to, foe], ["PER", "BRA", "CHL"]); return { ok: false, parts: [["relations cool", -2]] }; } })[0].text;
  assert.match(said, /^Brazil (will not join the war against Chile|says it is not ready to fight Chile): relations are cool\./);
  assert.match(rulesChat(g, G, chat("BRA"), "Join us against Chile", { callAnswer: () => ({ ok: true, parts: [] }) })[0].text, /^Brazil (says it would answer a call to arms against Chile today|is ready to stand with Peru against Chile)/);
  assert.deepEqual(rulesChat(g, G, chat("BRA"), "Join us against Chile"), rulesChat(g, G, chat("BRA"), "Join us against Chile"), "the same message, the same answer");
});

test("aid, a third country, praise, insults, apologies, aims and news are each answered from the facts", () => {
  const chat = (c) => ({ id: "c2", with: [c], person: "", messages: [] });
  const g = game("words-1", { wars: [{ pair: "BOL|CHL", since: "2026-12-01", by: "BOL" }] }), G = geoOf(g), say = (c, m) => rulesChat(g, G, chat(c), m)[0].text;
  assert.match(say("BOL", "Can you lend us gold?"), /^Bolivia (says it has a war of its own to pay for|answers that every spare hand it has is at the front)/);
  assert.match(say("BRA", "What do you think of Bolivia?"), /^Brazil (says it has no quarrel with Bolivia|has little to say of Bolivia)/);
  assert.match(say("CHL", "Bolivia, what about them?"), /^Chile (is at war with Bolivia|answers that Bolivia is its enemy)/, "a third country named is enough");
  assert.match(say("BRA", "Thank you, friends."), /^Brazil (thanks Peru for the kind words|is pleased)/);
  assert.match(say("CHL", "You are cowards."), /^Chile (takes offence|answers that it expected no better from Peru)/);
  assert.match(say("BRA", "We are sorry."), /^Brazil (says there is nothing to forgive|answers that it holds nothing against Peru)/);
  assert.match(say("BOL", "What are your plans?"), /^Bolivia (says its first aim is to end its war with Chile|answers that nothing matters to it now but the war with Chile)/);
  assert.match(say("BRA", "Any news?"), /the war between Bolivia and Chile/);
  assert.match(say("BRA", "Let us make peace."), /^Brazil (reminds Peru that there is no war between them to end|answers that the two countries are at peace already)/);
  for (const m of ["Join us", "Can you lend us gold?", "What do you think of Bolivia?", "You are cowards.", "Any news?", "What are your plans?"]) {
    const t = say("BRA", m); assert.ok(!/[{}]|undefined|\b(PER|CHL|BOL|BRA)\b/.test(t), t); assert.match(t, /\(Relations: \w+\.\)$/);
  }
  const p = rulesChat(g, G, { id: "c3", with: ["BRA"], person: "Ana Sol, a merchant", messages: [] }, "Any news?")[1];
  assert.equal(p.who, "Ana Sol, a merchant"); assert.match(p.text, /^Ana Sol /);
});

// ---- the era voice (plan 2.4, started) ----
test("the era voice: a year picks a profile; 912 has no gazette, budget or cartoonist; today's voice gives today's papers", () => {
  assert.deepEqual(["0300-01-01", "0912-06-01", "1700-01-01", "1900-01-01", "2026-12-01"].map((d) => voiceFor(d).era), ["ancient", "medieval", "early", "industrial", "modern"]);
  // an invented world speaks by its setting's year (The Vacant Throne, 912), and by the fable profile with none
  assert.equal(voiceFor("0912-03-01", { invented: true }).era, "medieval");
  assert.equal(voiceFor("", { invented: true }).era, "fable");
  assert.equal(voiceFor("1847-02-01").era, "industrial", "an age of steam speaks of its railways");
  for (const era of ERAS) {
    const v = era === "fable" ? voiceFor("", { invented: true }) : voiceFor({ ancient: "0300", medieval: "0912", early: "1700", industrial: "1900", modern: "2026" }[era]);
    assert.equal(v.sources.length, 4); for (const s of v.sources) assert.equal(s.length, 3);
    for (const k of ["war", "treasury", "foreign", "home", "outsider"]) assert.ok(v.seats[k], `${era} ${k}`);
    // a profile's own words never break its own rule
    const own = [...v.sources.flat(), ...v.street, ...Object.values(v.seats), v.home, ...Object.values(v.money), v.news].join(" ");
    assert.deepEqual(outOfEra(v, own), [], `${era} says what it forbids`);
  }
  const old = voiceFor("0912-06-01");
  assert.deepEqual(outOfEra(old, "The National Gazette's cartoonists mock the new department's budget.").sort(), ["budget", "cartoonist", "department", "gazette", "national"]);
  for (const w of ["department", "budget", "cartoonists", "ministers", "parliament", "railway", "radio"]) assert.equal(outOfEra(old, w).length, 1, w);
  const g = game("voice-1"), G = geoOf(g);
  assert.deepEqual(sourcesFor(g.seed, voiceFor(g.date), "Peru"), papers(g, G), "the modern voice draws the same four papers as today");
  assert.ok(!sourcesFor(g.seed, old).some(([n]) => /gazette|press|journal|herald\b/i.test(n)));
  // the council's quotes are written to fit any era, the oldest included
  for (const v of VOICES) for (const k of KINDS) assert.deepEqual(outOfEra(voiceFor("0300-01-01"), poolOf(v, k).join(" ")), [], `${v} ${k}`);
  // a scenario's voice block overrides what it names, and keeps the rest
  const own = voiceFor("0912-06-01", { over: { sources: [["the Abbot's letters"]], home: "reeve" } });
  assert.deepEqual(own.sources[0], ["the Abbot's letters"]); assert.deepEqual(own.sources[1], old.sources[1]); assert.equal(own.home, "reeve"); assert.equal(own.seats.war, "Marshal");
});

// ---- the papers' judging window, in months (lane B's request: cards come by the calendar month) ----
test("the papers judge an answer two to six months on, however long the turns are", () => {
  assert.deepEqual(JUDGE, { from: 2, to: 6, trend: 3 });
  const ev = { how: "done", id: "bank", k: 0, band: "", x: { me: "PER", home: "PER-2" }, said: "", was: { s: 1, t: 2, m: 2, rel: {} }, fx: { t: -1, s: 1 } };
  const at = (m) => { const d = new Date(Date.UTC(2027, m, 1)); return d.toISOString().slice(0, 10); };
  // the answer's turn ends in month `a`; the judging turn ends `gone` months later; turns of `len` months
  const judged = (len, gone) => { const g = council(game("window")), t = { turn: 3, from: at(3 * len - len), to: at(3 * len), receipt: [{ ok: true, event: ev }] }, e = { turn: 3 + Math.ceil(gone / len), from: at(3 * len + gone - len), to: at(3 * len + gone), receipt: [] }; g.log = [t, e]; return noteOutcome(g, e) !== ""; };
  assert.equal(judged(1, 1), false, "a month on is too soon");
  assert.equal(judged(1, 2), true, "two monthly turns on");
  assert.equal(judged(3, 3), true, "the next quarterly turn");
  assert.equal(judged(6, 6), true, "the next half-yearly turn");
  assert.equal(judged(12, 12), false, "a year on is too late");
});

test("the verdict mix stays even at one-month and three-month turns", () => {
  for (const months of [1, 3]) {
    const n = { worked: 0, mixed: 0, backfired: 0 };
    for (let i = 0; i < 16; i++) {
      const g = council(game(`mix ${i}`, { treaties: [{ pair: "BRA|PER", kind: "trade", since: "2026-12-01" }] }));
      for (let t = 0; t < 30 && g.gauge?.PER?.s?.[0] !== 0; t++) {
        if (g.event) { const cs = choicesOf(g, geoOf(g)); if (cs.length) answerCard(g, cs[hash32(g.seed, `pick:${g.turn}`) % cs.length].k); }
        const d = new Date(`${g.date}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + months);
        const e = closeTurn(g, { rules: true, moves: [], events: [], news: [], summary: "", dropped: [], stop: d.toISOString().slice(0, 10) }, geoOf(g), g.actions || []);
        if (e.after) n[e.after.v]++;
      }
    }
    const all = n.worked + n.mixed + n.backfired;
    assert.ok(all > 120, `${months}-month turns: ${all} verdicts`);
    for (const [v, k] of Object.entries(n)) assert.ok(k / all > 0.22 && k / all < 0.45, `${months}-month turns, ${v}: ${k} of ${all}`);
  }
});
