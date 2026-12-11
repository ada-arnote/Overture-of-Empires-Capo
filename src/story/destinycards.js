// SPDX-License-Identifier: AGPL-3.0-or-later
// The cards of Destiny (ruling 189.4: written by agents, no owner review pass). They come only in a Destiny game
// (events.js drawCard: the genre's lean for the act, weighted by the genre's tone) and never in a plain one, because
// every `when` reads facts (x.dact, x.dgenre ...) that factsFor gives only a Destiny game (destiny.js destinyFacts).
//
// The helper D(id, o, short, title, text, choices) builds a card; o is:
//   act     [act ids it may come in: call rise rival ordeal low comeback legacy]
//   genres  [genre ids it is for] or left out for every genre
//   tone    bond | feud | shame | resolve | quiet | war | court | twist, the genre's weight for it (genres.js tone)
//   dw      its own weight, default 10
//   cast    {slot: role}: {person: "mentor", person2: "traitor", rival: "rival"}; the card comes only when that role is
//           named and still in place, and the slot then names them (events.js castSlots)
//   if      (x) => boolean, a further condition over the facts (dbond, dfeud, dshame, dresolve 0-9; dlostMentor,
//           dlostRival; dheirs; dcharges), for a card about a counter running high or low
//   hard    true: a weighty card; the next month's draw leans half as often to Destiny
//   only    true: a follow-up (fx.then), never drawn fresh
// A choice's fx may carry dest: {bond: 1, shame: -1, ...}, at most 2 a counter (destiny.js cardCounters); with the usual
// s, t, m, rel, fav, then, after. Every card must give a way forward whatever the player picks: a fall is a result, never
// a dead end. Words are era-free (no machines, no newspapers), the way the plain deck's untagged cards are.
import { ACT_CARDS } from "./destinyacts.js";
import { GENRE_CARDS } from "./destinygenres.js";

export function DESTINY_CARDS(C, ch, risk, any) {
  const D = (id, o, short, title, text, choices) =>
    C(id, (x) => !!x.dact && o.act.includes(x.dact) && (!o.genres || o.genres.includes(x.dgenre)) && (!o.if || o.if(x)), short, title, text, choices,
      { dest: true, tone: o.tone || "quiet", ...(o.dw ? { dw: o.dw } : {}), ...(o.cast ? { cast: o.cast } : {}), ...(o.hard ? { hard: true } : {}), ...(o.only ? { only: true } : {}), ...(o.genres ? { genres: o.genres } : {}), act: o.act });
  return [...ACT_CARDS(D, ch, risk, any), ...GENRE_CARDS(D, ch, risk, any)];
}
