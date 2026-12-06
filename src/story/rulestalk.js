// SPDX-License-Identifier: AGPL-3.0-or-later
// Chats and scenes without an AI (rules version 7): short versions the rules write from templates in our own words,
// so a chat or a scene is never a dead end. With an AI connected, the AI writes them as before.
// A chat by rule: each country in it answers from where the rules say it stands. Asked for peace, it says what its
// peace answer would be today (war.js); asked for a treaty, what its treaty answer would be (relations.js); threatened,
// it answers by the balance of might; otherwise it answers in the tone its relations give. A person answers by the
// topic. Words only, as always: nothing said changes a fact, and the answer points to the order that would.
// More topics (plan 2.5): asked to join a war or send troops, a country answers from its pledge to the player and
// the war as it stands, or from the call's sum when the caller passes one (callAnswer, rules 12); asked for aid, by
// relations and its own wars; asked about a third country, from where it stands with that one; and it answers
// praise, insults, apologies, questions about its aims and a request for news, each from the facts.
// A scene by rule: one of a few authored rooms for the one it is with (an adviser, an envoy, or the player alone),
// chosen by what the player hopes for and the seed, each with three choices (bold or careful) and three endings.
// The check (scenes.js) then works exactly as for a scene an AI wrote.
import { hash32 } from "./line.js";
import { fillProse, theName } from "./names.js";
import { inEra, voiceOf } from "./voice.js";
import { reason } from "./answers.js";
import { relOf, relWord, treatyAnswer, treatyName } from "./relations.js";
import { peaceAnswer, strengthOf, truceUntil } from "./war.js";
import { atWar, treatyOf, warsOf } from "./worldrules.js";
// story rules 14: what a country builds and what it wants, from its ledger, temper and aim (buildwords.js)
import { buildAnswer, wantAnswer } from "./buildwords.js";

const fill = (t, v) => fillProse(t, v, ["c", "me", "x", "foe"]);
const pick = (g, label, list) => list[hash32(g.seed, label) % list.length];
// first match wins: joining a war comes before peace and threats, which share its words
const TOPIC = [
  ["join", /\b(join (us|our|the|this|in)\b|fight (beside|alongside|with) us|march (with|beside) us|come to our (aid|side|defen[cs]e)|call to arms|honou?r (the|your|our) (treaty|pledge|alliance|word)|stand (by|with) us in)/i],
  ["troops", /\b(troops|soldiers|regiments|legions|men[- ]at[- ]arms|warriors|send (your )?(army|armies|men|forces|ships|fleet))\b/i],
  ["peace", /\b(peace|truce|ceasefire|terms|stop the war|end the war)\b/i], ["alliance", /\b(alliance|ally|allies)\b/i], ["build", /\b(build\w*|construct\w*|projects?|fortif\w*|raising (an |your )?army|what are you making)\b/i], ["defence", /\b(defen[cs]e|protect|mutual)\b/i], ["trade", /\b(trade|treaty|deal|market|export|import|tariff)\b/i],
  ["apology", /\b(sorry|apologi[sz]\w*|forgive\w*|pardon us|we regret)\b/i],
  ["insult", /\b(fools?|cowards?|liars?|pathetic|disgrace\w*|contempt\w*|traitors?|weaklings?)\b/i],
  ["threat", /\b(war|attack|invade|threat\w*|warn\w*|or else|regret|destroy|crush)\b/i], ["land", /\b(give|hand over|cede|province|border|land|claim)\b/i],
  ["aid", /\b(help|aid|support|loan|money|grain|gold|silver|supplies|arms|food)\b/i],
  ["praise", /\b(thanks?|thank you|congratulat\w*|admire|grateful|well done|praise|honou?red)\b/i],
  ["intent", /\b(intend\w*|intentions?|plans?|aims?|ambitions?|what do you want|what are you after)\b/i],
  ["news", /\b(news|rumou?rs?|gossip|what do you hear|heard anything|what is happening)\b/i],
  ["opinion", /\b(think of|make of|your view|opinion|feel about|trust)\b/i]];
export const topicOf = (text) => TOPIC.find(([, re]) => re.test(text || ""))?.[0] || "talk";

const TONE = {
  cold: ["{c} answers coldly: there is little to discuss while things stand as they do.", "{c} lets it be known that it is listening, and no more."],
  cool: ["{c} answers politely and gives nothing away.", "{c} replies that it will consider what was said."],
  warm: ["{c} answers warmly: it values the friendship of {me}.", "{c} is glad to hear from {me} and says so."],
};
const SAY = {
  peaceYes: ["{c} says it is ready to talk peace. An order for peace, given from the card of any of its provinces, would be accepted today.", "{c} is tired of this war and would hear terms. Propose peace, and the answer would be yes."],
  peaceNo: ["{c} says it is not ready for peace: {why}.", "{c} will not stop yet: {why}."],
  treatyYes: ["{c} would sign {k} with {me} today. Propose it from the card of any of its provinces.", "{c} is open to {k}, and says the terms can be drawn up."],
  treatyNo: ["{c} is not ready for {k}: {why}.", "{c} declines to talk of {k} for now: {why}."],
  has: ["{c} says it values the {kn} treaty it already has with {me}.", "{c} reminds {me}, warmly, that the two countries are already bound by {k}."],
  threatStrong: ["{c} is not frightened by {me}, and says so plainly.", "{c} answers the threat with one of its own."],
  threatWeak: ["{c} answers carefully. It does not want trouble with {me}.", "{c} protests, quietly, at the tone of the message from {me}."],
  warTreaty: ["{c} says there can be no treaty while the two countries are at war. Peace first.", "{c} answers that it signs no treaty with an enemy."],
  land: ["{c} will not discuss its land in a chat. A demand would have to be made openly.", "{c} says its borders are not for talking about."],
  peaceNone: ["{c} reminds {me} that there is no war between them to end.", "{c} answers that the two countries are at peace already, and means to keep it so."],
  // joining a war and sending troops
  noWar: ["{c} asks which war {me} means: {me} fights no one.", "{c} answers that there is no war to join, and hopes there will not be."],
  noArmy: ["{c} asks what its soldiers would be for, since {me} fights no war.", "{c} says it keeps its soldiers at home while there is no war to send them to."],
  enemy: ["{c} answers that it is the one {me} is fighting, and will not take up arms against itself.", "{c} says it is already in this war, on the other side."],
  beside: ["{c} reminds {me} that it is already at war with {foe}, beside it.", "{c} says it is in the fight against {foe} already, and asks {me} to hold its own line."],
  callYes: ["{c} says it would answer a call to arms against {foe} today. Make the call from the war's card.", "{c} is ready to stand with {me} against {foe}, if {me} calls on it."],
  callNo: ["{c} will not join the war against {foe}: {why}.", "{c} says it is not ready to fight {foe}: {why}."],
  noPledge: ["{c} has given {me} no pledge of arms, and will not march into a war that is not its own.", "{c} answers that a trade treaty is not a promise to fight, and it made no other."],
  notBound: ["{c} says its {kn} treaty binds it to defend {me}, not to follow {me} into a war {me} began against {foe}.", "{c} answers that {me} chose this war with {foe}; its pledge covers an attack on {me}, not one by it."],
  heldBack: ["{c} keeps out of the war with {foe}: {why}.", "{c} says it cannot march on {foe}: {why}."],
  // aid
  aidEnemy: ["{c} sends no help to an enemy.", "{c} answers that it will help {me} when the war between them is over."],
  aidBusy: ["{c} says it has a war of its own to pay for, and nothing to spare.", "{c} answers that every spare hand it has is at the front."],
  aidWarm: ["{c} says it will do what a friend can, and that a treaty would make it easier to give.", "{c} answers kindly: there may be something to spare, if {me} asks through its envoys."],
  aidCold: ["{c} answers that it has nothing to spare for {me}.", "{c} asks, coldly, why it should help {me} at all."],
  help: ["{c} says it will see what it can do, and promises nothing.", "{c} asks what {me} would offer in return."],
  // words exchanged
  praise: ["{c} thanks {me} for the kind words, and returns them.", "{c} is pleased, and says so in a warm reply."],
  praiseCold: ["{c} takes the kind words, and waits to see them matched by deeds.", "{c} answers politely; kind words are not yet enough between them."],
  insult: ["{c} takes offence, and says it will remember the words.", "{c} answers that it expected no better from {me}."],
  apology: ["{c} accepts the words, and says it will judge {me} by what it does next.", "{c} hears the apology, and answers that deeds would mean more."],
  apologyNone: ["{c} says there is nothing to forgive.", "{c} answers that it holds nothing against {me}."],
  // a third country
  xWar: ["{c} is at war with {x}, and has nothing good to say of it.", "{c} answers that {x} is its enemy, and that is all it will say."],
  xTreaty: ["{c} is bound to {x} by {k}, and will hear nothing against it.", "{c} speaks of {x} as a partner, which it is: they hold {k}."],
  xWarm: ["{c} speaks well of {x}: relations between them are {w}.", "{c} says it gets on with {x}, and relations are {w}."],
  xCold: ["{c} speaks of {x} with little warmth: relations between them are {w}.", "{c} says it does not trust {x}, and relations are {w}."],
  xNone: ["{c} says it has no quarrel with {x}, and no great friendship either.", "{c} has little to say of {x}, good or bad."],
  // aims and news
  aimsWar: ["{c} says its first aim is to end its war with {x} on good terms.", "{c} answers that nothing matters to it now but the war with {x}."],
  aimsPeace: ["{c} says it wants quiet borders and good trade, and asks the same of {me}.", "{c} answers that its aims are its own, and peaceful for now."],
  newsWar: ["{c} says the talk in its capital is all of the war between {x} and {foe}.", "{c} passes on what everyone is saying: the war between {x} and {foe} goes on."],
  buildNone: ["{c} says what it builds is its own affair.", "{c} answers that it builds what any country builds, and no more."],
  newsNone: ["{c} says the talk in its capital is of the harvest and the weather, and little else.", "{c} answers that it has heard nothing worth repeating; the world is quiet."],
};
const WHY = (parts, asker = "you", name = (c) => c) => {
  const worst = parts.filter(([, n]) => n < 0).sort((a, b) => a[1] - b[1])[0], best = parts.filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])[0];
  return worst ? reason(worst[0], worst[1], asker, name) || "nothing yet moves it to say yes" : best ? `${best[0]} is not enough yet` : "nothing yet moves it to say yes";
};
const PERSON = {
  join: ["{p} says armies are not theirs to send.", "{p} answers that they would stand beside you, for what one more pair of hands is worth."],
  praise: ["{p} smiles at the kind words, and is plainly pleased.", "{p} thanks you, a little awkwardly."],
  insult: ["{p} hears the words, and does not answer them.", "{p} says that you will want them as a friend one day."],
  news: ["{p} leans in and passes on what they have heard, most of it about the court.", "{p} says the talk is of prices, quarrels and who is in favour."],
  talk: ["{p} listens, and answers with a story of their own.", "{p} nods, and asks what you really want."],
  help: ["{p} says they will help where they can, which may not be far.", "{p} asks what is in it for them."],
  threat: ["{p} goes pale at the words, and says nothing for a while.", "{p} says that words like those are easier said than taken back."],
  peace: ["{p} says peace would be welcome, and that it is not theirs to make.", "{p} says that everyone is tired of it, themselves included."],
};

/**
 * Answers to one message in a chat, by rule: [{who, text}] as readChat returns an AI's. geo gives names and might.
 */
export function rulesChat(g, geo, chat, message, { callAnswer, aimOf, intentOf } = {}) {
  const me = g.player, topic = topicOf(message), n = (chat.messages || []).length, out = [], used = new Set(), asker = theName(geo.name(me));
  // a country the message names, other than the player and the one answering: from `among` when given, else any known
  const third = (among, but = "") => {
    const all = among ? among : [...new Set([...(geo.all || []).map((id) => geo.owner(id)), ...g.wars.flatMap((w) => w.pair.split("|")), ...g.treaties.flatMap((t) => t.pair.split("|"))])];
    const low = String(message || "").toLowerCase();
    return all.filter((x) => x && x !== me && x !== but && geo.name(x)).sort((a, b) => geo.name(b).length - geo.name(a).length).find((x) => new RegExp(`\\b${geo.name(x).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(low)) || "";
  };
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
    else if (topic === "peace") text = say(SAY.peaceNone);
    else if (topic === "join" || topic === "troops") {
      const mine = warsOf(g, me), foe = third(mine) || mine[0] || "", w = { ...v, foe: foe ? geo.name(foe) : "" }, tr = treatyOf(g, me, c), war = foe && g.wars.find((x) => x.pair === [me, foe].sort().join("|"));
      const sayW = (set, more = {}) => fill(pickNew(`chat:${chat.id}:${n}:${c}:j`, set), { ...w, ...more });
      if (atWar(g, me, c)) text = sayW(SAY.enemy);
      else if (!foe) text = sayW(topic === "troops" ? SAY.noArmy : SAY.noWar);
      else if (atWar(g, c, foe)) text = sayW(SAY.beside);
      else if (callAnswer) { const a = callAnswer(g, geo, me, c, foe); text = a.ok ? sayW(SAY.callYes) : sayW(SAY.callNo, { why: WHY(a.parts || [], asker, geo.name) }); }
      else if (!tr || tr.kind === "trade") text = sayW(SAY.noPledge);
      else if (war?.by === me) text = sayW(SAY.notBound, { kn: tr.kind });
      else text = sayW(SAY.heldBack, { why: treatyOf(g, c, foe) ? `it is bound by treaty to ${geo.name(foe)} as well` : truceUntil(g, c, foe) ? `a truce with ${geo.name(foe)} holds until ${truceUntil(g, c, foe)}` : `its ${tr.kind} treaty came after the war began, and it will not reopen what was agreed then` });
    } else if (topic === "aid") text = say(atWar(g, me, c) ? SAY.aidEnemy : warsOf(g, c).length ? SAY.aidBusy : rel >= 2 ? SAY.aidWarm : rel <= -1 ? SAY.aidCold : SAY.help);
    else if (topic === "praise") text = say(rel >= 0 ? SAY.praise : SAY.praiseCold);
    else if (topic === "insult") text = say(SAY.insult);
    else if (topic === "apology") text = say(rel <= -1 || g.cause?.[`${c}>${me}`] ? SAY.apology : SAY.apologyNone);
    else if (topic === "intent") {
      // story rules 14: a tempered country says what it wants from its aim, how far along it is and its intent (aimOf, intentOf: lane A's)
      const at = warsOf(g, c)[0], want = !at && wantAnswer(g, geo, c, { count: aimOf?.(g, geo, c) || null, intent: intentOf?.(g, geo, c) || null, label: `${chat.id}:${n}` });
      text = at ? fill(pickNew(`chat:${chat.id}:${n}:${c}:i`, SAY.aimsWar), { ...v, x: geo.name(at) }) : want || say(SAY.aimsPeace);
    } else if (topic === "build") text = buildAnswer(g, geo, c, `${chat.id}:${n}`) || say(SAY.buildNone);
    else if (topic === "news") { const w = g.wars.find((x) => x.pair.includes(c)) || g.wars.at(-1), [a, b] = w ? w.pair.split("|") : []; text = w ? fill(pickNew(`chat:${chat.id}:${n}:${c}:n`, SAY.newsWar), { ...v, x: geo.name(a), foe: geo.name(b) }) : say(SAY.newsNone); }
    else if (topic === "opinion" || (topic === "talk" && third(null, c))) {
      const x = third(null, c);
      if (!x) text = say(rel <= -1 ? TONE.cold : rel >= 1 ? TONE.warm : TONE.cool);
      else {
        const has = treatyOf(g, c, x), rx = relOf(g, c, x), vx = { ...v, x: geo.name(x), w: relWord(rx), k: has ? treatyName(has.kind) : "" };
        text = fill(pickNew(`chat:${chat.id}:${n}:${c}:o`, atWar(g, c, x) ? SAY.xWar : has ? SAY.xTreaty : rx >= 1 ? SAY.xWarm : rx <= -1 ? SAY.xCold : SAY.xNone), vx);
      }
    }
    else text = say(rel <= -1 ? TONE.cold : rel >= 1 ? TONE.warm : TONE.cool);
    out.push({ who: c, text: `${inEra(voiceOf(g), text)} (Relations: ${relWord(rel)}.)` });
  }
  const said = { troops: "join", aid: "help", apology: "talk", intent: "talk", opinion: "talk", build: "talk" }[topic] || topic;
  if (chat.person) out.push({ who: chat.person, text: inEra(voiceOf(g), fill(pick(g, `chat:${chat.id}:${n}:person:${topic}`, PERSON[said] || PERSON.talk), { p: chat.person.split(",")[0].trim() })) });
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
  // in the game's era voice: a scene of 912 is in the counting room and the tavern, not the finance office and the café
  const voice = voiceOf(g), say = (t) => inEra(voice, fill(t, v));
  return { title: inEra(voice, title), where: inEra(voice, where), intro: say(intro), choices: choices.map(([label, bold, clean, costly, failed], i) => ({ k: "abc"[i], label: say(label), bold, ends: { clean: say(clean), costly: say(costly), failed: say(failed) } })), rules: 1 };
}
