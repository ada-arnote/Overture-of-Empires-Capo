// SPDX-License-Identifier: AGPL-3.0-or-later
// The few words a table page says differently in the app and on the website, and with a mouse or a finger.
// The app is told by the bridge (info().kind); the first guess, before it answers, is whether a shell is there, as site/target.js guesses.
// A touch screen keeps tap and pinch; a mouse gets click and scroll. Nothing here touches the page, so it is tested in Node.
import { bridge } from "./bridge.js";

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
    home: app ? "home.html" : "./", // All games: the app's own Home, or the website's front page
  });
}

/** Is the main pointer a finger? */
export const touchOf = (host = globalThis) => { try { return !!host.matchMedia?.("(pointer: coarse)").matches; } catch { return false; } };

let now = wordsFor(!!globalThis.bridge, touchOf());
/** The words as best known now. */
export const wording = () => now;
/** The words once the bridge has answered. */
export const wordingReady = (b = bridge, host = globalThis) => Promise.resolve().then(() => b.info()).then((i) => i?.kind === "desktop", () => false).then((app) => (now = wordsFor(app, touchOf(host))));
