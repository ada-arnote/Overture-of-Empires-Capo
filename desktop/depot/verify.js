// SPDX-License-Identifier: AGPL-3.0-or-later
// The depot's checks: is this head signed by a key we trust, does this manifest match its head,
// is this chunk or file what the manifest says, is this path safe to write. FORMAT.md is the spec.
// Pure functions over bytes. Only node:crypto. Each returns { ok, why } and never throws on bad input.
import { createHash, createPublicKey, verify } from "node:crypto";

export const FORMAT = 1;
export const CHUNK = 4 * 1024 * 1024;

const HEX64 = /^[0-9a-f]{64}$/;
const VERSION = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;
const CHANNEL = /^[a-z0-9][a-z0-9-]{0,31}$/;
const RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;
const BAD_CHAR = /[\x00-\x1f\x7f<>:"|?*\\]/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

const DAY = 24 * 60 * 60 * 1000;
/** A head lives at most this long from issued to expires. The owner signs a fresh head before it runs out. */
export const LIFE = 30 * DAY;
/** How far ahead of this computer's clock a head's issued time may be. */
export const SKEW = DAY;

const no = (why) => ({ ok: false, why });

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

const isBytes = (b) => b instanceof Uint8Array;

/** Compare two "a.b.c" versions: -1, 0 or 1. Both must already match VERSION. */
export function compareVersions(a, b) {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}

export const isVersion = (v) => typeof v === "string" && VERSION.test(v);

/** A UTC time written "2026-12-03T10:00:00Z", as milliseconds; null if it is not one. */
export function parseTime(t) {
  if (typeof t !== "string" || !TIME.test(t)) return null;
  const ms = Date.parse(t);
  if (!Number.isFinite(ms) || timeText(ms) !== t) return null;
  return ms;
}

/** Milliseconds as "2026-12-03T10:00:00Z". */
export const timeText = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");

function keyObject(hex) {
  if (typeof hex !== "string" || !HEX64.test(hex)) return null;
  try {
    const x = Buffer.from(hex, "hex").toString("base64url");
    return createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x }, format: "jwk" });
  } catch {
    return null;
  }
}

function parse(bytes) {
  try {
    const v = JSON.parse(Buffer.from(bytes).toString("utf8"));
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * Is this head signed by one of our keys, and well formed?
 * publicKeys: Ed25519 public keys, 64 hex characters each (the raw 32 bytes).
 * opts (all optional): channel (must match), installed (version now current: refuse going down unless
 * the head allows it), shell (this shell's version: refuse if below the head's minShell), now (the time,
 * in milliseconds: refuse a head that has expired or that claims to be issued in the future),
 * lastIssued (the issued time of the newest head already accepted: refuse a head issued before it).
 * On success: { ok: true, why: "", head, key } where key is the public key that signed it.
 */
export function checkHead(headBytes, sigBytes, publicKeys, opts = {}) {
  if (!isBytes(headBytes)) return no("head is not bytes");
  if (!isBytes(sigBytes) || sigBytes.length !== 64) return no("signature is not 64 bytes");
  if (!Array.isArray(publicKeys) || publicKeys.length === 0) return no("no public keys to check against");
  let signer = null;
  for (const hex of publicKeys) {
    const key = keyObject(hex);
    if (!key) continue;
    let good = false;
    try {
      good = verify(null, headBytes, key, sigBytes);
    } catch {
      good = false;
    }
    if (good) {
      signer = hex;
      break;
    }
  }
  if (!signer) return no("signature does not match any trusted key");
  const head = parse(headBytes);
  if (!head) return no("head is not a JSON object");
  if (head.format !== FORMAT) return no(`head format is not ${FORMAT}`);
  if (typeof head.channel !== "string" || !CHANNEL.test(head.channel)) return no("head channel is not valid");
  if (!isVersion(head.version)) return no("head version is not a.b.c");
  if (!isVersion(head.minShell)) return no("head minShell is not a.b.c");
  if (typeof head.manifest !== "string" || !HEX64.test(head.manifest)) return no("head manifest is not a SHA-256");
  if ("allowDown" in head && typeof head.allowDown !== "boolean") return no("head allowDown is not true or false");
  if ("nextKey" in head && !keyObject(head.nextKey)) return no("head nextKey is not an Ed25519 public key");
  const issued = parseTime(head.issued);
  const expires = parseTime(head.expires);
  if (issued === null) return no("head issued is not a UTC time");
  if (expires === null) return no("head expires is not a UTC time");
  if (expires <= issued) return no("head expires before it is issued");
  if (expires - issued > LIFE) return no(`head lives longer than ${LIFE / DAY} days`);
  if (opts.channel !== undefined && head.channel !== opts.channel)
    return no(`head is for channel ${head.channel}, not ${opts.channel}`);
  if (opts.shell !== undefined) {
    if (!isVersion(opts.shell)) return no("shell version is not a.b.c");
    if (compareVersions(opts.shell, head.minShell) < 0)
      return no(`head needs shell ${head.minShell}, this is ${opts.shell}`);
  }
  if (opts.installed !== undefined && opts.installed !== null) {
    if (!isVersion(opts.installed)) return no("installed version is not a.b.c");
    if (compareVersions(head.version, opts.installed) < 0 && head.allowDown !== true)
      return no(`version would go down from ${opts.installed} to ${head.version}, and the head does not allow it`);
  }
  if (opts.now !== undefined) {
    if (!Number.isFinite(opts.now)) return no("now is not a time in milliseconds");
    if (opts.now >= expires) return no(`head expired at ${head.expires}`);
    if (issued > opts.now + SKEW) return no(`head is issued at ${head.issued}, ahead of this computer's clock`);
  }
  if (opts.lastIssued !== undefined && opts.lastIssued !== null) {
    const last = parseTime(opts.lastIssued);
    if (last === null) return no("last issued time is not a UTC time");
    if (issued < last)
      return no(`head was issued at ${head.issued}, before the newest head already accepted (${opts.lastIssued})`);
  }
  return { ok: true, why: "", head, key: signer };
}

/**
 * The keys that rotation records vouch for, back to the shipped keys. A record is { head, sig }: the bytes of
 * a head that names nextKey and its signature, both in base64. A record counts only if its head is signed by
 * a shipped key or by a key an earlier record vouched for. Bare keys and broken records are ignored.
 * Time is not checked: a rotation stays good after its head expires. Returns the learned keys, in order.
 */
export function rotatedKeys(records, shippedKeys) {
  const trusted = Array.isArray(shippedKeys) ? shippedKeys.filter((k) => keyObject(k)) : [];
  const learned = [];
  if (!Array.isArray(records) || trusted.length === 0) return learned;
  const left = records.filter((r) => r && typeof r.head === "string" && typeof r.sig === "string");
  for (let grew = true; grew; ) {
    grew = false;
    for (let i = 0; i < left.length; i++) {
      const h = checkHead(Buffer.from(left[i].head, "base64"), Buffer.from(left[i].sig, "base64"), trusted);
      if (!h.ok || !h.head.nextKey) continue;
      left.splice(i--, 1);
      if (trusted.includes(h.head.nextKey)) continue;
      trusted.push(h.head.nextKey);
      learned.push(h.head.nextKey);
      grew = true;
    }
  }
  return learned;
}

/**
 * Does this manifest match the head that names it, and is every entry sound?
 * head: the head object from checkHead. On success: { ok: true, why: "", manifest }.
 */
export function checkManifest(manifestBytes, head) {
  if (!isBytes(manifestBytes)) return no("manifest is not bytes");
  if (!head || typeof head !== "object" || typeof head.manifest !== "string") return no("no head to check against");
  if (sha256(manifestBytes) !== head.manifest) return no("manifest SHA-256 does not match the head");
  const m = parse(manifestBytes);
  if (!m) return no("manifest is not a JSON object");
  if (m.format !== FORMAT) return no(`manifest format is not ${FORMAT}`);
  if (m.version !== head.version) return no("manifest version does not match the head");
  if (m.chunkSize !== CHUNK) return no(`manifest chunkSize is not ${CHUNK}`);
  if (!Array.isArray(m.files)) return no("manifest files is not a list");
  const seen = new Set();
  for (const [n, e] of m.files.entries()) {
    const where = `file ${n}`;
    if (!e || typeof e !== "object") return no(`${where} is not an object`);
    const p = safePath(e.path);
    if (!p.ok) return no(`${where}: ${p.why}`);
    const fold = e.path.toLowerCase();
    if (seen.has(fold)) return no(`${where}: ${e.path} is listed twice (letter case ignored)`);
    seen.add(fold);
    if (!Number.isSafeInteger(e.size) || e.size < 0) return no(`${where}: ${e.path} size is not a whole number`);
    if (typeof e.sha256 !== "string" || !HEX64.test(e.sha256)) return no(`${where}: ${e.path} sha256 is not valid`);
    if (!Array.isArray(e.chunks)) return no(`${where}: ${e.path} chunks is not a list`);
    if (e.chunks.length !== Math.ceil(e.size / CHUNK))
      return no(`${where}: ${e.path} has ${e.chunks.length} chunks, its size needs ${Math.ceil(e.size / CHUNK)}`);
    for (const c of e.chunks)
      if (typeof c !== "string" || !HEX64.test(c)) return no(`${where}: ${e.path} has a chunk hash that is not valid`);
  }
  // A file may not also be a folder of another file: "a" and "a/b".
  for (const e of m.files) {
    const parts = e.path.toLowerCase().split("/");
    for (let i = 1; i < parts.length; i++)
      if (seen.has(parts.slice(0, i).join("/"))) return no(`${e.path} sits under a file of the same name`);
  }
  return { ok: true, why: "", manifest: m };
}

/** The length chunk i of this entry must have. */
export function chunkLength(entry, i) {
  return Math.min(CHUNK, entry.size - i * CHUNK);
}

/** Is this chunk i of the file the entry describes? */
export function checkChunk(bytes, entry, i) {
  if (!isBytes(bytes)) return no("chunk is not bytes");
  if (!entry || !Array.isArray(entry.chunks)) return no("no entry to check against");
  if (!Number.isInteger(i) || i < 0 || i >= entry.chunks.length) return no(`chunk ${i} is not in ${entry.path}`);
  const want = chunkLength(entry, i);
  if (bytes.length !== want) return no(`chunk ${i} of ${entry.path} is ${bytes.length} bytes, not ${want}`);
  if (sha256(bytes) !== entry.chunks[i]) return no(`chunk ${i} of ${entry.path} is damaged (SHA-256 differs)`);
  return { ok: true, why: "" };
}

/** Is this the whole file the entry describes? */
export function checkFile(bytes, entry) {
  if (!isBytes(bytes)) return no("file is not bytes");
  if (!entry || typeof entry.sha256 !== "string") return no("no entry to check against");
  return checkDigest(bytes.length, sha256(bytes), entry);
}

/** The same check as checkFile, for a file hashed as a stream. */
export function checkDigest(size, hex, entry) {
  if (size !== entry.size) return no(`${entry.path} is ${size} bytes, not ${entry.size}`);
  if (hex !== entry.sha256) return no(`${entry.path} is damaged (SHA-256 differs)`);
  return { ok: true, why: "" };
}

/**
 * Is this a path the depot may write under a version folder? Relative, "/" only, no "." or ".." parts,
 * no empty parts, no dotfiles, no drive letters or colons, no characters Windows refuses,
 * no Windows device names, no part ending in a dot or space.
 */
export function safePath(p) {
  if (typeof p !== "string") return no("path is not a string");
  if (p.length === 0) return no("path is empty");
  if (p.length > 240) return no("path is longer than 240 characters");
  if (p.includes("\\")) return no(`path ${JSON.stringify(p)} has a backslash`);
  if (/^[a-z]:/i.test(p)) return no(`path ${JSON.stringify(p)} has a drive letter`);
  if (p.startsWith("/")) return no(`path ${JSON.stringify(p)} is not relative`);
  if (BAD_CHAR.test(p)) return no(`path ${JSON.stringify(p)} has a character that is not allowed`);
  if (p.normalize("NFC") !== p) return no(`path ${JSON.stringify(p)} is not in NFC form`);
  for (const part of p.split("/")) {
    if (part === "") return no(`path ${JSON.stringify(p)} has an empty part`);
    if (part === "..") return no(`path ${JSON.stringify(p)} goes up with ..`);
    if (part.startsWith(".")) return no(`path ${JSON.stringify(p)} has a dotfile or dot folder`);
    if (/[. ]$/.test(part)) return no(`path ${JSON.stringify(p)} has a part ending in a dot or space`);
    if (RESERVED.test(part)) return no(`path ${JSON.stringify(p)} uses a Windows device name`);
  }
  return { ok: true, why: "" };
}
