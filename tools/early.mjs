// SPDX-License-Identifier: AGPL-3.0-or-later
// The pages marked early (the slip rule, RELEASING.md): read from release/standing.json, written as site/early.js for the
// pages to read. A page whose score is under its surface's bar, or that has no score yet, is early. node tools/early.mjs
// writes the file (tools/bundle.mjs does too). The pages show the mark only when MARK_EARLY in site/config.js is on, which
// tools/release.mjs turns on in the release's copy.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
/** release/standing.json names some pages otherwise than their files: Capo's story page is game.html, the front page is the
 *  site's index, and the launcher is the app's home.html. Every other page's name is its file's. */
export const KEYS = { capo: "game", front: "index", launcher: "home" };

/** The early pages, by surface, as page keys in standing.json's order: { desktop: [...], website: [...] }. */
export function earlyPages(standing) {
  const out = { desktop: [], website: [] };
  for (const p of standing.pages) {
    const bar = standing.bars[p.surface];
    if (!(p.surface in out)) throw new Error(`release/standing.json: ${p.page} is on "${p.surface}", not desktop or website`);
    if (p.score == null || p.score < bar) out[p.surface].push(KEYS[p.page] || p.page);
  }
  return out;
}

/** site/early.js's text, from standing.json. */
export function earlyModule(standing) {
  const e = earlyPages(standing), list = (a) => `[${a.map((k) => JSON.stringify(k)).join(", ")}]`;
  return [
    "// SPDX-License-Identifier: AGPL-3.0-or-later",
    "// Written by tools/early.mjs from release/standing.json: do not edit by hand. The pages under their bar, or with no score",
    `// yet (the slip rule), by surface, as page keys. Scores: ${String(standing.as_of).replace(/[\r\n]+/g, " ")}.`,
    "// They are shown as early only when MARK_EARLY in site/config.js is on (site/earlymark.js).",
    `export const EARLY = { desktop: ${list(e.desktop)}, website: ${list(e.website)} };`,
    "",
  ].join("\n");
}

/** Writes site/early.js from root's release/standing.json. Answers true when the file changed. */
export function writeEarly(root = ROOT) {
  const from = path.join(root, "release", "standing.json"), to = path.join(root, "site", "early.js");
  if (!existsSync(from)) return false;
  const text = earlyModule(JSON.parse(readFileSync(from, "utf8")));
  if (existsSync(to) && readFileSync(to, "utf8") === text) return false;
  writeFileSync(to, text);
  return true;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(writeEarly() ? "site/early.js written from release/standing.json." : "site/early.js is current.");
}
