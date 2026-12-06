// SPDX-License-Identifier: AGPL-3.0-or-later
// The bridge: the one way a page saves (docs/plans/bridge.md). In the desktop app the shell gives globalThis.bridge,
// and this module passes calls through to it. On the website it is a small stand-in built on what the pages did before:
// a save is a download through <a download>, and opening a save is a file picker. A page never asks which one it has;
// it asks info().can. In the app it also passes through keys, ai, aibridge and update: a key goes in and never comes
// back, the shell makes each AI call and adds the key, it relays the page's calls to the Capo bridge with a token the
// page never sees, update tells of a newer version and installs it, packs gets asset packs, and prefs keeps the launcher's look. The web has none of these and its can does not
// name them: site/ai.js and site/aimore.js do as before.
import { VERSION } from "./config.js";

/** The web's own bridge. env lends document, URL, Blob and setTimeout, so tests can give fakes. */
export function webBridge(env = globalThis) {
  // the download, as the pages wrote it before: same file name, same JSON, the address let go after two seconds
  function write(kind, name, data) {
    const text = typeof data === "string" ? data : JSON.stringify(data), file = `${name}.json`;
    const a = env.document.createElement("a");
    a.href = env.URL.createObjectURL(new env.Blob([text], { type: "application/json" }));
    a.download = file;
    a.click();
    env.setTimeout(() => env.URL.revokeObjectURL(a.href), 2000);
    return Promise.resolve({ id: file });
  }
  // a file picker; the chosen file's JSON, or null if the player chose nothing. The id is not used on the web.
  function read() {
    return new Promise((done, fail) => {
      const input = env.document.createElement("input");
      Object.assign(input, { type: "file", accept: ".json,application/json", hidden: true });
      input.onchange = async () => {
        const f = input.files?.[0];
        if (!f) return done(null);
        try { done(JSON.parse(await f.text())); } catch { fail(new Error("not a JSON file")); }
      };
      input.addEventListener?.("cancel", () => done(null));
      input.click();
    });
  }
  return Object.freeze({
    info: async () => ({ kind: "web", version: VERSION, can: ["info", "saves.write", "saves.read"] }),
    saves: Object.freeze({ write, read }),
  });
}

/** The bridge a page uses: the shell's when there is one, else the web's.
 *  saves.write takes data, or JSON text already written (as some saves are); the web writes that text as it is,
 *  and the app is given it parsed, since the shell takes plain JSON values. */
export function makeBridge(host = globalThis) {
  const shell = host.bridge;
  if (!shell) return webBridge(host);
  const k = shell.keys, a = shell.ai, m = shell.aibridge, u = shell.update, p = shell.packs, f = shell.prefs;
  return Object.freeze({
    info: () => shell.info(),
    saves: Object.freeze({
      write: (kind, name, data) => shell.saves.write(kind, name, typeof data === "string" ? JSON.parse(data) : data),
      list: (kind) => shell.saves.list(kind),
      read: (id) => shell.saves.read(id),
      remove: (id) => shell.saves.remove(id),
    }),
    // settings records kept by the app (today only "look", the launcher's colours): get(name) answers the record or null,
    // set(name, data) checks and writes it whole. The web has none: its pages keep their one look.
    ...(f && { prefs: Object.freeze({ get: (name) => f.get(name), set: (name, data) => f.set(name, data) }) }),
    ...(k && { keys: Object.freeze({ set: (preset, key) => k.set(preset, key), has: (preset) => k.has(preset), forget: (preset) => k.forget(preset) }) }),
    // ask's opts.onText(progress) hears a streamed reply; the shell passes on only the text, never the key.
    // models(preset) lists a service's models for Check connection; the shell adds the key.
    // usage() gives the cost panel's counts: calls, tokens, times and results, never a key, a prompt or a reply.
    ...(a && { ai: Object.freeze({ ask: (route, prompt, opts) => a.ask(route, prompt, opts), cancel: (askId) => a.cancel(askId), setAddress: (preset, base) => a.setAddress(preset, base), ...(a.models && { models: (preset) => a.models(preset) }), ...(a.usage && { usage: () => a.usage() }) }) }),
    // call(at, body, { id, onLine }): one of the page's /capo/ calls; a streamed answer's lines go to onLine (true stops)
    // the app's update check: status() is what it found, apply() installs a ready version (the shell asks first)
    ...(u && { update: Object.freeze({ status: () => u.status(), apply: () => u.apply() }) }),
    // asset packs: status() lists them, get(id, { onProgress }) installs one, remove(id), url(id, path) to load a file
    ...(p && { packs: Object.freeze({ status: () => p.status(), get: (id, o) => p.get(id, o), remove: (id) => p.remove(id), url: (id, f) => p.url(id, f) }) }),
    ...(m && { aibridge: Object.freeze({ start: () => m.start(), stop: () => m.stop(), status: () => m.status(), call: (at, body, o) => m.call(at, body, o), cancel: (id) => m.cancel(id) }) }),
  });
}

export const bridge = makeBridge();

/** The names each page gives its saves, without ".json". The web adds it; the app keeps letters, digits and dashes. */
/** A name as a file name's part: letters, digits and dashes, at most 40 (the app keeps 64 in all). */
const saveSlug = (t) => String(t || "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
/**
 * A saved game's file name in words, where a name belongs (beta-2 review, Capo 5 and launcher 5): "capo-Barony-of-Reihald-turn-20"
 * is "Barony of Reihald, turn 20". An older save named by its code ("capo-POL-turn-7") takes the country's name from
 * `countries` when it is there. Anything else is given back as it is.
 */
export function storySaveWords(name, countries = {}) {
  const n = String(name || ""), dest = /-destiny-turn-\d+$/.test(n), m = /^capo-(.+)-turn-(\d+)$/.exec(dest ? n.replace(/-destiny(-turn-\d+)$/, "$1") : n);
  if (!m) return n;
  const code = /^[A-Z]{3}$/.test(m[1]) && Object.hasOwn(countries, m[1]) && typeof countries[m[1]] === "string" ? countries[m[1]] : "";
  return `${code || m[1].replace(/-+/g, " ")}, turn ${Number(m[2])}${dest ? ", Destiny" : ""}`;
}
export const SAVE_NAMES = {
  // beta-2 review (Capo 5): the country's name (or the name the player gave the save), not its code: capo-Barony-of-Reihald-turn-20
  // destiny hook (ruling 186): a Destiny game says so in its name, capo-Poland-destiny-turn-12
  story: (state, label) => `capo-${saveSlug(label || state.playerName || state.player) || state.player}${state.destiny?.on ? "-destiny" : ""}-turn-${state.turn}`,
  scenario: (s) => `capo-scenario-${s.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "untitled"}`,
  campaign: (record) => `banners-campaign-${record.id}-${record.games.length}-of-${record.length}`,
  ledger: () => "inch-ledger",
  table: (key, moves) => `${key}-${moves}`,
  shelf: (entry) => entry.id,
};

/** Saves through the bridge. When the save went into the app's own list (the bridge can list saves), say() is told so;
 *  a download says nothing more than the page did before. A refusal from the app is said too. */
export function saveTo(kind, name, data, say, b = bridge) {
  return b.saves.write(kind, name, data).then(async (r) => {
    let listed = false;
    try { listed = (await b.info()).can.includes("saves.list"); } catch { /* no answer: say nothing */ }
    if (listed) say("Saved in the app.");
    return r;
  }, () => { say("Not saved: the app refused it."); return null; });
}
