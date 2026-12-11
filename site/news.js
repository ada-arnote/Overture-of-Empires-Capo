// SPDX-License-Identifier: AGPL-3.0-or-later
// What is new, on the launcher's Home: a short note for players, in plain words, with the full changelog behind a link
// (beta-2 cold review, launcher 1). The note is the summary each version's part of CHANGELOG.md opens with, the sentence
// under its heading, cut at its semicolons into at most three lines; the changelog's own lines, with their rulings and rules
// versions, stay in the changelog. The changelog is not served to the page, so the note is kept here; test/launcher.test.mjs
// reads CHANGELOG.md and checks it still matches (summaryLines), so a new version that forgets it fails the tests.
import { SOURCE_URL } from "./config.js";

/** Where the full list of changes is read: the changelog in the source (the app opens it in the system's browser). */
export const CHANGELOG_URL = `${SOURCE_URL}/blob/main/CHANGELOG.md`;

/** The note kept for Home: this copy's version, the day, and its lines. */
export const NEWS = {
  version: "0.14.0",
  date: "4 December 2026",
  lines: [
    "Play Pastorale of Plenty on corners and edges, Concerto of Conquest on a world of 42 provinces, the Envoy Ensemble land game and Rhapsody of Realms's plain game in Traditional.",
    "Race the Ages on a clock in Rhapsody of Realms and read its map at a glance.",
    "Meet the originals' own words under the Traditional skin.",
  ],
};

/** The summary of one version in CHANGELOG.md's text, as Home's lines: { date (as written, yyyy-mm-dd), lines }, or null
 *  when the version has no part or its part opens with no summary. */
export function summaryLines(changelog, version) {
  const esc = version.replace(/\./g, "\\."), m = new RegExp(`^## v${esc} \\(([\\d-]+)\\): .*$([\\s\\S]*?)(?=^## )`, "m").exec(`${changelog}\n## end`);
  if (!m) return null;
  const first = m[2].split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith("-") && !l.startsWith("**"));
  if (!first) return null;
  const lines = first.split(/;\s+/).map((l) => l.replace(/^and\s+/, "").replace(/[.;]\s*$/, "").trim()).filter(Boolean).slice(0, 3).map((l) => `${l[0].toUpperCase()}${l.slice(1)}.`);
  return { date: m[1], lines };
}
