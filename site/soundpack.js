// SPDX-License-Identifier: AGPL-3.0-or-later
// The free music and sounds pack (packs/audio-free, the desktop app's optional download): its index, the sounds decoded from it, and
// the music beds that play under a page. Nothing here is needed: with no app, no pack or a bad file, every question answers "none"
// and the games keep the cues they make themselves (site/sound.js). The pack is read through the app's own bridge (bridge.packs).
import { bridge as appBridge } from "./bridge.js";
import { audio as appAudio, settings as appSettings } from "./shell.js";

export const PACK_ID = "audio-free";
const NAME = /^[\w-]{1,40}$/, FILE = /^[\w-]{1,60}\.ogg$/;

/** The pack's index.txt (JSON) as { cues: {name: [{file, level}]}, beds: {name: [{file, level, loop}]} }, or null if it is not one. */
export function parseIndex(text) {
  try {
    const j = JSON.parse(text), out = { cues: {}, beds: {} };
    if (!j || j.version !== 1) return null;
    for (const kind of ["cues", "beds"]) {
      for (const [name, list] of Object.entries(j[kind] || {})) {
        const ok = (Array.isArray(list) ? list : []).filter((e) => e && FILE.test(e.file) && Number.isFinite(e.level ?? 1));
        if (NAME.test(name) && ok.length) out[kind][name] = ok.map((e) => ({ file: e.file, level: Math.max(0, Math.min(1, e.level ?? 1)), loop: !!e.loop }));
      }
    }
    return out;
  } catch { return null; }
}

/**
 * The pack through a bridge. open() resolves to its index, or null where there is no app, no installed pack or a bad index
 * (once, remembered). sound(ctx, file) resolves to the decoded sound, or null. fetchFn: fetch, for tests to replace.
 */
export function makePack(b = appBridge, fetchFn = (u) => globalThis.fetch(u)) {
  let opened = null;
  const sounds = new Map();
  const open = () => (opened ||= (async () => {
    if (!b?.packs?.status || !b.packs.url) return null;
    const st = await b.packs.status();
    if (!(st?.packs || []).some((p) => p.id === PACK_ID && p.version && !p.why)) return null;
    const r = await fetchFn(b.packs.url(PACK_ID, "index.txt"));
    return r?.ok ? parseIndex(await r.text()) : null;
  })().catch(() => null));
  const sound = (ctx, file) => {
    if (!sounds.has(file)) {
      sounds.set(file, (async () => {
        const r = await fetchFn(b.packs.url(PACK_ID, file));
        if (!r?.ok) return null;
        return await ctx.decodeAudioData(await r.arrayBuffer());
      })().catch(() => null));
    }
    return sounds.get(file);
  };
  return { open, sound, ready: (file) => sounds.get(file) };
}

/** The decoded sound a cue plays, picked at random among its takes, or null if the pack has none decoded yet. */
export function takeOf(index, decoded, name, rand = Math.random) {
  const list = index?.cues?.[name];
  if (!list) return null;
  const ok = list.map((e) => ({ e, buf: decoded.get(e.file) })).filter((x) => x.buf);
  if (!ok.length) return null;
  const pick = ok[Math.floor(rand() * ok.length)];
  return { buf: pick.buf, level: pick.e.level };
}

/**
 * The music under a page. start(name) says which bed is wanted ("menu", "banners"); a short timer keeps it so: it begins when a
 * press has woken the sound and the bed is read, follows the player's sound switch and volume, and fades out on stop(). Beds are
 * quieter than the cues. deps: the same things the games use, replaced in tests.
 */
export function makeBeds(pack, { audio = appAudio, settings = appSettings, every = 400, rand = Math.random } = {}) {
  let wanted = null, timer = null, cur = null, busy = false;
  const level = (e) => 0.4 * e.level * (settings.volume / 100) ** 2;
  const ease = (g, to, a, s = 0.4) => { try { g.gain.setTargetAtTime(to, a.currentTime, s); } catch { /* a sound is never needed */ } };
  async function begin(a, name) {
    busy = true;
    try {
      const index = await pack.open(), list = index?.beds?.[name];
      if (!list || wanted !== name) return;
      const e = list[Math.floor(rand() * list.length)], buf = await pack.sound(a, e.file);
      if (!buf || wanted !== name || cur) return;
      const src = a.createBufferSource(), g = a.createGain();
      src.buffer = buf; src.loop = true; g.gain.value = 0;
      src.connect(g).connect(a.destination); src.start();
      cur = { name, src, g, e, ctx: a };
      ease(g, level(e), a, 1.2);
    } catch { /* silent */ } finally { busy = false; }
  }
  function tick() {
    const a = audio();
    if (cur && cur.name !== wanted) { const c = cur; cur = null; ease(c.g, 0, c.ctx, 0.5); setTimeout(() => { try { c.src.stop(); } catch { /* ended */ } }, 2500); }
    if (!wanted) return;
    if (!a) { if (cur) ease(cur.g, 0, cur.ctx, 0.2); return; }
    if (cur) ease(cur.g, level(cur.e), a);
    else if (!busy) begin(a, wanted);
  }
  return {
    start(name) {
      if (wanted === name) return;
      wanted = name;
      timer ||= setInterval(tick, every);
      timer.unref?.();
      tick();
    },
    stop() { wanted = null; tick(); if (timer) { clearInterval(timer); timer = null; } },
    tick,
    now: () => cur?.name ?? null,
  };
}
