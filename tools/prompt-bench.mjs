#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// The prompt-size bench: how many tokens a Capo turn sends, with no AI at all.
//
//   node tools/prompt-bench.mjs              50 turns of each built-in scenario below
//   node tools/prompt-bench.mjs --turns 10   fewer turns
//   node tools/prompt-bench.mjs --plain      the import trial's stand-in reply as it is (two events, no people)
//   node tools/prompt-bench.mjs --json       the numbers as JSON
//   node tools/prompt-bench.mjs --small      with the small-model limit (14,000 characters) in place of the default
//   node tools/prompt-bench.mjs --limit N    with a limit of N characters
//
// For each scenario a game is begun as the country with the most land neighbours (the heaviest prompt to write), and
// each turn the real turn prompt is built (src/story/turn.js worldPrompt, with the rules' own PLACES), two actions in
// the player's own words are given, and a stand-in AI answers (tools/import-trial.mjs standIn, with a person, a thread,
// more events and news added each turn unless --plain, so the story's memory grows as a real game's does). The rules
// close the turn. Tokens are counted with the app's own estimate (src/story/airun.js tokensOf), on the prompt and the
// style and tone the player chose (none here). Disputed land is placed by each area's box: near enough for a size.
// It prints, for each scenario, the mean, 95th percentile and largest turn prompt against the 8,000-token target and
// the 10,000 ceiling, which sections of the prompt are biggest, and what of the story's memory the prompt kept (era
// lines, people, threads: kept of those the game holds) at the last turn, with how many turns had to trim any of it.
// It exits 1 when any turn is over the ceiling.
// Nothing is sent anywhere.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closeTurn, jumpFrom, newWorldGame, readWorldReply, worldPrompt } from "../src/story/turn.js";
import { placesFor } from "../src/story/worldrules.js";
import { talkLines } from "../src/story/talk.js";
import { markTurn } from "../src/story/branches.js";
import { SCENARIOS, checkScenario, scenarioText } from "../src/story/scenarios.js";
import { PRESETS, madeWorld, staged } from "../src/story/presets.js";
import { layPresets } from "../src/story/overlay.js";
import { crossesLine } from "../src/story/line.js";
import { CEILING, TARGET, stats, tokensOf } from "../src/story/airun.js";
import { peopleLines, threadLines } from "../src/story/people.js";
import { standIn, storyMap } from "./import-trial.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** The scenarios benched: the clean slate, the three authored starts, an alternate history and an invented world. */
export const BENCHED = ["today", "late-2026", "nile-horn-2027", "cold-peace-2029", "althist-kaiser", "world-throne"];
export const ACTIONS = ["Raise the army's pay and drill the reserves.", "Send envoys to every neighbour to talk about trade.", "Build roads and a new port.",
  "Hold elections early to calm the cities.", "Spend on schools and hospitals.", "Ask the largest neighbour for a defence treaty.", "Crack down on smugglers at the border."];

/** The scripted player's two actions for turn t (from 0), in the player's own words: shared with tools/narrator-run.mjs. */
export const actionsFor = (t) => [ACTIONS[t % ACTIONS.length], ACTIONS[(t + 3) % ACTIONS.length]];

/** The real map, and every preset as the game lays it on that map. */
export function benchWorlds(root = ROOT) {
  const earth = JSON.parse(readFileSync(path.join(root, "maps", "world.json"), "utf8"));
  const disputes = JSON.parse(readFileSync(path.join(root, "maps", "disputes.json"), "utf8")).areas || [];
  const presets = PRESETS.map((p) => ({ ...p }));
  const onMap = new Set(earth.provinces.map((p) => p.country)), ids = new Set(earth.provinces.map((p) => p.id));
  layPresets(presets, { countries: earth.countries, provinces: earth.provinces }, (s) => { const r = checkScenario(s, (c) => onMap.has(c), (id) => ids.has(id)); return r.ok && crossesLine(scenarioText(r.scenario)).length ? { ok: false, why: "refused by the hard line" } : r; });
  return { earth, disputes, presets };
}
/** A scenario by id, staged as the game stages it, with the map it is played on. */
function scenarioOf(id, w) {
  const s = [...SCENARIOS, ...w.presets].find((x) => x.id === id);
  if (!s || s.broken) return null;
  const st = staged(s), made = st.world ? madeWorld(st.world) : null;
  return { s: st, world: made ? made.data : w.earth, disputes: made ? [] : w.disputes };
}
/** Disputed land near the player, as the game's DISPUTED LAND lines (by each area's box, not its shape). */
function disputeLines(world, areas, geo, me) {
  const near = new Set(); for (const id of world.provinces.map((p) => p.id).filter((id) => geo.owner(id) === me)) { near.add(id); for (const n of [...geo.neighbours(id), ...(geo.across(id) || [])]) near.add(n); }
  const out = [];
  for (const a of areas) {
    if (!/Claimed by/.test(a.note || "")) continue;
    const xs = [], ys = []; for (const r of a.rings || []) for (let i = 0; i + 1 < r.length; i += 2) { xs.push(r[i]); ys.push(r[i + 1]); }
    if (!xs.length) continue;
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const hit = [...near].filter((id) => { const l = geo.place(id)?.label; return l && l[0] >= x0 && l[0] <= x1 && l[1] >= y0 && l[1] <= y1; });
    if (hit.length) out.push(`- ${a.name}: ${a.note} Provinces: ${hit.join(", ")}`);
  }
  return out.slice(0, 12);
}
/** The fuller stand-in: the import trial's reply, with more events, news, a person and a thread, as a real AI writes. */
export function fuller(prompt, g, others, plain) {
  const base = standIn(prompt, g, others[0]).split("\n");
  if (plain) return base.join("\n");
  const t = g.turn, extra = others.slice(1, 4).map((c, i) => `EVENT: ${g.date} | ${c} | Its ministers argue over the budget for the coming season, and the papers take sides. Trade talks with its neighbours go on, slowly, number ${t}-${i}.`);
  return [...base.slice(0, 3), ...extra, base[3], `NEWS: A regional weekly | Turn ${t}: borders quiet | Traders report busy roads and calm ports along the frontier.`, base[4],
    `PERSON: Mara Ostrova ${t} | envoy | ${g.player} | Sent abroad in turn ${t} to talk about trade and the roads.`,
    `THREAD: Trade talks ${t % 9} | still open after turn ${t}, with no agreement yet`, "END"].join("\n");
}
/** The sections of a prompt by their headings, with their sizes in characters. */
export function sections(prompt) {
  const out = {}; let at = "OPENING";
  for (const line of prompt.split("\n")) {
    const m = /^([A-Z][A-Z ]{3,})(?: \(|$)/.exec(line);
    if (m) at = m[1].trim();
    else if (/^Reply with only these lines/.test(line)) at = "REPLY FORM";
    out[at] = (out[at] || 0) + line.length + 1;
  }
  return out;
}

const MEMORY = { eras: "CHRONICLE", people: "PEOPLE", threads: "THREADS" };
const ERA = /^- \d{4}-\d{2} to \d{4}-\d{2}, turns \d+ to \d+:/;
/**
 * What of the story's memory a prompt kept, read from the prompt itself: era lines under CHRONICLE, lines under PEOPLE
 * and THREADS, each against what the game holds (held: { eras, people, threads }). Returns { eras: [kept, held], ... }.
 */
export function keptOf(prompt, held) {
  const count = { eras: 0, people: 0, threads: 0 }; let at = "";
  for (const line of prompt.split(/\n/)) {
    const head = Object.entries(MEMORY).find(([, h]) => line.startsWith(`${h} (`));
    if (head) { at = head[0]; continue; }
    if (!line.startsWith("- ")) { if (line.trim()) at = ""; continue; }
    if (at === "eras" ? ERA.test(line) : at && !/^- (nobody yet|none yet)$/.test(line)) count[at]++;
  }
  return Object.fromEntries(Object.keys(MEMORY).map((k) => [k, [count[k], held[k]]]));
}
const heldOf = (g) => ({ eras: g.chron?.eras?.length || 0, people: peopleLines(g).length, threads: threadLines(g).length });

/**
 * A game of one scenario begun as the bench begins it: as the country with the most land neighbours. Returns
 * { sc, g, player, countries }, or null when the scenario is not found. Shared with tools/narrator-run.mjs.
 */
export function benchGame(id, w, seed = `b${id.replace(/[^a-z0-9]/g, "")}`) {
  const sc = scenarioOf(id, w);
  if (!sc) return null;
  const probe = newWorldGame("AAA", "nation", "bench", { scenario: sc.s }), pick = storyMap(sc.world, probe);
  const countries = [...new Set(sc.world.provinces.map((p) => pick.geo.owner(p.id)))].filter((c) => pick.held(c).length);
  const player = countries.map((c) => [c, pick.view.neighbours(c).length, pick.held(c).length]).sort((a, b) => b[1] - a[1] || b[2] - a[2] || (a[0] < b[0] ? -1 : 1))[0][0];
  const g = newWorldGame(player, "nation", seed, { scenario: sc.s }); // a seed of letters and digits: the turn code is read from it
  markTurn(g, "2026-12-01T00:00:00.000Z");
  return { sc, g, player, countries };
}
/** One turn's map, the prompt's world (as the game builds it) and the turn's end: { m, view, to }. */
export function benchView(b, limit = 0) {
  const { sc, g, player } = b, m = storyMap(sc.world, g), to = jumpFrom(g.date, { key: "1m" });
  const view = { ...m.view, places: placesFor(g, m.geo, m.geo.all), talk: talkLines(g, { name: m.view.name }), disputes: disputeLines(sc.world, sc.disputes, m.geo, player), ...(limit ? { limit } : {}) };
  return { m, view, to };
}
/** The other countries, nearest first, for the stand-in's events. */
export const othersOf = (b, view) => [...view.neighbours(b.player), ...view.across(b.player), ...b.countries.filter((c) => c !== b.player)].filter((c, i, a) => c !== b.player && a.indexOf(c) === i);

/**
 * n turns of one scenario. Returns { id, title, player, turns, tokens: [per turn], stats, sections: {mean chars},
 * kept: what the last turn's prompt kept of the memory, trimmed: how many turns' prompts left any of it out }.
 * limit: the prompt's limit in characters, as the game passes it (none: the default).
 */
export function benchScenario(id, n, w, { plain = false, limit = 0 } = {}) {
  const b = benchGame(id, w);
  if (!b) return { id, error: "not found, or broken" };
  const { sc, g, player } = b;
  const tokens = [], parts = {}; let kept = null, trimmed = 0;
  for (let t = 0; t < n; t++) {
    const { m, view, to } = benchView(b, limit);
    const actions = actionsFor(t);
    const prompt = worldPrompt(g, view, actions, to), system = ""; // no style or tone chosen
    tokens.push(tokensOf(prompt + system));
    kept = keptOf(prompt, heldOf(g));
    if (Object.values(kept).some(([k, h]) => k < h)) trimmed++;
    for (const [k, v] of Object.entries(sections(prompt))) parts[k] = (parts[k] || 0) + v;
    const others = othersOf(b, view);
    const r = readWorldReply(fuller(prompt, g, others, plain), g, m.known, to, false, m.codeOf);
    if (!r.matched || !r.events.length) return { id, error: `turn ${g.turn}: the stand-in's reply was not read` };
    closeTurn(g, r, m.geo, actions);
    markTurn(g, "2026-12-01T00:00:00.000Z");
  }
  const mean = Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, Math.round(v / n)]).sort((a, b) => b[1] - a[1]));
  return { id, title: sc.s.title, player, turns: n, tokens, stats: stats(tokens), sections: mean, last: tokens.at(-1), kept, trimmed };
}

/** The whole bench. Returns { ok, rows } (ok: no turn over the ceiling). */
export function bench({ turns = 50, ids = BENCHED, plain = false, limit = 0, root = ROOT } = {}) {
  const w = benchWorlds(root), rows = ids.map((id) => benchScenario(id, turns, w, { plain, limit }));
  return { ok: rows.every((r) => !r.error && r.stats.max <= CEILING), rows, target: TARGET, ceiling: CEILING, limit };
}
const where = (t) => (t > CEILING ? "OVER the ceiling" : t > TARGET ? "over the target" : "under the target");
/** The bench as plain lines. */
export function benchText(b) {
  const L = [`Turn prompts, tokens by the app's estimate (a token for every four characters). Target ${TARGET}, ceiling ${CEILING}.${b.limit ? ` Prompt limit ${b.limit} characters.` : ""}`, ""];
  for (const r of b.rows) {
    if (r.error) { L.push(`${r.id}: ${r.error}`, ""); continue; }
    const s = r.stats, big = Object.entries(r.sections).slice(0, 4).map(([k, v]) => `${k} ${tokensOf(v)}`).join(", ");
    L.push(`${r.title} (${r.id}), as ${r.player}, ${r.turns} turns: mean ${s.mean}, 95th percentile ${s.p95}, max ${s.max} (${where(s.max)}). First turn ${r.tokens[0]}, last ${r.last}.`, `  Biggest sections, mean tokens: ${big}.`,
      `  Memory kept at the last turn: ${Object.entries(r.kept || {}).map(([k, [kept, held]]) => `${k === "eras" ? "era lines" : k} ${kept} of ${held}`).join(", ")}; ${r.trimmed ? `trimmed on ${r.trimmed} of ${r.turns} turns` : "no turn trimmed"}.`);
  }
  L.push("", b.ok ? "Every turn is under the ceiling." : "Some turn is over the ceiling, or a scenario could not be benched.");
  return L.join("\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), at = args.indexOf("--turns"), turns = at >= 0 ? Math.max(1, Math.min(500, Number(args[at + 1]) || 50)) : 50;
  const lim = args.indexOf("--limit"), limit = args.includes("--small") ? 14000 : lim >= 0 ? Math.max(1000, Number(args[lim + 1]) || 0) : 0;
  const b = bench({ turns, plain: args.includes("--plain"), limit });
  console.log(args.includes("--json") ? JSON.stringify({ ...b, rows: b.rows.map(({ tokens, ...r }) => r) }, null, 1) : benchText(b));
  process.exitCode = b.ok ? 0 : 1;
}
