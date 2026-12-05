// SPDX-License-Identifier: AGPL-3.0-or-later
// This game's AI log (src/story/airun.js, site/airun.js) and the prompt-size bench (tools/prompt-bench.mjs).
// Every request goes to a stand-in fetch: no real service is called, and every key is a fake.
import { test } from "node:test";
import assert from "node:assert/strict";

class Shelf { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } clear() { this.m.clear(); } dump() { return JSON.stringify([...this.m]); } }
for (const k of ["localStorage", "sessionStorage"]) Object.defineProperty(globalThis, k, { value: new Shelf(), configurable: true, writable: true });
const { ask, forgetKeys, loadRoute, setKey } = await import("../site/ai.js");
const { airunHost, logCalls, logOf, logRules, runPart } = await import("../site/airun.js");
const { CEILING, MENDS, OUTCOMES, TARGET, entriesFor, entryOf, logFile, logText, stats, summary, summaryWords, tokensOf } = await import("../src/story/airun.js");
const { bench, benchText, sections } = await import("../tools/prompt-bench.mjs");

const FAKE = "sk-test-FAKE-0000-not-a-real-key";
const PROMPT = "SECRET-PROMPT-WORDS: the player marches on the capital at dawn.";
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const OK = (text, usage = { prompt_tokens: 40, completion_tokens: 8 }) => json({ choices: [{ message: { content: text }, finish_reason: "stop" }], ...(usage && { usage }) });
function serve(by) {
  globalThis.fetch = async (url) => { const host = new URL(url).host, list = by[host] || by["*"], a = list.length > 1 ? list.shift() : list[0]; return typeof a === "function" ? a() : a.clone(); };
}
const game = { id: "g1test", turn: 3, player: "PER" };
const fresh = () => { localStorage.clear(); sessionStorage.clear(); forgetKeys(); airunHost({ game: () => game }); };
const route = (more = {}) => { const r = { ...loadRoute(), route: "address", preset: "openrouter", model: "openrouter/free", ...more }; for (const p of ["openrouter", "groq"]) setKey({ ...r, preset: p }, FAKE); return r; };
const noWait = { sleep: async () => {} };
/** One ask, its attempts collected as the game page collects them. */
async function asked(r, o = {}) {
  const tried = [];
  try { return { text: await ask(r, PROMPT, null, { kind: "turn", onCall: (x) => tried.push(x), ...noWait, ...o }), tried }; } catch (e) { return { error: e, tried }; }
}
const clean = (s) => { assert.ok(!s.includes("SECRET-PROMPT-WORDS"), "no prompt text"); assert.ok(!s.includes(FAKE) && !/sk-test/.test(s), "no key"); };

test("each outcome: answered, mended, refused, fell back to the rules and failed", async () => {
  fresh();
  // answered, with the service's own counts
  serve({ "openrouter.ai": [OK("TURN: t3\nEND")] });
  let a = await asked(route());
  assert.equal(a.tried.length, 1);
  let [x] = logCalls("turn", a.tried, { outcome: "ok", why: "" });
  assert.deepEqual([x.turn, x.task, x.service, x.model, x.tokensIn, x.tokensOut, x.estimated, x.outcome, x.cost], [3, "turn", "openrouter", "openrouter/free", 40, 8, { in: false, out: false }, "ok", null]);
  assert.equal(x.size, PROMPT.length, "the prompt's size, not its words");
  // mended: lines left out by the reader, and the counts estimated when the service gives none
  serve({ "openrouter.ai": [OK("TURN: t3\nEND", null)] });
  a = await asked(route());
  [x] = logCalls("turn", a.tried, { outcome: "repaired", why: MENDS.dropped(2) });
  assert.deepEqual([x.outcome, x.why, x.tokensIn, x.estimated], ["repaired", "2 lines of the reply left out by the reader", tokensOf(PROMPT), { in: true, out: true }]);
  // mended: the allowance was refused, and Capo asked again without it
  serve({ "openrouter.ai": [json({ error: { message: "max_tokens is too large" } }, 400), OK("TURN: t3\nEND")] });
  a = await asked(route());
  const two = logCalls("turn", a.tried, { outcome: "ok" });
  assert.deepEqual(two.map((e) => e.outcome), ["failed", "repaired"]);
  assert.match(two[1].why, /asked again without the allowance/);
  // refused: the safety filter
  serve({ "openrouter.ai": [json({ choices: [{ message: { content: "" }, finish_reason: "content_filter" }] })] });
  a = await asked(route());
  assert.equal(a.error?.kind, "filter");
  [x] = logCalls("turn", a.tried);
  assert.deepEqual([x.outcome, x.why], ["refused", "the service's safety filter stopped the reply"]);
  // failed: too many requests on the only route, then a backup answers (the first is failed, the second answered)
  serve({ "openrouter.ai": [json({ error: { message: "slow down" } }, 429)], "api.groq.com": [OK("TURN: t3\nEND")] });
  a = await asked(route({ backups: [{ preset: "groq", model: "llama-3.3-70b-versatile" }] }));
  const fell = logCalls("turn", a.tried, { outcome: "ok" });
  assert.deepEqual(fell.map((e) => [e.service, e.outcome, e.why]), [["openrouter", "failed", "too many requests"], ["groq", "ok", MENDS.backup]]);
  // failed before reaching a service: no key
  forgetKeys();
  serve({ "*": [OK("x")] });
  a = await asked({ ...loadRoute(), route: "address", preset: "groq", model: "llama-3.3-70b-versatile" });
  [x] = logCalls("turn", a.tried);
  assert.deepEqual([x.outcome, x.why, x.ms, x.tokensIn], ["failed", "the key was refused", 0, 0]);
  // a reply that was not for this turn, then the rules moved the world
  [x] = logCalls("turn", [{ service: "groq", model: "m", size: 10, tokensIn: 3, tokensOut: 2, ms: 5, result: "ok" }], { outcome: "failed", why: MENDS.unmatched });
  assert.equal(x.outcome, "failed");
  [x] = logRules();
  assert.deepEqual([x.outcome, x.why, x.service, x.tokensIn], ["rules", MENDS.rules, "", 0]);
  const log = logOf();
  for (const k of Object.keys(OUTCOMES)) assert.ok(log.some((e) => e.outcome === k), k);
  clean(localStorage.dump());
});

test("an entry keeps only its own fields and fixed words: no prompt, reply or key gets in", () => {
  const e = entryOf({ turn: 2, task: "chat", service: "openrouter", model: FAKE + " " + PROMPT, size: 9, tokensIn: 5, tokensOut: 1, ms: 20, outcome: "ok", why: [PROMPT, "too many requests", FAKE], prompt: PROMPT, key: FAKE, reply: "the reply" });
  assert.deepEqual(Object.keys(e).sort(), ["at", "cached", "cost", "estimated", "model", "ms", "outcome", "service", "size", "task", "tokensIn", "tokensOut", "turn", "why"]);
  assert.equal(e.model, "", "a model name with spaces is not a model name");
  assert.equal(e.why, "too many requests");
  clean(JSON.stringify(e));
  assert.equal(entryOf({ service: "Bad Name!", outcome: "nonsense", task: "x" }).service, "");
  assert.equal(entryOf({ outcome: "nonsense" }).outcome, "failed");
  assert.equal(entryOf({ cost: 0.0123456789 }).cost, 0.012346);
  assert.deepEqual(entriesFor(1, "turn", []), []);
});

test("totals and averages against the 8,000 target and the 10,000 ceiling, in plain words", () => {
  assert.deepEqual(stats([1, 2, 3, 4, 100]), { n: 5, mean: 22, p95: 100, max: 100 });
  assert.deepEqual(stats([]), { n: 0, mean: 0, p95: 0, max: 0 });
  const list = [3000, 9000, 12000].map((t, i) => ({ turn: i + 1, task: "turn", service: "groq", model: "m", tokensIn: t, tokensOut: 400, ms: 2000, outcome: "ok" }));
  const s = summary([...list, { turn: 4, task: "turn", outcome: "rules" }, { turn: 4, task: "chat", tokensIn: 100, outcome: "ok", estimated: { in: true } }]);
  assert.deepEqual([s.calls, s.turnCalls, s.turnsPlayed, s.perTurn.mean, s.perTurn.max, s.over.target, s.over.ceiling, s.outcomes.rules, s.estimated, s.cost], [5, 4, 4, 8000, 12000, 2, 1, 1, 1, null]);
  const words = summaryWords(s).join(" ");
  assert.match(words, /A turn sent about 8,000 tokens on average: under the 8,000 target\. The largest sent 12,000: over the 10,000 ceiling\. 2 turn calls were over the target, 1 over the ceiling\./);
  assert.match(words, /Fell back to the rules: 1\./);
  assert.match(words, /Capo knows no price/);
  assert.deepEqual(summaryWords(summary([])), ["No AI calls in this game yet."]);
  assert.equal(TARGET, 8000); assert.equal(CEILING, 10000);
});

test("Save the log: a file through the bridge in the app, text to copy on the web; neither holds a prompt or a key", async () => {
  fresh();
  serve({ "openrouter.ai": [OK("TURN: t3\nEND")] });
  const a = await asked(route());
  logCalls("turn", a.tried, { outcome: "ok" });
  logRules();
  const file = logFile(logOf(), game), text = logText(logOf());
  assert.equal(file.format, "capo-ai-log"); assert.equal(file.entries.length, 2); assert.equal(file.summary.calls, 2);
  clean(JSON.stringify(file)); clean(text);
  assert.match(text, /\nTurn\tTask\tService/);

  class N { constructor(tag) { this.tag = tag; this.kids = []; this.attrs = {}; this.dataset = {}; this.style = {}; this.textContent = ""; } append(...k) { this.kids.push(...k); } replaceChildren(...k) { this.kids = k; } setAttribute(k, v) { this.attrs[k] = v; } }
  globalThis.document = { createElement: (t) => new N(t) };
  const find = (parts, k) => { for (const p of parts) { if (p?.dataset?.k === k) return p; const f = p?.kids && find(p.kids, k); if (f) return f; } return null; };
  const words = (n) => (typeof n === "string" ? n : `${n.textContent} ${(n.kids || []).map(words).join(" ")}`);
  try {
    // the app: written as a save of kind ailog
    const wrote = [];
    const app = { info: async () => ({ can: ["saves.write", "saves.list"] }), saves: { write: async (...w) => { wrote.push(w); return { id: "ailog/x.json" }; } } };
    let parts = runPart({ bridge: app });
    assert.match(parts.map(words).join(" "), /This game's AI log[\s\S]*2 AI calls in this game/);
    await find(parts, "run-save").onclick();
    assert.equal(wrote.length, 1);
    assert.equal(wrote[0][0], "ailog"); assert.match(wrote[0][1], /^capo-ai-log-g1test-turn-3$/);
    clean(JSON.stringify(wrote));
    // the web: the text, shown to copy
    let copied = "";
    Object.defineProperty(globalThis, "navigator", { value: { clipboard: { writeText: async (t) => { copied = t; } } }, configurable: true });
    parts = runPart({ bridge: { info: async () => ({ can: ["saves.write", "saves.read"] }), saves: { write: async () => assert.fail("no download on the web") } } });
    await find(parts, "run-save").onclick();
    assert.match(copied, /^This game's AI log: PER, turn 3/);
    clean(copied);
    const pre = parts.find((p) => p.tag === "pre");
    assert.equal(pre.hidden, false); assert.equal(pre.textContent, copied);
    // no game in hand: says so
    airunHost({ game: () => null });
    assert.match(runPart().map(words).join(" "), /No game in hand/);
  } finally { delete globalThis.document; }
});

test("the prompt bench: a small run builds real turn prompts and measures them with the app's estimate", () => {
  const b = bench({ turns: 2, ids: ["today", "world-throne"] });
  assert.equal(b.rows.length, 2);
  for (const r of b.rows) {
    assert.ok(!r.error, r.error);
    assert.equal(r.tokens.length, 2);
    assert.ok(r.stats.mean > 1000 && r.stats.max <= CEILING, `${r.id}: ${r.stats.mean}`);
    assert.ok(r.sections.PLACES > 0 && r.sections.FACTS > 0 && r.sections.CHRONICLE > 0, Object.keys(r.sections).join(", "));
  }
  assert.equal(b.ok, true);
  assert.match(benchText(b), /A clean slate \(today\), as [A-Z]{3}, 2 turns: mean \d+, 95th percentile \d+, max \d+ \(under the target\)/);
  assert.deepEqual(sections("You write one turn.\n\nFACTS\n- a\nPLACES (id)\n- b\nReply with only these lines\nEND"), { OPENING: 21, FACTS: 10, PLACES: 16, "REPLY FORM": 32 });
});
