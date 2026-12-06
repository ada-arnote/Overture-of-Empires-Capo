// SPDX-License-Identifier: AGPL-3.0-or-later
// People without an AI (rules version 7): a council the rules form, advisers who speak by rule, and lives that go on.
// A council by rule. With no AI, "Form your council" seats five people the rules make: a name from the country's
// pool (names.js), two traits and a want that fit the seat, what they like and dislike the country to do, and an
// age. All of it is drawn from the game's seed and the seat, so the same game forms the same council.
// Counsel by rule. On the open event card (events.js), each adviser backs the choice that best serves the two things
// they care for (home.js), leaning bold or careful by their traits, and guarding their own place when the card is
// about them. Asked a question in their own words, the council reads it for a topic (war, peace, a treaty, money,
// order at home, the court) and answers from the same cares. No AI is asked; the reasons are the rules' own.
// Lives. Every adviser has an age: dealt at forming, or from the seed and their name for one an AI invented. Once a
// year the rules look at each: by age, some retire and a few die (a draw from the seed and their name). Their seat
// is left empty and the receipt, the gazette and the chronicle say so. An adviser at favour -1 or lower may scheme:
// a card at court (events.js) the player answers.
import { hash32, draw100 } from "./line.js";
import { CARES, caresOf } from "./home.js";
import { monthsApart } from "./relations.js";
import { seatsFor } from "./talk.js";
import { nameFor, soundsOf } from "./names.js";
import { inEra, voiceOf as eraVoice } from "./voice.js";
import { cardOf, choicesOf, leave, remember } from "./events.js";
// story rules 14: the council on what to build, and a question about building answered in building words (buildwords.js)
import { buildKindOf, buildQuotes, buildView } from "./buildwords.js";

export const LIFE = { young: 34, span: 34, year: 12, retire: 70 };
// [age from, die in 100, retire in 100]: once a year
const ODDS = [[80, 20, 40], [72, 10, 30], [65, 4, 12], [55, 2, 3], [0, 1, 0]];
// what each seat brings: traits to draw from, wants, and the moves it likes and dislikes
const SEAT = {
  war: [["bold", "proud", "blunt", "loyal", "restless", "stern"], ["a larger army", "a victory to their name", "the generals' respect"], ["WAR", "ATTACK"], ["PEACE", "GIVE"]],
  treasury: [["careful", "shrewd", "dry", "patient", "exacting", "frugal"], ["a balanced budget", "lower debts", "the bankers' trust"], ["TREATY", "PACT"], ["WAR", "TRIBUTE"]],
  foreign: [["polished", "patient", "careful", "curious", "charming", "subtle"], ["friends abroad", "a great treaty", "a seat at every table"], ["TREATY", "PACT", "PEACE"], ["WAR", "BREAK"]],
  home: [["stern", "watchful", "careful", "blunt", "tireless", "cold"], ["quiet streets", "a stronger police", "order in the provinces"], ["PEACE", "PACT"], ["WAR", "GIVE"]],
  outsider: [["outspoken", "idealistic", "restless", "witty", "stubborn", "warm"], ["a fairer country", "an end to the old ways", "to be listened to"], ["PEACE", "TREATY"], ["WAR", "TRIBUTE"]],
};
// what a seat wants in a world before the papers (voice.js "old" tier): no budget, no bankers, no police
const OLD_WANTS = { treasury: ["a full treasury", "no debts to the moneylenders", "the merchants' trust"], home: ["quiet roads", "a stronger watch", "order in the shires"] };
const ANY = [["careful", "bold", "patient", "proud", "shrewd", "warm", "blunt", "loyal"], ["a better life", "to be heard", "a quiet year"], ["PEACE", "TREATY"], ["WAR"]];
const BOLD = /\b(bold|proud|restless|blunt|outspoken|reckless|rash|fierce|ambitious|brave|hawk\w*|daring|stubborn)\b/i;
const CAREFUL = /\b(careful|cautious|prudent|patient|frugal|watchful|calm|wary|dry|subtle|exacting)\b/i;

/** An adviser's age on a date: dealt at forming (born), or drawn from the seed and their name. */
export const ageOf = (g, m, date = g.date) => Number(date.slice(0, 4)) - (Number.isInteger(m.born) ? m.born : Number(g.date.slice(0, 4)) - (LIFE.young + (hash32(g.seed, `age:${m.name}`) % LIFE.span)));

/** Five members (or those of `open` seats) made by the rules, as readCouncil returns them from an AI. */
export function rulesCouncil(g, seats, open = seats) {
  const taken = [...Object.values(g.council?.seats || {}).filter(Boolean).map((m) => m.name), ...(g.council?.former || []).map((m) => m.name)], out = {}, year = Number(g.date.slice(0, 4));
  const old = eraVoice(g).tier === "old", sounds = soundsOf(g);
  for (const [seat] of open) {
    const [traits, plain, likes, hates] = SEAT[seat] || ANY, h = (k) => hash32(g.seed, `council:${seat}:${k}:${taken.length}`), wants = (old && OLD_WANTS[seat]) || plain;
    // a name from the country's language pool, or on an invented world from its own culture's sounds (ruling 184)
    const name = nameFor(g.seed, g.player, `council:${seat}:${taken.length}`, taken, sounds); taken.push(name);
    const a = traits[h("a") % traits.length], b = traits.filter((t) => t !== a)[h("b") % (traits.length - 1)];
    out[seat] = { name, traits: `${a}, ${b}`, wants: wants[h("w") % wants.length], likes: likes.slice(0, 3), hates: hates.slice(0, 3), favour: 0, since: "", born: year - (LIFE.young + (h("age") % LIFE.span)), rules: 1 };
  }
  return out;
}

// ---- counsel ----
// how each care reads a choice's effects: a care pleased by a step of stability, treasury, mandate or friendship
const WEIGH = { order: (f) => f.s || 0, purse: (f) => f.t || 0, glory: (f) => f.m || 0, peace: (f) => sum(f.rel) - (f.cause ? 1 : 0), friends: (f) => sum(f.rel), rise: (f) => f.m || 0, means: (f) => f.t || 0 };
const sum = (o) => Object.values(o || {}).reduce((n, v) => n + v, 0);
const REASON = {
  order: [["it keeps the streets quiet", "order at home comes first"], ["it would set the streets alight", "order at home cannot take it"]],
  purse: [["it spares the treasury", "it is the cheapest road"], ["the treasury cannot bear the rest", "the money is not there"]],
  glory: [["it does the country's name good", "people will respect the country for it"], ["it would make us look weak", "the country's name would suffer"]],
  peace: [["it keeps the peace", "it makes no new enemies"], ["it courts a quarrel", "it risks a war"]],
  friends: [["our friends abroad will see it kindly", "it keeps the door open abroad"], ["it would cost us friends abroad", "our partners would not forgive it"]],
  rise: [["it serves you well", "it lifts your standing"], ["it would cost you standing", "it does you no good"]],
  means: [["it brings money into the household", "it pays"], ["it costs the household", "the household cannot afford it"]],
};
// rules version 8: advisers speak in two or three sentences, in a voice their traits give them, and answer each other
// on the card: one who backs another choice says why, in words drawn from what they care for.
const VOICES = [
  ["bold", /\b(bold|restless|reckless|rash|fierce|daring|brave|ambitious)\b/i],
  ["proud", /\b(proud|loyal|stern|stubborn)\b/i],
  ["careful", /\b(careful|cautious|prudent|patient|frugal|watchful|wary|exacting)\b/i],
  ["sharp", /\b(shrewd|dry|subtle|witty|curious|cold)\b/i],
  ["warm", /\b(warm|charming|polished|idealistic|tireless)\b/i],
  ["blunt", /\b(blunt|outspoken)\b/i],
];
export const voiceOf = (m) => VOICES.find(([, re]) => re.test(m.traits || ""))?.[0] || "plain";
// what each voice adds after its reason, by the kind of choice it backs (plan 2.5): {kind: [[sure, sure], torn]}.
// The kind comes from the choice (kindOf), so a line about acting never follows a choice to wait, nor one about
// spending a choice to save. Words only: nothing here is kept in state but as said.
const AFTER = {
  bold: {
    act: [["Waiting has never won anything.", "Act now, and let the others catch up."], "Better to choose badly than not at all."],
    wait: [["It galls me, but this is not the fight to pick.", "Save our strength for a day that matters."], "I hate to sit still, but I see nothing here worth the charge."],
    spend: [["Money is for spending, and this is worth it.", "A full treasury never won anything by sitting in a vault."], "It costs too much, but we can find more."],
    save: [["Keep the money for something worth doing.", "Coin in hand is a weapon; let us not throw it away."], "I would rather spend it on something bolder, but keep it for now."],
    yield: [["Give a little now, and take it back with interest later.", "Let them have this; we will choose the next fight."], "It sticks in my throat, but I would give way."],
    refuse: [["Let them do their worst; we will not bow.", "Give an inch here and they will want the rest."], "Standing firm may cost us, but I would stand."],
    fight: [["Strike first, and strike hard.", "They chose this. Let us finish it."], "War is a poor road, but the others are worse."],
    peace: [["Even I can see there is nothing to win here.", "Make friends now, and fight later on better ground."], "It is not my road, but I would take it."],
  },
  proud: {
    act: [["A country that does nothing is soon told what to do.", "Let it be said that we moved first."], "None of this is worthy of us, but standing still is worse."],
    wait: [["We need not answer every noise at our door.", "It is beneath us to jump at this."], "I would rather act, but not on these terms."],
    spend: [["We are not so poor that we must count every coin over this.", "Let no one say we were too mean to pay what was owed."], "I resent the cost, but our name is worth more."],
    save: [["We do not pay for what we can do without.", "Our treasury is not a purse for every hand held out."], "It is a mean choice, but not an unworthy one."],
    yield: [["Give them this, and lose nothing that matters.", "A great country can afford to be generous."], "I hate to bend, but better to bend than to break."],
    refuse: [["Others may bend; we should not.", "We were not made to take this quietly."], "None of the roads is pleasant, but bowing is the worst of them."],
    fight: [["The country's name is at stake, and I will not see it cheapened.", "We were not made to be pushed."], "I take no joy in it, but our honour asks it."],
    peace: [["A strong country can afford a kind word.", "Peace on our terms is no shame."], "I would rather we were feared, but friends will do."],
  },
  careful: {
    act: [["Here, doing nothing is the greater risk.", "We have weighed it; now it must be done, and done properly."], "I would rather wait, but I do not think we can."],
    wait: [["Let us not do anything we cannot undo.", "Patience costs nothing here, and haste would."], "I would sleep on it, if we had the night."],
    spend: [["A small cost now spares a larger one later.", "It is dear, but cheaper than what comes if we do not pay."], "I do not like the price, and I like the other roads less."],
    save: [["Every coin we keep is a coin we will need.", "The treasury is thinner than anyone at this table thinks."], "Saving is not always wise, but here it is the safer road."],
    yield: [["A little given now spares a great deal later.", "Let them have it; it buys us quiet."], "Giving way has its own dangers, but fewer."],
    refuse: [["Once we give way, they will never stop pushing.", "Better a firm line drawn now than a fight later."], "Standing firm has its risks, but giving way has more."],
    fight: [["I do not reach for arms lightly, and I reach for them now.", "If it must be war, let it be soon, while we are ready."], "I would avoid war if I could see a way; I cannot."],
    peace: [["A friend abroad is worth two armies.", "Every quarrel we avoid is one we cannot lose."], "Peace may not last, but it is worth trying."],
  },
  sharp: {
    act: [["Every day we leave it, the price goes up.", "The others will move if we do not; better it is us."], "It is not clever, but it is less foolish than sitting still."],
    wait: [["Doing nothing is the cheapest thing on offer, and the cleverest.", "Let the others make the first mistake."], "Ask me again when we know more, and I will have something wiser to say."],
    spend: [["It costs us once now, or twice later.", "It is the only choice that does not cost us twice."], "It is dear. Let us at least get our money's worth."],
    save: [["The arithmetic is not complicated.", "Anyone can spend; it takes sense to keep."], "It saves little, but little is something."],
    yield: [["Give them what they want, and let them owe us for it.", "Concede the small thing; it makes the large one easier."], "It is not a good bargain, but it is the best on the table."],
    refuse: [["They are testing us, and we should not fail the test.", "They need this quarrel less than we do; let them feel it."], "It is not clever to quarrel, only less foolish than giving way."],
    fight: [["They are weaker than they look, and we are stronger than they think.", "Better a short war now than a long one later."], "War is a costly answer, but it is an answer."],
    peace: [["Friends cost less than enemies, and pay better.", "Make peace now; it will be dearer later."], "It may not hold, but it costs little to try."],
  },
  warm: {
    act: [["People are waiting to see us do something; let us not disappoint them.", "It will be hard on some, and I will see them looked after, but it must be done."], "I wish there were a gentler way to do it."],
    wait: [["Nobody is hurt by waiting, and someone would be hurt by the rest.", "Give it time; tempers cool."], "I do not like leaving it, but I like the other roads less."],
    spend: [["Money spent on people is never wasted.", "It is a fair price for what it buys us."], "I wish it were cheaper, but people need it."],
    save: [["We must keep something by for the hard years.", "A careful hand now is a kind one later."], "I would spend it if I could, but we cannot."],
    yield: [["Meet them halfway; they will remember it.", "Generosity is the cheapest way to make a friend."], "I would give way, and hope it is remembered kindly."],
    refuse: [["We can stand firm and still be fair.", "Our people expect us to stand up for them."], "I would stand firm, but leave a door open."],
    fight: [["I hate it, but our people must be defended.", "There are things worth fighting for, and this is one."], "I wish there were another way. I do not see one."],
    peace: [["People will remember how we treated them.", "There is a kinder road here, and it is also the wiser one."], "Let us at least try to be friends."],
  },
  blunt: {
    act: [["Stop talking and do it.", "It needs doing. That is all there is to it."], "It is a poor choice, but standing still is poorer."],
    wait: [["Leave it alone.", "It is not worth our trouble. Let it pass."], "I would rather do nothing than do this badly."],
    spend: [["Pay it and be done.", "It costs what it costs. I will not dress it up."], "Too dear, but I would pay."],
    save: [["We cannot afford the rest. That is all.", "Keep the money."], "Nobody will like it, but the money is not there."],
    yield: [["Give them it. It is not worth a quarrel.", "Let them have it and move on."], "I do not like giving in, but I like the quarrel less."],
    refuse: [["No. And they know why.", "Stand firm, and say it to their face."], "Stand firm, though it will cost us."],
    fight: [["Fight. The talking is done.", "We fight. Anyone who tells you otherwise wants something from you."], "War, then. I will not pretend it is good."],
    peace: [["Shake hands and get on with it.", "Enough quarrelling. Make it up."], "It may not last. Do it anyway."],
  },
  plain: {
    act: [["Something must be done, and this is it.", "I would act, and soon."], "It is a close thing, but I would act."],
    wait: [["I would wait and see.", "There is no need to move yet."], "It is a close thing; I lean to waiting."],
    spend: [["The cost is worth it.", "I would pay."], "It is dear, but I would pay."],
    save: [["I would keep the money.", "Better to save it."], "It is close, but I would save."],
    yield: [["I would give way on this.", "Let them have it."], "It is close, but I would give way."],
    refuse: [["I would stand firm.", "We should not give way."], "It is close, but I would stand firm."],
    fight: [["I would fight.", "It has come to arms, I think."], "It is close, but I would fight."],
    peace: [["I would make friends where we can.", "Peace is the better road."], "It is close, but I would seek peace."],
  },
};
// a question with no topic in it: words that back nothing in particular, by voice
const GENERAL = {
  bold: "Pick one and stand by it.", proud: "Whatever we do, let us do it as ourselves.", careful: "There is no safe road here, only a less dangerous one.",
  sharp: "None of these is clever yet. Tell me more.", warm: "Whatever we do, let us explain it to people plainly.", blunt: "Ask me something I can answer.", plain: "I could be persuaded either way.",
};
/** The eight kinds of choice a quote can follow. */
export const KINDS = ["act", "wait", "spend", "save", "yield", "refuse", "fight", "peace"];
/** The other side of each kind: what an adviser against a course of action backs instead. */
const OPPOSITE = { act: "wait", wait: "act", spend: "save", save: "spend", yield: "refuse", refuse: "yield", fight: "peace", peace: "fight" };
/**
 * The kind of a card choice, from what it does: a war order is "fight"; a gamble is "act"; a choice worded as a
 * refusal ("Decline...", "Rebuff...") is "refuse"; the idle choice is "wait"; then standing up to someone (relations
 * lost with anyone but a partner, a cause, an incident, a demand) is "refuse"; relations bought with money "yield";
 * relations won "peace"; money spent "spend"; money kept "save"; quiet at home bought with standing "yield"; and
 * anything else that does something "act".
 */
export function kindOf(x) {
  if (!x) return "act";
  const f = (x.risk ? x.win : x.fx) || {}, rel = sum(f.rel), cross = Object.entries(f.rel || {}).some(([k, v]) => v < 0 && k !== "ally");
  if (f.war) return "fight";
  if (x.risk) return "act";
  if (/^(refuse|reject|deny|decline|rebuff|turn \S+ (down|away))\b/i.test(x.label || "")) return "refuse";
  if (x.idle || !Object.keys(f).length) return "wait";
  if (f.cause || f.incident || f.demand || cross) return "refuse";
  if (rel > 0) return (f.t || 0) < 0 ? "yield" : "peace";
  if ((f.t || 0) < 0) return "spend";
  if ((f.t || 0) > 0) return "save";
  if ((f.s || 0) > 0 && (f.m || 0) < 0) return "yield";
  return "act";
}
/** What a voice says after its reason for a kind of choice: the sure lines, or the torn one. */
export const quotesFor = (voice, kind, torn = false) => { const [sure, t] = (AFTER[voice] || AFTER.plain)[kind] || AFTER.plain.act; return torn ? [t] : sure; };
// how one adviser answers another who backs a different choice, by voice: {them} the other's name, {what} their choice, {why} the reason against
const REPLY = {
  bold: ["{them} would have us {what}, but {why}. We did not come here to flinch.", "With respect, {them} is too cautious: {why}."],
  proud: ["I cannot agree with {them}. To {what} would be beneath us, and {why}.", "{them} forgets what we owe ourselves: {why}."],
  careful: ["I would go slower than {them}. If we {what}, {why}.", "{them} means well, but {why}. I would not hurry into it."],
  sharp: ["{them} has done the sums in a hurry. If we {what}, {why}.", "The plan of {them} has one flaw: {why}."],
  warm: ["I understand {them}, truly. But if we {what}, {why}.", "{them} is not wrong to worry, but {why}."],
  blunt: ["{them} is wrong. If we {what}, {why}.", "No. Whatever {them} says, {why}."],
  plain: ["I do not agree with {them}: {why}.", "If we {what}, as {them} would, {why}."],
};
const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const WORD = (n) => (n > 0 ? "favourable" : n < 0 ? "against" : "unclear");
const pickOf = (g, label, list) => list[hash32(g.seed, label) % list.length];

/** How much an adviser likes one choice of the open card, and the care that weighs most: [score, care, sign]. */
function weigh(g, seat, m, choice, ev) {
  const cares = caresOf(g, seat, m), fx = choice.risk ? null : choice.fx, both = choice.risk ? [choice.win, choice.lose] : [fx];
  let best = ["", 0], score = 0;
  for (const k of cares) {
    const v = choice.risk ? 3 * WEIGH[k](both[0]) + 2 * WEIGH[k](both[1]) : 4 * WEIGH[k](fx);
    score += v;
    if (Math.abs(v) > Math.abs(best[1])) best = [k, v];
  }
  if (choice.risk) score += BOLD.test(m.traits) ? 3 : CAREFUL.test(m.traits) ? -3 : 0;
  if (choice.idle && CAREFUL.test(m.traits)) score += 1;
  const self = ["person", "person2"].filter((s) => ev.x[s] === seat), own = self.reduce((n, s) => n + 6 * (([choice.fx, choice.win].find(Boolean)?.fav || {})[s] || 0) - ([choice.fx, choice.win].find(Boolean)?.dismiss === s ? 12 : 0), 0);
  return { score: score + own, care: best[0], sign: Math.sign(best[1]), self: own !== 0, bold: choice.risk && BOLD.test(m.traits) };
}

/**
 * What each seated adviser says about the open event card: [{seat, name, k, label, word, text}], or [] when no card
 * is open. Their pick is the choice that scores best for their cares; the word says how sure they are of it.
 */
export function cardViews(g, geo) {
  const ev = g.event, c = ev && cardOf(ev.id);
  if (!c || !g.council || g.mode === "citizen") return [];
  const list = choicesOf(g, geo, ev), seated = Object.entries(g.council.seats).filter(([, m]) => m), used = new Set(), era = eraVoice(g);
  return seated.map(([seat, m]) => {
    const scored = list.map((x) => ({ x, w: weigh(g, seat, m, c.choices[x.k], ev) })).sort((a, b) => b.w.score - a.w.score || a.x.k - b.x.k), top = scored[0];
    if (!top) return null;
    const word = WORD(top.w.score - (scored[1]?.w.score ?? 0) >= 2 ? 1 : top.w.score < 0 ? -1 : 0);
    const why = top.w.self ? "" : top.w.bold ? ": fortune favours the bold, they say" : top.w.care ? `${top.w.sign > 0 ? ": " : ", though "}${pickOf(g, `view:${ev.id}:${seat}`, REASON[top.w.care][top.w.sign > 0 ? 0 : 1])}` : `: ${pickOf(g, `view:${ev.id}:${seat}`, word === "favourable" ? ["it does the least harm", "it is the safest road", "it leaves the fewest loose ends"] : ["it does the least harm", "nothing here touches what they care for", "they see no better road, and say so"])}`;
    const label = seatWord(g, seat);
    const voice = voiceOf(m), kind = kindOf(c.choices[top.x.k]), pool = quotesFor(voice, kind, word === "unclear"), more = [0, 1, 2].map((i) => pool[(hash32(g.seed, `voice:${ev.id}:${seat}`) + i) % pool.length]).find((q) => !used.has(q)) || pool[0];
    used.add(more);
    const third = top.w.self ? " It is their own name on the line, and they know it." : m.favour <= -2 ? " They do not look at you while they say it." : m.favour >= 2 ? " They add that they trust you to choose well." : "";
    // the full words of the choice (rules version 9): an adviser quoted alone names what they would do
    const say = top.x.full || top.x.label;
    return { seat, name: m.name, k: top.x.k, label: top.x.label, full: say, word, care: top.w.care, voice, kind, text: inEra(era, `${m.name}, your ${label}, ${top.w.self || say.includes(m.name) ? `backs "${say}"` : `would ${lower(say)}`}${why}${m.favour <= -2 ? ", though they say it coldly" : ""}.${third} In their words: "${more}"`) };
  }).filter(Boolean);
}
const lower = (s) => (s ? s[0].toLowerCase() + s.slice(1) : s);
/** A seat as it reads after "your": "interior minister", not "interior". */
export const seatWord = (g, seat) => { const w = (seatsFor(g).find(([k]) => k === seat)?.[1] || seat || "adviser").toLowerCase(); return w === "interior" ? eraVoice(g).home : w; };

/**
 * The council's quarrel over the open card, by rule: up to three replies, each from an adviser who backs one choice
 * to one who backs another, with the reason against drawn from what the first cares for. [] when all agree.
 */
export function cardDebate(g, geo) {
  const views = cardViews(g, geo), ev = g.event, c = ev && cardOf(ev.id), out = [];
  if (!c || new Set(views.map((v) => v.k)).size < 2) return out;
  const seated = Object.fromEntries(Object.entries(g.council.seats).filter(([, m]) => m)), said = new Set();
  for (const a of views) {
    if (out.length >= 3) break;
    const b = views.find((v) => v.k !== a.k && !out.some((o) => o.seat === v.seat && o.to === a.seat)), m = seated[a.seat];
    if (!b || out.some((o) => o.seat === a.seat)) continue;
    // the reason a's cares give against b's choice: the care that weighs most against it, or a plain word
    const fx = c.choices[b.k].risk ? c.choices[b.k].lose : c.choices[b.k].fx, against = caresOf(g, a.seat, m).map((k) => [k, WEIGH[k](fx)]).sort((p, q) => p[1] - q[1])[0];
    const idle = !c.choices[b.k].risk && !Object.keys(fx || {}).length;
    const plain = c.choices[b.k].risk ? ["it rests on luck, and luck is not a policy", "it is a gamble, and we cannot afford to lose it"] : idle ? ["doing nothing is a choice too, and a poor one", "waiting will not make this go away"] : ["it buys us nothing we need", "it gains us nothing worth the trouble", "it solves nothing that matters", "it costs more than it brings"];
    const pool = against && against[1] < 0 ? REASON[against[0]][1] : plain, i0 = hash32(g.seed, `deb:${ev.id}:${a.seat}`) % pool.length;
    const why = [0, 1, 2, 3].map((d) => pool[(i0 + d) % pool.length]).find((w) => !said.has(w)) || pool[i0];
    said.add(why);
    const line = pickOf(g, `debl:${ev.id}:${a.seat}`, REPLY[a.voice]).replaceAll("{them}", b.name).replaceAll("{what}", lower(b.full || b.label)).replaceAll("{why}", why);
    out.push({ seat: a.seat, name: a.name, to: b.seat, toName: b.name, text: inEra(eraVoice(g), cap(line)) });
  }
  return out;
}

/**
 * What each seated adviser would build, by rule (story rules 14): [{seat, name, kind, id, word, voice, text}], for the
 * Build sheet's "the council's view". open: the projects on offer, [{kind, id}]; atWar: the country fights.
 */
export function buildCounsel(g, geo, open = [], { atWar = false } = {}) {
  if (!g.council || g.mode === "citizen") return [];
  const used = new Set();
  return Object.entries(g.council.seats).filter(([, m]) => m).map(([seat, m]) => buildView(g, geo, { seat, m, cares: caresOf(g, seat, m), voice: voiceOf(m), label: seatWord(g, seat) }, open, atWar, used));
}

// topics a question in the player's own words may be about, what they would do to the things advisers care for, and
// the kind of choice it is (kindOf): an adviser for it speaks to that kind, one against it to the other side
const TOPICS = [
  [/\b(war|attack|invade|march|army|troops|fight|strike at)\b/i, { m: 1, t: -1, rel: { x: -1 }, cause: 1 }, "war", "fight"],
  [/\b(peace|truce|ceasefire|end the war|negotiat\w*|talks?)\b/i, { s: 1, m: -1, rel: { x: 1 } }, "peace", "peace"],
  [/\b(treaty|alliance|ally|trade|pact|friend\w*)\b/i, { t: 1, rel: { x: 1 } }, "a treaty", "peace"],
  [/\b(tax\w*|spend\w*|money|budget|loan|debt|schools?|hospitals?|roads?|build\w*)\b/i, { t: -1, s: 1 }, "spending", "spend"],
  [/\b(unrest|riot\w*|protest\w*|rebels?|police|crack ?down|streets?|order)\b/i, { s: 1, m: -1 }, "order at home", "act"],
  [/\b(dismiss|replace|sack|appoint|council|minister|court|succession|heir)\b/i, { m: 1, s: -1 }, "the court", "act"],
];
const SAYS = {
  favourable: ["{name} is for it: {why}.", "{name} would go ahead: {why}."],
  against: ["{name} is against it: {why}.", "{name} would not: {why}."],
  unclear: ["{name} cannot say yet: {why}.", "{name} sees it both ways: {why}."],
};

/**
 * The council's answer to a question in the player's own words, by rule: [{seat, name, word, text}], as readAsk
 * returns an AI's. With a card open and no topic in the question, they speak to the card.
 */
export function rulesAsk(g, geo, members, question) {
  const topic = TOPICS.find(([re]) => re.test(question || "")), views = cardViews(g, geo);
  return members.map(([seat, m]) => {
    if (!topic && views.length) { const v = views.find((x) => x.seat === seat); if (v) return { seat, name: m.name, word: v.word, text: v.text }; }
    const fx = topic ? topic[1] : { s: 0 }, cares = caresOf(g, seat, m), parts = cares.map((k) => [k, WEIGH[k](fx)]), score = parts.reduce((n, [, v]) => n + v, 0) + (topic?.[2] === "war" ? (BOLD.test(m.traits) ? 1 : CAREFUL.test(m.traits) ? -1 : 0) : 0);
    const lead = parts.slice().sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0], word = WORD(score);
    const why = lead && lead[1] ? pickOf(g, `ask:${g.turn}:${seat}:${question}`, REASON[lead[0]][lead[1] > 0 ? 0 : 1]) : `they care for ${CARES[cares[0]][0]}, and ${topic ? `${topic[2]} touches it little` : "the question does not touch it"}`;
    const kind = topic && (word === "against" ? OPPOSITE[topic[3]] : topic[3]), bk = buildKindOf(question);
    // a question about building is answered in building words: for it, the project's line; against it, keeping the coin
    const more = bk ? pickOf(g, `sayv:${g.turn}:${seat}:${question}`, buildQuotes(voiceOf(m), word === "against" ? "none" : bk, word === "unclear")) : kind ? pickOf(g, `sayv:${g.turn}:${seat}:${question}`, quotesFor(voiceOf(m), kind, word === "unclear")) : GENERAL[voiceOf(m)];
    return { seat, name: m.name, word, text: inEra(eraVoice(g), `${pickOf(g, `say:${g.turn}:${seat}:${question}`, SAYS[word]).replace("{name}", m.name).replace("{why}", why)} In their words: "${more}"`) };
  });
}

/** Two or three advisers answer each other by rule, after rulesAsk: [{seat, name, text}]. */
export function rulesAnswers(g, says) {
  return says.map((s, i) => {
    const o = says[(i + 1) % says.length];
    if (!o || o === s) return null;
    const agree = o.word === s.word, text = agree ? pickOf(g, `ans:${g.turn}:${s.seat}`, [`I agree with ${o.name}, for my own reasons.`, `${o.name} and I see this the same way, for once.`]) : pickOf(g, `ans:${g.turn}:${s.seat}`, [`${o.name} has this wrong, and will see it soon enough.`, `With respect to ${o.name}, that is not how it looks from where I sit.`, `${o.name} has not counted what it costs.`]);
    return { seat: s.seat, name: s.name, text };
  }).filter(Boolean);
}

// ---- lives ----
/**
 * Once a year, on the turn's last day `to`: each adviser ages, and by their age may retire or die (drawn from the
 * seed, their name and the year). Returns receipt lines, each with `court` for the gazette and a fact for the chronicle.
 */
export function settleLives(g, to, geo) {
  const lines = [], c = g.council, at = g.lives?.at;
  if (!c || g.mode === "citizen") return lines;
  if (!at) { g.lives = { at: to }; return lines; }
  if (monthsApart(at, to) < LIFE.year) return lines;
  g.lives = { at: to };
  const year = to.slice(0, 4);
  for (const [seat, m] of Object.entries(c.seats).sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (!m) continue;
    const age = ageOf(g, m, to), [, die, retire] = ODDS.find(([from]) => age >= from), roll = draw100(g.seed, `life:${m.name}:${year}`);
    const label = (seatsFor(g).find(([k]) => k === seat)?.[1] || seat).toLowerCase();
    if (roll <= die) {
      leave(g, seat, m, "died", to);
      remember(g, { name: m.name, role: `the late ${label}`, country: g.player, line: `died in ${year}, aged ${age}`, status: "dead" });
      lines.push({ ok: true, country: g.player, text: `${m.name}: your ${label} dies, aged ${age}; the seat is empty`, court: ["died", m.name, label, age], fact: ["died", m.name, label] });
    } else if (age >= LIFE.retire && roll <= die + retire) {
      leave(g, seat, m, "retired", to);
      remember(g, { name: m.name, role: `former ${label}`, country: g.player, line: `retired in ${year}, aged ${age}`, status: "retired" });
      lines.push({ ok: true, country: g.player, text: `${m.name}: your ${label} retires, aged ${age}; the seat is empty`, court: ["retired", m.name, label, age], fact: ["retired", m.name, label] });
    }
  }
  return lines;
}

/** The clock of lives from a save. */
export const keepLives = (s) => ({ lives: /^\d{4}-\d{2}-\d{2}$/.test(s.lives?.at || "") ? { at: s.lives.at } : undefined });
