// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests for desktop/keys.js: the keys behind bridge.keys, with a fake encryptor. Run with: node --test "desktop/test/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createKeys, NO_CRYPT } from "../keys.js";
import { keyed } from "../ai.js";

const KEY = "sk-test-0123456789abcdefDUMMY";
// A stand-in for safeStorage: reverses and tags the bytes, so plain text never matches what is on disk.
const fakeCrypt = (on = true) => ({
  available: () => on,
  encrypt: (t) => Buffer.from("ENC:" + [...t].reverse().join(""), "utf8"),
  decrypt: (b) => { const s = b.toString("utf8"); if (!s.startsWith("ENC:")) throw new Error("bad"); return [...s.slice(4)].reverse().join(""); },
});

async function fresh(t, crypt = fakeCrypt()) {
  const root = await mkdtemp(path.join(tmpdir(), "oe-keys-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return { root, keys: createKeys(root, keyed(), crypt) };
}

test("a key goes in, is kept encrypted and never comes back from set, has or forget", async (t) => {
  const { root, keys } = await fresh(t);
  assert.equal(await keys.has("openai"), false);
  const set = await keys.set("openai", `  ${KEY}\n`);
  assert.deepEqual(set, { ok: true });
  const has = await keys.has("openai");
  assert.equal(has, true);
  for (const out of [set, has, await keys.forget("groq")]) assert.ok(!JSON.stringify(out).includes(KEY));
  const disk = await readFile(keys.file, "utf8");
  assert.ok(!disk.includes(KEY), "no plain key on disk");
  assert.deepEqual(Object.keys(JSON.parse(disk)), ["openai"]);
  // A fresh start reads the same file back, and only the shell's reveal gives the key (trimmed).
  const again = createKeys(root, keyed(), fakeCrypt());
  assert.equal(await again.has("openai"), true);
  assert.equal(await again.reveal("openai"), KEY);
  assert.deepEqual((await readdir(root)).filter((f) => f.endsWith(".tmp")), [], "no temp file left");
});

test("without encryption no key is kept, and the answer says why", async (t) => {
  const { keys } = await fresh(t, fakeCrypt(false));
  const got = await keys.set("anthropic", KEY);
  assert.equal(got.ok, false);
  assert.equal(got.error, NO_CRYPT);
  assert.ok(!got.error.includes(KEY));
  assert.equal(await keys.has("anthropic"), false);
  await assert.rejects(readFile(keys.file), { code: "ENOENT" });
});

test("forget one, then forget all", async (t) => {
  const { keys } = await fresh(t);
  for (const p of ["openai", "anthropic", "gemini"]) await keys.set(p, `${KEY}-${p}`);
  assert.deepEqual(await keys.forget("anthropic"), { ok: true });
  assert.deepEqual([await keys.has("openai"), await keys.has("anthropic"), await keys.has("gemini")], [true, false, true]);
  assert.deepEqual(await keys.forget(), { ok: true });
  assert.deepEqual([await keys.has("openai"), await keys.has("gemini")], [false, false]);
  assert.deepEqual(JSON.parse(await readFile(keys.file, "utf8")), {});
  // An empty key forgets that one, as the page's setKey does.
  await keys.set("groq", KEY);
  assert.deepEqual(await keys.set("groq", "   "), { ok: true });
  assert.equal(await keys.has("groq"), false);
});

test("a key this computer cannot read counts as none", async (t) => {
  const { root, keys } = await fresh(t);
  await keys.set("openai", KEY);
  const other = createKeys(root, keyed(), { ...fakeCrypt(), decrypt: () => { throw new Error("other account"); } });
  assert.equal(await other.has("openai"), false);
  assert.equal(await other.reveal("openai"), "");
});

test("bad presets and keys are refused", async (t) => {
  const { keys } = await fresh(t);
  for (const p of ["", "nope", "ollama", "bridge", "__proto__", "constructor", null, 3]) {
    await assert.rejects(keys.set(p, KEY), /refused/, String(p));
    await assert.rejects(keys.has(p), /refused/, String(p));
  }
  await assert.rejects(keys.forget("nope"), /refused/);
  for (const k of [null, 5, {}, "a b", "a\nb", "x".repeat(5000)]) await assert.rejects(keys.set("openai", k), /refused/);
  assert.ok(keyed().includes("custom") && !keyed().includes("ollama") && !keyed().includes("bridge"));
  assert.throws(() => createKeys("relative", keyed(), fakeCrypt()));
});
