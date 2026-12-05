// SPDX-License-Identifier: AGPL-3.0-or-later
// Overture of Empires, desktop shell: the AI calls behind bridge.ai (docs/plans/bridge.md, calls 9 and 10).
// Plain Node, no Electron: main.js hands in the keys, Node's fetch and the data folder, and tests hand in fakes.
// The shell makes the call and adds the key. The address comes from the preset list in site/ai.js, or for the custom
// preset from an address the player saved in the shell (setAddress), and that must be on this computer. A page
// cannot send a key anywhere else. Every error text has the key taken out (scrub, from site/ai.js).
// site/ai.js and src/story/wire.js import cleanly in Node (no page is touched when they load), so the presets, the
// request shapes and the error words are the website's own, not copies.
import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { BUDGET, PRESETS, allowance, baseOf, cachedOf, explain, scrub } from "../site/ai.js";
import { SHAPES, splitEvents } from "../src/story/wire.js";
import { writeWhole } from "./files.js";

export const MAX_PROMPT = 200 * 1024; // bytes of prompt and system text together
export const CAP_MS = 10 * 60 * 1000; // one call gives up after ten minutes
export const IDLE_MS = 2 * 60 * 1000; // or when nothing arrives for two minutes, as the page's own calls do
const MAX_MODEL = 200, MAX_BASE = 512, MAX_TOOL = 32 * 1024, PART_MS = 100, LIST_MS = 20000;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const HERE_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

const refuse = (why) => { throw new Error(`refused: ${why}`); };
const plainObject = (x) => !!x && typeof x === "object" && !Array.isArray(x);
/** A structured reply's form (src/story/replyform.js toolOf): a name, a description and a JSON schema. Data only. */
function toolFrom(t) {
  if (t == null || t === false) return null;
  if (!plainObject(t) || typeof t.name !== "string" || !ID.test(t.name) || typeof (t.description ?? "") !== "string" || !plainObject(t.parameters)) refuse("bad tool");
  const tool = { name: t.name, description: t.description ?? "", parameters: t.parameters };
  if (Buffer.byteLength(JSON.stringify(tool), "utf8") > MAX_TOOL) refuse("tool larger than 32 kB");
  return tool;
}

/** The presets the shell can call: those whose shape it knows. The MCP bridge preset and page plugins are not among them. */
export const usable = () => PRESETS.filter((p) => SHAPES[p.shape]);
/** The presets that may hold a key: every hosted service, and the custom server. Local presets need none. */
export const keyed = () => usable().filter((p) => !p.local || p.custom).map((p) => p.id);
const presetBy = (id) => (typeof id === "string" && usable().find((p) => p.id === id)) || null;

/** An address on this computer, cleaned as the page cleans it ("localhost:8000/v1" becomes http://localhost:8000/v1), or "". */
export function hereAddress(preset, base) {
  const b = baseOf({ preset, base });
  let u; try { u = new URL(b); } catch { return ""; }
  if (!/^https?:$/.test(u.protocol) || !HERE_HOSTS.has(u.hostname) || u.username || u.password || u.search || u.hash) return "";
  return b;
}

export const LOG_MAX = 400; // calls kept one by one, for the cost panel: today's and yesterday's
/**
 * The recording switch (ruling 183 (2)): the page turns it on for a route, and while it is on each ask carries
 * opts.record { game, turn }. The shell then appends the prompt and the reply, one JSON line a call, to
 * <data folder>/recordings/capo-<game>.jsonl. Off by default; never a key (the reply is scrubbed); never sent anywhere.
 */
export const RECORDINGS = "recordings";
const recordOf = (r) => {
  if (r == null || r === false) return null;
  if (!plainObject(r) || typeof r.game !== "string" || !/^[A-Za-z0-9-]{1,40}$/.test(r.game) || (r.turn != null && !(Number.isInteger(r.turn) && r.turn >= 0 && r.turn < 1e6))) refuse("bad record");
  return { game: r.game, turn: r.turn ?? 0 };
};
const DAYS_KEPT = 60; // days of totals by task

/** root: the data folder (absolute). keys: createKeys(...). fetch: Node's fetch. now: a clock, for tests. */
export function createAi({ root, keys, fetch, now = Date.now }) {
  if (typeof root !== "string" || !path.isAbsolute(root)) throw new Error("ai root must be an absolute path");
  const file = path.join(root, "ai.json"), recordings = path.join(root, RECORDINGS);
  const live = new Map(); // askId -> AbortController
  let state = null, queue = Promise.resolve(), n = 0;
  const session = `s${now().toString(36)}`; // this run of the app: the cost panel shows its calls apart

  async function load() {
    if (state) return state;
    let d = {};
    try { d = JSON.parse(await readFile(file, "utf8")) || {}; } catch { d = {}; }
    const plain = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
    const log = Array.isArray(d.log) ? d.log.filter(plainObject) : [];
    return (state ??= { addresses: plain(d.addresses), usage: plain(d.usage), log, days: plain(d.days) });
  }
  const save = () => (queue = queue.then(() => writeWhole(file, Buffer.from(JSON.stringify(state), "utf8"))));

  /** The player's own address for the custom preset. It must be on this computer. An empty address clears it. */
  async function setAddress(preset, base) {
    const p = presetBy(preset);
    if (!p?.custom) refuse("only the custom preset takes an address");
    if (typeof base !== "string" || base.length > MAX_BASE) refuse("address must be text");
    await load();
    if (!base.trim()) delete state.addresses[p.id];
    else {
      const b = hereAddress(p.id, base);
      if (!b) refuse("the address must be on this computer, like http://localhost:8000/v1");
      state.addresses[p.id] = b;
    }
    await save();
    return { ok: true };
  }

  async function count(preset, use) {
    await load();
    const day = new Date(now()).toISOString().slice(0, 10), d = (state.usage[day] ??= {}), u = (d[preset] ??= { calls: 0, in: 0, out: 0, cached: 0 });
    u.calls++; u.in += use.in; u.out += use.out; u.cached += use.cached;
    await save();
  }
  /** Usage by day and preset. Not on the bridge: calls() is. */
  const usage = async () => structuredClone((await load()).usage);
  /** One call that reached for a service, done or failed: kept one by one, and in each day's totals by task. */
  async function record(e) {
    await load();
    const day = new Date(e.at).toISOString().slice(0, 10), since = e.at - 2 * 86400000;
    state.log = [...state.log.filter((x) => x.at >= since), e].slice(-LOG_MAX);
    const t = ((state.days[day] ??= {})[e.kind] ??= { calls: 0, failed: 0, in: 0, out: 0, cached: 0 });
    t.calls++; if (e.result !== "ok") t.failed++; t.in += e.in; t.out += e.out; t.cached += e.cached;
    for (const d of Object.keys(state.days).sort().slice(0, -DAYS_KEPT)) delete state.days[d];
    await save();
  }
  /** One recorded call, appended to the game's file under recordings. The key is never in it: the reply is scrubbed. */
  async function keepRecord(e) {
    const key = await keys.reveal(e.preset).catch(() => "");
    const line = JSON.stringify({ ...e, ...(e.reply != null && { reply: scrub(e.reply, key) }), ...(e.args != null && { args: scrub(e.args, key) }) });
    await mkdir(recordings, { recursive: true });
    await appendFile(path.join(recordings, `capo-${e.game}.jsonl`), `${line}\n`, "utf8");
  }

  /**
   * The cost panel's counts (bridge.ai.usage): every call today and yesterday, and totals by day and task.
   * Counts, presets, model names, times and result kinds only: never a key, a prompt or a reply.
   */
  async function calls() {
    const s = await load();
    return { session, today: new Date(now()).toISOString().slice(0, 10), log: structuredClone(s.log), days: structuredClone(s.days) };
  }

  /**
   * One prompt to the route's preset. route: { preset, model?, think? }.
   * opts: { kind?, askId?, system?, tool? (a structured reply's form), loose? (no reply allowance), stream?,
   * unasked? (true: a call nobody asked for, marked so in the log), record? ({ game, turn }: the recording switch is on,
   * so the prompt and the reply are appended to the game's file under recordings) }.
   * onPart({ text, args, thinking }) is the shell's own (main.js), never the page's: it hears a streamed reply as it comes.
   * Returns { text, args?, end, usage: { in, out, cached }, model, ms } or { error, kind, wait? } (wait: ms the service
   * asked for before a retry). The page retries, as on the web. Bad arguments are refused (thrown).
   */
  async function ask(route, prompt, opts = {}, onPart = null) {
    if (!route || typeof route !== "object") refuse("route must be an object");
    const p = presetBy(route.preset);
    if (!p) refuse("unknown preset");
    if (typeof prompt !== "string") refuse("prompt must be text");
    if (opts === null || typeof opts !== "object") refuse("opts must be an object");
    const system = opts.system == null ? "" : opts.system;
    if (typeof system !== "string") refuse("system must be text");
    if (Buffer.byteLength(prompt, "utf8") + Buffer.byteLength(system, "utf8") > MAX_PROMPT) refuse("prompt larger than 200 kB");
    if (route.model != null && (typeof route.model !== "string" || route.model.length > MAX_MODEL || /[\0-\x1f]/.test(route.model))) refuse("bad model");
    if (opts.askId != null && (typeof opts.askId !== "string" || !ID.test(opts.askId))) refuse("bad ask id");
    if (opts.askId != null && live.has(opts.askId)) refuse("ask id in use");
    const kind = Object.hasOwn(BUDGET, opts.kind ?? "") ? opts.kind : "turn", tool = toolFrom(opts.tool), stream = opts.stream === true && typeof onPart === "function", rec = recordOf(opts.record);
    const model = route.model?.trim() || p.models[0] || "", unasked = opts.unasked === true;
    const t0 = now();
    let tried = false; // true once the call reaches for the service: only then is it logged
    const out = await reach();
    if (tried) {
      const u = out.usage || { in: 0, out: 0, cached: 0 };
      await record({ at: t0, s: session, kind, preset: p.id, model, in: u.in, out: u.out, cached: u.cached, ms: Math.max(0, now() - t0), result: out.error ? out.kind : "ok", ...(unasked && { unasked: true }) }).catch(() => {});
      // the recording switch: the prompt and what came back, kept for the player in their own data folder
      if (rec) await keepRecord({ at: t0, game: rec.game, turn: rec.turn, kind, preset: p.id, model, system, prompt, ...(out.error ? { error: out.kind } : { reply: out.text, ...(out.args ? { args: out.args } : {}), usage: out.usage }) }).catch(() => {});
    }
    return out;
    async function reach() {
      // The id is taken before the first await, so a second ask with it is refused and cancel finds it at once.
      const id = opts.askId ?? `shell-${++n}`, ctl = new AbortController();
      live.set(id, ctl);
      const cap = setTimeout(() => ctl.abort("time"), CAP_MS);
      let key = "", idle = 0;
      const awake = () => { clearTimeout(idle); idle = setTimeout(() => ctl.abort("idle"), IDLE_MS); };
      const fail = (k, message, wait = 0) => ({ error: scrub(message, key), kind: k, ...(wait > 0 && { wait }) });
      const stopped = () => ({ time: fail("time", "The AI sent nothing back in ten minutes. Ask again, or choose another model or service."),
        idle: fail("time", "The AI sent nothing for two minutes. Ask again, or choose another model or service.") })[ctl.signal.reason] || fail("stop", "Stopped.");
      try {
        const base = p.custom ? (await load()).addresses[p.id] || "" : p.base; // never an address from the page
        key = await keys.reveal(p.id);
        if (ctl.signal.aborted) return stopped();
        if (!base) return fail("address", `No address yet for ${p.name}: save one in the shell first, like http://localhost:8000/v1.`);
        if (!key && !p.local && !p.custom) return fail("key", `Give your ${p.name} key first.`);
        if (!model && p.shape !== "openai") return fail("model", `Choose a model for ${p.name}.`);
        const shape = SHAPES[p.shape], c = { p, base, key, model, prompt, system, stream, tool, max: opts.loose === true ? 0 : allowance({ model, think: !!route.think }, kind, !!tool) };
        let res;
        awake();
        tried = true;
        try {
          res = await fetch(shape.url(c), { method: "POST", signal: ctl.signal, redirect: "error", headers: { "Content-Type": "application/json", ...shape.head(key) }, body: JSON.stringify(shape.body(c)) });
        } catch (e) {
          if (ctl.signal.aborted) return stopped();
          const why = /^E[A-Z]+$/.test(e?.cause?.code || "") ? ` (${e.cause.code})` : "";
          return fail("blocked", p.local || p.custom ? `Nothing answered at ${base}${why}. Is it running?` : `The call to ${p.name} did not get through${why}. Check your connection.`);
        }
        awake();
        if (!res.ok) {
          const raw = await res.text();
          let d = null; try { d = JSON.parse(raw); } catch { /* the words themselves */ }
          if (Array.isArray(d)) d = d[0];
          const e = d?.error, said = e?.message || (typeof e === "string" ? e : "") || d?.message || d?.detail || raw.slice(0, 200);
          const x = explain(res.status, said, { p, key, model, code: e?.code || e?.type || e?.status || "" });
          return fail(x.kind, x.message, Math.min(60, Number(res.headers.get("retry-after")) || 0) * 1000);
        }
        const a = { text: "", args: "", thinking: 0, end: "", sent: 0, got: 0, written: 0 };
        let cached = 0, named = "", told = 0;
        const read = (d) => {
          shape.take(d, a);
          cached = cachedOf(d) || cached;
          named = (typeof d?.model === "string" && d.model) || (typeof d?.message?.model === "string" && d.message.model) || (typeof d?.modelVersion === "string" && d.modelVersion) || named;
        };
        const tell = (last) => { if (stream && (last || now() - told >= PART_MS)) { told = now(); onPart({ text: a.text, args: a.args, thinking: a.thinking }); } };
        try {
          if (stream && res.body && /event-stream/.test(res.headers.get("content-type") || "")) {
            const reader = res.body.getReader(), dec = new TextDecoder();
            for (let buf = "", done = false; !done;) {
              const piece = await reader.read();
              done = piece.done; buf += dec.decode(piece.value, { stream: !done }); awake();
              const got = splitEvents(buf, done);
              buf = got.rest; for (const d of got.out) read(d);
              tell(done);
            }
          } else {
            const raw = await res.text(); // asked to stream or not, a service may answer either way
            for (const d of /^\s*(data|event):/.test(raw) ? splitEvents(raw, true).out : [JSON.parse(raw)]) read(d);
            tell(true);
          }
        } catch (e) {
          if (ctl.signal.aborted) return stopped();
          if (e instanceof SyntaxError) return fail("empty", `${p.name} sent something that is not a reply.`);
          const x = explain(Number(e?.code) || 0, e?.message || e?.type || "", { p, key, model, code: e?.type || e?.status || "" }); // an error inside the reply
          return fail(x.kind, x.message);
        }
        if (a.end === "filter") return fail("filter", `${p.name}'s safety filter stopped the reply. Ask again, or choose another model or service.`);
        if (kind !== "check" && !a.text.trim() && !a.args.trim()) return a.end === "length" ? fail("cut", "The model spent its whole allowance before writing, as thinking models do. Ask again as a thinking model.") : fail("empty", `${p.name} sent no text back.`);
        const use = { in: Number(a.sent) || Math.ceil((prompt.length + system.length) / 4), out: Number(a.got) || Math.ceil((a.text || a.args).length / 4), cached: Number(cached) || 0, ...(Number(a.written) > 0 && { written: Number(a.written) }) };
        await count(p.id, use);
        const est = { in: !Number(a.sent), out: !Number(a.got) }; // which counts are the estimate, for the game's AI log
        return { text: a.text, ...(tool && { args: a.args }), end: a.end, usage: use, ...((est.in || est.out) && { est }), model: named || model, ms: now() - t0 };
      } catch (e) {
        if (ctl.signal.aborted) return stopped();
        return fail("other", `${p.name}: ${String(e?.message || e).slice(0, 200)}`);
      } finally { clearTimeout(cap); clearTimeout(idle); live.delete(id); }
    }
  }

  /**
   * The models a preset's service offers, for Check connection: the same GET {base}/models the page makes on the web,
   * with the key added here. No tokens are spent. Returns { models } (empty when the service lists none) or { error, kind }.
   */
  async function models(preset) {
    const p = presetBy(preset);
    if (!p) refuse("unknown preset");
    let key = "";
    const fail = (k, message) => ({ error: scrub(message, key), kind: k });
    try {
      const base = p.custom ? (await load()).addresses[p.id] || "" : p.base; // never an address from the page
      key = await keys.reveal(p.id);
      if (!base) return fail("address", `No address yet for ${p.name}: save one in the shell first, like http://localhost:8000/v1.`);
      if (!key && !p.local && !p.custom) return fail("key", `Give your ${p.name} key first.`);
      let res;
      try {
        res = await fetch(`${base}/models`, { method: "GET", redirect: "error", signal: AbortSignal.timeout(LIST_MS), headers: SHAPES[p.shape].head(key) });
      } catch (e) {
        const why = /^E[A-Z]+$/.test(e?.cause?.code || "") ? ` (${e.cause.code})` : "";
        return fail("blocked", p.local || p.custom ? `Nothing answered at ${base}${why}. Is it running?` : `The call to ${p.name} did not get through${why}. Check your connection.`);
      }
      if ([401, 402, 403].includes(res.status)) {
        let d = null; try { d = JSON.parse(await res.text()); } catch { /* not JSON */ }
        const x = explain(res.status, d?.error?.message || d?.message || "", { p, key });
        return fail(x.kind, x.message);
      }
      if (!res.ok) return { models: [] }; // as on the web: a service that lists nothing is not an error
      let d = {}; try { d = JSON.parse(await res.text()); } catch { d = {}; }
      const names = SHAPES[p.shape].list(d && typeof d === "object" ? d : {});
      return { models: [...new Set(names.filter((m) => typeof m === "string" && m && m.length <= MAX_MODEL && !/[\0-\x1f]/.test(m)))].slice(0, 200).map((m) => scrub(m, key)) };
    } catch (e) {
      return fail("other", `${p.name}: ${String(e?.message || e).slice(0, 200)}`);
    }
  }

  /** Stops an ask in flight. { ok: false } when no ask has that id. */
  function cancel(askId) {
    if (typeof askId !== "string" || !ID.test(askId)) refuse("bad ask id");
    const ctl = live.get(askId);
    if (!ctl) return { ok: false };
    ctl.abort("stop");
    return { ok: true };
  }

  return Object.freeze({ ask, cancel, setAddress, models, usage, calls, file, recordings });
}
