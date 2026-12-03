// SPDX-License-Identifier: AGPL-3.0-or-later
// Overture of Empires, desktop shell: writing a small file whole or not at all. Plain Node, no Electron.
import { mkdir, open, rename } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";

// Windows can refuse a rename for a moment while a scanner holds the file. Try a few times.
export async function renameHard(from, to) {
  for (let i = 0; ; i++) {
    try { return await rename(from, to); }
    catch (e) { if (i >= 4 || !["EPERM", "EACCES", "EBUSY"].includes(e.code)) throw e; await new Promise((r) => setTimeout(r, 50 * (i + 1))); }
  }
}

// Writes a temp file next to the target, flushes it, then renames it over the target.
// A crash before the rename leaves the old file whole and a stray temp file that starts with a dot.
export async function writeWhole(file, bytes) {
  const dir = path.dirname(file);
  await mkdir(dir, { recursive: true });
  const temp = path.join(dir, `.${path.basename(file)}.${randomBytes(6).toString("hex")}.tmp`);
  const fh = await open(temp, "wx");
  try { await fh.writeFile(bytes); await fh.sync(); } finally { await fh.close(); }
  await renameHard(temp, file);
}
