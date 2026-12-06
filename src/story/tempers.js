// SPDX-License-Identifier: AGPL-3.0-or-later
// Rival tempers and aims, for story rules 14 (ruling 182 (4); plan capo-improve.md 1.5). Data and pure functions,
// read by nothing yet: lane A calls them from rivals.js, allies.js, fronts.js and terms.js. A temper is a row of
// numbers laid over the thresholds the rules already use: how bitter a country must be and how much stronger before
// a war, its appetite for each kind of treaty, its posture on a front, what it builds first, how it answers a call
// and what terms it asks. No temper gives a hidden bonus: every part it adds is named on the receipt in plain words.
import { hash32 } from "./line.js";
import { chooseBuild } from "./develop.js";

// war: bitter (added to the relations a country must sink to), edge (added to the strength lead it wants);
// treaty: added to its answer for defence, alliance and trade; posture: hold, press or main (effort), the postures
// of a front in rules 13; builds: first to last;
// call: added to its answer to a partner's call; terms: what it asks first at a peace; land: its own lost land counts this much more
export const TEMPERS = {
  expansionist: { words: "Expansionist", war: { bitter: 1, edge: -1 }, treaty: { defence: -1, alliance: 0, trade: 0 }, posture: "main", builds: ["army", "works", "fort", "fleet"], call: 0, terms: "land", land: 0, why: "wants more land" },
  revanchist: { words: "Revanchist", war: { bitter: 0, edge: 0 }, treaty: { defence: 0, alliance: 0, trade: -1 }, posture: "main", builds: ["army", "fort", "works", "fleet"], call: 0, terms: "land", land: 1, why: "land that was its own" },
  guardian: { words: "Guardian", war: { bitter: -1, edge: 1 }, treaty: { defence: 1, alliance: 1, trade: 0 }, posture: "hold", builds: ["fort", "works", "army", "fleet"], call: 1, terms: "tribute", land: 0, why: "stands by its word" },
  merchant: { words: "Merchant", war: { bitter: -1, edge: 1 }, treaty: { defence: 0, alliance: -1, trade: 1 }, posture: "hold", builds: ["works", "fleet", "fort", "army"], call: -1, terms: "tribute", land: 0, why: "trade first" },
  opportunist: { words: "Opportunist", war: { bitter: 0, edge: -1 }, treaty: { defence: -1, alliance: 0, trade: 0 }, posture: "press", builds: ["army", "works", "fort", "fleet"], call: -1, terms: "land", land: 0, why: "strikes at the weak" },
  isolationist: { words: "Isolationist", war: { bitter: -2, edge: 2 }, treaty: { defence: -1, alliance: -2, trade: -1 }, posture: "hold", builds: ["fort", "works", "army", "fleet"], call: -1, terms: "peace", land: 0, why: "keeps to itself" },
};
export const TEMPER_IDS = Object.keys(TEMPERS);
// the aims a rival may hold: ambitions that read for any country (ambitions.js is made to count any country in rules 14)
export const AIMS = ["grow", "restore", "friends", "trade", "golden", "peace", "sphere"];
// the twelve strongest countries and the player's neighbours hold a temper and an aim
export const TEMPER = { strongest: 12 };

/** Who gets a temper: the twelve strongest by might (ties by code) and the player's neighbours, never the player. */
export function temperedOf(countries, mightOf, player, near = []) {
  const top = [...countries].filter((c) => c !== player).sort((a, b) => mightOf(b) - mightOf(a) || (a < b ? -1 : 1)).slice(0, TEMPER.strongest);
  return [...new Set([...top, ...near.filter((c) => c !== player)])].sort();
}
/**
 * A temper and an aim for each country: {code: [temper, aim]}. authored (a scenario's `tempers` block) wins where it
 * names a known temper and aim; the rest are dealt from the seed, the same every time.
 */
export function dealTempers(seed, codes, authored = {}) {
  const out = {};
  for (const c of codes) {
    const [t, a] = Array.isArray(authored[c]) ? authored[c] : [];
    out[c] = [TEMPERS[t] ? t : TEMPER_IDS[hash32(seed, `temper:${c}`) % TEMPER_IDS.length], AIMS.includes(a) ? a : AIMS[hash32(seed, `aim:${c}`) % AIMS.length]];
  }
  return out;
}
/** A scenario's tempers block, kept only where it names a known temper and aim: {code: [temper, aim]}. */
export const keepTempers = (block, known = () => true) => Object.fromEntries(Object.entries(block && typeof block === "object" ? block : {}).filter(([c, v]) => known(c) && Array.isArray(v) && TEMPERS[v[0]] && AIMS.includes(v[1])).map(([c, v]) => [c, [v[0], v[1]]]));

/** The temper's part in a sum, with its words for the receipt: [words, n], or null when it adds nothing. */
export function temperPart(temper, what, extra = {}) {
  const t = TEMPERS[temper];
  if (!t) return null;
  const n = what === "call" ? t.call : what === "edge" ? t.war.edge : what === "bitter" ? t.war.bitter : what === "land" ? (extra.own ? t.land : 0) : t.treaty[what] ?? 0;
  return n ? [`${t.words}: ${what === "land" ? t.why : what === "call" ? (n > 0 ? "stands by its word" : "slow to answer") : t.why}`, n] : null;
}
/** What a tempered country builds next, of the projects it may begin: the first in its temper's order. */
export const nextBuild = (temper, open) => (TEMPERS[temper]?.builds || []).find((k) => open.includes(k)) || null;
/** The country card's line: "Temper: Revanchist. Aim: What was ours, 2 of 4." */
export const temperLine = (temper, aimTitle, have, need) => `Temper: ${TEMPERS[temper]?.words || "none"}.${aimTitle ? ` Aim: ${aimTitle}${Number.isInteger(have) && Number.isInteger(need) ? `, ${have} of ${need}` : ""}.` : ""}`;

// ---- the designs completed (phase 2): the war bar, postures, terms, building, aims for any country, intents ----

/**
 * The bar a tempered country's war must pass: {grudge, edge, parts}. base: the pace's numbers (rivals.js PACE: a pair
 * at or below `grudge` relations, with a strength lead of at least `edge`). own: the target holds land that was its
 * own, which a Revanchist counts as one step more bitter. The edge never falls below 1: no temper starts a war it is
 * not ahead in by strength, so none declares a war it would lose at once.
 */
export function warGate(temper, base = { grudge: -2, edge: 2 }, { own = false } = {}) {
  const t = TEMPERS[temper]?.war || { bitter: 0, edge: 0 }, land = own ? TEMPERS[temper]?.land || 0 : 0;
  const w = TEMPERS[temper]?.words, parts = [];
  if (t.bitter) parts.push([`${w}: ${t.bitter > 0 ? "quicker to quarrel" : "slow to quarrel"}`, t.bitter]);
  if (t.edge) parts.push([`${w}: wants ${t.edge > 0 ? "a larger" : "a smaller"} lead in strength`, t.edge]);
  if (land) parts.push(temperPart(temper, "land", { own }));
  return { grudge: base.grudge + t.bitter + land, edge: Math.max(1, base.edge + t.edge), parts };
}

// the three postures of a front (rules 13): the army weight each takes
export const POSTURES = { hold: 1, press: 2, main: 3 };
/**
 * A tempered country's posture on one front, or null with no temper (its generals decide, as rules 13 sets). A
 * Revanchist makes its main effort only where its own lost land lies; an Opportunist only against a weaker foe.
 */
export function postureFor(temper, { own = false, weaker = false } = {}) {
  const t = TEMPERS[temper];
  if (!t) return null;
  return temper === "revanchist" ? (own ? "main" : "press") : temper === "opportunist" ? (weaker ? "main" : "press") : t.posture;
}

// the terms of a peace (rules 13), in the order each temper asks them: keep a held province, take back land that was
// its own, a tribute, end the loser's treaty with a named country, set free a country; white peace when none is bought
export const TERM_IDS = ["white", "keep", "back", "tribute", "cut", "free"];
const ASKS = { land: ["keep", "back", "free", "tribute", "cut"], tribute: ["tribute", "back", "cut", "keep", "free"], peace: ["back", "tribute"], revanchist: ["back", "keep", "tribute", "cut", "free"] };
/**
 * The terms a tempered side asks, within its war score: {asks: [term], price, why}. priced: [{id (from TERM_IDS),
 * price, ...}] as terms.js prices them. Each kind in the temper's order, dearest first, while the score covers it.
 */
export function termsFor(temper, priced, score) {
  const order = ASKS[temper === "revanchist" ? temper : TEMPERS[temper]?.terms || "land"], asks = [];
  let price = 0;
  for (const kind of order) {
    for (const t of priced.filter((x) => x.id === kind).sort((a, b) => b.price - a.price || (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1))) {
      if (price + t.price <= score) { asks.push(t); price += t.price; }
    }
  }
  const words = TEMPERS[temper]?.words, first = { keep: "the land it holds", back: "land that was its own", tribute: "tribute", cut: "an end to a treaty", free: "a country set free" };
  return asks.length ? { asks, price, why: words ? `${words}: asks ${first[asks[0].id]} first` : "" } : { asks: [{ id: "white", price: 0 }], price: 0, why: words ? `${words}: no terms its score can buy` : "" };
}

/** What a tempered rival builds by rule ({kind, id} or null), in its temper's order (develop.js chooseBuild). */
export const rivalBuild = (temper, c, mine, dev = {}) => (TEMPERS[temper] ? chooseBuild(TEMPERS[temper].builds, c, mine, dev) : null);

/**
 * An aim's need and how far along it is, for any country: {have, need}. Mirrors ambitions.js, which counts only the
 * player's today; rules 14 counts both from these. v: {holds, base (land on the day it was dealt), wanted (provinces it
 * claims or lost, on that day), back (of those, how many it holds again), pacts (defence and alliance treaties),
 * treaties (of any kind), gauges: {s, t, m} (0 to 4), years (at peace since it was dealt), sphere (countries in it)}.
 */
export const AIM_COUNT = {
  grow: (v) => ({ have: v.holds || 0, need: (v.base || 0) + Math.max(2, Math.ceil((v.base || 0) / 4)) }),
  restore: (v) => ({ have: v.back || 0, need: v.wanted || 0 }),
  friends: (v) => ({ have: v.pacts || 0, need: 3 }),
  trade: (v) => ({ have: Math.min(5, v.treaties || 0) + ((v.gauges?.t ?? 2) >= 3 ? 1 : 0), need: 6 }),
  golden: (v) => ({ have: v.grown || 0, need: 12 }), // story rules 14: works grown and might above the table (ambitions.js GOLDEN)
  peace: (v) => ({ have: v.years || 0, need: 5 }),
  sphere: (v) => ({ have: v.sphere || 0, need: 3 }),
};
export const aimCount = (aim, v = {}) => { const r = AIM_COUNT[aim]?.(v) || { have: 0, need: 0 }; return { have: Math.max(0, Math.min(r.need, r.have)), need: r.need }; };

// what each temper leans to in a month, 0 (never) to 3; an aim that fits a kind adds 1, and the distance left adds up to 3
export const WANTS = {
  expansionist: { war: 3, demand: 2, treaty: 0, build: 1 },
  revanchist: { war: 3, demand: 1, treaty: 0, build: 2 },
  guardian: { war: 0, demand: 0, treaty: 2, build: 2 },
  merchant: { war: 0, demand: 0, treaty: 3, build: 2 },
  opportunist: { war: 2, demand: 3, treaty: 1, build: 1 },
  isolationist: { war: 0, demand: 0, treaty: 0, build: 2 },
};
const FITS = { grow: ["war", "demand"], restore: ["war"], friends: ["treaty"], trade: ["treaty"], sphere: ["treaty", "demand"], golden: ["build"], peace: ["build"] };
const KINDS = ["war", "demand", "treaty", "build"];
/**
 * The one intent a tempered country weighs this month: {country, kind, on, press, why} or null. v: {aim, have, need,
 * atWar, base (the pace's {grudge, edge}), neighbours: [{code, rel, lead (its strength less theirs), own (holds land
 * that was this country's), treaty ("" or its kind), war (at war with it)}], open (a project it could begin, or null)}.
 * war: a neighbour past its war bar, never while it fights one already; demand: tribute from a neighbour 2 or more
 * weaker; treaty: a neighbour at neutral or better with a rung to climb; build: the project open to it.
 */
export function intentOf(country, temper, v = {}) {
  const t = TEMPERS[temper], want = WANTS[temper];
  if (!t) return null;
  const near = [...(v.neighbours || [])].sort((a, b) => (a.code < b.code ? -1 : 1)), fit = FITS[v.aim] || [], left = Math.max(0, Math.min(3, (v.need || 0) - (v.have || 0)));
  const peace = v.aim === "peace";
  const targets = {
    war: v.atWar || peace ? null : near.filter((n) => !n.treaty && !n.war && n.lead >= warGate(temper, v.base, n).edge && n.rel <= warGate(temper, v.base, n).grudge).sort((a, b) => (b.own ? 1 : 0) - (a.own ? 1 : 0) || a.rel - b.rel)[0],
    demand: near.filter((n) => !n.war && n.lead >= 2 && n.treaty !== "alliance").sort((a, b) => b.lead - a.lead)[0],
    treaty: near.filter((n) => !n.war && n.rel >= 0 && n.treaty !== "alliance").sort((a, b) => b.rel - a.rel)[0],
    build: v.open ? { code: v.open } : null,
  };
  const scored = KINDS.filter((k) => targets[k] && want[k] > 0).map((k) => [k, want[k] + (fit.includes(k) ? 1 + left : 0)]);
  if (!scored.length) return null;
  const [kind, press] = scored.reduce((best, x) => (x[1] > best[1] ? x : best));
  const n = targets[kind], why = kind === "war" && n.own && t.land ? temperPart(temper, "land", { own: true })[0] : `${t.words}: ${t.why}`;
  return { country, kind, on: n.code, press, why };
}
/** The month's most pressing intents, which become moves: six at most (the cap of six a turn stays), by press, then code. */
export const pressing = (intents, most = 6) => intents.filter(Boolean).sort((a, b) => b.press - a.press || (a.country < b.country ? -1 : 1)).slice(0, most);
