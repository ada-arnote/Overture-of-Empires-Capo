// SPDX-License-Identifier: AGPL-3.0-or-later
// The desktop app's home (site/home.js): cards from data, the newest saves over all kinds, and only the calls can names.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { EARLY, GAMES, KINDS, STORY_KEY, build, card, early, gather, going, goingRow, hero, newest, pageOf, saveRow, show, storyLine, tableKey, updateWords, where } from "../site/home.js";
import { KINDS as SHELL_KINDS } from "../desktop/saves.js";
import { VERSION } from "../site/config.js";

const at = (p) => new URL(`../${p}`, import.meta.url);
const text = (t) => (typeof t === "string" ? t : t.slice(2).map(text).join(""));
const find = (t, tag) => (typeof t === "string" ? [] : [...(t[0] === tag ? [t] : []), ...t.slice(2).flatMap((k) => find(k, tag))]);

test("the listed games are cards built from data, each with its picture and its page", () => {
  assert.deepEqual(GAMES.map((g) => g.name), ["Brass and Banners", "The Island Fable", "Grain and Glass", "An Inch of Ink", "Capo, the story game"]);
  for (const g of GAMES) {
    const c = card(g), [img] = find(c, "img"), [a] = find(c, "a"), [h3] = find(c, "h3");
    assert.equal(c[0], "li");
    assert.equal(text(h3), g.name);
    assert.ok(existsSync(at(`site/${img[1].src}`)), `${img[1].src} is one of the site's pictures`);
    assert.ok(img[1].alt.length > 10, "the picture is described");
    assert.equal(a[1].href, `#game=${g.key}`, "the card opens the game's page in the launcher");
    assert.ok(existsSync(at(`play/${g.key}.html`)), `${g.key} has a built page`);
    assert.equal(text(a), `Open ${g.name}`, "Open, and the game's name for a screen reader");
  }
});

test("the early games are a smaller group, each marked early", () => {
  assert.deepEqual(EARLY.map((g) => g.key), ["margins", "stacking", "tile", "garden"]);
  for (const g of EARLY) {
    const row = early(g), [a] = find(row, "a");
    assert.equal(find(row, "img").length, 0, "no picture");
    assert.match(text(a), /\(early\)$/);
    assert.equal(a[1].href, `#game=${g.key}`);
    assert.ok(existsSync(at(`play/${g.key}.html`)));
  }
});

test("the home page asks for every kind of save the shell keeps", () => {
  assert.deepEqual([...KINDS].sort(), SHELL_KINDS.filter((k) => !["theme", "ailog", "report", "skin"].includes(k)).sort());
});

test("each save goes to the page that opens it, handed to it by id in the hash", () => {
  const e = (id, when = 1) => ({ id, name: id.split("/")[1].replace(/\.json$/, ""), when, size: 10 });
  assert.equal(where(e("table/fable-12.json")).page, "../play/fable.html#open=table/fable-12.json");
  assert.equal(where(e("table/fable-12.json")).game, "The Island Fable");
  assert.equal(where(e("table/tile-3.json")).page, "../play/tile.html#open=table/tile-3.json");
  assert.equal(where(e("story/capo-poland-turn-4.json")).page, "../play/game.html#open=story/capo-poland-turn-4.json");
  assert.equal(where(e("scenario/capo-scenario-x.json")).page, "../play/game.html#open=scenario/capo-scenario-x.json");
  assert.equal(where(e("campaign/banners-campaign-a-1-of-5.json")).page, "../play/banners.html#open=campaign/banners-campaign-a-1-of-5.json");
  assert.equal(where(e("ledger/inch-ledger.json")).page, "../play/inch.html#open=ledger/inch-ledger.json");
  for (const x of [where(e("table/fable-12.json")), where(e("ledger/inch-ledger.json"))]) assert.equal(x.how, undefined, "no words on which button to press");
  assert.equal(where(e("table/nosuchgame-4.json")), null, "a table no page plays is left out");
  assert.equal(where(e("table/banners-x.json")), null);
  assert.equal(where({ id: "story/a b.json", name: "a b" }), null, "an id the shell would not make is never put in a link");
  assert.equal(where({ id: "story/../x.json", name: "x" }), null);
  assert.equal(where({ id: "other/a.json", name: "a" }), null);
  assert.equal(where(null), null);
});

test("Continue shows the newest saves over all kinds, newest first, at most six", () => {
  const e = (id, when) => ({ id, name: id.split("/")[1].replace(/\.json$/, ""), when, size: 1 });
  const lists = [
    [e("table/banners-30.json", 50), e("table/glass-8.json", 10), e("table/zzz-1.json", 99)],
    [e("story/capo-a-turn-2.json", 70)],
    [],
    [e("ledger/inch-ledger.json", 20)],
    [e("scenario/capo-scenario-b.json", 60), e("scenario/capo-scenario-a.json", 60), e("campaign/banners-campaign-c-0-of-5.json", 5), e("table/inch-4.json", 40)],
  ];
  const got = newest(lists);
  assert.deepEqual(got.map((s) => s.name), ["capo-a-turn-2", "capo-scenario-a", "capo-scenario-b", "banners-30", "inch-4", "inch-ledger"]);
  assert.equal(newest(lists, 2).length, 2);
  assert.deepEqual(newest([[], []]), []);
  const row = saveRow(got[0], () => "3 Dec 2026, 10:00");
  assert.equal(find(row, "a")[0][1].href, "../play/game.html#open=story/capo-a-turn-2.json");
  assert.doesNotMatch(text(row), /There, /, "the row does not say which button to press");
  assert.match(text(row), /Turn 2\. Saved 3 Dec 2026, 10:00\./, "where it stands, in words");
  assert.match(text(find(row, "a")[0]), /^Continue: Capo, the story game, Turn 2$/, "each link is told apart by where it stands");
  assert.match(text(saveRow(got[3], () => "today")), /30 moves in\. Saved today\./);
  // a saved scenario is a start: its name in words, and Start (cold review M4)
  const sc = saveRow(where(e("scenario/capo-scenario-the-amber-coast.json", 9)), () => "3 Dec 2026, 10:00");
  assert.match(text(sc), /The amber coast. Saved 3 Dec 2026, 10:00./);
  assert.equal(text(find(sc, "a")[0]), "Start: Capo, a scenario, The amber coast");
  // each row shows its game's picture, unread: its words are the row's
  assert.equal(find(row, "img")[0][1].src, "shots/capo.webp");
  assert.equal(find(row, "img")[0][1].alt, "");
});

/** A fake bridge that records each call. */
function fake(can, { kind = "desktop", lists = {}, update = { why: "This is the newest version." } } = {}) {
  const calls = [];
  return {
    calls,
    b: {
      info: async () => { calls.push("info"); return { kind, version: "0.1.0", can }; },
      saves: { list: async (k) => { calls.push(`list ${k}`); return lists[k] || []; } },
      update: { status: async () => { calls.push("update.status"); return update; } },
    },
  };
}

test("only the calls info().can names are made", async () => {
  const all = ["info", "saves.list", "update.status"];
  let f = fake(all, { lists: { table: [{ id: "table/banners-3.json", name: "banners-3", when: 5 }] } });
  let d = await gather(f.b);
  assert.equal(d.app, true);
  assert.deepEqual(f.calls, ["info", ...KINDS.map((k) => `list ${k}`), "update.status"]);
  assert.equal(d.saves.length, 1);
  assert.equal(d.update, null, "nothing to act on: Home says nothing of the update check");

  f = fake(["info"]);
  d = await gather(f.b);
  assert.deepEqual(f.calls, ["info"], "no saves.list, no update.status");
  assert.equal(d.saves, null);
  assert.equal(d.update, null);

  f = fake(["info", "saves.write", "saves.read"], { kind: "web" });
  d = await gather(f.b);
  assert.deepEqual(d, { app: false });
  assert.deepEqual(f.calls, ["info"], "the website makes no other call");

  f = fake(all);
  f.b.saves.list = async (k) => { if (k === "story") throw new Error("refused"); return []; };
  f.b.update.status = async () => { throw new Error("gone"); };
  d = await gather(f.b);
  assert.deepEqual(d.saves, [], "one kind that fails does not hide the rest");
  assert.equal(d.update, null);
});

test("Home names only update news a player can act on", () => {
  assert.equal(updateWords({ available: true, version: "1.2.0", why: "Version 1.2.0 is ready to install." }), "Version 1.2.0 is ready. Install it from Help, About.");
  assert.equal(updateWords({ why: "Version 1.2.0 is installed. It is used from the next start." }), "Version 1.2.0 is installed. It is used from the next start.");
  for (const why of ["Updates are off. No update address is set.", "Updates have not been checked yet.", "Updates could not be checked: ENOTFOUND x. The game keeps running this version.", "This is the newest version."]) assert.equal(updateWords({ off: true, why }), null, why);
  assert.equal(updateWords(null), null);
});

/** A store as localStorage is, from a plain object. */
const storeOf = (o) => ({ getItem: (k) => (Object.hasOwn(o, k) ? o[k] : null) });
const tableSave = (game, moves) => JSON.stringify({ save: JSON.stringify({ format: 1, game, version: "1", options: { seats: 2 }, seed: "s", moves: Array(moves).fill({}), end: "x" }), kinds: ["you", "normal"], look: [] });

test("Continue finds the games in progress: the story game first, then the table games in Home's order", () => {
  assert.equal(STORY_KEY, "capo-game-1");
  assert.equal(tableKey("banners"), "capo-banners-2");
  const story = JSON.stringify({ state: { player: "POL", turn: 12, date: "1937-03-04", log: [] }, past: [] });
  const g = going(storeOf({ [STORY_KEY]: story, [tableKey("glass")]: tableSave("glass", 1), [tableKey("banners")]: tableSave("banners", 42), [tableKey("garden")]: tableSave("garden", 0) }));
  assert.deepEqual(g.map((x) => x.key), ["game", "banners", "glass", "garden"]);
  assert.deepEqual(g.map((x) => x.page), ["../play/game.html", "../play/banners.html#continue", "../play/glass.html#continue", "../play/garden.html#continue"], "a table game resumes straight in");
  assert.deepEqual(g.slice(1).map((x) => x.line), ["Against a bot, 42 moves in.", "Against a bot, 1 move in.", "Against a bot, just begun."]);
  assert.equal(g[0].who, "POL");
  assert.match(storyLine(g[0], { POL: "Poland" }), /^Poland, turn 12, .*1937\.$/);
  assert.match(storyLine(g[0], {}), /^POL, turn 12/, "no name to hand: the code");
  const own = going(storeOf({ [STORY_KEY]: JSON.stringify({ state: { player: "NEW", turn: 3, custom: { code: "NEW", name: "Free Isles" } } }) }));
  assert.equal(storyLine(own[0]), "Free Isles, turn 3.");
  // a country a scenario renamed goes by its new name (cold review M3)
  const renamed = going(storeOf({ [STORY_KEY]: JSON.stringify({ state: { player: "LTU", turn: 2, alt: { lands: { LTU: { name: "Amber League" } } } } }) }));
  assert.equal(storyLine(renamed[0], { LTU: "Lithuania" }), "Amber League, turn 2.");
  // what is not a game in progress is left out, and nothing throws
  const junk = going(storeOf({ [STORY_KEY]: "{", [tableKey("fable")]: JSON.stringify({ save: "nope", kinds: ["you"] }), [tableKey("tile")]: JSON.stringify({ save: JSON.parse(tableSave("tile", 2)).save, kinds: ["you", "away"] }), [tableKey("inch")]: "null" }));
  assert.deepEqual(junk, []);
  assert.deepEqual(going(null), []);
  assert.deepEqual(going({ getItem: () => { throw new Error("off"); } }), []);
});

test("Home's hero: the game in progress, else the newest save, else Capo, each with its picture and one way in", () => {
  const one = hero([{ key: "banners", game: "Brass and Banners", line: "42 moves in.", page: "../play/banners.html#continue" }], []);
  assert.equal(one.head, "Last played");
  assert.equal(find(one.tree, "a")[0][1].href, "../play/banners.html#continue");
  assert.equal(text(find(one.tree, "a")[0]), "Continue: Brass and Banners");
  assert.equal(find(one.tree, "img")[0][1].src, "shots/banners.webp");
  const saved = hero([], [where({ id: "table/glass-14.json", name: "glass-14", when: 5 })], () => "today");
  assert.equal(saved.head, "Last saved");
  assert.equal(find(saved.tree, "a")[0][1].href, "../play/glass.html#open=table/glass-14.json");
  const none = hero([], []);
  assert.equal(none.head, "Featured");
  assert.equal(text(find(none.tree, "a")[0]), "Play: Capo, the story game");
  assert.equal(find(none.tree, "a")[0][1].href, "../play/game.html");
});

test("a game in progress opens its page and continues: the story game on its own, a table game by #continue", () => {
  const s = goingRow({ key: "game", game: "Capo, the story game", line: "Poland, turn 12.", page: "../play/game.html" });
  assert.equal(find(s, "a")[0][1].href, "../play/game.html");
  assert.equal(text(find(s, "a")[0]), "Continue: Capo, the story game");
  const t = goingRow({ key: "banners", game: "Brass and Banners", line: "42 moves in.", page: "../play/banners.html#continue" });
  assert.equal(find(t, "a")[0][1].href, "../play/banners.html#continue");
  assert.equal(text(find(t, "a")[0]), "Continue: Brass and Banners");
  assert.doesNotMatch(text(t), /Open it/);
});

test("gather names the story game's country, fetching the map's names only when it must", async () => {
  const f = fake(["info"]), story = { state: { player: "POL", turn: 2, date: "1936-01-01" } };
  let asked = 0;
  const names = async () => { asked++; return { POL: "Poland" }; };
  let d = await gather(f.b, storeOf({ [STORY_KEY]: JSON.stringify(story) }), names);
  assert.match(d.going[0].line, /^Poland, turn 2/);
  assert.equal(asked, 1);
  d = await gather(f.b, storeOf({}), names);
  assert.deepEqual(d.going, []);
  assert.equal(asked, 1, "no story game: no map fetched");
  d = await gather(f.b, storeOf({ [STORY_KEY]: JSON.stringify(story) }), async () => { throw new Error("gone"); });
  assert.match(d.going[0].line, /^POL, turn 2/);
});

/** A small fake page: elements with attributes, children and text; markup is never read. */
function fakeDoc(ids) {
  class E {
    constructor(tag) { Object.assign(this, { tag, attrs: {}, kids: [], hidden: false, own: "" }); }
    setAttribute(k, v) { this.attrs[k] = v; }
    append(...xs) { this.kids.push(...xs); }
    replaceChildren(...xs) { this.kids = xs; }
    after(x) { (doc.moved ||= []).push([this.id, x.id]); }
    set textContent(t) { this.own = t; this.kids = []; }
    get textContent() { return this.own + this.kids.map((k) => k.textContent).join(""); }
  }
  const doc = { els: {}, createElement: (t) => new E(t), createTextNode: (t) => ({ textContent: t, text: true }) };
  for (const id of ids) { doc.els[id] = new E("div"); doc.els[id].id = id; }
  if (doc.els.app) doc.els.app.hidden = true;
  doc.getElementById = (id) => doc.els[id];
  return doc;
}
const IDS = ["web", "app", "go", "play", "games", "early", "going", "saves", "saves-h", "saves-say", "version", "update", "shelf-games", "to-continue-sub"];

test("text from a save stays text", () => {
  const doc = fakeDoc([]), el = build(doc, ["p", { class: "x" }, "<img src=x onerror=alert(1)>"]);
  assert.equal(el.kids[0].text, true);
  assert.equal(el.textContent, "<img src=x onerror=alert(1)>");
});

test("on the website the page keeps its note and shows nothing of the app", () => {
  const doc = fakeDoc(IDS);
  show(doc, { app: false });
  assert.equal(doc.els.web.hidden, false);
  assert.equal(doc.els.app.hidden, true);
  assert.equal(doc.els.games.kids.length, 0);
});

test("in the app the page fills each part and says what it cannot do", () => {
  let doc = fakeDoc(IDS);
  show(doc, { app: true, version: "0.1.0", can: ["info"], saves: null, update: null, going: [] });
  assert.equal(doc.els.web.hidden, true);
  assert.equal(doc.els.app.hidden, false);
  assert.equal(doc.els.games.kids.length, GAMES.length);
  assert.equal(doc.els.early.kids.length, EARLY.length);
  assert.equal(doc.els["saves-say"].textContent, "No game in progress or saved yet. Start one from the library and it waits here.", "what to do, in short lines");
  assert.equal(doc.moved, undefined, "nothing to continue: Continue still leads, in one line (the launcher's order is fixed)");
  assert.equal(doc.els["to-continue-sub"].textContent, "Nothing in progress");
  assert.equal(doc.els["shelf-games"].kids.length, GAMES.length + EARLY.length, "the shelf place names every game whose menu holds it");
  assert.equal(doc.els.update.hidden, true);
  assert.equal(doc.els.version.textContent, "This is version " + VERSION + " of Overture of Empires.");
  assert.doesNotMatch(doc.els.version.textContent, /Desktop app|build|0\.1\.0/, "no developer numbers");

  doc = fakeDoc(IDS);
  show(doc, { app: true, version: "0.1.0", can: ["info", "saves.list", "update.status"], saves: [], update: "Version 2.0.0 is ready. Install it from Help, About.", going: [] });
  assert.match(doc.els["saves-say"].textContent, /No game in progress or saved yet/);
  assert.equal(doc.els.update.textContent, "Version 2.0.0 is ready. Install it from Help, About.");
  assert.equal(doc.els.update.hidden, false);
});

test("Continue leads when a game is in progress, with the saves under it", () => {
  const doc = fakeDoc(IDS), save = where({ id: "table/fable-12.json", name: "fable-12", when: 5 });
  show(doc, { app: true, version: "", can: ["info", "saves.list"], saves: [save], update: null, going: [{ key: "game", game: "Capo, the story game", line: "Poland, turn 12.", page: "../play/game.html" }] });
  assert.equal(doc.moved, undefined, "Continue stays first");
  assert.equal(doc.els.going.kids.length, 1);
  assert.equal(doc.els["to-continue-sub"].textContent, "Capo, the story game", "the Continue tile names the game to go back to");
  assert.equal(doc.els.going.hidden, false);
  assert.equal(doc.els.saves.kids.length, 1);
  assert.equal(doc.els["saves-h"].hidden, false, "a heading tells the saves from the games in progress");
  assert.equal(doc.els["saves-say"].hidden, true);
  const only = fakeDoc(IDS);
  show(only, { app: true, version: "", can: ["info", "saves.list"], saves: [save], update: null, going: [] });
  assert.equal(only.moved, undefined);
  assert.equal(only.els["saves-h"].hidden, true, "one list needs no heading of its own");
  assert.equal(only.els.going.hidden, true);
});

test("the page is not linked from the website, and its words follow the house rules", () => {
  const html = readFileSync(at("site/home.html"), "utf8");
  for (const f of ["site/index.html", "site/main.js", "site/footer.js"]) assert.doesNotMatch(readFileSync(at(f), "utf8"), /home\.html/, `${f} does not link it`);
  assert.match(html, /desktop app/);
  assert.match(html, /<a class="btn" href="\.\/">Go to the front page<\/a>/);
  assert.match(html, /Overture of Empires: Coda is coming later\./);
  assert.match(html, /<h1[ >]/);
  assert.match(html, /<a class="btn" href="\.\.\/play\/game\.html#import">Import a scenario<\/a>/, "Import opens Capo's import screen");
  assert.ok(html.indexOf('id="go"') < html.indexOf('id="play"'), "Continue comes first in the page");
  assert.match(readFileSync(at("desktop/main.js"), "utf8"), /const START = `\$\{ORIGIN\}\/site\/home\.html`/);
});
