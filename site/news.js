// SPDX-License-Identifier: AGPL-3.0-or-later
// What is new, on the launcher's Home: the player lines of this version's part of CHANGELOG.md, in plain words. The
// changelog is not served to the page, so the lines are kept here; test/launcher.test.mjs reads CHANGELOG.md and checks they
// still match it (playerLines), so a new version that forgets them fails the tests.

/** The lines kept for Home: this copy's version, the day, its title in the changelog's words, and each player line. */
export const NEWS = {
  version: "0.14.0",
  date: "4 December 2026",
  title: "The originals' own games in Traditional, the Ages on a clock, and an Inch of Ink you can read",
  lines: [
    "Grain and Glass, Traditional rules 8: the original's game on corners and edges (ruling 175).",
    "Brass and Banners, rules 11: Traditional at the classic size (ruling 176).",
    "Margins of Trust, Traditional rules 4: the land game (ruling 177).",
    "An Inch of Ink rules 14: Traditional is the plain game, and Capo gains the Ages, a long match on a clock (ruling 174, phases A and B).",
    "An Inch of Ink, a page you can read (ruling 174, phase C; display only, rules 13 unchanged): a nation's border is one darker rim of its own colour where it meets another owner, with no line between its own cells, so large nations no longer look like corduroy.",
    "Traditional words are the originals' own (ruling 175 (2) and (3), test skin only): under the Traditional (for testing) skin, Brass and Banners says armies, territories, adjacent territories, reinforcements, fortify, trade in, three of a kind, secret missions and eliminated; The Island Fable says peasant, spearman, knight, baron, capital, castle, grave, trees, wages and goes bankrupt; Hedge and Highway says followers, roads, cities, monasteries, fields, crossings, place a tile and final scoring; Margins of Trust says powers, supply centres, support, standoff, head-to-head, fall, builds, disbanded, the diplomatic phase and the order resolution; An Inch of Ink says troops, percentage, capital and eliminated.",
    "Brass and Banners, rules 12: the trailing hand (ruling 170).",
    "Capo, story rules 11: a record the AI must obey (rulings 172 and 178, the Capo pilot): a death or a retirement is now a status the rules write, not only words in a role; past forty people the dead and retired are kept as tombstones, and no PERSON line can change them or bring them back.",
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
