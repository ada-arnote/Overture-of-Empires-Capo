// SPDX-License-Identifier: AGPL-3.0-or-later
// Accessibility of the sheets and the importer (p18): where the keyboard goes, what is said, and how large a target is.
// These pages need a browser to run, so this reads their code; tools/smoke.mjs and a headless check see them run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = (f) => readFile(new URL(`../${f}`, import.meta.url), "utf8");

test("a new body in an open sheet gives the keyboard to the sheet's title", async () => {
  const t = await source("site/table.js");
  assert.match(t, /else if \(fresh && !\$\("sheet"\)\.contains\(document\.activeElement\)\) \{ \$\("sheet-title"\)\.tabIndex = -1; \$\("sheet-title"\)\.focus/);
});

test("the gate's line stays in the page, is written a moment later, and takes the keyboard on a page opened from a link", async () => {
  const t = await source("site/table.js");
  assert.doesNotMatch(t, /gateLine\.hidden/, "never hidden: an empty line in place is what a screen reader watches");
  assert.match(t, /gateSoon = setTimeout\(\(\) => \{ gateLine\.textContent = why; if \(land\) gateLine\.focus\(\); \}, 50\)/);
  assert.match(t, /gateSay\(why, landOn\)/); // begin calls it landOn: a parameter named land hid the end chart's list (p21-table)
  assert.match(t, /look, said\.why, purpose === "link"\)/);
});

test("a game the target leaves out keeps Play in reach, marked unavailable, with the reason under it", async () => {
  const t = await source("site/table.js"), css = await source("site/table.css");
  assert.doesNotMatch(t, /\$\("quick"\)\.disabled/, "Play is never taken out of the tab order");
  assert.match(t, /if \(none\) \{ \$\("quick"\)\.setAttribute\("aria-disabled", "true"\); \$\("quick"\)\.setAttribute\("aria-describedby", "preset"\); \}/);
  assert.match(t, /\$\("preset"\)\.replaceChildren\(\.\.\.\(none \? \[el\("span", WHY\)\] : \$\("own"\)\.open \? \[el\("span", OWN\)\] : presetKids\)\)/); // with Choose your own open, Play says it starts what is chosen there
  assert.match(t, /\$\("quick"\)\.onclick = \(\) => \{ if \(offer\(\)\.none\) return;/);
  assert.match(t, /if \(\$\("own"\)\.open && !\$\("start"\)\.disabled\) \{ \$\("start"\)\.click\(\); return; \}/, "Play with Choose your own open starts what is chosen there");
  assert.match(css, /\.main\[aria-disabled=true\]/);
});

test("the importer: the AI button stays in place while it asks, and the keyboard lands a moment after the status", async () => {
  const t = await source("site/importer.js");
  assert.doesNotMatch(t, /go\.disabled/);
  assert.match(t, /go\.setAttribute\("aria-disabled", "true"\)/);
  assert.match(t, /land\(aiBox\.querySelector\("button"\) \|\| aiBox\.lastChild\)/);
  assert.match(t, /setTimeout\(\(\) => x\.focus\(\{ preventScroll: false \}\), 50\)/);
  assert.doesNotMatch(t, /head\.focus/, "Report card takes the keyboard after Read: is said, not in the same step");
});

test("the importer: disclosures are 44 px, empty ones are a plain line, and an empty title is marked", async () => {
  const t = await source("site/importer.js");
  assert.match(t, /minHeight: "44px"/);
  assert.match(t, /if \(!items\.length\) \{ lists\.append\(el\("p", `\$\{title\}: none\.`\)\); return; \}/);
  assert.match(t, /title\.setAttribute\("aria-invalid", "true"\); title\.setAttribute\("aria-describedby", say\.id\)/);
  assert.equal(t.match(/if \(!needTitle\(t, title\)\) return;/g).length, 2, "both Save buttons ask");
});

test("the ledger's import view is headed and titled, and Open a campaign file lists the app's saves with none kept here", async () => {
  const l = await source("site/ledger.js"), c = await source("site/legacy.js");
  assert.match(l, /head = el\("h3", "Import a ledger"\)/);
  assert.match(l, /title\.textContent = "Import a ledger"/);
  assert.match(c, /button\("Open a campaign file", openCampaign\)\);/);
  assert.doesNotMatch(c, /button\("Open a campaign file", \(\) => \$\("campaign-file"\)\.click\(\)\)/);
});
