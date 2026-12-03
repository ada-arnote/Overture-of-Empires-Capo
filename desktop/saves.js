// SPDX-License-Identifier: AGPL-3.0-or-later
// Overture of Empires, desktop shell: the saves folder behind bridge.saves (docs/plans/bridge.md, calls 2 to 5).
// Plain Node, no Electron, so tests can run it and another shell could reuse it.
// Layout under the root folder: saves/<kind>/<name>.json, and removed saves in bin/saves/<kind>/.
import { mkdir, open, readdir, readFile, rename, stat } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";

// The kinds of save the pages make today. Anything else is refused.
export const KINDS = Object.freeze(["table", "story", "campaign", "ledger", "scenario"]);
export const MAX_BYTES = 2 * 1024 * 1024;
export const MAX_NAME = 64;

const KIND_SET = new Set(KINDS);
// A save's file name: letters, digits and dashes, then .json. Temp files start with a dot, so they never match.
const FILE = /^[A-Za-z0-9-]{1,64}\.json$/;

const refuse = (why) => { throw new Error(`refused: ${why}`); };

function checkKind(kind) {
  if (typeof kind !== "string" || !KIND_SET.has(kind)) refuse("unknown kind");
  return kind;
}

// Strips a name to letters, digits and dashes. Spaces and other runs become one dash. Capped in length.
export function cleanName(name) {
  if (typeof name !== "string") refuse("name must be text");
  const out = name.replace(/[^A-Za-z0-9-]+/g, "-").replace(/-{2,}/g, "-").replace(/^-+|-+$/g, "").slice(0, MAX_NAME).replace(/-+$/, "");
  if (!out) refuse("empty name");
  return out;
}

// An id is "<kind>/<file>". Both parts are checked, so an id cannot point outside the saves folder.
function parseId(id) {
  if (typeof id !== "string") refuse("bad id");
  const m = /^([a-z]+)\/([^/\\]+)$/.exec(id);
  if (!m || !KIND_SET.has(m[1]) || !FILE.test(m[2])) refuse("bad id");
  return { kind: m[1], file: m[2] };
}

// Windows can refuse a rename for a moment while a scanner holds the file. Try a few times.
async function renameHard(from, to) {
  for (let i = 0; ; i++) {
    try { return await rename(from, to); }
    catch (e) { if (i >= 4 || !["EPERM", "EACCES", "EBUSY"].includes(e.code)) throw e; await new Promise((r) => setTimeout(r, 50 * (i + 1))); }
  }
}

export function createSaves(root) {
  if (typeof root !== "string" || !path.isAbsolute(root)) throw new Error("saves root must be an absolute path");
  const savesDir = path.join(root, "saves"), binDir = path.join(root, "bin", "saves");
  const folder = (kind) => path.join(savesDir, checkKind(kind));

  // Writes a temp file in the same folder, flushes it to disk, then renames it over the old save.
  // A crash before the rename leaves the old file whole and a stray temp file, which list() ignores.
  async function write(kind, name, data) {
    const dir = folder(kind), base = cleanName(name);
    let text;
    try { text = JSON.stringify(data); } catch { refuse("data is not JSON"); }
    if (text === undefined) refuse("data is not JSON");
    const bytes = Buffer.from(text, "utf8");
    if (bytes.length > MAX_BYTES) refuse("save larger than 2 MB");
    await mkdir(dir, { recursive: true });
    const file = `${base}.json`, target = path.join(dir, file);
    const temp = path.join(dir, `.${base}.${randomBytes(6).toString("hex")}.tmp`);
    const fh = await open(temp, "wx");
    try { await fh.writeFile(bytes); await fh.sync(); } finally { await fh.close(); }
    await renameHard(temp, target);
    return { id: `${kind}/${file}` };
  }

  // Lists one kind's saves, newest first. A missing folder is an empty list.
  async function list(kind) {
    const dir = folder(kind);
    let entries;
    try { entries = await readdir(dir, { withFileTypes: true }); }
    catch (e) { if (e.code === "ENOENT") return []; throw e; }
    const out = [];
    for (const d of entries) {
      if (!d.isFile() || !FILE.test(d.name)) continue;
      try {
        const s = await stat(path.join(dir, d.name));
        out.push({ id: `${kind}/${d.name}`, name: d.name.slice(0, -5), size: s.size, when: s.mtimeMs });
      } catch { /* gone between readdir and stat */ }
    }
    return out.sort((a, b) => b.when - a.when || a.name.localeCompare(b.name));
  }

  // Reads and parses one save. A damaged or missing file returns { error } and is left exactly as it is.
  async function read(id) {
    const { kind, file } = parseId(id);
    let text;
    try { text = await readFile(path.join(savesDir, kind, file), "utf8"); }
    catch (e) { return { error: e.code === "ENOENT" ? "not found" : "unreadable" }; }
    try { return JSON.parse(text); }
    catch { return { error: "damaged" }; }
  }

  // Moves a save to the bin. Nothing is deleted. The bin copy gets a time stamp so names never clash.
  async function remove(id) {
    const { kind, file } = parseId(id);
    const from = path.join(savesDir, kind, file), dir = path.join(binDir, kind);
    await mkdir(dir, { recursive: true });
    const to = path.join(dir, `${Date.now()}-${randomBytes(3).toString("hex")}-${file}`);
    try { await renameHard(from, to); }
    catch (e) { if (e.code === "ENOENT") return { ok: false, error: "not found" }; throw e; }
    return { ok: true };
  }

  return Object.freeze({ write, list, read, remove, savesDir, binDir });
}
