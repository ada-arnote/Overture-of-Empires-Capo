// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules manifest: for each game, its rules version and the SHA-256 of every file its rules read (rules.js and
// everything it imports under src/, followed statically), and the same for every file in src/core. Two copies that
// print the same manifest run the same rules byte for byte: the shared line that crossplay needs.
// Each game also gets one rules hash, over its version and its files plus the engine that plays them (src/core/match.js and what
// it reads): two copies with the same hash play that game alike, whatever else differs. The line and these hashes are written,
// at build time, into src/core/line.gen.js, which the running copy reads (src/core/line.js); that file is left out of every hash.
// node tools/manifest.mjs                  print it
// node tools/manifest.mjs --gen            write src/core/line.gen.js (npm run check stops while it is not current)
// node tools/manifest.mjs --out file       write it to a file
// node tools/manifest.mjs --check file     exit 1, naming each file, when this tree differs from a saved manifest
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const FORMAT = 1;
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// import ... from "x", export ... from "x", import "x". Dynamic import() is not followed: rules code has none.
export const GEN = "src/core/line.gen.js";
const IMPORT = /^\s*(?:(?:import|export)\s+[\w$*\s{},]*?\s*from\s*|import\s*)["']([^"']+)["']/gm;
const sha = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
const rel = (root, file) => path.relative(root, file).split(path.sep).join("/");
const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

/** Every file a module reads, itself included, as paths from the root. Stops on anything outside src/. */
export function graph(root, start) {
  const seen = new Set(), todo = [path.resolve(root, start)], src = path.join(path.resolve(root), "src") + path.sep;
  while (todo.length) {
    const file = todo.pop();
    if (seen.has(file) || rel(root, file) === GEN) continue; // the generated line: made from these hashes, so never in them
    if (!file.startsWith(src) || !existsSync(file)) throw new Error(`${rel(root, file)}: not a file under src/`);
    seen.add(file);
    for (const [, spec] of readFileSync(file, "utf8").matchAll(IMPORT)) {
      if (!spec.startsWith(".")) throw new Error(`${rel(root, file)}: imports "${spec}", which is not a file here`);
      todo.push(path.resolve(path.dirname(file), spec));
    }
  }
  return [...seen].map((f) => rel(root, f)).sort();
}

/** The manifest of a tree, as a plain object with its keys in a fixed order. */
export async function manifest(root = ROOT) {
  const hashes = (list) => sorted(Object.fromEntries(list.map((f) => [f, sha(path.join(root, f))])));
  const games = {};
  for (const id of readdirSync(path.join(root, "src/games"), { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(path.join(root, "src/games", e.name, "rules.js"))).map((e) => e.name).sort()) {
    const file = `src/games/${id}/rules.js`, game = (await import(pathToFileURL(path.join(root, file)).href))[id];
    if (game?.id !== id || typeof game.version !== "string") throw new Error(`${file}: exports no game called ${id}`);
    const files = hashes([...new Set([...graph(root, file), ...graph(root, "src/core/match.js")])]);
    games[id] = { version: game.version, rules: createHash("sha256").update(JSON.stringify({ version: game.version, files })).digest("hex"), files };
  }
  const core = hashes(readdirSync(path.join(root, "src/core")).filter((f) => f.endsWith(".js") && `src/core/${f}` !== GEN).map((f) => `src/core/${f}`));
  const body = { core, games };
  return { format: FORMAT, line: createHash("sha256").update(JSON.stringify(body)).digest("hex"), ...body };
}

/** What differs between a saved manifest and another: one line per change, empty when they are the same. */
export function compare(saved, now) {
  const out = new Set(), files = (a = {}, b = {}) => {
    for (const f of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
      if (!(f in b)) out.add(`${f}: removed`);
      else if (!(f in a)) out.add(`${f}: added`);
      else if (a[f] !== b[f]) out.add(`${f}: changed`);
    }
  };
  if (saved.format !== now.format) out.add(`manifest format ${saved.format} -> ${now.format}`);
  files(saved.core, now.core);
  for (const id of [...new Set([...Object.keys(saved.games || {}), ...Object.keys(now.games)])].sort()) {
    const a = saved.games?.[id], b = now.games[id];
    if (!a || !b) { out.add(`${id}: game ${a ? "removed" : "added"}`); continue; }
    if (a.version !== b.version) out.add(`${id}: rules version ${a.version} -> ${b.version}`);
    files(a.files, b.files);
  }
  return [...out];
}

/** The text of src/core/line.gen.js for a manifest: the line, and each game's version and rules hash. */
export function lineModule(m) {
  const rules = Object.entries(m.games).map(([id, g]) => `  ${id}: { version: ${JSON.stringify(g.version)}, hash: "${g.rules}" },`);
  return ["// SPDX-License-Identifier: AGPL-3.0-or-later", "// Made by node tools/manifest.mjs --gen. Do not edit: npm run check stops while it is not current.", `export const LINE = "${m.line}";`, "export const RULES = {", ...rules, "};", ""].join("\n");
}
/** Whether a tree's src/core/line.gen.js is current: empty when it is, else one line saying what to do. */
export async function lineStale(root = ROOT) {
  const file = path.join(root, GEN), want = lineModule(await manifest(root));
  if (!existsSync(file)) return [`${GEN} is missing. Run node tools/manifest.mjs --gen.`];
  return readFileSync(file, "utf8").replace(/\r/g, "") === want ? [] : [`${GEN} is not current: a rules file changed. Run node tools/manifest.mjs --gen.`];
}
export async function writeLine(root = ROOT) {
  const m = await manifest(root);
  writeFileSync(path.join(root, GEN), lineModule(m));
  return m;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  if (process.argv.includes("--gen")) { const m = await writeLine(); console.log(`Wrote ${GEN}: line ${m.line.slice(0, 16)}.`); process.exit(0); }
  const now = await manifest(), text = JSON.stringify(now, null, 2) + "\n";
  if (arg("--check")) {
    const diff = compare(JSON.parse(readFileSync(arg("--check"), "utf8")), now);
    for (const d of diff) console.log(d);
    console.log(diff.length ? `Differs from ${arg("--check")}: ${diff.length} change(s).` : `Same as ${arg("--check")}: line ${now.line.slice(0, 16)}.`);
    process.exitCode = diff.length ? 1 : 0;
  } else if (arg("--out")) {
    writeFileSync(arg("--out"), text);
    console.log(`Wrote ${arg("--out")}: line ${now.line.slice(0, 16)}.`);
  } else process.stdout.write(text);
}
