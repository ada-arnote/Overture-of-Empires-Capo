// SPDX-License-Identifier: AGPL-3.0-or-later
// Events with choices, by rule (rules version 7). No AI writes them and none is needed: a deck of authored cards,
// each with a condition on what the rules keep, two or three choices and what each choice does.
// Rules version 8 widens the deck to a hundred and more cards, each told in three or more ways (the text is drawn
// from the seed when the card opens, and the result from the seed and the state when it is carried out: a second
// sentence fits the gauge the answer moved and where it stood). Storylines run over several turns: an answer may
// bring a follow-up card a few turns later (then, after), so a succession crisis, a spy affair or a border war
// grows in three to five linked cards. Some of those cards reach land through the rules already in place: a
// neighbour's demand for a province (crisis.js), a border incident (pressure.js), a push on another country's
// gauges (state.js, and from there its unrest and risings, home.js), or an order of war put before the player for
// the next turn, which they may remove. A card left unanswered never pushes a gauge below its second step.
// The draw. At the end of a turn with no card open, the rules may open one: always at the end of the first turn,
// then by the calendar month (ruling 181, story rules 12): each month a turn enters gives a draw at even odds, so a
// week inside one month gives none and a turn of six months gives six. A turn earns two cards at most; the first
// opens, and the second is owed and opens when the first has been answered, with no draw. A card that follows from
// an answer comes next, with no draw, in the month it is due, once a month has turned; a card with its own chance
// (a scheme at court) is tried before the rest. Among the cards whose condition holds and whose slots can be filled
// (a rival, a partner, an enemy, a province, a member of the council), one is drawn from the seed. A card rests
// three years after it came (fifteen months before the beta-2 review), its kin (another sickness, another flood) a
// year, and a card the player's other games have shown lately (g.lately) rests through this game's first three years.
// Every card comes only in a world whose age can tell it (deckcards.js cardFits), a follow-up as much as a fresh draw.
// The same game and turn always draw the same card.
// The answer. The player picks a choice under Actions before the next turn ends; a card left unanswered takes its
// idle choice. The rules carry it out when that turn ends and the receipt says what it changed:
//   a step of stability, treasury or mandate (state.js moves each gauge at most a step a turn, as always);
//   a step of relations with a named country; a step of a named adviser's favour (at -3 they resign);
//   a cause for war against a named country; an adviser dismissed; a named figure remembered; a card to follow.
// A choice marked with a risk is a check (check.js): skill 3 against the card's difficulty, mandate and stability
// as its parts, odds shown before the choice. Clean: it works. Costly: it works, and the treasury pays a step.
// Failed: what the card says a failure costs.
// A citizen commands nothing: no cards come in that mode. The deck can be set aside in the Game menu (g.deck false). The AI, when there is one, is told the card and the answer
// and writes around them; it decides nothing.
import { draw100, hash32 } from "./line.js";
import { check, chanceOf, oddsLine } from "./check.js";
import { gaugeOf, gaugeWord, setCause } from "./state.js";
import { relOf } from "./relations.js";
import { atWar, treatiesOf, turnKey, warsOf } from "./worldrules.js";
import { beside } from "./pressure.js";
import { fillProse, nameFor, placeName, soundsOf, townName } from "./names.js";
// story rules 13, the era voice (lane C, voice.js): cards that fit the age, names from the world's own sounds, words in its era
import { inEra, voiceOf } from "./voice.js";
import { seatsFor } from "./talk.js";
import { markMade, trimPeople } from "./people.js";
import { demandAnswer, addMonths } from "./crisis.js";
// rules version 8: more cards (deckcards.js), more ways to tell the first ones (decktexts.js), storylines (arcs.js)
import { KIN, MORE_CARDS, OLD_CARDS, cardFits } from "./deckcards.js";
import { TEXTS, SAIDS } from "./decktexts.js";
import { ARCS } from "./arcs.js";
// story rules 12: the rules' one month count (lane A, war.js)
import { monthsIn as monthsCrossed } from "./war.js";
// rules version 9: each choice's full words, naming what it acts on, for receipts, papers, advisers and typed words
import { FULL } from "./decklabels.js";
// Destiny, stage H2: cards for the arc's acts and genres (destinycards.js), drawn only in a Destiny game (destiny.js)
import { DESTINY_CARDS } from "./destinycards.js";
import { cardCounters, destinyFacts, destinyLean } from "./destiny.js";
import { castSlots } from "./destinycast.js";
import { genreOf } from "./genres.js";

export const EVENT = { chance: 50, rest: 36, kin: 12, lately: 40, kept: 60, floor: 1, most: 2 }; // chance: each month; rest, kin: months; lately: ids kept from other games; most: cards a turn earns
// story rules 12: the calendar month a day falls in, counted from year 0, as a number to compare (rests and follow-ups)
export const monthOf = (iso) => { const [y, m] = String(iso || "").split("-").map(Number); return Number.isInteger(y) && Number.isInteger(m) ? y * 12 + m - 1 : null; };
/** How many calendar months a turn enters, from its first day (g.date) to its last (to): a week inside one month enters none. The rules' one month count (war.js monthsIn). */
export const monthsIn = (g, to) => (monthOf(g.date) === null || monthOf(to) === null ? 1 : monthsCrossed(g.date, to).length);
const C = (id, when, short, title, text, choices, more = {}) => ({ id, when, short, title, text, choices, ...more });
const ch = (label, fx, said, idle = false) => ({ label, fx, said, ...(idle ? { idle: true } : {}) });
const risk = (label, diff, win, lose, said) => ({ label, risk: diff, win, lose, said }); // said: [when it works, when it fails]
const any = () => true;

// {me} the player's country, {rival} a neighbour with no treaty, {ally} a treaty partner, {foe} an enemy at war,
// {prov} a province of the player's away from its heartland, {border} one that touches the rival, {home} the heartland,
// {person} and {person2} advisers (with {seat} and {seat2} their offices), {fig} a figure the card names.
export const DECK = [
  // ---- war ----
  C("weary", any, "the war weariness", "Tired of war", "Families in {home} ask how long the war with {foe} will last. Petitions pile up at the ministries.", [
    ch("Promise an end within the year", { s: 1, m: -1 }, "{me} promises an end to the war with {foe}. The streets calm, but the promise is now a debt."),
    risk("Call for one more effort", 3, { m: 1 }, { s: -1 }, ["{home} answers the call for one more effort; volunteers queue at the depots.", "The appeal falls flat. Crowds jeer the ministers in {home}."]),
    ch("Pay the soldiers' families", { t: -1, s: 1 }, "{me} pays the soldiers' families a war allowance. The grumbling stops; the bill does not.", true),
  ]),
  C("deserters", any, "the deserters", "Deserters in {prov}", "Soldiers who walked away from the front against {foe} are hiding in the villages of {prov}. The army wants them found.", [
    ch("Pardon those who return", { s: 1, m: -1 }, "A pardon is offered in {prov}. Most of the deserters come back; the officers call it weakness."),
    ch("Hang the ringleaders", { m: 1, s: -1 }, "Three ringleaders are hanged in {prov}. The army is satisfied, and the villages are afraid."),
    ch("Look the other way", { m: -1 }, "{me} lets the matter of the deserters lie. Word of it reaches the front.", true),
  ]),
  C("profiteers", (x) => x.t <= 2, "the war profiteers", "War profiteers", "Contractors are growing rich on the war with {foe}, selling boots that fall apart in a month. {person}, your {seat}, has their names.", [
    ch("Seize their profits", { t: 1, s: -1, fav: { person: 1 } }, "The profiteers' accounts are seized. The treasury is a little fuller, and {person} is glad to have been heard."),
    ch("Make an example of one", { m: 1, t: -1 }, "One contractor stands trial in {home}. The rest suddenly find better leather."),
    ch("Let business run", { fav: { person: -1 } }, "{me} leaves the contractors alone. Soldiers write home about their boots.", true),
  ], { seat: "treasury" }),
  C("prisoner", any, "the captured officer", "An officer of {foe} is taken", "A colonel of {foe} is captured near {border}. He is talkative, well connected, and wants to go home.", [
    ch("Exchange him for our own", { rel: { foe: 1 }, s: 1, m: -1 }, "{me} exchanges the colonel for forty of its own men. Their families meet them at the station."),
    ch("Parade him in {home}", { m: 1, rel: { foe: -1 } }, "The captured colonel is shown to the crowds in {home}. {foe} calls it a disgrace."),
    risk("Question him quietly", 3, { m: 1 }, { rel: { foe: -1 } }, ["The colonel talks. What he says changes the generals' plans.", "The colonel says nothing useful, and {foe} hears how he was treated."]),
  ], { needs: ["border"] }),
  C("mediator", any, "the offer to mediate", "An offer to mediate", "{ally} offers to host talks between {me} and {foe}, at a quiet house on neutral ground.", [
    ch("Send a delegation", { rel: { foe: 1, ally: 1 }, m: -1 }, "A delegation from {me} sits down with {foe} at {ally}'s invitation. Nothing is signed, but they talk."),
    ch("Decline with thanks", { m: 1, rel: { ally: -1 } }, "{me} declines the offer of talks. {ally} is hurt; the generals are not.", true),
  ]),
  C("warloan", (x) => x.t <= 1, "the war loan", "A loan for the war", "Bankers abroad offer {me} a loan to pay for the war with {foe}. The terms are hard and the money is quick.", [
    ch("Take the loan", { t: 1, m: -1, then: "loandue" }, "{me} takes the bankers' loan. The army is paid this month, and the interest starts with the next."),
    ch("Raise a war tax", { t: 1, s: -1 }, "A war tax is raised across {me}. The money comes in, and so do the complaints."),
    ch("Make do", { m: -1 }, "{me} refuses the loan and makes do. Shortages reach the front.", true),
  ]),
  C("loandue", any, "the loan falling due", "The loan falls due", "The bankers who lent {me} money for the war want their first payment, with interest.", [
    ch("Pay in full", { t: -1, m: 1 }, "{me} pays the bankers in full. Its word is good, and its coffers lighter."),
    risk("Ask for more time", 3, {}, { m: -1, t: -1 }, ["The bankers grant more time, for a fee they keep quiet about.", "The bankers refuse, and say so in the papers. {me} pays anyway, and looks poor."]),
    ch("Stop paying", { m: -2 }, "{me} stops paying. Lenders everywhere take note.", true),
  ], { only: true }),

  // ---- the border and a rival ----
  C("smugglers", any, "the smuggling on the border", "Smugglers on the border", "Tobacco, fuel and guns move across the border with {rival} at {border}. The customs men are paid to sleep.", [
    ch("Close the crossing", { s: 1, t: -1, rel: { rival: -1 } }, "{me} closes the crossing at {border}. The smugglers move on, and so does the honest trade."),
    ch("Tax what crosses", { t: 1, m: -1 }, "{me} decides to tax what it cannot stop at {border}. The money is real; so is the scorn."),
    ch("Look away", { s: -1 }, "The smuggling at {border} goes on. The guns end up in the wrong hands.", true),
  ], { needs: ["border"] }),
  C("refugees", any, "the refugees", "Refugees at the border", "Thousands of people from {rival} wait at the border near {border}, fleeing a hard winter and harder officials.", [
    ch("Take them in", { t: -1, m: 1, rel: { rival: -1 } }, "{me} opens its border to the people of {rival}. Camps go up near {border}.", false),
    ch("Close the border", { s: 1, m: -1, rel: { rival: 1 } }, "{me} closes the border near {border}. {rival} sends quiet thanks; the press is less kind."),
    ch("Send them on", { m: -1 }, "The refugees are fed for a night and sent on. Few are proud of it.", true),
  ], { needs: ["border"] }),
  C("spy", any, "the spy", "A spy is caught", "A clerk at the ministry in {home} has been selling papers to {rival}. The police have him and his notebook.", [
    ch("Expel their diplomats", { m: 1, rel: { rival: -1 } }, "{me} expels three diplomats of {rival}. {rival} answers in kind."),
    ch("Trade him back quietly", { rel: { rival: 1 }, m: -1 }, "The spy goes home to {rival} in a closed car. No one says anything in public."),
    risk("Feed them false papers", 3, { m: 1 }, { rel: { rival: -1 }, s: -1 }, ["The spy keeps working, now for {me}. {rival} reads what {me} wants it to read.", "The trick is found out. {rival} makes a scandal of it, and the clerk's family talks to the press."]),
  ]),
  C("water", any, "the water quarrel", "A quarrel over water", "{rival} wants to dam the river that waters the fields of {border}. Farmers on both banks are watching.", [
    ch("Agree to share the water", { rel: { rival: 1 }, t: -1 }, "{me} and {rival} agree to share the river. The farmers of {border} get less than they hoped."),
    ch("Protest, and claim the river", { m: 1, rel: { rival: -1 }, cause: "rival" }, "{me} claims the river as its own and protests the dam. {rival} calls it a threat."),
    ch("Let it be", { t: -1 }, "{me} says nothing about the dam. The fields of {border} go dry in August.", true),
  ], { needs: ["border"] }),
  C("overture", any, "the overture", "A quiet overture", "An envoy of {rival} asks to see {person} privately. {rival} wants better terms with {me}, and says so.", [
    ch("Hear them out", { rel: { rival: 1 }, fav: { person: 1 }, m: -1 }, "{person} hears out the envoy of {rival}. The tone between the two capitals warms."),
    ch("Rebuff them", { m: 1, rel: { rival: -1 } }, "{me} sends the envoy of {rival} home unheard. The snub plays well with the public.", true),
  ], { seat: "foreign" }),
  C("insult", any, "the insult", "An insult in the press", "A paper in {rival} prints a cartoon of {me} as a beggar at the door. It is reprinted everywhere.", [
    risk("Demand an apology", 3, { m: 1 }, { rel: { rival: -1 }, cause: "rival" }, ["{rival} apologises through gritted teeth. Honour in {me} is satisfied.", "{rival} refuses to apologise and reprints the cartoon. Feelings run high."]),
    ch("Laugh it off", { rel: { rival: 1 }, m: -1 }, "The government of {me} laughs at the cartoon in public. {rival} looks a little foolish."),
    ch("Ignore it", { m: -1 }, "{me} says nothing about the cartoon. Its silence is read as hurt.", true),
  ]),
  C("mine", any, "the border mine", "A seam on the border", "Prospectors find copper at {border}, a few miles from {rival}. Both sides claim the hill.", [
    ch("Work it jointly", { t: 1, rel: { rival: 1 }, m: -1 }, "{me} and {rival} agree to work the copper of {border} together. Some call it a sell-out."),
    ch("Claim it all", { t: 1, rel: { rival: -1 }, cause: "rival" }, "{me} claims the whole seam at {border} and sends engineers. {rival} answers with a note of protest."),
    ch("Leave it in the ground", {}, "The copper at {border} stays where it is, for now.", true),
  ], { needs: ["border"] }),
  C("arms", any, "the arms race", "{rival} rearms", "{rival} has bought new guns and new aircraft, and its generals are talking about them a little too loudly.", [
    ch("Match them", { t: -1, m: 1 }, "{me} buys guns to match those of {rival}, and pays dearly for them."),
    ch("Seek a friend", { rel: { ally: 1 }, m: -1 }, "{me} asks {ally} what it would do if {rival} moved. The answer is warm, if vague."),
    ch("Do nothing", { m: -1 }, "{me} lets {rival} rearm. People near the border lock their doors at night.", true),
  ]),
  C("exile", any, "the exile", "An exile asks for shelter", "{fig}, a writer hunted by the government of {rival}, arrives in {home} and asks for shelter.", [
    ch("Shelter the exile", { m: 1, rel: { rival: -1 }, fig: "an exile from {rival}, sheltered in {home}" }, "{me} shelters {fig}. {rival} calls it a hostile act."),
    ch("Hand them back", { rel: { rival: 1 }, m: -1 }, "{fig} is put on a train back to {rival}. Writers in {home} sign a letter of shame."),
    ch("Let them pass through", {}, "{fig} is given a visa to go elsewhere, and goes.", true),
  ]),
  C("match", any, "the match", "A match against {rival}", "The national side of {me} plays {rival} in {home}. The whole country is watching, and so are the ministers.", [
    ch("Attend, and shake hands", { rel: { rival: 1 }, m: -1 }, "The government of {me} shakes hands with the ministers of {rival} at the match. The photograph travels well."),
    risk("Promise a win", 3, { m: 1 }, { m: -1 }, ["{me} wins the match, as promised. The crowds are in the streets until dawn.", "{me} loses the match, after promising a win. The cartoonists enjoy themselves."]),
    ch("Stay away", {}, "The ministers stay away from the match. Nobody much notices.", true),
  ]),

  // ---- a partner ----
  C("favour", any, "the partner's favour", "A partner asks a favour", "{ally} asks {me} to lend it engineers and money for a new port. It would remember the help.", [
    ch("Lend them", { t: -1, rel: { ally: 1 } }, "{me} lends {ally} engineers and money. A new port rises, and so does goodwill."),
    ch("Refuse politely", { rel: { ally: -1 } }, "{me} declines to help {ally} with its port. The reply is polite and cool.", true),
  ]),
  C("portrights", any, "the port rights", "Port rights for {ally}", "Merchants of {ally} want the right to use the docks of {prov} without paying duty.", [
    ch("Grant the rights", { t: 1, m: -1, rel: { ally: 1 } }, "Ships of {ally} may now use the docks of {prov} free of duty. Trade grows, though the dockers grumble."),
    ch("Refuse", { rel: { ally: -1 }, s: 1 }, "{me} refuses {ally} the docks of {prov}. The dockers cheer.", true),
  ]),
  C("summit", any, "the summit", "A summit with {ally}", "{ally} proposes a summit in its capital, with flags, a dinner, and a speech about friendship.", [
    ch("Go in person", { rel: { ally: 1 }, m: 1, t: -1 }, "The government of {me} goes to {ally} in person. The speeches are long and the pictures are good."),
    ch("Send {person}", { rel: { ally: 1 }, fav: { person: 1 }, m: -1 }, "{person} goes to {ally} for {me}, and comes back pleased with themselves."),
    ch("Send regrets", { rel: { ally: -1 } }, "{me} sends its regrets to {ally}. The chair stays empty.", true),
  ], { seat: "foreign" }),

  // ---- home and money ----
  C("harvest", any, "the failed harvest", "A failed harvest in {prov}", "Rain at the wrong time has ruined the harvest in {prov}. Bread prices are rising across {me}.", [
    ch("Open the state granaries", { t: -1, s: 1 }, "{me} opens its granaries. Bread in {prov} is dear, but there is bread."),
    ch("Buy grain from {ally}", { t: -1, rel: { ally: 1 } }, "{me} buys grain from {ally}. The ships arrive in time."),
    ch("Let prices find their level", { s: -1 }, "{me} lets the price of bread rise. There are queues, and then there are fights.", true),
  ]),
  C("bumper", (x) => x.t >= 2, "the good harvest", "A bumper harvest", "The barns of {prov} are full to the roof. Farmers want a good price; townspeople want cheap bread.", [
    ch("Sell it abroad", { t: 1, s: -1 }, "{me} sells its surplus grain abroad, at a good price."),
    ch("Cut the price of bread", { s: 1, t: -1 }, "Bread is cheap across {me} this winter. People remember who made it so."),
    ch("Store it", {}, "The harvest of {prov} goes into the state stores, against a bad year.", true),
  ]),
  C("strike", (x) => x.t <= 2, "the dock strike", "A strike in {prov}", "The dockers of {prov} have stopped work. Their pay has not kept up with prices, and ships are waiting offshore.", [
    ch("Meet their pay", { t: -1, s: 1 }, "{me} meets the dockers' demands. The ships unload."),
    risk("Break the strike", 3, { m: 1 }, { s: -1 }, ["The police clear the docks of {prov}. Work starts again by the end of the week.", "The police are sent into the docks of {prov}, and the strike spreads to the railways."]),
    ch("Wait them out", { t: -1 }, "{me} waits. The ships wait too, and so does the money.", true),
  ]),
  C("flood", any, "the floods", "Floods in {prov}", "The river has broken its banks in {prov}. Whole villages are under water.", [
    ch("Send money and engineers", { t: -1, s: 1 }, "{me} sends money and engineers to {prov}. The waters go down; the bridges go up."),
    ch("Send the army", { m: 1, t: -1 }, "Soldiers fill sandbags in {prov}. The pictures are good for the government."),
    ch("Leave it to the province", { m: -1 }, "{me} leaves the floods to the governor of {prov}. People there will not forget it.", true),
  ]),
  C("fever", any, "the fever", "A fever in {prov}", "A fever is spreading in the towns of {prov}. Doctors want the province closed.", [
    ch("Close the province", { t: -1, s: 1 }, "{prov} is closed to travel. The fever burns out; so does the season's trade."),
    risk("Keep the roads open", 3, { t: 1 }, { s: -1 }, ["The roads stay open and the fever passes on its own. Trade never stopped.", "The roads stay open, and the fever travels with the carts. Hospitals fill."]),
  ]),
  C("customs", (x) => x.m <= 3, "the customs bribes", "Bribes at the customs house", "An audit shows the customs house in {home} has been taking bribes for years. {person}, your {seat}, signed off the accounts.", [
    ch("Purge the customs house", { t: 1, fav: { person: -1 } }, "Forty customs men are sacked in {home}. Duties come in again; {person} is embarrassed."),
    ch("Hush it up", { m: -1, fav: { person: 1 } }, "The audit goes into a drawer. {person} is grateful; the auditors are not.", true),
  ], { seat: "treasury" }),
  C("taxreform", any, "the tax reform", "A plan to reform taxes", "{person}, your {seat}, brings a plan to tax land and lift the tax on bread. Landowners are already writing letters.", [
    ch("Pass it", { t: 1, s: -1, fav: { person: 1 } }, "The tax reform passes. The landowners fume and the treasury fills."),
    ch("Pass half of it", { s: 1, t: -1 }, "{me} lifts the tax on bread and leaves the land alone. Everyone is half pleased."),
    ch("Shelve it", { fav: { person: -1 } }, "The plan goes back to {person}'s desk, unread.", true),
  ], { seat: "treasury" }),
  C("road", (x) => x.t >= 2, "the new road", "A road to {prov}", "Engineers propose a new road from {home} to {prov}, across the hills. It would take years and a great deal of money.", [
    ch("Build it", { t: -1, m: 1 }, "Work begins on the road to {prov}. Crowds watch the first stone laid."),
    ch("Build it with {ally}'s money", { rel: { ally: 1 }, m: -1 }, "{ally} pays for the road to {prov}, and its engineers will run it."),
    ch("Leave it for now", {}, "The road to {prov} stays on paper.", true),
  ]),
  C("anniversary", (x) => x.s >= 2, "the anniversary", "The founding day", "The founding day of {me} is close. Some want a great parade in {home}; others want a quiet day and the money spent elsewhere.", [
    ch("Hold a great parade", { t: -1, m: 1 }, "The founding day parade fills {home} with flags and brass bands."),
    ch("Give everyone a day off", { s: 1, t: -1 }, "{me} marks its founding day with a holiday and nothing more. People go to the seaside."),
    ch("Carry on as usual", {}, "The founding day passes like any other.", true),
  ]),
  C("students", any, "the student march", "Students march in {home}", "Students march through {home} demanding cheaper rooms and an end to the censors. Their banners are clever and rude.", [
    ch("Hear their demands", { s: 1, m: -1 }, "Ministers meet the student leaders. The march breaks up with songs."),
    ch("Close the university", { m: 1, s: -1 }, "The university of {home} is closed for the term. The students go home angry."),
    ch("Let them march", {}, "The students march, shout, and go home. Nothing is decided.", true),
  ]),
  C("leak", any, "the leaked papers", "A paper prints secrets", "A newspaper in {home} prints letters from {person}'s office. They are embarrassing, not dangerous.", [
    ch("Shut the paper", { m: 1, s: -1 }, "The paper is shut by order. Its staff start another one by Friday."),
    ch("Let it print, and answer", { m: -1, fav: { person: -1 } }, "{me} lets the paper print and answers it in public. {person} feels hung out to dry."),
    ch("Find the leaker", { fav: { person: 1 }, s: -1 }, "A junior clerk is found and dismissed. {person} is relieved.", true),
  ]),
  C("bank", (x) => x.t <= 2, "the bank failure", "A bank fails in {home}", "The largest savings bank in {home} has closed its doors. Small savers are queuing in the rain.", [
    ch("Bail it out", { t: -1, s: 1 }, "{me} pays the bank's debts. The savers get their money back."),
    ch("Let it fall", { s: -1, m: 1 }, "The bank is allowed to fail. Prudent people approve; ruined people do not."),
  ]),
  C("gold", any, "the gold strike", "Gold in {prov}", "Gold has been found in the hills of {prov}. Every adventurer in {me} is packing a shovel.", [
    ch("Run it as a state mine", { t: 1, s: -1 }, "{me} takes the gold of {prov} for the state. The prospectors are turned back, and resent it."),
    risk("Open the hills to all", 3, { t: 1, m: 1 }, { s: -1 }, ["The gold rush to {prov} brings money and new towns.", "The gold rush to {prov} brings claim-jumpers, fights and a few rich men."]),
    ch("Sell the rights to {ally}", { t: 1, rel: { ally: 1 }, m: -1 }, "{ally} buys the rights to the gold of {prov}. The treasury is glad; the papers are not."),
    ch("Wait and see", { m: -1 }, "{me} waits, and the prospectors pour into {prov} anyway. The camps are lawless by spring.", true),
  ]),
  C("fair", (x) => x.t >= 3, "the great fair", "A great fair", "{me} is asked to host a great fair of trade and invention. Halls would rise in {home}, and visitors would come from everywhere.", [
    ch("Host it", { t: -1, m: 1, rel: { ally: 1 } }, "The great fair opens in {home}. Visitors from {ally} and beyond fill the halls."),
    ch("Decline", {}, "{me} declines to host the fair. Another country takes it.", true),
  ]),
  C("census", any, "the census", "The census", "The census shows {prov} growing fast and the old towns emptying. Seats in the assembly no longer match the people.", [
    ch("Redraw the seats", { m: 1, s: -1 }, "The seats are redrawn. The old towns protest, and the new ones cheer."),
    ch("Leave the seats as they are", { s: 1, m: -1 }, "The old seats stay. {prov} feels short-changed.", true),
  ]),

  // ---- the court ----
  C("scandal", (x) => x.m <= 3, "the scandal at court", "A scandal around {person}", "Papers in {home} say {person}, your {seat}, used office cars for a family holiday. The opposition wants a head.", [
    ch("Stand by them", { m: -1, fav: { person: 1 } }, "{me} stands by {person}. The story runs for a week, then fades."),
    ch("Dismiss them", { m: 1, dismiss: "person" }, "{person} leaves the government. The papers move on to the next story."),
    risk("Order an inquiry", 3, { m: 1 }, { m: -1, fav: { person: -1 } }, ["The inquiry clears {person} of the worst. The matter is closed.", "The inquiry finds worse than the papers did. {person} blames you for ordering it."]),
  ]),
  C("scheme", (x) => !!x.schemer, "the scheme at court", "{person} schemes", "{person}, your {seat}, has been dining with your critics. Word is they are counting votes.", [
    ch("Dismiss them", { dismiss: "person", s: -1 }, "{person} is dismissed. Their friends leave with them, slamming doors."),
    ch("Buy their loyalty", { t: -1, fav: { person: 2 } }, "{person} is given a larger budget and a better office. The dinners stop."),
    ch("Watch and wait", { m: -1 }, "{me} lets {person} go on dining. The votes are still being counted.", true),
  ], { push: 40, schemer: true }),
  C("quarrel", any, "the quarrel at court", "A quarrel at court", "{person} and {person2} have fallen out over the budget, and both say so in the corridors.", [
    ch("Side with {person}", { fav: { person: 1, person2: -1 } }, "{me} sides with {person}. {person2} sulks."),
    ch("Side with {person2}", { fav: { person: -1, person2: 1 } }, "{me} sides with {person2}. {person} takes it badly."),
    ch("Let them settle it", { m: -1 }, "{person} and {person2} go on quarrelling, in the papers now.", true),
  ]),
  C("illness", any, "the adviser's illness", "{person} falls ill", "{person}, your {seat}, is ill and asks for a month away from the office.", [
    ch("Give them leave", { fav: { person: 1 }, m: -1 }, "{person} goes to the mountains to rest, and is grateful."),
    ch("Keep them at work", { fav: { person: -1 }, m: 1 }, "{person} stays at the desk, coughing through the meetings. The work gets done.", true),
  ]),
  C("honours", (x) => x.happy, "the honours list", "{person} wants an honour", "{person}, your {seat}, has served well, and lets it be known they would like a title.", [
    ch("Grant the honour", { fav: { person: 1 }, m: -1 }, "{person} is honoured in a ceremony in {home}. Some call it vanity."),
    ch("Refuse it", { fav: { person: -1 } }, "{person} is told that service is its own reward.", true),
  ]),
  C("wedding", any, "the wedding", "A wedding at court", "{person}, your {seat}, plans to marry into a leading family of {rival}. Tongues are wagging in {home}.", [
    ch("Bless the match", { rel: { rival: 1 }, fav: { person: 1 }, m: -1 }, "{person} marries in {rival}, with the government's blessing. The two capitals send flowers."),
    ch("Forbid it", { fav: { person: -1 }, m: 1 }, "{me} makes it clear the marriage would not be welcome. {person} postpones it, bitterly.", true),
  ]),
  C("succession", (x) => x.mode !== "citizen", "the succession question", "Who comes next?", "Talk in {home} turns to who will lead {me} after you. {person}, your {seat}, is the name most often heard.", [
    ch("Name {person} your successor", { fav: { person: 2 }, s: 1, m: -1 }, "{person} is named the one to lead after you. The talk stops, and some doors close."),
    risk("Call an assembly to decide", 3, { m: 1 }, { s: -1 }, ["An assembly debates the succession and settles it as the government hoped.", "The assembly on the succession breaks into factions. Nothing is settled."]),
    ch("Silence the talk", { fav: { person: -1 } }, "{me} lets it be known the question is not open. {person} resents being passed over.", true),
  ]),
  C("governor", any, "the governor's demand", "The governor of {prov}", "{fig}, the governor of {prov}, wants the right to raise the province's own taxes and police.", [
    ch("Grant it", { s: 1, m: -1, fig: "governor of {prov}" }, "{fig} gets the powers asked for. {prov} is calmer, and less yours."),
    ch("Refuse it", { m: 1, s: -1, fig: "governor of {prov}, refused" }, "{fig} is refused, and speaks against the government in {prov}."),
    ch("Replace the governor", { t: -1, fig: "former governor of {prov}" }, "{fig} is replaced by a loyal official. The new governor needs a salary and a house.", true),
  ]),

  // ---- unrest ----
  C("petition", (x) => x.unrest, "the petition", "A petition from {prov}", "Ten thousand names from {prov} ask for lower taxes and a say in their own affairs.", [
    ch("Receive the petitioners", { s: 1, m: -1 }, "The petitioners from {prov} are received in {home}. They go home with promises."),
    ch("Arrest the organisers", { m: 1, s: -1 }, "The organisers of the petition are arrested. The names do not go away."),
    ch("Ignore it", { s: -1 }, "The petition from {prov} is filed and forgotten, except in {prov}.", true),
  ]),
  C("martyr", (x) => x.unrest, "the death in custody", "A death in custody", "A young printer from {prov} has died in a police cell. The police say he fell.", [
    ch("Open an honest inquiry", { s: 1, m: -1 }, "An inquiry into the death in {prov} is opened. The police take it as an insult."),
    risk("Stand by the police", 3, {}, { s: -1 }, ["The story of the printer fades without a fuss.", "Nobody believes the police. There are riots in {prov}."]),
  ]),
  C("strongman", (x) => x.s <= 1, "the strongman", "A general offers order", "General {fig} offers to restore order in {prov} by any means. The troops adore the general.", [
    ch("Give him the task", { s: 1, m: -1, fig: "a general sent to restore order in {prov}" }, "General {fig} is sent to {prov} to restore order, and does."),
    ch("Refuse the offer", { m: 1, s: -1 }, "{me} refuses the offer of General {fig}, who returns to barracks smiling.", true),
  ]),
];
DECK.push(...MORE_CARDS(C, ch, risk, any), ...ARCS(C, ch, risk, any), ...OLD_CARDS(C, ch, risk, any), ...DESTINY_CARDS(C, ch, risk, any));
// more ways to tell the first deck's cards and their results (deckmore.js): a card's text becomes a list
for (const c of DECK) {
  if (TEXTS[c.id]) c.text = [...[].concat(c.text), ...TEXTS[c.id]];
  for (const [k, more] of Object.entries(SAIDS[c.id] || {})) { const x = c.choices[k]; if (x && !x.risk) x.said = [...[].concat(x.said), ...[].concat(more)]; }
}
for (const c of DECK) c.choices.forEach((x, k) => { if (FULL[c.id]?.[k]) x.full = FULL[c.id][k]; });
const BY_ID = new Map(DECK.map((c) => [c.id, c]));
export const cardOf = (id) => BY_ID.get(id) || null;

const SLOTS = /\{(\w+)\}/g;
const all = (t) => [].concat(t).flat().join(" ");
const found = (text) => [...new Set(String(text).match(SLOTS) || [])].map((k) => k.slice(1, -1)).filter((k) => k !== "me" && k !== "home").map((k) => (k === "seat" ? "person" : k === "seat2" ? "person2" : k));
const fxSlots = (fx = {}) => [...Object.keys(fx.rel || {}), ...Object.keys(fx.fav || {}), ...Object.keys(fx.hit || {}), ...(fx.cause ? [fx.cause] : []), ...(fx.dismiss ? [fx.dismiss] : []), ...(fx.demand ? [fx.demand, "border"] : []), ...(fx.incident ? [fx.incident, "border"] : []), ...(fx.war ? [fx.war] : [])];
const choiceSlots = (x) => [...new Set([...found(`${x.label} ${all(x.said)}`), ...fxSlots(x.fx), ...fxSlots(x.win), ...fxSlots(x.lose)])];
// the slots a card needs filled to come at all (its title, its text, and any it asks for), and all the slots it may use
const NEEDS = new Map(DECK.map((c) => [c.id, [...new Set([...found(`${c.title} ${all(c.text)}`), ...(c.needs || [])])]]));
const USES = new Map(DECK.map((c) => [c.id, [...new Set([...NEEDS.get(c.id), ...c.choices.flatMap(choiceSlots)])]]));
const LEADS = new Set(DECK.filter((c) => c.choices.some((y) => [y.fx, y.win, y.lose].some((f) => f?.then))).map((c) => c.id));
const filled = (x, k) => x[k] !== undefined && x[k] !== "";
/** Whether a choice can be offered: every slot it names is filled (a partner to buy grain from, say). */
// a choice may hang on an earlier answer in its storyline (rules version 9): won says who won the succession
export const canChoose = (c, k, x) => !!c.choices[k] && choiceSlots(c.choices[k]).every((s) => filled(x, s)) && (!c.choices[k].won || x.won === c.choices[k].won);
/** A choice's full words with their slots, or its short label when the full words name a slot this card left empty. */
export const fullOf = (c, k, x) => { const y = c.choices[k]; return y?.full && found(y.full).every((s) => filled(x, s)) ? y.full : y?.label || ""; };
const lower = (s) => (s ? s[0].toLowerCase() + s.slice(1) : s);
const offered = (c, x) => c.choices.map((_, k) => k).filter((k) => canChoose(c, k, x));
/** The choice a card takes when it is left unanswered: its idle one, or else the last that can be offered. */
export function idleOf(c, x) {
  const i = c.choices.findIndex((y) => y.idle), list = offered(c, x);
  return i >= 0 && list.includes(i) ? i : list[list.length - 1] ?? -1;
}
// a card comes only when its slots are filled, its condition holds, and two of its choices can be offered
const fits = (c, x, g) => NEEDS.get(c.id).every((k) => filled(x, k)) && c.when(x) && offered(c, x).length >= 2 && (!g || cardFits(c, voiceOf(g)));

const seated = (g) => (g.mode !== "citizen" && g.council ? Object.entries(g.council.seats).filter(([, m]) => m) : []);
const labelOf = (g, seat) => { const w = String(seatsFor(g).find(([k]) => k === seat)?.[1] || seat || "adviser").toLowerCase(); return w === "interior" ? "interior minister" : w; }; // "your interior minister", not "your interior"

/** What the deck reads, with its slots filled for this turn from the seed: codes, province ids and seats. */
export function factsFor(g, geo, tk = turnKey(g)) {
  const me = g.player, pick = (label, list) => (list.length ? list[hash32(g.seed, `${tk}:event:${label}`) % list.length] : "");
  const near = beside(g, geo), mine = (geo.all || []).filter((id) => geo.owner(id) === me).sort(), home = geo.home?.(me);
  const foe = pick("foe", warsOf(g, me).filter((c) => geo.holds(c)).sort());
  const rival = pick("rival", [...near.keys()].filter((c) => c !== foe && geo.holds(c) && !treatiesOf(g, me).some((t) => t.with === c) && !atWar(g, me, c)));
  const ally = pick("ally", treatiesOf(g, me).map((t) => t.with).filter((c) => geo.holds(c)).sort());
  const prov = pick("prov", mine.filter((id) => id !== home).length ? mine.filter((id) => id !== home) : mine);
  const border = pick("border", (rival && near.get(rival)) || (foe && near.get(foe)) || []);
  const seats = seated(g).map(([k]) => k).sort(), person = pick("person", seats), person2 = pick("person2", seats.filter((k) => k !== person));
  const sour = seated(g).filter(([, m]) => m.favour <= -1).map(([k]) => k).sort(), schemer = pick("schemer", sour);
  const u = g.unrest?.[me];
  return {
    me, foe, rival, ally, prov: u && geo.owner(u.id) === me ? u.id : prov, border, home: home && geo.owner(home) === me ? home : mine[0] || "", person: schemer || person, person2: person2 && person2 !== schemer ? person2 : seats.find((k) => k !== (schemer || person)) || "",
    schemer, happy: seated(g).some(([k, m]) => k === (schemer || person) && m.favour >= 1),
    fig: nameFor(g.seed, me, `${tk}:fig`, [], soundsOf(g)), s: gaugeOf(g, me, "s"), t: gaugeOf(g, me, "t"), m: gaugeOf(g, me, "m"), mode: g.mode, unrest: !!u, turn: g.turn, ...destinyFacts(g),
  };
}

/** The card's words with its slots filled: names of countries, provinces and people, never codes. */
/** The words a card opened with: one of its texts, the one drawn when it opened. */
export const textOf = (c, ev) => { const list = [].concat(c.text); return list[(ev?.v || 0) % list.length]; };
/** One of a result's tellings, drawn from the seed: said may be a sentence or a list of them. */
const tellOf = (said, key, seed) => { const list = [].concat(said); return list[hash32(seed, key) % list.length]; };

// a second sentence for a result, fitted to what it moved and where that gauge stood: [effect, sign] -> {any, low, high}
const CODA = {
  "s+": { any: ["Shops open late again in {home}.", "The police have a quiet week.", "For now, people talk of other things."], low: ["After the troubles, the calm is welcome.", "It is a first steady step in a shaky year."], high: ["The country was calm already; now it is content."] },
  "s-": { any: ["Talk in the markets of {home} turns sour.", "The police double their patrols.", "Windows are broken in a few streets that night."], low: ["The country can bear little more of this.", "The streets were restless already, and this does not help."], high: ["The country is calm enough to bear it, for now."] },
  "t+": { any: ["The treasury clerks allow themselves a smile.", "The money is counted twice and banked.", "The bankers of {home} take note."], low: ["It is the first good news the treasury has had in months."], high: ["The vaults of {home} are fuller than they have been in years."] },
  "t-": { any: ["The treasury feels it.", "Somewhere a clerk crosses out a line in next year's budget.", "The bill comes due within the month."], low: ["The treasury was thin already; now it is thinner.", "The clerks warn there is little left to spend."], high: ["The treasury can afford it, this once."] },
  "m+": { any: ["The newspapers of {home} are kind for once.", "The government's friends are louder this week.", "In the cafés of {home}, people nod."], low: ["Some who doubted the government begin to think again."], high: ["Even the opposition finds little to say."] },
  "m-": { any: ["The opposition makes the most of it.", "The cartoonists of {home} have a busy week.", "Some of the government's friends go quiet."], low: ["Few now defend the government in public.", "Doubts that were whispered are now said aloud."], high: ["The government has goodwill to spend, and spends some of it."] },
  "r+": { any: ["Diplomats on both sides call it a good week.", "A dinner is planned at an embassy.", "Letters between the capitals grow warmer."] },
  "r-": { any: ["An ambassador is called in for an unhappy talk.", "The two capitals exchange stiff notes.", "Diplomats speak of a chill."] },
  "f": { any: ["At court, people notice who was listened to.", "The council talks of little else that evening.", "Some at court take note, and say nothing."] },
  "0": { any: ["Few outside the ministries notice.", "The matter is filed, and life goes on.", "The papers give it a paragraph."] },
};
/** The second sentence a result may have: drawn from the seed among those that fit, or none. */
function codaOf(g, fx, key, me) {
  const k = ["s", "t", "m"].find((n) => fx[n]), v = k ? gaugeOf(g, me, k) : 2;
  const lead = k ? `${k}${fx[k] > 0 ? "+" : "-"}` : Object.values(fx.rel || {}).some(Boolean) ? (Object.values(fx.rel).reduce((a, b) => a + b, 0) >= 0 ? "r+" : "r-") : fx.fav ? "f" : "0";
  const band = (fx[k] < 0 && v <= 1) || (fx[k] > 0 && v <= 1) ? "low" : v >= 3 ? "high" : "";
  const pool = [...CODA[lead].any, ...((band && CODA[lead][band]) || [])], n = hash32(g.seed, `${key}:coda`) % (pool.length + 2);
  return n < pool.length ? inEra(voiceOf(g), pool[n]) : ""; // two in (pool + 2) results have no second sentence
}

export function fillCard(text, x, geo, g) {
  const seat = (k) => g.council?.seats?.[k];
  const nm = (c) => (c ? geo.name(c) : ""), v = { me: nm(x.me || g.player), foe: nm(x.foe), rival: nm(x.rival), ally: nm(x.ally), prov: placeName(geo.place(x.prov)?.name) || "the provinces", border: placeName(geo.place(x.border)?.name) || "the border", home: townName(geo, x.home, x.me || g.player) || "the capital",
    person: x.names?.person || seat(x.person)?.name || "an adviser", person2: x.names?.person2 || seat(x.person2)?.name || "another adviser", seat: labelOf(g, x.person), seat2: labelOf(g, x.person2), fig: x.fig };
  return inEra(voiceOf(g), fillProse(text, v, ["me", "foe", "rival", "ally"]));
}

/**
 * The card to open at the end of this turn, with its slots, or null: {card, x, owed}, owed being the cards the turn
 * earned beyond this one (0 or 1). to: the turn's last day; without it the turn counts as one month. The same game
 * and turn always give the same.
 */
export function drawCard(g, geo, to) {
  if (g.mode === "citizen" || g.deck === false || !geo.holds(g.player)) return null;
  const tk = turnKey(g), now = monthOf(to), months = monthsIn(g, to), past = g.cards || [];
  // story rules 12: a draw for each month the turn enters (the first under the key a month's turn always used)
  let hits = 0;
  for (let i = 0; i < months; i++) if (draw100(g.seed, i ? `${tk}:event:${i}` : `${tk}:event`) <= EVENT.chance) hits++;
  const earned = Math.min(EVENT.most, (g.owed || 0) + hits), rest = (got) => (got ? { ...got, owed: Math.max(0, earned - 1) } : null);
  // a turn that turns no month, with no card owed, opens none (but the game's first card)
  if (past.length && !months && !g.owed) return null;
  const x = factsFor(g, geo, tk);
  // a follow-up comes when it is due, with no draw: the slots it kept (the same rival, the same adviser), and today's
  // facts for any it did not; when a country it names holds no land now, or a slot cannot be filled, it is dropped
  if (g.follow && (g.follow.due !== undefined && now !== null ? g.follow.due <= now : (g.follow.at ?? 0) <= g.turn)) {
    const c = cardOf(g.follow.id), y = { ...x, ...g.follow.x, s: x.s, t: x.t, m: x.m, unrest: x.unrest, turn: x.turn, mode: x.mode };
    const alive = ["foe", "rival", "ally"].every((k) => !g.follow.x[k] || geo.holds(g.follow.x[k])), seats = ["person", "person2"].every((k) => !g.follow.x[k] || g.council?.seats?.[g.follow.x[k]]);
    // the beta-2 review's tanks in 912: a follow-up came with no look at the world's age; now it must fit it too
    if (c && alive && seats && NEEDS.get(c.id).every((k) => filled(y, k)) && offered(c, y).length >= 2 && cardFits(c, voiceOf(g))) return rest({ card: c, x: y });
    delete g.follow;
  }
  // a card rests three years (a card kept by an older save, with no month, as many turns); its kin a year; and one the
  // player's other games showed lately, through this game's first three years
  const ago = (t, m, span) => (Number.isInteger(m) && now !== null ? now - m < span : g.turn - t < span);
  const begun = monthOf(g.opened || g.log?.[0]?.from || ""), early = now !== null && begun !== null && now - begun < EVENT.rest;
  const rested = (c) => past.some(([id, t, m]) => (id === c.id ? ago(t, m, EVENT.rest) : KIN.get(id) !== undefined && KIN.get(id) === KIN.get(c.id) && ago(t, m, EVENT.kin))) || (early && (g.lately || []).includes(c.id));
  // while a storyline waits for its next card, no card that would begin another is drawn
  const open = DECK.filter((c) => !c.only && !c.dest && !rested(c) && !(g.follow && LEADS.has(c.id)) && fits(c, x, g));
  if (months) for (const c of open.filter((k) => k.push)) if (draw100(g.seed, `${tk}:event:push:${c.id}`) <= c.push) return rest({ card: c, x });
  if (past.length && !earned) return null;
  // Destiny (ruling 189): in a Destiny game a month's draw is, by the genre's lean for the act, a card of the arc: weighted
  // by the genre's tone, with the cast in its slots. The receipt names it. Else the plain draw, as in any game.
  if (g.destiny?.on) {
    const G = genreOf(g.destiny.genre), lean = destinyLean(g, !!cardOf(past.at(-1)?.[0])?.hard);
    if (lean && draw100(g.seed, `${tk}:destiny:lean`) <= lean) {
      const pool = [];
      for (const c of DECK) {
        if (!c.dest || c.only || rested(c) || (g.follow && LEADS.has(c.id))) continue;
        const y = castSlots(g, c, x);
        if (y && fits(c, y, g)) pool.push([c, y, Math.max(1, Math.round((c.dw || 10) * (G.tone[c.tone] ?? 10) / 10))]);
      }
      const sum = pool.reduce((n, [, , w]) => n + w, 0);
      if (sum) {
        let at = hash32(g.seed, `${tk}:destiny:pick`) % sum;
        for (const [c, y, w] of pool) { if (at < w) return rest({ card: c, x: y }); at -= w; }
      }
    }
  }
  const plain = open.filter((c) => !c.push), card = plain.length ? plain[hash32(g.seed, `${tk}:event:pick`) % plain.length] : null;
  // a card about an office goes to the one who holds it, when that seat is filled (the Treasurer for a tax plan)
  // rules version 9: even when someone at court is scheming, so the rumours on the exchange reach the Treasurer
  if (card?.seat && card.seat !== x.person && g.council?.seats?.[card.seat]) return rest({ card, x: { ...x, person: card.seat, person2: x.person2 === card.seat ? x.person : x.person2 } });
  return rest(card ? { card, x } : null);
}

const SIGNED = (n) => (n > 0 ? `+${n}` : `${n}`);
const GAUGE = { s: "stability", t: "treasury", m: "mandate" };
/** A choice's effects in words, before it is made: "stability +1, treasury -1, relations with Chile -1". */
export function fxWords(fx, ev, geo, g) {
  const out = [];
  for (const k of ["s", "t", "m"]) if (fx[k]) out.push(`${GAUGE[k]} ${SIGNED(Math.sign(fx[k]))}`);
  for (const [slot, d] of Object.entries(fx.rel || {})) if (ev.x[slot]) out.push(`relations with ${geo.name(ev.x[slot])} ${SIGNED(d)}`);
  for (const [slot, d] of Object.entries(fx.fav || {})) out.push(`${fillCard(`{${slot}}`, ev.x, geo, g)}'s favour ${SIGNED(d)}`);
  for (const [slot, gs] of Object.entries(fx.hit || {})) if (ev.x[slot]) for (const k of ["s", "t", "m"]) if (gs[k]) out.push(`${geo.name(ev.x[slot])}'s ${GAUGE[k]} ${SIGNED(Math.sign(gs[k]))}`);
  if (fx.cause && ev.x[fx.cause]) out.push(`a cause for war against ${geo.name(ev.x[fx.cause])}`);
  if (fx.demand && ev.x[fx.demand]) out.push(`${geo.name(ev.x[fx.demand])} demands ${placeName(geo.place(ev.x.border)?.name) || "a province"} of you`);
  if (fx.incident && ev.x[fx.incident]) out.push(`a border incident with ${geo.name(ev.x[fx.incident])}`);
  if (fx.war && ev.x[fx.war]) out.push(`an order of war on ${geo.name(ev.x[fx.war])} for next turn`);
  if (fx.dismiss) out.push(`${fillCard(`{${fx.dismiss}}`, ev.x, geo, g)} leaves your council`);
  if (fx.dest) out.push(Object.entries(fx.dest).filter(([, n]) => n).map(([k, n]) => `Destiny ${k} ${SIGNED(n)}`).join(", "));
  if (fx.then) out.push(fx.after > 1 ? "more to come, in a few months" : "more to come");
  return out.join(", ") || "nothing changes";
}

/** The check a risky choice makes, before it is chosen: {plan, chance, odds}. tk: the turn it is settled in. */
export function eventPlan(g, ev, k, tk = turnKey(g)) {
  const c = cardOf(ev.id)?.choices[k];
  if (!c || !c.risk) return null;
  const me = g.player, s = gaugeOf(g, me, "s"), m = gaugeOf(g, me, "m");
  const plan = { turn: tk, mission: `event:${ev.id}:${ev.turn}`, checkpoint: String(k), person: "-", who: "the government", role: "event", skill: 3, difficulty: c.risk, parts: [[`mandate ${gaugeWord("m", m)}`, (m - 2) * 5], [`stability ${gaugeWord("s", s)}`, (s - 2) * 5]] };
  const chance = chanceOf(plan).chance;
  return { plan, chance, odds: oddsLine(chance) };
}

/** Each choice of the open card, for the page: {k, label, fx: words, odds (a risk only), idle}. */
export function choicesOf(g, geo, ev = g.event) {
  const c = ev && cardOf(ev.id);
  if (!c) return [];
  return c.choices.map((x, k) => [x, k]).filter(([, k]) => canChoose(c, k, ev.x)).map(([x, k]) => {
    const p = x.risk ? eventPlan(g, ev, k, g.turn) : null;
    return { k, label: fillCard(x.label, ev.x, geo, g), full: fillCard(fullOf(c, k, ev.x), ev.x, geo, g), idle: !!x.idle, risk: !!x.risk,
      fx: x.risk ? `if it works: ${fxWords(x.win, ev, geo, g)}; if it fails: ${fxWords(x.lose, ev, geo, g)}` : fxWords(x.fx, ev, geo, g), ...(p ? { odds: p.odds, chance: p.chance } : {}) };
  });
}

/** Pick a choice of the open card (or "" to leave it to its idle choice). Returns "" when done, or why not. */
export function answerCard(g, k) {
  const c = g.event && cardOf(g.event.id);
  if (!c) return "There is no event waiting for an answer.";
  if (k === "" || k === null || k === undefined) { delete g.event.pick; return ""; }
  if (!Number.isInteger(k) || !canChoose(c, k, g.event.x)) return "That is not one of the choices.";
  g.event.pick = k;
  return "";
}

/** What an answer aimed at, kept small for the log: the gauges and relations it moved, by sign. */
const aimOf = (fx = {}) => ({ ...Object.fromEntries(["s", "t", "m"].filter((k) => fx[k]).map((k) => [k, Math.sign(fx[k])])), ...(fx.rel && Object.keys(fx.rel).length ? { rel: Object.fromEntries(Object.entries(fx.rel).map(([k, v]) => [k, Math.sign(v)])) } : {}) });
const clampFav = (n) => Math.max(-3, Math.min(3, n));
const pairOf = (a, b) => [a, b].sort().join("|");
/** Carry out a choice's effects. Returns {gauge, did}: gauge pushes for state.js, and the words for the receipt. */
function apply(g, ev, fx, geo, to, why, idle = false) {
  const me = g.player, gauge = [], did = [], name = geo.name;
  // a card left unanswered never pushes a gauge below its second step (rules version 8)
  for (const k of ["s", "t", "m"]) if (fx[k]) gauge.push([me, k, Math.sign(fx[k]), why, 4, idle ? EVENT.floor : 0]);
  for (const [slot, gs] of Object.entries(fx.hit || {})) {
    const c = ev.x[slot];
    if (!c || c === me || !geo.known(c) || !geo.holds(c)) continue;
    for (const k of ["s", "t", "m"]) if (gs[k]) { gauge.push([c, k, Math.sign(gs[k]), why]); did.push(`${name(c)}'s ${GAUGE[k]} ${gs[k] > 0 ? "rises" : "falls"} a step`); }
  }
  // land, through the rules already in place: a demand for a province, a border incident, an order of war for next turn
  if (fx.demand) {
    const c = ev.x[fx.demand], id = ev.x.border;
    if (c && id && !g.crisis && geo.owner(id) === me && !atWar(g, me, c) && !demandAnswer(g, geo, c, me, id, to).no) {
      const due = addMonths(to, 3); g.crisis = { a: c, b: me, id, since: to, due, by: "rules" };
      did.push(`${name(c)} demands ${placeName(geo.place(id).name)}, to be answered by ${due}`);
    }
  }
  if (fx.incident) {
    const c = ev.x[fx.incident], id = ev.x.border;
    if (c && id && !g.incident && geo.owner(id) === me && !atWar(g, me, c) && geo.holds(c)) { g.incident = { from: c, id, since: to }; did.push(`a border incident with ${name(c)} at ${placeName(geo.place(id).name)} waits for your answer`); }
  }
  if (fx.war) {
    const c = ev.x[fx.war];
    if (c && geo.holds(c) && !atWar(g, me, c)) { g.queue = { text: `Declare war on ${name(c)}.`, verb: "WAR", target: c, detail: "" }; did.push(`an order of war on ${name(c)} waits in your actions for next turn; remove it to hold back`); }
  }
  for (const [slot, d] of Object.entries(fx.rel || {})) {
    const c = ev.x[slot];
    if (!c || !geo.known(c) || !geo.holds(c) || atWar(g, me, c)) continue;
    const n = Math.max(-3, Math.min(3, (g.rel?.[pairOf(me, c)]?.[0] || 0) + d));
    g.rel ||= {}; if (n) g.rel[pairOf(me, c)] = [n, to]; else delete g.rel[pairOf(me, c)];
    did.push(`relations with ${name(c)} ${d > 0 ? "warm" : "cool"} a step`);
  }
  const member = (slot) => { const seat = ev.x[slot], m = g.council?.seats?.[seat]; return m && m.name === (ev.x.names?.[slot] || m.name) ? [seat, m] : null; };
  for (const [slot, d] of Object.entries(fx.fav || {})) {
    const hit = member(slot);
    if (!hit) continue;
    const [seat, m] = hit;
    m.favour = clampFav(m.favour + d);
    did.push(`${m.name} ${d > 0 ? "warms to you" : "cools toward you"} (favour ${m.favour})`);
    if (m.favour <= -3) { leave(g, seat, m, "resigned", to); did.push(`${m.name} resigns from your council`); }
  }
  if (fx.cause && ev.x[fx.cause] && geo.holds(ev.x[fx.cause])) { setCause(g, me, ev.x[fx.cause], `${cardOf(ev.id).short} in ${to.slice(0, 4)}`, to); did.push(`${name(me)} holds a cause against ${name(ev.x[fx.cause])}`); }
  if (fx.dismiss) { const hit = member(fx.dismiss); if (hit) { leave(g, hit[0], hit[1], "dismissed", to); did.push(`${hit[1].name} leaves your council`); } }
  if (fx.fig) { remember(g, { name: ev.x.fig, role: fillCard(fx.fig, ev.x, geo, g).slice(0, 40), country: me, line: cardOf(ev.id).title ? fillCard(cardOf(ev.id).title, ev.x, geo, g) : "", made: true }); } // invented by the rules (people.js markMade): under rules 13 they may die by rule
  if (fx.dest) did.push(...cardCounters(g, fx.dest));
  if (fx.mark) Object.assign(ev.x, fx.mark);
  // story rules 12: due in a month, after months; at (a turn) is kept for an older copy reading the save
  if (fx.then && cardOf(fx.then)) g.follow = { id: fx.then, x: ev.x, at: g.turn + (fx.after || 0), ...(monthOf(to) !== null ? { due: monthOf(to) + (fx.after || 0) } : {}) };
  return { gauge, did };
}
/** An adviser leaves the council: resigned, dismissed, retired or dead. */
export function leave(g, seat, m, why, date) {
  g.council.former = [...(g.council.former || []), { ...m, seat, left: date, why, ...(why === "dismissed" ? { favour: m.favour - 2 } : {}) }].slice(-20);
  g.council.seats[seat] = null;
  if (g.council.trusted === seat) g.council.trusted = null;
}
/** Someone the rules named, remembered as the AI's people are (people.js): forty at most, the oldest unpinned go. */
export function remember(g, p) {
  const list = (g.people ||= []), old = list.find((x) => x.name === p.name);
  // rules 11: a death or a retirement is a status the rules write, not only words in the role (people.js)
  if (old && old.status && !p.status) old.seen = g.turn; // a dead or retired name stays as it was
  else if (old) Object.assign(old, { role: p.role || old.role, line: p.line || old.line, seen: g.turn, ...(p.status ? { status: p.status } : {}) });
  else list.push({ name: p.name, role: p.role || "", country: p.country || "", line: String(p.line || "").slice(0, 100), first: g.turn, seen: g.turn, ...(p.status ? { status: p.status } : {}) });
  if (p.made) markMade(g, p.name); // lane D: someone the rules invented (a governor from a card) may die by rule (lives.js, story rules 13)
  trimPeople(g);
}

/**
 * The end of a turn, on its last day `to`, before the gauges move: the open card is answered (the player's choice,
 * or its idle one) and its effects carried out; then a new card may open. Returns receipt lines; an answer's line
 * carries `gauge` pushes for state.js and `event` for the gazette.
 */
export function settleEvents(g, to, geo) {
  const me = g.player, lines = [], name = geo.name, ev = g.event;
  if (g.mode === "citizen") { g.event = null; return lines; }
  if (ev && ev.turn < g.turn) {
    g.event = null;
    const c = cardOf(ev.id), k = c && Number.isInteger(ev.pick) && canChoose(c, ev.pick, ev.x) ? ev.pick : c ? idleOf(c, ev.x) : -1, x = c?.choices[k];
    if (x && geo.holds(me)) {
      const why = `the answer to ${c.short}`, label = lower(fillCard(fullOf(c, k, ev.x), ev.x, geo, g));
      // where things stood before the answer, so a later paper can say whether it worked (rules version 9)
      const was = { s: gaugeOf(g, me, "s"), t: gaugeOf(g, me, "t"), m: gaugeOf(g, me, "m"), rel: Object.fromEntries(["foe", "rival", "ally"].filter((s) => ev.x[s]).map((s) => [ev.x[s], relOf(g, me, ev.x[s])])) };
      let fx = x.fx, said = x.said, beat = null, band = "";
      if (x.risk) {
        beat = check(g.seed, eventPlan(g, ev, k).plan); band = beat.band;
        fx = band === "failed" ? x.lose : { ...x.win, ...(band === "costly" ? { t: (x.win.t || 0) - 1 } : {}) };
        said = x.said[band === "failed" ? 1 : 0];
      }
      const idle = !Number.isInteger(ev.pick), key = `${turnKey(g)}:event:said:${c.id}:${k}`, coda = codaOf(g, fx, key, me);
      said = `${tellOf(said, key, g.seed)}${coda ? ` ${coda}` : ""}`;
      const r = apply(g, ev, fx, geo, to, why, idle), words = [...["s", "t", "m"].filter((k2) => fx[k2]).map((k2) => `${GAUGE[k2]} ${SIGNED(Math.sign(fx[k2]))}`), ...r.did];
      lines.push({ ok: true, country: me, text: `${name(me)}: "${fillCard(c.title, ev.x, geo, g)}": ${Number.isInteger(ev.pick) ? "chose" : "left unanswered, so"} ${label}${band ? `, ${band} (chance ${beat.chance}; drew ${beat.roll})` : ""}; ${words.join(", ") || "nothing changes"}`,
        ...(r.gauge.length ? { gauge: r.gauge } : {}), ...(beat ? { roll: beat } : {}), event: { how: "done", id: c.id, k, band, x: ev.x, said: fillCard(said, ev.x, geo, g), was, fx: aimOf(fx) }, fact: ["card", me, c.short, label] });
    }
  }
  if (!g.event) {
    const got = drawCard(g, geo, to);
    if (got?.owed) g.owed = got.owed; else delete g.owed;
    if (got) {
      if (g.follow?.id === got.card.id) delete g.follow;
      const names = got.x.names || Object.fromEntries(["person", "person2"].filter((s) => got.x[s] && g.council?.seats?.[got.x[s]]).map((s) => [s, g.council.seats[got.x[s]].name]));
      const x = { ...pick({ ...got.x, me }, USES.get(got.card.id)), names };
      g.event = { id: got.card.id, turn: g.turn, since: to, x, v: hash32(g.seed, `${turnKey(g)}:event:v:${got.card.id}`) % 840 };
      g.cards = [...(g.cards || []), [got.card.id, g.turn, ...(monthOf(to) !== null ? [monthOf(to)] : [])]].slice(-EVENT.kept);
      lines.push({ ok: true, country: me, text: `${name(me)}: faces "${fillCard(got.card.title, x, geo, g)}"${got.card.dest ? ` (a card of your Destiny: ${genreOf(g.destiny.genre).name}, ${g.destiny.act} act; more of your story, not an easier game)` : ""}; answer it under Actions before the next turn ends`, event: { how: "open", id: got.card.id, x, said: fillCard(textOf(got.card, g.event), x, geo, g) } });
    }
  }
  return lines;
}
// only the slots a card uses go into the save, with the heartland it names, in the order a save reads them back
// (keepEvents), so a game read from its save says the same receipt to the letter
const ORDER = ["me", "foe", "rival", "ally", "prov", "border", "home", "person", "person2", "fig", "won"];
const pick = (x, keys) => Object.fromEntries(ORDER.filter((k) => (k === "me" || k === "home" || k === "won" || keys.includes(k)) && x[k] !== undefined && x[k] !== "").map((k) => [k, x[k]]));

/** A line for the prompt while a card is open or was answered this turn. */
export function eventLines(g, geo) {
  const ev = g.event, c = ev && cardOf(ev.id);
  if (!c) return [];
  return [`- An event card, kept by the rules: "${fillCard(c.title, ev.x, geo, g)}": ${fillCard(textOf(c, ev), ev.x, geo, g)} The player answers it by card; the rules carry out the answer when the turn ends. Write the mood around it; never say how it ends.`];
}

/** Cards from a save: a card that is in the deck, with slots that fit the map; what does not fit is dropped. */
/**
 * The cards a player's other games have shown lately, newest first, for a new game's g.lately: so a second game does not
 * open on the first one's cards. games: the other saves (each with its cards list), newest first. A site hook
 * (site/game.js, when a game begins) sets it; the rules only read it.
 */
export function seenIn(games) {
  const out = [];
  for (const s of games || []) for (const c of [...(Array.isArray(s?.cards) ? s.cards : [])].reverse()) if (Array.isArray(c) && cardOf(c[0]) && !out.includes(c[0])) out.push(c[0]);
  return out.slice(0, EVENT.lately);
}

export function keepEvents(s, known, isProvince) {
  const DATE = /^\d{4}-\d{2}-\d{2}$/, str = (v) => typeof v === "string";
  const slots = (x) => {
    if (!x || typeof x !== "object") return null;
    const out = {};
    for (const k of ["me", "foe", "rival", "ally"]) if (x[k] !== undefined) { if (!known(x[k])) return null; out[k] = x[k]; }
    for (const k of ["prov", "border", "home"]) if (x[k] !== undefined) { if (!isProvince(x[k])) return null; out[k] = x[k]; }
    for (const k of ["person", "person2"]) if (str(x[k])) out[k] = x[k].slice(0, 20);
    if (str(x.fig)) out.fig = x.fig.slice(0, 60);
    if (x.won === "person" || x.won === "person2") out.won = x.won;
    if (x.names && typeof x.names === "object") out.names = Object.fromEntries(Object.entries(x.names).filter(([k, v]) => ["person", "person2"].includes(k) && str(v)).map(([k, v]) => [k, v.slice(0, 60)]));
    return out;
  };
  const e = s.event, ex = e && typeof e === "object" && cardOf(e.id) && Number.isInteger(e.turn) && DATE.test(e.since || "") ? slots(e.x) : null;
  const f = s.follow, fx = f && typeof f === "object" && cardOf(f.id) ? slots(f.x) : null;
  return {
    event: ex ? { id: e.id, turn: e.turn, since: e.since, x: ex, ...(Number.isInteger(e.v) && e.v >= 0 && e.v < 840 ? { v: e.v } : {}), ...(Number.isInteger(e.pick) && canChoose(cardOf(e.id), e.pick, ex) ? { pick: e.pick } : {}) } : null,
    follow: fx ? { id: f.id, x: fx, ...(Number.isInteger(f.at) ? { at: f.at } : {}), ...(Number.isInteger(f.due) ? { due: f.due } : {}) } : undefined,
    owed: s.owed === 1 ? 1 : undefined,
    queue: s.queue && typeof s.queue === "object" && s.queue.verb === "WAR" && known(s.queue.target) && typeof s.queue.text === "string" ? { text: s.queue.text.slice(0, 120), verb: "WAR", target: s.queue.target, detail: "" } : undefined,
    ...(s.deck === false ? { deck: false } : {}),
    lately: Array.isArray(s.lately) ? [...new Set(s.lately.filter((id) => typeof id === "string" && cardOf(id)))].slice(0, EVENT.lately) : undefined,
    cards: (Array.isArray(s.cards) ? s.cards : []).filter((c) => Array.isArray(c) && cardOf(c[0]) && Number.isInteger(c[1])).slice(-EVENT.kept).map((c) => (Number.isInteger(c[2]) ? [c[0], c[1], c[2]] : [c[0], c[1]])),
  };
}
