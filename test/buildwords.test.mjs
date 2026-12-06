// SPDX-License-Identifier: AGPL-3.0-or-later
// The words of story rules 14 (plan capo-improve.md 1.3 to 1.5, phase 3, lane C): building, coin, might, tempers and
// aims, intents, rank, ambitions held, the age and a fall, in every era; the gazette, front page and year read the
// tags; the rule chat answers "what are you building" and "what do you want"; the council speaks to building.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newWorldGame } from "../src/story/turn.js";
import { gazette } from "../src/story/gazette.js";
import { frontPage, noteYear } from "../src/story/front.js";
import { buildCounsel, rulesAsk, rulesCouncil, voiceOf as speaker } from "../src/story/lives.js";
import { seatsFor } from "../src/story/talk.js";
import { rulesChat, topicOf } from "../src/story/rulestalk.js";
import { outOfEra, voiceOf } from "../src/story/voice.js";
import { yearOf, newLedger, mightParts, begin, settleProjects } from "../src/story/develop.js";
import { TEMPER_IDS, AIMS, intentOf } from "../src/story/tempers.js";
import { ageState, holdState, yearStanding, rankOf, leaning } from "../src/story/score.js";
import * as W from "../src/story/buildwords.js";

const P = { "PER-1": { name: "Tacna", country: "PER" }, "PER-2": { name: "Lima", country: "PER" }, "PER-3": { name: "Cusco", country: "PER" }, "CHL-1": { name: "Arica", country: "CHL" }, "CHL-2": { name: "Iquique", country: "CHL" }, "BOL-1": { name: "La Paz", country: "BOL" }, "BRA-1": { name: "Acre", country: "BRA" } };
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil" };
const geoOf = (g) => ({ name: (c) => NAMES[c] || c, place: (id) => P[id], owner: (id) => g.owners?.[id] || P[id]?.country, all: Object.keys(P), home: (c) => `${c}-2`, neighbours: () => [], holds: () => 3, might: () => 3 });
const START = { ancient: "0300-01-01", medieval: "0912-03-01", early: "1700-01-01", industrial: "1914-06-01", modern: "2026-12-01" };
const gameAt = (start, seed = "words") => newWorldGame("PER", "nation", seed, { scenario: { id: "t", start, opening: "" } });
const OLD_MARKS = /\b(criers?|balladeers?|tavern talk|the crown|heralds|moneylenders|stallholders|the host|realms?)\b/i;
const VOICES = ["bold", "proud", "careful", "sharp", "warm", "blunt", "plain"];

/** Every rules-14 line the words file writes, for one game. */
function everyLine(g, G) {
  const ledger = newLedger(6, 2), b = begin(ledger, "fort", { provinces: 3, id: "PER-1", place: "Tacna" }, { works: 1, forts: 0 }, 100);
  const y = yearOf({ ...ledger, army: 1 }, { "PER-1": { works: 2 }, "PER-2": { works: 3 } }, ["PER-1", "PER-2"], [], { trade: 1, wars: 1 });
  const parts = mightParts({ army: 2, works: 9, worksStart: 6 }), r = { rank: 3, of: 41, total: 52 };
  const st = yearStanding({ PER: { land: 3, works: 6, treaties: 2 }, CHL: { land: 4 }, BOL: { land: 1 } });
  const lines = [];
  for (const kind of ["works", "fort", "army", "fleet"]) {
    lines.push(W.projectName(g, kind), W.begunSentence(g, G, "PER", { kind, id: "PER-1" }), W.doneSentence(g, G, "CHL", { kind, id: "CHL-1", level: 2 }), W.projectLine(g, G, { kind, id: "PER-1", due: 112, to: 2 }, { coin: 2 }));
    for (const v of VOICES) lines.push(...W.buildQuotes(v, kind), ...W.buildQuotes(v, kind, true));
  }
  for (const v of VOICES) lines.push(...W.buildQuotes(v, "none"), ...W.buildQuotes(v, "none", true));
  lines.push(b.line, W.stoppedSentence(g, G, "PER", { kind: "fort", id: "PER-1" }, "CHL"), W.stoppedSentence(g, G, "PER", { kind: "works", id: "PER-3" }));
  lines.push(W.coinLine(g, 11), W.coinLine(g, 0), W.yearSumLine(g, G, "PER", y), W.yearSentence(g, G, "PER", y), W.yearSentence(g, G, "PER", { sum: { parts: [["wars", -2]], net: -2 }, coin: 3, step: 0 }));
  lines.push(W.mightLine(g, G, "PER", parts), W.mightLine(g, G, "PER", [["army raised", 1]]), W.raisedSentence(g, G, "PER", 2), W.raisedSentence(g, G, "PER", 1));
  for (const t of TEMPER_IDS) lines.push(W.temperName(g, t), W.temperSentence(g, G, "CHL", t), W.temperCardLine(g, t, "What was ours", 2, 4), W.motiveSentence(g, t));
  for (const a of AIMS) lines.push(W.aimSentence(g, G, "CHL", a, { have: 1, need: 3 }));
  for (const kind of ["war", "demand", "treaty"]) lines.push(W.intentSentence(g, G, { country: "CHL", kind, on: "PER", press: 4, why: "Revanchist: land that was its own" }, { why: true }));
  lines.push(W.intentSentence(g, G, { country: "CHL", kind: "build", on: "fort", press: 2, why: "" }));
  lines.push(W.rankLabel(g, r), W.standingLine(g, G, "PER", rankOf(st.table, "PER"), st.parts.PER), ...[[1, null], [3, 5], [5, 3], [3, 3]].map(([n, was]) => W.rankSentence(g, G, "PER", { rank: n, of: 41, total: 9 }, was)));
  lines.push(W.leanSentence(g, G, "PER", leaning({ rank: 2 })), W.leanSentence(g, G, "PER", leaning({ land: 8, landStart: 6 })));
  lines.push(W.holdLine(g, "A ring of friends", holdState("friends", 0, 12, 30)), W.holdLine(g, "A ring of friends", holdState("friends", 0, null, 30), { have: 2, need: 3 }), W.holdLine(g, "A ring of friends", holdState("friends", 0, 10, 60)));
  for (const grade of ["gold", "silver", "bronze"]) lines.push(W.metSentence(g, G, "PER", "A ring of friends", grade));
  lines.push(W.slipSentence(g, G, "PER", "A trading power"));
  const from = g.date, y25 = `${String(Number(from.slice(0, 4)) + 25).padStart(4, "0")}${from.slice(4)}`;
  lines.push(W.ageLine(g, ageState(from, 25, from)), W.ageLine(g, ageState(from, 25, y25, from)), W.ageLine(g, ageState(from, null, from)));
  const rk = W.reckoning(g, G, { me: "PER", years: 25, rank: { rank: 3, of: 41 }, was: 9, top: "BRA", met: [{ title: "A ring of friends", grade: "silver" }], fell: true });
  const rk1 = W.reckoning(g, G, { me: "PER", years: 25, rank: { rank: 1, of: 41 }, was: null, top: "PER", met: [] });
  lines.push(rk.head, rk.text, rk1.head, rk1.text);
  lines.push(W.fallSentence(g, G, "PER", "nation"), W.fallSentence(g, G, "PER", "leader"), W.fallHead(g, "nation"), W.fallHead(g, "leader"));
  return lines;
}

test("every rules-14 line in each era: 300, 912, 1700, 1914, 2026 and an undated invented world, none with a forbidden word", () => {
  const games = Object.entries(START).map(([era, d]) => [era, gameAt(d)]);
  const fable = gameAt("", "fable"); fable.world = { setting: {} }; fable.opened = ""; fable.log = []; fable.date = "0001-01-01";
  for (const [era, g] of [...games, ["fable", fable]]) {
    const v = voiceOf(g), G = geoOf(g), lines = everyLine(g, G);
    for (const l of lines) assert.ok(typeof l === "string" && l.length > 2 && !/undefined|\{|\}|NaN/.test(l), `${era}: "${l}"`);
    const leaks = lines.map((l) => [outOfEra(v, l), l]).filter(([w]) => w.length);
    assert.deepEqual(leaks, [], `${era} (${v.era})`);
    if (v.tier === "new") assert.deepEqual(lines.filter((l) => OLD_MARKS.test(l)), [], `${era} sounds old`);
    if (v.tier === "old") assert.ok(lines.some((l) => /realms|walls|levy|purse/.test(l)), `${era} has no old words`);
  }
});

test("the same matter told in 912, 1914 and 2026: walls and a levy, regiments or divisions, ranks among realms or nations", () => {
  const say = (d) => { const g = gameAt(d), G = geoOf(g); return { g, G, w: (k) => W.begunSentence(g, G, "PER", { kind: k, id: "PER-1" }) }; };
  const a = say(START.medieval), b = say(START.industrial), c = say(START.modern);
  assert.match(a.w("fort"), /walls at Tacna/); assert.match(b.w("fort"), /fortifications at Tacna/);
  assert.match(a.w("works"), /roads and mills in Tacna|millwrights go to Tacna/); assert.match(c.w("works"), /roads, rail and ports in Tacna/);
  assert.match(a.w("army"), /levy|the host/); assert.match(c.w("army"), /army|divisions/);
  assert.equal(W.rankLabel(a.g, { rank: 3, of: 41 }), "Third of 41 realms");
  assert.equal(W.rankLabel(c.g, { rank: 3, of: 41 }), "Ranked 3 of 41 among nations");
  assert.equal(W.rankLabel(gameAt(START.early), { rank: 3, of: 41 }), "Ranked 3 of 41 among the powers");
  assert.equal(W.temperName(a.g, "revanchist"), "Bent on what was lost"); assert.equal(W.temperName(c.g, "revanchist"), "Revanchist");
  assert.match(W.temperCardLine(c.g, "revanchist", "What was ours", 2, 4), /^Temper: Revanchist\. Aim: What was ours, 2 of 4\.$/);
  assert.match(W.fallSentence(a.g, a.G, "PER"), /council of Peru|council of Peru is cast down|Two years scorned/);
  assert.match(W.fallSentence(c.g, c.G, "PER", "leader"), /citizen/);
  assert.match(W.yearSumLine(c.g, c.G, "PER", { sum: { parts: [["works", 2], ["wars", -1]], net: 1 }, coin: 11, step: 2 }), /^The year's (accounts|sum) for Peru: its works \+2, its wars -1: \+1 in all; the treasury stands sound, at 11 coin\.$/);
  assert.match(W.yearSumLine(a.g, a.G, "PER", { sum: { parts: [["works", 2]], net: 2 }, coin: 11, step: 2 }), /roads and mills \+2/);
  assert.match(W.mightLine(c.g, c.G, "PER", [["army raised", 1], ["its works", 1]]), /stands 2 above its table, from an army raised \+1 and its works \+1\. That is the most/);
  assert.match(W.holdLine(c.g, "A ring of friends", holdState("friends", 0, 12, 30)), /^A ring of friends: held 1 of 3 years\.$/);
  assert.match(W.holdLine(c.g, "A ring of friends", holdState("friends", 0, 10, 60)), /met, with gold/);
});

const G0 = (g) => geoOf(g);
test("the gazette, front page and year read rules 14's tags; a rival's temper says why it moved", () => {
  const g = gameAt(START.modern, "tags"), G = G0(g);
  const receipt = [
    { ok: true, country: "PER", build: { how: "begin", kind: "fort", id: "PER-1" }, text: "Peru: begins a fort in Tacna" },
    { ok: true, country: "PER", build: { how: "done", kind: "works", id: "PER-2", level: 2 }, text: "Peru: works grow in Lima" },
    { ok: true, country: "PER", build: { how: "stopped", kind: "works", id: "PER-3", by: "CHL" }, text: "Peru: works in Cusco stop" },
    { ok: true, country: "CHL", build: { how: "done", kind: "army", level: 2 }, text: "Chile: the army is raised" },
    { ok: true, country: "PER", year: { sum: { parts: [["works", 2], ["wars", -1]], net: 1 }, coin: 11, step: 2 }, text: "Peru: the year's sum" },
    { ok: true, country: "CHL", year: { sum: { parts: [], net: 0 }, coin: 10, step: 2 }, text: "Chile: the year's sum" },
    { ok: true, standing: { rank: 3, of: 41, total: 52, was: 5 }, text: "Peru: ranked 3 of 41" },
    { ok: true, verb: "WAR", country: "BOL", temper: "revanchist", fact: ["war", "BOL", "BRA"], text: "Bolivia: declares war on Brazil" },
    { ok: true, country: "PER", hold: { how: "met", title: "A ring of friends", grade: "silver" }, text: "Peru: ambition met" },
  ];
  const entry = { turn: 5, from: "2027-12-01", to: "2028-01-01", receipt }, z = gazette(g, entry, G), all = [...z.home, ...z.abroad].join(" ");
  assert.match(all, /Peru begins fortifications at Tacna|Engineers of Peru start work on fortifications at Tacna/);
  assert.match(all, /roads, rail and ports are finished in Lima|Lima is richer/);
  assert.match(all, /Chile (stands in|holds) Cusco|Cusco stops/);
  assert.match(all, /It can grow no larger by building/);
  assert.match(all, /accounts close in credit for Peru|more money than it began/);
  assert.match(all, /Peru rises to third among nations, from fifth|climbs to third of 41/);
  assert.match(all, /It wants back land that was once its own\./);
  assert.match(all, /A ring of friends/);
  assert.doesNotMatch(all, /Chile ends the year/, "a rival's year is not told");
  const fp = frontPage(g, entry, G);
  assert.match(fp.headline, /Peru reaches its goal|Done: Peru/);
  g.log = [{ turn: 4, from: "2027-11-01", to: "2027-12-01", receipt: [] }, entry];
  const year = noteYear(g, entry, G);
  assert.match(year, /finished roads, rail and ports in Lima/);
  assert.match(year, /third among nations|third of 41/);
  // a fall leads the page, in the era's words, and the papers write about it
  const fall = { turn: 6, from: "2028-01-01", to: "2028-02-01", receipt: [{ ok: true, country: "PER", fall: { mode: "nation" }, text: "Peru: the government falls" }, { ok: true, country: "PER", build: { how: "begin", kind: "works", id: "PER-2" }, text: "x" }] };
  const f2 = frontPage(g, fall, G);
  assert.equal(f2.headline, "The government falls");
  assert.match(f2.editorial.text, /fall|fallen|gone/i);
  const old = gameAt(START.medieval, "tags"), f3 = frontPage(old, fall, geoOf(old));
  assert.equal(f3.headline, "The council is cast down");
  assert.deepEqual(outOfEra(voiceOf(old), [f3.headline, f3.editorial.text, ...f3.stories.map((s) => s.text)].join(" ")), []);
  // a project begun is the editorial's matter on a quiet turn
  const quiet = { turn: 7, from: "2028-02-01", to: "2028-03-01", receipt: [{ ok: true, country: "PER", build: { how: "begin", kind: "fort", id: "PER-1" }, text: "x" }] };
  assert.match(frontPage(g, quiet, G).editorial.text, /fortifications at Tacna/i);
});

test("the rule chat: 'what are you building' from the ledger, 'what do you want' from the temper and aim, older games as before", () => {
  const chat = (c) => ({ id: "b1", with: [c], person: "", messages: [] });
  assert.equal(topicOf("What are you building?"), "build"); assert.equal(topicOf("Are you fortifying the border?"), "build"); assert.equal(topicOf("What do you want?"), "intent");
  const g = gameAt(START.modern, "chat"), G = G0(g);
  g.ledgers = { CHL: { ...newLedger(4), running: [{ kind: "fort", id: "CHL-1", from: 0, due: 9 }, { kind: "army", from: 0, due: 12 }] }, BOL: newLedger(2) };
  g.tempers = { CHL: ["revanchist", "restore"], BOL: ["merchant", "trade"] };
  assert.match(rulesChat(g, G, chat("CHL"), "What are you building?")[0].text, /fortifications at Arica and a larger army/);
  assert.match(rulesChat(g, G, chat("BOL"), "What are you building?")[0].text, /nothing/);
  const want = rulesChat(g, G, chat("CHL"), "What do you want?", { aimOf: () => ({ have: 1, need: 2 }), intentOf: () => ({ country: "CHL", kind: "war", on: "PER", press: 5, why: "" }) })[0].text;
  assert.match(want, /back the land that was once its own\. By its own count, 1 of 2\. (Chile is weighing war on Peru|In Chile, there is talk of war with Peru)\./);
  assert.match(rulesChat(g, G, chat("BRA"), "What do you want?")[0].text, /^Brazil (says it wants quiet borders|answers that its aims are its own)/, "no temper: the old answer");
  const h = gameAt(START.modern, "chat");
  assert.match(rulesChat(h, G0(h), chat("CHL"), "What are you building?")[0].text, /^Chile (says what it builds is its own affair|answers that it builds what any country builds)/);
  const m = gameAt(START.medieval, "chat"); m.ledgers = g.ledgers; m.tempers = g.tempers;
  const said = rulesChat(m, G0(m), chat("CHL"), "What are you building?")[0].text;
  assert.match(said, /walls at Arica and a greater levy/); assert.deepEqual(outOfEra(voiceOf(m), said), []);
});

test("the council on building: each voice has two sure lines and one torn line a kind, and each adviser's quote follows the project backed", () => {
  for (const v of VOICES) {
    const all = W.BUILD_KINDS.flatMap((k) => { assert.equal(W.buildQuotes(v, k).length, 2); assert.equal(W.buildQuotes(v, k, true).length, 1); return [...W.buildQuotes(v, k), ...W.buildQuotes(v, k, true)]; });
    assert.equal(new Set(all).size, all.length, `${v}: a line said twice`);
    for (const l of all) assert.match(l, /^[A-Z].*[.!?]$/);
  }
  const open = [{ kind: "works", id: "PER-2" }, { kind: "fort", id: "PER-1" }, { kind: "army" }];
  let n = 0, war = 0, peace = 0;
  for (let i = 0; i < 20; i++) {
    const g = gameAt(START.modern, `council-${i}`); g.council = { seats: rulesCouncil(g, seatsFor(g)), trusted: null, former: [] };
    for (const [atWar, tally] of [[false, (x) => { peace += x; }], [true, (x) => { war += x; }]]) {
      const views = buildCounsel(g, geoOf(g), open, { atWar });
      assert.equal(views.length, 5);
      for (const v of views) {
        const q = /In their words: "(.*)"$/.exec(v.text)[1], m = g.council.seats[v.seat];
        assert.ok([...W.buildQuotes(speaker(m), v.kind), ...W.buildQuotes(speaker(m), v.kind, true)].includes(q), `${v.kind}: ${q}`);
        assert.ok(open.some((o) => o.kind === v.kind) || v.kind === "none");
        n++;
      }
      tally(views.filter((v) => v.kind === "fort" || v.kind === "army").length);
    }
    const asked = rulesAsk(g, geoOf(g), Object.entries(g.council.seats), "Should we build a fort at Tacna?");
    for (const s of asked) { const q = /In their words: "(.*)"$/.exec(s.text)[1], vo = speaker(g.council.seats[s.seat]); assert.ok([...W.buildQuotes(vo, s.word === "against" ? "none" : "fort"), ...W.buildQuotes(vo, s.word === "against" ? "none" : "fort", true)].includes(q), q); }
  }
  assert.equal(n, 200); assert.ok(war > peace, `forts and the army at war ${war}, at peace ${peace}`);
  const old = gameAt(START.medieval, "council-0"); old.council = { seats: rulesCouncil(old, seatsFor(old)), trusted: null, former: [] };
  const said = buildCounsel(old, geoOf(old), open, { atWar: true }).map((v) => v.text).join(" ");
  assert.deepEqual(outOfEra(voiceOf(old), said), []);
});

test("intents from tempers.js and finished projects from develop.js read as words, every temper and kind", () => {
  const g = gameAt(START.modern, "intents"), G = G0(g);
  for (const t of TEMPER_IDS) {
    const it = intentOf("CHL", t, { aim: "grow", have: 0, need: 3, base: { grudge: -2, edge: 2 }, neighbours: [{ code: "PER", rel: -3, lead: 4, own: true, treaty: "", war: false }, { code: "BOL", rel: 1, lead: 0, treaty: "" }], open: "works" });
    if (it) assert.match(W.intentSentence(g, G, it), /^(Chile|In Chile|Envoys of Chile)/);
  }
  let ledger = newLedger(3), dev = { "PER-1": { works: 1, forts: 0 } };
  ledger = begin(ledger, "fort", { provinces: 3, id: "PER-1", place: "Tacna" }, dev["PER-1"], 0).ledger;
  const s = settleProjects(ledger, dev, 9);
  assert.match(W.doneSentence(g, G, "PER", s.done[0]), /Tacna/);
  const lost = settleProjects(begin(newLedger(3), "works", { provinces: 3, id: "PER-3", place: "Cusco" }, { works: 0, forts: 0 }, 0).ledger, dev, 3, () => false);
  assert.match(W.stoppedSentence(g, G, "PER", lost.stopped[0], "CHL"), /Cusco/);
});
