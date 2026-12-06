// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules for frames (desktop/frames.js): the launcher's stage only, of the app's pages only, and answers to the frame that asked.
// Run with: node --test "desktop/test/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { FRAME_ANCESTORS, asker, frameAllowed, goTo, pageHeaders, stageOn, stageScript } from "../frames.js";

const ORIGIN = "overture://app", START = `${ORIGIN}/site/home.html`;
const fromApp = (u) => typeof u === "string" && u.startsWith(ORIGIN + "/");
const top = (url) => ({ url, parent: null });

test("a frame loads only an app page, as a direct child of the launcher, and never the launcher", () => {
  const home = top(START);
  assert.equal(frameAllowed(`${ORIGIN}/play/inch.html`, home, START, fromApp), true);
  assert.equal(frameAllowed(`${ORIGIN}/play/banners.html#continue`, top(`${START}#library`), START, fromApp), true);
  assert.equal(frameAllowed(START, home, START, fromApp), false, "the launcher inside itself");
  assert.equal(frameAllowed(`${START}#home`, home, START, fromApp), false);
  for (const url of ["overture://outside/", "https://example.com/", "data:text/html,x", "about:blank", "file:///c:/x.html"]) assert.equal(frameAllowed(url, home, START, fromApp), false, url);
  assert.equal(frameAllowed(`${ORIGIN}/site/about.html`, top(`${ORIGIN}/play/inch.html`), START, fromApp), false, "a frame in a game page");
  assert.equal(frameAllowed(`${ORIGIN}/play/inch.html`, { url: START, parent: home }, START, fromApp), false, "a frame in a frame");
  assert.equal(frameAllowed(`${ORIGIN}/play/inch.html`, top("overture://outside/site/home.html"), START, fromApp), false, "another origin's launcher");
  assert.equal(frameAllowed(`${ORIGIN}/play/inch.html`, null, START, fromApp), false, "no parent");
});

test("every page says it may be framed by the app alone; other files do not", () => {
  assert.equal(FRAME_ANCESTORS, "frame-ancestors 'self'");
  assert.equal(pageHeaders("text/html; charset=utf-8")["Content-Security-Policy"], FRAME_ANCESTORS);
  for (const t of ["text/javascript; charset=utf-8", "text/css; charset=utf-8", "image/png", "application/json"]) assert.equal(pageHeaders(t)["Content-Security-Policy"], undefined, t);
  assert.equal(pageHeaders("image/png")["X-Content-Type-Options"], "nosniff");
});

/** A window's web contents and one of its frames, as Electron hands them to an IPC handler. */
function scene({ pid = 7, rid = 3 } = {}) {
  const wc = new EventEmitter(), sent = [];
  wc.isDestroyed = () => wc.dead === true;
  const frame = { processId: pid, routingId: rid, detached: false, dead: false, isDestroyed() { return this.dead; }, send: (...a) => sent.push(a) };
  return { e: { sender: wc, senderFrame: frame }, wc, frame, sent };
}

test("answers go to the frame that asked, not the window's top page", () => {
  const { e, wc, sent } = scene();
  wc.send = () => assert.fail("sent to the top page");
  let dropped = 0;
  const to = asker(e, () => dropped++);
  to.send("bridge:ai.part", "a1", "Hello");
  to.send("bridge:ai.part", "a1", "Hello there");
  assert.deepEqual(sent, [["bridge:ai.part", "a1", "Hello"], ["bridge:ai.part", "a1", "Hello there"]]);
  to.done();
  assert.equal(dropped, 0);
  assert.equal(wc.listenerCount("did-frame-navigate") + wc.listenerCount("did-navigate") + wc.listenerCount("destroyed"), 0, "done takes its watchers away");
});

test("an ask is dropped once when its frame navigates, goes, or the launcher navigates; another frame's navigation does not", () => {
  const cases = [
    ["its frame navigates", ({ wc }) => wc.emit("did-frame-navigate", {}, "overture://app/play/x.html", 200, "OK", false, 7, 3)],
    ["the launcher navigates", ({ wc }) => wc.emit("did-navigate", {}, "overture://app/site/index.html")],
    ["the window goes", ({ wc }) => wc.emit("destroyed")],
    ["the frame was removed", ({ frame }, to) => { frame.dead = true; to.send("bridge:ai.part", "a1", "x"); }],
    ["the frame was detached", ({ frame }, to) => { frame.detached = true; to.send("bridge:ai.part", "a1", "x"); }],
  ];
  for (const [name, act] of cases) {
    const s = scene();
    let dropped = 0;
    const to = asker(s.e, () => dropped++);
    s.wc.emit("did-frame-navigate", {}, "overture://app/site/home.html", 200, "OK", true, 7, 1); // the top page, not this frame
    assert.equal(dropped, 0, `${name}: another frame`);
    act(s, to);
    act(s, to);
    s.wc.emit("destroyed");
    assert.equal(dropped, 1, name);
    to.send("bridge:ai.part", "a1", "late");
    assert.equal(s.sent.length, 0, `${name}: nothing reaches a frame that has gone`);
  }
});

test("a call with no frame to answer is dropped at once", () => {
  let dropped = 0;
  const to = asker({ sender: new EventEmitter(), senderFrame: null }, () => dropped++);
  to.send("bridge:ai.part", "a1", "x");
  to.done();
  assert.equal(dropped, 1);
});

test("the game on the launcher's stage: an app page in a frame of the top-level launcher, else none", () => {
  const top = (url, frames = []) => ({ url, frames });
  assert.equal(stageOn(top(`${START}#play=inch`, [{ url: `${ORIGIN}/play/inch.html#continue` }]), START, fromApp), `${ORIGIN}/play/inch.html#continue`);
  assert.equal(stageOn(top(START), START, fromApp), null, "no frame");
  assert.equal(stageOn(top(START, [{ url: "about:blank" }]), START, fromApp), null, "a frame not yet loaded");
  assert.equal(stageOn(top(`${ORIGIN}/play/inch.html`, [{ url: `${ORIGIN}/play/x.html` }]), START, fromApp), null, "not the launcher");
  assert.equal(stageOn(null, START, fromApp), null);
});

test("the shell's trips never load over the launcher's game: a place opens in it, a game goes to the stage, any other page asks", () => {
  const inch = `${ORIGIN}/play/inch.html#t=abcdefghijklmnop`, on = `${ORIGIN}/play/banners.html`;
  assert.equal(goTo(`${START}#play=banners`, `${START}#feedback`, START, on), "hash");
  assert.equal(goTo(START, START, START, null), "hash");
  assert.equal(goTo(`${START}#library`, inch, START, on), "stage", "the stage asks first when another game is on");
  assert.equal(goTo(START, `${ORIGIN}/play/game.html`, START, null), "stage");
  assert.equal(goTo(START, `${ORIGIN}/site/index.html`, START, on), "ask");
  assert.equal(goTo(START, `${ORIGIN}/site/index.html`, START, null), "load", "no game on: as before");
  assert.equal(goTo(`${ORIGIN}/play/inch.html`, `${START}#testers`, START, null), "load", "not on the launcher: as before");
  assert.equal(goTo(`${ORIGIN}/play/inch.html`, inch, START, null), "load");
  assert.equal(goTo(START, `${ORIGIN}/play/../site/x.html`, START, on), "ask", "a path is read after it is resolved");
});

test("the launcher's scripts: the address goes in quoted, and only two kinds are made", () => {
  const evil = `${ORIGIN}/play/inch.html#"); alert(1); ("`;
  const s = stageScript("stage", evil);
  assert.ok(s.includes(JSON.stringify(evil)));
  assert.doesNotThrow(() => new Function(s));
  const h = stageScript("hash", `${START}#feedback`);
  assert.match(h, /location\.hash = h/);
  assert.match(h, /"#feedback"/);
  assert.match(h, /dataset\.now === "stage"/, "the menus are shown only when the game is in front");
  assert.match(stageScript("hash", START), /dataset\.now !== "menus"/, "Home with the menus open leaves the game where it is");
  assert.doesNotThrow(() => new Function(h));
  assert.throws(() => stageScript("load", START));
});
