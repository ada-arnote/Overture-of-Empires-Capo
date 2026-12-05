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
import { hash32 } from "./line.js";
import { treatyAnswer } from "./relations.js";
import { gaugeOf } from "./state.js";
import { mayDun, pactAnswer, pactOf } from "./pacts.js";
import { monthKey, plusMonths, strengthOf, truceUntil } from "./war.js";
import { atWar, attackPlan, nextPush, treatyOf, turnKey, warsOf } from "./worldrules.js";
import { callAnswer, joined, mayCall, startOwner } from "./allies.js";
import { FRONT, holderOf, placeWeight, pushBonus } from "./fronts.js";

// odds and attacks: story rules 12's threshold and monthly cap, kept for older callers; rules 13 pushes by posture (fronts.js)
export const RIVALS = { odds: 45, attacks: 3, grudge: -2, edge: 2, war: 25, treaties: 2 }; // treaties: two asks a month (story rules 12, tuned)
// How restless the world is. war, pact, tribute, crisis: the chance out of 100, each turn, of a war by rule, a
// pact, a demand for tribute, and a crisis opened by the rules (crisis.js). grudge and edge: how bitter a pair must
// be, and how much stronger the one that declares, before a war by rule.
export const PACE = {
  calm: { title: "Calm", says: "wars, pacts and crises come rarely", war: 10, grudge: -2, edge: 2, pact: 15, tribute: 15, crisis: 25 },
  lively: { title: "Lively", says: "the world as the rules were tuned", war: RIVALS.war, grudge: RIVALS.grudge, edge: RIVALS.edge, pact: 30, tribute: 30, crisis: 50 },
  stormy: { title: "Stormy", says: "old grudges come to war sooner, and crises come often", war: 50, grudge: -1, edge: 1, pact: 45, tribute: 50, crisis: 75 },
};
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
  const move = (country, verb, target, detail = "", more = {}) => moves.push({ action: 0, country, verb, target, detail, rule: 1, ...more });
  const ready = (c, foe) => !(nextPush(g, c, foe) >= end);
  // story rules 13: each front on press or main effort pushes once a month, on both sides; the player's too, by its
  // generals' posture or its own (a citizen's country moves as any other)
  const placed = new Map(), place = (c) => { if (!placed.has(c)) placed.set(c, placeWeight(g, geo, c)); return placed.get(c); };
  for (const w of g.wars) for (const c of w.pair.split("|")) {
    const foe = w.pair.split("|").find((x) => x !== c), f = place(c).fronts.find((x) => x.foe === foe);
    if (!f?.pushes || !ready(c, foe)) continue;
    const theirs = place(foe).fronts.find((x) => x.foe === c)?.weight || 0, weigh = f.weight > theirs ? [`weight ${f.weight} against ${theirs}`, FRONT.bonus * (f.weight - theirs)] : ["", 0];
    const best = bestAttack(g, geo, c, foe, {}, key, weigh);
    if (best) move(c, "ATTACK", best.id, "", { push: [c, foe, f.posture] });
  }
  // story rules 12: one call a month, by a country at war, to a partner that would answer yes
  const calls = g.wars.filter((w) => !w.join).flatMap((w) => w.pair.split("|").map((c) => [c, w.pair.split("|").find((x) => x !== c)])).filter(([c]) => c !== me)
    .flatMap(([c, e]) => g.treaties.filter((t) => t.kind !== "trade" && t.pair.split("|").includes(c)).map((t) => [c, t.pair.split("|").find((x) => x !== c), e]))
    .filter(([c, p, e]) => p !== me && !joined(g, c, e) && mayCall(g, c, p, e, at || g.date) && callAnswer(g, geo, c, p, e).ok).sort((x, y) => (x.join() < y.join() ? -1 : 1));
  if (calls.length) { const [c, p, e] = calls[pick("call", calls.length)]; move(c, "CALL", p, e); }
  const grudges = Object.entries(g.rel || {}).filter(([, [rel]]) => rel <= rate(g, "grudge")).map(([k]) => k).sort().flatMap((k) => { const [a, b] = k.split("|"); return [[a, b], [b, a]]; })
    .filter(([c, t]) => c !== me && near.get(c)?.includes(t) && !warsOf(g, c).length && !atWar(g, c, t) && !treatyOf(g, c, t) && !pactOf(g, c, t) && !truceUntil(g, c, t) && strengthOf(g, geo, c) - strengthOf(g, geo, t) >= rate(g, "edge"));
  if (grudges.length && pick("war", 100) < rate(g, "war")) { const [c, t] = grudges[pick("whom", grudges.length)]; move(c, "WAR", t); }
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
