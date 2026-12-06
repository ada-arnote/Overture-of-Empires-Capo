// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo's saves: what a game holds, how a save from the browser or a file is checked before use, and the small
// take-back records that stand in for whole copies.
import { MODES } from "./turn.js";
import { STANDING } from "./talk.js";
import { APPROACHES } from "./worldrules.js";
import { RULES } from "./check.js";
import { chronicleFrom } from "./chronicle.js";
import { keepMemory } from "./people.js";
// presets hook: a game may be played on an invented world
import { worldRef } from "./settings.js";
import { checkAlt } from "./overlay.js";
// round 3 hook: countries founded in play are countries of this game
import { keepLands } from "./polity.js";
// import hook: a game begun from an imported scenario keeps its credit, checked as a scenario's is
import { checkCredit } from "./scenarios.js";
// branches hook: restore points and branches live in the game (src/story/branches.js)
import { keepTree } from "./branches.js";
// story rules 13: held land and the terms of an offered peace
import { keepTerms } from "./terms.js";
// story rules 14: province development, ledgers, tempers and the year's record (develop.js, tempers.js; state.js writes them)
import { PROJECTS, keepGrowth } from "./develop.js";
import { keepTempers } from "./tempers.js";

// Older games are converted, never refused: nothing they hold needs the old rule, their turns keep the receipts
// they had, and every attack from the next turn on is made under these rules.
// The words for each older version; convertNote below says them.
const MORE8 = "From now on the deck of events is more than twice as large and each card is told in several ways, some cards lead to others over the following turns, your advisers argue their case and answer each other, actions written in your own words are read by the rules even with no AI, and a card you leave unanswered can no longer push your country into revolt.";
const MORE9 = "From now on each choice on a card is quoted in full words wherever it is told, the papers say two or three turns later whether an earlier answer worked or backfired, judged against how things were going before it, up to three orders written in one line are each read and confirmed, a card about the treasury goes to your treasurer, and when the succession is settled only the one passed over can be sent abroad.";
const MORE12 = "From now on a partner called to a war answers by a sum you can read, is asked again when its partner's first province falls, and has its treaty cut back if it refuses; attacks, cards and the world's pressure come by the calendar month, so a week's turn brings less and six months' more, with one push a month on each front and an enemy that rests after costly victories; a trade treaty needs warm relations, which a long pact or a shared enemy can bring, and a step up waits two years; and a demand weighs the partner who stands behind the country asked.";
const NOTE12 = `This game was saved under story rules 11. It has been brought up to date: its past turns keep the results they had. ${MORE12}`;
const MORE13 = "From now on a war is fought on fronts: your army's weight stands on each, on hold, press or main effort, and your generals place it until you set it yourself; a front that presses pushes once a month. A province taken is held, not owned, until a peace; each war keeps a score you can read; peace is asked with terms from a fixed list, each priced in that score, and held land the terms do not name goes home. Wars already under way are fought on fronts the generals place, and land taken before today stays as it was.";
const NOTE13 = `This game was saved under story rules 12. It has been brought up to date: its past turns keep the results they had. ${MORE13}`;
const MORE14 = "From now on each province has works and forts, and your treasury keeps coin behind its word: you may build works, a fort, a larger army or a fleet, each costing coin and taking months, and each year's income and upkeep are shown as a sum. An army raised and works grown lift your strength, by two at most; forts make a province harder to take. The leading countries have a temper and an aim, named on what they do. An ambition must be held for a time, the nations are ranked each year, the game has an age, and a government whose mandate stays rejected for two years falls. Every province starts from the map as it stands today, and every treasury from its word.";
const NOTE14 = `This game was saved under story rules 13. It has been brought up to date: its past turns keep the results they had. ${MORE14}`;
const NOTE11 = "This game was saved under rules version 10. It has been brought up to date: its past turns keep the results they had. From now on the story keeps a record the AI must obey: the dead and retired stay so, even past forty people, and no AI line can bring them back; promises made by pacts, tribute and some answers on cards are kept and settled by the rules; and a line of the AI's that names the dead as acting, or tells of war between countries bound by a pact when no move proposes it, is left out and listed under Left out.";
const NOTE10 = "This game was saved under rules version 9. It has been brought up to date: its past turns keep the results they had. From now on the papers wait two or three turns before they say whether an answer worked or backfired, and judge it against how things were going before it, not by its own effect alone.";
const NOTE9 = `This game was saved under rules version 8. It has been brought up to date: its past turns keep the results they had. ${MORE9}`;
const NOTE8 = `This game was saved under rules version 7. It has been brought up to date: its past turns keep the results they had. ${MORE8}`;
const NOTE7 = "This game was saved under rules version 6. It has been brought up to date: its past turns keep the results they had. From now on the rules may set an event before you with two or three choices, your advisers age and may retire, die or scheme, the council can be formed without an AI, and each year ends with a paragraph in the chronicle.";
const NOTE6 = "This game was saved under rules version 5. It has been brought up to date: its past turns keep the results they had. From now on a defence or alliance treaty wants the last treaty to be a year old and counts the pledges already given, the rules may press your country (a demand, a border incident, a pact against you, unrest), a partner at war may call you to arms, and a country that loses its last land is over.";
const NOTE5 = "This game was saved under rules version 4. It has been brought up to date: its past turns keep the results they had. From now on other countries bind each other by pacts of non-aggression and tribute and answer their own unrest by rule, two small neighbours of a great power agree to a pact more readily, and a rising left a year unanswered may found a new country.";
const olderNote = (s) => (s && typeof s === "object" && s.rules !== RULES ? s.rules === 10 ? NOTE11 : s.rules === 9 ? NOTE10 : s.rules === 8 ? NOTE9 : s.rules === 7 ? `${NOTE8} ${MORE9}` : s.rules === 6 ? `${NOTE7} ${MORE8} ${MORE9}` : s.rules === 5 ? NOTE6 : s.rules === 4 ? NOTE5 : "This game was saved under older rules. It has been brought up to date: its past turns keep the results they had. From now on countries keep relations and answer treaties and peace by rule, wars end by rule when both sides are worn out, a country's might changes with its land and its wars, and the story keeps a chronicle, people and open threads." : "");
/** The plain words for a game converted from older rules, or "" when it needs none. Each note tells what its next version changed, as before. */
export const convertNote = (s) => (s && typeof s === "object" && s.rules !== RULES ? (s.rules === 13 ? NOTE14 : s.rules === 12 ? `${NOTE13} ${MORE14}` : s.rules === 11 ? `${NOTE12} ${MORE13} ${MORE14}` : olderNote(s)) : "");

/** A game saved before some part existed gets that part empty. */
// story rules 12: a game saved before it knew the day it began takes its first turn's day, or its date today
export const mendGame = (s) => ({ wars: [], treaties: [], offers: [], chats: [], counsel: [], council: null, standing: STANDING[s.mode] || 5, facts: [], might: {}, edits: [], sandbox: false, orders: [], rel: {}, word: {}, truce: {}, people: [], threads: [], branch: 0, ...s, opened: s.opened || (s.log || []).find((t) => t && t.turn === 1)?.from || s.date, start: s.start || startOf(s), chron: s.chron || chronicleFrom(s.log || [], s.turn || 1), rules: RULES });
// A game saved before land was counted from its start: a country of the player's own began with the land it holds.
const startOf = (s) => Object.fromEntries(Object.entries(s.owners || {}).filter(([, c]) => s.custom && c === s.custom.code));
/**
 * The player's orders by card, each tied to the action that asked for it: an attack {text, verb, target, seat,
 * approach}, or a treaty or peace with a country {text, verb, target, detail}.
 */
const ORDERS = ["ATTACK", "TREATY", "PEACE", "PACT", "WAR", "BREAK", "CALL", "POSTURE", "BUILD"], KINDS = ["trade", "defence", "alliance"], POSTURE = ["hold", "press", "main", "generals"];
// story rules 13: a peace order's own terms, as terms.js termsText writes them
const TERMS_TEXT = /^(?:(?:keep|back|cut|free):[A-Za-z0-9_-]{1,40}|tribute)(?:,(?:(?:keep|back|cut|free):[A-Za-z0-9_-]{1,40}|tribute)){0,19}$/;
const detailOf = (o, known) => (KINDS.includes(o.detail) || (o.verb === "CALL" && known(o.detail)) || (o.verb === "POSTURE" && POSTURE.includes(o.detail)) || (o.verb === "PEACE" && TERMS_TEXT.test(o.detail || "")) || (o.verb === "BUILD" && Object.hasOwn(PROJECTS, o.detail || "")) ? o.detail : "");
// story rules 14: a project ordered: works or a fort in a province, the army or a fleet for the country
const buildOk = (o, isProvince, known) => Object.hasOwn(PROJECTS, o.detail || "") && (o.detail === "works" || o.detail === "fort" ? isProvince(o.target) : known(o.target));
const keepOrders = (v, isProvince, known) => (Array.isArray(v) ? v : []).map((o) => ({ ...o, verb: ORDERS.includes(o?.verb) ? o.verb : "ATTACK" }))
  .filter((o) => typeof o.text === "string" && typeof o.target === "string" && (o.verb === "ATTACK" ? isProvince(o.target) : o.verb === "BUILD" ? buildOk(o, isProvince, known) : known(o.target)))
  .map((o) => (o.verb === "ATTACK" ? { text: o.text, verb: o.verb, target: o.target, seat: typeof o.seat === "string" ? o.seat : "", approach: APPROACHES[o.approach] ? o.approach : "steady" } : { text: o.text, verb: o.verb, target: o.target, detail: detailOf(o, known) })); // story rules 12: a call names its war; 13: a posture, a peace's terms
const pairOk = (p, known) => typeof p === "string" && p.split("|").length === 2 && p.split("|").every(known);
/** Relations from a save: only pairs of countries on the map, whole numbers from -3 to 3, each with its date. */
const keepRel = (v, known) => Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter(([p, r]) => pairOk(p, known) && Array.isArray(r) && Number.isInteger(r[0]) && r[0] >= -3 && r[0] <= 3 && r[0] !== 0 && DATE.test(r[1] || "")).map(([p, r]) => [p, [r[0], r[1]]]));
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/**
 * Story rules 14: the growth blocks and the year's record, each checked; a part a save does not have stays absent (lane B's
 * startGrowth makes the blocks on the first turn). Names as docs/plans/rules14-api.md gives them.
 */
export function keepYear(s, isProvince, known) {
  const obj = (v) => v && typeof v === "object" && !Array.isArray(v), int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi, out = {};
  if (obj(s.dev) || obj(s.ledgers)) Object.assign(out, keepGrowth(s, isProvince, known));
  if (s.tempers !== undefined) out.tempers = keepTempers(s.tempers, known);
  if (s.grown !== undefined) out.grown = /^\d{4}-\d{2}$/.test(s.grown || "") ? s.grown : undefined;
  // the age's first day is `start` (state.js) or `from` (the screen's Begin); either is kept
  if (s.age !== undefined) { const at = s.age?.start ?? s.age?.from; out.age = obj(s.age) && DATE.test(at || "") && [10, 25, 50, null].includes(s.age.years) ? { ...(s.age.start ? { start: at } : { from: at }), years: s.age.years } : undefined; }
  // the year's standing table (score.js yearStanding) and each country's last year (develop.js yearOf), as the screen reads them
  const parts = (v) => (Array.isArray(v) ? v : []).filter((p) => Array.isArray(p) && typeof p[0] === "string" && Number.isInteger(p[1])).slice(0, 12).map(([l, n]) => [l.slice(0, 40), n]);
  if (s.ranked !== undefined) out.ranked = obj(s.ranked) && Array.isArray(s.ranked.table) ? { table: s.ranked.table.filter((r) => Array.isArray(r) && known(r[0]) && Number.isInteger(r[1]) && Number.isInteger(r[2])).map(([c, n, k]) => [c, n, k]), parts: Object.fromEntries(Object.entries(obj(s.ranked.parts) ? s.ranked.parts : {}).filter(([c]) => known(c)).map(([c, p]) => [c, parts(p)])) } : undefined;
  if (s.years !== undefined) out.years = obj(s.years) ? Object.fromEntries(Object.entries(s.years).filter(([c, y]) => known(c) && obj(y) && obj(y.sum) && Number.isInteger(y.coin) && int(y.step, 0, 4)).map(([c, y]) => [c, { sum: { income: y.sum.income | 0, upkeep: y.sum.upkeep | 0, net: y.sum.net | 0, parts: parts(y.sum.parts) }, coin: Math.max(0, Math.min(20, y.coin)), step: y.step }])) : undefined;
  if (s.fall !== undefined) out.fall = s.fall === false ? false : s.fall === true ? true : undefined; // absent or true: on
  if (s.mandates !== undefined) out.mandates = (Array.isArray(s.mandates) ? s.mandates : []).filter((n) => int(n, 0, 4)).slice(-2);
  if (s.rank !== undefined) {
    const r = s.rank, lean = obj(r?.lean) ? { on: !!r.lean.on, why: String(r.lean.why || "").slice(0, 80), pact: int(r.lean.pact, 1, 4) ? r.lean.pact : 1, fear: int(r.lean.fear, 0, 3) ? r.lean.fear : 0 } : undefined;
    out.rank = obj(r) && /^\d{4}$/.test(String(r.year || "")) && int(r.rank, 1, 999) && int(r.of, 1, 999) && Number.isInteger(r.total) ? { year: String(r.year), rank: r.rank, of: r.of, total: r.total, parts: (Array.isArray(r.parts) ? r.parts : []).filter((p) => Array.isArray(p) && typeof p[0] === "string" && Number.isInteger(p[1])).slice(0, 12).map(([l, n]) => [l.slice(0, 40), n]), ...(lean ? { lean } : {}) } : undefined;
  }
  if (s.reckoned !== undefined) out.reckoned = obj(s.reckoned) && Number.isInteger(s.reckoned.turn) && DATE.test(s.reckoned.date || "") ? { turn: s.reckoned.turn, date: s.reckoned.date } : undefined;
  if (s.fell !== undefined) out.fell = (Array.isArray(s.fell) ? s.fell : []).filter((f) => f && DATE.test(f.date || "") && typeof f.mode === "string").slice(-12).map((f) => ({ date: f.date, mode: f.mode.slice(0, 12) }));
  if (s.build !== undefined) out.build = obj(s.build) && Object.hasOwn(PROJECTS, s.build.kind) && (!s.build.id || isProvince(s.build.id)) ? { kind: s.build.kind, ...(s.build.id ? { id: s.build.id } : {}), text: String(s.build.text || "").slice(0, 200) } : undefined;
  return out;
}
const keepChron = (c) => (c && typeof c === "object" && Array.isArray(c.eras) && Array.isArray(c.turns) && [...c.eras, ...c.turns].every((x) => x && typeof x === "object" && Array.isArray(x.f)) ? { eras: c.eras.slice(-12), turns: c.turns.slice(-12) } : null);

/**
 * A save checked before anything uses it: the game it describes, or null when it is not one.
 * isProvince(id) and isCountry(code) answer for the map. Parts that do not fit the map are dropped, not trusted.
 */
export function checkSave(s, isProvince, isCountry) {
  if (!s || typeof s !== "object" || s.v !== 1 || typeof s.player !== "string" || (s.world && !worldRef(s.world))) return null;
  if (!(isCountry(s.player) || s.custom?.code === s.player || (s.alt?.lands && Object.hasOwn(s.alt.lands, s.player))) || !MODES[s.mode]) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date || "") || !Number.isInteger(s.turn) || s.turn < 1 || typeof s.seed !== "string") return null;
  // a game in a world of its own (an alternate history) keeps that world and the borders it began from
  const alt = checkAlt(s.alt, isCountry, isProvince), fits = ([id, c]) => isProvince(id) && known(c);
  const lands = keepLands(s, isProvince), known = (c) => isCountry(c) || c === s.custom?.code || (!!alt && Object.hasOwn(alt.lands, c)) || Object.hasOwn(lands, c), list = (v) => (Array.isArray(v) ? v : []);
  const owners = Object.fromEntries(Object.entries(s.owners && typeof s.owners === "object" ? s.owners : {}).filter(([id, c]) => isProvince(id) && known(c)));
  const council = s.council && typeof s.council === "object" && s.council.seats && typeof s.council.seats === "object" ? { trusted: null, ...s.council, former: list(s.council.former) } : null;
  const log = list(s.log).filter((t) => t && typeof t === "object"), word = Object.fromEntries(Object.entries(s.word && typeof s.word === "object" ? s.word : {}).filter(([c, d]) => known(c) && DATE.test(d || "")));
  const dated = (v) => Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter(([p, d]) => pairOk(p, known) && DATE.test(d || "")));
  const land = (v) => (v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([id, c]) => isProvince(id) && known(c))) : null);
  const offers = list(s.offers).filter((o, i, all) => o && known(o.from) && typeof o.kind === "string" && DATE.test(o.date || "") && all.findIndex((x) => x && x.from === o.from && x.kind === o.kind) === i)
    .map((o) => (o.terms !== undefined ? { ...o, terms: keepTerms(o.terms, isProvince, known) } : o)); // story rules 13
  // story rules 13: land held in war, each entry checked against the map
  const held = Object.fromEntries(Object.entries(s.held && typeof s.held === "object" ? s.held : {}).filter(([id, h]) => isProvince(id) && h && known(h.by) && known(h.of) && h.by !== h.of && DATE.test(h.since || "") && Number.isInteger(h.worth) && h.worth >= 1 && h.worth <= 20 && typeof h.map === "string")
    .map(([id, h]) => [id, { by: h.by, of: h.of, since: h.since, worth: h.worth, map: h.map }]));
  return mendGame({ ...s, ...(s.credit !== undefined ? { credit: checkCredit(s.credit) || undefined } : {}), ...(s.world ? { world: worldRef(s.world) } : {}), ...(alt ? { alt, base: Object.fromEntries(Object.entries(s.base && typeof s.base === "object" ? s.base : {}).filter(fits)) } : { alt: undefined, base: undefined }), ...(Object.keys(lands).length ? { lands } : s.lands !== undefined ? { lands: undefined } : {}), owners, ...(s.voice !== undefined ? { voice: s.voice && typeof s.voice === "object" && !Array.isArray(s.voice) ? s.voice : undefined } : {}), ...(s.held && typeof s.held === "object" ? { held } : s.held !== undefined ? { held: undefined } : {}), log, wars: list(s.wars), treaties: list(s.treaties), offers, chats: list(s.chats), counsel: list(s.counsel), facts: list(s.facts), edits: list(s.edits), council, actions: list(s.actions).filter((a) => typeof a === "string"), orders: keepOrders(s.orders, isProvince, known),
    rel: keepRel(s.rel, known), word, truce: dated(s.truce), ...(s.warmed !== undefined ? { warmed: dated(s.warmed) } : {}), opened: DATE.test(s.opened || "") ? s.opened : undefined, clock: DATE.test(s.clock || "") ? s.clock : undefined, ...keepMemory(s, known), start: land(s.start) || startOf({ ...s, owners: { ...(alt && s.base && typeof s.base === "object" ? Object.fromEntries(Object.entries(s.base).filter(fits)) : {}), ...owners } }), branch: Number.isInteger(s.branch) && s.branch > 0 ? s.branch : 0, ...(s.tree !== undefined ? { tree: keepTree(s.tree) } : {}), chron: keepChron(s.chron) || chronicleFrom(log, s.turn), ...keepYear(s, isProvince, known) });
}

// A take-back record is the game without its log (the log only grows; the record keeps its length), so twenty of
// them cost about what one whole copy used to. Each says what it takes back.
// Nor does it carry the borders an alternate world began from: they never change, so the game in hand lends them back.
// Nor its restore points and branches (g.tree): a take-back keeps the tree the game has now.
export const snapGame = (g, why) => { const { log, base, tree, ...rest } = g; void base; void tree; return { ...structuredClone(rest), logLength: log.length, why }; };
/** The game a record stands for, given the log as it is now. */
// The log keeps at most sixty turns, so its length alone cannot say where a record ends: turns carry their number.
export const restoreGame = (rec, log) => { const { logLength, why, ...rest } = rec; void why; return mendGame({ ...rest, log: log.every((t) => t.turn) ? log.filter((t) => t.turn < rest.turn) : log.slice(0, logLength) }); };
/**
 * Take a game back to a record. When a turn being taken back had a check settled in it (an attack), the game moves
 * to a new numbered line: every later check draws fresh numbers, so a roll that was seen cannot be planned around,
 * and the chronicle says the turn was played again. The line number never goes down.
 */
export function takeBack(g, rec) {
  const back = restoreGame(rec, g.log), settled = g.log.some((t) => !back.log.includes(t) && (t.receipt || []).some((x) => x.check || x.mission)); // missions hook: a settled mission counts as a settled check
  return { ...back, ...(g.base ? { base: g.base } : {}), ...(g.tree ? { tree: g.tree } : {}), branch: (g.branch || 0) + (settled ? 1 : 0), retold: g.retold || 0 };
}
/** Take-back records from a save, the malformed ones left out. */
export const keptRecords = (k) => (Array.isArray(k?.past) ? k.past.filter((r) => r && typeof r === "object" && Number.isInteger(r.logLength)).slice(-20) : []);
