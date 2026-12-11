// SPDX-License-Identifier: AGPL-3.0-or-later
// Rhapsody of Realms's lesson (src/games/inch/lesson.js, site/inchlesson.js): a scripted newcomer completes every step in order on the
// lesson's own game, at the clock the lesson runs; and every word a newcomer meets on the screen has a meaning in How to play.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createMatch } from "../src/core/index.js";
import { inch, liveBoardFor } from "../src/games/inch/rules.js";
import { CARDS, INKS, MARKS, NONE, PLACES, agesOf, bordersOf, cardDue, markDue, maxOf } from "../src/games/inch/live.js";
import { LESSON, STEPS, rivalsBeside, takeable, terms } from "../src/games/inch/lesson.js";

const page = (f) => readFileSync(new URL(`../site/${f}`, import.meta.url), "utf8");

/** While the clock runs fast, as the lesson asks: send half into empty land, or else at the weakest neighbour, whenever strength is
 *  over half its limit and nothing of yours is under way. */
const grow = (p, b) => {
  const h = p.human, to = bordersOf(p, b)[h].has(NONE) ? NONE : rivalsBeside(p, b).sort((x, y) => p.troops[x] - p.troops[y])[0];
  return to !== undefined && !p.attacks.some((a) => a.by === h) && p.troops[h] * 2 > maxOf(p, h) ? { do: "attack", to, pct: 50 } : null;
};
/** What a newcomer does for each step that asks for something: the least the step asks. */
const DO = {
  start: (p) => ({ do: "spawn", at: p.starts[p.human] }),
  spread: () => ({ do: "attack", to: NONE, pct: 40 }),
  meet: grow, age: grow, seal: grow,
  attack: (p, b) => (takeable(p, b).length ? { do: "attack", to: takeable(p, b)[0], pct: 60 } : grow(p, b)), // only a neighbour weaker than you, as the lesson points
  mark: () => ({ do: "mark", mark: "full" }),
  card: () => ({ do: "card", card: "wind" }),
};

/** Plays the lesson: the coach's rule (a step is passed once done, a step that tells by Next), the clock at each step's pace. */
function play(seed = LESSON.seed) {
  const m = createMatch(inch, { seed, options: LESSON.options }), b = liveBoardFor(m.position), seen = [];
  let k = 0, ev = [];
  for (let beat = 0; beat < 2000 && k < STEPS.length; beat++) {
    const p = m.position, s = STEPS[k];
    if (s.done?.(p, b, ev)) { seen.push([s.id, p.tick]); k++; ev = []; continue; }
    if (s.tells) { seen.push([s.id, p.tick]); k++; continue; }
    ev = [];
    const mv = DO[s.id]?.(p, b);
    if (mv && m.legal().some((x) => JSON.stringify(x) === JSON.stringify(mv))) ev.push(...m.play(mv));
    else if (mv && DO[s.id] !== grow && s.id !== "attack") assert.fail(`step ${s.id}: ${JSON.stringify(mv)} cannot be played`);
    const pace = s.pace?.(m.position, b);
    if (pace === "hold" || p.phase !== "play" || m.position.over) continue; // held, or the clock waits for the first order
    for (let n = typeof pace === "number" ? pace : 1; n > 0; n -= 4) m.play({ do: "tick", n: Math.min(4, n) });
  }
  return { m, seen, k };
}

test("the lesson's game is a real Custom game in real time: small, gentle, inks drawn, the ages on", () => {
  const m = createMatch(inch, { seed: LESSON.seed, options: LESSON.options }), p = m.position;
  assert.deepEqual(m.options, { ...m.options, ...LESSON.options }, "every option is the rules' own");
  assert.ok(p.live && p.ages && !p.choose && p.rivals === "gentle" && p.troops.length === 8);
  assert.ok(p.ink[p.human] >= 0, "your ink is drawn, so the lesson can name it");
  assert.deepEqual(LESSON.kinds, ["you"]);
  assert.ok(STEPS.length >= 6 && STEPS.length <= 10, `${STEPS.length} steps`);
});

test("a scripted newcomer completes every step, in order, and is still in the game", () => {
  const { m, seen, k } = play();
  assert.equal(k, STEPS.length, `stopped at ${STEPS[k]?.id}`);
  assert.deepEqual(seen.map(([id]) => id), STEPS.map((s) => s.id));
  const p = m.position, at = Object.fromEntries(seen), [, two, three] = agesOf(p);
  assert.ok(at.age >= two && at.age < two + 8, "the mark is asked for as Age II begins");
  assert.ok(at.seal >= three && at.seal < three + 8, "the card as Age III begins");
  assert.ok(p.mark[p.human] >= 0 && p.card[p.human] >= 0, "a mark and a card were taken");
  assert.ok(p.alive[p.human] && !p.over, "the newcomer is still playing at the end of the lesson");
});

test("the lesson holds the clock while a step is read or a choice waits, and runs it fast through the waits", () => {
  const pace = Object.fromEntries(STEPS.map((s) => [s.id, s.pace?.({})]));
  for (const id of ["spread", "front", "mark", "card", "win"]) assert.equal(pace[id], "hold", id);
  for (const id of ["meet", "age", "seal"]) assert.ok(pace[id] > 1, id);
  for (const s of STEPS) assert.ok(s.tells || typeof s.done === "function", `${s.id}: done on the board, or read`);
  // the waits end by themselves: Age II's mark and Age III's card come due as the clock reaches them
  const { m } = play(), p = m.position;
  assert.ok(!markDue(p) && !cardDue(p), "nothing left waiting in gold");
});

test("the lesson completes on other seeds too, so a change to the map or the bots cannot strand it quietly", () => {
  for (const seed of ["inch lesson 2", "inch lesson 3", "inch lesson 4"]) {
    const { k } = play(seed);
    assert.equal(k, STEPS.length, `${seed}: stopped at ${STEPS[k]?.id}`);
  }
});

test("every word a newcomer meets has a meaning in How to play", () => {
  const all = terms(), words = new Map(all), text = all.map(([w, t]) => `${w}: ${t}`).join("\n");
  for (const w of ["Strength", "Limit", "Half full", "Front", "Soak", "Ages", "Seal", "Mark", "Card", "Ink", "Goal", "Truce", "Under way"]) assert.ok(words.get(w)?.length > 20, w);
  for (const k of [...MARKS, ...CARDS, ...INKS, ...PLACES]) assert.ok(text.includes(k.name), k.name);
  assert.match(words.get("Mark"), /Full pot: your limit is a quarter higher/);
  for (const [w, t] of all) for (const s of t.split(/(?<=\.) /)) assert.ok(s.split(" ").length <= 26, `${w}: a short plain sentence, not "${s}"`);
  // a game without the ages or inks is not told about them
  const plain = createMatch(inch, { seed: "x", options: { ...LESSON.options, ages: false, inks: "off", places: "none" } }).position;
  assert.deepEqual(terms(plain).map(([w]) => w).filter((w) => ["Ages", "Seal", "Mark", "Card", "Ink", "Places"].includes(w)), []);
  // the rules sheet lists them, the gold choices and the panel say what they are, the end says what Ink and Mark mean
  const live = page("inchlive.js");
  assert.match(live, /"Words on the screen:",\n\s*\.\.\.terms\(p[,)]/);
  assert.match(live, /Age II: choose a mark\. It is a bonus you keep for the rest of the game\./);
  assert.match(live, /Age II\. The map is sealed: nobody can win before Age III/);
  assert.match(live, /Mark: the bonus chosen in Age II\./);
});

test("the page: Learn by playing on the title, from the coach, with the lesson's words for each step", () => {
  const js = page("inch.js"), lesson = page("inchlesson.js");
  assert.match(js, /lesson: LESSON,/);
  assert.match(page("inch.html"), /id="preset"/, "the coach puts New here? Learn by playing after the preset line");
  for (const s of STEPS) assert.match(lesson, new RegExp(`\\n  ${s.id}: \\{ at:`), `${s.id} says something and points somewhere`);
  assert.match(lesson, /wording\(\)\.tap/, "click or tap, as the device has it");
  assert.doesNotMatch(lesson, /[Tt]ap (empty|their|a )/, "no bare tap");
});
