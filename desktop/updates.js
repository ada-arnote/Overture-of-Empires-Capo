// SPDX-License-Identifier: AGPL-3.0-or-later
// Overture of Empires, desktop shell: the update check (plan phase 2, signed updates). Plain Node, no Electron.
// It reads the channel's signed head, checks it against the shipped keys (keys/update-keys.js) with the depot's
// checkHead, and says whether a newer version is there. It installs only through depot/stage.js, and only after
// the player says yes. It never blocks play: a check that fails, or a head that is expired or bad, is reported in
// words and the app keeps running what it has.
//
// The channel is one https folder:
//   head.json, head.json.sig    the signed head (depot/FORMAT.md)
//   manifest.json               the manifest the head names
//   chunks/<sha256>             each chunk, named by its SHA-256
import { CHUNK, checkHead, compareVersions, isVersion } from "./depot/verify.js";
import { install, noteGoodStart, noteStart, readCurrent, readLearnedKeys } from "./depot/stage.js";

/** The update channel's address (https only). Empty: no channel is set, and updates are off. */
export const CHANNEL_URL = "";
export const CHANNEL = "stable";

const HEAD_MAX = 16 * 1024, MANIFEST_MAX = 16 * 1024 * 1024, WAIT = 30 * 1000;
const HEX64 = /^[0-9a-f]{64}$/;

/** The channel folder's address with a closing "/", or null if it is not a plain https address. */
export function channelBase(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash) return null;
  return u.href.endsWith("/") ? u.href : `${u.href}/`;
}

/** The bytes at url, at most max of them. No redirects: the address checked is the address read. */
export async function getBytes(fetch, url, max) {
  const res = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(WAIT) });
  const name = url.slice(url.lastIndexOf("/") + 1);
  if (!res.ok) throw new Error(`the server answered ${res.status} for ${name}`);
  if (Number(res.headers.get("content-length")) > max) throw new Error(`${name} is too big`);
  const parts = [];
  let n = 0;
  if (res.body) for await (const p of res.body) {
    n += p.length;
    if (n > max) throw new Error(`${name} is too big`);
    parts.push(p);
  }
  return Buffer.concat(parts);
}

export const plain = (err) => String(err?.cause?.code || err?.message || err).replace(/\.$/, "");

/**
 * The update check. o: { root (the depot folder), url (CHANNEL_URL), channel, keys (the shipped public keys),
 * shell (this shell's version), shipped (the game version the app ships, used while nothing is installed),
 * fetch, now () => milliseconds }.
 * status() and check() answer { off, available, version, installed, why }; why is a sentence for the player.
 */
export function createUpdates(o) {
  const { root, url = CHANNEL_URL, channel = CHANNEL, keys = [], shell, shipped, fetch = globalThis.fetch, now = () => Date.now() } = o;
  const base = url ? channelBase(url) : null;
  const trusted = keys.filter((k) => typeof k === "string" && HEX64.test(k));
  const off = !url ? "Updates are off. No update address is set."
    : !base ? "Updates are off. The update address is not https."
    : trusted.length === 0 ? "Updates are off. No signing key is set yet." : "";
  let last = null, found = null, running = null, applying = null, note = "";

  const set = (r) => {
    last = { off: false, available: false, version: null, installed: null, ...r, why: note ? `${note} ${r.why}` : r.why };
    return last;
  };
  const installedNow = async () => {
    const cur = await readCurrent(root);
    return { cur, installed: cur?.version ?? (isVersion(shipped) ? shipped : null) };
  };

  function status() {
    if (off) return { off: true, available: false, version: null, installed: null, why: note ? `${note} ${off}` : off };
    const why = "Updates have not been checked yet.";
    return last ?? { off: false, available: false, version: null, installed: null, why: note ? `${note} ${why}` : why };
  }

  /** Read the channel's head and check it. Never throws. */
  function check() {
    if (off) return Promise.resolve(status());
    if (running) return running;
    running = (async () => {
      let installed = null;
      try {
        const now0 = now(), at = await installedNow(), cur = at.cur;
        installed = at.installed;
        const headBytes = await getBytes(fetch, `${base}head.json`, HEAD_MAX);
        const sigBytes = await getBytes(fetch, `${base}head.json.sig`, 64);
        const all = [...trusted, ...(await readLearnedKeys(root, trusted))];
        const h = checkHead(headBytes, sigBytes, all, { channel, shell, installed, now: now0, lastIssued: cur?.issued ?? null });
        found = null;
        if (!h.ok) return set({ installed, why: `Updates could not be checked: ${h.why}. The game keeps running this version.` });
        const v = h.head.version;
        if (cur?.bad.includes(v)) return set({ installed, why: `Version ${v} failed to start here before. It will not be installed again.` });
        if (installed && compareVersions(v, installed) === 0) return set({ installed, why: "This is the newest version." });
        found = { headBytes, sigBytes, version: v };
        return set({ available: true, version: v, installed, why: `Version ${v} is ready to install.` });
      } catch (err) {
        found = null;
        return set({ installed, why: `Updates could not be checked: ${plain(err)}. The game keeps running this version.` });
      }
    })().finally(() => { running = null; });
    return running;
  }

  /**
   * Install the version the last check found, through the depot. confirm(version) must answer true: the player's
   * yes. Answers { ok, why, version }. Never throws. The new version is used from the next start.
   */
  function apply(confirm) {
    if (off) return Promise.resolve({ ok: false, why: off });
    if (applying) return Promise.resolve({ ok: false, why: "An update is already being installed." });
    applying = (async () => {
      try {
        if (!found) await check();
        const f = found;
        if (!f) return { ok: false, why: status().why };
        if (typeof confirm !== "function" || (await confirm(f.version)) !== true) return { ok: false, why: "Not installed. The player said no." };
        const manifestBytes = await getBytes(fetch, `${base}manifest.json`, MANIFEST_MAX);
        const r = await install(root, {
          headBytes: f.headBytes, sigBytes: f.sigBytes, manifestBytes, keys: trusted, channel, shell, now: now(),
          fetchChunk: (entry, i) => getBytes(fetch, `${base}chunks/${entry.chunks[i]}`, CHUNK),
        });
        if (!r.ok) return { ok: false, why: `The update was not installed: ${r.why}.`, version: f.version };
        found = null;
        set({ installed: r.version, why: `Version ${r.version} is installed. It is used from the next start.` });
        return { ok: true, why: last.why, version: r.version };
      } catch (err) {
        return { ok: false, why: `The update was not installed: ${plain(err)}.` };
      }
    })().finally(() => { applying = null; });
    return applying;
  }

  /**
   * Call as the app starts. After two starts of a version that never reached started(), this one (the third) goes back
   * to the previous version, or to the app's own copy if there is none. Never throws.
   */
  let begun = null;
  function starting() {
    begun ??= (async () => {
      try {
        const r = await noteStart(root);
        if (r.rolledBack) note = r.version
          ? `Version ${r.from} did not start twice, so the app went back to version ${r.version}.`
          : `The update to version ${r.from} did not start twice, so the app went back to its own copy.`;
        return r;
      } catch { return { version: null, rolledBack: false }; }
    })();
    return begun;
  }
  /** Call once the first page has loaded (after starting, which it waits for). Never throws. */
  async function started() {
    await begun;
    try { await noteGoodStart(root); } catch { /* a start is not stopped by its count */ }
  }

  /** Add a sentence for the player to what status() says, such as why the app runs the copy it came with. */
  function notice(text) {
    if (typeof text === "string" && text) note = note ? `${note} ${text}` : text;
  }

  return { status, check, apply, starting, started, notice };
}
