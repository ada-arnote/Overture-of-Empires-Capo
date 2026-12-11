// SPDX-License-Identifier: AGPL-3.0-or-later
// Arpeggio Ascent's page words and ownership reads, for both boards: the hex game (Capo, Custom, older Traditional) and the
// nine-by-nine Traditional of version 8 (src/games/stacking/gungi.js). A stone is a number in each; these tell which is which.
import { KINDS, kindOf, nameOf, ownerOf, sideOf } from "../src/games/stacking/rules.js";
import { MARKS9, NAMES9, isNine as nine, kindOf9, nameOf9, ownerOf9, sideOf9 } from "../src/games/stacking/gungi.js";

export const isNine = (p) => nine(p);
/** The seat that owns a stone, its kind, its name, the cell's name and the side of a seat, in either game. */
export const own = (p, st) => (nine(p) ? ownerOf9(st) : ownerOf(st));
export const kd = (p, st) => (nine(p) ? kindOf9(st) : kindOf(st));
export const kname = (p, st) => (nine(p) ? NAMES9[kindOf9(st)] : KINDS[kindOf(st)]);
export const knames = (p) => (nine(p) ? NAMES9 : KINDS);
export const nm = (p, i) => (nine(p) ? nameOf9(i) : nameOf(p, i));
export const side = (p, s) => (nine(p) ? sideOf9(s) : sideOf(p, s));
export const mark9 = (st) => MARKS9[kindOf9(st)];
/** Stones in a seat's hand (the pouch in the hex game). */
export const inHand = (p, s) => (nine(p) ? p.hand[s] : p.pouch[s]).reduce((a, b) => a + b, 0);
