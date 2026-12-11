// SPDX-License-Identifier: AGPL-3.0-or-later
// Envoy Ensemble on the table (early): talk in the fixed promise forms, answer the bargains offered you, write your
// orders in secret and seal them, then step through the reveal, where every order says what happened to it and why,
// and the ledger marks every promise kept, broken or void. A flat board of three rings round an inner sea, drawn here in SVG.
// Traditional from rules 4 is the land game (src/games/margins/units.js): a square token for each unit, a mark on each
// supply city, two clicks for a move and three for a support, then the retreats and winter's adjustments.
import { HALVES, LETTER, LETTERS, NONE, WORDS, YEARS, alive, boardOf, buildsAt, centresIn, formsOf, freeHomes, homeOf, isCentre, ledgerFor, lettersFor, margins, mineOf, nameOf, offerOf, orderText, ordersAt, pending, portsOf, reason, retreatOrders, retreatsFor, seasonText, strengthOf, toWin, unitReason } from "../src/games/margins/rules.js";
import { characterOf, choose, thinking, threats } from "../src/games/margins/bot.js";
import { formText } from "../src/games/margins/forms.js";
import { SEA } from "../src/games/margins/map.js";
import { resolve } from "../src/games/margins/resolve.js";
import { adjudicate } from "../src/games/margins/units.js";
import { adjudicate as adjudicateSea } from "../src/games/margins/fleets.js";
import { DEEP, coastsTo, linksOf } from "../src/games/margins/waters.js";
import { notation } from "../src/games/margins/notation.js";
import { STYLE_KEY, STYLES, groundOf, stylesFor } from "../src/map/style.js";
import { $, NAMES, RGB, createTable, el, radio, sheet, sign, toast } from "./table.js";
import { say, skinned, wording } from "./words.js";

const PAPER = [233, 221, 190], INK = "#2b2219";
const BAD = ["lost", "held-off", "tie", "outdone", "swap", "no-transport", "no-convoy", "cut", "void", "fell", "dislodged", "stood-off", "head-on", "own"];
const FORM_NAMES = { "keep-out": "Keep out of", "back-move": "Back a move into", "back-hold": "Back the hold of", stand: "Hold", "no-strike": "No strikes", carry: "Carry" };
const MARK_WORDS = { kept: "Kept", broken: "Broken", void: "Void: it could not apply" };
// what is being written: the orders so far (by province), for which stage, season and seat, and what is chosen
let draft = new Map(), draftKey = "", chosen = null, kind = "move", opened = "", reveal = null, backing = null; // backing: the unit a support is for, between the second click and the third
// absent players (player-voice lessons): seats a bot plays for, this season only ({ seat, season }) or for good
let standIns = [];
// the talk clock (a choice of this page, never of the rules): minutes a person has to talk, 0 for none; when it runs out the talk is finished as it stands
const CLOCK_KEY = "capo-margins-clock";
let clock = (() => { try { return Number(localStorage.getItem(CLOCK_KEY)) || 0; } catch { return 0; } })(), clockAt = { key: "", end: 0 }, ticking = 0;
// the talk being written: words not yet said, and the form being put together
let said = [], mode = "promise", whom = null, form = null, where = null, shell = null, writeTo = null; // writeTo: whom a letter goes to (rules 7)
const keyOf = (p) => `${p.round}/${p.stage}/${p.seat}`;
const named = (p) => (i) => nameOf(p, i), who = (s) => NAMES[s];
const plainName = (p) => (i) => boardOf(p).names[i]; // the abbreviations are of our own names, under any skin
/** What happened to an order, in a sentence; in the land game with its written notation after it. */
const sayOrder = (p, r, fleet = p.fleet) => (p.units ? `${unitReason(r, named(p), who)} (${notation(r, plainName(p), (i) => !!fleet?.[i])})` : reason(r, named(p), who));
const SEA_RGB = [79, 124, 140];
const seasonKey = (p) => `${p.year}/${p.half}`;
const covered = (T) => !T.solo() && opened !== keyOf(T.match.position);
const writing = (T) => T.ready() && !covered(T) && !replaying(T) && ["write", "retreat", "adjust"].includes(T.match.position.stage) && draftKey === keyOf(T.match.position);
const replaying = (T) => !!reveal && !reveal.done && !T.demo && T.ready();
const mix = (rgb, k, under = PAPER) => rgb.map((v, i) => Math.round(v * k + under[i] * (1 - k)));
/** styles hook: the style worn (kept for every game), and this board's colours in it (style.js lands.margins), or our own. Looks only. */
const worn = () => { try { return localStorage.getItem(STYLE_KEY) || "war"; } catch { return "war"; } };
const look = (st = worn()) => ({ land: groundOf(st, "margins", "land", null), sea: groundOf(st, "margins", "sea", null), shore: groundOf(st, "margins", "shore", null), tint: groundOf(st, "margins", "tint", 0.62), cloth: groundOf(st, "margins", "cloth", null), rule: groundOf(st, "margins", "rule", null) });
const inkOn = (rgb) => (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114 > 140000 ? INK : "#fdf6e4");
const button = (text, cls, go) => { const b = el("button", text, cls); b.type = "button"; b.onclick = go; return b; };
/** The seat whose private promises this screen may show: the one person in a solo game; with several people, none (public only). */
const viewer = (T) => (T.solo() ? T.kinds.indexOf("you") : -1);
const isBot = (T, s) => ["easy", "normal", "hard"].includes(T.kinds[s]);
/** The panel's first line: plain for one person; with the seat's name first when several share the device. */
const headline = (T, s, text) => (T.solo() ? `${text[0].toUpperCase()}${text.slice(1)}` : `${NAMES[s]}: ${text}`);
const castLine = (T, p, s) => (T.kinds[s] === "easy" ? "An easy bot: says nothing, accepts no bargain." : `${characterOf(p, s).name[0].toUpperCase()}${characterOf(p, s).name.slice(1)}: ${characterOf(p, s).line}`);

function sync(T) {
  const k = keyOf(T.match.position);
  if (k !== draftKey) { draftKey = k; draft = new Map(); chosen = null; backing = null; kind = "move"; said = []; form = where = null; }
}

// ---- the board ----
const R = [36, 57, 77, 97], DEEP_R = 15; // the rings' outer radii from the shore out; the Deep Water's radius on the sea board
function ringBoard(T, stage) {
  const ns = "http://www.w3.org/2000/svg", make = (t, at = {}) => { const e = document.createElementNS(ns, t); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); return e; };
  const svg = make("svg", { viewBox: "-100 -100 200 200", class: "rings", role: "img" });
  let hi = { cells: [], ring: -1 }, room = {};
  stage.replaceChildren(svg);
  const geo = () => {
    const b = boardOf(T.match.position), turn = (u) => ((u - 4) * 2 * Math.PI) / b.U + Math.PI / 2, pt = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
    // the sea board: the bays fill the water from the shore in to the Deep Water, a disc in the middle
    const ringOf = (i) => (b.ring[i] === -1 ? [DEEP_R, R[0]] : b.ring[i] === -2 ? [0, DEEP_R] : [R[b.ring[i]], R[b.ring[i] + 1]]);
    return { b, turn, pt, ringOf, mid: (i) => (b.ring[i] === -2 ? [0, 0] : pt((ringOf(i)[0] + ringOf(i)[1]) / 2, turn((b.from[i] + b.to[i]) / 2))) };
  };
  function wedge(g, i) {
    if (g.b.ring[i] === -2) return `M${-DEEP_R} 0A${DEEP_R} ${DEEP_R} 0 1 1 ${DEEP_R} 0A${DEEP_R} ${DEEP_R} 0 1 1 ${-DEEP_R} 0Z`;
    const { b, turn, pt } = g, [r0, r1] = g.ringOf(i), a0 = turn(b.from[i]), a1 = turn(b.to[i]), big = a1 - a0 > Math.PI ? 1 : 0, f = (v) => v.toFixed(2);
    const [x0, y0] = pt(r1, a0), [x1, y1] = pt(r1, a1), [x2, y2] = pt(r0, a1), [x3, y3] = pt(r0, a0);
    return `M${f(x0)} ${f(y0)}A${r1} ${r1} 0 ${big} 1 ${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}A${r0} ${r0} 0 ${big} 0 ${f(x3)} ${f(y3)}Z`;
  }
  /** A fleet: a hull and a sail, where an army is a square. */
  function ship(x, y, seat, lost = false) {
    const f = (n) => n.toFixed(2);
    return make("path", { d: `M${f(x - 3.2)} ${f(y - 0.6)}L${f(x + 3.2)} ${f(y - 0.6)}L${f(x + 2)} ${f(y + 2.2)}L${f(x - 2)} ${f(y + 2.2)}ZM${f(x - 0.2)} ${f(y - 1.2)}L${f(x - 0.2)} ${f(y - 4.6)}L${f(x + 2.6)} ${f(y - 1.2)}Z`, fill: `rgb(${RGB[seat]})`, stroke: INK, "stroke-width": 0.45, "stroke-linejoin": "round", class: `unit fleet${lost ? " lost" : ""}`, ...(lost ? { "stroke-dasharray": "0.8 0.6" } : {}) });
  }
  /** A bay or the Deep Water: open water, a fleet's ground; it is nobody's and no supply city. */
  function drawWater(g, i, v, parts, tops, L) {
    const p = T.match.position, { b } = g, o = v.owner[i], base = L.sea || SEA_RGB;
    const fill = b.ring[i] === -2 ? mix(base, 0.8, [24, 44, 54]) : mix(base, 0.9 + 0.1 * ((i - b.provinces) % 2), [236, 240, 236]);
    const path = make("path", { d: wedge(g, i), fill: `rgb(${fill})`, class: `prov water${hi.cells.includes(i) ? " can" : ""}${hi.ring === i ? " chosen" : ""}` });
    path.addEventListener("click", () => tap(T, i));
    const title = make("title");
    title.textContent = skinned(`${nameOf(p, i)}, open water: ${o === NONE ? "no fleet" : `${NAMES[o]}'s fleet`}`);
    path.append(title);
    parts.push(path);
    if (b.ring[i] === -2 && b.out) // rules 7: a deep channel out to each headland, between its two bays, so either coast lies on the Deep
      for (let h = 0; h < b.provinces; h++) if (b.out[h]) { const a = g.turn((b.from[h] + b.to[h]) / 2), [x0, y0] = g.pt(DEEP_R - 0.5, a), [x1, y1] = g.pt(R[0], a); parts.push(make("line", { x1: x0.toFixed(2), y1: y0.toFixed(2), x2: x1.toFixed(2), y2: y1.toFixed(2), stroke: `rgb(${fill})`, "stroke-width": 2.6, "stroke-linecap": "round", "pointer-events": "none" })); }
    const [x, y] = g.mid(i), name = make("text", { x: x.toFixed(2), y: (y + 4.6).toFixed(2), class: "name water" });
    name.textContent = skinned(nameOf(p, i));
    tops.push(name);
    if (o !== NONE) tops.push(ship(x, y, o));
    const gone = v.lost.find((d) => d.at === i);
    if (gone) tops.push(ship(x + 3, y - 3.4, gone.seat, true));
  }
  /** What to draw: a step of the reveal while it is stepped through; else the board, with your own orders while you write them, or the last reveal's. */
  function view(p) {
    if (replaying(T)) { const s = reveal.steps[reveal.step]; return { owner: s.board.owner, str: s.board.str, fleet: s.board.fleet || p.fleet, centre: s.board.centre || p.centre, arrows: s.arrows, lost: s.lost || [] }; }
    const arrows = writing(T) ? [...draft].filter(([, o]) => o.kind === "move" || o.kind === "support" || o.kind === "transport" || o.kind === "convoy" || o.kind === "retreat").map(([at, o]) => ({ ...o, at, of: p.seat })) : reveal ? reveal.steps[0].arrows.map((a) => ({ ...a, failed: BAD.includes(a.code) })) : [];
    return { owner: p.owner, str: p.str, fleet: p.fleet, centre: p.centre, arrows, lost: p.units && p.stage === "retreat" ? p.dislodged : [] };
  }
  function draw() {
    const p = T.match.position, g = geo(), { b } = g, defs = make("defs"), v = view(p), L = look();
    for (let s = 0; s < p.seats; s++) {
      const m = make("marker", { id: `head-${s}`, viewBox: "0 0 10 10", refX: 7, refY: 5, markerWidth: 3.2, markerHeight: 3.2, orient: "auto-start-reverse" });
      m.append(make("path", { d: "M0 0L10 5L0 10z", fill: `rgb(${RGB[s]})` }));
      const c = make("marker", { id: `dot-${s}`, viewBox: "0 0 10 10", refX: 5, refY: 5, markerWidth: 2.6, markerHeight: 2.6 });
      c.append(make("circle", { cx: 5, cy: 5, r: 4, fill: `rgb(${RGB[s]})` }));
      defs.append(m, c);
    }
    const sea = make("circle", { cx: 0, cy: 0, r: R[0], class: "sea", ...(L.sea ? { style: `fill: rgb(${L.sea}); stroke: rgb(${L.shore || L.sea})` } : {}) }), label = make("text", { x: 0, y: 0, class: "lands" });
    label.textContent = p.sea ? "" : skinned(SEA); // on the sea board the Deep Water names itself
    const parts = [defs], tops = [];
    if (L.cloth) parts.push(make("rect", { x: -100, y: -100, width: 200, height: 200, rx: 4, fill: `rgb(${L.cloth})` }), make("rect", { x: -97, y: -97, width: 194, height: 194, rx: 3, fill: "none", stroke: `rgb(${L.rule || L.cloth})`, "stroke-width": 0.6 })); // styles hook: the cloth the map lies on
    parts.push(sea, label);
    const units = !!p.units;
    for (let i = 0; i < b.n; i++) {
      // the land game tints a supply city by its owner, and other land faintly by the unit standing there
      if (b.ring[i] < 0) { drawWater(g, i, v, parts, tops, L); continue; }
      const o = v.owner[i], c = units && isCentre(b, i) ? v.centre[i] : NONE, ground = L.land?.[b.land[i] % L.land.length], bare = ground || mix([206, 190, 150], 0.35 + 0.1 * (b.land[i] % 2));
      const fill = units ? (c >= 0 ? mix(RGB[c], L.tint, ground) : o >= 0 ? mix(RGB[o], L.tint * 0.35, ground || bare) : bare) : o === NONE ? bare : mix(RGB[o], L.tint, ground), path = make("path", { d: wedge(g, i), fill: `rgb(${fill})`, class: `prov${hi.cells.includes(i) ? " can" : ""}${hi.ring === i ? " chosen" : ""}` });
      path.addEventListener("click", () => tap(T, i));
      const title = make("title");
      title.textContent = skinned(units ? `${nameOf(p, i)}${isCentre(b, i) ? `, a supply city (${c >= 0 ? NAMES[c] : "neutral"}${homeOf(i, b) >= 0 ? `, ${NAMES[homeOf(i, b)]}'s home` : ""})` : ""}: ${o === NONE ? "no unit" : `${NAMES[o]}'s ${v.fleet?.[i] ? `fleet${b.coasts?.[i].length > 1 ? `, on the ${nameOf(p, p.coast[i])} coast` : ""}` : "army"}`}` : `${nameOf(p, i)}${b.port[i] ? ", a port" : ""}: ${o === NONE ? "nobody's" : `${NAMES[o]}, ${v.str[i]} strong`}`);
      path.append(title);
      parts.push(path);
      const [x, y] = g.mid(i);
      if (b.port[i]) { const [dx, dy] = g.pt(R[0] + 2.6, g.turn((b.from[i] + b.to[i]) / 2)); tops.push(make("circle", { cx: dx.toFixed(2), cy: dy.toFixed(2), r: 1.5, class: "dock" })); }
      const name = make("text", { x: x.toFixed(2), y: (y + 4.6).toFixed(2), class: "name" });
      name.textContent = skinned(nameOf(p, i));
      tops.push(name);
      if (units && isCentre(b, i)) { const [cx, cy] = g.pt((R[b.ring[i]] + R[b.ring[i] + 1]) / 2 + 3.2, g.turn((b.from[i] + b.to[i]) / 2) + 0.12); tops.push(make("circle", { cx: cx.toFixed(2), cy: cy.toFixed(2), r: 1.3, class: `centre${homeOf(i, b) >= 0 ? " home" : ""}`, fill: c >= 0 ? `rgb(${RGB[c]})` : "#fdf6e4" })); }
      if (units && o !== NONE && v.fleet?.[i]) tops.push(ship(x, y, o));
      else if (units && o !== NONE) tops.push(make("rect", { x: (x - 2.8).toFixed(2), y: (y - 3.6).toFixed(2), width: 5.6, height: 5.6, rx: 0.8, fill: `rgb(${RGB[o]})`, stroke: INK, "stroke-width": 0.5, class: "unit" })); // a square token: a unit on land
      const gone = units ? v.lost.find((d) => d.at === i) : null;
      if (gone?.fleet) tops.push(ship(x + 3, y - 3.4, gone.seat, true));
      else if (gone) tops.push(make("rect", { x: (x + 0.6).toFixed(2), y: (y - 6).toFixed(2), width: 4.6, height: 4.6, rx: 0.8, fill: `rgb(${RGB[gone.seat]})`, stroke: INK, "stroke-width": 0.4, "stroke-dasharray": "0.8 0.6", class: "unit lost" })); // dislodged: waiting to retreat
      if (!units && o !== NONE) {
        const rgb = RGB[o];
        tops.push(make("circle", { cx: x.toFixed(2), cy: (y - 0.8).toFixed(2), r: 3.6, fill: `rgb(${rgb})`, stroke: INK, "stroke-width": 0.4 }));
        const n = make("text", { x: x.toFixed(2), y: (y - 0.6).toFixed(2), class: "count", fill: inkOn(rgb) });
        n.textContent = skinned(String(v.str[i]));
        tops.push(n);
      }
    }
    for (const a of v.arrows) {
      const s = a.of, [x0, y0] = g.mid(a.at), cls = `arrow ${a.kind}${a.failed ? " failed" : ""}${a.lit ? " lit" : ""}`, stroke = `rgb(${RGB[s]})`;
      let d;
      if ((a.kind === "support" || a.kind === "convoy") && a.from !== undefined && a.from !== a.to) { const [xa, ya] = g.mid(a.from), [xb, yb] = g.mid(a.to); d = `M${x0.toFixed(1)} ${y0.toFixed(1)}L${((xa + xb) / 2).toFixed(1)} ${((ya + yb) / 2).toFixed(1)}`; } else if (a.kind === "transport") { const [xa, ya] = g.mid(a.a), [xb, yb] = g.mid(a.b); d = `M${xa.toFixed(1)} ${ya.toFixed(1)}Q0 0 ${xb.toFixed(1)} ${yb.toFixed(1)}`; } else {
        const [x1, y1] = g.mid(a.to), dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, cut = 4.5 / len, sx = x0 + dx * cut, sy = y0 + dy * cut, ex = x1 - dx * cut, ey = y1 - dy * cut;
        const bySea = a.kind === "move" && !linksOf(b, a.at).includes(a.to);
        d = bySea ? `M${sx.toFixed(1)} ${sy.toFixed(1)}Q${((x0 + x1) * 0.2).toFixed(1)} ${((y0 + y1) * 0.2).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}` : `M${sx.toFixed(1)} ${sy.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`;
      }
      const path = make("path", { d, class: cls, stroke, ...(a.kind === "transport" ? {} : { "marker-end": `url(#${a.kind === "move" || a.kind === "retreat" ? "head" : "dot"}-${s})` }), ...(a.kind === "convoy" ? { "stroke-dasharray": "1.4 1" } : {}) });
      // a revealed order says what happened to it: hover, or tap
      if (a.code) { const t = make("title"), said = sayOrder(p, a, v.fleet); t.textContent = skinned(said); path.append(t); path.addEventListener("click", (e) => { e.stopPropagation(); toast(said); }); }
      parts.push(path);
    }
    svg.classList.toggle("tight", Math.min(svg.clientWidth, svg.clientHeight) < 520);
    svg.setAttribute("aria-label", `The board: ${b.provinces || b.n} provinces in three rings round ${p.sea ? `${p.seats} bays and ${DEEP}` : SEA}. ${Array.from({ length: p.seats }, (_, s) => (units ? `${NAMES[s]} has ${v.owner.filter((o) => o === s).length} units${p.sea ? ` (${((k) => `${k} ${k === 1 ? "fleet" : "fleets"}`)(v.owner.filter((o, i) => o === s && v.fleet[i]).length)})` : ""} and ${v.centre.filter((o) => o === s).length} supply cities` : `${NAMES[s]} holds ${v.owner.filter((o) => o === s).length}, ${v.owner.filter((o, i) => o === s && b.port[i]).length} ports`)).join("; ")}.`);
    svg.replaceChildren(...parts, ...tops);
  }
  const fit = () => Object.assign(svg.style, { left: `${room.left || 0}px`, top: `${room.top || 0}px`, width: `calc(100% - ${(room.left || 0) + (room.right || 0)}px)`, height: `calc(100% - ${(room.top || 0) + (room.bottom || 0)}px)` });
  draw();
  return {
    looks: [], look: "flat", setLook() {},
    /** styles hook: the styles with colours for this board (our own and Traditional's printed map), the one worn, and a change (kept for every game). */
    get styles() { return stylesFor("margins"); },
    get style() { return STYLES[worn()] && stylesFor("margins").some(([k]) => k === worn()) ? worn() : "war"; },
    setStyle(k) { if (!STYLES[k]) return; try { localStorage.setItem(STYLE_KEY, k); } catch { /* this visit only */ } draw(); },
    layout(free) { room = free || {}; fit(); draw(); },
    show() { draw(); return 0; },
    light(cells, o = {}) { hi = { cells: cells || [], ring: o.ring ?? -1 }; draw(); },
    clear() { hi = { cells: [], ring: -1 }; draw(); },
    destroy() { svg.remove(); },
    zoom() {}, pan() {},
    at(i) {
      const r = svg.getBoundingClientRect(), s = stage.getBoundingClientRect(), k = Math.min(r.width, r.height) / 200, [x, y] = geo().mid(i);
      return { x: r.left - s.left + r.width / 2 + x * k, y: r.top - s.top + r.height / 2 + y * k };
    },
  };
}

// ---- writing orders ----
/** The choices open to the chosen province, by kind of order. */
function offers(p, at) {
  const all = ordersAt(p, at), b = boardOf(p);
  return {
    hold: [{ value: "hold", label: "Hold", o: { kind: "hold" } }],
    move: [...new Set(all.filter((o) => o.kind === "move").map((o) => o.to))].map((to) => ({ value: to, label: nameOf(p, to), note: `${b.near[at].includes(to) ? "" : "by sea, needs a transport; "}${p.owner[to] === NONE ? "nobody's" : p.owner[to] === p.seat ? "yours" : `${NAMES[p.owner[to]]}, ${p.str[to]}`}`, rgb: p.owner[to] === NONE ? null : RGB[p.owner[to]], o: { kind: "move", to } })).sort((x, y) => (p.owner[x.value] === p.seat) - (p.owner[y.value] === p.seat) || x.value - y.value),
    support: all.filter((o) => o.kind === "support").map((o) => ({ value: `${o.to}:${o.seat}`, label: o.seat === p.owner[o.to] ? `${NAMES[o.seat]} holds ${nameOf(p, o.to)}` : `${NAMES[o.seat]} into ${nameOf(p, o.to)}`, rgb: RGB[o.seat], o: { kind: "support", to: o.to, seat: o.seat } })).sort((x, y) => (y.o.seat === p.seat) - (x.o.seat === p.seat) || x.o.to - y.o.to || x.o.seat - y.o.seat),
    transport: all.filter((o) => o.kind === "transport").map((o) => ({ value: `${o.a}:${o.b}`, label: `${nameOf(p, o.a)} and ${nameOf(p, o.b)}`, o: { kind: "transport", a: o.a, b: o.b } })).sort((x, y) => (p.owner[y.o.a] === p.seat || p.owner[y.o.b] === p.seat) - (p.owner[x.o.a] === p.seat || p.owner[x.o.b] === p.seat)),
  };
}
const valueOf = (o) => (o.kind === "move" ? (o.coast !== undefined ? `${o.to}/${o.coast}` : o.to) : o.kind === "support" ? (o.from !== undefined ? `${o.from}:${o.to}` : `${o.to}:${o.seat}`) : o.kind === "convoy" ? `${o.from}:${o.to}` : o.kind === "transport" ? `${o.a}:${o.b}` : "hold");

/** The land game's choices for a unit: hold, a move to a neighbour, or a support (a hold beside it, or a move into a neighbour). */
function unitOffers(p, at) {
  const all = ordersAt(p, at), b = boardOf(p), whose = (i) => (p.owner[i] === NONE ? "empty" : p.owner[i] === p.seat ? "your unit" : `${NAMES[p.owner[i]]}'s unit`);
  return {
    hold: [{ value: "hold", label: "Hold", o: { kind: "hold" } }],
    move: all.filter((o) => o.kind === "move").map((o) => ({ value: valueOf(o), label: `${nameOf(p, o.to)}${o.coast !== undefined ? `, on ${nameOf(p, o.coast)}` : ""}`, note: `${p.sea && !p.fleet[at] && !b.near[at].includes(o.to) ? "by sea, needs fleets to convoy it; " : ""}${whose(o.to)}${isCentre(b, o.to) ? `; a supply city${p.centre[o.to] >= 0 ? `, ${NAMES[p.centre[o.to]]}'s` : ", neutral"}` : ""}`, rgb: p.owner[o.to] === NONE ? null : RGB[p.owner[o.to]], o: { kind: "move", to: o.to, ...(o.coast !== undefined ? { coast: o.coast } : {}) } })),
    support: all.filter((o) => o.kind === "support").map((o) => ({ value: `${o.from}:${o.to}`, label: o.from === o.to ? `${NAMES[p.owner[o.from]]} holds ${nameOf(p, o.to)}` : `${NAMES[p.owner[o.from]]}: ${nameOf(p, o.from)} to ${nameOf(p, o.to)}`, rgb: RGB[p.owner[o.from]], o: { kind: "support", from: o.from, to: o.to } })).sort((x, y) => (p.owner[y.o.from] === p.seat) - (p.owner[x.o.from] === p.seat) || x.o.to - y.o.to || x.o.from - y.o.from),
    convoy: all.filter((o) => o.kind === "convoy").map((o) => ({ value: `${o.from}:${o.to}`, label: `Carry ${nameOf(p, o.from)} to ${nameOf(p, o.to)}`, rgb: RGB[p.owner[o.from]], o: { kind: "convoy", from: o.from, to: o.to } })),
  };
}

/** The kind of order a draft is, for the order buttons: a support or a convoy stays one; anything else starts as a move. */
const kindOf = (o) => (o?.kind === "support" || o?.kind === "convoy" ? o.kind : "move");

/** A fleet that may land on either coast of a headland (rules 7) names one: the first, and each tap on the place again the other; the toast says which. */
function nextCoast(T, b, u, i) {
  const list = coastsTo(b, u.at, !!u.fleet, u.coast, i);
  if (!list.length) return {};
  const now = draft.get(u.at), k = now?.to === i ? list.indexOf(now.coast) : -1, coast = list[(k + 1) % list.length];
  toast(`To ${b.names[i]} on ${b.names[coast]}; tap ${b.names[i]} again for the other coast, or another place.`);
  return { coast };
}

/** Two clicks write a move (your unit, then where), three a support (your unit, the unit it backs, then where that one goes, or the same unit again to back its hold). */
function unitTap(T, i) {
  const p = T.match.position, b = boardOf(p);
  if (p.stage === "retreat") {
    const d = retreatsFor(p, p.seat).find((x) => x.at === i);
    if (d) { chosen = chosen === i ? null : i; kind = "retreat"; return T.refresh(); }
    if (chosen === null) return toast("Choose a dislodged unit first: it is drawn dashed beside its old province.");
    const from = retreatsFor(p, p.seat).find((x) => x.at === chosen);
    if (from?.to.includes(i)) { const c = nextCoast(T, b, from, i); draft.set(chosen, { kind: "retreat", to: i, ...c }); if (c.coast === undefined) chosen = null; return T.refresh(); }
    return toast(`The unit from ${nameOf(p, chosen)} cannot retreat to ${nameOf(p, i)}.`);
  }
  if (p.stage === "adjust") {
    const need = p.need[p.seat];
    if (need > 0 && freeHomes(p, p.seat).includes(i)) { // each tap the next build there: an army, then a fleet (on each coast of a headland), then none
      const opts = p.sea ? buildsAt(p, i) : [{ kind: "build" }], now = draft.get(i), k = now ? opts.findIndex((o) => !!o.fleet === !!now.fleet && o.coast === now.coast) : -1;
      if (k < 0 && draft.size >= need) return toast(`You may build ${need} this winter.`);
      if (k + 1 >= opts.length) draft.delete(i); else { const { at, ...o } = opts[k + 1]; draft.set(i, o); }
      return T.refresh();
    }
    if (need < 0 && p.owner[i] === p.seat) { if (draft.has(i)) draft.delete(i); else if (draft.size < -need) draft.set(i, { kind: "disband" }); else return toast(`You must disband ${-need} this winter.`); return T.refresh(); }
    return toast(need > 0 ? "Build only in a free home city of your own." : "Choose one of your units to disband.");
  }
  if (chosen === null || (p.owner[i] === p.seat && kind !== "support" && kind !== "convoy" && i !== chosen)) {
    if (p.owner[i] !== p.seat) return toast("Choose one of your units first.");
    chosen = i; backing = null; kind = kindOf(draft.get(i));
    return T.refresh();
  }
  if (i === chosen && backing === null) { draft.delete(chosen); chosen = null; return T.refresh(); } // the unit again: it holds
  if (kind === "support") {
    if (backing === null) { if (p.owner[i] === NONE) return toast("Choose the unit to support: any unit, yours or another's."); backing = i; return T.refresh(); }
    const to = i, ok = ordersAt(p, chosen).some((o) => o.kind === "support" && o.from === backing && o.to === to);
    if (!ok) return toast(backing === to ? `${nameOf(p, chosen)} is not beside ${nameOf(p, to)}.` : `${nameOf(p, chosen)} cannot support a move from ${nameOf(p, backing)} to ${nameOf(p, to)}.`);
    draft.set(chosen, { kind: "support", from: backing, to }); backing = null; chosen = null;
    return T.refresh();
  }
  if (kind === "convoy") { // a fleet at sea: the army it carries, then where that army lands
    if (backing === null) { if (p.owner[i] === NONE || p.fleet[i]) return toast("Choose the army to carry: any army in a port, yours or another's."); backing = i; return T.refresh(); }
    if (!ordersAt(p, chosen).some((o) => o.kind === "convoy" && o.from === backing && o.to === i)) return toast(`${nameOf(p, chosen)} cannot carry the army from ${nameOf(p, backing)} to ${nameOf(p, i)}.`);
    draft.set(chosen, { kind: "convoy", from: backing, to: i }); backing = null; chosen = null;
    return T.refresh();
  }
  if (ordersAt(p, chosen).some((o) => o.kind === "move" && o.to === i)) { const c = nextCoast(T, b, { at: chosen, fleet: p.fleet[chosen], coast: p.coast[chosen] }, i); draft.set(chosen, { kind: "move", to: i, ...c }); if (c.coast === undefined) chosen = null; return T.refresh(); }
  return toast(`${nameOf(p, chosen)} cannot reach ${nameOf(p, i)}: ${p.sea ? "an army walks to a neighbour or crosses water by convoy; a fleet keeps to the water and the coasts" : "a move goes to a neighbour"}.`);
}

function tap(T, i) {
  if (!writing(T)) return undefined;
  const p = T.match.position;
  if (p.units) return unitTap(T, i);
  if (p.owner[i] === p.seat) { chosen = chosen === i ? null : i; if (chosen !== null) kind = draft.get(i)?.kind || (p.str[i] > 1 ? "move" : "support"); return T.refresh(); }
  if (chosen === null) return toast("Choose one of your provinces first.");
  const o = offers(p, chosen);
  if (kind === "support") {
    const pick = o.support.find((x) => x.o.to === i && x.o.seat === p.seat); // a tap backs your own move there (or your own hold); others' are in the list
    if (pick) { draft.set(chosen, pick.o); return T.refresh(); }
  } else {
    const pick = o.move.find((x) => x.value === i);
    if (pick) { draft.set(chosen, { ...pick.o, n: p.str[chosen] - 1 }); kind = "move"; return T.refresh(); }
  }
  return toast(`${nameOf(p, chosen)} cannot reach ${nameOf(p, i)} that way.`);
}

function seal(T) {
  if (!writing(T)) return;
  for (const [at, o] of [...draft].sort((x, y) => x[0] - y[0])) if (o.kind !== "hold") T.match.play({ do: "order", at, ...o });
  const p = T.match.position;
  if ($("draw").checked && p.units && p.stage === "write" && !p.vote[p.seat]) T.match.play({ do: "draw" });
  $("draw").checked = false;
  draft = new Map(); chosen = null; backing = null;
  T.play({ do: "done" });
}

/** The land game's panel: the season's orders, the retreats, or winter's builds. */
function unitPanel(T) {
  const p = T.match.position, s = p.seat, b = boardOf(p), pn = plainName(p), mine = mineOf(p, s), fl = (j) => !!p.fleet?.[j];
  $("counts").hidden = true;
  const vows = p.pledges.filter((f) => f.by === s || f.to === s || f.to < 0);
  $("vows").replaceChildren(...(vows.length && p.stage === "write" ? [el("b", "Promises this season"), ...vows.map((f) => el("p", pledgeText(p, f, s)))] : []));
  $("vows").hidden = !vows.length || p.stage !== "write";
  $("clear").disabled = !draft.size;
  $("clear").onclick = () => { draft = new Map(); chosen = null; backing = null; T.refresh(); };
  $("do").onclick = () => seal(T);
  $("draw-row").hidden = p.stage !== "write";
  if (p.stage === "retreat") {
    const list = retreatsFor(p, s).filter((d) => d.to.length);
    if (chosen !== null && !list.some((d) => d.at === chosen)) chosen = null;
    $("status").textContent = skinned(headline(T, s, "retreat or disband"));
    $("info").textContent = skinned(`${seasonText(p)}: retreats. A dislodged unit retreats to an empty neighbour, never where its attacker came from nor where moves stood off; two retreating to one place both disband. A unit given no retreat disbands.${chosen === null ? " Choose a dislodged unit, then where it goes." : ` The unit from ${nameOf(p, chosen)}: ${draft.has(chosen) ? orderText(draft.get(chosen), named(p), who) : "disbands unless you send it somewhere"}.`}`);
    radio($("sources"), list.map((d) => ({ value: d.at, label: nameOf(p, d.at), note: draft.has(d.at) ? `${orderText(draft.get(d.at), named(p), who)} (${notation({ at: d.at, ...draft.get(d.at) }, pn, fl)})` : "disbands", rgb: RGB[s] })), chosen, (v) => { chosen = v; T.refresh(); });
    $("kinds").hidden = true;
    const d = list.find((x) => x.at === chosen), opts = d ? [{ value: -1, label: "Disband", o: { kind: "disband" } }, ...retreatOrders(p, d).map(({ at, ...o }) => ({ value: valueOf({ ...o, kind: "move" }), label: `${nameOf(p, o.to)}${o.coast !== undefined ? `, on ${nameOf(p, o.coast)}` : ""}`, note: isCentre(b, o.to) ? "a supply city" : "", o }))] : [];
    $("targets").hidden = !opts.length;
    $("targets").setAttribute("aria-label", "Where to retreat");
    radio($("targets"), opts, d ? (draft.get(d.at)?.kind === "retreat" ? valueOf({ ...draft.get(d.at), kind: "move" }) : -1) : null, (v) => { const pick = opts.find((x) => x.value === v); if (pick.o.kind === "disband") draft.delete(chosen); else draft.set(chosen, pick.o); T.refresh(); });
    $("do").textContent = skinned("Seal my retreats");
    T.board.light(d ? d.to : list.map((x) => x.at), { ring: chosen ?? -1 });
    return;
  }
  if (p.stage === "adjust") {
    const need = p.need[s], free = freeHomes(p, s);
    $("status").textContent = skinned(headline(T, s, need > 0 ? "build" : "disband"));
    $("info").textContent = skinned(need > 0
      ? `Winter, year ${p.year}: builds. You hold ${portsOf(p, s)} supply cities and ${mine.length} units, so you may build ${need}, only in your own home cities that stand empty${free.length < need ? ` (${free.length} free now)` : ""}. Builds you leave unused are lost.`
      : `Winter, year ${p.year}: builds. You hold ${portsOf(p, s)} supply cities and ${mine.length} units, so you must disband ${-need}. Those you do not choose are disbanded for you, the farthest from home first.`);
    const list = need > 0 ? free : mine;
    radio($("sources"), list.map((i) => ({ value: i, label: nameOf(p, i), note: draft.has(i) ? `${need > 0 ? (draft.get(i).fleet ? "build a fleet" : "build an army") : "disband"} (${notation({ at: i, ...draft.get(i) }, pn, fl)})` : need > 0 ? `free home city${p.sea && b.coasts[i].length ? "; tap again for a fleet" : ""}` : "keep", rgb: RGB[s] })), null, (v) => unitTap(T, v));
    $("kinds").hidden = true;
    $("targets").hidden = true;
    $("do").textContent = skinned(draft.size ? `Seal: ${need > 0 ? "build" : "disband"} ${draft.size}` : need > 0 ? "Seal: build nothing" : "Seal: let the rule choose");
    T.board.light(list, { ring: -1 });
    return;
  }
  if (chosen !== null && p.owner[chosen] !== s) chosen = null;
  $("status").textContent = skinned(headline(T, s, "write your orders"));
  const o = chosen === null ? null : unitOffers(p, chosen), now = chosen === null ? null : draft.get(chosen) || { kind: "hold" };
  const kinds = chosen === null ? [] : ["hold", "move", ...(o.support.length ? ["support"] : []), ...(o.convoy.length ? ["convoy"] : [])];
  if (chosen !== null && !kinds.includes(kind)) kind = now.kind;
  $("info").textContent = skinned(chosen === null
    ? `${seasonText(p)}: orders. ${draft.size ? `${draft.size} of ${mine.length} units have orders; every other unit holds.` : "A unit you give no order holds."} Click a unit of yours, then a neighbour to move there. To support, choose Support, then the unit to back, then where it goes (the same unit again backs its hold). Then seal your sheet.`
    : `${nameOf(p, chosen)}: your unit${isCentre(b, chosen) ? ", on a supply city" : ""}. Order: ${orderText(now, named(p), who)} (${notation({ at: chosen, ...now }, pn, fl)}).${kind === "support" ? (backing === null ? " Now the unit to support." : ` Supporting ${nameOf(p, backing)}: now where it goes, or ${nameOf(p, backing)} again for its hold.`) : kind === "convoy" ? (backing === null ? " Now the army to carry." : ` Carrying the army from ${nameOf(p, backing)}: now where it lands.`) : ""}`);
  radio($("sources"), [...mine].sort((x, y) => x - y).map((i) => ({ value: i, label: nameOf(p, i), note: draft.has(i) ? notation({ at: i, ...draft.get(i) }, pn, fl) : `${notation({ at: i, kind: "hold" }, pn, fl)}, holds`, rgb: RGB[s] })), chosen, (v) => { chosen = v; backing = null; kind = kindOf(draft.get(v)); T.refresh(); });
  $("kinds").hidden = chosen === null;
  radio($("kinds"), kinds.map((k) => ({ value: k, label: { hold: "Hold", move: "Move", support: "Support", convoy: "Convoy" }[k] })), kind, (v) => { kind = v; backing = null; if (v === "hold") draft.delete(chosen); T.refresh(); });
  const list = chosen === null || kind === "hold" ? [] : o[kind];
  $("targets").hidden = !list.length;
  $("targets").setAttribute("aria-label", kind === "support" ? "Which unit to support, and where" : kind === "convoy" ? "Which army to carry, and where" : "Where to");
  radio($("targets"), list, now && now.kind === kind ? valueOf(now) : null, (v) => { const pick = list.find((x) => x.value === v); draft.set(chosen, pick.o); backing = null; T.refresh(); });
  $("do").textContent = skinned(draft.size ? `Seal my orders (${draft.size}); the rest hold` : "Seal: every unit holds");
  const reach = chosen === null || kind === "hold" ? [] : kind === "move" ? o.move.map((x) => x.o.to) : backing === null ? [...new Set(o[kind].map((x) => x.o.from))] : [...(kind === "support" ? [backing] : []), ...o[kind].filter((x) => x.o.from === backing && x.o.to !== backing).map((x) => x.o.to)];
  T.board.light(reach, { ring: chosen ?? -1 });
}

// ---- the talk ----
/** A promise in words: who to whom, the form, and its mark when it has one. */
function pledgeText(p, f, viewer = -1) {
  const by = f.by === viewer ? "You" : NAMES[f.by], to = f.to < 0 ? "everyone" : f.to === viewer ? "you" : NAMES[f.to];
  return `${by} to ${to}: ${formText(f, named(p))}${f.mark ? ` ${MARK_WORDS[f.mark]}.` : ""}`;
}
function talkPanel(T) {
  const p = T.match.position, s = p.seat, asking = mode === "ask", seats = Array.from({ length: p.seats }, (_, k) => k).filter((k) => k !== s && alive(p, k));
  const left = WORDS - said.length;
  $("status").textContent = skinned(headline(T, s, "talk, before anyone writes"));
  const open = p.press === "public";
  if (open) { mode = "promise"; whom = -1; }
  $("talk-say").textContent = skinned(`${seasonText(p)}: talk. ${open ? "Public only: every word is a pledge to everyone; nobody bargains in private." : "Promise, or ask a promise in return. A seat you ask accepts or declines all you said to it."} Promises are marked kept or broken after the reveal, never enforced. ${left ? `${left} more this season.` : "That is all for this season."}`);
  tickClock(T);
  $("talk-mode").hidden = $("talk-who").hidden = open;
  // who sits here, for a solo player reading the bots
  const cast = seats.filter((k) => isBot(T, k)).map((k) => { const li = el("li"); li.append(sign(k), el("b", NAMES[k]), ` ${castLine(T, p, k)}`); return li; });
  $("talk-cast").replaceChildren(...cast);
  $("talk-cast").hidden = !cast.length;
  const last = p.ledger.filter((e) => (e.by === s || e.to === s) && e.year === (p.half ? p.year : p.year - 1) && e.half === 1 - p.half);
  $("talk-last").replaceChildren(...(last.length ? [el("b", "Last season"), ...last.map((e) => el("p", pledgeText(p, e, s), e.mark))] : []));
  $("talk-last").hidden = !last.length;
  radio($("talk-mode"), [{ value: "promise", label: "I promise" }, { value: "ask", label: "I ask" }], mode, (v) => { mode = v; if (v === "ask" && whom === -1) whom = null; form = where = null; T.refresh(); });
  const to = [...(asking ? [] : [{ value: -1, label: "Everyone", note: "a public pledge" }]), ...seats.map((k) => ({ value: k, label: NAMES[k], rgb: RGB[k], note: T.kinds[k] === "you" ? "a person" : isBot(T, k) ? characterOf(p, k).name : "" }))];
  if (whom !== null && !to.some((x) => x.value === whom)) whom = null;
  radio($("talk-who"), to, whom, (v) => { whom = v; form = where = null; T.refresh(); });
  const list = whom === null ? [] : asking ? formsOf(p, whom, s) : formsOf(p, s, whom), kinds = [...new Set(list.map((f) => f.form))];
  if (form !== null && !kinds.includes(form)) form = where = null;
  $("talk-form").hidden = whom === null;
  radio($("talk-form"), kinds.map((k) => ({ value: k, label: FORM_NAMES[k] })), form, (v) => { form = v; where = null; T.refresh(); });
  const places = list.filter((f) => f.form === form), needs = places.length > 1 || (places[0] && (places[0].at !== undefined || places[0].a !== undefined));
  const placeOf = (f) => (f.form === "carry" ? `${f.a}:${f.b}` : f.at ?? "");
  $("talk-where").hidden = !form || !needs;
  radio($("talk-where"), places.map((f) => ({ value: placeOf(f), label: f.form === "carry" ? `${nameOf(p, f.a)} and ${nameOf(p, f.b)}` : nameOf(p, f.at), rgb: f.at !== undefined && p.owner[f.at] >= 0 ? RGB[p.owner[f.at]] : null })), where, (v) => { where = v; T.refresh(); });
  const word = form && (needs ? places.find((f) => placeOf(f) === where) : places[0]);
  const dup = word && said.some((w) => w.do === mode && w.to === whom && w.form === word.form && placeOf(w) === placeOf(word));
  $("talk-preview").textContent = skinned(word ? `${asking ? `You ask ${NAMES[whom]}: ` : whom < 0 ? "You pledge to everyone: " : `You promise ${NAMES[whom]}: `}${formText({ ...word, to: whom }, named(p), asking)}` : "Choose whom, then a form.");
  $("talk-add").disabled = !word || dup || !left;
  $("talk-add").textContent = skinned(dup ? "Already said" : "Say it");
  $("talk-add").onclick = () => { if (!word || dup || !left) return; said.push({ do: mode, ...word, to: whom }); form = where = null; T.refresh(); };
  $("talk-list").replaceChildren(...said.map((w, i) => { const li = el("li"); li.append(el("span", `${w.do === "ask" ? `Ask ${NAMES[w.to]}` : w.to < 0 ? "To everyone" : `To ${NAMES[w.to]}`}: ${formText(w, named(p), w.do === "ask")}`), button("Take back", "quiet", () => { said.splice(i, 1); T.refresh(); })); return li; }));
  $("talk-done").textContent = skinned(said.length ? `Say ${said.length === 1 ? "it" : `these ${said.length}`} and finish` : "Say nothing this season");
  $("talk-done").onclick = () => finishTalk(T);
  lettersPanel(T, p, s, seats, open);
  T.board.clear();
}
/** The talk clock: a person's time to talk, shown as it runs down; when it runs out, the talk is finished with what was said. */
function tickClock(T) {
  const box = $("talk-clock");
  clearTimeout(ticking);
  box.hidden = !clock || !T.ready() || T.match.position.stage !== "talk";
  if (box.hidden) return;
  const k = keyOf(T.match.position);
  if (clockAt.key !== k) clockAt = { key: k, end: Date.now() + clock * 60000 };
  const left = Math.max(0, Math.ceil((clockAt.end - Date.now()) / 1000));
  box.textContent = `Talk clock: ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} left.`;
  box.classList.toggle("bad", left <= 20);
  ticking = setTimeout(() => {
    if (keyOf(T.match.position) !== k || !T.ready() || T.match.position.stage !== "talk") return;
    if (Date.now() >= clockAt.end) { toast("Time: the talk is over."); finishTalk(T); } else tickClock(T);
  }, 1000);
}
/** Letters (rules 7, Traditional): free text to a person at the table, or to everyone. Sent at once; read only by whom it is to; the bots never read them and the ledger never marks them. */
function lettersPanel(T, p, s, seats, open) {
  $("talk-letters").hidden = !p.letters;
  if (!p.letters) return;
  const people = seats.filter((k) => !isBot(T, k)), to = [{ value: -1, label: "Everyone" }, ...(open ? [] : people.map((k) => ({ value: k, label: NAMES[k], rgb: RGB[k] })))];
  if (!to.some((x) => x.value === writeTo)) writeTo = open || !people.length ? -1 : null;
  radio($("letter-to"), to, writeTo, (v) => { writeTo = v; T.refresh(); });
  const mine = lettersFor(p, s), sent = p.letters.filter((e) => e.by === s && e.year === p.year && e.half === p.half).length;
  $("letter-list").replaceChildren(...mine.slice(-12).map((e) => el("li", `${e.by === s ? `You to ${e.to < 0 ? "everyone" : NAMES[e.to]}` : `${NAMES[e.by]} to ${e.to < 0 ? "everyone" : "you"}`}, ${seasonText({ year: e.year, half: e.half })}: ${e.text}`)));
  const box = $("letter-text"), send = $("letter-send");
  send.disabled = writeTo === null || sent >= LETTERS;
  send.textContent = sent >= LETTERS ? `${LETTERS} letters sent this season` : "Send the letter";
  send.onclick = () => {
    const m = { do: "letter", to: writeTo, text: box.value };
    if (!T.match.isLegal(m)) return toast(box.value.trim() ? `A letter is at most ${LETTER} characters, to someone still in the game.` : "Write something first.");
    T.match.play(m); box.value = ""; T.refresh();
  };
}

function finishTalk(T) {
  if (!T.ready() || T.match.position.stage !== "talk") return;
  for (const { do: d, ...w } of said) T.match.play({ do: d, ...w });
  said = [];
  T.play({ do: "done" });
}

function answerPanel(T) {
  const p = T.match.position, s = p.seat, from = pending(p, s);
  $("status").textContent = skinned(headline(T, s, "answer the bargains offered you"));
  $("answer").replaceChildren(el("p", "Accept, and both sides' promises stand this season. Decline, and none of them does."), ...from.map((k) => {
    const box = el("div", undefined, "offer"), { give, ask } = offerOf(p, k, s), h = el("h3");
    h.append(sign(k), NAMES[k], ...(isBot(T, k) ? [el("small", ` ${characterOf(p, k).name}`)] : []));
    box.append(h);
    if (give.length) { const u = el("ul"); u.append(...give.map((f) => el("li", formText(f, named(p))))); box.append(el("p", `${NAMES[k]} promises you:`), u); }
    { const u = el("ul"); u.append(...ask.map((f) => el("li", formText({ ...f, to: k }, named(p), true)))); box.append(el("p", `${NAMES[k]} asks of you:`), u); }
    const row = el("div", undefined, "go");
    row.append(button("Decline", "quiet", () => T.play({ do: "answer", from: k, yes: false })), button("Accept", "main", () => T.play({ do: "answer", from: k, yes: true })));
    box.append(row);
    return box;
  }));
  T.board.clear();
}

// ---- the reveal, step by step ----
/** The reveal as steps: the sheets, supports and transports, the moves meeting, the board after, the ledger, winter. */
function stepsOf(T, p, events, before) {
  if (before.units) return unitSteps(T, p, events, before);
  const name = named(p), b = boardOf(p), orders = events.filter((e) => e.kind === "order").map((e) => e.r), r = resolve(b, before.owner, before.str, before.orders);
  const shown = orders.filter((o) => o.kind !== "hold"), helps = (o) => o.kind === "support" || o.kind === "transport";
  const sentence = (o) => `${NAMES[o.of]}: ${reason(o, name, who)}`, me = viewer(T);
  const steps = [
    { title: "The sheets", say: shown.length ? say("Every order at once, as written. Nothing has happened yet. Tap an arrow for its sentence.") : "Every province held: nobody wrote an order.", board: before, arrows: shown.map((o) => ({ ...o })), lines: [] },
    { title: "Supports and transports", say: "First, an attack on a supporter or a carrier cuts it, unless it comes from where the support is aimed.", board: before, arrows: shown.map((o) => ({ ...o, failed: helps(o) && BAD.includes(o.code), lit: helps(o) })), lines: orders.filter(helps).map(sentence) },
    { title: "The moves meet", say: "Then the moves: the strongest arrival takes a province only if it beats the defence and every other arrival.", board: before, arrows: shown.map((o) => ({ ...o, failed: BAD.includes(o.code), lit: o.kind === "move" })), lines: orders.filter((o) => o.kind === "move" || (o.kind === "hold" && o.code !== "held")).map(sentence) },
    { title: "After the reveal", say: "Takers advance; whoever bounced comes home one weaker.", board: { owner: r.owner, str: r.str }, arrows: shown.filter((o) => o.code === "took" || o.code === "joined").map((o) => ({ ...o, lit: true })), lines: events.filter((e) => e.kind === "take").map((e) => `${NAMES[e.seat]} takes ${name(e.at)}${e.was >= 0 ? ` from ${NAMES[e.was]}` : ""}, and ${e.n} stand there now.`) },
  ];
  const marks = events.filter((e) => e.kind === "promise" && (e.to < 0 || (me >= 0 && (e.by === me || e.to === me))));
  const hidden = events.filter((e) => e.kind === "promise").length - marks.length;
  if (marks.length || hidden) steps.push({ title: "The ledger", say: "Every promise in force is marked from the orders: kept, broken, or void when it could not apply.", board: { owner: r.owner, str: r.str }, arrows: [], lines: [...marks.map((e) => pledgeText(p, e, me)), ...(hidden ? [`${hidden} private promise${hidden === 1 ? " was" : "s were"} marked too: only the two seats of each see how.`] : [])], marks: marks.map((e) => e.mark) });
  const winter = events.filter((e) => ["winter", "score", "out"].includes(e.kind));
  if (winter.length) steps.push({ title: "Winter", say: "Each port grows 1; strength past supply is lost.", board: { owner: [...p.owner], str: [...p.str] }, arrows: [], lines: winter.map((e) => line(e, p)) });
  return steps;
}
/** The land game's adjudication as steps: the orders, the supports, the moves meeting, the board after, the ledger, then the supply cities. */
function unitSteps(T, p, events, before) {
  const name = named(p), b = boardOf(p), orders = events.filter((e) => e.kind === "order").map((e) => e.r), r = p.sea ? adjudicateSea(b, before.owner, before.fleet, before.coast, before.orders) : adjudicate(b, before.owner, before.orders);
  const shown = orders.filter((o) => o.kind !== "hold"), me = viewer(T), sentence = (o) => `${NAMES[o.of]}: ${sayOrder(p, o, before.fleet)}`;
  const board0 = { owner: before.owner, str: before.str, fleet: before.fleet, centre: before.centre }, board1 = { owner: r.unit, str: r.unit.map((o) => (o >= 0 ? 1 : 0)), fleet: r.fleet, centre: before.centre };
  const steps = [
    { title: "The orders", say: shown.length ? say("Every order at once, as written. Nothing has happened yet. Tap an arrow for its sentence.") : "Every unit held: nobody wrote an order.", board: board0, arrows: shown.map((o) => ({ ...o })), lines: [] },
    { title: "Supports", say: "First, supports: an attack on a supporting unit cuts its support, unless it comes from the province the support is aimed into.", board: board0, arrows: shown.map((o) => ({ ...o, failed: o.kind === "support" && BAD.includes(o.code), lit: o.kind === "support" })), lines: orders.filter((o) => o.kind === "support").map(sentence) },
    { title: "The moves meet", say: "Then the moves: a unit moves only if its strength, 1 and its supports, beats what holds the province and every other unit moving in. Equal strengths stand off, and nobody moves.", board: board0, arrows: shown.map((o) => ({ ...o, failed: BAD.includes(o.code), lit: o.kind === "move" })), lines: orders.filter((o) => o.kind === "move" || (o.kind === "hold" && o.code !== "held")).map(sentence) },
    { title: "After the adjudication", say: r.dislodged.length ? "Units that moved stand in their new provinces. A dislodged unit is drawn dashed: it retreats or disbands next." : "Units that moved stand in their new provinces.", board: board1, lost: r.dislodged, arrows: shown.filter((o) => o.code === "moved").map((o) => ({ ...o, lit: true })), lines: [...events.filter((e) => e.kind === "take").map((e) => `${NAMES[e.seat]} moves from ${name(e.at)} to ${name(e.to)}${e.was >= 0 ? `, dislodging ${NAMES[e.was]}` : ""}.`), ...r.dislodged.map((d) => `${NAMES[d.seat]}'s unit in ${name(d.at)} is dislodged: it retreats or disbands.`)] },
  ];
  const marks = events.filter((e) => e.kind === "promise" && (e.to < 0 || (me >= 0 && (e.by === me || e.to === me))));
  const hidden = events.filter((e) => e.kind === "promise").length - marks.length;
  if (marks.length || hidden) steps.push({ title: "The ledger", say: "Every promise in force is marked from the orders: kept, broken, or void when it could not apply.", board: board1, lost: r.dislodged, arrows: [], lines: [...marks.map((e) => pledgeText(p, e, me)), ...(hidden ? [`${hidden} private promise${hidden === 1 ? " was" : "s were"} marked too: only the two seats of each see how.`] : [])], marks: marks.map((e) => e.mark) });
  const winter = events.filter((e) => ["centre", "winter", "out"].includes(e.kind));
  if (winter.length) steps.push({ title: "Supply cities", say: "After autumn, each supply city goes to the nation with a unit in it. Winter's builds follow: builds and disbands until units match supply cities.", board: { owner: [...p.owner], str: [...p.str], fleet: p.fleet && [...p.fleet], centre: [...p.centre] }, arrows: [], lines: winter.map((e) => line(e, p)) });
  return steps;
}
function replayPanel(T) {
  const p = T.match.position, n = reveal.steps.length, s = reveal.steps[reveal.step];
  $("status").textContent = skinned(`The reveal: ${reveal.title}`);
  $("replay-title").textContent = skinned(`Step ${reveal.step + 1} of ${n}: ${s.title}`);
  $("replay-say").textContent = skinned(s.say);
  const bar = $("replay-bar");
  bar.max = String(n - 1); bar.value = String(reveal.step);
  bar.setAttribute("aria-valuetext", `Step ${reveal.step + 1} of ${n}: ${s.title}`);
  bar.oninput = () => { reveal.step = Number(bar.value); T.refresh(); T.board.show(); };
  $("replay-lines").replaceChildren(...(s.lines.length || !reveal.step ? [] : [el("li", "Nothing of this kind this season.", "void")]), ...s.lines.map((t, i) => el("li", t, s.marks ? s.marks[i] || "" : /bounced|was cut|went unused|could not cross|was taken by|fell to|failed to|stands off|and stayed|could not move|dislodged/.test(t) ? "bad" : "")));
  $("replay-back").disabled = reveal.step === 0;
  $("replay-back").onclick = () => { reveal.step--; T.refresh(); T.board.show(); };
  $("replay-next").textContent = skinned(reveal.step === n - 1 ? (p.stage === "talk" ? "On to the talk" : "Done") : "Next");
  $("replay-next").onclick = () => { if (reveal.step < n - 1) reveal.step++; else reveal.done = true; T.refresh(); T.board.show(); };
  $("replay-skip").hidden = reveal.step === n - 1;
  $("replay-skip").onclick = () => { reveal.done = true; T.refresh(); T.board.show(); };
  $("replay-all").onclick = () => showReveal(T);
  T.board.light([]);
}

// ---- the record ----
function revealBody(T) {
  const box = el("div", undefined, "reveal");
  if (!reveal) { box.append(el("p", "Nothing has been revealed yet. When every sheet is sealed, all orders are shown at once.")); return box; }
  const p = T.match.position, name = named(p), ev = reveal.events, seats = p.seats;
  for (let s = 0; s < seats; s++) {
    const mine = ev.filter((e) => e.kind === "order" && e.seat === s);
    if (!mine.length) continue;
    const h = el("h3"), u = el("ul"), still = mine.filter((e) => e.r.kind === "hold" && e.r.code === "held");
    h.append(sign(s), NAMES[s]);
    u.append(...mine.filter((e) => !still.includes(e)).map((e) => el("li", sayOrder(p, e.r), BAD.includes(e.r.code) || e.r.lost ? "bad" : "")));
    if (still.length) u.append(el("li", `Held quietly: ${still.map((e) => name(e.r.at)).join(", ")}.`, "quiet-holds"));
    box.append(h, u);
  }
  for (const s of reveal.steps.slice(3)) if (s.lines.length) { const u = el("ul"); u.append(...s.lines.map((t, i) => el("li", t, s.marks?.[i] || ""))); box.append(el("h3", s.title === "After the reveal" ? "Changed hands" : s.title === "After the adjudication" ? "Moved and dislodged" : s.title), u); }
  return box;
}
function showReveal(T) { if (reveal) sheet(`The reveal: ${reveal.title}`, revealBody(T), "Close", "paper"); }

/** The ledger, season by season: all of it once the game is over, else what this screen may show. */
function ledgerBody(T, all = false, seasons = true) {
  const p = T.match.position, me = viewer(T), list = all ? p.ledger : me >= 0 ? ledgerFor(p, me) : p.ledger.filter((e) => e.to < 0), box = el("div", undefined, "ledger");
  if (!list.length) { box.append(el("p", all ? "No promise was made in this game." : "No promise you can see has been marked yet.")); return box; }
  const sum = el("table"), head = el("tr");
  head.append(...["Seat", "Kept", "Broken", "Void"].map((t) => el("th", t)));
  sum.append(head, ...Array.from({ length: p.seats }, (_, s) => { const tr = el("tr"), th = el("th"); th.append(sign(s), NAMES[s]); tr.append(th, ...["kept", "broken", "void"].map((m) => el("td", String(list.filter((e) => e.by === s && e.mark === m).length)))); return tr; }));
  const scroll = el("div", undefined, "ranks");
  scroll.append(sum);
  box.append(scroll);
  const first = list.find((e) => e.mark === "broken");
  box.append(el("p", first ? `The first promise broken: ${HALVES[first.half]}, year ${first.year}. ${pledgeText(p, first, all ? -1 : me)}` : "No promise was broken.", "about"));
  if (!seasons) { box.append(el("p", "Season by season: the menu, The reveal and the ledger.", "about")); return box; }
  for (const key of [...new Set(list.map((e) => `${e.year}/${e.half}`))]) {
    const [y, h] = key.split("/").map(Number), u = el("ul");
    u.append(...list.filter((e) => e.year === y && e.half === h).map((e) => el("li", pledgeText(p, e, all ? -1 : me), e.mark)));
    box.append(el("h3", `${HALVES[h]}, year ${y}`), u);
  }
  return box;
}
function castBody(T) {
  const p = T.match.position, u = el("ul", undefined, "cast");
  u.append(...Array.from({ length: p.seats }, (_, s) => { const li = el("li"); li.append(sign(s), el("b", NAMES[s]), ` ${T.kinds[s] === "you" ? "A person." : castLine(T, p, s)}`); return li; }));
  return u;
}

function line(e, p) {
  const name = named(p);
  if (e.kind === "sealed") return `${NAMES[e.seat]} sealed its orders.`;
  if (e.kind === "talked") return `The talk is over: ${e.open} promise${e.open === 1 ? "" : "s"} in public, ${e.closed} in private.`;
  if (e.kind === "reveal") return `The reveal: ${HALVES[e.half]}, year ${e.year}.`;
  if (e.kind === "order") return e.r.kind === "hold" && e.r.code === "held" ? "" : `${NAMES[e.seat]}: ${sayOrder(p, e.r)}`;
  if (e.kind === "promise") return e.to < 0 ? `${NAMES[e.by]}'s public pledge, "${formText(e, name)}": ${MARK_WORDS[e.mark].toLowerCase()}.` : "";
  if (e.kind === "take") return e.to !== undefined ? (e.was >= 0 ? `${NAMES[e.seat]} dislodges ${NAMES[e.was]} from ${name(e.to)}.` : "") : `${NAMES[e.seat]} takes ${name(e.at)}${e.was >= 0 ? ` from ${NAMES[e.was]}` : ""}.`;
  if (e.kind === "dislodged") return "";
  if (e.kind === "retreats") return `${e.n} unit${e.n === 1 ? " was" : "s were"} dislodged: the retreats come next.`;
  if (e.kind === "retreat") return `${NAMES[e.seat]}'s unit retreats from ${name(e.at)} to ${name(e.to)}.`;
  if (e.kind === "disband") return `${NAMES[e.seat]}'s unit in ${name(e.at)} disbands${{ clash: ": two units retreated to one place", nowhere: ": it had nowhere to retreat", unordered: ": no retreat was ordered", owed: ", the farthest from home, as owed", ordered: "" }[e.why] ?? ""}.`;
  if (e.kind === "draw-votes") return `${e.n} nation${e.n === 1 ? " asked" : "s asked"} for a draw; not everyone did, so the game goes on.`;
  if (e.kind === "draw") return `Every nation still in asked for a draw: the game ends, shared by ${e.seats.map((s) => NAMES[s]).join(", ")}.`;
  if (e.kind === "centre") return `${NAMES[e.seat]} takes the supply city ${name(e.at)}${e.was >= 0 ? ` from ${NAMES[e.was]}` : ""}.`;
  if (e.kind === "build") return `${NAMES[e.seat]} builds a unit in ${name(e.at)}.`;
  if (e.kind === "winter" && e.need !== undefined) return `${NAMES[e.seat]} holds ${e.supply} supply city${e.supply === 1 ? "" : "s"}: ${e.need > 0 ? `${e.need} to build${e.free < e.need ? `, ${e.free} home city${e.free === 1 ? "" : "s"} free` : ""}` : `${-e.need} to disband`}.`;
  if (e.kind === "winter") return `${NAMES[e.seat]}: ${e.grew} grew at its ports${e.lost ? `, and ${e.lost} were lost past its supply of ${e.supply}` : ""}.`;
  if (e.kind === "score") return `${NAMES[e.seat]} scores ${e.n}: ${e.all} points.`;
  if (e.kind === "out") return p.units ? `${NAMES[e.seat]} has no units and no supply cities, and is out.` : `${NAMES[e.seat]} holds no land and is out.`;
  return "";
}

// ---- absent players ----
/** A bot stands in for an absent person: this season only (it hands the seat back at the next season), or for good. */
function standIn(T, s, season) {
  if (T.kinds[s] !== "you" || T.match.turn !== s) return;
  const p = T.match.position;
  standIns = standIns.filter((x) => x.seat !== s);
  if (season) standIns.push({ seat: s, season: seasonKey(p) });
  T.kinds[s] = "normal";
  toast(season ? `A bot plays for ${NAMES[s]} until the next season.` : `A bot plays for ${NAMES[s]} from now on.`);
  T.play(choose(p, null, "normal"));
}
/** Give back the seats a bot held for one season, once a new season has begun. */
function handBack(T) {
  const p = T.match.position;
  for (const x of standIns) if (x.season !== seasonKey(p)) T.kinds[x.seat] = "you";
  standIns = standIns.filter((x) => x.season === seasonKey(p));
}

// ---- the lesson: a short guided game (site/coach.js) ----
const HOME = 4, BESIDE = 5; // Amber's home unit, and the empty midland beside it
const LESSON = {
  seed: "margins lesson 1", options: { style: "classic", seats: 3, years: 4 }, kinds: ["you", "normal", "normal"],
  steps: [
    { say: () => `Each season begins with talk. A promise is a fixed form, said to one seat or to everyone. Choose ${NAMES[1]}, then No strikes: a promise not to move into ${NAMES[1]}'s land.`, at: () => $("talk-who"), when: (T) => T.match.position.stage === "talk", done: (T) => T.match.position.stage !== "talk" || said.length > 0 || form === "no-strike" },
    { say: () => `Press Say it, then ask ${NAMES[1]} for the same in return: I ask, ${NAMES[1]}, No strikes, Say it. A seat you ask answers yes or no to everything you said to it.`, at: () => (said.length ? $("talk-mode") : $("talk-add")), when: (T) => T.match.position.stage === "talk", done: (T) => T.match.position.stage !== "talk" || said.some((w) => w.do === "ask"), next: (T) => T.match.position.stage !== "talk" },
    { say: "Finish the talk. Words are said only now, and nobody sees a promise made to someone else.", at: () => $("talk-done"), when: (T) => T.match.position.stage === "talk", done: (T) => T.match.position.stage !== "talk" },
    { say: "A bot offers you a bargain. Read what it promises and what it asks, then accept or decline.", at: () => $("answer").querySelector("button.main"), when: (T) => T.match.position.stage === "answer", pass: (T) => T.match.position.stage === "write", done: (T) => T.match.position.stage === "write" },
    { say: "Now the orders, in secret. Each square is a unit, one to a province. Choose your unit at home: on the board, or in the list.", at: (T) => (T.match.position.owner[HOME] === 0 ? HOME : undefined), or: () => $("sources"), when: (T) => T.match.position.stage === "write", done: (T) => chosen === HOME || draft.size > 0 },
    { say: () => say("Tap the lit empty land beside it to move there. A unit you give no order holds."), at: () => BESIDE, or: () => $("targets"), when: (T) => T.match.position.stage === "write", done: () => [...draft.values()].some((o) => o.kind === "move") },
    { say: "Seal your orders. Nobody sees them until every sheet is sealed; then all are revealed at once. Supply cities, the round marks, change hands only after autumn.", at: () => $("do"), when: (T) => T.match.position.stage === "write", done: () => !!reveal },
    { say: () => say("Step through the reveal. Every order says what happened to it and why. Tap an arrow for its sentence."), at: () => $("replay-next"), when: () => !!reveal && !reveal.done, done: () => !!reveal && (reveal.done || reveal.steps[reveal.step].title === "The ledger") },
    { say: "The ledger marks every promise kept, broken or void, beside the orders that decided it. The game never enforces a promise: whom you trust is your call. Play on.", next: true },
  ],
};

/** How to play the land game: Traditional from rules 4. */
function unitRules(p, years) {
  const press = p?.press || "full";
  return [
    "This is Traditional: the classic land game. Capo, the other rule set, keeps our own strength rules.",
    `Three to five nations, or seven, share a land of three rings round ${p && !p.sea ? SEA : `an inner sea: a bay off each march, and ${DEEP} in the middle`}: ports on the shore, midlands, then uplands. ${p?.world ? "Seven nations play a wider world: thirty-four supply cities, marked with a round dot. Each march has four: its three ports and its home in the midlands. Three are home cities, where its units start: armies in its home and its headland, a fleet in its middle port; one nation also holds the high pass on the edge of its march, with a third army, for four. Every far port, and the high pass on the edge of five other marches, starts neutral. Eighteen wins." : "Each nation's march has four supply cities, marked with a round dot: its three ports and its home in the midlands. Three are its home cities, where its units start: armies in its home and its first port, a fleet in its middle port. The fourth, the port on its far side, starts neutral."}`,
    `Armies and fleets: an army is a square, a fleet a ship. Armies keep to the land. A fleet sails between a port and its bay, along the coast to another port on the same bay, and from water to water: each bay touches the bays either side and the Deep Water. The first port of each march is a headland between two bays; a fleet there lies on one coast, the one it came in by, and sails only into that bay or along it.${p?.world ? ` With seven, ${DEEP} reaches in between the two bays to every headland, so a fleet sailing from it to a headland names the coast it lands on: tap the headland again for the other.` : ""} Fleets hold and take ports as armies do, but never an inland province.`,
    `Convoy: a fleet at sea may carry an army from a port to another port across the water. Every fleet on the way writes the same convoy, and the army writes a move. ${wording().Tap} the fleet, choose Convoy, ${wording().tap} the army, then where it lands. If a fleet on the way is dislodged, the army stays home.`,
    "One unit to a province, and every unit is equal, army or fleet. Strength comes only from support.",
    `A year has a spring and an autumn, then winter. Each season: ${press === "none" ? "no talk (this table plays without it), " : press === "public" ? "talk, in public only, " : "talk, answers, "}orders, the adjudication, and retreats if any unit was dislodged. Winter is for builds.`,
    ...(press === "none" ? ["No talk: this table plays without promises, as the hobby's games without talks do. The ledger stays empty."] : [
      press === "public" ? `Talk, public only: each nation may pledge up to ${WORDS} things to everyone, in fixed forms: I will not enter a province; I will hold one; I will not move into anyone's province. Nobody bargains in private.` : `Talk: each nation in turn may say up to ${WORDS} things, in fixed forms: I will not enter a province; I will support your move into one; I will support your hold of one; I will hold one; I will not move into any province of yours. A promise goes to one power, or to everyone as a public pledge. You may also ask a nation for a promise in return; it accepts or declines all you said to it.`,
      "The ledger: after the adjudication every promise in force is marked kept, broken, or void when it could not apply. The game never enforces a promise.",
      ...(p?.letters ? [`Letters: beside the promises, people at the table may write to one another in their own words, up to ${LETTERS} letters a season of ${LETTER} characters each${press === "public" ? ", to everyone only" : ", to one person or to everyone"}. Only whom a letter is to reads it. The bots read only the promises, and the ledger marks only those: a letter binds nobody.`] : []),
    ]),
    "Orders: every nation writes one order for each of its units, in secret. A unit with no order holds. When the last sheet is sealed, every order is revealed at once, and each says what happened to it and why, with its written notation: A Amb - Cad for a move, A Amb S A Cad - Elm for a support, H to hold, F for a fleet, and F InB C A Amb - Sal for a convoy.",
    `Move: into a neighbouring province. ${wording().Tap} your unit, then where it goes.`,
    `Support: a unit adds 1 to another unit's hold of a neighbouring province, or to its move into one; any nation's unit, yours or not. ${wording().Tap} your unit, choose Support, ${wording().tap} the unit to back, then where it is going (or that unit again, to back its hold).`,
    "Who moves: a move succeeds if its strength (1, plus its supports) beats the strength holding the province (1 and its supports, or nothing if it is empty or its unit moves away), and beats every other move into the same province. Equal strengths stand off, and nobody moves in. Two units moving into each other's provinces meet head on: the stronger goes through, and equal ones both stay.",
    "Support is cut when the supporting unit is attacked from anywhere but the province its support is aimed into; from there, only if the attack dislodges it. A nation never dislodges its own unit, and its support never helps dislodge one of its own.",
    "A unit beaten where it stands is dislodged. In the retreats, its nation sends it to an empty neighbour (not the province the attack came from, nor one where moves stood off) or disbands it. Two retreating to one province both disband; a unit given no retreat disbands.",
    "Supply cities change hands only after autumn: each goes to the nation with a unit standing in it, and stays that nation's while it is empty.",
    "Winter, the builds: each nation's units are made equal to its supply cities. Short of units, it builds in its own home cities that it still owns and that stand empty, an army or, in a port, a fleet (tap the port again); with too many, it disbands, and any disband not chosen is made for it, the unit farthest from home first.",
    `To win: hold more than half the supply cities at a winter. That is the only win. ${years ? `This table also stops after ${years} years: then the most supply cities wins, ties shared.` : "There is no limit of years."} A nation with no units and no supply cities is out.`,
    "A draw: on your sheet you may ask for a draw, in secret. If every nation still in asks in the same season, the game ends there, shared by all of them; if not, everyone is told only how many asked. Bots ask when no supply city has changed hands for two winters, unless they are one city from winning.",
    "Away from the table? On the screen that asks to pass the device, a bot can stand in for a person this season or for the rest of the game. A talk clock can be set before the game.",
    "Several people on one device: before each turn the panel asks for the device to be passed, and opens only when its owner says so. A save holds what was said and sealed this season, so keep it to yourself until the adjudication.",
    "Keys: Tab and arrows choose, Enter acts, Escape lets go, E twice finishes your talk or seals your sheet; in the adjudication, N or the right arrow steps on.",
  ];
}

const table = createTable({
  game: margins, key: "margins", title: "Envoy Ensemble", seats: [3, 4, 5, 7], seatsOf: (style) => (style === "classic" ? [3, 4, 5, 7] : [3, 4, 5]), normal: 4, lengths: [], hard: true, nameOf,
  get won() { return shell?.match?.position.units ? "The supply cities are yours." : "The ports are yours."; },
  get unit() { return shell?.match?.position.units ? "Cities" : "Ports"; }, // the land game counts supply cities
  links: false, // play by link waits for sealed sheets (the plan's stage 2): until then no friend by link here
  family: "Inspired by the family of games of talks and secret orders, where everyone writes orders in secret and all are revealed at once. Not affiliated with or endorsed by the makers of any of them: the rules, names, map and art are our own.",
  quick: { style: "classic", seats: 3, years: 4 }, // a first game at three seats (player-voice lessons: three or four seats to begin)
  lesson: LESSON,
  outOf: (p, s) => !alive(p, s),
  cellsOf: portsOf, landOf: centresIn, goalOf: toWin,
  placeOf: (p, s) => (p.points ? 1000 * p.points[s] : 0) + 100 * portsOf(p, s) + mineOf(p, s).length,
  // phase names: the season and its step; in the land game winter's step is the adjustments
  roundText: (p) => (p.units && p.stage === "adjust" && !p.over ? `Winter, year ${p.year}${p.years ? ` of ${p.years}` : ""}: builds` : `${seasonText(p)}${p.over ? "" : `: ${{ talk: "talk", answer: "answers", write: "orders", retreat: "retreats" }[p.stage]}`}`),
  pace: (p) => (p.stage === "talk" || p.stage === "answer" ? 25 : 40), // a bot talks and writes quickly; the reveal is what is read
  choose, thinking,
  summary: (T) => { const r = T.match.result; return `${r.winners.map((s) => NAMES[s]).join(" and ")} ${r.why}.`; },
  report(T) { const box = el("div", undefined, "paper-note"); box.append(el("h3", "The ledger"), ledgerBody(T, true, false), el("h3", "At this table"), castBody(T)); return box; },
  about: {
    classic: `Traditional: the classic land game.\nThree to five nations, or seven, round an inner sea, one unit to a province, every unit equal: strength comes only from support. Armies hold the land; fleets hold the bays and the Deep Water and the coasts, and a chain of fleets can carry an army across the water. Each nation starts with two armies and a fleet; with seven, on a wider world of thirty-four supply cities, one nation starts with a third army. Before each season everyone may make promises in fixed forms, and bargain; then every nation writes an order for every unit, in secret, and all are revealed at once. Equal strengths stand off; a dislodged unit retreats or disbands; supply cities change hands after autumn, and each winter units are built or disbanded to match them. Every order says what happened to it and why, and a ledger marks every promise kept or broken; people may also write letters in their own words. No dice. Hold more than half the supply cities at a winter to win, with no limit of years; or agree a draw with every nation still in. A unit left to disband in civil disorder goes farthest from home first, a fleet before an army, then by name.\nOurs: the map, names, promise forms and ledger.`,
    ours: "Capo: our own evening game.\nFour scored years. At each winter you score 1 for each port you hold, and in each land 3 for holding the most provinces there and 1 for the next most. The most points after the last winter wins; more ports, then fewer promises broken, then more provinces and strength, break a tie.\nEarly: coin, depots and standing come later.",
  },
  choices: [
    { key: "press", label: "Talk", normal: "full", values: [["full", "Promises and bargains"], ["public", "Public only"], ["none", "No talk"]] },
    { key: "clock", label: "Talk clock", normal: 0, local: true, get: () => clock, set: (v) => { clock = Number(v) || 0; try { localStorage.setItem(CLOCK_KEY, String(clock)); } catch { /* this visit only */ } }, values: [[0, "None"], [2, "2 minutes for each person"], [5, "5 minutes for each person"]] },
    { key: "years", label: "Length", normal: 0, values: [[0, `The rules' own (Traditional: no limit; Capo ${YEARS.ours} years)`], [2, "2 years"], [3, "3 years"], [4, "4 years"], [6, "6 years"], [8, "8 years"]] }],
  stats: (p, s) => [...(p.units ? [["Units", mineOf(p, s).length]] : [["Provinces", mineOf(p, s).length], ["Strength", strengthOf(p, s)]]), ...(p.points ? [["Points", p.points[s]]] : []), ...(shell && isBot(shell, s) && shell.kinds[s] !== "easy" ? [["Bot", characterOf(p, s).name.replace(/^the /, "")]] : [])],
  line,
  seen(T, events) {
    const r = events.find((e) => e.kind === "reveal");
    if (!r) return;
    const m = T.match, evs = events.slice(events.indexOf(r)), before = m.at(m.list.length - 1);
    reveal = { events: evs, title: `${HALVES[r.half]}, year ${r.year}`, step: 0, done: T.demo || !T.kinds.includes("you") || m.turn === null, steps: stepsOf(T, m.position, evs, before) };
    $("last").hidden = T.demo;
  },
  fresh() { draft = new Map(); draftKey = ""; chosen = null; backing = null; standIns = []; kind = "move"; opened = ""; reveal = null; said = []; mode = "promise"; whom = form = where = null; $("last").hidden = true; },
  order: (events) => events.flatMap((e) => (e.kind === "take" ? [e.to ?? e.at] : e.kind === "centre" || e.kind === "build" ? [e.at] : e.kind === "retreat" ? [e.to] : [])),
  board: (T, stage) => ringBoard(T, stage),
  panel(T) {
    sync(T);
    const p = T.match.position, s = p.seat, replay = replaying(T), cover = !replay && covered(T);
    for (const id of ["replay", "talk", "answer", "orders"]) $(id).hidden = true;
    $("last").hidden = T.demo || !reveal || replay;
    $("cover").hidden = !cover;
    $("choice").hidden = cover;
    if (replay) { $("replay").hidden = false; replayPanel(T); return; }
    if (cover) {
      $("status").textContent = skinned(`Pass to ${NAMES[s]}`);
      $("cover-say").textContent = skinned(`${NAMES[s]} ${{ talk: "talks", answer: "answers", retreat: "retreats", adjust: "adjusts" }[p.stage] || "writes"} next, in secret. Only ${NAMES[s]} should look until ${p.stage === "talk" || p.stage === "answer" ? "it is done" : "the sheet is sealed"}.`);
      $("open-sheet").textContent = skinned(`I am ${NAMES[s]}: open`);
      $("open-sheet").onclick = () => { opened = keyOf(T.match.position); T.refresh(); };
      // absent players: a bot stands in, for this season or for the rest of the game; an unopened sheet would hold everything anyway
      $("stand-in").onclick = () => standIn(T, s, true);
      $("stand-in-all").onclick = () => standIn(T, s, false);
      T.board.clear();
      return;
    }
    if (p.stage === "talk") { $("talk").hidden = false; talkPanel(T); return; }
    if (p.stage === "answer") { $("answer").hidden = false; answerPanel(T); return; }
    $("orders").hidden = false;
    if (p.units) { unitPanel(T); return; }
    const mine = mineOf(p, s), b = boardOf(p), threat = threats(p, s);
    if (chosen !== null && p.owner[chosen] !== s) chosen = null;
    $("status").textContent = skinned(headline(T, s, "write your orders"));
    const o = chosen === null ? null : offers(p, chosen), now = chosen === null ? null : draft.get(chosen) || { kind: "hold" };
    const kinds = chosen === null ? [] : ["hold", ...(o.move.length ? ["move"] : []), ...(o.support.length ? ["support"] : []), ...(o.transport.length ? ["transport"] : [])];
    if (chosen !== null && !kinds.includes(kind)) kind = now.kind;
    $("info").textContent = skinned(chosen === null
      ? `${seasonText(p)}. ${draft.size ? `${draft.size} of ${mine.length} provinces have orders; the rest hold.` : "Provinces you give no order hold."} Choose a province of yours, on the map or in the list, then seal your sheet.`
      : `${nameOf(p, chosen)}: ${p.str[chosen]} strong${b.port[chosen] ? ", a port" : ""}${threat[chosen] ? `; a rival beside it could bring ${threat[chosen]}` : ""}. Order: ${orderText(now, named(p), who)}.`);
    const vows = p.pledges.filter((f) => f.by === s || f.to === s || f.to < 0);
    $("vows").replaceChildren(...(vows.length ? [el("b", "Promises this season"), ...vows.map((f) => el("p", pledgeText(p, f, s)))] : []));
    $("vows").hidden = !vows.length;
    const front = (i) => b.near[i].some((j) => p.owner[j] !== s);
    radio($("sources"), [...mine].sort((x, y) => front(y) - front(x) || p.str[y] - p.str[x] || x - y).map((i) => ({ value: i, label: nameOf(p, i), note: `${p.str[i]}${b.port[i] ? ", port" : ""}: ${draft.has(i) ? orderText(draft.get(i), named(p), who) : "hold"}`, rgb: RGB[s] })), chosen, (v) => { chosen = v; kind = draft.get(v)?.kind || (p.str[v] > 1 ? "move" : "support"); T.refresh(); });
    $("kinds").hidden = chosen === null;
    radio($("kinds"), kinds.map((k) => ({ value: k, label: { hold: "Hold", move: "Move", support: "Support", transport: "Transport" }[k] })), kind, (v) => { kind = v; if (v === "hold") draft.delete(chosen); T.refresh(); });
    const list = chosen === null || kind === "hold" ? [] : o[kind];
    $("targets").hidden = !list.length;
    $("targets").setAttribute("aria-label", kind === "support" ? "Whose move or hold to support" : kind === "transport" ? "Which crossing to carry" : "Where to");
    radio($("targets"), list, now && now.kind === kind ? valueOf(now) : null, (v) => {
      const pick = list.find((x) => x.value === v);
      draft.set(chosen, kind === "move" ? { ...pick.o, n: now.kind === "move" ? now.n : p.str[chosen] - 1 } : pick.o);
      T.refresh();
    });
    const moving = chosen !== null && now.kind === "move" && kind === "move";
    $("counts").hidden = !moving || p.str[chosen] < 3;
    if (moving) radio($("counts"), Array.from({ length: p.str[chosen] - 1 }, (_, k) => ({ value: k + 1, label: String(k + 1) })), now.n, (v) => { draft.set(chosen, { ...now, n: v }); T.refresh(); });
    $("clear").disabled = !draft.size;
    $("clear").onclick = () => { draft = new Map(); chosen = null; T.refresh(); };
    $("do").textContent = skinned(draft.size ? `Seal my orders (${draft.size})` : "Seal: everything holds");
    $("do").onclick = () => seal(T);
    const reach = chosen === null ? [] : kind === "move" ? o.move.map((x) => x.value) : kind === "support" ? [...new Set(o.support.map((x) => x.o.to))] : [];
    T.board.light(reach, { ring: chosen ?? -1 });
  },
  changed(T) { handBack(T); },
  listing: (T) => { const p = T.match.position, b = boardOf(p); if (p.units) return { head: ["Province", "Unit", "Supply city", "Land", "Borders"], rows: p.owner.map((o, i) => [nameOf(p, i), o === NONE ? "" : NAMES[o], isCentre(b, i) ? (p.centre[i] === NONE ? "Neutral" : `${NAMES[p.centre[i]]}${homeOf(i, b) === p.centre[i] ? ", home" : ""}`) : "", b.lands[b.land[i]], b.near[i].map((j) => nameOf(p, j)).join(", ")]) }; return { head: ["Province", "Whose", "Strong", "Port", "Land", "Borders"], rows: p.owner.map((o, i) => [nameOf(p, i), o === NONE ? "Nobody's" : NAMES[o], p.str[i], b.port[i] ? "Port" : "", b.lands[b.land[i]], b.near[i].map((j) => nameOf(p, j)).join(", ")]) }; },
  keys(T, k) {
    if (replaying(T)) { if (k === "n" || k === "arrowright") $("replay-next").click(); else if (k === "arrowleft" && reveal.step) $("replay-back").click(); return; }
    if (k === "escape") { chosen = null; backing = null; T.refresh(); } else if (k === "e") { if (T.match.position.stage === "talk") finishTalk(T); else seal(T); }
  },
  more: { label: "The reveal and the ledger", body: (T) => { const box = el("div"); box.append(revealBody(T), el("h3", "The ledger"), ledgerBody(T, T.match.turn === null), el("h3", "At this table"), castBody(T)); return box; } },
  rules: (_, p) => {
    const style = p?.style || "classic", years = p?.years || YEARS[style];
    if (p ? p.units : style === "classic") return unitRules(p, years);
    return [
      "Early: Envoy Ensemble is new. The rules, the map, the promises, the ledger and the bots are in. A sandbox, the 3D table and play by link come next.",
      `Three to five seats share a land of three rings round ${SEA}: ports on the shore, midlands, then uplands. Each seat starts in its own march with three provinces: a home with 3, a port and an upland with 1 each.`,
      "A year has a spring and an autumn. Each season has three parts: talk, answers, orders.",
      `Talk: each seat in turn may say up to ${WORDS} things, in fixed forms: I will not enter a province; I will support your move into a province; I will support your hold of one; I will hold one; I will not move into any province of yours; I will carry your move across the sea. A promise goes to one seat, or to everyone as a public pledge. You may also ask a seat for a promise in return.`,
      "Answers: a seat you asked for something accepts or declines all you said to it. Accepted, both sides' promises stand for the season; declined, none of them does. A promise with nothing asked always stands.",
      "Orders: everyone writes one order for each province they hold, in secret. A province with no order holds. When the last sheet is sealed, every order is revealed at once, and each one says what happened to it and why. Step through the reveal, or skip it.",
      "The ledger: after the reveal every promise in force is marked kept, broken, or void when it could not apply. The game never enforces a promise. A private promise's mark is seen only by its two seats; a public pledge's by everyone; at the end, all of it.",
      "Bots each have a character, shown at the table: one keeps every promise, one breaks its word only to a seat that broke a promise to it, one forgives once, one turns on whoever leads, one breaks a promise that stands in its way one time in two, one never breaks a public pledge. Easy bots say nothing.",
      "Move: send some of a province's strength to a neighbour, always leaving 1 behind. Into empty land it simply arrives; into a rival's province it attacks. A port may also move to a port across the sea, if a transport carries it.",
      "Support: a province adds 1 to a seat's move into a neighbouring province, or to the hold of one. An attack on the supporter by land cuts it, unless the attack comes from the province the support is aimed at.",
      "Transport: a port carries a move between two ports across the sea, for anyone. An attack on the port by land cuts it.",
      "Who takes a province: what stays there, with its own seat's arrivals and supports, defends. The strongest arrival (the strength moved, plus supports) takes it only if it is stronger than the defence and than every other arrival. The defenders are lost, and the taker loses half of what stood there. Everyone else bounces home one weaker, or is lost if home was taken meanwhile.",
      "Two seats moving into each other's provinces by land meet head on: the weaker bounces, both when equal.",
      "Winter, after autumn: each port you hold grows 1. Your supply is 1 for each province and 2 more for each port; strength past it is lost from your strongest provinces.",
      `To win: points at each winter, 1 for each port, and in each land 3 for the most provinces there and 1 for the next most. After ${years} years the most points wins; a tie goes to more ports, then fewer promises broken, then more provinces, then more strength.`,
      "Several people on one device: before each turn the panel asks for the device to be passed, and opens only when its owner says so. A save holds what was said and sealed this season, so keep it to yourself until the reveal.",
      "Keys: Tab and arrows choose, Enter acts, Escape lets go, E twice finishes your talk or seals your sheet; in the reveal, N or the right arrow steps on.",
    ];
  },
});
shell = table;
$("last").onclick = () => showReveal(table);
