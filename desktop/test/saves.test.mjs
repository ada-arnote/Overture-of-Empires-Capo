// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests for desktop/saves.js: the saves folder behind bridge.saves. Run with: node --test desktop/test/
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createSaves, cleanName, MAX_BYTES } from "../saves.js";

async function fresh(t) {
  const root = await mkdtemp(path.join(tmpdir(), "oe-saves-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return { root, saves: createSaves(root) };
}

test("write then read gives the same data back", async (t) => {
  const { saves } = await fresh(t);
  const data = { player: "rome", turn: 7, list: [1, 2, { a: null }], text: "é ✓" };
  const { id } = await saves.write("story", "Rome turn 7", data);
  assert.equal(id, "story/Rome-turn-7.json");
  assert.deepEqual(await saves.read(id), data);
  const [one] = await saves.list("story");
  assert.equal(one.id, id);
  assert.equal(one.name, "Rome-turn-7");
  assert.ok(one.size > 0 && one.when > 0);
});

test("overwriting a name keeps one file with the new data", async (t) => {
  const { saves } = await fresh(t);
  await saves.write("table", "game", { v: 1 });
  const { id } = await saves.write("table", "game", { v: 2 });
  assert.deepEqual(await saves.read(id), { v: 2 });
  assert.deepEqual(await readdir(path.join(saves.savesDir, "table")), ["game.json"]);
});

test("list is newest first and only for that kind", async (t) => {
  const { saves } = await fresh(t);
  assert.deepEqual(await saves.list("ledger"), []);
  await saves.write("campaign", "old", 1);
  await new Promise((r) => setTimeout(r, 30));
  await saves.write("campaign", "new", 2);
  await saves.write("ledger", "other", 3);
  assert.deepEqual((await saves.list("campaign")).map((s) => s.name), ["new", "old"]);
});

test("a crash mid-write leaves the old file whole", async (t) => {
  const { saves } = await fresh(t);
  const { id } = await saves.write("story", "keep", { turn: 3 });
  // What a crash before the rename leaves behind: a half-written temp file next to the save.
  const dir = path.join(saves.savesDir, "story");
  await writeFile(path.join(dir, ".keep.abc123.tmp"), '{"turn": 4, "half');
  assert.deepEqual(await saves.read(id), { turn: 3 });
  assert.deepEqual((await saves.list("story")).map((s) => s.id), [id]);
  // The next write still works and the stray temp file is not read as a save.
  await saves.write("story", "keep", { turn: 5 });
  assert.deepEqual(await saves.read(id), { turn: 5 });
});

test("a damaged file reads as { error } and stays on disk", async (t) => {
  const { saves } = await fresh(t);
  const { id } = await saves.write("scenario", "broken", { ok: true });
  const file = path.join(saves.savesDir, "scenario", "broken.json");
  await writeFile(file, "{ not json");
  const got = await saves.read(id);
  assert.equal(typeof got.error, "string");
  assert.equal(await readFile(file, "utf8"), "{ not json");
  assert.deepEqual(await saves.read("scenario/missing.json"), { error: "not found" });
});

test("remove moves the save to the bin", async (t) => {
  const { saves } = await fresh(t);
  const { id } = await saves.write("table", "gone", { x: 1 });
  assert.deepEqual(await saves.remove(id), { ok: true });
  assert.deepEqual(await saves.list("table"), []);
  const binned = await readdir(path.join(saves.binDir, "table"));
  assert.equal(binned.length, 1);
  assert.match(binned[0], /-gone\.json$/);
  assert.deepEqual(JSON.parse(await readFile(path.join(saves.binDir, "table", binned[0]), "utf8")), { x: 1 });
  assert.equal((await saves.remove(id)).ok, false);
});

test("names are stripped to letters, digits and dashes and capped", () => {
  assert.equal(cleanName("  Rome: turn 7! "), "Rome-turn-7");
  assert.equal(cleanName("../../etc/passwd"), "etc-passwd");
  assert.equal(cleanName("a".repeat(200)).length, 64);
});

test("bad kinds, names and ids are refused", async (t) => {
  const { saves } = await fresh(t);
  for (const kind of ["", "saves", "../story", "Story", "constructor", null, 3]) {
    await assert.rejects(saves.write(kind, "x", {}), /refused/);
    await assert.rejects(saves.list(kind), /refused/);
  }
  for (const name of ["", "!!!", "...", null, {}]) await assert.rejects(saves.write("story", name, {}), /refused/);
  const ids = ["story/../x.json", "../story/x.json", "story\\x.json", "story/x.json/..", "story/.x.json", "story/x.txt",
    "nope/x.json", "story/x", "story/a/b.json", "C:/x.json", "/story/x.json", "story/" + "a".repeat(65) + ".json", null, 5];
  for (const id of ids) {
    await assert.rejects(saves.read(id), /refused/, String(id));
    await assert.rejects(saves.remove(id), /refused/, String(id));
  }
  await assert.rejects(saves.write("story", "x", () => 1), /refused/);
  await assert.rejects(saves.write("story", "x", undefined), /refused/);
  const loop = {}; loop.self = loop;
  await assert.rejects(saves.write("story", "x", loop), /refused/);
  assert.throws(() => createSaves("relative/path"));
});

test("saves over 2 MB are refused and nothing is written", async (t) => {
  const { saves } = await fresh(t);
  await assert.rejects(saves.write("story", "big", "x".repeat(MAX_BYTES)), /2 MB/); // plus two quotes
  assert.deepEqual(await saves.list("story"), []);
  const { id } = await saves.write("story", "fits", "x".repeat(MAX_BYTES - 2));
  assert.equal((await saves.read(id)).length, MAX_BYTES - 2);
});

test("sweep removes temp files a killed write left, once they are an hour old, and nothing else", async (t) => {
  const { root, saves } = await fresh(t);
  await saves.write("story", "kept", { a: 1 });
  const dir = path.join(saves.savesDir, "story");
  await writeFile(path.join(dir, ".kept.0123456789ab.tmp"), "half a save");
  await writeFile(path.join(dir, ".other.json"), "not ours");
  assert.equal(await saves.sweep(Date.now(), 60 * 60 * 1000), 0, "a fresh temp file stays: a write may still be running");
  assert.equal(await saves.sweep(Date.now() + 2 * 60 * 60 * 1000), 1);
  assert.deepEqual((await readdir(dir)).sort(), [".other.json", "kept.json"]);
  assert.deepEqual(await saves.read("story/kept.json"), { a: 1 });
  void root;
});
