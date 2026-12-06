// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo's screen in the desktop frame (ruling 166; docs/plans/capo-improve.md 4 and 1.1), the parts that are plain sums of the
// game and are tested in Node (test/capostage.test.mjs). No page is touched when this is loaded; site/game.js draws them.
//   needsAnswer(g, o)        - the one "Needs your answer" list: offers, demands, a call to arms, an incident, the open card,
//                              unrest, promises falling due and an empty council seat, each with the sheet that answers it
//   stageLine(g, o)          - the Now playing card's line and flags (site/stagelink.js tellStage)
//   holdWhileHidden(map, h)  - the map draws nothing while the game is hidden, and once when it is shown (risk R3)
//   whoWouldCome(g, G, ...)  - "Who would come": each pledged partner, yes or no with its sum, through story rules 12's
//                              callAnswer when the rules have one, and plain words until then
//   relationView(g, me, c)   - where the player stands with a country, why, what moves it next and the rules that move it
//                              (beta-2 review, Capo 9: "how to warm relations is opaque")
import { NEED, WAIT, WARM, monthsApart, relOf, relWord, treatyName } from "../src/story/relations.js";
import { atWar, treatiesOf } from "../src/story/worldrules.js";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "2027-03-14" as "March 2027". */
export const monthYear = (iso) => { const [y, m] = String(iso || "").split("-").map(Number); return y && m >= 1 && m <= 12 ? `${MONTHS[m - 1]} ${y}` : ""; };
const plural = (n, one, many) => (n === 1 ? one : many);

/** How long ahead a promise counts as falling due, in calendar months. */
export const DUE_SOON = 3;

/**
 * What waits for the player's answer, in the order the drawer lists it: [{ kind, tag, text, sub, sheet, tab?, done }].
 * done: an answer is already given (it can still be changed); only rows not done count. o lends the page's words:
 *   name(code), place(id) (a province's name), card(event) (the open card's title, or ""), what(kind) (an offer's words),
 *   date(iso) (a day in words), seats ([[seat, label]] of the council), soon (months; DUE_SOON).
 * In citizen mode nothing is asked of the player by the world, so the list is empty, as the Actions sheet's own cards are.
 */
export function needsAnswer(g, o = {}) {
  if (!g || g.mode === "citizen") return [];
  const me = g.player, name = o.name || ((c) => c), date = o.date || ((d) => d), out = [];
  const orders = g.orders || [], ordered = (verb, target) => orders.some((x) => x.verb === verb && x.target === target);
  if (g.call) {
    const kind = treatiesOf(g, me).find((t) => t.with === g.call.from)?.kind || "defence";
    out.push({ kind: "call", tag: "Call to arms", text: `${name(g.call.from)} calls you to its war against ${name(g.call.on)}`, sub: `by your ${kind} treaty; answer before this turn ends`, sheet: "actions", done: ordered("WAR", g.call.on) });
  }
  if (g.crisis && g.crisis.b === me) out.push({ kind: "demand", tag: "Demand", text: `${name(g.crisis.a)} demands ${o.place?.(g.crisis.id) || g.crisis.id}`, sub: `yield or refuse by ${date(g.crisis.due)}`, sheet: "actions", done: !!g.crisis.answer });
  if (g.due) out.push({ kind: "tribute", tag: "Demand", text: `${name(g.due.from)} demands a yearly tribute`, sub: "pay or refuse before this turn ends", sheet: "actions", done: !!g.due.answer });
  if (g.incident) out.push({ kind: "incident", tag: "Incident", text: `A border incident with ${name(g.incident.from)}`, sub: "protest or let it pass before this turn ends", sheet: "actions", done: !!g.incident.answer });
  for (const f of g.offers || []) {
    const verb = f.kind === "peace" ? "PEACE" : f.kind === "pact" ? "PACT" : "TREATY";
    out.push({ kind: "offer", tag: "Offer", text: `${name(f.from)} offers ${o.what?.(f.kind) || f.kind}`, sub: "accept or decline", sheet: "actions", done: ordered(verb, f.from) });
  }
  if (g.event) { const t = o.card?.(g.event); if (t) out.push({ kind: "card", tag: "Card", text: t, sub: "an open card; left alone, it takes its default", sheet: "actions", done: Number.isInteger(g.event.pick) }); }
  // cards hook (lane B): a second card owed by a turn of several months, offered once the first is answered
  if (g.owed && (!g.event || Number.isInteger(g.event.pick))) { const t = o.card?.(g.owed); if (t) out.push({ kind: "owed", tag: "Card", text: t, sub: "a second card this turn, offered after the first", sheet: "actions", done: Number.isInteger(g.owed.pick) }); }
  if (g.unrest?.[me]) out.push({ kind: "unrest", tag: "Unrest", text: `${g.unrest[me].rising ? "A rising" : "Unrest"} at home, around ${g.unrest[me].who}`, sub: "quell it or give way, on your country's sheet", sheet: "realm", done: (g.plans || []).length > 0 });
  const soon = o.soon ?? DUE_SOON;
  for (const p of g.promises || []) {
    if (p.status !== "open" || (p.from !== me && p.to !== me) || !p.due || p.due < g.date || monthsApart(g.date, p.due) > soon) continue;
    out.push({ kind: "promise", tag: "Promise", text: p.kind === "end-war" ? `Your promise to end the war with ${name(p.terms)}` : p.kind === "hold-review" ? "Your promise of a review of police pay" : p.kind === "pay" ? `The tribute between ${name(p.from)} and ${name(p.to)}` : `The pact between ${name(p.from)} and ${name(p.to)}`, sub: `falls due ${date(p.due)}`, sheet: "ledger", tab: "promises", done: false });
  }
  if (g.council?.seats) for (const [seat, label] of o.seats || []) if (seat in g.council.seats && !g.council.seats[seat]) out.push({ kind: "seat", tag: "Council", text: `The ${String(label).toLowerCase()}'s seat is empty`, sub: "find someone, or bring someone back", sheet: "advisors", done: false });
  return out;
}
/** How many matters still wait: rows not yet answered. */
export const openCount = (rows) => rows.filter((r) => !r.done).length;
/** "2 matters need your answer.", or "Nothing needs your answer." */
export const countWords = (n) => (n ? `${n} ${plural(n, "matter needs", "matters need")} your answer.` : "Nothing needs your answer.");

/**
 * The Now playing card (ruling 166.5): { line, turn, over } for tellStage. o: name(code), open (matters waiting), calling (the
 * narrator writes the turn now), start (no game yet). "Poland, March 2027, turn 14. 2 matters need your answer."
 */
export function stageLine(g, o = {}) {
  if (!g) return { line: "Choosing a scenario.", turn: false, over: false };
  const name = o.name || ((c) => c), where = [name(g.player), monthYear(g.date), `turn ${g.turn}`].filter(Boolean).join(", ");
  if (g.over) return { line: `${where}. The story has ended.`, turn: false, over: true };
  if (o.calling) return { line: `${where}. The narrator is writing the turn.`, turn: false, over: false };
  return { line: `${where}. ${countWords(o.open || 0)}`, turn: true, over: false };
}

/**
 * The map, held while the game is hidden (unified-ui.md risk R3, capo-improve.md 4): while hidden() is true, the page's own calls
 * that would draw (redraw, refresh, show, zoomBy, reset) are kept, the last of each kind, instead of drawing. wake() plays them in
 * order and draws once; it answers how many were kept. Everything else passes through to the map as it is.
 */
export const HELD = Object.freeze(["refresh", "reset", "show", "zoomBy", "redraw"]);
export function holdWhileHidden(map, hidden) {
  const kept = new Map(), out = Object.create(map);
  for (const k of HELD) out[k] = (...a) => { if (hidden()) { kept.delete(k); kept.set(k, a); return undefined; } return map[k](...a); };
  out.wake = () => {
    if (hidden()) return 0;
    const n = kept.size, calls = [...kept];
    kept.clear();
    for (const [k, a] of calls) if (k !== "redraw") map[k](...a);
    map.redraw();
    return n;
  };
  out.held = () => kept.size;
  return out;
}

/**
 * "Who would come" (story rules 12, ruling 181 point 1): the player's defence and alliance partners in a war with `enemy`, each
 * with its answer. rules.callAnswer is story rules 12's sum, from src/story/allies.js; lane A exports it as
 *   callAnswer(g, geo, caller, partner, enemy) -> { ok, score, need, parts: [[label, n]], why }
 * the shape treatyAnswer() and peaceAnswer() answer. Until it is there, ready is false and each row has ok null.
 * Answers { ready, rows: [{ code, kind, ok, score, need, parts, why, already }] }: already, the partner fights that enemy now.
 */
export function whoWouldCome(g, geo, me, enemy, rules = {}) {
  const ask = typeof rules?.callAnswer === "function" ? rules.callAnswer : null;
  const rows = treatiesOf(g, me).filter((t) => t.kind !== "trade" && t.with !== enemy && (!geo?.holds || geo.holds(t.with))).sort((a, b) => (a.with < b.with ? -1 : 1)).map((t) => {
    if (atWar(g, t.with, enemy)) return { code: t.with, kind: t.kind, ok: true, already: true, score: null, need: null, parts: [], why: "" };
    if (!ask) return { code: t.with, kind: t.kind, ok: null, already: false, score: null, need: null, parts: [], why: "" };
    let a = null;
    try { a = ask(g, geo, me, t.with, enemy); } catch { a = null; } // a rules fault never stops the card: the row reads as unknown
    if (!a || typeof a !== "object") return { code: t.with, kind: t.kind, ok: null, already: false, score: null, need: null, parts: [], why: "" };
    return { code: t.with, kind: t.kind, ok: !!a.ok, already: false, score: Number.isFinite(a.score) ? a.score : null, need: Number.isFinite(a.need) ? a.need : null, parts: Array.isArray(a.parts) ? a.parts : [], why: String(a.why || "") };
  });
  return { ready: !!ask, rows };
}
const signed = (n) => (n > 0 ? `+${n}` : `${n}`);
/** One row in words: ["Germany", "Joins", "relations warm +2, ...: 4, needing 4"]. */
export function comeRow(r, name = (c) => c) {
  if (r.already) return [name(r.code), "At war with them already", `by your ${r.kind} treaty`];
  if (r.ok === null) return [name(r.code), "Not called", `your ${r.kind} treaty`];
  const sum = r.parts.length ? `${r.parts.map(([l, n]) => `${l} ${signed(n)}`).join(", ")}: ` : "";
  return [name(r.code), r.ok ? "Joins" : "Stays out", `${sum}${r.score ?? "?"}, needing ${r.need ?? "?"}`];
}
/** The note under the rows. */
export function comeNote(c, name = (x) => x) {
  if (!c.rows.length) return "You have no defence or alliance partner to call.";
  if (!c.ready) return "By the rules today, your partners are not drawn into a war you declare; they stand by you when you are attacked.";
  const out = c.rows.filter((r) => r.ok === false && !r.already);
  return `Shown before war is declared and again on the receipt.${out.length ? ` A partner that stays out has its treaty cut back one rung (${out.map((r) => name(r.code)).join(", ")}).` : ""}`;
}

// ---- beta-2 review (Capo 9): relations made visible ----
const signedN = (n) => (n > 0 ? `+${n}` : `${n}`);
const pairKey = (a, b) => [a, b].sort().join("|");
/** A date some whole months on: "2027-03-01" and 24 is "2029-03-01". */
export function monthsOn(iso, n) {
  const [y, m, d] = String(iso).split("-").map(Number), t = y * 12 + (m - 1) + n;
  return `${String(Math.floor(t / 12)).padStart(4, "0")}-${String((t % 12) + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
/** What moves relations, as the rules have it (src/story/relations.js and the rules that call it), in one list for the card. */
export const RELATION_RULES = Object.freeze([
  "A treaty signed: up a step. Land handed over by agreement: up a step. At most one step up in a turn.",
  `A pact of non-aggression held ${WARM.pact / 12} years, or a war on the same enemy: up a step, once a year, as far as warm.`,
  "A scene or an event card may move them a step either way, and says so.",
  "War: down to hostile at once, for both sides and each ally who joins. Peace leaves them bitter.",
  "A treaty ended: down two steps, and the one who ended it is held to it for two years by every country it asks.",
  "A demand for land or tribute refused, a protest rejected, or a tribute laid on them: down a step or more.",
  "Left alone, a bad relation eases a step a year; a good one with no defence treaty or alliance cools a step in two years. A defence treaty or an alliance never lets it fall below warm.",
  `Each treaty asks a sum of twice the relation and the reasons on its answer: a trade treaty ${NEED.trade} (and at least warm), a defence treaty ${NEED.defence}, an alliance ${NEED.alliance}. A step up waits two years after the last treaty.`,
]);
/**
 * Where the player stands with a country: { n, word, now: [why it stands here], next: [what moves it next, with dates] }.
 * o: { name(code), date(iso) } for the words. Only the player's own relations: those are never fogged.
 */
export function relationView(g, me, c, o = {}) {
  const name = o.name || ((x) => x), date = o.date || ((d) => d), k = pairKey(me, c), n = relOf(g, me, c), word = relWord(n), stored = g.rel?.[k];
  const war = (g.wars || []).some((w) => w.pair === k), treaty = (g.treaties || []).find((t) => t.pair === k), pact = (g.pacts || []).find((p) => p.kind === "peace" && pairKey(p.a, p.b) === k);
  const tribute = (g.pacts || []).find((p) => p.kind === "tribute" && pairKey(p.a, p.b) === k), pledged = !!treaty && treaty.kind !== "trade";
  const foes = (x) => (g.wars || []).filter((w) => w.pair.split("|").includes(x)).map((w) => w.pair.split("|").find((y) => y !== x));
  const shared = foes(me).filter((e) => e !== c && foes(c).includes(e)).sort();
  const now = [], next = [];
  if (war) now.push("At war: hostile until the peace, and a peace leaves them bitter.");
  if (treaty) now.push(`${treatyName(treaty.kind).replace(/^./, (x) => x.toUpperCase())}${treaty.since ? ` since ${date(treaty.since)}` : ""}${pledged ? ": it keeps relations at warm or better" : ""}.`);
  if (pact) now.push(`A pact of non-aggression since ${date(pact.since)}.`);
  if (tribute) now.push(tribute.a === me ? `${name(c)} pays you tribute.` : `You pay ${name(c)} tribute.`);
  if (shared.length) now.push(`Both at war with ${shared.map(name).join(" and ")}.`);
  if (g.word?.[me]) now.push(`You ended a treaty on ${date(g.word[me])}: until ${date(monthsOn(g.word[me], 24))} every country counts it against you (-2 on a treaty's sum).`);
  if (stored?.[1] && !war) now.push(`Last moved on ${date(stored[1])}.`);
  if (!war) {
    const last = g.warmed?.[k], again = last ? monthsOn(last, WARM.every) : null;
    const from = [pact && monthsOn(pact.since, WARM.pact), shared.length && g.date].filter(Boolean).sort()[0];
    if (n < 1 && from) {
      const when = [from, again].filter(Boolean).sort().pop();
      next.push(when <= g.date ? `It warms a step when this turn ends (${pact && monthsOn(pact.since, WARM.pact) <= g.date ? "the pact has held two years" : "a common enemy"}).` : `It warms a step from ${date(when)}${pact && !shared.length ? ", once the pact has held two years" : ""}.`);
    } else if (n < 1 && !pact && !shared.length) next.push(`Nothing warms it on its own: ${n < 0 ? "time eases a bad relation a step a year, as far as neutral" : "a treaty signed, land handed over, a pact held two years or a common enemy would"}.`);
    if (n < 0 && stored?.[1]) next.push(`Left alone, it eases to ${relWord(n + 1)} from ${date(monthsOn(stored[1], 12))}.`);
    if (n > 0 && !pledged && stored?.[1]) next.push(`With no defence treaty or alliance, it cools to ${relWord(n - 1)} from ${date(monthsOn(stored[1], 24))} unless something lifts it.`);
    if (treaty?.since && monthsApart(treaty.since, g.date) < WAIT && treaty.kind !== "alliance") next.push(`A stronger treaty waits until ${date(monthsOn(treaty.since, WAIT))}, two years after this one.`);
  }
  return { n, word, sign: signedN(n), now, next };
}
