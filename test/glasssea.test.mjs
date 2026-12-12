// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty rules 11 (ruling 200): Traditional's seafaring add-on, off by default. Ships, the pirate, gold fields,
// island bonuses and the mist, on three scenarios of our own, at two to six players.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canon, createMatch } from "../src/core/index.js";
import { glass } from "../src/games/glass/rules.js";
import { choose } from "../src/games/glass/bot.js";
import { GOLD, NONE, shapeFor } from "../src/games/glass/corner.js";
import { SEAWAYS, seaBoard } from "../src/games/glass/sea.js";
import { SLOW, direct, inList } from "./fixtures/bots.js";

const start = (seats, sea, seed = "s") => createMatch(glass, { seed, options: { style: "classic", seats, ...(sea ? { sea } : {}) } });
const tally = (b) => b.letter.reduce((o, l) => ({ ...o, [l]: (o[l] || 0) + 1 }), {});

test("seafaring is off by default, and off leaves the game as it was", () => {
  const a = start(4), b = start(4, "off");
  assert.equal(a.position.sea, undefined);
  assert.equal(canon(a.position), canon(b.position));
  assert.equal(canon(a.legal()), canon(b.legal()));
});

test("our boards: land, gold, mist and islands as counted", () => {
  const want = {
    "sea-outer-small": [{ i: 14, g: 2, h: 18, d: 1 }, 7], "sea-outer-large": [{ i: 20, g: 2, h: 28, d: 2 }, 9],
    "sea-four-small": [{ h: 30, d: 2 }, 4], "sea-four-large": [{ h: 44, d: 2 }, 6],
    "sea-mist-small": [{ h: 14, f: 17, d: 1 }, 1], "sea-mist-large": [{ h: 21, f: 20, d: 2 }, 1],
  };
  for (const [name, [cells, islands]] of Object.entries(want)) {
    const b = seaBoard(name), t = tally(b);
    for (const [l, n] of Object.entries(cells)) assert.equal(t[l], n, `${name} ${l}`);
    assert.equal(b.islands, islands, name);
  }
});

test("the opening on the sea: a village, then a road or a ship beside it", () => {
  const m = start(3, "outer");
  m.play(m.legal().find((x) => x.do === "settlement"));
  const next = m.legal();
  assert.ok(next.every((x) => x.do === "road" || x.do === "ship"));
  assert.ok(next.some((x) => x.do === "ship"), "a coastal village may send a ship");
});

test("a gold field pays the good of the owner's choice", () => {
  const m = start(4, "outer", "gold");
  while (m.position.phase === "open") m.play(m.legal()[0]);
  const p = structuredClone(m.position), sh = shapeFor(p), at = p.good.findIndex((g, i) => g === GOLD && p.land[i] && i !== p.robber);
  const c = sh.hexCorners[at].find((k) => p.built[k] === NONE);
  p.built[c] = p.seat; p.phase = "roll";
  const n = p.num[at], faces = [Math.min(6, n - 1), n - Math.min(6, n - 1)];
  const r = glass.apply(p, { do: "roll" }, { die: () => faces.shift(), below: () => 0, pick: (l) => l[0], shuffle: (l) => [...l] });
  assert.ok(r.events.some((e) => e.kind === "gold"));
  let q = r.position;
  assert.equal(q.phase, "gold");
  const before = q.hands[q.seat][3], who = q.seat;
  q = glass.apply(q, { do: "gold", good: 3 }, { die: () => 1, below: () => 0, pick: (l) => l[0], shuffle: (l) => [...l] }).position;
  assert.equal(q.hands[who][3], before + 1);
});

for (const sea of SEAWAYS) test(`bots play ${sea} legally to the end, at two to six players`, () => {
  const k = {};
  for (const seats of SLOW ? [2, 3, 4, 5, 6] : [3, 5]) {
    const r = direct(glass, choose, { seed: `sea ${sea} ${seats}`, options: { style: "classic", seats, sea }, tiers: ["normal", "easy", "random"], each: (p, ev, m) => { k[m.do] = (k[m.do] || 0) + 1; } });
    assert.ok(r.over, `${sea} ${seats}: no end`);
  }
  assert.ok(k.ship > 0 || k.sail > 0, `${sea}: no ship at sea`);
});
