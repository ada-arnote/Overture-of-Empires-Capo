// SPDX-License-Identifier: AGPL-3.0-or-later
// Shanty of the Shores, what the table shows (p62): a turn's pay, land cut off, a bot's turn in one line, and how the game turned.
// Looks only: nothing here changes a game. No page needed, so it is tested alone (test/fablefeel.test.mjs).
import { FARM_PAYS, NONE, act, cellsOf, fable, groupsOf, nameOf, territories, upkeepOf } from "../src/games/fable/rules.js";
import { villageName } from "../src/games/fable/names.js";
import { createMatch } from "../src/core/index.js";

export const RANKS = ["", "farmhand", "pikeman", "knight", "lord"];
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The seat whose turn began with this move (before -> after), or -1. */
export const began = (before, after) => (!after.over && (after.seat !== before.seat || after.round !== before.round) ? after.seat : -1);

/**
 * The pay at the start of a turn: for each village of the seat whose turn began, what it held, took in and paid out, and what it
 * holds now. A village that could not pay lost its units (broke: the hexes they stood on). [] when no turn began.
 */
export function payday(before, after) {
  const s = began(before, after);
  if (s < 0) return [];
  return territories(after, s).map((t) => {
    const broke = t.cells.filter((c) => before.unit[c] && !after.unit[c] && before.owner[c] === s);
    const was = before.hall[t.hall] && before.owner[t.hall] === s ? before.purse[t.hall] : 0;
    const upkeep = t.cells.reduce((n, c) => n + (before.owner[c] === s ? upkeepOf(before, before.unit[c]) : 0), 0);
    const income = t.cells.reduce((n, c) => n + (!after.tree[c] || broke.includes(c) ? 1 : 0) + (after.farm[c] ? FARM_PAYS : 0), 0);
    return { hall: t.hall, cells: t.cells, name: villageName(after, t.hall), was, income, upkeep, now: after.purse[t.hall], broke };
  });
}
/** The pay in one line, all villages together: "Income 12, upkeep 9, purse 23." (a village that could not pay has its own line). */
export function payLine(rows) {
  const sum = (k) => rows.reduce((n, r) => n + r[k], 0);
  return rows.length ? `Income ${sum("income")}, upkeep ${sum("upkeep")}, purse ${sum("now")}.` : "";
}

/** Villages that can pay next turn but not the one after: their upkeep is more than their income. A warning a turn ahead. */
export const aheadOf = (p, seat) => territories(p, seat).filter((t) => t.net < 0 && t.purse + t.net >= 0 && t.purse + 2 * t.net < 0 && t.cells.some((c) => p.unit[c]));
export function aheadLine(p, seat) {
  const list = aheadOf(p, seat);
  if (!list.length) return "";
  const names = list.map((t) => villageName(p, t.hall)).join(" and ");
  return `${names} ${list.length === 1 ? "pays" : "pay"} out more than ${list.length === 1 ? "it earns" : "they earn"}. Next turn ${list.length === 1 ? "it" : "they"} can pay; the turn after, ${list.length === 1 ? "its units disband" : "their units disband"}.`;
}

/** The hexes of a seat whose purse is gone after a move: land cut away from its village, or left when the village fell. */
export function cutOff(before, after, seat) {
  if (seat === NONE || seat < 0) return [];
  const old = groupsOf(before, seat), out = [];
  for (const g of groupsOf(after, seat)) {
    const was = old.find((x) => x.includes(g[0])), home = was?.find((c) => before.hall[c]);
    if (home !== undefined && (!g.includes(home) || g.length === 1)) out.push(...g);
  }
  return out;
}
/** What stood on a hex before it was taken: a unit's rank, a village, a fort. */
export const fallen = (before, at) => ({ seat: before.owner[at], rank: before.unit[at], village: !!before.hall[at], fort: !!before.fort[at] });

/** The moves of the turn that ended at move n of a match (the turn's actions, before its end): [{ before, move }]. */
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
 * p68: a turn that passed on its last action, with no end move (a game with an action limit): that turn's moves, the last one
 * included, as turnOf gives them; or null when the last move did not pass the turn that way.
 */
export function passedTurn(match) {
  const n = match.list.length;
  if (!n) return null;
  const move = match.list[n - 1], before = match.at(n - 1);
  if (move.do === "end" || move.do === "concede" || began(before, match.position) < 0) return null;
  return [...turnOf(match, n), { before, move }];
}
/**
 * A bot's turn in one line: what it took, raised and made, and the land it holds now. steps: from turnOf; after: the position at
 * its end; names: the seats' names. "Rust took 3 hexes, 1 from Ochre. Raised 2 scouts, made a guard. Holds 14 hexes, 3 more."
 */
export function tellTurn(steps, after, seat, names) {
  const ev = steps.flatMap(({ before, move }) => (move.do === "end" || move.do === "concede" ? [] : act(before, move).events));
  const took = ev.filter((e) => e.kind === "take" && e.was !== NONE), claimed = ev.filter((e) => e.kind === "take" && e.was === NONE).length;
  const raised = steps.filter(({ move }) => move.do === "raise").length, made = ev.filter((e) => e.kind === "merge").map((e) => RANKS[e.rank]);
  const forts = ev.filter((e) => e.kind === "fort").length, farms = ev.filter((e) => e.kind === "farm").length, cut = ev.filter((e) => e.kind === "split").length;
  const rivals = [...new Set(took.map((e) => e.was))], from = rivals.length === 1 ? ` from ${names[rivals[0]]}` : `: ${rivals.map((w) => `${took.filter((e) => e.was === w).length} from ${names[w]}`).join(", ")}`;
  const land0 = steps.length ? cellsOf(steps[0].before, seat) : cellsOf(after, seat), land1 = cellsOf(after, seat), d = land1 - land0;
  const out = [];
  if (took.length) out.push(`${names[seat]} took ${plural(took.length, "hex", "hexes")}${from}${claimed ? `, and claimed ${claimed}` : ""}.${cut ? ` It cut land in two${cut === 2 ? " twice" : cut > 2 ? ` ${cut} times` : ""}.` : ""}`);
  else if (claimed) out.push(`${names[seat]} claimed ${plural(claimed, "hex", "hexes")}.`);
  const built = [raised && `raised ${plural(raised, "farmhand")}`, made.length && `made ${made.length === 1 ? `a ${made[0]}` : `${made.length} higher ranks`}`, forts && `built ${plural(forts, "tower")}`, farms && `planted ${plural(farms, "farm")}`].filter(Boolean);
  if (built.length) { const t = built.join(", "); out.push(`${out.length ? "" : `${names[seat]} `}${out.length ? t[0].toUpperCase() + t.slice(1) : t}.`); }
  if (!out.length) out.push(`${names[seat]} held still.`);
  out.push(`Holds ${plural(land1, "hex", "hexes")}${d > 0 ? `, ${d} more` : d < 0 ? `, ${-d} fewer` : ""}.`);
  return out.join(" ");
}

/**
 * How the game turned, read again from its moves: when the winner took the lead for good, the decisive fight (the take that cost
 * its loser most: land cut off, a village, a unit), and who held out longest of the rest. m: the match ({ seed, options, salts, list, position }).
 */
export function storyOf(m) {
  const again = createMatch(fable, { seed: m.seed, options: m.options, salts: m.salts }), seats = m.options.seats ?? again.position.seats;
  const fell = Array(seats).fill(0);
  let leader = -1, since = 0, best = null;
  const lead = (p) => { const land = Array.from({ length: seats }, (_, s) => cellsOf(p, s)), top = Math.max(...land); return land.filter((v) => v === top).length === 1 ? land.indexOf(top) : -1; };
  const last = m.position?.over?.winners ?? [];
  const loser = (s) => last.length > 0 && !last.includes(s); // the winner's fights come first: a loser's best fight did not decide the game
  for (const mv of m.list) {
    const before = again.position, events = again.play(mv), after = again.position;
    for (const e of events) {
      if (e.kind === "concede" && !fell[e.seat]) fell[e.seat] = before.round;
      if (e.kind !== "take" || e.was === NONE) continue;
      const lost = fallen(before, e.at), cut = cutOff(before, after, e.was).length, worth = cut + (lost.village ? 4 : 0) + lost.rank * 2 + (lost.fort ? 2 : 0) + 1;
      if (!best || (best.loser && !loser(e.seat)) || (best.loser === loser(e.seat) && worth > best.worth)) best = { worth, loser: loser(e.seat), round: before.round, seat: e.seat, was: e.was, at: e.at, place: nameOf(after, e.at), rank: e.rank, cut, village: lost.village, unit: lost.rank };
    }
    for (let s = 0; s < seats; s++) if (!fell[s] && before.round > 1 && cellsOf(after, s) === 0) fell[s] = after.round;
    const now = lead(after);
    if (now !== leader) { leader = now; since = after.round; }
  }
  const p = again.position, winners = p.over?.winners ?? [], win = winners.length === 1 ? winners[0] : -1;
  const rest = Array.from({ length: seats }, (_, s) => s).filter((s) => !winners.includes(s));
  const standing = rest.filter((s) => !fell[s]);
  let held = null;
  if (standing.length) { const s = standing.reduce((a, b) => (cellsOf(p, b) > cellsOf(p, a) ? b : a)); held = { seat: s, round: 0, land: cellsOf(p, s) }; }
  else if (rest.length) { const s = rest.reduce((a, b) => (fell[b] > fell[a] ? b : a)); held = { seat: s, round: fell[s], land: 0 }; }
  return { win, since: win >= 0 && leader === win ? since : 0, rounds: p.round, decisive: best, held, many: rest.length > 1 };
}
/** The story in plain sentences, for the end. */
export function storyLines(st, names) {
  const out = [];
  if (st.win >= 0) out.push(st.since > 1 ? `${names[st.win]} led from round ${st.since} to the end.` : st.since === 1 ? `${names[st.win]} led from the first round to the end.` : `${names[st.win]} took the lead only at the very end.`);
  const d = st.decisive;
  if (d) out.push(`The decisive fight: in round ${d.round}, ${names[d.seat]}'s ${RANKS[d.rank]} took ${d.place} from ${names[d.was]}${d.village ? " and its hall fell" : d.unit ? `, and their ${RANKS[d.unit]} fell` : ""}.${d.cut ? ` It left ${plural(d.cut, "hex", "hexes")} of their land without a purse.` : ""}`);
  const h = st.held;
  if (h) out.push(h.round ? `${names[h.seat]} held out${st.many ? " longest of the rest," : ""} to round ${h.round}.` : `${names[h.seat]} still held ${plural(h.land, "hex", "hexes")} at the end.`);
  return out;
}
