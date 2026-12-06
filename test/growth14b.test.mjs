// SPDX-License-Identifier: AGPL-3.0-or-later
// Story rules 14, the designs completed (ruling 182; plan capo-improve.md 1.3 to 1.5): projects month by month, the
// year's sum, forts and might, tempers on fronts and at the peace, aims for any country, intents, the yearly
// standing, the age, held ambitions and the fall, and each start's tempers. Nothing is wired into a turn yet; the
// last test drives the functions over a few seeded years by hand, the way lane A's turn will.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEV, PROJECTS, POLICY_PROJECT, begin, buildWords, chooseBuild, councilOrder, doneWords, fortPart, keepGrowth, mightParts, mightRoom, newLedger, readBuild, settleProjects, slotsFor, startInvented, TERRAIN_WORKS, startWorld, worksOf, yearLine, yearOf } from "../src/story/develop.js";
import { AIMS, POSTURES, TEMPERS, TEMPER_IDS, TERM_IDS, aimCount, intentOf, postureFor, pressing, rivalBuild, temperLine, temperedOf, termsFor, warGate } from "../src/story/tempers.js";
import { TEMPER_ROWS, tempersFor } from "../src/story/temperrows.js";
import { FALL_SETTING, ageState, fallCheck, fallLine, holdState, holdStep, holdWords, leaning, mandateYear, monthOf, rankOf, rankWords, yearStanding } from "../src/story/score.js";
import { AMBITIONS } from "../src/story/ambitions.js";
import { PACE } from "../src/story/rivals.js";
import { POLICIES } from "../src/story/typed.js";
import { TERRAIN } from "../src/map/worldgen.js";
import { AUTHORED } from "../src/story/authored.js";
import { ALTHIST } from "../src/story/althist.js";
import { SCENARIOS } from "../src/story/scenarios.js";
import { MIGHT } from "../src/story/war.js";

const WORLD = JSON.parse(readFileSync(new URL("../maps/world.json", import.meta.url), "utf8"));

test("develop: starts on an invented world, a ledger, a project begun and finished in its months", () => {
  assert.deepEqual([startInvented({ capital: true, terrain: "desert" }), startInvented({ terrain: "coast" }), startInvented({ terrain: "mountain", might: 7 })], [{ works: 2, forts: 0 }, { works: 1, forts: 0 }, { works: 1, forts: 0 }]);
  for (const t of Object.keys(TERRAIN_WORKS)) assert.ok(TERRAIN.includes(t), `${t} is a terrain word`);
  const dev = startWorld([{ id: "P-1", country: "POL", capital: true, ranked: true }, { id: "P-2", country: "POL", ranked: false }, { id: "X-1", country: "XXX", terrain: "plain" }], (c) => (c === "POL" ? 7 : 2));
  assert.deepEqual(dev, { "P-1": { works: 3, forts: 0 }, "P-2": { works: 1, forts: 0 }, "X-1": { works: 1, forts: 0 } });
  assert.equal(worksOf(dev, ["P-1", "P-2"]), 4);
  const l = newLedger(4);
  assert.deepEqual(l, { coin: 10, running: [], army: 0, fleet: 0, worksStart: 4 });
  // a fort in a border province: 2 coin on the day, 9 months, then "fortified -5" in the attack's sum
  const b = begin(l, "fort", { provinces: 2, id: "P-2", place: "Lublin" }, dev["P-2"], 100);
  assert.deepEqual([b.ok, b.ledger.coin, b.line], [true, 8, "begins a fort in Lublin, for 2 coin over 9 months"]);
  assert.match(begin(b.ledger, "works", { provinces: 2, id: "P-1", place: "Warsaw" }, dev["P-1"], 100).why, /1 project already under way/);
  const early = settleProjects(b.ledger, dev, 108);
  assert.deepEqual([early.done, early.ledger.running.length, early.dev], [[], 1, dev], "not yet");
  const s = settleProjects(b.ledger, dev, 109);
  assert.deepEqual([s.done, s.ledger.running, s.dev["P-2"]], [[{ kind: "fort", id: "P-2", level: 1 }], [], { works: 1, forts: 1 }]);
  assert.equal(dev["P-2"].forts, 0, "the old map is not changed");
  assert.equal(doneWords(s.done[0], "Lublin"), "a fort stands in Lublin (forts 1)");
  assert.deepEqual(fortPart(s.dev["P-2"].forts), ["fortified", -5]);
  assert.deepEqual(fortPart(0), ["", 0]);
  const parts = [["its generals", 6], fortPart(1)].filter(([w]) => w);
  assert.equal(parts.map(([w, n]) => `${w} ${n > 0 ? "+" : ""}${n}`).join(", "), "its generals +6, fortified -5", "the preview's words");
  // a province taken while its fort is built: the work stops and the coin is lost
  const lost = settleProjects(b.ledger, dev, 105, (id) => id !== "P-2");
  assert.deepEqual([lost.stopped.length, lost.ledger.running.length, lost.ledger.coin], [1, 0, 8]);
  // the army: raised one level a project, 2 at most
  let a = { ...newLedger(0), coin: 20 };
  for (const m of [0, 12]) { const r = begin(a, "army", { provinces: 3 }, null, m); assert.ok(r.ok, r.why); a = settleProjects(r.ledger, {}, m + 12).ledger; }
  assert.deepEqual([a.army, a.coin], [2, 12]);
  assert.match(begin(a, "army", { provinces: 3 }, null, 24).why, /stands at 2, the most/);
  assert.equal(buildWords("army"), "raising the army");
});

test("develop: the year's sum from the ledger, might held to 2 over the table with strength's own parts, and the save", () => {
  const dev = { A: { works: 3, forts: 0 }, B: { works: 2, forts: 1 }, C: { works: 1, forts: 0 } };
  const y = yearOf({ ...newLedger(6), army: 1, coin: 10 }, dev, ["A", "B", "C"], ["C"], { trade: 1, wars: 1 });
  assert.deepEqual(y.sum.parts, [["works", 1], ["trade treaties", 1], ["the army above its table", -1], ["wars", -1]]);
  assert.deepEqual([y.coin, y.step], [10, 2]);
  assert.equal(yearLine(y), "the year's sum: works +1, trade treaties +1, the army above its table -1, wars -1: 0; coin 10, treasury sound");
  assert.equal(yearOf({ ...newLedger(0), coin: 20 }, { A: { works: 3 } }, ["A"], [], { trade: 3 }).coin, DEV.coin, "20 at most");
  // strength() already gives "a third more land" +1: the growth parts get the 1 left
  const land = [["a third more land than it began with", 1], ["weary of war", -1]];
  assert.equal(mightRoom(land), 1);
  assert.deepEqual(mightParts({ army: 2, works: 9, worksStart: 6 }, mightRoom(land)), [["army raised", 1]]);
  assert.deepEqual(mightParts({ army: 1, works: 9, worksStart: 6 }, mightRoom([])), [["army raised", 1], ["its works", 1]]);
  assert.deepEqual(mightParts({ army: 2 }, 0), []);
  const kept = keepGrowth({ dev: { "P-1": { works: 9, forts: 1 }, nope: { works: 1 } }, ledgers: { POL: { coin: 50, running: [{ kind: "fort", id: "P-1", from: 1, due: 10, to: 1 }, { kind: "castle", from: 1, due: 2 }], army: 7, fleet: 1, worksStart: 4 }, ZZZ: {} } }, (id) => id === "P-1", (c) => c === "POL");
  assert.deepEqual(kept, { dev: { "P-1": { works: 3, forts: 1 } }, ledgers: { POL: { coin: 20, running: [{ kind: "fort", id: "P-1", from: 1, due: 10, to: 1 }], army: 2, fleet: 1, worksStart: 4 } } });
  assert.deepEqual(keepGrowth(null), { dev: {}, ledgers: {} });
});

test("develop: building by rule, the council's choice, the policies and the player's typed words", () => {
  const mine = [{ id: "C", capital: true, works: 2, forts: 0 }, { id: "B1", border: true, works: 0, forts: 1 }, { id: "B2", border: true, works: 1, forts: 0 }];
  const c = { coin: 9, running: [], provinces: 3, coastal: true, might: 4, army: 0, fleet: 0 };
  assert.deepEqual(chooseBuild(["fort"], c, mine), { kind: "fort", id: "B2" }, "the least fortified border");
  assert.deepEqual(chooseBuild(["works"], c, mine), { kind: "works", id: "C" }, "where works stand highest");
  assert.deepEqual(chooseBuild(["works"], c, mine, { C: { works: 3, forts: 0 } }), { kind: "works", id: "B2" }, "the map's tracks win over the list's");
  assert.deepEqual(chooseBuild(councilOrder(false), c, mine).kind, "works");
  assert.deepEqual(chooseBuild(councilOrder(true), c, mine).kind, "fort");
  assert.equal(chooseBuild(["army"], { ...c, coin: 3 }, mine), null, "too dear");
  assert.equal(chooseBuild(councilOrder(false), { ...c, running: [{ kind: "army" }] }, mine), null, "no slot");
  for (const [policy, kind] of Object.entries(POLICY_PROJECT)) { assert.ok(POLICIES.some((p) => p[0] === policy), policy); assert.ok(PROJECTS[kind]); }
  const find = (n) => ({ lublin: { id: "POL-1", name: "Lublin" }, gdansk: { id: "POL-2", name: "Gdansk" } })[n.trim()] || null;
  assert.deepEqual(readBuild("Build a fort in Lublin", find), { kind: "fort", id: "POL-1", said: "Understood as: a fort in Lublin" });
  assert.deepEqual(readBuild("fortify Lublin.", find), { kind: "fort", id: "POL-1", said: "Understood as: a fort in Lublin" });
  assert.deepEqual(readBuild("build roads and a port in Gdansk", find), { kind: "works", id: "POL-2", said: "Understood as: works in Gdansk" });
  assert.deepEqual(readBuild("raise the army", find), { kind: "army", said: "Understood as: raising the army" });
  assert.deepEqual(readBuild("build a fleet", find), { kind: "fleet", said: "Understood as: a fleet" });
  assert.equal(readBuild("build a fort in Atlantis", find), null);
  assert.equal(readBuild("lower taxes", find), null);
});

test("tempers: the war bar never asks less than a lead of 1; postures, terms, calls and building by temper", () => {
  for (const t of TEMPER_IDS) for (const [pace, p] of Object.entries(PACE)) {
    const g = warGate(t, p, { own: true });
    assert.ok(g.edge >= 1, `${t} on ${pace}`);
    for (const [w] of g.parts) assert.match(w, new RegExp(`^${TEMPERS[t].words}: `), "each part names its temper");
  }
  assert.deepEqual(warGate("expansionist"), { grudge: -1, edge: 1, parts: [["Expansionist: quicker to quarrel", 1], ["Expansionist: wants a smaller lead in strength", -1]] });
  assert.deepEqual(warGate("revanchist", undefined, { own: true }), { grudge: -1, edge: 2, parts: [["Revanchist: land that was its own", 1]] });
  assert.deepEqual(warGate("revanchist"), { grudge: -2, edge: 2, parts: [] });
  assert.deepEqual(warGate("none"), { grudge: -2, edge: 2, parts: [] });
  for (const t of TEMPER_IDS) for (const own of [true, false]) for (const weaker of [true, false]) assert.ok(POSTURES[postureFor(t, { own, weaker })], t);
  assert.deepEqual([postureFor("revanchist", { own: true }), postureFor("revanchist"), postureFor("opportunist", { weaker: true }), postureFor("guardian"), postureFor("x")], ["main", "press", "main", "hold", null]);
  const priced = [{ id: "keep", price: 5, at: "P-1" }, { id: "keep", price: 12, at: "P-2" }, { id: "back", price: 3, at: "P-3" }, { id: "tribute", price: 10 }, { id: "cut", price: 10 }];
  for (const p of priced) assert.ok(TERM_IDS.includes(p.id));
  assert.deepEqual(termsFor("expansionist", priced, 20), { asks: [priced[1], priced[0], priced[2]], price: 20, why: "Expansionist: asks the land it holds first" });
  assert.deepEqual(termsFor("revanchist", priced, 20).asks.map((x) => x.id), ["back", "keep", "keep"]);
  assert.deepEqual(termsFor("merchant", priced, 15).asks.map((x) => x.id), ["tribute", "back"]);
  assert.deepEqual(termsFor("isolationist", priced, 2), { asks: [{ id: "white", price: 0 }], price: 0, why: "Isolationist: no terms its score can buy" });
  const mine = [{ id: "C", capital: true, works: 1, forts: 0 }, { id: "B", border: true, works: 0, forts: 0 }], c = { coin: 9, provinces: 2, might: 4, coastal: true };
  assert.deepEqual(rivalBuild("guardian", c, mine), { kind: "fort", id: "B" });
  assert.deepEqual(rivalBuild("merchant", c, mine), { kind: "works", id: "C" });
  assert.deepEqual(rivalBuild("expansionist", c, mine), { kind: "army" });
  assert.equal(rivalBuild("none", c, mine), null);
});

test("tempers: aims counted for any country, the card's line, intents weighed by temper and aim, six at most", () => {
  for (const a of AIMS) assert.ok(AMBITIONS[a] && aimCount(a).need >= 0, a);
  assert.deepEqual(aimCount("grow", { holds: 10, base: 8 }), { have: 10, need: 10 });
  assert.deepEqual(aimCount("grow", { holds: 30, base: 20 }), { have: 25, need: 25 }, "never past the need");
  assert.deepEqual(aimCount("restore", { wanted: 4, back: 2 }), { have: 2, need: 4 });
  assert.deepEqual(aimCount("trade", { treaties: 7, gauges: { t: 3 } }), { have: 6, need: 6 });
  assert.deepEqual(aimCount("golden", { grown: 5 }), { have: 5, need: 12 }); // story rules 14: works and might grown (owner, "a golden age")
  assert.deepEqual(aimCount("nothing"), { have: 0, need: 0 });
  const r = aimCount("restore", { wanted: 4, back: 2 });
  assert.equal(temperLine("revanchist", AMBITIONS.restore.title, r.have, r.need), "Temper: Revanchist. Aim: What was ours, 2 of 4.");
  const near = [{ code: "B", rel: -3, lead: 2, own: true, treaty: "" }, { code: "C", rel: 1, lead: 3, treaty: "trade" }, { code: "D", rel: -3, lead: 1, treaty: "" }];
  const base = PACE.lively;
  assert.deepEqual(intentOf("A", "revanchist", { aim: "restore", have: 0, need: 4, base, neighbours: near }), { country: "A", kind: "war", on: "B", press: 7, why: "Revanchist: land that was its own" });
  assert.equal(intentOf("A", "revanchist", { aim: "restore", have: 0, need: 4, base, neighbours: near, atWar: true }).kind, "demand", "no second war while it fights one");
  assert.deepEqual(intentOf("A", "merchant", { aim: "trade", have: 2, need: 6, base, neighbours: near, open: "works" }), { country: "A", kind: "treaty", on: "C", press: 7, why: "Merchant: trade first" });
  assert.equal(intentOf("A", "isolationist", { aim: "peace", base, neighbours: near, open: "fort" }).kind, "build");
  assert.equal(intentOf("A", "isolationist", { aim: "peace", base, neighbours: near }), null, "nothing it wants to do");
  assert.equal(intentOf("A", "guardian", { aim: "friends", have: 0, need: 3, base, neighbours: [{ code: "D", rel: -3, lead: 9 }] }), null, "a Guardian never starts a war");
  assert.equal(intentOf("A", "expansionist", { aim: "grow", base, neighbours: [{ code: "D", rel: -1, lead: 1 }] }).kind, "war", "an Expansionist goes to war less bitter and with a lead of 1");
  assert.equal(intentOf("A", "none", {}), null);
  const many = "ABCDEFGH".split("").map((c, i) => ({ country: c, kind: "build", on: "fort", press: i % 3, why: "" }));
  assert.deepEqual(pressing([...many, null]).map((x) => x.country), ["C", "F", "B", "E", "H", "A"]);
});

test("score: months, the year's table and rank, the age, holding an ambition three years at least, and the fall", () => {
  assert.equal(monthOf("2026-12-01") - monthOf("2026-01-31"), 11);
  assert.equal(monthOf("0800-01-01"), 9600, "before the year 1000 too");
  const y = yearStanding({ POL: { land: 5, works: 4 }, DEU: { land: 6, works: 9 }, CZE: { land: 2 } });
  assert.deepEqual(y.totals, { POL: 19, DEU: 27, CZE: 6 });
  assert.deepEqual(y.table.map(([c, , r]) => [c, r]), [["DEU", 1], ["POL", 2], ["CZE", 3]]);
  assert.deepEqual(y.parts.POL, [["land", 15], ["works", 4]]);
  assert.equal(rankWords(rankOf(y.table, "POL")), "Ranked 2 of 3 among nations");
  assert.equal(rankOf(y.table, "XXX"), null);
  assert.deepEqual(leaning(rankOf(y.table, "POL")).why, "ranked 2 among nations");
  assert.deepEqual(ageState("2026-12-01", 25, "2030-03-01"), { end: "2051-12-01", over: false, left: 21, words: "The age ends in 2051, 21 years from now", reckon: false });
  assert.equal(ageState("2026-12-01", 10, "2036-12-15", "2036-11-15").reckon, true, "the turn that crosses the end");
  assert.equal(ageState("2026-12-01", 10, "2037-01-15", "2036-12-15").reckon, false, "and only that turn; the game plays on");
  assert.equal(ageState("2026-12-01", null, "2999-01-01").words, "The age has no end");
  // three treaties signed in year one: held, not met, until three years from choosing
  let at = null;
  const since = monthOf("2027-01-01"), stands = (m) => m - since >= 6;
  for (let m = since; m <= since + 48; m++) {
    at = holdStep(at, stands(m), m);
    const s = holdState("friends", since, at, m);
    if (m - since < 42) assert.equal(s.met, false, `month ${m - since}`);
    if (m - since === 12) assert.equal(holdWords(s), "held 0 of 3 years");
    if (m - since === 42) assert.deepEqual([s.met, s.grade], [true, "gold"]);
  }
  assert.equal(holdStep(5, false, 9), null, "it slips: the count starts again");
  let rec = [];
  for (const step of [2, 0, 0, 0]) rec = mandateYear(rec, step);
  assert.deepEqual(rec, [0, 0, 0]);
  assert.deepEqual(fallCheck(rec), { falls: true, why: "the mandate stood at rejected at the end of 3 years running", then: { council: "replaced", ambition: "paused", income: -1 } });
  assert.deepEqual(fallCheck(rec, false), { falls: false, why: "the fall of governments is turned off", then: null });
  assert.equal(fallCheck(rec, true, "citizen").falls, false, "a citizen holds no office");
  assert.equal(fallCheck([1, 0, 0]).falls, false);
  assert.equal(FALL_SETTING.on, true);
  assert.match(fallLine("Poland", "leader"), /you leave office and go on as a citizen/);
});

test("starts: every authored start and alternate history has rows; each row is a known temper and aim for a country on its map", () => {
  const known = new Set(Object.keys(WORLD.countries));
  const starts = [...SCENARIOS, ...AUTHORED, ...ALTHIST];
  for (const s of starts) {
    const rows = TEMPER_ROWS[s.id];
    assert.ok(rows, `${s.id} has an entry`);
    const merged = new Set(Object.values(s.overlay?.merge || {}).flat()), here = new Set([...known, ...Object.keys(s.overlay?.lands || {})].filter((c) => !merged.has(c)));
    for (const [c, [t, a]] of Object.entries(rows)) {
      assert.ok(here.has(c), `${s.id}: ${c} is on its map`);
      assert.ok(TEMPERS[t] && AIMS.includes(a), `${s.id}: ${c}`);
    }
    // the countries the start itself makes strong (might 5 or more in its own block) are authored, not dealt
    for (const [c, m] of Object.entries(s.overlay?.might || s.might || {})) if (m >= 5) assert.ok(rows[c], `${s.id}: ${c} at might ${m} has a row`);
  }
  assert.deepEqual(Object.keys(TEMPER_ROWS).sort(), starts.map((s) => s.id).sort(), "no rows for a start that does not exist");
  // Late 2026: the twelve strongest by the table all have rows
  for (const c of temperedOf(Object.keys(MIGHT), (c) => MIGHT[c], "POL")) assert.ok(TEMPER_ROWS["late-2026"][c], c);
  // a scenario file's own block wins, then the table, then the seed; a bad row is dealt instead
  const late = { id: "late-2026", tempers: { RUS: ["guardian", "peace"], USA: ["brave", "peace"] } };
  const t = tempersFor(late, "s1", ["RUS", "USA", "POL"], (c) => known.has(c));
  assert.deepEqual([t.RUS, t.USA], [["guardian", "peace"], ["guardian", "friends"]]);
  assert.deepEqual(t.POL, tempersFor({ id: "today" }, "s1", ["POL"]).POL, "unnamed: dealt from the seed");
});

// ---- a dry run: six countries over five seeded years, driven by hand the way lane A's turn will drive them ----
const CODES = ["AAA", "BBB", "CCC", "DDD", "EEE", "FFF"], TABLE = { AAA: 8, BBB: 6, CCC: 5, DDD: 4, EEE: 3, FFF: 2 };
const ring = (c) => { const i = CODES.indexOf(c); return [CODES[(i + 5) % 6], CODES[(i + 1) % 6]]; };
const REL = { "AAA|BBB": -3, "BBB|CCC": 1, "CCC|DDD": -2, "DDD|EEE": 2, "EEE|FFF": -3, "AAA|FFF": 0 };
const rel = (a, b) => REL[[a, b].sort().join("|")] ?? 0;
function dryRun(seed, { still = [], fallOn = true, years = 5 } = {}) {
  const provinces = CODES.flatMap((c) => [0, 1, 2, 3].map((k) => ({ id: `${c}-${k}`, country: c, capital: k === 0, ranked: k === 1, border: k > 0 })));
  let dev = startWorld(provinces, (c) => TABLE[c]);
  const tempers = tempersFor({ id: "today" }, seed, CODES), ids = (c) => provinces.filter((p) => p.country === c).map((p) => p.id);
  const ledgers = Object.fromEntries(CODES.map((c) => [c, newLedger(worksOf(dev, ids(c)))]));
  const might = (c) => { const l = ledgers[c], parts = mightParts({ army: l.army, works: worksOf(dev, ids(c)), worksStart: l.worksStart }, mightRoom([])); return { base: TABLE[c], parts, might: TABLE[c] + parts.reduce((a, [, n]) => a + n, 0) }; };
  const log = [], mandates = {}, start = monthOf("2027-01-01");
  let fell = null, table = null;
  for (let m = start; m < start + years * 12; m++) {
    const moves = [];
    for (const c of CODES) {
      const s = settleProjects(ledgers[c], dev, m);
      ledgers[c] = s.ledger; dev = s.dev;
      for (const d of s.done) log.push(`${m} ${c} ${doneWords(d, d.id)}`);
      if (still.includes(c)) continue;
      const mine = provinces.filter((p) => p.country === c), l = ledgers[c], ctx = { coin: l.coin, running: l.running, provinces: mine.length, coastal: true, might: might(c).might, army: l.army, fleet: l.fleet };
      const pick = rivalBuild(tempers[c][0], ctx, mine, dev);
      if (pick) { const b = begin(l, pick.kind, { ...ctx, id: pick.id, place: pick.id }, pick.id ? dev[pick.id] : null, m); if (b.ok) { ledgers[c] = b.ledger; log.push(`${m} ${c} ${b.line}`); } }
      const [t, aim] = tempers[c], neighbours = ring(c).map((n) => ({ code: n, rel: rel(c, n), lead: might(c).might - might(n).might, own: false, treaty: "" }));
      moves.push(intentOf(c, t, { aim, have: 0, need: 3, base: PACE.lively, neighbours, open: chooseBuild(TEMPERS[t].builds, ctx, mine, dev)?.kind || null }));
    }
    const top = pressing(moves);
    assert.ok(top.length <= 6);
    for (const x of top) assert.match(x.why, new RegExp(`^${TEMPERS[tempers[x.country][0]].words}: `), "every intent names its temper");
    if ((m - start + 1) % 12 === 0) {
      for (const c of CODES) {
        const y = yearOf(ledgers[c], dev, ids(c), [], { trade: c === "BBB" ? 1 : 0, wars: 0 });
        ledgers[c] = { ...ledgers[c], coin: y.coin };
        log.push(`${m} ${c} ${yearLine(y)}`);
      }
      table = yearStanding(Object.fromEntries(CODES.map((c) => [c, { land: 4, works: worksOf(dev, ids(c)), treaties: c === "BBB" ? 1 : 0 }]))).table;
      // EEE's mandate stands rejected from its second year on
      for (const c of CODES) mandates[c] = mandateYear(mandates[c], c === "EEE" && m - start > 12 ? 0 : 2);
      const f = fallCheck(mandates.EEE, fallOn);
      if (f.falls && !fell) fell = m - start + 1;
    }
  }
  return { tempers, dev, ledgers, table, fell, log, might: Object.fromEntries(CODES.map((c) => [c, might(c)])) };
}

test("a dry run over five seeded years: the same every time, coin and tracks in range, might at most 2 over, builders ahead, a fall in year four", () => {
  const a = dryRun("dry-1"), b = dryRun("dry-1");
  assert.equal(JSON.stringify(a), JSON.stringify(b), "the same seed plays the same years");
  assert.notDeepEqual(a.tempers, dryRun("dry-2").tempers);
  for (const c of CODES) {
    const l = a.ledgers[c];
    assert.ok(l.coin >= 0 && l.coin <= DEV.coin, `${c} coin ${l.coin}`);
    assert.ok(l.running.length <= slotsFor(4));
    assert.ok(a.might[c].might - TABLE[c] <= DEV.armyMost && a.might[c].might >= TABLE[c], `${c} ${JSON.stringify(a.might[c])}`);
  }
  for (const d of Object.values(a.dev)) assert.ok(d.works >= 0 && d.works <= DEV.most && d.forts >= 0 && d.forts <= DEV.most);
  assert.ok(a.log.some((x) => /stands in|works grow|army is raised/.test(x)), "something was built");
  assert.ok(a.log.filter((x) => / begins /.test(x)).length >= 6, "every temper builds");
  // the "builds" script ends ahead of the "sits still" script: same seed, AAA standing still in the second
  const still = dryRun("dry-1", { still: ["AAA"] }), score = (r) => rankOf(r.table, "AAA").total;
  assert.ok(score(a) > score(still), `${score(a)} against ${score(still)}`);
  assert.ok(a.might.AAA.might >= still.might.AAA.might);
  // EEE rejected at the end of years two and three: the government falls at the end of year three, unless turned off
  assert.equal(a.fell, 48, "owner, rarer falls: in year four, at the third rejected year-end");
  assert.equal(dryRun("dry-1", { fallOn: false }).fell, null);
});
