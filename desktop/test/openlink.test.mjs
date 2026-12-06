// SPDX-License-Identifier: AGPL-3.0-or-later
// "Open in the desktop app" links (desktop/openlink.js): only a table game and its #t= hash, or a page from a fixed
// list, ever becomes an address the app opens. Also the website's side (site/openapp.js) and the shell's wiring.
// Run with: node --test "desktop/test/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { GAMES, MOST_DATA, PAGES, SCHEME, makeOpenLink, openTarget, readOpenLink, targetFromArgs } from "../openlink.js";
import { appLink } from "../../site/openapp.js";
import { EARLY, GAMES as LISTED } from "../../site/home.js";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const DATA = "AE1x-_9zQkRt0abcDEF";

test("the scheme and its games: every table game the app lists, each with its built page", () => {
  assert.equal(SCHEME, "overture-of-empires");
  assert.deepEqual([...GAMES].sort(), [...LISTED, ...EARLY].map((g) => g.key).filter((k) => k !== "game").sort());
  for (const g of GAMES) assert.ok(existsSync(`${ROOT}play/${g}.html`), g);
  for (const p of Object.values(PAGES)) assert.ok(existsSync(`${ROOT}${p}`), p);
});

test("a table link opens its game's page with the same hash; a page link opens its page", () => {
  assert.equal(openTarget(`overture-of-empires://play/banners#t=${DATA}`), `overture://app/play/banners.html#t=${DATA}`);
  assert.equal(openTarget(`overture-of-empires://play/garden/#t=${DATA}`), `overture://app/play/garden.html#t=${DATA}`);
  assert.equal(openTarget("overture-of-empires://play/inch"), "overture://app/play/inch.html");
  assert.equal(openTarget("overture-of-empires://page/home"), "overture://app/site/home.html");
  assert.equal(openTarget("overture-of-empires://page/capo/"), "overture://app/play/game.html");
  assert.equal(openTarget(`OVERTURE-OF-EMPIRES://play/tile#t=${DATA}`), `overture://app/play/tile.html#t=${DATA}`, "the scheme's case does not matter");
  assert.deepEqual(readOpenLink(`overture-of-empires://play/fable#t=${DATA}`), { game: "fable", hash: `#t=${DATA}` });
  assert.equal(openTarget(`overture-of-empires://play/glass#t=${"A".repeat(MOST_DATA)}`), `overture://app/play/glass.html#t=${"A".repeat(MOST_DATA)}`);
});

test("refused: unknown games and pages, and the story game as a table", () => {
  for (const t of ["play/chess", "play/game", "play/world", "play/Banners", "play/", "page/about", "page/index", "page/", "page/home#t=" + DATA, "table/banners", "site/home"])
    assert.equal(openTarget(`overture-of-empires://${t}`), null, t);
  assert.equal(openTarget("overture-of-empires://page/__proto__"), null);
  assert.equal(openTarget("overture-of-empires://page/constructor"), null);
});

test("refused: bad hash characters, short or long data, other hashes, queries", () => {
  for (const h of ["#t=abc", `#t=${DATA}=`, `#t=${DATA}+/`, `#t=${DATA}%41`, `#t=${DATA} x`, `#t=${DATA}\n`, `#t=${DATA}#t=${DATA}`, `#t=${DATA}&x=1`, "#open=table/a.json", "#continue", "#", `#T=${DATA}`, `?#t=${DATA}`, `?x=1#t=${DATA}`, `#t=${"A".repeat(MOST_DATA + 1)}`, `#t=${DATA}"`, `#t=${DATA}<script>`])
    assert.equal(openTarget(`overture-of-empires://play/banners${h}`), null, h);
  assert.equal(openTarget(`overture-of-empires://play/banners#t=${"A".repeat(200000)}`), null);
});

test("refused: path tricks and other forms of the address", () => {
  for (const t of ["overture-of-empires://play/../site/home", "overture-of-empires://play/banners/../../desktop/main", "overture-of-empires://play/%2e%2e/banners",
    "overture-of-empires://play//banners", "overture-of-empires://play\\banners", "overture-of-empires:play/banners", "overture-of-empires:/play/banners",
    "overture-of-empires:///play/banners", "overture-of-empires://user@play/banners", "overture-of-empires://play:80/banners", "overture-of-empires://play/banners/x",
    "overture-of-empires://play/banners.html", "overture-of-empires://PLAY/banners", "overture-of-empires://play/banners//", " overture-of-empires://play/banners",
    "overture-of-empires://play/banners ", "overture-of-empires://play/c:\\x", "overture-of-empires://play/banners\u0000", "overture-of-empires://play/bannérs"])
    assert.equal(openTarget(t), null, t);
});

test("refused: other schemes and things that are not text", () => {
  for (const t of ["overture://app/play/banners.html", "https://example.com/play/banners.html#t=" + DATA, "file:///C:/Windows/system.ini", "javascript:alert(1)",
    "data:text/html,x", "overture-of-empire://play/banners", "overture-of-empiresx://play/banners", "", "C:\\Users\\x\\app"])
    assert.equal(openTarget(t), null, t);
  for (const t of [null, undefined, 1, {}, ["overture-of-empires://play/banners"]]) assert.equal(openTarget(t), null);
});

test("a command line: the first argument in the scheme counts; a bad one opens nothing", () => {
  const link = `overture-of-empires://play/banners#t=${DATA}`, at = `overture://app/play/banners.html#t=${DATA}`;
  assert.equal(targetFromArgs(["C:\\app\\Overture of Empires.exe", link]), at);
  assert.equal(targetFromArgs(["electron.exe", "A:\\repo\\desktop", "--allow-file-access-from-files", link]), at);
  assert.equal(targetFromArgs(["app.exe", "overture-of-empires://play/../x", link]), null, "the first is read, and refused");
  assert.equal(targetFromArgs(["app.exe"]), null);
  assert.equal(targetFromArgs(["app.exe", "https://example.com"]), null);
  assert.equal(targetFromArgs("overture-of-empires://page/home"), null);
  assert.equal(targetFromArgs(["x", "overture-of-empires://page/home"], "overture://app"), "overture://app/site/home.html");
});

test("the website's link is one the app reads, for the same table", () => {
  assert.equal(makeOpenLink("banners", `#t=${DATA}`), `overture-of-empires://play/banners#t=${DATA}`);
  assert.equal(makeOpenLink("chess", `#t=${DATA}`), null);
  const page = `https://example.org/play/banners.html#t=${DATA}`;
  for (const text of [`#t=${DATA}`, page]) {
    const href = appLink("banners", text);
    assert.equal(href, `overture-of-empires://play/banners#t=${DATA}`);
    assert.equal(openTarget(href), `overture://app/play/banners.html#t=${DATA}`);
  }
  for (const g of GAMES) assert.equal(openTarget(appLink(g, `#t=${DATA}`)), `overture://app/play/${g}.html#t=${DATA}`);
  assert.equal(appLink("banners", "#t=short"), "");
  assert.equal(appLink("banners", "no link here"), "");
  assert.equal(appLink("../x", `#t=${DATA}`), "");
  assert.equal(appLink("banners", `#t=${"A".repeat(MOST_DATA + 1)}`), "");
});

test("the shell: registers when installed, reads the command line on a cold start and a second launch, opens only openlink's address", () => {
  const main = readFileSync(new URL("../main.js", import.meta.url), "utf8");
  assert.match(main, /import \{ SCHEME as LINK_SCHEME, targetFromArgs \} from "\.\/openlink\.js";/);
  assert.match(main, /if \(app\.isPackaged && !app\.isDefaultProtocolClient\(LINK_SCHEME\)\) app\.setAsDefaultProtocolClient\(LINK_SCHEME\);/);
  assert.match(main, /let linked = first \? targetFromArgs\(process\.argv, ORIGIN\) : null;/);
  assert.match(main, /app\.on\("second-instance", \(_e, argv\) => \{\n  const to = targetFromArgs\(argv, ORIGIN\);/);
  // what a link opens comes only from targetFromArgs: linked is set from it alone, and the second launch hands its own result to
  // go(), which loads it, or on the launcher gives it to the stage (desktop/frames.js goTo)
  assert.deepEqual([...main.matchAll(/\blinked = ([^;]+);/g)].map((m) => m[1]), ["first ? targetFromArgs(process.argv, ORIGIN) : null", "to", "null"]);
  assert.ok(main.includes("const to = targetFromArgs(argv, ORIGIN);\n  if (!win || win.isDestroyed()) { if (to) linked = to; return; }\n  if (to) go(to);"));
  assert.match(main, /const to = linked; linked = null; win\.loadURL\(to\);/);
});
