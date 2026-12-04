#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// The import trial: phase 4's exit test as one command.
//
// How to run the trial
//   Pick three bundles from the hub (a .json, or a .zip holding one). From the repository folder, run:
//     node tools/import-trial.mjs path\to\a.json path\to\b.zip path\to\c.json
//   Options: --turns 10 (turns of the story game to play), --out <folder> (where the report and files go),
//   --world <regions.geojson> (the other game's world map, from your own copy: used for bundles with no map inside,
//   read for the trial only, never copied into the out folder).
//   The out folder is a new temp folder unless you name one, and never a folder inside the repository.
//   It prints PASS or FAIL for each step, and a summary. It exits 1 when any step fails. The report is
//   import-trial.md in the out folder. Nothing is sent anywhere, and no AI is asked: a stand-in plays the turns.
//
// For each bundle: it is imported on our map, as the import screen does it (src/import/flow.js), and its report card
// and receipt are printed. The scenario is saved as a file the way the app saves it, opened again as a scenario file
// is, and made into a shelf file the way Share to the shelf makes one. The credit block must come back byte for byte
// each time. A bundle with no open licence must import for your own use, and the shelf must refuse it.
// Then the first bundle that passed (with a passing report card) is played: a game begun from the reopened scenario,
// --turns turns with a stand-in AI that writes plain, valid turn replies, saved, and opened again. Its credit must
// still be there, and in a scenario saved from that game, and in the game shared as a story.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { finish, importBundle, ourMap } from "../src/import/flow.js";
import { bundleFromZip, isZip } from "../src/import/zip.js";
import { shareable } from "../src/import/bundle.js";
import { checkScenario, creditLine, scenarioFrom, scenarioText } from "../src/story/scenarios.js";
import { DASH, checkEntry, makeEntry, storyOf } from "../src/story/shelf.js";
import { checkSave } from "../src/story/saves.js";
import { closeTurn, jumpFrom, newWorldGame, readWorldReply, turnCode, worldPrompt } from "../src/story/turn.js";
import { markTurn } from "../src/story/branches.js";
import { crossesLine } from "../src/story/line.js";
import { SAVE_NAMES } from "../site/bridge.js";
import { readerSays } from "./shelf.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** The credit block as it is written in a file: the same text means the same credit, byte for byte. */
const block = (c) => JSON.stringify(c ?? null);
const names = (list) => (list.length ? list.join(", ") : "none");

/** Our map, read once: the matcher's provinces and the story game's neighbours. */
export function loadMap(root = ROOT) {
  const world = JSON.parse(readFileSync(path.join(root, "maps", "world.json"), "utf8"));
  return { world, map: ourMap(world) };
}

/** A bundle file's parsed JSON, read as the import screen reads it: a zip by its first bytes or its name. */
export async function readBundleFile(file) {
  let bytes;
  try { bytes = new Uint8Array(readFileSync(file)); } catch { return { ok: false, why: "The file could not be read." }; }
  if (isZip(bytes) || /\.zip$/i.test(file)) {
    let z;
    try { z = await bundleFromZip(bytes); } catch { z = { ok: false, why: "That zip could not be read." }; }
    return z.ok ? { ok: true, raw: z.raw, zip: z.files } : z;
  }
  try { return { ok: true, raw: JSON.parse(new TextDecoder().decode(bytes)) }; } catch { return { ok: false, why: "That file is not JSON, so it is not a bundle this importer reads." }; }
}

/** The report card, as the import screen shows it. */
function cardOf(r, map) {
  const { report: c, match: m } = r;
  const dropped = [...new Set([...c.dropped, ...m.dropped.filter((o) => !Object.hasOwn(map.countries, r.form.codeOf[o] || ""))])];
  return { score: c.score, pass: c.pass, says: c.says, provinces: m.provinces, matched: m.matched, split: m.split, unmatched: m.unmatched.length, dropped, unknown: m.unknown, custom: c.custom, player: c.player, shareable: c.shareable };
}

/** A scenario file opened as the game opens one (site/game.js takeScenario): checkScenario on our map, then the hard line. */
function openScenario(raw, map) {
  const r = checkScenario(raw, (c) => map.held.has(c), (id) => map.ids.has(id));
  if (!r.ok) return r;
  return crossesLine(scenarioText(r.scenario)).length ? { ok: false, why: "it crosses the hard line" } : r;
}

/** A shelf file, made as Share to the shelf makes it and written as text. */
function shelfFile(type, data, title, about) {
  const entry = makeEntry({ type, game: "capo", title, about, by: "Import trial", licence: "CC-BY-4.0", made: new Date().toISOString().slice(0, 10), tail: "trial" }, data);
  return { entry, text: JSON.stringify(entry, null, 1) };
}

/**
 * One bundle through the importer and every way a player passes the scenario on. Returns {file, ok, checks, card,
 * receipt, credit, scenario, opened}. checks: [{ok, what}].
 */
export async function trialBundle(file, map, out, log = () => {}, stock = null) {
  const checks = [], res = { file, checks, ok: false };
  const check = (ok, what) => { checks.push({ ok: !!ok, what }); log(`  ${ok ? "PASS" : "FAIL"}  ${what}`); return !!ok; };
  const got = await readBundleFile(file);
  if (!check(got.ok, got.ok ? `read${got.zip ? ` from the zip (${got.zip.join(", ")})` : ""}` : `read: ${got.why}`)) return res;
  let r;
  try { r = importBundle(got.raw, map, stock); } catch (e) { r = { ok: false, why: `the importer threw: ${e.message}` }; }
  if (!check(r.ok, r.ok ? `imported: ${r.scenario.title}` : `imported: ${r.why}`)) return res;
  const card = res.card = cardOf(r, map);
  res.receipt = { kept: r.receipt.kept, notRewritten: r.receipt.rewrite, dropped: r.receipt.dropped, trimmed: r.receipt.trimmed };
  log(`  Report card: score ${card.score} in 100 (${card.pass ? "passes" : "too far from our map"}). Matched ${card.matched} of ${card.provinces}, split ${card.split}, not matched ${card.unmatched}.`);
  log(`    Dropped: ${names(card.dropped)}. Unknown: ${names(card.unknown)}. Countries of its own: ${names(card.custom)}.`);
  log(`  Receipt: kept ${res.receipt.kept.length}, not rewritten ${res.receipt.notRewritten.length}, dropped ${res.receipt.dropped.length}.`);
  log(`    Kept: ${names(res.receipt.kept)}.`);
  log(`    Not rewritten: ${names(res.receipt.notRewritten)}.`);
  log(`    Dropped: ${names(res.receipt.dropped)}.`);
  const credit = res.credit = r.scenario.credit;
  check(credit, credit ? `credit: ${creditLine(credit)}` : "credit: the scenario has none");
  const open = shareable(credit);
  log(`  Licence: ${open ? "open, so it may go on the shelf" : "none or not open, so it is for your own use only"}.`);

  // saved as the import screen saves it (finish, then the bridge writes the JSON), and opened again as a scenario file
  const done = finish({ ...r.scenario, title: r.scenario.title, blurb: r.scenario.blurb }, map);
  if (!check(done.ok, done.ok ? "the scenario passes the last gate before saving" : `the last gate: ${done.why}`)) return res;
  const saved = path.join(out, `${SAVE_NAMES.scenario(done.scenario)}.json`);
  writeFileSync(saved, JSON.stringify(done.scenario));
  const back = openScenario(JSON.parse(readFileSync(saved, "utf8")), map);
  if (!check(back.ok, back.ok ? `saved and opened again: ${path.basename(saved)}` : `opened again: ${back.why}`)) return res;
  check(block(back.scenario.credit) === block(credit), "the scenario file keeps the credit, byte for byte");
  // a second round: the reopened scenario saved again and read again changes nothing
  const twice = openScenario(JSON.parse(JSON.stringify(back.scenario)), map);
  check(twice.ok && block(twice.scenario.credit) === block(credit), "saved a second time, the credit is the same");
  res.scenario = done.scenario; res.opened = back.scenario;

  // the shelf: Share to the shelf makes a file, the gate and the game read it. Refused when the licence is not open.
  const shelfDir = path.join(out, "shelf");
  mkdirSync(shelfDir, { recursive: true });
  const { entry, text } = shelfFile("scenario", back.scenario, back.scenario.title, back.scenario.blurb);
  const shelfPath = path.join(shelfDir, `${entry.id}.json`);
  writeFileSync(shelfPath, text);
  const read = JSON.parse(readFileSync(shelfPath, "utf8")), gate = checkEntry(read);
  if (open) {
    if (check(gate.ok, gate.ok ? "the shelf takes it" : `the shelf: ${gate.why}`)) {
      const says = readerSays(ROOT, read);
      check(!says, says ? `the shelf's gate: ${says}` : "the shelf's gate opens it in the game");
      const fromShelf = openScenario({ ...read.data, id: `shelf-${read.id}` }, map);
      const dashed = fromShelf.ok && block(fromShelf.scenario.credit) !== block(credit) && block(fromShelf.scenario.credit) === block(credit).replace(DASH, ", ");
      check(fromShelf.ok && block(fromShelf.scenario.credit) === block(credit), `opened from the shelf, the credit is the same, byte for byte${dashed ? " (it is not: the shelf turns its em dashes into commas, its house rule)" : ""}`);
    }
  } else {
    check(!gate.ok, gate.ok ? "the shelf took a scenario with no open licence" : `sharing is blocked: ${gate.why}`);
  }
  res.ok = checks.every((c) => c.ok);
  return res;
}

/** The story game's view of our map, as site/game.js geo() gives it, for a game in hand. */
export function storyMap(world, g) {
  const byId = new Map(world.provinces.map((p) => [p.id, p])), ids = [...byId.keys()];
  const nb = new Map(ids.map((id) => [id, []])), sea = new Map(ids.map((id) => [id, []]));
  for (const [a, b] of world.neighbours) { nb.get(a).push(b); nb.get(b).push(a); }
  for (const [a, b] of world.sea || []) if (sea.has(a) && sea.has(b)) { sea.get(a).push(b); sea.get(b).push(a); }
  const owner = (id) => g.owners[id] || g.base?.[id] || byId.get(id).country;
  const held = (c) => ids.filter((id) => owner(id) === c);
  const name = (c) => (g.custom?.code === c ? g.custom.name : g.lands?.[c]?.name || g.alt?.lands?.[c]?.name || world.countries[c] || c);
  const holds = new Set(ids.map(owner)), known = (c) => holds.has(c) || g.custom?.code === c || !!g.lands?.[c] || !!g.alt?.lands?.[c];
  const around = (c, m) => { const out = new Set(); for (const id of held(c)) for (const n of m.get(id)) { const o = owner(n); if (o !== c) out.add(o); } return [...out]; };
  const geo = {
    name, all: ids, place: (id) => byId.get(id), owner, neighbours: (id) => nb.get(id), across: (id) => sea.get(id), coastal: () => false,
    home: (c) => held(c)[0], holds: (c) => held(c).length, known, hasCoast: () => false, might: (c) => g.might?.[c],
    claims: () => false, claimed: () => [],
    find: (s) => { const k = String(s || "").trim(); if (byId.has(k)) return k; const hits = world.provinces.filter((p) => p.name.toLowerCase() === k.toLowerCase()); return hits.length === 1 ? hits[0].id : null; },
  };
  const codes = new Map([...Object.entries(world.countries), ...Object.entries(g.alt?.lands || {}).map(([c, l]) => [c, l.name])].map(([c, n]) => [String(n).toLowerCase(), c]));
  return { geo, known, held, codeOf: (s) => { const c = codes.get(String(s || "").trim().toLowerCase()); return c && known(c) ? c : ""; }, view: { name, neighbours: (c) => around(c, nb), across: (c) => around(c, sea), size: (c) => held(c).length, geo, places: [], talk: [], disputes: [] } };
}

/** The stand-in AI: a plain, valid reply to a turn prompt, the same every time for the same prompt. */
export function standIn(prompt, g, other) {
  const code = (prompt.match(/TURN: (t\d+-[a-z0-9]+)/) || [])[1] || "";
  return [
    `TURN: ${code}`,
    `EVENT: ${g.date} | ${g.player} | The council meets and agrees to keep the ports open this month.`,
    `EVENT: ${g.date} | ${other} | Its harvest is good and its markets are calm.`,
    `NEWS: The Morning Ledger | A calm month | Trade goes on and the roads are busy.`,
    `SUMMARY: Turn ${g.turn}: a calm month. Trade goes on, and nobody marches.`,
  ].join("\n");
}

/** Play n turns of the story game from a scenario, save, open the save, and check the credit. Returns {checks, turns, saved}. */
export function playTrial(scenario, world, map, n, out, log = () => {}) {
  const checks = [], check = (ok, what) => { checks.push({ ok: !!ok, what }); log(`  ${ok ? "PASS" : "FAIL"}  ${what}`); return !!ok; };
  const first = newWorldGame("AAA", "nation", "trial", { scenario });
  const pick = storyMap(world, first), wanted = scenario.alt?.lands ? Object.keys(scenario.alt.lands)[0] : "";
  const player = wanted && pick.held(wanted).length ? wanted : Object.entries(scenario.owners || {}).map(([, c]) => c).find((c) => pick.held(c).length) || world.provinces[0].country;
  const g = newWorldGame(player, "nation", "import-trial", { scenario });
  markTurn(g, "2026-12-01T00:00:00.000Z");
  log(`  Playing ${n} turns as ${storyMap(world, g).geo.name(player)} (${player}), from ${g.date}.`);
  let played = 0;
  for (let t = 0; t < n; t++) {
    const m = storyMap(world, g), to = jumpFrom(g.date, { key: "1m" });
    const prompt = worldPrompt(g, m.view, [], to), other = m.view.neighbours(player)[0] || m.view.across(player)[0] || Object.keys(world.countries).find((c) => c !== player && m.known(c));
    const r = readWorldReply(standIn(prompt, g, other), g, m.known, to, false, m.codeOf);
    if (!check(r.matched && r.events.length >= 2, `turn ${g.turn}: the reply is read (${r.events.length} events${r.dropped.length ? `; left out: ${r.dropped.slice(0, 2).join("; ")}` : ""})`)) break;
    closeTurn(g, r, m.geo, []);
    markTurn(g, "2026-12-01T00:00:00.000Z");
    played++;
  }
  check(played === n && g.turn === n + 1, `${played} of ${n} turns played; the game is at turn ${g.turn}, ${g.date}`);
  check(block(g.credit) === block(scenario.credit), "the game in hand keeps the credit");
  // saved as Save to a file saves it, opened again as Open a file opens it
  const file = path.join(out, `${SAVE_NAMES.story(g)}.json`);
  writeFileSync(file, JSON.stringify(g));
  const isProvince = (id) => map.ids.has(id), isCountry = (c) => map.held.has(c);
  const again = checkSave(JSON.parse(readFileSync(file, "utf8")), isProvince, isCountry);
  if (check(again, again ? `saved and opened again: ${path.basename(file)}` : "the save does not open")) {
    check(again.turn === n + 1 && again.log.length === n, `the reopened save is at turn ${again.turn} with ${again.log.length} turns told`);
    check(block(again.credit) === block(scenario.credit), "the reopened save keeps the credit, byte for byte");
    // a scenario saved from the game (Save as a scenario) and the game shared as a story carry it on
    const later = openScenario(JSON.parse(JSON.stringify(scenarioFrom(again, { title: `${scenario.title}, later`, blurb: "", opening: "" }))), map);
    check(later.ok && block(later.scenario.credit) === block(scenario.credit), "a scenario saved from the game keeps the credit");
    const story = JSON.parse(shelfFile("story", storyOf(again), `${scenario.title}, a story`, "").text), gate = checkEntry(story);
    if (shareable(scenario.credit)) check(gate.ok && block(checkSave(story.data, isProvince, isCountry)?.credit) === block(scenario.credit), gate.ok ? "the game shared as a story keeps the credit" : `the game shared as a story: ${gate.why}`);
    else check(!gate.ok, "the game shared as a story is refused by the shelf: no open licence");
  }
  return { checks, turns: played, player, saved: file };
}

/** The whole trial. Returns {ok, bundles, game, out, report}. */
export async function trial(files, { turns = 10, out, log = () => {}, root = ROOT, stock = null } = {}) {
  const { world, map } = loadMap(root);
  mkdirSync(out, { recursive: true });
  const bundles = [];
  for (const [i, f] of files.entries()) {
    log(`Bundle ${i + 1} of ${files.length}: ${f}`);
    const dir = path.join(out, `bundle-${i + 1}`);
    mkdirSync(dir, { recursive: true });
    bundles.push(await trialBundle(f, map, dir, log, stock));
  }
  const pick = bundles.find((b) => b.ok && b.card?.pass);
  let game = null;
  if (pick) {
    log(`The story game, from bundle ${bundles.indexOf(pick) + 1}: ${pick.opened.title}`);
    game = { from: pick.file, ...playTrial(pick.opened, world, map, turns, path.join(out, `bundle-${bundles.indexOf(pick) + 1}`), log) };
  } else log("The story game: no bundle passed, so no game was played.");
  const ok = bundles.length > 0 && bundles.every((b) => b.ok) && !!game && game.checks.every((c) => c.ok);
  const report = path.join(out, "import-trial.md");
  writeFileSync(report, markdown(bundles, game, turns, ok));
  return { ok, bundles, game, out, report };
}

/** The report, in plain markdown. */
function markdown(bundles, game, turns, ok) {
  const L = [`# Import trial: ${ok ? "PASS" : "FAIL"}`, "", `Run on ${new Date().toISOString().slice(0, 10)}. ${bundles.length} bundle${bundles.length === 1 ? "" : "s"}, ${turns} turns of the story game.`, ""];
  const row = (c) => `- ${c.ok ? "PASS" : "FAIL"}: ${c.what}`;
  for (const [i, b] of bundles.entries()) {
    L.push(`## Bundle ${i + 1}: ${path.basename(b.file)}`, "", `Result: ${b.ok ? "PASS" : "FAIL"}.`, "");
    if (b.card) {
      const c = b.card;
      L.push("### Report card", "", `- Score: ${c.score} in 100 (${c.pass ? "passes" : "too far from our map"}). ${c.says}`, `- Matched: ${c.matched} of ${c.provinces}. Split: ${c.split}. Not matched: ${c.unmatched}.`,
        `- Dropped: ${names(c.dropped)}.`, `- Unknown: ${names(c.unknown)}.`, `- Countries of its own: ${names(c.custom)}.`, `- Licence: ${c.shareable ? "open, so it may be shared" : "none or not open: for your own use only"}.`, "",
        "### Receipt", "", `- Kept: ${names(b.receipt.kept)}.`, `- Not rewritten: ${names(b.receipt.notRewritten)}.`, `- Dropped: ${names(b.receipt.dropped)}.`, "");
    }
    if (b.credit) L.push("### Credit", "", "```json", JSON.stringify(b.credit, null, 2), "```", "");
    L.push("### Checks", "", ...b.checks.map(row), "");
  }
  L.push("## The story game", "");
  if (game) L.push(`From ${path.basename(game.from)}, played as ${game.player}, ${game.turns} turns.`, "", ...game.checks.map(row), "");
  else L.push("No bundle passed, so no game was played.", "");
  return L.join("\n");
}

/** Whether a folder is inside the repository (the report never goes there). */
export const insideRepo = (dir, root = ROOT) => { const rel = path.relative(root, path.resolve(dir)); return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel)); };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), files = [];
  let turns = 10, out = null, world = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--turns") turns = Number(args[++i]);
    else if (args[i] === "--out") out = args[++i];
    else if (args[i] === "--world") world = args[++i];
    else files.push(args[i]);
  }
  if (!files.length || !Number.isInteger(turns) || turns < 1 || turns > 200) {
    console.error("Usage: node tools/import-trial.mjs <bundle.json|.zip> [...] [--turns 10] [--out folder] [--world regions.geojson]");
    process.exit(2);
  }
  if (out && insideRepo(out)) { console.error("The out folder must not be inside the repository. Choose another, or leave it out for a temp folder."); process.exit(2); }
  out = path.resolve(out || mkdtempSync(path.join(os.tmpdir(), "import-trial-")));
  let stock = null;
  if (world) {
    try { stock = JSON.parse(readFileSync(path.resolve(world), "utf8")); } catch (e) { console.error(`That world map file could not be read: ${e.message}`); process.exit(2); }
  }
  const r = await trial(files.map((f) => path.resolve(f)), { turns, out, stock, log: (s) => console.log(s) });
  console.log("");
  console.log("Summary");
  for (const [i, b] of r.bundles.entries()) console.log(`  ${b.ok ? "PASS" : "FAIL"}  bundle ${i + 1}, ${path.basename(b.file)}: ${b.checks.filter((c) => c.ok).length} of ${b.checks.length} checks${b.card ? `, score ${b.card.score}` : ""}`);
  console.log(r.game ? `  ${r.game.checks.every((c) => c.ok) ? "PASS" : "FAIL"}  the story game: ${r.game.turns} turns, ${r.game.checks.filter((c) => c.ok).length} of ${r.game.checks.length} checks` : "  FAIL  the story game: not played");
  console.log(`${r.ok ? "PASS" : "FAIL"}. Report: ${r.report}`);
  process.exit(r.ok ? 0 : 1);
}
