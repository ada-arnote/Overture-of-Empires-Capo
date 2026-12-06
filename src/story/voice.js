// SPDX-License-Identifier: AGPL-3.0-or-later
// The era voice (plan 2.4): what the no-AI story calls things in a world's era and setting.
// A profile is chosen from the game's year by the eras the map's models already use (src/map/figures.js:
// ancient, medieval, early, industrial, modern; industrial from 1830 here), an invented world's by its setting's
// start year as any other, and "fable" for an invented world with no year to read. It gives the words for the
// council's seats and the circle's, for the "interior" seat after "your", for money and the state, for who governs,
// the kind of news and four news sources by stance (as beats.js papers() gives the four papers), a few street lines,
// swaps that carry a modern phrase into the era ("the police" becomes "the watch"), and a list of words that must not
// appear in that era's text ("cartoonists" and "The National Gazette" have no place in 912).
// Three tiers of telling follow from the era: "old" (ancient, medieval and invented worlds: criers and taverns),
// "early" (broadsheets and coffee houses, before the railway) and "new" (the papers, from 1850 on). A text set may
// give a telling for each tier; early falls back to new, so a "new" telling an early world reads is written to fit it.
// A scenario may override any part with a `voice` block of its own, and an invented world's setting may carry one.
// Words only: nothing here is kept in state, so nothing here changes the story rules.
import { hash32 } from "./line.js";
import { eraOf } from "../map/figures.js";

export const ERAS = ["ancient", "medieval", "early", "industrial", "modern", "fable"];

// what no world before the second war can say: the machines and words of our own day (the industrial tier's list, and the early tier's too)
const LATER = ["drone", "smartphone", "mobile phone", "email", "e-mail", "computer", "nuclear", "missile", "jet", "helicopter", "online", "website", "laptop", "cyber*", "hacker", "text message", "televised", "opinion poll"];
// what every world before the machine must not say: the old tier's shared list (a word ending in * is a prefix;
// any other matches with a plural ending, so "cartoonist" finds "cartoonists")
const MACHINE = ["railway", "train", "tram", "radio", "telegraph", "telegram", "television", "internet", "airport", "aircraft", "factory", "factories", "cigarette", "football", "rifle", "pistol", "gun", "cartoonist", "cartoon", "newspaper", "the papers", "the press", "gazette", "café", "cafe", "coffee", "police", "budget", "department", "minister*", "ministr*", "parliament", "election", "bureaucra*", "embassy", "embassies", "interior minister", "bankers", "the banks", "shopfront", "pawnshop", "the union", "trade union", "miners' union", "national",
  // the beta-2 cold review's words (912 heard of tanks, a printer, cadets and a talk station), and their kin: the press,
  // the print shop, the barracks school and the machine, none of which a world before the broadsheets can say
  "tank", "printer", "printing", "printed", "paper", "poster", "journalist", "cadet", "student", "colonel", "station", "telephone", "photograph*", "engineer",
  "cars", "a car", "new car", "closed car", "tobacco", "tea", "potato*", "professor", "university", "laboratory", "scientist", "telescope", "interview", "bestsell*", "front page", "headline", "nurse",
  "strike committee", "vaccine", "the cabinet", "cabinet", "ambassador", "diplomat", "passport", "percent", "per cent", "salary", "salaries", "pension", ...LATER];
// a modern phrase and what an old world says for it, longest first; a capital stays a capital
const OLD_SWAP = [
  // the beta-2 cold review: the press and the print shop in a world of criers and scribes
  ["printed in every paper", "cried in every market"], ["is in every paper", "is on every tongue"], ["in every newspaper", "in every market"], ["in every paper", "in every market"], ["on every front page", "in every market"],
  ["let the paper print", "let the criers cry"], ["the paper print", "the criers cry"], ["are printed", "are read out in the square"], ["is printed", "is read out in the square"], ["printed", "copied out"],
  ["a young printer", "a young scribe"], ["printers", "scribes"], ["printer", "scribe"], ["printing", "copying"], ["paper soles", "rag soles"], ["shut the paper", "silence the crier"], ["a newspaper in", "a crier in"],
  ["police custody", "the watch's keeping"], ["a police cell", "a watch cell"], ["police station", "watch house"], ["posters", "banners"], ["poster", "banner"], ["a journalist", "a chronicler"], ["journalists", "chroniclers"], ["journalist", "chronicler"],
  ["the cadets", "the squires"], ["cadets", "squires"], ["cadet", "squire"], ["government cars", "the crown's horses"], ["a student movement", "a band of wandering scholars"], ["students", "scholars"], ["student", "scholar"],
  ["a strike committee", "a sworn band of journeymen"], ["rebel colonel", "rebel captain"], ["colonels", "captains"], ["colonel", "captain"], ["strikes have closed", "riots have closed"], ["lost two votes", "lost two lords"],
  ["bread and tobacco", "bread and ale"], ["tobacco", "ale"], ["mostly about tea", "mostly about wine"], ["coal mine", "mine"], ["the company runs", "the mine's masters run"], ["to the company", "to the mine's masters"],
  ["lets the company", "lets the mine's masters"], ["the miners' union", "the miners' guild"], ["the shift inside", "the diggers inside"], ["its shift", "its diggers"], ["engineers", "masons"], ["engineer", "mason"],
  // a general's coup (arcs.js gen-3) told before the machine: knights in the square, not tanks
  ["tanks loyal to", "knights loyal to"], ["rolled into", "rode into"], ["the radio station", "the great hall"], ["the tanks go home", "the knights ride home"], ["the tanks leave", "the knights leave"], ["tanks in the square", "knights in the square"], ["tanks", "knights"],
  ["the cabinet table", "the council table"],
  ["in a closed car", "in a closed carriage"], ["office cars", "the crown's horses"], ["a new car", "a new horse"], ["a car waits", "a cart waits"], ["the cars turn back", "the carts turn back"],
  ["needs a salary", "needs a living"], ["a professor in", "a learned monk in"], ["in front of the whole cabinet", "before the whole court"], ["the potato fields", "the bean fields"], ["on the front page", "on every tongue"], ["a railway station", "a road inn"], ["a road station", "a road inn"],
  ["the government's", "{gov}'s"], ["the government", "{gov}"], ["its government", "its court"], ["government", "court"], ["the opposition", "the malcontents"], ["currency", "coin"],
  ["ambassadors", "envoys"], ["the ambassador's", "the envoy's"], ["ambassador", "envoy"], ["diplomats", "envoys"], ["diplomat", "envoy"], ["the cabinet", "the council"], ["nurses", "sisters of mercy"], ["nurse", "sister of mercy"],
  ["police officers", "watchmen"], ["the police", "the watch"], ["police", "watch"], ["the newspapers", "{news}"], ["newspapers", "the criers"], ["the press", "{news}"],
  // "the papers" are the press in our cards, and once a clerk's documents: each as its sentence has it
  ["the papers in his coat", "the letters in his coat"], ["in the papers of", "in the gossip of"], ["out of the papers", "out of the gossip"], ["in the papers", "in the gossip"], ["the papers", "{news}"], ["a newspaper", "a crier"], ["newspaper", "crier"],
  ["cartoonists", "balladeers"], ["cartoonist", "balladeer"], ["a cartoon", "a lampoon"], ["cartoon", "lampoon"], ["interior minister", "{home}"], ["ministers", "lords of the council"], ["minister", "councillor"],
  ["ministries", "the chanceries"], ["ministry", "chancery"], ["the budget", "the rolls"], ["budget", "rolls"], ["departments", "offices"], ["department", "office"], ["parliament", "the great council"],
  ["the government house", "the great hall"], ["government house", "great hall"], ["the finance office", "the counting room"], ["papers everywhere", "rolls everywhere"], ["a neutral embassy", "a neutral abbey"], ["embassies", "envoys' houses"], ["embassy", "envoy's house"], ["cafés", "taverns"], ["café", "tavern"], ["coffee", "ale"], ["bankers", "moneylenders"], ["the banks", "the moneylenders"],
  ["railways", "roads"], ["railway", "road"], ["trains", "wagons"], ["train", "wagon"], ["trams", "carts"], ["tram", "cart"], ["telegrams", "letters"], ["telegram", "letter"], ["the radio", "the talk"],
  ["factories", "workshops"], ["factory", "workshop"], ["shopfronts", "stalls"], ["pawnshops", "moneylenders"], ["elections", "choosings"], ["election", "choosing"], ["the guns", "the arms"], ["guns", "arms"],
  ["national", "great"], ["the telegraph lines are down", "the roads are cut"], ["the unions", "the guilds"],
  // last, what is left of paper: a clerk's papers are his letters, and paper is parchment
  ["papers", "letters"], ["paper", "parchment"],
];
const EARLY_SWAP = [
  ["tanks loyal to", "dragoons loyal to"], ["rolled into", "rode into"], ["the radio station", "the town hall"], ["the tanks go home", "the dragoons ride home"], ["the tanks leave", "the dragoons leave"], ["tanks in the square", "dragoons in the square"], ["tanks", "dragoons"],
  ["cartoonists", "satirists"], ["cartoonist", "satirist"], ["a cartoon", "a satire"], ["cartoon", "satire"], ["railways", "canals"], ["railway", "canal"], ["trains", "coaches"], ["train", "coach"], ["trams", "carriages"], ["tram", "carriage"],
  ["the radio", "the talk"], ["telegrams", "letters"], ["telegram", "letter"], ["telegraph", "post"], ["aircraft", "balloons"], ["government cars", "government carriages"],
  ["in a closed car", "in a closed carriage"], ["office cars", "office carriages"], ["a new car", "a new carriage"], ["a car waits", "a carriage waits"], ["the cars turn back", "the carriages turn back"],
];

// news sources by stance, as papers() orders them: [close to the government, against it, for trade, foreign]
// circle: the seats below a ruler's (talk.js SEATS by standing), as a world of the tier calls them; the rest keep theirs
const PROFILES = {
  ancient: {
    seats: { war: "General", treasury: "Keeper of the stores", foreign: "Envoy", home: "Keeper of the peace", outsider: "Outside voice" }, home: "keeper of the peace",
    circle: { staff: "Chamberlain", ally: "Ally at court", foreign: "Friend abroad", banker: "Moneylender", region: "Friend in the provinces", employer: "Master", steward: "Elder of the craft", worker: "Fellow labourer", deputy: "Deputy", priest: "Priest" },
    money: { purse: "the stores", state: "the royal stores", spend: "the levy" }, news: "the heralds", gov: "the palace", capital: "the royal city",
    sources: [["the palace heralds", "the royal scribes", "the temple steps"], ["the street talk", "the poets' songs", "the grumbling at the wells"], ["the caravan masters", "the market talk", "the harbour talk"], ["the envoys' reports", "travellers' tales", "the talk of foreign traders"]],
    street: ["The price of grain is all anyone talks of at the market.", "The wells are crowded, and so is the gossip."],
    forbid: [...MACHINE],
  },
  medieval: {
    seats: { war: "Marshal", treasury: "Treasurer", foreign: "Envoy", home: "Steward", outsider: "Outside voice" }, home: "steward",
    circle: { staff: "Chamberlain", ally: "Ally at court", foreign: "Friend abroad", banker: "Moneylender", region: "Friend in the shires", employer: "Master", steward: "Guild warden", worker: "Fellow labourer", deputy: "Deputy", priest: "Priest" },
    money: { purse: "the purse", state: "the treasury", spend: "the rolls" }, news: "the criers", gov: "the crown", capital: "the king's town",
    sources: [["the court's criers", "the royal proclamations", "the chancery's letters"], ["the tavern talk", "the friars' sermons", "the songs of the road"], ["the merchants' guild", "the market cross", "the fair at the crossroads"], ["the envoys' letters", "pilgrims' tales", "the talk of foreign merchants"]],
    street: ["The talk at the market cross is of bread and weather.", "The taverns are full, and so are the rumours."],
    forbid: [...MACHINE],
  },
  early: {
    seats: { war: "Marshal", treasury: "Treasurer", foreign: "Envoy", home: "Chancellor", outsider: "Outside voice" }, home: "chancellor",
    circle: { staff: "Secretary", steward: "Guild warden", worker: "Fellow journeyman" },
    money: { purse: "the purse", state: "the exchequer", spend: "the accounts" }, news: "the broadsheets", gov: "the government", capital: "the capital",
    sources: [["the Court Gazette", "the Royal Intelligencer", "the Official Bulletin"], ["the pamphleteers", "the Free Broadsheet", "the coffee-house sheets"], ["the Merchants' Advertiser", "the Exchange Sheet", "the Shipping List"], ["the Foreign Letters", "the Packet News", "the Courier from Abroad"]],
    street: ["The coffee houses argue about it from morning to night.", "The broadsheets are sold out by noon."],
    forbid: ["cartoonist", "cartoon", "railway", "train", "tram", "radio", "telegraph", "telegram", "television", "airport", "aircraft", "internet", "budget office", "cigarette", "football", ...LATER, "tank", "telephone", "photograph*", "cars", "a car", "new car", "closed car", "machine gun", "electric*", "airship", "submarine"],
  },
  industrial: {
    seats: { war: "Marshal", treasury: "Treasurer", foreign: "Envoy", home: "Interior", outsider: "Outside voice" }, home: "interior minister",
    circle: {},
    money: { purse: "the treasury", state: "the treasury", spend: "the budget" }, news: "the papers", gov: "the government", capital: "the capital",
    sources: [["the State Gazette", "the Official Journal", "the Government Herald"], ["the Daily Tribune", "the Evening Courier", "the Free Press"], ["the Commercial Ledger", "the Exchange", "the Merchant"], ["the Foreign Dispatch", "the Telegraph Abroad", "the World Observer"]],
    street: ["The papers are sold out by noon.", "The cafés talk of nothing else."],
    forbid: ["television", "internet", "airport", "social media", "satellite", ...LATER],
  },
  modern: {
    seats: { war: "Marshal", treasury: "Treasurer", foreign: "Envoy", home: "Interior", outsider: "Outside voice" }, home: "interior minister",
    circle: {},
    money: { purse: "the treasury", state: "the treasury", spend: "the budget" }, news: "the papers", gov: "the government", capital: "the capital",
    sources: [["the National Gazette", "the State Herald", "the Official Journal"], ["the Free Press", "the Daily Tribune", "the Evening Courier"], ["the Exchange", "the Commercial Ledger", "the Merchant"], ["the Overseas Dispatch", "the Foreign Wire", "the World Observer"]],
    street: ["The cafés talk of nothing else.", "It is all over the evening news."],
    forbid: [],
  },
  // an invented world with no year to read: words that fit any age before the machine
  fable: {
    seats: { war: "Marshal", treasury: "Treasurer", foreign: "Envoy", home: "Steward", outsider: "Outside voice" }, home: "steward",
    circle: { staff: "Chamberlain", ally: "Ally at court", foreign: "Friend abroad", banker: "Moneylender", region: "Friend in the shires", employer: "Master", steward: "Guild warden", worker: "Fellow labourer", deputy: "Deputy", priest: "Priest" },
    money: { purse: "the purse", state: "the treasury", spend: "the rolls" }, news: "the criers", gov: "the crown", capital: "the high town",
    sources: [["the court's criers", "the heralds", "the proclamations"], ["the tavern talk", "the wandering singers", "the talk on the road"], ["the merchants' hall", "the market talk", "the harbour talk"], ["the envoys' letters", "travellers' tales", "the talk of strangers"]],
    street: ["The market talks of nothing else.", "The taverns are full, and so are the rumours."],
    forbid: [...MACHINE],
  },
};
const TIER = { ancient: "old", medieval: "old", fable: "old", early: "early", industrial: "new", modern: "new" };
const SWAPS = { old: OLD_SWAP, early: EARLY_SWAP, new: [] };

const year = (date) => Number(String(date || "").slice(0, 4)) || 0;
// the eras of the map's models (figures.js), but for the railway: a world's words are industrial from 1830, when the
// first lines ran, so an age of steam (an invented world of 1847, say) may speak of its railways and its telegraph
const eraIn = (y) => (y >= 1830 && y < 1945 ? "industrial" : eraOf(y));

/**
 * The voice of a world: its era's profile, with a scenario's `voice` block over it. date: the game's date (YYYY-MM-DD);
 * invented: an invented world (its year's profile, or the fable profile when it has none); over: a scenario's voice block, any of {seats, circle, home, money,
 * news, gov, capital, sources, street, forbid}, where sources replaces only the stances it gives.
 */
export function voiceFor(date, { invented = false, over = null } = {}) {
  const y = year(date), era = invented ? (y ? eraIn(y) : "fable") : eraIn(y || 2026), base = PROFILES[era], tier = TIER[era];
  if (!over || typeof over !== "object") return { era, tier, ...base };
  const sources = base.sources.map((list, i) => (Array.isArray(over.sources?.[i]) && over.sources[i].length ? over.sources[i].map(String) : list));
  const words = Object.fromEntries(["home", "news", "gov", "capital"].filter((k) => typeof over[k] === "string" && over[k].trim()).map((k) => [k, over[k].trim().slice(0, 40)]));
  return { era, tier, ...base, ...words, street: Array.isArray(over.street) && over.street.length ? over.street.map(String) : base.street, seats: { ...base.seats, ...(over.seats || {}) }, circle: { ...base.circle, ...(over.circle || {}) }, money: { ...base.money, ...(over.money || {}) }, sources, forbid: Array.isArray(over.forbid) ? over.forbid.map(String) : base.forbid };
}

/**
 * The voice of a game: from the year it began (a game that runs from 1840 into the railway age keeps the voice it
 * began with), an invented world's fable profile, and a voice block the game, its scenario or its setting carries.
 */
export function voiceOf(g) {
  const began = g?.opened || g?.log?.[0]?.from || g?.date || "";
  return voiceFor(began, { invented: !!g?.world, over: g?.voice || g?.world?.setting?.voice || null });
}

/** One of a text set's tellings for a voice's tier: {old, early, new}, early falling back to new and new to old. */
export const byTier = (voice, set) => (Array.isArray(set) ? set : set[voice.tier] || (voice.tier === "early" ? set.new : null) || set.new || set.old);

/** The four news sources of a game, by stance, drawn from the seed as papers() draws today's: [[name, stance] x4]. */
export function sourcesFor(seed, voice, foreignOf = "the country") {
  const stance = ["close to the government", "against the government", "for trade and a full treasury", `foreign, and wary of ${foreignOf}`];
  const old = voice.tier === "old" ? ["close to the court", "against the court", "for trade and a full purse", `foreign, and wary of ${foreignOf}`] : stance;
  return voice.sources.map((list, i) => [list[hash32(seed, `paper:${i}`) % list.length], old[i]]);
}

const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// word edges by letters, not \b, so "café" ends a word too
const wordRe = (w) => (w.endsWith("*") ? new RegExp(`(?<!\\p{L})${esc(w.slice(0, -1))}`, "iu") : new RegExp(`(?<!\\p{L})${esc(w)}(?:s|es)?(?!\\p{L})`, "iu"));

/** The words of a text a voice forbids, lower case, each once: [] when the text fits its era. */
export function outOfEra(voice, text) {
  const t = String(text || "");
  return voice.forbid.filter((w) => wordRe(w).test(t)).map((w) => w.replace(/\*$/, ""));
}

/**
 * A text carried into a voice's era: each modern phrase the tier knows is swapped for the era's ("the police" for
 * "the watch", "the papers" for the voice's news), keeping a capital at the start of a sentence. Today's voice
 * returns the text as it was. A card, a result's second sentence or a line of ours may be read through it.
 */
export function inEra(voice, text) {
  const list = SWAPS[voice.tier] || [];
  let t = String(text ?? "");
  if (!list.length || !t) return t;
  for (const [from, to] of list) {
    t = t.replace(new RegExp(`(?<!\\p{L})${esc(from)}(?!\\p{L})`, "giu"), (hit, off, all) => {
      let w = to.replace(/\{(\w+)\}/g, (_, k) => voice[k] || "");
      // "the papers" become "the criers"; "The papers" at a sentence's start, "The criers"
      if (/^[A-Z]/.test(hit)) w = w[0].toUpperCase() + w.slice(1);
      // "the {news}" when the swap already brings its own "the": never "the the criers"
      return /\bthe\s+$/i.test(all.slice(Math.max(0, off - 4), off)) && /^the /i.test(w) ? w.slice(4) : w;
    });
  }
  return t;
}

/** Whether a whole text, read into a voice's era, says nothing that era forbids. */
export const fitsEra = (voice, text) => !outOfEra(voice, inEra(voice, text)).length;

// The examples the page puts in its empty boxes (the beta-2 review: 912's Ask box offered "Should we answer Chile's
// insult with sanctions?"). By tier, with a neighbour's name when the page has one: site/game.js reads them.
const EXAMPLES = {
  old: { ask: "Should we answer {near}'s raids with a raid of our own?", act: "Send gifts to the lords of {near}, and quietly gather the levies at the border.", fact: "A fever has emptied the abbeys of the north.", person: "Aldo the Lame, master of the masons' guild", title: "The War of the Three Crowns" },
  early: { ask: "Should we answer {near}'s insult by closing our ports to its ships?", act: "Offer {near} a treaty of commerce, and quietly fit out the fleet.", fact: "A pamphlet against the court is sold in every coffee house.", person: "Anna Vey, printer and pamphleteer", title: "The War of the Narrow Seas" },
  new: { ask: "Should we answer {near}'s insult with sanctions?", act: "Offer {near} a trade pact, and quietly move troops to the border.", fact: "A coup next door puts the army in charge.", person: "Marta Ríos, union leader", title: "The Border War" },
};
/** The page's example words for a voice: {ask, act, fact, person, title}, each fitting its era. near: a neighbour's name. */
export function examplesFor(voice, near = "") {
  const set = EXAMPLES[voice?.tier] || EXAMPLES.new, n = String(near || "").trim() || (voice?.tier === "old" ? "the next kingdom" : "our neighbour");
  return Object.fromEntries(Object.entries(set).map(([k, t]) => [k, t.replace(/\{near\}/g, n)]));
}
