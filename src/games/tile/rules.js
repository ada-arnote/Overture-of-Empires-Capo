// SPDX-License-Identifier: AGPL-3.0-or-later
// Masonry Melody (working name): lay the countryside one square tile at a time, send stewards to its lanes,
// towns, meadows and wells, and score what they hold. A finished lane or town scores at once and its stewards come
// home; what is left scores at the end. Our own tiles, mix, scores and names.
// Traditional: draw one tile, meadows on, six stewards, one bag. Capo: three tiles face up, no meadows, four stewards,
// three seasons that each end with half scores and every steward home. Custom: every switch by hand.
// Everything is in whole numbers and comes from the seed: the bag is shuffled once, at the start.
// Version 2 (fairness): every seat lays as many tiles as every other. Bags hold a whole number of rounds; a tile set aside
// is replaced from a few hidden spare tiles; a season ends at the end of a round, and the next is started by the seat
// furthest behind (the last of them in turn order if several are level).
// Version 3 (fairness): in a game of one season, everyone but the last player in turn order starts with 3 points. The last
// player lays the last tile and scores the end knowing it: in bot games that was worth about 3 points to them.
// Version 4 (ruling 191): Traditional plays as the original. Its own mix and start tile (a town edge and lane), seven
// stewards, the whole box (71 tiles) at every number of seats with no spares, no double lanes between town gates,
// meadows worth 3 a finished town and nothing for wells, and no head start: the last seat's edge is back, and reported.
// Capo and Custom play as before unless Custom turns the new switches.
// Two options for Traditional and Custom: the river (laid first, from its source to a pond, every tile at its open end,
// never two bends the same way in a row) and orchards with a keeper (one more piece a seat, only for a well or an
// orchard, which a player may call home instead of sending a steward, scoring what it stands in then).
// Version 5 (ruling 200): Traditional's add-ons are the original's own. The keeper comes with the original's gardens (one
// each of eight kinds of the box, drawn as our orchards); our orchards stay a Custom switch, and Custom may have both.
// Every add-on is off by default, so default play is as in version 4. The second river (river2): a spring, a fork, two
// branches each laid at its own open end and never joining, each ending in a pond, the pond under the smoking hill last; a
// field with the herd of pigs scores 1 more for each finished town it touches. With the first river too, it is one river.
// Traders (traders): 24 more tiles, twenty of them with goods in a town (wine, wheat, wool). Whoever lays the tile that
// finishes a town takes its goods, men there or not; at the end the most of each good scores 10, ties all scoring. Each
// seat has a mason, which may go on the tile just laid, on a lane or town where the seat already has a steward: when the
// seat later lays a tile that adds to that lane or town, it lays one more tile at once (never a third). And a hog, which
// may go on the tile just laid, in a field where the seat already has a steward: if the seat scores that field, it scores
// 1 more for each finished town. Neither counts toward who has most; both come home with the steward.
// The lady and the wyrm (wyrm): 30 more tiles. A tile with a wyrm drawn before any smoking hill is laid is set aside, and
// the set-aside tiles go back in the bag once one is. A smoking hill calls the wyrm to its tile, where nothing may be sent.
// A tile with a wyrm, once its piece is placed, sends the wyrm hunting before anything scores: six steps from tile to
// tile, each seat in turn from the layer taking one, never back to a tile of this hunt nor onto the sprite's; every piece
// on a tile it enters goes home, and a mason or hog left with none of its seat's stewards goes too. A seat that places
// nothing may move the sprite to one of its stewards: that steward's seat scores 1 at the start of each of its turns, and
// 3 when the steward's feature scores, most or not. A stone ring lets the steward go to any tile laid, to a feature no one
// holds and not yet finished. A lady may send home one steward of the town her tile joins, instead of placing anything.
// Our deterministic stand-in for shuffling the set-aside tiles back: they go back spread evenly through the bag.
// Reeves and carts (reeve): 12 more tiles, and for each seat a reeve, a cart, a granary and a fountain square. The reeve
// goes only to a town and counts as many as its banners (none: it still holds the town, and scores nothing). The cart
// counts one, never in a field; when its feature scores during play its seat may move it to a feature joined to that one
// (a lane's gate town or chapel, the other lanes of a crossing, a town's gated lanes, a chapel's lanes, the square's four
// neighbours), unfinished and empty, or take it home: the mover first, then the others in turn. The granary goes, instead
// of a steward, on a corner of the tile just laid where four fields meet, never in a field that has one: the field's
// stewards score at once as at the end and come home, no steward may go there again, and stewards in a field joined to
// it later score 1 a finished town and come home. At the end each granary scores 4 a finished town of its field. The
// fountain square is laid instead of drawing, into a hole closed on all four sides, closing every edge round it; it is a
// chapel. When the last tile is laid, each seat with its square still in hand may lay it, from the next seat round.
// The crown and the bandit (crown): 5 more tiles. Whoever lays the tile that finishes the first town takes the crown, and
// keeps it until someone finishes a town of more tiles (a tie does not take it); the bandit goes the same way by lanes.
// At the end the crown scores 1 for every finished town in the countryside, the bandit 1 for every finished lane.
import { KINDS, LENGTHS, MIXES, RIVER, RIVER2_KINDS, RIVER_KINDS, FOUNT, ROTS, COUNT_KINDS, edgeOf, evenOrder, featAt, withGardens, withReeves, withCrown, withOrchards, withTaverns, withTowers, withTraders, withWyrm, withFairs, withSieges, withHermits, withLakes, withFlocks, withTents, PAIRS, SPANS, BASE } from "./tiles.js";

export const NONE = -1;
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
const RING = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
/** Knolls and flocks: the flock bag, 18 tokens: sheep worth 1 to 4, and two wolves (0). */
const FLOCK = [1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 0, 0];
/** Fairs and tumblers: the sixteen acts, each worth its points to every piece round the pavilion. */
const ACTS = [7, 6, 6, 5, 5, 5, 4, 4, 4, 4, 4, 3, 3, 3, 3, 1];
/** What the rule sets set. Custom takes each of these as it is given. */
export const SWITCHES = {
  choice: { values: [1, 2, 3], normal: 1 }, // tiles to choose from: one drawn, or two or three face up
  meadows: { values: [false, true], normal: true }, // stewards in meadows, scored at the end
  seasons: { values: [1, 3], normal: 1 }, // three: the bag is played in thirds, each ending with half scores and every steward home
  stewards: { values: [4, 5, 6, 7], normal: 6 },
  length: { values: ["short", "normal", "long", "full"], normal: "normal" }, // full: the whole box but the start tile
  rest: { values: ["none", "half", "tile"], normal: "tile" }, // what an unfinished lane, town or well scores at the end
  mix: { values: ["ours", "original"], normal: "ours" }, // which tiles are in the box, and which starts the countryside
  gates: { values: [true, false], normal: true }, // a lane between two town gates scores 2 a tile
  fields: { values: ["ours", "original"], normal: "ours" }, // a meadow: 2 a finished town and 1 a well, or 3 a finished town
  head: { values: [true, false], normal: true }, // in one season, everyone but the last seat starts with a few points
  scoring: { values: ["modern", "older"], normal: "modern" }, // older: a town of two tiles scores 1 a tile; meadows score by the town
  river: { values: [false, true], normal: false }, // the river: about a dozen tiles laid first
  abbey: { values: [false, true], normal: false }, // orchards on some plain tiles, and a keeper for each seat
  gardens: { values: [false, true], normal: false }, // the original's eight garden tiles, and a keeper for each seat (version 5)
  river2: { values: [false, true], normal: false }, // the second river: a fork, two branches, two ponds (version 5)
  taverns: { values: [false, true], normal: false }, // taverns and great halls: 18 tiles and an elder for each seat (version 5)
  traders: { values: [false, true], normal: false }, // goods, a mason and a hog for each seat: 24 tiles (version 5)
  wyrm: { values: [false, true], normal: false }, // the lady and the wyrm: 30 tiles, a wyrm, a sprite (version 5)
  tower: { values: [false, true], normal: false }, // towers: 18 tiles, tower pieces, prisoners and ransom (version 5)
  reeve: { values: [false, true], normal: false }, // reeves, carts, granaries and fountain squares: 12 tiles (version 5)
  crown: { values: [false, true], normal: false }, // the crown for the biggest finished town, the bandit for the longest lane: 5 tiles (version 5)
  count: { values: [false, true], normal: false }, // the walled city in place of the start tile, its four quarters and the provost (version 5)
  fair: { values: [false, true], normal: false }, // causeways, manors and fairs: 12 tiles, causeways and manors for each seat (version 5)
  siege: { values: [false, true], normal: false }, // besieged towns: 4 tiles; a town under siege scores less, and twice in fields (version 5)
  hermit: { values: [false, true], normal: false }, // hermitages: 5 tiles; a steward on one challenges one on a chapel beside it (version 5)
  shade: { values: [false, true], normal: false }, // shades: a second steward for each seat, laid after the first on a turn (version 5)
  flock: { values: [false, true], normal: false },
  tent: { values: [false, true], normal: false }, // fairs and tumblers: 20 tiles, the pavilion and its acts, tumblers' greens, a showman per seat (version 5) // knolls and flocks: 18 tiles, a herder per seat and its flock bag, knolls that break ties, vines that feed chapels (version 5)
  boat: { values: [false, true], normal: false }, // lake boats: 8 lake tiles; a boat on each joins two of its roads, and may be moved (version 5)
};
/** The add-ons, all off unless chosen: in Traditional only those it leaves open. */
const ADDONS = ["river", "abbey", "gardens", "river2", "taverns", "traders", "wyrm", "tower", "reeve", "crown", "count", "fair", "siege", "hermit", "shade", "boat", "flock", "tent"];
/** Is there a keeper for each seat: with the gardens or with our orchards. */
export const keeps = (rule) => !!(rule.abbey || rule.gardens);
/** The switches a rule set leaves to the players: the expansions, in Traditional. */
const OPEN = { classic: ["river", "gardens", "river2", "taverns", "traders", "wyrm", "tower", "reeve", "crown", "count", "fair", "siege", "hermit", "shade", "boat", "flock", "tent"], ours: [] };
/** Is there an elder for each seat: one piece that counts as two stewards in a feature. */
export const elders = (rule) => !!rule.taverns;
/** Is there a mason and a hog for each seat, and goods to take. */
export const traders = (rule) => !!rule.traders;
/** A mason or a hog in a steward's entry (its sixth place): neither counts toward who has most. */
export const MASON = 1, HOG = 2;
/** Is there a wyrm, a sprite, ladies and stone rings. */
export const wyrms = (rule) => !!rule.wyrm;
/** The steps of one hunt. */
export const HUNT = 6;
/** Are there towers: footings on some tiles, tower pieces for each seat, prisoners and ransom. */
export const towers = (rule) => !!rule.tower;
/** Are there causeways, manors and fairs. */
export const fairs = (rule) => !!rule.fair;
/** Causeways and manors for each seat: three each, two with five seats. */
/** Are there towns under siege. */
export const sieges = (rule) => !!rule.siege;
export const SPAN_STOCK = (seats) => (seats === 5 ? 2 : 3);
/** Is there a reeve, a cart, a granary and a fountain square for each seat. */
export const reeves = (rule) => !!rule.reeve;
/** A reeve or a cart in a steward's entry (its seventh place). */
export const MAYOR = 1, CART = 2, SHADE = 3, SHOW = 4; // a showman: a steward that scores more by the fair // a shade: a seat's second steward, see-through
/** Are there the crown and the bandit. */
export const crowns = (rule) => !!rule.crown;
/** Is the walled city laid in place of the start tile, with its quarters and the provost. */
export const cities = (rule) => !!rule.count;
/** The city's four quarters, by what their stewards may join: the citadel (towns), the forge (roads), the chapter house
 *  (chapels) and the market (fields, at the end only). */
export const QUARTERS = ["town", "lane", "well", "meadow"];
/** What one granary scores at the end for each finished town of its field. */
export const GRANARY = 4;
/** Tower pieces for each seat, by how many seats there are. */
export const STONES = [0, 0, 10, 9, 7, 6];
/** What a seat pays another to have one of its pieces back. */
export const RANSOM = 3;
/** What the most of one good scores at the end. */
export const GOODS = 10;
const SETS = {
  classic: { choice: 1, meadows: true, seasons: 1, stewards: 7, length: "full", rest: "tile", mix: "original", gates: false, fields: "original", head: false, scoring: "modern" },
  ours: { choice: 3, meadows: false, seasons: 3, stewards: 4, length: "short", rest: "half", mix: "ours", gates: true, fields: "ours", head: true, scoring: "modern" },
};

const key = (x, y) => (x + 4096) * 8192 + (y + 4096);
const GRIDS = new WeakMap(), SHAPES = new WeakMap();
/** Where each laid tile is: cell to its place in the list. Kept for each list, which is never changed once made. */
export function gridOf(laid) {
  let g = GRIDS.get(laid);
  if (!g) { g = new Map(laid.map(([x, y], t) => [key(x, y), t])); GRIDS.set(laid, g); }
  return g;
}
export const tileAt = (p, x, y) => gridOf(p.laid).get(key(x, y)) ?? NONE;
/** Does a kind, turned r times, fit at x, y: every edge the same as the one it meets? */
export function fits(laid, x, y, k, r) {
  const g = gridOf(laid);
  if (g.has(key(x, y))) return false;
  let touch = false;
  for (let e = 0; e < 4; e++) {
    const o = g.get(key(x + DX[e], y + DY[e]));
    if (o === undefined) continue;
    touch = true;
    const [, , ok, or] = laid[o];
    if (edgeOf(k, r, e) !== edgeOf(ok, or, (e + 2) % 4)) return false;
  }
  return touch && pious(laid, x, y, k);
}
/** Each kind's holy ground: 0 none, 1 a chapel or fountain square, 2 a hermitage. */
const HOLY = KINDS.map((K) => (K.feats.some((F) => F.kind === "well") ? (K.hermit ? 2 : 1) : 0));
/** Hermitages: no hermitage may stand beside two chapels, nor a chapel beside two hermitages (true with none laid). */
function pious(laid, x, y, k) {
  const h = HOLY[k];
  if (!h) return true;
  const g = gridOf(laid), near = (cx, cy, want) => RING.filter(([dx, dy]) => { const o = g.get(key(cx + dx, cy + dy)); return o !== undefined && HOLY[laid[o][2]] === want; }).map(([dx, dy]) => [cx + dx, cy + dy]);
  const foes = near(x, y, 3 - h);
  return foes.length <= 1 && foes.every(([fx, fy]) => near(fx, fy, h).length === 0);
}
/** The empty cells beside the countryside, top to bottom, left to right. */
export function spots(laid) {
  const g = gridOf(laid), out = [], seen = new Set();
  for (const [x, y] of laid) for (let e = 0; e < 4; e++) {
    const nx = x + DX[e], ny = y + DY[e], c = key(nx, ny);
    if (!g.has(c) && !seen.has(c)) { seen.add(c); out.push([nx, ny]); }
  }
  return out.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}
/** Every place and turn a kind can be laid. */
export const placements = (laid, k) => spots(laid).flatMap(([x, y]) => ROTS[k].flatMap((r) => (fits(laid, x, y, k, r) ? [{ at: [x, y], rot: r }] : [])));
/** Every way a causeway lets kind k be laid: on the tile itself (its bridged version, if that fits), or on a tile beside it
 *  whose bridged edges meet nothing but the new tile; span is [tile, board axis] (0 north to south, 1 east to west). */
function bridgings(p, k) {
  const g = gridOf(p.laid), n = p.laid.length, out = [];
  for (const [x, y] of spots(p.laid)) for (const r of ROTS[k]) {
    for (const A of [0, 1]) { const v = SPANS[k][(A + r) % 2]; if (v >= 0 && fits(p.laid, x, y, v, r)) out.push({ at: [x, y], rot: r, span: [n, A], kind: v, laid: p.laid }); }
    for (let e = 0; e < 4; e++) {
      const o = g.get(key(x + DX[e], y + DY[e]));
      if (o === undefined) continue;
      const [ox, oy, ok, or] = p.laid[o];
      for (const A of [0, 1]) {
        const v = SPANS[ok][(A + or) % 2];
        if (v < 0 || [A, A + 2].some((d) => !(ox + DX[d] === x && oy + DY[d] === y) && g.has(key(ox + DX[d], oy + DY[d])))) continue;
        const laid = p.laid.map((c, i) => (i === o ? [ox, oy, v, or] : c));
        if (fits(laid, x, y, k, r)) out.push({ at: [x, y], rot: r, span: [o, A], kind: k, laid });
      }
    }
  }
  return out;
}
const canPlace = (laid, k) => spots(laid).some(([x, y]) => ROTS[k].some((r) => fits(laid, x, y, k, r)));

/**
 * The countryside's features: every lane, town, meadow and well, joined across tiles. A feature of tile t is the node
 * t * 16 + its place on the tile; find gives the node that stands for the whole feature. info: for each such root, its
 * kind, tiles, markets, open edges, the towns at its lane's gates, the towns its meadow touches and the wells in it.
 */
export function shape(laid) {
  let s = SHAPES.get(laid);
  if (s) return s;
  const g = gridOf(laid), up = Array.from({ length: laid.length * 16 }, (_, i) => i);
  const find = (a) => { while (up[a] !== a) { up[a] = up[up[a]]; a = up[a]; } return a; };
  const join = (a, b) => { a = find(a); b = find(b); if (a < b) up[b] = a; else if (b < a) up[a] = b; };
  laid.forEach(([x, y, k, r], t) => {
    for (const e of [1, 2]) { // east and south: each pair of tiles once
      const o = g.get(key(x + DX[e], y + DY[e]));
      if (o === undefined) continue;
      const [, , ok, or] = laid[o];
      if (KINDS[k].fount || KINDS[ok].fount) continue; // the fountain square closes the edges round it
      for (let q = 0; q < 3; q++) { const a = featAt(k, r, e * 3 + q), b = featAt(ok, or, ((e + 2) % 4) * 3 + 2 - q); if (a >= 0 && b >= 0) join(t * 16 + a, o * 16 + b); } // the walls inside the city join nothing
    }
  });
  laid.forEach(([, , k, , b], t) => { if (b >= 0 && PAIRS[k]) join(t * 16 + PAIRS[k][b][0], t * 16 + PAIRS[k][b][1]); }); // a lake's boat joins two of its roads
  let city = -1; // every tile of the walled city holds a part of the one city
  laid.forEach(([, , k], t) => KINDS[k].feats.forEach((F, f) => { if (F.city) { if (city < 0) city = t * 16 + f; else join(city, t * 16 + f); } }));
  const info = new Map();
  laid.forEach(([x, y, k, r], t) => KINDS[k].feats.forEach((F, f) => {
    const root = find(t * 16 + f);
    let i = info.get(root);
    if (!i) info.set(root, (i = { kind: F.kind, tiles: 0, cells: [], markets: 0, open: 0, gates: [], towns: [], wells: 0, herds: 0, inns: 0, halls: 0, sieges: 0, wares: [0, 0, 0] }));
    if (i.cells[i.cells.length - 1] !== t) { i.cells.push(t); i.tiles++; }
    i.markets += F.market || 0;
    if (F.edges) for (const b of F.edges) { const e = (b + r) % 4; if (!g.has(key(x + DX[e], y + DY[e]))) i.open++; }
    if (F.kind === "well" || F.kind === "orchard") { const around = RING.filter(([dx, dy]) => g.has(key(x + dx, y + dy))).length; i.tiles = 1 + around; i.open = 8 - around; if (F.kind === "well") i.vines = RING.filter(([dx, dy]) => { const o = g.get(key(x + dx, y + dy)); return o !== undefined && KINDS[laid[o][2]].vine; }).length; }
    if (F.gate >= 0) { const to = find(t * 16 + F.gate); if (!i.gates.includes(to)) i.gates.push(to); }
    if (F.towns) for (const tw of F.towns) { const to = find(t * 16 + tw); if (!i.towns.includes(to)) i.towns.push(to); }
    i.wells += F.well || 0;
    i.herds += F.herd || 0;
    i.inns += F.inn || 0;
    i.halls += F.hall || 0;
    if (F.kind === "town" && KINDS[k].siege) i.sieges++;
    if (F.ware !== undefined) i.wares[F.ware]++;
  }));
  s = { find, info };
  SHAPES.set(laid, s);
  return s;
}
/** The features with the stewards in each: root to a count for each seat, in the order the stewards stand in the list. */
export function regions(p) {
  const s = shape(p.laid), men = new Map(), who = new Map();
  for (const [t, f, seat, , elder, aide, role] of p.men) {
    const root = s.find(t * 16 + f);
    if (!men.has(root)) { men.set(root, Array(p.seats).fill(0)); who.set(root, 0); }
    men.get(root)[seat] += aide ? 0 : elder ? 2 : role === MAYOR ? s.info.get(root).markets : 1; // the elder counts as two, a reeve as its banners, a mason or a hog as none
    if (!aide) who.set(root, who.get(root) | (1 << seat));
  }
  return { ...s, men, who, rule: p.rule, forts: new Set((p.manors || []).map((m) => s.find(m.at))) };
}
/** The features already laid that feature f of a tile laid at x, y would join. */
function touching(p, R, x, y, k, r, f) {
  const g = gridOf(p.laid), out = [];
  if (KINDS[k].fount) return out;
  for (const b of KINDS[k].ports[f]) {
    const i = (b + 3 * r) % 12, e = (i / 3) | 0, o = g.get(key(x + DX[e], y + DY[e]));
    if (o === undefined) continue;
    const [, , ok, or] = p.laid[o];
    if (KINDS[ok].fount) continue;
    const nf = featAt(ok, or, ((e + 2) % 4) * 3 + 2 - (i % 3));
    if (nf >= 0) out.push(R.find(o * 16 + nf)); // a split edge's middle joins nothing
  }
  return out;
}
/** The feature a steward on feature f of a tile laid at x, y would join: is anyone in it already? */
const claimed = (p, R, x, y, k, r, f) => touching(p, R, x, y, k, r, f).some((root) => R.men.has(root));
/** Where this seat's mason (a lane or town) or hog (a meadow) may go on a tile laid here: a feature that joins one the
 *  seat already has a steward in. */
export function aidesOf(p, R, x, y, k, r, hog = false) {
  if (p.rule.wyrm && KINDS[k].hill) return [];
  return KINDS[k].feats.flatMap((F, f) => ((hog ? F.kind === "meadow" && p.rule.meadows : F.kind === "lane" || F.kind === "town")
    && touching(p, R, x, y, k, r, f).some((root) => (R.who.get(root) >> p.seat) & 1) ? [f] : []));
}
/** Does a tile laid here add to a lane or town that holds this seat's mason? */
function byMason(p, R, x, y, k, r) {
  const at = new Set(p.men.filter((m) => m[2] === p.seat && m[5] === MASON).map(([t, f]) => R.find(t * 16 + f)));
  return at.size > 0 && KINDS[k].feats.some((F, f) => (F.kind === "lane" || F.kind === "town") && touching(p, R, x, y, k, r, f).some((root) => at.has(root)));
}
/** The features of a tile laid here that a steward may go to: unclaimed, a meadow only when meadows are on, never a
 *  river, and an orchard only for a keeper. keeper: the features a keeper may go to instead (a well or an orchard). */
export function freeOf(p, R, x, y, k, r, keeper = false) {
  if (p.rule.wyrm && KINDS[k].hill) return []; // the wyrm's own tile: nothing may be sent there
  return KINDS[k].feats.flatMap((F, f) => {
    if (F.kind === "river" || (keeper ? F.kind !== "well" && F.kind !== "orchard" : F.kind === "orchard" || (F.kind === "meadow" && !p.rule.meadows))) return [];
    if (F.kind === "meadow" && p.barns?.length) { const barns = granaries(p, R); if (touching(p, R, x, y, k, r, f).some((root) => barns.has(root))) return []; }
    return claimed(p, R, x, y, k, r, f) ? [] : [f];
  });
}
const isRiver = (k) => KINDS[k].edge.includes(RIVER);
/** Where a river tile laid against edge inn sends the river on: each other river edge, and its turn (0 straight on,
 *  1 right, 3 left). None for a pond, two for the fork. */
const outsOf = (k, r, inn) => KINDS[k].feats.find((F) => F.kind === "river").edges.map((b) => (b + r) % 4).filter((e) => e !== inn).map((e) => [e, (e - (inn + 2) + 4) % 4]);
/** Every place and turn a kind can be laid in this position: a river tile only at the river's open end, never turning
 *  the same way as the last bend. */
function where(p, k) {
  if (!isRiver(k)) return placements(p.laid, k);
  const taken = new Set(p.laid.map(([x, y]) => `${x},${y}`));
  // the second river's branches never meet: no branch may run into a laid tile or another branch's open end
  return p.mouths.flatMap(([x, y, inn, bend]) => ROTS[k].flatMap((r) => (fits(p.laid, x, y, k, r) && edgeOf(k, r, inn) === RIVER
    && outsOf(k, r, inn).every(([e, turn]) => (turn === 0 || turn !== bend) && !taken.has(`${x + DX[e]},${y + DY[e]}`) && !p.mouths.some(([mx, my]) => mx === x + DX[e] && my === y + DY[e]))
    ? [{ at: [x, y], rot: r }] : [])));
}

/** A piece goes home: whichever it is, its seat has it back, and the sprite stays on its tile alone. */
function drop(p, i) {
  const [t, f, s, keeper, elder, aide, role] = p.men[i];
  if (role === SHADE) p.shade[s] = true; else if (role === SHOW) p.show[s] = true; else if (role === MAYOR) p.mayor[s] = true; else if (role === CART) p.cart[s] = true; else if (aide === MASON) p.mason[s] = true; else if (aide === HOG) p.hog[s] = true; else if (elder) p.elder[s] = true; else if (keeper) p.keeper[s] = true; else p.home[s]++;
  p.men.splice(i, 1);
  if (p.sprite && p.sprite[0] === t && p.sprite[1] === f) p.sprite = [t, -1];
  return [t, f, s, aide || 0];
}
/** Masons and hogs left in a feature with none of their seat's stewards go home. */
function strays(p) {
  const R = regions(p), out = [];
  for (let i = p.men.length - 1; i >= 0; i--) { const [t, f, s, , , aide] = p.men[i]; if (aide && !(R.men.get(R.find(t * 16 + f))?.[s] > 0)) out.push(drop(p, i)); }
  return out;
}
/** The steward the sprite stands by, if any. */
const fairyMan = (p) => (p.sprite && p.sprite[1] >= 0 ? p.men.find(([t, f]) => t === p.sprite[0] && f === p.sprite[1]) : undefined);
/** Where the wyrm may step now: a laid tile beside it, not yet on this hunt's path and not the sprite's. */
export function steps(p) {
  if (!p.hunt) return [];
  const [x, y] = p.laid[p.wyrm], seen = new Set(p.hunt.path), fay = p.sprite ? p.sprite[0] : -1;
  return [0, 1, 2, 3].filter((d) => { const o = tileAt(p, x + DX[d], y + DY[d]); return o >= 0 && !seen.has(o) && o !== fay && !(p.city && o < COUNT_KINDS.length); }); // never into the walled city
}
/** The far features a steward may go to through a stone ring on a tile laid here: on any other tile laid (but the wyrm's),
 *  no one in it and not finished (a meadow never is). keeper: the wells and orchards instead. */
export function farOf(p, x, y, k, r, keeper = false) {
  const R = regions({ ...p, laid: [...p.laid, [x, y, k, r]] }), out = [];
  for (let o = 0; o < p.laid.length; o++) {
    if (o === p.wyrm) continue;
    KINDS[p.laid[o][2]].feats.forEach((F, f) => {
      if (F.kind === "river" || (keeper ? F.kind !== "well" && F.kind !== "orchard" : F.kind === "orchard" || (F.kind === "meadow" && !p.rule.meadows))) return;
      const root = R.find(o * 16 + f);
      if (F.kind === "meadow" && p.barns?.length && granaries(p, R).has(root)) return;
      if (!R.men.has(root) && (F.kind === "meadow" || R.info.get(root).open > 0)) out.push([o, f]);
    });
  }
  return out;
}
/** The fields that hold a granary, by root. */
const granaries = (p, R) => new Set(p.barns.map(([t, f]) => R.find(t * 16 + f)));
/** A tile's four corners as its two ports each (north-west, north-east, south-east, south-west), and where the three
 *  other tiles meeting there lie, with the two ports each has at that corner. */
const CORNERS = [[0, 11], [2, 3], [5, 6], [8, 9]];
const ROUND = [[[0, -1, 3], [-1, -1, 2], [-1, 0, 1]], [[0, -1, 2], [1, -1, 3], [1, 0, 0]], [[1, 0, 3], [1, 1, 0], [0, 1, 1]], [[0, 1, 0], [-1, 1, 1], [-1, 0, 2]]];
/** The corners of a tile laid here where a granary may go: four tiles meet, all four field there, and that field holds
 *  no granary. Each as [corner, the tile's field there]. */
export function corners(p, x, y, k, r) {
  if (!p.rule.meadows || KINDS[k].fount) return [];
  const meadow = (kk, rr, i) => KINDS[kk].feats[featAt(kk, rr, i)]?.kind === "meadow", out = [];
  let R = null;
  for (let c = 0; c < 4; c++) {
    if (!CORNERS[c].every((i) => meadow(k, r, i))) continue;
    if (!ROUND[c].every(([dx, dy, cc]) => { const o = tileAt(p, x + dx, y + dy); return o >= 0 && CORNERS[cc].every((i) => meadow(p.laid[o][2], p.laid[o][3], i)); })) continue;
    const f = featAt(k, r, CORNERS[c][0]);
    R ??= regions({ ...p, laid: [...p.laid, [x, y, k, r]] });
    if (!granaries(p, R).has(R.find(p.laid.length * 16 + f))) out.push([c, f]);
  }
  return out;
}
/** The holes a fountain square may fill: empty cells with a tile on all four sides. */
export const holes = (laid) => spots(laid).filter(([x, y]) => [0, 1, 2, 3].every((e) => gridOf(laid).has(key(x + DX[e], y + DY[e]))) && pious(laid, x, y, FOUNT));
/** May this seat lay its fountain square now: it has it, the river is laid, and there is a hole. */
const fountOk = (p) => !!p.fount && p.fount[p.seat] && !(p.river > 0) && holes(p.laid).length > 0;
/** On one tile, the features joined to feature g for a cart: a lane's gate town, the chapel a lane ends at, the other
 *  lanes of a crossing, a town's gated lanes, a chapel's lanes. */
function links(K, g) {
  const F = K.feats[g], ends = K.feats.flatMap((G, h) => (G.kind === "lane" && G.edges.length === 1 && G.gate < 0 ? [h] : [])), well = K.feats.findIndex((G) => G.kind === "well");
  if (F.kind === "lane") {
    const out = F.gate >= 0 ? [F.gate] : [];
    if (F.edges.length === 1 && F.gate < 0) { if (well >= 0) out.push(well); else if (ends.length >= 2) out.push(...ends.filter((h) => h !== g)); }
    return out;
  }
  if (F.kind === "town") return K.feats.flatMap((G, h) => (G.kind === "lane" && G.gate === g ? [h] : []));
  if (F.kind === "well") return ends;
  return [];
}
/** Where a cart that stood at [t, f] may go once its feature has scored: a feature joined to it, unfinished, with no
 *  one in it, not on the wyrm's tile. One [tile, feature] for each such feature. */
export function rolls(p, [t0, f0]) {
  const R = regions(p), root = R.find(t0 * 16 + f0), seen = new Set([root]), out = [];
  const add = (o, h) => {
    const G = KINDS[p.laid[o][2]].feats[h];
    if (o === p.wyrm || !G || !(G.kind === "lane" || G.kind === "town" || G.kind === "well")) return;
    const r2 = R.find(o * 16 + h);
    if (seen.has(r2)) return;
    seen.add(r2);
    if (!R.men.has(r2) && R.info.get(r2).open > 0) out.push([o, h]);
  };
  for (const c of R.info.get(root).cells) {
    const [x, y, k, r] = p.laid[c], K = KINDS[k];
    K.feats.forEach((F, g) => {
      if (R.find(c * 16 + g) !== root) return;
      for (const h of links(K, g)) add(c, h);
      for (let e = 0; e < 4; e++) {
        const o = tileAt(p, x + DX[e], y + DY[e]);
        if (o < 0) continue;
        const [, , ok, or] = p.laid[o];
        if (K.fount) { for (let q = 0; q < 3; q++) add(o, featAt(ok, or, ((e + 2) % 4) * 3 + q)); } // the square: its four neighbours
        else if (KINDS[ok].fount && F.edges?.includes((e - r + 4) % 4) && F.kind !== "meadow") add(o, 0); // a lane or town to the square
      }
    });
  }
  return out;
}

/** The stewards a lady on a tile laid here may send home: those in the town her town joins. */
export function oustOf(p, R, x, y, k, r) {
  const L = KINDS[k].lady;
  if (L === undefined) return [];
  const roots = touching(p, R, x, y, k, r, L);
  return p.men.filter(([t, f, , , , aide]) => !aide && roots.includes(R.find(t * 16 + f))).map(([t, f]) => [t, f]);
}

/** The towers a tower piece may go on: every footing laid with no steward on top (and the new tile's, as tile `fresh`). */
export function rising(p, fresh = -1) {
  const out = [];
  p.laid.forEach(([, , k], o) => { if (KINDS[k].tower && !p.tops.some(([x]) => x === o)) out.push(o); });
  if (fresh >= 0) out.push(fresh);
  return out;
}
/** The tiles a tower at height h reaches: its own and h tiles each way along the four lines, over gaps and other towers. */
export function reach(p, o, h = p.tall[o] || 0) {
  const [x, y] = p.laid[o], out = [o];
  for (let d = 0; d < 4; d++) for (let n = 1; n <= h; n++) { const q = tileAt(p, x + DX[d] * n, y + DY[d] * n); if (q >= 0) out.push(q); }
  return out;
}
/** Who a tower just raised may take: any steward, elder or keeper in its reach ([tile, feature]), or one on top of a
 *  tower there ([tile, -1]). Masons and hogs are never taken. */
export function prey(p, o) {
  const at = new Set(reach(p, o));
  return [...p.men.filter(([t, , , , , aide]) => !aide && at.has(t)).map(([t, f]) => [t, f]), ...p.tops.filter(([t]) => at.has(t)).map(([t]) => [t, -1])];
}
/** A piece comes back to its seat: 0 a steward, 1 an elder, 2 a keeper, 3 a reeve, 4 a cart. */
function back(p, s, piece) { if (piece === 6) p.show[s] = true; else if (piece === 5) p.shade[s] = true; else if (piece === 3) p.mayor[s] = true; else if (piece === 4) p.cart[s] = true; else if (piece === 1) p.elder[s] = true; else if (piece === 2) p.keeper[s] = true; else p.home[s]++; }
/** A piece is away from its seat (on top of a tower, or held). */
function away(p, s, piece) { if (piece === 6) p.show[s] = false; else if (piece === 5) p.shade[s] = false; else if (piece === 3) p.mayor[s] = false; else if (piece === 4) p.cart[s] = false; else if (piece === 1) p.elder[s] = false; else if (piece === 2) p.keeper[s] = false; else p.home[s]--; }
/** A copy of a position that the next step may change. */
function own(before) {
  const p = { ...before, men: before.men.map((x) => [...x]), score: [...before.score], home: [...before.home], row: [...before.row], bag: [...before.bag], spare: [...before.spare], gone: [...before.gone] };
  for (const k of ["keeper", "elder", "mason", "hog", "aside", "mayor", "cart", "barn", "fount", "coda", "spans", "manor", "shade"]) if (p[k]) p[k] = [...p[k]];
  if (p.herd) { p.herd = p.herd.map((h) => h && [h[0], h[1], [...h[2]]]); p.fold = [...p.fold]; }
  if (p.acts) { p.acts = [...p.acts]; p.show = [...p.show]; p.stacks = Object.fromEntries(Object.entries(p.stacks).map(([u, st]) => [u, [...st]])); }
  if (p.manors) p.manors = p.manors.map((x) => ({ ...x }));
  if (p.sale) p.sale = { ...p.sale, tiles: [...p.sale.tiles], hand: [...p.sale.hand], row: [...p.sale.row], lay: [...p.sale.lay], asked: [...p.sale.asked] };
  if (p.barns) p.barns = p.barns.map((x) => [...x]);
  if (p.crown) p.crown = p.crown.map((c) => c && [...c]);
  if (p.city) p.city = { ...p.city, men: p.city.men.map((x) => [...x]) };
  if (p.ward) p.ward = { ...p.ward, list: p.ward.list.map((x) => [...x]), out: [...p.ward.out], moved: p.ward.moved.map((x) => [...x]) };
  if (p.roll) p.roll = { ...p.roll, list: p.roll.list.map((x) => [...x]) };
  if (p.goods) p.goods = p.goods.map((g) => [...g]);
  if (p.hunt) p.hunt = { ...p.hunt, path: [...p.hunt.path] };
  if (p.tall) { p.tall = { ...p.tall }; p.tops = p.tops.map((x) => [...x]); p.stones = [...p.stones]; p.jail = p.jail.map((j) => j.map((x) => [...x])); }
  return p;
}
/** Seat s takes the piece at c ([tile, feature], or [tile, -1] on top of a tower): its own goes home, another's is held.
 *  Masons and hogs left with none of their seat's stewards go home; two seats holding one of each other's swap at once. */
function capture(p, s, [t, f], events) {
  let o, piece;
  if (f < 0) { const i = p.tops.findIndex(([x]) => x === t); [, o, piece] = p.tops[i]; p.tops.splice(i, 1); }
  else {
    const i = p.men.findIndex(([mt, mf]) => mt === t && mf === f), m = p.men[i];
    o = m[2]; piece = m[6] === SHADE ? 5 : m[6] === SHOW ? 6 : m[6] === MAYOR ? 3 : m[6] === CART ? 4 : m[4] ? 1 : m[3] ? 2 : 0;
    p.men.splice(i, 1);
    if (p.sprite && p.sprite[0] === t && p.sprite[1] === f) p.sprite = [t, -1];
  }
  if (o === s) back(p, o, piece); else p.jail[s].push([o, piece]);
  const lost = f >= 0 ? strays(p).length : 0;
  events.push({ kind: "capture", seat: s, of: o, piece, top: f < 0, at: [p.laid[t][0], p.laid[t][1]], strays: lost });
  // each owner takes back its best: an elder before a keeper before a steward
  const best = (j, o2) => { let i = -1; for (const q of [1, 3, 4, 2, 0]) if (i < 0) i = j.findIndex(([x, y]) => x === o2 && y === q); return j.splice(i, 1)[0][1]; };
  for (let a = 0; a < p.seats; a++) for (let b = a + 1; b < p.seats; b++) {
    while (p.jail[a].some(([x]) => x === b) && p.jail[b].some(([x]) => x === a)) { back(p, a, best(p.jail[b], a)); back(p, b, best(p.jail[a], b)); events.push({ kind: "swap", seats: [a, b] }); }
  }
}

/** What a feature is worth: finished ("done"), at half, at one a tile, or nothing. A meadow by the towns it feeds.
 *  R.rule says which scores (gates, fields, scoring); with none, our own. Older scoring scores meadows by the town
 *  instead (see tally), so a meadow on its own is worth only its wells there, and only with our fields. */
export function worth(R, i, how) {
  const rule = R.rule || {}, ours = rule.fields !== "original", older = rule.scoring === "older";
  if (i.kind === "meadow") { const done = ripe(R, i.towns), forts = R.forts ? i.towns.filter((t) => R.forts.has(t)).length : 0; return (older ? 0 : (ours ? 2 : 3) * done + forts) + (ours ? i.wells : 0) + (i.herds ? done : 0); } // a manor counts as a finished town and one more
  const pair = older && i.kind === "town" && i.tiles === 2;
  // with taverns and great halls: a lane with a tavern scores 2 a tile, a town with a great hall 3 a tile and banner, both only when finished
  const inn = rule.taverns && i.kind === "lane" && i.inns > 0, hall = rule.taverns && i.kind === "town" && i.halls > 0;
  // under siege: a town scores 1 less a tile and banner when finished (2 with a great hall), and nothing when not
  const sieged = rule.siege && i.kind === "town" && i.sieges > 0;
  const full = i.kind === "lane" ? i.tiles * (inn || (rule.gates !== false && i.gates.length >= 2) ? 2 : 1) : i.kind === "town" ? (sieged ? (hall ? 2 : 1) : hall ? 3 : pair ? 1 : 2) * (i.tiles + i.markets) : i.tiles;
  if (how === "done") return full + (i.kind === "well" ? 3 * (i.vines || 0) : 0); // vines round a finished chapel: 3 each
  if (inn || hall || sieged) return 0;
  if (how === "half") return Math.floor(full / 2);
  if (how === "tile") return i.kind === "town" ? i.tiles + i.markets : i.tiles;
  return 0;
}
/** The finished towns among a field's, a town under siege counted twice. */
export function ripe(R, towns) {
  return towns.reduce((n, t) => { const j = R.info.get(t); return n + (j.open !== 0 ? 0 : R.rule?.siege && j.sieges > 0 ? 2 : 1); }, 0);
}
/** The feature scores for whoever has most stewards in it, and its stewards come home. */
function award(p, R, root, points, events, when) {
  let counts = R.men.get(root), top = Math.max(...counts), winners = top > 0 ? counts.flatMap((n, s) => (n === top ? [s] : [])) : [], i = R.info.get(root); // a reeve with no banner wins nothing
  if (p.rule.flock && winners.length > 1) { // a tie: those tied with a steward on a knoll of it win alone
    const up = winners.filter((s) => p.men.some(([t, f, o, , , aide]) => o === s && !aide && KINDS[p.laid[t][2]].knoll && R.find(t * 16 + f) === root));
    if (up.length) winners = up;
  }
  for (const s of winners) p.score[s] += points;
  if (p.acts) for (const [t, f, o, , , , role] of p.men) if (role === SHOW && R.find(t * 16 + f) === root) { // the showman: 2 for each pavilion or green round it, won or lost
    const n = fairNear(p, t);
    if (n) { p.score[o] += 2 * n; events.push({ kind: "score", what: "showman", seats: [o], points: 2 * n, when, done: false, cells: [[p.laid[t][0], p.laid[t][1]]] }); }
  }
  // the sprite's steward: 3 for its seat, most or not; the steward comes home and the sprite stays on its tile
  const fay = fairyMan(p);
  if (fay && R.find(fay[0] * 16 + fay[1]) === root) {
    p.score[fay[2]] += 3;
    p.sprite = [fay[0], -1];
    events.push({ kind: "score", what: "sprite", seats: [fay[2]], points: 3, when, done: false, cells: [[p.laid[fay[0]][0], p.laid[fay[0]][1]]] });
  }
  // a hog in a field its seat scores: 1 more for each finished town the field touches
  const hogs = i.kind === "meadow" && p.hog && p.rule.scoring !== "older" ? winners.filter((s) => p.men.some(([t, f, o, , , aide]) => o === s && aide === HOG && R.find(t * 16 + f) === root)) : [];
  const fed = hogs.length ? ripe(R, i.towns) : 0;
  for (const s of hogs) p.score[s] += fed;
  p.men = p.men.filter(([t, f, s, keeper, elder, aide, role]) => { if (R.find(t * 16 + f) !== root) return true; if (role === SHADE) p.shade[s] = true; else if (role === SHOW) p.show[s] = true; else if (role === MAYOR) p.mayor[s] = true; else if (role === CART) p.cart[s] = true; else if (aide === MASON) p.mason[s] = true; else if (aide === HOG) p.hog[s] = true; else if (elder) p.elder[s] = true; else if (keeper) p.keeper[s] = true; else p.home[s]++; return false; });
  if (points > 0 && winners.length) events.push({ kind: "score", what: i.kind, seats: winners, points, when, done: i.kind !== "meadow" && i.open === 0, cells: i.cells.map((t) => [p.laid[t][0], p.laid[t][1]]) });
  if (fed > 0) events.push({ kind: "score", what: "hog", seats: hogs, points: fed, when, done: false, cells: i.cells.map((t) => [p.laid[t][0], p.laid[t][1]]) });
}
/** After a tile is laid: the lanes and towns on it that it finished, and the wells it surrounded, score now. */
function close(p, t, events) {
  const R = regions(p), [x, y, k] = p.laid[t], roots = [], moved = [];
  KINDS[k].feats.forEach((F, f) => { if (F.kind === "lane" || F.kind === "town") { const r = R.find(t * 16 + f); if (!roots.includes(r)) roots.push(r); } });
  for (const o of p.rowed || []) KINDS[p.laid[o][2]].feats.forEach((F, f) => { if (F.kind === "lane") { const r = R.find(o * 16 + f); if (!roots.includes(r)) roots.push(r); } }); // a boat moved: the roads at its lake
  if (p.rowed) p.rowed = null;
  for (const [dx, dy] of [[0, 0], ...RING]) {
    const o = tileAt(p, x + dx, y + dy);
    if (o >= 0) KINDS[p.laid[o][2]].feats.forEach((F, w) => { if (F.kind === "well" || F.kind === "orchard") roots.push(R.find(o * 16 + w)); });
  }
  const scored = [], beaten = p.rule.hermit ? duels(p, R, roots) : [];
  for (const root of roots) {
    const i = R.info.get(root);
    if (R.forts.has(root)) continue; // a manor scores nothing itself
    if (i.open === 0 && !scored.some((x) => x.root === root)) scored.push({ root, points: worth(R, i, "done"), cells: i.cells });
    // a finished town's goods go to whoever laid the tile that finished it
    if (p.goods && i.kind === "town" && i.open === 0 && i.wares.some((n) => n > 0)) {
      i.wares.forEach((n, w) => { p.goods[p.seat][w] += n; });
      events.push({ kind: "goods", seat: p.seat, wares: [...i.wares], cells: i.cells.map((c) => [p.laid[c][0], p.laid[c][1]]) });
    }
    // the crown (a town) or the bandit (a lane) to whoever finished one of more tiles than the one that holds it
    if (p.crown && i.open === 0) {
      const w = i.kind === "town" ? 0 : 1, c = p.crown[w];
      if (!c || i.tiles > c[1]) { p.crown[w] = [p.seat, i.tiles]; events.push({ kind: "crown", what: i.kind, seat: p.seat, size: i.tiles, cells: i.cells.map((x) => [p.laid[x][0], p.laid[x][1]]) }); }
    }
    if (i.open === 0 && R.men.has(root)) {
      if (p.cart) for (const [ct, cf, cs, , , , role] of p.men) if (role === CART && R.find(ct * 16 + cf) === root) moved.push([cs, ct, cf]);
      award(p, R, root, worth(R, i, "done"), events, "now");
    }
  }
  for (const [root, cell] of beaten) { // hermitages: the challenged steward still out goes home with nothing
    const seats = p.men.filter(([mt, mf]) => R.find(mt * 16 + mf) === root).map((m) => m[2]);
    if (!seats.length) continue;
    award(p, R, root, 0, events, "now");
    events.push({ kind: "duel", seats: [...new Set(seats)], cells: [cell] });
  }
  if (p.manors?.some((m) => !m.done)) lords(p, scored, events);
  if (p.herd) for (const root of new Set(p.herd.flatMap((h) => (h ? [R.find(h[0] * 16 + h[1])] : [])))) if (fenced(p, R, root)) penFlock(p, R, root, events); // a field closed all round: its flocks score
  return moved;
}
/** Hermitages: each chapel or hermitage with a steward finished now beats the one of the other sort beside it that has
 *  a steward and is not finished: [its root, its cell] for each one beaten. Both finished at once: no one is beaten. */
function duels(p, R, roots) {
  const out = [];
  for (const root of new Set(roots)) {
    const i = R.info.get(root);
    if (i.kind !== "well" || i.open !== 0 || !R.men.has(root)) continue;
    const t = i.cells[0], [x, y, k] = p.laid[t], h = HOLY[k];
    for (const [dx, dy] of RING) {
      const o = tileAt(p, x + dx, y + dy);
      if (o < 0 || HOLY[p.laid[o][2]] !== 3 - h) continue;
      const w = KINDS[p.laid[o][2]].feats.findIndex((F) => F.kind === "well"), r = R.find(o * 16 + w), j = R.info.get(r);
      if (j.open !== 0 && R.men.has(r) && !out.some(([b]) => b === r)) out.push([r, [x + dx, y + dy]]);
    }
  }
  return out;
}
/** The six cells round a manor: its two tiles and the two beside each along its length. */
function zone(p, m) {
  const [a, b] = m.cells.map((c) => p.laid[c]), dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]), out = [];
  for (const [x, y] of [a, b]) for (const d of [-1, 0, 1]) out.push(key(x + d * dy, y + d * dx));
  return new Set(out);
}
/** Manors built on an earlier turn score what the most valuable feature finished now within their six cells scores, for
 *  their seat, and their steward comes home; a manor in reach of one that just scored scores the same, and so on. */
function lords(p, scored, events) {
  const at = (c) => key(p.laid[c][0], p.laid[c][1]);
  let wave = p.manors.filter((m) => !m.done && m.born < p.tick).map((m) => { const z = zone(p, m), best = scored.filter((x) => x.cells.some((c) => z.has(at(c)))).reduce((a, x) => Math.max(a, x.points), 0); return [m, best]; }).filter(([, v]) => v > 0);
  while (wave.length) {
    for (const [m, v] of wave) { m.done = true; p.score[m.seat] += v; p.home[m.seat]++; events.push({ kind: "score", what: "manor", seats: [m.seat], points: v, when: "now", done: false, cells: m.cells.map((c) => [p.laid[c][0], p.laid[c][1]]) }); }
    const fresh = wave;
    wave = p.manors.filter((m) => !m.done && m.born < p.tick).flatMap((m) => { const z = zone(p, m), hit = fresh.filter(([o]) => o.cells.some((c) => z.has(at(c)))); return hit.length ? [[m, Math.max(...hit.map(([, v]) => v))]] : []; });
  }
}
/** Stewards in a field joined to a granary's: 1 a finished town to whoever has most there, and home. */
function fed(p, events) {
  const R = regions(p), barns = granaries(p, R);
  for (const root of [...R.men.keys()]) if (barns.has(root)) { const i = R.info.get(root); award(p, R, root, i.towns.filter((t) => R.info.get(t).open === 0).length, events, "now"); }
}
/** At the end: each granary scores 4 a finished town of its field, for its seat. */
function reaped(p, events) {
  const R = regions(p);
  for (const [t, f, s] of p.barns) {
    const i = R.info.get(R.find(t * 16 + f)), points = GRANARY * ripe(R, i.towns) + i.towns.filter((tw) => R.forts.has(tw)).length;
    if (!points) continue;
    p.score[s] += points;
    events.push({ kind: "score", what: "granary", seats: [s], points, when: "end", done: false, cells: i.cells.map((x) => [p.laid[x][0], p.laid[x][1]]) });
  }
}
/** At the end: the crown scores 1 a finished town, the bandit 1 a finished lane. */
function crowned(p, events) {
  const R = regions(p);
  p.crown.forEach((c, w) => {
    if (!c) return;
    const kind = w ? "lane" : "town", n = [...R.info.entries()].filter(([r, i]) => i.kind === kind && i.open === 0 && !R.forts.has(r)).length;
    if (!n) return;
    p.score[c[0]] += n;
    events.push({ kind: "score", what: w ? "bandit" : "crown", seats: [c[0]], points: n, when: "end", done: false, cells: [] });
  });
}
/** At the end: the most of each good scores 10, every seat level for the most scoring it. */
function market(p, events) {
  for (let w = 0; w < 3; w++) {
    const top = Math.max(...p.goods.map((g) => g[w]));
    if (top <= 0) continue;
    const seats = p.goods.flatMap((g, s) => (g[w] === top ? [s] : []));
    for (const s of seats) p.score[s] += GOODS;
    events.push({ kind: "score", what: "goods", ware: w, seats, points: GOODS, when: "end", done: false, cells: [] });
  }
}
/** Older scoring, at the end: each finished town pays 4 to whoever has most stewards in all the meadows that touch it. */
function byTown(p, R, events, when) {
  const fed = new Map();
  for (const [root, counts] of R.men) {
    const i = R.info.get(root);
    if (i.kind !== "meadow") continue;
    for (const t of i.towns) if (R.info.get(t).open === 0) {
      if (!fed.has(t)) fed.set(t, Array(p.seats).fill(0));
      counts.forEach((n, s) => { fed.get(t)[s] += n; });
    }
  }
  for (const [t, counts] of fed) {
    const top = Math.max(...counts), winners = counts.flatMap((n, s) => (n === top ? [s] : [])), pts = 4 * ripe(R, [t]);
    for (const s of winners) p.score[s] += pts;
    events.push({ kind: "score", what: "meadow", seats: winners, points: pts, when, done: false, cells: R.info.get(t).cells.map((x) => [p.laid[x][0], p.laid[x][1]]) });
  }
}
/** Every claimed feature scores (unfinished ones as `how` says, meadows in full) and every steward comes home. */
function tally(p, how, events, when) {
  if (when === "end" && p.acts) curtain(p, events);
  const R = regions(p);
  if (p.rule.scoring === "older" && when === "end") byTown(p, R, events, when);
  for (const root of R.men.keys()) { const i = R.info.get(root); award(p, R, root, worth(R, i, i.open === 0 ? "done" : how), events, when); }
  p.men = [];
  if (p.city) p.city = { ...p.city, men: [] };
  if (p.sprite) p.sprite = [p.sprite[0], -1];
  p.home = Array(p.seats).fill(p.rule.stewards);
  if (p.manors) for (const m of p.manors) if (!m.done) p.home[m.seat]--; // a manor's steward stays in it
  if (p.keeper) p.keeper = Array(p.seats).fill(true);
  if (p.elder) p.elder = Array(p.seats).fill(true);
  if (p.mason) { p.mason = Array(p.seats).fill(true); p.hog = Array(p.seats).fill(true); }
  if (p.mayor) { p.mayor = Array(p.seats).fill(true); p.cart = Array(p.seats).fill(true); }
  if (p.show) p.show = Array(p.seats).fill(true);
  // stewards on top of towers stay there, and prisoners stay held
  if (p.tops) { for (const [, s, piece] of p.tops) away(p, s, piece); for (const j of p.jail) for (const [s, piece] of j) away(p, s, piece); }
}
/** Fill the row of tiles to choose from; a tile that fits nowhere is set aside and a spare takes its place (or, with
 *  no spare left, the next from the bag), so that the bag still gives every seat the same number of turns. */
function refill(p, events) {
  for (;;) {
    // while the river is being laid, its tiles come one at a time
    while (p.row.length < (p.river > 0 ? 1 : p.rule.choice) && p.bag.length) p.row.push(p.bag.pop());
    // no wyrm yet: a tile with a wyrm is set aside until a smoking hill is laid
    const early = p.aside && p.wyrm === null ? p.row.findIndex((k) => KINDS[k].wyrm) : -1;
    if (early >= 0) { const [k] = p.row.splice(early, 1); p.aside.push(k); events.push({ kind: "aside", tile: k }); continue; }
    const bad = p.row.findIndex((k) => !where(p, k).length && !(p.spans && p.spans[p.seat] > 0 && !isRiver(k) && bridgings(p, k).length));
    if (bad < 0) return;
    const [k] = p.row.splice(bad, 1);
    p.gone.push(k);
    if (isRiver(k)) p.river--;
    events.push({ kind: "discard", tile: k });
    if (p.spare.length) p.row.push(p.spare.pop());
  }
}
/** Points every seat but the last in turn order starts with, in a game of one season with the head start on (seasons have their own fix). */
export const HEAD = 3;
/** Hidden tiles that replace tiles set aside. */
export const SPARE = 6;
export const tilesLeft = (p) => p.bag.length + p.row.length;
export const pointsOf = (p, s) => p.score[s];

const canon = (m) => JSON.stringify(Object.keys(m).sort().map((k) => [k, m[k]]));

export const tile = {
  id: "tile", version: "5",
  options: { style: { values: ["classic", "ours", "custom"], normal: "classic" }, seats: { values: [2, 3, 4, 5], normal: 2 }, ...SWITCHES },
  setup(o, dice) {
    const rule = SETS[o.style] ? { ...SETS[o.style], ...Object.fromEntries(ADDONS.map((k) => [k, false])), ...Object.fromEntries(OPEN[o.style].map((k) => [k, o[k] ?? SWITCHES[k].normal])) } : Object.fromEntries(Object.keys(SWITCHES).map((k) => [k, o[k] ?? SWITCHES[k].normal]));
    const M = MIXES[rule.mix], planted = rule.gardens || rule.abbey;
    // the gardens first, as the box has them; our orchards then turn what plain tiles are left
    // the taverns and great halls go in the box first, then the gardens, then our orchards
    // and the traders' tiles with them
    const boxed = [rule.taverns && withTaverns, rule.traders && withTraders, rule.wyrm && withWyrm, rule.tower && withTowers, rule.reeve && withReeves, rule.crown && withCrown, rule.fair && withFairs, rule.siege && withSieges, rule.hermit && withHermits, rule.boat && withLakes, rule.flock && withFlocks, rule.tent && withTents].reduce((c, f) => (f ? f(c) : c), M.counts);
    const counts = planted ? [withGardens, withOrchards].reduce((c, f, i) => ([rule.gardens, rule.abbey][i] ? f(c) : c), boxed) : boxed;
    const order = planted || rule.taverns || rule.traders || rule.wyrm || rule.tower || rule.reeve || rule.crown || rule.fair || rule.siege || rule.hermit || rule.boat || rule.flock || rule.tent ? evenOrder(counts) : M.order, full = rule.length === "full", first = dice.below(o.seats);
    // the river: its source is the start tile (the usual start goes in the bag), its pond comes last, the rest first. The
    // second river: its fork first, its pond under the smoking hill last; with both, one spring and the first river's pond go back in the box
    const tiles = (list) => list.flatMap(([k, n]) => Array(n).fill(k)), wet = rule.river || rule.river2;
    const flow = [...(rule.river ? tiles(RIVER_KINDS.slice(1, -1)) : []), ...(rule.river2 ? tiles(RIVER2_KINDS.slice(2, -1)) : [])];
    const ends = rule.river2 ? [RIVER2_KINDS.at(-1)[0], ...dice.shuffle(flow), RIVER2_KINDS[1][0]] : rule.river ? [RIVER_KINDS.at(-1)[0], ...dice.shuffle(flow)] : [], extra = ends.length;
    // a bag of whole rounds stays whole rounds with the river in: a few fewer of the usual tiles
    const base = full ? boxed.reduce((a, b) => a + b, 0) - 1 + (wet && !rule.count ? 1 : 0) : LENGTHS[rule.length][o.seats - 2] - (extra % o.seats), total = base + extra;
    // the whole box: every tile but the start, and no spares (a tile that fits nowhere is set aside and the next drawn)
    const box = full ? counts.flatMap((c, k) => Array(c - (k === M.start && (!wet || rule.count) ? 1 : 0)).fill(k)) : Array.from({ length: base }, (_, i) => order[i % order.length]);
    const bag = [...dice.shuffle(box), ...ends], spare = full ? [] : dice.shuffle(Array.from({ length: SPARE }, (_, i) => order[(base + i) % order.length]));
    const start = wet ? RIVER_KINDS[0][0] : M.start;
    // the walled city instead of the start tile (which stays out of the box); with a river, its spring below the city
    const walled = rule.count ? [...COUNT_KINDS.map(([k, x, y]) => [x, y, k, 0]), ...(wet ? [[-1, 2, start, 0]] : [])] : [[0, 0, start, 0]];
    const p = { style: o.style, classic: o.style !== "ours", rule, seats: o.seats, total, bag, spare, row: [], laid: walled, men: [],
      ...(wet ? { river: extra, mouths: [rule.count ? [-1, 3, 0, 0] : [0, 1, 0, 0]] } : {}), ...(keeps(rule) ? { keeper: Array(o.seats).fill(true) } : {}), ...(elders(rule) ? { elder: Array(o.seats).fill(true) } : {}),
      ...(traders(rule) ? { mason: Array(o.seats).fill(true), hog: Array(o.seats).fill(true), goods: Array.from({ length: o.seats }, () => [0, 0, 0]), part: 0 } : {}),
      ...(wyrms(rule) ? { wyrm: null, sprite: null, aside: [], hunt: null } : {}),
      ...(towers(rule) ? { tall: {}, tops: [], stones: Array(o.seats).fill(STONES[o.seats]), jail: Array.from({ length: o.seats }, () => []), paid: false, grab: null } : {}),
      ...(reeves(rule) ? { mayor: Array(o.seats).fill(true), cart: Array(o.seats).fill(true), barn: Array(o.seats).fill(true), fount: Array(o.seats).fill(true), barns: [], roll: null, coda: null } : {}),
      ...(crowns(rule) ? { crown: [null, null] } : {}),
      ...(cities(rule) ? { city: { at: 0, men: [] }, ward: null } : {}), // the provost starts in the citadel
      ...(sieges(rule) ? { flee: null, fled: false } : {}),
      ...(rule.shade ? { shade: Array(o.seats).fill(true), wisp: null } : {}),
      ...(rule.boat ? { raft: null, rowed: null } : {}),
      ...(rule.flock ? { herd: Array(o.seats).fill(null), fold: [...FLOCK], luck: dice.below(2 ** 30), drove: null } : {}),
      ...(rule.tent ? { tent: null, acts: [...ACTS], stacks: {}, show: Array(o.seats).fill(true), ...(rule.flock ? {} : { luck: dice.below(2 ** 30) }) } : {}),
      ...(fairs(rule) ? { spans: Array(o.seats).fill(SPAN_STOCK(o.seats)), spanned: false, manor: Array(o.seats).fill(SPAN_STOCK(o.seats)), manors: [], hold: null, sale: null, bz: false, tick: 0 } : {}),
      score: Array.from({ length: o.seats }, (_, s) => (rule.head && rule.seasons === 1 && s !== (first + o.seats - 1) % o.seats ? HEAD : 0)), home: Array(o.seats).fill(rule.stewards), first, seat: first, turns: 0, round: 1, season: 1, lead: 0, gone: [], last: null, over: null };
    refill(p, []);
    return p;
  },
  turn: (p) => (p.over ? null : p.seat),
  /** Lay one of the row's tiles (pick), at a cell, turned rot times, with a steward on one of its features (put) or none (-1). */
  moves(p) {
    if (p.hunt) return steps(p).map((step) => ({ step })); // the wyrm's hunt: one step, by the seat whose step it is
    if (p.grab) return [{ capture: null }, ...prey(p, p.grab.tw).map((capture) => ({ capture }))]; // a tower just raised: whom it takes
    if (p.raft) return PAIRS[p.laid[p.raft.list[0]][2]].map((_, raft) => ({ raft })); // a lake's boat: which two roads it joins
    if (p.wisp) return [{ shade: null }, ...wisps(p).map((shade) => ({ shade }))]; // the shade: a second steward, or none
    if (p.drove) return [{ herd: "grow" }, { herd: "home" }]; // the herder's field grew: draw again, or score the flock
    if (p.ward) return wardMoves(p);
    if (p.hold) return [{ manor: true }, { manor: false }]; // a small town finished: a manor, or score it
    if (p.flee) return [{ flee: -1 }, ...p.flee.list.map((flee) => ({ flee }))]; // the end of a turn by a town under siege: a piece out, or none
    if (p.sale && p.sale.step !== "lay") return saleMoves(p);
    if (p.roll) return [{ roll: null }, ...rolls(p, p.roll.list[0].slice(1)).map((roll) => ({ roll }))]; // a cart whose feature scored: home, or on
    const R = regions(p), out = [], room = p.home[p.seat] > 0, ab = keeps(p.rule), kin = ab && p.keeper[p.seat], el = elders(p.rule), old = el && p.elder[p.seat], tr = traders(p.rule), wy = wyrms(p.rule), tw = towers(p.rule), rv = reeves(p.rule);
    const mv = (pick, at, rot, put, keeper = false, back = false, elder = false, mason = false, hog = false, x = {}) => ({ pick, at, rot, put, ...(ab ? { keeper, back } : {}), ...(el ? { elder } : {}), ...(tr ? { mason, hog } : {}), ...(wy ? { far: NONE, sprite: null, oust: null } : {}), ...(tw ? { tower: NONE, top: NONE } : {}), ...(rv ? { mayor: false, cart: false, barn: NONE } : {}), ...(bz ? { span } : {}), ...x });
    const mayor = rv && p.mayor[p.seat], cart = rv && p.cart[p.seat], barn = rv && p.barn[p.seat];
    const onTo = (kinds) => (put, k) => kinds.includes(KINDS[k].feats[put].kind);
    // towers: a tower piece on any tower not yet topped (the new tile's own footing too), or a steward or elder on top of one
    const open = tw ? rising(p) : [], tops = open.filter((o) => p.tall[o] > 0 && o !== p.wyrm), up = tw && p.stones[p.seat] > 0;
    // the sprite may move to any of the seat's stewards but the one it stands by
    const fays = wy ? p.men.filter(([t, f, o, , , aide]) => o === p.seat && !aide && !(p.sprite && p.sprite[0] === t && p.sprite[1] === f)).map(([t, f]) => [t, f]) : [];
    // the fountain square: laid instead of a tile from the row, into any hole (and all a seat may do in the last round)
    const hands = [...p.row.map((k, pick) => [k, pick]).filter(([k, pick]) => p.row.indexOf(k) === pick), ...(rv && fountOk(p) ? [[FOUNT, NONE]] : [])];
    const bz = fairs(p.rule), bridging = bz && p.spans[p.seat] > 0 && !p.spanned;
    let span = null;
    const lay = (p, R, k, pick, at, rot) => {
        out.push(mv(pick, at, rot, NONE));
        if (room) for (const put of freeOf(p, R, at[0], at[1], k, rot)) out.push(mv(pick, at, rot, put));
        if (p.herd && !p.herd[p.seat] && p.rule.meadows && !(p.rule.wyrm && KINDS[k].hill)) { // the herder, on a field with no herder in it
          const held = new Set(p.herd.flatMap((h) => (h ? [R.find(h[0] * 16 + h[1])] : [])));
          KINDS[k].feats.forEach((F, f) => { if (F.kind === "meadow" && !touching(p, R, at[0], at[1], k, rot, f).some((r) => held.has(r))) out.push(mv(pick, at, rot, NONE, false, false, false, false, false, { shepherd: f })); });
        }
        if (p.acts) { // the showman on a feature; a steward as a tumbler on a green by the tile; a full stack of three brought down
          if (p.show[p.seat]) for (const put of freeOf(p, R, at[0], at[1], k, rot)) out.push(mv(pick, at, rot, put, false, false, false, false, false, { show: true }));
          if (room) for (const tumbler of greens(p, at, k)) out.push(mv(pick, at, rot, NONE, false, false, false, false, false, { tumbler }));
          for (const u of Object.keys(p.stacks)) if (p.stacks[u].length === 3) out.push(mv(pick, at, rot, NONE, false, false, false, false, false, { cheer: +u }));
        }
        if (old) for (const put of freeOf(p, R, at[0], at[1], k, rot)) out.push(mv(pick, at, rot, put, false, false, true));
        if (kin) for (const put of freeOf(p, R, at[0], at[1], k, rot, true)) out.push(mv(pick, at, rot, put, true));
        if (ab && !kin) out.push(mv(pick, at, rot, NONE, false, true));
        if (tr && p.mason[p.seat]) for (const put of aidesOf(p, R, at[0], at[1], k, rot)) out.push(mv(pick, at, rot, put, false, false, false, true));
        if (tr && p.hog[p.seat]) for (const put of aidesOf(p, R, at[0], at[1], k, rot, true)) out.push(mv(pick, at, rot, put, false, false, false, false, true));
        if (rv) {
          if (mayor) for (const put of freeOf(p, R, at[0], at[1], k, rot)) if (KINDS[k].feats[put].kind === "town") out.push(mv(pick, at, rot, put, false, false, false, false, false, { mayor: true }));
          if (cart) for (const put of freeOf(p, R, at[0], at[1], k, rot)) if (KINDS[k].feats[put].kind !== "meadow") out.push(mv(pick, at, rot, put, false, false, false, false, false, { cart: true }));
          if (barn) for (const [c] of corners(p, at[0], at[1], k, rot)) out.push(mv(pick, at, rot, NONE, false, false, false, false, false, { barn: c }));
        }
        if (tw) {
          if (up) for (const tower of KINDS[k].tower ? [...open, p.laid.length] : open) out.push(mv(pick, at, rot, NONE, false, false, false, false, false, { tower }));
          if (room) for (const top of tops) out.push(mv(pick, at, rot, NONE, false, false, false, false, false, { top }));
          if (old) for (const top of tops) out.push(mv(pick, at, rot, NONE, false, false, true, false, false, { top }));
        }
        if (!wy) return;
        for (const sprite of fays) out.push(mv(pick, at, rot, NONE, false, false, false, false, false, { sprite }));
        for (const oust of oustOf(p, R, at[0], at[1], k, rot)) out.push(mv(pick, at, rot, NONE, false, false, false, false, false, { oust }));
        if (KINDS[k].ring) {
          if (room || old) for (const [far, put] of farOf(p, at[0], at[1], k, rot)) {
            if (room) out.push(mv(pick, at, rot, put, false, false, false, false, false, { far }));
            if (old) out.push(mv(pick, at, rot, put, false, false, true, false, false, { far }));
          }
          if (mayor || cart) for (const [far, put] of farOf(p, at[0], at[1], k, rot)) {
            const K2 = KINDS[p.laid[far][2]].feats[put].kind;
            if (mayor && K2 === "town") out.push(mv(pick, at, rot, put, false, false, false, false, false, { far, mayor: true }));
            if (cart && K2 !== "meadow") out.push(mv(pick, at, rot, put, false, false, false, false, false, { far, cart: true }));
          }
          if (kin) for (const [far, put] of farOf(p, at[0], at[1], k, rot, true)) out.push(mv(pick, at, rot, put, true, false, false, false, false, { far }));
        }
    };
    for (const [k, pick] of hands) {
      for (const { at, rot } of k === FOUNT ? holes(p.laid).map((at) => ({ at, rot: 0 })) : where(p, k)) lay(p, R, k, pick, at, rot);
      // a causeway, on the tile laid or one beside it: the tile may then go where it would not fit
      if (bridging && k !== FOUNT && !isRiver(k)) for (const b of bridgings(p, k)) { span = b.span; const q = { ...p, laid: b.laid }; lay(q, regions(q), b.kind, pick, b.at, b.rot); }
      span = null;
    }
    if (p.coda) out.push({ skip: true }); // after the last tile: lay the square, or let it be
    // a ransom, once a turn: 3 points to the seat that holds one of this seat's pieces, and the piece comes back now
    if (tw && !p.paid && p.score[p.seat] >= RANSOM) p.jail.forEach((j, o) => { for (const piece of [0, 1, 2, 3, 4, 5]) if (j.some(([x, y]) => x === p.seat && y === piece)) out.push({ ransom: o, piece }); });
    return out;
  },
  /** The quick test of one move, the same answer as finding it in the list. */
  allows(p, m) {
    if (p.sale && p.sale.step !== "lay") return saleOk(p, m);
    if (p.raft) return !!m && typeof m === "object" && Object.keys(m).join() === "raft" && Number.isInteger(m.raft) && m.raft >= 0 && m.raft < PAIRS[p.laid[p.raft.list[0]][2]].length;
    if (p.drove) return !!m && typeof m === "object" && Object.keys(m).join() === "herd" && (m.herd === "grow" || m.herd === "home");
    if (p.wisp) return !!m && typeof m === "object" && Object.keys(m).join() === "shade" && (m.shade === null || (Array.isArray(m.shade) && wisps(p).some(([t, f]) => m.shade[0] === t && m.shade[1] === f)));
    if (p.flee) return !!m && typeof m === "object" && Object.keys(m).join() === "flee" && (m.flee === -1 || p.flee.list.includes(m.flee));
    if (wyrms(p.rule) || towers(p.rule) || reeves(p.rule) || cities(p.rule) || fairs(p.rule) || p.rule.flock || p.rule.tent) { if (!m || typeof m !== "object") return false; const c = canon(m); return tile.moves(p).some((x) => canon(x) === c); }
    const ab = keeps(p.rule), el = elders(p.rule), tr = traders(p.rule);
    if (!m || typeof m !== "object" || Object.keys(m).sort().join() !== ["at", "pick", "put", "rot", ...(ab ? ["back", "keeper"] : []), ...(el ? ["elder"] : []), ...(tr ? ["hog", "mason"] : [])].sort().join()) return false;
    const { pick, at, rot, put } = m, k = p.row[pick];
    if (!Number.isInteger(pick) || k === undefined || p.row.indexOf(k) !== pick || !ROTS[k].includes(rot)) return false;
    if (!Array.isArray(at) || at.length !== 2 || !at.every(Number.isInteger) || Math.abs(at[0]) > 4000 || Math.abs(at[1]) > 4000 || !fits(p.laid, at[0], at[1], k, rot)) return false;
    if (isRiver(k) ? !where(p, k).some((w) => w.at[0] === at[0] && w.at[1] === at[1] && w.rot === rot) : false) return false;
    if (tr) {
      if (typeof m.mason !== "boolean" || typeof m.hog !== "boolean" || (m.mason && m.hog)) return false;
      if (m.mason || m.hog) return (!el || m.elder === false) && (!ab || (m.keeper === false && m.back === false)) && Number.isInteger(put) && (m.hog ? p.hog : p.mason)[p.seat] && aidesOf(p, regions(p), at[0], at[1], k, rot, m.hog).includes(put);
    }
    if (el) {
      if (typeof m.elder !== "boolean" || (m.elder && (m.keeper || m.back))) return false;
      if (m.elder) return Number.isInteger(put) && p.elder[p.seat] && freeOf(p, regions(p), at[0], at[1], k, rot).includes(put);
    }
    if (ab) {
      if (typeof m.keeper !== "boolean" || typeof m.back !== "boolean" || (m.keeper && m.back)) return false;
      if (m.back) return put === NONE && !p.keeper[p.seat];
      if (m.keeper) return Number.isInteger(put) && p.keeper[p.seat] && freeOf(p, regions(p), at[0], at[1], k, rot, true).includes(put);
    }
    return put === NONE || (Number.isInteger(put) && p.home[p.seat] > 0 && freeOf(p, regions(p), at[0], at[1], k, rot).includes(put));
  },
  apply(before, m) {
    if (m.step !== undefined) return hunt(before, m.step);
    if (m.raft !== undefined) return rowOut(before, m);
    if (m.shade !== undefined) return shadeOut(before, m);
    if (m.herd !== undefined) return driveOut(before, m);
    if (m.join !== undefined || m.enter !== undefined || m.land !== undefined) return ward(before, m);
    if (m.capture !== undefined) { // the tower's capture, then the rest of the turn
      const p = own(before), events = [], { by, t, again, tw } = p.grab;
      p.grab = null;
      if (m.capture) capture(p, by, m.capture, events); else events.push({ kind: "spare", seat: by, at: [p.laid[tw][0], p.laid[tw][1]] });
      return haunt(p, by, t, again, events);
    }
    if (m.roll !== undefined) { // a cart moves on, or goes home; then the next, then the rest of the turn
      const p = own(before), [[cs]] = p.roll.list;
      if (m.roll) { p.men.push([m.roll[0], m.roll[1], cs, 0, 0, 0, CART]); p.cart[cs] = false; }
      const ev = [{ kind: "roll", seat: cs, to: m.roll ? [p.laid[m.roll[0]][0], p.laid[m.roll[0]][1]] : null, what: m.roll ? KINDS[p.laid[m.roll[0]][2]].feats[m.roll[1]].kind : "" }];
      p.roll.list.shift();
      while (p.roll.list.length && !rolls(p, p.roll.list[0].slice(1)).length) p.roll.list.shift();
      if (p.roll.list.length) { p.seat = p.roll.list[0][0]; return { position: p, events: ev }; }
      const { by, again } = p.roll;
      p.roll = null;
      p.seat = by;
      return { position: rest(p, by, again, ev), events: ev };
    }
    if (m.manor !== undefined) return hold(before, m);
    if (m.flee !== undefined) return flee(before, m);
    if (m.buy !== undefined || m.raise !== undefined || m.keep !== undefined) return sell(before, m);
    if (m.skip) { const p = own(before), ev = [{ kind: "keep", seat: p.seat }]; return { position: rest(p, p.seat, false, ev), events: ev }; }
    if (m.ransom !== undefined) { // a piece bought back: the turn goes on
      const p = own(before), s = p.seat, j = p.jail[m.ransom];
      j.splice(j.findIndex(([x, y]) => x === s && y === m.piece), 1);
      back(p, s, m.piece);
      p.score[s] -= RANSOM;
      p.score[m.ransom] += RANSOM;
      p.paid = true;
      return { position: p, events: [{ kind: "ransom", seat: s, to: m.ransom, piece: m.piece, points: RANSOM }] };
    }
    const s = before.seat, k0 = m.pick === NONE ? FOUNT : before.row[m.pick], events = [], sp = m.span, n = before.laid.length;
    // a causeway: on the tile laid, that tile is its bridged version; on one beside it, that one is
    const k = sp && sp[0] === n ? SPANS[k0][(sp[1] + m.rot) % 2] : k0;
    const pre = sp && sp[0] < n ? { ...before, laid: before.laid.map((c, i) => (i === sp[0] ? [c[0], c[1], SPANS[c[2]][(sp[1] + c[3]) % 2], c[3]] : c)) } : before;
    // a tile that adds to the mover's mason's lane or town: one more tile at once, unless this is that tile
    const again = !!before.mason && !before.part && k !== FOUNT && byMason(pre, regions(pre), m.at[0], m.at[1], k, m.rot);
    const p = { ...before, row: before.row.filter((_, i) => i !== m.pick), laid: [...pre.laid, [m.at[0], m.at[1], k, m.rot]], men: before.men.map((x) => [...x]), score: [...before.score], home: [...before.home], bag: [...before.bag], spare: [...before.spare], gone: [...before.gone], last: [m.at[0], m.at[1]] };
    const t = p.laid.length - 1;
    if (p.spans) { p.spans = [...p.spans]; p.manor = [...p.manor]; p.manors = p.manors.map((x) => ({ ...x })); if (p.sale) p.sale = { ...p.sale, hand: [...p.sale.hand], lay: [...p.sale.lay] }; }
    if (p.spans && KINDS[k].fair && !p.sale) p.bz = true; // a fair: once the turn is over, the tiles go to auction
    if (sp) { p.spans[s]--; p.spanned = true; events.push({ kind: "causeway", seat: s, at: [p.laid[sp[0]][0], p.laid[sp[0]][1]] }); }
    if (p.keeper) p.keeper = [...p.keeper];
    if (p.elder) p.elder = [...p.elder];
    if (p.shade) p.shade = [...p.shade];
    if (p.herd) { p.herd = p.herd.map((h) => h && [h[0], h[1], [...h[2]]]); p.fold = [...p.fold]; }
    if (p.acts) { p.acts = [...p.acts]; p.show = [...p.show]; p.stacks = Object.fromEntries(Object.entries(p.stacks).map(([u, st]) => [u, [...st]])); }
    if (p.mason) { p.mason = [...p.mason]; p.hog = [...p.hog]; p.goods = p.goods.map((g) => [...g]); }
    if (p.aside) p.aside = [...p.aside];
    if (p.crown) p.crown = p.crown.map((c) => c && [...c]);
    if (p.city) p.city = { ...p.city, men: p.city.men.map((x) => [...x]) };
    if (p.tall) { p.tall = { ...p.tall }; p.tops = p.tops.map((x) => [...x]); p.stones = [...p.stones]; p.jail = p.jail.map((j) => j.map((x) => [...x])); }
    if (p.mayor) { for (const x of ["mayor", "cart", "barn", "fount"]) p[x] = [...p[x]]; p.barns = p.barns.map((x) => [...x]); if (k === FOUNT) p.fount[s] = false; }
    const on = m.far >= 0 ? m.far : t; // through a stone ring, the steward goes to a tile laid before
    if (m.tumbler >= 0) { p.stacks = { ...p.stacks, [m.tumbler]: [...(p.stacks[m.tumbler] || []), s] }; p.home[s]--; } else if (m.show) { p.men.push([t, m.put, s, 0, 0, 0, SHOW]); p.show[s] = false; } else if (m.shepherd >= 0) p.herd[s] = [t, m.shepherd, []]; else if (m.top >= 0) { p.tops.push([m.top, s, m.elder ? 1 : 0]); away(p, s, m.elder ? 1 : 0); } else if (m.mason || m.hog) { p.men.push([t, m.put, s, 0, 0, m.mason ? MASON : HOG]); (m.mason ? p.mason : p.hog)[s] = false; } else if (m.mayor || m.cart) { p.men.push([on, m.put, s, 0, 0, 0, m.mayor ? MAYOR : CART]); (m.mayor ? p.mayor : p.cart)[s] = false; } else if (m.elder) { p.men.push([on, m.put, s, 0, 1]); p.elder[s] = false; } else if (m.keeper) { p.men.push([on, m.put, s, 1]); p.keeper[s] = false; } else if (m.put >= 0) { p.men.push([on, m.put, s]); p.home[s]--; }
    events.push({ kind: "lay", seat: s, at: [m.at[0], m.at[1]], tile: k, rot: m.rot, put: m.put, what: m.put >= 0 ? KINDS[p.laid[on][2]].feats[m.put].kind : "",
      ...(p.aside ? { far: m.far >= 0 ? [p.laid[m.far][0], p.laid[m.far][1]] : null, sprite: !!m.sprite, oust: !!m.oust } : {}), ...(p.keeper ? { keeper: m.keeper, back: m.back } : {}), ...(p.elder ? { elder: m.elder } : {}), ...(p.mason ? { mason: m.mason, hog: m.hog } : {}), ...(p.mayor ? { mayor: m.mayor, cart: m.cart, barn: m.barn >= 0 } : {}), ...(p.herd ? { shepherd: m.shepherd >= 0 } : {}),
      ...(p.tall ? { tower: m.tower >= 0 ? [p.laid[m.tower][0], p.laid[m.tower][1]] : null, top: m.top >= 0 ? [p.laid[m.top][0], p.laid[m.top][1]] : null } : {}) });
    if (m.shepherd >= 0) flockOf(p, s, t, events);
    if (m.cheer >= 0) bow(p, m.cheer, events);
    if (p.herd && KINDS[k].knoll && p.bag.length && !(p.river > 0)) { p.gone = [...p.gone, p.bag.pop()]; events.push({ kind: "under", at: [m.at[0], m.at[1]] }); } // a knoll buries the next tile
    if (m.back) { // the keeper comes home and its well or orchard scores what it is worth now, for this seat alone
      const R = regions(p), at = p.men.findIndex((x) => x[2] === s && x[3]), [kt, kf] = p.men[at], i = R.info.get(R.find(kt * 16 + kf)), points = worth(R, i, i.open === 0 ? "done" : "tile");
      p.men.splice(at, 1);
      p.keeper[s] = true;
      p.score[s] += points;
      events.push({ kind: "score", what: i.kind, seats: [s], points, when: "now", done: i.open === 0, cells: i.cells.map((x) => [p.laid[x][0], p.laid[x][1]]) });
    }
    if (m.barn >= 0) { // a granary: the field's stewards score now as at the end, and come home
      const f = featAt(k, m.rot, CORNERS[m.barn][0]);
      p.barns.push([t, f, s, m.barn]); // and its corner (on the board: 0 top left, clockwise), for the drawing
      p.barn[s] = false;
      const R = regions(p), root = R.find(t * 16 + f);
      if (R.men.has(root)) award(p, R, root, worth(R, R.info.get(root), "done"), events, "now");
    }
    if (p.barns?.length) fed(p, events); // stewards in a field this tile joined to a granary's
    if (isRiver(k)) { // the river's open end moves on (the fork makes two), or a pond closes it
      const at = p.mouths.findIndex(([x, y]) => x === m.at[0] && y === m.at[1]), [, , inn, bend] = p.mouths[at];
      p.river--;
      p.mouths = [...p.mouths.slice(0, at), ...outsOf(k, m.rot, inn).map(([e, turn]) => [m.at[0] + DX[e], m.at[1] + DY[e], (e + 2) % 4, turn > 0 ? turn : bend]), ...p.mouths.slice(at + 1)];
    }
    if (p.aside) { // the lady and the wyrm
      if (m.oust) { const i = p.men.findIndex(([mt, mf]) => mt === m.oust[0] && mf === m.oust[1]), [, , o] = p.men[i]; drop(p, i); events.push({ kind: "oust", seat: s, of: o, at: [p.laid[m.oust[0]][0], p.laid[m.oust[0]][1]], strays: strays(p).length }); }
      if (m.sprite) { p.sprite = [...m.sprite]; events.push({ kind: "sprite", seat: s, at: [p.laid[m.sprite[0]][0], p.laid[m.sprite[0]][1]] }); }
    }
    if (m.tower >= 0) { // a tower piece: the tower grows, and (before the wyrm moves) it may take a piece in its reach
      p.tall[m.tower] = (p.tall[m.tower] || 0) + 1;
      p.stones[s]--;
      events.push({ kind: "tower", seat: s, at: [p.laid[m.tower][0], p.laid[m.tower][1]], h: p.tall[m.tower] });
      if (prey(p, m.tower).length) { p.grab = { by: s, t, again, tw: m.tower }; return { position: p, events }; }
    }
    return haunt(p, s, t, again, events, m.far >= 0, !!m.oust);
  },
  result: (p) => p.over,
};
/** Shades: once the tile and its piece are down (and any capture done), the seat's shade may go to another free feature
 *  of that tile, or through its stone ring if nothing went through it this turn. Never after the lady sends a steward
 *  home; always the last piece of the turn. */
function haunt(p, s, t, again, events, rung = false, ousted = false) {
  if (p.shade && p.shade[s] && !ousted) {
    p.wisp = { by: s, t, again, rung };
    if (wisps(p).length) return { position: p, events };
    p.wisp = null;
  }
  return rowing(p, s, t, again, events);
}
/** Where the shade may go: [tile, feature] for each. */
function wisps(p) {
  // freeOf weighs a tile about to be laid; this one is down, so its own pieces count too
  const { t, rung } = p.wisp, [x, y, k, r] = p.laid[t], R = regions(p);
  const out = freeOf(p, R, x, y, k, r).filter((f) => !R.men.has(R.find(t * 16 + f))).map((f) => [t, f]);
  if (!rung && p.rule.wyrm && KINDS[k].ring) out.push(...farOf({ ...p, laid: p.laid.slice(0, t) }, x, y, k, r));
  return out;
}
/** The shade laid, or not: then the rest of the turn. */
function shadeOut(before, m) {
  const p = own(before), { by, t, again } = p.wisp, events = [];
  p.wisp = null;
  if (m.shade) {
    const [st, sf] = m.shade;
    p.men.push([st, sf, by, 0, 0, 0, SHADE]);
    p.shade[by] = false;
    events.push({ kind: "shade", seat: by, at: [p.laid[st][0], p.laid[st][1]], what: KINDS[p.laid[st][2]].feats[sf].kind });
  } else events.push({ kind: "noshade", seat: by });
  return rowing(p, by, t, again, events);
}
/** Lake boats: once the pieces are down and before anything scores, the boat goes on a lake tile just laid, and then
 *  the first boat along each road out of the tile may be moved, each once. */
function rowing(p, s, t, again, events) {
  if (p.rule.boat) {
    const list = [...(PAIRS[p.laid[t][2]] ? [t] : []), ...boatsBy(p, t)];
    if (list.length) { p.raft = { by: s, t, again, list }; return { position: p, events }; }
  }
  return graze(p, s, t, again, events);
}
/** The lake tiles whose boat is the first on a road out of tile t: the road runs on, tile by tile, until it ends, leaves
 *  the laid tiles, or reaches a lake, where it counts only if it is one of the two roads that lake's boat joins. */
function boatsBy(p, t) {
  const out = [], [x0, y0, k0, r0] = p.laid[t];
  for (const F of KINDS[k0].feats) {
    if (F.kind !== "lane") continue;
    for (const b of F.edges) {
      let x = x0, y = y0, e = (b + r0) % 4;
      for (let n = 0; n < p.laid.length; n++) {
        const o = tileAt(p, x + DX[e], y + DY[e]);
        if (o < 0 || o === t) break;
        const [ox, oy, ok, or, boat] = p.laid[o];
        if (KINDS[ok].fount) break;
        const f = featAt(ok, or, ((e + 2) % 4) * 3 + 1);
        if (f < 0 || KINDS[ok].feats[f].kind !== "lane") break;
        if (PAIRS[ok]) { if (boat >= 0 && PAIRS[ok][boat].includes(f) && !out.includes(o)) out.push(o); break; }
        const next = KINDS[ok].feats[f].edges.map((c) => (c + or) % 4).find((c) => c !== (e + 2) % 4);
        if (next === undefined) break;
        x = ox; y = oy; e = next;
      }
    }
  }
  return out;
}
/** A boat set or moved (or left where it is): the next, then the rest of the turn. */
function rowOut(before, m) {
  const p = own(before), { by, t, again, list } = p.raft, o = list[0], was = p.laid[o][4], events = [];
  if (was !== m.raft) {
    p.laid = p.laid.map((c, i) => (i === o ? [c[0], c[1], c[2], c[3], m.raft] : c));
    if (was >= 0) p.rowed = [...(p.rowed || []), o];
    events.push({ kind: was >= 0 ? "row" : "boat", seat: by, at: [p.laid[o][0], p.laid[o][1]] });
  }
  if (list.length > 1) { p.raft = { by, t, again, list: list.slice(1) }; return { position: p, events }; }
  p.raft = null;
  return graze(p, by, t, again, events);
}
/** Knolls and flocks: a token from the flock bag, at random but the same in every replay. */
function draw(p, bag = p.fold) { p.luck = (Math.imul(p.luck, 1664525) + 1013904223) >>> 0; return bag.splice(p.luck % bag.length, 1)[0]; }
/** The herder just set down draws: a sheep stays with it, the wolf sends it home (and goes back in the bag). */
function flockOf(p, s, t, events) {
  const n = draw(p), at = [p.laid[t][0], p.laid[t][1]];
  if (n) { p.herd[s][2].push(n); events.push({ kind: "flock", seat: s, n, at }); } else { p.fold.push(0); p.herd[s] = null; events.push({ kind: "wolf", seats: [s], sheep: 0, at }); }
}
/** Every herder in a field goes home and its sheep back in the bag; the seats and the sheep, counted. */
function scatter(p, R, root) {
  const seats = [];
  let sheep = 0;
  p.herd.forEach((h, s) => { if (h && R.find(h[0] * 16 + h[1]) === root) { seats.push(s); sheep += h[2].length; p.fold.push(...h[2]); p.herd[s] = null; } });
  return { seats, sheep };
}
/** A field's flocks brought home: each herder's seat scores every sheep in the field. */
function penFlock(p, R, root, events) {
  const cells = [], total = p.herd.reduce((a, h) => { if (!h || R.find(h[0] * 16 + h[1]) !== root) return a; cells.push([p.laid[h[0]][0], p.laid[h[0]][1]]); return a + h[2].reduce((x, y) => x + y, 0); }, 0);
  const { seats } = scatter(p, R, root);
  for (const s of seats) p.score[s] += total;
  events.push({ kind: "score", what: "flock", seats, points: total, when: "now", done: false, cells });
}
/** A field with no open edge anywhere: every port of it has a tile beside it. */
function fenced(p, R, root) {
  const g = gridOf(p.laid);
  return R.info.get(root).cells.every((t) => { const [x, y, k, r] = p.laid[t]; return KINDS[k].feats.every((F, f) => F.kind !== "meadow" || R.find(t * 16 + f) !== root || KINDS[k].ports[f].every((b) => { const e = (((b + 3 * r) % 12) / 3) | 0; return g.has(key(x + DX[e], y + DY[e])); })); });
}
/** Once the boats are done: if the tile laid grew the field of the mover's herder (another tile's, and not closed by
 *  it), the mover chooses to draw again or to bring the flock home; then the rest of the turn. */
function graze(p, s, t, again, events) {
  if (p.acts && KINDS[p.laid[t][2]].tent && p.tent?.t !== t) showTime(p, t, events); // a new pavilion: the old one's act, then it moves
  return herding(p, s, t, again, events);
}
/** Fairs and tumblers: the tiles holding a pavilion or a green among the nine round tile t (its own too). */
function fairNear(p, t) {
  const [x, y] = p.laid[t];
  return p.laid.filter(([u, v, k]) => Math.abs(u - x) <= 1 && Math.abs(v - y) <= 1 && (KINDS[k].tent || KINDS[k].tumble)).length;
}
/** The greens a tumbler may go to: the new tile's own, and those round it, each holding fewer than three. */
function greens(p, at, k) {
  const g = gridOf(p.laid), out = KINDS[k].tumble ? [p.laid.length] : [];
  for (const [dx, dy] of RING) { const u = g.get(key(at[0] + dx, at[1] + dy)); if (u !== undefined && KINDS[p.laid[u][2]].tumble && (p.stacks[u]?.length || 0) < 3) out.push(u); }
  return out;
}
/** The act under the pavilion at tile t: every steward and tumbler on the nine tiles round it scores its points. */
function act(p, t, n, events) {
  const [x, y] = p.laid[t], near = (u) => Math.abs(p.laid[u][0] - x) <= 1 && Math.abs(p.laid[u][1] - y) <= 1, got = Array(p.seats).fill(0);
  for (const [u, , s, , , aide] of p.men) if (!aide && near(u)) got[s]++;
  for (const [u, st] of Object.entries(p.stacks)) if (near(+u)) for (const s of st) got[s]++;
  events.push({ kind: "act", n, at: [x, y] });
  got.forEach((c, s) => { if (c) { p.score[s] += c * n; events.push({ kind: "score", what: "act", seats: [s], points: c * n, when: "now", done: false, cells: [[x, y]] }); } });
}
/** A pavilion tile laid: the act under the standing pavilion plays, then the pavilion moves here over a new act. */
function showTime(p, t, events) {
  if (p.tent) act(p, p.tent.t, p.tent.n, events);
  p.tent = p.acts.length ? { t, n: draw(p, p.acts) } : null;
  if (p.tent) events.push({ kind: "tent", at: [p.laid[t][0], p.laid[t][1]] });
}
/** A stack of three brought down: each tumbler scores 5 for its seat and comes home. */
function bow(p, u, events) {
  const st = p.stacks[u], stacks = { ...p.stacks };
  delete stacks[u];
  p.stacks = stacks;
  for (const s of st) { p.score[s] += 5; p.home[s]++; }
  for (const s of new Set(st)) events.push({ kind: "score", what: "tumblers", seats: [s], points: 5 * st.filter((o) => o === s).length, when: "now", done: false, cells: [[p.laid[u][0], p.laid[u][1]]] });
}
/** The end: the standing pavilion's act plays once more, and every tumbler scores 5, its stack full or not. */
function curtain(p, events) {
  if (p.tent) act(p, p.tent.t, p.tent.n, events);
  p.tent = null;
  for (const u of Object.keys(p.stacks)) bow(p, +u, events);
}
function herding(p, s, t, again, events) {
  const h = p.herd?.[s];
  if (h && h[0] !== t) {
    const R = regions(p), root = R.find(h[0] * 16 + h[1]);
    if (KINDS[p.laid[t][2]].feats.some((F, f) => F.kind === "meadow" && R.find(t * 16 + f) === root) && !fenced(p, R, root)) { p.drove = { by: s, t, again }; return { position: p, events }; }
  }
  return after(p, s, t, again, events);
}
/** The herder's choice: draw again (the wolf sends every herder of the field home, sheep and all), or score the flock. */
function driveOut(before, m) {
  const p = own(before), { by, t, again } = p.drove, events = [], R = regions(p), [ht, hf] = p.herd[by], root = R.find(ht * 16 + hf), at = [p.laid[ht][0], p.laid[ht][1]];
  p.drove = null;
  if (m.herd === "grow") {
    const n = draw(p);
    if (n) { p.herd[by][2].push(n); events.push({ kind: "flock", seat: by, n, at }); } else { const { seats, sheep } = scatter(p, R, root); p.fold.push(0); events.push({ kind: "wolf", seats, sheep, at }); }
  } else penFlock(p, R, root, events);
  return after(p, by, t, again, events);
}
/** The rest of a turn once the tile is laid and its piece (and any capture) done: the wyrm flies to a smoking hill or
 *  hunts, then what the tile finished scores. */
function after(p, s, t, again, events) {
  const k = p.laid[t][2];
  {
    if (p.aside) {
      if (KINDS[k].hill) { // the wyrm flies to the smoking hill, and the tiles set aside go back in the bag
        p.wyrm = t;
        events.push({ kind: "wyrm", at: [p.laid[t][0], p.laid[t][1]] });
        if (p.aside.length) { const n = p.aside.length; for (let i = n - 1; i >= 0; i--) p.bag.splice(Math.floor(((i + 1) * p.bag.length) / (n + 1)), 0, p.aside[i]); events.push({ kind: "unaside", n }); p.aside = []; }
      } else if (KINDS[k].wyrm && p.wyrm !== null) { // the hunt, before anything scores
        p.hunt = { by: s, t, again, left: HUNT, path: [p.wyrm] };
        if (steps(p).length) { events.push({ kind: "hunt", seat: s }); return { position: p, events }; }
        p.hunt = null;
      }
    }
  }
  return { position: finish(p, s, t, again, events), events };
}
/** One step of the wyrm: whatever stands on the tile it enters goes home. After the last step (or at a dead end) the
 *  turn goes on from its layer: what the tile finished scores. */
function hunt(before, d) {
  const p = own(before), events = [], s = p.seat;
  const [x, y] = p.laid[p.wyrm], o = tileAt(p, x + DX[d], y + DY[d]), eaten = [];
  for (let i = p.men.length - 1; i >= 0; i--) if (p.men[i][0] === o) eaten.push(drop(p, i));
  if (p.herd) { p.herd = p.herd.map((h) => h && [h[0], h[1], [...h[2]]]); p.fold = [...p.fold]; p.herd.forEach((h, so) => { if (h && h[0] === o) { p.fold.push(...h[2]); p.herd[so] = null; eaten.push([o, -1, so, 0]); } }); } // a herder there goes home, its sheep back in the bag
  // a steward on top of a tower there goes home too, and the tower may grow again
  if (p.tops) for (let i = p.tops.length - 1; i >= 0; i--) if (p.tops[i][0] === o) { const [, so, piece] = p.tops.splice(i, 1)[0]; back(p, so, piece); eaten.push([o, -1, so, 0]); }
  const lost = eaten.length ? strays(p) : [];
  p.wyrm = o;
  p.hunt.path.push(o);
  p.hunt.left--;
  events.push({ kind: "step", seat: s, at: [p.laid[o][0], p.laid[o][1]], eaten: [...eaten, ...lost].map(([, , seat, aide]) => [seat, aide]) });
  p.seat = (s + 1) % p.seats;
  if (p.hunt.left > 0 && steps(p).length) return { position: p, events };
  const { by, t, again } = p.hunt;
  p.hunt = null;
  p.seat = by;
  events.push({ kind: "rest", at: [p.laid[o][0], p.laid[o][1]] });
  return { position: finish(p, by, t, again, events), events };
}
/** The rest of a turn once the tile is laid and its piece placed: what it finished scores, the next seat (or the same
 *  one, for the mason's tile), the season's end, the game's end. */
function finish(p, s, t, again, events) {
  if (p.manors) { // a small town just finished: its steward's seat may make it a manor instead of scoring it
    const list = manorable(p, t);
    if (list.length) { p.hold = { by: s, t, again, list }; p.seat = list[0][0]; return p; }
  }
  return gather(p, s, t, again, events);
}
/** A town of two tiles, one town edge on each, that tile t finished, held by plain stewards of one seat with a manor in
 *  hand, and not walled against it: [seat, tile, feature] for each. */
function manorable(p, t) {
  const R = regions(p), out = [];
  KINDS[p.laid[t][2]].feats.forEach((F, f) => {
    if (F.kind !== "town" || F.city) return;
    const root = R.find(t * 16 + f), i = R.info.get(root);
    if (i.open !== 0 || i.tiles !== 2 || R.forts.has(root) || out.some(([, a, b]) => R.find(a * 16 + b) === root)) return;
    const parts = i.cells.map((c) => KINDS[p.laid[c][2]].feats.flatMap((G, g) => (R.find(c * 16 + g) === root ? [G] : [])));
    if (!parts.every((x) => x.length === 1 && x[0].edges.length === 1) || i.cells.some((c) => KINDS[p.laid[c][2]].nocastle)) return;
    const mine = p.men.filter(([mt, mf]) => R.find(mt * 16 + mf) === root), seat = mine[0]?.[2];
    if (!mine.length || mine.some(([, , o, keeper, elder, aide, role]) => o !== seat || keeper || elder || aide || role) || !(p.manor[seat] > 0)) return;
    out.push([seat, t, f]);
  });
  return out;
}
/** A manor made, or not: the next choice, then the rest of the turn. */
function hold(before, m) {
  const p = own(before), h = { ...p.hold, list: p.hold.list.slice(1) }, [s, t, f] = p.hold.list[0], events = [];
  if (m.manor) {
    const R = regions(p), root = R.find(t * 16 + f), i = R.info.get(root), n = p.men.filter(([mt, mf]) => R.find(mt * 16 + mf) === root).length;
    p.men = p.men.filter(([mt, mf]) => R.find(mt * 16 + mf) !== root);
    p.home[s] += n - 1; // one steward keeps the manor; any others come home
    p.manor[s]--;
    p.manors.push({ seat: s, at: t * 16 + f, cells: [...i.cells], born: p.tick, done: false });
    events.push({ kind: "manor", seat: s, cells: i.cells.map((c) => [p.laid[c][0], p.laid[c][1]]) });
  } else events.push({ kind: "nomanor", seat: s });
  while (h.list.length && !(p.manor[h.list[0][0]] > 0)) h.list.shift();
  if (h.list.length) { p.hold = h; p.seat = h.list[0][0]; return { position: p, events }; }
  p.hold = null;
  p.seat = h.by;
  return { position: gather(p, h.by, h.t, h.again, events), events };
}
/** The seat's pieces it may take out of a town under siege at the end of its turn: each one (by its place in the list of
 *  stewards, none a mason or a hog) in an unfinished town with a siege tile that has a chapel, a hermitage or a fountain
 *  square on one of the eight cells round it. */
export function escapes(p, s) {
  const R = regions(p);
  return p.men.flatMap(([t, f, o, , , aide], n) => {
    if (o !== s || aide) return [];
    const root = R.find(t * 16 + f), i = R.info.get(root);
    if (i.kind !== "town" || !i.sieges || i.open === 0) return [];
    const near = i.cells.some((c) => {
      const [x, y, k] = p.laid[c];
      if (!KINDS[k].siege || !KINDS[k].feats.some((F, g) => F.kind === "town" && R.find(c * 16 + g) === root)) return false;
      return RING.some(([dx, dy]) => { const u = tileAt(p, x + dx, y + dy); return u >= 0 && KINDS[p.laid[u][2]].feats.some((F) => F.kind === "well"); });
    });
    return near ? [n] : [];
  });
}
/** A piece taken out of a town under siege, or none: then the rest of the turn. */
function flee(before, m) {
  const p = own(before), { by } = p.flee, events = [];
  if (m.flee >= 0) {
    const [t, , s, keeper, elder, , role] = p.men[m.flee];
    p.men = p.men.filter((_, n) => n !== m.flee);
    if (role === SHADE) p.shade[s] = true; else if (role === SHOW) p.show[s] = true; else if (role === MAYOR) p.mayor[s] = true; else if (role === CART) p.cart[s] = true; else if (elder) p.elder[s] = true; else if (keeper) p.keeper[s] = true; else p.home[s]++;
    events.push({ kind: "flee", seat: s, piece: role === SHADE ? 5 : role === SHOW ? 6 : role === MAYOR ? 3 : role === CART ? 4 : elder ? 1 : keeper ? 2 : 0, cells: [[p.laid[t][0], p.laid[t][1]]] });
  } else events.push({ kind: "stay", seat: by });
  p.flee = null;
  p.fled = true;
  return { position: rest(p, by, false, events), events };
}
/** With the walled city, its stewards may join what the tile finished; then it scores. */
function gather(p, s, t, again, events) {
  if (p.city) { // the walled city: before anything scores, its stewards may join what this tile finished
    const list = joins(p, s, t);
    if (list.length) { p.ward = { by: s, t, again, step: "join", list, out: [], moved: [] }; p.seat = list[0][0]; return p; }
  }
  return settle(p, s, t, again, events);
}
/** What the tile finished scores; then, with the walled city, its layer may send a steward in; then the carts roll. */
function settle(p, s, t, again, events) {
  const from = events.length, moved = close(p, t, events);
  if (p.city && p.home[s] > 0) { // someone scored with this tile but its layer did not: one steward into a quarter, and the provost may move
    const got = events.slice(from).filter((e) => e.kind === "score" && e.points > 0);
    if (got.length && !got.some((e) => e.seats.includes(s))) { p.ward = { by: s, t, again, step: "enter", list: [], out: [], moved }; p.seat = s; return p; }
  }
  return rolling(p, s, again, moved, events);
}
function rolling(p, s, again, moved, events) {
  if (moved.length) { // carts whose feature scored: the mover's first, then round the table; one with nowhere to go just stays home
    const list = moved.sort((a, b) => ((a[0] - s + p.seats) % p.seats) - ((b[0] - s + p.seats) % p.seats)).filter(([, ct, cf]) => rolls(p, [ct, cf]).length);
    if (list.length) { p.roll = { by: s, again, list }; p.seat = list[0][0]; return p; }
  }
  return rest(p, s, again, events);
}
/** The city's stewards of seat s in quarter q. */
export const inQuarter = (p, s, q) => p.city.men.filter(([o, w]) => o === s && w === q).length;
/** One part of a feature, [tile, feature], for each feature of kind `kind` that `ok` lets through. */
function partsOf(p, R, kind, ok) {
  const seen = new Set(), out = [];
  p.laid.forEach(([, , k], t) => KINDS[k].feats.forEach((F, f) => {
    if (F.kind !== kind || F.city) return;
    const root = R.find(t * 16 + f);
    if (seen.has(root)) return;
    seen.add(root);
    if (ok(R.info.get(root))) out.push([t, f]);
  }));
  return out;
}
/** What the tile laid as t finishes that the city's stewards may join, and who may: for each such feature, round the
 *  table from the layer's left, the layer last, each seat with a steward in its quarter (the provost's own quarter is shut):
 *  [seat, tile, feature, quarter]. */
function joins(p, s, t) {
  const R = regions(p), [x, y, k] = p.laid[t], parts = [];
  const add = (o, f) => { const root = R.find(o * 16 + f), i = R.info.get(root); if (i.open === 0 && !R.forts.has(root) && !parts.some(([a, b]) => R.find(a * 16 + b) === root)) parts.push([o, f]); };
  KINDS[k].feats.forEach((F, f) => { if ((F.kind === "lane" || F.kind === "town") && !F.city) add(t, f); });
  for (const [dx, dy] of [[0, 0], ...RING]) { const o = tileAt(p, x + dx, y + dy); if (o >= 0) KINDS[p.laid[o][2]].feats.forEach((F, f) => { if (F.kind === "well") add(o, f); }); }
  const out = [];
  for (const [o, f] of parts) {
    const q = QUARTERS.indexOf(KINDS[p.laid[o][2]].feats[f].kind);
    if (q === p.city.at) continue;
    for (let i = 1; i <= p.seats; i++) { const w = (s + i) % p.seats; if (inQuarter(p, w, q)) out.push([w, o, f, q]); }
  }
  return out;
}
/** At the end of the game, the features a steward in quarter q may still join: any unfinished one of its kind, or any field. */
const lastParts = (p, R, q) => partsOf(p, R, QUARTERS[q], (i) => q === 3 || i.open > 0);
/** The quarters seat s may still send a steward from at the end: not the provost's, and with somewhere to go. */
const lastFrom = (p, R, s) => [0, 1, 2, 3].filter((q) => q !== p.city.at && inQuarter(p, s, q) && lastParts(p, R, q).length);
/** The walled city's choices: how many stewards join a finished feature; a steward into a quarter and where the provost
 *  goes; at the end, a steward out to a feature, or none. */
function wardMoves(p) {
  const w = p.ward;
  if (w.step === "join") { const [s, , , q] = w.list[0]; return Array.from({ length: inQuarter(p, s, q) + 1 }, (_, join) => ({ join })); }
  if (w.step === "enter") return [{ enter: null }, ...[0, 1, 2, 3].flatMap((enter) => [0, 1, 2, 3].map((count) => ({ enter, count })))];
  const R = regions(p);
  return [{ land: null }, ...lastFrom(p, R, p.seat).flatMap((q) => lastParts(p, R, q).map(([t, f]) => ({ land: [q, t, f] })))];
}
/** Play one of the city's choices, then go on with the turn (or the end of the game). */
function ward(before, m) {
  const p = own(before), w = p.ward, events = [];
  if (w.step === "join") {
    const [[s, t, f, q]] = w.list;
    for (let n = 0; n < m.join; n++) { p.city.men.splice(p.city.men.findIndex(([o, x]) => o === s && x === q), 1); p.men.push([t, f, s, 0]); }
    events.push({ kind: "join", seat: s, n: m.join, what: QUARTERS[q], at: [p.laid[t][0], p.laid[t][1]] });
    w.list.shift();
    while (w.list.length && !inQuarter(p, w.list[0][0], w.list[0][3])) w.list.shift();
    if (w.list.length) { p.seat = w.list[0][0]; return { position: p, events }; }
    p.ward = null;
    p.seat = w.by;
    return { position: settle(p, w.by, w.t, w.again, events), events };
  }
  if (w.step === "enter") {
    if (m.enter !== null) {
      p.city.men.push([w.by, m.enter]);
      p.home[w.by]--;
      if (m.count !== p.city.at) p.city.at = m.count;
      events.push({ kind: "enter", seat: w.by, what: QUARTERS[m.enter], count: QUARTERS[p.city.at] });
    }
    p.ward = null;
    return { position: rolling(p, w.by, w.again, w.moved, events), events };
  }
  // the end: one steward at a time round the table, until no one will or can
  const s = p.seat;
  if (m.land) {
    const [q, t, f] = m.land;
    p.city.men.splice(p.city.men.findIndex(([o, x]) => o === s && x === q), 1);
    p.men.push([t, f, s, 0]);
    events.push({ kind: "land", seat: s, what: QUARTERS[q], at: [p.laid[t][0], p.laid[t][1]] });
  } else w.out.push(s);
  return { position: lastRound(p, (s + 1) % p.seats, events), events };
}
/** At the end of the game: the next seat from `from` round the table that may still send a steward out of the city, or
 *  the final scoring when none may. */
function lastRound(p, from, events) {
  const R = regions(p);
  for (let i = 0; i < p.seats; i++) {
    const s = (from + i) % p.seats;
    if (!p.ward.out.includes(s) && lastFrom(p, R, s).length) { p.seat = s; return p; }
  }
  p.ward = null;
  return ending(p, events);
}
/** The auction's choices: the seat choosing takes a tile and bids; each other seat still without one raises once, or
 *  passes; then the chooser buys at the highest bid (paid to that bidder) or sells (paid by them, who take the tile). */
function saleMoves(p) {
  const a = p.sale;
  if (a.step === "pick") return a.tiles.flatMap((k, buy) => (k >= 0 ? Array.from({ length: BIDS + 1 }, (_, bid) => ({ buy, bid })) : []));
  if (a.step === "raise") return [{ raise: 0 }, ...Array.from({ length: BIDS }, (_, i) => ({ raise: a.bid + 1 + i }))];
  return [{ keep: true }, { keep: false }];
}
/** The most a seat may bid or raise to. */
const BIDS = 20, MOST = 999;
function saleOk(p, m) {
  const a = p.sale, keys = m && typeof m === "object" ? Object.keys(m).sort().join() : "";
  if (a.step === "pick") return keys === "bid,buy" && Number.isInteger(m.buy) && a.tiles[m.buy] >= 0 && Number.isInteger(m.bid) && m.bid >= 0 && m.bid <= MOST;
  if (a.step === "raise") return keys === "raise" && Number.isInteger(m.raise) && (m.raise === 0 || (m.raise > a.bid && m.raise <= MOST));
  return keys === "keep" && typeof m.keep === "boolean";
}
/** The next seat round from the last chooser without a tile chooses; the last seat without one takes the last tile free;
 *  with every seat served, the laying begins. */
function chooser(p, events) {
  const a = p.sale, n = p.seats, wait = Array.from({ length: n }, (_, i) => (a.from + 1 + i) % n).filter((x) => a.hand[x] < 0);
  if (wait.length === 1) { const i = a.tiles.findIndex((k) => k >= 0); a.hand[wait[0]] = a.tiles[i]; a.tiles[i] = -1; events.push({ kind: "bought", seat: wait[0], tile: a.hand[wait[0]], points: 0, to: null }); wait.length = 0; }
  if (wait.length) { a.step = "pick"; a.from = wait[0]; p.seat = wait[0]; return p; }
  a.step = "lay";
  a.lay = Array.from({ length: n }, (_, i) => (a.by + 1 + i) % n);
  p.tick++;
  if (layNext(p, events)) return p;
  const { by, row } = a;
  p.sale = null;
  p.row = [...row];
  return rest(p, by, false, events);
}
/** The next seat in the laying with a tile that fits somewhere: its turn, with only that tile; false when none is left. */
function layNext(p, events) {
  const a = p.sale;
  while (a.lay.length) {
    const s = a.lay.shift(), k = a.hand[s];
    p.seat = s;
    p.row = [k];
    if (where(p, k).length || (p.spans[s] > 0 && bridgings(p, k).length)) return true;
    p.row = []; // a tile that fits nowhere is set aside, and nothing comes in its place
    p.gone.push(k);
    events.push({ kind: "discard", tile: k });
  }
  return false;
}
function sell(before, m) {
  const p = own(before), a = p.sale, events = [];
  if (m.buy !== undefined) {
    Object.assign(a, { offer: m.buy, bid: m.bid, high: a.from, asked: Array.from({ length: p.seats - 1 }, (_, i) => (a.from + 1 + i) % p.seats).filter((x) => a.hand[x] < 0) });
    events.push({ kind: "bid", seat: a.from, tile: a.tiles[m.buy], points: m.bid });
  } else if (m.raise !== undefined) {
    const s = a.asked.shift();
    if (m.raise > 0) { a.bid = m.raise; a.high = s; }
    events.push({ kind: "bid", seat: s, tile: a.tiles[a.offer], points: m.raise, raise: true });
  }
  if (m.keep === undefined && a.asked.length) { a.step = "raise"; p.seat = a.asked[0]; return { position: p, events }; }
  if (m.keep === undefined && a.high !== a.from) { a.step = "close"; p.seat = a.from; return { position: p, events }; }
  // the deal: no raise, and the chooser pays its own bid to no one; else it buys from or sells to the highest bidder
  const k = a.tiles[a.offer], buyer = a.high === a.from || m.keep ? a.from : a.high, seller = a.high === a.from ? null : m.keep ? a.high : a.from;
  p.score[buyer] -= a.bid;
  if (seller !== null) p.score[seller] += a.bid;
  a.hand[buyer] = k;
  a.tiles[a.offer] = -1;
  events.push({ kind: "bought", seat: buyer, tile: k, points: a.bid, to: seller });
  Object.assign(a, { offer: -1, bid: 0, high: -1, asked: [] });
  p.seat = a.from;
  return { position: chooser(p, events), events };
}
/** The rest of a turn: the next seat (or the same one, for the mason's tile), the season's end, the last squares, the
 *  game's end. */
function rest(p, s, again, events) {
  {
    if (p.coda) p.coda.shift(); // after the last tile: the next seat with a square in hand
    else if (p.sale?.step === "lay") { // the auction's tiles (no mason's second tile among them): each seat lays its own in turn, from the left of the fair's layer
      p.tick++;
      p.spanned = false;
      if (p.mason) p.part = 0;
      if (p.tall) p.paid = false;
      if (layNext(p, events)) return p;
      const { by, row } = p.sale;
      p.sale = null;
      p.row = [...row];
      return rest(p, by, false, events);
    } else if (again) { // the same seat lays the next tile; its turn is not over
      p.part = 1;
      refill(p, events);
      if (p.row.length) events.push({ kind: "again", seat: s });
    } else {
      if (p.flee === null && !p.fled) { // towns under siege: at the end of its turn the seat may take one of its pieces out of one
        const list = escapes(p, s);
        if (list.length) { p.flee = { by: s, list }; p.seat = s; return p; }
      }
      if (p.bz) { // a fair was laid: as many tiles as seats go to auction before the next turn, if the bag still holds them
        p.bz = false;
        if (p.bag.length >= p.seats) {
          p.sale = { by: s, tiles: p.bag.splice(-p.seats), hand: Array(p.seats).fill(-1), row: p.row, lay: [], step: "pick", from: s, offer: -1, bid: 0, high: -1, asked: [] };
          p.row = [];
          events.push({ kind: "sale", seat: s, tiles: [...p.sale.tiles] });
          return chooser(p, events);
        }
      }
      if (p.mason) p.part = 0;
      if (p.tall) p.paid = false;
      if (p.spans) { p.spanned = false; p.tick++; }
      if (p.flee === null) p.fled = false;
      p.seat = (s + 1) % p.seats;
      p.turns++;
      p.lead++;
      p.round = Math.floor(p.turns / p.seats) + 1;
      refill(p, events);
    }
    // a season ends at the end of the round in which its share of the bag is laid: what is claimed scores at half, every
    // steward comes home, and the seat furthest behind starts the next season (the last of them in turn order on a tie)
    if (!again && !p.coda && p.season < p.rule.seasons && (p.laid.length - 1) * p.rule.seasons >= p.total * p.season && p.lead % p.seats === 0) {
      tally(p, "half", events, "season");
      const low = Math.min(...p.score), order = Array.from({ length: p.seats }, (_, i) => (p.seat + i) % p.seats);
      p.seat = order.filter((x) => p.score[x] === low).pop();
      events.push({ kind: "season", n: p.season, next: p.seat });
      p.season++;
      p.lead = 0;
    }
    if (!p.row.length && p.fount) { // each seat with its square in hand may still lay it, from the next seat round
      p.coda ??= Array.from({ length: p.seats }, (_, i) => (s + 1 + i) % p.seats);
      while (p.coda.length && !(p.fount[p.coda[0]] && holes(p.laid).length)) p.coda.shift();
      if (p.coda.length) { p.seat = p.coda[0]; return p; }
    }
    if (!p.row.length) {
      // the walled city: before the final scoring its stewards go out one at a time, from the left of the last tile's layer
      if (p.city && p.city.men.length) { p.ward = { by: s, t: -1, again: false, step: "end", list: [], out: [], moved: [] }; return lastRound(p, (s + 1) % p.seats, events); }
      return ending(p, events);
    }
    // the sprite's steward: its seat scores 1 at the start of each of its turns (once for the mason's two tiles)
    const fay = !again && !p.over ? fairyMan(p) : undefined;
    if (fay && fay[2] === p.seat) { p.score[p.seat]++; events.push({ kind: "score", what: "sprite", seats: [p.seat], points: 1, when: "now", done: false, cells: [[p.laid[fay[0]][0], p.laid[fay[0]][1]]] }); }
  }
  return p;
}
/** The final scoring and the winners. */
function ending(p, events) {
  tally(p, p.rule.rest, events, "end");
  if (p.goods) market(p, events);
  if (p.barns?.length) reaped(p, events);
  if (p.crown) crowned(p, events);
  const top = Math.max(...p.score), winners = p.score.flatMap((v, i) => (v === top ? [i] : []));
  p.over = { winners, why: `${winners.length > 1 ? "shared the lead" : "led"} with ${top} points when the last tile was laid` };
  events.push({ kind: "end", winners, points: top });
  return p;
}
