// SPDX-License-Identifier: AGPL-3.0-or-later
// beta-1 review S7 and web 3-4: with no AI, what the rules write is read as the game. Rules-only turns on the real map, in
// several countries and seeds, must read as plain sentences: no codes, no sums, no signed numbers, no dates as numbers, no
// placeholder names, and nothing that contradicts itself. The answers a card or a suggestion gives are checked the same way.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { closeTurn, newWorldGame } from "../src/story/turn.js";
import { gazette } from "../src/story/gazette.js";
import { suggest } from "../src/story/suggest.js";
import { PRESETS } from "../src/story/presets.js";
import { answerWords, count, listWords, reason, shownText } from "../src/story/answers.js";
import { treatyAnswer } from "../src/story/relations.js";
import { peaceAnswer } from "../src/story/war.js";
import { headline } from "../src/story/missiontext.js";
import { BREAKAWAY, nameFor } from "../src/story/polity.js";

/** What must never reach a player as words: a country or province code, a sum, a signed number, an ISO date, a placeholder. */
export const LEAK = /\([A-Z]{3}\)|\b[A-Z]{3}-\d+\b|(?:^|\s)[+-]\d|: -?\d+\b|needing \d|\d{4}-\d{2}|\bundefined\b|\bnull\b|\bNaN\b|[{}]|'s (?:Republic|Commonwealth|League|Free State|Confederation|Union)\b|\bthe (?:Colonel|Governor|Mayor|Judge|Captain|Tribune|Deputy|Preacher) of\b|\bin unseen\b|\bout clean: /;
const CODE = /\b(?!USA\b|UAE\b)[A-Z]{3}\b/;

const world = JSON.parse(readFileSync(new URL("../maps/world.json", import.meta.url), "utf8"));
const provinces = new Map(world.provinces.map((p) => [p.id, p])), nb = new Map([...provinces.keys()].map((id) => [id, []])), base = {};
for (const [a, b] of world.neighbours) { nb.get(a).push(b); nb.get(b).push(a); }
for (const p of world.provinces) base[p.country] = (base[p.country] || 0) + 1;
const geoOf = (g) => {
  const owner = (id) => g.owners[id] || provinces.get(id).country;
  const holds = (c) => { let n = base[c] || 0; for (const [id, o] of Object.entries(g.owners)) { if (provinces.get(id).country === c) n--; if (o === c) n++; } return n; };
  return { name: (c) => g.lands?.[c]?.name || world.countries[c] || c, place: (id) => provinces.get(id), find: (s) => (provinces.has(s) ? s : null), owner, neighbours: (id) => nb.get(id), across: () => [], coastal: () => false,
    holds, known: (c) => c in base || !!g.lands?.[c], all: [...provinces.keys()], hasCoast: () => false, might: (c) => g.might?.[c] };
};
const later = (d, months) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCMonth(x.getUTCMonth() + months); return x.toISOString().slice(0, 10); };

/** Every sentence a player reads from a rules-only game: suggestions, the gazette, the news. */
function play(who, seed, turns, months) {
  const g = newWorldGame(who, "nation", seed, { scenario: PRESETS[0] }), said = [];
  for (let t = 0; t < turns; t++) {
    const G = geoOf(g);
    for (const s of suggest(g, G)) said.push(["a suggestion", `${shownText(s.text)} ${s.note}`]);
    const e = closeTurn(g, { rules: true, moves: [], events: [], news: [], summary: "", dropped: [], stop: later(g.date, months) }, G, []), z = gazette(g, e, geoOf(g));
    for (const s of [...z.home, ...z.abroad, ...z.front]) said.push([`the gazette, turn ${e.turn}`, s]);
  }
  return { g, said };
}

test("rules-only turns read as plain sentences: no codes, sums, signed numbers, dates as numbers or placeholder names", () => {
  let n = 0;
  for (const who of ["POL", "UKR", "CHL", "NGA"]) for (const seed of ["plain-a", "plain-b"]) {
    const { said } = play(who, seed, 10, 12);
    for (const [where, s] of said) {
      n++;
      assert.doesNotMatch(s, LEAK, `${who}/${seed}, ${where}: ${s}`);
      assert.doesNotMatch(s.replace(/\bOdds: .*$/, ""), CODE, `${who}/${seed}, ${where}: a code in "${s}"`);
      assert.match(s, /^[A-Z"].*[.!]$/, `${who}/${seed}, ${where}: a whole sentence: ${s}`);
    }
  }
  assert.ok(n > 200, `${n} sentences read`);
});

test("a quiet turn at home with a beat does not say that nothing happened", () => {
  for (const seed of ["beat-1", "beat-2", "beat-3", "beat-4", "beat-5", "beat-6"]) {
    const { said } = play("POL", seed, 8, 12);
    const turns = new Map();
    for (const [where, s] of said) if (where.startsWith("the gazette")) turns.set(where, [...(turns.get(where) || []), s]);
    for (const [where, list] of turns) if (list.some((s) => /^Nothing troubled|passes quietly|is an easy one/.test(s))) assert.ok(!list.some((s) => /debt|scandal|storm|strike|envoy|riot|lender/i.test(s)), `${where}: ${list.join(" ")}`);
  }
});

test("a country's answer in words: who answers, what, and why for and against, with names and no numbers", () => {
  const name = (c) => ({ POL: "Poland", UKR: "Ukraine", RUS: "Russia", CHL: "Chile" })[c] || c;
  const no = { ok: false, parts: [["relations cool", -2], ["a much stronger partner", 1], ["3 pledges already given", -2]] };
  assert.equal(answerWords(no, { who: "Ukraine", what: "a defence treaty", asker: "Poland", name }), "Ukraine would refuse a defence treaty: relations are cool and Poland already gives three pledges of defence, though Poland is much the stronger.");
  assert.equal(answerWords({ ok: true, parts: [["relations neutral", 0]] }, { who: "Chile", what: "a trade treaty", asker: "Poland", name }), "Chile would agree to a trade treaty: relations are neutral, and that is enough.");
  assert.equal(answerWords({ ok: false, parts: [["relations neutral", 0]] }, { who: "Chile", what: "a defence treaty", asker: "Poland", name }), "Chile would refuse a defence treaty: relations are only neutral.");
  assert.equal(answerWords({ ok: false, parts: [["a treaty with its enemy RUS", -3]] }, { who: "Ukraine", what: "an alliance treaty", asker: "Poland", name }), "Ukraine would refuse an alliance treaty: Poland is bound by treaty to Russia, its enemy.");
  assert.equal(answerWords({ ok: false, parts: [] }, { who: "Russia", what: "peace", asker: "Poland", name, none: "it has no reason yet to stop fighting" }), "Russia would refuse peace: it has no reason yet to stop fighting.");
  assert.equal(answerWords({ ok: true, parts: [["might 5 against 3", 2]] }, { who: "Chile", what: "pay a yearly tribute", verb: true, asker: "Poland", name }), "Chile would agree to pay a yearly tribute: Poland is the stronger.");
  assert.equal(answerWords({ ok: false, parts: [["its treasury empty", -2]] }, { who: "Chile", what: "pay a yearly tribute", verb: true, asker: "Poland", name }), "Chile would refuse to pay a yearly tribute: its treasury is empty.");
  assert.equal(answerWords({ ok: true, parts: [["relations warm", 2]] }, { who: "Chile", what: "a trade treaty", asker: "Poland", name, short: true }), "Chile would agree: relations are warm.");
  assert.equal(reason("weary of war 2 of 4", 2, "Poland", name), "it is growing weary of the war");
  assert.equal(reason("weary of war 4 of 4", 4, "Poland", name), "it is worn out by the war");
  assert.equal(count(3), "three"); assert.equal(count(12), "12");
  assert.equal(listWords(["a", "b", "c"]), "a, b and c");
  assert.equal(shownText("Propose a trade treaty to Chile (CHL)."), "Propose a trade treaty to Chile.");
  assert.equal(shownText("Attack Arica (CHL-1), led by our generals, steady."), "Attack Arica, led by our generals, steady.");
  // every label the rules can give comes out as words: a real game's answers, every pair beside Poland, every kind
  const g = newWorldGame("POL", "nation", "answers-1", { scenario: PRESETS[0] }), G = geoOf(g);
  for (const c of ["UKR", "BLR", "RUS", "DEU", "CZE", "SVK", "LTU"]) for (const kind of ["trade", "defence", "alliance"]) {
    const a = treatyAnswer(g, "POL", c, kind, (x) => g.might?.[x] || 3), s = answerWords(a, { who: G.name(c), what: kind, asker: "Poland", name: G.name });
    assert.doesNotMatch(s, LEAK, s); assert.doesNotMatch(s, CODE, s); assert.doesNotMatch(s, /\d/, s);
  }
  const p = answerWords(peaceAnswer(g, "POL", "RUS"), { who: "Russia", what: "peace", asker: "Poland", name: G.name });
  assert.doesNotMatch(p, /\d|needing/, p);
});

test("a mission's report line reads as a sentence, and breakaway countries take names of our own", () => {
  const rec = { who: "Ember", kind: "scout", grade: 1, beats: [{ key: "m:1:2:enter", band: "clean" }, { key: "m:1:2:task2", band: "clean" }, { key: "m:1:2:leave", band: "costly" }] };
  assert.equal(headline("x", rec, "Belarus"), "Ember's scouting mission in Belarus succeeded at a cost: slipped in unseen, copied the papers at the second try and got out, but was seen");
  assert.equal(headline("x", { ...rec, grade: 3, beats: [{ key: "m:1:2:enter", band: "failed" }] }, "Belarus"), "Ember's scouting mission in Belarus ended in disaster: was turned back at the border, and Ember was caught");
  const g = newWorldGame("POL", "nation", "names-1", { scenario: PRESETS[0] }), seen = new Set();
  for (let i = 0; i < 40; i++) { const n = nameFor({ ...g, lands: Object.fromEntries([...seen].map((x, j) => [`Q${j}`, { name: x }])) }, { id: `POL-${i}`, who: "a rebel colonel" }, "Lublin", "2030-01-01"); assert.ok(!seen.has(n), n); seen.add(n); assert.doesNotMatch(n, LEAK); assert.doesNotMatch(n, /Lublin/); }
  assert.equal(BREAKAWAY.length, new Set(BREAKAWAY).size);
});
