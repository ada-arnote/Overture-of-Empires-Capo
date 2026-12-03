// SPDX-License-Identifier: AGPL-3.0-or-later
// The depot on disk: stage a version, check every file, switch one pointer last, fall back after two
// failed starts. FORMAT.md is the spec. Plain node:fs, no Electron, no network: the caller hands in
// fetchChunk(entry, i, head), which returns the bytes of one chunk from wherever it gets them.
//
// Under root:
//   versions/<v>.partial/   a version being staged (kept on failure, so the next try resumes)
//   versions/<v>/           a staged and checked version; .depot/ inside holds its head, signature, manifest
//   current                 the pointer: { version, previous, tries, bad }, written by temp file and rename
//   keys.json               public keys learned from signed heads (key rotation)
import { createHash, randomBytes } from "node:crypto";
import { mkdir, open, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import { CHUNK, checkChunk, checkDigest, checkHead, checkManifest, chunkLength, isVersion } from "./verify.js";

export const TRIES = 2;
const META = ".depot";

const no = (why) => ({ ok: false, why });

export const versionsDir = (root) => path.join(root, "versions");
export const versionDir = (root, v) => path.join(versionsDir(root), v);
const partialDir = (root, v) => path.join(versionsDir(root), `${v}.partial`);
const pointer = (root) => path.join(root, "current");
const keysFile = (root) => path.join(root, "keys.json");
const under = (dir, p) => path.join(dir, ...p.split("/"));

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

/** Write a whole file so a reader sees the old bytes or the new, never half: temp file, flush, rename. */
export async function writeAtomic(file, data) {
  const tmp = `${file}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  const fh = await open(tmp, "w");
  try {
    await fh.writeFile(data);
    await fh.sync();
  } finally {
    await fh.close();
  }
  // Windows may refuse a rename for a moment while a scanner holds the file.
  for (let n = 0; ; n++) {
    try {
      await rename(tmp, file);
      return;
    } catch (err) {
      if (n >= 4 || !["EPERM", "EBUSY", "EACCES"].includes(err.code)) {
        await rm(tmp, { force: true });
        throw err;
      }
      await sleep(50 * (n + 1));
    }
  }
}

/** The pointer, or null if nothing is installed (or the pointer cannot be read). */
export async function readCurrent(root) {
  let c;
  try {
    c = JSON.parse(await readFile(pointer(root), "utf8"));
  } catch {
    return null;
  }
  if (!c || !isVersion(c.version)) return null;
  return {
    version: c.version,
    previous: isVersion(c.previous) ? c.previous : null,
    tries: Number.isInteger(c.tries) && c.tries >= 0 ? c.tries : 0,
    bad: Array.isArray(c.bad) ? c.bad.filter(isVersion) : [],
  };
}

const writeCurrent = (root, c) => writeAtomic(pointer(root), JSON.stringify(c, null, 2) + "\n");

/** Keys learned from signed heads. The shipped keys are the caller's; these only add to them. */
export async function readLearnedKeys(root) {
  try {
    const k = JSON.parse(await readFile(keysFile(root), "utf8"));
    return Array.isArray(k.learned) ? k.learned.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

async function learnKey(root, hex) {
  const learned = await readLearnedKeys(root);
  if (learned.includes(hex)) return;
  await writeAtomic(keysFile(root), JSON.stringify({ learned: [...learned, hex] }, null, 2) + "\n");
}

async function readAt(fh, offset, length) {
  const buf = Buffer.alloc(length);
  let got = 0;
  while (got < length) {
    const { bytesRead } = await fh.read(buf, got, length - got, offset + got);
    if (bytesRead === 0) break;
    got += bytesRead;
  }
  return got === length ? buf : null;
}

async function openFor(file, flags) {
  try {
    return await open(file, flags);
  } catch {
    return null;
  }
}

async function hashFile(file) {
  const h = createHash("sha256");
  let size = 0;
  const fh = await open(file, "r");
  try {
    for await (const piece of fh.createReadStream({ highWaterMark: 1 << 20, autoClose: false })) {
      h.update(piece);
      size += piece.length;
    }
  } finally {
    await fh.close();
  }
  return { size, hex: h.digest("hex") };
}

async function listFiles(dir, base = "") {
  const out = [];
  for (const d of await readdir(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${d.name}` : d.name;
    if (d.isDirectory()) out.push(...(await listFiles(path.join(dir, d.name), rel)));
    else out.push(rel);
  }
  return out;
}

/** Stage one file into the partial folder, chunk by chunk: keep good chunks, reuse old ones, fetch the rest. */
async function stageFile(entry, dest, old, fetchChunk, head, count) {
  await mkdir(path.dirname(dest), { recursive: true });
  const fh = (await openFor(dest, "r+")) ?? (await open(dest, "w+"));
  const oldFh = old ? await openFor(old, "r") : null;
  try {
    for (let i = 0; i < entry.chunks.length; i++) {
      const offset = i * CHUNK;
      const len = chunkLength(entry, i);
      const have = await readAt(fh, offset, len);
      if (have && checkChunk(have, entry, i).ok) {
        count.kept++;
        continue;
      }
      const was = oldFh ? await readAt(oldFh, offset, len) : null;
      let bytes;
      if (was && checkChunk(was, entry, i).ok) {
        bytes = was;
        count.reused++;
      } else {
        bytes = await fetchChunk(entry, i, head);
        count.fetched++;
        const c = checkChunk(bytes, entry, i);
        if (!c.ok) throw Object.assign(new Error(c.why), { refusal: true });
      }
      await fh.write(bytes, 0, bytes.length, offset);
    }
    await fh.truncate(entry.size);
    await fh.sync();
  } finally {
    await fh.close();
    if (oldFh) await oldFh.close();
  }
}

/**
 * Check a head and its manifest, stage the version, check every file, rename the folder, switch the pointer.
 * The pointer is the last thing written: if anything fails before it, the old version stays current.
 * opts: headBytes, sigBytes, manifestBytes, keys (shipped public keys), channel, shell, fetchChunk,
 * onStep (optional; called with "staged", "checked", "renamed", "switched").
 * Returns { ok, why, version, fetched, reused, kept }.
 */
export async function install(root, opts) {
  const step = opts.onStep ?? (() => {});
  const cur = await readCurrent(root);
  const keys = [...(opts.keys ?? []), ...(await readLearnedKeys(root))];
  const h = checkHead(opts.headBytes, opts.sigBytes, keys, {
    channel: opts.channel,
    shell: opts.shell,
    installed: cur?.version ?? null,
  });
  if (!h.ok) return h;
  const head = h.head;
  const v = head.version;
  if (cur?.bad.includes(v)) return no(`version ${v} failed to start twice here; it will not be installed again`);
  const m = checkManifest(opts.manifestBytes, head);
  if (!m.ok) return m;
  if (cur?.version === v) return { ok: true, why: `version ${v} is already current`, version: v, fetched: 0, reused: 0, kept: 0 };

  const count = { fetched: 0, reused: 0, kept: 0 };
  const part = partialDir(root, v);
  const oldDir = cur ? versionDir(root, cur.version) : null;
  try {
    await mkdir(part, { recursive: true });
    for (const e of m.manifest.files)
      await stageFile(e, under(part, e.path), oldDir && under(oldDir, e.path), opts.fetchChunk, head, count);
    // Nothing but the manifest's files may sit in the folder: remove leftovers from an older try.
    const want = new Set(m.manifest.files.map((e) => e.path));
    for (const rel of await listFiles(part)) if (!want.has(rel)) await rm(under(part, rel), { force: true });
    await step("staged");

    for (const e of m.manifest.files) {
      const { size, hex } = await hashFile(under(part, e.path));
      const c = checkDigest(size, hex, e);
      if (!c.ok) return no(`after staging: ${c.why}`);
    }
    await mkdir(path.join(part, META), { recursive: true });
    await writeFile(path.join(part, META, "head.json"), opts.headBytes);
    await writeFile(path.join(part, META, "head.json.sig"), opts.sigBytes);
    await writeFile(path.join(part, META, "manifest.json"), opts.manifestBytes);
    await step("checked");

    const final = versionDir(root, v);
    if (await exists(final)) await rm(final, { recursive: true, force: true });
    await rename(part, final);
    await step("renamed");

    await writeCurrent(root, { version: v, previous: cur?.version ?? null, tries: 0, bad: cur?.bad ?? [] });
    await step("switched");
  } catch (err) {
    return no(err.refusal ? err.message : `staging stopped: ${err.message}`);
  }
  if (head.nextKey) await learnKey(root, head.nextKey);
  return { ok: true, why: "", version: v, ...count };
}

/**
 * Call when the app starts, before it loads the current version. Counts the start.
 * If the last TRIES starts never reached noteGoodStart, the pointer goes back to the previous version
 * and the failed one is marked bad. Returns { version, rolledBack, from? } (version null if none).
 */
export async function noteStart(root) {
  const cur = await readCurrent(root);
  if (!cur) return { version: null, rolledBack: false };
  if (cur.tries >= TRIES && cur.previous && (await exists(versionDir(root, cur.previous)))) {
    await writeCurrent(root, {
      version: cur.previous,
      previous: null,
      tries: 1,
      bad: [...cur.bad, cur.version],
    });
    return { version: cur.previous, rolledBack: true, from: cur.version };
  }
  await writeCurrent(root, { ...cur, tries: cur.tries + 1 });
  return { version: cur.version, rolledBack: false };
}

/** Call once the app has started well. Clears the count of failed starts. */
export async function noteGoodStart(root) {
  const cur = await readCurrent(root);
  if (!cur || cur.tries === 0) return;
  await writeCurrent(root, { ...cur, tries: 0 });
}

/** Remove staged versions other than current and previous. Partial folders are kept for resuming. */
export async function prune(root) {
  const cur = await readCurrent(root);
  if (!cur) return [];
  const keep = new Set([cur.version, cur.previous].filter(Boolean));
  const gone = [];
  let names = [];
  try {
    names = await readdir(versionsDir(root));
  } catch {
    return gone;
  }
  for (const n of names)
    if (isVersion(n) && !keep.has(n)) {
      await rm(versionDir(root, n), { recursive: true, force: true });
      gone.push(n);
    }
  return gone;
}
