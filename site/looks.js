// SPDX-License-Identifier: AGPL-3.0-or-later
// The launcher's looks (docs/plans/launcher-ui.md sections 3 to 5, ruling 164): sixteen looks, each with a light and a dark
// ground, eleven named colours, a row of ready accents per look and ground, the contrast check and its fix, the theme file,
// and the settings record kept through the bridge (prefs.get and prefs.set). A look changes the launcher only, never a
// game's pages, a save, a link or a replay. The website keeps its one look: startLook does nothing where there is no prefs.
// Nothing here touches the page when imported, so the gate (tools/check.mjs) and the tests read it as plain data.

/** The eleven colours, in the theme file's order. */
export const TOKENS = Object.freeze(["ground", "surface", "raised", "ink", "muted", "accent", "accentInk", "focus", "danger", "success", "line"]);
/** Each colour's name in words. */
export const NAMES = Object.freeze({ ground: "Ground", surface: "Surface", raised: "Raised", ink: "Ink", muted: "Muted ink", accent: "Accent", accentInk: "Accent ink", focus: "Focus", danger: "Danger", success: "Success", line: "Line" });
/** The 17 checked pairs: [text or mark, what it sits on, the bar]. Line has no bar: it is decoration. */
export const PAIRS = Object.freeze([["ink", "ground", 4.5], ["ink", "surface", 4.5], ["ink", "raised", 4.5], ["muted", "ground", 4.5], ["muted", "surface", 4.5], ["muted", "raised", 4.5], ["accent", "ground", 4.5], ["accent", "surface", 4.5], ["accent", "raised", 4.5], ["accentInk", "accent", 4.5], ["focus", "ground", 3], ["focus", "surface", 3], ["focus", "raised", 3], ["danger", "ground", 4.5], ["danger", "surface", 4.5], ["success", "ground", 4.5], ["success", "surface", 4.5]].map((p) => Object.freeze(p)));
/** The five layouts shipped first (ruling 164.7), by key and name. */
export const LAYOUTS = Object.freeze([["rail", "Side Rail"], ["tabs", "Banner Row"], ["tiles", "Trunk of Tiles"], ["split", "Split Desk"], ["ledger", "Quartermaster's Ledger"]].map((l) => Object.freeze(l)));

// Type: only fonts the project ships (Tent Roman, Spectral, Atkinson Hyperlegible) and the system's own faces.
const TENT = '"Tent Roman", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
const SPEC = '"Spectral", "Iowan Old Style", Georgia, "Times New Roman", serif';
const ATK = '"Atkinson Hyperlegible", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif';
const MONO = 'ui-monospace, "Cascadia Mono", Consolas, "Liberation Mono", Menlo, monospace';
const SYS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
/** The font families a look may name. */
export const FONTS = Object.freeze(["Tent Roman", "Spectral", "Atkinson Hyperlegible", "Iowan Old Style", "Palatino Linotype", "Palatino", "Georgia", "Times New Roman", "Segoe UI", "system-ui", "-apple-system", "Roboto", "sans-serif", "serif", "ui-monospace", "Cascadia Mono", "Consolas", "Liberation Mono", "Menlo", "monospace"]);

const T = (s) => Object.freeze(Object.fromEntries(s.split(" ").map((h, i) => [TOKENS[i], h])));
const look = (o) => Object.freeze(o);

/** The sixteen looks. The first ten are the mock-ups' (launcher-ui-mockups.html AES); the last six are new (ruling 164). */
export const LOOKS = Object.freeze([
  look({ key: "tent", name: "War Tent", home: "dark", spirit: "The commander's tent the game already lives in: deep canvas blue and pale steel.",
    fd: TENT, ft: SPEC, fu: ATK, r: 6, bw: 1, bs: "solid", sh: "none", hcase: "none", hls: "0", dur: ".15s",
    dark: T("#1b2c43 #22364f #2b4263 #eef2f7 #cfd6de #d3dbe4 #0f1a2a #f0c869 #ffb3a7 #9fe0c0 #4a6183"), light: T("#e9edf2 #f6f8fa #ffffff #14233a #44546b #22436e #ffffff #8a5a00 #a3261a #1d6b47 #b9c4d2") }),
  look({ key: "parchment", name: "Parchment and Ink", home: "light", spirit: "A clerk's page: warm paper, iron-gall ink, and red for the headings that matter.",
    fd: TENT, ft: SPEC, fu: SPEC, r: 2, bw: 1, bs: "solid", sh: "none", hcase: "none", hls: ".02em", dur: ".12s",
    light: T("#efe4cb #f6eedb #fbf6e9 #2a2118 #5c4d3a #8a2a1c #fdf6e6 #1f4f7a #9a1f14 #2f5f2a #c9b78f"), dark: T("#1e1912 #29221a #342c22 #f1e6cf #c9b99a #e8a08f #2a120c #9cc7ee #ffb0a2 #a9d6a0 #5a4c3a") }),
  look({ key: "lamp", name: "Brass and Lamplight", home: "dark", spirit: "The map table after dark: one lamp, warm wood, and brass that catches the light.",
    fd: TENT, ft: SPEC, fu: ATK, r: 8, bw: 1, bs: "solid", sh: "0 6px 18px rgba(0,0,0,.35)", hcase: "none", hls: "0", dur: ".22s",
    dark: T("#17120d #221a12 #2e2418 #f5ead6 #cdbd9f #e0b354 #241703 #ffe6a3 #ffac9c #b5dba0 #5c4a2c"), light: T("#f3ead8 #faf4e6 #ffffff #2b2012 #5f5038 #7a5600 #fff8e6 #2a4d8f #9b2315 #2c6130 #d4c39c") }),
  look({ key: "chart", name: "Chart Room", home: "light", spirit: "A sea chart under glass: pale water, a faint grid, and deep-water ink.",
    fd: SPEC, ft: ATK, fu: ATK, r: 4, bw: 1, bs: "solid", sh: "0 1px 3px rgba(0,30,40,.18)", hcase: "none", hls: ".03em", dur: ".14s",
    light: T("#dfeaea #edf4f3 #fafdfc #10303a #3f5d66 #0d5c6e #f2fbfb #8a3a00 #9c2a1e #1c6444 #a9c3c4"), dark: T("#0c2229 #123039 #1a3e49 #e6f3f2 #b3cdcf #7fd3de #06262d #ffcf7a #ffb1a4 #9be0b9 #35606b") }),
  look({ key: "plate", name: "Engraver's Plate", home: "light", spirit: "A printed map key: black line on white, hatching for tone, one red.",
    fd: TENT, ft: SPEC, fu: SPEC, r: 0, bw: 1, bs: "solid", sh: "none", hcase: "uppercase", hls: ".12em", dur: "0s",
    light: T("#f4f2ee #fbfaf7 #ffffff #121212 #4d4b47 #b3261a #ffffff #0b4fb3 #a01d12 #1c5f36 #1f1f1f"), dark: T("#111111 #1a1a1a #242424 #f3f1ec #bdbab3 #ff9d8c #2a0a05 #8fc0ff #ffab9c #a3dcb4 #d8d5ce") }),
  look({ key: "dispatch", name: "Field Dispatch", home: "light", spirit: "Orders typed in the field: buff paper, a typewriter face, and dashed tear lines.",
    fd: MONO, ft: ATK, fu: MONO, r: 0, bw: 1, bs: "dashed", sh: "none", hcase: "uppercase", hls: ".06em", dur: ".08s",
    light: T("#e6dfcf #efe9db #f8f4ea #23261f #55584c #3d5a2a #f4f6ec #8c2f14 #9a2416 #2d5e2a #b8b09a"), dark: T("#1a1c18 #242720 #2f3329 #e9ead9 #bcbfa8 #b7d28c #172008 #ffb38f #ffad9d #a6dba0 #50553f") }),
  look({ key: "trunk", name: "Wooden Trunk", home: "light", spirit: "The trunk the table games are kept in: pale wood, painted pieces, chunky and friendly.",
    fd: ATK, ft: ATK, fu: ATK, r: 14, bw: 2, bs: "solid", sh: "0 4px 0 var(--line)", hcase: "none", hls: "0", dur: ".12s",
    light: T("#ecd9b8 #f5e7cc #fdf5e3 #33200f #664a2e #1f5f8b #ffffff #7a1f4f #a3271a #2b6234 #c7a877"), dark: T("#2a1b10 #382617 #48321f #fbeed6 #dcc4a0 #8ec9f0 #0a2436 #ffd36b #ffb09f #b2dda1 #6e5235") }),
  look({ key: "slate", name: "Slate and Chalk", home: "dark", spirit: "The planning board: grey slate, chalk white, and one stick of yellow.",
    fd: ATK, ft: SPEC, fu: ATK, r: 3, bw: 1, bs: "dashed", sh: "none", hcase: "none", hls: ".01em", dur: ".12s",
    dark: T("#1f2526 #293132 #343e3f #f2f4ee #c2c9c4 #f3e08a #2a2504 #9fd6ff #ffb3ad #b0e3b6 #56615f"), light: T("#e8ebe8 #f3f5f2 #ffffff #1d2526 #4a5657 #5a4a00 #fffbe0 #0f55a8 #a1241b #20623b #b4bdb9") }),
  look({ key: "clear", name: "Clear", home: "light", spirit: "No costume: the system's own type, plain surfaces, nothing to learn.",
    fd: SYS, ft: SYS, fu: SYS, r: 8, bw: 1, bs: "solid", sh: "0 1px 2px rgba(0,0,0,.12)", hcase: "none", hls: "0", dur: ".15s",
    light: T("#f2f3f5 #ffffff #ffffff #111418 #4a515c #1b4fbf #ffffff #b34700 #b3261e #1a6b3c #c5cad3"), dark: T("#101216 #191c22 #23272f #f2f4f7 #b9c0cc #9ec1ff #071a3a #ffc46b #ffb0a8 #9fddb4 #3b414d") }),
  look({ key: "signal", name: "Signal Lamp", home: "dark", spirit: "The high-contrast look: black and white with one bright signal colour. Every text pair is 7 to 1 or better.",
    fd: ATK, ft: ATK, fu: ATK, r: 4, bw: 2, bs: "solid", sh: "none", hcase: "none", hls: "0", dur: "0s", high: true,
    dark: T("#000000 #0a0a0a #161616 #ffffff #e6e6e6 #ffe14d #000000 #6fe3ff #ffb3a8 #9df0b0 #ffffff"), light: T("#ffffff #ffffff #f2f2f2 #000000 #2b2b2b #00309c #ffffff #a33c00 #8f1408 #0b4f25 #000000") }),
  /*NEW*/
  look({ key: "winter", name: "Winter Quarters", home: "light", spirit: "The army camped until spring: snow light, cold blue-grey, and iron.",
    fd: SPEC, ft: ATK, fu: ATK, r: 4, bw: 1, bs: "solid", sh: "0 1px 4px rgba(20,40,60,.16)", hcase: "none", hls: ".02em", dur: ".16s",
    light: T("#e4e9ee #eff3f6 #fbfcfd #16212c #46525f #2e4f73 #ffffff #6b2fa0 #a3261a #1d6346 #b5c1cc"), dark: T("#121a22 #19232d #222e3a #eaf0f5 #b9c5d0 #a9c8e8 #0b1724 #ffbf75 #ffb0a4 #9fdcbb #3a4a5a") }),
  look({ key: "seal", name: "Sealing Wax", home: "dark", spirit: "A treaty signed by candle: oxblood cloth, red wax, and a line of gold leaf.",
    fd: TENT, ft: SPEC, fu: ATK, r: 10, bw: 1, bs: "solid", sh: "0 2px 0 rgba(0,0,0,.35)", hcase: "none", hls: "0", dur: ".18s",
    dark: T("#1d0f10 #2a1517 #371d20 #f7e9e4 #d6bdb6 #e9b949 #2a1600 #9fd0ff #ffb3a6 #8fdcc8 #5e3539"), light: T("#f2e6e1 #f9f0ec #fffaf8 #2a1213 #613f3d #8c1c22 #fff5f0 #1c4f8a #9a1f14 #2b5f2e #d6b9b1") }),
  look({ key: "copper", name: "Copper and Verdigris", home: "dark", spirit: "A surveyor's case left out in the rain: green with verdigris, bright copper at the edges.",
    fd: SPEC, ft: ATK, fu: ATK, r: 5, bw: 1, bs: "solid", sh: "none", hcase: "uppercase", hls: ".08em", dur: ".14s",
    dark: T("#10201d #162b27 #1f3833 #e9f3ee #b4cbc2 #e39a62 #2a1100 #a8e6ff #ffafa2 #a7e0b0 #36564e"), light: T("#e3ece8 #eef4f1 #fafdfb #13261f #3f574e #8f4313 #fff6ef #1a5a8c #a2251a #1c6440 #a9c2b8") }),
  look({ key: "harvest", name: "Harvest Muster", home: "light", spirit: "The levy gathers at the end of summer: wheat, straw, and turned earth.",
    fd: TENT, ft: ATK, fu: ATK, r: 12, bw: 2, bs: "solid", sh: "none", hcase: "none", hls: "0", dur: ".14s",
    light: T("#efe3bf #f7eed3 #fdf8e8 #2b2410 #5d5133 #6b3d10 #fff6e0 #1f4c8a #9b2314 #2e5e22 #cfbd85"), dark: T("#1f1a0c #2a2312 #362e19 #f6eed2 #d0c49c #f0c45a #261a00 #9cc8ff #ffae9e #b4dc9c #5d5130") }),
  look({ key: "cipher", name: "Cipher Room", home: "dark", spirit: "The code clerks' night table: violet ink, numbered columns, and one lamp.",
    fd: MONO, ft: ATK, fu: MONO, r: 2, bw: 1, bs: "solid", sh: "none", hcase: "uppercase", hls: ".08em", dur: ".1s",
    dark: T("#15121f #1d1929 #272235 #efeaf7 #c4bcd4 #b9a8ff #1a1033 #ffd27a #ffb0a8 #a2e2b8 #433c58"), light: T("#ebe8f2 #f4f2f8 #ffffff #1a1626 #4b4560 #4a2f9a #ffffff #0f5a8a #a3221a #1c6440 #bfb8d2") }),
  look({ key: "stones", name: "Border Stones", home: "light", spirit: "The marches between two realms: pale limestone, moss in the cracks, and lichen.",
    fd: TENT, ft: SPEC, fu: ATK, r: 3, bw: 1, bs: "dotted", sh: "none", hcase: "none", hls: ".01em", dur: ".15s",
    light: T("#e7e6df #f1f0ea #fbfaf6 #1f231c #4c5245 #3f5f2a #f7fbef #7a2f66 #a1251a #1f5f45 #bcbaa9"), dark: T("#1c1e1b #252823 #30332d #eeefe8 #c3c6b8 #b9d08f #18200a #f0a8e0 #ffb0a4 #9fdcc0 #4f5448") }),
]);
const BY_KEY = new Map(LOOKS.map((l) => [l.key, l]));
/** A look by key, or War Tent. */
export const lookOf = (key) => BY_KEY.get(key) || LOOKS[0];

/* ---- colour maths (the mock-ups' and the style gate's formula: WCAG relative luminance) ---- */
const HEX = /^#[0-9a-f]{6}$/i;
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const toHex = (a) => "#" + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const lum = (h) => { const [r, g, b] = rgb(h); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
/** The contrast ratio of two six-digit hex colours. */
export const ratio = (a, b) => { const x = lum(a) + 0.05, y = lum(b) + 0.05; return Math.max(x, y) / Math.min(x, y); };
export function hsl(h) {
  const [r, g, b] = rgb(h).map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let H = 0, S = 0;
  if (d) { S = d / (1 - Math.abs(2 * l - 1)); H = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; H = (H * 60 + 360) % 360; }
  return [H, S, l];
}
export function unhsl(H, S, l) {
  const c = (1 - Math.abs(2 * l - 1)) * S, x = c * (1 - Math.abs(((H / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = H < 60 ? [c, x, 0] : H < 120 ? [x, c, 0] : H < 180 ? [0, c, x] : H < 240 ? [0, x, c] : H < 300 ? [x, 0, c] : [c, 0, x];
  return toHex([r, g, b].map((v) => (v + m) * 255));
}
/** Moves one colour lighter or darker, away from the other, keeping its hue, until the pair reaches the ratio. */
export function push(fg, bg, need) {
  let [H, S, l] = hsl(fg);
  const up = ratio("#ffffff", bg) > ratio("#000000", bg);
  for (let i = 0; i < 110 && ratio(fg, bg) < need; i++) { l = Math.max(0, Math.min(1, l + (up ? 0.01 : -0.01))); fg = unhsl(H, S, l); }
  return fg;
}
/** The bar a pair needs: high contrast lifts text to 7 to 1 and focus to 4.5 to 1. */
export const needOf = (bar, hc = false) => (hc ? (bar >= 4.5 ? 7 : 4.5) : bar);

/** Every pair measured: [{ a, b, ratio, need, ok }]. */
export function check(tokens, { hc = false } = {}) {
  return PAIRS.map(([a, b, bar]) => { const r = ratio(tokens[a], tokens[b]), need = needOf(bar, hc); return { a, b, ratio: r, need, ok: r >= need }; });
}
/** Words for one failing pair: "Muted ink on surface is 3.1 to 1. It needs 4.5 to 1." */
export const pairWords = (p) => `${NAMES[p.a]} on ${NAMES[p.b].toLowerCase()} is ${p.ratio.toFixed(1)} to 1. It needs ${p.need} to 1.`;

/** Mends one pair: the text moves lighter or darker, keeping its hue; if it runs out of room, the ground moves the other way.
 *  Answers new tokens; the ones given are not changed. */
export function fixPair(tokens, a, b, { hc = false } = {}) {
  const pair = PAIRS.find((p) => p[0] === a && p[1] === b), need = needOf(pair ? pair[2] : 4.5, hc), t = { ...tokens };
  if (ratio(t[a], t[b]) >= need) return t;
  t[a] = push(t[a], t[b], need);
  if (ratio(t[a], t[b]) < need) {
    // the ground moves away from the text: toward black when the text is light, toward white when it is dark
    let [H, S, l] = hsl(t[b]);
    const down = ratio("#ffffff", t[a]) < ratio("#000000", t[a]);
    for (let i = 0; i < 110 && ratio(t[a], t[b]) < need; i++) { l = Math.max(0, Math.min(1, l + (down ? -0.01 : 0.01))); t[b] = unhsl(H, S, l); }
    t[a] = push(t[a], t[b], need);
  }
  return t;
}
/** Mends every failing pair; answers new tokens that pass every pair. */
export function fixAll(tokens, { hc = false } = {}) {
  let t = { ...tokens };
  for (let pass = 0; pass < 6; pass++) {
    const bad = check(t, { hc }).filter((p) => !p.ok);
    if (!bad.length) return t;
    for (const p of bad) t = fixPair(t, p.a, p.b, { hc });
  }
  // still failing: the grounds disagree, or sit in the middle. They step together toward the end the surface is nearer
  // (black or white), keeping their hue, and the text is pushed again each step, until every pair passes. It always ends.
  const dark = lum(t.surface) < 0.179;
  for (let i = 0; i <= 101; i++) {
    let bad = check(t, { hc }).filter((p) => !p.ok);
    for (const p of bad) t[p.a] = push(t[p.a], t[p.b], p.need);
    bad = check(t, { hc }).filter((p) => !p.ok);
    if (!bad.length) return t;
    for (const k of ["ground", "surface", "raised"]) { const [H, S, l] = hsl(t[k]); t[k] = unhsl(H, S, Math.max(0, Math.min(1, l + (dark ? -0.01 : 0.01)))); }
  }
  return t;
}

/** Builds a whole set from one accent: its hue kept, three grounds, two inks and the line at fixed lightness steps, black or
 *  white on the accent, focus across the colour wheel, then the fix. The result always passes. */
export function fromAccent(hex, ground = "dark") {
  const acc = HEX.test(hex) ? hex.toLowerCase() : "#d3dbe4", [H, s0] = hsl(acc), s = Math.min(s0, 0.4), dark = ground !== "light";
  const t = dark
    ? { ground: unhsl(H, s * 0.55, 0.1), surface: unhsl(H, s * 0.55, 0.14), raised: unhsl(H, s * 0.55, 0.19), ink: unhsl(H, 0.2, 0.94), muted: unhsl(H, 0.12, 0.76), accent: acc, accentInk: "#000000", focus: unhsl((H + 180) % 360, 0.9, 0.76), danger: "#ffb0a4", success: "#a3dcb4", line: unhsl(H, s * 0.5, 0.32) }
    : { ground: unhsl(H, s * 0.5, 0.92), surface: unhsl(H, s * 0.5, 0.96), raised: "#ffffff", ink: unhsl(H, 0.3, 0.1), muted: unhsl(H, 0.14, 0.32), accent: acc, accentInk: "#ffffff", focus: unhsl((H + 180) % 360, 0.9, 0.3), danger: "#a3261a", success: "#1d6b47", line: unhsl(H, s * 0.4, 0.76) };
  t.accentInk = ratio("#ffffff", acc) > ratio("#000000", acc) ? "#ffffff" : "#000000";
  return fixAll(t);
}

/* ---- the ready accents: "more colour options" (ruling 164) ---- */
/** Twelve inks and pigments of the game's world, as hue and saturation. */
export const PIGMENTS = Object.freeze([["Seal red", 355, 0.62], ["Rust", 18, 0.6], ["Saffron", 36, 0.75], ["Brass", 46, 0.55], ["Olive", 68, 0.42], ["Fern", 122, 0.38], ["Verdigris", 165, 0.45], ["Sea", 190, 0.55], ["Woad", 210, 0.55], ["Indigo", 232, 0.5], ["Heather", 275, 0.32], ["Tyrian", 320, 0.42]].map((p) => Object.freeze(p)));
const rows = new Map();
/** A row of ready accents for one look and ground: [{ name, accent, tokens }], each set passing every pair. Made the same way
 *  every time: the pigment at a fixed lightness, pushed until it stands out from all three grounds, black or white (or the
 *  look's own accent ink) on it, then the fix. Two that land on the same colour are kept once. */
export function ACCENTS(lookKey, ground = "dark") {
  const L = lookOf(lookKey), g = ground === "light" ? "light" : "dark", id = `${L.key}/${g}`;
  if (rows.has(id)) return rows.get(id);
  const base = L[g], seen = new Set([base.accent]), out = [];
  for (const [name, H, S] of PIGMENTS) {
    let a = unhsl(H, S, g === "dark" ? 0.72 : 0.34);
    for (let i = 0; i < 3; i++) for (const k of ["ground", "surface", "raised"]) a = push(a, base[k], 4.6);
    if (seen.has(a)) continue;
    seen.add(a);
    const inks = [base.accentInk, "#000000", "#ffffff"].sort((x, y) => ratio(y, a) - ratio(x, a));
    const own = ratio(base.accentInk, a) >= 4.5 ? base.accentInk : inks[0];
    const tokens = Object.freeze(fixAll({ ...base, accent: a, accentInk: own }));
    out.push(Object.freeze({ name, accent: tokens.accent, tokens }));
  }
  const row = Object.freeze(out);
  rows.set(id, row);
  return row;
}

/* ---- the record ---- */
const GROUNDS = ["light", "dark", "system"], MOTIONS = ["system", "reduced"], LAYOUT_KEYS = LAYOUTS.map((l) => l[0]);
/** The default: War Tent dark, Split Desk, no high contrast, motion as the system says (ruling 164.3 and 164.11). */
export function defaultRecord() {
  return { format: "overture-look", version: 1, name: "War Tent", base: "tent", layout: "split", ground: "dark", highContrast: false, motion: "system", tokens: { ...LOOKS[0].dark } };
}
/** A record made from a look: its own colours on the ground given. */
export function presetRecord(key, ground = null, keep = {}) {
  const L = lookOf(key), g = ground || L.home, colours = g === "light" ? L.light : L.dark;
  return { ...defaultRecord(), ...keep, name: L.name, base: L.key, ground: g, tokens: { ...colours } };
}
const own = (o, k) => (o && typeof o === "object" && Object.hasOwn(o, k) ? o[k] : undefined);
/** A record read from anything: only the known fields, each a fixed word or exactly eleven six-digit hex colours.
 *  Answers { ok, record } or { ok: false, why }. Unknown fields are dropped; key names such as __proto__ are never read. */
export function normalise(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return { ok: false, why: "That is not a theme file." };
  if (own(d, "format") !== "overture-look") return { ok: false, why: "That is not a theme file: it does not say overture-look." };
  if (own(d, "version") !== 1) return { ok: false, why: "That theme file is from a newer version of the app." };
  const tk = own(d, "tokens");
  if (!tk || typeof tk !== "object" || Array.isArray(tk)) return { ok: false, why: "That theme file has no colours." };
  const bad = TOKENS.filter((k) => typeof own(tk, k) !== "string" || !HEX.test(own(tk, k)));
  if (bad.length) return { ok: false, why: `That theme file is missing a colour, or one is not six-digit hex: ${bad.map((k) => NAMES[k]).join(", ")}.` };
  const pick = (k, list, dflt) => (list.includes(own(d, k)) ? own(d, k) : dflt);
  const base = typeof own(d, "base") === "string" && BY_KEY.has(own(d, "base")) ? own(d, "base") : "tent";
  const raw = typeof own(d, "name") === "string" ? own(d, "name") : "";
  const name = raw.replace(/[\u0000-\u001f\u007f-\u009f<>]/g, "").trim().slice(0, 40) || "My look";
  return { ok: true, record: {
    format: "overture-look", version: 1, name, base,
    layout: pick("layout", LAYOUT_KEYS, "split"), ground: pick("ground", GROUNDS, "dark"),
    highContrast: own(d, "highContrast") === true, motion: pick("motion", MOTIONS, "system"),
    tokens: Object.fromEntries(TOKENS.map((k) => [k, own(tk, k).toLowerCase()])),
  } };
}
/** The cap on a theme file. */
export const THEME_MAX = 2048;
/** Reads a theme file's text. Data only: JSON, at most 2 KB, eleven six-digit hex colours and fixed words. */
export function readTheme(text) {
  if (typeof text !== "string") return { ok: false, why: "That is not a theme file." };
  if (new TextEncoder().encode(text).length > THEME_MAX) return { ok: false, why: "That file is too large to be a theme. A theme is at most 2 KB." };
  let d;
  try { d = JSON.parse(text); } catch { return { ok: false, why: "That is not a theme file: it could not be read." }; }
  return normalise(d);
}
/** A record as theme file text. */
export const writeTheme = (record) => JSON.stringify(normalise(record).record ?? defaultRecord(), null, 1);

/* ---- the page ---- */
const media = (win, q) => { try { return !!win?.matchMedia?.(q).matches; } catch { return false; } };
/** What the system asks: { dark, more, less, forced }. */
export function system(win = globalThis) {
  return { dark: media(win, "(prefers-color-scheme: dark)"), more: media(win, "(prefers-contrast: more)"), less: media(win, "(prefers-reduced-motion: reduce)"), forced: media(win, "(forced-colors: active)") };
}
const isDark = (t) => lum(t.ground) < 0.2;
/** The colours a record draws with, given what the system asks. "Follow the system" keeps the record's own colours when
 *  they match the system's light or dark, and uses the look's own colours for the other. High contrast, by the record or
 *  by the system, lifts the bars and runs the fix. */
export function resolve(record, sys = {}) {
  const n = normalise(record), r = n.ok ? n.record : defaultRecord(), L = lookOf(r.base);
  const ground = r.ground === "system" ? (sys.dark ? "dark" : "light") : r.ground;
  let tokens = r.ground === "system" && isDark(r.tokens) !== (ground === "dark") ? { ...L[ground] } : { ...r.tokens };
  const hc = r.highContrast || !!sys.more;
  if (hc) tokens = fixAll(tokens, { hc: true });
  return { record: r, look: L, ground, tokens, hc, reduced: r.motion === "reduced" || !!sys.less, forced: !!sys.forced };
}
const VAR = (k) => "--" + k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
/** The custom properties a look sets: the eleven, the front page's names they map to (site/front.css), the type, the shape. */
export function properties(r) {
  const t = r.tokens, L = r.look, out = {};
  if (!r.forced) {
    for (const k of TOKENS) out[VAR(k)] = t[k];
    // front.css: its page is the surface and its bar the ground, as War Tent draws today's Home
    Object.assign(out, { "--bg": t.surface, "--deep": t.ground, "--soft": t.muted, "--brass": t.accent, "--brass-ink": t.accentInk, "--halo": t.ground,
      "--brass-2": `color-mix(in srgb, ${t.accent} 72%, ${t.ink})`, "--raised-2": `color-mix(in srgb, ${t.raised} 85%, ${t.ink})`,
      "--line-2": `color-mix(in srgb, ${t.muted} 55%, ${t.line})`, "--glow": `color-mix(in srgb, ${t.accent} 12%, transparent)`, "--chart": `color-mix(in srgb, ${t.ink} 5%, transparent)` });
  }
  const hc = r.hc;
  Object.assign(out, { "--display": L.fd, "--text": L.ft, "--ui": L.fu, "--fd": L.fd, "--ft": L.ft, "--fu": L.fu,
    "--r": `${L.r}px`, "--bw": `${hc ? Math.max(2, L.bw) : L.bw}px`, "--bs": hc ? "solid" : L.bs, "--sh": hc ? "none" : L.sh,
    "--hcase": L.hcase, "--hls": L.hls, "--dur": r.reduced ? "0s" : L.dur });
  return out;
}
const SET = new WeakMap(); // per element: the properties a look set there, so forced colours can take the colours back
/** Paints a record onto an element (the page's root by default) through the CSS object model, which the page rule
 *  (style-src 'self') allows. Answers what resolve() worked out. */
export function applyLook(record, root = globalThis.document?.documentElement, sys = system(root?.ownerDocument?.defaultView || globalThis)) {
  const r = resolve(record, sys);
  if (!root?.style) return r;
  const props = properties(r), was = SET.get(root) || new Set();
  for (const k of was) if (!(k in props)) root.style.removeProperty(k); // under forced colours the colours stand down
  for (const [k, v] of Object.entries(props)) root.style.setProperty(k, v);
  SET.set(root, new Set(Object.keys(props)));
  root.style.setProperty("color-scheme", r.ground);
  Object.assign(root.dataset, { look: r.look.key, layout: r.record.layout, ground: r.ground, contrast: r.hc ? "more" : "normal", motion: r.reduced ? "reduced" : "full" });
  return r;
}

/* ---- kept through the bridge ---- */
const prefsOf = (b) => (b?.prefs && typeof b.prefs.get === "function" ? b.prefs : null);
/** True when the bridge keeps settings: the desktop app. The website has none, and keeps its one look. */
export const canKeep = (b = globalThis.bridge) => !!prefsOf(b);
/** The kept record, or the default when there is none, it is broken, or nothing keeps settings here. */
export async function loadLook(b = globalThis.bridge) {
  const p = prefsOf(b);
  if (!p) return defaultRecord();
  try { const n = normalise(await p.get("look")); return n.ok ? n.record : defaultRecord(); } catch { return defaultRecord(); }
}
/** Keeps the record; answers true when it was kept, false when nothing keeps settings here or the app refused. */
export async function saveLook(record, b = globalThis.bridge) {
  const p = prefsOf(b), n = normalise(record);
  if (!p || typeof p.set !== "function" || !n.ok) return false;
  try { await p.set("look", n.record); return true; } catch { return false; }
}
/** Adds a stylesheet of this site once. */
export function sheet(doc, href) {
  if (!doc?.head || doc.querySelector?.(`link[href="${href}"]`)) return;
  const l = doc.createElement("link");
  l.rel = "stylesheet"; l.href = href;
  doc.head.append(l);
}
/** The standing warning's live region: made once, empty, and left in the page, so a screen reader reads the words put in
 *  it later (a live region made together with its words is not read). */
export function standingBox(doc) {
  let box = doc.getElementById("lk-standing");
  if (!box) {
    box = doc.createElement("div");
    box.id = "lk-standing"; box.className = "lk-standing";
    box.setAttribute("role", "status");
    const skip = doc.querySelector?.(".skip");
    if (skip) skip.after(box); else doc.body.prepend(box);
  }
  return box;
}
/** The standing warning on the launcher while the painted theme fails a pair (ruling 164.4): one line, and Fix beside it.
 *  Answers the warning element, or null when every pair passes (and its region is emptied). */
export function standingWarning(doc, record, onFix, sys = system(doc?.defaultView || globalThis)) {
  if (!doc?.body) return null;
  const r = resolve(record, sys), bad = r.forced ? [] : check(r.tokens, { hc: r.hc }).filter((p) => !p.ok);
  const box = standingBox(doc);
  if (!bad.length) { box.replaceChildren(); return null; }
  // the warning itself draws in Clear, on the theme's ground, so it stays readable in the ink it warns of (cold review M5)
  applyLook(presetRecord("clear", r.ground, { highContrast: r.hc }), box, sys);
  const p = doc.createElement("p"), btn = doc.createElement("button");
  p.textContent = `This theme is hard to read. ${pairWords(bad[0])}${bad.length > 1 ? ` ${bad.length - 1} more ${bad.length === 2 ? "pair fails" : "pairs fail"}.` : ""}`;
  btn.type = "button"; btn.className = "btn small"; btn.textContent = "Fix it";
  btn.addEventListener("click", onFix);
  box.replaceChildren(p, btn);
  return box;
}

/** Home's one call: in the app, the kept look is painted at once, and again when the system's light, contrast or motion
 *  changes or Look and layout changes it (an "overture-look" event). A failing theme shows the standing warning. On the
 *  website it does nothing at all. Answers the record, or null on the website. */
export async function startLook(host = globalThis) {
  if (!canKeep(host.bridge)) return null;
  const doc = host.document, root = doc.documentElement;
  // no fade from the default colours into the kept look at start: transitions are held until the first paint has settled
  if (root?.dataset) root.dataset.booting = "";
  sheet(doc, "looks.css");
  standingBox(doc); // in the page before any words, which a slow prefs.get could hold back
  let current = await loadLook(host.bridge);
  const paint = () => {
    applyLook(current);
    standingWarning(doc, current, () => {
      current = { ...current, tokens: fixAll(current.tokens, { hc: current.highContrast }) };
      saveLook(current, host.bridge);
      paint();
      doc.querySelector?.("#main, main")?.focus?.();
    });
  };
  paint();
  const settle = () => { if (root?.dataset) delete root.dataset.booting; };
  if (host.requestAnimationFrame) host.requestAnimationFrame(() => host.requestAnimationFrame(settle)); else settle();
  for (const q of ["(prefers-color-scheme: dark)", "(prefers-contrast: more)", "(prefers-reduced-motion: reduce)", "(forced-colors: active)"]) {
    try { host.matchMedia?.(q).addEventListener("change", paint); } catch { /* an old engine: the look stands as painted */ }
  }
  host.addEventListener?.("overture-look", (e) => { const n = normalise(e.detail); if (n.ok) { current = n.record; paint(); } });
  return current;
}
