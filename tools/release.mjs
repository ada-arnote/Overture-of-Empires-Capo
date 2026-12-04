// SPDX-License-Identifier: AGPL-3.0-or-later
// The release candidate for desktop 1.0 (RELEASING.md, "Releasing the desktop app (1.0)"). Dry run only, for now.
// node tools/release.mjs --version 1.0.0 [--web-version 0.12.0] [--date 2027-05-04] [--out folder] [--electron folder] [--browser path] --dry-run
//   Makes, in a new folder outside the repository (by default a temp folder), the release exactly as it would be:
//     tree/            a copy of the tree with the release changes: the desktop app's version (desktop/package.json), the
//                      website's version (package.json and site/config.js), WEB_TRIM on, every noindex removed, "Late 2026"
//                      rolled forward to the release month (rollRule below), the CHANGELOG's Unreleased notes under the new
//                      version, and play/ built again (tools/bundle.mjs)
//     release.patch    those changes, for the owner to apply on main (git apply --index)
//     website/         the website as it will be served, trimmed (tools/trim-preview.mjs)
//     build/           the desktop app (desktop/tools/build.mjs)
//     <zip>            the desktop app, zipped, for the release
//     SHA256SUMS.txt   the zip's SHA-256, in the form sha256sum -c reads
//     RELEASE-NOTES.md a draft, players first, from the CHANGELOG's Unreleased notes
//     GO-NO-GO.txt     the table printed at the end
//   Then runs the gate (check.mjs --release), the tests, the smoke test with --links and the trimmed-site check in the copy,
//   reads release/standing.json for the slip rule, and prints a go/no-go table. It never pushes, tags or publishes: it prints
//   the commands the owner would run. The repository is not changed.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import { crc32 } from "../src/import/zip.js";
import { APP, changes, writeZip } from "./freeze.mjs";
import { freshFolder, gateLinks, inside, listFiles, patchConfig, stageWebsite } from "./trim-preview.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (root, ...args) => execFileSync("git", ["-c", "core.autocrlf=false", "-c", "user.name=release", "-c", "user.email=release@localhost", ...args], { cwd: root, encoding: "utf8", maxBuffer: 1 << 30 }).trim();
const isVersion = (v) => /^\d+\.\d+\.\d+$/.test(String(v));
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The website is trimmed from the desktop app's 1.0 on, and not before. The tests that guard the switch read this rule. */
export const trimDue = (version) => Number(String(version).split(".")[0]) >= 1;

/** The owner's own items: never ticked by this tool. */
export const MANUAL = [
  { what: "Signing key made, channels set", say: "the update key kept offline, its public key in desktop/keys/update-keys.js, CHANNEL_URL in desktop/updates.js" },
  { what: "Room server deployed", say: "server/worker/DEPLOY.md; its address in site/config.js (PLAY_ADDRESSES)" },
  { what: "Phase 5's people tests", say: "three people finish each game; a live game finishes across two real networks" },
  { what: "The owner's approval", say: "of this release, after reading the table, the patch and the notes" },
];

/** The command line: refuses anything but a dry run. Answers the options, or throws with a plain reason. */
export function parseArgs(argv) {
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : undefined; };
  if (!argv.includes("--dry-run")) throw new Error("only a dry run is made for now: add --dry-run. Nothing is published by this tool.");
  const version = arg("--version");
  if (!isVersion(version)) throw new Error(`give the desktop app's version as --version 1.0.0 (got ${version ?? "none"})`);
  const web = arg("--web-version");
  if (web !== undefined && !isVersion(web)) throw new Error(`--web-version ${web} is not a version like 0.12.0`);
  const date = arg("--date");
  if (date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`--date ${date} is not a date like 2027-05-04`);
  return { version, web, date, out: arg("--out"), electron: arg("--electron"), browser: arg("--browser") };
}

/** The website's next version when none is given: the next middle number (0.11.1 gives 0.12.0). */
export function nextWeb(base) {
  const m = /^(\d+)\.(\d+)\.\d+/.exec(base);
  if (!m) throw new Error(`package.json's version ${base} is not a version`);
  return `${m[1]}.${Number(m[2]) + 1}.0`;
}

/**
 * The rule for "Late 2026" (ruling 153.12): the present-day start is moved to the first day of the release month, and its
 * name follows: January to April is "Early", May to August is "Mid", September to December is "Late", then the year.
 * Its id stays "late-2026", so saves and links still open it. Released on 4 May 2027, it becomes "Mid 2027", starting
 * 2027-05-01, and its opening says "1 May 2027". Released in December 2026, nothing changes. Its facts and the leaders it
 * names are not changed by this tool: factsFresh says when they are too old.
 */
export function rollRule(date) {
  const [y, m] = date.split("-").map(Number);
  const part = m <= 4 ? "Early" : m <= 8 ? "Mid" : "Late";
  return { label: `${part} ${y}`, start: `${y}-${String(m).padStart(2, "0")}-01`, spoken: `1 ${MONTHS[m - 1]} ${y}` };
}

/** "Late 2026" as written, in any text, with its first letter's case kept. Ids (late-2026) are not touched. */
export function renameLate(text, label) {
  let n = 0;
  const out = text.replace(/\b([Ll])ate 2026\b/g, (all, l) => (n++, l === "L" ? label : label[0].toLowerCase() + label.slice(1)));
  return { text: out, n };
}

/** The start in src/story/authored.js: its start date and the date its opening names. Each must apply. */
export function rollAuthored(text, roll) {
  const line = /^(\s*id: "late-2026", title: "[^"]*", start: ")(\d{4}-\d{2}-\d{2})(",)$/m;
  if (!line.test(text)) throw new Error('src/story/authored.js: no line with id "late-2026" and its start');
  text = text.replace(line, (all, a, d, b) => `${a}${roll.start}${b}`);
  const open = /(The story begins on )(\d{1,2} [A-Z][a-z]+ \d{4})/;
  if (!open.test(text)) throw new Error('src/story/authored.js: the opening no longer says "The story begins on <date>"');
  return renameLate(text.replace(open, (all, a) => `${a}${roll.spoken}`), roll.label).text;
}

/** The facts' date ("Holders as of 26 November 2026") must be no more than 31 days before the start. Answers { ok, say }. */
export function factsFresh(text, start) {
  const m = /Holders as of (\d{1,2}) ([A-Z][a-z]+) (\d{4})/.exec(text);
  if (!m || !MONTHS.includes(m[2])) return { ok: false, say: 'no "Holders as of <date>" line in src/story/authored.js' };
  const at = Date.UTC(Number(m[3]), MONTHS.indexOf(m[2]), Number(m[1])), from = Date.parse(`${start}T00:00:00Z`), days = Math.round((from - at) / 864e5);
  const when = `${m[1]} ${m[2]} ${m[3]}`;
  return days <= 31 ? { ok: true, say: `the leaders and facts are dated ${when}, ${days < 0 ? "after" : `${days} days before`} the start` } : { ok: false, say: `the leaders and facts are dated ${when}, ${days} days before the start; check them again and update the line` };
}

const NOINDEX = /[ \t]*<meta name="robots" content="noindex">[ \t]*(\r?\n)?/g;
/** Takes every noindex meta out of one file's text. Answers the text and how many went. */
export function dropNoindex(text) {
  let n = 0;
  return { text: text.replace(NOINDEX, () => (n++, "")), n };
}

/** The CHANGELOG's Unreleased notes: each bullet's text, in order. */
export function unreleased(changelog) {
  const m = /^## Unreleased\s*$([\s\S]*?)(?=^## )/m.exec(changelog + "\n## end");
  if (!m) return [];
  return m[1].split(/\r?\n/).filter((l) => l.startsWith("- ")).map((l) => l.slice(2).trim());
}

/** One bullet in plain words: no bold, no code paths in brackets, no backticks, its first sentence. */
export function plainBullet(text) {
  let t = text.replace(/\*\*/g, "").replace(/\s*\([^()]*`[^()]*\)/g, "").replace(/`([^`]*)`/g, "$1").replace(/\s+/g, " ").trim();
  const end = t.search(/[.!?](\s|$)(?=[A-Z"(]|$)/);
  if (end > 0) t = t.slice(0, end + 1);
  if (t.length > 220) t = t.slice(0, t.lastIndexOf(" ", 216)).replace(/[,;:]$/, "") + "...";
  return t;
}
/** A note for contributors, not players: it says so, or its first sentence is about a command or a test. */
export const forContributors = (raw) => /^Contributors?\b/.test(raw) || /\bnode (tools|desktop)\/|e2e|end-to-end|exit test/.test(plainBullet(raw));

/** The slip rule, read from release/standing.json. Answers { early, unscored, noLaunch, must, lines }. */
export function slip(standing) {
  const bar = (p) => standing.bars[p.surface];
  const early = standing.pages.filter((p) => p.score != null && p.score < bar(p)), unscored = standing.pages.filter((p) => p.score == null);
  const must = standing.pages.find((p) => p.surface === standing.must_launch.surface && p.page === standing.must_launch.page);
  const noLaunch = !must || must.score == null || must.score < bar(must);
  const lines = [`Scores: ${standing.as_of} (${standing.review}).`];
  for (const p of early) lines.push(`  marked early: ${p.surface} ${p.name}, ${p.score} of ${bar(p)}`);
  for (const p of unscored) lines.push(`  marked early, no score yet: ${p.surface} ${p.name} (${p.from})`);
  if (!early.length && !unscored.length) lines.push("  no page launches marked early.");
  return { early, unscored, noLaunch, must, lines };
}

/** The draft release notes, players first. */
export function draftNotes({ version, web, date, bullets, zip, hash, source, slipped }) {
  const plain = bullets.map((b) => ({ text: plainBullet(b), contrib: forContributors(b) }));
  const players = plain.filter((b) => !b.contrib), contrib = plain.filter((b) => b.contrib);
  const early = [...slipped.early, ...slipped.unscored];
  return [
    `# Overture of Empires ${version.replace(/\.0$/, "")}`,
    "",
    "<!-- A draft made by tools/release.mjs. Read it, cut it, and put it in your own words before you publish. -->",
    "",
    `The desktop app for Windows, version ${version}, made on ${date}. The website beside it is at version ${web}.`,
    "",
    "## Download and start",
    "",
    `1. Download \`${zip}\` below.`,
    "2. Unzip it anywhere you like, for example your Documents folder.",
    `3. Open the folder and start \`${APP}.exe\`.`,
    "",
    "The first time, Windows may say the app is from an unknown publisher. Choose **More info**, then **Run anyway**. The download page says why.",
    "",
    `To check the download, its SHA-256 is \`${hash || "(not made)"}\`, also in \`SHA256SUMS.txt\`.`,
    "",
    "## What is new for players",
    "",
    ...(players.length ? players.map((b) => `- ${b.text}`) : ["- (nothing under Unreleased)"]),
    "",
    ...(early.length ? ["## Marked early", "", "These are playable, but not yet at our own bar, so each is marked early where it is shown.", "", ...early.map((p) => `- ${p.name} (${p.surface === "desktop" ? "the app" : "the website"})`), ""] : []),
    ...(contrib.length ? ["## For contributors", "", ...contrib.map((b) => `- ${b.text}`), ""] : []),
    "## Licence",
    "",
    `Free software under the GNU Affero General Public License, version 3 or later. The source: ${source}`,
    "",
  ].join("\n");
}

/** A zip's own check: every entry is a file of dir under top/, and inflates to its CRC. Answers { ok, say }. */
export function checkZip(file, dir, top) {
  const b = readFileSync(file), want = new Set(listFiles(dir).map((f) => `${top}/${f}`));
  const end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) return { ok: false, say: "no end record" };
  const count = b.readUInt16LE(end + 10), size = b.readUInt32LE(end + 12);
  let at = b.readUInt32LE(end + 16), seen = 0;
  if (at + size > end) return { ok: false, say: "the directory runs past its end" };
  for (let i = 0; i < count; i++) {
    if (b.readUInt32LE(at) !== 0x02014b50) return { ok: false, say: `entry ${i}: no directory record` };
    const method = b.readUInt16LE(at + 10), crc = b.readUInt32LE(at + 16), packed = b.readUInt32LE(at + 20), n = b.readUInt16LE(at + 28), x = b.readUInt16LE(at + 30), c = b.readUInt16LE(at + 32), local = b.readUInt32LE(at + 42);
    const name = b.subarray(at + 46, at + 46 + n).toString("utf8");
    if (!want.delete(name)) return { ok: false, say: `${name} is not a file of the build` };
    const body = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28), raw = b.subarray(body, body + packed);
    if (crc32(method === 8 ? inflateRawSync(raw) : raw) >>> 0 !== crc) return { ok: false, say: `${name} does not match its CRC` };
    at += 46 + n + x + c; seen++;
  }
  return want.size ? { ok: false, say: `${want.size} files of the build are not in it` } : { ok: true, say: `${seen} files, each read back` };
}

/** The table: each row { what, ok (true, false or null for the owner's), say }. */
export function table(rows) {
  const mark = (r) => (r.ok === null ? "[ ] owner" : r.ok ? "PASS" : "FAIL"), w = Math.max(...rows.map((r) => r.what.length));
  return rows.map((r) => `${mark(r).padEnd(9)}  ${r.what.padEnd(w)}  ${r.say || ""}`.trimEnd()).join("\n");
}

/** The commands the owner would run to publish, once every row passes and every item of theirs is ticked. */
export function publishCommands({ out, web, version, zip, branch = "main" }) {
  const q = (p) => `"${p}"`;
  return [
    `git switch ${branch} && git pull --ff-only`,
    `git apply --index ${q(path.join(out, "release.patch"))}`,
    `git commit -m "Overture of Empires ${version.replace(/\.0$/, "")}: the desktop app, and the website listed (v${web})"`,
    `git tag -a v${web} -m "Website v${web}"`,
    `git tag -a desktop-v${version} -m "Desktop app ${version}"`,
    `git push origin ${branch} v${web} desktop-v${version}`,
    `gh release create desktop-v${version} ${q(path.join(out, zip))} ${q(path.join(out, "SHA256SUMS.txt"))} --title "Overture of Empires ${version.replace(/\.0$/, "")}" --notes-file ${q(path.join(out, "RELEASE-NOTES.md"))}`,
  ];
}


/**
 * The copy with the release changes, in out/tree. Answers what was done: { tree, base, rows, roll, notes }. Every change
 * must apply, or it throws. root: the repository; the copy takes its files as they are on disk (those git keeps and those
 * it does not ignore).
 */
export function prepare({ root, out, version, web, date }) {
  const tree = path.join(out, "tree"), rows = [];
  const list = git(root, "ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0").filter((f) => f && existsSync(path.join(root, f)) && statSync(path.join(root, f)).isFile());
  for (const f of [...new Set(list)]) { mkdirSync(path.dirname(path.join(tree, f)), { recursive: true }); cpSync(path.join(root, f), path.join(tree, f)); }
  git(tree, "init", "-q"); git(tree, "add", "-A"); git(tree, "commit", "-q", "-m", "the tree as it was");
  const base = git(tree, "rev-parse", "HEAD");
  const read = (f) => readFileSync(path.join(tree, f), "utf8"), write = (f, t) => writeFileSync(path.join(tree, f), t);

  // versions: the website in package.json and site/config.js, the app in desktop/package.json
  const pkg = JSON.parse(read("package.json")), was = { web: pkg.version, desktop: JSON.parse(read("desktop/package.json")).version };
  web ??= nextWeb(was.web);
  write("package.json", read("package.json").replace(/("version":\s*")[^"]*(")/, (a, x, y) => `${x}${web}${y}`));
  write("desktop/package.json", read("desktop/package.json").replace(/("version":\s*")[^"]*(")/, (a, x, y) => `${x}${version}${y}`));
  write("site/config.js", patchConfig(read("site/config.js"), { trim: true, version: web }));
  const now = { web: JSON.parse(read("package.json")).version, desktop: JSON.parse(read("desktop/package.json")).version, config: /VERSION = "([^"]+)"/.exec(read("site/config.js"))[1], trim: /^export const WEB_TRIM = true;$/m.test(read("site/config.js")) };
  rows.push({ what: "Versions bumped", ok: now.web === web && now.config === web && now.desktop === version, say: `desktop app ${was.desktop} to ${now.desktop}; website ${was.web} to ${now.web} (site/config.js ${now.config})` });
  const due = trimDue(now.desktop);
  rows.push({ what: "WEB_TRIM on", ok: now.trim && due, say: !now.trim ? "WEB_TRIM is not on" : due ? "site/config.js: WEB_TRIM = true, as due from the desktop app's 1.0" : `WEB_TRIM is on, but the desktop app's ${now.desktop} is before 1.0, so the tests expect it off` });

  // noindex: every page, and the static pack's top page and robots.txt
  let gone = 0, filesTouched = 0;
  for (const f of listFiles(tree).filter((f) => !f.startsWith(".git/") && (f.endsWith(".html") || f === "tools/pack.mjs"))) {
    const r = dropNoindex(read(f));
    if (r.n) { write(f, r.text); gone += r.n; filesTouched++; }
  }
  if (existsSync(path.join(tree, "tools", "pack.mjs"))) write("tools/pack.mjs", read("tools/pack.mjs").replace('"User-agent: *\\nDisallow: /\\n"', '"User-agent: *\\nAllow: /\\n"'));

  // "Late 2026", by rollRule
  const roll = rollRule(date), sayRoll = [];
  if (existsSync(path.join(tree, "src/story/authored.js"))) {
    const before = read("src/story/authored.js"), after = rollAuthored(before, roll);
    if (after !== before) { write("src/story/authored.js", after); sayRoll.push("src/story/authored.js"); }
  }
  for (const f of listFiles(tree).filter((f) => /^(src|site|desktop|test)\//.test(f) && !f.startsWith("src/shelf/") && /\.(m?js|html)$/.test(f) && f !== "src/story/authored.js")) {
    let t = read(f), r = renameLate(t, roll.label);
    t = r.text;
    if (f === "test/capo4.test.mjs") t = t.replace(/(AUTHORED\[0\]\.start, )"\d{4}-\d{2}-\d{2}"/, (a, x) => `${x}"${roll.start}"`);
    if (t !== read(f)) { write(f, t); sayRoll.push(f); }
  }

  // the CHANGELOG: the Unreleased notes go under the new version, and a new empty Unreleased stays above
  const log = read("CHANGELOG.md"), notes = unreleased(log);
  if (!/^## Unreleased[ \t]*$/m.test(log)) throw new Error("CHANGELOG.md: no ## Unreleased heading");
  write("CHANGELOG.md", log.replace(/^## Unreleased[ \t]*$/m,() => `## Unreleased\n\n## v${web} (${date}): the desktop app ${version}, and the website listed beside it`));
  return { tree, base, rows, roll, notes, web, was, noindex: { gone, files: filesTouched }, rolled: sayRoll };
}

const run = (cwd, args, log) => {
  const r = spawnSync(process.execPath, args, { cwd, encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" } });
  const text = `${r.stdout || ""}${r.stderr || ""}`;
  if (log) writeFileSync(log, text);
  return { ok: r.status === 0, text, last: text.trim().split(/\r?\n/).filter(Boolean).slice(-1)[0] || "" };
};

/** The steps run in the copy. Tests give stand-ins. Each answers { ok, say }. */
export const STEPS = {
  bundle(tree, { logs }) { const r = run(tree, ["tools/bundle.mjs"], path.join(logs, "bundle.txt")); return { ok: r.ok, say: r.ok ? "play/ built again from the copy" : r.last }; },
  gate(tree, { logs }) { const r = run(tree, ["tools/check.mjs", "--release"], path.join(logs, "gate.txt")); return { ok: r.ok, say: r.last }; },
  tests(tree, { logs }) {
    const files = readdirSync(path.join(tree, "test")).filter((f) => f.endsWith(".test.mjs")).map((f) => `test/${f}`);
    const r = run(tree, ["--test", ...files], path.join(logs, "tests.txt"));
    const n = (k) => (r.text.match(new RegExp(`^ℹ ${k} (\\d+)`, "m")) || [])[1] ?? "?";
    return { ok: r.ok, say: `${n("pass")} pass, ${n("fail")} fail, ${n("skipped")} skipped, in the copy with the trim on` };
  },
  smoke(tree, { logs, browser }) {
    const r = run(tree, ["tools/smoke.mjs", "--root", tree, "--links", ...(browser ? ["--browser", browser] : [])], path.join(logs, "smoke.txt"));
    return { ok: r.ok, say: r.text.split(/\r?\n/).find((l) => /pages clean/.test(l)) || r.last };
  },
  async trimmed(tree, { out }) {
    const web = path.join(out, "website");
    stageWebsite(tree, web, { trim: true });
    const differ = listFiles(path.join(tree, "play")).filter((f) => !readFileSync(path.join(web, "play", f)).equals(readFileSync(path.join(tree, "play", f))));
    const links = await gateLinks(tree), refused = links.filter((l) => l.refused).length, plays = !links.at(-1).refused;
    const ok = !differ.length && refused > 0 && plays;
    return { ok, say: ok ? `the website copy matches the release's play/; ${refused} of ${links.length} test links open as replays, the plain one plays` : `${differ.length ? `${differ.length} built pages differ (${differ.slice(0, 3).join(", ")}); ` : ""}${refused} links refused${plays ? "" : ", and the plain link is refused too"}` };
  },
  build(tree, { out, electron, logs }) {
    const desk = path.join(out, "build", APP);
    if (!electron || !existsSync(path.join(electron, "electron.exe"))) return { ok: false, say: `no Electron dist at ${electron || "(none given)"}; give --electron` };
    const r = run(tree, ["desktop/tools/build.mjs", "--out", desk, "--electron", electron], path.join(logs, "build.txt"));
    return { ok: r.ok, say: r.ok ? "desktop/tools/build.mjs in the copy" : r.last };
  },
};

/** The whole dry run. Answers { rows, slipped, out, zip, verdict }. steps: stand-ins for STEPS (tests). say: progress lines. */
export async function dryRun({ root = ROOT, version, web, date, out, electron, browser, steps = {}, say = () => {} }) {
  date ??= new Date().toISOString().slice(0, 10);
  out = path.resolve(out ?? mkdtempSync(path.join(tmpdir(), `capo-release-${version}-`)));
  freshFolder(root, out);
  const S = { ...STEPS, ...steps }, logs = path.join(out, "logs"), ctx = { out, logs, electron, browser };
  mkdirSync(logs);
  const dirty = changes(root), head = git(root, "rev-parse", "HEAD"), source = /SOURCE_URL = "([^"]+)"/.exec(readFileSync(path.join(root, "site/config.js"), "utf8"))?.[1] || "";
  const rows = [{ what: "Tree clean and committed", ok: !dirty, say: dirty ? `${dirty.split("\n").length} paths not committed; the copy took them as they are on disk` : `at ${head.slice(0, 12)}` }];

  say("Copying the tree and making the release changes...");
  const p = prepare({ root, out, version, web, date });
  web = p.web;
  rows.push(...p.rows);
  const left = listFiles(p.tree).filter((f) => !f.startsWith(".git/") && (f.endsWith(".html") || f === "tools/pack.mjs") && /noindex|Disallow: \//.test(readFileSync(path.join(p.tree, f), "utf8")));
  rows.push({ what: "noindex removed", ok: !left.length, say: left.length ? `still in ${left.slice(0, 4).join(", ")}` : `${p.noindex.gone} tags from ${p.noindex.files} files; pack.mjs's robots.txt allows` });
  const authored = path.join(p.tree, "src/story/authored.js"), atext = existsSync(authored) ? readFileSync(authored, "utf8") : "";
  const stale = listFiles(p.tree).filter((f) => /^(src|site|desktop)\//.test(f) && !f.startsWith("src/shelf/") && /\.(m?js|html)$/.test(f) && /\bLate 2026\b/.test(readFileSync(path.join(p.tree, f), "utf8")));
  const titled = atext.includes(`title: "${p.roll.label}: `) && atext.includes(`start: "${p.roll.start}"`);
  rows.push({ what: '"Late 2026" rolled forward', ok: titled && (p.roll.label === "Late 2026" || !stale.length), say: p.roll.label === "Late 2026" ? `already current: "Late 2026", from ${p.roll.start}` : `now "${p.roll.label}", from ${p.roll.start} (${p.rolled.length} files)${stale.length ? `; still "Late 2026" in ${stale.join(", ")}` : ""}` });
  rows.push({ what: "Its leaders and facts current", ...factsFresh(atext, p.roll.start) });

  const step = async (what, fn, note) => { say(`${what}${note ? ` (${note})` : ""}...`); let r; try { r = await fn(p.tree, ctx); } catch (e) { r = { ok: false, say: e.message.split("\n")[0] }; } rows.push({ what, ...r }); return r.ok; };
  const built = await step("Pages built", S.bundle);
  git(p.tree, "add", "-A"); git(p.tree, "commit", "-q", "--allow-empty", "-m", "the release changes");
  // the patch as git writes it (not trimmed: a last context line may be a lone space)
  writeFileSync(path.join(out, "release.patch"), execFileSync("git", ["-c", "core.autocrlf=false", "diff", "--binary", p.base, "HEAD"], { cwd: p.tree, maxBuffer: 1 << 30 }));
  const files = git(p.tree, "diff", "--name-only", p.base, "HEAD").split("\n").filter(Boolean).length;
  rows.push({ what: "release.patch written", ok: built && files > 0, say: `${files} files change` });
  await step("Gate (check.mjs --release)", S.gate);
  await step("Tests", S.tests, "a few minutes");
  await step("Smoke test with --links", S.smoke, "a browser on its own free port");
  await step("Trimmed website", S.trimmed);
  const appOk = await step("Desktop app built", S.build);

  const zip = `Overture-of-Empires-${version}-windows.zip`, desk = path.join(out, "build", APP);
  let hash = "";
  if (appOk) {
    const note = path.join(desk, "BUILD.txt");
    if (existsSync(note)) writeFileSync(note, readFileSync(note, "utf8").replace(/^Git commit: .*$/m, () => `Release candidate: commit ${head} with release.patch applied${dirty ? " (and changes not yet committed)" : ""}.`).replace("a private Windows build", "the Windows build"));
    const shown = existsSync(note) ? readFileSync(note, "utf8") : "";
    const right = shown.includes(`Game version: ${web}`) && shown.includes(`Shell version: ${version}`);
    rows.push({ what: "The app says its versions", ok: right, say: right ? `BUILD.txt: game ${web}, shell ${version}` : "BUILD.txt does not show the release's versions" });
    try {
      writeZip(desk, path.join(out, zip), APP, new Date(`${date}T12:00:00Z`));
      const z = checkZip(path.join(out, zip), desk, APP);
      hash = sha(readFileSync(path.join(out, zip)));
      rows.push({ what: "Zip made and read back", ok: z.ok, say: `${zip}, ${(statSync(path.join(out, zip)).size / 1048576).toFixed(1)} MB: ${z.say}` });
      writeFileSync(path.join(out, "SHA256SUMS.txt"), `${hash}  ${zip}\n`);
      rows.push({ what: "SHA256SUMS.txt written", ok: true, say: `${hash.slice(0, 16)}...` });
    } catch (e) { rows.push({ what: "Zip made and read back", ok: false, say: e.message.split("\n")[0] }); }
  } else rows.push({ what: "Zip made and read back", ok: false, say: "no build to zip" });

  // the slip rule
  const sfile = path.join(root, "release", "standing.json"), standing = existsSync(sfile) ? JSON.parse(readFileSync(sfile, "utf8")) : null;
  const slipped = standing ? slip(standing) : { early: [], unscored: [], noLaunch: true, must: null, lines: ["release/standing.json is missing."] };
  const bar = slipped.must && standing.bars[slipped.must.surface];
  rows.push({ what: "Capo in the app at its bar", ok: !slipped.noLaunch, say: slipped.must ? `${slipped.must.score ?? "no score"} of ${bar} (${standing.as_of})${slipped.noLaunch ? ": no launch" : ""}` : "no score for Capo in the app: no launch" });

  writeFileSync(path.join(out, "RELEASE-NOTES.md"), draftNotes({ version, web, date, bullets: p.notes, zip, hash, source, slipped }));
  rows.push({ what: "Release notes drafted", ok: p.notes.length > 0, say: `RELEASE-NOTES.md, from ${p.notes.length} Unreleased notes` });
  // the owner's items, with what the tree says of the two that leave a mark in it
  const keys = existsSync(path.join(p.tree, "desktop/keys/update-keys.js")) && /^\s*"[0-9a-f]{64}"/m.test(readFileSync(path.join(p.tree, "desktop/keys/update-keys.js"), "utf8"));
  const room = /name: "worker", address: "https:\/\/[^"]+"/.test(readFileSync(path.join(p.tree, "site/config.js"), "utf8"));
  const seen = [keys ? "a public key is in the list" : "no public key in the list yet", room ? "a room server address is set" : "no room server address yet"];
  MANUAL.forEach((m, i) => rows.push({ what: m.what, ok: null, say: i < 2 ? `${m.say} (the tree: ${seen[i]})` : m.say }));

  const auto = rows.filter((r) => r.ok !== null), passed = auto.filter((r) => r.ok).length;
  const verdict = slipped.noLaunch ? `NO LAUNCH: Capo in the app is under its bar (the slip rule). ${passed} of ${auto.length} automatic checks pass.`
    : passed < auto.length ? `NO-GO: ${auto.length - passed} of ${auto.length} automatic checks fail.`
    : "GO for the owner: every automatic check passes. The owner's items above are still theirs to tick.";
  const text = [table(rows), "", ...slipped.lines, "", verdict].join("\n");
  writeFileSync(path.join(out, "GO-NO-GO.txt"), text + "\n");
  return { rows, slipped, out, zip, hash, web, verdict, text, commands: publishCommands({ out, web, version, zip }) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let o;
  try { o = parseArgs(process.argv.slice(2)); } catch (e) {
    console.log(`Not run: ${e.message}\nnode tools/release.mjs --version 1.0.0 [--web-version 0.12.0] [--date YYYY-MM-DD] [--out folder] [--electron folder] [--browser path] --dry-run`);
    process.exit(2);
  }
  const electron = path.resolve(o.electron ?? path.join(ROOT, "desktop", "node_modules", "electron", "dist"));
  if (o.out && inside(ROOT, o.out)) { console.log("Not run: give --out a folder outside the repository."); process.exit(2); }
  try {
    const r = await dryRun({ ...o, electron, say: (l) => console.log(`  ${l}`) });
    console.log(`\nRelease candidate, dry run: desktop app ${o.version}, website ${r.web}, in ${r.out}\n`);
    console.log(r.text);
    console.log("\nNothing was pushed, tagged or published. To publish, once every row passes and the owner has ticked theirs, the owner runs:");
    for (const c of r.commands) console.log(`  ${c}`);
    console.log(`\nWhen done looking, delete the candidate folder: ${r.out}`);
    process.exit(r.verdict.startsWith("GO") ? 0 : 1);
  } catch (e) {
    console.log(`Stopped: ${e.message}`);
    process.exit(1);
  }
}
