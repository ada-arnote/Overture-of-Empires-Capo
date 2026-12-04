// SPDX-License-Identifier: AGPL-3.0-or-later
// The desktop app's home (site/home.html): Continue (the games in progress and the newest saves in the app), the games,
// the importer, and the app itself.
// It uses only the bridge calls that info().can names. On the website it is never linked; there the page keeps its
// plain note that it is the app's home, with a link to the front page.
// Saves: each row under Continue links to its game with the save's id in the hash, "#open=<kind>/<file>.json". The page
// checks the id and opens it the way its own list of saves does (site/savelist.js openHanded). Only the id goes in the
// address, never the save itself.
// Games in progress: each page keeps its game in this browser's storage, under the same origin as this page. The story game
// keeps one under STORY_KEY and opens it on its own; each table game keeps one under capo-<key>-2 (site/table.js), and its
// row links with "#continue", which resumes it as the page's own Continue does (site/savelist.js continueHanded).
// Home only reads them: it never writes or removes one.
import { makeBridge } from "./bridge.js";
import { VERSION } from "./config.js";
import { guard } from "./guard.js";
import { CONTINUE, SAVE_ID, whenWords } from "./savelist.js";
import { bringPart } from "./carryin.js";
import { startLook } from "./looks.js";

const PLAY = "../play/";

/** The listed games, in the front page's order, with its pictures. */
export const GAMES = [
  { key: "banners", name: "Brass and Banners", kind: "World conquest, with dice", says: "Take and hold the world map. Against bots or friends.", shot: ["banners.webp", 1692, 741], alt: "The world board of Brass and Banners in four players' colours." },
  { key: "fable", name: "The Island Fable", kind: "Hex island war", says: "Villages, purses and upkeep on a hex island.", shot: ["fable.webp", 720, 450], alt: "The Island Fable: a hex island in six colours, with villages and knights." },
  { key: "glass", name: "Grain and Glass", kind: "Settle and trade", says: "Roll for goods, build and trade. First to the points wins.", shot: ["glass.webp", 720, 450], alt: "Grain and Glass: hexes of grain, clay, glass and salt, with roads and houses." },
  { key: "inch", name: "An Inch of Ink", kind: "Real time", says: "Grab land in real time, among up to fifty nations.", shot: ["inch.webp", 720, 450], alt: "An Inch of Ink: Europe and Africa in small hexes, nations in bright inks." },
  { key: "game", name: "Capo, the story game", kind: "Story game", says: "Lead a country. An AI you bring tells the story, or play by the rules alone.", shot: ["capo.webp", 960, 600], alt: "Capo's relief map of Europe, with armies and fleets as counters." },
];

/** The early games: playable, not finished. Their names are the ones their own pages use. */
export const EARLY = [
  { key: "margins", name: "Margins of Trust", says: "Make promises, then everyone writes orders at once." },
  { key: "stacking", name: "The stacking game", says: "Stack stones. Only the top stone acts." },
  { key: "tile", name: "Hedge and Highway", says: "Lay tiles to grow lanes, towns and meadows." },
  { key: "garden", name: "The Garden", says: "Link plants around a pond. Close a ring to win." },
];

export const pageOf = (key) => `${PLAY}${key}.html`;
/** The save kinds Home lists under Continue: every kind the app keeps (desktop/saves.js KINDS) but themes, which are a
 *  launcher look exported from Settings (site/settings.js), and reports, the files a tester hands over (site/kit.js). */
export const KINDS = ["table", "story", "campaign", "ledger", "scenario"];
export const NEWEST = 6;
/** Where the story game keeps its game in progress (site/game.js KEEP), and where a table game keeps its own (site/table.js KEY). */
export const STORY_KEY = "capo-game-1";
export const tableKey = (key) => `capo-${key}-2`;
const TABLE_GAMES = [...GAMES, ...EARLY].filter((g) => g.key !== "game");

/** A small element tree: [tag, attributes, ...children], children being trees or text. */
const h = (tag, attrs, ...kids) => [tag, attrs || {}, ...kids.filter((k) => k !== null && k !== undefined && k !== false)];

// data-cell and data-wrap: the parts a row is made of when the launcher's ledger shows a list as a table (site/launcher.js).

/** One listed game's card: its picture, name, kind, a line, where a game in progress stands, and Play. */
export function card(g, now = null) {
  const [file, w, hh] = g.shot;
  return h("li", { class: `h-card g-${g.key}` }, h("article", { class: "h-game", "data-wrap": "" },
    h("div", { class: "h-pic" }, h("img", { src: `shots/${file}`, width: String(w), height: String(hh), alt: g.alt, decoding: "async" })), // not lazy: five pictures, drawn with the card (P2)
    h("div", { class: "h-body", "data-wrap": "" },
      h("h3", { "data-cell": "name" }, g.name),
      h("p", { class: "kind", "data-cell": "kind" }, g.kind),
      h("p", { "data-cell": "about" }, g.says),
      h("p", { class: "h-state", "data-cell": "state" }, now?.line ? `In progress: ${now.line}` : ""),
      h("div", { class: "h-go", "data-cell": "open" }, h("a", { class: "btn", href: pageOf(g.key) }, "Play", h("span", { class: "vh" }, ` ${g.name}`))))));
}

/** A game's picture by its page key, as the library shows it, or null for a game with none (the early games). */
export function shotOf(key) {
  const g = GAMES.find((x) => x.key === key);
  return g ? { src: `shots/${g.shot[0]}`, width: String(g.shot[1]), height: String(g.shot[2]), alt: g.alt } : null;
}
/** A small picture for a row under Continue: the game's own, or nothing. Its words are the row's, so it is not read. */
const thumb = (key) => { const p = shotOf(key); return p ? h("div", { class: "h-pic h-thumb" }, h("img", { src: p.src, width: p.width, height: p.height, alt: "", decoding: "async" })) : null; };

/** One early game: a smaller row, marked early. */
export function early(g) {
  return h("li", { class: "h-early" },
    h("div", { "data-cell": "name" }, h("a", { href: pageOf(g.key) }, g.name, h("span", { class: "h-tag" }, " (early)"))),
    h("p", { "data-cell": "about" }, g.says));
}

// What each save is and where it opens.
const TABLE = Object.fromEntries([...GAMES, ...EARLY].filter((g) => g.key !== "game").map((g) => [g.key, g.name]));

/** Where one save of the app's list opens: { kind, id, name, when, game, page }, or null for one no page takes.
 *  page holds the hash that hands the save to that page. */
export function where(e) {
  const kind = typeof e?.id === "string" ? e.id.split("/")[0] : "", name = typeof e?.name === "string" ? e.name : "";
  const at = (game, key) => (SAVE_ID.test(e.id) ? { kind, id: e.id, name, when: Number(e.when) || 0, game, key, page: `${pageOf(key)}#open=${e.id}` } : null);
  if (kind === "table") {
    const m = /^([a-z]+)-\d+$/.exec(name);
    return m && TABLE[m[1]] ? at(TABLE[m[1]], m[1]) : null;
  }
  if (kind === "story") return at("Capo, the story game", "game");
  if (kind === "scenario") return at("Capo, a scenario", "game");
  if (kind === "campaign") return at("Brass and Banners, a campaign", "banners");
  if (kind === "ledger") return at("An Inch of Ink, your record", "inch");
  return null;
}

/** The newest saves over all kinds, newest first, at most n; saves no page takes are left out. */
export function newest(lists, n = NEWEST) {
  return lists.flat().map(where).filter(Boolean).sort((a, b) => b.when - a.when || a.name.localeCompare(b.name)).slice(0, n);
}

const reading = (store, k) => { try { return JSON.parse(store?.getItem(k) || "null"); } catch { return null; } };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** The date as the story game writes it: 4 March 1937. */
export const dateWords = (iso) => { const d = new Date(`${iso}T00:00:00Z`); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); };

/**
 * The games in progress kept in this browser, the story game first, then the table games in Home's order.
 * Each is { key, game, line, page, who }: who is the story game's country code, for its name (see named()), else null.
 * Only what reads as a game is listed; a kept game a page would not offer is left out.
 */
export function going(store) {
  const out = [], story = reading(store, STORY_KEY)?.state;
  if (story && typeof story === "object" && Number.isInteger(story.turn) && typeof story.player === "string" && story.player) {
    // the country's own name: a custom country's, then one an alternate history or a scenario renamed, then the save's own
    const own = story.custom?.code === story.player ? story.custom.name : story.alt?.lands?.[story.player]?.name || story.lands?.[story.player]?.name;
    out.push({ key: "game", game: "Capo, the story game", who: story.player, name: typeof own === "string" && own ? own : "", turn: story.turn, date: typeof story.date === "string" ? story.date : "", made: !!story.world, page: pageOf("game") });
  }
  for (const g of TABLE_GAMES) {
    const k = reading(store, tableKey(g.key));
    if (!k || typeof k.save !== "string" || !Array.isArray(k.kinds) || !k.kinds.length || k.kinds.includes("away")) continue;
    let f;
    try { f = JSON.parse(k.save); } catch { continue; }
    if (!f || f.game === undefined || !Array.isArray(f.moves)) continue;
    const n = f.moves.length;
    out.push({ key: g.key, game: g.name, who: null, line: n ? `${plural(n, "move")} in.` : "Just begun.", page: `${pageOf(g.key)}${CONTINUE}` });
  }
  return out;
}

/** The story game's line, once its country has a name: "Poland, turn 12, 4 March 1937." */
export function storyLine(s, countries = {}) {
  const who = s.name || (Object.hasOwn(countries, s.who) && typeof countries[s.who] === "string" ? countries[s.who] : s.who);
  return `${who}, turn ${s.turn}${s.date && dateWords(s.date) ? `, ${dateWords(s.date)}` : ""}.`;
}

/** One game in progress under Continue. The story game opens it on its own; a table game's link (#continue) resumes it. */
export function goingRow(g) {
  return h("li", { class: "h-save h-going" }, thumb(g.key),
    h("h3", { "data-cell": "name" }, g.game),
    h("p", { "data-cell": "state" }, g.line),
    h("div", { "data-cell": "open" }, h("a", { class: "btn small", href: g.page }, "Continue", h("span", { class: "vh" }, `: ${g.game}`))));
}

/** A saved scenario's name in words: "capo-scenario-the-amber-coast" is "The amber coast". */
export const scenarioName = (name) => { const w = String(name).replace(/^capo-scenario-/, "").replace(/-+/g, " ").trim(); return w ? w[0].toUpperCase() + w.slice(1) : String(name); };

/** One row under Continue. A saved scenario is a start, not a game in progress: it says Start (cold review M4). */
export function saveRow(s, when = whenWords) {
  const start = s.kind === "scenario", name = start ? scenarioName(s.name) : s.name, verb = start ? "Start" : "Continue";
  return h("li", { class: "h-save" }, thumb(s.key),
    h("h3", { "data-cell": "name" }, s.game),
    h("p", { "data-cell": "state" }, `${name}. Saved ${when(s.when)}.`),
    h("div", { "data-cell": "open" }, h("a", { class: "btn ghost small", href: s.page }, verb, h("span", { class: "vh" }, `: ${s.game}, ${name}`))));
}

/**
 * Home's hero: the game to go back to, or a featured one. The game in progress first, then the newest save, else Capo.
 * Answers { head, tree }: head is the words over it (Last played, Last saved, Featured), tree its card.
 */
export function hero(now = [], saves = [], when = whenWords) {
  const g = now[0], s = !g && saves[0], key = g ? g.key : s ? s.key : "game", pic = shotOf(key), listed = GAMES.find((x) => x.key === key);
  const start = s && s.kind === "scenario";
  const name = g ? g.game : s ? s.game : listed.name;
  const line = g ? g.line : s ? `${start ? scenarioName(s.name) : s.name}. Saved ${when(s.when)}.` : listed.says;
  const verb = g || (s && !start) ? "Continue" : start ? "Start" : "Play", href = g ? g.page : s ? s.page : pageOf("game");
  const head = g ? "Last played" : s ? "Last saved" : "Featured";
  return { head, tree: h("article", { class: `l-hero-card g-${key}` },
    pic ? h("div", { class: "h-pic l-hero-pic" }, h("img", { src: pic.src, width: pic.width, height: pic.height, alt: "", decoding: "async", fetchpriority: "high" })) : null,
    h("div", { class: "l-hero-body" },
      h("h3", {}, name),
      listed ? h("p", { class: "kind" }, listed.kind) : null,
      h("p", { class: "l-hero-line" }, line),
      h("a", { class: "btn l-hero-go", href }, verb, h("span", { class: "vh" }, `: ${name}`)))) };
}

/**
 * What the page shows, from the bridge. Each call is made only when can names it.
 * Answers { app: false } on the website, or { app: true, version, can, saves (null when not listable or it failed), update }.
 */
export async function gather(b, store = null, countries = null) {
  let info;
  try { info = await b.info(); } catch { info = null; }
  if (!info || info.kind !== "desktop") return { app: false };
  const can = Array.isArray(info.can) ? info.can : [], has = (c) => can.includes(c);
  let saves = null, update = null;
  if (has("saves.list") && b.saves?.list) {
    try { saves = newest(await Promise.all(KINDS.map((k) => b.saves.list(k).catch(() => [])))); } catch { saves = null; }
  }
  if (has("update.status") && b.update?.status) {
    try { update = updateWords(await b.update.status()); } catch { update = null; }
  }
  const now = going(store);
  const story = now.find((g) => g.key === "game");
  if (story) {
    let names = {};
    if (!story.name && !story.made && countries) { try { names = (await countries()) || {}; } catch { names = {}; } }
    story.line = storyLine(story, names);
  }
  return { app: true, version: String(info.version || ""), can, saves, update, going: now };
}

/** The update check's words for Home: only news a player can act on. "Off", "not checked yet" and failures stay in About. */
export function updateWords(st) {
  if (!st || typeof st !== "object") return null;
  if (st.available && typeof st.version === "string") return `Version ${st.version} is ready. Install it from Help, About.`;
  return typeof st.why === "string" && /^Version \S+ is installed\./.test(st.why) ? st.why : null;
}

/** Builds a tree into real elements. Text is always text: nothing is read as markup. */
export function build(doc, t) {
  if (typeof t === "string") return doc.createTextNode(t);
  const [tag, attrs, ...kids] = t, e = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  for (const k of kids) e.append(build(doc, k));
  return e;
}

/** Fills the page. d is gather()'s answer. Continue always leads (the launcher's order is fixed, ruling 164); when there is
 *  nothing to go back to, it says so in one line. */
export function show(doc, d) {
  const $ = (id) => doc.getElementById(id), fill = (id, trees) => $(id).replaceChildren(...trees.map((t) => build(doc, t)));
  if (!d.app) return; // the website: the note in the page stays, and nothing else shows
  $("web").hidden = true;
  $("app").hidden = false;
  const now = d.going || [], saves = d.saves || [];
  fill("games", GAMES.map((g) => card(g, now.find((x) => x.key === g.key))));
  fill("early", EARLY.map(early));
  fill("shelf-games", [...GAMES, ...EARLY].map((g) => h("li", {}, h("a", { href: pageOf(g.key) }, g.name))));
  fill("going", now.map(goingRow));
  fill("saves", saves.map((s) => saveRow(s)));
  if ($("hero")) { // Home's hero: what to go back to, or a featured game (cold review P1)
    const x = hero(now, saves);
    $("home-h").textContent = x.head;
    fill("hero", [x.tree]);
    $("hero").hidden = false;
    $("news").hidden = true;
  }
  $("to-continue")?.toggleAttribute?.("data-none", !now.length && !saves.length); // Trunk of Tiles: a quiet tile when there is nothing to go back to
  $("going").hidden = !now.length;
  $("saves").hidden = !saves.length;
  $("saves-h").hidden = !saves.length || !now.length; // a heading only to tell the two lists apart
  const none = !now.length && !saves.length;
  $("saves-say").textContent = none
    ? (d.saves === null && d.can.includes("saves.list") ? "No game in progress. The app's saves could not be listed." : "No game in progress or saved yet.")
    : d.saves === null && d.can.includes("saves.list") ? "The app's saves could not be listed." : "";
  $("saves-say").hidden = !$("saves-say").textContent;
  $("version").textContent = `This is version ${VERSION} of Overture of Empires.`;
  $("update").textContent = d.update || "";
  $("update").hidden = !d.update;
  const sub = $("to-continue-sub"); // the Continue tile's second line, in Trunk of Tiles
  if (sub) sub.textContent = now[0]?.game || saves[0]?.game || "Nothing in progress";
}

if (globalThis.document?.getElementById("app")) {
  startLook(); // looks hook: the kept look, painted first; nothing on the website (site/looks.js)
  guard();
  let store = null;
  try { store = globalThis.localStorage; } catch { /* storage is off: nothing in progress can be read */ }
  // the story game's country by name, from the map it is played on; only fetched when a story game is in progress
  const countries = () => fetch("../maps/world.json").then((r) => (r.ok ? r.json() : null)).then((w) => w?.countries || {});
  const b = makeBridge(), $ = (id) => document.getElementById(id);
  let shell = null;
  const fill = () => gather(b, store, countries).then((d) => { show(document, d); if (shell) shell.dress(); return d; });
  // carry hook: Bring in games from the website, under Continue (site/carryin.js); Help, About links here with #bring
  const part = bringPart($("bring"), { store, b, names: countries, done: fill });
  fill().then(async (d) => {
    if (d.app) shell = await launch(d);
    else import("./kit.js").then((k) => k.mountKit(document, $("web-kit"), { b, can: [], store })).catch(() => {}); // tester's kit hook: the website's copy
    if (location.hash === "#bring") { $("bring").scrollIntoView(); part.start.focus(); }
  });
  /** The app: the launcher's places and layout (site/launcher.js). The look comes first, so the page is drawn once in it. */
  async function launch(d) {
    const [{ createShell, placeOf }, places] = await Promise.all([import("./launcher.js"), import("./places.js")]);
    // looks hook: site/looks.js keeps the look and the layout through the bridge (ruling 164.5); without it, this app's storage
    const looks = await import("./looks.js").catch(() => null);
    let look = null;
    try { look = looks?.loadLook ? await looks.loadLook() : null; if (look) looks.applyLook?.(look); } catch { look = null; }
    let kept = null;
    try { kept = store?.getItem("capo-launcher-layout"); } catch { kept = null; }
    let desk = false;
    const s = createShell(document, { store, hist: history, onPlace: (p) => { if (p === "ai" && !desk) { desk = true; places.mountDesk(document, $("desk")); } } });
    s.setLayout((looks?.canKeep?.() && look?.layout) || kept || "split"); // a look kept through the bridge wins; else this app's storage
    places.mountPacks(document, b, d.can, VERSION);
    places.mountSettings(document, $("look"), { layout: () => s.layout, setLayout: s.setLayout });
    // tester's kit hook: the play record, Tell us what happened and the guide, in For testers (site/kit.js); Help opens #feedback or #testers
    const kit = await import("./kit.js").catch(() => null), part = () => kit?.kitTarget(location.hash);
    try { await kit?.mountKit(document, $("kit"), { b, can: d.can, store }); } catch { /* the place keeps its words */ }
    const at = location.hash === "#bring" ? "continue" : part() ? "testers" : placeOf(location.hash) || "home", to = part();
    s.go(at, { focus: null });
    if (to && $(to)) $(to).focus(); else s.arrive();
    addEventListener("hashchange", () => { const t = part(); if (t && $(t)) { s.go("testers", { focus: null }); $(t).focus(); } });
    return s;
  }
}
