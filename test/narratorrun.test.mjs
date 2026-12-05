// SPDX-License-Identifier: AGPL-3.0-or-later
// The narrator run (tools/narrator-run.mjs, plan 2.1, ruling 183), against a stand-in AI only: no key, no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FORMAT, costOf, mockFetch, narratorRun, summaryText } from "../tools/narrator-run.mjs";
import { benchWorlds } from "../tools/prompt-bench.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const worlds = benchWorlds(ROOT), KEY = "sk-test-not-a-real-key-0000";
const temp = () => mkdtempSync(path.join(os.tmpdir(), "capo-narrator-test-"));
const price = { in: 1, out: 4, cached: 0.1 };

test("a run writes a transcript outside the repository and a summary of counts, with no story text and no key", async () => {
  const out = temp(), summaryFile = path.join(temp(), "reports", "run.json");
  try {
    // a real run's path (key, cap, price), with the stand-in answering in place of the network: a refusal on call 2, a failure on call 3
    const s = await narratorRun({ scenario: "late-2026", turns: 4, service: "openai", model: "test-model", key: KEY, cap: 1, price, out, worlds, fetch: mockFetch({ refuseOn: [2], failOn: [3] }), summaryFile, now: () => new Date("2026-12-04T00:00:00Z") });
    assert.equal(s.format, FORMAT);
    assert.deepEqual(s.turns, { asked: 4, played: 4, answered: 2, rules: 2 });
    assert.deepEqual(s.outcomes, { ok: 2, repaired: 0, refused: 1, failed: 1 });
    assert.equal(s.rows[1].why, "unmatched");
    assert.equal(s.rows[2].why, "busy");
    assert.ok(s.tokens.cached > 0 && s.tokens.cachedShare > 0, "cached tokens are read and counted");
    assert.ok(s.cost > 0 && s.cost < 1);
    assert.equal(s.date, "2026-12-04");
    const files = readdirSync(out).sort();
    assert.deepEqual(files, ["summary.json", "transcript.jsonl"]);
    const lines = readFileSync(path.join(out, "transcript.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(lines.length, 3, "a transcript line for each reply that came back");
    assert.match(lines[0].prompt, /You write one turn/);
    const said = readFileSync(path.join(out, "summary.json"), "utf8");
    assert.equal(readFileSync(summaryFile, "utf8"), said);
    for (const text of [lines[0].reply.split("\n")[1].split("|").at(-1).trim(), "Mara Ostrova", "You write one turn", "I can't help"]) assert.ok(!said.includes(text), `no story text in the summary: ${text}`);
    for (const f of [...files.map((f) => path.join(out, f)), summaryFile]) assert.ok(!readFileSync(f, "utf8").includes(KEY), `no key in ${f}`);
    assert.match(summaryText(s), /4 of 4 turns played\.\nAnswered 2, mended 0, refused 1, failed 1; the rules moved the world on 2\./);
  } finally { rmSync(out, { recursive: true, force: true }); rmSync(path.dirname(path.dirname(summaryFile)), { recursive: true, force: true }); }
});

test("a run refuses to start without a key, a cap, a price, or with its out folder inside the repository", async () => {
  const out = temp(), o = { scenario: "late-2026", turns: 1, service: "openai", model: "m", key: KEY, cap: 1, price, out, worlds, fetch: mockFetch() };
  try {
    await assert.rejects(narratorRun({ ...o, key: "" }), /No key: set CAPO_AI_KEY/);
    await assert.rejects(narratorRun({ ...o, cap: 0 }), /No spending cap/);
    await assert.rejects(narratorRun({ ...o, price: undefined, root: out }), /No price known/);
    await assert.rejects(narratorRun({ ...o, out: path.join(ROOT, "tmp-run") }), /outside the repository/);
    await assert.rejects(narratorRun({ ...o, service: "nowhere" }), /No service/);
    assert.deepEqual(readdirSync(out), [], "nothing written by a refused run");
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test("the cap stops the run before a turn that could pass it", async () => {
  const out = temp();
  try {
    // a turn's worst case: about 4,000 tokens in and 1,800 out, so about 0.0112 dollars at this price
    const s = await narratorRun({ scenario: "late-2026", turns: 10, service: "openai", model: "test-model", key: KEY, cap: 0.025, price, out, worlds, fetch: mockFetch() });
    assert.ok(s.turns.played >= 1 && s.turns.played < 10, `${s.turns.played} played`);
    assert.match(s.stopped, /^the cap: the next turn could cost up to /);
    assert.ok(s.cost <= 0.025);
  } finally { rmSync(out, { recursive: true, force: true }); }
  assert.equal(costOf({ in: 1000, cached: 400, out: 100 }, price), (600 * 1 + 400 * 0.1 + 100 * 4) / 1e6);
});

test("--mock needs no key, cap or price", async () => {
  const out = temp();
  try {
    const s = await narratorRun({ scenario: "world-throne", turns: 2, mock: true, out, worlds });
    assert.deepEqual([s.service, s.model, s.turns.answered], ["openai", "stand-in", 2]);
  } finally { rmSync(out, { recursive: true, force: true }); }
});
