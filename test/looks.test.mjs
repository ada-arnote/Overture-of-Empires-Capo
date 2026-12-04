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

test("sixteen looks: the ten of the mock-ups, exactly, and six more, each whole", () => {
  assert.equal(LOOKS.length, 16);
  assert.equal(new Set(LOOKS.map((l) => l.key)).size, 16);
  assert.equal(new Set(LOOKS.map((l) => l.name)).size, 16);
  for (const l of LOOKS) {
    for (const f of ["key", "name", "spirit", "fd", "ft", "fu", "r", "bw", "bs", "sh", "hcase", "hls", "dur", "light", "dark", "home"]) assert.ok(l[f] !== undefined, `${l.key} has ${f}`);
    for (const g of ["light", "dark"]) assert.deepEqual(Object.keys(l[g]), [...TOKENS], `${l.key} ${g} has the eleven in order`);
    for (const g of ["light", "dark"]) for (const k of TOKENS) assert.match(l[g][k], /^#[0-9a-f]{6}$/);
    for (const f of [l.fd, l.ft, l.fu]) for (const fam of f.split(",").map((x) => x.trim().replace(/"/g, ""))) assert.ok(L.FONTS.includes(fam), `${l.key}: ${fam} ships`);
    assert.doesNotMatch(l.spirit, /—/);
  }
  assert.deepEqual(LOOKS.slice(0, 10).map((l) => l.key), ["tent", "parchment", "lamp", "chart", "plate", "dispatch", "trunk", "slate", "clear", "signal"]);
  assert.equal(PLAN.length, 20);
  for (const [name, g, set] of PLAN) assert.equal(Object.values(LOOKS.find((l) => l.name === name)[g]).join(" "), set, `${name} ${g} is the plan's set`);
  assert.deepEqual(LOOKS[0].dark, { ground: "#1b2c43", surface: "#22364f", raised: "#2b4263", ink: "#eef2f7", muted: "#cfd6de", accent: "#d3dbe4", accentInk: "#0f1a2a", focus: "#f0c869", danger: "#ffb3a7", success: "#9fe0c0", line: "#4a6183" });
});

test("every look passes all 17 pairs on both grounds, and Signal Lamp passes the high bar", () => {
  assert.equal(PAIRS.length, 17);
  for (const l of LOOKS) for (const g of ["light", "dark"]) {
    assert.ok(passes(l[g]), `${l.name} ${g}: ${check(l[g]).filter((p) => !p.ok).map(L.pairWords).join(" ")}`);
    if (l.high) assert.ok(passes(l[g], true), `${l.name} ${g} at 7 to 1`);
  }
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
  for (const l of LOOKS) for (const g of ["light", "dark"]) {
    const row = ACCENTS(l.key, g);
    assert.ok(row.length >= 8 && row.length <= 12, `${l.key} ${g}: ${row.length}`);
    assert.equal(new Set(row.map((a) => a.accent)).size, row.length, "no two the same");
    for (const a of row) {
      assert.ok(passes(a.tokens), `${l.key} ${g} ${a.name}`);
      assert.equal(a.tokens.accent, a.accent);
      for (const k of ["ground", "surface", "raised", "ink", "muted", "focus", "danger", "success", "line"]) assert.equal(a.tokens[k], l[g][k], `${a.name} keeps the look's ${k}`);
    }
    assert.deepEqual(JSON.stringify(again.ACCENTS(l.key, g)), JSON.stringify(row), "a fresh module makes the same row");
    n += row.length;
  }
  assert.ok(n >= 16 * 2 * 8);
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
    assert.equal(L.lookOf("nope").key, "tent");
  }
  assert.ok(L.hsl(fromAccent("#2e6bd1", "dark").ground)[2] < 0.2, "dark ground for dark");
  assert.ok(L.hsl(fromAccent("#2e6bd1", "light").ground)[2] > 0.8, "light ground for light");
});

test("the default record is War Tent dark, Split Desk, in the plan's format", () => {
  assert.deepEqual(defaultRecord(), { format: "overture-look", version: 1, name: "War Tent", base: "tent", layout: "split", ground: "dark", highContrast: false, motion: "system", tokens: { ...LOOKS[0].dark } });
  assert.notEqual(defaultRecord().tokens, defaultRecord().tokens, "a fresh copy each time");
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
  assert.equal(readTheme(theme({ version: 2 })).ok, false);
  assert.match(readTheme(theme({ tokens: { ...LOOKS[0].dark, ink: "red" } })).why, /Ink/);
  assert.match(readTheme(theme({ tokens: { ...LOOKS[0].dark, line: "#abc" } })).why, /Line/);
  assert.equal(readTheme(theme({ tokens: { ...LOOKS[0].dark, focus: undefined } })).ok, false);
  assert.equal(readTheme(theme({ tokens: { ...LOOKS[0].dark, ink: "url(x)" } })).ok, false);
  const big = theme({ name: "x".repeat(2100) });
  assert.match(readTheme(big).why, /2 KB/);
  const odd = readTheme(JSON.stringify({ ...defaultRecord(), layout: "map", ground: "dusk", motion: "spin", base: "elsewhere", highContrast: "yes", css: "body{}", font: "x.woff2", tokens: { ...LOOKS[0].dark, ACCENT: "#000000", extra: "#ffffff" } }));
  assert.equal(odd.ok, true);
  assert.deepEqual(Object.keys(odd.record), ["format", "version", "name", "base", "layout", "ground", "highContrast", "motion", "tokens"]);
  assert.deepEqual(Object.keys(odd.record.tokens), [...TOKENS]);
  assert.equal(odd.record.layout, "split", "an unknown layout is kept as Split Desk");
  assert.equal(odd.record.ground, "dark");
  assert.equal(odd.record.motion, "system");
  assert.equal(odd.record.base, "tent");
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
  const root = fakeRoot(), r = applyLook(defaultRecord(), root, {});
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
  assert.deepEqual(root.dataset, { look: "tent", layout: "split", ground: "dark", contrast: "normal", motion: "full" });
  assert.equal(r.hc, false);

  const reduced = applyLook({ ...defaultRecord(), motion: "reduced" }, fakeRoot(), {});
  assert.equal(reduced.reduced, true);
  const sysLess = fakeRoot();
  applyLook(defaultRecord(), sysLess, { less: true });
  assert.equal(sysLess.props.get("--dur"), "0s", "the system's reduced motion is honoured");
  assert.equal(sysLess.dataset.motion, "reduced");

  const more = fakeRoot(), weak = { ...defaultRecord(), tokens: { ...LOOKS[0].dark, muted: "#7d8a99" } };
  applyLook(weak, more, { more: true });
  assert.equal(more.dataset.contrast, "more");
  const lifted = Object.fromEntries(TOKENS.map((k) => [k, more.props.get("--" + k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()))]));
  assert.ok(passes(lifted, true), "prefers-contrast: more lifts every text pair to 7 to 1");
  assert.equal(more.props.get("--bw"), "2px");

  const forced = fakeRoot();
  applyLook(defaultRecord(), forced, {});
  applyLook(defaultRecord(), forced, { forced: true });
  for (const k of ["--ground", "--bg", "--brass", "--ink"]) assert.equal(forced.props.has(k), false, `${k} stands down under forced colours`);
  assert.ok(forced.props.has("--r"), "shape stays");

  const sys = { ...defaultRecord(), ground: "system" };
  const day = fakeRoot();
  applyLook(sys, day, { dark: false });
  assert.equal(day.dataset.ground, "light");
  assert.equal(day.props.get("--ground"), LOOKS[0].light.ground, "follow the system: the look's light colours by day");
  const night = fakeRoot();
  applyLook(sys, night, { dark: true });
  assert.equal(night.props.get("--ground"), LOOKS[0].dark.ground);
  const layout = fakeRoot();
  applyLook({ ...defaultRecord(), layout: "nowhere" }, layout, {});
  assert.equal(layout.dataset.layout, "split");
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

test("Look and layout: sixteen looks, three grounds, an accent row, eleven colours, five layouts, and Clear for itself", async () => {
  const doc = fakeDoc(), host = doc.createElement("div"), seen = [];
  const shell = { prefs: { get: async () => null, set: async (k, v) => seen.push(["set", k, v]) } };
  const view = settingsView(host, { record: defaultRecord(), shell, sys: {}, delay: 0, onChange: (r) => seen.push(["change", r]) });
  const radios = (name) => all(host).filter((e) => e.tag === "input" && e.attrs.name === name);
  assert.equal(radios("lk-look").length, 16);
  assert.deepEqual(radios("lk-ground").map((r) => r.attrs.value), ["dark", "light", "system"]);
  assert.deepEqual(radios("lk-layout").map((r) => r.attrs.value), ["rail", "tabs", "tiles", "split", "ledger"]);
  assert.deepEqual(all(host).filter((e) => e.tag === "label" && e.attrs.for?.startsWith("lk-layout-")).map((l) => l.textContent), ["Side Rail", "Banner Row", "Trunk of Tiles", "Split Desk", "Quartermaster's Ledger"]);
  assert.equal(all(host).filter((e) => e.attrs.type === "color").length, 11);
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
  assert.ok(v.note.some((n) => /16 looks on two grounds and \d+ ready accents checked on all 17 pairs/.test(n)));
});
