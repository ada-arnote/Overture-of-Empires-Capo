// SPDX-License-Identifier: AGPL-3.0-or-later
// The front page of a turn the rules told (rules version 7), built on the gazette (gazette.js) and never by an AI.
// A headline, three to five stories of different lengths (the lead, the event card, the court, abroad, and a short
// item in brief), an editorial from one of the game's four papers reacting to what the player chose, and, when the
// turn closes a year, a paragraph for the year's chronicle. Every sentence comes from a template in our own words,
// drawn from the game's seed and the turn, so a turn always reads the same. It changes no fact and decides nothing.
// The year's paragraph is the one thing kept (g.annals): the log forgets turns after sixty, and the years stay.
import { hash32 } from "./line.js";
import { fillProse, placeName, theName, townName } from "./names.js";
import { gazette } from "./gazette.js";
import { papers } from "./beats.js";
import { gaugeOf, gaugeWord } from "./state.js";
import { cardOf, fillCard, fullOf } from "./events.js";
import { monthsApart, relOf } from "./relations.js";
import { warsOf } from "./worldrules.js";
import { treatyName } from "./relations.js";
import { byTier, inEra, voiceOf } from "./voice.js";
import { fallHead, projectPhrase, rankSentence, yearSentence } from "./buildwords.js";

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const list = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
const fillIn = (t, v) => cap(fillProse(t, v, ["me", "a", "b"]));

// a headline for the gravest thing told, by its kind; the first kind found in this order leads
const HEAD = [
  ["over", ["The end of {me}"]], ["reckon", ["The age ends", "The reckoning of the age"]], ["fall", ["{fall}"]], ["met", ["{me} reaches its goal", "Done: {me} has what it wanted"]], ["fell", ["{a} is gone from the map"]],
  ["war", ["War: {a} against {b}", "{a} goes to war with {b}"]], ["clean", ["{p} falls to {a}", "{a} takes {p}"]], ["costly", ["{p} taken, at a price"]], ["failed", ["{a} thrown back at {p}", "{p} holds"]],
  ["peace", ["Peace between {a} and {b}"]], ["white", ["The guns fall silent"]], ["ceded", ["{b} gives up land to {a}", "By the peace, {a} gains"]], ["formed", ["A new country: {a}"]],
  ["asks", ["{a} demands {p}"]], ["yield", ["{b} gives up {p}"]], ["refuse", ["{b} will not yield {p}"]], ["incident", ["Shots on the border at {p}"]],
  ["call", ["{a} calls {me} to arms"]], ["bloc", ["Neighbours band together"]], ["answer", ["{title}: the answer"]], ["court", ["Changes at court", "News from the court"]],
  ["card", ["{title}"]], ["unrest", ["Trouble at home"]], ["treaty", ["{a} and {b} sign"]], ["broke", ["{a} breaks with {b}"]], ["offer", ["An offer from {a}"]], ["due", ["{a} wants tribute"]],
  // story rules 14: building at home, and the year's place among nations
  ["built", ["Built in {me}", "{me} builds"]], ["lean", ["The world watches {me}"]], ["rank", ["Where {me} stands"]],
];
const QUIET = ["A quiet {span} in {me}", "All quiet in {home}", "{me} at rest"];
const STATE = ["For now {me} is {s}, its treasury {t}, its mandate {m}.", "The country stands {s}, with a treasury {t} and a mandate {m}.", "By the latest count {me} is {s}; the treasury is {t}, and the mandate {m}."];
const BRIEF = {
  spring: ["Spring sowing is under way in the provinces.", "The rivers run high with the thaw.", "The first market of the year opens in {home} under a cold sun.", "Lambing keeps the hill farms busy."],
  summer: ["The heat empties the offices of {home} by noon.", "The harvest is being brought in.", "The squares of {home} are full late into the evening.", "Holiday trains leave {home} for the coast every hour."],
  autumn: ["The markets fill with the last of the fruit.", "The first frosts come early to the hills.", "The schools of {home} open their doors for the new year.", "Fog lies on the river at {home} until noon."],
  winter: ["Snow closes the high passes.", "Coal prices are the talk of the cafés in {home}.", "The theatres of {home} are sold out for the winter season.", "Ice slows the barges on the rivers."],
};
const MARKET = [["Merchants in {home} complain that nobody is buying.", "Shops in {home} are short of goods and long on excuses.", "Pawnshops in {home} do a steady trade."], ["Prices hold steady in {home}.", "Trade in {home} is neither good nor bad.", "The shops of {home} report an ordinary month."], ["The markets of {home} are busy, and the shopkeepers cheerful.", "Money is easy in {home}, and the cafés are full.", "New shopfronts open along the main street of {home}."]];
// the same in a world's own age (voice.js): "old" is a world of criers and taverns (ancient, medieval, invented and
// undated), "early" one of broadsheets and coffee houses before the railway; a set with no early telling reads "new"
const HEAD_OLD = { white: ["The fighting stops", "Swords are sheathed"], reckon: ["The age is ended", "The reckoning of the age"], lean: ["The courts watch {me}"] };
const BRIEF_EARLY = {
  spring: BRIEF.spring, autumn: ["The markets fill with the last of the fruit.", "The first frosts come early to the hills.", "The colleges of {home} open their doors for the new year.", "Fog lies on the river at {home} until noon."],
  summer: ["The heat empties the counting houses of {home} by noon.", "The harvest is being brought in.", "The squares of {home} are full late into the evening.", "Coaches leave {home} for the coast every morning."],
  winter: ["Snow closes the high passes.", "Firewood prices are the talk of the coffee houses in {home}.", "The theatres of {home} are full for the winter season.", "Ice slows the barges on the rivers."],
};
const BRIEF_OLD = {
  spring: ["Spring sowing is under way in the shires.", "The rivers run high with the thaw.", "The first fair of the year opens in {home} under a cold sun.", "Lambing keeps the hill farms busy."],
  summer: ["The heat empties the streets of {home} by noon.", "The harvest is being brought in.", "The squares of {home} are full late into the evening.", "Carters leave {home} for the coast at every dawn."],
  autumn: ["The markets fill with the last of the fruit.", "The first frosts come early to the hills.", "Pigs are driven into the woods for the acorns.", "Fog lies on the river at {home} until noon."],
  winter: ["Snow closes the high passes.", "Firewood is the talk of the taverns in {home}.", "The great hall of {home} is lit for the midwinter feast.", "Ice slows the boats on the rivers."],
};
const MARKET_OLD = [["Stallholders in {home} complain that nobody is buying.", "The market of {home} is short of goods and long on excuses.", "The moneylenders of {home} do a steady trade."], ["Prices hold steady in {home}.", "Trade in {home} is neither good nor bad.", "The stalls of {home} report an ordinary month."], ["The market of {home} is busy, and the stallholders cheerful.", "Coin is easy in {home}, and the taverns are full.", "New stalls go up around the market cross of {home}."]];
const MARKET_EARLY = [["Merchants in {home} complain that nobody is buying.", "Shops in {home} are short of goods and long on excuses.", "The moneylenders of {home} do a steady trade."], MARKET[1], ["The markets of {home} are busy, and the shopkeepers cheerful.", "Money is easy in {home}, and the coffee houses are full.", "New shops open along the high street of {home}."]];
const LETTERS = {
  new: ["A reader in {home} asks why the trams never run on time.", "A reader writes that the parks of {home} need more benches.", "A reader asks the government to mind the price of bread."],
  early: ["A correspondent in {home} asks why the coaches never run on time.", "A correspondent writes that the parks of {home} need more benches.", "A correspondent asks the government to mind the price of bread."],
  old: ["A carter in {home} grumbles that the roads are all mud and ruts.", "Old men at the well of {home} say the winters were harder in their day.", "A baker asks the crown to mind the price of bread."],
};
const season = (iso) => ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"][Number(iso.slice(5, 7)) - 1] || "spring";

// the editorial: [stance][topic] -> templates. Stances: 0 the government's paper, 1 the opposition's, 2 the trade paper, 3 the foreign one
const ED = {
  war: [["{me} could not stand by. The war with {b} is just, and the country is behind it.", "This paper supports the government's decision to fight {b}."], ["A war with {b}, and for what? The bill will come to every house in {me}.", "The government has chosen war with {b}. It had better be right."], ["War with {b} means dear money and closed roads. Merchants are counting the cost.", "Trade with {b} stops today. Who will pay for that?"], ["{me} has gone to war with {b}. Its neighbours will remember who started it.", "The world watches {me} march on {b} with alarm."]],
  won: [["{p} is ours. The army has done what was asked of it.", "A fine day for {me}: {p} is taken."], ["{p} is taken. Now the government must hold it, and pay for it.", "Victory at {p}, they say. Ask the families what it cost."], ["New land at {p} may mean new trade, once the fighting stops.", "{p} changes hands. The traders will follow the flag, slowly."], ["{me} takes {p} by force. Its neighbours should take note.", "{p} falls to {me}, and borders that seemed settled are not."]],
  lost: [["A setback at {p}, nothing more. The army will try again.", "The army was thrown back at {p}. It will learn from it."], ["Thrown back at {p}. How many more failures will this government ask us to pay for?", "{p} held. The generals and the ministers have questions to answer."], ["The defeat at {p} cost money as well as men.", "Failure at {p} will not reassure the lenders."], ["{me}'s attack on {p} failed. Its reach is shorter than its ambition.", "The defeat at {p} shows the limits of {me}'s power."]],
  treaty: [["A treaty with {b}: patient work by the government, well rewarded.", "{me} and {b} sign, and the country is safer for it."], ["A treaty with {b}. Fine words; let us see what they are worth.", "The treaty with {b} binds us. Was anyone asked?"], ["The treaty with {b} is good for business. This paper welcomes it.", "Merchants cheer the treaty with {b}."], ["{me} and {b} close ranks. Others are left outside.", "The treaty between {me} and {b} changes the balance here."]],
  peace: [["Peace with {b}, on honourable terms. The government kept its nerve.", "The war with {b} is over, and {me} stands."], ["Peace with {b} at last. The war should never have been fought.", "Peace, and nothing gained. The opposition asks what the war was for."], ["Peace with {b} reopens the roads. Prices should fall.", "The markets rise on the news of peace with {b}."], ["Peace between {me} and {b}. For how long?", "The guns are quiet between {me} and {b}, for now."]],
  card: [["On {title}, the government's answer was “{choice}”. It was the right call.", "The government met {title} with a firm answer, “{choice}”, and a wise one."], ["On {title}, the government's answer was “{choice}”. Others would have answered better.", "On {title} the government answered “{choice}”, and has blundered again."], ["The answer to {title}, “{choice}”, will be felt in every ledger.", "On {title} the government answered “{choice}”. Count the cost before you cheer."], ["Abroad, the answer of {me} to {title}, “{choice}”, is read with interest.", "On {title}, {me} answered “{choice}”. Foreign capitals took note."]],
  // rules version 9: an earlier answer judged by how it turned out (noteOutcome): [verdict][stance]
  after: {
    worked: [["The answer to {title}, “{choice}”, has borne fruit. This paper said it would.", "Remember {title}? The government answered “{choice}”, and it worked. The critics have gone quiet."], ["On {title} the government answered “{choice}”, and it worked, we admit. Credit where it is due, this once.", "On {title} it was “{choice}”, and it has held up. Even this government gets one right now and then."], ["The answer to {title} has paid off, and the ledgers show it: “{choice}” was money well spent.", "The answer to {title}, “{choice}”, has worked out. The markets have noticed."], ["Abroad, the answer of {me} to {title}, “{choice}”, is now called shrewd.", "{me} answered {title} with “{choice}”, and capitals that doubted it have changed their tune."]],
    backfired: [["The answer to {title}, “{choice}”, has not gone as hoped. A wise government learns from it.", "On {title}, “{choice}” has not borne fruit yet. This paper asks for patience."], ["On {title} the government answered “{choice}”. It has backfired, as this paper warned it would.", "They said “{choice}” on {title}. Look where it has left us."], ["The answer to {title}, “{choice}”, has cost more than it brought. The ledgers do not lie.", "On {title} it was “{choice}”, and it has gone badly. The markets have marked the country down."], ["The answer of {me} to {title}, “{choice}”, has backfired, and its neighbours have noticed.", "Abroad, “{choice}”, the answer of {me} to {title}, is now told as a warning."]],
    mixed: [["The answer to {title}, “{choice}”, has held. Steady government is good government.", "On {title} it was “{choice}”, and things are as they were. That is no small thing."], ["On {title} the government answered “{choice}”. Nothing has come of it, for good or ill.", "On {title} it was “{choice}”: much talk, and nothing changed."], ["The answer to {title}, “{choice}”, has changed little in the ledgers either way.", "On {title} it was “{choice}”, which neither helped trade nor hurt it."], ["Abroad, the answer of {me} to {title}, “{choice}”, is already forgotten.", "{me} answered {title} with “{choice}”. Foreign capitals have stopped asking about it."]],
  },
  idle: [["The government waits and watches. Patience is a virtue.", "No rash moves this {span}. This paper approves."], ["Another {span} of drift. Does this government do anything at all?", "Questions went unanswered this {span}. The government hopes nobody noticed."], ["A {span} without surprises suits the markets.", "Business likes a quiet government, and this {span} it had one."], ["{me} keeps its head down. Its neighbours wonder what it is planning.", "{me} is quiet this {span}. Too quiet, some say abroad."]],
};
// the editorial of a world before the papers: what each of the four voices says (stances as in ED), no "this paper"
const ED_OLD = {
  war: [["The criers call the war with {b} just, and say {me} stands behind its lord.", "From the steps of the court it is cried that {me} could not stand by while {b} did as it pleased."], ["A war with {b}, and for what? The bill will come to every hearth in {me}, they say in the taverns.", "In the taverns they say the crown has chosen war with {b}, and had better be right."], ["War with {b} means dear coin and closed roads, the merchants say, and they are counting the cost.", "Trade with {b} stops today, the guild grumbles. Who will pay for that?"], ["Abroad they say {me} has gone to war with {b}, and its neighbours will remember who started it.", "Travellers say the courts abroad watch {me} march on {b} with alarm."]],
  won: [["{p} is ours, the criers call: the host has done what was asked of it.", "A fine day for {me}, cry the heralds: {p} is taken."], ["{p} is taken, they say in the taverns. Now the crown must hold it, and pay for it.", "Victory at {p}, they say. Ask the widows what it cost."], ["New land at {p} may mean new trade once the fighting stops, the merchants say.", "{p} changes hands, and the pedlars will follow the banner, slowly."], ["{me} takes {p} by force, travellers say, and its neighbours take note.", "{p} falls to {me}, and borders that seemed settled are not, say the envoys."]],
  lost: [["A setback at {p}, nothing more, cry the heralds. The host will try again.", "The criers say the host was thrown back at {p}, and will learn from it."], ["Thrown back at {p}. How many more failures will the crown ask us to pay for, they ask in the taverns.", "{p} held. The captains and the council have questions to answer, say the songs of the road."], ["The defeat at {p} cost coin as well as men, the merchants grumble.", "Failure at {p} will not reassure the moneylenders, says the guild."], ["The attack of {me} on {p} failed, travellers say: its reach is shorter than its pride.", "The envoys write home that the defeat at {p} shows the limits of {me}."]],
  treaty: [["A treaty with {b}, the criers call: patient work by the crown, well rewarded.", "{me} and {b} set their seals, cry the heralds, and the realm is safer for it."], ["A treaty with {b}: fine words, they say in the taverns. Let us see what they are worth.", "The treaty with {b} binds us, they grumble at the market. Was anyone asked?"], ["The treaty with {b} is good for trade, says the guild, and welcomes it.", "Merchants drink to the treaty with {b}."], ["{me} and {b} close ranks, the envoys write, and others are left outside.", "Abroad they say the treaty of {me} and {b} changes the balance here."]],
  peace: [["Peace with {b}, on honourable terms, cry the heralds: the crown kept its nerve.", "The war with {b} is over, the criers call, and {me} stands."], ["Peace with {b} at last, they say in the taverns: the war should never have been fought.", "Peace, and nothing gained, the songs say. What was the war for?"], ["Peace with {b} reopens the roads, the merchants say; prices should fall.", "The market cheers the news of peace with {b}."], ["Peace between {me} and {b}, the envoys write. For how long?", "Swords are sheathed between {me} and {b}, travellers say, for now."]],
  card: [["On {title}, the crown answered “{choice}”, and the heralds call it the right answer.", "The criers cry the crown's answer to {title}, “{choice}”, a firm one and a wise one."], ["On {title}, the crown answered “{choice}”. Others would have answered better, they say in the taverns.", "In the taverns they say the crown met {title} with “{choice}”, and has blundered again."], ["The answer to {title}, “{choice}”, will be felt in every purse, the merchants say.", "On {title} the crown answered “{choice}”. Count the cost before you cheer, says the guild."], ["Abroad, the answer of {me} to {title}, “{choice}”, is heard with interest.", "On {title}, {me} answered “{choice}”, and the envoys took note."]],
  after: {
    worked: [["The answer to {title}, “{choice}”, has borne fruit, cry the heralds, as they said it would.", "Remember {title}? The crown answered “{choice}”, and it worked; the grumblers have gone quiet."], ["On {title} the crown answered “{choice}”, and it worked, the taverns admit, this once.", "Even the songs of the road allow that “{choice}”, on {title}, has held up."], ["The answer to {title} has paid off, the merchants say: “{choice}” was coin well spent.", "The answer to {title}, “{choice}”, has worked out, and the market has noticed."], ["Abroad, the answer of {me} to {title}, “{choice}”, is now called shrewd.", "{me} answered {title} with “{choice}”, and courts that doubted it have changed their tune."]],
    backfired: [["The answer to {title}, “{choice}”, has not gone as hoped, the criers allow; a wise crown learns from it.", "The heralds ask for patience: “{choice}”, on {title}, has not borne fruit yet."], ["On {title} the crown answered “{choice}”. It has gone badly, as the taverns said it would.", "They said “{choice}” on {title}, the songs go. Look where it has left us."], ["The answer to {title}, “{choice}”, has cost more than it brought, the merchants say.", "On {title} it was “{choice}”, and it has gone badly; the guild counts its losses."], ["The answer of {me} to {title}, “{choice}”, has gone badly, and its neighbours have noticed.", "Abroad, “{choice}”, the answer of {me} to {title}, is now told as a warning."]],
    mixed: [["The answer to {title}, “{choice}”, has held, the criers say: steady rule is good rule.", "On {title} it was “{choice}”, and things are as they were, the heralds call. That is no small thing."], ["On {title} the crown answered “{choice}”, and nothing came of it, they say in the taverns.", "On {title} it was “{choice}”: much talk, and nothing changed, the songs go."], ["The answer to {title}, “{choice}”, has changed little in the purse either way, say the merchants.", "On {title} it was “{choice}”, which neither helped trade nor hurt it."], ["Abroad, the answer of {me} to {title}, “{choice}”, is already forgotten.", "{me} answered {title} with “{choice}”, and the envoys have stopped asking about it."]],
  },
  idle: [["The crown waits and watches, cry the heralds: patience is a virtue.", "No rash moves this {span}, and the criers call it wise."], ["Another {span} of drift, they say in the taverns. Does the crown do anything at all?", "Questions went unanswered this {span}, the songs go, and the crown hopes nobody noticed."], ["A {span} without surprises suits the market.", "Merchants like a quiet crown, and this {span} they had one."], ["{me} keeps its head down, the envoys write, and its neighbours wonder what it plans.", "{me} is quiet this {span}. Too quiet, some say abroad."]],
};
const TOPIC = ["fall", "war", "won", "lost", "peace", "treaty", "after", "card", "build", "idle"];
// story rules 14: the four papers on a government's fall, and on a project begun ({w} the project)
ED.fall = [["The government has fallen. This paper served it, and will serve the next as loyally.", "A sad day: the government falls. The country goes on."], ["At last: the government has fallen. It was rejected long before it went.", "The government is gone, and few will miss it."], ["The government falls. The markets want only to know who pays the bills now.", "A fall, a new council and a year's income lost. Merchants count the cost."], ["The government of {me} has fallen. Its neighbours wonder what comes next.", "Abroad, the fall of the government of {me} is read as a sign of weakness."]];
ED.build = [["Work begins on {w}. The government builds for the years ahead.", "This paper welcomes {w}: money spent where it lasts."], ["{w}, they say. Who will pay, and who will profit?", "The government spends on {w} while the price of bread climbs."], ["{w} will pay for itself in time, if it is finished. Merchants are watching.", "Contractors are cheered by {w}. The treasury less so."], ["{me} begins {w}. Its neighbours take note.", "Abroad, the news of {w} in {me} is read with interest."]];
ED_OLD.fall = [["The council is cast down, the criers call, and the realm goes on.", "The heralds cry that a new council sits, and bid all keep the peace."], ["The council is gone at last, they say in the taverns, and few will weep for it.", "In the taverns they drink to the fall of the council."], ["A fall, a new council and a year's rents lost, the merchants grumble.", "The guild asks who will pay the realm's debts now."], ["Abroad they say the council of {me} has fallen, and wonder what comes next.", "The envoys write home that the fall of the council shows {me} divided."]];
ED_OLD.build = [["Work begins on {w}, cry the heralds: the crown builds for the years ahead.", "The criers call {w} a gift to the realm."], ["{w}, they say in the taverns. Who will pay, and who will profit?", "The crown spends on {w} while bread grows dear, the songs go."], ["{w} will pay in time, if it is finished, the merchants say.", "The guild is glad of {w}; the purse less so."], ["{me} begins {w}, travellers say, and its neighbours take note.", "The envoys write home of {w} in {me}."]];

/** What the player did this turn that a paper would write about: [topic, values], the gravest first. */
function doneBy(g, entry, geo) {
  const me = g.player, rec = entry.receipt || [], name = (c) => geo.name(c), place = (id) => placeName(geo.place?.(id)?.name) || id;
  for (const t of TOPIC) {
    if (t === "war") { const x = rec.find((r) => r.fact?.[0] === "war" && r.fact[1] === me); if (x) return [t, { b: name(x.fact[2]) }]; }
    if (t === "won" || t === "lost") { const x = rec.find((r) => r.check && r.verb === "ATTACK" && r.country === me && ((r.check.band === "failed") === (t === "lost"))); if (x) return [t, { p: place(x.at) }]; }
    if (t === "peace") { const x = rec.find((r) => r.fact?.[0] === "peace" && r.fact.slice(1, 3).includes(me)); if (x) return [t, { b: name(x.fact[1] === me ? x.fact[2] : x.fact[1]) }]; }
    if (t === "treaty") { const x = rec.find((r) => r.fact?.[0] === "treaty" && r.fact.slice(1, 3).includes(me)); if (x) return [t, { b: name(x.fact[1] === me ? x.fact[2] : x.fact[1]) }]; }
    if (t === "after" && entry.after && cardOf(entry.after.id)) { const a = entry.after, c = cardOf(a.id); if (c.choices[a.k] && ED.after[a.v]) return [t, { title: c.short, choice: fillCard(fullOf(c, a.k, a.x), a.x, geo, g), v: a.v }]; }
    if (t === "card") { const x = rec.find((r) => r.event?.how === "done"); const c = x && cardOf(x.event.id); if (c) return [t, { title: c.short, choice: fillCard(fullOf(c, x.event.k, x.event.x), x.event.x, geo, g) }]; }
    if (t === "fall" && rec.some((r) => r.fall && (r.country || me) === me)) return [t, {}];
    if (t === "build") { const x = rec.find((r) => r.build?.how === "begin" && (r.country || me) === me); if (x) return [t, { w: projectPhrase(g, geo, x.build) }]; }
  }
  return ["idle", {}];
}
const lower = (s) => (s ? s[0].toLowerCase() + s.slice(1) : s);

/**
 * A turn's front page. Returns {paper, headline, stories: [{head, text, size}], editorial: {paper, text}, year}.
 * size is "lead", "long" or "short", for the page to set each story differently.
 */
export function frontPage(g, entry, geo) {
  const z = gazette(g, entry, geo), me = g.player, nm = geo.name(me), draw = (set, label) => set[hash32(g.seed, `front:${entry.turn}:${entry.branch || 0}:${label}`) % set.length], voice = voiceOf(g), old = voice.tier === "old";
  const home = townName(geo, geo.home?.(me), me) || nm, v0 = { me: nm, home, span: z.span };
  const items = z.items || [], mine = items.filter((x) => x.home), far = items.filter((x) => !x.home);
  const top = HEAD.map(([k, set]) => [k, set, items.find((x) => x.key === k && (x.home || !["treaty", "broke", "offer", "built", "lean", "rank", "fall"].includes(k)))]).find(([, , x]) => x);
  const fallen = (entry.receipt || []).find((r) => r.fall), vals = (x) => ({ ...v0, ...(fallen ? { fall: fallHead(g, fallen.fall.mode) } : {}), ...(x?.v || {}), ...(x?.v?.id && cardOf(x.v.id) ? { title: titleOf(g, entry, geo, x) } : {}) });
  const headline = top ? fillIn(draw((old && HEAD_OLD[top[0]]) || top[1], `head:${top[0]}`), vals(top[2])) : fillIn(draw(QUIET, "quiet"), v0);
  const s = gaugeOf(g, me, "s"), t = gaugeOf(g, me, "t"), m = gaugeOf(g, me, "m");
  const stories = [], lead = top?.[2], aside = ["card", "answer", "court"];
  // at home: what touched the player's country, and where it stands now
  const homeText = mine.filter((x) => !aside.includes(x.key)).map((x) => x.text), state = fillIn(draw(STATE, "state"), { ...v0, s: gaugeWord("s", s), t: gaugeWord("t", t), m: gaugeWord("m", m) });
  stories.push({ key: "home", head: draw(["At home", `${cap(theName(nm))} this ${z.span}`], "home"), size: homeText.length > 1 ? "long" : "short", text: [...homeText, state].join(" ") });
  // the event card: the answer given, then the one that now waits
  for (const x of mine.filter((i) => i.key === "answer" || i.key === "card")) stories.push({ key: x.key, item: x, head: x.key === "answer" ? `${titleOf(g, entry, geo, x)}: the answer` : titleOf(g, entry, geo, x), size: x.key === "answer" ? "long" : "short", text: x.key === "card" ? `${x.text} An answer is due before the next turn ends.` : x.text });
  // the court: deaths, retirements, favour won and lost
  const court = mine.filter((x) => x.key === "court");
  if (court.length) stories.push({ key: "court", head: court.some((x) => x.v?.how === "died") ? "A death at court" : draw(["At court", old ? "In the halls of the court" : "In the corridors of power"], "court"), size: court.length > 1 ? "long" : "short", text: court.map((x) => x.text).join(" ") });
  // abroad, in one roundup
  if (z.abroad.length) stories.push({ key: "abroad", head: draw(["Abroad", old ? "From the courts abroad" : "From the capitals", "The world this " + z.span], "abroad"), size: z.abroad.length > 2 ? "long" : "short", text: `${z.abroad.join(" ")}${z.more ? ` And ${z.more} lesser matter${z.more > 1 ? "s" : ""}.` : ""}` });
  // in brief: the season and the markets, to make three at least, or the beat when it was not told
  if (stories.length < 3 || (stories.length < 5 && z.colour && !stories.some((x) => x.text.includes(z.colour.slice(1, 20))))) {
    const brief = [draw(byTier(voice, { new: BRIEF, early: BRIEF_EARLY, old: BRIEF_OLD })[season(entry.to)], "season"), draw(byTier(voice, { new: MARKET, early: MARKET_EARLY, old: MARKET_OLD })[t <= 1 ? 0 : t >= 3 ? 2 : 1], "market")].map((x) => fillIn(x, v0));
    stories.push({ head: "In brief", size: "short", text: brief.join(" ") });
  }
  if (stories.length < 3) stories.push({ head: old ? "Overheard" : "Letters", size: "short", text: fillIn(draw(byTier(voice, LETTERS), "letters"), v0) });
  // the editorial, from one of the four papers by turn, on what the player did
  const ps = papers(g, geo), i = hash32(g.seed, `front:${entry.turn}:${entry.branch || 0}:paper`) % ps.length, [topic, tv] = doneBy(g, entry, geo);
  const ed = old ? ED_OLD : ED, editorial = { paper: cap(ps[i][0]), stance: ps[i][1], text: inEra(voice, fillIn(draw((topic === "after" ? ed.after[tv.v] : ed[topic])[i], `ed:${topic}`), { ...v0, ...tv })) };
  // the story that holds the headline's matter leads, under the headline
  const at = Math.max(0, stories.findIndex((x) => (lead && x.item === lead) || (lead && !aside.includes(lead.key) && (lead.home ? x.key === "home" : x.key === "abroad")) || (lead?.key === "court" && x.key === "court")));
  const first = { ...stories[at], head: headline, size: "lead" }, rest = stories.filter((_, i2) => i2 !== at);
  return { paper: cap(ps[0][0]), headline: inEra(voice, headline), stories: [first, ...rest].slice(0, 5).map(({ head, size, text }) => ({ head: inEra(voice, head), size, text: inEra(voice, text) })), editorial, year: entry.annal || "" };
}
const titleOf = (g, entry, geo, item) => { const r = (entry.receipt || []).find((x) => x.event?.id === item.v.id && x.event.said === item.text); return r ? fillCard(cardOf(r.event.id).title, r.event.x, geo, g) : cardOf(item.v.id)?.title || ""; };

// ---- how an answer turned out (rules version 9; judged against the trend from rules version 10) ----
const GS = ["s", "t", "m"];
/**
 * When the papers judge an answer, in months from the end of the turn it was given to the end of the turn that judges
 * it (from, to), and how far back before it the trend it came into is read (trend). Counted in months, not turns, since
 * cards come by the calendar month: a one-month turn and a three-month turn judge alike.
 */
export const JUDGE = { from: 2, to: 6, trend: 3 };
const dated = (t) => /^\d{4}-\d{2}-\d{2}$/.test(t?.to || "") && /^\d{4}-\d{2}-\d{2}$/.test(t?.from || "");
/**
 * After a turn closes (turn.js), once its gauges have moved: the player's gauges are kept on the entry (entry.gs), and
 * the latest answer to a card given two to six months before (JUDGE), not judged yet, is judged and kept on the entry (entry.after),
 * so the editorial can say whether it worked or backfired, and say the same thing whenever the page is read again.
 * Rules version 10: the answer is judged against how things were going before it, not by its own push alone. Each gauge
 * is carried on from where it stood by its trend a month in the months before the answer (flat when they are not known;
 * for no more months than it was measured over), plus
 * half the answer's own push (a push that merely held is not yet a success); it counts for the answer where it stands above that now, against where below. A gauge the
 * answer meant to raise counts in full; a cost it accepted counts only if it ran on past the trend; with nothing to
 * raise, stability and the mandate are read. A relation it meant to warm counts if it warmed further, or cooled. A
 * failed gamble backfired. Returns the verdict or "".
 */
export function noteOutcome(g, entry) {
  const me = g.player;
  entry.gs = GS.map((k) => gaugeOf(g, me, k));
  if (g.mode === "citizen") return "";
  const judged = new Set((g.log || []).map((t) => t.after && `${t.after.turn}:${t.after.id}`).filter(Boolean)), log = g.log || [];
  for (const t of [...log].reverse()) {
    // the window is counted in months (JUDGE), not turns, so a three-month turn and a one-month turn judge alike
    const gone = dated(t) && dated(entry) ? monthsApart(t.to, entry.to) : -1;
    if (t === entry || gone < JUDGE.from || gone > JUDGE.to) continue;
    const r = (t.receipt || []).find((x) => x.event?.how === "done" && x.event.was && cardOf(x.event.id));
    if (!r || judged.has(`${t.turn}:${r.event.id}`)) continue;
    // the trend it came into: from the earliest kept snapshot one to JUDGE.trend months before the answer's turn began
    const e = r.event, aim = e.fx || {}, was = e.was, start = dated(t) ? t.from : "";
    const back = start ? log.filter((x) => x.turn < t.turn && Array.isArray(x.gs) && dated(x) && monthsApart(x.to, start) >= 1 && monthsApart(x.to, start) <= JUDGE.trend) : [];
    const fromT = back.sort((a, b) => (a.to < b.to ? -1 : a.to > b.to ? 1 : 0))[0], from = fromT?.gs, span = fromT ? monthsApart(fromT.to, start) : 1;
    // where each gauge would stand now had things gone on as before, with half the answer's own push
    const ahead = (k, i) => { const trend = from ? (was[k] - from[i]) / span : 0; return Math.max(0, Math.min(4, was[k] + trend * Math.min(monthsApart(start || entry.to, entry.to), span) + (aim[k] || 0) / 2)); };
    const off = Object.fromEntries(GS.map((k, i) => [k, gaugeOf(g, me, k) - ahead(k, i)]));
    const up = GS.filter((k) => aim[k] > 0), down = GS.filter((k) => aim[k] < 0), warm = Object.entries(aim.rel || {}).filter(([, d]) => d > 0);
    let score = 0;
    for (const k of up) score += off[k];
    for (const k of down) score += Math.min(0, off[k] + 1);
    for (const [slot] of warm) { const c = e.x?.[slot]; if (c && Number.isInteger(was.rel?.[c])) score += Math.sign(relOf(g, me, c) - was.rel[c] - 1) / 2; }
    if (!up.length && !warm.length) score += (off.s + off.m) / 2;
    const v = e.band === "failed" || score <= -0.5 ? "backfired" : score >= 0.5 ? "worked" : "mixed";
    entry.after = { turn: t.turn, id: e.id, k: e.k, x: e.x, v };
    return v;
  }
  return "";
}

// ---- the year's chronicle ----
const YEAR = {
  open: ["{y} in {me}.", "The year {y}, as {me} lived it.", "So ended {y} for {me}."],
  war: ["It was a year of war, against {foes}.", "War marked the year: the country fought {foes}."],
  peace: ["It was a year of peace.", "No war touched the country that year."],
  land: ["It took {won} and lost {lost}.", "On the map it gained {won} and gave up {lost}."],
  // story rules 13: land taken in war is held, not owned, until a peace says whose it is
  held: ["Its armies took {held} in the war, held until a peace says whose it is.", "In the war it took {held}, to keep only if the peace allows."],
  ink: ["It signed {deals}.", "Its envoys came home with {deals}."],
  cards: ["It faced {n}{among} {titles}.", "The year brought {n}{among} {titles}."],
  court: ["At court, {court}.", "In the council, {court}."],
  // story rules 14: what it built, and its government's fall
  built: ["It finished {built}.", "Its builders finished {built}."],
  fall: ["Its government fell.", "Its government did not survive the year."],
  end: ["It ends the year {s}, its treasury {t}, its mandate {m}.", "As the year closed it stood {s}, with a treasury {t} and a mandate {m}."],
};
const count = (n, one) => (n ? `${["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][n] || n} ${one}${n > 1 ? "s" : ""}` : "none");

/**
 * After a turn closes (turn.js): when it crosses into a new year, write the year's paragraph from the turns of that
 * year, keep it in g.annals and on the entry. The same game always writes the same words.
 */
export function noteYear(g, entry, geo) {
  const y0 = Number(entry.from.slice(0, 4)), y1 = Number(entry.to.slice(0, 4));
  if (!(y1 > y0) || g.mode === "citizen") return "";
  const me = g.player, nm = geo.name(me), y = y1 - 1, turns = (g.log || []).filter((t) => Number(t.to.slice(0, 4)) === y || t === entry);
  const rec = turns.flatMap((t) => t.receipt || []), facts = rec.map((r) => r.fact).filter(Boolean), draw = (k) => YEAR[k][hash32(g.seed, `year:${y}:${k}`) % YEAR[k].length];
  // a year with one turn in it and nothing done (the first turn of a game, often) is not worth a paragraph
  if (turns.length < 2 && !facts.length && !rec.some((r) => r.event?.how === "done" || r.court)) return "";
  const foes = [...new Set([...facts.filter((f) => f[0] === "war" && f.slice(1, 3).includes(me)).map((f) => (f[1] === me ? f[2] : f[1])), ...warsOf(g, me)])].map((c) => theName(geo.name(c)));
  // story rules 13: "took" with a held tag is land taken in the war, not won; land changes owner by "gave" or "ceded"
  // (by the terms). Before rules 13, "took" changed the owner, and counts as won as it always did
  const n1 = (f) => f[3] || 1, owned = rec.filter((r) => r.fact?.[0] !== "took" || !(r.held || r.freed)).map((r) => r.fact).filter(Boolean);
  const won = owned.filter((f) => (f[0] === "took" && f[1] === me) || ((f[0] === "gave" || f[0] === "ceded") && f[2] === me)).reduce((n, f) => n + n1(f), 0);
  const lost = owned.filter((f) => ((f[0] === "took" || f[0] === "gave" || f[0] === "ceded") && f[f[0] === "took" ? 2 : 1] === me)).reduce((n, f) => n + n1(f), 0);
  const held = rec.filter((r) => r.held && r.fact?.[0] === "took" && r.fact[1] === me).length;
  const signed = facts.filter((f) => f[0] === "treaty" && f.slice(1, 3).includes(me)), kinds = [...new Set(signed.map((f) => f[3]))];
  const deals = kinds.map((k) => { const w = signed.filter((f) => f[3] === k).map((f) => theName(geo.name(f[1] === me ? f[2] : f[1]))); return w.length > 1 ? `${treatyName(k).replace(/^an? /, "").replace(/treaty$/, "treaties")} with ${list(w)}` : `${treatyName(k)} with ${w[0]}`; });
  const cards = rec.filter((r) => r.event?.how === "done").map((r) => cardOf(r.event.id)?.short).filter(Boolean);
  const court = rec.filter((r) => r.court).map((r) => `${r.court[1]} ${r.court[0] === "died" ? "died" : "retired"}`);
  const v = { y: String(y), me: nm, foes: list(foes), won: count(won, "province"), lost: count(lost, "province"), held: count(held, "province"), deals: list(deals), n: count(cards.length, "hard choice"), among: cards.length > 3 ? ", among them" : ":", titles: list(cards.slice(0, 3)), court: list(court), s: gaugeWord("s", gaugeOf(g, me, "s")), t: gaugeWord("t", gaugeOf(g, me, "t")), m: gaugeWord("m", gaugeOf(g, me, "m")) };
  // story rules 14 (buildwords.js): projects finished, the year's sum, its rank among nations and a fall
  const mineX = (r) => (r.country || me) === me, built = rec.filter((r) => r.build?.how === "done" && mineX(r)).map((r) => projectPhrase(g, geo, r.build));
  const sum = rec.filter((r) => r.year && mineX(r)).at(-1), stand = rec.filter((r) => r.standing).at(-1), fell = rec.some((r) => r.fall && mineX(r));
  v.built = list([...new Set(built)]);
  const after = [sum ? yearSentence(g, geo, me, sum.year) : "", stand ? rankSentence(g, geo, me, stand.standing, stand.standing.was ?? null) : ""].filter(Boolean);
  const parts = [draw("open"), foes.length ? draw("war") : draw("peace"), ...(won || lost ? [draw("land")] : []), ...(held ? [draw("held")] : []), ...(deals.length ? [draw("ink")] : []), ...(built.length ? [draw("built")] : []), ...(cards.length ? [draw("cards")] : []), ...(court.length ? [draw("court")] : []), ...(fell ? [draw("fall")] : []), draw("end")];
  const text = inEra(voiceOf(g), [...parts.map((p) => fillIn(p, v)), ...after].join(" "));
  entry.annal = text;
  g.annals = [...(g.annals || []).filter((a) => a.y !== y), { y, text }].slice(-40);
  return text;
}

/** The year's paragraphs from a save: whole years and short text. */
export const keepAnnals = (s) => ({ annals: (Array.isArray(s.annals) ? s.annals : []).filter((a) => a && Number.isInteger(a.y) && typeof a.text === "string").slice(-40).map((a) => ({ y: a.y, text: a.text.slice(0, 900) })) });
