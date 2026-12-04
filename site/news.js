// SPDX-License-Identifier: AGPL-3.0-or-later
// What is new, on the launcher's Home: the player lines of this version's part of CHANGELOG.md, in plain words. The
// changelog is not served to the page, so the lines are kept here; test/launcher.test.mjs reads CHANGELOG.md and checks they
// still match it (playerLines), so a new version that forgets them fails the tests.

/** The lines kept for Home: this copy's version, the day, its title in the changelog's words, and each player line. */
export const NEWS = {
  version: "0.11.1",
  date: "3 December 2026",
  title: "Keyboards, screen readers and phones, from a second check",
  lines: [
    "The not-affiliated line on a title page is larger, and on a phone it still leaves every link clear.",
    "Keyboards and screen readers: Grain and Glass says how many goods are left to choose at a 7, and its buttons there are easier to press.",
    "About says the result of Install update, its links are easier to press, and Keyboard shortcuts opens with its heading in focus.",
  ],
};

/** One changelog line in plain words: no bold, no code, no paths in brackets, and only its first sentence. */
export function plainLine(text) {
  const t = String(text).replace(/\*\*/g, "").replace(/\s*\([^()]*`[^()]*\)/g, "").replace(/`([^`]*)`/g, "$1").replace(/\s+/g, " ").trim();
  const end = t.search(/[.!?](\s|$)(?=[A-Z"(]|$)/);
  return end > 0 ? t.slice(0, end + 1) : t;
}

/** The player lines of one version in CHANGELOG.md's text: { title, lines }, or null when the version has no part. */
export function playerLines(changelog, version) {
  const esc = version.replace(/\./g, "\\."), m = new RegExp(`^## v${esc} \\(([\\d-]+)\\): (.*)$([\\s\\S]*?)(?=^## )`, "m").exec(`${changelog}\n## end`);
  if (!m) return null;
  const players = /\*\*Players\*\*\s*$([\s\S]*?)(?=^\*\*|(?![\s\S]))/m.exec(m[3]);
  const lines = (players ? players[1] : m[3]).split(/\r?\n/).filter((l) => l.startsWith("- ")).map((l) => plainLine(l.slice(2)));
  return { title: m[2][0].toUpperCase() + m[2].slice(1), lines };
}
