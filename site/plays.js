// SPDX-License-Identifier: AGPL-3.0-or-later
// The play record: one line for each game finished on this computer, kept here and never sent anywhere (phase 5,
// "play and review"). A line is { game, ruleSet, seats, result, moves, minutes, version, date, id, lesson? }: which of the
// nine games, its rule set, how many seats, won, lost or tie, the moves (Capo: the turn), the minutes since the game was
// started or opened on its page, this copy's version, the day (no time), and a short id so a game seen to its end twice
// counts once. No names, no machine details, nothing the player typed.
// The app keeps it through the bridge (prefs "plays", written whole or not at all: desktop/prefs.js); the website keeps it
// in this browser's storage. The hooks: each table game's end (site/table.js finish) and Capo's endings (site/game.js).
import { VERSION } from "./config.js";

/** The nine games, in Home's order, by their page keys. Capo's page key is "game". */
export const NINE = [["banners", "Concerto of Conquest"], ["fable", "Shanty of the Shores"], ["glass", "Pastorale of Plenty"], ["inch", "Rhapsody of Realms"], ["game", "Capo, the story game"],
  ["margins", "Envoy Ensemble"], ["stacking", "Arpeggio Ascent"], ["tile", "Masonry Melody"], ["garden", "Floral Harmony"]];
export const RESULTS = ["won", "lost", "tie"];
export const FORMAT = "overture-plays";
/** Where the website keeps the record. */
export const STORE_KEY = "capo-plays-1";
/** The most lines kept; the oldest go first. */
export const MOST = 200;

const KEYS = new Set(NINE.map(([k]) => k));
const PLAIN = /^[\p{L}\p{N} ,.'()-]{1,40}$/u;
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
/** A version as this copy shows it: 0.11.1, or a beta's 0.12.0-beta.1 (tools/freeze.mjs). The beta's version once failed
 *  this check, so no finished game was kept in the beta's record (cold review beta-1, S2). */
export const VERSION_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}(?:-(?:beta|rc)\.\d{1,3})?$/; // tools/freeze.mjs's beta and rc numbers
export const VERSIONS = VERSION_RE; // the same check, by the name the Capo fix used

/** The local day, 2026-12-04. */
export const dayOf = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
/** A short id from text (FNV-1a, base 36): the same game at its end twice gives the same id. */
export function shortId(text) {
  let h = 0x811c9dc5;
  for (const c of String(text)) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}
/** Whole minutes between two times, at least 0 and at most a week. */
export const minutesOf = (from, to = Date.now()) => (Number.isFinite(from) ? Math.min(10080, Math.max(0, Math.round((to - from) / 60000))) : 0);

/** One line checked: a clean copy with only the known fields, or null. */
export function checkPlay(p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  if (!KEYS.has(p.game) || typeof p.ruleSet !== "string" || !PLAIN.test(p.ruleSet) || !int(p.seats, 1, 64) || !RESULTS.includes(p.result)) return null;
  if (!int(p.moves, 0, 1000000) || !int(p.minutes, 0, 10080) || typeof p.version !== "string" || !VERSION_RE.test(p.version)) return null;
  if (typeof p.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(p.date) || typeof p.id !== "string" || !/^[0-9a-z]{1,13}$/.test(p.id)) return null;
  const out = { game: p.game, ruleSet: p.ruleSet, seats: p.seats, result: p.result, moves: p.moves, minutes: p.minutes, version: p.version, date: p.date, id: p.id };
  if (p.lesson === true) out.lesson = true;
  return out;
}

/** The record from what was kept: its good lines, oldest first. Anything unreadable is an empty record. */
export function recordOf(data) {
  const list = data && data.format === FORMAT && Array.isArray(data.plays) ? data.plays : [];
  return list.map(checkPlay).filter(Boolean).slice(-MOST);
}
/** The record with one more line; the same id again changes nothing. */
export function addPlay(plays, p) {
  const line = checkPlay(p);
  if (!line || plays.some((x) => x.id === line.id && x.game === line.game)) return plays;
  return [...plays, line].slice(-MOST);
}
const wrap = (plays) => ({ format: FORMAT, version: 1, plays });

/** Whether this bridge keeps the record (the app). */
const kept = (b) => !!b?.prefs?.get && !!b?.prefs?.set;
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };

/** The record: from the app when it keeps one, else from this browser. o: { b, store }. Never throws. */
export async function readPlays(o = {}) {
  if (kept(o.b)) { try { return recordOf(await o.b.prefs.get("plays")); } catch { /* an older shell: the browser's own */ } }
  const s = o.store === undefined ? store() : o.store;
  try { return recordOf(JSON.parse(s?.getItem(STORE_KEY) || "null")); } catch { return []; }
}

/** Adds a finished game to the record, written whole. Answers the line kept, or null. Never throws. o: { b, store }. */
export async function recordPlay(p, o = {}) {
  const line = checkPlay(p);
  if (!line) return null;
  try {
    const plays = addPlay(await readPlays(o), line);
    if (kept(o.b)) { try { await o.b.prefs.set("plays", wrap(plays)); return line; } catch { /* an older shell: the browser's own */ } }
    const s = o.store === undefined ? store() : o.store;
    s?.setItem(STORE_KEY, JSON.stringify(wrap(plays)));
    return line;
  } catch { return null; }
}

/**
 * A table game's end, as a line (site/table.js finish). G: the game page's { key, lesson }; T: the table ({ match, kinds });
 * people: a person had a seat; lost: they lost; began: when this game was started or opened on the page. null when nobody
 * played (a game the bots played alone, or a replay watched).
 */
export function tableEnd(G, T, { people, lost, began, now = Date.now(), version = VERSION }) {
  const m = T?.match, r = m?.result;
  if (!people || !m || !r || T.watching) return null;
  const mine = (s) => (m.position?.human !== undefined ? s === m.position.human : T.kinds[s] === "you");
  const tie = !lost && r.winners.length > 1 && r.winners.some(mine) && !r.winners.every(mine);
  const o = m.options || {}, lesson = !!G.lesson && m.seed === G.lesson.seed;
  const seats = Array.isArray(m.position?.names) ? m.position.names.length : T.kinds.length;
  return { game: G.key, ruleSet: lesson ? "lesson" : String(o.style || "standard").slice(0, 40), seats, result: lost ? "lost" : tie ? "tie" : "won",
    moves: m.list.length, minutes: minutesOf(began, now), version, date: dayOf(new Date(now)), id: shortId(`${G.key}|${m.seed}|${m.list.length}`), ...(lesson ? { lesson: true } : {}) };
}

/** Capo's ending, as a line (site/game.js): how is "won" (an ambition met) or "lost" (the country is gone). rules: the turn
 *  was moved by the rules alone. */
export function capoEnd(state, how, { mode = "", rules = false, began, now = Date.now(), version = VERSION } = {}) {
  if (!state || !RESULTS.includes(how)) return null;
  const turn = Number.isInteger(state.turn) ? state.turn : 0;
  return { game: "game", ruleSet: `${String(mode || state.mode || "nation").slice(0, 20)}, ${rules ? "rules alone" : "with an AI"}`, seats: 1, result: how,
    moves: turn, minutes: minutesOf(began, now), version, date: dayOf(new Date(now)), id: shortId(`game|${state.seed ?? ""}|${state.player}|${turn}|${how}`) };
}

/** Which of the nine have been finished (lessons left out), in Home's order: [[key, name, count]]. */
export function finishedOf(plays) {
  return NINE.map(([k, name]) => [k, name, plays.filter((p) => p.game === k && !p.lesson).length]);
}
