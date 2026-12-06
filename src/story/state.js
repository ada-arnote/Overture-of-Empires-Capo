// SPDX-License-Identifier: AGPL-3.0-or-later
// The state of a country, kept by the rules: three gauges in words, and the causes countries hold against each
// other. Whole numbers, no chance, no AI. Every gauge runs 0 to 4, starts in the middle, moves at most one step a
// turn and always for a reason the receipt gives.
//   Stability: land lost -1 (never below shaken), a war begun without a cause -1, peace +1 (to calm), an attack
//     thrown back +1, a quiet year after trouble +1, a year at war on an empty treasury -1.
//   Treasury: a year at war -1; a year at peace +1 up to sound, to full with a treaty, to overflowing with three;
//     tribute received lifts that ceiling a step, tribute paid lowers it a step (pacts.js). Story rules 14: a country
//     with a ledger keeps coin behind the word instead, and the year's sum replaces that drift (see the end of this file).
//   Mandate: land taken +1, a demand met +1, a failed attack -1, a demand refused -1; after two years it drifts
//     back to the middle.
// What they do: a country in revolt (stability 0) declares no war and makes no attack; an empty treasury declares
// no war. Crises, ambitions and the turn's beat read them too.
// A cause for war lasts five years: land taken from you, a treaty ended on you, a demand refused. Land that was
// yours, land you claim and a treaty partner under attack are causes for as long as they are so. Peace settles
// the causes between two countries.
import { monthsApart } from "./relations.js";
// story rules 14 (ruling 182): development, the treasury's coin, tempers, the standing, the age and the fall
import { DEV, PROJECTS, begin, buildWords, coinOf, coinStep, doneWords, keepGrowth, newLedger, settleProjects, startWorld, worksOf, yearLine, yearOf } from "./develop.js";
import { AGE, FALL, ageState, fallCheck, fallLine, leaning, mandateYear, monthOf, rankOf, yearStanding } from "./score.js";
import { keepTempers, temperedOf } from "./tempers.js";
import { tempersFor } from "./temperrows.js";
import { mightOf, monthsIn } from "./war.js";

export const GAUGES = {
  s: ["Stability", ["in revolt", "shaken", "steady", "calm", "united"]],
  t: ["Treasury", ["empty", "strained", "sound", "full", "overflowing"]],
  m: ["Mandate", ["rejected", "doubted", "accepted", "trusted", "acclaimed"]],
};
const MID = 2, LAPSE = 60;
export const gaugeOf = (g, c, k) => g.gauge?.[c]?.[k]?.[0] ?? MID;
export const gaugeWord = (k, n) => GAUGES[k][1][n];
/** A country's three gauges in words: "shaken, sound, trusted". */
export const gaugeWords = (g, c) => Object.keys(GAUGES).map((k) => gaugeWord(k, gaugeOf(g, c, k))).join(", ");
const fights = (g, c) => g.wars.filter((w) => w.pair.split("|").includes(c)).map((w) => w.pair.split("|").find((x) => x !== c));
const bound = (g, c, trade) => g.treaties.filter((t) => t.pair.split("|").includes(c) && (trade || t.kind !== "trade")).map((t) => t.pair.split("|").find((x) => x !== c));

/** Why `a` may go to war with `b` on the day `now`, in a few words, or "" when it has no cause. */
export function causeOf(g, geo, a, b, now = g.date) {
  const kept = g.cause?.[`${a}>${b}`];
  if (kept && monthsApart(kept[1], now) < LAPSE) return kept[0];
  for (const [id, o] of Object.entries(g.owners || {})) if (o === b && geo.place(id)?.country === a) return `${geo.place(id).name} was its own`;
  const claim = (geo.claimed?.() || []).find(([id, who]) => who === a && geo.owner(id) === b);
  if (claim) return `it claims ${geo.place(claim[0]).name}`;
  const friend = bound(g, a).find((p) => p !== b && fights(g, p).includes(b));
  return friend ? `its treaty with ${geo.name(friend)}` : "";
}
export const setCause = (g, a, b, why, now) => { g.cause = { ...(g.cause || {}), [`${a}>${b}`]: [why, now] }; };

/** The reason the rules stop a move before it is judged, or "": revolt at home, or an empty treasury. */
export function barred(g, m) {
  if (m.verb !== "WAR" && m.verb !== "ATTACK") return "";
  if (gaugeOf(g, m.country, "s") === 0) return `${m.verb.toLowerCase()} refused: it is in revolt at home, and no army marches`;
  return m.verb === "WAR" && gaugeOf(g, m.country, "t") === 0 ? "war refused: its treasury is empty" : "";
}

/**
 * The end of a turn, on its last day `to`: read what the rules let happen (the receipt's own facts), let time
 * pass, and move each gauge at most one step. Returns receipt lines for the player's country and its enemies.
 */
export function settleState(g, receipt, to, geo) {
  startGrowth(g, geo); // story rules 14: an older game is brought up to date on its first turn
  const push = new Map(), me = g.player, year = to.slice(0, 4), stamp = new Set();
  const add = (c, k, d, why, cap = 4, floor = 0) => { const key = `${c}:${k}`; push.set(key, [...(push.get(key) || []), [d, why, cap, floor]]); };
  for (const r of receipt) {
    const [kind, a, b] = r.fact || [];
    for (const p of r.gauge || []) add(...p); // another rule's push, with its reason (home.js, pacts.js, scenes.js)
    if (r.check?.band === "failed") { add(r.country, "m", -1, "an attack thrown back"); const o = geo.owner(r.check.key.split(":")[2]); if (o && o !== r.country) add(o, "s", 1, "an attack thrown back"); }
    if (r.crisis) { const [how, x, y] = r.crisis; if (how === "yield") { add(y, "s", -1, "land yielded under threat"); add(x, "m", 1, "a demand met"); } else add(x, "m", -1, "a demand refused"); }
    if (kind === "war") { if (!causeOf(g, geo, a, b, to)) add(a, "s", -1, `a war on ${geo.name(b)} without a cause`); stamp.add(a).add(b); }
    else if (kind === "took") { add(a, "m", 1, "land taken"); add(b, "s", -1, "land lost", 4, 1); setCause(g, b, a, `land taken in ${year}`, to); }
    else if (kind === "broke") setCause(g, b, a, `a treaty ended in ${year}`, to);
    else if (kind === "peace") { for (const c of [a, b]) { add(c, "s", 1, "peace", 3); stamp.add(c); } for (const k of [`${a}>${b}`, `${b}>${a}`]) delete g.cause?.[k]; }
    else if (kind === "fell") { delete g.gauge?.[a]; for (const k of Object.keys(g.cause || {})) if (k.split(">").includes(a)) delete g.cause[k]; }
  }
  g.gauge ||= {};
  const live = new Set([me, ...g.wars.flatMap((w) => w.pair.split("|")), ...Object.keys(g.gauge), ...(g.pacts || []).filter((p) => p.kind === "tribute").flatMap((p) => [p.a, p.b]), ...[...push.keys()].map((k) => k.split(":")[0])]);
  for (const c of live) {
    if (!geo.known(c) || geo.holds(c) === 0) { delete g.gauge[c]; continue; }
    const e = (g.gauge[c] ||= {}), war = fights(g, c).length > 0, due = (k, n) => monthsApart(e[k][1], to) >= n;
    for (const k of Object.keys(GAUGES)) { e[k] ||= [MID, to, ""]; if (k === "t" && stamp.has(c)) e[k][1] = to; }
    const [s, t, m] = ["s", "t", "m"].map((k) => e[k][0]), deals = bound(g, c, true).length, dues = Math.sign((g.pacts || []).reduce((n, p) => n + (p.kind === "tribute" ? (p.a === c) - (p.b === c) : 0), 0)), top = Math.max(1, Math.min(4, (deals >= 3 ? 4 : deals ? 3 : 2) + dues));
    if (!g.ledgers?.[c] && due("t", 12)) { if (war) add(c, "t", -1, "a year at war"); else if (t < top) add(c, "t", 1, dues > 0 && t >= top - 1 ? "a year of tribute received" : deals ? "a year of trade" : "a year of peace"); else if (t > top) add(c, "t", -1, dues < 0 ? "tribute paid" : "trade lost"); }
    if (due("s", 12)) { if (war && t === 0) add(c, "s", -1, "a year at war on an empty treasury"); else if (!war && s < MID) add(c, "s", 1, "a quiet year"); }
    if (m !== MID && due("m", 24)) add(c, "m", m > MID ? -1 : 1, "time passes");
  }
  const lines = [], foes = fights(g, me);
  for (const [key, list] of push) {
    const [c, k] = key.split(":"), e = g.gauge[c], net = Math.sign(list.reduce((n, [d]) => n + d, 0));
    if (!e || !net) continue;
    const [, why, cap, floor] = list.find(([d]) => d === net), old = e[k][0], next = Math.max(Math.min(old, floor), Math.min(Math.max(old, cap), old + net));
    if (next === old) continue;
    e[k] = [next, to, why];
    if (k === "t") coinFollows(g, c, next, old); // story rules 14: a push to the treasury moves the coin behind it
    if (c === me || foes.includes(c)) lines.push({ ok: true, country: c, text: `${geo.name(c)}: its ${GAUGES[k][0].toLowerCase()} ${next > old ? "rises" : "falls"} to ${gaugeWord(k, next)} (${why})` });
  }
  lines.push(...growMonths(g, geo, to)); // story rules 14: projects month by month, then each year's end
  // a country at rest, in the middle on every gauge and with no treaty to grow rich on, is not kept
  for (const [c, e] of Object.entries(g.gauge)) if (c !== me && !fights(g, c).length && !bound(g, c, true).length && !g.unrest?.[c] && !(g.pacts || []).some((p) => p.a === c || p.b === c) && Object.values(e).every(([n]) => n === MID)) delete g.gauge[c];
  return lines;
}

/** Lines for the prompt: the state of the player's country and of those it fights, and the causes it holds. */
export function stateLines(g, geo, near = []) {
  const me = g.player, list = [me, ...fights(g, me), ...near.filter((c) => g.gauge?.[c])].filter((c, i, all) => all.indexOf(c) === i).slice(0, 8);
  const causes = [...new Set([...near, ...Object.keys(g.cause || {}).filter((k) => k.startsWith(`${me}>`)).map((k) => k.split(">")[1])])].map((c) => [c, causeOf(g, geo, me, c)]).filter(([c, why]) => why && c !== me).slice(0, 6);
  return [
    `- The state of countries, kept by the rules (stability, treasury, mandate; any other country is steady, sound, accepted): ${list.map((c) => `${c} ${gaugeWords(g, c)}`).join("; ")}`,
    `- Causes for war the player's country holds (a war begun without one shakes it at home): ${causes.map(([c, why]) => `against ${c} (${why})`).join("; ") || "none"}`,
  ];
}

/** Gauges and causes from a save: only countries on the map, whole numbers 0 to 4, each with its date. */
export function keepState(s, known) {
  const DATE = /^\d{4}-\d{2}-\d{2}$/, obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  const cell = (v) => Array.isArray(v) && Number.isInteger(v[0]) && v[0] >= 0 && v[0] <= 4 && DATE.test(v[1] || "");
  const gauge = Object.fromEntries(Object.entries(obj(s.gauge)).filter(([c, e]) => known(c) && e && typeof e === "object" && Object.keys(GAUGES).every((k) => cell(e[k])))
    .map(([c, e]) => [c, Object.fromEntries(Object.keys(GAUGES).map((k) => [k, [e[k][0], e[k][1], String(e[k][2] || "").slice(0, 80)]]))]));
  const cause = Object.fromEntries(Object.entries(obj(s.cause)).filter(([k, v]) => k.split(">").length === 2 && k.split(">").every(known) && Array.isArray(v) && typeof v[0] === "string" && DATE.test(v[1] || "")).map(([k, v]) => [k, [v[0].slice(0, 80), v[1]]]));
  return { gauge, cause };
}

// ---- story rules 14 (ruling 182; plan capo-improve.md 1.3 to 1.5): growth, the year's sum, the standing, the age, the fall ----
// Each province keeps works and forts (g.dev, sparse: a province at 0 and 0 is left out); each country a ledger of coin
// and projects (g.ledgers). The treasury's word follows the coin: four coins a word. Projects finish month by month;
// at each year's end the sum is counted, every country's standing ranked, the player's government may fall, and the
// age may end. docs/plans/rules14-api.md lists every field and who writes it.
const CODE_OK = (geo, c) => !!c && (!geo.known || geo.known(c));
const sparse = (dev) => Object.fromEntries(Object.entries(dev).filter(([, d]) => d && (d.works || d.forts)));
const holderAt = (g, geo, id) => g.held?.[id]?.by || geo.owner(id);
/** Provinces by owner: Map(code -> [ids]), in map order. */
function owned(geo) {
  const out = new Map();
  for (const id of geo.all || []) { const c = geo.owner(id); if (c) out.set(c, [...(out.get(c) || []), id]); }
  return out;
}
const idsOf = (geo, c) => (geo.all || []).filter((id) => geo.owner(id) === c);
/** The provinces c owns that an enemy holds: they pay nothing at the year's end. */
export const heldOut = (g, geo, c) => idsOf(geo, c).filter((id) => holderAt(g, geo, id) !== c);
/** A country's ledger, or a fresh one from its treasury word. */
export const ledgerOf = (g, c) => g.ledgers?.[c] || newLedger(0, gaugeOf(g, c, "t"));
const neighboursOf = (geo, c) => { const out = new Set(); for (const id of idsOf(geo, c)) for (const n of [...(geo.neighbours?.(id) || []), ...(geo.across?.(id) || [])]) { const o = geo.owner(n); if (o && o !== c) out.add(o); } return [...out].sort(); };

/**
 * The growth blocks of a new game, or of an older one on the day it is opened under rules 14: works and forts from
 * the capitals and the cities (or the terrain, on an invented world), a ledger for every country with land, tempers
 * and aims for the leading countries and the player's neighbours, and the age. Does nothing when they are there.
 * opts: {scenario (its tempers and dev blocks), age (10, 25, 50 or null), fall (false turns it off)}. Returns true when it set them.
 */
export function startGrowth(g, geo, opts = {}) {
  if (g.dev && g.ledgers) return false;
  const sc = opts.scenario || { id: g.scenario, tempers: g.tempers0, dev: g.dev0 }, ids = geo.all || [], might = (c) => mightOf(geo, c);
  const provinces = ids.map((id) => { const c = geo.owner(id); return { id, country: c, capital: !!c && geo.home?.(c) === id, ranked: g.world ? undefined : !!geo.town?.(id), terrain: geo.place?.(id)?.terrain }; });
  const known = new Set(ids), own = keepGrowth({ dev: sc.dev }, (id) => known.has(id)).dev;
  g.dev = sparse({ ...startWorld(provinces, might), ...own });
  const lands = owned(geo);
  g.ledgers = Object.fromEntries([...lands].filter(([c]) => CODE_OK(geo, c)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([c, list]) => [c, newLedger(worksOf(g.dev, list), gaugeOf(g, c, "t"))]));
  const codes = Object.keys(g.ledgers);
  if (!g.tempers || typeof g.tempers !== "object") g.tempers = tempersFor(sc, g.seed, temperedOf(codes, might, g.mode === "citizen" ? "" : g.player, neighboursOf(geo, g.player)), (c) => CODE_OK(geo, c));
  delete g.tempers0; delete g.dev0;
  g.age ||= { start: g.date, years: AGE.choices.includes(opts.age) ? opts.age : AGE.years };
  if (!g.age.start) g.age = { ...g.age, start: g.age.from || g.date }; // the screen (lane F) may set {years, from}
  if (opts.fall === false) g.fall = false;
  g.grown ||= g.date.slice(0, 7);
  return true;
}

/** The arguments chooseBuild, rivalBuild and canBuild take for a country: its coin, projects, land, coast, might. */
export function buildCtx(g, geo, c) {
  const l = ledgerOf(g, c);
  return { coin: l.coin, running: l.running, provinces: geo.holds(c), coastal: !!geo.hasCoast?.(c), might: mightOf(geo, c), army: l.army, fleet: l.fleet };
}
/** The provinces a country owns and stands in, for chooseBuild: [{id, works, forts, border, capital}]. */
export function mineOf(g, geo, c) {
  return idsOf(geo, c).filter((id) => holderAt(g, geo, id) === c).map((id) => ({ id, works: g.dev?.[id]?.works || 0, forts: g.dev?.[id]?.forts || 0, border: (geo.neighbours?.(id) || []).some((n) => geo.owner(n) !== c), capital: geo.home?.(c) === id }));
}
const placeOf = (geo, id) => geo.place?.(id)?.name || id;
/** Put the treasury's word on the coin, when the coin has crossed a word: [old, next] or null. */
function wordOnCoin(g, c, to, why) {
  const l = g.ledgers?.[c], was = gaugeOf(g, c, "t");
  if (!l || coinStep(l.coin) === was) return null;
  g.gauge ||= {};
  const e = (g.gauge[c] ||= {});
  for (const k of Object.keys(GAUGES)) e[k] ||= [MID, to, ""];
  e.t = [coinStep(l.coin), to, why];
  return [was, e.t[0]];
}
/** A push to the treasury by another rule moves the coin a word's worth, kept inside the new word. */
function coinFollows(g, c, next, old) {
  const l = g.ledgers?.[c];
  if (!l) return;
  const coin = Math.max(0, Math.min(DEV.coin, l.coin + DEV.word * (next - old)));
  g.ledgers = { ...g.ledgers, [c]: { ...l, coin: coinStep(coin) === next ? coin : coinOf(next) } };
}

/**
 * Begin a project for a country: {ok, why, line}. kind: works, fort, army or fleet; id: the province, for works and
 * a fort, which the country must own and stand in. The coin is spent on the day and the treasury's word follows it.
 */
export function beginProject(g, geo, c, kind, id = "", now = monthOf(g.date)) {
  startGrowth(g, geo);
  const p = PROJECTS[kind];
  if (!p) return { ok: false, why: "that is not something to build", line: null };
  const local = kind === "works" || kind === "fort";
  if (local && (!id || geo.owner(id) !== c || holderAt(g, geo, id) !== c)) return { ok: false, why: `${id ? placeOf(geo, id) : "that place"} is not land ${geo.name(c)} holds`, line: null };
  const r = begin(ledgerOf(g, c), kind, { ...buildCtx(g, geo, c), ...(local ? { id, place: placeOf(geo, id) } : {}) }, local ? { works: g.dev?.[id]?.works || 0, forts: g.dev?.[id]?.forts || 0 } : null, now);
  if (!r.ok) return { ok: false, why: r.why, line: null };
  g.ledgers = { ...g.ledgers, [c]: r.ledger };
  const moved = wordOnCoin(g, c, g.date, `coin spent on ${buildWords(kind, local ? placeOf(geo, id) : "")}`);
  return { ok: true, why: "", line: { ok: true, country: c, text: `${geo.name(c)}: ${r.line}${moved ? `; its treasury falls to ${gaugeWord("t", moved[1])}` : ""}`, build: { how: "begin", kind, ...(local ? { id } : {}), level: r.project.to, by: c, due: r.project.due } } };
}

/**
 * Settle every calendar month from the last one settled (g.grown) to the day `to`: projects due are finished (a
 * province no longer held stops its project, the coin lost), and each January crossed ends a year. Runs once a
 * month whoever calls it. Returns receipt lines for the player's country.
 */
export function growMonths(g, geo, to) {
  startGrowth(g, geo);
  const lines = [], me = g.player;
  for (const ym of monthsIn(g.grown ? `${g.grown}-01` : g.date, to)) {
    const now = monthOf(`${ym}-01`);
    for (const c of Object.keys(g.ledgers || {}).sort()) {
      const l = g.ledgers[c];
      if (!l.running.length) continue;
      const r = settleProjects(l, g.dev, now, (id) => geo.owner(id) === c && holderAt(g, geo, id) === c);
      if (r.dev !== g.dev) g.dev = sparse(r.dev);
      g.ledgers = { ...g.ledgers, [c]: r.ledger };
      if (c !== me) continue;
      for (const d of r.done) lines.push({ ok: true, country: c, text: `${geo.name(c)}: ${doneWords(d, d.id ? placeOf(geo, d.id) : "")}`, build: { how: "done", kind: d.kind, ...(d.id ? { id: d.id } : {}), level: d.level, by: c } });
      for (const s of r.stopped) lines.push({ ok: false, country: c, text: `${geo.name(c)}: work stops on ${buildWords(s.kind, placeOf(geo, s.id))}, no longer held; its coin is lost`, build: { how: "stopped", kind: s.kind, ...(s.id ? { id: s.id } : {}), level: s.to, by: c } });
    }
    if (ym.endsWith("-01")) lines.push(...yearEnd(g, geo, `${ym}-01`));
    g.grown = ym;
  }
  if (g.age && !g.reckoned) {
    const a = ageState(g.age.start || g.age.from || g.date, g.age.years ?? AGE.years, to, g.date);
    if (a.over) {
      g.reckoned = { turn: g.turn, date: to };
      const top = g.ranked?.table?.[0]?.[0] || "", first = g.ranked?.table?.find(([c]) => c === me);
      lines.push({ ok: true, country: me, text: `The age ends in ${a.end.slice(0, 4)}: the reckoning. The game plays on`, reckon: { years: g.age.years ?? AGE.years, rank: g.rank?.rank ?? first?.[2] ?? null, was: g.rank?.was ?? null, top, met: (g.done || []).length, fell: (g.fell || []).length } });
    }
  }
  return lines;
}

// the year's sum in plain words for the receipt and the papers (develop.js yearLine, with its signs, is kept on the line as `sum`)
const SUM_WORDS = { works: "its works", "trade treaties": "trade", "tribute in": "tribute received", "the army above its table": "the larger army", wars: "war", "tribute out": "tribute paid" };
export function yearWords(y) {
  const part = (ps) => ps.map(([w, n]) => `${SUM_WORDS[w] || w} ${Math.abs(n)}`).join(", ");
  const inn = y.sum.parts.filter(([, n]) => n > 0), out = y.sum.parts.filter(([, n]) => n < 0);
  const how = [inn.length && `brought in by ${part(inn)}`, out.length && `spent on ${part(out)}`].filter(Boolean).join(", and ");
  return `the year's accounts ${how ? `close with coin ${how}` : "close with nothing in or out"}; the treasury stands ${["empty", "strained", "sound", "full", "overflowing"][y.step]}, with ${y.coin} coin`;
}

/**
 * The end of a year, on the first day of the next (`at`): each country's sum (income less upkeep, the coin and the
 * treasury's word after it), the standing of every country with land, and the player's mandate record, which may
 * bring the government down. Returns the player's lines.
 */
function yearEnd(g, geo, at) {
  const me = g.player, lines = [], counts = {}, years = {}, name = (c) => geo.name(c);
  let mine = null;
  for (const [c, ids] of [...owned(geo)].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (!CODE_OK(geo, c)) continue;
    const pairs = (list) => list.filter((x) => x.pair.split("|").includes(c));
    const trade = pairs(g.treaties || []).filter((t) => t.kind === "trade").length, tribute = (g.pacts || []).filter((p) => p.kind === "tribute");
    const y = yearOf(ledgerOf(g, c), g.dev, ids, ids.filter((id) => holderAt(g, geo, id) !== c), { trade, tributeIn: tribute.filter((p) => p.a === c).length, tributeOut: tribute.filter((p) => p.b === c).length, wars: pairs(g.wars || []).length });
    g.ledgers = { ...g.ledgers, [c]: { ...ledgerOf(g, c), coin: y.coin } };
    wordOnCoin(g, c, at, "the year's sum");
    if (c === me) mine = y;
    years[c] = { ...(c === me ? y.sum : {}), income: y.sum.income, upkeep: y.sum.upkeep || 0, net: y.sum.net };
    const vows = (g.promises || []).filter((p) => p.from === c);
    counts[c] = { land: ids.length, works: worksOf(g.dev, ids), treaties: pairs(g.treaties || []).length, kept: vows.filter((p) => p.status === "kept").length, broken: vows.filter((p) => p.status === "broken").length, won: 0, gauges: ["s", "t", "m"].map((k) => gaugeOf(g, c, k)) };
  }
  // each country's last sum, the player's with its parts: kept for the player and the tempered countries only, so a
  // save's restore points do not carry every country's accounts every year
  g.years = Object.fromEntries(Object.entries(years).filter(([c]) => c === me || g.tempers?.[c]));
  if (!mine) return lines;
  lines.push({ ok: true, country: me, text: `${name(me)}: ${yearWords(mine)}`, year: mine, sum: yearLine(mine) });
  // the standing among nations, and whether the world leans on the player
  const table = yearStanding(counts), r = rankOf(table.table, me), was = g.rank?.lean?.on, before = g.rank?.rank ?? null;
  // the whole table for the screen, with the parts of the player's and the first twelve
  // the first twenty and the player's row (the whole table is counted; a save keeps only these)
  g.ranked = { year: Number(at.slice(0, 4)) - 1, table: table.table.filter(([c], i) => i < 20 || c === me), parts: Object.fromEntries(table.table.filter(([c, , k]) => c === me || k <= 12).map(([c]) => [c, table.parts[c]])) };
  if (r) {
    const lean = leaning({ rank: r.rank, land: counts[me].land, landStart: g.tally?.base || counts[me].land });
    g.rank = { year: Number(at.slice(0, 4)) - 1, ...r, was: before, parts: table.parts[me] || [], lean };
    lines.push({ ok: true, country: me, text: `${name(me)}: ranked ${r.rank} of ${r.of} among nations (standing ${r.total})`, rank: [r.rank, r.of], standing: { rank: r.rank, of: r.of, total: r.total, was: before } });
    if (lean.on && !was) lines.push({ ok: true, country: me, text: `The world leans on ${name(me)}: ${lean.why}; a pact against it grows twice as likely, and neighbours fear a rising power`, lean });
  }
  // the fall: the mandate rejected at two year-ends running ends the government (a setting turns it off)
  if (g.mode === "citizen") return lines;
  g.mandates = mandateYear(g.mandates, gaugeOf(g, me, "m"));
  const f = fallCheck(g.mandates, g.fall !== false, g.mode);
  if (!f.falls) return lines;
  lines.push({ ok: false, country: me, text: `${fallLine(name(me), g.mode)} (${f.why})`, fall: { mode: g.mode } });
  if (f.then.income) {
    g.ledgers = { ...g.ledgers, [me]: { ...ledgerOf(g, me), coin: Math.max(0, ledgerOf(g, me).coin - mine.sum.income) } };
    wordOnCoin(g, me, at, "a year's income lost as the government fell");
  }
  if (f.then.ambition === "paused" && g.goal) delete g.goal.at; // the ambition stays; the time it has been held starts again
  g.falling = { mode: g.mode, at }; // scale.js settleSelf carries it out, later in the same turn
  g.fell = [...(g.fell || []), { date: at, mode: f.then.citizen ? "leader" : "nation" }].slice(-12);
  g.mandates = [];
  const e = g.gauge?.[me];
  if (e) e.m = [MID, at, "a new government"];
  return lines;
}

/** The growth blocks from a save, checked against the map: {dev, ledgers, tempers, grown, age, fall, mandates, rank, ranked, years, reckoned, fell}. */
export function keepGrowthState(s, isProvince = () => true, isCountry = () => true) {
  const DATE = /^\d{4}-\d{2}-\d{2}$/, int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
  const { dev, ledgers } = keepGrowth(s, isProvince, isCountry), a = s?.age, r = s?.rank;
  return {
    ...(s?.dev ? { dev: sparse(dev) } : {}), ...(s?.ledgers ? { ledgers } : {}), ...(s?.tempers ? { tempers: keepTempers(s.tempers, isCountry) } : {}),
    grown: /^\d{4}-\d{2}$/.test(s?.grown || "") ? s.grown : undefined,
    age: a && DATE.test(a.start || a.from || "") && AGE.choices.includes(a.years) ? { start: a.start || a.from, years: a.years } : undefined,
    ranked: s?.ranked && Array.isArray(s.ranked.table) ? { year: Number.isInteger(s.ranked.year) ? s.ranked.year : 0, table: s.ranked.table.filter((row) => Array.isArray(row) && isCountry(row[0]) && Number.isInteger(row[1]) && Number.isInteger(row[2])).slice(0, 400).map(([c, n, k]) => [c, n, k]), parts: Object.fromEntries(Object.entries(s.ranked.parts || {}).filter(([c, v]) => isCountry(c) && Array.isArray(v)).slice(0, 16).map(([c, v]) => [c, v.filter((x) => Array.isArray(x) && typeof x[0] === "string" && Number.isInteger(x[1])).slice(0, 8).map(([w, n]) => [w.slice(0, 40), n])])) } : undefined,
    years: s?.years && typeof s.years === "object" ? Object.fromEntries(Object.entries(s.years).filter(([c, y]) => isCountry(c) && y && [y.income, y.upkeep, y.net].every(Number.isInteger)).map(([c, y]) => [c, { income: y.income, upkeep: y.upkeep, net: y.net, ...(Array.isArray(y.parts) ? { parts: y.parts.filter((x) => Array.isArray(x) && typeof x[0] === "string" && Number.isInteger(x[1])).slice(0, 8) } : {}) }])) : undefined,
    fall: s?.fall === false ? false : undefined,
    mandates: Array.isArray(s?.mandates) ? s.mandates.filter((n) => int(n, 0, 4)).slice(-FALL.years) : undefined,
    rank: r && int(r.rank, 1, 999) && int(r.of, 1, 999) && Number.isInteger(r.total) ? { year: int(r.year, 0, 9999) ? r.year : 0, rank: r.rank, of: r.of, total: r.total, ...(int(r.was, 1, 999) ? { was: r.was } : {}), parts: (Array.isArray(r.parts) ? r.parts : []).filter((p) => Array.isArray(p) && typeof p[0] === "string" && Number.isInteger(p[1])).slice(0, 8).map(([w, n]) => [w.slice(0, 40), n]), lean: { ...leaning({}), ...(r.lean?.on ? { on: true, why: String(r.lean.why || "").slice(0, 80), pact: 2, fear: 1 } : {}) } } : undefined,
    reckoned: s?.reckoned && DATE.test(s.reckoned.date || "") ? { turn: int(s.reckoned.turn, 0, 1e6) ? s.reckoned.turn : 0, date: s.reckoned.date } : undefined,
    fell: Array.isArray(s?.fell) ? s.fell.filter((x) => x && DATE.test(x.date || "") && ["nation", "leader"].includes(x.mode)).slice(-12).map((x) => ({ date: x.date, mode: x.mode })) : undefined,
  };
}
