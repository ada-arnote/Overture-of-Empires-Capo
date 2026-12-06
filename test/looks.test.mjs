// SPDX-License-Identifier: AGPL-3.0-or-later
// The launcher's looks (site/looks.js) and Look and layout (site/settings.js): the sixteen looks and their ready accents pass
// every pair, the fix always ends readable, the theme file is data only, the record is kept through prefs, and the website
// keeps its one look.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as L from "../site/looks.js";
import { settingsView } from "../site/settings.js";
import { contrast } from "../tools/check.mjs";
import { setTestSkins } from "../src/skins/skins.js";
// These pages are drawn with the test skins off, as an ordinary visitor before PUBLIC_TEST_SKINS (site/config.js).
setTestSkins(false);

const { LOOKS, TOKENS, PAIRS, ACCENTS, ratio, check, fixPair, fixAll, fromAccent, defaultRecord, readTheme, writeTheme, applyLook, loadLook, saveLook, startLook } = L;
const at = (p) => new URL(`../${p}`, import.meta.url);
const passes = (t, hc = false) => check(t, { hc }).every((p) => p.ok);
let seed = 7;
const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const hex = () => "#" + [0, 0, 0].map(() => Math.floor(rand() * 256).toString(16).padStart(2, "0")).join("");
/** The ten looks' colours as the plan lists them (docs/plans/launcher-ui.md section 5.2). */
const PLAN = [
  ["War Tent", "dark", "#1b2c43 #22364f #2b4263 #eef2f7 #cfd6de #d3dbe4 #0f1a2a #f0c869 #ffb3a7 #9fe0c0 #4a6183"],
  ["War Tent", "light", "#e9edf2 #f6f8fa #ffffff #14233a #44546b #22436e #ffffff #8a5a00 #a3261a #1d6b47 #b9c4d2"],
  ["Parchment and Ink", "light", "#efe4cb #f6eedb #fbf6e9 #2a2118 #5c4d3a #8a2a1c #fdf6e6 #1f4f7a #9a1f14 #2f5f2a #c9b78f"],
  ["Parchment and Ink", "dark", "#1e1912 #29221a #342c22 #f1e6cf #c9b99a #e8a08f #2a120c #9cc7ee #ffb0a2 #a9d6a0 #5a4c3a"],
  ["Brass and Lamplight", "dark", "#17120d #221a12 #2e2418 #f5ead6 #cdbd9f #e0b354 #241703 #ffe6a3 #ffac9c #b5dba0 #5c4a2c"],
  ["Brass and Lamplight", "light", "#f3ead8 #faf4e6 #ffffff #2b2012 #5f5038 #7a5600 #fff8e6 #2a4d8f #9b2315 #2c6130 #d4c39c"],
  ["Chart Room", "light", "#dfeaea #edf4f3 #fafdfc #10303a #3f5d66 #0d5c6e #f2fbfb #8a3a00 #9c2a1e #1c6444 #a9c3c4"],
  ["Chart Room", "dark", "#0c2229 #123039 #1a3e49 #e6f3f2 #b3cdcf #7fd3de #06262d #ffcf7a #ffb1a4 #9be0b9 #35606b"],
  ["Engraver's Plate", "light", "#f4f2ee #fbfaf7 #ffffff #121212 #4d4b47 #b3261a #ffffff #0b4fb3 #a01d12 #1c5f36 #1f1f1f"],
  ["Engraver's Plate", "dark", "#111111 #1a1a1a #242424 #f3f1ec #bdbab3 #ff9d8c #2a0a05 #8fc0ff #ffab9c #a3dcb4 #d8d5ce"],
  ["Field Dispatch", "light", "#e6dfcf #efe9db #f8f4ea #23261f #55584c #3d5a2a #f4f6ec #8c2f14 #9a2416 #2d5e2a #b8b09a"],
  ["Field Dispatch", "dark", "#1a1c18 #242720 #2f3329 #e9ead9 #bcbfa8 #b7d28c #172008 #ffb38f #ffad9d #a6dba0 #50553f"],
  ["Wooden Trunk", "light", "#ecd9b8 #f5e7cc #fdf5e3 #33200f #664a2e #1f5f8b #ffffff #7a1f4f #a3271a #2b6234 #c7a877"],
  ["Wooden Trunk", "dark", "#2a1b10 #382617 #48321f #fbeed6 #dcc4a0 #8ec9f0 #0a2436 #ffd36b #ffb09f #b2dda1 #6e5235"],
  ["Slate and Chalk", "dark", "#1f2526 #293132 #343e3f #f2f4ee #c2c9c4 #f3e08a #2a2504 #9fd6ff #ffb3ad #b0e3b6 #56615f"],
  ["Slate and Chalk", "light", "#e8ebe8 #f3f5f2 #ffffff #1d2526 #4a5657 #5a4a00 #fffbe0 #0f55a8 #a1241b #20623b #b4bdb9"],
  ["Clear", "light", "#f2f3f5 #ffffff #ffffff #111418 #4a515c #1b4fbf #ffffff #b34700 #b3261e #1a6b3c #c5cad3"],
  ["Clear", "dark", "#101216 #191c22 #23272f #f2f4f7 #b9c0cc #9ec1ff #071a3a #ffc46b #ffb0a8 #9fddb4 #3b414d"],
  ["Signal Lamp", "dark", "#000000 #0a0a0a #161616 #ffffff #e6e6e6 #ffe14d #000000 #6fe3ff #ffb3a8 #9df0b0 #ffffff"],
  ["Signal Lamp", "light", "#ffffff #ffffff #f2f2f2 #000000 #2b2b2b #00309c #ffffff #a33c00 #8f1408 #0b4f25 #000000"],
];
const randomSet = () => Object.fromEntries(TOKENS.map((k) => [k, hex()]));

test("twenty-one looks: the ten of the mock-ups, exactly, six more, and the five themes of ruling 167, each whole", () => {
  assert.equal(LOOKS.length, 21);
  assert.equal(new Set(LOOKS.map((l) => l.key)).size, 21);
  assert.equal(new Set(LOOKS.map((l) => l.name)).size, 21);
  for (const l of LOOKS) {
    for (const f of ["key", "name", "spirit", "fd", "ft", "fu", "r", "bw", "bs", "sh", "hcase", "hls", "dur", "light", "dark", "home", "group", "lay", "presets", "size"]) assert.ok(l[f] !== undefined, `${l.key} has ${f}`);
    for (const g of ["light", "dark"]) assert.deepEqual(Object.keys(l[g]), [...TOKENS], `${l.key} ${g} has the eleven in order`);
    for (const g of ["light", "dark"]) for (const k of TOKENS) assert.match(l[g][k], /^#[0-9a-f]{6}$/);
    for (const f of [l.fd, l.ft, l.fu]) for (const fam of f.split(",").map((x) => x.trim().replace(/"/g, ""))) assert.ok(L.FONTS.includes(fam), `${l.key}: ${fam} ships`);
    assert.doesNotMatch(l.spirit, /—/);
  }
  assert.deepEqual(LOOKS.slice(0, 10).map((l) => l.key), ["tent", "parchment", "lamp", "chart", "plate", "dispatch", "trunk", "slate", "clear", "signal"]);
  assert.equal(PLAN.length, 20);
  for (const [name, g, set] of PLAN) assert.equal(Object.values(LOOKS.find((l) => l.name === name)[g]).join(" "), set, `${name} ${g} is the plan's set`);
  assert.deepEqual(L.lookGroup("classic").map((l) => l.key), LOOKS.slice(0, 16).map((l) => l.key), "the sixteen, unchanged, are Classic");
  assert.deepEqual(L.lookGroup("new").map((l) => [l.key, l.name]), [["muster", "Muster Hall"], ["gallery", "Long Gallery"], ["watchfire", "Watch Fire"], ["common", "Common Room"], ["faircopy", "Fair Copy"]]);
  assert.deepEqual(L.GROUPS.map((g) => g[1]), ["Themes", "Classic"]);
  // the five themes' sets, as the themes plan lists them (docs/plans/launcher-themes.md section 4)
  const THEMES = [["muster", "#17191c #1e2125 #272b30 #eceef1 #b4bac3 #5fd4b8 #06231c #ffd166 #ffb0a6 #9fe0b0 #3a4047", "#eceef1 #f7f8f9 #ffffff #15181c #4a515b #0b6b58 #ffffff #8a4b00 #a8261b #1b6a3e #c3c9d1"],
    ["gallery", "#0f1012 #17181b #212327 #f3f3f1 #b9b8b3 #f2b84b #261a00 #8fd0ff #ffb0a6 #a3deb0 #3a3b40", "#f0efec #faf9f7 #ffffff #151515 #4e4c48 #7a5200 #ffffff #0b55a8 #a3221a #1c6438 #c9c6bf"],
    ["watchfire", "#0b1114 #121a1e #1a252a #e8f1f0 #a9babb #b8ee5c #142400 #ff9fd0 #ffb0a6 #8fe3c4 #2f4046", "#e9efee #f5f8f7 #ffffff #0f1a1c #44575a #3c6a00 #ffffff #a3246e #a3221a #136650 #b9c8c8"],
    ["common", "#18131f #211a2a #2c2338 #f1ecf7 #c0b6cf #c5a3ff #1c0f38 #ffe08a #ffb0a6 #a3e0b8 #453a57", "#efecf4 #f8f6fb #ffffff #19141f #4e4660 #5b34b0 #ffffff #8a4b00 #a3221a #1c6440 #c8c1d6"],
    ["faircopy", "#161514 #1f1d1c #2a2826 #f2efec #bdb7b0 #ff9fbd #33061a #9fd4ff #ffb38f #a6dcae #403c38", "#f3f1ee #fbfaf8 #ffffff #1a1817 #524d48 #b3214f #ffffff #0b55a8 #9a3a00 #1c6438 #cdc7c0"]];
  for (const [k, d, li] of THEMES) {
    const l = L.lookOf(k);
    assert.equal(Object.values(l.dark).join(" "), d, `${k} dark`);
    assert.equal(Object.values(l.light).join(" "), li, `${k} light`);
    assert.equal(l.presets.length, 3, `${k} has three presets`);
    assert.equal(l.lay.length, 3, `${k} has three layouts of its own`);
  }
  assert.equal(L.lookOf("faircopy").home, "light", "Fair Copy is the one new theme whose home is light");
  assert.equal(L.lookOf("common").size, 107, "Common Room's type is one step larger");
  assert.deepEqual(L.lookOf("muster").presets.map((p) => p.name), ["Standing orders", "Night post", "Open doors"]);
  assert.deepEqual(LOOKS[0].dark, { ground: "#1b2c43", surface: "#22364f", raised: "#2b4263", ink: "#eef2f7", muted: "#cfd6de", accent: "#d3dbe4", accentInk: "#0f1a2a", focus: "#f0c869", danger: "#ffb3a7", success: "#9fe0c0", line: "#4a6183" });
});

test("every look passes all 17 pairs on its three tones (dark, dim, light), and Signal Lamp passes the high bar", () => {
  assert.equal(PAIRS.length, 17);
  assert.deepEqual(L.TONES, ["dark", "dim", "light"]);
  for (const l of LOOKS) for (const g of L.TONES) {
    const t = L.tonesOf(l, g);
    assert.ok(passes(t), `${l.name} ${g}: ${check(t).filter((p) => !p.ok).map(L.pairWords).join(" ")}`);
    if (l.high && g !== "dim") assert.ok(passes(t, true), `${l.name} ${g} at 7 to 1`);
  }
});

test("Dim is worked out from the dark set: grounds and line lighter, hue kept, then the fix; between dark and light", () => {
  for (const l of LOOKS) {
    const d = L.dimOf(l.dark);
    assert.equal(L.dimOf(l.dark), d, "made once a look");
    assert.deepEqual(Object.keys(d), [...TOKENS]);
    assert.ok(L.hsl(d.ground)[2] > L.hsl(l.dark.ground)[2] || l.dark.ground === "#000000" && d.ground !== "#000000" || L.hsl(d.ground)[2] >= L.hsl(l.dark.ground)[2], `${l.key}: dim is lighter than dark`);
    assert.ok(L.hsl(d.ground)[2] < L.hsl(l.light.ground)[2], `${l.key}: dim is darker than light`);
    assert.ok(passes(d), l.key);
  }
  const m = L.dimOf(L.lookOf("muster").dark);
  assert.ok(Math.abs(L.hsl(m.ground)[2] - (L.hsl("#17191c")[2] + 0.075)) < 0.01, "7.5 points lighter");
  assert.ok(Math.abs(L.hsl(m.ground)[0] - L.hsl("#17191c")[0]) < 3, "the hue kept");
});

test("the contrast maths is the style gate's", () => {
  assert.equal(ratio("#ffffff", "#000000").toFixed(2), "21.00");
  for (let i = 0; i < 50; i++) {
    const a = hex(), b = hex(), rgb = (h) => [1, 3, 5].map((j) => parseInt(h.slice(j, j + 2), 16));
    assert.ok(Math.abs(ratio(a, b) - contrast(rgb(a), rgb(b))) < 1e-9);
  }
  const rows = check(LOOKS[0].dark);
  assert.equal(rows.length, 17);
  assert.deepEqual(Object.keys(rows[0]), ["a", "b", "ratio", "need", "ok"]);
  assert.equal(check(LOOKS[0].dark, { hc: true }).find((p) => p.a === "focus").need, 4.5);
  assert.equal(check(LOOKS[0].dark, { hc: true }).find((p) => p.a === "ink").need, 7);
});

test("each look and ground has a row of 8 to 12 ready accents, each set passing every pair, made the same way every time", async () => {
  const again = await import("../site/looks.js?again");
  let n = 0;
  for (const l of LOOKS) for (const g of L.TONES) {
    const row = ACCENTS(l.key, g), set = L.tonesOf(l, g);
    assert.ok(row.length >= 8 && row.length <= 12, `${l.key} ${g}: ${row.length}`);
    assert.equal(new Set(row.map((a) => a.accent)).size, row.length, "no two the same");
    for (const a of row) {
      assert.ok(passes(a.tokens), `${l.key} ${g} ${a.name}`);
      assert.equal(a.tokens.accent, a.accent);
      for (const k of ["ground", "surface", "raised", "ink", "muted", "focus", "danger", "success", "line"]) assert.equal(a.tokens[k], set[k], `${a.name} keeps the look's ${k}`);
    }
    assert.deepEqual(JSON.stringify(again.ACCENTS(l.key, g)), JSON.stringify(row), "a fresh module makes the same row");
    n += row.length;
  }
  assert.ok(n >= 21 * 3 * 8);
  // the five themes draw from the brighter row (ruling 167.5), the Classic looks from the pigments
  assert.equal(L.SIGNALS.length, 8);
  assert.deepEqual(ACCENTS("muster", "dark").map((a) => a.name), L.SIGNALS.map((s) => s[0]));
  assert.deepEqual(ACCENTS("tent", "dark").map((a) => a.name).slice(0, 2), ["Seal red", "Rust"]);
});

test("the accent readout: ratios against the three grounds, the nearest readable colour of the same hue, black or white on it", () => {
  const t = L.lookOf("muster").dark;
  const bad = L.accentReadout(t, "#203040");
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.ratios.map(([k]) => k), ["ground", "surface", "raised"]);
  assert.deepEqual(bad.bad, ["ground", "surface", "raised"]);
  for (const k of ["ground", "surface", "raised"]) assert.ok(ratio(bad.nearest, t[k]) >= 4.5, `nearest on ${k}`);
  assert.ok(Math.abs(L.hsl(bad.nearest)[0] - L.hsl("#203040")[0]) < 4, "the same hue");
  const good = L.accentReadout(t, "#5fd4b8");
  assert.equal(good.ok, true);
  assert.equal(good.nearest, "#5fd4b8");
  for (let i = 0; i < 60; i++) {
    const a = hex(), w = L.withAccent(t, a);
    assert.ok(passes(w), `${a}: the nearest passes every pair`);
    assert.ok(ratio(w.accentInk, w.accent) >= 4.5, "black or white on it reaches 4.5 to 1");
  }
  assert.equal(L.withAccent(t, "#203040", { keep: true }).accent, "#203040", "Keep mine anyway keeps it as asked");
});

test("presets are data: each fills tone, accent, density, corners and text size, and every one passes", () => {
  for (const l of L.lookGroup("new")) l.presets.forEach((p, i) => {
    const r = L.presetOf(l.key, i, { layout: "tabs" });
    assert.equal(L.normalise(r).ok, true);
    assert.deepEqual([r.ground, r.density, r.radius, r.scale, r.layout], [p.tone, p.density, p.radius, p.scale, "tabs"], `${l.key} ${p.name}`);
    assert.ok(passes(r.tokens), `${l.key} ${p.name} passes`);
    if (p.hue) assert.ok(Math.abs(L.hsl(r.tokens.accent)[0] - p.hue[0]) < 6, `${p.name}: its hue`);
  });
  const night = L.presetOf("muster", 1);
  assert.deepEqual([night.name, night.ground, night.density], ["Muster Hall, Night post", "dim", "compact"]);
  assert.equal(L.presetOf("muster", 2).radius, "round");
  assert.equal(L.presetOf("common", 2).scale, 110);
  assert.equal(L.presetOf("watchfire", 0).density, "compact", "Watch Fire's first preset is compact");
});

test("the fix mends one pair or every pair, keeps the hue, and always ends readable", () => {
  const broken = { ...LOOKS[0].dark, muted: "#4a5a70" };
  assert.equal(passes(broken), false);
  const one = fixPair(broken, "muted", "surface");
  assert.ok(ratio(one.muted, one.surface) >= 4.5);
  assert.equal(broken.muted, "#4a5a70", "the given set is not changed");
  assert.ok(Math.abs(L.hsl(one.muted)[0] - L.hsl("#4a5a70")[0]) < 4, "the hue is kept");
  assert.ok(passes(fixAll(broken)));
  for (let i = 0; i < 150; i++) {
    const t = randomSet();
    assert.ok(passes(fixAll(t)), `fixAll ${JSON.stringify(t)}`);
    assert.ok(passes(fixAll(t, { hc: true }), true), `fixAll at the high bar ${JSON.stringify(t)}`);
  }
  assert.deepEqual(fixAll(LOOKS[3].light), { ...LOOKS[3].light }, "a passing set is left as it is");
});

test("building from one accent always passes, keeps the accent's hue, and puts black or white on it", () => {
  for (const g of ["light", "dark"]) for (let i = 0; i < 300; i++) {
    const a = hex(), t = fromAccent(a, g);
    assert.ok(passes(t), `${a} ${g}`);
    assert.ok(["#000000", "#ffffff"].includes(t.accentInk) || ratio(t.accentInk, t.accent) >= 4.5);
    assert.equal(L.lookOf("nope").key, "muster");
  }
  assert.ok(L.hsl(fromAccent("#2e6bd1", "dark").ground)[2] < 0.2, "dark ground for dark");
  assert.ok(L.hsl(fromAccent("#2e6bd1", "light").ground)[2] > 0.8, "light ground for light");
});

test("the default record is Muster Hall dark, Hall and Rooms, cozy, the theme's corners, 100 per cent (ruling 167.3)", () => {
  assert.deepEqual(defaultRecord(), { format: "overture-look", version: 2, name: "Muster Hall", base: "muster", layout: "hall", ground: "dark", highContrast: false, motion: "system", density: "cozy", radius: "look", scale: 100, panel: "show", icons: "emblem", tokens: { ...L.lookOf("muster").dark } });
  assert.notEqual(defaultRecord().tokens, defaultRecord().tokens, "a fresh copy each time");
  assert.deepEqual(L.warTent(), { ...defaultRecord(), name: "War Tent", base: "tent", layout: "split", tokens: { ...LOOKS[0].dark } }, "Go back to War Tent: War Tent with Split Desk");
  assert.deepEqual(L.LAYOUTS.slice(5).map((l) => l[0]), ["hall", "grid", "pins"]);
});

test("record version 2: version 1 reads with the defaults, wrong words take theirs, and the mend falls back in three steps", () => {
  const v1 = { format: "overture-look", version: 1, name: "Mine", base: "seal", layout: "rail", ground: "light", highContrast: true, motion: "reduced", tokens: { ...L.lookOf("seal").light } };
  const n = L.normalise(v1);
  assert.equal(n.ok, true);
  assert.deepEqual(n.record, { ...v1, version: 2, density: "cozy", radius: "look", scale: 100, panel: "show", icons: "emblem", tokens: v1.tokens }, "a kept look is exactly what it was, read as version 2");
  const v2 = { ...n.record, ground: "dim", density: "compact", radius: "soft", scale: 125, panel: "hide" };
  assert.deepEqual(L.normalise(v2).record, v2);
  const odd = L.normalise({ ...v2, density: "tight", radius: 3, scale: "150", panel: "left", ground: "dusk", layout: "orbit" }).record;
  assert.deepEqual([odd.density, odd.radius, odd.scale, odd.panel, odd.ground, odd.layout], ["cozy", "look", 100, "show", "dark", "hall"], "a wrong word takes its default; the record is kept");
  assert.equal(L.normalise({ ...v2, version: 3 }).ok, false, "a newer record is not read");
  // the mend
  assert.deepEqual(L.mend(null), { record: defaultRecord(), how: "none" });
  assert.deepEqual(L.mend(v1), { record: n.record, how: "kept" });
  const broken = { ...v2, tokens: { ...v2.tokens, ink: "red" } };
  assert.deepEqual(L.mend(broken, v1), { record: n.record, how: "prev" }, "the last good copy");
  const own = L.mend(broken);
  assert.equal(own.how, "own");
  assert.equal(own.record.base, "seal");
  assert.deepEqual(own.record.tokens, { ...L.lookOf("seal")[L.lookOf("seal").home] }, "the theme's own colours on its home tone");
  assert.deepEqual([own.record.layout, own.record.density, own.record.scale], ["rail", "compact", 125], "its readable words kept");
  assert.equal(L.mend("junk").record.base, "muster");
});

test("My themes: three slots, each a whole record or empty; a slot that cannot be read is dropped alone", async () => {
  const one = L.presetOf("gallery", 1), slots = L.normaliseSlots({ format: "overture-mylooks", slots: [one, { junk: 1 }, L.warTent(), L.warTent()] });
  assert.equal(slots.length, 3);
  assert.deepEqual(slots.map((s) => s?.base ?? null), ["gallery", null, "tent"]);
  assert.deepEqual(L.normaliseSlots(null), [null, null, null]);
  const kept = {}, shell = { prefs: { get: async (k) => kept[k] ?? null, set: async (k, v) => { kept[k] = structuredClone(v); } } };
  assert.deepEqual(await L.loadMyLooks(shell), [null, null, null]);
  assert.equal(await L.saveMyLooks([null, one], shell), true);
  assert.deepEqual(kept.mylooks, { format: "overture-mylooks", version: 1, slots: [null, one, null] });
  assert.deepEqual(await L.loadMyLooks(shell), [null, one, null]);
  assert.equal(await L.saveMyLooks([one], {}), false, "nothing keeps them on the website");
});

test("a theme file is data only: eleven hex colours and fixed words, 2 KB at most, unknown fields dropped", () => {
  const rec = { ...defaultRecord(), name: "Mine", base: "seal", layout: "rail", ground: "system", highContrast: true, motion: "reduced" };
  const back = readTheme(writeTheme(rec));
  assert.equal(back.ok, true);
  assert.deepEqual(back.record, rec, "export then import gives the identical record");
  const theme = (o) => JSON.stringify({ ...defaultRecord(), ...o });
  assert.equal(readTheme("{").ok, false);
  assert.equal(readTheme(42).ok, false);
  assert.equal(readTheme("[]").ok, false);
  assert.equal(readTheme(theme({ format: "css" })).ok, false);
  assert.equal(readTheme(theme({ version: 3 })).ok, false);
  assert.equal(readTheme(theme({ version: 1 })).ok, true, "a theme file made before the update opens as it did");
  assert.match(readTheme(theme({ tokens: { ...LOOKS[0].dark, ink: "red" } })).why, /Ink/);
  assert.match(readTheme(theme({ tokens: { ...LOOKS[0].dark, line: "#abc" } })).why, /Line/);
  assert.equal(readTheme(theme({ tokens: { ...LOOKS[0].dark, focus: undefined } })).ok, false);
  assert.equal(readTheme(theme({ tokens: { ...LOOKS[0].dark, ink: "url(x)" } })).ok, false);
  const big = theme({ name: "x".repeat(2100) });
  assert.match(readTheme(big).why, /2 KB/);
  const odd = readTheme(JSON.stringify({ ...defaultRecord(), layout: "map", ground: "dusk", motion: "spin", base: "elsewhere", highContrast: "yes", css: "body{}", font: "x.woff2", tokens: { ...LOOKS[0].dark, ACCENT: "#000000", extra: "#ffffff" } }));
  assert.equal(odd.ok, true);
  assert.deepEqual(Object.keys(odd.record), ["format", "version", "name", "base", "layout", "ground", "highContrast", "motion", "density", "radius", "scale", "panel", "icons", "tokens"]);
  assert.deepEqual(Object.keys(odd.record.tokens), [...TOKENS]);
  assert.equal(odd.record.layout, "hall", "an unknown layout is kept as Hall and Rooms");
  assert.equal(odd.record.ground, "dark");
  assert.equal(odd.record.motion, "system");
  assert.equal(odd.record.base, "muster");
  assert.equal(odd.record.highContrast, false);
  const proto = readTheme(`{"format":"overture-look","version":1,"__proto__":{"polluted":true},"constructor":{"x":1},"tokens":${JSON.stringify(LOOKS[0].dark)}}`);
  assert.equal(proto.ok, true);
  assert.equal({}.polluted, undefined);
  assert.equal(proto.record.polluted, undefined);
  assert.equal(Object.hasOwn(proto.record, "constructor"), false);
  assert.equal(readTheme(theme({ name: "<b>\u0007Hi" })).record.name, "bHi");
  assert.equal(readTheme(theme({ name: 5 })).record.name, "My look");
  assert.equal(readTheme(theme({ tokens: { ...LOOKS[0].dark, ink: "#ABCDEF" } })).record.tokens.ink, "#abcdef");
});

/** A root element as the page has it: a style that keeps custom properties, and a dataset. */
const fakeRoot = () => { const props = new Map(); return { props, dataset: {}, style: { setProperty: (k, v) => props.set(k, v), removeProperty: (k) => props.delete(k) } }; };

test("applyLook sets the eleven, the front page's names, the type and the shape, and the root's words", () => {
  const root = fakeRoot(), r = applyLook(L.warTent(), root, {});
  const p = Object.fromEntries(root.props);
  assert.equal(p["--ground"], "#1b2c43");
  assert.equal(p["--accent-ink"], "#0f1a2a");
  assert.equal(p["--bg"], "#22364f", "front.css's page is War Tent's surface: today's Home");
  assert.equal(p["--deep"], "#1b2c43");
  assert.equal(p["--raised"], "#2b4263");
  assert.equal(p["--soft"], "#cfd6de");
  assert.equal(p["--brass"], "#d3dbe4");
  assert.equal(p["--brass-ink"], "#0f1a2a");
  assert.equal(p["--line"], "#4a6183");
  assert.equal(p["--r"], "6px");
  assert.match(p["--display"], /Tent Roman/);
  assert.equal(p["--dur"], ".15s");
  assert.deepEqual(root.dataset, { look: "tent", layout: "split", ground: "dark", contrast: "normal", motion: "full", density: "cozy", radius: "look", panel: "show", icons: "emblem" });
  assert.equal(p["--scale"], "1");
  assert.equal(p["font-size"], "100%");
  assert.equal(r.hc, false);

  const reduced = applyLook({ ...L.warTent(), motion: "reduced" }, fakeRoot(), {});
  assert.equal(reduced.reduced, true);
  const sysLess = fakeRoot();
  applyLook(L.warTent(), sysLess, { less: true });
  assert.equal(sysLess.props.get("--dur"), "0s", "the system's reduced motion is honoured");
  assert.equal(sysLess.dataset.motion, "reduced");

  const more = fakeRoot(), weak = { ...L.warTent(), tokens: { ...LOOKS[0].dark, muted: "#7d8a99" } };
  applyLook(weak, more, { more: true });
  assert.equal(more.dataset.contrast, "more");
  const lifted = Object.fromEntries(TOKENS.map((k) => [k, more.props.get("--" + k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()))]));
  assert.ok(passes(lifted, true), "prefers-contrast: more lifts every text pair to 7 to 1");
  assert.equal(more.props.get("--bw"), "2px");

  const forced = fakeRoot();
  applyLook(L.warTent(), forced, {});
  applyLook(L.warTent(), forced, { forced: true });
  for (const k of ["--ground", "--bg", "--brass", "--ink"]) assert.equal(forced.props.has(k), false, `${k} stands down under forced colours`);
  assert.ok(forced.props.has("--r"), "shape stays");

  const sys = { ...L.warTent(), ground: "system" };
  const day = fakeRoot();
  applyLook(sys, day, { dark: false });
  assert.equal(day.dataset.ground, "light");
  assert.equal(day.props.get("--ground"), LOOKS[0].light.ground, "follow the system: the look's light colours by day");
  const night = fakeRoot();
  applyLook(sys, night, { dark: true });
  assert.equal(night.props.get("--ground"), LOOKS[0].dark.ground);
  const layout = fakeRoot();
  applyLook({ ...L.warTent(), layout: "nowhere" }, layout, {});
  assert.equal(layout.dataset.layout, "hall");

  // the player's controls (plan 5.2): corners, text size, density, the side panel, and the Dim tone
  const mine = fakeRoot();
  applyLook({ ...L.warTent(), radius: "round", scale: 125, density: "compact", panel: "hide" }, mine, {});
  assert.equal(mine.props.get("--r"), "14px", "corners override the look's own");
  assert.equal(mine.props.get("--scale"), "1.25");
  assert.equal(mine.props.get("font-size"), "125%");
  assert.deepEqual([mine.dataset.density, mine.dataset.radius, mine.dataset.panel], ["compact", "round", "hide"]);
  const touch = fakeRoot();
  applyLook({ ...L.warTent(), density: "compact" }, touch, { coarse: true });
  assert.equal(touch.dataset.density, "cozy", "on a touch screen the launcher draws cozy (ruling 167.7)");
  const common = fakeRoot();
  applyLook({ ...L.presetRecord("common", "dark"), scale: 150 }, common, {});
  assert.equal(common.props.get("font-size"), "160.5%", "Common Room's own step, times the player's");
  const dim = fakeRoot();
  applyLook(L.presetRecord("muster", "dim"), dim, {});
  assert.equal(dim.dataset.ground, "dim");
  assert.equal(dim.props.get("--ground"), L.dimOf(L.lookOf("muster").dark).ground);
  assert.equal(dim.props.get("color-scheme"), "dark");
});

test("the record is kept through prefs; with no prefs it is the default, kept nowhere", async () => {
  const kept = {}, calls = [];
  const shell = { prefs: { get: async (k) => { calls.push(`get ${k}`); return kept[k] ?? null; }, set: async (k, v) => { calls.push(`set ${k}`); kept[k] = structuredClone(v); } } };
  assert.deepEqual(await loadLook(shell), defaultRecord(), "nothing kept yet");
  const rec = { ...defaultRecord(), base: "harvest", layout: "tiles", ground: "light", tokens: { ...L.lookOf("harvest").light } };
  assert.equal(await saveLook(rec, shell), true);
  assert.deepEqual(await loadLook(shell), rec);
  assert.deepEqual(calls, ["get look", "set look", "get look"]);
  kept.look = { format: "overture-look", tokens: "broken" };
  assert.deepEqual(await loadLook(shell), defaultRecord(), "a broken record gives the default");
  assert.equal(await saveLook({ junk: true }, shell), false, "only a whole record is kept");
  assert.deepEqual(await loadLook({}), defaultRecord());
  assert.deepEqual(await loadLook(undefined), defaultRecord());
  assert.equal(await saveLook(rec, {}), false);
  assert.deepEqual(await loadLook({ prefs: { get: async () => { throw new Error("gone"); } } }), defaultRecord());
  assert.equal(await saveLook(rec, { prefs: { get: async () => null, set: async () => { throw new Error("full"); } } }), false);
});

test("the website keeps its one look: startLook does nothing without prefs", async () => {
  let touched = 0;
  const host = { document: { get head() { touched++; return null; }, get documentElement() { touched++; return null; } }, addEventListener: () => touched++, matchMedia: () => { touched++; return { matches: false }; } };
  assert.equal(await startLook(host), null);
  assert.equal(await startLook({ bridge: { info: async () => ({}) } }), null, "the web's bridge has no prefs");
  assert.equal(touched, 0, "nothing on the page is touched");
});

test("Home paints the kept look first and its Settings place holds Look and layout; nothing on the website links settings", () => {
  const js = readFileSync(at("site/home.js"), "utf8"), html = readFileSync(at("site/home.html"), "utf8");
  assert.match(js, /import \{ startLook \} from "\.\/looks\.js";/);
  assert.ok(js.indexOf("startLook();") < js.indexOf("guard();"), "the look before anything else");
  assert.match(readFileSync(at("site/places.js"), "utf8"), /import\("\.\/settings\.js"\)/);
  assert.match(html, /<section id="p-settings"[^>]*data-place="settings"[^>]*hidden>/, "the Settings place, shown only in the app's launcher");
  assert.match(html, /<div id="look"><\/div>/);
  for (const f of ["site/index.html", "site/main.js", "site/front.css"]) assert.doesNotMatch(readFileSync(at(f), "utf8"), /looks\.(js|css)|settings\.js/, `${f} stays as it is`);
});

/* ---- Look and layout, on a fake page ---- */
function fakeDoc() {
  class E {
    constructor(tag) { Object.assign(this, { tag, attrs: {}, kids: [], on: {}, hidden: false, own: "", value: "", checked: false, dataset: {}, props: new Map() }); this.style = { setProperty: (k, v) => this.props.set(k, v), removeProperty: (k) => this.props.delete(k) }; this.ownerDocument = doc; }
    setAttribute(k, v) { this.attrs[k] = v; if (k === "hidden") this.hidden = true; if (k === "value") this.value = v; }
    getAttribute(k) { return this.attrs[k] ?? null; }
    append(...xs) { this.kids.push(...xs); }
    replaceChildren(...xs) { this.kids = xs; }
    addEventListener(t, f) { (this.on[t] ||= []).push(f); }
    focus() { doc.activeElement = this; }
    set textContent(t) { this.own = t; this.kids = []; }
    get textContent() { return this.own + this.kids.map((k) => k.textContent).join(""); }
  }
  const doc = { activeElement: null, defaultView: null, createElement: (t) => new E(t), createTextNode: (t) => ({ textContent: t }) };
  return doc;
}
const all = (e) => (e.kids ? [e, ...e.kids.flatMap(all)] : []);
const byId = (host, id) => all(host).find((e) => e.attrs?.id === id);
const fire = async (e, type) => { for (const f of e.on[type] || []) await f({ target: e }); };
const buttons = (host, words) => all(host).filter((e) => e.tag === "button" && e.textContent === words);

test("Look and layout: twenty-one looks, four tones, an accent row, eleven colours, eight layouts, and Clear for itself", async () => {
  const doc = fakeDoc(), host = doc.createElement("div"), seen = [];
  const shell = { prefs: { get: async () => null, set: async (k, v) => seen.push(["set", k, v]) } };
  const view = settingsView(host, { record: L.warTent(), shell, sys: {}, delay: 0, onChange: (r) => seen.push(["change", r]) });
  const radios = (name) => all(host).filter((e) => e.tag === "input" && e.attrs.name === name);
  assert.equal(radios("lk-look").length, 21);
  assert.deepEqual(radios("lk-ground").map((r) => r.attrs.value), ["dark", "dim", "light", "system"]);
  assert.deepEqual(radios("lk-layout").map((r) => r.attrs.value), ["split", "rail", "ledger", "tabs", "tiles", "hall", "grid", "pins"]);
  assert.deepEqual(all(host).filter((e) => e.tag === "label" && e.attrs.for?.startsWith("lk-layout-")).map((l) => l.textContent), ["Split Desk", "Side Rail", "Quartermaster's Ledger", "Banner Row", "Trunk of Tiles", "Hall and Rooms", "Gallery Wall", `Pin Board${L.LATER_LAYOUTS.pins}`], "the theme's own three first");
  // a layout the launcher does not draw yet is greyed, with its reason, never a choice that does nothing (beta-2 review, launcher 4)
  const pins = radios("lk-layout").find((r) => r.attrs.value === "pins");
  assert.equal(pins.attrs.disabled, "");
  assert.equal(pins.attrs["aria-describedby"], "lk-later-pins");
  assert.ok(radios("lk-layout").filter((r) => r.attrs.value !== "pins").every((r) => r.attrs.disabled === undefined));
  assert.equal(all(host).filter((e) => e.attrs.type === "color" && e.attrs.id !== "lk-any").length, 11);
  for (const k of TOKENS) assert.ok(all(host).some((e) => e.tag === "label" && e.attrs.for === `lk-x-${k}`), `${k} has a label`);
  assert.equal(host.props.get("--ground"), L.lookOf("clear").dark.ground, "this place draws in Clear, on the look's own ground (War Tent is dark)");
  assert.equal(host.dataset.look, "clear");
  assert.equal(radios("lk-look").find((r) => r.checked).attrs.value, "tent");
  assert.equal(radios("lk-layout").find((r) => r.checked).attrs.value, "split");
  const accents = all(host).filter((e) => e.attrs.class === "lk-accent");
  assert.ok(accents.length >= 8 && accents.length <= 12);
  assert.equal(byId(host, "lk-sum").textContent, "All 17 pairs pass.");
  assert.ok(all(host).some((e) => e.attrs.role === "status" && e.attrs["aria-live"] === "polite"));

  // a look
  const seal = radios("lk-look").find((r) => r.attrs.value === "seal");
  seal.checked = true;
  await fire(seal, "change");
  await view.flush();
  assert.equal(view.state().base, "seal");
  assert.equal(view.state().ground, "dark", "the ground stays");
  assert.deepEqual(view.state().tokens, { ...L.lookOf("seal").dark });
  assert.equal(seen.filter((s) => s[0] === "change").length, 1);
  assert.deepEqual(seen.find((s) => s[0] === "set").slice(0, 2), ["set", "look"]);

  // a ready accent
  const pick = all(host).filter((e) => e.attrs.class === "lk-accent")[4];
  await fire(pick, "click");
  assert.equal(view.state().tokens.accent, ACCENTS("seal", "dark")[4].accent);
  assert.equal(all(host).filter((e) => e.attrs.class === "lk-accent")[4].attrs["aria-pressed"], "true");

  // a hex that fails: the standing warning, Fail with a mark and a word, and Fix
  const muted = byId(host, "lk-x-muted");
  muted.value = "#3a2022";
  await fire(muted, "input");
  assert.equal(view.state().tokens.muted, "#3a2022");
  assert.equal(view.state().name, "My look");
  const warn = all(host).find((e) => e.attrs.class === "lk-warn");
  assert.equal(warn.hidden, false);
  assert.match(warn.textContent, /This theme is hard to read\. Muted ink on ground is \d\.\d to 1\. It needs 4\.5 to 1\./);
  const status = all(host).find((e) => e.attrs.role === "status");
  assert.match(status.textContent, /This theme is hard to read\./, "a pair that breaks is said, not only drawn");
  assert.match(byId(host, "lk-sum").textContent, /^3 of 17 pairs fail\.$/);
  const fails = all(host).filter((e) => e.attrs.class === "lk-no");
  assert.equal(fails.length, 3);
  assert.ok(fails.every((r) => /✕ Fail/.test(r.textContent)));
  const fix = all(host).find((e) => e.attrs["aria-label"] === "Fix muted ink on surface");
  assert.ok(fix);
  await fire(fix, "click");
  assert.ok(ratio(view.state().tokens.muted, view.state().tokens.surface) >= 4.5);
  muted.value = "#zzzzzz";
  await fire(muted, "input");
  assert.notEqual(view.state().tokens.muted, "#zzzzzz", "a half-typed hex is not taken");
  await fire(buttons(host, "Fix every failing pair")[1], "click");
  assert.equal(byId(host, "lk-sum").textContent, "All 17 pairs pass.");
  assert.equal(warn.hidden, true);

  // build from the accent, high contrast, motion, layout
  await fire(buttons(host, "Build the rest from one accent")[0], "click");
  assert.ok(passes(view.state().tokens));
  const hc = byId(host, "lk-hc");
  hc.checked = true;
  await fire(hc, "change");
  assert.equal(view.state().highContrast, true);
  assert.ok(passes(view.state().tokens, true));
  assert.equal(byId(host, "lk-sum").textContent, "All 17 pairs pass at the high-contrast bar.");
  assert.equal(host.dataset.contrast, "more", "the place itself is raised with high contrast, still in Clear");
  assert.equal(host.dataset.look, "clear");
  assert.ok(passes(Object.fromEntries(TOKENS.map((k) => [k, host.props.get(`--${k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())}`)])), true), "its own colours pass the high bar");
  const still = byId(host, "lk-still");
  still.checked = true;
  await fire(still, "change");
  assert.equal(view.state().motion, "reduced");
  const ledger = radios("lk-layout").find((r) => r.attrs.value === "ledger");
  ledger.checked = true;
  await fire(ledger, "change");
  assert.equal(view.state().layout, "ledger");
  assert.equal(status.textContent, "Quartermaster's Ledger. The places and their order stay the same.", "the layout picked is said");

  // back to the preset
  await fire(buttons(host, "Back to the preset")[0], "click");
  assert.equal(view.state().base, "seal");
  assert.deepEqual(view.state().tokens, fixAll(L.lookOf("seal").dark, { hc: true }), "the look's own colours, raised while high contrast is on");
  assert.equal(view.state().layout, "ledger", "the layout stays");
  await view.flush();
  const last = seen.filter((s) => s[0] === "set").at(-1)[2];
  assert.deepEqual(last, view.state(), "each change is kept whole");

  // follow the system
  const sys = radios("lk-ground").find((r) => r.attrs.value === "system");
  sys.checked = true;
  await fire(sys, "change");
  assert.equal(view.state().ground, "system");
});

test("Look and layout: a change made before the kept record is read is not undone by it", async () => {
  const doc = fakeDoc(), host = doc.createElement("div"), sets = [];
  let give;
  const late = new Promise((ok) => { give = ok; });
  const shell = { prefs: { get: () => late, set: async (k, v) => sets.push(v) } };
  const view = settingsView(host, { shell, sys: {}, delay: 0 });
  const trunk = all(host).find((e) => e.tag === "input" && e.attrs.name === "lk-look" && e.attrs.value === "trunk");
  trunk.checked = true;
  await fire(trunk, "change");
  give(L.presetRecord("cipher", "light"));
  await late; await new Promise((ok) => setTimeout(ok, 0));
  assert.equal(view.state().base, "trunk", "the player's choice stands");
  await view.flush();
  assert.equal(sets.at(-1).base, "trunk", "and it is what is kept");
});

test("p68: Settings in five parts under a sticky index; a link moves the focus to its part and never the page's address", async () => {
  const doc = fakeDoc(), host = doc.createElement("div"), sound = doc.createElement("div");
  sound.attrs.id = "sound";
  settingsView(host, { record: defaultRecord(), shell: null, sys: {}, delay: 0, sound });
  const index = all(host).find((e) => e.tag === "nav");
  assert.equal(index.attrs.class, "lk-index");
  const links = all(index).filter((e) => e.tag === "a");
  assert.deepEqual(links.map((a) => a.textContent), ["Look", "Layout", "Colours", "Words and look", "Sound and motion"]);
  const parts = all(host).filter((e) => e.tag === "section" && e.attrs.class === "lk-part");
  assert.deepEqual(parts.map((p) => p.attrs.id), links.map((a) => a.attrs.href.slice(1)));
  assert.ok(parts[0].kids.some((k) => k.attrs?.class === "lk-looks"), "the looks under Look");
  assert.ok(all(parts[2]).some((e) => e.attrs?.id === "lk-sum"), "the contrast check under Colours");
  assert.ok(parts[4].kids.includes(sound), "the launcher's Sounds box moved into Sound and motion");
  assert.ok(all(parts[4]).some((e) => e.attrs?.id === "lk-hc"));
  assert.equal(parts[3].hidden, true, "Words and look only with the test skins");
  assert.equal(all(index).find((e) => e.tag === "li" && e.kids.includes(links[3])).hidden, true, "and so is its link");
  let stopped = 0;
  for (const f of links[2].on.click) f({ preventDefault: () => stopped++ });
  assert.equal(stopped, 1);
  assert.equal(doc.activeElement, parts[2].kids[0], "the focus lands on the part's heading");
  assert.deepEqual(links.map((a) => a.attrs["aria-current"]), ["false", "false", "true", "false", "false"]);
});

test("Look and layout imports a theme file, refuses a bad one, and exports through the bridge's saves", async () => {
  const doc = fakeDoc(), host = doc.createElement("div"), wrote = [];
  const page = { saves: { write: async (kind, name, data) => { wrote.push([kind, name, data]); return { id: `${kind}/${name}.json` }; } } };
  const view = settingsView(host, { record: defaultRecord(), shell: null, bridge: page, sys: { dark: true }, delay: 0 });
  assert.equal(host.props.get("--ground"), L.lookOf("clear").dark.ground, "Clear, on the system's dark ground");
  const input = byId(host, "lk-file"), status = all(host).find((e) => e.attrs.role === "status");
  const theme = { ...defaultRecord(), name: "Night march", base: "stones", layout: "rail", tokens: { ...L.lookOf("stones").dark, ink: "#30332d" } };
  input.files = [{ size: 900, text: async () => JSON.stringify(theme) }];
  await fire(input, "change");
  assert.equal(view.state().name, "Night march");
  assert.equal(view.state().base, "stones");
  assert.match(status.textContent, /Imported Night march\. 3 pairs fail the contrast check; Fix mends them\./);
  assert.match(status.textContent, /cannot keep your look yet/, "no prefs: said once, plainly");
  input.files = [{ size: 5000, text: async () => "{}" }];
  await fire(input, "change");
  assert.match(status.textContent, /too large/);
  input.files = [{ size: 40, text: async () => "not json" }];
  await fire(input, "change");
  assert.match(status.textContent, /^Not imported\. That is not a theme file/);
  assert.equal(view.state().name, "Night march", "a bad file changes nothing");

  await fire(buttons(host, "Export this theme")[0], "click");
  assert.equal(wrote.length, 1);
  assert.equal(wrote[0][0], "theme");
  assert.equal(wrote[0][1], "overture-look-night-march");
  assert.deepEqual(readTheme(JSON.stringify(wrote[0][2])).record, view.state(), "the file reads back as the same record");
  page.saves.write = async () => { throw new Error("refused"); };
  await fire(buttons(host, "Export this theme")[0], "click");
  const out = all(host).find((e) => e.tag === "textarea");
  assert.equal(out.hidden, false);
  assert.deepEqual(readTheme(out.value).record, view.state(), "refused: the text is shown to copy");
});

test("the gate's own words: looks.js and settings.js touch nothing when imported, and write no markup", () => {
  for (const f of ["site/looks.js", "site/settings.js"]) {
    const t = readFileSync(at(f), "utf8");
    assert.doesNotMatch(t, /innerHTML|insertAdjacentHTML|document\.write|\beval\(/);
    assert.doesNotMatch(t, /\r/);
  }
});

test("the launcher gate in tools/check.mjs passes every look, ground and accent", async () => {
  const { looksGate } = await import("../tools/check.mjs");
  const v = await looksGate(fileURLToPath(new URL("..", import.meta.url)));
  assert.deepEqual(v.bad, []);
  assert.ok(v.note.some((n) => /21 looks on 3 tones and \d+ ready accents checked on all 17 pairs/.test(n)));
});

test("Look and layout, the themes plan: the five then Classic, presets, the new controls, the accent readout, My themes", async () => {
  const doc = fakeDoc(), host = doc.createElement("div"), sets = [];
  const kept = {}, shell = { prefs: { get: async (k) => kept[k] ?? null, set: async (k, v) => { sets.push(k); kept[k] = structuredClone(v); } } };
  const view = settingsView(host, { record: defaultRecord(), shell, sys: {}, delay: 0 });
  await new Promise((ok) => setTimeout(ok, 0));
  const radios = (name) => all(host).filter((e) => e.tag === "input" && e.attrs.name === name);
  const pick = async (name, v) => { const r = radios(name).find((x) => String(x.attrs.value) === String(v)); r.checked = true; await fire(r, "change"); };
  const status = () => all(host).find((e) => e.attrs.role === "status").textContent;
  // the picker: Themes (the five), then Classic (folded while the look is a new one)
  const looks = all(host).find((e) => e.attrs.class === "lk-looks");
  const groups = looks.kids.filter((k) => /lk-group/.test(k.attrs?.class || ""));
  assert.deepEqual(groups.map((g) => g.tag), ["div", "details"]);
  assert.deepEqual(all(groups[0]).filter((e) => e.attrs?.name === "lk-look").map((r) => r.attrs.value), ["muster", "gallery", "watchfire", "common", "faircopy"]);
  assert.equal(all(groups[1]).filter((e) => e.attrs?.name === "lk-look").length, 16);
  assert.equal(groups[1].attrs.open, undefined, "Classic is folded on a first visit");
  assert.equal(radios("lk-look").find((r) => r.checked).attrs.value, "muster");
  assert.deepEqual(all(host).filter((e) => e.tag === "label" && e.attrs.for?.startsWith("lk-layout-")).slice(0, 3).map((l) => l.textContent), ["Hall and Rooms", "Side Rail", "Quartermaster's Ledger"]);
  const classicHost = fakeDoc().createElement("div");
  settingsView(classicHost, { record: L.warTent(), shell: null, sys: {}, delay: 0 });
  assert.equal(all(classicHost).find((e) => e.tag === "details").attrs.open, "", "and open when the kept look is Classic");

  // presets
  assert.deepEqual(all(host).filter((e) => e.attrs.class === "lk-btn lk-preset").map((b) => b.textContent), ["Standing orders", "Night post", "Open doors"]);
  await fire(buttons(host, "Night post")[0], "click");
  assert.deepEqual([view.state().ground, view.state().density, view.state().name], ["dim", "compact", "Muster Hall, Night post"]);
  assert.equal(radios("lk-ground").find((r) => r.checked).attrs.value, "dim");
  assert.equal(radios("lk-density").find((r) => r.checked).attrs.value, "compact");
  assert.ok(passes(view.state().tokens));

  // the new controls set the record's fields
  await pick("lk-radius", "slight");
  await pick("lk-scale", 150);
  await pick("lk-panel", "hide");
  await pick("lk-density", "cozy");
  assert.deepEqual([view.state().radius, view.state().scale, view.state().panel, view.state().density], ["slight", 150, "hide", "cozy"]);
  assert.match(status(), /cozy/i);
  const preview = all(host).find((e) => e.attrs.class === "lk-preview");
  assert.equal(preview.dataset.radius, "slight");
  assert.equal(preview.props.get("--r"), "4px");
  assert.equal(preview.props.get("font-size"), "150%");
  await pick("lk-ground", "light");
  assert.deepEqual(view.state().tokens, { ...L.lookOf("muster").light });
  await pick("lk-ground", "dark");

  // the accent: any colour, read out; the nearest readable first, then Keep mine anyway
  const any = byId(host, "lk-any");
  any.value = "#203040";
  await fire(any, "input");
  assert.match(byId(host, "lk-readout").textContent, /^Accent #203040 on ground \d+\.\d, surface \d+\.\d, raised \d+\.\d to 1\./);
  assert.match(byId(host, "lk-readout").textContent, /3 pairs are under 4\.5 to 1\. The nearest readable colour of the same hue is #[0-9a-f]{6}\./);
  const near = view.state().tokens.accent;
  assert.notEqual(near, "#203040", "the nearest is used first");
  assert.ok(passes(view.state().tokens));
  const use = buttons(host, `Use ${near}`)[0];
  assert.ok(use && !use.hidden);
  assert.equal(use.attrs["aria-pressed"], "true");
  await fire(buttons(host, "Keep mine anyway")[0], "click");
  assert.equal(view.state().tokens.accent, "#203040", "kept as asked");
  assert.equal(all(host).find((e) => e.attrs.class === "lk-warn").hidden, false, "and the standing warning says so");
  await fire(buttons(host, `Use ${near}`)[0], "click");
  assert.equal(view.state().tokens.accent, near);
  const ownBtn = all(host).find((e) => e.attrs.class === "lk-accent-own");
  await fire(ownBtn, "click");
  assert.equal(view.state().tokens.accent, L.lookOf("muster").dark.accent);
  assert.equal(ownBtn.attrs["aria-pressed"], "true");
  assert.deepEqual(all(host).filter((e) => e.attrs.class === "lk-accent").map((b) => b.textContent), L.SIGNALS.map((x) => x[0]), "the brighter row for a new theme");

  // My themes: keep the look under a name, then use it again
  const slotsShown = () => all(host).filter((e) => e.attrs.class === "lk-slot-name").map((e) => e.textContent);
  assert.deepEqual(slotsShown(), ["My theme 1: empty", "My theme 2: empty", "My theme 3: empty"]);
  byId(host, "lk-slot-name").value = "Late <b>watch</b>";
  await fire(all(host).find((e) => e.attrs["aria-label"] === "Keep this look as My theme 2"), "click");
  assert.deepEqual(slotsShown(), ["My theme 1: empty", "My theme 2: Late bwatchb", "My theme 3: empty"]);
  assert.equal(kept.mylooks.slots[1].scale, 150, "the whole record is kept");
  assert.match(status(), /Kept as My theme 2/);
  await pick("lk-look", "faircopy");
  assert.equal(view.state().base, "faircopy");
  assert.equal(view.state().scale, 150, "a new theme keeps the player's own settings");
  await fire(all(host).find((e) => e.attrs["aria-label"] === "Use My theme 2, Late bwatchb"), "click");
  assert.deepEqual([view.state().base, view.state().name, view.state().panel], ["muster", "Late bwatchb", "hide"]);
  await view.flush();
  assert.ok(sets.includes("look") && sets.includes("mylooks"));
});

test("the word after the update: a kept look is told it is kept; the old default gets one press back to War Tent; a new profile hears nothing", async () => {
  const mkHost = (store = new Map()) => {
    // the main column the note sits at the head of (beta-2 cold review, launcher 2: in the page's flow, never over it)
    const main = { id: "main", kids: [], prepend(x) { this.kids.unshift(x); x.parent = this; }, append(x) { this.kids.push(x); x.parent = this; } };
    const document = { body: { kids: [], append(x) { this.kids.push(x); } }, getElementById: (id) => (id === "main" ? main : null),
      createElement: (tag) => ({ tag, kids: [], attrs: {}, on: {}, setAttribute(k, v) { this.attrs[k] = v; }, append(...x) { this.kids.push(...x); }, addEventListener(t, f) { (this.on[t] ||= []).push(f); }, remove() { this.parent.kids = this.parent.kids.filter((k) => k !== this); } }) };
    return { document, main, localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, setTimeout: () => 0, store };
  };
  const barOf = (h) => h.main.kids[0];
  const words = (h) => barOf(h).kids.map((k) => k.textContent);
  const kept = mkHost();
  assert.equal(L.welcome(kept, "kept", { before: true }), "kept");
  assert.deepEqual(words(kept), ["Five new themes are in Settings. Your look is kept.", "Put away"]);
  assert.equal(barOf(kept).className, "l-note-bar", "a bar in the page, not a toast over it");
  assert.equal(kept.document.body.kids.length, 0, "nothing fixed over the page");
  assert.equal(L.welcome(kept, "kept", { before: true }), null, "once");
  assert.equal(kept.store.get(L.SEEN_KEY), "167");
  for (const f of barOf(kept).kids.at(-1).on.click) f();
  assert.equal(kept.main.kids.length, 0, "Put away takes the note away");
  let back = 0;
  const old = mkHost();
  assert.equal(L.welcome(old, "none", { before: true, onBack: () => back++ }), "none");
  assert.deepEqual(words(old), ["The launcher has a new look. The one you had, War Tent, is in Settings under Classic.", "Go back to War Tent", "Put away"]);
  for (const f of barOf(old).kids[1].on.click) f();
  assert.equal(back, 1);
  assert.equal(old.main.kids.length, 0, "answered, it goes");
  // a new profile has no old look to go back to: nothing is said, and nothing is said next time either
  const fresh = mkHost();
  assert.equal(L.welcome(fresh, "none", { before: false }), null);
  assert.equal(fresh.main.kids.length, 0);
  assert.equal(fresh.store.get(L.SEEN_KEY), "167");
  assert.equal(L.welcome(fresh, "none", { before: true }), null, "a second visit is not an earlier one");
  assert.equal(L.welcome(mkHost(), "app"), null, "nothing where nothing keeps a look");
  assert.equal(L.welcome(mkHost(), "own"), "own");
  // an earlier visit is anything this app kept in its storage, but the note's own word and the test flag
  const storeOf = (keys) => ({ length: keys.length, key: (i) => keys[i] });
  assert.equal(L.usedBefore(storeOf([])), false);
  assert.equal(L.usedBefore(storeOf([L.SEEN_KEY, "capo-test", "other-app"])), false);
  assert.equal(L.usedBefore(storeOf(["capo-launcher-layout"])), true);
  assert.equal(L.usedBefore(storeOf(["capo-game-1"])), true);
  assert.equal(L.usedBefore(null), false);
  assert.equal(L.usedBefore({ get length() { throw new Error("off"); } }), false);
});

test("Settings, Layout: every group shows its name but the one the part's heading already names (beta-2 cold review, launcher 6)", () => {
  const css = readFileSync(new URL("../site/settings.css", import.meta.url), "utf8");
  const hide = css.match(/^:is\(([^)]*)\) > legend \{ position: absolute/m)?.[1] || "";
  assert.ok(hide.includes("#lk-part-layout .lk-layouts"), "the layout list's legend repeats the part's heading");
  assert.doesNotMatch(hide, /#lk-part-layout \.lk-row\b/, "Density, Corners, Text size and Side panel keep their names");
});

test("game icons (ruling 187): emblems by default, line art kept, a version 1 record reads as emblems, and the four layers take the theme", async () => {
  assert.deepEqual(L.ICON_SETS, ["emblem", "line"]);
  const { SETS } = await import("../site/gameicons.js");
  assert.deepEqual([...SETS], [...L.ICON_SETS], "the icons' sets are the record's words");
  assert.equal(defaultRecord().icons, "emblem");
  const v1 = { format: "overture-look", version: 1, name: "Mine", base: "seal", tokens: { ...L.lookOf("seal").light } };
  assert.equal(L.normalise(v1).record.icons, "emblem", "a record from before reads as emblems");
  const line = { ...defaultRecord(), icons: "line" };
  assert.equal(L.normalise(line).record.icons, "line");
  assert.equal(L.normalise({ ...line, icons: "photo" }).record.icons, "emblem", "a wrong word takes the default");
  assert.equal(readTheme(writeTheme(line)).record.icons, "line", "kept in a theme file");
  assert.equal(L.mend(line).record.icons, "line");
  assert.equal(L.mend({ ...line, tokens: { ...line.tokens, ink: "red" } }).record.icons, "line", "kept by the mend's own step");
  assert.equal(L.resolve(line).icons, "line");
  assert.equal(L.resolve({ junk: 1 }).icons, "emblem");
  // the tones: ink, accent, focus and success, as --ic1 to --ic4; none under forced colours
  const t = L.lookOf("tent").dark;
  assert.deepEqual(L.iconTones(t), { ic1: t.ink, ic2: t.accent, ic3: t.focus, ic4: t.success });
  const p = L.properties(L.resolve(L.warTent()));
  assert.deepEqual([p["--ic1"], p["--ic2"], p["--ic3"], p["--ic4"]], [t.ink, t.accent, t.focus, t.success]);
  const forced = L.properties(L.resolve(L.warTent(), { forced: true }));
  assert.equal(Object.keys(forced).some((k) => k.startsWith("--ic")), false);
  const root = fakeRoot();
  applyLook(line, root, {});
  assert.equal(root.dataset.icons, "line");
  assert.equal(root.props.get("--ic2"), line.tokens.accent);
});

test("Settings, Layout: Game icons picks emblems or line art, and a new theme or preset keeps it", async () => {
  const doc = fakeDoc(), host = doc.createElement("div");
  const view = settingsView(host, { record: defaultRecord(), shell: null, sys: {}, delay: 0 });
  await new Promise((ok) => setTimeout(ok, 0));
  const radios = (name) => all(host).filter((e) => e.tag === "input" && e.attrs.name === name);
  const pick = async (name, v) => { const r = radios(name).find((x) => String(x.attrs.value) === String(v)); r.checked = true; await fire(r, "change"); };
  const set = all(host).find((e) => e.tag === "fieldset" && e.kids.some((k) => k.tag === "legend" && k.textContent === "Game icons"));
  assert.ok(set, "a Game icons fieldset");
  assert.ok(all(byId(host, "lk-part-layout")).includes(set), "in the Layout part");
  assert.deepEqual(all(set).filter((e) => e.tag === "label").map((l) => l.textContent), ["Emblems", "Line art"]);
  assert.ok(all(set).some((e) => e.textContent === "Two drawings of each game's icon. Both take the theme's colours."));
  assert.equal(radios("lk-icons").find((r) => r.checked).attrs.value, "emblem");
  await pick("lk-icons", "line");
  assert.equal(view.state().icons, "line");
  await pick("lk-look", "gallery");
  assert.equal(view.state().icons, "line", "a new theme keeps it");
  await fire(buttons(host, all(host).filter((e) => e.attrs.class === "lk-btn lk-preset")[1].textContent)[0], "click");
  assert.equal(view.state().icons, "line", "and a preset");
  assert.equal(radios("lk-icons").find((r) => r.checked).attrs.value, "line");
});
