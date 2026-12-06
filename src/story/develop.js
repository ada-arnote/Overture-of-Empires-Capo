// SPDX-License-Identifier: AGPL-3.0-or-later
// Province development, for story rules 14 (ruling 182 (1) to (3); plan capo-improve.md 1.3). Pure data and
// functions, read by nothing yet: lane A numbers rules 14 and wires these into state.js, war.js and rivals.js.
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
/**
 * Might above the table, with its reasons: army raised +1 a level, works grown by half since the start +1; 2 at most.
 * room: how far it may still rise, when other parts of strength() already lift it (see mightRoom).
 */
export function mightParts({ army = 0, works = 0, worksStart = 0 } = {}, room = DEV.armyMost) {
  const parts = [];
  if (army > 0) parts.push(["army raised", clamp(army, 0, DEV.armyMost)]);
  if (worksStart > 0 && works >= worksStart * DEV.grown) parts.push(["its works", 1]);
  let left = clamp(room, 0, DEV.armyMost);
  return parts.map(([w, n]) => { const k = Math.min(n, left); left -= k; return [w, k]; }).filter(([, n]) => n > 0);
}
/** A province taken by a costly win loses a level of works. */
export const sacked = (dev) => ({ ...dev, works: Math.max(0, (dev?.works || 0) - 1) });

// ---- the designs completed (phase 2): starts, the ledger, projects month by month, the year, forts, build words ----
// A country's growth is kept in two plain blocks a save can hold: dev, {province id: {works, forts}}, and a ledger
// for each country, {coin, running: [project], army, fleet, worksStart}. Months are whole numbers (score.js monthOf).

/** Where a province starts on an invented world: a capital at works 2, open coast or plain at 1, the rest 0; +1 at might 7. */
export const TERRAIN_WORKS = { coast: 1, plain: 1 };
export const startInvented = ({ capital = false, terrain = "", might = 0 } = {}) => ({ works: clamp((capital ? 2 : TERRAIN_WORKS[terrain] || 0) + (might >= 7 ? 1 : 0), 0, DEV.most), forts: 0 });
/**
 * Every province's start: {id: {works, forts}}. provinces: [{id, country, capital, ranked, terrain}]; a province
 * with a terrain word and no ranked flag is read as an invented world's. Also what an older game is given on the day
 * it is opened under rules 14.
 */
export function startWorld(provinces, mightOf = () => 0) {
  return Object.fromEntries(provinces.map((p) => [p.id, p.ranked === undefined && p.terrain ? startInvented({ ...p, might: mightOf(p.country) }) : startDev({ ...p, might: mightOf(p.country) })]));
}
/** The works points of a list of provinces. */
export const worksOf = (dev, ids) => ids.reduce((a, id) => a + (dev[id]?.works || 0), 0);
/** A country's ledger on its first day: coin from its treasury step (2, sound, unless given), nothing running. */
export const newLedger = (worksStart = 0, step = 2) => ({ coin: coinOf(step), running: [], army: 0, fleet: 0, worksStart });

/** The words for a project: "a fort in Lublin", "works in Lublin", "raising the army", "a fleet". */
export const buildWords = (kind, place = "") => (kind === "army" ? "raising the army" : kind === "fleet" ? "a fleet" : kind === "fort" ? `a fort in ${place}` : `works in ${place}`);
/**
 * Begin a project: {ok, why, ledger, project, line}. c: {provinces (how many it holds), coastal, might, id (the
 * province, for works and forts), place (its name)}; dev: that province's tracks. The coin is spent on the day.
 */
export function begin(ledger, kind, c, dev = null, now = 0) {
  const r = canBuild(kind, { ...c, coin: ledger.coin, running: ledger.running, army: ledger.army, fleet: ledger.fleet }, dev, now);
  if (!r.ok) return { ok: false, why: r.why, ledger };
  const p = PROJECTS[kind];
  return { ok: true, why: "", project: r.project, ledger: { ...ledger, coin: ledger.coin - p.coin, running: [...ledger.running, r.project] }, line: `begins ${buildWords(kind, c.place)}, for ${p.coin} coin over ${p.months} months` };
}
/**
 * The month's projects: those due by `now` are finished, each raising its track one level (never past the most); a
 * works or fort project in a province the country no longer stands in is stopped, its coin lost. holds(id): whether
 * the country still holds the province (owner and holder both). Returns {ledger, dev, done: [{kind, id, level}],
 * stopped: [project]}; dev is a new object where a province changed.
 */
export function settleProjects(ledger, dev, now, holds = () => true) {
  const { done, running } = dueProjects(ledger.running, now), stopped = running.filter((r) => r.id && !holds(r.id));
  let next = { ...ledger, running: running.filter((r) => !stopped.includes(r)) }, map = dev;
  const out = [];
  for (const r of done) {
    if (r.id && !holds(r.id)) { stopped.push(r); continue; }
    if (r.kind === "army" || r.kind === "fleet") { const level = Math.min(PROJECTS[r.kind].most, (next[r.kind] || 0) + 1); next = { ...next, [r.kind]: level }; out.push({ kind: r.kind, level }); continue; }
    const track = PROJECTS[r.kind].track, was = map[r.id] || { works: 0, forts: 0 }, level = Math.min(DEV.most, (was[track] || 0) + 1);
    map = { ...map, [r.id]: { ...was, [track]: level } };
    out.push({ kind: r.kind, id: r.id, level });
  }
  return { ledger: next, dev: map, done: out, stopped };
}
/** A finished project's words for the receipt: "a fort stands in Lublin (forts 1)", "the army is raised (+1)". */
export const doneWords = (d, place = "") => (d.kind === "army" ? `the army is raised (+${d.level} above the table)` : d.kind === "fleet" ? "a fleet is ready to cross open sea" : d.kind === "fort" ? `a fort stands in ${place} (forts ${d.level})` : `works grow in ${place} (works ${d.level})`);

/**
 * The year's end for one country: {sum, coin, step}. ids: the provinces it owns; heldIds: those of them an enemy
 * holds (they pay nothing); c: {trade, tributeIn, tributeOut, wars}. The step is the treasury word's, 0 to 4.
 */
export function yearOf(ledger, dev, ids, heldIds = [], c = {}) {
  const sum = yearSum({ works: worksOf(dev, ids), held: worksOf(dev, heldIds), army: ledger.army, trade: c.trade || 0, tributeIn: c.tributeIn || 0, tributeOut: c.tributeOut || 0, wars: c.wars || 0 });
  const coin = afterYear(ledger.coin, sum);
  return { sum, coin, step: coinStep(coin) };
}
const TREASURY = ["empty", "strained", "sound", "full", "overflowing"]; // state.js GAUGES.t's words, in its order
const signed = (n) => (n > 0 ? `+${n}` : `${n}`);
/** The receipt's line: "the year's sum: works +2, wars -1: +1; coin 11, treasury sound". */
export const yearLine = (y) => `the year's sum: ${y.sum.parts.map(([w, n]) => `${w} ${signed(n)}`).join(", ") || "nothing in or out"}: ${signed(y.sum.net)}; coin ${y.coin}, treasury ${TREASURY[y.step]}`;

/** How far strength may still rise above the table, given the parts strength() already has: 2 less what they add. */
export const mightRoom = (parts = []) => Math.max(0, DEV.armyMost - parts.reduce((a, [, n]) => a + Math.max(0, n), 0));
/** The fort's part in an attack's sum, in attackPlan's shape: ["fortified", -5 a level], or ["", 0] with no fort. */
export const fortPart = (level) => (fortChance(level) ? ["fortified", fortChance(level)] : ["", 0]);

/**
 * What to build by rule, for a rival (its temper's order) or for "let the council choose": {kind, id} or null.
 * order: kinds first to last; c: {coin, running, provinces, coastal, might, army, fleet}; mine: [{id, works, forts,
 * border, capital}]. A fort goes where a border is least fortified; works where they stand highest below the most.
 */
export function chooseBuild(order, c, mine, dev = {}) {
  const tracks = (p) => ({ works: dev[p.id]?.works ?? p.works ?? 0, forts: dev[p.id]?.forts ?? p.forts ?? 0 });
  const byId = (a, b) => (b.capital ? 1 : 0) - (a.capital ? 1 : 0) || (a.id < b.id ? -1 : 1);
  for (const kind of order) {
    if (kind === "army" || kind === "fleet") { if (canBuild(kind, c).ok) return { kind }; continue; }
    const list = kind === "fort" ? mine.filter((p) => p.border).sort((a, b) => tracks(a).forts - tracks(b).forts || byId(a, b)) : [...mine].sort((a, b) => tracks(b).works - tracks(a).works || byId(a, b));
    const p = list.find((x) => canBuild(kind, { ...c, id: x.id }, tracks(x)).ok);
    if (p) return { kind, id: p.id };
  }
  return null;
}
/** The council's order when the player lets it choose: works at peace, forts and the army at war. */
export const councilOrder = (atWar) => (atWar ? ["fort", "army", "works", "fleet"] : ["works", "fort", "army", "fleet"]);
/** A policy of typed.js that now begins a project, and which: "strengthen the army" raises the army; "works" builds works. */
export const POLICY_PROJECT = { army: "army", works: "works" };

/**
 * Build words typed by the player: {kind, id, said} ("Understood as: a fort in Lublin"), or null when the words ask
 * for nothing to build. find(name): {id, name} for a province of the country, or null. Read before typed.js's
 * policies, whose army words include "fortify".
 */
export function readBuild(text, find = () => null) {
  const low = String(text || "").toLowerCase().trim(), say = (kind, p) => ({ kind, ...(p ? { id: p.id } : {}), said: `Understood as: ${buildWords(kind, p?.name)}` });
  if (/\b(raise|build up|enlarge|strengthen)\b.*\barmy\b/.test(low)) return say("army");
  if (/\b(build|launch|fit out)\b.*\b(a fleet|ships|a navy|warships)\b/.test(low)) return say("fleet");
  const at = low.match(/\b(?:in|at|for|of)\s+(.+?)[.!]?$/) || low.match(/^(?:fortify|develop|improve)\s+(.+?)[.!]?$/), p = at ? find(at[1]) : null;
  if (!p) return null;
  if (/\b(forts?|fortif\w*|walls?|garrison)\b/.test(low)) return say("fort", p);
  if (/\b(works|roads?|mills?|ports?|harbou?rs?|develop|improve|railways?)\b/.test(low)) return say("works", p);
  return null;
}

/** A save's growth blocks, checked against the map: {dev, ledgers}. Anything unknown or out of range is dropped. */
export function keepGrowth(s, isProvince = () => true, isCountry = () => true) {
  const obj = (o) => (o && typeof o === "object" && !Array.isArray(o) ? o : {}), int = (n, hi) => (Number.isInteger(n) ? clamp(n, 0, hi) : 0);
  const dev = Object.fromEntries(Object.entries(obj(s?.dev)).filter(([id, d]) => isProvince(id) && d && typeof d === "object").map(([id, d]) => [id, { works: int(d.works, DEV.most), forts: int(d.forts, DEV.most) }]));
  const project = (r) => r && PROJECTS[r.kind] && Number.isInteger(r.from) && Number.isInteger(r.due) && (!r.id || isProvince(r.id));
  const ledgers = Object.fromEntries(Object.entries(obj(s?.ledgers)).filter(([c, l]) => isCountry(c) && l && typeof l === "object").map(([c, l]) => [c, {
    coin: int(l.coin, DEV.coin), running: (Array.isArray(l.running) ? l.running : []).filter(project).slice(0, 3).map((r) => ({ kind: r.kind, ...(r.id ? { id: r.id } : {}), from: r.from, due: r.due, to: int(r.to, DEV.most) })),
    army: int(l.army, DEV.armyMost), fleet: int(l.fleet, 1), worksStart: int(l.worksStart, 999),
  }]));
  return { dev, ledgers };
}
