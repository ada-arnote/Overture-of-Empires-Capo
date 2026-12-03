// SPDX-License-Identifier: AGPL-3.0-or-later
// The depot on disk (desktop/depot/stage.js): stage, check, switch last, resume, fall back after two failed starts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { LOCK_STALE, install, noteGoodStart, noteStart, prune, readCurrent, readLearnedKeys, versionDir } from "../stage.js";
import { CHUNK } from "../verify.js";
import { bytes, fetcher, files, keyPair, release, tempDir } from "./fixtures.mjs";

const exists = (p) => stat(p).then(() => true, () => false);
const issuedOf = (rel) => JSON.parse(rel.headBytes).issued;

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
  assert.deepEqual(await readCurrent(root), { version: "1.0.0", previous: null, tries: 0, bad: [], issued: issuedOf(v1) });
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
  assert.deepEqual(await readCurrent(root), { version: "1.1.0", previous: "1.0.0", tries: 0, bad: [], issued: issuedOf(v2) });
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
  // One issued time for both heads: on a slow run a second can pass between them, and a head issued before the
  // newest one accepted is refused, rightly.
  const now = Date.now();
  const early = await release(dir, { version: "1.1.0", key: b, now });
  assert.match((await put(root, early, a)).why, /signature does not match/);
  const turn = await release(dir, { version: "1.0.0", key: a, nextKey: b.pub, fileMap: v1.fileMap, now });
  assert.equal((await put(root, turn, a)).ok, true);
  assert.deepEqual(await readLearnedKeys(root, [a.pub]), [b.pub]);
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
  assert.deepEqual(await readCurrent(root), { version: "1.0.0", previous: null, tries: 1, bad: ["1.1.0"], issued: issuedOf(v2) });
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

test("with no previous version, two failed starts point to no version and mark it bad", async (t) => {
  const { dir, root, a, v1 } = await setup(t);
  await put(root, v1, a);
  // A version gets exactly two starts; the third falls back.
  assert.deepEqual(await noteStart(root), { version: "1.0.0", rolledBack: false }); // fails
  assert.deepEqual(await noteStart(root), { version: "1.0.0", rolledBack: false }); // fails again
  assert.deepEqual(await noteStart(root), { version: null, rolledBack: true, from: "1.0.0" });
  assert.deepEqual(await readCurrent(root), { version: null, previous: null, tries: 0, bad: ["1.0.0"], issued: issuedOf(v1) });
  // Later starts and good starts leave it as it is.
  assert.deepEqual(await noteStart(root), { version: null, rolledBack: false });
  await noteGoodStart(root);
  assert.deepEqual(await readCurrent(root), { version: null, previous: null, tries: 0, bad: ["1.0.0"], issued: issuedOf(v1) });
  // Not installed again; a newer version is, with nothing before it to go back to.
  assert.match((await put(root, v1, a)).why, /failed to start twice/);
  const v2 = await release(dir, { version: "1.1.0", key: a, fileMap: files(2) });
  const r = await put(root, v2, a);
  assert.equal(r.ok, true, r.why);
  assert.deepEqual(await readCurrent(root), { version: "1.1.0", previous: null, tries: 0, bad: ["1.0.0"], issued: issuedOf(v2) });
  assert.deepEqual(await prune(root), ["1.0.0"]);
});

test("a previous version no longer on disk falls back to no version", async (t) => {
  const { dir, root, a, v1 } = await setup(t);
  await put(root, v1, a);
  const v2 = await release(dir, { version: "1.1.0", key: a, fileMap: files(2) });
  await put(root, v2, a);
  await rm(versionDir(root, "1.0.0"), { recursive: true });
  await noteStart(root);
  await noteStart(root);
  assert.deepEqual(await noteStart(root), { version: null, rolledBack: true, from: "1.1.0" });
  assert.deepEqual((await readCurrent(root)).bad, ["1.1.0"]);
});

test("a pointer with a version that is not one is nothing installed", async (t) => {
  const { root } = await setup(t);
  await mkdir(root, { recursive: true });
  await writeFile(path.join(root, "current"), JSON.stringify({ version: "x", bad: ["1.0.0"] }));
  assert.equal(await readCurrent(root), null);
  await writeFile(path.join(root, "current"), JSON.stringify({ version: null, previous: "1.0.0", tries: 5, bad: ["1.0.0", "y"] }));
  assert.deepEqual(await readCurrent(root), { version: null, previous: null, tries: 0, bad: ["1.0.0"], issued: null });
});

const DAY = 24 * 60 * 60 * 1000;

test("an expired head is refused and the installed version keeps running", async (t) => {
  const { dir, root, a, v1 } = await setup(t);
  await put(root, v1, a);
  const before = await readFile(path.join(root, "current"));
  const v2 = await release(dir, { version: "1.1.0", key: a, fileMap: files(2), now: Date.now() - 40 * DAY });
  const r = await put(root, v2, a);
  assert.equal(r.ok, false);
  assert.match(r.why, /head expired at/);
  assert.deepEqual(await readFile(path.join(root, "current")), before);
  assert.deepEqual(await noteStart(root), { version: "1.0.0", rolledBack: false });
  await sameFiles(root, v1);
  // A freshly signed head for the same version installs.
  const again = await release(dir, { version: "1.1.0", key: a, fileMap: files(2) });
  const ok = await put(root, again, a);
  assert.equal(ok.ok, true, ok.why);
});

test("a head issued before the newest head accepted is refused, even for a newer version", async (t) => {
  const { dir, root, a } = await setup(t);
  const now = Date.now();
  const v1 = await release(dir, { version: "1.0.0", key: a, now: now - DAY });
  await put(root, v1, a);
  // The owner re-signs 1.0.0 with a fresh life: accepted, nothing fetched, the newer issued time is kept.
  const fresh = await release(dir, { version: "1.0.0", key: a, now, fileMap: v1.fileMap });
  const r = await put(root, fresh, a);
  assert.equal(r.ok, true, r.why);
  assert.equal(r.fetched, 0);
  assert.equal((await readCurrent(root)).issued, issuedOf(fresh));
  // An older head, still in its life, held back by a mirror: refused.
  const stale = await release(dir, { version: "1.1.0", key: a, fileMap: files(2), now: now - 2 * DAY });
  assert.match((await put(root, stale, a)).why, /before the newest head already accepted/);
  assert.equal((await readCurrent(root)).version, "1.0.0");
  // Failed starts that roll back keep the issued time.
  const v2 = await release(dir, { version: "1.1.0", key: a, fileMap: files(2), now: now + 1000 });
  assert.equal((await put(root, v2, a)).ok, true);
  for (let i = 0; i < 3; i++) await noteStart(root);
  assert.equal((await readCurrent(root)).issued, issuedOf(v2));
});

test("learned keys are checked back to a shipped key on every read", async (t) => {
  const { dir, root, a, v1 } = await setup(t);
  const b = await keyPair(dir, "b");
  const c = await keyPair(dir, "c");
  const x = await keyPair(dir, "x");
  const toB = await release(dir, { version: "1.0.0", key: a, nextKey: b.pub, fileMap: v1.fileMap });
  assert.equal((await put(root, toB, a)).ok, true);
  const toC = await release(dir, { version: "1.1.0", key: b, nextKey: c.pub, fileMap: files(2) });
  assert.equal((await put(root, toC, a)).ok, true);
  assert.deepEqual(await readLearnedKeys(root, [a.pub]), [b.pub, c.pub]);
  // keys.json holds the signed records, not bare keys.
  const kept = JSON.parse(await readFile(path.join(root, "keys.json"), "utf8"));
  assert.equal(kept.rotations.length, 2);
  assert.deepEqual(Buffer.from(kept.rotations[0].head, "base64"), toB.headBytes);
  // Shipped with another key, none of the records count.
  assert.deepEqual(await readLearnedKeys(root, [x.pub]), []);

  // Anyone who can write keys.json tries to add key x: a bare key, an old-style list, a record x signed
  // itself, and a real record bent to name x. All are ignored; the good records still count, in any order.
  const selfSigned = await release(dir, { version: "1.2.0", key: x, nextKey: x.pub });
  const bent = Buffer.from(toB.headBytes.toString("utf8").replace(b.pub, x.pub));
  const forged = {
    learned: [x.pub],
    rotations: [
      x.pub,
      { head: selfSigned.headBytes.toString("base64"), sig: selfSigned.sigBytes.toString("base64") },
      { head: bent.toString("base64"), sig: kept.rotations[0].sig },
      kept.rotations[1],
      kept.rotations[0],
      null,
    ],
  };
  await writeFile(path.join(root, "keys.json"), JSON.stringify(forged));
  assert.deepEqual(await readLearnedKeys(root, [a.pub]), [b.pub, c.pub]);
  const byX = await release(dir, { version: "1.3.0", key: x, fileMap: files(3) });
  assert.match((await put(root, byX, a)).why, /signature does not match/);
  const byC = await release(dir, { version: "1.3.0", key: c, fileMap: files(3) });
  assert.equal((await put(root, byC, a)).ok, true);

  // A broken chain: without the record for b, the record b signed for c counts for nothing.
  await writeFile(path.join(root, "keys.json"), JSON.stringify({ rotations: [kept.rotations[1]] }));
  assert.deepEqual(await readLearnedKeys(root, [a.pub]), []);
});

test("a second install while one runs is refused, and the lock is let go after", async (t) => {
  const { dir, root, a, v1 } = await setup(t);
  await put(root, v1, a);
  const v2 = await release(dir, { version: "1.1.0", key: a, fileMap: files(2) });
  const v3 = await release(dir, { version: "1.2.0", key: a, fileMap: files(3) });
  let second;
  const first = await put(root, v2, a, {
    onStep: async (s) => {
      if (s === "staged") second = await put(root, v3, a);
    },
  });
  assert.equal(first.ok, true, first.why);
  assert.equal(second.ok, false);
  assert.match(second.why, new RegExp(`another install is running \\(process ${process.pid}, since `));
  assert.equal((await readCurrent(root)).version, "1.1.0");
  assert.equal(await exists(path.join(root, "install.lock")), false);
  // A refused install lets go of the lock too.
  const v4 = await release(dir, { version: "1.3.0", key: a, fileMap: files(4) });
  assert.equal((await put(root, v4, a, { fetchChunk: fetcher(v4, { fail: () => true }) })).ok, false);
  assert.equal(await exists(path.join(root, "install.lock")), false);
  assert.equal((await put(root, v3, a)).ok, true);
});

test("a stale lock is taken over: too old, or its process is gone", async (t) => {
  const { dir, root, a, v1 } = await setup(t);
  await put(root, v1, a);
  const lockPath = path.join(root, "install.lock");
  const hold = (l) => writeFile(lockPath, JSON.stringify({ token: "other", ...l }));

  await hold({ pid: process.pid, time: Date.now() });
  const v2 = await release(dir, { version: "1.1.0", key: a, fileMap: files(2) });
  assert.match((await put(root, v2, a)).why, /another install is running/);
  assert.equal(JSON.parse(await readFile(lockPath, "utf8")).token, "other");

  await hold({ pid: process.pid, time: Date.now() - LOCK_STALE - 1000 });
  assert.equal((await put(root, v2, a)).ok, true);
  assert.equal(await exists(lockPath), false);

  const gone = spawnSync(process.execPath, ["-e", ""]).pid;
  await hold({ pid: gone, time: Date.now() });
  const v3 = await release(dir, { version: "1.2.0", key: a, fileMap: files(3) });
  const r = await put(root, v3, a);
  assert.equal(r.ok, true, r.why);
});
