// SPDX-License-Identifier: AGPL-3.0-or-later
// Freezing a beta (tools/freeze.mjs) and the trimmed website (tools/trim-preview.mjs). Every folder made here is a temp one, removed after.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readZip } from "../src/import/zip.js";
import { betaVersion, changes, compare, freeze, isName, sayDiff, stampOf, verify, writeZip } from "../tools/freeze.mjs";
import { trimDue } from "../tools/release.mjs";
import { gateLinks, inside, listFiles, patchConfig, patchShown, stageWebsite, stampFiles, tracked } from "../tools/trim-preview.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const temp = (t) => { const dir = mkdtempSync(path.join(tmpdir(), "capo-freeze-")); t.after(() => { try { rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* left for the system */ } }); return dir; };
const git = (dir, ...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.org", "-c", "core.autocrlf=false", ...args], { cwd: dir, encoding: "utf8" });

test("the beta's name and version: the next middle number, then -beta.N", () => {
  assert.equal(betaVersion("0.11.1", "beta-1"), "0.12.0-beta.1");
  assert.equal(betaVersion("0.11.1", "beta-2"), "0.12.0-beta.2");
  assert.equal(betaVersion("0.9.4", "rc-1"), "0.10.0-rc.1");
  for (const n of ["beta-1", "beta-12", "rc-1"]) assert.ok(isName(n), n);
  for (const n of ["beta", "beta-0", "Beta-1", "beta-1/..", "../x", ""]) assert.ok(!isName(n), n);
  assert.throws(() => betaVersion("0.11", "beta-1"));
  assert.equal(stampOf("beta-1", "2026-12-04"), "beta-1, frozen 2026-12-04");
});

test("the copy's config: the trim on and the beta's version, and nothing else", () => {
  const config = readFileSync(path.join(root, "site", "config.js"), "utf8"), on = patchConfig(config, { trim: true, version: "0.12.0-beta.1" });
  assert.match(on, /^export const WEB_TRIM = true;$/m);
  assert.match(on, /^export const VERSION = "0\.12\.0-beta\.1";$/m);
  const plain = (text) => text.replace(/WEB_TRIM = \w+/, "WEB_TRIM = x").replace(/VERSION = "[^"]+"/, 'VERSION = "x"');
  assert.equal(plain(on), plain(config));
  const shell = JSON.parse(readFileSync(path.join(root, "desktop", "package.json"), "utf8")).version;
  assert.match(config, new RegExp(`^export const WEB_TRIM = ${trimDue(shell)};$`, "m"), "the repository keeps the trim off until the desktop app's 1.0");
  assert.equal(patchConfig(on, { trim: false }).match(/WEB_TRIM = \w+/)[0], "WEB_TRIM = false");
  assert.throws(() => patchConfig('export const VERSION = "1.0.0";\n', { trim: true }), /WEB_TRIM/); // a change that cannot apply stops the copy
  assert.throws(() => patchConfig(config, { version: "0.12.0 beta" }), /not a version/);
});

test("the stamp goes after each shown version, and a file that must show it but does not stops the freeze", (t) => {
  const r = patchShown("a(`Version ${VERSION}, build ${BUILD}`); b(`This is version ${VERSION} of it.`); c(VERSION);", "beta-1, frozen 2026-12-04");
  assert.equal(r.n, 2);
  assert.equal(r.text, "a(`Version ${VERSION} (beta-1, frozen 2026-12-04), build ${BUILD}`); b(`This is version ${VERSION} (beta-1, frozen 2026-12-04) of it.`); c(VERSION);");
  assert.throws(() => patchShown("x", "a`b"), /plain stamp/);
  const dir = temp(t);
  mkdirSync(path.join(dir, "site")); mkdirSync(path.join(dir, "desktop"));
  writeFileSync(path.join(dir, "site", "footer.js"), "x(`Version ${VERSION}, build ${BUILD}`);\n");
  writeFileSync(path.join(dir, "desktop", "menu.js"), "y(`Version: ${VERSION}`);\n");
  assert.throws(() => stampFiles(dir, "beta-1, frozen 2026-12-04", ["site/footer.js", "desktop/menu.js"]), /desktop\/menu\.js/);
  // the real files that must take it do show the version that way
  for (const f of ["site/footer.js", "site/main.js", "desktop/menu.js"]) assert.ok(patchShown(readFileSync(path.join(root, f), "utf8"), "s").n >= 1, f);
});

test("the website copy: untrimmed it is the repository's own pages byte for byte; trimmed and stamped, only the copy changes", (t) => {
  const plain = path.join(temp(t), "web");
  stageWebsite(root, plain, { trim: /^export const WEB_TRIM = true;$/m.test(readFileSync(path.join(root, "site", "config.js"), "utf8")) }); // the switch as the repository has it
  for (const f of tracked(root).filter((f) => f.startsWith("play/"))) assert.ok(readFileSync(path.join(plain, f)).equals(readFileSync(path.join(root, f))), `${f} built the same`);
  assert.ok(!listFiles(plain).some((f) => /^(tools|dist|test|docs|desktop)\//.test(f)), "only the website goes in");
  const before = readFileSync(path.join(root, "site", "config.js"), "utf8"), trimmed = path.join(temp(t), "web");
  stageWebsite(root, trimmed, { trim: true, version: "0.12.0-beta.1", stamp: "beta-1, frozen 2026-12-04" });
  assert.equal(readFileSync(path.join(root, "site", "config.js"), "utf8"), before, "the repository's config is untouched");
  const page = readFileSync(path.join(trimmed, "play", "banners.html"), "utf8");
  assert.match(page, /const WEB_TRIM = true;/);
  assert.match(page, /const VERSION = "0\.12\.0-beta\.1";/);
  assert.match(page, /Version \$\{VERSION\} \(beta-1, frozen 2026-12-04\), build \$\{BUILD\}/);
  assert.match(readFileSync(path.join(trimmed, "site", "main.js"), "utf8"), /Version \$\{VERSION\} \(beta-1, frozen 2026-12-04\)/);
  assert.throws(() => stageWebsite(root, trimmed, { trim: true }), /not empty/);
  assert.throws(() => stageWebsite(root, path.join(root, "trimmed-here"), { trim: true }), /inside the repository/);
  assert.ok(inside(root, path.join(root, "a", "b")) && !inside(root, path.join(root, "..", "other")));
});

test("the smoke test's links: Capo-set and desktop-tier links are replays where the trim is on, and play where it is off", async (t) => {
  // each from a copy with the trim set, so the test holds whichever way the repository's switch is
  const copy = (trim) => {
    const dir = temp(t);
    for (const d of ["src", "site"]) cpSync(path.join(root, d), path.join(dir, d), { recursive: true });
    writeFileSync(path.join(dir, "site", "config.js"), patchConfig(readFileSync(path.join(dir, "site", "config.js"), "utf8"), { trim }));
    return dir;
  };
  const off = await gateLinks(copy(false));
  assert.ok(off.every((l) => !l.refused && l.why === "" && /^#t=[\w-]{12,}$/.test(l.hash)));
  const on = await gateLinks(copy(true));
  assert.deepEqual(on.map((l) => l.refused), [true, true, true, true, true, true, true, false]);
  assert.ok(on.filter((l) => l.refused).every((l) => l.why === "This table uses desktop rules. Open it in the desktop app."));
  assert.deepEqual(on.map((l) => l.page), ["banners", "fable", "glass", "inch", "banners", "banners", "garden", "fable"].map((g) => `play/${g}.html`));
});

test("the zip for testers holds every file under one folder, and opens", async (t) => {
  const dir = temp(t), src = path.join(dir, "app"), file = path.join(dir, "app.zip");
  mkdirSync(path.join(src, "resources", "app"), { recursive: true });
  writeFileSync(path.join(src, "Overture of Empires.exe"), Buffer.from([0x4d, 0x5a, 1, 2, 3]));
  writeFileSync(path.join(src, "resources", "app", "page.html"), "<p>hello</p>\n".repeat(200));
  writeFileSync(path.join(src, "empty.txt"), "");
  const r = writeZip(src, file, "Overture of Empires", new Date("2026-12-04T10:20:30Z"));
  assert.equal(r.files, 3);
  const z = readZip(new Uint8Array(readFileSync(file)));
  assert.ok(z.ok, z.why);
  assert.deepEqual(z.entries.map((e) => e.name).sort(), ["Overture of Empires/Overture of Empires.exe", "Overture of Empires/empty.txt", "Overture of Empires/resources/app/page.html"]);
  for (const e of z.entries) assert.ok(Buffer.from(await z.read(e)).equals(readFileSync(path.join(src, e.name.slice("Overture of Empires/".length)))), e.name);
  assert.throws(() => writeZip(src, file, "x"), /EEXIST/); // never over a zip that is there
});

test("what moved, in plain words", () => {
  const d = compare({ a: "1", b: "2", c: "3" }, { a: "1", b: "9", d: "4" });
  assert.deepEqual(d, { changed: ["b"], missing: ["c"], added: ["d"] });
  assert.equal(sayDiff(d), "1 file changed (b); 1 file gone (c); 1 file new (d)");
  assert.equal(sayDiff(compare({}, {})), "");
});

test("freeze: refuses a dirty tree; makes the build, the trimmed website, the zip and FROZEN.json; --verify sees anything that moves", (t) => {
  // a small repository: this one's files, committed in a temp folder, with a stand-in desktop build
  const repo = path.join(temp(t), "capo");
  for (const f of tracked(root)) { mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); cpSync(path.join(root, f), path.join(repo, f)); }
  git(repo, "init", "-q"); git(repo, "add", "-A"); git(repo, "commit", "-q", "-m", "fixture");
  const build = (desk) => {
    const app = path.join(desk, "resources", "app");
    for (const d of ["site", "src", "play"]) cpSync(path.join(repo, d), path.join(app, d), { recursive: true });
    mkdirSync(path.join(app, "desktop"), { recursive: true }); mkdirSync(path.join(app, "tools"), { recursive: true });
    cpSync(path.join(repo, "tools", "capo-mcp.mjs"), path.join(app, "tools", "capo-mcp.mjs")); // a tool the shell needs stays
    cpSync(path.join(repo, "desktop", "menu.js"), path.join(app, "desktop", "menu.js"));
    writeFileSync(path.join(desk, "Overture of Empires.exe"), "not really an app");
    writeFileSync(path.join(desk, "BUILD.txt"), "Overture of Empires: a test build.\r\n\r\nGame version: 0.11.1\r\nShell version: 0.0.1\r\n");
  };
  const now = new Date("2026-12-04T12:00:00Z"), out = path.join(temp(t), "beta-1");

  writeFileSync(path.join(repo, "stray.txt"), "not committed\n");
  assert.ok(changes(repo));
  assert.throws(() => freeze({ root: repo, name: "beta-1", out, now, build }), /changes not committed/);
  rmSync(path.join(repo, "stray.txt"));
  assert.throws(() => freeze({ root: repo, name: "beta one", out, now, build }), /not a beta's name/);

  const { record } = freeze({ root: repo, name: "beta-1", out, now, build });
  const saved = JSON.parse(readFileSync(path.join(out, "FROZEN.json"), "utf8"));
  assert.deepEqual(saved, record);
  assert.equal(record.version, `${betaVersion(JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version, "beta-1")}`);
  assert.equal(record.commit, git(repo, "rev-parse", "HEAD").trim());
  assert.deepEqual([record.date, record.stamp, record.website.trim], ["2026-12-04", "beta-1, frozen 2026-12-04", true]);
  for (const part of [record.desktop.files, record.website.files, record.source]) assert.ok(Object.values(part).every((h) => /^[0-9a-f]{64}$/.test(h)));
  assert.ok(record.website.files["play/fable.html"] && record.desktop.files["resources/app/play/fable.html"] && record.source["site/config.js"]);
  assert.ok(!Object.keys(record.desktop.files).some((f) => f.endsWith("bundle.mjs") || f.startsWith("resources/app/dist/")), "the page builder is taken away after");
  assert.ok(record.desktop.files["resources/app/tools/capo-mcp.mjs"], "and the shell's own tools are kept");
  // the stamp: the app's About and the website's footer, in the copies only
  assert.match(readFileSync(path.join(out, "desktop", "Overture of Empires", "resources", "app", "desktop", "menu.js"), "utf8"), /`Version \$\{VERSION\} \(beta-1, frozen 2026-12-04\)\.`/);
  assert.match(readFileSync(path.join(out, "desktop", "Overture of Empires", "BUILD.txt"), "utf8"), /Game version: \d+\.\d+\.0-beta\.1 \(beta-1, frozen 2026-12-04\)\r\nFrozen: beta-1, from commit [0-9a-f]{40}/);
  assert.match(readFileSync(path.join(out, "website", "play", "glass.html"), "utf8"), /const WEB_TRIM = true;[\s\S]*Version \$\{VERSION\} \(beta-1, frozen 2026-12-04\), build/);
  assert.equal(readFileSync(path.join(repo, "site", "config.js"), "utf8"), readFileSync(path.join(root, "site", "config.js"), "utf8"), "the repository's config is untouched");
  assert.equal(changes(repo), "", "the tree is as it was");
  assert.ok(readZip(new Uint8Array(readFileSync(path.join(out, record.zip.file)))).ok);
  assert.throws(() => freeze({ root: repo, name: "beta-1", out, now, build }), /not empty/);

  const v = verify(out, repo);
  assert.ok(v.ok, v.lines.join("\n"));
  assert.equal(v.lines.at(-1), "Nothing moved.");

  appendFileSync(path.join(out, "website", "site", "footer.js"), "// changed\n");
  rmSync(path.join(out, "desktop", "Overture of Empires", "Overture of Empires.exe"));
  appendFileSync(path.join(repo, "README.md"), "\nA change after the freeze.\n");
  git(repo, "commit", "-q", "-am", "after");
  writeFileSync(path.join(repo, "new.txt"), "new\n");
  const w = verify(out, repo), said = w.lines.join("\n");
  assert.equal(w.ok, false);
  assert.match(said, /The frozen website MOVED: 1 file changed \(site\/footer\.js\)/);
  assert.match(said, /The frozen desktop MOVED: 1 file gone \(Overture of Empires\.exe\)/);
  assert.match(said, /The zip for testers: nothing moved/);
  assert.match(said, /not the frozen [0-9a-f]{12} \(1 commit after it\)/);
  assert.match(said, /The tree MOVED since the freeze: 1 file changed \(README\.md\); 1 file new \(new\.txt\)/);
  assert.match(said, /Something moved\./);
  assert.match(verify(path.join(out, "nowhere"), repo).lines[0], /no FROZEN\.json/);
});
