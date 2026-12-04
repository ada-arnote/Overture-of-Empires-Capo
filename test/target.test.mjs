// SPDX-License-Identifier: AGPL-3.0-or-later
// The page's target and the gate's hooks in the table pages (site/target.js, site/table.js, site/livelink.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createMatch, openSave, packGame, unpackGame } from "../src/core/index.js";
import { CATALOGUE } from "../src/core/targets.js";
import { WEB_TRIM } from "../site/config.js";
import { WHY, firstTarget, judge, linkOpens, offerOf, pageTarget, targetOf } from "../site/target.js";
import { banners } from "../src/games/banners/rules.js";
import { fable } from "../src/games/fable/rules.js";
import { glass } from "../src/games/glass/rules.js";
import { inch } from "../src/games/inch/rules.js";

const WEB = [banners, fable, glass, inch];
// the trim is due from the desktop app's 1.0 (the rule in tools/release.mjs, trimDue; written here too, since tools/trim-preview.mjs --check runs this file in a copy with no tools/)
const trimDue = (version) => Number(String(version).split(".")[0]) >= 1;
// a copy with no desktop/ follows its own switch
const shell = await readFile(new URL("../desktop/package.json", import.meta.url), "utf8").then(JSON.parse, () => null);
const DUE = shell ? trimDue(shell.version) : WEB_TRIM;
const source = (f) => readFile(new URL(`../${f}`, import.meta.url), "utf8");
/** A link made and read back as the table does. */
const link = (game, options, needs = []) => {
  const m = createMatch(game, { seed: "target", options }), seats = m.options.seats;
  return unpackGame(packGame(m, ["host", ...Array(seats - 1).fill("friend")], Array.from({ length: seats }, (_, i) => [i, i]), needs), [game]);
};

test("WEB_TRIM is off, so the website keeps everything until a release turns it on (the desktop app's 1.0)", () => {
  assert.equal(WEB_TRIM, DUE, DUE ? "the desktop app is 1.0 or later, so the website is trimmed" : "the website keeps everything before the desktop app's 1.0");
  if (WEB_TRIM) return;
  assert.equal(targetOf("web"), "desktop");
  assert.equal(targetOf("desktop"), "desktop");
  assert.equal(firstTarget({}), "desktop");
});

test("the target: the app is desktop; the website is web only with the switch on", async () => {
  assert.equal(targetOf("desktop", true), "desktop");
  assert.equal(targetOf("web", true), "web");
  assert.equal(targetOf("web", false), "desktop");
  assert.equal(targetOf(undefined, true), "web");
  assert.equal(await pageTarget({ info: async () => ({ kind: "desktop" }) }), "desktop");
  assert.equal(await pageTarget({ info: async () => ({ kind: "web" }) }), targetOf("web"));
  assert.equal(await pageTarget({ info: () => { throw new Error("no"); } }), targetOf("web"));
});

test("only site/target.js reads WEB_TRIM", async () => {
  const readers = [];
  for (const dir of ["site", "src/core"]) for (const f of await readdir(new URL(`../${dir}/`, import.meta.url))) if (f.endsWith(".js") && /import\s*\{[^}]*\bWEB_TRIM\b/.test(await source(`${dir}/${f}`))) readers.push(`${dir}/${f}`);
  assert.deepEqual(readers, ["site/target.js"]);
});

test("web: a Capo-set link opens as a replay with the line; a Traditional link plays", () => {
  for (const game of WEB) {
    const capo = link(game, { style: "ours" }), plain = link(game, { style: "classic" });
    for (const purpose of ["link", "join"]) {
      assert.deepEqual(linkOpens("web", game.id, capo, false, purpose), { ok: false, why: WHY }, game.id);
      assert.deepEqual(linkOpens("web", game.id, plain, false, purpose), { ok: true }, game.id);
    }
    assert.equal(WHY, "This table uses desktop rules. Open it in the desktop app.");
    // a link game this browser already keeps goes on, as a save does
    assert.deepEqual(linkOpens("web", game.id, capo, true), { ok: true });
  }
  // a link that names a desktop-only feature is a replay on the web
  assert.equal(linkOpens("web", "banners", link(banners, { style: "classic" }, ["custom-map"])).ok, false);
});

test("web: a save in any set continues", () => {
  for (const game of WEB) for (const style of CATALOGUE[game.id].sets) {
    const m = createMatch(game, { seed: "save", options: { style } }), { match, needs } = openSave(m.save(), [game]);
    assert.deepEqual(judge("web", game.id, match.options, { needs, purpose: "continue" }), { ok: true }, `${game.id} ${style}`);
  }
});

test("web: the setup offers Traditional only, no expansions, and leaves out games the web does not list", () => {
  for (const game of WEB) {
    const o = offerOf("web", game.id);
    assert.equal(o.none, false);
    assert.equal(o.set("classic"), true);
    assert.equal(o.set("ours"), false);
    assert.equal(o.set("custom"), false);
    assert.equal(o.set("coda"), true, "coming soon stays as it is");
    for (const x of CATALOGUE[game.id].expansions) assert.equal(o.expansion(x), false, x);
    assert.equal(o.choice("map"), true, "a plain choice stays");
  }
  assert.equal(offerOf("web", "inch").choice("people"), true);
  assert.equal(offerOf("web", "banners").choice("marks"), false);
  for (const id of ["garden", "stacking", "tile", "margins"]) assert.equal(offerOf("web", id).none, true, id);
});

test("desktop: every set, expansion, option and link is as before", () => {
  for (const [id, c] of Object.entries(CATALOGUE)) {
    const o = offerOf("desktop", id);
    assert.equal(o.none, false);
    for (const s of [...c.sets, "coda"]) assert.equal(o.set(s), true, `${id} ${s}`);
    for (const x of c.expansions) assert.equal(o.expansion(x), true);
    for (const x of c.open) assert.equal(o.choice(x), true);
  }
  for (const game of WEB) for (const style of CATALOGUE[game.id].sets) assert.deepEqual(linkOpens("desktop", game.id, link(game, { style }, ["custom-map"])), { ok: true });
});

test("the hooks are in place: new, join, link, live and continue", async () => {
  const table = await source("site/table.js"), live = await source("site/livelink.js");
  assert.match(table, /const launch = \(o, all, who, words = ""\) => \{ const said = may\(o, \{ purpose: "new"/, "launch asks first");
  assert.match(table, /const said = linkOpens\(target, G\.game\.id, got, !!mine, purpose\);\s*if \(!said\.ok\) \{ closeSheet\(\); begin\(m, seatsFor\(roles, -1\), null, 0, look, said\.why, purpose === "link"\); offerApp\(gateLine, G\.key, text\); return undefined; \}/, "openLink opens a replay with the line");
  assert.match(table, /openLink\(text, undefined, "link"\)/, "arrive opens with purpose link");
  assert.match(table, /may\(m\.options, \{ needs, purpose: "continue" \}\)/, "openSaved continues");
  assert.match(table, /may\(k\.m\.options, \{ purpose: "continue" \}\)/, "Continue continues");
  assert.match(table, /allowed: \(\) => .*purpose: "join", mode: "live"/, "live offers ask");
  assert.match(table, /gateLine\.setAttribute\("role", "status"\)/, "the line is read out");
  assert.match(live, /fits\(\) && allowed\(\)\) setTimeout\(answerPrompt/, "a live offer asks");
});
