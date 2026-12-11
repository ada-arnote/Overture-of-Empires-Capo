// SPDX-License-Identifier: AGPL-3.0-or-later
// The launcher's sounds: a soft tick when a link or button is pressed, and a fainter one when the pointer comes onto one.
// Off until the player turns them on in Settings (they are the launcher's alone, kept here as SOUND_KEY). They are made
// with the Web Audio API, as the games' cues are (site/shell.js), at the games' own volume setting, and stay silent until
// a press has woken them. A sound is never needed: any failure is silent. With the desktop app's free music and sounds pack
// installed (site/soundpack.js), the launcher also has a quiet music bed under it, under the same switch.
import { settings } from "./shell.js";
import { bridge } from "./bridge.js";
import { makeBeds, makePack } from "./soundpack.js";

export const SOUND_KEY = "capo-launcher-sound";
/** Whether the launcher's sounds are on in this store: off unless "on" was kept. */
export const soundOn = (store) => { try { return store?.getItem(SOUND_KEY) === "on"; } catch { return false; } };
export function keepSound(store, on) { try { store?.setItem(SOUND_KEY, on ? "on" : "off"); } catch { /* kept for this visit only */ } }
/** How loud, from the games' volume (0 to 100): the same curve the games use, and quieter than any game cue. */
export const gainOf = (volume) => 0.35 * (Math.max(0, Math.min(100, Number(volume) || 0)) / 100) ** 2;

// [hertz, length, loudness]
const CUES = { press: [[1320, 0.05, 0.5], [880, 0.07, 0.25]], hover: [[2200, 0.025, 0.12]] };
const GAP = { press: 0.06, hover: 0.09 };

/** Hooks the sounds onto a page: presses and hovers on its links and buttons. on() says whether they are on now. */
export function hookSounds(doc, on) {
  let ctx = null;
  const last = {};
  const beds = bridge?.packs ? makeBeds(makePack(bridge), { audio: () => (on() && ctx && ctx.state === "running" && settings.volume ? ctx : null) }) : null;
  const wake = () => { if (!on()) return; try { ctx ||= new (doc.defaultView.AudioContext)(); if (ctx.state === "suspended") ctx.resume(); beds?.start("menu"); } catch { ctx = null; } };
  function play(name) {
    if (!on() || !ctx || ctx.state !== "running" || !settings.volume) return;
    const t = ctx.currentTime + 0.005;
    if (t - (last[name] ?? -9) < GAP[name]) return;
    last[name] = t;
    try {
      const bus = ctx.createGain();
      bus.gain.value = gainOf(settings.volume);
      bus.connect(ctx.destination);
      for (const [hz, len, peak] of CUES[name]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine"; o.frequency.value = hz;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(g).connect(bus); o.start(t); o.stop(t + len + 0.02);
      }
    } catch { /* a sound is never needed */ }
  }
  const target = (e) => e.target?.closest?.("a[href], button, input[type=radio], input[type=checkbox]");
  doc.addEventListener("pointerdown", wake, true);
  doc.addEventListener("keydown", wake, true);
  doc.addEventListener("click", (e) => { if (target(e)) play("press"); }, true);
  doc.addEventListener("pointerover", (e) => { const t = target(e); if (t && !t.contains(e.relatedTarget)) play("hover"); });
  return { play, wake, beds };
}
