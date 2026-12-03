// SPDX-License-Identifier: AGPL-3.0-or-later
// The depot's checks (desktop/depot/verify.js): heads, manifests, chunks, files, paths.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHUNK, checkChunk, checkFile, checkHead, checkManifest, safePath, sha256 } from "../verify.js";
import { makeHead, signHead } from "../tools/sign.mjs";
import { keyPair, release, tempDir } from "./fixtures.mjs";

const refused = (r, pattern) => {
  assert.equal(r.ok, false);
  assert.match(r.why, pattern);
};

async function setup(t) {
  const dir = await tempDir(t);
  const a = await keyPair(dir, "a");
  const b = await keyPair(dir, "b");
  const rel = await release(dir, { version: "1.2.0", key: a });
  return { dir, a, b, rel };
}

test("a good head and manifest pass", async (t) => {
  const { a, rel } = await setup(t);
  const h = checkHead(rel.headBytes, rel.sigBytes, [a.pub], { channel: "stable", shell: "0.1.0", installed: "1.1.9" });
  assert.equal(h.ok, true, h.why);
  assert.equal(h.head.version, "1.2.0");
  assert.equal(h.key, a.pub);
  const m = checkManifest(rel.manifestBytes, h.head);
  assert.equal(m.ok, true, m.why);
  assert.equal(m.manifest.files.length, 4);
  const big = m.manifest.files.find((e) => e.path === "pack/big.bin");
  assert.equal(big.chunks.length, 3);
});

test("a wrong signature is refused", async (t) => {
  const { a, rel } = await setup(t);
  const sig = Buffer.from(rel.sigBytes);
  sig[10] ^= 1;
  refused(checkHead(rel.headBytes, sig, [a.pub]), /signature does not match/);
  refused(checkHead(rel.headBytes, sig.subarray(0, 63), [a.pub]), /not 64 bytes/);
});

test("a head signed by a key we do not trust is refused", async (t) => {
  const { b, rel } = await setup(t);
  refused(checkHead(rel.headBytes, rel.sigBytes, [b.pub]), /signature does not match any trusted key/);
  refused(checkHead(rel.headBytes, rel.sigBytes, []), /no public keys/);
  refused(checkHead(rel.headBytes, rel.sigBytes, ["not a key"]), /signature does not match/);
});

test("a tampered head is refused", async (t) => {
  const { a, rel } = await setup(t);
  const bent = Buffer.from(rel.headBytes.toString("utf8").replace('"1.2.0"', '"9.2.0"'));
  assert.notDeepEqual(bent, rel.headBytes);
  refused(checkHead(bent, rel.sigBytes, [a.pub]), /signature does not match/);
});

test("a tampered manifest is refused", async (t) => {
  const { a, rel } = await setup(t);
  const { head } = checkHead(rel.headBytes, rel.sigBytes, [a.pub]);
  const m = JSON.parse(rel.manifestBytes);
  m.files[0].size += 1;
  refused(checkManifest(Buffer.from(JSON.stringify(m)), head), /manifest SHA-256 does not match the head/);
});

test("a signed manifest that breaks a rule is still refused", async (t) => {
  const { a, rel } = await setup(t);
  const sign = (m) => {
    const mb = Buffer.from(JSON.stringify(m));
    const hb = makeHead(mb, { channel: "stable", minShell: "0.1.0" });
    const h = checkHead(hb, signHead(hb, a.pem), [a.pub]);
    assert.equal(h.ok, true, h.why);
    return checkManifest(mb, h.head);
  };
  const base = () => JSON.parse(rel.manifestBytes);
  let m = base();
  m.files[0].path = "../escape";
  refused(sign(m), /goes up/);
  m = base();
  m.files.push({ ...m.files[0], path: m.files[0].path.toUpperCase() });
  refused(sign(m), /listed twice/);
  m = base();
  m.files.find((e) => e.path === "pack/big.bin").chunks.pop();
  refused(sign(m), /chunks, its size needs/);
  m = base();
  m.chunkSize = 1024;
  refused(sign(m), /chunkSize/);
  m = base();
  m.files.push({ path: "pack/small.txt/inner", size: 0, sha256: sha256(Buffer.alloc(0)), chunks: [] });
  refused(sign(m), /under a file/);
});

test("a damaged chunk is refused", async (t) => {
  const { rel } = await setup(t);
  const entry = rel.manifest.files.find((e) => e.path === "pack/big.bin");
  const whole = rel.fileMap["pack/big.bin"];
  const c1 = Buffer.from(whole.subarray(CHUNK, 2 * CHUNK));
  assert.equal(checkChunk(c1, entry, 1).ok, true);
  const last = whole.subarray(2 * CHUNK);
  assert.equal(checkChunk(last, entry, 2).ok, true);
  c1[100] ^= 0xff;
  refused(checkChunk(c1, entry, 1), /chunk 1 of pack\/big\.bin is damaged/);
  refused(checkChunk(c1.subarray(1), entry, 1), /bytes, not/);
  refused(checkChunk(last, entry, 3), /not in/);
  refused(checkChunk("text", entry, 0), /not bytes/);
});

test("a damaged file is refused", async (t) => {
  const { rel } = await setup(t);
  const entry = rel.manifest.files.find((e) => e.path === "pack/small.txt");
  const good = rel.fileMap["pack/small.txt"];
  assert.equal(checkFile(good, entry).ok, true);
  const bad = Buffer.from(good);
  bad[0] ^= 1;
  refused(checkFile(bad, entry), /pack\/small\.txt is damaged/);
  refused(checkFile(Buffer.concat([good, Buffer.from("x")]), entry), /bytes, not/);
  const empty = rel.manifest.files.find((e) => e.path === "empty.dat");
  assert.equal(checkFile(Buffer.alloc(0), empty).ok, true);
});

test("bad paths are refused, each with a reason", () => {
  refused(safePath("../x"), /goes up/);
  refused(safePath("a/../../x"), /goes up/);
  refused(safePath("C:\\x"), /backslash/);
  refused(safePath("C:/x"), /drive letter/);
  refused(safePath(".git/x"), /dotfile/);
  refused(safePath("a/.env"), /dotfile/);
  refused(safePath("a\\b"), /backslash/);
  refused(safePath("/etc/x"), /not relative/);
  refused(safePath("a//b"), /empty part/);
  refused(safePath("a/./b"), /dotfile/);
  refused(safePath("a/b:stream"), /not allowed/);
  refused(safePath("aux.txt"), /device name/);
  refused(safePath("a/b."), /ending in a dot/);
  refused(safePath(""), /empty/);
  refused(safePath(7), /not a string/);
  for (const p of ["a", "pack/big.bin", "maps/one/map.json", "a.b/c-d_e f.txt"]) assert.equal(safePath(p).ok, true, p);
});

test("a version going down is refused unless the signed head allows it", async (t) => {
  const { dir, a } = await setup(t);
  const old = await release(dir, { version: "1.0.0", key: a });
  refused(checkHead(old.headBytes, old.sigBytes, [a.pub], { installed: "1.2.0" }), /would go down from 1\.2\.0 to 1\.0\.0/);
  refused(checkHead(old.headBytes, old.sigBytes, [a.pub], { installed: "1.0.1" }), /go down/);
  assert.equal(checkHead(old.headBytes, old.sigBytes, [a.pub], { installed: "1.0.0" }).ok, true);
  const back = await release(dir, { version: "1.0.0", key: a, allowDown: true, channel: "stable" });
  assert.equal(checkHead(back.headBytes, back.sigBytes, [a.pub], { installed: "1.2.0" }).ok, true);
  // Adding allowDown to a head after signing breaks the signature.
  const forged = Buffer.from(old.headBytes.toString("utf8").replace("{", '{"allowDown":true,'));
  refused(checkHead(forged, old.sigBytes, [a.pub], { installed: "1.2.0" }), /signature/);
});

test("channel and shell version are checked", async (t) => {
  const { dir, a, rel } = await setup(t);
  refused(checkHead(rel.headBytes, rel.sigBytes, [a.pub], { channel: "beta" }), /channel stable, not beta/);
  const needy = await release(dir, { version: "2.0.0", key: a, minShell: "0.3.0" });
  refused(checkHead(needy.headBytes, needy.sigBytes, [a.pub], { shell: "0.2.9" }), /needs shell 0\.3\.0/);
  assert.equal(checkHead(needy.headBytes, needy.sigBytes, [a.pub], { shell: "0.10.0" }).ok, true);
});

test("key rotation: a head signed by the current key names the next", async (t) => {
  const { dir, a, b } = await setup(t);
  const turn = await release(dir, { version: "1.3.0", key: a, nextKey: b.pub });
  const h = checkHead(turn.headBytes, turn.sigBytes, [a.pub]);
  assert.equal(h.ok, true, h.why);
  assert.equal(h.head.nextKey, b.pub);
  const after = await release(dir, { version: "1.4.0", key: b });
  refused(checkHead(after.headBytes, after.sigBytes, [a.pub]), /signature does not match/);
  assert.equal(checkHead(after.headBytes, after.sigBytes, [a.pub, h.head.nextKey]).ok, true);
  const junk = makeHead(turn.manifestBytes, { channel: "stable", minShell: "0.1.0", nextKey: "zz" });
  refused(checkHead(junk, signHead(junk, a.pem), [a.pub]), /nextKey/);
});

test("bad input never throws", () => {
  for (const x of [undefined, null, 1, "s", {}, [], Buffer.alloc(0)]) {
    assert.equal(checkHead(x, x, x).ok, false);
    assert.equal(checkHead(Buffer.from("{}"), Buffer.alloc(64), [x]).ok, false);
    assert.equal(checkManifest(x, x).ok, false);
    assert.equal(checkManifest(Buffer.from("[]"), { manifest: sha256(Buffer.from("[]")) }).ok, false);
    assert.equal(checkChunk(x, x, x).ok, false);
    assert.equal(checkFile(x, x).ok, false);
    if (typeof x !== "string") assert.equal(safePath(x).ok, false);
  }
});
