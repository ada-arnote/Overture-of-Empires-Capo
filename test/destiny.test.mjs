// SPDX-License-Identifier: AGPL-3.0-or-later
// Destiny, stage H1 (ruling 186 as amended; hero-mode.md option C): the arc clock and its act windows, the four
// counters, armour's two charges, the heir taking up the arc, the save's label, and Destiny off leaving a game exactly
// as it was (the same state hash as before Destiny existed).
import { test } from "node:test";
import assert from "node:assert/strict";
import { newWorldGame } from "../src/story/turn.js";
import { DESTINY, counterMoves, destinyTag, guardFall, keepDestiny, newDestiny, settleDestiny } from "../src/story/destiny.js";
import { keepMore } from "../src/story/more.js";
import { SAVE_NAMES, storySaveWords } from "../site/bridge.js";

const geo = { name: (c) => ({ PER: "Peru", CHL: "Chile", BOL: "Bolivia" })[c] || c };
const game = (extra = {}) => { const g = newWorldGame("PER", "nation", "destiny test", { destiny: { armour: false }, ...extra }); g.gauge = { PER: { s: [2, g.date, ""], t: [2, g.date, ""], m: [2, g.date, ""] } }; return g; };
// a date `m` months after 2026-12-01
const at = (m) => { const y = 2026 + Math.floor((11 + m) / 12), mo = ((11 + m) % 12) + 1; return `${y}-${String(mo).padStart(2, "0")}-01`; };

test("Destiny is chosen only at the start: a new game carries the block, a game without it has none", () => {
  const off = newWorldGame("PER", "nation", "s1"), on = newWorldGame("PER", "nation", "s1", { destiny: { armour: true } });
  assert.equal(off.destiny, undefined);
  assert.equal(on.destiny.act, "call");
  assert.equal(on.destiny.armour, DESTINY.armour);
  assert.equal(on.destiny.charges, 2);
  assert.equal(newWorldGame("PER", "nation", "s1", { destiny: {} }).destiny.armour, 0, "armour is off unless chosen");
  assert.ok(on.destiny.hero.name, "the leader seat has a name");
  const leader = newWorldGame("PER", "leader", "s1", { destiny: {}, character: { name: "Ana Quispe" } });
  assert.equal(leader.destiny.hero.name, "Ana Quispe", "in Leader play the protagonist is the person played");
  // a running game is never switched on: keepMore keeps no block for a game that had none
  assert.equal(keepMore({ ...off, turn: 4 }, () => true, () => true).destiny, undefined);
  assert.equal(Object.hasOwn(keepMore({ ...off, turn: 4 }, () => true, () => true), "destiny"), false);
  assert.equal(keepDestiny({ on: 0, act: "rise" }), undefined);
});

test("the counters move by fixed tests on the receipt, at most two a turn each, every reason in the parts", () => {
  const lines = [
    { fact: ["war", "CHL", "PER"] }, { fact: ["treaty", "PER", "BOL", "trade"] }, { fact: ["took", "CHL", "PER", 1] }, { fact: ["took", "CHL", "PER", 1] }, { fact: ["took", "CHL", "PER", 1] },
    { fact: ["took", "PER", "CHL", 1] }, { met: "grow" }, { promise: ["p1", "broken"] }, { fact: ["war", "CHL", "BOL"] },
  ];
  const moves = counterMoves(lines, "PER", geo.name, (id) => (id === "p1" ? { from: "CHL" } : null));
  assert.deepEqual(moves.filter(([k]) => k === "feud").map(([, w]) => w), ["war with Chile", "Chile breaks a promise to you"]);
  assert.equal(moves.filter(([k]) => k === "shame").length, 3);
  assert.equal(moves.filter(([k]) => k === "bond").length, 1);
  assert.equal(moves.filter(([k]) => k === "resolve").length, 2);
  const g = game();
  g.promises = [{ id: "p1", from: "CHL", to: "PER", status: "broken" }];
  const out = settleDestiny(g, lines, at(1), geo);
  assert.deepEqual(g.destiny.c, { bond: 1, feud: 2, shame: 2, resolve: 2 }, "three lost provinces move shame by two, not three");
  const line = out.find((x) => x.destiny?.counters);
  assert.match(line.text, /^Destiny: bond \+1 \(a treaty with Bolivia\), feud \+2/);
  assert.ok(line.parts.length >= 7 && line.parts.every(([w, n]) => typeof w === "string" && n === 1));
  assert.deepEqual(settleDestiny(game(), [{ fact: ["war", "CHL", "BOL"] }], at(1), geo), [], "nothing of the player's, nothing on the receipt");
});

test("the arc clock: each act opens on its window, only after the least months, and a failure sends the arc to the low point", () => {
  const g = game(), d = g.destiny;
  // the call: a step taken, but not before six months
  settleDestiny(g, [{ fact: ["treaty", "PER", "BOL", "trade"] }], at(2), geo);
  assert.equal(d.act, "call");
  const open = settleDestiny(g, [], at(6), geo).find((x) => x.destiny?.act);
  assert.equal(d.act, "rise");
  assert.match(open.text, /a new act opens for .+, the rise \(a first step taken/);
  assert.ok(open.parts.some(([w, n]) => w === "least months" && n === DESTINY.least));
  // the rise waits on a rival: time alone does not open it
  settleDestiny(g, [], at(30), geo);
  assert.equal(d.act, "rise");
  settleDestiny(g, [{ fact: ["war", "CHL", "PER"] }, { fact: ["broke", "CHL", "PER"] }], at(31), geo);
  assert.equal(d.act, "rival");
  // a failure (land ceded for good) sends the arc to the low point at once, from the rival
  settleDestiny(g, [{ fact: ["ceded", "PER", "CHL", 1] }], at(32), geo);
  assert.equal(d.act, "low");
  // the comeback: two resolve gained since the low point, after six months
  settleDestiny(g, [{ fact: ["took", "PER", "CHL", 1] }, { met: "grow" }], at(34), geo);
  assert.equal(d.act, "low", "not before six months in the act");
  settleDestiny(g, [], at(38), geo);
  assert.equal(d.act, "comeback");
  settleDestiny(g, [{ reckon: {} }], at(44), geo);
  assert.equal(d.act, "legacy");
  assert.deepEqual(d.acts.map(([k]) => k), ["call", "rise", "rival", "low", "comeback", "legacy"]);
  // the legacy is the last act: nothing moves it on
  settleDestiny(g, [{ fact: ["ceded", "PER", "CHL", 1] }], at(60), geo);
  assert.equal(d.act, "legacy");
});

test("armour: two charges, each turning a falling government into a costly setback; the third fall goes through", () => {
  const g = game({ destiny: { armour: true } }), d = g.destiny;
  d.act = "rival"; d.since = at(0);
  const fall = (m) => {
    const lines = [{ ok: false, country: "PER", text: "Peru: the government falls; a new council takes its seats, the time the ambition has been held starts again, and a year's income is lost (the mandate stood at rejected at the end of 3 years running)", fall: { mode: "nation" } }];
    g.falling = { mode: "nation", at: at(m) }; g.fell = [...(g.fell || []), { date: at(m), mode: "nation" }];
    const held = guardFall(g, lines, at(m));
    return { lines, held, out: settleDestiny(g, [...lines, ...held], at(m), geo) };
  };
  const one = fall(12);
  assert.equal(g.falling, undefined, "the government keeps office");
  assert.equal(g.fell.length, 0);
  assert.equal(one.lines[0].fall, undefined);
  assert.match(one.lines[0].text, /^Peru: the government would fall \(the mandate stood at rejected .+\), but Destiny's armour holds it; a year's income is still lost/);
  assert.match(one.held[0].text, /^Destiny: the armour turns a fatal blow into a setback: .+ keeps office, the mandate at doubted\. Cost: stability a step down, shame \+1; 1 of 2 charges left$/);
  assert.deepEqual(one.held[0].parts, [["stability", -1], ["shame", 1], ["armour charges left", 1]]);
  assert.equal(g.gauge.PER.s[0], 1);
  assert.equal(g.gauge.PER.m[0], 1);
  assert.equal(d.act, "low", "a blow turned aside is still a fall in the story");
  fall(24);
  assert.equal(d.charges, 0);
  const three = fall(36);
  assert.deepEqual(three.held, [], "no charge left: the fall stands");
  assert.ok(g.falling, "scale.js carries it out");
  assert.ok(three.lines[0].fall);
  assert.equal(d.c.shame, 3, "one shame for each blow");
  // armour off: a fall goes through untouched
  const h = game(); h.falling = { mode: "nation", at: at(12) };
  assert.deepEqual(guardFall(h, [{ fall: { mode: "nation" }, country: "PER", text: "x" }], at(12)), []);
  assert.ok(h.falling);
});

/** Years until the protagonist's yearly draw says they die, from `from` on. */
function deathYear(g, from) { for (let m = from; m < from + 12 * 80; m += 12) { const before = g.destiny.hero.gen, ch = g.destiny.charges, out = settleDestiny(g, [], at(m), geo); if (g.destiny.hero.gen !== before || g.destiny.charges !== ch) return { m, out }; } return null; }

test("the leader dies: armour turns the first deaths aside, then the arc passes to the heir with a beat on the receipt", () => {
  const g = game({ destiny: { armour: true } }), d = g.destiny;
  d.hero.born = 1940; d.act = "ordeal"; d.c.bond = 4; // eighty-six: one year in five
  const first = deathYear(g, 12);
  assert.ok(first, "an old leader's death is drawn");
  assert.equal(d.charges, 1);
  assert.match(first.out[0].text, /is struck down and lives/);
  assert.equal(d.hero.gen, 1);
  deathYear(g, first.m + 12);
  assert.equal(d.charges, 0);
  const was = d.hero.name, heir = deathYear(g, 12 * 40);
  assert.ok(heir);
  assert.equal(d.hero.gen, 2);
  assert.notEqual(d.hero.name, was);
  assert.equal(d.heirs, 1);
  assert.equal(d.c.bond, 0, "the bond is the heir's to make again");
  const beat = heir.out.find((x) => x.destiny?.heir);
  assert.match(beat.text, new RegExp(`^Destiny: ${was} dies, aged \\d+\\. The arc passes to the heir, ${d.hero.name}, aged \\d+, in the `));
  assert.ok(beat.parts.some(([w]) => w === "age"));
  assert.ok(g.people.some((p) => p.name === was && p.status === "dead"));
  // the same seed draws the same deaths: replayable
  const g2 = game({ destiny: { armour: true } }); g2.destiny.hero.born = 1940; g2.destiny.act = "ordeal";
  assert.equal(deathYear(g2, 12).m, first.m);
  // in Leader play the player goes on as the heir
  const l = newWorldGame("PER", "leader", "destiny test", { destiny: {}, character: { name: "Ana Quispe", role: "president" } });
  l.destiny.hero.born = 1930;
  deathYear(l, 12);
  assert.equal(l.character.name, l.destiny.hero.name);
  assert.equal(l.character.role, "president");
});

test("the save's label: the tag, the app's file name and its words", () => {
  const off = newWorldGame("PER", "nation", "s"), on = newWorldGame("PER", "nation", "s", { destiny: {} }), armour = newWorldGame("PER", "nation", "s", { destiny: { armour: true } });
  assert.equal(destinyTag(off), "");
  assert.equal(destinyTag(on), "Destiny: Epic");
  assert.equal(destinyTag(armour), "Destiny: Epic, with armour");
  assert.equal(SAVE_NAMES.story({ ...on, turn: 12 }, "Peru"), "capo-Peru-destiny-turn-12");
  assert.equal(SAVE_NAMES.story({ ...off, turn: 12 }, "Peru"), "capo-Peru-turn-12");
  assert.equal(storySaveWords("capo-Peru-destiny-turn-12"), "Peru, turn 12, Destiny");
  assert.equal(storySaveWords("capo-POL-destiny-turn-3", { POL: "Poland" }), "Poland, turn 3, Destiny");
  assert.equal(storySaveWords("capo-Peru-turn-12"), "Peru, turn 12");
  // the block survives a save, checked
  const kept = keepMore({ ...on, turn: 3 }, () => true, () => true).destiny;
  assert.deepEqual(kept, keepDestiny(on.destiny));
  assert.deepEqual(keepDestiny({ ...on.destiny, act: "nonsense", charges: 7, c: { bond: 40 } }, "2030-01-01").act, "call");
  assert.equal(keepDestiny({ ...armour.destiny, charges: 7 }).charges, 0);
});

test("Destiny off plays the very game it played before Destiny; on, it replays identically", async () => {
  const { worlds, shape, playGame } = await import("../tools/storyrun.mjs");
  const { staged } = await import("../src/story/presets.js");
  const w = worlds(), sh = shape(w.earth, w.disputes, w.cities), sc = staged(w.presets.find((p) => p.id === "late-2026"));
  const opts = { pace: "lively", kind: "expand", turns: 36, jump: "1m", seed: "destiny off late-2026" };
  // recorded on stage-0 (d2198a1) before destiny.js existed: a rules change that moves it records it again
  const off = playGame(sc, sh, opts);
  assert.equal(off.hash, 602328567);
  const on = playGame(sc, sh, { ...opts, destiny: "on" }); // replays with Destiny on: the harness runs below
  assert.ok(on.out.destiny.acts >= 1, "the arc moves in a war-going game");
  // from H2 the cards of the arc take some draws, so the world differs from a plain game; it must still replay the same
  assert.equal(playGame(sc, sh, { ...opts, destiny: "on" }).hash, on.hash, "a Destiny game replays identically");
});
