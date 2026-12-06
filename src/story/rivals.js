// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules-only turn: what other countries do when no AI proposed anything for them (the AI is down, or its reply
// held no moves for other countries). Small on purpose, and every threshold is written here:
//   attack: a country at war attacks the enemy province it has the best chance against, when that chance is 45 or
//     more; one side of each war a turn, three attacks at most;
//   war: only on a neighbour it stands at -2 or lower with, is at least 2 stronger than, has no treaty or truce
//     with, and only when it has no war already; one a turn at most, and then one time in four;
//   treaty: one country a turn asks a neighbour for the next treaty up, one that would say yes; beyond
//     trade, only while one of the two is at war (blocs form around wars, not in a quiet world).
//   pact (round three, ruling 149): one country a turn, three times in ten, asks one neighbour it has no treaty
//     with for a pact of non-aggression, when the answer would be yes (pacts.js: the trade sum, +1 for a neighbour
//     both fear, needing 1). A country never declares war by rule on one it has a pact with;
//   tribute: three times in ten, one country that is steady at home demands a yearly tribute of a weaker neighbour
//     in trouble (at war, or shaken at home) that would pay (pacts.js: needing 4); never of one it has a treaty with.
//   The player's country is asked like any other, and answers for itself (ruling 154): a pact comes as an offer
//     card, and tribute as a demand card, only when the sum says the country would pay and no demand was refused
//     in the last two years.
// How restless the world is can be set for a game (PACE): calm, lively (the numbers above) or stormy. It changes
// how often a war, a pact, a demand for tribute and a crisis come, and nothing else.
// Peace needs no proposal: wars end by rule at the end of every turn (war.js).
// These are proposals like the AI's own: the same rules judge each one and write its receipt line. Which country
// moves is drawn from the game's seed and the turn, so a turn replays.
// Story rules 12 (ruling 181.4): one clock. Everything above is drawn once a calendar month, not once a turn: a turn of
// six months draws six times, a week's turn draws only when it reaches a new month (worldrules.js applyMoves runs the
// months). An enemy does not strike every month: each front pushes at most once a month, and after a costly victory
// the attacker rests a month, after two victories running it regroups for a month (worldrules.js). Among provinces
// it has the same chance against, it prefers its own lost land, then land it claims, then one drawn from the seed,
// never the first on the map. And a country at war calls a partner, one a month, when the partner would answer yes
// (allies.js); never the player's country, which is called to arms by pressure.js.
// Story rules 13 (ruling 180.1): the attacks come from fronts. Each country's generals place its army weight by rule
// (fronts.js), and every front on press or main effort pushes once a calendar month, on both sides of a war, the
// player's country too unless the player holds that front. The cap of three attacks a month and the one side a war
// are gone; a front the generals cannot press (more than one weaker, and no own land to take back) holds.
// Story rules 14 (ruling 182.4): the leading countries and the player's neighbours have a temper and an aim. Each month
// every tempered country weighs one intent (a war, a demand for tribute, a treaty or a project: tempers.js intentOf) and
// the six most pressing become moves, each named by its temper on the receipt. A war still waits for the pace's draw,
// and passes the temper's own bar (warGate: how bitter, how much stronger; a Revanchist counts land that was its own);
// a demand for tribute waits for the pace's draw too. A country with no temper moves by the draws above, as before.
// Story rules 15 (ruling 185, "Rivals with a reason act"): a rival at war with a clear reason (a claim, a cause the rules
// keep, a war declared on it, or the aim A greater country) presses that front every third month even without the
// weight lead of 3 (fronts.js reasonFor), the reason on the receipt; and a country given a cause for war sometimes
// declares, the cause on the receipt (below, `cause` in PACE).
import { hash32 } from "./line.js";
import { treatyAnswer } from "./relations.js";
import { gaugeOf } from "./state.js";
import { mayDun, pactAnswer, pactOf } from "./pacts.js";
import { monthKey, plusMonths, strength, strengthOf, truceUntil } from "./war.js";
import { atWar, attackPlan, nextPush, treatyOf, turnKey, warsOf } from "./worldrules.js";
import { callAnswer, joined, mayCall, startOwner } from "./allies.js";
import { FRONT, holderOf, placeWeight, pushBonus, standsOn } from "./fronts.js";
// story rules 14 (ruling 182.4): tempers and aims (tempers.js) and projects (develop.js), read here by the same rules
import { aimCount, intentOf, pressing, rivalBuild, warGate } from "./tempers.js";
import { aimOf, ownedIds, temperOf, worksNow } from "./growth.js";

// odds and attacks: story rules 12's threshold and monthly cap, kept for older callers; rules 13 pushes by posture (fronts.js)
export const RIVALS = { odds: 45, attacks: 3, grudge: -2, edge: 2, war: 25, treaties: 2, cause: 4 }; // treaties: two asks a month (story rules 12, tuned)
// How restless the world is. war, pact, tribute, crisis: the chance out of 100, each turn, of a war by rule, a
// pact, a demand for tribute, and a crisis opened by the rules (crisis.js). grudge and edge: how bitter a pair must
// be, and how much stronger the one that declares, before a war by rule.
export const PACE = {
  calm: { title: "Calm", says: "wars, pacts and crises come rarely", war: 10, grudge: -2, edge: 2, pact: 15, tribute: 15, crisis: 25, cause: 2 },
  lively: { title: "Lively", says: "the world as the rules were tuned", war: RIVALS.war, grudge: RIVALS.grudge, edge: RIVALS.edge, pact: 30, tribute: 30, crisis: 50, cause: RIVALS.cause },
  stormy: { title: "Stormy", says: "old grudges come to war sooner, and crises come often", war: 50, grudge: -1, edge: 1, pact: 45, tribute: 50, crisis: 75, cause: 8 },
};
// story rules 15: a cause kept by the rules counts for five years (state.js)
const CAUSE = { months: 60 };
export const paceOf = (g) => (PACE[g?.pace] ? g.pace : "lively");
const rate = (g, k) => PACE[paceOf(g)][k];
/** The chance a crisis opens by rule in a turn, for crisis.js. */
export const crisisChance = (g) => rate(g, "crisis");
/** Set how restless the world is; returns the words to say. */
export function setPace(g, k) { if (!PACE[k]) return ""; if (k === "lively") delete g.pace; else g.pace = k; return `The world is now ${PACE[k].title.toLowerCase()}: ${PACE[k].says}.`; }
/** The pace from a save: one of the three, or the default. */
export const keepPace = (s) => ({ pace: PACE[s?.pace] && s.pace !== "lively" ? s.pace : undefined });
const NEXT = { "": "trade", trade: "defence", defence: "alliance" };

/** Which countries touch which by land: Map(code -> sorted codes). geo.all lists every province id. */
export function borders(geo) {
  const near = new Map();
  for (const id of geo.all || []) { const o = geo.owner(id); for (const n of geo.neighbours(id)) { const p = geo.owner(n); if (p !== o) near.set(o, (near.get(o) || new Set()).add(p)); } }
  return new Map([...near].sort(([a], [b]) => (a < b ? -1 : 1)).map(([c, set]) => [c, [...set].sort()]));
}

/**
 * The enemy province a country has the best chance against: {id, chance}, or null when it can reach none. Ties go to
 * its own lost land, then land it claims, then a draw from the seed and `key` (story rules 12; before, the first on the map).
 */
export function bestAttack(g, geo, c, foe, order = {}, key = turnKey(g), weigh = pushBonus(g, geo, c, foe)) {
  let best = null;
  const rank = (id) => [startOwner(g, geo, id) === c ? 2 : geo.claims?.(id, c) ? 1 : 0, hash32(g.seed, `${key}:aim:${c}:${id}`)];
  for (const id of geo.all || []) {
    if (holderOf(g, geo, id) !== foe) continue;
    const a = attackPlan(g, geo, c, id, order, Infinity, weigh);
    if (!a.ok) continue;
    const r = rank(id);
    if (!best || a.chance > best.chance || (a.chance === best.chance && (r[0] > best.r[0] || (r[0] === best.r[0] && r[1] > best.r[1])))) best = { id, chance: a.chance, plan: a, r };
  }
  return best && { id: best.id, chance: best.chance, plan: best.plan };
}

/** The mark rivalMoves adds when asked for a turn: it tells applyMoves to run the turn's months, with this draw (story rules 12). */
export const MONTHS = { action: 0, country: "", verb: "", target: "", detail: "", rule: 1, draw: (g, geo, at) => rivalMoves(g, geo, at) };
/**
 * The moves other countries make by rule, as the AI would have proposed them, each marked `rule`. at: the first day of
 * the month they are drawn for (story rules 12); without it, the moves are drawn for the turn and the mark MONTHS is
 * added, so the turn (turn.js closeTurn) has applyMoves draw them again for each month it crosses.
 */
export function rivalMoves(g, geo, at) {
  const key = at ? monthKey(g, at) : turnKey(g), end = plusMonths(at || g.date, 1);
  const me = g.mode === "citizen" ? "" : g.player, near = borders(geo), moves = [], pick = (label, n) => hash32(g.seed, `${key}:rival:${label}`) % n;
  const add = (country, verb, target, detail = "", more = {}) => moves.push({ action: 0, country, verb, target, detail, rule: 1, ...more }), move = add;
  const ready = (c, foe) => !(nextPush(g, c, foe) >= end);
  // story rules 13: each front on press or main effort pushes once a month, on both sides; the player's too, by its
  // generals' posture or its own (a citizen's country moves as any other)
  const placed = new Map(), place = (c) => { if (!placed.has(c)) placed.set(c, placeWeight(g, geo, c)); return placed.get(c); };
  for (const w of g.wars) for (const c of w.pair.split("|")) {
    const foe = w.pair.split("|").find((x) => x !== c), f = place(c).fronts.find((x) => x.foe === foe);
    if (!f?.pushes || !ready(c, foe)) continue;
    const theirs = place(foe).fronts.find((x) => x.foe === c)?.weight || 0, weigh = f.weight > theirs ? [`weight ${f.weight} against ${theirs}`, FRONT.bonus * (f.weight - theirs)] : ["", 0];
    const best = bestAttack(g, geo, c, foe, {}, key, weigh);
    if (best) move(c, "ATTACK", best.id, "", { push: [c, foe, f.posture], ...(f.reason ? { reason: f.reason } : {}) });
  }
  // story rules 12: one call a month, by a country at war, to a partner that would answer yes
  const calls = g.wars.filter((w) => !w.join).flatMap((w) => w.pair.split("|").map((c) => [c, w.pair.split("|").find((x) => x !== c)])).filter(([c]) => c !== me)
    .flatMap(([c, e]) => g.treaties.filter((t) => t.kind !== "trade" && t.pair.split("|").includes(c)).map((t) => [c, t.pair.split("|").find((x) => x !== c), e]))
    .filter(([c, p, e]) => p !== me && !joined(g, c, e) && mayCall(g, c, p, e, at || g.date) && callAnswer(g, geo, c, p, e).ok).sort((x, y) => (x.join() < y.join() ? -1 : 1));
  if (calls.length) { const [c, p, e] = calls[pick("call", calls.length)]; move(c, "CALL", p, e); }
  // story rules 14: the tempered countries' intents first, the six most pressing; then the draws of the untempered
  const base = { grudge: rate(g, "grudge"), edge: rate(g, "edge") }, intents = pressing([...near.keys()].filter((c) => c !== me && temperOf(g, c) && geo.holds(c)).map((c) => intentFor(g, geo, c, near, base)));
  let warred = false;
  for (const x of intents) {
    const c = x.country, t = x.on, move = (country, verb, target, detail = "", more = {}) => add(country, verb, target, detail, { temper: temperOf(g, c), ...more });
    if (x.kind === "war") { if (warred || pick(`war:${c}`, 100) >= rate(g, "war")) continue; warred = true; move(c, "WAR", t, "", { gate: x.gate }); }
    else if (x.kind === "demand") { if (pick(`tribute:${c}`, 100) < rate(g, "tribute") && (t !== me || mayDun(g, c)) && pactAnswer(g, geo, c, t, "tribute").ok) move(c, "TRIBUTE", t); }
    else if (x.kind === "treaty") { const kind = NEXT[treatyOf(g, c, t)?.kind || ""]; if (kind && t !== me && (kind === "trade" || warsOf(g, c).length || warsOf(g, t).length) && treatyAnswer(g, c, t, kind, (y) => strengthOf(g, geo, y)).ok) move(c, "TREATY", t, kind); }
    else if (x.kind === "build" && x.build) move(c, "BUILD", x.build.id || c, x.build.kind, me && !(near.get(me) || []).includes(c) && !atWar(g, me, c) ? { quiet: 1 } : {}); // far from the player: no receipt line
  }
  const grudges = Object.entries(g.rel || {}).filter(([, [rel]]) => rel <= rate(g, "grudge")).map(([k]) => k).sort().flatMap((k) => { const [a, b] = k.split("|"); return [[a, b], [b, a]]; })
    .filter(([c, t]) => c !== me && !temperOf(g, c) && near.get(c)?.includes(t) && !warsOf(g, c).length && !atWar(g, c, t) && !treatyOf(g, c, t) && !pactOf(g, c, t) && !truceUntil(g, c, t) && strengthOf(g, geo, c) - strengthOf(g, geo, t) >= rate(g, "edge"));
  if (!warred && grudges.length && pick("war", 100) < rate(g, "war")) { const [c, t] = grudges[pick("whom", grudges.length)]; move(c, "WAR", t); warred = true; }
  // story rules 15 (ruling 185): a country given a cause for war (a demand refused, land taken, a treaty ended: a cause
  // the rules keep, state.js) sometimes declares on it, the player's country too, with the cause on the receipt: once a
  // month at most, a chance of `cause` in 100 (PACE), only at peace, beside it by land, with no treaty, pact or truce
  // between them, and ahead by its own war bar's edge (tempers.js warGate), so none declares a war it would lose at once
  if (!warred && pick("cause", 100) < rate(g, "cause")) {
    const kept = Object.entries(g.cause || {}).filter(([, v]) => Array.isArray(v) && monthsBetween(v[1], at || g.date) < CAUSE.months).map(([k, v]) => [...k.split(">"), v[0]]).sort((x, y) => (x.join() < y.join() ? -1 : 1))
      .filter(([c, t]) => c !== me && geo.known(c) && geo.holds(c) && geo.holds(t) && near.get(c)?.includes(t) && !warsOf(g, c).length && !atWar(g, c, t) && !treatyOf(g, c, t) && !pactOf(g, c, t) && !truceUntil(g, c, t)
        && strengthOf(g, geo, c) - strengthOf(g, geo, t) >= (temperOf(g, c) ? warGate(temperOf(g, c), base, { own: standsOn(g, geo, t, c) }).edge : rate(g, "edge")));
    if (kept.length) { const [c, t, why] = kept[pick("cause:whom", kept.length)]; move(c, "WAR", t, "", { cause: why, ...(temperOf(g, c) ? { temper: temperOf(g, c) } : {}) }); }
  }
  const all = [...near.keys()].filter((c) => c !== me);
  for (let k = 0; k < RIVALS.treaties && all.length; k++) {
    // story rules 12 (tuned): the country drawn asks a neighbour that would say yes, if it has one, not one drawn blind,
    // now that trade wants warm relations and few pairs are warm
    const c = all[pick(`asks:${k}`, all.length)], yes = near.get(c).map((t) => [t, NEXT[treatyOf(g, c, t)?.kind || ""]])
      .filter(([t, kind]) => kind && (kind === "trade" || warsOf(g, c).length || warsOf(g, t).length) && !atWar(g, c, t) && treatyAnswer(g, c, t, kind, (x) => strengthOf(g, geo, x)).ok);
    if (yes.length) { const [t, kind] = yes[pick(`of:${k}`, yes.length)]; move(c, "TREATY", t, kind); }
  }
  // round 3: a pact of non-aggression between two neighbours with no treaty, when the answer would be yes
  if (all.length && pick("pact", 100) < rate(g, "pact")) {
    const c = all[pick("pact:asks", all.length)], list = near.get(c).filter((t) => !treatyOf(g, c, t) && !(t === me && g.offers.some((o) => o.from === c && o.kind === "pact"))), t = list[pick("pact:of", list.length || 1)];
    if (t && pactAnswer(g, geo, t === me ? me : c, t === me ? c : t, "peace").ok) move(c, "PACT", t);
  }
  // round 3: tribute demanded of a weaker neighbour in trouble that would pay
  if (pick("tribute", 100) < rate(g, "tribute")) {
    const weak = [...new Set([...g.wars.flatMap((w) => w.pair.split("|")), ...Object.keys(g.gauge || {}).filter((c) => gaugeOf(g, c, "s") < 2)])].filter((c) => near.has(c)).sort();
    const asks = weak.flatMap((t) => near.get(t).filter((c) => c !== me && (t !== me || mayDun(g, c)) && gaugeOf(g, c, "s") >= 2 && pactAnswer(g, geo, c, t, "tribute").ok).map((c) => [c, t]));
    if (asks.length) { const [c, t] = asks[pick("tribute:whom", asks.length)]; move(c, "TRIBUTE", t); }
  }
  return at ? moves : [...moves, { ...MONTHS }];
}

/**
 * Story rules 14: where a country's aim stands, for any country ({have, need}, tempers.js aimCount), from what the rules
 * keep today. "What was ours" counts the land it began with that others own now, and holds none of it yet.
 */
export function aimView(g, geo, c, aim = aimOf(g, c)) {
  const treaties = g.treaties.filter((t) => t.pair.split("|").includes(c)), lost = (geo.all || []).filter((id) => (g.start?.[id] || g.base?.[id] || geo.place(id)?.country) === c && geo.owner(id) !== c).length;
  const base = (geo.all || []).filter((id) => (g.start?.[id] || g.base?.[id] || geo.place(id)?.country) === c).length;
  const peaceSince = warsOf(g, c).length ? null : Object.entries(g.truce || {}).filter(([k]) => k.split("|").includes(c)).map(([, d]) => d).sort().pop() || g.opened || g.date;
  const v = { holds: geo.holds(c), base, wanted: lost, back: 0, pacts: treaties.filter((t) => t.kind !== "trade").length, treaties: treaties.length, gauges: { s: gaugeOf(g, c, "s"), t: gaugeOf(g, c, "t"), m: gaugeOf(g, c, "m") }, years: peaceSince ? Math.floor(monthsBetween(peaceSince, g.date) / 12) : 0, sphere: 0,
    grown: Math.max(0, worksNow(g, geo, c) - (g.ledgers?.[c]?.worksStart || 0)) + strength(g, geo, c).parts.filter(([l, n]) => n > 0 && (l === "army raised" || l === "its works")).reduce((n, [, v]) => n + v, 0) };
  return aimCount(aim, v);
}
const monthsBetween = (a, b) => { const [y1, m1] = a.split("-").map(Number), [y2, m2] = b.split("-").map(Number); return (y2 - y1) * 12 + m2 - m1; };

/** The one intent a tempered country weighs this month (tempers.js intentOf), with the project it would begin and its war bar. */
export function intentFor(g, geo, c, near = borders(geo), base = { grudge: rate(g, "grudge"), edge: rate(g, "edge") }) {
  const temper = temperOf(g, c), aim = aimOf(g, c), might = strengthOf(g, geo, c), l = g.ledgers?.[c];
  const mine = ownedIds(g, geo, c), set = new Set(mine), coastal = !!geo.hasCoast?.(c);
  const list = mine.filter((id) => holderOf(g, geo, id) === c).map((id) => ({ id, works: g.dev?.[id]?.works || 0, forts: g.dev?.[id]?.forts || 0, capital: geo.home?.(c) === id, border: geo.neighbours(id).some((n) => !set.has(n)) }));
  const ctx = l ? { coin: l.coin, running: l.running, provinces: mine.length, coastal, might, army: l.army, fleet: l.fleet } : null, pick = ctx ? rivalBuild(temper, ctx, list, g.dev || {}) : null;
  const neighbours = (near.get(c) || []).filter((t) => geo.holds(t)).map((t) => ({ code: t, rel: g.rel?.[[c, t].sort().join("|")]?.[0] || 0, lead: might - strengthOf(g, geo, t), own: standsOn(g, geo, t, c), treaty: treatyOf(g, c, t)?.kind || (pactOf(g, c, t) || truceUntil(g, c, t) ? "pact" : ""), war: atWar(g, c, t) }));
  const { have, need } = aimView(g, geo, c, aim), x = intentOf(c, temper, { aim, have, need, atWar: warsOf(g, c).length > 0, base, neighbours, open: pick?.kind || null });
  if (!x) return null;
  if (x.kind === "build") return { ...x, build: pick };
  if (x.kind === "war") { const n = neighbours.find((y) => y.code === x.on); return { ...x, gate: warGate(temper, base, { own: n?.own }).parts }; }
  return x;
}
