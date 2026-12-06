// SPDX-License-Identifier: AGPL-3.0-or-later
// More event cards (rules version 8), in the same form as the first deck in events.js: each told three ways, and
// each plain result told two ways. None of them leads to another card; storylines live in arcs.js.
import { fitsEra } from "./voice.js";

// ---- the era voice (plan 2.4; tagged card by card after the beta-2 cold review) ----
// Every card names the ages it can be told in. "old": any age, read into the era by voice.js (inEra: "the police"
// become "the watch"). "early": from the broadsheets on (a strike, a run on the banks). "new": from the machine (a
// railway, the police). "then": only before the machine (a relic, a tournament, wolves; never in
// a world of papers). A card is left out too when, read into its era, it still says a word that era forbids. Words and
// a filter only: which card a world may draw is the draw's to apply (events.js), for a follow-up as for a fresh draw.
const SINCE = {
  new: "railway prj-1 prj-2 prj-3 police heatwave vaccine games match arms insult leak aff-2 students sec-1 sec-2 sec-3 smugglers prisoner siege-1 observatory",
  early: "strike rivalstrike pan-1 pan-2 pan-3 bank warloan loandue lottery novel orchestra memoirs cholera tariff debtors reform-3 par-2 pre-2 exile bordershots bw-1",
  old: "weary deserters profiteers mediator refugees spy water overture mine favour portrights summit harvest bumper flood fever customs taxreform road anniversary gold fair census scandal scheme quarrel illness honours wedding succession governor petition martyr strongman prison census2 bridge coinage salt quake fire locusts mine2 rivalry portrait bribe ambassador treatyfair fishing claim hospital medal ceasefireday conscription heir-1 heir-2 heir-3 mole-1 mole-2 mole-3 mole-4 reform-1 reform-2 bw-2 bw-3 bw-4 fam-1 fam-2 fam-3 fam-4 col-1 col-2 col-3 plg-1 plg-2 plg-3 gen-1 gen-2 gen-3 aff-1 aff-3 pre-1 pre-3 par-1 par-3 siege-2",
  then: "relic tourney comet wolves preacher robber pilgrims charter",
};
const SINCE_OF = Object.fromEntries(Object.entries(SINCE).flatMap(([t, ids]) => ids.split(" ").map((id) => [id, t])));
const RANK = { old: 0, then: 0, early: 1, new: 2 };
/** The age a card is tagged with: "old" (any), "early" (from the broadsheets), "new" (from 1830) or "then" (before the machine only); "" untagged. */
export const tagOf = (id) => SINCE_OF[id] || "";
/** The first age a card can be told in: "old" (any, and "then"), "early" or "new". */
export const sinceOf = (id) => (SINCE_OF[id] === "then" ? "old" : SINCE_OF[id] || "old");
/** Everything a card can say: its title and short name, its texts, and each choice's label, full words and results. */
export const cardWords = (c) => [c.title, c.short, ...[].concat(c.text), ...c.choices.flatMap((x) => [x.label, x.full || "", ...[].concat(x.said).flat()])].join(" ");
const fitted = new Map();
/** Whether a card can come in a world of this voice: its age has come (and, for "then", not gone), and read into the era it says nothing forbidden. */
export function cardFits(c, voice) {
  const key = `${c.id}|${voice.era}|${voice.forbid.length}`;
  if (!fitted.has(key)) fitted.set(key, RANK[voice.tier] >= RANK[sinceOf(c.id)] && (tagOf(c.id) !== "then" || voice.tier === "old") && fitsEra(voice, cardWords(c)));
  return fitted.get(key);
}

// Kin: cards of one kind rest together for a year (events.js EVENT.kin), so a sickness does not follow a sickness.
const KINS = ["fever plg-1 cholera illness", "flood water quake", "census census2", "harvest bumper locusts fam-1", "taxreform salt coinage", "refugees deserters", "mine mine2 gold", "relic pilgrims preacher", "scandal bribe customs"];
/** Each kin card's family: id -> its family's number. */
export const KIN = new Map(KINS.flatMap((k, i) => k.split(" ").map((id) => [id, i])));

// ---- cards for the ages before the machine (the beta-2 review: a 912 world drew from a modern deck, thinned) ----
// Only an old world draws them ("then"), so a world of criers and taverns has cards of its own and repeats less.
export const OLD_CARDS = (C, ch, risk, any) => [
  C("relic", any, "the relic", "A relic in {prov}", [
    "Monks in {prov} say they have found the bones of a saint under their chapel floor. Pilgrims are already on the road.",
    "A shepherd in {prov} has dug up a box of old bones and a ring. The abbot calls it a relic; the bishop is not so sure.",
    "The brothers of {prov} carry a newly found relic through the market every morning. The crowds grow, and so do the offerings.",
  ], [
    ch("Build a shrine", { t: -1, m: 1 }, ["A shrine rises in {prov}, paid for by {me}. The pilgrims bless the name of the crown.", "{me} gives the relic a house of stone. The abbot says a mass for the treasury, which needs one."]),
    ch("Bring it to {home}", { m: 1, s: -1 }, ["The relic is carried to {home} under guard. {prov} weeps to see it go, and does not forgive it.", "{me} takes the saint's bones to the capital. The monks of {prov} preach against it all winter."]),
    ch("Call it a fraud", { s: 1, m: -1 }, ["The bishop declares the bones a pig's. The crowds go home, muttering that the crown fears saints.", "The relic is judged false. {prov} is calmer, and the monks are furious."]),
    ch("Leave it to the monks", {}, ["The relic stays with the monks of {prov}. Their offering box fills, and nobody else's does.", "{me} says nothing of the bones. The pilgrims come and go."], true),
  ]),
  C("tourney", (x) => x.t >= 1, "the tournament", "A tournament in {home}", [
    "The great lords want a tournament in {home} this summer: a week of jousting, feasting and settling old scores with blunted lances.",
    "Knights from every corner of {me} ask leave to hold a tourney at {home}. Somebody must pay for the stands, the wine and the bandages.",
    "A tournament has not been held in {home} for ten years. The young knights say they are forgetting how to ride.",
  ], [
    ch("Hold a great tourney", { t: -1, m: 1 }, ["A week of jousting at {home} ends with the crown's champion unhorsed and the crowd delighted. It was costly.", "{me} pays for the tourney. The lords talk of nothing else for a year."]),
    ch("Let the lords pay for it", { t: 1, s: -1 }, ["The lords pay for their tourney and quarrel over the seats. Two of them draw swords at the feast.", "The tourney at {home} is the lords' own. They behave as if the crown were their guest."]),
    ch("Forbid it", { s: 1, m: -1 }, ["There will be no tourney. The roads are quieter, and the young knights sulk.", "{me} forbids the jousting. The lords call it a crown of clerks."], true),
  ]),
  C("comet", any, "the comet", "A comet over {home}", [
    "A comet hangs over {home} with a tail like a drawn sword. The priests disagree about what it means.",
    "For a week a bearded star has burned in the night over {me}. The market says it foretells a king's death.",
    "Shepherds in {prov} saw the comet first. Now all of {me} watches the sky, and waits.",
  ], [
    ch("Pay for masses of thanks", { t: -1, s: 1 }, ["The priests call the comet a blessing, and are paid to say so. The people sleep better.", "Masses are sung across {me}. The comet fades, and the fear with it."]),
    ch("Say it foretells the fall of {rival}", { m: 1, rel: { rival: -1 } }, ["The criers say the comet is {rival}'s doom. {rival} does not find it amusing.", "{me} reads the comet as a curse on {rival}. Its envoys complain, and our people cheer."]),
    ch("Say nothing", { s: -1 }, ["The crown keeps silent, and the hedge prophets do not. Fear runs through the villages.", "{me} lets the comet speak for itself. It says many things, none of them good."], true),
  ]),
  C("wolves", any, "the wolves", "Wolves in {prov}", [
    "A hard winter has driven the wolves down into the valleys of {prov}. Flocks are lost every night, and a child was taken at the ford.",
    "The villages of {prov} keep their sheep indoors and their doors barred. The wolves are bold this year.",
    "Shepherds from {prov} come to {home} with a cart of wolf skins and a plea: they cannot hold the hills alone.",
  ], [
    ch("Pay a bounty on wolves", { t: -1, s: 1 }, ["A silver penny for every wolf's head. By spring the hills of {prov} are quiet.", "{me} pays for wolf heads. Some of them, the clerks suspect, are dogs."]),
    ch("Send the royal hunt", { m: 1, t: -1 }, ["The royal hunt rides into {prov} with horns and banners. The wolves are scattered, and the songs are written.", "The crown's huntsmen clear the valleys of {prov}. The people see their lord ride by, and remember it."]),
    ch("Let the villages fend for themselves", { s: -1 }, ["The villages of {prov} are left to their own spears. Some do well; some lose their flocks.", "{me} sends nothing. The shepherds of {prov} say the crown cares only for its own deer."], true),
  ]),
  C("preacher", any, "the preacher", "A preacher in {prov}", [
    "A barefoot preacher in {prov} tells the crowds that the crown is cursed and the great lords are thieves. The crowds grow.",
    "A wandering friar has set up under an oak in {prov}. He preaches against the tithes, and the bishop wants him silenced.",
    "In the market of {prov}, a preacher burns a tax roll and calls it the devil's book. Nobody stops him.",
  ], [
    ch("Arrest him", { m: 1, s: -1 }, ["The preacher is taken to {home} in chains. His followers sing outside the gaol every night.", "{me} silences the preacher of {prov}. His words travel without him."]),
    ch("Hand him to the bishop", { s: 1, fav: { person: -1 } }, ["The bishop tries the preacher, and the crown keeps clean hands. {person} calls it weakness.", "The Church takes the preacher. {person} would have done it more firmly."]),
    ch("Hear him out at court", { s: 1, m: -1 }, ["The preacher comes to court, and the crown listens. The lords are scandalised; the people are not.", "{me} hears the preacher's complaints. Some are just. The great lords never forget it."]),
    ch("Let him preach", { m: -1 }, ["The preacher of {prov} preaches on. More come to hear him every week.", "{me} lets him be. The lords say the crown is afraid of a barefoot man."], true),
  ]),
  C("robber", any, "the robber knight", "A robber knight on the {prov} road", [
    "A knight with a tower above the road to {prov} has begun to take a toll of every cart that passes, and to keep the carts that cannot pay.",
    "The merchants of {home} will not send goods to {prov} while the robber knight holds the pass. His men wear no colours.",
    "A landless knight and forty riders have taken an old tower in {prov}. They call it a toll; the merchants call it robbery.",
  ], [
    risk("Besiege his tower", 3, { s: 1, m: 1 }, { s: -1, t: -1 }, ["The tower falls in a week, and the knight hangs from his own gate. The road to {prov} is open.", "The siege drags on into the rains. The knight laughs from his walls, and the crown pays for every day."]),
    ch("Buy him with a fief", { t: -1, s: 1 }, ["The robber knight is given land and a title, and becomes a lord who keeps the road. The honest knights are disgusted.", "{me} buys the knight's loyalty with a manor. He guards the road he robbed."]),
    ch("Let the merchants pay his toll", { m: -1 }, ["The merchants pay the toll and raise their prices. Everyone knows who is to blame.", "{me} does nothing. The road to {prov} has a new lord, and he is not ours."], true),
  ]),
  C("pilgrims", (x) => x.rival, "the pilgrims", "Pilgrims from {rival}", [
    "A thousand pilgrims from {rival} ask to cross {me} on their way to a holy shrine. They are poor, hungry and many.",
    "Pilgrims from {rival} fill the roads of {prov}. Some say there are soldiers among them, dressed in grey.",
    "{rival} asks safe passage for its pilgrims across {me}. It offers nothing for it but thanks.",
  ], [
    ch("Toll them at the border", { t: 1, rel: { rival: -1 } }, ["Every pilgrim from {rival} pays a penny at the border. {rival} calls it a sin; the treasury calls it income.", "{me} tolls the pilgrims of {rival}. They pay, and their priests remember."]),
    ch("Feed them and let them pass", { rel: { rival: 1 }, t: -1 }, ["The pilgrims of {rival} are fed and sheltered across {me}. {rival} sends a letter of thanks.", "Bread and safe roads for {rival}'s pilgrims. It costs, and it is noticed."]),
    ch("Close the roads", { s: 1, m: -1 }, ["The roads are closed to {rival}'s pilgrims. The towns are calmer; the bishops are not pleased.", "{me} turns the pilgrims back. Some call it prudence, and some call it impiety."], true),
  ]),
  C("charter", any, "the town charter", "A charter for {prov}", [
    "The burghers of {prov} ask for a charter: their own market, their own court, and the right to keep their walls. They offer gold.",
    "The town of {prov} has outgrown its lord. Its merchants want a royal charter, and the lord wants it refused.",
    "Guildsmen from {prov} kneel at {home} with a chest of silver and a parchment: a charter, if the crown will sign it.",
  ], [
    ch("Sell them the charter", { t: 1, m: -1 }, ["{prov} has its charter, and the crown has its silver. The great lords call it selling the realm by the yard.", "The charter of {prov} is sealed. The burghers ring every bell they own; the lords grumble."]),
    ch("Grant it freely", { s: 1, t: -1 }, ["{me} grants {prov} its charter for nothing. The town is the crown's friend for a generation.", "The burghers of {prov} keep their silver and their charter. The treasury is the poorer for it."]),
    ch("Refuse it", { s: -1 }, ["The charter is refused. The burghers of {prov} go home with their silver, and their anger.", "{me} sides with the lord of {prov}. The town shuts its gates to his bailiffs."], true),
  ]),
];

export const MORE_CARDS = (C, ch, risk, any) => [
  // ---- home affairs ----
  C("railway", (x) => x.t >= 1, "the railway line", "A railway to {prov}", [
    "A company asks for a state guarantee to lay a railway from {home} to {prov}. The surveyors are already in the hills.",
    "Merchants in {prov} want a railway to {home}, and a company is ready to build it if the state backs the loan.",
    "The line to {prov} has been talked about for twenty years. Now a company says it will build it, with the state's guarantee.",
  ], [
    ch("Guarantee the loan", { t: -1, s: 1 }, ["{me} stands behind the railway company. Rails reach toward {prov}.", "The state guarantees the line to {prov}, and gangs of navvies lay the first sleepers."]),
    ch("Build it as a state line", { t: -1, m: 1 }, ["The railway to {prov} will belong to {me}. The ministers ride the first train out.", "{me} builds the line itself. The station in {home} gets a new clock and a brass band."]),
    ch("Let the company find its own money", {}, ["The company goes looking for bankers, and the surveyors go home.", "Without the state behind it, the railway to {prov} stays on the maps."], true),
  ]),
  C("cholera", any, "the bad water", "Bad water in {home}", [
    "Doctors in {home} trace a sickness to the old wells of the poorer quarters. They want new pipes, and soon.",
    "A sickness spreads through the crowded streets of {home}. The doctors blame the water, and the water board blames the doctors.",
    "Children in the lower town of {home} are falling ill. The wells there have not been cleaned in a generation.",
  ], [
    ch("Lay new pipes", { t: -1, s: 1 }, ["Trenches open across {home} and clean water follows. The sickness ebbs by autumn.", "{me} pays for new pipes in {home}. The doctors are thanked in a speech."]),
    ch("Close the old wells", { s: -1 }, ["The old wells are sealed. People queue at the fountains in the square, and complain.", "Soldiers guard the closed wells of {home}. The sickness slows, and tempers rise."]),
    ch("Wait for the report", { m: -1 }, ["A commission is formed to study the water of {home}. The sickness does not wait for it.", "{me} asks for a report. Each morning, the press counts the sick."], true),
  ]),
  C("prison", (x) => x.s <= 2, "the prison riot", "A riot in the prison of {prov}", [
    "Prisoners in {prov} have seized a wing of the old fortress jail. They want food, light and a judge.",
    "The guards of the prison in {prov} have been driven into the yard. The prisoners hold the keys.",
    "Smoke rises over the fortress jail in {prov}. The men inside say they will talk only to someone from {home}.",
  ], [
    ch("Send someone to talk", { s: 1, m: -1 }, ["An official from {home} goes into the yard and comes out with a list of demands. Most are met.", "The prisoners in {prov} hand back the keys after a long night of talking."]),
    risk("Storm the wing", 3, { m: 1 }, { s: -1, m: -1 }, ["The guards retake the prison in {prov} in an hour, and nobody dies.", "The storming of the prison in {prov} goes badly. Guards and prisoners are buried in the same week."]),
    ch("Starve them out", { s: -1 }, ["The prison in {prov} is cut off. It takes eleven days, and the town remembers every one.", "The prisoners give up when the water runs out. The guards are not proud of it."], true),
  ]),
  C("heatwave", any, "the heatwave", "A summer of heat", [
    "The heat has not broken in five weeks. Wells run low in {prov}, and the old suffer in the towns.",
    "A burning summer has dried the streams of {prov}. Farmers watch the sky and pray.",
    "It is the hottest summer anyone can remember. In {home}, the trams stop at noon.",
  ], [
    ch("Ration the water", { s: 1, m: -1 }, ["Water is rationed across {prov}. Nobody likes it, and everybody gets some.", "The taps run two hours a day in {prov}. It is just enough."]),
    ch("Bring water by train", { t: -1, s: 1 }, ["Water trains roll into {prov} day and night. The state pays the bill.", "Tank cars of water reach the towns of {prov}. People cheer them at the stations."]),
    ch("Leave it to the weather", {}, ["The heat breaks in its own time, after a hard month in {prov}.", "{me} waits for rain. It comes late, but it comes."], true),
  ]),
  C("census2", (x) => x.m >= 1, "the language question", "A language for {prov}", [
    "People in {prov} want their own tongue taught in the schools and spoken in the courts. Officials in {home} are less sure.",
    "A league in {prov} asks that the old language of the province be taught again. The petition has thirty thousand names.",
    "In {prov}, children speak one language at home and another at school. Their parents want that to change.",
  ], [
    ch("Allow it in the schools", { s: 1, m: -1 }, ["The schools of {prov} may teach in the old tongue. The province is grateful.", "Teachers in {prov} unpack old grammars. Critics in {home} warn of where it may lead."]),
    ch("Keep one language for all", { m: 1, s: -1 }, ["{me} keeps one language in every school. In {prov}, people speak the old one more loudly.", "The petition from {prov} is refused. Its league holds a quiet march."]),
    ch("Study the question", {}, ["The matter of language in {prov} will be studied, for a year or two.", "The language question in {prov} goes to a committee, which meets on Thursdays."], true),
  ]),
  C("bridge", any, "the fallen bridge", "A bridge falls in {prov}", [
    "The great bridge over the river in {prov} has fallen in a storm. A cart and its driver went with it.",
    "Engineers warned for years about the old bridge in {prov}. Last night it fell into the river.",
    "The bridge in {prov} is gone. Traffic between the two banks now goes forty miles around.",
  ], [
    ch("Rebuild it in stone", { t: -1, m: 1 }, ["A new stone bridge rises in {prov}. It will stand a hundred years.", "{me} rebuilds the bridge in {prov}, larger than before. The engineers are given medals."]),
    ch("Put up a timber one", { s: 1, t: -1 }, ["A timber bridge goes up in {prov} within weeks. It creaks, but it carries.", "Soldiers build a wooden bridge in {prov}. Traffic moves again by the end of the month."]),
    ch("Run a ferry", { m: -1 }, ["A ferry crosses the river in {prov}. People wait an hour for it and curse the engineers.", "{me} hires a ferry in place of the bridge. The ferryman grows rich."], true),
  ]),
  C("police", (x) => x.s >= 1, "the police pay", "The police want more pay", [
    "Police officers in {home} say their pay has not risen in eight years. They threaten to work to rule.",
    "The constables of {home} have formed an association and sent a letter. It is polite, and it mentions a strike.",
    "Officers in {home} are moonlighting as guards to make ends meet. Their chiefs are asking for a raise on their behalf.",
  ], [
    ch("Raise their pay", { t: -1, s: 1 }, ["The police of {home} get their raise. Their patrols are brisk again.", "{me} raises police pay. The association sends a letter of thanks."]),
    ch("Refuse, and warn them", { m: 1, s: -1 }, ["The police are told that officers do not strike. Patrols slow down all the same.", "{me} refuses the raise. In {home}, the constables work exactly to rule."]),
    ch("Promise a review", {}, ["A review of police pay is promised for next year. The association waits.", "The police are told their case will be heard. They have heard that before."], true),
  ], { seat: "home" }),
  // ---- money ----
  C("lottery", (x) => x.t <= 2, "the state lottery", "A state lottery", [
    "{person}, your {seat}, proposes a state lottery to fill the treasury. The churches are against it.",
    "A lottery, says {person}, would raise money without a tax. The preachers say it would raise sin.",
    "{person} brings a plan for a national lottery with a draw each month in {home}.",
  ], [
    ch("Start the lottery", { t: 1, m: -1, fav: { person: 1 } }, ["The first draw is held in {home}. Tickets sell out by noon.", "{me} runs a state lottery. The money comes in, and so do the sermons."]),
    ch("Forbid it", { m: 1, fav: { person: -1 } }, ["{me} will have no lottery. The churches approve; {person} does not.", "The lottery plan is torn up in public. {person} keeps a copy."], true),
  ], { seat: "treasury" }),
  C("coinage", (x) => x.t <= 2, "the new coinage", "Clipping the coin", [
    "{person}, your {seat}, suggests minting coins with a little less silver. Nobody, they say, would notice.",
    "The mint could stretch the silver further. {person} says it would carry the treasury through the year.",
    "A quiet change at the mint would pay the bills. {person} thinks it worth the risk.",
  ], [
    risk("Thin the coins quietly", 3, { t: 1 }, { m: -1, s: -1 }, ["The new coins pass from hand to hand, and nobody weighs them.", "A jeweller in {home} weighs the new coins and tells the papers. Prices rise at once."]),
    ch("Keep the coin honest", { fav: { person: -1 } }, ["The coin of {me} stays as it was. {person} goes back to the ledgers.", "{me} will not touch the silver. {person} sighs, and looks for savings elsewhere."], true),
  ], { seat: "treasury" }),
  C("salt", any, "the salt tax", "The salt tax", [
    "The old tax on salt is the most hated in {me}. Every household pays it, and the poorest pay most.",
    "Pamphlets in {prov} call the salt tax a tax on tears. It also pays a tenth of the army.",
    "Fishermen in {prov} cannot cure their catch for the price of salt. They ask for it to be scrapped.",
  ], [
    ch("Abolish it", { t: -1, s: 1 }, ["The salt tax is gone. Fishermen in {prov} drink to {me}.", "{me} ends the salt tax. The treasury feels the hole at once."]),
    ch("Halve it", { m: 1, t: -1 }, ["The salt tax is halved. Half the grumbling stops.", "{me} cuts the salt tax by half. Most call it fair."]),
    ch("Keep it", { s: -1 }, ["The salt tax stays. In {prov}, salt is smuggled in barrels of flour.", "{me} keeps the salt tax. The pamphlets get angrier."], true),
  ]),
  C("debtors", (x) => x.t <= 1, "the creditors", "The creditors call", [
    "Banks that lent {me} money are uneasy. They want a plan for the debt, in writing.",
    "The great banks have begun to sell the bonds of {me}. Their price is falling.",
    "A letter from the bankers says, politely, that they would like to see the accounts of {me}.",
  ], [
    ch("Show them a hard budget", { t: 1, s: -1 }, ["{me} cuts spending to calm the banks. The bonds steady; the people do not.", "A hard budget is shown to the bankers. The bankers are satisfied. The unions call a meeting."]),
    ch("Borrow from {ally}", { t: 1, rel: { ally: -1 } }, ["{ally} lends {me} enough to quiet the banks, and lets it be known.", "{me} turns to {ally} for money. The loan comes quickly, and so do the reminders."]),
    ch("Tell them to wait", { m: -1 }, ["{me} tells the bankers to wait. They wait, and charge for it.", "The banks are told the accounts are not ready. The bonds fall again."], true),
  ]),
  C("tariff", any, "the tariff quarrel", "Cheap cloth from {rival}", [
    "Cloth from {rival} is flooding the markets of {me}. The mills of {prov} are laying off workers.",
    "The weavers of {prov} say they cannot match the prices of {rival}. They want a duty on its cloth.",
    "Shops in {home} sell cloth from {rival} at half the price of our own. The mill towns are angry.",
  ], [
    ch("Put a duty on it", { t: 1, rel: { rival: -1 } }, ["{me} puts a duty on the cloth of {rival}. The mills of {prov} start up again.", "A tariff on cloth from {rival} is passed. {rival} talks of a tariff of its own."]),
    ch("Help the mills instead", { t: -1, s: 1 }, ["{me} pays the mills of {prov} to modernise. The trade with {rival} goes on.", "The weavers of {prov} get new looms from the state. Prices stay low."]),
    ch("Let the market decide", { s: -1 }, ["The cloth of {rival} keeps coming. Two mills in {prov} close their doors.", "{me} does nothing about the cloth. The mill towns hold a meeting, and then another."], true),
  ]),
  // ---- culture and science ----
  C("orchestra", (x) => x.t >= 2, "the opera house", "An opera house for {home}", [
    "Patrons want a grand opera house in {home}, with the state paying half. Critics want the money spent on schools.",
    "Architects have drawn an opera house of marble and glass for {home}. They need the state to say yes.",
    "{home} has no great hall for music. A society of patrons wants to change that, with public money.",
  ], [
    ch("Pay half", { t: -1, m: 1 }, ["The opera house of {home} rises in marble. Its first night is a triumph.", "{me} pays half the opera house. The critics are invited to the opening, and come."]),
    ch("Give the land, not the money", {}, ["The patrons get a plot of land in {home}. They will raise the rest themselves.", "{me} gives land for the opera house and no more. The patrons are a little disappointed."]),
    ch("Spend it on schools", { s: 1, m: -1 }, ["The money goes to schools. The patrons call {me} a country of philistines.", "{me} builds schools in place of the opera house. Parents are pleased. The patrons talk of nothing else at dinner."], true),
  ]),
  C("observatory", (x) => x.t >= 2, "the observatory", "Astronomers ask for a telescope", [
    "The university of {home} wants the largest telescope ever built, on a mountain in {prov}.",
    "Astronomers say a great telescope in the clear air of {prov} would make {me} famous among scientists.",
    "A professor from {home} has spent an hour lecturing the cabinet about the stars. The point of it all is a telescope.",
  ], [
    ch("Build the telescope", { t: -1, m: 1 }, ["The great telescope is built in {prov}. Its first photographs are printed on every front page.", "{me} pays for the telescope. Scientists from abroad come to see it."]),
    ch("Ask {ally} to share the cost", { rel: { ally: 1 }, m: -1 }, ["{ally} and {me} build the telescope together. Its astronomers argue in two languages.", "The telescope in {prov} is a joint project with {ally}. The two flags fly over the dome."]),
    ch("Not this year", {}, ["The astronomers are told to wait. They go back to their small telescopes.", "{me} has other things to pay for. A sad letter from the university appears in the press."], true),
  ]),
  C("novel", any, "the banned novel", "A novel the censors dislike", [
    "A novel set in {home} mocks the ministers and has sold out three times. The censors want it banned.",
    "Everyone in {home} is reading a novel about a foolish government. The government has noticed.",
    "The censors have marked forty pages of a bestselling novel. Its author, {fig}, says they missed the best ones.",
  ], [
    ch("Ban the book", { m: 1, s: -1, fig: "a novelist whose book was banned in {home}" }, ["The novel is banned. Copies sell under the counter at twice the price.", "{fig}'s novel is pulled from the shops. The author gives interviews to foreign papers."]),
    ch("Let it be sold", { s: 1, m: -1 }, ["The novel stays in the shops. Ministers pretend not to have read it.", "{me} lets the book be. Without a ban to excite them, readers soon move on."], true),
    ch("Invite the author to dinner", { m: 1, t: -1, fig: "a novelist invited to dine with the government" }, ["{fig} dines with the government and is charming. The next book is kinder.", "The government invites {fig} to dinner. The press is delighted. The censors are not invited."]),
  ]),
  C("vaccine", any, "the vaccine", "A new vaccine", [
    "Doctors in {home} have a vaccine against the fever of the lowlands. They want to give it to every child.",
    "A laboratory in {home} has made a vaccine that works. It costs money to make, and some parents fear it.",
    "The fever that kills children in {prov} each summer may be beaten. The doctors have a vaccine and a plan.",
  ], [
    ch("Vaccinate every child", { t: -1, s: 1 }, ["Every child in {me} is vaccinated. The next summer, the fever ward in {prov} is almost empty.", "{me} pays for the vaccine. Queues of parents stretch around the clinics."]),
    ch("Offer it to those who want it", { s: 1, m: -1 }, ["The vaccine is offered freely. Most parents take it; some loudly do not.", "Clinics in {prov} give the vaccine to those who ask. It is a start."]),
    ch("Sell it abroad", { t: 1, s: -1 }, ["{me} sells the vaccine to other countries. The laboratory becomes famous, and rich.", "The vaccine goes abroad first, for a good price. At home, people ask why."], true),
  ]),
  C("games", (x) => x.t >= 2, "the great games", "{me} could host the games", [
    "{me} is invited to host the next great sporting games. Stadiums would rise in {home}, and so would the bills.",
    "The committee of the great games wants {home}. The cabinet is split down the middle.",
    "Hosting the games would put {me} before the whole world for a fortnight. It would also cost a fortune.",
  ], [
    ch("Host the games", { t: -1, m: 1 }, ["The games open in {home} to a roaring crowd. For two weeks, the world watches {me}.", "{me} hosts the games. The stadium is finished the night before the opening."]),
    ch("Bid with {ally}", { t: -1, rel: { ally: 1 } }, ["{me} and {ally} host the games together. Their crowds cheer each other's teams.", "The games are shared with {ally}. Each side claims the better stadium."]),
    ch("Decline", {}, ["{me} declines the games. Another country takes them, and the bills.", "The invitation is turned down politely. Sports fans in {home} are glum."], true),
  ]),
  // ---- disasters ----
  C("quake", any, "the earthquake", "An earthquake in {prov}", [
    "An earthquake has shaken {prov} before dawn. Whole streets have fallen, and people sleep in the fields.",
    "The ground in {prov} shook for a minute this morning. The old town is in ruins.",
    "A great earthquake has struck {prov}. The telegraph lines are down, and the first news is grim.",
  ], [
    ch("Send everything", { t: -1, s: 1 }, ["Trains of tents, bread and doctors reach {prov}. The province will rebuild.", "{me} sends all it can to {prov}. Rebuilding begins before the dust has settled."]),
    ch("Accept help from {ally}", { rel: { ally: 1 }, m: -1 }, ["Rescuers from {ally} dig in the ruins of {prov}. Some at home feel ashamed to need them.", "{ally} sends doctors and engineers to {prov}. The two countries are warmer friends for it."]),
    ch("Leave it to the province", { s: -1 }, ["{prov} digs itself out, slowly, and with bitterness.", "The help from {home} is small and late. {prov} will not forget it."], true),
  ]),
  C("fire", any, "the great fire", "Fire in {home}", [
    "A fire has burned through the old quarter of {home} for two days. Thousands have lost their homes.",
    "The wooden houses of the old market in {home} caught fire on Sunday. By Tuesday, the market was gone.",
    "Smoke still hangs over {home}. The fire took the docks, the warehouses and half the old town.",
  ], [
    ch("Rebuild in brick", { t: -1, m: 1 }, ["{home} rebuilds its old quarter in brick and stone, with wide streets.", "{me} pays to rebuild in brick. The new quarter is handsome, and fireproof."]),
    ch("House the homeless", { t: -1, s: 1 }, ["Camps and kitchens go up for those the fire left homeless. Nobody sleeps in the street.", "The homeless of {home} are housed in barracks and schools until spring."]),
    risk("Blame arsonists", 3, { m: 1 }, { s: -1 }, ["Arrests are made, and {home} accepts the story. The anger has somewhere to go.", "The arrests convince nobody. The people of {home} blame the government instead."]),
    ch("Let the owners rebuild", { s: -1 }, ["The landlords rebuild, slowly, and raise the rents.", "{home} rebuilds as its owners please. The poor move further out."], true),
  ]),
  C("locusts", any, "the locusts", "Locusts over {prov}", [
    "A cloud of locusts has come down on the fields of {prov}. Farmers beat pans to drive them off.",
    "The sky over {prov} went dark at noon. By evening, the locusts had eaten the wheat.",
    "Locusts are crossing {prov} toward the richest farmland of {me}. They move a few miles a day.",
  ], [
    ch("Burn a firebreak", { t: -1, s: 1 }, ["Soldiers burn a wide strip ahead of the swarm. It turns, and the farms beyond are saved.", "A firebreak stops the locusts at the edge of {prov}. The burned fields are paid for."]),
    ch("Pay for the lost crops", { t: -1, m: 1 }, ["The farmers of {prov} are paid for their crops. They will plant again in spring.", "{me} pays the farmers of {prov} what the locusts took."]),
    ch("Let them pass", { s: -1 }, ["The locusts eat their way across {prov} and move on. The farmers are left with nothing.", "{me} waits for the swarm to leave. It leaves only stalks behind."], true),
  ]),
  C("mine2", any, "the mine disaster", "A mine collapses in {prov}", [
    "A coal mine has collapsed in {prov}. Forty men are trapped below, and their families wait at the gate.",
    "There was a roar under the hills of {prov} this morning. A mine has fallen in, with its shift inside.",
    "Rescuers are digging toward miners trapped in {prov}. The owners say the mine was safe.",
  ], [
    risk("Dig them out", 3, { s: 1, m: 1 }, { s: -1 }, ["After four days, the miners of {prov} walk out into the light. The whole country cheers.", "The rescuers reach the miners too late. {prov} buries its dead."]),
    ch("Try the owners", { m: 1, t: -1 }, ["The owners of the mine stand trial in {home}. New safety laws follow.", "{me} brings the mine owners to court. The other owners hire better engineers."]),
    ch("Leave it to the company", { s: -1 }, ["The company runs the rescue its own way. The miners' union does not forgive it.", "{me} lets the company handle the mine. The funerals are paid for, and little else."], true),
  ]),
  // ---- the court ----
  C("memoirs", any, "the memoirs", "A former minister writes", [
    "A former minister is writing memoirs that will name names. {person}, your {seat}, is in several chapters.",
    "A publisher in {home} has bought the memoirs of a fallen minister. {person} has heard what they say.",
    "Pages of a forthcoming memoir are passed around {home}. They are unkind to {person}.",
  ], [
    ch("Buy the manuscript", { t: -1, fav: { person: 1 } }, ["The manuscript is bought and locked away. {person} breathes again.", "{me} pays for the memoirs never to appear. {person} is grateful, and in debt."]),
    ch("Let it be published", { m: -1, fav: { person: -1 } }, ["The memoirs come out. {person} reads them at breakfast, and loses their appetite.", "The book is published, and {person} is the talk of {home} for all the wrong reasons."], true),
    ch("Answer it in public", { m: 1, fav: { person: -1 } }, ["The government answers the memoirs point by point. The book is soon forgotten.", "{me} publishes a reply before the book is out. The memoirs fall flat."]),
  ]),
  C("rivalry", any, "the rivalry at court", "{person} and {person2} compete", [
    "{person} and {person2} both want charge of the same new department. Each has a plan, a budget and friends.",
    "There is room for one new department, and both {person} and {person2} want it.",
    "{person} and {person2} each claim the credit for the last good year, and each wants the new department as a reward. Their staffs have taken sides.",
  ], [
    ch("Give it to {person}", { fav: { person: 1, person2: -1 } }, ["{person} gets the new department. {person2} smiles thinly.", "{me} decides for {person}. {person2} begins keeping notes."]),
    ch("Give it to {person2}", { fav: { person: -1, person2: 1 } }, ["{person2} gets the new department. {person} takes a long holiday.", "{me} decides for {person2}. {person} is silent in the next meeting."]),
    ch("Split it between them", { m: -1 }, ["The department is split in two. Neither half works well.", "{person} and {person2} each get half. The corridors are full of messengers."], true),
  ]),
  C("portrait", (x) => x.m >= 2, "the portrait", "A portrait for the ministry", [
    "The great hall of the ministry in {home} has an empty wall, and the ministers would like a portrait of the government on it. Painters have been asked.",
    "A famous painter, {fig}, offers to paint the government for the great hall. The fee is famous too.",
    "{fig}, a painter much admired in {home}, would like to paint the cabinet. The cabinet is flattered.",
  ], [
    ch("Commission {fig}", { t: -1, m: 1, fig: "a painter commissioned by the government" }, ["{fig}'s portrait hangs in the great hall. Visitors stand before it for a long time.", "The portrait by {fig} is unveiled in {home}. Even the critics like it."]),
    ch("Choose a young painter", { s: 1, m: -1 }, ["A young painter from {prov} gets the commission. The portrait is bold, and talked about.", "{me} gives the portrait to an unknown. The art schools are thrilled."]),
    ch("No portrait", {}, ["The wall in the great hall stays bare. Some call it modest, others mean.", "{me} declines a portrait. There is work to do."], true),
  ]),
  C("bribe", (x) => x.m <= 3, "the bribe", "{person} is offered a bribe", [
    "A contractor has offered {person}, your {seat}, a villa by the sea. {person} has told you, which is something.",
    "{person} reports that a company wants the harbour contract badly enough to pay for it.",
    "An envelope was left on {person}'s desk. {person} has brought it to you, unopened.",
  ], [
    ch("Praise them and prosecute", { m: 1, s: -1, fav: { person: 1 } }, ["The contractor is charged. {person} is praised in public, and pleased.", "{me} makes an example of the contractor and a hero of {person}."]),
    ch("Return it quietly", { fav: { person: 1 }, t: -1 }, ["The envelope goes back with a cold note. Nobody else hears of it.", "{person} returns the bribe, and the contractor bids honestly next time."], true),
    ch("Keep the money for the treasury", { t: 1, m: -1, fav: { person: -1 } }, ["The money goes to the treasury, and the story to the papers. {person} is mortified.", "{me} keeps the bribe for the state. It is legal, barely, and nobody likes it."]),
  ]),
  // ---- diplomacy ----
  C("ambassador", any, "the rude ambassador", "The ambassador of {rival}", [
    "The new ambassador of {rival} has called the government of {me} provincial, at a dinner and within earshot.",
    "In {home}, the ambassador of {rival} has given a speech about our roads, our food and our manners.",
    "Diplomats in {home} are repeating what the ambassador of {rival} said about {me}. It was not kind.",
  ], [
    ch("Expel the ambassador", { m: 1, rel: { rival: -1 } }, ["The ambassador of {rival} is put on the night train home. {rival} is furious.", "{me} expels the envoy of {rival}. The crowds in {home} approve."]),
    ch("Complain to {rival}", { rel: { rival: 1 }, m: -1 }, ["{rival} recalls its ambassador quietly and sends a gentler one.", "A note to {rival} brings an apology and a new ambassador."]),
    ch("Ignore it", { m: -1 }, ["The remarks are ignored. The ambassador makes more of them.", "{me} lets the remarks pass. The papers do not."], true),
  ]),
  C("treatyfair", any, "the trade fair", "A trade fair in {ally}", [
    "{ally} holds a trade fair and offers {me} the best pavilion, if it can fill it well.",
    "Merchants of {me} want a great pavilion at the fair in {ally}. They want the state to pay for it.",
    "The fair in {ally} is the largest in years. A pavilion for {me} would cost money and earn friends.",
  ], [
    ch("Build a great pavilion", { t: -1, rel: { ally: 1 } }, ["The pavilion of {me} is the talk of the fair. Orders follow.", "Crowds fill the pavilion in {ally}, and the merchants come home with contracts."]),
    ch("Let the merchants pay", { t: 1, s: -1 }, ["The merchants build their own pavilion, and keep their own profits.", "A modest pavilion, paid for by the merchants, does modest business."]),
    ch("Stay away", { rel: { ally: -1 } }, ["{me} has no pavilion at the fair. {ally} notices the empty space.", "The best pavilion goes to someone else. {ally} is cooler for a while."], true),
  ]),
  C("fishing", any, "the fishing grounds", "Boats of {rival} in our waters", [
    "Fishing boats from {rival} have been working the grounds off {border}. Our fishermen want them chased off.",
    "The fishermen of {border} say the boats of {rival} are taking their catch. They have rammed one.",
    "Nets were cut in the waters off {border} last week. Each side blames the boats of the other.",
  ], [
    ch("Send gunboats", { m: 1, rel: { rival: -1 } }, ["Gunboats chase the boats of {rival} from the grounds off {border}. {rival} protests.", "{me} sends the navy to guard its fish. {rival} sends a sharp note."]),
    ch("Agree a fishing line", { rel: { rival: 1 }, s: -1 }, ["{me} and {rival} draw a line across the sea. The fishermen of {border} say it is in the wrong place.", "A fishing treaty with {rival} keeps the peace, though not in the harbour taverns of {border}."]),
    ch("Leave the fishermen to it", {}, ["The fishermen sort it out with fists and nets. Nobody drowns, this time.", "{me} stays out of it. The quarrel goes on, on the water."], true),
  ], { needs: ["border"] }),
  C("bordershots", (x) => x.m <= 3, "the shots at the border", "Shots near {border}", [
    "Guards of {rival} fired over the heads of a shepherd near {border}. His flock ran into their side, and they kept it.",
    "There was shooting at a post near {border} last night. Each side says the other fired first.",
    "A patrol of {rival} came too close to {border}. Words were shouted, then shots.",
  ], [
    ch("Make it an incident", { incident: "rival" }, ["{me} raises the shooting at {border} with {rival} as a formal matter.", "The shots near {border} become a diplomatic incident, and {rival} must answer."]),
    ch("Reinforce the post", { t: -1, m: 1 }, ["More soldiers go to the post near {border}. The nights are quieter.", "{me} doubles the guard at {border}. {rival} does the same on its side."]),
    ch("Let it pass", { m: -1 }, ["Nothing is said about the shots near {border}. The shepherd never gets his sheep back.", "{me} lets the shots pass. Guards on the other side grow bolder."], true),
  ], { needs: ["border"] }),
  C("claim", (x) => x.m >= 2, "the old map", "An old map of {border}", [
    "Historians in {rival} have found an old map that puts {border} on their side of the line. Their press is excited.",
    "Newspapers in {rival} print a map from two centuries ago. It shows {border} as theirs.",
    "A professor in {rival} says {border} was always theirs, and has a map to prove it. Politicians there agree.",
  ], [
    ch("Print our own maps", { m: 1, rel: { rival: -1 } }, ["{me} prints older maps still, and better ones. The quarrel over {border} grows.", "Our historians answer the scholars of {rival} with maps of their own. The newspapers on both sides love it."]),
    ch("Offer to talk", { rel: { rival: 1 }, m: -1 }, ["{me} offers to talk about the old maps. {rival} is pleased; some at home call it weakness.", "Talks over the maps of {border} begin. They are mostly about tea."]),
    ch("Ignore the maps", {}, ["{me} says nothing of the maps. In {rival}, the talk of {border} grows.", "The old map is ignored. {rival} keeps printing it."], true, ),
    risk("Laugh it away", 3, { m: 1 }, { demand: "rival" }, ["The government of {me} jokes about the old map. Even in {rival}, people laugh.", "The joke falls flat in {rival}, which now demands {border} outright."]),
  ], { needs: ["border"] }),
  C("rivalstrike", any, "the strikes abroad", "Strikes in {rival}", [
    "Workers in {rival} are on strike across the country. Their leaders ask {me} for help, quietly.",
    "{rival} is shaken by strikes. Some in {home} say this is the moment to press it.",
    "Strike leaders from {rival} have come to {home} looking for money and friends.",
  ], [
    risk("Fund the strikers in secret", 3, { hit: { rival: { s: -1 } } }, { rel: { rival: -1 }, m: -1 }, ["Money from {home} keeps the strikes in {rival} going for weeks.", "The money is traced to {home}. {rival} is outraged, and says so to everyone."]),
    ch("Offer {rival} help", { rel: { rival: 1 }, t: -1 }, ["{me} offers {rival} grain for its striking towns. It is gratefully taken.", "{rival} accepts help from {me} in its hour of trouble, and remembers it."]),
    ch("Stay out of it", {}, ["{me} keeps out of the troubles in {rival}, which end on their own.", "The strikes in {rival} are its own affair. {me} watches."], true),
  ]),
  // ---- war ----
  C("hospital", any, "the field hospitals", "The wounded from {foe}", [
    "The hospitals behind the front against {foe} are full. Wounded men lie in corridors.",
    "Nurses write from the front against {foe} that they have no bandages left.",
    "Trains of wounded from the war with {foe} arrive in {home} every night.",
  ], [
    ch("Build field hospitals", { t: -1, s: 1 }, ["New hospitals open behind the front. The nurses have beds and bandages again.", "{me} pays for field hospitals. Fewer men die of their wounds."]),
    ch("Call for volunteers", { m: 1, t: -1 }, ["Thousands volunteer to nurse the wounded. Their pictures appear in every newspaper.", "The call for nurses is answered across {me}. The hospitals fill with help."]),
    ch("Make do", { s: -1 }, ["The hospitals make do. The letters from the front grow bitter.", "{me} has no money for hospitals. Families learn what that means."], true),
  ]),
  C("medal", any, "the hero", "A hero of the war", [
    "Sergeant {fig} held a bridge against {foe} for two days with a handful of men. The country wants to thank him.",
    "The story of {fig}, who carried six wounded men from the field under fire, is in every paper.",
    "{fig} is the hero of the war with {foe}. The crowds want to see him in {home}.",
  ], [
    ch("Give him the highest medal", { m: 1, t: -1, fig: "a hero of the war with {foe}" }, ["{fig} receives the highest medal in {home}. The crowds roar.", "{me} decorates {fig} in front of the whole cabinet. Recruitment doubles."]),
    ch("Send him on a tour", { s: 1, m: -1, fig: "a war hero who toured {me}" }, ["{fig} tours the towns of {me}, shaking hands. The war feels nearer, and more bearable.", "{fig} speaks in every town square. People stand a little straighter."]),
    ch("Keep him at the front", {}, ["{fig} stays with his men. He says that is where he belongs.", "The hero goes back to the front against {foe}. The papers move on."], true),
  ]),
  C("ceasefireday", any, "the holiday truce", "A truce for the holiday", [
    "Soldiers of {me} and {foe} sang to each other across the lines last night. Officers on both sides want a truce for the holiday.",
    "A message has come across the lines from {foe}: a truce for three days, for the holiday.",
    "Along the front with {foe}, men have stopped shooting for the holiday. The generals want to know what to do.",
  ], [
    ch("Allow the truce", { s: 1, m: -1, rel: { foe: 1 } }, ["The guns fall quiet for three days. The soldiers of {me} and {foe} trade bread and tobacco.", "A holiday truce holds along the front. Both sides return to their trenches a little gentler."]),
    ch("Forbid it", { m: 1, s: -1 }, ["The truce is forbidden. The guns start again at dawn.", "{me} will not stop the war for a holiday. The generals approve."], true),
    risk("Attack during the truce", 3, { m: 1, rel: { foe: -1 } }, { m: -1, rel: { foe: -1 } }, ["The attack takes {foe} by surprise and gains ground.", "The attack during the truce fails, and {me} is called treacherous everywhere."]),
  ]),
  C("conscription", (x) => x.s >= 1, "the draft", "The army needs men", [
    "The generals want more men for the war with {foe}. They ask for a draft of every man under thirty.",
    "Volunteers for the war with {foe} have dried up. The army wants conscription.",
    "The front against {foe} is thin. A draft would fill it, and empty the farms of {prov}.",
  ], [
    ch("Order the draft", { m: 1, s: -1 }, ["The draft is ordered. Young men leave {prov} in their thousands.", "{me} calls up its young men. The army is grateful; the mothers are not."]),
    ch("Pay a bounty for volunteers", { t: -1 }, ["A bounty brings in enough volunteers. The treasury pays for each one.", "Volunteers come for the bounty. Some desert once it is spent."]),
    ch("Hold the line with what we have", { m: -1 }, ["The army holds with what it has. The generals complain to anyone who will listen.", "{me} refuses the draft. The front against {foe} is stretched thin."], true),
  ]),
];
