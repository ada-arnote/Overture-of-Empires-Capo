// SPDX-License-Identifier: AGPL-3.0-or-later
// Reading another game's scenario bundle, and turning it into a capo-scenario. Plain code, no AI. The spec: SPEC.txt.
// A bundle is an untrusted file. It is copied under size caps with refused key names left out, before anything reads it.
// readBundle gives a plain middle form and a receipt (kept, dropped, waiting for a rewrite); toScenario gives the scenario,
// its credit and a report card. Ownership, dates and credits are only ever written here, never by an AI.
import { crosses } from "../story/line.js";
import { monthsApart } from "../story/relations.js";
import { MATCH } from "./matcher.js";
import { checkCredit } from "../story/scenarios.js";

export const CAP = {
  chars: 64000000, // all the text in a bundle, counted together; more refuses it
  nodes: 12000000, // all the values in a bundle; more refuses it
  depth: 48, // nesting; deeper parts are left out
  string: 4000000, // one string; a longer one is cut
  array: 50000, // one list; a longer one is cut
  regions: 20000, points: 3000000, polities: 2000, pairs: 5000, beats: 200, claims: 20000, notes: 60,
  title: 60, blurb: 200, opening: 1000, fact: 400, facts: 20, rules: 4000, name: 40, credit: 200,
};
export const REFUSED = ["__proto__", "constructor", "prototype"];
// the bundle family: any lower-case name, then "-scenario-bundle", then "/2" for owners keyed by name
const SCHEMA = /^([a-z][a-z0-9-]{0,60})-scenario-bundle(?:\/(2))?$/;
const CODE = /^[A-Z]{3}$/, DAY = /^-?\d{1,4}-\d{2}-\d{2}$/, HEX = /^#[0-9a-f]{6}$/i;
// the parts our scenario has no place for: listed on the receipt as dropped
const DROPPED = {
  scenario: ["music", "languages", "accentColor", "eyebrow", "heroSubtitle", "countryNameOverrides"],
  features: ["espionage", "groups", "fronts", "socialMedia", "idleDiplomacy", "pregameHistory", "playerFocus"],
  world: ["units", "allowedUnitTypes", "markers", "warSettings", "scenarioFronts", "puppets", "groups", "groupAreas", "institutions", "powerStatus", "terrainAreas", "fortifications", "climateZones", "freezingRegions", "background", "basemap", "allowedBasemaps", "ownBasemaps", "seas", "regionTypes", "regionSovereigntyOverrides", "customCities", "prehistory", "countryTags", "idlePulseTick", "consolidatedHistory", "historyDocument", "simulationReminders", "canonContext", "canonModelVersion"],
  assets: ["cover", "flags", "tags", "stats", "institutionLogos", "cities", "countries", "regions", "terrain", "citiesGeojson", "backgroundData", "ownBasemapsData"],
  data: ["actions", "advisor", "chat", "events"],
  top: ["hubPublished", "hubUnlinked", "hubReviews", "missingBasemap"],
};

const dict = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const list = (v) => (Array.isArray(v) ? v : []);
const str = (v, n) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const own = (o, k) => Object.hasOwn(o, k);
const before = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * A safe copy of an untrusted value: refused key names left out, nesting, lists and strings cut, and the whole held
 * to CAP.chars and CAP.nodes (more throws). Each cut is noted, up to CAP.notes notes.
 */
export function safeCopy(v, notes = [], root = "bundle") {
  let chars = 0, nodes = 0;
  const note = (s) => { if (notes.length < CAP.notes) notes.push(s); };
  const walk = (x, depth, at) => {
    if (++nodes > CAP.nodes) throw new Error("too many values");
    if (typeof x === "string") {
      chars += x.length;
      if (chars > CAP.chars) throw new Error("too much text");
      if (x.length > CAP.string) { note(`${at}: a string cut to ${CAP.string} characters`); return x.slice(0, CAP.string); }
      return x;
    }
    if (typeof x === "number") return Number.isFinite(x) ? x : null;
    if (typeof x === "boolean" || x === null) return x;
    if (typeof x !== "object") return null;
    if (depth >= CAP.depth) { note(`${at}: nested too deep, left out`); return null; }
    if (Array.isArray(x)) {
      if (x.length > CAP.array) note(`${at}: a list cut to ${CAP.array} items`);
      const out = [];
      for (let i = 0; i < Math.min(x.length, CAP.array); i++) out.push(walk(x[i], depth + 1, at));
      return out;
    }
    const out = {};
    for (const k of Object.keys(x)) {
      chars += k.length;
      if (REFUSED.includes(k)) { note(`${at}: a key named ${k} refused`); continue; }
      if (k.length > 200) { note(`${at}: a key over 200 characters left out`); continue; }
      Object.defineProperty(out, k, { value: walk(x[k], depth + 1, `${at}.${k.slice(0, 40)}`), enumerable: true, writable: true, configurable: true });
    }
    return out;
  };
  return walk(v, 0, root);
}

/**
 * The other game's stock world map, as the player gives it from their own copy of that game (plan 5.3): a GeoJSON
 * FeatureCollection, each feature with a string `id` and `owner` in its properties. Untrusted: copied under the same
 * caps and refused key names as a bundle. Returns {ok: true, geo} or {ok: false, why}.
 * Terms: the region ids and borders in that file come from a boundary set that may not be passed on or sold. So this
 * file is read on the player's computer only, used for the one import, and never stored in the scenario, never sent
 * anywhere. We ship no table from its ids to our provinces and no shape made from it.
 */
export function readStockMap(raw, notes = []) {
  const no = (why) => ({ ok: false, why });
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return no("That file is not the other game's world map. It should be a GeoJSON map file named regions.geojson.");
  let geo;
  try { geo = safeCopy(raw, notes, "world map"); } catch (e) { return no(`That world map file is too big to read safely (${e.message}).`); }
  if (typeof geo.schema === "string") return no("That file is a scenario bundle, not the world map. Choose regions.geojson from your copy of the other game.");
  if (geo.type !== "FeatureCollection" || !Array.isArray(geo.features) || !geo.features.length) return no("That file is not the other game's world map: it is not a GeoJSON map with regions in it.");
  const props = geo.features.map((f) => dict(dict(f).properties));
  // every region has an id; an owner is a name, or empty for land no one holds (and the sea)
  if (!props.every((p) => typeof p.id === "string" && p.id && (p.owner == null || typeof p.owner === "string"))) return no("That file is not the other game's world map: each region in it should have an id and an owner.");
  if (!props.some((p) => typeof p.owner === "string" && p.owner.trim())) return no("That file is not the other game's world map: no region in it has an owner.");
  return { ok: true, geo };
}

/** Their regions with owners, from a map's features: the overrides win over each feature's own owner. Capped. */
function regionsOf(geo, over, notes, addPolity) {
  const regions = [];
  let points = 0;
  for (const f of list(geo.features)) {
    if (regions.length >= CAP.regions) { notes.push(`map: cut to ${CAP.regions} regions`); break; }
    const pr = dict(f?.properties), g = dict(f?.geometry), id = str(pr.id, 80) || `#${regions.length}`;
    if (!["Polygon", "MultiPolygon"].includes(g.type) || !Array.isArray(g.coordinates)) continue;
    const n = JSON.stringify(g.coordinates).split("],[").length;
    if ((points += n) > CAP.points) { notes.push(`map: cut at ${CAP.points} points`); break; }
    const owner = str(own(over, id) ? over[id] : pr.owner, 80);
    if (!owner) continue;
    regions.push({ id, owner, rings: g.coordinates });
    addPolity(owner);
  }
  return regions.length ? regions : null;
}

/** A map asset's JSON, written inline or as base64 text; null when it cannot be read. */
function assetJson(slot, notes) {
  const s = dict(slot);
  if (s.data && typeof s.data === "object") return s.data;
  if (typeof s.data !== "string") return null;
  try {
    const raw = s.encoding === "base64" ? new TextDecoder().decode(Uint8Array.from(atob(s.data), (c) => c.charCodeAt(0))) : s.data;
    return safeCopy(JSON.parse(raw), notes);
  } catch { return null; }
}

/** "#rrggbb" from a hex string or an [r, g, b] list; "" when neither. */
function colourOf(v) {
  if (typeof v === "string" && HEX.test(v)) return v.toLowerCase();
  if (Array.isArray(v) && v.length >= 3 && v.slice(0, 3).every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) return "#" + v.slice(0, 3).map((n) => n.toString(16).padStart(2, "0")).join("");
  return "";
}

/** A pair of owner keys from a record shaped {a, b}, {parties: [a, b]}, {members}, {sides} or [a, b]. */
function pairOf(r) {
  const two = Array.isArray(r) ? r : r && typeof r === "object" ? (r.a !== undefined ? [r.a, r.b] : list(r.parties || r.members || r.sides || r.countries)) : [];
  const p = two.slice(0, 2).map((x) => (Array.isArray(x) ? x[0] : x));
  return p.length === 2 && p.every((x) => typeof x === "string" && x.trim()) && p[0] !== p[1] ? p.map((x) => x.trim().slice(0, 80)) : null;
}

/** A beat line "YYYY-MM-DD text" (any dash, colon or space between), or null. */
function beatLine(line) {
  const m = String(line).trim().match(/^(-?\d{1,4}-\d{2}-\d{2})\s*[-:\u2013\u2014]*\s*(.+)$/);
  return m && !line.trim().startsWith("#") ? { date: m[1], text: str(m[2], 4000) } : null;
}

/**
 * Read a bundle (already parsed JSON, untrusted). map: {countries: {code: name}} for the countries we know, and
 * optionally stock: the other game's stock world map from the player's own file (parsed, untrusted; readStockMap),
 * used only when the bundle has no map of its own. Returns {ok: false, why, stop?} or {ok: true, form, receipt}. The form is plain data; the receipt says what was kept,
 * what waits for a rewrite and what was dropped.
 */
export function readBundle(raw, map = { countries: {} }) {
  const no = (why) => ({ ok: false, why });
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return no("That file is not a scenario bundle.");
  const notes = [];
  let b;
  try { b = safeCopy(raw, notes); } catch (e) { return no(`That bundle is too big to read safely (${e.message}).`); }
  const m = typeof b.schema === "string" ? b.schema.match(SCHEMA) : null;
  if (!m) return no("That file is not a scenario bundle this importer reads.");
  const receipt = { kept: [], rewrite: [], dropped: [], trimmed: notes };
  const keep = (k) => receipt.kept.push(k), later = (k) => receipt.rewrite.push(k), drop = (k) => receipt.dropped.push(k);
  const scenario = dict(b.scenario), data = dict(b.data), world = dict(data.world), game = dict(data.game), assets = dict(b.assets);
  const features = dict(scenario.features);
  for (const k of DROPPED.top) if (own(b, k)) drop(k);
  for (const k of DROPPED.scenario) if (own(scenario, k)) drop(`scenario.${k}`);
  for (const k of DROPPED.features) if (own(features, k)) drop(`features.${k}`);
  for (const k of DROPPED.world) if (own(world, k)) drop(`world.${k}`);
  for (const k of DROPPED.assets) if (own(assets, k)) drop(`assets.${k}`);
  for (const k of DROPPED.data) if (list(data[k]).length) drop(`data.${k}`);
  if (own(data, "prompts")) later("prompts (their prompt guidance: restated as facts by the AI step)");
  if (own(world, "countryStats")) drop("world.countryStats (all but military power)");

  // the countries: their registry, the colours asset, the owner list
  const polities = {}, colours = dict(assetJson(assets.colors, notes) || {});
  const addPolity = (key, p = {}) => {
    if (typeof key !== "string" || !key.trim() || own(polities, key) || Object.keys(polities).length >= CAP.polities) return;
    polities[key] = { name: str(p.name, CAP.name) || str(key, CAP.name), aliases: list(p.aliases).map((a) => str(a, CAP.name)).filter(Boolean).slice(0, 8), colour: colourOf(p.color) || colourOf(colours[key]), note: str(p.note, CAP.fact) };
  };
  for (const [k, p] of Object.entries(dict(world.polityOverrides))) addPolity(k, dict(p));
  for (const k of list(world.ownerCodes)) addPolity(k);
  if (Object.values(polities).some((p) => p.note)) later("country notes");

  // the map: their regions with owners, or none (then the stock world, never an empty map)
  const slot = dict(assets.regionsGeojson), geo = slot.mode === "default" ? null : assetJson(slot, notes);
  const over = dict(world.regionOwnershipOverrides);
  let regions = geo ? regionsOf(geo, over, notes, addPolity) : null, stock = false;
  if (regions) keep("map: their regions, matched to our provinces by area");
  else if (map?.stock) {
    // no map inside: the other game's stock world, from the player's own file, read for this import only (readStockMap)
    const s = readStockMap(map.stock, notes);
    if (!s.ok) return { ...s, stop: "stock" };
    regions = regionsOf(s.geo, over, notes, addPolity);
    if (!regions) return { ok: false, stop: "stock", why: "That world map file has no regions this importer can read." };
    stock = true;
    keep("map: the other game's stock world, from your own file; not kept");
  } else keep("map: none inside, so the stock world (our map's borders)");
  const proj = world.projection;
  // the stock world file is plain longitude and latitude, whatever the bundle says of its own drawing
  const projection = stock ? { type: "lonlat", laidOut: false } : { type: typeof proj === "string" ? str(proj, 40) : str(dict(proj).type, 40) || "mercator", laidOut: !!dict(proj).laidOut };

  // owners as codes or names: format 1 writes codes, format 2 names; the owners themselves are checked too
  const format = m[2] ? 2 : 1, keys = Object.keys(polities);
  const codes = keys.length > 0 && keys.every((k) => CODE.test(k));
  const ownersAre = format === 1 || (codes && world.ownerSchema !== 4) ? "codes" : "names";
  if ((format === 1) !== (ownersAre === "codes")) notes.push(`owners read as ${ownersAre}, though the schema says format ${format}`);

  const player = str(game.country, 80);
  if (player) addPolity(player);
  const claims = {};
  for (const [id, who] of Object.entries(dict(world.regionClaimants)).slice(0, CAP.claims)) {
    const c = list(who).map((x) => str(x, 80)).filter(Boolean).slice(0, 4);
    if (c.length) claims[str(id, 80)] = c;
  }
  if (Object.keys(claims).length) keep("claims: disputed land");
  // relations, treaties and wars, where the bundle holds them as records (the shapes are assumed: SPEC.txt, open questions)
  const scores = [], treaties = [], wars = [];
  const rel = world.relations;
  for (const [k, v] of Array.isArray(rel) ? rel.map((r) => [pairOf(r), dict(r).score ?? dict(r).value]) : Object.entries(dict(rel)).map(([k, v]) => [k.split("|"), v])) {
    const p = pairOf(k);
    if (p && Number.isFinite(v) && scores.length < CAP.pairs) scores.push({ a: p[0], b: p[1], score: Math.max(-100, Math.min(100, Math.round(v))) });
  }
  for (const r of [...list(world.agreements), ...list(world.treaties)]) {
    const p = pairOf(r), type = str(dict(r).type || dict(r).kind, 40);
    if (p && type && treaties.length < CAP.pairs) treaties.push({ a: p[0], b: p[1], type });
  }
  for (const r of list(world.wars)) { const p = pairOf(r); if (p && wars.length < CAP.pairs) wars.push({ a: p[0], b: p[1] }); }
  if (scores.length) keep("relations"); if (treaties.length) keep("treaties"); if (wars.length) keep("wars");
  // military power, for might by rank
  const power = {};
  for (const [k, s] of Object.entries(dict(world.countryStats)).slice(0, CAP.polities)) {
    const v = dict(s).militaryPower ?? dict(dict(s).military).power;
    if (Number.isFinite(v) && v >= 0) power[k] = v;
  }
  if (Object.keys(power).length) keep("military power (as might by rank)");
  // dated beats: a list of {date, text} or one text of "YYYY-MM-DD text" lines
  const se = dict(features.worldDirection).scriptedEvents, beats = [];
  for (const e of typeof se === "string" ? se.split(/\r?\n/) : list(se)) {
    const one = typeof e === "string" ? beatLine(e) : e && DAY.test(e.date || "") ? { date: e.date, text: str(e.text || e.title, 4000) } : null;
    if (one?.text && beats.length < CAP.beats) beats.push(one);
  }
  if (beats.length) { keep("scripted beats: date and text"); drop("scripted beats: conditions and outcomes"); }

  // card text and briefings: cut to length now, rewritten by the AI step later
  const title = str(scenario.name, CAP.title) || str(scenario.heroTitle, CAP.title) || "Imported scenario";
  const blurb = str(scenario.description || scenario.subtitle, 4000), opening = str(world.startingTimelineText, 8000), rules = str(world.simulationRules, CAP.rules);
  const priority = str(dict(features.worldDirection).priorityRules, CAP.rules);
  keep("title"); keep("start date"); if (player) keep("player's country");
  if (blurb) later("blurb"); if (opening) later("opening (their world-before briefing)"); if (rules || priority) later("house rules, as facts");

  // credit: who made it and under what licence (CC BY 4.0 on their hub); a bundle with none is for the player's own use.
  // There is always a credit, if only the title: it marks the scenario as made from someone else's work, so the shelf can tell
  const lic = dict(b.license), hub = dict(b.hubOrigin);
  const credit = {
    title: str(hub.title, CAP.credit) || str(scenario.name, CAP.credit) || title, author: str(hub.author, CAP.credit) || str(world.author, CAP.credit),
    map: str(world.mapCredit, CAP.credit), source: /^https:\/\/[^\s"'<>]+$/.test(hub.bundleUrl || "") ? hub.bundleUrl.slice(0, CAP.credit) : "", post: str(String(hub.postId ?? ""), 40),
    licence: lic.id || lic.name ? { id: str(lic.id, 40), name: str(lic.name, 80), url: /^https:\/\/[^\s"'<>]+$/.test(lic.url || "") ? lic.url.slice(0, CAP.credit) : "" } : null,
    changes: "Changes were made by import.",
  };
  keep("credit");

  // our code for each of their owners: our own country by code or name, else a country of the scenario's own
  const ours = map?.countries && typeof map.countries === "object" ? map.countries : {};
  const byName = new Map(Object.entries(ours).map(([c, n]) => [String(n).toLowerCase(), c]));
  const codeOf = {}, custom = {}, taken = new Set(Object.keys(ours));
  const all = new Set([...Object.keys(polities), ...[...scores, ...treaties, ...wars].flatMap((r) => [r.a, r.b]), ...Object.values(claims).flat(), ...Object.keys(power)]);
  for (const k of [...all].sort(before)) {
    const p = polities[k] || { name: str(k, CAP.name), aliases: [], colour: "" };
    const hit = (CODE.test(k) && own(ours, k) ? k : "") || [p.name, k, ...p.aliases].map((n) => byName.get(String(n).toLowerCase())).find(Boolean);
    if (hit) { codeOf[k] = hit; continue; }
    const c = freshCode(p.name || k, taken);
    taken.add(c);
    codeOf[k] = c;
    custom[c] = { name: p.name || str(k, CAP.name), colour: p.colour };
  }
  const form = {
    family: m[1], format, ownersAre, title, start: str(game.startDate || game.gameDate, 12), player, blurb, opening, rules, priority,
    polities, codeOf, custom, regions, stock, projection, claims, relations: scores, treaties, wars, power, beats, credit,
    notes: Object.fromEntries(Object.entries(polities).filter(([, p]) => p.note).map(([k, p]) => [k, p.note])),
  };
  return { ok: true, form, receipt };
}

/** A three-letter code for a country of the scenario's own, not one the map or the scenario already uses. Always the same for the same name. */
export function freshCode(name, taken) {
  const L = String(name).toUpperCase().replace(/[^A-Z]/g, "") || "X", A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const tries = [L.slice(0, 3), L[0] + L.slice(1).replace(/[AEIOU]/g, "").slice(0, 2), L[0] + L.slice(-2)].filter((c) => c.length === 3);
  for (const c of tries) if (!taken.has(c)) return c;
  for (const x of A) for (const y of A) if (!taken.has(L[0] + x + y)) return L[0] + x + y;
  for (const w of A) for (const x of A) for (const y of A) if (!taken.has(w + x + y)) return w + x + y;
  return "XXX";
}

/** Their relation score, -100 to 100 in seven bands, as ours, -3 to 3. */
export const BANDS = [[-100, -72, -3], [-71, -43, -2], [-42, -15, -1], [-14, 14, 0], [15, 42, 1], [43, 71, 2], [72, 100, 3]];
export const band = (score) => BANDS.find(([lo, hi]) => score >= lo && score <= hi)?.[2] ?? 0;
/** Their treaty types folded into ours; the rest become facts. Matched by words, since their ten names are not in our notes. */
export function foldTreaty(type) {
  const t = String(type).toLowerCase();
  if (/aggression/.test(t)) return ""; // a pact not to attack is not an alliance: a fact
  if (/trade|commerc|econom|customs|tariff|market/.test(t)) return "trade";
  if (/defen[cs]|guarant|protect|mutual|security/.test(t)) return "defence";
  if (/allian|allied|\bunion\b|\bpact\b/.test(t)) return "alliance";
  return "";
}
/** Might, 1 to 10, from rank by military power: the strongest 10, the weakest 1, equal powers equal might. */
export function mightByRank(power) {
  const rows = Object.entries(power).sort((a, b) => b[1] - a[1] || before(a[0], b[0])), n = rows.length, out = {};
  for (const [k, v] of rows) { const r = rows.findIndex(([, w]) => w === v); out[k] = n > 1 ? 10 - Math.floor((r * 9) / (n - 1)) : 10; }
  return out;
}

/** The two licences the shelf takes, by their id, as the credit names them. */
const LICENCE_NAMES = { "CC-BY-4.0": "CC BY 4.0", "CC0-1.0": "CC0 1.0" };
/**
 * The scenario's credit, as capo-scenario holds it: {author, title, source, licence, licenceUrl, changes}, checked by
 * checkCredit (src/story/scenarios.js), or null. Takes the middle form's credit (licence as {id, name, url}) or one
 * already in the scenario's shape. A map credit goes with the author.
 */
export function keepCredit(c) {
  if (!c || typeof c !== "object" || Array.isArray(c)) return null;
  const l = c.licence && typeof c.licence === "object" ? c.licence : null, id = str(l?.id, 40);
  const author = str(c.author, CAP.credit), map = str(c.map, CAP.credit);
  return checkCredit({
    author: map && map !== author ? (author ? `${author}; map: ${map}` : `Map: ${map}`) : author, title: str(c.title, CAP.credit), source: c.source,
    licence: l ? LICENCE_NAMES[id.toUpperCase()] || str(l.name, 80) || id : c.licence, licenceUrl: l ? l.url : c.licenceUrl, changes: str(c.changes, CAP.credit),
  });
}
/** Whether a credit's licence lets the scenario go on the shelf: CC BY 4.0 or CC0. */
export const shareable = (c) => Object.values(LICENCE_NAMES).includes(c?.licence || "");

/**
 * The capo-scenario a read bundle makes. match: matchAreas' result, or null on the stock world.
 * map: {countries: {code: name}, home: {province: code}} (home: who holds each province on our map).
 * Returns {ok: false, why} or {ok: true, scenario, report}. The scenario passes checkScenario; its `credit`
 * is one of capo-scenario's own fields, which checkScenario keeps.
 */
export function toScenario(form, match, map = { countries: {} }) {
  const no = (why) => ({ ok: false, why });
  if (!form || !form.title) return no("Nothing was read from the bundle.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.start) || Number.isNaN(Date.parse(`${form.start}T00:00:00Z`))) return no(`The scenario starts on ${form.start || "no date"}, which a capo-scenario cannot hold yet (years 0 to 9999 only).`);
  const ours = map.countries || {}, home = map.home || {}, codeOf = form.codeOf, nameOf = (c) => form.custom[c]?.name || ours[c] || c;
  const code = (k) => codeOf[k] || "";
  // land: each matched province's owner, written where it differs from our map
  const owners = {}, holds = new Set(Object.values(home));
  if (match) {
    holds.clear();
    for (const [id, c] of Object.entries(home)) if (!own(match.owners, id)) holds.add(c);
    for (const [id, k] of Object.entries(match.owners)) { const c = code(k); if (!c) continue; holds.add(c); if (home[id] !== c) owners[id] = c; }
  }
  const lands = Object.fromEntries(Object.entries(form.custom).filter(([c]) => holds.has(c)).slice(0, 80).map(([c, l]) => [c, l.colour ? { name: l.name, colour: l.colour } : { name: l.name }]));
  const known = (c) => (own(ours, c) || own(lands, c)) && (!match || !Object.keys(home).length || holds.has(c));
  const pairKey = (a, b) => { const x = code(a), y = code(b); return x && y && x !== y && known(x) && known(y) ? [x, y].sort().join("|") : ""; };
  // disputed land: splits from the matcher and their claims, grouped by who holds and who claims
  const groups = new Map();
  const dispute = (id, holder, claimant) => { if (!holder || !claimant || holder === claimant || !known(claimant)) return; const k = `${holder}|${claimant}`; if (!groups.has(k)) groups.set(k, []); if (!groups.get(k).includes(id)) groups.get(k).push(id); };
  for (const d of match?.disputes || []) { const h = code(match.owners[d.province]); for (const [o] of d.shares) dispute(d.province, h, code(o)); }
  for (const [id, r] of Object.entries(match?.regions || {})) for (const k of form.claims[r] || []) dispute(id, code(match.owners[id]), code(k));
  const add = [...groups].sort((a, b) => before(a[0], b[0])).slice(0, 24).map(([k, ids]) => { const [h, c] = k.split("|"); return { name: `${nameOf(h)} and ${nameOf(c)}`.slice(0, 60), note: `Held by ${nameOf(h)}. Claimed by ${nameOf(c)}.`.slice(0, 200), provinces: ids.slice(0, 40) }; });
  const gone = match && Object.keys(home).length ? Object.keys(ours).filter((c) => !holds.has(c)).sort(before).slice(0, 220) : [];
  // relations, treaties, wars, might
  const wars = [...new Set(form.wars.map((w) => pairKey(w.a, w.b)).filter(Boolean))].slice(0, 60).map((pair) => ({ pair }));
  const treaties = [], facts = [], seen = new Set();
  for (const t of form.treaties) {
    const pair = pairKey(t.a, t.b), kind = foldTreaty(t.type);
    if (!pair) continue;
    if (kind && !seen.has(`${pair}:${kind}`)) { seen.add(`${pair}:${kind}`); treaties.push({ pair, kind }); }
    else if (!kind) facts.push(`${nameOf(pair.split("|")[0])} and ${nameOf(pair.split("|")[1])} hold a treaty of the kind "${t.type.slice(0, 40)}".`);
  }
  const rel = {};
  for (const r of form.relations) { const p = pairKey(r.a, r.b), n = band(r.score); if (p && n && !own(rel, p) && Object.keys(rel).length < 200) rel[p] = n; }
  const might = {};
  for (const [k, n] of Object.entries(mightByRank(form.power))) { const c = code(k); if (c && known(c)) might[c] = n; }
  // house rules, cut and marked, until the AI step restates them
  const ruleFacts = [form.rules, form.priority].filter(Boolean).map((t) => `House rules (not rewritten): ${t}`.slice(0, CAP.fact));
  const allFacts = [...ruleFacts, ...facts].filter((t) => !crosses(t)).slice(0, CAP.facts).map((text) => ({ text }));
  // dated beats: one a month from the start, counted as turns (an open question), the date kept in the text
  const beats = form.beats.filter((b) => /^\d{4}-\d{2}-\d{2}$/.test(b.date) && b.date >= form.start && !crosses(b.text)).slice(0, 12)
    .map((b) => ({ text: `${b.date}: ${b.text}`.slice(0, 240), when: [], from: monthsApart(form.start, b.date) + 1 }));
  const credit = keepCredit(form.credit);
  const s = {
    kind: "capo-scenario", v: 1, id: `import-${form.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "scenario"}`,
    fiction: "Fiction: a starting point for a story game. Not news and not a forecast.",
    title: form.title, blurb: form.blurb.slice(0, 200), opening: form.opening.slice(0, 1000), start: form.start,
    owners, wars, treaties, rel, facts: allFacts, might, custom: null,
    ...(Object.keys(lands).length || add.length || gone.length ? { alt: { turn: "Imported: the world as the source scenario sets it.", lands, gone, disputes: { drop: [], add } }, balance: "" } : {}),
    ...(beats.length ? { beats } : {}),
    ...(credit ? { credit } : {}),
  };
  if ([s.title, s.blurb, s.opening, ...Object.values(lands).map((l) => l.name)].some(crosses)) return no("That scenario is refused: nothing sexual involving minors.");
  const report = {
    stock: !match, provinces: match?.provinces || 0, matched: match?.matched || 0, split: match?.split || 0, unmatched: match?.unmatched.length || 0, score: match ? match.score : 100,
    custom: Object.values(lands).map((l) => l.name), dropped: Object.entries(form.custom).filter(([c]) => !own(lands, c)).map(([, l]) => l.name),
    player: code(form.player), shareable: shareable(credit), notRewritten: !!(form.blurb || form.opening || form.rules),
  };
  report.pass = report.score >= MATCH.pass;
  report.says = report.stock ? "No map inside: the scenario uses our map's borders." : report.pass ? `${report.matched} of ${report.provinces} provinces matched, ${report.split} split.` : `Only ${report.score} in 100 of the land matched: this map is too far from ours. A map pack (desktop) or an invented world fits it better.`;
  return { ok: true, scenario: s, report };
}
