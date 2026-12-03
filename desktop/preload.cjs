// SPDX-License-Identifier: AGPL-3.0-or-later
// The only thing a page gets from the shell: the bridge (docs/plans/bridge.md). The spike carries one call.
// Sandboxed preloads must be CommonJS, hence .cjs.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("bridge", Object.freeze({
  info: () => ipcRenderer.invoke("bridge:info"),
}));
