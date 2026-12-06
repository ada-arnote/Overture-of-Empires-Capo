// SPDX-License-Identifier: AGPL-3.0-or-later
// Storylines (rules version 8): short arcs of three to five linked cards over several turns. The first card of each
// is drawn like any other; the rest come only as follow-ups (only: true), a few turns after the answer that leads to
// them (then, after), and keep the slots the first card filled: the same rival, the same province, the same adviser.
// Some reach land and other countries through the rules already in place: a border incident, a demand for a
// province, a push on a rival's gauges, an order of war put before the player for the next turn.
export const ARCS = (C, ch, risk, any) => [
  // ---- a succession crisis ----
  C("heir-1", (x) => x.turn >= 3, "the heir question", "Who will follow you?", [
    "Your doctors have told you to rest, and the whole of {home} seems to know it. {person}, your {seat}, and {person2}, your {seat2}, are both said to be counting their friends.",
    "A cold that would not pass kept you in bed for a fortnight. In that fortnight, {person} and {person2} both began to talk as if the chair were empty.",
    "The papers of {home} have started to print lists of who might lead {me} next. Two names top every list: {person} and {person2}.",
  ], [
    ch("Name {person} your heir", { fav: { person: 2, person2: -1 }, s: 1, then: "heir-2", after: 2, mark: { won: "person" } }, ["You name {person} as the one to follow you. {person2} congratulates them in public and says nothing in private.", "{me} has an heir: {person}. The lists in the papers stop, and a quieter count begins."]),
    ch("Name {person2} your heir", { fav: { person: -1, person2: 2 }, s: 1, then: "heir-2", after: 2, mark: { won: "person2" } }, ["You name {person2} as the one to follow you. {person} smiles for the cameras and leaves early.", "The choice falls on {person2}. {person}'s friends begin to meet in the evenings."]),
    ch("Say you are going nowhere", { m: 1, s: -1, then: "heir-2", after: 3 }, ["You tell {home} you are going nowhere. The talk goes quiet, and waits.", "{me} is told its leader is in good health and better spirits. The two camps keep counting all the same."], true),
  ], { arc: "heir" }),
  C("heir-2", any, "the two camps", "Two camps at court", [
    "Ministers in {home} now sit at two tables at every dinner: one around {person}, one around {person2}. Business is slower for it.",
    "Letters go back and forth between the offices of {person} and {person2}, and none of them is friendly. The civil service is choosing sides.",
    "The succession has split the government. {person} and {person2} both have friends in the press, and the press is enjoying itself.",
  ], [
    ch("Call both in and knock heads together", { m: 1, fav: { person: -1, person2: -1 }, then: "heir-3", after: 2 }, ["You call {person} and {person2} to your office and tell them to stop. They do, for a while.", "Both rivals leave your office red in the face. The dinners at two tables end, for now."]),
    risk("Let the assembly settle it", 3, { s: 1, then: "heir-3", after: 2 }, { s: -1, then: "heir-3", after: 1 }, ["The assembly debates the succession calmly and passes a rule for it. Both camps accept it.", "The assembly debate turns into a shouting match. Both camps walk out, and the streets take sides."]),
    ch("Let them fight it out", { m: -1, then: "heir-3", after: 2 }, ["You leave {person} and {person2} to fight it out. The government has time for little else.", "The two camps are left to it. Laws wait while the ministers quarrel."], true),
  ], { only: true, arc: "heir" }),
  C("heir-3", any, "the succession settled", "The succession is settled", [
    "The question of who comes after you has run its course. {person} and {person2} wait to hear your last word on it.",
    "At last the talk of succession has worn itself out. One more decision will close it, and both {person} and {person2} know it.",
    "{home} is tired of the succession. The papers want it over, and so do you.",
  ], [
    ch("Write the succession into law", { s: 1, m: 1, fav: { person: -1, person2: -1 } }, ["The succession is written into law. Whatever happens, {me} knows who will follow.", "A short law settles the succession. The country breathes out."]),
    // rules version 9: the loser of the succession is the one sent abroad, and only when there was a winner
    { ...ch("Send {person2} abroad as an ambassador", { fav: { person2: -1 }, s: 1 }, ["{person2} is offered a fine embassy far from {home}, and takes it with a tight smile.", "{person2}'s camp loses its leader to a post abroad. Its members drift back to work."]), won: "person" },
    ch("Leave it open", { m: -1 }, ["You leave the question open. It will come back, as such questions do.", "Nothing is written down. Both camps take heart from that."], true),
    { ...ch("Send {person} abroad as an ambassador", { fav: { person: -1 }, s: 1 }, ["{person} is offered a fine embassy far from {home}, and takes it with a tight smile.", "{person}'s camp loses its leader to a post abroad. Its members drift back to work."]), won: "person2" },
  ], { only: true, arc: "heir" }),

  // ---- a spy affair ----
  C("mole-1", any, "the leak at the ministry", "A leak at the ministry", [
    "Plans meant for only three people in {home} have turned up in the papers of {rival}. Someone is talking.",
    "{rival} answered a note from {me} before it was even sent. The ministry in {home} has a leak, and everyone knows it.",
    "Secret figures from the ministry in {home} were read aloud in the assembly of {rival}. Your security chiefs have gone pale.",
  ], [
    ch("Start a quiet hunt", { then: "mole-2", after: 1 }, ["A small team begins a quiet hunt for the leak. Nobody is told why their desks were searched.", "Nameless officers begin to read the ministry's mail. The hunt is on."]),
    ch("Make a public fuss", { m: 1, rel: { rival: -1 }, then: "mole-2", after: 2 }, ["{me} accuses {rival} of spying, loudly and in public. Whoever the leak is goes to ground.", "The government denounces {rival}'s spies before the cameras. The leak goes quiet, for now."]),
    ch("Change the codes and move on", { t: -1 }, ["New codes are bought and the old ones burned. The leak, whoever it is, has to start again.", "The ministry changes its codes at some cost. Nobody is caught."], true),
  ], { arc: "mole" }),
  C("mole-2", any, "the trail to the embassy", "The trail leads to {rival}", [
    "The hunters have a name: a cipher clerk who meets a man from {rival}'s embassy every second Thursday.",
    "A clerk with debts and a new car has been seen at a café with an attaché of {rival}. The hunters want to know what to do.",
    "The leak is a clerk in the cipher room, paid by {rival}. He does not yet know he has been found.",
  ], [
    ch("Arrest him at once", { m: 1, rel: { rival: -1 } }, ["The clerk is arrested at the café, with the papers in his coat. {rival} recalls its attaché.", "Police take the clerk mid-sentence. {rival} says it has never heard of him."]),
    ch("Turn him", { then: "mole-3", after: 2 }, ["The clerk is shown what he faces and offered another way. He agrees to work for {me} now.", "Faced with prison, the clerk changes sides. {rival} will go on reading his reports, never knowing who writes them."]),
    ch("Watch and learn", { then: "mole-3", after: 1 }, ["The clerk is left in place and followed. Every Thursday, the hunters learn a little more.", "Nobody touches the clerk. The hunters watch who else he meets."], true),
  ], { only: true, arc: "mole" }),
  C("mole-3", any, "the double game", "A double game", [
    "The clerk can be made to carry whatever {me} wants {rival} to read. A chance has come to feed {rival} something large.",
    "Through the clerk, {rival} believes it knows {me}'s plans. Your officers propose one great lie.",
    "The clerk's line to {rival} is still open. Your officers want to use it once, for something that matters, before it is found out.",
  ], [
    risk("Feed them a false army plan", 3, { m: 1, hit: { rival: { m: -1 } } }, { rel: { rival: -1 }, m: -1, then: "mole-4", after: 1 }, ["{rival} moves its troops to meet an army that never comes, and its generals are laughed at.", "{rival} sees through the lie and arrests {me}'s agents in reply. Its papers call {me} a nest of liars."]),
    ch("Trade him for your own agents", { rel: { rival: 1 }, m: -1, then: "mole-4", after: 1 }, ["{me} offers to trade the clerk for its own people held in {rival}. {rival} agrees to meet.", "A quiet exchange is proposed. {rival} says yes through a third country."]),
    ch("Close the game quietly", {}, ["The clerk is given a new name and retired to a small town. The affair ends without a word.", "The double game is closed before it can go wrong. Nobody ever writes about it."], true),
  ], { only: true, arc: "mole" }),
  C("mole-4", any, "the exchange on the bridge", "The exchange on the bridge", [
    "At dawn, on a bridge near the border with {rival}, prisoners are to cross each way. Everyone is nervous.",
    "The exchange with {rival} is set for a foggy morning on a river bridge. Cameras are already waiting on both banks.",
    "A car waits at each end of a border bridge. {rival}'s people and yours are about to change places.",
  ], [
    ch("Go through with it", { s: 1, m: -1, rel: { rival: 1 } }, ["The exchange goes smoothly. Families embrace on the far bank, and the affair is closed.", "The prisoners walk across the bridge both ways. {me} gets its people home."]),
    ch("Demand one more name", { m: 1, rel: { rival: -1 } }, ["{me} asks for one more prisoner at the last minute. {rival} gives way, furious.", "The exchange is held up for an hour while {me} bargains. It gets its extra name, and an enemy."]),
    ch("Call it off", { rel: { rival: -1 } }, ["The cars turn back at the bridge. Nobody crosses, and nobody forgets.", "{me} calls off the exchange. Its people stay in {rival}'s cells."], true),
  ], { only: true, arc: "mole" }),

  // ---- a reform with opponents ----
  C("reform-1", any, "the great reform", "A great reform", [
    "{person}, your {seat}, brings a reform of the courts and the land registry, ready for a vote. {person2} has already called it a disaster.",
    "{person} has spent a year on a plan to clean up the ministries and sell off the old monopolies. {person2} calls it an attack on the country's backbone.",
    "A sweeping reform lies ready on {person}'s desk: new courts, new tax rolls, fewer old privileges. {person2} is gathering the opposition.",
  ], [
    ch("Back the reform", { fav: { person: 1, person2: -1 }, m: 1, then: "reform-2", after: 1 }, ["The government puts its weight behind {person}'s reform. {person2} goes to the opposition benches to talk.", "{me} backs the reform in full. Its opponents begin to organise the same night."]),
    ch("Water it down", { fav: { person: -1 }, s: 1 }, ["The reform is cut to a few small changes. {person} calls it a betrayal; nobody else much minds.", "A milder reform passes without trouble. {person} sulks for a week."]),
    ch("Put it off a year", { fav: { person: -1 } }, ["The reform goes into a drawer for a year. {person} keeps a copy in their own desk.", "{person}'s reform is put off. The old ways carry on."], true),
  ], { arc: "reform" }),
  C("reform-2", any, "the reform's opponents", "The opponents organise", [
    "Landowners, old judges and the owners of the monopolies have formed a league against the reform. {person2} speaks at its meetings.",
    "A league against the reform holds its first rally in {home}. {person2} is on the platform, and so is a great deal of money.",
    "The reform's enemies have found each other: the old families, the guilds and {person2}. Their posters are everywhere in {home}.",
  ], [
    ch("Dismiss {person2}", { dismiss: "person2", m: 1, s: -1, then: "reform-3", after: 1 }, ["{person2} is dismissed from the council. The league has a martyr now, and a speaker with time on their hands.", "{person2} is out of the government. The league's next rally is twice as large."]),
    ch("Buy off the landowners", { t: -1, s: 1, then: "reform-3", after: 2 }, ["The landowners are promised compensation. Half of them leave the league.", "Money for the old families splits the league. {person2} is left with the loudest and fewest."]),
    ch("Let them rally", { then: "reform-3", after: 1 }, ["The league rallies, shouts and goes home. The vote is still to come.", "{me} lets the league have its say. The vote draws near."], true),
  ], { only: true, arc: "reform" }),
  C("reform-3", any, "the reform vote", "The reform comes to a vote", [
    "The assembly votes on {person}'s reform this week. The count is close, and every member has been visited twice.",
    "It comes down to a vote. {person} thinks the reform will pass by a handful; the league thinks it will fail by more.",
    "The day of the reform vote has come. Crowds for and against wait outside the assembly in {home}.",
  ], [
    risk("Whip every vote", 3, { m: 1, fav: { person: 1 } }, { m: -1, fav: { person: -1 } }, ["The reform passes by eleven votes. {person} is carried out of the assembly on supporters' shoulders.", "The reform falls by four votes. {person} sits alone on the bench long after the others have gone."]),
    ch("Offer a compromise on the floor", { s: 1, fav: { person: -1 } }, ["A last compromise wins the vote. The reform passes, smaller and safer.", "Half a reform passes with a large majority. The league claims victory too."]),
    ch("Withdraw it", { m: -1, fav: { person: -1 } }, ["The reform is withdrawn on the morning of the vote. The league cheers in the street.", "{me} pulls the reform rather than lose. {person} is left to explain."], true),
  ], { only: true, arc: "reform" }),

  // ---- a border war that grows ----
  C("bw-1", any, "the shots at the border", "Shots at {border}", [
    "Patrols from {me} and {rival} have fired on each other near {border}. One soldier is dead, and each side blames the other.",
    "In the hills near {border}, soldiers of {rival} and {me} exchanged fire at dusk. The villages there have not slept since.",
    "Shots were fired across the line near {border} last night. {rival} says its men were fired on first; your officers say the same.",
  ], [
    ch("Send more troops to the border", { m: 1, t: -1, incident: "rival", then: "bw-2", after: 1 }, ["More troops march to {border}. {rival}'s patrols come closer the next night.", "{me} reinforces {border}. The line there is now an armed camp."]),
    ch("Ask {rival} for a joint inquiry", { rel: { rival: 1 }, m: -1 }, ["{me} proposes a joint inquiry into the shooting at {border}. {rival} agrees, and the line goes quiet.", "Officers of both sides walk the ground at {border} together. Nobody fires again this season."]),
    ch("Say nothing", { then: "bw-2", after: 2 }, ["{me} says nothing about the shots at {border}. {rival} takes the silence for weakness.", "The shooting at {border} goes unanswered. {rival}'s patrols grow bolder."], true),
  ], { needs: ["border"], arc: "bw" }),
  C("bw-2", any, "the troops massing", "Troops mass at {border}", [
    "{rival} has moved two divisions toward {border}. Its papers now say the province was always its own.",
    "Columns of {rival}'s trucks have been seen on the roads to {border}. Its ministers speak of old maps and old wrongs.",
    "The quarrel over {border} has grown. {rival} has troops on the line and a claim in its papers.",
  ], [
    ch("Stand firm", { m: 1, cause: "rival", demand: "rival", then: "bw-3", after: 2 }, ["{me} says it will not give an inch at {border}. {rival} answers with a formal demand for the province.", "The government stands firm on {border}. {rival} puts its claim in writing."]),
    risk("Seek help from {ally}", 3, { rel: { ally: 1 }, hit: { rival: { m: -1 } } }, { rel: { ally: -1 }, demand: "rival", then: "bw-3", after: 2 }, ["{ally} warns {rival} publicly to leave {border} alone. {rival}'s troops go back to barracks.", "{ally} will not take sides. {rival} feels free to demand {border} outright."]),
    ch("Pull back a few miles", { s: 1, m: -1, demand: "rival", then: "bw-3", after: 2 }, ["{me}'s troops pull back from the line. {rival} takes it as an invitation and demands {border}.", "A step back at {border} calms the villages and emboldens {rival}, which now asks for the province."], true),
  ], { only: true, arc: "bw" }),
  C("bw-3", any, "the mobilisation", "{rival} mobilises", [
    "{rival} has called up its reserves. Troop trains are moving all over the country, and some are heading for {border}.",
    "In {rival}, the reserves have been called up and schools turned into barracks. The quarrel over {border} is close to war.",
    "{rival} mobilises. The generals of {me} want an answer by morning.",
  ], [
    ch("Strike first", { m: 1, war: "rival" }, ["{me} prepares to strike before {rival} is ready. An order of war waits on your desk.", "The generals get the order they wanted. War with {rival} is a turn away."]),
    ch("Mobilise in turn", { t: -1, m: 1, cause: "rival", then: "bw-4", after: 1 }, ["{me} calls up its own reserves. Two armies face each other across {border}.", "The reserves of {me} report for duty. The border is quiet in the way a held breath is quiet."]),
    ch("Make one last offer", { rel: { rival: 1 }, m: -1, then: "bw-4", after: 1 }, ["{me} offers {rival} talks on {border}, with no conditions. {rival} says it will think about it.", "A last offer goes to {rival}. Its reply is slow, but it is not a no."], true),
  ], { only: true, arc: "bw" }),
  C("bw-4", any, "the last talks", "The last chance for talks", [
    "Delegates of {me} and {rival} meet in a railway carriage near {border}. The armies wait for what they say.",
    "Talks on {border} open in a neutral town. Both sides have brought maps, and both have brought generals.",
    "This is the last chance to settle {border} without war. The delegates of {rival} have come, and they look tired.",
  ], [
    risk("Bargain hard", 3, { m: 1, rel: { rival: 1 } }, { rel: { rival: -1 }, war: "rival" }, ["{rival} gives way on {border} and the armies go home. The papers of {me} call it a victory.", "The talks break down over a single hill. {rival} walks out, and the generals have their way."]),
    ch("Split the difference", { s: 1, rel: { rival: 1 }, m: -1 }, ["The line at {border} is redrawn by a few fields either way. Both armies go home grumbling.", "A compromise on {border} is signed. Nobody is pleased and nobody dies."]),
    ch("Walk out", { m: 1, war: "rival" }, ["{me}'s delegates walk out of the carriage. An order of war on {rival} waits for the next turn.", "The talks end with a slammed door. The generals of {me} are told to be ready."]),
    ch("Let the talks drag on", { t: -1 }, ["The talks drag on through the season. The armies stay where they are, at great cost.", "Nobody signs and nobody fights. The armies at {border} eat the treasury."], true),
  ], { only: true, arc: "bw" }),

  // ---- a famine ----
  C("fam-1", any, "the blight", "Blight in {prov}", [
    "A blight has turned the potato fields of {prov} black. The farmers say it will be a hard winter.",
    "The crops of {prov} are rotting in the ground. Agronomists from {home} say the blight will spread next year if nothing is done.",
    "In {prov} the harvest has failed for a second time. The granaries there are half empty already.",
  ], [
    ch("Buy seed and stores now", { t: -1, then: "fam-2", after: 2 }, ["{me} buys seed and grain for {prov} before prices rise. The bill is large, but the stores are full.", "Grain is bought early for {prov}. The treasury pays, and the warehouses fill."]),
    ch("Burn the blighted fields", { s: -1, then: "fam-2", after: 2 }, ["The blighted fields of {prov} are burned. The farmers weep, and the blight goes no further.", "Smoke hangs over {prov} as the sick fields burn. Next year's crop may be saved."]),
    ch("Hope for a better spring", { then: "fam-2", after: 1 }, ["{me} waits for a better spring. In {prov}, the people tighten their belts.", "Nothing is done about the blight in {prov}. The farmers start to sell their animals."], true),
  ], { arc: "famine" }),
  C("fam-2", any, "the hunger", "Hunger in {prov}", [
    "There is hunger in {prov}. Children are being sent to relatives in {home}, and the price of bread has doubled.",
    "Soup kitchens have opened in every town of {prov}. The queues are longer every week.",
    "In {prov}, people are eating next year's seed. The governor writes to {home} every day now.",
  ], [
    ch("Open the state kitchens", { t: -1, s: 1, then: "fam-4", after: 2 }, ["State kitchens open across {prov}. Nobody starves this winter.", "{me} feeds {prov} from the public purse. The queues are long, but they move."]),
    ch("Ask {ally} for grain", { rel: { ally: 1 }, m: -1, then: "fam-4", after: 2 }, ["Ships from {ally} arrive with grain for {prov}. Some in {home} call it begging.", "{ally} sends grain, and {prov} eats. The gratitude is real, and so is the debt."]),
    ch("Fix the price of bread", { s: -1, then: "fam-3", after: 1 }, ["Bread prices are fixed by law. The bakers of {prov} close their shops rather than sell at a loss.", "A fixed price empties the bakeries of {prov} by noon each day."]),
    ch("Leave it to the markets", { then: "fam-3", after: 1 }, ["The markets are left to find bread for {prov}. They find it for those who can pay.", "{me} lets prices do their work. In {prov}, many cannot pay them."], true),
  ], { only: true, arc: "famine" }),
  C("fam-3", any, "the bread riots", "Bread riots in {prov}", [
    "Crowds in {prov} have broken into a grain store and fought the police. The governor asks for soldiers.",
    "There are bread riots in the towns of {prov}. A bakery has burned and a policeman is in hospital.",
    "Hungry crowds in {prov} have stopped a grain train and emptied it. The governor has lost control of two towns.",
  ], [
    ch("Send both food and soldiers", { t: -1, s: 1, then: "fam-4", after: 2 }, ["Food and soldiers arrive in {prov} together. The riots end within a week.", "Soldiers guard the grain trains and the grain goes to the towns. {prov} grows quiet."]),
    risk("Send the soldiers alone", 3, { s: 1, m: -1, then: "fam-4", after: 2 }, { s: -1, m: -1 }, ["The soldiers restore order in {prov} without a shot. The crowds go home hungry.", "The soldiers fire on a crowd in {prov}. The riots become something worse."]),
    ch("Let the governor handle it", { m: -1, then: "fam-4", after: 2 }, ["The governor of {prov} is left to handle the riots. He does, slowly and badly.", "{home} looks away from {prov}. The riots burn themselves out."], true),
  ], { only: true, arc: "famine" }),
  C("fam-4", any, "the first good harvest", "The first harvest after the famine", [
    "The fields of {prov} are green again. The first harvest since the famine is coming in, and it is a good one.",
    "Bread is cheap again in {prov}. People there are asking who should be thanked, and who should be blamed.",
    "The famine in {prov} is over. Its people remember who fed them and who did not.",
  ], [
    ch("Hold a harvest festival", { m: 1, t: -1 }, ["A harvest festival fills the squares of {prov}. The government's ministers dance badly and are cheered.", "{prov} celebrates its harvest. The government takes some of the credit, and is given it."]),
    ch("Build new granaries", { t: -1, s: 1 }, ["New granaries go up in {prov}, against the next bad year.", "{me} builds stores in {prov} so that this does not happen again."]),
    ch("Let life go on", {}, ["Life in {prov} goes back to what it was. The famine becomes a story the old tell.", "The harvest is gathered and the famine forgotten, except by those who lived it."], true),
  ], { only: true, arc: "famine" }),

  // ---- a rival's collapse ----
  C("col-1", any, "a neighbour in trouble", "Trouble in {rival}", [
    "Strikes have closed the factories of {rival}, and its government has lost two votes in a month. Its exiles in {home} ask for help.",
    "{rival} is shaking. Its currency has fallen, its ministers resign one after another, and its opposition knocks at {me}'s door.",
    "The government of {rival} is in trouble at home. Its opponents have come to {home} to ask what {me} would do.",
  ], [
    ch("Fund the opposition in {rival}", { t: -1, hit: { rival: { s: -1 } }, rel: { rival: -1 }, then: "col-2", after: 2 }, ["Money from {home} reaches the opposition in {rival}. The strikes there grow.", "{me} quietly pays the enemies of {rival}'s government. The troubles there deepen."]),
    ch("Offer {rival} a loan", { t: -1, rel: { rival: 1 }, s: 1 }, ["{me} lends {rival} money to steady its currency. Its government is grateful, and still standing.", "A loan from {me} buys {rival} a quiet winter. Its leaders will remember it."]),
    ch("Watch from the border", { then: "col-2", after: 2 }, ["{me} watches the troubles in {rival} and does nothing. They run their course without help.", "The government of {me} keeps its distance. {rival} sinks a little further."], true),
  ], { arc: "collapse" }),
  C("col-2", any, "the neighbour's fall", "{rival}'s government falls", [
    "The government of {rival} has fallen. Nobody is quite in charge, and the army there is split three ways.",
    "{rival} has no government this morning. Its ministers have fled or been arrested, and its regions are going their own way.",
    "In {rival}, the old government has collapsed. A committee claims power in the capital; the provinces ignore it.",
  ], [
    ch("Recognise the new committee", { rel: { rival: 1 }, m: -1, then: "col-3", after: 2 }, ["{me} is the first to recognise the new rulers of {rival}. They will not forget who came first.", "The committee in {rival} gets {me}'s recognition. Others follow, slowly."]),
    ch("Back the old government in exile", { rel: { rival: -1 }, m: 1, hit: { rival: { s: -1 } }, then: "col-3", after: 2 }, ["{me} shelters the fallen ministers of {rival} and calls them its rightful government. The chaos there deepens.", "The old rulers of {rival} set up an office in {home}. The new ones call it an act of war."]),
    ch("Close the border", { s: 1, t: -1, then: "col-3", after: 2 }, ["{me} closes its border with {rival} until the dust settles.", "Troops line the border with {rival}. Whatever happens there will happen without {me}."], true),
  ], { only: true, arc: "collapse" }),
  C("col-3", any, "the plea from across the border", "A plea from across the border", [
    "Towns across the border in {rival} ask {me} to protect them from the chaos. Some of their people speak your language.",
    "A delegation from the border towns of {rival} arrives in {home}. They want {me}'s soldiers, and some want {me}'s flag.",
    "The border districts of {rival} are lawless. Their mayors ask {me} for help, and your generals say help would be easy.",
  ], [
    ch("March in to restore order", { m: 1, war: "rival", cause: "rival" }, ["{me} decides to march into {rival} to restore order. An order of war waits on your desk for the next turn.", "The generals are told to prepare. {rival}'s chaos may become {me}'s land."]),
    ch("Send aid, not soldiers", { t: -1, rel: { rival: 1 }, s: 1 }, ["Trucks of food and medicine cross into {rival}. The border towns are grateful.", "{me} sends aid across the border. No flags go with it."]),
    ch("Claim the right, and wait", { cause: "rival", m: 1, rel: { rival: -1 } }, ["{me} says it has the right to protect those towns, and waits to see if it must.", "A claim is made in the papers of {home}. {rival}'s new rulers hear it clearly."]),
    ch("Turn them away", { m: -1 }, ["The delegation is thanked and sent home. The border towns are left to their fate.", "{me} turns the mayors away. Some of them weep on the train home."], true),
  ], { only: true, arc: "collapse" }),

  // ---- a plague ----
  C("plg-1", any, "the strange sickness", "A strange sickness in {prov}", [
    "Doctors in {prov} report a sickness they have not seen before. Twelve are dead in a fortnight, and the hospital is full.",
    "A fever with a rash has appeared in the port towns of {prov}. The doctors there ask for help from {home}.",
    "Something new is killing people in {prov}. It started at the docks, and it is moving inland.",
  ], [
    ch("Close the ports of {prov}", { t: -1, s: 1, then: "plg-2", after: 2 }, ["The ports of {prov} are closed. Ships wait offshore and trade waits with them.", "{prov} is shut to the sea. The sickness slows."]),
    ch("Send doctors and say little", { t: -1, then: "plg-2", after: 1 }, ["Doctors go quietly to {prov}. The papers are asked not to frighten anyone.", "A team from {home} goes to {prov}. Little is said in public."]),
    ch("Wait for the doctors' report", { then: "plg-2", after: 1 }, ["{me} waits for the doctors in {prov} to know more. The sickness does not wait.", "The report from {prov} is awaited. Meanwhile, more beds fill."], true),
  ], { arc: "plague" }),
  C("plg-2", any, "the spreading sickness", "The sickness spreads", [
    "The sickness has reached {home}. Theatres are empty and schools are closing of their own accord.",
    "Cases are reported in three provinces now. People in {home} wear cloths over their faces in the trams.",
    "It has spread beyond {prov}. The doctors say the next month decides everything.",
  ], [
    ch("Close the schools and halls", { s: 1, t: -1, m: -1, then: "plg-3", after: 2 }, ["Schools, halls and churches are closed by order. The streets of {home} are silent.", "{me} shuts every place where people gather. The sickness has fewer places to go."]),
    risk("Keep the country open", 3, { t: 1, then: "plg-3", after: 2 }, { s: -1, m: -1, then: "plg-3", after: 1 }, ["The country stays open, and the sickness fades on its own. The doctors are puzzled and relieved.", "The hospitals overflow, and crowds blame the government for keeping the country open."]),
    ch("Leave it to the doctors", { then: "plg-3", after: 2 }, ["The doctors are left to fight it as they see fit. Some do well; some do not.", "{me} lets the doctors decide. They disagree loudly with each other."], true),
  ], { only: true, arc: "plague" }),
  C("plg-3", any, "the end of the sickness", "The sickness ends", [
    "The sickness is fading. The doctors who fought it are tired, and some of them are angry.",
    "No new cases in a month. {home} opens its doors again, and counts its dead.",
    "The sickness is over. People in {home} want to know why it went the way it did.",
  ], [
    ch("Honour the doctors", { m: 1, t: -1 }, ["The doctors are given medals in {home}. The crowd stands for them.", "A day is set aside to honour those who fought the sickness. The government stands with them."]),
    ch("Hold an inquiry", { s: 1, m: -1 }, ["An inquiry into the sickness is opened. Its report will not be kind.", "{me} asks how the sickness spread. The answers embarrass several ministries."]),
    ch("Move on", {}, ["{me} moves on. The sickness becomes a line in the year's chronicle.", "Life returns, and the sickness is quickly forgotten by everyone but the bereaved."], true),
  ], { only: true, arc: "plague" }),

  // ---- a general's ambition ----
  C("gen-1", (x) => x.m <= 3, "the popular general", "{person} grows popular", [
    "{person}, your {seat}, is cheered wherever they go. The officers love them, and the crowds have begun to as well.",
    "Posters of {person}, your {seat}, have appeared in {home}. Nobody in the government ordered them.",
    "{person}, your {seat}, gave a speech to the cadets that was printed in every paper. It said more about the country than about the army.",
  ], [
    ch("Give {person} more to do", { fav: { person: 1 }, m: 1, s: -1, then: "gen-2", after: 2 }, ["{person} is given new duties and a larger staff. Their star rises with yours, for now.", "{me} puts {person}'s popularity to work. They thank you, and their following grows."]),
    ch("Rein {person} in", { fav: { person: -1 }, then: "gen-2", after: 2 }, ["{person} is told to keep out of politics. They salute and say nothing.", "A quiet word puts {person} back in their place. Their officers notice."]),
    ch("Let it be", { then: "gen-2", after: 3 }, ["You let {person} enjoy the cheers. Most generals never do more than that.", "Nothing is done about the posters. More appear."], true),
  ], { seat: "war", arc: "general" }),
  C("gen-2", any, "the general's speech", "The general's speech", [
    "{person} has spoken at a veterans' rally and said the country needs a firmer hand. Everyone knows whose hand they meant.",
    "In a speech to old soldiers, {person} criticised the government's softness. The crowd chanted their name.",
    "{person}'s latest speech was about order, honour and weak ministers. It was not about the army at all.",
  ], [
    ch("Dismiss {person}", { dismiss: "person", s: -1, m: 1 }, ["{person} is dismissed by letter. Some officers resign with them; most stay.", "{me} removes {person} from office. The rallies stop, and the barracks grumble."]),
    ch("Give {person} a war to fight", { fav: { person: 2 }, war: "rival" }, ["{person} is promised a campaign against {rival}. The order of war waits on your desk.", "The general's energy is turned on {rival}. An order of war is drawn up for next turn."]),
    ch("Watch the barracks", { m: -1, then: "gen-3", after: 2 }, ["The police watch the barracks and {person}'s friends. Nothing happens, yet.", "{me} keeps an eye on {person}. {person} keeps an eye on {me}."], true),
  ], { only: true, arc: "general" }),
  C("gen-3", any, "the tanks in the square", "Tanks in the square", [
    "Before dawn, tanks loyal to {person} rolled into the main square of {home}. They say they are there to protect you.",
    "{person}'s soldiers have surrounded the radio station in {home}. {person} asks to see you, politely.",
    "{person} has made a move. Troops hold the bridges of {home}, and the city waits to see who gives way.",
  ], [
    risk("Face them down", 4, { m: 1, s: 1, dismiss: "person" }, { s: -1, m: -1, fav: { person: 2 } }, ["You walk into the square and the soldiers lower their guns. {person} is arrested by their own men.", "You face the soldiers and they do not move. {person} gets everything they asked for."]),
    ch("Negotiate", { fav: { person: 1 }, m: -1, s: 1 }, ["{person} is given a seat at the cabinet table and the tanks go home. The price is high.", "A deal is struck in a back room. The tanks leave the square by noon."]),
    ch("Wait them out", { s: -1 }, ["You wait. The soldiers grow bored and hungry, and by evening most have gone home.", "Nobody fires and nobody yields. The square empties slowly."], true),
  ], { only: true, arc: "general" }),

  // ---- a banking panic ----
  C("pan-1", (x) => x.t <= 3, "the rumours on the exchange", "Rumours on the exchange", [
    "Rumours on the exchange in {home} say a great bank lent too much and cannot pay. {person}, your {seat}, wants to act before the rumours grow.",
    "Shares in the big banks of {home} fell sharply this week. {person}, your {seat}, says a panic is close.",
    "Brokers in {home} whisper that one of the old banks is rotten. {person}, your {seat}, has seen its books and is worried.",
  ], [
    ch("Say the banks are sound", { m: 1, t: -1, then: "pan-2", after: 1 }, ["The government declares the banks of {me} sound. The exchange steadies, for a day.", "{person} tells the press there is nothing to fear. Some believe it."]),
    ch("Inspect the bank quietly", { fav: { person: 1 }, t: -1, then: "pan-2", after: 2 }, ["Inspectors go into the bank by the back door. What they find is not good.", "{person} sends inspectors. The rumours do not stop, but the facts are known."]),
    ch("Say nothing", { then: "pan-2", after: 1 }, ["{me} says nothing about the banks. The rumours do the talking.", "The exchange is left to itself. It does not calm down."], true),
  ], { seat: "treasury", arc: "panic" }),
  C("pan-2", any, "the run on the banks", "A run on the banks", [
    "Queues have formed outside every bank in {home} since dawn. People want their money, all of it, today.",
    "The run has started. Savers in {home} are pulling their money out faster than the tellers can count it.",
    "Banks in {home} ran out of cash and closed their doors at noon. The queues outside are angry.",
  ], [
    ch("Guarantee every deposit", { t: -1, s: 1, fav: { person: 1 }, then: "pan-3", after: 2 }, ["The state guarantees every deposit in {me}. The queues melt away by evening.", "{person} announces the guarantee on the radio. By morning, people are putting money back."]),
    ch("Close the banks for a week", { s: -1, then: "pan-3", after: 1 }, ["The banks are closed for a week by order. Nobody can get money, and nobody can lose it.", "A bank holiday stops the run. Shops in {home} take promises instead of cash."]),
    ch("Let the weak banks fail", { s: -1, m: 1 }, ["Two banks fail and the rest survive. Prudent people approve; ruined ones do not.", "{me} lets the weak banks go under. The strong ones are stronger for it."], true),
  ], { only: true, arc: "panic" }),
  C("pan-3", any, "the bankers' terms", "The bankers' terms", [
    "The panic is passing, but the great banks want a price for their help: lighter rules and a seat in the treasury.",
    "Bankers come to {home} with an offer to steady the system for good. Their terms are written in very small print.",
    "The run is over. Now the bankers who stood firm want to be paid for it.",
  ], [
    ch("Accept their terms", { t: 1, m: -1, fav: { person: 1 } }, ["The bankers get their terms. The treasury is steadier and the papers are furious.", "{me} accepts the bankers' price. Money flows again."]),
    ch("Pass strict new rules instead", { s: 1, fav: { person: -1 } }, ["New rules bind the banks of {me}. The bankers complain and obey.", "{me} answers the panic with stricter rules. {person} thinks it goes too far."]),
    ch("Let things return to normal", {}, ["Nothing changes. The banks go back to what they were doing before.", "The panic passes and is forgotten. The bankers are relieved."], true),
  ], { only: true, arc: "panic" }),

  // ---- an affair at court ----
  C("aff-1", any, "the letters", "Letters found", [
    "A bundle of love letters from {person}, your {seat}, to a married singer has been found in a hotel room. A journalist has copies.",
    "{person}, your {seat}, has written foolish letters to someone they should not have been writing to. A journalist in {home} wants to know what you will say.",
    "Private letters written by {person}, your {seat}, are in the hands of a newspaper. They are more silly than wicked, but they are very silly.",
  ], [
    ch("Buy the letters back", { t: -1, fav: { person: 1 } }, ["The letters are bought back quietly. {person} owes you a great deal now.", "A sum changes hands and the letters are burned. {person} is grateful."]),
    ch("Let the paper print them", { m: -1, fav: { person: -1 }, then: "aff-2", after: 1 }, ["The letters are printed. {home} reads them on the trams and laughs.", "The paper prints them, and {person} is a joke by noon."]),
    ch("Do nothing yet", { then: "aff-2", after: 1 }, ["You wait to see what the paper will do. It prints them, of course.", "Nothing is done. The letters appear on the front page."], true),
  ], { arc: "affair" }),
  C("aff-2", any, "the affair in the press", "The affair is front-page news", [
    "Every paper in {home} has the story of {person}'s letters. The opposition asks whether someone so foolish should hold office.",
    "{person}'s letters are read aloud in cafés and on the radio. The opposition demands a hearing.",
    "The affair of the letters will not go away. Cartoonists draw {person} with a quill and a broken heart.",
  ], [
    ch("Stand by {person}", { m: -1, fav: { person: 1 }, then: "aff-3", after: 2 }, ["You stand by {person} in public. It costs you, and they know it.", "{me} backs {person}. The opposition presses its attack."]),
    ch("Accept their resignation", { dismiss: "person", m: 1 }, ["{person} resigns with a short letter, this one for the public. The affair is over.", "{person} leaves office. The papers find something else to laugh at."]),
    ch("Let a hearing decide", { then: "aff-3", after: 1 }, ["A hearing is set. {person} will have to answer for the letters in public.", "{me} leaves it to a hearing. {person} hires a good lawyer."], true),
  ], { only: true, arc: "affair" }),
  C("aff-3", any, "the hearing", "The hearing", [
    "{person} sits before a committee of the assembly to answer for the letters. The hall is full.",
    "The hearing on {person}'s letters opens. The committee is hostile and the gallery is packed.",
    "{person} must explain the letters to the assembly. A good answer could end it; a bad one could end them.",
  ], [
    risk("Coach {person} for the hearing", 3, { m: 1, fav: { person: 1 } }, { m: -1, dismiss: "person" }, ["{person} answers with humour and an apology. The committee lets it drop.", "{person} loses their temper on the stand. They resign that evening."]),
    ch("Let them answer alone", { fav: { person: -1 } }, ["{person} faces the committee alone. They survive it, barely, and do not thank you.", "{person} stumbles through the hearing. It ends without a verdict."], true),
  ], { only: true, arc: "affair" }),

  // ---- a pretender abroad ----
  C("pre-1", any, "the claimant abroad", "A claimant in {rival}", [
    "{fig}, who says they are the rightful ruler of {me}, has set up a small court in {rival}. {rival} has not sent them away.",
    "A pretender named {fig} lives in comfort in {rival}, issuing proclamations to the people of {me}.",
    "{fig} claims the right to rule {me} by descent, and {rival} lets them say so from its capital.",
  ], [
    ch("Demand that {rival} expel them", { m: 1, rel: { rival: -1 }, then: "pre-2", after: 2 }, ["{me} demands that {rival} send {fig} away. {rival} replies that it is a free country.", "A sharp note goes to {rival} about {fig}. {rival} files it."]),
    ch("Laugh at the claim", { s: 1, m: -1, then: "pre-2", after: 3 }, ["The government of {me} jokes about {fig} in public. Most people laugh with it.", "{fig}'s claim is mocked in {home}. Some still listen."]),
    ch("Ignore them", { then: "pre-2", after: 2 }, ["{me} ignores {fig}. {fig} does not ignore {me}.", "Nobody in {home} mentions {fig}. The proclamations keep coming."], true),
  ], { arc: "pretender" }),
  C("pre-2", any, "the pamphlets", "Pamphlets cross the border", [
    "Pamphlets in {fig}'s name are being smuggled across the border from {rival} and read in {prov}.",
    "{fig}'s followers have been caught carrying leaflets into {prov}. {rival}'s border guards waved them through.",
    "In {prov}, walls carry the crest of {fig}. The pamphlets come from {rival}, and nobody stops them.",
  ], [
    ch("Close the border to them", { t: -1, s: 1, incident: "rival", then: "pre-3", after: 2 }, ["{me} seals its border against {fig}'s couriers. There is a scuffle with {rival}'s guards.", "{me}'s guards turn back {fig}'s men at the border, and shots are fired."]),
    ch("Pay {rival} to stop them", { t: -1, rel: { rival: 1 } }, ["{rival} is paid, quietly, and the pamphlets stop. {fig} moves on to another country.", "Money changes hands, and {rival} finds {fig} less welcome."]),
    ch("Arrest the readers", { m: 1, s: -1, then: "pre-3", after: 2 }, ["Readers of the pamphlets are arrested in {prov}. {fig} has martyrs now.", "Police in {prov} round up {fig}'s sympathisers. The pamphlets double."]),
    ch("Let them read", { then: "pre-3", after: 2 }, ["{me} lets the pamphlets be. Most people use them to light fires.", "The pamphlets are left alone. A few in {prov} take them seriously."], true),
  ], { only: true, arc: "pretender" }),
  C("pre-3", any, "the landing", "{fig} lands", [
    "{fig} has crossed from {rival} with a few hundred armed followers and raised a flag in {prov}.",
    "With a small band of followers, {fig} has entered {prov} from {rival}. A few villages ring their bells.",
    "{fig} is in {prov}, at the head of a ragged column of volunteers who came over from {rival}.",
  ], [
    risk("Send the army", 3, { m: 1, s: 1, cause: "rival" }, { s: -1, m: -1 }, ["The army scatters {fig}'s followers in a morning. {fig} flees back to {rival}, and {me} holds {rival} to blame.", "The army is slow, and {fig} holds {prov} for a month before slipping away."]),
    ch("Blame {rival} and march on it", { m: 1, war: "rival", cause: "rival" }, ["{me} blames {rival} for the landing and prepares for war. The order waits on your desk.", "The government says {rival} sent {fig}, and tells the generals to be ready."]),
    ch("Let the villages turn them away", { s: -1 }, ["{fig}'s march stalls in the rain. The villages feed them, then turn them out.", "Left alone, the landing comes to nothing. {fig} is last seen at a railway station."], true),
  ], { only: true, arc: "pretender" }),

  // ---- an independence movement ----
  C("sec-1", (x) => x.s <= 3, "the province's assembly", "{prov} wants its own assembly", [
    "Leaders in {prov} ask for an assembly of their own, with their own language in the schools. A crowd backs them in the main square.",
    "A movement in {prov} wants its own parliament and its own flag beside {me}'s. Its leaders are young and well organised.",
    "{prov} has a new movement: it says the province is a nation, and wants to be treated as one.",
  ], [
    ch("Grant a provincial assembly", { s: 1, m: -1, then: "sec-2", after: 3 }, ["{prov} gets its own assembly. Its leaders cheer, and begin to ask for more.", "An assembly for {prov} is created by law. The crowds go home happy."]),
    ch("Refuse firmly", { m: 1, s: -1, then: "sec-2", after: 2 }, ["{me} refuses {prov} any assembly. The movement grows angrier and larger.", "The answer is no. In {prov}, the flags come out."]),
    ch("Set up a commission", { then: "sec-2", after: 2 }, ["A commission is set up to study {prov}'s demands. It meets slowly.", "{me} sends the question to a commission. The movement waits, impatiently."], true),
  ], { arc: "secession" }),
  C("sec-2", any, "the vote called", "A vote called in {prov}", [
    "The movement in {prov} has called a vote on independence. It has no legal force, but people mean to vote.",
    "Ballot boxes are being made in the schools of {prov}. The movement calls it a referendum; {home} calls it nothing.",
    "{prov} will vote on leaving {me}, whether {home} allows it or not.",
  ], [
    ch("Ban the vote", { m: 1, s: -1, then: "sec-3", after: 1 }, ["The vote is banned and the boxes seized. Many vote anyway, in kitchens and barns.", "Police seize the ballot boxes in {prov}. Pictures of it go round the world."]),
    ch("Allow it, and campaign to stay", { t: -1, then: "sec-3", after: 1 }, ["{me} allows the vote and campaigns hard in {prov}. Ministers kiss babies in every town.", "The government campaigns in {prov} for the union. It is a close fight."]),
    ch("Ignore the vote", { then: "sec-3", after: 1 }, ["{home} pretends the vote is not happening. {prov} votes anyway.", "{me} says nothing. The vote goes ahead."], true),
  ], { only: true, arc: "secession" }),
  C("sec-3", any, "the result in the province", "The result in {prov}", [
    "The vote in {prov} is counted, and it is close. The movement claims victory; the union's friends claim the count was rigged.",
    "{prov} has voted, narrowly, to go its own way. Now everyone looks to {home}.",
    "The result from {prov} is in. It settles nothing and changes everything.",
  ], [
    ch("Offer wide self-rule", { s: 1, m: -1 }, ["{prov} is offered its own taxes, police and schools inside {me}. The movement splits over it, and most accept.", "Self-rule for {prov} ends the crisis. Some still dream of more."]),
    risk("Declare the vote void", 3, { m: 1 }, { s: -1, m: -1 }, ["The vote is declared void. The movement's leaders, worn out, accept it.", "{prov} fills with angry crowds the moment the vote is declared void."]),
    ch("Wait for things to cool", { s: -1 }, ["You wait. {prov} does not cool so much as harden.", "Nothing is done. The question of {prov} will be back."], true),
  ], { only: true, arc: "secession" }),

  // ---- a partner in trouble ----
  C("par-1", any, "the partner's trouble", "{ally} asks for help", [
    "{ally} is in trouble: its currency has fallen and its government faces an election it may lose. It asks {me} for a loan.",
    "A minister of {ally} arrives in {home} with a quiet request: money, and a public word of support before its elections.",
    "{ally}'s treasury is nearly empty. Its leaders ask {me}, as a friend, for help getting through the winter.",
  ], [
    ch("Lend the money", { t: -1, rel: { ally: 1 }, then: "par-2", after: 2 }, ["{me} lends {ally} what it needs. Its leaders thank you warmly.", "The loan to {ally} is signed. {ally} will remember it."]),
    ch("Give a speech, not money", { rel: { ally: 1 }, m: -1, then: "par-2", after: 2 }, ["You praise {ally}'s government in a speech. It is warmly received and changes little.", "Kind words go to {ally}, and no money. {ally} smiles politely."]),
    ch("Stay out of it", { rel: { ally: -1 } }, ["{me} stays out of {ally}'s troubles. Its leaders are hurt.", "{ally} is told it must manage on its own. It does, coldly."], true),
  ], { arc: "partner" }),
  C("par-2", any, "the partner's election", "{ally} votes", [
    "{ally} has held its election, and its government hangs on by a few seats. Its opponents blame {me} for meddling.",
    "The vote in {ally} was close. The government survived, and now {rival} is offering itself as a better friend.",
    "{ally}'s government is still standing. {rival} has begun to court it with offers of its own.",
  ], [
    ch("Warn {rival} off", { rel: { rival: -1, ally: 1 }, cause: "rival", then: "par-3", after: 2 }, ["{me} tells {rival} to keep its hands off {ally}. {rival} calls it a threat.", "A firm note to {rival} about {ally} is made public. Relations cool."]),
    ch("Offer {ally} a new trade deal", { t: -1, rel: { ally: 1 }, then: "par-3", after: 2 }, ["A new trade deal binds {ally} closer to {me}. {rival}'s offer looks smaller.", "{me} outbids {rival} for {ally}'s friendship."]),
    ch("Trust {ally} to choose", { then: "par-3", after: 2 }, ["{me} trusts its partner to choose well. {ally} weighs its options.", "{ally} is left to decide. It is in no hurry."], true),
  ], { only: true, arc: "partner" }),
  C("par-3", any, "the favour returned", "{ally} returns the favour", [
    "{ally} has come through its troubles. Its leaders ask what they can do for {me} in return.",
    "Steady again, {ally} sends a delegation to {home} with thanks and an open offer.",
    "{ally} remembers who stood by it. It asks {me} to name a favour.",
  ], [
    ch("Ask for trade", { t: 1, s: -1, rel: { ally: 1 } }, ["{ally} opens its markets to {me}. The merchants of {home} are delighted.", "Trade with {ally} grows. The treasury of {me} feels it."]),
    ch("Ask for its support abroad", { m: 1, t: -1, rel: { ally: 1 } }, ["{ally} backs {me} in every forum for a year. {me}'s voice carries further.", "{ally} speaks for {me} abroad. Others listen."]),
    ch("Ask for nothing", { rel: { ally: 1 }, m: -1 }, ["{me} asks for nothing. {ally} is touched, and remembers.", "The favour is left owing. Both capitals know it."], true),
  ], { only: true, arc: "partner" }),

  // ---- a great project ----
  C("prj-1", (x) => x.t >= 2, "the great railway", "A railway across {me}", [
    "Engineers propose a railway from {home} to {prov}, through mountains no train has crossed. It would take years and change everything.",
    "A plan has come to {home} for a great railway to {prov}. Its backers say it will make the country one; its critics say it will make it poor.",
    "{prov} wants a railway to {home}, and engineers say it can be done. The cost is enormous.",
  ], [
    ch("Build it with state money", { t: -1, m: 1, then: "prj-2", after: 2 }, ["The first rails are laid at {home}. Bands play, and the treasury pays.", "Work begins on the great railway to {prov}. The country watches."]),
    ch("Build it with {ally}'s money", { rel: { ally: 1 }, m: -1, then: "prj-2", after: 2 }, ["{ally} pays for the railway, and will share in its profits. Work begins.", "Engineers of {ally} come to build the line to {prov}."]),
    ch("Keep it on paper", {}, ["The railway stays a drawing on a wall in the ministry.", "The plan for the railway is filed for a better year."], true),
  ], { arc: "project" }),
  C("prj-2", any, "the overruns", "The railway costs more", [
    "The railway to {prov} has hit hard rock in the mountains. The engineers want twice the money and another year.",
    "A tunnel on the line to {prov} has collapsed, and the cost has doubled. The papers call it a folly.",
    "The great railway is late and over budget. Workers in the camps are striking over pay.",
  ], [
    ch("Pay what it takes", { t: -1, s: 1, then: "prj-3", after: 3 }, ["{me} pays what the railway needs. The work goes on.", "More money goes to the mountains. The line inches toward {prov}."]),
    risk("Squeeze the contractors", 3, { t: 1, then: "prj-3", after: 3 }, { s: -1, then: "prj-3", after: 3 }, ["The contractors cut their margins, and the work goes on for less.", "The contractors cut corners, and a bridge on the line has to be built twice."]),
    ch("Pause the work", { m: -1 }, ["The railway stops halfway. Rusting rails mark where the money ran out.", "Work on the line to {prov} is paused. It may never start again."], true),
  ], { only: true, arc: "project" }),
  C("prj-3", any, "the first train", "The first train", [
    "The railway to {prov} is finished. The first train is ready, garlanded with flowers, and waiting for you.",
    "After years of work, the line from {home} to {prov} is open. Crowds line the track.",
    "The last rail is laid. {prov} is a day from {home} now, instead of a week.",
  ], [
    ch("Ride the first train", { m: 1, t: -1 }, ["You ride the first train to {prov}. Crowds cheer at every station.", "The first train arrives in {prov} with you on board. People will talk of it for years."]),
    ch("Let the workers ride first", { s: 1, m: -1 }, ["The workers who built the line ride the first train. They are cheered louder than any minister.", "The first passengers are the builders. {home} likes that."]),
    ch("Open it without ceremony", {}, ["The line opens with a timetable and no speeches. Trains start running.", "The railway to {prov} opens quietly, and is full from the first day."], true),
  ], { only: true, arc: "project" }),

  // ---- a war that will not end ----
  C("siege-1", any, "the siege", "A town under siege", [
    "Troops of {foe} have surrounded a town near {border}. Its people are holding out, and asking for help.",
    "A town in {border} is cut off by the army of {foe}. Messages from inside speak of short rations and high spirits.",
    "{foe} has laid siege to a town near {border}. The whole of {me} is watching it.",
  ], [
    risk("Break the siege", 3, { m: 1, s: 1 }, { m: -1, then: "siege-2", after: 1 }, ["The relief column breaks through. The town is free, and its bells ring all night.", "The relief column is thrown back. The town holds on, alone."]),
    ch("Drop supplies from the air", { t: -1, then: "siege-2", after: 2 }, ["Supplies fall on the town by parachute. It can hold for months now.", "Aircraft of {me} keep the besieged town fed."]),
    ch("Tell them to hold on", { then: "siege-2", after: 1 }, ["The town is told help will come. It holds on, and waits.", "{me} asks the town to be patient. It has no choice."], true),
  ], { needs: ["border"], arc: "siege" }),
  C("siege-2", any, "the siege goes on", "The siege goes on", [
    "The siege near {border} has gone on for months. The town is hungry, and {foe} offers to let the women and children leave.",
    "Inside the besieged town, rations are cut again. {foe} sends a message offering to let the weak leave.",
    "{foe} offers safe passage to the women and children of the besieged town. The townspeople ask {home} what to do.",
  ], [
    ch("Accept the evacuation", { s: 1, m: -1, rel: { foe: 1 } }, ["The women and children leave the town under a white flag. The men hold on.", "A truce of a day lets the weak leave. Both sides keep their word."]),
    ch("Tell them to fight on", { m: 1, s: -1 }, ["The town fights on. Its stand becomes a legend in {me}.", "The town refuses every term. Its name is on every lip in {home}."]),
    ch("Let the town decide", { m: -1 }, ["The town decides for itself and surrenders. Its people walk out thin and proud.", "{me} leaves the choice to the town. It gives in, at last."], true),
  ], { only: true, arc: "siege" }),
];
