// SPDX-License-Identifier: AGPL-3.0-or-later
// Bots for Concerto of Conquest. They see only what a player sees, and work out the same odds the player is shown.
import { FORT, HAND, NONE, banners, boardOf, bonusOf, cellsOf, goalOf, nearOf, odds, setsOf, setWorth, stands, toll } from "./rules.js";
import { steps } from "../areas.js";
import { besideOf, leaderOf } from "./lead.js";

export const TIERS = ["random", "easy", "normal", "hard"];
const MILLION = 1000000;

// Ruling 169: bots cool toward a clear leader (src/games/banners/lead.js). A bot that is not the leader weighs the leader's places
// more; and when it stands beside the leader, it gives no extra for finishing off a weaker player and leaves a much weaker one be.
// Bot only: outside the rules hash, so no rules version, but the fairness rows are run again (node tools/fair.mjs banners).
const COOL = { lead: 100, weak: 2 }; // what a leader's place adds; "much weaker": the bot holds at least this many times its land
const seen = new WeakMap(); // the leader for a position's land, and for each seat whether it stands beside the leader
/** { leader, beside, mine }: worked out once for each holding of land (the hard bot's scratch march keeps its first answer). */
export function cool(p, seat) {
  let at = seen.get(p.owner);
  if (!at) { at = { leader: leaderOf(p), seats: new Map() }; seen.set(p.owner, at); }
  let c = at.seats.get(seat);
  if (!c) { c = { leader: at.leader, beside: besideOf(p, seat, at.leader, boardOf(p).near), mine: cellsOf(p, seat) }; at.seats.set(seat, c); }
  return c;
}
/** Whether a bot beside the leader leaves this place be: it belongs to a much weaker player who is not the leader. */
export function spared(p, seat, at) {
  const o = p.owner[at], c = cool(p, seat);
  return c.beside && o !== NONE && o !== c.leader && COOL.weak * cellsOf(p, o) <= c.mine;
}

/** How much a seat wants a place, in hundredths of one ordinary place. */
export function worth(p, seat, at) {
  const b = boardOf(p), land = b.region[at], o = p.owner[at];
  let v = 100, left = 0, whole = o !== NONE;
  for (let i = 0; i < p.owner.length; i++) if (b.region[i] === land) { if (p.owner[i] !== seat) left++; if (p.owner[i] !== o) whole = false; }
  const bonus = bonusOf(b, land), g = p.goals?.[seat];
  v += left === 1 ? 120 * bonus : Math.floor((60 * bonus) / Math.max(1, left));
  if (g?.kind === "lands" && g.lands.includes(land)) v += 90;
  if (p.caps && p.caps.some((c, s) => c === at && s !== seat)) v += 260;
  if (o !== NONE) {
    v += 60;
    if (whole) v += 120 * bonus;
    const n = cellsOf(p, o), c = cool(p, seat);
    if (o === c.leader && seat !== c.leader) v += COOL.lead; // press the leader
    if (n <= 3 && p.rule.last !== "stands" && !(c.beside && o !== c.leader)) v += 400 - 100 * n + 60 * p.hands[o].length + (p.rule.spoils === "trade" && p.hands[seat].length + p.hands[o].length >= HAND ? 150 : 0); // about to be put out, and their cards handed in at once
    if (g?.kind === "rival" && g.seat === o) v += 70;
    if (p.leaders && p.leaders[o] === at) v += 70;
    v += Math.max(0, n * 3 - cellsOf(p, seat)); // hold back whoever is ahead
  }
  return v;
}

const strongest = (p, seat, at) => nearOf(p, at).reduce((n, m) => (p.owner[m] !== NONE && p.owner[m] !== seat ? Math.max(n, p.str[m]) : n), 0);

/** The best attack a seat has with `extra` more strength at one place, as [value, to]. */
function best(p, seat, from, extra, floor) {
  let top = 0, to = -1;
  for (const m of nearOf(p, from)) {
    if (p.owner[m] === seat || stands(p, m) || spared(p, seat, m)) continue; // a last stand cannot be attacked
    const o = odds(p, from, m, p.str[from] - 1 + extra);
    if (o < floor) continue;
    const v = Math.floor((worth(p, seat, m) * o) / MILLION);
    if (v > top) { top = v; to = m; }
  }
  return [top, to];
}
const mineOf = (p) => p.owner.flatMap((o, i) => (o === p.seat ? [i] : []));
/** The chance a neighbour could take a place, with some more strength on it. */
function risk(p, at, more) {
  const foe = nearOf(p, at).filter((m) => p.owner[m] !== NONE && p.owner[m] !== p.seat).reduce((a, m) => (a < 0 || p.str[m] > p.str[a] ? m : a), -1);
  if (foe < 0) return 0;
  const q = { ...p, seat: p.owner[foe], str: p.str.map((v, i) => (i === at ? v + more : v)) };
  return odds(q, foe, at);
}

function place(p, dice, noise, ranks) {
  const s = p.seat, mine = mineOf(p), edge = mine.filter((i) => nearOf(p, i).some((m) => p.owner[m] !== s)), list = edge.length ? edge : mine;
  let at = list[0], score = -1;
  for (const i of list) {
    let [v] = best(p, s, i, p.left, 350000);
    const own = p.caps && p.caps[s] === i ? 320 : 0;
    if (strongest(p, s, i) > p.str[i] || own) v += Math.floor(((worth(p, s, i) + own) * Math.max(0, risk(p, i, 0) - risk(p, i, p.left))) / MILLION);
    v += dice.below(noise);
    ranks?.push([v, { do: "place", at: i, n: p.left }]);
    if (v > score) { score = v; at = i; }
  }
  if (p.phase === "place" && p.forts && p.left >= FORT + 3 && !p.forts[at] && risk(p, at, 0) > 500000) return { do: "fort", at };
  return { do: "place", at, n: p.left };
}
/** Two players: put the still army's next one where it stands most in the other player's way, beside the most of their land in
 * a region they hold the most of. */
function block(p) {
  const b = boardOf(p), them = (p.seat + 1) % p.seats, share = (k) => p.owner.filter((o, c) => o === them && b.region[c] === k).length / b.sizes[k];
  const v = (i) => b.near[i].filter((m) => p.owner[m] === them).length * (1 + share(b.region[i])) - p.str[i] / 8;
  return { do: "block", at: p.owner.reduce((a, o, i) => (o === NONE && (a < 0 || v(i) > v(a)) ? i : a), -1) };
}
/** A capital as far from danger as you have: the fewest other players beside it, then the most armies. */
function capital(p) {
  const s = p.seat, v = (i) => -10 * boardOf(p).near[i].filter((m) => p.owner[m] !== s && p.owner[m] !== NONE).length + p.str[i];
  return { do: "capital", at: mineOf(p, s).reduce((a, i) => (v(i) > v(a) ? i : a)) };
}
/** Claim beside what you hold, and finish lands. */
function claim(p, dice) {
  const b = boardOf(p), s = p.seat, free = p.owner.flatMap((o, i) => (o === NONE ? [i] : []));
  const v = (i) => { const k = b.region[i], mine = p.owner.filter((o, c) => o === s && b.region[c] === k).length, theirs = p.owner.filter((o, c) => o !== s && o !== NONE && b.region[c] === k).length; return 30 * mine - 22 * theirs - 3 * b.sizes[k] + 8 * b.near[i].filter((m) => p.owner[m] === s).length + dice.below(6); };
  const list = free.map((i) => [v(i), i]);
  return { do: "claim", at: list.reduce((a, c) => (c[0] > a[0] ? c : a))[1] };
}

function attack(p, dice, noise, floor, ranks) {
  if (p.rule.opening === "truce" && p.round === 1) return null; // nobody strikes in the first round
  const s = p.seat, goal = goalOf(p) - cellsOf(p, s);
  let pick = null, score = 0;
  for (let i = 0; i < p.owner.length; i++) {
    if (p.owner[i] !== s || p.str[i] < 2) continue;
    if (p.caps && p.caps[s] === i && p.str[i] < 2 * strongest(p, s, i) && risk(p, i, 0) < 600000 && strongest(p, s, i) > 2) continue; // a capital is not emptied
    for (const m of nearOf(p, i)) {
      if (p.owner[m] === s || stands(p, m) || spared(p, s, m)) continue;
      const o = odds(p, i, m);
      if (o < (goal <= 2 ? Math.min(floor, 400000) : floor)) continue;
      // attack from where the rest of the strength is least needed
      const spare = nearOf(p, i).some((x) => x !== m && p.owner[x] !== s) ? 0 : 25;
      const v = Math.floor((worth(p, s, m) * o) / MILLION) + spare + dice.below(noise);
      ranks?.push([v, { do: "attack", from: i, to: m, roll: "all" }]);
      if (v > score) { score = v; pick = { do: "attack", from: i, to: m, roll: "all" }; }
    }
  }
  return pick;
}

function occupy(p) {
  const s = p.seat, { from, to } = p.pend, n = p.str[from] - 1, open = (i) => nearOf(p, i).some((m) => p.owner[m] !== s);
  if (p.caps && p.caps[s] === from && strongest(p, s, from)) return Math.max(0, Math.min(n, p.str[from] - strongest(p, s, from) - 1));
  if (!open(from)) return n;
  if (!open(to)) return 0;
  const [there] = best({ ...p, str: p.str.map((v, i) => (i === to ? v + n : v)) }, s, to, 0, 500000), [here] = best(p, s, from, 0, 500000);
  if (there === 0 && here === 0) return strongest(p, s, to) >= strongest(p, s, from) ? n : 0;
  return there >= here ? n : 0;
}

/** The last move: bring the largest idle strength towards the border that needs it. */
function move(p) {
  const s = p.seat, b = boardOf(p), near = p.event === "storm" ? b.dry : b.near, open = (i) => near[i].some((m) => p.owner[m] !== s), mine = mineOf(p);
  const idle = mine.filter((i) => !open(i) && p.str[i] > 1);
  if (!idle.length) return null;
  const from = idle.reduce((a, c) => (p.str[c] > p.str[a] ? c : a)), d = steps(near, [from], (m) => p.owner[m] === s);
  const ends = mine.filter((i) => open(i) && d[i] > 0);
  if (!ends.length) return null;
  const need = (i) => strongest(p, s, i) - p.str[i], to = ends.reduce((a, c) => (need(c) > need(a) ? c : a));
  return { do: "move", from, to, n: p.str[from] - 1 };
}

function* plan(p, dice, tier) {
  if (tier === "random") {
    const all = banners.moves(p);
    if (p.phase === "attack") {
      const fights = all.filter((m) => m.do === "attack");
      return fights.length && dice.below(4) ? dice.pick(fights) : all[0];
    }
    return dice.pick(all);
  }
  // the lesson's bot ("gentle", not offered at the table): it plays as easy, strikes nobody in round 1, then takes at most one province a turn, and only on good odds
  const gentle = tier === "gentle", noise = tier === "easy" || gentle ? 160 : 6, floor = gentle ? 700000 : tier === "easy" ? 420000 : 600000;
  if (gentle && p.phase === "attack" && (p.round < 2 || p.took)) return move(p) || { do: "end" };
  if (p.phase === "claim") return claim(p, dice);
  if (p.phase === "block") return block(p);
  if (p.phase === "capital") return capital(p);
  if (p.phase === "place") {
    const sets = setsOf(p, p.seat);
    if (sets.length) return { do: "trade", cards: sets.reduce((a, c) => (setWorth(p, p.seat, c) > setWorth(p, p.seat, a) ? c : a)) };
  }
  if (p.phase === "place" || p.phase === "setup") return place(p, dice, noise);
  yield;
  if (p.phase === "occupy") return { do: "occupy", n: tier === "easy" || gentle ? p.str[p.pend.from] - 1 : occupy(p) };
  return attack(p, dice, noise, floor) || move(p) || { do: "end" };
}

// ---- the hard bot: it plans a whole march, not one fight at a time, and counts the thin places it leaves behind ----
const H = { floor: 600000, deep: 5, bare: 30, least: 20, trail: 40 }; // the least chance it will march on, how many fights ahead it looks, what an outmatched stopping place costs for each strength short, the least a march must be worth, and what each strength of the strongest foe beside a place it leaves with one costs (the march's wake)
/** The best march from a place with `force` able to attack: each fight's worth by the chance of getting that far, less what is left open where it stops. Returns [value, first target]. `q` is a scratch position and is put back as it was. */
function march(q, s, from, force, deep) {
  let top = 0, to = -1;
  for (const m of nearOf(q, from)) {
    if (q.owner[m] === s || stands(q, m) || spared(q, s, m)) continue;
    const o = odds(q, from, m, force);
    if (o < H.floor) continue;
    const left = force - Math.floor((toll(q, from, m, force) + 500) / 1000), w = worth(q, s, m), was = q.owner[m], had = q.str[m];
    if (left < 1) continue;
    q.owner[m] = s; q.str[m] = left;
    const on = deep > 1 && left > 1 ? march(q, s, m, left - 1, deep - 1)[0] : 0, open = on ? 0 : H.bare * Math.max(0, strongest(q, s, m) - left);
    const behind = H.trail * Math.min(8, Math.max(0, strongest(q, s, from) - 1));
    q.owner[m] = was; q.str[m] = had;
    const v = Math.floor((o * (w + on - open - behind)) / MILLION);
    if (v > top) { top = v; to = m; }
  }
  return [top, to];
}
const scratch = (p) => ({ ...p, owner: [...p.owner], str: [...p.str] });
function* hard(p, dice) {
  const s = p.seat, q = scratch(p), mine = mineOf(p);
  if (["claim", "setup", "block", "capital"].includes(p.phase) || (p.phase === "place" && setsOf(p, s).length)) return yield* plan(p, dice, "normal");
  if (p.phase === "place") {
    const usual = place(p, dice, 6);
    if (usual.do !== "place") return usual;
    let at = usual.at, top = -1;
    for (const i of mine) {
      if (!nearOf(p, i).some((m) => p.owner[m] !== s)) continue;
      let [v] = march(q, s, i, p.str[i] - 1 + p.left, H.deep);
      const own = p.caps && p.caps[s] === i ? 320 : 0;
      if (strongest(p, s, i) > p.str[i] || own) v += Math.floor(((worth(p, s, i) + own) * Math.max(0, risk(p, i, 0) - risk(p, i, p.left))) / MILLION);
      v += dice.below(4);
      if (v > top) { top = v; at = i; }
    }
    return { do: "place", at, n: p.left };
  }
  yield;
  if (p.phase === "occupy") {
    const { from, to } = p.pend, n = p.str[from] - 1;
    if (p.caps && p.caps[s] === from) return { do: "occupy", n: occupy(p) };
    q.str[to] += n; q.str[from] -= n;
    const [there] = march(q, s, to, q.str[to] - 1, H.deep);
    q.str[to] -= n; q.str[from] += n;
    const [here] = march(q, s, from, n, H.deep);
    return { do: "occupy", n: there || here ? (there >= here ? n : 0) : occupy(p) };
  }
  if (p.rule.opening === "truce" && p.round === 1) return move(p) || { do: "end" };
  let pick = null, top = H.least;
  for (const i of mine) {
    if (p.str[i] < 2) continue;
    if (p.caps && p.caps[s] === i && p.str[i] < 2 * strongest(p, s, i) && risk(p, i, 0) < 600000 && strongest(p, s, i) > 2) continue;
    const [v, to] = march(q, s, i, p.str[i] - 1, H.deep);
    if (to >= 0 && v + dice.below(4) > top) { top = v; pick = { do: "attack", from: i, to, roll: "all" }; }
  }
  return pick || move(p) || { do: "end" };
}

/** Choose a move a little at a time. `dice` breaks ties and drives random. */
export function* thinking(p, dice, tier = "normal") {
  const want = yield* (tier === "hard" ? hard(p, dice) : plan(p, dice, tier)), all = banners.moves(p);
  if (want.n === undefined) return want;
  // amounts are offered in steps when there are many: take the nearest one that is offered
  const same = all.filter((m) => m.do === want.do && m.at === want.at && m.from === want.from && m.to === want.to);
  return same.reduce((a, b) => (Math.abs(b.n - want.n) < Math.abs(a.n - want.n) ? b : a));
}

export function choose(p, dice, tier) {
  const t = thinking(p, dice, tier);
  for (;;) { const s = t.next(); if (s.done) return s.value; }
}
