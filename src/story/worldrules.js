// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules of the world game: the AI proposes moves, these rules accept, trim or refuse each one and say why.
// Land, wars and treaties change only here. Attacks are settled by the check (check.js): might, a commander, odds out of 100.
// A country asked for a treaty answers by rule, with its reasons (relations.js); so does one asked for peace (war.js).
import { draw100 } from "./line.js";
// features hook: revolt and an empty treasury stop a war or an attack
import { barred, beginProject, startGrowth } from "./state.js";
// missions hook: someone away, hurt or held leads no attack
import { unfit } from "./roster.js";
import { AFTER, chanceOf, check, checkLine } from "./check.js";
import { relate, relationLines, treatyAnswer, treatyName } from "./relations.js";
import { countTaken, mightOf, monthKey, peaceAnswer, plusMonths, stopOf, strengthOf, truceUntil, useGeo } from "./war.js";
// story rules 13 (ruling 180): fronts and postures, held land, war score and terms
import { FRONT, everyOf, freeLand, standsOn, frontLine, heldList, holderOf, placeWeight, postureWord, pushBonus, setPosture, tidyHeld } from "./fronts.js";
import { capTerms, fallen, makePeace, readTerms, ruleTerms, temperTerms, termsWords, warScore, worthOf } from "./terms.js";
// story rules 14 (ruling 182): projects, forts in the attack, a fleet across open sea, works sacked, tempers in the prompt
import { PROJECTS, buildWords, fortPart, sacked } from "./develop.js";
import { TEMPERS, temperLine } from "./tempers.js";
// the aims' titles, as ambitions.js names them (not imported: ambitions.js reaches this file through scale.js and talk.js)
const AIM_TITLES = { grow: "A greater country", restore: "What was ours", friends: "A ring of friends", trade: "A trading power", golden: "A golden age", peace: "The long peace", sphere: "A sphere of your own" };
import { monthOf } from "./score.js";
import { aimOf, temperOf } from "./growth.js";
export { MIGHT, mightOf, monthKey, monthsIn, plusMonths } from "./war.js";
// round 3 hook: pacts of non-aggression and tribute as moves, for every country
import { clauseMove } from "./pacts.js";
// story rules 12 (ruling 181): allies who answer a call, and one clock for the rivals
import { answerCall, callAnswer, callable, comeWords, joined, mayCall, startOwner, whoWouldCome } from "./allies.js";
// Destiny, table reach (ruling 189.6)
import { battleArmour, battlePart } from "./destinycore.js";

export const VERBS = {
  WAR: "declare war on a country (target: its country code)",
  PEACE: "make peace with a country it is at war with (target: its country code); the terms are set by the rules, or by the player for its own country, never by the story",
  TREATY: "sign a treaty with a country (target: its country code; detail: trade, defence or alliance)",
  BREAK: "end a treaty (target: the other country's code)",
  ATTACK: "attack one province held by a country it is at war with, next to land it holds or across a narrow sea from it (target: the province id); a province taken is held, not owned, until a peace",
  // story rules 13: the player's own posture on a front; other countries' generals place their armies by rule
  POSTURE: "the player's country only: set its front against an enemy to hold, press, main or generals (target: the enemy's country code; detail: the posture). Other countries' armies are placed by rule",
  GIVE: "hand one of its own provinces to another country by agreement (target: the province id; detail: the receiving country's code)",
  // round 3 hook: two clauses that bind, answered by pacts.js
  PACT: "offer a country a five-year pact of non-aggression (target: its country code)",
  TRIBUTE: "demand a yearly tribute of a weaker country beside it (target: its country code)",
  // story rules 12: a call to arms, answered by the partner's own sum (allies.js)
  CALL: "call a defence or alliance partner into one of its wars (target: the partner's country code; detail: the enemy's country code)",
  // story rules 14: a project, paid in coin and finished by the rules months later
  BUILD: "begin a project at home, paid from the treasury (target: one of its provinces for works or a fort, or its own country code for the army or a fleet; detail: works, fort, army or fleet). Other countries build by rule",
};
const KINDS = ["trade", "defence", "alliance"];
const pair = (a, b) => [a, b].sort().join("|");
const others = (p, c) => p.split("|").find((x) => x !== c);
export const atWar = (g, a, b) => g.wars.some((w) => w.pair === pair(a, b));
export const treatyOf = (g, a, b) => g.treaties.find((t) => t.pair === pair(a, b));
export const warsOf = (g, c) => g.wars.filter((w) => w.pair.split("|").includes(c)).map((w) => others(w.pair, c));
export const treatiesOf = (g, c) => g.treaties.filter((t) => t.pair.split("|").includes(c)).map((t) => ({ with: others(t.pair, c), kind: t.kind }));

/**
 * Apply one reply's moves to a game, in order. Changes `g` and returns what the rules decided, in plain words.
 * geo: name(code), place(id) -> {name, country}, find(idOrName) -> id, owner(id), neighbours(id), coastal(id), holds(code), known(code).
 * months: the turn's length in months (turn.js monthsBetween). Moves made by rule for other countries (rivals.js, each
 * marked `rule`) are not taken as they come: the rivals draw again for every calendar month the turn crosses, month by
 * month, each month's moves judged before the next month's are drawn (story rules 12: one clock).
 */
export function applyMoves(g, moves, geo, actions, months = 1) {
  const receipt = [], used = {}, attacks = {}, spent = {}, rose = new Set(), me = g.player, to = stopOf(g.date, months);
  let rivals = 0;
  g.opened ||= g.date; // the day the game began, for claims that age (crisis.js) and the first pressure (pressure.js)
  useGeo(g, geo); tidyHeld(g, geo); // story rules 13: the turn's end names held land; land held without a war goes home
  startGrowth(g, geo); // story rules 14: a new game, or one saved under 13, gets its works, ledgers and tempers before its first move
  // a fact is the receipt's own record of what changed: [kind, country, other, count or kind]. Relations and the chronicle read it
  const note = (fact) => { if (fact) relate(g, fact, rose); return fact ? { fact } : {}; };
  // as: the country a line speaks for when it is not the mover (the one that answers a demand for tribute)
  const say = (m, ok, why, beat, fact, as = m.country) => receipt.push({ ok, text: `${geo.name(as)}: ${why}`, verb: m.verb, country: as, ...(beat ? { check: beat } : {}), ...note(fact) });
  const one = (m, span) => {
    // a citizen does not command the country: its government moves on its own, like any other
    const c = m.country, citizen = g.mode === "citizen", isMe = c === me && !citizen, verb = m.verb;
    if (!VERBS[verb]) return say(m, false, `"${m.verb}" is not a move the rules know`);
    if (!geo.known(c) || geo.holds(c) === 0) return say(m, false, `${verb.toLowerCase()} refused: it holds no land`);
    if (citizen && c === me && m.action) return say(m, false, `${verb.toLowerCase()} refused: as a citizen, your actions are your own; the government decides for the country`);
    if (isMe && !(m.push && verb === "ATTACK")) { // story rules 13: a push from a front's posture is the rules' own, not an action
      if (!(m.action >= 1 && m.action <= actions.length)) return say(m, false, `${verb.toLowerCase()} refused: your country moves only on your own actions`);
      used[m.action] = (used[m.action] || 0) + 1;
      if (used[m.action] > 3) return say(m, false, `more than three moves from action ${m.action} are not allowed`);
    } else if (!span.rule && ++rivals > 6) return say(m, false, "more than six moves by other countries in one turn are not allowed");
    if (barred(g, m)) return say(m, false, barred(g, m)); // features hook
    const staller = isMe && !m.push ? stalledBy(g, m, receipt.length) : null;
    if (staller) return say(m, false, `${verb.toLowerCase()} held back: ${staller.name} (favour ${staller.favour}), who opposes it, stalled the order this turn`);
    // story rules 13: a push drawn at the month's start whose province has since changed hands, or whose army is spent
    // for the turn, is not made (and says nothing: it was never an order)
    if (m.push && verb === "ATTACK" && (spent[c] || (geo.find(m.target) && holderOf(g, geo, geo.find(m.target)) !== m.push[1]))) return;
    const r = ({ WAR: war, PEACE: peace, TREATY: treaty, BREAK: unbind, ATTACK: attack, GIVE: give, PACT: clauseMove, TRIBUTE: clauseMove, CALL: call, POSTURE: posture, BUILD: build })[verb](g, m, geo, { isMe, attacks, months, spent, ...span });
    if (m.quiet && r.ok && !r.fact) return; // story rules 14: a project by rule far from the player is made without a line
    say(m, r.ok, r.why, r.check, r.fact, r.as);
    if (r.at) receipt[receipt.length - 1].at = r.at;
    if (r.offer) receipt[receipt.length - 1].offer = true; // an offer made to the player: not applied yet, and not a failure (game.js marks it as news)
    if (r.gauge) receipt[receipt.length - 1].gauge = r.gauge; // round 3 hook: a clause's push on a gauge, read by state.js
    if (r.offer) receipt[receipt.length - 1].offer = r.offer; // keyless hook: an offer or a demand made to the player, for the gazette
    if (r.ally) receipt[receipt.length - 1].ally = r.ally; // story rules 12: a call and its answer
    if (r.press) receipt[receipt.length - 1].press = r.press;
    for (const k of ["peace", "held", "freed", "front", "terms", "build", "sacked", "temper"]) if (r[k]) receipt[receipt.length - 1][k] = r[k]; // story rules 13 (docs/plans/rules13-api.md 6)
    if (m.push) receipt[receipt.length - 1].push = m.push;
    if (m.push && m.reason && verb === "ATTACK") receipt[receipt.length - 1].reason = m.reason; // story rules 15: the reason a rival pressed
    if (m.cause && verb === "WAR" && r.ok) receipt[receipt.length - 1].cause = m.cause; // story rules 15: the cause a rival declared on
    if (m.temper && !receipt[receipt.length - 1].temper) receipt[receipt.length - 1].temper = m.temper; // story rules 14: a rival's move its temper chose
    for (const extra of r.also || []) receipt.push(typeof extra === "string" ? { ok: true, text: extra } : { ok: true, ...extra, text: extra.text, ...note(extra.fact) });
  };
  for (const m of moves) if (!m.rule) one(m, { from: g.date, to });
  // story rules 12: the rivals move by the calendar month. g.clock is the day their next month begins, so a short turn
  // that ends inside a month leaves that month's moves to the turn that reaches it
  // the mark (rivals.js MONTHS) carries the rivals' own draw, so this file need not import rivals.js (which imports it)
  const draw = moves.find((m) => m.rule && m.draw)?.draw;
  if (draw) {
    let at = g.clock && g.clock > g.date ? g.clock : g.date;
    while (at < to) {
      const end = plusMonths(at, 1);
      for (const m of draw(g, geo, at)) one(m, { from: at, to: end < to ? end : to, rule: true });
      at = end;
    }
    g.clock = at;
  }
  return receipt;
}

function war(g, m, geo, { from = g.date } = {}) {
  const c = m.country, t = m.target;
  if (!geo.known(t) || geo.holds(t) === 0 || t === c) return { ok: false, why: `war refused: "${m.target}" is not a country with land` };
  if (atWar(g, c, t)) return { ok: false, why: `already at war with ${geo.name(t)}` };
  if (treatyOf(g, c, t)) return { ok: false, why: `war on ${geo.name(t)} refused: they have a treaty; it must be ended first` };
  if (truceUntil(g, c, t)) return { ok: false, why: `war on ${geo.name(t)} refused: a truce holds between them until ${truceUntil(g, c, t)}` };
  g.wars.push({ pair: pair(c, t), since: from, by: c });
  // story rules 14: a tempered country's war says what its temper changed in the bar it passed (rivals.js warGate)
  const gate = (m.gate || []).filter(Boolean), tempered = gate.length ? ` (${gate.map(([l, n]) => `${l} ${n > 0 ? "+" : ""}${n}`).join(", ")})` : "";
  // story rules 12: the country declared on calls every partner free to come, and each answers by its own sum (allies.js).
  // The player's country is not bound here: a partner at war calls it to arms instead (pressure.js)
  const also = [], player = g.mode === "citizen" ? "" : g.player;
  for (const ally of callable(g, geo, t, c, { skip: player })) { const r = answerCall(g, geo, t, ally, c, { now: from }); if (r.ok) also.push(r.line); }
  return { ok: true, why: `declares war on ${geo.name(t)}${m.cause ? `, with a cause: ${m.cause}` : ""}${tempered}`, also, fact: ["war", c, t], ...(gate.length ? { temper: temperOf(g, c) } : {}) };
}

/**
 * A call to arms (story rules 12): `m.country` calls its partner `m.target` into its war with `m.detail` (or its only
 * war). A partner of the player's is asked by a call to arms the player answers; any other answers at once by its sum.
 */
function call(g, m, geo, { from = g.date } = {}) {
  const c = m.country, p = m.target, name = geo.name, wars = warsOf(g, c), raw = String(m.detail || "").trim().toUpperCase();
  const e = wars.includes(raw) ? raw : wars.length === 1 && !raw ? wars[0] : "";
  if (!geo.known(p) || p === c) return { ok: false, why: `call refused: "${m.target}" is not a country` };
  if (!e) return { ok: false, why: wars.length ? `call on ${name(p)} refused: name the war, one of ${wars.map(name).join(", ")}` : `call on ${name(p)} refused: it is at war with nobody` };
  if (joined(g, c, e)) return { ok: false, why: `call on ${name(p)} refused: the war with ${name(e)} was joined at a partner's call, and nobody is called into it in turn` };
  if (!mayCall(g, c, p, e, from)) return { ok: false, why: `call on ${name(p)} refused: it was called against ${name(e)} less than two years ago` };
  if (p === g.player && g.mode !== "citizen") {
    const a = callAnswer(g, geo, c, p, e);
    if (a.no) return { ok: false, why: `calls on ${name(p)}, which cannot be asked (${a.no})` };
    if (g.call) return { ok: false, why: `calls on ${name(p)}, which already has a call to answer` };
    g.call = { from: c, on: e, since: from };
    g.called = { ...(g.called || {}), [`${c}>${e}`]: from };
    g.calls = { ...(g.calls || {}), [`${c}>${p}>${e}`]: from };
    return { ok: true, why: `calls on ${name(p)} to join its war against ${name(e)}; it is for you to answer`, press: "call" };
  }
  const r = answerCall(g, geo, c, p, e, { now: from });
  if (!r.ok) return { ok: false, why: `calls on ${name(p)}, which cannot be asked (${r.no})` };
  return { ok: true, why: `calls on ${name(p)} to join its war against ${name(e)}`, also: [r.line], ally: ["call", c, p, e] };
}

/**
 * Peace (story rules 13, ruling 180.4): proposed with terms, answered by the side asked by its sum (war.js peaceAnswer).
 * The player's own terms come in the move's detail (terms.js termsText); any other country asks the rules' own terms
 * (held land, dearest first, up to its war score, when it is ahead; else a white peace), never terms the AI wrote.
 * An offer made to the player stands as made: a PEACE on that country with no detail takes it. A PEACE whose detail is
 * "white" (the peace table's white peace, beta-3 review Capo 1) is a proposal of its own, answered by its sum in place
 * of the offer like any other terms: what the table showed is what is answered.
 */
function peace(g, m, geo, { isMe }) {
  const c = m.country, t = m.target, name = geo.name;
  if (!atWar(g, c, t)) return { ok: false, why: `peace refused: not at war with ${name(t)}` };
  const toMe = t === g.player && g.mode !== "citizen" && !isMe, own = (x, y) => (warScore(g, x, y).score > 0 ? temperTerms(g, geo, x, y) : []); // story rules 14: a temper's own terms
  if (toMe) {
    // a country asks the player: an offer with its own terms, when it would take them itself
    const terms = own(c, t), a = peaceAnswer(g, t, c, { terms });
    if (!a.ok) return { ok: false, why: `would offer you peace, ${termsWords(terms, geo)}, but does not (${a.why})` };
    offer(g, c, "peace", terms);
    return { ok: false, why: `offers you peace, ${termsWords(terms, geo)}; accept it from your actions`, offer: "peace", terms };
  }
  const offered = isMe ? g.offers.find((o) => o.from === t && o.kind === "peace") : null, asked = isMe ? readTerms(m.detail, g, geo, c, t) : own(c, t);
  const white = isMe && /^\s*white\s*$/i.test(m.detail || "");
  if (offered && !asked.length && !white) {
    const p = makePeace(g, geo, c, t, { terms: offered.terms || [], how: (offered.terms || []).length ? "terms" : "white", text: `${name(c)}: makes peace with ${name(t)}, as offered: ${termsWords(offered.terms, geo)}` });
    return peaceResult(g, geo, p, t);
  }
  const a = peaceAnswer(g, c, t, { terms: asked });
  const on = asked.length ? ` on terms (${termsWords(asked, geo)})` : "";
  if (!a.ok) return { ok: false, why: `asks ${name(t)} for ${on || !white ? "peace" : "a white peace"}${on}, which refuses (${a.why}); the war goes on` };
  const p = makePeace(g, geo, c, t, { terms: asked, how: asked.length ? "terms" : "white", text: `${name(c)}: makes peace with ${name(t)}${on || ", a white peace"}, which agrees (${a.why}); held land not named goes home` });
  return peaceResult(g, geo, p, t);
}
/** A peace made inside a move: its first line becomes the move's own, the rest follow; a country left with no land falls. */
function peaceResult(g, geo, p, ...who) {
  const [first, ...rest] = p.lines, also = [...rest];
  for (const c of new Set([...who, ...p.terms.map((x) => x.of)])) if (geo.known(c) && geo.holds(c) === 0) also.push(fallen(g, geo, c));
  return { ok: true, why: first.text.replace(/^[^:]+: /, ""), fact: first.fact, peace: first.peace, also };
}

/** The player's posture on one front (story rules 13): hold, press, main effort, or the generals' choice. */
function posture(g, m, geo, { isMe }) {
  const c = m.country, foe = String(m.target || "").trim().toUpperCase(), raw = String(m.detail || "").toLowerCase(), name = geo.name;
  const k = /main/.test(raw) ? "main" : /press/.test(raw) ? "press" : /hold/.test(raw) ? "hold" : /general|default|rule/.test(raw) ? "generals" : "";
  if (!isMe) return { ok: false, why: `posture refused: the story never places an army; ${name(c)}'s generals place its weight by rule` };
  if (!atWar(g, c, foe)) return { ok: false, why: `posture refused: not at war with ${name(foe) || foe}` };
  if (!k) return { ok: false, why: `posture refused: "${m.detail || ""}" is not hold, press, main effort or the generals' choice` };
  setPosture(g, c, foe, k);
  const placed = placeWeight(g, geo, c), f = placed.fronts.find((x) => x.foe === foe);
  if (!f) return { ok: true, why: `sets its front against ${name(foe)} to ${k === "generals" ? "the generals' choice" : postureWord(k)}; no land or sea joins them yet`, front: [c, foe, k] };
  return { ok: true, why: `sets its front ${frontLine(f, placed.weight, name)}${f.set === "you" && f.posture !== k ? ` (${f.why})` : ""}`, front: [c, foe, f.posture] };
}

function treaty(g, m, geo, { isMe }) {
  const c = m.country, t = m.target, kind = KINDS.find((k) => (m.detail || "").toLowerCase().includes(k)) || "trade";
  if (!geo.known(t) || t === c) return { ok: false, why: `treaty refused: "${m.target}" is not a country` };
  if (atWar(g, c, t)) return { ok: false, why: `a treaty with ${geo.name(t)} is refused while they are at war; make peace first` };
  const old = treatyOf(g, c, t), toMe = t === g.player && g.mode !== "citizen" && !isMe;
  if (old && old.kind === kind) return { ok: false, why: `already has ${treatyName(kind)} with ${geo.name(t)}` };
  if (geo.holds(t) === 0) return { ok: false, why: `treaty refused: ${geo.name(t)} holds no land` };
  // the other side answers by rule, with its reasons; an offer already made to the player stands as made
  const offered = isMe && g.offers.some((o) => o.from === t && o.kind === kind);
  const a = toMe ? treatyAnswer(g, t, c, kind, (x) => strengthOf(g, geo, x)) : treatyAnswer(g, c, t, kind, (x) => strengthOf(g, geo, x));
  if (toMe && !a.ok) return { ok: false, why: `would offer you ${treatyName(kind)}, but does not (${a.why})` };
  if (toMe) { offer(g, c, kind); return { ok: false, why: `offers you ${treatyName(kind)}; accept it from your actions`, offer: kind }; }
  if (!a.ok && !offered) return { ok: false, why: `proposes ${treatyName(kind)} to ${geo.name(t)}, which refuses (${a.why})`, fact: ["no", c, t, kind] };
  g.treaties = g.treaties.filter((x) => x.pair !== pair(c, t));
  g.treaties.push({ pair: pair(c, t), kind, since: g.date });
  if (t === g.player || c === g.player) g.offers = g.offers.filter((o) => !(o.kind !== "peace" && o.from === (c === g.player ? t : c)));
  return { ok: true, why: `${old ? `turns its ${old.kind} treaty with ${geo.name(t)} into` : "signs"} ${treatyName(kind)}${old ? "" : ` with ${geo.name(t)}`}${offered ? ", as offered" : `, which agrees (${a.why})`}`, fact: ["treaty", ...pair(c, t).split("|"), kind] };
}

function unbind(g, m, geo) {
  const c = m.country, t = m.target, old = treatyOf(g, c, t);
  if (!old) return { ok: false, why: `has no treaty with ${geo.name(t) || t} to end` };
  g.treaties = g.treaties.filter((x) => x !== old);
  return { ok: true, why: `ends its ${old.kind} treaty with ${geo.name(t)}`, fact: ["broke", c, t] };
}

function give(g, m, geo) {
  const c = m.country, id = geo.find(m.target), to = (m.detail || "").trim().toUpperCase().slice(0, 3);
  if (!id) return { ok: false, why: `handover refused: "${m.target}" is not a province on the map` };
  const place = geo.place(id).name;
  if (geo.owner(id) !== c) return { ok: false, why: `cannot hand over ${place}: it does not hold it` };
  if (g.held?.[id] && g.held[id].by !== c) return { ok: false, why: `cannot hand over ${place}: ${geo.name(g.held[id].by)} holds it in war` };
  if (!geo.known(to) || to === c) return { ok: false, why: `handover of ${place} refused: "${m.detail || "nobody"}" is not a country` };
  if (atWar(g, c, to)) return { ok: false, why: `handover of ${place} refused: at war with ${geo.name(to)}; make peace first` };
  if (geo.holds(c) <= 1) return { ok: false, why: `handover of ${place} refused: it is the last land it holds` };
  if (geo.place(id).country === to) delete g.owners[id]; else g.owners[id] = to;
  return { ok: true, why: `hands ${place} to ${geo.name(to)} by agreement`, fact: ["gave", c, to, 1] };
}

/**
 * Story rules 14 (ruling 182.1): a project begun at home, paid in coin on the day (develop.js begin). target: a province
 * it owns and stands in (works, fort), or its own code (army, fleet); detail: the kind. The rules finish it months later
 * (state.js, each calendar month). A rival's move by rule names its temper.
 */
function build(g, m, geo, { from = g.date } = {}) {
  const c = m.country, raw = String(m.detail || "").toLowerCase(), kind = Object.keys(PROJECTS).find((k) => raw.includes(k)) || (/forti|wall/.test(raw) ? "fort" : /ship|navy/.test(raw) ? "fleet" : "");
  if (!kind) return { ok: false, why: `build refused: "${m.detail || ""}" is not works, a fort, the army or a fleet` };
  const province = kind === "works" || kind === "fort", id = province ? geo.find(m.target) : null;
  if (province && !id) return { ok: false, why: `build refused: "${m.target}" is not a province on the map` };
  if (id && (geo.owner(id) !== c || holderOf(g, geo, id) !== c)) return { ok: false, why: `${buildWords(kind, geo.place(id).name)} refused: it does not hold ${geo.place(id).name}` };
  const place = id ? geo.place(id).name : "", r = beginProject(g, geo, c, kind, id || "", monthOf(from)); // the coin spent, the treasury's word after it
  if (!r.ok) return { ok: false, why: `${buildWords(kind, place)} refused: ${r.why}` };
  const t = temperOf(g, c), why = t ? ` (${TEMPERS[t].words}: ${TEMPERS[t].why})` : "";
  return { ok: true, why: `${r.line.text.replace(/^[^:]+: /, "")}${why}`, build: r.line.build, ...(t ? { temper: t } : {}) };
}

/**
 * What the player ordered by card (an attack, an offer accepted, a treaty proposed) stands whether or not the AI wrote
 * it down: any such move the reply left out is added, ahead of the rest. The AI still only narrates it.
 */
export function ownMoves(g, moves, actions, geo) {
  if (g.mode === "citizen") return moves;
  const add = [];
  for (const o of g.orders || []) {
    const n = actions.indexOf(o.text) + 1, verb = o.verb || "ATTACK";
    if (n && !moves.some((m) => m.country === g.player && m.verb === verb && (verb === "ATTACK" ? geo.find(m.target) : m.target) === o.target)) add.push({ action: n, country: g.player, verb, target: o.target, detail: o.detail || "" });
  }
  return [...add, ...moves];
}

const SAY = { WAR: "declare war on", PEACE: "make peace with", TREATY: "propose a treaty to", BREAK: "end the treaty with", ATTACK: "attack", GIVE: "hand over", PACT: "offer a pact of non-aggression to", TRIBUTE: "demand tribute of", CALL: "call to arms", POSTURE: "set the front against", BUILD: "build in" };
/**
 * The moves a reply wrote for the player's own country, in plain words, for the player to tick before the rules run:
 * [{i, text, card}], i the move's place in the list. card: the player ordered it by card, so it stands either way.
 */
export function reviewMoves(g, moves, actions, geo) {
  if (g.mode === "citizen") return [];
  return moves.map((m, i) => ({ m, i })).filter(({ m }) => m.country === g.player && m.action >= 1 && SAY[m.verb]).map(({ m, i }) => {
    const id = geo.find(m.target), where = id ? geo.place(id).name : geo.known(m.target) ? geo.name(m.target) : m.target;
    const card = (g.orders || []).some((o) => (o.verb || "ATTACK") === m.verb && o.target === (id || m.target));
    return { i, card, text: `${SAY[m.verb][0].toUpperCase()}${SAY[m.verb].slice(1)} ${where}${m.detail ? ` (${m.detail})` : ""}, from action ${m.action}${actions[m.action - 1] ? `: "${actions[m.action - 1].slice(0, 80)}"` : ""}` };
  });
}
/** A reply with the moves the player unticked taken out, each named among what was left out. off: places in the list. */
export const untick = (r, list, off) => ({ ...r, moves: r.moves.filter((_, i) => !off.includes(i)), dropped: [...r.dropped, ...list.filter((x) => off.includes(x.i)).map((x) => `a move you did not mean: ${x.text}`)] });

/** Lines for the prompt: wars, treaties, offers, relations, land that has changed hands, and last turn's receipt. */
export function worldFacts(g, geo, near = []) {
  // a long game has hundreds of treaties: the prompt names the player's own and those among its neighbours, enemies
  // and partners, twelve of each (the player's own before any other, then the newest), and counts the rest, so the list is no longer at turn 200 than at turn 20
  const me = g.player, close = new Set([me, ...near, ...warsOf(g, me), ...treatiesOf(g, me).map((t) => t.with)]);
  const shown = (list, say) => {
    const hit = list.filter((x) => { const [a, b] = x.pair.split("|"); return a === me || b === me || (close.has(a) && close.has(b)); }).sort((x, y) => x.pair.split("|").includes(me) - y.pair.split("|").includes(me)).slice(-12);
    return `${hit.map(say).join(", ") || "none"}${list.length > hit.length ? `${hit.length ? ", and" : " near the player;"} ${list.length - hit.length} more elsewhere` : ""}`;
  };
  const wars = shown(g.wars, (w) => `${w.pair.replace("|", "-")} since ${w.since}`), treaties = shown(g.treaties, (t) => `${t.pair.replace("|", "-")} ${t.kind}`);
  const truces = Object.keys(g.truce || {}).filter((k) => k.split("|").includes(me)).map((k) => others(k, me)).filter((c) => truceUntil(g, me, c)).map((c) => `${c} ${truceUntil(g, me, c)}`);
  const land = Object.entries(g.owners), mine = land.filter(([id, c]) => close.has(c) || close.has(geo.place(id).country)).slice(-8), far = land.length - mine.length;
  const moved = mine.map(([id, c]) => `${id} ${geo.place(id).name}: held by ${c}, taken from ${geo.place(id).country}`);
  // last turn's receipt: the player's own lines first, twelve at most, and an attack without its numbers (the story tells it in words)
  const rec = g.log[g.log.length - 1]?.receipt || [], own = (r) => r.country === me || r.press || r.call || r.incident || r.offer || r.asks?.[1] === me, told = [...rec.filter(own), ...rec.filter((r) => !own(r))].slice(0, 12); // keyless hook: what presses the player is told first
  return [
    ...(g.facts || []).map((f) => `- Told by the Game Master, and true: ${f.text}`),
    ...(g.leaks || []).filter((l) => l.turn === g.turn).map((l) => `- Leaked: ${l.name}, an unhappy adviser of the player, told the press about the player's plans. Papers may report it.`),
    `- Wars: ${wars}`,
    `- Treaties: ${treaties}`,
    ...(truces.length ? [`- Truces with the player's country (war between them is refused until): ${truces.join(", ")}`] : []),
    `- Offers waiting for the player: ${g.offers.map((o) => `${o.from} ${o.kind}${o.terms?.length ? ` (${termsWords(o.terms, geo)})` : ""}`).join(", ") || "none"}`,
    ...comeLines(g, geo),
    ...warLines(g, geo, close),
    ...growthLines(g, geo, near),
    ...relationLines(g),
    `- Land that has changed hands${far ? ` (and ${far} more provinces elsewhere)` : ""}: ${moved.length ? "" : "none near the player"}`, ...moved.map((l) => `  - ${l}`),
    "", "RECEIPT (what the rules decided last turn)",
    ...(told.length ? told.map((r) => `- ${r.ok ? "" : "refused: "}${r.check ? r.text.replace(/ \(might [^)]*\)/, "") : r.text}`) : ["- nothing yet"]),
    ...(rec.length > told.length ? [`- and ${rec.length - told.length} more decisions elsewhere`] : []),
  ];
}

/**
 * Story rules 13 (ruling 180): the player's fronts and the weight on each side of them, the war score of the wars near the
 * player with its parts, and the land held in war near it. The story tells marches; only the rules place armies, take
 * land and set terms.
 */
export function warLines(g, geo, close = new Set([g.player])) {
  if (!g.wars.length) return [];
  const me = g.player, code = (c) => c, out = [];
  if (g.mode !== "citizen" && warsOf(g, me).length) {
    const p = placeWeight(g, geo, me), say = p.fronts.map((f) => { const t = placeWeight(g, geo, f.foe).fronts.find((x) => x.foe === me); return `${frontLine(f, p.weight, code)}; ${f.foe} faces it with ${postureWord(t?.posture || "thin")} (${t?.weight || 0})`; });
    out.push(`- Fronts of the player's country (army weight ${p.weight}; the player sets them by POSTURE, else its generals do): ${say.join("; ") || "no land or sea touches an enemy yet"}`);
  }
  const scores = g.wars.filter((w) => w.pair.split("|").some((c) => close.has(c))).slice(0, 6).map((w) => { const [a, b] = w.pair.split("|"), s = warScore(g, a, b, geo); return `${a}-${b}: ${a} ${s.score > 0 ? "+" : ""}${s.score}${s.parts.length ? ` (${s.parts.map(([l, n]) => `${l} ${n > 0 ? "+" : ""}${n}`).join(", ")})` : ""}`; });
  if (scores.length) out.push(`- War score, from the first side named (peace terms are priced in it; only the rules and the player set terms): ${scores.join("; ")}`);
  const held = heldList(g).filter((h) => close.has(h.by) || close.has(h.of)), shown = held.slice(-8);
  if (held.length) out.push(`- Held in war, not owned: it goes home at peace unless the terms name it${held.length > shown.length ? ` (and ${held.length - shown.length} more near the player)` : ""}:`, ...shown.map((h) => `  - ${h.id} ${geo.place(h.id)?.name || h.id}: held by ${h.by} since ${h.since}, owned by ${h.of}`));
  return out;
}

/**
 * Story rules 14 (ruling 182): the player's coin and projects, and the tempers and aims of its neighbours and enemies, so
 * the story writes them in character. Only the rules begin, finish and pay for a project.
 */
export function growthLines(g, geo, near = []) {
  if (!g.ledgers && !g.tempers) return [];
  const me = g.player, out = [], l = g.ledgers?.[me], word = (k) => (k === "army" ? "the army raised" : k === "fleet" ? "a fleet" : k === "fort" ? "a fort" : "works");
  if (l && g.mode !== "citizen") {
    const run = l.running.map((r) => `${word(r.kind)}${r.id ? ` in ${r.id} ${geo.place(r.id)?.name || ""}` : ""}, due ${dueDate(r.due)}`);
    out.push(`- Projects of the player's country (coin ${l.coin} of 20; begun by a BUILD move, finished by the rules): ${run.join("; ") || "none under way"}${l.army ? `; army raised +${l.army}` : ""}${l.fleet ? "; a fleet built" : ""}`);
  }
  const who = [...new Set([...near, ...warsOf(g, me)])].filter((c) => temperOf(g, c)).sort().slice(0, 10);
  if (who.length) out.push(`- Tempers of the countries near the player (fixed by the rules; write them in character, never change them): ${who.map((c) => `${c} ${TEMPERS[temperOf(g, c)].words} (${TEMPERS[temperOf(g, c)].why}), aim ${AIM_TITLES[aimOf(g, c)] || aimOf(g, c)}`).join("; ")}`);
  return out;
}
const dueDate = (m) => `${String(Math.floor(m / 12)).padStart(4, "0")}-${String((m % 12) + 1).padStart(2, "0")}`;
/**
 * Story rules 14: what the country card shows of a country's temper and aim ({temper, aim, have, need, line}), or null
 * for a country with none. counts(c, aim): {have, need}, rivals.js aimView (passed in: rivals.js imports this file).
 */
export function temperView(g, geo, c, counts = null) {
  const temper = temperOf(g, c), aim = aimOf(g, c);
  if (!temper) return null;
  const n = counts ? counts(c, aim) : {}, title = AIM_TITLES[aim] || "";
  return { temper, aim, ...n, words: TEMPERS[temper].words, why: TEMPERS[temper].why, line: temperLine(temper, title, n.have, n.need) };
}

/**
 * Story rules 12: for each war the player's country fights (three at most), how its partners would answer a call, by
 * their sums. The story may have them weigh it; only a CALL move asks, and only the rules answer.
 */
export function comeLines(g, geo) {
  if (g.mode === "citizen") return [];
  const me = g.player;
  return warsOf(g, me).sort().slice(0, 3).map((e) => [e, whoWouldCome(g, geo, me, e)]).filter(([, list]) => list.length)
    .map(([e, list]) => `- If the player's country called its partners against ${e} (a CALL move): ${comeWords(list, (c) => c)}${joined(g, me, e) ? "; but this war was joined at a partner's call, so nobody can be called into it" : ""}`);
}

/**
 * The provinces worth naming in the prompt, most useful first, each tagged with why it is there:
 * both sides of every front the player fights on (by land and across narrow seas); an enemy's coast when a war has
 * no shared border; the player's heartland; land borders, then sea crossings, with a few provinces of each neighbour; other wars' fronts;
 * then the rest of the player's land. At most `cap` lines. geo.home(code) names a country's largest province.
 */
export function placesFor(g, geo, all, cap = 90) {
  const me = g.player, tag = new Map(), add = (id, why) => { if (!tag.has(id)) tag.set(id, why); };
  const near = (id) => [...geo.neighbours(id), ...(geo.across?.(id) || [])];
  const mine = all.filter((id) => geo.owner(id) === me);
  const front = (a, b) => {
    let touch = false;
    for (const id of all) if (holderOf(g, geo, id) === a) for (const n of near(id)) if (holderOf(g, geo, n) === b) { add(id, "front"); add(n, "front"); touch = true; }
    return touch;
  };
  for (const enemy of warsOf(g, me)) if (!front(me, enemy)) for (const id of all) if (holderOf(g, geo, id) === enemy && geo.coastal(id)) add(id, "enemy coast");
  const home = geo.home?.(me); if (home) add(home, "heartland");
  // land borders before sea crossings, and no neighbour fills the list on its own: at most four provinces each
  // by land and two each across the sea
  const shown = new Map(), beyond = (n, most, why) => { const o = geo.owner(n), k = `${why}:${o}`; if ((shown.get(k) || 0) >= most || tag.has(n)) return; shown.set(k, (shown.get(k) || 0) + 1); add(n, why); };
  for (const id of mine) if (geo.neighbours(id).some((n) => geo.owner(n) !== me)) { add(id, "land border"); for (const n of geo.neighbours(id)) if (geo.owner(n) !== me) beyond(n, 4, "over the border"); }
  for (const id of mine) if ((geo.across?.(id) || []).some((n) => geo.owner(n) !== me)) { add(id, "coast"); for (const n of geo.across(id)) if (geo.owner(n) !== me) beyond(n, 2, "across the sea"); }
  for (const w of g.wars) { const [a, b] = w.pair.split("|"); if (a !== me && b !== me) front(a, b); }
  for (const id of mine) add(id, "own land");
  return [...tag].slice(0, cap).map(([id, why]) => `- ${id} ${geo.place(id).name} (${geo.owner(id)}${g.held?.[id] ? `, held by ${g.held[id].by}` : ""}; ${why})`);
}

// ---- the attack, on the check (ruling 124, step M0) ----
// chance = 50 + 10 x (attacker's might - defender's might) + approach + up to four named parts: the commander
// (2 a point of command), the ground (its own land +15, land it claims +10), the crossing (narrow sea -5, open sea
// -10) and the trusted adviser's counsel (at most 5 either way). Held between 10 and 75. Clean: taken. Costly:
// taken, but the army is spent for the turn. Failed: thrown back.
export const APPROACHES = {
  steady: [0, "no edge and no price"],
  bold: [10, "+10, but if it fails the commander loses one favour"],
  patient: [10, "+10, but it uses two of the turn's attacks"],
};
export const GENERALS = 3; // a country's own generals, unnamed: command 3 of 5
/** A council member's command, 1 to 5: dealt by rule from the game's seed and their name, never by the AI. */
export const commandOf = (g, m) => draw100(g.seed, `command:${m.name}`) % 5 + 1;
/** The turn's name in every draw. A turn played again after a take-back draws fresh numbers, on a numbered line. */
export const turnKey = (g) => (g.branch ? `${g.turn}b${g.branch}` : g.turn);
const offer = (g, from, kind, terms) => { if (!g.offers.some((o) => o.from === from && o.kind === kind)) g.offers.push({ from, kind, date: g.date, ...(terms ? { terms } : {}) }); };
const seated = (g) => g.mode !== "citizen" && g.council ? Object.entries(g.council.seats).filter(([, m]) => m) : [];
/** Who may lead the player's attacks: council members (the war seat in role, others at -10), or the generals. */
export const commanders = (g) => [...seated(g).filter(([, m]) => !unfit(g, m.name)).map(([seat, m]) => ({ seat, name: m.name, command: commandOf(g, m), off: seat !== "war" })), { seat: "generals", name: "its generals", command: GENERALS, off: false }];
function commanderFor(g, c, seat) {
  const list = c === g.player ? commanders(g) : [], named = list.filter((x) => x.seat !== "generals");
  const pick = list.find((x) => x.seat === seat) || named.find((x) => x.seat === "war") || list.find((x) => x.seat === "generals");
  return pick || { seat: "generals", name: "its generals", command: GENERALS, off: false };
}
/**
 * How a country could reach a province: "land", "strait", "sea", or "" when it cannot. Story rules 13: from land it
 * stands in. Story rules 15, after the beta-3 cold review (Capo 4): in a war it joined at a partner's call (the war's
 * `join`), neither side crosses open sea: a partner fights where its land, or a narrow sea, meets the enemy's, so a
 * great power called in from the far side of the world takes no land there.
 */
function reach(g, geo, c, id) {
  if (geo.neighbours(id).some((n) => holderOf(g, geo, n) === c)) return "land";
  if ((geo.across?.(id) || []).some((n) => holderOf(g, geo, n) === c)) return "strait";
  if (joinedWith(g, geo, c, id)) return "";
  return geo.coastal(id) && (mightOf(geo, c) >= 6 || (g.ledgers?.[c]?.fleet || 0) >= 1) && geo.hasCoast(c) ? "sea" : ""; // story rules 14: or a fleet built
}
/** The war between `c` and whoever stands in `id`, when it was joined at a call (story rules 15, beta-3 review Capo 4). */
const joinedWith = (g, geo, c, id) => { const w = g.wars.find((x) => x.pair === pair(c, holderOf(g, geo, id))); return w?.join ? w : null; };

/**
 * Everything the attack check will use, before it is made: the same numbers the preview shows and the rules roll.
 * order: {seat, approach} from the player's attack order, or {} for the default (war seat or generals, steady).
 * Returns {ok: false, why} when the attack cannot be made at all.
 */
export function attackPlan(g, geo, c, id, order = {}, most = Infinity, weigh = null) {
  const o = holderOf(g, geo, id), place = geo.place(id).name;
  if (o === c) return { ok: false, why: `${place} is already ${geo.owner(id) === c ? "its own" : "held by it"}` };
  if (!atWar(g, c, o)) return { ok: false, why: `attack on ${place} refused: not at war with ${geo.name(o)}, which holds it` };
  if (most < 1) return { ok: false, why: `attack on ${place} refused: one push a month on each front, and this front's next push is due ${nextPush(g, c, o) || "next month"}` };
  const way = reach(g, geo, c, id);
  const joinedW = !way && joinedWith(g, geo, c, id);
  if (joinedW) return { ok: false, why: `attack on ${place} refused: it touches no land ${geo.name(c)} holds and no narrow sea joins them, and in a war joined at ${geo.name(joinedW.join)}'s call no side crosses open sea` };
  if (!way) return { ok: false, why: `attack on ${place} refused: it touches no land ${geo.name(c)} holds, no narrow sea joins them, and ${geo.name(c)} cannot cross open sea in strength` };
  let approach = APPROACHES[order.approach] && c === g.player && g.mode !== "citizen" ? order.approach : "steady", note = "";
  if (approach === "patient" && most < 2) { approach = "steady"; note = " (the turn is too short to be patient)"; }
  const boss = commanderFor(g, c, order.seat), own = geo.place(id).country === c || geo.owner(id) === c;
  // story rules 13: +5 a point of weight over the defender's on this front; an ordered attack is the front's main effort
  const weight = weigh || pushBonus(g, geo, c, o, c === g.player && g.mode !== "citizen" && order.target ? { main: o } : {});
  const counsel = c === g.player && g.mode !== "citizen" ? adviceFor(g) : null;
  const parts = [
    [`${boss.seat === "generals" ? "its generals" : `commander ${boss.name}`}${boss.off ? ", out of role" : ""}`, 2 * boss.command - (boss.off ? 10 : 0)],
    own ? ["its own land", 15] : geo.claims?.(id, c) ? ["land it claims", 10] : ["", 0],
    way === "sea" ? ["by open sea", -10] : way === "strait" ? ["across a narrow sea", -5] : ["", 0],
    counsel ? [`${counsel.member.name}'s counsel`, counsel.nudge] : ["", 0],
    weight,
    ...(battlePart(g, c) ? [battlePart(g, c)] : []), // Destiny, full reach (ruling 189.6): the act's pressure, shown among the parts
    // story rules 14: -5 a level of forts, counted here only (never in fronts.js), and after the ceiling of 75, so a fort
    // always lowers the chance shown (owner, "forts after the ceiling")
    [...fortPart(g.dev?.[id]?.forts), AFTER],
  ];
  const plan = { mission: `attack:${id}:${c}`, checkpoint: "battle", person: boss.name, who: boss.name, role: "commander", skill: strengthOf(g, geo, c), difficulty: strengthOf(g, geo, o), approach: [approach, APPROACHES[approach][0]], parts };
  return { ok: true, plan, chance: chanceOf(plan).chance, owner: o, place, way, boss, counsel, approach, note, cost: approach === "patient" ? 2 : 1 };
}

// ---- the front's tempo (story rules 12, ruling 181.4): one push a month on each front ----
// Each side of each war may push once a calendar month, whatever the length of the turn: a week's turn may bring
// none, six months' up to six. After a costly victory a country other than the player's rests a month; after two
// victories running on one front it regroups for a month. The player's own army is spent for the turn by a costly
// victory, as before.
export const TEMPO = { rest: 2, run: 2 };
const warOf = (g, a, b) => g.wars.find((w) => w.pair === pair(a, b));
/** The day `c` may next push on its front with `foe`: "" when it may push at once. */
export const nextPush = (g, c, foe) => warOf(g, c, foe)?.next?.[c] || "";
/** How many pushes `c` may make on its front with `foe` in a stretch from `from` up to (not on) `to`: 0 or more. */
export function frontPushes(g, c, foe, to, from = g.date) {
  if (!warOf(g, c, foe)) return 0;
  let at = nextPush(g, c, foe) > from ? nextPush(g, c, foe) : from, n = 0;
  while (at < to) { n++; at = plusMonths(at, 1); }
  return n;
}

function attack(g, m, geo, { attacks, spent, from = g.date, to = stopOf(g.date, 1) }) {
  const c = m.country, id = geo.find(m.target);
  if (!id) return { ok: false, why: `attack on "${m.target}" refused: it is not a province on the map` };
  const order = c === g.player && g.mode !== "citizen" ? (g.orders || []).find((x) => x.target === id) || {} : {};
  const o = holderOf(g, geo, id), w = warOf(g, c, o), key = `${c}>${o}`;
  const left = w ? frontPushes(g, c, o, to, from) : 1;
  const a = attackPlan(g, geo, c, id, c === g.player && g.mode !== "citizen" && !m.push ? { ...order, target: id } : order, left); // an order is the front's main effort
  if (!a.ok) return a;
  if (spent[c]) return { ok: false, why: `attack on ${a.place} refused: its army is spent after a costly victory this turn` };
  // the push is made on the front's next free day, and counted by its calendar month
  const slot = nextPush(g, c, o) > from ? nextPush(g, c, o) : from;
  attacks[key] = (attacks[key] || 0) + a.cost;
  // Destiny, light or full reach: a thrown-back push of the player's may spend an armour charge, said on the receipt
  const mine = c === g.player && g.mode !== "citizen", beat = { ...check(g.seed, { ...a.plan, turn: monthKey(g, slot) }) }, armoured = mine ? battleArmour(g, c, beat) : "", won = beat.band !== "failed";
  if (a.counsel) record(a.counsel, won);
  const from_ = a.way === "sea" ? " from the sea" : a.way === "strait" ? " across the strait" : "", how = `(${checkLine(beat, "might")})${a.note}${armoured}`;
  // story rules 15 (ruling 185): a push its weight alone would not make says its reason first: "presses with a reason (it claims Brest): attacks ..."
  const lead = m.reason && m.push ? `presses with a reason (${m.reason}): ` : "";
  const also = [];
  // the front's next push: a month on (two for a patient attack); a country other than the player's rests or regroups
  const run = won ? (w.run?.[c] || 0) + 1 : 0, rests = !mine && won && (beat.band === "costly" || run >= TEMPO.run);
  // slower fronts (owner, amending ruling 180): main effort (an order, or the posture) every month, press every second
  // month, and a push thrown back rests a month more
  const stance = m.push?.[2] || (mine && !m.push ? "main" : placeWeight(g, geo, c).fronts.find((f) => f.foe === o)?.posture), soil = standsOn(g, geo, o, c), every = Math.max(a.cost, m.reason && m.push ? FRONT.reason : everyOf(stance, soil) || 1); // on its own soil, press pushes monthly; story rules 15: a front pressed with a reason, every third month
  const gap = Math.max(rests ? TEMPO.rest : 0, every) + (won ? 0 : FRONT.rest);
  w.next = { ...(w.next || {}), [c]: plusMonths(slot, gap) };
  w.run = { ...(w.run || {}), [c]: rests ? 0 : run };
  const pause = !won ? `; it rests a month, and pushes again from ${w.next[c]}` : rests ? (beat.band === "costly" ? "; its army rests a month after the cost" : "; after two victories running it regroups for a month") : m.reason && m.push ? `; with a reason, it pushes again from ${w.next[c]}` : every === 2 ? `; pressing, it pushes again from ${w.next[c]}` : stance === "press" && soil ? `; on its own soil, it pushes again from ${w.next[c]}` : "";
  if (beat.band === "failed" && a.approach === "bold" && a.boss.seat !== "generals") also.push(...blame(g, a.boss.seat));
  // story rules 13: the war score counts clean wins and attacks thrown back
  const tally = (k) => { w[k] = { ...(w[k] || {}), [c]: (w[k]?.[c] || 0) + 1 }; };
  if (!won) { tally("lost"); return { ok: true, why: `${lead}attacks ${a.place}${from_} and is thrown back ${how}${pause}`, check: beat, also, at: id }; }
  if (beat.band === "clean") tally("won");
  if (beat.band === "costly" && mine) spent[c] = true;
  countTaken(g, c, o);
  // story rules 12: the first of a country's starting provinces to fall in a war brings its partners a second call, uncalled
  const home = startOwner(g, geo, id) === o && !joined(g, c, o) && !w.asked?.[o];
  // story rules 13 (ruling 180.2): a province taken is held, not owned; land of its own taken back is simply free again
  const legal = geo.owner(id), freed = legal === c;
  g.held ||= {};
  if (freed) delete g.held[id];
  else g.held[id] = { by: c, of: legal, since: slot, worth: g.held[id]?.of === legal ? g.held[id].worth : worthOf(g, geo, id), map: geo.place(id).country };
  if (home) {
    w.asked = { ...(w.asked || {}), [o]: slot };
    also.push(...askAgain(g, geo, o, c, slot));
  }
  // a country with every province held gives in at once: each country holding its land keeps held land up to 100
  if (!freed && geo.known(legal) && geo.holds(legal) > 0 && freeLand(g, geo, legal) === 0) also.push(...capitulate(g, geo, legal, slot));
  // story rules 14 (plan 1.3): a province taken by a costly win loses a level of works
  const sack = beat.band === "costly" && (g.dev?.[id]?.works || 0) > 0;
  if (sack) g.dev = { ...g.dev, [id]: sacked(g.dev[id]) };
  const price = beat.band === "costly" ? (mine ? ", but its army is spent for the turn" : ", at a cost") : " cleanly", sackWords = sack ? `; its works are sacked (works ${g.dev[id].works})` : "";
  const what = freed ? `and takes it back, its own land, from ${geo.name(o)}${price}` : `and takes it from ${geo.name(o)}${price}, to hold until a peace`;
  return { ok: true, why: `${lead}attacks ${a.place}${from_} ${what} ${how}${pause}${sackWords}`, also, at: id, check: beat, fact: ["took", c, o, 1], ...(freed ? { freed: id } : { held: { id, by: c, of: legal } }), ...(sack ? { sacked: id } : {}) };
}
/** A country with no free land gives in: peace with each country standing on its land, which keeps held land up to 100. */
function capitulate(g, geo, c, date) {
  const out = [], holders = [...new Set(heldList(g, c).filter((h) => h.of === c && h.by !== c).map((h) => h.by))].filter((x) => atWar(g, x, c));
  for (const by of holders) {
    const terms = ruleTerms(g, geo, by, c, 100, { cap: false }), p = makePeace(g, geo, by, c, { terms, how: "capitulation", date, text: `${geo.name(c)}: every province it has is held, and it gives in to ${geo.name(by)}: ${termsWords(capTerms(g, geo, terms).terms, geo)}` });
    for (const l of p.lines) out.push(l);
  }
  if (geo.holds(c) === 0) out.push(fallen(g, geo, c));
  return out;
}
/** The first home province lost: every partner of `caller` free to come is asked again; the player's is sent a call to arms. */
function askAgain(g, geo, caller, enemy, now) {
  const out = [], me = g.mode === "citizen" ? "" : g.player;
  for (const p of callable(g, geo, caller, enemy)) {
    if (p === me) {
      if (g.call) continue;
      g.call = { from: caller, on: enemy, since: now };
      g.called = { ...(g.called || {}), [`${caller}>${enemy}`]: now };
      g.calls = { ...(g.calls || {}), [`${caller}>${p}>${enemy}`]: now };
      out.push({ text: `${geo.name(caller)}: losing its own land, calls on ${geo.name(me)} to join its war against ${geo.name(enemy)}; it is for you to answer`, country: caller, press: "call", call: ["asks", caller, enemy] });
      continue;
    }
    const r = answerCall(g, geo, caller, p, enemy, { now, why: "again" });
    if (r.ok) out.push(r.line);
  }
  return out;
}
/** A failed bold attack costs its commander one favour; at -3 they resign, as with any other loss of favour. */
function blame(g, seat) {
  const mbr = g.council.seats[seat];
  mbr.favour = Math.max(-3, mbr.favour - 1);
  const out = [`${mbr.name}: loses favour after the failed bold attack (favour ${mbr.favour})`];
  if (mbr.favour <= -3) {
    g.council.former.push({ ...mbr, seat, left: g.date, why: "resigned" });
    g.council.seats[seat] = null;
    if (g.council.trusted === seat) g.council.trusted = null;
    out.push(`${mbr.name}: resigns from your council`);
  }
  return out;
}

// ---- counsel and favour that act (rulings 54 and 56) ----

/**
 * The trusted adviser's word from last turn moves the player's attack chance by at most 5 in 100, a whole number:
 * skill x trust / 20, where skill is the one the rules dealt them (never a number from the AI) and trust is the percentage of times they have been right (60 until they have been tested
 * three times), rounded half up. Unclear advice moves nothing. An adviser who has turned against the player
 * (favour -2 or lower) shades their counsel, so it counts for half.
 */
export function adviceFor(g) {
  // the advice follows the person, not the seat: standing may have moved them to another seat since
  const last = g.log[g.log.length - 1], said = last?.advice;
  const member = said && Object.values(g.council?.seats || {}).find((m) => m && m.name === said.name);
  if (!member || said.word === "unclear") return null;
  const rec = member.record || { right: 0, n: 0 }, trust = rec.n >= 3 ? Math.floor((100 * rec.right) / rec.n) : 60;
  const size = Math.floor((commandOf(g, member) * trust * (member.favour <= -2 ? 1 : 2) + 100) / 200);
  return { member, word: said.word, nudge: (said.word === "favourable" ? 1 : -1) * size };
}
function record(counsel, wins) {
  const m = counsel.member, rec = m.record || { right: 0, n: 0 };
  m.record = { right: rec.right + ((counsel.word === "favourable") === wins ? 1 : 0), n: rec.n + 1 };
}

/** An adviser at favour -2 or lower may stall one of the player's moves that they dislike: an even chance. */
function stalledBy(g, m, i) {
  for (const [seat, member] of Object.entries(g.council?.seats || {})) {
    if (!member || member.favour > -2 || !member.hates.includes(m.verb)) continue;
    if (draw100(g.seed, `${turnKey(g)}:stall:${seat}:${i}`) <= 50) return member;
  }
  return null;
}

/** After a turn, an adviser at favour -2 or lower may leak the player's plans: a 40 percent chance each. */
export function leaks(g) {
  const out = [];
  for (const [seat, member] of Object.entries(g.council?.seats || {})) {
    if (member && member.favour <= -2 && draw100(g.seed, `${turnKey(g)}:leak:${seat}`) <= 40) out.push({ seat, name: member.name });
  }
  return out;
}
