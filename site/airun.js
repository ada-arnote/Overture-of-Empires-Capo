// SPDX-License-Identifier: AGPL-3.0-or-later
// This game's AI log, on the page: kept in this browser (or the app's own storage) beside the game, by the game's id,
// and shown in the AI desk with its totals and averages against the 8,000-token target and the 10,000 ceiling.
// Save the log writes a file through the bridge in the app, and offers the text to copy on the web.
// Counts and fixed words only (src/story/airun.js): never a prompt, a reply or a key.
// The page parts are built from elements and text, never markup.
import { HEADS, MENDS, MOST, entriesFor, entryOf, logFile, logText, rowOf, summary, summaryWords } from "../src/story/airun.js";
import { bridge as pageBridge } from "./bridge.js";

const PLACE = "capo-airun-1", GAMES = 6;
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
function load() {
  let d = null; try { d = JSON.parse(store()?.getItem(PLACE) || "null"); } catch { d = null; }
  return d && typeof d === "object" && d.games && typeof d.games === "object" ? d : { games: {} };
}
function keep(d) {
  const ids = Object.keys(d.games).sort((a, b) => (d.games[b].at || 0) - (d.games[a].at || 0));
  for (const id of ids.slice(GAMES)) delete d.games[id]; // the newest few games keep their logs
  try { store()?.setItem(PLACE, JSON.stringify(d)); return true; } catch { return false; }
}

let host = null;
/** Called once by the game page: game() answers { id, turn, player } for the game in hand, or null. */
export function airunHost(h) { host = h; }
const gameNow = () => { try { const g = host?.game(); return g && typeof g.id === "string" && g.id ? g : null; } catch { return null; } };
const okId = (id) => /^[A-Za-z0-9-]{1,40}$/.test(id);
/** The game in hand, { id, turn, player }, or null: for the recording switch in site/ai.js. */
export const gameInHand = () => gameNow();

/** The game in hand's log: its entries, oldest first. */
export function logOf(id = gameNow()?.id) {
  if (!id || !okId(id)) return [];
  const list = load().games[id]?.list;
  return Array.isArray(list) ? list.map(entryOf) : [];
}
/** Adds entries to the game in hand's log. Answers the entries kept. */
export function record(entries) {
  const g = gameNow();
  if (!g || !okId(g.id) || !entries.length) return [];
  const d = load(), was = d.games[g.id]?.list || [], made = entries.map(entryOf);
  d.games[g.id] = { at: Date.now(), list: [...was, ...made].slice(-MOST) };
  keep(d);
  return made;
}
/** One asking's calls, from the attempts site/ai.js told (onCall). end: { outcome, why } for the reply, once read. */
export function logCalls(task, attempts, end = null) {
  const g = gameNow();
  return g ? record(entriesFor(g.turn, task, attempts, end)) : [];
}
/** A turn the rules moved after the AI could not give a usable one. */
export function logRules() {
  const g = gameNow();
  return g ? record([{ turn: g.turn, task: "turn", outcome: "rules", why: MENDS.rules, at: Date.now() }]) : [];
}
/** Forget a game's log (a game that is left behind). */
export function forget(id) { const d = load(); if (d.games[id]) { delete d.games[id]; keep(d); } }

// ---- in the AI desk ----
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const button = (text, on, cls = "plain") => { const b = el("button", text, cls); b.type = "button"; b.onclick = on; return b; };
function table(list) {
  const t = el("table", undefined, "costs"), head = el("tr"), thead = el("thead"), body = el("tbody");
  t.append(el("caption", "Every AI call in this game, newest first"));
  for (const h of HEADS) { const th = el("th", h); th.scope = "col"; head.append(th); }
  thead.append(head);
  for (const x of list.slice().reverse()) { const tr = el("tr"); rowOf(x).forEach((v, i) => { const c = el(i ? "td" : "th", v); if (!i) c.scope = "row"; tr.append(c); }); body.append(tr); }
  t.append(thead, body);
  const wrap = el("div"); wrap.style.overflowX = "auto"; wrap.append(t);
  wrap.setAttribute("role", "region"); wrap.setAttribute("aria-label", "Every AI call in this game"); wrap.tabIndex = 0;
  return wrap;
}
/** The desk's part: "This game's AI log", its summary, every call on request, and Save the log. o.bridge for tests. */
export function runPart(o = {}) {
  const b = o.bridge || pageBridge, g = gameNow(), head = el("h3", "This game's AI log");
  if (!g) return [head, el("p", "No game in hand. Start or open a game, and each AI call it makes is logged here: tokens, wait and how it went. Never a prompt, a reply or a key.", "note")];
  const list = logOf(g.id), said = el("p", "", "note"), area = el("div"), shown = el("pre", "", "note"), row = el("div", undefined, "row");
  said.setAttribute("role", "status"); said.setAttribute("aria-live", "polite");
  area.hidden = true; area.id = `ai-run-${Math.random().toString(36).slice(2, 8)}`;
  shown.hidden = true; shown.style.whiteSpace = "pre-wrap"; shown.style.userSelect = "all"; shown.setAttribute("aria-label", "This game's AI log as text");
  const show = button("Show every call", () => {
    area.hidden = !area.hidden; show.setAttribute("aria-expanded", String(!area.hidden)); show.textContent = area.hidden ? "Show every call" : "Hide every call";
    if (!area.hidden) area.replaceChildren(list.length ? table(list) : el("p", "No AI calls in this game yet.", "note"));
  });
  show.setAttribute("aria-expanded", "false"); show.setAttribute("aria-controls", area.id); show.dataset.k = "run-show";
  const text = () => logText(list, `This game's AI log: ${g.player || "a game"}, turn ${g.turn}`);
  const offer = async (why) => {
    shown.textContent = text(); shown.hidden = false;
    let copied = false; try { await globalThis.navigator.clipboard.writeText(shown.textContent); copied = true; } catch { /* the text is shown to select */ }
    said.textContent = `${why}${copied ? "The log is copied, and shown below." : "Select the text below and copy it."}`;
  };
  const save = button("Save the log", async () => {
    let can = []; try { can = (await b.info())?.can || []; } catch { can = []; }
    if (!can.includes("saves.list")) return offer("");
    try { await b.saves.write("ailog", `capo-ai-log-${g.id}-turn-${g.turn}`, logFile(list, g)); said.textContent = "Saved in the app, with your saves, as a file of counts only."; shown.hidden = true; }
    catch { await offer("The app would not keep the file. "); }
  });
  save.dataset.k = "run-save";
  row.append(show, save);
  const s = summary(list);
  return [head, el("p", "Each AI call this game makes: the turn, the task, the service and model, the prompt's size, tokens in and out (as the service reported them, or estimated), the wait and how it went. Never a prompt, a reply or a key.", "note"),
    ...summaryWords(s).map((t) => el("p", t, "note")), row, said, area, shown];
}
