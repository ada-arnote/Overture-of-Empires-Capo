// SPDX-License-Identifier: AGPL-3.0-or-later
// Rhapsody of Realms's lesson: "New here? Learn by playing", a short guided game in real time, taught by the coach (site/coach.js)
// as the other table games are. Ten steps, each done on the board or in the move panel: start, spread, meet a rival, attack,
// the front, Age II and its mark, the seal, Age III and its card, how you win. The clock stops while a step is read and runs fast
// through the waits (src/games/inch/lesson.js says which); the move panel's own tips step aside meanwhile.
import { CARDS, EASE, MARKS, NONE, agesOf, inkOf } from "../src/games/inch/live.js";
import { liveBoardFor } from "../src/games/inch/rules.js";
import { LESSON as GAME, STEPS, rivalsBeside, takeable } from "../src/games/inch/lesson.js";
import { $ } from "./table.js";
import { frontTo, slotIn, startOf, useLesson, view } from "./inchlive.js";
// words hook (p21-table): click or tap, the app or this browser (site/words.js)
import { wording } from "./words.js";

const pos = (T) => view(T.match.position);
const clock = (tick) => `${Math.floor(tick / 120)}:${String(Math.floor((tick / 2) % 60)).padStart(2, "0")}`;
const shown = (e) => (e?.getClientRects().length ? e : null);
/** The neighbour the lesson points at: the weakest one you can take now (with less strength than yours), or NONE. */
const weakest = (T) => { const p = pos(T); return takeable(p, liveBoardFor(p))[0] ?? NONE; };
/** A neighbour by name: the one you can take, or else the nearest rival, which is stronger than you. */
const named = (T) => { const p = pos(T), w = weakest(T), r = rivalsBeside(p, liveBoardFor(p)); return w !== NONE ? p.names[w] : r.length ? p.names[r.sort((x, y) => p.troops[x] - p.troops[y])[0]] : "a rival"; };
const gold = (k) => `${k.name}: ${k.line}`;

/** What each step says and points at, by the step's id. at: a cell of the map (as the board's number) or an element; or: the element
 *  standing in for a cell out of sight. */
const SAY = {
  start: { at: (T) => slotIn(T, startOf(T)), or: () => $("live-list"),
    say: () => `Each colour on the map is a nation. Yours has no land yet. Choose where to start: a place in the list, or ${wording().tap} empty land on the map.` },
  spread: { at: () => $("live-go"),
    say: (T) => { const k = inkOf(pos(T), pos(T).human); return `${k.name ? `Your ink is ${k.name}. Every nation's ink has one rule; yours: ${k.line} ` : ""}Your strength is in the panel. Press Send: a share of it pours into the empty land beside you.`; } },
  meet: { at: () => $("live-about"),
    say: () => `Watch your border creep. Strength refills every half second, up to a limit that grows with your land. It refills fastest near half your limit, so send when you pass half. Send again into empty land. The clock runs fast until a rival's border meets yours.` },
  attack: { at: (T) => (weakest(T) === NONE ? $("live-go") : slotIn(T, frontTo(T, weakest(T)))), or: () => $("live-list"), next: (T) => weakest(T) === NONE,
    say: (T) => (weakest(T) === NONE
      ? `${named(T)} is beside you now, but stronger than you. An attack on a stronger nation is lost. Keep sending into empty land, and attack a neighbour once you are stronger. Or press Next.`
      : `${named(T)} is beside you now, and weaker than you. Attack: choose ${named(T)} in Where to send, or ${wording().tap} their land. Set the slider to 50% or more, then press Send. The clock waits for you.`) },
  front: { at: (T) => (shown($("live-runs")) ? $("live-runs") : $("live-go")), next: true,
    say: "That border is now a front. Chevrons in your colour march into their land until the strength you sent is spent. Under way lists your attack: Call back brings it home, less a quarter." },
  age: { at: () => $("round"),
    say: (T) => `The game runs in three ages. The top of the screen shows the age and the game time. Age II comes at ${clock(agesOf(pos(T))[1])}. The clock runs fast until then. Keep sending meanwhile.` },
  mark: { at: () => shown($("live-due")) || $("round"),
    say: `Age II: choose a mark, in gold. A mark is a bonus you keep all game. ${gold(MARKS.find((k) => k.id === "full"))} ${gold(MARKS.find((k) => k.id === "broad"))} The clock waits for you.` },
  seal: { at: () => $("land"),
    say: (T) => `The bar at the top shows your land, and the gold mark on it is the goal. Before Age III the map is sealed: even at the goal, nobody wins yet. Age III comes at ${clock(agesOf(pos(T))[2])} and breaks the seal. The clock runs fast until then. Keep growing.` },
  card: { at: () => shown($("live-due")) || $("round"),
    say: `Age III: the seal is broken. Your card is ready, in gold. Play it once, when you like. ${gold(CARDS[0])} ${gold(CARDS[1])} The clock waits for you.` },
  win: { at: () => $("land"), next: true,
    say: `Win by holding the goal on the bar. In Age III it eases a point every ${EASE / 2} seconds. Land you surround soaks into yours. How to play, in the menu, explains every word. That is the lesson; play on.` },
};

let now = -1; // the step the coach is showing: it asks a step where to point only while that step shows
/** The lesson's game, for the coach: the rules' steps with the page's words. */
export const LESSON = {
  ...GAME, kinds: [...GAME.kinds],
  steps: STEPS.map((s, k) => {
    const w = SAY[s.id];
    return {
      at: (T) => { now = k; return w.at(T); }, or: w.or, say: w.say, next: s.tells || w.next,
      // out of the game: what is left cannot be done, so the lesson ends
      ...(k ? { pass: (T) => { const p = pos(T); return p.phase === "play" && !p.alive[p.human]; } } : {}),
      ...(s.done ? { done: (T, ev) => s.done(pos(T), liveBoardFor(pos(T)), ev) } : {}),
    };
  }),
};

/** Is this the lesson's game, with the coach on screen? */
const on = (T) => !!T.match && !T.demo && T.match.seed === GAME.seed;
const showing = () => { const c = document.getElementById("coach"); return !!c && !c.hidden && !!c.closest("#act"); };
useLesson({
  on,
  pace: (T) => (on(T) && showing() && now >= 0 ? STEPS[now].pace?.(pos(T), liveBoardFor(pos(T))) : undefined),
});
