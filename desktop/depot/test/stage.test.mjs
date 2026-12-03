// SPDX-License-Identifier: AGPL-3.0-or-later
// The depot on disk (desktop/depot/stage.js): stage, check, switch last, resume, fall back after two failed starts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { install, noteGoodStart, noteStart, prune, readCurrent, readLearnedKeys, versionDir } from "../stage.js";
import { CHUNK } from "../verify.js";
import { bytes, fetcher, files, keyPair, release, tempDir } from "./fixtures.mjs";

const exists = (p) => stat(p).then(() => true, () => false);

async function setup(t) {
  const dir = await tempDir(t);
  const root = path.join(dir, "depot");
  const a = await keyPair(dir, "a");
  const v1 = await release(dir, { version: "1.0.0", key: a });
  return { dir, root, a, v1 };
}

const put = (root, rel, key, extra = {}) =>
  install(root, { ...rel, keys: [key.pub], channel: "stable", shell: "0.1.0", fetchChunk: fetcher(rel), ...extra });

async function sameFiles(root, rel) {
  for (const [p, b] of Object.entries(rel.fileMap))
    assert.deepEqual(await readFile(path.join(versionDir(root, rel.manifest.version), ...p.split("/"))), b, p);
}

test("a first install stages, checks and switches", async (t) => {
  const { root, a, v1 } = await setup(t);
  assert.equal(await readCurrent(root), null);
  const r = await put(root, v1, a);
  assert.equal(r.ok, true, r.why);
  assert.equal(r.fetched, 5); // three chunks of big.bin, one each for small.txt and map.json, none for empty.dat
  assert.deepEqual(await readCurrent(root), { version: "1.0.0", previous: null, tries: 0, bad: [] });
  await sameFiles(root, v1);
  assert.deepEqual(await readFile(path.join(versionDir(root, "1.0.0"), ".depot", "head.json")), v1.headBytes);
  assert.equal(await exists(path.join(root, "versions", "1.0.0.partial")), false);
});

test("stage then switch: current is untouched until the last step", async (t) => {
  const { dir, root, a, v1 } = await setup(t);
  await put(root, v1, a);
  const before = await readFile(path.join(root, "current"));
  const v2 = await release(dir, { version: "1.1.0", key: a, fileMap: files(2) });
  const seen = [];
  const r = await put(root, v2, a, {
    onStep: async (s) => {
      const now = await readFile(path.join(root, "current"));
      seen.push([s, now.equals(before)]);
    },
  });
  assert.equal(r.ok, true, r.why);
  assert.deepEqual(seen, [["staged", true], ["checked", true], ["renamed", true], ["switched", false]]);
  assert.deepEqual(await readCurrent(root), { version: "1.1.0", previous: "1.0.0", tries: 0, bad: [] });
  await sameFiles(root, v1); // the previous version is kept
  await sameFiles(root, v2);
});

test("only changed chunks are fetched; the rest come from the version installed", async (t) => {
  const { dir, root, a, v1 } = await setup(t);
  await put(root, v1, a);
  const big = Buffer.from(v1.fileMap["pack/big.bin"]);
  big[CHUNK + 5] ^= 0xff; // change chunk 1 only
  const v2 = await release(dir, { version: "1.1.0", key: a, fileMap: { ...v1.fileMap, "pack/big.bin": big } });
  const r = await put(root, v2, a);
  assert.equal(r.ok, true, r.why);
  assert.equal(r.fetched, 1);
  assert.equal(r.reused, 4);
  await sameFiles(root, v2);
});

test("a crash mid-stage leaves the old version current, and the next try resumes", async (t) => {
  const { dir, root, a, v1 } = await setup(t);
  await put(root, v1, a);
  const before = await readFile(path.join(root, "current"));
  const fresh = { "pack/big.bin": bytes(CHUNK * 2 + 99, 9), "pack/small.txt": Buffer.from("new\n") };
  const v2 = await release(dir, { version: "1.1.0", key: a, fileMap: fresh });
  const broken = fetcher(v2, { fail: (e, i, calls) => calls === 3 });
  const r = await put(root, v2, a, { fetchChunk: broken });
  assert.equal(r.ok, false);
  assert.match(r.why, /staging stopped: connection lost/);
  assert.deepEqual(await readFile(path.join(root, "current")), before);
  assert.equal(await exists(versionDir(root, "1.1.0")), false);
  assert.equal(await exists(path.join(root, "versions", "1.1.0.partial")), true);
  await sameFiles(root, v1);

  const again = fetcher(v2);
  const r2 = await put(root, v2, a, { fetchChunk: again });
  assert.equal(r2.ok, true, r2.why);
  assert.equal(r2.kept, 2); // the two chunks fetched before the crash
  assert.equal(again.calls, 2);
  await sameFiles(root, v2);
  // Files of 1.0.0 that 1.1.0 does not list are not in 1.1.0.
  assert.equal(await exists(path.join(versionDir(root, "1.1.0"), "empty.dat")), false);
});

test("a damaged chunk from the network stops the install", async (t) => {
  const { dir, root, a, v1 } = await setup(t);
  await put(root, v1, a);
  const before = await readFile(path.join(root, "current"));
  const v2 = await release(dir, { version: "1.1.0", key: a, fileMap: files(2) });
  const liar = async (entry, i) => {
    const b = Buffer.from(await fetcher(v2)(entry, i));
    if (entry.path === "pack/small.txt") b[0] ^= 1;
    return b;
  };
  const r = await put(root, v2, a, { fetchChunk: liar });
  assert.equal(r.ok, false);
  assert.match(r.why, /chunk 0 of pack\/small\.txt is damaged/);
  assert.deepEqual(await readFile(path.join(root, "current")), before);
});

test("a stray or damaged file in the partial folder is set right", async (t) => {
  const { dir, root, a, v1 } = await setup(t);
  await put(root, v1, a);
  const v2 = await release(dir, { version: "1.1.0", key: a, fileMap: files(2) });
  const part = path.join(root, "versions", "1.1.0.partial");
  await put(root, v2, a, { fetchChunk: fetcher(v2, { fail: (e) => e.path === "pack/small.txt" }) });
  await writeFile(path.join(part, "stray.exe"), "x");
  await writeFile(path.join(part, "pack", "small.txt"), "small 2\nand more bytes");
  const r = await put(root, v2, a);
  assert.equal(r.ok, true, r.why);
  assert.deepEqual((await readdir(versionDir(root, "1.1.0"))).sort(), [".depot", "empty.dat", "maps", "pack"]);
  await sameFiles(root, v2);
});

test("install refuses a version going down, a bad signature, and a tampered manifest", async (t) => {
  const { dir, root, a, v1 } = await setup(t);
  const v2 = await release(dir, { version: "1.1.0", key: a, fileMap: files(2) });
  await put(root, v2, a);
  const before = await readFile(path.join(root, "current"));
  let r = await put(root, v1, a);
  assert.match(r.why, /would go down from 1\.1\.0 to 1\.0\.0/);
  const b = await keyPair(dir, "b");
  const v3 = await release(dir, { version: "1.2.0", key: b });
  r = await put(root, v3, a);
  assert.match(r.why, /signature does not match/);
  const v4 = await release(dir, { version: "1.3.0", key: a });
  r = await put(root, v4, a, { manifestBytes: Buffer.concat([v4.manifestBytes, Buffer.from(" ")]) });
  assert.match(r.why, /manifest SHA-256/);
  assert.deepEqual(await readFile(path.join(root, "current")), before);
});

test("key rotation: a key named by a signed head is trusted from then on", async (t) => {
  const { dir, root, a, v1 } = await setup(t);
  const b = await keyPair(dir, "b");
  const early = await release(dir, { version: "1.1.0", key: b });
  assert.match((await put(root, early, a)).why, /signature does not match/);
  const turn = await release(dir, { version: "1.0.0", key: a, nextKey: b.pub, fileMap: v1.fileMap });
  assert.equal((await put(root, turn, a)).ok, true);
  assert.deepEqual(await readLearnedKeys(root), [b.pub]);
  const r = await put(root, early, a); // still shipped with key a only
  assert.equal(r.ok, true, r.why);
  assert.equal((await readCurrent(root)).version, "1.1.0");
});

test("two failed starts roll back to the previous version", async (t) => {
  const { dir, root, a, v1 } = await setup(t);
  await put(root, v1, a);
  assert.deepEqual(await noteStart(root), { version: "1.0.0", rolledBack: false });
  await noteGoodStart(root);
  const v2 = await release(dir, { version: "1.1.0", key: a, fileMap: files(2) });
  await put(root, v2, a);

  assert.deepEqual(await noteStart(root), { version: "1.1.0", rolledBack: false }); // fails
  assert.deepEqual(await noteStart(root), { version: "1.1.0", rolledBack: false }); // fails again
  assert.deepEqual(await noteStart(root), { version: "1.0.0", rolledBack: true, from: "1.1.0" });
  assert.deepEqual(await readCurrent(root), { version: "1.0.0", previous: null, tries: 1, bad: ["1.1.0"] });
  await noteGoodStart(root);
  assert.equal((await readCurrent(root)).tries, 0);

  // The version that failed is not installed again; a newer one is.
  assert.match((await put(root, v2, a)).why, /failed to start twice/);
  const v3 = await release(dir, { version: "1.2.0", key: a, fileMap: files(3) });
  assert.equal((await put(root, v3, a)).ok, true);
  assert.deepEqual(await prune(root), ["1.1.0"]);
  assert.equal(await exists(versionDir(root, "1.0.0")), true);
});

test("one failed start, then a good one, does not roll back", async (t) => {
  const { dir, root, a, v1 } = await setup(t);
  await put(root, v1, a);
  const v2 = await release(dir, { version: "1.1.0", key: a, fileMap: files(2) });
  await put(root, v2, a);
  await noteStart(root);
  await noteStart(root);
  await noteGoodStart(root);
  assert.deepEqual(await noteStart(root), { version: "1.1.0", rolledBack: false });
});

test("with no previous version, failed starts keep the only version", async (t) => {
  const { root, a, v1 } = await setup(t);
  await put(root, v1, a);
  for (let i = 0; i < 4; i++) assert.equal((await noteStart(root)).version, "1.0.0");
});
