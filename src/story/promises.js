// SPDX-License-Identifier: AGPL-3.0-or-later
// Promises (story rules 11, ruling 178: the Capo pilot of the story record, ruling 172). Kept by the rules, never by
// an AI call. A promise is made by the rules or by the player's own answer, and only the rules settle it, by one
// fixed test for each kind, so every promise can be judged:
//   not-attack  a pact of non-aggression (pacts.js), between the two, for its five years. Kept when it runs out;
//               broken when the two go to war; lapsed when one of them no longer holds land.
//   pay         a yearly tribute (pacts.js), from the payer to the receiver, for its years (ten for a demand, five
//               when set at a peace: story rules 15 reads the pact's own years, pacts.js yearsOf). Kept when it runs
//               out; broken when the payer stops (or war ends it); lapsed when one of them no longer holds land.
//   end-war     the player's answer "Promise an end within the year" on the war-weariness card. On the due day,
//               kept when no war stands between the player and that foe, broken when one does.
//   hold-review the player's answer "Promise a review" on the police-pay card. Kept when the police get their raise
//               on that card before the due day; broken when the day comes and they have not.
// Each promise has an id minted once and never reused, a source, the day it was made and the day it falls due. A
// promise is settled, never edited; a settled one is kept for sixty turns, then forgotten. The reply check below
// leaves out a narrator's line that tells of war between two countries bound by an open pact when no move in the
// same reply proposes it (turn.js lists it under Left out).
// plan 2.3: the shared reader, clause by clause
import { clausesOf } from "./recordcheck.js";
import { monthsApart } from "./relations.js";
import { addMonths } from "./crisis.js";
import { pactOf, yearsOf } from "./pacts.js";

export const PROMISE = { kept: 60, pact: 60, tribute: 120, card: 12 };
export const KINDS = ["not-attack", "pay", "end-war", "hold-review"];
export const STATUS = ["open", "kept", "broken", "lapsed"];
// answers on cards that carry a promise: card id and choice -> the kind made
const TAGGED = { "weary:0": "end-war", "police:2": "hold-review" };
// an answer that carries out a promise of that kind made on the same card
const FIRES = { "police:0": "hold-review" };
const pairOf = (a, b) => [a, b].sort().join("|");
const keyOf = (p) => `${p.kind}|${p.a}|${p.b}|${p.since}`;
const atWar = (g, a, b) => (g.wars || []).some((w) => w.pair === pairOf(a, b));

function mint(g, p) {
  g.promiseN = (g.promiseN || 0) + 1;
  const v = { id: `p${g.promiseN}`, status: "open", ...p };
  (g.promises ||= []).push(v);
  return v;
}

/** A promise in words, from the player's side when it is theirs: "Peru and Chile: not to attack each other, until 2031-05-01". */
export function promiseWords(p, name = (c) => c) {
  const until = p.status === "open" ? `, due ${p.due}` : `, ${p.status}${p.end ? ` on ${p.end}` : ""}`;
  if (p.kind === "not-attack") return `${name(p.from)} and ${name(p.to)}: not to attack each other (a pact made ${p.since})${until}`;
  if (p.kind === "pay") return `${name(p.from)} to ${name(p.to)}: a yearly tribute (agreed ${p.since})${until}`;
  if (p.kind === "end-war") return `${name(p.from)} to its people: an end to the war with ${name(p.terms)} within the year (promised ${p.since})${until}`;
  return `${name(p.from)} to its police: a review of their pay (promised ${p.since})${until}`;
}

/**
 * The end of a turn, on its last day `to`, after pacts and cards are settled: promises are recorded from the pacts
 * that stand and from cards answered this turn, and those that fall due or lose their pact are settled by rule.
 * receipt: the turn's lines so far. Returns receipt lines for the player's own promises that were settled.
 */
export function settlePromises(g, receipt, to, geo) {
  const me = g.player, out = [], list = (g.promises ||= []), name = geo.name;
  const settle = (p, status) => {
    p.status = status; p.end = to; p.t = g.turn;
    if (p.from === me || p.to === me) out.push({ ok: status !== "broken", country: me, text: `A promise ${status}: ${promiseWords({ ...p, status: "open", due: p.due }, name).replace(/, due .*$/, "")}`, promise: [p.id, status] });
  };
  const gone = (c) => !geo.known(c) || !geo.holds(c);
  // promises from pacts: settled when their pact is gone, by how it went
  const pacts = new Set((g.pacts || []).map((p) => keyOf(p)));
  for (const p of list.filter((x) => x.status === "open" && x.key)) {
    if (pacts.has(p.key)) continue;
    const months = monthsApart(p.since, to), full = p.kind === "not-attack" ? PROMISE.pact : monthsApart(p.since, p.due) || PROMISE.tribute; // story rules 15: to its own due day
    settle(p, months >= full ? "kept" : gone(p.from) || gone(p.to) ? "lapsed" : p.kind === "not-attack" && !atWar(g, p.from, p.to) ? "lapsed" : "broken");
  }
  for (const c of g.pacts || []) {
    const key = keyOf(c);
    if (list.some((x) => x.key === key)) continue;
    if (c.kind === "peace") mint(g, { kind: "not-attack", from: c.a, to: c.b, since: c.since, due: addMonths(c.since, PROMISE.pact), source: "pact", key });
    else mint(g, { kind: "pay", from: c.b, to: c.a, since: c.since, due: addMonths(c.since, yearsOf(c) * 12), source: "tribute", key });
  }
  // answers on cards this turn: one may carry out a promise, one may make one
  for (const r of receipt) {
    const e = r.event;
    if (!e || e.how !== "done") continue;
    const fires = FIRES[`${e.id}:${e.k}`];
    if (fires) for (const p of list.filter((x) => x.status === "open" && x.kind === fires && x.from === me)) settle(p, "kept");
    const kind = TAGGED[`${e.id}:${e.k}`];
    if (kind && (kind !== "end-war" || e.x?.foe)) mint(g, { kind, from: me, to: me, ...(kind === "end-war" ? { terms: e.x.foe } : {}), since: to, due: addMonths(to, PROMISE.card), source: "card" });
  }
  // the due day: one test for each kind
  for (const p of list.filter((x) => x.status === "open" && !x.key && x.due <= to)) {
    if (p.kind === "end-war") settle(p, atWar(g, p.from, p.terms) ? "broken" : "kept");
    else if (p.kind === "hold-review") settle(p, "broken");
  }
  g.promises = list.filter((p) => p.status === "open" || g.turn - (p.t || 0) < PROMISE.kept);
  return out;
}

/** Lines for the prompt's FACTS: the open promises the player's country made or is owed, at most six. */
export function promiseLines(g, geo) {
  const me = g.player, mine = (g.promises || []).filter((p) => p.status === "open" && (p.from === me || p.to === me) && p.source === "card").slice(0, 6);
  return mine.length ? [`- Promises the player's country made, kept by the rules, which settle them on the day they fall due: ${mine.map((p) => promiseWords(p, geo.name)).join("; ")}`] : [];
}

// ---- the check of a reply (ruling 178): war told between pact partners, with no move proposing it ----
const WAR = /\b(wars?|invad\w*|invasion|attack\w*|offensive|bombard\w*|shell(?:s|ed|ing)?|hostilities|fighting|declares? war|marche[sd] (?:on|into)|cross(?:es|ed)? (?:the border|into)|(?:break|breaks|broke|broken|breach\w*|tears? up|tore up|torn up|repudiat\w*)\b[^.!?]{0,40}\b(?:pact|promise|pledge|non-aggression))\b/i;
// plan 2.3: a softening word clears a war line only in a clause that names both partners; "peace" alone clears nothing
const NOT = /\b(not|no|never|nor|neither|without|reaffirm\w*|avoid\w*|avert\w*|fear\w*|rumou?r\w*|den(?:y|ies|ied)|refus\w*|rul\w* out|instead|rather than|would|could|might|threat\w*|warn\w*|talk of)\b|n't\b/i;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Whether a sentence names a country: its code, or its name at the start of a word (so "Chilean" names Chile). */
function names(s, c, nameOf) {
  if (new RegExp(`\\b${esc(c)}\\b`).test(s)) return true;
  const n = nameOf ? String(nameOf(c) || "") : "";
  if (n.length < 3 || n === c) return false;
  return new RegExp(`(^|[^\\p{L}])${esc(n.toLowerCase())}${n.length >= 4 ? "" : "(?![\\p{L}])"}`, "u").test(s.toLowerCase());
}
const holderOf = (g, id) => (g.owners || {})[id] || String(id).split("-")[0];

/**
 * Why a narrator's line contradicts an open pact of non-aggression, or "" when it does not. text is the line, at the
 * country an EVENT line is placed in ("" for a SUMMARY), moves the reply's MOVE lines as read, nameOf(code) a name.
 * A sentence names both partners and a word of war, and no WAR or ATTACK move between the two is in the reply. A word
 * that makes it a fear, a threat or a denial clears it only in a clause that names both partners (plan 2.3). A sentence that also names a third country one of them is at
 * war with is about that war, and passes.
 */
export function pactWar(g, text, at, moves = [], nameOf = null) {
  const open = (g.promises || []).filter((p) => p.status === "open" && p.kind === "not-attack" && pactOf(g, p.from, p.to));
  if (!open.length) return "";
  const proposed = (a, b) => moves.some((m) => m.country === a && ((m.verb === "WAR" && m.target === b) || (m.verb === "ATTACK" && holderOf(g, m.target) === b)));
  for (const s of String(text || "").split(/(?<=[.!?;])\s+/)) {
    if (!WAR.test(s)) continue;
    for (const p of open) {
      const [a, b] = [p.from, p.to], both = (t) => (at === a || names(t, a, nameOf)) && (at === b || names(t, b, nameOf));
      if (!both(s) || proposed(a, b) || proposed(b, a)) continue;
      if (clausesOf(s).some((c) => NOT.test(c) && both(c))) continue;
      const third = (g.wars || []).map((w) => w.pair.split("|")).filter((w) => w.includes(a) || w.includes(b)).flat().filter((c) => c !== a && c !== b);
      if (third.some((c) => names(s, c, nameOf))) continue;
      const nm = (c) => (nameOf && nameOf(c)) || c;
      return `it tells of war between ${nm(a)} and ${nm(b)}, who are bound by a pact of non-aggression, and no move proposes it`;
    }
  }
  return "";
}

/** Promises from a save: well-formed ones only; an older save has none, and the next turn records its pacts. */
export function keepPromises(s, known) {
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const ok = (p) => p && typeof p === "object" && /^p\d{1,7}$/.test(p.id) && KINDS.includes(p.kind) && STATUS.includes(p.status) && known(p.from) && known(p.to) && DATE.test(p.since || "") && DATE.test(p.due || "") && (p.kind !== "end-war" || known(p.terms));
  const promises = (Array.isArray(s.promises) ? s.promises : []).filter(ok).slice(-200).map((p) => ({ id: p.id, status: p.status, kind: p.kind, from: p.from, to: p.to, ...(p.terms ? { terms: p.terms } : {}), since: p.since, due: p.due, source: ["pact", "tribute", "card"].includes(p.source) ? p.source : "card",
    ...(typeof p.key === "string" ? { key: p.key.slice(0, 60) } : {}), ...(DATE.test(p.end || "") ? { end: p.end } : {}), ...(Number.isInteger(p.t) ? { t: p.t } : {}) }));
  const n = Math.max(Number.isInteger(s.promiseN) ? s.promiseN : 0, ...promises.map((p) => Number(p.id.slice(1))));
  // each field only when the save has it, so a save from before promises reads back as it was
  return { ...(s.promises !== undefined ? { promises } : {}), ...(s.promiseN !== undefined || n ? { promiseN: n } : {}) };
}
