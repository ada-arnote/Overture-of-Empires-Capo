// SPDX-License-Identifier: AGPL-3.0-or-later
// For work on the app only (OVERTURE_DEV=1, run from the repository, never packaged): the asset packs in the repository's
// packs/ folder are served as if installed, so a pack can be heard or seen before any signing key exists. It wraps
// createPacks' answer and changes nothing else: an installed, signed pack of the same id still wins.
import { readdir, readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { isPackId, PACK_TYPES } from "./packs.js";
import { safePath } from "./depot/verify.js";

/** packs: createPacks' answer. root: the repository. Answers the same shape, with the repository's packs added. */
export function withRepoPacks(packs, root) {
  const dir = path.join(root, "packs");
  const repoIds = async () => {
    try { return (await readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory() && isPackId(d.name)).map((d) => d.name); }
    catch { return []; }
  };

  async function status() {
    const st = await packs.status();
    const have = new Set((st.packs || []).filter((p) => p.version && !p.why).map((p) => p.id));
    const extra = (await repoIds()).filter((id) => !have.has(id)).map((id) => ({ id, version: "dev", size: 0, files: 0, why: "" }));
    return { ...st, packs: [...(st.packs || []).filter((p) => !extra.some((e) => e.id === p.id)), ...extra] };
  }

  async function read(p) {
    const signed = await packs.read(p);
    if (signed || typeof p !== "string" || !p.startsWith("/packs/")) return signed;
    const parts = p.split("/"), id = parts[2], rel = parts.slice(3).join("/");
    const type = PACK_TYPES[path.posix.extname(rel).toLowerCase()];
    if (!isPackId(id) || !safePath(rel).ok || !type) return null;
    try {
      const base = await realpath(path.join(dir, id)), full = await realpath(path.join(base, ...rel.split("/")));
      if (!full.startsWith(base + path.sep)) return null; // no way out by links
      return { bytes: await readFile(full), type };
    } catch { return null; }
  }

  return { ...packs, status, read };
}
