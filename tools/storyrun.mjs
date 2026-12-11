#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// The story harness: whole Capo games played by the rules alone, with no AI, to measure what a rules change does
// (plan capo-improve.md 1.0; ruling 143's "a 200-turn rules-only run per preset").
//
//   node tools/storyrun.mjs                                 every built-in start, lively, every script, 2 games of 200 turns
//   node tools/storyrun.mjs --games 2 --turns 20 today      one start, quickly
//   node tools/storyrun.mjs late-2026 --pace all --script friends,expand --jump 1m --json out.json
//
// For each start, pace (calm, lively, stormy) and script, N games of T turns are played from seeds named
// "storyrun <start> <pace> <script> <n>", so the same command always prints the same table. The player's country is
// scripted: "sit" sits still (and wants the long peace), "friends" makes friends (a ring of friends), "build" sets a
// policy at home each turn (a golden age), "expand" goes to war on its weakest neighbour (a greater country). Every
// script answers its cards by a draw from its seed and accepts the peace and treaties it is offered; "friends" and
// "expand" answer a partner's call to arms. Each game is played twice and its state hash compared ("replays").
// Measured: wars begun a year; the median length of a war that ended; the share of wars in which land moved; the
// largest loss of land by any country in twelve months; the player's provinces lost; treaties a year; the years to
// meet the script's ambition; how often a defender with partners is joined by one; the longest quiet stretch (months
// with no receipt line about another country). The pass lines are the plan's bars (1.1 and 1.4); a line that does
// not apply to the rules being run is shown and not counted.
// The harness reads only what the rules write (receipts, facts, the game's own lists), so it runs on older rules too.
// Story rules 14 (plan 1.3 to 1.5): the "build" script also begins a project whenever a slot is free, by the council's
// order (works at peace, forts and the army at war). Measured besides: might above the table; forts in attacks; the
// treasury's words; each temper's wars and land; lines a year about the player's neighbours; the player's yearly rank
// and the falls of government. The game's growth is made by state.js startGrowth.
// Destiny (ruling 186, hero-mode.md H1): --destiny on (or armour) plays every game with the arc kept; besides the
// table it reports the acts reached, the low point and the comeback, heirs and armour spent. Off is the default and
// plays exactly the games it played before.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closeTurn, jumpFrom, monthsBetween, newWorldGame } from "../src/story/turn.js";
import { SCENARIOS } from "../src/story/scenarios.js";
import { PRESETS, madeWorld, staged } from "../src/story/presets.js";
import { layPresets } from "../src/story/overlay.js";
import { checkScenario } from "../src/story/scenarios.js";
import { hash32 } from "../src/story/line.js";
import { monthsApart, treatyAnswer } from "../src/story/relations.js";
import { mightOf, strengthOf, truceUntil } from "../src/story/war.js";
import { atWar, treatyOf, treatiesOf, warsOf } from "../src/story/worldrules.js";
import { bestAttack } from "../src/story/rivals.js";
import { answerCard, choicesOf } from "../src/story/events.js";
import { chooseAmbition } from "../src/story/ambitions.js";
import { takeTyped } from "../src/story/typed.js";
import { RULES } from "../src/story/check.js";
// story rules 14: growth, tempers and projects
import { startGrowth } from "../src/story/state.js";
import { chooseBuild, coinStep, councilOrder, worksOf } from "../src/story/develop.js";
import { TEMPER_IDS, warGate } from "../src/story/tempers.js";
import { strength } from "../src/story/war.js";
import { PACE } from "../src/story/rivals.js";
import { ACTS } from "../src/story/destiny.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const PACES = ["calm", "lively", "stormy"];
export const SCRIPTS = { sit: "peace", friends: "friends", build: "golden", expand: "grow" };
/** The plan's bars (capo-improve.md 1.1 and 1.4), each [label, test, applies to these rules]. */
export const BARS = {
  allies: { low: 60, high: 85, said: "a defender with two partners is joined by at least one in 60 to 85 in 100 wars" },
  friends: { most: 5, said: "with the friends script, a ring of friends in under 3 years in fewer than 5 in 100 games" },
  // plan 1.2 (story rules 13)
  length: { low: 8, high: 30, said: "the median war lasts 8 to 30 months" },
  land: { low: 30, high: 60, said: "land changes hands in 30 to 60 in 100 wars" },
  // ruling 180, amended for story rules 15 (owner, 6 December 2026): rivals with a reason press their wars, so land is taken
  // in war more often; the lasting measure, land kept by the peace, keeps the bar above
  taken: { low: 30, high: 90, said: "land is taken in war in 30 to 90 in 100 wars (story rules 15 on; 30 to 60 before)" },
  third: { most: 5, said: "a country loses more than a third of its land inside twelve months in at most 5 in 100 wars" },
  // plan 1.3 and 1.5 (story rules 14)
  might: { most: 2, said: "no country ends more than 2 over its table might" },
  words: { least: 4, said: "the treasury's words spread across at least four of five over the games" },
  builds: { said: "the build script ends ahead of the sit script (the player's works and might)" },
  lines: { low: 3, high: 12, said: "on lively, 3 to 12 receipt lines a year about the player's neighbours" },
  rash: { most: 5, said: "a tempered country declares a war it is not ahead in by its own edge in at most 5 in 100 of its wars" },
};
const POLICY_WORDS = ["Build roads, railways and bridges.", "Spend on schools and hospitals.", "Raise taxes on the banks.", "Speak to the nation."];

// ---- the map, as the game lays it ----
/** The real map and every preset as the game lays it there; invented worlds are made on demand. */
export function worlds(root = ROOT) {
  const earth = JSON.parse(readFileSync(path.join(root, "maps", "world.json"), "utf8"));
  const disputes = JSON.parse(readFileSync(path.join(root, "maps", "disputes.json"), "utf8")).areas || [];
  const cities = JSON.parse(readFileSync(path.join(root, "maps", "cities.json"), "utf8")).cities || [];
  const presets = PRESETS.map((p) => ({ ...p })), onMap = new Set(earth.provinces.map((p) => p.country)), ids = new Set(earth.provinces.map((p) => p.id));
  layPresets(presets, { countries: earth.countries, provinces: earth.provinces }, (s) => checkScenario(s, (c) => onMap.has(c), (id) => ids.has(id)));
  return { earth, disputes, presets, cities };
}
/** Every built-in Earth start: the clean slate and the presets that lay without fault (fan-world starts play on their own maps). */
export const startIds = (w) => [...SCENARIOS.map((s) => s.id), ...w.presets.filter((p) => !p.broken && !p.world?.map).map((p) => p.id)];

/** A map's fixed facts, read once: neighbours, narrow seas, coast, each country's home and the land in dispute. */
export function shape(world, areas, cities = null) {
  const byId = new Map(world.provinces.map((p) => [p.id, p])), ids = [...byId.keys()].sort();
  const nb = new Map(ids.map((id) => [id, []])), sea = new Map(ids.map((id) => [id, []]));
  for (const [a, b] of world.neighbours) { nb.get(a)?.push(b); nb.get(b)?.push(a); }
  for (const [a, b] of world.sea || []) if (sea.has(a) && sea.has(b)) { sea.get(a).push(b); sea.get(b).push(a); }
  // a province on the coast has an edge (an arc) that only it uses
  const uses = new Map();
  for (const p of world.provinces) for (const ring of p.rings || []) for (const k of ring) { const a = k >= 0 ? k : ~k; uses.set(a, (uses.get(a) || 0) + 1); }
  const coast = new Set(world.provinces.filter((p) => (p.rings || []).some((ring) => ring.some((k) => uses.get(k >= 0 ? k : ~k) === 1))).map((p) => p.id));
  // a country's home: the first province, by id, of its largest group joined by land
  const byCountry = new Map();
  for (const id of ids) { const c = byId.get(id).country; if (!byCountry.has(c)) byCountry.set(c, []); byCountry.get(c).push(id); }
  const homes = new Map();
  for (const [c, list] of byCountry) {
    const seen = new Set(); let best = [];
    for (const s of list) {
      if (seen.has(s)) continue;
      const group = [s]; seen.add(s);
      for (let i = 0; i < group.length; i++) for (const n of nb.get(group[i])) if (byId.get(n)?.country === c && !seen.has(n)) { seen.add(n); group.push(n); }
      if (group.length > best.length) best = group;
    }
    homes.set(c, best.sort()[0]);
  }
  // land in dispute: provinces whose label lies in an area's box, claimed by the countries its note names
  const byName = new Map(Object.entries(world.countries || {}).map(([c, n]) => [String(n).toLowerCase(), c])), claims = new Map();
  for (const a of areas) {
    const m = (a.note || "").match(/Claimed by ([^.]+)/), who = m ? m[1].split(/\s+and\s+|,\s*/).map((s) => byName.get(s.trim().replace(/^the\s+/i, "").toLowerCase())).filter(Boolean) : [];
    if (!who.length) continue;
    const xs = [], ys = []; for (const r of a.rings || []) for (let i = 0; i + 1 < r.length; i += 2) { xs.push(r[i]); ys.push(r[i + 1]); }
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    for (const p of world.provinces) if (p.label && p.label[0] >= x0 && p.label[0] <= x1 && p.label[1] >= y0 && p.label[1] <= y1) claims.set(p.id, [...new Set([...(claims.get(p.id) || []), ...who])]);
  }
  // story rules 14: a province with a city of the first two ranks starts at works 1 (until maps/dev.json is baked)
  const ranked = cities ? new Set(cities.filter((c) => c[3] <= 1).map((c) => c[4])) : null;
  return { world, byId, ids, nb, sea, coast, homes, claims, ranked };
}

/** What the rules may ask of the map, for one game (as site/game.js's geo()). */
export function geoFor(sh, g) {
  const base = new Map();
  const ownerAtStart = (id) => g.base?.[id] || sh.byId.get(id).country;
  for (const id of sh.ids) { const c = ownerAtStart(id); base.set(c, (base.get(c) || 0) + 1); }
  const owner = (id) => g.owners[id] || ownerAtStart(id);
  const holds = (c) => { let n = base.get(c) || 0; for (const [id, o] of Object.entries(g.owners)) { if (ownerAtStart(id) === c) n--; if (o === c) n++; } return n; };
  const name = (c) => (c && g.custom?.code === c ? g.custom.name : g.lands?.[c]?.name || g.alt?.lands?.[c]?.name || sh.world.countries?.[c] || c);
  const known = (c) => base.has(c) || g.custom?.code === c || !!g.lands?.[c] || !!g.alt?.lands?.[c];
  return {
    name, all: sh.ids, place: (id) => sh.byId.get(id), owner, neighbours: (id) => sh.nb.get(id) || [], across: (id) => sh.sea.get(id) || [], coastal: (id) => sh.coast.has(id),
    home: (c) => { const h = sh.homes.get(c); return h && owner(h) === c ? h : sh.ids.find((id) => owner(id) === c); }, holds, known,
    hasCoast: (c) => sh.ids.some((id) => sh.coast.has(id) && owner(id) === c), might: (c) => g.might?.[c],
    claims: (id, c) => (sh.claims.get(id) || []).includes(c) && owner(id) !== c,
    claimed: () => [...sh.claims].flatMap(([id, who]) => who.filter((c) => owner(id) !== c).map((c) => [id, c])),
    find: (s) => (sh.byId.has(s) ? s : null),
    ...(sh.ranked ? { town: (id) => sh.ranked.has(id) } : {}), // state.js startGrowth: a ranked city's province starts at works 1
  };
}

/** The countries beside `c` by land: sorted codes. */
function landNear(geo, c) {
  const out = new Set();
  for (const id of geo.all) if (geo.owner(id) === c) for (const n of geo.neighbours(id)) { const o = geo.owner(n); if (o !== c) out.add(o); }
  return [...out].sort();
}

/** Whom to play: the review's Poland in "Late 2026"; otherwise the country of might 5 or less with the most land neighbours. */
function playerFor(id, sh, g) {
  const geo = geoFor(sh, g);
  if (id === "late-2026" && geo.holds("POL")) return "POL";
  const list = [...new Set(sh.ids.map(geo.owner))].filter((c) => geo.holds(c) >= 4 && mightOf(geo, c) <= 5);
  return list.map((c) => [c, landNear(geo, c).length]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] || geo.owner(sh.ids[0]);
}

// ---- the scripts: what the player's country orders each turn ----
const order = (g, text, o) => { g.actions = [...(g.actions || []), text]; g.orders = [...(g.orders || []), { text, ...o }]; };
const NEXT = { "": "trade", trade: "defence", defence: "alliance" };
function script(kind, g, geo, rec) {
  const me = g.player, might = (x) => strengthOf(g, geo, x);
  // every script: a card answered by a draw, offers of peace and treaties accepted
  if (g.event) { const cs = choicesOf(g, geo); if (cs.length) answerCard(g, cs[hash32(g.seed, `pick:${g.turn}`) % cs.length].k); }
  for (const o of g.offers || []) {
    if (o.kind === "peace" && (kind !== "expand" || monthsApart(g.wars.find((w) => w.pair === [me, o.from].sort().join("|"))?.since || g.date, g.date) >= 12)) order(g, `Make peace with ${o.from}`, { verb: "PEACE", target: o.from });
    else if (["trade", "defence", "alliance"].includes(o.kind)) order(g, `Accept ${o.kind} with ${o.from}`, { verb: "TREATY", target: o.from, detail: o.kind });
  }
  // a partner's call to arms: joined by the scripts that go to war
  if (g.call && (kind === "friends" || kind === "expand") && !atWar(g, me, g.call.on) && !treatyOf(g, me, g.call.on) && !truceUntil(g, me, g.call.on)) { order(g, `Answer ${g.call.from}'s call against ${g.call.on}`, { verb: "WAR", target: g.call.on }); rec.joined++; }
  if (kind === "friends") {
    const near = landNear(geo, me), ask = near.map((t) => [t, NEXT[treatyOf(g, me, t)?.kind || ""]]).filter(([t, k]) => k && !atWar(g, me, t) && treatyAnswer(g, me, t, k, might).ok);
    if (ask.length) order(g, `Propose a ${ask[0][1]} treaty to ${ask[0][0]}`, { verb: "TREATY", target: ask[0][0], detail: ask[0][1] });
  } else if (kind === "build") {
    const text = POLICY_WORDS[g.turn % POLICY_WORDS.length];
    try { takeTyped(g, geo, text); } catch { /* a policy the rules will not take this turn */ }
    if (!(g.actions || []).includes(text)) g.actions = [...(g.actions || []), text];
    // story rules 14: a project whenever a slot is free and the coin is there, by the council's order
    const l = g.ledgers?.[me];
    if (l) {
      const mine = geo.all.filter((id) => geo.owner(id) === me), set = new Set(mine), ctx = { coin: l.coin, running: l.running, provinces: mine.length, coastal: geo.hasCoast(me), might: mightOf(geo, me), army: l.army, fleet: l.fleet };
      const list = mine.filter((id) => (g.held?.[id]?.by || me) === me).map((id) => ({ id, capital: geo.home(me) === id, border: geo.neighbours(id).some((n) => !set.has(n)) }));
      const b = chooseBuild(councilOrder(warsOf(g, me).length > 0), ctx, list, g.dev || {});
      if (b) { order(g, `Build ${b.kind}${b.id ? ` in ${b.id}` : ""}`, { verb: "BUILD", target: b.id || me, detail: b.kind }); rec.built++; }
    }
  } else if (kind === "expand") {
    const foes = warsOf(g, me);
    if (!foes.length && (!rec.declared || monthsApart(rec.declared, g.date) >= 24)) {
      const t = landNear(geo, me).filter((c) => geo.holds(c) && !treatyOf(g, me, c) && !truceUntil(g, me, c) && !(g.pacts || []).some((p) => p.kind === "peace" && [p.a, p.b].sort().join("|") === [me, c].sort().join("|")) && might(me) - might(c) >= 1)
        .sort((a, b) => might(a) - might(b) || (a < b ? -1 : 1))[0];
      if (t) { order(g, `Declare war on ${t}`, { verb: "WAR", target: t }); rec.declared = g.date; }
    }
    for (const f of foes) { const b = bestAttack(g, geo, me, f); if (b) order(g, `Attack ${b.id}`, { verb: "ATTACK", target: b.id, seat: "", approach: "steady" }); }
  }
}

// ---- one game ----
const TO = (g, jump) => jumpFrom(g.date, jump);
const rulesReply = (to) => ({ rules: true, moves: [], events: [], news: [], summary: "", dropped: [], stop: to, people: [], threads: [], ifs: [] });

/** One game: returns its measures and its state hash. */
export function playGame(sc, sh, { pace, kind, turns, jump, seed, player, destiny = "", genre = "epic", reach = "story" }) {
  const probe = newWorldGame("AAA", "nation", seed, { scenario: sc });
  const me = player || playerFor(sc.id, sh, probe), g = newWorldGame(me, "nation", seed, { scenario: sc, ...(destiny ? { destiny: { armour: destiny === "armour", genre, reach } } : {}) });
  if (pace !== "lively") g.pace = pace;
  if (RULES >= 14) startGrowth(g, geoFor(sh, g), { scenario: sc });
  const began = g.date, rec = { joined: 0, declared: "", built: 0 }, out = { wars: 0, ended: [], moved: 0, warsAll: 0, treaties: 0, lost: 0, met: null, defended: [0, 0], defended2: [0, 0], quiet: 0, loss12: 0, calls: [0, 0], kept: 0, peace: { terms: 0, white: 0, forced: 0, capitulation: 0, agreed: 0, joined: 0 }, owned: 0, gone: 0,
    // story rules 14
    forts: [0, 0, 0, 0, 0, 0], words: new Set(), near: 0, rash: [0, 0], temperWars: {}, ranks: [], fell: 0, done: 0,
    // story rules 15: the player's wars and the enemy's pushes in each, pushes with a reason, wars declared with a cause (and on the player at peace)
    mine15: new Map(), reasoned: 0, causeWars: 0, onMe: 0 };
  const tempered0 = { ...(g.tempers || {}) }, near0 = new Set(landNear(geoFor(sh, g), me));
  const open = new Map(), losses = [], ceded = [], g0 = geoFor(sh, g), land0 = new Map();
  for (const id of sh.ids) land0.set(g0.owner(id), (land0.get(g0.owner(id)) || 0) + 1);
  let quiet = 0;
  // a war a country began on another: [attacker, defender, the defender's partners free to come, joined yet]
  const watch = [];
  const goal = SCRIPTS[kind];
  for (let t = 0; t < turns; t++) {
    const geo = geoFor(sh, g);
    if (!geo.holds(me)) break;
    if (t === 0 && goal) chooseAmbition(g, geo, goal);
    script(kind, g, geo, rec);
    const before = new Map(g.treaties.map((x) => [x.pair, x.kind])), to = TO(g, jump), from = g.date, owned = { ...g.owners }, peaceful = !warsOf(g, me).length;
    const e = closeTurn(g, rulesReply(to), geoFor(sh, g), g.actions || []);
    // land that changed its owner this turn (by annexation under rules 12, by the terms of a peace under 13)
    const after = geoFor(sh, g), was = (id) => owned[id] || g.base?.[id] || sh.byId.get(id).country;
    for (const id of new Set([...Object.keys(owned), ...Object.keys(g.owners)])) if (was(id) !== after.owner(id)) { out.owned++; if (was(id) === me) out.gone++; }
    let others = 0;
    for (const r of e.receipt) {
      if (r.country && r.country !== me) others++;
      if (r.country && near0.has(r.country)) out.near++;
      // story rules 14: attacks on a fortified province against the rest (clean, costly, failed), projects done
      if (r.check && r.verb === "ATTACK") { const k = r.check.parts.some(([l]) => l === "fortified") ? 0 : 3; out.forts[k + ["clean", "costly", "failed"].indexOf(r.check.band)]++; }
      if (r.built || /^[^:]+: (a fort stands|works grow|the army is raised|a fleet is ready)/.test(r.text || "")) out.done++;
      const f = r.fact || [];
      if (f[0] === "treaty") out.treaties++;
      if (f[0] === "took" || f[0] === "gave") { const lost = f[0] === "took" ? f[2] : f[1], n = f[3] || 1; losses.push([lost, to, n]); if (lost === me) out.lost += n; }
      // land lost for good: ceded by a peace (story rules 13) or handed over; before 13 a province taken was lost at once
      if (f[0] === "ceded" || f[0] === "gave" || (f[0] === "took" && RULES < 13)) ceded.push([f[0] === "took" ? f[2] : f[1], to, f[3] || 1]);
      if (r.met && !out.met) out.met = monthsApart(began, to) / 12;
      // how a peace was made: story rules 13 tags it; before, a forced peace said "worn out" and any other kept the land held
      if (f[0] === "peace") out.peace[r.peace?.how || (/worn out/.test(r.text || "") ? "forced" : "agreed")]++;
      if (r.ally?.[0] === "join" || r.ally?.[0] === "refuse") out.calls[r.ally[0] === "join" ? 0 : 1]++;
      // story rules 15: an enemy's push on the player, and wars declared with a cause
      if (r.verb === "ATTACK" && r.push && r.push[1] === me && r.country !== me) { const k = [me, r.country].sort().join("|"); if (!out.mine15.has(k)) out.mine15.set(k, { pushes: 0 }); out.mine15.get(k).pushes++; if (r.reason) out.reasoned++; }
      if (r.verb === "WAR" && r.ok && r.cause) { out.causeWars++; if (f[2] === me && peaceful) out.onMe++; }
      else if (!r.ally && /joins the war against/.test(r.text || "")) out.calls[0]++;
      // a war declared (a move, not a partner joining): who stood ready to come for the defender
      if (r.verb === "WAR" && r.ok && f[0] === "war") {
        const [a, d] = [f[1], f[2]], ready = [...before].filter(([p, k]) => k !== "trade" && p.split("|").includes(d)).map(([p]) => p.split("|").find((x) => x !== d)).filter((p) => p !== a);
        out.wars++;
        const t = tempered0[a]?.[0];
        if (t) { out.temperWars[t] = (out.temperWars[t] || 0) + 1; out.rash[0]++; if (strengthOf(g, after, a) - strengthOf(g, after, d) < warGate(t, PACE[g.pace || "lively"]).edge) out.rash[1]++; }
        if (ready.length) watch.push({ a, d, ready, joined: false, open: true });
      }
    }
    // wars as they stand at the turn's end: begun, ended, land moved
    const now = new Set(g.wars.map((w) => w.pair));
    for (const w of g.wars) if (!open.has(w.pair)) { open.set(w.pair, { since: w.since, moved: false }); out.warsAll++; }
    for (const w of g.wars) if (w.pair.split("|").includes(me) && !out.mine15.has(w.pair)) out.mine15.set(w.pair, { pushes: 0 });
    // land taken in a war (held, from story rules 13), and land that changed its owner by it (at once before 13, by the terms after)
    for (const r of e.receipt) { const f = r.fact || [], p = [f[1], f[2]].sort().join("|"); if ((f[0] === "took" || f[0] === "ceded") && open.has(p)) { if (f[0] === "took") open.get(p).moved = true; if (f[0] === "ceded" || RULES < 13) open.get(p).kept = true; } }
    for (const [p, w] of [...open]) if (!now.has(p)) { out.ended.push(monthsApart(w.since, to)); if (w.moved) out.moved++; if (w.kept) out.kept++; open.delete(p); }
    for (const x of watch) if (x.open) { if (x.ready.some((p) => atWar(g, p, x.a))) x.joined = true; if (!atWar(g, x.a, x.d)) x.open = false; }
    quiet = others ? 0 : quiet + monthsBetween(from, to);
    if (to.slice(0, 4) !== from.slice(0, 4)) { for (const c of Object.keys(g.ledgers || {})) out.words.add(coinStep(g.ledgers[c].coin)); if (g.rank?.rank) out.ranks.push(g.rank.rank); }
    out.quiet = Math.max(out.quiet, Math.round(quiet));
  }
  for (const w of open.values()) { if (w.moved) out.moved++; if (w.kept) out.kept++; }
  for (const x of watch) { out.defended[0]++; if (x.joined) out.defended[1]++; if (x.ready.length >= 2) { out.defended2[0]++; if (x.joined) out.defended2[1]++; } }
  // the largest loss of land by any country in twelve months, and how often a country of three provinces or more lost
  // more than a third of what it began with inside twelve months: the bar counts land lost for good (owner, "All
  // three": ceded by a peace); land taken and held in war is counted beside it, for information
  const thirds = (list0, most) => {
    const by = new Map(); for (const [c, d, n] of list0) by.set(c, [...(by.get(c) || []), [d, n]]);
    let count = 0;
    for (const [c, list] of by) {
      let worst = 0;
      for (let i = 0; i < list.length; i++) { let s = 0; for (let j = i; j < list.length && monthsApart(list[i][0], list[j][0]) < 12; j++) s += list[j][1]; if (most) out.loss12 = Math.max(out.loss12, s); worst = Math.max(worst, s); }
      if ((land0.get(c) || 0) >= 3 && worst * 3 > land0.get(c)) count++;
    }
    return count;
  };
  out.thirdHeld = thirds(losses, true);
  out.third = thirds(ceded, false);
  out.years = monthsApart(began, g.date) / 12;
  // story rules 14: might above the table, the player's works and might, each temper's land, the falls
  const end = geoFor(sh, g), codes = [...new Set(sh.ids.map(end.owner))];
  out.over = Math.max(0, ...codes.map((c) => { const s = strength(g, end, c); return s.parts.filter(([, n]) => n > 0).reduce((a, [, n]) => a + n, 0); }));
  out.mine = { works: worksOf(g.dev || {}, sh.ids.filter((id) => end.owner(id) === me)), might: strengthOf(g, end, me), built: rec.built, army: g.ledgers?.[me]?.army || 0, coin: g.ledgers?.[me]?.coin ?? null };
  out.temperLand = Object.fromEntries(TEMPER_IDS.map((t) => [t, Object.entries(tempered0).filter(([, v]) => v[0] === t).map(([c]) => end.holds(c) - (land0.get(c) || 0))]));
  out.fell = (g.fell || []).length;
  out.words = [...out.words];
  out.pwars = out.mine15.size; out.pressed = [...out.mine15.values()].filter((w) => w.pushes > 0).length; delete out.mine15;
  // Destiny: the furthest act, the low point and the comeback reached, heirs, armour spent, the counters at the end
  if (g.destiny) { const d = g.destiny, at = (k) => ACTS.findIndex(([id]) => id === k); out.destiny = { cast: Object.keys(g.destiny.cast || {}).join("+"), lost: Object.keys(g.destiny.lost || {}).join("+"), ended: g.destiny.ended || "", dcards: (g.cards || []).filter(([id]) => String(id).startsWith("d") && /^d[yg]-/.test(id)).length, far: Math.max(...d.acts.map(([k]) => at(k))), low: d.acts.some(([k]) => k === "low"), back: d.acts.some(([k]) => k === "comeback"), acts: d.acts.length - 1, heirs: d.heirs, spent: d.armour - d.charges, c: { ...d.c } }; }
  return { out, hash: hash32("storyrun", JSON.stringify(g)), player: me };
}

// ---- the table ----
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const fix = (n, d = 1) => (n === null || n === undefined || Number.isNaN(n) ? "-" : Number(n).toFixed(d));
const pct = (a, b) => (b ? Math.round((100 * a) / b) : null);

/** Play a whole matrix. Returns {rows, replays: [same, of]}. */
export function storyrun({ ids, paces = ["lively"], kinds = Object.keys(SCRIPTS), games = 2, turns = 200, jump = "1m", player = "", destiny = "", genre = "epic", reach = "story", log = () => {} } = {}) {
  const w = worlds(), rows = [], shapes = new Map();
  let same = 0, of = 0;
  for (const id of ids || startIds(w)) {
    const s0 = [...SCENARIOS, ...w.presets].find((x) => x.id === id);
    if (!s0 || s0.broken) { log(`${id}: not a built-in start, or broken`); continue; }
    const sc = staged(s0), made = sc.world ? madeWorld(sc.world) : null, key = made ? made.key : "earth";
    if (!shapes.has(key)) shapes.set(key, shape(made ? made.data : w.earth, made ? [] : w.disputes, made ? null : w.cities));
    const sh = shapes.get(key);
    for (const pace of paces) for (const kind of kinds) {
      const all = [];
      for (let n = 0; n < games; n++) {
        const opts = { pace, kind, turns, jump, seed: `storyrun ${id} ${pace} ${kind} ${n}`, player, destiny, genre, reach };
        const one = playGame(sc, sh, opts), two = playGame(sc, sh, opts);
        of++; if (one.hash === two.hash) same++;
        all.push(one);
      }
      const o = all.map((x) => x.out), yrs = o.reduce((s, x) => s + x.years, 0) || 1, sum = (k) => o.reduce((s, x) => s + x[k], 0);
      const d = o.reduce((s, x) => [s[0] + x.defended[0], s[1] + x.defended[1]], [0, 0]), d2 = o.reduce((s, x) => [s[0] + x.defended2[0], s[1] + x.defended2[1]], [0, 0]);
      const met = o.map((x) => x.met).filter((x) => x !== null), allWars = sum("warsAll");
      const row = { id, pace, kind, player: all[0].player, games, warsYear: sum("wars") / yrs, warLength: median(o.flatMap((x) => x.ended)), moved: pct(sum("moved"), allWars), loss12: Math.max(0, ...o.map((x) => x.loss12)),
        warsAll: allWars, kept: pct(sum("kept"), allWars), third: sum("third"), thirdHeld: sum("thirdHeld"), lost: sum("lost") / games, gone: sum("gone") / games, ownedYear: sum("owned") / yrs, peace: ["terms", "white", "agreed", "forced", "capitulation"].map((k) => o.reduce((s, x) => s + x.peace[k], 0)), treatiesYear: sum("treaties") / yrs, goal: SCRIPTS[kind], met: met.length, goalYears: median(met), early: met.filter((y) => y < 3).length, joined: pct(d[1], d[0]), wars1: d[0], joined2: pct(d2[1], d2[0]), wars2: d2[0], quiet: median(o.map((x) => x.quiet)), calls: o.reduce((s, x) => [s[0] + x.calls[0], s[1] + x.calls[1]], [0, 0]),
        // story rules 14
        over: Math.max(0, ...o.map((x) => x.over)), forts: o.reduce((s, x) => s.map((v, i) => v + x.forts[i]), [0, 0, 0, 0, 0, 0]), words: [...new Set(o.flatMap((x) => x.words))].sort(), nearYear: sum("near") / yrs,
        rash: o.reduce((s, x) => [s[0] + x.rash[0], s[1] + x.rash[1]], [0, 0]), temperWars: TEMPER_IDS.map((t) => o.reduce((s, x) => s + (x.temperWars[t] || 0), 0)), temperLand: TEMPER_IDS.map((t) => o.flatMap((x) => x.temperLand[t])),
        pwars: sum("pwars"), pressed: sum("pressed"), reasoned: sum("reasoned") / games, causeCentury: (100 * sum("causeWars")) / yrs, onMeCentury: (100 * sum("onMe")) / yrs,
        works: median(o.map((x) => x.mine.works)), might: median(o.map((x) => x.mine.might)), built: sum("done") / games, rank: median(o.map((x) => x.ranks.at(-1)).filter((x) => x !== undefined)), fell: o.filter((x) => x.fell).length,
        ...(o[0].destiny ? { destiny: { far: median(o.map((x) => x.destiny.far)), low: o.filter((x) => x.destiny.low).length, back: o.filter((x) => x.destiny.back).length, acts: o.reduce((s, x) => s + x.destiny.acts, 0) / games, heirs: o.reduce((s, x) => s + x.destiny.heirs, 0), spent: o.reduce((s, x) => s + x.destiny.spent, 0), c: ["bond", "feud", "shame", "resolve"].map((k) => median(o.map((x) => x.destiny.c[k]))) } } : {}) };
      rows.push(row);
      log(line(row));
    }
  }
  return { rows, replays: [same, of] };
}
const HEAD = "| start | pace | script | player | wars a year | median war (months) | wars moving land % | wars ending with land kept % | most land taken in 12 months | a third lost for good / taken in 12 months (times) | player's provinces lost a game | of them for good | owner changes a year | peace: terms/white/agreed/forced/capitulation | treaties a year | goal met (games) | median years to goal | goal in under 3 years | defender joined % (wars) | with 2+ partners % (wars) | calls answered yes/no | longest quiet (months) |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|";
export const line = (r) => `| ${r.id} | ${r.pace} | ${r.kind} | ${r.player} | ${fix(r.warsYear, 2)} | ${fix(r.warLength, 0)} | ${fix(r.moved, 0)} | ${fix(r.kept, 0)} | ${r.loss12} | ${r.third}/${r.thirdHeld} | ${fix(r.lost, 1)} | ${fix(r.gone, 1)} | ${fix(r.ownedYear, 1)} | ${r.peace.join("/")} | ${fix(r.treatiesYear, 2)} | ${r.met} of ${r.games} | ${fix(r.goalYears, 1)} | ${r.early} | ${fix(r.joined, 0)} (${r.wars1}) | ${fix(r.joined2, 0)} (${r.wars2}) | ${r.calls[0]}/${r.calls[1]} | ${fix(r.quiet, 0)} |`;

const HEAD14 = "| start | pace | script | most over table | treasury words seen | lines a year near the player | attacks on forts clean/costly/failed | other attacks clean/costly/failed | projects done a game | player works / might (median) | player's rank at the end (median) | falls (games) | wars by temper " + TEMPER_IDS.map((t) => t.slice(0, 4)).join("/") + " | land change by temper (mean) |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|";
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
export const line14 = (r) => `| ${r.id} | ${r.pace} | ${r.kind} | ${r.over} | ${r.words.length} (${r.words.join(",")}) | ${fix(r.nearYear, 1)} | ${r.forts.slice(0, 3).join("/")} | ${r.forts.slice(3).join("/")} | ${fix(r.built, 1)} | ${fix(r.works, 0)} / ${fix(r.might, 0)} | ${fix(r.rank, 0)} | ${r.fell} of ${r.games} | ${r.temperWars.join("/")} | ${r.temperLand.map((a) => fix(mean(a), 1)).join(" / ")} |`;

// Destiny (ruling 186): reported beside the bars, not a bar
const HEAD_D = "| start | pace | script | furthest act (median) | reached the low point (games) | reached the comeback (games) | acts opened a game | heirs | armour spent | bond/feud/shame/resolve at the end (median) |\n|---|---|---|---|---|---|---|---|---|---|";
export const lineD = (r) => `| ${r.id} | ${r.pace} | ${r.kind} | ${ACTS[r.destiny.far]?.[1] || "-"} | ${r.destiny.low} of ${r.games} | ${r.destiny.back} of ${r.games} | ${fix(r.destiny.acts, 1)} | ${r.destiny.heirs} | ${r.destiny.spent} | ${r.destiny.c.map((n) => fix(n, 0)).join("/")} |`;

// story rules 15 (ruling 185): reported beside the bars, not a bar
const HEAD15 = "| start | pace | script | player's wars | of them the enemy pushed % | enemy pushes with a reason a game | wars declared with a cause a century | on the player at peace a century |\n|---|---|---|---|---|---|---|---|";
export const line15 = (r) => `| ${r.id} | ${r.pace} | ${r.kind} | ${r.pwars} | ${fix(pct(r.pressed, r.pwars), 0)} | ${fix(r.reasoned, 1)} | ${fix(r.causeCentury, 1)} | ${fix(r.onMeCentury, 1)} |`;

/** The pass lines: each bar over the rows it applies to. */
export function bars(rows, replays) {
  const out = [`replays: ${replays[0]} of ${replays[1]}`];
  const d2 = rows.reduce((s, r) => [s[0] + r.wars2, s[1] + Math.round(((r.joined2 || 0) * r.wars2) / 100)], [0, 0]);
  if (d2[0]) { const p = Math.round((100 * d2[1]) / d2[0]); out.push(`${p >= BARS.allies.low && p <= BARS.allies.high ? "pass" : "FAIL"}: ${BARS.allies.said} (${p} in 100, ${d2[0]} wars)`); }
  else out.push(`not measured: ${BARS.allies.said} (no such war)`);
  const fr = rows.filter((r) => r.kind === "friends"), early = fr.reduce((s, r) => s + r.early, 0), n = fr.reduce((s, r) => s + r.games, 0);
  if (n) { const p = Math.round((100 * early) / n); out.push(`${p < BARS.friends.most ? "pass" : "FAIL"}: ${BARS.friends.said} (${p} in 100, ${n} games)`); }
  // plan 1.2's bars, for story rules 13: measured on any rules, counted from 13 on
  const counts = RULES >= 13 ? "" : " (shown, not counted: these bars are story rules 13's)";
  const lengths = rows.map((r) => r.warLength).filter((x) => x !== null), mid = median(lengths);
  if (mid !== null) out.push(`${mid >= BARS.length.low && mid <= BARS.length.high ? "pass" : "FAIL"}: ${BARS.length.said} (median of the rows' medians ${mid})${counts}`);
  const wars = rows.reduce((s, r) => s + r.warsAll, 0), moved = rows.reduce((s, r) => s + Math.round(((r.moved || 0) * r.warsAll) / 100), 0), third = rows.reduce((s, r) => s + r.third, 0);
  if (wars) {
    const p = Math.round((100 * moved) / wars), q = Math.round((100 * third) / wars);
    const k = Math.round((100 * rows.reduce((s, r) => s + Math.round(((r.kept || 0) * r.warsAll) / 100), 0)) / wars);
    const tk = RULES >= 15 ? BARS.taken : BARS.land;
    out.push(`${p >= tk.low && p <= tk.high ? "pass" : "FAIL"}: ${RULES >= 15 ? tk.said : `${tk.said}, taken in war`} (${p} in 100, ${wars} wars)${counts}`);
    out.push(`${k >= BARS.land.low && k <= BARS.land.high ? "pass" : "FAIL"}: ${BARS.land.said}, kept by the peace (${k} in 100)${counts}`);
    const held = rows.reduce((s, r) => s + (r.thirdHeld || 0), 0);
    out.push(`${q <= BARS.third.most ? "pass" : "FAIL"}: ${BARS.third.said}, lost for good (${third} times in ${wars} wars, ${q} in 100)${counts}`);
    out.push(`for information: a third of a country's land taken and held within twelve months ${held} times in ${wars} wars (${Math.round((100 * held) / wars)} in 100)`);
  }
  if (RULES >= 14 && rows.length) {
    const over = Math.max(...rows.map((r) => r.over)), words = new Set(rows.flatMap((r) => r.words)).size;
    out.push(`${over <= BARS.might.most ? "pass" : "FAIL"}: ${BARS.might.said} (most ${over})`);
    out.push(`${words >= BARS.words.least ? "pass" : "FAIL"}: ${BARS.words.said} (${words} of 5)`);
    const by = (k) => rows.filter((r) => r.kind === k), score = (list) => mean(list.map((r) => (r.works ?? 0) + (r.might ?? 0)));
    if (by("build").length && by("sit").length) out.push(`${score(by("build")) > score(by("sit")) ? "pass" : "FAIL"}: ${BARS.builds.said} (${fix(score(by("build")), 1)} against ${fix(score(by("sit")), 1)})`);
    const lively = rows.filter((r) => r.pace === "lively");
    if (lively.length) { const n = median(lively.map((r) => r.nearYear)); out.push(`${n >= BARS.lines.low && n <= BARS.lines.high ? "pass" : "FAIL"}: ${BARS.lines.said} (median ${fix(n, 1)})`); }
    const rash = rows.reduce((s, r) => [s[0] + r.rash[0], s[1] + r.rash[1]], [0, 0]);
    if (rash[0]) { const p = Math.round((100 * rash[1]) / rash[0]); out.push(`${p <= BARS.rash.most ? "pass" : "FAIL"}: ${BARS.rash.said} (${rash[1]} of ${rash[0]} wars)`); }
    const f = rows.reduce((s, r) => s.map((v, i) => v + r.forts[i]), [0, 0, 0, 0, 0, 0]), rate = (a) => (a[0] + a[1] + a[2] ? Math.round((100 * (a[0] + a[1])) / (a[0] + a[1] + a[2])) : null);
    if (RULES >= 15) {
      const pw = rows.reduce((s, r) => s + r.pwars, 0), pp = rows.reduce((s, r) => s + r.pressed, 0);
      out.push(`for information (story rules 15): the enemy pushed in ${pp} of the player's ${pw} wars (${fix(pct(pp, pw), 0)} in 100); wars declared with a cause, median of the rows ${fix(median(rows.map((r) => r.causeCentury)), 1)} a century, on the player at peace ${fix(median(rows.map((r) => r.onMeCentury)), 1)} a century (means ${fix(mean(rows.map((r) => r.causeCentury)), 1)} and ${fix(mean(rows.map((r) => r.onMeCentury)), 1)})`);
    }
    out.push(`for information: attacks on a fortified province won ${fix(rate(f.slice(0, 3)), 0)} in 100 (${f[0] + f[1] + f[2]} attacks); on any other ${fix(rate(f.slice(3)), 0)} in 100 (${f[3] + f[4] + f[5]})`);
  }
  return out;
}

/**
 * The review's Poland game (plan 5, phase 1's end test): Late 2026 as Poland, which joins Ukraine's war on Russia on its
 * first turn and then sits, taking no peace and answering its cards by a draw, for `months` monthly turns. For each game,
 * how many provinces Poland began with Russia stands in (holds or owns) at the end. The bar: fewer than four after a year;
 * from story rules 15 (ruling 185, "Russia takes some land and Poland can hold"), about 1 to 4.
 */
export function polandYear({ games = 8, months = 12 } = {}) {
  const w = worlds(), sh = shape(w.earth, w.disputes), sc = staged(w.presets.find((p) => p.id === "late-2026")), out = [];
  for (let n = 0; n < games; n++) {
    const g = newWorldGame("POL", "nation", `storyrun poland ${n}`, { scenario: sc }), start = (id) => g.start?.[id] || sh.byId.get(id).country;
    order(g, "Join Ukraine: declare war on Russia.", { verb: "WAR", target: "RUS" });
    for (let t = 0; t < months; t++) {
      const geo = geoFor(sh, g);
      if (g.event) { const cs = choicesOf(g, geo); if (cs.length) answerCard(g, cs[hash32(g.seed, `pick:${g.turn}`) % cs.length].k); }
      closeTurn(g, rulesReply(TO(g, "1m")), geoFor(sh, g), g.actions || []);
    }
    const geo = geoFor(sh, g), stand = (id) => g.held?.[id]?.by || geo.owner(id);
    out.push(sh.ids.filter((id) => start(id) === "POL" && stand(id) === "RUS").length);
  }
  return out;
}

if (process.argv[1]?.endsWith("storyrun.mjs")) {
  const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
  if (argv.includes("--poland")) {
    const n = Number(arg("--turns", 12)), list = polandYear({ games: Number(arg("--games", 8)), months: n });
    console.log(`Story rules ${RULES}. Late 2026 as Poland, at war with Russia from the first turn, ${n} monthly turns. Polish provinces Russia stands in, game by game: ${list.join(", ")}; mean ${fix(list.reduce((s, x) => s + x, 0) / list.length, 1)}; ${RULES >= 15 ? `1 to 4 (the bar from story rules 15) in ${list.filter((x) => x >= 1 && x <= 4).length} of ${list.length}` : `fewer than four in ${list.filter((x) => x < 4).length} of ${list.length}`}.`);
    process.exit(0);
  }
  const flags = new Set(["--games", "--turns", "--pace", "--script", "--jump", "--json", "--player", "--destiny", "--genre", "--reach"]), ids = argv.filter((a, i) => !a.startsWith("--") && !flags.has(argv[i - 1]));
  const list = (v, all) => (v === "all" ? all : v.split(","));
  const t0 = Date.now(), r = storyrun({ ids: ids.length ? ids : undefined, paces: list(arg("--pace", "lively"), PACES), kinds: list(arg("--script", "all"), Object.keys(SCRIPTS)), games: Number(arg("--games", 2)), turns: Number(arg("--turns", 200)), jump: arg("--jump", "1m"), player: arg("--player", ""), destiny: ["on", "armour"].includes(arg("--destiny", "")) ? arg("--destiny") : "", genre: arg("--genre", "epic"), reach: arg("--reach", "story"), log: () => {} });
  console.log(`Story rules ${RULES}, turns of ${arg("--jump", "1m")}${["on", "armour"].includes(arg("--destiny", "")) ? `, Destiny ${arg("--destiny") === "armour" ? "with armour" : "on"}` : ""}.\n\n${HEAD}\n${r.rows.map(line).join("\n")}\n`);
  if (RULES >= 14) console.log(`${HEAD14}\n${r.rows.map(line14).join("\n")}\n`);
  if (RULES >= 15) console.log(`${HEAD15}\n${r.rows.map(line15).join("\n")}\n`);
  if (r.rows.some((x) => x.destiny)) console.log(`${HEAD_D}\n${r.rows.filter((x) => x.destiny).map(lineD).join("\n")}\n`);
  for (const l of bars(r.rows, r.replays)) console.log(l);
  console.log(`Wall time ${Math.round((Date.now() - t0) / 1000)} s.`);
  if (arg("--json")) writeFileSync(arg("--json"), JSON.stringify(r, null, 1));
  process.exitCode = r.replays[0] === r.replays[1] ? 0 : 1;
}
