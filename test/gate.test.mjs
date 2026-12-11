// SPDX-License-Identifier: AGPL-3.0-or-later
// The gate (src/core/gate.js) and the build targets it reads (src/core/targets.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMatch, packGame, unpackGame } from "../src/core/index.js";
import { WHY, gate } from "../src/core/gate.js";
import { CATALOGUE, MODES, TARGETS } from "../src/core/targets.js";
import * as bannersRules from "../src/games/banners/rules.js";
import * as fableRules from "../src/games/fable/rules.js";
import * as gardenRules from "../src/games/garden/rules.js";
import * as glassRules from "../src/games/glass/rules.js";
import * as inchRules from "../src/games/inch/rules.js";
import * as marginsRules from "../src/games/margins/rules.js";
import * as stackingRules from "../src/games/stacking/rules.js";
import * as tileRules from "../src/games/tile/rules.js";

const RULES = { banners: bannersRules, fable: fableRules, garden: gardenRules, glass: glassRules, inch: inchRules, margins: marginsRules, stacking: stackingRules, tile: tileRules };
const GAMES = Object.entries(RULES).map(([id, r]) => r[id]);
const PURPOSES = ["new", "join", "link", "continue"];
const refused = (r) => assert.deepEqual([r.ok, r.as, r.why], [false, "replay", WHY]);
/** A link made and read back as the site does, so the options are the ones a link really carries. */
const viaLink = (game, options) => {
  const m = createMatch(game, { options, seed: "gate" }), seats = m.options.seats;
  return unpackGame(packGame(m, Array(seats).fill("normal"), Array.from({ length: seats }, (_, i) => [i, i])), [game]).match.options;
};

test("phase 0: the web target refuses a Capo-set link", () => {
  for (const id of ["banners", "fable", "glass", "inch"]) {
    const options = viaLink(RULES[id][id], { style: "ours" });
    assert.equal(options.style, "ours");
    refused(gate("web", id, options, { purpose: "link" }));
    refused(gate("web", id, options, { purpose: "join" }));
    assert.equal(gate("desktop", id, options, { purpose: "link" }).ok, true);
  }
});

test("a save in any set continues, on either target", () => {
  for (const [id, c] of Object.entries(CATALOGUE)) for (const style of c.sets) for (const target of Object.keys(TARGETS)) {
    const options = { style, ...Object.fromEntries(c.expansions.map((x) => [x, true])) };
    assert.deepEqual(gate(target, id, options, { purpose: "continue", needs: ["anything new"] }), { ok: true });
  }
  assert.deepEqual(gate("web", "not a game", {}, { purpose: "continue" }), { ok: true });
});

test("the desktop target accepts every game, set, expansion, open option and mode", () => {
  for (const [id, c] of Object.entries(CATALOGUE)) for (const style of c.sets) for (const purpose of PURPOSES) for (const mode of MODES) {
    const options = { style, ...Object.fromEntries(c.expansions.map((x) => [x, true])), ...Object.fromEntries(c.open.map((x) => [x, 1])) };
    assert.deepEqual(gate("desktop", id, options, { purpose, mode, needs: ["a feature not named yet"] }), { ok: true }, `${id} ${style} ${purpose} ${mode}`);
  }
});

test("the web target: listed games, Traditional, Play's options", () => {
  for (const id of ["banners", "fable", "glass", "inch"]) {
    const game = RULES[id][id], played = viaLink(game, { style: "classic" });
    for (const purpose of ["new", "join", "link"]) assert.deepEqual(gate("web", id, played, { purpose }), { ok: true });
    for (const style of ["ours", "custom"]) refused(gate("web", id, { style }, { purpose: "new" }));
    for (const x of CATALOGUE[id].expansions) {
      refused(gate("web", id, { style: "classic", [x]: true }, { purpose: "new" }));
      assert.equal(gate("web", id, { style: "classic", [x]: false }, { purpose: "new" }).ok, true);
    }
  }
  for (const id of ["garden", "stacking", "tile", "margins"]) refused(gate("web", id, { style: "classic" }, { purpose: "new" })); // early games
  refused(gate("web", "banners", { style: "classic", marks: { any: "marks" } }, { purpose: "link" })); // a legacy campaign's game
  assert.equal(gate("web", "inch", { style: "classic", people: 2 }, { purpose: "join", mode: "live" }).ok, true);
  refused(gate("web", "nothing", {}, { purpose: "new" }));
});

test("unknown needs on the web refuse; no needs, or an empty list, pass", () => {
  refused(gate("web", "fable", { style: "classic" }, { purpose: "link", needs: ["a feature not named yet"] }));
  refused(gate("web", "fable", { style: "classic" }, { purpose: "new", needs: "one" }));
  for (const needs of [undefined, null, []]) assert.equal(gate("web", "fable", { style: "classic" }, { purpose: "link", needs }).ok, true);
});

test("old links without needs are still judged by their options", () => {
  refused(gate("web", "glass", { style: "custom" }, { purpose: "link" }));
  refused(gate("web", "fable", { style: "classic", boats: true }, { purpose: "link" }));
  assert.equal(gate("web", "glass", { style: "classic" }, { purpose: "link" }).ok, true);
  assert.equal(gate("web", "banners", {}, { purpose: "link" }).ok, true); // no style: the game's normal set, Traditional
  refused(gate("web", "garden", {}, { purpose: "link" }));
});

test("a mode outside the target refuses; a bad target or purpose is a mistake in the caller", () => {
  refused(gate("web", "fable", { style: "classic" }, { purpose: "join", mode: "rooms" }));
  assert.throws(() => gate("phone", "fable", {}, { purpose: "new" }), TypeError);
  assert.throws(() => gate("web", "fable", {}, {}), TypeError);
});

test("the catalogue covers every game's every set, expansion and open option", () => {
  assert.deepEqual(Object.keys(CATALOGUE).sort(), GAMES.map((g) => g.id).sort());
  for (const g of GAMES) {
    const c = CATALOGUE[g.id], o = g.options;
    assert.deepEqual([...c.sets].sort(), [...o.style.values].sort(), `${g.id}: sets`);
    assert.equal(c.normal, o.style.normal, `${g.id}: the normal set`);
    assert.deepEqual([...c.open].sort(), Object.keys(o).filter((k) => o[k].check).sort(), `${g.id}: open options`);
    for (const x of RULES[g.id].EXPANSIONS || []) assert.ok(c.expansions.includes(x), `${g.id}: expansion ${x}`);
    for (const x of c.expansions) assert.deepEqual(o[x]?.values, [false, true], `${g.id}: ${x} is an on or off option`);
  }
  assert.deepEqual([...CATALOGUE.inch.expansions].sort(), ["boats", "cities"]); // Rhapsody of Realms names its expansions in its page, not in EXPANSIONS
});

test("the desktop target lists every set of every game; the web target is a part of it", () => {
  for (const g of GAMES) for (const style of g.options.style.values) assert.ok(TARGETS.desktop.games[g.id]?.sets.includes(style), `${g.id} ${style}`);
  for (const [id, w] of Object.entries(TARGETS.web.games)) {
    const d = TARGETS.desktop.games[id];
    for (const k of ["sets", "expansions", "open"]) for (const v of w[k]) assert.ok(d[k].includes(v), `${id} ${k} ${v}`);
  }
  for (const m of TARGETS.web.modes) assert.ok(TARGETS.desktop.modes.includes(m));
});

test("the gate imports nothing outside src/core", async () => {
  const { readFileSync } = await import("node:fs");
  for (const f of ["gate.js", "targets.js"]) {
    const text = readFileSync(new URL(`../src/core/${f}`, import.meta.url), "utf8");
    for (const m of text.matchAll(/from\s*["']([^"']+)["']/g)) assert.match(m[1], /^\.\/[\w.]+\.js$/, `${f} imports ${m[1]}`);
  }
});
