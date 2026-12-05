// SPDX-License-Identifier: AGPL-3.0-or-later
// Goals with real pressure, for story rules 14 (ruling 182 (5) and (6); plan capo-improve.md 1.4). Groundwork only:
// data and pure functions, read by nothing yet. A standing among nations counted each year from what the rules
// already keep; an age with a reckoning at its end; ambitions that must be held, never met inside three years, with
// three grades; a world that leans on a leader; and a government that falls after two years rejected.

// the standing's weights: a province, a point of works, a treaty, a promise kept or broken, a war won, a gauge step above the middle
export const SCORE = { land: 3, works: 1, treaty: 2, kept: 2, broken: -3, won: 4, gauge: 2 };
/** A country's standing for the year: {total, parts: [[words, n]]}. c: counts the rules keep. */
export function standing({ land = 0, works = 0, treaties = 0, kept = 0, broken = 0, won = 0, gauges = [2, 2, 2] } = {}) {
  const parts = [["land", land * SCORE.land], ["works", works * SCORE.works], ["treaties", treaties * SCORE.treaty], ["promises kept", kept * SCORE.kept], ["promises broken", broken * SCORE.broken], ["wars won", won * SCORE.won], ["the three gauges", gauges.reduce((a, n) => a + (n - 2), 0) * SCORE.gauge]].filter(([, n]) => n);
  return { total: parts.reduce((a, [, n]) => a + n, 0), parts };
}
/** Ranks from totals {code: total}: [[code, total, rank]], highest first, ties sharing a rank (then by code, for order). */
export function ranks(totals) {
  const list = Object.entries(totals).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  return list.map(([c, n]) => [c, n, list.findIndex(([, m]) => m === n) + 1]);
}

// the age: a game's length in years, chosen at the start; null plays with no end. The player may play on after it.
export const AGE = { choices: [10, 25, 50, null], years: 25 };
/** The day an age ends, from its first day and its years; null for no end. */
export function ageEnd(start, years = AGE.years) {
  if (!years) return null;
  const [y, m, d] = start.split("-");
  return `${String(Number(y) + years).padStart(4, "0")}-${m}-${d === "29" && m === "02" ? "28" : d}`;
}
export const ageOver = (start, years, now) => { const end = ageEnd(start, years); return !!end && now >= end; };

// ambitions held: months each must be held at its need, never met inside three years of choosing; grades by speed
export const HOLD = { least: 36, friends: 36, trade: 24, golden: 24, sphere: 24, grow: 12, restore: 12, peace: 0, whole: 0, comfort: 12, rise: 12 };
export const GRADES = [["gold", 72], ["silver", 120], ["bronze", Infinity]]; // met within six years, ten, or later
/**
 * Where a held ambition stands: {held, need, met, grade}. since: the month it was chosen; at: the month its need was
 * first reached and has held since (null when it does not stand at its need now); now: this month. Months as integers.
 */
export function holdState(id, since, at, now) {
  const need = HOLD[id] ?? HOLD.least, held = at === null || at === undefined ? 0 : Math.max(0, now - at);
  const met = at !== null && at !== undefined && held >= need && now - since >= HOLD.least;
  return { held, need, met, grade: met ? GRADES.find(([, m]) => now - since <= m)[0] : null };
}
/** The words for a held ambition: "held 1 of 3 years". */
export const holdWords = (s) => `held ${Math.floor(s.held / 12)} of ${Math.ceil(s.need / 12)} year${Math.ceil(s.need / 12) === 1 ? "" : "s"}`;

// the world leans on a leader: a top-three rank, or land grown by a third, doubles the chance of a pact against it
export const LEAN = { rank: 3, grown: 4 / 3, pact: 2, fear: 1 };
/** Whether the world leans on a country, with the reason for the receipt: {on, why, pact (a multiplier), fear}. */
export function leaning({ rank = 99, land = 0, landStart = 0 } = {}) {
  const top = rank <= LEAN.rank, grown = landStart > 0 && land >= landStart * LEAN.grown;
  return top || grown ? { on: true, why: top ? `ranked ${rank} among nations` : "its land has grown by a third", pact: LEAN.pact, fear: LEAN.fear } : { on: false, why: "", pact: 1, fear: 0 };
}

// a government falls when its mandate stands rejected (step 0) at two year-ends running; a setting turns it off
export const FALL = { years: 2, rejected: 0 };
/** Whether the government falls, from the mandate's step at each year's end, oldest first. */
export const falls = (yearEnds, on = true) => on && yearEnds.length >= FALL.years && yearEnds.slice(-FALL.years).every((m) => m <= FALL.rejected);
/** What a fall means by mode: a leader loses office and plays on as a citizen; a nation's council is replaced, its ambition failed and a year's income lost. */
export const fallOf = (mode) => (mode === "leader" ? { citizen: true } : mode === "nation" ? { council: "replaced", ambition: "failed", income: -1 } : null);
