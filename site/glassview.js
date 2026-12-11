// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty, what the table shows: who may see a stolen good, where each harvested good travels, and the bots' offers
// to a person kept together, one card a turn. Looks only: nothing here changes a game. No page needed, so it is tested alone.

/** The seat watching this screen: the one person at a table of bots (or the one here in a linked game); -1 when several share it. */
export const viewerOf = (kinds, solo) => (solo ? kinds.indexOf("you") : -1);

/** The good a toll took, as a seat may see it: the thief and the robbed see it, everyone else sees only that a good went (-1). */
export const seenGood = (e, viewer) => (viewer >= 0 && e.good >= 0 && (viewer === e.seat || viewer === e.from) ? e.good : -1);

/**
 * Where each harvested good comes from: one { at, s, good } for every good a seat gathered, from the hexes that paid it.
 * got: the harvest's goods by seat; hexes: the hexes that paid, in order; goodOf(at), near(at): the board; depot[c], town[c].
 * Each seat's count of each good is exactly what it gathered; the hexes share it by how much each gave (a town's own hex twice).
 */
export function yieldFlights({ got, hexes }, { goodOf, near, depot, town }) {
  const out = [];
  got.forEach((g, s) => g.forEach((want, good) => {
    if (!want) return;
    const from = [];
    for (const at of hexes) {
      if (goodOf(at) !== good) continue;
      let w = 0;
      for (const c of [at, ...near(at)]) if (depot[c] === s) w += town[c] && c === at ? 2 : 1;
      for (let i = 0; i < w; i++) from.push(at);
    }
    if (!from.length) from.push(hexes.find((at) => goodOf(at) === good) ?? hexes[0]);
    for (let i = 0; i < want; i++) out.push({ at: from[i % from.length], s, good });
  }));
  // in the order the hexes light up, then by seat
  return out.sort((a, b) => hexes.indexOf(a.at) - hexes.indexOf(b.at) || a.s - b.s);
}

/**
 * The bots' offers to one person, kept by turn: each offer asked of them, and how they answered it. A new turn starts a new list.
 * quiet: the turn the person asked to hear no more offers in ("round/seat").
 */
export const offerBook = () => ({ turn: "", asks: [], quiet: "" });
const turnOf = (round, from) => `${round}/${from}`;
/** Notes what a move did to the offers asked of `me`. round: the round it was played in. */
export function noteOffers(book, events, round, me) {
  if (me < 0) return book;
  for (const e of events) {
    if (e.kind === "ask" && e.to === me) {
      const t = turnOf(round, e.seat);
      if (book.turn !== t) { book.turn = t; book.asks = []; }
      book.asks.push({ from: e.seat, give: e.give, get: e.get, n: e.n, k: e.k, said: "" });
    }
    const last = book.asks[book.asks.length - 1];
    if (!last || last.said) continue;
    if (e.kind === "counter" && e.seat === me) last.said = "countered";
    else if (e.kind === "offer" && e.to === me) last.said = e.countered ? (e.yes ? "agreed" : "turned down") : e.yes ? "taken" : "turned down";
    else if (e.kind === "post" && e.to === me) last.said = "left open";
  }
  return book;
}
/** No more offers to `to` this turn: the offering seat's turn in this round. */
export const hush = (book, round, from, to) => { book.quiet = `${turnOf(round, from)}>${to}`; return book; };
/** Is this offer one the person said they did not want to hear (turned down for them, quietly)? */
export const hushed = (book, round, from, to) => book.quiet === `${turnOf(round, from)}>${to}`;

/** p60: the events of a trade between two players (an open offer to all has `to` -1). */
const TRADES = new Set(["ask", "counter", "offer", "post", "take", "withdraw"]);
/**
 * p60: is this trade line for the log only, with no pop-up? A trade between two other players, and a repeated offer to me: the
 * second and later offers of one player's turn (their card says so), and those I asked to hear no more of. round: the round it
 * was played in. With nobody watching alone (viewer -1), every line is shown.
 */
export function quietOffer(e, viewer, book, round) {
  if (viewer < 0 || !TRADES.has(e.kind)) return false;
  const parties = [e.seat, e.to, e.from].filter((s) => s !== undefined && s >= 0);
  if (!parties.includes(viewer)) return !(e.kind === "post" && e.to < 0); // a new open offer to everyone may be yours to take: it is said
  if (e.kind === "ask" && e.to === viewer) return hushed(book, round, e.seat, viewer) || (book.turn === turnOf(round, e.seat) && book.asks.length > 1);
  return e.kind === "offer" && e.to === viewer && !e.countered && hushed(book, round, e.seat, viewer); // turned down for me, quietly
}

const ORD = ["", "second", "third", "fourth", "fifth"];
/**
 * The card for an offer waiting on `me`: who asks, what for what (from my side), which offer of their turn it is, and what I said
 * to the earlier ones. ask: the position's open question; goods: the goods' names.
 */
export function offerCard(book, ask, round, me, goods) {
  if (!ask) return null;
  const mine = ask.countered ? ask.from === me : ask.to === me;
  if (!mine) return null;
  const from = ask.countered ? ask.to : ask.from;
  const said = book.turn === turnOf(round, ask.from) ? book.asks.filter((x) => x.said) : [];
  // from my side: an offer gives me their goods for mine; a counter to my offer gives me what I asked for, for what they name
  const give = ask.countered ? { n: ask.n, good: ask.give } : { n: ask.k, good: ask.get };
  const get = ask.countered ? { n: ask.k, good: ask.get } : { n: ask.n, good: ask.give };
  const nth = ask.countered ? 0 : said.length;
  return {
    from, countered: !!ask.countered, give, get, nth,
    head: ask.countered ? "counters your offer" : nth ? `makes a ${ORD[nth] || "further"} offer this turn` : "offers you a trade",
    earlier: said.map((x) => `Your ${x.k} ${goods[x.get]} for ${x.n} ${goods[x.give]}: ${x.said}.`),
  };
}

// ---- p122: the roll as dice on the table ----
/**
 * Where the roll's dice lie: the sea beside the island nearest the board's near edge (the bottom of the picture, then its right),
 * or -1 when the board has no sea. cells: [q, r] each; sea[i]; near[i].
 */
export function diceShore(cells, sea, near) {
  let best = -1;
  cells.forEach(([q, r], i) => {
    if (!sea[i] || !near[i].some((m) => !sea[m])) return;
    if (best < 0 || r > cells[best][1] || (r === cells[best][1] && q + r / 2 > cells[best][0] + cells[best][1] / 2)) best = i;
  });
  return best;
}
/**
 * The roll as two small dice, side by side on the table at `at`: model pieces named for the faces the rules threw (die1 to die6),
 * never thrown again here. roll: the position's own [a, b], or null (then none). They tumble in under the toss key "roll".
 */
export const rollDice = (roll, at, rgb = null) => (roll && at >= 0 ? roll.map((n, i) => ({ kind: "model", name: `die${n}`, at, dx: i ? 0.3 : -0.3, dy: i ? 0.06 : -0.06, size: 1, turn: i ? 0.5 : -0.35, rgb, toss: "roll" })) : []);
