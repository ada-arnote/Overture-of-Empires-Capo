// SPDX-License-Identifier: AGPL-3.0-or-later
// The only thing a page gets from the shell: the bridge (docs/plans/bridge.md). The spike carries info, saves, keys and ai.
// Sandboxed preloads must be CommonJS, hence .cjs.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("bridge", Object.freeze({
  info: () => ipcRenderer.invoke("bridge:info"),
  saves: Object.freeze({
    write: (kind, name, data) => ipcRenderer.invoke("bridge:saves.write", kind, name, data),
    list: (kind) => ipcRenderer.invoke("bridge:saves.list", kind),
    read: (id) => ipcRenderer.invoke("bridge:saves.read", id),
    remove: (id) => ipcRenderer.invoke("bridge:saves.remove", id),
  }),
  // A key goes in and never comes back: set, has and forget answer { ok } or true/false.
  keys: Object.freeze({
    set: (preset, key) => ipcRenderer.invoke("bridge:keys.set", preset, key),
    has: (preset) => ipcRenderer.invoke("bridge:keys.has", preset),
    forget: (preset) => ipcRenderer.invoke("bridge:keys.forget", preset),
  }),
  // The shell makes the call and adds the key. setAddress keeps the custom preset's address, on this computer only.
  ai: Object.freeze({
    ask: (route, prompt, opts) => ipcRenderer.invoke("bridge:ai.ask", route, prompt, opts),
    cancel: (askId) => ipcRenderer.invoke("bridge:ai.cancel", askId),
    setAddress: (preset, base) => ipcRenderer.invoke("bridge:ai.setAddress", preset, base),
  }),
}));
