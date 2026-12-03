// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules manifest (tools/manifest.mjs): every game's rules version and the hash of each file its rules read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { compare, graph, manifest } from "../tools/manifest.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

test("manifest: every game, its version and its import graph, the same twice over", async () => {
  const a = await manifest(), b = await manifest();
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.deepEqual(Object.keys(a.games), ["banners", "fable", "garden", "glass", "inch", "margins", "stacking", "tile"]);
  assert.match(a.line, /^[0-9a-f]{64}$/);
  assert.ok(Object.keys(a.core).includes("src/core/match.js"));
  for (const [id, g] of Object.entries(a.games)) {
    assert.ok(g.files[`src/games/${id}/rules.js`], id);
    assert.ok(Object.values(g.files).every((h) => /^[0-9a-f]{64}$/.test(h)));
    assert.deepEqual(Object.keys(g.files), Object.keys(g.files).sort());
  }
  assert.ok(graph(root, "src/games/inch/rules.js").includes("src/core/match.js"), "inch reads the core");
  assert.deepEqual(compare(a, b), []);
});

test("manifest: a check names the file and the version that changed", async () => {
  const a = await manifest(), b = structuredClone(a);
  b.games.tile.files["src/games/tile/tiles.js"] = "0".repeat(64);
  b.games.tile.version = "0";
  b.core["src/core/match.js"] = "0".repeat(64);
  const diff = compare(b, a);
  assert.ok(diff.includes("src/games/tile/tiles.js: changed"));
  assert.ok(diff.includes("src/core/match.js: changed"));
  assert.ok(diff.some((d) => d.includes(`tile: rules version 0 -> ${a.games.tile.version}`)));
  delete b.games.garden;
  assert.ok(compare(b, a).includes("garden: game added"));
});
