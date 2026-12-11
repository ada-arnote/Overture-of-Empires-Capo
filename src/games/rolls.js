// SPDX-License-Identifier: AGPL-3.0-or-later
// Dice you can check (ruling 168): counts against fair dice, a plain word on the spread, and what proves the dice were fixed
// before play began. Shared by Concerto of Conquest (banners/rolls.js) and Pastorale of Plenty (glass/rolls.js). Display only: no
// rules file imports this, so the rules hash does not change. Every number is a whole number; the spread is in thousandths.
import { sha256 } from "../core/index.js";

/** A face of one die: each of six comes up one way in six. */
export const FACE = { ways: [1, 1, 1, 1, 1, 1], den: 6 };
/** The chi-square line that fair dice pass 19 games in 20, in thousandths, by degrees of freedom (cells less one). */
export const LINE = { 5: 11070, 10: 18307 };
/** Each cell must expect at least this many before the spread means anything. */
export const LEAST = 5;

/** How many of `n` throws fair dice give to each cell, in thousandths: n x ways / den. */
export const expected = (n, { ways, den }) => ways.map((w) => Math.round((1000 * n * w) / den));

/**
 * The chi-square of counts against fair dice, in thousandths, worked in whole numbers so every machine gives the same.
 * counts: one count per cell; ways and den: the cell's chance is ways / den. With n throws, a cell expects e = n x w / den,
 * and adds (o - e)^2 / e = (o x den - n x w)^2 / (den x n x w).
 */
export function chiSquare(counts, { ways, den }) {
  const n = counts.reduce((a, c) => a + c, 0);
  if (!n) return 0;
  let top = 0n;
  const bottom = BigInt(den) * BigInt(n) * BigInt(ways.reduce((a, w) => a * w, 1)); // a common denominator: den x n x every w
  ways.forEach((w, k) => { const d = BigInt(counts[k] * den - n * w), others = ways.reduce((a, x, j) => (j === k ? a : a * BigInt(x)), 1n); top += d * d * others; });
  return Number((top * 1000n + bottom / 2n) / bottom);
}

/**
 * The plain word on a spread: "few" (too few rolls to say), "usual" or "unusual". It never says for or against whom.
 * Returns { word, chi, line, text }.
 */
export function spread(counts, dice) {
  const n = counts.reduce((a, c) => a + c, 0), line = LINE[dice.ways.length - 1], chi = chiSquare(counts, dice);
  if (dice.ways.some((w) => n * w < LEAST * dice.den)) return { word: "few", chi, line, text: "Too few rolls to say yet." };
  return chi > line
    ? { word: "unusual", chi, line, text: "Unusual: fair dice spread this far about one game in twenty." }
    : { word: "usual", chi, line, text: "Within what fair dice usually do." };
}
/** The spread as text: "4.2 (the line is 11.1)". */
export const chiText = (s) => `${(s.chi / 1000).toFixed(1)} (the one-in-twenty line is ${(s.line / 1000).toFixed(1)})`;

/** The words under every count: what the line means, and that one honest game in twenty crosses it. */
export const SPREAD_NOTE = "The spread is a chi-square: how far the counts stand from what fair dice give, all cells together. Fair dice cross the one-in-twenty line in about one game in twenty, so a game past it is unusual, not proof of anything. The word is said only once every number expects at least 5.";

/** The fingerprint of a seed: its SHA-256, so the dice are shown to be fixed before play without telling the next roll. */
export const seedPrint = (seed) => sha256(new TextEncoder().encode(String(seed)));

/**
 * What lets anyone check the dice: the rules version, the game's fingerprint, and the seed (in full once the game is over,
 * else its fingerprint), and whether a live table mixed both players' secrets in. Returns { version, fingerprint, over, seed,
 * print, live, lines }.
 */
export function checkOf(match) {
  const over = match.turn === null, live = match.salts.some(Boolean), version = match.game.version, fingerprint = match.fingerprint();
  const lines = [
    `Rules version ${version}. This game's fingerprint: ${fingerprint}.`,
    over ? `The seed: ${match.seed}. Open the saved game, or run node tools/rolls.mjs on it, and the same seed and moves throw the same dice.`
      : `The seed's fingerprint (SHA-256): ${seedPrint(match.seed)}. The seed itself is shown when the game ends; its fingerprint, shown now, proves the dice were fixed before play began. It does not stop anyone reading the seed from the saved file.`,
    ...(live ? ["These dice were also mixed with both players' secrets, move by move, so neither side could see or choose them."] : []),
    "Bots see what you see and throw the same dice from the same seed.",
  ];
  return { version, fingerprint, over, seed: over ? match.seed : null, print: seedPrint(match.seed), live, lines };
}
