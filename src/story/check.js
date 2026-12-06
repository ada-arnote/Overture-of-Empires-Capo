// SPDX-License-Identifier: AGPL-3.0-or-later
// The check (ruling 124): one whole-number roll against a chance out of 100, with three results.
//   chance = 50 + 10 x (skill - difficulty) + approach + named modifiers, held between 10 and 75
//   roll 1 to 100: at or under the chance, clean; up to 20 over, costly; higher, failed
// So no plan is certain: at 75, rolls of 96 to 100 still fail (5 in 100). At 10, a clean result is still possible.
// Every roll is named (turn, mission, checkpoint, person) and drawn from the game's seed, so it replays exactly and
// changing one step leaves every other roll alone. The AI never rolls: it tells what the check decided.
import { draw100 } from "./line.js";

export const LOW = 10, HIGH = 75, COSTLY = 20, MOST_PARTS = 6; // story rules 13: a fifth, the weight on a front; 14: a sixth, forts
export const BANDS = ["clean", "costly", "failed"];
// Which rules a game is played under. 2: attacks on the check, with odds out of 100 and a commander (ruling 124).
// 3: relations and treaty answers by rule, a chronicle, one skill a person dealt by rule, take-backs on numbered lines.
// 4: people and threads remembered by code, peace answered by rule, wars that end by rule with a truce, strength that
// changes, other countries moving by rule when no AI proposes for them, the player's moves reviewed, both endings told.
// 5: pacts of non-aggression and tribute between any two countries, as moves and by rule; a pact answered with a
// part for a neighbour both fear; other countries answer their own unrest; a rising that holds founds a country.
// 6: a pledge has a price (a treaty a year old before a stronger one, an asker pledged to many); the rules press the
// player (a demand, a border incident, a pact against them, unrest) and a partner at war calls them to arms; a
// country with no land is over.
// 7: event cards with choices drawn by the rules, advisers who age, retire, die and scheme, a council the rules can
// form, and the year's chronicle (events.js, lives.js, front.js).
// 8: a deck of over a hundred cards, each told in three or more ways; storylines of linked cards over several turns,
// some reaching land by the rules in place; advisers who speak at length and quarrel over the card; actions in the
// player's own words read by rule, with policies at home; a card left unanswered never pushes a gauge below its
// second step (events.js, deckcards.js, decktexts.js, arcs.js, lives.js, typed.js).
// 9: a card's choices quoted in full words wherever they are told (decklabels.js); a card about an office goes to
// the one who holds it even while another schemes; in the succession storyline only the one passed over is sent
// abroad; up to three orders read from one typed line; the papers judge an earlier answer by how it turned out, and
// place names read as places (front.js, events.js, arcs.js, typed.js, names.js).
// 10: the papers judge an answer two or three turns on, against the trend of the gauges before it, with half its own
// push expected, so a push that merely held is not a success; each turn keeps the player's gauges (front.js).
// 11: the story keeps a record the AI must obey (ruling 178, the Capo pilot of ruling 172): a death or retirement is
// a status, kept past forty people as a tombstone, and no AI line changes it; promises from pacts, tribute and two
// card answers, settled by rule on the day they fall due; a reply's line naming the dead as acting, or telling of
// war between pact partners with no move proposing it, is left out and listed (people.js, promises.js, turn.js).
// 12: allies answer a call by a sum with its reasons, are asked again when the caller's first province falls, and a
// refusal cuts the treaty back one rung; attacks, cards, pressure and the rivals' draws count by the calendar month, one
// push a month on each front, and an enemy that rests after a costly victory and after two running; a trade treaty
// needs warm relations and lifts them once, a step up waits two years; a demand weighs the partner behind the country
// asked, a claim counts in full for ten years, and demands, tribute and protests read strength (ruling 181; allies.js,
// worldrules.js, rivals.js, pressure.js, crisis.js, relations.js, pacts.js).
// 13: war on fronts, with occupation, a war score and terms (ruling 180): a country places army weight on each front by
// a posture (hold, press, main effort), its generals by rule when left alone, and a front that presses pushes once a
// calendar month with +5 a point of weight over the defender's; a province taken is held, not owned, until a peace;
// each war keeps a score from land held, clean wins, attacks thrown back and weariness; peace is proposed with terms from
// a fixed list priced in war score and answered by a sum, and held land not named goes home; the forced peace leaves
// the side ahead its held land up to its score; a country with all its land held gives in (fronts.js, terms.js,
// worldrules.js, war.js, rivals.js).
// 14: something to build, and rivals with aims (ruling 182): each province has works and forts, 0 to 3; a country keeps
// coin behind its treasury word and runs one to three projects (works, a fort, the army, a fleet), each with a cost and
// months; strength rises above the table by an army raised and works grown, 2 at most; forts take 5 a level from an
// attacker's chance, a fleet crosses open sea, a costly win sacks a level of works; the leading countries have a temper
// and an aim that move their wars, fronts, terms, treaties, calls and projects, each named on the receipt; an ambition is
// held for a time; a yearly standing, an age, and a government that falls (develop.js, tempers.js, score.js, growth.js,
// state.js, worldrules.js, war.js, rivals.js, fronts.js, terms.js, allies.js, relations.js, pressure.js).
// 15: rivals with a reason act (ruling 185): a rival at war with a clear reason (a claim, a cause the rules keep, a war
// declared on it, or the aim A greater country) presses that front every third month without the weight lead of 3, the
// reason on the receipt and the war sheet; a country given a cause for war sometimes declares, the cause on the receipt;
// and a tribute set at a peace runs the five years the peace says, in the pact itself (fronts.js, rivals.js,
// worldrules.js, terms.js, pacts.js, promises.js).
export const RULES = 15;

/** A roll's name: the same name always draws the same number in the same game. */
export const drawKey = ({ turn, mission, checkpoint = "main", person = "-" }) => `${turn}:${mission}:${checkpoint}:${person}`;

const whole = (n, what) => {
  if (!Number.isInteger(n)) throw new Error(`${what} must be a whole number, not ${n}`);
  return n;
};

/**
 * The chance, out of 100, with its labelled parts. approach is [name, value] or null; parts are [label, value]
 * pairs, at most six, none of them zero. skill and difficulty are whole numbers on the same scale.
 * A part marked [label, value, "after"] counts once the chance is held at 75 (story rules 14: forts, so a fort always
 * lowers the chance shown; owner, "forts after the ceiling"); the chance never falls below 10.
 */
export const AFTER = "after";
export function chanceOf({ skill, difficulty, approach = null, parts = [] }) {
  whole(skill, "skill"); whole(difficulty, "difficulty");
  const kept = parts.filter(([, n]) => whole(n, "a modifier") !== 0);
  if (kept.length > MOST_PARTS) throw new Error(`a check takes at most ${MOST_PARTS} modifiers`);
  const base = 50 + 10 * (skill - difficulty), lean = approach ? whole(approach[1], "the approach") : 0, sum = (late) => kept.filter((p) => (p[2] === AFTER) === late).reduce((s, [, n]) => s + n, 0);
  const raw = base + lean + sum(false), last = sum(true);
  return { base, raw: raw + last, chance: Math.max(LOW, Math.min(HIGH, Math.max(LOW, raw)) + last), approach, parts: kept };
}

/** Which of the three results a roll gives at a chance. */
export const bandOf = (chance, roll) => (roll <= chance ? "clean" : roll <= chance + COSTLY ? "costly" : "failed");

/** The odds before the order, out of 100: they add up to 100 and are exactly what the check will do. */
export const odds = (chance) => ({ clean: chance, costly: Math.min(COSTLY, 100 - chance), failed: Math.max(0, 100 - chance - COSTLY) });
export const oddsLine = (chance) => { const o = odds(chance); return `clean ${o.clean} in 100, costly ${o.costly}, failed ${o.failed}`; };

/**
 * Make one check and return its beat record, all whole numbers and short words, ready to store and to replay.
 * plan: {turn, mission, checkpoint, person, who, role, skill, difficulty, approach, parts}.
 */
export function check(seed, plan) {
  const c = chanceOf(plan), key = drawKey(plan), roll = draw100(seed, key);
  return { key, who: plan.who || plan.person || "", role: plan.role || "", skill: plan.skill, difficulty: plan.difficulty, approach: c.approach, parts: c.parts, chance: c.chance, roll, band: bandOf(c.chance, roll) };
}

/** Whether a stored beat recomputes to the same chance, roll and result under these rules. */
export function replays(seed, beat) {
  const c = chanceOf(beat), roll = draw100(seed, beat.key);
  return c.chance === beat.chance && roll === beat.roll && bandOf(c.chance, roll) === beat.band;
}

const signed = (n) => (n > 0 ? `+${n}` : `${n}`);
/** The parts in words: "Marshal Ana Ruiz +8, bold +10, its own land +15". */
export const partsLine = (beat) => [...(beat.approach && beat.approach[1] ? [`${beat.approach[0]} ${signed(beat.approach[1])}`] : []), ...beat.parts.map(([l, n]) => `${l} ${signed(n)}`)].join(", ");
/** The receipt's numbers: "might 5 against 4, bold +10: chance 70; drew 83; costly". */
export const checkLine = (beat, scale = "skill") => {
  const extra = partsLine(beat);
  return `${scale} ${beat.skill} against ${beat.difficulty}${extra ? `, ${extra}` : ""}: chance ${beat.chance}; drew ${beat.roll}; ${beat.band}`;
};
