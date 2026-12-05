// SPDX-License-Identifier: AGPL-3.0-or-later
// How Capo reaches an AI: a service the player connects with their own key, or a server on the player's computer
// (addresses in config.js; the page's rule reaches only those and this computer). There is no copy-and-paste route
// (ruling 142). A key is kept apart from the settings, in this tab only or on this device if
// asked, and never goes in a save, a file, a web address, a message shown or the console, nor to another service.
// The page parts at the end (settings, waiting box, connect box) are built from elements and text, never markup.
// In the desktop app (the bridge's info().can names ai.ask) the page holds no key at all: a key goes to bridge.keys,
// and every call goes through bridge.ai, where the shell adds the key. Everything else here works the same.
import { AI_BASES } from "./config.js";
import { bridge as pageBridge } from "./bridge.js";
import { scrub as scrubKeys } from "./scrub.js";
import { formatOf, linesFrom, toolOf } from "../src/story/replyform.js";
import { SHAPES, splitEvents } from "../src/story/wire.js";
// airun hook: the app's token estimate, shared with this game's AI log and tools/prompt-bench.mjs
import { LIMIT, costOf, estimateTurn, estimateWords, priceOf, tokensOf } from "../src/story/airun.js";
// plan 2.6 and ruling 183 (2): the game in hand, for the recording switch (site/airun.js keeps it for the AI log)
import { gameInHand } from "./airun.js";
// mcp and plugins hook: the bridge to the player's own AI app, and data-only plugins (site/aimore.js)
import { aiMore, bridgeAsk, bridgePart, deskPart, pluginPart, voiceNow } from "./aimore.js";
// guide hook (ruling 153.8): Choose an AI, the guide to the services, free routes first (site/aiguide.js)
import { guidePart } from "./aiguide.js";

/** The reply allowance in tokens for each kind of call (lane 2 review). A thinking model gets four times as much. */
export const BUDGET = { turn: 1800, chat: 400, council: 500, ask: 500, character: 300, check: 300 };
export const thinks = (r) => !!r.think || /gpt-5|\bo[134]\b|o[134]-|reasoner|gemini-[23]|thinking|gpt-oss|qwen3|\br1\b/i.test(r.model || "");
export const allowance = (r, kind, tool) => Math.round((BUDGET[kind] || BUDGET.turn) * (thinks(r) ? 4 : 1) * (tool ? 1.5 : 1));
/**
 * The turn prompt's limit in characters for a route (plan 2.2): the 8,000-token target, or 14,000 for a route the
 * player marks as a small model, which reads a short prompt better. The game passes it as world.limit.
 */
export const promptLimit = (r) => (r?.small ? LIMIT.small : LIMIT.prompt);
/**
 * Cached prompt tokens, where each service reports them (the shared reader in wire.js does not): the common form's
 * prompt_tokens_details (OpenAI, Groq, OpenRouter), its Responses form, DeepSeek's prompt_cache_hit_tokens, Anthropic's
 * cache_read_input_tokens and Gemini's cachedContentTokenCount (plan 2.6, each read from the service's own page).
 */
export const cachedOf = (d) => d?.usage?.prompt_tokens_details?.cached_tokens ?? d?.usage?.input_tokens_details?.cached_tokens ?? d?.usage?.prompt_cache_hit_tokens ?? d?.usage?.cache_read_input_tokens ?? d?.message?.usage?.cache_read_input_tokens ?? d?.usageMetadata?.cachedContentTokenCount ?? 0;

// cors: "yes" it answers web pages; "check" not yet seen doing so; "local" on this computer, which must let this page in.
const P = (id, name, shape, cors, models, about, more) => ({ id, name, shape, cors, tools: true, models, about, base: AI_BASES[id] || "", ...more });
export const PRESETS = [
  P("openrouter", "OpenRouter", "openai", "yes", ["openrouter/free", "openrouter/auto", "meta-llama/llama-3.3-70b-instruct:free"], "Many models on one key, some free: about 50 free calls a day. Give the key a spending limit."),
  P("groq", "Groq", "openai", "yes", ["llama-3.3-70b-versatile", "openai/gpt-oss-120b", "llama-3.1-8b-instant"], "Fast open models; a free tier limited by tokens a day."),
  P("openai", "OpenAI", "openai", "yes", ["gpt-5-mini", "gpt-4.1-mini", "gpt-5"], "Paid by use.", { limit: "max_completion_tokens" }),
  P("anthropic", "Anthropic (Claude)", "anthropic", "yes", ["claude-haiku-4-5", "claude-sonnet-4-6", "claude-opus-4-5"], "Paid by use."),
  P("gemini", "Google Gemini", "gemini", "yes", ["gemini-3.8-flash"], "A free tier, where Google may use what you send to improve its products; its terms ask for 18 or over."),
  P("mistral", "Mistral", "openai", "yes", ["mistral-small-latest", "mistral-large-latest"], "Needs billing: the free plan has no app access.", { choice: "any" }),
  P("deepseek", "DeepSeek", "openai", "check", ["deepseek-flash"], "Paid by use, cheap."),
  P("together", "Together AI", "openai", "check", ["meta-llama/Llama-3.3-70B-Instruct-Turbo"], "Paid by use."),
  P("cerebras", "Cerebras", "openai", "yes", ["llama-3.3-70b", "gpt-oss-120b"], "Very fast; a trial credit, then paid."),
  P("ollama", "Ollama, on this computer", "openai", "local", ["llama3.1", "qwen2.5"], "Free and private. Set OLLAMA_ORIGINS to this site's address, then restart Ollama.", { local: true }),
  P("lmstudio", "LM Studio, on this computer", "openai", "local", [], "Free and private. Start its server with CORS turned on.", { local: true }),
  P("llamacpp", "llama.cpp server, on this computer", "openai", "local", [], "Free and private; llama-server lets pages in by default.", { local: true, tools: false }),
  P("custom", "Other, on this computer", "openai", "local", [], "Any server here that speaks the common chat-completions form (vLLM, LiteLLM, Jan, KoboldCpp), at an address ending in /v1.", { custom: true, tools: false }),
];
/** These need a server in between (they turn web pages away, or this page may not reach them). Capo ships none. */
export const NEEDS_PROXY = ["Azure OpenAI", "Amazon Bedrock", "Google Vertex AI", "SambaNova", "any service not listed"];
/** The services that work, in a player's words: shown wherever Capo needs an AI and none is connected. */
export const WORKS = "Free to start: OpenRouter's free models, Groq and Google Gemini have free tiers, and Cerebras a trial credit. Free and private, on your own computer: Ollama, LM Studio or a llama.cpp server. Paid by use: OpenAI, Anthropic (Claude), Mistral, DeepSeek and Together AI.";

const ORIGINS = [...new Set(Object.values(AI_BASES).map((b) => new URL(b).origin).filter((o) => o.startsWith("https:")))];
/** The page rule's connect-src, exactly: its own site, each service above, and this computer. */
export const CONNECT = ["'self'", ...ORIGINS, "http://localhost:*", "http://127.0.0.1:*"];
/** Why an address cannot be used: not an address at all, or not this computer. */
function addressWrong(base) {
  let u; try { u = new URL(base); } catch { u = null; }
  if (!u || !/^https?:$/.test(u.protocol)) return `${base ? `"${base}" is not a whole address` : "No address yet"}: write it like http://localhost:8000/v1.`;
  return `${u.host} is not this computer. This page may reach only the services it lists and this computer: use localhost or 127.0.0.1, such as http://localhost:8000/v1 or http://127.0.0.1:8000/v1.`;
}
export function reachable(base) {
  let u; try { u = new URL(base); } catch { return false; }
  return (u.protocol === "http:" && ["localhost", "127.0.0.1"].includes(u.hostname)) || (u.protocol === "https:" && ORIGINS.includes(u.origin));
}

// ---- the settings and the keys, kept apart ----
const PLACE = "capo-ai", KEYS = "capo-ai-key", L = "localStorage", S = "sessionStorage";
const shelf = (k) => { try { return globalThis[k] || null; } catch { return null; } }; // a browser that blocks storage throws on the name alone
const get = (k, n) => { try { return JSON.parse(shelf(k)?.getItem(n) || "null"); } catch { return null; } };
const put = (k, n, v) => { try { const s = shelf(k); if (!s) return false; if (v == null) s.removeItem(n); else s.setItem(n, JSON.stringify(v)); return true; } catch { return false; } };
let held = {}; // the keys in use this visit, by service

// ---- the app's shell, when there is one: it keeps the keys and makes the calls ----
let shell = pageBridge, canNow = null, inShell = false, keying = Promise.resolve(), placed = null;
const kept = {}; // in the app: which services have a key in the shell (the answer only, never the key)
/** For tests: the bridge to use. */
export function useBridge(b) { shell = b; canNow = null; inShell = false; placed = null; keying = Promise.resolve(); for (const k of Object.keys(kept)) delete kept[k]; return can(); }
/** What the bridge can do (info().can), asked once. In the app, any key this page kept before is moved to the shell. */
export function can() {
  return (canNow ??= Promise.resolve().then(() => shell.info()).then((i) => (Array.isArray(i?.can) ? i.can : []), () => []).then(async (list) => {
    inShell = list.includes("ai.ask") && !!shell.ai;
    if (inShell) await moveKeys(list.includes("keys.set"));
    return list;
  }));
}
const viaShell = async () => (await can(), inShell);
/** Keys this page kept before the app took them: handed to the shell (when it can keep them), then gone from the page. */
async function moveKeys(keeps) {
  const all = { ...get(L, KEYS), ...get(S, KEYS), ...Object.fromEntries(Object.entries(held).filter(([, v]) => v)) };
  held = {}; put(S, KEYS, null); put(L, KEYS, null);
  if (keeps) for (const [preset, k] of Object.entries(all)) if (presetOf({ preset }).id === preset && !presetOf({ preset }).bridge) await shell.keys.set(preset, k).catch(() => null);
}
/** True when there is a key for this service: the page's own, or the shell's answer. */
export async function hasKey(r) {
  if (!(await viaShell())) return !!keyOf(r);
  await keying;
  try { kept[r.preset] = !!(await shell.keys.has(r.preset)); } catch { kept[r.preset] = false; } // a service the shell does not know has no key there
  return kept[r.preset];
}

/** Connected means a service or a server on this computer is set to answer; anything else, a saved "paste" too, is not. */
export const connected = (r) => r?.route === "address";
export function loadRoute() {
  const old = get(L, PLACE) || get(S, PLACE) || {}, r = { preset: "openrouter", base: "", model: "", keep: "session", tools: true, calls: 0, sent: 0, got: 0, day: "", ...old };
  if (old.route === "address" && !old.preset) r.preset = "custom"; // before presets, an address was the custom form
  if (!connected(r)) { if (old.route === "paste") r.gone = true; r.route = "none"; } // the paste route is gone (ruling 142): a note says so until an AI is connected
  if (old.route === "paste") saveRoute(r);
  if ("remember" in old) r.keep = old.remember ? "device" : "session";
  delete r.remember; delete r.key;
  if ("key" in old || "remember" in old) { if (old.key) setKey(r, old.key); saveRoute(r); } // the key once lived in the settings: move it out
  return r;
}
/** Keeps the settings. Never a key, whatever the object carries. */
export function saveRoute(r) { const { key, remember, ...plain } = r; if (put(L, PLACE, plain)) put(S, PLACE, null); else put(S, PLACE, plain); }
const where = (keep) => (keep === "device" ? L : S);
/** The page's own key for a service. In the app there is none: the shell keeps it (hasKey asks). */
export const keyOf = (r) => (inShell ? "" : held[r.preset] ?? get(S, KEYS)?.[r.preset] ?? get(L, KEYS)?.[r.preset] ?? "");
/**
 * Keeps a service's key in this tab only ("session") or on this device ("device"), never both. In the app it goes to
 * the shell, encrypted, and the page keeps nothing. Answers a promise of { ok, error? }.
 */
export function setKey(r, key) {
  const k = String(key || "").trim();
  if (inShell) {
    const preset = r.preset;
    const went = keying.then(() => shell.keys.set(preset, k)).then((x) => x || { ok: false }, (e) => ({ ok: false, error: /refused/.test(e?.message) ? "The app turned that key away: a key has no spaces or line breaks." : "The app could not keep the key." }));
    keying = went.then((x) => { if (x.ok) kept[preset] = !!k; });
    return went;
  }
  held = { ...held, [r.preset]: k };
  for (const s of [S, L]) { const all = { ...get(s, KEYS) }; delete all[r.preset]; if (k && s === where(r.keep)) all[r.preset] = k; put(s, KEYS, Object.keys(all).length ? all : null); }
  return Promise.resolve({ ok: true });
}
/** Moves every kept key to where the player now wants keys kept. */
export function setKeep(r, keep) {
  r.keep = keep === "device" ? "device" : "session";
  if (inShell) return saveRoute(r); // the shell keeps keys its own way
  const all = { ...get(L, KEYS), ...get(S, KEYS), ...Object.fromEntries(Object.entries(held).filter(([, v]) => v)) };
  put(where(r.keep), KEYS, Object.keys(all).length ? all : null);
  put(r.keep === "device" ? S : L, KEYS, null);
  saveRoute(r);
}
export function forgetKeys() {
  held = {}; put(S, KEYS, null); put(L, KEYS, null);
  if (!inShell) return Promise.resolve({ ok: true });
  for (const k of Object.keys(kept)) kept[k] = false;
  const went = keying.then(() => shell.keys.forget()).catch(() => ({ ok: false }));
  keying = went.then(() => {});
  return went;
}
/** A text with the key, and anything shaped like a key, taken out: for every message shown (site/scrub.js). */
export const scrub = scrubKeys;

export const presetOf = (r) => PRESETS.find((p) => p.id === r.preset) || PRESETS.at(-1);
// "localhost:8000/v1" is taken as http://localhost:8000/v1: a server on this computer speaks plain http
export const baseOf = (r) => String((presetOf(r).custom ? r.base : presetOf(r).base) || "").trim().replace(/\/+$/, "").replace(/^(?=(localhost|127\.0\.0\.1)(:\d+)?(\/|$))/i, "http://");

// ---- errors in plain words, each with a kind the page and the retries act on ----
const fail = (kind, message, more) => Object.assign(new Error(message), { kind, ...more });
/** What a refusal means, from its status and the service's own words (shown, short, without the key). */
export function explain(status, said, { p = PRESETS[0], key = "", model = "", wait = 0, code = "" } = {}) {
  const s = `${code} ${said}`, n = p.name, words = scrub(String(said || "").replace(/\s+/g, " ").trim().slice(0, 160), key);
  const tell = (kind, plain) => fail(kind, words ? `${plain} It said: "${words}"` : plain, { status, wait });
  if (status === 401 || /api[_ ]key[_ ]invalid|api key not valid|invalid (x-)?api[- _]key|incorrect api key|invalid authentication|unauthori[sz]ed/i.test(s) || (status === 403 && /\bkey\b/i.test(s))) return tell("key", `${n} refused the key. Check that it is whole, is for ${n}, and has not been revoked.`);
  if (status === 402 || /insufficient_quota|insufficient (account )?balance|credit balance|not enough credits|more credits|out of credits|payment required/i.test(s)) return tell("credit", `The account behind this key has no credit, or no billing set up. Add credit at ${n}, or choose a free model or another service.`);
  if (status === 400 && /max_tokens|max_completion_tokens|maxOutputTokens/i.test(s)) return tell("limit", `${n} refused the reply allowance.`);
  if ([400, 404, 422, 500].includes(status) && /\btools?\b|function[_ ]?call|tool_choice/i.test(s)) return tell("tools", `${n} refused a structured reply for this model.`);
  if (status === 404 || /model.{0,40}(not found|does not exist|unknown|not supported|invalid)|no such model|model_not_found|no endpoints found/i.test(s)) return tell("model", `${n} does not know the model "${model || "(none)"}". Check its name, or choose one that Check connection lists.`);
  if (status === 429) return tell("rate", `${n} says too many requests${p.shape === "gemini" ? ", or today's free limit is used up" : ""}.`);
  if (status === 403) return tell("denied", `${n} refused this request: the key may not be allowed this model, or the service is not offered where you are.`);
  if (status >= 500 || /overloaded/i.test(s)) return tell("busy", `${n} is busy or having trouble${status ? ` (${status})` : ""}.`);
  return tell("other", `${n} answered with an error${status ? ` (${status})` : ""}.`);
}
function unreachable(p, base) {
  if (globalThis.navigator?.onLine === false) return fail("offline", "This device is offline. Connect, then ask again.");
  const how = p.about.split(". ").slice(1).join(". ").replace("this site's address", `${globalThis.location?.origin?.startsWith("http") ? location.origin : "this site's address"} (a setting on your computer)`);
  if (p.local || p.custom) return fail("blocked", `Nothing answered at ${base}, or it turned this page away. Is it running? ${how || "It must be set to let web pages call it (its settings may call this CORS)."} Your browser may also ask whether this page may reach devices on your network: allow it.`);
  return fail("blocked", `The call to ${p.name} was blocked or did not get through. Check your connection.${p.cors === "check" ? ` ${p.name} may not accept calls from a web page (a rule called CORS); then it needs a server in between, which Capo does not ship.` : " A browser extension or the network may be blocking it."}`);
}
const stopped = (why) => (why === "time" ? fail("time", "The AI sent nothing for two minutes. Ask again, or choose another model or service.") : fail("stop", "Stopped."));
const pause = (ms, signal) => new Promise((ok, no) => { const t = setTimeout(ok, ms); signal?.addEventListener("abort", () => { clearTimeout(t); no(stopped("stop")); }, { once: true }); });

/** One request: gives up when nothing arrives for two minutes (o.idle) or at ten in all (o.cap). */
async function once(c, o) {
  const shape = SHAPES[c.p.shape], ctl = new AbortController(), a = { text: "", args: "", thinking: 0, end: "", sent: 0, got: 0, cached: 0, written: 0 };
  const take = (d) => { shape.take(d, a); a.cached = cachedOf(d) || a.cached; };
  let why = "", timer = 0;
  if (c.signal?.aborted) throw stopped("stop");
  const quit = () => { why = c.signal.reason === "time" ? "time" : "stop"; ctl.abort(); }, end = () => { why = "time"; ctl.abort(); };
  const idle = () => { clearTimeout(timer); timer = setTimeout(end, o.idle || 120000); }, cap = setTimeout(end, o.cap || 600000);
  c.signal?.addEventListener("abort", quit);
  idle();
  try {
    let res;
    try {
      res = await fetch(shape.url(c), { method: "POST", signal: ctl.signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store",
        headers: { "Content-Type": "application/json", ...shape.head(c.key) }, body: JSON.stringify(shape.body(c)) });
    } catch { throw why ? stopped(why) : unreachable(c.p, c.base); }
    if (!res.ok) {
      const raw = await res.text().catch(() => "");
      let d = null; try { d = JSON.parse(raw); } catch { /* the words themselves */ }
      if (Array.isArray(d)) d = d[0];
      const e = d?.error, said = e?.message || (typeof e === "string" ? e : "") || d?.message || d?.detail || raw.slice(0, 200);
      throw explain(res.status, said, { p: c.p, key: c.key, model: c.model, wait: Math.min(60, Number(res.headers.get("retry-after")) || 0) * 1000, code: e?.code || e?.type || e?.status || "" });
    }
    if (c.stream && res.body && /event-stream/.test(res.headers.get("content-type"))) {
      const reader = res.body.getReader(), dec = new TextDecoder();
      for (let buf = "", done = false; !done;) {
        const piece = await reader.read();
        done = piece.done; buf += dec.decode(piece.value, { stream: !done }); idle();
        const got = splitEvents(buf, done);
        buf = got.rest; for (const d of got.out) take(d);
        o.onText?.(a);
      }
    } else {
      const raw = await res.text(); // asked to stream or not, a service may answer either way
      for (const d of /^\s*(data|event):/.test(raw) ? splitEvents(raw, true).out : [JSON.parse(raw)]) take(d);
      o.onText?.(a);
    }
    return a;
  } catch (e) {
    if (why) throw stopped(why);
    if (e?.kind) throw e;
    if (e instanceof SyntaxError) throw fail("empty", `${c.p.name} sent something that is not a reply.`);
    if (e && !(e instanceof Error)) throw explain(Number(e.code) || 0, e.message || e.type || "", { p: c.p, key: c.key, model: c.model, code: e.type || e.status }); // an error inside the stream
    throw unreachable(c.p, c.base);
  } finally { clearTimeout(timer); clearTimeout(cap); c.signal?.removeEventListener("abort", quit); }
}

/** One request through the app's shell, which adds the key: the same progress, errors and stops as once(). */
let asks = 0;
async function shellOnce(c, o, r, kind) {
  if (c.signal?.aborted) throw stopped("stop");
  const askId = `p${Date.now().toString(36)}${++asks}`, stop = () => Promise.resolve().then(() => shell.ai.cancel(askId)).catch(() => {});
  c.signal?.addEventListener("abort", stop);
  let got;
  try {
    got = await shell.ai.ask({ preset: c.p.id, model: c.model, think: thinks(r) }, c.prompt,
      { kind, askId, system: c.system || "", ...(c.unasked && { unasked: true }), ...(c.record && { record: c.record }), ...(c.tool && { tool: c.tool }), ...(!c.max && { loose: true }), ...(c.stream && { onText: (a) => o.onText?.(a) }) });
  } catch (e) { throw fail("other", scrub(`The app refused the call: ${String(e?.message || e).replace(/^.*refused: /, "").slice(0, 120)}.`)); }
  finally { c.signal?.removeEventListener("abort", stop); }
  if (c.signal?.aborted) throw stopped(c.signal.reason === "time" ? "time" : "stop");
  if (!got || typeof got !== "object") throw fail("empty", `${c.p.name} sent no text back.`);
  if (got.error) throw fail(got.kind || "other", scrub(String(got.error)), { wait: Number(got.wait) || 0 });
  const a = { text: String(got.text || ""), args: String(got.args || ""), thinking: 0, end: got.end || "", sent: got.usage?.in || 0, got: got.usage?.out || 0, cached: got.usage?.cached || 0, written: got.usage?.written || 0, logged: true, est: { in: !!got.est?.in, out: !!got.est?.out } };
  o.onText?.(a);
  return a;
}
/** In the app, the custom server's address is kept by the shell, which calls only this computer. */
async function shellAddress(p, base) {
  if (!p.custom || placed === base) return;
  try { await shell.ai.setAddress(p.id, base); placed = base; } catch { throw fail("address", addressWrong(base)); }
}

// ---- backups, the call log and the cap on calls nobody asked for ----
/** Backup routes after the main one, at most. */
export const MAX_BACKUPS = 4;
/** A route that fails so cannot answer, and the call falls to the next. A bad but valid reply never falls. */
const FALLS = { rate: "said too many requests", busy: "was busy", blocked: "could not be reached", time: "sent nothing in time", empty: "sent no text", key: "refused the key", credit: "had no credit", model: "did not know the model", denied: "refused the call", address: "had no address", offline: "was offline", other: "answered with an error" };
const who = (r) => { const p = presetOf(r); return `${p.name}${r.model ? ` (${r.model})` : ""}`; };
/** The main route, then each backup the player added: a backup is the main route with another service and model. */
export function routesOf(r) {
  const more = (Array.isArray(r.backups) ? r.backups : []).filter((b) => b && typeof b.preset === "string" && PRESETS.some((p) => p.id === b.preset && !p.bridge)).slice(0, MAX_BACKUPS);
  return [r, ...more.map((b) => ({ ...r, preset: b.preset, model: typeof b.model === "string" ? b.model.trim() : "", think: !!b.think, backups: [] }))];
}
/** The daily cap on calls nobody asked for: 0 to 200, 0 for none, 30 unless the player chose. */
export const CAP = { start: 30, most: 200 };
export const capOf = (r) => (Number.isInteger(r?.cap) && r.cap >= 0 && r.cap <= CAP.most ? r.cap : CAP.start);
const today = () => new Date().toISOString().slice(0, 10);
/** How many calls nobody asked for were made today. */
export const unaskedToday = (r) => (r.uDay === today() ? r.unasked || 0 : 0);
let heldNote = null;
/** fn(sentence) is told, once a day, that the game goes on without the calls nobody asked for. */
export function onHeld(fn) { heldNote = fn; }
/** Lets a call nobody asked for go, and counts it; or throws (kind "held"), saying why once a day. */
function gate(r) {
  const day = today(), off = r.background === false, cap = capOf(r), n = unaskedToday(r);
  if (!off && !(cap && n >= cap)) { Object.assign(r, { uDay: day, unasked: n + 1 }); saveRoute(r); return; }
  const why = off ? "Calls nobody asked for are off. The game goes on without them." : `Capo made ${cap} calls today that nobody asked for, its daily limit. The game goes on without them until tomorrow.`;
  if (r.heldSaid !== day) { r.heldSaid = day; saveRoute(r); heldNote?.(why); }
  throw fail("held", why);
}

// The page's own log of calls, for the cost panel on the web. In the app the shell keeps it (bridge.ai.usage), and the
// page logs only the MCP bridge's calls, which the shell does not make. Counts only: never a key, a prompt or a reply.
const LOG = "capo-ai-log", SESSION = `w${Date.now().toString(36)}`;
function note(e) {
  if (inShell && e.preset !== "bridge") return;
  const d = get(L, LOG) || {}, day = e.day, since = e.at - 2 * 86400000, days = d.days && typeof d.days === "object" ? d.days : {};
  const log = [...(Array.isArray(d.log) ? d.log : []).filter((x) => x.at >= since), { ...e, day: undefined }].slice(-400);
  const t = ((days[day] ??= {})[e.kind] ??= { calls: 0, failed: 0, in: 0, out: 0, cached: 0 });
  t.calls++; if (e.result !== "ok") t.failed++; t.in += e.in; t.out += e.out; t.cached += e.cached;
  for (const k of Object.keys(days).sort().slice(0, -60)) delete days[k];
  put(L, LOG, { log, days });
}
/**
 * The cost panel's counts: { session, mine, today, log: [calls], days: { day: { kind: totals } } }. In the app, the
 * shell's (session is its run, mine the page's own, for the MCP bridge's calls).
 */
export async function usage() {
  const mine = get(L, LOG) || {}, log = Array.isArray(mine.log) ? mine.log : [], days = mine.days && typeof mine.days === "object" ? mine.days : {};
  if (!(await viaShell())) return { session: SESSION, mine: SESSION, today: today(), log, days };
  let u = null;
  try { if ((await can()).includes("ai.usage") && shell.ai.usage) u = await shell.ai.usage(); } catch { u = null; }
  if (!u || !Array.isArray(u.log)) u = { session: "", today: today(), log: [], days: {} };
  // the MCP bridge's calls, which only the page sees: in the app the page's log holds nothing else
  u.log = [...u.log, ...log.filter((x) => x.preset === "bridge")].sort((x, y) => x.at - y.at);
  for (const [d, k] of Object.entries(days)) for (const [kind, t] of Object.entries(k)) {
    const to = ((u.days[d] ??= {})[kind] ??= { calls: 0, failed: 0, in: 0, out: 0, cached: 0 });
    for (const n of ["calls", "failed", "in", "out", "cached"]) to[n] += Number(t[n]) || 0;
  }
  return { ...u, mine: SESSION };
}

/**
 * Send one prompt and return the reply's text, in its own lines (a structured reply is turned back into them, and read
 * and judged like any other). o: kind (a key of BUDGET), onText(progress), onStatus(sentence) before a retry, idle, cap, sleep,
 * onFall(lines) when a backup route answered (one short line for each route that could not), unasked (true for a call
 * no player action asked for: held by the daily cap and the off switch).
 * The main route is tried first, then each backup in turn, but only when a route cannot answer. Retries wait on the last.
 * Throws an Error with a plain sentence and a kind: key, credit, model, rate, busy, blocked, time, stop, cut, empty,
 * filter, denied, address, offline, connect, held, other.
 */
export async function ask(r, prompt, signal, o = {}) {
  if (!connected(r)) throw fail("connect", "No AI is connected yet. Connect one in Game, How Capo reaches an AI.");
  if (o.unasked) gate(r);
  const list = routesOf(r), falls = [];
  for (let i = 0; ; i++) {
    try {
      const text = await one(r, list[i], prompt, signal, o, i === list.length - 1);
      if (falls.length) o.onFall?.(falls);
      return text;
    } catch (e) {
      if (!e.told) o.onCall?.({ service: presetOf(list[i]).id, model: list[i].model || "", size: 0, tokensIn: 0, tokensOut: 0, estimated: { in: false, out: false }, ms: 0, result: e.kind || "other", at: Date.now() });
      const why = FALLS[e.kind];
      if (i === list.length - 1 || !why || signal?.aborted) {
        if (falls.length) { e.message = `${e.message} ${falls.length === 1 ? "The route before it" : `The ${falls.length} routes before it`} could not answer either.`; e.falls = falls; }
        throw e;
      }
      falls.push(`Backup route: ${who(list[i])} ${why}, so ${who(list[i + 1])} was asked.`);
      o.onStatus?.(`${who(list[i])} ${why}. Asking ${who(list[i + 1])}.`);
    }
  }
}
/** One route's call: home is the player's route object (kept, counted), r the route tried (the main one or a backup). */
async function one(home, r, prompt, signal, o, last) {
  const p = presetOf(r), base = baseOf(r), key = keyOf(r), kind = o.kind || "turn", model = r.model || p.models[0] || "";
  if (p.bridge) return logged({ p, model, kind, unasked: o.unasked, size: prompt.length, onCall: o.onCall }, () => bridgeAsk(r, key, prompt, signal, { kind, onStatus: o.onStatus })); // mcp hook: the player's own AI app answers, through the bridge they started
  const app = await viaShell();
  if (app && p.plugin) throw fail("blocked", `${p.name} comes from a plugin file, and the app reaches only the services it lists. Choose one of those.`);
  if (!reachable(base)) throw fail("address", addressWrong(base));
  if (app) await shellAddress(p, base);
  if (!(app ? await hasKey(r) : key) && !p.local && !p.custom) throw fail("key", `Give your ${p.name} key first: Game, How Capo reaches an AI.`);
  if (!model && p.shape !== "openai") throw fail("model", `Choose a model for ${p.name}.`);
  const fmt = p.tools && home.tools !== false && !home.plain?.[p.id] && kind !== "check" && formatOf(prompt), tool = fmt && toolOf(fmt);
  const c = { p, base, key, model, prompt, signal, tool, unasked: !!o.unasked, stream: !!o.onText && kind !== "check", max: home.loose?.[p.id] ? 0 : allowance(r, kind, !!tool) };
  const g = recordingOn(home) && kind !== "check" ? gameInHand() : null; // ruling 183 (2): recorded only while the switch is on
  if (g) c.record = { game: /^[A-Za-z0-9-]{1,40}$/.test(g.id) ? g.id : "game", turn: Number.isInteger(g.turn) ? g.turn : 0 };
  c.system = voiceNow(kind); // plugins hook: the prose style and tone the player chose, as a system message; wording only
  let a, t0 = 0;
  // airun hook: each attempt told to o.onCall as counts only (service, model, the prompt's size, tokens, wait, result)
  // plan 2.6: each attempt carries its cached tokens and, where a price is known, its cost
  const size = prompt.length + c.system.length, tell = (e, result) => { o.onCall?.({ service: p.id, model, size, cached: 0, ...e, cost: e.tokensIn || e.tokensOut ? costOf({ in: e.tokensIn, out: e.tokensOut, cached: e.cached, written: e.written }, priceFor(r)) : null, ms: Date.now() - t0, result, at: t0 }); };
  for (let tries = 0; !a;) {
    t0 = Date.now();
    try { a = app ? await shellOnce(c, o, r, kind) : await once(c, o); } catch (e) {
      note({ at: t0, day: today(), s: SESSION, kind, preset: p.id, model, in: 0, out: 0, cached: 0, ms: Date.now() - t0, result: e.kind || "other", ...(o.unasked && { unasked: true }) });
      tell({ tokensIn: 0, tokensOut: 0, estimated: { in: false, out: false } }, e.kind || "other"); e.told = true;
      if (e.kind === "limit" && c.max) { c.max = 0; home.loose = { ...home.loose, [p.id]: 1 }; continue; } // ask again without the allowance, and remember
      if (e.kind === "tools" && c.tool) { c.tool = null; home.plain = { ...home.plain, [p.id]: 1 }; continue; } // ask again for plain lines, and remember
      if (!last || !["rate", "busy"].includes(e.kind) || tries >= 3) throw e; // with a backup to come, it is asked at once
      const ms = e.wait || [2000, 6000, 15000][tries];
      tries++;
      o.onStatus?.(`${e.message.split(" It said")[0]} Trying again in ${Math.round(ms / 1000)} seconds (${tries} of 3).`);
      await (o.sleep || pause)(ms, signal);
      continue;
    }
    if (!a.logged) note({ at: t0, day: today(), s: SESSION, kind, preset: p.id, model, in: a.sent || tokensOf(prompt + c.system), out: a.got || tokensOf(a.text || a.args), cached: a.cached || 0, ms: Date.now() - t0, result: "ok", ...(o.unasked && { unasked: true }) });
  }
  const used = { tokensIn: a.sent || tokensOf(prompt + c.system), tokensOut: a.got || tokensOf(a.text || a.args), cached: a.cached || 0, written: a.written || 0, estimated: { in: !a.sent || !!a.est?.in, out: !a.got || !!a.est?.out } };
  try {
    const text = read(p, c, a, fmt, kind, home, prompt);
    tell(used, "ok");
    if (c.record && !app) keepRecord({ ...c.record, kind, service: p.id, model, system: c.system, prompt, reply: scrub(a.text || "", key), ...(a.args ? { args: scrub(a.args, key) } : {}) }); // in the app the shell writes it
    return text;
  } catch (e) { tell(used, e.kind || "other"); e.told = true; throw e; }
}
/** The reply's text, read and judged; throws filter, cut or empty in plain words. */
function read(p, c, a, fmt, kind, home, prompt) {
  if (a.end === "filter") throw fail("filter", `${p.name}'s safety filter stopped the reply. Ask again, or choose another model or service.`);
  const text = c.tool && a.args.trim() ? linesFrom(fmt, a.args) : a.text; // a model may answer in plain lines anyway: they are read as they are
  if (kind === "check") return (text || "").trim() || (a.end === "length" ? "(it spent its allowance thinking)" : "(nothing)");
  if (text === null) throw fail("cut", "The AI's structured reply was broken or cut off. Ask again.");
  if (!text.trim()) throw a.end === "length" ? fail("cut", "The model spent its whole allowance before writing, as thinking models do. Tick Thinking model, then ask again.") : fail("empty", `${p.name} sent no text back.`);
  if (a.end === "length" && kind === "turn" && !/\bEND\b/.test(text)) throw fail("cut", "The reply was cut off before its end. Ask again, or tick Thinking model for a longer allowance.");
  count(home, a.sent || tokensOf(prompt), a.got || tokensOf(text));
  return text;
}
/** The day's calls and tokens on the route object, as the settings show them. */
function count(r, sent, got) {
  if (r.day !== today()) Object.assign(r, { day: today(), calls: 0, sent: 0, got: 0 });
  r.calls++; r.sent += sent; r.got += got;
  saveRoute(r);
}
/** A call through the MCP bridge, logged by the page (no tokens are known), and counted as before. */
async function logged(e, go) {
  const t0 = Date.now(), base = { at: t0, day: today(), s: SESSION, kind: e.kind, preset: e.p.id, model: e.model, cached: 0, ...(e.unasked && { unasked: true }) };
  const tell = (tokensOut, result) => e.onCall?.({ service: e.p.id, model: e.model, size: e.size, tokensIn: result === "ok" ? tokensOf(e.size) : 0, tokensOut, estimated: { in: result === "ok", out: result === "ok" }, ms: Date.now() - t0, result, at: t0 });
  try { const text = await go(); note({ ...base, in: 0, out: tokensOf(text), ms: Date.now() - t0, result: "ok" }); tell(tokensOf(text), "ok"); return text; }
  catch (x) { note({ ...base, in: 0, out: 0, ms: Date.now() - t0, result: x.kind || "other" }); tell(0, x.kind || "other"); x.told = true; throw x; }
}

/** Check connection: lists the service's models (no tokens spent), then asks for one word. Returns { models, said, ms }. */
export async function check(r, signal) {
  const p = presetOf(r), base = baseOf(r), key = keyOf(r), t0 = Date.now();
  let models = [];
  if (await viaShell()) {
    await keying;
    if (shell.ai.models && (await can()).includes("ai.models") && !p.plugin && reachable(base)) { // the shell lists them and adds the key
      await shellAddress(p, base);
      let got;
      try { got = await shell.ai.models(p.id); } catch { got = null; } // refused: no list, and the one-word call below says why
      if (got?.error && ["key", "credit", "denied", "blocked"].includes(got.kind)) throw fail(got.kind, scrub(String(got.error)));
      if (Array.isArray(got?.models)) models = got.models.filter((m) => typeof m === "string").slice(0, 200);
    }
  } else if (reachable(base) && (key || p.local || p.custom)) {
    let res;
    try { res = await fetch(`${base}/models`, { signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", headers: SHAPES[p.shape].head(key) }); }
    catch { throw signal?.aborted ? stopped("stop") : unreachable(p, base); }
    if ([401, 402, 403].includes(res.status)) { const d = await res.json().catch(() => null); throw explain(res.status, d?.error?.message || d?.message || "", { p, key }); }
    if (res.ok) models = SHAPES[p.shape].list(await res.json().catch(() => ({}))).filter((m) => typeof m === "string").slice(0, 200);
  }
  const said = await ask({ ...r, backups: [], route: "address", model: r.model || (!models.length || models.includes(p.models[0]) ? p.models[0] : models[0]) || "" }, "Reply with the single word READY.", signal, { kind: "check" });
  return { models, said, ms: Date.now() - t0 };
}

// ---- prices and the estimate before a call (plan 2.6) ----
let prices = null, pricing = null;
/** For tests and the app: the price table to use (site/prices.json's shape). */
export function usePrices(t) { prices = t && typeof t === "object" && Array.isArray(t.rows) ? t : null; pricing = Promise.resolve(prices); return prices; }
/** The price table, read once from site/prices.json (beside the page, or from site/ when the page is in play/). */
export function loadPrices(get = globalThis.fetch) {
  return (pricing ??= (async () => {
    // asked only where it is: a page in site/ has it beside it; a built page elsewhere (play/, the app's play/) reads site/'s, so no 404 is logged
    const here = globalThis.location?.pathname || "/site/", places = /\/site\/[^/]*$/.test(here) ? ["prices.json"] : ["../site/prices.json"];
    for (const at of places) {
      try { const res = await get(new URL(at, globalThis.location?.href || "http://localhost/site/").href, { cache: "no-store" }); if (res.ok) { const t = await res.json(); if (Array.isArray(t?.rows)) return (prices = t); } } catch { /* the next place, or none */ }
    }
    return null;
  })());
}
/** The table in hand (null until loadPrices answers, or when there is none). */
export const pricesNow = () => prices;
/**
 * The price of a route's model today: the player's own row (r.prices["service/model"]), the table's, nothing for a
 * server on this computer, or null when none is known ("no price known").
 */
export function priceFor(r, day = new Date().toISOString().slice(0, 10)) {
  const p = presetOf(r), model = r.model || p.models[0] || "";
  if (p.local) return { in: 0, out: 0, cached: 0, write: 0, checked: day, page: "", note: "on your own computer", own: false, old: false };
  return priceOf(prices, p.id, model, day, r.prices);
}
/** The player's own price for the route's model (US dollars a million tokens), or null to use the table's again. */
export function setPrice(r, price) {
  const k = `${presetOf(r).id}/${r.model || presetOf(r).models[0] || ""}`, all = { ...(r.prices && typeof r.prices === "object" ? r.prices : {}) };
  const n = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) < 1e4 ? Number(v) : null);
  if (price && n(price.in) !== null && n(price.out) !== null) all[k] = { in: n(price.in), out: n(price.out), ...(n(price.cached) !== null ? { cached: n(price.cached) } : {}) };
  else delete all[k];
  r.prices = all; saveRoute(r);
  return priceFor(r);
}
/**
 * The estimate before a call, for the AI desk (lane F places it): { ...estimateTurn, words: [sentences] }. prompt is the
 * prompt about to go; log the game's AI log (site/airun.js logOf()); kind a key of BUDGET.
 */
export function turnEstimate(r, prompt, log = [], kind = "turn") {
  const p = presetOf(r), tool = !!(p.tools && r.tools !== false && !r.plain?.[p.id]);
  const e = estimateTurn({ tokensIn: tokensOf(String(prompt || "") + voiceNow(kind)), most: allowance(r, kind, tool), price: priceFor(r), log });
  return { ...e, words: estimateWords(e) };
}

// ---- the recording switch (ruling 183 (2)): off by default, and said while it is on ----
// When the player turns it on, every prompt and reply of their calls is kept for them to study: in the app, by the shell
// in the app's data folder (desktop/ai.js, under recordings); on the web, in this browser until saved or cleared. Never a
// key. A save, a share or a link never carries it.
const RECORD = "capo-ai-record";
/** How much the web keeps: the newest calls, and no more than this many characters in all. */
export const RECORDING = { most: 200, chars: 2000000 };
export const recordingOn = (r) => r?.record === true;
/** Turns recording on or off for this route, and answers what the desk says (empty when off). */
export function setRecording(r, on) { if (on) r.record = true; else delete r.record; saveRoute(r); return recordingWords(r); }
/** The sentence the desk shows while recording is on, and "" when it is off. */
export const recordingWords = (r) => (!recordingOn(r) ? "" : inShell
  ? "Recording is on: every prompt and reply goes to a file in the app's data folder, under recordings, on this computer only. Turn it off here when you are done."
  : "Recording is on: every prompt and reply is kept in this browser, on this computer only, until you save or clear it. Turn it off here when you are done.");
function keepRecord(e) {
  const list = [...recordingOf(), { at: Date.now(), ...e }];
  while (list.length > RECORDING.most || (list.length > 1 && JSON.stringify(list).length > RECORDING.chars)) list.shift();
  put(L, RECORD, list);
}
/** The web's recording: the calls kept in this browser, oldest first. */
export const recordingOf = () => { const v = get(L, RECORD); return Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []; };
/** The web's recording as a file to save: data only. */
export const recordFile = () => ({ format: "capo-ai-recording", v: 1, calls: recordingOf() });
/** Forget the web's recording. */
export const clearRecording = () => put(L, RECORD, null);

// ---- on the page: the waiting box, the connect box and the settings, each step spoken through a polite status line ----
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const button = (text, on, cls = "plain") => { const b = el("button", text, cls); b.type = "button"; b.onclick = on; return b; };
const status = (text = "", cls = "note") => { const p = el("p", text, cls); p.setAttribute("role", "status"); p.setAttribute("aria-live", "polite"); return p; };
let ids = 0;
const uid = (s) => `ai-${s}-${++ids}`;
const later = (f) => (globalThis.requestAnimationFrame || setTimeout)(f);
const lost = () => !document.activeElement || document.activeElement === document.body || document.activeElement.disabled;

// ---- waiting for the AI: who, how long, what has come so far, and Stop ----
let live = null;
const boxes = new Set();
const paint = () => { for (const b of boxes) if (b.isConnected) b.paint(); else boxes.delete(b); };
/** Starts the clock for one call; hand the result's onText and onStatus to ask(), and call done() when it ends. */
export function watch(r) {
  const p = presetOf(r);
  live = { who: `${p.name}${r.model ? `, ${r.model}` : ""}`, since: Date.now(), text: "", thinking: 0, status: "" };
  const tick = setInterval(paint, 1000);
  return {
    onText: (a) => { if (!live) return; live.text = a.text || (a.args ? `A structured reply: ${a.args.length} characters so far.` : ""); live.thinking = a.thinking; paint(); },
    onStatus: (s) => { if (live) { live.status = s; paint(); } },
    done: () => { clearInterval(tick); live = null; },
  };
}
/** The waiting box. It keeps itself up to date while the call lasts. */
export function waitBox(stop) {
  const wrap = el("div", undefined, "wait"), say = status(), clock = el("p", "", "note"), seen = el("div", "", "stream"), row = el("div", undefined, "row"), halt = button("Stop", stop);
  say.textContent = `Waiting for ${live?.who || "the AI"}. The prompt is kept if this fails.`;
  seen.setAttribute("aria-label", "The reply so far");
  row.append(halt);
  wrap.paint = () => {
    if (!live) return;
    const s = Math.round((Date.now() - live.since) / 1000);
    clock.textContent = `${s < 60 ? `${s} second${s === 1 ? "" : "s"}` : `${Math.floor(s / 60)} min ${s % 60} s`}${live.text ? `, ${live.text.length} characters so far` : live.thinking ? ", thinking" : ""}.`;
    if (live.status && say.textContent !== live.status) say.textContent = live.status;
    seen.textContent = live.text.slice(-1500);
    seen.hidden = !live.text;
  };
  wrap.append(say, clock, seen, row);
  wrap.paint(); boxes.add(wrap);
  later(() => { if (wrap.isConnected && lost()) halt.focus(); }); // Advance is disabled while waiting, so focus would fall to the page
  return wrap;
}

// ---- when a call cannot go: no AI connected yet, or the AI did not answer ----
let shown = "";
/**
 * What stands in for a reply that has not come. With no AI connected: what works, and the settings to connect one
 * (o.connected() runs once a check succeeds). Connected: the error, and Ask again. o: title, route, error, again(),
 * cancel(), connected(), note(text), more (buttons of the caller's own), lead (elements shown first, above the form).
 */
export function connectBox(o) {
  const wrap = el("div", undefined, "connectbox"), on = connected(o.route), row = el("div", undefined, "row"), again = on && o.again ? button("Ask again", o.again, "go") : null;
  const error = o.error ? el("p", o.error, "warn") : null;
  if (error) error.tabIndex = -1;
  row.append(...(again ? [again] : []), ...(o.more || []), button("Cancel", o.cancel));
  const head = el("h3", o.title || (on ? "The AI did not answer" : "Connect an AI"));
  head.tabIndex = -1;
  if (on) wrap.append(head, ...(error ? [error] : []), row);
  else wrap.append(head, ...(error ? [error] : []), ...(o.lead || []), el("p", `Capo needs an AI to tell the story, and asks it for you. ${WORKS}`, "note"), aiPanel(o.route, o.note, { onConnect: o.connected, title: "Your AI" }), row);
  // something new to show: scrolled into view, focus on the error, Ask again or the heading
  const fresh = `${on}:${o.title || ""}:${o.error || ""}`;
  if (fresh !== shown) {
    shown = fresh;
    later(() => { if (!wrap.isConnected) return; wrap.scrollIntoView?.({ block: "start", behavior: "smooth" }); (error || again || head).focus({ preventScroll: true }); });
  }
  return wrap;
}

// ---- the Game panel: how Capo reaches an AI ----
const CORS = { yes: "Works from this page.", check: "Not yet seen working from a web page: Check connection tells.", local: "Runs on your computer, which must let this page in." };
/**
 * The settings section. r is the route object, changed in place and kept; done(text) may show a short note.
 * Check connection is the one way to connect: when it succeeds, r is connected and o.onConnect() runs. o.title names it.
 */
export function aiPanel(r, done = () => {}, o = {}) {
  const box = el("section", undefined, "aipanel");
  const draw = (focus) => { box.replaceChildren(...parts(), ...(o.onConnect ? [] : [deskPart(r, ui)]), pluginPart(r, ui)); if (focus) box.querySelector(`[data-k="${focus}"]`)?.focus(); };
  const keep = () => saveRoute(r);
  let said = ""; // what Check connection found, kept across the redraw that follows a first connection
  const line = (label, input, k) => { const l = el("label", undefined, "note field"); input.dataset.k = k; l.append(label, input); return l; };
  const radios = (legend, k, list, value, on) => {
    const f = el("fieldset", undefined, "choices"), name = uid(k); f.append(el("legend", legend, "note"));
    for (const [v, text] of list) { const l = el("label"), i = el("input"); Object.assign(i, { type: "radio", name, value: v, checked: v === value }); i.dataset.k = `${k}-${v}`; i.onchange = () => on(v); l.append(i, ` ${text}`); f.append(l); }
    return f;
  };
  // A check that passed connects, as Check connection does; true when this was the first connection (the panel redraws or closes).
  const linked = (text) => { const first = !connected(r); r.route = "address"; delete r.gone; keep(); if (!first) return false; if (o.onConnect) { done(text); o.onConnect(); } else { said = text; draw("check"); } return true; };
  const ui = { status, line, radios, draw, keep, done, linked }; // mcp and plugins hook: what this panel lends site/aimore.js
  function parts() {
    const head = el("h3", o.title || "How Capo reaches an AI"), result = status(), p = presetOf(r);
    head.id = uid("head"); box.setAttribute("aria-labelledby", head.id); result.id = uid("result"); result.textContent = said; said = "";
    const out = [head, connected(r) ? el("p", `Connected: ${p.name}${r.model ? `, ${r.model}` : ""}. Capo asks it for each turn, chat and question.`, "note")
      : el("p", "No AI is connected. Choose a service, give its key if it needs one, and press Check connection.", "note"), guidePart(r, ui)]; // guide hook
    if (r.gone && !connected(r)) out.push(el("p", "Copying prompts into a chat and pasting replies back is no longer part of Capo. Connect a service or an AI on this computer here; a turn can also move by the rules alone.", "warn"));
    const pick = el("select", undefined, "plain"), groups = [["Hosted: your own key", (x) => !x.local && !x.custom], ["On this computer: no key", (x) => x.local || x.custom]];
    for (const [label, test] of groups) { const g = el("optgroup"); g.label = label; g.append(...PRESETS.filter(test).map((x) => new Option(x.name, x.id))); pick.append(g); }
    pick.value = p.id;
    pick.onchange = () => { r.preset = pick.value; r.model = ""; keep(); draw("preset"); };
    out.push(line("Service", pick, "preset"), el("p", `${p.about} ${CORS[p.cors] || ""}`, "note"));
    if (p.bridge) return [...out, ...bridgePart(r, ui), ...tail()]; // mcp hook: the bridge has a token and a port, no model and no key
    const fields = {};
    if (p.custom) {
      const base = Object.assign(el("input", undefined, "plain"), { type: "url", value: r.base, placeholder: "For example http://localhost:8000/v1", spellcheck: false });
      base.onchange = () => { r.base = base.value.trim(); keep(); };
      out.push(line("Address", base, "base")); fields.address = base;
    }
    const model = Object.assign(el("input", undefined, "plain"), { type: "text", value: r.model, placeholder: p.models[0] || "The model's name, as the service writes it", spellcheck: false }), list = el("datalist");
    list.id = uid("models"); model.setAttribute("list", list.id);
    const fill = (names) => list.replaceChildren(...[...new Set([...p.models, ...names])].map((m) => new Option(m, m)));
    fill(r.seen?.[p.id] || []);
    model.onchange = () => { r.model = model.value.trim(); keep(); };
    out.push(line("Model", model, "model"), list); fields.model = model;
    if (!p.local && inShell) { // the app: the key goes to the shell, encrypted on this computer, and the field is emptied
      const want = p.custom ? "Key, if the server needs one" : `Your ${p.name} key`, key = Object.assign(el("input", undefined, "plain"), { type: "password", value: "", placeholder: want, autocomplete: "off", spellcheck: false });
      const shown = (has) => { key.placeholder = has ? "A key is kept in the app. Type a new one to replace it." : want; };
      key.onchange = () => {
        const v = key.value; key.value = "";
        setKey(r, v).then((x) => { if (x.ok) { shown(!!v.trim()); result.className = "note"; result.textContent = v.trim() ? "The app keeps the key, encrypted on this computer." : "The key is forgotten."; } else { result.className = "warn"; result.textContent = x.error || "The app could not keep the key."; } });
      };
      hasKey(r).then(shown, () => {});
      can().then((list) => { if (!list.includes("keys.set")) { key.disabled = true; key.placeholder = "This computer cannot encrypt a key, so the app keeps none"; } });
      out.push(line("Key", key, "key"), el("p", "The app keeps the key encrypted on this computer and adds it to each call. This page never holds it.", "note"));
      fields.key = key;
    } else if (!p.local) {
      const key = Object.assign(el("input", undefined, "plain"), { type: "password", value: keyOf(r), placeholder: p.custom ? "Key, if the server needs one" : `Your ${p.name} key`, autocomplete: "off", spellcheck: false });
      key.oninput = () => setKey(r, key.value);
      out.push(line("Key", key, "key"), radios("Keep the key", "keep", [["session", "Only while this tab is open"], ["device", "Remember on this device"]], r.keep, (v) => { setKeep(r, v); draw(`keep-${v}`); }));
      if (r.keep === "device") out.push(el("p", `A remembered key stays in this browser, where every page at ${location.host || "this site"} can read it, not only Capo, until Capo has an address of its own. Only on your own device, with a spending limit.`, "warn"));
      fields.key = key;
    }
    const think = Object.assign(el("input"), { type: "checkbox", checked: !!r.think }), tl = el("label", undefined, "note");
    think.dataset.k = "think"; think.onchange = () => { r.think = think.checked; keep(); };
    tl.append(think, ` Thinking model: allow four times the reply length${!r.think && thinks(r) ? " (on already for this model's name)" : ""}`);
    out.push(tl);
    const small = Object.assign(el("input"), { type: "checkbox", checked: !!r.small }), sl = el("label", undefined, "note");
    small.dataset.k = "small"; small.onchange = () => { r.small = small.checked; keep(); };
    sl.append(small, " Small model: send a shorter turn prompt, trimming the oldest of the story's memory first");
    out.push(sl);
    if (p.tools) {
      const tools = Object.assign(el("input"), { type: "checkbox", checked: r.tools !== false }), l = el("label", undefined, "note");
      tools.dataset.k = "tools"; tools.onchange = () => { r.tools = tools.checked; if (r.plain) delete r.plain[p.id]; keep(); };
      l.append(tools, " Structured replies: the AI fills in a form (a tool call). The rules check it the same way.");
      out.push(l);
    }
    const ask = button("Check connection", async () => {
      ask.disabled = true; ask.textContent = "Checking..."; result.className = "note"; result.textContent = `Checking ${p.name}...`;
      for (const f of Object.values(fields)) { f.removeAttribute("aria-invalid"); f.removeAttribute("aria-describedby"); }
      const stop = new AbortController(), t = setTimeout(() => stop.abort(), 60000);
      try {
        const got = await check(r, stop.signal);
        if (got.models.length) { r.seen = { ...r.seen, [p.id]: got.models.slice(0, 100) }; keep(); fill(got.models); }
        const first = !connected(r);
        r.route = "address"; delete r.gone; keep();
        result.textContent = `Connected to ${p.name}${r.model ? `, ${r.model}` : ""}. It answered "${got.said.slice(0, 40)}" in ${(got.ms / 1000).toFixed(1)} seconds.${got.models.length ? ` It lists ${got.models.length} models: the Model field offers them.` : ""}`;
        if (first && o.onConnect) { done(`Connected to ${p.name}.`); o.onConnect(); return; }
        if (first) { said = result.textContent; draw("check"); }
      } catch (e) {
        result.className = "warn"; result.textContent = e.message;
        const at = { key: fields.key, credit: fields.key, denied: fields.key, model: fields.model, address: fields.address || fields.model }[e.kind];
        if (at) { at.setAttribute("aria-invalid", "true"); at.setAttribute("aria-describedby", result.id); }
      } finally { clearTimeout(t); ask.disabled = false; ask.textContent = "Check connection"; ask.focus(); }
    }, "go");
    ask.dataset.k = "check";
    const row = el("div", undefined, "row");
    row.append(ask, button("Forget my key", async () => { await forgetKeys(); draw("key"); done(inShell ? "Every key is forgotten: the app keeps none now." : "Every key is forgotten: none is kept in this browser now."); }));
    if (connected(r)) row.append(button("Disconnect", () => { r.route = "none"; keep(); draw("preset"); done("Disconnected: Capo calls no AI until you connect one again."); }));
    out.push(row, result, el("p", `Today: ${r.calls || 0} calls, about ${r.sent || 0} tokens sent and ${r.got || 0} received.`, "note"));
    return [...out, ...tail()];
  }
  function tail() {
    return [el("p", `Capo has no server: a key goes only to its service, never into a save, a file or a web address.${inShell ? " In the app, the app itself makes each call and adds the key." : ""} Needing a server in between, which Capo does not ship: ${NEEDS_PROXY.join(", ")}.`, "note")];
  }
  const was = inShell;
  draw();
  can().then(() => { if (inShell !== was) draw(); }); // the app answers what it can at once; this is for a slow answer
  return box;
}
aiMore({ PRESETS, keyOf, setKey, setKeep, hasKey, can, usage, capOf, unaskedToday, CAP, MAX_BACKUPS, shell: () => shell, inShell: () => inShell });
can(); // asked at once, so the app has the key before a panel is drawn // mcp and plugins hook: adds the bridge and any service presets kept from files
