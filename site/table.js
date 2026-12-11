// SPDX-License-Identifier: AGPL-3.0-or-later
// What every table game's screen shares: title, seats, score bar, words, taking back, saving, bots' turns and the end.
// A game gives its rules, its board and its own move panel.
import { Refusal, chance, compareGames, createMatch, packGame, seedState, unpackGame } from "../src/core/index.js";
import { shelve } from "../src/core/match.js";
import { OLDER } from "../src/core/line.js";
// restore hook: go back to a round against bots, and the branches kept; its openSave wraps the core one (shelf versions
// included) and also reads the branches a save kept (site/restore.js)
import { MOST as BRANCHES, adopt, costOf, goBack, branchName, offered, openSave, packTree, pin as pinBranch, rename as renameBranch, restoreView, saveWith, switchTo } from "./restore.js";
import { EMBLEMS, emblem, hushBoards } from "../src/map/board.js";
import { SEATS, SEATS_KEY, STYLE_KEY, seatSet, seatsOf } from "../src/map/style.js";
import { footer } from "./footer.js";
// stage hook (ruling 166.5): on the desktop app's stage, how the game stands goes to the launcher's Now playing card
import { MENUS_CLOCK, menusClock, onStage, onTheStage, setMenusClock, tellStage } from "./stagelink.js";
import { canLock, linkGames, makeLink, newId, readLink } from "./link.js";
import { BUILD, SOURCE_URL, VERSION } from "./config.js";
import { SAVE_NAMES, bridge, saveTo } from "./bridge.js";
import { recordPlay, tableEnd } from "./plays.js";
import { continueHanded, openHanded, pickSave, wayIn } from "./savelist.js";
import { coach } from "./coach.js";
// figures hook
import { shelfCredits } from "./shelf.js";
import { CHOICES, PACE, SCALE, boardFirst, boardRoom, briefOf, closingOf, cue, heraldKey, landing, linesOf, ranked, resultText, saveSettings, settings, sfx, shownOf, takeBack, wake } from "./shell.js";
// motion hook: motion and sound that follow each move (site/motion.js, site/sound.js)
import { hail, settle, stageLeft, stir } from "./motion.js";
// world fill hook (p59): a wide map board first: Whole map, the overview, the edge buttons and markers (site/worldview.js)
import { worldView } from "./worldview.js";
// livelink hook: live play by two pasted links, straight between two browsers (site/livelink.js)
import { liveLink } from "./livelink.js";
// shelf hook: the community shelf, to browse and open replays and to share this game as one (site/community.js)
import { shareView, shelfView } from "./community.js";
// carry hook: every game and setting of this site in one file, for the desktop app (site/carry.js)
import { exportPart } from "./carry.js";
// gate hook (phase 3): what this page may start or join (site/target.js, src/core/gate.js); a table outside it opens as a replay
import { WHY, firstTarget, judge, linkOpens, offerOf, pageTarget } from "./target.js";
import { offerApp } from "./openapp.js";
import { withOldNote } from "./oldrules.js";
// words hook (p21-table): the words that differ in the app and on the website, and by mouse or finger (site/words.js)
import { setTestFlag, skinned, testSeen, useGame, wording, wordingReady } from "./words.js";
// skins hook: words and look without changing the rules (src/skins/skins.js); shown text goes through skinned(), the rules never do
import { currentSkin, setSkin, skinPieces, skinsShown, testSkins, wearSkin } from "../src/skins/skins.js";
// skins hook: Make my own words, with the test skins
import { skinEditor, syncSkins } from "./skinedit.js";
// look hook (ruling 166): in the desktop app the launcher's look draws this screen's chrome, never the board (site/tablelook.js)
import { CLOTHS, paintClearSheet, seatRing, startTableLook, unpaintClearSheet } from "./tablelook.js";

// The default six are Okabe and Ito's colour-blind-safe set (blue, orange, bluish green, reddish purple, vermillion, sky blue),
// a little darker where needed to show on the paper board. Saves keep colour numbers, so new colours go on the end.
export const COLOURS = [["Azure", [0, 114, 178]], ["Rust", [200, 88, 0]], ["Moss", [138, 168, 81]], ["Plum", [163, 97, 134]], ["Saffron", [212, 146, 0]], ["Teal", [0, 158, 115]], ["Rose", [220, 124, 154]], ["Slate", [112, 124, 138]], ["Umber", [146, 100, 64]], ["Indigo", [88, 92, 190]], ["Lime", [186, 208, 72]], ["Crimson", [176, 48, 62]], ["Ivory", [236, 226, 200]], ["Night", [52, 58, 78]], ["Sky", [83, 173, 224]]];
const LOOK0 = [[0, 0], [4, 1], [5, 2], [3, 3], [1, 8], [14, 4], [6, 5]]; // a seventh for Envoy Ensemble's seven-nation ring
/** What each seat wears now: its name, colour and icon. Changed in place, so a board keeps what it was given. */
export const NAMES = [], RGB = LOOK0.map(() => [0, 0, 0]), ICONS = [], PAPER = [[231, 217, 185], [228, 213, 180], [234, 221, 191]];
// styles hook: the Seat colours setting (src/map/style.js) puts its own set on the seats in order; Standard keeps each seat's choice
const stored = (k) => { try { return localStorage.getItem(k); } catch { return null; } }; // read is not ready yet when the first dress is put on
let worn = LOOK0;
export function dress(look = worn) {
  const set = seatsOf(stored(SEATS_KEY), stored(STYLE_KEY));
  worn = look;
  LOOK0.forEach((first, s) => { const [c, i] = look[s] || first, [name, rgb] = set?.[s] || COLOURS[c % COLOURS.length]; NAMES[s] = name; RGB[s].splice(0, 3, ...rgb); ICONS[s] = i % EMBLEMS.length; });
}
dress(LOOK0);
export const $ = (id) => document.getElementById(id);
export const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = skinned(text); if (cls) e.className = cls; return e; };
/** el with its words as written, never skinned: titles, credits and the "inspired by" lines (ruling 81). */
export const plain = (tag, text, cls) => { const e = el(tag, undefined, cls); if (text !== undefined) e.textContent = text; return e; };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const THEME = "capo-tent-theme";
// look hook: painted before any game is made; on the website it does nothing. Under a test skin the cloth switch is ignored.
const tableLook = startTableLook({ bridge, skin: () => currentSkin().id === "ours" });
/** The chrome's zoom: the game's Text size, times the look's text size in the app (1 on the website). The board does not scale. */
const chromeZoom = () => SCALE[settings.text] * tableLook.scale;
/** look hook (guard 3): a seat colour too faint on the look's chrome gets a ring in ink (table.css .ring); its colour never changes. */
const ringed = (node, rgb) => { node.classList.toggle("ring", tableLook.active && seatRing(rgb, tableLook.state)); return node; };
const KINDS = [["you", "A person"], ["normal", "Bot"], ["easy", "Easy bot"], ["hard", "Hard bot"], ["master", "Strongest bot"], ["away", "A friend, by link"]]; // stacking hook: master, only where G.master
// gentle is the lessons' bot, not offered in the setup
const WORDS = { you: "A person", normal: "Bot", easy: "Easy bot", hard: "Hard bot", master: "Strongest bot", gentle: "Gentle bot", away: "By link" }, STYLES = { classic: "Traditional", custom: "Custom", ours: "Capo", coda: "Campaigns" }; // names hook (ruling 159): the "coda" key stays for saves and links; players read Campaigns
/** names hook: what the Campaigns choice says, the same at every table (a game's own about.coda only marks that it has one) */
const CAMPAIGNS = "Campaigns: coming soon.\nPlay a run of games where each one changes the next: the map, the rules and the pieces carry the marks of what happened. Start from a premade story, one shared by other players, or design your own with an AI assistant. Campaigns can always be played on without AI.";
// what each table game grew from, named by its family of games only: no titles, characters or art of anyone else's
const FAMILY = {
  banners: "classic world-conquest board games, where armies spread over a map and battles are fought with dice",
  fable: "hex island strategy games, where villages pay their soldiers' wages and the woods creep over idle land",
  glass: "settle-and-trade board games, where hexes yield goods on a roll of the dice and routes and towns score points",
  inch: "real-time territory games played in a browser, where borders creep across a map as strength grows",
};
/** The save promise, said beside the save controls. */
/** Where All games goes: the app's Home in the app; on the website, where the title page's own link goes (site/ and the built play/ copy differ). */
const homeHref = () => { const w = wording(), a = document.querySelector("#title .links a[data-web]"); return w.app ? w.home : a?.dataset.web || w.home; };
/** What Play does while Choose your own is open. */
const OWN = "Play starts the game as chosen below.";
const SAVED = () => `Your games are kept only ${wording().here} and are never sent anywhere. Save to a file to keep a copy or move it.`;
// test hook (ruling 81): with test skins on (site/words.js), the rules description and How to play name the Traditional rule set's
// inspiration once, as plain attribution: never in a title, button, share card, file name or picture. Arpeggio Ascent and The
// Garden name only the family (ruling 91).
const INSPIRED_BY = {
  banners: "Risk", inch: "Territorial.io and OpenFront.io", glass: "Catan", fable: "Slay", margins: "Diplomacy", tile: "Carcassonne",
  stacking: "the family of stacking chess-like games", garden: "the family of garden-harmony tile games",
};
/** The test caption for a game's Traditional rules, or "" when test skins are off or the game names none. */
export const inspiredCaption = (key, on = testSkins()) => (on && Object.hasOwn(INSPIRED_BY, key) ? `Traditional (inspired by ${INSPIRED_BY[key]})` : "");
/** Lines kept as written under every skin: who the rules are inspired by, and whose they are not. */
export const attribution = (t) => /\binspired by\b|\bNot affiliated with\b|^Not a copy\b/i.test(t);
const familyLine = (key) => FAMILY[key] && `Inspired by the family of games such as ${FAMILY[key]}. Not affiliated with or endorsed by the makers of any of them: the rules text, names and art are our own.`;
const store = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* files still work */ } };
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

export function sign(seat, rgb = RGB[seat], icon = ICONS[seat]) {
  const c = el("canvas"), x = c.getContext("2d");
  c.width = c.height = 64;
  c.setAttribute("aria-hidden", "true"); // the name beside it says who
  x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fillStyle = `rgb(${rgb})`; x.fill(); x.lineWidth = 3; x.strokeStyle = "rgba(20,15,12,.75)"; x.stroke();
  emblem(x, icon, 32, 32, 36); x.fillStyle = inkOf(rgb); x.fill("evenodd");
  return c;
}
/** The ink that stands out more on a colour. */
const inkOf = (rgb) => (rgb.reduce((s, v, i) => s + [0.21, 0.72, 0.07][i] * (v / 255) ** 2.2, 0) > 0.19 ? "#1a1411" : "#fdf6e4");
/**
 * A row of choices that acts as one control: arrows, Home and End move, the chosen one is marked and kept in view.
 * `tabs` makes it a row of tabs. A row marked `soon` can be pressed to read about it but is not offered: the arrows pass it by.
 */
export function radio(host, items, chosen, pick, tabs = false) {
  const had = host.contains(document.activeElement), left = host.scrollLeft, top = host.scrollTop, state = tabs ? "aria-selected" : "aria-checked";
  host.replaceChildren(...items.map(({ value, label, note, rgb, off, soon, own }) => {
    const b = el("button");
    b.type = "button";
    b.setAttribute("role", tabs ? "tab" : "radio");
    b.setAttribute(state, String(value === chosen));
    b.tabIndex = value === chosen || (chosen === null && value === items[0].value) ? 0 : -1;
    b.disabled = !!off;
    if (soon) b.setAttribute("aria-disabled", "true");
    if (rgb) { const d = el("i", undefined, "dot"); d.style.background = `rgb(${rgb})`; b.append(ringed(d, rgb)); }
    b.append(own ? label : skinned(label)); // skins hook: `own` keeps a name as written (the rule sets)
    if (note) b.append(el("small", note));
    b.onclick = () => pick(value);
    return b;
  }));
  host.scrollLeft = left; host.scrollTop = top;
  const now = host.querySelector(`[${state}=true]`);
  // a long row scrolls: when the rows change under it, the chosen one is brought into view
  if (now && (host.scrollWidth > host.clientWidth || host.scrollHeight > host.clientHeight)) {
    const h = host.getBoundingClientRect(), c = now.getBoundingClientRect();
    if (c.left < h.left || c.right > h.right) host.scrollLeft += c.left < h.left ? c.left - h.left - 8 : c.right - h.right + 8;
    if (c.top < h.top || c.bottom > h.bottom) host.scrollTop += c.top < h.top ? c.top - h.top - 4 : c.bottom - h.bottom + 4;
  }
  host.onkeydown = (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], end = { Home: 0, End: -1 }[e.key];
    const on = items.filter((x) => !x.off && !x.soon), at = on.findIndex((x) => x.value === chosen);
    // with the letter keys off, letters jump to the next row whose name starts with what was typed (shell p10); on, letters are the game's keys
    if (!step && end === undefined && settings.keys === "off" && e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      typed = performance.now() - typedAt < 800 ? typed + e.key.toLowerCase() : e.key.toLowerCase();
      typedAt = performance.now();
      const name = (x) => String(x.label).replace(/^(to|the)\s+/i, "").toLowerCase(), from = typed.length > 1 ? at : at + 1;
      const hit = [...on.slice(Math.max(0, from)), ...on.slice(0, Math.max(0, from))].find((x) => name(x).startsWith(typed) || String(x.label).toLowerCase().startsWith(typed));
      if (hit) { e.preventDefault(); e.stopPropagation(); pick(hit.value); }
      return;
    }
    if (!step && end === undefined) return;
    e.preventDefault();
    if (on.length) pick((end === undefined ? on[(at + step + on.length) % on.length] : on.at(end)).value);
  };
  if (had) now?.focus();
}
let typed = "", typedAt = 0; // what was typed into a list, and when (type-ahead)
let hush = 0;
/** A line over the board for a few seconds. `spoken` false keeps it from a screen reader: a bot's move, which the recap at your turn says again. */
export function toast(t, spoken = true) { const b = $("toast"); b.setAttribute("aria-live", spoken ? "polite" : "off"); b.textContent = skinned(t); b.classList.add("on"); clearTimeout(hush); hush = setTimeout(() => b.classList.remove("on"), Math.max(4000, 70 * t.length)); } // long enough to read
/** One sheet at a time. `kind` widens it (the menu, the end); no `close` leaves the closing to the sheet's own buttons and Escape. */
export function sheet(title, body, close = "Close", kind = "") {
  unpaintClearSheet($("sheet")); // Settings alone is drawn in Clear (unified-ui.md 3.6 guard 7)
  $("sheet").className = kind === "paper" ? kind : `panel ${kind}`; // paper for what is read, lacquer for the rest
  const fresh = !$("sheet").open || $("sheet-body").firstChild !== body;
  $("sheet-title").textContent = skinned(title);
  $("sheet-body").replaceChildren(body);
  $("sheet-close").parentNode.hidden = !close;
  $("sheet-close").textContent = close;
  $("sheet-close").className = close === "Close" || close === "Resume" ? "main" : "quiet";
  const was = $("sheet").open;
  if (!was) { opener ||= document.activeElement; $("sheet").showModal(); }
  // a new body in an open sheet: what had the keyboard went with the old one, so the title takes it and is said (a caller may move it on)
  else if (fresh && !$("sheet").contains(document.activeElement)) { $("sheet-title").tabIndex = -1; $("sheet-title").focus({ preventScroll: true }); }
  // a sheet opens at its top: showModal, and a caller's focus on a button below, would scroll it down to that button
  if (fresh) { $("sheet").scrollTop = 0; requestAnimationFrame(() => { $("sheet").scrollTop = 0; }); }
}
/** What had the keyboard when the first of a run of sheets opened: given back when the last one closes. */
let opener = null;
const closeSheet = () => { if ($("sheet").open) $("sheet").close(); };

/**
 * G: game, key, title, cellsOf, landOf, goalOf, stats(p, seat), line(event, p), about[style], rules(classic), pace(p), thinking, choose,
 *    board(T) -> { show(order, quick) -> ms, layout(free), setLook(name), look, looks, destroy(), clear() },
 *    panel(T), tapped(T, cell), key(T, key, event), changed(T) when a new position arrives,
 *    realtime: true, or a test of the position, for a game played on a clock: it has no turns to end or take back.
 *    Without it, a position marked `live` is real time.
 *    stands: what Take back says when the last move showed what chance held (a roll, a draw); a plain line is said without it.
 *    The board may add centre(cell) and focus(seat), so a map opens on, and goes home to, your own land.
 *    nameOf(p, cell): the name of a place, shown on the board beside the place the game lights as aimed or chosen (shell p10).
 *    p60: answering(p): the person only answers a question in another's turn (an offer), so no turn banner yet;
 * p68: tail(T, events): [event, line] pairs said after a move's own lines (a turn that passed on its last action);
 *    quiet(T, event): that event's line goes to the log only, with no pop-up; p68: keeps(T, event): "Since your last turn" keeps that
 *    event's line whoever it names (a bot's turn in one line that says "you"); landing(T): where the keyboard goes in a panel
 *    that has lost it (a card of the game's own), before the first choice or the main button.
 * p81: markOf(p, seat): a mark beside a seat's name in the seat cards and the turn banner, as { node, say } (say: its words, for
 *    the card's tooltip), or null.
 */
export function createTable(G) {
  $("broken")?.remove();
  useGame(G.key); // skins hook: this page's lines are said in the current skin's words for this game
  // what link play adds to the page
  const send = el("div"), sendSay = el("p"), sendRow = el("div", undefined, "go"), sendShare = el("button", "Share", "quiet"), sendCopy = el("button", "Copy the link", "main"), skip = el("button", "Skip to now", "quiet"), linkButton = el("button", "Link games", "text"), pass = el("div", undefined, "line"), passField = el("input");
  for (const b of [sendShare, sendCopy, skip, linkButton]) b.type = "button";
  send.id = "send"; send.hidden = skip.hidden = pass.hidden = true;
  sendRow.append(sendShare, sendCopy); send.append(sendSay, sendRow);
  $("act").append(send, skip);
  if (G.links !== false) $("title").querySelector(".links").append(linkButton); // links hook: a game whose play by link is not ready yet says links: false
  Object.assign(passField, { type: "text", className: "field", placeholder: "None", autocomplete: "off", maxLength: 100 });
  passField.setAttribute("aria-label", "Password for the link, if you want one");
  pass.append(el("span", "Password"), passField);
  $("start").parentNode.before(pass);
  const more = el("div", undefined, "more"), ahead = el("button", "Skip ahead", "quiet");
  ahead.type = "button"; ahead.hidden = true; ahead.id = "ahead";
  ahead.onclick = () => { T.hurry = true; ahead.hidden = true; };
  // what happened while you waited (said once, politely), and the log: docked beside the board on wide screens, one tap away on narrow ones
  // the summary's words are the one spoken region; its two buttons sit outside it, so they are not read with it
  const news = el("div", undefined, "none"), recap = el("div"), hide = el("button", "×", "shut"), told = el("button", "Since your last turn", "head"), dock = el("aside", undefined, "panel"), fold = el("button", "What happened", "head"), list = el("ol"), logs = $("menu").cloneNode(true);
  news.id = "news"; recap.setAttribute("role", "status");
  news.append(told, recap, hide);
  hide.type = fold.type = told.type = "button"; hide.setAttribute("aria-label", "Hide the summary");
  // the summary is one line until it is opened, so on a phone it never takes the board; a wide screen starts with it open
  const unfold = (open) => { news.classList.toggle("open", open); told.setAttribute("aria-expanded", String(open)); place(); };
  const unbrief = () => { recap.replaceChildren(); news.classList.add("none"); };
  const briefed = () => !news.classList.contains("none");
  told.onclick = () => unfold(!news.classList.contains("open"));
  hide.onclick = () => { unbrief(); place(); refocus(); }; // the button goes with the summary, so the keyboard goes back to the move
  dock.id = "record"; dock.hidden = true; list.reversed = true;
  dock.append(fold, list); document.body.append(dock);
  // board first (p55): the latest line of the log in a slim ticker; pressed, the whole log opens as a drawer over the board's left edge
  const ticker = el("button", undefined, "panel"), tickLine = el("span");
  ticker.id = "ticker"; ticker.type = "button"; ticker.hidden = true; ticker.setAttribute("aria-controls", "record");
  ticker.append(el("b", "Log"), tickLine);
  $("act").before(ticker);
  let logOpen = false;
  const logShut = () => { logOpen = false; docked(); ticker.focus({ preventScroll: true }); };
  ticker.onclick = () => { logOpen = !logOpen; docked(); if (logOpen) fold.focus({ preventScroll: true }); };
  dock.addEventListener("keydown", (e) => { if (e.key === "Escape" && logOpen) { e.stopPropagation(); logShut(); } });
  logs.id = "logs"; logs.setAttribute("aria-label", "What happened");
  logs.querySelector("path").setAttribute("d", "M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1");
  $("look").before(logs);
  $("act").prepend(news);
  $("act").append(ahead);
  $("about").after(more);
  // the turn banner, one line said once to a screen reader when a person's turn starts, the tray's handle on a phone, the menu's tabs
  const banner = el("div"), say = el("p", "", "sr"), tray = el("button", undefined, "tray"), setButton = el("button", "Settings", "text"), menuBox = el("div"), tabs = el("div", undefined, "pick small tabs"), pane = el("div");
  // take back, in sight beside End turn wherever the game allows it (the U key and the menu do the same)
  const back = el("button", "Take back", "quiet");
  back.type = "button"; back.id = "back"; back.hidden = true;
  back.onclick = () => undo();
  $("choice").querySelector(".go")?.prepend(back);
  // the finished game, move by move: every game replays from its seed and moves, so any moment of it can be shown again
  const story = el("div", undefined, "story"), storyRange = el("input"), storyAt = el("output"), storyHead = el("label", "The game again, move by move", "cap"), storyRow = el("div", undefined, "story-row");
  // G.dock (Pastorale of Plenty): on a wide screen the move's lists scroll as one part, and the row that ends a move stands below it, never over it
  if (G.dock) { const c = $("choice"), body = el("div", undefined, "act-scroll"); body.append(...[...c.children].filter((e) => !e.classList.contains("go"))); c.prepend(body); document.body.classList.add("docked"); }
  const storyBack = el("button", "‹", "quiet"), storyOn = el("button", "›", "quiet");
  Object.assign(storyRange, { type: "range", min: "0", step: "1", id: "story" });
  storyHead.htmlFor = "story";
  for (const [b, name, d] of [[storyBack, "One move back", -1], [storyOn, "One move on", 1]]) { b.type = "button"; b.setAttribute("aria-label", name); b.onclick = () => moment(Number(storyRange.value) + d); }
  storyRange.oninput = () => moment(Number(storyRange.value));
  storyAt.setAttribute("aria-live", "polite");
  storyRow.append(storyBack, storyRange, storyOn);
  story.append(storyHead, storyRow, storyAt);
  story.hidden = true;
  $("after").before(story);
  let real = null; // the finished match, while an earlier moment of it is on the board
  const zoom = el("div", undefined, "zoom board-zoom");
  zoom.hidden = true; zoom.setAttribute("role", "group"); zoom.setAttribute("aria-label", "Zoom the board");
  for (const [t, name, f] of [["+", "Zoom in", 1.4], ["−", "Zoom out", 1 / 1.4], ["⌂", "Back to the opening view", 0]]) { const b = el("button", t, "quiet"); b.type = "button"; b.setAttribute("aria-label", name); b.onclick = () => zoomTo(f); zoom.append(b); }
  document.body.append(zoom);
  /** Zoom by a factor; 0 goes home: the view the board opened at, a wide map centred on your own land. */
  const zoomTo = (f) => { board?.zoom(f); if (!f) board?.centre?.(focus()); };
  let world = null, roomNow = { left: 0, right: 0, top: 0, bottom: 0 }; // world fill hook (p59): made once the table is; the room the board was last given
  const focus = () => { const p = T.match?.position; if (!p || !board?.focus) return -1; const s = p.human ?? (T.human() ? T.match.turn : T.kinds.indexOf("you")); return board.focus(s); };
  // shell hook p10: the chosen place's name on the board beside it (G.nameOf), so "Take I6" or "Depot at F8" can be found by eye;
  // a place chosen in the list while it is off screen or under a panel is brought into view
  const tag = el("span", "", "cell-tag");
  tag.hidden = true; tag.setAttribute("aria-hidden", "true"); // the list beside it already says the name
  document.body.append(tag);
  let aimed = -1, tagLoop = 0;
  const onBoard = (i) => {
    const q = board?.at?.(i), s = $("stage").getBoundingClientRect();
    if (!q || !Number.isFinite(q.x)) return null;
    const x = s.left + q.x, y = s.top + q.y;
    return { x, y, open: x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight && !!document.elementFromPoint(x, y)?.closest("#stage") };
  };
  function follow() {
    tagLoop = 0;
    const q = aimed >= 0 && T.ready() ? onBoard(aimed) : null;
    tag.hidden = !q?.open;
    if (q?.open) world?.under(q.x, q.y); else world?.clear(); // world fill hook (p59): the overview steps aside from a place being chosen
    if (q?.open) { tag.style.left = `${Math.round(q.x)}px`; tag.style.top = `${Math.round(q.y)}px`; }
    if (aimed >= 0) tagLoop = requestAnimationFrame(follow);
  }
  function aimAt(i) {
    const fresh = i !== aimed;
    aimed = T.demo || !G.nameOf || !(i >= 0) ? -1 : i;
    cancelAnimationFrame(tagLoop);
    if (aimed < 0) { tag.hidden = true; return; }
    tag.textContent = G.nameOf(T.match.position, aimed);
    if (fresh && onBoard(aimed)?.open === false) board?.centre?.(aimed); // only a zoomed board moves; the whole board is already in view
    follow();
  }
  // the status line is spoken, and every redraw writes it: the same words written again are left alone, so they are not said again
  // ("Saffron is thinking" once a turn, not at every move). The games write it plainly; this one element takes care of it.
  const text = Object.getOwnPropertyDescriptor(Node.prototype, "textContent");
  Object.defineProperty($("status"), "textContent", { configurable: true, get() { return text.get.call(this); }, set(v) { v = skinned(String(v ?? "")); if (text.get.call(this) !== v) text.set.call(this, v); } }); // skins hook
  const stage = $("stage");
  stage.removeAttribute("aria-hidden"); stage.tabIndex = 0; stage.setAttribute("role", "group");
  stage.setAttribute("aria-label", "The board. Plus and minus zoom, 0 goes back to the opening view, arrows move it. The lists in the move panel choose places.");
  stage.onkeydown = (e) => {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], f = { "+": 1.4, "=": 1.4, "-": 1 / 1.4, 0: 0 }[e.key];
    if (move && board?.view?.()?.fill) board.step(move[0] * 0.25, move[1] * 0.25); // world fill hook (p59): a gentle move by a quarter of the view
    else if (move) board?.pan(move[0] * 0.12, move[1] * 0.12); else if (f !== undefined) zoomTo(f); else return;
    e.preventDefault(); e.stopPropagation();
  };
  banner.id = "turn"; banner.hidden = true; banner.setAttribute("aria-hidden", "true");
  say.setAttribute("aria-live", "polite");
  tray.type = setButton.type = "button";
  tabs.setAttribute("role", "tablist"); tabs.setAttribute("aria-label", "Menu");
  pane.id = "menu-pane"; pane.setAttribute("role", "tabpanel");
  menuBox.append(tabs, pane);
  $("act").prepend(tray);
  document.body.append(banner, say);
  $("title").querySelector(".links").append(setButton);
  const KEY = `capo-${G.key}-2`, LOOK = `capo-${G.key}-look`, many = G.seats || [2, 3], setup = { seats: G.normal || 2, style: G.style || "classic" /* stacking hook: a game with one rule set names it */, rounds: G.lengths[1]?.[0], who: ["you", "normal", "normal", "normal", "normal", "normal"], look: LOOK0.map((x) => [...x]), extra: Object.fromEntries([...(G.choices || []), ...(G.switches || [])].map((c) => [c.key, c.normal])), on: {} };
  let resting = false; // the title's board was held still
  let keepers = new Set(); // p68: lines the game marked for the summary since your last turn (G.keeps)
  let sureEnd = 0, log = [], land = [], board = null, run = 0, mark = 0, drawn = -1, fell = [], fellAt = [], heralded = "", tab = "game";
  const T = {
    match: null, kinds: [], look: LOOK0, hurry: false, link: null, demo: true, busy: false, watching: false /* a replay outside the target (gate hook) */, RGB, NAMES, read: () => read(LOOK),
    get board() { return board; },
    away: () => !!T.match && T.match.turn !== null && T.kinds[T.match.turn] === "away",
    human: () => !!T.match && T.match.turn !== null && T.kinds[T.match.turn] === "you",
    ready: () => !T.demo && T.human() && !T.busy,
    solo: () => T.kinds.filter((k) => k === "you" || k === "away").length === 1 || (!!T.link && T.kinds.filter((k) => k === "you").length === 1),
    play, refresh: panel, realtime: () => realtime(), begin: (m, kinds) => begin(m, kinds), // begin: a game's own ladder starts its next step
    replacing: (go, what) => replacing(go, what), // a game's own ladder asks first, as Play does, before it replaces a game in progress
  };
  // gate hook: the page's target ("desktop" in the app, and on the website until WEB_TRIM is on), and the line a replay shows
  let target = firstTarget();
  const offer = () => offerOf(target, G.game.id), exps = () => (G.expansions || []).filter((c) => offer().expansion(c.key) && (!c.when || c.when(setup))); // when: an expansion offered only at some tables (seats, style)
  const may = (o, how) => judge(target, G.game.id, o, how);
  const gateLine = el("p", "", "gate-why");
  gateLine.id = "gate-why"; gateLine.tabIndex = -1; gateLine.setAttribute("role", "status"); // said once to a screen reader when it is written
  news.before(gateLine);
  // the line stays in the page, empty, and is written a moment later, so a screen reader hears the change; land: the keyboard goes to it too (a page opened from a link)
  let gateSoon = 0, presetKids = null;
  const gateSay = (why, land = false) => { clearTimeout(gateSoon); gateLine.textContent = ""; if (why) gateSoon = setTimeout(() => { gateLine.textContent = why; if (land) gateLine.focus(); }, 50); };
  /** A new game outside the target: nothing is started, and the line says why. */
  const refuse = (why) => { sheet(`Not in ${wording().site}`, el("p", why)); };
  // rules shelf: live play deals and takes games in the version the table plays, which may be an older one (src/core/session.js)
  shelve(G.game);
  const live = liveLink({ T, G: Object.create(G, { game: { get: () => T.match?.game ?? G.game } }), begin, sheet, closeSheet, toast, el, names: NAMES, send, allowed: () => !T.match || may(T.match.options, { needs: T.link?.needs, purpose: "join", mode: "live" }).ok }); // livelink hook: sets T.live
  /** Is this game played on a clock? Then there are no turns: no turn keys, no taking back, no turn banner. */
  function realtime(p = T.match?.position) {
    if (!p) return false;
    return typeof G.realtime === "function" ? !!G.realtime(p) : G.realtime === undefined ? !!p.live : !!G.realtime;
  }
  function docked() {
    const first = document.body.classList.contains("bf");
    dock.hidden = T.demo || T.catching || (first ? !logOpen : innerWidth <= 1180);
    list.hidden = first ? false : listShut; // board first: the log's drawer is open or shut whole
    zoom.hidden = T.demo || !board?.looks.length; // the still board is all in view already
    fold.setAttribute("aria-expanded", String(first ? logOpen : !list.hidden));
    ticker.hidden = T.demo || T.catching || !first;
    ticker.setAttribute("aria-expanded", String(first && logOpen));
    const last = log[log.length - 1] || "Nothing yet.";
    if (tickLine.dataset.line !== last) { tickLine.dataset.line = last; tickLine.textContent = skinned(last); }
    if (!dock.hidden && !list.hidden && drawn !== log.length) { drawn = log.length; list.start = log.length; list.replaceChildren(...log.slice(-80).reverse().map((t) => el("li", t))); } // numbered from the start of the game, though only the last 80 are kept
  }
  /**
   * Three layouts. Wide: seats and the move panel in columns either side of the board (an atlas: seats along the top).
   * Side, for a landscape phone or a small window: the seats in a strip on top, the move panel a full-height column at the right.
   * Narrow, a phone held upright: the seats in a strip on top, the move panel a tray below.
   */
  const side = () => !first() && innerWidth > innerHeight * 1.15 && (innerHeight < 600 || innerWidth <= 1100);
  // board first (p55): a desktop window (shell.js boardFirst) gives the board most of the screen, unless Settings asks for the Classic panel
  const first = () => boardFirst(innerWidth, innerHeight);
  let trayShut = read("capo-tray") === "shut", drawerShut = read("capo-drawer") === "shut", listShut = read("capo-log") === "shut";
  /** The body's layout classes: bf (board first), fold (its drawer folded to a bar), shut (a phone's tray folded), side. */
  function classes() {
    const bf = first(), b = document.body.classList, was = b.contains("bf");
    b.toggle("bf", bf); b.toggle("fold", bf && drawerShut); b.toggle("shut", !bf && trayShut); b.toggle("side", side());
    if (was !== bf) { logOpen = false; folded(); }
  }
  // layout hook (p12-layout): a phone, either way up, asks the board for places it can read at the opening view. Held upright, the
  // move sheet has a set height and floats over the foot of the screen: the board keeps at least BOARD of the height above it, with a
  // band for the zoom row and the toasts, and is never moved or resized by what the sheet holds, by a selection or by folding it.
  const phone = () => Math.min(innerWidth, innerHeight) <= 500, BOARD = 0.56, BAND = 54;
  let room = "", homed = false; // homed: a wide map has been centred on your own land
  const place = () => {
    classes();
    docked();
    if (!board) return;
    const wide = innerWidth > 820, r = (id) => $(id).getBoundingClientRect(), z = chromeZoom(), atlas = document.body.classList.contains("atlas");
    let free;
    if (T.demo) free = wide ? { left: Math.min(innerWidth / 2, $("title").querySelector(".card").getBoundingClientRect().right), right: 0, top: 20, bottom: 20 } : { left: 0, right: 0, top: 10, bottom: innerHeight * 0.5 };
    // the move panel (with the lesson and the news in it) keeps a column of its own, so nothing floats on the board
    // board first: the bar, the seats and the zoom in a band along the top, the move a drawer at the right edge (or a bar along the bottom)
    else if (first()) {
      const band = Math.round(Math.max(r("bar").bottom, r("seats").bottom, zoom.hidden ? 0 : zoom.getBoundingClientRect().bottom));
      document.body.style.setProperty("--bf-top", `${band + 6}px`);
      free = { ...boardRoom(innerWidth, innerHeight, { top: band, folded: drawerShut }), fill: true }; // world fill (p59): a map much wider than the room fills its height
    }
    else if (side()) free = { left: 0, right: innerWidth - r("act").left + 4, top: r("seats").bottom + 2, bottom: 2 };
    // layout hook (p12-layout): a wide map opens whole, right of the move panel; the record of what happened floats above it (below)
    else if (wide && atlas) free = { left: document.body.classList.contains("shut") ? r("act").right + 16 : 372 * z, right: 16, top: r("seats").bottom + 2, bottom: 4 }; // a folded panel gives the map its room
    else if (wide) free = { left: 232 * z, right: 372 * z, top: 12 + 74 * z, bottom: 6 };
    else { const top = r("seats").bottom + 2, sheet = Math.round(Math.max(innerHeight * 0.26, innerHeight - top - innerHeight * BOARD)); document.body.style.setProperty("--act", `${sheet}px`); free = { left: 0, right: 0, top, bottom: sheet + BAND }; }
    if (!T.demo) Object.assign(free, { at: focus(), phone: phone() }); // the opening view centres on your land when it is zoomed in
    // the same room as last time is left alone, so a summary opening or a tray settling does not move a board you have moved
    const key = JSON.stringify([innerWidth, innerHeight, free.left, free.right, free.top, free.bottom, !!free.phone, !!free.fill, T.demo, wide && atlas && !dock.hidden && !list.hidden]);
    roomNow = free;
    if (key === room) { world?.refresh(); return; }
    room = key;
    board.layout(free);
    world?.refresh();
    column();
    homed = free.at >= 0;
  };
  /** Beside a wide map the record sits in the move panel's column, above the panel, never on the map; with no room there it waits in the menu. */
  function column() {
    const on = !T.demo && !side() && !first() && innerWidth > 1180 && document.body.classList.contains("atlas") && !dock.hidden;
    let short = false;
    if (on) {
      const z = chromeZoom(), top = $("seats").getBoundingClientRect().bottom + 10, room = $("act").getBoundingClientRect().top - 10 - top;
      short = room < (list.hidden ? 50 : 110);
      dock.style.top = `${Math.round(top / z)}px`; dock.style.maxHeight = `${Math.max(0, Math.round(room / z))}px`;
    } else dock.style.top = dock.style.maxHeight = "";
    dock.classList.toggle("short", short); document.body.classList.toggle("logmenu", short);
  }
  world = worldView({ T, board: () => board, on: () => first(), room: () => roomNow, zoom, el });
  T.offView = (cells, rgb, name) => world.offView(cells, rgb, name); // a game's own moves out of sight (Rhapsody of Realms's live map)
  function makeBoard() {
    board?.destroy();
    $("stage").replaceChildren();
    board = G.board(T, $("stage"));
    // shell hook p10: what the game lights is followed by the name tag: the aimed place, else the chosen one
    const light = board.light, unlight = board.clear;
    aimAt(-1);
    if (light) board.light = (cells, o = {}) => { aimAt(o.aim >= 0 ? o.aim : o.ring ?? -1); return light(cells, o); };
    if (unlight) board.clear = () => { aimAt(-1); return unlight(); };
    room = ""; // a new board is laid out afresh
    board.onView?.(() => world?.refresh()); // world fill hook (p59): the overview and the edge buttons follow the view
    board.patterns?.(settings.patterns === "on"); board.motion?.(settings.motion);
    { const st = wearSkin(board.styles); if (st) board.setStyle(st); board.setPieces?.(skinPieces()); } // skins hook: a skin chosen elsewhere (the launcher) puts its look on once; its pieces always
    $("look").hidden = !board.looks.length;
    place();
  }
  function ending() {
    const r = T.match.result;
    const own = G.ending?.(T);
    if (own) return own;
    if (r.winners.length > 1) return `${r.winners.map((s) => NAMES[s]).join(" and ")} tie. They ${r.why}.`;
    return T.solo() && T.kinds[r.winners[0]] === "you" ? G.won : `${NAMES[r.winners[0]]} wins.`;
  }
  /** Where the keyboard was in the move panel. The panel is put away while a move plays out, which drops the focus; it is given back after. */
  let held = "";
  function refocus() {
    const at = document.activeElement; // a button that was hidden or switched off still holds the focus until the page is next drawn
    if ((at !== document.body && at.getClientRects().length && !at.disabled) || $("sheet").open || !T.ready()) return;
    const was = !held || held === "end" ? null : $(held), ok = (e) => e && !e.disabled && e.getClientRects().length;
    const to = ok(was) && was.matches("button") ? was : was?.querySelector("[aria-checked=true], [tabindex='0']");
    // else the chosen row of the first list in sight, else the main button: a game may keep rows it is not showing (Pastorale of Plenty's build tabs)
    const first = (q) => [...$("choice").querySelectorAll(q)].find(ok);
    // p60: a game may name where the keyboard lands (Pastorale of Plenty's offer card), so Enter never takes an offer by chance
    landing(ok, () => G.landing?.(T), to, () => first("[role=radio][tabindex='0']:not(:disabled)"), () => first("button.main:not(:disabled)"), () => first("button:not(:disabled):not(#back)"))?.focus({ preventScroll: true });
  }
  function panel() {
    const at = document.activeElement;
    if ($("choice").contains(at)) held = at.id || at.parentNode.id; // a button by its own name, a choice by its row
    sendBox();
    ahead.hidden = T.demo || T.hurry || T.catching || T.match.turn === null || T.human() || T.away();
    const over = T.match.turn === null, me = T.human() && !T.busy;
    if (!T.human() && briefed()) { unbrief(); place(); }
    $("choice").hidden = !me;
    $("after").hidden = !over;
    if (over && !real && !T.demo) { storyN = T.match.list.length; storyRange.max = String(storyN); storyRange.value = String(storyN); storyAt.textContent = ""; }
    story.hidden = !over || T.demo || storyN < 1;
    if (over) { $("status").textContent = ending(); board.clear(); } else if (!me) {
      // while your own move plays out the line stays as it is, so it is not blanked and said again after
      if (!T.human()) $("status").textContent = T.watching ? "A replay to watch." : T.away() ? `Waiting for ${NAMES[T.match.turn]}` : `${NAMES[T.match.position.seat]} is thinking`;
      board.clear();
    } else { back.hidden = !canUndo(); G.panel(T); refocus(); }
    lesson?.check();
    toStage();
  }
  /** stage hook: the card's line and flags (site/stagelink.js). A game on a clock says so, and G.held(T) says it is paused. */
  function toStage() {
    if (!onTheStage() || !T.match || T.demo) return;
    const p = T.match.position, over = T.match.turn === null, round = $("round").textContent.trim(), now = $("status").textContent.trim();
    tellStage({ line: [round, now].filter(Boolean).map((t) => t.replace(/\.$/, "")).join(". ") + ".", turn: !over && T.human(), live: !!T.live?.on?.() || !!p.people, clock: realtime(p), paused: !!G.held?.(T), over });
  }
  function score() {
    const p = T.match.position, goal = G.goalOf(p), n = G.landOf(p), seats = T.kinds.length, over = T.match.turn === null;
    $("round").textContent = over ? "The end" : G.roundText?.(p) || (p.classic ? `Round ${p.round}` : `Round ${p.round} of ${p.rounds}`);
    $("fills").replaceChildren(...Array.from({ length: seats }, (_, s) => { const i = el("i"); i.style.width = `${(100 * G.cellsOf(p, s)) / n}%`; i.style.background = `rgb(${RGB[s]})`; if (inkOf(RGB[s]) !== "#1a1411") i.style.setProperty("--pattern", "rgba(250, 244, 228, .5)"); return ringed(i, RGB[s]); })); // styles hook: light lines on a dark seat colour
    $("goal").style.left = `${(100 * goal) / n}%`;
    // a map you start on with no land yet (real time) goes to your land once you have some
    if (!homed && !T.demo && board?.centre && document.body.classList.contains("atlas")) { const f = focus(); if (f >= 0) { homed = true; board.centre(f); } }
    $("land").setAttribute("aria-label", `${Array.from({ length: seats }, (_, s) => `${NAMES[s]} ${G.cellsOf(p, s)}`).join(", ")}. The goal is ${goal} of ${n}.`);
    $("seats").replaceChildren(...Array.from({ length: seats }, (_, s) => {
      const c = G.cellsOf(p, s), out = G.outOf ? G.outOf(p, s) : !c, li = el("li", undefined, `seat${s === T.match.turn ? " now" : ""}${out ? " out" : ""}`), dl = el("dl");
      const figures = [[G.unit || "Land", G.landText ? G.landText(c, goal) : innerWidth > 820 || seats < 3 ? `${c}/${goal}` : c], ...G.stats(p, s)], kind = T.kinds[s] === "you" && T.solo() ? "You" : WORDS[T.kinds[s]];
      for (const [k, v] of figures) { const d = el("div"); d.append(el("dt", k), el("dd", String(v))); dl.append(d); }
      const mark = G.markOf?.(p, s); // p81: a mark beside the name, such as Concerto of Conquest' leader: { node, say }
      li.append(sign(s), el("b", NAMES[s]), ...(mark ? [mark.node] : []), el("small", kind), dl);
      li.title = [`${NAMES[s]}${kind ? `, ${kind}` : ""}${mark ? `, ${mark.say}` : ""}`, ...figures.map(([k, v]) => `${k}: ${v}`)].join("\n"); // every figure, for a card too narrow to show them all (p63)
      li.style.setProperty("--seat", `rgb(${RGB[s]})`);
      ringed(li, RGB[s]);
      if (s === T.match.turn) li.setAttribute("aria-current", "true");
      return li;
    }));
    docked();
  }
  /** Back to a person after others have moved: what happened since, the moves that touched them first. */
  let since = null; // the part of the log the summary tells, to tell it again in new seat names
  function brief(again = null) {
    if (T.demo || !T.human()) return;
    const [from, to] = again || [mark, log.length], { all, show } = briefOf(log.slice(from, to), NAMES[T.match.turn], keepers), u = el("ul");
    if (!again) { mark = log.length; since = [from, to]; }
    if (!show.length) return;
    u.append(...show.map((t) => el("li", t)));
    told.textContent = `Since your last turn (${all.length})`;
    recap.replaceChildren(u, ...(all.length > show.length ? [el("small", `${all.length - show.length} more in the log.`)] : []));
    if (again) return;
    news.classList.remove("none");
    unfold(innerWidth > 820 && innerHeight > 860); // open where there is room for it beside the board
  }
  /** A person's turn starts: said once, a bell, and at normal speed a banner for under a second. Real time has no turns. */
  let gone = 0;
  const unherald = () => { clearTimeout(gone); banner.hidden = true; };
  function herald() {
    const p = T.match.position, s = T.match.turn, k = heraldKey({ seed: T.match.seed, round: p.round, seat: s, solo: T.solo(), off: T.demo || T.catching || !T.human() || realtime(p), answering: !!G.answering?.(p) }); // p60: not on an offer
    if (!k || k === heralded) return;
    heralded = k;
    board?.come?.(focus()); // layout hook (p12-layout): the camera comes back to your land, gently, unless you moved the map just now
    say.textContent = `${T.solo() ? "Your turn" : `${NAMES[s]}, your turn`}. Round ${p.round}.`;
    sfx("turn");
    if (settings.speed !== "normal") return;
    const mark = G.markOf?.(p, s); // p81: the same mark in the turn banner
    banner.replaceChildren(sign(s), el("small", "Your turn"), el("b", NAMES[s]), ...(mark ? [mark.node] : []), el("span", `Round ${p.round}`));
    banner.style.setProperty("--seat", `rgb(${RGB[s]})`);
    banner.classList.remove("go");
    banner.hidden = false;
    void banner.offsetWidth; // start the animation again
    banner.classList.add("go");
    clearTimeout(gone); gone = setTimeout(unherald, 950);
  }
  const down = (p, s) => (G.outOf ? G.outOf(p, s) : !G.cellsOf(p, s));
  // fellAt: the move a seat fell at, so two that fall in the same round are placed by which held on longer (p49: no tied places)
  const watch = (p, at = T.match.list.length) => { for (let s = 0; s < T.kinds.length; s++) if (fell[s] === undefined && down(p, s)) { fell[s] = p.round; fellAt[s] = at; } };
  const still = () => settings.motion === "reduced" || (settings.motion === "system" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  /** Settings take effect at once. The board is told the motion choice and draws its own reduced motion. */
  function apply() {
    const h = document.documentElement;
    h.classList.toggle("still", still());
    h.classList.toggle("patterns", settings.patterns === "on");
    h.style.setProperty("--ui-scale", String(chromeZoom()));
    board?.patterns?.(settings.patterns === "on"); board?.motion?.(settings.motion);
    place();
    if (resting && T.demo && !still()) next();
  }
  const tally = (p) => Array.from({ length: T.kinds.length }, (_, s) => G.cellsOf(p, s));
  /** The log written again from the moves, in the seats' names as they are now: a change of seat colours renames the seats, and the log follows. */
  const relog = () => {
    const again = createMatch(T.match.game, { seed: T.match.seed, options: T.match.options, salts: T.match.salts }), out = [];
    for (const mv of T.match.list) out.push(...again.play(mv).map((e) => G.line(e, again.position)).filter(Boolean));
    if (out.length === log.length) { log = out; drawn = -1; }
  };
  const keep = () => { if (T.watching) return; if (T.link && !T.demo) linkGames.put(T.link.id, { game: G.key, save: T.match.save(), kinds: T.kinds, look: T.look, roles: T.link.roles, pass: T.link.pass, floor: T.link.floor, when: Date.now() }); else if (!T.demo && !lesson?.owns()) store(KEY, T.match.turn === null ? null : JSON.stringify({ save: T.match.save(), kinds: T.kinds, look: T.look, branches: packTree(T.match) })); }; // restore hook: branches, when there are any

  /** A tick of a real-time game: played at once, drawn without waiting, saved now and then. */
  function flow(move, salt) { // inchlive hook: a move played live in lockstep comes with the salt both browsers drew for its dice
    const events = T.match.play(move, salt), said = linesOf(events, (e) => G.line(e, T.match.position)), words = said.map(([, t]) => t);
    log.push(...words);
    for (const [e, t] of said) if (G.keeps?.(T, e)) keepers.add(t);
    if (T.match.list.length % 10 === 0 || T.match.turn === null) { land.push(tally(T.match.position)); keep(); }
    G.seen?.(T, events);
    board.show([], false);
    stir(T, G.key, events, move, true, "normal", ICONS); // motion hook
    const shown = shownOf(said, (e) => G.quiet?.(T, e)); // p60: lines marked log only stay in the log
    if (shown.length) toast(shown.slice(0, 2).join(" "));
    score(); panel();
    if (T.match.turn === null) { land.push(tally(T.match.position)); keep(); finish(); }
  }
  T.flow = flow;
  async function play(move) {
    const mine = run, seat = T.match.turn, person = T.human(), speed = T.demo || person ? "normal" : T.brisk ? "instant" : settings.speed;
    T.busy = true;
    let events;
    // a key can ask for a move the rules do not allow just now (E in an opening that has no end of turn): it is refused, and nothing is lost
    // livelink hook: in live play a move goes to the other browser first, and comes back with the salt for its dice
    let salt;
    if (T.live.on()) { try { salt = await T.live.salt(move, T.match.list.length); } catch (e) { if (!(e instanceof Refusal)) throw e; T.busy = false; toast(e.code === "down" ? "The live connection dropped before that move went across." : "That cannot be done now."); panel(); return; } if (mine !== run) return; }
    try { events = T.match.play(move, salt); } catch (e) { if (!(e instanceof Refusal) || T.demo || !person) throw e; T.busy = false; toast("That cannot be done now."); return; }
    const said = [...linesOf(events, (e) => G.line(e, T.match.position)), ...(G.tail?.(T, events) || [])], words = said.map(([, t]) => t); // p68: G.tail, a line said after the move's own
    // in a game by link, a move that rolled dice is final: nobody can look at the dice, take it back and choose again
    if (T.link && T.match.rolled) T.link.floor = T.match.list.length;
    log.push(...words);
    for (const [e, t] of said) if (G.keeps?.(T, e)) keepers.add(t);
    lesson?.seen(events, person);
    if (person) mark = log.length;
    land.push(tally(T.match.position));
    watch(T.match.position);
    keep();
    if (!T.demo) { score(); panel(); }
    G.seen?.(T, events);
    const after = stir(T, G.key, events, move, person, speed, ICONS) || 0; // motion hook: its sound (as the old cue, by game) and its motion; p12: how long the board waits for the dice
    const rush = T.hurry || speed === "instant", took = board.show(G.order(events), rush, after);
    if (!person && !T.demo) world?.offView(G.order(events), RGB[seat], NAMES[seat]); // world fill hook (p59): a move out of sight is marked at the edge
    const shown = shownOf(said, (e) => G.quiet?.(T, e)); // p60: lines marked log only (offers between others, repeated offers) stay in the log
    if (!T.demo && !rush && shown.length && (!person || T.match.turn !== seat)) toast(shown.slice(0, 2).join(" "), person);
    else if (!T.demo && T.brisk && !T.hurry && !person) { const end = closingOf(said, (e) => G.keeps?.(T, e)); if (end.length) toast(end.join(" ")); } // p68: a bot turn cut short still shows its closing line
    if (T.human()) T.hurry = false;
    const own = person ? Math.max(0, took - after) : took; // motion hook p12: a person is never kept waiting for the dice
    await sleep(T.hurry || speed === "instant" ? 0 : T.demo ? Math.max(G.pace(T.match.position), took + 120) : speed === "fast" ? Math.max(90, own / 2) : Math.max(160, own + 60));
    if (mine !== run) return;
    T.busy = false;
    G.changed?.(T);
    if (!T.demo) { score(); panel(); brief(); herald(); if (T.match.turn === null) finish(); }
    next();
  }
  // a bot's long turn: once it has had its time (by the speed setting), the rest of that turn is played at once, so no turn drags
  const BRISK = { normal: 20000, fast: 6000 };
  let turnFrom = { key: "", t: 0 };
  function brisk() {
    const key = `${T.match.turn}/${T.match.position.round}`;
    if (turnFrom.key !== key) turnFrom = { key, t: performance.now() };
    return performance.now() - turnFrom.t > (BRISK[settings.speed] ?? Infinity);
  }
  async function next() {
    const mine = run;
    // with motion reduced, the board behind the title holds still; it plays on when motion is wanted again (apply)
    if (T.demo && still()) { resting = true; return; }
    resting = false;
    if (T.match.turn === null) { if (T.demo) { await sleep(2500); if (mine === run && T.demo) attract(); } return; }
    T.brisk = !T.demo && !T.human() && brisk();
    if (T.human()) return;
    if (T.away() || T.watching) { panel(); return; } // gate hook: a replay to watch plays no further
    if (T.live.waits(T.match.turn)) { panel(); return; } // livelink hook: the other browser plays this seat
    T.busy = true;
    if (!T.demo) panel();
    const dice = chance(seedState(`${T.match.seed}/${T.match.list.length}`)), from = performance.now();
    let move;
    if (T.demo) move = G.choose(T.match.position, dice, "easy");
    else {
      // rules shelf: a game at an older version is played by the bot frozen beside its rules (src/shelf, game.frozen.bot)
      const t = (T.match.game.frozen?.bot || G).thinking(T.match.position, dice, T.kinds[T.match.turn]);
      for (let slice = performance.now(); ;) {
        const s = t.next();
        if (s.done) { move = s.value; break; }
        if (typeof s.value?.then === "function") { await s.value; if (mine !== run) return; slice = performance.now(); continue; } // stacking hook: a bot thinking in a worker hands over a promise
        if (performance.now() - slice > 7) { await sleep(0); if (mine !== run) return; slice = performance.now(); }
      }
      if (!T.hurry && !T.brisk) await sleep(Math.max(0, G.pace(T.match.position) * PACE[settings.speed] - (performance.now() - from), settings.speed === "normal" ? Math.min(3500, stageLeft()) : 0)); // motion hook p12: at normal speed a bot waits for the dice, the raid or the capture to be seen
    }
    if (mine === run) play(move);
  }
  /** The panel that hands the game to a friend. The link is made before it is asked for, so one press copies it. */
  let ready = null;
  function sendBox() {
    if (T.live.on()) { send.hidden = true; return; } // livelink hook: no links to send while the browsers are joined
    const p = T.match.position, over = T.match.turn === null, on = !!T.link && !T.demo && !T.busy && T.kinds.includes("you") && (T.away() || over), mark = on ? `${T.link.id}/${T.match.list.length}` : "";
    send.hidden = !on;
    if (!on || ready?.mark === mark) return;
    const made = ready = { mark, url: "" }, fresh = T.match.list.length > T.link.floor;
    sendSay.textContent = over ? "Send the last link, so that everyone sees the end." : fresh || !T.match.list.length ? `Send this to ${NAMES[p.seat]}. It is their turn.` : `Already sent. ${NAMES[p.seat]} has not sent a link back yet.`;
    sendCopy.disabled = true;
    sendCopy.textContent = "Copy the link";
    sendShare.hidden = !navigator.share;
    Promise.resolve().then(() => makeLink(G.key, T.link.id, packGame(T.match, T.link.roles, T.look), T.link.pass)).then((url) => { made.url = url; if (ready === made) sendCopy.disabled = false; }, (e) => { if (ready === made) sendSay.textContent = e instanceof Refusal ? `${e.message}.` : "The link could not be made."; });
  }
  function sent() { T.link.floor = T.match.list.length; keep(); sendSay.textContent = "Copied. Paste it to your friend, then wait for theirs. Opening it brings you back here."; }
  async function copy() {
    const url = ready?.url;
    if (!url) return;
    try { await navigator.clipboard.writeText(url); sendCopy.textContent = "Copied"; toast("Link copied."); } catch {
      const t = el("textarea"), box = el("div");
      t.value = url; t.rows = 6; t.readOnly = true; t.className = "paste"; t.setAttribute("aria-label", "The link");
      box.append(el("p", "Copy this and paste it to your friend."), t);
      sheet("Your link", box);
      t.select();
    }
    sent();
  }
  function seatsFor(roles, seat) { return roles.map((r, i) => (i === seat ? "you" : r === "host" || r === "friend" ? "away" : r)); }
  /** A link has been opened or pasted. purpose: "join" when pasted here, "link" when the page was opened from it (gate hook). */
  async function openLink(text, password, purpose = "join") {
    try {
      const l = readLink(text), mine = linkGames.get(l.id), pass = password ?? mine?.pass ?? "";
      if (l.locked && !pass) return askPassword(text, "", purpose);
      let got;
      try { got = unpackGame(await l.open(pass), [G.game]); } catch (e) { if (e instanceof Refusal && e.code === "password") return askPassword(text, password === undefined ? "The password kept here does not open this link. Either it has another password, or the link was changed." : "That is not the password, or the link was changed.", purpose); throw e; }
      const { match: m, roles, look, needs } = got, link = { id: l.id, roles, pass: l.locked ? pass : "", floor: m.list.length, needs };
      // gate hook: a table outside this page's target opens as a replay to watch; a link game kept here goes on
      const said = linkOpens(target, G.game.id, got, !!mine, purpose);
      if (!said.ok) { closeSheet(); begin(m, seatsFor(roles, -1), null, 0, look, said.why, purpose === "link"); offerApp(gateLine, G.key, text); return undefined; } // openapp hook: the same table in the app, on the website
      if (mine) {
        const old = openSave(mine.save, [G.game]).match, how = compareGames(old, m);
        if (how === "other") throw new Refusal("other", "this link tells the game differently from the one you have, so it was not opened");
        closeSheet();
        if (how === "old") { begin(old, mine.kinds, { ...link, floor: mine.floor }, -1, look); toast("You already have this turn."); return undefined; }
        return begin(m, mine.kinds, link, old.list.length, look);
      }
      return takeSeat(m, link, look);
    } catch (e) {
      if (!(e instanceof Refusal)) throw e;
      return sheet("That link was not opened", el("p", `${e.message[0].toUpperCase()}${e.message.slice(1)}.`));
    }
  }
  function askPassword(text, note, purpose) {
    const box = el("div", undefined, "stack"), f = el("input"), go = el("button", "Open", "main");
    f.type = "password"; f.autocomplete = "off"; f.className = "field"; f.setAttribute("aria-label", "Password");
    go.type = "button"; go.onclick = () => { if (f.value) { closeSheet(); openLink(text, f.value, purpose); } };
    f.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go.click(); } };
    box.append(el("p", note || "This game has a password. Ask whoever sent the link."), f, go);
    sheet("A game with a password", box, "Not now");
    f.focus();
  }
  function takeSeat(m, link, look) {
    dress(look);
    const box = el("div", undefined, "stack"), people = link.roles.map((r, i) => [r, i]).filter(([r]) => r === "host" || r === "friend"), now = m.turn;
    box.append(el("p", now === null ? "This game is over." : `It is round ${m.position.round}, and ${NAMES[now]} is to move. Which seat is yours?`));
    const go = (seat) => { closeSheet(); begin(m, seatsFor(link.roles, seat), link, seat < 0 ? m.list.length : Math.max(0, m.list.length - 14), look); };
    for (const [r, i] of people.sort((a, b) => (b[1] === now) - (a[1] === now))) { const b = el("button", `${NAMES[i]}${r === "host" ? ", who made the game" : ""}`, i === now ? "main" : "quiet"); b.type = "button"; b.prepend(sign(i)); b.onclick = () => go(i); box.append(b); }
    const w = el("button", "Only watch", "quiet"); w.type = "button"; w.onclick = () => go(-1);
    box.append(w);
    sheet(G.title, box, "Not now");
  }
  /** Link play: this game's link, a pasted one, and the games kept here. Shown alone from the title and as a tab of the menu. */
  function linkBox() {
    const box = el("div", undefined, "stack"), t = el("textarea"), go = el("button", "Open the link", "main"), all = linkGames.list(G.key);
    const named = el("label", undefined, "stack");
    named.append(el("span", "A link from a friend"), t);
    t.rows = 3; t.className = "paste"; t.placeholder = "Paste it here";
    // livelink hook: a pasted invitation to play live is kept and a pasted reply handed over, as when the page is opened from one (the app has no address bar)
    go.type = "button"; go.onclick = () => { const v = t.value; closeSheet(); if (!live.arrive(v.slice(Math.max(0, v.indexOf("#"))).trim())) openLink(v); };
    if (T.link && !T.demo) box.append(el("p", ready?.url ? "This game is played by link. Its newest link is ready in the move panel." : "This game is played by link. The move panel offers the link when it is a friend's turn."));
    box.append(el("p", "To start one, choose \"A friend, by link\" for a player. Links hold the whole game. Without a password, anyone who has the link can read it. A friend set on cheating could try a turn more than once, so play with people you trust."), named, go);
    box.append(...live.box()); // livelink hook
    for (const r of all) {
      let m;
      try { m = openSave(r.save, [G.game]).match; } catch { continue; }
      const row = el("div", undefined, "go"), b = el("button", `Round ${m.position.round}, ${m.turn === null ? "over" : r.kinds[m.turn] === "you" ? "your turn" : `waiting for ${NAMES[m.turn]}`}`, "quiet"), x = el("button", "Remove", "quiet");
      b.type = x.type = "button"; b.style.flex = "1";
      b.onclick = () => { closeSheet(); begin(m, r.kinds, { id: r.id, roles: r.roles, pass: r.pass, floor: r.floor }, -1, r.look || LOOK0); };
      x.onclick = () => { if (x.textContent === "Remove") { x.textContent = "Sure?"; return; } linkGames.drop(r.id); row.remove(); };
      row.append(b, x); box.append(row);
    }
    return box;
  }
  const linkSheet = () => sheet("Link games", linkBox(), "Back");
  /** Play out what happened since `from`, then go on. */
  async function catchUp(m, from) {
    const mine = run, all = m.list, show = createMatch(m.game, { seed: m.seed, options: m.options, salts: m.salts }); // livelink hook: salts
    for (const mv of all.slice(0, from)) show.play(mv);
    Object.assign(T, { match: show, busy: true, catching: true });
    G.changed?.(T);
    makeBoard();
    board.show([], true);
    score(); panel(); place();
    skip.hidden = false;
    $("status").textContent = "What has happened";
    for (const mv of all.slice(from)) {
      await sleep(T.catching ? 120 : 0);
      if (mine !== run) return;
      const events = show.play(mv), said = linesOf(events, (e) => G.line(e, show.position));
      if (!T.catching) continue;
      G.seen?.(T, events);
      const words = shownOf(said, (e) => G.quiet?.(T, e)); // p60: log only lines are not shown
      score();
      const took = board.show(G.order(events), false);
      if (words.length) toast(words.slice(0, 2).join(" "), false); // the summary after says it
      await sleep(Math.max(G.pace(show.position) * 0.7, took + 80));
      if (mine !== run) return;
    }
    skip.hidden = true;
    Object.assign(T, { match: m, busy: false, catching: false });
    G.changed?.(T);
    board.show([], true);
    score(); panel(); brief(); herald();
    if (T.match.turn === null) finish();
    next();
  }
  /** why: the gate's line, for a table outside the target, opened as a replay to watch: no seat is yours, and nothing is kept. */
  // rules shelf: an old save or link plays on under its own rules (src/shelf), and the page says so in one line
  const olderLine = el("p", OLDER, "gate-why");
  olderLine.hidden = true;
  news.before(olderLine);
  function begin(m, k, link = null, from = -1, look = T.look, why = "", landOn = false) {
    run++;
    T.look = look;
    T.hurry = false;
    dress(look);
    ready = null;
    skip.hidden = true;
    Object.assign(T, { demo: false, busy: false, catching: false, match: m, kinds: k, link, watching: !!why });
    T.began = Date.now(); // play record hook: the minutes count from here (site/plays.js)
    gateSay(why, landOn); // gate hook: written a moment after, so a screen reader says it
    live.begun(); // livelink hook
    real = null; storyN = 0;
    G.fresh?.(T);
    log = []; keepers = new Set(); land = []; mark = -1; drawn = -1; fell = []; fellAt = []; held = "";
    unbrief();
    $("status").textContent = ""; // nothing said in the last game lingers in this one
    olderLine.hidden = m.game.version === G.game.version;
    $("toast").classList.remove("on");
    const again = createMatch(m.game, { seed: m.seed, options: m.options, salts: m.salts }); // livelink hook: salts
    land.push(tally(again.position));
    m.list.forEach((mv, i) => { if (i === from) mark = log.length; log.push(...again.play(mv).map((e) => G.line(e, again.position)).filter(Boolean)); land.push(tally(again.position)); watch(again.position, i + 1); });
    if (mark < 0) mark = log.length;
    document.body.classList.remove("menu");
    $("title").hidden = true;
    for (const id of ["bar", "seats", "act"]) $(id).hidden = false;
    keep();
    if (from >= 0 && from < m.list.length) { catchUp(m, from); return; }
    G.changed?.(T);
    makeBoard();
    settle(T); // p60: points shown after a move count from here (after Take back too)
    score(); panel(); place();
    board.show([], true);
    keep();
    herald();
    next();
  }
  /** The options the title screen stands at. */
  function chosen(all = false) {
    const o = { style: setup.style === "coda" ? "classic" : setup.style, seats: setup.seats, ...(setup.rounds ? { rounds: setup.rounds } : {}) };
    for (const c of G.choices || []) if (!c.local && offer().choice(c.key) && (!c.only || c.only.includes(o.style))) o[c.key] = setup.extra[c.key];
    if (setup.style === "custom") for (const c of G.switches) o[c.key] = setup.extra[c.key];
    for (const c of exps()) if (!G.expansionsFor || G.expansionsFor(o.style, setup.extra)) o[c.key] = !!setup.on[c.key];
    if (all) for (const c of G.choices || []) if (c.local) o[c.key] = setup.extra[c.key];
    return o;
  }
  function attract() {
    dress(setup.look);
    run++;
    real = null; storyN = 0; land = [];
    gateSay("");
    olderLine.hidden = true;
    Object.assign(T, { demo: true, busy: false, watching: false, link: null, hurry: false, kinds: Array(Math.max(...many)).fill("easy"), match: createMatch(G.game, { seed: "title " + (run % 9), options: { ...chosen(), seats: Math.max(...many) } }) });
    G.changed?.(T);
    makeBoard();
    board.show([], true);
    next();
  }
  function home() {
    closeSheet();
    document.body.classList.add("menu");
    $("title").hidden = false;
    for (const id of ["bar", "seats", "act"]) $(id).hidden = true;
    $("toast").classList.remove("on");
    resumeButton();
    if (G.quickText && presetKids) presetKids[0].textContent = G.quickText(); // fable first hook: Play's rivals may have changed
    attract();
  }
  /** The end: the winner large, every player's place and figures, land over time, and the next step in fixed places. Win and loss share one layout. */
  function finish() {
    const body = el("div"), c = el("canvas"), p = T.match.position, n = G.landOf(p), r = T.match.result, names = p.names; // a real-time map names its own nations
    const mine = (s) => (p.human !== undefined ? s === p.human : T.kinds[s] === "you"), people = T.kinds.includes("you"), lost = people && !r.winners.some(mine);
    const nameOf = (s) => (names ? names[s] : NAMES[s]), signed = (s) => !names || mine(s), last = p.rounds ? Math.min(p.round, p.rounds) : p.round, rounds = !G.roundText?.(p);
    sfx(lost ? "lose" : "win");
    recordPlay(tableEnd(G, T, { people, lost, began: T.began }), { b: bridge }); // play record hook: kept on this computer, never sent
    // land over time, each band marked with its emblem and name where it is widest, so the colours are not needed to read it
    c.id = "chart"; c.width = 880; c.height = 280;
    const x = c.getContext("2d"), px = (i) => (land.length < 2 ? 0 : (i / (land.length - 1)) * c.width), py = (v) => c.height - (v / n) * c.height;
    // only the seats that played: the list is cut to them, whatever was kept before the game began
    const seats = names ? names.length : T.kinds.length, played = land.map((l) => l.slice(0, seats));
    let base = played.map(() => 0);
    const marks = played[0].map((_, s) => {
      const up = played.map((l, i) => base[i] + l[s]), wide = up.reduce((b, v, i) => (v - base[i] > up[b] - base[b] ? i : b), 0);
      x.beginPath(); up.forEach((v, i) => (i ? x.lineTo(px(i), py(v)) : x.moveTo(px(i), py(v)))); for (let i = land.length - 1; i >= 0; i--) x.lineTo(px(i), py(base[i])); x.closePath();
      x.fillStyle = `rgb(${RGB[s]})`; x.fill(); x.strokeStyle = "#0d1623"; x.lineWidth = 2; x.stroke();
      const mark = { s, at: Math.min(c.width - 150, Math.max(8, px(wide) - 40)), y: (py(up[wide]) + py(base[wide])) / 2, room: py(base[wide]) - py(up[wide]) };
      base = up;
      return mark;
    });
    x.font = '22px "Tent Roman", Palatino, Georgia, serif'; x.textBaseline = "middle";
    for (const m of marks) if (m.room > 26) { x.drawImage(sign(m.s), m.at, m.y - 13, 26, 26); x.fillStyle = inkOf(RGB[m.s]); x.fillText(nameOf(m.s), m.at + 32, m.y + 1); }
    c.setAttribute("role", "img"); c.setAttribute("aria-label", `Land held over the game. At the end: ${tally(p).map((v, s) => `${nameOf(s)} ${v}`).join(", ")}.`);
    // places
    let rows = ranked(Array.from({ length: names ? names.length : T.kinds.length }, (_, s) => ({ seat: s, won: r.winners.includes(s), score: (G.placeOf || G.cellsOf)(p, s), land: G.cellsOf(p, s), fell: fell[s], gone: fellAt[s] }))); // G.placeOf: what places are ranked by, when it is not land
    if (names) rows = rows.filter((w, i) => i < 8 || mine(w.seat));
    rows = rows.map((w) => ({ ...w, name: nameOf(w.seat), figures: [[G.unit || "Land", w.land], ...(G.figures?.(T, w.seat) || G.stats(p, w.seat)), ...(rounds ? [["Rounds", w.fell ?? last]] : [])] }));
    const scroll = el("div", undefined, "ranks"), table = el("table"), head = el("tr");
    head.append(...["Place", "Player", ...rows[0].figures.map(([k]) => k)].map((t) => { const th = el("th", t); th.scope = "col"; return th; }));
    table.append(head, ...rows.map((w) => {
      const tr = el("tr", undefined, w.won ? "won" : ""), who = el("th");
      who.scope = "row";
      if (signed(w.seat)) who.append(sign(w.seat));
      who.append(w.name, ...(mine(w.seat) && T.solo() && !names ? [el("small", " (you)")] : []));
      tr.append(el("td", String(w.place)), who, ...w.figures.map(([, v]) => el("td", String(v))));
      return tr;
    }));
    table.setAttribute("aria-label", "Places");
    scroll.append(table);
    // the winner, large
    const hero = el("div", undefined, "hero"), arms = el("div", undefined, "arms"), words = el("div");
    arms.append(...r.winners.filter(signed).slice(0, 3).map((s) => sign(s)));
    const why = String(r.why || "played to the end");
    words.append(el("b", r.winners.map(nameOf).join(" and ")), el("p", ending()), el("p", G.summary?.(T) || (r.winners.length > 1 ? `They ${why}.` : `${why[0].toUpperCase()}${why.slice(1)}, in ${last} round${last === 1 ? "" : "s"}.`)));
    hero.append(arms, words);
    // what next: the same three in the same places every time, then two smaller ones
    const go = el("div", undefined, "go ends"), all = el("a", "All games", "quiet"), change = el("button", "Change setup", "quiet"), again = el("button", "Rematch", "main");
    const minor = el("div", undefined, "go minor"), look = el("button", "See the board", "text"), steps = el("button", "Step through the game", "text"), copyIt = el("button", "Copy result", "text"), text = resultText(G.title, rows);
    all.href = homeHref(); // words hook: the app's Home, or the website's front page
    change.type = again.type = look.type = steps.type = copyIt.type = "button";
    steps.onclick = () => { closeSheet(); panel(); moment(0); storyRange.focus(); };
    again.onclick = () => { closeSheet(); restart(); };
    change.onclick = () => { home(); $("own").open = true; };
    look.onclick = closeSheet;
    copyIt.onclick = async () => { try { await navigator.clipboard.writeText(text); copyIt.textContent = "Copied"; } catch { toast(text); } };
    const onward = G.next?.(T); // a ladder's next step takes the main button's place
    if (onward) { again.textContent = onward.label; again.onclick = () => { closeSheet(); onward.go(); }; }
    go.append(all, change, again); minor.append(look, ...(T.match.list.length ? [steps] : []), copyIt);
    body.append(hero, scroll, c, ...[G.report?.(T)].filter(Boolean), go, minor); // G.report: the figures a game adds to the end
    sheet(lost ? "Defeat" : people ? "Victory" : "The end", body, null, `end ${lost ? "lose" : "win"}`);
    hail(hero, lost || !people ? [] : r.winners.map((s) => (names ? [212, 146, 0] : RGB[s]))); // motion hook: the moment of a win
    again.focus();
  }
  /** Show the finished game after its first n moves; n at the last move is the end itself. The match keeps every position, so the rules are not asked again. */
  let storyN = 0;
  function moment(n) {
    const m = real || T.match;
    if (!m || T.demo || m.turn !== null) return;
    n = Math.max(0, Math.min(storyN, Math.round(n) || 0));
    storyRange.value = String(n);
    if (n === storyN) { T.match = m; real = null; } else { const p = m.at(n); real = m; T.match = Object.create(m, { position: { get: () => p } }); }
    G.changed?.(T);
    board.show([], true);
    score();
    const p = T.match.position, when = G.roundText?.(p) || `Round ${p.round}`;
    storyAt.textContent = n === storyN ? `The end, after ${storyN} move${storyN === 1 ? "" : "s"}.` : n ? `Move ${n} of ${storyN}. ${when}.` : `The start. ${when}.`;
  }
  const seed = () => [...crypto.getRandomValues(new Uint32Array(2))].map((v) => v.toString(36)).join("");
  // gate hook: Play again is a new game; a replay outside the target cannot be played again here
  const restart = () => { const said = may(T.match.options, { purpose: "new", mode: T.link ? "link" : "bots" }); if (T.watching || !said.ok) { refuse(said.why || WHY); return; } begin(createMatch(G.game, { seed: seed(), options: T.match.options }), [...T.kinds], T.link ? { id: newId(), roles: T.kinds.map((x) => (x === "you" ? "host" : x === "away" ? "friend" : x)), pass: T.link.pass, floor: 0 } : null); };
  const floor = () => (T.link ? T.link.floor : 0);
  // take back stops where hidden things were seen: a roll, a draw or a steal, and any other seat's move (a bot's turn), so it never shows what is coming
  const undoable = () => (T.catching || T.busy || T.demo || realtime() || !T.match || T.live.on() ? "none" : takeBack(T.match, T.kinds, floor())); // livelink hook: live moves are final
  const canUndo = () => undoable() === "yes";
  function undo() {
    const why = undoable();
    if (why === "chance") return toast(G.stands || "That move stands: what chance showed in it is not taken back.");
    if (why !== "yes") return toast("Nothing to take back this turn.");
    T.match.undo();
    begin(T.match, T.kinds, T.link);
    toast("Taken back.");
  }
  // ---- restore hook: go back to the start of a round, and the branches kept (site/restore.js). Against bots only. ----
  /** The line a point or a branch is summed up by: the person's land or points, as the end chart counts them. */
  const sumOf = (p) => { const s = p.human ?? Math.max(0, T.kinds.indexOf("you")), c = G.cellsOf(p, s), goal = G.goalOf(p); return `Your ${(G.unit || "Land").toLowerCase()}: ${G.landText ? G.landText(c, goal) : `${c} of ${goal}`}.`; };
  const backOffer = () => (T.match ? offered({ demo: T.demo, watching: T.watching, link: !!T.link, live: T.live.on(), realtime: realtime(), lesson: !!lesson?.owns(), kinds: T.kinds }) : { ok: false, why: "" });
  const inHand = () => real || T.match; // the finished game, while the replay viewer shows an earlier moment of it
  function restoreSheet(at = "") {
    if (!backOffer().ok) return;
    const m = inHand(), again = (id) => { keep(); restoreSheet(id); };
    sheet("Go back", restoreView({ el, m, kinds: T.kinds, sum: sumOf, back: askBack, to: toBranch, named: (id, v) => { renameBranch(m, id, v); again(`branch-name-${id}`); toast("Renamed."); }, pinned: (id, on) => { pinBranch(m, id, on); again(`branch-pin-${id}`); toast(on ? "Pinned." : "Unpinned."); } }), "Close", "wide");
    if (at) $(at)?.focus({ preventScroll: true });
  }
  /** Asked once, in the sheet; the line left stays as a branch. */
  function askBack(pt) {
    const m = inHand(), cost = costOf(m);
    if (cost.why) { toast(cost.why); return; }
    const box = el("div", undefined, "stack"), go = el("button", "Go back", "main");
    go.type = "button";
    go.onclick = () => {
      const r = goBack(m, pt.n, sumOf);
      if (!r.match) { toast(r.why); return; }
      closeSheet();
      begin(r.match, [...T.kinds], null, -1, T.look);
      toast(`Back at round ${pt.round}, on ${branchName(r.match)}.${r.dropped ? ` ${r.dropped} was dropped.` : ""}`);
    };
    box.append(el("p", `Go back to the start of round ${pt.round}? ${sumOf(pt.p)} This game stays as a branch you can return to.${cost.name ? ` ${cost.name} will be dropped: ${BRANCHES} branches at most. Pin it to keep it.` : ""}`), go);
    sheet(`Go back to round ${pt.round}?`, box, "Not now");
    go.focus();
  }
  function toBranch(id) {
    const r = switchTo(inHand(), id, sumOf);
    if (!r.match) { toast(r.why); return; }
    closeSheet();
    begin(r.match, [...T.kinds], null, -1, T.look);
    toast(`Now on ${branchName(r.match)}, round ${r.match.position.round}.`);
  }
  function save() {
    saveTo("table", SAVE_NAMES.table(G.key, T.match.list.length), saveWith(real || T.match), toast); // restore hook: with its branches
  }
  function showLog() { const o = el("ol"); o.id = "log"; o.reversed = true; o.append(...log.slice().reverse().map((t) => el("li", t))); sheet("What happened", log.length ? o : el("p", "Nothing yet."), "Close", "paper"); }
  function rules() {
    const u = el("ul"), kin = G.family || familyLine(G.key);
    const classic = T.demo ? setup.style === "classic" : T.match.position.classic, caption = classic ? inspiredCaption(G.key) : "";
    u.append(...(caption ? [plain("li", caption, "test-caption")] : []), ...G.rules(classic, T.demo ? null : T.match.position).map((t) => (attribution(t) ? plain("li", t) : el("li", t)))); // skins hook: the attribution lines stay as written; test hook: the inspiration, named once
    sheet("How to play", withOldNote(kin ? (() => { const box = el("div"); box.append(u, el("p", kin, "about")); return box; })() : u, T.demo ? null : T.match.game, G.game), "Close", "paper"); // rules shelf: a note atop an older game's help
  }
  /** One menu, the same in every table game: Game, Settings, Link play, About. */
  /** Guard 7 (unified-ui.md 3.6): the Settings tab draws in Clear on the page's ground, so the way back is never lost. */
  function clearSettings() {
    if (!$("sheet").open || !$("sheet-body").contains(menuBox)) return;
    if (tab === "settings" && tableLook.active) paintClearSheet($("sheet"), tableLook.state); else unpaintClearSheet($("sheet"));
  }
  function menu(at = tab) {
    tab = at;
    if (!$("sheet").open || !$("sheet-body").contains(menuBox)) sheet(G.title, menuBox, T.demo ? "Close" : "Resume", "wide tabbed");
    radio(tabs, [["game", "Game"], ["settings", "Settings"], ...(G.links === false ? [] : [["link", "Link play"]]), ["about", "About"]].map(([value, label]) => ({ value, label })), tab, menu, true); // links hook
    for (const b of tabs.children) b.setAttribute("aria-controls", pane.id);
    pane.setAttribute("aria-label", tabs.querySelector("[aria-selected=true]").textContent);
    pane.replaceChildren({ game: gameTab, settings: settingsTab, link: linkBox, about: aboutTab }[tab]());
    clearSettings();
  }
  function gameTab() {
    const box = el("div", undefined, "stack"), add = (t, f, cls = "quiet") => { const b = el("button", t, cls); b.type = "button"; b.onclick = () => { closeSheet(); f(); }; box.append(b); return b; };
    // starting again or leaving loses the game in play: the first press asks, the second does it
    const sure = (t, f) => { const b = add(t, f, "quiet danger"), go = b.onclick; b.onclick = () => { if (b.dataset.armed) go(); else { b.dataset.armed = "1"; b.textContent = `${t}: press again to be sure`; } }; };
    add("How to play", rules);
    if (lesson) add("Teach me again", lesson.start);
    if (T.demo) { add("Community shelf", shelf); return box; } // shelf hook
    add("What happened so far", showLog);
    if (G.listing) add("The board as a list", () => {
      const { head, rows } = G.listing(T), box = el("div", undefined, "ranks"), t = el("table"), tr = (cells, tag) => { const r = el("tr"); r.append(...cells.map((c) => el(tag, String(c)))); return r; };
      t.append(tr(head, "th"), ...rows.map((r) => tr(r, "td"))); box.append(t);
      sheet("The board as a list", box, "Close", "paper");
    });
    if (G.more) add(G.more.label, () => sheet(G.more.label, G.more.body(T)));
    if (!realtime()) add("Take back your last move", undo).disabled = !canUndo();
    const goes = backOffer(); // restore hook: against bots only; else one line says why
    if (goes.ok) add("Go back to a round", () => restoreSheet()); else if (goes.why) box.append(el("p", goes.why, "about"));
    add("Save to a file", save);
    add("Community shelf", shelf); // shelf hook
    if (T.match.list.length) add("Share to the shelf", share); // shelf hook
    box.append(el("p", SAVED(), "about"), el("hr"));
    sure("Start again with the same players", restart);
    sure("Leave to the title", home);
    return box;
  }
  /** skins hook: the current skin on the board and page now: its look once, its pieces, its words. */
  function wearNow() { tableLook.recloth(); const st = wearSkin(board?.styles); if (st) board.setStyle(st); board?.setPieces?.(skinPieces()); dress(); board?.recolour?.(); board?.show([], true); if (T.match && !T.demo) { relog(); score(); panel(); if (briefed() && since) brief(since); } else titleCard(); }
  let skinEdit = null; // the editor is kept across redraws of this tab, so its draft and status stay
  /** Each setting is kept in this browser (or the app) and takes effect at once. */
  function settingsTab() {
    const box = el("div", undefined, "set"), vol = el("input"), volLine = el("label", undefined, "line");
    const row = (label, get, set, items) => {
      const line = el("div", undefined, "line"), host = el("div", undefined, "pick small");
      host.setAttribute("role", "radiogroup"); host.setAttribute("aria-label", skinned(label));
      const draw = () => radio(host, items.map(([value, text]) => ({ value, label: text })), get(), (v) => { set(v); draw(); });
      draw();
      line.append(el("span", label), host);
      box.append(line);
    };
    const bind = (k) => [() => settings[k], (v) => { settings[k] = v; saveSettings(); apply(); }];
    const [soundGet, soundSet] = bind("sound");
    row("Sound", soundGet, (v) => { soundSet(v); vol.disabled = v !== "on"; if (v === "on") { wake(); setTimeout(() => sfx("turn"), 60); } }, CHOICES.sound);
    Object.assign(vol, { type: "range", min: "0", max: "100", step: "5", value: String(settings.volume), disabled: settings.sound !== "on" });
    vol.oninput = () => { settings.volume = Number(vol.value); vol.setAttribute("aria-valuetext", `${vol.value} in 100`); saveSettings(); };
    vol.onchange = () => { wake(); sfx("tick"); };
    volLine.append(el("span", "Volume"), vol);
    box.append(volLine);
    const clock = !T.demo && realtime(); // a game on a clock has no bots' turns to wait for, and no turn to end or take back
    if (!clock) row("Bot speed", ...bind("speed"), CHOICES.speed);
    row("Motion", ...bind("motion"), CHOICES.motion);
    if (board?.looks.length) row("Board look", () => board.look, (v) => { store(LOOK, v); board.setLook(v); }, board.looks);
    if (board?.qualities?.length) row("Render quality", () => board.quality, (v) => board.setQuality(v), board.qualities); // tier hook (src/map/tier.js): High in the app only
    const reseat = () => { dress(); board?.recolour?.(); board?.show([], true); if (T.match && !T.demo) { relog(); score(); panel(); if (briefed() && since) brief(since); } }; // styles hook: seat colours follow the style until chosen; p49: every name on the page follows
    if (board?.styles?.length) row("Board style", () => board.style, (v) => { board.setStyle(v); reseat(); }, board.styles); // 3D hook: styles are data (src/map/style.js)
    // skins hook: Words and look (src/skins/skins.js). Traditional (for testing) shows only with a test flag, and wears its own
    // style pack where this board has it; otherwise the look stays. The rules, saves and links never change with it.
    const skins = skinsShown();
    if (skins.length > 1) {
      row("Words and look", () => currentSkin().id, (v) => { setSkin(v); wearNow(); }, skins.map((k) => [k.id, k.name]));
      box.append(el("p", "Only the words and the look change. The rules, saves, links and replays are the same in every choice.", "about"));
    }
    for (const s of G.settings || []) { row(s.label, s.get, s.set, s.values); if (s.note) box.append(el("p", s.note, "about")); } // era hook: a game's own looks (Banners' era)
    row("Seat colours", () => seatSet(read(SEATS_KEY), read(STYLE_KEY)), (v) => { store(SEATS_KEY, v); reseat(); }, Object.entries(SEATS).map(([k, v]) => [k, v.name]));
    row("Letter keys", ...bind("keys"), CHOICES.keys);
    box.append(el("p", clock ? "This game's letter keys are in How to play. Off leaves Tab, arrows, Enter and Escape." : "E ends the turn (press twice), U takes back, and each game has a few more. Off leaves Tab, arrows, Enter and Escape.", "about"));
    row("Seat patterns", ...bind("patterns"), CHOICES.patterns);
    box.append(el("p", "Patterns show on the board and the score bar.", "about"));
    row("Text size", ...bind("text"), CHOICES.text);
    row("Panel", ...bind("panel"), CHOICES.panel);
    box.append(el("p", "Board first gives the board most of a wide window. The move is a drawer at the right edge, and the log opens from its line at the top. Classic panel puts the seats and the move in columns beside the board.", "about"));
    // daylight or lamplight, kept in this browser for every table game (the front page has one dark blue)
    // look hook: while a look is on (the app), its ground decides light or dark, and the cloth may follow it
    if (tableLook.active && board?.styles?.length && currentSkin().id === "ours") {
      row("Table cloth", () => tableLook.cloth, (v) => tableLook.setCloth(v), CLOTHS);
      box.append(el("p", "Follows the look gives the cloth and the rule round the board the look's ground and line. Nothing else on the board changes.", "about"));
    }
    // stage hook: a game alone on a clock pauses while the launcher's menus are open, unless the player lets it run on
    if (onTheStage() && realtime()) row("Clock in the menus", () => menusClock(), (v) => { setMenusClock(v); toStage(); }, MENUS_CLOCK);
    if (!tableLook.active) row("Light", () => read(THEME) || "system", (v) => { store(THEME, v === "system" ? null : v); if (v === "system") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = v; }, [["system", "Follow the system"], ["light", "Daylight"], ["dark", "Lamplight"]]);
    box.append(el("hr"), ...exportPart(document, toast)); // carry hook
    // skins hook: a small Testing switch at the very bottom, only in a browser that was once given ?test=1 (site/words.js).
    // It turns the test flag on or off here, so Words and look can offer Traditional (for testing) without the address.
    if (testSeen()) {
      row("Testing", () => (testSkins() ? "on" : "off"), (v) => {
        setTestFlag(v === "on");
        reseat(); if (T.match && !T.demo) panel(); else titleCard();
        const fresh = settingsTab(); box.replaceWith(fresh);
        fresh.querySelector('[aria-label="Testing"] [aria-checked="true"]')?.focus();
      }, [["off", "Off"], ["on", "On"]]);
      box.append(el("p", "Test choices, such as the Traditional words and look. Nothing here changes the rules.", "about"));
    }
    // skins hook: Make my own words (site/skinedit.js), a test choice like the Traditional skin. A saved skin is chosen at once,
    // and this tab is drawn again so Words and look offers it; the editor keeps its place and focus.
    if (testSkins()) {
      skinEdit ||= skinEditor(document, { bridge, onSaved: () => {
        wearNow();
        const at = document.activeElement, fresh = settingsTab();
        box.replaceWith(fresh);
        if (at && skinEdit.contains(at)) at.focus();
      } });
      box.append(el("hr"), skinEdit);
    }
    return box;
  }
  function aboutTab() {
    const box = el("div", undefined, "stack") /* skins hook: the about words stay as written */, src = el("a", "Read the source code"), where = plain("p", /^https:\/\//.test(SOURCE_URL) ? undefined : "The source address is not set in this copy yet.");
    src.href = SOURCE_URL;
    box.append(
      plain("p", `${G.title}, one of the table games of ${wording().brand}, made by Arnote Studios. Version ${VERSION}, build ${BUILD}.`),
      ...(G.family || familyLine(G.key) ? [plain("p", G.family || familyLine(G.key))] : []),
      where,
      plain("p", "Free software under the GNU Affero General Public License, version 3 or later (AGPL-3.0-or-later): you may read, change and share it, and a changed copy that others use over a network must offer them its source."),
      plain("p", "© 2026 Ada Arnote, Arnote Studios."),
      plain("p", "Credits: the rules, maps, emblems and sounds are the project's own work, and so are the pieces made in code; the sounds are made in code as the game runs. The coastlines are drawn from Natural Earth, which is in the public domain. Anything borrowed is listed with its licence in CREDITS.csv, ADAPTED.csv and NOTICES.md beside the source."),
      shelfCredits(), // figures hook: the sculpted pieces' credit lines
    );
    if (/^https:\/\//.test(SOURCE_URL)) where.append(src);
    return box;
  }
  function titleCard() {
    // gate hook: only the sets the target offers; a set it does not offer gives way to the first one it does
    const sets = Object.keys(STYLES).filter((k) => G.about[k] && offer().set(k)), none = offer().none;
    if (!sets.includes(setup.style) && sets.some((k) => k !== "coda")) setup.style = sets.find((k) => k !== "coda");
    const counts = G.seatsOf?.(setup.style) || many; // seats hook: a game whose rule sets seat different counts (Envoy Ensemble: seven only in Traditional)
    if (!counts.includes(setup.seats)) setup.seats = counts.includes(G.normal) ? G.normal : counts[0];
    radio($("count"), counts.map((n) => ({ value: n, label: String(n) })), setup.seats, (v) => { setup.seats = v; titleCard(); });
    radio($("style"), Object.entries(STYLES).filter(([k]) => sets.includes(k)).map(([value, label]) => ({ value, label, own: true, note: value === "coda" ? "coming soon" : undefined, soon: value === "coda" })), setup.style, (v) => { if (v === setup.style) return; setup.style = v; titleCard(); if (v !== "coda") attract(); });
    const soon = setup.style === "coda";
    for (const t of document.querySelectorAll("#title .tag")) { t.dataset.own ??= t.textContent; t.textContent = skinned(t.dataset.own); } // skins hook: the line under the title in the skin's words
    const caption = !none && setup.style === "classic" ? inspiredCaption(G.key) : "";
    $("about").replaceChildren(...(none ? [WHY] : (setup.style === "coda" ? CAMPAIGNS : G.about[setup.style]).split("\n")).map((x) => (attribution(x) ? plain("span", x) : el("span", x))), ...(caption ? [plain("span", caption, "test-caption")] : [])); // skins hook: the "inspired by" and "not affiliated" lines stay as written, the rest in the skin's words; test hook: the inspiration, named once. gate hook: a game the target leaves out says why
    for (const id of ["count", "who"]) $(id).closest(".line, ul").hidden = soon || none || !!G.alone?.(setup.style, setup.extra);
    // gate hook: a game the target leaves out keeps Play in reach, marked unavailable, and says why under it
    if (none) { $("quick").setAttribute("aria-disabled", "true"); $("quick").setAttribute("aria-describedby", "preset"); } else { $("quick").removeAttribute("aria-disabled"); $("quick").removeAttribute("aria-describedby"); }
    if (presetKids) $("preset").replaceChildren(...(none ? [el("span", WHY)] : $("own").open ? [el("span", OWN)] : presetKids));
    $("start").disabled = soon || none;
    $("start").textContent = soon ? "Coming soon" : "Begin";
    $("length-line").hidden = setup.style !== "ours" || !G.lengths.length;
    const pickOf = (c) => { const line = el("label", undefined, "line"), k = el("select"); k.append(...c.values.map(([v, t]) => new Option(skinned(t), String(v)))); /* skins hook: switch and choice options in the skin's words */ k.value = String(c.get ? c.get() : setup.extra[c.key]); k.name = c.key; k.onchange = () => { setup.extra[c.key] = c.values.find(([v]) => String(v) === k.value)[0]; c.set?.(setup.extra[c.key]); titleCard(); more.querySelector(`select[name="${c.key}"]`)?.focus(); if (!c.set) attract(); }; /* era hook: a choice the game keeps itself (get, set) changes the looks, not the game in view */ line.append(el("span", c.label), k); if (!c.note) return line; /* a choice may say what its value means, under it (inch: the rivals' handicaps) */ const says = el("p", c.note(setup.extra[c.key], setup.style, setup.extra), "about"); says.id = `choice-${c.key}`; k.setAttribute("aria-describedby", says.id); const both = el("div"); both.append(line, says); return both; };
    more.replaceChildren(...(soon || none ? [] : (G.choices || []).filter((c) => offer().choice(c.key) && (!c.only || c.only.includes(setup.style)) && (!c.when || c.when(setup.style, setup.extra))).map(pickOf)));
    if (setup.style === "custom" && G.presets) more.append(...G.presets.map((q) => { const b = el("button", undefined, "ghost"); b.type = "button"; b.textContent = q.label; b.title = q.note || ""; b.onclick = () => { Object.assign(setup.extra, q.set); titleCard(); }; return b; }));
    if (setup.style === "custom") more.append(...G.switches.map(pickOf));
    if (exps().length && !soon && !none && (!G.expansionsFor || G.expansionsFor(setup.style, setup.extra))) {
      // each expansion says what it adds under its own switch, on a phone too (it was only a tooltip) (shell p10)
      const box = el("div", undefined, "exps");
      box.setAttribute("role", "group");
      box.setAttribute("aria-label", "Expansions");
      box.append(...exps().map((c) => {
        const row = el("div", undefined, "exp"), b = el("button", c.label, "plain"), says = el("p", c.note + (c.warn?.(setup) ? ` ${c.warn(setup)}` : ""), "about");
        b.type = "button"; says.id = `exp-${c.key}`;
        b.setAttribute("aria-pressed", String(!!setup.on[c.key])); b.setAttribute("aria-describedby", says.id);
        b.onclick = () => { setup.on[c.key] = !setup.on[c.key]; titleCard(); more.querySelector(`#exp-${c.key}`)?.previousSibling?.focus(); };
        row.append(b, says);
        return row;
      }));
      more.append(el("span", "Expansions", "head"), box);
    }
    radio($("length"), G.lengths.map(([value, label]) => ({ value, label })), setup.rounds, (v) => { setup.rounds = v; titleCard(); });
    $("who").replaceChildren(...Array.from({ length: setup.seats }, (_, s) => {
      const li = el("li"), k = el("select");
      k.append(...KINDS.filter(([v]) => (v !== "hard" || G.hard) && (v !== "master" || G.master) && (v !== "away" || G.links !== false)).map(([v, t]) => new Option(t, v))); // a hard bot only where the game has one; links hook: no friend by link where links: false; stacking hook: master
      k.value = setup.who[s];
      k.setAttribute("aria-label", NAMES[s]);
      k.onchange = () => { setup.who[s] = k.value; passLine(); };
      const wear = el("button", undefined, "wear");
      wear.type = "button";
      wear.setAttribute("aria-label", `${NAMES[s]}: choose a colour and an icon`);
      wear.append(sign(s), el("b", NAMES[s]));
      wear.onclick = () => wardrobe(s);
      li.append(wear, k);
      return li;
    }));
    passLine();
  }
  /** Choose what a seat wears. Taking another seat's colour swaps the two. */
  function wardrobe(s) {
    const box = el("div"), draw = () => {
      const list = (name, n, at, show) => {
        const row = el("div", undefined, "wear-row");
        row.setAttribute("role", "group"); row.setAttribute("aria-label", name);
        for (let v = 0; v < n; v++) {
          const b = el("button"), other = setup.look.findIndex((x, i) => i !== s && i < setup.seats && x[at] === v);
          b.type = "button"; b.title = show(v)[1]; b.setAttribute("aria-label", show(v)[1]); b.setAttribute("aria-pressed", String(setup.look[s][at] === v));
          b.append(show(v)[0]);
          b.onclick = () => { if (at === 0) { const held = setup.look.findIndex((x, i) => i !== s && x[0] === v); if (held >= 0) setup.look[held][0] = setup.look[s][0]; } setup.look[s][at] = v; dress(setup.look); draw(); titleCard(); board.show([], true); };
          if (other >= 0 && at === 0) b.append(el("small", String(other + 1)));
          row.append(b);
        }
        return row;
      };
      const set = seatsOf(read(SEATS_KEY), read(STYLE_KEY)) && SEATS[seatSet(read(SEATS_KEY), read(STYLE_KEY))].name; // styles hook
      box.replaceChildren(...(set ? [el("p", `Seat colours are set to ${set} in Settings, so the seats wear that set in order. Your colour here comes back with Standard.`, "about")] : []), el("p", "Colour"), list("Colour", COLOURS.length, 0, (v) => [sign(0, COLOURS[v][1], setup.look[s][1]), COLOURS[v][0]]), el("p", "Icon"), list("Icon", EMBLEMS.length, 1, (v) => [sign(0, COLOURS[setup.look[s][0]][1], v), EMBLEMS[v][0]]));
    };
    draw();
    sheet(`Player ${s + 1}`, box, "Done");
  }
  function passLine() {
    const on = setup.who.slice(0, setup.seats).includes("away");
    pass.hidden = !on || !canLock();
    $("start").disabled = setup.style === "coda" || offer().none || (on && !setup.who.slice(0, setup.seats).includes("you"));
  }
  function kept() {
    try {
      const s = JSON.parse(read(KEY) || "null");
      if (!s) return null;
      const { match: m } = openSave(s.save, [G.game]);
      if (s.branches) adopt(m, s.branches); // restore hook: the branches kept with it
      // one kind a seat; a game that names its own players (real time: you, and nations the rules play) keeps as many as it named
      const seats = G.kindsOf?.(m.options)?.length ?? m.options.seats, fits = realtime(m.position) ? s.kinds?.length >= 1 : s.kinds?.length === seats;
      return Array.isArray(s.kinds) && fits && s.kinds.every((k) => k !== "away" && Object.hasOwn(WORDS, k)) ? { m, kinds: s.kinds, look: s.look || LOOK0 } : null;
    } catch { return null; }
  }
  // G.continueText: a game's own words for the button (Inch's real time says it comes back paused)
  const resumeButton = () => { const k = kept(), when = k && G.roundText?.(k.m.position); $("resume").hidden = !k; if (k) $("resume").textContent = G.continueText?.(k.m.position) || (when ? `Continue: ${when}` : `Continue, round ${k.m.position.round}`); };

  // gate hook: a new game, from Begin and from Play. The setup offers only what the target offers, so this refuses only what slipped past it.
  const launch = (o, all, who, words = "") => { const said = may(o, { purpose: "new", mode: who.includes("away") ? "link" : "bots" }); if (!said.ok) { refuse(said.why); return; } begin(createMatch(G.game, { seed: G.seedOf?.(all) || seed(), options: o }), who, who.includes("away") ? { id: newId(), roles: who.map((k) => (k === "you" ? "host" : k === "away" ? "friend" : k)), pass: canLock() ? words : "", floor: 0 } : null, -1, setup.look.map((x) => [...x])); };
  /** This browser keeps one game in progress. Starting another over it is asked first, in the page, and the old one can be gone back to. */
  function replacing(go, what = "A new game") {
    const k = kept();
    if (!k) { go(); return; }
    const box = el("div", undefined, "stack"), back = el("button", "Continue that game", "main"), fresh = el("button", `${what === "A new game" ? "Start the new game" : "Open the saved game"}`, "quiet danger"), when = G.roundText?.(k.m.position) || `Round ${k.m.position.round}`;
    back.type = fresh.type = "button";
    back.onclick = () => { closeSheet(); begin(k.m, k.kinds, null, -1, k.look); };
    fresh.onclick = () => { closeSheet(); go(); };
    box.append(el("p", `You have a game in progress: ${when}. ${wording().keeper} keeps one game at a time, so ${what.toLowerCase()} takes its place and that game is lost.`), back, fresh);
    sheet("Replace your game?", box, "Back");
    back.focus();
  }
  $("start").onclick = () => { const who = G.kindsOf?.(chosen()) || setup.who.slice(0, setup.seats), go = () => launch(chosen(), chosen(true), who, passField.value.trim()); if (who.includes("away")) go(); else replacing(go); }; // a game by link is kept apart
  // Play: one press starts a short game, you against bots, on the game's own preset (G.quick) or Traditional at the fewest seats and the shortest length
  const quick = { style: "classic", seats: Math.min(...many), ...(G.lengths[0] ? { rounds: G.lengths[0][0] } : {}), ...G.quick }, them = (G.kindsOf?.(quick) || Array(quick.seats)).length - 1;
  const fast = () => launch(quick, quick, G.kindsOf?.(quick) || G.quickKinds?.() || ["you", ...Array(them).fill("normal")]); // fable first hook: a game may name Play's rivals
  // the guided first game (coach.js), when the game has one: offered on the title card, at the first Play, and in the menu
  const lesson = G.lesson && coach(T, G.lesson, G.key, () => begin(createMatch(G.game, { seed: G.lesson.seed, options: G.lesson.options }), [...G.lesson.kinds], null, -1, LOOK0.map((x) => [...x])));
  // board first: the lesson's note heads the drawer, so a folded drawer opens while the note shows (not kept: it folds again by hand)
  if (lesson) {
    const noted = new MutationObserver(() => { const note = $("coach"); if (drawerShut && first() && !note.hidden && $("act").contains(note)) { drawerShut = false; place(); folded(); } });
    noted.observe($("coach"), { attributes: true, attributeFilter: ["hidden"] }); noted.observe($("act"), { childList: true }); // shown, or moved into the drawer
  }
  // Play with Choose your own open starts the game chosen there, as Begin does: a choice in view (Rivals: Normal) is never passed over
  $("quick").onclick = () => { if (offer().none) return; if ($("own").open && !$("start").disabled) { $("start").click(); return; } lesson?.first(fast) || replacing(fast); };
  $("own").addEventListener("toggle", () => { if (presetKids && !offer().none) $("preset").replaceChildren(...($("own").open ? [el("span", OWN)] : presetKids)); });
  presetKids = [el("span", G.quickText?.() || `${STYLES[quick.style]} rules, you against ${them || "the"} bot${them === 1 ? "" : "s"}.`)];
  $("preset").replaceChildren(...presetKids);
  // words hook (p21-table): the line that says whose game this is not goes to the page's foot, smaller, and stays in view there
  const legal = [...G.about[quick.style].split("\n").filter((x) => x.startsWith("Not ")), ...(G.inspired?.match(/Not affiliated[^.]*\.(?: Our own[^.]*\.)?/) || [])][0];
  if (legal) { const at = plain("span", legal, "legal"); at.id = "legal"; $("foot").prepend(at); }
  linkButton.onclick = linkSheet;
  sendCopy.onclick = copy;
  sendShare.onclick = async () => { if (ready?.url) try { await navigator.share({ url: ready.url }); sent(); } catch { /* they changed their mind */ } };
  skip.onclick = () => { T.catching = false; };
  // the page's own Continue; Home's Continue in the app comes here too, by #continue (see arrive below). True when the game resumed.
  const resume = () => { const k = kept(); if (!k || !may(k.m.options, { purpose: "continue" }).ok) return false; begin(k.m, k.kinds, null, -1, k.look); return true; }; // gate hook: Continue is always allowed
  $("resume").onclick = resume;
  $("menu").onclick = () => menu("game"); // the menu always opens on its first tab
  setButton.onclick = () => menu("settings");
  // sound wakes on a press that starts a game, or when it is turned on; every button then ticks
  for (const id of ["quick", "start", "resume"]) $(id).addEventListener("click", wake);
  addEventListener("click", (e) => { if (e.target.closest?.("button, a")) sfx("tick"); }, true);
  // the banner goes at any tap or key, which still does what it does
  for (const k of ["pointerdown", "keydown"]) addEventListener(k, () => { if (!banner.hidden) unherald(); }, true);
  // the tray's handle: on a phone it folds the tray; board first, it folds the drawer to a bar along the bottom. Each is kept on its own
  tray.onclick = () => {
    if (first()) { drawerShut = !drawerShut; store("capo-drawer", drawerShut ? "shut" : null); } else { trayShut = !trayShut; store("capo-tray", trayShut ? "shut" : null); }
    place(); folded();
  };
  classes(); folded();
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", apply);
  logs.onclick = showLog;
  list.hidden = listShut;
  fold.onclick = () => { if (first()) { logShut(); return; } listShut = !listShut; store("capo-log", listShut ? "shut" : null); drawn = -1; docked(); place(); };
  /** The handle says what pressing it does. */
  function folded() {
    const bf = first(), s = bf ? drawerShut : trayShut;
    tray.setAttribute("aria-expanded", String(!s));
    tray.setAttribute("aria-label", skinned(bf ? (s ? "Open the move panel" : "Fold the move panel to a bar, to see more of the board") : s ? "Show the whole move panel" : "Fold the move panel, to see more of the board"));
  }
  // board first: the band along the top grows with the seats (larger text, more players), and the board is framed below it
  new ResizeObserver(() => { if (first()) place(); }).observe($("seats"));
  // layout hook (p12-layout): on a phone held upright the sheet keeps a set height (place) and the board does not follow it
  new ResizeObserver(() => { document.body.style.setProperty("--ah", `${$("act").offsetHeight}px`); document.body.style.setProperty("--tray", `${Math.round($("act").getBoundingClientRect().height)}px`); column(); }).observe($("act"));
  // shell hook p10: the bar's foot, so the seats under it follow it down when the round takes two lines at larger text (table.css --bar-b)
  new ResizeObserver(() => { const r = $("bar").getBoundingClientRect(); if (!r.height) return; document.body.style.setProperty("--bar-b", `${Math.round(r.bottom)}px`); place(); }).observe($("bar"));
  $("how").onclick = rules;
  $("review").onclick = () => { $("act").hidden = true; toast("Open the menu to start again."); };
  $("again").onclick = restart;
  $("sheet-close").onclick = closeSheet;
  // a sheet that closes gives the keyboard back to what opened it, or else to the move panel; one opened straight after keeps it waiting
  $("sheet").addEventListener("close", () => {
    if ($("sheet").open) return;
    const o = opener, at = document.activeElement;
    opener = null;
    if (at && at !== document.body) return;
    if (o && o !== document.body && o.isConnected && o.getClientRects().length && !o.disabled) o.focus({ preventScroll: true }); else refocus();
  });
  // a game on a clock is kept every few ticks; leaving the page keeps it to the tick
  addEventListener("pagehide", () => { if (T.match && !T.demo && !T.catching && !T.busy) keep(); });
  $("sheet").onclick = (e) => { if (e.target === $("sheet")) closeSheet(); };
  $("look").onclick = () => menu("settings"); // the looks, all in view, with the other settings
  // desktop hook (p14-open): in the app, this game's saves in the app come first; the file picker is "from elsewhere"
  const ownSave = (e) => e.name.startsWith(`${G.key}-`) && /^\d+$/.test(e.name.slice(G.key.length + 1)); // this game's saves: <key>-<moves>
  $("open").onclick = () => pickSave({ kind: "table", only: ownSave, show: (v) => { sheet("Open a saved game", v); return closeSheet; }, open: (data) => openSaved(JSON.stringify(data)), elsewhere: () => $("file").click() });
  $("file").onchange = async () => {
    const f = $("file").files[0];
    $("file").value = "";
    if (f) openSaved(await f.text());
  };
  // shelf hook: a saved file and a replay from the shelf open the same way; a finished replay is watched, its seats all bots
  function openSaved(text, watch = false) {
    try {
      const { match: m, warning, needs } = openSave(text, [G.game]), kinds = G.kindsOf?.(m.options) || Array.from({ length: m.options.seats }, (_, i) => (i ? "normal" : "you"));
      if (!may(m.options, { needs, purpose: "continue" }).ok) return; // gate hook: a save in any set goes on, so this never stops one
      replacing(() => {
        begin(m, watch && m.turn === null ? kinds.map((k) => (k === "you" ? "normal" : k)) : kinds);
        if (warning) sheet("Opened with a warning", el("p", warning));
      }, "The saved game");
    } catch (e) {
      if (!(e instanceof Refusal)) throw e;
      sheet("That file was not opened", el("p", `${e.message[0].toUpperCase()}${e.message.slice(1)}.`));
    }
  }
  // shelf hook: the shelf's replays of this game, and this game offered as one (site/community.js)
  function shelf() { sheet("Community shelf", shelfView({ game: G.key, version: G.game.version, note: "about", open: (e) => { closeSheet(); openSaved(JSON.stringify(e.data), true); }, share: "Share a game of your own from the menu: Share to the shelf." }), "Close", "wide"); }
  function share() { const m = real || T.match, r = m.result; sheet("Share to the shelf", shareView({ type: "replay", game: G.key, data: JSON.parse(m.save()), result: { moves: m.list.length, winners: r ? r.winners : null }, title: `${G.title}, ${m.list.length} moves`, what: r ? "this game" : "this game so far", note: "about" }), "Close", "wide"); }
  const shelfLink = el("button", "Community shelf", "text"); // shelf hook
  shelfLink.type = "button"; shelfLink.onclick = shelf; $("title").querySelector(".links").append(shelfLink);
  addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (T.demo || $("sheet").open || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input:not([type=range]), select, textarea")) return;
    if (k.length === 1 && settings.keys === "off") return; // single letters only; Enter and Escape stay
    // a game on a clock has no turn to end or take back: its letters are all its own
    const turns = !realtime();
    if (k === "u" && turns) undo();
    else if (k === "e" && turns && T.ready() && performance.now() > sureEnd) { sureEnd = performance.now() + 4000; toast("End your turn? Press E again."); }
    else if (T.ready()) { sureEnd = 0; G.key && G.keys?.(T, k, e); }
  });
  addEventListener("resize", place);
  footer();
  // words hook (p21-table): in the app the title says Overture of Empires and All games goes to the app's Home; on the website, as before
  const brandWords = () => {
    const w = wording(), top = $("title").querySelector(".eyebrow")?.firstChild;
    if (top?.nodeType === 3) top.nodeValue = top.nodeValue.replace(/Overture of Empires(: Capo)?/, w.brand);
    document.title = document.title.replace(/Overture of Empires(: Capo)?$/, w.brand);
    for (const a of $("title").querySelectorAll(".links a")) if (/^(\.\/|\.\.\/site\/|(\.\.\/site\/)?home\.html)$/.test(a.getAttribute("href"))) { if (!a.dataset.web) a.dataset.web = a.getAttribute("href"); a.href = w.app ? w.home : a.dataset.web; }
  };
  brandWords();
  // skins hook: the app says whether it is a test build only now, so a kept test skin is worn and said from here on
  wordingReady().then(() => (testSkins() ? syncSkins(bridge) : 0)).then(() => { brandWords(); const st = board && wearSkin(board.styles); if (currentSkin().id === "ours" && !st) { if (testSkins() && !(T.match && !T.demo)) titleCard(); return; } board?.setPieces?.(skinPieces()); if (st) { board.setStyle(st); dress(); board.recolour?.(); } if (T.match && !T.demo) panel(); else titleCard(); });
  // look hook: a new look repaints the chrome at once; the board is drawn again only when its cloth changed (the switch, off by default)
  let clothWas = tableLook.clothWorn;
  tableLook.on(() => { apply(); clearSettings(); if (tableLook.clothWorn !== clothWas && board?.styles?.length) board.setStyle(board.style); clothWas = tableLook.clothWorn; });
  // stage hook (site/stagelink.js): hidden in the launcher's menus, no board draws (risk R3) and the card hears that a solo clock
  // is held; shown, the boards draw what they were asked to meanwhile; Save and close keeps the game before the page says closed
  onStage((kind) => {
    if (kind === "hidden" || kind === "shown") { hushBoards(kind === "hidden"); toStage(); }
    else if (kind === "close" && T.match && !T.demo && !T.catching && !T.busy) keep();
  });
  apply();
  titleCard();
  resumeButton();
  // desktop hook (p23-resume): #continue resumes the kept game as Continue does, or leaves the title page; it carries no data, so it goes first
  // launcher hook (p64): a game's page in the app opens the lesson (#lesson) or the community shelf (#shelf) at once; neither carries data
  const opened = () => { const h = location.hash; if (h !== "#lesson" && h !== "#shelf") return false; history.replaceState(null, "", location.pathname + location.search); if (h === "#shelf") shelf(); else if (lesson) lesson.start(); return true; };
  const arrive = () => { if (continueHanded({ resume }) !== null) return; if (live.arrive(location.hash)) { history.replaceState(null, "", location.pathname + location.search); return; } if (opened()) return; if (!location.hash.startsWith("#t=")) return; const text = location.hash; history.replaceState(null, "", location.pathname + location.search); openLink(text, undefined, "link"); }; // gate hook: purpose "link" // livelink hook: a reply for live play, or an invitation kept for later
  addEventListener("hashchange", arrive);
  attract();
  arrive();
  // desktop hook (p19-continue): a save handed by the app's home (#open=table/<key>-<moves>.json) opens as the list opens it;
  // other kinds open here only if their module is on this page (legacy.js: campaigns; ledger.js: Inch's record)
  wayIn("table", { only: ownSave, open: (data) => openSaved(JSON.stringify(data)) });
  openHanded({ say: (t) => sheet("That save did not open", el("p", t)) });
  // gate hook: the bridge's own answer; it differs from the first guess only if a shell is there but says it is not the app
  pageTarget().then((t) => { if (t === target) return; target = t; titleCard(); if (T.demo) attract(); });
  return T;
}
