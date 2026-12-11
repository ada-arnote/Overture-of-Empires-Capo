// SPDX-License-Identifier: AGPL-3.0-or-later
// Pastorale of Plenty, Traditional with the exploring add-on, on the table: the words for every move and event, the info row and the rules card.
import test from "node:test";
import assert from "node:assert/strict";
import { createMatch } from "../src/core/index.js";
import { glass } from "../src/games/glass/rules.js";
import { choose } from "../src/games/glass/bot.js";
import { EX_KIND, EX_KINDS, exploreInfo, exploreLabel, exploreLine, explorePieces, exploreRules } from "../site/glassexplore.js";
import { shapeFor } from "../src/games/glass/corner.js";
import { direct } from "./fixtures/bots.js";

const n = { hexName: (p, i) => `h${i}`, cornerName: (p, c) => `c${c}`, edgeName: (p, e) => `e${e}` };
const BANNED = /catan|explorer|pirates|land ho|harbor|settlement\b/i;

test("the table has words for every exploring move and event", () => {
  const moves = new Set(), kinds = new Set();
  for (const [seats, seed] of [[3, "words a"], [4, "words b"], [5, "words c"]]) {
    direct(glass, choose, { seed, options: { style: "classic", seats, explore: "landfall" }, tiers: ["normal"], each: (p, ev) => {
      for (const x of glass.moves(p)) if (x.do.startsWith("x") || x.do === "swap") {
        const t = exploreLabel(p, x, n);
        assert.match(t, /\w/, x.do); assert.doesNotMatch(t, BANNED, t);
        if (x.do.startsWith("x")) { assert.ok(EX_KINDS[EX_KIND[x.do]] || ["xharbour", "xship", "xsettler"].includes(x.do), x.do); moves.add(x.do); }
      }
      for (const e of ev) {
        const t = exploreLine(e, p, 0, n);
        if (t !== undefined) { assert.match(t, /\w/, e.kind); assert.doesNotMatch(t, BANNED, t); kinds.add(e.kind); }
      }
      for (const t of exploreInfo(p, 0)) assert.match(t, /\w/);
    } });
  }
  for (const k of ["xsail", "xmove", "xgold"]) assert.ok(moves.has(k), `${k}: ${[...moves].join(",")}`);
  for (const k of ["sail", "discover", "comfort", "sailing"]) assert.ok(kinds.has(k), `${k}: ${[...kinds].join(",")}`);
});

test("hidden hexes, ships and settlers are drawn, and the rules card says which shapes are ours", () => {
  const p = createMatch(glass, { seed: "draw", options: { style: "classic", seats: 3, explore: "landfall" } }).position, sh = shapeFor(p);
  const at = (k) => [Math.cos((Math.PI / 3) * k - Math.PI / 2), Math.sin((Math.PI / 3) * k - Math.PI / 2)];
  const pieces = explorePieces(p, sh, at, [[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
  assert.equal(pieces.filter((x) => x.kind === "token" && x.n === "?").length, p.ex.hide.filter(Boolean).length);
  assert.equal(pieces.filter((x) => x.kind === "edge" && x.ship).length, 3);
  assert.equal(pieces.filter((x) => x.kind === "unit").length, 3); // a settler aboard each ship
  const text = exploreRules(p).join("\n");
  for (const w of ["start island", "hidden", "start places", "hidden stacks|make-up", "gold"]) assert.match(text, new RegExp(w, "i"), w);
  assert.match(text, /ours/i); assert.doesNotMatch(text, BANNED);
});

test("lairs: the table has words for every move and event, draws the raider ship, lairs and crews, and the card lists the unsure readings", () => {
  const moves = new Set(), kinds = new Set(); let drawn = 0;
  for (const [seats, seed] of [[2, "lw a"], [4, "lw b"], [6, "lw c"]]) {
    direct(glass, choose, { seed, options: { style: "classic", seats, explore: "lairs" }, tiers: ["normal"], each: (p, ev) => {
      for (const x of glass.moves(p).filter((y) => y.do.startsWith("x"))) {
        const t = exploreLabel(p, x, n);
        assert.match(t, /\w/, x.do); assert.doesNotMatch(t, BANNED, t);
        if (x.do.startsWith("x")) { assert.ok(EX_KINDS[EX_KIND[x.do]] || ["xharbour", "xship", "xsettler", "xcrew"].includes(x.do), x.do); moves.add(x.do); }
      }
      for (const e of ev) {
        const t = exploreLine(e, p, 0, n);
        if (t !== undefined) { assert.match(t, /\w/, e.kind); assert.doesNotMatch(t, BANNED, t); assert.doesNotMatch(t, /undefined|NaN/, t); kinds.add(e.kind); }
      }
      for (const t of exploreInfo(p, 0)) { assert.match(t, /\w/); assert.doesNotMatch(t, /undefined|NaN/, t); }
      if (p.phase !== "open" && drawn++ % 40 === 0) {
        const at = (k) => [Math.cos((Math.PI / 3) * k - Math.PI / 2), Math.sin((Math.PI / 3) * k - Math.PI / 2)];
        explorePieces(p, shapeFor(p), at, Array.from({ length: p.seats }, () => [1, 0, 0]));
      }
    } });
  }
  for (const k of ["xhome", "xcamp", "xdock", "xcrew", "xlair", "xchase", "xraid"]) assert.ok(moves.has(k), `${k}: ${[...moves].join(",")}`);
  for (const k of ["crew", "lair", "raid", "track", "capture"]) assert.ok(kinds.has(k), `${k}: ${[...kinds].join(",")}`);
  const p = createMatch(glass, { seed: "lr", options: { style: "classic", seats: 3, explore: "lairs" } }).position;
  const text = exploreRules(p).join("\n");
  for (const w of ["crew", "raider ship", "tribute", "lair", "gold field", "track", "12 points", "unsure", "ours"]) assert.match(text, new RegExp(w, "i"), w);
  assert.doesNotMatch(text, BANNED);
});


test("fish, spices, all: words for every move and event, drawing, the info row, and a rules card naming what is ours and what is unsure", () => {
  for (const way of ["fish", "spices", "all"]) {
    const moves = new Set(), kinds = new Set(); let drawn = 0;
    for (const [seats, seed] of [[2, `${way} a`], [5, `${way} b`]]) {
      direct(glass, choose, { seed, options: { style: "classic", seats, explore: way }, tiers: ["normal"], each: (p, ev) => {
        for (const x of glass.moves(p).filter((y) => y.do.startsWith("x"))) {
          const t = exploreLabel(p, x, n);
          assert.match(t, /\w/, x.do); assert.doesNotMatch(t, BANNED, t); assert.doesNotMatch(t, /undefined|NaN/, t);
          assert.ok(EX_KINDS[EX_KIND[x.do]] || ["xharbour", "xship", "xsettler", "xcrew"].includes(x.do), x.do); moves.add(x.do);
        }
        for (const e of ev) {
          const t = exploreLine(e, p, 0, n);
          if (t !== undefined) { assert.match(t, /\w/, e.kind); assert.doesNotMatch(t, BANNED, t); assert.doesNotMatch(t, /undefined|NaN/, t); kinds.add(e.kind); }
        }
        for (const t of exploreInfo(p, 0)) { assert.match(t, /\w/); assert.doesNotMatch(t, /undefined|NaN/, t); }
        if (p.phase !== "open" && drawn++ % 25 === 0) {
          const at = (k) => [Math.cos((Math.PI / 3) * k - Math.PI / 2), Math.sin((Math.PI / 3) * k - Math.PI / 2)];
          const pieces = explorePieces(p, shapeFor(p), at, Array.from({ length: p.seats }, () => [1, 0, 0]));
          assert.equal(pieces.filter((k) => k.kind === "token" && k.n === "St").length, 1, "the station is drawn once");
        }
      } });
    }
    assert.ok(moves.has("xfish") && moves.has("xcatch") && moves.has("xdeliver"), `${way}: ${[...moves].join(",")}`);
    assert.ok(kinds.has("fishroll") && kinds.has("deliver"), `${way}: ${[...kinds].join(",")}`);
    if (way !== "fish") { assert.ok(moves.has("xspice"), `${way}: ${[...moves].join(",")}`); assert.ok(kinds.has("spice")); }
    const p = createMatch(glass, { seed: "rc", options: { style: "classic", seats: 3, explore: way } }).position;
    const text = exploreRules(p).join("\n");
    for (const w of ["station", "fishing ground", "catch", "Fishing", "unsure", "ours", String(p.rule.goal)]) assert.match(text, new RegExp(w, "i"), `${way}: ${w}`);
    if (way !== "fish") for (const w of ["spice field", "Fair Winds", "Sharp Eyes", "Quick Coin", "Spices"]) assert.match(text, new RegExp(w, "i"), `${way}: ${w}`);
    assert.doesNotMatch(text, BANNED); assert.doesNotMatch(text, /undefined|NaN/);
  }
});

test("the words for a spice field's find, a sale and a delivery are plain and ours", () => {
  const p = createMatch(glass, { seed: "w", options: { style: "classic", seats: 3, explore: "all" } }).position;
  for (const e of [{ kind: "sell", seat: 0, good: 1 }, { kind: "deliver", seat: 0, fish: 1, sacks: 2 }, { kind: "fishroll", seat: 0, die: 4 }, { kind: "catch", seat: 0, at: 1 }, { kind: "spice", seat: 0, at: 1, gift: "swift" }]) {
    const t = exploreLine(e, p, 0, n);
    assert.match(t, /\w/, e.kind); assert.doesNotMatch(t, BANNED, t); assert.doesNotMatch(t, /undefined|NaN/, t);
  }
});
