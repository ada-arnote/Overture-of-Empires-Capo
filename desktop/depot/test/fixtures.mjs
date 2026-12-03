// SPDX-License-Identifier: AGPL-3.0-or-later
// Shared test setup for the depot: throwaway keys and versions in a temp folder. Never the owner's keys.
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { CHUNK } from "../verify.js";
import { buildManifest, makeHead, makeKeys, signHead } from "../tools/sign.mjs";

export async function tempDir(t) {
  const dir = await mkdtemp(path.join(tmpdir(), "depot-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

/** A throwaway key pair in dir: { pub, pem }. */
export async function keyPair(dir, name) {
  const file = path.join(dir, `${name}.pem`);
  const pub = await makeKeys(file);
  return { pub, pem: await readFile(file, "utf8") };
}

/** Deterministic bytes, so a test can change one chunk and keep the rest. */
export function bytes(n, seed) {
  const b = Buffer.alloc(n);
  for (let i = 0; i < n; i++) b[i] = (i * 31 + seed * 7 + (i >> 12)) & 0xff;
  return b;
}

/** The files of a small version: one file of two and a half chunks, a small one, a nested one, an empty one. */
export function files(seed = 1) {
  return {
    "pack/big.bin": bytes(CHUNK * 2 + 1234, 3),
    "pack/small.txt": Buffer.from(`small ${seed}\n`),
    "maps/one/map.json": Buffer.from(JSON.stringify({ seed })),
    "empty.dat": Buffer.alloc(0),
  };
}

/** Write a version's files into dir/src-<version>, build its manifest, sign its head. */
export async function release(dir, { version, key, channel = "stable", minShell = "0.1.0", fileMap = files(), ...extra }) {
  const src = path.join(dir, `src-${version}`);
  for (const [rel, b] of Object.entries(fileMap)) {
    const f = path.join(src, ...rel.split("/"));
    await mkdir(path.dirname(f), { recursive: true });
    await writeFile(f, b);
  }
  const manifestBytes = await buildManifest(src, version);
  const headBytes = makeHead(manifestBytes, { channel, minShell, ...extra });
  const sigBytes = signHead(headBytes, key.pem);
  return { src, manifestBytes, headBytes, sigBytes, fileMap, manifest: JSON.parse(manifestBytes) };
}

/** A fetchChunk over a release's source files, counting calls. */
export function fetcher(rel, { fail } = {}) {
  const f = async (entry, i) => {
    f.calls++;
    if (fail && fail(entry, i, f.calls)) throw new Error("connection lost");
    const all = rel.fileMap[entry.path];
    return all.subarray(i * CHUNK, Math.min(all.length, (i + 1) * CHUNK));
  };
  f.calls = 0;
  return f;
}
