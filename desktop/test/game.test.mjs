// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests for desktop/game.js: which copy of the game the shell serves, an installed update or the shipped copy.
// Throwaway keys from the depot's fixtures. Run with: node --test "desktop/test/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, readFile, rename, rm, symlink, truncate, writeFile } from "node:fs/promises";
import path from "node:path";
import { fetcher, keyPair, release, tempDir } from "../depot/test/fixtures.mjs";
import { install, noteGoodStart, noteStart, readCurrent, versionDir, writeAtomic } from "../depot/stage.js";
import { BRIDGE_SCRIPT, chooseGame, createServe, NO_UPDATE, servable, servedVersion } from "../game.js";
import { carried, signPack } from "../tools/build.mjs";

const SHIPPED = new Set(["src", "site", "play", "maps", "shelf"]);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json" };
const SHELL = "0.1.0";

const page = (title) => Buffer.from(`<!doctype html><title>${title}</title>\n`);
const game = (title) => ({ "site/index.html": page(title), "src/main.js": Buffer.from(`export const t = "${title}";\n`), [BRIDGE_SCRIPT]: Buffer.from("// bridge\n") });

/** A shipped copy (root) and a depot, with one throwaway key. */
async function setup(t) {
  const dir = await tempDir(t);
  const root = path.join(dir, "app"), depot = path.join(dir, "depot");
  for (const [rel, b] of Object.entries(game("Shipped"))) {
    await mkdir(path.dirname(path.join(root, rel)), { recursive: true });
    await writeFile(path.join(root, rel), b);
  }
  await writeFile(path.join(dir, "secret.txt"), "outside");
  const key = await keyPair(dir, "owner");
  const put = async (version, title, extra = {}) => {
    const rel = await release(dir, { version, key, fileMap: game(title), minShell: SHELL, ...extra });
    const r = await install(depot, { headBytes: rel.headBytes, sigBytes: rel.sigBytes, manifestBytes: rel.manifestBytes, keys: [key.pub], channel: "stable", shell: SHELL, fetchChunk: fetcher(rel) });
    assert.ok(r.ok, r.why);
    return rel;
  };
  const choose = (o = {}) => chooseGame({ depot, root, keys: [key.pub], shell: SHELL, channel: "stable", ...o });
  const title = async (g) => {
    const f = await createServe(g, SHIPPED, TYPES).read("/site/index.html");
    return f && /<title>(.*)<\/title>/.exec(f.bytes.toString())[1];
  };
  return { dir, root, depot, key, put, choose, title };
}

test("with no current version, the shipped copy is served", async (t) => {
  const s = await setup(t);
  const g = await s.choose();
  assert.equal(g.fromDepot, false);
  assert.equal(g.base, s.root);
  assert.equal(g.why, NO_UPDATE);
  assert.equal(await s.title(g), "Shipped");
});

test("a staged version is served once the pointer names it", async (t) => {
  const s = await setup(t);
  await s.put("1.0.0", "One");
  const g = await s.choose();
  assert.equal(g.fromDepot, true);
  assert.equal(g.version, "1.0.0");
  assert.equal(g.base, versionDir(s.depot, "1.0.0"));
  assert.equal(await s.title(g), "One");
  assert.ok(g.files.has(BRIDGE_SCRIPT), "the bridge script comes with the version");
  await s.put("1.1.0", "Two");
  assert.equal(await s.title(await s.choose()), "Two");
});

test("a bad, partial, missing or unsigned version falls back to the shipped copy", async (t) => {
  const s = await setup(t);
  await s.put("1.0.0", "One");
  const dir = versionDir(s.depot, "1.0.0");
  const back = async (why) => {
    const g = await s.choose();
    assert.equal(g.fromDepot, false, why);
    assert.equal(await s.title(g), "Shipped", why);
    assert.match(g.why, /1\.0\.0/);
    return g;
  };

  // Signed by a key this shell does not trust.
  const other = await keyPair(s.dir, "other");
  assert.match((await s.choose({ keys: [other.pub] })).why, /refused: signature/);
  assert.match((await s.choose({ keys: [] })).why, /refused/);

  // Marked bad.
  const cur = await readCurrent(s.depot);
  await writeAtomic(path.join(s.depot, "current"), JSON.stringify({ ...cur, bad: ["1.0.0"] }));
  assert.match((await back("bad")).why, /marked bad/);
  await writeAtomic(path.join(s.depot, "current"), JSON.stringify(cur));
  assert.equal((await s.choose()).fromDepot, true);

  // A file cut short, then a file gone: not fully staged.
  const index = path.join(dir, "site", "index.html"), whole = await readFile(index);
  await truncate(index, 5);
  assert.match((await back("short")).why, /not fully staged: site\/index\.html/);
  await rm(index);
  await back("gone");
  await writeFile(index, whole);
  assert.equal((await s.choose()).fromDepot, true);

  // A manifest that is not the one the head signed.
  const mf = path.join(dir, ".depot", "manifest.json"), m = await readFile(mf);
  await writeFile(mf, Buffer.concat([m, Buffer.from(" ")]));
  await back("manifest");
  await writeFile(mf, m);

  // Only a partial folder, then no folder at all.
  await rename(dir, `${dir}.partial`);
  assert.match((await back("partial")).why, /not fully staged/);
  await rm(`${dir}.partial`, { recursive: true });
  await back("missing");
});

test("a file whose bytes do not match the manifest is refused as it is read", async (t) => {
  const s = await setup(t);
  await s.put("1.0.0", "One");
  const g = await s.choose();
  const serve = createServe(g, SHIPPED, TYPES);
  assert.ok(await serve.read("/src/main.js"));
  assert.equal(serve.broken(), false);
  // Same size, other bytes: the start check passes, the read does not.
  const f = path.join(g.base, "site", "index.html"), b = await readFile(f);
  b[b.indexOf("One")] = "X".charCodeAt(0);
  await writeFile(f, b);
  const again = await s.choose();
  assert.equal(again.fromDepot, true);
  const serve2 = createServe(again, SHIPPED, TYPES);
  assert.equal(await serve2.read("/site/index.html"), null);
  assert.equal(serve2.broken(), true);
  // A file the manifest does not list is refused too.
  await writeFile(path.join(g.base, "site", "extra.html"), "<p>extra</p>");
  const serve3 = createServe(again, SHIPPED, TYPES);
  assert.equal(await serve3.read("/site/extra.html"), null);
  assert.equal(serve3.broken(), true);
});

test("path escapes are refused against both bases", async (t) => {
  const s = await setup(t);
  const shipped = await s.choose();
  await s.put("1.0.0", "One");
  const version = await s.choose();
  assert.equal(version.fromDepot, true);
  // A link inside each base that leads out of it (a junction needs no rights on Windows).
  for (const g of [shipped, version]) {
    await symlink(s.dir, path.join(g.base, "site", "out"), "junction");
    const serve = createServe(g, SHIPPED, TYPES);
    for (const p of ["/site/../../secret.txt", "/../secret.txt", "/site/..\\..\\secret.txt", "/C:/Windows/win.ini", "/site/out/secret.txt",
      "/.depot/head.json", "/site/.hidden.html", "/tools/capo-mcp.mjs", "/desktop/main.js", "/site/index.html\0.js",
      "/secret.txt", "/site/index.txt"])
      assert.equal(await serve.read(p), null, `${g.fromDepot ? "version" : "shipped"}: ${p}`);
    assert.ok(await serve.read("/site/index.html"));
    assert.ok(await serve.read("/site/"));
  }
  assert.equal(servable("/site/a.html", SHIPPED), true);
  assert.equal(servable("/site/../x", SHIPPED), false);
  assert.equal(servable(null, SHIPPED), false);
});

test("a version made for a newer shell is refused", async (t) => {
  const s = await setup(t);
  await s.put("1.0.0", "One", { minShell: "0.2.0" }).catch(() => {}); // install itself refuses it
  assert.equal(await readCurrent(s.depot), null);
  await s.put("1.0.0", "One");
  // The same staged version, read by an older shell (as after a new installer is swapped for an old one).
  const g = await s.choose({ shell: "0.0.9" });
  assert.equal(g.fromDepot, false);
  assert.match(g.why, /needs shell 0\.1\.0, this is 0\.0\.9/);
  assert.equal(await s.title(g), "Shipped");
});

test("two failed starts return to the previous version, or to the shipped copy", async (t) => {
  const s = await setup(t);
  await s.put("1.0.0", "One");
  await noteStart(s.depot);
  assert.equal(await s.title(await s.choose()), "One");
  await noteGoodStart(s.depot);

  // With no version before it, the shipped copy is next: starts 1 and 2 serve the version, start 3 does not.
  assert.deepEqual(await noteStart(s.depot), { version: "1.0.0", rolledBack: false }); // start 1 fails
  assert.equal(await s.title(await s.choose()), "One");
  assert.deepEqual(await noteStart(s.depot), { version: "1.0.0", rolledBack: false }); // start 2 fails
  assert.equal(await s.title(await s.choose()), "One");
  assert.deepEqual(await noteStart(s.depot), { version: null, rolledBack: true, from: "1.0.0" }); // start 3
  const g = await s.choose();
  assert.equal(g.fromDepot, false);
  assert.equal(g.why, NO_UPDATE); // updates.js says why, once
  assert.equal(await s.title(g), "Shipped");
  const cur = await readCurrent(s.depot);
  assert.equal(cur.version, null);
  assert.deepEqual(cur.bad, ["1.0.0"]);
  await noteStart(s.depot);
  assert.equal(await s.title(await s.choose()), "Shipped");

  // A newer version installs over it and is served.
  await s.put("1.1.0", "Two");
  await noteStart(s.depot);
  assert.equal(await s.title(await s.choose()), "Two");
  await noteGoodStart(s.depot);

  // When a newer one fails twice, the version before it comes back.
  await s.put("1.2.0", "Three");
  await noteStart(s.depot);
  assert.equal(await s.title(await s.choose()), "Three");
  await noteStart(s.depot);
  assert.equal(await s.title(await s.choose()), "Three");
  assert.deepEqual(await noteStart(s.depot), { version: "1.1.0", rolledBack: true, from: "1.2.0" });
  // 1.1.0 is back as current, with this start counted: it is served again.
  assert.equal(await s.title(await s.choose()), "Two");
  assert.deepEqual((await readCurrent(s.depot)).bad, ["1.0.0", "1.2.0"]);
});

test("the served version is read from the served copy's config, as text, and checked", async (t) => {
  const s = await setup(t);
  const config = (v) => Buffer.from(`export const SOURCE_URL = "x";\nexport const VERSION = "${v}";\nexport const BUILD = "dev";\n`);
  await writeFile(path.join(s.root, "site", "config.js"), config("0.9.0"));
  const shipped = createServe(await s.choose(), SHIPPED, TYPES);
  assert.equal(await servedVersion(shipped, "0.9.0"), "0.9.0");
  await s.put("1.0.0", "One", { fileMap: { ...game("One"), "site/config.js": config("0.9.1") } });
  const g = await s.choose();
  assert.equal(await servedVersion(createServe(g, SHIPPED, TYPES), "0.9.0"), "0.9.1");
  // A file that no longer matches its manifest is not read: the shipped version is said.
  await writeFile(path.join(g.base, "site", "config.js"), config("9.9.9"));
  const serve = createServe(g, SHIPPED, TYPES);
  assert.equal(await servedVersion(serve, "0.9.0"), "0.9.0");
  assert.equal(serve.broken(), true);
  // No config, or no VERSION line in it: the fallback.
  await rm(path.join(s.root, "site", "config.js"));
  assert.equal(await servedVersion(createServe(await s.choose({ keys: [] }), SHIPPED, TYPES), "0.9.0"), "0.9.0");
});

test("an update pack carries the game folders and the bridge script, never the shell", async (t) => {
  const files = ["site/index.html", "src/a.js", "play/p.html", "maps/m.json", "shelf/s.json", "tools/capo-mcp.mjs", "tools/check.mjs",
    "desktop/main.js", "desktop/depot/stage.js", "docs/x.md", "test/t.mjs", "site/.hidden", "README.md", "site"];
  assert.deepEqual(carried(files, [...SHIPPED]), ["maps/m.json", "play/p.html", "shelf/s.json", "site/index.html", "src/a.js", "tools/capo-mcp.mjs"]);

  const s = await setup(t);
  const out = path.join(s.dir, "pack"), dir = path.join(out, "game");
  for (const [rel, b] of Object.entries(game("Packed"))) {
    await mkdir(path.dirname(path.join(dir, rel)), { recursive: true });
    await writeFile(path.join(dir, rel), b);
  }
  const p = await signPack(dir, out, { version: "2.0.0", minShell: SHELL });
  const read = (f) => readFile(path.join(p.channel, f));
  const r = await install(s.depot, { headBytes: await read("head.json"), sigBytes: await read("head.json.sig"), manifestBytes: await read("manifest.json"),
    keys: [p.pub], channel: "stable", shell: SHELL, fetchChunk: (e, i) => read(`chunks/${e.chunks[i]}`) });
  assert.ok(r.ok, r.why);
  const g = await s.choose({ keys: [p.pub] });
  assert.equal(g.version, "2.0.0");
  assert.equal(await s.title(g), "Packed");
});

test("a version without a page the shell opens by name is never served", async (t) => {
  const s = await setup(t);
  await s.put("1.0.0", "One");
  const ok = await s.choose({ pages: ["site/index.html"] });
  assert.equal(ok.fromDepot, true);
  const g = await s.choose({ pages: ["site/index.html", "site/home.html"] });
  assert.equal(g.fromDepot, false);
  assert.equal(g.base, s.root);
  assert.match(g.why, /Version 1\.0\.0 has no site\/home\.html\./);
});
