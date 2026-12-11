// SPDX-License-Identifier: AGPL-3.0-or-later
// Destiny (ruling 186 as amended; docs/plans/hero-mode.md option C, stage H1: the spine). A story style, not a
// difficulty: chosen once when a Capo game begins, shown on the save's label, never switched in a running game.
// Under Destiny the rules keep an arc for the protagonist (in Nation play the leader seat; in Leader and Citizen play
// the person played). Rules only: nothing here is asked of an AI, and an AI is never told it can change it.
//
// The arc clock. Seven acts, each a window that opens on the state, not on a date, and only after the act before has
// run at least DESTINY.least months: the call, the rise, the rival, the ordeal, the low point, the comeback, the
// legacy. A failure (a government's fall, the armour spent, land ceded for good) sends the arc to the low point from
// the rise, the rival, the ordeal or the comeback.
// The counters. bond, feud, shame and resolve, 0 to 9, moved by fixed tests on the turn's receipt (TESTS below), at
// most 2 a turn each, every move on the receipt with its parts.
// The leader seat. The protagonist has an age, drawn from the seed; once a year the rules draw for their death, as
// lives.js does for the council. A death passes the arc to the heir, with a beat on the receipt: the act carries on,
// the bond is the heir's own to make again.
// Armour. Off unless chosen at the start: DESTINY.armour charges, each turning a fatal blow (the protagonist's death,
// or the government's fall) into a costly setback on the receipt: stability a step down and shame +1, and a fall's
// own costs (a year's income and the ambition's clock in Nation play) still paid.
// Destiny off: a game has no `destiny` block, every function here returns at once, and the game is exactly as before.
import { draw100, hash32 } from "./line.js";
import { monthsApart } from "./relations.js";
import { nameFor } from "./names.js";
import { remember } from "./events.js";
import { REACH, genreOf, keepGenre, keepReach } from "./genres.js";
import { ROLES, castLine, keepCast, openCast } from "./destinycast.js";

export const DESTINY = { armour: 2, least: 6, most: 9, step: 2 };
// the plain thresholds of the act windows; a genre's `shape` overrides them (genres.js)
export const BASE = { least: 6, riseFeud: 2, rivalFeud: 4, rivalShame: 2, ordealShame: 4, ordealBlows: 2, lowResolve: 2, backResolve: 3, lowMax: 24 };
export const ACTS = [
  ["call", "The call"], ["rise", "The rise"], ["rival", "The rival"], ["ordeal", "The ordeal"], ["low", "The low point"], ["comeback", "The comeback"], ["legacy", "The legacy"],
];
export const COUNTERS = ["bond", "feud", "shame", "resolve"];
const ACT_IDS = ACTS.map(([k]) => k);
export const actName = (k) => ACTS.find(([id]) => id === k)?.[1] || k;
// [age from, death in 100]: once a year, as lives.js draws for the council
const ODDS = [[80, 20], [72, 10], [65, 4], [55, 2], [0, 1]];
// acts a failure sends to the low point
const FALLS_FROM = new Set(["rise", "rival", "ordeal", "comeback"]);

/**
 * The windows: for each act, the test that opens the next, on the counters (c), what they gained in this act (got),
 * and the turn's own lines. Each returns the reason in words, or "".
 */
const WINDOWS = {
  call: (c, got) => (got.resolve + got.bond >= 1 ? "a first step taken (bond or resolve gained)" : ""),
  rise: (c, got, l, K) => (c.feud >= K.riseFeud ? `a rival shows itself (feud ${c.feud} of ${K.riseFeud})` : ""),
  rival: (c, got, l, K) => (c.feud >= K.rivalFeud ? `the feud deepens (feud ${c.feud} of ${K.rivalFeud})` : c.shame >= K.rivalShame ? `the cost begins to tell (shame ${c.shame} of ${K.rivalShame})` : ""),
  ordeal: (c, got, l, K) => (c.shame >= K.ordealShame ? `the losses mount (shame ${c.shame} of ${K.ordealShame})` : got.shame >= K.ordealBlows ? `${K.ordealBlows === 1 ? "a blow" : "two blows"} in this act (shame +${got.shame})` : ""),
  low: (c, got, l, K) => (got.resolve >= K.lowResolve ? `resolve found again (+${got.resolve} of ${K.lowResolve} since the low point)` : ""),
  comeback: (c, got, lines, K) => (got.resolve >= K.backResolve ? `the comeback holds (+${got.resolve} of ${K.backResolve} resolve)` : lines.some((x) => x.met) ? "an ambition met" : lines.some((x) => x.reckon) ? "the age's reckoning" : ""),
  legacy: () => "",
};

const zero = () => ({ bond: 0, feud: 0, shame: 0, resolve: 0 });
const year = (iso) => Number(String(iso).slice(0, 4));

/** The protagonist at the start: the leader seat in Nation play, the person played otherwise. */
function firstHero(player, mode, seed, start, character) {
  const name = (mode !== "nation" && character?.name) || nameFor(seed, player, "destiny:hero:1");
  const old = mode === "citizen" ? 25 + (hash32(seed, "destiny:age:1") % 15) : 45 + (hash32(seed, "destiny:age:1") % 20);
  return { name, born: year(start) - old, gen: 1 };
}

/**
 * The block a new game carries when Destiny is chosen (turn.js newWorldGame, extra.destiny). opts: {armour: bool}.
 * Only a new game makes one; a running game is never given one.
 */
export function newDestiny(player, mode, seed, start, character = null, opts = {}) {
  const armour = opts.armour ? DESTINY.armour : 0, genre = keepGenre(opts.genre), st = genreOf(genre).start, act = st.act || "call";
  const c = { ...zero(), ...(st.counters || {}) };
  return { on: 1, genre, reach: keepReach(opts.reach), armour, charges: armour, act, since: start, year: year(start), c, got: zero(), hero: firstHero(player, mode, seed, start, character), heirs: 0, acts: [[act, start]], cast: {}, lost: {} };
}

/** The words for the save's label and the setup line: "Destiny: Epic", "Destiny: Epic, with armour", or "" when off. */
export const destinyTag = (g) => (g?.destiny?.on ? `Destiny: ${genreOf(g.destiny.genre).name}${g.destiny.armour ? ", with armour" : ""}${g.destiny.reach && g.destiny.reach !== "story" ? `, ${g.destiny.reach} reach` : ""}` : "");

/** The mark a score or a share card carries, and the key a ranking is kept apart by (ruling 189.3): null for a plain game. */
export const destinyMark = (g) => (g?.destiny?.on ? { destiny: true, genre: g.destiny.genre, armour: !!g.destiny.armour, reach: g.destiny.reach || "story", ended: g.destiny.ended || "", act: g.destiny.act, tag: destinyTag(g) } : null);
export const rankKey = (g) => (g?.destiny?.on ? `destiny:${g.destiny.genre}` : "plain");

/** One line for the game's sheet: the act, the protagonist, the cast and the counters. */
export function destinyLine(g, geo = null) {
  const d = g?.destiny;
  if (!d?.on) return "";
  return `${genreOf(d.genre).name}. ${actName(d.act)}${d.ended ? " (the arc has ended in " + d.ended + ")" : ""}. ${d.hero.name}${d.hero.gen > 1 ? ` (heir ${d.hero.gen - 1})` : ""}, aged ${year(g.date) - d.hero.born}. Cast: ${castLine(d, geo)}. Bond ${d.c.bond}, feud ${d.c.feud}, shame ${d.c.shame}, resolve ${d.c.resolve}.${d.armour ? ` Armour: ${d.charges} of ${d.armour} charges left.` : ""} Reach: ${REACH[d.reach || "story"]}.`;
}

/**
 * The arc as a plain record for Coda (ruling 172; ruling 189.7): only data the rules wrote. The cast also stands in
 * g.people as named roles, so the record checks of recordcheck.js see them.
 */
export function storyRecord(g) {
  const d = g?.destiny;
  if (!d?.on) return null;
  return { kind: "destiny", genre: d.genre, reach: d.reach || "story", act: d.act, since: d.since, ended: d.ended || "", hero: { ...d.hero }, counters: { ...d.c }, cast: Object.fromEntries(ROLES.filter((r) => d.cast[r]).map((r) => [r, { ...d.cast[r] }])), lost: { ...d.lost }, acts: d.acts.map((a) => [...a]), armour: { max: d.armour, left: d.charges } };
}

// ---- the counters: fixed tests on the turn's receipt ----
const pairHas = (f, me) => f[1] === me || f[2] === me;
/**
 * What the turn's lines move: [[counter, why]]. me: the player's code; name(code) for words; promise(id): the
 * promise a line names, from g.promises.
 */
export function counterMoves(lines, me, name = (c) => c, promise = () => null) {
  const out = [], other = (f) => name(f[1] === me ? f[2] : f[1]);
  for (const x of lines) {
    const f = x.fact || [];
    if (f[0] === "treaty" && pairHas(f, me)) out.push(["bond", `a treaty with ${other(f)}`]);
    if (f[0] === "pact" && pairHas(f, me)) out.push(["bond", `a pact with ${other(f)}`]);
    if (x.ally?.[0] === "join" && x.ally[2] === me) out.push(["bond", `${name(x.ally[1])} answers your call`]);
    if (f[0] === "war" && pairHas(f, me)) out.push(["feud", `war with ${other(f)}`]);
    if (f[0] === "broke" && f[2] === me && f[1] !== me) out.push(["feud", `${name(f[1])} breaks its treaty with you`]);
    if (f[0] === "took" && f[2] === me) out.push(["shame", `land taken by ${name(f[1])}`]);
    if ((f[0] === "ceded" || f[0] === "gave") && f[1] === me) out.push(["shame", `land given up to ${name(f[2])}`]);
    if (f[0] === "took" && f[1] === me) out.push(["resolve", `land taken from ${name(f[2])}`]);
    if (f[0] === "ceded" && f[2] === me) out.push(["resolve", `land won from ${name(f[1])} by the peace`]);
    if (x.check && x.verb === "ATTACK" && x.country === me && x.check.band === "failed") out.push(["shame", "an attack of yours failed"]);
    if (x.fall) out.push(["shame", "the government falls"]);
    if (x.met) out.push(["resolve", "an ambition met"]);
    if (Array.isArray(x.promise)) {
      const p = promise(x.promise[0]), st = x.promise[1];
      if (st === "kept" && p?.from === me) out.push(["resolve", "a promise of yours kept"]);
      if (st === "broken" && p?.from === me) out.push(["shame", "a promise of yours broken"]);
      if (st === "broken" && p && p.from !== me) out.push(["feud", `${name(p.from)} breaks a promise to you`]);
    }
  }
  return out;
}
/** A failure that sends the arc to the low point, from the turn's lines: its words, or "". */
const failureOf = (lines, me) => (lines.some((x) => x.fall) ? "the government fell" : lines.some((x) => (x.fact?.[0] === "ceded" || x.fact?.[0] === "gave") && x.fact[1] === me) ? "land lost for good" : "");

// ---- the blows armour can turn ----
/** Stability a step down, the cost of a blow turned aside. Returns the part, or null when there is no gauge to move. */
function costStability(g, at, why) {
  const e = g.gauge?.[g.player];
  if (!e?.s) return null;
  const was = e.s[0];
  e.s = [Math.max(0, was - 1), at, why];
  return ["stability", e.s[0] - was];
}
function armourLine(g, d, at, blow, said) {
  d.charges -= 1;
  d.blow = blow;
  const cost = costStability(g, at, "Destiny: a fatal blow turned aside"), parts = [...(cost ? [cost] : []), ["shame", 1], ["armour charges left", d.charges]];
  d.c.shame = Math.min(DESTINY.most, d.c.shame + 1); d.got.shame += 1;
  return { ok: false, country: g.player, text: `Destiny: the armour turns a fatal blow into a setback: ${said}. Cost: ${cost ? "stability a step down, " : ""}shame +1; ${d.charges} of ${d.armour} charge${d.armour === 1 ? "" : "s"} left`, destiny: { blow, armour: d.charges }, parts };
}

/**
 * The government's fall, read before scale.js carries it out (more.js settleMore, between the year's end and the
 * change of office). With a charge left the fall is turned into a setback: the government keeps office, the
 * mandate stands at doubted, the fall's line is rewritten, and its other costs stand. Returns lines to add.
 */
export function guardFall(g, lines, at) {
  const d = g.destiny;
  if (!d?.on || !g.falling) return [];
  const x = lines.find((l) => l.fall && l.country === g.player);
  if (d.charges <= 0) return [];
  const mode = g.falling.mode;
  delete g.falling;
  if (g.fell?.length && g.fell.at(-1).date === at) g.fell = g.fell.slice(0, -1);
  const m = g.gauge?.[g.player]?.m;
  if (m) g.gauge[g.player].m = [1, at, "Destiny: the government held on"];
  if (x) {
    const why = /\(([^()]*)\)$/.exec(x.text || "")?.[1] || "the mandate rejected";
    x.text = `${x.text.split(":")[0]}: the government would fall (${why}), but Destiny's armour holds it${mode === "nation" ? "; a year's income is still lost and the ambition's clock starts again" : ""}`;
    delete x.fall;
    x.armoured = 1;
  }
  return [armourLine(g, d, at, "fall", `${d.hero.name} keeps office, the mandate at doubted`)];
}

/** The year's draw for the protagonist's life: a death, turned aside by armour or passed to the heir. */
function lifeYear(g, d, to) {
  const y = year(to), out = [];
  if (y <= d.year) return out;
  d.year = y;
  const age = y - d.hero.born, [, die] = ODDS.find(([from]) => age >= from);
  if (draw100(g.seed, `destiny:life:${d.hero.gen}:${d.hero.name}:${y}`) > die) return out;
  if (d.charges > 0) { out.push(armourLine(g, d, to, "death", `${d.hero.name}, aged ${age}, is struck down and lives`)); return out; }
  const was = d.hero, gen = was.gen + 1, name = nameFor(g.seed, g.player, `destiny:hero:${gen}`, [was.name]), born = y - (24 + (hash32(g.seed, `destiny:age:${gen}`) % 16));
  remember(g, { name: was.name, role: g.mode === "nation" ? "the late leader" : "the late protagonist", country: g.player, line: `died in ${y}, aged ${age}`, status: "dead" });
  d.hero = { name, born, gen };
  d.heirs += 1;
  const bond = d.c.bond;
  d.c.bond = 0;
  if (g.mode !== "nation" && g.character) g.character = { ...g.character, name };
  out.push({ ok: true, country: g.player, text: `Destiny: ${was.name} dies, aged ${age}. The arc passes to the heir, ${name}, aged ${y - born}, in ${actName(d.act).toLowerCase()}${g.mode !== "nation" && g.character ? "; you play on as the heir" : ""}. The bond is theirs to make again`, destiny: { heir: name, gen }, parts: [["age", age], ["death in 100 at that age", ODDS.find(([from]) => age >= from)[1]], ["bond", -bond]] });
  return out;
}

/**
 * The end of a turn (more.js settleMore, last): the protagonist's year, the counters from the turn's lines, and the
 * arc clock. lines: everything the receipt holds so far. Returns receipt lines, each with `destiny` and `parts`.
 */
export function settleDestiny(g, lines, to, geo) {
  const d = g.destiny;
  if (!d?.on) return [];
  const me = g.player, name = (c) => geo?.name?.(c) || c, out = [];
  if (g.mode !== "nation" && d.hero.gen === 1 && g.character?.name && g.character.name !== d.hero.name) d.hero.name = g.character.name;
  out.push(...lifeYear(g, d, to));
  // the counters: at most DESTINY.step a turn each, every reason in the parts
  const moves = counterMoves(lines, me, name, (id) => (g.promises || []).find((p) => p.id === id));
  const by = {};
  for (const [k, why] of moves) (by[k] ||= []).push(why);
  const parts = [], said = [];
  for (const k of COUNTERS) {
    const whys = by[k] || [];
    if (!whys.length) continue;
    const n = Math.min(DESTINY.step, whys.length, DESTINY.most - d.c[k]);
    d.got[k] += Math.min(DESTINY.step, whys.length);
    if (n <= 0) continue;
    d.c[k] += n;
    parts.push(...whys.slice(0, DESTINY.step).map((w) => [`${k}: ${w}`, 1]));
    said.push(`${k} +${n} (${whys.slice(0, DESTINY.step).join("; ")})`);
  }
  if (said.length) out.push({ ok: true, country: me, text: `Destiny: ${said.join(", ")}; now bond ${d.c.bond}, feud ${d.c.feud}, shame ${d.c.shame}, resolve ${d.c.resolve}`, destiny: { counters: { ...d.c } }, parts });
  // the clock: a failure sends the arc to the low point; otherwise the act's window, after its least months
  const all = [...lines, ...out], fail = failureOf(lines, me) || (d.blow ? "a fatal blow turned aside" : ""), G = genreOf(d.genre), K = { ...BASE, ...G.shape };
  delete d.blow;
  out.push(...keepCast(g, geo, to));
  if (d.ended) return out;
  const months = monthsApart(d.since, to);
  let next = "", why = "";
  if (fail && FALLS_FROM.has(d.act)) { next = "low"; why = fail; }
  else if (d.act === "low" && G.final) {
    // the Tragedy: the fall is not undone. After a year in it, the arc is over; the game goes on, without a comeback
    if (months >= 12) { d.ended = "downfall"; out.push({ ok: true, country: me, text: `Destiny: the arc of ${d.hero.name} ends in downfall; the story plays on, and no comeback comes`, destiny: { ended: "downfall" }, parts: [["months at the low point", Math.round(months)], ["a final fall (the Tragedy only)", 1]] }); return out; }
  } else if (months >= K.least) {
    why = G.alt[d.act]?.(d.c, d.got, all, K) || WINDOWS[d.act](d.c, d.got, all, K);
    // every genre but the Tragedy keeps a comeback window: a low point cannot last past K.lowMax months
    if (!why && d.act === "low" && K.lowMax && months >= K.lowMax) why = `the long road back opens (${Math.round(months)} months at the low point)`;
    if (why) next = ACT_IDS[ACT_IDS.indexOf(d.act) + 1];
  }
  if (next) {
    const was = d.act;
    Object.assign(d, { act: next, since: to, got: zero(), acts: [...d.acts, [next, to]].slice(-24) });
    out.push({ ok: true, country: me, text: `Destiny: a new act opens for ${d.hero.name}, ${actName(next).toLowerCase()} (${why}), after ${actName(was).toLowerCase()}`, destiny: { act: next, from: was }, parts: [["months in the act before", Math.round(months)], ["least months", K.least], ...COUNTERS.map((k) => [k, d.c[k]])] });
    out.push(...openCast(g, geo, next, to));
  }
  return out;
}

/**
 * A card's own counter moves (events.js apply, fx.dest): {bond: 1, shame: 1}, each a step, 0 to 9, on the receipt.
 * Returns the words for the line. At most DESTINY.step a counter, as the turn's tests are.
 */
export function cardCounters(g, dest) {
  const d = g.destiny;
  if (!d?.on || !dest) return [];
  const said = [];
  for (const k of COUNTERS) {
    const n = Math.max(-DESTINY.step, Math.min(DESTINY.step, dest[k] || 0)), to = Math.max(0, Math.min(DESTINY.most, d.c[k] + n));
    if (!n || to === d.c[k]) continue;
    if (n > 0) d.got[k] += to - d.c[k];
    said.push(`${k} ${to > d.c[k] ? "+" : "-"}${Math.abs(to - d.c[k])}`);
    d.c[k] = to;
  }
  return said.length ? [`Destiny: ${said.join(", ")}`] : [];
}

/** The chance in 100 that a month's draw is a Destiny card (events.js drawCard): the genre's, for the act; half after a hard card; none once the arc has ended. */
export function destinyLean(g, afterHard = false) {
  const d = g.destiny;
  if (!d?.on || d.ended) return 0;
  const n = genreOf(d.genre).lean[ACT_IDS.indexOf(d.act)] || 0;
  return afterHard ? Math.floor(n / 2) : n;
}

/** The facts a Destiny card's condition reads (events.js factsFor): none for a plain game. */
export function destinyFacts(g) {
  const d = g.destiny;
  if (!d?.on) return {};
  return { dact: d.act, dgenre: d.genre, dbond: d.c.bond, dfeud: d.c.feud, dshame: d.c.shame, dresolve: d.c.resolve, dlostMentor: !!d.lost.mentor, dlostRival: !!d.lost.rival, dended: !!d.ended, dheirs: d.heirs, dcharges: d.charges };
}

// ---- table reach (ruling 189.6): how far Destiny goes into a battle, chosen at setup ----
const ACT_PRESS = { rival: -5, ordeal: -5, comeback: 5 };
/**
 * "Full" reach: the act sets a condition on the player's attack (worldrules.js attackPlan), a part of the sum:
 * the rival's act and the ordeal are harder (-5), the comeback is easier (+5). Shown in the attack's parts on the
 * receipt, never hidden. Returns [label, n] or null.
 */
export function battlePart(g, c) {
  const d = g.destiny;
  if (!d?.on || d.reach !== "full" || c !== g.player || g.mode === "citizen" || d.ended) return null;
  const n = ACT_PRESS[d.act];
  return n ? [`Destiny: ${actName(d.act).toLowerCase()}`, n] : null;
}
/**
 * "Light" or "full" reach: a thrown-back attack of the player's may spend an armour charge. The push is not thrown
 * back: it takes the province as a costly win (the army is spent for the turn), shame +1, and the line says so.
 * Returns the words for the receipt, or "" when nothing is spent.
 */
export function battleArmour(g, c, beat) {
  const d = g.destiny;
  if (!d?.on || d.reach === "story" || c !== g.player || g.mode === "citizen" || beat.band !== "failed" || d.charges <= 0) return "";
  d.charges -= 1;
  d.c.shame = Math.min(DESTINY.most, d.c.shame + 1); d.got.shame += 1;
  beat.band = "costly"; beat.armoured = 1;
  return `; Destiny's armour is spent in the battle, so the push holds as a costly win (shame +1; ${d.charges} of ${d.armour} charge${d.armour === 1 ? "" : "s"} left)`;
}

/** The block from a save, checked: a game that had none gets none (Destiny is never switched on in a running game). */
export function keepDestiny(v, date = "") {
  if (!v || typeof v !== "object" || !v.on) return undefined;
  const DATE = /^\d{4}-\d{2}-\d{2}$/, int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi, str = (t, n) => String(t ?? "").slice(0, n);
  const counts = (o) => Object.fromEntries(COUNTERS.map((k) => [k, int(o?.[k], 0, 999) ? o[k] : 0]));
  const c = counts(v.c), h = v.hero || {}, armour = v.armour === DESTINY.armour ? DESTINY.armour : 0;
  const cast = {};
  for (const r of ROLES) {
    const w = v.cast?.[r];
    if (!w || typeof w !== "object") continue;
    cast[r] = r === "rival" ? { code: str(w.code, 12), figure: str(w.figure, 80), since: DATE.test(w.since || "") ? w.since : date } : { seat: str(w.seat, 40), name: str(w.name, 80), since: DATE.test(w.since || "") ? w.since : date };
  }
  const lost = Object.fromEntries(ROLES.filter((r) => DATE.test(v.lost?.[r] || "")).map((r) => [r, v.lost[r]]));
  return {
    on: 1, genre: keepGenre(v.genre), reach: keepReach(v.reach), ...(v.ended === "downfall" ? { ended: "downfall" } : {}),
    armour, charges: armour && int(v.charges, 0, armour) ? v.charges : 0, act: ACT_IDS.includes(v.act) ? v.act : "call", since: DATE.test(v.since || "") ? v.since : date, year: int(v.year, -9999, 99999) ? v.year : 0,
    c: Object.fromEntries(COUNTERS.map((k) => [k, Math.min(DESTINY.most, c[k])])), got: counts(v.got),
    hero: { name: String(h.name || "").slice(0, 80), born: int(h.born, -99999, 99999) ? h.born : 0, gen: int(h.gen, 1, 999) ? h.gen : 1 }, heirs: int(v.heirs, 0, 999) ? v.heirs : 0,
    acts: (Array.isArray(v.acts) ? v.acts : []).filter((a) => Array.isArray(a) && ACT_IDS.includes(a[0]) && DATE.test(a[1] || "")).slice(-24).map(([k, d]) => [k, d]), cast, lost,
  };
}
