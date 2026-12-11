// SPDX-License-Identifier: AGPL-3.0-or-later
// The free music and sounds pack (site/soundpack.js): read through a bridge, and never needed.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PACK_ID, makeBeds, makePack, parseIndex, takeOf } from "../site/soundpack.js";

const INDEX = JSON.stringify({ version: 1, cues: { dice: [{ file: "cue-dice-1.ogg" }, { file: "cue-dice-2.ogg", level: 0.5 }] }, beds: { menu: [{ file: "bed-menu.ogg", level: 0.35, loop: true }] } });
const fakeBridge = (packs) => ({ packs: { status: async () => ({ packs }), url: (id, f) => `overture://app/packs/${id}/${f}` } });
const fakeFetch = (files) => async (u) => { const f = u.split("/").pop(); return files[f] === undefined ? { ok: false } : { ok: true, text: async () => files[f], arrayBuffer: async () => new ArrayBuffer(8) }; };
const ctx = { currentTime: 0, decodeAudioData: async () => ({ duration: 1 }) };

test("parseIndex keeps good entries, drops odd ones, refuses a wrong version", () => {
  const ix = parseIndex(INDEX);
  assert.equal(ix.cues.dice.length, 2); assert.equal(ix.cues.dice[1].level, 0.5); assert.equal(ix.beds.menu[0].loop, true);
  assert.equal(parseIndex("{"), null);
  assert.equal(parseIndex(JSON.stringify({ version: 2, cues: {} })), null);
  const odd = parseIndex(JSON.stringify({ version: 1, cues: { dice: [{ file: "../x.ogg" }, { file: "a.mp3" }, null], "bad name": [{ file: "a.ogg" }] } }));
  assert.deepEqual(odd.cues, {});
});

test("the pack opens only where it is installed and whole", async () => {
  const ok = fakeFetch({ "index.txt": INDEX });
  assert.ok(await makePack(fakeBridge([{ id: PACK_ID, version: "1" }]), ok).open());
  assert.equal(await makePack(fakeBridge([]), ok).open(), null);                                   // not installed
  assert.equal(await makePack(fakeBridge([{ id: PACK_ID, version: "1", why: "damaged" }]), ok).open(), null); // refused
  assert.equal(await makePack({}, ok).open(), null);                                               // the website: no app
  assert.equal(await makePack(fakeBridge([{ id: PACK_ID, version: "1" }]), fakeFetch({ "index.txt": "nope" })).open(), null);
  assert.equal(await makePack(fakeBridge([{ id: PACK_ID, version: "1" }]), async () => { throw new Error("offline"); }).open(), null);
});

test("a sound that cannot be read is null, not an error", async () => {
  const p = makePack(fakeBridge([{ id: PACK_ID, version: "1" }]), fakeFetch({}));
  assert.equal(await p.sound(ctx, "cue-dice-1.ogg"), null);
});

test("takeOf picks only among decoded takes, and none before they are ready", () => {
  const ix = parseIndex(INDEX), got = new Map();
  assert.equal(takeOf(ix, got, "dice"), null);
  assert.equal(takeOf(ix, got, "march"), null);
  got.set("cue-dice-2.ogg", { duration: 1 });
  assert.equal(takeOf(ix, got, "dice").level, 0.5);
  assert.equal(takeOf(null, got, "dice"), null);
});

test("a bed starts once sound is awake and stops when asked", async () => {
  const made = [];
  const a = { currentTime: 0, destination: {}, decodeAudioData: ctx.decodeAudioData,
    createGain: () => ({ gain: { value: 1, setTargetAtTime() {} }, connect(n) { return n; } }),
    createBufferSource: () => { const s = { connect(n) { return n; }, start() { made.push(s); }, stop() { s.stopped = true; } }; return s; } };
  let awake = null;
  const beds = makeBeds(makePack(fakeBridge([{ id: PACK_ID, version: "1" }]), fakeFetch({ "index.txt": INDEX, "bed-menu.ogg": "x" })), { audio: () => awake, settings: { volume: 60 }, every: 5, rand: () => 0 });
  beds.start("menu");
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(made.length, 0, "silent until a press has woken the sound");
  awake = a;
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(made.length, 1); assert.equal(made[0].loop, true); assert.equal(beds.now(), "menu");
  beds.stop();
  assert.equal(beds.now(), null);
});

test("the shipped pack: every file in its index exists, and every file is listed", () => {
  const dir = new URL("../packs/audio-free/", import.meta.url), ix = parseIndex(readFileSync(new URL("index.txt", dir), "utf8"));
  assert.ok(ix);
  const listed = new Set([...Object.values(ix.cues), ...Object.values(ix.beds)].flat().map((e) => e.file));
  const have = new Set(readdirSync(dir).filter((f) => f.endsWith(".ogg")));
  assert.deepEqual([...listed].sort(), [...have].sort());
  for (const cue of ["dice", "rethrow", "gather", "steal", "march", "capture", "build", "attacked", "raid"]) assert.ok(ix.cues[cue], cue);
  assert.ok(ix.beds.menu && ix.beds.banners);
});
