// SPDX-License-Identifier: AGPL-3.0-or-later
// The session log for a cold-player test (site/sessionlog.js, ruling 173): off by default and then nothing is written;
// on, only seconds and fixed names, at most 2,000 lines; a Wipe holds; and Capo's hooks name only fixed events.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EVENTS, MOST, MOST_SECONDS, STORE_KEY, addLine, checkSession, clock, emptySession, readSession, sessionFile, sessionNoter, sessionText, switchSession, wipeSession } from "../site/sessionlog.js";

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const fakeStore = () => { const m = new Map(), sets = []; return { m, sets, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { sets.push(k); m.set(k, String(v)); } }; };
const fakeBridge = () => { const kept = {}, sets = []; return { kept, sets, prefs: { get: async (n) => kept[n] ?? null, set: async (n, d) => { sets.push(n); kept[n] = JSON.parse(JSON.stringify(d)); return { ok: true, data: d }; } } }; };

test("switched off, a page's notes write nothing at all, in the app or the browser", async () => {
  for (const o of [{ b: fakeBridge(), store: null }, { store: fakeStore() }]) {
    const note = await sessionNoter(o);
    assert.equal(note.on, false);
    for (const e of Object.keys(EVENTS)) await note(e);
    assert.deepEqual((o.b || o.store).sets, [], "not one write");
  }
  // a log switched off with lines in it keeps them, and adds none
  const store = fakeStore();
  store.m.set(STORE_KEY, JSON.stringify({ ...emptySession(false), lines: [{ t: 3, e: "page" }] }));
  const note = await sessionNoter({ store });
  await note("ledger");
  assert.deepEqual(store.sets, []);
});

test("switched on: seconds since the page opened and a fixed name; the first Advance is told apart; a Wipe holds", async () => {
  const b = fakeBridge();
  let at = 1_000_000;
  assert.equal(await switchSession(true, { b }), true);
  const note = await sessionNoter({ b, now: () => at });
  assert.equal(note.on, true);
  note("page"); at += 12_400; note("scenario"); at += 30_000; note("advance"); at += 5_000; note("advance"); note("typed: attack Paris"); await note("ledger");
  assert.deepEqual((await readSession({ b })).lines, [{ t: 0, e: "page" }, { t: 12, e: "scenario" }, { t: 42, e: "first-advance" }, { t: 47, e: "advance" }, { t: 47, e: "ledger" }], "an unknown name is never written");
  assert.ok(Object.keys(b.kept.session).every((k) => ["format", "version", "on", "lines"].includes(k)));
  for (const l of b.kept.session.lines) assert.deepEqual(Object.keys(l), ["t", "e"]);
  await wipeSession({ b });
  await note("chats");
  assert.deepEqual((await readSession({ b })).lines, [{ t: 47, e: "chats" }], "the wipe is read again before the next line");
  await switchSession(false, { b });
  await note("why");
  assert.equal((await readSession({ b })).lines.length, 1, "switched off in For testers: the open page stops too");
});

test("the cap holds at 2,000 lines, oldest first out; a time is whole seconds within a day", () => {
  let r = emptySession(true);
  for (let i = 0; i < MOST + 25; i++) r = addLine(r, i % 2 ? "ledger" : "why", i);
  assert.equal(r.lines.length, MOST);
  assert.deepEqual(r.lines[0], { t: 25, e: "ledger" });
  assert.equal(addLine(emptySession(true), "page", 1e9).lines[0].t, MOST_SECONDS);
  assert.equal(addLine(emptySession(true), "page", -5).lines[0].t, 0);
  assert.deepEqual(addLine(emptySession(false), "page", 1).lines, [], "off: unchanged");
});

test("a kept log is checked: no text beyond a fixed name, no extra fields, nothing unknown", () => {
  const ok = { ...emptySession(true), lines: [{ t: 1, e: "page" }] };
  assert.deepEqual(checkSession(ok), ok);
  for (const bad of [{ ...ok, lines: [{ t: 1, e: "France" }] }, { ...ok, lines: [{ t: 1.5, e: "page" }] }, { ...ok, on: 1 }, { ...ok, format: "x" }, { ...ok, lines: Array(MOST + 1).fill({ t: 1, e: "page" }) }]) assert.equal(checkSession(bad), null);
  assert.deepEqual(checkSession({ ...ok, who: "Sam", lines: [{ t: 1, e: "page", text: "hello" }] }), ok, "extra fields are dropped");
  // every name is a short fixed word with plain words for the file; none can carry what was typed
  for (const [k, words] of Object.entries(EVENTS)) { assert.match(k, /^[a-z-]{3,14}$/); assert.ok(words.length < 60); }
});

test("the file the owner saves holds the lines, the version and the day; its text reads plainly", () => {
  const f = sessionFile({ ...emptySession(true), lines: [{ t: 0, e: "page" }, { t: 3725, e: "saved" }] }, new Date(2026, 11, 4), "0.12.0-beta.2");
  assert.deepEqual(f, { format: "overture-session-log", version: 1, app: "0.12.0-beta.2", made: "2026-12-04", lines: [{ t: 0, e: "page" }, { t: 3725, e: "saved" }] });
  assert.equal(clock(65), "1:05"); assert.equal(clock(3725), "1:02:05");
  assert.match(sessionText(f), /2 lines\. Times are since Capo's page opened\.\n\n {3}0:00 {2}Capo's page opened\n1:02:05 {2}the game saved to a file$/);
});

test("Capo's hooks name only fixed events, and the switch is read once when the page starts", () => {
  const game = src("site/game.js");
  const named = [...game.matchAll(/\bnote\("([^"]+)"\)/g)].map((m) => m[1]);
  assert.ok(named.length >= 10, "about ten hooks");
  for (const n of named) assert.ok(Object.hasOwn(EVENTS, n), n);
  for (const e of ["page", "scenario", "country", "advance", "card", "why", "help", "saved", "error"]) assert.ok(named.includes(e), e);
  assert.equal([...game.matchAll(/note\(r\.kind === "none" \? "typed-not" : "typed"\)/g)].length, 2, "a typed action, understood or not, never its words");
  assert.match(game, /note\(\{ ledger: "ledger", chats: "chats", advisors: "advisers" \}\[which\]\)/);
  assert.equal([...game.matchAll(/sessionNoter\(/g)].length, 1);
  // a call to note never carries a variable's text: only a fixed word, a choice between two, or the sheet map above
  for (const m of game.matchAll(/\bnote\(([^)]*)\)/g)) assert.match(m[1], /^(?:"[a-z-]+"|r\.kind === "none" \? "typed-not" : "typed"|\{ ledger[^}]*\}\[which\])$/, m[0]);
});
