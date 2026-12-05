// SPDX-License-Identifier: AGPL-3.0-or-later
// The seat table: bots against bots, many games for every game, rule set (Traditional, Capo) and seat count the rules
// offer, and how often each seat wins. A seat count passes when its best and worst seats are within 10 points.
// Real-time Inch has one player and many nations, so there the table is by spawn slot (the order nations are placed in);
// slot 0 is the player, played by the bot that only lets the clock run, and is left out of the spread.
// node tools/fair.mjs                       every game, 1,000 games a seat count, on every core but one
// node tools/fair.mjs fable glass --games 200 --style ours --seats 2,3 --workers 8 --out table.md
// node tools/fair.mjs fable --style classic --seats 6 --part 2/3 --json b.json   one third of a row, to add up later with
// node tools/fair.mjs --merge a.json b.json c.json --out table.md
// node tools/fair.mjs banners --style classic --seats 4 --games 100 --tiers hard,normal,normal,normal   bots of different
//                                           strength: game n seats them turned round by n, and wins are counted by bot, not seat
// node tools/fair.mjs tile --order          wins by place in the turn order rather than by seat, for a game whose first seat is drawn
// node tools/fair.mjs banners --style ours --with events,secrets   expansions switched on (a game's on/off options)
// node tools/fair.mjs inch --style ours --with match=standard     or an option set to one of its values (inch: the Ages' Standard clock)
// Exit code 1 when any spread is over 10 points. Games are played on the rules alone (as test/fixtures/bots.js `direct`
// does), seeded "fair <game> <rules> <seats> <n>", so the same command always gives the same table.
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { availableParallelism } from "node:os";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createMatch, chance, seedState } from "../src/core/index.js";
import { banners } from "../src/games/banners/rules.js";
import { choose as bannersBot } from "../src/games/banners/bot.js";
import { fable } from "../src/games/fable/rules.js";
import { choose as fableBot } from "../src/games/fable/bot.js";
import { glass } from "../src/games/glass/rules.js";
import { choose as glassBot } from "../src/games/glass/bot.js";
import { inch } from "../src/games/inch/rules.js";
import { choose as inchBot } from "../src/games/inch/bot.js";
import { margins } from "../src/games/margins/rules.js"; // margins hook: early and unlisted, but measured like the others
import { choose as marginsBot } from "../src/games/margins/bot.js";
// tile hook: Hedge and Highway in the seat table
import { tile } from "../src/games/tile/rules.js";
import { choose as tileBot } from "../src/games/tile/bot.js";
// stacking hook: the stacking game, played only when named (node tools/fair.mjs stacking): its Traditional games run long
import { stacking } from "../src/games/stacking/rules.js";
import { choose as stackingBot } from "../src/games/stacking/bot.js";

export const GAMES = { banners: [banners, bannersBot], fable: [fable, fableBot], glass: [glass, glassBot], inch: [inch, inchBot], margins: [margins, marginsBot], stacking: [stacking, stackingBot], tile: [tile, tileBot] }; // tile hook
const NAMED = ["stacking"]; // stacking hook
export const STYLES = { classic: "Traditional", ours: "Capo" };
export const LINE = 10; // points between the best and worst seat
const CAP = 20000, CHUNK = 20;

/** An expansion to switch on ("events"), or an option and its value ("match=standard"), as [key, value]. */
const withOf = (x) => (x.includes("=") ? [x.split("=")[0], x.split("=")[1]] : [x, true]);
/** One game, bots on every seat. Returns the winners, its length (rounds, or ticks in real time) and why it ended. */
// with: expansions switched on. They join the seed, so a row without them keeps the games it always had.
// tiers: one bot level for each seat, turned round by one seat each game; winners are then counted by place in that list
export function playOne(name, style, seats, i, order = false, extra = [], tiers = null) {
  const [game, choose] = GAMES[name], seed = `fair ${name} ${style} ${seats} ${i}${extra.length ? ` with ${extra.join(",")}` : ""}`;
  let p = createMatch(game, { seed, options: { style, seats, ...Object.fromEntries(extra.map(withOf)) } }).position;
  const rules = chance(seedState("fair rules/" + seed)), bots = chance(seedState("bots/" + seed));
  for (let n = 0; game.turn(p) !== null; n++) {
    if (n > CAP) throw new Error(`no end after ${CAP} moves: ${seed}`);
    p = game.apply(p, structuredClone(choose(p, bots, tiers ? tiers[(p.seat + i) % seats] : "normal")), rules).position;
  }
  const r = game.result(p);
  if (tiers) return { winners: r.winners.map((w) => (w + i) % seats), length: p.round, why: r.why };
  // --order: wins by place in the turn order (0 moved first), for a game that draws its first seat (p.first)
  return { winners: order && p.first >= 0 ? r.winners.map((w) => (w - p.first + seats) % seats) : r.winners, length: p.live ? p.tick : p.round, why: r.why };
}

/** A run of games: wins by seat, ties, lengths, reasons, and the time it took. */
export function run({ name, style, seats, from, count, slots, order, extra = [], tiers = null }) {
  const t = process.hrtime.bigint(), wins = Array(slots).fill(0), lengths = [], why = {};
  let ties = 0;
  for (let i = from; i < from + count; i++) {
    const r = playOne(name, style, seats, i, order, extra, tiers);
    if (r.winners.length > 1) ties++; else wins[r.winners[0]]++;
    lengths.push(r.length);
    why[r.why] = (why[r.why] || 0) + 1;
  }
  return { wins, ties, lengths, why, ms: Number((process.hrtime.bigint() - t) / 1000000n) };
}

/** The rows to play: each rule set and seat count the rules offer, or one row of slots for a real-time game. */
export function plan(names, { styles = Object.keys(STYLES), seats = null, order = false, extra = [], tiers = null } = {}) {
  const rows = [];
  for (const name of names) {
    const [game] = GAMES[name], offered = game.options.seats.values;
    for (const x of extra) { const [k, v] = withOf(x); if (!game.options[k]?.values?.includes(v)) throw new Error(x.includes("=") ? `${name} has no option value "${x}" to set` : `${name} has no expansion "${x}" to switch on`); }
    for (const style of styles.filter((s) => game.options.style.values.includes(s))) {
      const probe = createMatch(game, { seed: "probe", options: { style, seats: offered[0], ...Object.fromEntries(extra.map(withOf)) } }).position;
      if (probe.live) rows.push({ name, style, seats: offered[0], slots: probe.troops.length, live: true, extra });
      else for (const n of offered.filter((x) => (tiers ? x === tiers.length : !seats || seats.includes(x)))) rows.push({ name, style, seats: n, slots: n, live: false, order, extra, tiers });
    }
  }
  return rows;
}

/** Plays every row over a pool of workers and adds up the parts. */
export async function table(rows, { games = 1000, workers = Math.max(1, availableParallelism() - 1), part = [1, 1], each = () => {} } = {}) {
  // part [k, n]: only every nth run of games, from the kth, so that one long row can be shared out over several machines
  const jobs = rows.flatMap((row, k) => Array.from({ length: Math.ceil(games / CHUNK) }, (_, c) => ({ k, ...row, from: 1 + c * CHUNK, count: Math.min(CHUNK, games - c * CHUNK) })).filter((_, c) => c % part[1] === part[0] - 1));
  const sums = rows.map((row, k) => { const mine = jobs.filter((j) => j.k === k); return { ...row, games: mine.reduce((s, j) => s + j.count, 0), wins: Array(row.slots).fill(0), ties: 0, lengths: [], why: {}, ms: 0, left: mine.length }; });
  if (jobs.length) await new Promise((done, fail) => {
    let next = 0, open = 0;
    const give = (w) => { if (next < jobs.length) { open++; w.postMessage(jobs[next++]); } else w.terminate(); };
    for (let n = 0; n < Math.min(workers, jobs.length); n++) {
      const w = new Worker(new URL(import.meta.url));
      w.on("message", ({ k, r }) => {
        const s = sums[k];
        r.wins.forEach((x, i) => { s.wins[i] += x; });
        Object.assign(s, { ties: s.ties + r.ties, ms: s.ms + r.ms, left: s.left - 1 });
        s.lengths.push(...r.lengths);
        for (const [y, c] of Object.entries(r.why)) s.why[y] = (s.why[y] || 0) + c;
        if (!s.left) each(sums[k]);
        if (!--open && next >= jobs.length) done();
        give(w);
      });
      w.on("error", fail);
      give(w);
    }
  });
  return sums.filter((s) => s.games).map(judge);
}

/** Parts played apart (--json from each --part), added up into one table. */
export function merge(parts) {
  const by = new Map();
  for (const r of parts) {
    const k = `${r.name}|${r.style}|${(r.extra || []).join(",")}|${r.seats}`, s = by.get(k) || by.set(k, { ...r, games: 0, wins: r.wins.map(() => 0), ties: 0, lengths: [], why: {}, ms: 0 }).get(k);
    r.wins.forEach((x, i) => { s.wins[i] += x; });
    Object.assign(s, { games: s.games + r.games, ties: s.ties + r.ties, ms: s.ms + r.ms });
    s.lengths.push(...r.lengths);
    for (const [y, c] of Object.entries(r.why)) s.why[y] = (s.why[y] || 0) + c;
  }
  return [...by.values()].map(judge);
}

/** Shares, the spread between best and worst seat, and its 95% margin for sampling error. */
export function judge(s) {
  const pc = (x) => (100 * x) / s.games, share = s.wins.map(pc), counted = s.live ? share.slice(1) : share;
  const hi = Math.max(...counted), lo = Math.min(...counted), a = hi / 100, b = lo / 100;
  const margin = 196 * Math.sqrt(Math.max(0, a + b - (a - b) ** 2) / s.games), spread = hi - lo, sorted = [...s.lengths].sort((x, y) => x - y);
  const verdict = spread <= LINE ? (spread + margin > LINE ? "pass, near the line" : "pass") : spread - margin > LINE ? "FAIL" : "FAIL, within sampling error";
  return { ...s, share, spread, margin, median: sorted[Math.floor(sorted.length / 2)], verdict, pass: spread <= LINE };
}

const one = (x) => x.toFixed(1);
export function markdown(rows) {
  const out = [`| Game | Rules | Seats | Games | Wins by ${rows.some((r) => r.tiers) ? `bot (${rows.find((r) => r.tiers).tiers.join(", ")})` : rows.some((r) => r.order) ? "place in the turn order" : "seat"}, % | Ties, % | Spread, points | 95% margin | Median length | CPU s | Verdict |`, "|---|---|---|---|---|---|---|---|---|---|---|"];
  for (const r of rows) {
    const wins = r.live ? `player ${one(r.share[0])}; slots 1 to ${r.slots - 1}: ${r.share.slice(1).map(one).join(" / ")}` : r.share.map(one).join(" / ");
    out.push(`| ${r.name} | ${STYLES[r.style]}${r.extra?.length ? ` with ${r.extra.join(", ")}` : ""} | ${r.live ? `${r.slots} nations` : r.seats} | ${r.games} | ${wins} | ${one((100 * r.ties) / r.games)} | ${one(r.spread)} | ±${one(r.margin)} | ${r.median} ${r.live ? "ticks" : "rounds"} | ${Math.round(r.ms / 1000)} | ${r.verdict} |`);
  }
  return out.join("\n");
}

if (!isMainThread) parentPort.on("message", (job) => parentPort.postMessage({ k: job.k, r: run(job) }));
else if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2), arg = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : null), t = Date.now();
  const names = argv.filter((a, i) => GAMES[a] && !String(argv[i - 1]).startsWith("--")), games = Number(arg("--games") || 1000);
  const rows = plan(names.length ? names : Object.keys(GAMES).filter((n) => !NAMED.includes(n)), { styles: arg("--style") ? [arg("--style")] : undefined, seats: arg("--seats") ? arg("--seats").split(",").map(Number) : null, order: argv.includes("--order"), extra: arg("--with") ? arg("--with").split(",") : [], tiers: arg("--tiers") ? arg("--tiers").split(",") : null });
  const part = (arg("--part") || "1/1").split("/").map(Number), each = (r) => console.error(`${r.name} ${r.style}${r.extra?.length ? `+${r.extra.join("+")}` : ""} ${r.live ? "slots" : r.seats}: ${Math.round(r.ms / 1000)} CPU s`);
  const done = argv.includes("--merge") ? merge(argv.filter((a) => a.endsWith(".json") && a !== arg("--json")).flatMap((f) => JSON.parse(readFileSync(f, "utf8")))) : await table(rows, { games, part, workers: Number(arg("--workers") || 0) || undefined, each });
  const text = `${markdown(done)}\n\n${done.filter((r) => !r.pass).length} of ${done.length} over the ${LINE}-point line. Wall time ${Math.round((Date.now() - t) / 1000)} s.`;
  console.log(text);
  if (arg("--out")) writeFileSync(arg("--out"), text + "\n");
  if (arg("--json")) writeFileSync(arg("--json"), JSON.stringify(done.map(({ share, spread, margin, median, verdict, pass, left, ...r }) => r)));
  process.exitCode = done.every((r) => r.pass) ? 0 : 1;
}
