// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules shelf (src/shelf): older rules versions, frozen from the tag that shipped them. An old save or link opens and plays
// on under its own rules; a live table runs the newest version both sides hold; a frozen file that was edited fails the check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEALT, Refusal, chance, createMatch, createSession, openSave, packGame, seedState, unpackGame } from "../src/core/index.js";
import { DIFFERENT, OLDER, heldOf, listOf, newestShared, rulesOf } from "../src/core/line.js";
import { SHELF } from "../src/core/line.gen.js";
import { CURRENT, OLD, gameAt, versionsOf } from "../src/shelf/index.js";
import { FROZEN, manifest, shelfOf, shelfStale } from "../tools/manifest.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const bots = {};
for (const id of Object.keys(OLD)) bots[id] = (await import(`../src/games/${id}/bot.js`)).choose;
/** A move for an old position: today's easy bot where its move fits the older rules, else a legal move drawn by the same dice. */
function step(m, dice) {
  let mv = null;
  try { mv = bots[m.game.id](m.position, dice, "easy"); } catch { /* a bot made for today's rules */ }
  m.play(mv && m.isLegal(mv) ? mv : dice.pick(m.legal()));
}
const begin = (g, seed = "shelf") => createMatch(g, { seed, options: { style: "classic", seats: g.options.seats.values[0] } });

test("rules shelf: each older version, where it differs from today's, each with its own hash in the line", async () => {
  // v0.10.13's versions, then banners 9 and glass 6 (ruling 165), fable 9 (the Slay numbers), glass 7 (ruling 175), margins 3 (ruling 177), banners 10 (ruling 176), inch 13 (ruling 174), banners 11 (ruling 170), banners 12 (ruling 194), stacking 4 (fidelity review, tier 3), and tile 3 and garden 2 (ruling 191), glass 8 (rules 9: free trading, the building step), tile 3 and garden 2 (ruling 191), margins 4 (ruling 194), margins 5 (the sea, ruling 194), margins 6 and banners 13 (ruling 198), glass 9 (ruling 198), glass 10 to 14 (ruling 200), garden 3 (ruling 199), inch 14 and stacking 6 (ruling 198), stacking 7 (ruling 199), banners 14 (ruling 200), tile 4 (ruling 200: the expansions), newest first
  const want = { banners: "14,13,12,11,10,9,8", fable: "10,9,8", garden: "3,2,1", glass: "14,13,12,11,10,9,8,7,6", inch: "14,13,12", margins: "6,5,4,3,2", stacking: "7,6,5,4,3", tile: "4,3,1" };
  assert.deepEqual(Object.fromEntries(Object.entries(OLD).map(([id, l]) => [id, l.map((g) => g.version).join()])), want);
  assert.deepEqual(Object.fromEntries(Object.entries(shelfOf(root)).map(([id, l]) => [id, l.join()])), want);
  const m = await manifest();
  for (const [id, all] of Object.entries(want)) {
    const vs = all.split(",");
    assert.deepEqual(versionsOf(id).map((g) => g.version), [CURRENT[id].version, ...vs]);
    assert.deepEqual(SHELF[id], vs.map((v) => ({ version: v, hash: m.shelf[id][v].rules })));
    assert.deepEqual(heldOf(id), [rulesOf(id), ...SHELF[id]]);
    assert.equal(gameAt(id, CURRENT[id].version), CURRENT[id]);
    vs.forEach((v, k) => {
      assert.notEqual(v, CURRENT[id].version);
      assert.equal(gameAt(id, v), OLD[id][k]);
      assert.notEqual(m.shelf[id][v].rules, m.games[id].rules);
      assert.ok(Object.keys(m.shelf[id][v].files).includes(`src/shelf/${id}/v${v}/rules.js`) && m.shelf[id][v].files["src/core/match.js"]);
    });
  }
  assert.equal(gameAt("fable", "7"), null);
  assert.equal(gameAt("nothing", "1"), null);
});

test("rules shelf: each frozen file is the tag's bytes, with its mark and only its import paths changed", (t) => {
  const kept = JSON.parse(readFileSync(path.join(root, FROZEN), "utf8"));
  const show = (ref) => { try { return execFileSync("git", ["show", ref], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; } };
  if (show(Object.values(kept)[0].from) === null) { t.skip("the tags are not in this copy"); return; }
  const IMPORT = /^(\s*(?:import|export)\b[^"']*?from\s*)["'][^"']+["']/;
  for (const [f, { from }] of Object.entries(kept)) {
    const ours = readFileSync(path.join(root, "src/shelf", f), "utf8").split("\n"), theirs = show(from).split("\n");
    assert.match(ours[1], new RegExp(`^// Frozen copy of \\w+ rules version \\d+ from ${from.split(":")[0].replace(/[.]/g, "\\$&")} \\(${from.split(":")[1].replace(/[./]/g, "\\$&")}\\)`), f);
    assert.equal(ours.length, theirs.length + 1, f);
    assert.equal(ours[0], theirs[0]);
    ours.slice(2).forEach((line, i) => {
      if (line === theirs[i + 1]) return;
      assert.ok(IMPORT.test(line) && line.replace(IMPORT, "$1") === theirs[i + 1].replace(IMPORT, "$1"), `${f}:${i + 3} differs from the tag in more than a path`);
    });
  }
});

test("rules shelf: an old save of each shelf game opens under its own rules, never converted, and plays to its end", () => {
  for (const [id, [old]] of Object.entries(OLD)) {
    const m = begin(old, `old save ${id}`), dice = chance(seedState(`dice ${id}`));
    for (let i = 0; i < 12 && m.turn !== null; i++) step(m, dice);
    const text = m.save(), got = openSave(text, [CURRENT[id]]);
    assert.equal(got.match.game, old, id);
    assert.equal(got.warning, "");
    assert.equal(got.match.fingerprint(), m.fingerprint());
    const n = got.match.list.length;
    while (got.match.turn !== null && got.match.list.length < 4000) step(got.match, dice);
    assert.equal(got.match.turn, null, `${id} reached its end`);
    assert.ok(got.match.result && got.match.list.length > n);
    const again = JSON.parse(got.match.save());
    assert.equal(again.version, old.version, "still saved in its own version");
    assert.equal(openSave(got.match.save(), versionsOf(id)).match.fingerprint(), got.match.fingerprint());
  }
  const f = JSON.parse(begin(OLD.fable[0]).save());
  assert.throws(() => openSave(JSON.stringify({ ...f, version: "7" }), [CURRENT.fable]), (e) => e instanceof Refusal && e.code === "version" && /needs version 7/.test(e.message), "a version not on the shelf is refused");
  assert.throws(() => openSave(JSON.stringify(f), [CURRENT.tile]), (e) => e instanceof Refusal && e.code === "game");
  assert.match(OLDER, /^This game uses an older version of the rules\.$/);
});

test("rules shelf: an old link opens under its own rules", () => {
  for (const [id, [old]] of Object.entries(OLD)) {
    const m = begin(old, `old link ${id}`), dice = chance(seedState(`link ${id}`));
    for (let i = 0; i < 6 && m.turn !== null; i++) step(m, dice);
    const roles = Array(m.options.seats).fill("normal"), look = Array.from({ length: m.options.seats }, (_, i) => [i, i]);
    const got = unpackGame(packGame(m, roles, look), [CURRENT[id]]);
    assert.equal(got.match.game, old, id);
    assert.equal(got.match.fingerprint(), m.fingerprint());
  }
});

/** Two live turn-game sides (session.js) joined by a fake channel. Each holds the versions given and starts its table in the first,
 *  or from a saved game when one is given. */
function pair(hold, saved = "") {
  const sides = {}, notes = [];
  let n = 0;
  const secret = () => (++n).toString(16).padStart(32, "a");
  for (const side of ["host", "guest"]) {
    const list = hold[side], id = list[0].id, me = { tm: saved ? openSave(saved, [CURRENT[id]]).match : createMatch(list[0], { seed: "shelf live", options: { seats: 2 } }), stopped: false };
    me.s = createSession({
      side, secret, owns: (seat) => seat === (side === "host" ? 0 : 1),
      held: () => list.map((g) => (g === CURRENT[id] ? rulesOf(id) : SHELF[id].find((x) => x.version === g.version))),
      moved: async (mv) => { me.tm.play(mv, await me.s.salt(mv, me.tm.list.length)); },
      dealt: (seed) => { me.tm = createMatch(me.tm.game, { seed, options: me.tm.options }); },
      adopt: (m) => { me.tm = openSave(m.save(), [CURRENT[id]]).match; },
      trouble: (text, stop) => { notes.push(`${side}: ${text}`); if (stop) me.stopped = true; },
    });
    me.s.start(me.tm);
    sides[side] = me;
  }
  for (const [a, b] of [["host", "guest"], ["guest", "host"]]) sides[a].s.attach((x) => { const y = JSON.parse(JSON.stringify(x)); setImmediate(() => { if (!sides[b].stopped) sides[b].s.receive(y); }); });
  return { ...sides, notes };
}
const settle = async () => { for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r)); };
/** Play a few moves across the pair, each from the side whose seat is to move. */
async function play(p, moves) {
  for (let i = 0; i < moves && p.host.tm.turn !== null; i++) {
    const me = p.host.tm.turn === 0 ? p.host : p.guest, mv = me.tm.legal()[0];
    me.tm.play(mv, await me.s.salt(mv, me.tm.list.length));
    await settle();
  }
  assert.equal(p.guest.tm.fingerprint(), p.host.tm.fingerprint(), "both sides stand on the same game");
}

test("rules shelf, live: a copy with only the old version and one with both play the old version", async () => {
  for (const id of ["banners", "garden"]) { // garden: today's version has options the old one lacks, at their normal values
    const old = OLD[id][0], now = CURRENT[id];
    for (const [host, guest] of [[[now, old], [old]], [[old], [now, old]]]) {
      const p = pair({ host, guest });
      await settle();
      assert.deepEqual(p.notes, [], id);
      assert.equal(p.host.tm.game, old, `${id}: the host plays the old version`);
      assert.equal(p.guest.tm.game, old);
      assert.ok(p.host.tm.seed.startsWith(DEALT) && p.host.tm.seed === p.guest.tm.seed, "dealt live");
      await play(p, 4);
      assert.equal(JSON.parse(p.host.tm.save()).version, old.version);
    }
  }
});

test("rules shelf, live: two copies with both versions play the new one; a game begun in the old one goes on in it", async () => {
  const old = OLD.fable[0], now = CURRENT.fable;
  const p = pair({ host: [now, old], guest: [old, now] }); // the guest's table starts in the old version: not begun, it moves up
  await settle();
  assert.deepEqual(p.notes, []);
  assert.equal(p.host.tm.game, now);
  assert.equal(p.guest.tm.game, now);
  await play(p, 4);

  const m = createMatch(old, { seed: "begun", options: { seats: 2 } }); // a game begun in the old version, as from an old link
  for (let i = 0; i < 4; i++) m.play(m.legal()[0]);
  const q = pair({ host: [now, old], guest: [now, old] }, m.save());
  await settle();
  assert.deepEqual(q.notes, []);
  assert.equal(q.host.tm.game, old, "a begun game keeps its version");
  assert.equal(q.guest.s.match.game, old);
  await play(q, 3);
});

test("rules shelf, live: nothing in common is refused as before, and an older copy's one version is a list of one", async () => {
  const p = pair({ host: [CURRENT.banners], guest: [OLD.banners[0]] });
  await settle();
  assert.ok(p.host.stopped && p.guest.stopped);
  assert.ok(p.notes.includes(`host: ${DIFFERENT} Yours is newer.`), p.notes.join(" | "));
  assert.ok(p.notes.includes(`guest: ${DIFFERENT} Your friend's is newer.`), p.notes.join(" | "));
  const one = { version: "9", hash: "a".repeat(64) };
  assert.deepEqual(listOf({ version: "9", rules: one.hash }), [one]);
  assert.deepEqual(listOf({ version: "9", rules: one.hash, held: "no" }), [one]);
  assert.deepEqual(listOf({ held: [one, { version: "8", hash: "b".repeat(64) }] }).length, 2);
  assert.deepEqual(newestShared([one, { version: "8", hash: "b".repeat(64) }], [{ version: "8", hash: "b".repeat(64) }]), { version: "8", hash: "b".repeat(64) });
  assert.equal(newestShared([one], [{ version: "9", hash: "c".repeat(64) }]), null, "the same version with other rules is not shared");
  assert.equal(newestShared([one], [{ version: "9" }]), null);
});

test("rules shelf: editing a frozen file fails the check, as does a new or a missing one", () => {
  assert.deepEqual(shelfStale(root), []);
  const dir = mkdtempSync(path.join(tmpdir(), "capo-shelf-"));
  try {
    cpSync(path.join(root, "src"), path.join(dir, "src"), { recursive: true });
    assert.deepEqual(shelfStale(dir), []);
    const f = path.join(dir, "src/shelf/fable/v8/rules.js");
    writeFileSync(f, readFileSync(f, "utf8").replace("export const fable", "export const  fable"));
    assert.match(shelfStale(dir).join(), /src\/shelf\/fable\/v8\/rules\.js: a frozen copy of v0\.10\.13:src\/games\/fable\/rules\.js was edited/);
    rmSync(f);
    writeFileSync(path.join(dir, "src/shelf/fable/v8/extra.js"), "// SPDX-License-Identifier: AGPL-3.0-or-later\n");
    const said = shelfStale(dir).join("\n");
    assert.match(said, /fable\/v8\/rules\.js: frozen from .*, now missing/);
    assert.match(said, /fable\/v8\/extra\.js: a file on the rules shelf that was not frozen/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const check = readFileSync(path.join(root, "tools/check.mjs"), "utf8");
  assert.match(check, /shelfStale\(root\)/, "npm run check runs it");
});
