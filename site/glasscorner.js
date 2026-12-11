// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty on the table, Traditional (rules version 8, ruling 175): the board of corners and edges, its move panel, its
// log and its rules card. site/glass.js hands a position here whenever it says `corner`; Capo, Custom and every game made
// under rules 7 or earlier stay with glass.js. Our words throughout (depot, town, route, plan, the toll gate, the Great Road and
// the Toll Warden); the Traditional skin says them in the original's own words (settlement, city, road, development card,
// knight, robber, longest road, largest army, and grain, ore, brick, lumber and wool).
import { ANY, DESERT, HOT, LIMITS, NONE, PIECES, PRICE, TERMS, WARES, WAYS, cornerRate, longestOf, piecesLeft, shapeFor, shownPoints } from "../src/games/glass/corner.js";
import { boardOf } from "../src/games/glass/rules.js";
import { $, NAMES, RGB, el, radio, toast } from "./table.js";
import { skinned } from "./words.js";
import { hexBoard } from "./hexboard.js";
import { hexPicture } from "../src/map/hexes.js";
// p122: the roll as 3D dice on the table (site/glassview.js)
import { diceShore, rollDice } from "./glassview.js";

/** Our names for the development cards; the Traditional skin says knight, road building, year of plenty, monopoly, victory point card. */
export const CARD = { knight: "Toll plan", roads: "Works plan", plenty: "Harvest plan", monopoly: "Market plan", point: "Seal" };
const CARD_SAYS = { knight: "move the toll gate and take a good; counts toward the Toll Warden", roads: "two free routes", plenty: "any two goods from the bank", monopoly: "name a good: every other player gives you all of theirs", point: "1 point, kept hidden until it wins" };
const KINDS = { roll: "Roll", road: "Route", settlement: "Depot", city: "Town", card: "Plan", use: "Play a plan", trade: "Trade", answer: "Answer the offer", discard: "Spoilage", robber: "Toll gate" };
const BUILDS = { road: ["Route", "on an edge"], settlement: ["Depot", "1 point, on a corner"], city: ["Town", "2 points, on a depot"], card: ["Plan", "a development card"] };
const AWARDS = { road: "Great Road", army: "Toll Warden" };
const SEA = [70, 116, 140], WASTEG = [150, 140, 120];

const costText = (c) => c.flatMap((n, k) => (n ? [`${n} ${WARES[k]}`] : [])).join(", ");
const missing = (h, k) => costText(PRICE[k].map((n, g) => Math.max(0, n - h[g])));
const deal = (d) => `${d.n} ${WARES[d.give]} for ${d.k} ${WARES[d.get]}`;
const kindOf = (m) => (["swap", "offer"].includes(m.do) ? "trade" : ["accept", "refuse", "counter"].includes(m.do) ? "answer" : m.do);
const legal = (T) => (T.ready() ? T.match.legal() : []);
/** A hex's grid code, as glass.js names hexes. */
const hexName = (p, i) => { const [q, r] = boardOf(p).cells[i], R = boardOf(p).radius; return String.fromCharCode(65 + r + R) + (q + R + 1 + Math.min(0, r)); };
/** A corner by the land hexes it touches, an edge by the hexes beside it. */
const cornerName = (p, c) => shapeFor(p).corners[c].hexes.map((i) => hexName(p, i)).join("/");
const edgeName = (p, e) => { const hx = shapeFor(p).edges[e].hexes; return hx.length > 1 ? hx.map((i) => hexName(p, i)).join("–") : `${hexName(p, hx[0])} shore`; };
const pips = (p, i) => (p.land[i] && p.good[i] !== DESERT ? WAYS[p.num[i]] : 0);
/** What a corner yields in 36 rolls, and its goods in words. */
const cornerWorth = (p, c) => shapeFor(p).corners[c].hexes.reduce((n, i) => n + (i === p.robber ? 0 : pips(p, i)), 0);
const cornerGoods = (p, c) => shapeFor(p).corners[c].hexes.map((i) => (p.good[i] === DESERT ? "waste" : `${WARES[p.good[i]]} ${p.num[i]}`)).join(", ");
const portWords = (k) => (k === ANY ? "port 3:1" : `port 2:1 ${WARES[k]}`);
/** Where a place sits in hex i, in hex radii from its middle: a corner, or an edge's two ends and its middle. */
const angle = (k) => (Math.PI / 3) * k - Math.PI / 2, at = (k) => [Math.cos(angle(k)), Math.sin(angle(k))];
function placeIn(p, i, m) {
  const sh = shapeFor(p);
  if (m.do === "settlement" || m.do === "city") { const k = sh.hexCorners[i]?.indexOf(m.at); return k >= 0 ? { mid: at(k) } : null; }
  if (m.do === "road") { const j = sh.hexEdges[i]?.indexOf(m.at); if (!(j >= 0)) return null; const a = at(j), b = at(j + 1); return { mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], a, b }; }
  return null;
}
/** The hex a corner or edge is drawn by, and its place there. */
const refOf = (p, m) => { const sh = shapeFor(p), i = (m.do === "road" ? sh.edges[m.at] : sh.corners[m.at]).at[0]; return [i, placeIn(p, i, m)]; };
/** Seen points: settlements, towns and awards; a seat's hidden seals only to itself, and to everyone once the game is over. */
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
  const draft = { who: "bank", give: 0, get: 1, terms: 0, back: 0, counter: 0 };

  function label(p, m) {
    if (m.do === "roll") return "Roll the dice";
    if (m.do === "swap") return `Give ${cornerRate(p, p.seat, m.give)} ${WARES[m.give]} for 1 ${WARES[m.get]}`;
    if (m.do === "offer") return `Offer ${NAMES[m.to]} ${deal(m)}`;
    if (m.do === "accept") return p.ask.countered ? `Agree: give ${p.ask.n} ${WARES[p.ask.give]}, get ${p.ask.k} ${WARES[p.ask.get]}` : `Take it: give ${p.ask.k} ${WARES[p.ask.get]}, get ${p.ask.n} ${WARES[p.ask.give]}`;
    if (m.do === "counter") return `Counter: give ${m.k} ${WARES[m.get]}, get ${m.n} ${WARES[p.ask.give]}`;
    if (m.do === "refuse") return "Turn it down";
    if (m.do === "discard") return `Lose 1 ${WARES[m.good]}`;
    if (m.do === "discards") return `Lose ${costText(m.picks)}`;
    if (m.do === "card") return `Draw a plan for ${costText(PRICE.card)}`;
    if (m.do === "use") return m.card === "plenty" ? `${CARD.plenty}: take ${m.a === m.b ? `2 ${WARES[m.a]}` : `1 ${WARES[m.a]} and 1 ${WARES[m.b]}`}` : m.card === "monopoly" ? `${CARD.monopoly}: every ${WARES[m.good]} the others hold` : `${CARD[m.card]}: ${CARD_SAYS[m.card]}`;
    if (m.do === "robber") return `Toll gate to ${hexName(p, m.at)}${m.from === undefined ? "" : `, take a good from ${NAMES[m.from]}`}`;
    if (m.do === "road") return `${KINDS.road} at ${edgeName(p, m.at)}${m.free ? ", free" : ""}`;
    if (m.do === "settlement" || m.do === "city") return `${KINDS[m.do]} at ${cornerName(p, m.at)}`;
    return m.do;
  }
  const keyOf = (m) => JSON.stringify(m);
  const noteOf = (p, m) => (m.do === "settlement" ? `${cornerGoods(p, m.at)}: ${cornerWorth(p, m.at)} in 36 rolls${p.port[m.at] !== NONE ? `, ${portWords(p.port[m.at])}` : ""}` : m.do === "city" ? `${cornerGoods(p, m.at)}: ${cornerWorth(p, m.at)} more in 36 rolls` : m.do === "robber" ? (p.good[m.at] === DESERT ? "waste" : `${WARES[p.good[m.at]]} ${p.num[m.at]}`) : undefined);

  /** The move a pointer at `off` in hex i would make: the nearest corner or edge of the kind chosen, or the hex for the gate. */
  function pickAt(T, i, off) {
    const p = T.match.position, all = legal(T);
    if (p.phase === "robber") { const here = all.filter((m) => m.at === i); return here.length === 1 ? here[0] : here.length ? { several: here } : null; }
    const list = all.filter((m) => ["road", "settlement", "city"].includes(m.do)).map((m) => [m, placeIn(p, i, m)]).filter(([, w]) => w);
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
    return toast(p.phase === "robber" ? "Choose another hex for the toll gate." : "Nothing you can build there now: choose a lit corner or edge.");
  }
  function ghost(T, i, off) {
    if (!T.ready()) return null;
    const p = T.match.position, m = pickAt(T, i, off);
    if (!m || m.several) return null;
    if (m.do === "robber") return { kind: "gate" };
    const w = placeIn(p, i, m), rgb = RGB[p.seat];
    return m.do === "road" ? { kind: "edge", a: w.a, b: w.b, dx: w.mid[0], dy: w.mid[1], rgb, seat: p.seat } : { kind: m.do === "city" ? "town" : "depot", dx: w.mid[0], dy: w.mid[1], rgb, seat: p.seat };
  }

  let shore = -1; // p122: where the roll's dice lie, by the near shore
  function pieces(q) {
    const sh = shapeFor(q), out = [];
    q.land.forEach((l, i) => { if (l && q.good[i] !== DESERT) out.push({ kind: "token", at: i, n: q.num[i], pips: pips(q, i), hot: HOT.includes(q.num[i]), lit: q.lit.includes(i) }); });
    for (const [e, k] of q.quays) { // a port flag at the middle of its coastal edge, its rate plate out at sea
      const [i, j] = sh.edges[e].at, a = at(j), b = at(j + 1), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, l = Math.hypot(mx, my);
      out.push({ kind: "port", at: i, toward: [mx / l, my / l], good: k === ANY ? -1 : k, own: k !== ANY, rate: k === ANY ? "3:1" : `2:1 ${WARES[k].slice(0, 2)}` });
    }
    q.road.forEach((s, e) => { if (s === NONE) return; const [i, j] = sh.edges[e].at; out.push({ kind: "edge", at: i, a: at(j), b: at(j + 1), rgb: RGB[s], seat: s }); });
    q.built.forEach((s, c) => { if (s === NONE) return; const [i, k] = sh.corners[c].at, [dx, dy] = at(k); out.push({ kind: q.city[c] ? "town" : "depot", at: i, dx, dy, seat: s, rgb: RGB[s] }); });
    out.push({ kind: "gate", at: q.robber });
    out.push(...rollDice(q.roll, shore, RGB[q.seat])); // p122: the roll as 3D dice on its own faces (the tilted looks; Flat and the still picture keep the 2D roll)
    return out;
  }

  function board(T, stage) {
    const p = T.match.position, b = boardOf(p), sea = b.cells.map((_, i) => !p.land[i]), none = b.cells.map(() => false), picture = hexPicture(b.cells, none, sea), tiles = ctx.tiles;
    shore = diceShore(b.cells, sea, b.near);
    return hexBoard(T, stage, {
      era: "medieval",
      cells: b.cells, rough: none, sea, picture, terrain: (i) => (sea[i] ? 1 : p.good[i] === DESERT ? 6 : [2, 4, 3, 5, 9][p.good[i]]),
      ground: (i, st) => (sea[i] ? ctx.groundOf(st, "glass", "sea", SEA) : p.good[i] === DESERT ? ctx.groundOf(st, "glass", "waste", WASTEG) : tiles(st)[p.good[i]]),
      owner: () => b.cells.map(() => NONE),
      reading: { goods: (i) => (p.land[i] && p.good[i] !== DESERT ? p.good[i] : -1), glyphs: (st) => ctx.marks(st) || [0, 1, 2, 3, 6], get colours() { return tiles(); }, get key() { return WARES.map((name, k) => ({ name: skinned(name), rgb: tiles()[k], glyph: (ctx.marks(ctx.worn()) || [0, 1, 2, 3, 6])[k] })); }, bold: true, spots: true },
      pieces: () => pieces(T.match.position),
      tap: (i, off) => tap(T, i, off),
      can: (i, off) => { const m = T.ready() ? pickAt(T, i, off) : null; return !!m; },
      ghost: (i, off) => ghost(T, i, off),
      fit: b.cells.flatMap((_, i) => (p.land[i] || b.near[i].some((m) => p.land[m]) ? [i] : [])),
    });
  }

  /** The cost card's rows for Traditional: each build, what it is worth, what is missing, and pieces left. */
  function costRows(p, me) {
    const left = piecesLeft(p, me), rows = Object.keys(BUILDS).map((k) => {
      const short = p.phase === "open" ? "" : missing(p.hands[me], k), row = el("p", undefined, short ? "short" : ""), n = k === "card" ? p.deck.length : left[k];
      row.append(el("b", BUILDS[k][0]), `, ${BUILDS[k][1]}: ${costText(PRICE[k])} (${n} left)`, ...(short ? [el("small", `Missing ${short}`)] : []));
      return row;
    });
    const bank = el("p");
    bank.append(el("b", "Bank"), `: ${WARES.map((g, k) => `${cornerRate(p, me, k)} ${g}`).join(", ")} for 1`);
    return [...rows, bank];
  }

  async function discardAll(T, picks) {
    const s = T.match.position.seat;
    spoiling = true;
    try {
      for (const [good, n] of picks.entries()) for (let k = 0; k < n; k++) { const p = T.match.position; if (!T.ready() || p.phase !== "discard" || p.seat !== s || !p.hands[s][good]) break; await T.play({ do: "discard", good }); }
    } finally { spoiling = false; lose = [0, 0, 0, 0, 0]; T.refresh(); }
  }

  function panel(T) {
    const p = T.match.position, all = legal(T), s = p.seat, h = p.hands[s], tiles = ctx.tiles, kinds = [...new Set(all.filter((m) => m.do !== "end").map(kindOf))];
    if (!kinds.includes(kind)) kind = p.phase === "roll" ? "roll" : kinds.includes("settlement") ? "settlement" : kinds.includes("road") ? "road" : kinds[0] || "trade";
    const roll = p.roll ? ` Rolled ${p.roll[0]} and ${p.roll[1]}, so ${p.roll[0] + p.roll[1]}: ${p.roll[0] + p.roll[1] === 7 ? "the raid roll" : p.lit.length ? `${p.lit.length} ${p.lit.length === 1 ? "hex yields" : "hexes yield"}, ringed on the board` : "nothing yields"}.` : "";
    const a = p.ask, who = T.solo() ? "Your turn" : `${NAMES[s]}'s turn`;
    const phase = { open: `Place your ${p.opened % 2 ? "route, on an edge of the depot you just placed" : "depot, on a corner"}`, roll: `${who}: roll the dice${p.held[s].length && !p.played ? ", or play a plan first" : ""}.`,
      robber: `Move the toll gate: block a hex and take a good from a rival beside it.${roll}`, roads: `Lay your free routes (${p.free} left).`,
      discard: `A 7: spoilage. ${NAMES[s]} holds more than ${p.rule.hand} goods and loses ${p.need[s]} more.`,
      answer: a && (a.countered ? `${NAMES[a.to]} counters ${NAMES[s]}'s offer: ${a.k} ${WARES[a.get]} for ${a.n} ${WARES[a.give]}.` : `${NAMES[a.from]} offers ${NAMES[s]} ${deal(a)}.`) }[p.phase];
    $("status").textContent = skinned(phase || `${who}.${roll}`);
    const mine = T.human(), cards = p.held[s].length + p.fresh[s].length, aw = Object.entries(AWARDS).map(([k, name]) => {
      const holder = p[k === "road" ? "longest" : "army"], count = (o) => (k === "road" ? longestOf(p, o) : p.knights[o]), need = k === "road" ? LIMITS.road : LIMITS.army;
      return holder === NONE ? `${name} ${count(s)}/${need}` : holder === s ? `${name}: yours with ${count(s)}` : `${name}: ${NAMES[holder]} ${count(holder)}, you ${count(s)}`;
    });
    $("info").replaceChildren(...WARES.map((g, k) => { const b = el("span", `${h[k]} ${g}`); b.style.background = `rgb(${tiles()[k]})`; return b; }), el("span", `${mine ? seenPoints(p, s, s) : shownPoints(p, s)} of ${p.rule.goal} points`),
      el("span", `${cards} ${cards === 1 ? "plan" : "plans"}${mine && p.fresh[s].length ? ` (${p.fresh[s].length} new, for next turn)` : ""}`), ...aw.map((t) => el("span", t)), ...(p.rolls.some(Boolean) ? [ctx.tally(T)] : []));
    // the build row: every build stays, greyed with what is missing or why; Roll first while the dice wait
    const shown = p.phase === "main" ? ["road", "settlement", "city", "card", ...kinds.filter((k) => !BUILDS[k])] : kinds;
    const left = piecesLeft(p, s), why = (k) => (k === "card" && !p.deck.length ? "none left" : BUILDS[k] && left[k] === 0 ? "no pieces left" : BUILDS[k] && missing(h, k) ? `missing ${missing(h, k)}` : { road: "nowhere to lay one", settlement: "no free corner your routes reach", city: "no depot to raise" }[k]);
    $("sources").hidden = !["main", "roll"].includes(p.phase) || kinds.length < (p.phase === "roll" ? 2 : 1); // the dice alone need no row
    radio($("sources"), [...new Set(shown)].map((k) => ({ value: k, label: KINDS[k], off: !kinds.includes(k), note: !kinds.includes(k) ? why(k) : BUILDS[k] ? costText(PRICE[k]) : undefined })), kind, (v) => { kind = v; where = null; T.refresh(); });
    let list = all.filter((m) => m.do !== "end" && kindOf(m) === kind), m = null, none = p.phase === "robber" ? "Choose a hex, on the board or in the list" : p.phase === "answer" ? "Answer the offer" : "Choose a corner or edge, on the board or in the list";
    const rows = [], row = (name, items, chosen, pick) => { const d = el("div", undefined, "pick"); d.id = `pick-${rows.length}`; d.setAttribute("role", "radiogroup"); d.setAttribute("aria-label", name); radio(d, items, chosen, pick); rows.push(el("p", name, "cap"), d); };
    const set = (k) => (v) => { draft[k] = v; T.refresh(); }, goods = (skip, note, off) => WARES.flatMap((g, i) => (i === skip ? [] : [{ value: i, label: g, rgb: tiles()[i], note: note?.(i), off: off?.(i) }]));
    if (p.phase === "main" && kind === "trade") {
      const rivals = Array.from({ length: p.seats }, (_, o) => o).filter((o) => o !== s);
      const whos = [{ value: "bank", label: "Bank", note: "at your rates" }, ...rivals.map((o) => ({ value: o, label: NAMES[o], rgb: RGB[o], note: `${p.hands[o].reduce((n, v) => n + v, 0)} goods` }))];
      if (!whos.some((w) => w.value === draft.who)) draft.who = "bank";
      row("Trade with", whos, draft.who, (v) => { draft.who = v; T.refresh(); });
      const bank = draft.who === "bank", [n, k] = TERMS[draft.terms];
      if (draft.get === draft.give) draft.get = (draft.give + 1) % 5;
      row("You give", goods(-1, (g) => (bank ? `${cornerRate(p, s, g)} for 1` : `have ${h[g]}`), (g) => h[g] < (bank ? cornerRate(p, s, g) : 1)), draft.give, (v) => { draft.give = v; if (draft.get === v) draft.get = (v + 1) % 5; T.refresh(); });
      row("You get", goods(draft.give, (g) => (bank ? `bank has ${p.bank[g]}` : `have ${h[g]}`)), draft.get, set("get"));
      if (!bank) row("Terms: yours for theirs", TERMS.map(([x, y], i) => ({ value: i, label: `${x} for ${y}`, off: h[draft.give] < x })), draft.terms, set("terms"));
      const want = bank ? { do: "swap", give: draft.give, get: draft.get } : { do: "offer", to: draft.who, give: draft.give, get: draft.get, n, k };
      m = all.find((x) => keyOf(x) === keyOf(want)) || null;
      list = [];
      none = m ? "" : bank ? (p.bank[draft.get] ? `You need ${cornerRate(p, s, draft.give)} ${WARES[draft.give]}` : `The bank has no ${WARES[draft.get]}`) : p.offers <= 0 ? "No offers left this turn" : h[draft.give] < n ? `You need ${n} ${WARES[draft.give]}` : p.hands[draft.who][draft.get] < k ? `${NAMES[draft.who]} has too little ${WARES[draft.get]}` : "Turned down this turn";
      if (!bank) rows.push(el("p", `${p.offers} ${p.offers === 1 ? "offer" : "offers"} left this turn. They answer at once, and may counter once.`, "hint"));
    } else if (p.phase === "answer" && !a.countered && where === "counter") {
      const counters = list.filter((x) => x.do === "counter"), can = (g, t) => counters.some((x) => x.get === g && (t === undefined || (x.n === TERMS[t][0] && x.k === TERMS[t][1])));
      if (counters.length) {
        if (!can(draft.back)) draft.back = counters[0].get;
        if (!can(draft.back, draft.counter)) draft.counter = TERMS.findIndex((_, t) => can(draft.back, t));
        row("You give", goods(a.give, (g) => `have ${h[g]}`, (g) => !can(g)), draft.back, set("back"));
        row(`For ${NAMES[a.from]}'s ${WARES[a.give]}`, TERMS.map(([x, y], t) => ({ value: t, label: `Give ${y}, get ${x}`, off: !can(draft.back, t) })), draft.counter, set("counter"));
        m = counters.find((x) => x.get === draft.back && x.n === TERMS[draft.counter][0] && x.k === TERMS[draft.counter][1]) || null;
      }
      list = list.filter((x) => x.do !== "counter");
    } else if (p.phase === "answer") list = list.filter((x) => x.do !== "counter");
    else if (p.phase === "discard" && list.length) {
      const need = p.need[s];
      lose = lose.map((x, g) => Math.min(x, h[g]));
      WARES.forEach((g, i) => { if (h[i]) row(`${g}: you hold ${h[i]}, lose`, Array.from({ length: Math.min(h[i], need) + 1 }, (_, x) => ({ value: x, label: String(x) })), lose[i], (v) => { lose[i] = v; T.refresh(); }); });
      const chosen = lose.reduce((x, y) => x + y, 0);
      list = [];
      none = spoiling ? "Losing them..." : chosen < need ? `Choose ${need - chosen} more to lose` : `${chosen - need} too many: lose ${need}`;
      if (!spoiling && chosen === need) m = { do: "discards", picks: [...lose] };
    }
    const extra = p.phase === "answer" && !a.countered && all.some((x) => x.do === "counter") ? [{ value: "counter", label: "Counter-offer", note: "name your terms" }] : [];
    const rank = (x) => (x.do === "settlement" ? -cornerWorth(p, x.at) : x.do === "city" ? -cornerWorth(p, x.at) : 0);
    const values = [...list.map(keyOf), ...extra.map((x) => x.value)], places = list.some((x) => x.at !== undefined);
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
    $("do").onclick = () => { if (!m || !T.ready()) return; if (m.do === "discards") discardAll(T, m.picks); else T.play(m); };
    $("end").hidden = p.phase !== "main";
    $("end").onclick = () => { if (T.ready()) T.play({ do: "end" }); };
    // lit places: a pin on each corner or edge that can be chosen, the hexes for the toll gate
    const pins = list.filter((x) => ["road", "settlement", "city"].includes(x.do)).map((x) => { const [i, w] = refOf(p, x); return { at: i, dx: w.mid[0], dy: w.mid[1], aim: m === x }; });
    T.board.light(p.phase === "robber" ? [...new Set(list.map((x) => x.at))] : [], { aim: p.phase === "robber" && m ? m.at : -1, pins });
    if (kind !== seen) { seen = kind; [$("desk"), $("wheres")].find((e) => !e.hidden)?.scrollIntoView({ block: "nearest" }); }
  }

  function line(e, p, viewer) {
    const who = NAMES[e.seat];
    if (e.kind === "roll") return `${who} rolls ${e.dice[0]} and ${e.dice[1]}: ${e.n}${e.raid ? ", the raid roll: the toll gate moves" : ""}.`;
    if (e.kind === "harvest") {
      const gets = e.got.flatMap((g, s) => (g.some((v) => v) ? [`${NAMES[s]} ${costText(g)}`] : [])), blocked = e.gate !== NONE ? ` The toll gate holds ${hexName(p, e.gate)}.` : "", short = e.short ? ` The bank is short of ${e.short.map((g) => WARES[g]).join(", ")}.` : "";
      return e.hexes.length ? `${e.n} yields at ${e.hexes.map((i) => hexName(p, i)).join(", ")}: ${gets.join("; ") || "no depot beside them"}.${blocked}${short}` : `No hex yields.${blocked}`;
    }
    if (e.kind === "spoils") return `Spoilage: ${e.lose.flatMap((n, s) => (n ? [`${NAMES[s]} loses ${n}`] : [])).join(", ")}.`;
    if (e.kind === "spoil") return `${who} loses 1 ${WARES[e.good]}${e.left ? "" : ", and is done"}.`;
    if (e.kind === "start") return `${who} starts with ${costText(e.got) || "nothing"}.`;
    if (e.kind === "award") return e.seat === NONE ? `The ${AWARDS[e.what]} is set aside: ${NAMES[e.from]}'s road is broken and nobody leads.` : `${who} takes the ${AWARDS[e.what]} (${e.n} ${e.what === "road" ? "routes in a row" : "toll plans played"})${e.from === NONE ? "" : ` from ${NAMES[e.from]}`}.`;
    if (e.kind === "settlement") return `${who} builds a depot at ${cornerName(p, e.at)}.`;
    if (e.kind === "city") return `${who} makes ${cornerName(p, e.at)} a town.`;
    if (e.kind === "road") return `${who} builds a route at ${edgeName(p, e.at)}${e.free ? ", free" : ""}.`;
    if (e.kind === "toll") return `${who} moves the toll gate to ${hexName(p, e.at)}${e.from === NONE ? "" : ` and takes ${viewer === e.seat || viewer === e.from ? `1 ${WARES[e.good]}` : "a good"} from ${NAMES[e.from]}`}.`;
    if (e.kind === "card") return viewer === e.seat ? `${who} draws a plan: ${CARD[e.what]}.` : `${who} draws a plan.`;
    if (e.kind === "use") return `${who} plays a ${CARD[e.card]}${e.card === "plenty" ? `: ${e.a === e.b ? `2 ${WARES[e.a]}` : `1 ${WARES[e.a]} and 1 ${WARES[e.b]}`}` : e.card === "monopoly" ? `: ${e.n} ${WARES[e.good]} from the others` : ""}.`;
    if (e.kind === "swap") return `${who} gives the bank ${e.n} ${WARES[e.give]} for 1 ${WARES[e.get]}.`;
    if (e.kind === "ask") return `${who} offers ${NAMES[e.to]} ${deal(e)}.`;
    if (e.kind === "counter") return `${who} counters: ${e.k} ${WARES[e.get]} for ${e.n} ${WARES[e.give]}.`;
    if (e.kind === "offer") return e.countered ? `${who} ${e.yes ? "agrees to" : "turns down"} ${NAMES[e.to]}'s counter${e.yes ? `: ${deal(e)}` : ""}.` : `${NAMES[e.to]} ${e.yes ? "takes" : "turns down"} ${who}'s offer${e.yes ? `: ${deal(e)}` : ""}.`;
    if (e.kind === "done") return `${who} ends the turn.`;
    return "";
  }

  function seenSay(T, events, me) {
    const said = [];
    for (const e of events) {
      if (e.kind === "harvest" && e.got.some((g) => g.some((v) => v))) said.push(`${e.n} pays. ${e.got[me].some((v) => v) ? `You gather ${costText(e.got[me])}.` : "Nothing for you."}`);
      if (e.kind === "toll" && e.from === me) said.push(`${NAMES[e.seat]} takes 1 ${WARES[e.good]} from you.`);
      if (e.kind === "toll" && e.seat === me && e.from !== NONE) said.push(`You take 1 ${WARES[e.good]} from ${NAMES[e.from]}.`);
      if (e.kind === "card" && e.seat === me) said.push(`You draw a ${CARD[e.what]}${e.what === "point" ? ": a hidden point" : ", to play from your next turn"}.`);
      if (e.kind === "use" && e.card === "monopoly" && e.seat !== me) said.push(`${NAMES[e.seat]} takes every ${WARES[e.good]}.`);
      if (e.kind === "award" && e.from === me) said.push(`You lose the ${AWARDS[e.what]}.`);
    }
    return said;
  }

  const rules = (p) => [
    `The first to ${p?.rule.goal ?? LIMITS.goal} points wins, on their own turn. A depot is worth 1, a town 2, the Great Road and the Toll Warden 2 each, a seal 1 (seals stay hidden until they win).`,
    "The island: 19 land hexes in a frame of sea (30 at five and six players), dealt at random: grain, glass, clay, salt and fleece, and a waste hex. Each producing hex carries a number from 2 to 12, never a 7; the red 6s and 8s never touch.",
    "Depots and towns stand on corners, where hexes meet; routes lie on the edges between them. No depot may stand one edge from another.",
    "Each turn you roll two dice. Every hex showing that number gives one of its good to each depot on its corners and two to each town. When the bank cannot pay everyone a good, nobody gets it, unless only one player is owed it.",
    `Build: a route (${costText(PRICE.road)}) on an edge joined to your routes or buildings; a depot (${costText(PRICE.settlement)}) on a free corner your routes reach; a town (${costText(PRICE.city)}) in place of a depot; a plan (${costText(PRICE.card)}). Each player has ${PIECES.road} routes, ${PIECES.settlement} depots and ${PIECES.city} towns.`,
    "Trade: 4 of one good for 1 of any other at the bank, 3 for 1 at a 3:1 port, 2 for 1 of that good at its own port. A port serves the two corners of its edge on the coast.",
    "Offer another player one good for another of theirs, one for one or up to three for one either way, on your own turn. They take it, turn it down, or name other terms once. Three offers a turn; an offer turned down is not made again that turn.",
    `A 7 is the raid roll: nothing yields, and anyone holding more than ${LIMITS.hand} goods loses half, rounded down, and chooses what. Then the roller moves the toll gate to another hex (the waste too) and takes one good, unseen, from a rival with a building on its corners. The hex under the gate yields nothing.`,
    "Plans: 25 cards (34 at five and six players): 14 toll plans, 5 seals, and 2 each of works, harvest and market plans. A plan cannot be played the turn it is drawn, only one is played a turn, and it may be played before the roll. A toll plan moves the gate as a 7 does, without the spoilage; works lays two free routes; harvest takes any two goods from the bank; market names a good, and every other player gives you all of theirs.",
    `Awards, 2 points each: the Great Road, for the longest unbroken line of routes, at least ${LIMITS.road}, which a rival's depot on it cuts; the Toll Warden, for the most toll plans played, at least ${LIMITS.army}. Each passes on only when beaten; a Great Road cut into a tie is set aside.`,
    "Openings: each player places a depot and a route beside it, in order and then back again. The second depot starts you with one good for each hex it touches.",
    "Ours: our own island, names, goods and pieces; trade offers keep our one-good terms, at most three a turn; five and six players have no building step between turns; the game stops after 40 rounds, which it never needs.",
    "Keys: Tab and arrows choose, Enter acts, T trades, L shows the rolls, E ends the turn, U takes back.",
  ];

  const listing = (T) => { const p = T.match.position, sh = shapeFor(p); return { head: ["Hex", "Gives", "In 36 rolls", "Corners built"], rows: p.land.map((l, i) => i).filter((i) => p.land[i]).map((i) => [hexName(p, i), p.good[i] === DESERT ? "waste" : `${WARES[p.good[i]]} ${p.num[i]}`, pips(p, i), [...sh.hexCorners[i].flatMap((c) => (p.built[c] === NONE ? [] : [`${NAMES[p.built[c]]}'s ${p.city[c] ? "town" : "depot"}`])), p.robber === i ? "the toll gate" : ""].filter(Boolean).join("; ")]) }; };
  const stats = (p, s) => [["Goods", p.hands[s].reduce((n, v) => n + v, 0)], ["Plans", p.held[s].length + p.fresh[s].length], ["Toll plans played", p.knights[s]], ["Awards", Object.keys(AWARDS).filter((k) => p[k === "road" ? "longest" : "army"] === s).map((k) => AWARDS[k]).join(", ") || "None"], ...(p.over ? [["Seals", p.vp[s]]] : [])];
  return { board, panel, line, rules, listing, stats, seenSay, costRows, changed: () => { where = null; }, kind: (k) => { kind = k; where = null; } };
}
