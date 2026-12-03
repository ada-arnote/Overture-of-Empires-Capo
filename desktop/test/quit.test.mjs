// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests for desktop/quit.js: a quit waits for saves being written, but never past its deadline.
// Run with: node --test "desktop/test/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createQuit } from "../quit.js";
import { createSaves } from "../saves.js";

const later = (ms, v) => new Promise((ok) => setTimeout(() => ok(v), ms));

test("leave waits for a write in progress, then goes once", async () => {
  let went = 0, done = false;
  const q = createQuit({ go: () => { went++; }, deadline: 5000 });
  q.track(later(80).then(() => { done = true; }));
  assert.equal(q.busy, 1);
  const a = q.leave(), b = q.leave();
  assert.equal(a, b, "a second leave is the same one");
  assert.deepEqual(await a, { left: 0 });
  assert.equal(done, true, "the write finished before the app went");
  assert.equal(went, 1);
  assert.equal(q.busy, 0);
});

test("leave runs its steps and waits for them; a step that fails does not stop it", async () => {
  const seen = [];
  const q = createQuit({ go: () => seen.push("go"), deadline: 5000 });
  await q.leave([async () => { await later(30); seen.push("stopped"); }, () => { throw new Error("no"); }, () => seen.push("flushed")]);
  assert.deepEqual(seen, ["flushed", "stopped", "go"]);
});

test("a write that starts while leaving is waited for too", async () => {
  let went = false, done = false;
  const q = createQuit({ go: () => { went = true; }, deadline: 5000 });
  q.track(later(40));
  const left = q.leave();
  q.track(later(120).then(() => { done = true; }));
  await left;
  assert.equal(done, true);
  assert.equal(went, true);
});

test("a write that hangs does not hold the quit past the deadline", async () => {
  let went = false;
  const q = createQuit({ go: () => { went = true; }, deadline: 150 });
  q.track(new Promise(() => {})); // never settles
  const t0 = Date.now();
  assert.deepEqual(await q.leave([() => new Promise(() => {})]), { left: 1 });
  assert.ok(went);
  assert.ok(Date.now() - t0 < 1000, `took ${Date.now() - t0} ms`);
  assert.ok(q.leaving);
});

test("a failed write is let go, and track hands back the same promise", async () => {
  const q = createQuit({ go: () => {}, deadline: 5000 });
  const p = Promise.reject(new Error("disk full"));
  assert.equal(q.track(p), p);
  await assert.rejects(p, /disk full/);
  assert.deepEqual(await q.leave(), { left: 0 });
});

test("a save cut off by the quit leaves the old file whole", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "oe-quit-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const saves = createSaves(root);
  await saves.write("story", "game", { turn: 1 });
  const file = path.join(saves.savesDir, "story", "game.json"), before = await readFile(file, "utf8");
  // A save the quit does not wait for: whatever moment the app ends at, the file is the old one or the new one.
  const q = createQuit({ go: () => {}, deadline: 0 });
  q.track(saves.write("story", "game", { turn: 2, big: "x".repeat(1500000) }));
  await q.leave();
  const now = await readFile(file, "utf8");
  assert.ok(now === before || JSON.parse(now).turn === 2, "never a part-written save");
  // A stray temp file from a write cut short is not a save.
  await writeFile(path.join(saves.savesDir, "story", ".game.abc.tmp"), "{\"tur");
  assert.deepEqual((await saves.list("story")).map((s) => s.name), ["game"]);
  assert.ok((await readdir(path.join(saves.savesDir, "story"))).includes("game.json"));
});
