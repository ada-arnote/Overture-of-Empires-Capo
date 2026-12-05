// SPDX-License-Identifier: AGPL-3.0-or-later
// This game's AI log: one entry for each AI call a game makes, so fifty turns on two AIs can be measured. Each entry
// holds counts and fixed words only: the turn, the task, the service and model, tokens in and out (as the service
// reported them, or the app's estimate, marked which), the wait, the cost when a price is known, and the outcome with
// a short reason from a fixed list. Never the prompt, the reply or a key: the prompt's size is all that is kept.
// Plain data, no page: site/airun.js keeps it and shows it, and tools/prompt-bench.mjs uses the same estimate.

/** About 8,000 tokens sent each turn is the target, and 10,000 the ceiling (road map, phase 5). */
export const TARGET = 8000;
export const CEILING = 10000;
/**
 * The turn prompt's limit in characters (a token for every four): the target by default, never above the ceiling, and
 * 14,000 for a route the AI desk marks as a small model (plan 2.2). Past it the prompt trims its memory (turn.js).
 */
export const LIMIT = { prompt: TARGET * 4, most: CEILING * 4, small: 14000 };
/** The app's token estimate when a service reports none: a token for every four characters (a text, or its length). */
export const tokensOf = (text) => Math.ceil((typeof text === "number" ? Math.max(0, text) : String(text ?? "").length) / 4);
/** At most this many entries are kept for one game: the newest. */
export const MOST = 600;

export const OUTCOMES = { ok: "answered", repaired: "answered, mended", refused: "refused", rules: "fell back to the rules", failed: "failed" };
export const TASKS = { turn: "Turn", chat: "Chat", council: "Council", ask: "Question", character: "Character", import: "Import", check: "Check" };
/** A failed call's reason, by the kind of error site/ai.js throws. Fixed words: never the service's own. */
export const WHY = {
  rate: "too many requests", busy: "the service was busy", blocked: "the service could not be reached", time: "no answer in time",
  empty: "no text came back", key: "the key was refused", credit: "no credit on the account", model: "the model was not known",
  denied: "the service refused the call", address: "no address", offline: "this device was offline", stop: "stopped by the player",
  cut: "the reply was cut off", filter: "the service's safety filter stopped the reply", limit: "the reply allowance was refused, so Capo asked again without it",
  tools: "the reply form was refused, so Capo asked again for plain lines", held: "held by the daily limit", connect: "no AI connected", other: "the service answered with an error",
};
// what a reason may be: these words, the mends below, and counts. Nothing else gets into an entry.
export const MENDS = {
  dropped: (n) => `${n} line${n === 1 ? "" : "s"} of the reply left out by the reader`,
  // story rules 11 (ruling 178): how many of those each new check of the story record left out, for the pilot's measure
  dead: (n) => `${n} line${n === 1 ? "" : "s"} naming the dead or retired left out`,
  pact: (n) => `${n} line${n === 1 ? "" : "s"} telling war between pact partners left out`,
  // plan 2.3: the third check, "states"
  states: (n) => `${n} line${n === 1 ? "" : "s"} telling a state the record does not hold left out`,
  asked: "answered after Capo asked again without the allowance or the form",
  backup: "a backup route answered",
  unmatched: "the reply was not for this turn",
  noevents: "no event could be read from the reply",
  unread: "the reply could not be read",
  rules: "the AI gave no usable reply, so the rules moved the world",
  // plan 2.3: fewer than two narrator lines were left, so the gazette told the turn
  thin: "too few of the narrator's lines were left, so the gazette told the turn",
  // plan 2.6: a plain refusal in the model's own words, with no TURN line
  declined: "the model declined to write this turn",
  // plan 2.2: lines of memory a long prompt left out to fit its limit
  trimmed: (n) => `${n} line${n === 1 ? "" : "s"} of memory trimmed to fit the prompt`,
};
const REFUSED = new Set(["filter", "denied"]);
/** The outcome of one call from the kind of error it ended with ("ok" when none). */
export const outcomeOf = (kind) => (!kind || kind === "ok" ? "ok" : REFUSED.has(kind) ? "refused" : "failed");

const KNOWN_WHY = new Set([...Object.values(WHY), ...Object.values(MENDS).filter((v) => typeof v === "string")]);
const okWhy = (w) => KNOWN_WHY.has(w) || /^\d{1,3} lines? (?:of the reply left out by the reader|naming the dead or retired left out|telling war between pact partners left out|telling a state the record does not hold left out|of memory trimmed to fit the prompt)$/.test(w);
const int = (n, most = 1e9) => (Number.isFinite(Number(n)) ? Math.max(0, Math.min(most, Math.round(Number(n)))) : 0);
const word = (s, re, most) => (typeof s === "string" && re.test(s) ? s.slice(0, most) : "");
/**
 * One entry, cleaned: only these fields, each checked. A reason not from the fixed list is dropped, and a model name
 * keeps letters, digits and . _ : / - only, so no free text can ride in.
 */
export function entryOf(x = {}) {
  const why = (Array.isArray(x.why) ? x.why : [x.why]).filter((w) => typeof w === "string" && okWhy(w)).slice(0, 3);
  const cost = x.cost == null || x.cost === "" ? NaN : Number(x.cost);
  return {
    turn: int(x.turn, 1e6), task: Object.hasOwn(TASKS, x.task) ? x.task : "turn",
    service: word(x.service, /^[a-z0-9][a-z0-9-]{0,39}$/, 40), model: word(x.model, /^[A-Za-z0-9._:/@+-]{1,80}$/, 80),
    size: int(x.size, 1e7), tokensIn: int(x.tokensIn), tokensOut: int(x.tokensOut), cached: Math.min(int(x.cached), int(x.tokensIn)),
    estimated: { in: !!x.estimated?.in, out: !!x.estimated?.out },
    ms: int(x.ms, 36e5), cost: Number.isFinite(cost) && cost >= 0 ? Math.round(cost * 1e6) / 1e6 : null,
    outcome: Object.hasOwn(OUTCOMES, x.outcome) ? x.outcome : "failed", why: why.join("; "),
    at: int(x.at, 1e14),
  };
}
/** A list with one more entry, the newest MOST kept. */
export const addEntry = (list, x) => [...(Array.isArray(list) ? list : []), entryOf(x)].slice(-MOST);

/** Mean, 95th percentile (nearest rank) and largest of some numbers. */
export function stats(nums) {
  const v = nums.filter(Number.isFinite).sort((a, b) => a - b), n = v.length;
  if (!n) return { n: 0, mean: 0, p95: 0, max: 0 };
  return { n, mean: Math.round(v.reduce((s, x) => s + x, 0) / n), p95: v[Math.min(n - 1, Math.ceil(0.95 * n) - 1)], max: v[n - 1] };
}

/** Totals and averages for a game's log. sent: the tokens of each turn call that reached a service. */
export function summary(list) {
  const all = (Array.isArray(list) ? list : []).map(entryOf), turns = all.filter((x) => x.task === "turn");
  const sent = turns.filter((x) => x.tokensIn > 0);
  const outcomes = Object.fromEntries(Object.keys(OUTCOMES).map((k) => [k, all.filter((x) => x.outcome === k).length]));
  const priced = all.filter((x) => x.cost !== null);
  return {
    calls: all.length, turnCalls: turns.length, turnsPlayed: new Set(turns.map((x) => x.turn)).size,
    tokensIn: all.reduce((s, x) => s + x.tokensIn, 0), tokensOut: all.reduce((s, x) => s + x.tokensOut, 0),
    estimated: all.filter((x) => x.tokensIn > 0 && (x.estimated.in || x.estimated.out)).length,
    perTurn: stats(sent.map((x) => x.tokensIn)), wait: stats(all.filter((x) => x.ms > 0).map((x) => x.ms)),
    over: { target: sent.filter((x) => x.tokensIn > TARGET).length, ceiling: sent.filter((x) => x.tokensIn > CEILING).length },
    outcomes, cost: priced.length ? Math.round(priced.reduce((s, x) => s + x.cost, 0) * 1e4) / 1e4 : null, priced: priced.length,
  };
}

const n0 = (n) => Math.round(n).toLocaleString("en-GB");
/** Where a size stands against the target and the ceiling, in plain words. */
export const against = (t) => (t > CEILING ? `over the ${n0(CEILING)} ceiling` : t > TARGET ? `over the ${n0(TARGET)} target, under the ${n0(CEILING)} ceiling` : `under the ${n0(TARGET)} target`);
/** The summary in short plain sentences. */
export function summaryWords(s) {
  if (!s.calls) return ["No AI calls in this game yet."];
  const o = s.outcomes, out = [`${s.calls} AI call${s.calls === 1 ? "" : "s"} in this game, ${s.turnCalls} for turns, over ${s.turnsPlayed} turn${s.turnsPlayed === 1 ? "" : "s"}.`];
  if (s.perTurn.n) out.push(`A turn sent about ${n0(s.perTurn.mean)} tokens on average: ${against(s.perTurn.mean)}. The largest sent ${n0(s.perTurn.max)}: ${against(s.perTurn.max)}.${s.over.target ? ` ${s.over.target} turn call${s.over.target === 1 ? " was" : "s were"} over the target${s.over.ceiling ? `, ${s.over.ceiling} over the ceiling` : ""}.` : ""}`);
  out.push(`In all, ${n0(s.tokensIn)} tokens sent and ${n0(s.tokensOut)} received${s.estimated ? `; ${s.estimated} call${s.estimated === 1 ? "'s" : "s'"} counts are the app's estimate, as the service gave none` : ""}.`);
  if (s.wait.n) out.push(`A call took ${(s.wait.mean / 1000).toFixed(1)} seconds on average, ${(s.wait.max / 1000).toFixed(1)} at most.`);
  out.push(`Answered: ${o.ok}. Mended: ${o.repaired}. Refused: ${o.refused}. Fell back to the rules: ${o.rules}. Failed: ${o.failed}.`);
  out.push(s.cost === null ? "Cost: Capo knows no price for these routes, so none is counted." : `Cost: about ${s.cost} US dollars, for the ${s.priced} call${s.priced === 1 ? "" : "s"} with a known price.`);
  return out;
}

// ---- a plain refusal (plan 2.6) ----
// the words models use to decline: a reply with no TURN line that says one of these is a refusal, not a broken reply
const REFUSAL = /\b(I can(?:no|')t (?:help|assist|write|continue|create|do|produce|provide)|I(?:'m| am) (?:not able|unable) to|I won'?t (?:write|help|continue|produce)|I must decline|I(?:'m| am) sorry, but I|cannot (?:assist|comply) with|against (?:my|our) (?:guidelines|policies|usage polic\w+))\b/i;
/** Whether a reply that is not for this turn is the model declining to write it. */
export const declined = (text) => REFUSAL.test(String(text || "").slice(0, 2000)) && !/^\s*(?:[-*>]\s*)?\**TURN\s*[:.-]/im.test(String(text || ""));
/** What the player reads when the model declined (game.js): what happened, and what to try. */
export const DECLINED = "The model declined to write this turn. Ask again, change the actions that may have worried it, or choose another model; with no answer, the rules can move the world.";

// ---- prices and the estimate before a call (plan 2.6, decision 9) ----
/** A row older than this many days says it may be out of date. */
export const STALE_DAYS = 90;
const DAY = /^\d{4}-\d{2}-\d{2}$/, money = (n) => (Number.isFinite(Number(n)) && Number(n) >= 0 ? Number(n) : null);
const daysApart = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
/**
 * The price of a service's model on a day, from a price table (site/prices.json: { rows: [{ service, model, in, out,
 * cached?, write?, checked, page, note?, from?, until? }] }, US dollars a million tokens), or from the player's own row
 * (own: { "service/model": { in, out, cached? } }), which wins. A row with from or until counts only on those days.
 * Returns { in, out, cached, write, checked, page, note, own, old } or null when no price is known. cached is the price
 * of a token read from a cache (the input price when the service names none); write, of one written to it (Anthropic).
 */
export function priceOf(table, service, model, day = new Date().toISOString().slice(0, 10), own = null) {
  const mine = own && typeof own === "object" ? own[`${service}/${model}`] : null;
  if (mine && money(mine.in) !== null && money(mine.out) !== null) return { in: money(mine.in), out: money(mine.out), cached: money(mine.cached) ?? money(mine.in), write: money(mine.in), checked: "", page: "", note: "your own price", own: true, old: false };
  const rows = Array.isArray(table?.rows) ? table.rows : [];
  const r = rows.find((x) => x && x.service === service && x.model === model && (!DAY.test(x.from || "") || day >= x.from) && (!DAY.test(x.until || "") || day <= x.until));
  if (!r || money(r.in) === null || money(r.out) === null) return null;
  const checked = DAY.test(r.checked || "") ? r.checked : "";
  return { in: money(r.in), out: money(r.out), cached: money(r.cached) ?? money(r.in), write: money(r.write) ?? money(r.in), checked, page: typeof r.page === "string" ? r.page : "", note: typeof r.note === "string" ? r.note : "", own: false, old: !checked || daysApart(checked, day) > STALE_DAYS };
}
/**
 * The cost in US dollars of one call from its tokens: u { in (all input), out, cached (read from a cache), written (to
 * it) } and a price from priceOf. Tokens read are paid at the cached price, tokens written at the write price, the rest
 * at the input price. null when no price is known.
 */
export function costOf(u, price) {
  if (!price) return null;
  const cached = Math.max(0, Number(u.cached) || 0), written = Math.max(0, Number(u.written) || 0), plain = Math.max(0, (Number(u.in) || 0) - cached - written);
  return (plain * price.in + cached * price.cached + written * (price.write ?? price.in) + Math.max(0, Number(u.out) || 0) * price.out) / 1e6;
}
/**
 * The estimate before a turn's call, for the AI desk: tokensIn (the prompt and system text, or the prompt itself), most
 * (the reply allowance in tokens), price, and the game's log so far (this game's entries, for the cached share and the
 * usual reply). Returns { tokensIn, outMost, outLikely, cachedShare, cost (likely), costMost (no cache, the whole
 * allowance), sofar (the game's priced calls), turns (turn calls so far), fifty (fifty turns at this rate), price }.
 * The likely cost reads the cached share from the last turn call, and the reply length from the last three.
 */
export function estimateTurn({ prompt = "", tokensIn = null, most = 1800, price = null, log = [] } = {}) {
  const tin = tokensIn ?? tokensOf(prompt), all = (Array.isArray(log) ? log : []).map(entryOf), turns = all.filter((x) => x.task === "turn" && x.tokensIn > 0);
  const recent = turns.slice(-3), share = recent.length ? Math.min(0.95, recent.at(-1).cached / recent.at(-1).tokensIn) : 0; // the last turn's share: a first turn is never cached
  const outLikely = recent.length ? Math.min(most, Math.round(recent.reduce((s, x) => s + x.tokensOut, 0) / recent.length)) : most;
  const cost = costOf({ in: tin, cached: Math.round(tin * share), out: outLikely }, price), costMost = costOf({ in: tin, cached: 0, out: most }, price);
  const priced = all.filter((x) => x.cost !== null), sofar = priced.length ? priced.reduce((s, x) => s + x.cost, 0) : null;
  const played = new Set(turns.map((x) => x.turn)).size, each = played && sofar !== null ? sofar / played : cost;
  return { tokensIn: tin, outMost: most, outLikely, cachedShare: Math.round(share * 100), cost, costMost, sofar, turns: played, fifty: each === null ? null : each * 50, price };
}
const dollars = (n) => (n === null ? "" : n < 0.01 ? `under a cent (${n.toFixed(4)} US dollars)` : `about ${n < 1 ? n.toFixed(3) : n.toFixed(2)} US dollars`);
/** The estimate in plain sentences: this turn, the game so far, fifty turns at this rate, and the price's date. */
export function estimateWords(e) {
  const out = [`This turn: about ${n0(e.tokensIn)} tokens in${e.cachedShare ? ` (about ${e.cachedShare}% of them cached, as on the last turns)` : ""}, up to ${n0(e.outMost)} out.`];
  if (!e.price) return [...out, "No price is known for this model, so Capo cannot say what it costs. You may enter its price yourself."];
  if (e.price.in === 0 && e.price.out === 0) return [...out, "Free: this model costs nothing to call."];
  out[0] = `${out[0].slice(0, -1)}; ${dollars(e.cost)}, at most ${dollars(e.costMost).replace(/^about /, "")}.`;
  if (e.sofar !== null) out.push(`This game so far: ${dollars(e.sofar)}, over ${e.turns} turn${e.turns === 1 ? "" : "s"}.`);
  if (e.fifty !== null) out.push(`At this rate, fifty turns: ${dollars(e.fifty)}.`);
  out.push(e.price.own ? "By the price you entered." : `By the price checked on ${e.price.checked || "an unknown day"}${e.price.old ? ", which may be out of date" : ""}${e.price.note ? ` (${e.price.note})` : ""}.`);
  return out;
}

export const HEADS = ["Turn", "Task", "Service", "Model", "Prompt characters", "Tokens in", "Tokens out", "Counted", "Wait (s)", "Cost", "Outcome", "Why"];
/** One entry as a row of words, for the table and the text. */
export const rowOf = (x) => [String(x.turn), TASKS[x.task] || x.task, x.service || "-", x.model || "-", String(x.size), String(x.tokensIn), String(x.tokensOut),
  x.estimated.in || x.estimated.out ? `estimated (${[x.estimated.in && "in", x.estimated.out && "out"].filter(Boolean).join(", ")})` : x.tokensIn || x.tokensOut ? "reported" : "-",
  (x.ms / 1000).toFixed(1), x.cost === null ? "-" : String(x.cost), OUTCOMES[x.outcome], x.why || "-"];
/** The whole log as text: the summary, then one line for each call, columns split by tabs. */
export function logText(list, title = "This game's AI log") {
  const all = (Array.isArray(list) ? list : []).map(entryOf);
  return [title, ...summaryWords(summary(all)), "", HEADS.join("\t"), ...all.map((x) => rowOf(x).join("\t"))].join("\n");
}
/** The log as a file: data only, for Save the log. */
export function logFile(list, game = {}) {
  const all = (Array.isArray(list) ? list : []).map(entryOf);
  return { format: "capo-ai-log", v: 1, game: { id: word(game.id, /^[A-Za-z0-9-]{1,40}$/, 40), player: word(game.player, /^[A-Z0-9]{2,6}$/, 6), turn: int(game.turn, 1e6) },
    target: TARGET, ceiling: CEILING, summary: summary(all), entries: all };
}

/**
 * The entries for one asking: attempts as site/ai.js tells each one (onCall), in order. end, for the attempt that
 * gave text: { outcome, why } once the game has read the reply. An attempt that ended in an error has its own outcome.
 */
export function entriesFor(turn, task, attempts, end = null) {
  const list = Array.isArray(attempts) ? attempts : [], last = list.length - 1, mended = list.some((a) => a.result === "limit" || a.result === "tools");
  return list.map((a, i) => {
    const base = { turn, task, service: a.service, model: a.model, size: a.size, tokensIn: a.tokensIn, tokensOut: a.tokensOut, cached: a.cached || 0, estimated: a.estimated, ms: a.ms, cost: a.cost ?? null, at: a.at };
    if (a.result !== "ok" || i !== last) return { ...base, outcome: outcomeOf(a.result === "ok" ? "other" : a.result), why: WHY[a.result] || WHY.other };
    const why = [...(end?.why ? [].concat(end.why) : []), ...(mended ? [MENDS.asked] : []), ...(list.some((b) => b.result !== "ok" && !["limit", "tools"].includes(b.result)) ? [MENDS.backup] : [])];
    const outcome = end?.outcome && end.outcome !== "ok" ? end.outcome : mended ? "repaired" : "ok";
    return { ...base, outcome, why };
  });
}
