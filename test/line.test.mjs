// SPDX-License-Identifier: AGPL-3.0-or-later
// The shared line in a running copy (src/core/line.js, made by node tools/manifest.mjs --gen), and the rules check when two
// browsers meet for live play: same rules play, different rules or none (an older copy) stop before any move.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEALT, Refusal, createMatch, createSession, openSave, packGame, unpackGame } from "../src/core/index.js";
import { DIFFERENT, line, rulesDiffer, rulesOf } from "../src/core/line.js";
import { createLockstep } from "../src/core/lockstep.js";
import { banners } from "../src/games/banners/rules.js";
import { inch } from "../src/games/inch/rules.js";
import { lineModule, lineStale, manifest, writeLine } from "../tools/manifest.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const tick = () => new Promise((r) => setImmediate(r));
let counter = 0;
const secret = () => (++counter).toString(16).padStart(32, "c");
const other = (hash) => (id) => ({ ...rulesOf(id), hash });

test("line: the running copy's line and rules hashes are the manifest's, and the generated file is current", async () => {
  const m = await manifest();
  assert.deepEqual(await lineStale(), []);
  assert.equal(readFileSync(path.join(root, "src/core/line.gen.js"), "utf8").replace(/\r/g, ""), lineModule(m));
  assert.equal(line(), m.line);
  for (const [id, g] of Object.entries(m.games)) assert.deepEqual(rulesOf(id), { version: g.version, hash: g.rules }, id);
  assert.equal(rulesOf("nothing"), null);
  assert.ok(!Object.keys(m.core).includes("src/core/line.gen.js") && Object.keys(m.core).includes("src/core/line.js"), "the generated file is in no hash");
  assert.ok(m.games.banners.files["src/core/match.js"] && m.games.tile.files["src/core/random.js"], "a game's hash covers the engine that plays it");
});

test("line: a changed rules file makes the check fail until the line is made again", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "capo-line-"));
  try {
    cpSync(path.join(root, "src"), path.join(dir, "src"), { recursive: true });
    assert.deepEqual(await lineStale(dir), []);
    const before = (await manifest(dir)).games;
    writeFileSync(path.join(dir, "src/games/tile/tiles.js"), readFileSync(path.join(dir, "src/games/tile/tiles.js"), "utf8") + "// changed\n");
    assert.match((await lineStale(dir))[0], /line\.gen\.js is not current/);
    const after = (await writeLine(dir)).games;
    assert.deepEqual(await lineStale(dir), []);
    assert.notEqual(after.tile.rules, before.tile.rules, "tile's hash moved");
    assert.equal(after.banners.rules, before.banners.rules, "another game's did not");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("line: what two copies are told", () => {
  const a = { version: "8", hash: "a".repeat(64) };
  assert.equal(rulesDiffer(a, { ...a }), null);
  assert.equal(rulesDiffer(a, { version: "8", hash: "b".repeat(64) }), DIFFERENT);
  assert.equal(rulesDiffer(a, { version: "9", hash: "b".repeat(64) }), `${DIFFERENT} Your friend's is newer.`);
  assert.equal(rulesDiffer(a, { version: "7" }), `${DIFFERENT} Yours is newer.`, "an older copy that sends no hash");
  assert.equal(rulesDiffer(a, {}), DIFFERENT);
  assert.equal(rulesDiffer({ version: "8", hash: null }, { version: "8", hash: null }), DIFFERENT, "no hash on either side is not the same");
});

/** Two turn-game sides (session.js) joined by a fake channel; tamper may change what one side sends. */
function sessions({ rules = {}, tamper = (_, x) => x } = {}) {
  const sides = {}, notes = [], seen = [];
  for (const side of ["host", "guest"]) {
    const me = { tm: createMatch(banners, { seed: "line", options: { seats: 2 } }), stopped: false };
    me.s = createSession({
      side, secret, owns: (seat) => seat === (side === "host" ? 0 : 1), ...(rules[side] ? { rules: rules[side] } : {}),
      moved: async (mv) => { me.tm.play(mv, await me.s.salt(mv, me.tm.list.length)); },
      dealt: (seed) => { me.tm = createMatch(banners, { seed, options: { seats: 2 } }); },
      adopt: (m) => { me.tm = openSave(m.save(), [banners]).match; },
      trouble: (text, stop) => { notes.push(`${side}: ${text}`); if (stop) me.stopped = true; },
    });
    me.s.start(me.tm);
    sides[side] = me;
  }
  for (const [a, b] of [["host", "guest"], ["guest", "host"]]) sides[a].s.attach((x) => { const y = tamper(a, JSON.parse(JSON.stringify(x))); seen.push(y.t); setImmediate(() => { if (!sides[b].stopped) sides[b].s.receive(y); }); });
  return { ...sides, notes, seen };
}
const settle = async () => { for (let i = 0; i < 20; i++) await tick(); };

test("live turns: the same rules play, and each greeting carries this game's rules hash", async () => {
  const p = sessions({ tamper: (from, x) => { if (x.t === "hello") assert.equal(x.rules, rulesOf("banners").hash); return x; } });
  await settle();
  assert.deepEqual(p.notes, []);
  assert.ok(p.host.tm.seed.startsWith(DEALT) && p.host.tm.seed === p.guest.tm.seed, "dealt live");
  assert.ok(p.host.s.up() && p.guest.s.up());
  const mv = p.host.tm.legal()[0], salt = await p.host.s.salt(mv, 0);
  p.host.tm.play(mv, salt);
  await settle();
  assert.equal(p.guest.tm.fingerprint(), p.host.tm.fingerprint(), "a move went across");
});

test("live turns: different rules stop both sides before any move, with the line, and say which is newer", async () => {
  const p = sessions({ rules: { guest: (id) => ({ version: String(Number(rulesOf(id).version) + 1), hash: "d".repeat(64) }) } });
  await settle();
  assert.ok(p.host.stopped && p.guest.stopped);
  assert.ok(p.notes.includes(`host: ${DIFFERENT} Your friend's is newer.`), p.notes.join(" | "));
  assert.ok(p.notes.includes(`guest: ${DIFFERENT} Yours is newer.`), p.notes.join(" | "));
  assert.equal(p.host.tm.seed, "line", "nothing was dealt");
  assert.ok(!p.seen.some((t) => ["deal", "open", "commit", "move"].includes(t)), `only greetings: ${p.seen}`);
  await assert.rejects(p.host.s.salt(p.host.tm.legal()[0], 0), (e) => e instanceof Refusal, "no move can be sent");

  const same = sessions({ rules: { guest: other("e".repeat(64)) } }); // same version, other rules
  await settle();
  assert.ok(same.notes.includes(`host: ${DIFFERENT}`) && same.host.stopped && same.guest.stopped);
});

test("live turns: an older copy that sends no rules hash is refused with the same line", async () => {
  const p = sessions({ tamper: (from, x) => { if (from === "guest" && x.t === "hello") { delete x.rules; delete x.version; delete x.held; } return x; } });
  await settle();
  assert.ok(p.notes.includes(`host: ${DIFFERENT}`), p.notes.join(" | "));
  assert.ok(p.host.stopped);
  assert.equal(p.host.tm.list.length, 0);
  assert.ok(!p.seen.some((t) => ["commit", "move"].includes(t)));
});

/** Two real-time sides (lockstep.js), messages handed across at once. */
function locks({ rules = {}, tamper = (_, x) => x } = {}) {
  const sides = {}, queue = [];
  for (const side of ["host", "guest"]) {
    const me = { m: null, stops: [] };
    me.lock = createLockstep({
      side, secret, game: inch, options: { style: "custom", live: true, nations: 8, map: "continents", rivals: "even", people: 2 }, ...(rules[side] ? { rules: rules[side] } : {}),
      match: () => me.m, play: (mv, salt) => { me.m.play(mv, salt); return true; }, clock: () => false,
      dealt: (seed) => { me.m = createMatch(inch, { seed, options: { style: "custom", live: true, nations: 8, map: "continents", rivals: "even", people: 2 } }); },
      adopt: () => {}, paused: () => {}, stop: (text) => me.stops.push(text),
    });
    sides[side] = me;
  }
  for (const [a, b] of [["host", "guest"], ["guest", "host"]]) sides[a].lock.attach((x) => queue.push([b, tamper(a, JSON.parse(JSON.stringify(x)))]));
  while (queue.length) { const [to, x] = queue.shift(); sides[to].lock.receive(x); }
  return sides;
}

test("live real time: the same rules deal; different rules or none stop before the deal, with the line", () => {
  const ok = locks();
  assert.deepEqual([ok.host.stops, ok.guest.stops], [[], []]);
  assert.ok(ok.host.m && ok.host.m.seed === ok.guest.m.seed, "dealt");

  const apart = locks({ rules: { host: other("f".repeat(64)) } });
  assert.deepEqual([apart.host.stops, apart.guest.stops], [[DIFFERENT], [DIFFERENT]]);
  assert.ok(!apart.host.m && !apart.guest.m, "nothing dealt");

  const newer = locks({ rules: { guest: (id) => ({ version: "99", hash: "f".repeat(64) }) } });
  assert.deepEqual(newer.host.stops, [`${DIFFERENT} Your friend's is newer.`]);

  const old = locks({ tamper: (from, x) => { if (from === "guest" && x.t === "hello") { delete x.rules; delete x.held; } return x; } });
  assert.deepEqual(old.host.stops, [DIFFERENT]);
  assert.ok(!old.host.m);
});

test("links: the same version with other rules is caught by the replay check", () => {
  const m = createMatch(banners, { seed: "link", options: { seats: 2 } });
  for (let i = 0; i < 12 && m.turn !== null; i++) m.play(m.legal()[i % m.legal().length]);
  const bytes = packGame(m, ["host", "friend"], [[0, 0], [1, 1]]);
  assert.equal(unpackGame(bytes, [banners]).match.fingerprint(), m.fingerprint());
  // a copy whose banners says version 8 but plays a little differently: the moves still fit, the check bytes do not
  const changed = { ...banners, setup: (o, dice) => ({ ...banners.setup(o, dice), took: 1 }) };
  assert.equal(changed.version, banners.version);
  assert.throws(() => unpackGame(bytes, [changed]), (e) => e instanceof Refusal && /broken/.test(e.message));
});
