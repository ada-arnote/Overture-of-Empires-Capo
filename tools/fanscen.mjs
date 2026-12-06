// SPDX-License-Identifier: AGPL-3.0-or-later
// Name the regions of a fan world and cut its territories (ruling 188; the fan-world scenarios, src/story/fanscen.js).
//   node tools/fanscen.mjs [naruto|one-piece|hxh ...]     (every world with a plan when none is named)
// The import (tools/fanworld.mjs) leaves most regions "Unnamed land N". This reads maps/worlds/<id>/world.json and:
//   1. cuts each power's territory (a bloc): its seed regions, then the nearest regions of the same kind, grown over land
//      and narrow seas until the bloc is the size the canon polity had in the capture's notes;
//   2. names the regions: a seed given a name takes it (a place in the era notes' lists), a region in a bloc takes a
//      generated name of the world's own pattern, and a free fan land is named "Land of <generated>" (Naruto) or after its
//      island (One Piece). Region ids and country codes never change; only names do (and the towns that carry them);
//   3. writes src/story/fanblocs.js: { world: { bloc: [region ids] } }, read by src/story/fanscen.js.
// The same map and plan always give the same names. Run it again after tools/fanworld.mjs rebuilds a world.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NAMED = (p) => !/^Unnamed land \d+$/.test(p.name);
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const rng = (s) => { let a = hash(s); return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// the sounds each world's places are made from, and the word for what the ground is
const STYLE = {
  naruto: {
    syl: "ka shi ro to mi na ha yo ku se ri mu so ta ne fu ji ma ra he no ke wa ko sa chi ya ni to ki mo".split(" "),
    gen: (r, syl) => { const n = 2 + (r() < 0.45 ? 1 : 0); let w = ""; for (let i = 0; i < n; i++) w += syl[Math.floor(r() * syl.length)]; if (r() < 0.12) w += "n"; return w[0].toUpperCase() + w.slice(1); },
    land: (g) => `Land of ${g}`,
    terrain: { coast: "Shore", plain: "Fields", hills: "Heights", forest: "Woods", marsh: "Fen", steppe: "Steppe", desert: "Dunes", mountain: "Peak" },
  },
  op: {
    syl: "bo ra mi kal tor sa pen vi lo gum dre fu nea zy ho qui rum bel ta ox an mar gi po ke su dal ni".split(" "),
    gen: (r, syl) => { const n = 2 + (r() < 0.4 ? 1 : 0); let w = ""; for (let i = 0; i < n; i++) w += syl[Math.floor(r() * syl.length)]; return w[0].toUpperCase() + w.slice(1); },
    land: (g, r) => [`${g} Island`, `Port ${g}`, `${g} Reef`, `${g} Isles`, `${g} Cay`, `${g} Kingdom`][Math.floor(r() * 6)],
    terrain: { coast: "Coast", plain: "Downs", hills: "Heights", forest: "Woods", marsh: "Fen", steppe: "Steppe", desert: "Sands", mountain: "Peak" },
  },
};

// Each world's plan: blocs [key, size, seeds, ...] (a seed: a region id, [x, y] for the nearest free region, or [x, y, "Name"]
// for the nearest free region, which takes that name), and renames { id: name } with country names { code: name }.
const PLAN = {
  naruto: {
    style: "naruto",
    // the canon layout of the great lands, which the map lacks: Fire at the centre, Earth to its north-west, Wind in the south-west desert,
    // Lightning to the north-east, Water on the eastern islands (the owner's brief; docs/plans/fanworlds/naruto.md)
    rename: { "LNO-349": "Land of Wind", "LNO-430": "Land of Wind", "LAF-134": "Land of Snow" },
    countries: { LNO: "Land of Wind", LAF: "Land of Snow" },
    blocs: [
      ["fire", 10, ["LAI-157", "LAI-391"]], ["senju", 4, [[1640, 1440]]], ["uchiha", 4, [[1500, 1330]]],
      ["earth", 7, ["LAR-293"]], ["lightning", 7, [[2950, 900, "Land of Lightning"]]], ["wind", 19, ["LNO-349", "LNO-430", "DSR-397"]],
      ["water", 20, [[3560, 2330, "Land of Water"]]], ["rain", 2, [[1400, 1130, "Land of Rain"]]], ["grass", 4, [[1300, 1230, "Land of Grass"]]],
      ["rice", 2, [[1800, 1150, "Land of Rice Fields"]]], ["waterfall", 2, ["LAO-111"]], ["iron", 2, [[1560, 640, "Land of Iron"]]],
      ["snow", 2, ["LAF-134"]], ["waves", 2, [[2490, 1410, "Land of Waves"]]], ["whirlpool", 1, [[2370, 1200, "Land of Whirlpool"]]],
      ["steam", 3, [[700, 1180, "Land of Hot Water"]]],
    ],
  },
  // Hunter x Hunter keeps the names the map has: the plan only cuts the territories the eras move (the Ants' lands, the Zoldyck estate,
  // the mafia's Yorknew, and the Dark Continent's eight regions, which the last era opens to claims)
  hxh: {
    style: "naruto", rename: {}, countries: {},
    blocs: [["ants", 2, ["NGR-12", "RPB-5"]], ["zoldyck", 1, ["REL-27"]], ["yorknew", 1, ["UNI-21"]], ["darkN", 2, ["DRK-143", "DAK-145"]], ["darkW", 2, ["DAR-144", "DAC-146"]], ["darkS", 1, ["DAI-150"]], ["darkGates", 3, ["DAT-149", "DAO-147", "DAN-148"]]],
  },
  "one-piece": {
    style: "op",
    // the map's seas, read from the named islands: the New World in the west half, Paradise east of the Red Line (which also closes the
    // map's two ends), East Blue in the north-east, North Blue north-west, West Blue south-west, South Blue south-east. Canon places the
    // map lacks take the nearest free island (the era notes' place lists, docs/plans/fanworlds/one-piece.md)
    rename: { "DNQ-264": "Dressrosa", "RED-185": "Reverse Mountain", "RDL-223": "Mary Geoise", "RDL-147": "Red Port", "GNT-47": "Elbaf", "GKN-254": "Dawn Island" },
    countries: { RED: "Reverse Mountain" }, // the source map labels the centre crossing as the Government's seat; the manga puts Mary Geoise on the far side
    blocs: [
      // the Red Line as the manga has it: Mary Geoise and Red Port on the edge band, where the map wraps, are the Government's; the rest of
      // the Red Line stays its own empty land (uninhabited), and Reverse Mountain, the centre crossing, belongs to nobody (any crew may pass)
      ["wg", 4, ["RDL-223", "RDL-147", [3640, 1080, "Enies Lobby"], [3760, 1240, "Impel Down"]]],
      ["marines", 3, ["MRN-245", [4020, 1300, "G-1"], [3960, 900, "G-5"]]], ["wano", 2, ["BST-44", [1200, 860, "Kano Kuni"]]],
      ["totto", 8, [[1400, 1500, "Totto Land"], [1300, 1620, "Toroa Island"]]], ["sphinx", 1, [[1700, 1250, "Sphinx Island"]]], ["beehive", 1, [[1000, 700, "Beehive Island"]]],
      ["elbaf", 1, ["GNT-47"]], ["fishman", 1, [[160, 1060, "Fish-Man Island"]]], ["dressrosa", 2, ["DNQ-264", "DNQ-64"]],
      ["alabasta", 1, ["ALB-45"]], ["sky", 1, ["ENL-54"]], ["water7", 3, ["WTR-63", [3560, 1120, "Pucci"], [3430, 1010, "St. Poplar"]]],
      ["thriller", 2, ["THR-56", [3700, 1150, "Florian Triangle"]]], ["kuja", 2, [[3800, 1300, "Amazon Lily"], [3880, 1360, "Rusukaina"]]],
      ["kuraigana", 1, [[1000, 1750, "Kuraigana"]]], ["revolution", 2, [[500, 1300, "Baltigo"], [400, 1200, "Momoiro Island"]]],
      ["germa", 1, ["VNS-11"]], ["goa", 2, ["GKN-254", [3380, 260, "Goat Island"]]], ["foosha", 1, [[3440, 360, "Foosha Village"]]],
      ["conomi", 3, ["CNM-256"]], ["drum", 1, ["DRM-48"]], ["ohara", 1, ["OHR-90"]], ["cactus", 1, ["BRQ-51"]],
      ["loguetown", 1, [[3280, 470, "Loguetown"]]], ["laughtale", 3, [[1700, 450, "Laugh Tale"]]], ["godvalley", 1, [[1550, 1700, "God Valley"]]],
      ["redforce", 1, [[3600, 300, "Red Force Bay"]]], ["egghead", 1, [[1700, 700, "Egghead"]]], ["elegia", 1, [[2200, 1300, "Elegia"]]],
    ],
  },
};

function build(id) {
  const plan = PLAN[id], dir = path.join(ROOT, "maps", "worlds", id), wf = path.join(dir, "world.json"), cf = path.join(dir, "cities.json");
  const crlf = readFileSync(wf, "utf8").includes("\r\n"), world = JSON.parse(readFileSync(wf, "utf8")), cities = existsSync(cf) ? JSON.parse(readFileSync(cf, "utf8")) : null;
  const st = STYLE[plan.style], by = new Map(world.provinces.map((p) => [p.id, p])), adj = new Map(world.provinces.map((p) => [p.id, new Set()]));
  for (const [a, b] of [...world.neighbours, ...world.sea]) { adj.get(a)?.add(b); adj.get(b)?.add(a); }
  const old = new Map(world.provinces.map((p) => [p.id, p.name])), used = new Set(world.provinces.filter(NAMED).map((p) => p.name)), claimed = new Map(), blocs = {};
  const dist = (p, x, y) => Math.hypot(p.label[0] - x, p.label[1] - y);
  const free = (p) => !claimed.has(p.id) && !NAMED(p);
  const give = (p, name) => { p.name = name; used.add(name); const c = world.countries[p.country], mine = world.provinces.filter((q) => q.country === p.country); if (mine.length === 1 || /^Unnamed land/.test(c || "")) world.countries[p.country] = name; };
  for (const [id2, n] of Object.entries(plan.rename)) { by.get(id2).name = n; used.add(n); }
  for (const [c, n] of Object.entries(plan.countries)) world.countries[c] = n;
  for (const [key, size, seeds] of plan.blocs) {
    const mem = [];
    for (const s of seeds) {
      if (typeof s === "string") { mem.push(s); claimed.set(s, key); continue; }
      const p = world.provinces.filter(free).sort((a, b) => dist(a, s[0], s[1]) - dist(b, s[0], s[1]))[0];
      if (!p) continue;
      claimed.set(p.id, key); mem.push(p.id);
      if (s[2]) give(p, s[2]);
    }
    const mid = () => { const ps = mem.map((m) => by.get(m)); return [ps.reduce((t, p) => t + p.label[0], 0) / ps.length, ps.reduce((t, p) => t + p.label[1], 0) / ps.length]; };
    while (mem.length < size) {
      const [cx, cy] = mid(), edge = new Set(); for (const m of mem) for (const n of adj.get(m) || []) if (free(by.get(n))) edge.add(n);
      // an island bloc may have nothing free beside it: then the nearest free region on the map
      const pool = edge.size ? [...edge].map((n) => by.get(n)) : world.provinces.filter(free);
      const next = pool.sort((a, b) => dist(a, cx, cy) - dist(b, cx, cy) || (a.id < b.id ? -1 : 1))[0];
      if (!next) break;
      claimed.set(next.id, key); mem.push(next.id);
    }
    blocs[key] = mem;
  }
  // names: bloc regions "<generated> <ground>", the rest of the unnamed land a land of its own
  const ODD = /sashimi|sushi|kimono|ninja|nise/i, fresh = (r) => { for (let i = 0; i < 40; i++) { const g = st.gen(r, st.syl); if (!ODD.test(g) && !used.has(g) && !used.has(st.land(g, r))) return g; } return st.gen(r, st.syl) + hash(String(r())).toString(36).slice(0, 2); };
  for (const p of world.provinces) {
    if (NAMED(p)) continue;
    const r = rng(`${id}/${p.id}`), g = fresh(r), key = claimed.get(p.id);
    const name = key ? `${g} ${st.terrain[world.terrain?.[p.id]] || "Land"}` : st.land(g, r);
    give(p, name);
  }
  if (cities) for (const c of cities.cities) { const prov = by.get(c[4]); if (prov && old.get(c[4]) !== prov.name && c[0] === old.get(c[4])) c[0] = prov.name; }
  const eol = crlf ? "\r\n" : "\n", dump = (o) => JSON.stringify(o).replace(/\n/g, eol);
  writeFileSync(wf, dump(world));
  if (cities) writeFileSync(cf, dump(cities));
  return { id, blocs, named: world.provinces.filter((p) => !/^Unnamed/.test(p.name)).length, total: world.provinces.length };
}

const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PLAN);
const file = path.join(ROOT, "src", "story", "fanblocs.js");
let out = {};
if (existsSync(file)) { const m = readFileSync(file, "utf8").match(/\/\*BLOCS\*\/(.*)\/\*END\*\//s); if (m) out = JSON.parse(m[1]); }
for (const id of want) { if (!PLAN[id]) continue; const r = build(id); out[id] = r.blocs; console.log(id, `${r.named}/${r.total} named`, Object.entries(r.blocs).map(([k, v]) => `${k}:${v.length}`).join(" ")); }
const head = "// SPDX-License-Identifier: AGPL-3.0-or-later\n// Each fan power's territory: region ids by world and bloc. Made by tools/fanscen.mjs from maps/worlds/<id>/world.json; do not edit by hand.\n";
writeFileSync(file, `${head}export const BLOCS = /*BLOCS*/${JSON.stringify(out)}/*END*/;\n`);
