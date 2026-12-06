// SPDX-License-Identifier: AGPL-3.0-or-later
// The era voice, phase 2 (plan capo-improve.md 2.4; rulings 183 and 184): every no-AI text in its world's age, the
// councillors from the right pool, the name recipe, and the words for rules 13's fronts and terms.
import { test } from "node:test";
import assert from "node:assert/strict";
import { closeTurn, jumpFrom, newWorldGame } from "../src/story/turn.js";
import { frontPage, noteYear } from "../src/story/front.js";
import { gazette } from "../src/story/gazette.js";
import { beatLines, papers } from "../src/story/beats.js";
import { cardDebate, cardViews, rulesAsk, rulesCouncil } from "../src/story/lives.js";
import { seatsFor } from "../src/story/talk.js";
import { rulesChat, rulesScene } from "../src/story/rulestalk.js";
import { DECK, answerCard, choicesOf } from "../src/story/events.js";
import { cardFits, sinceOf, tagOf } from "../src/story/deckcards.js";
import { fitsEra, inEra, outOfEra, voiceFor, voiceOf } from "../src/story/voice.js";
import { nameFor, poolKey, poolOf, soundsOf, theName } from "../src/story/names.js";
import { FANTASY, madeWorld, staged } from "../src/story/settings.js";
import { SETTINGS } from "../src/map/worlds.js";
import { GEN, makeWorld } from "../src/map/worldgen.js";
import { answerSentence, frontSentence, offerSentence, peaceSentence, postureLabel, pushSentence, scoreSentence, termsClause } from "../src/story/warwords.js";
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

/**
 * Play a game by the rules alone and gather every no-AI text it shows: front pages, the gazette, the council on each
 * card, answers to a question, the rule chat on five topics, scenes and the prompt's press line. map: {geo(g), near(t)}.
 */
function texts(g, map, turns = 30) {
  g.council = { seats: rulesCouncil(g, seatsFor(g)), trusted: null, former: [] };
  const out = [Object.values(g.council.seats).map((m) => m.wants).join(". "), seatsFor(g).map(([, l]) => l).join(", ")];
  for (let t = 0; t < turns; t++) {
    const geo = map.geo(g), near = map.near(t);
    if (g.event) { out.push(...cardViews(g, geo).map((x) => x.text), ...cardDebate(g, geo).map((x) => x.text)); const cs = choicesOf(g, geo); if (cs.length) answerCard(g, cs[t % cs.length].k); }
    out.push(...rulesAsk(g, geo, Object.entries(g.council.seats).filter(([, m]) => m), ["Should we go to war?", "Can we afford roads?", "What of the court?"][t % 3]).map((x) => x.text));
    out.push(...rulesChat(g, geo, { id: `c${t}`, with: [near], messages: [] }, ["Let us talk peace", "Will you trade?", "Send us troops", "What news?", "You fools!"][t % 5]).map((x) => x.text));
    const sc = rulesScene(g, geo, [{ kind: "seat", key: "treasury", name: "" }, { kind: "country", key: near, name: "" }, { kind: "self", key: "", name: "" }][t % 3], ["money", "war", ""][t % 3]);
    out.push(sc.title, sc.where, sc.intro, ...sc.choices.flatMap((c) => [c.label, ...Object.values(c.ends)]), ...beatLines(g, geo).slice(-1));
    if (t === 3) { g.actions = [`Declare war on ${near}`]; g.orders = [{ text: g.actions[0], verb: "WAR", target: near }]; }
    const e = closeTurn(g, reply(g), map.geo(g), g.actions || []);
    g.actions = []; g.orders = [];
    const f = frontPage(g, e, map.geo(g)), z = gazette(g, e, map.geo(g));
    out.push(f.paper, f.headline, ...f.stories.flatMap((x) => [x.head, x.text]), f.editorial.paper, f.editorial.text, f.year, ...z.home, ...z.abroad);
  }
  return out.filter(Boolean);
}
const peru = { geo: geoOf, near: (t) => ["CHL", "BOL", "BRA"][t % 3] };
// the draw is lane B's (events.js): until it filters by cardFits, a game here plays with the deck its era may draw
function deckFor(v, fn) {
  const all = DECK.splice(0, DECK.length);
  DECK.push(...all.filter((c) => cardFits(c, v)));
  try { return fn(); } finally { DECK.splice(0, DECK.length, ...all); }
}
const leaks = (v, list) => list.map((x) => [outOfEra(v, x), x]).filter(([w]) => w.length);
// words only an old world says: a game of 1914 or 2026 never hears of criers, balladeers or the tavern talk
const OLD_MARKS = /\b(criers?|balladeers?|tavern talk|the crown|heralds|moneylenders|stallholders|the host)\b/i;

// ---- the era voice in every no-AI text ----
test("thirty no-AI turns of The Vacant Throne (912): no word the medieval profile forbids, and the council named from the world's sounds", () => {
  const sc = staged(FANTASY.find((s) => s.id === "world-throne")), sh = shape(madeWorld(sc.world).data, []), me = sh.world.realms[0].code;
  const g = newWorldGame(me, "nation", "voice-throne", { scenario: sc }), v = voiceOf(g);
  assert.equal(v.era, "medieval");
  const all = deckFor(v, () => texts(g, { geo: (x) => geoFor(sh, x), near: (t) => sh.world.realms[1 + (t % 5)].code }));
  assert.ok(all.length > 600, `only ${all.length} texts`);
  assert.deepEqual(leaks(v, all), [], "a modern word in 912");
  // the medieval profile's own list (the plan's light test) and the review's words
  for (const w of ["department", "budget", "cartoonist", "minister", "parliament", "railway", "radio", "gazette", "newspaper"]) assert.ok(!all.some((x) => new RegExp(`\\b${w}`, "i").test(x)), w);
  assert.match(papers(g, geoFor(sh, g)).map(([n]) => n).join(" "), /criers|tavern|merchants|envoys|proclamations|chancery|friars|songs|market|fair|pilgrims/);
  // ruling 184: invented people, named from the player's culture: never from a national pool ("Mira Silva")
  const sounds = soundsOf(g), pools = Object.values({ a: poolOf("PER"), b: poolOf("POL"), c: poolOf("XXX") }).flatMap(([f, l]) => [...f, ...l]);
  for (const m of Object.values(g.council.seats).concat(g.council.former || []).filter(Boolean)) {
    const [first, last] = m.name.split(" ");
    assert.ok(!pools.includes(first) && !pools.includes(last), m.name);
    assert.ok(sounds.a.some((s) => first.toLowerCase().startsWith(s)) && sounds.z.some((z) => last.toLowerCase().endsWith(z)), `${m.name} is not of ${sounds.name}`);
  }
});

test("every era says only its own words: 300, 912, 1604, 1914 and 2026 on one map, and today's voice never sounds old", () => {
  for (const [start, era] of [["0300-04-01", "ancient"], ["0912-03-01", "medieval"], ["1604-05-01", "early"], ["1914-06-01", "industrial"], ["2026-12-01", "modern"]]) {
    const g = newWorldGame("PER", "nation", `voice-${era}`, { scenario: { id: `t-${era}`, start, opening: "" } }), v = voiceOf(g);
    g.treaties = [{ pair: "BRA|PER", kind: "defence", since: start }];
    assert.equal(v.era, era);
    const all = deckFor(v, () => texts(g, peru, 24));
    assert.deepEqual(leaks(v, all).slice(0, 3), [], `${era} says what it forbids`);
    if (v.tier === "new") assert.deepEqual(all.filter((x) => OLD_MARKS.test(x)).slice(0, 3), [], `${era} sounds old`);
    if (v.tier === "old") assert.ok(all.some((x) => /criers|tavern|heralds|the crown|the palace/i.test(x)), `${era} has no voice of its own`);
  }
});

test("today's voice is today's words: the papers, the Interior and the editorial read as before", () => {
  const g = newWorldGame("PER", "nation", "voice-today"), G = geoOf(g), v = voiceOf(g);
  assert.equal(v.era, "modern");
  assert.deepEqual(seatsFor(g).map(([, l]) => l), ["Marshal", "Treasurer", "Envoy", "Interior", "Outside voice"]);
  assert.match(papers(g, G)[0][0], /^the (National Gazette|State Herald|Official Journal)$/);
  assert.equal(inEra(v, "The cartoonists of Lima have a busy week."), "The cartoonists of Lima have a busy week.");
  assert.match(beatLines(g, G).at(-1), /^- The press, fixed for this game\. NEWS lines come from these papers/);
  // 912 calls the same seats by its own words, and its press line says nothing is printed
  const old = newWorldGame("PER", "nation", "voice-old", { scenario: { id: "t", start: "0912-03-01", opening: "" } });
  assert.deepEqual(seatsFor(old).map(([, l]) => l), ["Marshal", "Treasurer", "Envoy", "Steward", "Outside voice"]);
  assert.match(beatLines(old, geoOf(old)).at(-1), /Nothing is printed in this age: NEWS lines come from the criers/);
  assert.match(papers(old, geoOf(old))[0][1], /close to the court/);
});

test("a modern phrase read into an older age: the police are the watch, the papers the criers, never 'the the'", () => {
  const old = voiceFor("0912-03-01"), early = voiceFor("1700-01-01");
  assert.equal(inEra(old, "Police officers in Lima want more pay; the ministers read about it in the papers."), "Watchmen in Lima want more pay; the lords of the council read about it in the gossip.");
  assert.equal(inEra(old, "The cartoonists of Lima have a busy week."), "The balladeers of Lima have a busy week.");
  assert.equal(inEra(old, "Coal prices are the talk of the cafés in Lima."), "Coal prices are the talk of the taverns in Lima.");
  assert.equal(inEra(old, "Both sides keep the affair out of the papers."), "Both sides keep the affair out of the gossip.");
  assert.equal(inEra(early, "Holiday trains leave Lima."), "Holiday coaches leave Lima.");
  assert.ok(fitsEra(old, "Somewhere a clerk crosses out a line in next year's budget."));
  assert.deepEqual(outOfEra(old, "A café"), ["café"], "an accented word is a word");
});

// ---- cards ----
test("cards carry their age: none older worlds cannot tell, a full deck today, and every fitting card reads clean in its era", () => {
  const counts = {};
  for (const y of ["0300", "0912", "1604", "1914", "2026"]) {
    const v = voiceFor(`${y}-06-01`), fit = DECK.filter((c) => cardFits(c, v));
    counts[y] = fit.length;
    for (const c of fit) assert.equal(sinceOf(c.id) === "new" && v.tier !== "new", false, `${c.id} in ${y}`);
  }
  // the machine age draws every card but those made for the ages before it (a relic, a tournament: tagged "then")
  const then = DECK.filter((c) => tagOf(c.id) === "then").length;
  assert.ok(then >= 8, `${then} cards for the old ages`);
  assert.equal(counts["2026"], DECK.length - then); assert.equal(counts["1914"], DECK.length - then);
  assert.ok(counts["0912"] >= 70 && counts["0912"] < counts["1604"], JSON.stringify(counts));
  for (const id of ["railway", "police", "prj-1", "insult", "vaccine"]) assert.ok(!cardFits(DECK.find((c) => c.id === id), voiceFor("0912-01-01")), id);
  for (const id of ["strike", "bank", "pan-2"]) { const c = DECK.find((x) => x.id === id); assert.ok(!cardFits(c, voiceFor("0912-01-01")) && cardFits(c, voiceFor("1700-01-01")), id); }
  for (const id of ["harvest", "succession", "bridge"]) assert.ok(cardFits(DECK.find((c) => c.id === id), voiceFor("0912-01-01")), id);
});

// ---- names (ruling 184) ----
test("thirty turns as Poland: every councillor from the Polish pool, women's surnames in their own form", () => {
  const g = newWorldGame("POL", "nation", "voice-poland"), [first, last] = poolOf("POL");
  assert.equal(poolKey("POL"), "polish"); assert.notEqual(poolKey("CZE"), "polish"); assert.notEqual(poolKey("RUS"), poolKey("UKR"));
  const names = [];
  for (let i = 0; i < 30; i++) { const seats = rulesCouncil({ ...g, seed: `pol-${i}` }, seatsFor(g)); names.push(...Object.values(seats).map((m) => m.name)); }
  const stem = (s) => s.slice(0, -1);
  for (const n of names) {
    const [f, l] = n.split(" "), woman = first.indexOf(f) < 8;
    assert.ok(first.includes(f), n);
    assert.ok(last.some((x) => x === l || (woman && stem(x) === stem(l))), n);
    if (woman) assert.ok(!/ski$|cki$/.test(l), `${n}: a woman's surname takes -ska`);
  }
  assert.equal(nameFor("s", "POL", "x"), nameFor("s", "POL", "x"), "the same label, the same name");
  assert.match(nameFor("s", "RUS", "a", [], null), /^\S+ \S+$/);
  // a country no pool names keeps the mixed pool
  assert.deepEqual(poolOf("ZZZ"), poolOf("XXX"));
});

test("an invented world's people are made from its own sounds; every country form takes 'the' in a sentence", () => {
  for (const s of SETTINGS) for (const c of s.cultures) for (let i = 0; i < 6; i++) {
    const n = nameFor("w", "AAA", `p${i}`, [], c), [first, last] = n.split(" ");
    assert.match(n, /^[A-Z][a-z']+ [A-Z][a-z']+$/, n);
    assert.ok(c.z.some((z) => last.toLowerCase().endsWith(z)), `${n}: ${c.name}`);
    assert.doesNotMatch(first, /(.{1,3})\1\1/i, n); assert.doesNotMatch(last, /(.{1,3})\1\1/i, n);
  }
  assert.deepEqual(["Regency of Deimere", "Soelle League", "Loano March", "Free City of Vawick", "Peru"].map(theName), ["the Regency of Deimere", "the Soelle League", "the Loano March", "the Free City of Vawick", "Peru"]);
});

test("the name recipe: version 2 refuses a syllable three times running; version 1 worlds stay as they were", () => {
  assert.equal(GEN, 2, "version 2 is today's (ruling 184); settings.js still opens version-1 worlds");
  for (const s of SETTINGS) {
    const one = makeWorld(s, s.seed, 1), same = makeWorld(s, s.seed, 1), two = makeWorld(s, s.seed);
    assert.deepEqual(one.provinces.map((p) => p.name), same.provinces.map((p) => p.name), s.id);
    assert.deepEqual(two.provinces.map((p) => p.name), makeWorld(s, s.seed, 2).provinces.map((p) => p.name), s.id);
    for (const p of two.provinces) assert.doesNotMatch(p.name, /(.{1,3})\1\1/i, `${s.id}: ${p.name}`);
    assert.equal(two.provinces.length, one.provinces.length);
  }
});

// ---- rules 13 in words (docs/plans/rules13-api.md) ----
test("fronts, pushes, held land, the war score, terms and answers, told in each era without a forbidden word", () => {
  const pick = (list) => list[0];
  for (const start of ["0912-03-01", "1700-01-01", "2026-12-01"]) {
    const g = newWorldGame("PER", "nation", "terms", { scenario: { id: "t", start, opening: "" } }), G = geoOf(g), v = voiceOf(g);
    const terms = [{ k: "keep", by: "CHL", of: "PER", id: "PER-1", price: 2 }, { k: "tribute", by: "CHL", of: "PER", price: 10 }, { k: "cut", by: "CHL", of: "PER", with: "BRA", price: 10 }];
    const said = [
      ...["hold", "press", "main", "generals", "thin"].map((k) => postureLabel(g, k)),
      frontSentence(g, G, "PER", { foe: "CHL", way: "land", posture: "main", weight: 3, set: "you", pushes: true, next: "2027-04-01" }),
      frontSentence(g, G, "PER", { foe: "BOL", way: "strait", posture: "hold", weight: 1, set: "generals", pushes: false, next: "" }),
      pushSentence(g, G, { verb: "ATTACK", country: "CHL", at: "PER-1", check: { band: "clean" }, fact: ["took", "CHL", "PER", 1], held: { id: "PER-1", by: "CHL", of: "PER" }, push: ["CHL", "PER", "main"] }, pick),
      pushSentence(g, G, { verb: "ATTACK", country: "PER", at: "PER-1", check: { band: "clean" }, fact: ["took", "PER", "CHL", 1], freed: "PER-1" }, pick),
      pushSentence(g, G, { verb: "ATTACK", country: "CHL", at: "PER-2", check: { band: "failed" }, push: ["CHL", "PER", "press"] }, pick),
      scoreSentence(g, G, { score: -24, a: "PER", b: "CHL", parts: [["Chile holds Tacna", -2], ["3 clean wins", -6]] }),
      termsClause(g, G, terms, { price: true }),
      peaceSentence(g, G, { fact: ["peace", "CHL", "PER"], peace: { how: "terms", by: "CHL", of: "PER", terms, kept: ["PER-1"], home: ["PER-3"] } }, pick),
      peaceSentence(g, G, { fact: ["peace", "CHL", "PER"], peace: { how: "forced", by: "CHL", of: "PER", terms: [], kept: ["PER-1"], home: [] } }, pick),
      peaceSentence(g, G, { fact: ["peace", "CHL", "PER"], peace: { how: "capitulation", by: "CHL", of: "PER", terms: [terms[0]], kept: ["PER-1"], home: [] } }, pick),
      offerSentence(g, G, { offer: "peace", country: "CHL", terms }),
      answerSentence(g, G, "CHL", { ok: false, score: 1, need: 4, parts: [["the terms ask 6 more than the war score of 4", -1]], terms }, pick),
      answerSentence(g, G, "CHL", { ok: true, terms: [{ k: "white" }] }, pick),
    ];
    for (const t of said) assert.ok(t && t.length > 3, `${start}: an empty line`);
    assert.deepEqual(leaks(v, said), [], start);
    const j = said.join(" ");
    assert.match(j, /Tacna/); assert.match(j, /tribute for five years/); assert.match(j, /Cusco goes back/);
    if (v.tier === "old") { assert.match(j, /The whole host|whole host/); assert.match(j, /reckoning of the war/); assert.match(j, /oath to Brazil/); }
    else { assert.match(j, /Main effort/); assert.match(j, /war score is 24 to Chile/); assert.match(j, /ends its treaty with Brazil/); }
  }
});

test("the gazette and the year read rules 13's tags: held is not won, ceded is, and a peace by terms says them", () => {
  const g = newWorldGame("PER", "nation", "tags"), G = geoOf(g);
  const receipt = [
    { ok: true, verb: "ATTACK", country: "PER", at: "CHL-1", check: { band: "clean" }, fact: ["took", "PER", "CHL", 1], held: { id: "CHL-1", by: "PER", of: "CHL" }, text: "PER: takes CHL-1" },
    { ok: true, verb: "POSTURE", country: "PER", front: ["PER", "CHL", "main"], text: "PER: main effort against CHL" },
    { ok: true, fact: ["peace", "CHL", "PER"], peace: { how: "terms", by: "PER", of: "CHL", terms: [{ k: "keep", by: "PER", of: "CHL", id: "CHL-1", price: 2 }], kept: ["CHL-1"], home: [] }, text: "peace" },
    { ok: true, fact: ["ceded", "CHL", "PER", 1], ceded: ["CHL-1"], text: "CHL-1 to PER" },
  ];
  const entry = { turn: 1, from: "2026-12-01", to: "2027-01-01", receipt }, z = gazette(g, entry, G), all = [...z.home, ...z.abroad].join(" ");
  assert.match(all, /Peru takes Arica from Chile\. It holds the province; Chile still owns it|Arica falls to Peru\. It is held, not won/);
  assert.match(all, /Orders to the army: main effort against Chile\./);
  assert.match(all, /Chile and Peru make peace on terms: Peru keeps Arica|Peace between Chile and Peru, on terms: Peru keeps Arica/);
  assert.match(all, /By the peace, Arica passes from Chile to Peru/);
  assert.doesNotMatch(all, /each keeps the land it holds/);
  g.log = [entry];
  const year = noteYear(g, entry, G);
  assert.match(year, /gained one province|took one province and lost none/, "ceded is land won");
  assert.match(year, /In the war it took one province|Its armies took one province/, "held is land taken in the war");
});
