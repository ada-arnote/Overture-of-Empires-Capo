// SPDX-License-Identifier: AGPL-3.0-or-later
// The Hunter x Hunter world's starts (ruling 188; docs/plans/fanworlds/hunter-x-hunter.md): eight eras and a start of your own, in our own words.
// Years are the map's own, 1999 to 2001 (the era dates are approximate, and a current era is fixed at the latest chapter of 6 December 2026).
// A power with a code the map already has is that country as the map draws it; a code beginning with X is a land the start founds.
// Fiction: the figures are the series' own, and in a fan world they may die by the rules (ruling 188 (6)).
const V5 = (aim) => [
  ["BGR", "Begerosse Union", "", "S", `the Union's head of state. Aims: ${aim}`, "guardian", "peace"],
  ["KKN", "Kukan'yu Kingdom", "", "S", `the Kingdom's head of state. Aims: ${aim}`, "guardian", "sphere"],
  ["MMB", "Mimbo Republic", "", "S", `the Republic's head of state. Aims: ${aim}`, "isolationist", "peace"],
  ["FDR", "Federation of Ochima", "", "S", `the Federation's head of state. Aims: ${aim}`, "guardian", "sphere"],
  ["UNI", "United States of Saherta", "", "S", `the federal government, Yorknew's country. Aims: ${aim}`, "guardian", "peace"],
];
export const HXH = {
  own: {
    title: "A Hunter x Hunter start of your own", blend: "hxh-3", start: "1999-01-04",
    blurb: "The world of 1999 with every power free to lead, and the Dark Continent shut. Lead a nation, the Association, the Zoldycks or a land of your own.",
    opening: "Fiction: a Hunter x Hunter world with the eras left for you to blend. The five great powers keep the ban on the Dark Continent through the Hunter Association, the mafia holds Yorknew's underworld, and the Zoldyck family sells its contracts to whoever pays. To mix eras, open the scenario file and move a leader or a date: the Chimera Ants, the Kurta, Beyond Netero and the Gatekeepers may each be present or absent, and the Nen may be hidden or open to every state.",
    facts: ["Nen is hidden by default: nations do not know it exists. A scenario may make it a known military art, which changes how states behave."],
  },
  eras: [
    {
      id: "hxh-1", title: "The Chairman's prime and the long ban", start: "1949-06-01", beyond: true,
      blurb: "About fifty years before the series (film-led). Netero is in his prime, and the great powers keep a ban on expeditions to the Dark Continent.",
      opening: "Fiction, with a film's story at its edge. Isaac Netero is in his prime, and his Hunter Association is the world's referee. After disasters brought home from the Dark Continent the great powers have signed a ban on further expeditions, and their council, the V5, enforces it through the Association. Heavens Arena draws fighters from every land. In the film The Last Mission, Jed and his On society make an assault on the Arena; in the world's other corners, Kakin looks for a seat among the great, and Meteor City takes what the world throws away.",
      facts: ["This start follows a film, not the manga: it is badged as beyond the manga.", "The Zoldyck family sells contracts under Zeno and the elder Maha; the Kurta hide in the forest; Jed's On society wants the Association gone."],
      powers: [
        ["HNT", "Hunter Association", "", "S", "Chairman Isaac Netero. Aims: keep the ban; license the elite", "guardian", "peace"],
        ...V5("hold the ban; never let one power reach the Dark Continent first"),
        ["KAK", "Kakin Kingdom", "", "A", "the reigning king, before Nasubi. Aims: rise into the great powers", "expansionist", "grow"],
        ["XZO", "Zoldyck family", "zoldyck", "A", "Zeno Zoldyck. Aims: contracts; the family line", "merchant", "trade"],
      ],
    },
    {
      id: "hxh-2", title: "The year of the Scarlet Eyes", start: "1994-06-01",
      blurb: "About 1994. Thieves from Meteor City wipe out the Kurta clan for their eyes, and one boy survives.",
      opening: "Fiction. A band of thieves from Meteor City, the Phantom Troupe under Chrollo Lucilfer, wipes out the Kurta clan for their eyes, which glow scarlet when their owners are moved. One boy, Kurapika, survives. Ging Freecss, already a Hunter of renown, is building a real island game, Greed Island, with his friends, and has left his son on Whale Island. The mafia's Ten Dons hunt the Troupe, the Association watches, and the Zoldycks train an heir.",
      facts: ["Pressures: the massacre and its aftermath; the Troupe's next theft; Greed Island's making; the Ten Dons' reprisals."],
      powers: [
        ["HNT", "Hunter Association", "", "S", "Netero. Aims: business as usual; watch the Troupe", "guardian", "peace"],
        ["XCM", "The Community", "yorknew", "A", "the Ten Dons. Aims: order in the underworld", "guardian", "sphere"],
        ["XZO", "Zoldyck family", "zoldyck", "A", "Silva Zoldyck. Aims: train the heir, Killua", "merchant", "trade"],
        ["GRD", "Greed Island", "", "C", "Ging Freecss and his friends. Aims: finish the game", "isolationist", "golden"],
        ["REL", "Republic of Padokea", "", "B", "its government. Aims: profit from hosting the Zoldycks", "merchant", "trade"],
        ...V5("peace"),
      ],
    },
    {
      id: "hxh-3", title: "The Hunter Exam and the Yorknew auction", start: "1999-01-04",
      blurb: "1999. The 287th Hunter Exam, and by September the world's underground auction opens in Yorknew.",
      opening: "Fiction. The 287th Hunter Exam is under way. Four outsiders who will matter enormously sit it: Gon Freecss, Killua Zoldyck, Kurapika and Leorio. By September the world's underground auction opens in Yorknew City, and the Phantom Troupe plans to rob all of it. Kurapika, now with a chain-user's vow and a mafia employer, hunts the Troupe. The Community, the Zoldycks and the Association each have their own reasons to want it all to go quietly.",
      facts: ["Hisoka Morow passes himself off as a Troupe member to fight Chrollo. Light Nostrade's daughter's fortune-telling ability makes her a prize.", "Pressures: the exam; the auction; the Troupe's theft; the Zoldyck contract on Chrollo; the Nostrade family's climb."],
      powers: [
        ["HNT", "Hunter Association", "", "S", "Netero. Aims: run the exam; stay out of mafia business", "guardian", "peace"],
        ["XCM", "The Community", "yorknew", "A", "the Ten Dons. Aims: protect the auction; punish the Troupe", "guardian", "sphere"],
        ["XZO", "Zoldyck family", "zoldyck", "A", "Silva and Zeno. Aims: fulfil the Chrollo contract; bring Killua home", "merchant", "trade"],
        ["UNI", "United States of Saherta", "", "S", "the federal government. Aims: contain the chaos", "guardian", "peace"],
        ...V5("hold the ban").filter((p) => p[0] !== "UNI"),
        ["KAK", "Kakin Kingdom", "", "A", "King Nasubi. Aims: join the great powers", "expansionist", "grow"],
      ],
    },
    {
      id: "hxh-4", title: "Greed Island and the Bomber", start: "2000-02-01",
      blurb: "Early 2000. A billionaire offers a fortune to whoever clears a game built of Nen on a real island, and players die inside it every day.",
      opening: "Fiction. Battera, a billionaire with a private reason, offers a fortune to whoever clears Greed Island, a world of Nen laid on a real island. Players die inside it every day. A trio of player-killers led by Genthru the Bomber means to take the prize by force. Gon goes in to find his father's trail, and the Phantom Troupe goes in to find an exorcist for Chrollo.",
      facts: ["Pressures: the game's cards; the Bomber's contract; the Troupe's search; Biscuit Krueger's training of the boys."],
      powers: [
        ["GRD", "Greed Island", "", "B", "Ging's friends, Razor and the others, who keep the game fair. Aims: keep the game fair; guard its secrets", "guardian", "golden"],
        ["HNT", "Hunter Association", "", "S", "Netero. Aims: stay out of the game", "isolationist", "peace"],
        ["XZO", "Zoldyck family", "zoldyck", "A", "Silva Zoldyck. Aims: bring the heir home", "merchant", "trade"],
        ["KAK", "Kakin Kingdom", "", "A", "King Nasubi. Aims: hold the great powers' favour", "expansionist", "grow"],
        ...V5("keep the ban"),
      ],
    },
    {
      id: "hxh-5", title: "The Chimera Ant crisis", start: "2000-07-01",
      blurb: "2000. A Chimera Ant queen nests in NGL, her soldiers eat people, and her son the King will be born a genius.",
      opening: "Fiction. A Chimera Ant queen of monstrous size has nested in NGL, a back-to-nature state that is secretly a drug front. Her soldiers eat people and take on the traits of whatever they eat. Her son, the King Meruem, will be born a genius with an army of super-soldiers. When he is born the ants move on East Gorteau, a sealed state, and the Association sends an extermination team under Netero himself while the V5 weigh whether to nuke the problem.",
      facts: ["The extermination team: Netero, Morel, Knov, Knuckle, Shoot, Gon, Killua and Kite's body.", "Pressures: the queen's brood; the royal guard; the Rose; the King's rally; Komugi and the board game."],
      war: ["XCA|HNT"],
      powers: [
        ["XCA", "Chimera Ant Kingdom", "ants", "S", "the Queen, then King Meruem with Neferpitou, Shaiapouf and Menthuthu. Aims: rule humanity", "expansionist", "grow"],
        ["HNT", "Hunter Association", "", "S", "Netero and his extermination team. Aims: kill the King before the rally", "guardian", "peace"],
        ["REP", "Republic of West Gorteau", "", "C", "its government. Aims: survive; close the borders", "isolationist", "peace"],
        ["REU", "Republic of Hass", "", "C", "its government. Aims: survive", "isolationist", "peace"],
        ["REB", "Republic of Rokario", "", "C", "its government. Aims: survive", "isolationist", "peace"],
        ["XZO", "Zoldyck family", "zoldyck", "A", "Zeno, hired by the Association. Aims: the contract", "merchant", "trade"],
        ...V5("contain the ants, or nuke them"),
      ],
    },
    {
      id: "hxh-6", title: "The Chairman election and Alluka", start: "2001-01-15",
      blurb: "2000 to 2001. Netero is dead, and the Association must choose his successor by rounds of voting among hundreds of Hunters.",
      opening: "Fiction. Netero is dead, and the Association must elect his successor under his own rules, by repeated rounds of voting among hundreds of Hunters. Pariston Hill, a vice-chairman who loves chaos, is the favourite and is quietly building an army of Chimera Ant clones. Ging Freecss fights him. In the Zoldyck house Killua frees his sibling Alluka, who holds a power called Nanika, and the family is torn. Beyond Netero, the old chairman's son, is held by the Hunters.",
      facts: ["The factions: Cheadle Yorkshire, Pariston Hill, Ging Freecss and Leorio, among the Zodiacs.", "Pressures: the rounds of voting; the clones; Nanika; Beyond's custody; the V5's reading of the Association's future."],
      powers: [
        ["HNT", "Hunter Association", "", "S", "the Zodiacs in factions: Cheadle, Pariston, Ging, Leorio. Aims: elect a chairman", "guardian", "peace"],
        ["XZO", "Zoldyck family", "zoldyck", "A", "Silva, Illumi and Killua. Aims: control Nanika", "isolationist", "peace"],
        ["REL", "Republic of Padokea", "", "B", "its government. Aims: keep the Zoldycks quiet", "merchant", "trade"],
        ...V5("read the Association's future"),
        ["KAK", "Kakin Kingdom", "", "A", "King Nasubi. Aims: the great powers' favour", "expansionist", "grow"],
      ],
    },
    {
      id: "hxh-7", title: "The Succession War and the Black Whale", start: "2001-06-01",
      blurb: "2001 (current manga). Kakin's king has struck a deal with the V5 to lead an expedition to the Dark Continent, and his fourteen princes fight for the throne on board.",
      opening: "Fiction. Kakin's king, Nasubi Hui Guo Rou, has struck a bargain with the V5: Kakin may lead an expedition to the Dark Continent if the Hunter Association guards it and Beyond Netero is held. The ship is the Black Whale, a floating city of tens of thousands. On board, the king's fourteen princes must fight to the death for the throne, and every prince has a guard, a mafia family and a plan. The Phantom Troupe boards to kill Hisoka, and Kurapika sails to take the last Scarlet Eyes.",
      facts: ["This start is fixed at the latest chapter as of 6 December 2026 and will be refreshed.", "The princes: Benjamin and the first prince's faction, Camilla, Tserriednich, Tubeppa, Halkenburg, Zhang Lei, Sale-Sale, Tyson, Luzur and others."],
      powers: [
        ["KAK", "Kakin Kingdom", "", "S", "King Nasubi, whose princes fight for the throne. Aims: national glory; the throne contest", "expansionist", "grow"],
        ["HNT", "Hunter Association", "", "A", "Chairman Cheadle and the Zodiacs. Aims: guard the ship; guard Beyond", "guardian", "peace"],
        ...V5("hold the Dark Continent deal"),
      ],
    },
    {
      id: "hxh-8", title: "Landfall on the Dark Continent", start: "2001-12-01", beyond: true,
      blurb: "Speculative, after the voyage. The Black Whale has crossed Lake Mobius, and the unknown continent is open to claims.",
      opening: "Fiction, speculative and not canon: an open start for the beta. The Black Whale has crossed Lake Mobius and reached the vast unknown continent. The guide-beasts, the five calamities and the gatekeepers of the old ban wait there. Kakin's winning prince claims new land, the Association's expedition seeks the cures and the answers to the calamities, and Beyond Netero's men press toward the heart of the land. Far away, the V5 envoys wait to contain whatever comes back.",
      facts: ["This start is speculation, not the series' story: it is badged as beyond the manga.", "The five calamities are local dangers that no state can bargain with: Ai, Brion, Pap, Zobae and Hellbell."],
      powers: [
        ["KAK", "Kakin Kingdom", "darkN", "A", "the winning prince, or the king's regent. Aims: claim new land", "expansionist", "grow"],
        ["HNT", "Hunter Association", "darkW", "A", "Cheadle and Ging, with Kurapika if aboard. Aims: find the cures; answer the calamities", "guardian", "friends"],
        ["XBY", "Beyond Netero's expedition", "darkS", "B", "Beyond. Aims: reach the continent's heart his own way", "expansionist", "sphere"],
        ["XGT", "The Gatekeepers", "darkGates", "S", "the old contractual beasts, local. Aims: enforce the contract on human entry", "isolationist", "peace"],
        ...V5("contain whatever comes back"),
      ],
    },
  ],
};
