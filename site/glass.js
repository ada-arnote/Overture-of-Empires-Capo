// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty on the table: roll, build in the hexes your routes reach, trade, and race to the points.
import { AWARD, BUSY, COST, EXPANSIONS, GOODS, NONE, SWITCHES, TERMS, WASTE, boardOf, glass, goalOf, pointsOf, rateOf, roadOf, sellPrice, total } from "../src/games/glass/rules.js";
import { choose, thinking } from "../src/games/glass/bot.js";
import { $, NAMES, RGB, createTable, el, radio, sheet, toast } from "./table.js";
// skins hook: shown words in the current skin
import { skinned } from "./words.js";
import { createMatch } from "../src/core/match.js";
import { hexBoard } from "./hexboard.js";
import { hexPicture } from "../src/map/hexes.js";
import { STYLE_KEY, groundOf } from "../src/map/style.js";
import { moving } from "./motion.js";
import { settings } from "./shell.js";
// p81 (ruling 168): every roll by player against fair dice, every roll in order, and what lets anyone check them
import { countsOf as rollCounts, recordOf as rollRecord } from "../src/games/glass/rolls.js";
import { SPREAD_NOTE, checkOf, chiText } from "../src/games/rolls.js";
import { diceShore, hush, hushed, noteOffers, offerBook, offerCard, quietOffer, rollDice, seenGood, viewerOf, yieldFlights } from "./glassview.js";
// p84 (ruling 175): Traditional on corners and edges, rules version 8, drawn and played by its own half of the table
import { WARES } from "../src/games/glass/corner.js";
import { cornerFlights, cornerTable, seenPoints } from "./glasscorner.js";

const SEA = [70, 116, 140], TILE = [[226, 196, 96], [176, 206, 214], [196, 120, 82], [228, 226, 214], [168, 196, 120]], WASTEG = [150, 140, 120];
/** styles hook: the goods' colours in the style worn (Traditional gives the genre's own), for the hexes, the key and the hand alike. Looks only. */
const worn = () => { try { return localStorage.getItem(STYLE_KEY); } catch { return null; } }, tiles = (st = worn()) => groundOf(st, "glass", "goods", TILE);
/** styles hook: the goods' symbols in a style (Traditional: a rock on ore and a tree on lumber), or null for our own. Looks only. */
const marks = (st) => groundOf(st, "glass", "glyphs", null);
const KINDS = { route: "Route", depot: "Depot", town: "Town", harbour: "Harbour", plan: "Plan", trade: "Trade", use: "Play a plan", answer: "Answer the offer", spoil: "Spoilage", toll: "Toll gate" };
const PLAN = { harvest: "Harvest: two each of the two goods you hold least", works: "Works: two free routes", toll: "Toll: move the gate and take a good", seal: "Seal: a point" };
const AWARDS = { road: "Great Road", warden: "Toll Warden" };
const BUILDS = { route: ["Route"], depot: ["Depot", "1 point"], town: ["Town", "2 points, on a depot"], harbour: ["Harbour", "on a depot by the sea"], plan: ["Plan"] };
let kind = "depot", where = null, seenKind = null;
/** p58: the seat watching this screen (a stolen good is shown only to the thief and the robbed), the bots' offers to it kept by
 * turn, and the build tab the player had open when an answer was asked of them in their own turn (it comes back after). */
let viewer = -1, before = "", lastCard = "";
/** p60: a new offer card, where the keyboard lands (table.js landing), so Enter never takes an offer by chance. Given once. */
let landOn = null;
const book = offerBook();
/** Spoilage: the goods chosen to lose, by good, played one move at a time once confirmed (spoiling while they are). */
let lose = [0, 0, 0, 0], spoiling = false;
/** The spoil moves for a choice of goods, in order: one { do: "spoil", good } for each good to lose. */
const spoilMoves = (picks) => picks.flatMap((n, good) => Array(n).fill({ do: "spoil", good }));
/** Loses every chosen good with one press: the rules take one good a move, so the moves are played in order. */
async function spoilAll(T, picks) {
  const s = T.match.position.seat;
  spoiling = true;
  try {
    for (const m of spoilMoves(picks)) { const p = T.match.position; if (!T.ready() || p.phase !== "spoil" || p.seat !== s || !p.hands[s][m.good]) break; await T.play(m); }
  } finally { spoiling = false; lose = [0, 0, 0, 0]; T.refresh(); }
}
/** The trade being put together: with whom ("bank", a seat, "any", or a list by name), which goods, and on which terms. */
const draft = { who: "bank", give: 0, get: 1, terms: 0, back: 0, counter: 0 };

const legal = (T) => (T.ready() ? T.match.legal() : []);
const nameOf = (p, i) => { const [q, r] = boardOf(p).cells[i], R = boardOf(p).radius; return String.fromCharCode(65 + r + R) + (q + R + 1 + Math.min(0, r)); };
// where the Traditional rules come from: the last line of How to play under them (as Shanty of the Shores says it)
const INSPIRED = "Traditional rules are inspired by Catan. Not affiliated with or endorsed by its makers. Our own island, names and art.";
/** The goods key at the foot of the board (src/map/glyphs.js legend) in the skin's words, as the panel says them: the skin may change after the board is made. */
const keyWords = (names = GOODS) => document.querySelectorAll(".board-key > span").forEach((row, k) => { const n = row.lastElementChild; if (n && names[k] && n.textContent !== skinned(names[k])) n.textContent = skinned(names[k]); });
const costText = (c) => c.flatMap((n, k) => (n ? [`${n} ${GOODS[k]}`] : [])).join(", ");
/** The builds this game has, and what a hand still lacks for one. */
const buildsOf = (p) => Object.keys(BUILDS).filter((k) => (k === "harbour" ? p.harbours : k !== "plan" || (p.rule.plans && p.deck.length)));
const missing = (h, k) => costText(COST[k].map((n, g) => Math.max(0, n - h[g])));
const kindOf = (m) => (["swap", "sell", "buy", "offer", "charter", "take", "withdraw"].includes(m.do) ? "trade" : ["accept", "refuse", "hold", "counter"].includes(m.do) ? "answer" : m.do);
const same = (a, b) => Object.keys(b).every((k) => a[k] === b[k]);
const keyOf = (m) => (m.at !== undefined && m.from === undefined ? m.at : JSON.stringify(m)); // a hex, or the whole move where one hex has several
const deal = (d) => `${d.n} ${GOODS[d.give]} for ${d.k} ${GOODS[d.get]}`;
const raidText = (p) => (p.rule.roll === "sum" ? "A 7" : "Doubles");
/** What a port swaps at: 3 of anything for 1, or 2 of its own good for 1 (and 3 of the rest). */
const portText = (g) => (g === 4 ? "3:1" : `2:1 ${GOODS[g]}`);
/** reading hook (p10-reading): which way each port looks out to sea (toward the open water, away from the land), for its jetty, flag and rate plate. */
function seaward(p, picture) {
  const { near } = boardOf(p), out = new Map(), dry = p.land.flatMap((l, i) => (l ? [picture.mid[i]] : []));
  const cx = dry.reduce((n, m) => n + m[0], 0) / dry.length, cy = dry.reduce((n, m) => n + m[1], 0) / dry.length, off = (m) => Math.hypot(picture.mid[m][0] - cx, picture.mid[m][1] - cy);
  p.port.forEach((g, i) => {
    const wet = near[i].filter((m) => !p.land[m]);
    if (g === NONE || !wet.length) return;
    const to = picture.mid[wet.reduce((a, b) => (off(b) > off(a) ? b : a))], dx = to[0] - picture.mid[i][0], dy = to[1] - picture.mid[i][1], l = Math.hypot(dx, dy) || 1;
    out.set(i, [dx / l, dy / l]);
  });
  return out;
}
/** reading hook (p10-reading): a hex's routes as links, one for each neighbour the same seat reaches (its route or its depot), seats on one edge side by side; and which routes are tied to something. */
function links(q) {
  const { near } = boardOf(q), lanes = new Map(), out = new Map();
  q.route.forEach((seats, a) => seats.forEach((s) => near[a].forEach((b) => {
    if (!(q.route[b].includes(s) && b > a) && !(q.depot[b] === s && !q.route[b].includes(s))) return;
    const k = `${Math.min(a, b)} ${Math.max(a, b)}`;
    (lanes.get(k) || lanes.set(k, []).get(k)).push({ a, b, s });
  })));
  const tied = new Set();
  for (const list of lanes.values()) list.forEach(({ a, b, s }, lane) => { (out.get(a) || out.set(a, []).get(a)).push({ to: b, rgb: RGB[s], lane, of: list.length }); tied.add(`${a} ${s}`).add(`${b} ${s}`); });
  return { out, tied };
}
/** Where each award stands for a seat: who holds it and with how many, how near the seat is, and who is one short of taking it. */
function awardsOf(p, s) {
  const counts = { road: (o) => roadOf(p, o), warden: (o) => p.tolls[o] }, words = { road: "routes", warden: "tolls" };
  return Object.keys(AWARDS).filter((k) => k === "road" || (p.rule.gate && p.rule.plans)).map((k) => {
    const mine = counts[k](s), at = p[k], rival = Array.from({ length: p.seats }, (_, o) => o).filter((o) => o !== s).reduce((a, b) => (counts[k](b) > counts[k](a) ? b : a));
    if (at === NONE) return [`${AWARDS[k]} ${mine}/${AWARD[k]}`, false, `${AWARDS[k]}: you have ${mine} of the ${AWARD[k]} ${words[k]} it takes`];
    if (at !== s) return [`${AWARDS[k]}: ${NAMES[at]} ${counts[k](at)}, you ${mine}`, false];
    const close = counts[k](rival) >= mine - 1;
    return [`${AWARDS[k]}: yours with ${mine}${close ? `, ${NAMES[rival]} has ${counts[k](rival)}` : ""}`, close];
  });
}
/** How many ways in 36 a number comes up. */
const waysOf = (p) => (p.rule.roll === "sum" ? [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1] : [0, 1, 3, 5, 7, 9, 11]);
/** What a hex gives, in words: its good and number; for a depot, those of the hexes around it too. */
const yieldOf = (p, i) => (p.land[i] && p.good[i] !== WASTE ? `${GOODS[p.good[i]]} ${p.num[i]}` : "");
const yields = (p, at, around) => [at, ...(around ? boardOf(p).near[at] : [])].map((i) => yieldOf(p, i)).filter(Boolean).join(", ") || "nothing";
/** Goods a depot here would gather in 36 rolls, on average: the ways each hex around it comes up, added. */
const worth = (p, at) => [at, ...boardOf(p).near[at]].reduce((n, i) => n + (i === p.gate ? 0 : pips(p, i)), 0);
function label(p, m) {
  if (m.do === "swap") return `Give ${rateOf(p, p.seat, m.give)} ${GOODS[m.give]} for 1 ${GOODS[m.get]}`;
  if (m.do === "sell") return `Sell 1 ${GOODS[m.good]} for ${sellPrice(p, p.seat, m.good)} coin`;
  if (m.do === "buy") return `Buy 1 ${GOODS[m.good]} for 4 coin`;
  if (m.do === "offer") return m.to === NONE ? `Offer anyone ${deal(m)}, open until the round ends` : `Offer ${NAMES[m.to]} ${deal(m)}`;
  if (m.do === "accept") return p.ask.countered ? `Agree: give ${p.ask.n} ${GOODS[p.ask.give]}, get ${p.ask.k} ${GOODS[p.ask.get]}` : `Take it: give ${p.ask.k} ${GOODS[p.ask.get]}, get ${p.ask.n} ${GOODS[p.ask.give]}`;
  if (m.do === "counter") return `Counter: give ${m.k} ${GOODS[m.get]}, get ${m.n} ${GOODS[p.ask.give]}`;
  if (m.do === "refuse") return "Turn it down";
  if (m.do === "hold") return "Leave it open: take it on your turn, until the round ends";
  if (m.do === "take") return `Take ${NAMES[m.from]}'s offer: give ${m.k} ${GOODS[m.get]}, get ${m.n} ${GOODS[m.give]}`;
  if (m.do === "withdraw") return `Withdraw your offer to ${m.to === NONE ? "anyone" : NAMES[m.to]}: ${deal(m)}`;
  if (m.do === "spoil") return `Lose 1 ${GOODS[m.good]}`;
  if (m.do === "spoils") return `Lose ${costText(m.picks)}`;
  if (m.do === "charter") return `Fill charter ${m.k + 1} for 2 points`;
  if (m.do === "use") return PLAN[m.plan];
  if (m.do === "plan") return `Draw a plan for ${costText(COST.plan)}`;
  if (m.do === "toll") return `Gate to ${nameOf(p, m.at)}${m.from === undefined ? "" : `, take a good from ${NAMES[m.from]}`}`;
  return `${KINDS[m.do]} at ${nameOf(p, m.at)}${m.free ? ", free" : ""}`;
}

/** The card for an offer waiting on you: the offering player, the goods each way in their colours, the earlier offers of their
 * turn and how you answered, then Take it, Counter, Turn it down, Leave it open, and No more offers this turn. */
function offerBox(T, p, o, all) {
  const fresh = `${T.match.list.length}` !== lastCard; // only a new offer comes in softly; a redraw of the same one stays still
  lastCard = `${T.match.list.length}`;
  const box = el("div", undefined, fresh ? "offer new" : "offer"), who = el("p", undefined, "who"), dot = el("i", undefined, "dot"), h = p.hands[p.seat], say = (t) => skinned(t);
  box.setAttribute("role", "group"); box.setAttribute("aria-label", say(`${NAMES[o.from]}'s offer`));
  box.tabIndex = -1; landOn = fresh ? box : null; // p60: a new card takes the keyboard itself, not its Take it
  dot.style.background = `rgb(${RGB[o.from]})`;
  who.append(dot, el("b", NAMES[o.from]), ` ${say(o.head)}.`);
  const side = (word, x) => { const d = el("span"), b = el("b", say(`${x.n} ${GOODS[x.good]}`)); b.style.background = `rgb(${tiles()[x.good]})`; d.append(el("small", word), b); return d; };
  const swap = el("div", undefined, "swap");
  swap.append(side("You give", o.give), el("span", "for", "arrow"), side("You get", o.get));
  const short = h[o.give.good] < o.give.n;
  box.append(who, swap, el("p", say(`You hold ${h[o.give.good]} ${GOODS[o.give.good]}${short ? ": too few to take it" : ""}.`), "have"));
  if (o.earlier.length) { const u = el("ul", undefined, "earlier"); u.append(...o.earlier.map((t) => el("li", say(t)))); box.append(u); }
  const has = (d) => all.some((x) => x.do === d), act = (fn) => () => { if (T.ready()) fn(); };
  const btn = (text, cls, fn, off = false) => { const b = el("button", say(text), cls); b.type = "button"; b.disabled = off; b.onclick = act(fn); return b; };
  const row = el("div", undefined, "go");
  row.append(btn(o.countered ? "Agree" : "Take it", "main", () => T.play({ do: "accept" }), short));
  if (has("counter")) { const c = btn("Counter", "quiet", () => { where = where === "counter" ? null : "counter"; T.refresh(); }); c.setAttribute("aria-pressed", String(where === "counter")); row.append(c); }
  row.append(btn("Turn it down", "quiet", () => T.play({ do: "refuse" })));
  box.append(row);
  const more = el("div", undefined, "go later");
  if (has("hold")) more.append(btn("Leave it open", "text", () => T.play({ do: "hold" })));
  if (!o.countered) more.append(btn("No more offers this turn", "text", () => { hush(book, p.round, p.ask.from, p.seat); T.play({ do: "refuse" }); }));
  if (more.childNodes.length) box.append(more);
  return box;
}

/** p76: what a tap on hex i would build, as the board draws it see-through under the pointer, or null (a choice to make below). */
function ghostAt(T, i) {
  if (!T.ready()) return null;
  const p = T.match.position, list = legal(T).filter((m) => m.at === i), same = list.filter((m) => kindOf(m) === kind), here = same.length === 1 ? same[0] : list.length === 1 ? list[0] : null;
  const shape = { depot: "depot", town: "town", route: "route", toll: "gate" }[here?.do];
  return shape ? { kind: shape, seat: p.seat, rgb: RGB[p.seat] } : null;
}
function tap(T, i) {
  if (!T.ready()) return undefined;
  const p = T.match.position, list = legal(T).filter((m) => m.at === i), same = list.filter((m) => kindOf(m) === kind), here = same.length === 1 ? same[0] : list.length === 1 ? list[0] : null;
  if (here) return T.play(here);
  if (list.length) { kind = kindOf(list[0]); where = keyOf(same[0] || list[0]); return T.refresh(); } // several here: choose below
  return toast(p.phase === "toll" ? "Choose a hex that yields something." : "Nothing you can build there now.");
}

/** The cost card: every build, what it is worth, and what your hand still lacks for it. Kept in view on a wide screen. */
const costs = el("aside", undefined, "paper");
costs.id = "costs"; costs.hidden = true; costs.setAttribute("aria-label", "Costs");
const rolls = el("aside", undefined, "paper");
rolls.id = "rolls"; rolls.hidden = true; rolls.setAttribute("aria-label", "Rolls so far");
$("seats").after(costs, rolls);
function card(T) {
  const p = T.match.position, me = T.human() ? p.seat : T.kinds.indexOf("you");
  costs.hidden = T.demo || me < 0 || T.match.turn === null;
  const key = document.querySelector(".board-key"); // the board's goods key, at the foot of the stage (hexboard.js)
  if (key) key.style.marginLeft = "";
  if (costs.hidden) { rolls.hidden = true; return; }
  if (p.corner) costs.replaceChildren(el("h2", "Costs"), ...C.costRows(p, me)); // p84: Traditional's builds, pieces left and bank rates
  else costs.replaceChildren(el("h2", "Costs"), ...buildsOf(p).map((k) => {
    const short = p.phase === "open" ? "" : missing(p.hands[me], k), row = el("p", undefined, short ? "short" : ""); // the opening is free
    row.append(el("b", BUILDS[k][0]), `${BUILDS[k][1] ? `, ${BUILDS[k][1]}` : ""}: ${costText(COST[k])}`, ...(short ? [el("small", `Missing ${short}`)] : []));
    return row;
  }));
  const bank = el("p"), seats = $("seats").getBoundingClientRect(), over = () => { const a = costs.getBoundingClientRect(); return a.height && seats.height && a.bottom + 8 > seats.top; };
  if (!p.corner) bank.append(el("b", "Bank"), `: ${GOODS.map((g, k) => `${rateOf(p, me, k)} ${g}`).join(", ")} for 1`);
  if (!p.corner && p.rule.market === "fixed" && p.phase !== "open") costs.append(bank);
  if (over()) bank.remove(); // a short screen: the trade desk shows the rates too
  if (over()) costs.hidden = true; // many seats on a short screen: the greyed builds in the move panel say the same
  // the rolls so far, under the seats where there is room; always a press away under Rolls
  rolls.hidden = !p.roll;
  if (rolls.hidden) return;
  rolls.replaceChildren(el("h2", "Rolls"), histogram(p));
  const at = rolls.getBoundingClientRect();
  if (at.height && seats.height && seats.bottom + 8 > at.top) rolls.hidden = true;
  // the rolls card stands beside the zoom row; the goods key moves along to start clear of it, never under it
  const k = key?.getBoundingClientRect();
  if (k?.width && !rolls.hidden && at.width && k.left < at.right && k.right > at.left && k.top < at.bottom && k.bottom > at.top) key.style.marginLeft = `${Math.ceil(at.right + 8 - k.left)}px`;
}

/** The rolls so far as bars, one for each number, with a line on each where the long run would put it. */
function histogram(p) {
  const ways = waysOf(p), nums = ways.flatMap((w, n) => (w ? [n] : [])), rolled = nums.reduce((a, n) => a + p.rolls[n], 0);
  const top = Math.max(1, ...nums.map((n) => Math.max(p.rolls[n], Math.ceil((ways[n] * rolled) / 36)))), box = el("div", undefined, "hist");
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", `${rolled} ${rolled === 1 ? "roll" : "rolls"} so far. ${nums.map((n) => `${n}: ${p.rolls[n]}`).join(", ")}.`);
  box.append(...nums.map((n) => {
    const col = el("div", undefined, p.rule.roll === "sum" && n === 7 ? "raid" : BUSY[p.rule.roll].includes(n) ? "hot" : ""), bars = el("span"), bar = el("i"), due = el("u");
    bar.style.height = `${(100 * p.rolls[n]) / top}%`;
    due.style.bottom = `${(100 * ways[n] * rolled) / (36 * top)}%`;
    bars.append(bar, due);
    col.append(el("small", p.rolls[n] ? String(p.rolls[n]) : ""), bars, el("b", String(n)));
    return col;
  }));
  return box;
}
const WORD = { few: "too few yet", usual: "usual", unusual: "unusual" };
/** Rolls and goods: every roll so far against the long run, each player's rolls against fair dice, what each player has gathered
 *  from the harvest, every roll in order, and what lets anyone check the dice (p81, ruling 168). */
function ledger(T) {
  const p = T.match.position, body = el("div"), rolled = p.rolls.reduce((a, v) => a + v, 0), wrap = el("div", undefined, "ranks"), table = el("table");
  const tr = (cells, tag = "td") => { const r = el("tr"); r.append(...cells.map((c, i) => { const x = el(i ? tag : "th", String(c)); if (!i) x.scope = tag === "th" ? "col" : "row"; return x; })); return r; };
  const grid = (head, rows, label) => { const w = el("div", undefined, "ranks"), t = el("table"); t.append(tr(head, "th"), ...rows.map((x) => tr(x))); t.setAttribute("aria-label", label); w.append(t); return w; };
  const raids = p.rule.roll === "sum" ? ` A 7, the raid roll, has come up ${p.rolls[7]} ${p.rolls[7] === 1 ? "time" : "times"}; over the long run it is one roll in six.` : "";
  body.append(el("p", rolled ? `${rolled} ${rolled === 1 ? "roll" : "rolls"} so far. The line across each bar is where the long run would put it.${raids}` : "No rolls yet."), histogram(p));
  const rec = rollRecord(T.match), c = rollCounts(rec), fair = (n) => (n / 1000).toFixed(1);
  if (rec.list.length) {
    body.append(el("h3", "By player, against fair dice"),
      grid(["Rolled", ...c.table.nums, "Spread"], [...c.seats.flatMap((x, s) => (x.numbers.n ? [[NAMES[s], ...x.numbers.counts, WORD[x.numbers.spread.word]]] : [])), ["All", ...c.table.counts, WORD[c.table.spread.word]], ["Fair dice", ...c.table.fair.map(fair), ""]], "Each player's rolls against fair dice"),
      el("p", `All rolls together: spread ${chiText(c.table.spread)}. ${c.table.spread.text} The numbers need many rolls before the word means anything (the 2 and 12 come up one time in 36), so each player's single dice are counted too: each face comes up one time in six.`),
      grid(["Single dice", "1", "2", "3", "4", "5", "6", "Fair dice, each", "Spread"], c.seats.flatMap((x, s) => (x.faces.n ? [[NAMES[s], ...x.faces.counts, fair(x.faces.fair), WORD[x.faces.spread.word]]] : [])), "Each player's single dice against fair dice"),
      el("p", SPREAD_NOTE));
  }
  table.append(tr(["Gathered", ...(p.corner ? WARES : GOODS), "All"], "th"), ...p.gained.map((g, s) => tr([NAMES[s], ...g, total(g)])));
  table.setAttribute("aria-label", "Goods gathered from the harvest");
  wrap.append(table);
  body.append(el("h3", "Goods"), el("p", "Goods each player has gathered from the harvest. Trades, plans and the toll gate are not counted."), wrap);
  if (rec.list.length) {
    // every roll in the order rolled, newest round first, one fold for each round (its table is made when it is opened)
    const by = new Map();
    for (const r of rec.list) { if (!by.has(r.round)) by.set(r.round, []); by.get(r.round).push(r); }
    body.append(el("h3", "Every roll"));
    [...by.keys()].sort((x, y) => y - x).forEach((round, i) => {
      const list = by.get(round), d = el("details"), fill = () => { if (d.childElementCount > 1) return; d.append(grid(["Move", "Rolled by", "Dice", "Number", "What it did"], [...list].reverse().map((r) => [String(r.move), NAMES[r.seat], r.dice.join(" and "), String(r.n), r.raid ? "A raid roll" : r.got && r.got.some(Boolean) ? r.got.flatMap((n, s) => (n ? [`${NAMES[s]} ${n}`] : [])).join(", ") : "Nothing yields"]), `Round ${round}: every roll, newest first`)); };
      d.append(el("summary", `Round ${round}: ${list.length} ${list.length === 1 ? "roll" : "rolls"}`));
      d.ontoggle = fill;
      if (!i) { d.open = true; fill(); }
      body.append(d);
    });
  }
  body.append(el("h3", "Check it yourself"), ...checkOf(T.match).lines.map((x) => el("p", x)));
  sheet("Rolls and goods", body, "Close", "paper");
}

// The guided first game}

// The guided first game: a small island, 8 points to win, a gentle bot, and you place first
const pos = (T) => T.match.position, has = (ev, ...k) => ev.some((e) => k.includes(e.kind));
function pips(p, i) { return p.land[i] && p.good[i] !== WASTE ? waysOf(p)[p.num[i]] : 0; }
/** The legal hex where a depot would gather most, for the lesson to point at. */
const richest = (T) => legal(T).filter((m) => m.do === "depot").map((m) => m.at).sort((a, b) => [b, ...boardOf(pos(T)).near[b]].reduce((n, i) => n + pips(pos(T), i), 0) - [a, ...boardOf(pos(T)).near[a]].reduce((n, i) => n + pips(pos(T), i), 0))[0];
const tab = (k) => [...$("sources").children].find((b) => b.textContent.startsWith(KINDS[k]) && !b.disabled) || $("sources");
const LESSON = {
  seed: "lesson 1", options: { style: "custom", seats: 2, size: "small", goal: 8, opening: "full", offers: 1, spare: 2 }, kinds: ["you", "easy"], // the gentle gate: nobody on 2 points or fewer is robbed while learning
  steps: [
    { at: (T) => (pos(T).opened % 2 ? $("wheres") : richest(T)), or: () => $("wheres"), done: (T, ev) => has(ev, "route"),
      say: (T) => (pos(T).opened % 2 ? "Now a route, on a hex beside your depot. Routes are how you reach new hexes to build on." : "Place your first depot, on the board or in the list. It gathers from its own hex and the six around it. A hex's number is the roll that makes it yield; red 6 and 8 come up most.") },
    { when: (T) => pos(T).phase === "open", at: (T) => (pos(T).opened % 2 ? $("wheres") : richest(T)), or: () => $("wheres"), done: (T) => pos(T).phase !== "open",
      say: (T) => (pos(T).opened % 2 ? "And its route. Then the game begins." : "The bot has placed twice. Now your second depot: in this lesson it starts you with one good for every hex around it, a richer start than a Traditional game, where it gives one of each good beside it.") },
    { when: (T) => pos(T).phase === "main", at: (T) => pos(T).lit[0] ?? $("status"), or: () => $("info"), next: true,
      say: (T) => { const p = pos(T), [a, b] = p.roll || [0, 0]; return `Each turn starts with a roll: ${a} and ${b} make ${a + b}. Every hex with that number gives its good to each depot on it or beside it. A town on that hex takes two. Your goods are counted in the panel.`; } },
    { when: (T) => pos(T).phase === "main", at: () => tab("trade"), next: true, done: (T, ev) => has(ev, "swap", "ask", "post", "take", "sell", "buy"),
      say: "Short of a good? Choose Trade: swap 4 of one good for 1 of another with the bank (fewer at a port of yours), or offer the bot one for one." },
    { when: (T) => pos(T).phase === "main", at: () => (costs.getClientRects().length ? costs : $("sources")), next: true, done: (T, ev) => has(ev, "route", "depot", "town", "plan"),
      say: "Building scores. A route reaches a new hex; a depot on a hex your routes reach is 1 point; a town in place of a depot is 2. What you cannot pay for yet is greyed, with what is missing." },
    { when: (T) => pos(T).phase === "main", at: () => $("end"), done: (T, ev) => has(ev, "done"),
      say: "When you are done, press End turn. The bot plays, then you roll again." },
    { when: (T) => pos(T).round > 1, at: (T) => (pos(T).gate === NONE ? $("status") : pos(T).gate), or: () => $("status"), next: true, done: (T, ev) => has(ev, "toll"),
      say: (T) => `${pos(T).phase === "toll" ? "A 7: the raid roll. " : "A roll of 7 is the raid: "}nothing yields, and anyone holding more than ${pos(T).rule.hand} goods loses half. Then the roller moves the toll gate, the barrier on the board, to block a hex and take a good from a rival beside it. In this lesson the gate is gentle: it takes nothing from a player on ${pos(T).rule.spare} points or fewer.` },
    { when: (T) => pos(T).round > 1 && pos(T).phase === "main", at: () => $("info"), next: true,
      say: `Awards are 2 points each, for whoever leads: the Great Road for ${AWARD.road} routes joined, the Toll Warden for ${AWARD.warden} tolls played. A plan costs ${costText(COST.plan)}: free routes, goods, a toll, or a point.` },
    { at: () => $("round"), next: true,
      say: (T) => `The first to ${goalOf(pos(T))} points wins: a depot is 1, a town 2, an award 2, a seal 1. The lesson is a short game on a small island; a Traditional game plays to ${GOALS.classic}. The goal stays at the top of the screen. That is the lesson; play on.` },
  ],
};

// The points to win, read from the rules and never written by hand: each rule set's, and the first lesson's.
/** p84: the Rolls button, which both halves of the table show among the counts. */
const tallyOf = (T) => { const b = el("button", "Rolls"); b.type = "button"; b.id = "tally"; b.title = skinned("Rolls and goods (L)"); b.onclick = () => ledger(T); return b; };
const C = cornerTable({ tiles, marks, worn, groundOf, tally: tallyOf });
const GOALS = Object.fromEntries(["classic", "ours"].map((style) => [style, createMatch(glass, { options: { style } }).position.rule.goal]));
const tag = document.querySelector("#title .tag");
if (tag) tag.textContent = skinned(`A settle-and-trade game. Roll for goods, build, trade, and race to the points: ${GOALS.classic} in Traditional, ${GOALS.ours} in Capo's own rules. The short first lesson plays to ${LESSON.options.goal}.`);

createTable({
  game: glass, key: "glass", title: "Pastorale of Plenty", won: "The island's trade is yours.", outOf: () => false /* nobody is knocked out of a trading game */, seats: [2, 3, 4, 5, 6], normal: 3, lengths: [], pace: () => 420,
  // p84: Traditional's seals stay hidden until the end
  unit: "Points", cellsOf: (p, s) => (p.corner ? seenPoints(p, s) : pointsOf(p, s)), goalOf, nameOf, landOf: (p) => goalOf(p) + 3, choose, thinking, lesson: LESSON,
  dock: true, // the move panel: one scrolling part, its end row below it (table.js)
  stands: "That move stands: a roll, a draw or a steal, once seen, is not taken back.", // take back stops here (table.js)
  roundText: (p, wide = innerWidth > 820) => (p.over ? null : `Round ${p.round}${p.classic ? "" : `${wide ? " of " : "/"}${p.rounds}`}, ${goalOf(p)}${wide ? " points" : ""} to win`), // the goal in view all game
  about: {
    classic: "Traditional: inspired by Catan.\nThe settle-and-trade rules as players know them, on corners and edges: 19 hexes in a frame of sea, five goods (Timber, Clay, Wool, Grain, Stone), villages and towns on the corners where hexes meet and roads on the edges, the original's costs, pieces, bank and 25 Progress cards, harbours on the coast, a 7 that halves hands over 7 and moves the bandit, Longest Road at 5 and Largest Army at 3 Knights, free trading with the player whose turn it is, a building step between turns at 5 and 6 players, and 10 points to win. The island is dealt at random, as our fixed beginner island, or with its numbers laid in a spiral. Ours: names and art, and only the player whose turn it is starts a trade offer. Optional add-ons: seafaring, cities.\nNot affiliated with or endorsed by its makers. Our own island, names and art.",
    custom: "Custom: your own rules.\nSet every rule yourself: the island, the harvest roll, the points to win, the market, charters, the toll gate, plans, spoilage, awards, the opening, trade offers, actions a turn and the number of rounds. Add any expansions on top.",
    ours: "Capo: our own variation.\nA smaller island where the higher of two dice is the number and doubles pay double. A market with coin and prices that fall as you sell, public charters worth points, joining two ports scores, three actions a turn, and 14 points to win.",
    coda: "Coda: legacy campaigns, coming soon.\nPlay a run of games where each one changes the next: the map, the rules and the pieces carry the marks of what happened. Start from a premade legacy story, one shared by other players, or design your own with an AI assistant. Campaigns can always be played on without AI.",
  },
  switches: [
    { key: "size", label: "Island", normal: SWITCHES.size.normal, values: [["small", "Small"], ["medium", "Medium"], ["large", "Large"]] },
    { key: "roll", label: "Harvest roll", normal: SWITCHES.roll.normal, values: [["sum", "Two dice added"], ["high", "The higher die"]] },
    { key: "goal", label: "Points to win", normal: SWITCHES.goal.normal, values: SWITCHES.goal.values.map((v) => [v, String(v)]) },
    { key: "market", label: "Market", normal: SWITCHES.market.normal, values: [["fixed", "Swap 4 for 1, less at ports"], ["falling", "Coin, falling prices"]] },
    { key: "charters", label: "Charters", normal: false, values: [[false, "Off"], [true, "On"]] },
    { key: "gate", label: "Toll gate", normal: true, values: [[true, "On: blocks a hex, takes a good"], [false, "Off"]] },
    { key: "spare", label: "Gentle gate", normal: SWITCHES.spare.normal, values: [[0, "Off: it takes from anyone"], [2, "Spares players on 2 points"], [3, "Spares players on 3 points or fewer"]] },
    { key: "hand", label: "Spoilage on a raid roll", normal: SWITCHES.hand.normal, values: SWITCHES.hand.values.map((v) => [v, v ? `Over ${v} goods lose half` : "Never"]) },
    { key: "plans", label: "Plans", normal: true, values: [[true, "On"], [false, "Off"]] },
    { key: "awards", label: "Great Road and Toll Warden", normal: SWITCHES.awards.normal, values: [[true, "On, 2 points each"], [false, "Off"]] },
    { key: "opening", label: "Second depot starts you with", normal: SWITCHES.opening.normal, values: [["lean", "One of each good beside it"], ["full", "One for every hex beside it"]] },
    { key: "offers", label: "Trade offers a turn", normal: SWITCHES.offers.normal, values: [[0, "None"], [1, "1"], [2, "2"], [3, "3"]] },
    { key: "order", label: "Turn order", normal: SWITCHES.order.normal, values: [["fixed", "The same each round"], ["rotate", "First seat moves on each round"]] },
    { key: "actions", label: "Actions a turn", normal: SWITCHES.actions.normal, values: [[3, "3"], [99, "As many as you like"]] },
    { key: "limit", label: "Rounds", normal: SWITCHES.limit.normal, values: [[12, "12"], [16, "16"], [24, "24"], [40, "40"]] },
  ],
  expansionsFor: (style) => style !== "classic", // Traditional is the original's game: ships, harbours and seasons are the hex-centre game's
  choices: [{ key: "deal", label: "Island", normal: "random", only: ["classic"], values: [["random", "Dealt at random"], ["beginner", "Beginner: the same island each game"], ["spiral", "Numbers in a spiral"]] }, { key: "sea", label: "Seafaring", normal: "off", only: ["classic"], values: [["off", "Off: the one island"], ["outer", "The outer isles: a home island and small isles to settle"], ["four", "Four islands: start anywhere"], ["mist", "Into the mist: hidden hexes to uncover"]] }, { key: "cities", label: "Towns and knights", normal: "off", only: ["classic"], values: [["off", "Off"], ["on", "On: wares, knights, walls, three decks and the raiders"]] }, { key: "friendly", label: "Friendly bandit", normal: "off", only: ["classic"], values: [["off", "Off"], ["on", "On: it spares players with 2 points"]] }, { key: "events", label: "Event cards", normal: "off", only: ["classic"], values: [["off", "Off: two dice"], ["on", "On: a deck of 36 cards with events"]] }, { key: "master", label: "Harbourmaster", normal: "off", only: ["classic"], values: [["off", "Off"], ["on", "On: 2 points for the most harbour buildings"]] }, { key: "duo", label: "For two", normal: "off", only: ["classic"], values: [["off", "Off"], ["on", "On, at two seats without cities: neutral builders, two rolls, tokens"]] }, { key: "fish", label: "Fishermen", normal: "off", only: ["classic"], values: [["off", "Off"], ["on", "On, without seafaring or cities: a lake, fishing grounds, fish tokens"]] }, { key: "rivers", label: "Rivers", normal: "off", only: ["classic"], values: [["off", "Off"], ["on", "On, without the fishermen, seafaring or cities: rivers, bridges, coins"]] }, { key: "caravans", label: "Caravans", normal: "off", only: ["classic"], values: [["off", "Off"], ["on", "On, without the fishermen, rivers, seafaring or cities: an oasis, camels placed by a vote"]] }, { key: "barbarians", label: "Raids", normal: "off", only: ["classic"], values: [["off", "Off"], ["on", "On, without the fishermen, rivers, caravans, seafaring or cities: raiders on the coast, knights from a castle"]] }, { key: "wagons", label: "Wagons", normal: "off", only: ["classic"], values: [["off", "Off"], ["on", "On, without the fishermen, rivers, caravans, raids, seafaring or cities, nor for two: wagons haul wares between three places, barbarians on the paths"]] }, { key: "explore", label: "Exploring", normal: "off", only: ["classic"], values: [["off", "Off"], ["landfall", "Landfall: an island to start, two hidden areas to sail to (the other add-ons are ignored)"], ["lairs", "Lairs: the same, with crews, a raider ship, lairs to take and a mission track (12 points)"], ["fish", "Fishing grounds: lairs, and a station to bring catches to, with a second mission track (15 points)"], ["spices", "Spice routes: fishing and spice fields, with their tracks (15 points; no lairs)"], ["all", "The whole voyage: lairs, fishing and spice fields together (17 points)"]] }],
  expansions: EXPANSIONS.map((key) => ({ key, label: { ships: "Ships", harbours: "Harbours", seasons: "Seasons" }[key], note: { ships: "Routes may cross the sea beside the coast, for 2 Stone and 2 Timber.", harbours: "Build a harbour on a coastal depot: swap 2 of anything for 1.", seasons: "Each round may bring plenty of one good (one each), a drought (each loses one of it), or fair trade (better rates and prices)." }[key] })),
  stats: (p, s) => (p.corner ? C.stats(p, s) : [["Goods", p.hands[s].reduce((n, v) => n + v, 0)], p.rule.market === "falling" ? ["Coin", p.coin[s]] : ["Plans", p.held[s].length], ...(p.rule.awards ? [["Awards", Object.keys(AWARDS).filter((k) => p[k] === s).map((k) => AWARDS[k]).join(", ") || "None"]] : []), ...(p.over ? [["Gathered", total(p.gained[s])]] : [])]),
  line(e, p) {
    if (p.corner) return C.line(e, p, viewer);
    const who = NAMES[e.seat], at = (i) => nameOf(p, i);
    if (e.kind === "roll") return `${who} rolls ${e.dice[0]} and ${e.dice[1]}: ${e.n}${e.raid ? `, a raid roll${p.rule.gate ? ": the toll gate moves" : ""}` : ""}.`;
    if (e.kind === "harvest") {
      const gets = e.got.flatMap((g, s) => (g.some((v) => v) ? [`${NAMES[s]} ${costText(g)}`] : [])), blocked = e.gate !== NONE ? ` The gate holds ${at(e.gate)}.` : "";
      return e.hexes.length ? `${e.n} yields at ${e.hexes.map(at).join(", ")}: ${gets.join("; ") || "no depot beside them"}.${blocked}` : `No hex yields.${blocked}`;
    }
    if (e.kind === "spoils") return `Spoilage: ${e.lose.flatMap((n, s) => (n ? [`${NAMES[s]} loses ${n}`] : [])).join(", ")}.`;
    if (e.kind === "spoil") return `${who} loses 1 ${GOODS[e.good]}${e.left ? "" : ", and is done"}.`;
    if (e.kind === "award") return `${who} takes the ${AWARDS[e.what]} (${e.n} ${e.what === "road" ? "routes joined" : "tolls"})${e.from === NONE ? "" : ` from ${NAMES[e.from]}`}.`;
    if (e.kind === "depot") return `${who} builds a depot at ${at(e.at)}.`;
    if (e.kind === "town") return `${who} makes ${at(e.at)} a town.`;
    if (e.kind === "route") return `${who} builds a ${e.sea ? "sea route" : "route"} at ${at(e.at)}.`;
    if (e.kind === "harbour") return `${who} builds a harbour at ${at(e.at)}.`;
    if (e.kind === "toll") return `${who} moves the toll gate to ${at(e.at)}${e.from === NONE ? "" : ` and takes ${seenGood(e, viewer) >= 0 ? `1 ${GOODS[e.good]}` : "a good"} from ${NAMES[e.from]}`}.`; // p58: the good only to the two who know it
    if (e.kind === "plan") return e.seal ? `${who} draws a seal: a point.` : `${who} draws a plan.`;
    if (e.kind === "use") return `${who} plays ${PLAN[e.plan].split(":")[0].toLowerCase()}.`;
    if (e.kind === "ask") return `${who} offers ${NAMES[e.to]} ${deal(e)}.`;
    if (e.kind === "counter") return `${who} counters: ${e.k} ${GOODS[e.get]} for ${e.n} ${GOODS[e.give]}.`;
    if (e.kind === "offer") return e.countered ? `${who} ${e.yes ? "agrees to" : "turns down"} ${NAMES[e.to]}'s counter${e.yes ? `: ${deal(e)}` : ""}.` : `${NAMES[e.to]} ${e.yes ? "takes" : "turns down"} ${who}'s offer${e.yes ? `: ${deal(e)}` : ""}.`;
    if (e.kind === "post") return e.to === NONE ? `${who} offers anyone ${deal(e)}, open until the round ends.` : `${NAMES[e.to]} leaves ${who}'s offer open: ${deal(e)}.`;
    if (e.kind === "take") return `${who} takes ${NAMES[e.from]}'s open offer: ${deal(e)}.`;
    if (e.kind === "withdraw") return `${who} withdraws an offer: ${deal(e)}.`;
    if (e.kind === "lapse") return `The round ends: ${e.n === 1 ? "an open offer lapses" : `${e.n} open offers lapse`}.`;
    if (e.kind === "charter") return `${who} fills a charter.`;
    if (e.kind === "season") return e.what === "plenty" ? `A season of plenty: 1 ${GOODS[e.good]} each.` : e.what === "drought" ? `A drought: each loses 1 ${GOODS[e.good]}.` : "A season of fair trade: better rates at the market.";
    if (e.kind === "done") return `${who} ends the turn.`;
    return "";
  },
  order: (events) => events.flatMap((e) => (e.at !== undefined && ["depot", "town", "route"].includes(e.kind) ? [e.at] : [])),
  board(T, stage) {
    if (T.match.position.corner) { // p84: Traditional's board of corners and edges
      document.body.classList.remove("atlas");
      card(T);
      viewer = T.demo ? -1 : viewerOf(T.kinds, T.solo());
      T.motionHints = { near: (i) => boardOf(T.match.position).near[i], flights: cornerFlights, goods: WARES, tile: tiles(), say: skinned, points: (q, s) => seenPoints(q, s), sees: (e) => seenGood(e, viewer) };
      return C.board(T, stage);
    }
    const p = T.match.position, b = boardOf(p), sea = b.cells.map((_, i) => !p.land[i]), none = b.cells.map(() => false), picture = hexPicture(b.cells, none, sea);
    const sides = seaward(p, picture), shore = diceShore(b.cells, sea, b.near); // p122: where the roll's dice lie, by the near shore
    document.body.classList.remove("atlas");
    card(T);
    viewer = T.demo ? -1 : viewerOf(T.kinds, T.solo());
    T.motionHints = { near: (i) => boardOf(T.match.position).near[i], flights: (e, q) => yieldFlights(e, { goodOf: (i) => q.good[i], near: (i) => boardOf(q).near[i], depot: q.depot, town: q.town }), goods: GOODS, tile: tiles(), say: skinned, points: pointsOf, sees: (e) => seenGood(e, viewer) }; // p58: words in the skin, points for the score bar, and who sees a stolen good // motion hook p12: goods fly from a hex to the players beside it
    return hexBoard(T, stage, {
      era: "medieval", // figures hook: which sculpted pieces stand in 3D (src/map/figures.js)
      cells: b.cells, rough: none, sea, picture, terrain: (i) => (sea[i] ? 1 : p.good[i] === WASTE ? 6 : [2, 4, 3, 5][p.good[i]]), ground: (i, st) => (sea[i] ? groundOf(st, "glass", "sea", SEA) : p.good[i] === WASTE ? groundOf(st, "glass", "waste", WASTEG) : tiles(st)[p.good[i]]),
      owner: () => b.cells.map(() => NONE),
      reading: { goods: (i) => (p.land[i] && p.good[i] !== WASTE ? p.good[i] : -1), glyphs: marks, get colours() { return tiles(); }, get key() { return GOODS.map((name, k) => ({ name: skinned(name), rgb: tiles()[k], glyph: marks(worn())?.[k] })); }, bold: true }, // styles hook: asked again when the style changes // reading hook (p10-reading); bold: routes and buildings large and outlined in every look
      pieces() {
        const q = T.match.position, out = [], joins = links(q);
        q.land.forEach((l, at) => {
          if (q.port[at] !== NONE) out.push({ kind: "port", at, good: q.port[at], toward: sides.get(at), rate: q.port[at] === 4 ? "3:1" : `2:1 ${GOODS[q.port[at]][0]}${GOODS[q.port[at]][1]}` });
          if (l && q.good[at] !== WASTE) out.push({ kind: "token", at, n: q.num[at], pips: pips(q, at), hot: BUSY[q.rule.roll].includes(q.num[at]), lit: q.lit.includes(at) }); // lit: it yielded on the last roll
          if (q.route[at].length) out.push({ kind: "route", at, seats: q.route[at].filter((s) => !joins.tied.has(`${at} ${s}`)).map((s) => RGB[s]), joins: joins.out.get(at) || [] }); // seats: a route not yet tied to anything keeps its short bar
          if (q.depot[at] !== NONE) out.push({ kind: q.town[at] ? "town" : "depot", at, seat: q.depot[at], rgb: RGB[q.depot[at]], harbour: !!q.harbour[at] });
        });
        if (q.gate !== NONE) out.push({ kind: "gate", at: q.gate });
        out.push(...rollDice(q.roll, shore, RGB[q.seat])); // p122: the roll as 3D dice on its own faces (the tilted looks; Flat and the still picture keep the 2D roll)
        return out;
      },
      tap: (i) => tap(T, i),
      can: (i) => legal(T).some((m) => m.at === i),
      ghost: (i) => ghostAt(T, i), // p76: the build a tap would make, see-through under the pointer (desktop)
      fit: b.cells.flatMap((_, i) => (p.land[i] || b.near[i].some((m) => p.land[m]) ? [i] : [])), // the island and the sea beside it fill the screen
    });
  },
  panel(T) {
    if (T.match.position.corner) { keyWords(WARES); card(T); return C.panel(T); }
    keyWords();
    const p = T.match.position, all = legal(T), s = p.seat, h = p.hands[s], kinds = [...new Set(all.filter((m) => m.do !== "end").map(kindOf))];
    // an answer asked of you in your own turn (a counter to your offer) puts the build tabs aside; after it, the tab you had comes back
    if (p.phase === "answer") { if (kind !== "answer") before = kind; } else if (before) { if (kinds.includes(before)) kind = before; before = ""; }
    if (!kinds.includes(kind)) kind = kinds.includes("depot") ? "depot" : kinds[0] || "trade";
    card(T);
    // every build stays in the row: one you cannot make yet is greyed, and says what is missing or why
    const shown = p.phase === "main" ? [...buildsOf(p), ...kinds.filter((k) => !BUILDS[k])] : kinds;
    const why = (k) => (missing(h, k) ? `missing ${missing(h, k)}` : p.left <= 0 ? "no actions left" : { route: "nowhere to lay one", depot: "no free hex your routes reach", town: "no depot to raise", harbour: "no depot by the sea", plan: "none left" }[k]);
    const a = p.ask, roll = p.roll ? ` Rolled ${p.roll[0]} and ${p.roll[1]}, so ${p.rule.roll === "sum" ? p.roll[0] + p.roll[1] : Math.max(...p.roll)}: ${p.lit.length ? `${p.lit.length} ${p.lit.length === 1 ? "hex yields" : "hexes yield"}, ringed on the board` : "nothing yields"}.` : "";
    const phase = { open: `Place your ${p.opened % 2 ? "route" : "depot"}`, toll: p.played ? "Move the toll gate: block a hex and take a good from a rival beside it." : `${raidText(p)}: move the toll gate, block a hex and take a good from a rival beside it.${roll}`, works: "Lay your free routes",
      spoil: `${raidText(p)}: spoilage. ${NAMES[s]} holds more than ${p.rule.hand} goods and loses ${p.spoil[s]} more.`,
      answer: a && (a.countered ? `${NAMES[a.to]} counters ${NAMES[s]}'s offer: ${a.k} ${GOODS[a.get]} for ${a.n} ${GOODS[a.give]}.` : `${NAMES[a.from]} offers ${NAMES[s]} ${deal(a)}.`) }[p.phase];
    $("status").textContent = skinned(phase || `${T.solo() ? "Your turn" : `${NAMES[s]}'s turn`}.${roll}`);
    const tally = el("button", "Rolls");
    tally.type = "button"; tally.id = "tally"; tally.title = skinned("Rolls and goods (L)"); tally.onclick = () => ledger(T);
    $("info").replaceChildren(...GOODS.map((g, k) => { const b = el("span", `${h[k]} ${g}`); b.style.background = `rgb(${tiles()[k]})`; return b; }), ...(p.rule.market === "falling" ? [el("span", `${p.coin[s]} coin`)] : []), el("span", `${pointsOf(p, s)} of ${goalOf(p)} points`),
      ...(p.rule.awards ? awardsOf(p, s).map(([text, close, more]) => { const c = el("span", text, close ? "close" : ""); if (more) c.title = skinned(more); return c; }) : []), ...(p.deals.length ? [el("span", `${p.deals.length} open ${p.deals.length === 1 ? "offer" : "offers"}`)] : []), ...(p.roll ? [tally] : []));
    $("sources").hidden = p.phase !== "main" || !kinds.length;
    radio($("sources"), shown.map((k) => ({ value: k, label: KINDS[k], off: !kinds.includes(k), note: !kinds.includes(k) ? why(k) : COST[k] ? costText(COST[k]) : undefined })), kind, (v) => { kind = v; where = null; T.refresh(); });
    // what the second row lists, and the move chosen: places for a build, answers to an offer, or one side of the trade desk
    let list = all.filter((m) => m.do !== "end" && kindOf(m) === kind), extra = [], m = null, none = p.phase === "main" ? "Nothing to do here" : "Choose a hex";
    const rows = [], row = (name, items, chosen, pick) => { const d = el("div", undefined, "pick"); d.id = `pick-${rows.length}`; d.setAttribute("role", "radiogroup"); d.setAttribute("aria-label", name); radio(d, items, chosen, pick); rows.push(el("p", name, "cap"), d); };
    // p58: an offer waiting on you is one calm card: who asks, what for what, what you said to their earlier ones, and every answer
    const offer = p.phase === "answer" ? offerCard(book, a, p.round, s, GOODS.map((g) => skinned(g))) : null;
    if (offer) {
      const quiet = !a.countered && hushed(book, p.round, a.from, s);
      if (!quiet) rows.push(offerBox(T, p, offer, all));
      $("status").textContent = skinned(`${NAMES[offer.from]} ${offer.head}.`);
      if (quiet) { // you asked for no more offers this turn: turned down for you
        $("status").textContent = "Turned down for you: no more offers this turn.";
        const n = T.match.list.length;
        setTimeout(() => { const q = T.match.position; if (T.ready() && T.match.list.length === n && q.phase === "answer" && q.ask && !q.ask.countered) T.play({ do: "refuse" }); }, 0);
      }
    }
    const set = (k) => (v) => { draft[k] = v; T.refresh(); }, goods = (skip, note, off) => GOODS.flatMap((g, i) => (i === skip ? [] : [{ value: i, label: g, rgb: tiles()[i], note: note?.(i), off: off?.(i) }]));
    if (p.phase === "main" && kind === "trade") {
      const fixed = p.rule.market === "fixed", lists = { market: list.filter((x) => ["sell", "buy"].includes(x.do)), charters: list.filter((x) => x.do === "charter"), open: list.filter((x) => ["take", "withdraw"].includes(x.do)) };
      const rivals = Array.from({ length: p.seats }, (_, o) => o).filter((o) => o !== s), left = Math.min(p.offers, p.rule.offers - p.deals.filter((d) => d.from === s).length);
      const whos = [fixed ? { value: "bank", label: "Bank", note: "at your rates" } : { value: "market", label: "Market", note: "sell and buy" },
        ...(p.rule.charters ? [{ value: "charters", label: "Charters", note: lists.charters.length ? "2 points" : "none you can fill", off: !lists.charters.length }] : []),
        ...(p.rule.offers ? [...rivals.map((o) => ({ value: o, label: NAMES[o], rgb: RGB[o], note: `${total(p.hands[o])} goods` })), { value: "any", label: "Anyone", note: "stays open" }] : []),
        ...(lists.open.length ? [{ value: "open", label: "Open offers", note: `${lists.open.length} to take or withdraw` }] : [])];
      if (!whos.some((w) => w.value === draft.who && !w.off)) draft.who = whos[0].value;
      row("Trade with", whos, draft.who, (v) => { draft.who = v; where = null; T.refresh(); });
      if (lists[draft.who]) list = lists[draft.who];
      else {
        const bank = draft.who === "bank", [n, k] = TERMS[draft.terms], to = draft.who === "any" ? NONE : draft.who;
        if (draft.get === draft.give) draft.get = (draft.give + 1) % 4;
        row("You give", goods(-1, (g) => (bank ? `${rateOf(p, s, g)} for 1` : `have ${h[g]}`), (g) => h[g] < (bank ? rateOf(p, s, g) : 1)), draft.give, (v) => { draft.give = v; if (draft.get === v) draft.get = (v + 1) % 4; T.refresh(); });
        row("You get", goods(draft.give, (g) => `have ${h[g]}`), draft.get, set("get"));
        if (!bank) row("Terms: yours for theirs", TERMS.map(([x, y], i) => ({ value: i, label: `${x} for ${y}`, off: h[draft.give] < x })), draft.terms, set("terms"));
        const want = bank ? { do: "swap", give: draft.give, get: draft.get } : { do: "offer", to, give: draft.give, get: draft.get, n, k };
        m = all.find((x) => same(x, want)) || null;
        list = [];
        none = m ? "" : bank ? `You need ${rateOf(p, s, draft.give)} ${GOODS[draft.give]}` : p.left <= 0 ? "No actions left" : left <= 0 ? "No offers left this turn" : h[draft.give] < n ? `You need ${n} ${GOODS[draft.give]}`
          : to !== NONE && p.hands[to][draft.get] < k ? `${NAMES[to]} has too little ${GOODS[draft.get]}` : p.tried.includes([to, draft.give, draft.get, n, k].join(" ")) ? "Turned down this turn" : "An offer like it is already open";
        if (!bank && left > 0) rows.push(el("p", `${left} ${left === 1 ? "offer" : "offers"} left this turn. ${to === NONE ? "It stays open until taken, withdrawn, or the round ends." : "They answer at once, and may counter."}`, "hint"));
      }
    } else if (p.phase === "answer" && !a.countered) {
      const counters = list.filter((x) => x.do === "counter");
      list = list.filter((x) => x.do !== "counter");
      if (counters.length) extra = [{ value: "counter", label: "Counter-offer", note: "name your terms" }];
      if (where === "counter" && counters.length) {
        const can = (g, t) => counters.some((x) => x.get === g && (t === undefined || (x.n === TERMS[t][0] && x.k === TERMS[t][1])));
        if (!can(draft.back)) draft.back = counters[0].get;
        if (!can(draft.back, draft.counter)) draft.counter = TERMS.findIndex((_, t) => can(draft.back, t));
        row("You give", goods(a.give, (g) => `have ${h[g]}`, (g) => !can(g)), draft.back, set("back"));
        row(`For ${NAMES[a.from]}'s ${GOODS[a.give]}`, TERMS.map(([x, y], t) => ({ value: t, label: `Give ${y}, get ${x}`, off: !can(draft.back, t) })), draft.counter, set("counter"));
        m = counters.find((x) => x.get === draft.back && x.n === TERMS[draft.counter][0] && x.k === TERMS[draft.counter][1]) || null;
      }
    } else if (p.phase === "spoil" && list.length) { // every good to lose chosen at once, then one press
      const need = p.spoil[s];
      lose = lose.map((n, g) => Math.min(n, h[g]));
      GOODS.forEach((g, i) => { if (h[i]) row(`${g}: you hold ${h[i]}, lose`, Array.from({ length: Math.min(h[i], need) + 1 }, (_, n) => ({ value: n, label: String(n) })), lose[i], (v) => { lose[i] = v; T.refresh(); }); });
      const chosen = lose.reduce((a, b) => a + b, 0);
      list = [];
      none = spoiling ? "Losing them..." : chosen < need ? `Choose ${need - chosen} more to lose` : `${chosen - need} too many: lose ${need}`;
      if (!spoiling && chosen === need) m = { do: "spoils", picks: [...lose] };
      if (!spoiling) $("status").textContent += ` ${chosen === need ? "All chosen." : `${none}.`}`; // said as each is chosen, not only on the greyed button
    }
    // a place on the board is never chosen for you (it was the first in the list, often a poor one); depots are listed best first
    const values = [...list.map(keyOf), ...extra.map((x) => x.value)], places = list.some((x) => x.at !== undefined);
    if (!values.includes(where)) where = places ? null : values[0] ?? null;
    if (places && !m && where === null) none = "Choose a hex, on the board or in the list";
    const rank = (x) => (x.do === "depot" && x.at !== undefined ? -worth(p, x.at) : 0);
    $("wheres").hidden = !values.length || !!offer; // the card holds the answers
    $("wheres").classList.toggle("answers", p.phase === "answer");
    radio($("wheres"), [...[...list].sort((x, y) => rank(x) - rank(y)).map((x) => ({ value: keyOf(x), label: label(p, x), note: x.at === undefined ? undefined : `${yields(p, x.at, x.do === "depot")}${x.do === "depot" ? `: ${worth(p, x.at)} goods in 36 rolls` : ""}` })), ...extra], where, (v) => { where = v; T.refresh(); });
    $("desk").hidden = !rows.length;
    $("desk").replaceChildren(...rows);
    m ||= list.find((x) => keyOf(x) === where) || null;
    $("do").hidden = !!offer && where !== "counter"; // the card's own buttons answer; the main button sends a counter-offer
    $("do").disabled = !m;
    $("do").textContent = skinned(m ? label(p, m) : none);
    $("do").onclick = () => { if (!m || !T.ready()) return; if (m.do === "spoils") spoilAll(T, m.picks); else T.play(m); };
    $("end").hidden = p.phase !== "main";
    $("end").onclick = () => { if (T.ready()) T.play({ do: "end" }); };
    T.board.light(list.filter((x) => x.at !== undefined).map((x) => x.at), { aim: m?.at ?? -1 });
    if (kind !== seenKind) { seenKind = kind; [$("desk"), $("wheres")].find((e) => !e.hidden)?.scrollIntoView({ block: "nearest" }); } // a new choice brings its rows into view, clear of the row below
  },
  listing: (T) => { if (T.match.position.corner) return C.listing(T); const p = T.match.position; return { head: ["Hex", "Gives", "In 36 rolls", "Port", "Built"], rows: p.land.map((l, i) => i).filter((i) => p.land[i]).map((i) => [nameOf(p, i), yieldOf(p, i) || "waste", pips(p, i), p.port[i] === NONE ? "" : portText(p.port[i]), [p.depot[i] !== NONE && `${NAMES[p.depot[i]]}'s ${p.town[i] ? "town" : "depot"}`, p.route[i].length && `routes: ${p.route[i].map((s) => NAMES[s]).join(", ")}`, p.gate === i && "the toll gate"].filter(Boolean).join("; ")]) }; },
  changed: (T) => { where = null; C.changed(); card(T); },
  // p60: answering an offer in another's turn is not your turn: the banner waits. Trades between others, and repeated offers to
  // you, go to the log only. A new offer card takes the keyboard.
  answering: (p) => p.phase === "answer",
  quiet: (T, e) => quietOffer(e, viewer, book, T.match.position.round),
  landing: () => { const at = landOn; landOn = null; return at; },
  seen(T, events) { // what just happened to the one person at the table, said at once: the roll and who gathered what, goods taken, an offer answered
    card(T);
    const me = T.solo() ? T.kinds.indexOf("you") : -1, said = [], p = T.match.position;
    if (T.demo) return;
    viewer = viewerOf(T.kinds, T.solo());
    noteOffers(book, events, p.round, viewer);
    if (me < 0) return;
    if (p.corner) { const said = C.seenSay(T, events, me), rolled = events.some((e) => e.kind === "harvest"); if (said.length) setTimeout(() => toast(said.join(" ")), rolled && moving(T) ? 1500 : 0); return; }
    for (const e of events) {
      if (e.kind === "harvest" && e.got.some((g) => g.some((v) => v))) { // the summary line: your goods first, then the others'
        const others = e.got.flatMap((g, s) => (s !== me && g.some((v) => v) ? [`${NAMES[s]} gets ${costText(g)}.`] : []));
        said.push(`${e.n} pays. ${e.got[me].some((v) => v) ? `You gather ${costText(e.got[me])}.` : "Nothing for you."}${others.length ? ` ${others.join(" ")}` : ""}`);
      } else if (e.kind === "harvest" && !events.some((x) => x.kind === "roll" && x.raid)) said.push(`${e.n}: nothing pays.`);
      if (e.kind === "toll" && e.from === me) said.push(`${NAMES[e.seat]} takes 1 ${GOODS[e.good]} from you.`);
      if (e.kind === "toll" && e.seat === me && e.from !== NONE) said.push(`You take 1 ${GOODS[e.good]} from ${NAMES[e.from]}.`);
      if (e.kind === "toll" && e.seat !== me && e.from !== me && e.from !== NONE) said.push(`${NAMES[e.seat]} takes a good from ${NAMES[e.from]}.`);
      if (e.kind === "award" && e.from === me) said.push(`${NAMES[e.seat]} takes the ${AWARDS[e.what]} from you.`);
    }
    // said once the goods have landed (the dice and the flights first); at once with motion off. It follows the move's own line
    const rolled = events.some((e) => e.kind === "harvest"), line = said.join(" ");
    if (said.length) setTimeout(() => toast(line), rolled && moving(T) ? Math.round(1500 * (settings.speed === "fast" && !T.human() ? 0.6 : 1)) : 0);
  },
  keys(T, k, e) {
    if (k === "e") $("end").click();
    else if (k === "l" && T.match.position.roll) ledger(T);
    else if (k === "t" && T.match.position.corner && !$("sources").hidden) { C.kind("trade"); T.refresh(); }
    else if (k === "t" && !$("sources").hidden && legal(T).some((m) => kindOf(m) === "trade")) { kind = "trade"; where = null; T.refresh(); }
    else if (k === "enter" && $("wheres").contains(document.activeElement) && document.activeElement.matches("[role=radio]")) { e.preventDefault(); document.activeElement.click(); if (!$("do").disabled) $("do").click(); } // Enter on a place chooses it and acts
    else if (k === "enter" && !(document.activeElement instanceof HTMLButtonElement && document.activeElement.id !== "do")) { e.preventDefault(); $("do").click(); }
  },
  rules: (classic, p) => { if (p ? p.corner : classic) return [...C.rules(p), ...(classic ? [INSPIRED] : [])]; const r = p?.rule || Object.fromEntries(Object.entries(SWITCHES).map(([k, o]) => [k, o.normal])); return [ // before a game: Traditional's
    `The first to ${r.goal} points wins. A depot is worth 1, a town 2, each award 2, a seal 1.`,
    "Each turn begins with a roll. Every hex showing that number gives one of its good to each depot on it or beside it. A town takes two from its own hex, and one from each hex beside it. A dark hex gives nothing.",
    `Build: a route (${costText(COST.route)}) on a hex beside your routes or depots; a depot (${costText(COST.depot)}) on a hex your routes reach, with no depot on it or beside it; a town (${costText(COST.town)}) in place of a depot.`,
    r.market === "falling" ? "Sell goods for coin: 3, then 2, then 1 as more of a good is sold; prices recover each turn. Buy any good for 4 coin." : "Swap 4 of one good for 1 of any other at the bank, 3 at a port hex of yours, 2 at a port for that good. Each port's rate is printed on the sea beside its flag: 3:1, or 2:1 and the good.",
    "Offer one player a good for one of theirs, one for one or up to three for one either way: they take it, turn it down, name other terms once (a counter-offer, which you take or turn down), or leave it open to take on their own turn. Or offer it to anyone. An open offer stands until it is taken, you withdraw it, or the round ends. An offer turned down cannot be made again that turn.",
    "A bot trades when the swap brings its next build closer and costs it less than the bank would, or when it gets more goods than it gives and needs none of them. It never trades with a player two points from winning, never leaves an offer open, and asks the leader for two for one. The easy bot simply gives what it has more of.",
    ...(r.plans ? [`Draw a plan for ${costText(COST.plan)}: a harvest (two each of the two goods you hold least), two free routes, a toll (move the gate and take a good), or a seal worth a point at once. A plan can be played the turn it is drawn; play one plan a turn.`] : []),
    ...(r.gate || r.hand ? [`${r.roll === "high" ? "Doubles are" : "A 7 is"} the raid roll${r.roll === "high" ? "" : ": no hex carries a 7, so nothing yields"}.${r.hand ? ` Anyone holding more than ${r.hand} goods loses half, rounded down, and chooses what.` : ""}${r.gate ? " Then the roller moves the toll gate to another hex and takes one good, unseen, from a rival with a depot on it or beside it. The hex under the gate yields nothing until it moves." : ""}`] : []),
    ...(r.awards ? [`Awards, 2 points each, held by whoever leads and passed on when beaten: the Great Road, for the most routes in one joined network (at least ${AWARD.road})${r.gate && r.plans ? `, and the Toll Warden, for the most tolls played (at least ${AWARD.warden})` : ""}.`] : []),
    ...(r.charters ? ["Charters: three public orders for six goods. Fill one for 2 points. Joining two ports with your routes scores 2."] : []),
    `Openings: each player places a depot and a route, in order and then back again. The second depot starts you with ${r.opening === "full" ? "one good for every hex on it or beside it" : "one of each good on it or beside it"}.`,
    ...(r.spare ? [`The gentle gate: the toll gate takes nothing from a player with ${r.spare} points or fewer.`] : []),
    "Each roll rings the numbers that yield in silver, and the log says who got what. Builds you cannot pay for yet stay in the list, greyed, with what is missing; the cost card shows them all, with your bank rates.",
    "Rolls and goods (the Rolls button, or L) shows every roll so far against the long run, each player's rolls and single dice against fair dice with a plain word on whether the spread is ordinary chance, what each player has gathered, every roll in order, and the seed's fingerprint, then the seed itself when the game ends. The dice come from the game's seed and are never adjusted; all of it is counted again from the seed and moves, the same in a save, a replay and node tools/rolls.mjs. Bots see what you see and roll the same dice from the same seed.",
    "Keys: Tab and arrows choose, Enter acts, T trades, L shows the rolls, E ends the turn, U takes back.",
    ...(classic ? [INSPIRED] : []),
  ]; },
});
