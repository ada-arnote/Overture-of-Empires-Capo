// SPDX-License-Identifier: AGPL-3.0-or-later
// People and threads: the second half of the story's memory, kept by code and never by an AI call.
// People: a reply may name up to two (PERSON lines, optional). After every turn the code looks through the lines
// it kept (events, news, summary, advice, receipt, this turn's chats) for the names it holds, by full name or
// surname, and marks who was mentioned. A prompt carries at most twelve, one line each of at most 120 characters:
// the council, people the player chats with and people the player pins are never trimmed; the rest go by the most
// recent mention. Forty are held; past that the one mentioned longest ago, and not pinned, is forgotten.
// Threads: a reply may open or move up to two (THREAD lines, optional). Six stay open. A thread nobody touches for
// twelve turns closes by rule, and its closing goes into the chronicle like any other thing the rules decided.
// Story rules 11 (ruling 178): a death or a retirement is a status the rules write (lives.js), never only a role. A
// PERSON line cannot change a dead or retired person, and past forty the dead and retired are kept as tombstones
// (name, status, role, country, line), four hundred at most, so a dead name stays dead. A reply's line that names
// one of them as acting or speaking, with none of the words of memory beside the name, is left out (deadIn).
// Plan 2.3 (ruling 183): the words of memory count only in the clause that names the dead, and never when the name is
// the subject of an acting verb with no word of memory between (recordcheck.js).

export const PEOPLE = { sent: 12, held: 40, line: 120, reply: 2 };
export const THREADS = { open: 6, rest: 12, reply: 2 };
export const TOMBS = 400;
import { actsIn, clausesOf, onlyObject } from "./recordcheck.js";
import { isFan } from "./fanworlds.js";
export const GONE = ["dead", "retired"];
const clip = (s, n) => { const t = String(s || "").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 3).trimEnd()}...` : t; };
const low = (s) => String(s || "").toLowerCase();
const same = (a, b) => low(a) === low(b);
const CLOSED = /^(closed|resolved|ended|over|settled)\b/i;
const commands = (g) => g.mode !== "citizen";

/** Everything one finished turn kept, as one lower-case text to look for names in. */
const kept = (g, e) => low([e.summary, ...(e.events || []).map((x) => x.text), ...(e.news || []).map((n) => `${n.headline} ${n.text}`), e.advice?.text, ...(e.told || []).map((x) => x.text),
  ...(e.receipt || []).map((x) => x.text), ...(g.chats || []).flatMap((c) => c.messages.filter((m) => m.turn === e.turn).map((m) => m.text))].join("\n"));
const named = (text, name) => { const n = low(name), last = n.split(" ").pop(); return text.includes(n) || (last.length >= 4 && new RegExp(`(^|[^\\p{L}])${last.replace(/[^\p{L}\p{N}' -]/gu, ".")}([^\\p{L}]|$)`, "u").test(text)); };

/** Those who are never trimmed, in order: the council, the people of the player's chats (newest first), the pinned. */
function fixed(g) {
  const out = [], add = (name, text, pin) => { if (name && !out.some((p) => same(p.name, name))) out.push({ name, text: clip(text, PEOPLE.line), pin }); };
  for (const [seat, m] of Object.entries(g.council?.seats || {})) if (m) add(m.name, `${m.name} (${seat}, ${commands(g) ? "the player's council" : "the player's circle"}): ${m.traits}; wants ${m.wants}`);
  for (const c of (g.chats || []).slice().reverse()) if (c.person) add(c.person.split(",")[0].trim(), `${c.person} (the player talks with them)`);
  for (const p of g.people || []) if (p.pin) add(p.name, line(p), true);
  return out.slice(0, PEOPLE.sent);
}
const line = (p) => `${p.name}${p.role ? `, ${p.role}` : ""}${p.country ? ` (${p.country})` : ""}${p.line ? `: ${p.line}` : ""}`;

/**
 * The people a prompt carries, as lines: at most twelve. With rest false, only those never trimmed. A number leaves out
 * that many of the others, the longest unseen first, so a prompt gives them up one at a time.
 */
export function peopleLines(g, rest = true) {
  const out = fixed(g), fixedN = out.length;
  if (rest !== false) for (const p of (g.people || []).filter((x) => !x.pin).sort((a, b) => b.seen - a.seen)) if (out.length < PEOPLE.sent && !out.some((x) => same(x.name, p.name))) out.push({ name: p.name, text: clip(line(p), PEOPLE.line) });
  const drop = rest === true || rest === false ? 0 : Math.max(0, Math.floor(Number(rest) || 0));
  return out.slice(0, Math.max(fixedN, out.length - drop)).map((p) => `- ${p.text}`);
}

/** Pin or unpin someone the game holds. Returns "" when done, or why not, in plain words. */
export function pin(g, name, on = true) {
  const p = (g.people || []).find((x) => same(x.name, name));
  if (!p) return "Nobody of that name is remembered.";
  if (on && !p.pin && fixed(g).length >= PEOPLE.sent) return `Twelve people are sent each turn, and your council, your chats and your pins already fill them. Unpin someone first.`;
  p.pin = !!on;
  return "";
}

const gone = (p) => GONE.includes(p?.status);
/** Mark someone the record holds as invented by the rules (a governor from a card, an authored ruler), so they may die by rule. */
export function markMade(g, name) { const p = (g.people || []).find((x) => same(x.name, name)); if (p) p.made = true; return !!p; }
/** The dead and retired the game remembers: those still held, then the tombstones. */
export const goneOf = (g) => [...(g.people || []).filter(gone), ...(g.tombs || [])];
/** Whether a name is of someone dead or retired: a PERSON line cannot change them. */
export const isGone = (g, name) => goneOf(g).some((p) => same(p.name, name));
/** Past forty held, the one mentioned longest ago and not pinned leaves the list; the dead and retired become tombstones. */
export function trimPeople(g) {
  g.people ||= [];
  while (g.people.length > PEOPLE.held) {
    const loose = g.people.filter((p) => !p.pin).sort((a, b) => a.seen - b.seen)[0];
    if (!loose) break;
    forget(g, loose);
  }
}
/** Take someone off the list (by rule, or the player's Forget): the dead and retired stay as tombstones. */
export function forget(g, p) {
  g.people = (g.people || []).filter((x) => x !== p);
  if (gone(p) && !(g.tombs || []).some((t) => same(t.name, p.name))) g.tombs = [...(g.tombs || []), { name: p.name, status: p.status, role: p.role || "", country: p.country || "", line: p.line || "" }].slice(-TOMBS);
}

// ---- lives beyond the council (plan 2.3, ruling 183 (4)) ----
/** [age from, die in 100, retire in 100], once a year: the council's own odds (lives.js), for everyone the record holds. */
export const BEYOND = { odds: [[80, 20, 40], [72, 10, 30], [65, 4, 12], [55, 2, 3], [0, 1, 0]], retire: 70, years: 10 };
/**
 * Lives beyond the council, by the record (story rules 13; turn.js calls it). For each new calendar year a turn passes
 * into, from its first day `from` to its last `to` (ten at most), each living person the record holds who is not on
 * the council ages, and may die or retire by the council's odds and its draw (the seed, the name and the year). Only an
 * invented person may die: one the rules made (made: true), or anyone at all in an invented world (g.world) or a fan world (ruling 188 (6)). Anyone else
 * may be a real person, and is never killed by rule: where the draw would end their life, they leave office (decision 6).
 * hash(key) is the game's seeded hash (line.js hash32 with the seed). An age is dealt once, as the council's is (34 to
 * 67 when first seen, kept as born), and the draw is hash(key) % 100 + 1. The record's own status is written, so the
 * checks know them as dead or retired at once. Returns receipt lines, each with a fact for the chronicle.
 */
export function livesBeyond(g, from, to, hash) {
  const out = [], y0 = Number(String(from).slice(0, 4)), y1 = Number(String(to).slice(0, 4));
  if (!(y1 > y0)) return out;
  const council = new Set(Object.values(g.council?.seats || {}).filter(Boolean).map((m) => low(m.name)));
  for (let y = y0 + 1; y <= Math.min(y1, y0 + BEYOND.years); y++) {
    for (const p of (g.people || []).slice().sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      if (gone(p) || council.has(low(p.name))) continue;
      if (!Number.isInteger(p.born)) p.born = y0 - (34 + (hash(`age:${p.name}`) % 34));
      const age = y - p.born, [, die, retire] = BEYOND.odds.find(([at]) => age >= at), roll = (hash(`life:${p.name}:${y}`) % 100) + 1;
      const invented = p.made === true || !!g.world || isFan(g), role = p.role || "figure of the story", where = p.country || g.player;
      if (roll <= die && invented) {
        Object.assign(p, { status: "dead", role: clip(`the late ${role}`, 40), line: `died in ${y}, aged ${age}`, seen: g.turn });
        out.push({ ok: true, country: where, text: `${p.name}, ${role}: dies, aged ${age}`, fact: ["died", p.name, role] });
      } else if (roll <= die || (age >= BEYOND.retire && roll <= die + retire)) {
        Object.assign(p, { status: "retired", role: clip(`former ${role}`, 40), line: `retired in ${y}, aged ${age}`, seen: g.turn });
        out.push({ ok: true, country: where, text: `${p.name}, ${role}: ${invented ? "retires" : "leaves office"}, aged ${age}`, fact: ["retired", p.name, role] });
      }
    }
  }
  return out;
}

// the words beside a dead or retired name that make the line one of memory, not of deeds (ruling 172, check 2)
const MEMORY = /\b(late|died|dies|dead|death|funeral|memory|memorial|grave|former|formerly|retired|retirement|mourn\w*|buried|burial|obituar\w*|posthumous\w*|remembered|in memoriam)\b/i;
const MEMORY_WORD = new RegExp(`^(?:${MEMORY.source})$`, "i"); // one word of memory
/**
 * Why a line names a dead or retired person as acting or speaking, or "" when it does not. A full name always counts;
 * a surname alone counts only when no living person the game holds (or sits on the council) shares it. The line is
 * read clause by clause (plan 2.3): a clause that names them passes only with a word of memory in that same clause,
 * and not even then when the name is the subject of an acting verb (said, signed, ordered...) with no word of memory
 * between.
 */
export function deadIn(g, text) {
  const dead = goneOf(g);
  if (!dead.length) return "";
  const living = [...(g.people || []).filter((p) => !gone(p)).map((p) => p.name), ...Object.values(g.council?.seats || {}).filter(Boolean).map((m) => m.name)];
  const lastOf = (n) => low(n).split(" ").pop(), clauses = clausesOf(text).map(low), memory = (w) => MEMORY_WORD.test(w);
  for (const p of dead) {
    const shared = living.some((n) => !same(n, p.name) && lastOf(n) === lastOf(p.name));
    const hits = (t) => t.includes(low(p.name)) || (!shared && named(t, p.name));
    // a clause with no word of memory passes only when it names them as what they left (a possessive, "of"), not as a subject
    const objectOnly = (t) => (t.includes(low(p.name)) ? onlyObject(t, p.name) : onlyObject(t, lastOf(p.name)));
    const acting = clauses.some((t) => hits(t) && ((!MEMORY.test(t) && !objectOnly(t)) || actsIn(t, p.name, memory) || (!shared && lastOf(p.name).length >= 4 && actsIn(t, lastOf(p.name), memory))));
    if (!acting) continue;
    const when = String(p.line || "").match(/\b(died|retired) in (\d{4})/);
    return `it names ${p.name}, who ${p.status === "dead" ? "has died" : "has retired"}${when ? ` (${when[1]} in ${when[2]})` : ""}`;
  }
  return "";
}

/**
 * After a turn: mark who was mentioned, and take in up to two people the reply named (new, or new word on someone
 * held). entry is the turn's log entry; named is the reply's PERSON lines as read: [{name, role, country, line}].
 */
export function notePeople(g, entry, reply = []) {
  const text = kept(g, entry), list = (g.people ||= []);
  for (const p of list) if (named(text, p.name)) p.seen = entry.turn;
  for (const n of reply.slice(0, PEOPLE.reply)) {
    if (isGone(g, n.name)) continue; // rules 11: nothing an AI writes changes the dead or retired
    const old = list.find((p) => same(p.name, n.name));
    if (old) Object.assign(old, { role: n.role || old.role, country: n.country || old.country, line: n.line || old.line, seen: entry.turn });
    else list.push({ name: n.name, role: n.role, country: n.country, line: n.line, first: entry.turn, seen: entry.turn });
  }
  trimPeople(g);
}

/**
 * After a turn: open, move or close threads from the reply's THREAD lines ([{title, state}]), mark those the turn
 * mentioned, and close by rule what has lain untouched for twelve turns or no longer fits in six.
 * Returns receipt lines; each closing carries a fact for the chronicle.
 */
export function noteThreads(g, entry, reply = []) {
  const text = kept(g, entry), lines = [], t = entry.turn;
  let list = (g.threads ||= []);
  const shut = (th, why) => { list = list.filter((x) => x !== th); lines.push({ ok: true, text: `The thread "${th.title}" closes${why}`, fact: ["thread", th.title] }); };
  for (const th of list) if (text.includes(low(th.title))) th.t = t;
  for (const n of reply.slice(0, THREADS.reply)) {
    const old = list.find((x) => same(x.title, n.title));
    if (CLOSED.test(n.state)) { if (old) shut(old, `: ${n.state}`); continue; }
    if (old) Object.assign(old, { state: n.state, t });
    else list.push({ title: n.title, state: n.state, t0: t, t });
  }
  for (const th of list.slice()) if (t - th.t >= THREADS.rest) shut(th, " by rule: nothing touched it for twelve turns");
  while (list.length > THREADS.open) shut(list.slice().sort((a, b) => a.t - b.t)[0], " by rule: only six threads stay open, and it was the one longest untouched");
  g.threads = list;
  return lines;
}

/** Open threads as prompt lines, the most recently touched first: at most six, or `most`. */
export const threadLines = (g, most = THREADS.open) => (g.threads || []).slice().sort((a, b) => b.t - a.t).slice(0, Math.min(THREADS.open, most)).map((th) => `- ${th.title}: ${th.state} (open since turn ${th.t0})`);

// a status from a save; a game saved under rules 10 or before told it only in the role, which is read once here
const statusOf = (p) => { const st = GONE.includes(p.status) ? p.status : /^the late /i.test(p.role || "") ? "dead" : /^former /i.test(p.role || "") ? "retired" : ""; return st ? { status: st } : {}; };

/** People and threads from a save: only well-formed ones, clipped. known(code) answers for the map. */
export function keepMemory(s, known) {
  const str = (v, n) => clip(typeof v === "string" ? v : "", n), int = (v) => (Number.isInteger(v) && v > 0 ? v : 1), list = (v) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === "object");
  return {
    people: list(s.people).filter((p) => str(p.name, 60)).slice(-PEOPLE.held).map((p) => ({ name: str(p.name, 60), role: str(p.role, 40), country: known(p.country) ? p.country : "", line: str(p.line, 100), first: int(p.first), seen: int(p.seen), ...(p.pin ? { pin: true } : {}), ...(p.made === true ? { made: true } : {}), ...(Number.isInteger(p.born) && p.born > -5000 && p.born < 5000 ? { born: p.born } : {}), ...statusOf(p) })),
    // tombstones only when the save has the field, so a save without them reads back as it was
    ...(s.tombs !== undefined ? { tombs: list(s.tombs).filter((p) => str(p.name, 60) && GONE.includes(p.status)).slice(-TOMBS).map((p) => ({ name: str(p.name, 60), status: p.status, role: str(p.role, 40), country: known(p.country) ? p.country : "", line: str(p.line, 100) })) } : {}),
    threads: list(s.threads).filter((x) => str(x.title, 60)).slice(-THREADS.open).map((x) => ({ title: str(x.title, 60), state: str(x.state, 100), t0: int(x.t0), t: int(x.t) })),
  };
}
