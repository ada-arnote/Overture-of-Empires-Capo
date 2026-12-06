// SPDX-License-Identifier: AGPL-3.0-or-later
// The words of story rules 13's war (ruling 180; plan capo-improve.md 1.2; docs/plans/rules13-api.md): fronts and
// postures, pushes, land held and not owned, the war score, terms and the answers to them, in every era voice
// (voice.js). The rules decide all of it in fronts.js, terms.js and war.js; this file only says it, for the receipt's
// prose (the gazette and the front page), the war sheet and the rule chat. It reads the shapes those files give
// (a front, a war score, a term, a peace answer, the receipt's tags) and imports none of them, so it decides nothing.
// Words only: nothing here is kept in state.
import { byTier, inEra, voiceOf } from "./voice.js";
import { placeName, theName } from "./names.js";

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const list = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
const tell = (g, set) => byTier(voiceOf(g), set);
const said = (g, t) => cap(inEra(voiceOf(g), t));
const nameOf = (geo, c) => (c ? theName(geo.name(c) || c) : "");
const placeOf = (geo, id) => placeName(geo.place?.(id)?.name) || id;

// ---- postures ----
// the buttons of the war sheet, by era: [hold, press, main, generals]
const LABELS = {
  new: { hold: "Hold", press: "Press", main: "Main effort", generals: "Leave it to the generals", thin: "Too thin to hold" },
  early: { hold: "Hold the line", press: "Press", main: "Main effort", generals: "Leave it to the generals", thin: "Too thin to hold" },
  old: { hold: "Stand on guard", press: "Harry", main: "The whole host", generals: "Leave it to the captains", thin: "Left bare" },
};
// what a country does on a front, after its name
const DOES = {
  new: { hold: "holds the line", press: "presses", main: "makes its main effort", thin: "has nobody to spare" },
  old: { hold: "stands on guard", press: "harries the border", main: "throws its whole host", thin: "leaves the border bare" },
};
/** A posture's label for the war sheet in the game's era: "Main effort" today, "The whole host" in 912. */
export const postureLabel = (g, k) => tell(g, LABELS)[k] || k;
/** Who placed a front, in a word: "you" or "its generals" ("its captains" before the papers). */
const placer = (g, set) => (set === "you" ? "by your order" : voiceOf(g).tier === "old" ? "as its captains see fit" : "as its generals see fit");

/**
 * A front in a sentence, from frontsOf's shape {foe, way, posture, weight, set, pushes, next}: "Against Russia,
 * Poland makes its main effort (weight 3) by your order, and pushes next in April 2027."
 */
export function frontSentence(g, geo, c, f) {
  const by = { land: "", strait: " across the strait", sea: " across the sea" }[f.way] || "";
  const when = f.pushes ? (f.next ? `, and pushes next in ${monthWord(f.next)}` : ", and pushes this month") : f.posture === "hold" ? ", and does not push" : "";
  return said(g, `Against ${nameOf(geo, f.foe)}${by}, ${nameOf(geo, c)} ${tell(g, DOES)[f.posture] || f.posture}${f.weight ? ` (weight ${f.weight})` : ""} ${placer(g, f.set)}${when}.`);
}
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthWord = (iso) => { const [y, m] = String(iso).split("-").map(Number); return MONTHS[m - 1] ? `${MONTHS[m - 1]} ${y}` : String(iso); };

// ---- pushes and held land, for the gazette ----
// [taken and held, taken back, thrown back], by era: {a} the attacker, {b} the defender, {p} the province, {how} its posture's clause
const PUSH = {
  new: {
    held: ["{a} takes {p} from {b}{how}. It holds the province; {b} still owns it, and the peace will say whose it is.", "{p} falls to {a}{how}. It is held, not won: the terms of a peace will decide it."],
    freed: ["{a} takes back {p}{how}, and the province is its own again.", "{p} is free of {b}: {a} retakes it{how}."],
    failed: ["{a} pushes at {p}{how} and is thrown back.", "{p} holds against {a}{how}."],
  },
  old: {
    held: ["{a}'s host takes {p} from {b}{how}. It holds the land; {b} still claims it, and the peace will say whose it is.", "{p} falls to {a}{how}. It is held by the sword, not by right: the peace will decide it."],
    freed: ["{a} wins back {p}{how}, and the land is its own again.", "{p} is free of {b}: {a}'s host retakes it{how}."],
    failed: ["{a} falls on {p}{how} and is beaten off.", "{p} holds against {a}{how}."],
  },
};
const HOW = { new: { press: ", pressing as its generals ordered", main: ", in its main effort" }, old: { press: ", harrying the border", main: ", with its whole host" } };

/**
 * A push or an attack with the rules-13 tags, as one sentence; "" when the line carries none of them (rules 12 and
 * older keep their own words). x: the receipt line; pick: (list, label) -> one of the list, from the seed.
 */
export function pushSentence(g, geo, x, pick) {
  if (!x?.check || !(x.held || x.freed || x.push)) return "";
  const kind = x.check.band === "failed" ? "failed" : x.freed ? "freed" : x.held ? "held" : "";
  if (!kind) return "";
  const a = x.country || x.push?.[0] || x.held?.by, b = x.held?.of || x.fact?.[2] || x.push?.[1] || "", p = placeOf(geo, x.at || x.held?.id || x.freed);
  const how = (x.push && tell(g, HOW)[x.push[2]]) || "";
  const t = pick(tell(g, PUSH)[kind], `push:${x.at}`);
  return said(g, t.replace("{how}", how).replace(/\{a\}/g, nameOf(geo, a)).replace(/\{b\}/g, nameOf(geo, b)).replace(/\{p\}/g, p));
}
/** A posture the player ordered, for the gazette's home pages: "Orders to the army: the main effort against Russia." */
export function postureSentence(g, geo, x) {
  const [, foe, k] = x.front || [];
  if (!foe) return "";
  const head = voiceOf(g).tier === "old" ? "Word to the host" : "Orders to the army";
  return said(g, `${head}: ${lowerFirst(postureLabel(g, k))} against ${nameOf(geo, foe)}.`);
}
const lowerFirst = (s) => (s && !/^[A-Z]{2}/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** Land held, not owned, in a sentence for a country's page: "Russia holds Lublin and Chełm of yours." */
export function heldSentence(g, geo, held, me) {
  const mine = held.filter((h) => h.of === me), theirs = held.filter((h) => h.by === me);
  const by = new Map(); for (const h of mine) by.set(h.by, [...(by.get(h.by) || []), placeOf(geo, h.id)]);
  const parts = [...by].map(([c, ps]) => `${nameOf(geo, c)} holds ${list(ps)} of yours`);
  if (theirs.length) parts.push(`you hold ${list(theirs.map((h) => placeOf(geo, h.id)))}, which the peace has yet to give you`);
  return parts.length ? said(g, `${parts.join("; ")}.`) : "";
}

// ---- the war score ----
// how far ahead, in words, by era: [even, ahead, well ahead, all but won]
const LEAD = {
  new: ["the war is even", "{x} is ahead", "{x} is well ahead", "{x} has all but won"],
  old: ["neither side has the better of it", "{x} has the better of it", "{x} has much the better of it", "{x} has all but won"],
};
const SCORE = { new: "the war score", early: "the war score", old: "the reckoning of the war" };
/**
 * A war score in words, from warScore's shape {score, parts, a, b} (a's side): "Poland is well ahead: the war score
 * is 24 to Poland (holds Lublin 2, 3 clean wins 6)." Before the papers it is "the reckoning of the war".
 */
export function scoreSentence(g, geo, w) {
  const n = Math.abs(w.score || 0), lead = w.score >= 0 ? w.a : w.b, band = n < 5 ? 0 : n < 20 ? 1 : n < 50 ? 2 : 3;
  const head = tell(g, LEAD)[band].replace("{x}", nameOf(geo, lead));
  const parts = (w.parts || []).filter(([, v]) => v).slice(0, 4).map(([l, v]) => `${l} ${v > 0 ? `+${v}` : v}`);
  return said(g, `${head}: ${tell(g, SCORE)} is ${n ? `${n} to ${nameOf(geo, lead)}` : "level"}${parts.length ? ` (${parts.join(", ")})` : ""}.`);
}

// ---- terms ----
// a term after "asks that ...": by era; {by} the side that gains, {of} the side that gives, {p} a province, {w} another country
const TERM = {
  new: { white: "each side goes home with what it owned", keep: "{by} keeps {p}", back: "{by} takes back {p}", tribute: "{of} pays {by} tribute for five years", cut: "{of} ends its treaty with {w}", free: "{of} sets {w} free" },
  old: { white: "each side goes home with what was its own", keep: "{by} keeps {p} by right", back: "{by} takes back {p}", tribute: "{of} pays {by} tribute for five years", cut: "{of} breaks its oath to {w}", free: "{of} lets {w} go free" },
};
/** One term in words: "Russia keeps Lublin", "Poland pays Russia tribute for five years". price: add its price in brackets. */
export function termPhrase(g, geo, t, { price = false } = {}) {
  const w = (tell(g, TERM)[t.k] || t.k).replace("{by}", nameOf(geo, t.by)).replace("{of}", nameOf(geo, t.of)).replace("{p}", placeOf(geo, t.id)).replace("{w}", nameOf(geo, t.with));
  return inEra(voiceOf(g), price && t.price ? `${w} (${t.price})` : w);
}
/** A list of terms in one clause: "Russia keeps Lublin, and Poland pays Russia tribute for five years". */
export const termsClause = (g, geo, terms, opts) => { const ws = (terms || []).filter((t) => t.k !== "white").map((t) => termPhrase(g, geo, t, opts)); return ws.length ? list(ws) : termPhrase(g, geo, { k: "white" }); };

// ---- peace: made, offered and answered ----
// the peace a receipt tells, by its `how`: {a} {b} the two sides, {by} the side ahead, {of} the side behind, {terms}, {home} land that goes home
const PEACE = {
  new: {
    terms: ["{a} and {b} make peace on terms: {terms}.", "Peace between {a} and {b}, on terms: {terms}."],
    white: ["{a} and {b} make a white peace: held land goes back to its owners.", "The war between {a} and {b} ends with nothing won: each takes back what it owned."],
    forced: ["Worn out, {a} and {b} stop fighting. {by} is ahead and keeps what its score allows: {terms}.", "Neither {a} nor {b} can fight on. The peace follows the war score: {terms}."],
    capitulation: ["{of} has no free land left and gives in to {by}: {terms}.", "{of} capitulates. {by} dictates the peace: {terms}."],
    joined: ["Its partner at peace, {a} and {b} end the war it was called into. The peace follows the war score: {terms}.", "Called in by a partner now at peace, {a} and {b} stop fighting, and the war score sets the peace: {terms}."],
  },
  old: {
    terms: ["{a} and {b} make peace and set their seals to it: {terms}.", "Peace between {a} and {b}, sworn on terms: {terms}."],
    white: ["{a} and {b} make a white peace: held land goes back to its lords.", "The war between {a} and {b} ends with nothing won: each takes back what was its own."],
    forced: ["Worn out, {a} and {b} lay down their arms. {by} has the better of it and keeps what it can: {terms}.", "Neither {a} nor {b} can fight on, and the peace follows the fortunes of the war: {terms}."],
    capitulation: ["{of} has no land left free and yields to {by}: {terms}.", "{of} submits. {by} sets the peace: {terms}."],
    joined: ["Their allies at peace, {a} and {b} lay down the war they were called into, and the fortunes of the war set the peace: {terms}.", "Called to a war their allies have ended, {a} and {b} make peace as the war stood: {terms}."],
  },
};
/**
 * A peace the receipt tells with rules 13's tag {fact: ["peace", a, b], peace: {how, by, of, terms, kept, home}}; ""
 * without the tag (a rules-12 peace keeps the gazette's own words). Land going home is said once, at the end.
 */
export function peaceSentence(g, geo, x, pick) {
  const p = x?.peace, [, a, b] = x?.fact || [];
  if (!p || !a) return "";
  const set = tell(g, PEACE)[p.how] || tell(g, PEACE).terms, by = p.by || a, of = p.of || b;
  const kept = (p.kept || []).map((id) => placeOf(geo, id)), terms = p.terms?.length ? termsClause(g, geo, p.terms) : kept.length ? `${nameOf(geo, by)} keeps ${list(kept)}` : termPhrase(g, geo, { k: "white" });
  const home = (p.home || []).length && p.how !== "white" ? ` ${list(p.home.map((id) => placeOf(geo, id)))} ${p.home.length > 1 ? "go" : "goes"} back to ${voiceOf(g).tier === "old" ? "its lord" : "its owner"}.` : "";
  return said(g, pick(set, `peace:${a}:${b}`).replace(/\{a\}/g, nameOf(geo, a)).replace(/\{b\}/g, nameOf(geo, b)).replace(/\{by\}/g, nameOf(geo, by)).replace(/\{of\}/g, nameOf(geo, of)).replace("{terms}", terms)) + home;
}
/** Land that changes owner by the terms ({fact: ["ceded", of, by, n], ceded: [ids]}): "By the peace, Lublin passes from Poland to Russia." */
export function cededSentence(g, geo, x) {
  const [, of, by] = x?.fact || [], ids = x?.ceded || [];
  if (!of || !by) return "";
  const what = ids.length ? list(ids.map((id) => placeOf(geo, id))) : `${x.fact[3] || 1} province${(x.fact[3] || 1) > 1 ? "s" : ""}`;
  return said(g, `By the peace, ${what} ${ids.length > 1 ? "pass" : "passes"} from ${nameOf(geo, of)} to ${nameOf(geo, by)}${voiceOf(g).tier === "old" ? ", by right and by seal" : ", now by law as well as by arms"}.`);
}
/** A peace offered to the player with its terms ({offer: "peace", country, terms}): "Russia offers peace and asks that Russia keeps Lublin." */
export function offerSentence(g, geo, x) {
  const who = nameOf(geo, x.country), white = !(x.terms || []).some((t) => t.k !== "white");
  return said(g, white ? `${who} offers a white peace; the answer waits under Actions.` : `${who} offers peace on terms: ${termsClause(g, geo, x.terms)}. The answer waits under Actions.`);
}

// the answer to terms, from peaceAnswer's shape {ok, score, need, parts, why, terms, price}: {c} the side that answers
const ANSWER = {
  new: { yes: ["{c} would accept these terms today.", "{c} says it would sign on these terms."], no: ["{c} will not accept these terms: {why}.", "{c} refuses these terms: {why}."], white: ["{c} would make a white peace today.", "{c} would end the war with nothing won."] },
  old: { yes: ["{c} would swear to these terms today.", "{c} says it would set its seal to these terms."], no: ["{c} will not swear to these terms: {why}.", "{c} spurns these terms: {why}."], white: ["{c} would make a white peace today.", "{c} would end the war with nothing won."] },
};
/**
 * A peace answer in words, for the war sheet and the rule chat: yes or no, and why. The why is the answer's own
 * (war.js), or the sum in words: "the terms ask 6 more than the war score gives".
 */
export function answerSentence(g, geo, c, a, pick) {
  const set = tell(g, ANSWER), white = !(a.terms || []).some((t) => t.k !== "white");
  if (a.ok) return said(g, pick(white ? set.white : set.yes, `ans:${c}`).replace("{c}", nameOf(geo, c)));
  const over = (a.parts || []).find(([l]) => /terms ask/.test(l)), why = a.why || (over ? over[0].replace(/^the /, "the ") : `it needs ${a.need ?? 4} and the sum is ${a.score ?? 0}`);
  return said(g, pick(set.no, `ans:${c}`).replace("{c}", nameOf(geo, c)).replace("{why}", why.replace(/[.]$/, "")));
}
