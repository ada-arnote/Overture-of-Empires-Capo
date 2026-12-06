// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo's screen for story rules 14 (docs/plans/capo-improve.md 1.3 to 1.5, mock-up 3; phase 3, lane F): the province card's
// works and forts with Build, the country card's temper, aim, might and the year's sum, the top bar's rank and the age's
// years left, the reckoning at the end of an age, and the two settings (the age's length and the fall of governments).
// Plain sums of the game, tested in Node (test/capogrow.test.mjs); no page is touched when this is loaded, and
// site/game.js and site/court.js draw them. Lane B's pure functions (src/story/develop.js, tempers.js, score.js) are read
// directly; what the rules keep in the game is read through one adapter, R, so the screen waits on lane A's wiring with
// guards and never on a name:
//   R.dev(g)          -> { [province]: { works, forts } } or null     g.dev (rules14-handoff 1)
//   R.ledger(g, c)    -> { coin, running: [project], army, fleet, worksStart } or null   g.ledgers[c] (develop.js keepGrowth)
//   R.temper(g, c)    -> [temper, aim] or null                        g.tempers[c] (tempers.js keepTempers)
//   R.table(g)        -> [[code, total, rank]] or null                the year's standing (score.js yearStanding().table)
//   R.parts(g, c)     -> [[words, n]] or null                         that country's parts of it
//   R.year(g, c)      -> { sum, coin, step } or null                  the last year's sum (develop.js yearOf)
// Until lane A merges, FIELDS guesses g.dev, g.ledgers, g.tempers, g.ranked {table, parts} and g.years {code: yearOf};
// game.js passes r14({...}) with the names lane A chose. Every part answers null when its field is missing, so a game
// before rules 14 shows nothing new. The age and the fall switch are this page's own: g.age = { years, from } and g.fall.
import { DEV, PROJECTS, canBuild, chooseBuild, coinStep, councilOrder, fortChance, slotsFor, yearLine } from "../src/story/develop.js";
import { AIMS, TEMPERS, aimCount, temperLine } from "../src/story/tempers.js";
import { AGE, FALL_SETTING, ageState, holdState, holdWords, monthOf, rankOf, rankWords } from "../src/story/score.js";
import { AMBITIONS } from "../src/story/ambitions.js";
import { gaugeOf } from "../src/story/state.js";

const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
/** Where lane A keeps rules 14 in the game: a guess until merge, set right in site/game.js with r14({...}). */
export const FIELDS = Object.freeze({
  dev: (g) => obj(g?.dev),
  ledger: (g, c) => obj(g?.ledgers?.[c]),
  temper: (g, c) => (Array.isArray(g?.tempers?.[c]) && TEMPERS[g.tempers[c][0]] ? g.tempers[c] : null),
  table: (g) => (Array.isArray(g?.ranked?.table) && g.ranked.table.length ? g.ranked.table : null),
  parts: (g, c) => (Array.isArray(g?.ranked?.parts?.[c]) ? g.ranked.parts[c] : null),
  year: (g, c) => (obj(g?.years?.[c])?.sum ? g.years[c] : null),
});
export const r14 = (over = {}) => ({ ...FIELDS, ...over });

// ---- words swap (lane C): plain placeholder text, each line to be replaced by lane C's words at merge ----
const signed = (n) => (n > 0 ? `+${n}` : `${n}`);
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;
export const WORDS = {
  track: (k) => (k === "forts" ? "Forts" : "Works"),
  pips: (n, most = DEV.most) => `${"●".repeat(n)}${"○".repeat(Math.max(0, most - n))}`,
  level: (n, most = DEV.most) => `${n} of ${most}`,
  fortNote: (n) => (n ? `an attacker here ${n}` : ""),
  kind: (k) => ({ works: "works", fort: "a fort", army: "raising the army", fleet: "a fleet" })[k] || k,
  building: (b) => `Being built: ${WORDS.kind(b.kind)}${b.to ? `, level ${b.to}` : ""}. ${b.left ? `${plural(b.left, "month")} left of ${b.months}` : "Done at the turn's end"}.`,
  head: (c) => `${{ works: "Works", fort: "Fort", army: "Raise the army", fleet: "A fleet" }[c.kind]}${c.to && c.kind !== "fleet" ? ` to ${c.to}` : ""}`,
  // a Build button: "Works to 3 · 2 coin · 12 months", or "Fort to 3 · after this one" when it cannot begin
  choice: (c) => (c.ok || !c.why ? `${WORDS.head(c)} · ${c.coin} coin · ${c.months} months` : `${WORDS.head(c)} · ${c.why}`),
  after: "after this one",
  ordered: "ordered",
  council: "Let the council choose",
  slots: (s, coin, word) => `Projects running: ${s.used} of ${s.of}. Treasury: ${word} (${coin} of ${DEV.coin}).`,
  rank: (r) => rankWords(r),
  rankShort: (r) => `${r.rank} of ${r.of}`,
  standing: (r) => `${ordinal(r.rank)} among nations this year`,
  ageLeft: (a) => (a.over ? "the age is over" : a.left ? `${plural(a.left, "year")} left` : "under a year left"),
  above: (n) => `${signed(n)} above the table, +${DEV.armyMost} at most`,
  grade: (gr) => (gr ? `${gr[0].toUpperCase()}${gr.slice(1)}` : "Not yet met"),
};

// ---- the age and the fall: this page's own settings, read by lane B's state.js ----
/** The age's choices for a select: [[years or null, words]]. */
export const AGE_CHOICES = AGE.choices.map((y) => [y, y ? `${y} years` : "No end"]);
/** The game's age: { years (null for no end), from (its first day) }. An older game is given the default from its tally's first day. */
export const ageOf = (g) => ({ years: obj(g?.age) && "years" in g.age && (g.age.years === null || AGE.choices.includes(g.age.years)) ? g.age.years : AGE.years, from: /^\d{4}-\d{2}-\d{2}$/.test(g?.age?.from || "") ? g.age.from : g?.tally?.from || g?.date });
/** Set the age's length. Returns false for a length not offered. */
export function setAge(g, years) { if (!AGE.choices.includes(years)) return false; g.age = { ...ageOf(g), years }; return true; }
/** Whether governments fall (score.js FALL_SETTING; on by default). */
export const fallOn = (g) => (typeof g?.fall === "boolean" ? g.fall : FALL_SETTING.on);
export const setFall = (g, on) => { g.fall = !!on; };
/** Where the age stands now (score.js ageState); first: the day the turn just closed began, so reckon is true on the turn that crosses its end. */
export const ageNow = (g, first = g.date) => { const a = ageOf(g); return ageState(a.from, a.years, g.date, first); };

// ---- what a country can build, with the orders already given this turn counted as begun ----
/** The BUILD orders given this turn: [{ kind, id? }]. Lane A's verb BUILD: target the province (works, fort) or the country (army, fleet), detail the kind. */
export const buildOrders = (g, c = g.player) => (g.orders || []).filter((o) => o.verb === "BUILD" && PROJECTS[o.detail]).map((o) => ({ kind: o.detail, ...(o.target !== c ? { id: o.target } : {}) }));
/** The facts canBuild reads for c, with this turn's orders spent: { coin, running, provinces, coastal, might, army, fleet }. */
export function buildFacts(g, geo, c, R, o = {}) {
  const L = R.ledger(g, c);
  if (!L) return null;
  const queued = c === g.player ? buildOrders(g, c) : [];
  return { coin: (L.coin || 0) - queued.reduce((a, q) => a + PROJECTS[q.kind].coin, 0), running: [...(L.running || []), ...queued.map((q) => ({ ...q, queued: true }))], provinces: geo.holds(c), coastal: !!o.coastal, might: o.might || 0, army: L.army || 0, fleet: L.fleet || 0 };
}
const choiceOf = (kind, facts, level, id, now, queued) => {
  const p = PROJECTS[kind], r = canBuild(kind, { ...facts, ...(id ? { id } : {}) }, id ? level : null, now);
  const ordered = queued.some((q) => q.kind === kind && (!id || q.id === id)), again = !r.ok && facts.running.some((x) => !x.queued && x.kind === kind && (!id || x.id === id));
  const to = (id ? level?.[p.track] : facts[p.track]) + 1;
  return { kind, ...(id ? { id } : {}), to: Math.min(to, p.most), coin: p.coin, months: p.months, ok: r.ok && !ordered, ordered, why: ordered ? WORDS.ordered : again ? WORDS.after : r.why };
};

/**
 * The province card's growth: { works, forts, fort, building: [{kind, to, left, months}], mine, choices: [{kind, to, coin,
 * months, ok, ordered, why}], slots: {used, of}, coin, word }, or null before rules 14. Build choices only for the player's own
 * province, held by them, outside citizen mode. o: { holder, coastal, might } lent by the page.
 */
export function provinceGrowth(g, geo, id, R, o = {}) {
  const dev = R.dev(g);
  if (!dev) return null;
  const owner = geo.owner(id), holder = o.holder ?? owner, d = { works: dev[id]?.works || 0, forts: dev[id]?.forts || 0 }, now = monthOf(g.date), L = R.ledger(g, owner);
  const building = (L?.running || []).filter((r) => r.id === id).map((r) => ({ kind: r.kind, to: r.to, left: Math.max(0, r.due - now), months: r.due - r.from }));
  const me = g.player, mine = owner === me && holder === me && g.mode !== "citizen", facts = mine ? buildFacts(g, geo, me, R, o) : null, queued = mine ? buildOrders(g, me) : [];
  const choices = facts ? ["works", "fort"].map((k) => choiceOf(k, facts, d, id, now, queued)) : [];
  return { works: d.works, forts: d.forts, fort: fortChance(d.forts), building, mine, choices, ...(facts ? { slots: { used: facts.running.length, of: slotsFor(facts.provinces) }, coin: Math.max(0, facts.coin), word: TREASURY[coinStep(facts.coin)] } : {}) };
}
const TREASURY = ["empty", "strained", "sound", "full", "overflowing"]; // state.js GAUGES.t's words

/** The country-wide projects (army and fleet) for the player: choices and what is being built, or null before rules 14. */
export function countryBuild(g, geo, R, o = {}) {
  const me = g.player, L = R.ledger(g, me);
  if (!R.dev(g) || !L || g.mode === "citizen") return null;
  const now = monthOf(g.date), facts = buildFacts(g, geo, me, R, o), queued = buildOrders(g, me);
  const building = (L.running || []).filter((r) => !r.id).map((r) => ({ kind: r.kind, to: r.to, left: Math.max(0, r.due - now), months: r.due - r.from }));
  return { building, choices: ["army", "fleet"].map((k) => choiceOf(k, facts, null, null, now, queued)), council: councilPick(g, geo, R, o), army: L.army || 0, fleet: L.fleet || 0 };
}
/** "Let the council choose": what the council would begin by rule, { kind, id? } or null. mine: the page's [{id, border, capital}]. */
export function councilPick(g, geo, R, o = {}) {
  const me = g.player, facts = buildFacts(g, geo, me, R, o), dev = R.dev(g);
  if (!facts || !dev) return null;
  const atWar = (g.wars || []).some((w) => w.pair.split("|").includes(me));
  return chooseBuild(councilOrder(atWar), facts, o.mine || [], dev);
}
/** The order a Build button gives: what the actions list shows and what lane A's verb BUILD reads. */
export const buildOrder = (g, kind, id, place) => ({ text: `Begin ${kind === "army" ? "raising the army" : kind === "fleet" ? "a fleet" : kind === "fort" ? `a fort in ${place}` : `works in ${place}`}.`, verb: "BUILD", target: id || g.player, detail: kind });

// ---- the country card ----
/** What an aim's count reads for c, from what the page can see: holdings, treaties and gauges. Others count 0 until lane A lends them. */
export function aimFacts(g, geo, c) {
  const mine = (g.treaties || []).filter((t) => t.pair.split("|").includes(c));
  return { holds: geo.holds(c), base: geo.base ? geo.base(c) : geo.holds(c), pacts: mine.filter((t) => t.kind === "defence" || t.kind === "alliance").length, treaties: mine.length, gauges: { s: gaugeOf(g, c, "s"), t: gaugeOf(g, c, "t"), m: gaugeOf(g, c, "m") } };
}
const COUNTED = new Set(["grow", "friends", "trade", "golden"]); // the aims the page can count by itself; the rest show no count until lane A's
/** The temper line, "Temper: Revanchist. Aim: What was ours, 2 of 4.", or "" for a country with none. count(c, aim): lane A's {have, need}, optional. */
export function temperWords(g, geo, c, R, count = null) {
  const t = R.temper(g, c);
  if (!t) return "";
  const [temper, aim] = t, title = AIMS.includes(aim) ? AMBITIONS[aim]?.title : "", n = count ? count(c, aim) : COUNTED.has(aim) ? aimCount(aim, aimFacts(g, geo, c)) : null;
  return temperLine(temper, title, n?.have, n?.need);
}
/** Might above the table, from a strength() result: { above, words } with the +2 cap shown; null when nothing lifts it. */
export function mightCap(s) {
  const above = (s?.parts || []).reduce((a, [, n]) => a + Math.max(0, n), 0);
  return above > 0 ? { above, words: WORDS.above(above) } : null;
}
/**
 * The country card: { temper, strength, cap, standing, parts, year }, each "" or null when the rules do not keep it yet. s: the
 * page's strength(g, geo, c). The year's sum shows for the player, or for another country when o.reads is true.
 */
export function countryCard(g, geo, c, R, s, o = {}) {
  const table = R.table(g), r = table ? rankOf(table, c) : null, y = c === g.player || o.reads ? R.year(g, c) : null;
  return { temper: temperWords(g, geo, c, R, o.count), strength: o.line ? o.line(s) : "", cap: R.dev(g) ? mightCap(s) : null, standing: r ? WORDS.standing(r) : "", parts: c === g.player ? R.parts(g, c) || [] : [], year: y ? yearLine(y) : "" };
}

// ---- the top bar ----
/** The rank and the age's years left: { text, short, title } or null. "Ranked 2 of 3 among nations · 18 years left". */
export function rankChip(g, R) {
  const table = R.table(g), r = table ? rankOf(table, g.player) : null, a = ageNow(g);
  const parts = [r ? WORDS.rank(r) : "", a.end ? WORDS.ageLeft(a) : ""].filter(Boolean);
  if (!parts.length) return null;
  return { text: parts.join(" · "), short: [r ? WORDS.rankShort(r) : "", a.end ? (a.over ? "Age over" : a.left ? `${a.left}y` : "<1y") : ""].filter(Boolean).join(" · "), title: [r ? `${WORDS.rank(r)}, counted at the year's end.` : "", `${a.words}.`].filter(Boolean).join(" "), over: a.over };
}

// ---- the end of an age ----
/** The ambition's grade: met ones (g.done, lane A adds .grade) and the one held now, by holdState. */
export function ambitionGrades(g) {
  const met = (g.done || []).map((d) => ({ title: AMBITIONS[d.id]?.title || d.said, said: d.said, date: d.date, grade: d.grade || null }));
  const o = g.goal, now = /^\d{4}-\d{2}-\d{2}$/.test(o?.since || "") ? holdState(o.id, monthOf(o.since), Number.isInteger(o.at) ? o.at : null, monthOf(g.date)) : null;
  return { met, now: now ? { title: AMBITIONS[o.id]?.title || o.id, words: holdWords(now), grade: now.grade, met: now.met } : null };
}
/**
 * The reckoning of an age: { from, to, years, rows: [{code, total, rank, me}] (the top ten and the player's own), parts,
 * ambition, over }. name(c) for the rows' words is the page's.
 */
export function ageReckoning(g, R, most = 10) {
  const a = ageOf(g), st = ageNow(g), table = R.table(g) || [], me = g.player;
  const rows = table.filter(([c], i) => i < most || c === me).map(([code, total, rank]) => ({ code, total, rank, me: code === me }));
  return { from: a.from, to: st.end || g.date, years: a.years, over: st.over, rows, of: table.length, parts: R.parts(g, me) || [], ambition: ambitionGrades(g) };
}
