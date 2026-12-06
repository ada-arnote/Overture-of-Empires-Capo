// SPDX-License-Identifier: AGPL-3.0-or-later
// The games' icons (ruling 187): the prompts, the Gemini script's requests, the import's lists, and the launcher's fallback.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { GAME_ICONS, iconOf } from "../site/gameicons.js";
import { EARLY, GAMES, build, card, coverOf, early, railItem, shotOf } from "../site/home.js";
import { imageIn, main as gemini, parseArgs, promptFor, readPrompts, request } from "../tools/icons-gemini.mjs";
import { KEYS, credited, listed, parseArgs as importArgs, sources } from "../tools/icons-import.mjs";

const ALL = [...GAMES, ...EARLY];
const ICONS = { banners: [[64, 128, 256], "webp"], tile: [[64], "png"] };
const flat = (t) => JSON.stringify(t);

test("until icons are imported, the rail keeps its letters and the cards their pictures", () => {
  assert.deepEqual(Object.keys(GAME_ICONS).filter((k) => !KEYS.includes(k)), [], "only known games are listed");
  const none = {};
  for (const g of ALL) {
    assert.equal(iconOf(g.key, 64, none), null);
    assert.match(flat(railItem(g, null, none)), /"l-mono g-/);
    assert.doesNotMatch(flat(railItem(g, null, none)), /icons\/games/);
    assert.doesNotMatch(flat(early(g, null, none)), /icons\/games/);
    assert.deepEqual(coverOf(g.key, none), shotOf(g.key));
  }
  for (const g of GAMES) assert.match(flat(card(g, null, none)), /shots\//);
});

test("an imported icon takes the letters' and the picture's place, at the size drawn, with a 2x source", () => {
  const g = GAMES.find((x) => x.key === "banners"), rail = flat(railItem(g, null, ICONS));
  assert.match(rail, /l-mono l-icon g-banners/);
  assert.match(rail, /"src":"icons\/games\/banners-64\.webp","srcset":"icons\/games\/banners-64\.webp 1x, icons\/games\/banners-128\.webp 2x"/);
  assert.doesNotMatch(rail, /"BB"/);
  assert.match(flat(card(g, null, ICONS)), /h-pic h-icon.*banners-128\.webp.*banners-256\.webp 2x/);
  assert.doesNotMatch(flat(card(g, null, ICONS)), /shots\//);
  assert.equal(coverOf("banners", ICONS).src, "icons/games/banners-256.webp");
  assert.deepEqual(iconOf("tile", 128, ICONS), { src: "icons/games/tile-64.png", srcset: "icons/games/tile-64.png 1x", width: "128", height: "128" }, "the largest there is");
  assert.equal(iconOf("fable", 64, ICONS), null);
  assert.equal(iconOf("banners", 64, { banners: [[64], "gif"] }), null, "only webp and png");
  assert.equal(iconOf("toString", 64, ICONS), null);
});

test("one prompt per game, by genre and generic pieces only: no game's name, nor our own", () => {
  const p = readPrompts();
  assert.deepEqual([...KEYS, "coda"].filter((k) => !p.games[k]), [], "every game has a prompt, early ones and the world map too");
  assert.equal(p.games.coda.same, "game", "Coda uses Capo's shield for now");
  assert.match(p.games.game.reference, /AK Logos\/[\w-]+\.png$/);
  assert.match(p.style, /no text, letters/i);
  assert.match(p.style, /square/);
  const theirs = /Risk|Catan|Settlers|Slay|Territorial|OpenFront|Diplomacy|Carcassonne|meeple|Gungi|Pai Sho|Avatar|Tak\b|Hive/i;
  const ours = /Brass and Banners|Grain and Glass|Island Fable|Inch of Ink|Margins of Trust|Hedge and Highway|stacking game|The Garden|Capo|Coda|Overture|Ancient Kingdom|Arnote/i;
  for (const k of Object.keys(p.games)) {
    const t = promptFor(p, k);
    if (t === null) continue;
    assert.doesNotMatch(t, theirs, `${k}: names no other game`);
    assert.doesNotMatch(t, ours, `${k}: names none of ours`);
  }
});

test("the Gemini script: generateContent by default, the reference image inline, the key never in the request", () => {
  const o = parseArgs(["--only", "game", "--variants", "2", "--model", "gemini-2.5-flash-image"]);
  assert.deepEqual([o.only, o.variants, o.model, o.api, o.dry], [["game"], 2, "gemini-2.5-flash-image", "generate", false]);
  assert.equal(parseArgs(["--model", "imagen-4.0-generate-001"]).api, "predict");
  assert.throws(() => parseArgs(["--variants", "0"]));
  assert.throws(() => parseArgs(["--model", "a/b"]));
  const r = request("generate", "gemini-2.5-flash-image", "a shield", { mime: "image/png", data: "QUJD" });
  assert.equal(r.url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent");
  assert.deepEqual(r.body.contents[0].parts, [{ text: "a shield" }, { inlineData: { mimeType: "image/png", data: "QUJD" } }]);
  assert.deepEqual(r.body.generationConfig, { responseModalities: ["TEXT", "IMAGE"], imageConfig: { aspectRatio: "1:1" } });
  assert.deepEqual(request("interactions", "m", "x").body.response_format, { type: "image", aspect_ratio: "1:1" });
  assert.throws(() => request("predict", "imagen-x", "x", { mime: "image/png", data: "" }), /reference/);
  // the image, from each API's answer
  assert.equal(imageIn({ candidates: [{ content: { parts: [{ text: "Here" }, { inlineData: { mimeType: "image/png", data: "AAA" } }] } }] }).data, "AAA");
  assert.equal(imageIn({ steps: [{ type: "model_output", content: [{ type: "image", data: "BBB", mime_type: "image/jpeg" }] }] }).mime, "image/jpeg");
  assert.equal(imageIn({ predictions: [{ bytesBase64Encoded: "CCC" }] }).data, "CCC");
  assert.equal(imageIn({ candidates: [{ content: { parts: [{ text: "no" }] } }] }), null);
});

test("--dry-run prints every prompt and calls nothing; with no key it says how to set one and stops", async () => {
  const was = globalThis.fetch;
  globalThis.fetch = () => { throw new Error("no call may be made"); };
  try {
    const out = [];
    assert.equal(await gemini(["--dry-run"], { GEMINI_API_KEY: "secret-test-key" }, (l) => out.push(l)), 0);
    const all = out.join("\n");
    for (const k of KEYS) assert.match(all, new RegExp(`== ${k}\\b`));
    assert.doesNotMatch(all, /secret-test-key/);
    const say = [];
    assert.equal(await gemini(["--only", "banners"], {}, (l) => say.push(l)), 2);
    assert.match(say.join("\n"), /GEMINI_API_KEY is not set[\s\S]*\$env:GEMINI_API_KEY/);
  } finally { globalThis.fetch = was; }
});

test("the import finds <game>.png in the folder, or the browser's own file names mapped with --pick", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "icons-"));
  try {
    for (const f of ["banners.png", "garden.jpg", "Gemini_Generated_Image_x1.png", "tile-2.png", "notes.txt"]) writeFileSync(path.join(dir, f), "");
    const all = sources(importArgs(["--from", dir]));
    assert.deepEqual(Object.keys(all.files), ["banners", "garden"]);
    const mapped = sources(importArgs(["--from", dir, "--pick", "fable=Gemini_Generated_Image_x1.png,tile=2", "--pick", `inch=${path.join(dir, "banners.png")}`]));
    assert.deepEqual(Object.fromEntries(Object.entries(mapped.files).map(([k, f]) => [k, path.basename(f)])), { fable: "Gemini_Generated_Image_x1.png", tile: "tile-2.png", inch: "banners.png" });
    assert.throws(() => sources(importArgs(["--from", dir, "--pick", "glass=missing.png"])), /no picture/);
    assert.throws(() => importArgs(["--pick", "coda=x.png"]), /Capo's icon/);
    assert.throws(() => importArgs(["--pick", "risk=x.png"]), /no game/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the import lists the games in site/gameicons.js and credits each file as AI-made and temporary", () => {
  const js = readFileSync(new URL("../site/gameicons.js", import.meta.url), "utf8");
  const one = listed(js, { glass: [[64, 128, 256], "webp"] }), two = listed(one, { banners: [[64, 128, 256], "webp"], glass: [[64], "png"] });
  assert.match(two, /GAME_ICONS = Object\.freeze\(\{\n {2}banners: \[\[64, 128, 256\], "webp"\],\n {2}glass: \[\[64\], "png"\],\n\}\);/);
  assert.equal(listed(two, {}), two, "listing again changes nothing");
  const head = "file,title,maker,licence,source,date,changes\r\nsite/icons/games/glass-64.webp,old,x,own work,y,2026-01-01,none\r\n";
  const made = [64, 128].map((size) => ({ key: "glass", size, type: "webp", model: "gemini-2.5-flash-image", file: `site/icons/games/glass-${size}.webp` }));
  const c = credited(head, made, "2026-12-05"), rows = c.trim().split("\r\n");
  assert.equal(rows.length, 3, "the old row is replaced");
  assert.equal(rows[1], 'site/icons/games/glass-64.webp,"Icon of Grain and Glass (AI-made, temporary)",Arnote Studios with Google Gemini (gemini-2.5-flash-image),"AI-made, temporary","AI-made, temporary (Gemini), ruling 187: prompt in tools/icons-prompts.json, chosen and reviewed by the owner",2026-12-05,cropped square and resized to 64 px WEBP');
});
