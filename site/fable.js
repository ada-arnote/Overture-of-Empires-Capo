// SPDX-License-Identifier: AGPL-3.0-or-later
// Shanty of the Shores on the table: choose a hall or a unit, then what to build or where it goes.
import { EDGE, EXPANSIONS, FORT_GUARD, NONE, SAFETY, SLAY, SWITCHES, TWO, WOOD, act, beats, boardOf, cellsOf, defence, edgeOf as startEdge, fable, farmPrice, goalOf, landOf, nameOf, raiseOf, palmAt, territories, topOf, upcoming, upkeepOf } from "../src/games/fable/rules.js";
import { choose, thinking } from "../src/games/fable/bot.js";
import { villageName } from "../src/games/fable/names.js";
import { ISLANDS, SEAS, island, open, step, stepOf } from "../src/games/fable/ladder.js";
import { createMatch } from "../src/core/index.js";
import { $, NAMES, PAPER, RGB, createTable, el, radio, sheet, toast } from "./table.js";
import { hexBoard } from "./hexboard.js";
import { groundOf } from "../src/map/style.js";
// words hook (p21-table): click or tap, the app or this browser (site/words.js)
import { wording, skinned } from "./words.js";
// p62: the feel of the game: a turn's pay, land cut off, a bot's turn in a line, how the game turned (site/fableview.js)
import { aheadLine, began, cutOff, fallen, passedTurn, payLine, payday, storyLines, storyOf, tellTurn, turnOf } from "./fableview.js";

const SEA = [72, 110, 122], SHALLOW = [98, 138, 146], GRASS = [[150, 186, 104], [142, 180, 98], [158, 190, 112]], RANK = ["", "Farmhand", "Pikeman", "Knight", "Lord"];
let source = null, where = null, build = "raise", give = null, yes = null, sure = false, listed = false, lister = null; // listed: the places shown as a list too (the map is the main way) // source: "h12" a hall, "u7" a unit; give: the concede button, sure: tapped once
/** Concede, once pressed, waits a few seconds for the second press; any other press, key or wheel puts it back, as E's question does. */
function disarm(T) {
  const off = (e) => { if (e?.target === give) return; stop(); if (sure) { sure = false; T.refresh(); } };
  const stop = () => { clearTimeout(t); for (const k of ["pointerdown", "keydown", "wheel"]) removeEventListener(k, off, true); };
  const t = setTimeout(off, 4000);
  for (const k of ["pointerdown", "keydown", "wheel"]) addEventListener(k, off, true);
}
let guards = [], guardsShown = "", warned = -1, braced = ""; // guards: the numbers on rival land beside the chosen village or unit; warned: the move count when End turn last warned; braced: the game whose open border End turn has named

const legal = (T) => (T.ready() ? T.match.legal() : []);
const from = (m) => (m.do === "move" ? `u${m.from}` : m.hall === undefined ? m.do : `h${m.hall}`);
const options = (T) => legal(T).filter((m) => from(m) === source && (source[0] === "u" || m.do === build));
const verb = (p, m) => (m.do === "fort" ? "Tower at" : m.do === "farm" ? "Farm at" : p.owner[m.to] !== p.seat ? (p.owner[m.to] === NONE ? "Claim" : "Take") : p.unit[m.to] ? "Join" : p.tree[m.to] ? "Clear" : "Stand");
const weight = { Take: 0, Claim: 1, Clear: 2, Join: 3, Stand: 4, "Tower at": 5, "Farm at": 5 };
const worth = (p, m) => weight[verb(p, m)] * 100 - (p.hall[m.to] ? 60 : 0) - (p.owner[m.to] !== NONE && p.owner[m.to] !== p.seat ? p.unit[m.to] * 10 : 0);
/** A hex in words: whose it is and what stands on it. */
const whatAt = (p, i) => [p.owner[i] === NONE ? "No one's" : p.owner[i] === p.seat ? "Yours" : NAMES[p.owner[i]], p.hall[i] ? "hall" : p.unit[i] ? RANK[p.unit[i]].toLowerCase() : p.fort[i] ? "tower" : p.farm[i] ? "farm" : p.tree[i] ? (p.tree[i] === WOOD ? (p.palm ? (palmAt(p, i) ? "palm" : "pine") : "wood") : "cairn") : ""].filter(Boolean).join(", ");
/** Which border a hex of yours, or no one's, is on: "on the border with Rust", or "" inland. A plain hint beside its grid code. */
const borderOf = (p, i) => {
  if (p.owner[i] !== NONE && p.owner[i] !== p.seat) return "";
  const them = [...new Set(boardOf(p).near[i].map((m) => p.owner[m]))].filter((o) => o !== NONE && o !== p.seat && o >= 0).sort((a, b) => a - b);
  return them.length ? `on the border with ${them.map((o) => NAMES[o]).join(" and ")}` : "";
};
/** What guards a hex best, and from where: a unit, a fort or a village on it or beside it. */
function guardOf(p, c) {
  let n = 0, at = -1;
  if (p.owner[c] === NONE) return { n, at, what: "" };
  for (const x of [c, ...boardOf(p).near[c]]) { const g = p.owner[x] === p.owner[c] ? Math.max(p.unit[x], p.hall[x], p.fort[x] ? FORT_GUARD : 0) : 0; if (g > n) { n = g; at = x; } }
  return { n, at, what: at < 0 ? "" : p.unit[at] === n ? RANK[n].toLowerCase() : p.fort[at] ? "tower" : "hall" };
}
/** The land of the chosen village or unit, and the hexes beside it that are not the player's. */
function reach(p) {
  const t = source && territories(p, p.seat).find((x) => x.cells.includes(Number(source.slice(1))));
  if (!t) return null;
  const inside = new Set(t.cells), edge = new Set();
  for (const c of t.cells) for (const m of boardOf(p).near[c]) if (!inside.has(m) && !p.water[m] && p.owner[m] !== p.seat) edge.add(m);
  return { t, edge };
}
/** Why a hex cannot be taken from the chosen village or unit, in a sentence. */
function refusal(p, i) {
  const r = reach(p), rank = source[0] === "u" ? p.unit[Number(source.slice(1))] : 1;
  if (!r || !r.edge.has(i)) return "It cannot reach there: a unit takes only land beside its own territory.";
  if (p.rule.opening === "truce" && p.round === 1 && p.owner[i] !== NONE) return "Round 1 is a truce: nobody takes a rival's land yet.";
  const g = guardOf(p, i), need = g.n + 1;
  if (source[0] === "u" && p.moved[Number(source.slice(1))]) return "That unit has moved this turn.";
  if (!g.n || beats(p, rank, g.n)) return "It cannot go there now.";
  return `${nameOf(p, i)} is guarded ${g.n} by the ${g.what} at ${nameOf(p, g.at)}. ${need <= topOf(p) ? `It takes a ${RANK[need].toLowerCase()}${source[0] === "h" ? ": a new farmhand takes only unguarded land" : ""}.` : "Nothing can take it while that stands."}`;
}
/** A territory's money in a sentence. */
const money = (t) => `${t.purse} coin. Earns ${t.income}, pays ${t.upkeep}: ${t.net >= 0 ? "+" : ""}${t.net} a turn.`;
/** The territories that cannot pay their units at the start of the player's next turn. */
const doomed = (p) => territories(p, p.seat).filter((t) => t.purse + t.net < 0 && t.cells.some((c) => p.unit[c]));
// ---- fable first hook: what a newcomer is told before it costs them: a rival's two turns running, the coin, joining ----
/** The rival that has both of the next two turns (the last of this round and the first of the next), or -1. */
const twice = (p) => { const [a, b] = upcoming(p, 2); return a && b && a.seat === b.seat && a.seat !== p.seat ? a.seat : -1; };
/** The player's border hexes that nothing guards: beside a rival's land, with no unit, fort or village on or beside them. */
const bare = (p) => p.owner.flatMap((o, c) => (o === p.seat && defence(p, c) < 1 && boardOf(p).near[c].some((m) => p.owner[m] !== NONE && p.owner[m] !== p.seat) ? [c] : []));
/** The warning: who moves twice running next, or that you do. */
function warning(p) {
  const [a, b] = upcoming(p, 2);
  if (!a || !b) return "";
  if (a.seat === b.seat && a.seat !== p.seat) {
    return `${NAMES[a.seat]} moves twice in a row next: last in round ${p.round}, then first in round ${b.round}. ${bare(p).length ? "Before you end the turn, stand units on your border, most of all beside their units: a unit guards its own hex and every hex beside it." : "Your border is guarded."}`;
  }
  if (a.seat === p.seat) return `You move twice in a row: now, and first in round ${a.round}. Strike now, and again before ${NAMES[upcoming(p, 3).find((x) => x.seat !== p.seat)?.seat ?? 0]} can answer.`;
  return "";
}
/** One tip for this turn, or nothing: the coin in round 1, then how guarded land is taken. */
function tip(T, p) {
  const rivals = Array.from({ length: p.seats }, (_, s) => s).filter((s) => s !== p.seat && cellsOf(p, s) > 0), why = p.rule.order === "rotate" ? `, because ${p.seat === 1 ? "you strike" : `${NAMES[1]} strikes`} first after the truce` : "";
  if (p.round === 1 && p.rule.start === "dealt" && p.rule.savings === "own") return "Each territory starts with its own savings, 2 a hex up to 10, and a lone hex has none. Your purses already hold this turn's pay; a rival is paid when its turn begins.";
  if (p.round === 1 && p.rule.start === "dealt") {
    const net = territories(p, p.seat).reduce((n, t) => n + t.net, 0), them = rivals.map((s) => NAMES[s]).join(" and ");
    const first = startEdge(p.seats, 0), late = p.rule.order === "rotate" ? `, because ${p.seat === 0 ? "you move" : `${NAMES[0]} moves`} last in round 2` : "";
    const edge = p.seats < 4 ? (p.seat === 1 ? ` The others start ${EDGE} richer${why}.` : ` You start ${EDGE} richer${why}.`) : !first ? "" : p.seat === 0 ? ` You start ${first} richer${late}.` : ` ${NAMES[0]} starts ${first} richer${late}.`;
    return `Your purses already hold this turn's pay (${net >= 0 ? "+" : ""}${net}); ${them} ${rivals.length === 1 ? "is" : "are"} paid when ${rivals.length === 1 ? "its" : "their"} turn begins. Every side starts with the same coin, shared among its halls by their land.${edge}`;
  }
  if (p.round === 1 && p.rule.opening === "truce") return "Round 1 is a truce: buy farmhands, clear woods and guard your border. Taking a rival's land starts in round 2.";
  const all = legal(T), ready = all.some((m) => m.do === "move"), buy = all.some((m) => m.do === "raise");
  if (!strikes(T, false).length && (ready || buy) && territories(p, p.seat).some((t) => t.cells.some((c) => boardOf(p).near[c].some((m) => p.owner[m] !== NONE && p.owner[m] !== p.seat && defence(p, m) >= 1))))
    return "Their border is guarded, so it takes a higher rank: move one unit onto another, or buy a farmhand onto one, and they join (two farmhands make a pikeman, which takes land a farmhand guards).";
  return "";
}
const costOf = (p, m, t) => (m.do === "fort" ? p.rule.fort : m.do === "farm" ? farmPrice(p, t.cells) : raiseOf(p));

function tap(T, i) {
  if (!T.ready() || i >= boardOf(T.match.position).size) return;
  const p = T.match.position, go = source && options(T).find((m) => m.to === i), ready = p.owner[i] === p.seat && p.unit[i] && legal(T).some((m) => from(m) === `u${i}`);
  // a unit's step goes at once, and so does a purchase that leaves its purse able to pay; one that would not is aimed by the first tap
  // (the panel says why, in red) and bought by a second (or by the button); a ready unit of yours is chosen rather than joined
  if (go && !(source[0] === "h" && ready)) {
    if (go.do === "move" || where === i || !short(p, go)) return T.play(go);
    where = i;
    return T.refresh();
  }
  if (p.owner[i] === p.seat) {
    const all = legal(T), t = territories(p, p.seat).find((x) => x.cells.includes(i)), unit = `u${i}`, hall = t && `h${t.hall}`;
    if (p.unit[i] && source !== unit && all.some((m) => from(m) === unit)) source = unit;
    else if (hall && source !== hall && all.some((m) => from(m) === hall)) { source = hall; if (!all.some((m) => from(m) === hall && m.do === build)) build = "raise"; }
    else if (source) source = null;
    else return toast(p.unit[i] ? "That unit has moved this turn." : !t ? "A lone hex earns nothing and cannot act." : `A farmhand costs ${raiseOf(p)}. This territory has ${t.purse}.`);
    where = null;
    return T.refresh();
  }
  if (p.water[i]) return undefined;
  return toast(source ? refusal(p, i) : "Choose one of your halls or units first.");
}
/** Would this move leave its territory unable to pay its units next turn? */
function short(p, m) { const q = act(p, m).position, u = territories(q, p.seat).find((x) => x.cells.includes(m.to)); return !!u && u.purse + u.net < 0 && u.cells.some((c) => q.unit[c]); }
/** What the chosen village or unit has, and what the aimed move would leave: the purse is seen before it is spent. */
function ledger(T, p, m, ts) {
  const at = source ? Number(source.slice(1)) : -1, t = ts.find((x) => x.cells.includes(at)), out = [];
  if (t) out.push(el("span", `${villageName(p, t.hall)}: ${money(t)}`));
  if (t && m) {
    const made = act(p, m), q = made.position, u = territories(q, p.seat).find((x) => x.cells.includes(m.to)), took = made.events.find((e) => e.kind === "take");
    if (u) {
      const short = u.purse + u.net < 0 && u.cells.some((c) => q.unit[c]), turns = u.net < 0 ? Math.floor(u.purse / -u.net) : 0;
      const line = el("span", `After: ${u.purse} coin, ${u.net >= 0 ? "+" : ""}${u.net} a turn${u.cells.length !== t.cells.length ? `, ${u.cells.length} hexes` : ""}.${short ? " It could not pay next turn: every unit there would disband." : u.net < 0 ? ` It can pay for ${turns} more ${turns === 1 ? "turn" : "turns"}.` : ""}`);
      if (short) line.style.color = "var(--danger)";
      out.push(line);
    }
    const tell = [made.events.some((e) => e.kind === "split") && "This cuts their land in two.", p.hall[m.to] && p.owner[m.to] !== p.seat && "Their hall falls.", took?.lost && `Its purse of ${took.lost} is lost.`].filter(Boolean);
    if (tell.length) out.push(el("span", tell.join(" ")));
  }
  $("ledger").hidden = !out.length;
  $("ledger").replaceChildren(...out);
}
/** End the turn. A village that cannot pay is named first, once. */
function endTurn(T) {
  if (!T.ready()) return;
  const p = T.match.position, lost = doomed(p);
  if (lost.length && warned !== T.match.list.length) {
    warned = T.match.list.length;
    toast(`${lost.map((t) => villageName(p, t.hall)).join(" and ")} cannot pay next turn: every unit there would disband. End turn again to go on anyway, or first take land, clear woods or join the land to a richer hall.`);
    return;
  }
  const two = twice(p), open = two >= 0 ? bare(p).length : 0, can = legal(T).some((m) => m.do === "raise" || m.do === "move");
  if (open && can && braced !== `${T.match.seed}/${T.kinds.join()}`) { // fable first hook: once a game, before a rival's two turns running
    braced = `${T.match.seed}/${T.kinds.join()}`;
    warned = T.match.list.length;
    toast(`${NAMES[two]} moves twice before your next turn, and parts of your border are unguarded. End turn again to go on anyway, or first stand units on the border, beside their units.`);
    return;
  }
  T.play({ do: "end" });
}
// ---- the count: what each seat did, read again from the game's own moves ----
let counted = { key: "", rows: [] };
function count(T) {
  const m = T.match, key = `${m.seed}/${m.list.length}`;
  if (counted.key === key) return counted.rows;
  const again = createMatch(fable, { seed: m.seed, options: m.options, salts: m.salts }), rows = Array.from({ length: m.options.seats }, () => ({ peak: 0, took: 0, lost: 0, raised: 0, starved: 0, cuts: 0 }));
  const peaks = () => rows.forEach((r, s) => { r.peak = Math.max(r.peak, cellsOf(again.position, s)); });
  peaks();
  for (const mv of m.list) {
    if (mv.do === "raise") rows[again.position.seat].raised++;
    let by = -1;
    for (const e of again.play(mv)) {
      if (e.kind === "take") { by = e.seat; if (e.was !== NONE) { rows[e.seat].took++; rows[e.was].lost++; } }
      else if (e.kind === "split" && by >= 0) rows[by].cuts++;
      else if (e.kind === "starve" || e.kind === "stranded") rows[e.seat].starved += e.cells.length;
    }
    peaks();
  }
  counted = { key, rows };
  return rows;
}
function countTable(T) {
  const box = el("div", undefined, "ranks"), t = el("table"), row = (cells, tag) => { const r = el("tr"); r.append(...cells.map((c) => el(tag, String(c)))); return r; }, c = count(T), p = T.match.position;
  t.append(row(["Player", "Land", "Most", "Taken", "Lost", "Raised", "Starved", "Cuts"], "th"), ...c.map((r, s) => row([NAMES[s], cellsOf(p, s), r.peak, r.took, r.lost, r.raised, r.starved, r.cuts], "td")));
  box.append(t, el("p", "Most: the most land held at once. Taken and Lost: rival hexes. Raised: farmhands bought. Starved: units lost to an empty purse. Cuts: times a rival's land was cut in two.", "about"));
  return box;
}
/**
 * p62: a turn ends. A bot's turn is told in one line (what it took, raised and made, the land it holds); a person's turn that begins
 * is told its pay. Only for the move just played: the log written again from the moves keeps the plain line.
 */
let table = null; // the table, once made: a line asked for while it is being made is the plain one
/** The turn's line: a bot's turn in one line, or the plain one for a person; then the pay of a person whose turn begins. */
function turnText(T, seat, steps, before, p, plain) {
  const next = began(before, p), out = [T.kinds[seat] === "you" ? plain : tellTurn(steps, p, seat, NAMES)];
  const pay = next >= 0 && T.kinds[next] === "you" ? payLine(payday(before, p)) : "";
  if (pay) out.push(`${T.solo() ? "Your pay" : `${NAMES[next]}'s pay`}: ${pay[0].toLowerCase()}${pay.slice(1)}`);
  return out.filter(Boolean).join(" ");
}
function doneLine(e, p) {
  const plain = `${NAMES[e.seat]} ends the turn.`, m = table?.match, T = table;
  if (!m || T.demo || m.position !== p || !m.list.length) return plain;
  const n = m.list.length;
  return turnText(T, e.seat, turnOf(m, n), m.at(n - 1), p, plain);
}
/**
 * p68: with an action limit the turn passes on the last action, with no end move: the turn's line comes after that action's lines
 * all the same (G.tail). Only for the move just played.
 */
function tail(T, events) {
  const m = T.match, steps = T.demo || events.some((e) => e.kind === "done" || e.kind === "end") ? null : passedTurn(m);
  if (!steps) return [];
  const before = steps.at(-1).before, t = turnText(T, before.seat, steps, before, m.position, "");
  return t ? [[{ kind: "passed", seat: before.seat }, t]] : [];
}
/** p62: how the game turned, at the end, under the chart of land held over the game. */
function storyBox(T) {
  if (T.demo || !T.match.list.length) return null;
  const lines = storyLines(storyOf(T.match), NAMES);
  if (!lines.length) return null;
  const box = el("div", undefined, "turned");
  box.append(el("h3", "How the game turned"), ...lines.map((t) => el("p", skinned(t))));
  return box;
}
// ---- the voyage: the ladder of islands (src/games/fable/ladder.js); what is won is kept in this browser ----
const VOYAGE = "capo-fable-voyage", SHAPE = { round: "round", lakes: "with lakes", crescent: "a crescent", arms: "long arms", chain: "a chain", isles: "a chain" }, BOT = { gentle: "gentle", easy: "easy", normal: "", hard: "hard" };
const INSPIRED = "Traditional rules are inspired by Slay, the hex island game by Sean O'Connor. Not affiliated with or endorsed by its makers. Our own map, names, numbers and art.";
function voyage() { try { const v = JSON.parse(localStorage.getItem(VOYAGE) || "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; } }
function keepVoyage(v) { try { localStorage.setItem(VOYAGE, JSON.stringify(v)); } catch { /* the voyage is then only for this visit */ } }
const wonSteps = () => Object.keys(voyage()).map(Number).filter((n) => n >= 1 && n <= ISLANDS);
/** A step's rivals in words: "2 rivals (1 hard)". */
function rivals(v) {
  const them = v.kinds.slice(1), kinds = [...new Set(them)].filter((k) => BOT[k]).map((k) => `${them.filter((x) => x === k).length} ${BOT[k]}`);
  return `${them.length} ${them.length === 1 ? "rival" : "rivals"}${kinds.length ? ` (${kinds.join(", ")})` : ""}`;
}
function sail(n) {
  const v = island(n);
  if ($("sheet").open) $("sheet").close();
  // a game in progress is asked about first, as Play asks (table.js); a finished one is not kept, so the next island just sails
  T.replacing(() => {
    T.begin(createMatch(fable, { seed: v.seed, options: v.options }), v.kinds);
    toast(`Island ${n} of ${ISLANDS}: ${v.name}. ${rivals(v)}. Par ${v.par} rounds.`);
  });
}
function voyageSheet() {
  const log = voyage(), last = open(wonSteps()), box = el("div", undefined, "stack");
  box.append(el("p", `${ISLANDS} islands in four seas, each harder than the last: more rivals, better ones, larger and stranger islands, and a start less kind to you. Win an island to open the next two. ${wonSteps().length} of ${ISLANDS} won.`));
  for (let n = 1; n <= ISLANDS; n++) {
    const v = step(n), b = el("button", `${n}. ${v.name}`, log[n] ? "quiet" : n <= last ? "main" : "quiet");
    if (v.n % 6 === 1) box.append(el("h3", SEAS[v.sea]));
    b.type = "button"; b.disabled = n > last;
    b.append(el("small", ` ${v.size}, ${SHAPE[v.isle]}, ${rivals(v)}${v.extra.length ? `, ${v.extra.join(" and ")}` : ""}. ${log[n] ? `Won in ${log[n]} rounds${log[n] <= v.par ? ", within par" : `, par ${v.par}`}.` : n <= last ? `Par ${v.par} rounds.` : "Not yet open."}`));
    b.onclick = () => sail(n);
    box.append(b);
  }
  sheet("The voyage", box, "Close", "wide");
}
// ---- the guided first game: Traditional on a small round island, against one gentle bot ----
const has = (ev, ...kinds) => ev.some((e) => kinds.includes(e.kind));
const pos = (T) => T.match.position;
/** The village of the richest territory. */
const richest = (p) => territories(p, p.seat).reduce((a, b) => (b.purse > a.purse ? b : a), { purse: -1 }).hall;
/** A unit of the player's that can still act: the chosen one, else the first. */
const idle = (T) => (source?.[0] === "u" ? Number(source.slice(1)) : legal(T).find((m) => m.do === "move")?.from);
/** Moves onto a rival's land; with `cut`, only those that split it. */
function strikes(T, cut) {
  const p = pos(T);
  return legal(T).filter((m) => m.to !== undefined && p.owner[m.to] !== NONE && p.owner[m.to] !== p.seat && (!cut || act(p, m).events.some((e) => e.kind === "split")));
}
/** Point at what makes a strike: the unit or village, then where it goes. */
function strike(T, cut) {
  const list = strikes(T, cut), mine = list.find((m) => from(m) === source);
  return mine ? mine.to : list[0] ? Number(from(list[0]).slice(1)) : null;
}
/** The lesson's join: a scout of the player's that a village can buy another onto, as { hall, to }, or null. */
const joinable = (T) => { const p = pos(T), m = legal(T).find((x) => x.do === "raise" && p.owner[x.to] === p.seat && p.unit[x.to] === 1) || legal(T).find((x) => x.do === "move" && p.unit[x.to] && p.owner[x.to] === p.seat); return m ? { hall: m.hall ?? m.from, to: m.to } : null; };
/** Is this hex of the player's beside a rival's land? */
const edgeOf = (p, c) => c !== undefined && p.owner[c] === p.seat && boardOf(p).near[c].some((m) => p.owner[m] !== NONE && p.owner[m] !== p.seat);
/** A village or unit that can put a unit on an unguarded hex of the border, or null. */
const guardable = (T) => { const p = pos(T), m = legal(T).find((x) => (x.do === "raise" || x.do === "move") && !p.unit[x.to] && edgeOf(p, x.to)); return m ? Number(from(m).slice(1)) : null; };
const LESSON = {
  // Custom's normal rules (Traditional before rules 11) with the same order every round, so the bot never moves twice running after the truce; its bot is gentle (src/games/fable/bot.js)
  seed: "lesson 21", options: { style: "custom", order: "fixed", seats: 2, isle: "round", size: "small" }, kinds: ["you", "gentle"],
  steps: [
    { at: (T) => richest(pos(T)), or: () => $("sources"), done: (T, ev) => source?.[0] === "h" || has(ev, "raise", "clear", "take", "merge"),
      say: "Joined land is a territory with one hall, and the number on its tower is its purse: choose your hall, on the map or in the list." },
    { at: (T) => (source?.[0] !== "h" ? richest(pos(T)) : where === null ? (options(T)[0]?.to ?? $("wheres")) : $("do")), or: () => $(source ? "lister" : "sources"), done: (T, ev) => has(ev, "raise", "clear", "take", "merge"),
      say: (T) => `A farmhand costs ${raiseOf(pos(T))} from that purse: ${wording().tap} a lit hex on the map and the farmhand stands there (the list does the same). Take back undoes a move.` },
    // the steps that ask for a move wait for it; Next shows only while it cannot be made this turn
    // fable first hook: joining is done, not only said
    { at: (T) => (source?.[0] !== "h" ? joinable(T)?.hall ?? richest(pos(T)) : where === null ? joinable(T)?.to ?? $("lister") : $("do")), or: () => $(source ? "lister" : "sources"), next: (T) => !joinable(T), done: (T, ev) => has(ev, "merge"),
      say: (T) => `Two units on one hex join into a higher rank: two farmhands make a pikeman, which can take land a farmhand guards. ${joinable(T) ? `Buy a second farmhand onto your first: choose the hall, then the farmhand's hex ("Join"). A pikeman's wages are ${upkeepOf(pos(T), 2)} a turn.` : "Nothing of yours can join just now: press Next, and join two units when their land is guarded."}` },
    { at: (T) => (source?.[0] === "u" ? (options(T).find((m) => pos(T).owner[m.to] === pos(T).seat)?.to ?? $("lister")) : idle(T) ?? null), or: () => $(source ? "lister" : "sources"), next: (T) => !legal(T).some((m) => m.do === "move"), done: (T, ev) => ev.some((e) => e.kind === "move" || (e.kind === "merge" && !e.raised)), // a scout bought onto another is not a walk
      say: (T) => `Units walk anywhere inside your own land and can still act after; taking land or clearing a wood ends a unit's turn. ${legal(T).some((m) => m.do === "move") ? `Choose a unit, then ${wording().tap} where it goes.` : "No unit of yours can move just now: press Next."}` },
    { at: () => document.querySelector("#seats li"), next: true,
      say: (T) => `Every turn a territory earns 1 coin a hex without woods and pays its units' wages (a farmhand ${upkeepOf(pos(T), 1)}, a pikeman ${upkeepOf(pos(T), 2)}); a purse that cannot pay loses all its units.` },
    // fable first hook: defending, done on the board: a unit on the border, before the turn ends
    { when: (T) => pos(T).round === 1, pass: (T) => pos(T).round > 1, at: (T) => (source ? (options(T).find((m) => !pos(T).unit[m.to] && edgeOf(pos(T), m.to))?.to ?? $("lister")) : guardable(T) ?? richest(pos(T))), or: () => $(source ? "lister" : "sources"), next: (T) => !guardable(T), done: (T, ev) => ev.some((e) => ["raise", "clear", "move", "merge"].includes(e.kind) && edgeOf(pos(T), e.at)),
      say: (T) => `A unit guards its own hex and every hex beside it: a rival needs a higher rank to take them. In Capo the first player changes every round, so a rival can move twice in a row; the move panel warns you, in red. ${guardable(T) ? "Stand a unit on your border, beside their land." : "Nothing of yours can reach the border now: press Next."}` },
    // fable lesson fix (p49): End turn belongs to round 1 and is left out after it; taking and cutting count only once they are shown,
    // so each is taught by the player doing it (no step is passed by a move made before it was said)
    { when: (T) => pos(T).round === 1, pass: (T) => pos(T).round > 1, at: () => $("end"), done: (T, ev) => has(ev, "done"),
      say: (T) => (pos(T).rule.opening === "truce" ? "Nobody may take a rival's land in the first round, so press End turn now." : "Press End turn when you are done.") },
    { when: (T) => pos(T).round > 1, seen: true, at: (T) => strike(T, false), or: () => $(source ? "lister" : "sources"), next: (T) => !strikes(T, false).length, done: (T, ev) => ev.some((e) => e.kind === "take" && e.was !== NONE),
      say: (T) => `Take a rival hex beside your land: your unit must outrank every unit on and beside it. A hall guards like a farmhand, a tower like a pikeman. With a unit chosen, the numbers on rival land are its guard; a red one is too strong for that unit. ${strikes(T, false).length ? `Choose the ringed unit, then ${wording().tap} a lit rival hex to take it.` : "Nothing of yours can take one this turn: join farmhands into a pikeman and try next turn, or press Next."}` },
    { when: (T) => pos(T).round > 1, seen: true, at: (T) => strike(T, true), or: () => $(source ? "lister" : "sources"), next: (T) => !strikes(T, true).length, done: (T, ev) => has(ev, "split"),
      say: (T) => `Cut a rival's territory in two: the part left without its hall has no purse, so its units starve next turn. ${strikes(T, true).length ? "The ring shows a move that cuts: make it." : "No move of yours cuts their land this turn: look again next turn, or press Next."}` },
    { at: () => (give && !give.hidden ? give : $("land")), next: true,
      say: "Win by being the last one standing: a bot concedes when it is far behind, and Concede lets you give up. That is the lesson; play on." },
  ],
};
// fable first hook: Play's first game. Its rival is an easy bot until a game against bots is won in this browser, then the usual one.
const FIRST = "capo-fable-first";
const beaten = () => { try { return localStorage.getItem(FIRST) === "won"; } catch { return false; } };
const SHAPES = [["round", "Round"], ["lakes", "With lakes"], ["crescent", "A crescent"], ["arms", "Long arms"], ["isles", "A chain of islands"]]; // isles, not chain: its islands have sea between them (src/games/fable/islands.js)
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

const T = createTable({
  game: fable, key: "fable", title: "Shanty of the Shores", won: "The island is yours.", outOf: (p, s) => p.round > 1 && cellsOf(p, s) === 0, seats: [2, 3, 4, 5, 6], normal: 3, lengths: [[10, "Short"], [14, "Normal"], [18, "Long"]], pace: (p) => (p.classic ? 240 : 480),
  cellsOf, goalOf, landOf, nameOf, choose, thinking, lesson: LESSON, hard: true,
  quickKinds: () => ["you", beaten() ? "normal" : "easy"],
  quickText: () => (beaten() ? "Traditional rules, you against the bot." : "Traditional rules, you against an easy bot. Win a game and Play brings the full-strength one."),
  // where the Traditional rules come from: shown in the How to play sheet, and for the menu's About tab
  inspired: INSPIRED,
  about: {
    classic: "Traditional: inspired by Slay.\nThe hex island rules as players know them: the island is dealt out, halls keep purses, soldiers cost wages and merge into higher ranks, woods spread over idle land, you act as often as you like and move freely inside your own land, and you play until one holds the island, or until the others, far behind, offer to surrender and you accept. Each territory starts with its own savings and the order stays the same every round. Ours: our own names for the four ranks, and a safety end after 100 rounds.",
    custom: "Custom: your own rules.\nSet every rule yourself: island shape and size, the start, actions a turn, ranks, prices, wages, woods, towers, the goal, the number of rounds, turn order, the first round and moving at home. Add any expansions on top.",
    ours: "Capo: our own variation.\nA small island settled from one hall each, three actions a turn, no woods and no towers. A quick game of about ten rounds.",
    coda: "Campaigns: coming soon.", // names hook: the words shown are table.js CAMPAIGNS
  },
  choices: [
    { key: "isle", label: "Island", normal: "round", values: SHAPES },
    { key: "size", label: "Size", normal: "medium", values: [["small", "Small"], ["medium", "Medium"], ["large", "Large"], ["huge", "Huge"]] },
    { key: "day", label: "Which", normal: "new", local: true, values: [["new", "A new one"], ["today", "Today's island"]] },
  ],
  seedOf: (o) => (o.day === "today" ? `day ${today()} ${o.isle} ${o.size} ${o.seats}` : ""),
  switches: [
    { key: "start", label: "Start", normal: SWITCHES.start.normal, values: [["dealt", "Island dealt out"], ["homes", "One hall each"]] },
    { key: "actions", label: "Actions a turn", normal: SWITCHES.actions.normal, values: [[3, "3"], [6, "6"], [99, "As many as you like"]] },
    { key: "ranks", label: "Ranks", normal: SWITCHES.ranks.normal, values: [[3, "Up to knight"], [4, "Up to lord"]] },
    { key: "price", label: "A farmhand costs", normal: SWITCHES.price.normal, values: [[5, "5"], [8, "8"], [10, "10"]] },
    { key: "wages", label: "Wages", normal: SWITCHES.wages.normal, values: [["mild", "Mild"], ["fair", "Fair"], ["harsh", "Harsh"], ["steep", "Steep"]] },
    { key: "woods", label: "Woods", normal: SWITCHES.woods.normal, values: [["none", "None"], ["slow", "Spread slowly"], ["fast", "Spread fast"], [TWO, "Pines and palms"]] },
    { key: "fort", label: "Towers", normal: SWITCHES.fort.normal, values: [[0, "None"], [12, "Cost 12"], [15, "Cost 15"], [18, "Cost 18"]] },
    { key: "goal", label: "To win", normal: SWITCHES.goal.normal, values: [["last", "Last one standing"], [60, "60%"], [75, "75%"], [90, "90%"], [100, "All of it"]] },
    { key: "limit", label: "Rounds", normal: SWITCHES.limit.normal, values: [[0, "No limit"], [15, "15"], [30, "30"], [50, "50"]] },
    { key: "order", label: "Turn order", normal: SWITCHES.order.normal, values: [["rotate", "First player moves on each round"], ["fixed", "Same first player every round"]] },
    { key: "opening", label: "First round", normal: SWITCHES.opening.normal, values: [["truce", "Truce: no taking a rival's land"], ["open", "Open from the start"]] },
    { key: "share", label: "Dealing the island", normal: SWITCHES.share.normal, values: [["even", "Even: the same land each"], ["random", "At random"]] },
    { key: "savings", label: "Start money", normal: SWITCHES.savings.normal, values: [["shared", "The same for every side"], ["own", "Each territory its own"]] },
    { key: "offer", label: "Surrender", normal: SWITCHES.offer.normal, values: [["none", "Never offered"], ["surrender", "Offered to a side far ahead"]] },
    { key: "walk", label: "Moving at home", normal: SWITCHES.walk.normal, values: [["free", "Free: the unit can still act"], ["once", "Uses the unit's move"]] },
  ],
  expansions: EXPANSIONS.map((key) => ({ key, label: { farms: "Farms", boats: "Boats", gales: "Gales" }[key], note: { farms: "Build a farm beside a hall or another farm. It pays 3 a turn, and each costs more than the last.", boats: "A unit on the coast can cross up to three hexes of sea. A landing party on one hex feeds itself for its first turn ashore; still alone after that, it disbands.", gales: "Some rounds a gale keeps boats ashore and fells some woods." }[key] })),
  stats(p, s) { const t = territories(p, s); return [["Coin", t.reduce((n, x) => n + x.purse, 0)], ["A turn", `${t.reduce((n, x) => n + x.net, 0) >= 0 ? "+" : ""}${t.reduce((n, x) => n + x.net, 0)}`]]; },
  figures: (T, s) => { const c = count(T)[s]; return [["Most", c.peak], ["Taken", c.took], ["Lost", c.lost], ["Raised", c.raised], ["Starved", c.starved], ["Cuts", c.cuts]]; },
  more: { label: "The count so far", body: countTable },
  report: storyBox,
  summary(T) {
    const r = T.match.result, p = T.match.position, n = stepOf(T.match.seed), me = T.kinds.indexOf("you"), c = me >= 0 && T.solo() ? count(T)[me] : null, why = String(r.why);
    const head = n ? `Island ${n} of ${ISLANDS}, ${step(n).name}: ${r.winners.includes(0) ? `yours in ${p.round} rounds (par ${step(n).par})` : `lost in round ${p.round}`}.` : r.winners.length > 1 ? `They ${why}.` : `${why[0].toUpperCase()}${why.slice(1)}, in ${p.round} rounds.`;
    return c ? `${head} You took ${c.took} rival ${c.took === 1 ? "hex" : "hexes"}, cut rival land ${c.cuts === 1 ? "once" : `${c.cuts} times`} and lost ${c.starved} ${c.starved === 1 ? "unit" : "units"} to hunger.` : head;
  },
  next(T) {
    const n = stepOf(T.match.seed);
    if (!n || T.kinds[0] !== "you") return null;
    const won = T.match.result.winners.includes(0);
    return won && n < ISLANDS ? { label: "Next island", go: () => sail(n + 1) } : won ? null : { label: "Sail again", go: () => sail(n) };
  },
  tail, // p68: the turn's line when the last action passes the turn
  keeps: (T, e) => (e.kind === "done" || e.kind === "passed") && T.kinds[e.seat] !== "you", // p68: a bot's turn line stays in the summary, and shows when its turn is cut short
  seen(T, events) {
    const n = stepOf(T.match.seed), end = events.find((e) => e.kind === "end");
    if (end && !T.demo && T.solo() && T.kinds.some((k) => k === "easy" || k === "normal" || k === "hard") && end.winners.length === 1 && T.kinds[end.winners[0]] === "you") try { localStorage.setItem(FIRST, "won"); } catch { /* Play keeps its easy bot */ }
    if (!n || !end || T.demo || T.kinds[0] !== "you" || !end.winners.includes(0) || end.winners.length > 1) return;
    const log = voyage(), best = log[n];
    if (!best || T.match.position.round < best) { log[n] = T.match.position.round; keepVoyage(log); }
  },
  line(e, p) {
    const who = NAMES[e.seat], name = (i) => nameOf(p, i);
    if (e.kind === "take") return e.was === NONE ? `${who} claims ${name(e.at)}.` : `${who} takes ${name(e.at)} from ${NAMES[e.was]}${e.won ? `, with ${e.won} coin` : e.lost ? `, whose purse of ${e.lost} is lost` : ""}.`;
    if (e.kind === "split") return `${who}'s land is cut in two.`;
    if (e.kind === "starve") { const t = territories(p, e.seat).find((x) => x.cells.includes(e.cells[0])); return `${who}${t ? `'s ${villageName(p, t.hall)}` : ""} cannot pay: ${e.cells.length === 1 ? "a unit disbands" : `${e.cells.length} units disband`}.`; }
    if (e.kind === "room") return `${who} needs a new hall, ${villageName(p, e.at)}, at ${name(e.at)}: ${[e.rank && `a ${RANK[e.rank].toLowerCase()}`, e.fort && "a tower", e.farm && "a farm"].filter(Boolean).join(" and ")} there is lost to make room.`;
    if (e.kind === "stranded") return `${who}'s stranded ${e.cells.length === 1 ? "unit disbands" : "units disband"}.`;
    if (e.kind === "raise") return `${who} raises a farmhand at ${name(e.at)}.`;
    if (e.kind === "clear") return `${who} clears the wood at ${name(e.at)}.`;
    if (e.kind === "merge") return `${who} makes a ${RANK[e.rank].toLowerCase()} at ${name(e.at)}.`;
    if (e.kind === "fort") return `${who} builds a tower at ${name(e.at)}.`;
    if (e.kind === "farm") return `${who} plants a farm at ${name(e.at)}.`;
    if (e.kind === "gale") return "A gale: no boats this round.";
    if (e.kind === "done") return doneLine(e, p);
    if (e.kind === "concede") return `${who} concedes. Their land is anyone's to claim.`;
    return "";
  },
  order: (events) => events.flatMap((e) => (e.kind === "take" ? [e.at] : [])),
  board(T, stage) {
    const p = T.match.position, b = boardOf(p), land = b.cells, ring = [], R = Math.max(...land.map(([q]) => q)) + 1, printed = p.classic;
    for (let q = -R; q <= R; q++) for (let r = Math.max(-R, -q - R); r <= Math.min(R, -q + R); r++) if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) === R) ring.push([q, r]);
    const cells = [...land, ...ring], sea = cells.map((_, i) => i >= land.length || !!p.water[i]), none = cells.map(() => false);
    document.body.classList.remove("atlas");
    T.motionHints = { say: skinned, ranks: RANK, payday, cutOff, fallen }; // p62: the pay, land cut off and what falls, for the motion (site/motion.js)
    return hexBoard(T, stage, {
      era: "fable", // figures hook: which sculpted pieces stand in 3D (src/map/figures.js)
      cells, rough: none, sea, ground: (i, st) => (sea[i] ? (i < land.length ? groundOf(st, "fable", "shallow", SHALLOW) : groundOf(st, "fable", "sea", SEA)) : groundOf(st, "fable", "land", printed ? GRASS : PAPER)[(i * 7 + (i >> 2)) % 3]), // styles hook: Traditional, plain green land
      owner: () => [...T.match.position.owner, ...ring.map(() => NONE)],
      reading: { rim: (st) => !groundOf(st, "fable", "fill", 0), figures: true }, // reading hook (p10-reading): an owner's colour as each tile's rim and sides, so the land still reads (a style may fill it instead: Traditional, the genre's flat owner fill); units drawn large and by rank in every look
      fit: land.flatMap((_, i) => (p.water[i] ? [] : [i, ...b.near[i].filter((m) => m < land.length)])), // the island and the sea beside it fill the view, not the whole ring of sea
      pieces() {
        const q = T.match.position, out = [], can = new Set(T.human() ? legal(T).map(from) : []); // reading hook (p10-reading): what can still act, flagged
        q.tree.forEach((t, at) => { if (t) out.push({ kind: t === WOOD ? "tree" : "cairn", at, ...(palmAt(q, at) ? { palm: true } : {}) }); }); // p77 hook: a palm (rules 10) is drawn as a tree until the board draws { palm: true } (p76)
        q.farm.forEach((f, at) => { if (f) out.push({ kind: "farm", at }); });
        q.fort.forEach((f, at) => { if (f) out.push({ kind: "fort", at, rgb: RGB[q.owner[at]] }); });
        for (let s = 0; s < q.seats; s++) for (const t of territories(q, s)) out.push({ kind: "tower", at: t.hall, rgb: RGB[s], count: t.purse, now: s === T.match.turn, warn: t.purse + t.net < 0, buy: can.has(`h${t.hall}`) });
        if (T.ready()) for (const g of guards) out.push({ kind: "token", at: g.at, n: g.n, hot: g.hot });
        q.unit.forEach((rank, at) => { if (rank) out.push({ kind: "unit", at, rank, rgb: RGB[q.owner[at]], tired: !!q.moved[at] || q.owner[at] !== T.match.turn, now: !q.moved[at] && q.owner[at] === T.match.turn, ready: can.has(`u${at}`) }); });
        return out;
      },
      tap: (i) => tap(T, i),
      can: (i) => i < land.length && (T.match.position.owner[i] === T.match.turn || (!!source && options(T).some((m) => m.to === i))),
    });
  },
  panel(T) {
    const p = T.match.position, all = legal(T), sources = [...new Set(all.map(from))].filter((s) => s[0] === "u" || s[0] === "h"), ts = territories(p, p.seat);
    if (source && !sources.includes(source)) source = null;
    const t = source && source[0] === "h" ? ts.find((x) => x.hall === Number(source.slice(1))) : null, kinds = t ? ["raise", "fort", "farm"].filter((k) => all.some((m) => from(m) === source && m.do === k)) : [];
    if (t && !kinds.includes(build)) build = kinds[0] || "raise";
    const list = source ? options(T).sort((a, b) => worth(p, a) - worth(p, b) || a.to - b.to) : [];
    if (!list.some((m) => m.to === where)) where = null; // nothing is chosen for you: the lit hexes on the map, or the list
    const idleUnits = sources.filter((x) => x[0] === "u").length, buyers = sources.filter((x) => x[0] === "h").length, lost = doomed(p);
    $("status").textContent = skinned(`${T.solo() ? "Your turn" : `${NAMES[p.seat]}'s turn`}: ${p.rule.actions < 99 ? `${p.left} of ${p.rule.actions} ${p.left === 1 ? "action" : "actions"} left, ` : ""}${idleUnits} ${idleUnits === 1 ? "unit" : "units"} ready, ${buyers} ${buyers === 1 ? "hall" : "halls"} can buy${lost.length ? `. ${lost.map((x) => villageName(p, x.hall)).join(" and ")} cannot pay next turn` : ""}.`);
    // fable first hook: a rival's two turns running, said before they come, and one tip; the lesson says its own
    const lessoned = T.match.seed === LESSON.seed, w = lessoned ? "" : warning(p), folded = innerWidth <= 820 && document.body.classList.contains("shut"), hint = lessoned || folded ? "" : tip(T, p), broke = aheadLine(p, p.seat), say = [w && el("span", w), broke && el("span", broke, "broke"), hint && el("span", hint)].filter(Boolean); // p62: a village going broke, a turn ahead
    if (w && twice(p) >= 0) say[0].style.color = "var(--danger)";
    $("ahead").hidden = !say.length;
    $("ahead").replaceChildren(...say);
    $("sources").hidden = !sources.length;
    radio($("sources"), sources.map((s) => {
      const c = Number(s.slice(1));
      if (s[0] === "h") { const x = ts.find((y) => y.hall === c); return { value: s, label: villageName(p, c), note: `${nameOf(p, c)}: ${x.purse} coin, ${x.net >= 0 ? "+" : ""}${x.net} a turn` }; }
      return { value: s, label: `${RANK[p.unit[c]]} ${nameOf(p, c)}`, note: [`costs ${upkeepOf(p, p.unit[c])} a turn`, borderOf(p, c)].filter(Boolean).join(", ") };
    }), source, (v) => { source = source === v ? null : v; where = null; T.refresh(); });
    $("builds").hidden = kinds.length < 2;
    radio($("builds"), kinds.map((k) => ({ value: k, label: { raise: "Farmhand", fort: "Tower", farm: "Farm" }[k], note: String(costOf(p, { do: k }, t || { cells: [] })) })), build, (v) => { build = v; where = null; T.refresh(); });
    // the places are played on the map: lit hexes to take or claim, dots for the rest. The list is there too, folded, for the keyboard
    if (!lister) { lister = el("button", "", "text"); lister.type = "button"; lister.id = "lister"; $("wheres").before(lister); lister.onclick = () => { listed = !listed; T.refresh(); if (listed) $("wheres").querySelector("button")?.focus(); }; }
    lister.hidden = !list.length;
    lister.textContent = listed ? "Hide the list" : `${wording().Tap} a lit hex on the map, or show them as a list (${list.length})`;
    lister.setAttribute("aria-expanded", String(listed));
    $("wheres").hidden = !list.length || !listed;
    radio($("wheres"), list.map((m) => ({ value: m.to, label: `${verb(p, m)} ${nameOf(p, m.to)}${m.sea ? " by boat" : ""}`, note: [whatAt(p, m.to), p.owner[m.to] !== p.seat && guardOf(p, m.to).n ? `guard ${guardOf(p, m.to).n}` : "", borderOf(p, m.to)].filter(Boolean).join(", "), rgb: p.owner[m.to] === NONE ? PAPER[0] : RGB[p.owner[m.to]] })), where, (v) => { where = v; T.refresh(); });
    const m = list.find((x) => x.to === where);
    $("do").disabled = !m;
    $("do").replaceChildren(skinned(m ? `${verb(p, m)} ${nameOf(p, m.to)}` : source && list.length ? "Choose where on the map" : sources.length ? "Choose a hall or unit" : "Nothing to do"));
    if (m && m.do !== "move") $("do").append(el("small", ` for ${costOf(p, m, t)}`));
    $("do").onclick = () => { const now = options(T).find((x) => x.to === where); if (now) T.play(now); };
    ledger(T, p, m, ts);
    $("end").onclick = () => endTurn(T);
    if (!give) { give = el("button", "", "text"); give.type = "button"; $("end").parentNode.after(give); } // apart from End turn, and small: it ends your game
    if (!yes) { yes = el("button", "", "text"); yes.type = "button"; yes.textContent = "Accept their surrender"; give.after(yes); yes.onclick = () => { if (T.ready()) T.play({ do: "accept" }); }; } // rules 11: the others offer to give up
    yes.hidden = !all.some((x) => x.do === "accept");
    give.hidden = !all.some((x) => x.do === "concede");
    give.textContent = skinned(sure ? "Concede: press again" : "Concede");
    give.onclick = () => { if (!T.ready()) return; if (sure) T.play({ do: "concede" }); else { sure = true; T.refresh(); toast("Press Concede again to give up this game."); disarm(T); } }; // the second step is said, not only shown
    // the guard on each rival hex beside the chosen land: red where this village or unit cannot take it
    const r = reach(p), rank = source?.[0] === "u" ? p.unit[Number(source.slice(1))] : 0, truce = p.rule.opening === "truce" && p.round === 1;
    guards = r ? [...r.edge].flatMap((c) => { const n = defence(p, c); return n ? [{ at: c, n, hot: truce || !rank || !beats(p, rank, n) }] : []; }) : [];
    const sig = `${T.match.list.length}/${guards.map((g) => `${g.at}.${g.n}.${g.hot ? 1 : 0}`).join()}`;
    if (sig !== guardsShown) { guardsShown = sig; T.board.show([], true); }
    T.board.light(list.filter((x) => ["Take", "Claim"].includes(verb(p, x))).map((x) => x.to), { ring: source ? Number(source.slice(1)) : -1, aim: where ?? -1, dots: list.filter((x) => !["Take", "Claim"].includes(verb(p, x))).map((x) => x.to) });
  },
  listing: (T) => { const p = T.match.position; return { head: ["Hex", "Whose and what"], rows: boardOf(p).cells.map((_, i) => i).filter((i) => !p.water[i]).map((i) => [nameOf(p, i), whatAt(p, i)]) }; },
  changed: () => { where = null; sure = false; },
  keys(T, k, e) {
    if (k === "e") endTurn(T);
    else if (k === "escape") { source = null; T.refresh(); } else if (k === "enter" && !(document.activeElement instanceof HTMLButtonElement && document.activeElement.id !== "do")) { e.preventDefault(); $("do").click(); }
  },
  rules: (classic, p) => [
    (p ? p.rule.order === "rotate" : !classic) ? "Whoever moves first changes every round. Of two players, the last of a round is also the first of the next, so each in turn moves twice in a row; the move panel says so in red before a rival does, and that is the time to guard your border." : "The same order every round.",
    "Land that is joined up is a territory. Each has one hall and its own purse, the number on the hall.",
    ...((p ? p.rule.start === "dealt" && p.rule.savings === "own" : classic) ? ["The island is dealt out at random, so sides start with more or less land. Each territory starts with its own savings, 2 a hex up to 10. Each side is paid at the start of its own turn, so your purses look fuller than a rival's while it waits."] : []),
    ...((p ? p.rule.start === "dealt" && p.rule.savings !== "own" : false) ? [`Every side starts with the same coin, shared among its halls by their land. Of two or three players, all but the second start ${EDGE} richer, because the second strikes first after the truce. Of four, the first starts ${startEdge(4, 0)} richer, and of five ${startEdge(5, 0)}, because it moves last in round 2. Each side is paid at the start of its own turn, so your purses look fuller than a rival's while it waits.`] : []),
    `Every turn a territory earns 1 coin for each hex without a wood${p?.farms ? ", and 3 for each farm" : ""}, and pays its units: ${[1, 2, 3, 4].slice(0, p ? p.rule.ranks : 4).map((r) => `${upkeepOf(p || { rule: { wages: classic ? SLAY.wages : SWITCHES.wages.normal } }, r)} for a ${RANK[r].toLowerCase()}`).join(", ")}. If it cannot pay, all its units disband and leave a cairn, which grows into a wood.`,
    `${p && p.rule.actions < 99 ? `You have ${p.rule.actions} actions a turn.` : "Act as often as you like, then end your turn."} ${wording().Tap} a hall to raise a farmhand for ${p ? raiseOf(p) : classic ? SLAY.price : SWITCHES.price.normal}${p?.rule.fort ? ` or build a tower for ${p.rule.fort}` : ""}, or ${wording().tap} a unit to move it, then ${wording().tap} where.`,
    "A unit moves anywhere in its territory, or takes a hex beside it. Two units on one hex join: farmhand and farmhand make a pikeman, and so on up to the top rank.",
    (p ? p.rule.walk === "free" : classic) ? "Moving inside your own land does not use a unit up, so two units can join and still strike. Taking land or clearing a wood ends its turn; a new farmhand can act at once." : "Each unit moves once a turn.",
    `A unit guards its own hex and every hex beside it. A hall guards like a farmhand and a tower like a pikeman. You need a higher rank to take guarded land${(p ? p.rule.ranks < 4 : !classic) ? "" : p && p.rule.top !== "stronger" ? "; a lord can take anything" : ", so a lord cannot take what a lord guards"}.`,
    (p ? p.rule.woods === TWO : classic) ? "Woods earn nothing. Pines fill any empty hex with two or more pines beside it; palms spread along the coast, from palm to palm; a cairn grows into a palm on the coast and a pine inland. A unit that steps in clears them, and its move is done." : "Woods earn nothing and spread over empty land. A unit that steps in clears them, and its move is done.",
    "Cut a rival's land in two, and the part without the hall starts with no money. Take a hall, and its purse is lost.",
    `With a hall or unit chosen, each guarded rival hex beside its land shows its guard as a number: red where that hall or unit cannot take it. ${wording().Tapping} one says what guards it and what rank it takes.`,
    "The move panel shows the chosen hall's purse, what it earns and pays, and what the move you are aiming would leave, before you pay for it. A purse turning red on the map cannot pay next turn, and End turn names such a hall once before it goes on.",
    "The voyage, on the title card, is a ladder of 24 islands in four seas against rivals that grow in number and skill. The menu's count so far shows what each player has taken, lost, raised and starved.",
    (p ? p.rule.goal === "last" : classic) ? `Win by being the last one standing. You may concede instead; a computer player concedes when one rival holds half the island and three times its land.${(p ? p.rule.offer === "surrender" : classic) ? " When you hold that much against every rival, the others offer to surrender: accept and you win, or play on." : ""} ${p?.rule.limit ? "After the last round" : `After ${SAFETY} rounds`}, the most land wins.` : "Reach the bright mark on the bar to win, or hold the most land after the last round.",
    "Keys: Tab and arrows choose, Enter acts, E ends the turn, Escape lets go, U takes back.",
    ...(classic ? [INSPIRED] : []),
  ],
});
table = T;
function voyageButton() { const won = wonSteps(); $("voyage").textContent = skinned(won.length >= ISLANDS ? "The voyage: all won" : `The voyage: island ${Math.min(ISLANDS, Math.max(0, ...won) + 1)} of ${ISLANDS}`); }
$("voyage").onclick = voyageSheet;
$("sheet").addEventListener("close", voyageButton);
voyageButton();
