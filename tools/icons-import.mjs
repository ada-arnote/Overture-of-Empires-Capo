// SPDX-License-Identifier: AGPL-3.0-or-later
// Brings the owner's chosen game icons into the repository (ruling 187). The owner makes them in the Gemini app in the browser
// with the prompts in tools/icons-prompts.json (or with tools/icons-gemini.mjs, on an API key), and saves the ones chosen in a
// review folder outside the repository, by default A:\Projects\Ancient Kingdom\3d-sources\icons-review\<today>\.
//   node tools/icons-import.mjs [--from <folder>] [--set emblem|line] [--pick game=<file or n>]... [--made-by gemini|local]
//                               [--model <words>] [--dry-run]
// Each picture is drawn in four flat key colours on white (ruling 187): black is layer 1, blue (#0000ff) layer 2, red
// (#ff0000) layer 3 and green (#00c800) layer 4. Every game has two sets of icons, emblem and line; --set says which set the
// pictures are (emblem by default).
// With no --pick it takes every <game>-<set>.png, else <game>.png (or .jpg, .jpeg, .webp), in the folder, game being a key
// below. --pick maps a game to a picture of one icon: the file the browser saved, by its name in the folder or a full path
// ("banners=Gemini_Generated_Image_ab12.png"), or variant n of the script's <game>-<n>.png; --pick may be given again, or
// hold several pairs split by commas.
// For each game it crops the picture square, snaps every pixel to the nearest key colour at 4x the size (light greys and
// near-whites count as white), drops specks, and writes one alpha mask per layer that has pixels, downsampled to 256 px:
// site/icons/games/<game>-<set>-<n>.webp, white with the layer's coverage as its alpha. The page paints each mask in a theme
// colour (site/looks.js iconTones). It then lists the game in site/gameicons.js, which turns the icon on in the launcher's
// rail, shelf and cards, writes the masks' rules into site/gameicons.css, and writes one CREDITS.csv row per file, marked
// AI-made and temporary. --made-by local is for Capo's icons drawn by tools/icons-shield.py from the Ancient Kingdom shield:
// they are our own work, not AI-made, and credited so. Importing a game's set again replaces its files and rows. Coda uses
// Capo's icon (key "game") for now: it is not imported on its own.
// The launcher has an icon slot of its own, key "overture" (Overture of Empires, the launcher): imported like a game's, it
// takes the place of the launcher's mark at the top or on the rail and on About; until then the mark stays as it is.
// Snapping uses Python with Pillow (pip install pillow), which the project's Python tools already use.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { REVIEW_ROOT, today } from "./icons-gemini.mjs";

const here = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
/** The masks' size in px, and the scale they are snapped at before it is downsampled (the antialiasing). */
export const SIZE = 256, SS = 4;
/** A speck: a patch of one colour smaller than this, in px at the snapping size (4 px at 256), is filled from around it. */
export const SPECK = 64;
/** The two sets of icons, the default first. site/looks.js ICON_SETS holds the same words. */
export const SETS = ["emblem", "line"];
export const LAYERS = [1, 2, 3, 4];
/** Who drew a set: Gemini (AI-made, temporary), or tools/icons-shield.py (our own, Capo's only). */
export const MADE_BY = ["gemini", "local"];
/** What takes an icon: the games by the launcher's keys (site/home.js), the world map's page, and the launcher itself
 *  ("overture", site/gameicons.js LAUNCHER: its brand and About). */
export const KEYS = ["banners", "fable", "glass", "inch", "game", "margins", "stacking", "tile", "garden", "world", "overture"];
const BEGIN = "// icons: begin (tools/icons-import.mjs)", END = "// icons: end";
const CSS_BEGIN = "/* icons: begin (tools/icons-import.mjs) */", CSS_END = "/* icons: end */";
const EXTS = ["png", "jpg", "jpeg", "webp"];
const MASK = /^(\w+)-(emblem|line)-([1-4])\.webp$/;

export function parseArgs(argv) {
  const o = { from: null, pick: {}, set: "emblem", by: "gemini", dry: false, repo: here, date: today(), model: null };
  const pairs = (v) => { for (const x of v.split(",").map((s) => s.trim()).filter(Boolean)) { const i = x.indexOf("="); if (i < 1 || i === x.length - 1) throw new Error(`"${x}": write game=<file or n>`); o.pick[x.slice(0, i).trim()] = x.slice(i + 1).trim(); } };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => { const v = argv[++i]; if (v === undefined) throw new Error(`${a} needs a value`); return v; };
    if (a === "--from") o.from = next();
    else if (a === "--pick" || a === "--file") pairs(next());
    else if (a === "--set") o.set = next();
    else if (a === "--made-by") o.by = next();
    else if (a === "--model") o.model = next();
    else if (a === "--dry-run") o.dry = true;
    else if (a === "--repo") o.repo = path.resolve(next()); // tests: a copy of the repository
    else if (a === "--date") o.date = next();
    else throw new Error(`unknown flag ${a}`);
  }
  if (!SETS.includes(o.set)) throw new Error(`--set is ${SETS.join(" or ")}`);
  if (!MADE_BY.includes(o.by)) throw new Error(`--made-by is ${MADE_BY.join(" or ")}`);
  for (const k of Object.keys(o.pick)) {
    if (k === "coda") throw new Error("Coda uses Capo's icon for now: pick game= instead");
    if (!KEYS.includes(k)) throw new Error(`no game "${k}"; the games are ${KEYS.join(", ")}`);
  }
  // only Capo's icons are drawn locally (tools/icons-shield.py), and only a named pick is credited so
  if (o.by === "local" && (!Object.keys(o.pick).length || Object.keys(o.pick).some((k) => k !== "game"))) throw new Error("--made-by local is for Capo's icons from tools/icons-shield.py: give --pick game=<file>");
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
    if (!EXTS.includes(path.extname(f).slice(1).toLowerCase())) throw new Error(`${k}: ${path.basename(f)} is not a picture (${EXTS.join(", ")})`);
    out[k] = f;
  }
  if (!Object.keys(o.pick).length) {
    for (const k of KEYS) { const f = [`${k}-${o.set}`, k].flatMap((n) => EXTS.map((e) => path.join(from, `${n}.${e}`))).find(existsSync); if (f) out[k] = f; }
    if (!Object.keys(out).length) throw new Error(`nothing to import in ${from}: save the pictures as <game>-${o.set}.png or <game>.png (${KEYS.join(", ")}), or map the browser's file names with --pick game=<file>`);
  }
  return { from, files: out };
}

/** The model that made a game's pictures, from prompts.json in its review folder, if it says. */
function modelOf(from, key) {
  try { const r = JSON.parse(readFileSync(path.join(from, "prompts.json"), "utf8")); return r.games?.[key]?.model || r.model || null; } catch { return null; }
}

// The snap: each pixel to the nearest key colour by plain RGB distance; a grey (its channels within 48 of each other) is
// white when light and black when dark, so near-whites, light greys and grey antialiasing never land on a colour. Then
// specks (a patch of one colour under the threshold, 4-connected) take the colour most found around them. Then one mask
// per layer, downsampled with a box filter so its alpha is the layer's coverage.
const PY = String.raw`
import json, sys
from PIL import Image
KEY = [(255, 255, 255), (0, 0, 0), (0, 0, 255), (255, 0, 0), (0, 200, 0)]  # white, then layers 1 to 4

def nearest(r, g, b):
    if max(r, g, b) - min(r, g, b) < 48:
        return 0 if r + g + b >= 384 else 1
    return min(range(5), key=lambda i: (r - KEY[i][0]) ** 2 + (g - KEY[i][1]) ** 2 + (b - KEY[i][2]) ** 2)

def snap(im):
    raw, memo = im.tobytes(), {}
    out = bytearray(len(raw) // 3)
    for i in range(len(out)):
        k = raw[3 * i:3 * i + 3]
        v = memo.get(k)
        if v is None:
            v = memo[k] = nearest(k[0], k[1], k[2])
        out[i] = v
    return out

def despeck(idx, w, speck):
    n, seen = len(idx), bytearray(len(idx))
    for s in range(n):
        if seen[s]:
            continue
        c, stack, comp, near = idx[s], [s], [], {}
        seen[s] = 1
        while stack:
            p = stack.pop()
            comp.append(p)
            x = p % w
            for q in (p - w if p >= w else -1, p + w if p + w < n else -1, p - 1 if x else -1, p + 1 if x < w - 1 else -1):
                if q < 0:
                    continue
                if idx[q] == c:
                    if not seen[q]:
                        seen[q] = 1
                        stack.append(q)
                elif len(comp) < speck:
                    near[idx[q]] = near.get(idx[q], 0) + 1
        if len(comp) < speck and near:
            fill = max(near, key=near.get)
            for p in comp:
                idx[p] = fill

job = json.load(sys.stdin)
size, ss, done = job["size"], job["ss"], {}
for it in job["items"]:
    im = Image.open(it["src"])
    if im.mode in ("RGBA", "LA", "PA") or (im.mode == "P" and "transparency" in im.info):
        im = im.convert("RGBA")
        bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
        bg.alpha_composite(im)
        im = bg
    im = im.convert("RGB")
    w, h = im.size
    s = min(w, h)
    im = im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s))
    big = size * ss
    im = im.resize((big, big), Image.LANCZOS)
    idx = snap(im)
    despeck(idx, big, job["speck"])
    flat, layers = bytes(idx), []
    for n in (1, 2, 3, 4):
        m = flat.translate(bytes(255 if i == n else 0 for i in range(256)))
        if m.count(255) == 0:
            continue
        a = Image.frombytes("L", (big, big), m).resize((size, size), Image.BOX)
        out = Image.new("RGBA", (size, size), (255, 255, 255, 0))
        out.putalpha(a)
        out.save(it["outs"][str(n)], "WEBP", lossless=True, method=6)
        layers.append(n)
    done[it["src"]] = layers
print(json.dumps(done))
`;

/** Snaps and writes the masks with Pillow. items: [{ src, outs: { n: file } }]. Answers { src: [layers written] }. */
export function masks(items, { size = SIZE, ss = SS, speck = SPECK } = {}) {
  for (const py of ["python", "py", "python3"]) {
    const r = spawnSync(py, ["-c", PY], { input: JSON.stringify({ items, size, ss, speck }), encoding: "utf8", maxBuffer: 1 << 24 });
    if (r.error?.code === "ENOENT") continue;
    if (r.status !== 0) throw new Error(`snapping failed (${py}): ${(r.stderr || "").trim().split("\n").pop()}${/No module named 'PIL'/.test(r.stderr) ? ". Install Pillow: pip install pillow" : ""}`);
    return JSON.parse(r.stdout.trim().split("\n").pop());
  }
  throw new Error("snapping needs Python with Pillow (pip install pillow); no python was found");
}

/** The masks in a folder: { key: { set: [layers] } }, from their file names. */
export function found(names) {
  const out = {};
  for (const f of names) {
    const m = MASK.exec(f);
    if (!m || !KEYS.includes(m[1])) continue;
    ((out[m[1]] ||= {})[m[2]] ||= []).push(Number(m[3]));
  }
  for (const k of Object.keys(out)) for (const s of Object.keys(out[k])) out[k][s].sort((a, b) => a - b);
  return out;
}

const order = (keys) => [...keys].sort((x, y) => KEYS.indexOf(x) - KEYS.indexOf(y));
const setsOf = (row) => SETS.filter((s) => row?.[s]?.length);

/** site/gameicons.js with these games listed. rows: { key: { set: [layers] } }, merged over those already there (by game).
 *  Writes GAME_ICONS (key: the sets it has) and ICON_LAYERS (key: every layer any of its sets has). */
export function listed(text, rows) {
  const a = text.indexOf(BEGIN), b = text.indexOf(END);
  if (a < 0 || b < a) throw new Error("site/gameicons.js: its icons marks are missing");
  const block = text.slice(a, b), sets = {}, layers = {};
  for (const m of block.matchAll(/^\s+(\w+): \[((?:"\w+"(?:, )?)+)\],?$/gm)) sets[m[1]] = [...m[2].matchAll(/"(\w+)"/g)].map((x) => x[1]).filter((s) => SETS.includes(s));
  for (const m of block.matchAll(/^\s+(\w+): \[([\d, ]+)\],?$/gm)) layers[m[1]] = m[2].split(",").map(Number);
  for (const [k, row] of Object.entries(rows)) {
    const s = setsOf(row);
    if (!s.length) { delete sets[k]; delete layers[k]; continue; }
    sets[k] = s;
    layers[k] = LAYERS.filter((n) => s.some((x) => row[x].includes(n)));
  }
  const keys = order(Object.keys(sets).filter((k) => sets[k].length));
  const body = (f) => keys.map((k) => `  ${k}: [${f(k)}],`).join("\n");
  const one = body((k) => sets[k].map((s) => `"${s}"`).join(", ")), two = body((k) => (layers[k] || LAYERS).join(", "));
  return `${text.slice(0, a)}${BEGIN}\nexport const GAME_ICONS = Object.freeze({\n${one}${one ? "\n" : ""}});\nexport const ICON_LAYERS = Object.freeze({\n${two}${two ? "\n" : ""}});\n${text.slice(b)}`;
}

const maskOf = (file) => `-webkit-mask-image: ${file}; mask-image: ${file}`;
const NONE = "linear-gradient(#0000, #0000)";
/** site/gameicons.css with one rule per game, set and layer, written between its marks from rows: { key: { set: [layers] } }
 *  (every game there is: the rules are made again whole). A game's emblems are drawn by default and its line art under
 *  :root[data-icons="line"]; a layer the line art lacks is masked out there. A game with only one set draws that set always. */
export function styled(text, rows) {
  const a = text.indexOf(CSS_BEGIN), b = text.indexOf(CSS_END);
  if (a < 0 || b < a) throw new Error("site/gameicons.css: its icons marks are missing");
  const out = [];
  for (const k of order(Object.keys(rows))) {
    const s = setsOf(rows[k]);
    if (!s.length) continue;
    const base = s[0], at = (n) => `.g-icon[data-g="${k}"] > .g-l${n}`, url = (set, n) => `url(icons/games/${k}-${set}-${n}.webp)`;
    for (const n of rows[k][base]) out.push(`${at(n)} { ${maskOf(url(base, n))} }`);
    if (base === "emblem" && s.includes("line")) {
      for (const n of LAYERS.filter((x) => rows[k].line.includes(x) || rows[k].emblem.includes(x))) {
        out.push(`:root[data-icons="line"] ${at(n)} { ${maskOf(rows[k].line.includes(n) ? url("line", n) : NONE)} }`);
      }
    }
  }
  return `${text.slice(0, a)}${CSS_BEGIN}\n${out.join("\n")}${out.length ? "\n" : ""}${text.slice(b)}`;
}

const NAMES = { banners: "Concerto of Conquest", fable: "Shanty of the Shores", glass: "Pastorale of Plenty", inch: "Rhapsody of Realms", game: "Capo, the story game (also Coda's for now)", margins: "Envoy Ensemble", stacking: "Arpeggio Ascent", tile: "Masonry Melody", garden: "Floral Harmony", world: "The world map", overture: "Overture of Empires, the launcher" };
const csv = (v) => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);

/** CREDITS.csv with the rows for these files, replacing every row of the same games' sets (and any older single-picture
 *  rows of those games). made: [{ key, set, layer, model, by, file }]. */
export function credited(text, made, date) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n", sets = new Set(made.map((m) => `${m.key}-${m.set}`)), keys = new Set(made.map((m) => m.key));
  const old = (l) => {
    const m = /^site\/icons\/games\/(\w+)-(emblem|line)-\d\.webp,/.exec(l), was = /^site\/icons\/games\/(\w+)-\d+\.(webp|png),/.exec(l);
    return (!!m && sets.has(`${m[1]}-${m[2]}`)) || (!!was && keys.has(was[1]));
  };
  const lines = text.split(/\r?\n/).filter((l, i, all) => !(i === all.length - 1 && l === "")).filter((l) => !old(l));
  for (const m of made) {
    const changes = `snapped to the four key colours; layer ${m.layer} as a ${SIZE} px WEBP mask`;
    lines.push((m.by === "local"
      ? [m.file, `Icon of ${NAMES[m.key]}, ${m.set}, layer ${m.layer}`, "Arnote Studios", "own work", "Drawn from the Ancient Kingdom shield by tools/icons-shield.py", date, changes]
      : [m.file, `Icon of ${NAMES[m.key]}, ${m.set}, layer ${m.layer} (AI-made, temporary)`, `Arnote Studios with Google Gemini (${m.model})`, "AI-made, temporary",
        "AI-made, temporary (Gemini), ruling 187: prompt in tools/icons-prompts.json, chosen and reviewed by the owner", date, changes]).map(csv).join(","));
  }
  return lines.join(eol) + eol;
}

export function main(argv = process.argv.slice(2), log = console.log) {
  const o = parseArgs(argv), { from, files } = sources(o), dir = path.join(o.repo, "site/icons/games");
  const items = [], models = {};
  const file = (k, n) => `${k}-${o.set}-${n}.webp`;
  for (const [k, src] of Object.entries(files)) {
    models[k] = o.by === "local" ? null : o.model || modelOf(from, k) || "Gemini app";
    items.push({ src, key: k, outs: Object.fromEntries(LAYERS.map((n) => [String(n), path.join(dir, file(k, n))])) });
    log(`${k} (${o.set}): ${src} -> site/icons/games/${k}-${o.set}-<1 to 4>.webp`);
  }
  if (o.dry) { log("Dry run: nothing written."); return 0; }
  mkdirSync(dir, { recursive: true });
  // a game's set imported again: its old masks go (a layer it no longer has leaves no file), and so does an older picture
  for (const f of readdirSync(dir)) {
    const m = MASK.exec(f), was = /^(\w+)-\d+\.(webp|png)$/.exec(f);
    if ((m && files[m[1]] && m[2] === o.set) || (was && files[was[1]])) rmSync(path.join(dir, f));
  }
  const done = masks(items.map(({ src, outs }) => ({ src, outs })));
  const made = [];
  for (const it of items) {
    const got = done[it.src] || [];
    if (!got.length) log(`${it.key}: no key colour found in ${it.src}; nothing written for it`);
    for (const n of got) made.push({ key: it.key, set: o.set, layer: n, model: models[it.key], by: o.by, file: `site/icons/games/${file(it.key, n)}` });
  }
  const all = found(readdirSync(dir));
  const icons = path.join(o.repo, "site/gameicons.js"), css = path.join(o.repo, "site/gameicons.css"), credits = path.join(o.repo, "CREDITS.csv");
  writeFileSync(icons, listed(readFileSync(icons, "utf8"), { ...Object.fromEntries(Object.keys(files).map((k) => [k, {}])), ...all }));
  writeFileSync(css, styled(readFileSync(css, "utf8"), all));
  writeFileSync(credits, credited(readFileSync(credits, "utf8"), made, o.date));
  let total = 0;
  for (const f of readdirSync(dir)) total += readFileSync(path.join(dir, f)).length;
  const n = new Set(made.map((m) => m.key)).size;
  log(`Imported ${n} game${n === 1 ? "" : "s"} (${o.set}): site/icons/games/ now holds ${(total / 1000).toFixed(1)} kB. site/gameicons.js, site/gameicons.css and CREDITS.csv are updated.`);
  log("Next: npm run check, look at the launcher (npm run launcher), then commit.");
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(); } catch (e) { console.error(e.message); process.exitCode = 1; }
}
