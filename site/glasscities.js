// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty on the table, Traditional's cities add-on (rules version 12, ruling 200): the words for its moves and events,
// its marks on the board (knights, walls, the raiders' ship) and its part of the rules card. site/glasscorner.js asks here only
// when a position says `cities`; it hands over its own namers (hexes, corners, edges) so nothing here imports it back.
import { NONE, WARES } from "../src/games/glass/corner.js";
import { COST, DECKS, KNIGHTS, TRACKS, WALLS, defence, handLimit, raiders } from "../src/games/glass/cities.js";
import { NAMES } from "./table.js";

/** Every good by name: the five of the land, then the three wares the towns make. */
export const GOODS = [...WARES, "Linen", "Silver", "Parchment"];
/** The wares' colours, beside the land's five. */
export const WARE_RGB = [[196, 178, 222], [192, 198, 206], [226, 206, 160]];
export const TRACK_NAMES = { trade: "Trade", politics: "Politics", science: "Science" };
const TRACK_WARE = { trade: "Linen", politics: "Silver", science: "Parchment" };
/** Our names for the Progress cards of the three decks, and what each does. */
export const PROG = {
  quay: ["Harbour master", "give a rival goods for their wares, one each"], factor: ["Factor", "take two goods or wares from a rival with more points"],
  pedlar: ["Pedlar", "two of the good a hex by you makes"], convoy: ["Fleet", "trade one good or ware 2 for 1 this turn"],
  hoard: ["Grain hoard", "name a good: each rival gives you one"], cartel: ["Guild", "name a ware: each rival gives you one"],
  abbot: ["Abbot", "move the bandit, without a 7"], charter: ["Charter", "1 point, kept on show"], turncoat: ["Turncoat", "a rival's knight leaves them and joins you"],
  envoy: ["Envoy", "take up a rival's open road"], plot: ["Plot", "drive off a rival's knight on your road"], wrecker: ["Wrecker", "rivals with as many points or more lose half their cards"],
  informer: ["Informer", "look at a rival's cards and take one"], marshal: ["Marshal", "every one of your knights stands ready, free"], feast: ["Feast", "each rival with more points gives you a good or ware"],
  diviner: ["Diviner", "choose the dice before the roll"], surveyor: ["Surveyor", "swap two number tokens"], hoist: ["Hoist", "raise two tracks a step cheaper this turn"],
  mason: ["Mason", "a free wall"], canals: ["Canals", "two goods for each hex that gave you nothing"], physician: ["Physician", "a town for less"],
  quarry: ["Quarry", "two Stone for each Stone hex by you"], archive: ["Archive", "1 point, kept on show"], paths: ["Paths", "two free roads"], forge: ["Forge", "raise two knights a rank, free"],
};
const progName = (c) => PROG[c]?.[0] ?? c;
const RANK = ["", "plain", "strong", "mighty"];
const knightWord = (lv) => `${RANK[lv] ?? ""} knight`.trim();
const costOf = (c) => c.flatMap((n, k) => (n ? [`${n} ${GOODS[k]}`] : [])).join(", ");
/** What each step on a track costs: as many wares as the step, the first one less. */
const stepCost = (p, s, t) => p.track[s][t] + 1;

/** The table's label for a cities move, or undefined when it is one of the base game's. n: { hexName, cornerName, edgeName }. */
export function cityLabel(p, m, n) {
  const c = (at) => n.cornerName(p, at);
  switch (m.do) {
    case "knight": return `Hire a plain knight at ${c(m.at)} for ${costOf(COST.knight)}`;
    case "arm": return `Make ready the knight at ${c(m.at)} for ${costOf(COST.arm)}`;
    case "promote": return `Raise the ${knightWord(p.klv[m.at])} at ${c(m.at)} a rank for ${costOf(COST.promote)}`;
    case "go": return `Move the knight at ${c(m.from)} to ${c(m.at)}`;
    case "oust": return `Knight at ${c(m.from)} drives off ${NAMES[p.kn[m.at]]}'s knight at ${c(m.at)}`;
    case "chase": return `Knight at ${c(m.from)} drives the bandit off`;
    case "wall": return `Wall round the town at ${c(m.at)} for ${costOf(COST.wall)}`;
    case "rise": { const t = TRACKS[m.track]; return `${TRACK_NAMES[t]} up a step for ${stepCost(p, p.seat, m.track)} ${TRACK_WARE[t]}${m.at === undefined ? "" : `, its capital at ${c(m.at)}`}`; }
    case "prog": return `${progName(m.card)}: ${PROG[m.card]?.[1] ?? ""}${m.card === "diviner" ? ` (${m.a} and ${m.b})` : m.at !== undefined ? `, at ${m.card === "pedlar" || m.card === "abbot" ? n.hexName(p, m.at) : m.card === "envoy" ? n.edgeName(p, m.at) : c(m.at)}` : m.from !== undefined ? `, ${NAMES[m.from]}` : m.good !== undefined ? `, ${GOODS[m.good]}` : m.a !== undefined ? `, ${n.hexName(p, m.a)} and ${n.hexName(p, m.b)}` : ""}`;
    case "drop": return `Put back the ${progName(m.card)}`;
    case "pillage": return `The raiders take the town at ${c(m.at)}: it becomes a village`;
    case "deck": return `Draw from the ${TRACK_NAMES[TRACKS[m.track]]} deck`;
    case "flee": return m.at === NONE ? "The knight has nowhere to go: it leaves the island" : `The knight falls back to ${c(m.at)}`;
    case "hand": return `Give 1 ${GOODS[m.good]}`;
    case "pay": return `Give 1 ${GOODS[m.good]}`;
    case "gift": return `Give 1 ${GOODS[m.good]}`;
    case "take": return `Take 1 ${GOODS[m.good]}`;
    case "spy": return `Take the ${progName(m.card)}`;
    case "desert": return `Send away the ${knightWord(p.klv[m.at])} at ${c(m.at)}`;
    case "enlist": return `The new knight stands at ${c(m.at)}`;
    case "relay": return `Lay the road again at ${n.edgeName(p, m.at)}`;
    case "pass": return "Leave the road off the island";
    default: return undefined;
  }
}
/** The move kinds the table groups the cities moves in. */
export const CITY_KINDS = { knight: "Knight", arm: "Make ready", promote: "Raise a knight", go: "Move a knight", oust: "Drive off", chase: "Chase the bandit", wall: "Wall", rise: "Tracks", prog: "Play a card", drop: "Put back", pillage: "Lose a town", deck: "Choose a deck", flee: "Fall back", hand: "Give", pay: "Give", gift: "Give", take: "Take", spy: "Take a card", desert: "Send away", enlist: "Place a knight", relay: "Relay a road", pass: "Relay a road" };
/** Moves the board can show on a corner, and on an edge. */
export const CORNER_MOVES = ["knight", "arm", "promote", "go", "oust", "wall", "pillage", "flee", "desert", "enlist"];
export const EDGE_MOVES = ["relay"];

/** The status line for the queue of choices out of turn. */
export function todoText(p) {
  const t = p.todo[0], who = NAMES[t?.seat];
  if (!t) return "";
  return {
    drop: `${who} holds five Progress cards: put one back.`, pillage: `The raiders win: ${who} loses a town, which becomes a village.`,
    deck: `${who} draws a Progress card: choose the deck.`, flee: `${who}'s knight is driven off: it falls back along the roads, or leaves.`,
    quay: `${who} gives ${NAMES[t.to]} a good, for a ware back.`, pay: `${who} gives ${NAMES[t.to]} a ware.`, gift: `${who} gives ${NAMES[t.to]} a good or ware.`,
    take: `${who} takes a good or ware from ${NAMES[t.from]}.`, spy: `${who} looks at ${NAMES[t.from]}'s Progress cards and takes one.`,
    desert: `${who} sends away one of their knights.`, enlist: `${who} places the knight that changed sides.`, relay: `${who} may lay the road taken up again.`,
  }[t.kind] ?? `${who} chooses.`;
}

/** The log's line for a cities event, or undefined for the base game's. */
export function cityLine(e, p, viewer, n) {
  const who = NAMES[e.seat], c = (at) => n.cornerName(p, at);
  switch (e.kind) {
    case "roll": return e.omen === undefined ? undefined : `${who} rolls ${e.dice[0]} and ${e.dice[1]}: ${e.n}${e.raid ? ": the bandit moves" : ""}. The event die shows ${e.omen <= 3 ? "the raiders' ship" : `the ${TRACK_NAMES[TRACKS[e.omen - 4]]} gate`}.`;
    case "raiders": return `The raiders' ship sails a step (${e.step} of ${7}).`;
    case "raid": return `The raiders land: ${e.strength} against the knights' ${e.def}. ${e.won ? "The island holds." : "The island falls short."}`;
    case "draw": return viewer === e.seat || e.point ? `${who} draws ${e.point ? "a point card, on show" : "a Progress card"}: ${progName(e.card)}.` : `${who} draws a ${TRACK_NAMES[TRACKS[e.track]]} card.`;
    case "drop": return `${who} puts back a Progress card${viewer === e.seat ? `: ${progName(e.card)}` : ""}.`;
    case "pillage": return `The raiders take ${who}'s town at ${c(e.at)}: it is a village again.`;
    case "knight": return `${who} hires a knight at ${c(e.at)}${e.free ? ", free" : ""}.`;
    case "arm": return `${who} makes ready the knight at ${c(e.at)}.`;
    case "promote": return `${who}'s knight at ${c(e.at)} rises to ${knightWord(e.lv)}.`;
    case "go": return `${who} moves a knight from ${c(e.from)} to ${c(e.at)}.`;
    case "oust": return `${who}'s knight drives ${NAMES[e.who]}'s from ${c(e.at)}.`;
    case "flee": return e.at === NONE ? `${who}'s knight leaves the island.` : `${who}'s knight falls back to ${c(e.at)}.`;
    case "chase": return `${who}'s knight at ${c(e.from)} drives the bandit off.`;
    case "wall": return `${who} builds a wall round the town at ${c(e.at)}.`;
    case "rise": return `${who} raises ${TRACK_NAMES[TRACKS[e.track]]} to step ${e.lv}.`;
    case "capital": return `${who} raises a capital of ${TRACK_NAMES[TRACKS[e.track]]} at ${c(e.at)}${e.from === undefined || e.from === NONE ? "" : `, taking it from ${NAMES[e.from]}`}.`;
    case "prog": return `${who} plays the ${progName(e.card)}.`;
    case "quay": return `${who} gives ${NAMES[e.to]} 1 ${GOODS[e.good]}.`;
    case "paid": return `${who} gives ${NAMES[e.to]} 1 ${GOODS[e.good]}.`;
    case "gift": return `${who} gives ${NAMES[e.to]} ${viewer === e.seat || viewer === e.to ? `1 ${GOODS[e.good]}` : "a good or ware"}.`;
    case "took": return `${who} takes ${viewer === e.seat || viewer === e.from ? `1 ${GOODS[e.good]}` : "a good or ware"} from ${NAMES[e.from]}.`;
    case "spied": return `${who} takes a Progress card from ${NAMES[e.from]}${viewer === e.seat || viewer === e.from ? `: ${progName(e.card)}` : ""}.`;
    case "desert": return `${who} sends away a ${knightWord(e.lv)} from ${c(e.at)}.`;
    case "unroad": return `${who} takes up ${NAMES[e.from]}'s road at ${n.edgeName(p, e.at)}.`;
    case "gain": return `${who} gains ${e.n} ${GOODS[e.good]}.`;
    case "enlist": return `${who} places the knight that changed sides at ${c(e.at)}.`;
    default: return undefined;
  }
}

/** The board's marks for the add-on: each knight (rank in triangles, a flag when ready) and each wall, beside its corner. */
export function cityPieces(q, sh, at, rgb) {
  const out = [];
  q.kn.forEach((s, c) => { if (s === NONE) return; const [i, k] = sh.corners[c].at, [dx, dy] = at(k); out.push({ kind: "unit", at: i, dx, dy, rank: q.klv[c], ready: !!q.kon[c], seat: s, rgb: rgb[s] }); });
  q.wall.forEach((w, c) => { if (!w || q.built[c] === NONE) return; const [i, k] = sh.corners[c].at, [dx, dy] = at(k); out.push({ kind: "fort", at: i, dx: dx * 0.8, dy: dy * 0.8, seat: q.built[c], rgb: rgb[q.built[c]] }); });
  return out;
}

/** The side panel's lines for the seat shown: wares, tracks, defence against the raiders, hand limit. */
export function cityInfo(p, s) {
  return [
    `Tracks: ${TRACKS.map((t, k) => `${TRACK_NAMES[t]} ${p.track[s][k]}`).join(", ")}`,
    `Raiders' ship ${p.raid} of 7; their strength ${raiders(p)}, the island's knights ${p.kn.reduce((n, o, c) => n + (o !== NONE && p.kon[c] ? p.klv[c] : 0), 0)}, yours ${defence(p, s)}`,
    `Hand limit ${handLimit(p, s)}; ${p.prog[s].length} Progress ${p.prog[s].length === 1 ? "card" : "cards"}`,
  ];
}

/** The rules card's part for the add-on. */
export function cityRules(p) {
  const size = (d) => Object.values(d).reduce((a, b) => a + b, 0);
  return [
    `Cities (an add-on): the goal is ${p.rule.goal} points. There is no Progress deck to buy from and no Largest Army; each player starts with a village and a town instead of two villages.`,
    "Towns make wares as well as goods: a Timber hex gives a town 1 Timber and 1 Parchment, Wool 1 Wool and 1 Linen, Stone 1 Stone and 1 Silver; Clay and Grain still give 2.",
    `Tracks: Trade (Linen), Politics (Silver) and Science (Parchment), five steps each. A step costs as many of its ware as its number, the first one less. Step 3 of Trade lets you trade wares 2 for 1; step 3 of Politics lets you raise a strong knight to mighty; step 3 of Science gives you a good of your choice when a roll gives you nothing. The first to step 4 makes one town a capital, worth 2 more; whoever passes them at step 5 takes it.`,
    `The event die: each roll throws a third die. On its ship face the raiders sail a step; at 7 they land. Their strength is the number of towns on the island; the knights' strength is the ranks of every ready knight. If the island is weaker, each player with the fewest ready ranks loses a town that is not a capital, and its wall: it becomes a village. If stronger, the strongest defender takes a point card, or every one tied draws a Progress card. Then the ship starts again and every knight stands unready. On a gate face, each player whose track in that colour is at step 1 or more, and no lower than the red die less one, draws from that deck.`,
    `Knights (${KNIGHTS} of each rank, ${costOf(COST.knight)} to hire, ${costOf(COST.arm)} to make ready, ${costOf(COST.promote)} to raise): they stand on free corners your roads reach and block rivals' roads. A ready knight may move, drive off a weaker rival knight, or chase the bandit off a hex beside it; each act leaves it unready.`,
    `Walls (${WALLS} each, ${costOf(COST.wall)}): round a town, each adds 2 to your hand limit on a 7.`,
    `Progress cards: three decks of ${DECKS.map(size).join(", ")}; you may hold four (a fifth goes back). The bandit stays on the desert until the raiders first land.`,
    "Unsure rules, read the commonest way: the goal with seafaring is the sea goal and 3; levels 4 and 5 need a town that is not a capital; the abbot and chasing the bandit wait for the first raid; the building step allows builds, knights, walls and tracks but no knight acts or cards; defender points are unlimited; a pillage happens even with no village piece left; the turncoat's knight comes in unready.",
  ];
}
