// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo's AI, phase 2 (capo-improve.md 2.3, 2.6 and 2.1; ruling 183): the record's checks on every AI surface, the
// fallback to the gazette, lives beyond the council, the prompt ordered for caching, the price table and the estimate,
// and the recording switch. Every reply here is a mock: no key, no call to any service.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { THIN, closeTurn, newWorldGame, readWorldReply, sieveSaid, turnCode, worldPromptOf } from "../src/story/turn.js";
import { remember } from "../src/story/events.js";
import { settlePromises } from "../src/story/promises.js";
import { livesBeyond, markMade, keepMemory } from "../src/story/people.js";
import { hash32 } from "../src/story/line.js";
import { CACHE_MARK, SHAPES, cacheCut } from "../src/story/wire.js";
import { DECLINED, MENDS, STALE_DAYS, costOf, declined, entriesFor, estimateTurn, estimateWords, priceOf } from "../src/story/airun.js";
import { PRESETS, ask, forgetKeys, loadRoute, priceFor, recordFile, recordingOf, recordingWords, setKey, setPrice, setRecording, turnEstimate, usePrices, clearRecording } from "../site/ai.js";
import { airunHost } from "../site/airun.js";
import { createAi } from "../desktop/ai.js";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PRICES = JSON.parse(readFileSync(path.join(ROOT, "site", "prices.json"), "utf8"));
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil", ARG: "Argentina" };
const P = { "PER-1": { name: "Tacna", country: "PER" }, "CHL-1": { name: "Arica", country: "CHL" }, "BOL-1": { name: "La Paz", country: "BOL" }, "BRA-1": { name: "Acre", country: "BRA" }, "ARG-1": { name: "Salta", country: "ARG" } };
const NB = { "PER-1": ["CHL-1", "BOL-1", "BRA-1"], "CHL-1": ["PER-1", "BOL-1"], "BOL-1": ["PER-1", "CHL-1", "BRA-1", "ARG-1"], "BRA-1": ["PER-1", "BOL-1"], "ARG-1": ["BOL-1"] };
const known = (c) => !!NAMES[c], name = (c) => NAMES[c] || c, codeOf = (s) => Object.keys(NAMES).find((c) => NAMES[c].toLowerCase() === String(s).toLowerCase()) || "";
const geoOf = (g) => { const owner = (id) => g.owners[id] || P[id].country; return { name, place: (id) => P[id], find: (s) => (P[s] ? s : null), owner, neighbours: (id) => NB[id] || [], across: () => [], coastal: () => false, all: Object.keys(P), holds: (c) => Object.keys(P).filter((id) => owner(id) === c).length, known, hasCoast: () => false, might: () => 3 }; };
const world = (g) => ({ name, neighbours: () => ["CHL", "BOL", "BRA"], size: () => 1, geo: geoOf(g), places: ["- PER-1 Tacna (PER; own land)"] });
function game(seed = "ai2-record") {
  const g = newWorldGame("PER", "nation", seed);
  g.might = { PER: 3, CHL: 3, BOL: 2, BRA: 5, ARG: 4 };
  remember(g, { name: "Ana Ruiz", role: "the late treasurer", country: "PER", line: "died in 2027, aged 71", status: "dead" });
  remember(g, { name: "Iva Rojas", role: "treasurer", country: "PER", line: "careful with money" });
  g.pacts = [{ kind: "peace", a: "CHL", b: "PER", since: "2026-12-01" }];
  settlePromises(g, [], g.date, geoOf(g));
  g.wars = [{ pair: "BOL|CHL", since: "2026-06-01" }];
  g.held = { "CHL-1": ["BOL", "2027-01"] };
  return g;
}
const read = (g, lines, auto = false) => readWorldReply([`TURN: ${turnCode(g)}`, ...lines].join("\n"), g, known, "2027-01-01", auto, codeOf, name, (id) => P[id]?.name);

test("every narrator surface is checked: PERSON, THREAD, STANDING and each IF ending, with the reason under Left out", () => {
  const g = game();
  const r = read(g, [
    "EVENT: 2026-12-05 | PER | Lima's markets are calm and the harvest is good.",
    "EVENT: 2026-12-09 | BRA | Brazil opens a new road into Acre.",
    "PERSON: Leo Paz | envoy | PER | Leo Paz met Ana Ruiz in Santiago last week.",
    "PERSON: Mara Sol | editor | CHL | runs the largest paper in Santiago",
    "THREAD: The Arica question | Bolivia annexed Arica, and the papers rage",
    "THREAD: The port strike | the dockers want more pay",
    "IF: CHL-1 | Peruvian troops take Arica after a hard day. | Ana Ruiz ordered the retreat from Arica.",
    "SUMMARY: A quiet month at home.",
  ]);
  assert.deepEqual(r.people.map((p) => p.name), ["Mara Sol"]);
  assert.deepEqual(r.threads.map((t) => t.title), ["The port strike"]);
  assert.deepEqual(r.ifs, [{ target: "CHL-1", won: "Peruvian troops take Arica after a hard day.", lost: "" }], "the broken ending is left out; the other stays");
  assert.deepEqual(r.left, { dead: 2, pact: 0, states: 1 });
  assert.equal(r.dropped.length, 3);
  assert.match(r.dropped[1], /it says Bolivia annexed land of Chile it only holds; the rules have made no peace, and no move proposes one: "The Arica question: Bolivia annexed Arica/);
  // an IF ending tells a capture: annexation is not its business, and a PEACE move between the two lets a line stand
  assert.equal(read(g, ["EVENT: 2026-12-05 | BOL | Bolivia annexes Arica as the treaty is drawn up.", "EVENT: 2026-12-06 | PER | Lima's markets are calm.", "MOVE: m1 | 0 | BOL | PEACE | CHL | -", "SUMMARY: Talks."]).left.states, 0);
  const s = { ...game(), mode: "leader", standing: 3 };
  assert.equal(read(s, ["STANDING: up | Ana Ruiz praised the player in the senate", "EVENT: 2026-12-05 | PER | Lima's markets are calm and steady.", "SUMMARY: Calm."]).standing, null);
  assert.deepEqual(read(s, ["STANDING: up | the player's speech on the budget was well received", "EVENT: 2026-12-05 | PER | Lima's markets are calm and steady.", "SUMMARY: Calm."]).standing, { dir: "up", why: "the player's speech on the budget was well received" });
});

test("fewer than two narrator lines left: the gazette tells the turn, Left out says why, the moves are still judged", () => {
  const g = game("ai2-thin");
  const r = read(g, ["EVENT: 2026-12-05 | PER | Ana Ruiz announced a new tax on silver.", "EVENT: 2026-12-07 | BRA | Brazil opens a new road into Acre.", "SUMMARY: Ana Ruiz said the budget would hold."]);
  assert.equal(r.thin, true);
  assert.equal(r.events.length, 1);
  assert.equal(r.dropped.at(-1), THIN);
  const entry = closeTurn(g, r, geoOf(g), []);
  assert.deepEqual(entry.events, [], "the Ledger shows a turn with no events as the gazette");
  assert.equal(entry.thin, 1);
  assert.ok(entry.summary.length > 10, "the gazette's lead stands in for the summary");
  assert.ok(entry.dropped.includes(THIN));
  // two lines are enough
  assert.equal(read(game(), ["EVENT: 2026-12-05 | PER | Lima's markets are calm.", "SUMMARY: A calm month."]).thin, undefined);
  // no EVENT line at all is not the fallback: that reply fails as before, and the game asks again
  assert.equal(read(game(), ["SUMMARY: A calm month."]).thin, undefined);
  assert.deepEqual(entriesFor(1, "turn", [{ result: "ok" }], { outcome: "repaired", why: [MENDS.thin] })[0].why, [MENDS.thin]);
});

test("chats, council answers, debates and scenes pass through the same checks (sieveSaid)", () => {
  const g = game("ai2-said");
  const chat = sieveSaid(g, "chat", [{ who: "CHL", text: "Santiago keeps its word to Lima." }, { who: "CHL", text: "Ana Ruiz told us the treasury is empty." }, { who: "Ana Ruiz, treasurer", text: "I am still here." }]);
  assert.deepEqual(chat.got.map((m) => m.text), ["Santiago keeps its word to Lima."]);
  assert.equal(chat.counts.dead, 2);
  assert.match(chat.left[1], /it is spoken by Ana Ruiz, whom the rules hold as dead or retired/);
  // words someone says may be wrong about states: only the dead check reads them
  assert.equal(sieveSaid(g, "chat", [{ who: "BOL", text: "Bolivia annexed Arica, we tell you." }]).got.length, 1);
  assert.deepEqual(sieveSaid(g, "ask", [{ seat: "war", name: "Iva Rojas", word: "wait", text: "The late Ana Ruiz would never have spent so much." }, { seat: "treasury", name: "Leo Paz", word: "act", text: "Ana Ruiz ordered this once." }]).got.map((m) => m.seat), ["war"]);
  const debate = { says: [{ seat: "war", text: "We wait." }, { seat: "foreign", text: "Ana Ruiz said we should act." }], answers: [] };
  assert.equal(sieveSaid(g, "debate", debate).got, null, "fewer than two opening lines left");
  const ends = (t) => ({ clean: t, costly: "It works, at a price.", failed: "It fails, and the court laughs." });
  const scene = { title: "A dinner in Lima", where: "the palace", intro: "The envoys gather.", choices: [{ k: "a", label: "Speak plainly", ends: ends("Ana Ruiz signed the accord at the table.") }, { k: "b", label: "Wait", ends: ends("The envoys leave content.") }, { k: "c", label: "Flatter them", ends: ends("They smile and agree.") }] };
  const s = sieveSaid(g, "scene", scene);
  assert.deepEqual(s.got.choices.map((c) => c.k), ["b", "c"]);
  assert.equal(sieveSaid(g, "scene", { ...scene, intro: "Ana Ruiz greets the envoys at the door." }).got, null, "a broken opening loses the scene");
});

test("lives beyond the council: an invented person may die by the draw; anyone else only leaves office; rules 13 only", () => {
  const g = game("ai2-lives"), hash = (k) => hash32(g.seed, k);
  remember(g, { name: "Oren Vale", role: "governor of Tacna", country: "PER", line: "a governor from a card" });
  remember(g, { name: "Real Person", role: "president of Chile", country: "CHL", line: "named by the AI" });
  assert.ok(markMade(g, "Oren Vale"));
  for (const p of g.people) p.born = 1900; // old enough that the draw falls in fifty years
  const lines = [];
  for (let y = 2026; y < 2076 && g.people.some((p) => !p.status && p.name !== "Iva Rojas"); y++) lines.push(...livesBeyond(g, `${y}-12-01`, `${y + 1}-01-01`, hash));
  const oren = g.people.find((p) => p.name === "Oren Vale"), real = g.people.find((p) => p.name === "Real Person");
  assert.ok(["dead", "retired"].includes(oren.status));
  assert.equal(real.status, "retired", "a person who may be real is never killed by rule");
  assert.match(lines.find((l) => l.text.startsWith("Real Person")).text, /leaves office, aged \d+/);
  assert.ok(lines.every((l) => l.fact && ["died", "retired"].includes(l.fact[0])));
  // the same game draws the same lives; a turn inside one year draws nothing
  assert.deepEqual(livesBeyond(game("x"), "2027-02-01", "2027-03-01", hash), []);
  // a save keeps who was made and when they were born
  const kept = keepMemory({ people: [{ name: "Oren Vale", made: true, born: 1950, first: 1, seen: 1 }] }, known).people[0];
  assert.deepEqual([kept.made, kept.born], [true, 1950]);
  // closeTurn draws lives only for a game under story rules 13 or later
  const old = game("ai2-r12"); old.rules = 12; remember(old, { name: "Oren Vale", role: "governor", country: "PER" }); old.people.at(-1).born = 1900; markMade(old, "Oren Vale");
  const r = { moves: [], events: [], news: [], summary: "", dropped: [], stop: "2036-01-01", rules: true };
  closeTurn(old, r, geoOf(old), []);
  assert.equal(old.people.find((p) => p.name === "Oren Vale").status, undefined, "rules 12: nothing changes");
});

test("the prompt is ordered for caching: the fixed part first and the same from turn to turn; the mark goes where services take one", () => {
  const g = game("ai2-cache");
  const one = worldPromptOf(g, world(g), ["Hold the line."], "2027-01-01").text;
  const cut = cacheCut(one);
  assert.ok(cut > 2000, `the fixed part: ${cut} characters`);
  assert.ok(one.indexOf("RULES FOR YOU") < cut && one.indexOf("\nMOVES\n") < cut && one.indexOf("\nSETTING\n") < cut);
  assert.ok(one.indexOf("- The date is") > cut, "the date moves each turn, so it comes after the mark");
  closeTurn(g, read(g, ["EVENT: 2026-12-05 | PER | Lima's markets are calm.", "EVENT: 2026-12-09 | BRA | Brazil opens a road.", "SUMMARY: Calm."]), geoOf(g), ["Hold the line."]);
  const two = worldPromptOf(g, world(g), ["Build a port."], "2027-02-01").text;
  assert.equal(two.slice(0, cacheCut(two)), one.slice(0, cut), "the fixed part is the same next turn");
  // Anthropic: the fixed part as a content block marked for the cache; a prompt with no chronicle goes whole
  const body = SHAPES.anthropic.body({ p: { id: "anthropic" }, model: "claude-haiku-4-5", prompt: one, max: 100 });
  assert.deepEqual(body.messages[0].content.map((b) => [b.text.length, b.cache_control?.type || ""]), [[cut, "ephemeral"], [one.length - cut, ""]]);
  assert.equal(SHAPES.anthropic.body({ p: { id: "anthropic" }, model: "m", prompt: "Hail", max: 10 }).messages[0].content, "Hail");
  // OpenRouter takes the mark for the Claude and Gemini models it serves; OpenAI caches by itself and gets plain text
  assert.ok(Array.isArray(SHAPES.openai.body({ p: { id: "openrouter" }, model: "anthropic/claude-haiku-4.5", prompt: one }).messages[0].content));
  assert.equal(typeof SHAPES.openai.body({ p: { id: "openai" }, model: "gpt-5-mini", prompt: one }).messages[0].content, "string");
  assert.ok(one.includes(CACHE_MARK));
  // Anthropic counts the input in three parts: all of it is the input
  const a = { text: "", args: "", thinking: 0, end: "", sent: 0, got: 0 };
  SHAPES.anthropic.take({ content: [{ type: "text", text: "x" }], usage: { input_tokens: 100, cache_read_input_tokens: 3000, cache_creation_input_tokens: 0, output_tokens: 9 } }, a);
  assert.deepEqual([a.sent, a.got, a.written], [3100, 9, 0]);
});

test("the price table: every row dated, from a page, for a service Capo offers; the estimate reads it", () => {
  assert.equal(PRICES.format, "capo-prices");
  const ids = new Set(PRESETS.map((p) => p.id));
  for (const r of PRICES.rows) {
    assert.ok(ids.has(r.service), `${r.service} is a service Capo offers`);
    assert.ok(typeof r.model === "string" && r.model, "a model");
    for (const k of ["in", "out"]) assert.ok(Number.isFinite(r[k]) && r[k] >= 0, `${r.model} ${k}`);
    for (const k of ["cached", "write"]) assert.ok(r[k] === undefined || (Number.isFinite(r[k]) && r[k] >= 0), `${r.model} ${k}`);
    assert.match(r.checked, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(r.page, /^https:\/\//);
  }
  for (const c of PRICES.caching) assert.match(c.page, /^https:\/\//);
  // a row by its day: Gemini's price changes on 1 January 2027
  assert.equal(priceOf(PRICES, "gemini", "gemini-3.8-flash", "2026-12-20").in, 0.75);
  assert.equal(priceOf(PRICES, "gemini", "gemini-3.8-flash", "2027-01-02").in, 1.5);
  assert.equal(priceOf(PRICES, "groq", "llama-3.3-70b-versatile"), null, "no row: no price known");
  assert.equal(priceOf(PRICES, "openai", "gpt-5-mini", "2027-06-01").old, true, `older than ${STALE_DAYS} days: may be out of date`);
  assert.deepEqual(priceOf(PRICES, "openai", "gpt-5-mini", "2026-12-05", { "openai/gpt-5-mini": { in: 1, out: 2 } }).own, true);
  // cost: cached tokens at the cached price, written ones at the write price
  const haiku = priceOf(PRICES, "anthropic", "claude-haiku-4-5", "2026-12-05");
  assert.equal(costOf({ in: 10000, cached: 4000, written: 2000, out: 1000 }, haiku), (4000 * 1 + 4000 * 0.1 + 2000 * 1.25 + 1000 * 5) / 1e6);
  const e = estimateTurn({ tokensIn: 6200, most: 1800, price: priceOf(PRICES, "openai", "gpt-5-mini", "2026-12-05") });
  assert.match(estimateWords(e).join(" "), /^This turn: about 6,200 tokens in, up to 1,800 out; under a cent \(0\.0052 US dollars\), at most under a cent .*By the price checked on 2026-12-05/);
  assert.match(estimateWords(estimateTurn({ tokensIn: 100, price: null })).join(" "), /No price is known for this model/);
});

test("the plan's light test: through a stand-in that reports cached tokens, the share passes a half and the estimate meets the logged cost", async () => {
  usePrices(PRICES);
  const shelf = new Map();
  globalThis.localStorage = { getItem: (k) => shelf.get(k) ?? null, setItem: (k, v) => shelf.set(k, String(v)), removeItem: (k) => shelf.delete(k) };
  globalThis.sessionStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const g = game("ai2-light"), prompt = worldPromptOf(g, world(g), ["Hold the line."], "2027-01-01").text;
  let n = 0;
  globalThis.fetch = async () => { n++; const sent = Math.ceil(prompt.length / 4); return new Response(JSON.stringify({ choices: [{ message: { content: `TURN: x\nEVENT: a | b | c\nEND` }, finish_reason: "stop" }], usage: { prompt_tokens: sent, completion_tokens: 600, prompt_tokens_details: { cached_tokens: n > 1 ? Math.floor(sent * 0.7) : 0 } } }), { headers: { "content-type": "application/json" } }); };
  const r = { ...loadRoute(), route: "address", preset: "openai", model: "gpt-5-mini", tools: false };
  await setKey(r, "sk-test-FAKE-not-a-key");
  const log = [];
  let before = null;
  for (let t = 1; t <= 3; t++) {
    if (t === 3) before = turnEstimate(r, prompt, log);
    const tried = [];
    await ask(r, prompt, new AbortController().signal, { kind: "turn", onCall: (x) => tried.push(x) });
    log.push(...entriesFor(t, "turn", tried));
  }
  assert.ok(log[1].cached / log[1].tokensIn > 0.5, "the second turn is more than half cached");
  assert.ok(log.every((x) => x.cost > 0), "each call is priced");
  assert.ok(Math.abs(before.cost - log[2].cost) <= log[2].cost / 10, `estimate ${before.cost}, logged ${log[2].cost}`);
  assert.equal(before.cachedShare, 70);
  forgetKeys();
});

test("the recording switch: off by default, said while on, kept for the player and never with a key", async (t) => {
  const shelf = new Map();
  globalThis.localStorage = { getItem: (k) => shelf.get(k) ?? null, setItem: (k, v) => shelf.set(k, String(v)), removeItem: (k) => shelf.delete(k) };
  globalThis.sessionStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const KEY = "sk-test-FAKE-recording-key";
  globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: `REPLY: CHL | We hear you. ${KEY}` }, finish_reason: "stop" }], usage: { prompt_tokens: 10, completion_tokens: 5 } }), { headers: { "content-type": "application/json" } });
  airunHost({ game: () => ({ id: "seed-1", turn: 4, player: "PER" }) });
  const r = { ...loadRoute(), route: "address", preset: "openai", model: "gpt-5-mini", tools: false };
  assert.equal(r.record, undefined, "off by default");
  assert.equal(recordingWords(r), "");
  await setKey(r, KEY);
  await ask(r, "Talk to Chile.", new AbortController().signal, { kind: "chat" });
  assert.deepEqual(recordingOf(), [], "nothing kept while it is off");
  assert.match(setRecording(r, true), /^Recording is on: every prompt and reply is kept in this browser/);
  await ask(r, "Talk to Chile.", new AbortController().signal, { kind: "chat" });
  const kept = recordingOf();
  assert.deepEqual([kept.length, kept[0].game, kept[0].turn, kept[0].kind, kept[0].prompt], [1, "seed-1", 4, "chat", "Talk to Chile."]);
  assert.ok(!JSON.stringify(recordFile()).includes(KEY), "the reply is scrubbed of the key");
  assert.equal(setRecording(r, false), "");
  clearRecording(); assert.deepEqual(recordingOf(), []);
  forgetKeys(); airunHost(null);
  // the app: the shell writes to the data folder, under recordings, only for an ask that carries record
  const root = await mkdtemp(path.join(tmpdir(), "capo-rec-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const ai = createAi({ root, keys: { reveal: async () => KEY }, fetch: globalThis.fetch });
  await ai.ask({ preset: "openai", model: "gpt-5-mini" }, "Plain call.", { kind: "chat" });
  assert.deepEqual(await readdir(root).then((l) => l.filter((f) => f === "recordings")), [], "no record asked, no folder");
  await ai.ask({ preset: "openai", model: "gpt-5-mini" }, "Recorded call.", { kind: "chat", record: { game: "seed-1", turn: 4 } });
  const file = await readFile(path.join(ai.recordings, "capo-seed-1.jsonl"), "utf8"), line = JSON.parse(file.trim());
  assert.deepEqual([line.game, line.turn, line.prompt, line.preset], ["seed-1", 4, "Recorded call.", "openai"]);
  assert.ok(!file.includes(KEY));
  await assert.rejects(ai.ask({ preset: "openai" }, "x", { record: { game: "../x" } }), /bad record/);
});

test("prices the player enters, the refusal named, and a local server is free", () => {
  usePrices(PRICES);
  const shelf = new Map();
  globalThis.localStorage = { getItem: (k) => shelf.get(k) ?? null, setItem: (k, v) => shelf.set(k, String(v)), removeItem: (k) => shelf.delete(k) };
  const r = { ...loadRoute(), route: "address", preset: "together", model: "meta-llama/Llama-3.3-70B-Instruct-Turbo" };
  assert.equal(priceFor(r), null);
  assert.equal(setPrice(r, { in: 0.9, out: 0.9 }).own, true);
  assert.equal(setPrice(r, null), null);
  assert.equal(priceFor({ preset: "ollama", model: "llama3.1" }).in, 0);
  assert.equal(declined("I can't help with writing that scene."), true);
  assert.equal(declined("TURN: t1-abc\nEVENT: I can't help but notice the rain."), false, "a reply for the turn is never a refusal");
  assert.match(DECLINED, /^The model declined to write this turn\./);
});
