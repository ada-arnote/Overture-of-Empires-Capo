// SPDX-License-Identifier: AGPL-3.0-or-later
// Overture of Empires, desktop shell: which copy of the game the app serves. Plain Node, no Electron.
//
// What an update carries: the game, never the shell. A version folder holds the folders the app serves
// (src, site, play, maps, shelf: main.js's SHIPPED line) and tools/capo-mcp.mjs, the script an AI app runs for the
// Capo bridge. The shell's own code (desktop/), its keys and Electron are not in it: they come only with a new
// installer.
//
// Code the shell runs in its own process always comes from the shipped copy, by design, even where it is a game
// file: site/config.js, site/ai.js, src/story/wire.js, and the in-process bridge (tools/capo-mcp.mjs with
// src/story/bridge.js). That process has Node's full rights; an update is code for the sandboxed pages only, so
// running an update's file there would widen what an update can do. Two kinds of value must still agree:
//   - Values the player sees, such as VERSION: the shell reads them from the served copy as text, through the
//     manifest check, and never runs it (servedVersion below; About shows it).
//   - What the pages and the shell's own code must agree on (the bridge's /capo/ calls, the AI request shapes): an
//     update that changes them needs this shell's code too, so its head must name a newer minShell: it then waits
//     for a new installer. A shell older than minShell keeps the shipped copy.
//
// The base is chosen once, as the app starts, after depot/stage.js's noteStart (which counts the start and, on the
// third start after two failed ones, falls back): the depot's current version if `current` names one that is
// fully staged, signed by a trusted key, made for this shell or an older one, and not marked bad; else the
// shipped copy (ROOT). Every file served from a version is checked against its manifest's SHA-256 as it is read.
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { checkHead, checkManifest, sha256 } from "./depot/verify.js";
import { readCurrent, readLearnedKeys, versionDir } from "./depot/stage.js";

/** The one file outside the served folders that an update carries: the AI app bridge's script. */
export const BRIDGE_SCRIPT = "tools/capo-mcp.mjs";

/** Is this decoded URL path ("/site/index.html") in a served folder? Runs before the file system is touched. */
export function servable(p, shipped) {
  if (typeof p !== "string" || /[\0\\:]|(^|\/)\./.test(p)) return false; // no null bytes, back slashes, drive letters, dotfiles or ..
  return shipped.has(p.split("/")[1]);
}

/** Why the shipped copy is used when nothing is installed: not worth telling the player. */
export const NO_UPDATE = "No update is installed.";

const shippedCopy = (root, why) => ({ base: root, version: null, fromDepot: false, files: null, why });

/**
 * Pick the copy to serve. o: { depot (the depot folder), root (the shipped copy), keys (the shipped update keys),
 * shell (this shell's version), channel }. Answers { base, version, fromDepot, files, why }: files maps each
 * manifest path to its { size, sha256 } (null for the shipped copy); why says, in words, why the shipped copy is used.
 * Never throws.
 */
export async function chooseGame(o) {
  // pages: the files the shell opens by name (its first page, the front page). A version without them is never served.
  const { depot, root, keys = [], shell, channel, pages = [] } = o;
  let cur;
  try { cur = await readCurrent(depot); } catch { cur = null; }
  // No version current: none was installed, or the only one failed twice (noteStart said so in words).
  if (!cur?.version) return shippedCopy(root, NO_UPDATE);
  const v = cur.version;
  if (cur.bad.includes(v)) return shippedCopy(root, `Version ${v} is marked bad.`);
  try {
    const dir = versionDir(depot, v), meta = path.join(dir, ".depot");
    const [headBytes, sigBytes, manifestBytes] = await Promise.all(["head.json", "head.json.sig", "manifest.json"].map((f) => readFile(path.join(meta, f))));
    // No clock: a head that has expired since it was installed still names a good version.
    const trusted = [...keys, ...(await readLearnedKeys(depot, keys))];
    const h = checkHead(headBytes, sigBytes, trusted, { channel, shell });
    if (!h.ok) return shippedCopy(root, `Version ${v} is refused: ${h.why}.`);
    if (h.head.version !== v) return shippedCopy(root, `Version ${v} holds the head of ${h.head.version}.`);
    const m = checkManifest(manifestBytes, h.head);
    if (!m.ok) return shippedCopy(root, `Version ${v} is refused: ${m.why}.`);
    const files = new Map();
    for (const e of m.manifest.files) {
      const s = await stat(path.join(dir, ...e.path.split("/")));
      if (!s.isFile() || s.size !== e.size) return shippedCopy(root, `Version ${v} is not fully staged: ${e.path}.`);
      files.set(e.path, { size: e.size, sha256: e.sha256 });
    }
    const missing = pages.find((p) => !files.has(p));
    if (missing) return shippedCopy(root, `Version ${v} has no ${missing}.`);
    return { base: dir, version: v, fromDepot: true, files, why: "" };
  } catch {
    return shippedCopy(root, `Version ${v} is not fully staged.`);
  }
}

/**
 * Serve files from the chosen copy. game: chooseGame's answer; shipped: the served folders; types: extension to
 * Content-Type. read(p) answers { bytes, type } or null for a decoded URL path. A file from a version whose bytes do
 * not match its manifest is refused, and broken() says true from then on.
 */
export function createServe(game, shipped, types) {
  let baseReal = null, bad = false;
  async function resolve(p) {
    if (p.endsWith("/")) p += "index.html";
    if (!servable(p, shipped) || !types[path.extname(p).toLowerCase()]) return null;
    try {
      baseReal ??= await realpath(game.base);
      const full = await realpath(path.join(baseReal, p));
      if (!full.startsWith(baseReal + path.sep) || !(await stat(full)).isFile()) return null; // no way out by links or ..
      return full;
    } catch { return null; }
  }
  async function read(p) {
    const full = await resolve(p);
    if (!full) return null;
    let bytes;
    try { bytes = await readFile(full); } catch { return null; }
    if (game.files) {
      const want = game.files.get(path.relative(baseReal, full).split(path.sep).join("/"));
      if (!want || bytes.length !== want.size || sha256(bytes) !== want.sha256) { bad = true; return null; }
    }
    return { bytes, type: types[path.extname(full).toLowerCase()] };
  }
  return { resolve, read, broken: () => bad };
}

/**
 * The game version the served copy states: VERSION in its site/config.js, read as text through serve (so a version's
 * file is checked against its manifest) and never run. Answers fallback (the shipped VERSION) if it cannot be read.
 */
export async function servedVersion(serve, fallback) {
  try {
    const f = await serve.read("/site/config.js");
    const m = f && /^export const VERSION = "(\d{1,9}\.\d{1,9}\.\d{1,9})";\s*$/m.exec(f.bytes.toString("utf8"));
    return m ? m[1] : fallback;
  } catch {
    return fallback;
  }
}
