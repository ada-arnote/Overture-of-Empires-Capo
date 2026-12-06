// SPDX-License-Identifier: AGPL-3.0-or-later
// Brings the owner's chosen game icons into the repository (ruling 187). The owner makes them in the Gemini app in the browser
// with the prompts in tools/icons-prompts.json (or with tools/icons-gemini.mjs, on an API key), and saves the ones chosen in a
// review folder outside the repository, by default A:\Projects\Ancient Kingdom\3d-sources\icons-review\<today>\.
//   node tools/icons-import.mjs [--from <folder>] [--pick game=<file or n>]... [--sizes 64,128,256] [--type webp|png] [--model <words>] [--dry-run]
// With no --pick it takes every <game>.png (or .jpg, .jpeg, .webp) in the folder, game being a key below. --pick maps a game
// to the file the browser saved, by its name in the folder or a full path ("banners=Gemini_Generated_Image_ab12.png"), or to
// variant n of the script's <game>-<n>.png; --pick may be given again, or hold several pairs split by commas.
// For each game it crops the picture square, resizes it to each size and writes site/icons/games/<game>-<size>.<type>. It then
// lists the game in site/gameicons.js, which turns the icon on in the launcher's rail, shelf and cards, and writes one
// CREDITS.csv row per file, marked AI-made and temporary. Importing a game again replaces its files and rows. Coda uses Capo's
// icon (key "game") for now: it is not imported on its own.
// Resizing uses Python with Pillow (pip install pillow), which the project's Python tools already use.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { REVIEW_ROOT, today } from "./icons-gemini.mjs";

const here = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const SIZES = [64, 128, 256];
/** The games that take an icon: the launcher's keys (site/home.js), and the world map's page. */
export const KEYS = ["banners", "fable", "glass", "inch", "game", "margins", "stacking", "tile", "garden", "world"];
const BEGIN = "// icons: begin (tools/icons-import.mjs)", END = "// icons: end";
const EXTS = ["png", "jpg", "jpeg", "webp"];

export function parseArgs(argv) {
  const o = { from: null, pick: {}, sizes: SIZES, type: "webp", dry: false, repo: here, date: today(), model: null };
  const pairs = (v) => { for (const x of v.split(",").map((s) => s.trim()).filter(Boolean)) { const i = x.indexOf("="); if (i < 1 || i === x.length - 1) throw new Error(`"${x}": write game=<file or n>`); o.pick[x.slice(0, i).trim()] = x.slice(i + 1).trim(); } };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => { const v = argv[++i]; if (v === undefined) throw new Error(`${a} needs a value`); return v; };
    if (a === "--from") o.from = next();
    else if (a === "--pick" || a === "--file") pairs(next());
    else if (a === "--sizes") o.sizes = next().split(",").map(Number);
    else if (a === "--type") o.type = next();
    else if (a === "--model") o.model = next();
    else if (a === "--dry-run") o.dry = true;
    else if (a === "--repo") o.repo = path.resolve(next()); // tests: a copy of the repository
    else if (a === "--date") o.date = next();
    else throw new Error(`unknown flag ${a}`);
  }
  if (!["webp", "png"].includes(o.type)) throw new Error("--type is webp or png");
  if (!o.sizes.length || o.sizes.some((n) => !Number.isInteger(n) || n < 16 || n > 1024)) throw new Error("--sizes takes whole numbers from 16 to 1024");
  o.sizes = [...new Set(o.sizes)].sort((a, b) => a - b);
  for (const k of Object.keys(o.pick)) {
    if (k === "coda") throw new Error("Coda uses Capo's icon for now: pick game= instead");
    if (!KEYS.includes(k)) throw new Error(`no game "${k}"; the games are ${KEYS.join(", ")}`);
  }
  return o;
}

/** The review folder: --from, else today's, else the newest dated one, else null. */
const folder = (o) => {
  if (o.from) return o.from;
  const t = path.join(REVIEW_ROOT, o.date);
  if (existsSync(t)) return t;
  try { return readdirSync(REVIEW_ROOT).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().map((d) => path.join(REVIEW_ROOT, d)).pop() || null; } catch { return null; }
};

/** Where each chosen picture is: { from, files: { key: file } }. */
export function sources(o) {
  const out = {}, from = folder(o);
  if (!from || !existsSync(from)) throw new Error(`no review folder: give --from <folder> (looked in ${path.join(REVIEW_ROOT, o.date)})`);
  for (const [k, v] of Object.entries(o.pick)) {
    const f = /^\d+$/.test(v) ? EXTS.map((e) => path.join(from, `${k}-${v}.${e}`)).find(existsSync) : [path.resolve(from, v)].find(existsSync);
    if (!f) throw new Error(`${k}: no picture ${/^\d+$/.test(v) ? `${k}-${v}.png` : v} in ${from}`);
    out[k] = f;
  }
  if (!Object.keys(o.pick).length) {
    for (const k of KEYS) { const f = EXTS.map((e) => path.join(from, `${k}.${e}`)).find(existsSync); if (f) out[k] = f; }
    if (!Object.keys(out).length) throw new Error(`nothing to import in ${from}: save the pictures as <game>.png (${KEYS.join(", ")}), or map the browser's file names with --pick game=<file>`);
  }
  return { from, files: out };
}

/** The model that made a game's pictures, from prompts.json in its review folder, if it says. */
function modelOf(from, key) {
  try { const r = JSON.parse(readFileSync(path.join(from, "prompts.json"), "utf8")); return r.games?.[key]?.model || r.model || null; } catch { return null; }
}

const PY = String.raw`
import json, sys
from PIL import Image
job = json.load(sys.stdin)
for it in job["items"]:
    im = Image.open(it["src"])
    im = im.convert("RGBA")
    w, h = im.size
    s = min(w, h)
    im = im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s))
    for size, out in it["outs"]:
        r = im.resize((size, size), Image.LANCZOS)
        if job["type"] == "webp":
            r.save(out, "WEBP", quality=82, method=6)
        else:
            r.save(out, "PNG", optimize=True)
print("ok")
`;

/** Resizes with Pillow. items: [{ src, outs: [[size, file]] }]. */
function resize(items, type) {
  for (const py of ["python", "py", "python3"]) {
    const r = spawnSync(py, ["-c", PY], { input: JSON.stringify({ items, type }), encoding: "utf8" });
    if (r.error?.code === "ENOENT") continue;
    if (r.status !== 0) throw new Error(`resizing failed (${py}): ${(r.stderr || "").trim().split("\n").pop()}${/No module named 'PIL'/.test(r.stderr) ? ". Install Pillow: pip install pillow" : ""}`);
    return;
  }
  throw new Error("resizing needs Python with Pillow (pip install pillow); no python was found");
}

/** site/gameicons.js with these games listed. rows: { key: [sizes, type] }, merged over those already there. */
export function listed(text, rows) {
  const a = text.indexOf(BEGIN), b = text.indexOf(END);
  if (a < 0 || b < a) throw new Error("site/gameicons.js: its icons marks are missing");
  const block = text.slice(a, b), had = {};
  for (const m of block.matchAll(/^\s+(\w+): \[\[([\d, ]+)\], "(webp|png)"\],?$/gm)) had[m[1]] = [m[2].split(",").map(Number), m[3]];
  const all = { ...had, ...rows }, keys = Object.keys(all).sort((x, y) => KEYS.indexOf(x) - KEYS.indexOf(y));
  const body = keys.map((k) => `  ${k}: [[${all[k][0].join(", ")}], "${all[k][1]}"],`).join("\n");
  return `${text.slice(0, a)}${BEGIN}\nexport const GAME_ICONS = Object.freeze({\n${body}${body ? "\n" : ""}});\n${text.slice(b)}`;
}

const NAMES = { banners: "Brass and Banners", fable: "The Island Fable", glass: "Grain and Glass", inch: "An Inch of Ink", game: "Capo, the story game (also Coda's for now)", margins: "Margins of Trust", stacking: "The stacking game", tile: "Hedge and Highway", garden: "The Garden", world: "The world map" };
const csv = (v) => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);

/** CREDITS.csv with the rows for these files, replacing every row of the same games' icons. */
export function credited(text, made, date) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n", keys = new Set(made.map((m) => m.key));
  const old = (l) => { const m = /^site\/icons\/games\/(\w+)-\d+\.(webp|png),/.exec(l); return !!m && keys.has(m[1]); };
  const lines = text.split(/\r?\n/).filter((l, i, all) => !(i === all.length - 1 && l === "")).filter((l) => !old(l));
  for (const m of made) {
    lines.push([m.file, `Icon of ${NAMES[m.key]} (AI-made, temporary)`, `Arnote Studios with Google Gemini (${m.model})`, "AI-made, temporary",
      "AI-made, temporary (Gemini), ruling 187: prompt in tools/icons-prompts.json, chosen and reviewed by the owner", date,
      `cropped square and resized to ${m.size} px ${m.type.toUpperCase()}`].map(csv).join(","));
  }
  return lines.join(eol) + eol;
}

export function main(argv = process.argv.slice(2), log = console.log) {
  const o = parseArgs(argv), { from, files } = sources(o), dir = path.join(o.repo, "site/icons/games");
  const items = [], made = [], rows = {};
  for (const [k, src] of Object.entries(files)) {
    const model = o.model || modelOf(from, k) || "Gemini app";
    const outs = o.sizes.map((s) => [s, path.join(dir, `${k}-${s}.${o.type}`)]);
    items.push({ src, outs });
    for (const [s] of outs) made.push({ key: k, size: s, type: o.type, model, file: `site/icons/games/${k}-${s}.${o.type}` });
    rows[k] = [o.sizes, o.type];
    log(`${k}: ${src} -> ${outs.map(([, f]) => path.relative(o.repo, f)).join(", ")}`);
  }
  if (o.dry) { log("Dry run: nothing written."); return 0; }
  mkdirSync(dir, { recursive: true });
  // a game imported again in another type or other sizes: its old files go, so none is left without a row
  for (const f of readdirSync(dir)) { const k = f.replace(/-\d+\.(webp|png)$/, ""); if (rows[k] && !made.some((m) => m.file.endsWith(`/${f}`))) rmSync(path.join(dir, f)); }
  resize(items, o.type);
  const icons = path.join(o.repo, "site/gameicons.js"), credits = path.join(o.repo, "CREDITS.csv");
  writeFileSync(icons, listed(readFileSync(icons, "utf8"), rows));
  writeFileSync(credits, credited(readFileSync(credits, "utf8"), made, o.date));
  let total = 0;
  for (const f of readdirSync(dir)) total += readFileSync(path.join(dir, f)).length;
  log(`Imported ${Object.keys(rows).length} game${Object.keys(rows).length === 1 ? "" : "s"}: site/icons/games/ now holds ${(total / 1000).toFixed(1)} kB. site/gameicons.js and CREDITS.csv are updated.`);
  log("Next: npm run check, look at the launcher (npm run launcher), then commit.");
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(); } catch (e) { console.error(e.message); process.exitCode = 1; }
}
