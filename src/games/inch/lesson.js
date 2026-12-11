// SPDX-License-Identifier: AGPL-3.0-or-later
// Rhapsody of Realms's lesson: a short guided game in real time, and the words a newcomer meets, each with a short plain meaning.
// Only reads positions: the lesson's game is an ordinary Custom real-time game on the same rules. The page (site/inchlesson.js)
// adds where each step points and what it says; this file says when each step is done, and how fast the clock runs meanwhile:
// "hold" stops it while a step is read, a number runs that many ticks a beat to skip a wait.
import { ARC, CARDS, EASE, INKS, LOW, MARKS, NONE, PACT, PLACES, agesOf, bordersOf, cardDue, markDue } from "./live.js";

/** The lesson's game: a small map of continents, 8 nations, gentle rivals, inks drawn for everyone, few places, the ages on. */
export const LESSON = { seed: "inch lesson 1", options: { style: "custom", live: true, map: "continents", nations: 8, rivals: "gentle", inks: "drawn", places: "few", ages: true, ease: true, time: 1800 }, kinds: ["you"] };

/** The neighbours of yours that are nations, not empty land. */
export const rivalsBeside = (p, b) => [...bordersOf(p, b)[p.human]].filter((o) => o !== NONE);
/** The neighbours you can take now: nations beside you with less strength than yours, the weakest first. The lesson points only at these. */
export const takeable = (p, b) => rivalsBeside(p, b).filter((o) => p.troops[o] < p.troops[p.human]).sort((x, y) => p.troops[x] - p.troops[y]);
const mine = (ev, p, f) => ev.some((e) => e.seat === p.human && f(e));

/**
 * The steps, in order. done(p, b, events): the player did it (events are what their own orders did since the last look);
 * pace(p, b): the clock meanwhile ("hold" while a step is read and its move is chosen); tells: a step that is only read, and goes on with Next.
 */
export const STEPS = [
  { id: "start", done: (p) => p.phase === "play" },
  { id: "spread", pace: () => "hold", done: (p, b, ev) => mine(ev, p, (e) => e.kind === "attack" && e.to === NONE) || p.attacks.some((a) => a.by === p.human && a.to === NONE) || p.land[p.human] > 7 },
  { id: "meet", pace: () => 4, done: (p, b) => rivalsBeside(p, b).length > 0 },
  { id: "attack", pace: (p, b) => (b && takeable(p, b).length ? "hold" : undefined), done: (p, b, ev) => mine(ev, p, (e) => e.kind === "attack" && e.to !== NONE) || p.attacks.some((a) => a.by === p.human && a.to !== NONE) },
  { id: "front", tells: true, pace: () => "hold" },
  { id: "age", pace: () => 8, done: (p) => markDue(p) || p.mark[p.human] >= 0 },
  { id: "mark", pace: () => "hold", done: (p) => p.mark[p.human] >= 0 },
  { id: "seal", pace: () => 8, done: (p) => cardDue(p) || p.card[p.human] >= 0 },
  { id: "card", pace: () => "hold", done: (p) => p.card[p.human] >= 0 },
  { id: "win", tells: true, pace: () => "hold" },
];

const clock = (tick) => `${Math.floor(tick / 120)}:${String(Math.floor((tick / 2) % 60)).padStart(2, "0")}`;
const lower = (t) => t.toLowerCase().replace(/\.$/, "");
/**
 * The words on the screen, each with what it means, for How to play: [word, meaning]. With a position, only what its game has;
 * without one, every word, or (full false) only the plain game's.
 */
export function terms(p, full = true) {
  const ages = p ? p.ages : full, inks = p ? p.ink.some((k) => k >= 0) : full, places = p ? p.places.length > 0 : full, at = agesOf(p || { map: "world" });
  return [
    ["Strength", "the number in the move panel. You send a share of it to take land. It refills every half second."],
    ["Limit", "the most strength you can hold. More land raises it."],
    ["Half full", "your strength refills fastest near half your limit, and slowest when nearly empty or nearly full. Send when you pass half."],
    ["Share", "the part of your strength one order sends, set with the slider: 10% to 100%."],
    ["Front", "a border where an attack is under way. Chevrons in the attacker's colour march into the defender's land."],
    ["Under way", "the list of attacks going on now. Call back brings yours home, less a quarter. Answer aims at an attacker."],
    ["Soak", `land wholly inside one nation, with no sea beside it, slowly turns into that nation's land, up to ${ARC.soak} cells every half second.`],
    ["Truce", `a pact with one neighbour for ${PACT.long / 120 === 1 ? "a minute" : `${PACT.long / 2} seconds`}: neither of you can attack the other.`],
    ["Goal", "the gold mark on the bar at the top. Hold that much of the land to win."],
    ...(inks ? [["Ink", `every nation has one, with one rule: ${INKS.map((k) => k.name).join(", ")}. Choose a nation on the leaderboard to read its ink.`]] : []),
    ...(places ? [["Places", `${PLACES.map((k) => k.name).join(", ")}. Hold the cell to get its help.`]] : []),
    ...(ages ? [
      ["Ages", `the game runs in three. Age I: grow. Age II, from ${clock(at[1])}: choose a mark. Age III, from ${clock(at[2])}: play a card, and the map can be won.`],
      ["Seal", `before Age III the map is sealed: holding the goal wins nothing yet. Age III breaks the seal, and the goal eases a point every ${EASE / 2} seconds, down to ${LOW}%.`],
      ["Mark", `a bonus you choose in Age II, kept for the rest of the game. ${MARKS.map((k) => `${k.name}: ${lower(k.line)}`).join(". ")}.`],
      ["Card", `one you get in Age III and play once, when you like. ${CARDS.map((k) => `${k.name}: ${lower(k.line)}`).join(". ")}.`],
    ] : []),
  ];
}
