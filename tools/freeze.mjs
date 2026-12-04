// SPDX-License-Identifier: AGPL-3.0-or-later
// Freezing a beta: the desktop build and the trimmed website made once from one clean commit, hashed, so a review looks at
// a build that holds still (RELEASING.md, "Freezing a beta").
// node tools/freeze.mjs --name beta-1 [--out folder] [--version 0.12.0-beta.1] [--electron folder]
//   Makes, in a folder outside the repository (by default ../capo-frozen/<name> beside it):
//     desktop/Overture of Empires/   the desktop build (desktop/tools/build.mjs)
//     website/                       the website with the trim on (tools/trim-preview.mjs)
//     Overture of Empires <name>.zip the desktop build, for testers
//     FROZEN.json                    the commit, the version, the date, and the SHA-256 of every file shipped and every file of the tree
//   The copies only take the beta's version and the stamp "<name>, frozen <date>" after the shown version (the footers, About,
//   Home). The repository is not changed: package.json and site/config.js keep their numbers. A tree with changes is refused.
// node tools/freeze.mjs --verify <folder>
//   Hashes the frozen folder and the current tree again and says plainly whether anything moved. Exit 0: nothing moved.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, existsSync, openSync, readFileSync, rmSync, statSync, writeFileSync, writeSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";
import { crc32 } from "../src/import/zip.js";
import { freshFolder, listFiles, patchConfig, rebuildPlay, stageWebsite, stampFiles } from "./trim-preview.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const APP = "Overture of Empires";
const git = (root, ...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** A beta's name: beta-1, beta-2, ... (or rc-1). */
export const isName = (n) => /^(?:beta|rc)-[1-9]\d{0,2}$/.test(String(n));

/**
 * The beta's version, from the repository's version and the name: the next middle number, then -beta.N.
 * 0.11.1 and beta-1 give 0.12.0-beta.1; beta-2 gives 0.12.0-beta.2; rc-1 gives 0.12.0-rc.1.
 */
export function betaVersion(base, name) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(base), n = /^(beta|rc)-(\d+)$/.exec(name);
  if (!m || !n) throw new Error(`cannot make a beta version from ${base} and ${name}`);
  return `${m[1]}.${Number(m[2]) + 1}.0-${n[1]}.${n[2]}`;
}

/** The changes not committed, as git prints them; "" when the tree is clean. Files git ignores do not count. */
export const changes = (root) => git(root, "status", "--porcelain");

/** The tree's files as they are now: those git keeps and those it does not ignore. path -> SHA-256. */
export function treeHashes(root) {
  const list = git(root, "ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0").filter(Boolean);
  const out = {};
  for (const f of [...new Set(list)].sort()) { const p = path.join(root, f); if (existsSync(p) && statSync(p).isFile()) out[f] = sha(readFileSync(p)); }
  return out;
}

/** Every file under dir: path -> SHA-256. */
export function folderHashes(dir) {
  const out = {};
  for (const f of listFiles(dir)) out[f] = sha(readFileSync(path.join(dir, f)));
  return out;
}

/** What differs between two path -> hash maps: { changed, missing, added }, each a sorted list of paths. */
export function compare(was, now) {
  const changed = [], missing = [], added = [];
  for (const [f, h] of Object.entries(was)) if (!(f in now)) missing.push(f); else if (now[f] !== h) changed.push(f);
  for (const f of Object.keys(now)) if (!(f in was)) added.push(f);
  return { changed: changed.sort(), missing: missing.sort(), added: added.sort() };
}
const moved = (d) => d.changed.length + d.missing.length + d.added.length;
const some = (list) => list.slice(0, 8).join(", ") + (list.length > 8 ? `, and ${list.length - 8} more` : "");
/** A difference in plain words. */
export function sayDiff(d) {
  return [[d.changed, "changed"], [d.missing, "gone"], [d.added, "new"]].filter(([l]) => l.length).map(([l, w]) => `${l.length} ${l.length === 1 ? "file" : "files"} ${w} (${some(l)})`).join("; ");
}

/** A zip of dir's files at file, each under top/: deflated, or stored when that is smaller. date: the time each entry carries. */
export function writeZip(dir, file, top, date = new Date()) {
  const files = listFiles(dir), fd = openSync(file, "wx"), central = [];
  if (files.length >= 0xffff) throw new Error("too many files for a zip without zip64");
  const time = ((date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | (date.getUTCSeconds() >> 1)) & 0xffff;
  const day = (((date.getUTCFullYear() - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate()) & 0xffff;
  let at = 0;
  const put = (b) => { writeSync(fd, b); at += b.length; };
  try {
    for (const f of files) {
      const raw = readFileSync(path.join(dir, f)), packed = deflateRawSync(raw), deflate = packed.length < raw.length, body = deflate ? packed : raw;
      const name = Buffer.from(`${top}/${f}`, "utf8"), crc = crc32(raw);
      if (at + body.length + 30 + name.length > 0xfffffffe) throw new Error("the zip would pass 4 GB, which needs zip64");
      const head = Buffer.alloc(30);
      head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x0800, 6); head.writeUInt16LE(deflate ? 8 : 0, 8);
      head.writeUInt16LE(time, 10); head.writeUInt16LE(day, 12); head.writeUInt32LE(crc, 14); head.writeUInt32LE(body.length, 18);
      head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(name.length, 26); head.writeUInt16LE(0, 28);
      const local = at;
      put(head); put(name); put(body);
      const c = Buffer.alloc(46);
      c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(deflate ? 8 : 0, 10);
      c.writeUInt16LE(time, 12); c.writeUInt16LE(day, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24);
      c.writeUInt16LE(name.length, 28); c.writeUInt32LE(local, 42);
      central.push(Buffer.concat([c, name]));
    }
    const start = at, dirBytes = Buffer.concat(central), end = Buffer.alloc(22);
    put(dirBytes);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
    end.writeUInt32LE(dirBytes.length, 12); end.writeUInt32LE(start, 16);
    put(end);
  } finally { closeSync(fd); }
  return { file, files: files.length, bytes: at };
}

/** The stamp the player reads after the version. */
export const stampOf = (name, date) => `${name}, frozen ${date}`;

/** Stamp a desktop build at dir (made by desktop/tools/build.mjs) with the beta's version: its own copy only. */
export function stampDesktop(root, dir, { version, stamp, name, commit }) {
  const app = path.join(dir, "resources", "app"), config = path.join(app, "site", "config.js");
  writeFileSync(config, patchConfig(readFileSync(config, "utf8"), { version }));
  stampFiles(app, stamp, ["site/footer.js", "desktop/menu.js"]);
  rebuildPlay(root, app); // the game pages carry the version inside them, so they are built again from the stamped copy
  const note = path.join(dir, "BUILD.txt"), text = readFileSync(note, "utf8");
  if (!/^Game version: .*$/m.test(text)) throw new Error("BUILD.txt: no Game version line");
  writeFileSync(note, text.replace(/^Game version: .*$/m, () => `Game version: ${version} (${stamp})\r\nFrozen: ${name}, from commit ${commit}. Check it with node tools/freeze.mjs --verify <the frozen folder>.`));
}

/**
 * Freeze: root must be clean. Answers the FROZEN.json record. build(out) makes the desktop build in out (by default
 * desktop/tools/build.mjs); tests give a small one.
 */
export function freeze({ root = ROOT, name, out, version, electron, now = new Date(), build } = {}) {
  if (!isName(name)) throw new Error(`"${name}" is not a beta's name (beta-1, beta-2, rc-1)`);
  const dirty = changes(root);
  if (dirty) throw new Error(`the tree has changes not committed, so it is not frozen. Commit or put them away first:\n${dirty}`);
  const base = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
  version ??= betaVersion(base, name);
  const date = now.toISOString().slice(0, 10), stamp = stampOf(name, date), commit = git(root, "rev-parse", "HEAD");
  out = path.resolve(out ?? path.join(root, "..", "capo-frozen", name));
  freshFolder(root, out);
  try { return make({ root, name, out, version, electron, now, build, base, date, stamp, commit }); } catch (e) {
    rmSync(out, { recursive: true, force: true, maxRetries: 5 }); // half a freeze is no freeze: the new folder goes
    throw e;
  }
}

function make({ root, name, out, version, electron, now, build, base, date, stamp, commit }) {
  const record = { name, version, stamp, date, frozen: now.toISOString(), commit, tree: git(root, "rev-parse", "HEAD^{tree}"), base: { version: base } };

  // (a) the desktop build, stamped in its own copy
  const desk = path.join(out, "desktop", APP);
  if (build) build(desk);
  else {
    const r = spawnSync(process.execPath, [path.join(root, "desktop", "tools", "build.mjs"), "--out", desk, ...(electron ? ["--electron", electron] : [])], { cwd: root, encoding: "utf8" });
    if (r.status !== 0) throw new Error(`the desktop build failed: ${(r.stderr || r.stdout).trim()}`);
  }
  stampDesktop(root, desk, { version, stamp, name, commit });
  // (b) the website, trimmed, stamped
  stageWebsite(root, path.join(out, "website"), { trim: true, version, stamp });
  // (d) the zip for testers
  const zipName = `${APP} ${name}.zip`, zip = writeZip(desk, path.join(out, zipName), APP, now);
  // (c) the record
  if (changes(root)) throw new Error("the tree changed while it was being frozen; start again");
  Object.assign(record, {
    desktop: { folder: `desktop/${APP}`, files: folderHashes(desk) },
    website: { folder: "website", trim: true, files: folderHashes(path.join(out, "website")) },
    zip: { file: zipName, bytes: zip.bytes, sha256: sha(readFileSync(zip.file)) },
    source: treeHashes(root),
  });
  writeFileSync(path.join(out, "FROZEN.json"), JSON.stringify(record, null, 2) + "\n");
  return { out, record };
}

/** Hash a frozen folder and the tree at root again. Answers { ok, lines }: ok when nothing moved; lines say what was found. */
export function verify(folder, root = ROOT) {
  const file = path.join(folder, "FROZEN.json");
  if (!existsSync(file)) return { ok: false, lines: [`${folder} has no FROZEN.json, so it is not a frozen beta.`] };
  const r = JSON.parse(readFileSync(file, "utf8")), lines = [`${r.name}: version ${r.version}, frozen ${r.frozen} from commit ${r.commit.slice(0, 12)}.`];
  let ok = true;
  // the frozen folder
  for (const part of ["desktop", "website"]) {
    const dir = path.join(folder, r[part].folder), d = existsSync(dir) ? compare(r[part].files, folderHashes(dir)) : { changed: [], missing: Object.keys(r[part].files), added: [] };
    if (moved(d)) { ok = false; lines.push(`The frozen ${part} MOVED: ${sayDiff(d)}.`); }
    else lines.push(`The frozen ${part}: nothing moved (${Object.keys(r[part].files).length} files).`);
  }
  const zip = path.join(folder, r.zip.file);
  if (!existsSync(zip)) { ok = false; lines.push(`The zip for testers is GONE: ${r.zip.file}.`); }
  else if (sha(readFileSync(zip)) !== r.zip.sha256) { ok = false; lines.push(`The zip for testers MOVED: ${r.zip.file} is not the one frozen.`); }
  else lines.push(`The zip for testers: nothing moved.`);
  // the tree
  const head = git(root, "rev-parse", "HEAD"), d = compare(r.source, treeHashes(root));
  if (head !== r.commit) {
    let after = "";
    try { const n = Number(git(root, "rev-list", "--count", `${r.commit}..HEAD`)); after = ` (${n} ${n === 1 ? "commit" : "commits"} after it)`; } catch { after = " (not after it)"; }
    lines.push(`The tree is at commit ${head.slice(0, 12)}, not the frozen ${r.commit.slice(0, 12)}${after}.`);
  }
  if (moved(d)) { ok = false; lines.push(`The tree MOVED since the freeze: ${sayDiff(d)}.`); }
  else lines.push(`The tree: nothing moved (${Object.keys(r.source).length} files match the freeze).`);
  lines.push(ok ? "Nothing moved." : "Something moved. The review is not looking at what was frozen.");
  return { ok, lines };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : undefined; };
  try {
    const check = arg("--verify");
    if (check) {
      const r = verify(path.resolve(check));
      for (const l of r.lines) console.log(l);
      process.exit(r.ok ? 0 : 1);
    }
    const name = arg("--name");
    if (!name) { console.log("node tools/freeze.mjs --name beta-1 [--out folder] [--version x.y.z-beta.n] [--electron folder]\nnode tools/freeze.mjs --verify <folder>"); process.exit(2); }
    const electron = arg("--electron");
    const { out, record } = freeze({ name, out: arg("--out"), version: arg("--version"), electron: electron && path.resolve(electron) });
    console.log(`Frozen ${record.name} (${record.version}, "${record.stamp}") from commit ${record.commit.slice(0, 12)} in ${out}:`);
    console.log(`  ${record.desktop.folder}: ${Object.keys(record.desktop.files).length} files`);
    console.log(`  website: ${Object.keys(record.website.files).length} files, the trim on`);
    console.log(`  ${record.zip.file}: ${(record.zip.bytes / 1024 / 1024).toFixed(1)} MB, for testers`);
    console.log(`  FROZEN.json: SHA-256 of every file above and of the ${Object.keys(record.source).length} files of the tree.`);
    console.log(`Check it at any time: node tools/freeze.mjs --verify "${out}"`);
  } catch (e) {
    console.log(`Not frozen: ${e.message}`);
    process.exit(1);
  }
}
