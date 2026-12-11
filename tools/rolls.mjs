// SPDX-License-Identifier: AGPL-3.0-or-later
// Dice you can check (ruling 168): print a saved game's Rolls sheet, counted again from its seed and moves, the same numbers the
// page shows. Concerto of Conquest and Pastorale of Plenty. The save opens through the rules shelf, so a game from an older version opens
// under its own rules.
// node tools/rolls.mjs game.json            the counts against fair dice, the word on each spread, and the check block
// node tools/rolls.mjs game.json --list     every roll as well, in the order thrown
// node tools/rolls.mjs game.json --json     the same as data
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { openSave } from "../src/core/index.js";
import { versionsOf } from "../src/shelf/index.js";
import { checkOf, chiText } from "../src/games/rolls.js";
import * as bannersRolls from "../src/games/banners/rolls.js";
import * as glassRolls from "../src/games/glass/rolls.js";

const seat = (s) => (s < 0 ? "No one" : `Seat ${s + 1}`);
const fair = (n) => (n / 1000).toFixed(1);
const row = (cells, widths) => cells.map((c, i) => String(c).padStart(widths[i] ?? 8)).join(" ");

/** The sheet of a saved game as data: { game, version, warning, check, counts, list }. */
export function sheetOf(text) {
  let id;
  try { id = JSON.parse(text).game; } catch { id = null; }
  if (id !== "banners" && id !== "glass") throw new Error("node tools/rolls.mjs reads saves of Concerto of Conquest (banners) and Pastorale of Plenty (glass)");
  const { match, warning } = openSave(text, versionsOf(id));
  if (id === "banners") { const r = bannersRolls.record(match); return { game: id, version: match.game.version, warning, check: checkOf(match), counts: r.rows.map((x) => bannersRolls.countsOf(x)), rows: r.rows, list: r.list }; }
  const r = glassRolls.record(match);
  return { game: id, version: match.game.version, warning, check: checkOf(match), mode: r.mode, counts: glassRolls.countsOf(r), list: r.list };
}

/** The sheet as plain text, for a terminal. */
export function textOf(sheet, { list = false } = {}) {
  const out = [];
  if (sheet.warning) out.push(`Warning: ${sheet.warning}`, "");
  if (sheet.game === "banners") {
    out.push("Concerto of Conquest: every die thrown, by face, against fair dice (each face one in six).", "");
    out.push(row(["Player", "Dice", "Kind", "1", "2", "3", "4", "5", "6", "Fair each", "Spread", "Word"], [8, 6, 14, 5, 5, 5, 5, 5, 5, 10, 7, 0]));
    sheet.counts.forEach((c, s) => {
      for (const [k, name] of [["attack", "attacking"], ["defend", "defending"], ["against", "against them"], ["own", "all their own"]]) {
        const x = c[k];
        out.push(row([seat(s), x.n, name, ...x.counts, fair(x.fair), (x.spread.chi / 1000).toFixed(1), x.spread.word], [8, 6, 14, 5, 5, 5, 5, 5, 5, 10, 7, 0]));
      }
    });
    out.push("", "Luck per 100 throws: " + sheet.rows.map((r, s) => `${seat(s)} ${r.throws ? ((r.luck / r.throws) / 10).toFixed(1) : "0.0"}`).join(", ") + ".");
    if (list) {
      out.push("", "Every throw, in order: move, round, attacker, defender, attacker's dice, defender's dice, lost by each.");
      for (const t of sheet.list) out.push(`${t.move}\tround ${t.round}\t${seat(t.seat)}\t${seat(t.was)}\t${t.attack.join(" ")}\t${t.defend.join(" ")}\t${t.lost.join("-")}${t.won ? "\ttaken" : ""}`);
    }
  } else {
    const t = sheet.counts.table;
    out.push(`Pastorale of Plenty: every harvest roll (${sheet.mode === "sum" ? "two dice added" : "the higher die"}), against fair dice.`, "");
    out.push(row(["", ...t.nums], [14, ...t.nums.map(() => 6)]));
    out.push(row(["All rolls", ...t.counts], [14, ...t.nums.map(() => 6)]), row(["Fair dice", ...t.fair.map(fair)], [14, ...t.nums.map(() => 6)]));
    out.push(`${t.n} rolls. Spread ${chiText(t.spread)}: ${t.spread.text}`, "");
    sheet.counts.seats.forEach((c, s) => {
      out.push(row([seat(s), ...c.numbers.counts], [14, ...t.nums.map(() => 6)]) + `   ${c.numbers.n} rolls, ${c.numbers.spread.word}`);
      out.push(`${"".padStart(14)} single dice 1 to 6: ${c.faces.counts.join(", ")} (fair: ${fair(c.faces.fair)} each); spread ${chiText(c.faces.spread)}: ${c.faces.spread.text}`);
    });
    if (list) {
      out.push("", "Every roll, in order: move, round, roller, the dice, the number, what it did.");
      for (const r of sheet.list) out.push(`${r.move}\tround ${r.round}\t${seat(r.seat)}\t${r.dice.join(" ")}\t${r.n}\t${r.raid ? "raid roll" : r.got ? r.got.map((n, s) => `${seat(s)} ${n}`).join(", ") : ""}`);
    }
  }
  out.push("", ...sheet.check.lines);
  return out.join("\n");
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const file = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!file) { console.error("node tools/rolls.mjs game.json [--list] [--json]"); process.exit(2); }
  try {
    const sheet = sheetOf(readFileSync(file, "utf8"));
    console.log(process.argv.includes("--json") ? JSON.stringify(sheet, null, 1) : textOf(sheet, { list: process.argv.includes("--list") }));
  } catch (e) { console.error(e.message); process.exit(1); }
}
