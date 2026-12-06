// SPDX-License-Identifier: AGPL-3.0-or-later
// Relations, and the answer a country gives to a treaty. Rules only: whole numbers, no chance, no AI.
// Every pair of countries stands somewhere from -3 (hostile) to +3 (close). Only what countries do moves it:
//   war: -3 at once, for both sides and every ally who joins. Peace: up to -2.
//   a treaty signed: +1. A treaty ended: -2, and the one who ended it is known for it for two years.
//   a province handed over by agreement: +1. A pair rises at most one step a turn.
//   left alone, a bad relation eases one step a year, and a good one with no treaty cools one step in two years.
// A country asked for a treaty adds up a score and says it: twice the relation, +2 for a shared enemy, -3 when the
// asker is tied to its enemy, -3 when the asker fights its partner, -2 for a treaty the asker ended in the last two
// years, and for defence or alliance +1 for a much stronger asker or -1 for a much weaker one. Trade needs 0,
// defence 2, an alliance 4. The same sum answers the player and every other country.
// Rules version 6: a pledge has a price. For defence or alliance, -1 for every defence or alliance treaty the asker
// holds beyond the first.
// Story rules 12 (ruling 181.5): treaties cost more. A trade treaty needs relations of at least warm (1, not 0); it
// lifts them one step when signed and no longer holds them warm for good, so with only trade between them a pair cools
// as any pair does. Only a defence treaty or an alliance keeps a pair at warm or better. And a step up between treaties
// waits two years from the last one (the ink is still wet; a treaty the game began with is never new): the answer is
// no until then, whatever the sum, and it says so.

// story rules 14 (ruling 182.4): the side asked adds its temper's appetite for the treaty (tempers.js), named on the answer
import { temperPart } from "./tempers.js";
import { temperOf } from "./growth.js";

export const REL = ["hostile", "bitter", "cool", "neutral", "warm", "friendly", "close"];
export const NEED = { trade: 1, defence: 2, alliance: 4 };
/** A kind of treaty in words: "a trade treaty", "an alliance treaty". */
export const treatyName = (kind) => `${kind === "alliance" ? "an" : "a"} ${kind} treaty`;
const pair = (a, b) => [a, b].sort().join("|");
const clamp = (n) => Math.max(-3, Math.min(3, n));
const signed = (n) => (n > 0 ? `+${n}` : `${n}`);
const fighting = (g, c) => g.wars.filter((w) => w.pair.split("|").includes(c)).map((w) => w.pair.split("|").find((x) => x !== c));
const partners = (g, c) => g.treaties.filter((t) => t.pair.split("|").includes(c)).map((t) => t.pair.split("|").find((x) => x !== c));
/** How long a treaty must stand before the pair will hear of a stronger one, in months (12 before story rules 12). */
export const WAIT = 24;
/** Whether a pair is bound by a defence treaty or an alliance: only those keep it at warm or better. */
const pledged = (g, k) => g.treaties.some((t) => t.pair === k && t.kind !== "trade");
/** The defence and alliance treaties a country holds, leaving out the one with `but`: its pledges. */
export const pledges = (g, c, but = "") => g.treaties.filter((t) => t.kind !== "trade" && t.pair.split("|").includes(c) && !t.pair.split("|").includes(but)).length;
/** Whole months from one date to a later one, both YYYY-MM-DD. */
export function monthsApart(a, b) {
  const [y1, m1, d1] = a.split("-").map(Number), [y2, m2, d2] = b.split("-").map(Number);
  return Math.max(0, (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0));
}

/** Where two countries stand, -3 to 3. At war is always -3; a defence treaty or alliance is never below +1; unknown pairs are 0. */
export function relOf(g, a, b) {
  const k = pair(a, b);
  if (g.wars.some((w) => w.pair === k)) return -3;
  const n = g.rel?.[k]?.[0] || 0;
  return n < 1 && pledged(g, k) ? 1 : n;
}
export const relWord = (n) => REL[clamp(n) + 3];
const put = (g, a, b, n) => { g.rel ||= {}; if (clamp(n)) g.rel[pair(a, b)] = [clamp(n), g.date]; else delete g.rel[pair(a, b)]; };

/**
 * Move relations for one thing the rules let happen. fact: [kind, a, b] as the receipt records it.
 * rose: the pairs that have already risen this turn (a Set the caller keeps for the turn).
 */
export function relate(g, fact, rose) {
  const [kind, a, b] = fact, k = pair(a, b || a), now = b ? relOf(g, a, b) : 0;
  // a new treaty lifts what was stored (the treaty itself already reads as warm); a handover lifts where they stand
  const up = (from) => { if (!rose.has(k)) { rose.add(k); put(g, a, b, from + 1); } };
  if (kind === "war") put(g, a, b, -3);
  else if (kind === "peace") put(g, a, b, -2);
  else if (kind === "treaty") up(g.rel?.[k]?.[0] || 0);
  else if (kind === "gave") up(now);
  else if (kind === "broke") { put(g, a, b, now - 2); g.word = { ...(g.word || {}), [a]: g.date }; }
  else if (kind === "fell") for (const p of Object.keys(g.rel || {})) if (p.split("|").includes(a)) delete g.rel[p];
}

/**
 * The end of a turn, on its last day: relations left alone drift toward neutral, and offers to the player that are a
 * year old, or that no longer make sense, lapse. Returns receipt lines for what the player would notice.
 */
export function settleRelations(g, to, name) {
  const lines = [], me = g.player;
  for (const [k, [n, at]] of Object.entries(g.rel || {})) {
    const [a, b] = k.split("|"), months = monthsApart(at, to), bound = pledged(g, k);
    if (g.wars.some((w) => w.pair === k)) continue;
    const next = n < 0 && months >= 12 ? n + 1 : n > 0 && !bound && months >= 24 ? n - 1 : n;
    if (next === n) continue;
    if (next) g.rel[k] = [next, to]; else delete g.rel[k];
    if (a === me || b === me) lines.push({ ok: true, text: `${name(a === me ? b : a)}: with time, its relations with ${name(me)} ${next > n ? "ease" : "cool"} to ${relWord(next)} (${signed(next)})` });
  }
  lines.push(...warmRelations(g, to, name));
  const seen = new Set();
  g.offers = (g.offers || []).filter((o) => {
    const k = `${o.from}:${o.kind}`, war = g.wars.some((w) => w.pair === pair(o.from, me));
    if (seen.has(k) || monthsApart(o.date, to) >= 12 || (o.kind === "peace") !== war) return false;
    seen.add(k); return true;
  });
  for (const [c, at] of Object.entries(g.word || {})) if (monthsApart(at, to) >= 24) delete g.word[c];
  return lines;
}

// Story rules 12, amended (owner, 4 December 2026, "Warm + harder calls"): relations can warm without a treaty. A pair
// that has held a pact of non-aggression for two years, or that fights the same enemy, rises one step toward warm, at
// most one step a year, and the receipt says why. Nothing else in a quiet world lifts a pair to the warm a trade treaty
// needs.
export const WARM = { pact: 24, every: 12 };
/** The end of a turn: pairs held together by a long pact or a shared enemy warm a step. Returns receipt lines. */
export function warmRelations(g, to, name) {
  const lines = [], why = new Map(), rose = (k, reason) => { if (!why.has(k)) why.set(k, reason); };
  for (const p of g.pacts || []) if (p.kind === "peace" && p.since && monthsApart(p.since, to) >= WARM.pact) rose(pair(p.a, p.b), `their pact of non-aggression has held for ${Math.floor(monthsApart(p.since, to) / 12)} years`);
  const foes = new Map();
  for (const w of g.wars) { const [a, b] = w.pair.split("|"); foes.set(a, [...(foes.get(a) || []), b]); foes.set(b, [...(foes.get(b) || []), a]); }
  const at = [...foes.keys()].sort();
  for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
    const shared = foes.get(at[i]).filter((e) => foes.get(at[j]).includes(e)).sort()[0];
    if (shared) rose(pair(at[i], at[j]), `both are at war with ${name(shared)}`);
  }
  for (const [k, reason] of [...why].sort(([x], [y]) => (x < y ? -1 : 1))) {
    const [a, b] = k.split("|"), n = relOf(g, a, b), last = g.warmed?.[k];
    if (n >= 1 || g.wars.some((w) => w.pair === k) || (last && monthsApart(last, to) < WARM.every)) continue;
    g.rel = { ...(g.rel || {}) };
    if (n + 1) g.rel[k] = [n + 1, to]; else delete g.rel[k];
    g.warmed = { ...(g.warmed || {}), [k]: to };
    lines.push({ ok: true, text: `${name(a)} and ${name(b)}: ${reason}, so their relations warm to ${relWord(n + 1)} (${signed(n + 1)})`, warm: [a, b] });
  }
  for (const [k, d] of Object.entries(g.warmed || {})) if (monthsApart(d, to) >= WARM.every) delete g.warmed[k];
  return lines;
}

/**
 * Whether `to` would sign a treaty of this kind with `from`, and why, before it is asked or after.
 * might(code) gives a country's might. Returns {ok, score, need, parts: [[label, value]], why}.
 */
export function treatyAnswer(g, from, to, kind, might) {
  const rel = relOf(g, from, to), need = NEED[kind] ?? 0, parts = [[`relations ${relWord(rel)}`, 2 * rel]];
  const foes = fighting(g, to), mine = fighting(g, from), gap = might(from) - might(to);
  if (mine.some((c) => foes.includes(c))) parts.push(["a shared enemy", 2]);
  const tied = partners(g, from).find((c) => foes.includes(c)), fought = partners(g, to).find((c) => c !== from && mine.includes(c));
  if (tied) parts.push([`a treaty with its enemy ${tied}`, -3]);
  if (fought) parts.push([`a war with its partner ${fought}`, -3]);
  if (g.word?.[from]) parts.push([`a treaty ended in ${g.word[from].slice(0, 4)}`, -2]);
  if (kind !== "trade" && gap >= 2) parts.push(["a much stronger partner", 1]);
  if (kind !== "trade" && gap <= -4) parts.push(["a much weaker partner", -1]);
  // rules version 6: an asker pledged to many
  const given = pledges(g, from, to);
  if (kind !== "trade" && given >= 2) parts.push([`${given} pledges already given`, 1 - given]);
  const mood = temperPart(temperOf(g, to), kind); // story rules 14: the side asked, by its temper's appetite for this treaty
  if (mood) parts.push(mood);
  const score = parts.reduce((s, [, n]) => s + n, 0), wait = waitUntil(g, from, to, kind);
  return { ok: score >= need && !wait, score, need, parts, ...(wait ? { wait } : {}), why: `${parts.map(([l, n]) => `${l} ${signed(n)}`).join(", ")}: ${score}, needing ${need}${wait ? `; and a step up waits two years from their last treaty, until ${wait}` : ""}` };
}

/** Story rules 12: the day a pair may step up from its last treaty, or "" when it need not wait. */
export function waitUntil(g, from, to, kind) {
  const last = g.treaties.find((t) => t.pair === pair(from, to));
  if (!last || !last.since || last.old || last.kind === kind || monthsApart(last.since, g.date) >= WAIT) return "";
  const [y, m, d] = last.since.split("-").map(Number);
  return `${String(y + WAIT / 12).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Lines for the prompt: where the player's country stands with others, the strongest feelings first, at most twelve. */
export function relationLines(g) {
  const me = g.player, seen = new Map();
  for (const k of [...Object.keys(g.rel || {}), ...g.wars.map((w) => w.pair), ...g.treaties.map((t) => t.pair)]) {
    const other = k.split("|").includes(me) && k.split("|").find((c) => c !== me);
    if (other && relOf(g, me, other)) seen.set(other, relOf(g, me, other));
  }
  const list = [...seen].sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]) || (x[0] < y[0] ? -1 : 1)).slice(0, 12);
  return [`- Relations with the player's country, from -3 hostile to +3 close (others are neutral): ${list.map(([c, n]) => `${c} ${relWord(n)} ${signed(n)}`).join(", ") || "all neutral"}`];
}
