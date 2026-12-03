// SPDX-License-Identifier: AGPL-3.0-or-later
// Overture of Empires, desktop shell: phase 0 spike.
// Opens the existing pages from an app-only origin (overture://app), offline, with the shell's rules from the
// plan (3.5): context isolation, a sandboxed page, one narrow bridge, no other network, every permission refused
// unless a feature needs it.
import { app, BrowserWindow, ipcMain, protocol, session, shell } from "electron";
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createSaves } from "./saves.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(HERE); // the repository: the same files the website ships
const SCHEME = "overture", ORIGIN = `${SCHEME}://app`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".csv": "text/csv; charset=utf-8", ".bin": "application/octet-stream", ".rl": "application/octet-stream" };

// Which paths the app origin may serve. Takes the decoded URL path ("/site/index.html") and answers true or false.
// It runs before the file system is touched; the realpath check in resolve() still runs after it.
// Only the folders the shipped game reads: never docs, tests, tools, labs or anything hidden.
const SHIPPED = new Set(["src", "site", "play", "maps", "shelf"]);
// For work on the app only: OVERTURE_DEV=1 also serves test/, so the replay runner (test/replays.html) can run here.
if (process.env.OVERTURE_DEV === "1" && !app.isPackaged) SHIPPED.add("test");
function servable(p) {
  if (/[\0\\:]|(^|\/)\./.test(p)) return false; // no null bytes, back slashes, drive letters, dotfiles or ..
  return SHIPPED.has(p.split("/")[1]);
}

async function resolve(p) {
  if (p.endsWith("/")) p += "index.html";
  if (!servable(p) || !TYPES[path.extname(p).toLowerCase()]) return null;
  try {
    const base = await realpath(ROOT), full = await realpath(path.join(base, p));
    if (!full.startsWith(base + path.sep) || !(await stat(full)).isFile()) return null; // no way out by links or ..
    return full;
  } catch { return null; }
}

protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } }]);

const fromApp = (url) => typeof url === "string" && url.startsWith(ORIGIN + "/");
const external = (url) => { try { return ["https:", "mailto:"].includes(new URL(url).protocol); } catch { return false; } };

function open() {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 800, minHeight: 600, backgroundColor: "#1b1a17", title: "Overture of Empires",
    webPreferences: { preload: path.join(HERE, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, spellcheck: false },
  });
  win.removeMenu();
  // Leaving the app origin: web and mail links go to the system browser, everything else is dropped.
  win.webContents.on("will-navigate", (e, url) => { if (!fromApp(url)) { e.preventDefault(); if (external(url)) shell.openExternal(url); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (external(url)) shell.openExternal(url); return { action: "deny" }; });
  win.loadURL(`${ORIGIN}/site/index.html`);
}

app.whenReady().then(() => {
  protocol.handle(SCHEME, async (req) => {
    const u = new URL(req.url);
    if (u.host !== "app" || req.method !== "GET") return new Response("Not found", { status: 404 });
    let p; try { p = decodeURIComponent(u.pathname); } catch { return new Response("Not found", { status: 404 }); }
    const file = await resolve(p);
    if (!file) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain" } });
    return new Response(await readFile(file), { headers: { "Content-Type": TYPES[path.extname(file).toLowerCase()], "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" } });
  });

  // Offline in the spike: no page request leaves this computer. AI calls come back in phase 1, made by the shell.
  session.defaultSession.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] }, (_d, done) => done({ cancel: true }));
  // Every permission refused except copying to the clipboard and full screen.
  const allowed = new Set(["clipboard-sanitized-write", "fullscreen"]);
  session.defaultSession.setPermissionRequestHandler((_wc, perm, done) => done(allowed.has(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => allowed.has(perm));

  // Every bridge call checks that it comes from the app origin. saves.js checks the arguments.
  const handle = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (!fromApp(e.senderFrame?.url)) throw new Error("refused");
    return fn(...args);
  });
  const saves = createSaves(app.getPath("userData"));
  handle("bridge:info", () => ({ kind: "desktop", version: app.getVersion(), can: ["info", "saves.write", "saves.list", "saves.read", "saves.remove"] }));
  handle("bridge:saves.write", (kind, name, data) => saves.write(kind, name, data));
  handle("bridge:saves.list", (kind) => saves.list(kind));
  handle("bridge:saves.read", (id) => saves.read(id));
  handle("bridge:saves.remove", (id) => saves.remove(id));

  open();
});

app.on("window-all-closed", () => app.quit());
