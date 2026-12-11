// SPDX-License-Identifier: AGPL-3.0-or-later
// Overture of Empires, desktop shell: asset packs (plan phase 2, the depot and first asset packs). Plain Node, no Electron.
//
// A pack is data the pages load (images, models, sounds), never code. It comes through the depot like an update:
// a signed head, a manifest, 4 MB chunks, every chunk checked, staged then switched (depot/FORMAT.md, Asset packs).
// Each pack has its own channel, `pack-<id>`, at <PACKS_URL><id>/, signed by the same keys as updates. It is installed
// under the depot as packs/<id>/<version>/, never among the game's versions. Pages read a pack's files at
// overture://app/packs/<id>/<path>; each read is checked against the pack's manifest, as game files are.
import { readdir, readFile, realpath, rename, rm, stat } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { CHUNK, checkHead, checkManifest, safePath, sha256 } from "./depot/verify.js";
import { install, prune, readCurrent, readLearnedKeys } from "./depot/stage.js";
import { channelBase, getBytes, plain } from "./updates.js";

/** Where packs come from (https only). Empty: no address is set, and downloads are off. Installed packs still load. */
export const PACKS_URL = "";

/**
 * The packs this copy offers: an id and a name in plain words, both shipped with the app. The channel tells each one's
 * version and size, from its signed head and manifest. relief-high: Capo's relief at twice the size (packs/relief-high,
 * made by tools/relief.py --large), read by site/worldclose.js packRelief. audio-free: the free music and sounds
 * (packs/audio-free, made by tools/audio-pack.mjs), read by site/soundpack.js.
 */
export const PACK_LIST = Object.freeze([Object.freeze({ id: "relief-high", name: "Capo's map, large relief" }), Object.freeze({ id: "audio-free", name: "Free music and sounds" })]);

/** The only kinds of file a pack may hold, with the type each is served as. No code, no pages, no styles, no SVG. */
export const PACK_TYPES = Object.freeze({
  ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg",
  ".ogg": "audio/ogg", ".mp3": "audio/mpeg",
  ".glb": "model/gltf-binary", ".bin": "application/octet-stream",
  ".txt": "text/plain; charset=utf-8", // licence and credit texts
});
/** Caps: one file, a whole pack, the number of files. */
export const PACK_FILE_MAX = 64 * 1024 * 1024;
export const PACK_MAX = 512 * 1024 * 1024;
export const PACK_FILES_MAX = 4096;
const MANIFEST_MAX = 8 * 1024 * 1024, HEAD_MAX = 16 * 1024;
const OFFER_FOR = 10 * 60 * 1000; // how long what the channel offers is kept before it is read again

const ID = /^[a-z0-9][a-z0-9-]{0,23}$/;
/** A pack id: lowercase letters, digits and "-", up to 24, starting with a letter or digit. */
export const isPackId = (id) => typeof id === "string" && ID.test(id);
/** The channel a pack's head must name. */
export const packChannel = (id) => `pack-${id}`;
export const packsDir = (depot) => path.join(depot, "packs");
const packRoot = (depot, id) => path.join(packsDir(depot), id);

const no = (why) => ({ ok: false, why });
const extOf = (p) => path.posix.extname(p).toLowerCase();

/** Does a checked manifest hold only what a pack may: allowed kinds of file, within the caps? */
export function checkPackManifest(manifest) {
  if (!manifest || !Array.isArray(manifest.files)) return no("pack manifest has no files");
  if (manifest.files.length === 0) return no("pack holds no files");
  if (manifest.files.length > PACK_FILES_MAX) return no(`pack holds ${manifest.files.length} files, more than ${PACK_FILES_MAX}`);
  let total = 0;
  for (const e of manifest.files) {
    if (!PACK_TYPES[extOf(e.path)]) return no(`pack file ${e.path} is not a kind a pack may hold`);
    if (e.size > PACK_FILE_MAX) return no(`pack file ${e.path} is larger than ${PACK_FILE_MAX / 1024 / 1024} MB`);
    total += e.size;
  }
  if (total > PACK_MAX) return no(`pack is larger than ${PACK_MAX / 1024 / 1024} MB`);
  return { ok: true, why: "" };
}

/**
 * The installed version of a pack, checked: signed by a trusted key for this pack's channel, made for this shell or an
 * older one, its manifest whole and within a pack's rules, every file there at its size. No clock: an expired head
 * still names a good install. Answers { ok, why, id, version, dir, files (path -> { size, sha256 }), size }. Never throws.
 */
export async function choosePack(depot, id, keys, shell) {
  const none = (why, version = null) => ({ ok: false, why, id, version, dir: null, files: null, size: 0 });
  if (!isPackId(id)) return none("not a pack id");
  let cur;
  try { cur = await readCurrent(packRoot(depot, id)); } catch { cur = null; }
  if (!cur?.version) return none("not installed");
  const v = cur.version, dir = path.join(packRoot(depot, id), v);
  try {
    const meta = path.join(dir, ".depot");
    const [headBytes, sigBytes, manifestBytes] = await Promise.all(["head.json", "head.json.sig", "manifest.json"].map((f) => readFile(path.join(meta, f))));
    const trusted = [...keys, ...(await readLearnedKeys(depot, keys))];
    const h = checkHead(headBytes, sigBytes, trusted, { channel: packChannel(id), shell });
    if (!h.ok) return none(`version ${v} is refused: ${h.why}`, v);
    if (h.head.version !== v) return none(`version ${v} holds the head of ${h.head.version}`, v);
    const m = checkManifest(manifestBytes, h.head);
    if (!m.ok) return none(`version ${v} is refused: ${m.why}`, v);
    const p = checkPackManifest(m.manifest);
    if (!p.ok) return none(`version ${v} is refused: ${p.why}`, v);
    const files = new Map();
    let size = 0;
    for (const e of m.manifest.files) {
      const s = await stat(path.join(dir, ...e.path.split("/")));
      if (!s.isFile() || s.size !== e.size) return none(`version ${v} is not whole: ${e.path}`, v);
      files.set(e.path, { size: e.size, sha256: e.sha256 });
      size += e.size;
    }
    return { ok: true, why: "", id, version: v, dir, files, size };
  } catch {
    return none(`version ${v} is not whole`, v);
  }
}

/**
 * Asset packs. o: { depot (the depot folder), url (PACKS_URL), keys (the shipped update keys), shell (this shell's
 * version), fetch, now () => milliseconds }. Every answer is a plain object; nothing throws.
 *   status()            { off, why, packs: [{ id, version, size, files, why }], offered: [{ id, name, version, size, files, why }] }:
 *                       installed packs and refusals; then what the channel offers of o.list (PACK_LIST), none when off
 *   get(id, progress)   download, check and install; progress({ id, step, bytes, total }) as it goes. { ok, why, version }
 *   remove(id)          { ok, why }
 *   read(p)             a decoded URL path "/packs/<id>/<path>": { bytes, type }, or null if refused
 */
export function createPacks(o) {
  const { depot, url = PACKS_URL, keys = [], shell, fetch = globalThis.fetch, now = () => Date.now(), list = PACK_LIST } = o;
  const trusted = keys.filter((k) => typeof k === "string" && /^[0-9a-f]{64}$/.test(k));
  const base = url ? channelBase(url) : null;
  const off = !url ? "Downloads are off. No pack address is set."
    : !base ? "Downloads are off. The pack address is not https."
    : trusted.length === 0 ? "Downloads are off. No signing key is set yet." : "";
  const chosen = new Map(); // id -> choosePack's answer, until the pack changes
  const refused = new Map(); // id -> the last get's refusal, in words
  const busy = new Set(); // ids being downloaded or removed
  const offers = new Map(); // id -> { at, offer }: what the channel offers, read again after OFFER_FOR
  const known = (Array.isArray(list) ? list : []).filter((k) => isPackId(k?.id) && typeof k.name === "string" && k.name.trim())
    .map((k) => ({ id: k.id, name: k.name.trim() }));

  const pack = (id) => {
    if (!chosen.has(id)) chosen.set(id, choosePack(depot, id, trusted, shell));
    return chosen.get(id);
  };

  async function status() {
    let ids = [];
    try { ids = (await readdir(packsDir(depot), { withFileTypes: true })).filter((d) => d.isDirectory() && isPackId(d.name)).map((d) => d.name); } catch { /* no packs yet */ }
    for (const id of refused.keys()) if (!ids.includes(id)) ids.push(id);
    const packs = [];
    for (const id of ids.sort()) {
      const p = await pack(id);
      const why = refused.get(id) ?? (p.ok ? "" : p.why === "not installed" ? "" : `Pack ${id} is not used: ${p.why}.`);
      if (!p.ok && !why) continue; // a folder left by a download that never finished, with nothing to say
      packs.push({ id, version: p.ok ? p.version : null, size: p.size, files: p.files ? p.files.size : 0, why });
    }
    const offered = off ? [] : await Promise.all(known.map(async (k) => ({ ...k, ...(await offer(k.id)) })));
    return { off: !!off, why: off, packs, offered };
  }

  /** What the channel offers of one pack: its signed head and manifest, checked, never installed. Kept for OFFER_FOR. */
  async function offer(id) {
    const had = offers.get(id);
    if (had && now() - had.at < OFFER_FOR) return had.offer;
    const none = (why) => ({ version: null, size: 0, files: 0, why });
    let answer;
    try {
      const at = `${base}${id}/`;
      const headBytes = await getBytes(fetch, `${at}head.json`, HEAD_MAX);
      const sigBytes = await getBytes(fetch, `${at}head.json.sig`, 64);
      const all = [...trusted, ...(await readLearnedKeys(depot, trusted))];
      const h = checkHead(headBytes, sigBytes, all, { channel: packChannel(id), shell, now: now() });
      if (!h.ok) return none(`The channel's offer of ${id} is refused: ${h.why}.`);
      const m = checkManifest(await getBytes(fetch, `${at}manifest.json`, MANIFEST_MAX), h.head);
      if (!m.ok) return none(`The channel's offer of ${id} is refused: ${m.why}.`);
      const p = checkPackManifest(m.manifest);
      if (!p.ok) return none(`The channel's offer of ${id} is refused: ${p.why}.`);
      answer = { version: h.head.version, size: m.manifest.files.reduce((n, e) => n + e.size, 0), files: m.manifest.files.length, why: "" };
    } catch (err) {
      return none(`The channel could not be read for ${id}: ${plain(err)}.`);
    }
    offers.set(id, { at: now(), offer: answer }); // only a good answer is kept; a failure is asked again next time
    return answer;
  }

  async function get(id, progress = () => {}) {
    if (!isPackId(id)) return { ok: false, why: "That is not a pack id." };
    if (off) return { ok: false, why: off };
    if (busy.has(id)) return { ok: false, why: `Pack ${id} is already being changed.` };
    busy.add(id);
    const say = (step, bytes, total) => { try { progress({ id, step, bytes, total }); } catch { /* a listener's fault is not ours */ } };
    const refuse = (why) => { refused.set(id, `Pack ${id} was not installed: ${why}.`); say("refused", 0, 0); return { ok: false, why: refused.get(id) }; };
    try {
      say("head", 0, 0);
      const at = `${base}${id}/`, root = packRoot(depot, id);
      const headBytes = await getBytes(fetch, `${at}head.json`, HEAD_MAX);
      const sigBytes = await getBytes(fetch, `${at}head.json.sig`, 64);
      const all = [...trusted, ...(await readLearnedKeys(depot, trusted))];
      const h = checkHead(headBytes, sigBytes, all, { channel: packChannel(id), shell, now: now() });
      if (!h.ok) return refuse(h.why);
      if (h.head.nextKey) return refuse("a pack head may not name a next key; keys change only through updates");
      const manifestBytes = await getBytes(fetch, `${at}manifest.json`, MANIFEST_MAX);
      const m = checkManifest(manifestBytes, h.head);
      if (!m.ok) return refuse(m.why);
      const p = checkPackManifest(m.manifest);
      if (!p.ok) return refuse(p.why);
      const total = m.manifest.files.reduce((n, e) => n + e.size, 0);
      let bytes = 0;
      say("download", 0, total);
      const r = await install(root, {
        headBytes, sigBytes, manifestBytes, keys: all, channel: packChannel(id), shell, now: now(), versionsAt: root,
        fetchChunk: async (entry, i) => { const b = await getBytes(fetch, `${at}chunks/${entry.chunks[i]}`, CHUNK); bytes += b.length; say("download", bytes, total); return b; },
        onStep: (s) => { if (s === "staged") say("check", bytes, total); },
      });
      chosen.delete(id);
      if (!r.ok) return refuse(r.why);
      refused.delete(id);
      await prune(root, root).catch(() => {});
      say("done", total, total);
      return { ok: true, why: r.why ? `Pack ${id}: ${r.why}.` : `Pack ${id} version ${r.version} is installed.`, version: r.version };
    } catch (err) {
      chosen.delete(id);
      return refuse(plain(err));
    } finally {
      busy.delete(id);
    }
  }

  async function remove(id) {
    if (!isPackId(id)) return { ok: false, why: "That is not a pack id." };
    if (busy.has(id)) return { ok: false, why: `Pack ${id} is being changed; try again when it is done.` };
    busy.add(id);
    try {
      refused.delete(id);
      chosen.delete(id);
      const root = packRoot(depot, id), gone = path.join(packsDir(depot), `.gone-${id}-${randomBytes(4).toString("hex")}`);
      try { await rename(root, gone); } catch (err) {
        if (err.code === "ENOENT") return { ok: false, why: `Pack ${id} is not installed.` };
        return { ok: false, why: `Pack ${id} was not removed: ${plain(err)}.` };
      }
      await rm(gone, { recursive: true, force: true }).catch(() => {});
      return { ok: true, why: `Pack ${id} is removed.` };
    } finally {
      chosen.delete(id);
      busy.delete(id);
    }
  }

  /** One pack file, checked against the pack's manifest as it is read. Only /packs/<id>/<path> of an installed pack. */
  async function read(p) {
    if (typeof p !== "string" || !p.startsWith("/packs/")) return null;
    const parts = p.split("/"), id = parts[2], rel = parts.slice(3).join("/");
    if (!isPackId(id) || !safePath(rel).ok || !PACK_TYPES[extOf(rel)] || busy.has(id)) return null;
    const k = await pack(id);
    const want = k.ok && k.files.get(rel);
    if (!want) return null;
    try {
      const dirReal = await realpath(k.dir), full = await realpath(path.join(dirReal, ...rel.split("/")));
      if (!full.startsWith(dirReal + path.sep)) return null; // no way out by links
      const bytes = await readFile(full);
      if (bytes.length !== want.size || sha256(bytes) !== want.sha256) return null;
      return { bytes, type: PACK_TYPES[extOf(rel)] };
    } catch { return null; }
  }

  return { status, get, remove, read };
}
