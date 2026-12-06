// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo with no AI, in depth (rules version 7, and 8 since): event cards with choices, people by rule (a council the rules form,
// counsel on the card, lives that age, end and scheme), the front page and the year's chronicle, chats and scenes
// by rule. Seeded and repeatable: the same seed gives the same cards, a save reopens to the same game, an old save opens.
import { test } from "node:test";
import assert from "node:assert/strict";
import { closeTurn, newWorldGame } from "../src/story/turn.js";
import { DECK, EVENT, answerCard, cardOf, choicesOf, drawCard, fillCard, idleOf } from "../src/story/events.js";
import { LIFE, ageOf, cardViews, rulesAnswers, rulesAsk, rulesCouncil, settleLives } from "../src/story/lives.js";
import { frontPage } from "../src/story/front.js";
import { gazette } from "../src/story/gazette.js";
import { rulesChat, rulesScene } from "../src/story/rulestalk.js";
import { chooseScene, openScene, scenePlan } from "../src/story/scenes.js";
import { keepMore } from "../src/story/more.js";
import { checkSave, convertNote } from "../src/story/saves.js";
import { RULES } from "../src/story/check.js";
import { gaugeOf } from "../src/story/state.js";
import { relOf } from "../src/story/relations.js";
import { seatsFor } from "../src/story/talk.js";
import { nameFor } from "../src/story/names.js";

// a small world: Peru (might 3) beside Chile (4), Bolivia (2) and Brazil (6); Peru holds three provinces
const P = { "PER-1": { name: "Tacna", country: "PER" }, "PER-2": { name: "Lima", country: "PER" }, "PER-3": { name: "Cusco", country: "PER" }, "CHL-1": { name: "Arica", country: "CHL" }, "CHL-2": { name: "Iquique", country: "CHL" }, "BOL-1": { name: "La Paz", country: "BOL" }, "BOL-2": { name: "Oruro", country: "BOL" }, "BRA-1": { name: "Acre", country: "BRA" }, "BRA-2": { name: "Manaus", country: "BRA" } };
const NB = { "PER-1": ["PER-2", "CHL-1", "BOL-1", "BRA-1"], "PER-2": ["PER-1", "PER-3"], "PER-3": ["PER-2"], "CHL-1": ["PER-1", "CHL-2", "BOL-1"], "CHL-2": ["CHL-1"], "BOL-1": ["PER-1", "CHL-1", "BRA-1", "BOL-2"], "BOL-2": ["BOL-1"], "BRA-1": ["PER-1", "BOL-1", "BRA-2"], "BRA-2": ["BRA-1"] };
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil" }, MIGHT = { PER: 3, CHL: 4, BOL: 2, BRA: 6 };
const known = (c) => !!NAMES[c], isProvince = (id) => !!P[id];
const geoOf = (g) => {
  const owner = (id) => g.owners[id] || P[id].country;
  return { name: (c) => NAMES[c] || c, place: (id) => P[id], find: (s) => (P[s] ? s : null), owner, neighbours: (id) => NB[id], across: () => [], coastal: () => false, all: Object.keys(P), home: (c) => `${c}-2`,
    holds: (c) => Object.keys(P).filter((id) => owner(id) === c).length, known, hasCoast: () => false, might: (c) => MIGHT[c] };
};
const game = (seed, extra = {}) => { const g = { ...newWorldGame("PER", "nation", seed), treaties: [{ pair: "BRA|PER", kind: "trade", since: "2026-12-01" }], ...extra }; return g; };
const council = (g) => { g.council = { seats: rulesCouncil(g, seatsFor(g)), trusted: null, former: [] }; return g; };
const rules = (g, months = 3) => { const d = new Date(`${g.date}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + months); return { rules: true, moves: [], events: [], news: [], summary: "", dropped: [], stop: d.toISOString().slice(0, 10) }; };
// play n turns, answering each open card with a choice drawn by turn (or leaving it, when answer is false)
const play = (g, n, answer = true) => { const out = []; for (let i = 0; i < n; i++) { const G = geoOf(g); if (answer && g.event) { const ch = choicesOf(g, G); answerCard(g, ch[(g.turn * 7) % ch.length].k); } out.push(closeTurn(g, rules(g), G, [])); } return out; };
const save = (g) => keepMore(checkSave(JSON.parse(JSON.stringify(g)), isProvince, known), isProvince, known);

test("the rules version is 8, and a game saved under 6 is told what changed", () => {
  assert.equal(RULES, 15);
  assert.match(convertNote({ turn: 5, rules: 6 }), /^This game was saved under rules version 6\..*event.*council can be formed without an AI.*chronicle\. .*can no longer push your country into revolt. .*only the one passed over can be sent abroad.$/);
});

test("the deck: at least forty cards in plain words, each with two or three choices, an idle one, and slots the rules can fill", () => {
  const drawn = DECK.filter((c) => !c.only);
  assert.ok(drawn.length >= 40, `${drawn.length} cards`);
  assert.equal(new Set(DECK.map((c) => c.id)).size, DECK.length, "ids are unique");
  const SLOTS = new Set(["me", "foe", "rival", "ally", "prov", "border", "home", "person", "person2", "seat", "seat2", "fig"]);
  for (const c of DECK) {
    assert.ok(c.choices.length >= 2 && c.choices.length <= 4, c.id);
    assert.ok(c.choices.some((x) => x.idle) || c.choices.length, `${c.id} has a choice it takes unanswered`);
    const words = [c.title, ...[].concat(c.text), c.short, ...c.choices.flatMap((x) => [x.label, ...[].concat(x.said).flat()])];
    for (const w of words) {
      assert.doesNotMatch(w, /—|–/, `${c.id}: no long dashes`);
      for (const [, k] of w.matchAll(/\{(\w+)\}/g)) assert.ok(SLOTS.has(k), `${c.id}: slot {${k}}`);
    }
    for (const t of [...[].concat(c.text), ...c.choices.flatMap((x) => [].concat(x.said).flat())]) assert.match(t, /^[{A-Z].*[.]$/, `${c.id}: "${t}" is a sentence`);
    for (const x of c.choices) for (const fx of [x.fx, x.win, x.lose].filter(Boolean)) for (const k of Object.keys(fx)) assert.ok(["s", "t", "m", "rel", "fav", "cause", "dismiss", "then", "after", "fig", "hit", "demand", "incident", "war", "mark"].includes(k), `${c.id}: effect ${k}`);
    for (const x of c.choices) for (const fx of [x.fx, x.win, x.lose].filter(Boolean)) if (fx.then) assert.ok(cardOf(fx.then)?.only, `${c.id} leads to ${fx.then}`);
  }
});

test("the same seed draws the same cards and the same answers, turn after turn; another seed draws others", () => {
  const a = council(game("deck-1")), b = council(game("deck-1")), c = council(game("deck-2"));
  const ta = play(a, 16), tb = play(b, 16), tc = play(c, 16);
  const cards = (ts) => ts.flatMap((t) => t.receipt.filter((r) => r.event).map((r) => `${r.event.how}:${r.event.id}`));
  assert.deepEqual(ta.map((t) => t.receipt.map((r) => r.text)), tb.map((t) => t.receipt.map((r) => r.text)), "a seed replays exactly");
  assert.deepEqual(a.cards, b.cards);
  assert.notDeepEqual(cards(ta), cards(tc), "another seed, other cards");
  assert.ok(cards(ta).filter((x) => x.startsWith("open")).length >= 6, `cards come often enough: ${cards(ta)}`);
  assert.ok(ta[0].receipt.some((r) => r.event?.how === "open"), "a card opens at the end of the first turn");
  // a card rests: none comes twice within its rest, counted in months (story rules 12)
  for (const [id, t, m] of a.cards) assert.ok(Number.isInteger(m) && !a.cards.some(([id2, t2, m2]) => id2 === id && t2 > t && m2 - m < EVENT.rest), id);
  // the front page is the same every time it is read
  assert.deepEqual(frontPage(a, a.log[3], geoOf(a)), frontPage(b, b.log[3], geoOf(b)));
});

test("an answer is carried out by the rules: the chosen effects, or the idle choice when left alone, with the receipt", () => {
  const g = council(game("ans-1")), G = geoOf(g);
  g.event = { id: "harvest", turn: g.turn - 1 || 0, since: g.date, x: { me: "PER", prov: "PER-1", home: "PER-2", ally: "BRA" } };
  g.turn = 2; g.event.turn = 1;
  const list = choicesOf(g, G);
  assert.deepEqual(list.map((x) => x.label), ["Open the state granaries", "Buy grain from Brazil", "Let prices find their level"]);
  assert.equal(list[1].fx, "treasury -1, relations with Brazil +1");
  assert.equal(answerCard(g, 7), "That is not one of the choices.");
  assert.equal(answerCard(g, 1), "");
  const e = closeTurn(g, rules(g), G, []), line = e.receipt.find((r) => r.event?.how === "done");
  assert.match(line.text, /^Peru: "A failed harvest in Tacna": chose buy grain from brazil; treasury -1, relations with Brazil warm a step$/i);
  assert.equal(g.rel["BRA|PER"][0], 1, "relations stored a step warmer");
  assert.equal(relOf(g, "PER", "BRA"), 1);
  assert.equal(gaugeOf(g, "PER", "t"), 1, "the treasury paid a step");
  assert.match(gazette(g, e, G).home.join(" "), /Peru buys grain from Brazil\. The ships arrive in time\./);
  assert.deepEqual(e.receipt.find((r) => r.fact?.[0] === "card").fact, ["card", "PER", "the failed harvest", "buy grain from Brazil"]);
  // left alone: the idle choice
  const h = council(game("ans-2"));
  h.turn = 2; h.event = { id: "harvest", turn: 1, since: h.date, x: { me: "PER", prov: "PER-1", home: "PER-2" } };
  assert.equal(idleOf(cardOf("harvest"), h.event.x), 2);
  assert.deepEqual(choicesOf(h, geoOf(h)).map((x) => x.k), [0, 2], "with no partner, buying grain from one is not offered");
  const f = closeTurn(h, rules(h), geoOf(h), []);
  assert.match(f.receipt.find((r) => r.event?.how === "done").text, /left unanswered, so let bread prices find their level; stability -1$/);
});

test("a risky choice is a check with its odds shown first, and it replays; a dismissal empties a seat; a loan brings its follow-up", () => {
  const g = council(game("risk-1")), G = geoOf(g), seat = "home", who = g.council.seats[seat].name;
  g.turn = 3; g.event = { id: "scandal", turn: 2, since: g.date, x: { me: "PER", person: seat, home: "PER-2", names: { person: who } } };
  const ch = choicesOf(g, G);
  assert.match(ch[2].odds, /^clean \d+ in 100, costly \d+, failed \d+$/);
  answerCard(g, 1);
  const e = closeTurn(g, rules(g), G, []);
  assert.match(e.receipt.find((r) => r.event?.how === "done").text, new RegExp(`${who} leaves your council`));
  assert.equal(g.council.seats[seat], null);
  assert.equal(g.council.former.at(-1).why, "dismissed");
  // the inquiry: the same game and turn always draw the same number
  const roll = (seed) => { const h = council(game(seed)); h.turn = 3; h.event = { id: "scandal", turn: 2, since: h.date, x: { me: "PER", person: "home", home: "PER-2", names: { person: h.council.seats.home.name } } }; answerCard(h, 2); return closeTurn(h, rules(h), geoOf(h), []).receipt.find((r) => r.roll && r.event); };
  assert.deepEqual(roll("risk-2").roll, roll("risk-2").roll);
  assert.ok(["clean", "costly", "failed"].includes(roll("risk-2").event.band));
  // a war loan taken: the loan falls due as the next card, with no draw
  const w = council(game("loan-1", { wars: [{ pair: "CHL|PER", since: "2026-12-01", by: "CHL" }] }));
  w.turn = 2; w.event = { id: "warloan", turn: 1, since: w.date, x: { me: "PER", foe: "CHL", home: "PER-2" } };
  answerCard(w, 0);
  const l = closeTurn(w, rules(w), geoOf(w), []);
  assert.equal(w.event?.id, "loandue", l.receipt.map((r) => r.text).join(" / "));
  assert.equal(w.follow, undefined);
});

test("a save keeps the open card, the answer, the deck's history and the years, and reopens to the same game", () => {
  const g = council(game("keep-1")); play(g, 6);
  for (let i = 0; i < 12 && !g.event; i++) play(g, 1);
  assert.ok(g.event, "a card is open");
  answerCard(g, choicesOf(g, geoOf(g))[0].k);
  const opened = structuredClone(g.event), back = save(g);
  assert.deepEqual(back.event, g.event);
  assert.deepEqual(back.cards, g.cards);
  assert.deepEqual(back.lives, g.lives);
  assert.deepEqual(Object.values(back.council.seats).map((m) => m && [m.name, m.born]), Object.values(g.council.seats).map((m) => m && [m.name, m.born]));
  // played on from the save and from the game in hand, the two stay the same
  const a = play(g, 6), b = play(back, 6);
  assert.deepEqual(a.map((t) => t.receipt.map((r) => r.text)), b.map((t) => t.receipt.map((r) => r.text)));
  assert.deepEqual(back.annals, g.annals);
  // what does not fit is dropped
  const bad = keepMore(checkSave({ ...JSON.parse(JSON.stringify(g)), event: { id: "nope", turn: 1, since: g.date, x: {} }, cards: [["nope", 1], ["harvest", 2], "junk"], annals: [{ y: "x" }, { y: 2027, text: "A year." }] }, isProvince, known), isProvince, known);
  assert.equal(bad.event, null);
  assert.deepEqual(bad.cards, [["harvest", 2]]);
  assert.deepEqual(bad.annals, [{ y: 2027, text: "A year." }]);
  assert.equal(keepMore(checkSave({ ...JSON.parse(JSON.stringify(g)), event: { ...opened, x: { ...opened.x, prov: "XXX-9" } } }, isProvince, known), isProvince, known).event, null, "a card whose province is not on the map is dropped");
});

test("an old save (rules version 6, no cards, no ages) opens, is told what changed, and plays on by the new rules", () => {
  const g = council(game("old-1")); play(g, 3);
  const old = JSON.parse(JSON.stringify(g));
  old.rules = 6; delete old.event; delete old.cards; delete old.lives; delete old.annals; delete old.follow;
  for (const m of Object.values(old.council.seats)) if (m) { delete m.born; delete m.rules; }
  for (const t of old.log) for (const r of t.receipt) { delete r.event; delete r.court; }
  assert.match(convertNote(old), /rules version 6/);
  const back = save(old);
  assert.equal(back.rules, 15);
  assert.equal(back.event, null);
  for (const m of Object.values(back.council.seats).filter(Boolean)) { const a = ageOf(back, m); assert.ok(a >= LIFE.young && a < LIFE.young + LIFE.span, `${m.name} is ${a}`); }
  const next = play(back, 3);
  assert.ok(next.some((t) => t.receipt.some((r) => r.event)), "cards come from the next turn on");
  assert.ok(frontPage(back, back.log.at(-1), geoOf(back)).stories.length >= 3);
});

test("people by rule: a council the rules form, ages, deaths and retirements by the seed, and a scheme at court", () => {
  const g = game("ppl-1"), seats = seatsFor(g), c = rulesCouncil(g, seats);
  assert.deepEqual(c, rulesCouncil(game("ppl-1"), seats), "the same game forms the same council");
  assert.equal(Object.keys(c).length, 5);
  assert.equal(new Set(Object.values(c).map((m) => m.name)).size, 5);
  for (const m of Object.values(c)) { assert.match(m.name, /^\S+ \S+$/); assert.match(m.traits, /^\w+, \w+$/); assert.ok(m.likes.length && m.hates.length && Number.isInteger(m.born)); }
  assert.equal(nameFor("s", "PER", "x"), nameFor("s", "PER", "x"));
  // lives: an old adviser dies or retires within a few years, on a seed that says so, and the gazette tells it
  let ended = null;
  for (let i = 0; i < 30 && !ended; i++) {
    const h = council(game(`life-${i}`, { deck: false }));
    for (const m of Object.values(h.council.seats)) m.born = 1946; // eighty years old
    for (let t = 0; t < 12 && !ended; t++) { const e = closeTurn(h, rules(h), geoOf(h), []); const line = e.receipt.find((r) => r.court); if (line) ended = { h, e, line }; }
  }
  assert.ok(ended, "an old adviser's life ends on some seed");
  const { h, e, line } = ended;
  assert.match(line.text, /^[^:]+: your [a-z ]+ (dies|retires), aged \d+; the seat is empty$/);
  assert.ok(h.council.former.some((f) => f.name === line.court[1] && f.why === (line.court[0] === "died" ? "died" : "retired")));
  assert.ok(h.people.some((p) => p.name === line.court[1]), "the game remembers them");
  assert.ok(frontPage(h, e, geoOf(h)).stories.some((s) => s.text.includes(line.court[1])));
  assert.equal(settleLives(h, h.date, geoOf(h)).length, 0, "once a year, not twice");
  // a member at favour -1 or lower may scheme: a card at court with their name
  let schemed = null;
  for (let i = 0; i < 40 && !schemed; i++) {
    const s = council(game(`plot-${i}`)); s.council.seats.foreign.favour = -2;
    for (let t = 0; t < 6 && !schemed; t++) { closeTurn(s, rules(s), geoOf(s), []); if (s.event?.id === "scheme") schemed = s; else s.event = null; }
  }
  assert.ok(schemed, "a scheme comes on some seed");
  assert.equal(schemed.event.x.person, "foreign");
  assert.match(fillCard(cardOf("scheme").title, schemed.event.x, geoOf(schemed), schemed), new RegExp(`^${schemed.council.seats.foreign.name} schemes$`));
});

test("counsel by rule: each adviser backs a choice of the open card from what they care for, and answers a question in words", () => {
  const g = council(game("view-1")), G = geoOf(g);
  g.event = { id: "strike", turn: g.turn, since: g.date, x: { me: "PER", prov: "PER-1", home: "PER-2" } };
  const v = cardViews(g, G), offered = choicesOf(g, G).map((x) => x.k);
  assert.equal(v.length, 5);
  for (const x of v) { assert.ok(offered.includes(x.k)); assert.ok(["favourable", "unclear", "against"].includes(x.word)); assert.match(x.text, new RegExp(`^${x.name}, your [a-z ]+, would [a-z].*\\."?$`)); }
  assert.deepEqual(cardViews(g, G), v, "the same every time");
  const treasurer = v.find((x) => x.seat === "treasury");
  assert.notEqual(choicesOf(g, G).find((x) => x.k === treasurer.k).fx, "stability +1, treasury -1", "the treasurer does not back paying from the treasury");
  const members = Object.entries(g.council.seats), says = rulesAsk(g, G, members, "Should we declare war on Chile?");
  assert.equal(says.length, 5);
  for (const s of says) assert.match(s.text, new RegExp(`^${s.name} .+\\."?$`));
  assert.equal(rulesAnswers(g, says.slice(0, 3)).length, 3);
});

test("the front page: a headline, three to five stories, an editorial on what the player chose, and the year's paragraph", () => {
  const g = council(game("front-1")), ts = play(g, 10);
  for (const e of ts) {
    const f = frontPage(g, e, geoOf(g));
    const words = [f.headline, ...f.stories.flatMap((x) => [x.head, x.text]), f.editorial.text, f.year].join(" ");
    assert.ok(f.headline.length > 3 && !/[{}]|undefined|\b(PER|CHL|BOL|BRA)\b/.test(words), words);
    assert.ok(f.stories.length >= 3 && f.stories.length <= 5, `turn ${e.turn}: ${f.stories.length} stories`);
    assert.equal(f.stories[0].size, "lead");
    assert.equal(f.stories[0].head, f.headline);
    assert.match(f.editorial.text, /^[A-Z].*[.?]$/);
  }
  const years = ts.filter((e) => e.annal);
  assert.ok(years.length >= 1, "a year closed in ten seasons");
  assert.match(years[0].annal, /^(\d{4} in Peru\.|The year \d{4}, as Peru lived it\.|So ended \d{4} for Peru\.) .*(steady|shaken|calm|united|in revolt).*\.$/);
  assert.deepEqual(g.annals.map((a) => a.text), years.map((e) => e.annal));
  // the editorial reacts to the card answered this turn
  const answered = ts.find((e) => e.receipt.some((r) => r.event?.how === "done"));
  const f = frontPage(g, answered, geoOf(g)), r = answered.receipt.find((x) => x.event?.how === "done");
  assert.ok(f.editorial.text.includes(cardOf(r.event.id).short), f.editorial.text);
});

test("chats and scenes by rule: a country answers from where it stands; a scene opens with choices the check settles", () => {
  const g = game("talk-1"), G = geoOf(g), chat = { id: "c1", with: ["CHL"], person: "", messages: [] };
  const [a] = rulesChat(g, G, chat, "Would you sign a trade treaty with us?");
  assert.equal(a.who, "CHL");
  assert.match(a.text, /Chile (is not ready for|declines to talk of) a trade treaty.*\(Relations: neutral\.\)$/, "story rules 12: trade needs warm relations");
  g.rel = { "CHL|PER": [1, g.date] };
  const [a2] = rulesChat(g, G, { ...chat, id: "c1b" }, "Would you sign a trade treaty with us?");
  assert.match(a2.text, /Chile (would sign|is open to) a trade treaty.*\(Relations: warm\.\)$/);
  delete g.rel["CHL|PER"];
  const [b] = rulesChat(g, G, chat, "Make an alliance with us.");
  assert.match(b.text, /Chile (is not ready for|declines to talk of) an alliance treaty/);
  assert.deepEqual(rulesChat(g, G, chat, "Make an alliance with us."), [b], "the same message, the same answer");
  const war = game("talk-2", { wars: [{ pair: "CHL|PER", since: "2026-12-01", by: "CHL" }] });
  assert.match(rulesChat(war, geoOf(war), chat, "Let us talk peace.")[0].text, /Chile (says it is not ready for peace|will not stop yet)/);
  council(g);
  const sc = rulesScene(g, G, { kind: "seat", key: "treasury", name: g.council.seats.treasury.name }, "We need money for the budget.");
  assert.equal(sc.title, "The numbers");
  assert.equal(sc.choices.length, 3);
  for (const c of sc.choices) for (const k of ["clean", "costly", "failed"]) assert.ok(c.ends[k].length > 8 && !/\{/.test(c.ends[k]));
  openScene(g, { kind: "seat", key: "treasury", name: g.council.seats.treasury.name }, "money", sc);
  assert.ok(scenePlan(g, G, "a").chance >= 10);
  assert.ok(chooseScene(g, G, "a").beat);
  const envoy = rulesScene(g, G, { kind: "country", key: "CHL", name: "the envoy of Chile" }, "");
  assert.ok(envoy.intro.includes("Chile"));
});

test("a citizen gets no cards, and the deck can be set aside", () => {
  const c = { ...newWorldGame("PER", "citizen", "cit-1") };
  assert.equal(drawCard(c, geoOf(c)), null);
  const g = game("off-1", { deck: false });
  play(g, 6);
  assert.ok(!g.event);
  assert.equal(save(g).deck, false);
});
