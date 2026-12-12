// SPDX-License-Identifier: AGPL-3.0-or-later
// Masonry Melody (working name) on the table, in an early version: choose a place for the tile in hand, turn it,
// send a steward if you like, see what it would score, then lay it. Nothing is played until it is laid.
// Reached only at play/tile.html for now: it is not on the front page or in the list of games.
import { FOUNT, KINDS, PAIRS, ROTS, SPANS, WARES } from "../src/games/tile/tiles.js";
import { GOODS, GRANARY, HEAD, NONE, QUARTERS, RANSOM, STONES, SWITCHES, elders, inQuarter, keeps, pointsOf, reeves, shape, tile, tilesLeft, traders, worth, wyrms } from "../src/games/tile/rules.js";
import { choose, explain, thinking } from "../src/games/tile/bot.js";
import { meadows, traps } from "../src/games/tile/hints.js";
import { chance, createMatch, seedState } from "../src/core/index.js";
import { $, NAMES, createTable, el, radio, sheet, toast } from "./table.js";
import { anchorOf, cellCode, tilePicture, turned } from "./squareboard.js";
// tile hook: the tabletop look on the shared 3D layer, with the flat board as its fallback
import { tileBoard } from "./tiletable.js";
import { say, skinned } from "./words.js";
import { hintBot } from "./oldrules.js";

const FEATURE = { lane: "road", town: "town", meadow: "field", well: "chapel", orchard: "orchard", river: "river", hog: "hog in a field", goods: "goods", granary: "granary", flock: "flock" };
/** A tile of the row by its place, or the fountain square (NONE). */
const kindOf = (p, i) => (i === NONE ? FOUNT : p.row[i]);
/** The corners of a tile, for a granary. */
const CORNER = ["north-west", "north-east", "south-east", "south-west"];
/** The traders' goods as a list in words: "2 wine and 1 wool". */
const waresSaid = (w) => w.flatMap((n, i) => (n ? [`${n} ${WARES[i]}`] : [])).join(" and ");
/** The placement being put together: which tile of the row, where, turned how, and what goes with it: no piece (-1), a steward
 *  on a feature (its number), the keeper on one (KEEP + its number), the keeper called home (BACK) or the elder on one (ELDER + its number). */
let pick = 0, at = null, rot = 0, put = NONE, bridge = "";
/** A move's causeway, as the panel keeps it: "" for none, else "tile,axis". */
const spanKey = (m) => (m.span ? m.span.join() : "");
const KEEP = 100, BACK = 200, ELDER = 300, MASON = 400, HOG = 500;
/** A legal move as that one choice, and back: with keepers on (orchards or gardens), the moves also say keeper and back. */
const code = (m) => (m.hog ? HOG + m.put : m.mason ? MASON + m.put : m.elder ? ELDER + m.put : m.back ? BACK : m.keeper ? KEEP + m.put : m.put);
const decode = (v) => ({ put: v >= HOG ? v - HOG : v >= MASON ? v - MASON : v >= ELDER ? v - ELDER : v >= BACK ? NONE : v >= KEEP ? v - KEEP : v, keeper: v >= KEEP && v < BACK, back: v === BACK, elder: v >= ELDER && v < MASON, mason: v >= MASON && v < HOG, hog: v >= HOG });
/** A move that lays the tile with no piece at all (calling the keeper home is a different move to the same place). */
const bare = (m) => m.put === NONE && !(m.shepherd >= 0) && !(m.tumbler >= 0) && !(m.cheer >= 0) && !m.back && !m.sprite && !m.oust && !(m.tower >= 0) && !(m.top >= 0) && !(m.barn >= 0);
/** With the lady and the wyrm, a placement may also move the sprite, send a steward home or go through a stone ring:
 *  those choices are listed by their place in the list (WYRM and up), since no feature number says them. */
const WYRM = 1000, DIRS = ["north", "east", "south", "west"], DXY = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const odd = (m) => !!(m.shepherd >= 0 || m.tumbler >= 0 || m.cheer >= 0 || m.show || m.sprite || m.oust || m.far >= 0 || m.tower >= 0 || m.top >= 0 || m.mayor || m.cart || m.barn >= 0);
const PIECE = ["steward", "elder", "keeper", "reeve", "cart", "shade"];
const cap = (t) => `${t[0].toUpperCase()}${t.slice(1)}`;
/** Hints off (Traditional only): no Suggest, no trap warning, no meadow plates. Kept in this browser. */
const HINTS_KEY = "capo-tile-hints";
let hintsOff = false;
try { hintsOff = localStorage.getItem(HINTS_KEY) === "off"; } catch { /* hints on */ }
const hintsOn = (p) => !(hintsOff && p.style === "classic");
const legal = (T) => (T.ready() ? T.match.legal() : []);
const same = (a, b) => !!a && !!b && a[0] === b[0] && a[1] === b[1];
/** A cell by where it lies from the first tile, which never moves: "2 north, 1 east". */
const placeName = ([x, y]) => (x || y ? [y < 0 ? `${-y} north` : y > 0 ? `${y} south` : "", x > 0 ? `${x} east` : x < 0 ? `${-x} west` : ""].filter(Boolean).join(", ") : "the first tile");
const kindName = (k) => KINDS[k].name;
/** Where on the tile a feature lies, in words, so two lanes on one tile can be told apart. */
function sideOf(k, r, f) {
  const [x, y] = turned(anchorOf(k, f), r), ns = y < 0.4 ? "north" : y > 0.6 ? "south" : "", ew = x < 0.4 ? "west" : x > 0.6 ? "east" : "";
  return ns || ew ? [ns, ew].filter(Boolean).join("-") : "middle";
}
const who = (seats) => seats.map((s) => NAMES[s]).join(" and ");

/** What a placement would score, said before it is laid: the same move played on a copy of the position. */
function previewOf(T, p, m) {
  const { position: q, events } = tile.apply(p, m), gains = q.score.map((v, s) => v - p.score[s]), me = p.seat;
  const scored = events.filter((e) => e.kind === "score").map((e) => `${who(e.seats)} ${e.points} for the ${e.done ? "finished " : ""}${FEATURE[e.what]}`);
  if (!scored.length) return { text: "Scores nothing now.", gains };
  return { text: `Laying it here scores: ${scored.join("; ")}.${gains[me] ? "" : " Nothing for you."}`, gains };
}
/** The feature a steward would join, in a few words: how big, and how near finished. */
function featureNote(p, x, y, k, r, f) {
  const laid = [...p.laid, [x, y, k, r]], S = shape(laid), i = S.info.get(S.find((laid.length - 1) * 16 + f)), R = { ...S, men: new Map(), rule: p.rule };
  if (i.kind === "meadow") return `worth ${worth(R, i)} now`;
  if (i.kind === "well" || i.kind === "orchard") return `${i.tiles} of 9 round it`;
  return i.open ? `${i.tiles} ${i.tiles === 1 ? "tile" : "tiles"}, ${i.open} open` : "finishes now";
}

/** One of the lady-and-wyrm choices, in the pieces list. */
function oddChoice(p, m, i) {
  if (m.tumbler >= 0) return { value: WYRM + i, label: m.tumbler === p.laid.length ? "Tumbler on this tile's green" : `Tumbler on the green at ${placeName(p.laid[m.tumbler])}`, note: `the stack holds ${p.stacks[m.tumbler]?.length || 0} of 3` };
  if (m.cheer >= 0) return { value: WYRM + i, label: `Bring down the stack at ${placeName(p.laid[m.cheer])}`, note: "5 for each tumbler, to its player" };
  if (m.show) { const k = kindOf(p, m.pick), F = FEATURE[KINDS[k].feats[m.put].kind]; return { value: WYRM + i, label: `Showman on the ${F}, ${sideOf(k, m.rot, m.put)}`, note: "2 more for each pavilion or green round it when it scores" }; }
  if (m.shepherd >= 0) { const k = kindOf(p, m.pick); return { value: WYRM + i, label: `Herder on the field, ${sideOf(k, m.rot, m.shepherd)}`, note: "draws a sheep, or the wolf" }; }
  if (m.barn >= 0) return { value: WYRM + i, label: `Granary on the ${CORNER[m.barn]} corner`, note: `${GRANARY} a finished town of its field at the end` };
  if ((m.mayor || m.cart) && !(m.far >= 0)) { const k = kindOf(p, m.pick), F = FEATURE[KINDS[k].feats[m.put].kind]; return { value: WYRM + i, label: `${m.mayor ? "Reeve" : "Cart"} on the ${F}, ${sideOf(k, m.rot, m.put)}`, note: featureNote(p, m.at[0], m.at[1], k, m.rot, m.put) }; }
  if (m.tower >= 0) return m.tower === p.laid.length ? { value: WYRM + i, label: "Tower piece on this tile's footing", note: "a tower 1 tall" } : { value: WYRM + i, label: `Tower piece on the tower at ${placeName(p.laid[m.tower])}`, note: `then ${(p.tall[m.tower] || 0) + 1} tall` };
  if (m.top >= 0) return { value: WYRM + i, label: `${m.elder ? "Elder" : "Steward"} on top of the tower at ${placeName(p.laid[m.top])}`, note: `finishes it at ${p.tall[m.top]} tall` };
  const t = m.sprite ? m.sprite[0] : m.oust ? m.oust[0] : m.far, [x, y, k] = p.laid[t], f = m.sprite ? m.sprite[1] : m.oust ? m.oust[1] : m.put;
  const F = FEATURE[KINDS[k].feats[f].kind], piece = m.mayor ? "Reeve" : m.cart ? "Cart" : m.elder ? "Elder" : m.keeper ? "Keeper" : "Steward";
  if (m.sprite) return { value: WYRM + i, label: `Move the sprite to your steward on the ${F} at ${placeName([x, y])}`, note: "instead of placing" };
  if (m.oust) { const o = p.men.find(([mt, mf]) => mt === t && mf === f)[2]; return { value: WYRM + i, label: `Send ${NAMES[o]}'s steward home from the ${F}`, note: `the lady, at ${placeName([x, y])}` }; }
  return { value: WYRM + i, label: `${piece} through the ring: the ${F} at ${placeName([x, y])}`, note: sideOf(k, p.laid[t][3], f) };
}
/** The wyrm's hunt: the seat whose step it is chooses the way, among the tiles it has not crossed. */
function huntPanel(T, all) {
  const p = T.match.position, s = p.seat, [wx, wy] = p.laid[p.wyrm], to = (d) => [wx + DXY[d][0], wy + DXY[d][1]];
  const ds = all.filter((m) => m.step !== undefined).map((m) => m.step);
  if (!ds.includes(put)) put = ds.length === 1 ? ds[0] : NONE;
  $("status").textContent = skinned(`${T.solo() ? "Your turn" : `${NAMES[s]}'s turn`}: move the wyrm one tile. ${p.hunt.left} ${p.hunt.left === 1 ? "step" : "steps"} left.`);
  const dl = el("dl");
  for (const [a, b] of [["Wyrm", `at ${placeName([wx, wy])}`], ["Steps left", String(p.hunt.left)], ["Points", String(pointsOf(p, s))]]) dl.append(el("dt", a), el("dd", b));
  $("info").replaceChildren(dl);
  $("tiles").hidden = true;
  radio($("wheres"), [], null, () => {});
  $("wheres").hidden = $("where-cap").hidden = true;
  $("men-cap").textContent = skinned("The wyrm goes");
  $("men").hidden = $("men-cap").hidden = false;
  radio($("men"), ds.map((d) => { const c = to(d), t = p.laid.findIndex(([x, y]) => x === c[0] && y === c[1]), n = p.men.filter(([mt]) => mt === t).length; return { value: d, label: `${cap(DIRS[d])}, to ${placeName(c)}`, note: n ? `${n} ${n === 1 ? "piece goes" : "pieces go"} home` : "nobody there" }; }), put, (v) => { put = v; T.refresh(); });
  $("preview").replaceChildren();
  $("trap").hidden = true;
  $("hint").hidden = !hinter(T);
  $("hint").onclick = () => hint(T);
  $("spin").disabled = true;
  $("do").disabled = put === NONE;
  $("do").textContent = skinned(put === NONE ? "Choose a way" : `Move the wyrm ${DIRS[put]}`);
  $("do").onclick = () => { if (put !== NONE && T.ready()) T.play({ step: put }); };
  T.board.light(ds.map(to), { ghost: null, hand: null });
}
/** A tower just raised: the seat that raised it takes one piece in its reach, or none. */
function grabPanel(T, all) {
  const p = T.match.position, s = p.grab.by, tw = p.laid[p.grab.tw], h = p.tall[p.grab.tw];
  if (!(put >= 0 && put < all.length)) put = NONE;
  $("status").textContent = skinned(`${T.solo() ? "Your turn" : `${NAMES[s]}'s turn`}: the tower at ${placeName(tw)} is ${h} tall. Take a piece in its reach?`);
  const dl = el("dl");
  for (const [a, b] of [["Tower", `${h} tall, reaching ${h} ${h === 1 ? "tile" : "tiles"} each way`], ["Prisoners", String(p.jail[s].length)], ["Points", String(pointsOf(p, s))]]) dl.append(el("dt", a), el("dd", b));
  $("info").replaceChildren(dl);
  $("tiles").hidden = true;
  radio($("wheres"), [], null, () => {});
  $("wheres").hidden = $("where-cap").hidden = true;
  $("men-cap").textContent = skinned("The tower takes");
  $("men").hidden = $("men-cap").hidden = false;
  radio($("men"), all.map((m, i) => {
    if (!m.capture) return { value: i, label: "No one", note: "leave them all" };
    const [t, f] = m.capture, top = f < 0 && p.tops.find(([x]) => x === t), man = f >= 0 && p.men.find(([mt, mf]) => mt === t && mf === f);
    const o = top ? top[1] : man[2], piece = PIECE[top ? (top[2] ? 1 : 0) : man[4] ? 1 : man[3] ? 2 : 0], where = top ? "on top of the tower" : `on the ${FEATURE[KINDS[p.laid[t][2]].feats[f].kind]}`;
    return { value: i, label: `${o === s ? "Your own" : `${NAMES[o]}'s`} ${piece} ${where} at ${placeName(p.laid[t])}`, note: o === s ? "back to you" : "held prisoner" };
  }), put, (v) => { put = v; T.refresh(); });
  $("preview").replaceChildren();
  $("trap").hidden = true;
  $("hint").hidden = !hinter(T);
  $("hint").onclick = () => hint(T);
  $("spin").disabled = true;
  $("do").disabled = put === NONE;
  $("do").textContent = skinned(put === NONE ? "Choose" : all[put].capture ? "Take it" : "Take no one");
  $("do").onclick = () => { if (put !== NONE && T.ready()) T.play(all[put]); };
  T.board.light(all.filter((m) => m.capture).map((m) => p.laid[m.capture[0]].slice(0, 2)), { ghost: null, hand: null });
}
/** The walled city's quarters, by what their stewards may join. */
const QUARTER = ["citadel", "forge", "chapter house", "market"];
/** The walled city: stewards join what a tile finished; one goes in, and the provost may move; at the end they go out. */
function wardPanel(T, all) {
  const p = T.match.position, s = p.seat, w = p.ward;
  if (!(put >= 0 && put < all.length)) put = NONE;
  const turn = T.solo() ? "Your turn" : `${NAMES[s]}'s turn`;
  let ask, head, label, go;
  if (w.step === "join") {
    const [[, t, f, q]] = w.list;
    ask = `${turn}: a ${FEATURE[KINDS[p.laid[t][2]].feats[f].kind]} at ${placeName(p.laid[t])} is finished. Send stewards from the ${QUARTER[q]} to it before it scores?`;
    head = "Stewards from the city"; go = "Send them";
    label = (m) => ({ label: m.join ? `${m.join} steward${m.join > 1 ? "s" : ""}` : "None", note: m.join ? `of ${inQuarter(p, s, q)} in the ${QUARTER[q]}` : "" });
  } else if (w.step === "enter") {
    ask = `${turn}: others scored with your tile and you did not. Send a steward into the walled city?`;
    head = "Into the city"; go = "Go in";
    label = (m) => (m.enter === null ? { label: "No one", note: "" } : { label: `To the ${QUARTER[m.enter]}`, note: m.count === p.city.at ? `the provost stays in the ${QUARTER[m.count]}` : `the provost goes to the ${QUARTER[m.count]}` });
  } else {
    ask = `${turn}: the last tile is laid. Send a steward out of the walled city before the final scoring?`;
    head = "Out of the city"; go = "Send it";
    label = (m) => { if (!m.land) return { label: "No more", note: "your other stewards there stay" }; const [q, t, f] = m.land; return { label: `From the ${QUARTER[q]} to the ${FEATURE[KINDS[p.laid[t][2]].feats[f].kind]} at ${placeName(p.laid[t])}`, note: sideOf(p.laid[t][2], p.laid[t][3], f) }; };
  }
  $("status").textContent = skinned(ask);
  const dl = el("dl");
  for (const [a, b] of [["Provost", `in the ${QUARTER[p.city.at]}`], ["Yours in the city", String(p.city.men.filter(([o]) => o === s).length)], ["Points", String(pointsOf(p, s))]]) dl.append(el("dt", a), el("dd", b));
  $("info").replaceChildren(dl);
  $("tiles").hidden = true;
  radio($("wheres"), [], null, () => {});
  $("wheres").hidden = $("where-cap").hidden = true;
  $("men-cap").textContent = skinned(head);
  $("men").hidden = $("men-cap").hidden = false;
  radio($("men"), all.map((m, i) => ({ value: i, ...label(m) })), put, (v) => { put = v; T.refresh(); });
  $("preview").replaceChildren();
  $("trap").hidden = true;
  $("hint").hidden = !hinter(T);
  $("hint").onclick = () => hint(T);
  $("spin").disabled = true;
  $("do").disabled = put === NONE;
  $("do").textContent = skinned(put === NONE ? "Choose" : go);
  $("do").onclick = () => { if (put !== NONE && T.ready()) T.play(all[put]); };
  T.board.light(all.filter((m) => m.land).map((m) => p.laid[m.land[1]].slice(0, 2)), { ghost: null, hand: null });
}
/** A cart whose feature scored: its seat moves it on to a feature joined to that one, or takes it home. */
function rollPanel(T, all) {
  const p = T.match.position, s = p.seat, [, ct] = p.roll.list[0];
  if (!(put >= 0 && put < all.length)) put = NONE;
  $("status").textContent = skinned(`${T.solo() ? "Your turn" : `${NAMES[s]}'s turn`}: the cart's ${FEATURE[KINDS[p.laid[ct][2]].feats[p.roll.list[0][2]].kind]} has scored. Move it on?`);
  const dl = el("dl");
  for (const [a, b] of [["Cart", `at ${placeName(p.laid[ct])}`], ["Points", String(pointsOf(p, s))]]) dl.append(el("dt", a), el("dd", b));
  $("info").replaceChildren(dl);
  $("tiles").hidden = true;
  radio($("wheres"), [], null, () => {});
  $("wheres").hidden = $("where-cap").hidden = true;
  $("men-cap").textContent = skinned("The cart goes");
  $("men").hidden = $("men-cap").hidden = false;
  radio($("men"), all.map((m, i) => {
    if (!m.roll) return { value: i, label: "Home", note: "to use again" };
    const [t, f] = m.roll, [, , k, r] = p.laid[t];
    return { value: i, label: `On to the ${FEATURE[KINDS[k].feats[f].kind]} at ${placeName(p.laid[t])}`, note: sideOf(k, r, f) };
  }), put, (v) => { put = v; T.refresh(); });
  $("preview").replaceChildren();
  $("trap").hidden = true;
  $("hint").hidden = !hinter(T);
  $("hint").onclick = () => hint(T);
  $("spin").disabled = true;
  $("do").disabled = put === NONE;
  $("do").textContent = skinned(put === NONE ? "Choose" : all[put].roll ? "Move the cart" : "Take it home");
  $("do").onclick = () => { if (put !== NONE && T.ready()) T.play(all[put]); };
  T.board.light(all.filter((m) => m.roll).map((m) => p.laid[m.roll[0]].slice(0, 2)), { ghost: null, hand: null });
}
/** One choice from a short list, for the manor and the fair: the same panel shape as the cart's. */
function listPanel(T, all, ask, rows, head, info, go, cells = []) {
  if (!(put >= 0 && put < all.length)) put = NONE;
  $("status").textContent = skinned(ask);
  const dl = el("dl");
  for (const [a, b] of info) dl.append(el("dt", a), el("dd", b));
  $("info").replaceChildren(dl);
  $("tiles").hidden = true;
  radio($("wheres"), [], null, () => {});
  $("wheres").hidden = $("where-cap").hidden = true;
  $("men-cap").textContent = skinned(head);
  $("men").hidden = $("men-cap").hidden = false;
  radio($("men"), rows, put, (v) => { put = v; T.refresh(); });
  $("preview").replaceChildren();
  $("trap").hidden = true;
  $("hint").hidden = !hinter(T);
  $("hint").onclick = () => hint(T);
  $("spin").disabled = true;
  $("do").disabled = put === NONE;
  $("do").textContent = skinned(put === NONE ? "Choose" : go(all[put]));
  $("do").onclick = () => { if (put !== NONE && T.ready()) T.play(all[put]); };
  T.board.light(cells, { ghost: null, hand: null });
}
/** A small town just finished: make it a manor, or let it score. */
function holdPanel(T, all) {
  const p = T.match.position, s = p.seat, [, t, f] = p.hold.list[0], R = shape(p.laid), i = R.info.get(R.find(t * 16 + f)), cells = i.cells.map((c) => p.laid[c].slice(0, 2));
  listPanel(T, all, `${T.solo() ? "Your turn" : `${NAMES[s]}'s turn`}: the small town at ${cells.map(placeName).join(" and ")} is finished. Make it a manor?`,
    [{ value: 0, label: "Make it a manor", note: "nothing now; later, the best feature finished beside it" }, { value: 1, label: "Let it score", note: `${worth({ ...R, men: new Map(), rule: p.rule }, i, "done")} now` }],
    "The small town", [["Manors left", String(p.manor[s])], ["Points", String(pointsOf(p, s))]], (m) => (m.manor ? "Make the manor" : "Let it score"), cells);
}
/** A lake's boat: which two of its roads it joins, on a lake just laid or one a road was laid on to. */
function boatPanel(T, all) {
  const p = T.match.position, s = p.seat, turn = T.solo() ? "Your turn" : `${NAMES[s]}'s turn`, o = p.raft.list[0], [x, y, k, r, b] = p.laid[o], fresh = !(b >= 0);
  const SIDE = ["north", "east", "south", "west"], side = (f) => SIDE[(KINDS[k].feats[f].edges[0] + r) % 4];
  const row = (m, i) => ({ value: i, label: `Join the ${PAIRS[k][m.raft].map(side).join(" and ")} roads`, note: m.raft === b ? "where it is now" : "" });
  listPanel(T, all, fresh ? `${turn}: put the boat on the lake at ${placeName([x, y])}. Which two roads does it join?` : `${turn}: your road reaches the boat at ${placeName([x, y])}. Move it?`, all.map(row),
    "The boat", [["Points", String(pointsOf(p, s))]], () => (fresh ? "Put the boat" : "Set the boat"), [[x, y]]);
}
/** The shade: a second steward on another free feature of the tile just laid (or through its stone ring), or none. */
/** Knolls and flocks: the tile grew the herder's field: draw again, or bring the flock home. */
function flockPanel(T, all) {
  const p = T.match.position, s = p.seat, turn = T.solo() ? "Your turn" : `${NAMES[s]}'s turn`, h = p.herd[s], at = p.laid[h[0]].slice(0, 2), R = shape(p.laid), root = R.find(h[0] * 16 + h[1]);
  const total = p.herd.reduce((a, g) => a + (g && R.find(g[0] * 16 + g[1]) === root ? g[2].reduce((x, y) => x + y, 0) : 0), 0), wolves = p.fold.filter((n) => !n).length;
  const row = (m, i) => (m.herd === "grow" ? { value: i, label: "Grow the flock", note: `${wolves} of the ${p.fold.length} tokens in the bag are wolves` } : { value: i, label: "Bring it home", note: `scores ${total}` });
  listPanel(T, all, `${turn}: your tile grows your herder's field. Draw another sheep, or bring the flock home?`, all.map(row),
    "The flock", [["Sheep in the field", String(total)], ["Points", String(pointsOf(p, s))]], (m) => (m.herd === "grow" ? "Grow the flock" : "Bring it home"), [at]);
}
function shadePanel(T, all) {
  const p = T.match.position, s = p.seat, turn = T.solo() ? "Your turn" : `${NAMES[s]}'s turn`, at = p.laid[p.wisp.t].slice(0, 2);
  const row = (m, i) => { if (!m.shade) return { value: i, label: "Keep it home", note: "" }; const [t, f] = m.shade, [, , k, r] = p.laid[t];
    return { value: i, label: `On the ${FEATURE[KINDS[k].feats[f].kind]} at ${placeName(p.laid[t].slice(0, 2))}`, note: t === p.wisp.t ? sideOf(k, r, f) : "through the stone ring" }; };
  listPanel(T, all, `${turn}: your shade may go to another free feature of the tile at ${placeName(at)}. Send it?`, all.map(row),
    "The shade", [["Stewards at home", String(p.home[s])], ["Points", String(pointsOf(p, s))]], (m) => (m.shade ? "Send the shade" : "Keep it home"), [at]);
}
/** The end of a turn by a town under siege: take one piece out of it, or none. */
function fleePanel(T, all) {
  const p = T.match.position, s = p.seat, R = shape(p.laid), turn = T.solo() ? "Your turn" : `${NAMES[s]}'s turn`;
  const town = (n) => { const [t, f] = p.men[n]; return R.info.get(R.find(t * 16 + f)).cells.map((c) => p.laid[c].slice(0, 2)); };
  const what = (n) => { const [t, , , keeper, elder, , role] = p.men[n]; return `The ${role === 1 ? "reeve" : role === 2 ? "cart" : role === 3 ? "shade" : elder ? "elder" : keeper ? "keeper" : "steward"} at ${placeName(p.laid[t].slice(0, 2))}`; };
  listPanel(T, all, `${turn} ends by a town under siege with a chapel near it: one piece may get out. Take one home?`,
    all.map((m, i) => ({ value: i, label: m.flee < 0 ? "Leave them all" : what(m.flee), note: m.flee < 0 ? "" : "home, to use again" })),
    "Under siege", [["Stewards at home", String(p.home[s])], ["Points", String(pointsOf(p, s))]], (m) => (m.flee < 0 ? "Leave them" : "Take it home"), p.flee.list.flatMap(town));
}
/** The fair: choose a tile and bid, raise or pass, then buy or sell. */
function salePanel(T, all) {
  const p = T.match.position, a = p.sale, s = p.seat, turn = T.solo() ? "Your turn" : `${NAMES[s]}'s turn`, info = [["Points", String(pointsOf(p, s))], ["On offer", a.tiles.filter((k) => k >= 0).map((k) => kindName(k)).join("; ")]];
  if (a.step === "pick") return listPanel(T, all, `${turn} at the fair: choose a tile and bid for it.`, all.map((m, i) => ({ value: i, label: `${kindName(a.tiles[m.buy])}, bid ${m.bid}`, note: m.bid ? "" : "free if no one raises" })), "Tile and bid", info, () => "Bid");
  const k = a.tiles[a.offer];
  if (a.step === "raise") return listPanel(T, all, `${turn} at the fair: ${NAMES[a.high]} bids ${a.bid} for ${kindName(k).toLowerCase()}. Raise?`, all.map((m, i) => ({ value: i, label: m.raise ? `Raise to ${m.raise}` : "Pass", note: "" })), "Raise", info, (m) => (m.raise ? "Raise" : "Pass"));
  listPanel(T, all, `${turn} at the fair: ${NAMES[a.high]} bids ${a.bid} for ${kindName(k).toLowerCase()}. Buy it or sell it?`, [{ value: 0, label: `Buy it, paying ${NAMES[a.high]} ${a.bid}` , note: "" }, { value: 1, label: `Sell it to ${NAMES[a.high]} for ${a.bid}`, note: "" }], "Buy or sell", info, (m) => (m.keep ? "Buy" : "Sell"));
}
function tap(T, x, y) {
  if (!T.ready()) return;
  const p0 = T.match.position;
  if (p0.grab) { const i = legal(T).findIndex((m) => m.capture && same(p0.laid[m.capture[0]], [x, y])); if (i >= 0) { put = i; T.refresh(); } return; }
  if (p0.ward) { const i = legal(T).findIndex((m) => m.land && same(p0.laid[m.land[1]], [x, y])); if (i >= 0) { put = i; T.refresh(); } return; }
  if (p0.roll) { const i = legal(T).findIndex((m) => m.roll && same(p0.laid[m.roll[0]], [x, y])); if (i >= 0) { put = i; T.refresh(); } return; }
  if (p0.hunt) { const [wx, wy] = p0.laid[p0.wyrm], d = DXY.findIndex(([dx, dy]) => wx + dx === x && wy + dy === y); if (legal(T).some((m) => m.step === d)) { put = d; T.refresh(); } return; }
  const mine = legal(T).filter((m) => m.pick === pick && bare(m) && same(m.at, [x, y]));
  if (!mine.length) { if (!T.match.position.laid.some((t) => t[0] === x && t[1] === y)) toast(`${kindName(kindOf(T.match.position, pick))} does not fit there.`); return; }
  if (same(at, [x, y])) spin(T); else { at = [x, y]; put = NONE; if (!mine.some((m) => m.rot === rot)) rot = mine[0].rot; T.refresh(); }
}
/** Turn the tile to its next way that fits; with no place chosen, only the picture turns. */
function spin(T) {
  const p = T.match.position, k = kindOf(p, pick), ways = at ? legal(T).filter((m) => m.pick === pick && bare(m) && same(m.at, at)).map((m) => m.rot) : ROTS[k];
  if (ways.length < 2) { if (at) toast("It fits here only one way."); return; }
  rot = ways[(ways.indexOf(rot) + 1) % ways.length];
  put = NONE;
  T.refresh();
}
const STATS = (p, s) => [["Stewards", p.home[s]], ...(p.aside && p.sprite && p.sprite[1] >= 0 && p.men.some(([t, f, o]) => o === s && t === p.sprite[0] && f === p.sprite[1]) ? [["Sprite", "by yours"]] : []), ...(p.keeper ? [["Keeper", p.keeper[s] ? "home" : "out"]] : []), ...(p.elder ? [["Elder", p.elder[s] ? "home" : "out"]] : []), ...(p.mason ? [["Mason", p.mason[s] ? "home" : "out"], ["Hog", p.hog[s] ? "home" : "out"], ["Goods", waresSaid(p.goods[s]) || "none"]] : []), ...(p.tall ? [["Tower pieces", p.stones[s]], ["Prisoners", p.jail[s].length]] : []), ...(p.mayor ? [["Reeve", p.mayor[s] ? "home" : "out"], ["Cart", p.cart[s] ? "home" : "out"], ["Granary", p.barn[s] ? "home" : "built"], ["Fountain square", p.fount[s] ? "in hand" : "laid"]] : []), ...(p.crown ? [["Crown", p.crown[0]?.[0] === s ? `held, a town of ${p.crown[0][1]}` : "no"], ["Bandit", p.crown[1]?.[0] === s ? `held, a road of ${p.crown[1][1]}` : "no"]] : []), ...(p.city ? [["In the city", p.city.men.filter(([o]) => o === s).length]] : [])];

/** The meadows overlay: off until asked for, and only in a game with meadows. Worked out once a position. */
let tint = false, tinted = null;
const meadowMap = (p) => { if (!tint || !p.rule.meadows || !hintsOn(p)) return null; if (tinted?.p !== p) tinted = { p, map: meadows(p, worth) }; return tinted.map; };
function toggleMeadows(T) { tint = !tint; T.board?.redraw?.(); T.refresh(); }
/** Why the bot played its last move, said once in the log line for that move. */
let said = null;
function* thinkingWhy(p, dice, tier) {
  const m = yield* thinking(p, dice, tier);
  said = { turns: p.turns, seat: p.seat, text: explain(p, m, NAMES) };
  return m;
}
/** Suggest a move: the hard bot's choice for your tile, put together in the panel for you to lay or change. */
// rules shelf: in a game at an older version, that version's frozen bot suggests, or nothing does when it had no suggestions
const hinter = (T) => hintsOn(T.match.position) && hintBot(T.match.game, tile, { choose, explain }, ["choose", "explain"]);
function hint(T) {
  const B = T.ready() && hinter(T);
  if (!B) return;
  const p = T.match.position, m = B.choose(p, chance(seedState(`hint/${T.match.seed}/${T.match.list.length}`)), "hard");
  if (m.step !== undefined) put = m.step;
  else if (m.pick === undefined) put = legal(T).findIndex((x) => JSON.stringify(x) === JSON.stringify(m));
  else if (odd(m)) { pick = m.pick; at = m.at; rot = m.rot; bridge = spanKey(m); put = WYRM + legal(T).filter((x) => x.pick === m.pick && same(x.at, m.at) && x.rot === m.rot && !bare(x) && spanKey(x) === spanKey(m)).findIndex((x) => JSON.stringify(x) === JSON.stringify(m)); }
  else { pick = m.pick; at = m.at; rot = m.rot; bridge = spanKey(m); put = code(m); }
  T.refresh();
  $("do").focus({ preventScroll: true }); // Enter then lays it
  toast(`Suggested. ${B.explain(p, m, NAMES, true)}`);
}
const has = (ev, kind, test = () => true) => ev.some((e) => e.kind === kind && test(e));
/** The first lit place, as the coach's cell. */
const firstPlace = (T) => { const m = legal(T).find((x) => x.pick === pick && bare(x)); return m ? cellCode(m.at[0], m.at[1]) : $("wheres"); };
/** The first game: a short bag, no meadows, one tile at a time, against the gentle bot. */
const LESSON = {
  seed: "lesson 1", options: { style: "custom", seats: 2, choice: 1, meadows: false, seasons: 1, stewards: 6, length: "short", rest: "tile", mix: "ours", gates: true, fields: "ours", head: true, scoring: "modern", river: false, abbey: false }, kinds: ["you", "gentle"],
  steps: [
    { at: firstPlace, or: () => $("wheres"), done: (T, ev) => !!at || has(ev, "lay"), // a place chosen, or a tile laid some other way
      say: () => say("Your tile is in the panel. The lit squares are where it fits: every edge must meet its like, road to road, town to town, field to field. Tap one, or choose it in the Where list.") },
    { at: () => $("spin"), next: true, done: (T, ev) => has(ev, "lay"),
      say: () => say("Tap the same square again, or press Turn it, to try each way it fits. Before you lay it, the panel says what it would score.") },
    { at: () => ($("men").hidden ? $("wheres") : $("men")), done: (T, ev) => has(ev, "lay", (e) => e.put >= 0), next: (T) => !legal(T).some((m) => m.put !== NONE),
      say: "Now send a steward: choose a road or town in the Steward list, then press Lay it. A steward claims the road or town it stands on, if nobody holds it yet." },
    { at: () => $("seats"), next: true,
      say: "Your steward stays until its road or town is finished: a road when both its ends stop, a town when its wall closes. Then it scores, and the steward comes home to be sent again. Whoever moves first starts with 3 points, because the other player lays the last tile." },
    { at: () => $("preview"), next: true, done: (T, ev) => has(ev, "score", (e) => e.when === "now" && e.seats.includes(T.kinds.indexOf("you"))),
      say: "Finish what you hold: a road scores 1 a tile, a town 2 a tile and 2 for each banner. Lay tiles that close your own roads and towns, and watch the preview." },
    { at: () => $("men"), next: true,
      say: "A road or town someone holds is not offered to you. But a tile can join two of them: then whoever has more stewards in it scores it all, and a tie pays both in full." },
    { at: () => $("hint"), next: true,
      say: "If a placement would leave your steward where no tile left can ever finish its feature, the panel warns you before you lay it. Suggest a move shows what the hard bot would do, and why." },
    { at: () => $("round"), next: true,
      say: "The game ends when the last tile is laid; what you hold unfinished then scores 1 a tile. Tiles left are counted at the top, and by kind in the menu. That is the lesson: play on." },
  ],
};

/** Today's board: one countryside a day, the same tiles in the same order for everyone, against the hard bot. */
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const DAILY = "capo-tile-daily";
const keptGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const keptSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* this visit only */ } };
/** The end of today's board: both scores, and your best today, kept in this browser. */
function dailyEnd(T) {
  const p = T.match.position, seed = T.match.seed;
  if (!seed.startsWith("daily ") || !T.kinds.includes("you")) return null;
  const date = seed.slice(6), you = T.kinds.indexOf("you"), mine = p.score[you], bot = p.score[1 - you];
  let best = mine;
  try { const k = JSON.parse(keptGet(DAILY) || "null"); if (k?.date === date) best = Math.max(best, k.best); } catch { /* a fresh record */ }
  keptSet(DAILY, JSON.stringify({ date, best }));
  return `Today's board, ${date}: you ${mine}, the hard bot ${bot}. ${mine > bot ? "You beat it." : mine === bot ? "A tie." : "It won this time."} Your best today: ${best}.`;
}

/** The final scoring, shown one feature at a time: towns, then lanes, then wells and orchards, then meadows last, each added to
 *  the running points, with Skip to the totals. Display only: it replays the score events the rules gave at the end. */
const FINAL_ORDER = { town: 0, lane: 1, well: 2, orchard: 2, meadow: 3, hog: 3, granary: 3, goods: 4, sprite: 5, crown: 6, bandit: 6 };
const FINAL_HEAD = ["Towns", "Roads", "Chapels and orchards", "Fields", "Goods", "The sprite", "The crown and the bandit"];
function finalScoring(T) {
  const p = T.match.position, steps = T.match.events.map((e, i) => [e, i]).filter(([e]) => e.kind === "score" && e.when === "end").sort((a, b) => FINAL_ORDER[a[0].what] - FINAL_ORDER[b[0].what] || a[1] - b[1]).map(([e]) => e);
  if (!steps.length) return null;
  const gain = Array(p.seats).fill(0), running = [];
  for (const e of steps) for (const s of e.seats) gain[s] += e.points;
  let now = p.score.map((v, s) => v - gain[s]);
  const box = el("div", undefined, "stack"), line = el("p"), table = el("table"), cells = [], next = el("button", "Next", "quiet"), skip = el("button", "Skip to the totals", "text"), keys = el("div", undefined, "go minor");
  box.setAttribute("aria-label", "Final scoring");
  line.setAttribute("role", "status"); line.setAttribute("aria-live", "polite");
  next.type = skip.type = "button";
  const heading = el("span", "Final scoring", "head");
  const head = el("tr"); for (const t of ["Player", "Points"]) { const th = el("th", t); th.scope = "col"; head.append(th); }
  table.append(head);
  for (let s = 0; s < p.seats; s++) { const tr = el("tr"), who1 = el("th", NAMES[s]), n = el("td", String(now[s])); who1.scope = "row"; cells.push(n); tr.append(who1, n); table.append(tr); }
  const box2 = el("div", undefined, "ranks"); box2.append(table);
  let at = 0, timer = 0;
  const say1 = (e) => { if (e.what === "sprite") return `The sprite: by a steward of ${who(e.seats)}, who scores ${e.points} more.`; if (e.what === "crown" || e.what === "bandit") return `${FINAL_HEAD[6]}: ${who(e.seats)} ${e.what === "crown" ? "holds the crown" : "holds the bandit"}, ${e.points} for the finished ${e.what === "crown" ? (e.points === 1 ? "town" : "towns") : e.points === 1 ? "road" : "roads"}.`; if (e.what === "goods" || e.what === "hog") return `${FINAL_HEAD[FINAL_ORDER[e.what]]}: ${e.what === "goods" ? `the most ${WARES[e.ware]}` : "a hog"}, ${who(e.seats)} ${e.seats.length > 1 ? "each score" : "scores"} ${e.points}.`; const n = e.cells.length, what = e.what === "meadow" ? (p.rule.scoring === "older" ? "Fields by a town" : "Field") : `${e.done ? "Finished" : "Unfinished"} ${FEATURE[e.what]}`; return `${FINAL_HEAD[FINAL_ORDER[e.what]]}: ${what}${e.what === "meadow" && p.rule.scoring === "older" ? "" : ` of ${n} ${n === 1 ? "tile" : "tiles"}`}, ${who(e.seats)} ${e.seats.length > 1 ? "each score" : "scores"} ${e.points}.`; };
  const draw = () => {
    cells.forEach((c, s) => { c.textContent = String(now[s]); });
    line.textContent = at >= steps.length ? "All counted. These are the final scores." : at === 0 ? `The last tile is laid. ${steps.length} ${steps.length === 1 ? "thing" : "things"} left to count: starting points shown.` : say1(steps[at - 1]);
    next.hidden = skip.hidden = at >= steps.length;
  };
  const step = () => { if (at >= steps.length) { clearInterval(timer); return; } const e = steps[at++]; for (const s of e.seats) now[s] += e.points; if (at >= steps.length) { clearInterval(timer); now = [...p.score]; } draw(); };
  next.onclick = step;
  skip.onclick = () => { clearInterval(timer); at = steps.length; now = [...p.score]; draw(); };
  const quiet = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!quiet) timer = setInterval(() => { if (!box.isConnected) clearInterval(timer); else step(); }, 1600);
  keys.append(next, skip);
  box.append(heading, line, box2, keys);
  draw();
  return box;
}
/** Turn the hints off or on: kept in this browser, and the panel is drawn again. */
function setHints(v) {
  hintsOff = v === "off";
  try { localStorage.setItem(HINTS_KEY, hintsOff ? "off" : "on"); } catch { /* this visit only */ }
  if (TABLE.match && !TABLE.demo) { tinted = null; TABLE.board?.redraw?.(); TABLE.refresh(); }
}
const TABLE = createTable({
  game: tile, ending: dailyEnd, key: "tile", title: "Masonry Melody", won: "The countryside is yours.", outOf: () => false, seats: [2, 3, 4, 5], normal: 2, lengths: [], pace: () => 520,
  unit: "Points", cellsOf: pointsOf, goalOf: (p) => Math.max(1, ...p.score), landOf: (p) => Math.max(20, p.score.reduce((a, v) => a + v, 0)), landText: (c) => String(c),
  choose, thinking: thinkingWhy, hard: true, lesson: LESSON,
  family: "Early: a first playable version. Inspired by the family of tile-laying games, where players lay a landscape one square tile at a time and claim what grows on it. Not affiliated with or endorsed by the makers of any of them: the rules text, names and art are our own.",
  stands: "That move stands: the next tile has been seen.",
  roundText: (p) => (p.over ? null : `${tilesLeft(p)} ${tilesLeft(p) === 1 ? "tile" : "tiles"} left${p.rule.seasons > 1 ? `, season ${p.season} of ${p.rule.seasons}` : ""}`),
  summary: (T) => { const p = T.match.position; return `${p.laid.length} tiles laid${p.gone.length ? `, ${p.gone.length} set aside` : ""}.`; },
  about: {
    classic: "Traditional: the tile-laying game as players know it.\nDraw one tile, lay it so every edge matches, and send a steward to one of its roads, towns, fields or chapels. Finished roads and towns score at once and their stewards come home; fields score at the end. Seven stewards each, and the whole box of tiles.\nYou may add a river, laid first, and a keeper each with the eight orchards of the box, under Expansions.\nOur own tiles, mix, scores and names.",
    custom: "Custom: your own rules.\nChoose how many tiles to choose from, fields, seasons, stewards, the length of the bag, the mix of tiles, gates, how fields and towns score, the head start, the river, our orchards or the eight of the box with keepers, and what an unfinished road or town scores at the end.",
    ours: "Capo: our own variation.\nThree tiles face up to choose from, no fields, four stewards, and a shorter bag played in three seasons: at each season's end what you hold scores half, every steward comes home, and whoever is furthest behind starts the next.",
  },
  switches: [
    { key: "choice", label: "Tiles to choose from", normal: SWITCHES.choice.normal, values: [[1, "One, drawn"], [2, "Two, face up"], [3, "Three, face up"]] },
    { key: "meadows", label: "Fields", normal: SWITCHES.meadows.normal, values: [[true, "On, scored at the end"], [false, "Off"]] },
    { key: "seasons", label: "Seasons", normal: SWITCHES.seasons.normal, values: [[1, "One"], [3, "Three, half scores at each end"]] },
    { key: "stewards", label: "Stewards each", normal: SWITCHES.stewards.normal, values: SWITCHES.stewards.values.map((v) => [v, String(v)]) },
    { key: "length", label: "Bag", normal: SWITCHES.length.normal, values: [["short", "Short"], ["normal", "Normal"], ["long", "Long"], ["full", "The whole box"]] },
    { key: "rest", label: "Unfinished at the end", normal: SWITCHES.rest.normal, values: [["tile", "One a tile"], ["half", "Half"], ["none", "Nothing"]] },
    { key: "mix", label: "Tiles in the box", normal: SWITCHES.mix.normal, values: [["ours", "Our mix"], ["original", "The traditional mix"]] },
    { key: "gates", label: "Roads between town gates", normal: SWITCHES.gates.normal, values: [[true, "Score 2 a tile"], [false, "Score 1 a tile"]] },
    { key: "fields", label: "Fields score", normal: SWITCHES.fields.normal, values: [["ours", "2 a finished town, 1 a chapel"], ["original", "3 a finished town"]] },
    { key: "head", label: "Head start", normal: SWITCHES.head.normal, values: [[true, "On, in a game of one season"], [false, "Off"]] },
    { key: "scoring", label: "Towns and fields", normal: SWITCHES.scoring.normal, values: [["modern", "A town scores 2 a tile"], ["older", "Two-tile town 1 a tile, fields by the town"]] },
    { key: "river", label: "River", normal: SWITCHES.river.normal, values: [[false, "Off"], [true, "On, laid first"]] },
    { key: "abbey", label: "Orchards and keepers", normal: SWITCHES.abbey.normal, values: [[false, "Off"], [true, "On"]] },
    { key: "gardens", label: "Gardens and keepers", normal: SWITCHES.gardens.normal, values: [[false, "Off"], [true, "On, the traditional eight"]] },
    { key: "river2", label: "Forked river", normal: SWITCHES.river2.normal, values: [[false, "Off"], [true, "On, laid first"]] },
    { key: "taverns", label: "Taverns and great halls", normal: SWITCHES.taverns.normal, values: [[false, "Off"], [true, "On, with an elder each"]] },
    { key: "traders", label: "Traders and masons", normal: SWITCHES.traders.normal, values: [[false, "Off"], [true, "On, with a mason and a hog each"]] },
    { key: "wyrm", label: "The lady and the wyrm", normal: SWITCHES.wyrm.normal, values: [[false, "Off"], [true, "On, with the wyrm and the sprite"]] },
    { key: "tower", label: "Towers and prisoners", normal: SWITCHES.tower.normal, values: [[false, "Off"], [true, "On, with tower pieces each"]] },
    { key: "reeve", label: "Reeves and carts", normal: SWITCHES.reeve.normal, values: [[false, "Off"], [true, "On, with a reeve, a cart, a granary and a fountain square each"]] },
    { key: "crown", label: "The crown and the bandit", normal: SWITCHES.crown.normal, values: [[false, "Off"], [true, "On"]] },
    { key: "count", label: "The walled city", normal: SWITCHES.count.normal, values: [[false, "Off"], [true, "On"]] },
    { key: "fair", label: "Causeways, manors and fairs", normal: SWITCHES.fair.normal, values: [[false, "Off"], [true, "On"]] },
    { key: "siege", label: "Besieged towns", normal: SWITCHES.siege.normal, values: [[false, "Off"], [true, "On"]] },
    { key: "hermit", label: "Hermitages", normal: SWITCHES.hermit.normal, values: [[false, "Off"], [true, "On"]] },
    { key: "shade", label: "Shades", normal: SWITCHES.shade.normal, values: [[false, "Off"], [true, "On"]] },
    { key: "flock", label: "Knolls and flocks", normal: SWITCHES.flock.normal, values: [[false, "Off"], [true, "On"]] },
    { key: "tent", label: "Fairs and tumblers", normal: SWITCHES.tent.normal, values: [[false, "Off"], [true, "On"]] },
    { key: "boat", label: "Lake boats", normal: SWITCHES.boat.normal, values: [[false, "Off"], [true, "On"]] },
  ],
  // Traditional's extras, under Expansions on its card: the original's own add-ons (ruling 200); our orchards are Custom's
  expansions: [
    { key: "river", label: "River", note: "Twelve river tiles are laid first, from its source to a pond, each at the river's open end and never bending the same way twice running. Then the usual game goes on round it." },
    { key: "gardens", label: "Keepers", note: "Eight tiles of the box carry an orchard. Each player also has one keeper, sent to a chapel or an orchard instead of a steward, and called home on a later turn, instead of sending a steward, to score what it stands in." },
    { key: "river2", label: "Forked river", note: "Twelve more river tiles, laid first: from a spring to a fork, then along either branch, the two never meeting, each ending in a pond, the pond under the smoking hill last. A field with the herd of pigs scores 1 more for each finished town. With the River too, it is one river." },
    { key: "taverns", label: "Taverns and great halls", note: "Eighteen more tiles. A road with a tavern by its pond scores 2 a tile when finished and nothing if not; a town with a great hall scores 3 a tile and 3 a banner when finished and nothing if not. Each player also has an elder, a big steward that counts as two." },
    { key: "wyrm", label: "The lady and the wyrm", note: "Thirty more tiles. The wyrm waits until the first smoking hill is laid, then lands there; a tile with the wyrm's mark sends it six tiles across the countryside, a step each in turn, and every piece on a tile it enters goes home. A lady in a town lets you send one steward home from that town instead of placing. A stone ring lets you send your steward to any feature nobody holds, anywhere. And the sprite, moved to one of your stewards instead of placing, guards it from the wyrm and pays 1 each turn and 3 when its feature scores." },
    { key: "traders", label: "Traders and masons", note: "Twenty-four more tiles, most with goods in a town: wine, wheat or wool. Whoever lays the tile that finishes a town takes its goods; at the end the most of each good scores 10. Each player also has a mason, which joins one of their roads or towns and brings a second tile whenever that road or town grows, and a hog, which joins one of their fields and adds 1 a finished town if they score it." },
    { key: "tower", label: "Towers and prisoners", note: "Eighteen more tiles, each with a tower footing, and tower pieces for each player. Instead of placing a steward, raise any tower by one, then take one steward in its reach, as many tiles each way as it is tall: yours comes back, another's you hold until they pay you 3 for it or you swap. Or finish a tower with a steward on top." },
    { key: "reeve", label: "Reeves and carts", note: "Twelve more tiles, and for each player a reeve, a cart, a granary and a fountain square. The reeve counts as many stewards as its town has banners. When the cart's feature scores, it may roll on to the next. The granary, on a corner where four fields meet, scores 4 a finished town of its field at the end. The fountain square fills a hole closed on all four sides." },
    { key: "crown", label: "The crown and the bandit", note: "Five more tiles. Whoever finishes the first town takes the crown, and loses it to whoever finishes a town of more tiles; the bandit goes the same way for roads. At the end the crown scores 1 for every finished town on the table, the bandit 1 for every finished road." },
    { key: "count", label: "The walled city", note: "Twelve tiles of a walled city are laid first, in place of the start tile, with four quarters and the provost. When someone else scores with your tile and you do not, one of your stewards may go into a quarter and you may move the provost. Before a finished town, road or chapel scores, stewards in its quarter may join it; at the end, they go out to any feature of their kind, the market's to fields.",
      warn: (s) => (s.on?.river2 ? "Not advised with the forked river: the rulebook warns a river tile may find no place beside the city." : "") },
    { key: "fair", label: "Causeways, manors and fairs", note: "Twelve more tiles, and for each player three causeways and three manors (two each with five players). Once a turn a causeway may carry a road across a field on the tile you lay or one beside it. A finished town of two tiles may become a manor instead of scoring; later it scores the best feature finished beside it. A tile with a fair sends as many tiles as players to market, bought and sold for points, before the next turn." },
    { key: "hermit", label: "Hermitages", note: "Five more tiles, each with a hermitage, which scores as a chapel does. A hermitage may not stand beside two chapels, nor a chapel beside two hermitages. A steward on a hermitage beside a chapel with a steward (or the other way round) challenges it: the first finished scores 9, and the other's steward goes home with nothing. Both finished at once: both score." },
    { key: "shade", label: "Shades", note: "Each player has a shade, a see-through steward that counts as one. After your tile and its piece, the shade may go to another free feature of the same tile; it is always the last piece of a turn." },
    { key: "tent", label: "Fairs and tumblers", note: "Twenty more tiles: a pavilion whose act pays every piece round it, greens where tumblers stack three high, and a showman for each player." },
    { key: "flock", label: "Knolls and flocks", note: "Eighteen more tiles: knolls that break ties, vines that feed chapels, and a herder for each player, whose flock grows until it is brought home or the wolf comes." },
    { key: "boat", label: "Lake boats", note: "Eight more tiles, each with a lake its roads end at. A boat joins two of a lake's roads into one; whoever lays a road on to a boat may move that boat." },
    { key: "siege", label: "Besieged towns", note: "Four more town tiles, each with a siege. A town with a siege in it scores 1 a tile and banner when finished (2 with a great hall) and nothing if not, but counts twice for a field. At the end of your turn, if a chapel stands on one of the eight cells round a siege tile, you may take one of your pieces home from that town while it is unfinished." },
  ],
  expansionsFor: (style) => style === "classic",
  choices: [
    { key: "hints", label: "Hints", normal: "on", local: true, only: ["classic"], values: [["on", "On"], ["off", "Off: no Suggest, trap warning or field plates"]], get: () => (hintsOff ? "off" : "on"), set: (v) => setHints(v) },
  ],
  settings: [
    { label: "Hints in Traditional", values: [["on", "On"], ["off", "Off"]], get: () => (hintsOff ? "off" : "on"), set: (v) => setHints(v), note: "Off hides Suggest a move, the trap warning and the field plates in Traditional games." },
  ],
  stats: STATS,
  figures: (T, s) => STATS(T.match.position, s).slice(1),
  line(e, p) {
    if (e.kind === "lay") {
      const why = said && said.seat === e.seat && said.turns === p.turns - 1 ? ` ${said.text}` : "";
      if (why) said = null;
      return `${NAMES[e.seat]} lays ${kindName(e.tile).toLowerCase()} at ${placeName(e.at)}${e.shepherd ? ", sending the herder to a field" : ""}${e.put >= 0 ? `${e.mayor ? `, with the reeve in the ${FEATURE[e.what]}` : e.cart ? `, with the cart on the ${FEATURE[e.what]}` : e.mason ? `, with the mason on the ${FEATURE[e.what]}` : e.hog ? `, with the hog in the ${FEATURE[e.what]}` : e.elder ? `, with the elder on the ${FEATURE[e.what]}` : e.keeper ? `, with the keeper on the ${FEATURE[e.what]}` : `, with a steward on the ${FEATURE[e.what]}`}` : ""}${e.far ? ` through the stone ring, at ${placeName(e.far)}` : ""}${e.back ? `${e.put >= 0 ? " and" : ","} calling the keeper home` : ""}${e.top ? `, with a ${e.elder ? "elder" : "steward"} on top of the tower at ${placeName(e.top)}` : ""}${e.barn ? ", building a granary on a corner" : ""}.${why}`;
    }
    if (e.kind === "score" && e.what === "sprite") return `${who(e.seats)} ${e.points === 1 ? "scores 1 for the sprite by a steward" : `scores ${e.points} more: the sprite stood by the steward`}.`;
    if (e.kind === "aside") return `${kindName(e.tile)} carries the wyrm's mark, and no smoking hill is laid yet: it is set aside.`;
    if (e.kind === "wyrm") return `The wyrm lands on the smoking hill at ${placeName(e.at)}.`;
    if (e.kind === "unaside") return `The ${e.n === 1 ? "tile" : `${e.n} tiles`} set aside for the wyrm go back in the bag.`;
    if (e.kind === "hunt") return `${NAMES[e.seat]} lays the wyrm's mark: the wyrm hunts, a step each in turn, starting with ${NAMES[e.seat]}.`;
    if (e.kind === "step") return `${NAMES[e.seat]} moves the wyrm to ${placeName(e.at)}${e.eaten.length ? `: ${e.eaten.map(([o, aide]) => `${NAMES[o]}'s ${aide === 1 ? "mason" : aide === 2 ? "hog" : "steward"}`).join(", ")} ${e.eaten.length > 1 ? "go" : "goes"} home` : ""}.`;
    if (e.kind === "rest") return `The wyrm rests at ${placeName(e.at)}.`;
    if (e.kind === "tower") return `${NAMES[e.seat]} raises the tower at ${placeName(e.at)} to ${e.h}.`;
    if (e.kind === "capture") return `${NAMES[e.seat]}'s tower takes ${e.of === e.seat ? "its own" : `${NAMES[e.of]}'s`} ${PIECE[e.piece]}${e.top ? " off the top of a tower" : ""} at ${placeName(e.at)}${e.of === e.seat ? ", back to its supply" : ", and holds it"}${e.strays ? "; what it brought goes home too" : ""}.`;
    if (e.kind === "roll") return e.to ? `${NAMES[e.seat]}'s cart rolls on to the ${FEATURE[e.what]} at ${placeName(e.to)}.` : `${NAMES[e.seat]}'s cart comes home.`;
    if (e.kind === "crown") return `${NAMES[e.seat]} finished ${e.what === "town" ? "a town" : "a road"} of ${e.size} tiles, the biggest yet, and takes the ${e.what === "town" ? "crown" : "bandit"}.`;
    if (e.kind === "score" && (e.what === "crown" || e.what === "bandit")) return `${who(e.seats)} ${e.seats.length > 1 ? "each score" : "scores"} ${e.points} for the ${e.what}: 1 for every finished ${e.what === "crown" ? "town" : "road"}.`;
    if (e.kind === "join") return e.n ? `${NAMES[e.seat]} sends ${e.n} steward${e.n > 1 ? "s" : ""} from the city to the ${FEATURE[e.what]} at ${placeName(e.at)}.` : `${NAMES[e.seat]} sends no one from the city.`;
    if (e.kind === "enter") return `${NAMES[e.seat]} sends a steward into the city's ${QUARTER[QUARTERS.indexOf(e.what)]}; the provost is in the ${QUARTER[QUARTERS.indexOf(e.count)]}.`;
    if (e.kind === "land") return `${NAMES[e.seat]} sends a steward from the city to the ${FEATURE[e.what]} at ${placeName(e.at)}.`;
    if (e.kind === "keep") return `${NAMES[e.seat]} keeps the fountain square.`;
    if (e.kind === "score" && e.what === "granary") return `${who(e.seats)} ${e.seats.length > 1 ? "each score" : "scores"} ${e.points} for a granary at the end.`;
    if (e.kind === "spare") return `${NAMES[e.seat]}'s tower at ${placeName(e.at)} takes no one.`;
    if (e.kind === "swap") return `${NAMES[e.seats[0]]} and ${NAMES[e.seats[1]]} each held one of the other's pieces: they give them back.`;
    if (e.kind === "ransom") return `${NAMES[e.seat]} pays ${NAMES[e.to]} ${e.points} to have its ${PIECE[e.piece]} back.`;
    if (e.kind === "oust") return `The lady sends ${NAMES[e.of]}'s steward home from the town at ${placeName(e.at)}${e.strays ? ", and what it brought with it" : ""}.`;
    if (e.kind === "sprite") return `${NAMES[e.seat]} moves the sprite to a steward at ${placeName(e.at)}.`;
    if (e.kind === "score" && e.what === "goods") return `${who(e.seats)} ${e.seats.length > 1 ? "each score" : "scores"} ${e.points} for the most ${WARES[e.ware]}.`;
    if (e.kind === "score" && e.what === "hog") return `${who(e.seats)} ${e.seats.length > 1 ? "each score" : "scores"} ${e.points} more for a hog in the field.`;
    if (e.kind === "goods") return `${NAMES[e.seat]} finished the town and takes its goods: ${waresSaid(e.wares)}.`;
    if (e.kind === "again") return `${NAMES[e.seat]}'s mason's road or town grew: ${NAMES[e.seat]} lays one more tile.`;
    if (e.kind === "flock") return `${e.n} sheep ${e.n === 1 ? "joins" : "join"} ${NAMES[e.seat]}'s flock.`;
    if (e.kind === "wolf") return `The wolf! ${who(e.seats)} ${e.seats.length > 1 ? "lose their herders" : "loses the herder"}${e.sheep ? ` and ${e.sheep} sheep` : ""}.`;
    if (e.kind === "act") return `The act at the pavilion at ${placeName(e.at)} plays: ${e.n} for every piece round it.`;
    if (e.kind === "tent") return `The pavilion moves to ${placeName(e.at)}, over a new act.`;
    if (e.kind === "score" && (e.what === "act" || e.what === "tumblers" || e.what === "showman")) return `${who(e.seats)} ${e.seats.length > 1 ? "each score" : "scores"} ${e.points} ${e.what === "act" ? "from the act" : e.what === "tumblers" ? "for tumblers" : "for the showman by the fair"}.`;
    if (e.kind === "under") return `The knoll at ${placeName(e.at)} buries a tile from the bag.`;
    if (e.kind === "score" && e.what === "flock") return `${who(e.seats)} ${e.seats.length > 1 ? "each score" : "scores"} ${e.points} for a flock brought home.`;
    if (e.kind === "score") return `${who(e.seats)} ${e.seats.length > 1 ? "each score" : "scores"} ${e.points} for ${e.what === "meadow" ? "a" : e.done ? "a finished" : "an unfinished"} ${FEATURE[e.what]}${e.when === "season" ? " at the season's end" : e.when === "end" ? " at the end" : ""}.`;
    if (e.kind === "causeway") return `${NAMES[e.seat]} builds a causeway on the tile at ${placeName(e.at)}.`;
    if (e.kind === "manor") return `${NAMES[e.seat]} makes the small town at ${e.cells.map(placeName).join(" and ")} a manor: it scores nothing now.`;
    if (e.kind === "flee") return `${NAMES[e.seat]} takes ${["a steward", "the elder", "the keeper", "the reeve", "the cart", "the shade"][e.piece]} out of the town under siege at ${placeName(e.cells[0])}.`;
    if (e.kind === "duel") return `${e.seats.map((s) => NAMES[s]).join(" and ")} lose${e.seats.length > 1 ? "" : "s"} the challenge at ${placeName(e.cells[0])}: the steward goes home with nothing.`;
    if (e.kind === "shade") return `${NAMES[e.seat]} sends its shade to the ${FEATURE[e.what]} at ${placeName(e.at)}.`;
    if (e.kind === "noshade") return `${NAMES[e.seat]} keeps its shade at home.`;
    if (e.kind === "boat") return `${NAMES[e.seat]} puts a boat on the lake at ${placeName(e.at)}.`;
    if (e.kind === "row") return `${NAMES[e.seat]} moves the boat on the lake at ${placeName(e.at)}.`;
    if (e.kind === "stay") return `${NAMES[e.seat]} leaves its pieces in the town under siege.`;
    if (e.kind === "nomanor") return `${NAMES[e.seat]} lets the small town score.`;
    if (e.kind === "score" && e.what === "manor") return `${who(e.seats)} scores ${e.points} for the manor at ${e.cells.map(placeName).join(" and ")}: the best feature finished beside it.`;
    if (e.kind === "sale") return `${NAMES[e.seat]} laid a fair: ${e.tiles.length} tiles go to market before the next turn.`;
    if (e.kind === "bid") return e.raise ? (e.points ? `${NAMES[e.seat]} raises to ${e.points}.` : `${NAMES[e.seat]} passes.`) : `${NAMES[e.seat]} chooses ${kindName(e.tile).toLowerCase()} and bids ${e.points}.`;
    if (e.kind === "bought") return e.to === null ? `${NAMES[e.seat]} takes ${kindName(e.tile).toLowerCase()}${e.points ? ` for ${e.points}` : ", the last, for nothing"}.` : `${NAMES[e.seat]} buys ${kindName(e.tile).toLowerCase()} from ${NAMES[e.to]} for ${e.points}.`;
    if (e.kind === "discard") return `${kindName(e.tile)} fits nowhere and is set aside.`;
    if (e.kind === "season") return `Season ${e.n} ends: what is claimed scores half, and every steward comes home. ${NAMES[e.next]}, furthest behind, starts the next season.`;
    if (e.kind === "end") return `The last tile is laid. ${p.seats > 1 ? "Final scores." : ""}`.trim();
    return "";
  },
  order: (events) => events.flatMap((e) => (e.kind === "lay" ? [e.at] : [])),
  board(T, stage) {
    return tileBoard(T, stage, { state: () => T.match.position, tap: (x, y) => tap(T, x, y), meadows: () => meadowMap(T.match.position) }); // tile hook
  },
  panel(T) {
    if (T.match.position.hunt) return huntPanel(T, legal(T));
    if (T.match.position.grab) return grabPanel(T, legal(T));
    if (T.match.position.ward) return wardPanel(T, legal(T));
    if (T.match.position.roll) return rollPanel(T, legal(T));
    if (T.match.position.hold) return holdPanel(T, legal(T));
    if (T.match.position.raft) return boatPanel(T, legal(T));
    if (T.match.position.drove) return flockPanel(T, legal(T));
    if (T.match.position.wisp) return shadePanel(T, legal(T));
    if (T.match.position.flee) return fleePanel(T, legal(T));
    if (T.match.position.sale && T.match.position.sale.step !== "lay") return salePanel(T, legal(T));
    const p = T.match.position, all = legal(T), s = p.seat, square = all.some((m) => m.pick === NONE);
    if (pick === NONE ? !square : !p.row[pick] || p.row.indexOf(p.row[pick]) !== pick) pick = p.row.length ? 0 : NONE;
    const k = kindOf(p, pick), mine = all.filter((m) => m.pick === pick), places = [];
    for (const m of mine) if (bare(m) && !places.some((c) => same(c, m.at))) places.push(m.at);
    if (at && !places.some((c) => same(c, at))) at = null;
    const ab = keeps(p.rule), eld = elders(p.rule), tr = traders(p.rule), rv = reeves(p.rule), word = ["steward", ...(ab ? ["keeper"] : []), ...(eld ? ["elder"] : []), ...(tr ? ["mason", "hog"] : []), ...(rv ? ["reeve", "cart"] : [])], ways = at ? mine.filter((m) => bare(m) && same(m.at, at)).map((m) => m.rot) : ROTS[k];
    if (!ways.includes(rot)) rot = ways[0];
    // the causeways on offer here, turned this way: none, or one on this tile or a neighbour
    const spansHere = at ? [...new Set(mine.filter((m) => same(m.at, at) && m.rot === rot && bare(m)).map(spanKey))] : [];
    if (!spansHere.includes(bridge)) { put = NONE; bridge = spansHere.includes("") ? "" : spansHere[0] ?? ""; }
    const sp = bridge ? bridge.split(",").map(Number) : null, kk = sp && sp[0] === p.laid.length ? SPANS[k][(sp[1] + rot) % 2] : k;
    // the pieces on offer here, turned this way: a steward on a feature, the keeper on a well or orchard, or the keeper called home
    const posts = at ? mine.filter((m) => same(m.at, at) && m.rot === rot && !bare(m) && spanKey(m) === bridge) : [];
    if (put !== NONE && (put >= WYRM ? !posts[put - WYRM] || !odd(posts[put - WYRM]) : !posts.some((m) => !odd(m) && code(m) === put))) put = NONE;
    const wy = wyrms(p.rule), pc = put >= WYRM ? { put: NONE } : decode(put), move = !at ? null : put >= WYRM ? posts[put - WYRM] : { pick, at, rot, put: pc.put, ...(ab ? { keeper: pc.keeper, back: pc.back } : {}), ...(eld ? { elder: pc.elder } : {}), ...(tr ? { mason: pc.mason, hog: pc.hog } : {}), ...(wy ? { far: NONE, sprite: null, oust: null } : {}), ...(p.tall ? { tower: NONE, top: NONE } : {}), ...(rv ? { mayor: false, cart: false, barn: NONE } : {}), ...(p.spans ? { span: sp } : {}) };
    $("status").textContent = skinned(`${T.solo() ? "Your turn" : `${NAMES[s]}'s turn`}: ${at ? `turn it, choose a ${word.join(" or ")}, then lay it.` : p.coda ? "the last tile is laid: lay your fountain square in a hole, or keep it." : "choose a lit place on the board or in the list."}`);
    // the tile in hand, turned as it would be laid, and the counts that matter
    const pic = el("canvas"), dl = el("dl");
    pic.width = pic.height = 152; pic.setAttribute("role", "img"); pic.setAttribute("aria-label", `${kindName(k)}, turned ${rot} ${rot === 1 ? "time" : "times"}`);
    tilePicture(pic, kk, rot);
    for (const [a, b] of [["Tile", kindName(kk)], ["Stewards", `${p.home[s]} at home`], ...(p.spans ? [["Causeways", `${p.spans[s]} left${p.spanned ? ", one built this turn" : ""}`], ["Manors", `${p.manor[s]} left`]] : []), ...(p.tall ? [["Tower pieces", `${p.stones[s]} left`], ["Prisoners", p.jail[s].length ? p.jail[s].map(([o, q]) => `${NAMES[o]}'s ${PIECE[q]}`).join(", ") : "none"]] : []), ...(ab ? [["Keeper", p.keeper[s] ? "at home" : "out on the board"]] : []), ...(eld ? [["Elder", p.elder[s] ? "at home" : "out on the board"]] : []), ...(tr ? [["Mason", p.mason[s] ? "at home" : "out on the board"], ["Hog", p.hog[s] ? "at home" : "out on the board"], ["Goods", waresSaid(p.goods[s]) || "none yet"]] : []), ...(rv ? [["Reeve", p.mayor[s] ? "at home" : "out on the board"], ["Cart", p.cart[s] ? "at home" : "out on the board"], ["Granary", p.barn[s] ? "at home" : "built"]] : []), ["Points", String(pointsOf(p, s))]]) dl.append(el("dt", a), el("dd", b));
    // towers: buy back a prisoner, once a turn, before or after laying
    const pay = all.filter((m) => m.ransom !== undefined).map((m) => { const b = el("button", `Pay ${NAMES[m.ransom]} ${RANSOM} for your ${PIECE[m.piece]}`); b.type = "button"; b.onclick = () => { if (T.ready()) T.play(m); }; return b; });
    // the last squares: keep it instead
    const keep = all.filter((m) => m.skip).map((m) => { const b = el("button", "Keep the fountain square"); b.type = "button"; b.onclick = () => { if (T.ready()) T.play(m); }; return b; });
    // causeways: a choice of where to build one with this placement, or none
    const ways2 = spansHere.length > 1 || bridge ? spansHere.map((v) => { const [t, ax] = v ? v.split(",").map(Number) : [], b = el("button", !v ? "No causeway" : t === p.laid.length ? `Causeway on this tile, ${ax % 2 ? "east to west" : "north to south"}` : `Causeway on the tile at ${placeName(p.laid[t])}, ${ax % 2 ? "east to west" : "north to south"}`); b.type = "button"; b.setAttribute("aria-pressed", String(v === bridge)); b.onclick = () => { bridge = v; put = NONE; T.refresh(); }; return b; }) : [];
    $("info").replaceChildren(pic, dl, ...pay, ...keep, ...ways2);
    $("tiles").hidden = p.rule.choice < 2 && !square;
    radio($("tiles"), [...p.row.flatMap((kk, i) => (p.row.indexOf(kk) === i ? [{ value: i, label: kindName(kk) }] : [])), ...(square ? [{ value: NONE, label: kindName(FOUNT), note: "instead of the tile drawn" }] : [])], pick, (v) => { pick = v; at = null; put = NONE; rot = 0; T.refresh(); });
    $("wheres").hidden = $("where-cap").hidden = false;
    radio($("wheres"), places.map((c) => ({ value: c.join(), label: placeName(c), note: (() => { const n = mine.filter((m) => bare(m) && same(m.at, c)).length; return `${n} ${n === 1 ? "way" : "ways"}`; })() })), at ? at.join() : null, (v) => { at = v.split(",").map(Number); put = NONE; T.refresh(); });
    const none = { value: NONE, label: word.length > 1 ? "No piece" : "No steward", note: p.home[s] ? `${p.home[s]} at home` : "none at home" };
    $("men-cap").textContent = skinned(cap(word.join(" or "))); // the heading over the list, in the same words as the list
    radio($("men"), [none, ...posts.map((m, i) => (odd(m) ? oddChoice(p, m, i) : m.back
      ? { value: BACK, label: "Call the keeper home", note: "it scores what it stands in now" }
      : { value: code(m), label: `${m.mason ? "Mason on the " : m.hog ? "Hog in the " : m.elder ? "Elder on the " : m.keeper ? "Keeper on the " : ""}${m.keeper || m.elder || m.mason || m.hog ? FEATURE[KINDS[kk].feats[m.put].kind] : cap(FEATURE[KINDS[kk].feats[m.put].kind])}, ${sideOf(kk, rot, m.put)}`, note: featureNote(sp && sp[0] < p.laid.length ? { ...p, laid: p.laid.map((c, i) => (i === sp[0] ? [c[0], c[1], SPANS[c[2]][(sp[1] + c[3]) % 2], c[3]] : c)) } : p, at[0], at[1], kk, rot, m.put) }))], put, (v) => { put = v; T.refresh(); });
    $("men").hidden = $("men-cap").hidden = !at;
    $("preview").replaceChildren(...(move ? [previewOf(T, p, move).text] : []));
    // the trap warning: a steward this placement would leave where no tile left can finish its feature
    const trapped = move && hintsOn(p) ? traps(tile, p, move) : [];
    $("trap").hidden = !trapped.length;
    if (trapped.length) {
      const f = trapped.find((x) => x.fresh) || trapped[0], until = p.rule.seasons > 1 ? "until the season ends" : "to the end";
      $("trap").textContent = skinned(`Careful: once this is laid, no tile left can finish ${f.fresh ? `the ${FEATURE[f.kind]} this steward joins, so it` : `your ${FEATURE[f.kind]} of ${f.tiles} ${f.tiles === 1 ? "tile" : "tiles"}, so your steward there`} would stay ${until}.`);
    }
    $("meadows").hidden = !p.rule.meadows || !hintsOn(p);
    $("meadows").textContent = skinned(tint ? "Hide fields" : "Show fields");
    $("meadows").setAttribute("aria-pressed", String(tint));
    $("meadows").onclick = () => toggleMeadows(T);
    $("hint").hidden = !hinter(T);
    $("hint").onclick = () => hint(T);
    $("spin").disabled = ways.length < 2;
    $("spin").onclick = () => spin(T);
    $("do").disabled = !move;
    $("do").textContent = skinned(move ? `Lay it${put >= WYRM ? (move.shepherd >= 0 ? ", with the herder" : move.tumbler >= 0 ? ", with a tumbler" : move.cheer >= 0 ? ", bringing a stack down" : move.show ? ", with the showman" : move.sprite ? ", moving the sprite" : move.oust ? ", with the lady" : move.tower >= 0 ? ", raising a tower" : move.top >= 0 ? ", topping a tower" : move.barn >= 0 ? ", building a granary" : move.far >= 0 ? ", through the stone ring" : move.mayor ? ", with the reeve" : ", with the cart") : pc.back ? ", calling the keeper home" : pc.mason ? ", with the mason" : pc.hog ? ", with the hog" : pc.elder ? ", with the elder" : pc.keeper ? ", with the keeper" : put !== NONE ? ", with a steward" : ""}` : "Choose a place");
    $("do").onclick = () => { if (move && T.ready()) T.play(move); };
    // p76: hand, the tile in hand for the see-through preview on a lit place: turned as chosen if it fits there that way, else its first way
    const rotAt = (x, y) => { const w = mine.filter((m) => bare(m) && same(m.at, [x, y])).map((m) => m.rot); return w.includes(rot) ? rot : w.length ? w[0] : -1; };
    T.board.light(places, { ghost: at ? { x: at[0], y: at[1], k: kk, r: rot, put: pc.put, keeper: pc.keeper, elder: pc.elder, mason: pc.mason, hog: pc.hog, seat: s } : null, hand: { k, seat: s, rot: rotAt } });
  },
  changed: () => { at = null; put = NONE; pick = 0; bridge = ""; },
  listing: (T) => { const p = T.match.position; return { head: ["Place", "Tile", "Stewards"], rows: p.laid.map(([x, y, k], t) => [placeName([x, y]), kindName(k), p.men.filter((m) => m[0] === t).map((m) => `${NAMES[m[2]]}${m[6] === 1 ? "'s reeve" : m[6] === 2 ? "'s cart" : m[5] === 1 ? "'s mason" : m[5] === 2 ? "'s hog" : m[4] ? "'s elder" : m[3] ? "'s keeper" : ""} on the ${FEATURE[KINDS[k].feats[m[1]].kind]}`).join(", ")]) }; },
  more: { label: "Tiles left by kind", body(T) {
    const p = T.match.position, left = new Map(), box = el("div", undefined, "ranks"), t = el("table");
    for (const k of [...p.bag, ...p.row]) left.set(k, (left.get(k) || 0) + 1);
    const row = (cells, tag) => { const r = el("tr"); r.append(...cells.map((c) => el(tag, String(c)))); return r; };
    t.append(row(["Tile", "Left"], "th"), ...[...left].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([k, n]) => row([kindName(k), n], "td")));
    box.append(t);
    return box;
  } },
  keys(T, k, e) {
    if (k === "r") spin(T);
    else if (k === "m" && T.match.position.rule.meadows && hintsOn(T.match.position)) toggleMeadows(T);
    else if (k === "h" && !$("hint").hidden) hint(T);
    else if (k === "enter" && !(document.activeElement instanceof HTMLButtonElement && document.activeElement.id !== "do")) { e.preventDefault(); $("do").click(); }
  },
  rules: (classic, p) => {
    // in the menu there is no game: Traditional's own rule set, else the normal switches
    const r = p?.rule || (classic ? tile.setup({ style: "classic", seats: 2 }, chance(seedState("rules sheet"))).rule : Object.fromEntries(Object.entries(SWITCHES).map(([k, o]) => [k, o.normal])));
    const hints = !p || hintsOn(p), orig = r.fields === "original", older = r.scoring === "older";
    return [
    "Early: this is a first playable version. Where the device can draw it, the countryside stands on a table in 3D; the flat board is in Settings.",
    say(`Each turn, ${r.choice > 1 ? `choose one of ${r.choice} tiles face up` : "take the tile drawn"} and lay it beside the countryside so that every edge matches the edge it meets: road to road, town to town, field to field${r.river || r.river2 ? ", river to river" : ""}. Lit places on the board show where it fits; tap one, tap it again to turn the tile, or use the list.`),
    `Then you may send one of your stewards (${r.stewards} each) to a road, town${r.meadows ? ", field" : ""} or chapel on the tile you laid, if nobody has one in it yet. Joining tiles later can bring two players into one feature.`,
    `A road is finished when both its ends stop, at a junction, a chapel${r.gates === false ? "" : ", a town's gate"} or by meeting itself. It scores 1 a tile${r.gates === false ? "" : ", or 2 a tile when it runs between two different towns' gates"}.`,
    older ? "A town is finished when its wall is closed. It scores 2 a tile and 2 for each banner (the blue flag); a town of only two tiles scores 1 a tile." : "A town is finished when its wall is closed. It scores 2 a tile and 2 for each banner (the blue flag).",
    "A chapel scores 1 for itself and 1 for each of the 8 tiles round it; with all 8 laid, it scores 9 at once.",
    ...(r.taverns ? ["Taverns and great halls: a road with a tavern by its pond scores 2 a tile when finished, and nothing at the end if unfinished. A town with a great hall scores 3 a tile and 3 for each banner when finished, and nothing at the end if unfinished. One tavern or great hall is enough; more add nothing. The field ringed by four town edges touches all four towns.", "Each player also has one elder, a big steward. Send it instead of a steward, to any feature a steward could take; in deciding who has most stewards it counts as two, and it scores like any steward. It comes home as a steward does."] : []),
    ...(r.wyrm ? ["The lady and the wyrm: thirty more tiles. The wyrm's tiles are set aside until the first smoking hill is laid; then the wyrm lands on that hill and the tiles set aside go back in the bag. Nobody may place a piece on a smoking hill as it is laid, nor ever on the wyrm's tile.",
      "When a tile with the wyrm's mark is laid, before anything scores, the wyrm hunts: six steps, one tile each, north, east, south or west, never back onto a tile it has crossed this hunt nor onto the sprite's tile. The layer moves it first, then each player in turn. Every piece on a tile it enters goes home. It stops early if it has nowhere to go.",
      "A town with a lady: instead of placing a piece, the layer may send home any one steward in a town the lady's town joins. A stone ring: the layer may send a piece to any road, town, chapel or field on any tile laid that nobody holds yet, instead of on the tile laid.",
      "The sprite: instead of placing, move it beside one of your stewards; the wyrm never enters its tile. At the start of your turn, if the sprite stands by your steward, score 1; when that steward's feature scores, its player scores 3 more, and the sprite stays where it was."] : []),
    ...(r.tower ? [`Towers and prisoners: eighteen more tiles carry a tower footing, and each player has tower pieces (${STONES.slice(2).map((n, i) => `${n} with ${i + 2} players`).join(", ")}). Instead of placing a piece, put a tower piece on any footing or tower anywhere that has no steward on top, the new tile's own footing too. The tower reaches as many tiles as it is tall in each of the four directions, over gaps: take one steward, elder or keeper in its reach, or one on top of a tower there (masons and hogs never). Yours comes back to you; another's you hold as a prisoner. Two players who each hold one of the other's give them back at once.`,
      `Once a turn, before or after laying, you may pay ${RANSOM} points to the player who holds one of your pieces to have it back. Instead of placing a piece, you may also put a steward or elder on top of a tower at least one tall: nobody may raise it again, and it stays there to the end. The wyrm sends a steward on top of a tower home.`] : []),
    ...(r.reeve ? ["Reeves and carts: twelve more tiles, and each player has a reeve, a cart, a granary and a fountain square. Each goes out instead of a steward, by the same rules unless said here. The reeve goes only to a town, and counts as many stewards as the town has banners; with none it scores nothing, but still holds the town. The cart counts as one steward, never in a field.",
      "When a cart's road, town or chapel scores during the game, its owner may move it to a feature joined to that one, unfinished and with no one in it, or take it home: whoever laid the tile first, then the others in turn. Joined means: a road and the town at its gate, a road and the chapel it ends at, the roads of one crossing, a chapel and its roads, and the fountain square and everything round it.",
      `The granary goes, instead of a steward, on a corner of the tile you laid where four tiles meet and all four corners are field, never in a field that already has one. The stewards in that field score at once, as at the end, and come home; no steward may enter it again, and any field later joined to it scores 1 a finished town for its stewards, who come home. At the end each granary scores ${GRANARY} for each finished town of its field.`,
      "The fountain square is laid instead of drawing a tile, only into a hole with a tile on all four sides; the edges round it count as closed, and it is a chapel. After the last tile, each player still holding theirs may lay it, starting with the next player."] : []),
    ...(r.fair ? ["Causeways, manors and fairs: twelve more tiles, and each player has " + (!p ? "three causeways and three manors (two each with five players)" : p.seats === 5 ? "two causeways and two manors" : "three causeways and three manors") + ".",
      "A causeway carries a road straight across a tile from field edge to field edge, over whatever lies between. Once a turn, as you lay your tile, you may build one on it or on a tile beside it, as long as the new tile then fits; it makes a tile fit that would not. A tile that fits nowhere even with a causeway is set aside.",
      "A manor: when your tile finishes a town of just two tiles, one town edge on each, held only by your stewards, you may make it a manor instead of scoring it. One steward stays in it and the rest come home. From your next turn on, whenever a road, town or chapel is finished on the manor's two tiles or the two beside each along its length, the manor scores what the most valuable of them scored, once, and its steward comes home; a manor in reach of one that scores this way scores the same. A manor not scored by the end scores nothing; in a field it counts as a finished town and one more.",
      "A fair: when you lay a tile with a fair, after your turn as many tiles as players are drawn for the market. From your left, each player still without a tile chooses one of them and bids, maybe nothing; each other player without one may raise once, or pass. Then the chooser buys it, paying the highest bidder, or sells it to them for that bid. With no raise, the chooser pays its bid to no one. The last player takes the last tile free. Points may fall below nothing. Then, from your left, each lays the tile they have, as a turn of its own, and play goes on from your left. A fair laid at the market starts no new one."] : []),
    ...(r.hermit ? ["Hermitages: five more tiles, each with a hermitage. It is laid and scored as a chapel is: 9 when the eight cells round it are full, and at the end 1 for it and 1 for each tile round it. No hermitage may stand beside two chapels (fountain squares count as chapels here), nor a chapel beside two hermitages, diagonals included.",
      "Challenges: a steward on a hermitage beside a chapel that has a steward, or on a chapel beside such a hermitage, whoever's they are, challenges it. Whichever is finished first scores as usual, and the steward on the other goes home with nothing. If one tile finishes both, both score; at the end of the game an unfinished pair both score as unfinished chapels do."] : []),
    ...(r.flock ? ["Knolls and flocks: eighteen more tiles. Eight stand on a knoll, eight carry vines, and two hold a chapel.",
      "Herders: each player has one herder. Instead of a steward you may put it on a field of the tile you lay, if no herder is in that field yet; it draws a token from the flock bag at once. A sheep (worth 1 to 4) stays beside it; the wolf sends it home.",
      "Growing the flock: when the tile you lay adds to your herder's field, choose. Draw again, and if it is the wolf every herder in that field goes home and all their sheep go back in the bag. Or bring the flock home: each player with a herder in the field scores all the sheep there, and the herders and sheep go back. A field closed in on every side scores its flocks at once. Sheep still out at the end score nothing.",
      "Knolls: a tile on a knoll buries the next tile of the bag unseen. When players tie for most stewards in a road, town or field, those of them with a steward on a knoll tile of it score, and the others tied with them do not.",
      "Vines: a finished chapel scores 3 more for each tile with vines among the eight around it."] : []),
    ...(r.tent ? ["Fairs and tumblers: twenty more tiles. Twelve hold a pavilion and eight a tumblers' green; the roads on them end there.",
      "The pavilion: the first pavilion tile laid takes the pavilion over a hidden act worth 1 to 7. Each later one, once what it finished has scored, plays the act: every steward of any player on the pavilion's tile and the eight around it scores the act's points. The pavilion then moves to the new tile over a new act. It plays once more before the final scoring.",
      "Tumblers: instead of a steward on a feature, you may put one as a tumbler on a green of the tile you lay or of a tile around it, up to three on each green. In a later turn you may lay your tile with no piece at all and bring a stack of three down: each tumbler scores 5 for its player and comes home. At the end every tumbler scores 5.",
      "The showman: each player has one, put on a feature instead of a steward and counted as one. When its feature scores it earns 2 more for each pavilion or green on its tile and the eight around it, most stewards or not."] : []),
    ...(r.boat ? ["Lake boats: eight more tiles, each with a small lake in the middle that three or four roads end at. When you lay one, after your piece (a steward may go on any one of its roads), you put a boat on the lake joining two of its roads into one road; any other road there ends at the lake.",
      "Moving boats: when the tile you lay carries on a road that runs to a boat (one of the two roads it joins), you may move that boat to join any two roads of its lake. Only the first boat along each road out of your tile may move, each boat once a turn, and a lake laid this turn gets its boat first. Then whatever is finished scores."] : []),
    ...(r.shade ? ["Shades: each player also has a shade, a see-through steward. It counts as a steward in every way. After you lay your tile and place your piece (or none), you may send your shade to another free feature of the same tile, or through that tile's stone ring if your first piece did not go through it. The shade is always the last piece of your turn, so no mason or hog may follow it on that turn. If the lady sent a steward home, the shade stays home that turn. It comes home as a steward does."] : []),
    ...(r.siege ? ["Besieged towns: four more town tiles, each with a siege on its town. A town with a siege anywhere in it scores 1 a tile and banner when finished, 2 with a great hall, and nothing if unfinished at the end. A field counts each finished town under siege twice.",
      "Getting out: at the end of your turn, if a chapel, a hermitage or a fountain square is on one of the eight cells round a siege tile, you may take one of your pieces home from that town, so long as it is unfinished. One piece a turn at most, whoever laid the tiles."] : []),
    ...(r.count ? ["The walled city: twelve tiles laid first in place of the start tile, closed all round but for two towns and two roads leading out" + (r.river || r.river2 ? ", with the river's spring below it" : "") + ". It is one town of its own, finished from the start, which feeds the fields round it; no one stands in it, and the wyrm never enters it. It has four quarters: the citadel sends stewards to towns, the forge to roads, the chapter house to chapels, the market to fields. When a tile you lay lets others score and you score nothing, you may put one steward from your supply into any quarter, then move the provost to any quarter. Before a finished town, road or chapel scores, each player with stewards in its quarter, from the layer's left and the layer last, may send any of them to it. The quarter the provost is in sends no one. After the last tile, players take turns sending one steward at a time from a quarter to any unfinished feature of its kind (the market's to any field) until all stop; then the final scoring."] : []),
    ...(r.crown ? ["The crown and the bandit: five more tiles. Whoever lays the tile that finishes the first town takes the crown, stewards there or not, and keeps it until someone finishes a town of more tiles; a town of the same size does not take it. The bandit goes the same way for the longest finished road. At the end the crown scores 1 for every finished town on the table, the bandit 1 for every finished road."] : []),
    ...(r.traders ? ["Traders and masons: twenty of the tiles carry goods in a town, wine, wheat or wool. Whoever lays the tile that finishes a town takes its goods, stewards there or not. At the end, whoever has most of each good scores 10 for it; tied players each score it. Two tiles carry a road over a bridge: the two roads pass and do not meet. A field ringed by town edges touches every town round it.", "Each player also has a mason and a hog. Instead of a steward, send the mason to a road or town on the tile you lay where you already have a steward. Whenever you later lay a tile that adds to that road or town, you lay one more tile at once, with its own steward and scores (never a third). Instead of a steward, send the hog to a field on the tile you lay where you already have a steward: if you score that field, it scores 1 more for each finished town. Neither counts toward who has most; both come home with the stewards."] : []),
    ...(keeps(r) ? [`An orchard, a ring of fruit trees in the field of ${r.gardens && !r.abbey ? "eight tiles of the box" : "some plain tiles"}, scores exactly as a chapel does. It touches no edge, so nothing joins to it, and only a keeper may stand in it.`] : []),
    ...(r.river2 ? [`The forked river: ${r.river ? "both rivers' tiles but one spring and one pond are" : "twelve river tiles are"} laid first, one each turn, at an open end of the river: from its spring to the fork, then along either branch. No river tile bends the same way as the last bend on its branch, and the two branches never meet. Each branch ends in a pond; the pond under the smoking hill comes last. A tile that fits no open end is set aside. No one stands in the river. A field with the herd of pigs scores 1 more for each finished town it touches.`] : []),
    ...(r.river && !r.river2 ? ["The river: twelve river tiles are laid first, one at the river's open end each turn, from its source to a pond. A river tile never bends the same way as the last bend. No one stands in the river and it scores nothing; the usual tiles are laid round it afterwards."] : []),
    "Whoever has most stewards in a finished feature scores it; tied players each score in full. Its stewards then come home.",
    ...(keeps(r) ? ["Each player also has one keeper, shown in a pale ring. Send it, instead of a steward, to a chapel or an orchard on the tile you lay. On a later turn, instead of sending a steward, you may call it home: it scores what the chapel or orchard is worth then (1 for itself and 1 for each tile round it, or 9 when all 8 are laid), for you alone, and can be sent again. Choose the keeper or Call the keeper home in the list beside the stewards."] : []),
    ...(r.meadows ? [older ? "Fields score only at the end: each finished town pays 4 to whoever has most stewards in all the fields that touch it. A steward in a field stays there all game." : orig ? "Fields score only at the end: 3 for each finished town the field touches, to whoever has most stewards there. Chapels in a field add nothing. A steward in a field stays there all game." : "Fields score only at the end: 2 for each finished town the field touches and 1 for each chapel in it, to whoever has most stewards there. A steward in a field stays there all game."] : []),
    ...(r.head && r.seasons === 1 ? [`Everyone but the last player in turn order starts with ${HEAD} points, because the last player lays the last tile and scores the end knowing it.`] : []),
    ...(r.seasons > 1 ? [`The bag is played in ${r.seasons} seasons, each ending with a full round. At each season's end, everything claimed scores half (rounded down), every steward comes home, and whoever is furthest behind starts the next season.`] : []),
    `At the end, unfinished roads, towns and chapels${keeps(r) ? " and orchards" : ""} with stewards score ${r.rest === "tile" ? "1 a tile (a town also 1 for each banner)" : r.rest === "half" ? "half, rounded down" : "nothing"}. The final scoring is shown one feature at a time, towns first and fields last, with a Skip button. The most points wins; a tie is shared.`,
    `Before you lay a tile, the panel says what it would score, for you and for everyone${hints ? ", and warns you when it would leave a steward of yours where no tile left can finish its feature. Suggest a move shows what the hard bot would do, and why" : ""}. A tile that fits nowhere is set aside${r.length === "full" ? "" : " and a spare takes its place, so everyone lays as many tiles"}. Tiles left by kind are in the menu.`,
    ...(r.meadows && hints ? ["Show fields tints each field a colour of its own, with a plate giving what it is worth now and who leads it."] : []),
    ...(classic && !r.river && !r.river2 && !keeps(r) && !r.taverns ? ["Traditional may add rivers, keepers, taverns and great halls: choose them under Expansions before you begin."] : []),
    `Keys: Tab and arrows choose, R turns the tile, Enter lays it${hints ? ", H suggests a move" : ""}${r.meadows && hints ? ", M shows the fields" : ""}. Drag the board to move it; the wheel, two fingers or plus and minus zoom.`,
  ]; },
  // the end: the final scoring, one feature at a time (display only: the totals above are the game's own)
  report: (T) => finalScoring(T),
});

// Today's board, from the title card: a game in progress is only replaced when you say so
const dailyButton = el("button", "Today's board", "text");
dailyButton.type = "button";
dailyButton.onclick = () => {
  const go = () => TABLE.begin(createMatch(tile, { seed: `daily ${today()}`, options: { style: "classic", seats: 2 } }), ["you", "hard"]);
  if (!keptGet("capo-tile-2")) { go(); return; }
  const box = el("div", undefined, "stack"), yes = el("button", "Start today's board", "quiet danger");
  yes.type = "button";
  yes.onclick = () => { $("sheet").close(); go(); };
  box.append(el("p", say("Today's board is the same for everyone today: Traditional rules, you against the hard bot. This browser keeps one game at a time, so it takes the place of your game in progress.")), yes);
  sheet("Today's board", box, "Back");
};
$("title").querySelector(".links").append(dailyButton);
