// SPDX-License-Identifier: AGPL-3.0-or-later
// The AI desk on the web: backup routes after the main one, the cost panel's counts, and the daily cap on calls
// nobody asked for. Every request goes to a stand-in fetch: no real service is called, and every key is a fake.
import { test } from "node:test";
import assert from "node:assert/strict";

class Shelf { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } clear() { this.m.clear(); } dump() { return JSON.stringify([...this.m]); } }
for (const k of ["localStorage", "sessionStorage"]) Object.defineProperty(globalThis, k, { value: new Shelf(), configurable: true, writable: true });
const { CAP, MAX_BACKUPS, ask, capOf, forgetKeys, loadRoute, onHeld, routesOf, setKey, unaskedToday, usage } = await import("../site/ai.js");
const { costRows, costText } = await import("../site/aimore.js");

const FAKE = "sk-test-FAKE-0000-not-a-real-key";
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const OK = (text) => json({ choices: [{ message: { content: text }, finish_reason: "stop" }], usage: { prompt_tokens: 40, completion_tokens: 8, prompt_tokens_details: { cached_tokens: 16 } } });
let calls = [];
/** fetch answers by service: each host gets its own list, taken in turn (the last stays). */
function serve(by) {
  calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), body: init.body ? JSON.parse(init.body) : null });
    const host = new URL(url).host, list = by[host] || by["*"];
    const a = list.length > 1 ? list.shift() : list[0];
    return typeof a === "function" ? a(url, init) : a.clone();
  };
}
const fresh = () => { localStorage.clear(); sessionStorage.clear(); forgetKeys(); };
const route = (more = {}) => { const r = { ...loadRoute(), route: "address", preset: "openrouter", model: "openrouter/free", ...more }; for (const p of ["openrouter", "groq", "openai", "mistral"]) setKey({ ...r, preset: p }, FAKE); return r; };
const noWait = { sleep: async () => {} };
const OR = "openrouter.ai", GROQ = "api.groq.com", OAI = "api.openai.com";

test("a route that cannot answer falls to the next at once, and the receipt line says so", async () => {
  fresh();
  serve({ [OR]: [json({ error: { message: "slow down" } }, 429)], [GROQ]: [OK("TURN: t1\nEND")] });
  const r = route({ backups: [{ preset: "groq", model: "llama-3.3-70b-versatile" }] }), fell = [], said = [];
  const text = await ask(r, "Play the turn.", null, { kind: "turn", onFall: (l) => fell.push(...l), onStatus: (s) => said.push(s), ...noWait });
  assert.equal(text, "TURN: t1\nEND");
  assert.equal(calls.length, 2, "no retry waits on the main route while a backup is there");
  assert.match(calls[0].url, /openrouter/); assert.match(calls[1].url, /groq/);
  assert.equal(calls[1].body.model, "llama-3.3-70b-versatile");
  assert.deepEqual(fell, ["Backup route: OpenRouter (openrouter/free) said too many requests, so Groq (llama-3.3-70b-versatile) was asked."]);
  assert.match(said[0], /Asking Groq/);
  assert.equal(r.calls, 1, "the day's counter counts the call once");
});

test("every call starts at the top, and each kind of failure that means no answer falls through", async () => {
  fresh();
  const r = route({ backups: [{ preset: "groq", model: "" }, { preset: "openai", model: "gpt-5-mini" }] });
  for (const [status, body] of [[500, { error: { message: "oops" } }], [404, { error: { message: "model not found" } }], [401, { error: { message: "invalid api key" } }], [503, "overloaded"]]) {
    serve({ [OR]: [json(body, status)], [GROQ]: [json({ error: { message: "x" } }, 502)], [OAI]: [OK("fine")] });
    const fell = [];
    assert.equal(await ask(r, "q", null, { kind: "chat", onFall: (l) => fell.push(...l), ...noWait }), "fine", String(status));
    assert.deepEqual(calls.map((c) => new URL(c.url).host), [OR, GROQ, OAI], `${status}: from the top, down the list`);
    assert.equal(fell.length, 2);
  }
  // nothing came at all: blocked, then the next answers
  serve({ [OR]: [() => { throw new TypeError("Failed to fetch"); }], [GROQ]: [OK("here")] });
  assert.equal(await ask(r, "q", null, { kind: "ask", ...noWait }), "here");
});

test("a bad but valid reply never falls through; a stop does not either", async () => {
  fresh();
  const r = route({ backups: [{ preset: "groq", model: "" }] });
  serve({ [OR]: [OK("nonsense the reader will refuse")], [GROQ]: [OK("better")] });
  assert.equal(await ask(r, "q", null, { kind: "chat" }), "nonsense the reader will refuse", "the reply goes to the reader, which judges it");
  assert.equal(calls.length, 1);
  serve({ [OR]: [json({ choices: [{ message: { content: "" }, finish_reason: "content_filter" }] })], [GROQ]: [OK("better")] });
  await assert.rejects(ask(r, "q", null, { kind: "chat" }), (e) => e.kind === "filter");
  assert.equal(calls.length, 1, "a safety filter is an answer, not a failed route");
  const stop = new AbortController(); stop.abort("stop");
  serve({ "*": [OK("never")] });
  await assert.rejects(ask(r, "q", stop.signal, { kind: "chat" }), (e) => e.kind === "stop");
  assert.equal(calls.length, 0);
});

test("when every route fails, the last one is retried, and the error says the others failed too", async () => {
  fresh();
  const r = route({ backups: [{ preset: "groq", model: "" }] });
  serve({ [OR]: [json({ error: { message: "x" } }, 500)], [GROQ]: [json({ error: { message: "slow" } }, 429)] });
  await assert.rejects(ask(r, "q", null, { kind: "chat", ...noWait }), (e) => e.kind === "rate" && /route before it could not answer either/.test(e.message) && e.falls.length === 1);
  assert.equal(calls.filter((c) => c.url.includes("groq")).length, 4, "the last route keeps its three retries");
  assert.equal(calls.filter((c) => c.url.includes("openrouter")).length, 1);
});

test("at most four backups, and never the MCP bridge; a backup takes its own model and service", () => {
  const r = { ...loadRoute(), route: "address", preset: "openrouter", backups: [{ preset: "groq" }, { preset: "bridge" }, { preset: "nope" }, { preset: "openai", model: " gpt-5 " }, { preset: "mistral" }, { preset: "cerebras" }, { preset: "gemini" }] };
  const list = routesOf(r);
  assert.equal(MAX_BACKUPS, 4);
  assert.deepEqual(list.map((x) => x.preset), ["openrouter", "groq", "openai", "mistral", "cerebras"]);
  assert.equal(list[2].model, "gpt-5");
  assert.deepEqual(list[1].backups, [], "a backup has no backups of its own");
  assert.deepEqual(routesOf({ preset: "groq" }).length, 1);
});

test("the cost panel's counts: each call with its task, route, tokens, wait and result; never a key or a prompt", async () => {
  fresh();
  serve({ [OR]: [json({ error: { message: "slow" } }, 429)], [GROQ]: [OK("yes")] });
  const r = route({ backups: [{ preset: "groq", model: "" }] });
  await ask(r, "A SECRET PROMPT", null, { kind: "council", ...noWait });
  const u = await usage();
  assert.equal(u.log.length, 2);
  assert.deepEqual(u.log.map((x) => [x.kind, x.preset, x.result]), [["council", "openrouter", "rate"], ["council", "groq", "ok"]]);
  assert.deepEqual([u.log[1].in, u.log[1].out, u.log[1].cached], [40, 8, 16]);
  assert.equal(u.days[u.today].council.calls, 2);
  assert.equal(u.days[u.today].council.failed, 1);
  const kept = localStorage.dump();
  assert.ok(!kept.includes(FAKE) && !kept.includes("SECRET") && !kept.includes("yes\""), "counts only");
  const rows = costRows(u);
  assert.equal(rows.calls.length, 2); assert.equal(rows.session, 2); assert.equal(rows.today, 2);
  assert.deepEqual(rows.calls[0].slice(1), ["Council", "Groq, llama-3.3-70b-versatile", "40", "8", "16", rows.calls[0][6], "answered"]);
  assert.equal(rows.calls[1][7], "too many requests");
  assert.deepEqual(rows.kinds, [["Council", "2", "2", "1", "40", "8", "16"]]);
  assert.equal(rows.days[0][1], "2");
  const text = costText(rows);
  assert.match(text, /^Every call today and this session/);
  assert.match(text, /When\tTask\tRoute\tTokens in\tTokens out\tCached\tWait\tResult/);
  assert.match(text, /Totals by day/);
});

test("calls nobody asked for: a daily cap, said once, and an off switch; calls asked for are never held", async () => {
  fresh();
  serve({ "*": [OK("ok")] });
  const told = [];
  onHeld((s) => told.push(s));
  const r = route({ cap: 2 });
  assert.equal(capOf(r), 2); assert.equal(capOf({}), CAP.start); assert.equal(capOf({ cap: 201 }), 30); assert.equal(capOf({ cap: -1 }), 30); assert.equal(capOf({ cap: 0 }), 0);
  await ask(r, "q", null, { kind: "chat", unasked: true });
  await ask(r, "q", null, { kind: "chat", unasked: true });
  assert.equal(unaskedToday(r), 2);
  for (let i = 0; i < 3; i++) await assert.rejects(ask(r, "q", null, { kind: "chat", unasked: true }), (e) => e.kind === "held");
  assert.equal(calls.length, 2, "nothing is sent over the cap");
  assert.equal(told.length, 1, "said once");
  assert.match(told[0], /made 2 calls today that nobody asked for/);
  assert.equal(await ask(r, "q", null, { kind: "turn" }), "ok", "a call the player asked for goes");
  assert.equal(calls.length, 3);
  const u = await usage();
  assert.equal(u.log.filter((x) => x.unasked).length, 2);
  r.cap = 0; // none
  assert.equal(await ask(r, "q", null, { kind: "chat", unasked: true }), "ok");
  r.background = false; // off
  await assert.rejects(ask(r, "q", null, { kind: "chat", unasked: true }), (e) => e.kind === "held" && /off/.test(e.message));
  assert.equal(await ask(r, "q", null, { kind: "chat" }), "ok", "off holds only the unasked");
  // a new day starts the count again
  r.background = true; r.cap = 2; r.uDay = "2000-01-01";
  assert.equal(unaskedToday(r), 0);
  assert.equal(await ask(r, "q", null, { kind: "chat", unasked: true }), "ok");
  onHeld(null);
});

// ---- the desk as a screen reader and a narrow screen meet it (WCAG 2.2 AA audit) ----
class N {
  constructor(tag) { this.tag = tag; this.kids = []; this.attrs = {}; this.dataset = {}; this.style = {}; this.className = ""; this.textContent = ""; }
  append(...k) { this.kids.push(...k); } replaceChildren(...k) { this.kids = k; }
  setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return this.attrs[k] ?? null; } removeAttribute(k) { delete this.attrs[k]; }
  get all() { return [this, ...this.kids.flatMap((k) => (k instanceof N ? k.all : []))]; }
  get text() { return [this.textContent, ...this.kids.map((k) => (k instanceof N ? k.text : String(k)))].join(" "); }
}
function desk(r) {
  const { deskPart } = globalThis.__aimore;
  const said = [], drew = [];
  const ui = { status: () => { const p = new N("p"); p.className = "note"; p.setAttribute("role", "status"); return p; }, line: (label, input, k) => { const l = new N("label"); l.className = "note field"; input.dataset.k = k; l.append(label, input); return l; }, keep() {}, draw: (k) => drew.push(k), done: (t) => said.push(t) };
  return { box: deskPart(r, ui), said, drew };
}
test("the desk: each backup is a named group that stacks, Move up lands on a field and says so, the cap says what it takes", async () => {
  globalThis.document = { createElement: (t) => new N(t) };
  globalThis.Option = class { constructor(t, v) { this.text = t; this.value = v; } };
  globalThis.__aimore = await import("../site/aimore.js");
  try {
    fresh();
    const r = route({ backups: [{ preset: "groq" }, { preset: "openai" }, { preset: "mistral" }, { preset: "openrouter" }] });
    const { box, said, drew } = desk(r), all = box.all;
    const rows = all.filter((n) => n.tag === "li");
    assert.equal(rows.length, 4);
    rows.forEach((li, i) => {
      assert.equal(li.className, "stack", "a backup stacks its fields: no row wider than the sheet");
      assert.equal(li.getAttribute("role"), "group");
      const name = li.kids[0];
      assert.equal(name.textContent, `Backup ${i + 1}`);
      assert.equal(li.getAttribute("aria-labelledby"), name.id);
    });
    assert.equal(new Set(rows.map((li) => li.kids[0].id)).size, 4, "ids are unique");
    const up = rows[1].all.find((n) => n.tag === "button" && n.textContent === "Move up");
    up.onclick();
    assert.deepEqual(r.backups.map((b) => b.preset), ["openai", "groq", "mistral", "openrouter"]);
    assert.deepEqual(drew, ["backup-0"], "focus goes to the moved row's Service field");
    assert.equal(rows[0].all.find((n) => n.tag === "select").dataset.k, "backup-0");
    assert.deepEqual(said, ["Backup 2 moved up."]);
    const most = all.find((n) => n.dataset.k === "unasked-cap"), wrong = all.find((n) => n.id === most.getAttribute("aria-describedby"));
    const before = r.cap;
    most.value = "500"; most.onchange();
    assert.equal(most.getAttribute("aria-invalid"), "true");
    assert.equal(wrong.textContent, `Choose 0 to ${CAP.most}.`); assert.equal(wrong.getAttribute("role"), "status");
    assert.equal(r.cap, before, "an out-of-range limit is not kept");
    most.value = "12"; most.onchange();
    assert.equal(most.getAttribute("aria-invalid"), null); assert.equal(wrong.textContent, ""); assert.equal(r.cap, 12);
    const today = all.find((n) => /^Today: \d+ of /.test(n.textContent));
    assert.equal(today.getAttribute("role"), "status");
    assert.equal(today.textContent, "Today: 0 of 12.");
  } finally { delete globalThis.document; delete globalThis.Option; delete globalThis.__aimore; }
});
test("the cost tables: each scroller is a named region the keyboard reaches; Refresh says what it found; an import has its word", async () => {
  globalThis.document = { createElement: (t) => new N(t) };
  globalThis.Option = class { constructor(t, v) { this.text = t; this.value = v; } };
  globalThis.__aimore = await import("../site/aimore.js");
  try {
    fresh();
    serve({ "*": [OK("ok")] });
    const r = route();
    await ask(r, "q", null, { kind: "import" });
    const { box } = desk(r);
    const show = box.all.find((n) => n.dataset.k === "costs");
    await show.onclick();
    const all = box.all, scrollers = all.filter((n) => n.getAttribute("role") === "region");
    assert.ok(scrollers.length >= 2);
    for (const s of scrollers) { assert.equal(s.tabIndex, 0); assert.equal(s.getAttribute("aria-label"), s.kids[0].kids[0].textContent, "named by its caption"); }
    assert.ok(all.some((n) => n.tag === "td" && n.textContent === "Import"), "the Task column says Import");
    await all.find((n) => n.tag === "button" && n.textContent === "Refresh").onclick();
    assert.ok(box.all.some((n) => n.getAttribute("role") === "status" && /^Refreshed: 1 call today\.$/.test(n.textContent)));
  } finally { delete globalThis.document; delete globalThis.Option; delete globalThis.__aimore; }
});
test("the game's dialogs carry a name, and the desk's checkbox labels and backup rows are styled for touch and reflow", async () => {
  const { readFileSync } = await import("node:fs");
  const game = readFileSync(new URL("../site/game.js", import.meta.url), "utf8"), html = readFileSync(new URL("../site/game.html", import.meta.url), "utf8");
  assert.match(game, /d\.append\(nameBy\(d, el\("p", text\)\), r\)/, "sure() is named by its question");
  assert.match(game, /d\.append\(nameBy\(d, el\("h2", title\)\), view, r\)/, "the saves dialog is named by its heading");
  assert.match(game, /setAttribute\("aria-labelledby", e\.id\)/);
  assert.match(html, /\.aipanel label:has\(> input\[type="checkbox"\]\) \{ display: flex; align-items: center; gap: 8px; min-height: var\(--tap\) \}/);
  assert.match(html, /\.list li\.stack \{ display: grid/);
});
