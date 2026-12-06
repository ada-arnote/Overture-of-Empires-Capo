// SPDX-License-Identifier: AGPL-3.0-or-later
// Actions in the player's own words, read by rule (rules version 8). No AI is asked: the words are matched against
// our own tables of keywords and synonyms, in this order, and the first that fits is acted on with a plain
// "Understood as ..." line, so the player always sees what the rules took from what they wrote.
//   1. The open event card: a choice whose words the action shares ("pay the dockers" is "Meet their pay"), or
//      "the first choice", "option 2". Two choices that fit equally are not guessed between: the player is asked.
//   2. An order the province cards give: war on a named country, an attack on a named province of an enemy, peace,
//      a treaty (trade, defence, alliance), a pact of non-aggression, the end of a treaty, a demand for a province.
//      The order is the same one the card would give, and the rules answer it the same way.
//   3. A policy at home, from a short table: taxes raised or cut, money for schools and hospitals, the army, the
//      police, public works, a cut in spending, a speech to the nation, an amnesty. Each moves two gauges a step (a
//      speech one) when the turn ends, through state.js as every gauge moves. One policy a turn; the same one
//      rests four turns.
//   4. Story rules 14: a build order ("build a fort in Lublin", "raise the army", "let the council choose what to
//      build"), read before the policies; "strengthen the army" and public works begin their project when one may.
// When nothing fits, the answer says so plainly and nothing is done.
// Rules version 9: a choice is read by its full words too ("Lend Brazil engineers and money for its port", not only
// "Lend them"), and one line may hold up to three orders, split at "and", "then" or a full stop where each part reads
// as an order alone ("cut taxes and propose a trade treaty to Chile"); each part is confirmed with its own line.
import { answerCard, cardOf, choicesOf, fillCard, textOf } from "./events.js";
import { atWar, attackPlan, treatiesOf, treatyOf, warsOf } from "./worldrules.js";
import { demand } from "./crisis.js";
import { treatyName } from "./relations.js";
import { seatsFor } from "./talk.js";
import { placeName, theName } from "./names.js";
import { quellPlan, termsFor } from "./home.js";
// story rules 14 (ruling 182 (1)): build orders in the player's words, and the two policies that now begin a project
import { PROJECTS, POLICY_PROJECT, buildWords, canBuild, chooseBuild, councilOrder, readBuild } from "./develop.js";
import { beginProject, buildCtx, mineOf } from "./state.js";
import { monthOf } from "./score.js";

// letters read without their accents, and curly quotes as straight ones: "Lodz" is Łódź, "can’t" is "can't"
const ACCENT = /[^\u0000-\u007f]/g, plain = (c) => ({ "ł": "l", "ø": "o", "ß": "ss", "æ": "ae", "œ": "oe", "’": "'", "‘": "'" })[c] || c.normalize("NFD")[0];
// a planned answer to unrest, as more.js keeps it (plan there): one of a kind at a time
const plan = (g, p) => { g.plans = [...(g.plans || []).filter((x) => !(x.kind === p.kind && x.sub === p.sub && x.target === p.target)), p]; };
export const POLICY = { rest: 4 };
// [id, what it is called, the words that ask for it, its effects, the receipt's words]
export const POLICIES = [
  ["raisetax", "raise taxes", /\b(rais\w*|increas\w*|higher|hik\w*|put up|double)\b.*\btax\w*|\btax\w* (rise|increase|hike)|\b(new|more|extra) tax\w*|\btax the (rich|wealthy|landowners|banks|companies)\b|\bwindfall tax\b/, { t: 1, s: -1 }, "taxes are raised"],
  ["cuttax", "cut taxes", /\b(cut\w*|lower\w*|reduc\w*|eas\w*|abolish\w*|lift\w*|scrap\w*|drop\w*|halv\w*)\b.*\btax\w*|\btax (cuts?|relief|breaks?|holiday)|\bless tax/, { t: -1, m: 1 }, "taxes are cut"],
  ["welfare", "spend on schools and hospitals", /\b(schools?|hospitals?|clinics?|welfare|pensions?|housing|health|healthcare|education|teachers|doctors|nurses|universit(y|ies)|medicine|benefits|social security|the poor|food aid|orphanages?)\b/, { t: -1, s: 1 }, "money goes to schools and hospitals"],
  ["army", "strengthen the army", /\b(strengthen\w*|build\w* up|expand\w*|train\w*|equip\w*|moderni[sz]\w*|recruit\w*|rearm\w*|arm|mobili[sz]\w*|enlarge|grow|double)\b.*\b(army|military|troops|forces|navy|air force|soldiers|reserves)\b|\b(more|new|buy|order) (tanks|guns|aircraft|planes|fighters|warships|artillery|weapons|arms)\b|\b(more|bigger|stronger|larger) (army|military|navy|air force)\b|\b(defen[cs]e|military) spending\b|\bwarships?\b|\bfortif\w*|\bconscript\w*|\brearm\w*/, { t: -1, m: 1 }, "money goes to the army"],
  ["police", "put more police on the streets", /\b(crack\w* down|crackdown|police|policing|curfew|martial law|law and order|gendarm\w*|security forces|restore order|keep order|patrols? the streets)\b/, { s: 1, m: -1 }, "the police are put on the streets"],
  ["works", "build roads, railways and bridges", /\b(roads?|railways?|rail|railroads?|bridges?|ports?|harbou?rs?|airports?|highways?|motorways?|infrastructure|public works|dams?|canals?|irrigation|power (plants?|stations?)|electricity|tunnels?)\b/, { t: -1, s: 1 }, "public works begin"],
  ["austerity", "cut spending", /\b(cut\w*|reduc\w*|trim\w*|slash\w*)\b.*\b(spending|budget|costs|expenses)\b|\bausterity\b|\bsave money\b|\bbalance the (budget|books)\b|\btighten (our|the) belts?\b|\bspending cuts\b|\bcut costs\b|\bless spending\b/, { t: 1, m: -1 }, "spending is cut"],
  ["speech", "speak to the nation", /\b(speech|address the (nation|country|people|public)|speak to the (nation|country|people|public)|talk to the (nation|country|people)|broadcast|rally|propaganda|radio address|press conference|state of the nation)\b/, { m: 1 }, "the government speaks to the nation"],
  ["amnesty", "grant an amnesty", /\b(amnesty|pardon\w*|clemency|release (the )?(political )?(prisoners|dissidents|protesters|strikers)|free (the )?(political )?(prisoners|dissidents)|empty the (jails|prisons))\b/, { s: 1, m: -1 }, "an amnesty is granted"],
];
const POL = new Map(POLICIES.map((p) => [p[0], p]));

// words that mean the same to the rules, the first standing for the rest
const SYN = [
  ["pay", "rescue", "bailout", "fund", "finance", "compensate", "money", "subsidise", "subsidize", "meet", "allowance", "bail", "reimburse", "bankroll", "underwrite", "spend", "cash", "funds", "funding", "payment", "wages", "salary", "salaries"],
  ["close", "shut", "seal", "block", "ban", "lock", "barricade", "cordon", "quarantine", "halt", "closure"],
  ["open", "reopen", "welcome", "admit", "unlock", "opening"],
  ["refuse", "reject", "decline", "deny", "rebuff", "no", "forbid", "veto", "oppose", "spurn", "refusal", "never"],
  ["accept", "agree", "grant", "allow", "approve", "yes", "bless", "take", "consent", "permit", "endorse", "sanction", "authorise", "authorize", "okay", "ok", "sign", "ratify", "embrace"],
  ["ignore", "nothing", "wait", "leave", "alone", "overlook", "away", "lie", "disregard", "postpone", "delay", "defer", "later", "shelve", "idle"],
  ["arrest", "jail", "imprison", "detain", "seize", "purge", "round", "apprehend", "prosecute", "convict", "crackdown", "lock-up"],
  ["hang", "execute", "shoot", "example", "gallows", "hanged", "hanging"],
  ["pardon", "forgive", "amnesty", "spare", "clemency", "mercy", "lenient", "leniency", "release"],
  ["dismiss", "sack", "fire", "remove", "replace", "oust", "depose", "unseat", "discharge", "relieve", "demote"],
  ["army", "troops", "soldiers", "military", "general", "forces", "regiment", "regiments", "garrison", "militia", "battalion", "brigade", "infantry", "marines"],
  ["support", "back", "stand", "side", "defend", "champion", "favour", "favor", "sponsor", "uphold", "protect"],
  ["help", "aid", "assist", "relief"],
  ["fall", "collapse", "fail", "fold", "sink", "bankrupt", "crash", "goesunder"],
  ["tax", "taxes", "levy", "duty", "duties", "tariff", "tariffs", "toll", "tolls", "excise"],
  ["sell", "export", "auction", "sale", "privatise", "privatize", "exports"],
  ["buy", "import", "purchase", "acquire", "procure", "imports"],
  ["talk", "negotiate", "talks", "hear", "listen", "receive", "delegation", "envoy", "discuss", "dialogue", "parley", "consult", "mediate", "negotiation", "negotiations", "envoys", "audience"],
  ["build", "construct", "erect", "rebuild", "develop", "setup"],
  ["inquiry", "investigate", "inquire", "probe", "question", "audit", "investigation", "inquest", "commission", "review", "examine", "study", "hearing", "lookinto"],
  ["hush", "cover", "bury", "quiet", "quietly", "secret", "suppress", "conceal", "hide", "whitewash", "silence", "censor", "gag", "downplay", "coverup"],
  ["apology", "apologise", "apologize", "sorry", "amends", "atone"],
  ["parade", "show", "display", "celebrate", "ceremony", "festival", "festivities", "fanfare", "pomp", "spectacle", "celebration"],
  ["laugh", "joke", "mock", "ridicule", "humour", "humor", "satire", "shrug", "lightly"],
  ["share", "joint", "jointly", "together", "split", "divide", "partnership", "cooperate", "co-operate", "common"],
  ["claim", "demand", "insist", "assert"],
  ["exchange", "trade", "swap", "barter"],
  ["keep", "retain", "maintain", "preserve", "hold", "unchanged", "same", "continue", "carryon"],
  ["send", "dispatch", "deploy", "post", "deliver", "ship"],
  ["give", "donate", "hand", "handover", "gift", "present"],
  ["offer", "propose", "proposal", "suggest", "extend"],
  ["redraw", "redistrict", "reapportion", "rezone"],
  ["ration", "rationing", "limit", "restrict", "cap"],
  ["warn", "warning", "caution", "threaten"],
  ["lend", "loan", "credit", "lending"],
  ["feed", "food", "meals", "soup", "kitchens"],
  ["doctors", "doctor", "physicians", "medics", "nurses", "medical"],
  ["exile", "banish", "deport", "expel", "expulsion", "kickout"],
  ["vote", "ballot", "referendum", "plebiscite", "poll", "election"],
  ["promise", "pledge", "vow", "assure", "guarantee"],
  ["watch", "monitor", "observe", "surveil", "shadow", "tail"],
  ["ask", "request", "appeal", "beg", "plead"],
  ["stop", "halt", "end", "cease", "suspend", "cancel", "calloff"],
  ["honour", "honor", "medal", "decorate", "reward", "award"],
  ["fight", "resist", "battle", "combat", "confront"],
  ["grain", "wheat", "corn", "flour", "granary", "granaries"],
];
// phrases that mean one word to the rules, read before the words are split (the same for the card's words and yours)
const PHRASES = [[/\b(cannot|can't|can not|won't|will not|don't|do not|shall not|must not|refuse to)\b/g, " refuse "], [/\bas (it|they) (is|are|stands?)\b/g, " keep "], [/\block(ed)? (them |him |her )?up\b/g, " arrest "], [/\bturn(ed)? (it |them )?down\b/g, " refuse "], [/\bshrug(ged)? (it )?off\b/g, " shrug "],
  [/\bcover(ed)?[- ]up\b/g, " coverup "], [/\blook into\b/g, " lookinto "], [/\bhand(ed)? (it |them )?over\b/g, " handover "], [/\bcrack(ed)? down\b/g, " crackdown "], [/\bset up\b/g, " setup "],
  [/\bcarry on\b/g, " carryon "], [/\blet (them |it )?in\b/g, " admit "], [/\bkick(ed)? (them |him |her )?out\b/g, " kickout "], [/\bcall(ed)? (it |them )?off\b/g, " calloff "], [/\bsay no\b/g, " refuse "], [/\bsay yes\b/g, " accept "],
  [/\bdo nothing\b|\bstay out of it\b|\bsit (it |this )?out\b|\blet (it|this|that) (go|pass|slide|be|ride)\b|\bwait and see\b/g, " ignore "], [/\bpay (for|out)\b/g, " pay "], [/\bgo(es)? (under|bust|broke)\b/g, " goesunder "], [/\bgive (them |the \w+ )?(a )?(pay )?(raise|rise)\b|\b(pay|wage) (raise|rise)\b|\braise (their|the) (pay|wages?)\b/g, " pay "]];
const CANON = new Map(SYN.flatMap((list) => list.map((w) => [w, list[0]])));
const STOP = new Set("the a an to of and or with our we us them their they it its in on for by from as at be is are let i you your my this that all do some any more most so then but not into out up over him her his hers he she should would must could will shall just please".split(" "));
const stem = (w) => (w.length > 5 ? w.replace(/(ings?|ed|es|s)$/, "") : w.length > 3 ? w.replace(/s$/, "") : w);
const words = (t) => PHRASES.reduce((x, [re, w]) => x.replace(re, w), String(t).toLowerCase().replace(ACCENT, plain)).replace(/[^a-z' ]+/g, " ").split(/\s+/).map((w) => w.replace(/'s?$/, "")).filter((w) => w && !STOP.has(w)); // "the dockers' pay" and "Brazil's port" read as dockers and Brazil
const keys = (t) => new Set(words(t).map((w) => CANON.get(w) || CANON.get(stem(w)) || stem(w)));
const ORD = [/\b(first|1st|one)\b/, /\b(second|2nd|two)\b/, /\b(third|3rd|three)\b/, /\b(fourth|4th|four)\b/];

/** The open card's choice the words ask for: {k, label} or {tie: [labels]} or null. */
function cardMatch(g, geo, text) {
  const ev = g.event, c = ev && cardOf(ev.id);
  if (!c || g.mode === "citizen") return null;
  const list = choicesOf(g, geo, ev), low = text.toLowerCase().replace(ACCENT, plain);
  const num = low.match(/\b(?:choice|option|answer|choose|pick)\s*(?:number\s*)?(\d)\b/);
  const opt = /\b(choice|option|answer)\b/.test(low), letter = low.match(/\b(?:choice|option|answer)\s+([a-d])\b/), ord = opt ? (letter ? "abcd".indexOf(letter[1]) : /\b(last|final)\b/.test(low) ? list.length - 1 : ORD.findIndex((re, i) => i < 4 && re.test(low.replace(/\b(a|an)\b(?! *$)/g, " ")))) : -1, at = num ? Number(num[1]) - 1 : ord;
  if (at >= 0 && list[at]) return { k: list[at].k, label: list[at].label, full: list[at].full };
  // names alone do not answer a card ("offer Brazil an alliance" is not "buy grain from Brazil"): they only add to words that match
  const names = new Set(["foe", "rival", "ally", "me"].flatMap((s) => (ev.x[s] ? [...keys(geo.name(ev.x[s]))] : [])).concat(["prov", "border", "home"].flatMap((s) => (ev.x[s] && geo.place(ev.x[s]) ? [...keys(geo.place(ev.x[s]).name)] : [])))), want = keys(text);
  for (const s of ["person", "person2"]) {
    const seat = ev.x[s], label = seat && seatsFor(g).find(([k]) => k === seat)?.[1], who = ev.x.names?.[s] || g.council?.seats?.[seat]?.name;
    if (label && who && said(low, String(label).toLowerCase().replace(ACCENT, plain))) for (const w of keys(who)) want.add(w);
  }
  // a choice's own words: its label, and the words of its full form that no other choice of the card shares
  const lk = list.map((x) => keys(x.label)), fk = list.map((x) => keys(x.full || "")), mine = (i) => new Set([...lk[i], ...[...fk[i]].filter((w) => !list.some((_, j) => j !== i && (lk[j].has(w) || fk[j].has(w))))]);
  const scored = list.map((x, i) => {
    const own = [...mine(i)], hit = own.filter((w) => want.has(w) && !names.has(w)).length;
    return { x, n: hit ? hit + own.filter((w) => want.has(w) && names.has(w)).length : 0 };
  }).sort((a, b) => b.n - a.n);
  if ((!scored[0] || scored[0].n < 1) && want.has("ignore") && want.size <= 3) { const idle = list.find((x) => x.idle); if (idle) return { k: idle.k, label: idle.label, full: idle.full, strong: true }; }
  // words that say not to do what a choice says ("we cannot pay them more") never pick that choice: the refusal, or ask
  if (scored[0]?.n >= 1 && /\b(not|cannot|can't|won't|don't|never|no longer)\b/.test(low) && !keys(scored[0].x.label).has("refuse") && !/\bnot\b/i.test(scored[0].x.label)) {
    const no = list.find((x) => keys(x.label).has("refuse")), rest = scored.filter((x) => x.n === 0).map((x) => x.x.full || x.x.label);
    if (no) return { k: no.k, label: no.label, full: no.full, strong: true };
    if (rest.length) return { tie: rest, strong: true };
  }
  if (!scored[0] || scored[0].n < 1) return yesOrNo(g, geo, c, ev, list, want, names);
  const strong = scored[0].n > 1;
  if (scored[1] && scored[1].n === scored[0].n) return { tie: scored.filter((s) => s.n === scored[0].n).map((s) => s.x.full || s.x.label), strong };
  return { k: scored[0].x.k, label: scored[0].x.label, full: scored[0].x.full, strong };
}

// other names a player may type for a country the map names one way: short forms, old names and the adjective
// ("the Dutch", "German troops"). Each points at the map's name; it counts only when that country is on the map.
const ALIAS = {
  "united states of america": ["united states", "usa", "america", "american", "americans", "the states"], "united kingdom": ["uk", "britain", "great britain", "england", "british"],
  netherlands: ["holland", "dutch"], "czech republic": ["czechia", "czech", "czechs"], "ivory coast": ["cote d'ivoire", "côte d'ivoire"], "democratic republic of the congo": ["drc", "congo-kinshasa"],
  "republic of the congo": ["congo-brazzaville"], "republic of serbia": ["serbia", "serbian", "serbs"], "united republic of tanzania": ["tanzania"], myanmar: ["burma", "burmese"], turkey: ["türkiye", "turkiye", "turkish", "turks"],
  swaziland: ["eswatini"], macedonia: ["north macedonia"], "east timor": ["timor-leste"], "s. sudan": ["south sudan"], germany: ["german", "germans"], france: ["french"], russia: ["russian", "russians"],
  china: ["chinese"], belgium: ["belgian", "belgians"], poland: ["polish", "poles"], italy: ["italian", "italians"], spain: ["spanish"], ukraine: ["ukrainian", "ukrainians"], venezuela: ["venezuelan"],
  brazil: ["brazilian", "brazilians"], argentina: ["argentine", "argentinian", "argentines"], chile: ["chilean", "chileans"], peru: ["peruvian", "peruvians"], bolivia: ["bolivian", "bolivians"],
  colombia: ["colombian"], mexico: ["mexican", "mexicans"], canada: ["canadian", "canadians"], japan: ["japanese"], india: ["indian"], pakistan: ["pakistani"], iran: ["iranian", "persia"], iraq: ["iraqi"],
  egypt: ["egyptian", "egyptians"], "saudi arabia": ["saudi", "saudis"], israel: ["israeli"], syria: ["syrian"], ethiopia: ["ethiopian"], eritrea: ["eritrean"], nigeria: ["nigerian"], kenya: ["kenyan"],
  sweden: ["swedish", "swedes"], norway: ["norwegian"], finland: ["finnish", "finns"], denmark: ["danish", "danes"], austria: ["austrian"], switzerland: ["swiss"], greece: ["greek", "greeks"],
  portugal: ["portuguese"], hungary: ["hungarian"], romania: ["romanian"], croatia: ["croatian"], australia: ["australian"], vietnam: ["vietnamese"], thailand: ["thai"], indonesia: ["indonesian"],
  slovakia: ["slovak", "slovaks"], lithuania: ["lithuanian", "lithuanians"], latvia: ["latvian", "latvians"], estonia: ["estonian", "estonians"], belarus: ["belarusian", "belarusians"],
  georgia: ["georgian", "georgians"], armenia: ["armenian", "armenians"], azerbaijan: ["azerbaijani", "azeris"], kazakhstan: ["kazakh", "kazakhs"], bulgaria: ["bulgarian", "bulgarians"], slovenia: ["slovene", "slovenian"],
  ireland: ["irish"], iceland: ["icelandic"], "south korea": ["south korean"], "north korea": ["north korean"], afghanistan: ["afghan", "afghans"], bangladesh: ["bangladeshi"], philippines: ["filipino", "filipinos"],
  ecuador: ["ecuadorian"], paraguay: ["paraguayan"], uruguay: ["uruguayan"], cuba: ["cuban"], morocco: ["moroccan"], algeria: ["algerian"], libya: ["libyan"], sudan: ["sudanese"],
};
// yes or no to the card itself: words about the card (its country or province named, or two of its own words) that
// say yes ("send engineers to help them") or no, when no choice's own words fit. Yes is the one choice that is
// neither a refusal nor the waiting one; no is the refusal, or the waiting one. Anything less clear is not guessed.
const YESWORDS = ["accept", "help", "give", "pay", "support", "send", "build", "lend", "offer", "talk", "promise"];
function yesOrNo(g, geo, c, ev, list, want, names) {
  const about = [...keys(fillCard(`${c.title} ${textOf(c, ev)}`, ev.x, geo, g))].filter((w) => want.has(w) && w.length > 3), named = [...want].some((w) => names.has(w));
  if (!named && about.length < 2) return null;
  const kind = (x) => { const k = keys(x.label); return k.has("refuse") ? "no" : k.has("ignore") || x.idle ? "wait" : "yes"; };
  if (want.has("refuse")) { const no = list.find((x) => kind(x) === "no") || list.find((x) => x.idle); return no ? { k: no.k, label: no.label, full: no.full, strong: false, about: true } : null; }
  if (!YESWORDS.some((w) => want.has(w))) return null;
  const yes = list.filter((x) => kind(x) === "yes");
  return yes.length === 1 ? { k: yes[0].k, label: yes[0].label, full: yes[0].full, strong: false, about: true } : null;
}

/** Every country on the map with land, and every province, by name: [[lower-case name, code or id]]. */
function namesOf(geo) {
  const ids = geo.all || [], owners = [...new Set(ids.map((id) => geo.owner(id)).filter(Boolean))], named = owners.map((c) => [String(geo.name(c)).toLowerCase().replace(ACCENT, plain), c]);
  const also = named.flatMap(([n, c]) => (ALIAS[n] || []).map((a) => [a, c]));
  return {
    countries: [...named, ...also].filter(([n]) => n.length > 2).sort((a, b) => b[0].length - a[0].length),
    // a province by its map name or by the name prose gives it ("Pomeranian" or "Pomerania")
    places: ids.flatMap((id) => { const n = String(geo.place(id)?.name || ""), p = placeName(n).replace(/^the | region$/g, ""); return [n, ...(p !== n ? [p] : [])].map((x) => [x.toLowerCase().replace(ACCENT, plain), id]); }).filter(([n]) => n.length > 2).sort((a, b) => b[0].length - a[0].length),
  };
}
const said = (t, n) => new RegExp(`(^|[^a-z])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`).test(t);

/** The card order the words ask for: {order} or {demand: id} or {why} when the words name an order the rules refuse, or null. */
function orderMatch(g, geo, text) {
  if (g.mode === "citizen") return null;
  const me = g.player, low = text.toLowerCase().replace(ACCENT, plain), { countries, places } = namesOf(geo);
  const country = countries.find(([n, c]) => c !== me && said(low, n))?.[1], place = places.find(([n]) => said(low, n))?.[1];
  const foes = warsOf(g, me), name = (c) => theName(geo.name(c));
  if (/\b(peace|truce|cease-?fire|armistice|end the war|stop the war|stop the fighting|end the fighting|terms|sue for peace|lay down (our )?arms)\b/.test(low) && !/\bnon-?aggression\b/.test(low)) {
    const c = country || (foes.length === 1 ? foes[0] : "");
    if (!c) return { why: foes.length ? "name the country to make peace with" : "you are at war with no one" };
    if (!atWar(g, me, c)) return { why: `you are not at war with ${name(c)}` };
    // beta-3 review (Capo 1): with their offer open, words for peace are a white peace of the player's own, answered by its
    // sum; taking the offer is its own answer ("accept the offer", or Accept under Actions)
    if ((g.offers || []).some((o) => o.from === c && o.kind === "peace")) return { order: { text: `Propose a white peace to ${name(c)} (${c}).`, verb: "PEACE", target: c, detail: "white" }, note: `a white peace of your own, answered by its sum in place of ${name(c)}'s offer; to take the offer, accept it under Actions` };
    return { order: { text: `Propose peace to ${name(c)} (${c}).`, verb: "PEACE", target: c, detail: "" } };
  }
  if (/\b(non-?aggression|pact|promise not to (attack|fight)|never to (attack|fight))\b/.test(low) && !/\b(trade|defen[cs]\w*|security|military|mutual)\b/.test(low)) {
    if (!country) return { why: "name the country to offer a pact of non-aggression to" };
    return { order: { text: `Propose a pact of non-aggression to ${name(country)} (${country}).`, verb: "PACT", target: country, detail: "" } };
  }
  if (/\b(end|break|cancel|tear up|leave|withdraw from|scrap|abandon|renounce|pull out of|exit|annul|quit)\b.*\b(treaty|alliance|agreement|pact)\b/.test(low)) {
    if (!country || !treatyOf(g, me, country)) return { why: country ? `there is no treaty with ${name(country)} to end` : "name the country whose treaty you would end" };
    return { order: { text: `End our ${treatyOf(g, me, country).kind} treaty with ${name(country)}.`, verb: "BREAK", target: country, detail: "" } };
  }
  const kind = /\b(alliance|ally|allies|allied|join forces)\b/.test(low) ? "alliance" : /\b(defen[cs]e|defensive|mutual protection|protect each other|security (pact|treaty))\b/.test(low) ? "defence" : /\btrade\b.*\b(treaty|deal|pact|agreement|talks|ties|relations)\b|\b(free trade|commerce|commercial (treaty|deal|agreement)|trading partners?|treaty|agreement)\b/.test(low) ? "trade" : "";
  if (kind && !/\b(war|attack|invade)\b/.test(low)) {
    if (!country) return { why: `name the country to propose ${treatyName(kind)} to` };
    if (treatyOf(g, me, country)?.kind === kind) return { why: `you already have ${treatyName(kind)} with ${name(country)}` };
    return { order: { text: `Propose ${treatyName(kind)} to ${name(country)} (${country}).`, verb: "TREATY", target: country, detail: kind } };
  }
  if (/\b(demand|claim|lay claim|cede|insist on|ask for)\b/.test(low) && place && geo.owner(place) !== me) return { demand: place };
  if (/\b(attack|invade|march on|march into|take|seize|capture|storm|assault|conquer|occupy|retake|besiege|liberate|push into|strike at)\b/.test(low) && place && geo.owner(place) !== me) {
    const c = geo.owner(place);
    if (!atWar(g, me, c)) return { order: { text: `Declare war on ${name(c)}.`, verb: "WAR", target: c, detail: "" }, note: `you are not at war with ${name(c)}, so first: war` };
    const p = attackPlan(g, geo, me, place, {});
    if (!p.ok) return { why: p.why || `${geo.place(place).name} cannot be attacked from where your army stands` };
    return { order: { text: `Attack ${geo.place(place).name} (${place}), steady.`, verb: "ATTACK", target: place, seat: "", approach: "steady" } };
  }
  if (/\b(war|attack|invade|declare war|go to war|march on|mobili[sz]e against|conquer|bomb|strike|hostilities)\b/.test(low) && country) {
    if (atWar(g, me, country)) return { why: `you are already at war with ${name(country)}; name a province of theirs to attack` };
    if (treatiesOf(g, me).some((t) => t.with === country)) return { why: `you are bound to ${name(country)} by treaty: end it first` };
    return { order: { text: `Declare war on ${name(country)}.`, verb: "WAR", target: country, detail: "" } };
  }
  return null;
}

// ---- answers to what presses on you: a demand for a province, a demand for tribute, a border incident, a call to
// arms, an offer. The words must name the matter (its country, its province, or what it is) and say yes or no.
const YES = /\b(yield|give (it|them|in|way|up)|hand (it |them )?over|cede|concede|surrender|comply|accept\w*|agree\w*|pay\w*|yes|sign|take (it|the offer)|let (them|it) have)\b/;
const NO = /\b(refus\w*|reject\w*|declin\w*|no|never|deny|rebuff\w*|turn (it|them) down|stand firm|hold firm|won'?t|will not|not (give|yield|pay|hand)|keep (it|saba|our land)|defy)\b/;
const PROTEST = /\b(protest\w*|complain\w*|condemn\w*|object|apolog\w*|summon the ambassador|demand an apology|lodge)\b/;
const PASS = /\b(let it (pass|go|slide)|overlook|ignore|say nothing|do nothing|let them go|play it down|leave it)\b/;
const JOIN = /\b(join\w*|honou?r\w*|stand by|keep (our|my) word|answer the call|fight (beside|with|alongside)|go to war|send (troops|the army))\b/;
const OUT = /\b(stay out|keep out|stay neutral|neutral\w*|declin\w*|refus\w*|not (join|fight)|sit (it|this) out)\b/;

/** An answer to what presses on the player, or null: {what, v, said} (v: the answer kept, or "" for the default one). */
function pressMatch(g, geo, low) {
  if (g.mode === "citizen") return null;
  const me = g.player, all = namesOf(geo).countries, named = (c) => c && all.some(([n, x]) => x === c && said(low, n)), place = (id) => String(geo.place(id)?.name || "").toLowerCase().replace(ACCENT, plain);
  const k = g.crisis;
  if (k && k.b === me && (named(k.a) || said(low, place(k.id)) || /\b(demand|claim|province)\b/.test(low))) {
    const v = YES.test(low) && !NO.test(low) ? "yield" : NO.test(low) ? "" : null;
    if (v !== null) return { what: "crisis", v, said: `Understood as your answer to the demand of ${theName(geo.name(k.a))} for ${geo.place(k.id).name}: ${v ? "yield it" : "refuse"}.` };
  }
  const u = g.unrest?.[me], who = String(u?.who || "").toLowerCase().replace(ACCENT, plain), at = u && (geo.place(u.id)?.name || "the province");
  if (u && (/\b(unrest|rising|rebels?|protest\w*|crowds?|agitators?|mob|riot\w*|uprising|followers)\b/.test(low) || said(low, place(u.id)) || who.split(" ").filter((w) => w.length > 4).some((w) => said(low, w)))) {
    const v = /\b(terms|concession\w*|demands|negotiat\w*|talk\w*|listen\w*|compromise|meet them|give them what)\b/.test(low) ? "terms" : /\b(crush\w*|move against|crack\w* down|crackdown|disperse|suppress\w*|arrest\w*|quell\w*|put (it |them )?down|break (it|them) up|send (in )?the (police|army|troops))\b/.test(low) ? "quell" : null;
    if (v === "terms" && termsFor(g)) return { what: "none", said: `Understood as meeting the terms of the unrest, but the rules cannot: ${termsFor(g)}.` };
    if (v) return { what: v, said: v === "terms" ? `Understood as your answer to the unrest in ${at}: meet their terms (a step of treasury for a step of stability).` : `Understood as your answer to the unrest in ${at}: move against them, led by ${quellPlan(g, geo).lead}.` };
  }
  const d = g.due;
  if (d && (named(d.from) || /\btribute\b/.test(low))) {
    const v = /\bpay\w*\b/.test(low) && !NO.test(low) ? "pay" : NO.test(low) ? "" : null;
    if (v !== null) return { what: "due", v, said: `Understood as your answer to the demand of ${theName(geo.name(d.from))} for tribute: ${v ? "pay" : "refuse"}.` };
  }
  const i = g.incident;
  if (i && (named(i.from) || said(low, place(i.id)) || /\b(incident|patrols?|shots|shooting|border)\b/.test(low))) {
    const v = PROTEST.test(low) ? "protest" : PASS.test(low) ? "" : null;
    if (v !== null) return { what: "incident", v, said: `Understood as your answer to the border incident: ${v ? "protest" : "let it pass"}.` };
  }
  const c = g.call;
  if (c && (named(c.from) || named(c.on) || /\b(call|treaty|allies|ally|partner)\b/.test(low))) {
    const v = OUT.test(low) ? "" : JOIN.test(low) ? "join" : null;
    if (v !== null) return { what: "call", v, said: `Understood as your answer to the call of ${theName(geo.name(c.from))}: ${v ? `join it, and declare war on ${theName(geo.name(c.on))}` : "stay out"}.` };
  }
  for (const o of g.offers || []) {
    if (!named(o.from)) continue;
    const v = NO.test(low) ? "" : YES.test(low) ? "accept" : null, what = o.kind === "peace" ? "peace" : o.kind === "pact" ? "a pact of non-aggression" : treatyName(o.kind);
    if (v !== null) return { what: "offer", v, o, label: what, said: `Understood as your answer to the offer of ${what} from ${theName(geo.name(o.from))}: ${v ? "accept it" : "decline it"}.` };
  }
  return null;
}

/** The policy the words ask for: its row, or null. */
const policyMatch = (text) => POLICIES.find(([, , re]) => re.test(text.toLowerCase().replace(ACCENT, plain))) || null;

/**
 * What the rules make of an action in the player's own words, before anything is done:
 * {kind: "card" | "order" | "demand" | "policy" | "none", said, ...}. said is the plain line the player sees.
 */
export function readTyped(g, geo, text) {
  const t = String(text || "").trim().slice(0, 600);
  if (!t) return { kind: "none", said: "Nothing was written." };
  if (g.mode === "citizen") return { kind: "none", said: "As a citizen you do not command the country: with no AI, actions in your own words are not read." };
  // a question, or words for the council, is not an order: say where it goes instead of acting on it
  if (/\b(ask|consult|tell)\b.{0,20}\b(council|advis[eo]rs?|ministers?|cabinet)\b/i.test(t) || (/\?\s*$/.test(t) && !/^\s*(?:will|can|could) (?:you|we)\b/i.test(t) && !/\b(choice|option)\b/i.test(t)))
    return { kind: "none", said: "That reads as a question, so nothing is done: ask it of your council under Advisors, or write what you do as an order." };
  const press = pressMatch(g, geo, t.toLowerCase().replace(ACCENT, plain));
  if (press?.what === "none") return { kind: "none", said: press.said };
  if (press) return { kind: "press", ...press };
  const card0 = cardMatch(g, geo, t), early = card0 && !card0.strong && !/\b(choice|option|answer|card)\b/i.test(t) ? orderMatch(g, geo, t) : null, card = early || (card0 && !card0.strong && !card0.about && !/\b(choice|option|answer|card)\b/i.test(t) && policyMatch(t)) ? null : card0, ev = g.event, title = ev && cardOf(ev.id) ? fillCard(cardOf(ev.id).title, ev.x, geo, g) : "";
  if (card?.tie) return { kind: "none", said: `That could answer the card "${title}" as ${card.tie.map((l) => `"${l}"`).join(" or ")}. Choose one on the card, or write it more plainly.` };
  if (card) return { kind: "card", k: card.k, label: card.label, said: `Understood as your answer to "${title}": ${card.full || card.label}.` };
  const o = early || orderMatch(g, geo, t);
  if (o?.why) return { kind: "none", said: `Understood as an order, but the rules cannot give it: ${o.why}.` };
  if (o?.demand) return { kind: "demand", id: o.demand, said: `Understood as a demand: ${placeName(geo.place(o.demand).name)}, of ${geo.name(geo.owner(o.demand))}.` };
  if (o?.order) return { kind: "order", order: { ...o.order, text: o.order.text }, said: `Understood as the order: ${o.order.text}${o.note ? ` (${o.note})` : ""}` };
  const b = buildMatch(g, geo, t);
  if (b) return b;
  const p = policyMatch(t);
  if (p) {
    const last = g.policies?.[p[0]];
    if (Number.isInteger(last) && g.turn - last < POLICY.rest) return { kind: "none", said: `Understood as a policy (${p[1]}), but it was set ${g.turn - last === 0 ? "this turn" : `${g.turn - last} turn${g.turn - last > 1 ? "s" : ""} ago`}: the same policy rests ${POLICY.rest} turns.` };
    if (g.policy && g.policy.id !== p[0]) return { kind: "none", said: `Understood as a policy (${p[1]}), but one is already set this turn (${POL.get(g.policy.id)[1]}). Remove it first.` };
    const pr = policyProject(g, geo, p[0]);
    if (pr) return { kind: "policy", id: p[0], project: pr, said: `Understood as a policy: ${p[1]}. When the turn ends it begins ${buildWords(pr.kind, pr.id ? placeName(geo.place(pr.id).name) : "")} (${PROJECTS[pr.kind].coin} coin, ${PROJECTS[pr.kind].months} months)${fxBut(p[3]) ? `, and ${words2(fxBut(p[3]))}` : ""}.` };
    return { kind: "policy", id: p[0], said: `Understood as a policy: ${p[1]}. When the turn ends: ${words2(p[3])}.` };
  }
  return { kind: "none", said: "Nothing in the rules matches that, so nothing is done. With no AI, the rules read answers to the open card, orders the province cards give (war, attack, peace, treaties, pacts, demands) and a few policies at home (taxes, schools and hospitals, the army, the police, public works, spending, a speech, an amnesty), and building (works or a fort in a named province, raising the army, a fleet, or \"let the council choose what to build\")." };
}
// story rules 14: a policy that begins a project pays in coin, so its own treasury step is dropped
const fxBut = (fx) => { const out = Object.fromEntries(Object.entries(fx).filter(([k]) => k !== "t")); return Object.keys(out).length ? out : null; };
/** The project a policy begins ("strengthen the army", "public works"), when one may begin: {kind, id?} or null. */
function policyProject(g, geo, id) {
  const kind = POLICY_PROJECT[id];
  return kind ? chooseBuild([kind], buildCtx(g, geo, g.player), mineOf(g, geo, g.player), g.dev || {}) : null;
}
const COUNCIL_BUILD = /\b(let|have|ask)\b.{0,20}\b(council|advis[eo]rs?|ministers?)\b.{0,20}\b(choose|decide|pick)\b|\b(council|advis[eo]rs?)\b.{0,12}\b(choose|decide|pick)\b.{0,30}\bbuild\b/;
/**
 * A build order in the player's words (story rules 14): "build a fort in Lublin", "raise the army", "let the council
 * choose what to build". Read before the policies, whose army words include "fortify". {kind: "build" | "none", ...} or null.
 */
function buildMatch(g, geo, t) {
  const me = g.player, low = t.toLowerCase().replace(ACCENT, plain), ctx = buildCtx(g, geo, me), mine = mineOf(g, geo, me);
  const find = (name) => { const id = geo.find?.(name.trim()); return id && geo.owner(id) === me ? { id, name: placeName(geo.place(id).name) } : null; };
  let b = null;
  if (COUNCIL_BUILD.test(low) && /\bbuild/.test(low)) {
    const c = chooseBuild(councilOrder(warsOf(g, me).length > 0), ctx, mine, g.dev || {});
    if (!c) return { kind: "none", said: "Understood as: let the council choose what to build, but nothing can begin now (no coin, no room, or every project already under way)." };
    b = { kind: c.kind, ...(c.id ? { id: c.id } : {}), said: `Understood as: let the council choose what to build; it chooses ${buildWords(c.kind, c.id ? placeName(geo.place(c.id).name) : "")}` };
  } else b = readBuild(t, find);
  if (!b) return null;
  const local = b.kind === "works" || b.kind === "fort", ok = canBuild(b.kind, { ...ctx, ...(local ? { id: b.id } : {}) }, local ? { works: g.dev?.[b.id]?.works || 0, forts: g.dev?.[b.id]?.forts || 0 } : null);
  if (!ok.ok) return { kind: "none", said: `${b.said}, but it cannot begin: ${ok.why}.` };
  const p = PROJECTS[b.kind];
  return { kind: "build", build: { kind: b.kind, ...(b.id ? { id: b.id } : {}) }, said: `${b.said}. It begins when the turn ends: ${p.coin} coin, ${p.months} months.` };
}
const GAUGE = { s: "stability", t: "treasury", m: "mandate" };
const words2 = (fx) => Object.entries(fx).map(([k, v]) => `${GAUGE[k]} ${v > 0 ? "+1" : "-1"}`).join(", ");

/**
 * Read the words and act on them: a card answered, an order given (into the turn's orders and actions, as a card
 * gives it), a demand made, a policy set. Returns what readTyped returned, with said changed when the rules refuse.
 */
export function takeTyped(g, geo, text) {
  const parts = partsOf(g, geo, String(text || "").trim().slice(0, 600));
  if (parts.length < 2) return takeOne(g, geo, text);
  // several orders in one line: each is read and acted on in turn, and each says what it was understood as
  const done = [], out = [];
  for (const p of parts.slice(0, TYPED.most)) {
    const r = takeOne(g, geo, p.text);
    if (r.kind === "card" && done.some((d) => d.kind === "card")) { out.push(`"${p.text}": the card has one answer, and the first one given stands.`); continue; }
    done.push(r); out.push(r.said);
  }
  if (parts.length > TYPED.most) out.push(`At most ${TYPED.most} orders are read from one line, so the rest was left: "${parts.slice(TYPED.most).map((p) => p.text).join(" ")}".`);
  const kinds = new Set(done.map((r) => r.kind).filter((k) => k !== "none"));
  return { kind: kinds.size ? "many" : "none", parts: done, said: out.join(" ") };
}

export const TYPED = { most: 3 };
// where a line may be cut into orders: a full stop or semicolon, "and then", "then", "also", or a plain "and"
const CUTS = /\s*(?:[.;!]+\s+|,?\s+and then\s+|,?\s+then\s+|,?\s+also\s+|,?\s+and\s+)/i;
/**
 * The orders a line holds, read as the rules would read each one alone: [{text, r}]. A part that reads as nothing
 * by itself ("Bolivia" in "make peace with Peru and Bolivia"), or that reads the same as the part before it
 * ("schools" and "hospitals"), is joined back to it, so "and" splits only where both sides are orders.
 */
function partsOf(g, geo, text) {
  const bits = [], re = new RegExp(CUTS.source, "gi");
  let at = 0, m;
  while ((m = re.exec(text))) { if (m.index > at) bits.push(text.slice(at, m.index)); at = m.index + m[0].length; }
  bits.push(text.slice(at));
  const clean = bits.map((b) => b.trim().replace(/[.;!]+$/, "")).filter((b) => /[a-z]/i.test(b));
  if (clean.length < 2) return [{ text }];
  const same = (a, b) => a.kind === b.kind && (a.k ?? a.id ?? a.what ?? a.order?.text) === (b.k ?? b.id ?? b.what ?? b.order?.text);
  const out = [];
  for (const b of clean) {
    const r = readTyped(g, geo, b), last = out[out.length - 1];
    if (last && (r.kind === "none" || same(r, last.r) || (r.kind === "card" && last.r.kind === "card"))) { last.text = `${last.text} and ${b}`; last.r = readTyped(g, geo, last.text); if (last.r.kind === "none") last.r = r.kind === "none" ? last.r : r; continue; }
    out.push({ text: b, r });
  }
  // a first part that read as nothing joins the next ("Tell Brazil, and lend them the money")
  if (out.length > 1 && out[0].r.kind === "none") { out[1].text = `${out[0].text} and ${out[1].text}`; out.shift(); }
  return out.length > 1 ? out : [{ text }];
}

/** One order in the player's words, read and acted on. */
function takeOne(g, geo, text) {
  const r = readTyped(g, geo, text), t = String(text || "").trim().slice(0, 600);
  if (r.kind === "card") { const no = answerCard(g, r.k); if (no) return { kind: "none", said: no }; }
  if (r.kind === "press") {
    const set = (k) => { if (r.v) k.answer = r.v; else delete k.answer; };
    if (r.what === "crisis") set(g.crisis);
    if (r.what === "due") set(g.due);
    if (r.what === "incident") set(g.incident);
    if (r.what === "terms" || r.what === "quell") { const u = g.unrest[g.player], text = r.what === "terms" ? "Meet the terms of " + u.who + "." : "Move against " + u.who + ", led by " + quellPlan(g, geo).lead + "."; plan(g, { kind: r.what, text }); g.actions = [...(g.actions || []).filter((a) => a !== text), text]; }
    const put = (o) => { const old = (g.orders || []).find((x) => x.verb === o.verb && x.target === o.target); g.actions = [...(g.actions || []).filter((x) => x !== old?.text), o.text]; g.orders = [...(g.orders || []).filter((x) => x !== old), o]; };
    const drop = (verb, target) => { const old = (g.orders || []).find((x) => x.verb === verb && x.target === target); g.orders = (g.orders || []).filter((x) => x !== old); g.actions = (g.actions || []).filter((x) => x !== old?.text); };
    if (r.what === "call") { if (r.v) put({ text: `Join ${geo.name(g.call.from)}: declare war on ${geo.name(g.call.on)}.`, verb: "WAR", target: g.call.on, detail: "" }); else drop("WAR", g.call.on); }
    if (r.what === "offer") {
      const o = r.o, verb = o.kind === "peace" ? "PEACE" : o.kind === "pact" ? "PACT" : "TREATY";
      if (r.v) put({ text: `Accept ${geo.name(o.from)}'s offer of ${r.label}.`, verb, target: o.from, detail: o.kind === "peace" || o.kind === "pact" ? "" : o.kind });
      else { g.offers = (g.offers || []).filter((x) => x !== o); drop(verb, o.from); }
    }
    delete r.o;
  }
  if (r.kind === "order") {
    const o = r.order, old = (g.orders || []).find((x) => x.verb === o.verb && x.target === o.target);
    g.actions = [...(g.actions || []).filter((x) => x !== old?.text), o.text];
    g.orders = [...(g.orders || []).filter((x) => x !== old), o];
  }
  if (r.kind === "demand") {
    const d = demand(g, geo, r.id, t);
    if (!d.ok) return { kind: "none", said: `Understood as a demand for ${geo.place(r.id).name}, but: ${d.why}` };
    g.actions = [...(g.actions || []), t];
  }
  if (r.kind === "policy") {
    if (g.policy) g.actions = (g.actions || []).filter((a) => a !== g.policy.text);
    g.policy = { id: r.id, text: t };
    g.actions = [...(g.actions || []), t];
  }
  if (r.kind === "build") { // story rules 14: one build order a turn, begun at the turn's end if its action still stands
    if (g.build) g.actions = (g.actions || []).filter((a) => a !== g.build.text);
    g.build = { ...r.build, text: t };
    g.actions = [...(g.actions || []), t];
  }
  return r;
}

/**
 * The actions the rules carry with no AI: orders by card or by typed words, missions, plans, an open crisis, the
 * policy and a typed build order. Any other action in the player's words waits for a turn told by an AI (site/game.js
 * rulesOnly). Beta-3 review (Capo 2): the build was missing, so "Build works in Masovia" was understood and then kept.
 */
export const byRules = (g) => new Set([...(g.orders || []), ...(g.sends || []), ...(g.plans || []), g.crisis, g.policy, g.build].filter(Boolean).map((x) => x.text));

/** The end of a turn: the policy set this turn is carried out, if its action still stands. Returns receipt lines with gauge pushes. */
export function settlePolicy(g, to, geo, actions = []) {
  const p = g.policy && POL.get(g.policy.id), me = g.player, lines = [], rules = g.mode !== "citizen" && geo.holds(me);
  if (p && actions.includes(g.policy.text) && rules) {
    const why = `the policy: ${p[1]}`, pr = policyProject(g, geo, p[0]), begun = pr ? beginProject(g, geo, me, pr.kind, pr.id || "", monthOf(to)) : null;
    // story rules 14: "strengthen the army" and "public works" begin their project, paid in coin, when one may begin
    const fx = begun?.ok ? fxBut(p[3]) || {} : p[3];
    g.policies = { ...(g.policies || {}), [p[0]]: g.turn };
    lines.push({ ok: true, country: me, text: `${geo.name(me)}: ${p[4]}${Object.keys(fx).length ? `; ${words2(fx)}` : ""}`, gauge: Object.entries(fx).map(([k, v]) => [me, k, Math.sign(v), why]), fact: ["policy", me, p[1]] });
    if (begun?.ok) lines.push(begun.line);
  }
  if (g.build && actions.includes(g.build.text) && rules) {
    const r = beginProject(g, geo, me, g.build.kind, g.build.id || "", monthOf(to));
    lines.push(r.ok ? r.line : { ok: false, country: me, text: `${geo.name(me)}: ${buildWords(g.build.kind, g.build.id ? placeName(geo.place(g.build.id)?.name || g.build.id) : "")} cannot begin: ${r.why}` });
  }
  delete g.policy; delete g.build;
  return lines;
}

/** The policy from a save: one known policy and its words, and when each was last set. */
export function keepTyped(s) {
  const p = s.policy, list = s.policies && typeof s.policies === "object" ? s.policies : {};
  return {
    policy: p && typeof p === "object" && POL.has(p.id) && typeof p.text === "string" ? { id: p.id, text: p.text.slice(0, 600) } : undefined,
    policies: Object.fromEntries(Object.entries(list).filter(([k, v]) => POL.has(k) && Number.isInteger(v))),
    build: s.build && typeof s.build === "object" && PROJECTS[s.build.kind] && typeof s.build.text === "string" && (s.build.id === undefined || typeof s.build.id === "string") ? { kind: s.build.kind, ...(s.build.id ? { id: s.build.id.slice(0, 40) } : {}), text: s.build.text.slice(0, 600) } : undefined,
  };
}
