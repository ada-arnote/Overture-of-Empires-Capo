// SPDX-License-Identifier: AGPL-3.0-or-later
// Bring in games from the website (the desktop app's Home, and Help, About): the other half of site/carry.js.
// The file is checked strictly before anything is kept: its kind and version, only CARRY's keys, sizes capped, text only,
// nothing shaped like an AI key, and each game or record read by the same readers its page uses (openSave for a table game,
// checkSave for Capo, readCampaign for the campaign, checkScenario for scenarios). Capo's game is checked again against its
// map by its page when it opens.
// Then: each kept game and setting goes into the app's storage where the app has none; one the app already has is replaced
// only when the player says so. Each record that is a save (campaign, ledger, scenarios) also goes into the app's saves
// folder, and so does a kept game the player chose not to put in place of the app's own, so nothing is lost.
import { CARRY, KEYISH, KIND, TABLES, V } from "./carry.js";
import { scrub } from "./scrub.js";
import { SAVE_NAMES } from "./bridge.js";
import { openSave } from "../src/core/index.js";
import { readCampaign } from "../src/core/campaign.js";
import { LEGACY } from "../src/games/banners/legacy.js";
import { checkSave } from "../src/story/saves.js";
import { checkScenario } from "../src/story/scenarios.js";
import { banners } from "../src/games/banners/rules.js";
import { fable } from "../src/games/fable/rules.js";
import { glass } from "../src/games/glass/rules.js";
import { inch } from "../src/games/inch/rules.js";
import { margins } from "../src/games/margins/rules.js";
import { stacking } from "../src/games/stacking/rules.js";
import { tile } from "../src/games/tile/rules.js";
import { garden } from "../src/games/garden/rules.js";

/** The whole file, at most (characters). */
export const MOST = 16000000;
const RULES = { banners, fable, glass, inch, margins, stacking, tile, garden };
const NAME = Object.fromEntries(TABLES);
const SEATS = ["you", "normal", "easy", "hard", "master", "gentle"]; // site/table.js WORDS, without "away": a game by link stays where it was
const FIELDS = ["items", "kind", "made", "v", "version"];
const plain = (o) => !!o && typeof o === "object" && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype;
const yes = () => true;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const no = (why) => ({ ok: false, why });

/** One game or record, read as its page reads it: { data, line } (line: what it is, in a few words), or a sentence why not. */
function readOne(key, text, c) {
  let o;
  if (c.json) { try { o = JSON.parse(text); } catch { return `${c.label} is damaged`; } }
  if (c.game === "story") {
    const s = plain(o) && checkSave(o.state, yes, yes);
    if (!s || (o.past !== undefined && !Array.isArray(o.past))) return "Capo's game could not be read";
    return { data: o, story: s, line: (names = {}) => `Capo: ${s.custom?.code === s.player ? s.custom.name : s.lands?.[s.player]?.name || names[s.player] || s.player}, turn ${s.turn}` };
  }
  if (c.game) {
    if (!plain(o) || typeof o.save !== "string" || !Array.isArray(o.kinds) || !o.kinds.length || o.kinds.length > 6 || !o.kinds.every((k) => SEATS.includes(k))) return `${c.label}'s game could not be read`;
    let m;
    try { m = openSave(o.save, [RULES[c.game]]).match; } catch (e) { return `${c.label}'s game could not be read: ${String(e?.message || "it is damaged")}`; }
    const n = m.list.length;
    return { data: o, moves: n, line: () => `${c.label}: an unfinished game${n ? `, ${plural(n, "move")} in` : ""}` };
  }
  if (key === "capo-banners-campaign") {
    let r;
    try { r = readCampaign(text, LEGACY).record; } catch (e) { return `The campaign could not be read: ${String(e?.message || "it is damaged")}`; }
    return { data: o, record: r, line: () => `Concerto of Conquest: a campaign, ${r.games.length} of ${r.length} games played` };
  }
  if (key === "capo-inch-ledger") {
    if (!Array.isArray(o) || o.length > 1000 || !o.every((g) => plain(g) && typeof g.seed === "string")) return "The Rhapsody of Realms ledger could not be read";
    return { data: o, line: () => `Rhapsody of Realms: the ledger, ${plural(o.length, "game")}` };
  }
  if (key === "capo-scenarios-1") {
    if (!Array.isArray(o) || o.length > 12 || !o.every((s) => checkScenario(s, yes, yes).ok)) return "Your opened scenarios could not be read";
    return { data: o, line: () => plural(o.length, "scenario") };
  }
  if (key === "capo-own-draft-1") {
    if (!plain(o)) return "Your own scenario could not be read";
    return { data: o, line: () => "your own scenario, half made" };
  }
  return { data: o, line: null };
}

/**
 * Reads an export: the file's text (or what JSON.parse gave). Answers { ok: true, items, words(names) } or { ok: false, why }.
 * items: [{ key, text, c, data, line, ... }] in CARRY's order. Nothing is kept by reading.
 */
export function readExport(raw) {
  const not = "That file is not an export of your games. On the website, use Export my games.";
  if (typeof raw === "string") {
    if (raw.length > MOST) return no("That file is too large to be an export of your games.");
    try { raw = JSON.parse(raw); } catch { return no(not); }
  }
  if (!plain(raw) || raw.kind !== KIND) return no(not);
  if (raw.v !== V) return no(typeof raw.v === "number" && raw.v > V ? "That export is from a newer version. Update the app, then try again." : not);
  if (Object.keys(raw).some((k) => !FIELDS.includes(k)) || !plain(raw.items)) return no("That export is damaged.");
  for (const k of ["made", "version"]) if (raw[k] !== undefined && (typeof raw[k] !== "string" || raw[k].length > 40)) return no("That export is damaged.");
  const keys = Object.keys(raw.items);
  if (!keys.length) return no("That export holds no games and no settings.");
  let total = 0;
  for (const k of keys) {
    const c = CARRY.get(k), v = raw.items[k];
    if (!c || KEYISH.test(k)) return no(`That export holds something this app does not know (${k.slice(0, 40).replace(/[^\w-]/g, "?")}), so none of it is brought in.`);
    if (typeof v !== "string" || !v) return no(`That export is damaged: ${c.label} is not text.`);
    if (v.length > c.most || (total += v.length) > MOST) return no(`That export is too large: ${c.label} is more than a game can be.`);
    if (scrub(v) !== v) return no("That export holds something shaped like an AI key, so none of it is brought in. Export again from the website.");
  }
  const items = [];
  for (const [k, c] of CARRY) {
    if (!Object.hasOwn(raw.items, k)) continue;
    const r = readOne(k, raw.items[k], c);
    if (typeof r === "string") return no(`${r[0].toUpperCase()}${r.slice(1)}, so none of the export is brought in.`);
    items.push({ key: k, text: raw.items[k], c, ...r });
  }
  return { ok: true, items, words: (names) => wordsOf(items, names) };
}

/** What an export holds, in one line: "Capo: Poland, turn 12; Concerto of Conquest: an unfinished game, 30 moves in; settings." */
export function wordsOf(items, names = {}) {
  const parts = items.filter((x) => x.line).map((x) => x.line(names)), set = items.filter((x) => x.c.what === "setting").length;
  if (set) parts.push(plural(set, "setting"));
  const t = parts.join("; ");
  return t ? `${t[0].toUpperCase()}${t.slice(1)}.` : "";
}

const has = (store, k) => { try { return store?.getItem(k) ?? null; } catch { return null; } };
/** What the app already has of each item: "none", "same" or "other". Items with "other" are asked about. */
export function compare(items, store) {
  return items.map((x) => { const v = has(store, x.key); return { ...x, now: v === null ? "none" : v === x.text ? "same" : "other" }; });
}
/** The questions to ask before replacing: one for each game or record the app has its own of, one for all the settings. */
export function asks(rows) {
  const out = rows.filter((x) => x.now === "other" && x.c.what === "keep").map((x) => ({ id: x.key, words: `Put the website's ${x.c.game ? `${x.c.label} game` : x.c.label} in place of the app's.` }));
  if (rows.some((x) => x.now === "other" && x.c.what === "setting")) out.push({ id: "settings", words: "Put the website's settings in place of the app's." });
  return out;
}

/**
 * Brings the checked items in. rows: compare()'s. replace: a Set of asks() ids the player said yes to. b: the bridge.
 * Answers { stored: [labels], saved: [names], kept: [labels the app kept its own of], failed: [labels] }.
 */
export async function bringIn(rows, store, replace, b) {
  const out = { stored: [], saved: [], kept: [], failed: [] };
  let can = [];
  try { can = (await b?.info())?.can || []; } catch { can = []; }
  const saving = can.includes("saves.write") && can.includes("saves.list"), taken = {};
  /** A save under a name the app does not have yet: the website's copy never covers one of the app's. */
  async function save(kind, name, data, label) {
    if (!saving) return;
    try {
      taken[kind] ??= new Set((await b.saves.list(kind)).map((e) => e.name));
      const base = name.slice(0, 54);
      let n = base;
      for (let i = 1; taken[kind].has(n); i++) n = `${base}-web${i > 1 ? `-${i}` : ""}`;
      await b.saves.write(kind, n, data);
      taken[kind].add(n); out.saved.push(n);
    } catch { out.failed.push(label); }
  }
  for (const x of rows) {
    const label = x.c.what === "setting" ? "setting" : x.c.label, yesNow = x.now === "none" || (x.now === "other" && replace.has(x.c.what === "setting" ? "settings" : x.key));
    if (yesNow) {
      try { store.setItem(x.key, x.text); if (x.c.what !== "setting") out.stored.push(label); else out.stored.push("setting"); } catch { out.failed.push(label); }
    } else if (x.now === "other") out.kept.push(label);
    // the records that are saves go in the app's saves folder too, and a kept game the app kept its own of goes in as a save
    if (x.now === "same") continue; // brought in before: its saves are in the app already
    if (x.c.save === "campaign") await save("campaign", SAVE_NAMES.campaign(x.record), x.data, label);
    if (x.c.save === "ledger") await save("ledger", "inch-ledger-from-the-website", x.data, label);
    if (x.c.save === "scenario") for (const s of x.data) await save("scenario", SAVE_NAMES.scenario(s), s, label);
    if (x.now === "other" && !yesNow && x.c.game === "story") await save("story", SAVE_NAMES.story(x.data.state), x.data.state, label);
    if (x.now === "other" && !yesNow && x.c.game && x.c.game !== "story") await save("table", SAVE_NAMES.table(x.c.game, x.moves), JSON.parse(x.data.save), label);
  }
  return out;
}

const list = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);
/** bringIn()'s answer in plain sentences. */
export function doneWords(r) {
  const games = r.stored.filter((x) => x !== "setting"), sets = r.stored.length - games.length, out = [];
  const what = [...games, ...(sets ? [plural(sets, "setting")] : [])];
  if (what.length) out.push(`Brought in: ${list(what)}.`);
  if (r.saved.length) out.push(`Saved in the app: ${plural(r.saved.length, "save")}.`);
  const kept = [...new Set(r.kept)].map((x) => (x === "setting" ? "the app's settings" : `the app's own ${x}`));
  if (kept.length) out.push(`Kept ${list(kept)}.`);
  if (r.failed.length) out.push(`Not brought in: ${list([...new Set(r.failed)])}. The app had no room or refused it.`);
  return out.join(" ") || "Nothing new: the app already has all of it.";
}

/**
 * The Bring in part, built into box (an element): a press opens the file picker, then the page shows what the file holds,
 * asks before replacing, and brings it in. o: { doc, store, b, names() -> country names, done() after bringing in }.
 */
export function bringPart(box, o) {
  const doc = o.doc || globalThis.document, el = (tag, text, cls) => { const e = doc.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  const button = (text, on, cls) => { const x = el("button", text, cls); x.type = "button"; x.onclick = on; return x; };
  const said = el("p"), more = el("div");
  said.setAttribute("role", "status");
  const show = (t) => { said.textContent = t; };
  const pick = () => {
    const input = el("input");
    Object.assign(input, { type: "file", accept: ".json,application/json", hidden: true });
    input.onchange = async () => {
      const f = input.files?.[0];
      input.remove();
      if (!f) return;
      if (f.size > MOST) { more.replaceChildren(); return show("That file is too large to be an export of your games."); }
      let text;
      try { text = await f.text(); } catch { return show("That file could not be read."); }
      offer(readExport(text));
    };
    doc.body.append(input);
    input.click();
  };
  async function offer(r) {
    more.replaceChildren();
    if (!r.ok) return show(r.why);
    let names = {};
    try { names = (await o.names?.()) || {}; } catch { names = {}; }
    const rows = compare(r.items, o.store), qs = asks(rows), ticks = new Map();
    show(`This file holds: ${r.words(names)}`);
    if (qs.length) {
      const fs = el("fieldset", undefined, "h-ask"), lead = el("legend", "The app has its own of these. Tick any to replace. A game you do not replace is saved in the app instead.");
      fs.append(lead);
      for (const q of qs) {
        const l = el("label"), t = el("input");
        t.type = "checkbox";
        ticks.set(q.id, t);
        l.append(t, ` ${q.words}`);
        fs.append(l);
      }
      more.append(fs);
    }
    const go = button("Bring them in", async () => {
      go.disabled = true;
      const yes = new Set([...ticks].filter(([, t]) => t.checked).map(([id]) => id));
      const done = await bringIn(rows, o.store, yes, o.b);
      more.replaceChildren();
      show(doneWords(done));
      o.done?.();
    }, "btn small");
    const not = button("Not now", () => { more.replaceChildren(); show("Nothing was brought in."); }, "btn ghost small");
    const row = el("p", undefined, "h-row");
    row.append(go, " ", not);
    more.append(row);
    go.focus();
  }
  const start = button("Bring in games from the website", pick, "btn ghost small");
  start.id = "bring-go";
  const row = el("p", undefined, "h-row");
  row.append(start);
  box.append(el("p", "Played on the website? There, choose Export my games in a game's Settings, or in Capo's Game menu. Then bring the file in here."), row, said, more);
  return { pick, offer, start };
}
