// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests for desktop/prefs.js: the settings records behind bridge.prefs. Run with: node --test desktop/test/
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { LOOKS, LAYOUTS as PAGE_LAYOUTS } from "../../site/looks.js";
import { checkLook, checkPlays, createPrefs, MAX, DEFAULT_GROUND, LAYOUTS, LOOK_GROUNDS, MAX_BYTES, NAMES, TOKENS, windowGround } from "../prefs.js";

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

test("the allow-list holds look and plays only; anything else is refused", async (t) => {
  const { prefs } = await fresh(t);
  assert.deepEqual(NAMES, ["look", "plays"]);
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
  assert.deepEqual(r, { ok: true, data: look() });
  assert.deepEqual(await prefs.get("look"), look());
  assert.deepEqual(await readdir(prefs.dir), ["look.json"]);
  await prefs.set("look", look({ base: "lamp", layout: "split", ground: "system", motion: "reduced", highContrast: true, name: "Lamp & table" }));
  assert.equal((await prefs.get("look")).base, "lamp");
  assert.deepEqual(await readdir(prefs.dir), ["look.json"], "one file, no temp left");
});

test("unknown fields are dropped, in the record and in its tokens; colours are kept in lower case", async (t) => {
  const { prefs } = await fresh(t);
  const r = look({ script: "alert(1)", url: "https://example.com", font: "x.woff2" });
  r.tokens = { ...r.tokens, extra: "#ffffff", accent: "#D3DBE4" };
  const { data } = await prefs.set("look", r);
  assert.deepEqual(data, look());
  assert.deepEqual(JSON.parse(await readFile(path.join(prefs.dir, "look.json"), "utf8")), look());
  assert.deepEqual(Object.keys(data.tokens), TOKENS);
  assert.equal(TOKENS.length, 11);
});

test("a bad record is refused with a reason, and the one kept stays", async (t) => {
  const { prefs } = await fresh(t);
  await prefs.set("look", look());
  const bad = [
    [null, /object/], [[], /object/], ["text", /object/],
    [look({ format: "overture-theme" }), /format/], [look({ version: 2 }), /version/], [look({ version: "1" }), /version/],
    [look({ name: "" }), /name is empty/], [look({ name: "   " }), /name is empty/], [look({ name: 7 }), /name must be text/],
    [look({ name: "x".repeat(41) }), /longer than 40/], [look({ name: "<b>bold</b>" }), /simple punctuation/],
    [look({ name: "see https://x.y" }), /simple punctuation/], [look({ name: "line\nbreak" }), /simple punctuation/],
    [look({ base: "Neon!" }), /base must be a short look word/], [look({ layout: "grid" }), /layout must be one of/],
    [look({ ground: "dusk" }), /ground must be one of/], [look({ motion: "fast" }), /motion must be one of/],
    [look({ highContrast: "yes" }), /highContrast/], [look({ highContrast: undefined }), /highContrast/],
    [look({ tokens: null }), /tokens must be an object/], [look({ tokens: [] }), /tokens must be an object/],
    [look({ tokens: { ...look().tokens, ink: "#fff" } }), /tokens.ink/], [look({ tokens: { ...look().tokens, ink: "red" } }), /tokens.ink/],
    [look({ tokens: { ...look().tokens, line: "url(x)" } }), /tokens.line/], [look({ tokens: { ...look().tokens, focus: "#12345g" } }), /tokens.focus/],
    [(() => { const r = look(); delete r.tokens.success; return r; })(), /tokens.success/],
    [(() => { const r = look(); delete r.layout; return r; })(), /layout/],
  ];
  for (const [r, why] of bad) await assert.rejects(prefs.set("look", r), (e) => /^refused: /.test(e.message) && why.test(e.message), JSON.stringify(r)?.slice(0, 80));
  await assert.rejects(prefs.set("look", () => 1), /not JSON/);
  await assert.rejects(prefs.set("look", undefined), /not JSON/);
  const loop = look(); loop.self = loop;
  await assert.rejects(prefs.set("look", loop), /not JSON/);
  assert.deepEqual(await prefs.get("look"), look());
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
  assert.equal(LAYOUTS.length, 8);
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
  const { data } = await prefs.set("look", look({ padding: "x".repeat(MAX_BYTES - 600) }));
  assert.deepEqual(data, look());
  // A file on disk over the cap, or damaged, or not a valid look, reads as null and stays as it is.
  const file = path.join(prefs.dir, "look.json");
  for (const text of [JSON.stringify(look({ padding: "x".repeat(MAX_BYTES) })), "{ not json", JSON.stringify(look({ base: "Not A Word" }))]) {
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
  assert.deepEqual(await prefs.get("look"), look());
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
    assert.deepEqual(got, got.name === "Record A" ? A : B);
  }
  // Leftover temp files are never read as the record, and sweep takes them once they are old.
  assert.ok((await prefs.sweep(Date.now() + 2 * 60 * 60 * 1000)) >= 0);
  assert.deepEqual((await readdir(prefs.dir)).filter((f) => f.endsWith(".tmp")), []);
});

test("the window's ground colour: the record's own, the look's for the system's side, else War Tent dark", () => {
  assert.equal(DEFAULT_GROUND, "#1b2c43");
  assert.equal(windowGround(null, false), "#1b2c43");
  assert.equal(windowGround({ format: "x" }, true), "#1b2c43");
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

test("a full play record of 200 lines fits its size", async (t) => {
  const { prefs } = await fresh(t);
  const many = Array.from({ length: 200 }, (_, i) => line({ id: `i${i}`, ruleSet: "with a long rule set name ok", moves: 999999 }));
  const { data } = await prefs.set("plays", plays(many));
  assert.equal((await prefs.get("plays")).plays.length, 200);
  assert.ok(JSON.stringify(data).length < MAX.plays);
});
