// SPDX-License-Identifier: AGPL-3.0-or-later
// Actions in the player's own words, read by rule (rules version 8). No AI is asked: the words are matched against
// our own tables of keywords and synonyms, in this order, and the first that fits is acted on with a plain
// "Understood as ..." line, so the player always sees what the rules took from what they wrote.
//   1. The open event card: a choice whose words the action shares ("pay the dockers" is "Meet their pay"), or
//      "the first choice", "option 2". Two choices that fit equally are not guessed between: the player is asked.
//   2. An order the province cards give: war on a named country, an attack on a named province of an enemy, peace,
//      a treaty (trade, defence, alliance), a pact of non-aggression, the end of a treaty, a demand for a province.
//      The order is the same one the card would give, and the rules answer it the same way.
//   3. A policy at home, from a short table: taxes raised or cut, money for schools and hospitals, the army, the
//      police, public works, a cut in spending, a speech to the nation, an amnesty. Each moves two gauges a step (a
//      speech one) when the turn ends, through state.js as every gauge moves. One policy a turn; the same one
//      rests four turns.
// When nothing fits, the answer says so plainly and nothing is done.
import { answerCard, cardOf, choicesOf, fillCard } from "./events.js";
import { atWar, attackPlan, treatiesOf, treatyOf, warsOf } from "./worldrules.js";
import { demand } from "./crisis.js";
import { treatyName } from "./relations.js";

export const POLICY = { rest: 4 };
// [id, what it is called, the words that ask for it, its effects, the receipt's words]
export const POLICIES = [
  ["raisetax", "raise taxes", /\b(rais\w*|increas\w*|higher|hik\w*|put up)\b.*\btax\w*|\btax\w* (rise|increase|hike)/, { t: 1, s: -1 }, "taxes are raised"],
  ["cuttax", "cut taxes", /\b(cut\w*|lower\w*|reduc\w*|eas\w*|abolish\w*)\b.*\btax\w*|\btax (cuts?|relief)/, { t: -1, m: 1 }, "taxes are cut"],
  ["welfare", "spend on schools and hospitals", /\b(schools?|hospitals?|clinics?|welfare|pensions?|housing|health|education|teachers|doctors)\b/, { t: -1, s: 1 }, "money goes to schools and hospitals"],
  ["army", "strengthen the army", /\b(strengthen\w*|build\w* up|expand\w*|train\w*|equip\w*|moderni[sz]\w*|recruit\w*|rearm\w*|arm)\b.*\b(army|military|troops|forces|navy|air force|soldiers)\b|\bconscript\w*|\brearm\w*/, { t: -1, m: 1 }, "money goes to the army"],
  ["police", "put more police on the streets", /\b(crack\w* down|crackdown|police|curfew|martial law|law and order)\b/, { s: 1, m: -1 }, "the police are put on the streets"],
  ["works", "build roads, railways and bridges", /\b(roads?|railways?|rail|bridges?|ports?|infrastructure|public works|dams?|canals?)\b/, { t: -1, s: 1 }, "public works begin"],
  ["austerity", "cut spending", /\b(cut\w*|reduc\w*|trim\w*|slash\w*)\b.*\b(spending|budget|costs|expenses)\b|\bausterity\b|\bsave money\b|\bbalance the budget\b/, { t: 1, m: -1 }, "spending is cut"],
  ["speech", "speak to the nation", /\b(speech|address the (nation|country|people)|speak to the (nation|country|people)|broadcast|rally|propaganda)\b/, { m: 1 }, "the government speaks to the nation"],
  ["amnesty", "grant an amnesty", /\b(amnesty|pardon\w*|release (the )?(political )?prisoners|free (the )?prisoners)\b/, { s: 1, m: -1 }, "an amnesty is granted"],
];
const POL = new Map(POLICIES.map((p) => [p[0], p]));

// words that mean the same to the rules, the first standing for the rest
const SYN = [
  ["pay", "fund", "finance", "compensate", "money", "subsidise", "subsidize", "meet", "allowance", "bail"],
  ["close", "shut", "seal", "block", "ban"],
  ["open", "reopen", "welcome", "admit"],
  ["refuse", "reject", "decline", "deny", "rebuff", "no", "forbid", "veto"],
  ["accept", "agree", "grant", "allow", "approve", "yes", "bless", "take"],
  ["ignore", "nothing", "wait", "leave", "alone", "overlook", "away", "lie"],
  ["arrest", "jail", "imprison", "detain", "seize", "purge", "round"],
  ["hang", "execute", "shoot", "example"],
  ["pardon", "forgive", "amnesty", "spare"],
  ["dismiss", "sack", "fire", "remove", "replace", "oust"],
  ["army", "troops", "soldiers", "military", "general"],
  ["support", "back", "stand", "side", "defend"],
  ["tax", "taxes", "levy", "duty", "duties", "tariff"],
  ["sell", "export"],
  ["buy", "import", "purchase"],
  ["talk", "negotiate", "talks", "hear", "listen", "receive", "delegation", "envoy"],
  ["build", "construct"],
  ["inquiry", "investigate", "inquire", "probe", "question", "audit"],
  ["hush", "cover", "bury", "quiet", "quietly", "secret"],
  ["apology", "apologise", "apologize", "sorry"],
  ["parade", "show", "display", "celebrate", "ceremony"],
  ["laugh", "joke", "mock"],
  ["share", "joint", "jointly", "together"],
  ["claim", "demand"],
  ["exchange", "trade", "swap"],
];
const CANON = new Map(SYN.flatMap((list) => list.map((w) => [w, list[0]])));
const STOP = new Set("the a an to of and or with our we us them their they it its in on for by from as at be is are let i you your my this that all do some any more most so then but not into out up over".split(" "));
const stem = (w) => (w.length > 5 ? w.replace(/(ings?|ed|es|s)$/, "") : w.length > 3 ? w.replace(/s$/, "") : w);
const words = (t) => String(t).toLowerCase().replace(/[^a-z' ]+/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w));
const keys = (t) => new Set(words(t).map((w) => CANON.get(w) || CANON.get(stem(w)) || stem(w)));
const ORD = [/\b(first|1st|one)\b/, /\b(second|2nd|two)\b/, /\b(third|3rd|three)\b/, /\b(fourth|4th|four)\b/];

/** The open card's choice the words ask for: {k, label} or {tie: [labels]} or null. */
function cardMatch(g, geo, text) {
  const ev = g.event, c = ev && cardOf(ev.id);
  if (!c || g.mode === "citizen") return null;
  const list = choicesOf(g, geo, ev), low = text.toLowerCase();
  const num = low.match(/\b(?:choice|option|answer|choose|pick)\s*(?:number\s*)?(\d)\b/);
  const ord = /\b(choice|option|answer)\b/.test(low) ? ORD.findIndex((re) => re.test(low)) : -1, at = num ? Number(num[1]) - 1 : ord;
  if (at >= 0 && list[at]) return { k: list[at].k, label: list[at].label };
  // names alone do not answer a card ("offer Brazil an alliance" is not "buy grain from Brazil"): they only add to words that match
  const names = new Set(["foe", "rival", "ally", "me"].flatMap((s) => (ev.x[s] ? [...keys(geo.name(ev.x[s]))] : [])).concat(["prov", "border", "home"].flatMap((s) => (ev.x[s] && geo.place(ev.x[s]) ? [...keys(geo.place(ev.x[s]).name)] : [])))), want = keys(text);
  const scored = list.map((x) => {
    const own = [...keys(x.label)], hit = own.filter((w) => want.has(w) && !names.has(w)).length;
    return { x, n: hit ? hit + own.filter((w) => want.has(w) && names.has(w)).length : 0 };
  }).sort((a, b) => b.n - a.n);
  if (!scored[0] || scored[0].n < 1) return null;
  if (scored[1] && scored[1].n === scored[0].n) return { tie: scored.filter((s) => s.n === scored[0].n).map((s) => s.x.label) };
  return { k: scored[0].x.k, label: scored[0].x.label };
}

/** Every country on the map with land, and every province, by name: [[lower-case name, code or id]]. */
function namesOf(geo) {
  const ids = geo.all || [], owners = [...new Set(ids.map((id) => geo.owner(id)).filter(Boolean))];
  return {
    countries: owners.map((c) => [String(geo.name(c)).toLowerCase(), c]).filter(([n]) => n.length > 2).sort((a, b) => b[0].length - a[0].length),
    places: ids.map((id) => [String(geo.place(id)?.name || "").toLowerCase(), id]).filter(([n]) => n.length > 2).sort((a, b) => b[0].length - a[0].length),
  };
}
const said = (t, n) => new RegExp(`(^|[^a-z])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`).test(t);

/** The card order the words ask for: {order} or {demand: id} or {why} when the words name an order the rules refuse, or null. */
function orderMatch(g, geo, text) {
  if (g.mode === "citizen") return null;
  const me = g.player, low = text.toLowerCase(), { countries, places } = namesOf(geo);
  const country = countries.find(([n, c]) => c !== me && said(low, n))?.[1], place = places.find(([n]) => said(low, n))?.[1];
  const foes = warsOf(g, me), name = geo.name;
  if (/\b(peace|truce|cease-?fire|end the war|stop the war|terms)\b/.test(low) && !/\bnon-?aggression\b/.test(low)) {
    const c = country || (foes.length === 1 ? foes[0] : "");
    if (!c) return { why: foes.length ? "name the country to make peace with" : "you are at war with no one" };
    if (!atWar(g, me, c)) return { why: `you are not at war with ${name(c)}` };
    return { order: { text: `Propose peace to ${name(c)} (${c}).`, verb: "PEACE", target: c, detail: "" } };
  }
  if (/\b(non-?aggression|pact)\b/.test(low) && !/\btrade\b/.test(low)) {
    if (!country) return { why: "name the country to offer a pact of non-aggression to" };
    return { order: { text: `Propose a pact of non-aggression to ${name(country)} (${country}).`, verb: "PACT", target: country, detail: "" } };
  }
  if (/\b(end|break|cancel|tear up|leave|withdraw from|scrap)\b.*\b(treaty|alliance|agreement)\b/.test(low)) {
    if (!country || !treatyOf(g, me, country)) return { why: country ? `there is no treaty with ${name(country)} to end` : "name the country whose treaty you would end" };
    return { order: { text: `End our ${treatyOf(g, me, country).kind} treaty with ${name(country)}.`, verb: "BREAK", target: country, detail: "" } };
  }
  const kind = /\b(alliance|ally|allies)\b/.test(low) ? "alliance" : /\b(defen[cs]e|mutual protection)\b/.test(low) ? "defence" : /\btrade\b.*\b(treaty|deal|pact|agreement)\b|\b(treaty|agreement)\b/.test(low) ? "trade" : "";
  if (kind && !/\b(war|attack|invade)\b/.test(low)) {
    if (!country) return { why: `name the country to propose ${treatyName(kind)} to` };
    return { order: { text: `Propose ${treatyName(kind)} to ${name(country)} (${country}).`, verb: "TREATY", target: country, detail: kind } };
  }
  if (/\b(demand|claim)\b/.test(low) && place && geo.owner(place) !== me) return { demand: place };
  if (/\b(attack|invade|march on|march into|take|seize|capture|storm|assault)\b/.test(low) && place && geo.owner(place) !== me) {
    const c = geo.owner(place);
    if (!atWar(g, me, c)) return { order: { text: `Declare war on ${name(c)}.`, verb: "WAR", target: c, detail: "" }, note: `you are not at war with ${name(c)}, so first: war` };
    const p = attackPlan(g, geo, me, place, {});
    if (!p.ok) return { why: p.why || `${geo.place(place).name} cannot be attacked from where your army stands` };
    return { order: { text: `Attack ${geo.place(place).name} (${place}), steady.`, verb: "ATTACK", target: place, seat: "", approach: "steady" } };
  }
  if (/\b(war|attack|invade|declare war|go to war|march on|mobili[sz]e against)\b/.test(low) && country) {
    if (atWar(g, me, country)) return { why: `you are already at war with ${name(country)}; name a province of theirs to attack` };
    if (treatiesOf(g, me).some((t) => t.with === country)) return { why: `you are bound to ${name(country)} by treaty: end it first` };
    return { order: { text: `Declare war on ${name(country)}.`, verb: "WAR", target: country, detail: "" } };
  }
  return null;
}

/** The policy the words ask for: its row, or null. */
const policyMatch = (text) => POLICIES.find(([, , re]) => re.test(text.toLowerCase())) || null;

/**
 * What the rules make of an action in the player's own words, before anything is done:
 * {kind: "card" | "order" | "demand" | "policy" | "none", said, ...}. said is the plain line the player sees.
 */
export function readTyped(g, geo, text) {
  const t = String(text || "").trim().slice(0, 600);
  if (!t) return { kind: "none", said: "Nothing was written." };
  if (g.mode === "citizen") return { kind: "none", said: "As a citizen you do not command the country: with no AI, actions in your own words are not read." };
  const card = cardMatch(g, geo, t), ev = g.event, title = ev && cardOf(ev.id) ? fillCard(cardOf(ev.id).title, ev.x, geo, g) : "";
  if (card?.tie) return { kind: "none", said: `That could answer the card "${title}" as ${card.tie.map((l) => `"${l}"`).join(" or ")}. Choose one on the card, or write it more plainly.` };
  if (card) return { kind: "card", k: card.k, said: `Understood as your answer to "${title}": ${card.label}.` };
  const o = orderMatch(g, geo, t);
  if (o?.why) return { kind: "none", said: `Understood as an order, but the rules cannot give it: ${o.why}.` };
  if (o?.demand) return { kind: "demand", id: o.demand, said: `Understood as a demand: ${geo.place(o.demand).name}, of ${geo.name(geo.owner(o.demand))}.` };
  if (o?.order) return { kind: "order", order: { ...o.order, text: o.order.text }, said: `Understood as the order: ${o.order.text}${o.note ? ` (${o.note})` : ""}` };
  const p = policyMatch(t);
  if (p) {
    const last = g.policies?.[p[0]];
    if (Number.isInteger(last) && g.turn - last < POLICY.rest) return { kind: "none", said: `Understood as a policy (${p[1]}), but it was set ${g.turn - last === 0 ? "this turn" : `${g.turn - last} turn${g.turn - last > 1 ? "s" : ""} ago`}: the same policy rests ${POLICY.rest} turns.` };
    if (g.policy && g.policy.id !== p[0]) return { kind: "none", said: `Understood as a policy (${p[1]}), but one is already set this turn (${POL.get(g.policy.id)[1]}). Remove it first.` };
    return { kind: "policy", id: p[0], said: `Understood as a policy: ${p[1]}. When the turn ends: ${words2(p[3])}.` };
  }
  return { kind: "none", said: "Nothing in the rules matches that, so nothing is done. With no AI, the rules read answers to the open card, orders the province cards give (war, attack, peace, treaties, pacts, demands) and a few policies at home (taxes, schools and hospitals, the army, the police, public works, spending, a speech, an amnesty)." };
}
const GAUGE = { s: "stability", t: "treasury", m: "mandate" };
const words2 = (fx) => Object.entries(fx).map(([k, v]) => `${GAUGE[k]} ${v > 0 ? "+1" : "-1"}`).join(", ");

/**
 * Read the words and act on them: a card answered, an order given (into the turn's orders and actions, as a card
 * gives it), a demand made, a policy set. Returns what readTyped returned, with said changed when the rules refuse.
 */
export function takeTyped(g, geo, text) {
  const r = readTyped(g, geo, text), t = String(text || "").trim().slice(0, 600);
  if (r.kind === "card") { const no = answerCard(g, r.k); if (no) return { kind: "none", said: no }; }
  if (r.kind === "order") {
    const o = r.order, old = (g.orders || []).find((x) => x.verb === o.verb && x.target === o.target);
    g.actions = [...(g.actions || []).filter((x) => x !== old?.text), o.text];
    g.orders = [...(g.orders || []).filter((x) => x !== old), o];
  }
  if (r.kind === "demand") {
    const d = demand(g, geo, r.id, t);
    if (!d.ok) return { kind: "none", said: `Understood as a demand for ${geo.place(r.id).name}, but: ${d.why}` };
    g.actions = [...(g.actions || []), t];
  }
  if (r.kind === "policy") {
    if (g.policy) g.actions = (g.actions || []).filter((a) => a !== g.policy.text);
    g.policy = { id: r.id, text: t };
    g.actions = [...(g.actions || []), t];
  }
  return r;
}

/** The end of a turn: the policy set this turn is carried out, if its action still stands. Returns receipt lines with gauge pushes. */
export function settlePolicy(g, to, geo, actions = []) {
  const p = g.policy && POL.get(g.policy.id), me = g.player, lines = [];
  if (p && actions.includes(g.policy.text) && g.mode !== "citizen" && geo.holds(me)) {
    const why = `the policy: ${p[1]}`;
    g.policies = { ...(g.policies || {}), [p[0]]: g.turn };
    lines.push({ ok: true, country: me, text: `${geo.name(me)}: ${p[4]}; ${words2(p[3])}`, gauge: Object.entries(p[3]).map(([k, v]) => [me, k, Math.sign(v), why]), fact: ["policy", me, p[1]] });
  }
  delete g.policy;
  return lines;
}

/** The policy from a save: one known policy and its words, and when each was last set. */
export function keepTyped(s) {
  const p = s.policy, list = s.policies && typeof s.policies === "object" ? s.policies : {};
  return {
    policy: p && typeof p === "object" && POL.has(p.id) && typeof p.text === "string" ? { id: p.id, text: p.text.slice(0, 600) } : undefined,
    policies: Object.fromEntries(Object.entries(list).filter(([k, v]) => POL.has(k) && Number.isInteger(v))),
  };
}
