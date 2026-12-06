// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo's screen for story rules 14 (docs/plans/capo-improve.md 1.3 to 1.5, mock-up 3; phase 3, lane F): the province card's
// works and forts with Build, the country card's temper, aim, might and the year's sum, the top bar's rank and the age's
// years left, the reckoning at the end of an age, and the two settings (the age's length and the fall of governments).
// Plain sums of the game, tested in Node (test/capogrow.test.mjs); no page is touched when this is loaded, and
// site/game.js and site/court.js draw them. Lane B's pure functions (src/story/develop.js, tempers.js, score.js) are read
// directly; what the rules keep in the game is read through one adapter, R, so the screen reads rules 14 with guards
// and never on a name:
//   R.dev(g)          -> { [province]: { works, forts } } or null     g.dev (rules14-handoff 1)
//   R.ledger(g, c)    -> { coin, running: [project], army, fleet, worksStart } or null   g.ledgers[c] (develop.js keepGrowth)
//   R.temper(g, c)    -> [temper, aim] or null                        g.tempers[c] (tempers.js keepTempers)
//   R.table(g)        -> [[code, total, rank]] or null                the year's standing (score.js yearStanding().table)
//   R.parts(g, c)     -> [[words, n]] or null                         that country's parts of it
//   R.year(g, c)      -> { sum, coin, step } or null                  the last year's sum (develop.js yearOf's shape, from g.years)
//   R.rank(g, c)      -> { rank, of, total } or null                  the player's own standing (g.rank), over the table's row
// FIELDS are rules 14's own names (docs/plans/rules14-api.md, "After the merge"), and site/game.js passes them to r14({...}).
// Every part answers null when its field is missing, so a game before rules 14 shows nothing new. The age and the fall
// are lane B's: g.age = { start, years } (an older screen's from is read as start), g.fall false when off (settings.js).
// The words are lane C's (src/story/buildwords.js), in the game's era.
import { DEV, PROJECTS, canBuild, chooseBuild, coinStep, councilOrder, fortChance, slotsFor, yearLine } from "../src/story/develop.js";
import { AIMS, TEMPERS, aimCount } from "../src/story/tempers.js";
import { AGE, ageState, holdState, holdWords, monthOf, rankOf } from "../src/story/score.js";
import { AMBITIONS } from "../src/story/ambitions.js";
import { gaugeOf } from "../src/story/state.js";
import { setAge as setAgeRules, setFall as setFallRules } from "../src/story/settings.js";
import { temperView } from "../src/story/worldrules.js";
import { ageLine, coinLine, gradeName, holdLine, mightLine, projectLine, projectName, rankLabel, reckoning, standingLine, temperCardLine, yearSumLine } from "../src/story/buildwords.js";

const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
/**
 * A country's last year as yearSumLine reads it ({ sum: {income, upkeep, net, parts}, coin, step }), from rules 14's
 * g.years[c] = { income, upkeep, net, parts? } (parts for the player only) and the coin the ledger holds now. A shape
 * already in yearOf's form is taken as it is. Another country's year, kept without its parts, reads as income and upkeep.
 */
export function yearFrom(g, c) {
  const y = obj(g?.years?.[c]);
  if (!y) return null;
  if (obj(y.sum)) return y;
  if (!Number.isInteger(y.net)) return null;
  const coin = Number.isInteger(g.ledgers?.[c]?.coin) ? g.ledgers[c].coin : 0, income = y.income || 0, upkeep = y.upkeep || 0;
  const parts = Array.isArray(y.parts) ? y.parts : [["income", income], ["upkeep", -upkeep]].filter(([, n]) => n);
  return { sum: { income, upkeep, net: y.net, parts }, coin, step: coinStep(coin) };
}
/** Where rules 14 keeps growth, tempers and the year's standing in the game (site/game.js passes these to r14). */
export const FIELDS = Object.freeze({
  dev: (g) => obj(g?.dev),
  ledger: (g, c) => obj(g?.ledgers?.[c]),
  temper: (g, c) => (Array.isArray(g?.tempers?.[c]) && TEMPERS[g.tempers[c][0]] ? g.tempers[c] : null),
  table: (g) => (Array.isArray(g?.ranked?.table) && g.ranked.table.length ? g.ranked.table : null),
  parts: (g, c) => (Array.isArray(g?.ranked?.parts?.[c]) ? g.ranked.parts[c] : null),
  year: yearFrom,
  // the player's own standing, g.rank = {year, rank, of, total, was, parts, lean}: g.ranked.table keeps only the first twenty
  // and the player, so its length is not the count of nations
  rank: (g, c) => (c === g?.player && Number.isInteger(g?.rank?.rank) && Number.isInteger(g.rank.of) ? { rank: g.rank.rank, of: g.rank.of, total: g.rank.total ?? 0 } : null),
});
/** Where c stands in the year's table: R.rank (the player's own count) before the table's row, whose `of` is only the rows kept,
 *  so another country's row is counted out of every nation, as the player's is (beta-2 review: "first of 21" beside "41 of 250"). */
export const standOf = (g, R, c) => {
  const mine = R.rank?.(g, c);
  if (mine) return mine;
  const row = R.table(g) ? rankOf(R.table(g), c) : null, all = R.rank?.(g, g?.player)?.of;
  return row && Number.isInteger(all) && all >= row.of ? { ...row, of: all } : row;
};
export const r14 = (over = {}) => ({ ...FIELDS, ...over });

// ---- the words: lane C's (src/story/buildwords.js) in the game's era; the numbers on a button or a track stay plain ----
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
export const WORDS = {
  track: (k) => (k === "forts" ? "Forts" : "Works"),
  pips: (n, most = DEV.most) => `${"●".repeat(n)}${"○".repeat(Math.max(0, most - n))}`,
  level: (n, most = DEV.most) => `${n} of ${most}`,
  fortNote: (n) => (n ? `an attacker here ${n}` : ""),
  /** A project's kind in the era: "roads, rail and ports", "walls". */
  kind: (g, k) => projectName(g, k),
  /** "Fortifications at Mazovia; done in August 2027 (to 2). 5 months left of 9." b: provinceGrowth's or countryBuild's building. */
  building: (g, geo, b) => `${projectLine(g, geo, b)} ${b.left ? `${plural(b.left, "month")} left of ${b.months}.` : "Done at the turn's end."}`,
  head: (g, c) => `${cap(projectName(g, c.kind))}${c.to && c.kind !== "fleet" ? ` to ${c.to}` : ""}`,
  // a Build button: "Roads, rail and ports to 3 · 2 coin · 12 months", or "Fortifications to 3 · after this one" when it cannot begin
  choice: (g, c) => (c.ok || !c.why ? `${WORDS.head(g, c)} · ${c.coin} coin · ${c.months} months` : `${WORDS.head(g, c)} · ${c.why}`),
  after: "after this one",
  ordered: "ordered",
  council: "Let the council choose",
  /** "Projects running: 1 of 2. The treasury is sound: 9 coin of 20." */
  slots: (g, s, coin) => `Projects running: ${s.used} of ${s.of}. ${coinLine(g, coin)}`,
  rank: (g, r) => rankLabel(g, r),
  rankShort: (r) => `${r.rank} of ${r.of}`,
  ageLeft: (a) => (a.over ? "the age is over" : a.left ? `${plural(a.left, "year")} left` : "under a year left"),
  grade: (g, gr) => (gr ? cap(gradeName(g, gr)) : "Not yet met"),
};

// ---- the age and the fall: lane B's settings (src/story/settings.js, state.js startGrowth) ----
/** The age's choices for a select: [[years or null, words]]. */
export const AGE_CHOICES = AGE.choices.map((y) => [y, y ? `${y} years` : "No end"]);
/** The game's age: { years (null for no end), from (its first day) }. rules 14 keeps g.age = { start, years }; an older screen's from is read as start. */
export const ageOf = (g) => {
  const a = obj(g?.age), day = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "");
  return { years: a && "years" in a && (a.years === null || AGE.choices.includes(a.years)) ? a.years : AGE.years, from: day(a?.start) ? a.start : day(a?.from) ? a.from : g?.tally?.from || g?.date };
};
/** Set the age's length (settings.js setAge, counted from the age's first day). Returns false for a length not offered. */
export const setAge = (g, years) => !!setAgeRules(g, years);
/** Whether governments fall: on unless g.fall is false (settings.js). */
export const fallOn = (g) => g?.fall !== false;
export const setFall = (g, on) => { setFallRules(g, !!on); };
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
  const building = (L?.running || []).filter((r) => r.id === id).map((r) => ({ kind: r.kind, id, to: r.to, due: r.due, left: Math.max(0, r.due - now), months: r.due - r.from }));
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
  const building = (L.running || []).filter((r) => !r.id).map((r) => ({ kind: r.kind, to: r.to, due: r.due, left: Math.max(0, r.due - now), months: r.due - r.from }));
  const choices = ["army", "fleet"].map((k) => choiceOf(k, facts, null, null, now, queued)), dev = R.dev(g), mine = o.mine || [];
  // what the Build sheet offers the council to weigh (lives.js buildCounsel): works and a fort where each would go by rule, the army and a fleet
  const open = [...["works", "fort"].map((k) => chooseBuild([k], facts, mine, dev)).filter(Boolean), ...choices.filter((c) => c.ok).map((c) => ({ kind: c.kind }))];
  return { building, choices, open, council: councilPick(g, geo, R, o), army: L.army || 0, fleet: L.fleet || 0 };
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
const COUNTED = new Set(["grow", "friends", "trade", "golden"]); // the aims the page can count by itself, when the rules lend no count
/**
 * The temper line in the era, "Temper: Revanchist. Aim: What was ours, 2 of 4.", or "" for a country with none (worldrules.js
 * temperView). count(c, aim): the rules' own {have, need} (rivals.js aimView); without it, the aims the page can count.
 */
export function temperWords(g, geo, c, R, count = null) {
  if (!R.temper(g, c)) return "";
  const own = count || ((x, aim) => (COUNTED.has(aim) ? aimCount(aim, aimFacts(g, geo, x)) : {})), v = temperView(g, geo, c, own);
  if (!v) return "";
  // beta-2 review: an aim with nothing to count (no land lost to win back) says so, never "0 of 0"
  const title = AIMS.includes(v.aim) ? AMBITIONS[v.aim]?.title || "" : "", none = v.need === 0;
  const line = temperCardLine(g, v.temper, title, none ? null : v.have, none ? null : v.need);
  return none && title ? line.replace(/\.$/, ", with nothing to count yet.") : line;
}
/** Might above the table in the era's words, with its reasons and the cap of two ("" when nothing lifts it): buildwords.js mightLine. */
export function mightCap(g, geo, c, s) {
  const parts = (s?.parts || []).filter(([w, n]) => n > 0 && (w === "army raised" || w === "its works")), above = parts.reduce((a, [, n]) => a + n, 0);
  return above > 0 ? { above, words: mightLine(g, geo, c, parts, DEV.armyMost) } : null;
}
/**
 * The country card: { temper, strength, cap, standing, parts, year }, each "" or null when the rules do not keep it yet. s: the
 * page's strength(g, geo, c). The year's sum shows for the player, or for another country when o.reads is true; the standing's
 * parts for the player only. o.count: the rules' aim count (rivals.js aimView).
 */
export function countryCard(g, geo, c, R, s, o = {}) {
  const r = standOf(g, R, c), y = c === g.player || o.reads ? R.year(g, c) : null, parts = c === g.player ? R.parts(g, c) || [] : [];
  return { temper: temperWords(g, geo, c, R, o.count), strength: o.line ? o.line(s) : "", cap: R.dev(g) ? mightCap(g, geo, c, s) : null, standing: r ? standingLine(g, geo, c, r, parts) : "", parts, year: y ? yearSumLine(g, geo, c, y) : "" };
}

// ---- the top bar ----
/** The rank and the age's years left: { text, short, title } or null. "Ranked 2 of 3 among nations · 18 years left". */
export function rankChip(g, R) {
  const r = standOf(g, R, g.player), a = ageNow(g);
  const parts = [r ? WORDS.rank(g, r) : "", a.end ? WORDS.ageLeft(a) : ""].filter(Boolean);
  if (!parts.length) return null;
  return { text: parts.join(" · "), short: [r ? WORDS.rankShort(r) : "", a.end ? (a.over ? "Age over" : a.left ? `${a.left}y` : "<1y") : ""].filter(Boolean).join(" · "), title: [r ? `${WORDS.rank(g, r)}, counted at the year's end.` : "", ageLine(g, a)].filter(Boolean).join(" "), over: a.over };
}

// ---- the end of an age ----
/** The ambition's grade: met ones (g.done, with the grade ambitions.js keeps) and the one held now, by holdState, each with its line in the era (buildwords.js holdLine). */
export function ambitionGrades(g) {
  const met = (g.done || []).map((d) => { const title = AMBITIONS[d.id]?.title || d.said; return { title, said: d.said, date: d.date, grade: d.grade || null, line: holdLine(g, title, { met: true, grade: d.grade || null }) }; });
  const o = g.goal, now = /^\d{4}-\d{2}-\d{2}$/.test(o?.since || "") ? holdState(o.id, monthOf(o.since), Number.isInteger(o.at) ? o.at : null, monthOf(g.date)) : null, title = AMBITIONS[o?.id]?.title || o?.id;
  return { met, now: now ? { title, words: holdWords(now), grade: now.grade, met: now.met, line: holdLine(g, title, now) } : null };
}
/**
 * The reckoning of an age: { from, to, years, rows: [{code, total, rank, me}] (the top ten and the player's own), parts,
 * ambition, over, words, standing }. With geo, words is lane C's reckoning ({head, text}) and standing the player's
 * standingLine; name(c) for the rows is the page's.
 */
export function ageReckoning(g, R, geo = null, most = 10) {
  const a = ageOf(g), st = ageNow(g), table = R.table(g) || [], me = g.player, r = standOf(g, R, me), parts = R.parts(g, me) || [], ambition = ambitionGrades(g);
  const rows = table.filter(([c], i) => i < most || c === me).map(([code, total, rank]) => ({ code, total, rank, me: code === me }));
  const met = ambition.met.map((m) => ({ title: m.title, grade: m.grade })).concat(ambition.now?.met ? [{ title: ambition.now.title, grade: ambition.now.grade }] : []);
  const words = geo ? reckoning(g, geo, { me, years: a.years, rank: r, was: null, top: table[0]?.[0] || "", met, fell: (g.fell || []).length > 0 }) : null;
  return { from: a.from, to: st.end || g.date, years: a.years, over: st.over, rows, of: r?.of ?? table.length, parts, ambition, words, standing: geo && r ? standingLine(g, geo, me, r, parts) : "" };
}
