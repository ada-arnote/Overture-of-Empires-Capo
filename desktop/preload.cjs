// SPDX-License-Identifier: AGPL-3.0-or-later
// The only thing a page gets from the shell: the bridge (docs/plans/bridge.md). The spike carries info and the saves calls.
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
}));
