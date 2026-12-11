// SPDX-License-Identifier: AGPL-3.0-or-later
// Destiny's genre set pieces: cards for one genre or a few. See destinycards.js for the format.
// Ids start dg-<genre>-. Three cards for each of the ten genres, and six follow-ups (only: true) for the genres that
// most want a second beat. A card's cast slots: {person} the mentor, {person2} the traitor, {rival} the rival's land.
export const GENRE_CARDS = (D, ch, risk, any) => [
  // ---- epic: the great council and the long march ----
  D("dg-epic-council", { act: ["rise"], genres: ["epic"], tone: "court", cast: { person: "mentor" } }, "the great council", "The great council", [
    "The great houses of {home} have come to one hall to say what {me} is for. {person} stands at your shoulder and tells you which of them will listen.",
    "Word went out, and every lord of {home} came. {person} says a gathering like this is called once in a life, and what is said in it is remembered for a hundred years.",
    "Every voice that matters in {home} is in the hall, and each wants to speak first. {person} leans close and tells you to speak last.",
  ], [
    ch("Speak last, and plainly", { dest: { bond: 1, resolve: 1 }, s: 1 }, ["You wait while the hall wears itself out, then say one plain thing. The lords of {home} nod, one by one.", "Your short speech outlasts the long ones. {person} says nothing, and does not need to."]),
    risk("Call for a vow from every house", 4, { dest: { bond: 2 }, s: 1 }, { dest: { feud: 1, shame: 1 } }, ["One by one the houses stand and give their word. {me} leaves the hall as one people.", "Two houses refuse the vow, and the hall splits over it. You leave with fewer friends than you came with."]),
    ch("Send them home with thanks", { dest: { shame: 1 } }, ["You thank them and send them home. Nothing is promised, and a good day is spent.", "The hall empties with no word said that will be kept. {person} shrugs, and says there will be another day."], true),
  ]),
  D("dg-epic-march", { act: ["ordeal"], genres: ["epic"], tone: "resolve", hard: true }, "the long march", "The long march", [
    "The road ahead is long, the grain is short, and every day someone asks if the end is near. You walk at the front, because that is where {me} will look for you.",
    "A hard winter road lies between you and the thing you set out to do. The weak fall behind, and the strong ask why they should wait.",
    "Your people have been on the road for weeks. Boots are worn through and tempers with them, and the pass is still two days off.",
  ], [
    risk("Push on through the night", 5, { dest: { resolve: 2 }, s: 1 }, { dest: { shame: 2 }, m: -1 }, ["You walk on through the dark and come over the pass at dawn. No one speaks of turning back after that.", "The night march breaks the line. Stragglers are lost in the snow, and you bury what you can."]),
    ch("Share out the last of the grain", { dest: { bond: 2 }, t: -1 }, ["You give the grain out by lot, yourself last. The line closes up and walks on, quieter and together.", "The last sacks are opened and shared. It is a thin supper, and the first time in days that the camp laughs."]),
    ch("Rest two days and let them mend", { dest: { shame: 1 }, m: -1 }, ["You halt. The wounded mend, and the road waits, and rivals hear that you have stopped.", "Two days lost in a white valley. No one blames you, which is worse."], true),
  ]),
  D("dg-epic-homecoming", { act: ["comeback", "legacy"], genres: ["epic"], tone: "quiet" }, "the return", "Home from the road", [
    "The long years behind you, you see the gate of {home} again. People line the road and say nothing, and then someone begins to sing.",
    "{home} looks smaller than you remember, and kinder. Someone has kept your door.",
    "You come back to {home} older than you left it. The old women at the well say they knew you would.",
  ], [
    ch("Walk in on foot, alone", { dest: { bond: 1, shame: -1 }, s: 1 }, ["You walk in alone and bareheaded. The song runs ahead of you down every lane.", "{home} takes you in without a speech. That is what you wanted."]),
    ch("Ride in with the whole company", { dest: { bond: 1, resolve: 1 }, t: -1 }, ["The company comes in behind you, dust to the knee. The feast that night is {home}'s own, paid for by many hands.", "You ride in with all who walked with you. They are fed before you are."]),
    ch("Go straight to your work", { dest: { resolve: 1 } }, ["You nod to the crowd and go to work. There will be time for singing later.", "A short word at the gate and then the ledgers. {home} understands."], true),
  ]),

  // ---- underdog: being counted out, the small win ----
  D("dg-underdog-counted-out", { act: ["call"], genres: ["underdog"], tone: "resolve" }, "counted out", "Counted out", [
    "Wherever the great ones of the world list who will matter, {me} is not on the list. A merchant tells you so to your face, kindly, as a favour.",
    "No one at the feast of {home} asked what you thought. They talked over your head about who would rule the next age, and {me} was not named.",
    "A traveller laughs when you say what you mean to do. He does not mean it unkindly, and that is the worst of it.",
  ], [
    ch("Keep the laugh, and begin", { dest: { resolve: 2 } }, ["You keep the laugh like a coin in your pocket. By evening you have started, small, as you meant to.", "You do not argue. You begin."]),
    risk("Make a small bet before them all", 3, { dest: { resolve: 1, bond: 1 }, s: 1 }, { dest: { shame: 1 } }, ["You name a small thing you will do by spring and do it. The laughing stops, a little.", "You name a thing and fall short. The laugh was right, this time."]),
    ch("Swallow it and go home", { dest: { shame: 1 } }, ["You say nothing and go home. The words stay with you through the night.", "You let it pass. It does not pass."], true),
  ]),
  D("dg-underdog-small-win", { act: ["rise"], genres: ["underdog"], tone: "bond" }, "the small win", "The win nobody expected", [
    "A little thing goes right in {home}: a bridge held, a debt paid, a market won back. No one planned for it, and everyone is talking.",
    "Against every expectation, your people took what was thought out of reach. It is not much, and it is theirs.",
    "The small win comes on a rainy morning, with no one watching. By noon the whole of {home} has heard.",
  ], [
    ch("Give the credit to the people", { dest: { bond: 2 }, s: 1 }, ["You give the win to those who made it. They remember who said so.", "The credit goes to the hands that earned it, and {home} stands a little straighter."]),
    ch("Build on it at once", { dest: { resolve: 1, feud: 1 }, t: 1 }, ["You press the win while it is warm. It grows, and so do the eyes turning your way.", "You do not wait. The next small thing follows the first, and it too goes right."]),
    ch("Let it be, and keep quiet", { dest: { shame: -1 } }, ["You let the small win be small. It is safer so.", "You say nothing of it. It is enough to know."], true),
  ]),
  D("dg-underdog-last-stand", { act: ["comeback"], genres: ["underdog"], tone: "twist", hard: true, cast: { rival: "rival" } }, "the last small chance", "The last small chance", [
    "{rival} has not troubled to hide its scorn: you are, it says, a thing to be stepped over. There is one gap in its guard, and only one.",
    "Everyone who knows the odds says to wait. {rival} grows stronger each month you do.",
    "A small door is open in {rival}'s wall, and will not be open long. You have a few people, and that is all.",
  ], [
    risk("Go through the small door", 5, { dest: { resolve: 2, feud: -1 }, s: 1 }, { dest: { shame: 2 }, m: -1 }, ["The small door holds, and {rival} is shaken by a handful of people it never counted. The counting changes.", "The small door was a trap, or a mistake. You bring back fewer than you took."]),
    ch("Send word and let {rival} come to you", { dest: { bond: 1, resolve: 1 } }, ["You wait behind your own walls and make {rival} do the walking. It tires first.", "You hold your ground and let the scorn run out."]),
    ch("Let the chance go", { dest: { shame: 1 } }, ["You watch the small door close. There will be another, you tell yourself.", "No one goes through. The gap in {rival}'s guard shuts like a mouth."], true),
  ]),

  // ---- shonen: training, the friendly rival, the tournament, a power from friends ----
  D("dg-shonen-training", { act: ["rise"], genres: ["shonen"], tone: "bond", cast: { person: "mentor" } }, "the training", "Dawn on the hill", [
    "{person} wakes you before light and sends you up the hill with a sack of stones. By the fifth day your people are climbing with you.",
    "{person} will not teach you a single trick, only to stand and to be hit. By week's end half of {home} has come to watch, and some to join.",
    "The work {person} sets is dull and hard and the same each dawn. And yet you begin to see why the strong are strong.",
  ], [
    ch("Train beside your people", { dest: { bond: 2 }, fav: { person: 1 } }, ["You sweat with the rest, and fall as often. At the end of the month they would follow you anywhere.", "No one is above the hill. {person} says it is the best lesson, and the only one."]),
    risk("Ask {person} for the hard lesson", 4, { dest: { resolve: 2, bond: 1 }, s: 1 }, { dest: { shame: 1 }, m: -1 }, ["The hard lesson breaks you and builds you, in that order. You come down the hill taller.", "The hard lesson is too hard, and you are carried home. {person} says you will try again."]),
    ch("Take a day to rest", { dest: { resolve: -1 } }, ["You rest. The hill waits for you, patient as a stone.", "A day off turns into three. {person} says nothing."], true),
  ]),
  D("dg-shonen-friendly-rival", { act: ["rival"], genres: ["shonen"], tone: "feud", cast: { rival: "rival" } }, "the friendly rival", "A rival you cannot hate", [
    "The envoy from {rival} beats you at every game and smiles when you win one. By the end of the visit you are friends, which is not what either court intended.",
    "{rival}'s champion tells you the truth about your sword work, and you tell them the truth about theirs. It is the best talk you have had in years.",
    "You have fought {rival} in your mind a hundred times. Meeting its champion at last, you find a person who shares your vows and your doubts.",
  ], [
    ch("Offer your hand, in front of both courts", { dest: { bond: 2, feud: -1 }, rel: { rival: 1 }, then: "dg-shonen-rival-2", after: 2 }, ["You offer your hand before both courts. {rival} takes it, and the hall holds its breath.", "The two courts watch two people greet as friends. Neither can decide whether to cheer."]),
    ch("Challenge them to a fair duel", { dest: { feud: 1, resolve: 1 }, then: "dg-shonen-rival-2", after: 2 }, ["You name a time and a field. Both sides come to watch, and neither wins by much.", "The duel is hard and short and leaves each with a bruise and the other's respect."]),
    ch("Keep your distance", { dest: { shame: 1 } }, ["You send the champion home with courtesy and nothing else. The chance goes with them.", "You keep to your own side of the room. It is lonelier than it should be."], true),
  ]),
  D("dg-shonen-rival-2", { act: ["rival", "ordeal"], genres: ["shonen"], tone: "bond", only: true, cast: { rival: "rival" } }, "the rival's word", "The rival's word", [
    "A letter comes from {rival}'s champion: not a threat, an invitation. They say the tournament is near, and they would rather meet you there than on a battlefield.",
    "{rival}'s champion sends a plain word: the old quarrel is not theirs. They ask only that, when it comes, you give your best.",
    "A rider from {rival} brings you a small gift and a message. The champion trusts you will not waste the match.",
  ], [
    ch("Write back that you will be there", { dest: { bond: 1, resolve: 1 }, rel: { rival: 1 }, s: 1 }, ["You write back that you will come. For the first time in years the border feels quiet.", "Your reply is short and warm. The rider goes home smiling."]),
    risk("Ask them to stand with you instead", 4, { dest: { bond: 2, feud: -1 }, rel: { rival: 2 } }, { dest: { shame: 1, feud: 1 } }, ["The champion of {rival} reads your plea, and their answer is yes. The two of you will be harder to beat than either alone.", "The champion cannot say yes, and the letter that says so is cold. You had asked too much."]),
    ch("Burn the letter", { dest: { feud: 1 } }, ["You burn it. The champion of {rival} will learn nothing of what you made of it.", "The ash is cold by morning, and so is the thought."], true),
  ]),
  D("dg-shonen-tourney", { act: ["ordeal"], genres: ["shonen"], tone: "war", hard: true }, "the great trial", "The great trial", [
    "Champions from every land come to the field. {me} has sent you and a few friends, and each of them has asked to fight in your place.",
    "The great trial begins at dawn: bout after bout, on open ground. Your friends stand in a row behind you, bruised and grinning.",
    "Banners hang over the field and the crowd is loud. The strongest of the other lands have come, and some of them look at you as if you were already beaten.",
  ], [
    ch("Fight beside your friends, as one", { dest: { bond: 2, resolve: 1 }, s: 1 }, ["You fight as five people with one purpose, and the field goes quiet. {me} walks off it with its head high.", "No bout is yours alone. The power in the line is more than the sum of those in it."]),
    risk("Face the greatest champion yourself", 6, { dest: { resolve: 2, bond: 1 }, s: 1 }, { dest: { shame: 2 }, m: -1 }, ["You stand where no one thought you could, and the champion bows to you. The trial is yours.", "The champion is simply better. You are carried from the field, and your friends stand in the gap."]),
    ch("Withdraw before the last round", { dest: { shame: 2 }, t: -1 }, ["You walk off before the last round. Your friends follow, and no one says what each thinks.", "The crowd boos you gently. You tell yourself there will be another trial."], true),
  ]),

  // ---- tragedy: the flaw, a warning ignored, a last warm hour ----
  D("dg-tragedy-flaw", { act: ["rise"], genres: ["tragedy"], tone: "shame" }, "the flaw", "What you cannot help", [
    "You know yourself: you cannot bear to be told no. Today a small thing reminds you, and the room goes quiet while you decide.",
    "There is a thing in you that grows with every success: a need to be right. Those who love you have started to step carefully around it.",
    "A good day, and your pride swells with it, as it always does. Someone at your table looks at you for a moment too long.",
  ], [
    ch("Swallow it, this once", { dest: { resolve: 1, shame: 1 }, s: 1 }, ["You swallow the word and the room breathes out. It was a near thing, and you both know it.", "You hold your tongue. The cost is a bitter hour alone."]),
    ch("Have your way, and be glad of it", { dest: { shame: 2 } }, ["You have your way, and it feels like winning. It is how the long fall begins.", "You do not give an inch. Someone leaves the room and does not come back."]),
    ch("Laugh it off and change the subject", { dest: { shame: 1 } }, ["You laugh, and the evening goes on. Something in it stays unsaid.", "A joke, and the moment passes. The flaw does not."], true),
  ]),
  D("dg-tragedy-warning", { act: ["rival"], genres: ["tragedy"], tone: "court", cast: { person: "mentor" } }, "the warning", "A warning, plainly given", [
    "{person} asks to see you alone. They say, with great care, that you are making a mistake and that its price is high.",
    "{person} puts a hand on your sleeve and tells you what no one else dares. You are about to throw away what you have built.",
    "{person} comes to you in the evening, not as an adviser, but as a friend. They say the road you are on does not end well.",
  ], [
    ch("Hear {person} out, and heed it", { dest: { shame: -1, resolve: 1 }, fav: { person: 2 }, s: 1 }, ["You listen and, to your own surprise, you turn. {person} goes out lighter than they came in.", "You change course. It is humbling and it is right."]),
    ch("Thank {person} and do as you meant", { dest: { shame: 2 }, fav: { person: -1 }, then: "dg-tragedy-warning-2", after: 2 }, ["You thank {person} warmly and do as you meant. The door closes on a friend.", "{person} bows and does not argue. That is the end of the talk, and a good deal besides."]),
    ch("Send {person} away", { dest: { shame: 2, feud: 1 }, fav: { person: -2 }, then: "dg-tragedy-warning-2", after: 2 }, ["You send {person} out, and they go quietly. Fewer will tell you the truth after tonight.", "The warning is not forgiven. {person} is a long time leaving the room."], true),
  ]),
  D("dg-tragedy-warning-2", { act: ["rival", "ordeal", "low"], genres: ["tragedy"], tone: "shame", only: true, cast: { person: "mentor" } }, "the warning comes true", "As {person} said", [
    "It goes as {person} said it would. The price is high, and you pay it in {home}'s coin and your own.",
    "What {person} warned of has come, a little sooner than feared. Everyone remembers who spoke first.",
    "The mistake bears its fruit. {person} says nothing, which is the heaviest thing they could say.",
  ], [
    ch("Say that {person} was right", { dest: { shame: 1, bond: 1 }, fav: { person: 2 } }, ["You say it before the court: {person} was right. It does not mend the loss, but something is mended.", "The words cost you more than the money did. {person} bows its head."]),
    ch("Carry the loss alone", { dest: { shame: 2 }, s: -1 }, ["You bear it alone, as you bore the choice. It makes you hard to reach.", "You send everyone out and take the weight. It is heavier than you thought."]),
    ch("Blame the weather and the times", { dest: { shame: 2 } }, ["You say the times were against you. No one in the room believes it, and no one says so.", "The blame goes where it is easiest. It stays there."], true),
  ]),
  D("dg-tragedy-last-hour", { act: ["low"], genres: ["tragedy"], tone: "quiet", hard: true }, "the last warm hour", "The last warm hour", [
    "The evening is gentle, as if it did not know. {home} lights its lamps, and for an hour there is bread, and song, and no news at the door.",
    "Everything that was to come has come. You sit in the quiet with the few who stayed, and the fire is warm.",
    "There will be no rescue. Tonight, though, the hearth is lit, and those who love you have come to sit with you.",
  ], [
    ch("Sit with them, and say what you never said", { dest: { bond: 2, shame: -1 }, s: 1 }, ["You say it all: thanks, sorrow, love. When the hour ends, the dark finds you ready.", "The words are plain and they are enough. No one sleeps, and no one wishes to."]),
    ch("Face what comes, with your head up", { dest: { resolve: 2 } }, ["You rise when the knock comes. Whatever the morning brings, it finds you standing.", "You open the door yourself. It is a small mercy, and you take it."]),
    ch("Let the hour pass in silence", { dest: { shame: 1 } }, ["The hour goes by and no one speaks. The fire burns down to its last coal.", "You watch the fire. It is warm, and then it is not."], true),
  ]),

  // ---- thriller: a leak, a trap, a deadline ----
  D("dg-thriller-leak", { act: ["ordeal"], genres: ["thriller"], tone: "court", cast: { person2: "traitor" } }, "the leak", "The leak", [
    "A letter sealed in your own court is in a stranger's hands by the next dawn. Only four people knew what it said, and {person2} is among them.",
    "Your plans for the spring are spoken of in the market before you have told your own captains. Someone close is selling them.",
    "A small thing, a date you gave to no one, comes back to you from a stranger's mouth. {person2} looks away when you tell them.",
  ], [
    risk("Set a false letter as bait", 5, { dest: { resolve: 1 }, s: 1, then: "dg-thriller-leak-2", after: 2 }, { dest: { shame: 2 }, then: "dg-thriller-leak-2", after: 2 }, ["The false letter travels to its buyer in three days. Now you know the road it takes, and whose hand holds it.", "The false letter is read for what it is. The leak is closed, and so is your best chance of finding it."]),
    ch("Keep your own counsel from now on", { dest: { shame: 1, resolve: 1 }, fav: { person2: -1 } }, ["You tell no one anything, and plans grow slow. But nothing leaks.", "From now on you speak only in your own hand. {person2} notices, and says nothing."]),
    ch("Pretend you did not notice", { dest: { shame: 1 }, then: "dg-thriller-leak-2", after: 2 }, ["You pretend nothing is wrong. The leak keeps on, and so do you.", "You let it run. It is dangerous, but you learn who is listening."], true),
  ]),
  D("dg-thriller-leak-2", { act: ["ordeal", "low", "comeback"], genres: ["thriller"], tone: "twist", only: true, cast: { person2: "traitor" } }, "the name", "The name behind the leak", [
    "You hold the proof now: the hand that sold your plans. It is not the one you feared, and not the one you hoped.",
    "A seal, a coin, a letter in a stranger's hand: the leak has a name, and the name is {person2}.",
    "You lay the three pieces on the table and they fit. {person2} sat across from you all the while.",
  ], [
    ch("Confront {person2} in private", { dest: { resolve: 1, shame: -1 }, fav: { person2: -1 }, s: 1 }, ["{person2} says nothing for a long time, and then gives you the whole of it. You will not be sold again by that hand.", "You say the name in an empty room. The relief is almost worse than the doubt."]),
    risk("Turn {person2} to carry a false trail", 5, { dest: { resolve: 2 }, s: 1, m: 1 }, { dest: { shame: 2 }, m: -1 }, ["{person2} carries false words to your enemies, and they are led down the wrong road. The leak has become a weapon.", "{person2} sees the game and turns again. You were out-thought, and the court knows it."]),
    ch("Say nothing, and watch", { dest: { feud: 1 } }, ["You say nothing and keep watching. It is a hard way to live, and a safe one.", "You hold the proof and wait. It will keep."], true),
  ]),
  D("dg-thriller-trap", { act: ["rival"], genres: ["thriller"], tone: "twist", hard: true, cast: { rival: "rival" } }, "the trap", "A kind invitation", [
    "{rival} invites you to a feast to settle old things. The terms are generous. Too generous.",
    "A messenger from {rival} brings a gift and an offer. Everything in it is as you hoped, and you do not trust one word.",
    "{rival} asks you to meet in a neutral place, a small house between two roads. It looks like peace and smells like a snare.",
  ], [
    risk("Go, with a quiet escort of your own", 5, { dest: { resolve: 1, feud: -1 }, s: 1, rel: { rival: 1 } }, { dest: { shame: 2, feud: 1 }, m: -1 }, ["You go with your own people hidden along the road. The snare is sprung and finds nothing, and {rival} must explain itself.", "The snare was deeper than you guessed. You return with your life and little else."]),
    ch("Send a stand-in, and watch what follows", { dest: { feud: 1, resolve: 1 } }, ["Your stand-in comes home unharmed. {rival}'s smile, the messenger says, slipped when he arrived.", "The feast goes on without you. By morning the whole plan is clear."]),
    ch("Decline with great politeness", { dest: { shame: 1 } }, ["You decline in elegant words. {rival} sends more gifts, and you send them back.", "Your polite refusal is answered with a longer silence than you wished."], true),
  ]),
  D("dg-thriller-deadline", { act: ["call"], genres: ["thriller"], tone: "quiet" }, "the deadline", "Three days", [
    "A sealed word reaches you at dusk: in three days, a thing will be decided in {home} that you cannot undo. You know only one of the three who decide.",
    "Someone has put a date on your life. You have three days to learn who, and why.",
    "A little girl brings you a note from a stranger: be ready by the third sundown. No more.",
  ], [
    ch("Spend the three days listening", { dest: { resolve: 1, bond: 1 }, s: 1 }, ["You listen in kitchens, stables and counting-rooms. By the third day, you know enough.", "Three days of quiet work. You come out of it knowing who your friends are."]),
    risk("Strike first, before the third day", 4, { dest: { resolve: 2 }, s: 1 }, { dest: { shame: 1, feud: 1 }, s: -1 }, ["You move on the second day and take them by surprise. The thing is decided your way.", "You move too soon and on the wrong person. The third day finds you apologizing."]),
    ch("Do nothing and let the days run", { dest: { shame: 1 } }, ["You do nothing. The third sundown comes, and goes, and you wait to learn what it carried.", "You let the clock run. It is a poor way to meet a deadline."], true),
  ]),

  // ---- redemption: the old wrong, the one wronged, the first honest act ----
  D("dg-redemption-old-wrong", { act: ["call"], genres: ["redemption"], tone: "shame" }, "the old wrong", "The wrong you did", [
    "A name rises out of your past, and with it a night you have spent years not thinking of. What you did then still lives in {home}, and in someone's memory.",
    "An old ledger turns up in a cellar of {home}. It is in your hand, and it shows the debt you never paid.",
    "An old woman says a word at the market, not meaning you. It was the word you used the night the wrong was done.",
  ], [
    ch("Say it aloud, to yourself and one friend", { dest: { shame: -1, resolve: 1 } }, ["You tell one person all of it. It does not lift the weight, but it sets it down where you can look.", "The words come slowly. A friend listens and does not look away."]),
    ch("Send a first payment, unsigned", { dest: { shame: -1 }, t: -1 }, ["You send a small sum, unsigned, to those you harmed. It is a poor start and the only one you can make today.", "The coin goes out by night. It will not be returned."]),
    ch("Put the ledger back in its cellar", { dest: { shame: 1 } }, ["You close the ledger and shut the cellar. The debt is not closed with it.", "You bury it again. The old wrong stays, and grows."], true),
  ]),
  D("dg-redemption-wronged", { act: ["rise"], genres: ["redemption"], tone: "bond" }, "the one wronged", "Face to face", [
    "One of those you wronged has come to {home}, grey now, and asks to see you. They say nothing for a long time before they speak.",
    "The one you hurt stands in your doorway. There are no soldiers, no petitions, only a person you owe.",
    "In a quiet lane you meet the one you wronged, and neither of you can look away. They are the first to speak.",
  ], [
    ch("Say you were wrong, and ask nothing", { dest: { shame: -2, bond: 1 } }, ["You say it plainly. They nod, slowly, and sit down.", "No excuse, no gift. The words are enough to begin with, and not much more."]),
    risk("Offer to make it right with {home}'s help", 4, { dest: { shame: -1, bond: 2 }, s: 1 }, { dest: { shame: 1 } }, ["{home} helps, and the one you wronged is made whole in part. They do not forgive, but they stay.", "Your offer lands as another demand. They leave with their pride, and your debt grows by a day."]),
    ch("Ask them to leave", { dest: { shame: 2 } }, ["You ask them to go. They do, and the empty doorway is what you have earned.", "They go quietly, which is worse than shouting."], true),
  ]),
  D("dg-redemption-honest-act", { act: ["comeback"], genres: ["redemption"], tone: "resolve", hard: true, cast: { person: "mentor" } }, "the first honest act", "The first honest act", [
    "{person} sets before you a hard choice, one that would cost you much and gain you nothing but the right. This is the thing you could not do before.",
    "A small matter, a witness, and a truth that could be left unsaid. {person} watches to see what you do.",
    "The old you would have bent a little here, as you bent before. {person} says nothing and waits.",
  ], [
    ch("Do the honest thing, whatever it costs", { dest: { shame: -2, resolve: 1 }, s: 1, t: -1, fav: { person: 1 } }, ["It costs you, and you pay. For the first time in years the weight in your chest is lighter.", "You do the right thing and take the loss. {person} says only that it was well done."]),
    risk("Do it and own the old wrong in public too", 5, { dest: { shame: -2, bond: 1 }, s: 1 }, { dest: { shame: 1, feud: 1 }, s: -1 }, ["You say it before the whole court. Some turn away, and many do not.", "The public word is too much, too soon. The court is shocked and unforgiving."]),
    ch("Pay the price some other way", { dest: { shame: 1 } }, ["You pay with a gift instead of a word. {person} nods without conviction.", "A bribe to the conscience. It buys an hour."], true),
  ]),

  // ---- usurper: a claim not yet yours ----
  D("dg-usurper-claim", { act: ["call"], genres: ["usurper"], tone: "court" }, "the claim", "A claim that is not yours yet", [
    "An old document in a chest in {home} says you have right to the seat. No one else has read it, and the one on the seat now has not seen it.",
    "A dying clerk tells you what the old rolls say: the line that holds the seat has no true claim, and yours is the older.",
    "Whispers go round {home}: the one who sits where you ought to sit was not the first choice. The first choice was your line.",
  ], [
    ch("Keep it secret, and gather friends", { dest: { bond: 1, resolve: 1 } }, ["You say nothing. Over the winter a few trusted people learn the truth, one by one.", "Quietly, you build a small circle that knows what you know."]),
    risk("Read it before the whole court", 5, { dest: { feud: 2, resolve: 1 }, s: 1 }, { dest: { shame: 2, feud: 1 }, s: -1 }, ["You read the roll aloud. The court is silent, and the silence is yours.", "The roll is called a forgery before you finish. You leave with enemies and no seat."]),
    ch("Burn the roll and forget it", { dest: { shame: 1 } }, ["You burn it, and the ash blows up the chimney. A claim is only as large as the person who holds it.", "You put the thing out of reach. You do not put it out of mind."], true),
  ]),
  D("dg-usurper-crowned", { act: ["rival"], genres: ["usurper"], tone: "feud", cast: { rival: "rival" } }, "the crown held by another", "The one who holds the seat", [
    "The one who holds the seat comes to {home} on a progress, with a long train and a short smile. The whole city turns out, and you stand among them.",
    "{rival}'s ruler is spoken of as lord of every land that matters, and the seat they sit on should be yours. Their messenger greets you as a minor guest.",
    "At a feast the one who wears the crown raises a cup to you, with eyes that give nothing away. Everyone in the hall is watching to see what you do.",
  ], [
    ch("Raise your cup, and smile", { dest: { resolve: 1, feud: 1 }, then: "dg-usurper-gates", after: 3 }, ["You raise your cup and say a gracious word. The crown smiles back, and neither of you is deceived.", "You play the guest, and play it well. It will cost you later."]),
    risk("Say, plainly, that the seat is yours", 5, { dest: { feud: 2, resolve: 1 }, s: 1, then: "dg-usurper-gates", after: 3 }, { dest: { shame: 2, feud: 1 }, s: -1, then: "dg-usurper-gates", after: 3 }, ["You say it, and half of the hall cannot meet your eye. The word runs through {rival} like a spark.", "You say it too early and too loudly. The crown laughs, and so does the hall."]),
    ch("Leave before the second course", { dest: { shame: 1 } }, ["You slip out unseen. The crown will not forget you left.", "You take the long way home through the dark. It does not feel like winning."], true),
  ]),
  D("dg-usurper-gates", { act: ["rival", "ordeal"], genres: ["usurper"], tone: "war", only: true, cast: { rival: "rival" } }, "the gates", "The gates of the old seat", [
    "The captain of the old seat's gate sends word: he has had enough of {rival}'s ruler. He will open on the night of your choosing.",
    "A man inside the walls of the old seat says the gate-watch can be moved. He wants only your word that you will remember him.",
    "The way in is simple, if you dare it: a small gate, a sleeping watch, and a night with no moon.",
  ], [
    risk("Go in by the small gate", 5, { dest: { feud: 1, resolve: 2 }, s: 1, m: 1 }, { dest: { shame: 2 }, m: -1 }, ["The gate opens, and the old seat is taken before the first cock crows.", "The gate was a trap, and the watch was awake. You come away with half your company."]),
    ch("Send the captain gifts and wait", { dest: { bond: 1 }, t: -1 }, ["You send a gift and a promise. The captain's friends multiply, and your hour is not yet.", "You leave the gate unopened for now. It will not be forgotten."]),
    ch("Refuse, and warn {rival}'s ruler", { dest: { shame: 1, bond: -1 }, rel: { rival: 1 } }, ["You refuse the captain and warn the other side. It is honourable, and a kind of surrender.", "The warning is received without thanks."], true),
  ]),
  D("dg-usurper-hall", { act: ["ordeal"], genres: ["usurper"], tone: "war", hard: true, cast: { rival: "rival" } }, "the hall of the crown", "At the foot of the throne", [
    "Your banners stand before the hall of the seat. {rival}'s ruler waits inside with the best of their guard, and neither side has ever been closer to breaking.",
    "The last night before the assault. Your people sharpen their blades, and the scouts say {rival}'s ruler will not yield.",
    "It comes to this: a hall, a throne, and one who sits on it who will not stand. You can go in with fire, or with words.",
  ], [
    risk("Storm the hall at dawn", 6, { dest: { resolve: 2, feud: 1 }, s: 1, m: 1 }, { dest: { shame: 2 }, m: -1, s: -1 }, ["The hall falls by noon. You stand before the throne, and it is smaller than you thought.", "The storm is thrown back, and the dead are many. You are carried away."]),
    ch("Offer terms to {rival}'s ruler", { dest: { feud: -1, resolve: 1 }, rel: { rival: 1 } }, ["The ruler hears your terms in silence, and then asks for three days. Neither of you sleeps.", "Terms are carried in and terms are carried out. It is a long game, and you are still in it."]),
    ch("Lay siege and wait", { dest: { feud: 1, shame: 1 }, t: -1 }, ["You set the siege and the days go on. The hall does not yield, and your coffers shrink.", "A siege is a slow thing. The ruler inside watches you, and you watch back."], true),
  ]),

  // ---- founder: the first stone, the charter, the people who trust you ----
  D("dg-founder-first-stone", { act: ["call"], genres: ["founder"], tone: "quiet" }, "the first stone", "The first stone", [
    "You stand on a bare hill outside {home} with a few friends and one stone. It is the first of a wall, or a hall, or a town. You are not yet sure which.",
    "There is nothing here yet but a good spring and a good view. You mark a corner and set a stone on it, and call it the beginning.",
    "The ground is cleared, the line drawn. Someone hands you a mallet and everyone waits.",
  ], [
    ch("Set the stone yourself", { dest: { resolve: 2 } }, ["The stone goes in with one blow and a ringing sound. The work has begun, and you have set the pace.", "You set it true and plumb. The others cheer, and then each takes up a tool."]),
    ch("Ask the oldest of them to set it", { dest: { bond: 2 }, s: 1 }, ["The oldest mason sets the stone with a hand that has set a thousand. The work belongs to them all.", "You step back, and the stone goes in from older hands. Everyone remembers that you did."]),
    ch("Plan more before you build", { dest: { resolve: -1 } }, ["You roll out another sheet of plans. The stone stays unset for a month.", "The day ends with the stone in the grass. There is time, you tell yourself."], true),
  ]),
  D("dg-founder-first-trust", { act: ["rise"], genres: ["founder"], tone: "bond" }, "the first to trust you", "The first people to trust you", [
    "A family with a wagon and a goat arrives at the hill and asks if there is room. They have heard what you are building and want a share of it.",
    "The first settlers bring tools and a promise: they will stay through the first winter, whatever it costs. They ask for nothing but the right to build.",
    "A stranger from over the ridge asks for work, and brings eleven friends. They say they will pay in labour, and mean to be paid in trust.",
  ], [
    ch("Give them land, and your word", { dest: { bond: 2 }, t: -1, s: 1 }, ["You give them land and your hand on it. By spring there are three houses where there was one.", "Your word is all you have to give, and it is enough."]),
    risk("Ask them to take a share in the founding", 3, { dest: { bond: 2, resolve: 1 } }, { dest: { shame: 1 } }, ["They take the share, and the work is theirs as much as yours. The foundations deepen.", "A few of them want more than a share. The old quiet is gone from the hill."]),
    ch("Make them wait a season", { dest: { bond: -1, resolve: 1 } }, ["You make them wait a season, and some go on. Those who stay are certain.", "Prudence costs you friends. It also spares you some."], true),
  ]),
  D("dg-founder-charter", { act: ["rival", "ordeal"], genres: ["founder"], tone: "court", cast: { person: "mentor" } }, "the charter", "The charter", [
    "The town has grown, and with it the quarrels. {person} says it is time to write down who owes what, and to whom, so that it outlives you.",
    "People of {home} come to you with two ways to share a well. {person} says the answer is a charter, signed by all.",
    "A charter, {person} says, is a promise that does not need the one who made it. You begin to write.",
  ], [
    ch("Write it with everyone in the room", { dest: { bond: 2, resolve: 1 }, s: 1, fav: { person: 1 } }, ["It takes a month and a great many arguments. When the last seal is set, it belongs to all.", "Each clause is argued, and each is kept. The charter is slow and strong."]),
    risk("Put it to the vote of every household", 4, { dest: { bond: 2 }, s: 1 }, { dest: { shame: 1, feud: 1 } }, ["Every household votes and every household signs. The charter will outlast you.", "The vote splits the town. It will take another season to knit it back."]),
    ch("Draft it quietly and hand it down", { dest: { resolve: 1, bond: -1 } }, ["You hand it down. It is accepted, mostly, and obeyed, grudgingly.", "The charter is yours, and the town is not wholly sure it is theirs."], true),
  ]),

  // ---- revenge: the grievance, the chance, the cost ----
  D("dg-revenge-grievance", { act: ["call"], genres: ["revenge"], tone: "feud" }, "the old grievance", "What was taken", [
    "A grievance wakes you at night: what was taken from your house, and who took it. You have kept the name close for years, and today it has come back.",
    "The graves are cold and the debt is not. You say the name once, aloud, in the dark, and feel it settle in your chest.",
    "Someone has said the name in the market. A year ago you could have laughed. Today your hands shake.",
  ], [
    ch("Write the name down, and keep it", { dest: { feud: 2 } }, ["You write the name in your own book and shut it. The long road begins with a line of ink.", "A name, a date, a debt. You will not forget."]),
    ch("Seek out those who share your loss", { dest: { bond: 1, feud: 1 } }, ["You find three others who lost what you lost. Together you are more than a grudge.", "A small band, with a long memory. It is a start."]),
    ch("Try to forgive, for a day", { dest: { shame: 1 } }, ["You try. It lasts until the evening, and then the name comes back.", "You put the grievance down for a day, and take it up again at dusk."], true),
  ]),
  D("dg-revenge-chance", { act: ["rival"], genres: ["revenge"], tone: "war", cast: { rival: "rival" } }, "the chance to strike", "The open door", [
    "{rival}'s lord is travelling light along a lonely road, and your scouts say he will camp in a place you know. You can have him by the third night.",
    "A rider tells you that {rival}'s captains are drunk on a festival. Their border is open, and you have the right men nearby.",
    "A gift falls into your lap: the very man you hate, alone and unguarded, a day from your border.",
  ], [
    risk("Strike while they are weak", 5, { dest: { feud: 2, shame: 1 }, s: 1, m: 1, then: "dg-revenge-ashes", after: 2 }, { dest: { shame: 2 }, m: -1, then: "dg-revenge-ashes", after: 2 }, ["You strike, and the blow lands. The debt is partly paid, and the cost is not yet counted.", "The blow misses, and {rival} knows your name. The cost, at least, is quick."]),
    ch("Hold your hand, and watch", { dest: { resolve: 1, feud: 1 } }, ["You watch him pass and say nothing. Another day, a better day.", "You let the chance go by with your eyes open."]),
    ch("Send a warning", { dest: { feud: 1, shame: -1 }, rel: { rival: -1 } }, ["You send a word that you know where he sleeps. He does not sleep well after that.", "A warning is a thin kind of revenge, and sometimes the wisest."], true),
  ]),
  D("dg-revenge-ashes", { act: ["rival", "ordeal", "low"], genres: ["revenge"], tone: "shame", only: true, cast: { rival: "rival" } }, "the ashes", "What it left behind", [
    "It is done, and it does not feel as you thought. {rival} mourns, and in the streets of {home}, someone has begun to whisper that you are no better.",
    "The debt is paid in blood. You sit in a quiet room and find you are not lighter.",
    "A child of {rival} stares at you from the road as you ride by. You know the look: it is your own, years ago.",
  ], [
    ch("Stop, and let it end here", { dest: { feud: -2, shame: -1 }, rel: { rival: 1 } }, ["You say it aloud: that is enough. The road ahead, you find, is narrower and clearer.", "You lay the grudge down at last. It is heavier to carry than to leave."]),
    ch("Press on, for those who fell", { dest: { feud: 2, shame: 1 } }, ["You press on. The names on your list grow longer, not shorter.", "You do not turn back. It is easier than turning."]),
    ch("Take no side, for now", { dest: { shame: 1 } }, ["You sit in the quiet and decide nothing. The days pass.", "You send the riders home and say nothing more of it."], true),
  ]),
  D("dg-revenge-cost", { act: ["ordeal"], genres: ["revenge"], tone: "shame", hard: true, cast: { rival: "rival" } }, "the cost", "The price of the grudge", [
    "Your grudge has cost {home} three harvests and a good many sons. The same people who cheered it now ask, quietly, what it was for.",
    "A widow of {home} stands in your path and says she buried a son for a wrong she never saw. She asks if it was worth it.",
    "{rival} has stopped answering your letters. The silence is the real price: there is no one left to fight, and no one left to talk to.",
  ], [
    ch("Tell {home} you were wrong to spend it so", { dest: { shame: -1, bond: 1 }, s: 1, t: -1 }, ["You say it before them all. The widow nods once and does not say it was well done.", "Your words are not enough, and they are the first honest ones you have said in years."]),
    risk("Offer {rival} a peace you cannot afford", 5, { dest: { feud: -2, resolve: 1 }, rel: { rival: 2 }, s: 1 }, { dest: { shame: 2, feud: 1 }, s: -1 }, ["The offer is taken, and the long grudge is let go on both sides. It is the hardest thing you have done.", "The peace is refused, and your offer is thrown back. You look weak."]),
    ch("Say it was worth it", { dest: { shame: 2, feud: 1 } }, ["You say it, and the room is quiet. The widow turns away.", "Your word stands, and it costs you the rest of the winter."], true),
  ]),

  // ---- exile: the road, the stranger who shelters you, the way home ----
  D("dg-exile-road", { act: ["low"], genres: ["exile"], tone: "shame" }, "the road", "The road away", [
    "You are on the road with what you could carry. Behind you {home} is a smudge on the horizon, and ahead there is only weather.",
    "A cold wind and an empty belly. There is no one to bow when you pass, and no one to ask where you are going.",
    "Night falls on a road you do not know. You count your coins by firelight and find the sum is smaller than you hoped.",
  ], [
    ch("Walk on till you find work", { dest: { resolve: 1, shame: -1 }, t: -1 }, ["You walk until you find a farm and a task. It is small, and it is yours.", "You hire out by the day and no one asks who you were. It is oddly restful."]),
    ch("Write to those who stayed loyal", { dest: { bond: 1 }, s: 1 }, ["You write three letters, carefully, to the few you trust. Two answers come, in time.", "The letters go out by a carter. A friend writes back, and a little warmth comes with it."]),
    ch("Sit by the road and wait", { dest: { shame: 1 } }, ["You sit by the road. Nothing comes, and nothing goes.", "A day goes by in that place. It is a long day."], true),
  ]),
  D("dg-exile-stranger", { act: ["comeback"], genres: ["exile"], tone: "bond" }, "the stranger", "A stranger's roof", [
    "A stranger on the road, a shepherd or a widow, opens their door on a bitter night and asks no questions. You are warm for the first time in weeks.",
    "An old couple shelters you for the winter and will not take payment. They say a guest is a gift, and ask only that you chop the wood.",
    "A ferryman takes you across for nothing, and shares his bread. He never asks your name, and you never give it.",
  ], [
    ch("Stay the winter, and work for your keep", { dest: { bond: 2, resolve: 1 }, then: "dg-exile-hearth", after: 2 }, ["You chop wood and mend the fence. By spring you are known in the village, and not as who you were.", "A season of simple work. It does something to you that nothing else has."]),
    ch("Tell them who you are", { dest: { shame: -1, bond: 1 }, then: "dg-exile-hearth", after: 2 }, ["You tell the whole of it. They listen, and ask if you will have more broth.", "Your name is no news to them, and no matter. It is a relief."]),
    ch("Slip away at dawn", { dest: { shame: 1 } }, ["You go before they wake, leaving a coin on the table. It is not enough.", "The road takes you again. You think of that fire more than you expected."], true),
  ]),
  D("dg-exile-hearth", { act: ["low", "comeback", "legacy"], genres: ["exile"], tone: "quiet", only: true }, "the hearth", "A letter by the hearth", [
    "A letter finds you, carried by a stranger: {home} asks after you. It is not an offer, only a question, but it is the first in years.",
    "By the fire one night, a pedlar mentions that {home} speaks your name more kindly than it used to. You say nothing and stay up late.",
    "The old couple read the letter to you, for you cannot see it clearly. It says that someone in {home} has not forgotten you.",
  ], [
    ch("Write back, and say you are well", { dest: { bond: 1, resolve: 1 }, s: 1 }, ["You write that you are well, and mean it. The letter goes by the next carter.", "Three lines, warmly. It is the first time you have written to {home} without bitterness."]),
    ch("Start to mend and plan the road home", { dest: { resolve: 2 } }, ["You save a little each week. The road home begins to take shape in your mind.", "You mend your boots and your plans. {home} is not close, but it is closer."]),
    ch("Put the letter away unread twice", { dest: { shame: 1 } }, ["You tuck it behind a beam. It will keep.", "You read it once, and put it away. It is too soon."], true),
  ]),
  D("dg-exile-way-home", { act: ["legacy", "comeback"], genres: ["exile"], tone: "resolve", hard: true }, "the way home", "The way home", [
    "The road home opens at last, wide and grey. The gate of {home} is a day's walk ahead, and you are not sure it will open for you.",
    "You have walked far and you have changed. The ones at the gate of {home} will not know you at first, and that may be a blessing.",
    "A signal from the walls: they have seen you. You stand in the road a moment, and then you walk on.",
  ], [
    ch("Walk in as you are, and ask for nothing", { dest: { shame: -2, bond: 1 }, s: 1 }, ["You walk in as you are, and the gate opens. No one speaks, and no one needs to.", "{home} lets you through. The old guard grunts, and you know it is a welcome."]),
    risk("Make your claim again, before them all", 5, { dest: { resolve: 2, shame: -1 }, s: 1 }, { dest: { shame: 2 }, s: -1 }, ["You speak, and they listen. The seat is given back, bit by bit, and not as a gift.", "They have heard it all before. You are turned away, and are told to wait another season."]),
    ch("Camp outside the walls a while longer", { dest: { shame: 1 } }, ["You camp outside the gate and watch the smoke of {home} rise. You are not ready yet.", "A week outside, within sight of it all. It is the longest week of your life."], true),
  ]),
];
