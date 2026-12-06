// SPDX-License-Identifier: AGPL-3.0-or-later
// Overture of Empires, desktop shell: the settings records behind bridge.prefs (ruling 164, point 5).
// Plain Node, no Electron, so tests can run it. Layout under the root folder: prefs/<name>.json.
// Three records: "look", the launcher's colours and layout (docs/plans/launcher-ui.md, 3.4; version 2 by
// docs/plans/launcher-themes.md 5.4, ruling 167), "mylooks", up to three of the player's own looks, and "plays", the play
// record (site/plays.js): one line for each game finished, kept on this computer and sent nowhere. And "session", the
// opt-in session log for a cold-player test (site/sessionlog.js, ruling 173): off unless switched on, times and fixed names.
// A record is checked here as well as in the page: data, never code. Unknown fields are dropped; a bad record is refused on
// writing. On reading, a look's wrong word takes its default (ruling 167.8), and a look whose colours cannot be read falls
// back to the last good copy, prefs/look.prev.json, kept just before each write.
import { readdir, readFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import { writeWhole } from "./files.js";
import { FORMAT as PLAYS_FORMAT, MOST as MOST_PLAYS, checkPlay } from "../site/plays.js";
import { checkSession as checkSessionLines } from "../site/sessionlog.js";

export const MAX_BYTES = 4 * 1024;
// Each record's own most: a look is small; the play record holds up to 200 short lines; the session log up to 2,000 tiny ones.
export const MAX = Object.freeze({ look: MAX_BYTES, mylooks: 16 * 1024, plays: 64 * 1024, session: 96 * 1024 });
export const STALE_MS = 60 * 60 * 1000;

// A look's short word: the page's looks (site/looks.js LOOKS) decide which exist; the shell checks only its shape, so a
// new look needs no change here. The layouts by their short words, as site/looks.js and the shell page use them
// (the five shipped first, the three kept for later: plan 6, ruling 164.7; and the three of ruling 167.4).
export const BASE = /^[a-z][a-z0-9-]{0,23}$/;
export const LAYOUTS = Object.freeze(["rail", "tabs", "tiles", "split", "ledger", "shelf", "map", "stage", "hall", "grid", "pins"]);
export const GROUNDS = Object.freeze(["light", "dark", "dim", "system"]);
export const MOTIONS = Object.freeze(["system", "reduced"]);
// The version 2 fields (launcher-themes.md 5.4): density, corners, text size, side panel. A version 1 record has none and is
// read with these defaults; a record is always written as version 2.
export const DENSITIES = Object.freeze(["cozy", "compact"]);
export const RADII = Object.freeze(["look", "square", "slight", "soft", "round"]);
export const SCALES = Object.freeze([100, 110, 125, 150]);
export const PANELS = Object.freeze(["show", "hide"]);
// The game icons (ruling 187, site/looks.js ICON_SETS): emblems or line art. Added to version 2 after it shipped, so a
// version 2 record without it reads as emblems; before the beta-3 cold review the shell dropped it, and the choice was lost
// at every restart.
export const ICONS = Object.freeze(["emblem", "line"]);
export const V2 = Object.freeze({ density: "cozy", radius: "look", scale: 100, panel: "show", icons: "emblem" });
export const MAX_SLOTS = 3;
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
  muster: { dark: "#17191c", light: "#eceef1" }, gallery: { dark: "#0f1012", light: "#f0efec" },
  watchfire: { dark: "#0b1114", light: "#e9efee" }, common: { dark: "#18131f", light: "#efecf4" },
  faircopy: { dark: "#161514", light: "#f3f1ee" },
});
// No record yet: Muster Hall on its dark ground (ruling 167.3), so a first start does not flash another look's colour.
export const DEFAULT_GROUND = LOOK_GROUNDS.muster.dark;

const HEX = /^#[0-9a-fA-F]{6}$/;
// A look's name: letters, digits, spaces and a little punctuation. No markup, no addresses, no control characters.
const PLAIN = /^[\p{L}\p{M}\p{N} '’.,!?&()_-]+$/u;
// A temp file a write left behind when the app was killed before its rename (files.js writeWhole).
const TEMP = /^\.[a-z]+(?:\.prev)?\.json\.[0-9a-f]{12}\.tmp$/;

const refuse = (why) => { throw new Error(`refused: ${why}`); };
const oneOf = (v, list, what) => { if (typeof v !== "string" || !list.includes(v)) refuse(`${what} must be one of ${list.join(", ")}`); return v; };

const oneNumber = (v, list, what) => { if (typeof v !== "number" || !list.includes(v)) refuse(`${what} must be one of ${list.join(", ")}`); return v; };

/** Checks a look record and gives back a clean copy with only the known fields, in a fixed order, always version 2.
 *  Version 1 is read with the new fields' defaults; version 2 must have them right. Throws "refused: why".
 *  mendWords: a wrong fixed word takes its default instead of refusing (reading only, ruling 167.8); colours are never
 *  mended here. */
export function checkLook(r, { mendWords = false } = {}) {
  if (!r || typeof r !== "object" || Array.isArray(r)) refuse("a look must be an object");
  if (r.format !== "overture-look") refuse('format must be "overture-look"');
  if (r.version !== 1 && r.version !== 2) refuse("version must be 1 or 2");
  const t = r.tokens;
  if (!t || typeof t !== "object" || Array.isArray(t)) refuse("tokens must be an object");
  const tokens = {};
  for (const k of TOKENS) {
    if (typeof t[k] !== "string" || !HEX.test(t[k])) refuse(`tokens.${k} must be a six-digit hex colour like #1b2c43`);
    tokens[k] = t[k].toLowerCase();
  }
  // each fixed word: checked, or on reading its default
  const word = (check, dflt) => { if (!mendWords) return check(); try { return check(); } catch { return dflt; } };
  const v1 = r.version === 1;
  const name = word(() => {
    if (typeof r.name !== "string") refuse("name must be text");
    const n = r.name.trim();
    if (!n) refuse("name is empty");
    if ([...n].length > MAX_LOOK_NAME) refuse(`name longer than ${MAX_LOOK_NAME} characters`);
    if (!PLAIN.test(n)) refuse("name may hold only letters, digits, spaces and simple punctuation");
    return n;
  }, "My look");
  const later = (k, check) => (v1 && r[k] === undefined ? V2[k] : word(check, V2[k]));
  return {
    format: "overture-look", version: 2, name,
    base: word(() => (typeof r.base === "string" && BASE.test(r.base) ? r.base : refuse("base must be a short look word like tent")), "muster"),
    layout: word(() => oneOf(r.layout, LAYOUTS, "layout"), "hall"), ground: word(() => oneOf(r.ground, GROUNDS, "ground"), "dark"),
    highContrast: word(() => (typeof r.highContrast === "boolean" ? r.highContrast : refuse("highContrast must be true or false")), false),
    motion: word(() => oneOf(r.motion, MOTIONS, "motion"), "system"),
    density: later("density", () => oneOf(r.density, DENSITIES, "density")), radius: later("radius", () => oneOf(r.radius, RADII, "radius")),
    scale: later("scale", () => oneNumber(r.scale, SCALES, "scale")), panel: later("panel", () => oneOf(r.panel, PANELS, "panel")),
    icons: r.icons === undefined ? V2.icons : word(() => oneOf(r.icons, ICONS, "icons"), V2.icons),
    tokens,
  };
}
/** A look as read: the words mended, the colours checked. */
export const readLook = (r) => checkLook(r, { mendWords: true });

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
  try { r = readLook(record); } catch { return DEFAULT_GROUND; }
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

/** Checks the session log: { format: "overture-session", version: 1, on, lines: [{ t, e }] }, as site/sessionlog.js checks
 *  it. A clean copy, or throws "refused: why". */
export function checkSession(r) {
  return checkSessionLines(r) || refuse("a session log holds only on, and up to 2,000 lines of seconds and a fixed event name");
}

/** Checks the My themes record: { format: "overture-mylooks", version: 1, slots: [look or null] }, at most three slots.
 *  A slot that fails its check is dropped alone (left empty); the others are kept. A clean copy, or throws "refused: why". */
export function checkMyLooks(r, { mendWords = false } = {}) {
  if (!r || typeof r !== "object" || Array.isArray(r)) refuse("a My themes record must be an object");
  if (r.format !== "overture-mylooks") refuse('format must be "overture-mylooks"');
  if (r.version !== 1) refuse("version must be 1");
  if (!Array.isArray(r.slots)) refuse("slots must be a list");
  if (r.slots.length > MAX_SLOTS) refuse(`at most ${MAX_SLOTS} slots`);
  return { format: "overture-mylooks", version: 1, slots: r.slots.map((s) => { if (s === null) return null; try { return checkLook(s, { mendWords }); } catch { return null; } }) };
}

// The records the pages may keep, each with its check (on writing) and its reading (words mended). Anything else is refused.
const CHECKS = Object.freeze({ look: checkLook, mylooks: checkMyLooks, plays: checkPlays, session: checkSession });
const READS = Object.freeze({ look: readLook, mylooks: (r) => checkMyLooks(r, { mendWords: true }), plays: checkPlays, session: checkSession });
export const NAMES = Object.freeze(Object.keys(CHECKS));
const checkName = (name) => { if (typeof name !== "string" || !Object.hasOwn(CHECKS, name)) refuse("unknown prefs name"); return name; };

export function createPrefs(root) {
  if (typeof root !== "string" || !path.isAbsolute(root)) throw new Error("prefs root must be an absolute path");
  const dir = path.join(root, "prefs"), file = (name) => path.join(dir, `${checkName(name)}.json`);

  const prev = path.join(dir, "look.prev.json");
  /** One file read and checked as a record of that name, or null. */
  async function readOne(name, f) {
    let text;
    try { text = await readFile(f, "utf8"); } catch { return null; }
    if (Buffer.byteLength(text, "utf8") > MAX[name]) return null;
    try { return READS[name](JSON.parse(text)); } catch { return null; }
  }
  /** The record as last set, read again (a look's wrong word takes its default); null when there is none or the file is
   *  damaged (it is left as it is). A look whose colours cannot be read gives the last good copy instead. */
  async function get(name) {
    const got = await readOne(name, file(name));
    if (got || name !== "look") return got;
    return readOne("look", prev);
  }

  /** Checks the record and writes it whole or not at all (temp file, then rename). Answers { ok: true, data }. */
  async function set(name, data) {
    const f = file(name);
    let text;
    try { text = JSON.stringify(data); } catch { refuse("data is not JSON"); }
    if (text === undefined) refuse("data is not JSON");
    if (Buffer.byteLength(text, "utf8") > MAX[name]) refuse(`record larger than ${MAX[name] / 1024} KB`);
    const clean = CHECKS[name](JSON.parse(text));
    if (name === "look") { // the last good copy, written just before: the record now, when it reads whole
      const was = await readOne("look", f);
      if (was) await writeWhole(prev, Buffer.from(JSON.stringify(was), "utf8")).catch(() => {});
    }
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
