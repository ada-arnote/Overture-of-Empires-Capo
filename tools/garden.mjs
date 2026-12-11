// SPDX-License-Identifier: AGPL-3.0-or-later
// The garden game's own series (early, not public): bots against bots, many games of one rule set, and what happened.
// Wins by seat (a shared garden counts as a tie), how many games a ring ended and how many the count, how long they ran
// (turns each), how often the second gardener swapped, and how the first gardener fared after a swap and without one.
// node tools/garden.mjs                                   Capo, normal bots, 1,000 games on every core but one
// node tools/garden.mjs --style classic --games 400 --tiers hard,hard
// node tools/garden.mjs --style custom --set size=4,sowing=rim,reach=2,limit=24,score=points,span=4
// node tools/garden.mjs --ladder hard,normal --games 200   the first tier against the second, half the games each way round
// node tools/garden.mjs --style classic --games 200      Traditional: the fan rule set on its own board (grid.js)
// node tools/garden.mjs --set swap=false --open 1          the first sow on one kind of opening (0 a corner of the rim, 1 and 2 along an edge): the book's rows
// Games are seeded "garden <rules> <n>", so the same command always gives the same numbers.
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { availableParallelism } from "node:os";
import { pathToFileURL } from "node:url";
import { chance, createMatch, seedState } from "../src/core/index.js";
import { SWITCHES, garden, step } from "../src/games/garden/rules.js";
import { choose, openingOf } from "../src/games/garden/bot.js";

const CHUNK = 10, CAP = 2000;
/** Custom switches from "key=value,key=value", each read as the type of its normal value. */
export function settings(text = "") {
  const out = {};
  for (const pair of text.split(",").filter(Boolean)) {
    const [k, v] = pair.split("="), normal = SWITCHES[k]?.normal;
    if (normal === undefined) throw new Error(`no switch ${k}`);
    out[k] = typeof normal === "number" && v !== "kind" ? Number(v) : typeof normal === "boolean" && (v === "true" || v === "false") ? v === "true" : v;
  }
  return out;
}

/** One game. tiers: the bot for each seat. Returns who won, why, its length in turns each, and the swap. */
export function playOne({ style, set, tiers, i, tag, open = null }) {
  const seed = `garden ${tag} ${i}`, options = { style, ...(style === "custom" ? { ...Object.fromEntries(Object.entries(SWITCHES).map(([k, v]) => [k, v.normal])), ...set } : set) }; // a set rule set takes only the switches it offers (Traditional: pieces)
  let p = createMatch(garden, { seed, options }).position, swapped = false, first = 0;
  const bots = chance(seedState("bots/" + seed));
  for (let n = 0; !p.over; n++) {
    if (n > CAP) throw new Error(`no end after ${CAP} moves: ${seed}`);
    // --open k: the first sow is made on an opening of that kind (the book's rows), the rest as the bot likes
    const m = p.done === 0 && open !== null ? bots.pick(garden.moves({ ...p, rule: { ...p.rule, opening: "any" } }).filter((x) => openingOf(p, x.to) === open)) : choose(p, bots, tiers[p.seat]);
    if (m.do === "swap") swapped = true;
    if (p.grid) { if (m.do === "open") first = m.kind; } // Traditional's board: the opening is the bloom chosen
    else if (p.done === 0) first = m.to;
    p = p.grid ? garden.apply(p, m).position : step(p, m).position;
  }
  return { winners: p.over.winners, ring: /ring/.test(p.over.why), turns: Math.min(p.round, p.rounds), swapped, open: open ?? (p.grid ? first : openingOf(createMatch(garden, { seed, options }).position, first)) };
}

export function run(job) {
  const out = [];
  for (let i = job.from; i < job.from + job.count; i++) {
    // a ladder plays each tier on each seat in turn
    const flip = job.ladder && i % 2 === 1, tiers = flip ? [...job.tiers].reverse() : job.tiers, r = playOne({ ...job, tiers, i });
    out.push({ ...r, flip });
  }
  return out;
}

const pc = (x, n) => `${((100 * x) / Math.max(1, n)).toFixed(1)}%`;
/** The numbers for a list of games. */
export function sum(games, ladder = false) {
  const n = games.length, one = (f) => games.filter(f).length, sorted = games.map((g) => g.turns).sort((a, b) => a - b);
  const won = (s) => one((g) => g.winners.length === 1 && g.winners[0] === s), tie = one((g) => g.winners.length > 1);
  const lines = [];
  if (ladder) {
    const first = one((g) => g.winners.length === 1 && g.winners[0] === (g.flip ? 1 : 0));
    lines.push(`first tier wins ${pc(first, n)}, ties ${pc(tie, n)}`);
  } else lines.push(`first gardener ${pc(won(0), n)}, second ${pc(won(1), n)}, shared ${pc(tie, n)}`);
  const sw = games.filter((g) => g.swapped), kept = games.filter((g) => !g.swapped);
  lines.push(`ring ${pc(one((g) => g.ring), n)}, count at the limit ${pc(one((g) => !g.ring), n)}; turns each: median ${sorted[n >> 1]}, quartiles ${sorted[n >> 2]} to ${sorted[(3 * n) >> 2]}`);
  if (!ladder) lines.push(`by a ring: first ${pc(one((g) => g.ring && g.winners[0] === 0), n)}, second ${pc(one((g) => g.ring && g.winners[0] === 1), n)}; at the limit: first ${pc(one((g) => !g.ring && g.winners.length === 1 && g.winners[0] === 0), n)}, second ${pc(one((g) => !g.ring && g.winners.length === 1 && g.winners[0] === 1), n)}`);
  if (!ladder) {
    const kinds = [...new Set(games.map((g) => g.open))].sort((a, b) => a - b);
    lines.push(`openings: ${kinds.map((k) => { const o = games.filter((g) => g.open === k); return `${k}: ${o.length} games, swapped ${pc(o.filter((g) => g.swapped).length, o.length)}, the one who opened wins ${pc(o.filter((g) => g.winners.length === 1 && g.winners[0] === (g.swapped ? 1 : 0)).length, o.length)}`; }).join("; ")}`);
  }
  if (!ladder) lines.push(`swap taken ${pc(sw.length, n)}; first gardener wins ${pc(sw.filter((g) => g.winners.length === 1 && g.winners[0] === 0).length, sw.length)} after a swap, ${pc(kept.filter((g) => g.winners.length === 1 && g.winners[0] === 0).length, kept.length)} without`);
  return lines.join("\n");
}

/** Play the games over a pool of workers. */
export async function series({ style = "ours", set = {}, tiers = ["normal", "normal"], games = 1000, workers = Math.max(1, availableParallelism() - 1), ladder = false, open = null }) {
  const tag = `${open !== null ? `open ${open} ` : ""}${style}${Object.keys(set).length ? " " + Object.entries(set).map(([k, v]) => `${k}=${v}`).join(",") : ""}${ladder ? ` ladder ${tiers.join(" ")}` : tiers.join("") === "normalnormal" ? "" : ` ${tiers.join(" ")}`}`;
  const jobs = Array.from({ length: Math.ceil(games / CHUNK) }, (_, c) => ({ style, set, tiers, tag, ladder, open, from: 1 + c * CHUNK, count: Math.min(CHUNK, games - c * CHUNK) }));
  const all = [];
  await new Promise((done, fail) => {
    let next = 0, open = 0;
    const give = (w) => { if (next < jobs.length) { open++; w.postMessage(jobs[next++]); } else w.terminate(); };
    for (let k = 0; k < Math.min(workers, jobs.length); k++) {
      const w = new Worker(new URL(import.meta.url));
      w.on("message", (r) => { all.push(...r); if (!--open && next >= jobs.length) done(); give(w); });
      w.on("error", fail);
      give(w);
    }
  });
  return { tag, games: all };
}

if (!isMainThread) parentPort.on("message", (job) => parentPort.postMessage(run(job)));
else if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2), arg = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : null), t = Date.now();
  const ladder = arg("--ladder"), tiers = (ladder || arg("--tiers") || "normal,normal").split(",");
  const { tag, games } = await series({ style: arg("--style") || "ours", set: settings(arg("--set") || ""), tiers, games: Number(arg("--games") || 1000), workers: Number(arg("--workers") || 0) || undefined, ladder: !!ladder, open: arg("--open") === null ? null : Number(arg("--open")) });
  console.log(`${tag}: ${games.length} games, ${Math.round((Date.now() - t) / 1000)} s\n${sum(games, !!ladder)}`);
}
