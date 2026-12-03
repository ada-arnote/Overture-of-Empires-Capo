// SPDX-License-Identifier: AGPL-3.0-or-later
// A private Windows build of the desktop app, made by copying: Electron's own files, renamed, with the app beside
// them in resources/app. No download, no packager, no signing (ruling 159).
// node desktop/tools/build.mjs [--out folder] [--electron folder]
// The out folder defaults to desktop/build/Overture of Empires (out of dist/, which the website pack keeps to itself); Electron's files to desktop/node_modules/electron/dist.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  const arg = (name, d) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] ? path.resolve(process.argv[i + 1]) : d; };
  const out = arg("--out", path.join(root, "desktop", "build", NAME));
  const electron = arg("--electron", path.join(root, "desktop", "node_modules", "electron", "dist"));
  const r = build({ root, out, electron });
  console.log(`Built ${r.out}: ${r.files} app files, ${(r.bytes / 1024 / 1024).toFixed(1)} MB in all. Nothing was uploaded.`);
}
