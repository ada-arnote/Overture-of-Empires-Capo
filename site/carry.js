// SPDX-License-Identifier: AGPL-3.0-or-later
// Take your games to the desktop app (phase 1: export and import between the two). A player who played on the website has
// their games only in that browser's storage. "Export my games" (a table game's Settings, Capo's Game menu) writes one file
// with every kept game, save-like record and setting of this site's own storage keys, all listed here in one place (CARRY).
// The app's Home brings the file in (site/carryin.js).
// Never an AI key: the keys' own place (capo-ai-key) is never read, as nothing outside CARRY is; the AI settings lose any key
// field; and every value is scrubbed of anything shaped like a key (site/scrub.js, site/ai.js's scrub()).
// The file: { kind: "overture-export", v: 1, made, version, items: { <storage key>: <the text stored under it> } }.
// Left out on purpose: games by link and rooms (capo-link-*, capo-room-*, capo-inch-live*, capo-live-reply), which belong
// to the browser that holds the seat, and this device's speed notes (capo-3d-slow, capo-map-flat).
import { scrub } from "./scrub.js";
import { webBridge } from "./bridge.js";
import { VERSION } from "./config.js";
import { ABOUT_APP } from "./openapp.js";

export const KIND = "overture-export", V = 1;
const MB = 1000000;
/** The table games, in Home's order, by their keys: [key, name]. */
export const TABLES = [["banners", "Concerto of Conquest"], ["fable", "Shanty of the Shores"], ["glass", "Pastorale of Plenty"], ["inch", "Rhapsody of Realms"],
  ["margins", "Envoy Ensemble"], ["stacking", "Arpeggio Ascent"], ["tile", "Masonry Melody"], ["garden", "Floral Harmony"]];

// what: "keep" is a game or record, asked about one by one before the app's own is replaced; "setting" is asked about once
// for all. game: a kept game (story, or a table game's key). save: the save kind the record also goes in as, in the app.
// most: the longest text taken. json: the page reads it as JSON. session: also looked for in this tab's storage (site/ai.js).
const keep = (label, o) => ({ what: "keep", label, most: 2.5 * MB, json: true, ...o });
const set = (label, o) => ({ what: "setting", label, most: 64000, ...o });

/** Every storage key that goes in the file, and what it is. */
export const CARRY = new Map([
  ["capo-game-1", keep("Capo, the story game", { game: "story", most: 5 * MB })], // site/game.js KEEP
  ...TABLES.map(([k, name]) => [`capo-${k}-2`, keep(name, { game: k })]), // site/table.js KEY
  ["capo-banners-campaign", keep("the Concerto of Conquest campaign", { save: "campaign", most: 4 * MB })], // site/legacy.js
  ["capo-inch-ledger", keep("the Rhapsody of Realms ledger", { save: "ledger", most: MB })], // site/ledger.js
  ["capo-scenarios-1", keep("your opened scenarios", { save: "scenario", most: 4 * MB })], // site/game.js SHELF
  ["capo-story-saves-1", keep("Capo's saved games", { most: 4 * MB })], // site/storysaves.js SAVES_KEY
  ["capo-own-draft-1", keep("your own scenario, half made", { most: MB })], // site/importer.js DRAFT_KEY
  ["capo-settings", set("the table games' settings", { json: true })], // site/shell.js
  ["capo-story-prefs", set("Capo's view", { json: true })], // site/game.js PREFS
  ["capo-rules-ok", set("Capo's rules, read")],
  ["capo-guide-1", set("Capo's guide, seen")],
  ["capo-accept-1", set("Capo's first step, accepted")], // site/accept.js
  ["capo-ai", set("the AI settings", { json: true, session: true })], // site/ai.js PLACE: never its key (KEYS)
  ["capo-ai-log", set("the AI call log", { json: true, most: 400000 })], // site/ai.js LOG: counts only
  ["capo-plugins-1", set("your styles, tones and services", { json: true, most: 400000 })], // site/aimore.js
  ["capo-style", set("the board style")], // src/map/style.js
  ["capo-seats", set("the seat colours")],
  ["capo-tent-theme", set("the light")], // site/table.js THEME
  ["capo-tray", set("the tray")],
  ["capo-log", set("the log")],
  ["capo-banners-era", set("Concerto of Conquest' era")],
  ["capo-fable-voyage", set("Shanty of the Shores's voyage", { json: true })],
  ["capo-fable-first", set("Shanty of the Shores, won")],
  ["capo-inch-tips", set("Rhapsody of Realms's tips")],
  ["capo-inch-choice", set("Rhapsody of Realms's choice", { json: true })],
  ["capo-stacking-puzzles", set("the stacking puzzles solved")],
  ["capo-tile-daily", set("Masonry Melody's daily best", { json: true })],
  ...TABLES.flatMap(([k, name]) => [[`capo-${k}-look`, set(`${name}'s board look`)], [`capo-${k}-coach`, set(`${name}'s first game, done`)]]),
]);

/** A storage key's name that says it holds a key, a token or a secret: never taken, whatever list it is on. */
export const KEYISH = /key|token|secret|pass/i;
const read = (s, k) => { try { return s?.getItem(k) ?? null; } catch { return null; } };
const shelf = (k) => { try { return globalThis[k] || null; } catch { return null; } }; // a browser that blocks storage throws on the name alone

/** One stored text, ready for the file: no key field, nothing shaped like a key, and JSON where the page reads JSON. Or null. */
export function cleanValue(key, text, c = CARRY.get(key)) {
  if (!c || KEYISH.test(key) || typeof text !== "string" || !text || text.length > c.most) return null;
  if (key === "capo-ai") {
    let o; try { o = JSON.parse(text); } catch { return null; }
    if (!o || typeof o !== "object" || Array.isArray(o)) return null;
    delete o.key; delete o.remember; delete o.keys; // the key once lived in the settings (site/ai.js loadRoute)
    text = JSON.stringify(o);
  }
  const out = scrub(text);
  if (c.json) { try { JSON.parse(out); } catch { return null; } }
  return out;
}

/** The export: every kept text of CARRY's keys, cleaned. local and session are the browser's two stores (or fakes). */
export function exportOf(local = shelf("localStorage"), session = shelf("sessionStorage"), now = new Date()) {
  const items = {};
  for (const [k, c] of CARRY) {
    let v = read(local, k);
    if (v === null && c.session) v = read(session, k);
    const out = cleanValue(k, v, c);
    if (out !== null) items[k] = out;
  }
  return { kind: KIND, v: V, made: now.toISOString(), version: VERSION, items };
}

const two = (n) => String(n).padStart(2, "0");
/** The file's name, without ".json": overture-export-2026-12-03, by the local date. */
export const fileName = (now = new Date()) => `overture-export-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;

/**
 * Writes the export as a download (in the app too: the app's saves folder keeps only games). Answers a sentence for the player.
 * o: { local, session, now, b (a bridge with saves.write; default the web's download) }.
 */
export async function exportGames(o = {}) {
  const now = o.now || new Date(), file = exportOf(o.local ?? shelf("localStorage"), o.session ?? shelf("sessionStorage"), now), n = Object.keys(file.items).length;
  if (!n) return "Nothing to export yet: no game or setting is kept here.";
  try { await (o.b || webBridge()).saves.write("export", fileName(now), file); } catch { return "Not exported: the file could not be written."; }
  return `Exported to ${fileName(now)}.json. In the desktop app, open Home and choose Bring in games from the website.`;
}

/** The Export my games part of a settings menu: a line and a button; the sentence goes to say(). */
export function exportPart(doc, say, cls = "quiet") {
  const p = doc.createElement("p"), b = doc.createElement("button");
  p.className = "about note";
  p.textContent = "Every game and setting kept here, in one file for the desktop app. Never an AI key.";
  if (!globalThis.bridge && globalThis.location?.protocol !== "overture:") { // on the website: where to read what the app is, since it cannot be downloaded yet
    const a = doc.createElement("a");
    a.href = ABOUT_APP; a.target = "_blank"; a.rel = "noopener"; a.textContent = "What the desktop app is"; // a new tab: the game stays as it is
    p.append(" ", a);
  }
  b.type = "button"; b.className = cls; b.textContent = "Export my games";
  b.onclick = async () => { b.disabled = true; try { say(await exportGames()); } finally { b.disabled = false; } };
  return [p, b];
}
