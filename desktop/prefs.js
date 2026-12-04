// SPDX-License-Identifier: AGPL-3.0-or-later
// Overture of Empires, desktop shell: the settings records behind bridge.prefs (ruling 164, point 5).
// Plain Node, no Electron, so tests can run it. Layout under the root folder: prefs/<name>.json.
// Two records: "look", the launcher's colours and layout (docs/plans/launcher-ui.md, 3.4), and "plays", the play record
// (site/plays.js): one line for each game finished, kept on this computer and sent nowhere.
// A record is checked here as well as in the page: data, never code. Unknown fields are dropped; a bad record is refused.
import { readdir, readFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import { writeWhole } from "./files.js";
import { FORMAT as PLAYS_FORMAT, MOST as MOST_PLAYS, checkPlay } from "../site/plays.js";

export const MAX_BYTES = 4 * 1024;
// Each record's own most: a look is small; the play record holds up to 200 short lines.
export const MAX = Object.freeze({ look: MAX_BYTES, plays: 64 * 1024 });
export const STALE_MS = 60 * 60 * 1000;

// A look's short word: the page's looks (site/looks.js LOOKS) decide which exist; the shell checks only its shape, so a
// new look needs no change here. The layouts by their short words, as site/looks.js and the shell page use them
// (the five shipped first, and the three kept for later: plan 6, ruling 164.7).
export const BASE = /^[a-z][a-z0-9-]{0,23}$/;
export const LAYOUTS = Object.freeze(["rail", "tabs", "tiles", "split", "ledger", "shelf", "map", "stage"]);
export const GROUNDS = Object.freeze(["light", "dark", "system"]);
export const MOTIONS = Object.freeze(["system", "reduced"]);
export const TOKENS = Object.freeze(["ground", "surface", "raised", "ink", "muted", "accent", "accentInk", "focus", "danger", "success", "line"]);
export const MAX_LOOK_NAME = 40;

// Each look's own ground colour on its light and dark ground (plan 5.2): what the window shows before the page,
// when the record follows the system and its stored colours are for the other ground. Kept equal to site/looks.js
// by a test; a look missing here falls back to the record's own ground colour.
export const LOOK_GROUNDS = Object.freeze({
  tent: { dark: "#1b2c43", light: "#e9edf2" }, parchment: { dark: "#1e1912", light: "#efe4cb" },
  lamp: { dark: "#17120d", light: "#f3ead8" }, chart: { dark: "#0c2229", light: "#dfeaea" },
  plate: { dark: "#111111", light: "#f4f2ee" }, dispatch: { dark: "#1a1c18", light: "#e6dfcf" },
  trunk: { dark: "#2a1b10", light: "#ecd9b8" }, slate: { dark: "#1f2526", light: "#e8ebe8" },
  clear: { dark: "#101216", light: "#f2f3f5" }, signal: { dark: "#000000", light: "#ffffff" },
  winter: { dark: "#121a22", light: "#e4e9ee" }, seal: { dark: "#1d0f10", light: "#f2e6e1" },
  copper: { dark: "#10201d", light: "#e3ece8" }, harvest: { dark: "#1f1a0c", light: "#efe3bf" },
  cipher: { dark: "#15121f", light: "#ebe8f2" }, stones: { dark: "#1c1e1b", light: "#e7e6df" },
});
// No record yet: War Tent on its dark ground (ruling 164, point 11).
export const DEFAULT_GROUND = LOOK_GROUNDS.tent.dark;

const HEX = /^#[0-9a-fA-F]{6}$/;
// A look's name: letters, digits, spaces and a little punctuation. No markup, no addresses, no control characters.
const PLAIN = /^[\p{L}\p{M}\p{N} '’.,!?&()_-]+$/u;
// A temp file a write left behind when the app was killed before its rename (files.js writeWhole).
const TEMP = /^\.[a-z]+\.json\.[0-9a-f]{12}\.tmp$/;

const refuse = (why) => { throw new Error(`refused: ${why}`); };
const oneOf = (v, list, what) => { if (typeof v !== "string" || !list.includes(v)) refuse(`${what} must be one of ${list.join(", ")}`); return v; };

/** Checks a look record and gives back a clean copy with only the known fields, in a fixed order. Throws "refused: why". */
export function checkLook(r) {
  if (!r || typeof r !== "object" || Array.isArray(r)) refuse("a look must be an object");
  if (r.format !== "overture-look") refuse('format must be "overture-look"');
  if (r.version !== 1) refuse("version must be 1");
  if (typeof r.name !== "string") refuse("name must be text");
  const name = r.name.trim();
  if (!name) refuse("name is empty");
  if ([...name].length > MAX_LOOK_NAME) refuse(`name longer than ${MAX_LOOK_NAME} characters`);
  if (!PLAIN.test(name)) refuse("name may hold only letters, digits, spaces and simple punctuation");
  if (typeof r.highContrast !== "boolean") refuse("highContrast must be true or false");
  const t = r.tokens;
  if (!t || typeof t !== "object" || Array.isArray(t)) refuse("tokens must be an object");
  const tokens = {};
  for (const k of TOKENS) {
    if (typeof t[k] !== "string" || !HEX.test(t[k])) refuse(`tokens.${k} must be a six-digit hex colour like #1b2c43`);
    tokens[k] = t[k].toLowerCase();
  }
  return {
    format: "overture-look", version: 1, name,
    base: typeof r.base === "string" && BASE.test(r.base) ? r.base : refuse("base must be a short look word like tent"), layout: oneOf(r.layout, LAYOUTS, "layout"), ground: oneOf(r.ground, GROUNDS, "ground"),
    highContrast: r.highContrast, motion: oneOf(r.motion, MOTIONS, "motion"), tokens,
  };
}

// Relative luminance of a #rrggbb colour (WCAG), to tell a dark ground from a light one.
function luminance(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** The window's colour before the page paints, for a look record (or none). systemDark: whether the system is dark now.
 *  light or dark: the record's own ground colour. system: that colour when it is for the system's side, else the
 *  look's own ground on that side. Anything unreadable: War Tent dark. */
export function windowGround(record, systemDark) {
  let r;
  try { r = checkLook(record); } catch { return DEFAULT_GROUND; }
  if (r.ground !== "system") return r.tokens.ground;
  const isDark = luminance(r.tokens.ground) < 0.18;
  if (isDark === !!systemDark) return r.tokens.ground;
  return LOOK_GROUNDS[r.base]?.[systemDark ? "dark" : "light"] ?? r.tokens.ground;
}

/** Checks a play record: { format: "overture-plays", version: 1, plays: [lines] }, each line as site/plays.js checks it.
 *  A clean copy, or throws "refused: why". */
export function checkPlays(r) {
  if (!r || typeof r !== "object" || Array.isArray(r)) refuse("a play record must be an object");
  if (r.format !== PLAYS_FORMAT) refuse(`format must be "${PLAYS_FORMAT}"`);
  if (r.version !== 1) refuse("version must be 1");
  if (!Array.isArray(r.plays)) refuse("plays must be a list");
  if (r.plays.length > MOST_PLAYS) refuse(`at most ${MOST_PLAYS} plays`);
  return { format: PLAYS_FORMAT, version: 1, plays: r.plays.map((p, i) => checkPlay(p) || refuse(`play ${i + 1} is not a finished game's line`)) };
}

// The records the pages may keep, each with its check. Anything else is refused.
const CHECKS = Object.freeze({ look: checkLook, plays: checkPlays });
export const NAMES = Object.freeze(Object.keys(CHECKS));
const checkName = (name) => { if (typeof name !== "string" || !Object.hasOwn(CHECKS, name)) refuse("unknown prefs name"); return name; };

export function createPrefs(root) {
  if (typeof root !== "string" || !path.isAbsolute(root)) throw new Error("prefs root must be an absolute path");
  const dir = path.join(root, "prefs"), file = (name) => path.join(dir, `${checkName(name)}.json`);

  /** The record as last set, checked again; null when there is none or the file is damaged (it is left as it is). */
  async function get(name) {
    const f = file(name);
    let text;
    try { text = await readFile(f, "utf8"); } catch { return null; }
    if (Buffer.byteLength(text, "utf8") > MAX[name]) return null;
    try { return CHECKS[name](JSON.parse(text)); } catch { return null; }
  }

  /** Checks the record and writes it whole or not at all (temp file, then rename). Answers { ok: true, data }. */
  async function set(name, data) {
    const f = file(name);
    let text;
    try { text = JSON.stringify(data); } catch { refuse("data is not JSON"); }
    if (text === undefined) refuse("data is not JSON");
    if (Buffer.byteLength(text, "utf8") > MAX[name]) refuse(`record larger than ${MAX[name] / 1024} KB`);
    const clean = CHECKS[name](JSON.parse(text));
    await writeWhole(f, Buffer.from(JSON.stringify(clean), "utf8"));
    return { ok: true, data: clean };
  }

  /** Deletes temp files left by writes the app was killed in, once older than an hour. Answers how many went. Never throws. */
  async function sweep(now = Date.now(), age = STALE_MS) {
    let gone = 0, names = [];
    try { names = await readdir(dir); } catch { return 0; }
    for (const n of names) {
      if (!TEMP.test(n)) continue;
      const p = path.join(dir, n);
      try { if (now - (await stat(p)).mtimeMs > age) { await rm(p, { force: true }); gone++; } } catch { /* gone already, or busy */ }
    }
    return gone;
  }

  return Object.freeze({ get, set, sweep, dir });
}
