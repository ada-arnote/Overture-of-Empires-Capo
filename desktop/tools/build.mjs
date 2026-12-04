// SPDX-License-Identifier: AGPL-3.0-or-later
// A private Windows build of the desktop app, made by copying: Electron's own files, renamed, with the app beside
// them in resources/app. No download, no packager, no signing (ruling 159).
// node desktop/tools/build.mjs [--out folder] [--electron folder]
// node desktop/tools/build.mjs --update-pack <out> --version <a.b.c> [--min-shell <a.b.c>]
//   For tests only: an update (the game folders and the bridge script, never the shell) signed with a throwaway key.
// node desktop/tools/build.mjs --pack <folder> --id <id> --out <out> [--version <a.b.c>]
//   For tests only: an asset pack (packs.js) of the folder's files, as channel pack-<id> in <out>/channel, signed with
//   a throwaway key written to <out>/key.pem. No real pack is made this way.
// The out folder defaults to desktop/build/Overture of Empires (out of dist/, which the website pack keeps to itself); Electron's files to desktop/node_modules/electron/dist.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BRIDGE_SCRIPT } from "../game.js";
import { CHUNK } from "../depot/verify.js";
import { buildManifest, makeHead, makeKeys, signHead } from "../depot/tools/sign.mjs";
import { checkPackManifest, isPackId, packChannel } from "../packs.js";

export const NAME = "Overture of Empires";

/** The folders main.js may serve, read from its SHIPPED line, so the build and the shell agree. */
export function shippedOf(mainSource) {
  const m = mainSource.match(/const SHIPPED = new Set\(\[([^\]]*)\]\)/);
  if (!m) throw new Error("main.js: no SHIPPED line");
  return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
}

/** The relative modules a file imports: static imports, re-exports and import("...") with a plain string. */
export function importsOf(source) {
  const out = new Set();
  for (const m of source.matchAll(/(?:^|[\s;])(?:import|export)\s[^"'`;]*?from\s*["']([^"']+)["']|(?:^|[\s;])import\s*["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/gm)) {
    const spec = m[1] || m[2] || m[3];
    if (spec.startsWith("./") || spec.startsWith("../")) out.add(spec);
  }
  return [...out];
}

/** Which repository files go into resources/app. files: repository paths with "/"; shipped: the served folders;
 *  needed: the paths the shell's own imports reach. Never tests, tools, docs or dotfiles, unless an import needs one. */
export function choose(files, { shipped, needed = [] }) {
  const want = new Set(needed), served = new Set(shipped);
  return files.filter((f) => {
    const parts = f.split("/");
    if (parts.some((p) => p.startsWith(".") || p === "")) return false;
    if (want.has(f)) return true;
    if (served.has(parts[0]) && parts.length > 1) return true;
    if (parts[0] !== "desktop") return false;
    if (parts.length === 2) return /\.(js|cjs)$/.test(parts[1]); // the shell itself; package.json is written fresh
    return parts.length === 3 && parts[1] === "depot" && parts[2].endsWith(".js");
  }).sort();
}

/** Every repository file the shell's code imports, from main.js down: the paths outside the served folders matter. */
export function closure(root, start) {
  const seen = new Set(), todo = [start];
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    const text = readFileSync(path.join(root, f), "utf8");
    for (const spec of importsOf(text)) todo.push(path.posix.normalize(path.posix.join(path.posix.dirname(f), spec)));
  }
  return [...seen].sort();
}

function size(dir) {
  let n = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) n += e.isDirectory() ? size(path.join(dir, e.name)) : statSync(path.join(dir, e.name)).size;
  return n;
}

const git = (root, ...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();

function build({ root, out, electron }) {
  if (!existsSync(path.join(electron, "electron.exe"))) throw new Error(`no electron.exe in ${electron}`);
  if (existsSync(out) && !existsSync(path.join(out, "BUILD.txt"))) throw new Error(`${out} was not made by this tool; move it away first`);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(path.dirname(out), { recursive: true });

  // 1. Electron, renamed. Its default app would open instead of ours if left.
  cpSync(electron, out, { recursive: true });
  cpSync(path.join(out, "electron.exe"), path.join(out, `${NAME}.exe`));
  rmSync(path.join(out, "electron.exe"));
  rmSync(path.join(out, "resources", "default_app.asar"), { force: true });
  cpSync(path.join(out, "LICENSE"), path.join(out, "LICENSE.electron.txt")); // ours takes the plain name below
  rmSync(path.join(out, "LICENSE"));

  // 2. The app: the repository's layout, so main.js's ROOT (the folder above desktop/) is resources/app.
  const app = path.join(out, "resources", "app");
  const shipped = shippedOf(readFileSync(path.join(root, "desktop", "main.js"), "utf8"));
  const needed = closure(root, "desktop/main.js");
  const files = choose(git(root, "ls-files", "-z").split("\0").filter(Boolean), { shipped, needed }).filter((f) => existsSync(path.join(root, f)));
  for (const f of files) {
    mkdirSync(path.dirname(path.join(app, f)), { recursive: true });
    cpSync(path.join(root, f), path.join(app, f));
  }
  const shell = JSON.parse(readFileSync(path.join(root, "desktop", "package.json"), "utf8"));
  const pkg = { name: shell.name, version: shell.version, description: shell.description, author: shell.author, license: shell.license, main: "desktop/main.js", type: "module" };
  writeFileSync(path.join(app, "package.json"), JSON.stringify(pkg, null, 2) + "\n");

  // 3. The notices, and a note on what this is.
  for (const f of ["LICENSE", "NOTICES.md", "CREDITS.csv"]) cpSync(path.join(root, f), path.join(out, f));
  const game = readFileSync(path.join(root, "site", "config.js"), "utf8").match(/VERSION = "([^"]+)"/)?.[1] || "?";
  const source = readFileSync(path.join(root, "site", "config.js"), "utf8").match(/SOURCE_URL = "([^"]+)"/)?.[1] || "";
  const commit = git(root, "rev-parse", "HEAD"), dirty = git(root, "status", "--porcelain", "--untracked-files=no") !== "";
  const electronVersion = existsSync(path.join(electron, "version")) ? readFileSync(path.join(electron, "version"), "utf8").trim() : "?";
  const tools = needed.filter((f) => !shipped.includes(f.split("/")[0]) && !f.startsWith("desktop/"));
  writeFileSync(path.join(out, "BUILD.txt"), [
    `${NAME}: a private Windows build of the desktop app.`,
    "",
    `Game version: ${game}`,
    `Shell version: ${shell.version}`,
    `Electron: ${electronVersion}`,
    `Git commit: ${commit}${dirty ? " (with changes not yet committed)" : ""}`,
    `Built: ${new Date().toISOString()}`,
    "",
    "What is inside:",
    `- ${NAME}.exe and Electron's own files (their licences: LICENSE.electron.txt and LICENSES.chromium.html).`,
    `- resources/app: the shell (desktop/), the game folders it serves (${shipped.join(", ")}) and ${tools.join(", ") || "nothing else"}, which the shell needs for the AI app bridge. ${files.length} files.`,
    "- LICENSE, NOTICES.md and CREDITS.csv.",
    "",
    "Start it with " + NAME + ".exe. Saves, keys and settings are kept in the app's data folder, not here.",
    "Windows will warn on first start because the app is not signed with a paid certificate (ruling 159); choose More info, then Run anyway.",
    "",
    "Licence: this program is free software under the GNU Affero General Public License, version 3 or later (LICENSE).",
    "It comes with no warranty. If you run a changed copy for others, you must offer them its source.",
    `Source code: ${source}`,
    "",
  ].join("\r\n"));
  return { out, files: files.length, bytes: size(out) };
}

/** What an update carries, as repository paths: the served folders' files and the bridge script. Never the shell. */
export function carried(files, shipped) {
  const served = new Set(shipped);
  return files.filter((f) => {
    const parts = f.split("/");
    if (parts.some((p) => p.startsWith(".") || p === "")) return false;
    return f === BRIDGE_SCRIPT || (served.has(parts[0]) && parts.length > 1);
  }).sort();
}

/** Copy what an update carries from the repository into dir (a version folder). Answers the paths copied. */
export function packFiles(root, dir) {
  if (existsSync(dir)) throw new Error(`${dir} is there already; move it away first`);
  const shipped = shippedOf(readFileSync(path.join(root, "desktop", "main.js"), "utf8"));
  const files = carried(git(root, "ls-files", "-z").split("\0").filter(Boolean), shipped).filter((f) => existsSync(path.join(root, f)));
  for (const f of files) {
    mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    cpSync(path.join(root, f), path.join(dir, f));
  }
  return files;
}

/**
 * Sign a version folder as a channel, for tests: out/channel holds head.json, head.json.sig, manifest.json and
 * chunks/<sha256>. key: { pem } or left out, and a throwaway pair is made in out (key.pem, key.pub).
 * Answers { channel, pub, version }.
 */
export async function signPack(dir, out, { version, minShell, channel = "stable", key, days } = {}) {
  const channelDir = path.join(out, "channel");
  await mkdir(path.join(channelDir, "chunks"), { recursive: true });
  let pem = key?.pem, pub = key?.pub;
  if (!pem) {
    pub = await makeKeys(path.join(out, "key.pem"));
    pem = await readFile(path.join(out, "key.pem"), "utf8");
    await writeFile(path.join(out, "key.pub"), `${pub}\n`);
  }
  const manifestBytes = await buildManifest(dir, version);
  const headBytes = makeHead(manifestBytes, { channel, minShell, days });
  await writeFile(path.join(channelDir, "manifest.json"), manifestBytes);
  await writeFile(path.join(channelDir, "head.json"), headBytes);
  await writeFile(path.join(channelDir, "head.json.sig"), signHead(headBytes, pem));
  for (const e of JSON.parse(manifestBytes).files) {
    const bytes = await readFile(path.join(dir, ...e.path.split("/")));
    e.chunks.forEach((c, i) => writeFileSync(path.join(channelDir, "chunks", c), bytes.subarray(i * CHUNK, (i + 1) * CHUNK)));
  }
  return { channel: channelDir, pub, version };
}

/**
 * Sign a folder as an asset pack, for tests: out/channel is the pack's channel (pack-<id>). The folder must hold only
 * what a pack may (packs.js). key: { pem, pub } or left out, and a throwaway pair is made in out. Answers signPack's.
 */
export async function signAssetPack(dir, out, { id, version = "1.0.0", minShell = "0.0.1", key, days } = {}) {
  if (!isPackId(id)) throw new Error(`${id} is not a pack id`);
  const p = checkPackManifest(JSON.parse(await buildManifest(dir, version)));
  if (!p.ok) throw new Error(p.why);
  return signPack(dir, out, { version, minShell, channel: packChannel(id), key, days });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  const arg = (name, d) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] ? path.resolve(process.argv[i + 1]) : d; };
  const word = (name, d) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
  const assets = arg("--pack", null);
  if (assets) {
    const id = word("--id", null), out = arg("--out", null);
    if (!id || !out) throw new Error("--pack needs --id <id> and --out <folder>");
    const r = await signAssetPack(assets, out, { id, version: word("--version", "1.0.0") });
    console.log(`Packed ${assets} as pack ${id} version ${r.version}: a channel in ${r.channel}, signed by the throwaway key ${r.pub}. For tests only.`);
    process.exit(0);
  }
  const pack = arg("--update-pack", null);
  if (pack) {
    const shellVersion = JSON.parse(readFileSync(path.join(root, "desktop", "package.json"), "utf8")).version;
    const version = word("--version", null);
    if (!version) throw new Error("--update-pack needs --version <a.b.c>");
    const files = packFiles(root, path.join(pack, "game"));
    const r = await signPack(path.join(pack, "game"), pack, { version, minShell: word("--min-shell", shellVersion) });
    console.log(`Packed version ${version}: ${files.length} files in ${path.join(pack, "game")}, a channel in ${r.channel}, signed by the throwaway key ${r.pub}. For tests only.`);
    process.exit(0);
  }
  const out = arg("--out", path.join(root, "desktop", "build", NAME));
  const electron = arg("--electron", path.join(root, "desktop", "node_modules", "electron", "dist"));
  const r = build({ root, out, electron });
  console.log(`Built ${r.out}: ${r.files} app files, ${(r.bytes / 1024 / 1024).toFixed(1)} MB in all. Nothing was uploaded.`);
}
