// SPDX-License-Identifier: AGPL-3.0-or-later
// Rival tempers and aims, for story rules 14 (ruling 182 (4); plan capo-improve.md 1.5). Groundwork only: data and
// pure functions, read by nothing yet. Lane A calls them from rivals.js. A temper is a row of numbers laid over the
// thresholds the rules already use: how bitter a country must be and how much stronger before a war, its appetite
// for each kind of treaty, its posture on a front, what it builds first, how it answers a call and what terms it
// asks. No temper gives a hidden bonus: every part it adds is named on the receipt in plain, neutral words.
import { hash32 } from "./line.js";

// war: bitter (added to the relations a country must sink to), edge (added to the strength lead it wants);
// treaty: added to its answer for defence, alliance and trade; posture: push, hold or dig; builds: first to last;
// call: added to its answer to a partner's call; terms: what it asks first at a peace; land: its own lost land counts this much more
export const TEMPERS = {
  expansionist: { words: "Expansionist", war: { bitter: 1, edge: -1 }, treaty: { defence: -1, alliance: 0, trade: 0 }, posture: "push", builds: ["army", "works", "fort", "fleet"], call: 0, terms: "land", land: 0, why: "wants more land" },
  revanchist: { words: "Revanchist", war: { bitter: 0, edge: 0 }, treaty: { defence: 0, alliance: 0, trade: -1 }, posture: "push", builds: ["army", "fort", "works", "fleet"], call: 0, terms: "land", land: 1, why: "land that was its own" },
  guardian: { words: "Guardian", war: { bitter: -1, edge: 1 }, treaty: { defence: 1, alliance: 1, trade: 0 }, posture: "dig", builds: ["fort", "works", "army", "fleet"], call: 1, terms: "tribute", land: 0, why: "stands by its word" },
  merchant: { words: "Merchant", war: { bitter: -1, edge: 1 }, treaty: { defence: 0, alliance: -1, trade: 1 }, posture: "hold", builds: ["works", "fleet", "fort", "army"], call: -1, terms: "tribute", land: 0, why: "trade first" },
  opportunist: { words: "Opportunist", war: { bitter: 0, edge: -1 }, treaty: { defence: -1, alliance: 0, trade: 0 }, posture: "push", builds: ["army", "works", "fort", "fleet"], call: -1, terms: "land", land: 0, why: "strikes at the weak" },
  isolationist: { words: "Isolationist", war: { bitter: -2, edge: 2 }, treaty: { defence: -1, alliance: -2, trade: -1 }, posture: "dig", builds: ["fort", "works", "army", "fleet"], call: -1, terms: "peace", land: 0, why: "keeps to itself" },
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
