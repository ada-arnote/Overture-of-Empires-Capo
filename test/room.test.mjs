// SPDX-License-Identifier: AGPL-3.0-or-later
// Live play through a room on the small worker (server/worker/), run against the stand-in for Cloudflare's runtime
// (test/fixtures/workerd.js): a website-shaped page and a desktop-shaped page (its own origin, and only the room server's address
// let through, as desktop/main.js does) make and join a room, then run the live exchange itself (src/core/session.js, and
// lockstep.js in real time) over the room's relay. The shared line picks the version, the state-hash checkpoints run, and a split
// stops both with both records. Nothing here reaches the network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Refusal, SPLIT, chance, createMatch, createSession, openSave, seedState, splitFile } from "../src/core/index.js";
import { DIFFERENT, heldOf, rulesDiffer, rulesOf } from "../src/core/line.js";
import { LINE, RULES, SHELF } from "../src/core/line.gen.js";
import { createLockstep } from "../src/core/lockstep.js";
import { gate } from "../src/core/gate.js";
import { shelved } from "../src/core/match.js";
import { liveBoardFor } from "../src/games/inch/rules.js";
import { liveMovesOf } from "../src/games/inch/live.js";
import { Namespace, browserSocket, install, net } from "./fixtures/workerd.js";
import { clock } from "../server/worker/wire.js";
import { CURRENT, GAMES, heldIn, lineOf } from "../server/worker/games.js";
import { lineFor, roomsAt } from "../site/rooms.js";
import { ready, relayLive } from "../site/roomlive.js";
import { toWorker, workerAddress, workerSources } from "../site/roomserver.js";

install();
const { default: worker, Room, Keep } = await import("../server/worker/index.js");
const SITE = "https://ada-arnote.github.io", APP = "overture://app", BASE = "https://rooms.test";
let now = Date.UTC(2027, 3, 1);
clock.now = () => (now += 5); // time moves on as the room works, about as fast as on a real worker: at 20 a step the sockets' rate
// windows turned over so often that a whole game never met the fence that closed it on wrangler dev (server/worker/wire.js SOCKET_RATE)
const tick = () => new Promise((r) => setImmediate(r));
let counter = 0;
const secret = (side) => () => `${side === "host" ? "a" : "b"}${(++counter).toString(16).padStart(31, "0")}`;
const BOTS = Object.fromEntries(await Promise.all(["banners", "fable", "glass", "inch"].map(async (id) => [id, (await import(`../src/games/${id}/bot.js`)).choose])));

/** A worker with its own rooms, and the two kinds of page that reach it. */
function world() {
  const env = { ORIGINS: `${SITE} ${APP}`, OPEN: "yes" };
  env.ROOMS = new Namespace(Room, env);
  env.KEEPS = new Namespace(Keep, env);
  const blocked = [];
  const seats = () => { const m = new Map(); return { get: (c) => m.get(c) || null, put: (c, r) => m.set(c, r), drop: (c) => m.delete(c), list: () => [...m.keys()] }; };
  const fetcherFor = (origin, from, policy) => (url, init) => {
    if (policy && !policy(url)) { blocked.push(url); return Promise.reject(new TypeError("blocked by the app")); }
    return worker.fetch(new Request(url, { ...init, headers: { ...init.headers, origin, "cf-connecting-ip": from } }), env);
  };
  const socketFor = (origin, policy) => {
    const Base = browserSocket(worker, env, origin);
    return class extends Base { constructor(url) { if (policy && !policy(url)) { blocked.push(url); throw new TypeError("blocked by the app"); } super(url); } };
  };
  // the website's page: its own origin, any address its page rule allows (the room server's, here)
  const web = roomsAt(BASE, { fetcher: fetcherFor(SITE, "198.51.100.7"), Socket: socketFor(SITE), seats: seats() });
  // the desktop app's page: overture://app, and the shell lets through only the room server's address (desktop/main.js)
  const policy = (url) => toWorker(url, BASE);
  const desk = roomsAt(BASE, { fetcher: fetcherFor(APP, "203.0.113.9", policy), Socket: socketFor(APP, policy), seats: seats() });
  const settle = async () => { await env.ROOMS.settle(); };
  return { env, web, desk, blocked, settle, fetcherFor, policy };
}

/** One side of a table by turns, as site/livelink.js holds it: its own match, and a session over whatever channel it is given. */
function side(name, game, options, { held, tamper } = {}) {
  const me = { name, tm: createMatch(game, { seed: "deal me", options }), stops: [], splits: [], notes: [] };
  me.s = createSession({
    side: name, secret: secret(name),
    owns: (seat) => (name === "host" ? seat === 0 : seat === 1),
    moved: async (mv) => { const n = me.tm.list.length; me.tm.play(mv, await me.s.salt(mv, n)); },
    dealt: (seed) => { me.tm = createMatch(me.tm.game, { seed, options: me.tm.options }); },
    adopt: (m) => { me.tm = openSave(m.save(), [m.game]).match; },
    trouble: (text, stop) => (stop ? me.stops : me.notes).push(text),
    split: (r) => me.splits.push(r),
    ...(held ? { held: () => held } : {}),
  });
  me.s.start(me.tm);
  // the page's wrapper: a channel opens, so the session says where it stands (as livelink.js does on a data channel's open)
  me.live = { attach: (send) => me.s.attach((x) => { const y = tamper ? tamper(x) : x; if (y) send(y); }), receive: (x) => me.s.receive(x), detach: () => me.s.detach() };
  return me;
}
const until = async (w, ok, most = 400) => { for (let i = 0; i < most && !ok(); i++) { await w.settle(); await tick(); } };

/** Make a live room on the website, join it from the desktop app, and join both sides' live exchange to its relay. */
async function seat(w, game, options, { host, guest, join = {} }) {
  const room = await w.web.create({ game: game.id, options, roles: ["host", "friend"], mode: "live" });
  const joined = await w.desk.join(room.code, "", { game: game.id, ...join });
  const a = relayLive(w.web, room.code, { peer: 1, live: host.live }), b = relayLive(w.desk, room.code, { peer: 0, live: guest.live });
  await until(w, () => ready(host.s) && ready(guest.s));
  return { room, joined, a, b };
}
/** Play the game out with each side's bot, every move salted by both and checked by both. */
async function playOut(w, host, guest, bot, most = 5000) {
  for (let k = 0; k < most; k++) {
    const m = host.tm;
    if (m.turn === null || host.stops.length || guest.stops.length || host.splits.length || guest.splits.length) return;
    const mover = m.turn === 0 ? host : guest, other = mover === host ? guest : host, n = mover.tm.list.length;
    const mv = bot(mover.tm.position, chance(seedState(`${mover.tm.seed}/${n}`)), "easy");
    let salt;
    try { salt = await mover.s.salt(mv, n); } catch (e) { if (e instanceof Refusal) return; throw e; }
    mover.tm.play(mv, salt);
    await until(w, () => other.tm.list.length > n || other.stops.length || other.splits.length);
  }
}

test("the worker's games and versions come from the shared line, never kept by hand", async () => {
  for (const g of CURRENT) {
    assert.ok(Object.hasOwn(RULES, g.id), `${g.id} is on the line`);
    assert.equal(g.version, RULES[g.id].version, `the worker's ${g.id} is the line's version: run node tools/manifest.mjs --gen, then deploy again`);
    assert.deepEqual(heldIn(GAMES, g.id), heldOf(g.id), `the worker holds every version of ${g.id} the pages hold, with the same rules hashes`);
    for (const old of SHELF[g.id] || []) assert.ok(shelved(g.id, old.version), `${g.id} version ${old.version} is on the worker's shelf`);
  }
  assert.equal(lineOf("banners", "1"), null, "a version the line does not name has no hash");
  // the table pages that play live are the games rooms serve
  for (const page of ["banners", "fable", "glass", "inch"]) assert.ok(CURRENT.some((g) => g.id === page), page);
  const games = readFileSync(new URL("../server/worker/games.js", import.meta.url), "utf8");
  assert.ok(!/version\s*:\s*["']?\d/.test(games), "no version written by hand in games.js");
  const w = world(), h = await w.web.health();
  assert.equal(h.line, LINE);
  for (const g of CURRENT) {
    assert.equal(h.games[g.id], RULES[g.id].version);
    assert.deepEqual(h.rules[g.id], { ...RULES[g.id], held: heldOf(g.id) });
  }
});

test("the room server's address is set in one place; the desktop lets through that address only", () => {
  const set = "https://capo-rooms.ada-arnote.workers.dev";
  assert.equal(workerAddress(), set, "the deployed worker (ruling 179)");
  assert.deepEqual(workerSources(), [set, "wss://capo-rooms.ada-arnote.workers.dev"]);
  assert.equal(toWorker("https://capo-rooms.example.workers.dev/health"), false, "only the set address goes out");
  assert.equal(workerAddress([{ name: "worker", address: "" }]), null, "empty: no address");
  assert.deepEqual(workerSources(null), []);
  assert.equal(toWorker(`${set}/health`, null), false, "no address: nothing goes out");
  const base = "https://capo-rooms.example.workers.dev";
  assert.deepEqual(workerSources(base), [base, "wss://capo-rooms.example.workers.dev"]);
  for (const ok of [`${base}/health`, `${base}/rooms/BCDFGH/join`, "wss://capo-rooms.example.workers.dev/rooms/BCDFGH/socket"]) assert.ok(toWorker(ok, base), ok);
  for (const no of ["http://capo-rooms.example.workers.dev/health", "ws://capo-rooms.example.workers.dev/x", "https://capo-rooms.example.workers.dev.evil.example/", "https://other.workers.dev/", "https://user:pw@capo-rooms.example.workers.dev/", "https://capo-rooms.example.workers.dev:8443/", "stun:stun.cloudflare.com:3478", "not a url"]) assert.ok(!toWorker(no, base), no);
  assert.ok(toWorker("ws://localhost:8787/rooms/BCDFGH/socket", "http://localhost:8787"), "wrangler dev on this computer");
  const toml = readFileSync(new URL("../server/worker/wrangler.toml", import.meta.url), "utf8");
  assert.match(toml.match(/^ORIGINS = "([^"]*)"/m)[1], /(?:^| )overture:\/\/app(?: |$)/, "the worker serves the desktop app's pages too");
  const main = readFileSync(new URL("../desktop/main.js", import.meta.url), "utf8");
  assert.match(main, /toWorker\(/, "the shell asks the same question of every page request");
  assert.match(main, /onBeforeRequest\([^)]*\(d, done\) => done\(\{ cancel: !toWorker\(d\.url\) \}\)/, "and cancels everything else");
});

for (const [id, options] of [["banners", { seats: 2 }], ["fable", { seats: 2 }], ["glass", { seats: 2 }], ["inch", { seats: 2, style: "custom" }]]) {
  test(`${id}: a website page and a desktop page play a whole game live through a room, on the shared line, to the same end`, async () => {
    const w = world(), game = CURRENT.find((g) => g.id === id), host = side("host", game, options), guest = side("guest", game, options);
    const { room, joined, a, b } = await seat(w, game, options, { host, guest });
    assert.equal(room.version, rulesOf(id).version, "the room runs the newest version both copies and the worker hold");
    assert.deepEqual(room.held.map((x) => x.version), heldOf(id).map((x) => x.version));
    assert.equal(joined.seat, 1);
    assert.deepEqual(joined.needs, [], "the room carries the table's needs");
    assert.ok(gate("desktop", id, joined.options, { needs: joined.needs, purpose: "join", mode: "live" }).ok, "the joining page's gate passes it");
    assert.ok(host.tm.seed.startsWith("live:") && host.tm.seed === guest.tm.seed, "dealt live by both, through the room");
    await playOut(w, host, guest, BOTS[id]);
    await until(w, () => guest.tm.list.length === host.tm.list.length);
    assert.deepEqual([host.stops, guest.stops, host.splits, guest.splits, host.notes, guest.notes], [[], [], [], [], [], []]);
    assert.equal(host.tm.turn, null, "the game ended");
    assert.equal(guest.tm.turn, null);
    assert.deepEqual(guest.tm.position.over ?? guest.tm.result, host.tm.position.over ?? host.tm.result);
    assert.equal(guest.tm.fingerprint(), host.tm.fingerprint(), "the same game, to the last hash");
    assert.equal(host.s.match.fingerprint(), host.tm.fingerprint());
    assert.ok(host.tm.list.length > 4, `moves: ${host.tm.list.length}`);
    assert.equal(openSave(host.tm.save(), [game]).match.fingerprint(), host.tm.fingerprint(), "the record replays");
    assert.deepEqual(w.blocked, [], "the desktop page reached nothing but the room server");
    a.close(); b.close();
  });
}

test("over a real network a page waits for the live deal: a move made the moment it is ready is taken, not thrown out", async () => {
  // each socket message takes time, as on the deployed worker, so a page's move can start while the deal is on its way
  // (once "the game was dealt again", and the game never ended: tools/e2e.mjs against the worker found it, not this stand-in)
  net.delay = 15;
  try {
    const w = world(), options = { seats: 2 }, glass = CURRENT.find((g) => g.id === "glass"), host = side("host", glass, options), guest = side("guest", glass, options);
    const slow = async (ok, ms = 5000) => { for (const end = Date.now() + ms; !ok() && Date.now() < end;) { await w.settle(); await new Promise((r) => setTimeout(r, 1)); } };
    const room = await w.web.create({ game: "glass", options, roles: ["host", "friend"], mode: "live" });
    await w.desk.join(room.code, "", { game: "glass" });
    const a = relayLive(w.web, room.code, { peer: 1, live: host.live }), b = relayLive(w.desk, room.code, { peer: 0, live: guest.live });
    try {
      await slow(() => host.s.up());
      assert.ok(host.s.up(), "the host's session is joined");
      assert.ok(!ready(host.s) && !host.tm.seed.startsWith("live:"), "joined while the deal is still on its way: not ready yet");
      await assert.rejects(host.s.salt(BOTS.glass(host.tm.position, chance(seedState("x")), "easy"), 0), (e) => e instanceof Refusal && /dealt again/.test(e.message), "a move asked for now is thrown out by the deal: the page must wait for ready()");
      await slow(() => ready(host.s));
      assert.ok(host.tm.seed.startsWith("live:"), "ready once dealt live");
      for (let n = 0; n < 6; n++) { // the first moves, each made the moment the table may move
        const mover = host.tm.turn === 0 ? host : guest, other = mover === host ? guest : host;
        await slow(() => ready(mover.s) && other.tm.list.length === n);
        const mv = BOTS.glass(mover.tm.position, chance(seedState(`${mover.tm.seed}/${n}`)), "easy");
        mover.tm.play(mv, await mover.s.salt(mv, n));
        await slow(() => other.tm.list.length > n || other.stops.length > 0);
      }
      assert.deepEqual([host.stops, guest.stops, host.notes, guest.notes], [[], [], [], []]);
      assert.equal(guest.tm.list.length, 6);
      assert.equal(guest.tm.fingerprint(), host.tm.fingerprint());
    } finally { a.close(); b.close(); } // a failure must not leave the sockets' pings running
  } finally { net.delay = 0; }
});

test("a copy holding only an older version joins: the room and the live table both run the newest version shared", async () => {
  const w = world(), old = SHELF.banners[0], v = shelved("banners", old.version), options = { seats: 2 };
  const host = side("host", CURRENT[0], options), guest = side("guest", v, options, { held: [old] });
  const { room, joined, a, b } = await seat(w, CURRENT[0], options, { host, guest, join: { version: old.version } });
  assert.equal(room.version, RULES.banners.version);
  assert.equal(joined.version, old.version, "the room moved to the version both hold, before any move");
  assert.equal(host.tm.game.version, old.version, "the host's live table moved too");
  await playOut(w, host, guest, v.frozen.bot.choose, 30);
  assert.deepEqual([host.stops, guest.stops], [[], []]);
  assert.equal(host.tm.fingerprint(), guest.tm.fingerprint());
  a.close(); b.close();
});

test("versions that cannot be shared are refused at the door, with the live link's own words", async () => {
  const w = world(), room = await w.web.create({ game: "banners", options: { seats: 2 }, roles: ["host", "friend"], mode: "live" });
  const other = "ab".repeat(32), mine = { version: "7", rules: other, held: [{ version: "7", hash: other }] };
  let said = null;
  await assert.rejects(w.desk.join(room.code, "", { game: "banners", line: mine }), (e) => { said = e; return e instanceof Refusal && e.code === "version"; });
  assert.equal(said.message, rulesDiffer({ version: "7", hash: other }, { version: RULES.banners.version, hash: RULES.banners.hash }), "word for word what live link says");
  assert.ok(said.message.startsWith(DIFFERENT));
  assert.match(said.message, /Your friend's is newer\.$/);
  const newer = { version: "99", rules: other, held: [{ version: "99", hash: other }] };
  await assert.rejects(w.desk.join(room.code, "", { game: "banners", line: newer }), (e) => e.code === "version" && e.message === `${DIFFERENT} Yours is newer.`);
  const same = { version: RULES.banners.version, rules: other, held: [{ version: RULES.banners.version, hash: other }] };
  await assert.rejects(w.desk.join(room.code, "", { game: "banners", line: same }), (e) => e.code === "version" && e.message === DIFFERENT, "the same number with other rules");
  await assert.rejects(w.desk.join(room.code, "", { game: "fable" }), (e) => e.code === "game", "a room for another game");
  assert.equal((await w.desk.join(room.code, "", { game: "banners" })).seat, 1, "a seat is still free after the refusals");
  // a page whose rules the worker does not hold is told by the worker, by name
  await assert.rejects(w.web.create({ game: "banners", line: newer, options: { seats: 2 }, roles: ["host", "friend"], mode: "live" }), (e) => e.code === "version" && /the worker has version \d+ of banners/.test(e.message));
  await assert.rejects(w.web.create({ game: "banners", needs: ["Not A Need"], options: { seats: 2 }, roles: ["host", "friend"], mode: "live" }), (e) => e.code === "needs");
  const needy = await w.web.create({ game: "banners", needs: ["custom-map"], options: { seats: 2 }, roles: ["host", "friend"], mode: "live" });
  const j = await w.desk.join(needy.code, "", { game: "banners" });
  assert.deepEqual(j.needs, ["custom-map"]);
  assert.equal(gate("web", "banners", j.options, { needs: j.needs, purpose: "join", mode: "live" }).ok, false, "the website's gate turns a desktop table away");
  assert.ok(gate("desktop", "banners", j.options, { needs: j.needs, purpose: "join", mode: "live" }).ok);
  assert.deepEqual(lineFor("banners"), { version: RULES.banners.version, rules: RULES.banners.hash, held: heldOf("banners") });
});

test("a forced split through the room stops both sides at once, and both keep both records", async () => {
  const w = world(), options = { seats: 2 }, game = CURRENT[0];
  let at = -1;
  const host = side("host", game, options, { tamper: (x) => { if (x.t === "move" && at < 0 && x.n >= 6) { at = x.n; return { ...x, i: x.i === 0 ? 1 : 0 }; } return x; } });
  const guest = side("guest", game, options);
  const { a, b } = await seat(w, game, options, { host, guest });
  await playOut(w, host, guest, BOTS.banners, 60);
  await until(w, () => host.splits.length && guest.splits.length);
  assert.ok(at >= 6, "a move was changed on its way through the room");
  for (const me of [host, guest]) {
    assert.equal(me.splits.length, 1, `${me.name} stopped once`);
    const r = me.splits[0];
    assert.equal(r.at, at + 1, "caught at the checkpoint right after that move");
    assert.ok(r.ours.f && r.theirs?.f && r.ours.f !== r.theirs.f);
    assert.equal(typeof r.theirs.save, "string", "the other side's whole game came through the relay");
    assert.equal(JSON.parse(splitFile(r)).split.at, at + 1, "saved for study, as over a direct connection");
    assert.ok(!me.s.up() && me.s.parted);
  }
  assert.equal(host.splits[0].theirs.save, guest.splits[0].ours.save);
  assert.equal(guest.splits[0].theirs.save, host.splits[0].ours.save);
  const n = host.tm.list.length;
  await assert.rejects(host.s.salt(host.tm.legal()[0], n), (e) => e instanceof Refusal, "no more moves");
  assert.match(SPLIT, /Both records are saved/);
  a.close(); b.close();
});

test("real time: Rhapsody of Realms in lockstep through the room, sums and fingerprints checked, to the end of its clock", async () => {
  const w = world(), inchGame = CURRENT.find((g) => g.id === "inch");
  const options = { style: "custom", live: true, nations: 8, map: "continents", rivals: "even", people: 2, time: 600 };
  const sides = {};
  for (const name of ["host", "guest"]) {
    const me = { name, seat: name === "host" ? 0 : 1, m: null, stops: [], splits: [], d: chance(seedState(`orders/${name}`)) };
    me.lock = createLockstep({
      side: name, secret: secret(name), game: inchGame, options,
      match: () => me.m,
      play: (mv, salt) => { try { me.m.play(mv, salt); return true; } catch (e) { if (e instanceof Refusal) return false; throw e; } },
      clock: (m) => m.position.phase === "play" && !m.position.over,
      dealt: (seed) => { me.m = createMatch(inchGame, { seed, options }); },
      adopt: (save) => { me.m = openSave(save, [inchGame]).match; },
      paused: () => {}, stop: (text) => me.stops.push(text), split: (r) => me.splits.push(r),
    });
    sides[name] = me;
  }
  const room = await w.web.create({ game: "inch", options, roles: ["host", "friend"], mode: "live" });
  await w.desk.join(room.code, "", { game: "inch" });
  const a = relayLive(w.web, room.code, { peer: 1, live: sides.host.lock }), b = relayLive(w.desk, room.code, { peer: 0, live: sides.guest.lock });
  await until(w, () => sides.host.m && sides.guest.m);
  assert.equal(sides.host.m.seed, sides.guest.m.seed, "the map dealt by both");
  const done = () => [sides.host, sides.guest].every((me) => me.m && (me.m.turn === null || me.m.position.over));
  for (let f = 0; f < 4000 && !done() && !sides.host.stops.length; f++) {
    for (const me of [sides.host, sides.guest]) {
      const m = me.m, p = m.position;
      if (m.turn !== null && !me.d.below(4)) {
        const own = liveMovesOf(p, liveBoardFor(p), me.seat).filter((x) => x.do !== "tick");
        if (p.phase === "spawn" ? !p.land[me.seat] && own.length : own.length && me.d.below(3) === 0) me.lock.order(own[me.d.below(own.length)]);
      }
      me.lock.step();
    }
    await w.settle();
  }
  await until(w, () => sides.host.m.list.length === sides.guest.m.list.length);
  assert.deepEqual([sides.host.stops, sides.guest.stops, sides.host.splits, sides.guest.splits], [[], [], [], []]);
  assert.ok(done(), `the clock ran out (frame ${sides.host.lock.frame})`);
  assert.equal(sides.host.m.fingerprint(), sides.guest.m.fingerprint(), "the same game on both sides, to the last hash");
  assert.ok(sides.host.lock.figures().checked > 20, "sums and fingerprints were compared all along");
  a.close(); b.close();
});
