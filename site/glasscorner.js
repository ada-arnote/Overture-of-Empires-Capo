// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty on the table, Traditional (rules version 10; 9 added free trading, 8 was ruling 175): the board of corners and edges, its move
// panel, its log and its rules card. site/glass.js hands a position here whenever it says `corner`; Capo, Custom and every game
// made under rules 7 or earlier stay with glass.js. Plain words throughout: Timber, Clay, Wool, Grain and Stone; roads, villages
// and towns; the bandit, Progress cards, Knights, Longest Road and Largest Army. An offer or a counter is made here whole, then
// played as the rules record it (a good more or less a step, then the offer). Games kept from version 8 still show here: their
// offers name one good each way, and this file reads both kinds; version 9's limits (10 offers, 9 of a good, one counter) show too.
import { ANY, DESERT, GOLD, HOT, LAYOUTS, LIMITS, NONE, PIECES, PRICE, WARES, WAYS, cornerRate, longestOf, piecesLeft, shapeFor, shownPoints, sideOf } from "../src/games/glass/corner.js";
import { boardOf } from "../src/games/glass/rules.js";
import { PLACES as W_PLACES } from "../src/games/glass/wagons.js";
// ruling 200: the cities add-on's words and marks
import { CITY_KINDS, CORNER_MOVES, EDGE_MOVES, GOODS, WARE_RGB, cityInfo, cityLabel, cityLine, cityPieces, cityRules, todoText } from "./glasscities.js";
import { SEA_MAPS } from "../src/games/glass/sea.js";
import { settlersOut } from "../src/games/glass/explore.js";
import { EX_BUILDS, EX_CORNER, EX_EDGE, EX_KIND, EX_KINDS, EX_PRICE, EX_WHY, exCrews, exEdge, exLeft, exSpot, exploreInfo, exploreLabel, exploreLine, explorePieces, exploreRules, exploreStatus } from "./glassexplore.js";
import { TRADE_KINDS, eventText, tradeInfo, tradeLabel, tradeLine, tradeRules } from "./glasstraders.js";
import { $, NAMES, RGB, el, radio, toast } from "./table.js";
import { skinned } from "./words.js";
import { hexBoard } from "./hexboard.js";
import { hexPicture } from "../src/map/hexes.js";
// p122: the roll as 3D dice on the table (site/glassview.js)
import { diceShore, rollDice } from "./glassview.js";

/** Our names for the Progress cards. */
export const CARD = { knight: "Knight", roads: "Free roads", plenty: "Harvest", monopoly: "Market", point: "Point card", second: "Second haul" };
const CARD_SAYS = { knight: "move the bandit and take a good; counts toward Largest Army", roads: "two free roads", plenty: "any two goods from the bank", monopoly: "name a good: every other player gives you all of theirs", point: "1 point, kept hidden until it wins", second: "the wagon moves again, a full move (the wagons scenario)" };
const KINDS = { roll: "Roll", road: "Road", settlement: "Village", city: "Town", card: "Progress card", use: "Play a card", trade: "Trade", answer: "Answer the offer", discard: "Lose half", ship: "Ship", sail: "Move a ship", gold: "Gold field", pirate: "Pirate", robber: "Bandit" };
const BUILDS_BASE = { road: ["Road", "on an edge"], settlement: ["Village", "1 point, on a corner"], city: ["Town", "2 points, on a village"], card: ["Progress card", "drawn from the deck"], ship: ["Ship", "on an edge by the sea (seafaring)"] };
const BUILDS = { ...BUILDS_BASE, ...EX_BUILDS };
const SEA_WORDS = { outer: "the outer isles", four: "four islands", mist: "into the mist" };
const builds = (p) => p.ex ? ["road", "settlement", "xharbour", "xship", "xsettler", ...(exCrews(p) ? ["xcrew"] : [])] : Object.keys(BUILDS).filter((k) => (k !== "ship" || p.sea) && (k !== "card" || !p.cities)); // the cities add-on has no Progress deck to buy from
const AWARDS = { road: "Longest Road", army: "Largest Army" };
const SEA = [70, 116, 140], WASTEG = [150, 140, 120], GOLDG = [214, 178, 64], MIST = [176, 180, 186];

const costText = (c) => c.flatMap((n, k) => (n ? [`${n} ${GOODS[k]}`] : [])).join(", ");
const priceOf = (k) => EX_PRICE[k] ?? PRICE[k];
const rateOf = (p, s, g) => (p.ex ? 3 : cornerRate(p, s, g)); // exploring: no harbours, 3 for 1 at the bank
const missing = (h, k) => costText(priceOf(k).map((n, g) => Math.max(0, n - h[g])));
const one = (g, n) => WARES.map((_, k) => (k === g ? n : 0));
/** The goods a position counts: five, or eight with the cities add-on's wares. */
const waresOf = (p) => (p.cities ? GOODS : WARES);
/** An offer's goods as [given, asked], each counted good by good, from the side of the one who made it; a version 8 offer names one good each way. */
const bundle = (d) => (Array.isArray(d.give) ? [d.give, d.get] : [one(d.give, d.n), one(d.get, d.k)]);
const deal = (d) => { const [give, get] = bundle(d); return `${costText(give)} for ${costText(get)}`; };
/** An offer's terms from one seat's side, [gives, gets]: the offer counts them from the side of the one who made it. */
const mineOf = (a, s) => { const [give, get] = bundle(a); return s === a.from ? [give, get] : [get, give]; };
const kindOf = (m) => (EX_KIND[m.do] ? EX_KIND[m.do] : m.do === "halt" ? "march" : m.do === "pass" ? "relay" : ["swap", "offer", "put", "less", "clear"].includes(m.do) ? "trade" : ["accept", "refuse", "counter"].includes(m.do) ? "answer" : m.do);
const legal = (T) => (T.ready() ? T.match.legal() : []);
/** A hex's grid code, as glass.js names hexes. */
const hexName = (p, i) => { if (i === NONE) return "the shore, off the island"; const [q, r] = boardOf(p).cells[i], R = boardOf(p).radius; return String.fromCharCode(65 + r + R) + (q + R + 1 + Math.min(0, r)); };
/** A corner by the land hexes it touches, an edge by the hexes beside it. */
const cornerName = (p, c) => shapeFor(p).corners[c].hexes.filter((i) => (!p.sea && !p.ex) || p.land[i]).map((i) => hexName(p, i)).join("/");
const edgeName = (p, e) => { const hx = shapeFor(p).edges[e].hexes; return hx.length > 1 ? hx.map((i) => hexName(p, i)).join("–") : `${hexName(p, hx[0])} shore`; };
const NAMERS = { hexName, cornerName, edgeName };
/** The cities add-on: the second opening piece is a town (its road is placed by it). */
const townFirst = (p) => p.cities && p.phase === "open" && p.opened >= 2 * p.seats;
const pips = (p, i) => (p.land[i] && p.good[i] !== DESERT ? WAYS[p.num[i]] : 0);
/** What a corner yields in 36 rolls, and its goods in words. */
const cornerWorth = (p, c) => shapeFor(p).corners[c].hexes.reduce((n, i) => n + (i === p.robber ? 0 : pips(p, i)), 0);
const cornerGoods = (p, c) => shapeFor(p).corners[c].hexes.filter((i) => p.land[i]).map((i) => (p.good[i] === DESERT ? (p.ex?.spice?.[i] ? "spice field" : p.wg?.hex.includes(i) ? `the ${W_PLACES[p.wg.hex.indexOf(i)]}, a trade hex` : "desert") : p.good[i] === GOLD ? `gold ${p.num[i]}` : `${GOODS[p.good[i]]} ${p.num[i]}`)).join(", ");
const portWords = (k) => (k === ANY ? "port 3:1" : `port 2:1 ${GOODS[k]}`);
/** Where a place sits in hex i, in hex radii from its middle: a corner, or an edge's two ends and its middle. */
const RIVER = [70, 130, 190], CAMEL = [204, 168, 104], WALL = [150, 146, 140], RAIDER = [60, 40, 40]; // the rivers' water, the caravans' camels
const angle = (k) => (Math.PI / 3) * k - Math.PI / 2, at = (k) => [Math.cos(angle(k)), Math.sin(angle(k))];
function placeIn(p, i, m) {
  const sh = shapeFor(p);
  if (m.do === "settlement" || m.do === "city" || CORNER_MOVES.includes(m.do) || EX_CORNER.includes(m.do)) { const k = sh.hexCorners[i]?.indexOf(m.at); return k >= 0 ? { mid: at(k) } : null; }
  if (["road", "ship", "sail", ...EDGE_MOVES, ...EX_EDGE].includes(m.do)) { const j = sh.hexEdges[i]?.indexOf(m.do === "sail" ? m.to : exEdge(m) ?? m.at); if (!(j >= 0)) return null; const a = at(j), b = at(j + 1); return { mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], a, b }; }
  return null;
}
/** The hex a corner or edge is drawn by, and its place there. */
const refOf = (p, m) => { const sh = shapeFor(p), i = (m.do === "sail" ? sh.edges[m.to] : EX_EDGE.includes(m.do) ? sh.edges[exEdge(m)] : ["road", "ship", ...EDGE_MOVES].includes(m.do) ? sh.edges[m.at] : sh.corners[m.at]).at[0]; return [i, placeIn(p, i, m)]; };
/** Seen points: villages, towns and awards; a seat's hidden point cards only to itself, and to everyone once the game is over. */
export const seenPoints = (p, s, viewer = -1) => shownPoints(p, s) + (p.over || s === viewer ? p.vp[s] : 0);

/** The goods each seat gathered, one flight for each, from a hex that paid it beside one of the seat's buildings. */
export function cornerFlights(e, p) {
  const sh = shapeFor(p), out = [];
  e.got.forEach((g, s) => g.forEach((want, good) => {
    if (!want) return;
    const from = e.hexes.filter((i) => p.good[i] === good && sh.hexCorners[i].some((c) => p.built[c] === s));
    if (!from.length) from.push(e.hexes.find((i) => p.good[i] === good) ?? e.hexes[0]);
    for (let k = 0; k < want; k++) out.push({ at: from[k % from.length], s, good });
  }));
  return out.sort((a, b) => e.hexes.indexOf(a.at) - e.hexes.indexOf(b.at) || a.s - b.s);
}

/**
 * The table's Traditional half. ctx: what glass.js shares (tiles(st), marks(st), groundOf, viewer(), the offers book helpers).
 */
export function cornerTable(ctx) {
  let kind = "settlement", where = null, seen = null, lose = [0, 0, 0, 0, 0], spoiling = false;
  /** The offer or counter being made, kept here until it is sent: { at, give, get }, `at` the moment it belongs to. */
  let terms = null;
  const draft = { who: "bank", give: 0, get: 1 }; // the bank swap being chosen; an offer to a player is drafted in the position itself

  function label(p, m) {
    if (p.ex) { const x = exploreLabel(p, m, NAMERS); if (x) return x; }
    if (p.traders) { const t = tradeLabel(p, m, NAMERS); if (t) return t; }
    if (p.cities) { const c = cityLabel(p, m, NAMERS); if (c) return c; }
    if (m.do === "roll") return "Roll the dice";
    if (m.do === "swap") return `Give ${rateOf(p, p.seat, m.give)} ${GOODS[m.give]} for 1 ${GOODS[m.get]}`;
    if (m.do === "offer") return m.give === undefined ? `Offer ${NAMES[m.to]} ${costText(p.draft.give)} for ${costText(p.draft.get)}` : `Offer ${NAMES[m.to]} ${deal(m)}`;
    if (m.do === "accept") { const [give, get] = mineOf(p.ask, p.seat); return `${p.ask.countered ? "Agree" : "Take it"}: give ${costText(give)}, get ${costText(get)}`; }
    if (m.do === "terms") return `${m.last.do === "offer" ? `Offer ${NAMES[m.last.to]}` : "Counter"}: give ${costText(m.want.give)}, get ${costText(m.want.get)}`;
    if (m.do === "counter") return m.get === undefined ? `Counter: give ${costText(p.ask.draft.give)}, get ${costText(p.ask.draft.get)}` : `Counter: give ${m.k} ${GOODS[m.get]}, get ${m.n} ${GOODS[p.ask.give]}`;
    if (m.do === "clear") return "Clear the offer";
    if (m.do === "refuse") return "Turn it down";
    if (m.do === "discard") return `Lose 1 ${GOODS[m.good]}`;
    if (m.do === "discards") return `Lose ${costText(m.picks)}`;
    if (m.do === "card") return `Draw a Progress card for ${costText(PRICE.card)}`;
    if (m.do === "use") return m.card === "plenty" ? `${CARD.plenty}: take ${m.a === m.b ? `2 ${GOODS[m.a]}` : `1 ${GOODS[m.a]} and 1 ${GOODS[m.b]}`}` : m.card === "monopoly" ? `${CARD.monopoly}: every ${GOODS[m.good]} the others hold` : `${CARD[m.card]}: ${CARD_SAYS[m.card]}`;
    if (m.do === "robber") return `Bandit to ${hexName(p, m.at)}${m.from === undefined ? "" : `, take a good from ${NAMES[m.from]}`}`;
    if (m.do === "road" || m.do === "ship") return `${KINDS[m.do]} at ${edgeName(p, m.at)}${m.free ? ", free" : ""}`;
    if (m.do === "sail") return `Move the ship at ${edgeName(p, m.from)} to ${edgeName(p, m.to)}`;
    if (m.do === "gold") return `Take 1 ${GOODS[m.good]} from the gold field`;
    if (m.do === "pirate") return `Pirate to ${hexName(p, m.at)}${m.from === undefined ? "" : `, take a good from ${NAMES[m.from]}`}`;
    if (m.do === "settlement" || m.do === "city") return `${townFirst(p) && m.do === "settlement" ? "Town" : KINDS[m.do]} at ${cornerName(p, m.at)}`;
    return m.do;
  }
  const keyOf = (m) => JSON.stringify(m);
  const noteOf = (p, m) => (m.do === "settlement" || m.do === "xland" ? `${cornerGoods(p, m.at)}: ${cornerWorth(p, m.at)} in 36 rolls${p.port[m.at] !== NONE ? `, ${portWords(p.port[m.at])}` : ""}` : m.do === "city" || m.do === "xharbour" ? `${cornerGoods(p, m.at)}: ${cornerWorth(p, m.at)} more in 36 rolls` : m.do === "robber" ? (p.good[m.at] === DESERT ? "desert" : `${GOODS[p.good[m.at]]} ${p.num[m.at]}`) : undefined);

  /** The move a pointer at `off` in hex i would make: the nearest corner or edge of the kind chosen, or the hex for the gate. */
  function pickAt(T, i, off) {
    const p = T.match.position, all = legal(T);
    if (p.phase === "robber" || p.phase === "raid") { const here = all.filter((m) => m.at === i); return here.length === 1 ? here[0] : here.length ? { several: here } : null; }
    const list = all.filter((m) => ["road", "ship", "sail", "settlement", "city", ...CORNER_MOVES, ...EDGE_MOVES, ...EX_CORNER, ...EX_EDGE].includes(m.do)).map((m) => [m, placeIn(p, i, m)]).filter(([, w]) => w);
    if (!list.length) return null;
    const mine = list.filter(([m]) => kindOf(m) === kind), from = mine.length ? mine : list;
    if (!off) return from.length === 1 ? from[0][0] : { several: from.map(([m]) => m) };
    const d = ([, w]) => Math.hypot(w.mid[0] - off[0], w.mid[1] - off[1]), near = from.reduce((a, b) => (d(b) < d(a) ? b : a));
    return d(near) < 0.55 ? near[0] : null;
  }
  function tap(T, i, off) {
    if (!T.ready()) return undefined;
    const got = pickAt(T, i, off), p = T.match.position;
    if (got && !got.several) return T.play(got);
    if (got?.several) { kind = kindOf(got.several[0]); where = keyOf(got.several[0]); return T.refresh(); }
    return toast(p.phase === "raid" ? "Choose another sea hex for the raider ship." : p.phase === "robber" ? "Choose another hex for the bandit." : "Nothing you can build there now: choose a lit corner or edge.");
  }
  function ghost(T, i, off) {
    if (!T.ready()) return null;
    const p = T.match.position, m = pickAt(T, i, off);
    if (!m || m.several) return null;
    if (m.do === "robber") return { kind: "gate" };
    if (m.do === "pirate" || m.do === "xraid") return { kind: "pirate" };
    if (CORNER_MOVES.includes(m.do) || EDGE_MOVES.includes(m.do) || m.do === "xsettler") return null; // the cities add-on's knights and walls: lit pins only
    const w = placeIn(p, i, m), rgb = RGB[p.seat];
    return ["road", "ship", "sail", "xship", "xmove", "xdock"].includes(m.do) ? { kind: "edge", ship: m.do !== "road", a: w.a, b: w.b, dx: w.mid[0], dy: w.mid[1], rgb, seat: p.seat } : { kind: m.do === "city" || m.do === "xharbour" ? "town" : "depot", dx: w.mid[0], dy: w.mid[1], rgb, seat: p.seat };
  }

  let shore = -1; // p122: where the roll's dice lie, by the near shore
  function pieces(q) {
    const sh = shapeFor(q), out = [];
    q.land.forEach((l, i) => { if (l && q.good[i] !== DESERT && !(q.ba && q.num[i] === 0)) out.push({ kind: "token", at: i, n: q.num[i], pips: pips(q, i), hot: HOT.includes(q.num[i]), lit: q.lit.includes(i) }); });
    for (const [e, k] of q.quays) { // a port flag at the middle of its coastal edge, its rate plate out at sea
      const [i, j] = sh.edges[e].at, a = at(j), b = at(j + 1), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, l = Math.hypot(mx, my);
      out.push({ kind: "port", at: i, toward: [mx / l, my / l], good: k === ANY ? -1 : k, own: k !== ANY, rate: k === ANY ? "3:1" : `2:1 ${GOODS[k].slice(0, 2)}` });
    }
    if (q.rv) for (const r of q.rv.rivers) r.hexes.forEach((h, k) => { // the rivers: water from each river hex's middle to its crossings, under the roads and bridges
      for (const e of [r.sites[k - 1], r.sites[k]]) {
        if (e === undefined) continue;
        const side = sh.hexEdges[h].indexOf(e), a = at(side), b = at(side + 1), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        out.push({ kind: "edge", at: h, a: [-0.2 * m[0], -0.2 * m[1]], b: [1.2 * m[0], 1.2 * m[1]], rgb: RIVER, seat: NONE });
      }
    });
    q.road.forEach((s, e) => { if (s === NONE) return; const [i, j] = sh.edges[e].at; out.push({ kind: "edge", at: i, a: at(j), b: at(j + 1), rgb: RGB[s], seat: s }); });
    if (q.cv) for (const e of q.cv.camels) { // the caravans: a camel, a short sand bar over the middle of its edge (beside any road)
      const [i, j] = sh.edges[e].at, a = at(j), b = at(j + 1), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], k = 0.42;
      out.push({ kind: "edge", at: i, a: [m[0] + (a[0] - m[0]) * k, m[1] + (a[1] - m[1]) * k], b: [m[0] + (b[0] - m[0]) * k, m[1] + (b[1] - m[1]) * k], rgb: CAMEL, seat: NONE });
    }
    if (q.ba) { // the raids: the castle's inner wall, a spoke for each raider, a short bar in its colour for each knight
      for (const h of q.ba.castle) for (let j = 0; j < 6; j++) { const a = at(j), b = at(j + 1); out.push({ kind: "edge", at: h, a: [a[0] * 0.7, a[1] * 0.7], b: [b[0] * 0.7, b[1] * 0.7], rgb: WALL, seat: NONE }); }
      q.ba.coast.forEach((h) => { for (let k = 0; k < q.ba.bar[h]; k++) { const a = at(2 * k); out.push({ kind: "edge", at: h, a: [a[0] * 0.38, a[1] * 0.38], b: [a[0] * 0.75, a[1] * 0.75], rgb: RAIDER, seat: NONE }); } });
      q.ba.knight.forEach((s, e) => { if (s === NONE) return; const [i, j] = sh.edges[e].at, a = at(j), b = at(j + 1), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], k = 0.3;
        out.push({ kind: "edge", at: i, a: [m[0] + (a[0] - m[0]) * k, m[1] + (a[1] - m[1]) * k], b: [m[0] + (b[0] - m[0]) * k, m[1] + (b[1] - m[1]) * k], rgb: RGB[s], seat: s }); });
    }
    if (q.wg) { // the wagons: each trade hex's wall, the spoke to its plaza and its letter, a cross on the path for each barbarian, a piece at the corner for each wagon
      q.wg.hex.forEach((h, k) => {
        for (let j = 0; j < 6; j++) { const a = at(j), b = at(j + 1); out.push({ kind: "edge", at: h, a: [a[0] * 0.7, a[1] * 0.7], b: [b[0] * 0.7, b[1] * 0.7], rgb: WALL, seat: NONE }); }
        const j = sh.hexCorners[h].indexOf(q.wg.plaza[k]); if (j >= 0) out.push({ kind: "edge", at: h, a: [0, 0], b: at(j), rgb: CAMEL, seat: NONE });
        out.push({ kind: "token", at: h, n: W_PLACES[k][0].toUpperCase(), pips: 0, hot: false, lit: false }); // C, Q or G: which place it is (the hex list says it in words)
      });
      q.wg.bar.forEach((e) => { // a barbarian: a dark cross over the path, where a road would lie along it
        const [i, j] = sh.edges[e].at, a = at(j), b = at(j + 1), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], u = [(b[0] - a[0]) * 0.3, (b[1] - a[1]) * 0.3], v = [-u[1], u[0]];
        for (const t of [1, -1]) out.push({ kind: "edge", at: i, a: [m[0] - u[0] - t * v[0], m[1] - u[1] - t * v[1]], b: [m[0] + u[0] + t * v[0], m[1] + u[1] + t * v[1]], rgb: RAIDER, seat: NONE });
      });
      q.wg.at.forEach((c, s) => { if (c === NONE) return; const [i, k] = sh.corners[c].at, [dx, dy] = at(k), f = 0.8 - 0.08 * s; out.push({ kind: "unit", at: i, dx: dx * f, dy: dy * f, rank: 1, ready: false, seat: s, rgb: RGB[s] }); }); // a wagon: a piece in its colour at the corner, set in a little by seat so two never hide each other
    }
    if (q.ex) out.push(...explorePieces(q, sh, at, RGB)); // exploring: hidden hexes, ships, settlers
    if (q.sea) q.ship.forEach((s, e) => { if (s === NONE) return; const [i, j] = sh.edges[e].at; out.push({ kind: "edge", ship: true, at: i, a: at(j), b: at(j + 1), rgb: RGB[s], seat: s }); }); // seafaring
    if (q.sea && q.pirate !== NONE) out.push({ kind: "pirate", at: q.pirate });
    q.built.forEach((s, c) => { if (s === NONE) return; const [i, k] = sh.corners[c].at, [dx, dy] = at(k); out.push({ kind: q.city[c] ? "town" : "depot", at: i, dx, dy, seat: s, rgb: RGB[s], ...(q.ex && q.city[c] ? { harbour: true } : {}) }); });
    if (q.cities) out.push(...cityPieces(q, sh, at, RGB));
    if (q.fish) for (const g of q.fish.grounds) out.push({ kind: "token", at: g.sea, n: g.n, pips: WAYS[g.n], hot: HOT.includes(g.n), lit: false }); // the fishermen's grounds, out at sea
    if (q.robber !== NONE) out.push({ kind: "gate", at: q.robber }); // the fishermen's bandit may be off the island
    out.push(...rollDice(q.roll, shore, RGB[q.seat])); // p122: the roll as 3D dice on its own faces (the tilted looks; Flat and the still picture keep the 2D roll)
    return out;
  }

  function board(T, stage) {
    const p = T.match.position, b = boardOf(p), hid = (i) => p.fog?.[i] || p.ex?.hide[i], sea = b.cells.map((_, i) => !p.land[i] && !hid(i)), none = b.cells.map(() => false), picture = hexPicture(b.cells, none, sea), tiles = ctx.tiles;
    shore = diceShore(b.cells, sea, b.near);
    return hexBoard(T, stage, {
      era: "medieval",
      cells: b.cells, rough: none, sea, picture, terrain: (i) => (sea[i] ? 1 : p.good[i] === DESERT || !p.land[i] || p.good[i] === GOLD ? 6 : [2, 4, 3, 5, 9][p.good[i]]),
      ground: (i, st) => (sea[i] ? ctx.groundOf(st, "glass", "sea", SEA) : !p.land[i] ? MIST : p.good[i] === GOLD ? GOLDG : p.good[i] === DESERT ? (p.fish ? ctx.groundOf(st, "glass", "sea", SEA) : ctx.groundOf(st, "glass", "waste", WASTEG)) : tiles(st)[p.good[i]]),
      owner: () => b.cells.map(() => NONE),
      reading: { goods: (i) => (p.land[i] && p.good[i] !== DESERT && p.good[i] !== GOLD ? p.good[i] : -1), glyphs: (st) => ctx.marks(st) || [0, 1, 2, 3, 6], get colours() { return tiles(); }, get key() { return WARES.map((name, k) => ({ name: skinned(name), rgb: tiles()[k], glyph: (ctx.marks(ctx.worn()) || [0, 1, 2, 3, 6])[k] })); }, bold: true, spots: true },
      pieces: () => pieces(T.match.position),
      tap: (i, off) => tap(T, i, off),
      can: (i, off) => { const m = T.ready() ? pickAt(T, i, off) : null; return !!m; },
      ghost: (i, off) => ghost(T, i, off),
      fit: b.cells.flatMap((_, i) => (p.land[i] || hid(i) || b.near[i].some((m) => p.land[m] || hid(m)) ? [i] : [])),
    });
  }

  /** The cost card's rows for Traditional: each build, what it is worth, what is missing, and pieces left. */
  function costRows(p, me) {
    const left = piecesLeft(p, me), rows = builds(p).map((k) => {
      const short = p.phase === "open" ? "" : missing(p.hands[me], k), row = el("p", undefined, short ? "short" : ""), n = k === "card" ? p.deck.length : p.ex && EX_BUILDS[k] ? exLeft(p, me, k, left) : left[k];
      row.append(el("b", BUILDS[k][0]), `, ${BUILDS[k][1]}: ${costText(priceOf(k))} (${n} left)`, ...(short ? [el("small", `Missing ${short}`)] : []));
      return row;
    });
    const bank = el("p");
    bank.append(el("b", "Bank"), `: ${waresOf(p).map((g, k) => `${rateOf(p, me, k)} ${g}`).join(", ")} for 1`);
    return [...rows, bank];
  }

  async function discardAll(T, picks) {
    const s = T.match.position.seat;
    spoiling = true;
    try {
      for (const [good, n] of picks.entries()) for (let k = 0; k < n; k++) { const p = T.match.position; if (!T.ready() || p.phase !== "discard" || p.seat !== s || !p.hands[s][good]) break; await T.play({ do: "discard", good }); }
    } finally { spoiling = false; lose = [0, 0, 0, 0, 0]; T.refresh(); }
  }
  /** Send an offer or counter made whole here: the draft in the position is brought to `want` a step a move, fewer first, then
   *  more, and then `last` (the offer or the counter) is played. Each step must be a listed move, as links and bots need. */
  async function sendTerms(T, want, last) {
    spoiling = true;
    try {
      for (let n = 0; n < 400; n++) {
        const p = T.match.position, d = (p.phase === "answer" ? p.ask?.draft : p.draft) || { give: want.give.map(() => 0), get: want.get.map(() => 0) };
        let mv = null;
        for (const side of ["give", "get"]) for (let g = 0; g < want[side].length && !mv; g++) if (d[side][g] > want[side][g]) mv = { do: "less", side, good: g };
        for (const side of ["give", "get"]) for (let g = 0; g < want[side].length && !mv; g++) if (d[side][g] < want[side][g]) mv = { do: "put", side, good: g };
        mv ||= last;
        if (!T.ready() || !legal(T).some((x) => keyOf(x) === keyOf(mv))) break;
        await T.play(mv);
        if (mv === last) { terms = null; break; }
      }
    } finally { spoiling = false; T.refresh(); }
  }

  function panel(T) {
    const p = T.match.position, all = legal(T), s = p.seat, h = p.hands[s], tiles = ctx.tiles, kinds = p.phase === "answer" ? ["answer"] : [...new Set(all.filter((m) => m.do !== "end").map(kindOf))];
    if (!kinds.includes(kind)) kind = p.phase === "roll" ? "roll" : kinds.includes("settlement") ? "settlement" : kinds.includes("road") ? "road" : kinds[0] || "trade";
    const roll = p.roll ? ` Rolled ${p.roll[0]} and ${p.roll[1]}, so ${p.roll[0] + p.roll[1]}: ${p.roll[0] + p.roll[1] === 7 ? "the raid roll" : p.lit.length ? `${p.lit.length} ${p.lit.length === 1 ? "hex yields" : "hexes yield"}, ringed on the board` : "nothing yields"}.` : "";
    const a = p.ask, who = T.solo() ? "Your turn" : `${NAMES[s]}'s turn`;
    const phase = { open: `Place your ${p.opened % 2 ? `road, on an edge of the ${townFirst(p) ? "town" : "village"} you just placed` : townFirst(p) ? "town, on a corner (the cities add-on: your second piece is a town)" : "village, on a corner"}`, roll: `${who}: roll the dice${p.held[s].length && !p.played ? ", or play a Progress card first" : ""}.`,
      robber: p.wg ? `Move a barbarian to any empty path, from the list: on a road it takes a good, drawn blind, from the road's owner.${roll}` : p.ba ? `A 7: take a good, drawn blind, from a player of your choice.${roll}` : `Move the bandit: block a hex and take a good from a rival beside it.${roll}`, wagon: p.wg ? `${NAMES[s]}: move your wagon (${p.wg.mp} move points left). Choose a step from the list, or finish the move.` : "", march: `${NAMES[s]}: march your knights (up to 3 edges each, 5 for 1 Grain), then stop.`, roads: `Lay your free roads (${p.free} left).`,
      discard: `A 7. ${NAMES[s]} holds more than ${p.rule.hand} goods and loses ${p.need[s]} more.`,
      build: `${NAMES[s]}: the building step. Build or draw a Progress card, then pass.`,
      todo: p.cities ? todoText(p) : "", event: p.traders ? eventText(p) : "",
      answer: a && (a.countered ? `${NAMES[s === a.from ? a.to : a.from]} sends other terms: ${NAMES[s]} gives ${costText(mineOf(a, s)[0])} and gets ${costText(mineOf(a, s)[1])}.` : `${NAMES[a.from]} offers ${NAMES[s]} ${deal(a)}.`) }[p.phase];
    $("status").textContent = skinned((p.ex && exploreStatus(p, who)) || phase || `${who}.${roll}`);
    const mine = T.human(), cards = p.held[s].length + p.fresh[s].length, aw = Object.entries(AWARDS).filter(([k]) => !p.ex && !(p.cities && k === "army") && !(p.wg && k === "road")).map(([k, name]) => {
      const holder = p[k === "road" ? "longest" : "army"], count = (o) => (k === "road" ? longestOf(p, o) : p.knights[o]), need = k === "road" ? LIMITS.road : LIMITS.army;
      return holder === NONE ? `${name} ${count(s)}/${need}` : holder === s ? `${name}: yours with ${count(s)}` : `${name}: ${NAMES[holder]} ${count(holder)}, you ${count(s)}`;
    });
    $("info").replaceChildren(...waresOf(p).map((g, k) => { const b = el("span", `${h[k]} ${g}`); b.style.background = `rgb(${k < 5 ? tiles()[k] : WARE_RGB[k - 5]})`; return b; }), el("span", `${mine ? seenPoints(p, s, s) : shownPoints(p, s)} of ${p.rule.goal} points`),
      ...(p.cities ? cityInfo(p, s).map((t) => el("span", t)) : []), ...(p.ex ? exploreInfo(p, s).map((t) => el("span", t)) : []), ...(p.traders ? tradeInfo(p, s, NAMERS).map((t) => el("span", t)) : []), ...(p.cities || p.ex ? [] : [el("span", `${cards} Progress ${cards === 1 ? "card" : "cards"}${mine && p.fresh[s].length ? ` (${p.fresh[s].length} new, for next turn)` : ""}`)]), ...aw.map((t) => el("span", t)), ...(p.rolls.some(Boolean) ? [ctx.tally(T)] : []));
    // the build row: every build stays, greyed with what is missing or why; Roll first while the dice wait
    const shown = ["main", "build"].includes(p.phase) ? [...builds(p), ...kinds.filter((k) => !BUILDS[k])] : kinds;
    const left = piecesLeft(p, s), why = (k) => (k === "card" && !p.deck.length ? "none left" : BUILDS[k] && left[k] === 0 ? "no pieces left" : BUILDS[k] && missing(h, k) ? `missing ${missing(h, k)}` : EX_WHY[k] ?? { road: "nowhere to lay one", settlement: "no free corner your roads reach", city: "no village to raise" }[k]);
    $("sources").hidden = !["main", "roll", "build", ...(p.ex ? ["sail"] : [])].includes(p.phase) || kinds.length < (p.phase === "roll" ? 2 : 1); // the dice alone need no row
    radio($("sources"), [...new Set(shown)].map((k) => ({ value: k, label: KINDS[k] ?? CITY_KINDS[k] ?? TRADE_KINDS[k] ?? EX_KINDS[k] ?? k, off: !kinds.includes(k), note: !kinds.includes(k) ? why(k) : BUILDS[k] ? costText(priceOf(k)) : undefined })), kind, (v) => { kind = v; where = null; T.refresh(); });
    let list = all.filter((m) => m.do !== "end" && kindOf(m) === kind), m = null, none = p.wg && (p.phase === "robber" || p.phase === "wagon") ? "Choose from the list" : p.phase === "robber" || p.phase === "raid" ? "Choose a hex, on the board or in the list" : p.phase === "answer" ? "Answer the offer" : "Choose a corner or edge, on the board or in the list";
    const rows = [], row = (name, items, chosen, pick) => { const d = el("div", undefined, "pick"); d.id = `pick-${rows.length}`; d.setAttribute("role", "radiogroup"); d.setAttribute("aria-label", name); radio(d, items, chosen, pick); rows.push(el("p", name, "cap"), d); };
    const set = (k) => (v) => { draft[k] = v; T.refresh(); }, tileOf = (k) => (k < 5 ? tiles()[k] : WARE_RGB[k - 5]), goods = (skip, note, off) => waresOf(p).flatMap((g, i) => (i === skip ? [] : [{ value: i, label: g, rgb: tileOf(i), note: note?.(i), off: off?.(i) }]));
    const zero = () => waresOf(p).map(() => 0), empty = (v) => v.every((x) => !x), nine = p.rule.offers !== undefined; // nine: a version 9 game, with its limits
    /** The terms being made, whole: kept while the moment lasts (this turn, this seat, this offer), else taken from the position's draft. */
    const termsFor = (d) => {
      const at = `${p.round} ${p.step} ${p.seat} ${p.phase} ${p.ask?.counters ?? (p.ask ? 1 : "")} ${p.offers}`;
      if (terms?.at !== at) terms = { at, give: [...(d?.give || zero())], get: [...(d?.get || zero())] };
      return terms;
    };
    /** Plus and minus for each good on each side of the terms; nothing is played until they are sent. */
    const editor = (t, names) => {
      const most = nine ? 9 : LAYOUTS[p.layout].bank;
      for (const side of ["give", "get"]) {
        const box = el("div", undefined, "pick");
        box.setAttribute("role", "group"); box.setAttribute("aria-label", names[side]);
        box.append(...waresOf(p).map((g, good) => {
          const span = el("span"), tap = (text, ok, by, say) => { const b = el("button", text); b.type = "button"; b.disabled = !ok || spoiling; b.setAttribute("aria-label", `${say} ${g}`); b.onclick = () => { if (ok && !spoiling) { t[side][good] += by; T.refresh(); } }; return b; };
          const n = el("b", ` ${t[side][good]} ${g} `), other = side === "give" ? "get" : "give";
          n.style.background = `rgb(${tileOf(good)})`;
          span.append(tap("−", t[side][good] > 0, -1, "One less"), n, tap("+", !t[other][good] && t[side][good] < (side === "give" ? Math.min(h[good], most) : most), 1, "One more"));
          return span;
        }));
        rows.push(el("p", names[side], "cap"), box);
      }
      const b = el("button", "Clear"); b.type = "button"; b.disabled = spoiling || (empty(t.give) && empty(t.get)); b.onclick = () => { t.give = zero(); t.get = zero(); T.refresh(); }; rows.push(b);
    };
    /** Why the terms cannot be sent yet, or "" when they can. */
    const unready = (t) => (spoiling ? "Sending..." : empty(t.give) || empty(t.get) ? "Add goods to both sides" : t.give.some((v, g) => h[g] < v) ? "You hold too little for that" : "");
    if (p.phase === "main" && kind === "trade") {
      const rivals = Array.from({ length: p.seats }, (_, o) => o).filter((o) => o !== s), old = all.some((x) => x.do === "offer" && x.give !== undefined); // old: a version 8 game
      const whos = [{ value: "bank", label: "Bank", note: "at your rates" }, ...rivals.map((o) => ({ value: o, label: NAMES[o], rgb: RGB[o], note: `${p.hands[o].reduce((n, v) => n + v, 0)} goods` }))];
      if (!whos.some((w) => w.value === draft.who)) draft.who = "bank";
      row("Trade with", whos, draft.who, (v) => { draft.who = v; T.refresh(); });
      list = [];
      if (draft.who === "bank") {
        if (draft.get === draft.give) draft.get = (draft.give + 1) % waresOf(p).length;
        row("You give", goods(-1, (g) => `${rateOf(p, s, g)} for 1`, (g) => h[g] < rateOf(p, s, g)), draft.give, (v) => { draft.give = v; if (draft.get === v) draft.get = (v + 1) % waresOf(p).length; T.refresh(); });
        row("You get", goods(draft.give, (g) => `bank has ${p.bank[g]}`), draft.get, set("get"));
        m = all.find((x) => keyOf(x) === keyOf({ do: "swap", give: draft.give, get: draft.get })) || null;
        none = m ? "" : p.bank[draft.get] ? `You need ${rateOf(p, s, draft.give)} ${GOODS[draft.give]}` : `The bank has no ${GOODS[draft.get]}`;
      } else if (old) {
        list = all.filter((x) => x.do === "offer" && x.to === draft.who);
        none = p.offers <= 0 ? "No offers left this turn" : "Choose an offer";
      } else {
        const t = termsFor(p.draft);
        editor(t, { give: "You give", get: `${NAMES[draft.who]} gives you` });
        none = nine && p.offers <= 0 ? "No offers left this turn" : unready(t);
        if (!none) m = { do: "terms", want: { give: [...t.give], get: [...t.get] }, last: { do: "offer", to: draft.who } };
        rows.push(el("p", nine ? `${p.offers} ${p.offers === 1 ? "offer" : "offers"} left this turn (at most ${p.rule.offers}; a game of rules version 9). Any goods, any amounts; they answer at once: take it, turn it down, or counter once.` : "Any goods for any goods, as many offers as you like. They answer at once: take it, turn it down, or send other terms back.", "hint"));
      }
    } else if (p.phase === "answer" && where === "counter") {
      list = [];
      if (Array.isArray(a.give)) {
        const t = termsFor(a.draft), [give, get] = mineOf(a, s), other = s === a.from ? a.to : a.from;
        editor(t, { give: "You give", get: `${NAMES[other]} gives you` });
        none = unready(t) || (t.give.every((v, g) => v === give[g]) && t.get.every((v, g) => v === get[g]) ? "Change the terms to counter" : "");
        if (!none) m = { do: "terms", want: { give: [...t.give], get: [...t.get] }, last: { do: "counter" } };
      } else list = all.filter((x) => x.do === "counter");
    } else if (p.phase === "answer") list = list.filter((x) => x.do === "accept" || x.do === "refuse");
    else if (p.phase === "discard" && list.length) {
      const need = p.need[s];
      lose = waresOf(p).map((_, g) => Math.min(lose[g] || 0, h[g]));
      waresOf(p).forEach((g, i) => { if (h[i]) row(`${g}: you hold ${h[i]}, lose`, Array.from({ length: Math.min(h[i], need) + 1 }, (_, x) => ({ value: x, label: String(x) })), lose[i], (v) => { lose[i] = v; T.refresh(); }); });
      const chosen = lose.reduce((x, y) => x + y, 0);
      list = [];
      none = spoiling ? "Losing them..." : chosen < need ? `Choose ${need - chosen} more to lose` : `${chosen - need} too many: lose ${need}`;
      if (!spoiling && chosen === need) m = { do: "discards", picks: [...lose] };
    }
    const extra = p.phase === "answer" && all.some((x) => ["counter", "put", "less"].includes(x.do)) ? [{ value: "counter", label: "Counter-offer", note: "name your terms" }] : [];
    const rank = (x) => (x.do === "settlement" ? -cornerWorth(p, x.at) : x.do === "city" ? -cornerWorth(p, x.at) : 0);
    const values = [...list.map(keyOf), ...extra.map((x) => x.value)], places = list.some((x) => x.at !== undefined || x.do === "xmove");
    if (!values.includes(where)) where = places ? null : values[0] ?? null;
    $("wheres").hidden = !values.length;
    $("wheres").classList.toggle("answers", p.phase === "answer");
    radio($("wheres"), [...[...list].sort((x, y) => rank(x) - rank(y)).map((x) => ({ value: keyOf(x), label: label(p, x), note: noteOf(p, x) })), ...extra], where, (v) => { where = v; T.refresh(); });
    $("desk").hidden = !rows.length;
    $("desk").replaceChildren(...rows);
    m ||= list.find((x) => keyOf(x) === where) || null;
    $("do").hidden = false;
    $("do").disabled = !m;
    $("do").textContent = skinned(m ? label(p, m) : none);
    $("do").onclick = () => { if (!m || !T.ready()) return; if (m.do === "discards") discardAll(T, m.picks); else if (m.do === "terms") sendTerms(T, m.want, m.last); else T.play(m); };
    $("end").hidden = !["main", "build", ...(p.ex ? ["sail"] : [])].includes(p.phase);
    $("end").onclick = () => { if (T.ready()) T.play({ do: "end" }); };
    // lit places: a pin on each corner or edge that can be chosen, the hexes for the bandit
    const pins = list.filter((x) => ["road", "settlement", "city", ...CORNER_MOVES, ...EDGE_MOVES, ...EX_CORNER, ...EX_EDGE].includes(x.do) && (EX_EDGE.concat(EX_CORNER).includes(x.do) ? exSpot(x) : x.at !== NONE)).map((x) => { const [i, w] = refOf(p, x); return { at: i, dx: w.mid[0], dy: w.mid[1], aim: m === x }; });
    const hexes = p.phase === "robber" || p.phase === "raid";
    T.board.light(hexes ? [...new Set(list.map((x) => x.at))] : [], { aim: hexes && m ? m.at : -1, pins });
    if (kind !== seen) { seen = kind; [$("desk"), $("wheres")].find((e) => !e.hidden)?.scrollIntoView({ block: "nearest" }); }
  }

  function line(e, p, viewer) {
    if (p.ex) { const x = exploreLine(e, p, viewer, NAMERS); if (x !== undefined) return x; }
    if (p.traders) { const t = tradeLine(e, p, viewer, NAMERS); if (t !== undefined) return t; }
    if (p.cities) { const c = cityLine(e, p, viewer, NAMERS); if (c !== undefined) return c; }
    const who = NAMES[e.seat];
    if (e.kind === "roll") return `${who} rolls ${e.dice[0]} and ${e.dice[1]}: ${e.n}${e.raid ? ": the bandit moves" : ""}.`;
    if (e.kind === "harvest") {
      const gets = e.got.flatMap((g, s) => (g.some((v) => v) ? [`${NAMES[s]} ${costText(g)}`] : [])), blocked = e.gate !== NONE ? ` The bandit holds ${hexName(p, e.gate)}.` : "", short = e.short ? ` The bank is short of ${e.short.map((g) => GOODS[g]).join(", ")}.` : "";
      return e.hexes.length ? `${e.n} yields at ${e.hexes.map((i) => hexName(p, i)).join(", ")}: ${gets.join("; ") || "no village beside them"}.${blocked}${short}` : `No hex yields.${blocked}`;
    }
    if (e.kind === "spoils") return `Over the limit: ${e.lose.flatMap((n, s) => (n ? [`${NAMES[s]} loses ${n}`] : [])).join(", ")}.`;
    if (e.kind === "spoil") return `${who} loses 1 ${GOODS[e.good]}${e.left ? "" : ", and is done"}.`;
    if (e.kind === "start") return `${who} starts with ${costText(e.got) || "nothing"}.`;
    if (e.kind === "award") return e.seat === NONE ? `${AWARDS[e.what]} is set aside: ${NAMES[e.from]}'s road is broken and nobody leads.` : `${who} takes ${AWARDS[e.what]} (${e.n} ${e.what === "road" ? "roads in a row" : "Knights played"})${e.from === NONE ? "" : ` from ${NAMES[e.from]}`}.`;
    if (e.kind === "settlement") return `${who} builds a village at ${cornerName(p, e.at)}.`;
    if (e.kind === "city") return `${who} makes ${cornerName(p, e.at)} a town.`;
    if (e.kind === "road" || e.kind === "ship") return `${who} builds a ${e.kind} at ${edgeName(p, e.at)}${e.free ? ", free" : ""}.`;
    if (e.kind === "sail") return `${who} moves a ship from ${edgeName(p, e.from)} to ${edgeName(p, e.at)}.`;
    if (e.kind === "pirate") return `${who} moves the pirate to ${hexName(p, e.at)}${e.from === NONE ? "" : ` and takes ${viewer === e.seat || viewer === e.from ? `1 ${GOODS[e.good]}` : "a good"} from ${NAMES[e.from]}`}.`;
    if (e.kind === "gold") return `The gold field pays: ${e.owed.flatMap((n, s) => (n ? [`${NAMES[s]} chooses ${n}`] : [])).join(", ")}.`;
    if (e.kind === "chose") return `${who} takes 1 ${GOODS[e.good]} from the gold field.`;
    if (e.kind === "mist") return `${who} uncovers ${hexName(p, e.at)}: ${e.good === NONE ? "sea" : e.good === GOLD ? `a gold field, ${e.num}` : e.good === DESERT ? "desert" : `${GOODS[e.good]} ${e.num}`}.`;
    if (e.kind === "isle") return `${who} settles a new island: ${e.n} ${e.n === 1 ? "point" : "points"}.`;
    if (e.kind === "toll") return `${who} moves the bandit to ${hexName(p, e.at)}${e.from === NONE ? "" : ` and takes ${viewer === e.seat || viewer === e.from ? `1 ${GOODS[e.good]}` : "a good"} from ${NAMES[e.from]}`}.`;
    if (e.kind === "card") return viewer === e.seat ? `${who} draws a Progress card: ${CARD[e.what]}.` : `${who} draws a Progress card.`;
    if (e.kind === "use") return `${who} plays a ${CARD[e.card]}${e.card === "plenty" ? `: ${e.a === e.b ? `2 ${GOODS[e.a]}` : `1 ${GOODS[e.a]} and 1 ${GOODS[e.b]}`}` : e.card === "monopoly" ? `: ${e.n} ${GOODS[e.good]} from the others` : ""}.`;
    if (e.kind === "swap") return `${who} gives the bank ${e.n} ${GOODS[e.give]} for 1 ${GOODS[e.get]}.`;
    if (e.kind === "ask") return `${who} offers ${NAMES[e.to]} ${deal(e)}.`;
    if (e.kind === "counter") { const [give, get] = bundle(e), mine = e.from === e.seat; return `${who} counters: ${costText(mine ? give : get)} for ${costText(mine ? get : give)}.`; }
    if (e.kind === "offer") {
      if (!e.countered) return `${NAMES[e.to]} ${e.yes ? "takes" : "turns down"} ${who}'s offer${e.yes ? `: ${deal(e)}` : ""}.`;
      const by = e.by ?? e.seat, other = by === e.seat ? e.to : e.seat; // e.by: who answered (rules version 10); before, the one who offered
      return `${NAMES[by]} ${e.yes ? "agrees to" : "turns down"} ${NAMES[other]}'s counter${e.yes ? `: ${deal(e)}` : ""}.`;
    }
    if (e.kind === "done") return e.build ? `${who} is done building.` : `${who} ends the turn.`;
    if (e.kind === "building") return `${who} may build: the building step.`;
    return "";
  }

  function seenSay(T, events, me) {
    const said = [];
    for (const e of events) {
      if (e.kind === "harvest" && e.got.some((g) => g.some((v) => v))) said.push(`${e.n} pays. ${e.got[me].some((v) => v) ? `You gather ${costText(e.got[me])}.` : "Nothing for you."}`);
      if (e.kind === "toll" && e.from === me) said.push(`${NAMES[e.seat]} takes 1 ${GOODS[e.good]} from you.`);
      if (e.kind === "toll" && e.seat === me && e.from !== NONE) said.push(`You take 1 ${GOODS[e.good]} from ${NAMES[e.from]}.`);
      if (e.kind === "card" && e.seat === me) said.push(`You draw a ${CARD[e.what]}${e.what === "point" ? ": a hidden point" : ", to play from your next turn"}.`);
      if (e.kind === "use" && e.card === "monopoly" && e.seat !== me) said.push(`${NAMES[e.seat]} takes every ${GOODS[e.good]}.`);
      if (e.kind === "award" && e.from === me) said.push(`You lose ${AWARDS[e.what]}.`);
    }
    return said;
  }

  const rules = (p) => p?.ex ? [...exploreRules(p), "Keys: Tab and arrows choose, Enter acts, T trades, L shows the rolls, E ends the turn, U takes back."] : [
    `The first to ${p?.rule.goal ?? LIMITS.goal} points wins, on their own turn. A village is worth 1, a town 2, Longest Road and Largest Army 2 each, a point card 1 (point cards stay hidden until they win).`,
    `The island: 19 land hexes in a frame of sea (30 at five and six players): Timber, Clay, Wool, Grain and Stone, and a desert. Each producing hex carries a number from 2 to 12, never a 7. Choose how it is laid: ${p?.deal === "beginner" ? "this game uses" : "dealt at random, the red 6s and 8s never touching;"} our fixed beginner island, the same every game${p?.deal === "beginner" ? "" : ";"} ${p?.deal === "spiral" ? "this game lays" : "or hexes at random with"} the numbers in a spiral from a corner of the coast inward, in a set order, skipping the desert.`,
    "Villages and towns stand on corners, where hexes meet; roads lie on the edges between them. No village may stand one edge from another.",
    "Each turn you roll two dice. Every hex showing that number gives one of its good to each village on its corners and two to each town. When the bank cannot pay everyone a good, nobody gets it, unless only one player is owed it.",
    `Build: a road (${costText(PRICE.road)}) on an edge joined to your roads or buildings; a village (${costText(PRICE.settlement)}) on a free corner your roads reach; a town (${costText(PRICE.city)}) in place of a village; a Progress card (${costText(PRICE.card)}). Each player has ${PIECES.road} roads, ${PIECES.settlement} villages and ${PIECES.city} towns.`,
    "Trade with the bank: 4 of one good for 1 of any other, 3 for 1 at a 3:1 harbour, 2 for 1 of that good at its own harbour. A harbour serves the two corners of its edge on the coast.",
    "Trade with players, on your own turn: offer any one of them any goods for any of theirs, in any amounts. They take it, turn it down, or send other terms back, and so on, as often as you both like. Players may trade only with the one whose turn it is, never among themselves, and never give goods away.",
    "At five and six players, after each turn comes a building step: each other player in turn may build and draw Progress cards, but not trade or play a card.",
    `A 7: nothing yields, and anyone holding more than ${LIMITS.hand} goods loses half, rounded down, and chooses what. Then the roller moves the bandit to another hex (the desert too) and takes one good, unseen, from a rival with a building on its corners. The hex under the bandit yields nothing.`,
    "Progress cards: 25 (34 at five and six players): 14 Knights, 5 point cards, and 2 each of free roads, harvest and market. A card cannot be played the turn it is drawn, only one is played a turn, and it may be played before the roll. A Knight moves the bandit as a 7 does, without the losses; free roads lays two roads; harvest takes any two goods from the bank; market names a good, and every other player gives you all of theirs.",
    `Awards, 2 points each: Longest Road, for the longest unbroken line of roads, at least ${LIMITS.road}, which a rival's village on it cuts; Largest Army, for the most Knights played, at least ${LIMITS.army}. Each passes on only when beaten; a Longest Road cut into a tie is set aside.`,
    "Openings: each player places a village and a road beside it, in order and then back again. The second village starts you with one good for each hex it touches.",
    "Ours: our own islands, names and art. Only the player whose turn it is starts an offer; the others answer it with terms of their own. The beginner island fixes the board only, not where you start. The game stops after 40 rounds, which it never needs. Bots make at most 10 offers a turn and counter once.",
    ...(p?.sea ? [
      `Seafaring (${SEA_WORDS[p.sea]}): ships (${costText(PRICE.ship)}) lie on edges by the sea, joined to your village or town or to your other ships; a line of ships may meet roads only at your own building, and together they count toward Longest Road. Once a turn you may move one ship from the open end of its line, if it was not built this turn and the pirate is not beside it.`,
      "The pirate: on a 7 or a Knight you move either the bandit on land or the pirate on the sea; the pirate takes one good, drawn blind, from a rival with a ship beside it, and no ship may be built or moved beside it.",
      "A gold field gives each building beside it the goods of your choice, one for a village and two for a town.",
      ...(SEA_MAPS[p.sea].bonus ? [`Settling a new island, away from where you started, gives ${SEA_MAPS[p.sea].bonus} points once for each island.`] : []),
      ...(p.fog?.some(Boolean) || p.sea === "mist" ? ["The mist: a road or ship that reaches a hidden hex turns it over. Land with a number gives you one of its goods; it may be sea."] : []),
    ] : []),
    ...(p?.cities ? cityRules(p) : []),
    ...(p?.traders ? tradeRules(p) : []),
    "Keys: Tab and arrows choose, Enter acts, T trades, L shows the rolls, E ends the turn, U takes back.",
  ];

  const listing = (T) => { const p = T.match.position, sh = shapeFor(p); return { head: ["Hex", "Gives", "In 36 rolls", "Corners built"], rows: p.land.map((l, i) => i).filter((i) => p.land[i]).map((i) => [hexName(p, i), p.good[i] === DESERT ? (p.ex?.spice?.[i] ? "spice field" : p.wg?.hex.includes(i) ? `the ${W_PLACES[p.wg.hex.indexOf(i)]}, a trade hex` : "desert") : p.good[i] === GOLD ? `gold field ${p.num[i]}` : `${GOODS[p.good[i]]} ${p.num[i]}`, pips(p, i), [...sh.hexCorners[i].flatMap((c) => (p.built[c] === NONE ? [] : [`${NAMES[p.built[c]]}'s ${p.city[c] ? (p.ex ? "harbour village" : "town") : "village"}`])), p.robber === i ? "the bandit" : ""].filter(Boolean).join("; ")]) }; };
  const stats = (p, s) => (p.ex ? [["Goods", p.hands[s].reduce((n, v) => n + v, 0)], ["Gold", p.ex.gold[s]], ["Ships", p.ex.ships.filter((sh) => sh.owner === s).length], ["Settlers", settlersOut(p, s)]] : p.cities ? [["Goods and wares", p.hands[s].reduce((n, v) => n + v, 0)], ["Progress cards", p.prog[s].length], ["Knights", p.kn.filter((o) => o === s).length], ["Tracks", p.track[s].join(" / ")], ["Awards", p.longest === s ? AWARDS.road : "None"]] : [["Goods", p.hands[s].reduce((n, v) => n + v, 0)], ["Progress cards", p.held[s].length + p.fresh[s].length], ["Knights played", p.knights[s]], ["Awards", Object.keys(AWARDS).filter((k) => p[k === "road" ? "longest" : "army"] === s).map((k) => AWARDS[k]).join(", ") || "None"], ...(p.over ? [["Point cards", p.vp[s]]] : [])]);
  return { board, panel, line, rules, listing, stats, seenSay, costRows, changed: () => { where = null; }, kind: (k) => { kind = k; where = null; } };
}
