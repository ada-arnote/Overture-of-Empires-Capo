// SPDX-License-Identifier: AGPL-3.0-or-later
// Story rules 14 (ruling 182): where the war rules find a game's growth and its rivals' tempers. Each province keeps two
// tracks (develop.js); each country a ledger of coin and projects; the leading countries a temper and an aim
// (tempers.js). This file makes them for a game that has none (a new game, or one saved under rules 13, on the day it
// is first played under rules 14; the game itself has state.js startGrowth (lane B) do it, and seedGrowth here stands in
// for it in the harness and the tests) and reads them for war.js, fronts.js, rivals.js, terms.js, allies.js and relations.js.
// A leaf: it imports no rules file that imports it (tools/bundle.mjs takes no loop of imports).
// g.dev is replaced, never changed in place, whenever a province's tracks change: the works count below is kept by it.
import { newLedger, startWorld, worksOf } from "./develop.js";
import { temperedOf } from "./tempers.js";
import { tempersFor } from "./temperrows.js";

const byCode = (a, b) => (a < b ? -1 : 1);

/**
 * Make a game's growth blocks where they are missing: g.dev (every province's works and forts), g.ledgers (each
 * country's coin and projects) and g.tempers (the leading countries' temper and aim). might(code): the table's might.
 * scenario: the start's own block (its `tempers`), else g.scenario's rows. Returns true when anything was made.
 */
export function seedGrowth(g, geo, might = () => 0, scenario = null) {
  let made = false;
  const ids = geo.all || [];
  if (!g.dev || typeof g.dev !== "object") {
    const caps = new Map();
    const capOf = (c) => { if (!caps.has(c)) caps.set(c, geo.capital?.(c) ?? geo.home?.(c) ?? ""); return caps.get(c); };
    g.dev = startWorld(ids.map((id) => { const c = geo.owner(id), p = geo.place(id) || {}, ranked = geo.ranked?.(id); return { id, country: c, capital: capOf(c) === id, ...(ranked !== undefined ? { ranked: !!ranked } : {}), ...(p.terrain ? { terrain: p.terrain } : {}) }; }), might);
    made = true;
  }
  if (!g.ledgers || typeof g.ledgers !== "object") {
    const own = new Map();
    for (const id of ids) { const c = geo.owner(id); if (!own.has(c)) own.set(c, []); own.get(c).push(id); }
    g.ledgers = Object.fromEntries([...own].sort(([a], [b]) => byCode(a, b)).map(([c, list]) => [c, newLedger(worksOf(g.dev, list), g.gauge?.[c]?.t?.[0] ?? 2)]));
    made = true;
  }
  if (!g.tempers || typeof g.tempers !== "object") {
    const codes = [...new Set(ids.map((id) => geo.owner(id)))].sort(byCode), me = g.mode === "citizen" ? "" : g.player, near = new Set();
    for (const id of ids) if (geo.owner(id) === g.player) for (const n of geo.neighbours(id)) { const o = geo.owner(n); if (o !== g.player) near.add(o); }
    const t = tempersFor(scenario || { id: g.scenario }, g.seed, temperedOf(codes, might, g.player, [...near].sort(byCode)), (c) => geo.known(c));
    delete t[me]; delete t[g.player];
    g.tempers = t;
    made = true;
  }
  return made;
}

/** A country's ledger, made from the works it holds today when it has none (a country founded in play). */
export function ledgerFor(g, c, geo = null) {
  g.ledgers ||= {};
  if (!g.ledgers[c]) g.ledgers[c] = newLedger(geo ? worksOf(g.dev || {}, ownedIds(g, geo, c)) : 0, g.gauge?.[c]?.t?.[0] ?? 2);
  return g.ledgers[c];
}
/** A country's temper ("" when it has none; the player's country never has one while the player commands it). */
export const temperOf = (g, c) => (c && c === g.player && g.mode !== "citizen" ? "" : g.tempers?.[c]?.[0] || "");
/** A country's aim ("" when it has none). */
export const aimOf = (g, c) => g.tempers?.[c]?.[1] || "";
/** The provinces `c` owns (the legal owner), sorted. */
export const ownedIds = (g, geo, c) => (geo.all || []).filter((id) => geo.owner(id) === c);
/** settleProjects' holds: owner and holder are both `c`. */
export const holdsAll = (g, geo, c) => (id) => geo.owner(id) === c && (g.held?.[id]?.by || c) === c;

// A country's works points, counted often (every attack's strength): the start of the map is counted once for each
// g.dev, and land that changed owner since is added and taken away.
const BASE = new WeakMap();
const startOf = (g, geo, id) => g.base?.[id] || geo.place(id)?.country;
/** The works points of the provinces `c` owns now. */
export function worksNow(g, geo, c) {
  const dev = g.dev;
  if (!dev) return 0;
  let base = BASE.get(dev);
  if (!base || base.alt !== g.base) {
    base = { alt: g.base, n: new Map() };
    for (const [id, d] of Object.entries(dev)) { const s = startOf(g, geo, id); if (s) base.n.set(s, (base.n.get(s) || 0) + (d.works || 0)); }
    BASE.set(dev, base);
  }
  let n = base.n.get(c) || 0;
  for (const [id, o] of Object.entries(g.owners || {})) {
    const s = startOf(g, geo, id), w = dev[id]?.works || 0;
    if (s === c && o !== c) n -= w;
    if (o === c && s !== c) n += w;
  }
  return n;
}
