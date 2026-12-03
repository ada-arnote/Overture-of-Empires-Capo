// SPDX-License-Identifier: AGPL-3.0-or-later
// Overture of Empires, desktop shell: the keys behind bridge.keys (docs/plans/bridge.md, calls 6 to 8).
// Plain Node, no Electron, so tests can run it with a fake encryptor. main.js hands in Electron's safeStorage.
// A key goes in and never comes out to a page: set, has and forget answer only { ok } or true/false.
// Only the shell's own ai module reads a key back, with reveal(), to add it to a request.
// On disk: keys.json in the root folder, { preset: base64 of the encrypted key }, written whole or not at all.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { writeWhole } from "./files.js";

export const MAX_KEY = 4096;
export const NO_CRYPT = "This computer cannot encrypt the key (the system keychain is not available), so the shell keeps no key. Nothing was saved.";

const refuse = (why) => { throw new Error(`refused: ${why}`); };

/**
 * root: an absolute folder. presets: the ids that may hold a key.
 * crypt: { available() -> bool, encrypt(text) -> Buffer, decrypt(Buffer) -> text }, Electron's safeStorage in the app.
 */
export function createKeys(root, presets, crypt) {
  if (typeof root !== "string" || !path.isAbsolute(root)) throw new Error("keys root must be an absolute path");
  const ids = new Set(presets), file = path.join(root, "keys.json");
  const checkPreset = (id) => { if (typeof id !== "string" || !ids.has(id)) refuse("unknown preset"); return id; };
  let kept = null; // { preset: base64 }, loaded once
  let queue = Promise.resolve(); // writes go one at a time

  async function load() {
    if (kept) return kept;
    let all = {};
    try {
      const d = JSON.parse(await readFile(file, "utf8"));
      if (d && typeof d === "object" && !Array.isArray(d)) for (const [k, v] of Object.entries(d)) if (ids.has(k) && typeof v === "string") all[k] = v;
    } catch { all = {}; } // missing or damaged: no keys
    return (kept ??= all);
  }
  const save = () => (queue = queue.then(() => writeWhole(file, Buffer.from(JSON.stringify(kept), "utf8"))));

  /** Keeps a key, encrypted. An empty key forgets that preset's key, as the page's setKey does. Never falls back to plain text. */
  async function set(preset, key) {
    checkPreset(preset);
    if (typeof key !== "string") refuse("key must be text");
    const k = key.trim();
    if (k.length > MAX_KEY) refuse("key too long");
    if (/[\s\0]/.test(k)) refuse("a key has no spaces or line breaks");
    if (!k) return forget(preset);
    if (!crypt.available()) return { ok: false, error: NO_CRYPT };
    await load();
    kept[preset] = Buffer.from(crypt.encrypt(k)).toString("base64");
    await save();
    return { ok: true };
  }

  /** True when a key is kept for the preset and this computer can still read it. The answer only. */
  async function has(preset) {
    checkPreset(preset);
    return !!(await reveal(preset));
  }

  /** Forgets one preset's key, or every key when no preset is given. */
  async function forget(preset) {
    if (preset !== undefined && preset !== null) checkPreset(preset);
    await load();
    if (preset == null) kept = {}; else delete kept[preset];
    await save();
    return { ok: true };
  }

  /** For the shell only (the ai module), never bridged: the key in plain text, or "" when none can be read. */
  async function reveal(preset) {
    if (!ids.has(preset)) return "";
    const blob = (await load())[preset];
    if (!blob || !crypt.available()) return "";
    try { return String(crypt.decrypt(Buffer.from(blob, "base64")) || ""); } catch { return ""; } // made on another computer or account
  }

  return Object.freeze({ set, has, forget, reveal, file });
}
