// SPDX-License-Identifier: AGPL-3.0-or-later
// The session log, for a cold-player test (beta/COLD-PLAYERS.md, ruling 173): Capo only, off unless switched on in For
// testers ("Keep a session log for a test"). Each line is { t, e }: the whole seconds since Capo's page opened, and one
// fixed event name from EVENTS. Never what was typed, never a name, nothing about the computer; at most 2,000 lines, the
// oldest going first. Nothing is sent: the owner saves it as a file beside the play record, or wipes it.
// The app keeps it through the bridge (prefs "session", written whole or not at all: desktop/prefs.js); the website keeps
// it in this browser's storage. With the switch off a page writes nothing at all. The hooks: site/game.js ("session log hook").
import { VERSION } from "./config.js";
import { dayOf } from "./plays.js";

export const FORMAT = "overture-session";
/** The file the owner saves: the lines, the app's version and the day. */
export const FILE_FORMAT = "overture-session-log";
/** Where the website keeps the log. */
export const STORE_KEY = "capo-session-1";
/** The most lines kept; the oldest go first. */
export const MOST = 2000;
/** The most seconds a line may carry: a day. A page left open longer stops counting up. */
export const MOST_SECONDS = 86400;
/** The fixed event names, each with its words for the file's text. Nothing else is ever written. */
export const EVENTS = Object.freeze({
  page: "Capo's page opened",
  scenario: "a scenario chosen",
  country: "a country chosen and the game begun",
  "first-advance": "the first Advance",
  advance: "Advance",
  card: "an order given from a card, or an offer accepted",
  typed: "a typed action understood",
  "typed-not": "a typed action not understood",
  ledger: "the Ledger opened",
  why: "Why opened",
  chats: "Chats opened",
  advisers: "Advisors opened",
  help: "the guide shown (Help, or on a first game)",
  saved: "the game saved to a file",
  error: "an error shown",
});

const known = (e) => typeof e === "string" && Object.hasOwn(EVENTS, e);
const wrap = (on, lines) => ({ format: FORMAT, version: 1, on, lines });
/** An empty log, off unless said. */
export const emptySession = (on = false) => wrap(!!on, []);

/** One line checked: a clean copy, or null. */
export function checkLine(l) {
  if (!l || typeof l !== "object" || Array.isArray(l)) return null;
  if (!Number.isInteger(l.t) || l.t < 0 || l.t > MOST_SECONDS || !known(l.e)) return null;
  return { t: l.t, e: l.e };
}
/** A whole log checked: a clean copy with only the known fields, or null. Any bad line refuses the whole log. */
export function checkSession(r) {
  if (!r || typeof r !== "object" || Array.isArray(r) || r.format !== FORMAT || r.version !== 1 || typeof r.on !== "boolean" || !Array.isArray(r.lines) || r.lines.length > MOST) return null;
  const lines = r.lines.map(checkLine);
  return lines.every(Boolean) ? wrap(r.on, lines) : null;
}
/** The log from what was kept; anything unreadable is an empty log, switched off. */
export const sessionOf = (data) => checkSession(data) || emptySession();

/** The log with one more line, when it is on and the event is known; otherwise the same log. An Advance with none
 *  since the page last opened is written as the first Advance. */
export function addLine(rec, e, seconds) {
  if (!rec?.on || !known(e)) return rec;
  const t = Math.min(MOST_SECONDS, Math.max(0, Math.floor(Number(seconds) || 0)));
  if (e === "advance" || e === "first-advance") {
    let first = true;
    for (let i = rec.lines.length - 1; i >= 0 && rec.lines[i].e !== "page"; i--) if (rec.lines[i].e === "advance" || rec.lines[i].e === "first-advance") { first = false; break; }
    e = first ? "first-advance" : "advance";
  }
  return wrap(true, [...rec.lines, { t, e }].slice(-MOST));
}

/** The file the owner saves and hands over: no names, nothing about the computer. */
export function sessionFile(rec, now = new Date(), version = VERSION) {
  return { format: FILE_FORMAT, version: 1, app: version, made: dayOf(now), lines: (rec?.lines || []).map(checkLine).filter(Boolean) };
}
const two = (n) => String(n).padStart(2, "0");
export const sessionName = (now = new Date()) => `session-log-${dayOf(now)}-${two(now.getHours())}${two(now.getMinutes())}`;
/** Seconds as 1:05:09 or 5:09. */
export const clock = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`);
/** The file as plain lines: the time since the page opened, then what happened. */
export function sessionText(f) {
  return [`Overture of Empires ${f.app}, session log of ${f.made}: ${f.lines.length} line${f.lines.length === 1 ? "" : "s"}. Times are since Capo's page opened.`, "",
    ...f.lines.map((l) => `${clock(l.t).padStart(7)}  ${EVENTS[l.e]}`)].join("\n");
}

/** Whether this bridge keeps the log (the app). */
const kept = (b) => !!b?.prefs?.get && !!b?.prefs?.set;
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };

/** The log: from the app when it keeps one, else from this browser. o: { b, store }. Never throws. */
export async function readSession(o = {}) {
  if (kept(o.b)) { try { return sessionOf(await o.b.prefs.get("session")); } catch { /* an older shell: the browser's own */ } }
  const s = o.store === undefined ? store() : o.store;
  try { return sessionOf(JSON.parse(s?.getItem(STORE_KEY) || "null")); } catch { return emptySession(); }
}
/** Keeps the log whole. Answers true when it was kept. Never throws. */
export async function writeSession(rec, o = {}) {
  const clean = checkSession(rec);
  if (!clean) return false;
  try {
    if (kept(o.b)) { try { await o.b.prefs.set("session", clean); return true; } catch { /* an older shell: the browser's own */ } }
    const s = o.store === undefined ? store() : o.store;
    if (!s) return false;
    s.setItem(STORE_KEY, JSON.stringify(clean));
    return true;
  } catch { return false; }
}
/** Switches the log on or off; the lines stay until wiped. */
export async function switchSession(on, o = {}) { return writeSession({ ...(await readSession(o)), on: !!on }, o); }
/** Empties the log; the switch stays as it is. */
export async function wipeSession(o = {}) { return writeSession(emptySession((await readSession(o)).on), o); }

/**
 * For a page: reads the switch once and answers note(event). Off, note does nothing and nothing is ever written; on, each
 * note reads the log again (a Wipe or the switch turned off in For testers holds), adds a line (seconds since this was
 * called) and keeps it whole, one write at a time. o: { b, store, now() }.
 */
export async function sessionNoter(o = {}) {
  const now = o.now || (() => Date.now()), from = now();
  const off = () => {};
  if (!(await readSession(o)).on) return Object.assign(off, { on: false });
  let chain = Promise.resolve();
  const note = (e) => {
    if (!known(e)) return chain;
    const t = (now() - from) / 1000;
    chain = chain.then(async () => { const rec = await readSession(o); return rec.on ? writeSession(addLine(rec, e, t), o) : false; }).catch(() => false);
    return chain;
  };
  return Object.assign(note, { on: true });
}
