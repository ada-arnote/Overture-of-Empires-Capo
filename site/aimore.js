// SPDX-License-Identifier: AGPL-3.0-or-later
// Two additions to how Capo reaches an AI, kept apart from site/ai.js so its own lines stay few:
// 1. The MCP bridge: a service called "Your AI app (MCP bridge)". The player runs tools/capo-mcp.mjs themselves and
//    pastes its page token here; only then, and only when a call is made, does this page reach 127.0.0.1 on the
//    bridge's port, which the page rule already allows. The page never starts anything. An AI app may also propose an
//    order, if the player ticks that: the rules answer it, and it is given only when the player accepts it here.
//    In the desktop app (the bridge's info().can names aibridge.call) the app starts the bridge itself and makes each
//    call with the page token, which the page never sees; the player is shown what to add to their AI app instead.
// 2. Plugins: files of data the player opens (a prose style, a tone, a service preset), checked by
//    src/story/plugins.js like a save and kept in this browser. Never code: nothing in a plugin is run.
// 3. The desk: backup routes after the main one, the daily cap on calls nobody asked for, the cost panel, and this
//    game's AI log (site/airun.js).
// The page parts are built from elements and text, never markup.
import { AI_BASES } from "./config.js";
import { BRIDGE_PORT, digest, judgeOrder } from "../src/story/bridge.js";
import { PLUGIN_KINDS, STYLES, TONES, checkPlugin, keepPlugins, toneWords, voice } from "../src/story/plugins.js";
// airun hook: this game's AI log, shown in the desk (site/airun.js)
import { runPart } from "./airun.js";

const ORIGINS = [...new Set(Object.values(AI_BASES).map((b) => new URL(b).origin).filter((o) => o.startsWith("https:")))];
const fail = (kind, message) => Object.assign(new Error(message), { kind });
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const button = (text, on, cls = "plain") => { const b = el("button", text, cls); b.type = "button"; b.onclick = on; return b; };

// ---- what site/ai.js lends: its list of services and the key's keeping ----
let ai = null;
/** Called once by site/ai.js: adds the bridge to its services, and every service preset kept from a file. */
export function aiMore(lent) { ai = lent; if (!ai.PRESETS.includes(BRIDGE)) ai.PRESETS.splice(Math.max(0, ai.PRESETS.length - 1), 0, BRIDGE); services(); }
function services() {
  if (!ai) return;
  for (let i = ai.PRESETS.length - 1; i >= 0; i--) if (ai.PRESETS[i].plugin) ai.PRESETS.splice(i, 1);
  ai.PRESETS.splice(Math.max(0, ai.PRESETS.length - 1), 0, ...kept().services);
}

// ---- 1. the bridge ----
export const BRIDGE = { id: "bridge", name: "Your AI app (MCP bridge), on this computer", shape: "bridge", cors: "local", local: true, tools: false, models: [], bridge: true, base: `http://127.0.0.1:${BRIDGE_PORT}`,
  about: "Your own AI app (Claude Code, Claude Desktop, Codex, any MCP client) tells the story, on its own sign-in: no key. You start the bridge yourself, with node tools/capo-mcp.mjs from Capo's source, and paste the token it prints." };
export const bridgeBase = (r) => `http://127.0.0.1:${Number.isInteger(r?.bridgePort) && r.bridgePort > 0 && r.bridgePort < 65536 ? r.bridgePort : BRIDGE_PORT}`;
const START = "Start it with: node tools/capo-mcp.mjs";
const to = (r, token, at, more = {}) => fetch(`${bridgeBase(r)}/capo/${at}`, { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", ...more, headers: { Authorization: `Bearer ${token}`, ...(more.body && { "Content-Type": "application/json" }) } });
/** In the app: the shell's bridge (bridge.aibridge), or null on the web. */
const inApp = async () => { if (!ai?.can) return null; const list = await ai.can().catch(() => []); return list.includes("aibridge.call") && ai.shell()?.aibridge || null; };
let relays = 0;
/**
 * One of the page's calls to the bridge: { ok, status, body } for a plain answer, or, when take is given, each line of
 * a streamed answer to take (true stops) and { ok, status }. On the web this page fetches with the pasted token; in the
 * app the shell starts the bridge if needed and makes the call. Throws when nothing answered.
 */
async function reach(r, token, at, { body, signal, take } = {}) {
  const shell = await inApp();
  if (shell) {
    if (signal?.aborted) throw new Error("stopped");
    const id = `p${Date.now().toString(36)}${++relays}`, stop = () => Promise.resolve().then(() => shell.cancel(id)).catch(() => {});
    signal?.addEventListener("abort", stop, { once: true });
    try {
      if (!(await shell.status())?.running) await shell.start();
      const got = await shell.call(`/capo/${at}`, body ?? null, { id, ...(take && { onLine: (d) => (d && typeof d === "object" ? take(d) === true : false) }) });
      if (signal?.aborted || (!got?.ok && !got?.status)) throw new Error(got?.error || "stopped");
      return { ok: !!got.ok, status: got.status, body: got.body ?? null };
    } finally { signal?.removeEventListener("abort", stop); }
  }
  const res = await to(r, token, at, { signal, ...(body && { method: "POST", body: JSON.stringify(body) }) });
  if (!res.ok || !take) return { ok: res.ok, status: res.status, body: take ? null : await res.json().catch(() => null) };
  await lines(res, take);
  return { ok: true, status: res.status, body: null };
}
const post = (r, token, at, body) => reach(r, token, at, { body }).catch(() => null);
/** Reads a reply that stays open, one JSON object a line, handing each to take(); take returns true to stop. */
async function lines(res, take) {
  const reader = res.body.getReader(), dec = new TextDecoder();
  try {
    for (let buf = "", done = false; !done;) {
      const piece = await reader.read();
      done = piece.done; buf += dec.decode(piece.value, { stream: !done });
      const all = buf.split("\n"); buf = done ? "" : all.pop();
      for (const l of all) { let d = null; try { d = JSON.parse(l); } catch { /* an empty line */ } if (d && take(d)) return true; }
    }
    return false;
  } finally { reader.cancel().catch(() => {}); }
}
const refusal = (res, app) => (app ? fail("other", `The bridge the app started answered with an error (${res.status}). Stop it and start it again in Game, How Capo reaches an AI.`) : res.status === 401 ? fail("key", "The bridge refused the token. Paste the page token it prints (node tools/capo-mcp.mjs --tokens shows it again).")
  : res.status === 403 ? fail("blocked", "The bridge turned this page away: it lets in Capo's own site and this computer. Start it with --origin and this page's address, or --allow-file for a page opened by double-click.")
    : fail("other", `The bridge answered with an error (${res.status}).`));

/**
 * One prompt through the bridge: it waits there until the player's AI app takes it (capo_next) and hands a reply back
 * (capo_reply). The reply is plain lines, read and judged like any other. o: kind, onStatus(sentence).
 */
export async function bridgeAsk(r, token, prompt, signal, o = {}) {
  const app = !!(await inApp());
  if (!token && !app) throw fail("key", `Give the bridge's page token first: Game, How Capo reaches an AI. ${START}`);
  if (signal?.aborted) throw fail("stop", "Stopped.");
  const stopped = () => fail(signal?.reason === "time" ? "time" : "stop", "Stopped.");
  let text = null, gone = false, at = false, res;
  try {
    res = await reach(r, token, "ask", { signal, body: { kind: o.kind || "turn", prompt, note: voiceNow(o.kind), state: snapshot() }, take: (d) => {
      if (!at) { at = true; o.onStatus?.("The prompt is at the bridge. Tell your AI app: play my Capo turn."); }
      if (d.at === "taken") o.onStatus?.("Your AI app has the prompt and is writing.");
      if (d.gone) gone = true;
      if (typeof d.text === "string") text = d.text;
      return gone || text !== null;
    } });
  } catch {
    if (signal?.aborted) throw stopped();
    throw at ? fail("blocked", "The bridge went away before a reply came. Start it again, then ask again.")
      : fail("blocked", app ? "The bridge the app started did not answer. Stop it and start it again in Game, How Capo reaches an AI." : `Nothing answered at ${bridgeBase(r)}. ${START} Your browser may also ask whether this page may reach devices on your network: allow it.`);
  }
  if (!res.ok) throw refusal(res, app);
  if (gone) throw fail("other", "Another prompt took this one's place at the bridge. Ask again.");
  if (text === null) throw fail("blocked", "The bridge closed before a reply came. Start it again, then ask again.");
  if (!text.trim()) throw fail("empty", "Your AI app sent no text back.");
  hear(); // the bridge is there: listen for proposals again, if the player allows them
  for (const ms of [1500, 12000]) setTimeout(() => tell(r, token), ms).unref?.(); // once the page has read the reply and the rules have run, capo_state can show the receipt
  return text;
}
/** Is the bridge there, does it take the token, and has an AI app called it? Returns a sentence. */
export async function bridgeCheck(r, token, signal) {
  const app = !!(await inApp());
  if (!token && !app) throw fail("key", "Paste the bridge's page token first.");
  let res;
  try { res = await reach(r, token, "hello", { signal }); } catch { throw fail("blocked", app ? "The bridge the app started did not answer. Stop it and start it again." : `Nothing answered at ${bridgeBase(r)}. ${START}`); }
  if (!res.ok) throw refusal(res, app);
  const d = res.body;
  if (d?.bridge !== "capo-bridge") throw fail("other", `Something else answers at ${bridgeBase(r)}, not the Capo bridge. Give the bridge another port.`);
  hear();
  return `The bridge is running (version ${String(d.version).slice(0, 12)}). ${d.appSecondsAgo == null ? "No AI app has called it yet: add it to your AI app as an MCP server." : `Your AI app last called it ${d.appSecondsAgo} seconds ago.`}`;
}

// ---- orders an AI app proposes: answered by the rules, given only when the player accepts ----
let host = null, hearing = null, offers = [], card = null;
/** Called once by the game page: g() the game, geo(), route(), most() attacks this turn allows, order(o), toast(text). */
export function aiHost(h) { host = h; hear(); }
const snapshot = () => { try { const g = host?.g(); return g ? digest(g, host.geo()) : null; } catch { return null; } };
let told = "";
/** Tells the bridge the game's digest when it has changed; never the game itself. */
function tell(r, token) { const s = snapshot(), now = JSON.stringify(s); if (!s || now === told) return; told = now; post(r, token, "state", { state: s }); }
const wanted = (r) => !!r && r.route === "address" && r.preset === "bridge" && r.propose === true;
/** Listens for proposals while the player allows them. A bridge that is not there ends it quietly, until the next call or check. */
export function hear() {
  const r = host?.route(), token = r && ai ? ai.keyOf(r) : "";
  if (hearing || !wanted(r)) return;
  const ctl = hearing = new AbortController();
  (async () => {
    try {
      if (!token && !(await inApp())) return;
      let first = true;
      await reach(r, token, "listen", { signal: ctl.signal, take: (d) => {
        if (first) { first = false; told = ""; tell(r, token); }
        if (d.order) take(r, token, d.order); else tell(r, token);
        if (offers.length && !host.g()) { offers = []; show(); } // a game that was left takes its proposals with it
        return !!d.gone || !wanted(host.route());
      } });
    } catch { /* the bridge is not there, or the player stopped listening */ } finally { ctl.abort(); if (hearing === ctl) hearing = null; }
  })();
}
export function unhear() { hearing?.abort(); hearing = null; }
function take(r, token, o) {
  let v; try { v = judgeOrder(host.g(), host.geo(), o, host.most()); } catch { v = { ok: false, why: "Capo could not weigh that order." }; }
  post(r, token, "answer", { id: o.id, ok: v.ok, text: v.order?.text, note: v.note, why: v.why });
  if (!v.ok) return;
  offers = [...offers.filter((x) => !(x.verb === v.order.verb && x.target === v.order.target)), { ...v.order, note: v.note }].slice(-6);
  show();
}
/** The proposals waiting, in a small box over the map: each with the rules' answer, Accept and Dismiss. */
function show() {
  card?.remove(); card = null;
  if (!offers.length || !globalThis.document?.body) return;
  card = el("section", undefined, "glass");
  card.setAttribute("aria-label", "Orders your AI app proposes"); card.setAttribute("role", "region");
  Object.assign(card.style, { position: "fixed", right: "8px", top: "112px", zIndex: "6", width: "min(360px, calc(100vw - 16px))", maxHeight: "50vh", overflow: "auto", padding: "10px 14px", boxSizing: "border-box" });
  const list = el("ul", undefined, "list"), said = el("p", `Your AI app proposes ${offers.length === 1 ? "an order" : `${offers.length} orders`}. Nothing is ordered unless you accept it; the rules carry it out when you advance.`, "note");
  said.setAttribute("role", "status");
  for (const o of offers) {
    const li = el("li"), row = el("div", undefined, "row"), drop = () => { offers = offers.filter((x) => x !== o); show(); };
    row.append(button("Accept", () => {
      const v = judgeOrder(host.g(), host.geo(), { verb: o.verb, target: o.target, detail: o.detail, seat: o.seat, approach: o.approach }, host.most()); // the game may have moved on since it was proposed
      drop();
      if (!v.ok) return host.toast(`No longer possible: ${v.why}`);
      host.order(v.order);
    }, "go"), button("Dismiss", drop));
    const words = el("span", `${o.text} By the rules today: ${o.note}.`);
    li.style.display = "grid"; row.style.margin = "0"; li.append(words, row); list.append(li);
  }
  card.append(el("h3", "Proposed by your AI app"), said, list);
  document.body.append(card);
}
export const proposals = () => offers.slice();

/** What to give the player's AI app, from the shell's start() or status(): the MCP address with its app token, and the
 *  command for an app that starts the bridge itself. Text only: the page token is not in it. */
export function connectText(c) {
  if (!c) return "";
  const cmd = [c.stdio?.command, ...(c.stdio?.args || [])].map((x) => (/\s/.test(String(x)) ? `"${x}"` : String(x))).join(" ");
  return [`MCP address: ${c.url}`, `Header: ${c.header}`, `Claude Code: ${c.http}`,
    ...(cmd.trim() ? [`An app that starts the bridge itself: ${cmd}${Object.keys(c.stdio.env || {}).length ? `, with ${Object.entries(c.stdio.env).map(([k, v]) => `${k}=${v}`).join(" ")}` : ""}`] : [])].join("\n");
}
/** The bridge's part of the settings in the app: the app starts the bridge and shows what to give the AI app. */
function appPart(r, ui, shell) {
  const result = ui.status(), steps = el("ol", undefined, "steps"), out = el("pre", "", "note"), row = el("div", undefined, "row");
  out.hidden = true; out.style.whiteSpace = "pre-wrap"; out.style.userSelect = "all"; out.setAttribute("aria-label", "What to add to your AI app");
  for (const s of ["Press Start the bridge. The app runs it on this computer; nothing is installed.", "Add it to your AI app as an MCP server, with the lines shown below.", "Start a turn here, then tell your AI app: play my Capo turn."]) steps.append(el("li", s));
  const showing = (v) => { if (v?.connect) { out.textContent = connectText(v.connect); out.hidden = false; } };
  const start = button("Start the bridge", async () => {
    start.disabled = true; result.className = "note"; result.textContent = "Starting the bridge...";
    try {
      const v = await shell.start(); showing(v);
      result.textContent = `The bridge is running on port ${v.port}${v.shared ? ", started by your AI app" : ""}.`;
      const said = await bridgeCheck(r, "", AbortSignal.timeout?.(8000)); result.textContent = said; ui.linked?.(said);
    } catch (e) { result.className = "warn"; result.textContent = e?.kind ? e.message : "The app could not start the bridge."; }
    finally { start.disabled = false; }
  }, "go");
  start.dataset.k = "check";
  const may = Object.assign(el("input"), { type: "checkbox", checked: r.propose === true }), ml = el("label", undefined, "note");
  may.dataset.k = "propose";
  may.onchange = () => { r.propose = may.checked; ui.keep(); if (may.checked) hear(); else { unhear(); offers = []; show(); } };
  ml.append(may, " Let my AI app propose orders (a treaty, peace, an attack). The rules answer each one, and none is given unless I accept it here.");
  row.append(start, button("Stop the bridge", async () => { unhear(); await shell.stop().catch(() => {}); out.hidden = true; result.className = "note"; result.textContent = "The bridge is stopped."; }));
  shell.status().then((v) => { if (v?.running) showing(v); }, () => {});
  return [steps, ml, row, result, out,
    el("p", "The app keeps the bridge's tokens and makes each call itself. The bridge answers only on this computer. Your AI app sees each prompt, as any AI service would, and a short summary of the game.", "note")];
}
/** The bridge's part of the settings: the token, the port, a check, and whether an AI app may propose orders. ui: what site/ai.js lends its panel. */
export function bridgePart(r, ui) {
  const app = ai.shell?.()?.aibridge;
  if (app && ai.inShell?.()) return appPart(r, ui, app);
  const token = Object.assign(el("input", undefined, "plain"), { type: "password", value: ai.keyOf(r), placeholder: "The page token the bridge prints", autocomplete: "off", spellcheck: false });
  token.oninput = () => { ai.setKey(r, token.value); unhear(); };
  const port = Object.assign(el("input", undefined, "plain"), { type: "number", min: 1, max: 65535, value: String(new URL(bridgeBase(r)).port), inputMode: "numeric" });
  port.onchange = () => { const n = Number(port.value); r.bridgePort = Number.isInteger(n) && n > 0 && n < 65536 ? n : BRIDGE_PORT; port.value = String(new URL(bridgeBase(r)).port); ui.keep(); unhear(); hear(); };
  const result = ui.status(), steps = el("ol", undefined, "steps");
  for (const s of ["Get Capo's source and Node 22 or newer. Nothing else is installed.", "In a terminal there, run: node tools/capo-mcp.mjs. It prints a page token and how to add it to your AI app.", "Paste the page token below, and add the bridge to your AI app as it says.", "Start a turn here, then tell your AI app: play my Capo turn."]) steps.append(el("li", s));
  const check = button("Check the bridge", async () => {
    check.disabled = true; result.className = "note"; result.textContent = "Checking the bridge...";
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 8000);
    try { const said = await bridgeCheck(r, ai.keyOf(r), stop.signal); result.textContent = said; ui.linked?.(said); } catch (e) { result.className = "warn"; result.textContent = e.message; }
    finally { clearTimeout(t); check.disabled = false; }
  }, "go");
  const may = Object.assign(el("input"), { type: "checkbox", checked: r.propose === true }), ml = el("label", undefined, "note"), row = el("div", undefined, "row");
  may.dataset.k = "propose";
  may.onchange = () => { r.propose = may.checked; ui.keep(); if (may.checked) hear(); else { unhear(); offers = []; show(); } };
  ml.append(may, " Let my AI app propose orders (a treaty, peace, an attack). The rules answer each one, and none is given unless I accept it here.");
  row.append(check, button("Forget the token", () => { ai.setKey(r, ""); unhear(); ui.draw("key"); ui.done("The bridge's token is forgotten."); }));
  return [steps, ui.line("Page token", token, "key"),
    ui.radios("Keep the token", "keep", [["session", "Only while this tab is open"], ["device", "Remember on this device"]], r.keep, (v) => { ai.setKeep(r, v); ui.draw(`keep-${v}`); }),
    ui.line("Port", port, "port"), ml, row, result,
    el("p", "This page reaches only 127.0.0.1 on that port, and only once you have chosen this and pasted the token. It never starts the bridge. Your AI app sees each prompt, as any AI service would, and a short summary of the game.", "note")];
}

// ---- 2. plugins: data the player opens, never code ----
const PLACE = "capo-plugins-1";
let store = null;
function kept() {
  if (store) return store;
  let raw = null; try { raw = JSON.parse(globalThis.localStorage?.getItem(PLACE) || "null"); } catch { /* nothing kept */ }
  return (store = keepPlugins(raw, ORIGINS));
}
function keep(next) {
  store = keepPlugins(next, ORIGINS); // checked again on the way in, as on the way out
  try { globalThis.localStorage?.setItem(PLACE, JSON.stringify(store)); } catch { /* it works for this visit */ }
  services();
  return store;
}
/** Take one plugin file's contents. Returns {ok, said} with a sentence for the player. */
export function openPlugin(raw) {
  const r = checkPlugin(raw, ORIGINS);
  if (!r.ok) return { ok: false, said: r.why };
  if (!r.plugin) return { ok: false, said: "A scenario pack opens from the first screen: New game, then Open a scenario file." };
  const k = kept(), p = r.plugin, list = { "capo-style": "styles", "capo-tone": "tones", "capo-service": "services" }[p.kind];
  keep({ ...k, [list]: [...k[list].filter((x) => x.id !== p.id), p], ...(p.kind === "capo-style" && { style: p.id }), ...(p.kind === "capo-tone" && { tone: p.id }) });
  return { ok: true, said: `Opened the ${PLUGIN_KINDS[p.kind].toLowerCase()} "${p.name}".${p.kind === "capo-service" ? " It is in the Service list now." : " It is chosen now."}` };
}
export function dropPlugin(id, kind) { const k = kept(), list = { "capo-style": "styles", "capo-tone": "tones", "capo-service": "services" }[kind]; if (list) keep({ ...k, [list]: k[list].filter((x) => x.id !== id) }); }
export const choosePlugin = (what, id) => keep({ ...kept(), [what]: id });
export const pluginsNow = () => kept();
/** What the storyteller is told about wording for one call: the chosen style and tone, or "". Never for the connection check. */
export function voiceNow(kind) {
  if (kind === "check") return "";
  const k = kept();
  return voice([...STYLES, ...k.styles].find((s) => s.id === k.style), [...TONES, ...k.tones].find((t) => t.id === k.tone));
}

/** The plugins section of the settings. ui: what site/ai.js lends its panel (line, status, draw, done). */
export function pluginPart(r, ui) {
  const k = kept(), box = el("div"), said = ui.status(), file = el("input");
  const pick = (label, key, own, mine, about) => {
    const s = el("select", undefined, "plain"), a = el("optgroup"), b = el("optgroup");
    s.append(new Option("None: as the AI writes", ""));
    a.label = "With Capo"; a.append(...own.map((x) => new Option(x.name, x.id))); s.append(a);
    if (mine.length) { b.label = "From your files"; b.append(...mine.map((x) => new Option(x.name, x.id))); s.append(b); }
    s.value = k[key];
    s.onchange = () => { choosePlugin(key, s.value); ui.draw(`plug-${key}`); };
    const chosen = [...own, ...mine].find((x) => x.id === k[key]);
    return [ui.line(label, s, `plug-${key}`), ...(chosen ? [el("p", about(chosen), "note")] : [])];
  };
  file.type = "file"; file.accept = ".json,application/json"; file.hidden = true;
  file.onchange = async () => {
    const f = file.files[0]; if (!f) return;
    let got;
    if (f.size > 400000) got = { ok: false, said: "That file is too big to be a plugin." };
    else { try { got = openPlugin(JSON.parse(await f.text())); } catch { got = { ok: false, said: "That file is not a Capo plugin: it is not JSON." }; } }
    if (got.ok) { ui.draw("plug-open"); ui.done(got.said); } else { said.className = "warn"; said.textContent = got.said; }
  };
  const open = button("Open a plugin file", () => file.click()), row = el("div", undefined, "row"), list = el("ul", undefined, "list");
  open.dataset.k = "plug-open"; row.append(open, file);
  for (const p of [...k.styles, ...k.tones, ...k.services]) {
    const li = el("li");
    li.append(el("span", `${PLUGIN_KINDS[p.kind]}: ${p.name}${p.kind === "capo-service" ? `, at ${p.base}` : ""}`), button("Remove", () => { if (r.preset === p.id) { r.preset = "openrouter"; r.model = ""; ui.keep(); } dropPlugin(p.id, p.kind); ui.draw("plug-open"); ui.done(`Removed "${p.name}".`); }));
    list.append(li);
  }
  box.append(el("h3", "Plugins: files, never code"),
    el("p", "A plugin is a small JSON file you open: a prose style or a tone for the storyteller, or a service preset. Capo checks each like a save, keeps only the parts it knows, and runs nothing from it. Scenario packs open from the first screen, with Open a scenario file.", "note"),
    ...pick("Prose style", "style", STYLES, k.styles, (s) => s.text), ...pick("Tone", "tone", TONES, k.tones, (t) => `${toneWords(t)}.`),
    el("p", "A style and a tone shape the wording only. The reply format, the facts and the rules stay as they are, and the rules judge every move as before.", "note"),
    row, said, ...(list.children.length ? [list] : []));
  return box;
}

// ---- 3. the desk: backup routes, calls nobody asked for, and what the calls cost ----
const KINDS = { turn: "Turn", import: "Import", chat: "Chat", council: "Council", ask: "Question", character: "Character", check: "Check" };
const RESULTS = { ok: "answered", rate: "too many requests", busy: "busy", blocked: "not reached", time: "no answer in time", empty: "no text", key: "key refused", credit: "no credit", model: "model unknown", denied: "refused", address: "no address", offline: "offline", stop: "stopped", other: "error", cut: "cut off", filter: "filtered", limit: "allowance refused", tools: "form refused" };
const nameOf = (id) => ai.PRESETS.find((p) => p.id === id)?.name || String(id);
/** The desk's parts of the settings. ui: what site/ai.js lends its panel. */
export function deskPart(r, ui) {
  const box = el("div");
  box.append(...backupPart(r, ui), ...capPart(r, ui), ...costPart(), ...runPart());
  return box;
}
function backupPart(r, ui) {
  if (!Array.isArray(r.backups)) r.backups = [];
  const list = r.backups, out = [el("h3", "Backup routes"), el("p", `When a route cannot answer (no answer, too many requests, a server error, a refused model), Capo asks the next one, in this order. A bad reply is not sent on. Up to ${ai.MAX_BACKUPS} after the main one.`, "note")];
  const said = ui.status(), ol = el("ol", undefined, "list"), app = ai.inShell(), tag = Math.random().toString(36).slice(2, 8);
  const offered = ai.PRESETS.filter((p) => !p.bridge && !(app && p.plugin));
  list.forEach((b, i) => {
    const p = ai.PRESETS.find((x) => x.id === b.preset) || offered[0], n = i + 1, li = el("li", undefined, "stack"), row = el("div", undefined, "row");
    const pick = el("select", undefined, "plain");
    pick.append(...offered.map((x) => new Option(x.name, x.id))); pick.value = p.id;
    pick.onchange = () => { b.preset = pick.value; b.model = ""; ui.keep(); ui.draw(`backup-${i}`); };
    const model = Object.assign(el("input", undefined, "plain"), { type: "text", value: b.model || "", placeholder: p.models[0] || "The model's name", spellcheck: false }), dl = el("datalist");
    dl.id = `ai-backup-models-${n}-${tag}`; dl.append(...p.models.map((m) => new Option(m, m))); model.setAttribute("list", dl.id);
    model.onchange = () => { b.model = model.value.trim(); ui.keep(); };
    const name = el("b", `Backup ${n}`); name.id = `ai-backup-${n}-${tag}`;
    li.setAttribute("role", "group"); li.setAttribute("aria-labelledby", name.id); // Service, Model, Key, Move up and Remove are read as this backup's
    li.append(name, ui.line("Service", pick, `backup-${i}`), ui.line("Model", model, `backup-model-${i}`), dl);
    if (!p.local) {
      const want = `Your ${p.name} key`, key = Object.assign(el("input", undefined, "plain"), { type: "password", value: app ? "" : ai.keyOf({ ...r, preset: p.id }), placeholder: want, autocomplete: "off", spellcheck: false });
      if (app) ai.hasKey({ ...r, preset: p.id }).then((has) => { if (has) key.placeholder = "A key is kept in the app. Type a new one to replace it."; }, () => {});
      key.onchange = () => {
        const v = key.value; if (app) key.value = "";
        ai.setKey({ ...r, preset: p.id }, v).then((x) => { said.className = x.ok ? "note" : "warn"; said.textContent = x.ok ? (v.trim() ? `The ${p.name} key is kept.` : `The ${p.name} key is forgotten.`) : x.error || "The key could not be kept."; });
      };
      li.append(ui.line("Key", key, `backup-key-${i}`), el("p", "The same key as when this service is the main route.", "note"));
    }
    const up = button("Move up", () => { list.splice(i - 1, 0, list.splice(i, 1)[0]); ui.keep(); ui.draw(`backup-${i - 1}`); ui.done(`Backup ${n} moved up.`); }); // focus goes to the moved row's Service, never to a disabled button
    up.dataset.k = `backup-up-${i}`; up.disabled = i === 0;
    const drop = button("Remove", () => { list.splice(i, 1); ui.keep(); ui.draw("backup-add"); ui.done(`Backup ${n} removed.`); });
    row.append(up, drop); li.append(row); ol.append(li);
  });
  const add = button("Add a backup route", () => {
    if (list.length >= ai.MAX_BACKUPS) return;
    const next = offered.find((x) => x.id !== r.preset && !list.some((b) => b.preset === x.id)) || offered[0];
    list.push({ preset: next.id, model: "" }); ui.keep(); ui.draw(`backup-${list.length - 1}`);
  });
  add.dataset.k = "backup-add"; add.disabled = list.length >= ai.MAX_BACKUPS;
  const row = el("div", undefined, "row"); row.append(add);
  return [...out, ...(list.length ? [ol] : [el("p", "No backup routes yet.", "note")]), row, said];
}
function capPart(r, ui) {
  const on = Object.assign(el("input"), { type: "checkbox", checked: r.background !== false }), l = el("label", undefined, "note");
  on.dataset.k = "unasked-on"; l.append(on, " Let Capo make AI calls nobody asked for");
  const most = Object.assign(el("input", undefined, "plain"), { type: "number", min: 0, max: ai.CAP.most, step: 1, value: String(ai.capOf(r)), inputMode: "numeric" });
  const now = el("p", "", "note"), wrong = ui.status(), tell = () => { const c = ai.capOf(r), n = ai.unaskedToday(r); now.textContent = r.background === false ? `Off. Today: ${n} made.` : `Today: ${n} of ${c || "no limit"}.`; };
  on.onchange = () => { r.background = on.checked; ui.keep(); tell(); };
  now.setAttribute("role", "status");
  wrong.id = `ai-cap-wrong-${Math.random().toString(36).slice(2, 8)}`; most.setAttribute("aria-describedby", wrong.id);
  most.onchange = () => {
    const n = Number(most.value), fits = most.value.trim() !== "" && Number.isInteger(n) && n >= 0 && n <= ai.CAP.most;
    if (!fits) { most.setAttribute("aria-invalid", "true"); wrong.className = "warn"; wrong.textContent = `Choose 0 to ${ai.CAP.most}.`; return; } // the number stays as typed, marked, until it is fixed
    most.removeAttribute("aria-invalid"); wrong.className = "note"; wrong.textContent = "";
    r.cap = n; most.value = String(ai.capOf(r)); ui.keep(); tell();
  };
  tell();
  return [el("h3", "Calls nobody asked for"),
    el("p", `A daily limit on AI calls the game makes on its own, between your actions. At the limit the game goes on without them and says so once. Calls you ask for are never limited: a turn, a chat, a question, a check. For now every call Capo makes comes from something you press.`, "note"),
    l, ui.line(`Daily limit, 0 to ${ai.CAP.most} (0 for none)`, most, "unasked-cap"), wrong, now];
}
const clock = (at) => { const d = new Date(at); return Number.isFinite(d.getTime()) ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "?"; };
const secs = (ms) => `${((Number(ms) || 0) / 1000).toFixed(1)} s`;
const num = (n) => String(Math.round(Number(n) || 0));
/** The rows the cost panel shows, as plain data: also what Copy as text writes. */
export function costRows(u) {
  const mine = new Set([u.session, u.mine].filter(Boolean)), day = (at) => new Date(at).toISOString().slice(0, 10);
  const calls = (u.log || []).filter((x) => x && Number.isFinite(x.at) && (day(x.at) === u.today || mine.has(x.s))).reverse().sort((a, b) => b.at - a.at); // newest first, in the log's order at a tie
  const kinds = {};
  for (const x of calls) {
    const k = (kinds[x.kind] ??= { session: 0, today: 0, in: 0, out: 0, cached: 0, failed: 0 });
    if (mine.has(x.s)) k.session++;
    if (day(x.at) === u.today) { k.today++; k.in += x.in || 0; k.out += x.out || 0; k.cached += x.cached || 0; if (x.result !== "ok") k.failed++; }
  }
  const days = Object.entries(u.days || {}).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, 14).map(([d, k]) => {
    const t = { day: d, calls: 0, failed: 0, in: 0, out: 0, cached: 0 };
    for (const v of Object.values(k || {})) for (const n of ["calls", "failed", "in", "out", "cached"]) t[n] += Number(v?.[n]) || 0;
    return t;
  });
  return {
    calls: calls.map((x) => [`${day(x.at) === u.today ? "" : `${day(x.at)} `}${clock(x.at)}${mine.has(x.s) ? "" : " (earlier)"}`, `${KINDS[x.kind] || x.kind}${x.unasked ? ", nobody asked" : ""}`, `${nameOf(x.preset)}${x.model ? `, ${x.model}` : ""}`, num(x.in), num(x.out), num(x.cached), secs(x.ms), RESULTS[x.result] || String(x.result)]),
    kinds: Object.entries(kinds).map(([k, t]) => [KINDS[k] || k, num(t.session), num(t.today), num(t.failed), num(t.in), num(t.out), num(t.cached)]),
    days: days.map((t) => [t.day, num(t.calls), num(t.failed), num(t.in), num(t.out), num(t.cached)]),
    session: calls.filter((x) => mine.has(x.s)).length, today: calls.filter((x) => day(x.at) === u.today).length,
  };
}
const HEADS = {
  calls: ["When", "Task", "Route", "Tokens in", "Tokens out", "Cached", "Wait", "Result"],
  kinds: ["Task", "Calls this session", "Calls today", "Failed today", "Tokens in today", "Tokens out today", "Cached today"],
  days: ["Day", "Calls", "Failed", "Tokens in", "Tokens out", "Cached"],
};
const CAPTIONS = { calls: "Every call today and this session, newest first", kinds: "Totals by task", days: "Totals by day" };
/** The cost panel as plain text: one table after another, columns split by tabs. */
export const costText = (rows) => Object.keys(HEADS).map((k) => [CAPTIONS[k], HEADS[k].join("\t"), ...rows[k].map((r) => r.join("\t"))].join("\n")).join("\n\n");
function table(k, rows) {
  const t = el("table", undefined, "costs"), cap = el("caption", CAPTIONS[k]), head = el("tr"), body = el("tbody"), thead = el("thead");
  for (const h of HEADS[k]) { const th = el("th", h); th.scope = "col"; head.append(th); }
  thead.append(head);
  for (const r of rows) { const tr = el("tr"); r.forEach((v, i) => { const c = el(i ? "td" : "th", v); if (!i) c.scope = "row"; tr.append(c); }); body.append(tr); }
  t.append(cap, thead, body);
  const wrap = el("div"); wrap.style.overflowX = "auto"; wrap.append(t);
  wrap.setAttribute("role", "region"); wrap.setAttribute("aria-label", CAPTIONS[k]); wrap.tabIndex = 0; // a scroller the keyboard can reach has a name
  return wrap;
}
function costPart() {
  const area = el("div"), said = el("p", "", "note"), row = el("div", undefined, "row");
  said.setAttribute("role", "status"); said.setAttribute("aria-live", "polite");
  area.hidden = true; area.id = `ai-costs-${Math.random().toString(36).slice(2, 8)}`;
  let rows = null;
  const fill = async (again) => {
    said.textContent = "Reading the counts...";
    let u; try { u = await ai.usage(); } catch { u = { log: [], days: {} }; }
    rows = costRows(u);
    const kept = ai.inShell() ? "The app counts every call it makes." : "This browser counts every call this page makes.";
    area.replaceChildren(el("p", `${rows.today} call${rows.today === 1 ? "" : "s"} today, ${rows.session} this session. ${kept} Tokens are as each service reports them, or a guess when it does not.`, "note"),
      ...(rows.calls.length ? [table("calls", rows.calls), table("kinds", rows.kinds)] : [el("p", "No AI calls yet today.", "note")]), ...(rows.days.length ? [table("days", rows.days)] : []), copyRow);
    said.textContent = again === true ? `Refreshed: ${rows.today} call${rows.today === 1 ? "" : "s"} today.` : "";
  };
  const show = button("Show AI calls and cost", async () => {
    area.hidden = !area.hidden; show.setAttribute("aria-expanded", String(!area.hidden));
    show.textContent = area.hidden ? "Show AI calls and cost" : "Hide AI calls and cost";
    if (!area.hidden) await fill();
  });
  show.dataset.k = "costs"; show.setAttribute("aria-expanded", "false"); show.setAttribute("aria-controls", area.id);
  const copyRow = el("div", undefined, "row"), shown = el("pre", "", "note");
  shown.hidden = true; shown.style.whiteSpace = "pre-wrap"; shown.style.userSelect = "all";
  copyRow.append(button("Copy as text", async () => {
    if (!rows) return;
    const text = costText(rows);
    try { await navigator.clipboard.writeText(text); said.textContent = "Copied."; shown.hidden = true; } catch { shown.textContent = text; shown.hidden = false; said.textContent = "Copying did not work here. Select the text below."; }
  }), button("Refresh", () => fill(true)), shown);
  row.append(show);
  return [el("h3", "AI calls and cost"), el("p", "Every AI call today and this session: when, for what, by which route, tokens, wait and result. Counts only, never a key or a prompt.", "note"), row, said, area];
}
