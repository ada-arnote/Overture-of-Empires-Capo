// SPDX-License-Identifier: AGPL-3.0-or-later
// Allies who answer a call (story rules 12, ruling 181; plan capo-improve.md 1.1). Rules only: whole numbers, no AI.
// A country at war may call a defence or alliance partner to join it in one named war. The partner adds up a score
// and says it, as it does for a treaty:
//   relations, 2 a step; +3 when the enemy holds land the caller began the game with; +2 when the caller was the one
//   declared on; -2 when the caller declared the war and the treaty is only for defence (an alliance asks no such
//   question); -1 for each war the partner already fights; -2 for a pact of non-aggression with the enemy; -1 when its
//   treasury is strained or empty; +1 when it is at least 2 stronger than the enemy, -2 when the enemy is the stronger
//   (tuned in the harness so a defender with two partners is joined 60 to 85 times in 100); -3 when it cannot reach the enemy
//   at all (no land or narrow sea between them, and no fleet to cross open sea). An alliance needs 3, a defence treaty 4.
// It cannot be asked at all when it is already in that war, is bound to the enemy by a treaty, or has a truce with it.
// When a country is declared on, it calls every partner free to come, at once. A partner is asked again, uncalled,
// when the first of the caller's starting provinces falls in the war. Otherwise a country calls by order (the CALL
// move, the player's or the AI's) or, with no AI, by rule when the answer would be yes (rivals.js).
// A yes joins the war. A no costs the refuser, as it costs the player: the treaty is cut back one rung (alliance to
// defence, defence to trade) and the caller holds a cause against it. The same partner is not called against the same
// enemy again for two years, but for the one call when the caller's first province falls.
// One step only: a war joined by a call is the joiner's own, and nobody is called into it. A partner's partners are
// never drawn in. The player's country is never bound without the player (ruling 154): a call to it is a call to arms
// the player answers (pressure.js).
import { relOf, relWord } from "./relations.js";
import { gaugeOf, setCause } from "./state.js";
import { strengthOf, truceUntil } from "./war.js";
// story rules 14 (ruling 182.4): a temper answers a call +1 (Guardian) or -1 (Merchant, Opportunist, Isolationist)
import { temperPart } from "./tempers.js";
import { temperOf } from "./growth.js";

export const CALL = { alliance: 3, defence: 4, rel: 2, home: 3, struck: 2, struck2: -2, busy: -1, pact: -2, poor: -1, edge: 2, strong: 1, weak: -2, far: -3, again: 24 };
const DOWN = { alliance: "defence", defence: "trade" };
const pairOf = (a, b) => [a, b].sort().join("|");
const signed = (n) => (n > 0 ? `+${n}` : `${n}`);
const other = (p, c) => p.split("|").find((x) => x !== c);
const warOf = (g, a, b) => g.wars.find((w) => w.pair === pairOf(a, b));
const treatyOf = (g, a, b) => g.treaties.find((t) => t.pair === pairOf(a, b));
const pactOf = (g, a, b) => (g.pacts || []).find((p) => p.kind === "peace" && pairOf(p.a, p.b) === pairOf(a, b));
const foesOf = (g, c) => g.wars.filter((w) => w.pair.split("|").includes(c)).map((w) => other(w.pair, c));
const monthsApart = (a, b) => { const [y1, m1, d1] = a.split("-").map(Number), [y2, m2, d2] = b.split("-").map(Number); return Math.max(0, (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0)); };

/** The country a province began the game with. */
export const startOwner = (g, geo, id) => g.start?.[id] || g.base?.[id] || geo.place(id)?.country;
/**
 * Whether a partner `c` could reach `foe` in a war it joined at a call: land or a narrow sea between them. Story rules 15,
 * after the beta-3 cold review (Capo 4): a war joined at a call crosses no open sea (worldrules.js reach), so a fleet no
 * longer counts here.
 */
export function canReach(g, geo, c, foe) {
  for (const id of geo.all || []) {
    if (stands(g, geo, id) !== foe) continue;
    if ([...geo.neighbours(id), ...(geo.across?.(id) || [])].some((n) => stands(g, geo, n) === c)) return true;
  }
  return false;
}
/** Who stands in a province (story rules 13): its holder in war, or its owner. As fronts.js holderOf. */
const stands = (g, geo, id) => g.held?.[id]?.by || geo.owner(id);
/** Whether `foe` holds land `c` began the game with: the name of one such province, or "". Held in war counts (story rules 13). */
function heldFrom(g, geo, c, foe) {
  for (const [id, h] of Object.entries(g.held || {}).sort(([a], [b]) => (a < b ? -1 : 1))) if (h.by === foe && startOwner(g, geo, id) === c) return geo.place(id)?.name || id;
  for (const [id, o] of Object.entries(g.owners || {})) if (o === foe && startOwner(g, geo, id) === c) return geo.place(id)?.name || id;
  return "";
}

/**
 * What `partner` would answer if `caller` called it into its war with `enemy` today, and why, before it is asked or
 * after. by: who declared the war (read from the war when there is one; give it for a war not yet declared).
 * Returns {no} when it cannot be asked at all, else {ok, score, need, kind, parts, why}.
 */
export function callAnswer(g, geo, caller, partner, enemy, { by } = {}) {
  const t = treatyOf(g, caller, partner), name = geo.name;
  if (!t || t.kind === "trade") return { no: `${name(partner)} has no defence treaty or alliance with ${name(caller)}` };
  if (partner === enemy || caller === enemy) return { no: "that is not a war between two others" };
  if (warOf(g, partner, enemy)) return { no: `${name(partner)} is already at war with ${name(enemy)}` };
  if (treatyOf(g, partner, enemy)) return { no: `${name(partner)} is bound by treaty to ${name(enemy)} as well` };
  if (truceUntil(g, partner, enemy)) return { no: `a truce holds between ${name(partner)} and ${name(enemy)} until ${truceUntil(g, partner, enemy)}` };
  if (!geo.holds(partner)) return { no: `${name(partner)} holds no land` };
  const w = warOf(g, caller, enemy), declared = by || w?.by || "", rel = relOf(g, partner, caller), parts = [[`relations ${relWord(rel)}`, CALL.rel * rel]];
  const held = heldFrom(g, geo, caller, enemy);
  if (held) parts.push([`${name(enemy)} holds ${held}, ${name(caller)}'s own`, CALL.home]);
  if (declared === enemy) parts.push([`${name(caller)} was declared on`, CALL.struck]);
  if (declared === caller && t.kind === "defence") parts.push([`${name(caller)} declared the war, and a defence treaty does not cover that`, CALL.struck2]);
  const busy = foesOf(g, partner).filter((x) => x !== enemy).length;
  if (busy) parts.push([`${busy} war${busy > 1 ? "s" : ""} of its own`, CALL.busy * busy]);
  if (pactOf(g, partner, enemy)) parts.push([`a pact with ${name(enemy)}`, CALL.pact]);
  if (gaugeOf(g, partner, "t") <= 1) parts.push(["its treasury strained", CALL.poor]);
  const gap = strengthOf(g, geo, partner) - strengthOf(g, geo, enemy);
  if (gap >= CALL.edge) parts.push([`at least ${CALL.edge} stronger than ${name(enemy)}`, CALL.strong]);
  if (gap < 0 && CALL.weak) parts.push([`${name(enemy)} is the stronger`, CALL.weak]);
  if (!canReach(g, geo, partner, enemy)) parts.push([`no way to reach ${name(enemy)}`, CALL.far]);
  const mood = temperPart(temperOf(g, partner), "call");
  if (mood) parts.push(mood);
  const score = parts.reduce((s, [, n]) => s + n, 0), need = CALL[t.kind], ok = score >= need;
  // the one reason a card can show, for a no: the treaty that does not cover the war first, then the worst part
  const worst = parts.filter(([, n]) => n < 0).sort((x, y) => x[1] - y[1])[0];
  const reason = ok ? "" : declared === caller && t.kind === "defence" ? "declared" : worst?.[0].startsWith("no way") ? "far" : worst?.[0].startsWith("a pact") ? "pact" : worst?.[0].includes("of its own") ? "busy" : worst?.[0].startsWith("its treasury") ? "poor" : worst?.[0].endsWith("is the stronger") ? "fear" : "short";
  return { ok, score, need, kind: t.kind, parts, ...(reason ? { reason } : {}), why: `${parts.map(([l, n]) => `${l} ${signed(n)}`).join(", ")}: ${score}, needing ${need}` };
}

/**
 * One short sentence for a card: "Germany would come", "Germany would not come: you declared this war". x: a
 * callAnswer (or whoWouldCome entry); caller, enemy: codes; name(code); me: the player's code, said as "you".
 */
export function comeSay(x, partner, caller, enemy, name, me = "") {
  const who = name(partner), c = caller === me ? "you" : name(caller), e = name(enemy);
  if (x.no) return `${who} cannot be called: ${x.no}`;
  if (x.ok) return `${who} would come (${x.score}, needing ${x.need})`;
  const why = { declared: `${c} declared this war, and a defence treaty does not cover that`, far: `it has no way to reach ${e}`, pact: `it has a pact with ${e}`, busy: "it has wars of its own", poor: "its treasury is strained", fear: `${e} is the stronger`, short: `its reasons add up to ${x.score}, needing ${x.need}` }[x.reason];
  return `${who} would not come: ${why}`;
}

/**
 * "Who would come": each defence or alliance partner of `caller`, if it called them into a war with `enemy` today,
 * with its answer and sum. For the war card and the attack preview (site/game.js) and the prompt. by: who declared
 * (or would declare) the war. Partners that cannot be asked are listed with their reason. Sorted by code.
 */
export function whoWouldCome(g, geo, caller, enemy, { by } = {}) {
  return g.treaties.filter((t) => t.kind !== "trade" && t.pair.split("|").includes(caller)).map((t) => other(t.pair, caller)).filter((p) => p !== enemy).sort()
    .map((p) => ({ partner: p, ...callAnswer(g, geo, caller, p, enemy, { by }) }));
}
/** "Who would come" in words, one line: "Germany yes (5, needing 4); the United States no (2, needing 4)". */
export const comeWords = (list, name) => list.map((x) => `${name(x.partner)} ${x.no ? `cannot (${x.no})` : `${x.ok ? "yes" : "no"} (${x.score}, needing ${x.need})`}`).join("; ");

/** Whether `caller` may call `partner` against `enemy` today: not within two years of the last such call. */
export const mayCall = (g, caller, partner, enemy, now = g.date) => { const at = g.calls?.[`${caller}>${partner}>${enemy}`]; return !at || monthsApart(at, now) >= CALL.again; };
/** Whether a war came from a call (one step only: nobody is called into it). */
export const joined = (g, a, b) => !!warOf(g, a, b)?.join;

/**
 * Settle one call: the partner answers by its sum. A yes joins the war; a no cuts the treaty back one rung and gives
 * the caller a cause. Changes g; returns {ok, line: {text, fact?, ally}} for the receipt, or {ok: false, no} when the
 * call cannot be made. why: what the call is ("calls", "asks again"). The player's own country is never asked here.
 */
export function answerCall(g, geo, caller, partner, enemy, { now = g.date, why = "call" } = {}) {
  const a = callAnswer(g, geo, caller, partner, enemy), name = geo.name;
  if (a.no) return { ok: false, no: a.no };
  g.calls = { ...(g.calls || {}), [`${caller}>${partner}>${enemy}`]: now };
  const asked = why === "again" ? `asked again by ${name(caller)} as its land falls` : `called by ${name(caller)}`;
  if (a.ok) {
    g.wars.push({ pair: pairOf(partner, enemy), since: now, by: partner, join: caller });
    return { ok: true, line: { text: `${name(partner)}: ${asked}, joins the war against ${name(enemy)} (${a.why})`, fact: ["war", partner, enemy], ally: ["join", partner, caller, enemy], country: partner } };
  }
  const t = treatyOf(g, caller, partner), was = t.kind;
  t.kind = DOWN[was]; t.since = now; delete t.old;
  setCause(g, caller, partner, `its call against ${name(enemy)} refused in ${now.slice(0, 4)}`, now);
  return { ok: true, line: { text: `${name(partner)}: ${asked}, refuses to join the war against ${name(enemy)} (${a.why}); their ${was} treaty is cut back to a ${t.kind} treaty, and ${name(caller)} holds a cause`, ally: ["refuse", partner, caller, enemy, was], country: partner } };
}

/** The partners a country calls on the day it is declared on: every one free to come. The player's country is left to its own call to arms. */
export const callable = (g, geo, caller, enemy, { skip = "" } = {}) => g.treaties.filter((t) => t.kind !== "trade" && t.pair.split("|").includes(caller)).map((t) => other(t.pair, caller))
  .filter((p) => p !== enemy && p !== skip && !callAnswer(g, geo, caller, p, enemy).no).sort();

/** Calls from a save: "caller>partner>enemy" -> date, for countries on the map only. */
export const keepCalls = (s, known) => {
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  return { calls: Object.fromEntries(Object.entries(s.calls && typeof s.calls === "object" ? s.calls : {}).filter(([k, d]) => k.split(">").length === 3 && k.split(">").every(known) && DATE.test(d || ""))) };
};
