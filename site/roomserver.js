// SPDX-License-Identifier: AGPL-3.0-or-later
// The room server's address (ruling 155; server/worker/), read from the one place it is set: the entry named "worker" in
// PLAY_ADDRESSES (site/config.js). Empty there, everything here says "none" and nothing is ever contacted.
// Plain code with no page and no network, so the website (site/rooms.js), the desktop shell (desktop/main.js lets the pages
// reach this address and nothing else) and the tools (tools/roompolicy.mjs writes it into the table pages' rule; npm run check
// holds them equal) all read it the same way.
import { PLAY_ADDRESSES } from "./config.js";

/** The worker's address from the named list, or null. Only a secure address, or this computer while trying it out. */
export function workerAddress(list = PLAY_ADDRESSES) {
  const a = (Array.isArray(list) ? list : []).find((x) => x && x.name === "worker")?.address || "";
  return /^https:\/\/[\w.-]+(?::\d+)?$/.test(a) || /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(a) ? a : null;
}

/** What a page's rule (connect-src) lists for the address: the address and its socket form, or nothing when none is set. */
export function workerSources(base = workerAddress()) {
  return base ? [base, base.replace(/^http/, "ws")] : [];
}

/** Whether a request goes to the room server: its scheme or the socket form of it, its host and port, and no more. */
export function toWorker(url, base = workerAddress()) {
  if (!base) return false;
  let u, b;
  try { u = new URL(url); b = new URL(base); } catch { return false; }
  const ok = b.protocol === "https:" ? ["https:", "wss:"] : ["http:", "ws:"];
  return ok.includes(u.protocol) && u.host === b.host && !u.username && !u.password;
}
