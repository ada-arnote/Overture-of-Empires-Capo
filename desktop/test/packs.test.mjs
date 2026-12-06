// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests for desktop/packs.js: asset packs through the depot, from a fake channel on disk, with throwaway keys.
// Run with: node --test "desktop/test/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { CHUNK } from "../depot/verify.js";
import { readCurrent } from "../depot/stage.js";
import { bytes, keyPair, tempDir } from "../depot/test/fixtures.mjs";
import { checkPackManifest, choosePack, createPacks, isPackId, PACK_FILE_MAX, PACK_FILES_MAX, PACK_LIST, PACK_TYPES, PACKS_URL, packChannel, packsDir } from "../packs.js";
import { signAssetPack, signPack } from "../tools/build.mjs";

const URL0 = "https://packs.test/";
const SHELL = "0.1.0";

const art = () => ({
  "img/a.png": Buffer.from("\x89PNG\r\n\x1a\nnot really a picture"),
  "models/big.bin": Buffer.concat([bytes(CHUNK, 5), bytes(CHUNK, 6), bytes(77, 7)]), // three chunks, each different
  "sounds/hit.ogg": Buffer.from("OggS sound"),
  "LICENCE.txt": Buffer.from("CC0-1.0\n"),
});

async function put(dir, files) {
  for (const [rel, b] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, ...rel.split("/"))), { recursive: true });
    await writeFile(path.join(dir, ...rel.split("/")), b);
  }
}

/** A depot, a throwaway key, and a channel folder per pack id served by a fake fetch. */
async function setup(t) {
  const dir = await tempDir(t);
  const key = await keyPair(dir, "owner");
  const depot = path.join(dir, "depot"), served = path.join(dir, "served");
  const asked = [];
  const fetch = async (url) => {
    asked.push(url);
    assert.ok(url.startsWith(URL0), url);
    try { return new Response(await readFile(path.join(served, ...url.slice(URL0.length).split("/")))); } catch { return new Response("no", { status: 404 }); }
  };
  /** Sign files as pack id at version, and put it on the channel. sign: signPack options to change (a wrong channel). */
  const publish = async (id, version, files = art(), o = {}) => {
    const src = path.join(dir, `src-${id}-${version}-${Math.random().toString(36).slice(2)}`);
    await put(src, files);
    const out = path.join(dir, `out-${path.basename(src)}`);
    const r = o.raw ? await signPack(src, out, { version, minShell: SHELL, key, channel: o.channel ?? packChannel(id), ...o.raw })
      : await signAssetPack(src, out, { id, version, minShell: SHELL, key });
    const to = path.join(served, id);
    await put(to, Object.fromEntries(await Promise.all((await readdir(r.channel, { recursive: true, withFileTypes: true })).filter((d) => d.isFile())
      .map(async (d) => [path.relative(r.channel, path.join(d.parentPath ?? d.path, d.name)).split(path.sep).join("/"), await readFile(path.join(d.parentPath ?? d.path, d.name))]))));
    return { channel: to, manifest: JSON.parse(await readFile(path.join(to, "manifest.json"))) };
  };
  const make = (o = {}) => createPacks({ depot, url: URL0, keys: [key.pub], shell: SHELL, fetch, list: [], ...o }); // nothing offered unless a test lists it
  return { dir, depot, key, served, asked, fetch, publish, make };
}

test("off by default: no address in the source, and no key without one", async (t) => {
  assert.equal(PACKS_URL, "", "no pack address is committed");
  const s = await setup(t);
  const a = s.make({ url: "" });
  assert.match((await a.status()).why, /No pack address/);
  assert.match((await a.get("art")).why, /No pack address/);
  assert.match((await s.make({ keys: [] }).get("art")).why, /No signing key/);
  assert.match((await s.make({ url: "http://packs.test/" }).get("art")).why, /not https/);
  assert.equal(s.asked.length, 0, "nothing is fetched while off");
});

test("pack ids and the pack rules: allowed kinds, caps, no code", () => {
  for (const id of ["art", "a", "map-tiles-2", "x".repeat(24)]) assert.ok(isPackId(id), id);
  for (const id of ["", "Art", "-a", "a/b", "..", "x".repeat(25), "a.b", 3, null]) assert.ok(!isPackId(id), String(id));
  assert.equal(packChannel("art"), "pack-art");
  for (const ext of [".js", ".mjs", ".html", ".css", ".svg", ".json", ".wasm"]) assert.equal(PACK_TYPES[ext], undefined, ext);
  const f = (p, size = 1) => ({ path: p, size });
  assert.ok(checkPackManifest({ files: [f("a.png"), f("b.OGG"), f("c/d.glb")] }).ok);
  assert.match(checkPackManifest({ files: [] }).why, /no files/);
  assert.match(checkPackManifest({ files: [f("a.png"), f("x.js")] }).why, /x\.js is not a kind/);
  assert.match(checkPackManifest({ files: [f("p.html")] }).why, /not a kind/);
  assert.match(checkPackManifest({ files: [f("i.svg")] }).why, /not a kind/);
  assert.match(checkPackManifest({ files: [f("a.bin", PACK_FILE_MAX + 1)] }).why, /larger than 64 MB/);
  assert.match(checkPackManifest({ files: Array.from({ length: 9 }, (_, i) => f(`${i}.bin`, PACK_FILE_MAX)) }).why, /pack is larger than 512 MB/);
  assert.match(checkPackManifest({ files: Array.from({ length: PACK_FILES_MAX + 1 }, (_, i) => f(`${i}.png`)) }).why, /more than 4096/);
});

test("the build tool refuses to sign a folder with code in it", async (t) => {
  const s = await setup(t);
  const src = path.join(s.dir, "bad");
  await put(src, { "a.png": Buffer.from("x"), "evil.js": Buffer.from("alert(1)") });
  await assert.rejects(signAssetPack(src, path.join(s.dir, "out-bad"), { id: "bad", key: s.key }), /evil\.js is not a kind/);
  await assert.rejects(signAssetPack(src, path.join(s.dir, "out-bad2"), { id: "Bad", key: s.key }), /not a pack id/);
});

test("a pack downloads with progress, installs under packs/<id>/<version>/, and is served checked", async (t) => {
  const s = await setup(t);
  await s.publish("art", "1.0.0");
  const packs = s.make(), seen = [];
  const r = await packs.get("art", (p) => seen.push(p));
  assert.ok(r.ok, r.why);
  assert.equal(r.version, "1.0.0");
  const total = Object.values(art()).reduce((n, b) => n + b.length, 0);
  assert.deepEqual([...new Set(seen.map((p) => p.step))], ["head", "download", "check", "done"]);
  assert.ok(seen.every((p) => p.id === "art"));
  assert.deepEqual(seen.at(-1), { id: "art", step: "done", bytes: total, total });
  const root = path.join(packsDir(s.depot), "art");
  assert.ok(existsSync(path.join(root, "1.0.0", "img", "a.png")));
  assert.equal((await readCurrent(root)).version, "1.0.0");
  assert.ok(!existsSync(path.join(s.depot, "versions")), "never among the game's versions");
  assert.ok(!existsSync(path.join(s.depot, "current")), "the game's pointer is not touched");
  const f = await packs.read("/packs/art/img/a.png");
  assert.deepEqual(f.bytes, art()["img/a.png"]);
  assert.equal(f.type, "image/png");
  assert.equal((await packs.read("/packs/art/models/big.bin")).bytes.length, CHUNK * 2 + 77);
  assert.equal((await packs.read("/packs/art/sounds/hit.ogg")).type, "audio/ogg");
  assert.deepEqual(await packs.status(), { off: false, why: "", packs: [{ id: "art", version: "1.0.0", size: total, files: 4, why: "" }], offered: [] });
  // the same version again installs nothing
  const again = await packs.get("art");
  assert.ok(again.ok);
  assert.match(again.why, /already current/);
});

test("only an installed pack's listed files are served, nothing else under /packs/", async (t) => {
  const s = await setup(t);
  await s.publish("art", "1.0.0");
  const packs = s.make();
  assert.ok((await packs.get("art")).ok);
  const root = path.join(packsDir(s.depot), "art");
  await writeFile(path.join(root, "1.0.0", "img", "extra.png"), "not listed");
  await writeFile(path.join(root, "1.0.0", "img", "x.js"), "alert(1)");
  for (const p of ["/packs/art/img/extra.png", "/packs/art/img/x.js", "/packs/art/.depot/head.json", "/packs/art/current", "/packs/art/1.0.0/img/a.png",
    "/packs/art/../current", "/packs/art/img/../img/a.png", "/packs/art//img/a.png", "/packs/art/img\\a.png", "/packs/other/img/a.png", "/packs/Art/img/a.png",
    "/packs/", "/packs/art", "/site/home.html", "/packs/art/IMG/A.PNG"])
    assert.equal(await packs.read(p), null, p);
});

test("a file changed on disk after install is not served", async (t) => {
  const s = await setup(t);
  await s.publish("art", "1.0.0");
  const packs = s.make();
  assert.ok((await packs.get("art")).ok);
  const f = path.join(packsDir(s.depot), "art", "1.0.0", "img", "a.png"), b = await readFile(f);
  b[3] ^= 1; // same size, other bytes
  await writeFile(f, b);
  assert.equal(await packs.read("/packs/art/img/a.png"), null);
  assert.ok(await packs.read("/packs/art/sounds/hit.ogg"), "the other files still are");
});

test("a pack with one damaged chunk is refused in words, and nothing is installed", async (t) => {
  const s = await setup(t);
  const { channel, manifest } = await s.publish("art", "1.0.0");
  const big = manifest.files.find((e) => e.path === "models/big.bin");
  const c = path.join(channel, "chunks", big.chunks[1]), b = await readFile(c);
  b[100] ^= 0xff;
  await writeFile(c, b);
  const packs = s.make(), seen = [];
  const r = await packs.get("art", (p) => seen.push(p.step));
  assert.equal(r.ok, false);
  assert.equal(r.why, "Pack art was not installed: chunk 1 of models/big.bin is damaged (SHA-256 differs).");
  assert.equal(seen.at(-1), "refused");
  assert.equal(await readCurrent(path.join(packsDir(s.depot), "art")), null);
  assert.equal(await packs.read("/packs/art/img/a.png"), null);
  assert.deepEqual((await packs.status()).packs, [{ id: "art", version: null, size: 0, files: 0, why: r.why }]);
});

test("refusals: wrong key, another pack's channel, the update channel, a next key, code in the manifest", async (t) => {
  const s = await setup(t);
  const other = await keyPair(s.dir, "stranger");
  await s.publish("a", "1.0.0", art(), { raw: { key: other } });
  await s.publish("b", "1.0.0", art(), { channel: "pack-c", raw: {} });
  await s.publish("c", "1.0.0", art(), { channel: "stable", raw: {} });
  await s.publish("d", "1.0.0", { "x.js": Buffer.from("alert(1)") }, { raw: {} });
  const packs = s.make();
  assert.match((await packs.get("a")).why, /signature does not match any trusted key/);
  assert.match((await packs.get("b")).why, /head is for channel pack-c, not pack-b/);
  assert.match((await packs.get("c")).why, /head is for channel stable, not pack-c/);
  assert.match((await packs.get("d")).why, /x\.js is not a kind a pack may hold/);
  assert.match((await packs.get("nope")).why, /the server answered 404 for head.json/);
  assert.match((await packs.get("../x")).why, /not a pack id/);
  for (const id of ["a", "b", "c", "d"]) assert.equal(await readCurrent(path.join(packsDir(s.depot), id)), null, id);
  assert.deepEqual((await packs.status()).packs.map((p) => p.id), ["a", "b", "c", "d", "nope"]);
});

test("a pack head naming a next key is refused", async (t) => {
  const s = await setup(t);
  const next = await keyPair(s.dir, "next");
  // signPack has no nextKey option: sign one by hand
  const { makeHead, signHead, buildManifest } = await import("../depot/tools/sign.mjs");
  const src = path.join(s.dir, "src-next");
  await put(src, art());
  const manifestBytes = await buildManifest(src, "2.0.0");
  const headBytes = makeHead(manifestBytes, { channel: "pack-art", minShell: SHELL, nextKey: next.pub });
  await put(path.join(s.served, "art"), { "head.json": headBytes, "head.json.sig": signHead(headBytes, s.key.pem), "manifest.json": manifestBytes });
  const r = await s.make().get("art");
  assert.match(r.why, /may not name a next key/);
  assert.ok(!existsSync(path.join(s.depot, "keys.json")) && !existsSync(path.join(packsDir(s.depot), "art", "keys.json")));
});

test("a newer version replaces the old; an older one is refused; remove takes the pack away", async (t) => {
  const s = await setup(t);
  await s.publish("art", "1.0.0");
  const packs = s.make();
  assert.ok((await packs.get("art")).ok);
  const two = { ...art(), "img/a.png": Buffer.from("second picture") };
  await s.publish("art", "2.0.0", two);
  assert.ok((await packs.get("art")).ok);
  assert.deepEqual((await packs.read("/packs/art/img/a.png")).bytes, two["img/a.png"]);
  await s.publish("art", "1.5.0");
  assert.match((await packs.get("art")).why, /version would go down from 2\.0\.0 to 1\.5\.0/);
  assert.deepEqual((await packs.read("/packs/art/img/a.png")).bytes, two["img/a.png"], "nothing changed");
  const r = await packs.remove("art");
  assert.deepEqual(r, { ok: true, why: "Pack art is removed." });
  assert.equal(await packs.read("/packs/art/img/a.png"), null);
  assert.ok(!existsSync(path.join(packsDir(s.depot), "art")));
  assert.deepEqual((await readdir(packsDir(s.depot))), [], "nothing left behind");
  assert.deepEqual((await packs.status()).packs, []);
  assert.deepEqual(await packs.remove("art"), { ok: false, why: "Pack art is not installed." });
  assert.equal((await packs.remove("../depot")).ok, false);
});

test("one change to a pack at a time", async (t) => {
  const s = await setup(t);
  await s.publish("art", "1.0.0");
  const packs = s.make();
  const first = packs.get("art");
  assert.match((await packs.get("art")).why, /already being changed/);
  assert.match((await packs.remove("art")).why, /being changed/);
  assert.ok((await first).ok);
});

test("choosePack refuses an install whose head is not signed by a trusted key", async (t) => {
  const s = await setup(t);
  await s.publish("art", "1.0.0");
  assert.ok((await s.make().get("art")).ok);
  const stranger = await keyPair(s.dir, "x");
  const c = await choosePack(s.depot, "art", [stranger.pub], SHELL);
  assert.equal(c.ok, false);
  assert.match(c.why, /signature does not match/);
  const p = s.make({ keys: [stranger.pub] });
  assert.equal(await p.read("/packs/art/img/a.png"), null);
  assert.match((await p.status()).packs[0].why, /Pack art is not used: version 1\.0\.0 is refused/);
});

test("what the channel offers: each listed pack's version and size from its signed head, kept a while, none when off", async (t) => {
  const s = await setup(t);
  assert.deepEqual(PACK_LIST.map((k) => k.id), ["relief-high"], "the packs offered in the source: Capo's large relief");
  const { manifest } = await s.publish("art", "1.2.0");
  const stranger = await keyPair(s.dir, "x");
  await s.publish("odd", "1.0.0");
  let clock = Date.now();
  const list = [{ id: "art", name: "Test art" }, { id: "odd", name: "Odd one" }, { id: "gone", name: "Not on the channel" }, { id: "../x", name: "bad id" }, { id: "nameless", name: " " }];
  const packs = s.make({ list, now: () => clock });
  const st = await packs.status();
  assert.deepEqual(st.packs, [], "nothing installed");
  assert.deepEqual(st.offered.map((o) => o.id), ["art", "odd", "gone"], "only good ids with a name");
  assert.deepEqual(st.offered[0], { id: "art", name: "Test art", version: "1.2.0", size: manifest.files.reduce((n, e) => n + e.size, 0), files: 4, why: "" });
  assert.equal(st.offered[2].version, null);
  assert.match(st.offered[2].why, /^The channel could not be read for gone: /);
  const asked = s.asked.length;
  await packs.status();
  assert.equal(s.asked.filter((u) => u.includes("/art/")).length, s.asked.slice(0, asked).filter((u) => u.includes("/art/")).length, "a good offer is kept, not asked again at once");
  clock += 11 * 60 * 1000;
  await packs.status();
  assert.ok(s.asked.filter((u) => u.endsWith("/art/head.json")).length >= 2, "asked again after ten minutes");
  const other = s.make({ list, keys: [stranger.pub] });
  assert.match((await other.status()).offered[0].why, /^The channel's offer of art is refused: signature does not match/);
  assert.deepEqual((await s.make({ list, url: "" }).status()).offered, [], "off: nothing is offered");
});
