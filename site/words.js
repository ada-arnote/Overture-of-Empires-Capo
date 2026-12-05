// SPDX-License-Identifier: AGPL-3.0-or-later
// The words a page says differently in the app and on the website, and with a mouse or a finger.
// The app is told by the bridge (info().kind); the first guess, before it answers, is whether a shell is there, as site/target.js guesses.
// A touch screen keeps tap and pinch; a mouse gets click and scroll. Nothing here touches the page, so it is tested in Node.
import { bridge } from "./bridge.js";
// skins hook: the current game skin's words for the game on this page (src/skins/skins.js), and whether test skins show
import { setTestSkins, skinSay, term as skinTerm } from "../src/skins/skins.js";
import { PUBLIC_TEST_SKINS, SHOW_TEST_SKINS } from "./config.js";

/** The words for one place (app true: the desktop app) and one hand (touch true: a finger). */
export function wordsFor(app, touch) {
  return Object.freeze({
    app, touch,
    tap: touch ? "tap" : "click", Tap: touch ? "Tap" : "Click", tapping: touch ? "tapping" : "clicking", Tapping: touch ? "Tapping" : "Clicking",
    zoom: touch ? "Pinch with two fingers to zoom, and drag the map." : "Scroll to zoom, and drag the map.",
    here: app ? "in the app" : "in this browser", // where games and settings are kept
    keeper: app ? "The app" : "This browser", // what keeps them, at the start of a sentence
    site: app ? "the app" : "this site",
    brand: app ? "Overture of Empires" : "Overture of Empires: Capo",
    home: app ? "../site/home.html" : "./", // All games: the app's own Home (from site/ and the built play/ copy alike), or the website's front page
  });
}

/** Is the main pointer a finger? */
export const touchOf = (host = globalThis) => { try { return !!host.matchMedia?.("(pointer: coarse)").matches; } catch { return false; } };

let now = wordsFor(!!globalThis.bridge, touchOf());
/** The words as best known now. */
export const wording = () => now;
/** The words once the bridge has answered. */
export const wordingReady = (b = bridge, host = globalThis) => Promise.resolve().then(() => b.info()).then((i) => { if (i?.test) testFlag(host, true); return i?.kind === "desktop"; }, () => false).then((app) => (now = wordsFor(app, touchOf(host))));

// skins hook: the Traditional skin is for testing. It shows only when SHOW_TEST_SKINS (site/config.js) lets test skins ship
// at all, and a test flag is on: the app's own test build (info().test: not packaged, or OVERTURE_DEV=1), or on the website
// ?test=1 in the address, which is kept in this browser until ?test=0 (capo-test). With PUBLIC_TEST_SKINS every visitor has
// the flag unless this browser turned it off (capo-test "0").
const TEST_KEY = "capo-test", SEEN_KEY = "capo-test-seen";
let appTest = false;
/** Is a test flag on? `app` true: the app said it is a test build. Sets the skins' switch to match. `address` false reads the kept flag alone. */
export function testFlag(host = globalThis, app = false, address = true) {
  let on = (appTest ||= app);
  try {
    const q = address ? new URLSearchParams(host.location?.search || "").get("test") : null;
    if (q === "1") { host.localStorage?.setItem(TEST_KEY, "1"); host.localStorage?.setItem(SEEN_KEY, "1"); } else if (q === "0") { if (PUBLIC_TEST_SKINS) host.localStorage?.setItem(TEST_KEY, "0"); else host.localStorage?.removeItem(TEST_KEY); }
    const kept = host.localStorage?.getItem(TEST_KEY);
    on ||= kept === "1" || (PUBLIC_TEST_SKINS && kept !== "0");
  } catch { on ||= PUBLIC_TEST_SKINS; /* no storage: the address alone, or everyone */ }
  setTestSkins(SHOW_TEST_SKINS && on);
  return SHOW_TEST_SKINS && on;
}
/** Has this browser ever been given the website's test flag (?test=1)? Then the table Settings shows a small Testing switch. */
export function testSeen(host = globalThis) {
  if (!SHOW_TEST_SKINS) return false;
  if (PUBLIC_TEST_SKINS) return true;
  try { return host.localStorage?.getItem(SEEN_KEY) === "1" || host.localStorage?.getItem(TEST_KEY) === "1"; } catch { return false; }
}
/** The Testing switch: turn the kept test flag on or off, the same as ?test=1 and ?test=0. Answers whether test skins are on now. */
export function setTestFlag(on, host = globalThis) {
  try { if (on) { host.localStorage?.setItem(TEST_KEY, "1"); host.localStorage?.setItem(SEEN_KEY, "1"); } else if (PUBLIC_TEST_SKINS) host.localStorage?.setItem(TEST_KEY, "0"); else host.localStorage?.removeItem(TEST_KEY); } catch { /* this visit only */ }
  return testFlag(host, false, false);
}
testFlag();
/** The game whose words this page shows (a table game sets it once); none leaves every line as written. */
let game = "";
export const useGame = (key) => { game = String(key || ""); };
/** A shown line in the current skin's words for this page's game (or for `g`). */
export const skinned = (text, g = game) => skinSay(g, text);
/** A key term (a piece, resource, building, card or phase) in the current skin's words: term("province", "Province"). */
export const term = (key, fallback = key, g = game) => skinTerm(g, key, fallback);

// Longer lines, written in the website's words with a finger in mind, said through say(): in the app "this browser"
// becomes "the app", and with a mouse a tap becomes a click and "pinch or scroll" just "scroll". Longer phrases go first.
const PLACE = [
  [/\bthis site keeps in this browser\b/g, "the app keeps"],
  [/\bkept on this site\b/g, "kept in the app"],
  [/\b(join|joins) your browser straight to\b/g, "$1 your game straight to"],
  [/\byour browsers (are joined|talk)\b/g, "your games $1"],
  [/\b([Tt])his browser\b/g, (_, t) => `${t}he app`],
  [/\b([Tt])his site\b/g, (_, t) => `${t}he app`],
  [/\bclosing the page\b/g, "closing the app"],
  [/\bIf the browser\b/g, "If the app"],
  // the app reaches a server on this computer itself: no browser asks about devices on the network
  [/ ?(?:If your browser asks|Your browser may also ask) whether this page may reach devices on your network[:,] allow it\./g, ""],
  [/ ?Allow the browser's question about devices on your network\./g, ""],
];
const HAND = [
  [/\b(?:pinch or scroll|scroll or pinch)\b/g, "scroll"],
  [/\bthe wheel or two fingers\b/g, "the wheel"],
  [/\b([Tt])ap(s|ped|ping)?\b/g, (_, t, end) => `${t === "T" ? "C" : "c"}lick${{ ped: "ed", ping: "ing" }[end] ?? end ?? ""}`],
];
export const swap = (rules, t) => rules.reduce((s, [from, to]) => s.replace(from, to), t);
/** A line in the words w gives: the app's place words when w.app, a mouse's when not w.touch, and the skin's words for game g. */
export const sayIn = (w, text, g = game) => { let t = String(text); if (w.app) t = swap(PLACE, t); if (!w.touch) t = swap(HAND, t); return skinSay(g, t); };
/** A line in the words as best known now. */
export const say = (text, g = game) => sayIn(now, text, g);
/** One of two lines: the website's, or the app's. */
export const pick = (web, inApp) => (now.app ? inApp : web);
let asked = null;
/** Settles once the bridge has answered (asked once): a page that draws its words at once waits for it first. */
export const known = () => (asked ??= wordingReady());
