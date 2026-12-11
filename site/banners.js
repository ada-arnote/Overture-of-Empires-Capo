// SPDX-License-Identifier: AGPL-3.0-or-later
// Concerto of Conquest on the table: place strength, attack with dice, move in, move once.
import { BAG, BOX, EXPANSIONS, FORT, HAND, NONE, SAFETY, SWITCHES, banners, bonusOf, bordersOf, boardOf, capitalsAt, capsHeld, capsToWin, cellsOf, gain, goalOf, landOf, muster, nameOf, odds, setWorth, setsOf, stands, suitOf, terms, toll, wholeOf } from "../src/games/banners/rules.js";
import { choose, thinking } from "../src/games/banners/bot.js";
import { DICE } from "../src/games/banners/dice.js";
// p81 (rulings 168 and 169): the Rolls sheet, counted again from the seed and moves, and the leader the bots cool toward
import { countsOf, recordOf } from "../src/games/banners/rolls.js";
import { SPREAD_NOTE, checkOf, chiText } from "../src/games/rolls.js";
import { leaderOf } from "../src/games/banners/lead.js";
import { settings } from "./shell.js";
import { areaPicture } from "../src/map/areas.js";
import { $, ICONS, NAMES, RGB, createTable, el, radio, sheet, toast } from "./table.js";
import { hexBoard } from "./hexboard.js";
import { startKit } from "./gamekit.js";
import { groundOf } from "../src/map/style.js";
// words hook (p21-table): click or tap, the app or this browser (site/words.js)
import { wording, skinned, term } from "./words.js";
/** A card suit in the skin's words: one card's (Foot) or many (Horses). The skin names them "drum suit" and so on, so a place or a
 *  banner that shares the word keeps it. */
const SUIT_KEYS = ["drum suit", "horn suit", "banner suit", "crown"];
const suitName = (k, many = false) => term(many ? (k === 3 ? "crowns" : `${SUIT_KEYS[k]}s`) : SUIT_KEYS[k], many ? SUIT_PLURALS[k] : SUITS[k]);
// motion hook
import { bannersDice, sail } from "./motion.js";
// p122: a ship over the water when a move or an attack crosses the sea (src/map/drift.js)
import { crossingPath } from "../src/map/drift.js";
// legacy hook: campaigns (early), behind "Campaign (early)" in the setup
import { campaign } from "./legacy.js";
// p65: the feel of the game: a battle throw by throw, strength and why, lands won whole or broken, the hand, a bot's turn, the story (site/bannersview.js)
import { SUITS, SUIT_PLURALS, battleOf, battleText, fightDice, handView, landShift, musterLine, musterParts, percent, shiftLine, storyFor, tellTurn, turnOf } from "./bannersview.js";

const SEA = [68, 108, 122], LAND = [[222, 190, 150], [206, 206, 150], [228, 200, 180], [190, 206, 178], [214, 190, 200], [226, 214, 158], [196, 200, 214], [210, 180, 150], [178, 204, 200], [224, 206, 190]];
let source = null, target = null, much = -1, shown = null, shownTie = false, shownBattle = null; // what is chosen, and the last dice thrown (p65: and that battle, throw by throw)
let drawn = null; // p122: the board and picture last drawn, where the crossings lie
// era hook (ruling 154): which sculpted pieces stand in 3D (src/map/figures.js). Looks only: kept in this browser, never in the rules.
const ERA_KEY = "capo-banners-era", ERA_NAMES = [["ancient", "Ancient"], ["medieval", "Medieval"], ["early", "Gunpowder"], ["industrial", "Industrial"], ["modern", "Modern"]];
const isEra = (v) => ERA_NAMES.some(([k]) => k === v);
let era = (() => { try { const v = localStorage.getItem(ERA_KEY); return isEra(v) ? v : "early"; } catch { return "early"; } })();
const setEra = (v) => { if (!isEra(v)) return; era = v; try { localStorage.setItem(ERA_KEY, v); } catch { /* this visit only */ } T.board?.setEra?.(v); const k = document.querySelector('select[name="era"]'); if (k) k.value = v; }; // the setup's list follows a change in Settings

const legal = (T) => (T.ready() ? T.match.legal() : []);
const keys = (list, k) => [...new Set(list.map((m) => m[k]).filter((x) => x !== undefined))];
const cap = (t) => t[0].toUpperCase() + t.slice(1);

/** What can be said about a place. */
function about(p, i) {
  const b = boardOf(p), k = b.region[i], mine = p.owner.filter((o, c) => o === p.seat && b.region[c] === k).length;
  return `${nameOf(p, i)} is in ${b.lands[k]}: ${mine} of ${b.sizes[k]} yours, worth ${bonusOf(b, k)} a turn whole.${stands(p, i) ? ` It is ${p.owner[i] === p.seat ? "your" : `${NAMES[p.owner[i]]}'s`} only province: nobody can attack it.` : ""}`;
}
/** p65: what this turn brought, and why: "You get 9: 5 for land, 4 for holding the Steppe", the cards handed in this turn counted too. */
function gotLine(T, p, g) {
  const m = T.match, steps = m.list.length ? turnOf(m, m.list.length + 1) : [], cards = steps.filter(({ move }) => move.do === "trade").reduce((n, { before, move }) => n + setWorth(before, p.seat, move.cards), 0);
  const parts = [...musterParts({ seat: p.seat, ...g }, p).map(([n, why]) => `${n} ${why}`), ...(cards ? [`${cards} for cards`] : [])];
  return `${T.solo() ? "You get" : "This turn brings"} ${g.all + cards}: ${parts.join(", ")}`;
}
/** The moves open from what is chosen, for the phase the turn is in. */
function offers(T) {
  const p = T.match.position, all = legal(T);
  if (["claim", "block", "capital"].includes(p.phase)) return { all, sources: keys(all, "at"), now: all.filter((m) => m.at === source), targets: [] };
  if (p.phase === "place" || p.phase === "setup") { const put = all.filter((m) => m.do === "place"); return { all, sources: keys(put, "at"), now: put.filter((m) => m.at === source), targets: [] }; }
  if (p.phase === "place") return { all, sources: keys(all, "at"), now: all.filter((m) => m.at === source), targets: [] };
  if (p.phase === "occupy") return { all, sources: [], now: all, targets: [] };
  const from = all.filter((m) => m.from === source);
  return { all, sources: keys(all, "from"), now: from.filter((m) => m.to === target), targets: keys(from, "to") };
}
const rolls = (p, m) => p.owner[m.to] !== p.seat;

function tap(T, i) {
  if (!T.ready()) return undefined;
  const p = T.match.position, o = offers(T);
  if (i >= p.owner.length) { source = target = null; return T.refresh(); }
  if (p.phase === "occupy") return toast("Choose how many more move in.");
  if (["claim", "block", "capital"].includes(p.phase) || p.phase === "place" || p.phase === "setup") {
    if (!o.sources.includes(i)) return toast(p.phase === "claim" ? "That province is taken." : p.phase === "block" ? "Choose a province of the still army." : p.phase === "capital" ? "Choose one of your own provinces." : o.sources.length ? "Choose one of your own provinces." : "Hand in a set of territory cards first.");
    source = i;
    return T.refresh();
  }
  if (source !== null && o.targets.includes(i)) {
    target = i; much = -1;
    return T.refresh();
  }
  if (p.owner[i] === p.seat) {
    if (!o.sources.includes(i)) return toast(p.str[i] < 2 ? "One must stay behind to hold it." : "Nothing in reach from there.");
    source = source === i ? null : i; target = null;
    return T.refresh();
  }
  if (stands(p, i)) return toast(`${nameOf(p, i)} is ${NAMES[p.owner[i]]}'s only province: nobody can attack it.`);
  return toast(source === null ? "Choose one of your provinces first." : `${nameOf(p, source)} does not border ${nameOf(p, i)}.`);
}

const PIPS = { 1: [[12, 12]], 2: [[7, 7], [17, 17]], 3: [[6, 6], [12, 12], [18, 18]], 4: [[7, 7], [17, 7], [7, 17], [17, 17]], 5: [[6, 6], [18, 6], [12, 12], [6, 18], [18, 18]], 6: [[7, 6], [17, 6], [7, 12], [17, 12], [7, 18], [17, 18]] };
function die(n, rgb, lost) {
  const ns = "http://www.w3.org/2000/svg", make = (t, at) => { const e = document.createElementNS(ns, t); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); return e; };
  const s = make("svg", { viewBox: "0 0 24 24", opacity: lost ? 0.45 : 1 }), dark = "#1a1411";
  s.append(make("rect", { x: 1, y: 1, width: 22, height: 22, rx: 5, fill: `rgb(${rgb})`, stroke: dark, "stroke-width": 1.6 }), ...PIPS[n].map(([x, y]) => make("circle", { cx: x, cy: y, r: 2.3, fill: dark })));
  return s;
}
function showDice(T) {
  const f = shown, box = $("dice");
  box.hidden = $("fought").hidden = !f;
  if (!f) { box.removeAttribute("aria-label"); return; }
  const them = f.was === NONE ? "the defenders" : NAMES[f.was], n = f.rolls.length, place = nameOf(T.match.position, f.to);
  const every = el("button", "Rolls", "text"); // p81: one press from the dice to every roll of the game
  every.type = "button"; every.title = "Every roll of the game, against fair dice (L)"; every.onclick = () => rollsSheet(T);
  $("fought").replaceChildren(skinned(shownBattle ? battleText(shownBattle, NAMES, place) : `${n === 1 ? "One throw" : `${n} throws`}: ${NAMES[f.seat]} lost ${f.lost.attacker}, ${them} lost ${f.lost.defender}. ${place} ${f.won ? "is taken" : "holds"}.`), " ", every); // p65: the two sides, the throws, the chance before and after
  const [A, D] = f.rolls[f.rolls.length - 1], row = (list, other, rgb, tie) => { const d = el("div"); list.forEach((n, i) => { const s = die(n, rgb, i < other.length && (n < other[i] || (n === other[i] && tie))); s.style.animationDelay = `${i * 45}ms`; d.append(s); }); return d; };
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", `${n > 1 ? "The last throw: " : ""}${NAMES[f.seat]} rolled ${A.join(", ")}. ${cap(them)} rolled ${D.join(", ")}.`);
  box.replaceChildren(row(A, D, RGB[f.seat], true), row(D, A, f.was === NONE ? [206, 196, 170] : RGB[f.was], shownTie));
}
const FACES = ["ones", "twos", "threes", "fours", "fives", "sixes"];
/** The open bag of throws, when the game draws its dice from one: how many of each face are left in it. */
function showBag(T) {
  const p = T.match?.position, box = $("bag"), bag = p?.bag;
  box.hidden = !bag || T.demo;
  if (box.hidden) return;
  const all = bag.reduce((n, c) => n + c, 0);
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", `The bag of throws holds ${all}: ${bag.map((c, f) => `${c} ${FACES[f]}`).join(", ")}.`);
  box.replaceChildren(el("b", `Bag, ${all}`), ...bag.map((c, f) => { const s = el("span"); s.append(die(f + 1, [236, 226, 200], c === 0), String(c)); return s; }));
  box.title = `Dice are drawn from this bag. When fewer than ${BAG.low} are left, a fresh set of ${6 * BAG.each} goes in.`;
}
/** A fight shown where it happened: the last throw's dice between the two provinces, and what each side lost, rising off the map. */
function onMap(T, e) {
  const a = T.board?.at?.(e.from), d = T.board?.at?.(e.to);
  if (!a || !d || T.demo || T.hurry || settings.speed === "instant") return;
  const stage = $("stage").getBoundingClientRect(), still = document.documentElement.classList.contains("still"), quick = settings.speed === "fast" && !T.human() ? 0.6 : 1;
  const put = (node, at, ms, rise) => {
    Object.assign(node.style, { position: "fixed", left: `${stage.left + at.x}px`, top: `${stage.top + at.y}px`, transform: "translate(-50%, -50%)", zIndex: "2", pointerEvents: "none" });
    node.setAttribute("aria-hidden", "true");
    document.body.append(node);
    if (!still) node.animate([{ opacity: 0, transform: "translate(-50%, -30%) scale(.7)" }, { opacity: 1, transform: "translate(-50%, -50%)", offset: 0.15 }, { opacity: 1, transform: `translate(-50%, ${-50 - rise / 2}%)`, offset: 0.75 }, { opacity: 0, transform: `translate(-50%, ${-50 - rise}%)` }], { duration: ms * quick, easing: "ease-out" });
    setTimeout(() => node.remove(), ms * quick - 20);
  };
  const pale = [206, 196, 170], lost = (n, at, rgb) => {
    if (!n) return;
    const b = el("b", `−${n}`);
    Object.assign(b.style, { font: "800 20px/1 system-ui, sans-serif", color: "#fff", background: "#a3271b", border: `2px solid rgb(${rgb})`, borderRadius: "999px", padding: "4px 9px", boxShadow: "0 2px 8px rgba(0,0,0,.5)" });
    put(b, { x: at.x, y: at.y - 26 }, 1300, 160);
  };
  const [A, D] = e.rolls[e.rolls.length - 1], box = el("div");
  const row = (list, other, rgb, loses) => { const r = el("div"); Object.assign(r.style, { display: "flex", gap: "2px", justifyContent: "center" }); list.forEach((n, i) => { const s = die(n, rgb, i < other.length && (n < other[i] || (n === other[i] && loses))); s.style.width = s.style.height = "20px"; r.append(s); }); return r; };
  Object.assign(box.style, { display: "grid", gap: "2px", padding: "4px", borderRadius: "8px", background: "rgba(13,22,35,.82)", boxShadow: "0 2px 10px rgba(0,0,0,.5)" });
  box.append(row(A, D, RGB[e.seat], true), row(D, A, e.was === NONE ? pale : RGB[e.was], shownTie));
  if (bannersDice(T, e, shownTie)) return; // motion hook (p12): every throw is thrown on the table instead, the losses falling as they land
  put(box, { x: (a.x + d.x) / 2, y: (a.y + d.y) / 2 }, 1100, 30);
  lost(e.lost.attacker, a, RGB[e.seat]);
  lost(e.lost.defender, d, e.was === NONE ? pale : RGB[e.was]);
}

// p49: luck is told for every 100 throws a player was in. Its sum over a whole game grows with the number of throws (a long
// four-player game reached -86 and +90 over about a thousand throws each, which is ordinary chance but read as rigged)
const per100 = (r) => (r.throws ? (r.luck * 100) / r.throws : 0);
const signed = (n) => { const v = Math.round(n / 100) / 10; return v > 0 ? `+${v.toFixed(1)}` : v < 0 ? `−${Math.abs(v).toFixed(1)}` : "0.0"; };
function grid(head, rows, label) {
  const box = el("div", undefined, "ranks"), t = el("table"), tr = el("tr");
  tr.append(...head.map((h) => { const th = el("th", h); th.scope = "col"; return th; }));
  t.append(tr, ...rows.map(([name, ...cells]) => { const r = el("tr"), th = el("th", name); th.scope = "row"; r.append(th, ...cells.map((c) => el("td", String(c)))); return r; }));
  t.setAttribute("aria-label", label);
  box.append(t);
  return box;
}
/** Every die thrown so far, by player: how often each face came up, the average, and how far the dice ran ahead of the odds. */
function tally(T) {
  const { rows } = recordOf(T.match), box = el("div");
  if (!rows.some((r) => r.dice)) { box.append(el("p", "No dice have been thrown yet.")); return box; }
  box.append(grid(["Player", "Dice", "1", "2", "3", "4", "5", "6", "Average", "Luck"], rows.map((r, s) => [NAMES[s], r.dice, ...r.faces.slice(1), r.dice ? (r.faces.reduce((n, c, v) => n + c * v, 0) / r.dice).toFixed(2) : "", signed(per100(r))]), "Every die thrown"),
    el("p", "A fair die averages 3.50. Luck is the strength your dice won or saved beyond what the odds give, for every 100 throws you were in: above zero the dice ran your way, below zero against you. Most players end a game within 10 of zero. The same seed and moves always throw the same dice."));
  return box;
}
const WORD = { few: "Too few yet", usual: "Usual", unusual: "Unusual" };
/** p81 (ruling 168): each player's faces against fair dice, split three ways (thrown attacking, thrown defending, thrown against
 *  them), with the plain word on each spread. */
function fairness(T) {
  const { rows } = recordOf(T.match), box = el("div"), out = [];
  rows.forEach((r, s) => { const c = countsOf(r); for (const [k, how] of [["attack", "attacking"], ["defend", "defending"], ["against", "thrown against them"]]) if (c[k].n) out.push([`${NAMES[s]}, ${how}`, c[k].n, ...c[k].counts, (c[k].fair / 1000).toFixed(1), WORD[c[k].spread.word]]); });
  if (!out.length) { box.append(el("p", "No dice have been thrown yet.")); return box; }
  box.append(grid(["Player", "Dice", "1", "2", "3", "4", "5", "6", "Fair dice, each", "Spread"], out, "Each player's dice against fair dice"));
  const own = rows.map((r, s) => [s, countsOf(r).own]).filter(([, c]) => c.n);
  box.append(el("p", `Fair dice give each face one time in six: the "Fair dice, each" column. All of a player's own dice together: ${own.map(([s, c]) => `${NAMES[s]} ${chiText(c.spread)}, ${WORD[c.spread.word].toLowerCase()}`).join("; ")}.`), el("p", SPREAD_NOTE));
  if (T.match.position.bag) box.append(el("p", "This game draws its dice from the open bag, which keeps the faces even over a game, so its counts sit closer to fair than free dice would."));
  return box;
}
/** p81: every throw in the order thrown, newest round first, one fold for each round (its table is made when it is opened). */
function throwList(T) {
  const { list } = recordOf(T.match), p = T.match.position, box = el("div");
  if (!list.length) { box.append(el("p", "No dice have been thrown yet.")); return box; }
  const by = new Map();
  for (const t of list) { if (!by.has(t.round)) by.set(t.round, []); by.get(t.round).push(t); }
  const who = (s) => (s === NONE ? "No one's" : NAMES[s]);
  [...by.keys()].sort((x, y) => y - x).forEach((round, i) => {
    const throws = by.get(round), d = el("details"), fill = () => { if (d.childElementCount > 1) return; d.append(grid(["Move", "Attacker", "Dice", "Defender", "Dice", "Lost"], [...throws].reverse().map((t) => [String(t.move), `${who(t.seat)}, ${nameOf(p, t.from)}`, t.attack.join(" "), `${who(t.was)}, ${nameOf(p, t.to)}`, t.defend.join(" "), `${t.lost[0]} and ${t.lost[1]}${t.won ? `: ${nameOf(p, t.to)} taken` : ""}`]), `Round ${round}: every throw, newest first`)); };
    d.append(el("summary", `Round ${round}: ${throws.length} ${throws.length === 1 ? "throw" : "throws"}`));
    d.ontoggle = fill;
    if (!i) { d.open = true; fill(); }
    box.append(d);
  });
  return box;
}
/** p81: the Rolls sheet: every die by player, against fair dice, every throw, and what lets anyone check them. */
function rollsSheet(T) {
  const box = el("div");
  box.append(el("h3", "Every die thrown"), tally(T), el("h3", "Against fair dice"), fairness(T), el("h3", "Every throw"), throwList(T), el("h3", "Check it yourself"), ...checkOf(T.match).lines.map((x) => el("p", x)));
  sheet("Rolls", box, "Close", "paper");
}
/** p81 (ruling 169): the leader's mark, a crown and its word, never colour alone. */
const CROWN = "M2 8 L6 12 L10 4 L14 12 L18 8 L16 17 H4 Z";
function leadMark(p, s) {
  if (leaderOf(p) !== s) return null;
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), path = document.createElementNS(ns, "path"), node = el("span", undefined, "lead"), say = "the leader";
  svg.setAttribute("viewBox", "0 0 20 20"); svg.setAttribute("aria-hidden", "true");
  Object.assign(svg.style, { width: "1em", height: "1em", verticalAlign: "-0.12em", marginInlineStart: "4px" });
  path.setAttribute("d", CROWN); path.setAttribute("fill", "#e0b23c"); path.setAttribute("stroke", "#1a1411"); path.setAttribute("stroke-width", "1.4"); path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  node.append(svg, el("span", ", the leader", "sr"));
  node.title = "The leader: the most provinces, at least 40% of the land or half again the next player's. Bots press the leader.";
  return { node, say };
}

const words = (g, p) => { const b = boardOf(p); return g.kind === "lands" ? `Hold ${g.lands.map((k) => b.lands[k]).join(" and ")} whole${g.plus ? ", and any one other region" : ""}.` : g.kind === "share" ? `Hold ${g.many} provinces.` : g.kind === "strong" ? `Hold ${g.many} provinces with ${g.deep ?? 3} or more on each.` : `Put ${NAMES[g.seat]} out. If someone else does, hold ${g.fall ?? Math.ceil((p.owner.length * 45) / 100)} provinces.`; };
/** The cards in hand, and the sets that can be handed in. */
function cards(T) {
  const p = T.match.position, s = p.seat, hand = p.hands[s], box = $("hand"), view = handView(p, s, suitName);
  // p65: the hand at a glance: a line that counts each kind and says the best set's worth, then the cards, grouped by kind
  const sorted = [...hand].sort((x, y) => suitOf(p, x) - suitOf(p, y) || x - y);
  box.replaceChildren(...(hand.length ? [el("p", skinned(view.line), "handsum")] : []), ...sorted.map((c) => { const k = suitOf(p, c), at = c < p.owner.length ? c : -1, b = el(at < 0 ? "span" : "button", at < 0 ? "Crown: any" : `${suitName(k)}: ${nameOf(p, at)}${p.owner[at] === s ? ", yours" : ""}`); b.dataset.suit = String(k); if (at >= 0) { b.type = "button"; b.onclick = () => T.board.light([at], {}); } return b; }));
  if (p.goals) { const b = el("button", "Your secret goal"); b.type = "button"; b.onclick = () => sheet("Your secret goal", el("p", `${words(p.goals[s], p)} ${p.rule.missions === "standard" ? "You win the moment it is done." : "It counts at the start of your turn."}`)); box.append(b); }
  box.hidden = !box.children.length;
  const sets = (p.phase === "place" ? setsOf(p, s) : []).sort((x, y) => setWorth(p, s, y) - setWorth(p, s, x)); // the best set first
  $("trades").replaceChildren(...sets.map((list, i) => { const b = el("button", list.map((c) => suitName(suitOf(p, c))).join(", "), i ? "" : "best"); b.type = "button"; b.append(el("small", `hand in for ${setWorth(p, s, list)}`)); b.onclick = () => { if (T.ready()) T.play({ do: "trade", cards: list }); }; return b; }));
}
// ---- the guided first game: Traditional on a small archipelago, against one gentle bot ----
const has = (ev, ...kinds) => ev.some((e) => kinds.includes(e.kind));
const pos = (T) => T.match.position;
/** A land of the player's that lacks one province, which can be taken from next door: [land, that province], or null. */
function nearly(p) {
  const b = boardOf(p);
  let best = null;
  b.lands.forEach((_, k) => {
    const miss = p.owner.flatMap((o, i) => (b.region[i] === k && o !== p.seat ? [i] : []));
    if (miss.length === 1 && b.near[miss[0]].some((j) => p.owner[j] === p.seat) && (!best || b.sizes[k] < b.sizes[best[0]])) best = [k, miss[0]];
  });
  return best;
}
/** The fight to suggest: [from, to] with the best chance, a province that makes a land whole first. */
function aim(p) {
  const key = nearly(p)?.[1];
  let best = null, score = -1;
  p.owner.forEach((o, from) => { if (o === p.seat) for (const to of boardOf(p).near[from]) if (p.owner[to] !== p.seat) { const s = (to === key ? 2e6 : 0) + (p.str[from] > 1 ? odds(p, from, to) : p.str[from]); if (s > score) { score = s; best = [from, to]; } } });
  return best;
}
/** The neighbour with the best chance from a chosen province. */
const best = (p, from) => boardOf(p).near[from].filter((to) => p.owner[to] !== p.seat).sort((x, y) => odds(p, from, y) - odds(p, from, x))[0];
/** A land to show: one held whole, else the one nearest to whole. */
function landToShow(p) {
  const b = boardOf(p), whole = wholeOf(p, p.seat)[0], k = whole ?? nearly(p)?.[0] ?? b.lands.map((_, x) => x).sort((x, y) => p.owner.filter((o, i) => o !== p.seat && b.region[i] === x).length - p.owner.filter((o, i) => o !== p.seat && b.region[i] === y).length)[0];
  return { k, whole: whole !== undefined, at: p.owner.findIndex((o, i) => b.region[i] === k && (whole !== undefined || o === p.seat)) };
}
/** The weakest province of the player's that a rival could strike from next door. */
function exposed(p) {
  const b = boardOf(p);
  return p.owner.map((o, i) => i).filter((i) => p.owner[i] === p.seat && b.near[i].some((j) => p.owner[j] !== p.seat && p.owner[j] !== NONE)).sort((x, y) => p.str[x] - p.str[y] || x - y)[0];
}
const LESSON = {
  // its bot is gentle (src/games/banners/bot.js): nobody is struck in round 1, then at most one province a turn
  seed: "lesson 2", options: { style: "classic", seats: 2, map: "isles" }, kinds: ["you", "gentle"],
  steps: [
    { when: (T) => pos(T).phase === "setup", at: (T) => (source === null ? aim(pos(T))?.[0] : $("do")), or: () => $("sources"), done: (T, ev) => has(ev, "place"),
      say: "Win by holding 80% of the provinces. The islands are dealt out between you and a gentle bot: choose a province of yours, on the map or in the list, then press Place to add strength there." },
    { when: (T) => pos(T).phase !== "setup", at: () => $("info"), next: true, done: (T) => !["setup", "place"].includes(pos(T).phase), // the setup's placing does not count
      say: (T) => { const p = pos(T), all = muster(p, p.seat).all, lean = p.round === 1 && p.rule.opening === "lean" && p.seats === 2 && p.step === 0; return `Each turn starts with new strength to place: 1 for every three provinces you hold, at least 3, and more for every region you hold whole. ${lean ? `Moving first, you place a third of your ${all} in this first turn: ${Math.floor(all / 3)}.` : `This turn you place ${all}.`} Place it now, the same way.`; } },
    { when: (T) => pos(T).phase === "attack", at: (T) => (source === null ? aim(pos(T))?.[0] : target === null ? best(pos(T), source) ?? $("targets") : $("do")), or: () => $(source === null ? "sources" : "targets"), done: (T, ev) => (target !== null && pos(T).owner[target] !== pos(T).seat) || has(ev, "fight"),
      say: "Now attack: choose a province of yours with 2 or more, then a neighbour that is not yours." },
    { when: (T) => pos(T).phase === "attack" && target !== null, at: () => $("do"), done: (T, ev) => has(ev, "fight"), pass: (T, ev) => has(ev, "done", "move"),
      say: (T) => `If you keep rolling, your chance to take ${nameOf(pos(T), target)} is ${percent(odds(pos(T), source, target))} in 100: press Roll it out, or Roll once for a single throw.` },
    { when: (T) => pos(T).phase === "occupy", at: () => ($("amount").hidden ? $("do") : $("amount")), done: (T, ev) => has(ev, "occupy"), pass: (T) => pos(T).phase !== "occupy",
      say: "It is yours: choose how many more move in, then press the button; those left behind guard where you came from." },
    { when: (T) => pos(T).phase === "attack", at: () => $("end"), done: (T, ev) => has(ev, "done", "move"),
      say: "Attack again as often as you like; when you have done enough, press End turn (moving once also ends it)." },
    { when: (T) => pos(T).round > 1 && pos(T).phase === "place", at: (T) => exposed(pos(T)) ?? null, or: () => $("sources"), done: (T, ev) => has(ev, "place"),
      say: (T) => { const p = pos(T), at = exposed(p); return `Guard your border: a province with 1 or 2 beside a rival is easy to take.${at === undefined ? "" : ` ${nameOf(p, at)} has ${p.str[at]}.`} Place some of your ${p.left} there.`; } },
    { when: (T) => pos(T).round > 1, at: (T) => landToShow(pos(T)).at, next: true,
      say: (T) => { const p = pos(T), b = boardOf(p), { k, whole } = landToShow(p); return whole ? `You hold all of ${b.lands[k]}, so it adds ${bonusOf(b, k)} to what you place every turn; gold lines mark each region.` : `Gold lines mark the regions: hold every province of ${b.lands[k]} and it adds ${bonusOf(b, k)} to what you place every turn.`; } },
    { when: (T) => pos(T).round > 1, at: () => ($("trades").children.length ? $("trades") : $("hand").hidden ? null : $("hand")), next: true, done: (T, ev) => has(ev, "trade"),
      say: (T) => (setsOf(pos(T), pos(T).seat).length && pos(T).phase === "place" ? "You have a set: hand it in now for more strength to place." : `${pos(T).hands[pos(T).seat].length ? "You took land, so you drew a territory card" : "Take a province in a turn and you draw a territory card"}: three alike, or one of each, hand in for more strength.`) },
    { at: () => $("land"), next: true,
      say: "The bar shows each side's share of the provinces, and the bright mark is the goal: 80% of them. That is the lesson; play on." },
  ],
};
const capRule = (s) => (s.style === "ours" ? "ours" : s.style === "custom" ? (s.extra?.capital ?? SWITCHES.capital.normal) : "standard");
const NICE = { forts: ["Forts", "Spend 4 of your reinforcements to build one. It throws one more die in defence."], leaders: ["Leaders", "Each player has one. It adds 1 to your best die where it stands, and comes back two rounds after it is lost."], capitals: ["Capitals", "Hold more than half of them at the start of your turn and you win. They add 1 to the defender's best die."], secrets: ["Secret goals", "Each player is dealt one. It counts at the start of your turn."], events: ["Seasons", "Each turn may bring a harvest or a storm that closes the crossings, for the side moving only. Unrest comes at the start of a round."] };

/**
 * p65: a turn ends. A bot's turn is told in one line: what it took and from whom, the lands it made whole, what it holds now.
 * Only for the move just played: the log written again from the moves keeps the plain line.
 */
let table = null; // the table, once made: a line asked for while it is being made is the plain one
const viewer = (T) => (T.solo() ? T.kinds.indexOf("you") : -1);
function turnLine(e, p, plain) {
  const T = table, m = T?.match;
  if (!m || T.demo || m.position !== p || !m.list.length || T.kinds[e.seat] === "you") return plain;
  const n = m.list.length, steps = turnOf(m, n), start = steps.length ? steps[0].before : m.at(n - 1);
  return `${e.kind === "move" ? `${plain} ` : ""}${tellTurn(start, p, e.seat, NAMES, viewer(T))}`; // p68: "from you" when one person plays; the summary since your last turn keeps it (keeps)
}
const T = createTable({
  game: banners, key: "banners", title: "Concerto of Conquest", won: "The land is yours.", outOf: (p, s) => p.round > 1 && cellsOf(p, s) === 0, seats: [2, 3, 4, 5, 6], normal: 4, lengths: [], hard: true, nameOf,
  // bots do not linger: moving in and placing are quick, a fight is given time to be read
  pace: (p) => (p.phase === "occupy" ? 110 : p.phase === "attack" ? (p.owner.length > 40 ? 300 : 380) : 220),
  placeOf: (p, s) => (p.points ? 1000 * p.points[s] + cellsOf(p, s) : cellsOf(p, s)),
  stands: "That move stands: dice once rolled, or a territory card once drawn, are not taken back.", // take back stops here (table.js)
  roundText: (p) => (p.points ? `Round ${Math.min(p.round, p.rounds)} of ${p.rounds}` : ""),
  report(T) {
    const { rows, bold } = recordOf(T.match), p = T.match.position, box = el("div"), story = T.demo || !T.match.list.length ? [] : storyFor(T.match, NAMES);
    if (story.length) { const t = el("div", undefined, "turned"); t.append(el("h3", "How the game turned"), ...story.map((x) => el("p", skinned(x)))); box.append(t); } // p65: under the chart of land over time
    box.append(grid(["Player", "Taken", "Lost", "Fights won", "Struck down", "Fallen", "Luck per 100 throws"], rows.map((r, s) => [NAMES[s], r.taken, r.gone, `${r.won} of ${r.fights}`, r.struck, r.fallen, signed(per100(r))]), "The battle record"));
    if (bold && bold.chance < 600000) box.append(el("p", `Boldest win: ${NAMES[bold.seat]} took ${nameOf(p, bold.at)} at ${percent(bold.chance)} in 100.`, "about"));
    return box;
  },
  cellsOf, goalOf, landOf, choose, thinking, lesson: LESSON,
  markOf: (p, s) => leadMark(p, s), // p81: the leader's mark beside the name (ruling 169)
  landText: (c, goal) => `${c}, goal ${goal}`, // the goal said as one: "14/46" read as a map of 46 provinces
  about: {
    classic: "Traditional: inspired by Risk.\nThe standard world-conquest rules as players know them, on our own world at the classic size, 42 provinces in 6 regions of 9, 4, 7, 6, 12 and 4: who goes first drawn by lot, all land dealt out, 40 to 20 armies each by players placed one at a time round the table, place your armies, attack with up to 3 dice against up to 2, move in at least as many as you threw, regroup once, territory cards in sets of rising value for more armies (put a player out and you take theirs, handing in at once from six), and play until one player holds all of it. Two players share the land with a third army that never moves. With secret goals, the genre's missions in our own words. Ours: the map and its borders.\nNot affiliated with or endorsed by its makers. Our own map, names and art.",
    custom: "Custom: your own rules.\nSet every rule yourself: how the game starts, the dice and their luck, what each turn brings, the territory cards, how much land wins, the number of rounds, and how strongly empty land is held. Add any expansions on top. At three or more players, whoever trails far behind places 2 more each turn.",
    ours: "Capo: our own variation.\nTen scored rounds. Each player starts alone on one province in empty land. From round 2 you score at the start of your turn for what you still hold: 1 for every three provinces and each whole region's bonus. After round 10 everyone scores once more and the most points wins; holding 65% of the land wins at once. Nobody is put out: your last province cannot be attacked, so you can always build up there and come back, and at three or more players whoever holds the fewest provinces, under two thirds of an equal share, places 2 more each turn. Ties cost both sides, territory cards are always worth the same, and in the first round whoever moves later places more.",
    coda: "Campaigns: coming soon.", // names hook: the words shown are table.js CAMPAIGNS
  },
  choices: [{ key: "map", label: "Map", normal: "world", values: [["world", "The world"], ["isles", "An archipelago"], ["grown", "An inland sea"]] },
    { key: "era", label: "Era", normal: "early", local: true, get: () => era, set: setEra, values: ERA_NAMES }], // era hook: looks only, kept by this page
  settings: [{ label: "Era", get: () => era, set: setEra, values: ERA_NAMES, note: "The era chooses the sculpted pieces that stand on the board in 3D, in the styles that show figures. The rules are the same in every era." }], // era hook
  switches: [
    { key: "start", label: "Start", normal: SWITCHES.start.normal, values: [["dealt", "Land dealt out"], ["claimed", "Claim in turn"], ["far", "One capital each"]] },
    { key: "dice", label: "Dice", normal: SWITCHES.dice.normal, values: [["standard", "3 against 2, ties to defender"], ["guard", "4 against 3, ties to defender"], ["even", "4 against 3, ties cost both"], ["open", "3 against 3, ties cost both"], ["heavy", "5 against 3, ties to defender"]] },
    { key: "muster", label: "Each turn", normal: SWITCHES.muster.normal, values: [["floor", "1 for every 3 provinces, at least 3"], ["plus", "3, and 1 for every 3 provinces"]] },
    { key: "cards", label: "Territory cards", normal: SWITCHES.cards.normal, values: [["rising", "Worth more each time"], ["standard", "4, 6, 8, 10, 12, 15, then 5 more; 2 on a province of yours"], ["flat", "Always the same"], ["none", "None"]] },
    { key: "armies", label: "Starting armies", normal: SWITCHES.armies.normal, values: [["share", "As many as your provinces, at least 6 more"], ["box", "40, 35, 30, 25 or 20 by players"]] },
    { key: "advance", label: "After a win", normal: SWITCHES.advance.normal, values: [["one", "1 moves in, more by choice"], ["dice", "At least as many as the dice thrown"]] },
    { key: "third", label: "Two players", normal: SWITCHES.third.normal, values: [["none", "Just the two"], ["army", "A still third army holds a third of the land"], ["placed", "A still third army, its armies placed by the players"]] },
    { key: "capital", label: "Capitals", normal: SWITCHES.capital.normal, values: [["ours", "More than half, with armies and a die"], ["standard", "Chosen; hold every one, nothing more"]] },
    { key: "setup", label: "Setting up", normal: SWITCHES.setup.normal, values: [["five", "Claims back and forth, armies five at a time"], ["one", "Round the table, one at a time"]] },
    { key: "first", label: "First player", normal: SWITCHES.first.normal, values: [["seat", "The first seat"], ["drawn", "Drawn by lot"]] },
    { key: "missions", label: "Secret goals", normal: SWITCHES.missions.normal, values: [["ours", "Ours, counted at the start of a turn"], ["standard", "The genre's missions, won the moment they are done"]] },
    { key: "goal", label: "To win", normal: SWITCHES.goal.normal, values: [[65, "65% of the land"], [80, "80% of the land"], [100, "All of it"]] },
    { key: "last", label: "Knockouts", normal: SWITCHES.last.normal, values: [["out", "Lose your last province and you are out"], ["stands", "Nobody knocked out: a last province cannot be attacked"]] }, // p81 (ruling 169): the elimination switch, near the top
    { key: "rounds", label: "Rounds", normal: SWITCHES.rounds.normal, values: [[10, "10, quick"], [12, "12"], [20, "20"], [40, "40"], [0, "No limit"]] },
    { key: "score", label: "Scoring", normal: SWITCHES.score.normal, values: [["land", "Most land when the rounds end"], ["rounds", "Points every round"]] },
    { key: "order", label: "Turn order", normal: SWITCHES.order.normal, values: [["fixed", "The same each round"], ["rotate", "First seat moves on each round"]] },
    { key: "opening", label: "First turn", normal: SWITCHES.opening.normal, values: [["open", "Full strength"], ["lean", "First player gets a third (two players)"], ["grade", "Round 1 grows down the order"], ["truce", "Nobody attacks in round 1"]] },
    { key: "spoils", label: "Put a player out", normal: SWITCHES.spoils.normal, values: [["trade", "Take their cards, hand in at once at five (six with the standard cards)"], ["wait", "Take their cards, hand in next turn"]] },
    { key: "luck", label: "Dice luck", normal: SWITCHES.luck.normal, values: [["fair", "Fair dice, every throw random"], ["bag", "An open bag: each face as often as the others"]] },
    { key: "neutral", label: "Empty land held by", normal: SWITCHES.neutral.normal, values: [[1, "1"], [2, "2"], [3, "3"]] },
  ],
  // ruling 201: the genre's capitals (Traditional, or Custom's "standard") are not offered at two seats, and warned of at three
  expansions: EXPANSIONS.map((key) => ({ key, label: NICE[key][0], note: NICE[key][1], ...(key === "capitals" ? { when: (s) => capitalsAt(s.seats, capRule(s)) !== "no", warn: (s) => (capitalsAt(s.seats, capRule(s)) === "warn" ? "Short, uneven games at 3 seats." : "") } : {}) })),
  stats: (p, s) => [...(p.points ? [["Points", p.points[s]]] : []), ["Army", p.str.reduce((n, v, i) => n + (p.owner[i] === s ? v : 0), 0)], p.caps ? ["Capitals", `${capsHeld(p, s)}/${capsToWin(p)}`] : ["Territory cards", p.hands[s].length]],
  line(e, p) {
    const who = NAMES[e.seat], at = (i) => nameOf(p, i);
    if (e.kind === "place") return `${who} places ${e.n} at ${at(e.at)}.`;
    if (e.kind === "fight") return `${who} attacks ${at(e.to)} from ${at(e.from)}: ${e.lost.attacker} lost, ${e.lost.defender} struck down.`; // won or not, both sides' losses are logged
    if (e.kind === "take") return [`${who} takes ${at(e.at)}${e.was === NONE ? "" : ` from ${NAMES[e.was]}`}.`, ...landShift(e, p).map((x) => shiftLine(x, p, NAMES, e.seat))].join(" "); // p65: a land made whole or broken is said
    if (e.kind === "out") return `${who} is out. ${NAMES[e.by]} takes their territory cards.`;
    if (e.kind === "stand") return `${who} is down to ${at(e.at)}, their last province: nobody can attack it.`;
    if (e.kind === "spoils") return `${who} holds ${e.n} territory cards and hands in at once.`;
    if (e.kind === "claim") return `${who} claims ${at(e.at)}.`;
    if (e.kind === "block") return `${who} places 1 of the still army's at ${at(e.at)}.`;
    if (e.kind === "capital") return `${who} has chosen a capital.`;
    if (e.kind === "capitals") return `The capitals: ${e.at.map((c, k) => `${NAMES[k]}, ${at(c)}`).join("; ")}.`;
    if (e.kind === "trade") return `${who} hands in ${e.cards ? `${e.cards.map((c) => suitName(suitOf(p, c))).join(", ")}` : "a set"} for ${e.n}${e.at !== undefined ? `, and 2 go onto ${nameOf(p, e.at)}` : ""}.`; // p65: the set, and what it brought
    if (e.kind === "fort") return `${who} builds a fort at ${at(e.at)}.`;
    if (e.kind === "leader") return `${who}'s leader returns at ${at(e.at)}.`;
    if (e.kind === "leaderlost") return `${who}'s leader is driven off.`;
    if (e.kind === "ready") return "Everything is in place.";
    if (e.kind === "event") return e.what === "harvest" ? "A good harvest: 2 more for the side whose turn it is." : e.what === "storm" ? "Storms: the side whose turn it is cannot cross water this turn." : `Unrest: ${at(e.at)} leaves ${who}.`;
    if (e.kind === "move") return turnLine(e, p, `${who} regroups ${e.n} from ${at(e.from)} to ${at(e.to)}.`);
    if (e.kind === "done") return turnLine(e, p, `${who} ends the turn.`);
    if (e.kind === "muster") return musterLine(e, p, NAMES, table ? viewer(table) : -1); // p65: what a turn brings, and why
    if (e.kind === "score") return e.last ? `${who} scores ${e.n} at the end: ${e.all} points.` : `${who} scores ${e.n}: ${e.all} points.`;
    return "";
  },
  seen(T, events) {
    const n = T.match.list.length, before = n && !T.demo ? T.match.at(n - 1) : null;
    for (const e of events) {
      if ((e.kind === "fight" || e.kind === "move") && drawn && !T.demo) { const path = crossingPath(drawn.b, (i) => drawn.picture.at[i], e.from, e.to, drawn.picture.w); if (path) sail(T, path[0], path[1], { ta: e.from, tb: e.to, rgb: RGB[e.seat] }); } // p122: by sea, a ship crosses
      if (e.kind === "fight") { shown = e; shownBattle = before ? battleOf(before, e) : null; shownTie = terms(T.match.position, e.from, e.to).tie === "both"; showDice(T); onMap(T, e); } else if (e.kind === "muster") { shown = shownBattle = null; if (!T.demo) showDice(T); }
      // p65: a bot's fight that took nothing, and its move, are marked at the edge when out of sight (a take is marked by the table)
      if (!T.demo && !T.human() && ((e.kind === "fight" && !e.won) || e.kind === "move")) T.offView?.([e.to], RGB[e.seat], NAMES[e.seat]);
    }
    campaign.seen(T, events); // legacy hook: a campaign game is recorded as it ends
  },
  quiet: (T, e) => e.kind === "muster" && T.kinds[e.seat] !== "you", // p65: what a bot's turn brings goes to the log only
  keeps: (T, e) => (e.kind === "move" || e.kind === "done") && T.kinds[e.seat] !== "you", // p68: a bot's turn in one line stays in the summary
  next: (T) => campaign.next(T), summary: (T) => campaign.summary(T), // legacy hook: the end screen's way back to the campaign
  fresh(T) { source = target = null; much = -1; shown = shownBattle = null; showDice(T); showBag(T); },
  order: (events) => events.flatMap((e) => (e.kind === "take" ? [e.at] : [])),
  board(T, stage) {
    const p = T.match.position, b = boardOf(p), picture = areaPicture(b.fine, b.of, b.mid, b.flat ? 11 : 26, b.flat), middle = (k) => { const list = b.mid.filter((_, i) => b.region[i] === k).map((i) => picture.at[i]); return [list.reduce((n, x) => n + x[0], 0) / list.length, list.reduce((n, x) => n + x[1], 0) / list.length]; };
    const labels = b.lands.map((name, k) => ({ at: b.marks ? picture.at[b.marks[k]] : [middle(k)[0], middle(k)[1] + picture.R * 0.8], sea: !!b.marks, text: `${name.replace(/^the /, "")} +${bonusOf(b, k)}` }));
    const lines = b.ends.flatMap((e) => {
      const [x, y] = e.map((i) => picture.at[i]).sort((i, j) => i[0] - j[0]);
      if (!b.flat || y[0] - x[0] < picture.w / 2) return [[x, y]];
      return [[x, [2, (x[1] + y[1]) / 2]], [y, [picture.w - 2, (x[1] + y[1]) / 2]]]; // round the back of the world
    });
    document.body.classList.toggle("atlas", b.flat);
    drawn = { b, picture };
    T.motionHints = { say: skinned, battle: battleOf, percent, shift: landShift, parts: musterParts, board: boardOf, bonus: bonusOf, get suits() { return SUITS.map((_, k) => suitName(k)); }, suitOf }; // p65: the battle, lands and strength, for the motion (site/motion.js)
    return hexBoard(T, stage, {
      reading: { places: b.mid.map((_, i) => ({ at: i, text: nameOf(p, i) })) }, // reading hook (p10-reading): each province's name, where there is room, and under the pointer
      era, // figures hook: which sculpted pieces stand in 3D (src/map/figures.js); era hook: the player's choice
      picture, lines, labels, lands: b.region, fine: { cells: b.fine, of: b.of, mid: b.mid }, cells: [], rough: [], sea: [...b.mid.map(() => false), true],
      ground: (i, st) => { const land = groundOf(st, "banners", "continents", LAND); return i >= b.n ? groundOf(st, "banners", "sea", SEA) : land[b.region[i] % land.length]; }, // styles hook: Traditional gives each continent its own flat colour
      owner: () => [...T.match.position.owner, NONE],
      pieces: () => [...T.match.position.owner.map((seat, at) => ({ kind: "army", at, seat, rgb: RGB[seat], count: T.match.position.str[at], now: seat === T.match.turn, fort: !!T.match.position.forts?.[at], cap: T.match.position.phase !== "capital" && !!T.match.position.caps?.includes(at), leader: !!T.match.position.leaders?.includes(at) })),
        // the last dice thrown lie on the table beside the fight, as models on the rules' own faces (the tilted looks show them; the panel's dice stay for every look); p122: they tumble in as the throw is told
        ...fightDice(shown, RGB)],
      tap: (i) => tap(T, i),
      can: (i) => { const o = offers(T); return o.sources.includes(i) || o.targets.includes(i); },
    });
  },
  panel(T) {
    const p = T.match.position;
    let o = offers(T);
    if (source !== null && !o.sources.includes(source)) { source = target = null; o = offers(T); }
    if (target !== null && !o.targets.includes(target)) { target = null; o = offers(T); }
    const who = T.solo() ? "" : `${NAMES[p.seat]}: `, m = o.now[0], fight = p.phase === "attack" && m && rolls(p, m), sums = fight ? [] : keys(o.now, "n");
    if (shown && fight && target !== shown.to) { shown = null; showDice(T); } // the last fight's dice do not sit under the next one
    $("status").textContent = skinned(who + cap(p.phase === "claim" ? "claim a province" : p.phase === "block" ? "place 1 of the still army's" : p.phase === "capital" ? "choose your capital" : p.phase === "place" || p.phase === "setup" ? `place ${p.left}` : p.phase === "occupy" ? `${nameOf(p, p.pend.to)} is yours` : target !== null && fight ? `attack ${nameOf(p, target)}` : target !== null ? `regroup to ${nameOf(p, target)}` : "attack, regroup once, or end your turn"));
    const g = muster(p, p.seat);
    cards(T);
    const must = p.phase === "place" && p.hands[p.seat].length >= HAND && setsOf(p, p.seat).length > 0;
    $("info").textContent = skinned(must ? "You hold five territory cards or more. Hand in a set first." : p.phase === "claim" ? (source === null ? "Choose an empty province, on the map or in the list." : about(p, source)) : p.phase === "block" ? (source === null ? `Now 1 of the still army's ${p.still} left, on any province it holds: put it in the other player's way.` : about(p, source)) : p.phase === "capital" ? (source === null ? "Choose one of your own provinces as your capital. No one sees the others' until all have chosen." : about(p, source)) : p.phase === "setup" ? (source === null ? `${p.reserve[p.seat]} left to set out, five at a time. Choose a province of yours, on the map or in the list.` : about(p, source)) : p.phase === "place" ? (source === null ? (p.took ? "Place what the cards brought, then attack on." : gotLine(T, p, g)) + `.${p.points && p.round > 1 && !p.took ? ` You scored ${gain(p, p.seat)} for what you held.` : ""} Choose a province of yours, on the map or in the list.` : about(p, source))
      : p.phase === "occupy" ? (p.pend.least ? `One has moved in. At least ${p.pend.least} more follow, as many as the dice you threw. How many more?` : "One has moved in. How many more?")
        : fight ? `${p.str[source] - 1} against ${p.str[target]}. If you keep rolling, ${percent(odds(p, source, target))} in 100 to take it, at a likely cost of ${Math.round(toll(p, source, target) / 1000)}.`
          : target !== null ? "Moving ends your turn." : source !== null ? about(p, source) : "Choose a province of yours, then where to: on the map or in the lists.");
    $("sources").hidden = !o.sources.length;
    // your provinces at the front first, the strongest first; then the rest, the strongest first (an empty one to claim, by name)
    const front = (i) => p.owner[i] === p.seat && boardOf(p).near[i].some((j) => p.owner[j] !== p.seat && p.owner[j] !== NONE), rank = (i) => (p.owner[i] === p.seat ? (front(i) ? 0 : 1e6) - p.str[i] : 2e6);
    radio($("sources"), [...o.sources].sort((x, y) => rank(x) - rank(y) || nameOf(p, x).localeCompare(nameOf(p, y))).map((i) => ({ value: i, label: nameOf(p, i), note: p.owner[i] === p.seat ? `${p.str[i]} strong${front(i) ? ", at the front" : ""}` : "No one's" })), source, (v) => { source = v; target = null; much = -1; T.refresh(); });
    $("targets").hidden = !o.targets.length;
    const order = (i) => (p.owner[i] === p.seat ? 2000000 : -odds(p, source, i));
    radio($("targets"), [...o.targets].sort((x, y) => order(x) - order(y) || x - y).map((i) => ({ value: i, label: p.owner[i] === p.seat ? `To ${nameOf(p, i)}` : nameOf(p, i), note: p.owner[i] === p.seat ? "regroup" : `${p.owner[i] === NONE ? "No one's" : NAMES[p.owner[i]]}, ${p.str[i]} strong, ${percent(odds(p, source, i))} in 100`, rgb: p.owner[i] === NONE ? LAND[0] : RGB[p.owner[i]] })), target, (v) => { target = v; much = -1; T.refresh(); });
    $("amount").hidden = sums.length < 2;
    if (much < 0 || much >= sums.length) much = sums.length - 1;
    $("much").max = String(Math.max(0, sums.length - 1));
    $("many").min = String(sums[0] ?? 0);
    $("many").max = String(sums.at(-1) ?? 0);
    showBag(T);
    const say = () => {
      $("much").value = String(much);
      $("many").value = sums.length ? `${sums[much]}` : "";
      $("less").disabled = much <= 0;
      $("more").disabled = much >= sums.length - 1;
      $("much").setAttribute("aria-valuetext", String(sums[much] ?? ""));
      $("do").disabled = !m;
      $("do").textContent = skinned(!m ? (["place", "setup", "claim", "block", "capital"].includes(p.phase) ? "Choose a province" : "Choose an attack") : p.phase === "claim" ? "Claim it" : p.phase === "block" ? "Place it there" : p.phase === "capital" ? "Make it my capital" : p.phase === "place" || p.phase === "setup" ? `Place ${sums[much]}` : p.phase === "occupy" ? (sums[much] ? `Move in ${sums[much]} more` : "Leave it at one") : fight ? "Roll it out" : `Regroup ${sums[much]}, end turn`);
    };
    $("much").oninput = () => { much = Number($("much").value); say(); };
    // the stepper and the number box: every amount can be chosen exactly; a number out of range is brought inside it
    const step = (d) => { much = Math.max(0, Math.min(sums.length - 1, much + d)); say(); };
    $("less").onclick = () => step(-1);
    $("more").onclick = () => step(1);
    const typed = (fix) => { const v = Number($("many").value), i = sums.indexOf(Number.isInteger(v) ? Math.max(sums[0], Math.min(sums.at(-1), v)) : NaN); if (i >= 0 && (fix || sums[i] === v)) { much = i; say(); } else if (fix) say(); };
    $("many").oninput = () => { if ($("many").value !== "") typed(false); };
    $("many").onchange = () => typed(true);
    $("many").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); typed(true); $("do").click(); } };
    say();
    $("end").hidden = p.phase !== "attack";
    $("fort").hidden = p.phase !== "place" || source === null || !o.all.some((x) => x.do === "fort" && x.at === source);
    $("fort").textContent = skinned(`Fort, ${FORT}`);
    $("fort").onclick = () => { if (T.ready()) T.play({ do: "fort", at: source }); };
    $("once").hidden = !fight;
    const send = (roll) => { if (!T.ready()) return; const list = offers(T).now, go = fight ? list.find((x) => x.roll === roll) : list.find((x) => x.n === sums[much]); if (go) T.play(go); };
    $("do").onclick = () => send("all");
    $("once").onclick = () => send("once");
    $("end").onclick = () => { if (T.ready() && T.match.position.phase === "attack") T.play({ do: "end" }); };
    const hit = o.targets.filter((i) => p.owner[i] !== p.seat);
    T.board.light(p.phase === "place" || p.phase === "setup" || ["claim", "block", "capital"].includes(p.phase) ? [] : target !== null ? [target] : hit, { ring: source ?? (p.phase === "occupy" ? p.pend.to : -1), aim: target ?? -1, dots: [], arrow: source !== null && target !== null ? [source, target] : null });
  },
  changed(T) {
    const p = T.match.position;
    much = -1;
    if (p.phase !== "attack") target = null;
    if (["claim", "block", "capital"].includes(p.phase)) source = null;
    if (p.phase === "attack" && target !== null && p.owner[target] === p.seat) { source = p.str[target] > 1 ? target : source; target = null; } // go on from where you won
    if (!T.human()) source = target = null;
  },
  listing: (T) => { const p = T.match.position, b = boardOf(p); return { head: ["Province", "Whose", "Strong", "Borders"], rows: p.owner.map((o, i) => [nameOf(p, i), o === NONE ? "No one's" : NAMES[o], p.str[i], b.near[i].map((j) => nameOf(p, j)).join(", ")]) }; },
  keys(T, k, e) {
    if (k === "e") $("end").click();
    else if (k === "l") rollsSheet(T); // p81: every roll of the game
    else if (k === "r" && !$("once").hidden) $("once").click();
    else if ((k === "+" || k === "=" || k === "-") && !$("amount").hidden) $(k === "-" ? "less" : "more").click();
    else if (k === "escape") { source = target = null; T.refresh(); } else if (k === "enter" && !(document.activeElement instanceof HTMLButtonElement && document.activeElement.id !== "do")) { e.preventDefault(); $("do").click(); }
  },
  more: {
    label: "Regions and dice",
    body(T) { const p = T.match.position, b = boardOf(p), u = el("ul"), box = el("div"); const all = el("button", "Every roll, against fair dice"); all.type = "button"; all.onclick = () => rollsSheet(T); box.append(el("h3", "Every die thrown"), tally(T), all, ...(p.bag ? [el("h3", "The bag of throws"), el("p", `Left in the bag: ${p.bag.map((c, f) => `${c} ${FACES[f]}`).join(", ")}; ${p.bag.reduce((n, c) => n + c, 0)} in all. Each die is drawn from it at random, by the game's seed. It starts with ${BAG.each} of each face, and a fresh set goes in when fewer than ${BAG.low} are left.`)] : []), el("h3", "The regions"), u); u.append(...b.lands.map((n, k) => { const s = [0, 1, 2, 3, 4, 5].find((x) => x < p.seats && wholeOf(p, x).includes(k)); return el("li", `${cap(n)}: ${b.sizes[k]} provinces, ${bordersOf(b, k)} on its borders, worth ${bonusOf(b, k)} a turn. ${s === undefined ? "Nobody holds it whole." : `${NAMES[s]} holds it whole.`}`); })); return box; },
  },
  rules: (_, p) => {
    const r = p?.rule, d = DICE[r?.dice || SWITCHES.dice.normal];
    return [
      ...(r ? [`This game: ${r.start === "dealt" ? "land dealt out" : r.start === "claimed" ? "land claimed in turn" : "one capital each"}; ${r.goal === 100 ? "hold all of the land" : `hold ${r.goal}% of the land`}${r.last === "stands" ? "" : ", or be the last one left"}; ${p.rounds ? `after ${p.rounds} rounds the most ${p.points ? "points" : "land"} wins` : `no round limit, but a war still running after ${SAFETY} rounds is called off and the most land wins`}.`] : []),
      "Each turn: hand in territory cards if you like, place new strength, attack as often as you like, then regroup once or end your turn.",
      `You place ${r?.muster === "plus" ? "3, and 1 for every three provinces you hold" : "1 for every three provinces you hold, at least 3"}, and more for every region you hold whole. Gold lines mark the regions; the number by a region's name is what it pays${p && boardOf(p).pay ? ", the same in every game" : ": a third of its provinces and half of those on its borders"}.`,
      ...(r?.armies === "box" && r.start !== "far" ? [`You start with ${p ? BOX[p.seats] : "40, 35, 30, 25 or 20"} armies${p ? "" : " at 2 to 6 players"}, one on each province you are dealt among them.`] : []),
      ...(r?.third === "placed" && p?.seats === 2 && r.start !== "far" ? [`Two players: a third army holds a third of the land, starting with 1 on each of its provinces. Each time you have placed 2 of your own armies while setting up, you place 1 of its armies on any province it holds, until its ${BOX[2]} are out. It never attacks, places or moves; you win by putting the other player out or by holding all the land.`] : []),
      ...(r?.third === "army" && p?.seats === 2 && r.start !== "far" ? [`Two players: a third army holds a third of the land with ${BOX[2]} armies spread over it. It never attacks, places or moves; you win by putting the other player out or by holding all the land.`] : []),
      `To attack, ${wording().tap} a province of yours with 2 or more, then one beside it. Dashed lines over water are crossings.`,
      `You throw a die for each of your strength but one, ${d.a} at most. The defender throws one for each of theirs, ${d.d} at most. Highest meets highest: the lower one loses 1. ${d.tie === "both" ? "If they tie, both lose 1." : "Ties go to the defender."}`,
      ...(p?.points ? [`Scored rounds: from round 2, at the start of your turn you score for what you still hold: 1 for every three provinces, and each whole region's bonus${p.caps ? ", and 2 for each capital" : ""}. After round ${p.rounds} everyone left scores once more. Level on points, the most land wins.`] : []),
      ...(r?.trail && p.seats >= 3 ? [`The trailing hand, at three or more players: at the start of your turn, if you hold the fewest provinces and fewer than two thirds of an equal share of the land (under ${Math.ceil((2 * p.owner.length) / (3 * p.seats))} of ${p.owner.length} at ${p.seats} players), you place ${r.trail} more. Players tied for the fewest all get it; when everyone holds the same, nobody trails.`] : []),
      ...(r?.last === "stands" ? ["The last stand: nobody is put out. A player's last province cannot be attacked, so whoever is driven back to one province keeps it, places there each turn and can break out again. Their points stay, and the game runs all its rounds unless someone holds enough of the land."] : []),
      "Roll once, or roll it out until somebody has won. The chance and the likely cost are shown first; the dice and the losses appear on the map. When you win, choose exactly how many move in: drag the slider, press - and +, or type the number.",
      ...(r?.advance === "dice" ? ["At least as many move in as the dice you threw last, if you have them."] : []),
      "Rolls (the button by the dice, L, or Regions and dice in the menu) shows every die thrown: each player's faces against what fair dice give, split into dice thrown attacking, defending and against them, with a plain word on whether the spread is ordinary chance; every throw in order; and the seed's fingerprint, then the seed itself when the game ends. All of it is counted again from the seed and moves, the same in a save, a replay and node tools/rolls.mjs.",
      ...(r?.luck === "bag" ? [`Dice luck, an open bag: every die is drawn from a bag of throws that starts with ${BAG.each} of each face, so over a game each face comes up about as often as the others. What is left in the bag is shown under the dice. When fewer than ${BAG.low} are left, a fresh set of ${6 * BAG.each} goes in. The chances shown are worked out for fair dice, so the bag can shift them a little.`] : []),
      `Take a province in your turn and you draw a territory card. Three alike, or one of each, can be handed in for more to place. Crowns stand for any. ${r?.cards === "standard" ? "Sets bring 4, 6, 8, 10, 12 and 15 in the order anyone hands them in, then 5 more each. If a card shows a province of yours, 2 more go straight onto it, once a set." : "One more for each card that shows a province of yours."} With five cards you must hand in a set.${r?.last === "stands" ? "" : ` Put a player out and you take theirs${r?.spoils === "wait" ? "" : "; if that makes five or more, hand in at once and place what they bring"}.`}`,
      ...EXPANSIONS.filter((x) => !p || (x === "forts" ? p.forts : x === "leaders" ? p.leaders : x === "capitals" ? p.caps : x === "secrets" ? p.goals : p.event !== undefined)).map((x) => `${NICE[x][0]}: ${x === "capitals" && r?.capital === "standard" ? "When the armies are out, each player chooses one of their own provinces as a capital, unseen until all have chosen. Hold every capital, your own among them, and you win at once. Losing yours does not put you out; take it back. Capitals bring no armies and no dice." : NICE[x][1]}`),
      "The leader, marked with a crown beside the name, is the player with the most provinces once that is at least 40% of the land or half again the next player's. The bots weigh attacks on the leader more, and a bot beside the leader neither finishes off nor picks on a much weaker player.",
      `No gifts: no move hands strength, land or territory cards to another player by choice.${r?.last === "stands" ? "" : " Territory cards pass only when a player is put out."}`,
      `A soldier is 1 to 4, a horse 5 to 9, a gun 10 or more. ${wording().zoom}`,
      `${p?.first !== undefined ? `Who goes first was drawn by lot: ${NAMES[p.first]}. ` : ""}${r?.setup === "one" && r.start !== "far" ? `${r.start === "claimed" ? "Provinces are claimed one at a time round the table, then armies" : "Armies are"} placed one at a time round the table. ` : ""}${r?.order === "rotate" ? "Whoever moves first changes every round." : "The same order every round."}${r?.opening === "lean" && p.seats === 2 ? " The first player places a third of its strength on its first turn." : r?.opening === "grade" ? " In round 1 each player places a share by its place in the order: the last places it all." : r?.opening === "truce" ? " Nobody attacks in round 1." : ""}`,
      "Keys: Tab and arrows choose, Enter acts, R rolls once, + and - change how many, E ends the turn, L shows the rolls, Escape lets go, U takes back.",
    ];
  },
});
table = T;
startKit({ sheet }); // the app's game look (site/gamekit.css); the website page is left as it is
campaign.mount(T); // legacy hook
