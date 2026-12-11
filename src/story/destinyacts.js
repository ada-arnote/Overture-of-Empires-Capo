// SPDX-License-Identifier: AGPL-3.0-or-later
// Destiny's act cards: for every genre, by act. See destinycards.js for the format.
export const ACT_CARDS = (D, ch, risk, any) => [
  // ---- the call ----
  D("dy-call-sign", { act: ["call"], tone: "twist" }, "a sign on the road", "A sign no one can explain", [
    "A rider from the hill country says the old wells of {home} ran dry for a night and came back at dawn. People are looking to you, though you have done nothing yet.",
    "Something odd has set the markets of {home} talking: a bird in the council hall, a star that was not there last year. Nobody says what it means, and everybody watches you.",
    "A shepherd comes to your door with a story the whole town has now heard. Whatever it was, it has made you a name before you have earned one.",
  ], [
    ch("Take it as a charge, and say so", { dest: { resolve: 1, bond: 1 }, s: 1 }, ["You tell the crowd that if the sign is for anyone, it is for {me}. They cheer, and some of them mean it.", "You accept the talk and give it a purpose. {home} takes heart."]),
    risk("Make a story of it yourself", 3, { dest: { resolve: 1 }, m: 1 }, { dest: { shame: 1 }, s: -1 }, ["Your telling of the night is better than the rumour, and the rumour yields to it.", "Your telling is laughed at in the market. For a while you are the one with the story nobody wanted."]),
    ch("Call it chance, and get on", { dest: { resolve: 1 } }, ["You say it was a dry night and a good morning. The talk fades, and you are left to your work.", "You give the sign no weight. Some are disappointed, some relieved."], true),
  ]),
  D("dy-call-oath", { act: ["call"], tone: "resolve" }, "the first oath", "A promise made aloud", [
    "At a feast in {home} someone asks what you mean to do with the years ahead. The hall goes quiet for your answer.",
    "A sick old woman of {home} presses your hand and asks you to promise her one thing. It is a large thing, and she will not live to see it.",
    "On the steps of the hall a small crowd waits for you. They do not want a speech. They want a promise.",
  ], [
    ch("Swear it, whatever it costs", { dest: { resolve: 2 }, s: 1, t: -1 }, ["You swear before them all. The words stay with you, and so do they.", "The oath is given, and the hall rises. You wonder, a little late, what you have done."]),
    ch("Promise only what you can keep", { dest: { resolve: 1, bond: 1 } }, ["You promise a small, true thing. The crowd goes home content, and trusting.", "A modest promise, kept, is worth more than a grand one. Your word begins to be known."]),
    ch("Offer nothing, and leave early", { dest: { shame: 1 }, s: -1 }, ["You will not promise. They remember it, and so do you.", "The crowd murmurs as you go. It is not a kind sound."], true),
  ]),
  D("dy-call-hearth", { act: ["call"], tone: "bond" }, "a place by the fire", "Who will stand with you?", [
    "Three old friends have come to {home} on the same week, each with a reason, none of them quite the true one. They want to know if there is a place for them.",
    "The people who knew you when you were nobody have come to find you. They are wary of the house you now keep, and fond of you all the same.",
    "A circle of friends from before is waiting in your hall. They do not ask for office; they ask only to be near.",
  ], [
    ch("Give them seats at your table", { dest: { bond: 2 }, t: -1, then: "dy-call-hearth-2", after: 3 }, ["You open the table to them. The hall is louder and warmer for it.", "Your friends eat well that night, and a few of the lords look sourly at the new faces."]),
    ch("Thank them, and keep your distance", { dest: { resolve: 1, bond: -1 } }, ["You thank them, and send them home with gifts. It is kind, and it is cold.", "They go quietly. You did what was safest."], true),
  ]),
  D("dy-call-hearth-2", { act: ["call", "rise"], tone: "bond", only: true }, "the friends at the table", "The friends have a favour to ask", [
    "Your friends have settled in well, too well for some. One of them has asked, nicely, for a post that is not his to ask for.",
    "The table you opened has grown crowded. A cousin of a friend of a friend now wants a place, and it is hard to say no.",
    "Word has come that one of your old friends is using your name in the markets of {home}. It may be harmless.",
  ], [
    ch("Give the post, and trust them", { dest: { bond: 1 }, m: -1 }, ["The post is given. The friend is grateful, and not much good at it.", "You give the place and keep the friend. The lords whisper about favourites."]),
    ch("Refuse kindly, and explain", { dest: { bond: 1, resolve: 1 }, s: 1 }, ["You refuse, and explain why. The friend takes it badly, then well.", "A fair no from you lands better than you feared."]),
    ch("Let it pass without answer", { dest: { shame: 1 } }, ["The matter drifts. Your friends feel it as a coolness.", "You say nothing, and the grumbling begins."], true),
  ], ),

  // ---- the rise ----
  D("dy-mentor-word", { act: ["rise"], tone: "bond", cast: { person: "mentor" } }, "the mentor's word", "{person} asks for an hour", [
    "{person}, your {seat}, has watched you since the early days. Tonight there is no business: only a question about what you mean to be.",
    "{person} waits after the council has gone. 'You have built a good deal,' your {seat} says. 'Now say what it is for.'",
    "The hour is late when {person} comes. Your {seat} has no paper in hand, which is how you know it is serious.",
  ], [
    ch("Say it plainly, and ask for their help", { dest: { bond: 1, resolve: 1 }, fav: { person: 1 }, then: "dy-mentor-2", after: 3 }, ["You say what you want, and {person} nods slowly. The help, when it comes, is real.", "{person} listens to all of it, and promises to stand behind you."]),
    ch("Keep your own counsel", { dest: { resolve: 1 }, fav: { person: -1 } }, ["You thank {person} and say nothing. Your {seat} leaves quietly, and a little cooler.", "{person} takes the silence for an answer."], true),
  ]),
  D("dy-mentor-2", { act: ["rise", "rival"], tone: "bond", only: true, cast: { person: "mentor" } }, "the mentor's price", "{person} calls in a promise", [
    "{person} has helped you as promised. Now your {seat} asks for something in return: a decision you had meant to put off.",
    "The help of {person} has been real. So is the favour your {seat} now names, quietly, over a cup of wine.",
    "{person} comes with a petition from friends of the {seat}'s office. It is fair, and it is not free.",
  ], [
    ch("Grant it, whatever it costs", { dest: { bond: 2 }, fav: { person: 2 }, t: -1 }, ["You grant it. {person} looks at you a long moment, and then bows.", "The favour is done. Your {seat} is yours, and the treasury is lighter."]),
    risk("Argue for a smaller favour", 3, { dest: { bond: 1, resolve: 1 }, fav: { person: 1 } }, { dest: { shame: 1 }, fav: { person: -1 } }, ["{person} agrees to the smaller favour, and thinks the better of you for the haggling.", "{person} takes the haggling as an insult. The warmth between you is gone."]),
    ch("Say it cannot be done", { dest: { shame: 1 }, fav: { person: -2 } }, ["You say no. {person} says nothing, and bows lower than before.", "The refusal costs you a friend, and you know it."], true),
  ]),
  D("dy-rise-granary", { act: ["rise"], tone: "court" }, "the granary offer", "Lords bring gifts to {home}", [
    "A delegation of great families has come to {home} with grain, silver and a long list of what they would like in return.",
    "The lords of the outer lands have noticed you rising, and want to be counted among your friends. They have brought carts to prove it.",
    "Gifts are arriving at your gate faster than the clerks can write them down. Each comes with a smile and a small request.",
  ], [
    ch("Take the gifts, hear the requests", { dest: { bond: 1, shame: 1 }, t: 1, m: -1 }, ["The gifts fill your stores. The requests fill your evenings.", "You accept, and a good many lords now believe they own a share in you."]),
    ch("Take the grain, refuse the favours", { dest: { resolve: 1 }, t: 1, s: 1 }, ["You keep the gifts and decline the strings. Some are offended; more are impressed.", "The lords go home with less than they hoped, and with new respect."]),
    ch("Send it all back", { dest: { resolve: 2 }, t: -1, s: 1 }, ["You send it all back with thanks. Your honour is the talk of the season.", "The carts go home full. The lords decide you are either a saint or a fool."], true),
  ]),
  D("dy-rise-friends", { act: ["rise", "rival", "comeback", "legacy"], tone: "bond", if: (x) => x.dbond >= 6 }, "friends gather", "A house full of friends", [
    "More people than you can count would gladly stand for you now. {home} has a way of showing it: doors open, wells shared, a loaf left on your step.",
    "Strangers in the street of {home} call you by name and wish you well. You have a following, and it is a warm one.",
    "A great crowd has come to hear you speak, though you had nothing to announce. They only wanted to be near.",
  ], [
    ch("Ask them for something large", { dest: { bond: 1, resolve: 1 }, m: 1 }, ["You ask, and they give, more than you dared. It is the best day of the year.", "The crowd rises to what you ask of it, and the city feels like one house."]),
    risk("Ask more than they can give", 4, { dest: { bond: 2 }, s: 1, m: 1 }, { dest: { bond: -1, shame: 1 }, s: -1 }, ["They give it, and then some. Nobody forgets that day.", "You asked too much, and the crowd found its limit. It is a lesson, painfully learned."]),
    ch("Thank them and send them home", { dest: { bond: 1 } }, ["You thank them, and mean it. The warmth stays with you for days.", "A modest word, and the crowd drifts away content."], true),
  ]),
  D("dy-rise-emptychair", { act: ["rise", "ordeal", "low", "comeback", "legacy"], tone: "bond", if: (x) => x.dlostMentor }, "the empty chair", "The chair where your mentor sat", [
    "At the council board there is a chair that nobody takes. The one who once stood behind you has gone, and the room has not yet learned to be without them.",
    "You find yourself turning to speak to someone who is not there. The place where your mentor used to stand is still just a place.",
    "A clerk, kindly, asks if the empty seat should be filled. The question lands harder than he knew.",
  ], [
    ch("Keep the chair empty a while longer", { dest: { bond: 1, resolve: 1 } }, ["You leave the chair. The council works around it, in a hush.", "Some say it is sentiment; some say it is wisdom. You say nothing."]),
    ch("Fill it with someone new", { dest: { resolve: 1 }, m: 1 }, ["You name a new voice for the seat. They are not your mentor, and they will have to be enough.", "The chair is filled, and the room breathes out."]),
    ch("Carry on as if nothing were missing", { dest: { shame: 1, resolve: 1 } }, ["You work longer hours. The silence behind you is louder than any voice.", "You do not speak of it. The ache, unspoken, goes with you."], true),
  ]),

  // ---- the rival ----
  D("dy-rival-border", { act: ["rival", "ordeal"], tone: "war", hard: true, cast: { rival: "rival" } }, "the border dispute", "{rival} moves a stone", [
    "A frontier post between {me} and {rival} has been pulled up in the night and set a field's width over the line. Your people cannot prove who did it; they are certain anyway.",
    "Herdsmen from {rival} are grazing flocks on land {me} has held for generations. When asked to leave, they point at a new boundary stone and shrug.",
    "A letter from {rival} calls a stretch of {me}'s border 'a matter long overdue for review'. A column of men has already arrived to review it.",
  ], [
    ch("Send a fierce answer", { dest: { feud: 2 }, rel: { rival: -1 }, s: 1, then: "dy-rival-border-2", after: 2 }, ["Your answer is short and cold. {rival} reads it, and its patrols double.", "You make it plain that {me} will not be pushed. {rival} takes the point, and bristles."]),
    risk("Settle the line by treaty", 4, { dest: { resolve: 1 }, rel: { rival: 1 }, s: 1, then: "dy-rival-border-2", after: 2 }, { dest: { shame: 1 }, rel: { rival: -1 }, s: -1, then: "dy-rival-border-2", after: 2 }, ["The envoys draw a line, and both sides sign. It is not generous, but it is quiet.", "The talks end with {rival} getting the field and the stone. Your people take it hard."]),
    ch("Let the stone stand", { dest: { shame: 1 }, m: -1 }, ["You let the matter drop. The frontier folk feel it as a betrayal.", "A stone moved, and not moved back. It will be remembered."], true),
  ]),
  D("dy-rival-border-2", { act: ["rival", "ordeal"], tone: "war", only: true, cast: { rival: "rival" } }, "the line holds", "The border, a season later", [
    "The boundary with {rival} has been quiet for a season. Quiet in such places is a kind of weather, and weather turns.",
    "A rider from the frontier reports that {rival} has built a small tower near the line. It is, they say, only for the shepherds.",
    "Your frontier folk ask what became of the dispute. The silence from {rival} is more worrying than any threat.",
  ], [
    ch("Strengthen your own watch", { dest: { resolve: 1, feud: 1 }, t: -1, m: 1 }, ["You post more men at the line. {rival} notices, and says nothing.", "A few more guards, a few more fires. The frontier feels watched over."]),
    ch("Send gifts to ease the air", { dest: { bond: 1 }, rel: { rival: 1 }, t: -1 }, ["Your gifts reach {rival}. Whether they are taken as peace or as weakness remains to be seen.", "A cart of wine and cloth crosses the line. The tower is quietly left unfinished."]),
    ch("Leave it as it is", { dest: { shame: 1 } }, ["You leave the frontier to itself. It will not stay that way for long.", "A quiet line, and no answer yet."], true),
  ]),
  D("dy-rival-insult", { act: ["rival", "ordeal", "comeback"], tone: "court", cast: { rival: "rival" } }, "the insult", "A slight from {rival}", [
    "At a gathering of envoys, the speaker for {rival} calls you a jumped-up clerk of fortune. The room goes quiet, waiting to see what you do.",
    "A song is being sung in the taverns of {rival} about {me}'s leader. It is a clever song, and a cruel one, and it has reached {home}.",
    "{rival} sends a gift to {me} with a card that says, in two lines, exactly what it thinks of you. The gift is very fine. The card is worse.",
  ], [
    ch("Answer in kind, in public", { dest: { feud: 2 }, rel: { rival: -1 }, s: 1 }, ["Your reply is sharper than the slight. {home} is delighted, and {rival} is furious.", "You give as good as you got. The next gathering is full of watchers."]),
    risk("Laugh it off, and win the room", 3, { dest: { resolve: 1, bond: 1 }, m: 1 }, { dest: { shame: 1 }, s: -1 }, ["Your laugh turns the room. The slight sinks, and {rival}'s speaker looks small.", "Your laugh falls flat. The room decides the insult landed after all."]),
    ch("Swallow it", { dest: { shame: 1 } }, ["You say nothing. It stays with you, longer than you want.", "A bitter mouthful. You hold it down."], true),
  ]),
  D("dy-rival-feud", { act: ["rival", "ordeal", "low", "comeback"], tone: "feud", if: (x) => x.dfeud >= 6 }, "the long grudge", "The grudge grows teeth", [
    "You catch yourself counting the wrongs, in order, as other people count prayers. The count is long, and growing.",
    "Your steward says, carefully, that a third of the council's time now goes to your quarrel. He says it as a friend.",
    "A visitor from beyond the border says nothing of the war, only that everyone there knows your name. He does not say it as praise.",
  ], [
    ch("Let it burn, it has earned its place", { dest: { feud: 1, resolve: 1 }, m: 1, s: -1 }, ["You pour your anger into work, and the work is fierce. People step carefully around you.", "The grudge makes you formidable, and a little lonely."]),
    ch("Put the grudge down, for a day", { dest: { feud: -2, bond: 1 } }, ["You take a day without it. The world is quieter, and wider than you remembered.", "For the first time in a season, you are not angry. It is almost a relief."]),
    ch("Pretend it is not there", { dest: { shame: 1 } }, ["You tell no one how you feel. The quarrel goes on anyway.", "Unspoken, the grudge sits in a corner of every meeting."], true),
  ]),
  D("dy-rival-gone", { act: ["rival", "ordeal", "low", "comeback", "legacy"], tone: "twist", if: (x) => x.dlostRival }, "the rival is gone", "No one left to fight", [
    "The one you spent your best years against is gone, and with them the reason you rose each morning. The silence is odd, and not a victory.",
    "You have no rival now. The old drive, the old anger, the old reason to prove yourself: all of it has no one to point at.",
    "The news came on a quiet day. Your enemy is gone from the field, and your first thought is not triumph. It is: what now?",
  ], [
    ch("Find a new purpose", { dest: { resolve: 2 }, s: 1 }, ["You turn the old energy to building. It is slower work, and kinder.", "The old fire has a new use. {home} feels the difference."]),
    ch("Honour the fallen rival", { dest: { bond: 1, feud: -2 } }, ["You say a plain word for your old enemy. People are surprised, and then moved.", "A rival worth fighting is a rival worth remembering. You say so."]),
    ch("Feel the loss alone", { dest: { shame: 1, feud: -1 } }, ["You do not speak of it. The hollow stays with you.", "Nobody sees you grieve, and nobody would understand."], true),
  ]),

  // ---- the ordeal ----
  D("dy-ordeal-traitor", { act: ["ordeal"], tone: "court", hard: true, cast: { person: "traitor" } }, "the betrayal", "{person} has sold your secrets", [
    "A courier is caught with a letter in the hand of {person}, your {seat}. It names your plans, your weak places, and the hour you will be least guarded.",
    "{person} has been writing to your enemies. You learn it from the one who was meant to carry the letter, and who lost his nerve.",
    "Your {seat}, {person}, is gone from the hall this morning. A servant says there was a horse, and a sealed packet, and not much farewell.",
  ], [
    ch("Arrest {person} at once", { dest: { feud: 1, shame: 1 }, fav: { person: -2 }, s: 1, then: "dy-ordeal-traitor-2", after: 2 }, ["{person} is taken in the dark. The council sees how quickly you strike.", "The arrest is swift, and the hall is silent for a day after."]),
    risk("Confront {person} in private", 4, { dest: { resolve: 1 }, fav: { person: -1 }, s: 1, then: "dy-ordeal-traitor-2", after: 2 }, { dest: { shame: 2 }, fav: { person: -1 }, m: -1, then: "dy-ordeal-traitor-2", after: 2 }, ["{person} breaks, and tells you all of it. You know now what was sent, and to whom.", "{person} denies it so well that you doubt your own eyes. The damage is done, and so is the silence."]),
    ch("Pretend to know nothing", { dest: { shame: 1, resolve: 1 }, m: -1, then: "dy-ordeal-traitor-2", after: 2 }, ["You smile at {person} through the day. In the evening you begin to change the plans.", "Nothing shows on your face. The game goes on, quietly."], true),
  ]),
  D("dy-ordeal-traitor-2", { act: ["ordeal", "low"], tone: "court", only: true, cast: { person: "traitor" } }, "the reckoning", "What to do with {person}", [
    "The council wants to know what you mean to do about {person}. The matter cannot wait, and you do not have much room.",
    "{person} stands before you, or what is left of {person}'s pride does. The hall waits for your word.",
    "Everyone knows now what {person} did. How you answer will say more about you than about them.",
  ], [
    ch("Banish {person}, with a warning", { dest: { feud: 1, resolve: 1 }, fav: { person: -1 }, s: 1 }, ["{person} is sent away under guard. The warning is heard in every office of {home}.", "The traitor goes into exile. {home} breathes easier, though not quite easy."]),
    ch("Forgive, and keep {person} close", { dest: { bond: 1, shame: 1 }, fav: { person: 1 }, m: -1 }, ["You forgive {person}. Half the council thinks you wise, and half thinks you a fool.", "Mercy is a risky tool. You put it to use, and wait."]),
    ch("Leave it, and let time sort it", { dest: { shame: 1 } }, ["You say nothing. {person} feels the silence like a blade.", "The matter is left open. It will close on its own, or not."], true),
  ]),
  D("dy-ordeal-winter", { act: ["ordeal", "low"], tone: "war", hard: true }, "the long winter", "A winter that will not end", [
    "The cold set in early and has not let go. Stores run thin, wood runs thinner, and the old people of {home} are the first to go quiet.",
    "Snow has closed the roads to {home}. The granaries are half empty, and nobody can say when the carts will come again.",
    "It is the fourth month of winter, and the hall of {home} is lit only at the hearth. Each morning you count what is left.",
  ], [
    ch("Open the stores to all", { dest: { bond: 2, resolve: 1 }, t: -1, s: 1 }, ["You open the stores to everyone. {home} remembers it long after the thaw.", "The granaries empty fast, and nobody starves."]),
    risk("Send a party over the pass for grain", 5, { dest: { resolve: 2 }, t: 1, m: 1 }, { dest: { shame: 1 }, t: -1, m: -1 }, ["The party comes back with sledges of grain, frost-bitten and cheering.", "The party is lost in the snow. {home} mourns, and goes hungry anyway."]),
    ch("Ration, and wait for spring", { dest: { resolve: 1, shame: 1 }, s: -1 }, ["You ration, and wait. The winter is long, and so is the memory of it.", "Spring comes, late. People are grateful, and tired."], true),
  ]),
  D("dy-ordeal-shame", { act: ["ordeal", "low", "comeback", "legacy"], tone: "shame", if: (x) => x.dshame >= 6 }, "the weight of it", "What you cannot forget", [
    "There is a thing you did, or failed to do, that comes to you at night. It does not fade. It only waits for your attention.",
    "A child in {home} asks you, quite innocently, about a promise you did not keep. You have no answer, and the child goes away disappointed.",
    "You pass a house where something went wrong because of you. No one inside has said a word. They do not need to.",
  ], [
    ch("Face it, and make amends", { dest: { shame: -2, resolve: 1 }, t: -1 }, ["You go to the house, and say what you owe. It is hard, and it is a beginning.", "The words are small, and the weight is a little less."]),
    risk("Speak of it before the council", 4, { dest: { shame: -2, bond: 1 }, s: 1 }, { dest: { shame: 1 }, s: -1 }, ["You speak of it plainly. The council listens, and it is not as bad as you feared.", "You speak, and the council is cold. You wish you had held your tongue."]),
    ch("Keep it buried", { dest: { shame: 1 } }, ["You bury it deeper. It will rise again.", "No one learns of it, and so you are not free of it."], true),
  ]),
  D("dy-ordeal-duel", { act: ["ordeal", "rival", "comeback"], tone: "court", cast: { rival: "rival" } }, "the duel of names", "{rival} and you, before the courts", [
    "The great houses of {home} and the envoys of {rival} are comparing you, side by side, like two horses. Everyone has a favourite.",
    "A contest of reputations has begun between you and {rival}'s leader. Each side has its poets, and each its whispers.",
    "At a feast for visiting lords, you and {rival}'s leader are seated at opposite ends. Every guest watches both.",
  ], [
    ch("Win them with a show of generosity", { dest: { bond: 1, resolve: 1 }, t: -1, s: 1 }, ["Your gifts and kindness are the talk of the feast. {rival}'s leader goes home with less to say.", "A little silver goes a long way. You are the one they remember."]),
    risk("Outshine {rival} in debate", 4, { dest: { resolve: 1, feud: 1 }, m: 1, s: 1 }, { dest: { shame: 1, feud: 1 }, s: -1 }, ["Your arguments cut cleanly, and the hall is yours.", "{rival}'s leader outdoes you before the whole court. It stings."]),
    ch("Let them compare, and stay modest", { dest: { resolve: 1 } }, ["You stay modest. The lords judge you kindly, or at least quietly.", "No show, no stumble. The contest ends in a draw."], true),
  ]),

  // ---- the low point ----
  D("dy-low-dry", { act: ["low", "ordeal", "comeback"], tone: "resolve", if: (x) => x.dresolve <= 2 }, "the well runs dry", "Nothing left to give", [
    "You wake with no wish to rise. The day is waiting, and so are the letters, and none of it seems to matter.",
    "There was a time you wanted all this. Now you cannot remember why. The hall is quiet, and you do not call for anyone.",
    "Something has gone out of you. The people of {home} still look to you, and you find you have nothing to hand them.",
  ], [
    ch("Rest, and let the others carry the load", { dest: { resolve: 1, shame: 1 }, m: -1 }, ["You rest, and the world does not end. It does not much improve, either.", "A few days of quiet, and the first small flicker returns."]),
    ch("Go out among the people", { dest: { resolve: 2, bond: 1 } }, ["You walk the streets of {home}, unannounced. The faces you meet are kinder than you expected.", "A stranger gives you bread, and does not know who you are. It helps more than it should."]),
    ch("Keep working, with no heart in it", { dest: { shame: 1 }, m: 1 }, ["You keep working. The work is done, and you are not.", "The days go on, grey and steady. You hold on."], true),
  ]),
  D("dy-low-mentor", { act: ["low", "ordeal"], tone: "bond", cast: { person: "mentor" } }, "the mentor's hand", "{person} sits with you", [
    "{person}, your {seat}, finds you in the dark hall and sits beside you without a word. After a long time, your {seat} begins to talk of old things.",
    "When everyone else has gone to their own concerns, {person} comes. Your {seat} says little, and stays long.",
    "{person} has no counsel tonight, only company. It turns out that is what you needed.",
  ], [
    ch("Tell {person} the whole of it", { dest: { bond: 2, resolve: 1 }, fav: { person: 2 } }, ["You tell {person} everything. The weight is shared, and lighter.", "{person} listens through the night. At dawn you can stand."]),
    ch("Thank {person}, and send them home", { dest: { resolve: 1 }, fav: { person: 1 } }, ["{person} goes. You are alone, but not quite as alone as before.", "A simple thanks, and a quiet parting."]),
    ch("Pretend you are fine", { dest: { shame: 1 }, fav: { person: -1 } }, ["You say you are well. {person} does not believe it, and says nothing.", "A mask put on, and seen through."], true),
  ]),
  D("dy-low-traitor", { act: ["low", "ordeal"], tone: "twist", cast: { person: "traitor" } }, "the near betrayal", "{person} is seen at a door", [
    "A page says {person} was seen at the postern, talking quietly with a stranger. It may be nothing. It may be the end of you.",
    "You find a sealed letter on the floor, addressed in the hand of {person}, your {seat}. It is not addressed to you.",
    "{person} asks, a little too lightly, where you will be on a certain night. Your {seat} has asked such questions before, and it was always for kindness.",
  ], [
    ch("Ask {person} outright", { dest: { resolve: 1, bond: 1 }, fav: { person: 1 } }, ["{person} laughs, and explains. It was nothing, a gift for your name-day. You feel foolish, and glad.", "{person} is hurt at the doubt, and then forgives it."]),
    risk("Have {person} watched", 3, { dest: { resolve: 1 }, m: 1 }, { dest: { shame: 1 }, fav: { person: -2 } }, ["The watchers find nothing. You are spared a mistake.", "{person} learns of the watching, and takes it as a blow. The warmth is gone."]),
    ch("Burn the letter, and say nothing", { dest: { shame: 1, bond: -1 } }, ["You burn the letter unread. You will never know.", "Better not to know, you tell yourself."], true),
  ]),
  D("dy-low-silent", { act: ["low"], tone: "quiet" }, "the quiet hall", "A hall gone quiet", [
    "The petitioners have stopped coming. The council meets and finds little to say, and the great doors of {home} stand open on an empty yard.",
    "Where there was bustle there is only the sound of clerks turning pages. Nobody wants to be near a falling star.",
    "A great silence has taken the hall. Friends do not visit, and enemies do not bother to write.",
  ], [
    ch("Call a feast, to fill the hall", { dest: { bond: 1 }, t: -1, then: "dy-low-silent-2", after: 2 }, ["You call a feast. A few come, and more than you feared.", "The hall is lit again. The music is thin, and it is music."]),
    ch("Ride out, alone, for a while", { dest: { resolve: 1 }, then: "dy-low-silent-2", after: 3 }, ["You ride the roads of {home} for a week, unattended. You come home with a clearer head.", "The road gives you what the hall could not: room to think."]),
    ch("Sit in the silence", { dest: { shame: 1 }, then: "dy-low-silent-2", after: 2 }, ["You sit. The silence grows.", "You do not move. The hall waits with you."], true),
  ]),
  D("dy-low-silent-2", { act: ["low", "comeback"], tone: "quiet", only: true }, "a knock at the door", "Someone comes after all", [
    "A single petitioner has come, an old man with a small grievance. He does not seem to know you are low.",
    "A boy of the town brings a message, in his own scrawl: the people of {home} have not forgotten you.",
    "A letter, unsigned, says only: 'We are with you.' It has no seal. It does not need one.",
  ], [
    ch("Hear the petitioner, and do right", { dest: { resolve: 2, bond: 1 }, s: 1 }, ["You hear him out and put the small thing right. It is the first good deed in a long while.", "A grievance mended. The world seems a little more possible."]),
    ch("Send a kind word back", { dest: { bond: 1, resolve: 1 } }, ["Your kind word travels faster than you thought. {home} stirs.", "A small kindness, returned, and the hall is a little warmer."]),
    ch("Pay it no mind", { dest: { shame: 1 } }, ["You wave it away. The moment is lost.", "It was a small thing, and you let it go."], true),
  ]),

  // ---- the comeback ----
  D("dy-comeback-rally", { act: ["comeback"], tone: "war", hard: true }, "the rally", "{home} rises with you", [
    "The people of {home} have heard that you mean to try again. They are gathering in the squares with whatever they can carry.",
    "Word of your return goes round the markets of {home}, and by dusk there are fires in every yard and songs in every street.",
    "A column of volunteers has formed at your gate, old men and young, with bows and spades and sacks of grain. They ask nothing but a place to stand.",
  ], [
    ch("Lead them, in person", { dest: { resolve: 2, bond: 1 }, s: 1, m: 1, then: "dy-comeback-rally-2", after: 2 }, ["You lead from the front. The crowd, seeing it, doubles.", "A hundred voices take up your name. For the first time in a long while, you feel it fit."]),
    risk("Strike swiftly, before doubts return", 5, { dest: { resolve: 2 }, s: 1, m: 1, then: "dy-comeback-rally-2", after: 2 }, { dest: { shame: 1 }, m: -1, then: "dy-comeback-rally-2", after: 2 }, ["The blow lands, and your enemies are caught flat-footed. Everyone speaks of it for weeks.", "You strike too soon, and the effort is spent. A hard lesson, and not the last."]),
    ch("Hold the crowd, and plan more", { dest: { resolve: 1 } }, ["You hold them back, and make your plans. The crowd stays, restless, loyal.", "Patience, this time. The fires burn on."], true),
  ]),
  D("dy-comeback-rally-2", { act: ["comeback", "legacy"], tone: "war", only: true }, "the long march", "What the rally was for", [
    "The rally has done its work, and the next step is yours. The crowd waits to learn what it has made.",
    "Your volunteers want to know what comes after the cheering. They are not asking for glory, only for a purpose.",
    "The squares of {home} are quieter now, and the volunteers sit in them, looking to you.",
  ], [
    ch("Give them a charge worth having", { dest: { resolve: 1, bond: 1 }, s: 1, t: -1 }, ["You give them work worth doing. {home} sets to it.", "A purpose, shared, is a wonder to see."]),
    ch("Send them home with thanks", { dest: { bond: 1 } }, ["You thank them. They go home, proud, and promised.", "A kindly send-off, and a handshake for each."]),
    ch("Disband them, and move on", { dest: { shame: 1 }, m: -1 }, ["You send them away. They go with hurt looks.", "A rally ends in a whisper."], true),
  ]),
  D("dy-comeback-parley", { act: ["comeback", "rival"], tone: "court", cast: { rival: "rival" } }, "the rival's hand", "{rival} holds out a hand", [
    "A quiet envoy from {rival} comes to {home}. The message is soft, the terms are sharp, and the hand, for once, is not closed.",
    "Word comes that {rival}'s leader would meet you, on a bridge, without guards. It might be a trap. It might not.",
    "{rival} has sent a small, odd gift: a pair of gloves. The envoy says it means, among his people, an end to quarrelling.",
  ], [
    ch("Take the hand", { dest: { feud: -2, bond: 1 }, rel: { rival: 2 }, s: 1 }, ["You meet {rival}'s envoy halfway. It is a strange thing, and a good one.", "The hand is taken, and the peace, though thin, is peace."]),
    risk("Meet on the bridge", 4, { dest: { feud: -1, resolve: 1 }, rel: { rival: 2 }, s: 1, m: 1 }, { dest: { shame: 1, feud: 1 }, rel: { rival: -1 }, s: -1 }, ["You and {rival}'s leader speak for an hour, and part with an understanding.", "It was a trap, or looked like one. You leave with a bruise and a grudge."]),
    ch("Refuse, and keep the quarrel", { dest: { feud: 1, resolve: 1 }, rel: { rival: -1 } }, ["You refuse. The hand is withdrawn.", "Pride wins, for now."], true),
  ]),
  D("dy-comeback-mentor", { act: ["comeback", "legacy"], tone: "bond", cast: { person: "mentor" } }, "the mentor returns", "{person} stands behind you again", [
    "{person} takes the old place behind your chair, without being asked. Your {seat} says nothing of the dark months. It is understood.",
    "At the council, {person} speaks first, and says that what you do now, your {seat} will stand by. It is exactly what you needed.",
    "{person} has brought you something from the old days: a small, worn tool, a keepsake. 'You will want this,' your {seat} says.",
  ], [
    ch("Embrace {person}, openly", { dest: { bond: 2, resolve: 1 }, fav: { person: 2 } }, ["The whole hall sees it. The embrace is long, and no one speaks.", "You thank {person} before the council. It is a good day."]),
    ch("Take the keepsake, and carry on", { dest: { resolve: 1 }, fav: { person: 1 } }, ["You take it. It sits in your pocket, warm.", "A small thing, quietly given."]),
    ch("Wave off the help", { dest: { shame: 1 }, fav: { person: -1 } }, ["You say you can manage. {person} bows, and steps back.", "Pride, again. It costs you."], true),
  ]),
  D("dy-comeback-amends", { act: ["comeback", "legacy"], tone: "twist" }, "an unlooked-for debt", "A stranger calls in a kindness", [
    "A man you do not remember comes to {home} and says that years ago you helped his father. He has come to repay it, with interest.",
    "A caravan arrives at your gate with a gift from a place you once passed through. The merchants say: 'You were kind to us once.'",
    "A woman of the hill country brings you a bundle of seed grain. Years ago, she says, you let her family cross your land in a bad season.",
  ], [
    ch("Accept, and remember the kindness", { dest: { bond: 1, resolve: 1 }, t: 1 }, ["You accept the gift. It reminds you that your past is not only a burden.", "A good deed, long past, comes home. It is no small thing."]),
    ch("Pass the gift on to those in need", { dest: { bond: 2 }, s: 1 }, ["You give the gift on, and word of it spreads.", "A kindness shared. {home} is warmer for it."]),
    ch("Turn it down, politely", { dest: { shame: 1 } }, ["You turn it down. The stranger leaves, a little hurt.", "You say you need nothing. It is not quite true."], true),
  ]),

  // ---- the legacy ----
  D("dy-legacy-stone", { act: ["legacy"], tone: "quiet" }, "the stone", "What will remain", [
    "A mason from {home} asks what words you would have carved over the great gate. He asks it gently, as if it were a question about the weather.",
    "You walk the streets of {home} and try to see them as someone will, a hundred years from now. What would they say of you?",
    "A young clerk, copying old rolls, asks which of your deeds he should write first. It is a fair question, and a hard one.",
  ], [
    ch("Ask that your deeds be told plainly", { dest: { resolve: 1, shame: -1 }, s: 1 }, ["You ask for plain words. The clerk writes what happened, and no more.", "The mason carves an honest line. It is enough."]),
    ch("Ask that your friends be named", { dest: { bond: 2 } }, ["You ask for the names of those who stood with you. The list is long.", "The carving is crowded, and warm."]),
    ch("Leave it to those who come after", { dest: { resolve: 1 } }, ["You leave it. The wall is blank for now.", "You will not write your own epitaph."], true),
  ]),
  D("dy-legacy-heir", { act: ["legacy"], tone: "bond" }, "the next hand", "Someone to carry it on", [
    "A young person of {home} has begun to follow you about, asking the right questions. They remind you of yourself, at their age.",
    "At the end of a long day, a boy of the stable asks if he might be of use. His eyes are shining.",
    "There is a girl in the council's school who reads everything you have written, and finds your mistakes. You would like to meet her.",
  ], [
    ch("Take them under your wing", { dest: { bond: 2, resolve: 1 }, t: -1 }, ["You take the young one on. The days are the better for it.", "A mentor, at last, yourself. It suits you."]),
    ch("Give them a book, and a nod", { dest: { bond: 1 } }, ["A book, a nod, and a kind word. It is enough.", "You give them what you can, and let them go."]),
    ch("Send them away, to learn on their own", { dest: { resolve: 1, shame: 1 } }, ["You send them off. They will find their own way.", "A hard kindness, and perhaps the right one."], true),
  ]),
  D("dy-legacy-mentor", { act: ["legacy"], tone: "bond", cast: { person: "mentor" } }, "the old friend", "{person} asks a last question", [
    "{person}, your {seat}, grown slow and grey beside you, asks if you remember the first night in the hall. You do.",
    "{person} comes with a small cake, because it is the day you first met. Your {seat} has not forgotten a single year.",
    "{person} asks what you would do differently, if you could begin again. It is not a trick. It is a real question.",
  ], [
    ch("Tell {person} everything, honestly", { dest: { bond: 2, shame: -1 }, fav: { person: 2 } }, ["You talk until the candles gutter. It is the best talk of your life.", "{person} listens, and nods, and says: 'Yes. That is what I thought.'"]),
    ch("Say you would change nothing", { dest: { resolve: 1 }, fav: { person: 1 } }, ["You say it, and perhaps you mean it. {person} smiles.", "A brave answer, and an easy one."]),
    ch("Change the subject, gently", { dest: { shame: 1 } }, ["You change the subject. The question hangs in the air, unanswered.", "Some things stay unsaid."], true),
  ]),
];
