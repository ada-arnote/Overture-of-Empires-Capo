// SPDX-License-Identifier: AGPL-3.0-or-later
// Fronts, postures and held land (story rules 13, ruling 180; plan capo-improve.md 1.2). Rules only: whole numbers, no AI.
// A war is fought on fronts: one for each country against each enemy it can reach (land beside land it holds, a narrow
// sea, or open sea with a fleet: might 6 and a coast, or, from story rules 14, a fleet built). A country has army weight to place: half its strength, rounded
// up, plus one. Each front takes a posture: hold (weight 1), press (2) or main effort (3), within the total.
// Left alone, its generals place it by rule, for the player's country as for any other: every front first gets hold,
// in rank order (an enemy standing on its own land first, then the larger lead in army weight, then the code); then a
// front where it is clearly stronger (a weight lead of 3 or more) or the enemy stands on its own land is raised to
// press, and to main effort with a lead of 4 or more, while weight lasts (owner, "All three": the edge was 2, then 3).
// A front on main effort pushes every calendar month, one on press every second month, or every month on its own soil
// (the enemy stands on its own country's land); a push thrown back rests a month more (worldrules.js attack). Owner,
// "Slower fronts" and "All three", amending ruling 180. A front with no weight left is thin (weight 0). The player may set a front
// by the POSTURE move; that weight is placed first. The AI never places an army (ruling 180.6).
// A front on press or main effort pushes once a calendar month, by rule (rivals.js), on the province the rules pick.
// The push's chance gains 5 for each point of weight over the defender's on that front (worldrules.js attackPlan).
// A province taken in war is held, not owned: g.held[id] = {by, of, since, worth, map}. geo.owner stays the legal owner
// (stability, treaties, size and ambitions read it); reach, fronts, attacks and the map read the holder. It changes
// owner only by the terms of a peace (terms.js).
import { strengthOf, mightOf } from "./war.js";
// story rules 14 (ruling 182.4): a tempered country's generals lean to its temper's posture (tempers.js postureFor)
import { TEMPERS, postureFor } from "./tempers.js";
import { aimOf, temperOf } from "./growth.js";
import { monthsApart } from "./relations.js";

export const POSTURES = { hold: 1, press: 2, main: 3 };
// bonus: +5 a point of weight over the defender's. Slower fronts (owner, "Slower fronts", amending ruling 180): press
// pushes every second month (every: 2), main effort every month; a push thrown back rests a month more (rest: 1).
// Owner, "All three": the generals press only with a weight lead of 3 or more (edge), or the enemy on their own land,
// and make it their main effort only with a lead of 4 or more (main, kept one above); and a front on press where the
// enemy stands on its own country's land pushes every month, on its own soil.
// Story rules 15 (ruling 185, "Rivals with a reason act"): reason, the months apart a rival's front with a clear reason
// pushes when its weight alone would only hold.
export const FRONT = { bonus: 5, edge: 3, main: 4, rest: 1, reason: 3 };
export const EVERY = { press: 2, main: 1 };
/** How many months apart a front pushes on its posture: 2 on press, 1 on main effort or on press on its own soil, 0 when it does not push. */
export const everyOf = (k, home = false) => (k === "press" && home ? 1 : EVERY[k] || 0);
const CAUSE_MONTHS = 60; // a cause kept by the rules lasts five years (state.js)
/**
 * Story rules 15 (ruling 185): the clear reason `c` has to press its front against `foe`, in a few words, or "". In
 * order: a claim (the foe holds land `c` claims), a cause the rules keep (a demand refused, land taken, a treaty ended:
 * state.js g.cause, five years), a grudge (the foe declared this war on it), or its aim (A greater country). Land that
 * was its own already presses by the generals' rule. Never for the player's country: its generals keep rules 13's bar.
 */
export function reasonFor(g, geo, c, foe) {
  if (!c || (c === g.player && g.mode !== "citizen")) return "";
  const claim = (geo.claimed?.() || []).filter(([id, who]) => who === c && holderOf(g, geo, id) === foe).map(([id]) => id).sort()[0];
  if (claim) return `it claims ${geo.place(claim)?.name || claim}`;
  const kept = g.cause?.[`${c}>${foe}`];
  if (kept && monthsApart(kept[1], g.date) < CAUSE_MONTHS) return kept[0];
  if (warOf(g, c, foe)?.by === foe) return `${geo.name(foe)} declared war on it`;
  return aimOf(g, c) === "grow" ? "its aim, a greater country" : "";
}
const SAY = { hold: "hold", press: "press", main: "main effort", thin: "thin" };
export const postureWord = (k) => SAY[k] || "the generals' choice";
const pair = (a, b) => [a, b].sort().join("|");
const warOf = (g, a, b) => g.wars.find((w) => w.pair === pair(a, b));
const foesOf = (g, c) => g.wars.filter((w) => w.pair.split("|").includes(c)).map((w) => w.pair.split("|").find((x) => x !== c));

/** Who stands in a province: the country holding it in war, or its owner. */
export const holderOf = (g, geo, id) => g.held?.[id]?.by || geo.owner(id);
/** Held land as a list, sorted by id: [{id, by, of, since, worth}]; with c, only land c holds or c owns that another holds. */
export const heldList = (g, c = "") => Object.entries(g.held || {}).filter(([, h]) => !c || h.by === c || h.of === c).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, h]) => ({ id, ...h }));
/** How many provinces `c` owns that nobody else holds. 0: every province it has is held, and it gives in (terms.js). */
export function freeLand(g, geo, c) {
  let n = geo.holds(c);
  for (const h of Object.values(g.held || {})) if (h.of === c && h.by !== c) n--;
  return n;
}
/** Whether `foe` stands on land `c` owns or began the game with. */
export function standsOn(g, geo, foe, c) {
  for (const h of Object.values(g.held || {})) if (h.by === foe && h.of === c) return true;
  for (const [id, o] of Object.entries(g.owners || {})) if (o === foe && (g.start?.[id] || g.base?.[id] || geo.place(id)?.country) === c) return true;
  return false;
}

/**
 * Keep held land true to the map: a province whose owner changed some other way follows its new owner, and land held by
 * a country no longer at war with its owner goes home. Called at the start of every turn's moves.
 */
export function tidyHeld(g, geo) {
  for (const [id, h] of Object.entries(g.held || {})) {
    const o = geo.owner(id);
    if (o !== h.of) h.of = o;
    if (h.by === o || !warOf(g, h.by, o)) delete g.held[id];
  }
}

/** A country's army weight: {weight, parts}, half its strength rounded up, plus one. */
export function armyWeight(g, geo, c) {
  const might = strengthOf(g, geo, c), half = Math.ceil(might / 2);
  return { weight: half + 1, parts: [[`half its might ${might}, rounded up`, half], ["one more", 1]] };
}

/** How `c` reaches each enemy it can: Map(foe -> "land" | "strait" | "sea"). One pass over the map. */
export function contacts(g, geo, c) {
  const foes = new Set(foesOf(g, c)), out = new Map();
  if (!foes.size) return out;
  const coastal = new Set();
  let coast = false;
  for (const id of geo.all || []) {
    const h = holderOf(g, geo, id);
    if (h === c) {
      coast ||= !!geo.coastal?.(id);
      for (const n of geo.neighbours(id)) { const o = holderOf(g, geo, n); if (foes.has(o)) out.set(o, "land"); }
      for (const n of geo.across?.(id) || []) { const o = holderOf(g, geo, n); if (foes.has(o) && out.get(o) !== "land") out.set(o, "strait"); }
    } else if (foes.has(h) && geo.coastal?.(id)) coastal.add(h);
  }
  // story rules 15, beta-3 review (Capo 4): no front by open sea in a war joined at a call (worldrules.js reach)
  if (coast && (mightOf(geo, c) >= 6 || (g.ledgers?.[c]?.fleet || 0) >= 1)) for (const f of [...coastal].sort()) if (!out.has(f) && !warOf(g, c, f)?.join) out.set(f, "sea");
  return out;
}

/** The posture the player (or an order) set on `c`'s front against `foe`: "hold" | "press" | "main" | "" (the generals). */
export const setOn = (g, c, foe) => { const k = warOf(g, c, foe)?.posture?.[c]; return POSTURES[k] ? k : ""; };
/** Set `c`'s posture on its front against `foe`: hold, press, main or generals (which clears it). Returns the posture kept. */
export function setPosture(g, c, foe, k) {
  const w = warOf(g, c, foe);
  if (!w) return "";
  const rest = { ...(w.posture || {}) };
  if (POSTURES[k]) rest[c] = k; else delete rest[c];
  if (Object.keys(rest).length) w.posture = rest; else delete w.posture;
  return POSTURES[k] ? k : "";
}

/** The largest posture that fits in `left` weight: [posture, weight]. */
const fit = (want, left) => (left >= POSTURES[want] ? [want, POSTURES[want]] : left >= 2 ? ["press", 2] : left >= 1 ? ["hold", 1] : ["thin", 0]);

/**
 * Where `c`'s army weight stands: {weight, used, fronts}. fronts: [{foe, way, posture, weight, set, pushes, next, why}],
 * in rank order. set: "you" when the player (or an order) chose it, else "generals". pushes: on press or main effort.
 * main: an enemy whose front is on main effort for this one push (an ATTACK order means "main effort toward here").
 */
export function placeWeight(g, geo, c, { main = "" } = {}) {
  const { weight } = armyWeight(g, geo, c), ways = contacts(g, geo, c);
  const temper = temperOf(g, c), list = [...ways].map(([foe, way]) => ({ foe, way, set: foe === main ? "main" : setOn(g, c, foe), lost: standsOn(g, geo, foe, c), lead: weight - armyWeight(g, geo, foe).weight }))
    .sort((a, b) => b.lost - a.lost || b.lead - a.lead || (a.foe < b.foe ? -1 : 1));
  // story rules 14: a temper moves the generals' bar. Hold (Guardian, Merchant, Isolationist): press only on its own
  // soil. Where the temper wants its main effort (an Expansionist anywhere, a Revanchist only where its own lost land
  // lies, an Opportunist only against the weaker): press with a lead of 2, main with 3. Elsewhere the rule as untempered
  // (tuned: a Revanchist pressing at a lead of 2 off its own land put Russia into Poland in the review's game).
  const lean = (f) => (temper ? postureFor(temper, { own: f.lost, weaker: f.lead > 0 }) : "");
  const presses = (f) => f.lost || (lean(f) === "hold" ? false : f.lead >= FRONT.edge - (lean(f) === "main" ? 1 : 0));
  const mains = (f) => (lean(f) ? lean(f) === "main" && (f.lead >= FRONT.main - 1 || (f.lost && f.lead >= FRONT.edge - 1)) : f.lead >= FRONT.main);
  let left = weight;
  const put = new Map();
  for (const f of list.filter((x) => x.set)) { const [k, n] = fit(f.set, left); put.set(f.foe, k); left -= n; }
  const gen = list.filter((x) => !x.set);
  for (const f of gen) { const [k, n] = fit("hold", left); put.set(f.foe, k); left -= n; }
  for (const f of gen) {
    if (put.get(f.foe) !== "hold" || !presses(f)) continue;
    if (mains(f) && left >= 2) { put.set(f.foe, "main"); left -= 2; } else if (left >= 1) { put.set(f.foe, "press"); left -= 1; }
  }
  // story rules 15 (ruling 185): a rival with a clear reason presses a front its weight alone would only hold, pushing
  // every third month (FRONT.reason), while weight lasts, whatever its temper: the reason, not the temper, moves it
  const reasons = new Map();
  for (const f of gen) {
    if (put.get(f.foe) !== "hold" || presses(f) || left < 1) continue;
    const why = reasonFor(g, geo, c, f.foe);
    if (!why) continue;
    reasons.set(f.foe, why); put.set(f.foe, "press"); left -= 1;
  }
  const fronts = list.map((f) => {
    const posture = put.get(f.foe), reason = reasons.get(f.foe) || "", why = f.set ? (posture === f.set ? "as you set it" : `set to ${postureWord(f.set)}, but only ${postureWord(posture)} fits in the weight left`)
      : posture === "thin" ? "no weight left to hold it" : posture === "hold" ? (presses(f) ? "held: no weight left to press" : lean(f) === "hold" ? `held: ${TEMPERS[temper].words}, it holds unless the enemy stands on its own land` : `held: ${f.lead < 0 ? `${-f.lead} less weight` : f.lead === 0 ? "no more weight" : `only ${f.lead} more weight`} than the enemy, and ${lean(f) === "main" ? FRONT.edge - 1 : FRONT.edge} more is needed to press`) : reason ? `pressed every third month with a reason, ${reason}, though ${f.lead >= FRONT.edge ? "its weight alone would hold" : f.lead > 0 ? `only ${f.lead} more weight than the enemy` : f.lead === 0 ? "no more weight than the enemy" : `${-f.lead} less weight than the enemy`}` : f.lost ? "pressed: the enemy stands on its own land" : posture === "main" ? `main effort: ${f.lead} more weight than the enemy` : `pressed: ${f.lead} more weight than the enemy`;
    const tw = lean(f) && posture !== "thin" ? `; ${TEMPERS[temper].words}, ${TEMPERS[temper].why}` : "";
    return { foe: f.foe, way: f.way, posture, weight: POSTURES[posture] || 0, set: f.set ? "you" : "generals", pushes: posture === "press" || posture === "main", every: reason ? FRONT.reason : everyOf(posture, f.lost), ...(reason ? { reason } : {}), home: f.lost && posture === "press", next: warOf(g, c, f.foe)?.next?.[c] || "", why: f.set ? why : `${why}${tw}`, ...(lean(f) && !f.set ? { temper } : {}) };
  });
  return { weight, used: weight - left, fronts };
}
/** `c`'s fronts, as placeWeight lists them. */
export const frontsOf = (g, geo, c) => placeWeight(g, geo, c).fronts;
/** The weight `c` has on its front against `foe` (0 when it cannot reach it). */
export const weightOn = (g, geo, c, foe, opts = {}) => placeWeight(g, geo, c, opts).fronts.find((f) => f.foe === foe)?.weight || 0;

/** The push's part for weight: [label, +5 a point of weight over the defender's on that front], or ["", 0]. */
export function pushBonus(g, geo, c, foe, opts = {}) {
  const mine = weightOn(g, geo, c, foe, opts), theirs = weightOn(g, geo, foe, c);
  return mine > theirs ? [`weight ${mine} against ${theirs}`, FRONT.bonus * (mine - theirs)] : ["", 0];
}

/** One line on a front, for the prompt and the war sheet: "against Russia, main effort (weight 3 of 4), pushes every month, next 2027-04-01". */
export const frontLine = (f, total, name) => `against ${name(f.foe)}, ${postureWord(f.posture)} (weight ${f.weight} of ${total}${f.set === "you" ? ", as set" : ", by the generals"})${f.pushes ? `, ${f.home ? "on its own soil, it pushes every month" : f.reason ? `pushes every third month, with a reason: ${f.reason}` : `pushes ${f.every === 2 ? "every second month" : "every month"}`}${f.next ? `, next ${f.next}` : ""}` : ""}${f.way === "land" ? "" : f.way === "strait" ? ", across a narrow sea" : ", by open sea"}`;
