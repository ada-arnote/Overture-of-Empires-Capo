// SPDX-License-Identifier: AGPL-3.0-or-later
// The games' icons (ruling 187): the prompts, the Gemini script's requests, the import's lists, and the launcher's fallback.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { GAME_ICONS, ICON_LAYERS, LAUNCHER, iconOf, iconTree, launcherMark } from "../site/gameicons.js";
import { show as showAbout } from "../site/about.js";
import { EARLY, GAMES, build, card, coverOf, early, hero, railItem, shotOf } from "../site/home.js";
import { gamePage } from "../site/gamepage.js";
import { imageIn, main as gemini, parseArgs, promptFor, readPrompts, request } from "../tools/icons-gemini.mjs";
import { KEYS, credited, found, listed, main as importIcons, parseArgs as importArgs, sources, styled } from "../tools/icons-import.mjs";

const ALL = [...GAMES, ...EARLY];
const ICONS = { banners: ["emblem", "line"], tile: ["line"] };
const flat = (t) => JSON.stringify(t);

test("until icons are imported, the rail keeps its letters and the cards their pictures", () => {
  assert.deepEqual(Object.keys(GAME_ICONS).filter((k) => !KEYS.includes(k)), [], "only known games are listed");
  assert.deepEqual(Object.keys(ICON_LAYERS), Object.keys(GAME_ICONS), "each listed game's layers are listed");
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

test("an imported icon takes the letters' and the picture's place: a span of its layers, never an img or a style", () => {
  const g = GAMES.find((x) => x.key === "banners"), rail = flat(railItem(g, null, ICONS));
  assert.match(rail, /l-mono l-icon g-banners/);
  assert.match(rail, /\["span",\{"class":"g-icon","data-g":"banners","aria-hidden":"true"\},\["i",\{"class":"g-l1"\}\],\["i",\{"class":"g-l2"\}\],\["i",\{"class":"g-l3"\}\],\["i",\{"class":"g-l4"\}\]\]/);
  assert.doesNotMatch(rail, /"BB"/);
  const c = flat(card(g, null, ICONS));
  assert.match(c, /h-pic h-icon.*"role":"img","aria-label":"The world board of Concerto of Conquest/, "the card's icon is read with the card picture's words");
  assert.doesNotMatch(c, /shots\//);
  for (const t of [rail, c, flat(early(g, null, ICONS))]) { assert.doesNotMatch(t, /"style"/); assert.doesNotMatch(t, /\["img",/); }
  const cover = coverOf("banners", ICONS);
  assert.equal(cover.icon.g, "banners");
  assert.equal(cover.src, undefined, "an icon has no single picture");
  assert.deepEqual(iconOf("banners", 128, ICONS, { banners: [1, 3] }), { g: "banners", sets: ["emblem", "line"], layers: [1, 3], width: "128", height: "128" });
  assert.deepEqual(iconOf("tile", 64, ICONS, {}).layers, [1, 2, 3, 4], "all four when the list does not say");
  assert.deepEqual(iconOf("tile", 64, ICONS).sets, ["line"]);
  assert.equal(iconOf("fable", 64, ICONS), null);
  assert.equal(iconOf("banners", 64, { banners: ["photo"] }), null, "only emblem and line");
  assert.equal(iconOf("banners", 64, { banners: [[64], "webp"] }), null, "the old rows are not read");
  assert.equal(iconOf("toString", 64, ICONS), null);
  assert.deepEqual(iconTree(iconOf("tile", 32, ICONS, { tile: [2] }), "Hedge", "gp-icon"), ["span", { class: "g-icon gp-icon", "data-g": "tile", role: "img", "aria-label": "Hedge" }, ["i", { class: "g-l2" }]]);
  // the hero, the game's page and a save's row draw it too
  assert.match(flat(gamePage(g, { icon: iconOf("banners", 64, ICONS) })), /\["span",\{"class":"g-icon gp-icon","data-g":"banners","aria-hidden":"true"\}/);
  assert.equal(hero([{ key: "banners", game: "Concerto of Conquest", line: "x", page: "p", pic: cover }]).tree[2][0], "div");
  assert.match(flat(hero([{ key: "banners", game: "Concerto of Conquest", line: "x", page: "p", pic: cover }]).tree), /h-pic l-hero-pic h-icon"\},\["span",\{"class":"g-icon"/);
});

// a small page: only what launcherMark and About's show() touch
function el(tag) {
  const e = { tagName: tag, attrs: {}, kids: [], parent: null, className: "", hidden: false, text: "",
    setAttribute(k, v) { this.attrs[k] = String(v); }, append(...n) { for (const k of n) { if (typeof k === "object") { k.parent = this; this.kids.push(k); } } },
    replaceChildren(...n) { this.kids = []; this.append(...n); }, replaceWith(x) { const i = this.parent.kids.indexOf(this); this.parent.kids[i] = x; x.parent = this.parent; this.parent = null; } };
  Object.defineProperty(e, "textContent", { get() { return this.text; }, set(v) { this.text = String(v); } });
  return e;
}
function aboutPage() {
  const root = el("main"), ids = {};
  for (const id of ["a-mark", "version", "links", "game-keys", "window-keys", "carry", "details", "close", "update"]) { const e = el(id === "a-mark" ? "span" : "p"); e.hidden = id === "a-mark"; root.append(e); ids[id] = e; }
  return { root, ids, doc: { createElement: el, getElementById: (id) => root.kids.find((k) => k === ids[id]) || null } };
}

test("the launcher's own icon slot, overture: the import takes it, and it replaces the mark only once imported", () => {
  assert.equal(LAUNCHER, "overture");
  assert.ok(KEYS.includes("overture"), "the import accepts --pick overture=<file>");
  assert.equal(importArgs(["--pick", "overture=x.png"]).pick.overture, "x.png");
  assert.match(credited("file\n", [{ key: "overture", set: "emblem", layer: 1, model: "m", by: "gemini", file: "site/icons/games/overture-emblem-1.webp" }], "2026-12-06"), /"Icon of Overture of Empires, the launcher, emblem, layer 1 \(AI-made, temporary\)"/);
  assert.deepEqual(GAME_ICONS.overture, ["emblem", "line"], "the owner's picks are imported (6 December 2026), both sets");
  assert.ok(!GAMES.concat(EARLY).some((g) => g.key === LAUNCHER), "it is not a game: no card, no rail tile");
  // the brand: today's mark stays until an icon is imported
  const top = el("p"), mk = el("span");
  top.append(mk);
  assert.equal(launcherMark({ createElement: el }, mk, "brand-icon", {}), mk);
  assert.equal(top.kids[0], mk);
  assert.equal(launcherMark({ createElement: el }, null, "brand-icon", { overture: ["emblem"] }), null, "no mark on the page, nothing to do");
  const got = launcherMark({ createElement: el }, mk, "brand-icon", { overture: ["emblem", "line"] }, { overture: [1, 3] });
  assert.equal(top.kids[0], got);
  assert.deepEqual(got.attrs, { class: "g-icon brand-icon", "data-g": "overture", "aria-hidden": "true" }, "beside the words, never read twice, and no style attribute");
  assert.deepEqual(got.kids.map((k) => k.className), ["g-l1", "g-l3"]);
  // About, in the app: the icon over the name once imported; on the website, or with none, the page as before
  const a = aboutPage();
  showAbout(a.doc, { app: "0.14.0", update: null, ua: "", mac: false, icons: {} });
  assert.equal(a.root.kids[0], a.ids["a-mark"]);
  assert.equal(a.ids["a-mark"].hidden, true);
  const b = aboutPage();
  showAbout(b.doc, { app: "", update: null, ua: "", mac: false, icons: { overture: ["emblem"] } });
  assert.equal(b.root.kids[0], b.ids["a-mark"], "the website's About is unchanged");
  const c = aboutPage();
  showAbout(c.doc, { app: "0.14.0", update: null, ua: "", mac: false, icons: { overture: ["emblem"] }, layers: { overture: [1, 2] } });
  assert.equal(c.root.kids[0].attrs["data-g"], "overture");
  assert.equal(c.root.kids[0].attrs.class, "g-icon a-mark");
  // the sheets size it, and the pages link the icons' sheet
  assert.match(readFileSync(new URL("../site/launcher.css", import.meta.url), "utf8"), /\.brand \.brand-icon \{ width: 28px; height: 28px/);
  assert.match(readFileSync(new URL("../site/about.css", import.meta.url), "utf8"), /^\.a-mark \{ width: 64px; height: 64px/m);
  const about = readFileSync(new URL("../site/about.html", import.meta.url), "utf8");
  assert.match(about, /<link rel="stylesheet" href="gameicons.css">/);
  assert.match(about, /<span id="a-mark" hidden><\/span>/);
  assert.match(readFileSync(new URL("../site/home.html", import.meta.url), "utf8"), /<p class="brand"><span class="mk rose" aria-hidden="true"><\/span>/, "the brand's mark as it is today, the fallback");
});

test("one prompt per game, by genre and generic pieces only: no game's name, nor our own", () => {
  const p = readPrompts();
  assert.deepEqual([...KEYS, "coda"].filter((k) => !p.games[k]), [], "every game has a prompt, early ones and the world map too");
  assert.equal(p.games.coda.same, "game", "Coda uses Capo's shield for now");
  assert.match(p.games.game.reference, /AK Logos\/[\w-]+\.png$/);
  assert.match(p.style, /no text, letters/i);
  assert.match(p.style, /square/);
  const theirs = /Risk|Catan|Settlers|Slay|Territorial|OpenFront|Diplomacy|Carcassonne|meeple|Gungi|Pai Sho|Avatar|Tak\b|Hive/i;
  const ours = /Concerto of Conquest|Pastorale of Plenty|Shanty of the Shores|Rhapsody of Realms|Arpeggio Ascent|Island Fable|Inch of Ink|Envoy Ensemble|Masonry Melody|stacking game|Floral Harmony|Capo|Coda|Overture|Ancient Kingdom|Arnote/i;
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

test("the import's flags: --set emblem or line, --made-by local only for Capo's own picks", () => {
  assert.equal(importArgs([]).set, "emblem");
  assert.equal(importArgs([]).by, "gemini");
  assert.equal(importArgs(["--set", "line"]).set, "line");
  assert.throws(() => importArgs(["--set", "outline"]), /--set is emblem or line/);
  assert.equal(importArgs(["--made-by", "local", "--pick", "game=capo-emblem.png"]).by, "local");
  assert.throws(() => importArgs(["--made-by", "local"]), /--pick game=/);
  assert.throws(() => importArgs(["--made-by", "local", "--pick", "banners=x.png"]), /Capo's icons/);
  assert.throws(() => importArgs(["--made-by", "me"]), /--made-by is gemini or local/);
  assert.throws(() => importArgs(["--sizes", "64"]), /unknown flag/, "the masks are one size");
});

test("with no --pick the import takes <game>-<set>.png first, then <game>.png", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "icons-"));
  try {
    for (const f of ["banners.png", "banners-line.png", "glass-line.jpg", "fable-emblem.png"]) writeFileSync(path.join(dir, f), "");
    const base = (o) => Object.fromEntries(Object.entries(sources(importArgs(["--from", dir, ...o])).files).map(([k, f]) => [k, path.basename(f)]));
    assert.deepEqual(base([]), { banners: "banners.png", fable: "fable-emblem.png" });
    assert.deepEqual(base(["--set", "line"]), { banners: "banners-line.png", glass: "glass-line.jpg" });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the import lists each game's sets and layers in site/gameicons.js, merged by game, and drops one with none", () => {
  const shipped = readFileSync(new URL("../site/gameicons.js", import.meta.url), "utf8"), onDisk = found(readdirSync(new URL("../site/icons/games/", import.meta.url)));
  assert.equal(listed(shipped, onDisk), shipped, "the file as it ships is what the import writes for the masks on disk");
  const js = listed(shipped, Object.fromEntries(Object.keys(GAME_ICONS).map((k) => [k, {}]))); // no icons
  const one = listed(js, { glass: { emblem: [1, 2] } }), two = listed(one, { banners: { emblem: [1, 2, 3], line: [1, 4] }, glass: { line: [2] } });
  assert.match(two, /GAME_ICONS = Object\.freeze\(\{\n {2}banners: \["emblem", "line"\],\n {2}glass: \["line"\],\n\}\);\nexport const ICON_LAYERS = Object\.freeze\(\{\n {2}banners: \[1, 2, 3, 4\],\n {2}glass: \[2\],\n\}\);\n\/\/ icons: end/);
  assert.equal(listed(two, {}), two, "listing again changes nothing");
  assert.doesNotMatch(listed(two, { glass: {} }), /glass/);
  assert.equal(listed(js, {}), js, "with no icons, listing nothing changes nothing");
  assert.deepEqual(found(["banners-emblem-3.webp", "banners-emblem-1.webp", "banners-line-2.webp", "risk-emblem-1.webp", "banners-64.webp", "tile-line-5.webp"]), { banners: { emblem: [1, 3], line: [2] } });
});

test("the import writes site/gameicons.css: one masked layer per rule, line art under data-icons, and no rule for a missing file", () => {
  const css = readFileSync(new URL("../site/gameicons.css", import.meta.url), "utf8");
  assert.equal(styled(css, found(readdirSync(new URL("../site/icons/games/", import.meta.url)))), css, "the file as it ships is what the import writes for the masks on disk");
  assert.match(css, /^\.g-icon \{ position: relative; display: inline-block/m);
  assert.match(css, /^\.g-icon > i \{ position: absolute; inset: 0;[^}]*mask-size: contain; [^}]*mask-repeat: no-repeat; [^}]*mask-position: center \}/m);
  for (const n of [1, 2, 3, 4]) assert.match(css, new RegExp(`^\\.g-l${n} \\{ background: var\\(--ic${n}, currentColor\\) \\}`, "m"));
  assert.match(css, /@media \(forced-colors: active\) \{ \.g-icon > i \{ forced-color-adjust: none; background: CanvasText \} \}/);
  const out = styled(css, { tile: { line: [1] }, banners: { emblem: [1, 2], line: [1, 3] } }), rules = out.slice(out.indexOf("/* icons: begin")).split("\n").slice(1, -2);
  assert.deepEqual(rules, [
    '.g-icon[data-g="banners"] > .g-l1 { -webkit-mask-image: url(icons/games/banners-emblem-1.webp); mask-image: url(icons/games/banners-emblem-1.webp) }',
    '.g-icon[data-g="banners"] > .g-l2 { -webkit-mask-image: url(icons/games/banners-emblem-2.webp); mask-image: url(icons/games/banners-emblem-2.webp) }',
    ':root[data-icons="line"] .g-icon[data-g="banners"] > .g-l1 { -webkit-mask-image: url(icons/games/banners-line-1.webp); mask-image: url(icons/games/banners-line-1.webp) }',
    ':root[data-icons="line"] .g-icon[data-g="banners"] > .g-l2 { -webkit-mask-image: linear-gradient(#0000, #0000); mask-image: linear-gradient(#0000, #0000) }',
    ':root[data-icons="line"] .g-icon[data-g="banners"] > .g-l3 { -webkit-mask-image: url(icons/games/banners-line-3.webp); mask-image: url(icons/games/banners-line-3.webp) }',
    '.g-icon[data-g="tile"] > .g-l1 { -webkit-mask-image: url(icons/games/tile-line-1.webp); mask-image: url(icons/games/tile-line-1.webp) }',
  ], "a game with only line art draws it always");
  assert.equal(styled(out, { glass: { emblem: [4] } }).match(/data-g="/g).length, 1, "made again whole from the files");
  // the page links it, before the launcher's own sizes
  const html = readFileSync(new URL("../site/home.html", import.meta.url), "utf8");
  assert.ok(html.indexOf('href="gameicons.css"') > 0 && html.indexOf('href="gameicons.css"') < html.indexOf('href="launcher.css"'));
});

test("the import credits each mask as AI-made and temporary, or Capo's shield as our own drawing", () => {
  const head = "file,title,maker,licence,source,date,changes\r\nsite/icons/games/glass-64.webp,old,x,own work,y,2026-01-01,none\r\nsite/icons/games/glass-line-1.webp,old,x,own work,y,2026-01-01,none\r\nsite/icons/games/glass-emblem-4.webp,old,x,own work,y,2026-01-01,none\r\n";
  const made = [1, 2].map((layer) => ({ key: "glass", set: "emblem", layer, model: "gemini-2.5-flash-image", by: "gemini", file: `site/icons/games/glass-emblem-${layer}.webp` }));
  const c = credited(head, made, "2026-12-05"), rows = c.trim().split("\r\n");
  assert.deepEqual(rows.map((r) => r.split(",")[0]), ["file", "site/icons/games/glass-line-1.webp", "site/icons/games/glass-emblem-1.webp", "site/icons/games/glass-emblem-2.webp"], "the set's old rows and the old single picture go; the other set stays");
  assert.equal(rows[2], 'site/icons/games/glass-emblem-1.webp,"Icon of Pastorale of Plenty, emblem, layer 1 (AI-made, temporary)",Arnote Studios with Google Gemini (gemini-2.5-flash-image),"AI-made, temporary","AI-made, temporary (Gemini), ruling 187: prompt in tools/icons-prompts.json, chosen and reviewed by the owner",2026-12-05,snapped to the four key colours; layer 1 as a 256 px WEBP mask');
  const own = credited("file,title,maker,licence,source,date,changes\n", [{ key: "game", set: "line", layer: 3, model: null, by: "local", file: "site/icons/games/game-line-3.webp" }], "2026-12-06");
  assert.equal(own.trim().split("\n")[1], 'site/icons/games/game-line-3.webp,"Icon of Capo, the story game (also Coda\'s for now), line, layer 3",Arnote Studios,own work,Drawn from the Ancient Kingdom shield by tools/icons-shield.py,2026-12-06,snapped to the four key colours; layer 3 as a 256 px WEBP mask');
  assert.doesNotMatch(own, /AI-made|Gemini/);
});

const PY = ["python", "py", "python3"].find((p) => spawnSync(p, ["-c", "import PIL"], { encoding: "utf8" }).status === 0);
test("the import snaps a four-colour picture to masks: light grey is white, specks go, a colour not drawn writes no file", { skip: !PY && "needs Python with Pillow" }, () => {
  const dir = mkdtempSync(path.join(tmpdir(), "icons-")), repo = path.join(dir, "repo"), from = path.join(dir, "review");
  try {
    for (const d of ["site", from]) mkdirSync(path.join(d === "site" ? repo : "", d), { recursive: true });
    for (const f of ["gameicons.js", "gameicons.css"]) writeFileSync(path.join(repo, "site", f), readFileSync(new URL(`../site/${f}`, import.meta.url), "utf8"));
    writeFileSync(path.join(repo, "CREDITS.csv"), "file,title,maker,licence,source,date,changes\n");
    // 512 px: a black ring, a blue square, a red disc, a light grey wash, near-white noise, and a 3 px green speck
    const pic = path.join(from, "capo-line.png");
    const draw = spawnSync(PY, ["-c", `
import sys
from PIL import Image, ImageDraw
im = Image.new("RGB", (512, 512), (255, 255, 255)); d = ImageDraw.Draw(im)
d.rectangle((0, 0, 511, 100), fill=(215, 215, 215))
d.point([(300, 50), (310, 60)], fill=(240, 244, 236))
d.ellipse((40, 140, 470, 500), outline=(10, 10, 10), width=24)
d.rectangle((150, 220, 260, 330), fill=(20, 20, 235))
d.ellipse((290, 260, 400, 370), fill=(235, 15, 10))
d.rectangle((420, 120, 422, 122), fill=(0, 200, 0))
im.save(sys.argv[1])`, pic], { encoding: "utf8" });
    assert.equal(draw.status, 0, draw.stderr);
    const say = [];
    assert.equal(importIcons(["--repo", repo, "--from", from, "--set", "line", "--made-by", "local", "--pick", "game=capo-line.png", "--date", "2026-12-06"], (l) => say.push(l)), 0);
    const games = path.join(repo, "site/icons/games");
    assert.deepEqual(readdirSync(games).sort(), ["game-line-1.webp", "game-line-2.webp", "game-line-3.webp"], "no green file: the speck is gone");
    const read = spawnSync(PY, ["-c", `
import sys, json
from PIL import Image
out = {}
for f in sys.argv[1:]:
    im = Image.open(f); a = im.getchannel("A"); h = a.histogram()
    out[f[-6]] = [im.size, im.mode, im.getpixel((128, 128))[:3], sum(h[1:255]), h[255], a.getpixel((128, 10))]
print(json.dumps(out))`, ...[1, 2, 3].map((n) => path.join(games, `game-line-${n}.webp`))], { encoding: "utf8" });
    assert.equal(read.status, 0, read.stderr);
    const m = JSON.parse(read.stdout);
    for (const n of ["1", "2", "3"]) {
      assert.deepEqual(m[n].slice(0, 2), [[256, 256], "RGBA"]);
      assert.ok(m[n][3] > 0, `layer ${n} is antialiased: some partial alpha`);
      assert.ok(m[n][4] > 0, `layer ${n} has solid pixels`);
      assert.equal(m[n][5], 0, `the light grey wash is white, not layer ${n}`);
    }
    assert.deepEqual(m["2"][2], [255, 255, 255], "white under the alpha");
    assert.match(readFileSync(path.join(repo, "site/gameicons.js"), "utf8"), /game: \["line"\],[\s\S]*game: \[1, 2, 3\],/);
    assert.match(readFileSync(path.join(repo, "site/gameicons.css"), "utf8"), /^\.g-icon\[data-g="game"\] > \.g-l3 \{ -webkit-mask-image: url\(icons\/games\/game-line-3\.webp\)/m);
    const credits = readFileSync(path.join(repo, "CREDITS.csv"), "utf8");
    assert.equal(credits.trim().split("\n").length, 4);
    assert.match(credits, /game-line-2\.webp,[^\n]*,Arnote Studios,own work,Drawn from the Ancient Kingdom shield by tools\/icons-shield\.py,2026-12-06,/);
    assert.ok(!existsSync(path.join(games, "game-line-4.webp")));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
