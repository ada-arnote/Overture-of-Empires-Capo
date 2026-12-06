// SPDX-License-Identifier: AGPL-3.0-or-later
// Wars that end, and strength that changes. Rules only: whole numbers, no chance, no AI.
// Weariness, 0 to 6, for each side of a war: one point for every six months it has run, and one for every two
// provinces lost in it.
// Peace gets an answer, as treaties do. Story rules 13 (ruling 180): peace is proposed with terms from a fixed list,
// each priced in war score (terms.js). The side asked adds up a score and says it: its weariness, +1 for every full ten
// points the asker's war score exceeds the price of what it asks, -1 for every full ten it falls short, +1 for every
// province between the two in land taken, at most +3, either way, and +1 when it has another war to fight. It needs 4.
// Held land the terms do not name goes home. (Before story rules 13 the terms were always "each keeps the land it holds".)
// At the end of every turn, whatever the AI wrote: in a war between two other countries the side ahead asks its own
// terms (held land, dearest first, up to its score) when it is itself ready to stop on them (its own sum, as if the
// other side had offered them: both sides ready, as before story rules 13; tuned in the harness, it keeps the median
// war in 8 to 30 months), and the side behind asks a white peace if those are refused; a
// country at war with the player offers its own terms when it would take them itself; and when either side reaches
// weariness 6 the rules make peace, for anyone: the side ahead keeps held land up to its score (ruling 138.7, as
// amended by 180.5). A truce of two years follows every peace: war between the two is refused.
// Strength: a country's might in a check is its might from the table, less one while its weariness is 3 or more,
// less one once it has lost a third of the land it began the game with, plus one once it has gained a third. Still
// 1 to 10, and shown with its parts. Story rules 14 (ruling 182.3): plus one a level of army raised, and one once its
// works have grown by half since the start, the parts above the table together never more than 2 (develop.js).
import { monthsApart, relate } from "./relations.js";
// the war's clock lives in weary.js, so terms.js can read it without a loop of imports (tools/bundle.mjs needs none)
import { WAR, endWar, weariness } from "./weary.js";
export { WAR, endWar, weariness } from "./weary.js";
import { forcedPeace, leaveJoined, makePeace, priceOf, termsWords, temperTerms, warScore } from "./terms.js";
// story rules 14 (ruling 182.3): an army raised and works grown lift strength above the table, by 2 at most
import { mightParts, mightRoom } from "./develop.js";
import { worksNow } from "./growth.js";

// Invented numbers for a fiction, from 1 to 10. Countries not listed get 2, or 3 if they hold twelve provinces or more.
export const MIGHT = {
  USA: 10, CHN: 9, RUS: 9, IND: 8, GBR: 7, FRA: 7, DEU: 7, JPN: 7, KOR: 6, TUR: 6, ISR: 6, PAK: 6, IRN: 6, BRA: 6, ITA: 6, UKR: 5,
  EGY: 5, SAU: 5, AUS: 5, CAN: 5, IDN: 5, POL: 5, ESP: 5, VNM: 5, PRK: 5, TWN: 5, MEX: 4, THA: 4, ARG: 4, COL: 4, CHL: 4, ZAF: 4,
  NGA: 4, ETH: 4, DZA: 4, MAR: 4, IRQ: 4, GRC: 4, SWE: 4, NOR: 4, NLD: 4, KAZ: 4, PHL: 4, MYS: 4, SGP: 4, ARE: 4, FIN: 4, BLR: 3,
  PER: 3, VEN: 3, CUB: 3, SYR: 3, UZB: 3, MMR: 3, BGD: 3, NZL: 3, BEL: 3, CHE: 3, AUT: 3, PRT: 3, ROU: 3, CZE: 3, HUN: 3, AZE: 3,
  ARM: 2, GEO: 2, BOL: 2, ECU: 2, PRY: 2, URY: 2,
};
// the Game Master may set a country's might; otherwise the table, then size
export const mightOf = (geo, c) => geo.might?.(c) ?? MIGHT[c] ?? (geo.holds(c) >= 12 ? 3 : 2);

// The map a game was last played on, so the turn's end (settleWars, called by turn.js with names only) can name land and
// count capitals. Set by worldrules.js applyMoves; never saved.
const GEO = new WeakMap();
export const useGeo = (g, geo) => { GEO.set(g, geo); };
const pair = (a, b) => [a, b].sort().join("|");
const signed = (n) => (n > 0 ? `+${n}` : `${n}`);
const warOf = (g, a, b) => g.wars.find((w) => w.pair === pair(a, b));
const took = (w, c) => w.took?.[c] || 0;
const foes = (g, c) => g.wars.filter((w) => w.pair.split("|").includes(c)).map((w) => w.pair.split("|").find((x) => x !== c));

/** Count one province taken in a war, for the war's score. */
export function countTaken(g, by, from) { const w = warOf(g, by, from); if (w) w.took = { ...(w.took || {}), [by]: took(w, by) + 1 }; }

/** A country's weariness: that of the war that has worn it most. */
export const wearyOf = (g, c, date = g.date) => Math.max(0, ...foes(g, c).map((f) => weariness(g, c, f, date)));

/** The land a country began the game with: what the map gives it, as changed by the game's starting world. */
function landAtStart(g, geo, c) {
  let n = geo.holds(c);
  for (const [id, o] of Object.entries(g.owners)) n += (geo.place(id).country === c) - (o === c);
  for (const [id, o] of Object.entries(g.start || {})) n += (o === c) - (geo.place(id).country === c);
  return n;
}

/** A country's strength now: {base, parts: [[label, value]], might}, might from 1 to 10. */
export function strength(g, geo, c) {
  const base = mightOf(geo, c), parts = [], now = geo.holds(c), was = landAtStart(g, geo, c);
  if (wearyOf(g, c) >= WAR.slow) parts.push(["weary of war", -1]);
  if (was > 0 && now * 3 <= was * 2) parts.push(["a third of its land lost", -1]);
  if (was > 0 && now * 3 >= was * 4) parts.push(["a third more land than it began with", 1]);
  if (g.sabot?.[c] > g.date) parts.push(["sabotaged", -1]); // missions hook: a year, from missions.js
  const l = g.ledgers?.[c]; // story rules 14: the army raised and the works grown, within what the parts above leave
  if (l) parts.push(...mightParts({ army: l.army, works: worksNow(g, geo, c), worksStart: l.worksStart }, mightRoom(parts)));
  return { base, parts, might: Math.max(1, Math.min(10, base + parts.reduce((s, [, n]) => s + n, 0))) };
}
export const strengthOf = (g, geo, c) => strength(g, geo, c).might;
/** Strength in words: "might 4 (5 by the table, weary of war -1)". */
export const strengthLine = (s) => `might ${s.might}${s.parts.length ? ` (${s.base} by the table, ${s.parts.map(([l, n]) => `${l} ${signed(n)}`).join(", ")})` : ""}`;

/**
 * Whether `to` would make peace with `from` on the terms `from` asks, and why: {ok, score, need, parts, why, terms,
 * price, war}. terms: what either side gains (terms.js), [] for a white peace. price: what the terms cost `from`, net
 * (what it gains less what it gives). war: `from`'s war score. Call as (g, from, to, date, terms) or (g, from, to, {date, terms}).
 */
export function peaceAnswer(g, from, to, date = g.date, terms = []) {
  if (date && typeof date === "object") ({ date = g.date, terms = [] } = date);
  const w = warOf(g, from, to), tired = weariness(g, to, from, date), parts = [];
  if (tired) parts.push([`weary of war ${tired} of ${WAR.most}`, tired]);
  // today's sum (story rules 4 to 12): +1 a province of lead in land taken either way, at most 3
  const net = w ? took(w, to) - took(w, from) : 0;
  if (net > 0) parts.push([`it is ${net} ahead in land taken`, Math.min(WAR.lead, net)]);
  if (net < 0) parts.push([`it is ${-net} behind and losing land`, Math.min(WAR.lead, -net)]);
  const s = w ? warScore(g, from, to).score : 0, price = priceOf(terms.filter((t) => t.by === from)) - priceOf(terms.filter((t) => t.by === to)), d = s - price, k = Math.trunc(d / TERM_STEP);
  if (k) parts.push([price ? `the terms ask ${Math.abs(d)} ${d > 0 ? "less" : "more"} than the war score of ${s}` : `the asker is ${Math.abs(s)} ${s > 0 ? "ahead" : "behind"} on the war score`, k]);
  if (foes(g, to).length > 1) parts.push(["another war to fight", 1]);
  const score = parts.reduce((n, [, v]) => n + v, 0);
  return { ok: !!w && score >= WAR.need, score, need: WAR.need, parts, why: `${parts.map(([l, n]) => `${l} ${signed(n)}`).join(", ") || "no reason yet to stop"}: ${score}, needing ${WAR.need}`, terms, price, war: s };
}
const TERM_STEP = 10;

// ---- one clock (story rules 12, ruling 181.4): what counts by the month counts by the calendar month ----
// Attacks, cards, pressure and the rivals' draws are counted by the calendar month, not by the turn, so the length of a
// turn does not change the pace of a war. Whole numbers only, never a Date, so dates before the year 1000 still work.
const pad = (v, w) => String(v).padStart(w, "0");
/** A date some whole months on, the day kept but never past the 28th, so every month has it. */
export function plusMonths(iso, n) {
  const [y, m, d] = iso.split("-").map(Number), k = y * 12 + (m - 1) + n;
  return `${pad(Math.floor(k / 12), 4)}-${pad((k % 12) + 1, 2)}-${pad(Math.min(d, 28), 2)}`;
}
/**
 * The calendar months a stretch of time crosses: "YYYY-MM" for each month whose first day falls after `from` and on
 * or before `to`. A monthly turn crosses one, a weekly turn one in about four, a turn of six months six. Every day
 * belongs to one turn only, so no month is counted twice. Cards (events.js), pressure and crises draw once for each.
 */
export function monthsIn(from, to) {
  const out = [];
  let [y, m] = from.split("-").map(Number);
  for (;;) { m++; if (m > 12) { m = 1; y++; } const first = `${pad(y, 4)}-${pad(m, 2)}-01`; if (first > to) return out; out.push(first.slice(0, 7)); }
}
/** A month's name in every draw: "2027-03", or "2027-03b1" on a line played again after a take-back. */
export const monthKey = (g, ym) => (g.branch ? `${ym.slice(0, 7)}b${g.branch}` : ym.slice(0, 7));
/** The last day of a turn from its length in months (as turn.js counts it), to the day for any turn a week or longer. */
export function stopOf(from, months = 1) {
  const [y, m, d] = from.split("-").map(Number), t = new Date(Date.UTC(2000, m - 1, d)) ;
  t.setUTCFullYear(y);
  t.setUTCDate(t.getUTCDate() + Math.max(1, Math.round(months * 30.44)));
  return `${pad(t.getUTCFullYear(), 4)}-${pad(t.getUTCMonth() + 1, 2)}-${pad(t.getUTCDate(), 2)}`;
}

/** Whether a truce stands between two countries on the game's date, and until when ("" when none). */
export function truceUntil(g, a, b) {
  const at = g.truce?.[pair(a, b)];
  if (!at || monthsApart(at, g.date) >= WAR.truce) return "";
  return `${String(Number(at.slice(0, 4)) + WAR.truce / 12).padStart(4, "0")}${at.slice(4, 7)}`;
}

/**
 * The end of a turn, on its last day: wars end by rule where the rules say they do, and truces run out.
 * Returns receipt lines, each one sentence; a peace carries its fact for relations and the chronicle.
 */
export function settleWars(g, to, name, geo = GEO.get(g)) {
  const lines = [], rose = new Set(), me = g.mode === "citizen" ? "" : g.player, G = geo ? { ...geo, name } : { name, owner: (id) => g.owners?.[id] || "", place: () => null };
  const told = (list) => { for (const l of list) if (l.fact?.[0] === "peace") relate(g, l.fact, rose); lines.push(...list); };
  const peace = (a, b, opts) => { const p = makePeace(g, G, a, b, { date: to, ...opts }); told(p.lines); return p; };
  told(leaveJoined(g, G, to)); // beta-3 review (Capo 3): a war joined at a call whose caller is at peace ends
  for (const w of g.wars.slice()) {
    if (!g.wars.includes(w)) continue; // ended by another war's peace this turn (a partner that joined at a call leaves)
    const [a, b] = w.pair.split("|"), wa = weariness(g, a, b, to), wb = weariness(g, b, a, to), s = warScore(g, a, b).score;
    const [ahead, behind] = s > 0 ? [a, b] : s < 0 ? [b, a] : ["", ""];
    const forced = forcedPeace(g, G, a, b, to);
    if (forced.due) {
      // ruling 138.7, as amended by 180.5: the side ahead keeps held land, dearest first, up to its score
      const terms = forced.full; // makePeace applies the cap of a third and says so
      peace(a, b, { terms, how: "forced", text: `${name(a)} and ${name(b)}: worn out by their war (weariness ${wa} and ${wb} of ${WAR.most}), they stop by rule: ${ahead ? `${termsWords(forced.terms, G)}, as far as ${name(ahead)}'s war score of ${Math.abs(s)} goes` : "a white peace, the war score even"}; held land not named goes home` });
      continue;
    }
    if (a === me || b === me) {
      // the foe offers its own terms when it would take them itself (its answer if the player asked them)
      const foe = a === me ? b : a, terms = foe === ahead ? temperTerms(g, G, foe, me) : [], ans = peaceAnswer(g, me, foe, { date: to, terms });
      if (ans.ok && !g.offers.some((o) => o.from === foe && o.kind === "peace")) { g.offers.push({ from: foe, kind: "peace", date: to, terms }); lines.push({ ok: true, country: foe, text: `${name(foe)}: offers you peace by rule, ${termsWords(terms, G)} (${ans.why}); accept it from your actions`, offer: "peace", terms }); }
      continue;
    }
    // the side ahead asks its own terms; refused, the side behind asks a white peace; with the score even, either may
    if (ahead) {
      const terms = temperTerms(g, G, ahead, behind), x = peaceAnswer(g, ahead, behind, { date: to, terms }), mine = peaceAnswer(g, behind, ahead, { date: to, terms });
      if (x.ok && mine.ok) { peace(a, b, { terms, how: terms.length ? "terms" : "white", text: `${name(ahead)} and ${name(behind)}: make peace by rule, ${termsWords(terms, G)} (${name(behind)}: ${x.why}); held land not named goes home` }); continue; }
    }
    const [p, q] = ahead ? [behind, ahead] : [a, b], y = peaceAnswer(g, p, q, to), z = ahead ? { ok: false } : peaceAnswer(g, q, p, to);
    if (y.ok || z.ok) peace(a, b, { how: "white", text: `${name(p)} and ${name(q)}: make a white peace by rule (${y.ok ? `${name(q)}: ${y.why}` : `${name(p)}: ${z.why}`}); held land goes home` });
  }
  for (const [k, at] of Object.entries(g.truce || {})) if (monthsApart(at, to) >= WAR.truce) delete g.truce[k];
  return lines;
}
