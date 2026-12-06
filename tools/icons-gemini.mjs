// SPDX-License-Identifier: AGPL-3.0-or-later
// An optional way to make the games' icons (ruling 187): the owner makes them in the Gemini app in the browser with the same
// prompts (docs/plans/icons-howto.md). This script asks Google's Gemini image models for them instead, on the owner's API key,
// which needs billing turned on: Gemini's image models are not on the free tier. gemini-2.5-flash-image, the default, is
// marked for shutdown on 15 March 2027; pass --model for another (gemini-3.1-flash-image, or gemini-nano-banana-2.1 with
// --api interactions), or set GEMINI_IMAGE_MODEL.
//   node tools/icons-gemini.mjs [--dry-run] [--only <game>] [--variants <n>] [--model <id>] [--api generate|interactions|predict] [--out <folder>]
// The prompts are tools/icons-prompts.json: the house style, then each game's own picture. Capo (game) sends the chosen
// shield PNG as a reference image; Coda uses Capo's picture for now and is not asked for on its own.
// Each picture is written to a review folder outside the repository, by default
//   A:\Projects\Ancient Kingdom\3d-sources\icons-review\<date>\<game>-<n>.png
// with prompts.json beside them, recording each prompt sent. Nothing is written into the repository: the owner picks one
// picture per game and tools/icons-import.mjs brings it in.
// The key is read from GEMINI_API_KEY and sent only in the request's x-goog-api-key header to Google's API. It is never
// printed, logged or written to a file.
// APIs (Google AI for developers, December 2026): "generate" is POST /v1beta/models/<model>:generateContent with
// generationConfig.responseModalities ["TEXT","IMAGE"] and imageConfig.aspectRatio "1:1", the image in
// candidates[].content.parts[].inlineData; "interactions" is POST /v1beta/interactions (the newer API, Api-Revision header),
// with response_format { type: "image", aspect_ratio: "1:1" }; "predict" is POST /v1beta/models/<model>:predict for Imagen
// models (instances[].prompt, parameters.sampleCount), which Google has since shut down, kept for a model that still answers.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const API = "https://generativelanguage.googleapis.com/v1beta";
export const DEFAULT_MODEL = "gemini-2.5-flash-image";
export const REVIEW_ROOT = "A:/Projects/Ancient Kingdom/3d-sources/icons-review";
const REVISION = "2026-05-20"; // the Interactions API's revision its docs are written against

/** Today on this computer's calendar, YYYY-MM-DD. */
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** The prompts file, read and checked. */
export function readPrompts(file = path.join(root, "tools/icons-prompts.json")) {
  const p = JSON.parse(readFileSync(file, "utf8"));
  if (typeof p.style !== "string" || !p.games || typeof p.games !== "object") throw new Error(`${file}: needs "style" and "games"`);
  return p;
}

/** The full prompt sent for one game: the house style, then the game's picture. null for a game that copies another. */
export function promptFor(p, key) {
  const g = p.games[key];
  if (!g) throw new Error(`no game "${key}" in the prompts; known: ${Object.keys(p.games).join(", ")}`);
  if (g.same) return null;
  return `${g.prompt}\n\n${p.style}`;
}

/** The flags, read from argv. */
export function parseArgs(argv) {
  const o = { dry: false, only: null, variants: 3, model: process.env.GEMINI_IMAGE_MODEL || DEFAULT_MODEL, api: null, out: null, date: today() };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => { const v = argv[++i]; if (v === undefined || v.startsWith("--")) throw new Error(`${a} needs a value`); return v; };
    if (a === "--dry-run") o.dry = true;
    else if (a === "--only") o.only = next().split(",").map((x) => x.trim()).filter(Boolean);
    else if (a === "--variants") o.variants = Number(next());
    else if (a === "--model") o.model = next();
    else if (a === "--api") o.api = next();
    else if (a === "--out") o.out = next();
    else if (a === "--date") o.date = next();
    else if (a === "--help" || a === "-h") o.help = true;
    else throw new Error(`unknown flag ${a}`);
  }
  if (!Number.isInteger(o.variants) || o.variants < 1 || o.variants > 8) throw new Error("--variants takes a whole number from 1 to 8 (2 to 4 is the usual)");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.date)) throw new Error("--date takes YYYY-MM-DD");
  o.api ||= /^imagen/i.test(o.model) ? "predict" : "generate";
  if (!["generate", "interactions", "predict"].includes(o.api)) throw new Error("--api is generate, interactions or predict");
  if (!/^[\w.-]+$/.test(o.model)) throw new Error("--model takes a model id such as gemini-2.5-flash-image");
  return o;
}

/** A reference image as { mime, data } (base64), or null. */
function reference(file) {
  if (!file) return null;
  if (!existsSync(file)) throw new Error(`the reference image is missing: ${file}`);
  return { mime: file.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg", data: readFileSync(file).toString("base64") };
}

/** The request for one picture: { url, body } (the key goes in a header, never here). */
export function request(api, model, prompt, ref = null) {
  if (api === "predict") {
    if (ref) throw new Error(`${model} through :predict takes no reference image; use a Gemini image model for this game`);
    return { url: `${API}/models/${model}:predict`, body: { instances: [{ prompt }], parameters: { sampleCount: 1, aspectRatio: "1:1" } } };
  }
  if (api === "interactions") {
    const input = [{ type: "text", text: prompt }, ...(ref ? [{ type: "image", mime_type: ref.mime, data: ref.data }] : [])];
    return { url: `${API}/interactions`, revision: REVISION, body: { model, input, response_format: { type: "image", aspect_ratio: "1:1" } } };
  }
  const parts = [{ text: prompt }, ...(ref ? [{ inlineData: { mimeType: ref.mime, data: ref.data } }] : [])];
  return { url: `${API}/models/${model}:generateContent`, body: { contents: [{ role: "user", parts }], generationConfig: { responseModalities: ["TEXT", "IMAGE"], imageConfig: { aspectRatio: "1:1" } } } };
}

/** The first image in any of the three APIs' answers, as { mime, data } (base64), or null. */
export function imageIn(answer) {
  const seen = new Set(), stack = [answer];
  while (stack.length) {
    const x = stack.pop();
    if (!x || typeof x !== "object" || seen.has(x)) continue;
    seen.add(x);
    const inline = x.inlineData || x.inline_data;
    if (inline && typeof inline.data === "string" && /^image\//.test(inline.mimeType || inline.mime_type || "image/")) return { mime: inline.mimeType || inline.mime_type || "image/png", data: inline.data };
    if (typeof x.bytesBase64Encoded === "string") return { mime: x.mimeType || "image/png", data: x.bytesBase64Encoded };
    if (x.type === "image" && typeof x.data === "string") return { mime: x.mime_type || x.mimeType || "image/png", data: x.data };
    for (const v of Array.isArray(x) ? [...x].reverse() : Object.values(x)) if (v && typeof v === "object") stack.push(v);
  }
  return null;
}

/** One call. key is sent in the x-goog-api-key header only. */
async function call(key, req) {
  const headers = { "content-type": "application/json", "x-goog-api-key": key, ...(req.revision ? { "Api-Revision": req.revision } : {}) };
  const r = await fetch(req.url, { method: "POST", headers, body: JSON.stringify(req.body) });
  const text = await r.text();
  let answer = null;
  try { answer = JSON.parse(text); } catch { /* reported below */ }
  const why = answer?.error?.message || text.slice(0, 300);
  if (!r.ok && /billing|free tier|quota|FAILED_PRECONDITION|RESOURCE_EXHAUSTED/i.test(`${why} ${answer?.error?.status || ""}`)) throw new Error(`HTTP ${r.status}: ${why}
Google answered that this key needs billing (Gemini's image models are not on the free tier) or is over its quota. Turn billing on for the key's project in Google AI Studio, or make the icons in the Gemini app instead (docs/plans/icons-howto.md).`);
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${why}`);
  const img = imageIn(answer);
  if (!img) throw new Error(`no image in the answer${answer?.promptFeedback?.blockReason ? ` (blocked: ${answer.promptFeedback.blockReason})` : ""}`);
  return img;
}

const HOW_TO_KEY = `GEMINI_API_KEY is not set. Set it for this PowerShell session only, then run this again:

  $k = Read-Host "Gemini API key" -AsSecureString
  $env:GEMINI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($k)); Remove-Variable k
  node tools/icons-gemini.mjs --dry-run
  node tools/icons-gemini.mjs

Get a key at https://aistudio.google.com/apikey. The key stays in this window's session and is gone when it closes; this
script sends it only to Google's API and never writes it anywhere. See docs/plans/icons-howto.md.`;

export async function main(argv = process.argv.slice(2), env = process.env, log = console.log) {
  const o = parseArgs(argv);
  if (o.help) { log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 15).map((l) => l.replace(/^\/\/ ?/, "")).join("\n")); return 0; }
  const p = readPrompts();
  const keys = o.only || Object.keys(p.games);
  for (const k of keys) promptFor(p, k); // an unknown game stops here, before any call
  const out = o.out || path.join(REVIEW_ROOT, o.date);
  if (path.resolve(out).toLowerCase().startsWith(root.toLowerCase() + path.sep)) throw new Error(`the review folder must be outside the repository: ${out}`);
  const jobs = keys.map((k) => ({ key: k, prompt: promptFor(p, k), reference: p.games[k].reference || null, same: p.games[k].same || null }));
  if (o.dry) {
    log(`Dry run: no calls. Model ${o.model} (${o.api}), ${o.variants} variant${o.variants === 1 ? "" : "s"} each, into ${out}`);
    for (const j of jobs) {
      if (j.same) { log(`\n== ${j.key}: uses ${j.same}'s picture (not asked for on its own)`); continue; }
      log(`\n== ${j.key}${j.reference ? ` (reference: ${j.reference}${existsSync(j.reference) ? "" : ", MISSING"})` : ""}\n${j.prompt}`);
    }
    return 0;
  }
  const key = env.GEMINI_API_KEY;
  if (!key) { log(HOW_TO_KEY); return 2; }
  mkdirSync(out, { recursive: true });
  const record = path.join(out, "prompts.json");
  let rec = {};
  try { rec = JSON.parse(readFileSync(record, "utf8")); } catch { rec = {}; }
  rec.model = o.model; rec.api = o.api; rec.style = p.style; rec.games ||= {};
  let made = 0, failed = 0;
  for (const j of jobs) {
    if (j.same) { rec.games[j.key] = { same: j.same }; log(`${j.key}: uses ${j.same}'s picture`); continue; }
    const ref = reference(j.reference), req = request(o.api, o.model, j.prompt, ref);
    const files = [];
    for (let n = 1; n <= o.variants; n++) {
      try {
        const img = await call(key, req), ext = /jpe?g/.test(img.mime) ? "jpg" : img.mime.includes("webp") ? "webp" : "png", file = path.join(out, `${j.key}-${n}.${ext}`);
        writeFileSync(file, Buffer.from(img.data, "base64"));
        files.push(path.basename(file)); made++;
        log(`${j.key}-${n}: ${file}`);
      } catch (e) { failed++; log(`${j.key}-${n}: failed, ${e.message}`); }
    }
    rec.games[j.key] = { prompt: j.prompt, reference: j.reference, model: o.model, files, date: o.date };
    writeFileSync(record, JSON.stringify(rec, null, 2) + "\n");
  }
  writeFileSync(record, JSON.stringify(rec, null, 2) + "\n");
  log(`\n${made} pictures made, ${failed} failed, in ${out}. Prompts: ${record}`);
  log("Pick one per game, then: node tools/icons-import.mjs --from \"" + out + "\" --pick banners=2,glass=1,...");
  return failed && !made ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((c) => { process.exitCode = c; }, (e) => { console.error(e.message); process.exitCode = 1; });
}
