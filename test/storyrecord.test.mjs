// SPDX-License-Identifier: AGPL-3.0-or-later
// The story record's Capo pilot (story rules 11, ruling 178, after ruling 172 and docs/plans/coda-ledger.md section
// 10): a death is a status, the dead are kept past forty as tombstones, no PERSON line changes them, promises are
// recorded and settled by rule, and a reply's lines are checked for the dead and for war between pact partners. Every
// AI reply here is a mock: no key, no call.
import { test } from "node:test";
import assert from "node:assert/strict";
import { closeTurn, newWorldGame, readWorldReply, turnCode } from "../src/story/turn.js";
import { PEOPLE, deadIn, isGone, notePeople, forget } from "../src/story/people.js";
import { remember } from "../src/story/events.js";
import { pactWar, settlePromises, keepPromises } from "../src/story/promises.js";
import { keepMore } from "../src/story/more.js";
import { checkSave, convertNote } from "../src/story/saves.js";
import { RULES } from "../src/story/check.js";
import { entryOf, MENDS } from "../src/story/airun.js";

const P = { "PER-1": { name: "Tacna", country: "PER" }, "PER-2": { name: "Lima", country: "PER" }, "CHL-1": { name: "Arica", country: "CHL" }, "CHL-2": { name: "Santiago", country: "CHL" }, "BOL-1": { name: "La Paz", country: "BOL" }, "BOL-2": { name: "Oruro", country: "BOL" } };
const NB = { "PER-1": ["PER-2", "CHL-1", "BOL-1"], "PER-2": ["PER-1"], "CHL-1": ["PER-1", "CHL-2", "BOL-1"], "CHL-2": ["CHL-1"], "BOL-1": ["PER-1", "CHL-1", "BOL-2"], "BOL-2": ["BOL-1"] };
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia" }, MIGHT = { PER: 3, CHL: 3, BOL: 2 };
const known = (c) => !!NAMES[c], isProvince = (id) => !!P[id], name = (c) => NAMES[c] || c, codeOf = (s) => Object.keys(NAMES).find((c) => NAMES[c].toLowerCase() === String(s).toLowerCase()) || "";
const geoOf = (g) => { const owner = (id) => g.owners[id] || P[id].country; return { name, place: (id) => P[id], find: (s) => (P[s] ? s : null), owner, neighbours: (id) => NB[id], across: () => [], coastal: () => false, all: Object.keys(P), home: (c) => `${c}-2`, holds: (c) => Object.keys(P).filter((id) => owner(id) === c).length, known, hasCoast: () => false, might: (c) => MIGHT[c] }; };
const save = (g) => keepMore(checkSave(JSON.parse(JSON.stringify(g)), isProvince, known), isProvince, known);
const dead = (g) => { remember(g, { name: "Ana Ruiz", role: "the late treasurer", country: "PER", line: "died in 2027, aged 71", status: "dead" }); return g; };
const read = (g, lines, to = "2027-03-01") => readWorldReply([`TURN: ${turnCode(g)}`, ...lines].join("\n"), g, known, to, false, codeOf, name);
const pact = (g) => { g.pacts = [{ kind: "peace", a: "CHL", b: "PER", since: "2026-12-01" }]; settlePromises(g, [], g.date, geoOf(g)); return g; };

test("story rules 11, and a game saved under 10 opens, is told what changed, and keeps its dead as dead", () => {
  assert.equal(RULES, 13);
  assert.match(convertNote({ rules: 10 }), /^This game was saved under rules version 10\. .*dead and retired stay so.*promises.*Left out\.$/);
  assert.equal(convertNote({ rules: 13 }), "");
  const g = newWorldGame("PER", "nation", "old-ten");
  g.rules = 10; g.people = [{ name: "Ana Ruiz", role: "the late treasurer", country: "PER", line: "died in 2027, aged 71", first: 1, seen: 1 }, { name: "Luis Paz", role: "former marshal", country: "PER", line: "", first: 1, seen: 1 }, { name: "Eva Lima", role: "envoy", country: "PER", line: "", first: 1, seen: 1 }];
  const s = save(g);
  assert.deepEqual(s.people.map((p) => p.status), ["dead", "retired", undefined], "a death told only in the role is read once into a status");
  assert.equal(s.rules, 13);
});

test("gap 1 and 3: a death is a status, and a later PERSON line cannot change the role back", () => {
  const g = dead(newWorldGame("PER", "nation", "gap-one"));
  assert.equal(g.people[0].status, "dead");
  const r = read(g, [`EVENT: ${g.date} | PER | Crowds gather in Lima to hear the budget read out in full.`, "PERSON: Ana Ruiz | treasurer | PER | back at her desk, as sharp as ever"]);
  assert.equal(r.people.length, 0, "the PERSON line is left out");
  assert.match(r.dropped.join(" "), /it would change Ana Ruiz, whom the rules hold as dead or retired: "PERSON: Ana Ruiz/);
  notePeople(g, { turn: 2, events: [], news: [], receipt: [] }, [{ name: "Ana Ruiz", role: "treasurer", country: "PER", line: "alive" }]);
  assert.equal(g.people[0].role, "the late treasurer", "even handed straight to notePeople, nothing changes");
  remember(g, { name: "Ana Ruiz", role: "a figure on a card", country: "PER", line: "seen" });
  assert.equal(g.people[0].role, "the late treasurer", "a rules line with no status leaves the dead as they were");
});

test("gap 2: past forty the dead become tombstones, still checked; the living are forgotten as before", () => {
  const g = dead(newWorldGame("PER", "nation", "gap-two"));
  for (let i = 0; i < PEOPLE.held + 5; i++) { g.turn = i + 2; remember(g, { name: `Person Number${i}`, role: "clerk", country: "PER", line: "" }); }
  assert.equal(g.people.length, PEOPLE.held);
  assert.ok(!g.people.some((p) => p.name === "Ana Ruiz"), "she left the forty");
  assert.deepEqual(g.tombs.map((t) => [t.name, t.status]), [["Ana Ruiz", "dead"]], "but is kept as a tombstone; the forgotten clerks are not");
  assert.ok(isGone(g, "ana ruiz"));
  assert.match(deadIn(g, "Ana Ruiz signs the new budget."), /names Ana Ruiz, who has died \(died in 2027\)/);
  const s = save(g);
  assert.deepEqual(s.tombs.map((t) => t.name), ["Ana Ruiz"], "tombstones survive a save");
  const h = dead(newWorldGame("PER", "nation", "forget"));
  forget(h, h.people[0]);
  assert.equal(h.people.length, 0); assert.equal(h.tombs[0].name, "Ana Ruiz", "the player's Forget keeps a tombstone too");
});

test("the dead-names check: a line naming the dead as acting is left out and listed; words of memory pass", () => {
  const g = dead(newWorldGame("PER", "nation", "names"));
  g.council = { seats: { trusted: null }, trusted: "treasurer" };
  const r = read(g, [
    `EVENT: ${g.date} | PER | Ana Ruiz announces a new tax on silver exports from the southern mines.`,
    `EVENT: ${g.date} | PER | Thousands attend the funeral of Ana Ruiz in Lima, and the bells ring all day.`,
    `EVENT: ${g.date} | CHL | Santiago's markets rise on news of a copper deal with foreign buyers.`,
    "NEWS: a Lima daily | Ruiz to stand for congress | The treasurer's allies say she will run.",
    "NEWS: a Lima daily | Lima remembers Ana Ruiz | A year on, her memory is honoured in the square.",
    "SUMMARY: Ana Ruiz steers Peru through a quiet month.",
  ]);
  assert.deepEqual(r.events.map((e) => e.text.slice(0, 20)), ["Thousands attend the", "Santiago's markets r"]);
  assert.deepEqual(r.news.map((n) => n.headline), ["Lima remembers Ana Ruiz"], "a surname alone counts when no living person shares it");
  assert.equal(r.summary, "");
  assert.equal(r.left.dead, 3);
  assert.match(r.dropped[0], /^a line left out because it names Ana Ruiz, who has died \(died in 2027\): "Ana Ruiz announces/);
  // a living person who shares the surname: the surname alone no longer counts
  g.people.push({ name: "Carlos Ruiz", role: "mayor", country: "PER", line: "", first: 1, seen: 1 });
  assert.equal(read(g, ["SUMMARY: Mayor Ruiz opens the new bridge in Lima."]).summary, "Mayor Ruiz opens the new bridge in Lima.");
  assert.equal(read(g, ["SUMMARY: Ana Ruiz opens the new bridge in Lima."]).summary, "", "the full name still counts");
});

test("promises: pacts and tribute are recorded and settled by rule; a broken pact is a broken promise", () => {
  const g = newWorldGame("PER", "nation", "promises"), geo = geoOf(g);
  g.pacts = [{ kind: "peace", a: "CHL", b: "PER", since: "2026-12-01" }, { kind: "tribute", a: "PER", b: "BOL", since: "2026-12-01" }];
  settlePromises(g, [], g.date, geo);
  assert.deepEqual(g.promises.map((p) => [p.id, p.kind, p.from, p.to, p.due, p.status]), [["p1", "not-attack", "CHL", "PER", "2031-12-01", "open"], ["p2", "pay", "BOL", "PER", "2036-12-01", "open"]]);
  settlePromises(g, [], "2027-01-01", geo);
  assert.equal(g.promises.length, 2, "recorded once");
  // Chile declares war: the pact goes (pacts.js), and the promise is broken
  g.pacts = g.pacts.filter((p) => p.kind !== "peace"); g.wars = [{ pair: "CHL|PER", since: "2027-02-01" }];
  const lines = settlePromises(g, [], "2027-02-01", geo);
  assert.equal(g.promises[0].status, "broken");
  assert.match(lines[0].text, /^A promise broken: Chile and Peru: not to attack each other/);
  assert.deepEqual(keepPromises(JSON.parse(JSON.stringify(g)), known), { promises: g.promises, promiseN: 2 }, "a save keeps them whole");
});

test("promises: a card answer makes one, settled on its due day by its test", () => {
  const g = newWorldGame("PER", "nation", "cards"), geo = geoOf(g);
  g.wars = [{ pair: "BOL|PER", since: "2026-12-01" }];
  settlePromises(g, [{ event: { how: "done", id: "weary", k: 0, x: { foe: "BOL" } } }, { event: { how: "done", id: "police", k: 2, x: {} } }], "2027-01-01", geo);
  assert.deepEqual(g.promises.map((p) => [p.kind, p.due, p.status]), [["end-war", "2028-01-01", "open"], ["hold-review", "2028-01-01", "open"]]);
  settlePromises(g, [{ event: { how: "done", id: "police", k: 0, x: {} } }], "2027-06-01", geo);
  assert.equal(g.promises[1].status, "kept", "the raise keeps the promised review");
  g.wars = [];
  settlePromises(g, [], "2028-01-01", geo);
  assert.equal(g.promises[0].status, "kept", "no war with Bolivia on the due day");
});

test("the promises check: war told between pact partners is left out, unless a move proposes it or it is denied", () => {
  const g = pact(newWorldGame("PER", "nation", "pact-check"));
  const r = read(g, [
    `EVENT: ${g.date} | CHL | Chilean columns cross the border into Tacna as the war with Peru begins.`,
    `EVENT: ${g.date} | PER | Peru and Chile reaffirm their pact, and neither will attack the other.`,
    `EVENT: ${g.date} | BOL | Bolivia holds elections, and the new president promises reform in La Paz.`,
    "SUMMARY: Peru and Chile go to war over the southern desert.",
  ]);
  assert.equal(r.events.length, 2);
  assert.equal(r.summary, "");
  assert.equal(r.left.pact, 2);
  assert.match(r.dropped[0], /^a line left out because it tells of war between Chile and Peru, who are bound by a pact of non-aggression, and no move proposes it: "Chilean columns/);
  const moved = read(g, ["MOVE: m1 | 0 | CHL | WAR | PER | -", `EVENT: ${g.date} | CHL | Chilean columns cross the border into Tacna as the war with Peru begins.`]);
  assert.equal(moved.events.length, 1, "a WAR move in the same reply lets the line stand: the rules judge the move");
  g.wars = [{ pair: "BOL|CHL", since: "2026-12-01" }];
  assert.equal(pactWar(g, "Peru and Chile watch the war in Bolivia closely.", "", [], name), "", "a sentence about a war with a third country passes");
  assert.equal(read(g, ["NEWS: a Santiago daily | War with Peru! | The paper says the troops are ready."]).news.length, 1, "the press may be wrong: only the narrator is held to the pact");
});

test("the AI log counts each new check's drops, in fixed words", () => {
  assert.equal(entryOf({ turn: 3, task: "turn", outcome: "repaired", why: [MENDS.dropped(3), MENDS.dead(2), MENDS.pact(1)] }).why, "3 lines of the reply left out by the reader; 2 lines naming the dead or retired left out; 1 line telling war between pact partners left out");
});

test("the no-AI tier keeps the same record: a pact found by the rules alone is a promise, and a dead adviser stays dead", () => {
  const g = newWorldGame("PER", "nation", "no-ai"), geo = geoOf(g);
  g.pacts = [{ kind: "peace", a: "BOL", b: "PER", since: g.date }];
  closeTurn(g, { rules: true, moves: [], events: [], news: [], summary: "", dropped: [], stop: "2027-03-01" }, geo, []);
  assert.ok(g.promises.filter((p) => p.kind === "not-attack").length >= 1, "story rules 12: neutral neighbours may sign pacts of their own too");
  assert.match(String(g.log.at(-1).summary), /./, "the gazette still tells the turn");
});
