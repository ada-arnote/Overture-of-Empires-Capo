// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty on the table, Traditional's traders add-on (rules version 13, ruling 200): the words for its variants'
// moves and events, and its part of the rules card. site/glasscorner.js asks here only when a position says `traders`; it hands
// over its own namers (hexes, corners, edges) so nothing here imports it back.
import { NONE } from "../src/games/glass/corner.js";
import { CARDS, MASTER, MASTER_AT, NEWYEAR, REPAIR } from "../src/games/glass/traders.js";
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
export const TRADE_KINDS = { repair: "Mend the road", tpick: "Take a good", tgive: "Give a good", trob: "Take from", quake: "Break a road" };

/** The table's label for a traders move, or undefined when it belongs to the game below. n: { hexName, cornerName, edgeName }. */
export function tradeLabel(p, m, n) {
  switch (m.do) {
    case "roll": return p.edeck ? "Draw the event card" : undefined;
    case "repair": return `Mend the road at ${n.edgeName(p, p.quake[p.seat])} for ${costOf(REPAIR)}`;
    case "tpick": return `Take 1 ${GOODS[m.good]}`;
    case "tgive": return `Give 1 ${GOODS[m.good]} to ${NAMES[m.to]}`;
    case "trob": return `Take a good, drawn blind, from ${NAMES[m.from]}`;
    case "quake": return `Break the road at ${n.edgeName(p, m.at)}`;
    default: return undefined;
  }
}
/** The status line while an event asks its choices. */
export function eventText(p) {
  const t = p.tq[0], ev = EVENT_WORDS[CARDS[p.card]?.event]?.[0] ?? "The event", who = NAMES[t?.seat];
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
    case "award": return e.what === "harbour" ? (e.seat === NONE ? `The harbourmaster is set aside: ${NAMES[e.from]} has fewer than ${MASTER_AT} harbour points.` : `${who} becomes the harbourmaster (${e.n} harbour points)${e.from === NONE ? "" : `, from ${NAMES[e.from]}`}.`) : undefined;
    default: return undefined;
  }
}
/** The add-on's part of the info row. */
export function tradeInfo(p, s, n) {
  const out = [];
  if (p.master !== undefined) out.push(p.master === NONE ? `Harbourmaster: nobody yet (${MASTER_AT} harbour points take it)` : p.master === s ? "Harbourmaster: yours" : `Harbourmaster: ${NAMES[p.master]}`);
  if (p.edeck) out.push(`${p.edeck.length - 1 - p.edeck.indexOf(NEWYEAR)} event cards before the New Year`);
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
    ...(p?.traders ? ["Unsure rules, read the commonest way: only the points everyone can see count for the friendly bandit, and it spares its own player too; which card of a number carries the event; a broken road stops roads bought (not a card's free roads) and villages at its ends; the advantage and the quarrel take a good drawn blind; ties for an event's lead each take; good neighbours give in turn from the player drawing; with no desert the bandit stays; a harbourmaster below 3 harbour points gives the card back."] : []),
  ];
}
