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
