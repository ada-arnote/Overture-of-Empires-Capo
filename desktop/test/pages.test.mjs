// SPDX-License-Identifier: AGPL-3.0-or-later
// The pages' side of the desktop bridge: site/ai.js and site/aimore.js when the app's shell is there. The shell here is
// the real one (keys.js, ai.js, aibridge.js) behind a stand-in for the preload: what crosses is cloned, as IPC clones it,
// and no function crosses. AI services are a fake fetch; the Capo bridge runs on 127.0.0.1. No real AI is called.
// Run with: node --test "desktop/test/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

class Shelf { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } clear() { this.m.clear(); } dump() { return JSON.stringify([...this.m]); } }
for (const k of ["localStorage", "sessionStorage"]) Object.defineProperty(globalThis, k, { value: new Shelf(), configurable: true, writable: true });

const { ask, check, forgetKeys, hasKey, keyOf, loadRoute, setKey, usage, useBridge } = await import("../../site/ai.js");
const { aiHost, bridgeCheck, connectText } = await import("../../site/aimore.js");
const { makeBridge: pageBridge, webBridge } = await import("../../site/bridge.js");
const { createKeys } = await import("../keys.js");
const { createAi, keyed } = await import("../ai.js");
const { createAibridge } = await import("../aibridge.js");
const { loadTokens, makeBridge } = await import("../../tools/capo-mcp.mjs");
const { formatOf, linesFrom, toolOf } = await import("../../src/story/replyform.js");
const { newWorldGame } = await import("../../src/story/turn.js");

const KEY = "sk-test-DUMMY-0123456789abcdef";
const SCRIPT = fileURLToPath(new URL("../../tools/capo-mcp.mjs", import.meta.url));
const crypt = { available: () => true, encrypt: (t) => Buffer.from([...Buffer.from(t)].map((b) => b ^ 0x5a)), decrypt: (b) => Buffer.from([...b].map((x) => x ^ 0x5a)).toString() };
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
const sse = (pieces) => new Response(new ReadableStream({ start(c) { for (const p of pieces) c.enqueue(new TextEncoder().encode(p)); c.close(); } }), { headers: { "content-type": "text/event-stream" } });
const clone = (x) => (x === undefined ? undefined : structuredClone(x)); // what IPC does to every argument and answer
const noWait = { sleep: async () => {} };

/** The shell with a fake fetch, behind a preload stand-in shaped like desktop/preload.cjs. */
async function app(t, { answers = [], can } = {}) {
  const root = await mkdtemp(path.join(tmpdir(), "oe-pages-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const calls = [], queue = [...answers];
  const fetch = async (url, init) => { calls.push({ url: String(url), method: init.method, headers: init.headers, body: init.body ? JSON.parse(init.body) : null }); const a = queue.length > 1 ? queue.shift() : queue[0]; return typeof a === "function" ? a(url, init) : a.clone(); };
  const keys = createKeys(root, keyed(), crypt), ai = createAi({ root, keys, fetch });
  const ab = createAibridge({ root, makeBridge, loadTokens, createServer, fetch: globalThis.fetch, script: SCRIPT, runner: { command: "node", env: {} }, port: 0 });
  t.after(() => ab.stop());
  const relays = new Map();
  const shell = {
    info: async () => ({ kind: "desktop", version: "0.0.0", can: can || ["info", "keys.set", "keys.has", "keys.forget", "ai.ask", "ai.cancel", "ai.setAddress", "ai.models", "ai.usage", "aibridge.start", "aibridge.stop", "aibridge.status", "aibridge.call", "aibridge.cancel"] }),
    saves: {},
    keys: { set: async (p, k) => clone(await keys.set(clone(p), clone(k))), has: async (p) => keys.has(clone(p)), forget: async (p) => clone(await keys.forget(clone(p))) },
    ai: {
      ask: async (route, prompt, opts) => { const { onText, ...rest } = opts || {}; return clone(await ai.ask(clone(route), prompt, clone({ ...rest, ...(onText && { stream: true }) }), onText ? (p) => onText(clone(p)) : null)); },
      cancel: async (id) => ai.cancel(id), setAddress: async (p, b) => ai.setAddress(p, b), models: async (p) => clone(await ai.models(clone(p))),
      usage: async () => clone(await ai.calls()),
    },
    aibridge: {
      start: async () => clone(await ab.start()), stop: async () => ab.stop(), status: async () => clone(ab.status()), cancel: async (id) => { relays.get(id)?.abort(); return true; },
      call: async (at, body, o = {}) => { const ctl = new AbortController(); relays.set(o.id, ctl); try { return clone(await ab.call(at, clone(body), { signal: ctl.signal, onLine: o.onLine && ((d) => o.onLine(clone(d))) })); } finally { relays.delete(o.id); } },
    },
  };
  const bridge = pageBridge({ bridge: shell });
  await useBridge(bridge);
  return { root, calls, keys, ai, ab, bridge, said: () => localStorage.dump() + sessionStorage.dump() };
}
const routeOf = (preset, more = {}) => ({ ...loadRoute(), route: "address", preset, model: "", ...more });
const fresh = () => { localStorage.clear(); sessionStorage.clear(); };

test("the web bridge names no keys, ai or aibridge, and the app's passes them through", async () => {
  const web = webBridge({});
  assert.deepEqual((await web.info()).can, ["info", "saves.write", "saves.read"]);
  assert.equal(web.keys, undefined); assert.equal(web.ai, undefined); assert.equal(web.aibridge, undefined);
  const got = [];
  const b = pageBridge({ bridge: { info: async () => ({ can: [] }), saves: {}, keys: { set: async (...a) => got.push(["set", ...a]) }, ai: { ask: async (...a) => got.push(["ask", ...a]) } } });
  await b.keys.set("openai", "k"); await b.ai.ask({ preset: "openai" }, "p", { kind: "turn" });
  assert.deepEqual(got, [["set", "openai", "k"], ["ask", { preset: "openai" }, "p", { kind: "turn" }]]);
  assert.equal(b.aibridge, undefined, "only what the shell has");
});

test("in the app a key goes to the shell, encrypted; the page keeps none, and keys kept before are moved there", async (t) => {
  fresh();
  sessionStorage.setItem("capo-ai-key", JSON.stringify({ groq: KEY })); // kept by the page before the app took keys
  const { keys, said, root } = await app(t);
  assert.equal(await keys.reveal("groq"), KEY, "the old key is in the shell now");
  assert.ok(!said().includes(KEY), "and gone from the page's storage");
  const r = routeOf("openai");
  assert.deepEqual(await setKey(r, `  ${KEY}  `), { ok: true });
  assert.equal(keyOf(r), "", "the page has no key to read");
  assert.equal(await hasKey(r), true);
  assert.ok(!said().includes(KEY));
  assert.ok(!(await readFile(path.join(root, "keys.json"), "utf8")).includes(KEY), "encrypted on disk");
  assert.equal((await setKey(r, "two words")).ok, false, "a refused key says so");
  await forgetKeys();
  assert.equal(await hasKey(r), false);
  assert.equal(await hasKey(routeOf("groq")), false);
});

test("a turn through the shell: a structured reply, streamed, read back to lines; the key only in the request", async (t) => {
  fresh();
  const prompt = `Tell the turn.\nReply with only these lines:\nTURN: t1-appturn1\nEVENT: date | country | two or three sentences\nSUMMARY: one line\nEND`;
  const fmt = formatOf(prompt), args = { EVENT: [{ f1: "2026-12-05", f2: "PER", f3: "Lima stands firm." }], SUMMARY: [{ f1: "Quiet." }] }, whole = JSON.stringify(args);
  const { calls, said } = await app(t, { answers: [sse([
    `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ function: { name: "capo_reply", arguments: whole.slice(0, 30) } }] } }] })}\n\n`,
    `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ function: { arguments: whole.slice(30) } }] }, finish_reason: "tool_calls" }], usage: { prompt_tokens: 50, completion_tokens: 20 } })}\n\n`, "data: [DONE]\n\n"])] });
  const r = routeOf("groq"); await setKey(r, KEY);
  const seen = [];
  const text = await ask(r, prompt, undefined, { kind: "turn", onText: (a) => seen.push(a.args.length) });
  assert.equal(text, linesFrom(fmt, whole));
  assert.match(text, /^TURN: t1-appturn1\nEVENT: 2026-12-05 \| PER \| Lima stands firm\.\nSUMMARY: Quiet\.\nEND$/);
  assert.ok(seen.length >= 1 && seen.at(-1) === whole.length, "progress came while it streamed");
  assert.equal(calls[0].url, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(calls[0].headers.Authorization, `Bearer ${KEY}`, "the shell added the key");
  assert.deepEqual(calls[0].body.tools[0].function, toolOf(fmt));
  assert.equal(calls[0].body.stream, true);
  assert.equal(calls[0].body.max_tokens, 2700, "the turn allowance, half again for a tool");
  assert.deepEqual([r.calls, r.sent, r.got], [1, 50, 20], "counted as on the web");
  assert.ok(!said().includes(KEY) && !JSON.stringify(r).includes(KEY));
});

test("retries, a refused allowance and refused tools behave as on the web; the key is out of every error", async (t) => {
  fresh();
  const tools = { choices: [{ message: { content: "REPLY: CHL | Yes." }, finish_reason: "stop" }] };
  const { calls } = await app(t, { answers: [
    json({ error: { message: "slow down" } }, 429, { "retry-after": "3" }),
    json({ error: { message: "max_tokens is too large" } }, 400),
    json({ error: { message: "This model does not support tools" } }, 400),
    json(tools)] });
  const r = routeOf("groq"); await setKey(r, KEY);
  const status = [], slept = [];
  const text = await ask(r, "Write back.\nReply with only these lines:\nREPLY: country | words", undefined, { kind: "chat", onStatus: (s) => status.push(s), sleep: async (ms) => slept.push(ms) });
  assert.equal(text, "REPLY: CHL | Yes.");
  assert.deepEqual(slept, [3000], "the service's own wait");
  assert.match(status[0], /too many requests\. Trying again in 3 seconds \(1 of 3\)/);
  assert.equal(calls.length, 4);
  assert.ok(calls[1].body.max_tokens && calls[2].body.max_tokens === undefined, "asked again without the allowance");
  assert.ok(calls[2].body.tools && calls[3].body.tools === undefined, "then without the tool");
  assert.deepEqual([r.loose.groq, r.plain.groq], [1, 1], "and both remembered");
  // A key in the service's words never reaches the page.
  const { calls: c2 } = await app(t, { answers: [json({ error: { message: `Incorrect API key provided: ${KEY}` } }, 401)] });
  const r2 = routeOf("openai"); await setKey(r2, KEY);
  const e = await ask(r2, "x", undefined, noWait).catch((x) => x);
  assert.equal(e.kind, "key");
  assert.ok(!e.message.includes(KEY));
  assert.equal(c2.length, 1);
  // No key: the page says so without a call.
  const e2 = await ask(routeOf("anthropic", { model: "claude-haiku-4-5" }), "x", undefined, noWait).catch((x) => x);
  assert.equal(e2.kind, "key");
});

test("Stop reaches the shell, which stops the call; check connects the custom server through the shell", async (t) => {
  fresh();
  const { calls } = await app(t, { answers: [(_u, init) => new Promise((_ok, no) => init.signal.addEventListener("abort", () => no(new DOMException("aborted", "AbortError"))))] });
  const r = routeOf("groq"); await setKey(r, KEY);
  const stop = new AbortController(), asked = ask(r, "x", stop.signal, noWait);
  await new Promise((ok) => setTimeout(ok, 30));
  stop.abort("stop");
  assert.equal((await asked.catch((x) => x)).kind, "stop");
  assert.equal(calls.length, 1);
  // The custom server: its address goes to the shell, which keeps only one on this computer.
  const { calls: c2 } = await app(t, { answers: [json({ data: [{ id: "here-model" }] }), json({ choices: [{ message: { content: "READY" }, finish_reason: "stop" }] })] });
  const custom = routeOf("custom", { base: "localhost:8000/v1", route: "none" }); await setKey(custom, KEY);
  const got = await check(custom);
  assert.equal(got.said, "READY");
  assert.deepEqual(got.models, ["here-model"], "the shell lists the server's models");
  assert.equal(c2[0].url, "http://localhost:8000/v1/models");
  assert.equal(c2[1].url, "http://localhost:8000/v1/chat/completions");
  assert.equal(c2[1].body.model, "here-model", "no model given: the first one listed");
  for (const c of c2) assert.equal(c.headers.Authorization, `Bearer ${KEY}`);
  const far = routeOf("custom", { base: "https://api.openai.com/v1" });
  assert.equal((await ask(far, "x", undefined, noWait).catch((x) => x)).kind, "address");
});

test("the MCP bridge in the app: started by the shell, no pasted token, a whole turn with streamed lines", { timeout: 15000 }, async (t) => {
  fresh();
  const { ab } = await app(t);
  const g = newWorldGame("PER", "nation", "appbridge1"), r = routeOf("bridge"), heard = [];
  aiHost({ g: () => g, geo: () => ({ name: (c) => c }), route: () => r, most: () => 1, order: () => {}, toast: () => {} });
  const started = await ab.start();
  const text = connectText(started.connect), { page, client } = JSON.parse(await readFile(ab.tokensFile, "utf8"));
  assert.match(text, new RegExp(`MCP address: http://127\\.0\\.0\\.1:${started.port}/mcp`));
  assert.ok(text.includes(client) && !text.includes(page), "the player gets the app token, never the page token");
  assert.match(await bridgeCheck(r, ""), /No AI app has called it yet/);
  const mcp = (method, params) => fetch(started.connect.url, { method: "POST", headers: { Authorization: `Bearer ${client}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }).then((x) => x.json());
  const prompt = "Tell the turn.\nReply with only these lines:\nTURN: t1-appbridge1\nEVENT: date | country | sentences\nEND";
  const waiting = mcp("tools/call", { name: "capo_next", arguments: { wait: 5 } });
  await new Promise((ok) => setTimeout(ok, 30));
  const asked = ask(r, prompt, undefined, { kind: "turn", onStatus: (s) => heard.push(s) });
  const next = (await waiting).result;
  assert.equal(next.content[1].text, prompt);
  const good = "TURN: t1-appbridge1\nEVENT: 2026-12-05 | PER | Lima stands firm.\nEND";
  assert.equal((await mcp("tools/call", { name: "capo_reply", arguments: { text: good } })).result.isError, undefined);
  assert.equal(await asked, good);
  assert.ok(heard.some((s) => /Tell your AI app/.test(s)) && heard.some((s) => /has the prompt/.test(s)));
  // A stopped ask stops its relayed call.
  const stop = new AbortController(), second = ask(r, prompt, stop.signal, { kind: "turn" });
  await new Promise((ok) => setTimeout(ok, 50));
  stop.abort("stop");
  assert.equal((await second.catch((x) => x)).kind, "stop");
});

test("Check connection in the app lists the service's models through the shell, which adds the key", async (t) => {
  fresh();
  const { calls, said } = await app(t, { answers: [json({ data: [{ id: "llama-3.3-70b-versatile" }, { id: "qwen-big" }] }), json({ choices: [{ message: { content: "READY" }, finish_reason: "stop" }] })] });
  const r = routeOf("groq"); await setKey(r, KEY);
  const got = await check(r);
  assert.deepEqual(got.models, ["llama-3.3-70b-versatile", "qwen-big"]);
  assert.equal(got.said, "READY");
  assert.equal(calls[0].url, "https://api.groq.com/openai/v1/models");
  assert.equal(calls[0].method, "GET");
  assert.equal(calls[0].headers.Authorization, `Bearer ${KEY}`);
  assert.ok(!said().includes(KEY), "the page keeps no key");
  // A refused key stops the check with the service's own words, the key taken out.
  const { calls: c2 } = await app(t, { answers: [json({ error: { message: `Invalid API key ${KEY}` } }, 401)] });
  const r2 = routeOf("groq"); await setKey(r2, KEY);
  const e = await check(r2).catch((x) => x);
  assert.equal(e.kind, "key");
  assert.ok(!e.message.includes(KEY));
  assert.equal(c2.length, 1, "no one-word call after a refused key");
  // A shell without models: the one-word call alone, as before.
  const { calls: c3 } = await app(t, { answers: [json({ choices: [{ message: { content: "READY" }, finish_reason: "stop" }] })], can: ["info", "keys.set", "keys.has", "keys.forget", "ai.ask", "ai.cancel", "ai.setAddress"] });
  const r3 = routeOf("groq"); await setKey(r3, KEY);
  assert.deepEqual((await check(r3)).models, []);
  assert.equal(c3.length, 1);
  assert.match(c3[0].url, /chat\/completions$/);
});

test("in the app a backup route answers when the first cannot, and the cost panel reads the shell's counts", async (t) => {
  fresh();
  const { calls, said, bridge } = await app(t, { answers: [(url) => (String(url).includes("openrouter") ? json({ error: { message: "slow down" } }, 429) : json({ choices: [{ message: { content: "TURN: t1\nEND" }, finish_reason: "stop" }], usage: { prompt_tokens: 30, completion_tokens: 6 } }))] });
  const r = routeOf("openrouter", { model: "openrouter/free", backups: [{ preset: "groq", model: "llama-3.1-8b-instant" }] });
  await setKey(r, KEY); await setKey({ ...r, preset: "groq" }, KEY);
  const fell = [];
  assert.equal(await ask(r, "A SECRET PROMPT", null, { kind: "turn", onFall: (l) => fell.push(...l), ...noWait }), "TURN: t1\nEND");
  assert.deepEqual(calls.map((c) => new URL(c.url).host), ["openrouter.ai", "api.groq.com"]);
  assert.equal(fell.length, 1);
  assert.match(fell[0], /OpenRouter \(openrouter\/free\) said too many requests, so Groq \(llama-3.1-8b-instant\) was asked/);
  const u = await usage();
  assert.deepEqual(u.log.map((x) => [x.kind, x.preset, x.result, x.in, x.out]), [["turn", "openrouter", "rate", 0, 0], ["turn", "groq", "ok", 30, 6]]);
  assert.equal(u.session, u.log[0].s, "the shell's run is this session");
  assert.ok(!said().includes("capo-ai-log"), "the page keeps no log of its own in the app");
  const raw = JSON.stringify(await bridge.ai.usage());
  assert.ok(!raw.includes(KEY) && !raw.includes("SECRET") && !raw.includes("TURN"), "counts only cross the bridge");
});
