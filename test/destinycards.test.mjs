// SPDX-License-Identifier: AGPL-3.0-or-later
// Destiny's cards (stage H2): each is well formed, fits every era's words, gives a way forward, and chains resolve.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DECK, cardOf } from "../src/story/events.js";
import { cardFits } from "../src/story/deckcards.js";
import { voiceFor } from "../src/story/voice.js";
import { GENRE_IDS } from "../src/story/genres.js";
import { ACTS, COUNTERS } from "../src/story/destiny.js";

const cards = DECK.filter((c) => c.dest), ACT_IDS = ACTS.map(([k]) => k), TONES = ["bond", "feud", "shame", "resolve", "quiet", "war", "court", "twist"];
const dests = (c) => c.choices.flatMap((x) => [x.fx, x.win, x.lose].filter(Boolean).map((f) => f.dest).filter(Boolean));

test("every Destiny card is well formed", () => {
  assert.ok(cards.length >= 1);
  assert.equal(new Set(cards.map((c) => c.id)).size, cards.length, "ids are unique");
  for (const c of cards) {
    const at = c.id;
    assert.match(c.id, /^d[yg]-/, at);
    assert.ok(c.act.length && c.act.every((a) => ACT_IDS.includes(a)), `${at}: acts`);
    assert.ok(!c.genres || c.genres.every((g) => GENRE_IDS.includes(g)), `${at}: genres`);
    assert.ok(TONES.includes(c.tone), `${at}: tone`);
    assert.ok([].concat(c.text).length >= 3, `${at}: three tellings`);
    assert.ok(c.choices.length >= 2 && c.choices.length <= 4, `${at}: choices`);
    assert.equal(c.choices.filter((x) => x.idle).length, 1, `${at}: one idle choice`);
    for (const x of c.choices) assert.ok(x.risk ? [].concat(x.said).length === 2 : [].concat(x.said).length >= 1, `${at}: said`);
    for (const d of dests(c)) for (const [k, n] of Object.entries(d)) assert.ok(COUNTERS.includes(k) && Math.abs(n) <= 2, `${at}: counter ${k} ${n}`);
    for (const x of c.choices) for (const f of [x.fx, x.win, x.lose].filter(Boolean)) if (f.then) { const t = cardOf(f.then); assert.ok(t && t.dest && t.only, `${at}: then ${f.then} is a Destiny follow-up`); }
    if (c.only) assert.ok(cards.some((k) => k.choices.some((x) => [x.fx, x.win, x.lose].some((f) => f?.then === c.id))), `${at}: a follow-up something leads to`);
  }
});

test("every Destiny card fits the words of an old, a middle and a modern world", () => {
  for (const date of ["0912-03-01", "1650-03-01", "1890-03-01", "2026-03-01"]) {
    const v = voiceFor(date);
    for (const c of cards) assert.ok(cardFits(c, v), `${c.id} does not fit ${date}`);
  }
});
