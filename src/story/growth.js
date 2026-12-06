// SPDX-License-Identifier: AGPL-3.0-or-later
// Story rules 14 (ruling 182): where the war rules find a game's growth and its rivals' tempers. Each province keeps two
// tracks (develop.js); each country a ledger of coin and projects; the leading countries a temper and an aim
// (tempers.js). state.js startGrowth makes them; this file reads them for war.js, fronts.js, rivals.js, terms.js,
// allies.js and relations.js.
// A leaf: it imports no rules file that imports it (tools/bundle.mjs takes no loop of imports).
// g.dev is replaced, never changed in place, whenever a province's tracks change: the works count below is kept by it.
/** A country's temper ("" when it has none; the player's country never has one while the player commands it). */
export const temperOf = (g, c) => (c && c === g.player && g.mode !== "citizen" ? "" : g.tempers?.[c]?.[0] || "");
/** A country's aim ("" when it has none). */
export const aimOf = (g, c) => g.tempers?.[c]?.[1] || "";
/** The provinces `c` owns (the legal owner), sorted. */
export const ownedIds = (g, geo, c) => (geo.all || []).filter((id) => geo.owner(id) === c);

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
