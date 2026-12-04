// SPDX-License-Identifier: AGPL-3.0-or-later
// The bridge (site/bridge.js): the desktop path hands each save to the shell with its kind and name;
// the web path downloads the same file, with the same name and JSON, as the pages did before.
import test from "node:test";
import assert from "node:assert/strict";
import { SAVE_NAMES, makeBridge, saveTo, webBridge } from "../site/bridge.js";
import { VERSION } from "../site/config.js";

/** A fake page: elements remember what was done to them, blobs are kept by address. */
function fakeWeb() {
  const blobs = new Map(), clicks = [], revoked = [], timers = [];
  let n = 0;
  const env = {
    document: { createElement: (tag) => { const e = { tag, click() { clicks.push(this); }, addEventListener(type, f) { this[`on${type}`] = f; } }; return e; } },
    URL: { createObjectURL: (b) => { const u = `blob:${++n}`; blobs.set(u, b); return u; }, revokeObjectURL: (u) => revoked.push(u) },
    Blob,
    setTimeout: (f, ms) => timers.push({ f, ms }),
  };
  return { env, blobs, clicks, revoked, timers };
}

/** A fake shell bridge, as the desktop preload gives it. */
function fakeShell(can = ["info", "saves.write", "saves.list", "saves.read", "saves.remove"]) {
  const calls = [];
  const bridge = {
    info: async () => ({ kind: "desktop", version: "9.9.9", can }),
    saves: {
      write: async (kind, name, data) => { calls.push(["write", kind, name, data]); return { id: `${kind}/${name}.json` }; },
      list: async (kind) => { calls.push(["list", kind]); return []; },
      read: async (id) => { calls.push(["read", id]); return { ok: 1 }; },
      remove: async (id) => { calls.push(["remove", id]); return { ok: true }; },
    },
  };
  return { host: { bridge }, calls };
}

// each call site as the page makes it: kind, name, data, and the file the page downloaded before (golden)
const state = { player: "peru", turn: 7, date: "2027-03-01", log: [{ summary: "Lima holds." }] };
const scenario = { title: "The Andean War of 2027!", blurb: "", date: "2027-03-01" };
const record = { id: "k3f9", games: [1, 2], length: 5, who: ["a", "b"] };
const campaignText = '{"games":[1,2],"id":"k3f9","length":5}';
const tableText = '{"end":"ab12","format":1,"game":"banners","moves":[[0,1]],"seed":42}';
const entry = { id: "capo-scenario-andean-war-x1y2", type: "scenario", title: "Andean War" };
const shelfText = JSON.stringify(entry, null, 1);
const SITES = [
  { where: "game.js Save to a file", kind: "story", name: SAVE_NAMES.story(state), data: state, file: "capo-peru-turn-7.json", text: JSON.stringify(state) },
  { where: "keep.js Save to a file", kind: "story", name: SAVE_NAMES.story(state), data: state, file: "capo-peru-turn-7.json", text: JSON.stringify(state) },
  { where: "game.js Save as a scenario", kind: "scenario", name: SAVE_NAMES.scenario(scenario), data: scenario, file: "capo-scenario-the-andean-war-of-2027.json", text: JSON.stringify(scenario) },
  { where: "legacy.js campaign", kind: "campaign", name: SAVE_NAMES.campaign(record), data: campaignText, file: "banners-campaign-k3f9-2-of-5.json", text: campaignText },
  { where: "ledger.js Export", kind: "ledger", name: SAVE_NAMES.ledger(), data: [{ seed: 1 }], file: "inch-ledger.json", text: '[{"seed":1}]' },
  { where: "table.js Save", kind: "table", name: SAVE_NAMES.table("banners", 12), data: tableText, file: "banners-12.json", text: tableText },
];

test("community.js shelf file is always a download, even beside the app's bridge: it is for uploading", async () => {
  const w = fakeWeb();
  w.env.bridge = fakeShell().host.bridge; // the desktop app's bridge is there, and the shelf file ignores it
  await webBridge(w.env).saves.write("shelf", SAVE_NAMES.shelf(entry), shelfText);
  assert.equal(w.clicks.length, 1);
  assert.equal(w.clicks[0].download, "capo-scenario-andean-war-x1y2.json");
  assert.equal(await w.blobs.get(w.clicks[0].href).text(), shelfText);
});

test("scenario names keep today's fallback for a title with no letters", () => {
  assert.equal(SAVE_NAMES.scenario({ title: "!!!" }), "capo-scenario-untitled");
});

for (const s of SITES) {
  test(`web: ${s.where} downloads ${s.file} with the same JSON`, async () => {
    const w = fakeWeb(), b = makeBridge(w.env);
    const said = [];
    const r = await saveTo(s.kind, s.name, s.data, (t) => said.push(t), b);
    assert.equal(w.clicks.length, 1);
    const a = w.clicks[0];
    assert.equal(a.tag, "a");
    assert.equal(a.download, s.file);
    const blob = w.blobs.get(a.href);
    assert.equal(blob.type, "application/json");
    assert.equal(await blob.text(), s.text);
    assert.deepEqual(r, { id: s.file });
    assert.deepEqual(said, [], "a download says nothing more than before");
    // the address is let go after two seconds, as before
    assert.equal(w.timers.length, 1); assert.equal(w.timers[0].ms, 2000);
    w.timers[0].f();
    assert.deepEqual(w.revoked, [a.href]);
  });

  test(`desktop: ${s.where} goes to the shell as ${s.kind}`, async () => {
    const d = fakeShell(), b = makeBridge(d.host), said = [];
    const r = await saveTo(s.kind, s.name, s.data, (t) => said.push(t), b);
    assert.equal(d.calls.length, 1);
    const [call, kind, name, data] = d.calls[0];
    assert.equal(call, "write"); assert.equal(kind, s.kind); assert.equal(name, s.file.replace(/\.json$/, ""));
    assert.match(name, /^[A-Za-z0-9-]+$/);
    // the shell takes plain JSON values, so text already written is given parsed
    assert.deepEqual(data, typeof s.data === "string" ? JSON.parse(s.data) : s.data);
    assert.deepEqual(r, { id: `${s.kind}/${name}.json` });
    assert.deepEqual(said, ["Saved in the app."]);
  });
}

test("desktop: a refused save is said, not thrown", async () => {
  const d = fakeShell();
  d.host.bridge.saves.write = async () => { throw new Error("refused: save larger than 2 MB"); };
  const said = [];
  assert.equal(await saveTo("story", "x", {}, (t) => said.push(t), makeBridge(d.host)), null);
  assert.deepEqual(said, ["Not saved: the app refused it."]);
});

test("desktop: info and the other saves calls pass through", async () => {
  const d = fakeShell(), b = makeBridge(d.host);
  assert.equal((await b.info()).kind, "desktop");
  await b.saves.list("ledger"); await b.saves.read("ledger/inch-ledger.json"); await b.saves.remove("ledger/inch-ledger.json");
  assert.deepEqual(d.calls, [["list", "ledger"], ["read", "ledger/inch-ledger.json"], ["remove", "ledger/inch-ledger.json"]]);
});

test("desktop: update passes through; without the shell's update there is none, and the web has none", async () => {
  const d = fakeShell(["info", "saves.write", "update.status", "update.apply"]), calls = [];
  d.host.bridge.update = { status: async () => { calls.push("status"); return { why: "This is the newest version." }; }, apply: async () => { calls.push("apply"); return { ok: false, why: "No update is ready." }; } };
  const b = makeBridge(d.host);
  assert.deepEqual(await b.update.status(), { why: "This is the newest version." });
  assert.deepEqual(await b.update.apply(), { ok: false, why: "No update is ready." });
  assert.deepEqual(calls, ["status", "apply"]);
  assert.equal(makeBridge(fakeShell().host).update, undefined);
  const w = webBridge(fakeWeb().env);
  assert.equal(w.update, undefined);
  assert.equal((await w.info()).can.some((c) => c.startsWith("update")), false);
});

test("desktop: packs pass through, with get's progress; the web has none", async () => {
  const d = fakeShell(["info", "packs.status", "packs.get", "packs.remove"]), calls = [];
  d.host.bridge.packs = {
    status: async () => { calls.push("status"); return { off: false, why: "", packs: [] }; },
    get: async (id, o) => { calls.push(["get", id]); o.onProgress({ id, step: "done", bytes: 1, total: 1 }); return { ok: true, why: "" }; },
    remove: async (id) => { calls.push(["remove", id]); return { ok: true, why: "" }; },
    url: (id, f) => `overture://app/packs/${id}/${f}`,
  };
  const b = makeBridge(d.host), heard = [];
  assert.deepEqual(await b.packs.status(), { off: false, why: "", packs: [] });
  assert.deepEqual(await b.packs.get("art", { onProgress: (p) => heard.push(p.step) }), { ok: true, why: "" });
  assert.deepEqual(await b.packs.remove("art"), { ok: true, why: "" });
  assert.equal(b.packs.url("art", "img/a.png"), "overture://app/packs/art/img/a.png");
  assert.deepEqual(calls, ["status", ["get", "art"], ["remove", "art"]]);
  assert.deepEqual(heard, ["done"]);
  assert.equal(makeBridge(fakeShell().host).packs, undefined);
  assert.equal(webBridge(fakeWeb().env).packs, undefined);
});

test("desktop: prefs pass through; the web has none and its can does not name them", async () => {
  const d = fakeShell(["info", "prefs.get", "prefs.set"]), calls = [];
  d.host.bridge.prefs = {
    get: async (name) => { calls.push(["get", name]); return null; },
    set: async (name, data) => { calls.push(["set", name, data]); return { ok: true, data }; },
  };
  const b = makeBridge(d.host);
  assert.equal(await b.prefs.get("look"), null);
  assert.deepEqual(await b.prefs.set("look", { format: "overture-look" }), { ok: true, data: { format: "overture-look" } });
  assert.deepEqual(calls, [["get", "look"], ["set", "look", { format: "overture-look" }]]);
  assert.ok(Object.isFrozen(b.prefs));
  assert.equal(makeBridge(fakeShell().host).prefs, undefined);
  const w = webBridge(fakeWeb().env);
  assert.equal(w.prefs, undefined);
  assert.equal((await w.info()).can.some((c) => c.startsWith("prefs")), false);
});

test("web: info says what the browser does, and no list or remove", async () => {
  const b = webBridge(fakeWeb().env);
  assert.deepEqual(await b.info(), { kind: "web", version: VERSION, can: ["info", "saves.write", "saves.read"] });
  assert.equal(b.saves.list, undefined);
  assert.equal(b.saves.remove, undefined);
});

test("web: read opens a file picker and parses the file; nothing chosen is null", async () => {
  const w = fakeWeb(), b = webBridge(w.env);
  const p = b.saves.read();
  const input = w.clicks[0];
  assert.equal(input.tag, "input"); assert.equal(input.type, "file"); assert.equal(input.accept, ".json,application/json");
  input.files = [{ text: async () => '{"turn":3}' }];
  await input.onchange();
  assert.deepEqual(await p, { turn: 3 });
  const q = b.saves.read();
  w.clicks[1].oncancel();
  assert.equal(await q, null);
  const bad = b.saves.read();
  w.clicks[2].files = [{ text: async () => "not json" }];
  await w.clicks[2].onchange();
  await assert.rejects(bad);
});

test("no shell: the module's own bridge is the web one", async () => {
  const { bridge } = await import("../site/bridge.js");
  assert.equal((await bridge.info()).kind, "web");
});
