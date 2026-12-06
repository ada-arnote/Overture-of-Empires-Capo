// SPDX-License-Identifier: AGPL-3.0-or-later
// The words of story rules 14 (ruling 182; plan capo-improve.md 1.3 to 1.5; docs/plans/rules14-handoff.md): works
// and forts begun, finished and stopped, the year's sum, coin, armies raised and the cap on might, the six tempers
// and their aims, rivals' intents, the yearly standing and rank, ambitions held and their grades, the age and its
// reckoning, and a government that falls, in every era voice (voice.js). The rules decide all of it in develop.js,
// tempers.js and score.js; this file only says it, for the gazette, the front page, the year's chronicle, the rule
// chat, the council and the screen's sheets. It reads the shapes those files give and decides nothing.
// Two kinds of words: a "line" keeps its numbers, for a card or a sheet ("Works grow in Lublin (works 2)"); a
// sentence for the papers keeps its sums behind "Why", as the gazette always has. Words only: nothing here is kept.
import { hash32 } from "./line.js";
import { byTier, inEra, voiceOf } from "./voice.js";
import { placeName, theName } from "./names.js";

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const list = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const tell = (g, set) => byTier(voiceOf(g), set);
const old = (g) => voiceOf(g).tier === "old";
const said = (g, t) => cap(inEra(voiceOf(g), t));
const nameOf = (geo, c) => (c ? theName(geo.name(c) || c) : "");
const placeOf = (geo, id) => placeName(geo.place?.(id)?.name) || id || "";
const fillIn = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");
/** One of a set, drawn from the game's seed and a label, so a page always reads the same. */
const draw = (g, set, label) => set[hash32(g?.seed || "", `build:${label}`) % set.length];
const signed = (n) => (n > 0 ? `+${n}` : `${n}`);
const NTH = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"];
/** A rank in words: "third"; past the twelfth, "21st". */
export const nth = (n) => NTH[n] || `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;

// ---- projects: what each kind is called, begun, finished and stopped ----
// the kind as a noun, by era: what "works" are in 912, 1700 and today
const WORKS = {
  new: { works: "roads, rail and ports", fort: "fortifications", army: "a larger army", fleet: "a fleet" },
  early: { works: "roads, canals and mills", fort: "a fortress", army: "new regiments", fleet: "a squadron of ships" },
  old: { works: "roads and mills", fort: "walls", army: "a greater levy", fleet: "a fleet of ships" },
};
/** A project's kind in the game's era: "roads, rail and ports" today, "roads and mills" in 912. */
export const projectName = (g, kind) => tell(g, WORKS)[kind] || kind;
/** A project in a few words with its place: "walls at Lublin", "a larger army". */
export const projectPhrase = (g, geo, p) => (p?.id && (p.kind === "works" || p.kind === "fort") ? `${projectName(g, p.kind)} ${p.kind === "fort" ? "at" : "in"} ${placeOf(geo, p.id)}` : projectName(g, p?.kind));

// {c} the country, {p} the province, {b} who holds it; a set by kind, then by era
const BEGUN = {
  new: {
    works: ["{c} begins new roads, rail and ports in {p}.", "Work starts on roads, rail and ports in {p}, by order of {c}."],
    fort: ["{c} begins fortifications at {p}.", "Engineers of {c} start work on fortifications at {p}."],
    army: ["{c} begins to enlarge its army.", "{c} calls up new divisions."],
    fleet: ["{c} lays down a fleet.", "The shipyards of {c} begin a fleet."],
  },
  early: {
    works: ["{c} begins new roads, canals and mills in {p}.", "Work starts on roads, canals and mills in {p}, by order of {c}."],
    fort: ["{c} begins a fortress at {p}.", "Engineers of {c} start on new bastions at {p}."],
    army: ["{c} begins to raise new regiments.", "Recruiting parties of {c} beat their drums for new regiments."],
    fleet: ["{c} lays down a squadron of ships.", "The dockyards of {c} begin a squadron of ships."],
  },
  old: {
    works: ["{c} sets men to work on roads and mills in {p}.", "Masons and millwrights go to {p} at the word of {c}."],
    fort: ["{c} begins walls at {p}.", "Masons of {c} start to raise walls at {p}."],
    army: ["{c} calls up a greater levy.", "The lords of {c} are bidden to bring more men to the host."],
    fleet: ["{c} sets shipwrights to work on a fleet.", "Keels are laid on the shores of {c} for a fleet."],
  },
};
const DONE = {
  new: {
    works: ["New roads, rail and ports are finished in {p}.", "{p} is richer for its new roads, rail and ports."],
    fort: ["The fortifications at {p} are finished.", "{p} is fortified: any attacker will pay more to take it."],
    army: ["New divisions join the army of {c}.", "The army of {c} stands larger than its old strength."],
    fleet: ["The fleet of {c} is ready, and can cross open sea.", "{c} has a fleet at sea."],
  },
  early: {
    works: ["New roads, canals and mills are finished in {p}.", "{p} is richer for its new roads, canals and mills."],
    fort: ["The fortress at {p} is finished.", "New bastions stand at {p}: any attacker will pay more to take it."],
    army: ["New regiments join the army of {c}.", "The army of {c} stands larger than its old strength."],
    fleet: ["The squadron of {c} is fitted out, and can cross open sea.", "{c} has ships at sea."],
  },
  old: {
    works: ["New roads and mills are finished in {p}.", "{p} is richer for its new roads and mills."],
    fort: ["New walls stand at {p}.", "{p} is walled: any host that comes will pay dearly to take it."],
    army: ["A greater levy is mustered in {c}.", "The host of {c} is mustered, larger than before."],
    fleet: ["The new ships of {c} are ready to cross open sea.", "{c} has a fleet, and the sea is a road to it now."],
  },
};
const STOPPED = {
  new: ["Work on {w} in {p} stops: {b} holds the province, and the money spent is lost.", "{b} stands in {p}, and the {w} begun there are abandoned."],
  old: ["{p} is in the hands of {b}, and the work on its {w} is abandoned; the coin is lost.", "The {w} of {p} stand half made: {b} holds the land now."],
};

/** A project begun, in a sentence for the papers: p as develop.js begin() returns it, or {kind, id}. */
export function begunSentence(g, geo, c, p, label = "") {
  return said(g, fillIn(draw(g, tell(g, BEGUN)[p.kind] || [], `begun:${c}:${p.kind}:${p.id || ""}:${label}`) || "", { c: nameOf(geo, c), p: placeOf(geo, p.id) }));
}
/** A project finished: d as settleProjects() gives it, {kind, id, level}. */
export function doneSentence(g, geo, c, d, label = "") {
  return said(g, fillIn(draw(g, tell(g, DONE)[d.kind] || [], `done:${c}:${d.kind}:${d.id || ""}:${label}`) || "", { c: nameOf(geo, c), p: placeOf(geo, d.id) }));
}
/** Work stopped by a province lost: r the project; by: who holds the province now ("" when not known). */
const STOP_W = { new: { works: "roads, rail and ports", fort: "fortifications" }, early: { works: "roads, canals and mills", fort: "bastions" }, old: { works: "roads and mills", fort: "walls" } };
export function stoppedSentence(g, geo, c, r, by = "", label = "") {
  const w = tell(g, STOP_W)[r.kind === "fort" ? "fort" : "works"];
  return said(g, fillIn(draw(g, tell(g, STOPPED), `stopped:${c}:${r.id}:${label}`), { c: nameOf(geo, c), p: placeOf(geo, r.id), b: by ? nameOf(geo, by) : "the enemy", w }));
}
/** A project for a card or a sheet, with its numbers: "Walls at Lublin: 2 coin, 9 months; done in March 913." */
export function projectLine(g, geo, p, { coin, months } = {}) {
  const when = p.due !== undefined ? `; done in ${monthName(p.due)}` : months ? `, ${months} months` : "";
  return said(g, `${projectPhrase(g, geo, p)}${coin ? `: ${coin} coin` : ""}${when}${p.to ? ` (to ${p.to})` : ""}.`);
}
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** A month count (score.js monthOf) in words: "March 913". */
export const monthName = (n) => `${MONTHS[((n % 12) + 12) % 12]} ${Math.floor(n / 12)}`;

// ---- coin and the year's sum ----
const TREASURY = ["empty", "strained", "sound", "full", "overflowing"]; // state.js GAUGES.t's words
// the parts of develop.js yearSum, as each era names them
const PARTS = {
  new: { works: "its works", "trade treaties": "trade treaties", "tribute in": "tribute paid to it", "the army above its table": "the larger army", wars: "its wars", "tribute out": "tribute it pays" },
  early: { works: "its roads and mills", "trade treaties": "trade treaties", "tribute in": "tribute paid to it", "the army above its table": "the new regiments", wars: "its wars", "tribute out": "tribute it pays" },
  old: { works: "its roads and mills", "trade treaties": "trade pacts", "tribute in": "tribute paid to it", "the army above its table": "the greater levy", wars: "its wars", "tribute out": "tribute it pays" },
};
const partWord = (g, w) => tell(g, PARTS)[w] || w;
/** The treasury in a line, with its coin: "The treasury is sound: 11 coin of 20." Before the papers, "the royal stores" or "the treasury" by the age. */
export const coinLine = (g, coin) => said(g, `${voiceOf(g).money.state} ${coin <= 0 ? "is empty" : `is ${TREASURY[Math.min(4, Math.floor(Math.min(20, coin) / 4))]}`}: ${Math.max(0, coin)} coin of 20.`);

const YEAR = {
  new: { head: ["The year's accounts for {c}", "The year's sum for {c}"], none: "nothing came in and nothing went out" },
  early: { head: ["The year's accounts for {c}", "The exchequer's year for {c}"], none: "nothing came in and nothing went out" },
  old: { head: ["The tally of the year for {c}", "The year's count of the purse of {c}"], none: "nothing came into the purse and nothing went out" },
};
/**
 * The year's sum, as a line with its numbers: "The year's accounts for Peru: its works +2, its wars -1: +1 in all;
 * the treasury stands sound, at 11 coin." y: develop.js yearOf's {sum, coin, step}.
 */
export function yearSumLine(g, geo, c, y) {
  const set = tell(g, YEAR), parts = y.sum.parts.map(([w, n]) => `${partWord(g, w)} ${signed(n)}`);
  return said(g, `${fillIn(draw(g, set.head, `year:${c}`), { c: nameOf(geo, c) })}: ${parts.length ? `${parts.join(", ")}: ${signed(y.sum.net)} in all` : set.none}; ${voiceOf(g).money.state} stands ${TREASURY[y.step]}, at ${y.coin} coin.`);
}
// the year's sum without its numbers, for the papers: by whether the year filled or drained the treasury
const YEARP = {
  new: { up: ["The year's accounts close in credit for {c}: {gain} brought in more than {cost} cost. The treasury is {t}.", "{c} ends the year with more money than it began, thanks to {gain}. The treasury is {t}."], down: ["The year's accounts close in debt for {c}: {cost} cost more than {gain} brought in. The treasury is {t}.", "{cost} ate into the treasury of {c} this year. It stands {t}."], even: ["The accounts of {c} balance this year. The treasury is {t}.", "{c} ends the year with as much money as it began. The treasury is {t}."] },
  old: { up: ["The purse of {c} is fuller at the year's end: {gain} brought in more than {cost} took. {State} is {t}.", "{c} ends the year with more coin than it began, thanks to {gain}. {State} is {t}."], down: ["The purse of {c} is lighter at the year's end: {cost} took more than {gain} brought in. {State} is {t}.", "{cost} ate into the coin of {c} this year. {State} is {t}."], even: ["The purse of {c} is as full at the year's end as at its start. {State} is {t}.", "Coin came in and went out of {c} in equal measure this year. {State} is {t}."] },
};
/** The year's sum told without numbers, for the gazette and the year's chronicle. */
export function yearSentence(g, geo, c, y) {
  const gain = y.sum.parts.filter(([, n]) => n > 0).map(([w]) => partWord(g, w)), cost = y.sum.parts.filter(([, n]) => n < 0).map(([w]) => partWord(g, w));
  const how = y.sum.net > 0 ? "up" : y.sum.net < 0 ? "down" : "even", v = { c: nameOf(geo, c), gain: list(gain) || "nothing", cost: list(cost) || "nothing", t: TREASURY[y.step], State: cap(voiceOf(g).money.state) };
  return said(g, fillIn(draw(g, tell(g, YEARP)[how], `yearp:${c}:${how}`), v));
}

// ---- armies raised and the cap on might ----
const MIGHT = {
  new: { parts: { "army raised": "an army raised", "its works": "its works" }, at: "the strength of {c} stands {n} above its table, from {why}", most: "That is the most it may rise by building.", room: "It may rise {k} more." },
  early: { parts: { "army raised": "new regiments", "its works": "its roads and mills" }, at: "the strength of {c} stands {n} above its table, from {why}", most: "That is the most it may rise by building.", room: "It may rise {k} more." },
  old: { parts: { "army raised": "a greater levy", "its works": "its roads and mills" }, at: "the might of {c} stands {n} above its old measure, from {why}", most: "That is the most the land can bear.", room: "It may rise {k} more." },
};
/** Might above the table, with its reasons and the cap: parts as develop.js mightParts gives them. "" when there are none. */
export function mightLine(g, geo, c, parts = [], most = 2) {
  const set = tell(g, MIGHT), n = parts.reduce((a, [, k]) => a + k, 0);
  if (!n) return "";
  const why = list(parts.map(([w, k]) => `${set.parts[w] || w} ${signed(k)}`));
  return said(g, `${fillIn(set.at, { c: nameOf(geo, c), n, why })}. ${n >= most ? set.most : fillIn(set.room, { k: most - n })}`);
}
/** The army raised, in a sentence for the papers, with a word when the cap is reached. level: the army's track (1 or 2). */
export function raisedSentence(g, geo, c, level, most = 2, label = "") {
  const first = doneSentence(g, geo, c, { kind: "army", level }, label);
  return level >= most ? `${first} ${old(g) ? "More men than this the land cannot feed." : "It can grow no larger by building."}` : first;
}

// ---- tempers and aims ----
// a temper's name before the papers: the rule's word reads as comment in 912, so the old tier says it plainly
const TEMPER_NAME = {
  new: { expansionist: "Expansionist", revanchist: "Revanchist", guardian: "Guardian", merchant: "Merchant", opportunist: "Opportunist", isolationist: "Isolationist" },
  old: { expansionist: "Land-hungry", revanchist: "Bent on what was lost", guardian: "Steadfast", merchant: "Trading", opportunist: "Watchful for weakness", isolationist: "Keeps apart" },
};
/** A receipt's temper reason ("Revanchist: land that was its own") with the temper named in the game's era. */
export const temperWhy = (g, why) => String(why || "").replace(/^([A-Z][a-z]+):/, (m, w) => { const t = Object.keys(TEMPER_NAME.new).find((k) => TEMPER_NAME.new[k] === w); return t ? `${temperName(g, t)}:` : m; });
/** A temper's name in the game's era: "Revanchist" today, "Bent on what was lost" in 912. */
export const temperName = (g, t) => tell(g, TEMPER_NAME)[t] || "";
const TEMPER = {
  new: {
    expansionist: "{c} wants more land, and looks to its army to get it.", revanchist: "{c} wants back land that was once its own.", guardian: "{c} stands by its treaties and guards what it has.",
    merchant: "{c} puts trade first, and would rather sign than fight.", opportunist: "{c} watches for a weak neighbour, and strikes when it sees one.", isolationist: "{c} keeps to itself, and asks only to be left alone.",
  },
  old: {
    expansionist: "{c} hungers for more land, and its lords look to the sword.", revanchist: "{c} has not forgotten the land it lost, and wants it back.", guardian: "{c} keeps its oaths and guards its borders.",
    merchant: "{c} thinks first of its markets and its ships, and would rather bargain than fight.", opportunist: "{c} watches for a weak neighbour, and falls on it when it can.", isolationist: "{c} keeps to itself, and asks only to be let be.",
  },
};
/** What a temper means, in a sentence: "Russia wants back land that was once its own." */
export const temperSentence = (g, geo, c, t) => (tell(g, TEMPER)[t] ? said(g, fillIn(tell(g, TEMPER)[t], { c: nameOf(geo, c) })) : "");

// an aim in words, {c} the country, {h} how far, {n} the need; ambitions.js titles stay the rule's own
const AIM = {
  new: {
    grow: "{c} means to grow: it holds {h} of the {n} provinces it wants.", restore: "{c} wants back what was its own: {h} of {n} provinces held again.", friends: "{c} seeks a ring of friends: {h} of {n} defence or alliance treaties.",
    trade: "{c} would be a trading power: {h} of {n}, counting its treaties and a full treasury.", golden: "{c} seeks a golden age at home: {h} of its {n} gauges where it wants them.", peace: "{c} wants a long peace: {h} of {n} years without a war.",
    sphere: "{c} wants a sphere of its own: {h} of {n} countries in it.",
  },
  old: {
    grow: "{c} means to widen its lands: it holds {h} of the {n} provinces it wants.", restore: "{c} wants back what was its own: {h} of {n} provinces held again.", friends: "{c} seeks sworn friends: {h} of {n} oaths of defence or alliance.",
    trade: "{c} would be a power in trade: {h} of {n}, counting its pacts and a full purse.", golden: "{c} seeks a golden age: {h} of {n} things at home as it would have them.", peace: "{c} wants a long peace: {h} of {n} years without a war.",
    sphere: "{c} wants realms under its wing: {h} of {n}.",
  },
};
/** A rival's aim with how far along it is: tempers.js aimCount's {have, need}. */
export function aimSentence(g, geo, c, aim, { have = 0, need = 0 } = {}) {
  const t = tell(g, AIM)[aim];
  return t ? said(g, fillIn(t, { c: nameOf(geo, c), h: have, n: need })) : "";
}
/** The country card's line in the game's era: "Temper: Bent on what was lost. Aim: What was ours, 2 of 4." (tempers.js temperLine's shape). */
export const temperCardLine = (g, t, aimTitle, have, need) => `Temper: ${temperName(g, t) || "none"}.${aimTitle ? ` Aim: ${aimTitle}${Number.isInteger(have) && Number.isInteger(need) ? `, ${have} of ${need}` : ""}.` : ""}`;

// a rival's intent this month (tempers.js intentOf's {country, kind, on, press, why}): {c} it, {x} the other country, {w} a project
const INTENT = {
  new: { war: ["{c} is weighing war on {x}.", "In {c}, there is talk of war with {x}."], demand: ["{c} means to ask tribute of {x}.", "{c} is preparing a demand on {x}."], treaty: ["{c} is courting {x} for a treaty.", "Envoys of {c} sound out {x} about a treaty."], build: ["{c} is set on building {w}.", "{c} means to spend on {w}."] },
  old: { war: ["The lords of {c} talk of war on {x}.", "In the halls of {c}, men speak of war with {x}."], demand: ["{c} means to ask tribute of {x}.", "{c} would have tribute from {x}."], treaty: ["{c} sends envoys to {x} in search of a pact.", "{c} seeks a pact with {x}."], build: ["{c} is set on building {w}.", "{c} puts its coin into {w}."] },
};
/** A rival's intent in a sentence; why: also say the temper's reason, in brackets as the receipt does. */
export function intentSentence(g, geo, it, { why = false } = {}) {
  if (!it || !tell(g, INTENT)[it.kind]) return "";
  const t = draw(g, tell(g, INTENT)[it.kind], `intent:${it.country}:${it.kind}:${it.on}`);
  const s = fillIn(t, { c: nameOf(geo, it.country), x: nameOf(geo, it.on), w: projectName(g, it.on) });
  return said(g, why && it.why ? s.replace(/\.$/, ` (${temperWhy(g, it.why)}).`) : s);
}

// ---- the standing among nations, and rank ----
const AMONG = { new: "among nations", early: "among the powers", old: "among the realms" };
/** The top bar's words in the game's era: "Ranked 3 of 41 among nations"; before the papers, "Third of 41 realms". */
export function rankLabel(g, r) {
  if (!r) return "";
  return old(g) ? `${cap(nth(r.rank))} of ${r.of} realms` : `Ranked ${r.rank} of ${r.of} ${tell(g, AMONG)}`;
}
const STAND_PARTS = { new: {}, early: { works: "roads and mills" }, old: { works: "roads and mills", treaties: "pacts and oaths", "the three gauges": "the state of the realm" } };
/** The year's standing with its sum, for the sheet: "Peru ranks third of 41 among nations, with a standing of 52: land +30, works +12." */
export function standingLine(g, geo, c, r, parts = []) {
  if (!r) return "";
  const ws = parts.map(([w, n]) => `${tell(g, STAND_PARTS)[w] || w} ${signed(n)}`);
  return said(g, `${nameOf(geo, c)} ranks ${nth(r.rank)} of ${r.of} ${tell(g, AMONG)}, with a standing of ${r.total}${ws.length ? `: ${ws.join(", ")}` : ""}.`);
}
// the year's rank for the papers: up, down, held or first; {c}, {r} its rank, {was} its rank a year before, {of}
const RANK = {
  new: { first: ["{c} stands first among nations at the year's end.", "No nation stands higher than {c} this year."], up: ["{c} rises to {r} among nations, from {was} a year ago.", "A good year for {c}: it climbs to {r} of {of} nations."], down: ["{c} falls to {r} among nations, from {was} a year ago.", "{c} slips to {r} of {of} nations this year."], same: ["{c} holds its place, {r} of {of} nations.", "{c} ends the year where it began it: {r} among nations."] },
  early: { first: ["{c} stands first among the powers at the year's end.", "No power stands higher than {c} this year."], up: ["{c} rises to {r} among the powers, from {was} a year ago.", "A good year for {c}: it climbs to {r} of {of} powers."], down: ["{c} falls to {r} among the powers, from {was} a year ago.", "{c} slips to {r} of {of} powers this year."], same: ["{c} holds its place, {r} of {of} powers.", "{c} ends the year where it began it: {r} among the powers."] },
  old: { first: ["{c} stands first of all the realms at the year's end.", "No realm stands higher than {c} this year."], up: ["{c} rises to {r} of the realms, from {was} a year ago.", "A good year for {c}: it climbs to {r} of {of} realms."], down: ["{c} falls to {r} of the realms, from {was} a year ago.", "{c} slips to {r} of {of} realms this year."], same: ["{c} holds its place, {r} of {of} realms.", "{c} ends the year where it began it: {r} of the realms."] },
};
/** The year's rank in a sentence for the papers. was: last year's rank, or null. */
export function rankSentence(g, geo, c, r, was = null) {
  if (!r) return "";
  const how = r.rank === 1 ? "first" : !was || was === r.rank ? "same" : r.rank < was ? "up" : "down";
  return said(g, fillIn(draw(g, tell(g, RANK)[how], `rank:${c}:${r.rank}`), { c: nameOf(geo, c), r: nth(r.rank), was: was ? nth(was) : "", of: r.of }));
}
// the world leaning on a leader (score.js leaning), in the papers
const LEANS = {
  new: ["Its neighbours watch {c} with new unease: {why}.", "{c} has risen far, and the world takes note: {why}."],
  old: ["The courts around {c} watch it with new unease: {why}.", "{c} has risen far, and its neighbours whisper of it: {why}."],
};
/** The world leans on a leader: score.js leaning()'s {on, why}. "" when it does not. */
export const leanSentence = (g, geo, c, l) => (l?.on ? said(g, fillIn(draw(g, tell(g, LEANS), `lean:${c}`), { c: nameOf(geo, c), why: l.why })) : "");

// ---- ambitions held, and their grades ----
const HOLDING = {
  new: { none: "{t}: not yet reached; {have} of {need}.", held: "{t}: held {y} of {n} year{s}.", met: "{t}: met, with {grade}." },
  old: { none: "{t}: not yet within reach; {have} of {need}.", held: "{t}: kept {y} of the {n} year{s} it must be kept.", met: "{t}: won, with {grade}." },
};
/** A held ambition's line: score.js holdState()'s {held, need, met, grade}, and how far it stands ({have, need}) when it is not reached. */
export function holdLine(g, title, s, { have, need } = {}) {
  const set = tell(g, HOLDING), y = Math.floor((s.held || 0) / 12), n = Math.max(1, Math.ceil((s.need || 0) / 12));
  if (s.met) return said(g, fillIn(set.met, { t: title, grade: gradeName(g, s.grade) }));
  if (!s.held && Number.isInteger(have) && have < need) return said(g, fillIn(set.none, { t: title, have, need }));
  return said(g, fillIn(set.held, { t: title, y, n, s: n === 1 ? "" : "s" }));
}
const GRADE = { new: { gold: "gold", silver: "silver", bronze: "bronze" }, old: { gold: "gold", silver: "silver", bronze: "bronze" } };
const GRADE_WHY = {
  new: { gold: "inside six years of setting out", silver: "inside ten years", bronze: "in the end, if slowly" },
  old: { gold: "inside six years of setting out, as the songs will tell", silver: "inside ten years", bronze: "at last, though slowly" },
};
/** A grade's word: "gold". */
export const gradeName = (g, grade) => tell(g, GRADE)[grade] || grade || "";
const MET = {
  new: ["{me} has met its ambition, {t}, and with {grade}: {why}.", "It is done: {t}, held as long as it had to be. A {grade} grade, {why}."],
  old: ["{me} has won what it set out for, {t}, and with {grade}: {why}.", "It is done: {t}, kept as long as it had to be. The chroniclers give it {grade}, {why}."],
};
/** An ambition met with its grade, for the papers. */
export const metSentence = (g, geo, me, title, grade) => said(g, fillIn(draw(g, tell(g, MET), `met:${title}`), { me: nameOf(geo, me), t: title, grade: gradeName(g, grade), why: tell(g, GRADE_WHY)[grade] || "" }));
const SLIP = {
  new: ["{t} slips from the grasp of {me}: the count of years it was held starts again.", "{me} no longer stands at {t}, and must hold it again from the start."],
  old: ["{t} slips from the grasp of {me}, and the years it was kept count for nothing now.", "{me} has lost its hold on {t}, and must win it again from the start."],
};
/** A held ambition that slipped this month (holdStep set `at` to null). */
export const slipSentence = (g, geo, me, title) => said(g, fillIn(draw(g, tell(g, SLIP), `slip:${title}`), { me: nameOf(geo, me), t: title }));

// ---- the age and its reckoning ----
const AGE = {
  new: { none: "The age has no end.", left: "The age ends in {y}, {n} year{s} from now.", over: "The age ended in {y}; the game plays on." },
  old: { none: "This age has no end set to it.", left: "The age ends in the year {y}, {n} year{s} hence.", over: "The age ended in the year {y}; the tale goes on." },
};
/** Where the age stands, in the era's words: score.js ageState()'s {end, over, left}. */
export function ageLine(g, a) {
  const set = tell(g, AGE);
  if (!a?.end) return said(g, set.none);
  const y = String(Number(a.end.slice(0, 4)));
  return said(g, fillIn(a.over ? set.over : set.left, { y, n: a.left, s: a.left === 1 ? "" : "s" }));
}
const RECKON = {
  new: { head: ["The reckoning of the age", "The age is over"], open: ["The age is over. After {years} years, {me} ranks {r} of {of} among nations.", "{years} years have passed, and the age closes with {me} {r} of {of} nations."], from: [" It began the age {was}."], top: ["{top} stands first.", "First of all stands {top}."], topMe: ["No nation stands higher.", "It stands first of all."], met: ["It met {met}.", "Its ambitions met: {met}."], none: ["It met no ambition it set itself.", "No ambition it chose was met."], fell: ["Its government fell along the way."], on: ["The story need not end here: play on as long as you wish."] },
  old: { head: ["The reckoning of the age", "The age is ended"], open: ["The age is ended. After {years} years, {me} stands {r} of {of} realms.", "{years} years have passed, and the age closes with {me} {r} of {of} realms."], from: [" It began the age {was}."], top: ["{top} stands first of all.", "First of all the realms stands {top}."], topMe: ["No realm stands higher.", "It stands first of all the realms."], met: ["It won {met}.", "The chroniclers write that it won {met}."], none: ["It won nothing it set out for.", "None of its ambitions was won."], fell: ["Its council was cast down along the way."], on: ["The chroniclers close their book; the tale may go on as long as you wish."] },
};
/**
 * The reckoning at the age's end, for the end sheet and the papers: {head, text}. v: {me, years, rank (rankOf's
 * {rank, of}), was (the rank in the first year, or null), top (the code ranked first), met: [{title, grade}], fell}.
 */
export function reckoning(g, geo, v) {
  const set = tell(g, RECKON), d = (k) => draw(g, set[k], `reckon:${k}`), me = nameOf(geo, v.me), r = v.rank || { rank: 0, of: 0 };
  const met = (v.met || []).map((m) => `${m.title}${m.grade ? ` (${gradeName(g, m.grade)})` : ""}`);
  const parts = [
    fillIn(d("open"), { years: v.years, me, r: nth(r.rank), of: r.of }) + (v.was && v.was !== r.rank ? fillIn(set.from[0], { was: nth(v.was) }) : ""),
    r.rank === 1 ? d("topMe") : v.top ? fillIn(d("top"), { top: nameOf(geo, v.top) }) : "",
    met.length ? fillIn(d("met"), { met: list(met) }) : d("none"),
    v.fell ? d("fell") : "", d("on"),
  ].filter(Boolean).map(cap);
  return { head: said(g, d("head")), text: inEra(voiceOf(g), parts.join(" ")) };
}

// ---- a government that falls ----
const FALL = {
  new: {
    nation: ["The government of {c} falls: two years with its mandate rejected were too many. A new council takes its seats, the ambition is given up, and a year's income is lost.", "After two years rejected, the government of {c} is brought down. New faces fill the council; the ambition is abandoned and a year's income lost."],
    leader: ["The government of {c} falls, and you leave office: two years with the mandate rejected were too many. You go on as a citizen.", "Rejected two years running, you are out of office in {c}. The story goes on, with you as a citizen."],
  },
  early: {
    nation: ["The ministry of {c} falls: two years with its mandate rejected were too many. A new council takes its seats, the ambition is given up, and a year's revenue is lost.", "After two years rejected, the ministry of {c} is brought down. New faces fill the council; the ambition is abandoned and a year's revenue lost."],
    leader: ["The ministry of {c} falls, and you leave office: two years rejected were too many. You go on as a private subject.", "Rejected two years running, you are out of office in {c}. The story goes on, with you as a private subject."],
  },
  old: {
    nation: ["The council of {c} is cast down: two years the realm would not have it. New lords take the seats, the ambition is given up, and a year's rents are lost.", "Two years scorned, the council of {c} falls. Others sit in its place; the ambition is abandoned and a year's rents are lost."],
    leader: ["You are put out of the council of {c}: two years the realm would not have you. You go on as a commoner.", "Two years scorned, you lose your seat at the council of {c}. The tale goes on, with you among the common folk."],
  },
};
/** A government's fall, for the papers and the receipt's prose: mode "nation" or "leader" (score.js fallOf). */
export const fallSentence = (g, geo, c, mode = "nation") => said(g, fillIn(draw(g, tell(g, FALL)[mode === "leader" ? "leader" : "nation"], `fall:${c}`), { c: nameOf(geo, c) }));
/** The headline of a fall, by era. */
export const fallHead = (g, mode = "nation") => (old(g) ? (mode === "leader" ? "Out of the council" : "The council is cast down") : mode === "leader" ? "Out of office" : voiceOf(g).tier === "early" ? "The ministry falls" : "The government falls");

// ---- the rule chat: "what are you building?" and "what do you want?" ----
const ASK = {
  new: {
    builds: ["{c} says it is at work on {w}, and sees no reason to hide it.", "{c} answers that it is building {w}, as any country might."],
    nothing: ["{c} says it is building nothing just now; its money has other uses.", "{c} answers that it has nothing under way worth speaking of."],
    unknown: ["{c} says what it builds is its own affair.", "{c} answers politely and says nothing of its plans."],
    aim: ["{c} says it wants {aim}. {how}", "{c} answers plainly that it wants {aim}. {how}"],
  },
  old: {
    builds: ["{c} says its masons are at work on {w}, and sees no reason to hide it.", "{c} answers that it is building {w}, as any realm might."],
    nothing: ["{c} says it is building nothing just now; its coin has other uses.", "{c} answers that nothing is under way worth the telling."],
    unknown: ["{c} says what it builds is its own affair.", "{c} answers courteously and says nothing of its plans."],
    aim: ["{c} says it wants {aim}. {how}", "{c} answers plainly that it wants {aim}. {how}"],
  },
};
// an aim as a country says it of itself
const WANT = {
  new: { grow: "more land than it holds today", restore: "back the land that was once its own", friends: "friends it can count on", trade: "trade, and a full treasury", golden: "a golden age at home", peace: "a long peace", sphere: "neighbours who look to it" },
  old: { grow: "more land than it holds today", restore: "back the land that was once its own", friends: "friends sworn to stand by it", trade: "trade, and a full purse", golden: "a golden age at home", peace: "a long peace", sphere: "neighbours who look to it for protection" },
};
/**
 * The no-AI answer of country c to "what are you building?": from its ledger's running projects (g.ledgers[c]),
 * or that nothing is under way; "" before rules 14 (no ledgers), so the chat keeps its own words.
 */
export function buildAnswer(g, geo, c, label = "") {
  const led = g.ledgers?.[c], set = tell(g, ASK);
  if (!g.ledgers) return "";
  if (!led) return fillIn(draw(g, set.unknown, `ask:b:${c}:${label}`), { c: nameOf(geo, c) });
  const running = led.running || [];
  return running.length ? fillIn(draw(g, set.builds, `ask:b:${c}:${label}`), { c: nameOf(geo, c), w: list(running.map((p) => projectPhrase(g, geo, p))) }) : fillIn(draw(g, set.nothing, `ask:b:${c}:${label}`), { c: nameOf(geo, c) });
}
/**
 * The no-AI answer of country c to "what do you want?", from its temper and aim (g.tempers[c] = [temper, aim]) and,
 * when the caller can count it, how far along it is (count: {have, need}) and its intent this month. "" with no temper.
 */
export function wantAnswer(g, geo, c, { count = null, intent = null, label = "" } = {}) {
  const [t, aim] = g.tempers?.[c] || [], set = tell(g, ASK);
  if (!t || !tell(g, WANT)[aim]) return "";
  const how = [count ? (count.have >= count.need ? "It says it has that now, and means to keep it." : `By its own count, ${count.have} of ${count.need}.`) : "", intent ? intentSentence(g, geo, intent) : ""].filter(Boolean).join(" ");
  return fillIn(draw(g, set.aim, `ask:w:${c}:${label}`), { c: nameOf(geo, c), aim: tell(g, WANT)[aim], how }).trim();
}

// ---- the council on what to build ----
// what each voice says after its reason, by the project it backs: {kind: [[sure, sure], torn]}; "none" keeps the coin
const QUOTE = {
  bold: {
    works: [["Build, and let the others wonder how we grew so fast.", "Roads today, strength tomorrow."], "It is slow work, but I would start it now."],
    fort: [["Make them bleed for every step.", "A wall is a dare: let them take it."], "Walls are for waiting, but I would build them."],
    army: [["More men, and sooner rather than later.", "Strength is the only word everyone understands."], "It is dear, but I would raise them."],
    fleet: [["The sea is a road. Let us be on it.", "Ships, and the coasts are ours to choose."], "It is a gamble, but I would build the ships."],
    none: [["I hate idle coin, but nothing here is worth it.", "Keep the money for a bolder stroke."], "I would build something, but not this."],
  },
  proud: {
    works: [["A great country should look like one.", "Let travellers see what we have made."], "It is plain work, but it does us credit."],
    fort: [["No one will say we left our border open.", "Our walls will speak for us."], "I would rather be feared than walled, but build them."],
    army: [["An army worthy of the country, at last.", "We will not be pushed by anyone with more men."], "It costs us, but our name is worth it."],
    fleet: [["Our flag should be seen on the water.", "A country of our standing needs ships."], "It is pride, I know. Build them anyway."],
    none: [["We need not spend to prove ourselves.", "Let others build in a hurry; we can wait."], "It galls me to sit idle, but none of this is worthy."],
  },
  careful: {
    works: [["Wealth built slowly lasts longest.", "It pays for itself, in time."], "It will take years, but it is the safest road."],
    fort: [["A border that holds is worth more than one we must take back.", "Build the walls before we need them, not after."], "It may never be tested, but I would rather it were there."],
    army: [["I would rather have the men and not need them.", "Better ready a year too soon than a day too late."], "The upkeep worries me, but so does the border."],
    fleet: [["A fleet gives us a road no enemy can close.", "It is dear, but the coast is long."], "I am not sure we need it, and less sure we do not."],
    none: [["Keep the coin. We will need it.", "Nothing is lost by waiting a season."], "I would build, if the treasury were deeper."],
  },
  sharp: {
    works: [["Every road we build pays us back every year.", "Works are the one thing that earn their keep."], "It is slow money, but it is money."],
    fort: [["A fort makes an attack too dear to try.", "The cheapest war is the one they decide not to start."], "It is not clever, but it is sound."],
    army: [["Our neighbours count soldiers, not intentions.", "A larger army changes every sum they make about us."], "It costs, but so does being the weaker."],
    fleet: [["With ships, every coast is a front for them, not for us.", "The sea is the one road they have not guarded."], "Ships are dear; make sure we use them."],
    none: [["The arithmetic says wait.", "Coin in hand buys more next year."], "There is nothing here worth the price yet."],
  },
  warm: {
    works: [["Roads and mills mean work and bread for people.", "Build where people will feel it."], "It is slow, but people will thank us."],
    fort: [["People sleep better behind a wall.", "Let the border towns know we have not forgotten them."], "I would rather build bridges, but they need the walls."],
    army: [["If we must have soldiers, let us have enough of them.", "The border families deserve to be defended."], "I hate the cost, but I see the need."],
    fleet: [["A fleet keeps the coast towns safe.", "The fishermen will be glad to see our ships."], "It is a great deal of money for ships."],
    none: [["Let people keep a little more this year.", "There is no need to spend for the sake of it."], "I would build something, if we could spare it."],
  },
  blunt: {
    works: [["Build the roads.", "Works pay. Build them."], "Slow, but build them."],
    fort: [["Build the walls.", "They come, they hit stone. Good."], "Build them, though I would rather not need them."],
    army: [["More soldiers. Now.", "Raise them."], "Dear. Raise them anyway."],
    fleet: [["Build the ships.", "We need a fleet. That is all."], "Ships cost a fortune. Build them if you must."],
    none: [["Build nothing. Keep the money.", "Not now."], "Nothing here is worth it, I think."],
  },
  plain: {
    works: [["I would build works.", "Works are the better use of the money."], "It is close, but I would build works."],
    fort: [["I would build the fort.", "A fort is the better use of the money."], "It is close, but I would build the fort."],
    army: [["I would raise the army.", "The army is the better use of the money."], "It is close, but I would raise the army."],
    fleet: [["I would build a fleet.", "A fleet is the better use of the money."], "It is close, but I would build the fleet."],
    none: [["I would build nothing yet.", "Better to keep the money."], "It is close, but I would wait."],
  },
};
/** The kinds a council may back on the Build sheet: the four projects and keeping the coin. */
export const BUILD_KINDS = ["works", "fort", "army", "fleet", "none"];
/** What a voice says after its reason for a project: the sure lines, or the torn one. */
export const buildQuotes = (voice, kind, torn = false) => { const [sure, t] = (QUOTE[voice] || QUOTE.plain)[kind] || QUOTE.plain.none; return torn ? [t] : sure; };
// how each care weighs a project, and its reasons for and against: [weight at peace, weight at war]
const LEANS_ON = {
  order: { works: [1, 0], fort: [1, 2], army: [0, 1], fleet: [0, 0], none: [0, -1] }, purse: { works: [2, 1], fort: [0, 0], army: [-1, 0], fleet: [-1, -1], none: [1, 0] },
  glory: { works: [0, 0], fort: [0, 0], army: [2, 2], fleet: [1, 1], none: [-1, -2] }, peace: { works: [1, 1], fort: [1, 1], army: [-1, 0], fleet: [0, 0], none: [1, 0] },
  friends: { works: [1, 0], fort: [0, 1], army: [0, 0], fleet: [1, 0], none: [0, 0] }, rise: { works: [1, 0], fort: [0, 0], army: [1, 1], fleet: [0, 0], none: [0, 0] }, means: { works: [1, 1], fort: [0, 0], army: [-1, -1], fleet: [0, 0], none: [1, 1] },
};
const WHY = {
  works: ["it fills the treasury in the years to come", "a richer country is a stronger one"], fort: ["it makes any attacker pay", "a border that holds is worth more than one taken back"],
  army: ["strength is what our neighbours weigh", "a larger army keeps the peace by itself"], fleet: ["it lets us reach what the army cannot", "the sea is a road, and we are not on it"],
  none: ["the coin is better kept for now", "nothing here is worth what it costs yet"],
};
const BACKS = {
  new: { works: "would build {w} in {p}", fort: "would fortify {p}", army: "would enlarge the army", fleet: "would build a fleet", none: "would build nothing yet" },
  early: { works: "would build {w} in {p}", fort: "would build a fortress at {p}", army: "would raise new regiments", fleet: "would build a squadron of ships", none: "would build nothing yet" },
  old: { works: "would build {w} in {p}", fort: "would raise walls at {p}", army: "would call up a greater levy", fleet: "would build ships", none: "would build nothing yet" },
};
const BOLD = /\b(bold|proud|restless|blunt|outspoken|reckless|rash|fierce|ambitious|brave|hawk\w*|daring|stubborn)\b/i;
const CAREFUL = /\b(careful|cautious|prudent|patient|frugal|watchful|calm|wary|dry|subtle|exacting)\b/i;
/**
 * One adviser on what to build, by rule: {seat, name, kind, id, word, voice, text}. The council's loop is lives.js
 * buildCounsel, which passes what it knows of the adviser: m (name, traits), cares (home.js caresOf), voice (their
 * voice), label (their seat after "your"). open: the projects the Build sheet offers now, [{kind, id}] (develop.js
 * chooseBuild's shape; keeping the coin is always there); atWar: the country fights. An adviser backs the kind their
 * two cares weigh most (forts and the army count more at war); a bold one leans to the army and a careful one to
 * keeping the coin; the quote follows the kind backed, torn when two kinds weigh the same. used: quotes said already.
 */
export function buildView(g, geo, { seat, m, cares, voice, label }, open = [], atWar = false, used = new Set()) {
  const kinds = [...open.filter((o) => BUILD_KINDS.includes(o.kind) && o.kind !== "none"), { kind: "none" }], w = atWar ? 1 : 0;
  const score = (k) => cares.reduce((a, c) => a + (LEANS_ON[c]?.[k]?.[w] || 0), 0) + (BOLD.test(m.traits || "") && k === "army" ? 1 : 0) + (CAREFUL.test(m.traits || "") && k === "none" ? 1 : 0);
  const ranked = kinds.map((o) => [o, score(o.kind)]).sort((a, b) => b[1] - a[1] || BUILD_KINDS.indexOf(a[0].kind) - BUILD_KINDS.indexOf(b[0].kind)), [top, s] = ranked[0];
  const word = ranked[1] && ranked[1][1] === s ? "unclear" : s > 0 ? "favourable" : "unclear", pool = buildQuotes(voice, top.kind, word === "unclear");
  const q = [0, 1].map((i) => pool[(hash32(g.seed, `bq:${g.turn}:${seat}`) + i) % pool.length]).find((x) => !used.has(x)) || pool[0];
  used.add(q);
  const does = fillIn(tell(g, BACKS)[top.kind], { w: projectName(g, "works"), p: placeOf(geo, top.id) }), why = draw(g, WHY[top.kind], `bw:${g.turn}:${seat}`);
  return { seat, name: m.name, kind: top.kind, ...(top.id ? { id: top.id } : {}), word, voice, text: inEra(voiceOf(g), `${m.name}, your ${label}, ${does}: ${why}. In their words: "${q}"`) };
}
/** The project a question in the player's own words is about, or "": "Should we build a fort?" is "fort". */
export function buildKindOf(text) {
  const t = String(text || "").toLowerCase();
  if (/\b(forts?|fortif\w*|walls?|bastions?|castles?)\b/.test(t)) return "fort";
  if (/\b(fleet|ships|navy|warships|galleys)\b/.test(t)) return "fleet";
  if (/\b(raise|enlarge|levy|recruit\w*|regiments)\b/.test(t) && /\b(army|levy|men|regiments|soldiers|troops)\b/.test(t)) return "army";
  if (/\b(roads?|mills?|ports?|harbou?rs?|canals?|railways?|works|develop\w*)\b/.test(t)) return "works";
  return "";
}

// ---- the receipt's rules-14 tags, told for the gazette ----
/**
 * A rules-14 line told as one sentence, or null when the line carries none of the tags below (lane A sets them;
 * rules14-api.md). me: the player. Returns {key, text, home} for the gazette's items. Tags:
 *   build: {how: "begin"|"done"|"stopped", kind, id, level, by}  a project, by x.country
 *   year: {sum, coin, step}                                     the year's sum (develop.js yearOf), by x.country
 *   standing: {rank, of, total, was}                            the player's place in the year's table
 *   lean: {on, why}                                             the world leans on x.country (score.js leaning)
 *   hold: {id, title, how: "met"|"slip", grade}                 an ambition met with its grade, or slipped
 *   fall: {mode}                                                the government of x.country falls
 *   reckon: {years, rank, was, top, met, fell}                  the age's end (reckoning's v)
 */
export function tagSentence(g, geo, x, me) {
  const c = x.country || me, mine = c === me;
  if (x.build) {
    const b = x.build;
    if (b.how === "begin") return { key: "begun", home: mine, text: begunSentence(g, geo, c, b, x.at || "") };
    if (b.how === "stopped") return { key: "stopped", home: mine, text: stoppedSentence(g, geo, c, b, b.by || "") };
    if (b.how === "done") return { key: "built", home: mine, text: b.kind === "army" ? raisedSentence(g, geo, c, b.level || 1) : doneSentence(g, geo, c, b) };
  }
  if (x.fall) return { key: "fall", home: mine, text: fallSentence(g, geo, c, x.fall.mode) };
  if (x.reckon) return { key: "reckon", home: true, text: reckoning(g, geo, { me, ...x.reckon }).text };
  if (x.hold?.how === "met") return { key: "met", home: true, text: metSentence(g, geo, me, x.hold.title, x.hold.grade) };
  if (x.hold?.how === "slip") return { key: "plain", home: true, text: slipSentence(g, geo, me, x.hold.title) };
  if (x.year && mine) return { key: "year", home: true, text: yearSentence(g, geo, c, x.year) };
  if (x.year) return { key: "skip", home: false, text: "" };
  if (x.standing) return { key: "rank", home: true, text: rankSentence(g, geo, me, x.standing, x.standing.was ?? null) };
  if (x.lean?.on && !x.fact) return { key: "lean", home: true, text: leanSentence(g, geo, c, x.lean) }; // a lean riding on another event (a bloc, a pact) is that event's reason, told by it
  return null;
}
// a rival's move with its temper (x.temper, the temper's id), as a second sentence: why it moved
const MOTIVE = {
  new: { expansionist: "It wants more land.", revanchist: "It wants back land that was once its own.", guardian: "It stands by its word.", merchant: "Trade comes first with it.", opportunist: "It saw a weaker neighbour.", isolationist: "It wants to be left alone." },
  old: { expansionist: "It hungers for more land.", revanchist: "It has not forgotten the land it lost.", guardian: "It keeps its oaths.", merchant: "Its markets come first.", opportunist: "It saw a weaker neighbour.", isolationist: "It asks only to be let be." },
};
/** A rival's motive from its temper, a short sentence after the gazette's line, or "". */
export const motiveSentence = (g, t) => tell(g, MOTIVE)[t] || "";
