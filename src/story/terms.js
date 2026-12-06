// SPDX-License-Identifier: AGPL-3.0-or-later
// War score and the terms of peace (story rules 13, ruling 180; plan capo-improve.md 1.2). Rules only: whole numbers.
// War score, -100 to 100 for each war, counted from one side, with its parts shown: each province it holds of the
// other's (2, or 10 for a capital: its worth, fixed the day it was taken), 2 for each clean win, -1 for each of its
// attacks thrown back, and 1 a point of the other side's weariness; less the same for the other side.
// Peace is proposed with terms from a fixed list, each priced in war score: white peace 0; keep a held province (its
// worth); take back land that was yours (half its worth, rounded up); five years of tribute (10, through pacts.js); end
// the loser's treaty with a named country (10); set free a country the loser holds whole (15). The side asked answers
// by its sum (war.js peaceAnswer): its weariness, +1 for every full ten points the asker's score exceeds the price, -1
// for every full ten it falls short, and +1 for another war to fight; it needs 4.
// Held land the terms do not name returns to its owner on the day of peace.
// The forced peace stands (ruling 138.7: weariness 6, three years or twelve provinces lost): the side ahead keeps held
// land, dearest first, up to its score, and the rest goes home. It binds the player.
// A country with every province held gives in at once: each country holding its land makes peace with it and keeps
// held land up to 100.
// The rules' own ask (a rival's, and the forced peace's): held land, dearest first, up to the score; else white peace.
import { weariness, WAR, endWar } from "./weary.js";
// no import of war.js or allies.js: war.js imports this file (tools/bundle.mjs takes no loop of imports)
// story rules 14 (ruling 182.4): a tempered country asks its temper's terms first (tempers.js termsFor)
import { termsFor } from "./tempers.js";
import { temperOf } from "./growth.js";
const startOwner = (g, geo, id) => g.start?.[id] || g.base?.[id] || geo?.place?.(id)?.country;

// years: how long a tribute set at a peace runs. Story rules 15: the pact itself carries it (pacts.js reads p.years), so the
// peace, the papers and the Promises ledger say the same five years; before, the pact ran pacts.js's ten.
export const TERMS = { white: 0, tribute: 10, cut: 10, free: 15, base: 2, capital: 10, most: 100, step: 10, years: 5 };
const KINDS = ["white", "keep", "back", "tribute", "cut", "free"];
const pair = (a, b) => [a, b].sort().join("|");
const warOf = (g, a, b) => g.wars.find((w) => w.pair === pair(a, b));
const nameOf = (geo) => (c) => geo?.name?.(c) || c;
const placeOf = (geo) => (id) => geo?.place?.(id)?.name || id;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What a province is worth in war score: 10 for a capital (its owner's home province), else 2. */
export function worthOf(g, geo, id) {
  const o = geo.owner(id), cap = geo.home?.(o); // the home province: geo.capital is a town's name on the page (names.js), never an id
  return cap === id ? TERMS.capital : TERMS.base;
}

/** A war's score from `a`'s side: {score, parts, a, b}, -100 to 100, parts positive for `a`. geo is only for names. */
export function warScore(g, a, b, geo) {
  const w = warOf(g, a, b), name = nameOf(geo), parts = [];
  if (!w) return { score: 0, parts, a, b };
  const side = (x, y, s) => {
    const held = Object.values(g.held || {}).filter((h) => h.by === x && h.of === y);
    if (held.length) parts.push([`${name(x)} holds ${plural(held.length, "province")} of ${name(y)}'s`, s * held.reduce((n, h) => n + h.worth, 0)]);
    const won = w.won?.[x] || 0, lost = w.lost?.[x] || 0, tired = weariness(g, y, x);
    if (won) parts.push([`${plural(won, "clean win")} for ${name(x)}`, s * 2 * won]);
    if (lost) parts.push([`${plural(lost, "attack")} by ${name(x)} thrown back`, -s * lost]);
    if (tired) parts.push([`${name(y)} weary ${tired} of ${WAR.most}`, s * tired]);
  };
  side(a, b, 1); side(b, a, -1);
  return { score: Math.max(-TERMS.most, Math.min(TERMS.most, parts.reduce((n, [, v]) => n + v, 0))), parts, a, b };
}

/** Every term `by` may ask of `of` today, priced: the peace table's rows. White peace first. */
export function termList(g, geo, by, of) {
  const out = [{ k: "white", by, of, price: 0 }];
  for (const [id, h] of Object.entries(g.held || {}).sort(([x], [y]) => (x < y ? -1 : 1))) {
    if (h.by !== by || h.of !== of) continue;
    out.push(startOwner(g, geo, id) === by ? { k: "back", by, of, id, price: Math.ceil(h.worth / 2) } : { k: "keep", by, of, id, price: h.worth });
  }
  if (!(g.pacts || []).some((p) => p.kind === "tribute" && p.a === by && p.b === of)) out.push({ k: "tribute", by, of, price: TERMS.tribute });
  for (const t of g.treaties) { const [x, y] = t.pair.split("|"); if ((x === of || y === of) && !t.pair.split("|").includes(by)) out.push({ k: "cut", by, of, with: x === of ? y : x, price: TERMS.cut }); }
  // a country `of` holds whole: it owns every province the map gives to a country that has none of its own
  const whole = new Map();
  for (const id of geo?.all || []) { const m = geo.place(id)?.country; if (m && m !== of && m !== by) whole.set(m, (whole.get(m) ?? true) && geo.owner(id) === of); }
  for (const [c, all] of [...whole].sort(([x], [y]) => (x < y ? -1 : 1))) if (all && !geo.holds(c)) out.push({ k: "free", by, of, with: c, price: TERMS.free });
  return out;
}
/** The price of a list of terms, in war score. */
export const priceOf = (terms) => (terms || []).reduce((n, t) => n + (t.price || 0), 0);
/** The rules' own ask: held land of `of`'s that `by` holds, dearest first, up to `most` (its score by default). [] is white peace. */
export function ruleTerms(g, geo, by, of, most = warScore(g, by, of, geo).score, { cap: capped = true } = {}) {
  const land = termList(g, geo, by, of).filter((t) => t.k === "keep" || t.k === "back").sort((x, y) => y.price - x.price || (x.id < y.id ? -1 : 1));
  const out = [], cap = capped ? landCap(g, geo, of) : Infinity;
  let left = most;
  for (const t of land) if (t.price <= left && out.length < cap) { out.push(t); left -= t.price; }
  return out;
}

/**
 * Story rules 14: the terms a country asks by rule when it is ahead. A tempered country asks in its temper's order
 * (land, tribute, or what was its own first), dearest first within each kind, while its score covers them, within the
 * cap; any other asks ruleTerms. The forced peace never asks these: it keeps held land only (ruling 138.7).
 * Returns the terms, with `why` (the temper's words) set on the list when a temper chose them.
 */
export function temperTerms(g, geo, by, of, most = warScore(g, by, of, geo).score) {
  const t = temperOf(g, by);
  if (!t) return ruleTerms(g, geo, by, of, most);
  const all = termList(g, geo, by, of).filter((x) => x.k !== "white"), r = termsFor(t, all.map((x, i) => ({ id: x.k, price: x.price, i })), most);
  const picked = r.asks.filter((x) => x.id !== "white").map((x) => all[x.i]), out = capTerms(g, geo, picked).terms;
  if (r.why && out.length) Object.defineProperty(out, "why", { value: r.why, enumerable: false });
  return out;
}

// ---- the cap (owner, "Cap at a third, then merge", amending ruling 180) ----
// No single peace, by terms, forced or by capitulation, cedes more than a third of the loser's land, rounded down and
// at least one province. Land named over the cap goes home, and the receipt and the peace table say so.
export const CAP_WORDS = "at most a third of its land may change hands at one peace";
/** How many provinces `of` may cede at one peace: a third of what it owns, rounded down, at least 1 (no limit without a map). */
export function landCap(g, geo, of) {
  const n = geo?.holds?.(of);
  return Number.isInteger(n) ? Math.max(1, Math.floor(n / 3)) : Infinity;
}
/** Terms within the cap: {terms, over}. Land terms past the cap, in the order given, are moved to `over`. */
export function capTerms(g, geo, terms) {
  const out = [], over = [], n = new Map();
  for (const t of terms || []) {
    if (t.k !== "keep" && t.k !== "back") { out.push(t); continue; }
    const k = n.get(t.of) || 0;
    if (k >= landCap(g, geo, t.of)) { over.push(t); continue; }
    n.set(t.of, k + 1); out.push(t);
  }
  return { terms: out, over };
}

/**
 * The forced peace (ruling 138.7 as amended by 180.5), as settleWars makes it: {due, by, of, terms, over, full, score}.
 * terms: what changes hands, within the cap of a third of the loser's land; over: held land its score would have kept
 * but the cap sends home; full: both. due: either side
 * is at weariness 6 on `date`. by: the side ahead on the war score ("" when even), of: the other. terms: by's ruleTerms,
 * held land dearest first up to its score ([] is a white peace). The war sheet may show it before it falls due.
 */
export function forcedPeace(g, geo, a, b, date = g.date) {
  const s = warScore(g, a, b).score, [by, of] = s > 0 ? [a, b] : s < 0 ? [b, a] : ["", ""];
  const full = by ? ruleTerms(g, geo, by, of, undefined, { cap: false }) : [], { terms, over } = capTerms(g, geo, full);
  return { due: weariness(g, a, b, date) >= WAR.most || weariness(g, b, a, date) >= WAR.most, by, of, terms, over, full, score: Math.abs(s) };
}

/** Terms as a move's detail: "keep:POL-3,tribute,cut:DEU". */
export const termsText = (terms) => (terms || []).filter((t) => t.k !== "white").map((t) => (t.k === "tribute" ? "tribute" : `${t.k}:${t.id || t.with}`)).join(",");
/** Terms from a move's detail, each checked against what `by` may ask of `of` today; anything else is dropped. */
export function readTerms(text, g, geo, by, of) {
  const may = termList(g, geo, by, of), out = [];
  for (const bit of String(text || "").split(/[,;]/).map((s) => s.trim()).filter(Boolean)) {
    const [k, arg = ""] = bit.split(":").map((s) => s.trim());
    const t = may.find((x) => x.k === k.toLowerCase() && x.k !== "white" && (x.id || x.with || "") === (k.toLowerCase() === "keep" || k.toLowerCase() === "back" ? geo.find?.(arg) || arg : arg.toUpperCase()));
    if (t && !out.includes(t)) out.push(t);
  }
  return capTerms(g, geo, out).terms; // the cap: land past a third of the loser's is not asked
}
/** Terms from a save or an offer: plain objects of the known kinds with whole prices. */
export const keepTerms = (v, isProvince, known) => (Array.isArray(v) ? v : []).filter((t) => t && KINDS.includes(t.k) && known(t.by) && known(t.of) && Number.isInteger(t.price) && t.price >= 0 && t.price <= TERMS.most
  && (t.k === "keep" || t.k === "back" ? isProvince(t.id) : t.k === "cut" || t.k === "free" ? known(t.with) : true)).slice(0, 40).map((t) => ({ k: t.k, by: t.by, of: t.of, ...(t.id ? { id: t.id } : {}), ...(t.with ? { with: t.with } : {}), price: t.price }));

/** One term in words: "keeps Lublin (2)". */
export function termWords(t, geo) {
  const name = nameOf(geo), place = placeOf(geo);
  const say = { white: () => "a white peace", keep: () => `${name(t.by)} keeps ${place(t.id)}`, back: () => `${name(t.by)} takes back ${place(t.id)}, once its own`, tribute: () => `${name(t.of)} pays ${name(t.by)} tribute for ${TERMS.years === 5 ? "five" : TERMS.years} years`, cut: () => `${name(t.of)} ends its treaty with ${name(t.with)}`, free: () => `${name(t.of)} sets ${name(t.with)} free` }[t.k]();
  return `${say} (${t.price})`;
}
/** A list of terms in words: "a white peace" when it is empty. */
export const termsWords = (terms, geo) => ((terms || []).filter((t) => t.k !== "white").map((t) => termWords(t, geo)).join("; ") || "a white peace");

/**
 * Make peace between `a` and `b` on `date`, on terms `by` gains from the other (`of`). how: "terms", "white", "forced" or
 * "capitulation". Terms no longer true (land no longer held) are dropped. Land named changes owner; held land not named
 * goes home; tribute, cut treaties and freed countries take effect; the war ends with its truce.
 * Returns {lines, kept, home, terms}: the receipt lines (the peace, and the land ceded when there is any).
 */
export function makePeace(g, geo, a, b, { terms = [], how = "terms", date = g.date, text = "" } = {}) {
  const name = nameOf(geo), place = placeOf(geo), score = warScore(g, a, b, geo).score;
  const keepOk = (t) => g.held?.[t.id]?.by === t.by && g.held[t.id].of === t.of;
  const valid = terms.filter((t) => [a, b].includes(t.by) && [a, b].includes(t.of) && t.by !== t.of && (t.k === "keep" || t.k === "back" ? keepOk(t) : t.k !== "white"));
  const { terms: done, over } = capTerms(g, geo, valid); // the cap: at most a third of the loser's land at one peace
  const kept = [], home = [];
  for (const t of done) {
    if (t.k === "keep" || t.k === "back") {
      const h = g.held[t.id];
      if (h.map === t.by) delete g.owners[t.id]; else g.owners[t.id] = t.by;
      delete g.held[t.id]; kept.push(t.id);
    } else if (t.k === "tribute") g.pacts = [...(g.pacts || []).filter((p) => !(p.kind === "tribute" && p.a === t.by && p.b === t.of)), { kind: "tribute", a: t.by, b: t.of, since: date, years: TERMS.years }];
    else if (t.k === "cut") g.treaties = g.treaties.filter((x) => x.pair !== pair(t.of, t.with));
    else if (t.k === "free") for (const id of geo?.all || []) if (geo.owner(id) === t.of && geo.place(id)?.country === t.with) delete g.owners[id];
  }
  for (const [id, h] of Object.entries(g.held || {})) if ([a, b].includes(h.by) && [a, b].includes(h.of)) { delete g.held[id]; home.push(id); }
  endWar(g, a, b, date);
  const by = done[0]?.by || (score > 0 ? a : score < 0 ? b : ""), of = by === a ? b : by === b ? a : "";
  const words = termsWords(done, geo), back = home.length ? `; ${plural(home.length, "held province")} ${home.length === 1 ? "goes" : "go"} home` : "";
  const capped = over.length ? `; ${CAP_WORDS}, so ${over.map((t) => place(t.id)).join(", ")} ${over.length === 1 ? "goes" : "go"} home` : "";
  const lines = [{ ok: true, text: `${text || `${name(a)} and ${name(b)}: make peace, ${words}${back}`}${capped}`, fact: ["peace", ...pair(a, b).split("|")], peace: { how, by, of, terms: done, price: priceOf(done), score, kept, home, ...(over.length ? { capped: over.map((t) => t.id) } : {}) } }];
  if (kept.length) lines.push({ ok: true, country: by, text: `${name(of)}: cedes ${kept.map(place).join(", ")} to ${name(by)} by the terms of the peace`, fact: ["ceded", of, by, kept.length], ceded: kept });
  lines.push(...leaveJoined(g, geo, date, [a, b]));
  return { lines, kept, home, terms: done };
}

/**
 * Story rules 15, after the beta-3 cold review (Capo 3; rulings 180 and 181): a partner that joined a war at a call
 * (allies.js answerCall, the war's `join`) fought it for its partner, so when the war it was called into ends in a peace,
 * it leaves too. The peace follows the war score, as the forced peace does (ruling 180.5): the side ahead keeps held
 * land, dearest first, up to its score, within the cap of a third; the rest goes home, and a truce follows. One step
 * only: nobody is called into a joined war, so its own peace calls this again and ends nothing more.
 * ended: the pair whose peace was just made; without it, every joined war whose caller is no longer at war with the
 * enemy ends (war.js settleWars, for a war ended another way, or a game saved under rules 15 before this).
 */
export function leaveJoined(g, geo, date = g.date, ended = null) {
  const name = nameOf(geo), out = [];
  for (const w of g.wars.slice()) {
    if (!w.join || !g.wars.includes(w)) continue;
    const caller = w.join, foe = w.pair.split("|").find((c) => c !== w.by), ally = w.by;
    if (!foe || foe === caller) continue;
    if (ended ? !(ended.includes(caller) && ended.includes(foe)) : warOf(g, caller, foe)) continue;
    const s = warScore(g, ally, foe, geo).score, [by, of] = s > 0 ? [ally, foe] : s < 0 ? [foe, ally] : ["", ""];
    const terms = by ? ruleTerms(g, geo, by, of, undefined, { cap: false }) : [];
    const p = makePeace(g, geo, ally, foe, { terms, how: "joined", date, text: `${name(ally)} and ${name(foe)}: ${name(ally)} joined the war at ${name(caller)}'s call, and with ${name(caller)} at peace it leaves it; the peace follows the war score: ${by ? `${termsWords(capTerms(g, geo, terms).terms, geo)}, as far as ${name(by)}'s score of ${Math.abs(s)} goes` : "a white peace, the score even"}; held land not named goes home` });
    out.push(...p.lines);
  }
  return out;
}

/** A country that has lost the last of its land: its wars, treaties and offers end. Returns its receipt line. */
export function fallen(g, geo, c) {
  g.wars = g.wars.filter((x) => !x.pair.split("|").includes(c));
  g.treaties = g.treaties.filter((t) => !t.pair.split("|").includes(c));
  g.offers = g.offers.filter((x) => x.from !== c);
  for (const [id, h] of Object.entries(g.held || {})) if (h.by === c) delete g.held[id];
  return { ok: true, text: `${nameOf(geo)(c)}: has lost the last of its land`, fact: ["fell", c] };
}
