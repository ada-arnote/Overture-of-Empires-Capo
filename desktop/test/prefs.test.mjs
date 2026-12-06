// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests for desktop/prefs.js: the settings records behind bridge.prefs. Run with: node --test desktop/test/
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ICON_SETS, LOOKS, LAYOUTS as PAGE_LAYOUTS } from "../../site/looks.js";
import { checkLook, checkMyLooks, checkPlays, createPrefs, ICONS, MAX, DEFAULT_GROUND, LAYOUTS, LOOK_GROUNDS, MAX_BYTES, NAMES, TOKENS, readLook, windowGround } from "../prefs.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));

async function fresh(t) {
  const root = await mkdtemp(path.join(tmpdir(), "oe-prefs-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return { root, prefs: createPrefs(root) };
}

// The record of plan 3.4: War Tent dark on Side Rail.
const look = (o = {}) => ({
  format: "overture-look", version: 1, name: "My look", base: "tent", layout: "rail", ground: "dark", highContrast: false, motion: "system",
  tokens: { ground: "#1b2c43", surface: "#22364f", raised: "#2b4263", ink: "#eef2f7", muted: "#cfd6de", accent: "#d3dbe4", accentInk: "#0f1a2a", focus: "#f0c869", danger: "#ffb3a7", success: "#9fe0c0", line: "#4a6183" },
  ...o,
});
// The same record as the shell keeps it: always version 2, a version 1 record read with the new fields' defaults.
const up = (r) => { const { tokens, ...rest } = r; return { ...rest, version: 2, density: "cozy", radius: "look", scale: 100, panel: "show", icons: "emblem", tokens }; };
const v2 = (o = {}) => ({ ...up(look()), ...o });

test("the allow-list holds look, mylooks, plays and session only; anything else is refused", async (t) => {
  const { prefs } = await fresh(t);
  assert.deepEqual(NAMES, ["look", "mylooks", "plays", "session"]);
  for (const name of ["", "Look", "theme", "../look", "look.json", "constructor", "__proto__", "toString", null, 3, {}]) {
    await assert.rejects(prefs.get(name), /refused: unknown prefs name/, String(name));
    await assert.rejects(prefs.set(name, look()), /refused: unknown prefs name/, String(name));
  }
  assert.throws(() => createPrefs("relative/path"));
});

test("set then get gives the same record back, and nothing before it is null", async (t) => {
  const { prefs } = await fresh(t);
  assert.equal(await prefs.get("look"), null);
  const r = await prefs.set("look", look());
  assert.deepEqual(r, { ok: true, data: up(look()) });
  assert.deepEqual(await prefs.get("look"), up(look()));
  assert.deepEqual(await readdir(prefs.dir), ["look.json"]);
  await prefs.set("look", look({ base: "lamp", layout: "split", ground: "system", motion: "reduced", highContrast: true, name: "Lamp & table" }));
  assert.equal((await prefs.get("look")).base, "lamp");
  assert.deepEqual(await readdir(prefs.dir), ["look.json", "look.prev.json"], "the record and its last good copy, no temp left");
  assert.equal(JSON.parse(await readFile(path.join(prefs.dir, "look.prev.json"), "utf8")).base, "tent", "the copy is the record before");
});

test("unknown fields are dropped, in the record and in its tokens; colours are kept in lower case", async (t) => {
  const { prefs } = await fresh(t);
  const r = look({ script: "alert(1)", url: "https://example.com", font: "x.woff2" });
  r.tokens = { ...r.tokens, extra: "#ffffff", accent: "#D3DBE4" };
  const { data } = await prefs.set("look", r);
  assert.deepEqual(data, up(look()));
  assert.deepEqual(JSON.parse(await readFile(path.join(prefs.dir, "look.json"), "utf8")), up(look()));
  assert.deepEqual(Object.keys(data.tokens), TOKENS);
  assert.equal(TOKENS.length, 11);
});

test("a bad record is refused with a reason, and the one kept stays", async (t) => {
  const { prefs } = await fresh(t);
  await prefs.set("look", look());
  const bad = [
    [null, /object/], [[], /object/], ["text", /object/],
    [look({ format: "overture-theme" }), /format/], [look({ version: 3 }), /version/], [look({ version: "1" }), /version/],
    [look({ name: "" }), /name is empty/], [look({ name: "   " }), /name is empty/], [look({ name: 7 }), /name must be text/],
    [look({ name: "x".repeat(41) }), /longer than 40/], [look({ name: "<b>bold</b>" }), /simple punctuation/],
    [look({ name: "see https://x.y" }), /simple punctuation/], [look({ name: "line\nbreak" }), /simple punctuation/],
    [look({ base: "Neon!" }), /base must be a short look word/], [look({ layout: "gallery" }), /layout must be one of/],
    [look({ ground: "dusk" }), /ground must be one of/], [look({ motion: "fast" }), /motion must be one of/],
    [look({ highContrast: "yes" }), /highContrast/], [look({ highContrast: undefined }), /highContrast/],
    [look({ tokens: null }), /tokens must be an object/], [look({ tokens: [] }), /tokens must be an object/],
    [look({ tokens: { ...look().tokens, ink: "#fff" } }), /tokens.ink/], [look({ tokens: { ...look().tokens, ink: "red" } }), /tokens.ink/],
    [look({ tokens: { ...look().tokens, line: "url(x)" } }), /tokens.line/], [look({ tokens: { ...look().tokens, focus: "#12345g" } }), /tokens.focus/],
    [(() => { const r = look(); delete r.tokens.success; return r; })(), /tokens.success/],
    [(() => { const r = look(); delete r.layout; return r; })(), /layout/],
    [v2({ density: "tight" }), /density must be one of/], [v2({ radius: 3 }), /radius must be one of/], [v2({ scale: 90 }), /scale must be one of/],
    [v2({ scale: "125" }), /scale must be one of/], [v2({ panel: "left" }), /panel must be one of/], [v2({ ground: "dusk" }), /ground/],
    [(() => { const r = v2(); delete r.density; return r; })(), /density/], [look({ density: "tight" }), /density/],
  ];
  for (const [r, why] of bad) await assert.rejects(prefs.set("look", r), (e) => /^refused: /.test(e.message) && why.test(e.message), JSON.stringify(r)?.slice(0, 80));
  await assert.rejects(prefs.set("look", () => 1), /not JSON/);
  await assert.rejects(prefs.set("look", undefined), /not JSON/);
  const loop = look(); loop.self = loop;
  await assert.rejects(prefs.set("look", loop), /not JSON/);
  assert.deepEqual(await prefs.get("look"), up(look()));
  assert.deepEqual(await readdir(prefs.dir), ["look.json"]);
});

test("names: up to 40 plain characters, trimmed, letters of any script", () => {
  assert.equal(checkLook(look({ name: "  Brass at night  " })).name, "Brass at night");
  assert.equal(checkLook(look({ name: "é".repeat(40) })).name.length, 40);
  assert.equal(checkLook(look({ name: "Kriegszelt, dunkel (2)" })).name, "Kriegszelt, dunkel (2)");
  assert.equal(checkLook(look({ name: "夜の天幕" })).name, "夜の天幕");
  assert.equal(checkLook(look({ name: "It's mine!" })).name, "It's mine!");
});

test("every look and layout word the page ships is taken, with any pairing, and the grounds match the page", () => {
  const bases = LOOKS.map((l) => l.key);
  assert.equal(LAYOUTS.length, 11);
  for (const k of ["hall", "grid", "pins"]) assert.ok(LAYOUTS.includes(k), k);
  for (const [k] of PAGE_LAYOUTS) assert.ok(LAYOUTS.includes(k), `layout ${k}`);
  for (const base of bases) for (const layout of LAYOUTS) assert.equal(checkLook(look({ base, layout })).layout, layout);
  assert.deepEqual(Object.keys(LOOK_GROUNDS).sort(), [...bases].sort());
  for (const l of LOOKS) assert.deepEqual(LOOK_GROUNDS[l.key], { dark: l.dark.ground, light: l.light.ground }, l.key);
  for (const bad of ["", "Tent", "a b", "x".repeat(25), "<b>", 7]) assert.throws(() => checkLook(look({ base: bad })), /refused: base/);
  // a look the shell's table does not know yet still opens on its own ground
  assert.equal(windowGround(look({ base: "future-look", ground: "system", tokens: { ...look().tokens, ground: "#ffffff" } }), true), "#ffffff");
});

test("records over 4 KB are refused and nothing is written", async (t) => {
  const { prefs } = await fresh(t);
  await assert.rejects(prefs.set("look", look({ padding: "x".repeat(MAX_BYTES) })), /4 KB/);
  await assert.rejects(prefs.get("look").then(() => readdir(prefs.dir)), { code: "ENOENT" });
  // Under the cap, the extra field is dropped before writing.
  const { data } = await prefs.set("look", look({ padding: "x".repeat(MAX_BYTES - 700) }));
  assert.deepEqual(data, up(look()));
  // A file on disk over the cap, or damaged, or with colours that cannot be read, reads as null (no last good copy yet:
  // one set only) and stays as it is.
  const file = path.join(prefs.dir, "look.json");
  for (const text of [JSON.stringify(look({ padding: "x".repeat(MAX_BYTES) })), "{ not json", JSON.stringify(look({ tokens: { ...look().tokens, ink: "red" } })), JSON.stringify(look({ version: 3 }))]) {
    await writeFile(file, text);
    assert.equal(await prefs.get("look"), null);
    assert.equal(await readFile(file, "utf8"), text);
  }
});

test("a crash mid-write leaves the old record whole; sweep clears old temp files only", async (t) => {
  const { prefs } = await fresh(t);
  await prefs.set("look", look());
  const stray = path.join(prefs.dir, ".look.json.0123456789ab.tmp"), young = path.join(prefs.dir, ".look.json.ba9876543210.tmp");
  await writeFile(stray, '{"format":"overture-look","ver');
  await writeFile(young, '{"format"');
  await writeFile(path.join(prefs.dir, "notes.txt"), "mine");
  assert.deepEqual(await prefs.get("look"), up(look()));
  const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
  await utimes(stray, old, old);
  assert.equal(await prefs.sweep(), 1);
  assert.deepEqual((await readdir(prefs.dir)).sort(), [".look.json.ba9876543210.tmp", "look.json", "notes.txt"]);
  assert.equal(await createPrefs(path.join(prefs.dir, "none")).sweep(), 0);
});

test("a process killed while writing leaves look.json whole: the old record or the new one", async (t) => {
  const { root, prefs } = await fresh(t);
  const A = look({ name: "Record A" }), B = look({ name: "Record B", base: "slate", ground: "light" });
  await prefs.set("look", A);
  const src = `import { createPrefs } from ${JSON.stringify(pathToFileURL(path.join(HERE, "..", "prefs.js")).href)};
    const p = createPrefs(${JSON.stringify(root)}), a = ${JSON.stringify(A)}, b = ${JSON.stringify(B)};
    process.stdout.write("go\\n");
    for (let i = 0; ; i++) await p.set("look", i % 2 ? a : b);`;
  for (let round = 0; round < 8; round++) {
    const child = spawn(process.execPath, ["--input-type=module", "-e", src], { stdio: ["ignore", "pipe", "inherit"] });
    await new Promise((ok) => child.stdout.once("data", ok));
    await new Promise((ok) => setTimeout(ok, 5 + Math.floor(Math.random() * 60)));
    const gone = new Promise((ok) => child.once("exit", ok));
    child.kill("SIGKILL");
    await gone;
    const got = await prefs.get("look");
    assert.ok(got && (got.name === "Record A" || got.name === "Record B"), `round ${round}: ${JSON.stringify(got)}`);
    assert.deepEqual(got, up(got.name === "Record A" ? A : B));
  }
  // Leftover temp files are never read as the record, and sweep takes them once they are old.
  assert.ok((await prefs.sweep(Date.now() + 2 * 60 * 60 * 1000)) >= 0);
  assert.deepEqual((await readdir(prefs.dir)).filter((f) => f.endsWith(".tmp")), []);
});

test("the window's ground colour: the record's own, the look's for the system's side, else Muster Hall dark", () => {
  assert.equal(DEFAULT_GROUND, "#17191c");
  assert.equal(windowGround(null, false), "#17191c");
  assert.equal(windowGround({ format: "x" }, true), "#17191c");
  assert.equal(windowGround(v2({ ground: "dim", tokens: { ...look().tokens, ground: "#2a3d55" } }), false), "#2a3d55", "dim: the record's own ground");
  assert.equal(windowGround(look({ layout: "nowhere" }), false), "#1b2c43", "a wrong word does not lose the colours");
  assert.equal(windowGround(look({ tokens: { ...look().tokens, ground: "#112233" } }), false), "#112233", "dark: the stored colour, whatever the system");
  const light = look({ base: "parchment", ground: "light", tokens: { ...look().tokens, ground: "#efe4cb" } });
  assert.equal(windowGround(light, true), "#efe4cb", "light: the stored colour");
  const sys = { ...light, ground: "system" };
  assert.equal(windowGround(sys, false), "#efe4cb", "system light, stored light: the stored colour");
  assert.equal(windowGround(sys, true), "#1e1912", "system dark, stored light: Parchment's dark ground");
  const sysDark = look({ ground: "system" });
  assert.equal(windowGround(sysDark, true), "#1b2c43");
  assert.equal(windowGround(sysDark, false), "#e9edf2", "system light, stored dark: War Tent's light ground");
});

// The play record (site/plays.js): one line for each game finished, written whole, every line checked again here.
const line = (o = {}) => ({ game: "fable", ruleSet: "classic", seats: 3, result: "won", moves: 120, minutes: 18, version: "0.11.1", date: "2026-12-04", id: "abc123", ...o });
const plays = (list) => ({ format: "overture-plays", version: 1, plays: list });

test("the play record: set then get, unknown fields dropped, a bad line refused and nothing written", async (t) => {
  const { prefs } = await fresh(t);
  assert.equal(await prefs.get("plays"), null);
  const { data } = await prefs.set("plays", plays([line({ who: "Sam", machine: "x" }), line({ game: "game", ruleSet: "nation, rules alone", seats: 1, result: "lost", id: "z9" })]));
  assert.deepEqual(data.plays[0], line(), "a name or a machine detail is dropped");
  assert.deepEqual(await prefs.get("plays"), data);
  for (const bad of [line({ game: "chess" }), line({ result: "draw" }), line({ date: "4 Dec" }), line({ ruleSet: "<b>x</b>" }), line({ seats: 0 }), "x"]) {
    await assert.rejects(prefs.set("plays", plays([bad])), /refused: play 1/);
  }
  await assert.rejects(prefs.set("plays", { format: "overture-look", version: 1, plays: [] }), /refused: format/);
  await assert.rejects(prefs.set("plays", plays(Array.from({ length: 201 }, (_, i) => line({ id: `i${i}` })))), /refused: at most 200/);
  assert.deepEqual(await prefs.get("plays"), data, "the record before stays whole");
  assert.equal(MAX.plays, 64 * 1024);
  assert.deepEqual(checkPlays(plays([])), plays([]));
});

// The session log (site/sessionlog.js, ruling 173): times and fixed names only, written whole.
test("the session log: set then get, a line with words in it refused and nothing written, 2,000 lines fit", async (t) => {
  const { prefs } = await fresh(t);
  assert.equal(await prefs.get("session"), null);
  const log = (lines, on = true) => ({ format: "overture-session", version: 1, on, lines });
  const { data } = await prefs.set("session", { ...log([{ t: 0, e: "page" }, { t: 12, e: "ledger", text: "hi" }]), who: "Sam" });
  assert.deepEqual(data, log([{ t: 0, e: "page" }, { t: 12, e: "ledger" }]), "anything beyond a time and a fixed name is dropped");
  for (const bad of [{ t: 1, e: "typed: attack France" }, { t: -1, e: "page" }, { t: 1.5, e: "page" }, "page"]) await assert.rejects(prefs.set("session", log([bad])), /refused: a session log/);
  await assert.rejects(prefs.set("session", { ...log([]), on: "yes" }), /refused: a session log/);
  assert.deepEqual(await prefs.get("session"), data, "the log before stays whole");
  const full = log(Array.from({ length: 2000 }, (_, i) => ({ t: 86400, e: i % 2 ? "first-advance" : "advisers" })));
  await prefs.set("session", full);
  assert.equal((await prefs.get("session")).lines.length, 2000);
  await assert.rejects(prefs.set("session", log([...full.lines, { t: 1, e: "page" }])), /refused/);
});

test("a full play record of 200 lines fits its size", async (t) => {
  const { prefs } = await fresh(t);
  const many = Array.from({ length: 200 }, (_, i) => line({ id: `i${i}`, ruleSet: "with a long rule set name ok", moves: 999999 }));
  const { data } = await prefs.set("plays", plays(many));
  assert.equal((await prefs.get("plays")).plays.length, 200);
  assert.ok(JSON.stringify(data).length < MAX.plays);
});

// Version 2 (docs/plans/launcher-themes.md 5.4, ruling 167): the new fields, the mend on reading, the last good copy, My themes.
test("a version 1 record reads as version 2 with the defaults; version 2 keeps its own words; always written as 2", async (t) => {
  assert.deepEqual(checkLook(look()), up(look()));
  const mine = v2({ ground: "dim", layout: "hall", density: "compact", radius: "round", scale: 150, panel: "hide" });
  assert.deepEqual(checkLook(mine), mine);
  for (const scale of [100, 110, 125, 150]) assert.equal(checkLook(v2({ scale })).scale, scale);
  for (const radius of ["look", "square", "slight", "soft", "round"]) assert.equal(checkLook(v2({ radius })).radius, radius);
  assert.deepEqual(Object.keys(checkLook(look())), ["format", "version", "name", "base", "layout", "ground", "highContrast", "motion", "density", "radius", "scale", "panel", "icons", "tokens"]);
  const { prefs } = await fresh(t);
  await writeFile(path.join(await (async () => { await prefs.set("plays", { format: "overture-plays", version: 1, plays: [] }); return prefs.dir; })(), "look.json"), JSON.stringify(look()));
  assert.deepEqual(await prefs.get("look"), up(look()), "an older app's record is read, not lost");
  assert.equal(JSON.parse(await readFile(path.join(prefs.dir, "look.json"), "utf8")).version, 1, "and left as it is until the player changes something");
  // a version 2 record is about 560 bytes, well under the theme file's 2 KB
  assert.ok(JSON.stringify(checkLook(mine)).length < 700);
});

test("on reading, a wrong word takes its default and the record is kept; writing stays strict", async (t) => {
  const odd = v2({ layout: "orbit", ground: "dusk", motion: "spin", density: "tight", radius: 3, scale: 90, panel: "left", highContrast: "yes", base: "Not A Word", name: "<b>" });
  assert.deepEqual(readLook(odd), v2({ name: "My look", base: "muster", layout: "hall", ground: "dark", motion: "system", highContrast: false }));
  assert.throws(() => checkLook(odd), /refused/);
  assert.throws(() => readLook(v2({ tokens: { ...look().tokens, ink: "#fff" } })), /tokens.ink/, "colours are never mended by a word's default");
  const { prefs } = await fresh(t);
  await prefs.set("look", look());
  await writeFile(path.join(prefs.dir, "look.json"), JSON.stringify(odd));
  assert.equal((await prefs.get("look")).layout, "hall");
  await assert.rejects(prefs.set("look", odd), /refused/);
});

test("a look whose colours cannot be read falls back to the last good copy, written just before each set", async (t) => {
  const { prefs } = await fresh(t);
  await prefs.set("look", look({ name: "First" }));
  await prefs.set("look", look({ name: "Second" }));
  assert.equal(JSON.parse(await readFile(path.join(prefs.dir, "look.prev.json"), "utf8")).name, "First");
  await writeFile(path.join(prefs.dir, "look.json"), '{"format":"overture-look","version":2,"tok');
  assert.equal((await prefs.get("look")).name, "First", "the last good copy");
  await writeFile(path.join(prefs.dir, "look.prev.json"), "{ cut short");
  assert.equal(await prefs.get("look"), null, "both broken: the page paints the theme's own colours or the default");
  // a set over a broken record keeps no broken copy
  await prefs.set("look", look({ name: "Third" }));
  assert.equal(await readFile(path.join(prefs.dir, "look.prev.json"), "utf8"), "{ cut short");
  await prefs.set("look", look({ name: "Fourth" }));
  assert.equal(JSON.parse(await readFile(path.join(prefs.dir, "look.prev.json"), "utf8")).name, "Third");
  // the copy is not a record a page may ask for
  await assert.rejects(prefs.get("look.prev"), /unknown prefs name/);
});

test("My themes: three slots at most, each a whole look checked alone; a bad slot is dropped and the others kept", async (t) => {
  const { prefs } = await fresh(t);
  const mine = (slots) => ({ format: "overture-mylooks", version: 1, slots });
  assert.equal(await prefs.get("mylooks"), null);
  const { data } = await prefs.set("mylooks", mine([look({ name: "One" }), null, v2({ name: "Three", density: "compact" })]));
  assert.deepEqual(data.slots.map((s) => s?.name ?? null), ["One", null, "Three"]);
  assert.equal(data.slots[0].version, 2);
  assert.deepEqual(await prefs.get("mylooks"), data);
  const kept = await prefs.set("mylooks", mine([look({ tokens: { ...look().tokens, ink: "red" } }), look({ name: "Two" })]));
  assert.deepEqual(kept.data.slots.map((s) => s?.name ?? null), [null, "Two"], "the bad slot alone is dropped");
  await assert.rejects(prefs.set("mylooks", mine([null, null, null, null])), /at most 3 slots/);
  await assert.rejects(prefs.set("mylooks", { format: "overture-look", version: 1, slots: [] }), /format/);
  await assert.rejects(prefs.set("mylooks", mine("x")), /slots must be a list/);
  await assert.rejects(prefs.set("mylooks", mine([look({ padding: "x".repeat(17 * 1024) })])), /16 KB/);
  assert.equal(MAX.mylooks, 16 * 1024);
  assert.deepEqual(checkMyLooks(mine([v2({ layout: "orbit" })]), { mendWords: true }).slots[0].layout, "hall");
});

test("the game icons choice is kept across a restart; a record without it reads as emblems (beta-3 review, launcher 1)", async (t) => {
  assert.deepEqual(ICONS, ICON_SETS, "the shell takes every icon set the page ships");
  const { root, prefs } = await fresh(t);
  const r = await prefs.set("look", v2({ icons: "line" }));
  assert.equal(r.data.icons, "line");
  assert.equal((await createPrefs(root).get("look")).icons, "line", "read again by a new shell, as after a restart");
  assert.equal(checkLook(v2()).icons, "emblem", "a version 2 record from before the icons were kept reads with the default");
  assert.equal(checkLook(look()).icons, "emblem");
  assert.throws(() => checkLook(v2({ icons: "sketch" })), /icons must be one of emblem, line/);
  assert.equal(readLook(v2({ icons: "sketch" })).icons, "emblem", "on reading, a wrong word takes its default");
});
