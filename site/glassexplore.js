// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty on the table, Traditional's exploring add-on (option explore, scenario "landfall"; src/games/glass/explore.js): the words
// for its moves and events, the pieces it draws (hidden hexes, ships, settlers) and its part of the rules card. site/glasscorner.js asks here
// only when a position says `ex`; it hands over its own namers (hexes, corners, edges) so nothing here imports it back.
import { NONE, PRICE } from "../src/games/glass/corner.js";
import { BOOST, BUYS, GOLD_COST, HARBOUR, MOVE, SETTLERS, SHIPS, discovering, mineOf, settlersOut, shipsAt } from "../src/games/glass/explore.js";
import { GOODS } from "./glasscities.js";
import { NAMES } from "./table.js";

const costOf = (c) => c.flatMap((n, k) => (n ? [`${n} ${GOODS[k]}`] : [])).join(", ");
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The moves that stand on a corner, on an edge (an xmove stands on the edge it goes to), and the prices our builds have. */
export const EX_CORNER = ["xharbour", "xland", "xsettler"];
export const EX_EDGE = ["xship", "xmove"];
export const EX_PRICE = { xharbour: HARBOUR, xship: PRICE.ship, xsettler: PRICE.settlement };
/** The build row's extra entries: [name, what it is]. */
export const EX_BUILDS = { xharbour: ["Harbour village", "2 points, on a coastal village"], xship: ["Ship", "on a sea edge by your harbour village"], xsettler: ["Settler", "in a harbour basin or on a ship"] };
/** Which row of the panel a move belongs to, and the row's name. */
export const EX_KIND = { xsail: "xsail", xmove: "xmove", xwool: "xmove", xstop: "xmove", xload: "xport", xunload: "xport", xland: "xport", xgold: "xgold", xbuy: "xgold", xharbour: "xharbour", xship: "xship", xsettler: "xsettler" };
export const EX_KINDS = { xsail: "Sail", xmove: "Move a ship", xport: "Load and land", xgold: "Gold", xharbour: "Harbour village", xship: "Ship", xsettler: "Settler" };

/** A move's place on the board: an edge for ships, else a corner; null for a move that has none. */
export const exEdge = (m) => (m.do === "xmove" ? m.to : m.do === "xship" ? m.at : undefined);
export const exSpot = (m) => (m.do === "xmove" || m.at !== undefined);

/** How many of a piece a seat has left, for the cost card. */
export function exLeft(p, s, k, left) {
  return k === "xharbour" ? left.city : k === "xship" ? SHIPS - mineOf(p, s).length : k === "xsettler" ? SETTLERS - settlersOut(p, s) : undefined;
}
/** Why a build is not on offer, when there is no better reason. */
export const EX_WHY = { xharbour: "no village on the coast to raise", xship: "no free sea edge by a harbour village", xsettler: "no empty basin or hold by a harbour village" };

/** The words for an exploring move, or undefined for the Traditional ones. n: the table's namers. */
export function exploreLabel(p, m, n) {
  const x = p.ex, ship = x.ships.find((sh) => sh.id === m.ship);
  switch (m.do) {
    case "swap": return `Give 3 ${GOODS[m.give]} for 1 ${GOODS[m.get]}`;
    case "xsail": return "Sail: move your ships (no building or trading until the turn ends)";
    case "xmove": return `Move the ship ${m.cost === 1 ? "1 edge" : `${m.cost} edges`} to ${n.edgeName(p, m.to)}${discovering(p, m.to) ? ", to turn hidden hexes over" : ""}${ship ? ` (from ${n.edgeName(p, ship.at)})` : ""}`;
    case "xstop": return "Stop the ship here";
    case "xwool": return `Spend a Wool: +${BOOST} movement${ship ? ` for the ship at ${n.edgeName(p, ship.at)}` : ""}`;
    case "xload": return `Load the settler from the basin onto the ship at ${ship ? n.edgeName(p, ship.at) : "the harbour"}`;
    case "xunload": return `Put the settler back in the harbour basin from the ship at ${ship ? n.edgeName(p, ship.at) : "the harbour"}`;
    case "xland": return `Land the settler: a village at ${n.cornerName(p, m.at)}`;
    case "xsettler": return `Make a settler (${costOf(PRICE.settlement)}), ${m.ship !== undefined ? "aboard a ship in the harbour" : `in the basin at ${n.cornerName(p, m.at)}`}`;
    case "xharbour": return `Build a harbour village at ${n.cornerName(p, m.at)} (${costOf(HARBOUR)})`;
    case "xship": return `Build a ship at ${n.edgeName(p, m.at)} (${costOf(PRICE.ship)})${m.off !== undefined ? `, taking back the ship at ${n.edgeName(p, x.ships.find((sh) => sh.id === m.off)?.at ?? m.at)}` : ""}`;
    case "xgold": return `Give the bank 3 ${GOODS[m.give]} for 1 gold`;
    case "xbuy": return `Buy 1 ${GOODS[m.good]} for ${GOLD_COST} gold`;
    default: return undefined;
  }
}

/** The log's words for an exploring event, or undefined for the Traditional ones. */
export function exploreLine(e, p, viewer, n) {
  const who = NAMES[e.seat];
  switch (e.kind) {
    case "roll": return `${who} rolls ${e.dice[0]} and ${e.dice[1]}: ${e.n}${e.raid ? `: hands of more than ${p.rule.hand} lose half` : ""}.`;
    case "comfort": return `${who} gets nothing from the roll, and takes ${e.gold} gold.`;
    case "discover":
      if (e.good === NONE) return `${who} turns over ${n.hexName(p, e.at)}: sea, and takes ${e.gold} gold.`;
      return `${who} turns over ${n.hexName(p, e.at)}: ${GOODS[e.good]} ${e.num}${e.got === NONE ? "; the bank has none to give" : `, and takes 1 ${GOODS[e.got]}`}.`;
    case "harbour": return `${who} makes ${n.cornerName(p, e.at)} a harbour village.`;
    case "ship": return `${who} builds a ship at ${n.edgeName(p, e.at)}${e.off !== undefined ? ", taking another back (and any settler on it is lost)" : ""}.`;
    case "settler": return `${who} makes a settler${e.ship !== undefined ? " aboard a ship" : ` in the basin at ${n.cornerName(p, e.at)}`}.`;
    case "buy": return `${who} buys 1 ${GOODS[e.good]} for ${GOLD_COST} gold.`;
    case "sailing": return `${who} sails.`;
    case "sail": return `${who} moves a ship ${plural(e.cost, "edge")}, from ${n.edgeName(p, e.from)} to ${n.edgeName(p, e.at)}.`;
    case "wool": return `${who} spends a Wool: a ship gets +${BOOST} movement.`;
    case "stop": return `${who} stops a ship.`;
    case "load": return `${who} loads a settler onto a ship at ${n.cornerName(p, e.at)}.`;
    case "unload": return `${who} puts a settler back in the basin at ${n.cornerName(p, e.at)}.`;
    case "land": return `${who} lands a settler: a village at ${n.cornerName(p, e.at)}.`;
    case "swap": return e.get === NONE ? `${who} gives the bank ${e.n} ${GOODS[e.give]} for 1 gold.` : undefined;
    default: return undefined;
  }
}

/** The info row's part: gold, ships, settlers and what is still hidden. */
export function exploreInfo(p, s) {
  const x = p.ex, out = [];
  if (s >= 0 && s < p.seats) {
    out.push(`Gold ${x.gold[s]} (${x.gold.flatMap((g, o) => (o === s ? [] : [`${NAMES[o]} ${g}`])).join(", ")})`);
    out.push(`Ships ${mineOf(p, s).length} of ${SHIPS}; settlers ${settlersOut(p, s)} of ${SETTLERS}`);
    if (p.active === s && p.phase !== "build") out.push(`Gold buys left this turn: ${BUYS - x.bought}`);
  }
  out.push(`Hidden hexes: ${x.hide.reduce((t, h) => t + h, 0)}`);
  return out;
}

/** The status line for the sail step, or undefined. */
export function exploreStatus(p, who) {
  if (p.phase === "sail") return `${who}: sail. Each ship moves up to ${MOVE} edges (a Wool adds ${BOOST}), then stops. A ship that reaches a hidden hex turns it over and stops. Settlers may be loaded and landed.`;
  if (p.phase === "build") return `${NAMES[p.seat]}: the building step. Build, then pass.`;
  return undefined;
}

/** Pieces for the board: hidden hexes face down, ships (a mark on one with a settler aboard), settlers waiting in their basins. at: the unit circle's point k. */
export function explorePieces(q, sh, at, rgb) {
  const out = [], x = q.ex, seaHex = (list) => list.find((i) => !q.land[i] && !x.hide[i]) ?? list[0];
  x.hide.forEach((h, i) => { if (h) out.push({ kind: "token", at: i, n: "?", pips: 0, hot: false, lit: false }); });
  const lane = new Map(), count = shipsAt(q);
  for (const ship of x.ships) {
    const [i, j] = sh.edges[ship.at].at, a = at(j), b = at(j + 1), k = lane.get(ship.at) ?? 0, off = count.get(ship.at) > 1 ? (k ? -0.14 : 0.14) : 0; // two to an edge lie side by side
    lane.set(ship.at, k + 1);
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, px = (-dy / l) * off, py = (dx / l) * off, shift = (v) => [v[0] + px, v[1] + py];
    out.push({ kind: "edge", ship: true, at: i, a: shift(a), b: shift(b), rgb: rgb[ship.owner], seat: ship.owner });
    if (ship.cargo) { // a settler aboard: a small figure over the middle of the hull, in the seat's colour
      const h = seaHex(sh.edges[ship.at].hexes), jj = sh.hexEdges[h].indexOf(ship.at), c = at(jj), d = at(jj + 1);
      out.push({ kind: "unit", at: h, dx: (c[0] + d[0]) / 2, dy: (c[1] + d[1]) / 2, rank: 1, ready: false, seat: ship.owner, rgb: rgb[ship.owner] });
    }
  }
  q.built.forEach((s, c) => { // a settler waiting in a harbour village's basin: a figure beside it, toward the sea
    if (s === NONE || !x.basin[c]) return;
    const h = seaHex(sh.corners[c].hexes), k = sh.hexCorners[h].indexOf(c), [dx, dy] = at(k);
    out.push({ kind: "unit", at: h, dx: dx * 0.72, dy: dy * 0.72, rank: 1, ready: false, seat: s, rgb: rgb[s] });
  });
  return out;
}

/** The rules card's part for the add-on. */
export function exploreRules(p) {
  const x = p.ex, big = p.seats > 4, area = x.area.reduce((t, a) => t + (a === 1 ? 1 : 0), 0), sea = Math.round(area / 4), land = area - sea;
  return [
    `Exploring, "Landfall" (an add-on of Traditional): the first to ${p.rule.goal} points wins, on their own turn. A village is worth 1, a harbour village 2. There are no Progress cards, no Longest Road, no Largest Army and no bandit; the seafaring and cities add-ons and the traders' scenarios are ignored.`,
    `The board: a start island of ${big ? 15 : 10} land hexes between two strips of sea, and beyond them two hidden areas of ${area} hexes each (${land} land, ${sea} sea; the north one rich in Timber, the south one in Grain). Hidden hexes lie face down, marked with a question mark, until a ship reaches one.`,
    `Start: each player has a harbour village on the coast, a village and a road inland (you start with one good for each hex beside the village), a ship beside the harbour village, and a settler aboard it. You start with ${x.gold[0] ?? 2} gold.`,
    `Harbour villages score 2 and yield like a village (one good a hex). Each keeps a basin for one settler. Build one by raising a coastal village: ${costOf(HARBOUR)}. Roads and villages cannot stand beside a hidden hex.`,
    `Ships (${costOf(PRICE.ship)}, at most ${SHIPS} a player) lie on sea edges, up to two to an edge, and are built beside a harbour village. With all ${SHIPS} out, a new one takes an old one back, and loses its settler. A settler (${costOf(PRICE.settlement)}, at most ${SETTLERS}) is made in an empty basin or on a ship beside your harbour village.`,
    `Sailing, once a turn after the roll: each ship moves up to ${MOVE} edges along the sea (each ship may take a Wool once a turn for +${BOOST}), but may not stop on a full edge. Once you start sailing, you may not build or trade; only load, unload and land. A ship that stops beside a hidden hex turns it over and stops: land gives its player 1 of its good, taken from the area's hidden stack and given a number; sea gives 2 gold.`,
    "Settlers: a settler in a basin may be loaded onto a ship beside its harbour village, and back. A ship with a settler beside a free corner of land (with no hidden hex round it, and room for a village) may land it: a free village there; the ship and settler go back to the supply. This is how you settle a new area, as roads cannot cross the sea.",
    `Gold: you get 1 for a roll (other than 7) that gives you nothing, 2 for a sea hex turned over, and 1 for 3 of one good given to the bank. ${GOLD_COST} gold buys 1 good of your choice, ${BUYS} times a turn, before sailing.`,
    "Trade with the bank is 3 of one good for 1 of another (no harbours), and with players as in Traditional.",
    `A 7: nothing yields; anyone holding more than ${p.rule.hand} goods loses half, rounded down. Nobody moves a bandit.`,
    "Ours: the board (the start island, and the two hidden areas, are our own shapes, with our own island of goods and numbers), the start places (the original's are fixed for each colour; ours are spread round the island's coast and dealt to the players at random), and the make-up of the hidden stacks (their goods, numbers and sea hexes are our own choice).",
  ];
}
