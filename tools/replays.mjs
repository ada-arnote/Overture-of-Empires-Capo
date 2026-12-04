// SPDX-License-Identifier: AGPL-3.0-or-later
// Writes the replay corpus in test/replays/: for each game and rule set, one short seeded game between easy bots,
// played to its end or until the file would pass about 2.5 kB. Run it again only when a game's rules change on
// purpose (a new rules version); the old files then fail, which is the point.
// node tools/replays.mjs [name ...]
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chance, createMatch, seedState } from "../src/core/index.js";
import { GAMES, NAMES } from "../test/replays/replay.js";
import { gameAt } from "../src/shelf/index.js";

const dir = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "test/replays");
const SIZE = 2500, CAP = 400;
const bots = { banners: "../src/games/banners/bot.js", fable: "../src/games/fable/bot.js", garden: "../src/games/garden/bot.js", glass: "../src/games/glass/bot.js", inch: "../src/games/inch/bot.js", margins: "../src/games/margins/bot.js", stacking: "../src/games/stacking/bot.js", tile: "../src/games/tile/bot.js" };

for (const name of process.argv.length > 2 ? process.argv.slice(2) : NAMES) {
  // shelf-<id>-<version>: a version on the rules shelf, Traditional, its frozen rules played by today's bot; where that bot's move
  // does not fit the older rules, a legal move drawn by the same dice
  const shelf = name.startsWith("shelf-"), [id, style] = shelf ? [name.split("-")[1], "classic"] : name.split("-");
  const game = shelf ? gameAt(id, name.split("-")[2]) : GAMES[id], { choose } = await import(bots[id]);
  const options = { style, seats: game.options.seats.values[0] }, seed = `replay ${name}`;
  const m = createMatch(game, { seed, options }), dice = chance(seedState("bots/" + seed));
  const fixture = () => ({ game: id, version: game.version, seed, options: m.options, over: m.turn === null, end: m.fingerprint(), ...(m.salts.some(Boolean) ? { salts: m.salts } : {}), moves: m.list });
  while (m.turn !== null && m.list.length < CAP) {
    if (!shelf) m.play(choose(m.position, dice, "easy"));
    else { let mv = null; try { mv = choose(m.position, dice, "easy"); } catch { /* a bot for today's rules */ } if (!mv || !m.isLegal(mv)) mv = dice.pick(m.legal()); m.play(mv); }
    if (JSON.stringify(fixture()).length > SIZE) { m.undo(); break; }
  }
  const text = JSON.stringify(fixture()) + "\n";
  writeFileSync(path.join(dir, `${name}.json`), text);
  console.log(`${name}: ${m.list.length} moves${m.turn === null ? ", to the end" : ""}, ${text.length} bytes, ${m.fingerprint()}`);
}
