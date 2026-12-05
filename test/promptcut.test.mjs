// SPDX-License-Identifier: AGPL-3.0-or-later
// Plan 2.2: the turn prompt's limit comes from the token target, its memory is trimmed a line at a time and the trim
// is said, and a ninth EVENT line is skipped without ending the read of the reply. No AI is asked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { closeTurn, newWorldGame, readWorldReply, trimOf, trimWords, turnCode, worldPrompt, worldPromptOf } from "../src/story/turn.js";
import { LIMIT, MENDS, entryOf } from "../src/story/airun.js";
import { promptLimit } from "../site/ai.js";

const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil" };
const known = (c) => !!NAMES[c], codeOf = (s) => Object.keys(NAMES).find((k) => NAMES[k].toLowerCase() === String(s || "").trim().toLowerCase()) || "";
const P = { "PER-1": { country: "PER", name: "Tacna" }, "CHL-1": { country: "CHL", name: "Arica" }, "BOL-1": { country: "BOL", name: "La Paz" }, "BRA-1": { country: "BRA", name: "Acre" } };
const NB = { "PER-1": ["CHL-1", "BOL-1", "BRA-1"], "CHL-1": ["PER-1", "BOL-1"], "BOL-1": ["PER-1", "CHL-1", "BRA-1"], "BRA-1": ["PER-1", "BOL-1"] };
const geo = (g) => { const owner = (id) => g.owners[id] || P[id].country; return { name: (c) => NAMES[c] || c, place: (id) => P[id], find: (s) => (P[s] ? s : null), owner, neighbours: (id) => NB[id], across: () => [], coastal: () => false, holds: (c) => Object.keys(P).filter((id) => owner(id) === c).length, known, hasCoast: () => false, might: () => 3 }; };
const world = (g, extra = {}) => ({ name: (c) => NAMES[c] || c, neighbours: () => ["CHL", "BOL", "BRA"], size: () => 1, geo: geo(g), places: ["- PER-1 Tacna (PER; own land)"], ...extra });
const ev = (g, i) => `EVENT: ${g.date} | ${["CHL", "BOL", "BRA", "PER"][i % 4]} | Event number ${i + 1}: the ministers argue and the papers take sides over the border roads.`;

test("a ninth EVENT is skipped, not the end of the read: the PERSON and SUMMARY after it are kept, with one note", () => {
  const g = newWorldGame("PER", "nation", "ninth1");
  const r = readWorldReply([`TURN: ${turnCode(g)}`, ...Array.from({ length: 9 }, (_, i) => ev(g, i)), "PERSON: Ana Ostrova | envoy | CHL | Sent to talk about the roads.", "SUMMARY: A month of argument.", "END"].join("\n"), g, known, "2027-01-01", false, codeOf);
  assert.equal(r.events.length, 8);
  assert.deepEqual(r.people.map((p) => p.name), ["Ana Ostrova"]);
  assert.equal(r.summary, "A month of argument.");
  assert.deepEqual(r.dropped, ["more than eight events"]);
  // eleven events, a NEWS and a THREAD after them: still one note, and the rest read
  const r2 = readWorldReply([`TURN: ${turnCode(g)}`, ...Array.from({ length: 11 }, (_, i) => ev(g, i)), "NEWS: a Lima daily | Roads | The roads are argued over.", "THREAD: The border roads | still argued over", "END"].join("\n"), g, known, "2027-01-01", false, codeOf);
  assert.equal(r2.events.length, 8);
  assert.equal(r2.dropped.filter((d) => d === "more than eight events").length, 1);
  assert.equal(r2.news.length, 1);
  assert.equal(r2.threads.length, 1);
});

test("the prompt's limit: the 8,000-token target by default, never above the ceiling, 14,000 for a small model", () => {
  assert.deepEqual(LIMIT, { prompt: 32000, most: 40000, small: 14000 });
  assert.equal(promptLimit({}), 32000);
  assert.equal(promptLimit({ small: true }), 14000);
  const g = newWorldGame("PER", "nation", "limit1");
  // memory to trim: four era lines and threads past the four kept
  g.chron = { eras: [1, 2, 3, 4].map((n) => ({ t0: n, t1: n, from: "2020-01-01", to: "2020-02-01", n: 1, f: [], s: [`Era ${n} was long. ${"x".repeat(80)}`] })), turns: [] };
  g.threads = [1, 2, 3, 4, 5, 6].map((n) => ({ title: `Matter ${n}`, state: "open", t0: n, t: n }));
  const line = `- ${"y".repeat(97)}`, base = worldPrompt(g, world(g, { places: [] }), [], "2027-01-01").length;
  const sized = (n) => Array.from({ length: Math.ceil((n - base) / 100) }, () => line); // a prompt of about n characters
  const plain = worldPromptOf(g, world(g, { places: sized(base + 1000) }), [], "2027-01-01");
  assert.equal(plain.trim.lines, 0, "a short prompt trims nothing");
  assert.equal(trimOf(g), null);
  const mid = worldPromptOf(g, world(g, { places: sized(32300) }), [], "2027-01-01");
  assert.ok(mid.trim.eras > 0 && mid.trim.threads === 0 && mid.text.length <= 32000, `${mid.text.length}`);
  const roomy = worldPromptOf(g, world(g, { places: sized(32300), limit: 39000 }), [], "2027-01-01");
  assert.equal(roomy.trim.lines, 0, "a larger limit, up to the ceiling, is kept");
  const capped = worldPromptOf(g, world(g, { places: sized(40300), limit: 1e6 }), [], "2027-01-01");
  assert.ok(capped.trim.lines > 0 && capped.text.length <= 40000, "never above 40,000");
  // a limit nothing can meet trims all it may, and no further: the four most recent threads stay
  const most = worldPromptOf(g, world(g, { limit: 1 }), ["Hold the line."], "2027-01-01");
  assert.deepEqual(most.trim, { eras: 4, people: 0, threads: 2, lines: 6 });
  assert.match(most.text, /THREADS \(matters still open in the story\)\n- Matter 6[^\n]*\n- Matter 5[^\n]*\n- Matter 4[^\n]*\n- Matter 3[^\n]*\n\n/);
  assert.equal(worldPrompt(g, world(g, { limit: 1 }), ["Hold the line."], "2027-01-01"), most.text);
  assert.equal(trimWords(most.trim), "memory trimmed to fit: 4 era lines, 2 threads");
  assert.equal(trimWords({ eras: 0, people: 1, threads: 0, lines: 1 }), "memory trimmed to fit: 1 person");
});

test("a trim is said: the reply carries it, the turn's Left out notes it, and the AI log may count it", () => {
  const g = newWorldGame("PER", "nation", "trim1");
  g.chron = { eras: [1, 2, 3].map((n) => ({ t0: n, t1: n, from: "2020-01-01", to: "2020-02-01", n: 1, f: [], s: [`Era ${n}.`] })), turns: [] };
  worldPrompt(g, world(g), [], "2027-01-01");
  const head = worldPrompt(g, world(g), [], "2027-01-01").length;
  worldPrompt(g, world(g, { limit: head - 1 }), [], "2027-01-01");
  assert.deepEqual(trimOf(g), { eras: 1, people: 0, threads: 0, lines: 1 });
  const r = readWorldReply([`TURN: ${turnCode(g)}`, ev(g, 0), "SUMMARY: A quiet month.", "END"].join("\n"), g, known, "2027-01-01", false, codeOf);
  assert.deepEqual(r.trim, { eras: 1, people: 0, threads: 0, lines: 1 });
  assert.deepEqual(r.dropped, [], "a trim is not a fault in the reply");
  const e = closeTurn(g, r, geo(g), []);
  assert.deepEqual(e.dropped, ["memory trimmed to fit: 1 era line"]);
  assert.equal(trimOf(g), null, "the next turn starts with no trim");
  assert.equal(entryOf({ why: [MENDS.trimmed(3)] }).why, "3 lines of memory trimmed to fit the prompt");
  assert.equal(entryOf({ why: ["memory trimmed to fit: 3 era lines"] }).why, "", "only the fixed words");
});

test("the bench reports what each prompt kept: no trim on Late 2026 at turn 50, and the small-model limit trims a line at a time", async () => {
  const { bench, keptOf } = await import("../tools/prompt-bench.mjs");
  assert.deepEqual(keptOf("CHRONICLE (x)\n- 2020-01 to 2020-02, turns 1 to 1: a\n- 2020-02-01 to 2020-03-01: b\n\nPEOPLE (x)\n- nobody yet\n\nTHREADS (x)\n- T: open\n\nSAID THIS TURN (x)\n- nothing", { eras: 2, people: 0, threads: 3 }),
    { eras: [1, 2], people: [0, 0], threads: [1, 3] });
  const late = bench({ turns: 50, ids: ["late-2026"] }).rows[0];
  assert.ok(!late.error, late.error);
  assert.equal(late.trimmed, 0, "no turn trimmed");
  assert.deepEqual(Object.values(late.kept).map(([k, h]) => k === h), [true, true, true]);
  const small = bench({ turns: 12, ids: ["late-2026"], limit: 14000 }).rows[0];
  assert.ok(small.trimmed > 0 && small.kept.threads[0] >= Math.min(4, small.kept.threads[1]), JSON.stringify(small.kept));
});
