// SPDX-License-Identifier: AGPL-3.0-or-later
// Province development, for story rules 14 (ruling 182 (1) to (3); plan capo-improve.md 1.3). Groundwork only: pure
// data and functions, read by nothing yet. Lane A numbers rules 14 and wires these into state.js, war.js and rivals.js.
// Each province keeps two tracks, 0 to 3: works (roads, mills, ports) and forts. A country runs one project at a
// time, two with twelve provinces, three with thirty; each costs coin and takes months. The treasury keeps a whole
// number of coin, 0 to 20, behind its word: four coins a word. Each year: income (one for every three points of
// works, one a trade treaty, tribute in) less upkeep (one a point of army above the table, one a war, tribute out).
// Might may rise above the table by 2 at most: an army raised (+1 a level) and works grown by half since the start.

export const DEV = { most: 3, coin: 20, word: 4, perWorks: 3, armyMost: 2, fort: 5, grown: 1.5, start: 10 };
/** The four kinds of project: cost in coin, length in months, the track it raises and how high. */
export const PROJECTS = {
  works: { coin: 2, months: 12, track: "works", most: DEV.most, words: "works in a province" },
  fort: { coin: 2, months: 9, track: "forts", most: DEV.most, words: "a fort in a province" },
  army: { coin: 4, months: 12, track: "army", most: DEV.armyMost, words: "raise the army" },
  fleet: { coin: 3, months: 12, track: "fleet", most: 1, words: "a fleet" },
};
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/** Where a province starts: a capital at works 2, a province with a ranked city at 1, the rest 0; one more for a country of might 7 or more. */
export function startDev({ capital = false, ranked = false, might = 0 } = {}) {
  return { works: clamp((capital ? 2 : ranked ? 1 : 0) + (might >= 7 ? 1 : 0), 0, DEV.most), forts: 0 };
}
/** How many projects a country may run at once, by the provinces it holds. */
export const slotsFor = (provinces) => (provinces >= 30 ? 3 : provinces >= 12 ? 2 : 1);
/** The treasury word's step (0 empty to 4 overflowing) for a coin count: four coins a word, 16 to 20 the top. */
export const coinStep = (coin) => clamp(Math.floor(clamp(coin, 0, DEV.coin) / DEV.word), 0, 4);
/** The coin an older game starts from, from its treasury step: the middle of the word. */
export const coinOf = (step) => clamp(step, 0, 4) * DEV.word + 2;

/**
 * The year's sum, as the receipt shows it: {income, upkeep, net, parts: [[words, n]]}. c: {works, trade, tributeIn,
 * army, wars, tributeOut, held} where works is the total of the country's works points and held the works points in
 * provinces an enemy holds (they pay nothing).
 */
export function yearSum({ works = 0, trade = 0, tributeIn = 0, army = 0, wars = 0, tributeOut = 0, held = 0 } = {}) {
  const parts = [], add = (words, n) => { if (n) parts.push([words, n]); };
  add("works", Math.floor(Math.max(0, works - held) / DEV.perWorks)); add("trade treaties", trade); add("tribute in", tributeIn);
  add("the army above its table", -army); add("wars", -wars); add("tribute out", -tributeOut);
  const income = parts.filter(([, n]) => n > 0).reduce((a, [, n]) => a + n, 0), upkeep = -parts.filter(([, n]) => n < 0).reduce((a, [, n]) => a + n, 0);
  return { income, upkeep, net: income - upkeep, parts };
}
/** The coin after a year's sum, kept between 0 and 20. */
export const afterYear = (coin, sum) => clamp(coin + sum.net, 0, DEV.coin);

/**
 * Whether a project may begin: {ok, why, project}. c: {coin, running (a list of projects), provinces, coastal, might,
 * army, fleet}; dev: the province's tracks (works and forts), for a province project. now: the month it begins.
 */
export function canBuild(kind, c, dev = null, now = 0) {
  const p = PROJECTS[kind], running = c.running || [];
  if (!p) return { ok: false, why: "that is not something to build" };
  if (running.length >= slotsFor(c.provinces || 0)) return { ok: false, why: `${running.length} project${running.length > 1 ? "s" : ""} already under way` };
  if ((c.coin || 0) < p.coin) return { ok: false, why: `it costs ${p.coin} coin; the treasury holds ${c.coin || 0}` };
  const level = p.track === "army" ? c.army || 0 : p.track === "fleet" ? c.fleet || 0 : dev?.[p.track];
  if (level === undefined) return { ok: false, why: "it needs a province" };
  if (running.some((r) => r.kind === kind && (p.track === "army" || p.track === "fleet" || r.id === c.id))) return { ok: false, why: "it is already being built" };
  if (level >= p.most) return { ok: false, why: `it stands at ${level}, the most` };
  if (kind === "fleet" && (!c.coastal || (c.might || 0) >= 6)) return { ok: false, why: c.coastal ? "a country of might 6 or more crosses the sea already" : "a fleet needs a coast" };
  return { ok: true, why: "", project: { kind, ...(c.id ? { id: c.id } : {}), from: now, due: now + p.months, to: level + 1 } };
}
/** The projects due by the month `now` and those still running: {done, running}. */
export const dueProjects = (running, now) => ({ done: running.filter((r) => r.due <= now), running: running.filter((r) => r.due > now) });

/** What forts take from an attacker's chance: 5 a level. */
export const fortChance = (level) => -DEV.fort * clamp(level || 0, 0, DEV.most) || 0;
/** Might above the table, with its reasons: army raised +1 a level, works grown by half since the start +1; 2 at most. */
export function mightParts({ army = 0, works = 0, worksStart = 0 } = {}) {
  const parts = [];
  if (army > 0) parts.push(["army raised", clamp(army, 0, DEV.armyMost)]);
  if (worksStart > 0 && works >= worksStart * DEV.grown) parts.push(["its works", 1]);
  let left = DEV.armyMost;
  return parts.map(([w, n]) => { const k = Math.min(n, left); left -= k; return [w, k]; }).filter(([, n]) => n > 0);
}
/** A province taken by a costly win loses a level of works. */
export const sacked = (dev) => ({ ...dev, works: Math.max(0, (dev?.works || 0) - 1) });
