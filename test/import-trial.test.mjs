// SPDX-License-Identifier: AGPL-3.0-or-later
// The import trial (tools/import-trial.mjs), phase 4's exit test as one command, run on three invented bundles
// (test/fixtures/import, made by make.mjs there): a map inside, a zip, and one with no licence. Invented data only.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { insideRepo, readBundleFile, trial } from "../tools/import-trial.mjs";
import { readBundle } from "../src/import/bundle.js";
import { checkEntry, makeEntry } from "../src/story/shelf.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIX = path.join(ROOT, "test", "fixtures", "import");
const FILES = ["amber-coast.json", "salt-roads.zip", "no-licence.json"].map((f) => path.join(FIX, f));
const temp = () => mkdtempSync(path.join(os.tmpdir(), "import-trial-test-"));

test("import trial: three invented bundles import with a report card, keep their credit through export and re-import, and one plays ten turns", async () => {
  const out = temp();
  try {
    const r = await trial(FILES, { turns: 10, out });
    const fails = [...r.bundles.flatMap((b) => b.checks), ...(r.game?.checks || [])].filter((c) => !c.ok).map((c) => c.what);
    assert.deepEqual(fails, []);
    assert.equal(r.ok, true);
    const [amber, salt, free] = r.bundles;
    // the report card: score, matched, split, dropped, unknown
    for (const b of r.bundles) {
      assert.ok(b.card.pass && b.card.score >= 90, `${b.file}: score ${b.card.score}`);
      assert.equal(b.card.provinces, 3000); assert.ok(b.card.matched > 2500); assert.ok(b.card.split > 0);
      assert.ok(Array.isArray(b.card.dropped) && Array.isArray(b.card.unknown));
    }
    assert.deepEqual(amber.card.custom, ["Amber League"]); assert.deepEqual(salt.card.custom, ["Saltmark"]);
    // the receipt: kept, not rewritten, dropped
    assert.ok(amber.receipt.kept.includes("credit")); assert.ok(amber.receipt.notRewritten.includes("blurb"));
    assert.ok(amber.receipt.dropped.includes("scenario.music") && amber.receipt.dropped.includes("world.units"));
    // the credit: CC BY 4.0 with an https source; none for the bundle with no licence, which the shelf refuses
    assert.deepEqual(amber.credit, { author: "M. Okafor-Lind", title: "The Amber Coast", source: "https://example.org/bundles/amber-coast.json", licence: "CC BY 4.0", licenceUrl: "https://creativecommons.org/licenses/by/4.0/", changes: "Changes were made by import." });
    assert.equal(salt.credit.source, "https://example.org/bundles/salt-roads.zip");
    assert.equal(free.credit.licence, ""); assert.equal(free.card.shareable, false);
    assert.ok(free.checks.some((c) => c.ok && /^sharing is blocked/.test(c.what)));
    assert.ok(amber.checks.some((c) => c.ok && /opened from the shelf, the credit is the same/.test(c.what)));
    // the game: the first bundle, ten turns, saved and opened with its credit
    assert.equal(r.game.from, FILES[0]); assert.equal(r.game.turns, 10); assert.equal(r.game.player, "AMB");
    const save = JSON.parse(readFileSync(r.game.saved, "utf8"));
    assert.equal(save.turn, 11); assert.deepEqual(save.credit, amber.credit);
    // the report, in the out folder
    const md = readFileSync(r.report, "utf8");
    assert.match(md, /^# Import trial: PASS/); assert.match(md, /### Report card/); assert.match(md, /no-licence\.json/);
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test("import trial: a zip is read with its map file, as the import screen reads it", async () => {
  const z = await readBundleFile(FILES[1]);
  assert.ok(z.ok, z.why);
  assert.deepEqual(z.zip, ["bundle.json", "maps/regions.geojson"]);
  assert.equal(z.raw.assets.regionsGeojson.data.type, "FeatureCollection");
});

test("import trial: the command exits 1 on a file that is not a bundle, and never writes into the repository", () => {
  const out = temp(), junk = path.join(out, "junk.json");
  writeFileSync(junk, JSON.stringify({ hello: "there" }));
  try {
    let code = 0, said = "";
    try { execFileSync(process.execPath, [path.join(ROOT, "tools", "import-trial.mjs"), junk, "--turns", "1", "--out", path.join(out, "run")], { encoding: "utf8" }); } catch (e) { code = e.status; said = e.stdout; }
    assert.equal(code, 1);
    assert.match(said, /FAIL {2}read|FAIL {2}imported: That file is not a scenario bundle/);
    assert.match(said, /no bundle passed, so no game was played/);
    assert.ok(existsSync(path.join(out, "run", "import-trial.md")));
    let refused = 0;
    try { execFileSync(process.execPath, [path.join(ROOT, "tools", "import-trial.mjs"), FILES[0], "--out", path.join(ROOT, "trial-out")], { stdio: "pipe" }); } catch (e) { refused = e.status; }
    assert.equal(refused, 2);
    assert.equal(existsSync(path.join(ROOT, "trial-out")), false);
    assert.equal(insideRepo(ROOT), true); assert.equal(insideRepo(os.tmpdir()), false);
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test("shelf: a scenario or story made from someone else's work goes on the shelf only under an open licence", () => {
  const base = { kind: "capo-scenario", v: 1, title: "T", start: "1900-01-01", owners: {} };
  const entry = (credit) => makeEntry({ type: "scenario", game: "capo", title: "T", about: "", by: "Someone", licence: "CC-BY-4.0", made: "2026-12-03", tail: "x1" }, { ...base, ...(credit === undefined ? {} : { credit }) });
  assert.equal(checkEntry(entry()).ok, true, "a scenario of your own has no credit");
  assert.equal(checkEntry(entry({ author: "A", title: "B", licence: "CC BY 4.0" })).ok, true);
  assert.equal(checkEntry(entry({ author: "A", title: "B", licence: "CC0 1.0" })).ok, true);
  for (const licence of ["", "All rights reserved", undefined]) {
    const r = checkEntry(entry({ author: "A", title: "B", licence }));
    assert.equal(r.ok, false); assert.match(r.why, /no open licence, so it is for your own use only/);
  }
  // a bundle that names nothing still leaves a credit (its title), so the shelf can tell it came from elsewhere
  const r = readBundle({ schema: "sample-scenario-bundle/2", scenario: {}, data: { game: { startDate: "1900-01-01" } } });
  assert.equal(r.form.credit.title, "Imported scenario"); assert.equal(r.form.credit.licence, null);
});
