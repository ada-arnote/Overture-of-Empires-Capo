// SPDX-License-Identifier: AGPL-3.0-or-later
// The garden game's board on the shared 3D layer (src/map/board.js), early: the bed as tilted tiles round a sunk pond, the plants
// as models on their gardeners' bases, links as low bars in the gardener's colour (a closed ring in gold), and the pond meter as
// stones in the pond. Where the device cannot draw it, or the player chooses Flat, the flat board (site/gardenboard.js) stands
// instead; it answers the table the same way, so the page never knows which it has. The plants join the board's models by its
// `add` (the stacking hook in src/map/board.js), so the shared layer needs nothing of its own for this game.
import { LOOKS, canDraw, createBoard } from "../src/map/board.js";
import { STYLES, STYLE_KEY, groundOf } from "../src/map/style.js";
import { gardenModels } from "../src/map/garden.js";
import { NONE, STONE, boardOf, entryOf, linksOf, meterOf } from "../src/games/garden/rules.js";
import { ICONS, RGB } from "./table.js";
import { gardenBoard } from "./gardenboard.js";

const SOIL = [[138, 106, 72], [131, 100, 68], [143, 111, 76]], BED = [165, 132, 90], WATER = [79, 127, 149], GOLD = [242, 207, 99], NOBODY = [96, 120, 128];
const SLOW = "capo-3d-slow", get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

/** What stands on the bed, as the 3D board's pieces: plants, links and the pond's six stones. */
function pieces(T) {
  const p = T.match.position, g = boardOf(p), out = [];
  const ring = p.over ? (T.match.events.find((e) => e.kind === "ring")?.cells || []) : [], inRing = new Set(ring.map((c, k) => `${c}.${ring[(k + 1) % ring.length]}`));
  p.owner.forEach((s, i) => {
    if (s === STONE) out.push({ kind: "model", name: "garden-rock", at: i, rgb: [150, 150, 142], size: 1.45, turn: (i * 2.39) % 6.28 });
    else if (s !== NONE) out.push({ kind: "model", name: `garden-${s}-${p.kind[i]}`, at: i, rgb: RGB[s], size: 1.45, turn: (i * 2.39) % 6.28 });
  });
  p.stake.forEach((c, s) => { if (c !== NONE) out.push({ kind: "model", name: "garden-stake", at: c, rgb: RGB[s], size: 1.45, turn: 0 }); });
  for (const s of [0, 1]) for (const [a, b] of linksOf(p, s)) {
    const gold = inRing.has(`${a}.${b}`) || inRing.has(`${b}.${a}`);
    out.push({ kind: "route", at: a, seats: [], joins: [{ to: b, lane: s, of: 2, rgb: gold ? GOLD : RGB[s] }] });
  }
  // the pond meter: a stone on each pond cell round the middle, in the colour of each gardener whose best chain reaches that part
  const masks = [0, 1].map((s) => meterOf(p, s).mask);
  g.cells.forEach((_, i) => {
    if (!g.pond[i] || g.ring[i] !== 1) return;
    const k = g.sector[i], by = [0, 1].filter((s) => masks[s] & (1 << k));
    if (!by.length) out.push({ kind: "model", name: "garden-stone", at: i, rgb: NOBODY, size: 0.9 });
    else by.forEach((s, n) => out.push({ kind: "model", name: "garden-stone", at: i, rgb: RGB[s], size: 0.8, dx: by.length > 1 ? (n ? 0.2 : -0.2) : 0 }));
  });
  return out;
}

/** o: tap(i), can(i), as the flat board takes. Returns what the table asks of a board. */
export function gardenTable(T, stage, o) {
  let b = null, flat = null, room = {}, lit = [[], {}], pat = false, motion = "system";
  const kept = T.read(), weak = navigator.deviceMemory <= 2 || navigator.hardwareConcurrency < 4 || !!navigator.connection?.saveData || !!get(SLOW);
  const root = document.documentElement, night = matchMedia("(prefers-color-scheme: dark)"), lamp = () => ((root.dataset.theme ? root.dataset.theme === "dark" : night.matches) ? "lamp" : "day");
  const relight = () => b?.setLight(lamp()), seen = new MutationObserver(relight);
  seen.observe(root, { attributes: true, attributeFilter: ["data-theme"] }); night.addEventListener("change", relight);

  function toFlat() {
    b?.destroy(); b = null;
    stage.replaceChildren();
    flat = gardenBoard(T, stage, o);
    flat.layout(room);
    if (T.match) { flat.show(); if (lit[0].length || Object.keys(lit[1]).length) flat.light(...lit); }
  }
  function to3d(look) {
    flat?.destroy(); flat = null;
    stage.replaceChildren();
    const p = T.match?.position, g = bedOf(p), probe = !LOOKS[kept] && !weak;
    try {
      b = createBoard(stage, { cells: g.cells, rough: [], sea: g.pond, ground: (i, st) => (g.pond[i] ? groundOf(st, "garden", "water", WATER) : bedCell(p, g, i) ? groundOf(st, "garden", "bed", BED) : groundOf(st, "garden", "soil", SOIL)[(i * 7 + (i >> 2)) % 3]), seats: RGB, icons: ICONS, style: get(STYLE_KEY) || "war", game: "garden", wood: "textures/walnut.webp", probe, look });
    } catch (e) { console.warn("The moving garden did not start:", e); toFlat(); return; }
    if (!b.add(gardenModels())) { toFlat(); return; } // the plants are models: a board that draws none gives way to the flat one
    b.setLight(lamp());
    b.patterns(pat); b.motion(motion);
    b.on("slow", () => { try { localStorage.setItem(SLOW, "1"); } catch { /* timed again next time */ } toFlat(); });
    b.on("pick", (i) => { if (i >= 0) o.tap(i); });
    b.on("hover", (i) => b?.setCursor(i >= 0 && T.ready() && o.can(i)));
    b.on("lost", () => toFlat());
    b.layout(room);
    if (T.match) { b.show(T.match.position.owner.map(() => -1), { pieces: pieces(T), quick: true }); if (lit[0].length) b.preview(...lit); }
  }
  const bedOf = (p) => (p ? boardOf(p) : null);
  const bedCell = (p, g, i) => entryOf(p, 0)[i] || entryOf(p, 1)[i];
  const start = () => { if (T.match && !T.match.position.grid && canDraw() && !weak && kept !== "flat") to3d(LOOKS[kept] ? kept : "relief"); else toFlat(); };
  let bed = "";
  const sameBed = () => { const p = T.match?.position, k = p ? (p.grid ? "grid" : `${p.rule.size}/${p.rule.sowing}`) : ""; const same = k === bed; bed = k; return same; };
  start();
  sameBed();

  return {
    get looks() { return canDraw() && !T.match?.position.grid ? Object.entries(LOOKS).map(([k, v]) => [k, v.name]) : []; },
    get look() { return b ? b.look : "flat"; },
    setLook(k) { if (k === "flat") { if (b) toFlat(); } else if (LOOKS[k] && !T.match?.position.grid) { if (b) b.setLook(k); else to3d(k); } },
    get styles() { return b ? Object.entries(STYLES).map(([k, v]) => [k, v.name]) : []; },
    get style() { return b?.styleName; },
    setStyle(k) { try { localStorage.setItem(STYLE_KEY, k); } catch { /* this visit only */ } b?.setStyle(k); },
    patterns(on) { pat = !!on; b?.patterns(pat); flat?.patterns(pat); },
    motion(mode) { motion = mode; b?.motion(mode); flat?.motion(mode); },
    layout(free) { room = free; (b || flat).layout(free); },
    zoom: (f) => b?.zoom(f), pan: (x, y) => b?.pan(x, y), centre: (i) => b?.centre?.(i),
    /** A new bed (another rule set) is a new board; otherwise the plants are set again. */
    show(order, quick) {
      const was = bed;
      if (!sameBed()) { if (T.match.position.grid) { if (b) toFlat(); } else if (b) to3d(b.look); else if (was === "grid") start(); } // Traditional's board is drawn flat only
      if (flat) return flat.show(order, quick);
      return b.show(T.match.position.owner.map(() => -1), { pieces: pieces(T), order, quick });
    },
    light(cells, chosen = {}) { lit = [cells, chosen]; if (b) b.preview(cells, chosen); else flat.light(cells, chosen); },
    clear() { lit = [[], {}]; if (b) b.preview([]); else flat.clear(); },
    at: (i) => (b ? b.screenOf(i) : flat.at(i)),
    destroy() { seen.disconnect(); night.removeEventListener("change", relight); b?.destroy(); flat?.destroy(); },
  };
}
