// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty on the table, Traditional's exploring add-on (option explore, scenarios "landfall" and "lairs"; src/games/glass/explore.js): the words
// for its moves and events, the pieces it draws (hidden hexes, ships, settlers) and its part of the rules card. site/glasscorner.js asks here
// only when a position says `ex`; it hands over its own namers (hexes, corners, edges) so nothing here imports it back.
import { GOLD, NONE, PRICE } from "../src/games/glass/corner.js";
import { BOOST, BUYS, CREW, CREWS, GOLD_COST, HARBOUR, HOLD, LAIR_CREWS, MOVE, REWARD, SCEN, SETTLERS, SHIPS, TRACKS, crewsOn, crewsOut, discovering, mineOf, settlersOut, shipsAt, trackPoints } from "../src/games/glass/explore.js";
import { GOODS } from "./glasscities.js";
import { NAMES } from "./table.js";

const costOf = (c) => c.flatMap((n, k) => (n ? [`${n} ${GOODS[k]}`] : [])).join(", ");
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The moves that stand on a corner, on an edge (an xmove stands on the edge it goes to), and the prices our builds have. */
export const EX_CORNER = ["xharbour", "xland", "xsettler", "xhome", "xcamp"];
export const EX_EDGE = ["xship", "xmove", "xdock"];
export const EX_PRICE = { xharbour: HARBOUR, xship: PRICE.ship, xsettler: PRICE.settlement, xcrew: CREW };
/** Whether the scenario has crews, raider ships and lairs (its build row gets the crew). */
export const exCrews = (p) => Boolean(SCEN[p.ex.name]?.crews);
/** The build row's extra entries: [name, what it is]. */
export const EX_BUILDS = { xharbour: ["Harbour village", "2 points, on a coastal village"], xship: ["Ship", "on a sea edge by your harbour village"], xsettler: ["Settler", "in a harbour basin or on a ship"], xcrew: ["Crew", "two to a basin or a hold; three take a lair"] };
/** Which row of the panel a move belongs to, and the row's name. */
export const EX_KIND = { xsail: "xsail", xmove: "xmove", xwool: "xmove", xstop: "xmove", xload: "xport", xunload: "xport", xland: "xport", xgold: "xgold", xbuy: "xgold", xharbour: "xharbour", xship: "xship", xsettler: "xsettler", xcrew: "xcrew", xcload: "xport", xcunload: "xport", xtrans: "xport", xlair: "xport", xtake: "xport", xchase: "xmove", xhome: "xhome", xcamp: "xcamp", xdock: "xdock", xraid: "xraid" };
export const EX_KINDS = { xsail: "Sail", xmove: "Move a ship", xport: "Load and land", xgold: "Gold", xharbour: "Harbour village", xship: "Ship", xsettler: "Settler", xcrew: "Crew", xhome: "Harbour village", xcamp: "Village", xdock: "Ship", xraid: "Raider ship" };

/** A move's place on the board: an edge for ships, else a corner; null for a move that has none. */
export const exEdge = (m) => (m.do === "xmove" ? m.to : m.do === "xship" || m.do === "xdock" ? m.at : undefined);
export const exSpot = (m) => (m.do === "xmove" || m.at !== undefined);

/** How many of a piece a seat has left, for the cost card. */
export function exLeft(p, s, k, left) {
  return k === "xharbour" ? left.city : k === "xship" ? SHIPS - mineOf(p, s).length : k === "xsettler" ? SETTLERS - settlersOut(p, s) : k === "xcrew" ? CREWS - crewsOut(p, s) : undefined;
}
/** Why a build is not on offer, when there is no better reason. */
export const EX_WHY = { xharbour: "no village on the coast to raise", xship: "no free sea edge by a harbour village", xsettler: "no empty basin or hold by a harbour village", xcrew: "no basin or hold by a harbour village with room (and no settler in it)" };

/** The words for an exploring move, or undefined for the Traditional ones. n: the table's namers. */
export function exploreLabel(p, m, n) {
  const x = p.ex, ship = x.ships.find((sh) => sh.id === m.ship);
  switch (m.do) {
    case "swap": return `Give 3 ${GOODS[m.give]} for 1 ${GOODS[m.get]}`;
    case "xsail": return "Sail: move your ships (no building or trading until the turn ends)";
    case "xmove": return `Move the ship ${m.cost === 1 ? "1 edge" : `${m.cost} edges`} to ${n.edgeName(p, m.to)}${discovering(p, m.to) ? ", to turn hidden hexes over" : ""}${ship ? ` (from ${n.edgeName(p, ship.at)})` : ""}${m.toll ? ", paying 1 gold in tribute to the raider ship" : ""}`;
    case "xhome": return `Your harbour village at ${n.cornerName(p, m.at)}, free${p.ex.marked.includes(m.at) ? " (a marked coast place)" : ""}`;
    case "xcamp": return `${p.ex.open.steps[p.ex.open.k].owner >= p.seats ? "A neutral village" : "Your village"} at ${n.cornerName(p, m.at)}, free`;
    case "xdock": return `Your settler ship at ${n.edgeName(p, m.at)}, free`;
    case "xcrew": return `Make a crew (${costOf(CREW)}), ${m.ship !== undefined ? "aboard a ship in the harbour" : `in the basin at ${n.cornerName(p, m.at)}`}`;
    case "xcload": return `Load a crew from the basin at ${n.cornerName(p, m.at)} onto the ship at ${ship ? n.edgeName(p, ship.at) : "the harbour"}`;
    case "xcunload": return `Put a crew from the ship at ${ship ? n.edgeName(p, ship.at) : "the harbour"} into the basin at ${n.cornerName(p, m.at)}`;
    case "xtrans": return `Transship at ${n.cornerName(p, m.at)}: the ship's load and the basin's change places`;
    case "xlair": return `Put a crew on the lair at ${n.hexName(p, m.at)} (${crewsOn(p, m.at)} of ${LAIR_CREWS} there)`;
    case "xtake": return `Take your crew back from the captured lair at ${n.hexName(p, m.at)}`;
    case "xchase": return `Chase off the raider ship with the ship at ${ship ? n.edgeName(p, ship.at) : "the coast"} (a die of 6 does it)`;
    case "xraid": return `Raider ship to ${n.hexName(p, m.at)}${m.from === undefined ? "" : `, take from ${NAMES[m.from]}`}`;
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
    case "harvest": return e.fields ? `${e.fields.flatMap((g, o) => (g ? [`${NAMES[o]} ${g}`] : [])).join(", ")} gold from gold fields.` : undefined;
    case "comfort": return `${who} gets nothing from the roll, and takes ${e.gold} gold.`;
    case "discover":
      if (e.good === NONE) return `${who} turns over ${n.hexName(p, e.at)}: sea, and takes ${e.gold} gold.`;
      if (e.good === GOLD) return `${who} turns over ${n.hexName(p, e.at)}: a gold field (${e.num}) with a lair on it, and takes ${e.gold} gold.`;
      return `${who} turns over ${n.hexName(p, e.at)}: ${GOODS[e.good]} ${e.num}${e.got === NONE ? "; the bank has none to give" : `, and takes 1 ${GOODS[e.got]}`}.`;
    case "harbour": return e.free ? `${NAMES[e.seat]} places a harbour village at ${n.cornerName(p, e.at)}.` : `${who} makes ${n.cornerName(p, e.at)} a harbour village.`;
    case "settlement": return e.free ? `${NAMES[e.seat]} places a village at ${n.cornerName(p, e.at)}.` : undefined;
    case "road": return e.free ? `${NAMES[e.seat]} lays a road at ${n.edgeName(p, e.at)}.` : undefined;
    case "crew": return `${who} makes a crew${e.ship !== undefined ? " aboard a ship" : ` in the basin at ${n.cornerName(p, e.at)}`}.`;
    case "cload": return `${who} loads a crew onto a ship at ${n.cornerName(p, e.at)}.`;
    case "cunload": return `${who} puts a crew into the basin at ${n.cornerName(p, e.at)}.`;
    case "trans": return `${who} transships at ${n.cornerName(p, e.at)}.`;
    case "lair": return `${who} puts a crew on the lair at ${n.hexName(p, e.at)} (${e.crews} of ${LAIR_CREWS}).`;
    case "fetch": return `${who} takes a crew back from ${n.hexName(p, e.at)}.`;
    case "chase": return `${who} rolls ${e.die} to chase off the raider ship: ${e.off ? "it is gone, and goes down again" : "it stays"}.`;
    case "raid": return `${who} puts the raider ship on ${n.hexName(p, e.at)}${e.from === undefined ? "" : e.got !== undefined ? `, and takes 1 ${GOODS[e.got]} from ${NAMES[e.from]}` : e.gold ? `, and takes 1 gold from ${NAMES[e.from]}` : `: ${NAMES[e.from]} has nothing to take`}.`;
    case "track": return `${who} goes to space ${e.at} of the ${TRACKS[e.track].name} track${e.card === e.seat ? ", and holds its card" : ""}.`;
    case "capture": return `The lair at ${n.hexName(p, e.at)} is taken: ${e.seats.map((o) => NAMES[o]).join(", ")} get ${REWARD} gold each; ${NAMES[e.hero]} is the hero${e.rolls.length ? ` (${e.rolls.map((r) => `${NAMES[r.seat]} ${r.die}`).join(", ")})` : ""}.`;
    case "ship": if (e.free) return `${NAMES[e.seat]} puts a settler ship at ${n.edgeName(p, e.at)}.`; return `${who} builds a ship at ${n.edgeName(p, e.at)}${e.off !== undefined ? ", taking another back (and any settler on it is lost)" : ""}.`;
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
  if (exCrews(p) && s >= 0 && s < p.seats) out.push(`Crews ${crewsOut(p, s)} of ${CREWS}`);
  for (const [key, t] of Object.entries(x.track)) { // the mission track: each seat's space, its points, and the card
    out.push(`${TRACKS[key].name} track: ${t.at.map((at, o) => `${NAMES[o]} ${at ? `space ${at} (${trackPoints(p, key, o)})` : "start"}`).join(", ")}${t.card === NONE ? "" : `; the 1-point card: ${NAMES[t.card]}`}`);
  }
  if (x.raider) out.push(`${NAMES[x.raider.owner]}'s raider ship stands on a sea hex`);
  return out;
}

/** The status line for the sail step, or undefined. */
export function exploreStatus(p, who) {
  if (p.phase === "sail") return `${who}: sail. Each ship moves up to ${MOVE} edges (a Wool adds ${BOOST}), then stops. A ship that reaches a hidden hex turns it over and stops. Settlers may be loaded and landed.`;
  if (p.phase === "open") { const st = p.ex.open.steps[p.ex.open.k], who2 = st.owner >= p.seats ? `${NAMES[st.seat]} for a neutral colour` : NAMES[st.seat]; return `${who2}: ${{ home: "place a harbour village on a marked coast place", camp: "place a village", road: "lay a road from your village", dock: "put your settler ship beside your harbour village" }[st.kind]} (the free setup round).`; }
  if (p.phase === "raid") return `${NAMES[p.seat]}: put the raider ship on a sea hex (not on the board's frame, not beside the start island), and take 1 good at random, or 1 gold, from a player with a ship on its routes.`;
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
  x.lair?.forEach((l, i) => { // a lair stands on its gold field until three crews take it; the crews on it (and left on it afterward) beside
    if (!l) return;
    if (!l.done) out.push({ kind: "gate", at: i });
    l.crews.forEach((n, o) => { for (let k = 0; k < n; k++) { const [dx, dy] = at(2 * k + (o % 2)); out.push({ kind: "unit", at: i, dx: dx * 0.6, dy: dy * 0.6, rank: 2, ready: false, seat: o, rgb: rgb[o] }); } });
  });
  if (x.raider) out.push({ kind: "pirate", at: x.raider.at }); // the raider ship
  for (const ship of x.ships) if (ship.crew) { // crews aboard: one figure each over the hull
    const h = seaHex(sh.edges[ship.at].hexes), jj = sh.hexEdges[h].indexOf(ship.at), c = at(jj), d = at(jj + 1);
    for (let k = 0; k < ship.crew; k++) out.push({ kind: "unit", at: h, dx: (c[0] + d[0]) / 2 + (k ? 0.12 : -0.12), dy: (c[1] + d[1]) / 2, rank: 2, ready: false, seat: ship.owner, rgb: rgb[ship.owner] });
  }
  x.cbasin?.forEach((n, c) => { // crews waiting in a harbour village's basin
    if (!n || q.built[c] === NONE) return;
    const h = seaHex(sh.corners[c].hexes), k = sh.hexCorners[h].indexOf(c), [dx, dy] = at(k);
    for (let j = 0; j < n; j++) out.push({ kind: "unit", at: h, dx: dx * (0.72 - 0.14 * j), dy: dy * (0.72 - 0.14 * j), rank: 2, ready: false, seat: q.built[c], rgb: rgb[q.built[c]] });
  });
  q.built.forEach((s, c) => { // a settler waiting in a harbour village's basin: a figure beside it, toward the sea
    if (s === NONE || !x.basin[c]) return;
    const h = seaHex(sh.corners[c].hexes), k = sh.hexCorners[h].indexOf(c), [dx, dy] = at(k);
    out.push({ kind: "unit", at: h, dx: dx * 0.72, dy: dy * 0.72, rank: 1, ready: false, seat: s, rgb: rgb[s] });
  });
  return out;
}

/** The rules card's part for the add-on. */
export function exploreRules(p) {
  const x = p.ex, big = p.seats > 4, lairs = exCrews(p), area = x.area.reduce((t, a) => t + (a === 1 ? 1 : 0), 0), sea = lairs ? (big ? 3 : 2) : Math.round(area / 4), gold = lairs ? (big ? 4 : 3) : 0, land = area - sea - gold;
  const out = [
    `Exploring, "${lairs ? "Lairs" : "Landfall"}" (an add-on of Traditional): the first to ${p.rule.goal} points wins, on their own turn. A village is worth 1, a harbour village 2${lairs ? ", and the mission track adds its points" : ""}. There are no Progress cards, no Longest Road, no Largest Army and no bandit; the seafaring and cities add-ons and the traders' scenarios are ignored.`,
    `The board: a start island of ${lairs ? (big ? 21 : 18) : big ? 15 : 10} land hexes between two strips of sea, and beyond them two hidden areas of ${area} hexes each (${land} land, ${sea} sea${lairs ? `, ${gold} gold fields with lairs` : ""}; ${lairs ? "the north one rich in Stone, Clay and Timber, the south one in Grain, Timber and Wool" : "the north one rich in Timber, the south one in Grain"}). Hidden hexes lie face down, marked with a question mark, until a ship reaches one.`,
    lairs
      ? `Start, a free round: in turn order each player puts a harbour village on a marked coast place (a coast corner of the island on a strait's side); then in the reverse order a village anywhere on land (you take one good for each hex beside it); then in turn order each player lays a road from the village and puts a settler ship beside the harbour village, with a settler aboard. At two players, two neutral colours add a harbour village and a village each, placed by the players in turn. You start with 2 gold.`
      : `Start: each player has a harbour village on the coast, a village and a road inland (you start with one good for each hex beside the village), a ship beside the harbour village, and a settler aboard it. You start with ${x.gold[0] ?? 2} gold.`,
    `Harbour villages score 2 and yield like a village (one good a hex). Each keeps a basin for one settler${lairs ? " or up to two crews" : ""}. Build one by raising a coastal village: ${costOf(HARBOUR)}. Roads and villages cannot stand beside a hidden hex${lairs ? " or a lair" : ""}.`,
    `Ships (${costOf(PRICE.ship)}, at most ${SHIPS} a player) lie on sea edges, up to two to an edge, and are built beside a harbour village. With all ${SHIPS} out, a new one takes an old one back, and loses what it carries. A settler (${costOf(PRICE.settlement)}, at most ${SETTLERS}) is made in an empty basin or on a ship beside your harbour village.`,
    `Sailing, once a turn after the roll: each ship moves up to ${MOVE} edges along the sea (each ship may take a Wool once a turn for +${BOOST}), but may not stop on a full edge. Once you start sailing, you may not build or trade; only load, unload and land. A ship that stops beside a hidden hex turns it over and stops: land gives its player 1 of its good, taken from the area's hidden stack and given a number; sea gives 2 gold${lairs ? "; a gold field gives 2 gold and a lair stands on it" : ""}.`,
    "Settlers: a settler in a basin may be loaded onto a ship beside its harbour village, and back. A ship with a settler beside a free corner of land (with no hidden hex round it, and room for a village) may land it: a free village there; the ship and settler go back to the supply. This is how you settle a new area, as roads cannot cross the sea.",
    `Gold: you get 1 for a roll (other than 7) that gives you nothing, 2 for a sea hex turned over, and 1 for 3 of one good given to the bank. ${GOLD_COST} gold buys 1 good of your choice, ${BUYS} times a turn, before sailing.`,
    "Trade with the bank is 3 of one good for 1 of another (no harbours), and with players as in Traditional.",
  ];
  if (!lairs) {
    out.push(`A 7: nothing yields; anyone holding more than ${p.rule.hand} goods loses half, rounded down. Nobody moves a bandit.`);
    out.push("Ours: the board (the start island, and the two hidden areas, are our own shapes, with our own island of goods and numbers), the start places (the original's are fixed for each colour; ours are spread round the island's coast and dealt to the players at random), and the make-up of the hidden stacks (their goods, numbers and sea hexes are our own choice).");
    return out;
  }
  out.push(
    `Crews (${costOf(CREW)}, at most ${CREWS} a player): made in a basin or a hold beside your harbour village, up to ${HOLD} to a basin or hold, and never with a settler in it. A crew goes aboard one at a time and back, and transshipping swaps what a ship holds with what the basin beside it holds. A ship with a crew beside a lair puts it on the lair while sailing.`,
    `A 7: anyone holding more than ${p.rule.hand} goods loses half, rounded down; then the roller puts the raider ship on a sea hex turned face up, not on the board's frame and not beside the start island (a raider ship already there goes back to its owner, and your own cannot stay where it was). If a rival has a ship on that hex's routes, take 1 good from them at random, or 1 gold if they hold no goods.`,
    "Tribute: a ship that moves onto, along or off the routes of a hex with a rival's raider ship pays 1 gold, once for that ship that turn (with no gold it cannot).",
    "Chasing off: while sailing, a ship beside a rival's raider ship that has not moved this turn may roll a die, once: a 6 sends the raider ship away, and you put it down again as for a 7. The ship may still move after.",
    `Lairs: a lair stands on each gold field until captured; nothing may be built beside it. When three crews (anyone's) are on a lair as a turn ends, it falls: each player with crews there gets ${REWARD} gold and moves one space on the lairs track; the crews roll a die each, plus the crews they have there, for the hero, who moves one more space and loses one crew to the supply. The rest stay on the hex until their owners fetch them with a ship. A captured gold field gives each village or harbour village on it ${REWARD} gold when its number rolls.`,
    `The lairs track: ${TRACKS.lairs.steps.length} spaces after the start, worth ${TRACKS.lairs.steps.join(", ")} points to the marker on them (a marker stays on the last space). The farthest marker holds a 1-point card; a tie goes to the first to arrive.`,
    "Ours: the board (the start island, the strait and the two hidden areas, their goods, numbers, sea hexes and gold fields are our own shapes and our own choice, with about the same count of hexes as the original), the marked coast places, and where the lairs lie (dealt face down with the area's other hexes).",
    "Where the original is unclear we read it the common way. Unsure: the neutral colours' pieces are placed after the harbour villages and before the villages, a neutral village has no road; with no marked place left a harbour village may go on any coast corner; a gold field takes its number from its area's stack (the original prints it on the lair); the finder of a lair gets 2 gold; gold from a gold field counts as getting something from the roll; a crew goes on a lair only while sailing, and nothing replaces a load already in a basin or hold; ties in the hero roll go to the seat with more crews there, then roll again; the farthest marker keeps the card on a tie in space by arriving first.",
  );
  return out;
}
