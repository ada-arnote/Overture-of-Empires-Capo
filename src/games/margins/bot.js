// SPDX-License-Identifier: AGPL-3.0-or-later
// Bots for Envoy Ensemble. A bot plans from the open board, the talk and the ledger alone. It never reads anyone's
// sheet, its own excepted, so sealed sheets cannot sway it; the same board and talk always give the same choices.
//   easy: says nothing, accepts no bargain, takes empty land and pokes at the weakest neighbour, keeping nothing back.
//   normal: picks one rival to press (whoever leads it in ports, else the weakest front), offers the others a pact of
//           no strikes and asks them to back its attack; keeps back half of what could strike each province, masses
//           on the rival it presses, supports its own attacks and holds.
//   hard: the same, keeping back all of it, counting the defender's supports, and crossing the sea with a transport.
// Every bot seat has a character (forms.js CAST), drawn at the start and shown to all. The character decides, when a
// promise stands in the bot's way, whether it keeps it or breaks it, exactly as its public line says; and which
// bargains it offers and accepts. Promises made to a bot count as far as it trusts the seat that made them: a seat
// trusted not to strike is not guarded against, and a support promised to a bot's attack is counted.
// The land game (Traditional from rules 4) has its own planner, planUnits: hold the centres that are threatened, take
// the centres within reach with enough support to beat what could hold them, back the holds and walk the rest to the
// front; retreat towards centres; build in every free home city, and leave disbands to the rule (farthest first).
// A draw (rules 5): a land-game bot writes one when no supply city has changed hands for some winters (2 at three
// seats, 2 more for each seat past that) and no nation is within three cities of a majority, or in any case from a
// late year (15, 10 more for each seat past four), so a game of bots always ends but bigger tables are played out.
import { chance, seedState } from "../../core/index.js";
import { CAST } from "./forms.js";
import { NONE, WORDS, alive, boardOf, bySea, freeHomes, homeOf, isCentre, mineOf, offerOf, ordersAt, pending, portsOf, retreatsFor, strengthOf, toWin } from "./rules.js";
import { coastsTo, linksOf, stepsOf } from "./waters.js";

export const TIERS = ["easy", "normal", "hard"];
export const STILL = 2, TIRED = 15;
/** The quiet winters before a bot asks for a draw, and the year it asks regardless: both grow with the table. */
export const stillFor = (seats) => STILL + 2 * Math.max(0, seats - 3);
export const tiredFor = (seats) => TIRED + 10 * Math.max(0, seats - 4);
/** Is any nation still in, this one or a rival, within reach of a majority? Then the game may yet be won. */
const near = (p) => Array.from({ length: p.seats }, (_, s) => portsOf(p, s)).some((n) => n >= toWin(p) - 3);
/** Does a bot write a draw on its sheet this season? */
export const wantsDraw = (p, seat) => !!p.units && ((p.still >= stillFor(p.seats) && !near(p)) || p.year >= tiredFor(p.seats));
const CARE = { easy: 0, normal: 1, hard: 2, gentle: 0 }; // halves of the threat kept back at home

/** The character of the bot at a seat. */
export const characterOf = (p, seat) => CAST[p.cast[seat]];

/** What seat `to` has seen of `by`'s word: promises `by` made to it, or to everyone, marked kept and broken. */
export function record(p, by, to) {
  let kept = 0, broken = 0;
  for (const e of p.ledger) if (e.by === by && (e.to === to || e.to < 0)) { if (e.mark === "kept") kept++; else if (e.mark === "broken") broken++; }
  return { kept, broken };
}
/** Does `seat` count on `other`'s promises? Yes, until `other` has broken more than a third of those it made to it. */
const trusts = (p, seat, other) => { const r = record(p, other, seat); return 2 * r.broken <= r.kept; };
/** Does `s` lead `than` in ports, with the most of anyone? */
const leads = (p, s, than) => { const top = Math.max(...Array.from({ length: p.seats }, (_, k) => (alive(p, k) ? portsOf(p, k) : 0))); return portsOf(p, s) === top && top > portsOf(p, than); };

/** Will this character keep a promise that stands in its way? Its public line, as a rule. */
function keeps(p, seat, f, dice) {
  const who = characterOf(p, seat).id, r = f.to >= 0 ? record(p, f.to, seat) : { kept: 0, broken: 0 };
  if (who === "steward") return true;
  if (who === "merchant") return r.broken === 0;
  if (who === "elder") return r.broken < 2;
  if (who === "climber") return f.to < 0 || !leads(p, f.to, seat);
  if (who === "gambler") return dice.below(2) === 1;
  return f.to < 0; // the herald
}
/** Will this character bargain with `other` at all? Not with a seat its line says it breaks its word to. */
function bargains(p, seat, other) {
  const who = characterOf(p, seat).id, r = record(p, other, seat);
  if (who === "merchant") return r.broken === 0;
  if (who === "elder") return r.broken < 2;
  if (who === "climber") return !leads(p, other, seat);
  return true;
}

/** For each province, the most one rival seat could bring against it by land next season. Seats in `allies` are not counted. */
export function threats(p, seat, allies = new Set(), safe = new Map()) {
  const b = boardOf(p), out = Array(b.n).fill(0);
  for (let t = 0; t < b.n; t++) {
    const by = new Map();
    for (const j of b.near[t]) { const o = p.owner[j]; if (o >= 0 && o !== seat && !allies.has(o) && !safe.get(t)?.has(o) && p.str[j] > 1) by.set(o, (by.get(o) || 0) + p.str[j] - 1); }
    out[t] = Math.max(0, ...by.values());
  }
  return out;
}

/** The seats that lead in ports, ahead of this one: every seat tied at the top, so no number is singled out. */
function leaders(p, seat) {
  const ports = Array.from({ length: p.seats }, (_, s) => (s !== seat && alive(p, s) ? portsOf(p, s) : -1)), most = Math.max(...ports);
  return most > portsOf(p, seat) ? ports.flatMap((v, s) => (v === most ? [s] : [])) : [];
}

/** Steps from each province to the nearest one worth pressing: the pressed rival's, else any not held by this seat or a trusted ally. */
function toFront(p, seat, allies = new Set(), victim = NONE) {
  const b = boardOf(p), d = Array(b.n).fill(-1), list = [], open = (o) => o !== seat && !allies.has(o);
  const aim = victim >= 0 && p.owner.includes(victim) ? (o) => o === victim || o === NONE : open;
  for (let i = 0; i < b.n; i++) if (aim(p.owner[i])) { d[i] = 0; list.push(i); }
  if (!list.length) for (let i = 0; i < b.n; i++) if (open(p.owner[i])) { d[i] = 0; list.push(i); }
  for (let k = 0; k < list.length; k++) for (const j of b.near[list[k]]) if (d[j] < 0) { d[j] = d[list[k]] + 1; list.push(j); }
  return d;
}

const diceFor = (p, seat, what) => chance(seedState(`margins-bot/${what}/${p.key}/${p.seats}/${p.year}/${p.half}/${seat}/${p.owner.join()}/${p.str.join()}`));

/**
 * The rival to press this season: whoever leads this seat in ports, else the one whose front against it is weakest,
 * a seat that broke its word to it first. From the board and the ledger only, so talk and orders agree on it.
 */
export function victimOf(p, seat) {
  const b = boardOf(p), mine = mineOf(p, seat), lead = leaders(p, seat), dice = diceFor(p, seat, "victim");
  const near = [...new Set(mine.flatMap((i) => b.near[i]).map((j) => p.owner[j]).filter((o) => o >= 0 && o !== seat))];
  if (!near.length) return NONE;
  const front = (v) => Math.min(...mine.flatMap((i) => b.near[i]).filter((j) => p.owner[j] === v).map((j) => p.str[j]));
  const climber = characterOf(p, seat).id === "climber", score = (v) => (lead.includes(v) ? (climber ? 1000 : 15) : 0) + 100 * record(p, v, seat).broken - 10 * front(v) + dice.below(10);
  return near.map((v) => [v, score(v)]).sort((x, y) => y[1] - x[1])[0][0];
}

/**
 * A whole sheet: a list of orders, holds left out (an unordered province holds). mind: what the bot believes and what
 * it has promised. { victim, allies: seats trusted not to strike, safe: province -> seats trusted to keep out, help:
 * province -> supports promised to its move there, avoid: provinces it will not enter, stay: provinces it will not move
 * out of, backs: [{ to, seat }] supports it gives, carries: [{ a, b }] crossings it carries }.
 */
export function plan(p, seat, tier = "normal", mind = {}) {
  if (p.units) return planUnits(p, seat, tier, mind);
  const b = boardOf(p), threat = threats(p, seat, mind.allies, mind.safe), lead = leaders(p, seat), care = CARE[tier] ?? 1;
  const dice = chance(seedState(`margins-bot/${p.key}/${p.seats}/${p.year}/${p.half}/${seat}/${tier}/${p.owner.join()}/${p.str.join()}`));
  const avoid = mind.avoid || new Set(), stay = mind.stay || new Set(), victim = mind.victim ?? NONE, easy = tier === "easy";
  const spare = (i) => (stay.has(i) ? 0 : Math.max(0, p.str[i] - 1 - Math.floor((threat[i] * care) / 2)));
  const used = new Set(), sheet = [];
  // every list is walked in a random order of the game's own, never by number: numbers run round the sea from seat 0,
  // so walking by number would treat seat 0's march differently from the others
  const rank = dice.shuffle(b.names.map((_, i) => i)), tie = (x, y) => rank.indexOf(x) - rank.indexOf(y), mine = mineOf(p, seat).sort(tie);
  // promises kept come first: a support or a transport from the province with least else to do
  for (const k of mind.backs || []) {
    const from = mine.filter((i) => !used.has(i) && b.near[i].includes(k.to)).sort((x, y) => spare(x) - spare(y) || tie(x, y))[0];
    if (from !== undefined) { used.add(from); sheet.push({ at: from, kind: "support", to: k.to, seat: k.seat }); }
  }
  for (const k of mind.carries || []) {
    const from = mine.filter((i) => !used.has(i) && b.port[i]).sort((x, y) => spare(x) - spare(y) || tie(x, y))[0];
    if (from !== undefined) { used.add(from); sheet.push({ at: from, kind: "transport", a: k.a, b: k.b }); }
  }
  const worth = (t) => (b.port[t] ? 30 : 10) + (lead.includes(p.owner[t]) ? 12 : 0) + (p.owner[t] === victim && victim >= 0 ? 18 : 0) + (p.owner[t] === NONE ? 6 : 0) + dice.below(easy ? 24 : 12);
  // what a defender could add: its own neighbours of the target, each a support (the hard bot counts them all)
  const guard = (t) => { const d = p.owner[t]; if (d < 0 || easy) return 0; const k = b.near[t].filter((j) => p.owner[j] === d).length; return tier === "hard" ? k : Math.min(1, k); };
  // attacks: the best targets first, from every neighbour with strength to spare, backed by the others beside it
  const targets = [...new Set(mine.flatMap((i) => b.near[i]).filter((t) => p.owner[t] !== seat && !avoid.has(t)))].sort(tie);
  const ranked = targets.map((t) => ({ t, need: (p.owner[t] === NONE ? 0 : p.str[t] + guard(t)) + 1, v: worth(t) })).sort((x, y) => y.v * x.need - x.v * y.need || tie(x.t, y.t));
  for (const { t, need } of ranked) {
    const near = b.near[t].filter((i) => p.owner[i] === seat && !used.has(i)), from = near.filter((i) => spare(i) > 0).sort((x, y) => spare(y) - spare(x) || tie(x, y));
    if (!from.length) continue;
    const goers = [], help = mind.help?.get(t) || 0;
    let n = 0;
    for (const i of easy ? from.slice(0, 1) : from) { if (n + help >= need + (easy ? 0 : 1)) break; goers.push(i); n += spare(i); }
    const backers = easy ? [] : near.filter((i) => !goers.includes(i)), backing = Math.min(backers.length, Math.max(0, need - n - help));
    if (n + help + backing < need) continue;
    let left = need + (easy ? 0 : 1) - help - backing; // what to send: enough, and one more
    for (const i of goers) { const k = Math.max(1, Math.min(spare(i), left)); left -= k; used.add(i); sheet.push({ at: i, kind: "move", to: t, n: k }); }
    for (const h of backers.slice(0, backing)) { used.add(h); sheet.push({ at: h, kind: "support", to: t, seat }); }
  }
  // the hard bot crosses the sea: a port with strength to spare, a weak port across the water, and its own transport
  if (tier === "hard") {
    const ports = mine.filter((i) => b.port[i] && !used.has(i));
    for (const go of ports) {
      if (used.has(go) || spare(go) < 2) continue;
      const aim = b.port.map((x, t) => t).filter((t) => bySea(b, go, t) && p.owner[t] !== seat && !avoid.has(t) && p.str[t] + 1 <= spare(go)).sort((x, y) => p.str[x] - p.str[y] || tie(x, y))[0];
      const carrier = ports.find((c) => c !== go && !used.has(c));
      if (aim === undefined || carrier === undefined) continue;
      used.add(go); used.add(carrier);
      sheet.push({ at: go, kind: "move", to: aim, n: spare(go) }, { at: carrier, kind: "transport", a: Math.min(go, aim), b: Math.max(go, aim) });
    }
  }
  // what is left: back up a neighbour in danger, or send strength from safe land towards the front, the pressed rival's first
  const front = toFront(p, seat, mind.allies, victim), facing = (i) => (b.near[i].some((j) => p.owner[j] === victim) ? 0 : 1);
  for (const i of mine) {
    if (used.has(i)) continue;
    const danger = easy ? undefined : [...b.near[i]].sort(tie).find((j) => p.owner[j] === seat && threat[j] >= p.str[j] && threat[j] > 0 && !sheet.some((o) => o.at === j && o.kind === "move"));
    if (danger !== undefined && threat[i] === 0) { used.add(i); sheet.push({ at: i, kind: "support", to: danger, seat }); continue; }
    if (front[i] > 1 && p.str[i] > 1 && !stay.has(i)) {
      const to = b.near[i].filter((j) => p.owner[j] === seat).sort((x, y) => front[x] - front[y] || facing(x) - facing(y) || tie(x, y))[0];
      const n = easy ? p.str[i] - 1 : spare(i);
      if (to !== undefined && front[to] < front[i] && n > 0) { used.add(i); sheet.push({ at: i, kind: "move", to, n }); }
    }
  }
  return sheet.sort((x, y) => x.at - y.at);
}

/**
 * The land game's sheet: one unit a province, strength only from support. Promised supports and holds first; then
 * every threatened centre of its own keeps its unit at home; then the best targets in reach, each with one mover and
 * as many supports as could be needed to beat its holder (and, for the hard bot, a rival coming in too); then the
 * idle units back a threatened hold beside them, or walk towards the front over empty land.
 */
export function planUnits(p, seat, tier = "normal", mind = {}) {
  const b = boardOf(p), easy = tier === "easy", avoid = mind.avoid || new Set(), stay = mind.stay || new Set(), victim = mind.victim ?? NONE, allies = mind.allies || new Set();
  const dice = chance(seedState(`margins-bot/${p.key}/${p.seats}/${p.year}/${p.half}/${seat}/${tier}/${p.owner.join()}/${p.centre.join()}`));
  const rank = dice.shuffle(b.names.map((_, i) => i)), tie = (x, y) => rank.indexOf(x) - rank.indexOf(y), mine = mineOf(p, seat).sort(tie);
  const lead = leaders(p, seat), used = new Set(), bound = new Set(), sheet = [];
  // with the sea (rules 6) each unit reaches by its own kind, a fleet by water; the bot never convoys
  const steps = p.sea ? (i) => [...new Set(stepsOf(b, i, !!p.fleet[i], p.coast[i]).map((x) => x.to))] : (i) => b.near[i];
  const into = p.sea ? new Map() : null;
  if (p.sea) p.owner.forEach((o, j) => { if (o >= 0) for (const t of steps(j)) (into.get(t) || into.set(t, []).get(t)).push(j); });
  const around = p.sea ? (t) => into.get(t) || [] : (t) => b.near[t], link = (j) => linksOf(b, j);
  const foe = (j, t) => p.owner[j] >= 0 && p.owner[j] !== seat && !allies.has(p.owner[j]) && !mind.safe?.get(t)?.has(p.owner[j]);
  const danger = (t) => around(t).filter((j) => foe(j, t)).length;
  const mineCentre = (i) => isCentre(b, i) && p.centre[i] === seat;
  // promised first: a support, from the unit with least else to do
  for (const k of mind.backs || []) {
    const from = p.owner[k.to] === k.seat ? k.to : around(k.to).filter((j) => p.owner[j] === k.seat).sort(tie)[0];
    const by = mine.filter((i) => !used.has(i) && steps(i).includes(k.to) && i !== from).sort((x, y) => danger(x) - danger(y) || tie(x, y))[0];
    if (from !== undefined && by !== undefined) { used.add(by); sheet.push({ at: by, kind: "support", from, to: k.to }); }
  }
  for (const i of mine) if (stay.has(i)) { used.add(i); bound.add(i); }
  // stay on what is threatened: in autumn any centre it stands on, and the hard bot its own centres in spring too.
  // A unit that stays may still support: it holds its province all the same
  const holders = easy ? [] : mine.filter((i) => !used.has(i) && danger(i) > 0 && ((p.half === 1 && isCentre(b, i)) || (tier === "hard" && mineCentre(i))));
  for (const i of holders) bound.add(i);
  // targets: centres not its own first, the pressed rival's and the leader's above the rest
  const worth = (t) => (isCentre(b, t) && p.centre[t] !== seat ? 30 + (p.centre[t] === NONE ? 6 : 0) + (lead.includes(p.centre[t]) ? 12 : 0) + (victim >= 0 && p.centre[t] === victim ? 18 : 0) : 0) + (victim >= 0 && p.owner[t] === victim ? 8 : 0) + (p.half === 0 && !isCentre(b, t) && p.owner[t] < 0 && danger(t) === 0 ? 4 : 0) + dice.below(easy ? 20 : 8);
  const guard = (t) => { const d = p.owner[t]; if (d < 0 || easy) return 0; const k = around(t).filter((j) => p.owner[j] === d).length; return tier === "hard" ? k : Math.min(1, k); };
  const rivals = (t) => (!easy && p.owner[t] < 0 && around(t).some((j) => foe(j, t)) ? 1 : 0); // someone else may walk in too: bring a support
  const targets = [...new Set(mine.flatMap(steps))].filter((t) => p.owner[t] !== seat && !avoid.has(t)).sort(tie);
  const ranked = targets.map((t) => ({ t, v: worth(t), need: (p.owner[t] >= 0 ? 1 + (tier === "hard" ? guard(t) : 0) : 0) + 1 + rivals(t) })).filter((x) => (x.v > 8 || easy) && (easy || !rivals(x.t) || dice.below(2) === 0)) // an empty centre a rival can reach too: one time in two, so two nations do not stand off there season after season.sort((x, y) => y.v * x.need - x.v * y.need || tie(x.t, y.t));
  const taken = new Set();
  for (const { t, need } of ranked) {
    if (taken.has(t)) continue;
    const near = mine.filter((i) => !used.has(i) && steps(i).includes(t)), help = mind.help?.get(t) || 0, go = near.find((i) => !bound.has(i));
    if (go === undefined) continue;
    const backers = easy ? [] : near.filter((i) => i !== go).slice(0, Math.max(0, need - 1 - help));
    if (1 + backers.length + help < need) continue;
    used.add(go); taken.add(t); sheet.push({ at: go, kind: "move", to: t });
    for (const h of backers) { used.add(h); sheet.push({ at: h, kind: "support", from: go, to: t }); }
  }
  // the rest: back a threatened hold beside it, else walk towards the front over land nobody holds
  // steps to the nearest centre not its own nor a trusted ally's: the pressed rival's, if it has any
  const front = Array(b.n).fill(-1), list = [], open = (i) => isCentre(b, i) && p.centre[i] !== seat && !allies.has(p.centre[i]);
  for (let i = 0; i < b.n; i++) if (open(i) && (victim < 0 || p.centre[i] === victim)) { front[i] = 0; list.push(i); }
  if (!list.length) for (let i = 0; i < b.n; i++) if (open(i)) { front[i] = 0; list.push(i); }
  for (let k = 0; k < list.length; k++) for (const j of link(list[k])) if (front[j] < 0) { front[j] = front[list[k]] + 1; list.push(j); }
  for (const i of mine) {
    if (used.has(i)) continue;
    const held = easy ? undefined : [...steps(i)].sort(tie).find((j) => bound.has(j) && danger(j) > 0 && !sheet.some((o) => o.kind === "support" && o.from === j));
    if (held !== undefined && danger(i) === 0) { used.add(i); sheet.push({ at: i, kind: "support", from: held, to: held }); continue; }
    if (front[i] > 0 && !bound.has(i)) {
      const to = steps(i).filter((j) => p.owner[j] < 0 && !taken.has(j) && !avoid.has(j) && (easy || danger(j) === 0 || dice.below(3) === 0)).sort((x, y) => front[x] - front[y] || tie(x, y))[0]; // rarely into land a rival could also walk into: that only stands off
      if (to !== undefined && front[to] < front[i]) { used.add(i); taken.add(to); sheet.push({ at: i, kind: "move", to }); }
    }
  }
  // from rules 7, a fleet that may land on either coast of a headland names one: the first
  if (p.sea) for (const o of sheet) if (o.kind === "move") { const c = coastsTo(b, o.at, !!p.fleet[o.at], p.coast[o.at], o.to); if (c.length) o.coast = c[0]; }
  return sheet.sort((x, y) => x.at - y.at);
}

/** Where a bot sends a dislodged unit: a centre not its own, then an empty centre of its own, then nearest home; else it disbands. */
function retreatOf(p, seat, d) {
  const b = boardOf(p), dice = diceFor(p, seat, "retreat"), rank = dice.shuffle(b.names.map((_, i) => i));
  const score = (t) => (isCentre(b, t) && p.centre[t] !== seat ? (p.half === 1 ? 40 : 10) : 0) + (isCentre(b, t) && p.centre[t] === seat ? 20 : 0) + (homeOf(t, b) === seat ? 5 : 0) - rank.indexOf(t) / 100;
  const to = [...d.to].sort((x, y) => score(y) - score(x))[0];
  const c = to === undefined || !p.sea ? [] : coastsTo(b, d.at, d.fleet, d.coast, to);
  return to === undefined ? { do: "order", at: d.at, kind: "disband" } : { do: "order", at: d.at, kind: "retreat", to, ...(c.length ? { coast: c[0] } : {}) };
}

/** Does a sheet already keep a promise? For a support or a transport: is there a province with nothing to do that could give it. */
function fits(p, seat, f, sheet) {
  const b = boardOf(p), moves = sheet.filter((o) => o.kind === "move"), idle = mineOf(p, seat).filter((i) => !sheet.some((o) => o.at === i));
  if (f.form === "keep-out") return !moves.some((o) => o.to === f.at);
  if (f.form === "no-strike") return !moves.some((o) => p.owner[o.to] >= 0 && p.owner[o.to] !== seat && (f.to < 0 || p.owner[o.to] === f.to));
  if (f.form === "stand") return !moves.some((o) => o.at === f.at);
  if (f.form === "carry") return idle.some((i) => b.port[i]);
  return idle.some((i) => linksOf(b, i).includes(f.at)); // back-move, back-hold
}

/** What this seat believes from the promises made to it this season, as far as it trusts each seat. */
function belief(p, seat) {
  const allies = new Set(), safe = new Map(), help = new Map();
  for (const f of p.pledges) {
    if (f.by === seat || (f.to !== seat && f.to >= 0) || !trusts(p, seat, f.by)) continue;
    if (f.form === "no-strike") allies.add(f.by);
    else if (f.form === "keep-out") (safe.get(f.at) || safe.set(f.at, new Set()).get(f.at)).add(f.by);
    else if (f.form === "back-move" && f.to === seat) help.set(f.at, (help.get(f.at) || 0) + 1);
  }
  return { allies, safe, help };
}

const memo = new Map();
const remember = (k, make) => { if (!memo.has(k)) { if (memo.size > 200) memo.clear(); memo.set(k, make()); } return memo.get(k); };
const stamp = (p, seat, tier, what) => `${what}|${p.key}|${p.seats}|${p.round}|${seat}|${tier}|${p.owner.join()}|${p.str.join()}|${JSON.stringify(p.pledges)}|${p.ledger.length}`;

/** The sheet this seat writes: planned freely, then held to the promises its character keeps. */
export function sheetOf(p, seat, tier = "normal") {
  return remember(stamp(p, seat, tier, "sheet"), () => {
    const mind = { victim: tier === "easy" ? NONE : victimOf(p, seat), ...(tier === "easy" ? {} : belief(p, seat)) }, free = plan(p, seat, tier, mind);
    const mine = p.pledges.filter((f) => f.by === seat);
    if (!mine.length) return free;
    const dice = diceFor(p, seat, "word"), held = mine.filter((f) => fits(p, seat, f, free) || keeps(p, seat, f, dice)), avoid = new Set(), stay = new Set(), backs = [], carries = [];
    for (const f of held) {
      if (f.form === "keep-out") avoid.add(f.at);
      else if (f.form === "no-strike") p.owner.forEach((o, i) => { if (o >= 0 && o !== seat && (f.to < 0 || o === f.to)) avoid.add(i); });
      else if (f.form === "stand") stay.add(f.at);
      else if (f.form === "carry") carries.push({ a: f.a, b: f.b });
      else backs.push({ to: f.at, seat: f.to });
    }
    return plan(p, seat, tier, { ...mind, avoid, stay, backs, carries });
  });
}

/** What a bot says in the talk: pacts of no strikes with the seats it is not pressing, and help asked for its attack. */
export function talkOf(p, seat, tier = "normal") {
  if (tier === "easy") return [];
  return remember(stamp(p, seat, tier, "talk"), () => {
    const b = boardOf(p), v = victimOf(p, seat), free = plan(p, seat, tier, { victim: v }), out = [];
    if (p.press === "public") { // public only: a pledge to everyone to hold a province it means to hold anyway
      const quiet = mineOf(p, seat).filter((i) => !free.some((o) => o.at === i && o.kind === "move")).sort((x, y) => p.str[y] - p.str[x] || x - y)[0];
      return quiet === undefined ? [] : [{ do: "promise", form: "stand", to: -1, at: quiet }];
    }
    const aim = free.find((o) => o.kind === "move" && v >= 0 && p.owner[o.to] === v)?.to;
    const mine = mineOf(p, seat), touching = (o) => mine.some((i) => linksOf(b, i).some((j) => p.owner[j] === o));
    const others = Array.from({ length: p.seats }, (_, o) => o).filter((o) => o !== seat && o !== v && alive(p, o) && bargains(p, seat, o)).sort((x, y) => touching(y) - touching(x) || record(p, y, seat).kept - record(p, x, seat).kept || ((x - seat + p.seats) % p.seats) - ((y - seat + p.seats) % p.seats));
    for (const o of others) {
      if (out.length + 2 > WORDS) break;
      out.push({ do: "promise", form: "no-strike", to: o }, { do: "ask", form: "no-strike", to: o });
      if (aim !== undefined && out.length < WORDS && linksOf(b, aim).some((j) => p.owner[j] === o) && !out.some((w) => w.form === "back-move")) out.push({ do: "ask", form: "back-move", to: o, at: aim });
    }
    // the herald pledges in public to hold a province it means to hold anyway
    if (characterOf(p, seat).id === "herald" && out.length < WORDS) {
      const quiet = mine.filter((i) => !free.some((o) => o.at === i && o.kind === "move")).sort((x, y) => p.str[y] - p.str[x] || x - y)[0];
      if (quiet !== undefined) out.push({ do: "promise", form: "stand", to: -1, at: quiet });
    }
    return out;
  });
}

/** Does a bot accept the bargain `from` offers it? Never from the rival it presses: it would only tie its own hands. */
export function accepts(p, seat, from, tier = "normal") {
  if (tier === "easy" || !bargains(p, seat, from)) return false;
  const { give, ask } = offerOf(p, from, seat);
  if (victimOf(p, seat) === from) return false;
  const gain = give.reduce((n, f) => n + (f.form === "back-move" || f.form === "back-hold" ? 2 : 1), 0), cost = ask.filter((f) => f.form !== "no-strike" && f.form !== "back-move").length;
  return gain >= cost;
}

/** The next move: in the talk, its next word; then its answers; then the next planned order not yet written, else seal. */
export function choose(p, dice, tier = "normal") {
  const seat = p.seat;
  if (p.stage === "talk") {
    const said = p.talk[seat].length, w = talkOf(p, seat, tier)[said];
    return w && p.talk[seat].length < WORDS ? w : { do: "done" };
  }
  if (p.stage === "answer") { const from = pending(p, seat)[0]; return { do: "answer", from, yes: accepts(p, seat, from, tier) }; }
  const done = new Set(p.orders[seat].map((o) => o.at));
  if (p.stage === "retreat") { const d = retreatsFor(p, seat).find((x) => !done.has(x.at)); return d ? retreatOf(p, seat, d) : { do: "done" }; }
  if (p.stage === "adjust") { // build in every free home city while owed; disbands are left to the rule, farthest from home first
    const at = p.need[seat] > p.orders[seat].length ? freeHomes(p, seat).find((i) => !done.has(i)) : undefined;
    if (at === undefined) return { do: "done" };
    // with the sea: a fleet in the middle port while it has fewer than one fleet in three units
    const fleets = mineOf(p, seat).filter((i) => p.fleet?.[i]).length, units = mineOf(p, seat).length + p.orders[seat].length;
    return p.sea && at % 8 === 1 && 3 * fleets < units + 1 ? { do: "order", at, kind: "build", fleet: true } : { do: "order", at, kind: "build" };
  }
  if (p.stage === "write" && p.vote && !p.vote[seat] && wantsDraw(p, seat)) return { do: "draw" };
  const o = sheetOf(p, seat, tier).find((x) => !done.has(x.at));
  if (o && p.sea && !ordersAt(p, o.at).some((x) => x.kind === o.kind && x.to === o.to && x.from === o.from)) return { do: "order", at: o.at, kind: "hold" }; // a plan the sea does not allow: hold
  return o ? { do: "order", ...o } : { do: "done" };
}

export function* thinking(p, dice, kind) {
  return choose(p, dice, kind);
}
