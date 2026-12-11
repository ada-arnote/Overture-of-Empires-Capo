// SPDX-License-Identifier: AGPL-3.0-or-later
// Makes the free music and sounds pack (packs/audio-free, the desktop app's optional download; ruling 197).
//   node tools/audio-pack.mjs --list            fetch the sources named in tools/audio-sources.json and list the files in each
//   node tools/audio-pack.mjs                   fetch, check each source's licence, convert every item to .ogg at a set loudness,
//                                               write packs/audio-free/ (the files, index.txt, CREDITS.txt) and its rows in CREDITS.csv
//   --cache <dir>   where downloads are kept (default .audio-cache/, ignored by git)
//   --lock          write the sources' SHA-256 sums into tools/audio-sources.lock.json (otherwise a known sum is checked)
// Only pages that name the licence we need (CC0, or CC BY with a credit) are used; a page that does not is refused, and nothing is
// taken from anywhere else. Needs ffmpeg and ffprobe on the path. Sources: OpenGameArt pages; nothing is fetched except the page
// and the file it links to.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PACK = "audio-free", OUT = path.join(root, "packs", PACK);
const UA = "capo-audio-tool/0.1", MAX_DOWNLOAD = 64 * 1024 * 1024, AUDIO = /\.(ogg|wav|mp3|flac|aiff?)$/i;
/** The page's licence name for each licence we accept, as CREDITS.csv writes it. */
const PAGE_NAME = { "CC0-1.0": "CC0", "CC-BY-4.0": "CC-BY 4.0", "CC-BY-3.0": "CC-BY 3.0" };
const TODAY = "2026-12-11";

// ---- reading what a page says ----
export const parsePage = (html) => ({
  licences: [...new Set([...html.matchAll(/license-name'>([^<]+)</g)].map((m) => m[1].trim()))],
  files: [...new Set([...html.matchAll(/href="(https:\/\/opengameart\.org\/sites\/default\/files\/[^"?]+\.(?:ogg|wav|mp3|flac|zip))/g)].map((m) => m[1]))],
});
/** The file a source means: the one link on its page whose decoded name matches `pick`. */
export function chooseFile(files, pick) {
  const hit = files.filter((f) => new RegExp(pick, "i").test(decodeURIComponent(f.split("/").pop())));
  if (hit.length !== 1) throw new Error(`${hit.length} files match ${pick} (wanted one)`);
  return hit[0];
}

// ---- zip, read with what Node has: stored and deflated members only, flat names only (no path can escape) ----
export function unzip(buf, into, keep = AUDIO) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error("not a zip");
  const n = buf.readUInt16LE(e + 10);
  let p = buf.readUInt32LE(e + 16);
  const got = [];
  for (let i = 0; i < n; i++, p += 46 + buf.readUInt16LE(p + 28) + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32)) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("zip directory is damaged");
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24), name = buf.toString("utf8", p + 46, p + 46 + buf.readUInt16LE(p + 28)), local = buf.readUInt32LE(p + 42);
    const base = name.split("/").pop();
    if (!base || name.endsWith("/") || !keep.test(base) || base.startsWith(".")) continue;
    if (usize > MAX_DOWNLOAD) throw new Error(`${name} is too large`);
    const at = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28), raw = buf.subarray(at, at + csize);
    const data = method === 0 ? raw : method === 8 ? inflateRawSync(raw) : null;
    if (!data || data.length !== usize) throw new Error(`${name}: cannot be read`);
    const safe = base.replace(/[^\w.\- ()\[\]]/g, "_");
    writeFileSync(path.join(into, safe), data);
    got.push(safe);
  }
  return got;
}

// ---- fetching ----
async function get(url, text = false) {
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length > MAX_DOWNLOAD) throw new Error(`${url}: larger than ${MAX_DOWNLOAD / 1048576} MB`);
  return text ? b.toString("utf8") : b;
}
const sha = (b) => createHash("sha256").update(b).digest("hex");

/** One source, fetched into cache/<id>/files/: its licence read first, its file checked against a known sum. Returns { dir, file, sha256 }. */
async function source(id, s, cache, lock) {
  const dir = path.join(cache, id), files = path.join(dir, "files");
  const page = parsePage(await get(s.page, true)), want = PAGE_NAME[s.licence];
  if (!want) throw new Error(`${id}: licence ${s.licence} is not one we ship`);
  if (!page.licences.includes(want)) throw new Error(`${id}: its page lists ${page.licences.join(", ") || "no licence"}, not ${want}; refused`);
  const url = chooseFile(page.files, s.pick), name = decodeURIComponent(url.split("/").pop());
  mkdirSync(files, { recursive: true });
  const marker = path.join(dir, "done.json");
  if (existsSync(marker)) { const m = JSON.parse(readFileSync(marker, "utf8")); if (m.url === url) return { dir: files, file: name, sha256: m.sha256 }; }
  rmSync(files, { recursive: true, force: true }); mkdirSync(files, { recursive: true });
  const bytes = await get(url), sum = sha(bytes);
  if (lock[id] && lock[id] !== sum) throw new Error(`${id}: ${name} is not the file we checked before (sum ${sum.slice(0, 12)}, expected ${lock[id].slice(0, 12)})`);
  if (/\.zip$/i.test(name)) unzip(bytes, files); else writeFileSync(path.join(files, name.replace(/[^\w.\- ()\[\]]/g, "_")), bytes);
  writeFileSync(marker, JSON.stringify({ url, sha256: sum }));
  return { dir: files, file: name, sha256: sum };
}

// ---- converting ----
const run = (cmd, args) => spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const duration = (f) => Number(run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).stdout) || 0;
const CUE = { I: -20, TP: -1.5, peak: -3, q: 4, maxSec: 3, fade: 0.06 }, BED = { I: -23, TP: -1.5, q: 3, fade: 2.5 };

/** One file to .ogg: trimmed (cues), brought to a set loudness (two passes of loudnorm; a clip under a second, which loudnorm cannot
 *  measure, is set by its peak), faded at the ends, mono for a cue and stereo for a bed. Returns the notes for CREDITS.csv. */
export function convert(input, output, o, tmp) {
  const cue = o.kind !== "bed", k = cue ? CUE : BED, wav = path.join(tmp, "step.wav");
  const pre = ["-vn", "-ac", cue ? "1" : "2", "-ar", "44100"];
  const trim = cue ? `silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.005,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.03,areverse,atrim=0:${o.maxSec ?? k.maxSec},asetpts=PTS-STARTPTS` : "anull";
  let r = run("ffmpeg", ["-y", "-v", "error", "-i", input, ...pre, "-af", trim, wav]);
  if (r.status) throw new Error(`ffmpeg: ${r.stderr.trim().slice(0, 200)}`);
  const len = duration(wav);
  if (len < 0.05) throw new Error(`${input}: nothing left after trimming`);
  const I = o.lufs ?? k.I;
  let norm, how;
  const m = len >= 1 ? run("ffmpeg", ["-v", "info", "-i", wav, "-af", `loudnorm=I=${I}:TP=${k.TP}:LRA=11:print_format=json`, "-f", "null", "-"]) : null;
  const j = m && /\{[^{}]*"input_i"[^{}]*\}/.exec(m.stderr);
  const meas = j && JSON.parse(j[0]);
  if (meas && Number.isFinite(Number(meas.input_i)) && Number(meas.input_i) > -60) {
    norm = `loudnorm=I=${I}:TP=${k.TP}:LRA=11:measured_I=${meas.input_i}:measured_TP=${meas.input_tp}:measured_LRA=${meas.input_lra}:measured_thresh=${meas.input_thresh}:offset=${meas.target_offset}:linear=true`;
    how = `loudness set to ${I} LUFS`;
  } else {
    const v = run("ffmpeg", ["-v", "info", "-i", wav, "-af", "volumedetect", "-f", "null", "-"]), peak = Number(/max_volume: (-?[\d.]+) dB/.exec(v.stderr)?.[1]);
    const to = o.peak ?? CUE.peak;
    norm = `volume=${(to - peak).toFixed(2)}dB`;
    how = `peak set to ${to} dB`;
  }
  const fade = Math.min(k.fade, len / 4), tail = o.loop ? "" : `,afade=t=out:st=${(len - fade).toFixed(3)}:d=${fade.toFixed(3)}`;
  const head = cue || !o.loop ? `afade=t=in:d=${cue ? 0.002 : 1.5}` : "anull";
  r = run("ffmpeg", ["-y", "-v", "error", "-i", wav, "-af", `${norm},${head}${tail}`, "-map_metadata", "-1", "-c:a", "libvorbis", "-q:a", String(k.q), output]);
  if (r.status) throw new Error(`ffmpeg: ${r.stderr.trim().slice(0, 200)}`);
  return `${cue ? "silence trimmed, " : ""}${how}, ${cue ? "mono" : "stereo"} Ogg Vorbis (quality ${k.q}) by tools/audio-pack.mjs`;
}

// ---- the pack's records ----
const csvCell = (x) => (/[",\n]/.test(x) ? `"${String(x).replace(/"/g, '""')}"` : String(x));
function writeCredits(rows) {
  const file = path.join(root, "CREDITS.csv"), text = readFileSync(file, "utf8"), eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/).filter((l, i) => l && (i === 0 || !l.startsWith(`packs/${PACK}/`)));
  writeFileSync(file, [...lines, ...rows.map((r) => r.map(csvCell).join(","))].join(eol) + eol);
}

async function main() {
  const args = process.argv.slice(2), list = args.includes("--list"), lockIt = args.includes("--lock");
  const cache = path.resolve(args.includes("--cache") ? args[args.indexOf("--cache") + 1] : path.join(root, ".audio-cache"));
  const spec = JSON.parse(readFileSync(path.join(root, "tools", "audio-sources.json"), "utf8"));
  const lockFile = path.join(root, "tools", "audio-sources.lock.json"), lock = existsSync(lockFile) ? JSON.parse(readFileSync(lockFile, "utf8")) : {};
  const have = {};
  for (const [id, s] of Object.entries(spec.sources)) {
    try { have[id] = await source(id, s, cache, lockIt ? {} : lock); } catch (e) { console.log(`STOP  ${id}: ${e.message}`); process.exitCode = 1; }
    if (have[id]) {
      if (lockIt) lock[id] = have[id].sha256;
      if (list) console.log(`${id} (${s.title}, ${have[id].file}): ${readdirSync(have[id].dir).sort().join(" | ")}`);
    }
  }
  if (lockIt) writeFileSync(lockFile, JSON.stringify(lock, null, 2) + "\n");
  if (list || process.exitCode) return;

  const tmp = path.join(cache, "tmp"); mkdirSync(tmp, { recursive: true });
  rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
  const index = { version: 1, cues: {}, beds: {} }, rows = [], credit = [];
  for (const it of spec.items) {
    const s = spec.sources[it.src], dir = have[it.src].dir, hit = readdirSync(dir).filter((f) => new RegExp(it.member, "i").test(f));
    if (hit.length !== 1) throw new Error(`${it.out}: ${hit.length} files in ${it.src} match ${it.member}`);
    const out = `${it.out}.ogg`, notes = convert(path.join(dir, hit[0]), path.join(OUT, out), { ...it, kind: it.role.startsWith("bed:") ? "bed" : "cue" }, tmp);
    const [kind, name] = it.role.split(":");
    if (kind === "cue") (index.cues[name] ||= []).push({ file: out, ...(it.level && { level: it.level }) });
    else (index.beds[name] ||= []).push({ file: out, level: it.level ?? 0.5, loop: !!it.loop });
    const title = `${it.title ?? s.title} (${hit[0]}), for the ${name} ${kind === "cue" ? "sound" : "music"} in the free music and sounds pack`;
    rows.push([`packs/${PACK}/${out}`, title, s.maker, s.licence, `${s.page} (${have[it.src].file})`, TODAY, notes]);
    credit.push(`${out}: ${s.title}${it.title ? `, ${it.title}` : ""}, by ${s.maker}. ${s.licence}. ${s.page}`);
    console.log(`ok    ${out}  <- ${hit[0]}  (${statSync(path.join(OUT, out)).size} bytes)`);
  }
  rmSync(tmp, { recursive: true, force: true });
  writeFileSync(path.join(OUT, "index.txt"), JSON.stringify(index, null, 1) + "\n"); // a pack may hold .txt but not .json
  writeFileSync(path.join(OUT, "CREDITS.txt"), `Capo's free music and sounds (the ${PACK} pack): every file is free to use and keep, from the sources below.\n` +
    "CC0-1.0 means its maker gave it to the public domain (https://creativecommons.org/publicdomain/zero/1.0/); no credit is needed, and one is given here.\n" +
    "Each file was cut, set to one loudness and saved as Ogg Vorbis by tools/audio-pack.mjs. Nothing here is from any game's own music or sounds.\n\n" + credit.join("\n") + "\n");
  writeCredits(rows);
  console.log(`${rows.length} files in packs/${PACK}/`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.log(`STOP  ${e.message}`); process.exitCode = 1; });
