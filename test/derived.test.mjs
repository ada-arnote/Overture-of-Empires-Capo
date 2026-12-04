// SPDX-License-Identifier: AGPL-3.0-or-later
// The launcher's derived colours (site/derived.js): the current row's wash and the four status marks, measured as the 17
// pairs are, and their fallbacks put on the root (docs/plans/launcher-themes.md 5.6, ruling 167). Also the controls'
// words in launcher.css, which Settings sets on the root.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MARKS, WASH, applyDerived, checkDerived, mix, paintedOn } from "../site/derived.js";
import { LOOKS, TOKENS, ratio } from "../site/looks.js";

test("mix is color-mix in sRGB: each channel at its share", () => {
  assert.equal(mix("#ffffff", "#000000", 0.5), "#808080");
  assert.equal(mix("#5fd4b8", "#1e2125", 1), "#5fd4b8");
  assert.equal(mix("#5fd4b8", "#1e2125", 0), "#1e2125");
  assert.equal(WASH, 0.2);
});

test("checkDerived: ink on the wash at 4.5 to 1, each mark against surface and raised at 3 to 1", () => {
  const muster = { ground: "#17191c", surface: "#1e2125", raised: "#272b30", ink: "#eceef1", muted: "#b4bac3", accent: "#5fd4b8", accentInk: "#06231c", focus: "#ffd166", danger: "#ffb0a6", success: "#9fe0b0", line: "#3a4047" };
  const c = checkDerived(muster);
  assert.ok(c.ok, "Muster Hall's dark set passes as drawn in the plan");
  assert.ok(c.wash.ratio >= 4.5 && c.wash.colour === mix(muster.accent, muster.surface, WASH));
  assert.deepEqual(Object.keys(c.marks), ["turn", "live", "wait", "need"]);
  assert.deepEqual(Object.values(MARKS).map((m) => m.token), ["accent", "success", "muted", "danger"]);
  // a pale accent on a light surface: the wash still reads, but the your-turn mark needs its ring
  const pale = { ...LOOKS[0].light, accent: "#d8e4f0" };
  const p = checkDerived(pale);
  assert.ok(p.ring.includes("turn"), "a faint accent rings its mark");
  assert.ok(p.marks.turn.surface < 3);
  // an accent so near the ink that the wash under the ink fails
  const loud = { ...LOOKS[0].dark, ink: "#eef2f7", accent: "#f4f8ff", surface: "#d0d4d8" };
  assert.equal(checkDerived(loud).wash.ok, ratio(loud.ink, mix(loud.accent, loud.surface, WASH)) >= 4.5);
  assert.equal(checkDerived(loud).wash.ok, false);
});

test("every Classic look on both grounds: the wash is measured, and only failing marks are ringed", () => {
  for (const L of LOOKS) for (const g of ["dark", "light"]) {
    const c = checkDerived(L[g]);
    for (const [name, m] of Object.entries(c.marks)) assert.equal(c.ring.includes(name), !m.ok, `${L.key} ${g} ${name}`);
  }
});

test("applyDerived and paintedOn: the root's two words follow the painted colours, and stand down without them", () => {
  const props = new Map(), root = { dataset: {}, style: { getPropertyValue: (k) => props.get(k) || "" } };
  assert.equal(paintedOn(root), null, "nothing painted yet");
  assert.equal(applyDerived(root, paintedOn(root)), null);
  assert.deepEqual(root.dataset, {});
  const VAR = (k) => "--" + k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
  for (const k of TOKENS) props.set(VAR(k), ` ${LOOKS[0].light[k].toUpperCase()}`);
  assert.deepEqual(paintedOn(root), LOOKS[0].light, "read back from the root's style, as applyLook writes it");
  applyDerived(root, { ...LOOKS[0].light, accent: "#d8e4f0" });
  assert.equal(root.dataset.wash, "tint");
  assert.match(root.dataset.ring, /\bturn\b/);
  applyDerived(root, LOOKS[0].dark);
  assert.equal(root.dataset.ring, checkDerived(LOOKS[0].dark).ring.join(" ") || undefined);
  applyDerived(root, null);
  assert.equal(root.dataset.wash, undefined, "forced colours: the words go");
});

test("launcher.css: the controls are words on the root, Compact is never drawn on a coarse pointer, and actions show on focus", () => {
  const css = readFileSync(new URL("../site/launcher.css", import.meta.url), "utf8");
  assert.match(css, /@media not all and \(any-pointer: coarse\) \{\s*:root\[data-layout\]\[data-density=compact\][^{]*\{[^}]*--l-row: 34px/, "Compact: 34 px rows, only off touch");
  assert.match(css, /--l-row: 44px/);
  assert.match(css, /--l-r: var\(--r, 6px\)/, "corners follow --r, which site/looks.js sets from data-radius");
  assert.doesNotMatch(css, /font-size: calc\(var\(--scale/, "the text size is the root's own font-size, set by site/looks.js");
  assert.match(css, /\[data-panel=hide\] \.l-side \{ display: none \}/);
  assert.match(css, /\.h-save:is\(:hover, :focus-within\) \.l-acts \{ opacity: 1 \}/, "a row's actions show on keyboard focus, not hover alone");
  assert.match(css, /@media \(hover: none\), \(any-pointer: coarse\) \{[^}]*\.l-acts \{ opacity: 1 \}/, "and always on touch");
  const main = css.match(/\.btn \{[^}]*\}/)?.[0] || "";
  assert.doesNotMatch(main, /--l-row/, "main buttons keep 44 px");
});
