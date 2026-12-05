// SPDX-License-Identifier: AGPL-3.0-or-later
// The only thing a page gets from the shell: the bridge (docs/plans/bridge.md). The spike carries info, saves, prefs, keys, ai, aibridge, update and packs.
// Sandboxed preloads must be CommonJS, hence .cjs.
// It runs in frames too, for the launcher's stage (desktop/frames.js), but gives the bridge only to the app's own pages: the
// shell refuses a call from anything else as well (it checks the calling frame's address on every call).
const { contextBridge, ipcRenderer } = require("electron");
const APP = "overture://app";

// This page's open calls. A page or frame that goes cancels them itself, so a game taken off the stage stops its asks at once;
// the shell's own watch (frames.js asker) stays as the second line.
const open = { ask: new Set(), call: new Set() };
addEventListener("pagehide", () => {
  for (const id of open.ask) ipcRenderer.invoke("bridge:ai.cancel", id).catch(() => {});
  for (const id of open.call) ipcRenderer.invoke("bridge:aibridge.cancel", id).catch(() => {});
});

let calls = 0;
/** One call to the Capo bridge, made by the shell. o.onLine(obj) gets each line of a streamed answer (true to stop); o.id names it for cancel. */
function relay(at, body, o = {}) {
  const id = typeof o.id === "string" ? o.id : `c${Date.now().toString(36)}${++calls}`, onLine = typeof o.onLine === "function" ? o.onLine : null;
  const hear = (_e, cid, d) => { if (cid === id && onLine && onLine(d) === true) ipcRenderer.invoke("bridge:aibridge.cancel", id); };
  if (onLine) ipcRenderer.on("bridge:aibridge.line", hear);
  open.call.add(id);
  return ipcRenderer.invoke("bridge:aibridge.call", id, at, body).finally(() => { open.call.delete(id); ipcRenderer.removeListener("bridge:aibridge.line", hear); });
}

let asks = 0;
/** One AI call, made by the shell, which adds the key. opts.onText(progress) hears a streamed reply as it comes;
 *  it stays here, and the shell is told only to stream. opts.askId names the ask for cancel. */
function ask(route, prompt, opts) {
  const { onText, ...rest } = opts && typeof opts === "object" ? opts : {};
  if (typeof onText !== "function") return ipcRenderer.invoke("bridge:ai.ask", route, prompt, opts);
  const id = typeof rest.askId === "string" ? rest.askId : `a${Date.now().toString(36)}${++asks}`;
  const hear = (_e, aid, part) => { if (aid === id) onText(part); };
  ipcRenderer.on("bridge:ai.part", hear);
  open.ask.add(id);
  return ipcRenderer.invoke("bridge:ai.ask", route, prompt, { ...rest, askId: id, stream: true }).finally(() => { open.ask.delete(id); ipcRenderer.removeListener("bridge:ai.part", hear); });
}

/** Download, check and install an asset pack. o.onProgress({ id, step, bytes, total }) hears how it goes. */
function getPack(id, o) {
  const on = o && typeof o.onProgress === "function" ? o.onProgress : null;
  const hear = (_e, p) => { if (p && p.id === id) on(p); };
  if (on) ipcRenderer.on("bridge:packs.progress", hear);
  return ipcRenderer.invoke("bridge:packs.get", id).finally(() => ipcRenderer.removeListener("bridge:packs.progress", hear));
}

// A frame's first, empty document (about:blank) is kept as the window of the app page it then loads, so the bridge is put
// there too; a frame that goes to any other origin gets a new window, and this preload again, which leaves it without one.
if (location.origin === APP || location.href === "about:blank") contextBridge.exposeInMainWorld("bridge", Object.freeze({
  info: () => ipcRenderer.invoke("bridge:info"),
  saves: Object.freeze({
    write: (kind, name, data) => ipcRenderer.invoke("bridge:saves.write", kind, name, data),
    list: (kind) => ipcRenderer.invoke("bridge:saves.list", kind),
    read: (id) => ipcRenderer.invoke("bridge:saves.read", id),
    remove: (id) => ipcRenderer.invoke("bridge:saves.remove", id),
  }),
  // Settings records, by name from the shell's fixed list (today only "look"). get answers the record or null;
  // set checks it, writes it whole and answers { ok, data } with unknown fields dropped, or is refused with a reason.
  prefs: Object.freeze({
    get: (name) => ipcRenderer.invoke("bridge:prefs.get", name),
    set: (name, data) => ipcRenderer.invoke("bridge:prefs.set", name, data),
  }),
  // A key goes in and never comes back: set, has and forget answer { ok } or true/false.
  keys: Object.freeze({
    set: (preset, key) => ipcRenderer.invoke("bridge:keys.set", preset, key),
    has: (preset) => ipcRenderer.invoke("bridge:keys.has", preset),
    forget: (preset) => ipcRenderer.invoke("bridge:keys.forget", preset),
  }),
  // The shell makes the call and adds the key. models lists a service's models. setAddress keeps the custom preset's address, on this computer only.
  ai: Object.freeze({
    ask,
    cancel: (askId) => ipcRenderer.invoke("bridge:ai.cancel", askId),
    setAddress: (preset, base) => ipcRenderer.invoke("bridge:ai.setAddress", preset, base),
    models: (preset) => ipcRenderer.invoke("bridge:ai.models", preset),
    usage: () => ipcRenderer.invoke("bridge:ai.usage"), // counts only: never a key, a prompt or a reply
  }),
  // The Capo bridge for the player's own AI app, started by the shell. start and status give how to connect; the page
  // token stays in the shell, which adds it to each call (only the page's /capo/ paths).
  aibridge: Object.freeze({
    start: () => ipcRenderer.invoke("bridge:aibridge.start"),
    stop: () => ipcRenderer.invoke("bridge:aibridge.stop"),
    status: () => ipcRenderer.invoke("bridge:aibridge.status"),
    call: relay,
    cancel: (id) => ipcRenderer.invoke("bridge:aibridge.cancel", id),
  }),
  // Signed updates (phase 2). status: { off, available, version, installed, why }. apply: the shell asks the player
  // in its own box first and installs only on yes; answers { ok, why, version }.
  update: Object.freeze({
    status: () => ipcRenderer.invoke("bridge:update.status"),
    apply: () => ipcRenderer.invoke("bridge:update.apply"),
  }),
  // Asset packs (phase 2). status: { off, why, packs: [{ id, version, size, files, why }], offered: [{ id, name, version,
  // size, files, why }] }. get and remove answer { ok, why }. url(id, path) is where a page loads a pack's file; the shell checks each read against the pack's manifest.
  packs: Object.freeze({
    status: () => ipcRenderer.invoke("bridge:packs.status"),
    get: getPack,
    remove: (id) => ipcRenderer.invoke("bridge:packs.remove", id),
    url: (id, p) => `overture://app/packs/${encodeURIComponent(String(id))}/${String(p).split("/").map(encodeURIComponent).join("/")}`,
  }),
}));
