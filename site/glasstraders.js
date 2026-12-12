// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty on the table, Traditional's traders add-on (rules versions 13 to 15, ruling 200): the words for its variants'
// moves and events, and its part of the rules card. site/glasscorner.js asks here only when a position says `traders`; it hands
// over its own namers (hexes, corners, edges) so nothing here imports it back.
import { NONE } from "../src/games/glass/corner.js";
import { BY_COAST, BY_DESERT, CARDS, MASTER, MASTER_AT, NEWYEAR, REPAIR, RETIRE, TOKENS, TOKEN_SUPPLY, tokenCost } from "../src/games/glass/traders.js";
import { ACTS, FISH_TOKENS, GROUND_NUMS, HOLD, MORE_GROUNDS, MORE_TOKENS, actCost, fishTotal, tokenCount } from "../src/games/glass/fish.js";
import { GOAL_UP, caravanPoints, caravansLive } from "../src/games/glass/caravans.js";
import { BRIDGE, BRIDGES, BRIDGE_COINS, BUY, BUYS, POOR, RICH, bridgesOf, coinRate } from "../src/games/glass/rivers.js";
import { DEST as WDEST, TOKENS as W_TOKENS, stepCost, BUY as W_BUY, BUYS as W_BUYS, DECK as W_DECK, DELIVERY, DRIVE_MIN, GOAL as W_GOAL, GOLD_START, MOVE, PLACES, UPGRADE, WARES as W_WARES, wagonPoints } from "../src/games/glass/wagons.js";
import { GOLD_BUY, GOLD_BUYS, HOLD as RAID_HOLD, KNIGHTS, LONG_STEPS, PAY, PER_POINT, RAIDERS, RAID_DECK, RAID_GOAL, SHIFT_GOLD, STEPS, barbarianPoints, goldRate, knightsLeft } from "../src/games/glass/barbarians.js";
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
export const TRADE_KINDS = { wup: "Upgrade the wagon", wbuygood: "A good for gold", wbuygold: "Gold for goods", wbuy: "Grain for moves", wmove: "Move the wagon", wdrive: "Drive off a barbarian", wplace: "Place the barbarian", wbar: "Move a barbarian", wdone: "Finish the move", repair: "Mend the road", tpick: "Take a good", tgive: "Give a good", trob: "Take from", quake: "Break a road", nbuild: "Neutral piece", force: "Forced swap", tdesert: "Bandit home", retire: "Knight for tokens", fish: "Spend fish", boot: "Pass the boot", bridge: "Bridge", buygood: "Coins for a good", buycoin: "Goods for a coin", bid: "Bid", camel: "Camel", muster: "Raid card", bknight: "Knight", bshift: "Move a raider", capture: "Take a prisoner", paygold: "Gold for a good", getgold: "Goods for gold", march: "March" };
/** The raids' cards, in our words. */
const RAID_CARDS = { dub: "a knight at the castle", swift: "a knight anywhere", shift: "move two raiders", capture: "take a prisoner" };
/** The neutral builders of the game for two, by seat number. */
const NEUTRAL = { 2: "the first neutral", 3: "the second neutral" };
const tokens = (n) => `${n} ${n === 1 ? "token" : "tokens"}`;
const fishes = (n) => `${n} fish`;
/** What fish buy, in our words. */
const FISH_ACTS = { off: "send the bandit off the island", rob: "take a good, drawn blind, from a player", pick: "take a good from the bank", road: "build a free road", card: "take a free Progress card" };
const paidWith = (m) => [[m.p1, 1], [m.p2, 2], [m.p3, 3]].flatMap(([k, v]) => (k ? [`${k}×${v}`] : [])).join(" + ");

/** The table's label for a traders move, or undefined when it belongs to the game below. n: { hexName, cornerName, edgeName }. */
export function tradeLabel(p, m, n) {
  switch (m.do) {
    case "roll": return p.edeck ? "Draw the event card" : undefined;
    case "bid": return m.wool + m.grain ? `Bid ${[m.wool ? `${m.wool} Wool` : "", m.grain ? `${m.grain} Grain` : ""].filter(Boolean).join(" and ")} (${m.wool + m.grain} votes)` : "Bid nothing";
    case "camel": return `Camel at ${n.edgeName(p, m.at)}${m.start !== undefined ? " (a new caravan)" : ""}`;
    case "muster": return `Draw a raid card for ${costOf([1, 1, 0, 0, 1])}`;
    case "bknight": return `Knight at ${n.edgeName(p, m.at)}`;
    case "capture": return `Take a prisoner at ${n.hexName(p, m.at)}`;
    case "bshift": return `A raider ${m.from === NONE ? "from the supply" : `from ${n.hexName(p, m.from)}`} to ${n.hexName(p, m.to)}`;
    case "paygold": return `Take 1 ${GOODS[m.good]} for ${GOLD_BUY} gold`;
    case "getgold": return `Pay ${goldRate(p, p.seat)} ${GOODS[m.give]} for 1 gold`;
    case "march": return `March from ${n.edgeName(p, m.from)} to ${n.edgeName(p, m.to)}${m.grain ? " (1 Grain for the long march)" : ""}`;
    case "halt": return "Stop marching";
    case "bridge": return `Bridge at ${n.edgeName(p, m.at)} for ${costOf(BRIDGE)} (${BRIDGE_COINS} coins)`;
    case "buygood": return `Take 1 ${GOODS[m.good]} for ${BUY} coins`;
    case "buycoin": return `Pay ${coinRate(p, p.seat)} ${GOODS[m.give]} for 1 coin`;
    case "repair": return `Mend the road at ${n.edgeName(p, p.quake[p.seat])} for ${costOf(REPAIR)}`;
    case "tpick": return `Take 1 ${GOODS[m.good]}`;
    case "tgive": return `Give 1 ${GOODS[m.good]} to ${NAMES[m.to]}`;
    case "trob": return `Take a good, drawn blind, from ${NAMES[m.from]}`;
    case "quake": return `Break the road at ${n.edgeName(p, m.at)}`;
    case "nbuild": return m.what === "road" ? `A road for ${NEUTRAL[m.who]} at ${n.edgeName(p, m.at)}` : `A village for ${NEUTRAL[m.who]} at ${n.cornerName(p, m.at)}`;
    case "force": return `Forced swap with ${NAMES[1 - p.seat]}: take 2 goods drawn blind, give 2 back, for ${tokens(tokenCost(p, p.seat))}`;
    case "tdesert": return `Send the bandit home to ${n.hexName(p, m.at)} for ${tokens(tokenCost(p, p.seat))}`;
    case "retire": return `Put back a Knight played for ${tokens(RETIRE)}`;
    case "fish": return `${{ off: "Send the bandit off the island", rob: `Take a good, drawn blind, from ${NAMES[m.from]}`, pick: `Take 1 ${GOODS[m.good]} from the bank`, road: "Build a free road", card: "Take a free Progress card" }[m.act]} for ${fishes(actCost(p, p.seat, m.act))}, paying ${paidWith(m)}`;
    case "boot": return `Pass the old boot to ${NAMES[m.to]}`;
    case "end": return p.wg && p.phase === "main" ? "End the turn: move the wagon" : undefined;
    case "wup": return `Upgrade the wagon to level ${p.wg.lvl[p.seat] + 1} for ${costOf(UPGRADE[p.wg.lvl[p.seat] + 1])}`;
    case "wbuygood": return `Take 1 ${GOODS[m.good]} for ${W_BUY} gold`;
    case "wbuygold": return `Pay ${coinRate(p, p.seat)} ${GOODS[m.give]} for 1 gold`;
    case "wbuy": return "Pay 1 Grain for 2 more move points";
    case "wmove": { const { cost, toll } = stepCost(p, p.seat, m.at); return `Move the wagon to ${n.cornerName(p, m.to)} (${cost} move ${cost === 1 ? "point" : "points"}${toll !== NONE ? `, 1 gold to ${NAMES[toll]}` : ""})`; }
    case "wdrive": return `Drive off the barbarian at ${n.edgeName(p, m.at)}: roll a die, ${DRIVE_MIN[p.wg.lvl[p.seat] - 1]} or more`;
    case "wplace": return `Put the barbarian on ${n.edgeName(p, m.at)}`;
    case "wbar": return `Move a barbarian from ${n.edgeName(p, p.wg.bar[m.bar])} to ${n.edgeName(p, m.to)}${p.road[m.to] !== NONE && p.road[m.to] !== p.seat ? `, a card from ${NAMES[p.road[m.to]]}` : ""}`;
    case "wdone": return p.wg.extra ? "Finish this move: the second haul begins" : "Finish the move and end the turn";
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
    case "vote": return `${who} built this turn: everyone bids Wool and Grain on the next camel.`;
    case "bid": return e.wool + e.grain ? `${who} bids ${e.wool + e.grain} (${e.wool} Wool, ${e.grain} Grain).` : `${who} bids nothing.`;
    case "votes": return e.alone ? `${who} has the most votes (${e.bids[e.seat]}) and places the camel.` : `No one alone has the most votes: ${who}, whose turn it was, places the camel.`;
    case "muster": return e.again ? `${who} draws ${RAID_CARDS[e.card]}, but no raider stands on the coast: it is laid aside and another drawn.` : `${who} draws a raid card: ${RAID_CARDS[e.card]}${e.card === "shift" ? `, and takes ${SHIFT_GOLD} gold` : ""}.`;
    case "bknight": return `${who} places a knight at ${n.edgeName(p, e.at)}.`;
    case "capture": return `${who} takes a raider prisoner at ${n.hexName(p, e.at)}.`;
    case "bshift": return `${who} moves a raider ${e.from === NONE ? "from the supply" : `from ${n.hexName(p, e.from)}`} to ${n.hexName(p, e.at)}.`;
    case "paygold": return `${who} pays ${GOLD_BUY} gold for 1 ${GOODS[e.good]}.`;
    case "getgold": return `${who} pays ${e.n} ${GOODS[e.give]} for 1 gold.`;
    case "marching": return `${who} marches their knights.`;
    case "march": return `${who} marches a knight from ${n.edgeName(p, e.from)} to ${n.edgeName(p, e.at)}${e.grain ? " (1 Grain)" : ""}.`;
    case "landing": return `${who} built, and raiders land: rolls ${e.rolls.join(", ")}${e.at.length ? `, raiders on ${[...new Set(e.at)].map((i) => n.hexName(p, i)).join(", ")}` : ", no raider lands"}${e.fell.length ? `. Taken: ${e.fell.map((i) => n.hexName(p, i)).join(", ")}` : ""}.`;
    case "victory": return `The knights win ${n.hexName(p, e.at)}: ${e.got.flatMap((v, o) => (v ? [`${NAMES[o]} takes ${v} ${v === 1 ? "prisoner" : "prisoners"}`] : [])).join(", ")}${e.paid.some(Boolean) ? `; ${e.paid.flatMap((v, o) => (v ? [`${NAMES[o]} ${v} gold`] : [])).join(", ")}` : ""}${e.fell ? `; ${e.fell} ${e.fell === 1 ? "knight falls" : "knights fall"}` : ""}.`;
    case "camel": return `${who} places a camel at ${n.edgeName(p, e.at)}${e.merged ? ": two caravans meet and go on as one" : ""}.`;
    case "bridge": return `${who} builds a bridge at ${n.edgeName(p, e.at)} and takes ${e.coins} coins.`;
    case "coin": return `${who} takes a coin for building by a river.`;
    case "buygood": return `${who} pays ${BUY} coins for 1 ${GOODS[e.good]}.`;
    case "buycoin": return `${who} pays ${e.n} ${GOODS[e.give]} for 1 coin.`;
    case "rich": return e.seat === NONE ? `Nobody alone has the most coins now${e.from !== NONE ? `: ${NAMES[e.from]} loses the richest player's point` : ""}.` : `${who} alone has the most coins: the richest player's point.`;
    case "poor": return `Fewest coins (${POOR} points off): ${e.seats.map((o) => NAMES[o]).join(", ")}.`;
    case "event": { const head = `${who} draws the event card for ${e.n}${e.n === 7 ? ": the bandit moves" : ""}.`; if (e.event === "none") return head; const [name, says] = EVENT_WORDS[e.event]; return `${head} ${name}: ${says}.`; }
    case "roll": return p.edeck && !p.cities ? `${e.n} is the number.` : undefined;
    case "flee": return e.at === NONE ? "The bandit leaves the island." : `The bandit goes back to ${n.hexName(p, e.at)}.`;
    case "fish": return `${who} draws ${e.got.length === 1 ? "a fish token" : `${e.got.length} fish tokens`}${viewer === e.seat && e.got.length ? ` (${e.got.join(", ")} fish)` : ""}${e.start ? " for a village by a fishing ground" : ""}.`;
    case "boot": return e.from === undefined ? `${who} draws the old boot: they need one point more to win.` : `${NAMES[e.from]} passes the old boot to ${who}.`;
    case "wagonturn": return `${who} moves their wagon (${e.mp} move points).`;
    case "wmove": return `${who} moves the wagon to ${n.cornerName(p, e.to)}${e.toll !== undefined ? `, paying 1 gold to ${NAMES[e.toll]}` : ""}.`;
    case "load": return `${who} takes ${W_WARES[e.ware]} at the ${PLACES[e.at]} for the ${PLACES[WDEST[e.ware]]}.`;
    case "deliver": return `${who} brings ${W_WARES[e.ware]} to the ${PLACES[e.at]}: 1 point and ${e.gold} gold.`;
    case "wup": return `${who} upgrades the wagon to level ${e.lvl}.`;
    case "wbuy": return `${who} pays 1 Grain for 2 more move points.`;
    case "wbuygood": return `${who} pays ${W_BUY} gold for 1 ${GOODS[e.good]}.`;
    case "wbuygold": return `${who} pays ${e.n} ${GOODS[e.give]} for 1 gold.`;
    case "wdrive": return `${who} rolls ${e.die} against the barbarian at ${n.edgeName(p, e.at)}: ${e.ok ? "it is driven off" : "it stays"}.`;
    case "wplace": return `${who} puts the barbarian on ${n.edgeName(p, e.at)}.`;
    case "wbar": return `${who} moves a barbarian to ${n.edgeName(p, e.at)}${e.from !== NONE ? ` and takes ${blind(e.good)} from ${NAMES[e.from]}` : ""}.`;
    case "nofish": return `Not enough fish tokens for everyone on ${e.n}: nobody draws any.`;
    case "fishback": return "The fish tokens spent are shuffled back into the supply.";
    case "fishact": return `${who} spends ${fishes(e.fish)}: ${e.act === "rob" ? `takes ${blind(e.good)} from ${NAMES[e.from]}` : e.act === "pick" ? `takes 1 ${GOODS[e.good]} from the bank` : e.act === "card" ? "takes a free Progress card" : e.act === "off" ? "the bandit leaves the island" : "builds a free road"}.`;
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
  if (p.cv && s >= 0 && s < p.seats) out.push(`Camels left ${p.cv.left}; caravans that can grow ${caravansLive(p)}; your buildings between camels +${caravanPoints(p, s)}`);
  if (p.rv && s >= 0 && s < p.seats) out.push(`Coins: ${p.rv.coins[s]} (${p.rv.coins.map((c, o) => (o === s ? null : `${NAMES[o]} ${c}`)).filter(Boolean).join(", ")}); bridges left ${BRIDGES - bridgesOf(p, s)}${p.rv.rich === s ? "; richest (+1)" : ""}${p.rv.poor[s] ? `; poorest (−${POOR})` : ""}`);
  if (p.wg && s >= 0 && s < p.seats) out.push(`Wagon level ${p.wg.lvl[s]} (${MOVE[p.wg.lvl[s] - 1]} move points); ${p.wg.carry[s] === NONE ? "no token carried" : `carrying ${W_WARES[p.wg.carry[s]]} to the ${PLACES[WDEST[p.wg.carry[s]]]}`}; gold ${p.wg.gold[s]}; ${wagonPoints(p, s)} wagon ${wagonPoints(p, s) === 1 ? "point" : "points"}`);
  if (p.wg) out.push(`Tokens left: ${p.wg.st.map((t, k) => `${t.length} at the ${PLACES[k]}`).join(", ")}; ${p.deck.length} cards in the deck`);
  if (p.ba && s >= 0 && s < p.seats) out.push(`Gold ${p.ba.gold[s]}; prisoners ${p.ba.prisoners[s]} (${barbarianPoints(p, s) >= 0 ? "+" : ""}${barbarianPoints(p, s)} points); knights left ${knightsLeft(p, s)}`);
  if (p.ba) out.push(`Raiders: ${p.ba.coast.filter((i) => p.ba.bar[i] > 0).map((i) => `${p.ba.bar[i]} at ${n.hexName(p, i)}`).join(", ") || "none on the coast"}; ${p.ba.supply} in the supply`);
  if (p.edeck) out.push(`${p.edeck.length - 1 - p.edeck.indexOf(NEWYEAR)} event cards before the New Year`);
  if (p.duo && !p.fish && s < 2) out.push(`${tokens(p.tok[s])} (${NAMES[1 - s]} ${p.tok[1 - s]}); an action costs you ${tokenCost(p, s)}`);
  if (p.fish && s >= 0 && s < p.seats) out.push(`Fish: ${fishTotal(p, s)} on ${tokens(tokenCount(p, s))}${p.fish.boot === s ? ", and the old boot (you need a point more)" : ""}`);
  if (p.fish && p.fish.boot !== NONE && p.fish.boot !== s) out.push(`${NAMES[p.fish.boot]} holds the old boot`);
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
    ...(p?.fish ? [
      `The fishermen (a traders scenario): the desert is a lake, inland, yielding on 2, 3, 11 and 12${p.fish.lakes.length > 1 ? " (the second lake on 4 and 10)" : ""}. Fishing grounds lie off the coast, each with a number (${[...GROUND_NUMS, ...(p.seats > 4 ? MORE_GROUNDS : [])].join(", ")}) and each by three coastal corners; where they lie is our own choice, every other sea hex along three coastal corners. When a ground's or a lake's number comes up, each village beside it draws a fish token, each town two. A second opening village by a ground draws one. The bandit starts off the island.`,
      `The supply holds ${[1, 2, 3].map((v) => `${FISH_TOKENS[v] + (p.seats > 4 ? MORE_TOKENS[v] : 0)} tokens of ${v}`).join(", ")} fish, and an old boot. Drawn, the boot is shown at once: its holder needs one point more to win, and after rolling may pass it to a player with as many points or more. You hold at most ${HOLD} tokens; spent tokens go back once the supply runs out, and when there are not enough for everyone, nobody draws. Fish are no goods: never taken by the bandit, lost on a 7 or traded.`,
      `Spend fish in your turn, with no change given: ${Object.entries(ACTS).map(([k, v]) => `${v} to ${FISH_ACTS[k]}`).join("; ")}.${p.duo ? " For two: fish replace the trade tokens; each player starts with two 1s, two 2s and a 3, and the player with fewer points pays one fish less." : ""}`,
      "Unsure rules, read the commonest way: a player at seven tokens keeps the better of a new token and their smallest; \"not enough tokens\" counts the spent ones too; the bandit on the lake stops its fish; fish are spent in the main part of a turn only; the 5-6 board's second lake yields on 4 and 10; with the friendly bandit and nowhere left, it goes to the lake.",
    ] : []),
    ...(p?.cv ? [
      `The caravans (a traders scenario): ${p.cv.oases.length === 1 ? "an oasis stands" : "two oases stand"} in the middle of the island in place of the desert (where, is our choice), with no number; the bandit never goes there, and starts off the island until the first 7. Three caravans set out from each oasis, from every other corner (ours), along the edge leading away. ${p.cv.left + p.cv.camels.length} camels.`,
      "After a turn in which its player built or raised a village, every player, from that one on, bids once in Wool and Grain from the hand, a vote a card; all bids go to the bank. The most votes place one camel; with no one alone at the top, the player whose turn it was. With five or six, a building phase with any building brings a second vote." + (p.duo ? " For two: each vote places 2 camels, on two different caravans; on a tie each places one, from the player whose turn it was." : ""),
      "A camel goes on a free edge at the head of a caravan, or starts a new one; caravans never branch, end when their head is blocked, and two whose heads meet go on as one. A road may share an edge with a camel.",
      `A village or town on a corner between two camels is worth 1 point more; a road on a camel's edge counts 2 for the Longest Road. The goal is ${GOAL_UP} higher. With no desert, a bandit sent to the desert leaves the island instead.`,
      "Unsure rules, read the commonest way: players with a joint majority may not agree on the camel's place between them (there is no table talk here), so the most votes alone decide, else the player whose turn it was.",
    ] : []),
    ...(p?.rv ? [
      `The rivers (a traders scenario): ${p.rv.rivers.length} rivers cross the island to the sea, each drawn by us; ${p.rv.marsh.length} of them rise in a marsh, which yields nothing and is where the bandit starts. A crossing is an edge where a river passes from hex to hex or out to sea: no road may stand there, only a bridge.`,
      `A village on a corner touching a river hex takes 1 coin (a town built on it takes none), a road on an edge touching one 1 coin. A bridge costs ${costOf(BRIDGE)}, counts as a road, takes ${BRIDGE_COINS} coins, and never comes free from a Progress card; ${BRIDGES} each.`,
      `In the main part of your turn, ${BUY} coins buy 1 good of your choice, up to ${BUYS} times a turn; 4 alike from your hand (3 at a 3:1 harbour) buy 1 coin. Coins are no goods: never taken by the bandit or a Monopoly, and not counted on a 7. Coins are not traded between players here.`,
      `The player alone with the most coins scores ${RICH} point, lost as soon as another has as many; every player with the fewest coins, even all of you at 0, loses ${POOR} points.${p.rv.both !== NONE ? " The hex showing 12 also yields on 2, and no other hex shows 2." : ""}`,
      "Unsure rules, read the commonest way: the base board's five river hexes are 2 Stone, 1 Clay and 2 Wool; the marshes count as river hexes for coins; the limit of two coin buys a turn holds here too.",
    ] : []),
    ...(p?.ba ? [
      `The raids (a traders scenario): a castle (${p.ba.castle.length === 1 ? "one hex" : "two hexes"}) and ${p.ba.waste.length === 1 ? "the desert" : "a desert and an oasis"} lie on the coast, where on it is our choice; the other outer hexes are the coastal hexes. There is no bandit, no Largest Army and no Progress card. Raiders start on the coastal hexes showing 2 and 12. Your second opening building is a town, still giving one good a hex. The goal is ${RAID_GOAL} higher.`,
      `Each village built or raised to a town after the opening brings a landing: three rolls, each not 7 and none the same; each puts a raider on the coastal hex with that number, unless it holds ${RAID_HOLD}. ${RAIDERS.base} raiders (${RAIDERS.big} at five and six); with none left, none land. A hex with ${RAID_HOLD} raiders is taken: no number, no goods, no road on its edges, no village on its corners. A building with no untaken land hex beside it is taken too: it scores nothing and its harbour is lost.`,
      `A raid card costs the price of a Progress card and is played at once: ${Object.entries(RAID_DECK).map(([k, v]) => `${v} × ${RAID_CARDS[k]}`).join("; ")} (moving raiders also brings ${SHIFT_GOLD} gold). Each player has ${KNIGHTS} knights. A 7 halves big hands, then takes a good, drawn blind, from a player of your choice.`,
      `At the end of your turn each knight may march up to ${STEPS} edges (${LONG_STEPS} for 1 Grain), ending on no knight and on no castle edge. Then each coastal hex, round from the castle, is won where its knights outnumber its raiders: they become prisoners (one player takes them all, else one each, rolls deciding), losers of a roll take ${PAY} gold, and a die picks a pair of parallel edges whose knights fall, each worth ${PAY} gold. Every ${PER_POINT} prisoners score 1.`,
      `Gold: ${GOLD_BUY} buy a good, ${GOLD_BUYS} times a turn; 4 alike (3 at a 3:1 harbour) buy 1. A 7 never touches it. At five and six the march and the victories come before the building step, and a knight placed in it leaves the castle at the end of that turn.`,
      "Unsure rules, read the commonest way: a knight may share an edge with a road; a knight card with no free edge or knight places nothing; moving raiders is used in full when it can, from the supply only when no other hex holds one; gold is not traded between players; the raids' own game for two is not played here.",
    ] : []),
    ...(p?.wg ? [
      `The wagons (a traders scenario): each player has a wagon, level 1 to 5, with ${MOVE.join(", ")} move points and ${DELIVERY.join(", ")} gold for a delivery. It starts on your second town (the second opening building is a town, and still brings 1 good for each hex). A level costs ${costOf(UPGRADE[2])} (levels 2 and 3) or ${costOf(UPGRADE[4])} (levels 4 and 5), in the trading or building part of the turn; level 5 scores 1 point.`,
      `Ours: three trade hexes (the castle, the quarry and the glassworks) take the place of the desert, a Wool hex and a Grain hex on the coast, with no number; each has one corner, its plaza, where wagons stop, and wagons run along edges between corners. The 2 and 12 tokens are left out, a 2 or 12 rolled is rolled again, and the bandit is gone: barbarians stand in its place.`,
      `At the end of your turn, after trading and building, the wagon moves: 1 Grain buys 2 more move points once a turn. A path with no road costs 2 move points, a road of yours 1, a rival's road 1 and 1 gold to its owner; a barbarian on a path adds 2. Unused points are lost, no move stops part-way along a path, wagons may share a corner, and it must stop on a plaza. Arriving with no token takes the top one of that plaza's stack; arriving with the token for that place gives 1 point and gold by level, and takes a new token there. Only one token is carried at a time.`,
      `${p.wg.bar.length} barbarians stand on paths. Next to one, a wagon of level 2 or more rolls a die: ${DRIVE_MIN.slice(1).map((v, k) => `level ${k + 2} drives it off on ${v === 6 ? "6" : `${v} to 6`}`).join(", ")}, and you put it on any empty path, once for each barbarian a turn; you may go on moving. A 7 (after hands over 7 are halved) or a Knight card moves a barbarian to any empty path; on a road it takes a card from the road's owner. A road may be built on a barbarian's path.`,
      `Gold starts at ${GOLD_START}: ${W_BUY} gold buy a good, ${W_BUYS} times a turn; 4 alike (3 at a 3:1 harbour) buy 1 gold. A 7 never touches it and the Market card never takes it. The goal is ${W_GOAL} points higher. There is no Longest Road; Largest Army stays. The Progress cards give way to this deck: ${Object.entries(W_DECK.base).map(([k, v]) => `${v} � ${{ knight: "Knight", roads: "Free roads", second: "Second haul (another full move)", point: "Point card" }[k]}`).join("; ")} (the five and six board adds ${W_DECK.big.knight - W_DECK.base.knight}, ${W_DECK.big.roads - W_DECK.base.roads} and ${W_DECK.big.second - W_DECK.base.second}, and ${W_TOKENS.big} tokens a stack).`,
      "Unsure rules, read the commonest way: the 12 tokens of a stack are split 6 and 6 between its two wares; the five and six board's goal is also 13 and its trade hexes replace one of its two deserts; the deck is 24 cards as listed though the rules call it 25 or 26; the upgrade costs; a wagon with no gold cannot pay a toll, so it cannot use that road; a second haul gives a full new move; cards with a 2 or 12 on them keep their events when the event cards are on; gold is not traded between players.",
    ] : []),
    ...(p?.traders ? ["Unsure rules, read the commonest way: only the points everyone can see count for the friendly bandit, and it spares its own player too; which card of a number carries the event; a broken road stops roads bought (not a card's free roads) and villages at its ends; the advantage and the quarrel take a good drawn blind; ties for an event's lead each take; good neighbours give in turn from the player drawing; with no desert the bandit stays; a harbourmaster below 3 harbour points gives the card back; for two: the neutral piece matches the one you built and free roads bring them too, token actions count the points everyone can see and may be taken as often as you can pay, a forced swap gives back what you hold when you hold fewer than two, with event cards the second card stands even on the same number, and neutral roads do not lift the mist."] : []),
  ];
}
