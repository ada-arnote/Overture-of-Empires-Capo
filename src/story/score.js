// SPDX-License-Identifier: AGPL-3.0-or-later
// Goals with real pressure, for story rules 14 (ruling 182 (5) and (6); plan capo-improve.md 1.4). Data and pure
// functions, read by state.js (the year's end) and ambitions.js (held ambitions) in rules 14. A standing among nations counted each year from what the rules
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
export const holdWords = (s) => `held ${Math.floor(Math.min(s.held, s.need) / 12)} of ${Math.ceil(s.need / 12)} year${Math.ceil(s.need / 12) === 1 ? "" : "s"}`;

// the world leans on a leader: a top-three rank, or land grown by a third, doubles the chance of a pact against it
export const LEAN = { rank: 3, grown: 4 / 3, pact: 2, fear: 1 };
/** Whether the world leans on a country, with the reason for the receipt: {on, why, pact (a multiplier), fear}. */
export function leaning({ rank = 99, land = 0, landStart = 0 } = {}) {
  const top = rank <= LEAN.rank, grown = landStart > 0 && land >= landStart * LEAN.grown;
  return top || grown ? { on: true, why: top ? `ranked ${rank} among nations` : "its land has grown by a third", pact: LEAN.pact, fear: LEAN.fear } : { on: false, why: "", pact: 1, fear: 0 };
}

// a government falls when its mandate stands rejected (step 0) at three year-ends running; a setting turns it off
// (owner, "rarer, no lost goal": three years, not two, and a fall pauses the ambition rather than failing it)
export const FALL = { years: 3, rejected: 0 };
/** Whether the government falls, from the mandate's step at each year's end, oldest first. */
export const falls = (yearEnds, on = true) => on && yearEnds.length >= FALL.years && yearEnds.slice(-FALL.years).every((m) => m <= FALL.rejected);
/** What a fall means by mode: a leader loses office and plays on as a citizen; a nation's council is replaced, the time its ambition has been held starts again, and a year's income is lost. */
export const fallOf = (mode) => (mode === "leader" ? { citizen: true } : mode === "nation" ? { council: "replaced", ambition: "paused", income: -1 } : null);

// ---- the designs completed (phase 2): months, the year's table, the age, holding an ambition, the fall ----

/** A day as a whole month count (year * 12 + month - 1), the unit holdState counts in. Works before the year 1000. */
export const monthOf = (iso) => { const [y, m] = iso.split("-").map(Number); return y * 12 + m - 1; };

/**
 * The year's standing for every country: {totals: {code: n}, table: [[code, n, rank]], parts: {code: parts}}. counts:
 * {code: what standing() reads}. Counted once a year, at the year's end, after the treasury's sum.
 */
export function yearStanding(counts) {
  const each = Object.fromEntries(Object.entries(counts).map(([c, v]) => [c, standing(v)]));
  const totals = Object.fromEntries(Object.entries(each).map(([c, s]) => [c, s.total]));
  return { totals, table: ranks(totals), parts: Object.fromEntries(Object.entries(each).map(([c, s]) => [c, s.parts])) };
}
/** A country's place in the year's table: {rank, of, total}, or null when it is not in it. */
export const rankOf = (table, code) => { const row = table.find(([c]) => c === code); return row ? { rank: row[2], of: table.length, total: row[1] } : null; };
/** The top bar's words: "Ranked 3 of 41 among nations". */
export const rankWords = (r) => (r ? `Ranked ${r.rank} of ${r.of} among nations` : "");

/**
 * Where the age stands: {end, over, left (whole years to its end, 0 once over), words, reckon}. Past its end the
 * game plays on; reckon is true only on the turn that crosses it (first: the day that turn began), for the reckoning.
 */
export function ageState(start, years, now, first = now) {
  const end = ageEnd(start, years);
  if (!end) return { end: null, over: false, left: null, words: "The age has no end", reckon: false };
  const over = now >= end, left = over ? 0 : Math.floor((monthOf(end) - monthOf(now)) / 12);
  return { end, over, left, words: over ? `The age ended in ${end.slice(0, 4)}; the game plays on` : `The age ends in ${end.slice(0, 4)}, ${left} year${left === 1 ? "" : "s"} from now`, reckon: over && first < end };
}

/**
 * One month of a held ambition: the month its need was first reached and has held since. stands: whether it stands
 * at its need this month. Returns the new value of `at` for holdState: kept while it stands, set when it first does,
 * cleared (null) the month it slips.
 */
export const holdStep = (at, stands, now) => (stands ? (at === null || at === undefined ? now : at) : null);

// the fall: a setting turns it off (settings.js, in rules 14); on unless the player says otherwise
export const FALL_SETTING = { key: "fall", on: true };
/** The mandate's record at the year's end: the last three steps, oldest first. */
export const mandateYear = (record, step) => [...(record || []), step].slice(-FALL.years);
/**
 * Whether the government falls at this year's end, and what follows: {falls, why, then}. record: mandateYear's;
 * on: the setting; mode: "nation", "leader" or "citizen" (a citizen holds no office to lose).
 */
export function fallCheck(record, on = FALL_SETTING.on, mode = "nation") {
  const then = fallOf(mode);
  if (!then || !falls(record, on)) return { falls: false, why: on ? "" : "the fall of governments is turned off", then: null };
  return { falls: true, why: `the mandate stood at rejected at the end of ${FALL.years} years running`, then };
}
/** The receipt's line for a fall. */
export const fallLine = (name, mode) => (mode === "leader" ? `${name}: the government falls; you leave office and go on as a citizen` : `${name}: the government falls; a new council takes its seats, the time the ambition has been held starts again, and a year's income is lost`);
