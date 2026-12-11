// SPDX-License-Identifier: AGPL-3.0-or-later
// About and Keyboard shortcuts (site/about.js): the window's keys are the app menu's own, each game's keys are the ones its
// page reads, and the page leads with the app, keeping the shell's numbers to one Details line at the end.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GAME_KEYS, LICENCE_URL, TABLE_KEYS, WINDOW_KEYS, detailsLine, forMac, shellOf, show, updateBox } from "../site/about.js";
import { GAMES, EARLY } from "../site/home.js";
import { LICENCE_URL as SHELL_LICENCE, menu, shortcuts } from "../desktop/menu.js";
import { SOURCE_URL, VERSION } from "../site/config.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the window's keys are the app menu's own shortcuts, every one", () => {
  const box = shortcuts(menu({}), "win32").detail.split("\n").filter((l) => /: /.test(l)).map((l) => l.split(": "));
  for (const [name, keys] of box) assert.ok(WINDOW_KEYS.some(([k, what]) => k === keys && what.startsWith(name)), `${name}: ${keys}`);
  assert.ok(WINDOW_KEYS.some(([k]) => k === "Alt+F4"));
  assert.equal(SHELL_LICENCE, LICENCE_URL);
  assert.equal(forMac("Ctrl+Plus or Ctrl+=", true), "Cmd+Plus or Cmd+=");
  assert.equal(forMac("Ctrl+R", false), "Ctrl+R");
});

/** The single letters a list of keys names: "R", "E, twice", "N or Right arrow". */
const lettersOf = (keys) => new Set(keys.flatMap(([k]) => [...k.matchAll(/(?:^|\s)([A-Z])(?=$|,|\s)/g)].map((m) => m[1].toLowerCase())));
/** The letters a game's page acts on: its own keys() and the table's E and U (site/table.js). */
function pageLetters(key) {
  const own = [...read(`site/${key}.js`).matchAll(/k === "([a-z])"/g)].map((m) => m[1]);
  const live = key === "inch" ? [...read("site/inchlive.js").matchAll(/k === "([a-z])"/g)].map((m) => m[1]) : [];
  return new Set([...own, ...live]);
}

test("each game's keys are grouped by game, in Home's order, and name the letters its page acts on", () => {
  assert.deepEqual(GAME_KEYS.map((g) => g.name), [...GAMES, ...EARLY].map((g) => g.name));
  const table = read("site/table.js");
  assert.match(table, /if \(k === "u" && turns\) undo\(\);/, "U takes back in every game with turns");
  assert.match(table, /toast\("End your turn\? Press E again\."\)/, "E is pressed twice");
  for (const g of GAME_KEYS.filter((x) => x.key !== "game")) {
    const listed = lettersOf(g.keys), acts = pageLetters(g.key);
    for (const l of acts) assert.ok(listed.has(l), `${g.name}: ${l.toUpperCase()} is listed`);
    for (const l of listed) assert.ok(acts.has(l) || l === "u" || l === "e", `${g.name}: ${l.toUpperCase()} is a key its page reads`);
  }
  const capo = read("site/game.js");
  assert.match(capo, /e\.key !== "Escape"/);
  assert.match(capo, /e\.key === "Enter" && !e\.shiftKey/);
  assert.match(table, /Plus and minus zoom, 0 goes back to the opening view, arrows move it/);
  assert.ok(TABLE_KEYS.length >= 3);
});

test("the Details line names the shell's numbers, and only in the app", () => {
  const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) overture-of-empires/0.0.1 Chrome/140.0.7339.41 Electron/45.6.0 Safari/537.36";
  assert.deepEqual(shellOf(ua), { electron: "45.6.0", chrome: "140.0.7339.41" });
  assert.equal(detailsLine("0.0.1", ua), "Details: desktop app 0.0.1, Electron 45.6.0, Chromium 140.0.7339.41.");
  assert.equal(detailsLine("", ua), "", "the website has no Details line");
  assert.deepEqual(updateBox({ available: true, why: "Version 2.0.0 is ready to install." }), { words: "Version 2.0.0 is ready to install.", install: true });
  assert.equal(updateBox(null), null);
  assert.equal(updateBox({ off: true, why: "Updates are off. No update address is set." }), null, "the builder's switch is not shown");
});

/** A small fake page. */
function fakeDoc() {
  class E {
    constructor(tag) { Object.assign(this, { tag, kids: [], hidden: false, own: "" }); }
    append(...x) { this.kids.push(...x); }
    replaceChildren(...x) { this.kids = x; }
    set textContent(t) { this.own = t; this.kids = []; }
    get textContent() { return this.own + this.kids.map((k) => k.textContent).join(" "); }
  }
  const els = {};
  for (const id of ["version", "links", "game-keys", "window-keys", "details", "close", "update"]) { els[id] = new E("div"); if (["window-keys", "close", "update"].includes(id)) els[id].hidden = true; }
  return { els, createElement: (t) => new E(t), getElementById: (id) => els[id] };
}

test("the page: the app first, the keys grouped by game, the shell's numbers last", () => {
  let doc = fakeDoc();
  show(doc, { app: "", update: null, ua: "", mac: false });
  assert.equal(doc.els.version.textContent, `Version ${VERSION}.`);
  assert.deepEqual(doc.els.links.kids.map((a) => a.href), [SOURCE_URL, LICENCE_URL]);
  assert.equal(doc.els["window-keys"].hidden, true, "the website has no window keys");
  assert.equal(doc.els.details.textContent, "");
  assert.match(doc.els["game-keys"].textContent, /Concerto of Conquest .*R Roll once\./);
  doc = fakeDoc();
  show(doc, { app: "0.0.1", update: { available: true, why: "Version 2.0.0 is ready to install." }, ua: "Chrome/140.0 Electron/45.6.0", mac: false, apply: async () => ({ why: "Installed." }) });
  assert.equal(doc.els["window-keys"].hidden, false);
  assert.match(doc.els["window-keys"].textContent, /Alt\+Home Home\./);
  assert.equal(doc.els.details.textContent, "Details: desktop app 0.0.1, Electron 45.6.0, Chromium 140.0.");
  assert.equal(doc.els.update.hidden, false);
  assert.match(doc.els.update.textContent, /ready to install/);
  assert.equal(doc.els.close.hidden, false);

  const html = read("site/about.html"), at = (w) => html.indexOf(w);
  for (const [a, b] of [["Overture of Empires</h1>", 'id="version"'], ['id="version"', "Arnote Studios"], ["Arnote Studios", "GNU Affero General Public License"], ["GNU Affero", 'id="links"'], ['id="links"', 'id="keys"'], ['id="keys"', 'id="details"']]) assert.ok(at(a) > 0 && at(a) < at(b), `${a} before ${b}`);
  assert.doesNotMatch(html, /Electron|Chromium/, "the shell's names are only in Details, filled in by the page");
});

test("the app opens About and the keys as its own page in a window of its own, with the plain boxes kept for a copy without it", () => {
  const main = read("desktop/main.js");
  assert.match(main, /const ABOUT = `\$\{ORIGIN\}\/site\/about\.html`/);
  assert.match(main, /about: \(\) => \{ showHelp\("about", template\); \}/);
  assert.match(main, /shortcuts: \(\) => \{ showHelp\("keys", template\); \}/);
  assert.match(main, /sandbox: true, nodeIntegration: false/);
  assert.match(main, /return part === "keys" \? showShortcuts\(template\) : showAbout\(\);/);
});

test("a minimised window keeps its timers at full speed but stops drawing: the timer switches, not backgroundThrottling", () => {
  const main = read("desktop/main.js");
  assert.match(main, /^app\.commandLine\.appendSwitch\("disable-background-timer-throttling"\);$/m);
  assert.match(main, /^app\.commandLine\.appendSwitch\("disable-features", "IntensiveWakeUpThrottling"\);$/m);
  // set before the app is ready (switches read later are ignored), and no window turns throttling off itself, which
  // would keep a minimised page "shown" and drawing every frame
  assert.ok(main.indexOf("disable-background-timer-throttling") < main.indexOf("app.whenReady()"));
  assert.doesNotMatch(main, /backgroundThrottling\s*:/);
  assert.equal(main.match(/new BrowserWindow\(/g).length, 2, "a new window keeps the default too");
});
