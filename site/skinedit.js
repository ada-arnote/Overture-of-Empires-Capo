// SPDX-License-Identifier: AGPL-3.0-or-later
// Make my own words: a small editor for a skin file (src/skins/skins.js, format overture-skin). Pick a game, see its terms as
// two columns (our word, shown word), change the shown word, add or remove a row, name the skin, then Save, Export or Import.
// Only words, a board style and a piece set: the rules, saves, links and replays never see a skin. A custom skin is a test
// skin, so the pages show this editor only while test skins are on. Text is always text: no markup is written.
// On the desktop a saved skin is also kept as a save of kind "skin"; syncSkins reads those back into this page's skins.
import { GAMES, PIECES, SKINS, SKIN_MAX, addCustomSkin, customSkins, gameTerms, plainWord, readSkin, removeCustomSkin, setSkin, writeSkin } from "../src/skins/skins.js";
import { STYLES } from "../src/map/style.js";

/** Each game's name, as written (a skin never changes a title). */
export const GAME_NAMES = { banners: "Concerto of Conquest", fable: "Shanty of the Shores", glass: "Pastorale of Plenty", inch: "Rhapsody of Realms", margins: "Envoy Ensemble", tile: "Masonry Melody", stacking: "Arpeggio Ascent", garden: "Floral Harmony" };
const BASE_NAMES = { ours: "Our own", traditional: "Traditional" };

function el(doc, tag, attrs = {}, ...kids) {
  const e = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v === true ? "" : String(v));
  for (const k of kids) if (k !== null && k !== undefined && k !== false) e.append(typeof k === "string" ? doc.createTextNode(k) : k);
  return e;
}
const options = (doc, select, items, value) => {
  select.replaceChildren(...items.map(([v, t]) => { const o = el(doc, "option", { value: v }, t); if (v === value) o.setAttribute("selected", ""); return o; }));
  select.value = value;
};
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "skin";
const isApp = (b) => typeof b?.saves?.list === "function";

/** Reads the app's kept skin saves into this page's custom skins. Answers how many were read; never throws. */
export async function syncSkins(b) {
  if (!isApp(b)) return 0;
  let n = 0;
  try {
    for (const s of (await b.saves.list("skin")) || []) {
      const d = await b.saves.read(s.id);
      if (d && !d.error && addCustomSkin(d).ok) n++;
    }
  } catch { /* the app keeps none, or refused: the local ones stay */ }
  return n;
}

/** A fresh draft: a record with the rows shown for each game (our word to shown word), from the base's words. */
function draftOf(rec) {
  rec ||= {};
  const base = SKINS[rec.base] ? rec.base : "ours", d = { name: rec.name || "My words", base, style: rec.style ?? null, pieces: rec.pieces || "style", rows: {} };
  for (const g of GAMES) {
    const over = rec.words?.[g] || {}, seen = new Set(), rows = [];
    for (const k of [...gameTerms(g), ...Object.keys(over)]) if (!seen.has(k)) { seen.add(k); rows.push([k, over[k] ?? baseWord(base, g, k)]); }
    d.rows[g] = rows;
  }
  return d;
}
const baseWord = (base, g, k) => SKINS[base]?.words[g]?.[k] ?? k;
/** The draft as a skin record: only the rows whose shown word differs from the base's. */
export function recordOf(d) {
  const words = {};
  for (const g of GAMES) {
    const out = {};
    for (const [k, v] of d.rows[g] || []) {
      const ours = plainWord(k).toLowerCase(), shown = plainWord(v);
      if (ours && shown && shown !== baseWord(d.base, g, ours)) out[ours] = shown;
    }
    if (Object.keys(out).length) words[g] = out;
  }
  return { format: "overture-skin", version: 1, name: plainWord(d.name) || "My words", base: d.base, style: d.style, pieces: d.pieces, words };
}

/**
 * The editor, as one element. opts: { bridge (the page's bridge: saves.write, and saves.list in the app), btn (a class for its
 * buttons), onSaved(skin) (after Save or Import; the page redraws its Words and look) }.
 */
export function skinEditor(doc, opts = {}) {
  const b = opts.bridge, app = isApp(b), btn = opts.btn || "", onSaved = opts.onSaved || (() => {});
  let d = draftOf(), game = GAMES[0], added = 0;
  const id = (k) => `sk-${k}`;
  const box = el(doc, "section", { class: "sk-edit", "aria-labelledby": id("head") });
  const status = el(doc, "p", { class: "sk-status", role: "status", "aria-live": "polite" });
  const say = (w) => { status.textContent = w; };
  const button = (words, attrs = {}) => el(doc, "button", { type: "button", class: btn, ...attrs }, words);

  const which = el(doc, "select", { id: id("which") });
  const name = el(doc, "input", { type: "text", id: id("name"), maxlength: 40, autocomplete: "off", spellcheck: "false" });
  const base = el(doc, "select", { id: id("base") }), style = el(doc, "select", { id: id("style") }), pieces = el(doc, "select", { id: id("pieces") }), pick = el(doc, "select", { id: id("game") });
  const body = el(doc, "tbody", {}), caption = el(doc, "caption", {});
  const table = el(doc, "table", { class: "sk-words" }, caption, el(doc, "thead", {}, el(doc, "tr", {}, el(doc, "th", { scope: "col" }, "Our word"), el(doc, "th", { scope: "col" }, "Shown word"), el(doc, "th", { scope: "col" }, "Remove"))), body);
  const addBtn = button("Add a word"), saveBtn = button("Save"), exportBtn = button("Export"), dropBtn = button("Remove this skin");
  const file = el(doc, "input", { type: "file", id: id("file"), accept: ".json,application/json" });
  const out = el(doc, "textarea", { class: "sk-out", readonly: true, rows: 6, "aria-label": "Skin file text" });
  out.hidden = true;
  const field = (label, key, input) => el(doc, "p", { class: "sk-field" }, el(doc, "label", { for: id(key) }, label), " ", input);
  box.append(
    el(doc, "h3", { id: id("head") }, "Make my own words"),
    el(doc, "p", { class: "sk-note" }, "For testing. Your words are shown in place of ours; the rules, saves, links and replays stay the same. Plain words only, at most 40 letters each."),
    field("Skin", "which", which), field("Name", "name", name), field("Start from", "base", base), field("Board style", "style", style), field("Pieces", "pieces", pieces), field("Game", "game", pick),
    table, el(doc, "p", {}, addBtn),
    el(doc, "p", { class: "sk-files" }, saveBtn, " ", exportBtn, " ", el(doc, "label", { for: id("file"), class: "sk-file" }, "Import a skin file ", file), " ", dropBtn),
    out, status);

  options(doc, base, Object.entries(BASE_NAMES), d.base);
  options(doc, pieces, Object.entries(PIECES), d.pieces);
  options(doc, pick, GAMES.map((g) => [g, GAME_NAMES[g] || g]), game);
  const drawWhich = (value = "") => options(doc, which, [["", "A new skin"], ...customSkins().map((s) => [s.id, s.name])], value);
  const drawStyle = () => options(doc, style, [["", `As ${BASE_NAMES[d.base]} has it`], ...Object.entries(STYLES).map(([k, s]) => [k, s.name])], d.style || "");

  function drawRows() {
    caption.textContent = `Words for ${GAME_NAMES[game] || game}`;
    const rows = d.rows[game];
    body.replaceChildren(...rows.map((row, i) => {
      const shown = el(doc, "input", { type: "text", maxlength: 40, autocomplete: "off", spellcheck: "false", id: id(`w-${i}`) });
      shown.value = row[1];
      shown.addEventListener("input", () => { row[1] = shown.value; });
      let ours;
      if (row.fresh) {
        const o = el(doc, "input", { type: "text", maxlength: 40, autocomplete: "off", spellcheck: "false", id: id(`o-${i}`), "aria-label": `Our word, row ${i + 1}` });
        o.value = row[0];
        o.addEventListener("input", () => { row[0] = o.value; shown.setAttribute("aria-label", `Shown word for ${o.value || `row ${i + 1}`}`); });
        ours = el(doc, "td", {}, o);
      } else ours = el(doc, "th", { scope: "row" }, row[0]);
      shown.setAttribute("aria-label", `Shown word for ${row[0] || `row ${i + 1}`}`);
      const rm = button("Remove", { "aria-label": `Remove ${row[0] || `row ${i + 1}`}` });
      rm.addEventListener("click", () => {
        rows.splice(i, 1);
        drawRows();
        say(`Removed ${row[0] || "the row"}.${baseWord(d.base, game, row[0]) !== row[0] ? ` It shows as ${BASE_NAMES[d.base]} says.` : ""}`);
        const next = body.kids?.[i] || body.children?.[i];
        (next?.querySelector?.("input") || addBtn).focus?.();
      });
      return el(doc, "tr", {}, ours, el(doc, "td", {}, shown), el(doc, "td", {}, rm));
    }));
  }
  function drawAll() {
    name.value = d.name;
    base.value = d.base; pieces.value = d.pieces;
    drawStyle();
    drawRows();
  }
  function load(rec, words) {
    d = draftOf(rec);
    drawAll();
    if (words) say(words);
  }

  which.addEventListener("change", () => { const s = SKINS[which.value]; load(s?.record, s ? `Editing ${s.name}.` : "A new skin."); });
  name.addEventListener("input", () => { d.name = name.value; });
  base.addEventListener("change", () => {
    const rec = recordOf(d);
    load({ ...rec, base: base.value }, `Starts from ${BASE_NAMES[base.value]}. Words you changed stay.`);
  });
  style.addEventListener("change", () => { d.style = style.value || null; });
  pieces.addEventListener("change", () => { d.pieces = pieces.value; });
  pick.addEventListener("change", () => { game = pick.value; drawRows(); say(`${GAME_NAMES[game]}: ${d.rows[game].length} words.`); });
  addBtn.addEventListener("click", () => {
    const row = ["", ""];
    row.fresh = ++added;
    d.rows[game].push(row);
    drawRows();
    say("A new row at the end. Write our word, then the word to show.");
    const n = d.rows[game].length - 1;
    const tr = (body.kids || body.children)?.[n];
    tr?.querySelector?.("input")?.focus?.();
  });

  async function keepInApp(rec) {
    if (!app) return false;
    try { return !!(await b.saves.write("skin", `overture-skin-${slug(rec.name)}`, JSON.parse(writeSkin(rec)))); } catch { return false; }
  }
  saveBtn.addEventListener("click", async () => {
    const got = addCustomSkin(recordOf(d));
    if (!got.ok) { say(`Not saved. ${got.why}`); return; }
    setSkin(got.skin.id);
    drawWhich(got.skin.id);
    const inApp = await keepInApp(got.skin.record);
    say(`Saved ${got.skin.name}, and chosen: every game now uses these words.${app && !inApp ? " The app could not keep a copy with your saves; it is kept here." : ""}`);
    onSaved(got.skin);
  });
  exportBtn.addEventListener("click", async () => {
    const rec = recordOf(d), text = writeSkin(rec);
    out.hidden = true;
    if (app) {
      try { if (await b.saves.write("skin", `overture-skin-${slug(rec.name)}`, JSON.parse(text))) { say("The skin file is saved with your saves, in the skin folder."); return; } } catch { /* shown below */ }
      out.value = text; out.hidden = false;
      say("The app could not save the skin file. Its text is below: copy it into a file ending in .json.");
      return;
    }
    out.value = text; out.hidden = false;
    out.focus?.(); out.select?.();
    say("The skin file's text is below. Copy it into a file ending in .json.");
  });
  file.addEventListener("change", async () => {
    const f = file.files?.[0];
    if (!f) return;
    if (f.size > SKIN_MAX) { say("That file is too large to be a skin. A skin is at most 32 KB."); file.value = ""; return; }
    let text = "";
    try { text = await f.text(); } catch { say("That file could not be read."); return; }
    file.value = "";
    const n = readSkin(text);
    if (!n.ok) { say(`Not imported. ${n.why}`); return; }
    const got = addCustomSkin(n.skin);
    if (!got.ok) { say(`Not imported. ${got.why}`); return; }
    await keepInApp(got.skin.record);
    drawWhich(got.skin.id);
    load(got.skin.record, `Imported ${got.skin.name}.${n.dropped ? ` ${n.dropped === 1 ? "1 word was" : `${n.dropped} words were`} left out: plain words only.` : ""}`);
    onSaved(got.skin);
  });
  dropBtn.addEventListener("click", async () => {
    const s = SKINS[which.value];
    if (!s?.custom) { load(null, "A new skin. Nothing was removed."); return; }
    removeCustomSkin(s.id);
    // the app's copy goes to the bin with the other removed saves, so it is not read back next time
    if (app) try { for (const f of (await b.saves.list("skin")) || []) if (f.name === `overture-skin-${slug(s.name)}`) await b.saves.remove?.(f.id); } catch { /* it stays in the folder */ }
    drawWhich("");
    load(null, `Removed ${s.name}.`);
    onSaved(null);
  });

  drawWhich("");
  drawAll();
  return box;
}
