// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests for desktop/updates.js: the update check against a local fake channel, with throwaway keys from sign.mjs.
// Run with: node --test "desktop/test/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { CHUNK } from "../depot/verify.js";
import { readCurrent } from "../depot/stage.js";
import { keyPair, release, tempDir } from "../depot/test/fixtures.mjs";
import { CHANNEL_URL, channelBase, createUpdates } from "../updates.js";
import { UPDATE_KEYS } from "../keys/update-keys.js";

const URL0 = "https://updates.test/stable/";
const DAY = 24 * 60 * 60 * 1000;

/** A fake channel on 127.0.0.1. serve(rel) puts a release on it. fetch maps the https address onto it. */
async function channel(t) {
  let files = new Map();
  const server = createServer((req, res) => {
    const b = files.get(req.url);
    if (!b) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": "application/octet-stream" });
    res.end(b);
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  t.after(() => new Promise((ok) => server.close(ok)));
  const port = server.address().port, asked = [];
  const fetch = (url, opts) => {
    asked.push(url);
    assert.ok(url.startsWith(URL0), url);
    return globalThis.fetch(`http://127.0.0.1:${port}/${url.slice(URL0.length)}`, opts);
  };
  const serve = (rel, { sig = rel.sigBytes } = {}) => {
    files = new Map([["/head.json", rel.headBytes], ["/head.json.sig", sig], ["/manifest.json", rel.manifestBytes]]);
    for (const e of rel.manifest.files) {
      const all = rel.fileMap[e.path];
      e.chunks.forEach((h, i) => files.set(`/chunks/${h}`, all.subarray(i * CHUNK, Math.min(all.length, (i + 1) * CHUNK))));
    }
  };
  return { fetch, serve, asked };
}

const small = (seed) => ({ "pack/a.txt": Buffer.from(`a ${seed}\n`), "pack/b.bin": Buffer.alloc(1000 + seed, seed) });

async function setup(t, o = {}) {
  const dir = await tempDir(t), key = await keyPair(dir, "owner"), ch = await channel(t);
  const make = (version, extra = {}) => release(dir, { version, key, fileMap: small(Number(version.split(".")[1]) + 1), ...extra });
  const up = (more = {}) => createUpdates({ root: `${dir}/depot`, url: URL0, keys: [key.pub], shell: "0.1.0", shipped: "1.0.0", fetch: ch.fetch, ...more });
  return { dir, key, ch, make, up };
}

test("the shipped settings: no channel, no real key, so updates are off and nothing is fetched", async (t) => {
  assert.equal(CHANNEL_URL, "");
  for (const k of UPDATE_KEYS) assert.match(k, /^[0-9a-f]{64}$/);
  const dir = await tempDir(t), asked = [];
  const fetch = async (u) => { asked.push(u); throw new Error("no"); };
  const u = createUpdates({ root: dir, keys: UPDATE_KEYS, shell: "0.1.0", shipped: "1.0.0", fetch });
  const s = await u.check();
  assert.equal(s.off, true);
  assert.equal(s.available, false);
  assert.match(s.why, /Updates are off/);
  assert.deepEqual(await u.apply(async () => true), { ok: false, why: s.why });
  assert.deepEqual(asked, []);
});

test("off: no address, an http address, or no key", async (t) => {
  const dir = await tempDir(t), key = "ab".repeat(32);
  assert.match(createUpdates({ root: dir, url: "", keys: [key] }).status().why, /No update address/);
  assert.match(createUpdates({ root: dir, url: "http://updates.test/", keys: [key] }).status().why, /not https/);
  assert.match(createUpdates({ root: dir, url: URL0, keys: [] }).status().why, /No signing key/);
  assert.match(createUpdates({ root: dir, url: URL0, keys: ["not a key"] }).status().why, /No signing key/);
  assert.equal(channelBase("https://updates.test/stable"), "https://updates.test/stable/");
  for (const bad of ["http://x/", "https://u:p@x/", "https://x/?a=1", "file:///c:/x", "nonsense"]) assert.equal(channelBase(bad), null, bad);
});

test("a good head: a newer version is available", async (t) => {
  const { ch, make, up } = await setup(t);
  ch.serve(await make("1.2.0"));
  const u = up();
  assert.match(u.status().why, /not been checked/);
  const s = await u.check();
  assert.deepEqual({ ...s, why: undefined }, { off: false, available: true, version: "1.2.0", installed: "1.0.0", why: undefined });
  assert.equal(s.why, "Version 1.2.0 is ready to install.");
  assert.deepEqual(u.status(), s);
  // The same version as the one shipped: nothing to do.
  ch.serve(await make("1.0.0"));
  const same = await u.check();
  assert.equal(same.available, false);
  assert.equal(same.why, "This is the newest version.");
});

test("refused, with why: a bad signature, an expired head, a version going down, a missing head", async (t) => {
  const { dir, ch, make, up } = await setup(t);
  const rel = await make("1.2.0");
  const other = await keyPair(dir, "stranger");
  ch.serve(await release(dir, { version: "1.3.0", key: other, fileMap: small(9) }));
  let s = await up().check();
  assert.equal(s.available, false);
  assert.match(s.why, /^Updates could not be checked: signature does not match any trusted key\. The game keeps running/);

  const torn = Buffer.from(rel.sigBytes); torn[3] ^= 1;
  ch.serve(rel, { sig: torn });
  assert.match((await up().check()).why, /signature does not match/);

  ch.serve(rel);
  s = await up({ now: () => Date.now() + 31 * DAY }).check();
  assert.equal(s.available, false);
  assert.match(s.why, /head expired at \d{4}-\d\d-\d\dT/);

  s = await up({ shipped: "2.0.0" }).check();
  assert.equal(s.available, false);
  assert.match(s.why, /version would go down from 2\.0\.0 to 1\.2\.0/);

  ch.serve(await make("0.9.0", { allowDown: true }));
  assert.equal((await up().check()).available, true, "a signed head may allow going down");

  ch.serve({ headBytes: undefined, manifest: { files: [] } });
  s = await up().check();
  assert.match(s.why, /answered 404 for head\.json/);
  // A refused head cannot be applied.
  const r = await up().apply(async () => true);
  assert.equal(r.ok, false);
  assert.match(r.why, /404/);
});

test("apply: only on the player's yes; then it stages and switches", async (t) => {
  const { dir, ch, make, up } = await setup(t);
  const rel = await make("1.2.0");
  ch.serve(rel);
  const u = up(), asked = [];
  assert.equal((await u.check()).available, true);
  let r = await u.apply(async (v) => { asked.push(v); return false; });
  assert.deepEqual(r, { ok: false, why: "Not installed. The player said no." });
  assert.equal(await readCurrent(`${dir}/depot`), null);
  assert.equal((await u.apply()).ok, false, "no confirm is no");

  r = await u.apply(async (v) => { asked.push(v); return true; });
  assert.deepEqual(asked, ["1.2.0", "1.2.0"]);
  assert.equal(r.ok, true, r.why);
  assert.equal(r.version, "1.2.0");
  assert.match(r.why, /installed\. It is used from the next start/);
  const cur = await readCurrent(`${dir}/depot`);
  assert.equal(cur.version, "1.2.0");
  assert.equal(cur.issued, JSON.parse(rel.headBytes).issued);
  assert.ok(ch.asked.some((a) => a.includes("/chunks/")));
  // Checked again: nothing newer.
  assert.equal((await u.check()).why, "This is the newest version.");
});

test("two failed starts roll back to the previous version, and say so", async (t) => {
  const { dir, ch, make, up } = await setup(t);
  const root = `${dir}/depot`;
  ch.serve(await make("1.2.0"));
  assert.equal((await up().apply(async () => true)).ok, true);
  ch.serve(await make("1.3.0"));
  assert.equal((await up().apply(async () => true)).ok, true);
  assert.equal((await readCurrent(root)).version, "1.3.0");

  // A good start clears the count.
  let u = up();
  await u.starting(); await u.started();
  assert.equal((await readCurrent(root)).tries, 0);
  // Two starts that never reach a loaded page; the third goes back.
  await up().starting();
  await up().starting();
  u = up();
  const r = await u.starting();
  assert.deepEqual(r, { version: "1.2.0", rolledBack: true, from: "1.3.0" });
  const cur = await readCurrent(root);
  assert.equal(cur.version, "1.2.0");
  assert.deepEqual(cur.bad, ["1.3.0"]);
  const s = await u.check();
  assert.equal(s.available, false);
  assert.match(s.why, /^Version 1\.3\.0 did not start twice, so the app went back to version 1\.2\.0\. Version 1\.3\.0 failed to start here before/);
  await u.started();
});

test("two failed starts with no version before go back to the app's own copy, and say so", async (t) => {
  const { dir, ch, make, up } = await setup(t);
  const root = `${dir}/depot`;
  const broken = await make("1.2.0");
  ch.serve(broken);
  assert.equal((await up().apply(async () => true)).ok, true);
  // Start 1 and start 2 run 1.2.0 and never reach a loaded page; start 3 goes back.
  assert.deepEqual(await up().starting(), { version: "1.2.0", rolledBack: false });
  assert.deepEqual(await up().starting(), { version: "1.2.0", rolledBack: false });
  let u = up();
  assert.deepEqual(await u.starting(), { version: null, rolledBack: true, from: "1.2.0" });
  const said = "The update to version 1.2.0 did not start twice, so the app went back to its own copy.";
  assert.equal(u.status().why, `${said} Updates have not been checked yet.`);
  const cur = await readCurrent(root);
  assert.equal(cur.version, null);
  assert.deepEqual(cur.bad, ["1.2.0"]);
  // The check says the shipped copy is what runs, and the broken version is not offered again.
  let s = await u.check();
  assert.equal(s.installed, "1.0.0");
  assert.equal(s.available, false);
  assert.equal(s.why, `${said} Version 1.2.0 failed to start here before. It will not be installed again.`);
  assert.doesNotMatch(s.why, /newest version/);
  // A later, newer version still installs.
  ch.serve(await make("1.3.0"));
  u = up();
  await u.starting();
  s = await u.check();
  assert.equal(s.installed, "1.0.0");
  assert.equal(s.available, true);
  const r = await u.apply(async () => true);
  assert.equal(r.ok, true, r.why);
  assert.equal((await readCurrent(root)).version, "1.3.0");
  assert.deepEqual((await readCurrent(root)).bad, ["1.2.0"]);
});

test("a start count that cannot be written does not stop the app", async (t) => {
  const dir = await tempDir(t);
  const u = createUpdates({ root: `${dir}/nul\0bad`, url: URL0, keys: ["ab".repeat(32)], shell: "0.1.0", shipped: "1.0.0", fetch: async () => { throw new Error("offline"); } });
  assert.deepEqual(await u.starting(), { version: null, rolledBack: false });
  await u.started();
  const s = await u.check();
  assert.equal(s.available, false);
  assert.match(s.why, /could not be checked: offline/);
});
