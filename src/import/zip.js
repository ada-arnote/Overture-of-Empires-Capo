// SPDX-License-Identifier: AGPL-3.0-or-later
// Reading a bundle from a .zip, with no dependencies: the zip's directory is read here, and each entry is inflated with
// DecompressionStream("deflate-raw") (browsers and Node 18+). A zip is an untrusted file: every size in it is checked
// before anything is inflated, and the inflated bytes are counted as they come, never trusted from the header.

/** The caps on a zip. More refuses the whole zip. */
export const ZIP = {
  in: 80 * 1024 * 1024, // the zip file itself
  out: 200 * 1024 * 1024, // every entry inflated, counted together
  entries: 2000,
  ratio: 200, // inflated over stored, for an entry over 1 MB inflated: more is a zip bomb
  name: 400, // one path inside the zip, in bytes
};
const MB = 1024 * 1024;
const no = (why) => ({ ok: false, why });

let table = null;
/** The CRC-32 a zip stores for each entry. */
export function crc32(bytes) {
  if (!table) { table = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; } }
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = table[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Whether a path inside a zip is a plain relative path: no root, no drive, no backslash, no ".." or "." part, nothing hidden in it. */
export function plainPath(name) {
  if (!name || name.length > ZIP.name || /[\x00-\x1f\\:*?"<>|]/.test(name) || name.startsWith("/")) return false;
  const parts = name.replace(/\/$/, "").split("/");
  return parts.every((p) => p && p !== "." && p !== "..");
}

/**
 * The directory of a zip (Uint8Array), checked: {ok: true, entries: [{name, method, size, stored, crc, at}], read(entry)}
 * or {ok: false, why}. read(entry) inflates one entry to a Uint8Array, counting against ZIP.out, or throws with a reason.
 * Refused whole: too big, too many entries, zip64, an encrypted entry, a path trick, a name twice, a kind of packing
 * other than stored or deflate, sizes that do not fit the file, or a ratio past ZIP.ratio.
 */
export function readZip(bytes) {
  if (!(bytes instanceof Uint8Array)) return no("That file could not be read.");
  if (bytes.length > ZIP.in) return no("That zip is too big to read (80 MB at most).");
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = bytes.length;
  const u16 = (o) => v.getUint16(o, true), u32 = (o) => v.getUint32(o, true);
  // the end record: its signature, searched back from the end past a comment of up to 64 kB
  let end = -1;
  for (let i = n - 22; i >= Math.max(0, n - 22 - 65535); i--) if (u32(i) === 0x06054b50) { end = i; break; }
  if (end < 0) return no("That file is not a zip this importer reads.");
  const count = u16(end + 10), size = u32(end + 12), start = u32(end + 16);
  if (count === 0xffff || size === 0xffffffff || start === 0xffffffff) return no("That zip uses the large-zip format (zip64), which this importer does not read.");
  if (u16(end + 4) !== 0 || u16(end + 6) !== 0 || u16(end + 8) !== count) return no("That zip is split over several files, which this importer does not read.");
  if (count > ZIP.entries) return no(`That zip holds ${count} entries. The most this importer reads is ${ZIP.entries}.`);
  if (start + size > end) return no("That zip's directory does not fit the file.");
  const entries = [], names = new Set(), utf8 = new TextDecoder("utf-8", { fatal: false });
  let at = start, total = 0;
  for (let i = 0; i < count; i++) {
    if (at + 46 > end || u32(at) !== 0x02014b50) return no("That zip's directory is broken.");
    const flags = u16(at + 8), method = u16(at + 10), crc = u32(at + 16), stored = u32(at + 20), sizeOut = u32(at + 24);
    const nl = u16(at + 28), el = u16(at + 30), cl = u16(at + 32), local = u32(at + 42);
    if (at + 46 + nl > end) return no("That zip's directory is broken.");
    const name = utf8.decode(bytes.subarray(at + 46, at + 46 + nl));
    at += 46 + nl + el + cl;
    if (flags & 1) return no("That zip holds an encrypted entry. Encrypted zips are refused.");
    if (!plainPath(name)) return no("That zip holds a path that points outside it or is not plain. It is refused.");
    if (names.has(name)) return no("That zip holds the same name twice. It is refused.");
    names.add(name);
    if (name.endsWith("/")) continue; // a folder
    if (method !== 0 && method !== 8) return no(`That zip packs ${name.slice(0, 60)} in a way this importer does not read (only stored and deflate).`);
    if (method === 0 && stored !== sizeOut) return no("That zip's sizes do not agree. It is refused.");
    if (stored === 0xffffffff || sizeOut === 0xffffffff) return no("That zip uses the large-zip format (zip64), which this importer does not read.");
    if (sizeOut > MB && sizeOut > stored * ZIP.ratio) return no("That zip unpacks to far more than it holds, like a zip bomb. It is refused.");
    if ((total += sizeOut) > ZIP.out) return no("That zip unpacks to more than 200 MB. It is refused.");
    // the entry's own header: where its bytes start, inside the file and before the directory
    if (local + 30 > start || u32(local) !== 0x04034b50) return no("That zip's entries do not fit the file.");
    const data = local + 30 + u16(local + 26) + u16(local + 28);
    if (data + stored > start) return no("That zip's entries do not fit the file.");
    entries.push({ name, method, size: sizeOut, stored, crc, at: data });
  }
  let used = 0;
  /** One entry's bytes, inflated and counted: never more than its header says, nor past the zip's whole cap. */
  const read = async (e) => {
    const raw = bytes.subarray(e.at, e.at + e.stored);
    let out;
    if (e.method === 0) out = raw.slice();
    else {
      const parts = [];
      let got = 0;
      const r = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
      try {
        for (;;) {
          const { done, value } = await r.read();
          if (done) break;
          got += value.length;
          if (got > e.size || used + got > ZIP.out) { r.cancel().catch(() => {}); throw new Error("It unpacks to more than its header says, like a zip bomb. It is refused."); }
          parts.push(value);
        }
      } catch (x) { throw new Error(/zip bomb/.test(x?.message) ? x.message : `${e.name.slice(0, 60)} could not be unpacked.`); }
      out = new Uint8Array(got);
      let o = 0;
      for (const p of parts) { out.set(p, o); o += p.length; }
    }
    if (out.length !== e.size || crc32(out) !== e.crc) throw new Error(`${e.name.slice(0, 60)} is damaged: its check does not match.`);
    used += out.length;
    return out;
  };
  return { ok: true, entries, read };
}

/** Names the format may give its bundle file, when the zip holds more than one .json at the top. */
const BUNDLE_NAMES = ["bundle.json", "scenario-bundle.json", "scenario.json"];
const top = (e) => !e.name.includes("/");
/** A map asset that names a file inside the zip, as {path} or {file}. */
const SLOTS = ["regionsGeojson", "colors"];

/**
 * A bundle out of a zip: the one .json at the top, or the one the format names (bundle.json), parsed. Map assets that
 * name a file inside the zip ({path} or {file}) are read from it and put in place as data.
 * Returns {ok: true, raw, name, entries, files: [names read]} or {ok: false, why}.
 */
export async function bundleFromZip(bytes) {
  const z = readZip(bytes);
  if (!z.ok) return z;
  const json = z.entries.filter((e) => top(e) && /\.json$/i.test(e.name));
  const pick = json.length === 1 ? json[0] : json.find((e) => BUNDLE_NAMES.includes(e.name.toLowerCase())) || json.find((e) => /[.-]bundle\.json$/i.test(e.name));
  if (!pick) return no(json.length ? "That zip holds several .json files at the top, and none is named as the bundle (bundle.json)." : "That zip holds no .json file at the top, so it holds no bundle.");
  let text;
  try { text = new TextDecoder().decode(await z.read(pick)); } catch (x) { return no(`That zip is refused: ${x.message}`); }
  const files = [pick.name];
  let raw;
  try { raw = JSON.parse(text); } catch { return no(`${pick.name.slice(0, 60)} in that zip is not JSON, so it is not a bundle this importer reads.`); }
  const assets = raw && typeof raw === "object" && raw.assets && typeof raw.assets === "object" ? raw.assets : null;
  for (const k of SLOTS) {
    const slot = assets?.[k];
    if (!slot || typeof slot !== "object" || slot.data !== undefined) continue;
    const want = typeof slot.path === "string" ? slot.path : typeof slot.file === "string" ? slot.file : "";
    const e = want && z.entries.find((x) => x.name === want.replace(/^\.\//, ""));
    if (!e) continue;
    try { slot.data = JSON.parse(new TextDecoder().decode(await z.read(e))); files.push(e.name); } catch (x) { if (/bomb|damaged/.test(x?.message)) return no(`That zip is refused: ${x.message}`); }
  }
  return { ok: true, raw, name: pick.name, entries: z.entries.length, files };
}

/** Whether bytes start like a zip ("PK", then 3 4). */
export const isZip = (b) => b instanceof Uint8Array && b.length > 3 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4;
