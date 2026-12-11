// SPDX-License-Identifier: AGPL-3.0-or-later
// The release candidate's dry run (tools/release.mjs), on a small fixture repository. Every folder made here is a temp one, removed after.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeZip } from "../tools/freeze.mjs";
import {
  checkZip, draftNotes, dropNoindex, dryRun, factsFresh, forContributors, legible, MANUAL, people, nextWeb, parseArgs, plainBullet, publishCommands, trimDue,
  renameLate, rollAuthored, rollRule, slip, table, unreleased, downloadUrls, fillDownload, hostOf, releaseDownload, releaseFront, remoteOf, setMarkEarly,
} from "../tools/release.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const temp = (t) => { const dir = mkdtempSync(path.join(tmpdir(), "capo-release-test-")); t.after(() => { try { rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* left for the system */ } }); return dir; };
const git = (dir, ...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.org", "-c", "core.autocrlf=false", ...args], { cwd: dir, encoding: "utf8" });
const sha = (b) => createHash("sha256").update(b).digest("hex");

const AUTHORED = `// Real people named in "Late 2026", for the owner's review. Holders as of 26 November 2026, checked against news
export const AUTHORED = [
  start({
    id: "late-2026", title: "Late 2026: the world as it stands", start: "2026-12-01",
    blurb: "Fiction with real names. The present day, and the leaders of late 2026.",
    opening: "The story begins on 1 December 2026, in a world drawn from the headlines.",
  }),
  start({
    id: "cold-peace-2029", title: "A cold peace", start: "2029-03-01",
  }),
];
`;
const STANDING = (capo) => JSON.stringify({
  as_of: "a test review", review: "nowhere", bars: { desktop: 8, website: 7 }, must_launch: { surface: "desktop", page: "capo" },
  pages: [
    { surface: "desktop", page: "capo", name: "Capo, the story game", score: capo, from: "t" },
    { surface: "desktop", page: "glass", name: "Pastorale of Plenty", score: 6, from: "t" },
    { surface: "website", page: "front", name: "The front page", score: 8, from: "t" },
    { surface: "desktop", page: "fable", name: "Shanty of the Shores", score: null, from: "not reviewed" },
  ],
}, null, 2);

const FRONT = '<article class="coda">\n  <!-- release:app (released words here) -->\n  <p class="kind">Private beta</p>\n  <h3>Not ready to download yet</h3>\n  <a class="more" href="download.html">The download page</a>\n  <!-- /release:app -->\n</article>\n';
const DOWNLOAD = '<head>\n<meta name="robots" content="noindex">\n</head>\n<main>\n    <!-- release:download (the link here) -->\n    <div class="note" id="get">\n      <p class="kind">Not out yet</p>\n    </div>\n    <!-- /release:download -->\n    <p><code>Get-FileHash .\\Overture-of-Empires-&lt;version&gt;-windows.zip</code></p>\n</main>\n';

/** A small repository with the shapes the release changes: versions, the trim, noindex, "Late 2026", the CHANGELOG. */
function fixture(t, capo = 5, people = null) {
  const repo = path.join(temp(t), "capo"), put = (f, text) => { mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); writeFileSync(path.join(repo, f), text); };
  put("package.json", '{\n  "name": "capo",\n  "version": "0.11.1"\n}\n');
  put("desktop/package.json", '{\n  "name": "overture-of-empires",\n  "version": "0.0.1"\n}\n');
  put("site/config.js", 'export const SOURCE_URL = "https://example.org/src";\nexport const VERSION = "0.11.1";\nexport const WEB_TRIM = false;\nexport const MARK_EARLY = false;\nexport const PLAY_ADDRESSES = [\n  { name: "worker", address: "", reason: "rooms" },\n];\n');
  put("site/index.html", '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="robots" content="noindex">\n<title>t</title>\n' + FRONT);
  put("site/download.html", DOWNLOAD);
  put("site/early.js", "export const EARLY = { desktop: [], website: [] };\n");
  put("index.html", '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=site/"></html>\n');
  put("play/glass.html", '<head>\n<meta name="robots" content="noindex">\n</head>\n');
  put("tools/pack.mjs", 'w("index.html", \'<meta charset="utf-8"><meta name="robots" content="noindex"><title>x</title>\');\nw("robots.txt", "User-agent: *\\nDisallow: /\\n");\n');
  put("src/story/authored.js", AUTHORED);
  put("src/story/presets.js", '/** Every start in order: "Late 2026", then the clean slate. */\nexport const FIRST = "late-2026";\n');
  put("src/shelf/story/v1/old.js", "// frozen: Late 2026 stays as it was frozen\n");
  put("test/capo4.test.mjs", 'assert.equal(AUTHORED[0].start, "2026-12-01", "the present day starts in late 2026");\n');
  put("CHANGELOG.md", "# Changelog\n\n## Unreleased\n\n- **Export my games**: one file with every game. It goes to the app.\n- Contributors: `node tools/freeze.mjs` freezes a beta.\n- Desktop app, the exit test: `node desktop/test/e2e/all.mjs` runs them all.\n\n## v0.11.1 (2026-12-03): before\n\n- Older.\n");
  put("release/standing.json", STANDING(capo));
  if (people) put("release/people.json", JSON.stringify(people, null, 2) + "\n");
  git(repo, "init", "-q"); git(repo, "add", "-A"); git(repo, "commit", "-q", "-m", "fixture");
  git(repo, "remote", "add", "origin", "https://github.com/example-owner/example-game.git"); // only read, never reached
  return repo;
}

// stand-ins for the steps that need the whole game (the gate, the tests, a browser, Electron)
const ok = (say) => () => ({ ok: true, say });
const build = (tree, { out }) => {
  const desk = path.join(out, "build", "Overture of Empires"), v = (f, re) => re.exec(readFileSync(path.join(tree, f), "utf8"))[1];
  mkdirSync(path.join(desk, "resources", "app"), { recursive: true });
  writeFileSync(path.join(desk, "Overture of Empires.exe"), Buffer.from([0x4d, 0x5a, 1, 2]));
  writeFileSync(path.join(desk, "resources", "app", "page.html"), "<p>hello</p>\n".repeat(50));
  writeFileSync(path.join(desk, "BUILD.txt"), `Overture of Empires: a private Windows build of the desktop app.\r\n\r\nGame version: ${v("site/config.js", /VERSION = "([^"]+)"/)}\r\nShell version: ${v("desktop/package.json", /"version": "([^"]+)"/)}\r\nGit commit: x\r\n`);
  return { ok: true, say: "a stand-in build" };
};
const STUBS = { bundle: ok("stand-in"), gate: ok("All clear."), tests: ok("all pass"), smoke: ok("all clean"), trimmed: ok("stand-in"), build };

test("only a dry run: the tool refuses without --dry-run, and checks its versions", () => {
  assert.throws(() => parseArgs(["--version", "1.0.0"]), /only a dry run/);
  assert.throws(() => parseArgs(["--dry-run"]), /--version 1\.0\.0/);
  assert.throws(() => parseArgs(["--dry-run", "--version", "1.0"]), /--version/);
  assert.throws(() => parseArgs(["--dry-run", "--version", "1.0.0", "--web-version", "0.12"]), /not a version/);
  assert.throws(() => parseArgs(["--dry-run", "--version", "1.0.0", "--date", "May 2027"]), /not a date/);
  assert.deepEqual(parseArgs(["--version", "1.0.0", "--web-version", "0.12.0", "--dry-run"]), { version: "1.0.0", web: "0.12.0", date: undefined, out: undefined, electron: undefined, browser: undefined });
  assert.equal(nextWeb("0.11.1"), "0.12.0");
  assert.deepEqual(["0.0.1", "0.9.9", "1.0.0", "2.1.0"].map(trimDue), [false, false, true, true], "the website is trimmed from the desktop app's 1.0");
  const r = spawnSync(process.execPath, [path.join(root, "tools", "release.mjs"), "--version", "1.0.0"], { encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stdout, /Not run: only a dry run/);
});

test('"Late 2026" rolls forward to the release month: Early, Mid or Late, then the year; the id stays', () => {
  assert.deepEqual(rollRule("2026-12-04"), { label: "Late 2026", start: "2026-12-01", spoken: "1 December 2026" });
  assert.deepEqual(rollRule("2027-05-04"), { label: "Mid 2027", start: "2027-05-01", spoken: "1 May 2027" });
  assert.deepEqual([rollRule("2027-01-31").label, rollRule("2027-04-30").label, rollRule("2027-08-01").label, rollRule("2027-09-01").label], ["Early 2027", "Early 2027", "Mid 2027", "Late 2027"]);
  assert.deepEqual(renameLate('"Late 2026" and late 2026, not late-2026', "Mid 2027"), { text: '"Mid 2027" and mid 2027, not late-2026', n: 2 });
  const rolled = rollAuthored(AUTHORED, rollRule("2027-05-04"));
  assert.match(rolled, /id: "late-2026", title: "Mid 2027: the world as it stands", start: "2027-05-01",/);
  assert.match(rolled, /The story begins on 1 May 2027,/);
  assert.match(rolled, /the leaders of mid 2027\./);
  assert.match(rolled, /id: "cold-peace-2029", title: "A cold peace", start: "2029-03-01"/, "the other starts keep their dates");
  assert.equal(rollAuthored(AUTHORED, rollRule("2026-12-04")), AUTHORED, "released in December 2026, nothing changes");
  assert.throws(() => rollAuthored("nothing here", rollRule("2027-05-04")), /late-2026/);
  // its facts are the owner's to check: too old a date stops the release
  assert.equal(factsFresh(AUTHORED, "2026-12-01").ok, true);
  assert.match(factsFresh(AUTHORED, "2027-05-01").say, /156 days before the start/);
  assert.equal(factsFresh("no line", "2027-05-01").ok, false);
});

test("noindex comes out of every page, alone on its line or inside one", () => {
  assert.deepEqual(dropNoindex('<head>\n<meta name="robots" content="noindex">\n<title>t</title>'), { text: "<head>\n<title>t</title>", n: 1 });
  assert.deepEqual(dropNoindex('<meta charset="utf-8"><meta name="robots" content="noindex"><title>'), { text: '<meta charset="utf-8"><title>', n: 1 });
  assert.equal(dropNoindex("<p>nothing</p>").n, 0);
});

test("the release notes: players first, in plain words; contributors after; the pages marked early", () => {
  const log = "## Unreleased\n\n- **Bold** thing (`site/x.js`). More words.\n- Contributors: `node tools/x.mjs`.\n\n## v1 (x): y\n\n- old\n";
  assert.deepEqual(unreleased(log), ["**Bold** thing (`site/x.js`). More words.", "Contributors: `node tools/x.mjs`."]);
  assert.equal(plainBullet("**Bold** thing (`site/x.js`). More words."), "Bold thing.");
  assert.ok(plainBullet(`A ${"long ".repeat(80)}line.`).endsWith("..."));
  assert.ok(forContributors("Contributors: anything") && forContributors("Desktop app, the exit test: `node desktop/test/e2e/a.mjs` runs") && !forContributors("**Export my games**: one file."));
  const s = slip(JSON.parse(STANDING(5)));
  const notes = draftNotes({ version: "1.0.0", web: "0.12.0", date: "2027-05-04", bullets: unreleased(log), zip: "z.zip", hash: "ab", source: "https://example.org/src", slipped: s });
  assert.ok(notes.indexOf("## What is new for players") < notes.indexOf("## For contributors"));
  assert.match(notes, /^# Overture of Empires 1\.0$/m);
  assert.match(notes, /unknown publisher\. Choose \*\*More info\*\*, then \*\*Run anyway\*\*/);
  assert.match(notes, /- Pastorale of Plenty \(the app\)/);
  assert.match(notes, /- Shanty of the Shores \(the app\)/, "a page with no score yet is marked early too");
  assert.doesNotMatch(notes, /Claude|Anthropic|Co-Authored-By/i);
});

test("the slip rule: a page under its bar is marked early; Capo in the app under its bar means no launch", () => {
  const low = slip(JSON.parse(STANDING(5)));
  assert.equal(low.noLaunch, true);
  assert.deepEqual(low.early.map((p) => p.page), ["capo", "glass"]);
  assert.deepEqual(low.unscored.map((p) => p.page), ["fable"]);
  const met = slip(JSON.parse(STANDING(8)));
  assert.equal(met.noLaunch, false);
  assert.equal(slip(JSON.parse(STANDING(null))).noLaunch, true, "no score is no launch");
  // the repository's own list: the latest cold review's scores, and its bars
  const own = JSON.parse(readFileSync(path.join(root, "release", "standing.json"), "utf8"));
  assert.ok(typeof own.as_of === "string" && own.as_of.length > 0, "says which review the scores are from");
  assert.deepEqual(own.bars, { desktop: 8, website: 7 });
  assert.ok(own.pages.every((p) => ["desktop", "website"].includes(p.surface) && (p.score === null || (p.score >= 0 && p.score <= 10)) && p.name && p.from));
  assert.equal(new Set(own.pages.map((p) => `${p.surface}/${p.page}`)).size, own.pages.length);
  assert.ok(own.pages.some((p) => p.surface === own.must_launch.surface && p.page === own.must_launch.page));
});

test("the table marks the owner's items unchecked, and the publish commands are printed, never run", () => {
  const t = table([{ what: "Gate", ok: true, say: "All clear." }, { what: "Tests", ok: false, say: "1 fail" }, { what: MANUAL[3].what, ok: null, say: "" }]);
  assert.match(t, /^PASS +Gate +All clear\.$/m);
  assert.match(t, /^FAIL +Tests +1 fail$/m);
  assert.match(t, /^\[ \] owner +The owner's approval$/m);
  const c = publishCommands({ out: "/tmp/rc", web: "0.12.0", version: "1.0.0", zip: "z.zip" });
  assert.match(c.join("\n"), /git apply --index "[^"]*release\.patch"/);
  assert.match(c.join("\n"), /git tag -a desktop-v1\.0\.0/);
  assert.match(c.at(-1), /^gh release create desktop-v1\.0\.0 /);
});

test("the download link comes from the repository's remote; the switches each apply or say why", () => {
  assert.deepEqual(hostOf("git@github.com:some-one/some-repo.git"), { host: "github.com", owner: "some-one", repo: "some-repo", web: "https://github.com/some-one/some-repo" });
  assert.equal(hostOf("https://example.org/x/y.git"), null);
  const remote = remoteOf(root); // the release's copy is a fresh repository with no remote
  if (remote) assert.match(remote, /^(https:\/\/|git@|ssh:)/);
  const u = downloadUrls("https://github.com/o/r.git", "1.2.0");
  assert.deepEqual(u, { tag: "desktop-v1.2.0", zip: "Overture-of-Empires-1.2.0-windows.zip", page: "https://github.com/o/r/releases/tag/desktop-v1.2.0", file: "https://github.com/o/r/releases/download/desktop-v1.2.0/Overture-of-Empires-1.2.0-windows.zip", owner: "o", repo: "r" });
  assert.throws(() => downloadUrls("", "1.0.0"), /not a GitHub address/);
  assert.throws(() => releaseDownload("<p>no block</p>", { version: "1.0.0", urls: u }), /release:download/);
  assert.throws(() => fillDownload(DOWNLOAD, { hash: "a", bytes: 1 }), /not switched/);
  assert.throws(() => releaseFront("<p>none</p>", { version: "1.0.0" }), /release:app/);
  assert.equal(setMarkEarly("export const MARK_EARLY = false;\n", true), "export const MARK_EARLY = true;\n");
  assert.throws(() => setMarkEarly("nothing\n", true), /MARK_EARLY/);
  // the repository's own pages take the switches (in the release's copy they are already switched)
  if (!readFileSync(path.join(root, "site", "download.html"), "utf8").includes("<!-- release:download")) return;
  const own = releaseDownload(readFileSync(path.join(root, "site", "download.html"), "utf8"), { version: "1.0.0", urls: u });
  assert.match(fillDownload(own, { hash: "f".repeat(64), bytes: 150 * 1048576 }), /150 MB[\s\S]*<code id="sha256">f{64}<\/code>/);
  assert.match(releaseFront(readFileSync(path.join(root, "site", "index.html"), "utf8"), { version: "1.0.0" }), /Download it for Windows/);
  assert.equal(setMarkEarly(readFileSync(path.join(root, "site", "config.js"), "utf8"), true).match(/MARK_EARLY = true/g).length, 1);
});

test("a zip's own check reads every entry back and sees a missing file", (t) => {
  const dir = temp(t), src = path.join(dir, "app");
  mkdirSync(path.join(src, "sub"), { recursive: true });
  writeFileSync(path.join(src, "a.txt"), "a\n".repeat(400));
  writeFileSync(path.join(src, "sub", "b.bin"), Buffer.from([1, 2, 3]));
  writeZip(src, path.join(dir, "a.zip"), "App");
  assert.deepEqual(checkZip(path.join(dir, "a.zip"), src, "App"), { ok: true, say: "2 files, each read back" });
  writeFileSync(path.join(src, "c.txt"), "late");
  assert.equal(checkZip(path.join(dir, "a.zip"), src, "App").ok, false);
});

test("the dry run on a fixture: the copy takes every change, the repository none; the patch applies; Capo under its bar is no launch", async (t) => {
  const repo = fixture(t), out = path.join(temp(t), "rc"), before = git(repo, "rev-parse", "HEAD");
  await assert.rejects(dryRun({ root: repo, version: "1.0.0", out: path.join(repo, "inside"), steps: STUBS }), /inside the repository/);
  const r = await dryRun({ root: repo, version: "1.0.0", date: "2027-05-04", out, steps: STUBS });
  const row = (w) => r.rows.find((x) => x.what === w), tree = (f) => readFileSync(path.join(out, "tree", f), "utf8");
  // the copy
  assert.match(tree("package.json"), /"version": "0\.12\.0"/);
  assert.match(tree("desktop/package.json"), /"version": "1\.0\.0"/);
  assert.match(tree("site/config.js"), /^export const VERSION = "0\.12\.0";$/m);
  assert.match(tree("site/config.js"), /^export const WEB_TRIM = true;$/m);
  for (const f of ["site/index.html", "index.html", "play/glass.html", "tools/pack.mjs"]) assert.doesNotMatch(tree(f), /noindex/, f);
  assert.match(tree("tools/pack.mjs"), /User-agent: \*\\nAllow: \/\\n/);
  assert.match(tree("src/story/authored.js"), /title: "Mid 2027: the world as it stands", start: "2027-05-01"/);
  assert.match(tree("src/story/presets.js"), /"Mid 2027", then the clean slate/);
  assert.match(tree("src/story/presets.js"), /FIRST = "late-2026"/, "the id stays, so saves open");
  assert.match(tree("src/shelf/story/v1/old.js"), /Late 2026/, "a frozen file is never changed");
  assert.match(tree("test/capo4.test.mjs"), /AUTHORED\[0\]\.start, "2027-05-01", "the present day starts in mid 2027"/);
  assert.match(tree("CHANGELOG.md"), /## Unreleased\n\n## v0\.12\.0 \(2027-05-04\): the desktop app 1\.0\.0, and the website listed beside it\n\n- \*\*Export my games\*\*/);
  // the rows
  for (const w of ["Tree clean and committed", "Versions bumped", "WEB_TRIM on", "noindex removed", '"Late 2026" rolled forward', "release.patch written", "The app says its versions", "Zip made and read back", "SHA256SUMS.txt written", "Release notes drafted"]) assert.equal(row(w)?.ok, true, `${w}: ${row(w)?.say}`);
  assert.match(row("noindex removed").say, /^5 tags from 5 files/);
  // the slip rule's labels on, from the fixture's scores; the download page and the front page's box switched, with the zip's hash
  assert.match(tree("site/config.js"), /^export const MARK_EARLY = true;$/m);
  assert.match(tree("site/early.js"), /^export const EARLY = \{ desktop: \["game", "glass", "fable"\], website: \[\] \};$/m);
  for (const w of ["Marked early on", "Download page switched", "Download page has its SHA-256"]) assert.equal(row(w)?.ok, true, `${w}: ${row(w)?.say}`);
  assert.match(row("Marked early on").say, /early in the app: game, glass, fable; on the website: none/);
  const dl = tree("site/download.html"), hash = sha(readFileSync(path.join(out, r.zip)));
  assert.match(dl, /href="https:\/\/github\.com\/example-owner\/example-game\/releases\/download\/desktop-v1\.0\.0\/Overture-of-Empires-1\.0\.0-windows\.zip"/);
  assert.ok(dl.includes(`<code id="sha256">${hash}</code>`));
  assert.match(dl, /<span id="zipsize">\d+ MB<\/span>/);
  assert.match(dl, /Get-FileHash \.\\Overture-of-Empires-1\.0\.0-windows\.zip/);
  assert.doesNotMatch(dl, /Not out yet|release:download/);
  assert.match(tree("site/index.html"), /<p class="kind">Version 1\.0, free<\/p>\n  <h3>Download it for Windows<\/h3>[\s\S]*href="download\.html">Download the app/);
  assert.ok(readFileSync(path.join(out, "release.patch"), "utf8").includes(hash), "the patch carries the hash");
  assert.equal(row("Its leaders and facts current").ok, false, "dated November 2026, too old for May 2027");
  assert.equal(row("Capo in the app at its bar").ok, false);
  assert.match(r.verdict, /^NO LAUNCH: Capo in the app is under its bar/);
  assert.equal(r.rows.filter((x) => x.ok === null).length, MANUAL.length);
  assert.equal(row("People: legibility gate").say, "legibility: release/people.json is missing");
  assert.equal(row("People: legibility gate").ok, "info");
  assert.match(r.text, /^\[ \] owner +Room server deployed .*no room server address yet/m);
  // the files
  const zip = readFileSync(path.join(out, r.zip));
  assert.equal(readFileSync(path.join(out, "SHA256SUMS.txt"), "utf8"), `${sha(zip)}  Overture-of-Empires-1.0.0-windows.zip\n`);
  assert.match(readFileSync(path.join(out, "build", "Overture of Empires", "BUILD.txt"), "utf8"), /Release candidate: commit [0-9a-f]{40} with release\.patch applied\./);
  assert.match(readFileSync(path.join(out, "RELEASE-NOTES.md"), "utf8"), /## What is new for players\n\n- Export my games: one file with every game\./);
  assert.equal(readFileSync(path.join(out, "GO-NO-GO.txt"), "utf8"), r.text + "\n");
  // the repository: not changed, and the patch applies to it as it stands
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.equal(git(repo, "rev-parse", "HEAD"), before);
  assert.equal(git(repo, "tag"), "");
  git(repo, "apply", "--check", path.join(out, "release.patch"));
  assert.ok(r.commands.every((c) => typeof c === "string"));
});

// A sample of the cold-player test's results (beta/COLD-PLAYERS.md, ruling 173): four people, three pass.
const PEOPLE = { about: "sample", as_of: "2026-12-12", freeze: "0.12.0-beta.2", sessions: [
  { id: "P1", date: "2026-12-12", surface: "desktop", warm: true, legibility: { who: "right", why: "partly", away: "right" }, passed: true, finished: ["game", "fable"], again: 7 },
  { id: "P2", date: "2026-12-12", surface: "desktop", warm: false, legibility: { who: "right", why: "right", away: "right" }, passed: true, finished: ["game"], again: 5 },
  { id: "P3", date: "2026-12-13", surface: "desktop", warm: false, legibility: { who: "right", why: "wrong", away: "right" }, passed: true, finished: [], again: 4 },
  { id: "P4", date: "2026-12-13", surface: "desktop", warm: true, legibility: { who: "right", why: "right", away: "partly" }, passed: true, finished: ["game"], again: 9 },
] };

test("the people's results: the legibility gate and each game's finishes, as information; scores stay out of the verdict", () => {
  const p = people(PEOPLE);
  assert.equal(p.legibility, "passes (3 of 4)", "P3 has one wrong: two right is not enough");
  assert.deepEqual(p.finished.filter(([, , n]) => n).map(([k, , n]) => [k, n]), [["fable", 1], ["game", 3]]);
  assert.match(p.finishedSay, /^Concerto of Conquest 0, Shanty of the Shores 1, .*Capo 3, .*\(3 each for the bar\)$/);
  assert.ok(p.lines.includes("  legibility: passes (3 of 4)"));
  assert.ok(p.lines.some((l) => /"passed" as written disagrees with the grades for P3/.test(l)));
  assert.ok(p.lines.some((l) => /1 to 10: 7, 5, 4, 9 \(not a score/.test(l)));
  assert.equal(legible({ who: "right", why: "right", away: "wrong" }), false);
  assert.equal(legible({ who: "partly", why: "right", away: "partly" }), false);
  assert.equal(people({ sessions: PEOPLE.sessions.slice(0, 2) }).legibility, "not yet (2 of 2; 3 must pass)");
  assert.equal(people({ sessions: [] }).legibility, "no sessions yet");
  // the repository's own file: no sessions, no names, no free text
  const own = JSON.parse(readFileSync(path.join(root, "release", "people.json"), "utf8"));
  assert.deepEqual(Object.keys(own), ["about", "as_of", "freeze", "sessions"]);
  assert.deepEqual(own.sessions, []);
  assert.equal(people(own).legibility, "no sessions yet");
  assert.match(table([{ what: "People: legibility gate", ok: "info", say: "legibility: passes (3 of 4)" }]), /^info +People: legibility gate +legibility: passes \(3 of 4\)$/);
});

test("the dry run says GO for the owner only when every automatic check passes and Capo meets its bar; a dirty tree fails its row", async (t) => {
  const repo = fixture(t, 8, PEOPLE);
  const r = await dryRun({ root: repo, version: "1.0.0", date: "2026-12-04", out: path.join(temp(t), "rc"), steps: STUBS });
  assert.equal(r.rows.filter((x) => x.ok === false).length, 0, r.text);
  assert.match(r.verdict, /^GO for the owner/);
  // the people's rows: information beside the slip rule; the owner's item about people stays theirs to tick
  assert.match(r.text, /^info +People: legibility gate +legibility: passes \(3 of 4\)$/m);
  assert.match(r.text, /^info +People: finished each game +Concerto of Conquest 0, /m);
  assert.match(r.text, /^\[ \] owner +Phase 5's people tests +three people finish each game/m);
  assert.match(r.text, /^People: 4 sessions, 2026-12-12 \(0\.12\.0-beta\.2\)\. Information only\.$/m);
  assert.match(r.rows.find((x) => x.what === '"Late 2026" rolled forward').say, /already current/);
  writeFileSync(path.join(repo, "stray.txt"), "not committed\n");
  const d = await dryRun({ root: repo, version: "1.0.0", date: "2026-12-04", out: path.join(temp(t), "rc"), steps: { ...STUBS, gate: () => ({ ok: false, say: "1 to fix." }) } });
  assert.equal(d.rows[0].ok, false);
  assert.match(d.verdict, /^NO-GO: 2 of \d+ automatic checks fail\./);
});
