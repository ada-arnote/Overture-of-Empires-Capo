// SPDX-License-Identifier: AGPL-3.0-or-later
// Story cards after the beta-2 cold review (p118): The Vacant Throne (912) served "Tanks in the square", a dead
// "young printer", a mine run by "the company" and an Ask box about "Chile's insult". The draw filtered fresh cards by
// their age but not a storyline's follow-up (gen-1, gen-2, then gen-3's tanks), and the old age's list of forbidden
// words had no tank, printer, cadet or paper. Here: thirty no-AI turns of 912 and of 1914 by the real draw, every card
// tagged with its age, every choice that gains something costing something, and a card resting three years.
import { test } from "node:test";
import assert from "node:assert/strict";
import { closeTurn, jumpFrom, newWorldGame } from "../src/story/turn.js";
import { frontPage } from "../src/story/front.js";
import { gazette } from "../src/story/gazette.js";
import { cardDebate, cardViews, rulesAsk, rulesCouncil } from "../src/story/lives.js";
import { seatsFor } from "../src/story/talk.js";
import { rulesChat, rulesScene } from "../src/story/rulestalk.js";
import { DECK, EVENT, answerCard, cardOf, choicesOf, drawCard, fillCard, keepEvents, monthOf, seenIn, textOf } from "../src/story/events.js";
import { KIN, cardFits, tagOf } from "../src/story/deckcards.js";
import { examplesFor, fitsEra, inEra, outOfEra, voiceFor, voiceOf } from "../src/story/voice.js";
import { FANTASY, madeWorld, staged } from "../src/story/settings.js";
import { geoFor, shape } from "../tools/storyrun.mjs";

const P = { "PER-1": { name: "Tacna", country: "PER" }, "PER-2": { name: "Lima", country: "PER" }, "PER-3": { name: "Cusco", country: "PER" }, "CHL-1": { name: "Arica", country: "CHL" }, "CHL-2": { name: "Iquique", country: "CHL" }, "BOL-1": { name: "La Paz", country: "BOL" }, "BOL-2": { name: "Oruro", country: "BOL" }, "BRA-1": { name: "Acre", country: "BRA" }, "BRA-2": { name: "Manaus", country: "BRA" } };
const NB = { "PER-1": ["PER-2", "CHL-1", "BOL-1", "BRA-1"], "PER-2": ["PER-1", "PER-3"], "PER-3": ["PER-2"], "CHL-1": ["PER-1", "CHL-2", "BOL-1"], "CHL-2": ["CHL-1"], "BOL-1": ["PER-1", "CHL-1", "BRA-1", "BOL-2"], "BOL-2": ["BOL-1"], "BRA-1": ["PER-1", "BOL-1", "BRA-2"], "BRA-2": ["BRA-1"] };
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil" }, MIGHT = { PER: 3, CHL: 4, BOL: 2, BRA: 6 };
const geoOf = (g) => {
  const owner = (id) => g.owners[id] || P[id].country;
  return { name: (c) => NAMES[c] || c, place: (id) => P[id], find: (s) => (P[s] ? s : null), owner, neighbours: (id) => NB[id], across: () => [], coastal: () => false, all: Object.keys(P), home: (c) => `${c}-2`,
    holds: (c) => Object.keys(P).filter((id) => owner(id) === c).length, known: (c) => !!NAMES[c], hasCoast: () => false, might: (c) => MIGHT[c] };
};
const reply = (g) => ({ rules: true, moves: [], events: [], news: [], summary: "", dropped: [], stop: jumpFrom(g.date, "1m"), people: [], threads: [], ifs: [] });

/** Play a game by the rules alone, by the real draw, and gather every no-AI text the page shows; and the cards drawn. */
function play(g, map, turns = 30) {
  g.council = { seats: rulesCouncil(g, seatsFor(g)), trusted: null, former: [] };
  const v = voiceOf(g), out = [], drawn = [];
  for (let t = 0; t < turns; t++) {
    const geo = map.geo(g), near = map.near(t);
    if (g.event) {
      const c = cardOf(g.event.id);
      drawn.push(c.id);
      // the card as the Actions page shows it (keyless.js eventNotice): title, text, each choice and what it does
      out.push(fillCard(c.title, g.event.x, geo, g), fillCard(textOf(c, g.event), g.event.x, geo, g));
      const cs = choicesOf(g, geo);
      out.push(...cs.flatMap((x) => [x.label, x.full, x.fx]), ...cardViews(g, geo).map((x) => x.text), ...cardDebate(g, geo).map((x) => x.text));
      if (cs.length) answerCard(g, cs[t % cs.length].k);
    }
    out.push(...rulesAsk(g, geo, Object.entries(g.council.seats).filter(([, m]) => m), ["Should we go to war?", "Can we afford roads?"][t % 2]).map((x) => x.text));
    out.push(...rulesChat(g, geo, { id: `c${t}`, with: [near], messages: [] }, ["Let us talk peace", "Will you trade?", "What news?"][t % 3]).map((x) => x.text));
    const sc = rulesScene(g, geo, [{ kind: "seat", key: "treasury", name: "" }, { kind: "country", key: near, name: "" }, { kind: "self", key: "", name: "" }][t % 3], ["money", "war", ""][t % 3]);
    out.push(sc.title, sc.where, sc.intro, ...sc.choices.flatMap((c) => [c.label, ...Object.values(c.ends)]));
    if (t === 3) { g.actions = [`Declare war on ${near}`]; g.orders = [{ text: g.actions[0], verb: "WAR", target: near }]; }
    const e = closeTurn(g, reply(g), map.geo(g), g.actions || []);
    g.actions = []; g.orders = [];
    const f = frontPage(g, e, map.geo(g)), z = gazette(g, e, map.geo(g));
    // the receipt as the Why list shows it (keyless.js receiptList reads it into the era)
    out.push(f.paper, f.headline, ...f.stories.flatMap((x) => [x.head, x.text]), f.editorial.paper, f.editorial.text, f.year, ...z.home, ...z.abroad, ...(e.receipt || []).map((r) => inEra(v, r.text)));
  }
  const ex = examplesFor(v, map.geo(g).name(map.near(0)));
  out.push(...Object.values(ex));
  return { texts: out.filter(Boolean), drawn };
}
const leaks = (v, list) => list.map((x) => [outOfEra(v, x), x]).filter(([w]) => w.length);
// the review's own words, and the modern press and machine: none may reach 912
const REVIEW = /\b(tanks?|printers?|printed|talk station|radio|the company|coal mine|cadets?|Chile|sanctions|newspapers?|every paper|police|posters?|journalists?|student movement)\b/i;

test("thirty no-AI turns of The Vacant Throne (912), by the real draw: no word the age forbids, none of the review's", () => {
  const sc = staged(FANTASY.find((s) => s.id === "world-throne")), sh = shape(madeWorld(sc.world).data, []);
  for (const [i, realm] of [0, 3, 7].entries()) {
    const me = sh.world.realms[realm].code, g = newWorldGame(me, "nation", `p118-throne-${i}`, { scenario: sc }), v = voiceOf(g);
    assert.equal(v.era, "medieval");
    const { texts, drawn } = play(g, { geo: (x) => geoFor(sh, x), near: (t) => sh.world.realms[(realm + 1 + (t % 5)) % sh.world.realms.length].code });
    assert.ok(texts.length > 500 && drawn.length >= 5, `${texts.length} texts, ${drawn.length} cards`);
    assert.deepEqual(leaks(v, texts).slice(0, 3), [], "a word 912 cannot say");
    assert.deepEqual(texts.filter((x) => REVIEW.test(x)).slice(0, 3), [], "the review's words in 912");
    for (const id of drawn) assert.ok(cardFits(cardOf(id), v), `${id} drawn in 912`);
  }
});

test("thirty no-AI turns of a 1914 start, by the real draw: nothing from after its age, no relic or tournament", () => {
  for (const seed of ["p118-1914-a", "p118-1914-b"]) {
    const g = newWorldGame("PER", "nation", seed, { scenario: { id: "t-1914", start: "1914-06-01", opening: "" } }), v = voiceOf(g);
    g.treaties = [{ pair: "BRA|PER", kind: "defence", since: "1914-06-01" }];
    assert.equal(v.era, "industrial");
    const { texts, drawn } = play(g, { geo: geoOf, near: (t) => ["CHL", "BOL", "BRA"][t % 3] });
    assert.ok(drawn.length >= 5, `${drawn.length} cards`);
    assert.deepEqual(leaks(v, texts).slice(0, 3), [], "a word 1914 cannot say");
    for (const id of drawn) assert.notEqual(tagOf(id), "then", `${id}: a card of the old ages in 1914`);
  }
});

test("a storyline's follow-up comes only in an age that can tell it, and the general's coup is told in each age's words", () => {
  const sc = { id: "t", start: "0912-03-01", opening: "" }, g = newWorldGame("PER", "nation", "p118-follow", { scenario: sc }), G = geoOf(g);
  g.council = { seats: rulesCouncil(g, seatsFor(g)), trusted: null, former: [] };
  const seat = Object.keys(g.council.seats).find((k) => g.council.seats[k]), v = voiceOf(g);
  g.cards = [["harvest", 1, monthOf(g.date)]];
  // a follow-up that its age cannot tell (the railway's second card) is dropped, not drawn
  g.follow = { id: "prj-2", x: { me: "PER", home: "PER-2", prov: "PER-1", person: seat }, due: monthOf(g.date) };
  const got = drawCard(g, G, jumpFrom(g.date, "1m"));
  assert.ok(!got || got.card.id !== "prj-2", "the railway's follow-up in 912");
  assert.equal(g.follow, undefined, "the storyline ends");
  // the coup in 912 is knights in the square, and in 1700 dragoons: never tanks or a radio station
  const coup = cardOf("gen-3");
  assert.ok(cardFits(coup, v) && cardFits(coup, voiceFor("1700-01-01")) && cardFits(coup, voiceFor("2026-01-01")));
  assert.match(inEra(v, coup.title), /^Knights in the square$/);
  assert.doesNotMatch(inEra(v, [].concat(coup.text).join(" ")), /tank|radio/i);
  assert.match(inEra(voiceFor("1700-01-01"), coup.title), /^Dragoons/);
  assert.equal(inEra(voiceFor("2026-01-01"), coup.title), "Tanks in the square");
});

test("the review's lines read into 912: a scribe in a watch cell, the mine's masters, cried in every market", () => {
  const v = voiceFor("0912-03-01");
  const said = [
    "A young printer from Kel has died in a police cell. The police say he fell.",
    "The company runs the rescue its own way. The miners' union does not forgive it.",
    "A coal mine has collapsed in Kel. Forty men are trapped below.",
    "Sko, your marshal, gave a speech to the cadets that was printed in every paper.",
    "Letters in Kel say Sko used office cars for a family holiday.",
  ].map((t) => inEra(v, t));
  assert.equal(said[0], "A young scribe from Kel has died in a watch cell. The watch say he fell.");
  assert.equal(said[1], "The mine's masters run the rescue its own way. The miners' guild does not forgive it.");
  for (const t of said) assert.ok(fitsEra(v, t) && !REVIEW.test(t), t);
  // the examples in the page's boxes fit their age: no Chile, no sanctions, no union leader in 912
  const old = examplesFor(v, "Deimere"), now = examplesFor(voiceFor("2026-12-01"), "Chile");
  for (const t of Object.values(old)) assert.ok(fitsEra(v, t) && !REVIEW.test(t), t);
  assert.match(old.ask, /Deimere/);
  assert.match(now.ask, /Chile's insult with sanctions/);
});

test("every card is tagged with the ages it can be told in", () => {
  const tags = { old: 0, early: 0, new: 0, then: 0 };
  for (const c of DECK) { const t = tagOf(c.id); assert.ok(t in tags, `${c.id} has no age`); tags[t]++; }
  assert.ok(tags.then >= 8 && tags.old >= 80, JSON.stringify(tags));
  // the old ages draw more than they did (84 of 128 before the review), and only they draw a relic or a tournament
  assert.ok(DECK.filter((c) => cardFits(c, voiceFor("0912-01-01"))).length >= 90);
  for (const c of DECK.filter((x) => tagOf(x.id) === "then")) {
    assert.ok(cardFits(c, voiceFor("0912-01-01")) && cardFits(c, voiceFor("0300-01-01")), c.id);
    assert.ok(!cardFits(c, voiceFor("1604-01-01")) && !cardFits(c, voiceFor("1914-01-01")) && !cardFits(c, voiceFor("2026-01-01")), c.id);
  }
});

test("every choice that gains something costs something: no free choice in the deck", () => {
  const parts = (fx = {}) => [...["s", "t", "m"].map((k) => fx[k] || 0), ...["rel", "fav"].flatMap((k) => Object.values(fx[k] || {})), ...Object.values(fx.hit || {}).flatMap((h) => Object.values(h))];
  const costs = (fx = {}) => parts(fx).some((n) => n < 0) || !!(fx.dismiss || fx.demand || fx.incident || fx.war);
  const gains = (fx = {}) => parts(fx).some((n) => n > 0) || !!fx.cause;
  const free = DECK.flatMap((c) => c.choices.filter((x) => !x.risk && gains(x.fx) && !costs(x.fx)).map((x) => `${c.id}: ${x.label}`));
  assert.deepEqual(free, []);
  // the review's two: the author's dinner and half a reform
  assert.ok(costs(cardOf("novel").choices.find((x) => /dinner/.test(x.label)).fx));
  assert.ok(costs(cardOf("taxreform").choices.find((x) => /half/.test(x.label)).fx));
});

test("a card rests three years, its kin a year, and one another game showed lately rests through this game's first three", () => {
  assert.equal(EVENT.rest, 36);
  // sixty monthly turns of today's world: no card twice within three years, no sickness straight after a sickness
  for (const seed of ["p118-rest-a", "p118-rest-b"]) {
    const g = newWorldGame("PER", "nation", seed);
    g.council = { seats: rulesCouncil(g, seatsFor(g)), trusted: null, former: [] };
    for (let t = 0; t < 60; t++) { if (g.event) answerCard(g, ""); closeTurn(g, reply(g), geoOf(g), []); }
    const seen = g.cards.filter((c) => Number.isInteger(c[2]) && !cardOf(c[0]).only);
    assert.ok(seen.length >= 15, `${seen.length} cards in five years`);
    for (const [i, [id, , m]] of seen.entries()) for (const [id2, , m2] of seen.slice(i + 1)) {
      if (id2 === id) assert.ok(m2 - m >= EVENT.rest, `${id} again after ${m2 - m} months`);
      else if (KIN.has(id) && KIN.get(id) === KIN.get(id2)) assert.ok(m2 - m >= EVENT.kin, `${id} then ${id2} after ${m2 - m} months`);
    }
  }
  // another game's cards: seenIn takes the newest first, each once, and a new game keeps them clear of its first years
  assert.deepEqual(seenIn([{ cards: [["harvest", 1, 1], ["flood", 2, 2]] }, { cards: [["flood", 1, 1], ["census", 2, 2]] }]), ["flood", "harvest", "census"]);
  const g = newWorldGame("PER", "nation", "p118-seen"), G = geoOf(g), open = DECK.filter((c) => !c.only).map((c) => c.id);
  g.council = { seats: rulesCouncil(g, seatsFor(g)), trusted: null, former: [] };
  g.lately = open.filter((id) => !["harvest", "bumper", "flood", "fire", "quake"].includes(id)).slice(0, EVENT.lately);
  assert.deepEqual(keepEvents({ lately: [...g.lately, "nonsense", 3] }, () => true, () => true).lately, g.lately);
  for (let t = 0; t < 12; t++) { if (g.event) answerCard(g, ""); closeTurn(g, reply(g), G, []); }
  const drawn = g.cards.map((c) => c[0]).filter((id) => !cardOf(id).only);
  assert.ok(drawn.length >= 1);
  for (const id of drawn) assert.ok(!g.lately.includes(id), `${id} came though another game showed it`);
});
