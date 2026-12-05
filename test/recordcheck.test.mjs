// SPDX-License-Identifier: AGPL-3.0-or-later
// Plan 2.3 (ruling 183 (3)): the story record's checks read clause by clause, and the third check, "states". Lines come
// from test/fixtures/record-lines.json: every forbidden line is left out by the check it names, no good line is left
// out. Every reply here is a mock: no key, no call.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { THIN, newWorldGame, readWorldReply, turnCode } from "../src/story/turn.js";
import { remember } from "../src/story/events.js";
import { settlePromises } from "../src/story/promises.js";
import { clausesOf, statesIn } from "../src/story/recordcheck.js";
import { MENDS, entryOf } from "../src/story/airun.js";

const FIX = JSON.parse(readFileSync(new URL("./fixtures/record-lines.json", import.meta.url), "utf8"));
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil", ARG: "Argentina" };
const P = Object.fromEntries(Object.keys(NAMES).map((c) => [`${c}-1`, { name: c, country: c }]));
const known = (c) => !!NAMES[c], name = (c) => NAMES[c] || c, codeOf = (s) => Object.keys(NAMES).find((c) => NAMES[c].toLowerCase() === String(s).toLowerCase()) || "";
const geo = (g) => ({ name, place: (id) => P[id], find: (s) => (P[s] ? s : null), owner: (id) => g.owners[id] || P[id].country, neighbours: () => [], across: () => [], coastal: () => false, all: Object.keys(P), holds: () => 1, known, hasCoast: () => false, might: () => 3 });
function game() {
  const g = newWorldGame("PER", "nation", "record-check");
  g.might = { PER: 3, CHL: 3, BOL: 2, BRA: 5, ARG: 4 };
  remember(g, { name: "Ana Ruiz", role: "the late treasurer", country: "PER", line: "died in 2027, aged 71", status: "dead" });
  remember(g, { name: "Tomas Vidal", role: "former marshal", country: "PER", line: "retired in 2028", status: "retired" });
  remember(g, { name: "Iva Rojas", role: "treasurer", country: "PER", line: "careful with money" });
  g.pacts = [{ kind: "peace", a: "CHL", b: "PER", since: "2026-12-01" }];
  settlePromises(g, [], g.date, geo(g));
  g.wars = [{ pair: "BOL|CHL", since: "2026-06-01" }];
  g.treaties = [{ pair: "BRA|PER", kind: "trade", since: "2025-01-01" }];
  g.held = { "CHL-1": ["BOL", "2027-01"] }; // story rules 13's shape (plan 1.2): held, not annexed
  return g;
}
const G = game();
/** One narrator line read as an EVENT: { kept, why: the check that left it out, or "" }. */
function readLine(at, line, moves = []) {
  const r = readWorldReply([`TURN: ${turnCode(G)}`, ...moves, `EVENT: ${G.date} | ${at} | ${line}`].join("\n"), G, known, "2027-03-01", false, codeOf, name);
  const why = Object.entries(r.left).filter(([, n]) => n > 0).map(([k]) => k).join(",");
  return { kept: r.events.length === 1, why, dropped: r.dropped };
}

test("clauses: a line splits at stops, semicolons, but and yet", () => {
  assert.deepEqual(clausesOf("One thing; another, but a third. And yet a fourth"), ["One thing", "another", "a third", "And", "a fourth"]);
});

test("the plan's two light tests: both left out now, as both passed before", () => {
  assert.deepEqual(readLine("PER", "The late Ana Ruiz was mourned as Ana Ruiz signed the decree."), { kept: false, why: "dead", dropped: ['a line left out because it names Ana Ruiz, who has died (died in 2027): "The late Ana Ruiz was mourned as Ana Ruiz signed the decree."', THIN] });
  const r = readLine("PER", "Peru would never break its pact, yet its army crossed into Chile.");
  assert.equal(r.why, "pact");
  assert.match(r.dropped[0], /tells of war between (?:Peru and Chile|Chile and Peru), who are bound by a pact of non-aggression/);
});

test(`the fixture: ${FIX.forbidden.length} forbidden lines all left out by the right check`, () => {
  const wrong = FIX.forbidden.map((x) => ({ ...x, got: readLine(x.at, x.line) })).filter((x) => x.got.kept || x.got.why !== x.check);
  assert.deepEqual(wrong.map((x) => `${x.line} -> ${x.got.why || "kept"}`), []);
});

test(`the fixture: ${FIX.good.length} good lines, none left out`, () => {
  const dropped = FIX.good.map((x) => ({ ...x, got: readLine(x.at, x.line) })).filter((x) => !x.got.kept);
  assert.deepEqual(dropped.map((x) => `${x.line} -> ${x.got.why || x.got.dropped.join("; ")}`), []);
});

test("states: a move in the reply lets the line stand, and the reason is in plain words", () => {
  assert.equal(readLine("BOL", "Bolivia and Chile made peace at a ceremony in La Paz.", ["MOVE: m1 | 0 | BOL | PEACE | CHL | -"]).kept, true, "a PEACE move proposes it: the rules judge the move");
  assert.equal(readLine("ARG", "Argentina and Brazil signed a defence pact in Buenos Aires.", ["MOVE: m1 | 0 | ARG | TREATY | BRA | defence"]).kept, true);
  assert.equal(statesIn(G, "Bolivia and Chile made peace.", "", [], name), "it says the war between Bolivia and Chile is over; the rules hold it open, and no move proposes peace");
  assert.equal(statesIn(G, "Argentina and Brazil signed an alliance.", "", [], name), "it says Brazil and Argentina signed a treaty; the rules hold none between them, and no move proposes one");
  // the press may be wrong: only the narrator is held to the record
  const r = readWorldReply([`TURN: ${turnCode(G)}`, "NEWS: a La Paz daily | Peace at last! | Bolivia and Chile made peace, the paper says."].join("\n"), G, known, "2027-03-01", false, codeOf, name);
  assert.equal(r.news.length, 1);
  assert.equal(entryOf({ why: [MENDS.states(2)] }).why, "2 lines telling a state the record does not hold left out");
});
