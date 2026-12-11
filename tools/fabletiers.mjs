// SPDX-License-Identifier: AGPL-3.0-or-later
// How a first game of Shanty of the Shores goes for a newcomer, measured with scripted players on the game Play starts (Traditional,
// two seats, a medium round island), and how fair the seats are with bots on both. Played on the rules alone, seeded, so the
// same command always gives the same numbers.
//   node tools/fabletiers.mjs players [--games 200] [--tiers gentle,easy,normal] [--who newcomer,taught] [--first 0,1] [--workers 8]
//   node tools/fabletiers.mjs seats [--games 1000] [--tiers normal] [--workers 8]
// Players (each plays seat 0 or seat 1, as --first says: 0 is Azure, who moves first in round 1; 1 strikes first after the truce):
//   newcomer  what the lesson taught before 0.10.7: each ready unit makes the step the panel offers first, when that takes or
//             claims land and the "After" line is not red; each village buys a scout on the first hex the list offers it, when
//             that takes or claims land, while what it earns still pays its wages; in the truce, two scouts on the border.
//   taught    the newcomer, and what the lesson now asks for: join two units, or buy a scout onto one, when the joined unit could
//             take a guarded hex next to it; and when the bot moves twice next, spend what is left on scouts that guard the border.
// A seat row passes when the two seats' wins are within 10 points.
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { availableParallelism } from "node:os";
import { pathToFileURL } from "node:url";
import { chance, createMatch, seedState } from "../src/core/index.js";
import { NONE, act, beats, boardOf, cellsOf, defence, fable, landOf, territories, topOf, upcoming } from "../src/games/fable/rules.js";
import { choose } from "../src/games/fable/bot.js";

/** The game Play starts: Traditional at the fewest seats and the shortest length (site/table.js `quick`). */
export const PLAY = { style: "classic", seats: 2, rounds: 10 };
const roll = (text) => chance(seedState(text));
const takes = (p, m) => m.to !== undefined && p.owner[m.to] !== p.seat;
/** The move panel's order (site/fable.js `worth`): takes first, villages first among them, then the weakest. */
const verb = (p, m) => (m.do === "fort" || m.do === "farm" ? 5 : p.owner[m.to] !== p.seat ? (p.owner[m.to] === NONE ? 1 : 0) : p.unit[m.to] ? 3 : p.tree[m.to] ? 2 : 4);
const worth = (p, m) => verb(p, m) * 100 - (p.hall[m.to] ? 60 : 0) - (p.owner[m.to] !== NONE && p.owner[m.to] !== p.seat ? p.unit[m.to] * 10 : 0);
const sorted = (p, list) => [...list].sort((a, b) => worth(p, a) - worth(p, b) || a.to - b.to);
/** The "After" line: the territory the move leaves, and whether it shows red. */
function after(p, m) {
  const q = act(p, m).position, u = territories(q, p.seat).find((t) => t.cells.includes(m.to));
  return { u, red: !!u && u.purse + u.net < 0 && u.cells.some((c) => q.unit[c]) };
}
/** Pays its way. The newcomer: not red, and earning its wages or with three turns of them in hand. Taught: earning its wages. */
const pays = (p, m, who = "newcomer") => { const { u, red } = after(p, m); return !red && (!u || u.net >= 0 || (who !== "taught" && u.purse >= -3 * u.net)); };
const rival = (p, c) => p.owner[c] !== NONE && p.owner[c] !== p.seat && !p.water[c];
const border = (p, c) => boardOf(p).near[c].some((m) => rival(p, m));
/** What the "After" line says besides money: the move takes a village or cuts their land. */
const bold = (p, m) => takes(p, m) && (p.hall[m.to] || act(p, m).events.some((e) => e.kind === "split"));

/** One action for a scripted player, or the end of its turn. `state` is kept through one turn. */
export function scripted(p, who, state) {
  const all = fable.moves(p), me = p.seat, from = (m) => (m.do === "move" ? `u${m.from}` : `h${m.hall}`), truce = p.round === 1 && p.rule.opening === "truce", taught = who === "taught";
  const by = new Map(), ok = (m) => pays(p, m, who);
  for (const m of all) if (m.to !== undefined) { const k = from(m); if (!by.has(k)) by.set(k, []); by.get(k).push(m); }
  const units = [...by].filter(([k]) => k[0] === "u"), halls = [...by].filter(([k]) => k[0] === "h");
  // taught: a move the panel says takes a village or cuts their land comes first
  if (taught) for (const [, list] of [...units, ...halls]) { const m = sorted(p, list).find((x) => bold(p, x) && ok(x)); if (m) return m; }
  // units: the step the panel offers first, when it takes land
  for (const [, list] of units) { const first = sorted(p, list)[0]; if (takes(p, first) && ok(first)) return first; }
  if (taught && !truce) {
    // join: two units, or a new scout onto one, that together beat a guarded hex beside the territory that nothing ready beats now
    const gs = new Map();
    for (const t of territories(p, me)) {
      const edge = new Set(t.cells.flatMap((c) => boardOf(p).near[c]).filter((c) => rival(p, c))), best = Math.max(0, ...t.cells.filter((c) => p.unit[c] && !p.moved[c]).map((c) => p.unit[c]));
      for (const c of t.cells) gs.set(c, { edge, best });
    }
    const helps = (at, now) => { const g = gs.get(at); return !!g && now <= topOf(p) && [...g.edge].some((c) => beats(p, now, defence(p, c)) && !beats(p, g.best, defence(p, c))); };
    for (const [k, list] of units) for (const m of sorted(p, list)) if (!takes(p, m) && p.unit[m.to] && !p.moved[m.to] && helps(m.to, p.unit[m.to] + p.unit[Number(k.slice(1))]) && ok(m)) return m;
    for (const [, list] of halls) for (const m of list) if (m.do === "raise" && !takes(p, m) && p.unit[m.to] && !p.moved[m.to] && helps(m.to, p.unit[m.to] + 1) && ok(m)) return m;
  }
  // villages: a scout on the first hex offered, when it takes land; in the truce, two on the border
  for (const [, list] of halls) {
    const buys = sorted(p, list.filter((m) => m.do === "raise"));
    if (!buys.length) continue;
    if (truce) {
      if ((state.bought || 0) >= 2) continue; // the newcomer buys two scouts in the truce; taught, it then guards the border below
      const m = buys.find((x) => !p.unit[x.to] && border(p, x.to) && defence(p, x.to) < 1) || buys[0];
      if (ok(m)) { state.bought = (state.bought || 0) + 1; return m; }
      continue;
    }
    if (takes(p, buys[0]) && ok(buys[0])) return buys[0];
  }
  // taught, defend: what is left stands on the open border, as the lesson and the tips ask
  if (taught) {
    for (const [, list] of halls) {
      const m = sorted(p, list.filter((x) => x.do === "raise" && !p.unit[x.to] && !takes(p, x) && border(p, x.to) && defence(p, x.to) < 1))[0];
      if (m && ok(m)) return m;
    }
  }
  return { do: "end" };
}

/** One game, a scripted player against a bot. Returns whether it won, how long it took, and what the bot took first. */
export function playOne({ who, tier, first = 0, i, options = PLAY }) {
  const seed = `fable tiers ${who} ${tier} ${first} ${i}`, m = createMatch(fable, { seed, options }), rules = roll(`rules/${seed}`), bots = roll(`bots/${seed}`);
  let p = m.position, state = {}, turn = -1, n = 0, firstHit = -1, before = -1;
  const me = first, out = { won: false, rounds: 0, why: "", hit: 0, half: -1, startCoin: [0, 1].map((s) => territories(p, s).reduce((x, t) => x + t.purse, 0)) };
  while (fable.turn(p) !== null) {
    if (++n > 20000) throw new Error(`no end: ${seed}`);
    const s = fable.turn(p);
    if (s === me && turn !== p.round * 10 + p.step) { turn = p.round * 10 + p.step; state = {}; if (firstHit < 0 && p.round > 1) { firstHit = before - cellsOf(p, me); out.hit = firstHit; } }
    if (s !== me && before < 0 && p.round === 1) before = cellsOf(p, me);
    const mv = s === me ? scripted(p, who, state) : choose(p, bots, tier);
    p = fable.apply(p, structuredClone(mv), rules).position;
    if (out.half < 0 && cellsOf(p, me) * 2 <= landOf(p) / 2) out.half = p.round;
  }
  out.won = p.over.winners.length === 1 && p.over.winners[0] === me;
  out.rounds = p.round;
  out.why = p.over.why;
  return out;
}

/** One game with the bot on both seats. */
export function seatGame({ tier, i, options = PLAY }) {
  const seed = `fable seats ${tier} ${i}`, m = createMatch(fable, { seed, options }), rules = roll(`rules/${seed}`), bots = roll(`bots/${seed}`);
  let p = m.position;
  while (fable.turn(p) !== null) p = fable.apply(p, structuredClone(choose(p, bots, tier)), rules).position;
  return { winners: p.over.winners, rounds: p.round };
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const pc = (n, d) => `${((100 * n) / Math.max(1, d)).toFixed(1)}%`;

async function pool(jobs, workers) {
  const out = Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(workers, jobs.length) }, () => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url));
    const give = () => { if (next < jobs.length) { const k = next++; w.once("message", (r) => { out[k] = r; give(); }); w.postMessage(jobs[k]); } else { w.terminate(); done(); } };
    w.on("error", fail);
    give();
  })));
  return out;
}

if (!isMainThread) parentPort.on("message", (job) => parentPort.postMessage(job.kind === "seats" ? seatGame(job) : playOne(job)));
else if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2), arg = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d), mode = argv[0] || "players";
  const games = Number(arg("--games", mode === "seats" ? 1000 : 200)), workers = Number(arg("--workers", Math.max(1, Math.floor(availableParallelism() / 4)))), t0 = Date.now();
  if (mode === "players") {
    const tiers = arg("--tiers", "gentle,easy,normal").split(","), whos = arg("--who", "newcomer,taught").split(","), firsts = arg("--first", "0,1").split(",").map(Number);
    console.log(`Rules version ${fable.version}, ${JSON.stringify(PLAY)}`);
    console.log("| Player | Seat | Bot | Games | Won | Median rounds | Land lost before its first attack (median) | Down to a quarter of the island (median round) |");
    console.log("|---|---|---|---|---|---|---|---|");
    for (const who of whos) for (const first of firsts) for (const tier of tiers) {
      const rs = await pool(Array.from({ length: games }, (_, i) => ({ who, tier, first, i })), workers), won = rs.filter((r) => r.won), low = rs.filter((r) => r.half >= 0);
      console.log(`| ${who} | ${first ? "second" : "first"} | ${tier} | ${games} | ${pc(won.length, games)} | ${median(rs.map((r) => r.rounds))} | ${median(rs.map((r) => r.hit))} | ${low.length ? `${pc(low.length, games)}, round ${median(low.map((r) => r.half))}` : "-"} |`);
    }
  } else {
    for (const tier of arg("--tiers", "normal").split(",")) {
      const rs = await pool(Array.from({ length: games }, (_, i) => ({ kind: "seats", tier, i })), workers), wins = [0, 0];
      let ties = 0;
      for (const r of rs) if (r.winners.length > 1) ties++; else wins[r.winners[0]]++;
      const gap = Math.abs(wins[0] - wins[1]) * 100 / games;
      console.log(`Rules version ${fable.version}, ${tier} v ${tier}, ${games} games: first seat ${pc(wins[0], games)}, second ${pc(wins[1], games)}, ties ${ties}; gap ${gap.toFixed(1)} points${gap > 10 ? ", OVER 10" : ""}; median ${median(rs.map((r) => r.rounds))} rounds`);
    }
  }
  console.error(`${Math.round((Date.now() - t0) / 1000)} s`);
}
