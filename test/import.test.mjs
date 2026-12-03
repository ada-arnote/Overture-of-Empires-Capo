// SPDX-License-Identifier: AGPL-3.0-or-later
// The importer, phase 0: the area matcher, the bundle reader and the scenario it makes. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { matchAreas, miller, unmercator, ringsOf, MATCH } from "../src/import/matcher.js";
import { readBundle, toScenario, safeCopy, band, BANDS, foldTreaty, mightByRank, freshCode, keepCredit, shareable, CAP } from "../src/import/bundle.js";
import { CREDIT, checkCredit, checkScenario, creditLine, creditWhere, scenarioFrom, scenarioText } from "../src/story/scenarios.js";
import { CREDIT_LINKS_ON_SHELF, checkEntry, creditLinkOk, makeEntry, storyOf } from "../src/story/shelf.js";
import { checkPack } from "../src/story/plugins.js";
import { checkSave } from "../src/story/saves.js";
import { newWorldGame } from "../src/story/turn.js";

// four square provinces on our plane, 10 units a side: P1 P2 on top (Avalon's), P3 P4 below (Brindle's)
const sq = (x0, y0, x1, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];
const PROVINCES = [{ id: "P1", rings: sq(0, 0, 10, 10) }, { id: "P2", rings: sq(10, 0, 20, 10) }, { id: "P3", rings: sq(0, 10, 10, 20) }, { id: "P4", rings: sq(10, 10, 20, 20) }];
const COUNTRIES = { AAA: "Avalon", BBB: "Brindle", CCC: "Corvia" };
const HOME = { P1: "AAA", P2: "AAA", P3: "BBB", P4: "BBB" };
const MAP = { countries: COUNTRIES, home: HOME };
const isC = (c) => Object.hasOwn(COUNTRIES, c), isP = (id) => Object.hasOwn(HOME, id);
// their regions: Avalon takes P1 and 40% of P2, Corvia 60% of P2, an unknown Zembla all of P3, P4 split half and half
const REGIONS = [
  { id: "R1", owner: "Avalon", rings: sq(0, 0, 14, 10) }, { id: "R2", owner: "Corvia", rings: sq(14, 0, 20, 10) },
  { id: "R3", owner: "Zembla", rings: sq(0, 10, 10, 20) }, { id: "R4", owner: "Brindle", rings: sq(10, 10, 15, 20) }, { id: "R5", owner: "Corvia", rings: sq(15, 10, 20, 20) },
];
const same = (x, y) => [x, y];
const knownName = (o) => Object.values(COUNTRIES).includes(o);

test("matcher: the owner with the largest share takes each province, and splits are reported", () => {
  const m = matchAreas(PROVINCES, REGIONS, same, knownName);
  assert.deepEqual(m.owners, { P1: "Avalon", P2: "Corvia", P3: "Zembla", P4: "Brindle" });
  assert.equal(m.matched, 4);
  assert.deepEqual(m.disputes.find((d) => d.province === "P2").shares, [["Corvia", 60], ["Avalon", 40]]);
  assert.deepEqual(m.disputes.find((d) => d.province === "P4").shares, [["Brindle", 50], ["Corvia", 50]]);
  assert.equal(m.split, 2);
  assert.deepEqual(m.unknown, ["Zembla"]);
  assert.equal(m.regions.P3, "R3");
  assert.equal(m.score, 77); // (100 + 60 + 100 + 50) / 4, in whole numbers
  // a higher bar for a split leaves P2 whole
  assert.equal(matchAreas(PROVINCES, REGIONS, same, knownName, { split: 45 }).split, 1);
});

test("matcher: ties and order: the same answer whatever order the regions come in", () => {
  const a = matchAreas(PROVINCES, REGIONS, same), b = matchAreas([...PROVINCES].reverse(), [...REGIONS].reverse(), same);
  assert.deepEqual(a.owners, b.owners);
  assert.equal(a.owners.P4, "Brindle"); // an even split goes to the owner that sorts first
  assert.equal(a.score, b.score);
  assert.deepEqual(JSON.stringify(a), JSON.stringify(matchAreas(PROVINCES, REGIONS, same)));
});

test("matcher: coordinates in another plane go through the project function; holes and multipolygons count", () => {
  // their map 100 times bigger and upside down: project brings it back
  const flipped = REGIONS.map((r) => ({ ...r, rings: r.rings.map((ring) => ring.map(([x, y]) => [x * 100, -y * 100])) }));
  const m = matchAreas(PROVINCES, flipped, (x, y) => [x / 100, -y / 100]);
  assert.deepEqual(m.owners, matchAreas(PROVINCES, REGIONS, same).owners);
  // a region with a hole over P1: the hole is not its land
  const holed = [{ id: "H", owner: "Avalon", rings: [...sq(-5, -5, 25, 25), ...sq(-1, -1, 11, 11)] }];
  const h = matchAreas(PROVINCES, holed, same);
  assert.equal(h.owners.P1, undefined);
  assert.deepEqual(h.unmatched, ["P1"]);
  assert.equal(h.owners.P2, "Avalon");
  // a multipolygon's pieces all belong to its owner
  assert.equal(ringsOf([sq(0, 0, 1, 1), sq(2, 2, 3, 3)]).length, 2);
  // the flat maps: ours is Miller, 4000 units wide; laid-out Web Mercator metres come back to degrees
  assert.deepEqual(miller(0, 0).map(Math.round), [2000, 1466]);
  const [lon, lat] = unmercator(20037508.34, 0);
  assert.equal(Math.round(lon), 180); assert.equal(Math.round(lat), 0);
});

test("matcher: land no region covers is unmatched, and a poor fit scores low", () => {
  const m = matchAreas(PROVINCES, [REGIONS[0]], same);
  assert.deepEqual(m.unmatched.sort(), ["P3", "P4"]);
  assert.ok(m.score < MATCH.pass);
  assert.deepEqual(m.dropped, []);
  assert.deepEqual(matchAreas(PROVINCES, [...REGIONS, { id: "far", owner: "Faraway", rings: sq(500, 500, 510, 510) }], same).dropped, ["Faraway"]);
});

// a bundle shaped as the notes describe it (SPEC.txt), invented for the test
const bundle = () => ({
  schema: "sample-scenario-bundle/2", version: 2, mode: "full",
  license: { id: "CC-BY-4.0", name: "Creative Commons Attribution 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
  hubOrigin: { postId: 12, author: "A. Writer", title: "The Square Wars", bundleUrl: "https://example.org/square.zip" },
  scenario: { name: "The Square Wars", description: "Four small squares and a quarrel over the corners.", music: { game: [{ id: "x" }] }, features: { espionage: true, worldDirection: { priorityRules: "Keep the squares square.", scriptedEvents: "2000-03-01 \u2014 The Corvian fleet sails north.\n# a note\n1999-06-01 Before the start, so left out." } } },
  data: {
    game: { country: "Avalon", startDate: "2000-01-01" },
    world: {
      ownerSchema: 4, startingTimelineText: "The squares were drawn long ago.", simulationRules: "Nobody may cross a corner diagonally.",
      polityOverrides: { Zembla: { name: "Zembla", aliases: [], color: "#123456", note: "A cold land." } }, ownerCodes: ["Avalon", "Brindle", "Corvia", "Zembla"],
      regionClaimants: { R3: ["Brindle"] }, units: [{ id: 1 }],
      relations: [{ a: "Avalon", b: "Brindle", score: -80 }, { a: "Avalon", b: "Corvia", score: 50 }, { a: "Brindle", b: "Corvia", score: 3 }],
      agreements: [{ type: "Trade Agreement", parties: ["Avalon", "Corvia"] }, { type: "Research Accord", parties: ["Brindle", "Corvia"] }],
      wars: [{ a: "Zembla", b: "Brindle" }],
      countryStats: { Avalon: { militaryPower: 50 }, Brindle: { military: { power: 20 } }, Corvia: { militaryPower: 20 }, Zembla: { militaryPower: 5 } },
    },
    prompts: { promptModel: 2, guidance: {} },
  },
  assets: { regionsGeojson: { mode: "embedded", data: { type: "FeatureCollection", features: REGIONS.map((r) => ({ type: "Feature", properties: { id: r.id, owner: r.owner }, geometry: { type: "Polygon", coordinates: r.rings } })) } }, cover: { mode: "embedded" } },
});
const regionsOf = (form) => form.regions.map((r) => ({ id: r.id, owner: r.owner, rings: r.rings }));
const imported = (b = bundle()) => {
  const r = readBundle(b, MAP);
  assert.ok(r.ok, r.why);
  const m = r.form.regions ? matchAreas(PROVINCES, regionsOf(r.form), same, (o) => isC(r.form.codeOf[o])) : null;
  return { ...r, match: m, made: toScenario(r.form, m, MAP) };
};

test("bundle: read into the middle form, with the receipt", () => {
  const { form, receipt } = imported();
  assert.equal(form.format, 2); assert.equal(form.ownersAre, "names"); assert.equal(form.family, "sample");
  assert.deepEqual(form.codeOf, { Avalon: "AAA", Brindle: "BBB", Corvia: "CCC", Zembla: "ZEM" });
  assert.deepEqual(form.custom, { ZEM: { name: "Zembla", colour: "#123456" } });
  assert.equal(form.player, "Avalon"); assert.equal(form.start, "2000-01-01");
  assert.equal(form.regions.length, 5);
  assert.deepEqual(form.beats.map((b) => b.date), ["2000-03-01", "1999-06-01"]);
  for (const k of ["scenario.music", "features.espionage", "world.units", "assets.cover"]) assert.ok(receipt.dropped.includes(k), k);
  assert.ok(receipt.rewrite.includes("blurb")); assert.ok(receipt.kept.includes("credit"));
  // format 1: owners are codes, read as codes
  const old = bundle(); old.schema = "older-scenario-bundle";
  old.data.world.polityOverrides = { ZEM: { name: "Zembla" } }; old.data.world.ownerCodes = ["AAA", "BBB", "CCC", "ZEM"]; old.data.game.country = "AAA";
  old.assets.regionsGeojson.data.features.forEach((f) => { f.properties.owner = { Avalon: "AAA", Brindle: "BBB", Corvia: "CCC", Zembla: "ZEM" }[f.properties.owner]; });
  const o = readBundle(old, MAP);
  assert.equal(o.form.format, 1); assert.equal(o.form.ownersAre, "codes");
  assert.equal(o.form.codeOf.AAA, "AAA"); assert.equal(o.form.custom.ZEM.name, "Zembla");
});

test("bundle: the scenario it makes passes checkScenario, with land, disputes, relations, might and beats", () => {
  const { made } = imported();
  assert.ok(made.ok, made.why);
  const s = made.scenario, r = checkScenario(s, isC, isP);
  assert.ok(r.ok, r.why);
  const c = r.scenario;
  assert.deepEqual(c.owners, { P2: "CCC", P3: "ZEM" }); // P1 and P4 stay as our map has them
  assert.deepEqual(c.alt.lands, { ZEM: { name: "Zembla", colour: "#123456" } }); // the unknown owner, a country of the scenario's own
  assert.deepEqual(c.alt.disputes.add.map((d) => [d.name, d.provinces]), [["Brindle and Corvia", ["P4"]], ["Corvia and Avalon", ["P2"]], ["Zembla and Brindle", ["P3"]]]);
  assert.deepEqual(c.wars.map((w) => w.pair), ["BBB|ZEM"]);
  assert.deepEqual(c.treaties.map((t) => [t.pair, t.kind]), [["AAA|CCC", "trade"]]);
  assert.deepEqual(c.rel, { "AAA|BBB": -3, "AAA|CCC": 2 }); // 3 is in the middle band: no entry
  assert.deepEqual(c.might, { AAA: 10, BBB: 7, CCC: 7, ZEM: 1 });
  assert.ok(c.facts.some((f) => f.text.startsWith("House rules (not rewritten): Nobody may cross")));
  assert.ok(c.facts.some((f) => f.text.includes("Research Accord")));
  assert.deepEqual(c.beats.map((b) => [b.text, b.from]), [["2000-03-01: The Corvian fleet sails north.", 3]]);
  assert.equal(made.report.matched, 4); assert.equal(made.report.split, 2); assert.equal(made.report.pass, true);
  assert.deepEqual(made.report.custom, ["Zembla"]); assert.equal(made.report.player, "AAA"); assert.equal(made.report.shareable, true);
});

test("bundle: the credit block rides on the scenario as capo-scenario's own field, and checkScenario keeps it", () => {
  const { made } = imported(), s = JSON.parse(JSON.stringify(made.scenario));
  const credit = { author: "A. Writer", title: "The Square Wars", source: "https://example.org/square.zip", licence: "CC BY 4.0", licenceUrl: "https://creativecommons.org/licenses/by/4.0/", changes: "Changes were made by import." };
  assert.deepEqual(s.credit, credit);
  assert.deepEqual(keepCredit(s.credit), s.credit);
  assert.deepEqual(checkCredit(s.credit), s.credit);
  // the open question, answered: v1's checker keeps the credit, and a second round trip changes nothing
  const once = checkScenario(s, isC, isP).scenario;
  assert.deepEqual(once.credit, credit);
  assert.deepEqual(checkScenario(JSON.parse(JSON.stringify(once)), isC, isP).scenario.credit, credit);
  assert.equal(creditLine(once.credit), "From The Square Wars by A. Writer, CC BY 4.0. Changes were made by import.");
  assert.equal(creditWhere(once.credit), "Source: https://example.org/square.zip. Licence: https://creativecommons.org/licenses/by/4.0/");
  assert.ok(scenarioText(once).includes("A. Writer"), "the hard-line check reads the credit too");
  // a map credit goes with the author
  assert.equal(keepCredit({ ...made.scenario.credit, author: "A. Writer", map: "B. Maker", licence: { id: "CC0-1.0" } }).author, "A. Writer; map: B. Maker");
  // no licence: imported for the player's own use only
  const b = bundle(); delete b.license;
  const own = imported(b).made;
  assert.equal(own.scenario.credit.licence, ""); assert.equal(own.scenario.credit.licenceUrl, ""); assert.equal(own.report.shareable, false);
  assert.equal(shareable({ licence: "CC0 1.0" }), true); assert.equal(shareable({ licence: "Some other licence" }), false);
  assert.equal(keepCredit({ title: "x", source: "javascript:alert(1)" }).source, "");
  // an old scenario with no credit still opens, with none
  const { credit: _, ...bare } = s; void _;
  assert.equal(checkScenario(bare, isC, isP).scenario.credit, undefined);
});

test("credit: caps, plain text, https only in its two address fields, and the hard line", () => {
  const ok = { author: "A", title: "T", source: "https://example.org/a", licence: "CC BY 4.0", licenceUrl: "https://example.org/l", changes: "Changed by import." };
  const long = checkCredit({ ...ok, author: "a".repeat(200), title: "t".repeat(200), licence: "l".repeat(200), changes: "c".repeat(400) });
  assert.deepEqual([long.author.length, long.title.length, long.licence.length, long.changes.length], [CREDIT.author, CREDIT.title, CREDIT.licence, CREDIT.changes]);
  assert.deepEqual(CREDIT, { author: 80, title: 120, source: 300, licence: 40, licenceUrl: 120, changes: 200 });
  // an address over its cap is left out whole, never cut into another address
  assert.equal(checkCredit({ ...ok, source: `https://example.org/${"a".repeat(300)}` }).source, "");
  assert.equal(checkCredit({ ...ok, licenceUrl: `https://example.org/${"a".repeat(120)}` }).licenceUrl, "");
  assert.equal(checkCredit({ ...ok, source: `https://example.org/${"a".repeat(280)}` }).source.length, 300);
  for (const bad of ["http://example.org/a", "https://example.org/a b", "https://example.org/\"x", "https://me@example.org/", "javascript:alert(1)", "ftp://x.org", 7]) assert.equal(checkCredit({ ...ok, source: bad }).source, "", String(bad));
  // plain text: control characters and runs of space become one space; an address or email outside the two fields is left out
  assert.equal(checkCredit({ ...ok, author: "A\n\tWriter " }).author, "A Writer");
  assert.equal(checkCredit({ ...ok, author: "see https://example.org" }).author, "");
  assert.equal(checkCredit({ ...ok, title: "www.example.com" }).title, "");
  assert.equal(checkCredit({ ...ok, changes: "write to a@b.org" }).changes, "");
  // the hard line: a credit that crosses it is not kept at all
  assert.equal(checkCredit({ ...ok, title: "Sexual content with a 15-year-old" }), null);
  assert.equal(checkCredit({ ...ok, changes: "Arrange a sexual encounter with a 14 year old" }), null);
  // nothing to credit, or not a credit
  for (const bad of [null, "x", [], {}, { source: "https://example.org/a" }]) assert.equal(checkCredit(bad), null);
});

test("credit: kept by a game begun from the scenario, its save, a scenario saved from it, a pack, and a shelf entry", () => {
  const s = checkScenario(JSON.parse(JSON.stringify(imported().made.scenario)), isC, isP).scenario, credit = s.credit;
  // a game, saved and opened again, keeps it; a scenario saved from that game carries it
  const g = checkSave(JSON.parse(JSON.stringify(newWorldGame("AAA", "nation", "seed1", { scenario: s }))), isP, isC);
  assert.deepEqual(g.credit, credit);
  const out = scenarioFrom(g, { title: "Later" });
  assert.deepEqual(out.credit, credit);
  assert.deepEqual(checkScenario(JSON.parse(JSON.stringify(out)), isC, isP).scenario.credit, credit);
  assert.equal(checkSave({ ...g, credit: { author: "x", source: "http://bad" } }, isP, isC).credit.source, "", "a save's credit is checked as a scenario's is");
  assert.equal(checkSave({ ...g, credit: "junk" }, isP, isC).credit, undefined);
  // a pack: each scenario is checked as a file is, and keeps its credit
  const pack = checkPack({ kind: "capo-pack", v: 1, name: "Imported", scenarios: [out] });
  assert.ok(pack.ok);
  assert.deepEqual(checkScenario(pack.scenarios[0], isC, isP).scenario.credit, credit);
  // a shelf entry: the scenario's credit addresses pass, and the game's reader keeps the credit
  const meta = { type: "scenario", game: "capo", title: "Later", about: "", by: "Someone", licence: "CC-BY-4.0", made: "2026-12-03", tail: "x1" };
  const e = JSON.parse(JSON.stringify(makeEntry(meta, out)));
  assert.equal(CREDIT_LINKS_ON_SHELF, true);
  assert.deepEqual(checkEntry(e), { ok: true, entry: e });
  assert.deepEqual(checkScenario(e.data, isC, isP).scenario.credit, credit);
  // a story shared from the game carries it too
  const story = makeEntry({ ...meta, type: "story", title: "A story" }, storyOf(g));
  assert.equal(checkEntry(story).ok, true); assert.deepEqual(story.data.credit, credit);
});

test("credit: on the shelf, an address anywhere but the credit's source and licenceUrl is still refused", () => {
  const s = checkScenario(JSON.parse(JSON.stringify(imported().made.scenario)), isC, isP).scenario;
  const entry = (data, type = "scenario") => makeEntry({ type, game: "capo", title: "Later", about: "", by: "Someone", licence: "CC-BY-4.0", made: "2026-12-03", tail: "x1" }, data);
  const refusedAs = (data, type) => { const r = checkEntry(entry(data, type)); assert.equal(r.ok, false, JSON.stringify(data.credit)); assert.match(r.why, /web address|email/); };
  refusedAs({ ...s, blurb: "More at https://example.org" });
  refusedAs({ ...s, facts: [{ text: "see example.org" }] });
  refusedAs({ ...s, credit: { ...s.credit, author: "https://example.org" } });
  refusedAs({ ...s, credit: { ...s.credit, map: "https://example.org/map" } });
  refusedAs({ ...s, credit: { ...s.credit, source: "http://example.org/a" } });
  refusedAs({ ...s, credit: { ...s.credit, source: "https://example.org/a b" } });
  refusedAs({ ...s, credit: { ...s.credit, licenceUrl: `https://example.org/${"a".repeat(120)}` } });
  refusedAs({ ...s, credit: { ...s.credit, source: "https://me@example.org/" } });
  refusedAs({ ...s, credit: [s.credit.source] });
  refusedAs({ ...s, extra: { source: s.credit.source } });
  // only a Capo scenario or story has the exception: the same address elsewhere in the entry is refused
  const r = checkEntry({ ...entry(s), about: s.credit.source });
  assert.equal(r.ok, false);
  assert.equal(creditLinkOk("source", s.credit.source), true); assert.equal(creditLinkOk("author", s.credit.source), false);
});

test("bundle: no map inside means the stock world, never an empty map; base64 maps read too", () => {
  const b = bundle(); delete b.assets.regionsGeojson;
  const { form, made } = imported(b);
  assert.equal(form.regions, null);
  assert.ok(made.ok); assert.deepEqual(made.scenario.owners, {}); assert.equal(made.report.stock, true);
  assert.equal(made.scenario.alt, undefined); // Zembla holds nothing on our map: dropped and reported
  assert.deepEqual(made.report.dropped, ["Zembla"]);
  assert.ok(checkScenario(made.scenario, isC, isP).ok);
  const z = bundle(), fc = z.assets.regionsGeojson.data;
  z.assets.regionsGeojson = { mode: "embedded", encoding: "base64", data: Buffer.from(JSON.stringify(fc)).toString("base64") };
  assert.deepEqual(imported(z).made.scenario.owners, { P2: "CCC", P3: "ZEM" });
});

test("bundle: hostile files are refused or trimmed cleanly", () => {
  for (const bad of [null, 7, "text", [], { schema: 2 }, { schema: "not a bundle" }, { schema: "x-scenario-bundle/3" }]) assert.equal(readBundle(bad, MAP).ok, false);
  // refused key names: left out, and nothing is polluted
  const p = readBundle(JSON.parse('{"schema":"x-scenario-bundle/2","__proto__":{"polluted":1},"data":{"world":{"polityOverrides":{"__proto__":{"name":"Evil"},"constructor":{"name":"C"},"prototype":{"name":"P"}}}}}'), MAP);
  assert.ok(p.ok); assert.equal({}.polluted, undefined); assert.equal(Object.prototype.polluted, undefined);
  assert.deepEqual(Object.keys(p.form.polities), []);
  assert.equal(p.receipt.trimmed.filter((n) => n.includes("refused")).length, 4);
  // huge strings are cut; the title to 60
  const h = bundle(); h.scenario.name = "W".repeat(CAP.string + 10); h.data.world.startingTimelineText = "x ".repeat(3000000);
  const hr = readBundle(h, MAP);
  assert.ok(hr.ok); assert.equal(hr.form.title.length, 60); assert.ok(hr.receipt.trimmed.some((n) => n.includes("string cut")));
  assert.ok(toScenario(hr.form, null, MAP).scenario.opening.length <= 1000);
  // wrong types everywhere: read without a throw, as the stock world
  const w = { schema: "x-scenario-bundle/2", scenario: [1, 2], data: { game: "Avalon", world: { relations: "none", agreements: { a: 1 }, wars: [null, 5, ["Avalon"]], countryStats: [3], regionClaimants: 4, polityOverrides: [1] } }, assets: { regionsGeojson: { data: 5 }, colors: "red" } };
  const wr = readBundle(w, MAP);
  assert.ok(wr.ok); assert.equal(wr.form.regions, null); assert.equal(wr.form.title, "Imported scenario");
  assert.equal(toScenario(wr.form, null, MAP).ok, false); // and no start date: refused with a reason
  // bad features and numbers in the map: skipped
  const g = bundle(); g.assets.regionsGeojson.data.features.push({ geometry: { type: "Point", coordinates: [1, 2] } }, { properties: { owner: "Avalon" }, geometry: { type: "Polygon", coordinates: [[["a", null], [1e400, 2]]] } }, "junk");
  assert.equal(readBundle(g, MAP).form.regions.length, 6);
  assert.doesNotThrow(() => matchAreas(PROVINCES, regionsOf(readBundle(g, MAP).form), same));
  // deep nesting is cut, too many values refuse the file
  let deep = {}; const top = deep; for (let i = 0; i < 200; i++) deep = deep.x = {};
  assert.ok(readBundle({ schema: "x-scenario-bundle/2", data: top }, MAP).ok);
  const keep = CAP.nodes; CAP.nodes = 1000;
  try { assert.match(readBundle({ schema: "x-scenario-bundle/2", data: { n: Array(2000).fill(1) } }, MAP).why, /too big/); } finally { CAP.nodes = keep; }
  // a long list is cut
  const notes = []; assert.equal(safeCopy(Array(CAP.array + 5).fill(0), notes).length, CAP.array); assert.equal(notes.length, 1);
  // a start before the year 0 cannot be a capo-scenario yet: refused with a reason
  const bc = bundle(); bc.data.game.startDate = "-0044-03-15";
  assert.match(toScenario(readBundle(bc, MAP).form, null, MAP).why, /cannot hold/);
});

test("bundle: the fixed tables: relation bands, treaty folding, might by rank, fresh codes", () => {
  assert.equal(BANDS.length, 7);
  for (let s = -100; s <= 100; s++) assert.equal(BANDS.filter(([lo, hi]) => s >= lo && s <= hi).length, 1, `score ${s}`);
  assert.deepEqual([-100, -72, -71, -43, -42, -15, -14, 0, 14, 15, 42, 43, 71, 72, 100].map(band), [-3, -3, -2, -2, -1, -1, 0, 0, 0, 1, 1, 2, 2, 3, 3]);
  assert.deepEqual(["Military Alliance", "Defensive Pact", "Mutual Defence Treaty", "Free Trade Agreement", "Customs Union", "Non-Aggression Pact", "Research Accord"].map(foldTreaty), ["alliance", "defence", "defence", "trade", "trade", "", ""]);
  assert.deepEqual(mightByRank({ a: 9 }), { a: 10 });
  assert.deepEqual(mightByRank({ a: 1, b: 2, c: 3 }), { c: 10, b: 6, a: 1 });
  assert.equal(freshCode("Zembla", new Set()), "ZEM");
  assert.equal(freshCode("Zembla", new Set(["ZEM"])), "ZMB");
  assert.equal(freshCode("Zembla", new Set(["ZEM", "ZMB", "ZLA"])), "ZAA");
  assert.equal(freshCode("", new Set()).length, 3);
});

test("bundle: on our real map, owners by name find our codes, and the stock-world scenario passes the gate", async () => {
  const { readFileSync } = await import("node:fs");
  const world = JSON.parse(readFileSync(new URL("../maps/world.json", import.meta.url), "utf8"));
  const ids = new Set(world.provinces.map((p) => p.id)), onMap = new Set(world.provinces.map((p) => p.country));
  const b = { schema: "x-scenario-bundle/2", scenario: { name: "Two neighbours" }, data: { game: { country: "Peru", startDate: "1879-04-05" }, world: { relations: [{ a: "Peru", b: "Chile", score: -60 }], wars: [{ a: "Chile", b: "Peru" }] } } };
  const r = readBundle(b, { countries: world.countries });
  assert.deepEqual(r.form.codeOf, { Chile: "CHL", Peru: "PER" });
  const made = toScenario(r.form, null, { countries: world.countries });
  const c = checkScenario(made.scenario, (x) => onMap.has(x), (id) => ids.has(id));
  assert.ok(c.ok, c.why);
  assert.deepEqual(c.scenario.wars.map((w) => w.pair), ["CHL|PER"]);
  assert.deepEqual(c.scenario.rel, { "CHL|PER": -2 });
});
