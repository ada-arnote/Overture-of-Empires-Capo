// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules shelf's bots (src/shelf/<game>/v<N>/bot.js): each older version carries the bot frozen beside its rules, from the
// same tag, as game.frozen.bot, and the table plays an old game against bots with it. Real-time Rhapsody of Realms keeps the version
// of an old save or invitation: its rules, its live engine (game.frozen.live) and the bots inside that engine.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEALT, Refusal, chance, createMatch, openSave, seedState } from "../src/core/index.js";
import { createLockstep } from "../src/core/lockstep.js";
import { heldOf } from "../src/core/line.js";
import { CURRENT, OLD } from "../src/shelf/index.js";
import { FROZEN, shelfStale } from "../tools/manifest.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const page = (f) => readFileSync(path.join(root, "site", f), "utf8");
// each game's newest shelf version, and the commit it was frozen from: v0.10.13, d5d1b62 for the versions ruling 165 replaced, 42e7ea0 for fable 9, 03fd0df for glass 7, or b44b069 for margins 3 and inch 13, or a3d7bcb for banners 11, or b8347d3 for stacking 4
const WANT = { banners: "11", fable: "9", garden: "1", glass: "7", inch: "13", margins: "3", stacking: "4", tile: "1" };
const FROM = (id) => ({ banners: "a3d7bcb", glass: "03fd0df", fable: "42e7ea0", margins: "b44b069", inch: "b44b069", stacking: "b8347d3" })[id] || "v0.10.13", esc = (x) => x.replace(/[.]/g, "\\$&");
// an old game for bots only: inch on turns (its real-time games have their bots inside the live engine, below)
const optionsOf = (g) => (g.id === "inch" ? { style: "custom", live: false, seats: 3 } : { style: "classic", seats: g.options.seats.values[0] });

/** A bot's move as the table asks for it (site/table.js next): the dice of that move, the bot's thinking run to its end. */
function think(bot, m, kind) {
  const t = bot.thinking(m.position, chance(seedState(`${m.seed}/${m.list.length}`)), kind);
  for (let n = 0; ; n++) {
    const s = t.next();
    if (s.done) return s.value;
    assert.ok(n < 5e6, `${m.game.id}: the bot never stopped thinking`);
  }
}

test("shelf bots: every shelf version carries the bot frozen beside its rules, not today's", async () => {
  const kept = JSON.parse(readFileSync(path.join(root, FROZEN), "utf8"));
  for (const [id, v] of Object.entries(WANT)) {
    const old = OLD[id][0], today = await import(`../src/games/${id}/bot.js`);
    assert.equal(old.version, v);
    assert.equal(typeof old.frozen?.bot?.thinking, "function", id);
    assert.equal(typeof old.frozen.bot.choose, "function", id);
    assert.notEqual(old.frozen.bot.thinking, today.thinking, `${id}: a bot of its own`);
    assert.equal(kept[`${id}/v${v}/bot.js`]?.from, `${FROM(id)}:src/games/${id}/bot.js`, `${id}: frozen from the same commit as its rules`);
    assert.ok(!Object.keys(old).includes("frozen"), "the game object reads as before");
    assert.equal(CURRENT[id].frozen, undefined, "today's version plays with the page's own bot");
  }
  assert.equal(typeof OLD.inch[0].frozen.live.gainOf, "function", "inch's live engine, for the real-time page");
  const index = readFileSync(path.join(root, "src/shelf/garden/index.js"), "utf8");
  assert.match(index, /from "\.\/v1\/bot\.js";/);
  assert.match(page("table.js"), /\(T\.match\.game\.frozen\?\.bot \|\| G\)\.thinking\(/, "the table asks the frozen bot of a game at an older version");
});

test("shelf bots: an old save of each shelf game, against bots, plays on to its end with the frozen bot and never stalls", () => {
  for (const [id, [old]] of Object.entries(OLD)) {
    const bot = old.frozen.bot, m = createMatch(old, { seed: `old bots ${id}`, options: optionsOf(old) });
    for (let i = 0; i < 10 && m.turn !== null; i++) m.play(think(bot, m, "easy"));
    const got = openSave(m.save(), [CURRENT[id]]).match; // opened by today's page, as an old save is
    assert.equal(got.game, old, id);
    let n = 0;
    for (const kind = id === "stacking" ? "normal" : "hard"; got.turn !== null && n < 600; n++) {
      const mv = think(bot, got, n % 2 ? kind : "normal");
      assert.ok(got.isLegal(mv), `${id}: the frozen bot's move ${got.list.length} is legal under its own rules`);
      got.play(mv);
    }
    assert.ok(got.turn === null || n === 600, `${id}: the game ended, or the bots played 600 moves`);
    assert.equal(got.turn, null, `${id} reached its end`);
    assert.equal(JSON.parse(got.save()).version, old.version);
  }
});

test("shelf bots: today's garden and tile bots cannot play an old position, which is why the old bots are kept", async () => {
  for (const id of ["garden", "tile"]) {
    const old = OLD[id][0], today = await import(`../src/games/${id}/bot.js`), m = createMatch(old, { seed: `today ${id}`, options: optionsOf(old) });
    let bad = 0;
    for (let i = 0; i < 120 && m.turn !== null; i++) {
      try { if (!m.isLegal(today.choose(m.position, chance(seedState(`t${i}`)), "normal"))) bad++; } catch { bad++; }
      m.play(think(old.frozen.bot, m, "normal"));
    }
    assert.ok(bad > 0, id);
  }
});

test("shelf bots: an edited frozen bot fails the check", () => {
  assert.deepEqual(shelfStale(root), []);
  const dir = mkdtempSync(path.join(tmpdir(), "capo-shelfbots-"));
  try {
    cpSync(path.join(root, "src"), path.join(dir, "src"), { recursive: true });
    for (const [id, v] of Object.entries(WANT)) {
      const f = path.join(dir, `src/shelf/${id}/v${v}/bot.js`), was = readFileSync(f, "utf8");
      assert.match(was.split("\n")[1], new RegExp(`^// Frozen copy of ${id} rules version ${v} from ${esc(FROM(id))} \\(src/games/${id}/bot\\.js\\)`));
      writeFileSync(f, was.replace("export function", "export  function"));
      assert.match(shelfStale(dir).join(), new RegExp(`src/shelf/${id}/v${v}/bot\\.js: a frozen copy of ${esc(FROM(id))}:src/games/${id}/bot\\.js was edited`), id);
      writeFileSync(f, was);
    }
    const s = path.join(dir, "src/shelf/stacking/v3/search.js");
    writeFileSync(s, readFileSync(s, "utf8") + "\n");
    assert.match(shelfStale(dir).join(), /stacking\/v3\/search\.js: a frozen copy of v0\.10\.13:src\/games\/stacking\/search\.js was edited/, "and what a bot reads");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---- real-time Rhapsody of Realms at version 12 ----
const V12 = OLD.inch.find((g) => g.version === "12"), INCH = CURRENT.inch;
/** A real-time game: the person starts where the engine offers, then the clock runs and the bots in the live engine play. */
function runLive(m, ticks) {
  while (m.position.phase === "spawn") m.play(m.legal()[0]);
  for (let k = 0; k < ticks && !m.position.over; k++) m.play({ do: "tick", n: 1 });
}

test("real-time inch at version 12: an old save opens in version 12 and runs on its own live engine and bots", () => {
  const m = createMatch(V12, { seed: "old live", options: { style: "classic" } });
  assert.ok(m.position.live);
  runLive(m, 40);
  const got = openSave(m.save(), [INCH]).match;
  assert.equal(got.game, V12, "opened at its shelf version");
  const L = V12.frozen.live, start = got.position.land.slice();
  for (let k = 0; k < 2400 && !got.position.over; k++) got.play({ do: "tick", n: 1 });
  const p = got.position;
  assert.ok(p.over || p.tick >= 2400, "the clock ran on");
  assert.ok(p.land.some((n, s) => n !== start[s]), "the bots in the live engine took land");
  // the page's figures for it come from the same engine (site/inchlive.js engineOf): version 12's goal and growth
  assert.equal(L.EASE, 60);
  assert.equal(L.LOW, 66);
  assert.ok(Number.isInteger(L.goalOf(p)) && Number.isInteger(L.gainOf(p, 0)));
  assert.equal(L.ARC, undefined, "version 12 had no arc: the page keeps today's words for it");
});

test("real-time inch at version 12: two browsers holding both versions play a game begun in version 12 live, in step", () => {
  const TWO = { style: "custom", live: true, nations: 8, map: "continents", rivals: "even", people: 2 };
  const secret = (side) => { let n = 0; return () => `${side === "host" ? "a" : "b"}${String(n++).padStart(31, "0")}`.slice(0, 32).replace(/[^0-9a-f]/g, "c"); };
  const sides = {}, wire = { host: [], guest: [] }, other = (s) => (s === "host" ? "guest" : "host");
  let t = 0;
  for (const side of ["host", "guest"]) {
    // as site/inchplay.js lockFor: the game's own version, and only that one offered
    const me = { side, m: null, stops: [] };
    me.lock = createLockstep({
      side, secret: secret(side), game: V12, options: TWO, now: () => t * 250,
      held: (id) => heldOf(id).filter((x) => x.version === V12.version),
      match: () => me.m,
      play: (mv, salt) => { try { me.m.play(mv, salt); return true; } catch (e) { if (e instanceof Refusal) return false; throw e; } },
      clock: (m) => m.position.phase === "play" && !m.position.over,
      dealt: (seed) => { me.m = createMatch(V12, { seed, options: TWO }); },
      adopt: (save) => { const m = openSave(save, [V12]).match; if (m.game !== V12) throw new Refusal("live", "another version"); me.m = m; },
      paused: () => {}, stop: (text) => me.stops.push(text), note: () => {},
    });
    sides[side] = me;
  }
  assert.deepEqual(heldOf("inch").map((x) => x.version), ["14", "13", "12"], "this copy holds all three");
  const deliver = () => { for (let again = true; again;) { again = false; for (const s of ["host", "guest"]) while (wire[s].length && wire[s][0].at <= t) { again = true; sides[s].lock.receive(wire[s].shift().x); } } };
  for (const s of ["host", "guest"]) sides[s].lock.attach((x) => wire[other(s)].push({ at: t + 1, x: JSON.parse(JSON.stringify(x)) }));
  for (let k = 0; k < 20; k++) { t++; deliver(); }
  const { host, guest } = sides;
  assert.deepEqual([host.stops, guest.stops], [[], []]);
  assert.ok(host.m && guest.m && host.m.seed.startsWith(DEALT) && host.m.seed === guest.m.seed, "dealt live");
  assert.equal(host.m.game, V12);
  for (let k = 0; k < 160; k++) {
    t++; deliver();
    for (const s of [host, guest]) {
      const p = s.m.position, seat = s.side === "host" ? 0 : 1;
      if (p.phase === "spawn" && !p.land[seat]) { const mv = s.m.legal().find((x) => x.by === seat); if (mv) s.lock.order(mv); }
      s.lock.step();
    }
    deliver();
  }
  for (let k = 0; k < 20; k++) { t++; deliver(); }
  assert.deepEqual([host.stops, guest.stops], [[], []]);
  assert.ok(host.m.position.tick > 20, "the clock ran");
  assert.equal(host.m.fingerprint(), guest.m.fingerprint(), "both browsers see the same game");
  assert.equal(JSON.parse(host.m.save()).version, "12");
});

test("real-time inch: the page keeps a game's version for live play, invitations and the live engine", () => {
  const play = page("inchplay.js"), live = page("inchlive.js"), inch = page("inch.js");
  assert.match(play, /game: rules, options: g\.options/, "the live table plays the game's own version");
  assert.match(play, /heldOf\(id\)\.filter\(\(x\) => x\.version === rules\.version\)/, "and offers only that version");
  assert.match(play, /createMatch\(rules, \{ seed, options: g\.options \}\)/);
  assert.match(play, /version: g\.rules\.version/, "an invitation names an older version");
  assert.match(play, /rules: table\.match\.game/, "a game brought back keeps its version");
  assert.match(live, /const pos = \(T\) => \{ engineOf\(T\.match\.game\);/, "the live panel reads the engine of the game's version");
  assert.match(live, /game\?\.frozen\?\.live \|\| NOW/);
  assert.match(inch, /fresh: \(T\) => \{ liveEngine\(T\.match\.game\);/);
  assert.doesNotMatch(play + live + inch, /from "[^"]*src\/shelf/,"no page imports the shelf: each game page carries its own (tools/bundle.mjs)");
});
