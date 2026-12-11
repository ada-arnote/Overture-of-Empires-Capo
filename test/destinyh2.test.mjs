// SPDX-License-Identifier: AGPL-3.0-or-later
// Destiny, stage H2 (ruling 189): genres, the cast, the Tragedy's final fall, table reach, ranking, the Coda record.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newWorldGame } from "../src/story/turn.js";
import { battleArmour, battlePart, cardCounters, destinyFacts, destinyLean, destinyMark, keepDestiny, rankKey, settleDestiny, storyRecord, destinyTag } from "../src/story/destiny.js";
import { GENRE_IDS, GENRES, genreOf, keepGenre, keepReach } from "../src/story/genres.js";

const geo = { name: (c) => c, home: () => "", holds: () => true, owner: () => "" };
const game = (genre = "epic", reach = "story", extra = {}) => newWorldGame("PER", "nation", "h2 test", { destiny: { genre, reach, ...extra } });
const at = (m) => { const y = 2026 + Math.floor((11 + m) / 12), mo = ((11 + m) % 12) + 1; return `${y}-${String(mo).padStart(2, "0")}-01`; };

test("ten genres, each a preset over one engine; a game begins in its genre's state", () => {
  assert.equal(GENRE_IDS.length, 10);
  for (const id of GENRE_IDS) { const g = game(id), G = GENRES[id]; assert.equal(g.destiny.genre, id); assert.equal(g.destiny.act, G.start.act || "call"); for (const [k, n] of Object.entries(G.start.counters || {})) assert.equal(g.destiny.c[k], n, `${id} ${k}`); assert.equal(G.lean.length, 7); }
  assert.equal(game("exile").destiny.act, "low");
  assert.equal(game("tragedy").destiny.genre, "tragedy");
  assert.equal(keepGenre("nonsense"), "epic"); assert.equal(keepReach("nonsense"), "story"); assert.equal(newWorldGame("PER", "nation", "s", { destiny: {} }).destiny.genre, "epic");
  assert.deepEqual(GENRE_IDS.filter((id) => genreOf(id).final), ["tragedy"], "only the Tragedy may fall for good");
});

test("the fall is final only in the Tragedy: the others get a comeback window, the Tragedy an ending", () => {
  const sink = (genre) => { const g = game(genre); Object.assign(g.destiny, { act: "low", since: at(0) }); return g; };
  const t = sink("tragedy"); settleDestiny(t, [], at(11), geo); assert.equal(t.destiny.ended, undefined);
  const out = settleDestiny(t, [{ met: "grow" }, { fact: ["took", "PER", "CHL", 1] }], at(13), geo);
  assert.equal(t.destiny.ended, "downfall"); assert.equal(t.destiny.act, "low"); assert.ok(out.some((x) => x.destiny?.ended));
  settleDestiny(t, [{ met: "grow" }], at(40), geo); assert.equal(t.destiny.act, "low", "no comeback after the downfall");
  const e = sink("epic"); settleDestiny(e, [], at(12), geo); assert.equal(e.destiny.act, "low"); settleDestiny(e, [], at(25), geo); assert.equal(e.destiny.act, "comeback", "the long road back opens by itself");
});

test("the cast: a mentor is named when the rise opens, written to the story record; keepDestiny keeps it", () => {
  const g = game();
  g.council ||= { seats: {} };
  const out = settleDestiny(g, [{ fact: ["treaty", "PER", "BOL", "trade"] }], at(6), { ...geo, rivals: () => [] });
  assert.equal(g.destiny.act, "rise");
  const kept = keepDestiny(g.destiny, g.date);
  assert.deepEqual(kept.cast, g.destiny.cast); assert.equal(kept.genre, "epic"); assert.deepEqual(keepDestiny({ ...g.destiny, genre: "x", reach: "y", cast: { mentor: { name: 3 } } }, "2030-01-01").genre, "epic");
  assert.ok(Array.isArray(out));
  const rec = storyRecord(g);
  assert.equal(rec.kind, "destiny"); assert.equal(rec.genre, "epic"); assert.deepEqual(Object.keys(rec.counters), ["bond", "feud", "shame", "resolve"]); assert.ok(rec.hero.name);
});

test("a card's own counter moves are clamped, shown on the receipt, and a plain game reads no Destiny facts", () => {
  const g = game();
  assert.deepEqual(cardCounters(g, { bond: 5, shame: -1 }), ["Destiny: bond +2"]);
  assert.equal(g.destiny.c.bond, 2); assert.equal(g.destiny.got.bond, 2);
  assert.deepEqual(cardCounters(g, { bond: 2, feud: 1 }), ["Destiny: bond +2, feud +1"]);
  assert.deepEqual(destinyFacts(newWorldGame("PER", "nation", "plain")), {});
  assert.equal(destinyFacts(g).dact, "call");
  assert.equal(destinyLean(g), genreOf("epic").lean[0]); assert.equal(destinyLean(g, true), Math.floor(genreOf("epic").lean[0] / 2));
  assert.equal(destinyLean({}), 0);
});

test("table reach: story leaves battles alone; light spends armour visibly; full sets the act's condition as a shown part", () => {
  const s = game("epic", "story", { armour: true }), l = game("epic", "light", { armour: true }), f = game("epic", "full", { armour: true });
  const beat = () => ({ band: "failed" });
  assert.equal(battleArmour(s, "PER", beat()), ""); assert.equal(s.destiny.charges, 2);
  const b = beat(), words = battleArmour(l, "PER", b);
  assert.match(words, /armour is spent/); assert.equal(b.band, "costly"); assert.equal(l.destiny.charges, 1); assert.equal(l.destiny.c.shame, 1);
  assert.equal(battleArmour(l, "CHL", beat()), "", "only the player's own push");
  assert.equal(battleArmour(l, "PER", { band: "clean" }), "");
  assert.equal(battlePart(s, "PER"), null); assert.equal(battlePart(l, "PER"), null);
  f.destiny.act = "rival"; assert.deepEqual(battlePart(f, "PER"), ["Destiny: the rival", -5]);
  f.destiny.act = "comeback"; assert.equal(battlePart(f, "PER")[1], 5);
  f.destiny.act = "rise"; assert.equal(battlePart(f, "PER"), null); assert.equal(battlePart(f, "CHL"), null);
});

test("Destiny games are marked and ranked apart", () => {
  const g = game("shonen", "light", { armour: true }), plain = newWorldGame("PER", "nation", "p");
  assert.equal(destinyTag(g), "Destiny: Shonen, with armour, light reach"); assert.deepEqual(destinyMark(g), { destiny: true, genre: "shonen", armour: true, reach: "light", ended: "", act: "call", tag: "Destiny: Shonen, with armour, light reach" });
  assert.equal(rankKey(g), "destiny:shonen"); assert.equal(rankKey(plain), "plain"); assert.equal(destinyMark(plain), null);
});

test("a Destiny game replays to the same state, card for card", async () => {
  const { worlds, shape, playGame } = await import("../tools/storyrun.mjs");
  const { staged } = await import("../src/story/presets.js");
  const w = worlds(), sh = shape(w.earth, w.disputes, w.cities), sc = staged(w.presets.find((p) => p.id === "late-2026"));
  const o = { pace: "lively", kind: "expand", turns: 24, jump: "1m", seed: "h2 replay", destiny: "on", genre: "shonen", reach: "full" };
  const a = playGame(sc, sh, o), b = playGame(sc, sh, o);
  assert.equal(a.hash, b.hash);
  assert.notEqual(playGame(sc, sh, { ...o, genre: "tragedy" }).hash, a.hash, "the genre shapes the game");
});
