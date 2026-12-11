// SPDX-License-Identifier: AGPL-3.0-or-later
// Capo's game screen: the world map full-screen, a top bar, the dock and the province card, as in the original
// Ancient Kingdom: choose any country and a mode, write actions, jump time, read what happened. The AI proposes
// moves; the rules in src/story/worldrules.js decide which stand, and the map follows.
import { JUMPS, MODES, UNITS, closeTurn, jumpFrom, monthsBetween, newWorldGame, readWorldReply, sieveSaid, turnCode, worldPrompt } from "../src/story/turn.js";
import { APPROACHES, atWar as warNow, attackPlan, commanders, mightOf, placesFor, reviewMoves, treatiesOf, untick, warsOf } from "../src/story/worldrules.js";
import { peaceAnswer, strength, strengthLine, strengthOf, weariness } from "../src/story/war.js";
// story rules 13 (lane A; docs/plans/rules13-api.md): fronts, held land, the war score and peace by terms, with the cap of a third
import { frontsOf, heldList, holderOf, placeWeight } from "../src/story/fronts.js";
import { CAP_WORDS, capTerms, forcedPeace, ruleTerms, termList, termWords, termsText, warScore } from "../src/story/terms.js";
// the words of rules 13's war in the game's era (lane C)
import { answerSentence, frontSentence, heldSentence, postureLabel, scoreSentence, termPhrase, termsClause } from "../src/story/warwords.js";
import { forget, pin } from "../src/story/people.js";
// story rules 11 hook: the Promises tab
import { promiseWords } from "../src/story/promises.js";
import { suggest } from "../src/story/suggest.js";
import { NEED, relOf, relWord, treatyAnswer, treatyName } from "../src/story/relations.js";
// beta-1 review S7: the rules' answers and orders in plain words (src/story/answers.js)
import { answerWords, shownText } from "../src/story/answers.js";
import { factWords, factsOf } from "../src/story/chronicle.js";
import { oddsLine, partsLine } from "../src/story/check.js";
import { crossesLine } from "../src/story/line.js";
import { checkSave as checkSaveOf, convertNote, keptRecords, mendGame, snapGame, takeBack } from "../src/story/saves.js";
import { layPresets, rebase } from "../src/story/overlay.js";
import { CHARACTER, SCENARIOS, SOON, characterPrompt, checkScenario, creditLine, creditWhere, readCharacter, scenarioFrom, scenarioText } from "../src/story/scenarios.js";
import { askPrompt, chatPrompt, councilPrompt, readAsk, readChat, readCouncil, seatsFor, talkLines } from "../src/story/talk.js";
// presets hook: ready-made starts and the worlds they are set on
import { FIRST, KINDS, PRESETS, checkSetting, madeWorld, settingScenario, staged, startOrder, worldKey } from "../src/story/presets.js";
import { loadWorld, ownerColour, unpackWorld, worldMap } from "./worldmap.js";
// 3D hook: what stands on the lit map
import { mapPieces } from "./mappieces.js";
import { aiPanel, ask, connectBox, connected, loadRoute, onHeld, promptLimit, waitBox, watch } from "./ai.js";
// AI desk (lane D, plan 2.6 and ruling 183 (2)): the dated price table, the estimate before a turn, a price of the player's own, the recording switch
import { loadPrices, priceFor, recordingOn, recordingWords, setPrice, setRecording, turnEstimate } from "./ai.js";
// airun hook: this game's AI log, each call counted and how it went (site/airun.js); never a prompt or a key
import { airunHost, logCalls, logOf, logRules } from "./airun.js";
import { DECLINED, MENDS, declined } from "../src/story/airun.js";
// map motion (lane E, capo-improve 3.2): a closed turn told in moments on the map
import { capoMotion } from "./capomotion.js";
import { BUILD, SOURCE_URL, VERSION } from "./config.js";
import { markPage } from "./earlymark.js";
// figures hook
import { shelfCredits } from "./shelf.js";
import { guard } from "./guard.js";
// mcp and plugins hook: orders an AI app proposes through the bridge, and scenario packs (site/aimore.js, src/story/plugins.js)
import { aiHost } from "./aimore.js";
import { SAVE_NAMES, bridge, saveTo, storySaveWords } from "./bridge.js";
import { capoEnd, recordPlay } from "./plays.js";
// session log hook: off unless switched on in For testers; times and fixed names only, kept on this computer (site/sessionlog.js, ruling 173)
import { sessionNoter } from "./sessionlog.js";
import { known as wordsKnown, pick as either, say as said } from "./words.js";
// desktop hook (p14-open): in the app, opening a save lists the app's saves first
import { listable, openHanded, pickSave, wayIn } from "./savelist.js";
// beta-1 review B1: the web's list of saved games, offered before another game takes the kept one's place
import { addSave, listSaves, readSave, removeSave } from "./storysaves.js";
import { checkPack } from "../src/story/plugins.js";
// features hook: the country sheet, crises, ambitions, the Turns tab (site/realm.js)
import { RELATION, backMore, cardExtras, councilMore, demandBox, dimBox, gameMore, keepMore, knownFor, moreSheets, noteOf, notices, realmSheet, turnsTab, viewFill, viewTint, viewsInit } from "./realm.js";
// phase 4 hook: storage that says when it is full (site/keep.js), solo missions (site/missions.js), the accept step and "Fiction" (site/accept.js)
import { keeper } from "./keep.js";
import { fatten, slim } from "../src/story/keep.js";
import { keepMissions, missionBox, missionReports, rosterRows } from "./missions.js";
import { unfit } from "../src/story/roster.js";
import { AI_RULES, acceptStep, accepted, fictionCopy, fictionTag } from "./accept.js";
// carry hook: every game and setting of this site in one file, for the desktop app (site/carry.js)
import { exportPart } from "./carry.js";
// shelf hook: the community shelf, to browse and open scenarios and stories and to share your own (site/community.js, ruling 155)
import { shareView, shelfView } from "./community.js";
import { storyOf } from "../src/story/shelf.js";
// import hook: a scenario from another game's bundle (site/importer.js, src/import/)
import { importView, cameFrom } from "./importer.js";
// keyless hook: the gazette, pressure, war from the card, what treaties do, and the endings (site/keyless.js; cold review 3, fixes 6 to 8)
import { ambitionChip, endings, eventNotice, gazetteView, pledged, pressNotices, treatyMeans, warCard } from "./keyless.js";
// typed hook: with no AI, actions in your own words are read by rule (src/story/typed.js; rules version 8)
import { byRules, takeTyped } from "../src/story/typed.js";
import { theName } from "../src/story/names.js";
// depth hook: with no AI, the council, counsel and chats by rule (src/story/lives.js, src/story/rulestalk.js; rules version 7)
import { rulesAsk, rulesCouncil } from "../src/story/lives.js";
import { rulesChat } from "../src/story/rulestalk.js";
// stage hook (ruling 166.5): Now playing in the desktop app; the card's line, and hidden, shown and close (site/stagelink.js)
import { onStage, stageHidden, tellStage } from "./stagelink.js";
// look hook (ruling 166): in the desktop app the launcher's look draws Capo's bars, sheets and dialogs, never the map (site/tablelook.js)
import { startTableLook } from "./tablelook.js";
// screen hook (capo-improve.md 4 and 1.1): "Needs your answer", the card's line, the map held while hidden, "Who would come" (site/capostage.js)
import { comeNote, comeRow, countWords, holdWhileHidden, needsAnswer, openCount, stageLine, whoWouldCome } from "./capostage.js";
import { callAnswer as rulesCall } from "../src/story/allies.js";
// sheets hook (capo-improve.md 1.2 and 2.6, rulings 180 and 183 (2)): the war sheet, the peace table, the AI desk's estimate and recording switch
import { POSTURES, answerLine, canTake, peaceTable, rules13From, warSheet as warSheetOf, weightLine } from "./caposheets.js";
import { cardOf as eventCardOf, fillCard, seenIn } from "../src/story/events.js";
import { examplesFor, voiceOf } from "../src/story/voice.js";
// branches hook: a restore point each turn, go back, and the branches kept (src/story/branches.js); no AI is called
import { MOST, branchRows, goBack, goBackCost, markTurn, pinBranch, pointsOf, rename, switchTo } from "../src/story/branches.js";
// growth hook (capo-improve.md 1.3 to 1.5, phase 3, lane F): works, forts and Build on the province card, the country card, the rank and
// the age on the band, the reckoning at the age's end, and the age's length and the fall switch (site/capogrow.js, site/court.js)
// destiny hook (ruling 186, hero-mode.md H1): the setup switch, the save label and the arc on the Game sheet
import { DESTINY, destinyLine, destinyTag, rankKey } from "../src/story/destiny.js";
import { GENRES, GENRE_IDS, REACH, REACHES } from "../src/story/genres.js"; // Destiny, stage H2: the genre and the table reach, chosen with it
import { AGE_CHOICES, FIELDS as GROWN, ageNow, ageOf, ageReckoning, buildOrder, fallOn, provinceGrowth, r14, rankChip, setAge, setFall, yearFrom, WORDS as GROW } from "./capogrow.js";
import { countryPart, pactBox, relationPart } from "./court.js";
// story rules 14, wired (p115): growth set up at Begin and on opening (state.js startGrowth, with the age and the fall from
// settings.js growthOptions), the rules' own aim count and intent for the country card and the rule chat (rivals.js)
import { startGrowth } from "../src/story/state.js";
import { growthOptions } from "../src/story/settings.js";
import { aimView, intentFor } from "../src/story/rivals.js";
import { ageLine } from "../src/story/buildwords.js";

const KEEP = "capo-game-1";
// look hook: painted before anything is drawn; on the website it does nothing. The map is a board and keeps its own style, so
// "Table cloth follows the look" never reaches it (ruling 166.2): Capo has no cloth round its map to give.
startTableLook({ bridge, skin: () => false });
// story rules 12 hook (lane A): "Who would come" reads callAnswer from here. At merge: import { callAnswer } from
// "../src/story/allies.js" and set ALLIES = { callAnswer }. Until then each partner reads "Not called", as the rules stand.
// A war not yet declared is the player's to declare (ruling 181 (9): a defence treaty never covers it); a war on already keeps its own declarer.
const ALLIES = { callAnswer: (g, G, me, partner, enemy) => rulesCall(g, G, me, partner, enemy, warNow(g, me, enemy) ? {} : { by: me }) };
// story rules 13 (lane A, src/story/fronts.js and terms.js; docs/plans/rules13-api.md): the war sheet and the peace table read
// the rules through RULES13, whose shape is written at the top of site/caposheets.js. The forced peace is the rules' own
// (forcedPeace), within the cap of a third; terms are worded in the game's era (warwords.js termPhrase).
const RULES13 = rules13From({ frontsOf, placeWeight, heldList, warScore, termList, termWords, termsText, peaceAnswer, weariness, ruleTerms, forcedPeace, capTerms, CAP_WORDS, termLabel: (g, geo, t) => termPhrase(g, geo, t) });
// story rules 14 (docs/plans/rules14-api.md, "After the merge"): where the rules keep growth, tempers and the year's standing,
// by rules 14's own names: g.dev (sparse), g.ledgers[c], g.tempers[c] = [temper, aim], g.ranked = {year, table, parts} and
// g.years[c] = {income, upkeep, net, parts?} (read with the ledger's coin in yearOf's shape) and g.rank (the player's). A game
// without them shows nothing new.
const R14 = r14({
  dev: GROWN.dev, // g.dev
  ledger: GROWN.ledger, // g.ledgers[c]
  temper: GROWN.temper, // g.tempers[c], a temper tempers.js knows
  table: GROWN.table, // g.ranked.table: [[code, total, rank]], the first twenty and the player
  parts: GROWN.parts, // g.ranked.parts[c]: the player's and the first twelve
  year: yearFrom, // g.years[c] with g.ledgers[c].coin
  rank: GROWN.rank, // g.rank: the player's own {rank, of, total}, counted over every nation
});
/** One of a set of tellings, the same each time for a game and a key (warwords.js asks for it). */
const pickOne = (list, key) => { let h = 2166136261; for (const ch of `${state?.seed ?? ""}:${key}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return list[(h >>> 0) % list.length]; };
// map motion (lane E): made with the map in start(); a closed turn is told in moments, and "Show the turn again" tells it once more
let motion = null, shownTurn = false;
/** "Show the turn again": the last closed turn's moments, once more (lane E). */
const showAgain = () => { if (!motion || !shownTurn) return; open(null); motion.again(); };
const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const button = (text, on, cls = "plain") => { const b = el("button", text, cls); b.type = "button"; b.onclick = on; return b; };
// The page writes the website's words; said() gives them in the app's words there (site/words.js). The answer is in
// before the first screen is drawn: start() waits for it.
const ICONS = {
  actions: "M4 20l4.5-1L19 8.5 15.5 5 5 15.5z M13.5 7l3.5 3.5",
  chats: "M4 5h11v8H9l-4 3v-3H4z M18 9h2v8h-1.5v3l-3-3H11v-2",
  ledger: "M6 4h10a2 2 0 0 1 2 2v14H8a2 2 0 0 1-2-2z M6 18a2 2 0 0 1 2-2h10 M10 8h5 M10 11h5",
  advisors: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M3.5 20a5.5 5.5 0 0 1 11 0 M16 5.5a3 3 0 0 1 0 5.5 M17.5 14.5a5 5 0 0 1 3 5.5",
  master: "M4 4h16v16H4z M8.5 8.5h.01 M15.5 8.5h.01 M12 12h.01 M8.5 15.5h.01 M15.5 15.5h.01",
  game: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M12 3v2.5 M12 18.5V21 M3 12h2.5 M18.5 12H21 M5.6 5.6l1.8 1.8 M16.6 16.6l1.8 1.8 M5.6 18.4l1.8-1.8 M16.6 7.4l1.8-1.8",
  menu: "M4 7h16 M4 12h16 M4 17h16",
  go: "M5 12h13 M13 6l6 6-6 6",
  close: "M6 6l12 12 M18 6L6 18",
};
function icon(key) {
  const ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), path = document.createElementNS(ns, "path");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "i"); s.setAttribute("aria-hidden", "true");
  path.setAttribute("d", ICONS[key]); s.append(path);
  return s;
}
let legend = () => {}; // features hook
const opened = Date.now(); // play record hook: a finished game's minutes count from when the page opened
let note = () => {}; // session log hook: does nothing unless the log is switched on
let world, map, state = null, past = [], route = loadRoute(), sheet = null, pending = null, jump = { key: "1m", n: 2, unit: "weeks" }, hush = 0, ledgerTab = "events", view = "countries";

// games saved before wars and treaties existed get empty lists
const mend = mendGame;
// A take-back record is the game without its log (the log only grows; the record keeps its length), so twenty
// of them cost about what one full copy used to. Each says what it takes back.
const snap = (why) => snapGame(state, why);
const restore = (rec) => { motion?.stop(); return backMore(takeBack(state, fatten(rec, state)), state); }; // phase 4 and features hooks: a record leaves out chats and counsel; a roll taken back is drawn fresh
const remember = (why) => { past.push(slim(snap(why))); past = past.slice(-20); };
let saveFailed = false;
// phase 4 hook: the save is measured, made smaller before the browser refuses it, and says so when it cannot be kept
const keep = keeper(KEEP, { el, button, toast });
// One game is kept here at a time. holding is the seed of the game the page keeps: a game with another seed takes its place
// only through replaceKept(), which asks first and offers to save it (beta-1 review B1). A save of another game that did not
// come that way is held back and asked about, so no path can replace the game in progress in silence.
let holding = null;
const save = () => {
  if (state && holding && state.seed !== holding) return replaceKept("This game", claim, () => toast("Not saved. The game in progress is kept as it was."));
  if (state) state.playerName = name(state.player); // beta-2 review (Capo 5): the country's name goes with the game, so a save list or Home names it, never by its code
  past = keep.save(state, past); saveFailed = keep.state().failed; if (state) holding = state.seed;
};
/** A new game takes the kept game's place, once replaceKept() has asked. Any question about the old one still open goes with it
 *  (beta-2 review, Capo 4: "Replace the game in progress?" stayed up over the new game). */
const claim = () => { replacing?.(); holding = state.seed; save(); };
const load = () => { try { return JSON.parse(localStorage.getItem(KEEP) || "null"); } catch { return null; } };
const keptNow = () => { const k = load(); return k?.state && typeof k.state === "object" && typeof k.state.seed === "string" && Number.isInteger(k.state.turn) ? k : null; };
const browser = () => { try { return globalThis.localStorage || null; } catch { return null; } };
const checkSave0 = (s) => keepMore(checkSaveOf(s, (id) => world.provinces.has(id), (c) => onMap.has(c) || homes.has(c)), (id) => world.provinces.has(id), (c) => onMap.has(c) || homes.has(c) || s?.custom?.code === c); // features hook: keepMore
const checkSave = (s) => { const k = checkSave0(s); return keepMissions(k, (c) => onMap.has(c) || homes.has(c) || s?.custom?.code === c || !!k?.lands?.[c]); }; // phase 4 hook; round 3 hook: a country founded in the game
const keptPast = keptRecords;
/** Move focus to a heading (or a control), so a keyboard or a screen reader is where the screen now is. */
const land = (e) => { if (!e) return; if (e.tabIndex < 0) e.tabIndex = -1; e.focus({ preventScroll: true }); };
let named = 0;
/** Gives a dialog the name its heading or question carries, so a screen reader says it on opening. */
const nameBy = (d, e) => { e.id = `dialog-name-${++named}`; d.setAttribute("aria-labelledby", e.id); return e; };
/** A question in the page, never the browser's confirm box: `yes` names the act and runs then(); Not now, Escape or a tap outside leave things as they are. */
function sure(text, yes, then) {
  const d = el("dialog", undefined, "panel sure"), r = el("div", undefined, "row"), back = document.activeElement, no = button("Not now", () => d.close());
  d.onclose = () => { d.remove(); if (back?.isConnected) back.focus({ preventScroll: true }); };
  d.onclick = (e) => { if (e.target === d) d.close(); };
  r.append(button(yes, () => { d.close(); then(); }, "go"), no);
  text = said(text);
  d.append(nameBy(d, el("p", text)), r); document.body.append(d); d.showModal(); no.focus();
}
/** A kept game in a few words: "Poland, turn 17, February 1, 2032". */
function gameLine(s) {
  const who = s.custom?.code === s.player ? s.custom.name : s.lands?.[s.player]?.name || (typeof s.playerName === "string" && s.playerName) || (worldKey(s.world) === on && world?.countries?.[s.player]) || "Your country";
  return `${who}, turn ${s.turn}${/^\d{4}-\d{2}-\d{2}$/.test(s.date || "") ? `, ${fmtDate(s.date)}` : ""}${destinyTag(s) ? `, ${destinyTag(s)}` : ""}`; // destiny hook: the save's label says so
}
/** Saves a game before another takes its place: into the app's saves, or this browser's list on the web (a file when that is full). */
async function setAside(s) {
  if (listable() !== true) {
    const r = addSave(browser(), s, gameLine(s));
    if (r.ok) { toast("Saved. Open it again from Menu, Saved games."); return true; }
    toast(`${r.why} Saved to a file instead.`);
  }
  return !!(await saveTo("story", SAVE_NAMES.story(s), s, toast));
}
/**
 * Every way a new game takes the place of the game in progress comes through here: a new game, a scenario begun, a story
 * from the shelf, a saved game opened, a game handed by the app's Home. With a game kept, it asks in the page first and
 * offers to save that game; go() runs once the player says so, no() when they keep things as they were.
 */
let replacing = null; // closes the open "Replace the game in progress?", answered: there is only ever one
function replaceKept(what, go, no = () => {}) {
  const s = state && saveFailed ? state : keptNow()?.state;
  if (!s) return go();
  if (replacing) return; // asked already: a second press (or a second way in) while the question is open adds no second question
  const d = el("dialog", undefined, "panel sure"), r = el("div", undefined, "row"), back = document.activeElement;
  let chosen = false;
  const pick = (then) => { chosen = true; d.close(); then(); };
  replacing = () => { chosen = true; if (d.open) d.close(); else d.remove(); };
  d.onclose = () => { replacing = null; d.remove(); if (back?.isConnected) back.focus({ preventScroll: true }); if (!chosen) no(); };
  d.onclick = (e) => { if (e.target === d) d.close(); };
  const first = button("Save it, then go on", () => pick(async () => { if (await setAside(s)) go(); else no(); }), "go");
  r.append(first, button("Go on without saving", () => pick(go)), button("Not now", () => d.close()));
  d.append(nameBy(d, el("h2", "Replace the game in progress?")), el("p", said(`${what} takes the place of your game in progress: ${gameLine(s)}. That game is lost unless you save it first.`)),
    el("p", listable() === true ? "Saved, it goes in the app's saves: open it again from Menu, Open a file." : "Saved, it goes in this browser's saved games: open it again from Menu or the first screen.", "note"), r);
  document.body.append(d); d.showModal(); first.focus();
}
/**
 * beta-2 review (Capo 5): a copy of the game in hand under a name of the player's, as many as they like: in the app among its
 * saves (capo-<name>-turn-<n>), on the web in this browser's saved games. The game in progress stays kept as it was.
 */
function saveAs(label) {
  label = String(label || "").replace(/\s+/g, " ").trim().slice(0, 40) || name(state.player);
  if (crossesLine([label]).length) return toast("That name is refused: nothing sexual involving minors.");
  note("saved"); // session log hook
  const words = `${label}, turn ${state.turn}${destinyTag(state) ? `, ${destinyTag(state)}` : ""}`; // destiny hook
  if (listable() === true) return saveTo("story", SAVE_NAMES.story(state, label), state, toast);
  const r = addSave(browser(), state, words, Date.now(), true);
  if (r.ok) { toast(`Saved as "${words}". Open it again from Menu, Saved games.`); if (sheet === "game") open("game"); return; }
  toast(`${r.why} Saved to a file instead.`);
  return saveTo("story", SAVE_NAMES.story(state, label), state, toast);
}
function saveAsPart() {
  const field = Object.assign(el("input", undefined, "plain"), { type: "text", maxLength: 40, value: name(state.player), placeholder: "A name for this save, for example: The long war" });
  field.setAttribute("aria-label", "Name of the save");
  const r = el("div", undefined, "row"), go = button("Save under this name", () => saveAs(field.value));
  field.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); saveAs(field.value); } };
  r.append(field, go);
  return [el("h3", "Save a copy"), el("p", said(listable() === true ? "Keep as many saves as you like, each under its own name and turn: they go in the app's saves, and Open a file lists them. The game in progress stays kept as it is." : "Keep as many saves as you like, each under its own name and turn, in this browser's saved games below (or as a file). The game in progress stays kept as it is."), "note"), r];
}
/** The saved games in this browser, each with Open and Remove; nothing in the app, where Open a file lists the app's saves. */
function savedList(again) {
  if (listable() === true) return [];
  const all = listSaves(browser());
  if (!all.length) return [];
  const ul = el("ul", undefined, "list");
  ul.setAttribute("aria-label", "Saved games in this browser");
  for (const x of all) {
    const li = el("li"), open1 = button("Open", () => { const g = readSave(browser(), x.id); if (!g) return toast("That save could not be read."); take(structuredClone(g), "That save could not be read."); });
    open1.setAttribute("aria-label", `Open ${x.label}`);
    const rm = button("Remove", () => sure(`Remove ${x.label} from this browser's saved games? It cannot be brought back.`, "Remove", () => { removeSave(browser(), x.id); again(); }));
    rm.setAttribute("aria-label", `Remove ${x.label}`);
    li.append(el("span", `${x.label}. Saved ${new Date(x.when).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}.`), open1, rm);
    ul.append(li);
  }
  return [el("h3", "Saved games"), ul];
}
/** The app's saves of one kind (site/savelist.js), in a dialog made as sure() makes its own. Returns what closes it.
 *  `back` gets the keyboard when it closes: what was pressed, when a question before it has gone. */
function savesDialog(title, view, back = document.activeElement) {
  const d = el("dialog", undefined, "panel sure"), shut = button("Close", () => d.close()), r = el("div", undefined, "row");
  d.onclose = () => { d.remove(); if (back?.isConnected) back.focus({ preventScroll: true }); };
  d.onclick = (e) => { if (e.target === d) d.close(); };
  r.append(shut); d.append(nameBy(d, el("h2", title)), view, r); document.body.append(d); d.showModal();
  (view.querySelector("ul button") || view.querySelector("button") || shut).focus();
  return () => d.close();
}
/** An example in the game's era, naming a neighbour (cards lane: voice.js examplesFor): field is ask, act, fact, person or title. */
function example(field, fallback) {
  try {
    if (state && typeof examplesFor === "function") {
      const n = landNeighbours(state.player)[0] || seaNeighbours(state.player)[0], v = examplesFor(voiceOf(state), name(n || state.player))?.[field];
      if (typeof v === "string" && v.trim()) return v.trim();
    }
  } catch { /* the plain example */ }
  return fallback;
}
function toast(t) { t = said(t); const b = $("toast"); b.textContent = t; b.classList.add("on"); clearTimeout(hush); hush = setTimeout(() => b.classList.remove("on"), 3400); }
// a country still being made goes by YOU (no country on the map uses it) until it has a code of its own
const ownCode = () => (/^[A-Z]{3}$/.test(draft?.own.code || "") ? draft.own.code : "YOU");
// scenarios opened from files are kept in this browser beside the built-in ones
const SHELF = "capo-scenarios-1";
const shelf = () => { try { return JSON.parse(localStorage.getItem(SHELF) || "[]"); } catch { return []; } };
const shelve = (list) => { try { localStorage.setItem(SHELF, JSON.stringify(list.slice(-12))); } catch { toast("This browser would not keep the scenario; it works for this visit."); } };
// ---- presets hook: ready-made starts from src/story/presets.js, and the map each one is played on ----
// ruling 151: "Late 2026" comes first and is chosen when the screen opens; the clean slate follows it
const allScenarios = () => [...startOrder(SCENARIOS, PRESETS.filter((p) => !p.broken)), ...shelf()];
const firstId = () => allScenarios()[0].id;
const baseScen = () => allScenarios().find((x) => x.id === draft.scenario) || allScenarios()[0];
const scen = () => (draft ? staged(baseScen(), draft.seeds[draft.scenario]) : null);
let earth = null, on = null, fans = new Map(); // the real map, fetched when first needed; which world is shown now ("" is the real one)
/** Show the world a game or scenario is set on: one made from its seed, or the real one. False when it cannot be made. */
async function enter(ref) {
  // a fan world (ruling 188): a start set on { map: "<id>" } is played on maps/worlds/<id>/ (tools/fanworld.mjs)
  const fan = typeof ref?.map === "string" && /^[a-z0-9-]{2,24}$/.test(ref.map) ? ref.map : "";
  const made = ref && !fan ? madeWorld(ref) : null, key = fan ? `fan:${fan}` : made ? made.key : "";
  if (ref && !made && !fan) return false;
  if (key === on) return true;
  const first = !made && !fan && !earth;
  if (fan) { try { world = fans.get(fan) || fans.set(fan, await loadWorld(`../maps/worlds/${fan}/world.json`)).get(fan); } catch { return false; } }
  else world = made ? unpackWorld(made.data) : earth || (earth = await loadWorld("../maps/world.json", "../maps/disputes.json"));
  if (made?.terrain) for (const [id, t] of Object.entries(made.terrain)) world.provinces.get(id).terrain = t; // features hook: a flavour word a province (ruling 143)
  on = key; stagedKey = null; if (!made) rebase(world, null); index(); claimsOf.clear(); claims(); map?.world(world);
  if (first) earthOnce(); // alternate histories: the real map's countries and disputes, and the presets laid over it, once
  stage();
  document.querySelector(".credit").textContent = fan ? world.source : made ? "A world of our own, made from a seed" : "Made with Natural Earth. Ecoregions 2017 © RESOLVE, CC BY 4.0. Towns from GeoNames, CC BY 4.0"; // mapdata hook: the land cover's credit line
  return true;
}
/** Choose where the story starts, and move to that world. A world of our own may be made again from another seed. */
async function choose(id, seed) {
  draft.scenario = id; if (seed) draft.seeds[id] = seed; note("scenario"); // session log hook
  const s = scen(), was = on;
  if (s.custom && draft.kind === "own") draft.kind = "map";
  if (!(await enter(s.world))) toast("That world could not be made.");
  draft.country = null; if (on !== was) draft.own.provinces.clear(); // a country in one start may not exist in the next
  stage();
  map.refresh(); startScreen(); document.querySelector("input[name=scenario]:checked")?.focus();
}
// ---- end of the presets hook (its other lines are marked where they stand) ----
const custom = () => state?.custom || (draft?.kind === "own" ? { code: ownCode(), name: draft.own.name.trim() || "Your new country", colour: draft.own.colour } : scen()?.custom || null);
const founded = (code) => (state || scen())?.lands?.[code]; // round 3 hook: a country founded in play by a rising (src/story/polity.js)
const name = (code) => (custom()?.code === code ? custom().name : founded(code)?.name || world.countries[code] || code); // round 3 hook
const colourOf = (code) => (custom()?.code === code ? custom().colour : founded(code)?.colour || (state || scen())?.alt?.lands[code]?.colour); // round 3 hook
const ownerOf = (id) => (state ? state.owners[id] || world.provinces.get(id).country : draft?.kind === "own" && draft.own.provinces.has(id) ? ownCode() : scen()?.owners?.[id] || world.provinces.get(id).country);
const fmtDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// the largest province of each country, where the camera goes to show it
let homes = new Map();

// ---- PRESET HOOK, alternate histories (src/story/overlay.js) ----
// An alternate world's borders, names and disputes are put under the map whenever the scenario in hand changes, so
// everything else on this page reads the map as it always did. onMap: the plain map's countries, for checking files.
const onMap = new Set();
let stagedKey = null, realAreas = [];
/** The real map's countries and disputes as loaded, and the presets laid over it: once, when it is first entered. */
function earthOnce() {
  for (const c of homes.keys()) onMap.add(c);
  realAreas = world.disputes;
  layPresets(PRESETS, { countries: world.countries, provinces: world.provinces.values() }, (s) => { const r = checkScenario(s, (c) => onMap.has(c), (id) => world.provinces.has(id)); return r.ok && crossesLine(scenarioText(r.scenario)).length ? { ok: false, why: "refused by the hard line" } : r; });
  for (const p of PRESETS) if (p.broken) console.warn(p.broken);
}
function stage() {
  const s = state || scen(), key = state ? `g:${state.seed}` : `d:${s?.id || ""}`;
  if (on !== "" || key === stagedKey) return; // only the real map takes an alternate history's borders
  stagedKey = key;
  rebase(world, s?.alt ? (state ? state.base : s.owners) : null, s?.alt?.lands);
  const d = s?.alt?.disputes, area = (a) => {
    const path = new Path2D(), box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of a.provinces.map((id) => world.provinces.get(id))) { path.addPath(p.path); (p.span || p.box).forEach((v, i) => { box[i] = i < 2 ? Math.min(box[i], v) : Math.max(box[i], v); }); }
    return { name: a.name, kind: /^Governs itself/.test(a.note) ? "breakaway" : "disputed", note: a.note, ids: a.provinces, path, box };
  };
  world.disputes = [...realAreas.filter((a) => !(d && (d.drop === "all" || d.drop.includes(a.name)))), ...(d?.add || []).map(area)];
  index(); claims(); map?.refresh();
}
// ---- end of the preset hook ----
// A country's home is its largest province on its main landmass (the group of its provinces joined by land that has
// the most of them), so France is centred on France and not on an overseas region that happens to be wide.
function index() {
  homes = new Map(); ids = [...world.provinces.keys()]; // features hook: the rules' list of every province was never filled, so rivals, suggestions and unrest saw an empty map
  const byCountry = new Map();
  for (const p of world.provinces.values()) { if (!byCountry.has(p.country)) byCountry.set(p.country, []); byCountry.get(p.country).push(p); }
  const area = (p) => (p.box[2] - p.box[0]) * (p.box[3] - p.box[1]);
  for (const [c, list] of byCountry) {
    const seen = new Set();
    let best = null;
    for (const start of list) {
      if (seen.has(start.id)) continue;
      const group = [start]; seen.add(start.id);
      for (let i = 0; i < group.length; i++) for (const n of world.neighbours.get(group[i].id)) { const q = world.provinces.get(n); if (q.country === c && !seen.has(n)) { seen.add(n); group.push(q); } }
      if (!best || group.length > best.length) best = group;
    }
    const top = best.reduce((m, p) => (area(p) > area(m) ? p : m));
    homes.set(c, { a: area(top), id: top.id });
  }
}
/** A country's code from its code or its name, as an AI may write either; "" when it is neither. */
function codeOf(s) {
  const k = String(s || "").trim().toLowerCase().replace(/^the\s+/, "");
  if (!k) return "";
  if (custom()?.name?.toLowerCase() === k) return custom().code;
  for (const [c, l] of Object.entries(state?.lands || {})) if (l.name.toLowerCase() === k) return c; // round 3 hook
  for (const [c, n] of Object.entries(world.countries)) if (n.toLowerCase().replace(/^the\s+/, "") === k && homes.has(c)) return c;
  return "";
}
const showCountry = (code) => { const h = homes.get(code), first = h ? h.id : held(code)[0]; if (first) map.show(first); };
// p115 (lane E's measure): the close zoom's pieces asked held() for every country on every repaint, a scan of every province
// each time. In a game the provinces are counted by owner once for each state of the owners (g.owners is changed in place by
// the rules, so the memo is checked against a copy of it); the first screen's drafts are counted fresh, as before.
let heldMemo = null;
function heldBy() {
  const o = state?.owners;
  if (!o || !world) return null;
  const m = heldMemo, keys = Object.keys(o);
  if (m && m.world === world && m.staged === stagedKey && m.owners === o && m.n === keys.length && keys.every((id) => m.copy[id] === o[id])) return m.by;
  const by = new Map();
  for (const id of world.provinces.keys()) { const c = ownerOf(id); if (!by.has(c)) by.set(c, []); by.get(c).push(id); }
  heldMemo = { world, staged: stagedKey, owners: o, n: keys.length, copy: { ...o }, by };
  return by;
}
const held = (code) => { const by = heldBy(); return by ? [...(by.get(code) || [])] : [...world.provinces.keys()].filter((id) => ownerOf(id) === code); };
function landNeighbours(code) {
  const out = new Set();
  for (const id of held(code)) for (const n of world.neighbours.get(id)) { const o = ownerOf(n); if (o !== code) out.add(o); }
  return [...out];
}
/** Countries across a narrow sea from this one, that it does not also border by land. */
function seaNeighbours(code) {
  const out = new Set(), land = new Set(landNeighbours(code));
  for (const id of held(code)) for (const n of world.across.get(id)) { const o = ownerOf(n); if (o !== code && !land.has(o)) out.add(o); }
  return [...out];
}

// disputed areas: the provinces each touches, and the countries that claim it, read from the source's note
const claimsOf = new Map();
function claims() {
  const byName = new Map(Object.entries(world.countries).map(([c, n]) => [n.toLowerCase(), c]));
  const code = (s) => byName.get(s.trim().replace(/^the\s+/i, "").toLowerCase()) || [...byName].find(([n]) => n.startsWith(s.trim().toLowerCase()))?.[1];
  const probe = document.createElement("canvas").getContext("2d");
  claimsOf.clear();
  for (const d of world.disputes || []) {
    const m = d.note.match(/Claimed by ([^.]+)/), claimants = m ? m[1].split(/\s+and\s+|,\s*/).map(code).filter(Boolean) : [];
    if (!claimants.length) continue;
    const [x0, y0, x1, y1] = d.box, mid = [(x0 + x1) / 2, (y0 + y1) / 2];
    for (const p of world.provinces.values()) {
      const b = p.span || p.box;
      if (b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) continue;
      if (d.ids ? d.ids.includes(p.id) : probe.isPointInPath(d.path, p.label[0], p.label[1], "evenodd") || probe.isPointInPath(p.path, mid[0], mid[1], "evenodd")) {
        claimsOf.set(p.id, [...(claimsOf.get(p.id) || []), { name: d.name, note: d.note, claimants }]);
      }
    }
  }
}
/** Disputed land in or next to the player's provinces, for the prompt. */
function disputeLines() {
  const near = new Set();
  for (const id of held(state.player)) { near.add(id); for (const n of [...world.neighbours.get(id), ...world.across.get(id)]) near.add(n); }
  const found = new Map();
  for (const id of near) for (const d of claimsOf.get(id) || []) {
    if (!found.has(d.name)) found.set(d.name, { note: d.note, ids: [] });
    found.get(d.name).ids.push(id);
  }
  return [...found].slice(0, 12).map(([n, d]) => `- ${n}: ${d.note} Provinces: ${d.ids.join(", ")}`);
}

let ids = [];
// depth hook: the chief town of each province, from the real map's cities (none on an invented world)
let towns = null;
const townOf = (id) => { if (!world?.cities) return ""; if (!towns || towns.src !== world.cities) { towns = new Map(); towns.src = world.cities; for (const c of [...world.cities].sort((a, b) => a.rank - b.rank)) if (!towns.has(c.at)) towns.set(c.at, c.name); } return (state || scen())?.alt ? "" : towns.get(id) || ""; };
const capitalOf = (c) => { if (!world?.cities || (state || scen())?.alt) return ""; let best = null; for (const x of world.cities) if (ownerOf(x.at) === c && (!best || x.rank < best.rank)) best = x; return best?.name || ""; };
/** What the rules may ask of the map. */
function geo() {
  const g = {
    name, all: ids, place: (id) => world.provinces.get(id), owner: ownerOf, neighbours: (id) => world.neighbours.get(id), across: (id) => world.across.get(id), coastal: (id) => world.coast.has(id),
    home: (c) => homes.get(c)?.id || founded(c)?.seat, holds: (c) => held(c).length, known: (c) => homes.has(c) || custom()?.code === c || !!founded(c), // round 3 hook: founded countries
    hasCoast: (c) => held(c).some((id) => world.coast.has(id)), might: (c) => (state || scen())?.might?.[c],
    town: (id) => townOf(id), // depth hook: the chief town of a province, on the real map, for the rules' own prose
    capital: (c) => capitalOf(c), // gaps hook: a country's largest town on the map it holds, for a heartland with no town
    claims: (id, c) => (claimsOf.get(id) || []).some((d) => d.claimants.includes(c) && ownerOf(id) !== c),
    claimed: () => [...claimsOf].flatMap(([id, ds]) => [...new Set(ds.flatMap((d) => d.claimants))].filter((c) => homes.has(c) && ownerOf(id) !== c).map((c) => [id, c])), // features hook: disputed land, as [province, claimant]
    find: (s) => { const k = String(s || "").trim(); if (world.provinces.has(k)) return k; const low = k.toLowerCase(), hits = [...world.provinces.values()].filter((p) => p.name.toLowerCase() === low); return hits.length === 1 ? hits[0].id : null; },
  };
  g.holder = (id) => (state ? holderOf(state, g, id) : ownerOf(id)); // story rules 13: who stands there, held in war or owned
  return g;
}
/** Who stands in a province now: its holder in war, else its owner (story rules 13). */
const holderNow = (id) => (state ? holderOf(state, { owner: ownerOf }, id) : ownerOf(id));

// features hook: what site/realm.js borrows from this page
const X = { order: (o) => order(o), ask: (p, take, where, rules) => askAI(p, take, where, rules), ai: () => connected(route), asking: () => asking, askBox: () => askBox(), colour: (c) => colourOf(c) || ownerColour(c), refresh: () => map.refresh(), bar: () => topBar(), g: () => state, geo, name, near: () => [...landNeighbours(state.player), ...seaNeighbours(state.player)], el, button, fmtDate, save: () => save(), toast, sure, open, act: (t) => { state.actions = [...(state.actions || []), t]; save(); toast("Ordered: it is in your actions."); if (sheet === "actions") open("actions"); } };
// keyless hook: what site/keyless.js borrows beyond that: take a turn back, begin again, a turn's mission reports
Object.assign(X, { back: () => { if (!past.length) return toast("Nothing to take back."); state = restore(past.pop()); save(); topBar(); open(null); map.refresh(); }, fresh: () => { open(null); $("top").hidden = true; $("dock").hidden = true; motion?.stop(); state = null; draft = null; enter().then(() => { map.refresh(); startScreen(); }); }, reports: (t) => missionReports(t, X) });
// growth hook: what site/court.js's country card borrows: where the rules keep rules 14, strength and its words, and a country's facts for Build
const growOf = (c) => { const G = geo(); return { coastal: G.hasCoast(c), might: mightOf(G, c), mine: held(c).filter((id) => holderNow(id) === c).map((id) => ({ id, border: world.neighbours.get(id).some((n) => ownerOf(n) !== c), capital: homes.get(c)?.id === id })) }; };
Object.assign(X, { r14: () => R14, strength: (c) => strength(state, geo(), c), strengthLine, grow: growOf, aimCount: (c, aim) => aimView(state, geo(), c, aim) });
aiHost({ g: () => state, geo, route: () => route, most: () => turnAttacks(), order, toast });
airunHost({ game: () => (state ? { id: state.seed, turn: state.turn, player: state.player } : null) }); // airun hook: the game in hand, for its AI log // mcp hook: an order an AI app proposes is weighed by the rules and given only when the player accepts it
// plugins hook: a scenario pack is several scenarios in one file; each is checked exactly as a single scenario file is
async function openPack(raw) {
  const pack = checkPack(raw), was = draft.scenario; if (!pack.ok) return toast(pack.why);
  const took = [];
  for (let s of pack.scenarios) {
    if (s.kind === "capo-setting") { const c = checkSetting(s); if (!c.ok) continue; s = { ...settingScenario(c.setting, "first"), kind: "capo-scenario", v: 1, id: `file-${c.setting.id}` }; }
    if (!(await enter(s.world))) continue;
    const r = checkScenario(s, (c) => homes.has(c), (id) => world.provinces.has(id));
    if (r.ok && !crossesLine(scenarioText(r.scenario)).length) took.push(r.scenario);
  }
  if (!took.length) { toast("No scenario in that pack could be opened."); return choose(was); }
  shelve([...shelf().filter((x) => !took.some((y) => y.id === x.id)), ...took]);
  toast(`Opened ${took.length} of ${pack.scenarios.length + pack.left} scenarios from ${pack.name}.`); choose(took[0].id);
}

/** The way back to every game, when this page has one (the double-click copy does not). In the app it is the app's Home. */
function home() {
  const a = $("homelink").querySelector("a"), p = el("p", undefined, "note");
  if (a) { const b = a.cloneNode(true); b.textContent = "Back to all games"; const to = either(null, "../site/home.html"); if (to) b.setAttribute("href", to); /* from site/ and from the built play/ copy alike */ p.append(b); }
  return p;
}

/**
 * game.html#import, as the app's Home links it: the import screen at once, not the game in progress. That game stays
 * kept and can be carried on from the first screen; only when it could not be kept (leaving would lose it) is the
 * player asked first. A turn still being told is waited for. The hash is taken off, so a reload opens the game again.
 */
function importHash() {
  if (location.hash !== "#import") return;
  history.replaceState(null, "", location.pathname + location.search);
  if (calling) return toast("A turn is being told. Choose Import again once it is done.");
  const go = () => {
    if (!state) { if (!draft || !$("start").classList.contains("open")) startScreen(); return importStart(); }
    open(null); shutCard(); $("top").hidden = true; $("dock").hidden = true; motion?.stop(); state = null; draft = null;
    return enter().then(() => { map.refresh(); startScreen(); importStart(); });
  };
  if (state && saveFailed) sure("Import a scenario? This game could not be kept, so leaving it loses it. Save it to a file first to keep it.", "Import anyway", go); else go();
}
addEventListener("hashchange", importHash);

// ---- map views: countries in their own colours, friends and foes of the player, or might ----
function viewColour(code) {
  if (!state || view === "countries") return colourOf(code);
  { const c = viewFill(view, X, code); if (c) return c; } // features hook: stability, fronts, land changed, claims, spheres, what you know
  if (view === "might") { const m = mightOf(geo(), code); return `hsl(${40 - m * 4} ${30 + m * 5}% ${20 + m * 5}%)`; }
  if (code === state.player) return RELATION.you;
  if (warsOf(state, state.player).includes(code)) return RELATION.war;
  const t = treatiesOf(state, state.player).find((x) => x.with === code);
  return RELATION[t?.kind || "none"];
}

// ---- shelf hook: the community shelf (site/community.js, src/story/shelf.js, ruling 155) ----
/** A scenario from a file or the shelf, checked against the world it is set on, then kept beside the built-in ones and chosen. */
async function takeScenario(raw) {
  if (!(await enter(raw?.world))) { toast("That scenario is set on a world that could not be read."); return choose(draft.scenario); }
  const r = checkScenario(raw, (c) => homes.has(c), (id) => world.provinces.has(id)), why = !r.ok ? r.why : crossesLine(scenarioText(r.scenario)).length ? "That scenario is refused: nothing sexual involving minors." : "";
  if (why) { toast(why); return choose(draft.scenario); }
  shelve([...shelf().filter((x) => x.id !== r.scenario.id), r.scenario]); toast(`Opened: ${r.scenario.title}.`); return choose(r.scenario.id);
}
/** A story from the shelf: a game checked as a saved file is, then yours to play on from where it stands (a fork). */
function takeStory(raw, id) {
  const go = async () => {
    const g = (await enter(raw?.world)) && checkSave(raw);
    if (!g) { toast("That story could not be read."); return draft ? choose(draft.scenario) : enter(); }
    state = markTurn({ ...g, shelf: id }); past = []; draft = null; claim(); // branches hook: a restore point where it begins
    $("start").classList.remove("open"); map.refresh(); play(); toast(convertNote(raw) || "Opened from the shelf. It is yours now: play on from here, or read its chronicle in the Ledger.");
  };
  replaceKept("This story from the shelf", go); // beta-1 review B1
}
/** The shelf entry the game in hand came from, if any: a story opened from it, or the scenario it began with. */
const shelfFrom = () => state?.shelf || (String(state?.scenario || "").startsWith("shelf-") ? state.scenario.slice(6) : undefined);
/** The shelf, in place of the first screen's wizard; Back returns to it. */
function shelfStart() {
  const box = $("start-box"), back = el("div", undefined, "row");
  back.append(button("Back", startScreen, "go"));
  box.replaceChildren(el("p", "Overture of Empires", "eyebrow"), el("h2", "Community shelf"), shelfView({ game: "capo", open: (e) => (e.type === "story" ? takeStory(e.data, e.id) : takeScenario({ ...e.data, id: `shelf-${e.id}` })), share: "Share your own from the Game menu once you play: Share to the shelf, under the scenario, or Share this story." }), back);
  land(box.querySelector("h2"));
}
let sharing = null; // what the Share sheet offers, set by the button that opens it
function shelfSheet(box) {
  const back = el("div", undefined, "row");
  back.append(button("Back to the Game menu", () => open("game")));
  box.append(el("h2", "Share to the shelf"), sharing ? shareView(sharing) : el("p", "Nothing to share.", "note"), back);
}
// ---- end of the shelf hook ----
// ---- import hook: a scenario from another game's bundle, read, matched to our map and checked (src/import/flow.js) ----
/** The import screen, in place of the first screen's wizard. Saved: into the app, or as a download, then opened beside the others. */
function importStart() {
  const box = $("start-box"), ai = connected(route) ? { ask: (p) => ask(route, p, new AbortController().signal, { kind: "import" }) } : null;
  const save = async (s) => { await saveTo("scenario", SAVE_NAMES.scenario(s), s, toast); return takeScenario(s); };
  box.replaceChildren(el("p", "Overture of Empires", "eyebrow"), importView({ el, button, toast, ai, save, back: () => { startScreen(); land(box.querySelector("h1")); } }));
  land(box.querySelector("h2"));
}
// ---- end of the import hook ----

// ---- the first screen: a wizard, as in the original: scenario, country, you, begin ----
const PALETTE = ["#c9553f", "#d9a43a", "#4f9a6b", "#3f7fb5", "#8a5fb5", "#c46a9a", "#5fb3b0", "#b07a43", "#6f8f3a", "#a33f5f", "#4a5fa8", "#d07f50"];
const blankCharacter = () => Object.fromEntries(CHARACTER.map(([k]) => [k, ""]));
let draft = null;
let stepShown = "scenario";
const STEPS = [["scenario", "Scenario"], ["country", "Country"], ["you", "You"], ["begin", "Begin"]];

function startScreen() {
  draft = draft || { step: "scenario", scenario: firstId(), kind: "map", country: null, own: { name: "", code: "", colour: PALETTE[0], history: "", provinces: new Set() }, mode: "nation", character: blankCharacter(), fill: null, seeds: {} };
  stage();
  if (!state) tellStage({ ...stageLine(null), line: said(stageLine(null).line) }); // stage hook: no game yet
  const box = $("start-box"), pills = el("div", undefined, "row"), at = STEPS.findIndex(([k]) => k === draft.step);
  // while picking on the map, the wizard shrinks to a bar so the map can be tapped, even on a phone
  $("start").classList.toggle("min", !!draft.picking);
  if (draft.picking) {
    const what = draft.kind === "own" ? `${draft.own.provinces.size} of up to 12 provinces chosen. Tap provinces to add or remove them.` : draft.country ? `${name(draft.country)} chosen. Tap another to change.` : "Tap a country to choose it.";
    const r = el("div", undefined, "row");
    r.append(button("Done", () => { draft.picking = false; startScreen(); }, "go"));
    box.replaceChildren(el("p", said(what), "note"), r);
    $("start").classList.add("open");
    return;
  }
  STEPS.forEach(([k, t], i) => { const b = button(`${i + 1}. ${t}`, () => { commitTyped(); if (i <= at || ready(i)) { draft.step = k; startScreen(); } }); b.setAttribute("aria-pressed", String(k === draft.step)); pills.append(b); });
  box.replaceChildren(el("p", "Overture of Empires", "eyebrow"), el("h1", "Capo"), pills);
  ({ scenario: stepScenario, country: stepCountry, you: stepYou, begin: stepBegin })[draft.step](box);
  box.append(home(), el("p", "Fiction for adults. Not news and not a forecast. Real public figures may appear. With no AI, play by the rules alone: orders from a province's card are carried out and the world moves by rule. To have each turn told as a story, connect an AI: a service with your own key (several have free tiers) or one on your own computer.", "note"));
  $("start").classList.add("open");
  if (stepShown !== draft.step) { stepShown = draft.step; land(box.querySelector("h2") || box.querySelector("h1")); }
}
const nextRow = (label, ok, to) => { const r = el("div", undefined, "row"); r.append(button(label, () => { const why = ok(); if (why) return toast(why); draft.step = to; startScreen(); }, "go")); return r; };
// can the wizard jump ahead to step i? only when every step before it is done
function ready(i) { return (i <= 1 || !countryProblem()) && (i <= 2 || !youProblem()); }

/** A scenario, pack or setting from a file or the app's saves. */
async function scenarioIn(raw) {
  if (JSON.stringify(raw).length > 400000) return toast("That save is too big to be a scenario.");
  if (raw?.kind === "capo-pack") return openPack(raw); // plugins hook
  // presets hook: a setting file becomes a scenario on its own world; a scenario is checked against the world it is set on
  if (raw?.kind === "capo-setting") { const c = checkSetting(raw); if (!c.ok) return toast(c.why); raw = { ...settingScenario(c.setting, "first"), kind: "capo-scenario", v: 1, id: `file-${c.setting.id}` }; }
  return takeScenario(raw); // shelf hook: the same way in as a scenario from the shelf
}

function stepScenario(box) {
  const kept = load(), list = el("div", undefined, "modes"), mine = shelf();
  let head = "";
  for (const s of allScenarios()) {
    // the two present-day starts lead with no heading; the rest go under a heading for each kind
    const l = el("label"), r = el("input"), t = el("span"), opened = mine.some((x) => x.id === s.id), lead = s.id === FIRST || SCENARIOS.includes(s), kind = opened ? "Opened from files and the shelf" : lead ? "" : KINDS[s.kind] || "";
    if (kind !== head && (head = kind)) list.append(el("h3", kind)); // presets hook: a heading for each kind of start
    Object.assign(r, { type: "radio", name: "scenario", value: s.id, checked: s.id === draft.scenario });
    r.onchange = () => choose(s.id);
    t.append(el("b", s.title), ...(s.tag ? [el("span", s.tag, "badge")] : []), el("small", `${s.alt ? "Fiction. " : ""}${s.blurb || ""}${opened ? ` ${cameFrom(s.id)}; starts ${fmtDate(s.start)}.` : ""}${s.credit ? ` ${creditLine(s.credit)}` : ""}`)); // shelf hook: where it came from; import hook: whose work it was
    l.append(r, t);
    if (opened) l.append(button("Remove", () => { shelve(shelf().filter((x) => x.id !== s.id)); if (draft.scenario === s.id) return choose(firstId()); startScreen(); }));
    list.append(l);
  }
  const file = el("input"); file.type = "file"; file.accept = ".json,application/json"; file.hidden = true;
  file.onchange = async () => {
    const f = file.files[0]; if (!f) return;
    if (f.size > 400000) return toast("That file is too big to be a scenario.");
    let raw; try { raw = JSON.parse(await f.text()); } catch { return toast("That file is not a Capo scenario."); }
    return scenarioIn(raw);
  };
  const openRow = el("div", undefined, "row"); openRow.append(button("Open a scenario file", () => pickSave({ kind: "scenario", show: (v) => savesDialog("Open a scenario", v), open: scenarioIn, elsewhere: () => file.click() })), button("Community shelf", shelfStart), button("Import from another game", importStart), file); // shelf hook; import hook
  for (const [title, what] of SOON) { const l = el("label"), t = el("span"); l.style.opacity = ".55"; t.append(el("b", `${title}: coming soon`), el("small", what)); l.append(t); list.append(l); }
  const sa = scen(), about = el("div");
  if (sa.credit) about.append(el("p", [creditLine(sa.credit), creditWhere(sa.credit)].filter(Boolean).join(" ") + (creditWhere(sa.credit) ? "." : ""), "note")); // import hook: plain text, never a link
  if (sa.alt) about.append(el("h3", `${sa.title}: ${fmtDate(sa.start)}`), el("p", sa.opening, "note"), el("p", `Where history turned. ${sa.alt.turn}`, "note"), ...(sa.balance ? [el("p", `How it is balanced. ${sa.balance}`, "note")] : []),
    el("p", "An alternate history is fiction: this world never happened and is no claim about what should have. Leaders appear as offices, and every person named is invented. The map behind this panel shows its borders.", "note"));
  box.append(el("p", "Lead a country, a leader's life or an ordinary one. You decide what to do; the rules decide wars, borders and treaties, and tell each turn in short; an AI, if you connect one, tells it as a story.", "note"), el("h3", "Choose where the story starts"), list, about, openRow);
  // presets hook: a world of our own is made from a seed, and can be made again from another
  const s = scen();
  if (s.world && !s.world.map && !Object.keys(s.owners || {}).length) {
    const seed = Object.assign(el("input", undefined, "plain"), { type: "text", value: s.world.seed, maxLength: 12 }), r = el("div", undefined, "row"), roll = (v) => choose(s.id, v.toLowerCase().replace(/[^a-z0-9]/g, "") || s.world.seed);
    seed.setAttribute("aria-label", "This world's seed"); seed.onchange = () => roll(seed.value);
    r.append(seed, button("Roll a new world", () => roll(crypto.getRandomValues(new Uint32Array(1))[0].toString(36))));
    box.append(el("h3", `${s.title}: its world`), r, el("p", `The same seed always makes the same map, countries and names. Roll for a new world, or type a seed someone gave you. This setting's first world is "${baseScen().world.seed}".`, "note"));
  }
  box.append(nextRow("Next: your country", () => "", "country"));
  // the game kept in this browser may be on another world than the one shown; it is checked on its own world when carried on
  const same = worldKey(kept?.state?.world) === on, good = kept?.state && (same ? checkSave(kept.state) : kept.state);
  if (good) { const r = el("div", undefined, "row"); r.append(button(same ? `Continue as ${good.custom?.name || name(good.player)}, ${fmtDate(good.date)}` : said("Continue the game kept in this browser"), async () => { const g = (await enter(kept.state.world)) && checkSave(kept.state); if (!g) { toast("That game could not be read."); return choose(draft.scenario); } state = g; past = keptPast(kept); draft = null; $("start").classList.remove("open"); map.refresh(); play(); })); box.append(el("h3", "Or carry on"), r); }
  box.append(...savedList(startScreen)); // beta-1 review B1: the games saved in this browser
}

function countryProblem() {
  if (draft.kind === "map") return draft.country ? "" : "Choose a country first: type it, or tap it on the map.";
  const o = draft.own;
  if (!o.name.trim()) return "Give your country a name.";
  if (!/^[A-Z]{3}$/.test(o.code)) return "Its code must be three capital letters.";
  if (world.countries[o.code]) return `${o.code} is already ${world.countries[o.code]}; choose another code.`;
  if (!o.provinces.size) return "Tap at least one province on the map to start your country.";
  if (crossesLine([o.name, o.history]).length) return "That history is refused: nothing sexual involving minors.";
  return "";
}

let commitTyped = () => {}; // the country step's: takes a country typed in full but not yet chosen
function stepCountry(box) {
  commitTyped = () => {};
  const tabs = el("div", undefined, "row");
  for (const [k, t] of [["map", "A country on the map"], ["own", "One of your own"]]) {
    if (k === "own" && scen()?.custom) continue;
    const b = button(t, () => { draft.kind = k; map.refresh(); startScreen(); }); b.setAttribute("aria-pressed", String(draft.kind === k)); tabs.append(b);
  }
  if (scen()?.custom) box.append(el("p", `This scenario has a country of its own, ${scen().custom.name}; you can play it, or any country on the map.`, "note"));
  box.append(el("h3", "Your country"), tabs);
  if (draft.kind === "map") {
    // the suggestions are the page's own list, not a datalist: the same in every browser and in the app, and a country
    // taken from it (or typed whole) is chosen without drawing the screen again, so the Next pressed after it is not lost
    const pick = el("input", undefined, "plain"), list = el("ul", undefined, "suggest"), about = el("p", undefined, "note");
    about.setAttribute("role", "status"); // the country chosen, said when it changes
    const byName = new Map(Object.entries(world.countries).filter(([c]) => homes.has(c)).map(([c, n]) => [n, c]));
    if (scen()?.custom) byName.set(scen().custom.name, scen().custom.code);
    const names = [...byName.keys()].sort(), exact = (v) => names.find((n) => n.toLowerCase() === v.trim().toLowerCase());
    let hits = [], at = -1;
    Object.assign(list, { id: "country-hints", hidden: true }); list.setAttribute("role", "listbox"); list.setAttribute("aria-label", "Countries");
    Object.assign(pick, { type: "search", placeholder: said("Type a country, or tap one on the map"), value: draft.country ? name(draft.country) : "", autocomplete: "off" });
    pick.setAttribute("role", "combobox"); pick.setAttribute("aria-autocomplete", "list"); pick.setAttribute("aria-controls", list.id); pick.setAttribute("aria-expanded", "false"); pick.setAttribute("aria-label", "Your country");
    const tell = () => { about.textContent = draft.country ? `${name(draft.country)}: ${held(draft.country).length} provinces, might ${mightOf(geo(), draft.country)} of 10.` : "Every country on the map can be played."; };
    const shut = () => { hits = []; at = -1; list.hidden = true; list.replaceChildren(); pick.setAttribute("aria-expanded", "false"); pick.removeAttribute("aria-activedescendant"); };
    const take = (n) => { const c = byName.get(n); if (!c) return; pick.value = n; shut(); if (draft.country !== c) { draft.country = c; showCountry(c); } tell(); };
    const mark = () => { [...list.children].forEach((li, i) => li.setAttribute("aria-selected", String(i === at))); if (at >= 0) { pick.setAttribute("aria-activedescendant", list.children[at].id); list.children[at].scrollIntoView({ block: "nearest" }); } else pick.removeAttribute("aria-activedescendant"); };
    const hint = () => {
      const q = pick.value.trim().toLowerCase();
      hits = q ? names.filter((n) => n.toLowerCase().includes(q)).sort((a, b) => (b.toLowerCase().startsWith(q) - a.toLowerCase().startsWith(q)) || a.localeCompare(b)).slice(0, 8) : [];
      if (hits.length === 1 && hits[0].toLowerCase() === q) hits = [];
      at = -1;
      list.replaceChildren(...hits.map((n, i) => { const li = el("li", n); li.id = `country-hint-${i}`; li.setAttribute("role", "option"); li.onmousedown = (e) => e.preventDefault(); li.onclick = () => take(n); return li; }));
      list.hidden = !hits.length; pick.setAttribute("aria-expanded", String(!list.hidden)); mark();
    };
    pick.oninput = () => { hint(); const n = exact(pick.value); if (n) { const c = byName.get(n); if (draft.country !== c) { draft.country = c; showCountry(c); tell(); } } };
    pick.onkeydown = (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { if (!hits.length) hint(); if (!hits.length) return; e.preventDefault(); at = e.key === "ArrowDown" ? (at + 1) % hits.length : at <= 0 ? hits.length - 1 : at - 1; mark(); }
      else if (e.key === "Enter") { const n = at >= 0 ? hits[at] : hits.length === 1 ? hits[0] : exact(pick.value); if (n) { e.preventDefault(); take(n); } }
      else if (e.key === "Escape" && !list.hidden) { e.preventDefault(); e.stopPropagation(); shut(); }
    };
    pick.onblur = () => { const n = exact(pick.value); if (n) take(n); else shut(); };
    commitTyped = () => { const n = exact(pick.value); if (n) take(n); };
    const r = el("div", undefined, "row");
    r.append(button("Choose on the map", () => { draft.picking = true; startScreen(); }));
    tell();
    box.append(pick, list, r, about);
  } else {
    const o = draft.own, field = (label, input) => { const l = el("label"); l.append(label, input); return l; };
    const nm = Object.assign(el("input", undefined, "plain"), { type: "text", value: o.name, maxLength: 40, placeholder: "For example: The Free Highlands" });
    const code = Object.assign(el("input", undefined, "plain"), { type: "text", value: o.code, maxLength: 3, placeholder: "Three letters, for example FHL" });
    const story = Object.assign(el("textarea", undefined, "plain"), { value: o.history, maxLength: 500, rows: 3, placeholder: "A few lines of history: how it came to be, who leads it, what it wants." });
    nm.oninput = () => { o.name = nm.value; if (!code.dataset.typed) { o.code = (nm.value.replace(/^the\s+/i, "").replace(/[^A-Za-z]/g, "").slice(0, 3)).toUpperCase(); code.value = o.code; } };
    code.oninput = () => { code.dataset.typed = "1"; o.code = code.value.toUpperCase().replace(/[^A-Z]/g, ""); code.value = o.code; };
    story.oninput = () => { o.history = story.value; };
    const swatches = el("div", undefined, "row");
    for (const c of PALETTE) { const b = button("", () => { o.colour = c; map.refresh(); startScreen(); }); b.style.background = c; b.style.minWidth = "34px"; b.setAttribute("aria-label", `Colour ${c}`); b.setAttribute("aria-pressed", String(o.colour === c)); swatches.append(b); }
    const picked = el("ul", undefined, "list");
    picked.append(...[...o.provinces].map((id) => { const p = world.provinces.get(id), li = el("li"); li.append(el("span", `${p.name}, from ${name(p.country)}`), button("Remove", () => { o.provinces.delete(id); map.refresh(); startScreen(); })); return li; }));
    box.append(field("Name", nm), field("Code", code), el("div", "Colour", "note"), swatches, field("History", story),
      el("h3", `Starting land: ${o.provinces.size} of up to 12 provinces`), el("p", said("Tap provinces on the map to add or remove them. They are taken from the countries that hold them now; no country may lose its last province."), "note"), picked);
    const r = el("div", undefined, "row");
    r.append(button("Pick provinces on the map", () => { draft.picking = true; startScreen(); }));
    box.append(r);
  }
  box.append(nextRow("Next: you", () => { commitTyped(); return countryProblem(); }, "you")); // one press: a country typed whole is taken, then on
}

/** Add or remove a province from the country being made. */
function toggleOwn(p) {
  const o = draft.own;
  if (o.provinces.has(p.id)) o.provinces.delete(p.id);
  else if (o.provinces.size >= 12) return toast("Twelve provinces at most to start.");
  else if (held(p.country).length <= 1) return toast(`${p.name} is the last province ${name(p.country)} holds.`);
  else o.provinces.add(p.id);
  map.refresh(); startScreen();
}

function youProblem() {
  if (draft.mode === "nation") return "";
  return crossesLine(Object.values(draft.character)).length ? "That character is refused: nothing sexual involving minors." : "";
}

function stepYou(box) {
  const modes = el("div", undefined, "modes");
  for (const [k, [label, what]] of Object.entries(MODES)) {
    const l = el("label"), r = el("input"), t = el("span");
    Object.assign(r, { type: "radio", name: "mode", value: k, checked: k === draft.mode });
    r.onchange = () => { draft.mode = k; startScreen(); };
    t.append(el("b", label), el("small", `You play as ${what}.${k === "citizen" ? " You cannot command the country; its government acts on its own." : ""}`)); l.append(r, t); modes.append(l);
  }
  box.append(el("h3", "How you play"), modes);
  if (draft.mode !== "nation") {
    const c = draft.character;
    box.append(el("h3", draft.mode === "leader" ? "You, the leader" : "You, a citizen"), el("p", "Invented, not a real person. Leave any field empty and the AI can fill it in.", "note"));
    for (const [k, label] of CHARACTER) {
      const input = Object.assign(el("input", undefined, "plain"), { type: "text", value: c[k], maxLength: 200 }), l = el("label");
      input.oninput = () => { c[k] = input.value; };
      l.append(label, input); box.append(l);
    }
    const r = el("div", undefined, "row");
    r.append(button("Fill the empty fields with AI", fillCharacter));
    box.append(r);
    if (draft.fill) box.append(connectBox({ route, title: connected(route) ? undefined : "Connect an AI to fill the fields", error: draft.fill.error, again: fillCharacter, connected: fillCharacter, note: toast, cancel: () => { draft.fill = null; startScreen(); } }));
  }
  box.append(nextRow("Next: begin", youProblem, "begin"));
}

function ownName() { return draft.kind === "own" ? draft.own.name.trim() : name(draft.country); }
async function fillCharacter() {
  const why = youProblem(); if (why) return toast(why);
  draft.fill = { prompt: characterPrompt(ownName() || "their country", draft.mode, draft.character, scen().world?.where || (scen().alt ? `an alternate history that never happened, on ${fmtDate(scen().start)}. Where history turned: ${scen().alt.turn}` : undefined)) };
  if (!connected(route)) { startScreen(); return; } // the connect box shows, and asks once an AI is connected
  toast("Asking the AI...");
  try { takeCharacter(await call(draft.fill.prompt, "character")); } catch (e) { draft.fill.error = e.message; startScreen(); }
}
function takeCharacter(text) {
  const next = readCharacter(text, draft.character);
  if (CHARACTER.every(([k]) => next[k] === draft.character[k])) { draft.fill.error = "Nothing could be read from that reply."; startScreen(); return; }
  if (crossesLine(Object.values(next)).length) { draft.fill.error = "That reply is refused: nothing sexual involving minors."; startScreen(); return; }
  draft.character = next; draft.fill = null; startScreen(); toast("Filled in.");
}

function stepBegin(box) {
  const s = scen(), c = draft.character, who = draft.mode === "nation" ? "the nation" : `${c.name || (connected(route) ? "a person the AI will name" : "a person with no name yet (you can give one under You)")}, ${MODES[draft.mode][0].toLowerCase()}`;
  const list = el("ul", undefined, "list");
  for (const t of [`Scenario: ${s.title}, from ${fmtDate(s.start)}.`, `Country: ${ownName()}${draft.kind === "own" ? ` (${draft.own.code}), your own, with ${draft.own.provinces.size} province${draft.own.provinces.size > 1 ? "s" : ""}` : ""}.`, `You play as ${who}.`,
    draft.mode === "citizen" ? "Your goal: an ambition you choose once in play, such as becoming a national figure or a house in order. The rules count it and say when it is met." : "Your goal: an ambition you choose once in play, such as a greater country, a ring of friends or five years of peace. The rules count it and say when it is met."]) { const li = el("li"); li.append(el("span", t)); list.append(li); }
  const r = el("div", undefined, "row");
  r.append(button("Begin", begin, "go"));
  box.append(el("h3", "Ready"), list, el("p", s.opening, "note"), ...ageFields(draft), ...destinyFields(draft), r);
}

function begin() {
  const why = countryProblem() || youProblem(); if (why) return toast(why);
  if (!accepted()) return acceptStep({ el, button, toast, box: $("start-box"), shell: $("start") }, begin, startScreen); // phase 4 hook: adults only, once
  replaceKept("A new game", beginNow);
}
function beginNow() {
  if (!draft) return;
  const s = scen(), own = draft.kind === "own", seed = [...crypto.getRandomValues(new Uint32Array(2))].map((v) => v.toString(36)).join("");
  const o = draft.own, code = own ? o.code : draft.country;
  const character = draft.mode === "nation" ? null : Object.fromEntries(Object.entries(draft.character).map(([k, v]) => [k, v.trim()]));
  state = newWorldGame(code, draft.mode, seed, {
    scenario: s,
    owners: own ? Object.fromEntries([...o.provinces].map((id) => [id, code])) : {},
    custom: own ? { code, name: o.name.trim(), colour: o.colour, history: o.history.trim() } : null,
    character,
    ...(draft.destiny ? { destiny: { armour: !!draft.armour, genre: draft.genre || "epic", reach: draft.reach || "story" } } : {}), // destiny hook: chosen here, once
  });
  startGrowth(state, geo(), { scenario: s, ...growthOptions({ age: draft.age, fall: draft.fall }) }); // story rules 14: works, ledgers, tempers, and the age and the fall chosen at the start, before the first restore point
  markTurn(state); // branches hook: the first restore point
  // cards lane hook (events.js seenIn): the cards seen in the other games here, newest first, so a new game does not deal them again at once
  if (typeof seenIn === "function") { try { const store = browser(), others = [keptNow()?.state, ...listSaves(store).map((x) => readSave(store, x.id))].filter((x) => x && x.seed !== state.seed); state.lately = seenIn(others); } catch { /* none kept */ } }
  past = []; draft = null; claim(); note("country"); // session log hook
  $("start").classList.remove("open"); map.refresh(); play(); guideOnce();
}

// ---- the game ----
function play() {
  if (!accepted()) return acceptStep({ el, button, toast, box: $("start-box"), shell: $("start") }, () => { $("start").classList.remove("open"); play(); }); // phase 4 hook: a kept game asks once too
  stage();
  $("top").hidden = false; $("dock").hidden = false;
  if (state.told) setTimeout(() => state?.told && toast(noteOf(state)), 3600); // features hook: a converted game says so
  startGrowth(state, geo(), growthOptions({ fall: state.fall })); // story rules 14: a game opened (or kept before rules 14) has its growth before the first turn, so the cards have something to show
  if (!state.age) setAge(state, ageOf(state).years); // growth hook: a game kept before the age began counts it from its first turn, fixed now
  dealColours(); // sheets hook: the deal round the scenario's, the player's and founded countries' own colours
  map.redraw(); showCountry(state.player);
  topBar(); dock(); legend();
}

function topBar() {
  const top = $("top"), who = el("button", undefined, "who"), chip = el("span", undefined, "chip");
  chip.style.background = colourOf(state.player) || ownerColour(state.player);
  const whoText = state.character?.name && state.mode !== "nation" ? `${state.character.name}, ${name(state.player)}` : name(state.player);
  who.append(chip, el("span", whoText, "name")); who.onclick = () => { showCountry(state.player); open(sheet === "realm" ? null : "realm"); }; who.title = `${whoText}. Your country: its state, your ambition, crises`; // features hook; beta-2 review: the name, cut short on a narrow band, in full
  const jumpPick = el("select", undefined, "plain");
  jumpPick.append(...JUMPS.map(([k, t]) => new Option(t, k))); jumpPick.value = jump.key; jumpPick.onchange = () => { jump = { ...jump, key: jumpPick.value }; keepPrefs(); topBar(); };
  jumpPick.setAttribute("aria-label", "How far to jump");
  const length = [];
  if (jump.key === "custom") {
    const n = Object.assign(el("input", undefined, "plain"), { type: "number", min: 1, max: 3650, value: jump.n, style: "width:72px" }), unit = el("select", undefined, "plain");
    unit.append(...UNITS.map(([k, t]) => new Option(t, k))); unit.value = jump.unit;
    n.setAttribute("aria-label", "How many"); unit.setAttribute("aria-label", "Of what");
    n.onchange = () => { jump = { ...jump, n: Number(n.value) || 1 }; keepPrefs(); }; unit.onchange = () => { jump = { ...jump, unit: unit.value }; keepPrefs(); };
    length.push(n, unit);
  }
  const date = el("span", undefined, "date"); date.append(el("b", fmtDate(state.date)), el("small", `Turn ${state.turn}`));
  const go = button(calling ? "Waiting..." : "Advance", advance, "go"); go.append(icon("go")); go.disabled = !!calling;
  // the Game menu says what it is: three lines and the word Menu, not a cog that looks like settings
  const menu = button("", () => open(sheet === "game" ? null : "game"), "plain menu"); menu.append(icon("menu"), el("span", "Menu")); menu.setAttribute("aria-label", "Game menu: saves, scenarios and the AI"); menu.setAttribute("aria-expanded", String(sheet === "game")); menu.title = "Game menu";
  const amb = ambitionChip(X); /* keyless hook: the ambition and how far along */
  if (amb.classList.contains("ask")) amb.onclick = toAmbition; // straight to the choices
  const asks = button("", () => open(sheet === "actions" ? null : "actions"), "plain needs"); // screen hook: how many matters wait, on the band
  // sheets hook: the war sheet from the band while the player is at war, and the recording switch says so while it is on (ruling 183 (2))
  const foes = state.mode === "citizen" ? [] : warsOf(state, state.player), war = foes.length ? button(`At war: ${foes.length === 1 ? name(foes[0]) : `${foes.length} wars`}`, () => open(sheet === "war" ? null : "war"), "plain atwar") : null;
  if (war) { war.setAttribute("aria-expanded", String(sheet === "war")); war.title = "The war sheet: fronts, held land, the war score and the peace table"; }
  const rec = recordingOn(route) ? el("span", "Recording", "mode recording") : null;
  if (rec) rec.title = recordingWords(route);
  // growth hook (capo-improve.md 1.4): the rank among nations, counted at the year's end, and the age's years left; past its end it opens the reckoning
  const rc = rankChip(state, R14), rank = rc ? button("", () => (rc.over ? ageSheet() : open(sheet === "realm" ? null : "realm")), "plain rank") : null;
  if (rank) { rank.append(el("span", rc.text, "long"), el("span", rc.short, "short")); rank.title = rc.title; rank.setAttribute("aria-label", rc.text); }
  top.replaceChildren(who, amb, ...(rank ? [rank] : []), asks, ...(war ? [war] : []), ...(rec ? [rec] : []),el("span", MODES[state.mode][0], "mode"), ...(state.sandbox ? [el("span", "Sandbox", "mode sandbox")] : []), date, jumpPick, ...length, ...connectLink(), go, menu);
  markNeeds();
}

// ---- screen hook (capo-improve.md 4): one "Needs your answer" list, its count on the band, and the Now playing card's line ----
const offerWords = (k) => (k === "peace" ? "peace" : k === "pact" ? "a pact of non-aggression" : treatyName(k));
const needs = () => (state ? needsAnswer(state, { name, place: (id) => world.provinces.get(id)?.name || id, what: offerWords, date: fmtDate, seats: seatsFor(state),
  card: (ev) => { const c = eventCardOf(ev.id); return c ? fillCard(c.title, ev.x, geo(), state) : ""; } }) : []);
/** The band's count and the card's line, as the game stands now. */
function markNeeds() {
  const n = state ? openCount(needs()) : 0, chip = $("top").querySelector("button.needs");
  if (chip) { chip.hidden = !n; chip.textContent = `${n} to answer`; chip.setAttribute("aria-label", said(countWords(n))); chip.title = said(countWords(n)); }
  tellStage({ ...stageLine(state, { name, open: n, calling: !!calling }), line: said(stageLine(state, { name, open: n, calling: !!calling }).line) });
}
// where each kind of matter is answered on its sheet: the heading of its card there
const ANSWERED_AT = { call: "A call to arms", demand: "A demand on you", tribute: "A demand for tribute", incident: "A border incident", offer: "Offers to you" };
/** The list at the top of the drawer: each row opens the sheet that answers it, at the place it is answered. Null when none waits. */
function needsBox() {
  const rows = needs();
  if (!rows.length) return null;
  const box = el("section", undefined, "needs"), n = openCount(rows), h = el("h3", "Needs your answer"), list = el("ul", undefined, "list");
  h.append(" ", el("span", String(n), "count"));
  box.setAttribute("aria-label", said(countWords(n)));
  list.append(...rows.map((r) => {
    const li = el("li", undefined, r.done ? "done" : ""), b = button("", () => goAnswer(r), "plain");
    b.append(el("span", r.text, "what"), el("small", r.sub), el("span", r.done ? "Answered" : r.tag, "tag"));
    b.setAttribute("aria-label", `${r.text}. ${r.sub}. ${r.done ? "Answered, and can be changed" : r.tag}.`);
    li.append(b);
    return li;
  }));
  box.append(h, list);
  return box;
}
function goAnswer(r) {
  if (r.tab) ledgerTab = r.tab;
  open(r.sheet);
  const box = $("sheet"), at = r.kind === "card" ? box.querySelector(".eventcard h3") : r.kind === "owed" ? box.querySelector(".eventcard.owed h3") : [...box.querySelectorAll("h3")].find((x) => x.textContent === ANSWERED_AT[r.kind]);
  if (!at) return;
  at.style.scrollMarginTop = `${box.querySelector(".head")?.offsetHeight || 0}px`;
  at.scrollIntoView({ block: "start" });
  land(at);
}

const DOCK = [["actions", "Actions"], ["chats", "Chats"], ["ledger", "Ledger"], ["advisors", "Advisors"], ["master", "Game Master"]];
function dock() {
  const unread = state && state.log.length && state.turn > (state.seen || 0);
  $("dock").replaceChildren(...DOCK.map(([k, t]) => {
    const label = k === "chats" && state?.mode === "citizen" ? "Contacts" : k === "advisors" && state?.mode === "citizen" ? "Circle" : t;
    const b = button("", () => open(sheet === k ? null : k), ""); b.append(icon(k), el("span", label)); b.setAttribute("aria-pressed", String(sheet === k));
    if (k === "ledger" && unread) { b.append(el("span", undefined, "dot")); b.setAttribute("aria-label", "Ledger, new"); }
    return b;
  }));
}

function open(which) {
  const was = sheet;
  sheet = which;
  const box = $("sheet");
  dock();
  $("top").querySelector("button.menu")?.setAttribute("aria-expanded", String(which === "game"));
  if (was === "game" && which !== "game") topBar(); // an AI connected or let go in the Game menu shows or hides Connect an AI
  if (was === "realm" && state) topBar(); // keyless hook: an ambition chosen or given up on the sheet shows beside the country's name
  if (!which) { box.classList.remove("open"); land(was === "game" ? $("top").querySelector("button[aria-label^=Game]") : (was === "realm" && $("top").querySelector(".amb")) || $("dock").children[DOCK.findIndex(([k]) => k === was)]); return; }
  if (which === "ledger" && state.seen !== state.turn) { state.seen = state.turn; save(); dock(); }
  if (was !== which) note({ ledger: "ledger", chats: "chats", advisors: "advisers" }[which]); // session log hook
  box.replaceChildren();
  ({ actions, chats, ledger, advisors, master, game: gameSheet, shelf: shelfSheet, war: warSheet, ...moreSheets(X) }[which])(box); // sheets hook: war // shelf hook: shelfSheet // features hook: the country sheet and the scene
  if (which === "actions") { box.prepend(...notices(X), ...eventNotice(X), ...pressNotices(X)); for (const b of box.querySelectorAll("button")) if (b.textContent === "Choose an ambition") b.onclick = toAmbition; } // features hook: a converted game's note, a demand on you, the ambition nudge; keyless hook: a border incident, a call to arms
  if (which === "actions" && state.owed && (!state.event || Number.isInteger(state.event.pick))) { // cards hook (lane B, story rules 12): a turn of several months may owe a second card, offered once the first is answered
    const owed = eventNotice({ ...X, g: () => ({ ...state, event: state.owed }) }), first = box.querySelector(".eventcard");
    for (const e of owed) e.classList?.add("owed");
    if (first) first.after(...owed); else box.prepend(...owed);
  }
  if (state && which !== "game" && which !== "shelf") { const n = needsBox(); if (n) box.prepend(n); } // screen hook: one list at the top of the drawer
  const head = el("div", undefined, "head"), title = box.querySelector("h2"), shut = button("", () => open(null), "ic");
  shut.append(icon("close")); shut.setAttribute("aria-label", "Close");
  head.append(title || el("h2", ""), shut); box.prepend(head);
  box.classList.add("open");
  if (was !== which) land(head.firstChild);
  if (state) markNeeds(); // an answer given on a sheet changes the count
}

/** Choose an ambition: the country sheet, scrolled to its choices, with the first one in hand. */
function toAmbition() {
  open("realm");
  const box = $("sheet"), head = [...box.querySelectorAll("h3")].find((h) => h.textContent === "Your ambition");
  if (!head) return;
  let first = null;
  for (let n = head.nextElementSibling; n && n.tagName !== "H3" && !first; n = n.nextElementSibling) first = n.matches("button") ? n : n.querySelector("button");
  head.style.scrollMarginTop = `${box.querySelector(".head")?.offsetHeight || 0}px`; // clear of the sheet's sticky head
  head.scrollIntoView({ block: "start" });
  land(first || head);
}

// a council member's likes in words, not order codes (beta polish): "war and attacks", not "war, attack"
const VERB_WORDS = { WAR: "war", ATTACK: "attacks", PEACE: "peace", GIVE: "giving up land", TREATY: "treaties", PACT: "pacts", BREAK: "broken treaties", TRIBUTE: "paying tribute", DEMAND: "demands" };
const verbWords = (v) => VERB_WORDS[String(v).toUpperCase()] || String(v).toLowerCase();
const andList = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}`);

function actions(box) {
  const input = el("textarea", undefined, "plain"), list = el("ul", undefined, "list"), ai = connected(route);
  input.rows = 3; input.maxLength = 600; input.placeholder = ai ? `What do you do? For example: ${example("act", "Offer our neighbours a trade pact, and quietly move troops to the border.")}` : "What do you do? For example: answer the open card in your own words, propose a trade treaty to a neighbour by name, or raise taxes.";
  input.setAttribute("aria-label", "A new action");
  // typed hook: with no AI the rules read the words at once and say what they made of them; nothing that does not match is kept
  const add = () => { const t = input.value.trim(); if (!t) return; if (ai) state.actions = [...(state.actions || []), t]; else { const r = takeTyped(state, geo(), t); note(r.kind === "none" ? "typed-not" : "typed"); state.typed = [...(state.typed || []), { text: t.slice(0, 200), said: r.said, turn: state.turn }].slice(-6); toast(shownText(r.said)); } save(); open("actions"); }; // beta-2 review: the echo names a country, never by its code
  input.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); add(); } };
  list.append(...(state.actions || []).map((a, i) => {
    const li = el("li"), o = (state.orders || []).find((x) => x.text === a), plan = o?.verb === "ATTACK" && attackPlan(state, geo(), state.player, o.target, o, turnAttacks());
    const ans = o?.verb === "TREATY" && !state.offers.some((x) => x.from === o.target && x.kind === o.detail) && answer(o.target, o.detail);
    li.append(el("span", plan?.ok ? `${shownText(a)} Odds: ${oddsLine(plan.chance)}.` : ans ? `${shownText(a)} ${answerWords(ans, { who: name(o.target), what: treatyName(o.detail), asker: name(state.player), name, short: true })}` : shownText(a)), button("Remove", () => { state.actions.splice(i, 1); state.orders = (state.orders || []).filter((x) => x.text !== a); save(); open("actions"); }));
    return li;
  }));
  // suggested orders, built from the state of the game, each with the answer or the odds the rules would give today
  const ideas = el("div", undefined, "row"), hints = el("ul", undefined, "list");
  hints.append(...suggest(state, geo()).map(({ note, ...o }) => { const li = el("li"); li.append(el("span", `${shownText(o.text)} ${note}`), button("Order", () => order(o))); return li; }));
  // ideas are actions in your own words: only an AI reads them, so with no AI they are not offered (beta-1 review S6)
  if (ai) for (const t of ["Strengthen the army.", "Spend on schools and hospitals."]) ideas.append(button(t, () => { state.actions = [...(state.actions || []), t]; save(); open("actions"); }));
  const go = el("div", undefined, "row");
  go.append(button(ai ? "Add" : "Add (read by the rules)", add), button(jump.key === "custom" ? `Advance ${jump.n} ${jump.unit}` : `Advance: ${JUMPS.find((j) => j[0] === jump.key)[1].toLowerCase()}`, advance, "go"), ...connectLink());
  // offers as cards: one tap accepts, and the rules carry it out whether or not the AI writes it down
  const offers = el("ul", undefined, "list");
  offers.append(...state.offers.map((o) => {
    const li = el("li"), peace = o.kind === "peace", pact = o.kind === "pact", what = peace ? "peace" : pact ? "a pact of non-aggression" : treatyName(o.kind), verb = peace ? "PEACE" : pact ? "PACT" : "TREATY"; // round 3 hook: a pact offered to you
    const mine = (state.orders || []).find((x) => x.verb === verb && x.target === o.from), taken = !!mine, counter = peace && !!mine?.detail; // beta-2 review: your own terms in reply are not an acceptance
    li.append(el("span", `${name(o.from)} offers ${what} (${fmtDate(o.date)}).`), ...(taken && !counter ? [el("b", "Accepted")] : [...(counter ? [el("b", "Your own terms proposed")] : []), button("Accept", () => order({ text: `Accept ${name(o.from)}'s offer of ${what}.`, verb, target: o.from, detail: peace || pact ? "" : o.kind }))]),
      button("Decline", () => { state.offers = state.offers.filter((x) => x !== o); const old = (state.orders || []).find((x) => x.verb === verb && x.target === o.from); state.orders = (state.orders || []).filter((x) => x !== old); state.actions = (state.actions || []).filter((x) => x !== old?.text); save(); open("actions"); }));
    return li;
  }));
  const lead = ai ? el("p", "Write what you do, in your own words, as many as you like. The AI reads them all and proposes moves; the rules decide what stands: wars, peace, treaties, attacks and handovers.", "note")
    : el("p", "Give orders from a province's card: treaties, pacts, demands, war, attacks and missions. Or write what you do in your own words: with no AI the rules read it at once, as an answer to the open card, an order a card would give, or a policy at home, and say plainly what they understood. The rules carry it out when you advance.", "note");
  const heard = (state.typed || []).filter((x) => x.turn === state.turn), understood = el("ul", undefined, "list");
  understood.append(...heard.map((x) => { const li = el("li"); li.append(el("span", `"${x.text}": ${shownText(x.said)}`)); return li; }));
  box.append(el("h2", "Actions"), ...(state.offers.length ? [el("h3", "Offers to you"), offers] : []), lead, ...(list.children.length ? [list] : ai ? [list] : []), input, ...(heard.length && !ai ? [el("h3", "What the rules made of your words"), understood] : []), go, ...(hints.children.length ? [el("h3", "Suggested, with the rules' answer"), hints] : []), ...(ai ? [el("h3", "Ideas"), ideas] : []));
  if (ai && !pending) box.append(estimatePart()); // sheets hook: the price before the turn (capo-improve.md 2.6)
  if (pending) box.append(pending.review ? reviewBox() : turnBox());
  // after an AI fails, the rules-only turn waits here
  if (pending && !pending.review && !calling && connected(route)) { const r = el("div", undefined, "row"); r.append(button("Advance by the rules alone", rulesOnly)); box.append(r); }
}

// ---- sheets hook: the AI desk's estimate before a turn, and the recording switch (capo-improve.md 2.6, ruling 183 (2)) ----
// Lane D's site/ai.js keeps the price table (site/prices.json), the player's own prices and the switch, and ask() writes the
// recording itself while the switch is on; this page only shows them.
loadPrices().then(() => { if (state && (sheet === "actions" || sheet === "game")) open(sheet); }, () => {});
/** "This turn: about 6,200 tokens in, up to 1,800 out; about 0.030 US dollars.", the game so far, fifty turns, and the date of the price. */
function estimatePart() {
  let e = null;
  try { const acts = state.actions || []; e = turnEstimate(route, turnPrompt(acts, jumpFrom(state.date, jump), jump.key === "auto"), logOf(state.seed), "turn"); } catch { return el("p", "This turn: no estimate could be made.", "note estimate"); }
  const p = el("div", undefined, "estimate");
  p.append(...e.words.map((w) => el("p", w, e.price?.old && /may be out of date/.test(w) ? "warn" : "note")), ...(recordingOn(route) ? [el("p", recordingWords(route), "warn recording")] : []));
  return p;
}
/** The AI desk's own part in the Game menu: the estimate, a price of the player's own, and the recording switch, off by default. */
function deskPart() {
  const box = el("div", undefined, "deskpart"), on = recordingOn(route), l = el("label", undefined, "row"), c = Object.assign(el("input"), { type: "checkbox", checked: on });
  c.onchange = () => { setRecording(route, c.checked); topBar(); open("game"); };
  l.append(c, " Record prompts and replies");
  box.append(el("h3", "The AI desk"), ...(connected(route) && state ? [estimatePart(), pricePart()] : [el("p", "With an AI connected, each turn shows its likely size and price here and under Actions before you advance.", "note")]), l,
    el("p", on ? recordingWords(route) : "Off. When on, the prompts sent and the replies read are kept on this computer (in the app, in its data folder), for you to look over. Nothing is sent anywhere else.", on ? "warn" : "note"));
  return box;
}
/** The model's price as Capo knows it, and the player's own price for it (US dollars a million tokens), or the table's again. */
function pricePart() {
  const p = priceFor(route), row = el("div", undefined, "row price"), box = el("div", undefined, "ownprice");
  const field = (label, v) => { const i = Object.assign(el("input"), { type: "number", min: "0", step: "0.01", value: v ?? "" }); i.style.width = "6em"; i.setAttribute("aria-label", label); return i; };
  const inP = field("Your price for a million tokens in", p?.own ? p.in : ""), outP = field("Your price for a million tokens out", p?.own ? p.out : "");
  row.append(el("span", "In"), inP, el("span", "out"), outP, button("Use my price", () => { if (inP.value === "" || outP.value === "") return toast("Give both prices, in US dollars a million tokens."); setPrice(route, { in: inP.value, out: outP.value }); open("game"); }),
    ...(p?.own ? [button("Use the table's price", () => { setPrice(route, null); open("game"); })] : []));
  box.append(el("p", p ? (p.own ? `Your own price: ${p.in} in, ${p.out} out, US dollars a million tokens.` : `The table's price: ${p.in} in, ${p.out} out, US dollars a million tokens, checked ${p.checked || "on an unknown day"}.`) : "No price is known for this model. You may enter its price yourself.", "note"), row);
  return box;
}

// ---- sheets hook: the map's dealt colours (capo-improve.md 3.3) round the game's own, and "Deal the colours again" ----
// A game begun under rules older than 12 keeps the old colours by code until its player deals them; the choice is kept by game.
const COLOURS = "capo-colours-1";
const oldColours = () => { try { return JSON.parse(localStorage.getItem(COLOURS) || "{}") || {}; } catch { return {}; } };
function keepColours(seed, old) { const o = oldColours(); o[seed] = old ? 1 : 0; try { localStorage.setItem(COLOURS, JSON.stringify(o)); } catch { /* this visit only */ } } // 0: dealt by the player's choice, never marked old again
/** The colours that are a game's own: a scenario's lands, the player's own country, and countries founded in play. */
function ownColours(g = state || scen()) {
  const out = {};
  for (const [c, l] of Object.entries(g?.alt?.lands || {})) if (l?.colour) out[c] = l.colour;
  for (const [c, l] of Object.entries(g?.lands || {})) if (l?.colour) out[c] = l.colour;
  const me = g?.custom || custom(); if (me?.code && me.colour) out[me.code] = me.colour;
  return out;
}
const dealColours = () => map?.deal(state && oldColours()[state.seed] ? false : ownColours());
function coloursPart() {
  const box = el("div"), row = el("div", undefined, "row"), old = !!oldColours()[state.seed];
  row.append(button("Deal the colours again", () => { keepColours(state.seed, false); dealColours(); toast("The colours are dealt again: neighbours never share one, and your own colours stay."); open("game"); }));
  box.append(el("h3", "Map colours"), el("p", old ? "This game keeps the colours it began with. Deal them again and no two neighbours share a colour; your country's own colour and the scenario's stay." : "Dealt so no two neighbours share a colour; your country's own colour and the scenario's stay. Deal them again after a game from an older version.", "note"), row);
  return box;
}

/** The moves the AI read for the player's country, each with a tick, before the rules run. */
function reviewBox() {
  const { r, list } = pending.review, wrap = el("div"), ul = el("ul", undefined, "list"), go = el("div", undefined, "row");
  ul.append(...list.map((x) => { const li = el("li"), l = el("label"), c = Object.assign(el("input"), { type: "checkbox", checked: true }); c.dataset.i = x.i; l.append(c, ` ${x.text}`); li.append(l); return li; }));
  go.append(button("Run the rules", () => settleTurn(untick(r, list, [...ul.querySelectorAll("input")].filter((c) => !c.checked).map((c) => Number(c.dataset.i)))), "go"), button("Back", () => { pending.review = null; open("actions"); }));
  wrap.append(el("h3", "Your moves, before the rules run"), el("p", "The AI read these moves for your country out of your actions. Untick any you did not mean: it is left out, and the rules never see it.", "note"), ul, go);
  return wrap;
}
/** A turn with no AI: orders by card are carried out, other countries move by rule, and the rules tell it as a gazette (keyless hook). Asked in the page once a browser, then at once. */
const RULES_OK = "capo-rules-ok";
// the map view and the length of a turn are kept in this browser, so a reload keeps them
const PREFS = "capo-story-prefs";
const keepPrefs = () => { try { localStorage.setItem(PREFS, JSON.stringify({ view, jump })); } catch { /* kept for this visit only */ } };
function loadPrefs(select) {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(PREFS) || "null"); } catch { /* nothing kept */ }
  if (typeof o?.view === "string" && [...select.options].some((x) => x.value === o.view)) { view = o.view; select.value = view; }
  const j = o?.jump;
  if (j && JUMPS.some(([k]) => k === j.key)) jump = { key: j.key, n: Math.max(1, Math.min(3650, Math.round(Number(j.n) || 1))), unit: UNITS.some(([k]) => k === j.unit) ? j.unit : "weeks" };
}
const rulesSeen = () => { try { return localStorage.getItem(RULES_OK) === "1"; } catch { return false; } };
function rulesOnly() {
  const first = !rulesSeen(); // said once a browser: what moved the world, and where an AI is set up
  try { localStorage.setItem(RULES_OK, "1"); } catch { /* said again next time */ }
  if (pending.tried) logRules(); // airun hook: the AI was asked this turn and gave nothing usable
  // orders by card are read; actions in the player's own words wait for a turn told by an AI
  const cards = byRules(state); // typed hook: orders, a policy and a build read by rule are carried out (beta-3 review Capo 2)
  const own = pending.actions.filter((a) => !cards.has(a));
  pending.actions = pending.actions.filter((a) => cards.has(a));
  settleTurn({ rules: true, events: [], moves: [], news: [], summary: "", dropped: [], stop: pending.to }, // keyless hook: the turn's summary is the gazette's first sentence
    `${own.length ? ` ${own.length} action${own.length > 1 ? "s" : ""} in your own words kept for a turn told by an AI.` : ""}${first ? " The rules moved the world. To have turns told as a story, use Connect an AI." : ""}`);
  if (own.length) { state.actions = own; save(); }
}
/** With no AI: a small way to connect one, beside Advance from the first turn (ruling 151; beta-1 review M17: the tour points at it). */
function connectLink() {
  if (connected(route)) return [];
  const b = button("Connect an AI", () => { open("game"); const p = $("sheet").querySelector(".aipanel"); p?.scrollIntoView?.({ block: "start" }); land(p?.querySelector("h3")); }, "connect");
  b.title = "How Capo reaches an AI, in the Game menu";
  return [b];
}

// ---- AI wiring (p5-ai): the connect box, the waiting box and the AI settings are built in site/ai.js ----
function waiting() { return waitBox(stopCall); }
/** A turn waiting for the AI's reply: the waiting box, or the error and Ask again. With no AI a turn never waits: the rules move it at once. */
function turnBox() {
  if (calling) return waiting();
  return connectBox({ route, error: pending.error, again: viaAddress, connected: viaAddress, note: toast,
    cancel: () => { pending = null; open("actions"); } });
}

/** The turn's prompt as it would be sent now: for Advance, and for the AI desk's estimate before it. */
const turnPrompt = (acts, to, auto, g = geo()) => worldPrompt(state, { name, neighbours: landNeighbours, across: seaNeighbours, size: (c) => held(c).length, geo: g, places: placesFor(state, g, [...world.provinces.keys()]), talk: talkLines(state, { name }), disputes: disputeLines(), limit: promptLimit(route) }, acts, to, auto);
function advance() {
  if (calling) return toast("Capo is already waiting for the AI.");
  const typed = (sheet === "actions" && $("sheet").querySelector("textarea[aria-label='A new action']")?.value.trim()) || "";
  if (typed) { if (connected(route)) state.actions = [...(state.actions || []), typed]; else { const r = takeTyped(state, geo(), typed); note(r.kind === "none" ? "typed-not" : "typed"); state.typed = [...(state.typed || []), { text: typed.slice(0, 200), said: r.said, turn: state.turn }].slice(-6); toast(r.said); } save(); } // typed hook
  const acts = state.actions || [], bad = crossesLine(acts);
  if (bad.length) return toast(`Action ${bad.join(", ")} is refused: nothing sexual involving minors.`);
  note("advance"); // session log hook: the first since the page opened is written as the first Advance
  const to = jumpFrom(state.date, jump);
  const g = geo();
  const auto = jump.key === "auto";
  pending = { prompt: turnPrompt(acts, to, auto, g), to, auto, actions: acts };
  // with no AI, Advance moves the world by the rules at once, the first time too (beta-1 review M15: one press, no question)
  if (!connected(route)) return rulesOnly();
  open("actions");
  viaAddress();
}
// one call to an AI at a time, which can be stopped; ask() gives up when nothing arrives for two minutes
let calling = null, fell = [], tried = []; // fell: a line for each route that could not answer the last call, before a backup did; tried: each attempt, as counts (airun hook)
onHeld(toast); // said once a day: the game goes on without the AI calls nobody asked for
async function call(prompt, kind = "turn") {
  if (calling) throw new Error("Capo is already waiting for the AI.");
  calling = new AbortController(); fell = []; tried = [];
  const w = watch(route); // the waiting box's clock and the text as it arrives (p5-ai)
  topBar(); if (sheet) open(sheet);
  try {
    return await ask(route, prompt, calling.signal, { kind, ...w, onFall: (lines) => { fell = lines; }, onCall: (x) => tried.push(x) }); // ask() records the call itself while the switch is on (ruling 183 (2))
  }
  finally { w.done(); calling = null; topBar(); }
}
const stopCall = () => calling?.abort("stop");
async function viaAddress() {
  if (calling) return toast("Capo is already waiting for the AI.");
  pending.error = "";
  try { const text = await call(pending.prompt); pending.falls = fell; pending.tried = tried; finish(text); } catch (e) { logCalls("turn", tried); note("error"); if (pending) { pending.tried = true; pending.error = e.message; open("actions"); } toast(e.message); }
}
function finish(text) {
  // lane D: the province lookup lets the record's checks know held land told as annexed by the place's name
  const r = readWorldReply(text, state, (c) => homes.has(c) || custom()?.code === c || !!founded(c) /* round 3 hook */, pending.to, pending.auto, codeOf, name, (id) => world.provinces.get(id)?.name || "");
  // airun hook: the AI's reply, as the game read it (a sample reply asks no AI and is not logged)
  const calls = Array.isArray(pending.tried) ? pending.tried : null, end = (outcome, why) => { if (calls) { logCalls("turn", calls, { outcome, why }); pending.tried = true; } };
  if (!r.matched && declined(text)) { end("refused", MENDS.declined); pending.error = DECLINED; open("actions"); return; } // plan 2.6: a plain refusal is named
  if (!r.matched) { end("failed", MENDS.unmatched); pending.error = `That reply is not for this turn: it must start with TURN: ${turnCode(state)}.`; open("actions"); return; }
  if (!r.events.length && !r.thin) { end("failed", MENDS.noevents); pending.error = `No event could be read${r.dropped.length ? `: ${r.dropped.slice(0, 3).join("; ")}` : ""}.`; open("actions"); return; } // thin: the gazette tells the turn
  { // p98 hook: the trim and the states check join the reasons
    const why = [...(r.dropped.length ? [MENDS.dropped(r.dropped.length)] : []), ...(r.left?.dead ? [MENDS.dead(r.left.dead)] : []), ...(r.left?.pact ? [MENDS.pact(r.left.pact)] : []), ...(r.left?.states ? [MENDS.states(r.left.states)] : []), ...(r.trim ? [MENDS.trimmed(r.trim.lines)] : []), ...(r.thin ? [MENDS.thin] : [])];
    end(r.dropped.length ? "repaired" : "ok", why.length ? why : "");
  }
  // moves the AI wrote for the player's country, beyond the orders given by card, are shown for a tick first
  const list = reviewMoves(state, r.moves, pending.actions, geo()).filter((x) => !x.card);
  if (list.length) { pending.review = { r, list }; pending.error = ""; open("actions"); return; }
  settleTurn(r);
}
function settleTurn(r, note = "") {
  remember(`turn ${state.turn}`);
  let was = null;
  try { was = motion?.before(state) || null; } catch { /* looks only: a turn never waits on the map */ } // lane E: who stood where, before the turn closes
  const first = state.date; // growth hook: the day this turn began, so the turn that crosses the age's end reckons it
  const { receipt } = closeTurn(state, r, geo(), pending.actions);
  if (pending.falls?.length) state.log[state.log.length - 1].falls = pending.falls.slice(0, 4); // the receipt names each backup route used
  markTurn(state); // branches hook: a restore point at the start of the turn now beginning
  pending = null; save(); topBar(); ledgerTab = "events"; map.refresh();
  try { shownTurn = motion && was ? motion.play(receipt, was, state).told.length > 0 : false; } catch { shownTurn = false; } // lane E: the turn told in moments
  open("ledger");
  const how = endings(X, state.log[state.log.length - 1]); // keyless hook: an ambition met, or the end of a country
  if (how) recordPlay(capoEnd(state, how, { rules: !!r.rules, began: opened }), { b: bridge }); // play record hook: kept on this computer, never sent
  else if (ageNow(state, first).reckon) ageSheet(); // growth hook: the end of the age, once, on the turn that crosses it; the game plays on
  if (picked && $("card").style.display === "block") card(world.provinces.get(picked)); // the card as the world now stands: no stale order
  const changed = receipt.filter((x) => x.ok && / takes it from | hands /.test(x.text)).length;
  toast(`Now ${fmtDate(state.date)}.${changed ? ` ${changed} province${changed > 1 ? "s" : ""} changed hands.` : ""}${note}`);
}

function ledger(box) {
  const tabs = el("div", undefined, "row");
  for (const [k, t] of [["events", "Events"], ["news", "News"], ["world", "World"], ["log", "Chronicle"], ["people", "People"], ["promises", "Promises"]]) { const b = button(t, () => { ledgerTab = k; open("ledger"); }); b.setAttribute("aria-pressed", String(ledgerTab === k)); tabs.append(b); }
  box.append(el("h2", "Ledger"), tabs);
  { const b = button("Turns", () => { ledgerTab = "turns"; open("ledger"); }); b.setAttribute("aria-pressed", String(ledgerTab === "turns")); tabs.append(b); if (ledgerTab === "turns") { turnsTab(box, X); return; } } // features hook: every past turn in full
  const last = state.log[state.log.length - 1];
  if (ledgerTab === "events" && shownTurn) { const r = el("div", undefined, "row again"); r.append(button("Show the turn again", showAgain)); box.append(r); } // lane E: the map tells the last turn once more
  if (ledgerTab === "world") { worldTab(box); return; }
  if (ledgerTab === "people") { peopleTab(box); return; }
  if (ledgerTab === "promises") { promisesTab(box); return; } // story rules 11 hook
  if (ledgerTab === "news") {
    const papers = state.log.slice().reverse().flatMap((t) => { const front = (t.receipt || []).filter((x) => x.check).map((x) => `${x.check.band}: ${x.text.replace(/[.!?]$/, "")}.`); return [...(front.length ? [{ outlet: "From the front, as the rules decided", headline: `${front.length} attack${front.length > 1 ? "s" : ""} settled`, text: front.join(" "), when: t.to }] : []), ...(t.news || []).map((n) => ({ ...n, when: t.to }))]; });
    if (!papers.length) { box.append(el("p", "No papers yet. The press writes after each turn.", "note")); return; }
    const feed = el("ol", undefined, "feed");
    feed.append(...papers.slice(0, 24).map((n) => { const li = el("li"), from = el("div", `${n.outlet}, ${fmtDate(n.when)}`, "note"); from.prepend(fictionTag(el), " "); li.append(from, el("b", n.headline), ...(n.text ? [el("p", n.text)] : [])); return li; }));
    box.append(el("p", "What the world's press says. Papers can be slanted or wrong; the Events tab and the rules are what is true.", "note"), feed);
    return;
  }
  if (ledgerTab === "log") {
    if (!state.log.length) { box.append(el("p", "Nothing yet.", "note")); return; }
    // the chronicle: every turn the log still holds, then the eras older turns were folded into, newest first
    const feed = el("ol", undefined, "feed"), first = state.turn - state.log.length;
    const row = (when, did, told) => { const li = el("li"); li.append(el("div", when, "note"), ...(did ? [el("p", `${did}.`)] : []), ...(told ? [el("p", told, "note")] : [])); return li; };
    feed.append(...state.log.slice().reverse().map((t, i) => row(`${fmtDate(t.from)} to ${fmtDate(t.to)}, turn ${t.turn || state.turn - 1 - i}${t.branch ? `, line ${t.branch + 1}` : ""}`, factWords(factsOf(t.receipt), name), t.summary || `${t.events.length} events.`)),
      ...state.chron.eras.filter((e) => e.t0 < first).reverse().map((e) => row(`${fmtDate(e.from)} to ${fmtDate(e.to)}, turns ${e.t0} to ${e.t1}`, factWords(e.f, name), e.s.join(" ... "))));
    if (state.annals?.length) { const yrs = el("ol", undefined, "feed"); yrs.append(...state.annals.slice().reverse().map((a) => { const li = el("li"); li.append(el("div", String(a.y), "note"), el("p", a.text)); return li; })); box.append(el("h3", "The years"), yrs, el("h3", "Turn by turn")); } // depth hook: the year's paragraphs
    box.append(el("p", `Kept by the game, not by the AI: what the rules decided each turn, then how the turn was told. The AI is sent the same chronicle every turn, at the same length however long the game runs.${state.branch ? ` Settled turns played again after a take-back: ${state.branch}.` : ""}`, "note"), feed); return;
  }
  if (!last) { box.append(el("p", state.opening || "", "note"), el("p", "Nothing has happened yet. Write your actions and advance.", "note")); return; }
  if (!last.events.length) { gazetteView(box, last, X); return; } // keyless hook: a turn the rules moved alone is told as a gazette
  const feed = el("ol", undefined, "feed");
  for (const e of last.events) {
    const li = el("li"), when = button(`${fmtDate(e.date)}, ${name(e.at)}`, () => showCountry(e.at), "when");
    when.style.setProperty("--c", colourOf(e.at) || ownerColour(e.at));
    li.append(when, el("p", e.text)); feed.append(li);
  }
  box.append(el("p", last.summary, "note"), feed);
  if (last.told?.length) box.append(el("h3", "At the front, told with the result known"), ...last.told.map((x) => el("p", `${world.provinces.get(x.at)?.name || x.at}, ${x.band}: ${x.text}`)));
  if (last.advice) box.append(el("h3", `Your trusted adviser, ${last.advice.name}`), el("p", `${last.advice.word}: ${last.advice.text}`));
  const fellTo = (Array.isArray(last.falls) ? last.falls : []).filter((t) => typeof t === "string").map((t) => { const li = el("li", undefined, "news"); li.append(el("span", "•", "mark"), el("span", t)); return li; }); // a backup route answered
  if (last.receipt?.length || fellTo.length) {
    const list = el("ul", undefined, "list");
    // a tick for what went your way, a cross for a move refused or a check failed, a dot for news of the world
    const kind = (x) => (x.offer ? "news" : !x.ok ? "no" : x.check?.band === "failed" ? "lost" : x.country === state.player && (x.check || x.fact) ? "yes" : "news");
    list.append(...(last.receipt || []).map((x) => { const k = kind(x), li = el("li", undefined, k); li.append(el("span", { yes: "✓", no: "✗", lost: "✗", news: "•" }[k], "mark"), ...(x.check ? [el("b", `${x.check.band}: `)] : []), el("span", `${x.text.replace(/[.!?]$/, "")}.`)); return li; }));
    list.append(...fellTo);
    box.append(el("h3", "What the rules decided"), list, ...missionReports(last, X)); // phase 4 hook: missions step by step
  }
  if (last.dropped.length) box.append(el("p", `Left out of the reply: ${last.dropped.join("; ")}.`, "note"));
}

/** The story's memory beyond the chronicle: people (pin the ones to keep for good) and open threads. */
function peopleTab(box) {
  const ul = el("ul", undefined, "list"), th = el("ul", undefined, "list"), again = () => { save(); open("ledger"); };
  ul.append(...state.people.slice().sort((a, b) => !!b.pin - !!a.pin || b.seen - a.seen).map((p) => {
    const li = el("li");
    li.append(el("span", `${p.name}${p.role ? `, ${p.role}` : ""}${p.country ? ` (${name(p.country)})` : ""}${p.line ? `: ${p.line}` : ""} First met turn ${p.first}, last heard of turn ${p.seen}.`),
      button(p.pin ? "Unpin" : "Pin", () => { const why = pin(state, p.name, !p.pin); if (why) return toast(why); again(); }), button("Forget", () => { forget(state, p); again(); }));
    return li;
  }));
  th.append(...state.threads.map((t) => { const li = el("li"); li.append(el("span", `${t.title}: ${t.state} Open since turn ${t.t0}, last touched turn ${t.t}.`), button("Close", () => { state.threads = state.threads.filter((x) => x !== t); again(); })); return li; }));
  box.append(el("p", "Kept by the game, not by the AI. Twelve people are sent to the AI each turn: your council, the people you chat with and the people you pin, always; the rest by who was mentioned most recently. Up to six threads stay open; one that nothing touches for twelve turns closes by rule and is noted in the chronicle.", "note"),
    el("h3", "People"), state.people.length ? ul : el("p", "Nobody yet. The AI may name people as the story goes; the game then follows each mention.", "note"),
    el("h3", "Open threads"), state.threads.length ? th : el("p", "None yet.", "note"));
}

/** Promises kept by the rules (story rules 11): open, kept and broken, the player's own first. */
function promisesTab(box) {
  const me = state.player, all = (state.promises || []).slice().sort((a, b) => (b.from === me || b.to === me) - (a.from === me || a.to === me) || (a.due < b.due ? -1 : 1));
  const list = (status, empty) => { const ul = el("ul", undefined, "list"), rows = all.filter((p) => (status === "open" ? p.status === "open" : status === "kept" ? p.status === "kept" : p.status === "broken" || p.status === "lapsed")); ul.append(...(rows.length ? rows.map((p) => { const li = el("li", undefined, p.status === "broken" ? "no" : p.status === "kept" ? "yes" : "news"); li.append(el("span", `${promiseWords(p, name)}.`)); return li; }) : [el("li", empty)])); return ul; };
  box.append(el("p", "Kept by the rules, never by the AI: promises made by a pact of non-aggression, by tribute, or by your answer on a card. The rules settle each one on the day it falls due, by a fixed test. A line of the AI's that tells of war between pact partners with no move proposing it is left out of the turn, and listed under Left out.", "note"),
    el("h3", "Open"), list("open", "None open."), el("h3", "Kept"), list("kept", "None kept yet."), el("h3", "Broken or lapsed"), list("broken", "None broken."));
  if (state.tombs?.length) box.append(el("p", `The game also keeps ${state.tombs.length} of the dead and retired beyond the forty it holds, so no later line can bring them back.`, "note"));
}

function worldTab(box) {
  const me = state.player, wars = state.wars.map((w) => w.pair.split("|")), list = (items, empty) => { const ul = el("ul", undefined, "list"); ul.append(...(items.length ? items : [empty]).map((t) => { const li = el("li"); li.append(el("span", t)); return li; })); return ul; };
  const taken = Object.entries(state.owners).map(([id, c]) => `${world.provinces.get(id).name}: held by ${name(c)}, taken from ${name(world.provinces.get(id).country)}`);
  box.append(el("h3", "Wars"), list(wars.map(([a, b]) => `${name(a)} and ${name(b)}, since ${fmtDate(state.wars.find((w) => w.pair === [a, b].join("|")).since)}`), "No wars."),
    el("h3", "Treaties"), list(state.treaties.map((t) => { const [a, b] = t.pair.split("|"); return `${name(a)} and ${name(b)}: ${t.kind}`; }), "No treaties."),
    el("h3", "Offers to you"), list(state.offers.map((o) => `${name(o.from)} offers ${o.kind === "peace" ? "peace" : treatyName(o.kind)} (${fmtDate(o.date)}). Answer it under Actions.`), "None."),
    el("h3", "Where you stand"), list([...new Set([...Object.keys(state.rel).filter((k) => k.split("|").includes(me)).map((k) => k.split("|").find((c) => c !== me)), ...warsOf(state, me), ...treatiesOf(state, me).map((t) => t.with)])].filter((c) => relOf(state, me, c)).map((c) => `${name(c)}: ${stand(c)}`), "Neutral with everyone: nothing has yet moved a relation."),
    el("h3", "Land that has changed hands"), list(taken, "None yet."),
    ...(state.facts?.length ? [el("h3", "Story facts"), list(state.facts.map((f) => f.text), "")] : []),
    ...(state.edits?.length ? [el("h3", "Changed by hand (Sandbox)"), list(state.edits.map((e) => `${fmtDate(e.date)}: ${e.text}`), "")] : []),
    el("p", `${name(me)}: ${strengthLine(strength(state, geo(), me))}, of 10 (invented, for this fiction), ${held(me).length} provinces.`, "note"));
}

// ---- the Game Master: facts the story must honour (canonical), or direct changes to what the rules hold (sandbox) ----
let gmPicking = false, gmPlace = null;
/** A box to type a country into, by name; `get()` gives its code or null. */
function countryInput(label) {
  const input = Object.assign(el("input", undefined, "plain"), { type: "search", placeholder: label }), id = `gm-${label.replace(/\W+/g, "-").toLowerCase()}`;
  const dl = el("datalist"); dl.id = id; input.setAttribute("list", id); input.setAttribute("aria-label", label);
  const byName = new Map([...homes.keys(), ...(state.custom ? [state.custom.code] : []), ...Object.keys(state.lands || {}) /* round 3 hook */].map((c) => [name(c), c]));
  dl.append(...[...byName.keys()].sort().map((n) => { const o = document.createElement("option"); o.value = n; return o; }));
  const wrap = el("span"); wrap.append(input, dl);
  return { el: wrap, get: () => byName.get(input.value.trim()) || null };
}
/** Make one sandbox change: keep the old game to undo, mark the game as edited, record what was done. */
function edit(text, change) {
  remember(`the change "${text}"`);
  change();
  state.sandbox = true;
  state.edits = [...(state.edits || []), { turn: state.turn, date: state.date, text }].slice(-60);
  save(); topBar(); map.refresh(); open("master"); toast(text);
}
const pairOf = (a, b) => [a, b].sort().join("|");

function master(box) {
  box.append(el("h2", "Game Master"));
  // story facts: the AI is told these are true, every turn, until they are removed
  const facts = el("ul", undefined, "list");
  facts.append(...(state.facts || []).map((f, i) => { const li = el("li"); li.append(el("span", f.text), button("Remove", () => { state.facts.splice(i, 1); save(); open("master"); })); return li; }));
  const fact = Object.assign(el("textarea", undefined, "plain"), { rows: 2, maxLength: 400, placeholder: `Something true in this story, for example: ${example("fact", "A coup in Peru puts the army in charge.")}` });
  fact.setAttribute("aria-label", "A story fact");
  const add = el("div", undefined, "row");
  add.append(button("Tell the story", () => {
    const t = fact.value.trim(); if (!t) return;
    if (crossesLine([t]).length) return toast("Refused: nothing sexual involving minors.");
    state.facts = [...(state.facts || []), { text: t, turn: state.turn }].slice(-20); save(); open("master"); toast("The AI will treat it as true.");
  }, "go"));
  box.append(el("h3", "Story facts"), el("p", "The AI is told these are true every turn until you remove them. They shape the story; they do not move land, wars or treaties.", "note"), facts, fact, add);

  // direct changes: the rules' own facts, by hand
  box.append(el("h3", "Change the world"), el("p", state.sandbox ? "This game is marked Sandbox: its facts have been changed by hand." : "Changes the rules' own facts directly. The first change marks this game Sandbox for good, so it is always clear the rules were overridden. Every change can be undone.", "note"));

  const place = gmPlace && world.provinces.get(gmPlace), to = countryInput("New holder"), r1 = el("div", undefined, "row");
  r1.append(button(gmPicking ? said("Tap a province on the map...") : place ? `Province: ${place.name} (${name(ownerOf(place.id))})` : "Pick a province on the map", () => { gmPicking = true; open(null); toast("Tap a province on the map."); }));
  r1.append(to.el, button("Hand it over", () => {
    const c = to.get(); if (!place) return toast("Pick a province first."); if (!c) return toast("Choose the new holder.");
    const from = ownerOf(place.id); if (from === c) return toast(`${name(c)} already holds it.`);
    if (held(from).length <= 1) return toast(`It is the last land ${name(from)} holds.`);
    edit(`${place.name} handed from ${name(from)} to ${name(c)}`, () => { if (place.country === c) delete state.owners[place.id]; else state.owners[place.id] = c; });
  }));
  box.append(el("div", "Hand a province to another country", "note"), r1);

  const a = countryInput("First country"), b = countryInput("Second country"), kind = el("select", undefined, "plain"), r2 = el("div", undefined, "row");
  kind.append(...["trade", "defence", "alliance"].map((k) => new Option(`${k} treaty`, k))); kind.setAttribute("aria-label", "Kind of treaty");
  const two = () => { const x = a.get(), y = b.get(); if (!x || !y || x === y) { toast("Choose two different countries."); return null; } return [x, y]; };
  r2.append(a.el, b.el);
  const r3 = el("div", undefined, "row");
  r3.append(
    button("Start a war", () => { const p = two(); if (!p) return; if (state.wars.some((w) => w.pair === pairOf(...p))) return toast("They are already at war."); edit(`War between ${name(p[0])} and ${name(p[1])}`, () => { state.treaties = state.treaties.filter((t) => t.pair !== pairOf(...p)); state.wars.push({ pair: pairOf(...p), since: state.date, by: "gm" }); }); }),
    button("End their war", () => { const p = two(); if (!p) return; if (!state.wars.some((w) => w.pair === pairOf(...p))) return toast("They are not at war."); edit(`Peace between ${name(p[0])} and ${name(p[1])}`, () => { state.wars = state.wars.filter((w) => w.pair !== pairOf(...p)); }); }),
    kind,
    button("Make a treaty", () => { const p = two(); if (!p) return; edit(`A ${kind.value} treaty between ${name(p[0])} and ${name(p[1])}`, () => { state.wars = state.wars.filter((w) => w.pair !== pairOf(...p)); state.treaties = state.treaties.filter((t) => t.pair !== pairOf(...p)); state.treaties.push({ pair: pairOf(...p), kind: kind.value, since: state.date }); }); }),
    button("End their treaty", () => { const p = two(); if (!p) return; if (!state.treaties.some((t) => t.pair === pairOf(...p))) return toast("They have no treaty."); edit(`Treaty between ${name(p[0])} and ${name(p[1])} ended`, () => { state.treaties = state.treaties.filter((t) => t.pair !== pairOf(...p)); }); }));
  box.append(el("div", "Wars and treaties between two countries", "note"), r2, r3);

  const who = countryInput("Country"), level = el("select", undefined, "plain"), r4 = el("div", undefined, "row");
  level.append(...Array.from({ length: 10 }, (_, i) => new Option(String(i + 1), String(i + 1)))); level.setAttribute("aria-label", "Might from 1 to 10");
  r4.append(who.el, level, button("Set its might", () => { const c = who.get(); if (!c) return toast("Choose a country."); const n = Number(level.value); edit(`${name(c)}'s might set to ${n} (was ${mightOf(geo(), c)})`, () => { state.might = { ...(state.might || {}), [c]: n }; }); }));
  box.append(el("div", "Might, from 1 to 10 (decides battles)", "note"), r4);

  const r5 = el("div", undefined, "row");
  r5.append(button(past.length ? `Undo ${past[past.length - 1].why}` : "Undo the last change", () => { if (!past.length) return toast("Nothing to undo."); state = restore(past.pop()); save(); topBar(); map.refresh(); open("master"); toast("Undone."); }));
  box.append(r5);
  if (state.edits?.length) {
    const list = el("ul", undefined, "list");
    list.append(...state.edits.slice(-8).reverse().map((e) => { const li = el("li"); li.append(el("span", `${fmtDate(e.date)}: ${e.text}.`)); return li; }));
    box.append(el("h3", "Changes made by hand"), list);
  }
}

// ---- asking an AI for chats and counsel: straight away when one is connected, else the connect step in the open panel ----
let asking = null;
function askAI(prompt, take, where, rules = null) {
  // depth hook: with no AI, a part the rules can play is played by them at once, and the AI's version waits for one
  if (rules && !connected(route) && !calling) { const why = rules(); if (why) toast(why); else { save(); open(where); } return; }
  asking = { prompt, take, where, error: "" };
  if (!connected(route)) { open(where); return; }
  if (calling) return toast("Capo is already waiting for the AI.");
  open(where);
  const task = ({ chats: "chat", advisors: "council" })[where] || "ask";
  call(prompt, task).then((text) => { const lines = fell, calls = tried; settle(text, task, calls); if (lines.length) toast(lines.join(" ")); }).catch((e) => { logCalls(task, tried); if (asking) { asking.error = e.message; open(where); } });
}
function settle(text, task, calls) {
  const why = asking.take(text);
  if (calls) logCalls(task, calls, why ? { outcome: "failed", why: MENDS.unread } : null); // airun hook
  if (why) { asking.error = why; open(asking.where); return; }
  const where = asking.where; asking = null; save(); open(where);
}
function askBox() {
  if (calling) return waiting();
  const w = asking.where, again = () => askAI(asking.prompt, asking.take, w);
  return connectBox({ route, title: connected(route) ? undefined : ({ chats: "Connect an AI to send this message", scene: "Connect an AI to play this scene" })[w] || "Connect an AI to ask your council", error: asking.error, again, connected: again, note: toast, cancel: () => { asking = null; open(w); } });
}
const talkWorld = () => ({ name, known: (codes) => knownFor(X, codes) }); // features hook: chats and the council are told what your side knows, by tier

// ---- chats ----
let chatOpen = null;
function chats(box) {
  box.append(el("h2", state.mode === "citizen" ? "Contacts" : "Chats"));
  if (asking?.where === "chats") { box.append(askBox()); return; }
  const chat = state.chats.find((c) => c.id === chatOpen);
  if (chat) { chatView(box, chat); return; }
  box.append(el("p", "Talk with any country, a group of them, or a person. Words only: what is said reaches the next turn, and anything agreed still needs an action of yours.", "note"));
  const list = el("ul", undefined, "list");
  for (const c of state.chats) { const li = el("li"); li.append(el("span", `${chatTitle(c)} (${c.messages.length} message${c.messages.length === 1 ? "" : "s"})`), button("Open", () => { chatOpen = c.id; open("chats"); })); list.append(li); }
  if (state.chats.length) box.append(list);
  box.append(el("h3", "Start a chat"));
  const pick = Object.assign(el("input", undefined, "plain"), { type: "search", placeholder: "Add a country" }), dl = el("datalist"), chosen = [];
  dl.id = "chat-countries";
  const byName = new Map([...homes.keys(), ...(state.custom ? [state.custom.code] : []), ...Object.keys(state.lands || {}) /* round 3 hook */].filter((c) => c !== state.player).map((c) => [name(c), c]));
  dl.append(...[...byName.keys()].sort().map((n) => { const o = document.createElement("option"); o.value = n; return o; }));
  pick.setAttribute("list", "chat-countries"); pick.setAttribute("aria-label", "Add a country to the chat");
  const shown = el("p", "Nobody yet.", "note"), person = Object.assign(el("input", undefined, "plain"), { type: "text", maxLength: 80, placeholder: `Or a person, for example: ${example("person", "Marta Ríos, union leader")}` });
  person.setAttribute("aria-label", "A person to talk to");
  const show = () => { shown.textContent = chosen.length ? `With: ${chosen.map(name).join(", ")}` : "Nobody yet."; };
  const add = (c) => { if (c && !chosen.includes(c) && chosen.length < 4) { chosen.push(c); show(); } };
  pick.onchange = () => { add(byName.get(pick.value)); pick.value = ""; };
  const quick = el("div", undefined, "row");
  for (const c of [...new Set([...warsOf(state, state.player), ...treatiesOf(state, state.player).map((t) => t.with), ...landNeighbours(state.player)])].slice(0, 6)) quick.append(button(name(c), () => add(c)));
  const go = el("div", undefined, "row");
  go.append(button("Start", () => {
    const p = person.value.trim();
    if (!chosen.length && !p) return toast("Add a country or name a person.");
    if (crossesLine([p]).length) return toast("Refused: nothing sexual involving minors.");
    const c = { id: `c${Date.now().toString(36)}`, with: chosen.slice(), person: p, messages: [] };
    state.chats.push(c); chatOpen = c.id; save(); open("chats");
  }, "go"));
  box.append(pick, dl, quick, shown, person, go);
}
const chatTitle = (c) => [...c.with.map(name), ...(c.person ? [c.person] : [])].join(", ");
function chatView(box, chat) {
  const feed = el("ol", undefined, "feed");
  for (const m of chat.messages) { const li = el("li"); li.append(el("div", m.who === "you" ? "You" : chat.with.includes(m.who) ? name(m.who) : m.who, "note"), el("p", m.text)); feed.append(li); }
  const input = Object.assign(el("textarea", undefined, "plain"), { rows: 3, maxLength: 800, placeholder: "Say something.", value: chat.draft || "" });
  input.setAttribute("aria-label", "Your message");
  const go = el("div", undefined, "row");
  go.append(button("Send", () => {
    const t = input.value.trim(); if (!t) return;
    if (crossesLine([t]).length) return toast("Refused: nothing sexual involving minors.");
    chat.draft = t;
    const prompt = chatPrompt(state, talkWorld(), chat, t);
    askAI(prompt, (text) => {
      const read = readChat(text, chat, name), { got, left } = sieveSaid(state, "chat", read, name); // lane D: the record's checks on chat replies
      if (!got.length) return read.length ? `No answer was kept: ${left[0] || "each reply went against the story's record"}.` : "No answer could be read: each must be a REPLY line from someone in the chat.";
      chat.messages.push({ who: "you", text: t, turn: state.turn }, ...got.map((g) => ({ ...g, turn: state.turn })));
      chat.messages = chat.messages.slice(-60); delete chat.draft;
      return "";
    }, "chats", () => { // depth hook: answered by the rules, from where each country stands
      const got = rulesChat(state, geo(), chat, t, { callAnswer: rulesCall, aimOf: (g, G, c) => aimView(g, G, c), intentOf: (g, G, c) => intentFor(g, G, c) }); // story rules 14: what a tempered country wants, and its intent
      chat.messages.push({ who: "you", text: t, turn: state.turn }, ...got.map((x) => ({ ...x, turn: state.turn, rules: 1 })));
      chat.messages = chat.messages.slice(-60); delete chat.draft;
      return "";
    });
  }, "go"), button("All chats", () => { chatOpen = null; open("chats"); }), button("Close this chat", () => { state.chats = state.chats.filter((c) => c !== chat); chatOpen = null; save(); open("chats"); }));
  box.append(el("h3", chatTitle(chat)), feed, input, go, el("p", connected(route) ? "Words only. To act on what is agreed, write it as an action." : "Words only. With no AI, each country answers by the rules: where it stands with you, and what it would say to peace or a treaty today. To act on it, order it from a province's card.", "note"));
}

// ---- advisors ----
function advisors(box) {
  const seats = seatsFor(state), council = state.council;
  box.append(el("h2", state.mode === "citizen" ? "Your circle" : "Your council"));
  if (asking?.where === "advisors") { box.append(askBox()); return; }
  if (!council) {
    box.append(el("p", `Five people to advise you, from the circle someone of your standing has: ${seats.map(([, l]) => l.toLowerCase()).join(", ")}. ${connected(route) ? "An AI invents them once" : "With no AI, the rules form them from your country's names, each with traits, wants and an age"}; they stay, and their favour moves with what you do.`, "note"));
    const r = el("div", undefined, "row");
    r.append(button("Form your council", () => formCouncil(seats), "go"));
    box.append(r, ...rosterRows(X)); return; // phase 4 hook: the field agents are there before any council
  }
  for (const [seat, label] of seats) {
    const m = council.seats[seat], card = el("div", undefined, "feed");
    const li = el("li");
    if (!m) {
      li.append(el("div", `${label}: empty`, "note"));
      const r = el("div", undefined, "row");
      r.append(button("Find someone", () => formCouncil(seats, [[seat, label]])));
      for (const f of council.former.filter((x) => x.seat === seat && x.why === "dismissed").slice(-2)) r.append(button(`Bring back ${f.name}`, () => { council.seats[seat] = { ...f, favour: Math.max(-2, f.favour) }; council.former = council.former.filter((x) => x !== f); save(); open("advisors"); }));
      li.append(r);
    } else {
      const trusted = council.trusted === seat;
      li.append(el("div", `${label}${trusted ? ", your trusted adviser" : ""}`, "note"), el("b", m.name), ...(m.favour <= -2 ? [el("p", "Turned against you: may stall orders they dislike, and leak your plans.", "warn")] : []), el("p", `${m.traits ? m.traits[0].toUpperCase() + m.traits.slice(1) : ""}. Wants ${m.wants}. Favour ${m.favour > 0 ? "+" : ""}${m.favour}.${state.mode === "citizen" ? "" : ` Skill ${commanders(state).find((x) => x.seat === seat)?.command} of 5, dealt by the rules: it counts when they lead an attack, and it weighs their counsel.`}${m.record?.n ? ` Right ${m.record.right} of ${m.record.n}.` : ""}${m.likes.length ? ` Likes ${andList(m.likes.map(verbWords))}.` : ""}${m.hates.length ? ` Dislikes ${andList(m.hates.map(verbWords))}.` : ""}`));
      const r = el("div", undefined, "row");
      if (!trusted) r.append(button("Trust most", () => { council.trusted = seat; save(); open("advisors"); }));
      r.append(button("Ask", () => askCouncil([[seat, m]])), button("Dismiss", () => sure(`Dismiss ${m.name} from your council?`, "Dismiss", () => { council.former.push({ ...m, seat, left: state.date, why: "dismissed", favour: m.favour - 2 }); council.seats[seat] = null; if (trusted) council.trusted = null; save(); open("advisors"); })));
      li.append(r);
    }
    card.append(li); box.append(card);
  }
  box.append(...rosterRows(X)); // phase 4 hook: who can be sent on a mission
  const q = Object.assign(el("textarea", undefined, "plain"), { rows: 2, maxLength: 600, placeholder: `Ask the whole council, for example: ${example("ask", "Should we answer Chile's insult with sanctions?")}` });
  q.id = "council-question"; q.setAttribute("aria-label", "Your question");
  const r = el("div", undefined, "row");
  r.append(button("Ask the whole council", () => askCouncil(Object.entries(council.seats).filter(([, m]) => m)), "go"));
  box.append(el("h3", "Ask"), q, r);
  if (!council.trusted) box.append(el("p", "Choose whom you trust most: they speak every turn, at no extra call.", "note"));
  const said = (state.counsel || []).slice(-3).reverse();
  if (said.length) {
    box.append(el("h3", "Recent counsel"));
    for (const c of said) { const f = el("ol", undefined, "feed"); f.append(...c.says.map((s) => { const li = el("li"); li.append(el("div", `${s.name}: ${s.word}`, "note"), el("p", s.text)); return li; })); box.append(el("p", `Turn ${c.turn}: ${c.question}`, "note"), f); }
  }
  box.append(...councilMore(X)); // features hook: what each cares for, and the council convened
  if (council.former.length) box.append(el("p", `Former members: ${council.former.map((f) => `${f.name} (${f.why})`).join(", ")}.`, "note"));
}
function formCouncil(seats, open1 = seats) {
  askAI(councilPrompt(state, talkWorld(), seats, open1), (text) => {
    const got = readCouncil(text, open1);
    if (!Object.keys(got).length) return "No member could be read: each must be a MEMBER line for an open seat.";
    if (crossesLine(Object.values(got).map((m) => `${m.name} ${m.traits} ${m.wants}`)).length) return "Refused: nothing sexual involving minors.";
    state.council = state.council || { seats: Object.fromEntries(seats.map(([k]) => [k, null])), trusted: null, former: [] };
    for (const [k, m] of Object.entries(got)) state.council.seats[k] = { ...m, since: state.date };
    return "";
  }, "advisors", () => { // depth hook: formed by the rules
    state.council = state.council || { seats: Object.fromEntries(seats.map(([k]) => [k, null])), trusted: null, former: [] };
    for (const [k, m] of Object.entries(rulesCouncil(state, seats, open1))) state.council.seats[k] = { ...m, since: state.date };
    return "";
  });
}
function askCouncil(members) {
  members = members.filter(([, m]) => !unfit(state, m.name)); if (!members.length) return toast("Nobody asked is here to answer: they are away, hurt or held."); // phase 4 hook
  const q = ($("council-question")?.value || "").trim() || "What should we do next?";
  if (crossesLine([q]).length) return toast("Refused: nothing sexual involving minors.");
  askAI(askPrompt(state, talkWorld(), members, q), (text) => {
    const read = readAsk(text, members), { got: says, left } = sieveSaid(state, "ask", read, name); // lane D: the record's checks on council answers
    if (!says.length) return read.length ? `No answer was kept: ${left[0] || "each answer went against the story's record"}.` : "No answer could be read: each must be a SAYS line from an adviser asked.";
    state.counsel = [...(state.counsel || []), { turn: state.turn, question: q, says }].slice(-30);
    return "";
  }, "advisors", () => { // depth hook: each answers by rule, from what they care for
    state.counsel = [...(state.counsel || []), { turn: state.turn, question: q, says: rulesAsk(state, geo(), members, q), rules: 1 }].slice(-30);
    return "";
  });
}


/** Which build this is, and where its source can be read (the AGPL asks that every copy says so). */
function about() {
  const p = el("p", `Overture of Empires: Capo, made by Arnote Studios (© 2026 Ada Arnote). Version ${VERSION}, build ${BUILD}. Free software under the GNU AGPL. `, "note"), a = el("a", "Source code");
  a.href = SOURCE_URL; a.target = "_blank"; a.rel = "noopener"; p.append(a);
  return p;
}

/** A saved game, from a file or from the app's saves, in place of the game in hand or of the first screen. */
async function take(raw, not = "That file is not a Capo game.") {
  // the world shown again as it was, when the save cannot be read or the player keeps the game in progress
  const stay = async () => { if (state) await enter(state.world); else if (draft) await choose(draft.scenario); else await enter(); map.refresh(); };
  try {
    const s = (await enter(raw?.world)) && checkSave(raw);
    if (!s) { await stay(); throw new Error(); }
    replaceKept("The saved game you chose", () => { // beta-1 review B1: asked first, with the offer to save the game in progress
      state = s; past = []; draft = null; claim(); toast(convertNote(raw) || "Opened.");
      $("start").classList.remove("open"); if (sheet) open(null); play();
    }, () => { stay(); });
  } catch { toast(not); }
}
// desktop hook (p19-continue): a story or scenario handed by the app's home (#open=story/<file>.json) opens as its list opens
// it; over a game in progress, take() asks first and offers to save it
wayIn("story", { open: (raw) => take(raw, "That save is not a Capo game.") });
wayIn("scenario", { open: (raw) => {
  if (!state) return void scenarioIn(raw);
  sure("Open this scenario? You leave this game for the first screen. It stays kept, and you are asked before another game begins.", "Open the scenario", () => { open(null); $("top").hidden = true; $("dock").hidden = true; motion?.stop(); state = null; draft = null; enter().then(() => { map.refresh(); startScreen(); scenarioIn(raw); }); });
} });

function gameSheet(box) {
  const file = el("input"); file.type = "file"; file.accept = ".json,application/json"; file.hidden = true;
  file.onchange = async () => { const f = file.files[0]; if (!f) return; let raw; try { raw = JSON.parse(await f.text()); } catch { return toast("That file is not a Capo game."); } return take(raw); };
  const saves = el("div", undefined, "row");
  let opener = null;
  saves.append(button(past.length ? `Take back ${past[past.length - 1].why}` : "Take back the last turn", () => { if (!past.length) return toast("Nothing to take back."); state = restore(past.pop()); save(); topBar(); open("game"); map.refresh(); }),
    button("Save to a file", () => { note("saved"); return saveTo("story", SAVE_NAMES.story(state), state, toast); }), // session log hook
    opener = button("Open a file", () => pickSave({ kind: "story", label: (e) => storySaveWords(e.name, world.countries), show: (v) => savesDialog("Open a saved game", v, opener), open: (raw) => take(raw, "That save is not a Capo game."), elsewhere: () => file.click() })), // take() asks before it replaces this game
    button("Share this story", () => { sharing = { type: "story", game: "capo", data: storyOf(state), title: `${state.destiny ? `${destinyTag(state)}: ` : ""}${state.custom?.name || name(state.player)}, ${fmtDate(state.date)}`, about: state.destiny ? `A ${destinyTag(state)} game, ranked apart from plain games.` : "", from: shelfFrom(), what: "this story, as far as it has gone (your chats with the AI and the counsel you asked for are left out)" }; open("shelf"); }), // shelf hook
    button("New game", () => sure("Leave this game for the first screen? It stays kept until another game begins, and you are asked before that.", "Leave", () => { open(null); $("top").hidden = true; $("dock").hidden = true; motion?.stop(); state = null; draft = null; enter().then(() => { map.refresh(); startScreen(); }); })));
  const sTitle = Object.assign(el("input", undefined, "plain"), { type: "text", maxLength: 60, placeholder: `Title, for example: ${example("title", "The Andean War of 2027")}` });
  const sBlurb = Object.assign(el("input", undefined, "plain"), { type: "text", maxLength: 200, placeholder: "One line on what it is" });
  const sOpen = Object.assign(el("textarea", undefined, "plain"), { rows: 3, maxLength: 1000, value: state.log[state.log.length - 1]?.summary || state.opening || "", placeholder: "How the story begins" });
  sTitle.setAttribute("aria-label", "Scenario title"); sBlurb.setAttribute("aria-label", "Scenario line"); sOpen.setAttribute("aria-label", "Scenario opening");
  const sRow = el("div", undefined, "row");
  sRow.append(button("Save as a scenario", () => {
    const s = scenarioFrom(state, { title: sTitle.value, blurb: sBlurb.value, opening: sOpen.value, beats: state.script }); // features hook: beats
    if (!s.title) return toast("Give the scenario a title.");
    if (crossesLine(scenarioText(s)).length) return toast("Refused: nothing sexual involving minors.");
    saveTo("scenario", SAVE_NAMES.scenario(s), s, toast);
    toast("Saved. Open it from the first screen, or share the file.");
  }), button("Share to the shelf", () => { // shelf hook: the same scenario, as a shelf file
    const s = scenarioFrom(state, { title: sTitle.value, blurb: sBlurb.value, opening: sOpen.value, beats: state.script });
    if (!s.title) return toast("Give the scenario a title.");
    sharing = { type: "scenario", game: "capo", data: s, title: s.title, about: s.blurb, from: shelfFrom(), what: "this world as a scenario" }; open("shelf");
  }));
  const again = el("div", undefined, "row"); again.append(button("Show the guide", () => { open(null); guide(0); }));
  const carry = el("div", undefined, "row"), [carryNote, carryGo] = exportPart(document, toast, "plain"); carry.append(carryGo); // carry hook
  box.append(el("h2", "Game"), home(), again, el("h3", "Your game"), el("p", `${said("Kept in this browser")}. ${past.length} turn${past.length === 1 ? "" : "s"} can be taken back. A turn with a settled attack, played again, draws fresh numbers and is marked in the chronicle.`, "note"), saves, file, ...saveAsPart(), ...savedList(() => open("game")), carryNote, carry, ...branchView(), ...keep.rows(state, past), // branches hook; phase 4 hook: the save's size, the room left, the save promise
    el("h3", "Save the world as a scenario"), el("p", `A starting point others can play: today's date, who holds what, wars, treaties, story facts and might${state.custom ? `, and ${state.custom.name}` : ""}. Not your actions, chats or council.`, "note"), ...(state.credit ? [el("p", `It keeps the credit of the work this game began from. ${creditLine(state.credit)}`, "note")] : []), sTitle, sBlurb, sOpen, sRow,
    ...gameMore(X), // features hook: the scale of play, and the scenario's own beats
    aiPanel(route, toast), // how Capo reaches an AI: site/ai.js (p5-ai)
    ...(state.destiny ? [el("h3", "Destiny"), el("p", destinyLine(state), "note"), el("p", "Chosen when this game began; it is not changed in a running game. Every move of the arc is on the receipt.", "note")] : []), // destiny hook
    el("h3", "The age"), ...ageFields(state, true), // growth hook: the age's length and the fall switch, and the reckoning once it has ended
    deskPart(), // sheets hook: the estimate and the recording switch
    coloursPart(), // sheets hook: deal the map's colours again (capo-improve.md 3.3)
    el("p", AI_RULES, "note"), // phase 4 hook
    about(), shelfCredits()); // figures hook: the sculpted pieces' credit lines
}

// ---- branches hook: go back to the start of a turn, and the branches kept (src/story/branches.js). No AI is called. ----
let allPoints = false;
/**
 * A new game in hand after going back or switching: the take-backs and the turn in hand let go. It must pass the
 * check a save passes, but is taken exactly as it was kept, so going back gives that turn's game and nothing else.
 */
function onBranch(g, said) {
  if (!checkSave(structuredClone(g))) return toast("That could not be read. Nothing has changed.");
  motion?.stop(); state = g; past = []; pending = null; save();
  topBar(); dock(); legend(); map.refresh(); open("game"); land($("branches"));
  toast(said);
}
const branchName = (g) => branchRows(g).find((b) => b.on)?.name || "";
function backTo(turn) {
  if (calling) return toast("Wait for the AI first.");
  const cost = goBackCost(state);
  if (cost.why) return toast(cost.why);
  sure(`Go back to the start of turn ${turn}? This line stays as a branch you can return to.${cost.name ? ` ${cost.name} will be dropped: ${MOST} branches at most. Pin it to keep it.` : ""}`, "Go back", () => {
    const r = goBack(state, turn);
    if (!r.game) return toast(r.why);
    onBranch(r.game, `Back at turn ${turn}, on ${branchName(r.game)}.${r.dropped ? ` ${r.dropped} was dropped.` : ""}`);
  });
}
function toBranch(id) {
  if (calling) return toast("Wait for the AI first.");
  const r = switchTo(state, id);
  if (!r.game) return toast(r.why);
  onBranch(r.game, `Now on ${branchName(r.game)}, turn ${r.game.turn}.`);
}
function branchView() {
  const pts = pointsOf(state), rows = branchRows(state), back = el("ul", undefined, "list"), list = el("ul", undefined, "list"), shown = allPoints ? pts : pts.slice(0, 6);
  back.setAttribute("aria-label", "Restore points");
  back.append(...shown.map((p) => { const li = el("li"), b = button(`Turn ${p.turn}, ${fmtDate(p.date)}`, () => backTo(p.turn)); b.setAttribute("aria-label", `Go back to turn ${p.turn}, ${fmtDate(p.date)}`); li.append(b); return li; }));
  list.setAttribute("aria-label", "Branches");
  list.append(...rows.map((b) => {
    const li = el("li"), name = Object.assign(el("input", undefined, "plain"), { type: "text", value: b.name, maxLength: 40 }), r = el("div", undefined, "row");
    name.setAttribute("aria-label", `Name of branch, turn ${b.turn}`);
    name.onchange = () => { rename(state, b.id, name.value); save(); name.value = branchRows(state).find((x) => x.id === b.id)?.name || name.value; toast("Renamed."); };
    const pin = button("Pin", () => { pinBranch(state, b.id, !b.pinned); save(); open("game"); land($("branches")); });
    pin.setAttribute("aria-pressed", String(b.pinned)); pin.setAttribute("aria-label", `Pin ${b.name}`);
    if (b.on) r.append(el("b", "Playing now"));
    else { const go = button("Switch", () => toBranch(b.id)); go.setAttribute("aria-label", `Switch to ${b.name}`); r.append(go); }
    r.append(pin);
    li.append(name, el("p", `Turn ${b.turn}, ${fmtDate(b.date)}.${b.head ? ` ${b.head}` : ""}`, "note"), r);
    return li;
  }));
  const more = el("div", undefined, "row");
  if (pts.length > 6) { const b = button(allPoints ? "Show fewer" : `Show all ${pts.length}`, () => { allPoints = !allPoints; open("game"); land($("points")); }); b.setAttribute("aria-expanded", String(allPoints)); more.append(b); }
  const head = el("h3", "Go back"), bhead = el("h3", `Branches (${rows.length} of ${MOST})`);
  head.id = "points"; bhead.id = "branches";
  return [head, el("p", pts.length ? "Go back to the start of a turn. The line you leave stays as a branch. No AI is needed." : "No restore points yet. One is kept at the start of each turn.", "note"), ...(pts.length ? [back, more] : []),
    bhead, el("p", `Each branch is a line of play, kept in this save. At most ${MOST}: the oldest unpinned one is dropped, with a warning first.`, "note"), list];
}

// ---- the guide: one turn, start to finish, pointing at each part of the screen; once, and again from the Game menu ----
const GUIDED = "capo-guide-1";
const dockButton = (i) => () => $("dock").children[i];
const GUIDE = [
  [() => null, "Welcome to Capo", () => `You lead ${theName(name(state.player))}. This shows one turn, start to finish: about a minute.`],
  [() => $("top").querySelector(".who"), "Your goal", () => "Choose an ambition here, under your country's name: a greater country, a ring of friends, five years of peace, and more. The rules count it and say when it is met. Your country's state, crises and causes for war are here too."],
  [() => $("map"), "The world", () => "Drag to move and pinch or scroll to zoom. Tap any province to see who holds it, its neighbours, and anything disputed. Your land has a silver edge."],
  [() => $("map"), "The province card", () => "Tap a foreign province to open its card. From there you propose treaties, make demands, declare or join a war, attack when at war and send missions, and the card shows the rules' answer or the odds before you order. These orders work with no AI at all."],
  [dockButton(0), "1. Decide", () => (connected(route) ? "Give orders from the cards, or write what you do in Actions, in your own words, as many as you like. Ideas are there to start you off." : "Give orders from the province cards, or write what you do in Actions in your own words: the rules read it at once and say what they understood. Actions lists your orders, with suggested ones and the rules' answer to each.")],
  [() => $("top").querySelector("select"), "2. Choose how far", () => "Jump a week, a month, a year, any length, or until something happens."],
  [() => $("top").querySelector("button.go"), "3. Advance", () => (connected(route) ? "Advance asks your AI to tell the turn as a story; the rules decide what stands, and your card orders are carried out." : `Advance moves the world by the rules, at once: your card orders are carried out and other countries move by rule. No AI is needed. To have each turn told as a story, use Connect an AI${$("top").querySelector("button.connect")?.offsetParent ? " beside Advance" : ""} or the Menu.`)],
  [dockButton(2), "4. Read what happened", () => "The Ledger tells the turn: with no AI as a short gazette written by the rules, with the sums under Why; with an AI as a story, with what the rules decided beneath. The rules keep the facts either way."],
  [dockButton(3), "Your people", () => (connected(route) ? "Form a council in Advisors and choose whom you trust. In Chats, talk with any country. Words only: only actions change the world." : "Advisors and Chats work with no AI: the rules form your council, each member backs a choice on the event card, and countries answer chats from where they stand with you. An AI, if you connect one, gives them their own words.")],
  [dockButton(4), "Game Master", () => "Tell the story something true, or change the world by hand. Hand changes mark the game Sandbox, and every one can be undone."],
  [() => $("top").querySelector("button.menu"), "That's it", () => "Saves, scenario files and how Capo reaches an AI are in the Game menu, under Menu, along with this guide. Good luck."],
];
let guideAt = -1, lit = null;
function guide(i) {
  const box = $("guide");
  if (lit) { lit.classList.remove("lit"); lit = null; }
  if (i < 0 || i >= GUIDE.length) { guideAt = -1; box.classList.remove("open"); try { localStorage.setItem(GUIDED, "1"); } catch { /* shown again next time */ } return; }
  if (guideAt < 0) note("help"); // session log hook: the guide opened
  guideAt = i;
  const [target, title, words] = GUIDE[i], t = target();
  if (t && t !== $("map")) { lit = t; lit.classList.add("lit"); }
  const row = el("div", undefined, "row");
  row.append(el("span", `${i + 1} of ${GUIDE.length}`, "count"));
  if (i > 0) row.append(button("Back", () => guide(i - 1)));
  if (i < GUIDE.length - 1) row.append(button("Skip", () => guide(-1)));
  row.append(button(i === GUIDE.length - 1 ? "Done" : "Next", () => guide(i + 1 < GUIDE.length ? i + 1 : -1), "go"));
  box.replaceChildren(el("h2", title), el("p", said(words())), row);
  box.classList.add("open");
  // beside what it points at, inside the screen; centred when it points at nothing in particular
  const w = box.offsetWidth, h = box.offsetHeight, vw = innerWidth, vh = innerHeight;
  let x = (vw - w) / 2, y = (vh - h) / 2;
  if (t && t !== $("map")) {
    const r = t.getBoundingClientRect();
    x = Math.min(vw - w - 12, Math.max(12, r.left + r.width / 2 - w / 2));
    y = r.bottom + 12 + h < vh ? r.bottom + 12 : Math.max(12, r.top - h - 12);
  }
  box.style.left = `${Math.round(x)}px`; box.style.top = `${Math.round(y)}px`;
  row.querySelector("button.go")?.focus();
}
const guideOnce = () => { let seen = false; try { seen = localStorage.getItem(GUIDED) === "1"; } catch { /* treat as unseen */ } if (!seen) setTimeout(() => guide(0), 400); };

// ---- growth hook (capo-improve.md 1.4): the age's length, the fall of governments, and the reckoning at the age's end ----
/** The two settings, for the Begin step (on the draft) or the Game menu (on the game in hand). */
function ageFields(on, inGame = false) {
  const pick = el("select", undefined, "plain"), id = `age-${inGame ? "game" : "begin"}`, years = on.age === undefined && !inGame ? ageOf(null).years : inGame ? ageOf(on).years : on.age;
  pick.id = id; pick.append(...AGE_CHOICES.map(([y, w]) => new Option(w, y === null ? "none" : String(y))));
  pick.value = years === null ? "none" : String(years);
  pick.onchange = () => { const y = pick.value === "none" ? null : Number(pick.value); if (inGame) { setAge(on, y); save(); topBar(); } else on.age = y; };
  const fall = Object.assign(el("input"), { type: "checkbox", id: `${id}-fall`, checked: inGame ? fallOn(on) : on.fall ?? fallOn(null) });
  fall.onchange = () => { if (inGame) { setFall(on, fall.checked); save(); } else on.fall = fall.checked; };
  const a = el("label", "The age lasts "), f = el("label", " Governments can fall");
  a.htmlFor = id; f.htmlFor = fall.id; f.prepend(fall);
  const out = [el("div", undefined, "row age"), el("div", undefined, "row"), el("p", "At the age's end comes a reckoning: the standing among nations and your ambition's grade. You may play on. With the fall on, a mandate rejected at two year-ends running ends the government.", "note")];
  out[0].append(a, pick); out[1].append(f);
  if (inGame) { const st = ageNow(on); out.push(el("p", ageLine(on, st), "note")); if (st.over) out.push(button("The reckoning of the age", ageSheet)); }
  return out;
}
/**
 * Destiny, on the Begin step only (ruling 186): a story style, not a difficulty, chosen once for the game. Off by default;
 * armour, its own switch, is off by default too and can be chosen only with Destiny.
 */
function destinyFields(on) {
  const d = Object.assign(el("input"), { type: "checkbox", id: "destiny-begin", checked: !!on.destiny });
  const a = Object.assign(el("input"), { type: "checkbox", id: "destiny-armour", checked: !!on.armour, disabled: !on.destiny });
  // stage H2: the genre (ten presets) and the table reach (story only / light / full), each chosen once with Destiny
  on.genre ||= "epic"; on.reach ||= "story";
  const pick = (id, label, items, key, words) => {
    const sel = Object.assign(el("select"), { id, disabled: !on.destiny }), l = el("label", ` ${label} `), tip = el("p", words(on[key]), "note");
    for (const [k, w] of items) sel.append(Object.assign(el("option", w), { value: k, selected: k === on[key] }));
    sel.onchange = () => { on[key] = sel.value; tip.textContent = words(on[key]); };
    l.htmlFor = id; l.append(sel);
    const row = el("div", undefined, "row"); row.append(l);
    return [row, tip, sel];
  };
  const [gRow, gTip, gSel] = pick("destiny-genre", "Genre", GENRE_IDS.map((k) => [k, GENRES[k].name]), "genre", (k) => GENRES[k].blurb);
  const [rRow, rTip, rSel] = pick("destiny-reach", "Table reach", REACHES.map((k) => [k, REACH[k].split(":")[0]]), "reach", (k) => REACH[k]);
  d.onchange = () => { on.destiny = d.checked; if (!d.checked) on.armour = false; a.disabled = !d.checked; a.checked = !!on.armour; gSel.disabled = rSel.disabled = !d.checked; };
  a.onchange = () => { on.armour = a.checked; };
  const dl = el("label", " Destiny: the story keeps an arc for you"), al = el("label", ` Armour: ${DESTINY.armour} charges, each turning a fatal blow into a costly setback`);
  dl.htmlFor = d.id; al.htmlFor = a.id; dl.prepend(d); al.prepend(a);
  const r1 = el("div", undefined, "row"), r2 = el("div", undefined, "row");
  r1.append(dl); r2.append(al);
  return [r1, gRow, gTip, r2, rRow, rTip, el("p", `A story style, not a difficulty. The rules keep an arc of seven acts (the call, the rise, the rival, the ordeal, the low point, the comeback, the legacy) and four counters (bond, feud, shame, resolve), all on the receipt. ${on.mode === "nation" || !on.mode ? "The protagonist is the leader seat; when the leader dies, the arc passes to the heir." : "The protagonist is you; when you die, the arc passes to your heir."} Chosen once, shown on the save, never changed mid-game.`, "note")];
}
/** The reckoning at the end of an age (mock-up: the standing table, the ambition's grade, and play on). Opened once by the turn that crosses it. */
function ageSheet() {
  const e = ageReckoning(state, R14, geo()), me = name(state.player), d = el("dialog", undefined, "panel ending age"), back = document.activeElement, row = el("div", undefined, "row");
  document.querySelector("dialog.ending")?.remove();
  d.onclose = () => { d.remove(); if (back?.isConnected) back.focus({ preventScroll: true }); };
  const table = el("table", undefined, "standing"), head = el("tr");
  head.append(el("th", "Rank", "n"), el("th", "Nation"), el("th", "Score", "n")); table.append(head);
  for (const r of e.rows) { const tr = el("tr", undefined, r.me ? "me" : ""); tr.append(el("td", String(r.rank), "n"), el("td", name(r.code)), el("td", String(r.total), "n")); table.append(tr); }
  const amb = el("ul", undefined, "list");
  for (const m of e.ambition.met) { const li = el("li"); li.append(el("span", `${m.line.replace(/\.$/, "")}, on ${fmtDate(m.date)}.`)); amb.append(li); }
  if (e.ambition.now) { const li = el("li"); li.append(el("span", e.ambition.now.line)); amb.append(li); }
  row.append(button("Play on", () => d.close(), "go"), button("Save to a file", () => saveTo("story", SAVE_NAMES.story(state), state, toast)));
  // lane C's words (buildwords.js reckoning and standingLine) in the game's era; the table keeps its numbers
  d.append(el("p", e.words.head, "eyebrow"), el("h2", `${me}, ${e.from.slice(0, 4)} to ${e.to.slice(0, 4)}`), el("p", e.words.text, "tale"),
    ...(e.rows.length ? [el("h3", "The standing among nations"), table] : []), ...(e.standing ? [el("p", e.standing, "note")] : []),
    ...(state.destiny ? [el("p", `Ranked with ${destinyTag(state)} games (${rankKey(state)}), apart from plain games and other genres.`, "note")] : []), // Destiny: ranked apart (ruling 189.3)
    el("h3", "Your ambition"), amb.children.length ? amb : el("p", "No ambition was held in this age.", "note"), row);
  document.body.append(d); d.showModal();
  const h = d.querySelector("h2"); h.tabIndex = -1; h.focus({ preventScroll: true });
}

// ---- the province card ----
function card(p) {
  const box = $("card");
  if (!p) { box.style.display = "none"; return; }
  if (state && gmPicking) { gmPicking = false; gmPlace = p.id; picked = p.id; open("master"); return; }
  if (!state && draft?.step === "country") {
    if (draft.kind === "own") toggleOwn(p);
    else { draft.country = ownerOf(p.id); startScreen(); }
    if (draft.picking) { box.style.display = "none"; return; }
  }
  const owner = ownerOf(p.id), near = el("div", undefined, "near");
  for (const id of world.neighbours.get(p.id)) { const n = world.provinces.get(id); near.append(button(n.name, () => { card(n); map.show(n.id); })); }
  const over = el("div", undefined, "near");
  for (const id of world.across.get(p.id)) { const n = world.provinces.get(id); over.append(button(`${n.name} (${name(ownerOf(n.id))})`, () => { card(n); map.show(n.id); })); }
  const wars = state ? warsOf(state, owner) : [], pacts = state ? treatiesOf(state, owner) : [];
  const rows = [el("h2", p.name), ...(p.disputes || []).map((a) => el("p", `${{ disputed: "Disputed", breakaway: "Breakaway", unsettled: "Unsettled" }[a.kind]}: ${a.name}. ${a.note}`, "warn")), el("p", `${name(owner)}${owner !== p.country ? `, taken from ${name(p.country)}` : ""}.${wars.length ? ` At war with ${wars.map(name).join(", ")}.` : ""}${pacts.length ? ` Treaties: ${pacts.map((x) => `${name(x.with)} (${x.kind})`).join(", ")}.` : ""}${state ? ` Its ${strengthLine(strength(state, geo(), owner))}.` : ""}`, "note"), ...placeLine(p.id), el("p", near.children.length ? "Borders by land:" : "No land borders.", "note"), near, ...(over.children.length ? [el("p", "Across a narrow sea:", "note"), over] : [])];
  if (state && owner !== state.player) rows.push(el("div", undefined, "row")), rows[rows.length - 1].append(button(`Talk to ${name(owner)}`, () => open("chats")));
  // story rules 13: land taken in war is held, not owned; an attack goes at whoever stands there, the holder
  const holder = holderNow(p.id), hold = state && holder !== owner ? state.held?.[p.id] : null;
  if (hold) rows.splice(2, 0, el("p", `Held in war by ${name(holder)}${hold.since ? ` since ${fmtDate(hold.since)}` : ""}; ${name(owner)} still owns it, and the peace decides whose it is.`, "warn held"));
  if (state) rows.push(...growthRows(p, owner, holder), ...(owner !== state.player ? countryPart(owner, X) : [])); // growth hook: works, forts and Build; the owner's country card
  if (state && state.mode !== "citizen" && holder !== state.player) { if (warsOf(state, state.player).includes(holder)) rows.push(attackBox(p, holder)); else if (owner !== state.player) rows.push(...[dimBox(owner, X) || treatyBox(owner), pactBox(owner, X)].filter(Boolean)); } // features hook: dimBox; beta-2 review (Capo 10): the pacts beside the treaties
  if (state) rows.push(...cardExtras(p, X)); // features hook: terrain, what you know, a demand, pacts
  if (state) { const w = warCard(p, X); rows.push(...w); if (w.length && !warsOf(state, state.player).includes(owner)) rows.push(comeBox(owner)); } // keyless hook: declare a war or join one, with the cause, the sides and the odds; screen hook: who would come
  { const m = state && missionBox(owner, X, () => card(p)); if (m) rows.push(m); } // phase 4 hook: send someone
  const shut = button("", shutCard, "ic shut"); shut.append(icon("close")); shut.setAttribute("aria-label", "Close the card");
  box.replaceChildren(shut, ...rows);
  box.style.display = "block";
  picked = p.id;
}
/** capobake: what the close band shows of a province, in words on its card (capo-improve 3.1): "Towns: Kraków, Tarnów. River: Vistula." */
function placeLine(id) {
  const f = map?.facts?.(id), parts = [];
  if (f?.towns?.length) parts.push(`${f.towns.length > 1 ? "Towns" : "Town"}: ${f.towns.join(", ")}.`);
  if (f?.rivers?.length) parts.push(`${f.rivers.length > 1 ? "Rivers" : "River"}: ${f.rivers.join(", ")}.`);
  return parts.length ? [el("p", parts.join(" "), "note")] : [];
}

// ---- growth hook (story rules 14, mock-up 3): what stands in a province, what is being built, and Build with cost and months ----
function growthRows(p, owner, holder) {
  const G = geo(), gr = provinceGrowth(state, G, p.id, R14, { holder, ...(owner === state.player ? growOf(owner) : {}) });
  if (!gr) return [];
  const box = el("div", undefined, "grow"), list = el("ul", undefined, "list tracks");
  for (const k of ["works", "forts"]) {
    const li = el("li"), n = gr[k];
    li.append(el("b", GROW.track(k)), el("span", GROW.pips(n), "pips"), el("span", `${GROW.level(n)}${k === "forts" && gr.fort ? ` · ${GROW.fortNote(gr.fort)}` : ""}`));
    li.setAttribute("aria-label", `${GROW.track(k)} ${GROW.level(n)}${k === "forts" && gr.fort ? `, ${GROW.fortNote(gr.fort)}` : ""}`);
    list.append(li);
  }
  box.append(list, ...gr.building.map((b) => el("p", GROW.building(state, G, b), "note building")));
  if (gr.mine) {
    const row = el("div", undefined, "row build");
    for (const c of gr.choices) { const b = button(GROW.choice(state, c), () => { order(buildOrder(state, c.kind, p.id, p.name)); card(p); }); b.disabled = !c.ok; b.dataset.build = c.kind; if (!c.ok && c.why) b.title = c.why; row.append(b); }
    box.append(row, el("p", GROW.slots(state, gr.slots, gr.coin), "note"));
  }
  return [box];
}
let picked = null;
function shutCard() { card(null); picked = null; map.refresh(); }

// ---- orders by card: an attack, a treaty proposed, an offer accepted. Each is an action the rules carry out themselves ----
function order(o) {
  const old = (state.orders || []).find((x) => x.verb === o.verb && x.target === o.target);
  state.actions = [...(state.actions || []).filter((x) => x !== old?.text), o.text];
  state.orders = [...(state.orders || []).filter((x) => x !== old), o];
  save(); note("card"); toast("Ordered: it is in your actions."); if (sheet === "actions") open("actions"); else markNeeds(); // session log hook; screen hook: an offer accepted, a call joined
}
const answer = (c, kind) => treatyAnswer(state, state.player, c, kind, (x) => strengthOf(state, geo(), x));
const stand = (c) => relWord(relOf(state, state.player, c)); // beta-1 review: a word, not a score
/** Where you stand with a country, and what it would answer to each kind of treaty, before you ask. */
function treatyBox(c) {
  const box = el("div"), row = el("div", undefined, "row"), has = treatiesOf(state, state.player).find((x) => x.with === c)?.kind;
  for (const k of Object.keys(NEED)) if (k !== has) row.append(button(`${k[0].toUpperCase()}${k.slice(1)}: would ${answer(c, k).ok ? "agree" : "refuse"}`, () => order({ text: `Propose ${treatyName(k)} to ${name(c)} (${c}).`, verb: "TREATY", target: c, detail: k })));
  const next = Object.keys(NEED).find((k) => k !== has && !answer(c, k).ok) || "alliance"; // the first treaty it would refuse is the one worth explaining
  // beta-2 review (Capo 9): where you stand, why, and what moves it, before the treaties that ask for it
  box.append(...relationPart(c, X), el("h3", "Treaties"), el("p", `${answerWords(answer(c, next), { who: name(c), what: treatyName(next), asker: name(state.player), name })} Each treaty asks for warmer relations than the one before.`, "note"), row, ...treatyMeans(c, X)); // keyless hook: what a treaty does
  return box;
}

/** "Who would come" (story rules 12, ruling 181 point 1): each partner pledged to you, yes or no with the sum, in a war with enemy. */
function comeBox(enemy) {
  const c = whoWouldCome(state, geo(), state.player, enemy, ALLIES), box = el("div", undefined, "come"), list = el("ul", undefined, "list");
  list.append(...c.rows.map((r) => {
    const [who, word, sum] = comeRow(r, name), li = el("li", undefined, r.ok === true ? "yes" : r.ok === false ? "no" : "news"), sp = el("span");
    sp.append(el("b", `${who}: ${word}.`), " ", el("small", sum));
    li.append(sp);
    return li;
  }));
  box.append(el("h3", "Who would come"), ...(c.rows.length ? [list] : []), el("p", comeNote(c, name), "note"));
  return box;
}

// ---- sheets hook (capo-improve.md 1.2, ruling 180, mock-up 1): the war sheet and the peace table ----
const placeName = (id) => world.provinces.get(id)?.name || id;
const placeList = (ids) => andList(ids.map(placeName));
const peacePick = {}; // the terms ticked on the peace table, a foe: kept while the page is open, given only by "Propose these terms"
/** The posture ordered for a front this turn, if any, else the one the rules have. */
const postureNow = (f) => (state.orders || []).find((o) => o.verb === "POSTURE" && o.target === f.id)?.detail || f.posture;
function setPosture(foe, f, p) {
  const old = (state.orders || []).find((o) => o.verb === "POSTURE" && o.target === f.id);
  if (p === f.posture) { state.orders = (state.orders || []).filter((o) => o !== old); state.actions = (state.actions || []).filter((a) => a !== old?.text); save(); open("war"); return; } // back to what stands: no order
  order({ text: `${p === "generals" ? postureLabel(state, "generals") : `Set ${postureLabel(state, p).toLowerCase()}`} on ${f.label}.`, verb: "POSTURE", target: f.id, detail: p }); // rules13-api 2: POSTURE | foe | hold, press, main or generals
  open("war");
}
function warSheet(box) {
  const s = warSheetOf(state, geo(), state.player, RULES13, name);
  box.append(el("h2", "War"));
  if (!s.wars.length) { box.append(el("p", state.mode === "citizen" ? "You command no army." : "You are at peace.", "note")); return; }
  for (const w of s.wars) box.append(warPart(w, s.ready));
}
function warPart(w, ready) {
  const part = el("section", undefined, "warpart"), fronts = el("ul", undefined, "list fronts");
  part.dataset.foe = w.foe;
  const G = geo(), me = state.player, rules = ready ? frontsOf(state, G, me) : []; // the rules' own fronts, for the words (warwords.js)
  fronts.append(...w.fronts.map((f) => {
    const li = el("li"), chips = el("div", undefined, "row chips"), now = postureNow(f), raw = rules.find((x) => x.foe === f.id);
    li.dataset.front = f.id;
    for (const [k] of POSTURES) {
      const b = button(postureLabel(state, k), () => setPosture(w.foe, f, k), "plain chip");
      b.setAttribute("aria-pressed", String(now === k));
      if (!ready && k !== "generals") { b.disabled = true; b.title = "Postures come with story rules 13"; }
      else if (now !== k && !canTake({ ...f, weight: f.weight }, w.weight, k)) { b.disabled = true; b.title = "Not enough weight free"; }
      chips.append(b);
    }
    const pips = f.weight === null ? "" : ` ${"●".repeat(f.weight || 0)} against ${"●".repeat(f.foeWeight || 0)}`;
    const head = button(f.label, () => { if (f.mine[0]) map.show(f.mine[0]); }, "plain link"); // lane E has no single-front showing: the map goes to it
    head.title = "Show on the map";
    const stands = raw ? frontSentence(state, G, me, raw) : f.placed === "thin" ? `${postureLabel(state, "thin")}: no weight is left to hold it.` : "";
    const sub = `${stands}${f.push && !raw ? ` Next push ${fmtDate(f.push)}.` : ""}${pips}`.trim(); // the rules' sentence names the next push itself
    li.append(head, ...(sub ? [el("small", sub, "pips")] : []), chips);
    return li;
  }));
  const held = el("p", undefined, "note held");
  const both = heldList(state, me).filter((h) => (h.by === me && h.of === w.foe) || (h.by === w.foe && h.of === me));
  held.textContent = `${heldSentence(state, G, both, me) || "Neither side holds the other's land."} Held land is not owned: a peace decides it.`;
  const push = w.push ? `The next push: ${fmtDate(w.push)}.` : "No front presses: there is no push this month.";
  const score = el("p", scoreSentence(state, G, warScore(state, me, w.foe, G)), "score");
  part.append(el("h3", `Against ${name(w.foe)}`), el("h4", "Fronts"), fronts, el("p", `${weightLine(w.weight)} ${push}`, "note"),
    el("h4", "Held land"), held, el("h4", "War score"), score, peacePart(w.foe));
  return part;
}
function peacePart(foe) {
  const G = geo(), t = peaceTable(state, G, state.player, foe, peacePick[foe] || [], RULES13), box = el("div", undefined, "peacetable"), list = el("ul", undefined, "list terms");
  const picked = new Set(peacePick[foe] || []);
  list.append(...t.terms.map((x) => {
    const li = el("li"), l = el("label"), c = Object.assign(el("input"), { type: "checkbox", checked: picked.has(x.key) || (!t.ready && x.kind === "white") });
    c.dataset.key = x.key; c.disabled = !t.ready;
    c.onchange = () => { const k = new Set(peacePick[foe] || []); if (c.checked) { if (x.kind === "white") k.clear(); else for (const y of t.terms) if (y.kind === "white") k.delete(y.key); k.add(x.key); } else k.delete(x.key); peacePick[foe] = [...k]; open("war"); };
    l.append(c, ` ${x.label}`);
    li.append(l, el("span", String(x.price), "price"));
    return li;
  }));
  const offered = state.offers.some((o) => o.from === foe && o.kind === "peace"), proposed = (state.orders || []).find((o) => o.verb === "PEACE" && o.target === foe);
  const sums = el("div", undefined, "sums");
  sums.append(el("p", `${t.score ? `Asked ${t.asked} of ${Math.max(0, t.score.score)}.` : `Asked ${t.asked}.`}${t.over ? " More than your war score: they are less likely to agree." : ""}`, t.over ? "warn" : "note"),
    el("p", `A white peace: ${answerLine(t.before)}`, "note before"),
    el("p", `${t.after ? answerSentence(state, G, foe, t.after, pickOne) : ""} The sum: ${answerLine(t.after)}`.trim(), `after ${t.after?.ok ? "yes" : "no"}`));
  if (t.capped?.length) sums.append(el("p", `${t.cap[0].toUpperCase()}${t.cap.slice(1)}: ${placeList(t.capped)} would go home all the same.`, "warn capped"));
  sums.append(el("p", t.home.length ? `Land you hold and do not ask for goes home: ${placeList(t.home)}.` : "Land you hold and do not ask for goes home.", "note"));
  if (t.forced?.due) {
    const f = t.forced, ahead = f.ahead ? (f.ahead === state.player ? "You are ahead" : `${name(f.ahead)} is ahead`) : "Neither side is ahead";
    sums.append(el("p", `A forced peace is due: ${name(f.who)} is weary of war 6 of 6. ${ahead}, and the peace follows the war score: ${termsClause(state, G, f.terms || [])}.${f.over?.length ? ` ${CAP_WORDS[0].toUpperCase()}${CAP_WORDS.slice(1)}, so ${placeList(f.over)} goes home.` : ""} It binds you too.`, "warn forced"));
  }
  const go = el("div", undefined, "row"), keys = t.picked.length ? t.picked : t.terms.filter((x) => x.kind === "white").map((x) => x.key);
  const asked = t.terms.filter((x) => keys.includes(x.key)).map((x) => x.term).filter(Boolean), countered = !!proposed?.detail;
  const propose = (label, cls) => button(label, () => {
    order({ text: `Propose peace to ${name(foe)} (${foe}): ${termsClause(state, G, asked)}.`, verb: "PEACE", target: foe, detail: termsText(asked) || "white" }); // rules13-api 5: the detail is termsText(terms); "white" for a white peace (beta-3 review Capo 1)
    open("war");
  }, cls);
  // beta-2 review (Capo 11): a counter-offer while theirs is open. The rules answer a PEACE with terms of its own on its own sum,
  // offer or no (worldrules.js peace). Beta-3 review (Capo 1): a white peace from the table is a proposal too (detail
  // "white"), answered by the sum shown above, never their offer in its place; Accept under Actions takes the offer.
  if (offered) {
    const white = asked.every((x) => x.k === "white");
    go.append(el("p", `${name(foe)} has offered peace: accept or decline it under Actions, or ask terms of your own instead. ${countered ? `Your own ${proposed.detail === "white" ? "white peace is" : "terms are"} proposed: answered by the sum above, and the offer is set aside. If they refuse, the war goes on.` : `Proposed, ${white ? "a white peace is" : "your terms are"} answered by the sum above, in place of the offer: if they refuse, the war goes on.`}`, "note"));
    if (asked.length) go.append(propose(countered ? "Counter-offer made: change it" : white ? "Propose a white peace instead" : "Propose these terms instead", countered ? "plain" : "go"));
  } else go.append(propose(proposed ? "Terms proposed: change them" : "Propose these terms", proposed ? "plain" : "go"));
  box.append(el("h4", "Peace table"), el("p", `Each term has a price in war score. Tick the terms to ask for; the answer is worked out before you propose. ${t.cap ? `${t.cap[0].toUpperCase()}${t.cap.slice(1)}.` : ""}`.trim(), "note"), list, sums, go);
  return box;
}

// ---- the attack order: who leads, how, and the odds out of 100 before it is given (ruling 124) ----
const turnAttacks = () => Math.max(1, Math.ceil(monthsBetween(state.date, jumpFrom(state.date, jump))));
let attackPick = { seat: "", approach: "steady" };
function attackBox(p, holder = holderNow(p.id)) {
  const box = el("div"), who = el("select", undefined, "plain"), how = el("select", undefined, "plain"), list = commanders(state);
  if (!list.some((c) => c.seat === attackPick.seat)) attackPick.seat = (list.find((c) => c.seat === "war") || list[list.length - 1]).seat;
  who.append(...list.map((c) => new Option(`${c.seat === "generals" ? "Your generals" : c.name}: skill ${c.command}${c.off ? ", out of role (-10)" : ""}`, c.seat)));
  how.append(...Object.entries(APPROACHES).map(([k, [, said]]) => new Option(`${k[0].toUpperCase()}${k.slice(1)}: ${said}`, k)));
  who.value = attackPick.seat; how.value = attackPick.approach; who.style.maxWidth = how.style.maxWidth = "100%"; who.setAttribute("aria-label", "Who leads the attack"); how.setAttribute("aria-label", "How to attack");
  who.onchange = () => { attackPick.seat = who.value; card(p); }; how.onchange = () => { attackPick.approach = how.value; card(p); };
  const foe = holder, ans = peaceAnswer(state, state.player, foe), offered = state.offers.some((o) => o.from === foe && o.kind === "peace"), talks = el("div", undefined, "row");
  talks.append(button("The war sheet and peace table", () => { shutCard(); open("war"); })); // sheets hook
  if (!offered) talks.append(button(`Peace: would ${ans.ok ? "agree" : "refuse"}`, () => order({ text: `Propose peace to ${name(foe)} (${foe}).`, verb: "PEACE", target: foe, detail: "" })));
  box.append(comeBox(foe)); // screen hook: who would come, were they called
  box.append(el("h3", "Peace"), el("p", offered ? `${name(foe)} has offered peace: answer it under Actions, or ask terms of your own on the war sheet's peace table.` : `${answerSentence(state, geo(), foe, ans, pickOne)}${ans.ok ? ` By the rules: ${ans.why}.` : ""} A white peace sends held land home, and a truce of two years follows; the war sheet sets terms.`, "note"), talks);
  const a = attackPlan(state, geo(), state.player, p.id, attackPick, turnAttacks());
  if (!a.ok) { box.append(el("p", `${a.why.replace(/^attack on [^:]+ refused: /, "Cannot attack: ")}.`, "note")); return box; }
  const odds = el("p", `Odds: ${oddsLine(a.chance)}. Clean: taken. Costly: taken, but your army is spent for the turn. Failed: thrown back.`), row = el("div", undefined, "row");
  odds.setAttribute("aria-live", "polite");
  row.append(button("Order the attack", () => {
    const lead = list.find((c) => c.seat === a.boss.seat);
    order({ text: `Attack ${p.name} (${p.id}), led by ${lead.seat === "generals" ? "our generals" : lead.name}, ${a.approach}.`, verb: "ATTACK", target: p.id, seat: a.boss.seat, approach: a.approach });
  }, "go"));
  const parts = partsLine({ approach: a.plan.approach, parts: a.plan.parts.filter(([, n]) => n) });
  box.append(el("h3", "Attack"), who, how, el("p", `Might ${a.plan.skill} against ${a.plan.difficulty}${parts ? `, ${parts}` : ""}: chance ${a.chance} of 100 (never above 75).${a.note}`, "note"), odds, row);
  return box;
}

/** The game is out of sight: the launcher's menus are over it, or the window is hidden. */
const hiddenNow = () => stageHidden() || document.hidden;
/**
 * The weight each side has placed on each front (story rules 13's placeWeight), as the map reads it: [{ a, b, weight: { A, B } }].
 * Worked out once for a state of the wars and held land, since the map asks on every draw.
 */
let weights = { key: "", list: [] };
function frontWeights() {
  if (!state?.wars?.length) return [];
  const key = `${state.seed}:${state.turn}:${state.date}:${JSON.stringify(state.wars)}:${JSON.stringify(state.held || {})}:${(state.orders || []).filter((o) => o.verb === "POSTURE").map((o) => `${o.target}=${o.detail}`).join()}`;
  if (weights.key === key) return weights.list;
  const G = geo(), placed = new Map(), list = [];
  const on = (c) => { if (!placed.has(c)) { try { placed.set(c, new Map(placeWeight(state, G, c).fronts.map((f) => [f.foe, f.weight]))); } catch { placed.set(c, new Map()); } } return placed.get(c); };
  for (const w of state.wars) { const [a, b] = w.pair.split("|"); list.push({ a, b, weight: { [a]: on(a).get(b) || 0, [b]: on(b).get(a) || 0 } }); }
  weights = { key, list };
  return list;
}
async function start() {
  // session log hook: the switch is read once; the page, Why opened under the Ledger, and an error the page could not handle
  sessionNoter({ b: bridge }).then((f) => { note = f; note("page"); }, () => {});
  $("sheet").addEventListener("toggle", (e) => { if (e.target?.open && e.target.classList?.contains("why")) note("why"); }, true);
  addEventListener("error", () => note("error")); addEventListener("unhandledrejection", () => note("error"));
  await wordsKnown(); // the app's words and its Home, before anything is drawn
  $("map").setAttribute("aria-label", said($("map").getAttribute("aria-label")));
  // beta-2 review (Capo 1): the panel, the map view menu and the toast sit under the band at its own height, measured
  if (typeof ResizeObserver === "function") new ResizeObserver(() => { const h = $("top").offsetHeight; if (h) document.documentElement.style.setProperty("--top-h", `${h}px`); }).observe($("top"));
  const kept = load();
  // presets hook: a kept game opens on its own world; anything else starts on the real one
  try { if (!(await enter(kept?.state?.world))) await enter(); } catch (e) { note("error"); toast(`${e.message} Capo needs its web address, not a file opened by double-click.`); return; }
  map = holdWhileHidden(worldMap($("map"), world, { still: hiddenNow, owner: ownerOf, name, colour: viewColour, pick: card, picked: () => picked, mine: () => state?.player, tint: (id) => viewTint(view, X, id), // features hook: tint
    landTint: (base) => Math.max(base, 0.78), // beta-1 review S5: on the lit map each owner's colour lies clearly over the land, in every view
    year: () => (state ? Number(String(state.date).slice(0, 4)) : 9999), // figures hook: the era of the sculpted ships
    // 3D hook: fronts as lines, and capitals, armies, fleets, air wings and commanders as pieces, all read off the state
    wars: () => (state ? state.wars.map((w) => w.pair.split("|")) : []),
    allies: () => pledged(state), // keyless hook: the player's pledged partners, edged in green
    holder: (id) => holderNow(id), fronts: () => frontWeights(), // lane E: held land striped in the holder's colour, front lines between holders with weight pips
    pieces: () => { const G = geo(); return mapPieces({ world, homes, owner: ownerOf, might: (c) => mightOf(G, c), wars: state ? state.wars.map((w) => w.pair.split("|")) : [], player: state?.player, staff: state ? commanders(state).filter((x) => !x.off && x.seat !== "generals").length : 0,
      strength: state ? (c) => strengthOf(state, G, c) : null, g: state, cities: (on === "" || String(on).startsWith("fan:")) && !(state || scen())?.alt ? world.cities : null }); } }), hiddenNow); // capomap hook: strength pips, and missions read off the game for pins; mapdata hook: real cities on the real map only
  // stage hook (risk R3): hidden, the map draws nothing; shown, it draws once. Close keeps the game before the frame goes.
  onStage((kind) => { if (kind === "shown") map.wake(); else if (kind === "close" && state && state.seed === holding) save(); });
  document.addEventListener("visibilitychange", () => { if (!hiddenNow()) map.wake(); });
  motion = capoMotion(map, { still: hiddenNow }); // lane E: a closed turn told in moments; nothing moves while the game is hidden
  $("view").onchange = (e) => { view = e.target.value; keepPrefs(); map.refresh(); };
  legend = viewsInit($("view"), X, () => view); // features hook: more map views, and their legend
  loadPrefs($("view"));
  $("in").onclick = () => map.zoomBy(1.6);
  $("out").onclick = () => map.zoomBy(1 / 1.6);
  $("home").onclick = () => (state ? showCountry(state.player) : map.reset());
  const good = kept?.state ? checkSave(kept.state) : null;
  holding = keptNow()?.state.seed || null; // beta-1 review B1: the game kept here, which only replaceKept() may replace
  if (good && Number(kept.state.rules) < 12 && !(kept.state.seed in oldColours())) keepColours(kept.state.seed, true); // sheets hook: an older game keeps its colours
  if (good) { state = good; past = keptPast(kept); play(); const note = convertNote(kept.state); if (note) { save(); toast(note); } }
  else { if (kept) toast("The saved game in this browser could not be read, so a new one starts. Any game saved to a file can still be opened."); startScreen(); }
  importHash(); // game.html#import: the import screen, once the map is up
}
addEventListener("keydown", (e) => { if (e.key !== "Escape" || document.querySelector("dialog[open]")) return; if (guideAt >= 0) guide(-1); else if ($("card").style.display === "block") shutCard(); });
guard();
markPage(document); // "Early: still being polished" in the credit line, on a page under its bar, once MARK_EARLY is on
fictionCopy(); // phase 4 hook: what is copied out of the story says it is fiction
start().then(() => openHanded({ say: toast }));
