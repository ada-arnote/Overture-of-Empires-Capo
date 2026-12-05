// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo's war sheet, peace table and the AI desk's estimate and recording switch (docs/plans/capo-improve.md 1.2 and 2.6,
// rulings 180 and 183 (2)), the parts that are plain sums of the game and are tested in Node (test/caposheets.test.mjs). No
// page is touched when this is loaded; site/game.js draws them.
//   warSheet(g, geo, me, R)               - each war of the player's: its fronts with their postures and weight, the next push,
//                                           the land held each way, and the war score with its parts
//   peaceTable(g, geo, me, foe, keys, R)  - the fixed list of terms with each one's price, the other side's answer before and
//                                           after the terms picked, what goes home, and the forced peace when it is due
//   estimate(o)                           - the AI desk's line before a turn: tokens in and out, and a price where one is known
//   recording(on)                         - the recording switch's words (ruling 183 (2)): off by default, says so while on
//
// R is story rules 13 (lane A: src/story/fronts.js, terms.js and war.js, as docs/plans/rules13-api.md gives them), lent by
// site/game.js through one adapter object. rules13From(api) builds it from lane A's exports; until those are merged, game.js
// lends standIn(), built from story rules 12: one front a foe found from the map, nothing placed or held, no score, and the one
// term today's ("each keeps the land it holds"). The shape the sheet reads of R:
//   ready                                   true once story rules 13 is in
//   fronts(g, geo, me, foe)          -> [{ id, way: "land" | "strait" | "sea", mine: [province ids], theirs: [province ids] }]
//                                       one front a foe (rules13-api 2); id is the foe's code, the POSTURE order's target
//   weight(g, geo, c)                -> { total, placed }   army weight to place, and placed now
//   posture(g, geo, c, frontId)      -> { posture: "generals" | "hold" | "press" | "main", placed, weight, by: "player" | "generals" }
//                                       placed: the posture standing now, "thin" when no weight is left to hold it
//   nextPush(g, geo, c, frontId)     -> "YYYY-MM-DD", or "" when the front does not press
//   held(g, geo, me, foe)            -> [{ id, holder, since }]   land held, not owned, either way in this war
//   score(g, geo, me, foe)           -> { score, parts: [[label, n]] }   -100 to 100, from me's side
//   terms(g, geo, me, foe)           -> [{ key, label, price, kind, province? }]   the fixed list, priced; kind "white" for white peace
//   answer(g, geo, me, foe, keys)    -> { ok, score, need, parts, why }   the shape peaceAnswer() answers
//   forced(g, geo, me, foe)          -> null, or { due, why, keeps: [province ids] }   ruling 138.7, binding the player
// The player's choices go through orders, as every other (rules13-api 2 and 5): { verb: "POSTURE", target: foe, detail:
// "hold" | "press" | "main" | "generals" } and { verb: "PEACE", target: foe, detail: termsText(terms) }, a term's key being its
// own termsText, so the detail is the keys joined by commas.

/** The postures, in the order the sheet shows them: [key, words, weight]. "generals" lets them place it by rule. */
export const POSTURES = Object.freeze([["generals", "Let the generals decide", 0], ["hold", "Hold", 1], ["press", "Press", 2], ["main", "Main effort", 3]]);
export const postureWords = (k) => (k === "thin" ? "Thin" : POSTURES.find(([p]) => p === k)?.[1] || "Let the generals decide");

const signed = (n) => (n >= 0 ? `+${n}` : `${n}`); // "+0", as the mock-up writes a part that adds nothing
const foesOf = (g, c) => (g?.wars || []).filter((w) => w.pair.split("|").includes(c)).map((w) => w.pair.split("|").find((x) => x !== c));
const safe = (f, d) => { try { const v = f(); return v === undefined ? d : v; } catch { return d; } }; // a rules fault never stops the sheet

/** The provinces either side of the border between me and foe: by land, else across a narrow sea. The holder stands for the owner where the map lends one. */
function borderOf(geo, me, foe) {
  const at = geo.holder || geo.owner, land = { mine: new Set(), theirs: new Set() }, sea = { mine: new Set(), theirs: new Set() };
  for (const id of geo.all || []) {
    if (at(id) !== me) continue;
    for (const n of geo.neighbours(id) || []) if (at(n) === foe) { land.mine.add(id); land.theirs.add(n); }
    for (const n of geo.across?.(id) || []) if (at(n) === foe) { sea.mine.add(id); sea.theirs.add(n); }
  }
  const way = land.mine.size ? "land" : sea.mine.size ? "strait" : "sea", s = land.mine.size ? land : sea;
  return { way, mine: [...s.mine].sort(), theirs: [...s.theirs].sort() };
}

/** Story rules 12 as an R: one front a foe from the map, and nothing rules 13 adds. */
export function standIn(peaceAnswer) {
  return {
    ready: false,
    fronts: (g, geo, me, foe) => { const b = borderOf(geo, me, foe); return b.mine.length ? [{ id: foe, ...b }] : []; },
    weight: () => null,
    posture: () => ({ posture: "generals", placed: "", weight: null, by: "generals" }),
    nextPush: () => "",
    held: () => [],
    score: () => null,
    terms: () => [{ key: "white", label: "Each keeps the land it holds", price: 0, kind: "white" }],
    answer: (g, geo, me, foe) => peaceAnswer(g, me, foe),
    forced: () => null,
  };
}

/**
 * Story rules 13 as an R, from lane A's exports (docs/plans/rules13-api.md): { frontsOf, placeWeight, heldList, warScore,
 * termList, termWords, termsText, peaceAnswer, weariness, ruleTerms }, and where given { forcedPeace, capTerms, CAP_WORDS,
 * termLabel }: the forced peace is then the rules' own (terms within the cap, and `over`, the land the cap sends home); terms
 * past the cap are answered as the rules would make them, and the land past it goes home; termLabel(g, geo, t) words a
 * term in the game's era (warwords.js termPhrase) in place of termWords. heldList is (g, c), as fronts.js has it.
 *   const RULES13 = rules13From({ frontsOf, placeWeight, heldList, warScore, termList, termWords, termsText, peaceAnswer, weariness, ruleTerms, forcedPeace, capTerms, CAP_WORDS });
 */
export function rules13From(A) {
  const front = (g, geo, c, foe) => (A.frontsOf(g, geo, c) || []).find((f) => f.foe === foe) || null;
  const label = (g, geo, t) => (A.termLabel ? A.termLabel(g, geo, t) : A.termWords(t, geo));
  const list = (g, geo, me, foe) => (A.termList(g, geo, me, foe) || []).map((t) => ({ key: A.termsText([t]), label: label(g, geo, t), price: t.price, kind: t.k, ...(t.id ? { province: t.id } : {}), term: t }));
  return {
    ready: true,
    fronts(g, geo, me, foe) {
      const f = front(g, geo, me, foe);
      if (!f) return [];
      const b = borderOf(geo, me, foe);
      return [{ id: foe, way: f.way, mine: b.mine, theirs: b.theirs }];
    },
    weight: (g, geo, c) => { const w = A.placeWeight(g, geo, c); return w ? { total: w.weight, placed: w.used } : null; },
    posture(g, geo, c, foe) {
      // the foe's side of the same front is its own front against me
      const f = front(g, geo, c, foe) || null;
      if (!f) return { posture: "generals", placed: "", weight: null, by: "generals" };
      const by = f.set === "you" ? "player" : "generals";
      return { posture: by === "player" ? f.posture : "generals", placed: f.posture, weight: f.weight, by };
    },
    nextPush: (g, geo, c, foe) => { const f = front(g, geo, c, foe); return f?.pushes ? f.next || "" : ""; },
    cap: A.CAP_WORDS || "",
    held: (g, geo, me, foe) => (A.heldList(g, me) || []).filter((h) => (h.by === me && h.of === foe) || (h.by === foe && h.of === me)).map((h) => ({ id: h.id, holder: h.by, since: h.since })),
    score: (g, geo, me, foe) => { const s = A.warScore(g, me, foe, geo); return s ? { score: s.score, parts: s.parts || [] } : null; },
    terms: list,
    answer(g, geo, me, foe, keys) {
      const asked = list(g, geo, me, foe).filter((t) => keys.includes(t.key)).map((t) => t.term), { terms, over = [] } = A.capTerms ? A.capTerms(g, geo, asked) : { terms: asked };
      return { ...A.peaceAnswer(g, me, foe, { date: g.date, geo, terms }), over: over.map((t) => t.id).filter(Boolean) };
    },
    forced(g, geo, me, foe) {
      if (A.forcedPeace) { // the rules' own forced peace (terms.js), the cap of a third included
        const f = A.forcedPeace(g, geo, me, foe);
        if (!f?.due) return null;
        const ids = (ts) => (ts || []).filter((t) => t.id && (t.k === "keep" || t.k === "back")).map((t) => t.id);
        return { due: true, who: A.weariness(g, foe, me) >= 6 ? foe : me, ahead: f.by || "", keeps: ids(f.terms), over: ids(f.over), terms: f.terms || [], score: f.score || 0 };
      }
      const mine = A.weariness(g, me, foe), theirs = A.weariness(g, foe, me);
      if (Math.max(mine, theirs) < 6) return null;
      const s = A.warScore(g, me, foe, geo)?.score || 0, [ahead, behind] = s >= 0 ? [me, foe] : [foe, me];
      const keeps = (A.ruleTerms(g, geo, ahead, behind) || []).filter((t) => t.id && (t.k === "keep" || t.k === "back")).map((t) => t.id);
      return { due: true, who: theirs >= 6 ? foe : me, ahead, keeps };
    },
  };
}

/** One front in words: "The land border against Russia, 4 provinces of yours"; by a narrow sea, or by open sea with a fleet. */
export function frontLabel(f, foe, name = (c) => c) {
  const n = f.mine?.length || 0, way = f.label || (f.way === "strait" || f.sea ? "By a narrow sea" : f.way === "sea" ? "By open sea" : "The land border");
  return `${way} against ${name(foe)}${n ? `, ${n} ${n === 1 ? "province" : "provinces"} of yours` : ""}`;
}

/**
 * The war sheet: { ready, wars: [{ foe, fronts, weight, held: { mine, theirs }, score }] }.
 *   fronts: [{ id, sea, label, mine, theirs, posture, weight, foeWeight, by, push }]
 *   weight: { total, placed, free } or null before rules 13; held.mine: land I hold of theirs; held.theirs: mine they hold.
 * In citizen mode the player commands no army: no wars are listed.
 */
export function warSheet(g, geo, me, R, name = (c) => c) {
  if (!g || g.mode === "citizen" || !R) return { ready: !!R?.ready, wars: [] };
  const wars = foesOf(g, me).map((foe) => {
    const fronts = safe(() => R.fronts(g, geo, me, foe), []).map((f) => {
      const mine = safe(() => R.posture(g, geo, me, f.id), {}) || {}, theirs = safe(() => R.posture(g, geo, foe, me), {}) || {}; // the foe's own front against me
      return { ...f, label: frontLabel(f, foe, name), posture: mine.posture || "generals", placed: mine.placed || "", by: mine.by || "generals", weight: mine.weight ?? null, foeWeight: theirs.weight ?? null, push: safe(() => R.nextPush(g, geo, me, f.id), "") || "" };
    });
    const w = safe(() => R.weight(g, geo, me), null), held = safe(() => R.held(g, geo, me, foe), []) || [];
    return {
      foe, fronts,
      weight: w ? { total: w.total, placed: w.placed, free: Math.max(0, w.total - w.placed) } : null,
      held: { mine: held.filter((h) => h.holder === me).map((h) => h.id), theirs: held.filter((h) => h.holder === foe).map((h) => h.id) },
      score: safe(() => R.score(g, geo, me, foe), null),
      push: fronts.map((f) => f.push).filter(Boolean).sort()[0] || "",
    };
  });
  return { ready: !!R.ready, wars };
}

/** The weight a posture asks, and whether it fits what is free: a change from one posture to another frees the old one's weight. */
export function canTake(front, weight, posture) {
  const ask = POSTURES.find(([k]) => k === posture)?.[2] ?? 0;
  if (!weight || posture === "generals") return true;
  return ask - (front.weight || 0) <= weight.free;
}

/** "Weight to place: 3 of 4. One push a month on a front that presses." */
export function weightLine(w) {
  if (!w) return "The generals place the army by rule. Postures on each front come with story rules 13.";
  return `Weight placed: ${w.placed} of ${w.total}. One push a month on a front that presses.`;
}

/** The war score in words: "+19: two provinces held +8, three clean wins +6". */
export function scoreLine(s) {
  if (!s) return "No war score yet: it comes with story rules 13.";
  return `${signed(s.score)}${s.parts?.length ? `: ${s.parts.map(([l, n]) => `${l} ${signed(n)}`).join(", ")}` : ""}`;
}

/**
 * The peace table: { ready, score, terms: [{ key, label, price, on }], asked, over, before, after, home, forced }.
 *   before: the answer to a white peace; after: the answer to the terms picked; over: asked is more than the score;
 *   home: land I hold that the terms picked do not name, which goes back to its owner at peace.
 * keys: the terms picked. A key not in the list is let go. A white peace and other terms are never both picked.
 */
export function peaceTable(g, geo, me, foe, keys, R) {
  const list = safe(() => R.terms(g, geo, me, foe), []) || [], known = new Set(list.map((t) => t.key));
  let picked = [...new Set(keys || [])].filter((k) => known.has(k));
  if (picked.length > 1) picked = picked.filter((k) => list.find((t) => t.key === k)?.kind !== "white");
  const terms = list.map((t) => ({ ...t, on: picked.includes(t.key) }));
  const asked = terms.filter((t) => t.on).reduce((s, t) => s + (t.price || 0), 0), score = safe(() => R.score(g, geo, me, foe), null);
  const white = list.find((t) => t.kind === "white")?.key, ask = (k) => safe(() => R.answer(g, geo, me, foe, k), null);
  const named = new Set(terms.filter((t) => t.on && t.province).map((t) => t.province));
  const home = (safe(() => R.held(g, geo, me, foe), []) || []).filter((h) => h.holder === me && !named.has(h.id)).map((h) => h.id);
  const before = ask(white ? [white] : []), after = ask(picked.length ? picked : white ? [white] : []), capped = after?.over || []; // the cap: land asked past a third of theirs goes home
  return { ready: !!R.ready, score, terms, picked, asked, over: !!score && asked > Math.max(0, score.score), before, after, home: [...home, ...capped.filter((id) => !home.includes(id))], capped, cap: R.cap || "", forced: safe(() => R.forced(g, geo, me, foe), null) };
}

/** An answer in words: "weary of war +5, another war to fight +1: 6, needing 4. Yes." */
export function answerLine(a) {
  if (!a) return "No answer can be worked out.";
  const parts = a.parts?.length ? `${a.parts.map(([l, n]) => `${l} ${signed(n)}`).join(", ")}: ` : "";
  return `${parts}${a.score}, needing ${a.need}. ${a.ok ? "Yes" : "No"}.`;
}

// ---- the AI desk: the price before a turn, and the recording switch ----
const DAY = 86400000, STALE = 90;
/** Tokens a text is likely to take: about four characters each, to the hundred above. */
export const tokensOf = (text) => Math.max(100, Math.ceil(String(text || "").length / 4 / 100) * 100);
const money = (n) => (n >= 0.1 ? `$${n.toFixed(2)}` : n >= 0.01 ? `$${n.toFixed(3)}` : n > 0 ? "under $0.01" : "$0");
const group = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/**
 * The estimate before a turn: { inTok, outMax, cost, line, game, ahead, stale }.
 * o: prompt (the text to send) or inTok; outMax (the reply's allowance); row: a price row from site/prices.json (lane D):
 * { service, model, in, out, cached, checked, page }, prices in dollars a million tokens; spent: { cost, turns } so far this game;
 * today ("YYYY-MM-DD"). With no row the price reads "no price known", as now.
 */
export function estimate(o = {}) {
  const inTok = Number.isFinite(o.inTok) ? o.inTok : tokensOf(o.prompt), outMax = Math.max(0, o.outMax || 0), row = o.row;
  const priced = row && Number.isFinite(row.in) && Number.isFinite(row.out);
  const cost = priced ? (inTok * row.in + outMax * row.out) / 1e6 : null;
  const age = priced && row.checked && o.today ? Math.floor((Date.parse(o.today) - Date.parse(row.checked)) / DAY) : null, stale = age !== null && age > STALE;
  const line = `This turn: about ${group(inTok)} tokens in, up to ${group(outMax)} out; ${priced ? `about ${money(cost)}` : "no price known"}.`;
  const spent = o.spent || { cost: 0, turns: 0 }, per = spent.turns ? spent.cost / spent.turns : cost;
  const game = priced ? `This game so far: ${money(spent.cost || 0)} over ${spent.turns || 0} ${spent.turns === 1 ? "turn" : "turns"}. At this rate, fifty turns: about ${money((per || 0) * 50)}.` : "";
  const note = priced ? `Prices for ${row.model || row.service} as checked ${row.checked || "on an unknown day"}${stale ? ", and may be out of date" : ""}.` : "";
  return { inTok, outMax, cost, line, game, note, stale };
}

/** The recording switch's words (ruling 183 (2)): its label, and the line shown while it is on. Off by default. */
export function recording(on) {
  return on
    ? { label: "Recording prompts and replies: on", line: "Recording: this game's prompts and replies are written to your own data folder, on this computer only. Switch it off in the Game menu.", on: true }
    : { label: "Record prompts and replies", line: "", on: false };
}
