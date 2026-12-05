// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo's screen in the desktop frame (capo-improve.md 4 and 1.1; site/capostage.js): the one "Needs your answer" list, the Now
// playing card's line, the map held while hidden, and "Who would come" through story rules 12's callAnswer when it is there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { newWorldGame } from "../src/story/turn.js";
import { comeNote, comeRow, countWords, holdWhileHidden, monthYear, needsAnswer, openCount, stageLine, whoWouldCome } from "../site/capostage.js";

const NAMES = { POL: "Poland", RUS: "Russia", DEU: "Germany", LTU: "Lithuania", USA: "United States", BLR: "Belarus" };
const name = (c) => NAMES[c] || c;
const game = (extra = {}) => ({ ...newWorldGame("POL", "nation", "s1"), date: "2027-03-14", turn: 14, ...extra });
const words = { name, place: (id) => ({ "POL-1": "Lublin" })[id] || id, what: (k) => (k === "peace" ? "peace" : `a ${k} treaty`), date: (d) => d, card: () => "The mill owners of Lodz", seats: [["war", "Minister of war"], ["purse", "Treasurer"]] };

test("Needs your answer: every kind of matter, each with the sheet that answers it, and only open ones counted", () => {
  const g = game({
    treaties: [{ pair: "LTU|POL", kind: "defence" }], call: { from: "LTU", on: "BLR", since: "2027-03-01" },
    crisis: { a: "RUS", b: "POL", id: "POL-1", due: "2027-04-14" }, due: { from: "RUS" }, incident: { from: "BLR", id: "POL-1" },
    offers: [{ from: "RUS", kind: "peace", date: "2027-03-01" }, { from: "DEU", kind: "trade", date: "2027-03-01" }],
    event: { id: "x", pick: 1 }, unrest: { POL: { who: "the miners" } },
    promises: [{ id: "p1", kind: "end-war", status: "open", from: "POL", to: "POL", terms: "RUS", due: "2027-05-01" }, { id: "p2", kind: "pay", status: "open", from: "POL", to: "RUS", due: "2031-01-01" }],
    council: { seats: { war: null, purse: { name: "A" } }, trusted: null, former: [] },
    orders: [{ verb: "PEACE", target: "RUS" }],
  });
  const rows = needsAnswer(g, words);
  assert.deepEqual(rows.map((r) => r.kind), ["call", "demand", "tribute", "incident", "offer", "offer", "card", "unrest", "promise", "seat"]);
  assert.equal(rows[0].text, "Lithuania calls you to its war against Belarus");
  assert.match(rows[0].sub, /defence treaty/);
  assert.equal(rows[1].text, "Russia demands Lublin");
  assert.equal(rows.find((r) => r.kind === "offer" && r.done)?.text, "Russia offers peace", "an offer accepted by order is answered");
  assert.equal(rows.find((r) => r.kind === "card").done, true, "a card with a choice is answered");
  assert.equal(rows.find((r) => r.kind === "promise").tab, "promises", "only the promise falling due within three months");
  assert.equal(rows.find((r) => r.kind === "seat").sheet, "advisors");
  assert.equal(rows.find((r) => r.kind === "unrest").sheet, "realm");
  assert.equal(openCount(rows), 8);
  assert.equal(countWords(1), "1 matter needs your answer.");
  assert.equal(countWords(0), "Nothing needs your answer.");
  assert.deepEqual(needsAnswer(game({ mode: "citizen", call: g.call })), [], "a citizen is asked nothing by the world");
  assert.deepEqual(needsAnswer(null), []);
  // lane B's owed card: offered once the first card is answered, and not before
  assert.equal(needsAnswer({ ...g, owed: { id: "y" } }, words).filter((r) => r.kind === "owed").length, 1);
  assert.equal(needsAnswer({ ...g, event: { id: "x" }, owed: { id: "y" } }, words).filter((r) => r.kind === "owed").length, 0);
});

test("the Now playing card: where you stand, the count, the narrator at work, and the end", () => {
  assert.equal(monthYear("2027-03-14"), "March 2027");
  const g = game();
  assert.deepEqual(stageLine(g, { name, open: 2 }), { line: "Poland, March 2027, turn 14. 2 matters need your answer.", turn: true, over: false });
  assert.deepEqual(stageLine(g, { name, open: 2, calling: true }), { line: "Poland, March 2027, turn 14. The narrator is writing the turn.", turn: false, over: false });
  assert.equal(stageLine({ ...g, over: { date: "2028-01-01", turn: 20 } }, { name }).over, true);
  assert.deepEqual(stageLine(null), { line: "Choosing a scenario.", turn: false, over: false });
});

test("the map draws nothing while hidden, and once when shown, with the page's last asks", () => {
  const calls = [], map = { lit: true, redraw: () => calls.push("redraw"), refresh: () => calls.push("refresh"), show: (id) => calls.push(`show ${id}`), zoomBy: (f) => calls.push(`zoom ${f}`), reset: () => calls.push("reset"), world: () => calls.push("world") };
  let hidden = false;
  const m = holdWhileHidden(map, () => hidden);
  m.refresh(); assert.deepEqual(calls, ["refresh"]);
  hidden = true; calls.length = 0;
  m.refresh(); m.show("A"); m.show("B"); m.redraw(); m.refresh();
  assert.deepEqual(calls, [], "nothing drawn while hidden");
  assert.equal(m.held(), 3);
  assert.equal(m.wake(), 0, "still hidden: nothing");
  hidden = false;
  assert.equal(m.wake(), 3);
  assert.deepEqual(calls, ["show B", "refresh", "redraw"], "the last of each, in order, then one draw");
  assert.equal(m.lit, true, "the rest passes through");
  m.world(); assert.equal(calls.at(-1), "world");
});

test("Who would come: plain words until story rules 12's callAnswer is there, then each partner's sum", () => {
  const g = game({ treaties: [{ pair: "DEU|POL", kind: "defence" }, { pair: "LTU|POL", kind: "alliance" }, { pair: "POL|USA", kind: "trade" }], wars: [{ pair: "LTU|RUS", since: "2027-01-01" }] });
  const before = whoWouldCome(g, null, "POL", "RUS");
  assert.equal(before.ready, false);
  assert.deepEqual(before.rows.map((r) => [r.code, r.ok, r.already]), [["DEU", null, false], ["LTU", true, true]], "trade is no pledge; a partner already fighting comes");
  assert.match(comeNote(before, name), /not drawn into a war you declare/);
  assert.deepEqual(comeRow(before.rows[0], name), ["Germany", "Not called", "your defence treaty"]);
  const seen = [];
  const callAnswer = (gg, geo, caller, partner, enemy) => { seen.push([caller, partner, enemy]); return { ok: false, score: 1, need: 4, parts: [["relations warm", 2], ["you declared this war", -2], ["stronger than the enemy", 1]], why: "" }; };
  const after = whoWouldCome(g, { holds: () => 1 }, "POL", "RUS", { callAnswer });
  assert.deepEqual(seen, [["POL", "DEU", "RUS"]], "called once a partner, caller first, enemy last");
  assert.deepEqual(comeRow(after.rows[0], name), ["Germany", "Stays out", "relations warm +2, you declared this war -2, stronger than the enemy +1: 1, needing 4"]);
  assert.match(comeNote(after, name), /cut back one rung \(Germany\)/);
  const broken = whoWouldCome(g, null, "POL", "RUS", { callAnswer: () => { throw new Error("x"); } });
  assert.equal(broken.rows[0].ok, null, "a rules fault reads as unknown, never stops the card");
  assert.equal(comeNote(whoWouldCome(game(), null, "POL", "RUS"), name), "You have no defence or alliance partner to call.");
});

test("Capo joins Now playing and the look, and holds its map while hidden", () => {
  const src = readFileSync(new URL("../site/game.js", import.meta.url), "utf8");
  assert.match(src, /startTableLook\(\{ bridge, skin: \(\) => false \}\)/, "the look, with no cloth on the map");
  assert.match(src, /tellStage\(/);
  assert.match(src, /holdWhileHidden\(worldMap\(/);
  assert.match(src, /onStage\(\(kind\) =>/);
  assert.match(src, /stageHidden\(\) \|\| document\.hidden/);
  assert.doesNotMatch(readFileSync(new URL("../site/game.html", import.meta.url), "utf8"), /0 0 0 3px #f6f8fb/, "the guide's light ring takes the look's focus colour");
});
