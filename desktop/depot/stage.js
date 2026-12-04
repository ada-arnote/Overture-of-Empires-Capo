// SPDX-License-Identifier: AGPL-3.0-or-later
// The depot on disk: stage a version, check every file, switch one pointer last, fall back after two
// failed starts (a version gets two starts; if neither reaches noteGoodStart, the third start falls back). FORMAT.md is the spec. Plain node:fs, no Electron, no network: the caller hands in
// fetchChunk(entry, i, head), which returns the bytes of one chunk from wherever it gets them.
//
// Under root:
//   versions/<v>.partial/   a version being staged (kept on failure, so the next try resumes)
//   versions/<v>/           a staged and checked version; .depot/ inside holds its head, signature, manifest
//   current                 the pointer: { version, previous, tries, bad, issued }, written by temp file and rename.
//                           version null: no version is current and the shipped copy runs, but bad and issued are
//                           kept (a version that failed twice with none before it to go back to).
//   keys.json               rotation records: the signed heads that named a next key, checked on every read
//   install.lock            held while an install runs: { pid, time, token }
import { createHash, randomBytes } from "node:crypto";
import { mkdir, open, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import { CHUNK, checkChunk, checkDigest, checkHead, checkManifest, chunkLength, isVersion, parseTime, rotatedKeys } from "./verify.js";

/** Failed starts a version gets: after this many, the next start falls back. */
export const TRIES = 2;
/** A lock older than this is stale, even if its process still runs. */
export const LOCK_STALE = 60 * 60 * 1000;
const META = ".depot";

const no = (why) => ({ ok: false, why });

export const versionsDir = (root) => path.join(root, "versions");
export const versionDir = (root, v) => path.join(versionsDir(root), v);
const partialDir = (at, v) => path.join(at, `${v}.partial`);
const pointer = (root) => path.join(root, "current");
const keysFile = (root) => path.join(root, "keys.json");
const lockFile = (root) => path.join(root, "install.lock");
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

/**
 * The pointer, or null if nothing was ever installed (or the pointer cannot be read). A pointer whose version is
 * null (the only version failed twice) answers version null with its bad list and issued time.
 */
export async function readCurrent(root) {
  let c;
  try {
    c = JSON.parse(await readFile(pointer(root), "utf8"));
  } catch {
    return null;
  }
  if (!c || (c.version !== null && !isVersion(c.version))) return null;
  const none = c.version === null;
  return {
    version: c.version,
    previous: !none && isVersion(c.previous) ? c.previous : null,
    tries: !none && Number.isInteger(c.tries) && c.tries >= 0 ? c.tries : 0,
    bad: Array.isArray(c.bad) ? c.bad.filter(isVersion) : [],
    issued: parseTime(c.issued) === null ? null : c.issued,
  };
}

const writeCurrent = (root, c) => writeAtomic(pointer(root), JSON.stringify(c, null, 2) + "\n");

async function readRotations(root) {
  try {
    const k = JSON.parse(await readFile(keysFile(root), "utf8"));
    return Array.isArray(k.rotations) ? k.rotations : [];
  } catch {
    return [];
  }
}

/**
 * Keys learned by rotation, each checked again back to a shipped key on every read. keys.json holds the
 * signed heads that named them, not bare keys, so writing to it cannot add a key. Broken entries are ignored.
 */
export async function readLearnedKeys(root, shippedKeys) {
  return rotatedKeys(await readRotations(root), shippedKeys);
}

async function learnRotation(root, headBytes, sigBytes) {
  const head = Buffer.from(headBytes).toString("base64");
  const sig = Buffer.from(sigBytes).toString("base64");
  const rotations = await readRotations(root);
  if (rotations.some((r) => r && r.head === head && r.sig === sig)) return;
  await writeAtomic(keysFile(root), JSON.stringify({ rotations: [...rotations, { head, sig }] }, null, 2) + "\n");
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === "EPERM";
  }
}

/** Is this lock stale: too old, its process gone, or unreadable for more than a few seconds? */
async function staleLock(file) {
  let text;
  let mtime;
  try {
    text = await readFile(file, "utf8");
    mtime = (await stat(file)).mtimeMs;
  } catch {
    return true;
  }
  let l = null;
  try {
    l = JSON.parse(text);
  } catch {}
  if (!l || !Number.isInteger(l.pid) || !Number.isFinite(l.time)) return Date.now() - mtime > 5000;
  return Date.now() - l.time > LOCK_STALE || !alive(l.pid);
}

/**
 * Take the install lock: create the file only if it is not there. A stale lock is removed and taken once.
 * Returns { ok, why, token }.
 */
async function lock(root) {
  const file = lockFile(root);
  const token = randomBytes(8).toString("hex");
  await mkdir(root, { recursive: true });
  for (let n = 0; n < 2; n++) {
    try {
      await writeFile(file, JSON.stringify({ pid: process.pid, time: Date.now(), token }) + "\n", { flag: "wx" });
      return { ok: true, why: "", token };
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
    }
    if (n > 0 || !(await staleLock(file))) break;
    await rm(file, { force: true });
  }
  let held = "";
  try {
    const l = JSON.parse(await readFile(file, "utf8"));
    held = ` (process ${l.pid}, since ${new Date(l.time).toISOString()})`;
  } catch {}
  return no(`another install is running${held}`);
}

/** Let go of the lock, if it is still ours. */
async function unlock(root, token) {
  try {
    if (JSON.parse(await readFile(lockFile(root), "utf8")).token !== token) return;
  } catch {
    return;
  }
  await rm(lockFile(root), { force: true });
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
 * Only one install runs at a time: a second is refused while the lock is held.
 * opts: headBytes, sigBytes, manifestBytes, keys (shipped public keys), channel, shell, fetchChunk,
 * now (optional; the time in milliseconds, this computer's clock if left out),
 * onStep (optional; called with "staged", "checked", "renamed", "switched"),
 * versionsAt (optional; the folder that holds the version folders, versions/ under root if left out; asset packs
 * keep theirs straight under the pack's own root).
 * Returns { ok, why, version, fetched, reused, kept }. A refusal leaves the installed version as it was.
 */
export async function install(root, opts) {
  const l = await lock(root);
  if (!l.ok) return l;
  try {
    return await installLocked(root, opts);
  } finally {
    await unlock(root, l.token);
  }
}

/** The newer of two issued times; either may be null. */
const later = (a, b) => (a === null ? b : b === null ? a : parseTime(a) >= parseTime(b) ? a : b);

async function installLocked(root, opts) {
  const step = opts.onStep ?? (() => {});
  const cur = await readCurrent(root);
  const keys = [...(opts.keys ?? []), ...(await readLearnedKeys(root, opts.keys ?? []))];
  const h = checkHead(opts.headBytes, opts.sigBytes, keys, {
    channel: opts.channel,
    shell: opts.shell,
    installed: cur?.version ?? null,
    now: opts.now ?? Date.now(),
    lastIssued: cur?.issued ?? null,
  });
  if (!h.ok) return h;
  const head = h.head;
  const v = head.version;
  if (cur?.bad.includes(v)) return no(`version ${v} failed to start twice here; it will not be installed again`);
  const m = checkManifest(opts.manifestBytes, head);
  if (!m.ok) return m;
  const issued = later(cur?.issued ?? null, head.issued);
  if (cur?.version === v) {
    if (issued !== cur.issued) await writeCurrent(root, { ...cur, issued });
    if (head.nextKey) await learnRotation(root, opts.headBytes, opts.sigBytes);
    return { ok: true, why: `version ${v} is already current`, version: v, fetched: 0, reused: 0, kept: 0 };
  }

  const count = { fetched: 0, reused: 0, kept: 0 };
  const at = opts.versionsAt ?? versionsDir(root);
  const part = partialDir(at, v);
  const oldDir = cur?.version ? path.join(at, cur.version) : null;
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

    const final = path.join(at, v);
    if (await exists(final)) await rm(final, { recursive: true, force: true });
    await rename(part, final);
    await step("renamed");

    await writeCurrent(root, { version: v, previous: cur?.version ?? null, tries: 0, bad: cur?.bad ?? [], issued });
    await step("switched");
  } catch (err) {
    return no(err.refusal ? err.message : `staging stopped: ${err.message}`);
  }
  if (head.nextKey) await learnRotation(root, opts.headBytes, opts.sigBytes);
  return { ok: true, why: "", version: v, ...count };
}

/**
 * Call when the app starts, before it loads the current version. Counts the start.
 * tries is the number of this version's starts that never reached noteGoodStart. Once it is TRIES (two failed
 * starts), this start (the third) falls back: the failed version is marked bad and the pointer goes to the previous
 * version, or, if there is none on disk, to no version (version null: the shipped copy runs).
 * Returns { version, rolledBack, from? } (version null if none).
 */
export async function noteStart(root) {
  const cur = await readCurrent(root);
  if (!cur?.version) return { version: null, rolledBack: false };
  if (cur.tries >= TRIES) {
    const back = cur.previous && (await exists(versionDir(root, cur.previous))) ? cur.previous : null;
    await writeCurrent(root, {
      version: back,
      previous: null,
      tries: back ? 1 : 0,
      bad: [...cur.bad, cur.version],
      issued: cur.issued,
    });
    return { version: back, rolledBack: true, from: cur.version };
  }
  await writeCurrent(root, { ...cur, tries: cur.tries + 1 });
  return { version: cur.version, rolledBack: false };
}

/** Call once the app has started well. Clears the count of failed starts. */
export async function noteGoodStart(root) {
  const cur = await readCurrent(root);
  if (!cur?.version || cur.tries === 0) return;
  await writeCurrent(root, { ...cur, tries: 0 });
}

/** Remove staged versions other than current and previous. Partial folders are kept for resuming.
 *  at: the folder that holds the version folders (versions/ under root if left out). */
export async function prune(root, at = versionsDir(root)) {
  const cur = await readCurrent(root);
  if (!cur) return [];
  const keep = new Set([cur.version, cur.previous].filter(Boolean));
  const gone = [];
  let names = [];
  try {
    names = await readdir(at);
  } catch {
    return gone;
  }
  for (const n of names)
    if (isVersion(n) && !keep.has(n)) {
      await rm(path.join(at, n), { recursive: true, force: true });
      gone.push(n);
    }
  return gone;
}
