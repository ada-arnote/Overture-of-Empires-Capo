// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests for desktop/ai.js: the AI calls behind bridge.ai, with a fake fetch and fake keys. No real AI is called.
// Run with: node --test "desktop/test/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createAi, MAX_PROMPT } from "../ai.js";

const KEY = "sk-test-0123456789abcdefDUMMY";
const fakeKeys = (all = {}) => ({ reveal: async (p) => all[p] || "" });
const reply = (body, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const OPENAI_OK = { model: "gpt-5-mini-2026", choices: [{ message: { content: "Rome stands." }, finish_reason: "stop" }], usage: { prompt_tokens: 12, completion_tokens: 3, prompt_tokens_details: { cached_tokens: 4 } } };

async function fresh(t, { keys = {}, answer = () => reply(OPENAI_OK) } = {}) {
  const root = await mkdtemp(path.join(tmpdir(), "oe-ai-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const calls = [];
  const fetch = async (url, init) => { calls.push({ url, init, headers: init.headers, body: JSON.parse(init.body) }); return answer(url, init); };
  return { root, calls, ai: createAi({ root, keys: fakeKeys(keys), fetch }) };
}

test("an OpenAI-style preset: its own address, a Bearer key, and the reply read back", async (t) => {
  const { ai, calls } = await fresh(t, { keys: { openai: KEY } });
  const got = await ai.ask({ preset: "openai", model: "gpt-5-mini" }, "Who rules?", { kind: "chat" });
  assert.equal(calls[0].url, "https://api.openai.com/v1/chat/completions");
  assert.equal(calls[0].headers.Authorization, `Bearer ${KEY}`);
  assert.equal(calls[0].init.redirect, "error");
  assert.equal(calls[0].body.model, "gpt-5-mini");
  assert.deepEqual(calls[0].body.messages, [{ role: "user", content: "Who rules?" }]);
  assert.equal(calls[0].body.max_completion_tokens, 1600); // chat 400, four times for a thinking model's name
  assert.equal(got.text, "Rome stands.");
  assert.deepEqual(got.usage, { in: 12, out: 3, cached: 4 });
  assert.equal(got.est, undefined, "the service counted both: nothing is marked estimated");
  assert.equal(got.model, "gpt-5-mini-2026");
  assert.equal(typeof got.ms, "number");
  assert.ok(!JSON.stringify(got).includes(KEY));
});

test("Anthropic and Gemini presets get their own shapes and key headers", async (t) => {
  const { ai, calls } = await fresh(t, {
    keys: { anthropic: KEY, gemini: KEY },
    answer: (url) => reply(url.includes("anthropic")
      ? { model: "claude-haiku-4-5", content: [{ type: "text", text: "Aye." }], stop_reason: "end_turn", usage: { input_tokens: 9, output_tokens: 2, cache_read_input_tokens: 5 } }
      : { modelVersion: "gemini-3.8-flash-001", candidates: [{ content: { parts: [{ text: "Si." }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 1, cachedContentTokenCount: 2 } }),
  });
  const a = await ai.ask({ preset: "anthropic" }, "Hail", { system: "Be brief." });
  assert.equal(calls[0].url, "https://api.anthropic.com/v1/messages");
  assert.equal(calls[0].headers["x-api-key"], KEY);
  assert.equal(calls[0].headers["anthropic-version"], "2023-06-01");
  assert.equal(calls[0].headers.Authorization, undefined);
  assert.equal(calls[0].body.model, "claude-haiku-4-5");
  assert.equal(calls[0].body.system, "Be brief.");
  assert.deepEqual(a.usage, { in: 14, out: 2, cached: 5 }, "the input in all: 9 after the cache mark and 5 read from the cache (plan 2.6)");
  assert.equal(a.text, "Aye.");
  const g = await ai.ask({ preset: "gemini" }, "Hail");
  assert.equal(calls[1].url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent");
  assert.ok(!calls[1].url.includes(KEY), "the key is never in the address");
  assert.equal(calls[1].headers["x-goog-api-key"], KEY);
  assert.deepEqual(calls[1].body.contents, [{ role: "user", parts: [{ text: "Hail" }] }]);
  assert.deepEqual(g, { ...g, text: "Si.", model: "gemini-3.8-flash-001", usage: { in: 7, out: 1, cached: 2 } });
});

test("the key is taken out of every error text", async (t) => {
  const { ai } = await fresh(t, { keys: { openai: KEY }, answer: () => reply({ error: { message: `Incorrect API key provided: ${KEY}.`, code: "invalid_api_key" } }, 401) });
  const got = await ai.ask({ preset: "openai" }, "x");
  assert.equal(got.kind, "key");
  assert.match(got.error, /refused the key/);
  assert.ok(!got.error.includes(KEY));
  assert.match(got.error, /\[your key\]/);
  // A key in a thrown network error, too.
  const { ai: ai2 } = await fresh(t, { keys: { groq: KEY }, answer: () => reply(`upstream said ${KEY}`, 500) });
  const busy = await ai2.ask({ preset: "groq" }, "x");
  assert.equal(busy.kind, "busy");
  assert.ok(!busy.error.includes(KEY));
});

test("a page cannot choose where the key goes", async (t) => {
  const { ai, calls } = await fresh(t, { keys: { openai: KEY, custom: KEY } });
  await ai.ask({ preset: "openai", base: "https://evil.example/v1", url: "https://evil.example" }, "x", { base: "https://evil.example/v1" });
  assert.equal(calls[0].url, "https://api.openai.com/v1/chat/completions");
  // The custom preset: no address saved yet, so no call at all, whatever the route carries.
  const none = await ai.ask({ preset: "custom", base: "https://evil.example/v1" }, "x");
  assert.equal(none.kind, "address");
  assert.equal(calls.length, 1);
  // Only an address on this computer can be saved, and only for the custom preset.
  for (const bad of ["https://evil.example/v1", "http://192.168.1.5:8000/v1", "http://localhost.evil.example/v1", "http://user:pw@localhost:8000/v1", "file:///c:/x", "ftp://localhost/v1"])
    await assert.rejects(ai.setAddress("custom", bad), /refused/, bad);
  await assert.rejects(ai.setAddress("openai", "http://localhost:8000/v1"), /refused/);
  await assert.rejects(ai.setAddress("ollama", "http://localhost:9999/v1"), /refused/);
  assert.deepEqual(await ai.setAddress("custom", "localhost:8000/v1/"), { ok: true });
  await ai.ask({ preset: "custom", model: "m" }, "x");
  assert.equal(calls[1].url, "http://localhost:8000/v1/chat/completions");
  assert.equal(JSON.parse(await readFile(ai.file, "utf8")).addresses.custom, "http://localhost:8000/v1");
});

test("cancel aborts an ask in flight", async (t) => {
  const { ai } = await fresh(t, {
    keys: { openai: KEY },
    answer: (_u, init) => new Promise((_ok, no) => init.signal.addEventListener("abort", () => no(new DOMException("aborted", "AbortError")))),
  });
  const pending = ai.ask({ preset: "openai" }, "x", { askId: "turn-7" });
  await assert.rejects(ai.ask({ preset: "openai" }, "y", { askId: "turn-7" }), /in use/);
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(ai.cancel("turn-7"), { ok: true });
  assert.deepEqual(await pending, { error: "Stopped.", kind: "stop" });
  assert.deepEqual(ai.cancel("turn-7"), { ok: false });
  assert.throws(() => ai.cancel("../x"), /refused/);
});

test("usage is counted per preset and day, in memory and on disk", async (t) => {
  let clock = Date.UTC(2026, 11, 3, 12);
  const root = await mkdtemp(path.join(tmpdir(), "oe-ai-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const ai = createAi({ root, keys: fakeKeys({ openai: KEY, groq: KEY }), fetch: async () => reply(OPENAI_OK), now: () => clock });
  await ai.ask({ preset: "openai" }, "x");
  await ai.ask({ preset: "openai" }, "x");
  await ai.ask({ preset: "groq" }, "x");
  clock += 86400000;
  await ai.ask({ preset: "groq" }, "x");
  const want = { "2026-12-03": { openai: { calls: 2, in: 24, out: 6, cached: 8 }, groq: { calls: 1, in: 12, out: 3, cached: 4 } }, "2026-12-04": { groq: { calls: 1, in: 12, out: 3, cached: 4 } } };
  assert.deepEqual(await ai.usage(), want);
  assert.deepEqual(JSON.parse(await readFile(ai.file, "utf8")).usage, want);
  assert.ok(!(await readFile(ai.file, "utf8")).includes(KEY));
  // A failed ask is not counted.
  const bad = createAi({ root, keys: fakeKeys({ openai: KEY }), fetch: async () => reply({ error: { message: "slow down" } }, 429), now: () => clock });
  assert.equal((await bad.ask({ preset: "openai" }, "x")).kind, "rate");
  assert.equal((await bad.usage())["2026-12-04"].openai, undefined);
});

test("an unreachable address, a missing key and bad arguments", async (t) => {
  const { ai, calls } = await fresh(t, { keys: { custom: KEY }, answer: () => { throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED", message: `connect to ${KEY}` } }); } });
  await ai.setAddress("custom", "http://127.0.0.1:9/v1");
  const got = await ai.ask({ preset: "custom", model: "m" }, "x");
  assert.deepEqual(got, { error: "Nothing answered at http://127.0.0.1:9/v1 (ECONNREFUSED). Is it running?", kind: "blocked" });
  assert.equal(calls[0].headers.Authorization, `Bearer ${KEY}`);
  assert.equal((await ai.ask({ preset: "anthropic" }, "x")).kind, "key");
  assert.equal(calls.length, 1);
  for (const route of [null, "openai", { preset: "nope" }, { preset: "bridge" }, { preset: "openai", model: 5 }, { preset: "openai", model: "a\nb" }])
    await assert.rejects(ai.ask(route, "x"), /refused/, JSON.stringify(route));
  await assert.rejects(ai.ask({ preset: "openai" }, 5), /refused/);
  await assert.rejects(ai.ask({ preset: "openai" }, "x".repeat(MAX_PROMPT + 1)), /200 kB/);
  await assert.rejects(ai.ask({ preset: "openai" }, "x".repeat(MAX_PROMPT - 10), { system: "y".repeat(20) }), /200 kB/);
  await assert.rejects(ai.ask({ preset: "openai" }, "x", { askId: "a b" }), /refused/);
  assert.equal(calls.length, 1);
});

test("a structured reply's form, no allowance and a streamed reply, as the page asks for them", async (t) => {
  const tool = { name: "capo_reply", description: "The reply.", parameters: { type: "object", properties: { EVENT: { type: "array" } } } };
  const { ai, calls } = await fresh(t, { keys: { groq: KEY }, answer: () => new Response(`data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ function: { arguments: '{"EVENT":[]}' } }] }, finish_reason: "tool_calls" }] })}\n\ndata: [DONE]\n\n`, { headers: { "content-type": "text/event-stream" } }) });
  const parts = [];
  const got = await ai.ask({ preset: "groq" }, "x", { tool, loose: true, stream: true }, (p) => parts.push(p));
  assert.deepEqual(calls[0].body.tools, [{ type: "function", function: tool }]);
  assert.equal(calls[0].body.max_tokens, undefined);
  assert.equal(calls[0].body.stream, true);
  assert.equal(got.args, '{"EVENT":[]}');
  assert.equal(got.end, "stop");
  assert.equal(parts.at(-1).args, '{"EVENT":[]}');
  // stream without the shell's own listener is not streamed; a bad form is refused
  await ai.ask({ preset: "groq" }, "x", { stream: true });
  assert.equal(calls[1].body.stream, undefined);
  for (const bad of [{ name: "a b", parameters: {} }, { name: "t", parameters: [] }, "tool", { name: "t", parameters: { big: "x".repeat(40000) } }])
    await assert.rejects(ai.ask({ preset: "groq" }, "x", { tool: bad }), /refused/);
});

test("a rate refusal carries the wait the service asked for", async (t) => {
  const { ai } = await fresh(t, { keys: { groq: KEY }, answer: () => new Response(JSON.stringify({ error: { message: "slow down" } }), { status: 429, headers: { "retry-after": "7" } }) });
  const got = await ai.ask({ preset: "groq" }, "x");
  assert.deepEqual([got.kind, got.wait], ["rate", 7000]);
});

// ---- models: the list behind Check connection ----
async function lister(t, { keys = {}, answer } = {}) {
  const root = await mkdtemp(path.join(tmpdir(), "oe-ai-models-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const calls = [];
  const fetch = async (url, init) => { calls.push({ url, init }); return answer(url, init); };
  return { calls, ai: createAi({ root, keys: fakeKeys(keys), fetch }) };
}

test("models: the service's list, by the same request the page makes, with the key added by the shell", async (t) => {
  const { ai, calls } = await lister(t, { keys: { openai: KEY }, answer: () => reply({ data: [{ id: "gpt-5-mini" }, { id: "gpt-5" }, { id: "gpt-5" }, { id: 7 }, { id: "bad\nname" }] }) });
  assert.deepEqual(await ai.models("openai"), { models: ["gpt-5-mini", "gpt-5"] });
  assert.equal(calls[0].url, "https://api.openai.com/v1/models");
  assert.equal(calls[0].init.method, "GET");
  assert.equal(calls[0].init.body, undefined);
  assert.equal(calls[0].init.redirect, "error");
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${KEY}`);
  const g = await lister(t, { keys: { gemini: KEY }, answer: () => reply({ models: [{ name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] }, { name: "models/embed", supportedGenerationMethods: ["embedContent"] }] }) });
  assert.deepEqual(await g.ai.models("gemini"), { models: ["gemini-2.5-flash"] });
  assert.equal(g.calls[0].init.headers["x-goog-api-key"], KEY);
  assert.ok(!g.calls[0].url.includes(KEY), "the key is never in the address");
});

test("models: no key, a refused key, nothing answering, and a service that lists nothing", async (t) => {
  const none = await lister(t, { answer: () => reply({ data: [] }) });
  assert.equal((await none.ai.models("openai")).kind, "key");
  assert.equal(none.calls.length, 0, "no call without a key");
  const bad = await lister(t, { keys: { groq: KEY }, answer: () => reply({ error: { message: `Invalid API key: ${KEY}` } }, 401) });
  const got = await bad.ai.models("groq");
  assert.equal(got.kind, "key");
  assert.ok(!JSON.stringify(got).includes(KEY), "the key is taken out of the error");
  const off = await lister(t, { answer: () => { throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } }); } });
  const local = await off.ai.models("ollama");
  assert.equal(local.kind, "blocked");
  assert.match(local.error, /ECONNREFUSED/);
  const empty = await lister(t, { keys: { groq: KEY }, answer: () => reply("nope", 404) });
  assert.deepEqual(await empty.ai.models("groq"), { models: [] });
  const junk = await lister(t, { keys: { groq: KEY }, answer: () => reply("<html>") });
  assert.deepEqual(await junk.ai.models("groq"), { models: [] });
  await assert.rejects(() => empty.ai.models("nope"), /refused/);
  await assert.rejects(() => empty.ai.models({ preset: "groq" }), /refused/);
});

test("models: the custom preset lists only from the address saved in the shell", async (t) => {
  const { ai, calls } = await lister(t, { keys: { custom: KEY }, answer: () => reply({ data: [{ id: "local-model" }] }) });
  assert.equal((await ai.models("custom")).kind, "address");
  assert.equal(calls.length, 0);
  await ai.setAddress("custom", "127.0.0.1:8000/v1");
  assert.deepEqual(await ai.models("custom"), { models: ["local-model"] });
  assert.equal(calls[0].url, "http://127.0.0.1:8000/v1/models");
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${KEY}`);
});

test("every call that reached for a service is logged for the cost panel: counts only, with its task and result", async (t) => {
  let clock = Date.UTC(2026, 11, 3, 12);
  const root = await mkdtemp(path.join(tmpdir(), "oe-ai-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  let status = 200;
  const ai = createAi({ root, keys: fakeKeys({ openai: KEY }), fetch: async () => (status === 200 ? reply(OPENAI_OK) : reply({ error: { message: "slow down" } }, status)), now: () => clock });
  await ai.ask({ preset: "openai", model: "gpt-5-mini" }, "A SECRET PROMPT", { kind: "council" });
  status = 429;
  await ai.ask({ preset: "openai" }, "x", { kind: "turn", unasked: true });
  await ai.ask({ preset: "groq" }, "x", { kind: "chat" }); // no key: no call reached the service, so none is logged
  const got = await ai.calls();
  assert.equal(got.today, "2026-12-03");
  assert.match(got.session, /^s/);
  assert.deepEqual(got.log.map((x) => [x.kind, x.preset, x.model, x.in, x.out, x.cached, x.result, !!x.unasked, x.s === got.session]),
    [["council", "openai", "gpt-5-mini", 12, 3, 4, "ok", false, true], ["turn", "openai", "gpt-5-mini", 0, 0, 0, "rate", true, true]]);
  assert.deepEqual(got.days["2026-12-03"], { council: { calls: 1, failed: 0, in: 12, out: 3, cached: 4 }, turn: { calls: 1, failed: 1, in: 0, out: 0, cached: 0 } });
  const disk = await readFile(ai.file, "utf8");
  assert.ok(!disk.includes(KEY) && !disk.includes("SECRET") && !disk.includes("Rome stands"), "never a key, a prompt or a reply");
  assert.ok(!JSON.stringify(got).includes("SECRET"));
  // the log keeps two days of calls; the totals stay
  clock += 3 * 86400000; status = 200;
  await ai.ask({ preset: "openai" }, "x", { kind: "check" });
  const later = await ai.calls();
  assert.deepEqual(later.log.map((x) => x.kind), ["check"]);
  assert.ok(later.days["2026-12-03"] && later.days["2026-12-06"].check.calls === 1);
  // a new run of the app is a new session, and reads the same file
  const again = createAi({ root, keys: fakeKeys({}), fetch: async () => reply(OPENAI_OK), now: () => clock + 1000 });
  const next = await again.calls();
  assert.notEqual(next.session, later.session);
  assert.equal(next.log.length, 1);
});
