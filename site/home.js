// SPDX-License-Identifier: AGPL-3.0-or-later
// The desktop app's home (site/home.html): the games, the newest saves in the app, the importer, and the app itself.
// It uses only the bridge calls that info().can names. On the website it is never linked; there the page keeps its
// plain note that it is the app's home, with a link to the front page.
// Saves: no game page opens a save it is handed. Each opens saves from its own list in the app (site/savelist.js), so
// Continue links to the game and says where that list is.
import { makeBridge } from "./bridge.js";
import { VERSION } from "./config.js";
import { guard } from "./guard.js";
import { whenWords } from "./savelist.js";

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
/** The save kinds the app keeps (desktop/saves.js KINDS). */
export const KINDS = ["table", "story", "campaign", "ledger", "scenario"];
export const NEWEST = 6;

/** A small element tree: [tag, attributes, ...children], children being trees or text. */
const h = (tag, attrs, ...kids) => [tag, attrs || {}, ...kids.filter((k) => k !== null && k !== undefined && k !== false)];

/** One listed game's card: its picture, name, kind, a line, and Play. */
export function card(g) {
  const [file, w, hh] = g.shot;
  return h("li", { class: `h-card g-${g.key}` }, h("article", { class: "h-game" },
    h("div", { class: "h-pic" }, h("img", { src: `shots/${file}`, width: String(w), height: String(hh), alt: g.alt, loading: "lazy", decoding: "async" })),
    h("div", { class: "h-body" },
      h("h3", {}, g.name),
      h("p", { class: "kind" }, g.kind),
      h("p", {}, g.says),
      h("a", { class: "btn", href: pageOf(g.key) }, "Play", h("span", { class: "vh" }, ` ${g.name}`)))));
}

/** One early game: a smaller row, marked early. */
export function early(g) {
  return h("li", { class: "h-early" },
    h("a", { href: pageOf(g.key) }, g.name, h("span", { class: "h-tag" }, " (early)")),
    h("p", {}, g.says));
}

// What each save is and where it opens. The words name the button on that game's page.
const TABLE = Object.fromEntries([...GAMES, ...EARLY].filter((g) => g.key !== "game").map((g) => [g.key, g.name]));
const HOW = {
  table: "There, choose Open a saved game.",
  story: "There, open the Game menu, then choose Open a file.",
  scenario: "There, on the first screen, choose Open a scenario file.",
  campaign: "There, choose Campaign (early), then Open a campaign file.",
  ledger: "There, open Your record in the menu, then choose Import.",
};

/** Where one save of the app's list opens: { kind, id, name, when, game, page, how }, or null for one no page takes. */
export function where(e) {
  const kind = typeof e?.id === "string" ? e.id.split("/")[0] : "", name = typeof e?.name === "string" ? e.name : "";
  const at = (game, key) => ({ kind, id: e.id, name, when: Number(e.when) || 0, game, page: pageOf(key), how: HOW[kind] });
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

/** One row under Continue. */
export function saveRow(s, when = whenWords) {
  return h("li", { class: "h-save" },
    h("h3", {}, s.game),
    h("p", {}, `${s.name}. Saved ${when(s.when)}.`),
    h("p", { class: "h-how" }, s.how),
    h("a", { class: "btn ghost small", href: s.page }, "Go to the game", h("span", { class: "vh" }, `: ${s.game}, ${s.name}`)));
}

/**
 * What the page shows, from the bridge and the shell's own update call. Each call is made only when can names it.
 * Answers { app: false } on the website, or { app: true, version, can, saves (null when not listable or it failed), update }.
 */
export async function gather(b, up) {
  let info;
  try { info = await b.info(); } catch { info = null; }
  if (!info || info.kind !== "desktop") return { app: false };
  const can = Array.isArray(info.can) ? info.can : [], has = (c) => can.includes(c);
  let saves = null, update = null;
  if (has("saves.list") && b.saves?.list) {
    try { saves = newest(await Promise.all(KINDS.map((k) => b.saves.list(k).catch(() => [])))); } catch { saves = null; }
  }
  if (has("update.status") && up?.status) {
    try { update = (await up.status())?.why || null; } catch { update = "The update check did not answer."; }
  }
  return { app: true, version: String(info.version || ""), can, saves, update };
}

/** Builds a tree into real elements. Text is always text: nothing is read as markup. */
export function build(doc, t) {
  if (typeof t === "string") return doc.createTextNode(t);
  const [tag, attrs, ...kids] = t, e = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  for (const k of kids) e.append(build(doc, k));
  return e;
}

/** Fills the page. d is gather()'s answer. */
export function show(doc, d) {
  const $ = (id) => doc.getElementById(id), fill = (id, trees) => $(id).replaceChildren(...trees.map((t) => build(doc, t)));
  if (!d.app) return; // the website: the note in the page stays, and nothing else shows
  $("web").hidden = true;
  $("app").hidden = false;
  fill("games", GAMES.map(card));
  fill("early", EARLY.map(early));
  if (d.saves === null) { $("saves-say").textContent = d.can.includes("saves.list") ? "The app's saves could not be listed." : "This version of the app cannot list saves."; }
  else if (!d.saves.length) $("saves-say").textContent = "No saves in the app yet. A game you save shows here.";
  else { $("saves-say").textContent = "Your newest saves, newest first. Each game opens its saves from its own list."; fill("saves", d.saves.map((s) => saveRow(s))); }
  $("version").textContent = `Version ${VERSION}.${d.version ? ` Desktop app ${d.version}.` : ""}`;
  $("update").textContent = d.update || (d.can.includes("update.status") ? "No word from the update check yet." : "This version of the app does not check for updates.");
}

if (globalThis.document?.getElementById("app")) {
  guard();
  // the shell's update call is read from the shell itself: the pages' bridge (site/bridge.js) does not pass it on
  gather(makeBridge(), globalThis.bridge?.update).then((d) => show(document, d));
}
