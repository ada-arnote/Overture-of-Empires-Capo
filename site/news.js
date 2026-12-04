// SPDX-License-Identifier: AGPL-3.0-or-later
// What is new, on the launcher's Home: the player lines of this version's part of CHANGELOG.md, in plain words. The
// changelog is not served to the page, so the lines are kept here; test/launcher.test.mjs reads CHANGELOG.md and checks they
// still match it (playerLines), so a new version that forgets them fails the tests.

/** The lines kept for Home: this copy's version, the day, its title in the changelog's words, and each player line. */
export const NEWS = {
  version: "0.12.0",
  date: "4 December 2026",
  title: "The board first, livelier tables, and Capo deep without an AI",
  lines: [
    "The board comes first: on a computer screen, the board now gets most of the window.",
    "World maps fill the window: a map much wider than its room, in Brass and Banners and An Inch of Ink, opens as tall as the room, on your own land.",
    "Grain and Glass feels like a table: the roll is a clear moment, and each good flies from its hex to the player who gets it.",
    "Brass and Banners feels like a table: an attack is a short exchange you can read, and bot turns are short.",
    "The Hard bot in Brass and Banners plays stronger: it no longer marches on at under 60 in 100, and it counts the thin places a march leaves behind.",
    "The Island Fable feels like a table: land that changes hands ripples to its new colour, and every village shows its pay at the start of a turn.",
    "The Island Fable, play on the map: choose a village or unit, then click a lit hex.",
    "An Inch of Ink, a readable front: your border with each neighbour is drawn as a clear line, with a plate on it showing your strength against theirs.",
    "New rules (ruling 165): Brass and Banners is won at 80% of the land, and a Grain and Glass town takes less from the hexes beside it.",
    "Older games open again: saves and links from v0.10.13 play on under their own rules.",
    "Capo plays deep with no AI: a deck of 128 event cards, drawn from the state of your country, asks you to choose.",
    "Capo's storylines: fifteen short arcs of linked cards run over several turns.",
    "Capo's advisers speak and argue: form your council with no AI, and the rules seat five people from your country's pool.",
    "Capo's actions in your own words: with no AI, what you write under Actions is read by the rules at once, and the page says plainly what it understood.",
    "Capo's turns read as a newspaper: a headline, three to five stories, and an editorial on what you chose.",
    "Capo with no AI reads as plain sentences: a country's answer is said in words, with the reasons for and against.",
    "Capo by the rules alone is the first path, not a detour: with no AI, Advance moves the world at once, the first time too.",
    "Capo's rules versions: the story rules go from version 6 to 10 in this release, and older games open and are told what changed.",
    "Capo, the rest: the map shows each country's colour clearly over the relief, and Map: friends and foes has colours of its own.",
    "Capo never replaces the game in progress without asking: every way into another game asks \"Replace the game in progress?\", naming it.",
    "Capo's AI desk keeps this game's AI log: each AI call a game makes is logged beside it.",
    "Capo's importer goes further: a bundle with no map inside no longer stops there.",
    "Go back to a round in the table games against bots: the Game menu lists the start of each round with your land or points.",
    "Live play checks the game as it goes: after every move (by turns), and every few seconds on the clock, both browsers compare the fingerprint they reached at the same point.",
    "Table games, smaller things: the \"Your turn\" banner and bell wait for your real turn, not a trade offer before it.",
    "Campaigns, coming soon: the rules choice that said \"Coda, coming soon\" now says Campaigns, with the same words at every table (ruling 159: Coda is only the name of the Godot game).",
    "The desktop app on the front page: a new part, with a menu link, says what the app is, what it adds, how it and the website play together, and that it is in a private beta and cannot be downloaded yet.",
    "The world map page fills the width: it was cut on the left and short on the right at 1440 wide, and Capo's setup map, drawn by the same code, too.",
    "The early games: Margins of Trust and the stacking game start again; a skins change had put a bracket out of place in one line of each.",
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
