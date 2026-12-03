// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests for desktop/tools/build.mjs: which files go into the Windows build.
// Run with: node --test "desktop/test/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { choose, closure, importsOf, shippedOf } from "../tools/build.mjs";

const root = new URL("../../", import.meta.url);
const shipped = ["src", "site", "play", "maps", "shelf"];

test("the served folders are read from main.js", () => {
  assert.deepEqual(shippedOf(readFileSync(new URL("desktop/main.js", root), "utf8")), shipped);
  assert.throws(() => shippedOf("const X = 1;"), /SHIPPED/);
});

test("imports: relative ones only, static, multi-line and dynamic", () => {
  const src = 'import { a,\n  b } from "./a.js";\nimport "../side.js";\nimport path from "node:path";\nexport { c } from "./c.js";\nconst d = await import("../d.mjs");';
  assert.deepEqual(importsOf(src).sort(), ["../d.mjs", "../side.js", "./a.js", "./c.js"]);
});

test("choose: served folders, the shell and what it imports; never tests, tools, docs or dotfiles", () => {
  const files = [
    "src/core/rng.js", "site/index.html", "site/fonts/a.woff2", "play/banners.html", "maps/world.json", "shelf/index.json",
    "desktop/main.js", "desktop/preload.cjs", "desktop/package.json", "desktop/package-lock.json", "desktop/depot/verify.js",
    "desktop/depot/FORMAT.md", "desktop/depot/test/verify.test.mjs", "desktop/depot/tools/sign.mjs", "desktop/test/menu.test.mjs",
    "desktop/tools/build.mjs", "tools/capo-mcp.mjs", "tools/check.mjs", "test/replays.html", "docs/plan.md", "lab/x.js",
    "site/.secret", ".github/workflows/check.yml", "README.md", "LICENSE", "index.html",
  ];
  assert.deepEqual(choose(files, { shipped, needed: ["desktop/main.js", "tools/capo-mcp.mjs", "site/index.html"] }), [
    "desktop/depot/verify.js", "desktop/main.js", "desktop/preload.cjs", "maps/world.json", "play/banners.html", "shelf/index.json",
    "site/fonts/a.woff2", "site/index.html", "src/core/rng.js", "tools/capo-mcp.mjs",
  ]);
});

test("the shell's imports reach tools/capo-mcp.mjs and nothing else outside the served folders and desktop/", () => {
  const outside = closure(fileURLToPath(root),"desktop/main.js").filter((f) => !shipped.includes(f.split("/")[0]) && !f.startsWith("desktop/"));
  assert.deepEqual(outside, ["tools/capo-mcp.mjs"]);
});
