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
// node tools/manifest.mjs --freeze <ref>  put each game's rules from that commit on the rules shelf (src/shelf), where its version differs
//
// The rules shelf (src/shelf): a frozen copy of each older rules version, so an old save or link plays on under its own rules
// and a shared table can run the newest version both sides hold. Each frozen file is the commit's bytes with one line added
// at the top and its import paths changed: every file under src/games it reads is frozen beside it, and only src/core, the
// engine, stays shared. The ref given is turned into its commit id first, so a branch that moves on later changes nothing.
// src/shelf/frozen.json keeps each file's source ("<commit>:<path>") and hash; npm run check stops when one differs
// (shelfStale). Each game's bot (and its search, where it has one) from the same commit is frozen the same way beside its
// rules, and the shelf index hands it to the page as game.frozen.bot (shelfIndex).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const FORMAT = 1;
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// import ... from "x", export ... from "x", import "x". Dynamic import() is not followed: rules code has none.
export const GEN = "src/core/line.gen.js", FROZEN = "src/shelf/frozen.json";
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

/** The versions on a tree's rules shelf: { id: [version, ...] }, newest first, from its folders src/shelf/<id>/v<N>/rules.js. */
export function shelfOf(root = ROOT) {
  const dir = path.join(root, "src/shelf"), out = {};
  if (!existsSync(dir)) return out;
  for (const id of readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort()) {
    const vs = readdirSync(path.join(dir, id)).filter((v) => /^v\d{1,9}$/.test(v) && existsSync(path.join(dir, id, v, "rules.js"))).map((v) => v.slice(1)).sort((a, b) => b - a);
    if (vs.length) out[id] = vs;
  }
  return out;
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
  const shelf = {};
  for (const [id, versions] of Object.entries(shelfOf(root))) {
    for (const v of versions) {
      const file = `src/shelf/${id}/v${v}/rules.js`, game = (await import(pathToFileURL(path.join(root, file)).href))[id];
      if (game?.id !== id || game.version !== v) throw new Error(`${file}: exports no game called ${id} in version ${v}`);
      const files = hashes([...new Set([...graph(root, file), ...graph(root, "src/core/match.js")])]);
      (shelf[id] ??= {})[v] = { rules: createHash("sha256").update(JSON.stringify({ version: v, files })).digest("hex"), files };
    }
  }
  const core = hashes(readdirSync(path.join(root, "src/core")).filter((f) => f.endsWith(".js") && `src/core/${f}` !== GEN).map((f) => `src/core/${f}`));
  const body = { core, games, ...(Object.keys(shelf).length ? { shelf } : {}) };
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
  for (const id of [...new Set([...Object.keys(saved.shelf || {}), ...Object.keys(now.shelf || {})])].sort()) {
    for (const v of [...new Set([...Object.keys(saved.shelf?.[id] || {}), ...Object.keys(now.shelf?.[id] || {})])]) {
      const a = saved.shelf?.[id]?.[v], b = now.shelf?.[id]?.[v];
      if (!a || !b) out.add(`${id} ${v}: shelf version ${a ? "removed" : "added"}`);
      else files(a.files, b.files);
    }
  }
  return [...out];
}

/** The text of src/core/line.gen.js for a manifest: the line, each game's version and rules hash, and each shelf version's, newest first. */
export function lineModule(m) {
  const rules = Object.entries(m.games).map(([id, g]) => `  ${id}: { version: ${JSON.stringify(g.version)}, hash: "${g.rules}" },`);
  const shelf = Object.entries(m.shelf || {}).map(([id, vs]) => `  ${id}: [${Object.keys(vs).sort((a, b) => b - a).map((v) => `{ version: ${JSON.stringify(v)}, hash: "${vs[v].rules}" }`).join(", ")}],`);
  return ["// SPDX-License-Identifier: AGPL-3.0-or-later", "// Made by node tools/manifest.mjs --gen. Do not edit: npm run check stops while it is not current.", `export const LINE = "${m.line}";`, "export const RULES = {", ...rules, "};", "export const SHELF = {", ...shelf, "};", ""].join("\n");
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

const posix = path.posix, sha8 = (bytes) => createHash("sha256").update(bytes).digest("hex");
/** The line a frozen file starts with, after its licence mark. */
export const frozenMark = (id, version, tag, from) => `// Frozen copy of ${id} rules version ${version} from ${tag} (${from}), changed only in its import paths. Do not edit: npm run check stops when it differs.`;
/** A file's imports rewritten: to(spec) gives the new spec for each, or the same one. */
export const rewrite = (text, to) => text.replace(IMPORT, (all, spec) => { const n = to(spec), i = all.lastIndexOf(spec); return all.slice(0, i) + n + all.slice(i + spec.length); });

/**
 * Put on the rules shelf each game's rules as a commit had them, where that version is not today's. The ref is turned into
 * its commit id first (a branch name moves; a commit does not). Writes src/shelf/<id>/v<N>/... (a frozen copy of the rules,
 * the bot and the search, and of every file under src/games they read, directly or not), src/shelf/<id>/index.js (which
 * shelves every version there) and each copy's source and hash in src/shelf/frozen.json. src/core is never frozen: the
 * engine plays every version, and a core file the rules read must be the commit's still.
 */
export async function freeze(root, ref) {
  const tag = execFileSync("git", ["rev-parse", "--short", `${ref}^{commit}`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  const at = (p) => { try { return execFileSync("git", ["show", `${tag}:${p}`], { cwd: root, stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 26 }); } catch { return null; } };
  const now = (p) => (existsSync(path.join(root, p)) ? readFileSync(path.join(root, p)) : null);
  const coreSame = (p) => { const old = at(p), cur = now(p); return !!old && !!cur && old.equals(cur); }; // a core file the rules read, unchanged since
  const done = [];
  const kept = existsSync(path.join(root, FROZEN)) ? JSON.parse(readFileSync(path.join(root, FROZEN), "utf8")) : {};
  const ids = execFileSync("git", ["ls-tree", "--name-only", `${tag}:src/games`], { cwd: root, encoding: "utf8" }).split("\n").filter((d) => d && at(`src/games/${d}/rules.js`));
  for (const id of ids) {
    const rules = `src/games/${id}/rules.js`, text = at(rules).toString("utf8"), v = text.match(/\bversion:\s*"(\d{1,9})"/)?.[1] ?? text.match(/\bVERSION\s*=\s*"(\d{1,9})"/)?.[1];
    if (!v || !now(rules)) continue;
    const today = (await import(pathToFileURL(path.join(root, rules)).href))[id];
    if (today?.version === v) continue;
    const base = `src/shelf/${id}/v${v}`, place = (p) => (p.startsWith(`src/games/${id}/`) ? `${base}/${p.slice(`src/games/${id}/`.length)}` : `${base}/src/${p.slice(4)}`);
    // the bot (and its search) beside the rules, from the same commit, so an old game against bots is played by the bot made
    // for its rules (after the rules, and outside their hash: a bot may read today's src/core, the engine that plays every version)
    const seen = new Set(), todo = [], starts = [[rules, true], ...["bot.js", "search.js"].map((f) => `src/games/${id}/${f}`).filter(at).map((p) => [p, false])];
    for (const [start, strict] of starts) for (todo.push(start); todo.length; ) {
      const p = todo.pop();
      if (seen.has(p)) continue;
      seen.add(p);
      const out = place(p), body = rewrite(at(p).toString("utf8"), (spec) => {
        const t = posix.normalize(posix.join(posix.dirname(p), spec));
        if (!t.startsWith("src/")) throw new Error(`${p} reads ${t}, which is outside src/`);
        if (strict && t.startsWith("src/core/") && !coreSame(t)) throw new Error(`${p} reads ${t}, which changed since ${tag}: freeze it by hand`);
        const dest = t.startsWith("src/core/") ? t : (todo.push(t), place(t)), r = posix.relative(posix.dirname(out), dest);
        return r.startsWith(".") ? r : `./${r}`;
      });
      const lines = body.split("\n"), marked = [lines[0], frozenMark(id, v, tag, p), ...lines.slice(1)].join("\n"), key = out.slice("src/shelf/".length);
      if (kept[key] && existsSync(path.join(root, out))) continue; // frozen already: a frozen file is never written again
      mkdirSync(path.join(root, posix.dirname(out)), { recursive: true });
      writeFileSync(path.join(root, out), marked);
      kept[key] = { from: `${tag}:${p}`, sha256: sha8(marked) };
      done.push(out);
    }
    await shelfIndex(root, id);
  }
  writeFileSync(path.join(root, FROZEN), JSON.stringify(Object.fromEntries(Object.entries(kept).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1) + "\n");
  return done;
}

/**
 * Write src/shelf/<id>/index.js: it shelves every version there, and gives each the other modules frozen beside its rules
 * (its bot; inch's live engine) as game.frozen, { bot: { choose, thinking, ... }, live: { ... } }, which the game's page reads
 * for a game at that version (site/table.js, site/inchlive.js). Not enumerable, so the game object reads as before.
 */
export async function shelfIndex(root, id) {
  const vs = shelfOf(root)[id], name = (x) => `v${x}`, imports = [], dress = [];
  for (const x of vs) {
    const dir = path.join(root, `src/shelf/${id}/${name(x)}`), parts = [];
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".js") && f !== "rules.js").sort()) {
      const part = f.slice(0, -3), names = Object.keys(await import(pathToFileURL(path.join(dir, f)).href)).sort();
      if (!/^[a-z]\w*$/i.test(part) || !names.length) continue;
      imports.push(`import { ${names.map((n) => `${n} as ${name(x)}_${part}_${n}`).join(", ")} } from "./${name(x)}/${f}";`);
      parts.push(`${part}: Object.freeze({ ${names.map((n) => `${n}: ${name(x)}_${part}_${n}`).join(", ")} })`);
    }
    if (parts.length) dress.push(`Object.defineProperty(${name(x)}, "frozen", { value: Object.freeze({ ${parts.join(", ")} }) });`);
  }
  const about = dress.length ? ["// Each version also carries what was frozen beside its rules, as game.frozen: its bot, which plays an old game against", "// bots (site/table.js), and any other module of the game's own, such as inch's live engine (site/inchlive.js)."] : [];
  writeFileSync(path.join(root, `src/shelf/${id}/index.js`), ["// SPDX-License-Identifier: AGPL-3.0-or-later", `// The rules shelf for ${id}: each older version, frozen (src/shelf/index.js). Made by node tools/manifest.mjs --freeze.`, ...about, `import { shelve } from "../../core/match.js";`, ...vs.map((x) => `import { ${id} as ${name(x)} } from "./${name(x)}/rules.js";`), ...imports, "", `export const VERSIONS = shelve(${vs.map(name).join(", ")});`, ...dress, ""].join("\n"));
}

/** Whether every frozen file is as it was frozen: empty when it is, else one line for each that is not. */
export function shelfStale(root = ROOT) {
  const dir = path.join(root, "src/shelf");
  if (!existsSync(dir)) return [];
  const out = [], kept = existsSync(path.join(root, FROZEN)) ? JSON.parse(readFileSync(path.join(root, FROZEN), "utf8")) : {};
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const frozen = walk(dir).map((f) => rel(dir, f)).filter((f) => /^[^/]+\/v\d+\//.test(f));
  for (const f of frozen) {
    if (!kept[f]) out.push(`src/shelf/${f}: a file on the rules shelf that was not frozen. Shelf files come only from node tools/manifest.mjs --freeze.`);
    else if (sha8(readFileSync(path.join(dir, f))) !== kept[f].sha256) out.push(`src/shelf/${f}: a frozen copy of ${kept[f].from} was edited. Frozen rules never change: undo the edit.`);
  }
  for (const f of Object.keys(kept)) if (!frozen.includes(f)) out.push(`src/shelf/${f}: frozen from ${kept[f].from}, now missing`);
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  if (arg("--freeze")) { const done = await freeze(ROOT, arg("--freeze")); console.log(`Froze ${done.length} file(s) from ${arg("--freeze")}:\n${done.join("\n")}\nNow run node tools/manifest.mjs --gen.`); process.exit(0); }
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
