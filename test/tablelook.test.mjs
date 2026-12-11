// SPDX-License-Identifier: AGPL-3.0-or-later
// The look in every game (site/tablelook.js, ruling 166, docs/plans/unified-ui.md 3.1): the token map for every look on
// every tone draws a theme that passes, panels over the board read over black and white, --text stays a colour, the paper
// is the other ground, density and corners and text size carry over, a failing theme is mended before it is drawn, the
// cloth follows the look only when the switch is on, and the website paints nothing.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LOOKS, TONES, check, presetRecord, ratio, warTent } from "../site/looks.js";
import { CLOTH_KEY, SEAT_NEED, checkPanels, guardPanels, paintClearSheet, paintTable, seatRing, startTableLook, tableLook, tableProperties, unpaintClearSheet, unpaintTable } from "../site/tablelook.js";
import { SEATS, STYLES, wear } from "../src/map/style.js";

const fakeRoot = () => { const props = new Map(); return { props, dataset: {}, style: { setProperty: (k, v) => props.set(k, v), removeProperty: (k) => props.delete(k) } }; };
const HEXC = /^#[0-9a-f]{6}$/;
const passes = (t, hc = false) => check(t, { hc }).every((p) => p.ok);

test("every look on every tone draws a theme that passes, panels included, with high contrast too", () => {
  let sets = 0;
  for (const L of LOOKS) for (const tone of TONES) for (const hc of [false, true]) {
    const s = tableLook(presetRecord(L.key, tone, { highContrast: hc }), {});
    assert.ok(passes(s.tokens, hc), `${L.key} ${tone}${hc ? " hc" : ""}: ${check(s.tokens, { hc }).filter((p) => !p.ok).map((p) => `${p.a}/${p.b}`)}`);
    assert.ok(checkPanels(s.tokens, { hc }).every((p) => p.ok), `${L.key} ${tone}: a panel over the board`);
    assert.ok(passes(s.paper, hc), `${L.key} ${tone}: the paper`);
    sets++;
  }
  assert.equal(sets, LOOKS.length * 3 * 2);
});

test("the map: --text is the ink colour, never a font; the paper is the other ground; the type goes to the games' faces", () => {
  for (const L of LOOKS) for (const tone of ["dark", "light"]) {
    const s = tableLook(presetRecord(L.key, tone), {}), p = tableProperties(s);
    assert.match(p["--text"], HEXC, `${L.key}: --text is a colour`);
    assert.equal(p["--text"], s.tokens.ink);
    assert.equal(p["--ground"], s.tokens.ground); assert.equal(p["--accent"], s.tokens.accent); assert.equal(p["--on-accent"], s.tokens.accentInk);
    assert.equal(p["--focus"], s.tokens.focus); assert.equal(p["--danger"], s.tokens.danger); assert.equal(p["--good"], s.tokens.success);
    assert.equal(p["--edge-soft"], s.tokens.line); assert.equal(p["--slate"], s.tokens.raised);
    assert.match(p["--lacquer"], /, 0\.94\)$/);
    assert.equal(p["--paper-ink"], (tone === "light" ? L.dark : L.light).ink, `${L.key}: paper is the other ground`);
    assert.equal(p["--paper-scheme"], tone === "light" ? "dark" : "light");
    assert.equal(p["--display"], L.fd); assert.equal(p["--serif"], L.ft); assert.equal(p["--sans"], L.fu);
    for (const k of ["--fd", "--ft", "--fu", "--ui", "--line", "--bg", "--deep", "font-size"]) assert.ok(!(k in p), `${k} is the launcher's, not a game's`);
  }
  // Dim counts as dark for the paper
  const dim = tableLook(presetRecord("muster", "dim"), {});
  assert.equal(dim.dark, true);
  assert.equal(dim.paper.ink, LOOKS.find((l) => l.key === "muster").light.ink);
});

test("density, corners and text size carry over; density gives only the row height", () => {
  const base = tableProperties(tableLook(presetRecord("tent", "dark"), {}));
  assert.equal(base["--r-2"], "6px"); assert.equal(base["--r-1"], "4px"); assert.equal(base["--r-3"], "10px"); // War Tent's own, as table.css draws today
  assert.equal(base["--row"], "44px");
  const round = tableProperties(tableLook(presetRecord("tent", "dark", { radius: "round", density: "compact" }), {}));
  assert.equal(round["--r-2"], "14px"); assert.equal(round["--row"], "34px");
  assert.equal(tableLook(presetRecord("tent", "dark", { density: "compact" }), { coarse: true }).density, "cozy", "a touch screen stays cozy");
  const keys = (o) => Object.keys(o).sort().join();
  assert.equal(keys(base), keys(round), "density and corners change values, never which roles are set");
  for (const k of Object.keys(round)) assert.ok(!/^--(sp-|tap|fs-|ui-scale)/.test(k), `${k}: density never touches spacing of the board or a hand, sizes or targets`);
  assert.equal(tableLook(presetRecord("tent", "dark", { scale: 125 }), {}).scale, 1.25);
  assert.equal(tableLook(presetRecord("tent", "dark"), {}).scale, 1);
  const reduced = tableProperties(tableLook({ ...warTent(), motion: "reduced" }, {}));
  assert.equal(reduced["--t-1"], "0s");
});

test("a failing theme is mended before a game draws it; panels are guarded over black and white", () => {
  const weak = { ...warTent(), tokens: { ...LOOKS[0].dark, muted: "#4a5563", accent: "#334455" } };
  assert.ok(!passes(weak.tokens));
  const s = tableLook(weak, {});
  assert.ok(s.mended.length >= 2, "the failing pairs are named");
  assert.ok(passes(s.tokens));
  const p = tableProperties(s);
  assert.notEqual(p["--text-3"], "#4a5563");
  // a mid-grey surface: ink that passes on the surface may fail on the surface over black or white
  const mid = { ground: "#777777", surface: "#777777", raised: "#777777", ink: "#000000", muted: "#000000", accent: "#000000", accentInk: "#ffffff", focus: "#000000", danger: "#000000", success: "#000000", line: "#999999" };
  assert.ok(checkPanels(guardPanels(mid)).every((x) => x.ok));
  // forced colours: the colours stand down, the shape stays
  const forced = tableProperties(tableLook(warTent(), { forced: true }));
  assert.ok(!("--text" in forced) && !("--ground" in forced));
  assert.ok("--r-2" in forced);
});

test("paintTable marks the root and takes back what it set", () => {
  const root = fakeRoot();
  paintTable(presetRecord("parchment", "light"), root, {});
  assert.equal(root.dataset.tablelook, "parchment"); assert.equal(root.dataset.ground, "light"); assert.equal(root.dataset.density, "cozy");
  assert.equal(root.props.get("color-scheme"), "light");
  assert.ok(root.props.has("--text"));
  paintTable(warTent(), root, { forced: true });
  assert.ok(!root.props.has("--text"), "forced colours take the colours back");
  assert.equal(root.dataset.tablelook, undefined);
  unpaintTable(root);
  assert.equal(root.props.size, 0);
});

/** A page's host: localStorage, events, and a bridge that keeps a look when given one. */
function fakeHost(kept) {
  const store = new Map(), on = {}, root = fakeRoot();
  const host = {
    document: { documentElement: root }, localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    addEventListener: (t, f) => (on[t] ||= []).push(f), matchMedia: () => ({ matches: false, addEventListener() {} }),
    fire: (t, e) => (on[t] || []).forEach((f) => f(e)), store, root,
    ...(kept !== undefined && { bridge: { prefs: { get: async () => kept, set: async () => {} } } }),
  };
  host.parent = host;
  return host;
}

test("the website paints nothing; the app paints the kept look and follows a change", async () => {
  const web = fakeHost(undefined), w = startTableLook({ host: web });
  await w.ready;
  assert.equal(w.active, false); assert.equal(w.scale, 1); assert.equal(web.root.props.size, 0);
  assert.deepEqual(web.root.dataset, {});
  const app = fakeHost(presetRecord("lamp", "dark", { scale: 110 })), a = startTableLook({ host: app });
  let told = 0;
  a.on(() => told++);
  await a.ready;
  assert.equal(a.active, true); assert.equal(app.root.dataset.tablelook, "lamp"); assert.equal(a.scale, 1.1);
  app.fire("overture-look", { detail: presetRecord("chart", "light") });
  assert.equal(app.root.dataset.tablelook, "chart");
  assert.equal(told, 2);
  app.fire("overture-look", { detail: { nonsense: true } });
  assert.equal(app.root.dataset.tablelook, "chart", "a record that cannot be read changes nothing");
});

test("the cloth follows the look only when the switch is on and the project's own skin is worn; nothing else on the board changes", async () => {
  const before = wear("war", "day", null, "banners");
  let ours = true;
  const app = fakeHost(presetRecord("lamp", "dark")), a = startTableLook({ host: app, skin: () => ours });
  await a.ready;
  assert.equal(a.cloth, "style", "off by default");
  assert.deepEqual(wear("war", "day", null, "banners"), before, "a look alone never changes a board");
  a.setCloth("look");
  assert.equal(app.store.get(CLOTH_KEY), "look");
  const after = wear("war", "day", null, "banners"), g = a.state.tokens.ground;
  assert.deepEqual([...after.table.baize], [1, 3, 5].map((i) => parseInt(g.slice(i, i + 2), 16)));
  assert.ok(a.clothWorn);
  for (const k of Object.keys(before)) if (k !== "table") assert.deepEqual(after[k], before[k], `${k} stays the style pack's`);
  assert.deepEqual(after.table.wood, before.table.wood);
  ours = false; a.recloth();
  assert.deepEqual(wear("war", "day", null, "banners"), before, "under a test skin the switch is ignored");
  ours = true; a.setCloth("style");
  assert.deepEqual(wear("war", "day", null, "banners"), before);
  assert.equal(a.clothWorn, "");
  assert.ok(STYLES.war.table.baize.length === 3, "the style pack itself is never written");
});

test("table.js starts the look once, the Light setting gives way to it, and table.css scopes the look's rules", () => {
  const js = readFileSync(new URL("../site/table.js", import.meta.url), "utf8"), css = readFileSync(new URL("../site/table.css", import.meta.url), "utf8");
  assert.equal(js.match(/startTableLook\(/g).length, 1);
  assert.match(js, /if \(!tableLook\.active\) row\("Light"/);
  const rules = css.split("\n").filter((l) => /var\(--(paper-scheme|paper-danger|bw|bs|row)\)/.test(l));
  assert.ok(rules.length >= 3);
  for (const l of rules) assert.match(l, /:root\[data-tablelook\]|^\s+--/, `scoped to the app: ${l.slice(0, 80)}`);
});

test("guard 3: every seat colour of every set reads at 3 to 1 on the chrome, or gets a ring in ink that does", () => {
  const js = readFileSync(new URL("../site/table.js", import.meta.url), "utf8");
  const standard = [...js.match(/export const COLOURS = \[(.*?)\];/)[1].matchAll(/\[(\d+), (\d+), (\d+)\]/g)].map((m) => m.slice(1, 4).map(Number));
  assert.ok(standard.length >= 6);
  const seats = [...standard, ...Object.values(SEATS).flatMap((v) => [...(v.light || []), ...(v.dark || [])].map(([, rgb]) => rgb))];
  const hex = (rgb) => "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("");
  let rings = 0;
  for (const L of LOOKS) for (const tone of TONES) {
    const s = tableLook(presetRecord(L.key, tone), {});
    for (const rgb of seats) {
      const reads = ratio(hex(rgb), s.tokens.surface) >= SEAT_NEED && ratio(hex(rgb), s.tokens.raised) >= SEAT_NEED;
      assert.equal(seatRing(rgb, s), !reads, `${L.key} ${tone} ${rgb}`);
      if (!reads) rings++;
    }
    assert.ok(ratio(s.tokens.ink, s.tokens.surface) >= SEAT_NEED && ratio(s.tokens.ink, s.tokens.raised) >= SEAT_NEED, `${L.key} ${tone}: the ring itself reads`);
  }
  assert.ok(rings > 0, "some seat somewhere needs its ring");
  assert.equal(seatRing([0, 0, 0], { ...tableLook(presetRecord(LOOKS[0].key, "dark"), {}), forced: true }), false, "forced colours: the system's colours hold");
  assert.equal(seatRing([0, 0, 0], null), false, "the website: no look, no ring");
  const css = readFileSync(new URL("../site/table.css", import.meta.url), "utf8");
  for (const sel of [".dot.ring", "#fills i.ring", ".seat.ring"]) assert.ok(css.includes(`:root[data-tablelook] ${sel} {`), sel);
  assert.equal(js.match(/ringed\(/g).length, 3, "the ring is weighed where a seat's colour is put on the chrome: a choice's dot, the fill, the seat");
});

test("the audit: every colour written out in table.css below its roles is the look's under a look, or a board's, a seat's or a shadow", () => {
  const css = readFileSync(new URL("../site/table.css", import.meta.url), "utf8"), lines = css.split("\n");
  const roles = lines.findIndex((l) => l.includes("---- 2. materials"));
  assert.ok(roles > 0);
  // chrome whose colour is written out: each has a rule of the look's that takes it over
  const LOOKED = [".main, button.go", ".paper :is(.field, .paste, select)", "#fills", ".bar-tag", ".bar-tag.down", "#act #live-go", ".broken", "#coach-ring", ".coached", "@keyframes coach"];
  // not chrome, or only a shadow: they stay in every look
  const KEPT = {
    ".main:hover, button.go:hover": "a pressed button's shadow", ".dot": "the seat chip's edge (guard 3 rings it)", "#fills i + i": "the dividers between seat colours",
    "#act #choice > .go, #act > #after": "a shadow", ".goods": "ink on a good's own tile colour (the style's)", h1: "a shadow", "@keyframes edge-mark": "the seat's own glow",
  };
  const found = [];
  for (const l of lines.slice(roles)) {
    if (l.trimStart().startsWith(":root[data-tablelook]") || !/#[0-9a-fA-F]{3,8}(?![0-9a-zA-Z_-])|rgba?\(\d/.test(l)) continue;
    const sel = l.trim().split("{")[0].trim();
    if (sel.startsWith("--") || l.includes("(var(--shade)")) continue; // a role rebound inside paper; the shade is a role
    found.push(sel);
    assert.ok(LOOKED.includes(sel) || sel in KEPT, `a colour written out in table.css that no look takes over: ${sel}`);
  }
  for (const sel of LOOKED) assert.ok(found.includes(sel), `${sel} is still in the list`);
  for (const sel of LOOKED.filter((x) => !x.startsWith("@") && x !== ".main, button.go")) assert.ok(css.includes(`:root[data-tablelook] ${sel} {`), `the look's rule for ${sel}`);
  assert.match(css, /@keyframes coach-look/);
});

test("the audit: Rhapsody of Realms's end charts draw in the look's text, accent and ground, and the website's inks otherwise", () => {
  const js = readFileSync(new URL("../site/inchlive.js", import.meta.url), "utf8");
  const chart = js.slice(js.indexOf("function chartInks"), js.indexOf("/** \"Holm attacks you"));
  assert.match(chart, /dataset\.tablelook/);
  for (const k of ["--text", "--accent", "--ground"]) assert.ok(chart.includes(`"${k}"`), k);
  assert.ok(!/"#d8ae3c"|"#e8e0cc"/.test(chart.slice(chart.indexOf("function lineChart"))), "no written-out ink in the chart itself");
});

test("Settings stays readable: the sheet takes Clear's tokens on light and dark, and the page keeps its look", () => {
  for (const ground of ["light", "dark"]) {
    const page = fakeRoot(), sheet = fakeRoot();
    const st = paintTable(presetRecord("tent", ground), page, {});
    const before = new Map(page.props);
    const c = paintClearSheet(sheet, st, {});
    const clear = tableLook(presetRecord("clear", ground), {});
    assert.equal(c.look.key, "clear");
    assert.equal(sheet.props.get("--text"), clear.tokens.ink, `${ground}: the sheet's text is Clear's`);
    assert.equal(sheet.props.get("--ground"), clear.tokens.ground);
    assert.equal(sheet.dataset.ground, ground);
    assert.notEqual(sheet.props.get("--accent"), page.props.get("--accent"));
    assert.deepEqual([...page.props], [...before], `${ground}: the page keeps the look`);
    assert.equal(page.dataset.tablelook, "tent");
    unpaintClearSheet(sheet);
    assert.equal(sheet.props.size, 0);
  }
  const f = fakeRoot(); assert.equal(paintClearSheet(f, { forced: true }, {}), null); assert.equal(f.props.size, 0);
  const t = readFileSync(new URL("../site/table.js", import.meta.url), "utf8");
  assert.match(t, /paintClearSheet\(\$\("sheet"\)/);
});
