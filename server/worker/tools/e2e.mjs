// SPDX-License-Identifier: AGPL-3.0-or-later
// The room server end to end, against a real worker: `npx wrangler dev` on this computer, or the deployed one.
//   node tools/e2e.mjs http://localhost:8787
//   node tools/e2e.mjs https://capo-rooms.<subdomain>.workers.dev
// Two pages in one process, one with the website's origin and one with the desktop app's (overture://app), make and join a live
// room, deal together and play a whole game of Pastorale of Plenty through the room's relay, checked by both at every move. Then a
// copy with rules the room cannot share is refused with the live link's words. It needs Node 22 or newer (fetch and WebSocket).
// test/room.test.mjs runs the same against a stand-in for Cloudflare; this script is for the real thing, once the owner has it.
import { Refusal, chance, createMatch, createSession, openSave, seedState } from "../../../src/core/index.js";
import { DIFFERENT, rulesOf } from "../../../src/core/line.js";
import { glass } from "../../../src/games/glass/rules.js";
import { choose } from "../../../src/games/glass/bot.js";
import { roomsAt } from "../../../site/rooms.js";
import { ready, relayLive } from "../../../site/roomlive.js";

const base = (process.argv[2] || "").replace(/\/+$/, "");
if (!/^https:\/\/[\w.-]+$|^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(base)) {
  console.log("Give the worker's address: node tools/e2e.mjs http://localhost:8787, or https://capo-rooms.<subdomain>.workers.dev");
  process.exit(2);
}
if (typeof WebSocket !== "function") { console.log("This needs Node 22 or newer."); process.exit(2); }
const SITE = "https://ada-arnote.github.io", APP = "overture://app", options = { seats: 2 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const seats = () => { const m = new Map(); return { get: (c) => m.get(c) || null, put: (c, r) => m.set(c, r), drop: (c) => m.delete(c), list: () => [...m.keys()] }; };
/** A page at one origin: the worker serves only the origins in its ORIGINS setting (wrangler.toml). */
function page(origin) {
  const fetcher = (url, init = {}) => fetch(url, { ...init, headers: { ...(init.headers || {}), origin } });
  const Socket = class extends WebSocket { constructor(url) { super(url, { headers: { origin } }); } };
  return roomsAt(base, { fetcher, Socket, seats: seats() });
}
let n = 0;
const secret = (s) => () => `${s === "host" ? "a" : "b"}${(++n).toString(16).padStart(31, "0")}`;
function side(name) {
  const me = { name, tm: createMatch(glass, { seed: "deal me", options }), stops: [], splits: [] };
  me.s = createSession({
    side: name, secret: secret(name), owns: (seat) => (name === "host" ? seat === 0 : seat === 1),
    moved: async (mv) => { const k = me.tm.list.length; me.tm.play(mv, await me.s.salt(mv, k)); },
    dealt: (seed) => { me.tm = createMatch(glass, { seed, options }); },
    adopt: (m) => { me.tm = openSave(m.save(), [glass]).match; },
    trouble: (text, stop) => { if (stop) me.stops.push(text); },
    split: (r) => me.splits.push(r),
  });
  me.s.start(me.tm);
  return me;
}
const fail = (why) => { console.log(`FAIL  ${why}`); process.exitCode = 1; };

const web = page(SITE), desk = page(APP);
const health = await web.health();
console.log(`worker: ok ${health.ok}, line ${String(health.line).slice(0, 12)}, glass version ${health.games?.glass}`);
if (health.games?.glass !== rulesOf("glass").version) fail(`the worker has glass ${health.games?.glass}, this copy ${rulesOf("glass").version}: deploy again`);
const room = await web.create({ game: "glass", options, roles: ["host", "friend"], mode: "live" });
await desk.join(room.code, "", { game: "glass" });
console.log(`room ${room.code}: made by the website page, joined by the desktop page`);
const host = side("host"), guest = side("guest");
const a = relayLive(web, room.code, { peer: 1, live: host.s }), b = relayLive(desk, room.code, { peer: 0, live: guest.s });
// joined and dealt, as site/livelink.js waits: a move asked for while the deal is on its way is thrown out by the deal
for (let i = 0; i < 200 && !(ready(host.s) && ready(guest.s)); i++) await wait(50);
if (!ready(host.s)) fail("the two pages did not meet at the room's table");
for (let k = 0; k < 2000 && host.tm.turn !== null && !host.stops.length && !guest.stops.length; k++) {
  const mover = host.tm.turn === 0 ? host : guest, other = mover === host ? guest : host, at = mover.tm.list.length;
  for (let i = 0; i < 200 && !ready(mover.s); i++) await wait(10);
  const mv = choose(mover.tm.position, chance(seedState(`${mover.tm.seed}/${at}`)), "easy");
  try { mover.tm.play(mv, await mover.s.salt(mv, at)); } catch (e) { if (e instanceof Refusal) { fail(e.message); break; } throw e; }
  for (let i = 0; i < 200 && other.tm.list.length <= at; i++) await wait(10);
}
await wait(500);
if (host.stops.length || guest.stops.length) fail(`live play stopped: ${[...host.stops, ...guest.stops].join(" ")}`);
else if (host.tm.turn !== null) fail("the game did not end");
else if (host.tm.fingerprint() !== guest.tm.fingerprint()) fail("the two games differ");
else console.log(`a whole game in ${host.tm.list.length} moves through the room; both end on ${host.tm.fingerprint().slice(0, 16)}`);
try {
  const r2 = await web.create({ game: "glass", options, roles: ["host", "friend"], mode: "live" });
  await desk.join(r2.code, "", { game: "glass", line: { version: "1", rules: "ab".repeat(32), held: [{ version: "1", hash: "ab".repeat(32) }] } });
  fail("a copy with other rules was let in");
  await web.end(r2.code);
} catch (e) {
  if (e instanceof Refusal && e.message.startsWith(DIFFERENT)) console.log(`refused as it should be: "${e.message}"`);
  else fail(`refused the wrong way: ${e.message}`);
}
a.close(); b.close();
await web.end(room.code).catch(() => {});
console.log(process.exitCode ? "Something failed: see above." : "All passed.");
process.exit(process.exitCode || 0);
