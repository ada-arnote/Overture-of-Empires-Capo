// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty on the table, Traditional's traders add-on (rules version 13, ruling 200): the words for its variants'
// moves and events, and its part of the rules card. site/glasscorner.js asks here only when a position says `traders`; it hands
// over its own namers (hexes, corners, edges) so nothing here imports it back.
import { NONE } from "../src/games/glass/corner.js";
import { BY_COAST, BY_DESERT, CARDS, MASTER, MASTER_AT, NEWYEAR, REPAIR, RETIRE, TOKENS, TOKEN_SUPPLY, tokenCost } from "../src/games/glass/traders.js";
import { GOODS } from "./glasscities.js";
import { NAMES } from "./table.js";

const costOf = (c) => c.flatMap((n, k) => (n ? [`${n} ${GOODS[k]}`] : [])).join(", ");
/** What each event card says, in our words. */
export const EVENT_WORDS = {
  plenty: ["A year of plenty", "each player takes a good of their choice from the bank"],
  conflict: ["A quarrel", "the holder of Largest Army (or each player with the most Knights played) takes a good, drawn blind, from a player of their choice"],
  flee: ["The bandit runs", "the bandit goes back to the desert"],
  tourney: ["A tournament", "each player with the most Knights played takes a good of their choice"],
  advantage: ["A trade advantage", "the holder of Longest Road (or the one player with the most roads) takes a good, drawn blind, from a player of their choice"],
  plague: ["A plague", "each town gives only one good this harvest"],
  quake: ["A quake", "each player breaks one of their roads: no roads bought until it is mended, for " + costOf(REPAIR)],
  neighbours: ["Good neighbours", "each player gives the player after them a good of their choice"],
  calm: ["Calm seas", "each player with the most buildings at harbours takes a good of their choice"],
  assist: ["A helping hand", "each player with the most points gives a good of their choice to a player with fewer"],
  none: ["A quiet year", "nothing happens"],
};
/** The move kinds the table groups the add-on's moves in. */
export const TRADE_KINDS = { repair: "Mend the road", tpick: "Take a good", tgive: "Give a good", trob: "Take from", quake: "Break a road", nbuild: "Neutral piece", force: "Forced swap", tdesert: "Bandit home", retire: "Knight for tokens" };
/** The neutral builders of the game for two, by seat number. */
const NEUTRAL = { 2: "the first neutral", 3: "the second neutral" };
const tokens = (n) => `${n} ${n === 1 ? "token" : "tokens"}`;

/** The table's label for a traders move, or undefined when it belongs to the game below. n: { hexName, cornerName, edgeName }. */
export function tradeLabel(p, m, n) {
  switch (m.do) {
    case "roll": return p.edeck ? "Draw the event card" : undefined;
    case "repair": return `Mend the road at ${n.edgeName(p, p.quake[p.seat])} for ${costOf(REPAIR)}`;
    case "tpick": return `Take 1 ${GOODS[m.good]}`;
    case "tgive": return `Give 1 ${GOODS[m.good]} to ${NAMES[m.to]}`;
    case "trob": return `Take a good, drawn blind, from ${NAMES[m.from]}`;
    case "quake": return `Break the road at ${n.edgeName(p, m.at)}`;
    case "nbuild": return m.what === "road" ? `A road for ${NEUTRAL[m.who]} at ${n.edgeName(p, m.at)}` : `A village for ${NEUTRAL[m.who]} at ${n.cornerName(p, m.at)}`;
    case "force": return `Forced swap with ${NAMES[1 - p.seat]}: take 2 goods drawn blind, give 2 back, for ${tokens(tokenCost(p, p.seat))}`;
    case "tdesert": return `Send the bandit home to ${n.hexName(p, m.at)} for ${tokens(tokenCost(p, p.seat))}`;
    case "retire": return `Put back a Knight played for ${tokens(RETIRE)}`;
    default: return undefined;
  }
}
/** The status line while an event asks its choices. */
export function eventText(p) {
  const t = p.tq[0], who0 = NAMES[t?.seat];
  if (t?.kind === "nroad" || t?.kind === "nset") return `${who0} builds a ${t.kind === "nroad" ? "road" : "village (or a road, if none fits)"} for a neutral.`;
  if (t?.why === "force") return `The forced swap: ${who0} gives ${NAMES[t.to]} a good.`;
  const ev = EVENT_WORDS[CARDS[p.card]?.event]?.[0] ?? "The event", who = NAMES[t?.seat];
  if (!t) return "";
  return `${ev}: ${{ pick: `${who} takes a good of their choice.`, rob: `${who} takes a good, drawn blind, from a player of their choice.`, give: t.to === NONE ? `${who} gives a good to a player with fewer points.` : `${who} gives ${NAMES[t.to]} a good.`, quake: `${who} breaks one of their roads.` }[t.kind] ?? `${who} chooses.`}`;
}
/** The log's line for a traders event, or undefined for the game below's. */
export function tradeLine(e, p, viewer, n) {
  const who = NAMES[e.seat], blind = (g) => (viewer === e.seat || viewer === e.from ? `1 ${GOODS[g]}` : "a good");
  switch (e.kind) {
    case "newyear": return "The New Year card: all the event cards are shuffled again.";
    case "event": { const head = `${who} draws the event card for ${e.n}${e.n === 7 ? ": the bandit moves" : ""}.`; if (e.event === "none") return head; const [name, says] = EVENT_WORDS[e.event]; return `${head} ${name}: ${says}.`; }
    case "roll": return p.edeck && !p.cities ? `${e.n} is the number.` : undefined;
    case "flee": return `The bandit goes back to ${n.hexName(p, e.at)}.`;
    case "tpick": return `${who} takes 1 ${GOODS[e.good]}.`;
    case "tgive": return `${who} gives ${NAMES[e.to]} 1 ${GOODS[e.good]}.`;
    case "trob": return `${who} takes ${blind(e.good)} from ${NAMES[e.from]}.`;
    case "quake": return `${who}'s road at ${n.edgeName(p, e.at)} breaks.`;
    case "repair": return `${who} mends their road.`;
    case "again": return `${who} ${p.edeck ? "draws" : "rolls"} again.`;
    case "nbuild": return `${who} builds a ${e.what === "road" ? "road" : "village"} for ${NEUTRAL[e.who]} at ${e.what === "road" ? n.edgeName(p, e.at) : n.cornerName(p, e.at)}.`;
    case "tokens": return `${who} takes ${tokens(e.n)}.`;
    case "force": return `${who} pays ${tokens(e.cost)} and takes ${viewer === e.seat || viewer === e.from ? e.got.map((g) => `1 ${GOODS[g]}`).join(" and ") || "nothing" : `${e.got.length} goods`} from ${NAMES[e.from]}.`;
    case "tdesert": return `${who} pays ${tokens(e.cost)} and sends the bandit home to ${n.hexName(p, e.at)}.`;
    case "retire": return `${who} puts back a Knight played and takes ${tokens(e.n)}.`;
    case "award": return e.what === "harbour" ? (e.seat === NONE ? `The harbourmaster is set aside: ${NAMES[e.from]} has fewer than ${MASTER_AT} harbour points.` : `${who} becomes the harbourmaster (${e.n} harbour points)${e.from === NONE ? "" : `, from ${NAMES[e.from]}`}.`) : undefined;
    default: return undefined;
  }
}
/** The add-on's part of the info row. */
export function tradeInfo(p, s, n) {
  const out = [];
  if (p.master !== undefined) out.push(p.master === NONE ? `Harbourmaster: nobody yet (${MASTER_AT} harbour points take it)` : p.master === s ? "Harbourmaster: yours" : `Harbourmaster: ${NAMES[p.master]}`);
  if (p.edeck) out.push(`${p.edeck.length - 1 - p.edeck.indexOf(NEWYEAR)} event cards before the New Year`);
  if (p.duo && s < 2) out.push(`${tokens(p.tok[s])} (${NAMES[1 - s]} ${p.tok[1 - s]}); an action costs you ${tokenCost(p, s)}`);
  if (p.edeck && p.quake[s] !== NONE) out.push(`Your road at ${n.edgeName(p, p.quake[s])} is broken`);
  return out;
}
/** The rules card's part for the add-on. */
export function tradeRules(p) {
  const quiet = (n) => CARDS.filter((c) => c.n === n && c.event === "none").length;
  return [
    ...(p?.friendly ? ["The friendly bandit (a traders variant): the bandit may not stand beside a building of a player with only 2 points. With no hex left, it goes to the desert (or stays), and takes nothing from a player with 2 points."] : []),
    ...(p?.edeck ? [
      "Event cards (a traders variant): a deck of 36 cards replaces the two dice, one card for each way two dice can fall. A card's event comes first, then its number yields as a roll would. Five cards lie under the New Year card: when it comes up, all 36 are shuffled again.",
      `The events: ${Object.entries(EVENT_WORDS).filter(([k]) => k !== "none").map(([k, [name, says]]) => `${name} (${CARDS.filter((c) => c.event === k).map((c) => c.n).join(", ")}): ${says}`).join("; ")}. The other cards carry nothing (${[2, 3, 4, 5, 6, 8, 9, 10, 11, 12].filter((x) => quiet(x)).map((x) => `${quiet(x)} of ${x}`).join(", ")}), and the six 7s move the bandit.`,
    ] : []),
    ...(p?.master !== undefined ? [`The harbourmaster (a traders variant): a village at a harbour is 1 harbour point, a town 2. The first with ${MASTER_AT} takes the harbourmaster, worth ${MASTER} points; a player with more takes it from them. The goal is ${p.rule.goal} points.`] : []),
    ...(p?.duo ? [
      `For two (a traders variant): two neutral builders, with no goods and no points, start with a village each, on corners we chose ourselves (the furthest west and east among three land hexes). Each road you build brings a road for a neutral of your choice, each village a village (or a road, if none fits); a neutral may hold Longest Road.`,
      `Each turn rolls twice, and the second sum must differ from the first; each roll yields (or moves the bandit) at once. Each player starts with ${tokens(TOKENS)} from a supply of ${TOKEN_SUPPLY}. A village by the desert brings ${tokens(BY_DESERT)}, on the coast ${tokens(BY_COAST)}, both ${tokens(BY_DESERT + BY_COAST)}. Once a turn you may put back a Knight played for ${tokens(RETIRE)}.`,
      "Token actions cost 1 when your points are no more than your rival's, else 2: a forced swap (take 2 goods drawn blind from your rival, then give 2 of your choice back) or sending the bandit home to the desert.",
    ] : []),
    ...(p?.traders ? ["Unsure rules, read the commonest way: only the points everyone can see count for the friendly bandit, and it spares its own player too; which card of a number carries the event; a broken road stops roads bought (not a card's free roads) and villages at its ends; the advantage and the quarrel take a good drawn blind; ties for an event's lead each take; good neighbours give in turn from the player drawing; with no desert the bandit stays; a harbourmaster below 3 harbour points gives the card back; for two: the neutral piece matches the one you built and free roads bring them too, token actions count the points everyone can see and may be taken as often as you can pay, a forced swap gives back what you hold when you hold fewer than two, with event cards the second card stands even on the same number, and neutral roads do not lift the mist."] : []),
  ];
}
