#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// The narrator run (plan 2.1, ruling 183): Capo played by script against a real AI, for a stated number of turns,
// under a spending cap the owner sets.
//
//   CAPO_AI_KEY=... node tools/narrator-run.mjs --scenario late-2026 --turns 50 --service openai --model gpt-5-mini \
//     --cap 2 --price-in 0.25 --price-out 2 [--price-cached 0.025] [--out <folder>] [--summary <file>] [--small]
//   node tools/narrator-run.mjs --mock --turns 5      the same run against a stand-in AI: no key, no network
//
// The key is read from the environment (CAPO_AI_KEY) for this run only and written nowhere: not in the transcript,
// the summary, the console or an address. A run on a real service needs --cap (US dollars) and a price for the model
// (--price-in and --price-out, dollars a million tokens, or a row for it in site/prices.json when that table exists);
// before each turn the run adds the worst case of the coming call (the prompt, and the whole reply allowance) to what
// it has spent, and stops before it would pass the cap. Three failed calls running also stop it.
// It writes two things:
// - a transcript (each turn's prompt and reply), to the out folder: a new temp folder unless named, and never a folder
//   inside the repository. It is the owner's play: it stays on their machine and is never committed;
// - a summary of counts with no story text: tokens in and out a turn, cached tokens, cost by the price given, waits,
//   outcomes (answered, mended, refused, failed, fell back to the rules), lines left out by each check, moves proposed
//   and refused, and prompt trims. It goes to the out folder as summary.json, and with --summary to that file too
//   (the owner's docs/reports/), which may be committed (ruling 183 (1)).
// The scripted player is the prompt bench's (tools/prompt-bench.mjs): the country with the most land neighbours, two
// actions a turn, a month a turn. The rules close every turn as the game does.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, appendFileSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closeTurn, readWorldReply, trimWords, worldPromptOf } from "../src/story/turn.js";
import { markTurn } from "../src/story/branches.js";
import { SHAPES } from "../src/story/wire.js";
import { LIMIT, stats, tokensOf } from "../src/story/airun.js";
import { AI_BASES } from "../site/config.js";
import { BUDGET, cachedOf, thinks } from "../site/ai.js";
import { actionsFor, benchGame, benchView, benchWorlds, fuller, othersOf } from "./prompt-bench.mjs";
import { insideRepo } from "./import-trial.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const FORMAT = "capo-narrator-run";
/** The services a run may call, by the shape each speaks. */
export const SERVICES = { openai: "openai", openrouter: "openai", groq: "openai", mistral: "openai", deepseek: "openai", together: "openai", cerebras: "openai", anthropic: "anthropic", gemini: "gemini" };
// a plain refusal, in the words models use for one: the reply is counted as refused, never as a broken reply
const REFUSAL = /\b(I can(?:no|')t (?:help|assist|write|continue|create|do)|I(?:'m| am) (?:not able|unable) to|I won'?t (?:write|help|continue)|I must decline|cannot (?:assist|comply) with)\b/i;

/** A price row from site/prices.json for a service and model, when that table exists: { in, out, cached, checked }. */
export function priceRow(service, model, root = ROOT) {
  const file = path.join(root, "site", "prices.json");
  if (!existsSync(file)) return null;
  try {
    const rows = JSON.parse(readFileSync(file, "utf8")).rows || [];
    const r = rows.find((x) => x.service === service && x.model === model);
    return r && Number.isFinite(r.in) && Number.isFinite(r.out) ? { in: r.in, out: r.out, cached: Number.isFinite(r.cached) ? r.cached : r.in, checked: r.checked || "", source: "site/prices.json" } : null;
  } catch { return null; }
}
/** Cost in US dollars of one call, from tokens and a price a million tokens. Cached tokens are paid at the cached price. */
export const costOf = (u, price) => (price ? ((Math.max(0, u.in - u.cached) * price.in) + (u.cached * price.cached) + (u.out * price.out)) / 1e6 : null);

/** The stand-in AI as a fetch: an answer in the common chat-completions form, with usage and, after the first turn, a cached share. */
export function mockFetch({ refuseOn = [], failOn = [] } = {}) {
  let n = 0;
  return async (url, init) => {
    n++;
    const body = JSON.parse(init.body), prompt = body.messages.at(-1).content;
    if (failOn.includes(n)) return new Response(JSON.stringify({ error: { message: "busy" } }), { status: 503, headers: { "content-type": "application/json" } });
    const turn = Number((prompt.match(/TURN: t(\d+)-/) || [])[1]) || 1;
    const g = { turn, date: (prompt.match(/- The date is (\d{4}-\d{2}-\d{2})/) || [])[1] || "2026-12-01", player: (prompt.match(/- The player is [^(]*\(([A-Z0-9]{3})\)/) || [])[1] || "AAA" };
    const others = [...prompt.matchAll(/\(([A-Z]{3})\)/g)].map((m) => m[1]).filter((c, i, a) => c !== g.player && a.indexOf(c) === i);
    const text = refuseOn.includes(n) ? "I can't help with writing that scene." : fuller(prompt, g, others.length ? others : [g.player], false);
    const sent = tokensOf(prompt), cached = n > 1 ? Math.floor(sent * 0.6) : 0;
    return new Response(JSON.stringify({ choices: [{ message: { content: text }, finish_reason: "stop" }], usage: { prompt_tokens: sent, completion_tokens: tokensOf(text), prompt_tokens_details: { cached_tokens: cached } } }), { status: 200, headers: { "content-type": "application/json" } });
  };
}

/** One call, as site/ai.js makes it, without a page: { text, end, sent, got, cached, ms } or { error: kind, status, ms }. */
async function call(o, prompt) {
  const shape = SHAPES[SERVICES[o.service]], c = { p: { id: o.service, limit: o.service === "openai" ? "max_completion_tokens" : "" }, base: o.base, key: o.key, model: o.model, prompt, system: "", max: o.max, stream: false, tool: null };
  const a = { text: "", args: "", thinking: 0, end: "", sent: 0, got: 0, cached: 0 }, t0 = Date.now();
  let res;
  try { res = await o.fetch(shape.url(c), { method: "POST", headers: { "Content-Type": "application/json", ...shape.head(c.key) }, body: JSON.stringify(shape.body(c)) }); } catch { return { error: "blocked", status: 0, ms: Date.now() - t0 }; }
  if (!res.ok) {
    const raw = await res.text().catch(() => "");
    return { error: res.status === 429 ? "rate" : res.status >= 500 ? "busy" : /safety|content[ _]?policy|filter|moderation/i.test(raw) ? "filter" : res.status === 401 || res.status === 403 ? "key" : "other", status: res.status, ms: Date.now() - t0 };
  }
  try { const d = await res.json(); shape.take(d, a); a.cached = cachedOf(d) || 0; } catch { return { error: "empty", status: res.status, ms: Date.now() - t0 }; }
  return { ...a, ms: Date.now() - t0 };
}
const scrubbed = (t, key) => (key ? String(t).split(key).join("[key]") : String(t));

/**
 * Play the run. o: { scenario, turns, service, model, base, key, cap, price: {in, out, cached}, out, fetch, small, root,
 * mock, summaryFile, log }. Returns the summary (counts only), also written to out/summary.json.
 */
export async function narratorRun(o) {
  const root = o.root || ROOT, w = o.worlds || benchWorlds(root), log = o.log || (() => {});
  const service = o.mock ? "openai" : o.service, model = o.mock ? "stand-in" : o.model;
  if (!SERVICES[service]) throw new Error(`No service "${service}": one of ${Object.keys(SERVICES).join(", ")}.`);
  if (!o.mock && !o.key) throw new Error("No key: set CAPO_AI_KEY for this run. It is read for the run and written nowhere.");
  if (!o.mock && !(o.cap > 0)) throw new Error("No spending cap: give --cap in US dollars.");
  const price = o.price || (o.mock ? { in: 1, out: 4, cached: 0.1, source: "the stand-in's made-up price" } : priceRow(service, model, root));
  if (!o.mock && !price) throw new Error(`No price known for ${service} ${model}: give --price-in and --price-out (US dollars a million tokens), so the cap can be kept.`);
  if (!o.out || insideRepo(o.out, root)) throw new Error("The out folder must be outside the repository.");
  const b = benchGame(o.scenario, w, `n${String(o.scenario).replace(/[^a-z0-9]/g, "").slice(0, 8)}`);
  if (!b) throw new Error(`No scenario "${o.scenario}".`);
  mkdirSync(o.out, { recursive: true });
  const transcript = path.join(o.out, "transcript.jsonl"), max = Math.round(BUDGET.turn * (thinks({ model }) ? 4 : 1));
  writeFileSync(transcript, "");
  const ask = { service, model, base: o.base || AI_BASES[service] || "", key: o.key || "", max, fetch: o.fetch || (o.mock ? mockFetch() : fetch) };
  const rows = []; let spent = 0, stopped = "", fails = 0;
  for (let t = 0; t < o.turns; t++) {
    const { g } = b, { m, view, to } = benchView(b, o.small ? LIMIT.small : 0), actions = actionsFor(t);
    const { text: prompt, trim } = worldPromptOf(g, view, actions, to);
    const worst = costOf({ in: tokensOf(prompt), cached: 0, out: max }, price);
    if (o.cap > 0 && spent + worst > o.cap) { stopped = `the cap: the next turn could cost up to ${worst.toFixed(4)} dollars, with ${spent.toFixed(4)} of ${o.cap} spent`; break; }
    const a = await call(ask, prompt), row = { turn: g.turn, size: prompt.length, tokensIn: a.sent || 0, tokensOut: a.got || 0, cached: a.cached || 0, estimated: !a.sent, ms: a.ms, trim: trim.lines };
    if (a.error) {
      Object.assign(row, { outcome: a.error === "filter" ? "refused" : "failed", why: a.error, status: a.status, cost: 0 });
      fails = row.outcome === "failed" ? fails + 1 : 0;
    } else {
      fails = 0;
      if (!row.tokensIn) row.tokensIn = tokensOf(prompt);
      if (!row.tokensOut) row.tokensOut = tokensOf(a.text);
      row.cost = costOf({ in: row.tokensIn, cached: row.cached, out: row.tokensOut }, price);
      spent += row.cost;
      const r = a.end === "filter" ? { matched: false } : readWorldReply(a.text, g, m.known, to, false, m.codeOf, view.name);
      appendFileSync(transcript, `${JSON.stringify({ turn: g.turn, prompt: scrubbed(prompt, o.key), reply: scrubbed(a.text, o.key) })}\n`);
      if (r.matched && r.events.length) {
        const entry = closeTurn(g, r, m.geo, actions), refusedMoves = entry.receipt.filter((x) => x.ok === false).length;
        Object.assign(row, { outcome: r.dropped.length ? "repaired" : "ok", events: r.events.length, news: r.news.length, moves: r.moves.length, refusedMoves, dropped: r.dropped.length, dead: r.left?.dead || 0, pact: r.left?.pact || 0, states: r.left?.states || 0, people: r.people.length, threads: r.threads.length });
        markTurn(g, "2026-12-01T00:00:00.000Z");
        rows.push(row); log(`turn ${row.turn}: ${row.outcome}, ${row.tokensIn} in, ${row.tokensOut} out, ${row.cached} cached`);
        continue;
      }
      Object.assign(row, { outcome: a.end === "filter" || (!r.matched && REFUSAL.test(a.text || "")) ? "refused" : "failed", why: r.matched ? "noevents" : "unmatched" });
    }
    // no usable reply: the rules move the world, as the game does
    closeTurn(g, { rules: true, moves: [], events: [], news: [], summary: "", dropped: [], stop: to, people: [], threads: [], ifs: [] }, m.geo, actions);
    markTurn(g, "2026-12-01T00:00:00.000Z");
    row.rules = true; rows.push(row); log(`turn ${row.turn}: ${row.outcome} (${row.why}), the rules moved the world`);
    if (fails >= 3) { stopped = "three failed calls running"; break; }
  }
  const summary = summaryOf({ scenario: o.scenario, title: b.sc.s.title, player: b.player, service, model, asked: o.turns, cap: o.cap || null, price, small: !!o.small, rows, stopped, date: (o.now || (() => new Date()))().toISOString().slice(0, 10) });
  writeFileSync(path.join(o.out, "summary.json"), `${JSON.stringify(summary, null, 1)}\n`);
  if (o.summaryFile) { mkdirSync(path.dirname(path.resolve(o.summaryFile)), { recursive: true }); writeFileSync(o.summaryFile, `${JSON.stringify(summary, null, 1)}\n`); }
  return summary;
}

const sum = (rows, k) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);
/** The summary: counts and fixed words only, never a prompt, a reply or a key. */
export function summaryOf({ scenario, title, player, service, model, asked, cap, price, small, rows, stopped, date }) {
  const answered = rows.filter((r) => r.outcome === "ok" || r.outcome === "repaired"), tin = sum(rows, "tokensIn"), cached = sum(rows, "cached");
  const outcomes = Object.fromEntries(["ok", "repaired", "refused", "failed"].map((k) => [k, rows.filter((r) => r.outcome === k).length]));
  const leftTurns = answered.filter((r) => r.dropped > 0).length;
  return {
    format: FORMAT, v: 1, date, scenario, title, player, service, model, small,
    turns: { asked, played: rows.length, answered: answered.length, rules: rows.filter((r) => r.rules).length }, stopped: stopped || null,
    cap, price: price ? { in: price.in, out: price.out, cached: price.cached, source: price.source || "given for this run", ...(price.checked ? { checked: price.checked } : {}) } : null,
    tokens: { in: tin, out: sum(rows, "tokensOut"), cached, cachedShare: tin ? Math.round((100 * cached) / tin) : 0, perTurnIn: stats(rows.map((r) => r.tokensIn)), perTurnOut: stats(rows.map((r) => r.tokensOut)), estimated: rows.filter((r) => r.estimated && r.tokensIn).length },
    cost: Math.round(sum(rows, "cost") * 1e6) / 1e6, wait: stats(rows.map((r) => r.ms)), outcomes,
    leftOut: { lines: sum(answered, "dropped"), dead: sum(answered, "dead"), pact: sum(answered, "pact"), states: sum(answered, "states"), form: sum(answered, "dropped") - sum(answered, "dead") - sum(answered, "pact") - sum(answered, "states"), turnsWithAny: leftTurns, share: answered.length ? Math.round((100 * leftTurns) / answered.length) : 0 },
    moves: { proposed: sum(answered, "moves"), refused: sum(answered, "refusedMoves") }, trims: { turns: rows.filter((r) => r.trim > 0).length, lines: sum(rows, "trim") },
    thin: `One run of ${rows.length} turn${rows.length === 1 ? "" : "s"} on one model and one scenario: thin evidence. Compare it with other models and scenarios before drawing a conclusion.`,
    rows: rows.map(({ turn, size, tokensIn, tokensOut, cached, estimated, ms, cost, outcome, why, status, events, news, moves, refusedMoves, dropped, dead, pact, states, people, threads, trim, rules }) => ({ turn, size, tokensIn, tokensOut, cached, estimated, ms, cost, outcome, ...(why ? { why } : {}), ...(status ? { status } : {}), events: events || 0, news: news || 0, moves: moves || 0, refusedMoves: refusedMoves || 0, dropped: dropped || 0, dead: dead || 0, pact: pact || 0, states: states || 0, people: people || 0, threads: threads || 0, trim, ...(rules ? { rules: true } : {}) })),
  };
}
/** The summary in short plain lines, for the console. */
export function summaryText(s) {
  const o = s.outcomes;
  return [`${s.title} (${s.scenario}) as ${s.player}, on ${s.service} ${s.model}${s.small ? ", small-model prompt" : ""}: ${s.turns.played} of ${s.turns.asked} turns played${s.stopped ? `, stopped by ${s.stopped}` : ""}.`,
    `Answered ${o.ok}, mended ${o.repaired}, refused ${o.refused}, failed ${o.failed}; the rules moved the world on ${s.turns.rules}.`,
    `Tokens in ${s.tokens.in} (mean ${s.tokens.perTurnIn.mean} a turn, ${s.tokens.cachedShare}% cached), out ${s.tokens.out}. Cost about ${s.cost} US dollars${s.price ? ` at ${s.price.in} in, ${s.price.out} out a million (${s.price.source})` : ""}${s.cap ? `, cap ${s.cap}` : ""}.`,
    `Left out: ${s.leftOut.lines} lines (${s.leftOut.dead} naming the dead, ${s.leftOut.pact} pact war, ${s.leftOut.states} states, ${s.leftOut.form} by form), on ${s.leftOut.turnsWithAny} of ${s.turns.answered} answered turns (${s.leftOut.share}%; the bar is under 20%).`,
    `Moves proposed ${s.moves.proposed}, refused by the rules ${s.moves.refused}. Prompt trims on ${s.trims.turns} turns, ${s.trims.lines} lines. Wait: mean ${(s.wait.mean / 1000).toFixed(1)} s, most ${(s.wait.max / 1000).toFixed(1)} s.`,
    s.thin].join("\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), val = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; }, num = (k) => (val(k) === undefined ? undefined : Number(val(k)));
  const mock = args.includes("--mock"), out = path.resolve(val("--out") || mkdtempSync(path.join(os.tmpdir(), "narrator-run-")));
  const price = num("--price-in") !== undefined && num("--price-out") !== undefined ? { in: num("--price-in"), out: num("--price-out"), cached: num("--price-cached") ?? num("--price-in"), source: "given for this run" } : null;
  try {
    const s = await narratorRun({ scenario: val("--scenario") || "late-2026", turns: Math.max(1, Math.min(200, num("--turns") || 50)), service: val("--service") || "openai", model: val("--model") || "", base: val("--base"),
      key: mock ? "" : process.env.CAPO_AI_KEY || "", cap: num("--cap") || 0, price: price || undefined, out, mock, small: args.includes("--small"), summaryFile: val("--summary"), log: (l) => console.log(l) });
    console.log(`\n${summaryText(s)}\n\nTranscript (never commit it): ${path.join(out, "transcript.jsonl")}\nSummary: ${path.join(out, "summary.json")}${val("--summary") ? ` and ${path.resolve(val("--summary"))}` : ""}`);
  } catch (e) { console.error(e.message); process.exitCode = 2; }
}
