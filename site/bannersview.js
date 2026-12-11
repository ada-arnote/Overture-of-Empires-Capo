// SPDX-License-Identifier: AGPL-3.0-or-later
// Concerto of Conquest, what the table shows (p65): a battle as a run of throws, the strength a turn brings and why, lands won
// whole or broken, the hand at a glance, a bot's turn in one line, and how the game turned. Looks only: nothing here changes a
// game. No page needed, so it is tested alone (test/brassfeel.test.mjs).
import { NONE, banners, boardOf, bonusOf, cellsOf, nameOf, setWorth, setsOf, suitOf, terms, wholeOf } from "../src/games/banners/rules.js";
import { meet, odds as chanceOf } from "../src/games/banners/dice.js";
import { createMatch } from "../src/core/index.js";

export const SUITS = ["Foot", "Horse", "Cannon", "Crown"], SUIT_PLURALS = ["Foot", "Horses", "Cannons", "Crowns"];
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** A chance in millionths, as said: "62", "over 99", "under 1". */
export const percent = (n) => (n >= 995000 && n < 1000000 ? "over 99" : n > 0 && n < 5000 ? "under 1" : String(Math.round(n / 10000)));
/** A list said in words: "a", "a and b", "a, b and c". */
const listed = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

// ---- a battle ----
/**
 * A fight, throw by throw: the two sides' strength before it, each throw's dice and what each side lost, the chance of taking the
 * place before it and after each throw, and how it ended. before: the position the attack was made from; e: its fight event.
 * outcome: "taken", "held" (the attacker has nobody left to throw) or "off" (a single throw, both still standing).
 */
export function battleOf(before, e) {
  const how = terms(before, e.from, e.to), a0 = before.str[e.from], d0 = before.str[e.to];
  // each throw's losses as the dice give them, made to add up to what the fight cost each side
  const per = e.rolls.map(([A, D]) => meet(A, D, how));
  for (const [k, sum] of [[0, e.lost.attacker], [1, e.lost.defender]]) {
    let left = sum;
    per.forEach((x, j) => { x[k] = j === per.length - 1 ? Math.max(0, left) : Math.min(x[k], Math.max(0, left)); left -= x[k]; });
  }
  let a = a0, d = d0;
  const throws = e.rolls.map(([A, D], j) => {
    const [la, ld] = per[j];
    a -= la; d -= ld;
    return { A, D, la, ld, a, d, chance: d <= 0 ? 1000000 : chanceOf(a - 1, d, how) };
  });
  const outcome = e.won ? "taken" : a <= 1 ? "held" : "off";
  if (throws.length) throws[throws.length - 1].chance = outcome === "taken" ? 1000000 : outcome === "held" ? 0 : throws[throws.length - 1].chance;
  return { seat: e.seat, was: e.was, from: e.from, to: e.to, a0, d0, a, d, chance0: chanceOf(a0 - 1, d0, how), chance1: throws.length ? throws[throws.length - 1].chance : 0, throws, outcome };
}
export const OUTCOME = { taken: "Taken", held: "Held", off: "Broken off" };
/**
 * p122: a fight's last throw as dice lying on the table beside the place fought for: model pieces named for the faces the rules
 * threw (die1 to die6), the attacker's row nearer, the defender's behind. Never thrown again here. pale: the defenders' colour
 * when nobody held it. They tumble in under the toss key "fight".
 */
export function fightDice(e, rgb, pale = [206, 196, 170]) {
  if (!e?.rolls?.length) return [];
  return e.rolls[e.rolls.length - 1].flatMap((list, k) => list.map((n, i) => ({ kind: "model", name: `die${n}`, at: e.to, dx: (i - 1) * 0.5 + k * 0.2, dy: 0.95 + k * 0.5, size: 0.8, turn: (i * 5 + k * 3 + n) % 7 * 0.2 - 0.6, rgb: k ? (e.was === NONE ? pale : rgb[e.was]) : rgb[e.seat], toss: "fight" })));
}
/** A battle in plain words, for the panel. names: the seats' names; place: the place fought for. */
export function battleText(bt, names, place) {
  const me = names[bt.seat], them = bt.was === NONE ? "the defenders" : names[bt.was], n = bt.throws.length, la = bt.a0 - bt.a, ld = bt.d0 - bt.d;
  const end = bt.outcome === "taken" ? `${place} is taken.` : bt.outcome === "held" ? `${place} held.` : `Broken off: ${place} still holds ${bt.d}.`;
  const chance = bt.outcome === "off" ? `The chance was ${percent(bt.chance0)} in 100; now ${percent(bt.chance1)}.` : `The chance was ${percent(bt.chance0)} in 100.`;
  return `${me} ${bt.a0 - 1} against ${bt.was === NONE ? "" : `${them} `}${bt.d0}${bt.was === NONE ? " defenders" : ""}. ${n === 1 ? "One throw" : `${n} throws`}: ${me} lost ${la}, ${them} lost ${ld}. ${end} ${chance}`;
}

// ---- strength at a turn's start, and lands won and lost ----
/** Why a seat gets what it gets at its turn's start: [n, why] parts from a muster event and the position its turn began in. */
export function musterParts(e, p) {
  const b = boardOf(p), out = [];
  if (e.base) out.push([e.base, "to begin"]);
  out.push([e.land, "for land"]);
  for (const k of wholeOf(p, e.seat)) out.push([bonusOf(b, k), `for holding ${b.lands[k]}`]);
  if (e.event) out.push([e.event, "for the harvest"]);
  if (e.trail) out.push([e.trail, "for trailing"]); // the trailing hand, Capo and Custom from rules 12 (ruling 170)
  return out;
}
/** "You get 9: 5 for land, 4 for holding the Steppe." viewer: the seat watching this screen alone, or -1. */
export function musterLine(e, p, names, viewer = -1) {
  const parts = musterParts(e, p).map(([n, why]) => `${n} ${why}`);
  const first = p.seat === e.seat && p.phase === "place" && p.left < e.all ? ` This first turn, ${p.left}.` : ""; // who moves first may place less
  return `${e.seat === viewer ? "You get" : `${names[e.seat]} gets`} ${e.all}: ${parts.join(", ")}.${first}`;
}
/** The lands a take made whole, or broke: [{ k, kind: "whole" | "broken", seat }]. p: the position after the take. */
export function landShift(e, p) {
  if (e.kind !== "take") return [];
  const b = boardOf(p), k = b.region[e.at], out = [], others = p.owner.map((_, i) => i).filter((i) => b.region[i] === k && i !== e.at);
  if (others.every((i) => p.owner[i] === e.seat)) out.push({ k, kind: "whole", seat: e.seat });
  if (e.was !== NONE && others.every((i) => p.owner[i] === e.was)) out.push({ k, kind: "broken", seat: e.was });
  return out;
}
/** The words for a land made whole or broken. */
export function shiftLine(s, p, names, by) {
  const land = boardOf(p).lands[s.k];
  return s.kind === "whole" ? `${names[s.seat]} holds ${land} whole: ${bonusOf(boardOf(p), s.k)} more a turn.` : `${names[by]} breaks ${names[s.seat]}'s hold on ${land}.`;
}

// ---- the hand ----
/**
 * The hand at a glance: how many of each kind, and the best set to hand in. { count: [foot, horse, cannon, crowns], line, best }
 * suit(k, many): a suit's name, one or many (the page gives the skin's words).
 * best: { cards, worth } or null.
 */
export function handView(p, seat, suit = (k, many) => (many ? SUIT_PLURALS[k] : SUITS[k])) {
  const hand = p.hands[seat], count = [0, 0, 0, 0];
  for (const c of hand) count[suitOf(p, c)]++;
  const sets = setsOf(p, seat).map((cards) => ({ cards, worth: setWorth(p, seat, cards) })).sort((x, y) => y.worth - x.worth);
  const best = sets[0] ?? null, kinds = count.flatMap((n, k) => (n ? [plural(n, suit(k), suit(k, true))] : []));
  const line = !hand.length ? "No territory cards. Take a province in your turn to draw one." : `${plural(hand.length, "territory card")}: ${listed(kinds)}. ${best ? `A set is ready, worth ${best.worth}.` : "No set yet: three alike, or one of each."}`;
  return { count, line, best };
}

// ---- a bot's turn ----
/** The moves of the turn that ended at move n of a match (before its end): [{ before, move }]. */
export function turnOf(match, n) {
  const last = match.at(n - 1), out = [];
  for (let k = n - 1; k >= 1; k--) {
    const q = match.at(k - 1);
    if (q.seat !== last.seat || q.round !== last.round || q.over) break;
    out.unshift({ before: q, move: match.list[k - 1] });
  }
  return out;
}
/**
 * A turn in one line: the provinces it took and from whom, the lands it made whole or broke, and the land it holds now.
 * start: the position the turn began in; after: the position at its end; viewer: the seat watching alone ("you"), or -1.
 * "Teal took 4 provinces from you and holds the Steppe whole. Now 18 provinces."
 */
export function tellTurn(start, after, seat, names, viewer = -1) {
  const b = boardOf(after), who = (s) => (s === viewer ? "you" : s === NONE ? "empty land" : names[s]);
  const took = start.owner.map((o, i) => [o, i]).filter(([o, i]) => o !== seat && after.owner[i] === seat).map(([o]) => o);
  const from = [...new Set(took)], had = wholeOf(start, seat), has = wholeOf(after, seat);
  const won = has.filter((k) => !had.includes(k)), broke = from.filter((s) => s !== NONE).flatMap((s) => wholeOf(start, s).filter((k) => !wholeOf(after, s).includes(k)).map((k) => [s, k]));
  let line = took.length ? `${names[seat]} took ${plural(took.length, "province")} ${from.length === 1 ? `from ${who(from[0])}` : `(${from.map((s) => `${took.filter((x) => x === s).length} from ${who(s)}`).join(", ")})`}` : `${names[seat]} took no province`;
  if (won.length) line += ` and holds ${listed(won.map((k) => b.lands[k]))} whole`;
  line += ".";
  const hurt = [...new Set(broke.map(([s]) => s))], lands = (s) => listed(broke.filter(([x]) => x === s).map(([, k]) => b.lands[k]));
  if (hurt.length === 1 && hurt[0] === viewer) line += ` You lose ${lands(viewer)}.`;
  else if (hurt.length) line += ` It breaks ${listed(hurt.map((s) => `${s === viewer ? "your" : `${names[s]}'s`} hold on ${lands(s)}`))}.`;
  return `${line} Now ${plural(cellsOf(after, seat), "province")}.`;
}

// ---- how the game turned ----
/**
 * Read again from its moves: the land each seat held, round by round; when the winner took the lead for good; the turning-point
 * battle (the winner's take that counted most, up to the round it took the lead for good); the land held whole the longest.
 * m: the match ({ seed, options, salts, list, position }).
 */
export function storyOf(m) {
  const again = createMatch(banners, { seed: m.seed, options: m.options, salts: m.salts }), seats = again.position.seats;
  const land = [], b = boardOf(again.position), runs = b.lands.map(() => ({ seat: NONE, from: 0 })), held = [], fights = [];
  let leader = -1, since = 0, peak = { seat: -1, n: 0, round: 0 };
  const lead = (p) => { const v = Array.from({ length: seats }, (_, s) => cellsOf(p, s)), top = Math.max(...v); return v.filter((x) => x === top).length === 1 ? v.indexOf(top) : -1; };
  const wholeBy = (p, k) => { const list = p.owner.filter((_, i) => b.region[i] === k); return list.every((o) => o === list[0]) ? list[0] : NONE; };
  for (const mv of m.list) {
    const before = again.position, events = again.play(mv), after = again.position;
    for (const e of events) {
      if (e.kind !== "fight" || !e.won) continue;
      const bt = battleOf(before, e), shift = landShift({ kind: "take", seat: e.seat, at: e.to, was: e.was }, after), out = e.was !== NONE && !after.owner.includes(e.was);
      const worth = 1 + bt.d0 + shift.reduce((n, s) => n + 2 * bonusOf(b, s.k), 0) + (out ? 12 : 0) + Math.round((1000000 - bt.chance0) / 200000);
      fights.push({ round: before.round, seat: e.seat, was: e.was, at: e.to, place: nameOf(after, e.to), a: bt.a0 - 1, d: bt.d0, chance: bt.chance0, whole: shift.filter((s) => s.kind === "whole").map((s) => s.k), broke: shift.filter((s) => s.kind === "broken").map((s) => s.k), out, worth });
    }
    if (before.round !== after.round || after.over) land.push({ round: before.round, land: Array.from({ length: seats }, (_, s) => cellsOf(after, s)) });
    for (let s = 0; s < seats; s++) { const n = cellsOf(after, s); if (n > peak.n) peak = { seat: s, n, round: after.round }; }
    b.lands.forEach((_, k) => {
      const w = ["claim", "setup", "block", "capital"].includes(after.phase) ? NONE : wholeBy(after, k), r = runs[k];
      if (w === r.seat) return;
      if (r.seat !== NONE) held.push({ k, seat: r.seat, from: r.from, to: after.round });
      runs[k] = { seat: w, from: after.round };
    });
    const now = lead(after);
    if (now !== leader) { leader = now; since = after.round; }
  }
  const p = again.position, winners = p.over?.winners ?? [], win = winners.length === 1 ? winners[0] : -1;
  runs.forEach((r, k) => { if (r.seat !== NONE) held.push({ k, seat: r.seat, from: r.from, to: p.round, still: true }); });
  const longest = held.reduce((x, h) => (!x || h.to - h.from > x.to - x.from ? h : x), null);
  const mine = win >= 0 ? fights.filter((f) => f.seat === win) : fights, early = since && leader === win ? mine.filter((f) => f.round <= since) : mine;
  const pool = early.length ? early : mine.length ? mine : fights, turning = pool.reduce((x, f) => (!x || f.worth > x.worth ? f : x), null);
  return { win, since: win >= 0 && leader === win ? since : 0, rounds: p.round, land, peak, turning, longest: longest && longest.to - longest.from >= 1 ? { ...longest, name: b.lands[longest.k], rounds: longest.to - longest.from } : null };
}
/** The story in plain sentences, for the end. */
export function storyLines(st, names) {
  const out = [];
  if (st.win >= 0) out.push(st.since > 1 ? `${names[st.win]} led from round ${st.since} to the end.` : st.since === 1 ? `${names[st.win]} led from the first round to the end.` : `${names[st.win]} took the lead only at the very end.`);
  if (st.peak.seat >= 0) out.push(`The most land anyone held at once: ${names[st.peak.seat]}, ${plural(st.peak.n, "province")} in round ${st.peak.round}.`);
  const t = st.turning;
  if (t) {
    const gains = [t.whole.length ? `made ${t.whole.map((k) => st.lands?.[k] ?? "a region").join(" and ")} whole` : "", t.broke.length ? `broke ${names[t.was]}'s hold on ${t.broke.map((k) => st.lands?.[k] ?? "a region").join(" and ")}` : "", t.out ? `put ${names[t.was]} out` : ""].filter(Boolean);
    out.push(`The turning point: in round ${t.round}, ${names[t.seat]} took ${t.place}${t.was === NONE ? "" : ` from ${names[t.was]}`}, ${t.a} against ${t.d}, at ${percent(t.chance)} in 100${gains.length ? `, and ${listed(gains)}` : ""}.`);
  }
  const h = st.longest;
  if (h) out.push(`Held longest: ${names[h.seat]} kept ${h.name} whole for ${plural(h.rounds, "round")}${h.still ? ", to the end" : ""}.`);
  return out;
}
/** The story with the lands' names filled in. */
export function storyFor(m, names) {
  const st = storyOf(m);
  st.lands = boardOf(m.position).lands;
  return storyLines(st, names);
}
