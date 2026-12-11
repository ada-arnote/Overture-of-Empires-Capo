// SPDX-License-Identifier: AGPL-3.0-or-later
// p60, the shared table: no turn banner on an offer, lines a game keeps to the log, where the keyboard lands, and Grain and
// Glass's use of each.
import { test } from "node:test";
import assert from "node:assert/strict";
import { heraldKey, landing, linesOf, shownOf, turnKey } from "../site/shell.js";
import { hush, noteOffers, offerBook, quietOffer } from "../site/glassview.js";

test("the turn banner skips a position where the person only answers an offer, and comes on their own turn", () => {
  const at = { seed: "s", round: 3, seat: 0, solo: true };
  assert.equal(heraldKey({ ...at, answering: true }), "");
  assert.equal(heraldKey({ ...at, off: true }), "");
  assert.equal(heraldKey(at), turnKey("s", 3, 0, true));
  // the shell keeps the key it last showed: an offer in a bot's turn keeps nothing, so the real turn of that round still shows it
  let shown = "";
  const herald = (p) => { const k = heraldKey(p); if (!k || k === shown) return false; shown = k; return true; };
  assert.equal(herald({ ...at, answering: true }), false);
  assert.equal(herald(at), true);
  assert.equal(herald(at), false); // once a round
});

test("lines a game marks log only go to the log and not to a pop-up", () => {
  const events = [{ kind: "ask", n: 1 }, { kind: "roll" }, { kind: "none" }, { kind: "build" }];
  const said = linesOf(events, (e) => (e.kind === "none" ? "" : `line ${e.kind}`));
  assert.deepEqual(said.map(([, t]) => t), ["line ask", "line roll", "line build"]);
  assert.deepEqual(shownOf(said, (e) => e.kind === "ask"), ["line roll", "line build"]);
  assert.deepEqual(shownOf(said, undefined), ["line ask", "line roll", "line build"]); // a game without the hook shows them all
});

test("the keyboard lands on the first place that can take it, the game's own first", () => {
  const ok = (e) => !!e && !e.off, card = { name: "card" }, main = { name: "main" };
  let asked = 0;
  assert.equal(landing(ok, () => card, null, () => { asked++; return main; }), card);
  assert.equal(asked, 0); // the main button is not even looked for
  assert.equal(landing(ok, () => null, null, () => main), main); // no card of its own: the main button, as before
  assert.equal(landing(ok, () => ({ off: true }), main), main);
  assert.equal(landing(ok, () => null), null);
});

test("Pastorale of Plenty: trades between others and repeated offers are log only", () => {
  const me = 0, book = offerBook();
  // between two bots: log only; an open offer to everyone may be yours to take: said
  assert.equal(quietOffer({ kind: "ask", seat: 1, to: 2 }, me, book, 2), true);
  assert.equal(quietOffer({ kind: "offer", seat: 1, to: 2, yes: true }, me, book, 2), true);
  assert.equal(quietOffer({ kind: "take", seat: 2, from: 1, to: -1 }, me, book, 2), true);
  assert.equal(quietOffer({ kind: "post", seat: 1, to: -1 }, me, book, 2), false);
  // the first offer to me in a turn is said; the second of that turn is log only (its card says it)
  const ask = { kind: "ask", seat: 1, to: me, give: 0, get: 1, n: 1, k: 1 };
  noteOffers(book, [ask], 2, me);
  assert.equal(quietOffer(ask, me, book, 2), false);
  noteOffers(book, [{ kind: "offer", seat: 1, to: me, yes: false }], 2, me);
  noteOffers(book, [ask], 2, me);
  assert.equal(quietOffer(ask, me, book, 2), true);
  noteOffers(book, [ask], 3, me); // a new turn starts again
  assert.equal(quietOffer(ask, me, book, 3), false);
  // no more offers this turn: what follows from that player is log only
  hush(book, 3, 1, me);
  assert.equal(quietOffer({ kind: "offer", seat: 1, to: me, yes: false, countered: false }, me, book, 3), true);
  // not a trade, or several people at one screen: shown
  assert.equal(quietOffer({ kind: "roll", seat: 1 }, me, book, 3), false);
  assert.equal(quietOffer({ kind: "ask", seat: 1, to: 2 }, -1, book, 3), false);
});
