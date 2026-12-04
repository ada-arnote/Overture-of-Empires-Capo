// SPDX-License-Identifier: AGPL-3.0-or-later
// Chats and scenes without an AI (rules version 7): short versions the rules write from templates in our own words,
// so a chat or a scene is never a dead end. With an AI connected, the AI writes them as before.
// A chat by rule: each country in it answers from where the rules say it stands. Asked for peace, it says what its
// peace answer would be today (war.js); asked for a treaty, what its treaty answer would be (relations.js); threatened,
// it answers by the balance of might; otherwise it answers in the tone its relations give. A person answers by the
// topic. Words only, as always: nothing said changes a fact, and the answer points to the order that would.
// A scene by rule: one of a few authored rooms for the one it is with (an adviser, an envoy, or the player alone),
// chosen by what the player hopes for and the seed, each with three choices (bold or careful) and three endings.
// The check (scenes.js) then works exactly as for a scene an AI wrote.
import { hash32 } from "./line.js";
import { fillProse, theName } from "./names.js";
import { reason } from "./answers.js";
import { relOf, relWord, treatyAnswer } from "./relations.js";
import { peaceAnswer, strengthOf } from "./war.js";
import { atWar, treatyOf } from "./worldrules.js";

const fill = (t, v) => fillProse(t, v, ["c", "me"]);
const pick = (g, label, list) => list[hash32(g.seed, label) % list.length];
const TOPIC = [["peace", /\b(peace|truce|ceasefire|terms|stop the war|end the war)\b/i], ["alliance", /\b(alliance|ally|allies)\b/i], ["defence", /\b(defen[cs]e|protect|mutual)\b/i], ["trade", /\b(trade|treaty|deal|market|export|import|tariff)\b/i],
  ["threat", /\b(war|attack|invade|threat\w*|warn\w*|or else|regret|destroy|crush)\b/i], ["land", /\b(give|hand over|cede|province|border|land|claim)\b/i], ["help", /\b(help|aid|support|loan|money|grain)\b/i]];
export const topicOf = (text) => TOPIC.find(([, re]) => re.test(text || ""))?.[0] || "talk";

const TONE = {
  cold: ["{c} answers coldly: there is little to discuss while things stand as they do.", "{c} lets it be known that it is listening, and no more."],
  cool: ["{c} answers politely and gives nothing away.", "{c} replies that it will consider what was said."],
  warm: ["{c} answers warmly: it values the friendship of {me}.", "{c} is glad to hear from {me} and says so."],
};
const SAY = {
  peaceYes: ["{c} says it is ready to talk peace. An order for peace, given from the card of any of its provinces, would be accepted today.", "{c} is tired of this war and would hear terms. Propose peace, and the answer would be yes."],
  peaceNo: ["{c} says it is not ready for peace: {why}.", "{c} will not stop yet: {why}."],
  treatyYes: ["{c} would sign {k} with {me} today. Propose it from the card of any of its provinces.", "{c} is open to {k}, and says the papers can be drawn up."],
  treatyNo: ["{c} is not ready for {k}: {why}.", "{c} declines to talk of {k} for now: {why}."],
  has: ["{c} says it values the {kn} treaty it already has with {me}.", "{c} reminds {me}, warmly, that the two countries are already bound by {k}."],
  threatStrong: ["{c} is not frightened by {me}, and says so plainly.", "{c} answers the threat with one of its own."],
  threatWeak: ["{c} answers carefully. It does not want trouble with {me}.", "{c} protests, quietly, at the tone of the message from {me}."],
  warTreaty: ["{c} says there can be no treaty while the two countries are at war. Peace first.", "{c} answers that it signs no treaty with an enemy."],
  land: ["{c} will not discuss its land in a chat. A demand would have to be made openly.", "{c} says its borders are not for talking about."],
  help: ["{c} says it will see what it can do, and promises nothing.", "{c} asks what {me} would offer in return."],
};
const WHY = (parts, asker = "you", name = (c) => c) => {
  const worst = parts.filter(([, n]) => n < 0).sort((a, b) => a[1] - b[1])[0], best = parts.filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])[0];
  return worst ? reason(worst[0], worst[1], asker, name) || "nothing yet moves it to say yes" : best ? `${best[0]} is not enough yet` : "nothing yet moves it to say yes";
};
const PERSON = {
  talk: ["{p} listens, and answers with a story of their own.", "{p} nods, and asks what you really want."],
  help: ["{p} says they will help where they can, which may not be far.", "{p} asks what is in it for them."],
  threat: ["{p} goes pale at the words, and says nothing for a while.", "{p} says that words like those are easier said than taken back."],
  peace: ["{p} says peace would be welcome, and that it is not theirs to make.", "{p} says that everyone is tired of it, themselves included."],
};

/**
 * Answers to one message in a chat, by rule: [{who, text}] as readChat returns an AI's. geo gives names and might.
 */
export function rulesChat(g, geo, chat, message) {
  const me = g.player, topic = topicOf(message), n = (chat.messages || []).length, out = [], used = new Set(), asker = theName(geo.name(me));
  for (const c of chat.with.slice(0, 2)) {
    const v = { c: geo.name(c), me: geo.name(me) }, rel = relOf(g, me, c);
    // the second country in a chat does not say the first one's words: it takes the other telling when there is one
    const pickNew = (label, set) => { const i = hash32(g.seed, label) % set.length; const t = [0, 1, 2].map((d) => set[(i + d) % set.length]).find((x) => !used.has(x)) || set[i]; used.add(t); return t; };
    const say = (set) => fill(pickNew(`chat:${chat.id}:${n}:${c}:${topic}`, set), v);
    let text = "";
    if (topic === "peace" && atWar(g, me, c)) { const a = peaceAnswer(g, me, c); text = a.ok ? say(SAY.peaceYes) : fill(pickNew(`chat:${chat.id}:${n}:${c}:p`, SAY.peaceNo), { ...v, why: WHY(a.parts, asker, geo.name) }); }
    else if (["trade", "defence", "alliance"].includes(topic) && !atWar(g, me, c)) {
      const kind = topic, has = treatyOf(g, me, c), k = `${kind === "alliance" ? "an" : "a"} ${kind} treaty`;
      if (has && (has.kind === kind || (kind === "trade"))) text = fill(pickNew(`chat:${chat.id}:${n}:${c}:h`, SAY.has), { ...v, kn: has.kind, k: `${has.kind === "alliance" ? "an" : "a"} ${has.kind} treaty` });
      else { const a = treatyAnswer(g, me, c, kind, (x) => strengthOf(g, geo, x)); text = a.ok ? fill(pickNew(`chat:${chat.id}:${n}:${c}:t`, SAY.treatyYes), { ...v, k }) : fill(pickNew(`chat:${chat.id}:${n}:${c}:t`, SAY.treatyNo), { ...v, k, why: WHY(a.parts, asker, geo.name) }); }
    } else if (["trade", "defence", "alliance"].includes(topic)) text = say(SAY.warTreaty);
    else if (topic === "threat") text = say(strengthOf(g, geo, c) >= strengthOf(g, geo, me) ? SAY.threatStrong : SAY.threatWeak);
    else if (topic === "land") text = say(SAY.land);
    else if (topic === "help") text = say(SAY.help);
    else text = say(rel <= -1 ? TONE.cold : rel >= 1 ? TONE.warm : TONE.cool);
    out.push({ who: c, text: `${text} (Relations: ${relWord(rel)}.)` });
  }
  if (chat.person) out.push({ who: chat.person, text: fill(pick(g, `chat:${chat.id}:${n}:person:${topic}`, PERSON[topic] || PERSON.talk), { p: chat.person.split(",")[0].trim() }) });
  return out.slice(0, 3);
}

// ---- scenes ----
// a room: [hope it fits, title, where, intro, [[label, bold, clean, costly, failed] x3]]; {name} the one it is with, {me} the country, {c} a country
const ROOMS = {
  seat: [
    [/\b(loyal|leak|trust|betray|scheme|plot|lie|lying)\b/i, "A question of loyalty", "A small office after hours", "You have asked {name} to stay late. The lamps are lit, and both of you know why.", [
      ["Ask them straight out where they stand", true, "{name} looks you in the eye and swears loyalty. You believe it, and so do they.", "{name} answers, but takes the question as an insult. They stay, and they remember.", "{name} hears an accusation and walks out without a word."],
      ["Show them you know more than they think", true, "{name} sees the game is up and comes over to your side, for good.", "{name} gives way, but now fears you more than they trust you.", "{name} calls your bluff. You knew less than you showed."],
      ["Talk about the old days first", false, "The talk of old times softens {name}. By the end they are offering help.", "{name} relaxes, a little too much, and asks a favour in return.", "{name} is polite and closed. Nothing is learned."],
    ]],
    [/\b(money|budget|tax|pay|cost|spend|treasury)\b/i, "The numbers", "The finance office, papers everywhere", "{name} has spread the accounts across the table and is waiting for you to look.", [
      ["Order them to find the money", true, "{name} finds the money, somewhere. You decide not to ask where.", "{name} finds it, at the cost of a fight with every other office.", "{name} says there is nothing to find, and now everyone knows you asked."],
      ["Go through the accounts together", false, "Line by line, the two of you find savings. {name} is glad to be taken seriously.", "It takes all night. {name} is tired and short with you by dawn.", "The numbers are as bad as they looked, and {name} leaves in low spirits."],
      ["Promise them a free hand", true, "{name} takes the free hand and uses it well.", "{name} takes it, and others on your council feel passed over.", "{name} uses the free hand badly, and it is your name on it."],
    ]],
    [/./, "A walk in the garden", "The garden behind the government house", "You ask {name} to walk with you. The paths are quiet, and the guards keep their distance.", [
      ["Ask what they really want", false, "{name} tells you, plainly. Now you know how to keep them.", "{name} tells you, and it is more than you can give.", "{name} smiles and talks about the weather."],
      ["Offer them more say in policy", true, "{name} is delighted, and works twice as hard.", "{name} takes the offer, and the others notice.", "{name} wonders aloud what you want in return."],
      ["Just listen", false, "{name} talks for an hour. You learn more than any question would have told you.", "{name} talks, and complains, and you agree to more than you meant to.", "{name} has nothing to say to you today."],
    ]],
  ],
  country: [
    [/\b(peace|war|threat|attack|border|land)\b/i, "A hard conversation", "A borrowed room at a neutral embassy", "The envoy of {c} sits down across from you. Both of you have brought notes; neither opens them.", [
      ["Lay out what you want, without softening it", true, "The envoy takes your meaning and promises to carry it home faithfully.", "The envoy carries your meaning home, and some resentment with it.", "The envoy hears a threat and leaves early."],
      ["Ask what {c} fears", false, "The envoy answers more honestly than either of you expected.", "The envoy answers, and asks the same of you.", "The envoy says {c} fears nothing, and the talk dries up."],
      ["Offer a gesture of good faith", false, "The gesture is noticed and returned.", "The gesture is noticed, and taken as weakness by some in {c}.", "The gesture is lost in the noise."],
    ]],
    [/./, "Dinner with an envoy", "A long table at the government house", "The envoy of {c} is your guest tonight. The wine is good and the talk is careful.", [
      ["Charm them", false, "The envoy leaves charmed, and says so in the report home.", "The envoy is charmed, but drinks too much and says too much.", "The envoy is polite and unmoved."],
      ["Talk business over dessert", true, "The envoy agrees there is business to be done.", "The envoy agrees, and names a price.", "The envoy thinks business at dinner is bad manners."],
      ["Ask after their family", false, "The envoy warms to you; the evening goes on late.", "The envoy warms, and asks for a favour for a cousin.", "The envoy keeps their family out of it, firmly."],
    ]],
  ],
  self: [
    [/./, "A walk through the city", "The streets of the capital, at dusk", "You leave the guards behind for an hour and walk where nobody expects you.", [
      ["Stop and talk to people", true, "People recognise you, and are pleased. The story spreads.", "People recognise you, and some of them are angry.", "Nobody recognises you, and nobody cares."],
      ["Sit in a café and listen", false, "You hear what the country thinks. It is worth a hundred reports.", "You hear what the country thinks, and some of it hurts.", "The café talks about the price of coffee all night, and nothing else."],
      ["Visit an old friend", false, "Your old friend is glad to see you, and tells you the truth.", "Your old friend is glad, and needs money.", "Your old friend has moved away."],
    ]],
  ],
};

/** A scene written by the rules for whom it is with (sceneWith's {kind, key, name}) and what the player hopes. */
export function rulesScene(g, geo, w, hope = "") {
  const rooms = ROOMS[w.kind] || ROOMS.self, fits = rooms.filter(([re]) => re.test(hope)), list = fits.length > 1 ? fits.slice(0, -1) : fits.length ? fits : rooms;
  const [, title, where, intro, choices] = list[hash32(g.seed, `scene:${g.turn}:${w.kind}:${w.key}:${hope}`) % list.length];
  const m = w.kind === "seat" ? g.council?.seats?.[w.key] : null, v = { name: m?.name || w.name || "your guest", c: w.kind === "country" ? geo.name(w.key) : "", me: geo.name(g.player) };
  return { title, where, intro: fill(intro, v), choices: choices.map(([label, bold, clean, costly, failed], i) => ({ k: "abc"[i], label: fill(label, v), bold, ends: { clean: fill(clean, v), costly: fill(costly, v), failed: fill(failed, v) } })), rules: 1 };
}
