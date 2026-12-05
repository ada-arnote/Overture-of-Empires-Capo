// SPDX-License-Identifier: AGPL-3.0-or-later
// What is new, on the launcher's Home: the player lines of this version's part of CHANGELOG.md, in plain words. The
// changelog is not served to the page, so the lines are kept here; test/launcher.test.mjs reads CHANGELOG.md and checks they
// still match it (playerLines), so a new version that forgets them fails the tests.

/** The lines kept for Home: this copy's version, the day, its title in the changelog's words, and each player line. */
export const NEWS = {
  version: "0.13.0",
  date: "4 December 2026",
  title: "Play live by room code, dice you can check, and the Island Fable's original numbers",
  lines: [
    "Traditional words and looks for everyone, for testing: every visitor can now pick the Traditional skin under Words and look, which uses the original games' own words for pieces, cards and phases, with the \"inspired by\" line beside each game.",
    "Play live by room code, on the website (ruling 179): the table pages now reach our own room server, so Link play offers Play live by room code: one of you makes a room and gets a six-letter code, the other types it under \"Or join your friend's room\".",
    "Live rooms play through: two fixes found by running the room end to end against the worker under wrangler dev.",
    "An Inch of Ink says what the bots get (rulings 169 and 171; display only, rules 13 unchanged): the Rivals choice and the live invitation say the tier's handicaps: how fast the bots grow against you, how strong you look to them, how long they leave you alone, how many may attack you at once, and the leader they band against until Age III.",
    "Dice you can check, and the leader marked (rulings 168 and 169, display and bots only, no rules version): Brass and Banners and Grain and Glass each have a Rolls sheet, counted again from the seed and moves: every roll in the order thrown, folded by round; each player's counts against fair dice (Banners splits dice thrown attacking, defending and against them; Glass counts the numbers and the single dice), with a plain word on the spread (a chi-square against the one-in-twenty line, or \"too few rolls to say yet\"); and a check block with the rules version, the game's fingerprint, the seed's SHA-256 during play and the seed itself at the end. node tools/rolls.mjs game.json prints the same from a save.",
    "The Island Fable, Traditional rules 10: the original's numbers.",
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
