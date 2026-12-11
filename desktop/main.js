// SPDX-License-Identifier: AGPL-3.0-or-later
// Overture of Empires, desktop shell: phase 0 spike.
// Opens the existing pages from an app-only origin (overture://app), offline, with the shell's rules from the
// plan (3.5): context isolation, a sandboxed page, one narrow bridge, no other network, every permission refused
// unless a feature needs it.
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, protocol, safeStorage, screen, session, shell } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createSaves } from "./saves.js";
import { createPrefs, windowGround } from "./prefs.js";
import { createKeys } from "./keys.js";
import { createAi, keyed } from "./ai.js";
import { createAibridge } from "./aibridge.js";
import { createWinstate, MIN, restore, settle, steady } from "./winstate.js";
import { about, LICENCE_URL, menu, NAME, shortcuts } from "./menu.js";
import { CHANNEL, createUpdates } from "./updates.js";
import { BRIDGE_SCRIPT, chooseGame, createServe, NO_UPDATE, servedVersion } from "./game.js";
import { UPDATE_KEYS } from "./keys/update-keys.js";
import { createPacks } from "./packs.js";
import { withRepoPacks } from "./devpacks.js";
import { asker, frameAllowed, goTo, pageHeaders, stageOn, stageScript } from "./frames.js";
import { createQuit } from "./quit.js";
import { SCHEME as LINK_SCHEME, targetFromArgs } from "./openlink.js";
import { SOURCE_URL, VERSION } from "../site/config.js";
import { toWorker } from "../site/roomserver.js";
import { createServer } from "node:http";
import { loadTokens, makeBridge } from "../tools/capo-mcp.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(HERE); // the repository: the same files the website ships
const SCHEME = "overture", ORIGIN = `${SCHEME}://app`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".csv": "text/csv; charset=utf-8", ".bin": "application/octet-stream", ".rl": "application/octet-stream" };

// Which folders the app origin may serve (game.js's servable() checks each path against them, before the file system
// is touched; the realpath check still runs after it). Only the folders the game reads: never docs, tests, tools,
// labs or anything hidden. They are served from the chosen copy of the game (game.js): an installed update, or ROOT.
const SHIPPED = new Set(["src", "site", "play", "maps", "shelf"]);
// For work on the app only: OVERTURE_DEV=1 also serves test/, so the replay runner (test/replays.html) can run here.
if (process.env.OVERTURE_DEV === "1" && !app.isPackaged) SHIPPED.add("test");
protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } }]);
// A minimised or covered window keeps its timers at full speed: a live game's clock and room run on them, and the
// engine otherwise slows them to one a second and then about one a minute, which stalls the game (risk R6 of the
// unified UI plan). Not the windows' backgroundThrottling set to false: that also tells the page it is still shown, so
// it may go on drawing every frame while minimised. With these switches the page is hidden as usual (document.hidden,
// no requestAnimationFrame) and only its timers keep time; sockets were never slowed. The first switch lifts the
// one-a-second limit; the second, the one-a-minute limit the engine adds once a page has been hidden for a while.
app.commandLine.appendSwitch("disable-background-timer-throttling");
app.commandLine.appendSwitch("disable-features", "IntensiveWakeUpThrottling");

// One copy of the app at a time: a second launch hands over to the first, which comes to the front, and quits.
const first = app.requestSingleInstanceLock();
if (!first) app.quit();
let win = null;
// Leaving: saves being written are tracked; on quit the shell waits for them and its own steps, at most
// quit.js's DEADLINE, then exits without the quit events again.
const quit = createQuit({ go: () => app.exit(0) });
// "Open in the desktop app" links (openlink.js): the app opens only the address openlink.js builds from one, never the
// link itself. On a cold start it waits for the first page (a good start, below); a second launch hands its link over, and a
// game's link then goes to the launcher's stage, which asks before it replaces a game that is on (go, below; plan 6.7).
let linked = first ? targetFromArgs(process.argv, ORIGIN) : null;
app.on("second-instance", (_e, argv) => {
  const to = targetFromArgs(argv, ORIGIN);
  if (!win || win.isDestroyed()) { if (to) linked = to; return; }
  if (to) go(to);
  front(win);
});

// Brings the window to the front for a link. Windows may refuse focus to a program it did not see the player start
// (a link opened from a browser), so the window is lifted above the others for a moment, then focused.
function front(w) {
  if (!w || w.isDestroyed()) return;
  if (w.isMinimized()) w.restore();
  w.show();
  w.setAlwaysOnTop(true);
  w.focus();
  w.moveTop();
  setTimeout(() => { if (!w.isDestroyed()) w.setAlwaysOnTop(false); }, 200);
}

const fromApp = (url) => typeof url === "string" && url.startsWith(ORIGIN + "/");
const external = (url) => { try { return ["https:", "mailto:"].includes(new URL(url).protocol); } catch { return false; } };

const HOME = `${ORIGIN}/site/index.html`; // the website's front page: About, Credits opens it
const START = `${ORIGIN}/site/home.html`; // the app's own home: the first page, and Game, Home; it holds the stage (frames.js)
const ABOUT = `${ORIGIN}/site/about.html`; // Help, About and Help, Keyboard shortcuts (#keys): a page in a small window of its own
const DEV = process.env.OVERTURE_DEV === "1" && !app.isPackaged;

// Opens the home page's Credits, scrolls to it and moves the focus to its summary, so a keyboard or screen reader
// user lands where the eye does.
const CREDITS = 'const d = document.querySelector("details.credits"); if (d) { d.open = true; d.scrollIntoView(); '
  + 'const s = d.querySelector("summary"); if (s) s.focus({ preventScroll: true }); }';
const credits = () => { if (win && !win.isDestroyed()) win.webContents.executeJavaScript(CREDITS).catch(() => {}); };

// The shell's own trips to a page: a link from outside, Help's places, About's Credits, a link out of the Help window. On the
// launcher they never load over the game on its stage (frames.js goTo): a place of the launcher opens in it with the game kept,
// a game's page goes to the stage (which asks first when another game is on), and any other page asks before the game is left.
// then() runs once the page has loaded, when one is loaded.
async function go(to, then) {
  if (!win || win.isDestroyed()) return;
  const wc = win.webContents, how = goTo(wc.getURL(), to, START, stageOn(wc.mainFrame, START, fromApp));
  if (how === "hash" || how === "stage") { wc.executeJavaScript(stageScript(how, to)).catch(() => {}); return; }
  if (how === "ask") {
    const { response } = await dialog.showMessageBox(win, { type: "question", title: "Leave the game?", message: "Leave the game in Now playing?",
      detail: "This page opens in place of the launcher, and the game on the stage is closed. It keeps itself as it goes, so Continue opens it again. A live game with a friend is left.",
      buttons: ["Leave the game", "Stay"], defaultId: 1, cancelId: 1, noLink: true });
    if (response !== 0 || win.isDestroyed()) return;
  }
  if (then) win.webContents.once("did-finish-load", then);
  win.loadURL(to);
}

// The update check (updates.js): off until the owner sets a channel and a key. Its words show in the About box.
let updates = null;
async function askUpdate(version) {
  if (!win || win.isDestroyed()) return false;
  const { response } = await dialog.showMessageBox(win, { type: "question", title: "Install update", message: `Install version ${version}?`,
    detail: "It downloads now and is used from the next start. You can keep playing while it downloads.",
    buttons: ["Install", "Not now"], defaultId: 0, cancelId: 1, noLink: true });
  return response === 0;
}
async function applyUpdate() {
  const r = await updates.apply(askUpdate);
  if (r.why && !/said no/.test(r.why) && win && !win.isDestroyed())
    dialog.showMessageBox(win, { type: r.ok ? "info" : "warning", title: "Update", message: r.ok ? "Update installed" : "Update not installed", detail: r.why, buttons: ["Close"], noLink: true }).catch(() => {});
  return r;
}

// The About box: the app's name, versions, maker, licence, source and the update check's words. Credits are the home page's own.
async function showAbout() {
  if (!win || win.isDestroyed()) return;
  const a = about({ shell: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome }, updates?.status());
  // The game's version is the served copy's (game.js, servedVersion), which an installed update may change.
  const v = serve ? await servedVersion(serve, VERSION) : VERSION;
  if (v !== VERSION) a.detail = a.detail.replace(`Version ${VERSION}.`, `Version ${v}, from an update. The app came with ${VERSION}.`);
  const { response } = await dialog.showMessageBox(win, { type: "info", ...a, defaultId: 0, cancelId: 0, noLink: true });
  if (response === 1) shell.openExternal(SOURCE_URL);
  if (response === 2 && !win.isDestroyed()) go(HOME, credits);
  if (response === 3) applyUpdate();
}

async function showShortcuts(template) {
  if (!win || win.isDestroyed()) return;
  await dialog.showMessageBox(win, { type: "info", ...shortcuts(template), defaultId: 0, cancelId: 0, noLink: true });
}

// Help, About and Help, Keyboard shortcuts: the app's own page (site/about.html) in a small window over the game, so the
// game stays as it was and the words take the app's look, as a system box cannot. It has the main window's rules: the same
// sandboxed page and bridge, web and mail links to the system browser. A link to another page of the app (the front page's
// Credits) closes it and opens in the main window. A served copy without the page gets the plain system boxes.
let helpWin = null;
async function showHelp(part, template) {
  if (!win || win.isDestroyed()) return;
  if (!serve || !(await serve.read("/site/about.html"))) return part === "keys" ? showShortcuts(template) : showAbout();
  const url = `${ABOUT}${part === "keys" ? "#keys" : ""}`;
  if (helpWin && !helpWin.isDestroyed()) { helpWin.loadURL(url); helpWin.show(); helpWin.focus(); return; }
  const b = win.getBounds(), w = new BrowserWindow({
    parent: win, width: Math.min(720, b.width), height: Math.min(820, b.height), minWidth: 360, minHeight: 320, show: false,
    backgroundColor: "#22364f", title: part === "keys" ? "Keyboard shortcuts" : `About ${NAME}`, autoHideMenuBar: true,
    webPreferences: { preload: path.join(HERE, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, spellcheck: false },
  });
  helpWin = w;
  w.removeMenu();
  w.once("ready-to-show", () => w.show());
  w.on("closed", () => { if (helpWin === w) helpWin = null; });
  w.webContents.on("will-navigate", (e, to) => {
    if (fromApp(to) && to.startsWith(ABOUT)) return;
    e.preventDefault();
    if (external(to)) { shell.openExternal(to); return; }
    if (!fromApp(to) || !win || win.isDestroyed()) return;
    w.close();
    if (to.startsWith(`${HOME}#credits`)) go(HOME, credits); else go(to);
  });
  w.webContents.setWindowOpenHandler(({ url: to }) => { if (external(to)) shell.openExternal(to); return { action: "deny" }; });
  w.loadURL(url);
}

async function open(winstate, prefs) {
  // The size, place and maximised state of the last run; the place only if it is still on a connected display.
  const at = restore(await winstate.load(), screen.getAllDisplays().map((d) => d.workArea));
  // The player's look is read first, so the window opens in its ground colour and the page does not flash
  // (docs/plans/launcher-ui.md, 9). No record: War Tent dark.
  const look = await prefs.get("look").catch(() => null);
  win = new BrowserWindow({
    width: at.width, height: at.height, ...(at.x !== undefined && { x: at.x, y: at.y }), minWidth: MIN.width, minHeight: MIN.height,
    show: false, backgroundColor: windowGround(look, nativeTheme.shouldUseDarkColors), title: "Overture of Empires",
    // The window draws no frame of its own: the page's bar (site/titlescreen.js) is the place to drag, and the system keeps
    // minimise, maximise and close in the overlay, so Windows snap layouts, Alt+Space and the keyboard all still work.
    titleBarStyle: "hidden", titleBarOverlay: { color: windowGround(look, nativeTheme.shouldUseDarkColors), symbolColor: "#eef2f7", height: 36 },
    // The preload also runs in frames, for the launcher's stage (frames.js): each frame gets its own isolated world and its own
    // bridge. Every page stays sandboxed and isolated, and Node is off everywhere. backgroundThrottling is left alone: the
    // engine switches at the top keep a hidden page's timers running and still stop its drawing.
    webPreferences: { preload: path.join(HERE, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, nodeIntegrationInSubFrames: true, webSecurity: true, spellcheck: false },
  });
  // Shown once the page has painted (maximize() would show it early, so it waits too). A page that never paints
  // still gets its window after three seconds.
  const reveal = () => { if (win.isDestroyed() || win.isVisible()) return; if (at.maximized) win.maximize(); win.show(); };
  win.once("ready-to-show", reveal);
  setTimeout(reveal, 3000);
  // Leaving the app origin: web and mail links go to the system browser, everything else is dropped.
  win.webContents.on("will-navigate", (e, url) => { if (!fromApp(url)) { e.preventDefault(); if (external(url)) shell.openExternal(url); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (external(url)) shell.openExternal(url); return { action: "deny" }; });
  // The stage's rule (frames.js): a frame loads only an app page, as a direct child of the launcher. Anything else (a frame in a
  // game page, a frame in a frame, a frame of another origin, the launcher inside itself) stops before it loads.
  win.webContents.on("will-frame-navigate", (d) => { if (!d.isMainFrame && !frameAllowed(d.url, d.frame?.parent ?? null, START, fromApp)) d.preventDefault(); });
  // The size, place and maximised state, kept in memory as they change outside full screen; nothing is re-applied,
  // so a window manager that moves or tiles the window is never fought. Written once, on close.
  let kept = null;
  const now = () => ({ ...win.getNormalBounds(), maximized: win.isMaximized(), fullScreen: win.isFullScreen() });
  const note = () => { if (!win.isDestroyed()) kept = steady(kept, now()); };
  for (const ev of ["resize", "move", "maximize", "unmaximize", "leave-full-screen"]) win.on(ev, note);
  note();
  // The state is written before the window goes: the close waits for it once, then goes on (the page may still stop it).
  let letGo = false;
  win.on("close", (e) => {
    if (letGo) { letGo = false; return; }
    e.preventDefault();
    const w = win;
    // A slow disk does not hold the window: it goes after half a second at most, and the quit still waits for the write.
    note();
    const saved = quit.track(winstate.save(settle(at, kept)));
    Promise.race([saved, new Promise((ok) => setTimeout(ok, 500))]).finally(() => { letGo = true; if (!w.isDestroyed()) w.close(); });
  });
  // A good start (depot/FORMAT.md, Failed starts) is the first page loading whole from the installed version: the first
  // page (START) served, and no file refused for not matching its manifest. Then the update check runs, in the background.
  win.webContents.once("did-finish-load", () => {
    const good = game.fromDepot && served.home && !serve.broken();
    (good ? updates.started() : Promise.resolve()).then(() => updates.check());
    if (linked && !win.isDestroyed()) { const to = linked; linked = null; win.loadURL(to); front(win); }
  });
  win.loadURL(START);
}

// The copy of the game being served (game.js), chosen once as the app starts, after the start is counted.
// Asset packs (packs.js) are served beside it, at /packs/<id>/<path>, from the depot's packs folder only.
let game = null, serve = null, packs = null;
const served = { home: false };

app.whenReady().then(async () => {
  if (!first) return;
  // The installed app answers its links; a copy run from the repository leaves this computer's settings alone.
  if (app.isPackaged && !app.isDefaultProtocolClient(LINK_SCHEME)) app.setAsDefaultProtocolClient(LINK_SCHEME);
  protocol.handle(SCHEME, async (req) => {
    const u = new URL(req.url);
    if (!serve || u.host !== "app" || req.method !== "GET") return new Response("Not found", { status: 404 });
    let p; try { p = decodeURIComponent(u.pathname); } catch { return new Response("Not found", { status: 404 }); }
    const file = p.startsWith("/packs/") ? await packs?.read(p) : await serve.read(p);
    if (!file) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain" } });
    if (`${ORIGIN}${u.pathname}` === START) served.home = true; // the first page the app opens
    return new Response(file.bytes, { headers: pageHeaders(file.type) }); // a page also says it may be framed by the app alone
  });

  // No page request leaves this computer, but for the room server once the owner has set its address (PLAY_ADDRESSES in
  // site/config.js; empty by default, and then nothing at all goes out): that address and its socket form, nothing else
  // (site/roomserver.js). AI calls are made by the shell (bridge.ai.ask) with Node's fetch in this process, which this rule
  // does not see: it covers only the pages' own requests.
  session.defaultSession.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] }, (d, done) => done({ cancel: !toWorker(d.url) }));
  // Every permission refused except copying to the clipboard and full screen.
  const allowed = new Set(["clipboard-sanitized-write", "fullscreen"]);
  session.defaultSession.setPermissionRequestHandler((_wc, perm, done) => done(allowed.has(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => allowed.has(perm));

  // Every bridge call checks that it comes from the app origin: the frame that made it, so a frame of anything else (which the
  // frame rule stops anyway) is refused too. saves.js, keys.js and ai.js check the arguments.
  const handle = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (!fromApp(e.senderFrame?.url)) throw new Error("refused");
    return fn(...args);
  });
  const data = app.getPath("userData"), saves = createSaves(data);
  saves.sweep().catch(() => {}); // temp files left by a write the app was killed in (desktop/test/e2e/kill-save.mjs)
  const prefs = createPrefs(data); // settings records (prefs.js): the launcher's look, written whole like saves
  prefs.sweep().catch(() => {});
  const depot = path.join(data, "depot");
  updates = createUpdates({ root: depot, keys: UPDATE_KEYS, shell: app.getVersion(), shipped: VERSION, fetch: globalThis.fetch });
  // Counted as a start first (two failed starts roll back), then the copy to serve is chosen, once.
  await updates.starting();
  game = await chooseGame({ depot, root: ROOT, keys: UPDATE_KEYS, shell: app.getVersion(), channel: CHANNEL, pages: [START, HOME].map((u) => new URL(u).pathname.slice(1)) });
  serve = createServe(game, SHIPPED, TYPES);
  if (game.fromDepot === false && game.why !== NO_UPDATE) updates.notice(`${game.why} The app runs the copy it came with.`);
  packs = createPacks({ depot, keys: UPDATE_KEYS, shell: app.getVersion(), fetch: globalThis.fetch });
  if (DEV) packs = withRepoPacks(packs, ROOT); // the repository's packs/ as if installed, for work on the app only (devpacks.js)
  // Keys are encrypted by the system (DPAPI on Windows). On Linux, "basic_text" is a fixed password, not a keychain:
  // treated as no encryption, so no key is kept.
  const crypt = {
    available: () => safeStorage.isEncryptionAvailable() && !(process.platform === "linux" && safeStorage.getSelectedStorageBackend?.() === "basic_text"),
    encrypt: (text) => safeStorage.encryptString(text),
    decrypt: (buf) => safeStorage.decryptString(buf),
  };
  const keys = createKeys(data, keyed(), crypt), ai = createAi({ root: data, keys, fetch: globalThis.fetch });
  handle("bridge:info", () => ({ kind: "desktop", version: app.getVersion(), test: !app.isPackaged || process.env.OVERTURE_DEV === "1", // skins hook: a test build shows the test skins
    can: ["info", "saves.write", "saves.list", "saves.read", "saves.remove", ...(crypt.available() ? ["keys.set"] : []), "keys.has", "keys.forget", "ai.ask", "ai.cancel", "ai.setAddress", "ai.models", "ai.usage",
      "aibridge.start", "aibridge.stop", "aibridge.status", "aibridge.call", "aibridge.cancel", "update.status", "update.apply", "packs.status", "packs.get", "packs.remove", "prefs.get", "prefs.set"] }));
  handle("bridge:saves.write", (kind, name, data) => quit.track(saves.write(kind, name, data)));
  handle("bridge:saves.list", (kind) => saves.list(kind));
  handle("bridge:saves.read", (id) => saves.read(id));
  handle("bridge:saves.remove", (id) => saves.remove(id));
  // Settings records (prefs.js): names from a fixed list, each record checked here too; set writes whole or not at all.
  handle("bridge:prefs.get", (name) => prefs.get(name));
  handle("bridge:prefs.set", (name, data) => quit.track(prefs.set(name, data)));
  // keys.reveal is not here: no call hands a key back to a page.
  handle("bridge:keys.set", (preset, key) => keys.set(preset, key));
  handle("bridge:keys.has", (preset) => keys.has(preset));
  handle("bridge:keys.forget", (preset) => keys.forget(preset));
  // A streamed reply comes back as bridge:ai.part events, by the ask's id, to the page or frame that asked (frames.js asker);
  // a page or frame that goes stops its asks.
  ipcMain.handle("bridge:ai.ask", (e, route, prompt, opts) => {
    if (!fromApp(e.senderFrame?.url)) throw new Error("refused");
    const id = opts?.askId;
    if (typeof id !== "string") return ai.ask(route, prompt, opts);
    const to = asker(e, () => { try { ai.cancel(id); } catch { /* a bad id: ask refuses it */ } });
    return ai.ask(route, prompt, opts, (part) => to.send("bridge:ai.part", id, part)).finally(to.done);
  });
  handle("bridge:ai.cancel", (askId) => ai.cancel(askId));
  handle("bridge:ai.setAddress", (preset, base) => ai.setAddress(preset, base));
  handle("bridge:ai.models", (preset) => ai.models(preset));
  handle("bridge:ai.usage", () => ai.calls()); // the cost panel's counts

  // The Capo bridge, in this process on 127.0.0.1 (aibridge.js). The page reaches it only through call(): the shell
  // adds the page token, which never reaches a page. A streamed answer comes back as bridge:aibridge.line events.
  // An AI app that starts the bridge itself runs this app as Node (ELECTRON_RUN_AS_NODE), as there is no node.exe.
  const aibridge = createAibridge({ root: data, makeBridge, loadTokens, createServer, fetch: globalThis.fetch,
    script: path.join(game.files?.has(BRIDGE_SCRIPT) ? game.base : ROOT, ...BRIDGE_SCRIPT.split("/")), runner: { command: process.execPath, env: { ELECTRON_RUN_AS_NODE: "1" } } });
  const relays = new Map(); // call id -> AbortController
  handle("bridge:aibridge.start", () => aibridge.start());
  handle("bridge:aibridge.stop", () => aibridge.stop());
  handle("bridge:aibridge.status", () => aibridge.status());
  ipcMain.handle("bridge:aibridge.call", (e, id, at, body) => {
    if (!fromApp(e.senderFrame?.url)) throw new Error("refused");
    if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(id) || relays.has(id)) throw new Error("refused: bad call id");
    const ctl = new AbortController();
    relays.set(id, ctl);
    const to = asker(e, () => ctl.abort()); // a page or frame that goes takes its calls with it
    return aibridge.call(at, body, { signal: ctl.signal, onLine: (d) => to.send("bridge:aibridge.line", id, d) })
      .finally(() => { relays.delete(id); to.done(); });
  });
  handle("bridge:aibridge.cancel", (id) => { relays.get(id)?.abort(); return true; });
  // Updates: status says what the last check found; apply asks the player in a native box first, and installs only on yes.
  handle("bridge:update.status", () => updates.status());
  handle("bridge:update.apply", () => applyUpdate());
  // Asset packs: status lists what is installed and any refusal; get downloads, checks and installs, with
  // bridge:packs.progress events to the page that asked; remove takes a pack away. packs.js checks every id.
  handle("bridge:packs.status", () => packs.status());
  ipcMain.handle("bridge:packs.get", (e, id) => {
    if (!fromApp(e.senderFrame?.url)) throw new Error("refused");
    const to = asker(e, () => {}); // the download goes on; only its progress follows the asker
    return packs.get(id, (p) => to.send("bridge:packs.progress", p)).finally(to.done);
  });
  handle("bridge:packs.remove", (id) => packs.remove(id));
  // Once will-quit has run, Node stops: a save still being written was dropped. So the quit waits (briefly) for
  // saves being written and stops the bridge with its open connections, then exits; Chromium's own shutdown follows.
  // A save cut off at the deadline leaves the old file whole (saves.js).
  app.on("will-quit", (e) => {
    e.preventDefault();
    for (const c of relays.values()) c.abort();
    quit.leave([() => aibridge.stop()]);
  });

  const template = menu({
    // Game, Home: on the launcher with a game on the stage, a switch between the game and the menus (site/stage.js listens);
    // anywhere else, the launcher
    home: () => {
      if (!win || win.isDestroyed()) return;
      if (win.webContents.getURL().split("#")[0] === START) win.webContents.executeJavaScript('dispatchEvent(new Event("overture-menus"))').catch(() => {});
      else win.loadURL(START);
    },
    // site/kit.js: Tell us what happened and For testers; on the launcher they open there with the game on the stage kept (go)
    feedback: () => { go(`${START}#feedback`); },
    testers: () => { go(`${START}#testers`); },
    about: () => { showHelp("about", template); },
    shortcuts: () => { showHelp("keys", template); },
    source: () => { shell.openExternal(SOURCE_URL); },
    licence: () => { shell.openExternal(LICENCE_URL); },
  }, { dev: DEV });
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  open(createWinstate(data), prefs);
});

app.on("window-all-closed", () => app.quit());
