// SPDX-License-Identifier: AGPL-3.0-or-later
// End to end, phase 4b's exit test (docs/plans/launcher-ui.md section 8) in the real built app. Not part of npm test.
// Run from the repository, with Electron's own files (nothing is downloaded):
//   node desktop/test/e2e/launcher-exit.mjs --electron <Electron's dist folder> [--only 1,3,4,6,7,ground] [--moves 2000]
//     [--shots <folder>] [--build <a build made before>] [--looks tent,clear (point 1 on these only)] [--work <empty folder>]
// It builds the app into the work folder (a temp folder if left out) and starts it on new profiles (--user-data-dir), each
// with a free --remote-debugging-port between 20000 and 40000, read with Node's WebSocket (crossplay.mjs's machinery).
// Point 5 (keyboard, screen reader, 400 px, 200 per cent zoom) is another test's. The points here:
//   1  Every look (16) in every layout (5) on both grounds: kept through bridge.prefs.set, the page reloaded. The launcher
//      draws in that look and layout, no page error, no sideways scroll, every place reachable from the places (or More),
//      and its text readable (computed colours, 4.5 to 1, 3 to 1 for large text). A few are also set by Settings' own
//      controls, and must repaint the launcher at once and be kept. --shots keeps one screenshot a look.
//   3  In Settings: a ready accent, Build the rest from one accent, one colour broken by typing a hex that fails, the warning
//      in words, Fix pressed until it is gone, and the kept record passes. A failing record kept through the bridge shows
//      the launcher's standing warning, and its Fix it mends and keeps it.
//   4  Export this theme writes a "theme" save; a new profile imports that file through Settings' file input; the record
//      kept there is identical to the file and to the first profile's.
//   6  Reduced motion on: no animation or transition runs (document.getAnimations() stays empty) through tabbing, hovering
//      and changing places. High contrast on: every drawn text pair is 7 to 1, in every look on its home ground.
//   7  Two copies of the app, each with its own look and layout, play one live game of Concerto of Conquest to the end on the
//      shared line, and reach the same state hash (crossplay.mjs's live game, app against app).
//   ground  The window's colour at start is the kept look's ground: a look on its light ground, and "system" with colours
//      for each side.
// Only the processes started here are stopped, by their own ids. The work folder is deleted unless a check failed.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NAME } from "../../tools/build.mjs";
import { windowGround as shellGround, LOOK_GROUNDS } from "../../prefs.js";
import { live, startBrowser, until } from "./crossplay.mjs";
import { windowGround } from "./prefs.mjs";
import { LAYOUTS, LOOKS, check as pairs, lookOf, presetRecord, resolve } from "../../../site/looks.js";
import { PLACES } from "../../../site/launcher.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const START = "overture://app/site/home.html";
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const say = (s) => console.log(s);
function check(ok, what) {
  if (!ok) throw new Error(`FAILED: ${what}`);
  say(`  ok: ${what}`);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const js = (v) => JSON.stringify(v);

/* ---- the app ---- */

/** Starts the app on a profile, with a look kept there first when one is given. Answers { page, stop, errors }. */
async function open(exe, profile, look = null) {
  if (look) { mkdirSync(path.join(profile, "prefs"), { recursive: true }); writeFileSync(path.join(profile, "prefs", "look.json"), JSON.stringify(look)); }
  const app = await startBrowser(exe, [`--user-data-dir=${profile}`], START, "the app");
  const p = app.page, errors = [];
  p.on("Runtime.exceptionThrown", (d) => errors.push(d.exceptionDetails?.exception?.description || d.exceptionDetails?.text));
  p.on("Runtime.consoleAPICalled", (d) => { if (d.type === "error") errors.push(d.args.map((a) => a.value ?? a.description).join(" ")); });
  p.on("Log.entryAdded", (d) => { if (d.entry.level === "error") errors.push(`${d.entry.source}: ${d.entry.text}`); });
  await p.send("Runtime.enable"); await p.send("Log.enable"); await p.send("Page.enable");
  await until(() => p.run("document.readyState === 'complete' && !!window.bridge && !document.getElementById('app').hidden && !!document.documentElement.dataset.layout"), "the app's launcher comes up", 60000);
  await settled(p);
  return { ...app, errors };
}

/** Waits until the root's look has stopped changing for 400 ms: the page paints the kept look twice as it starts (startLook,
 *  then the shell), in either order. */
async function settled(p) {
  let was = null, since = Date.now();
  for (const end = Date.now() + 10000; Date.now() < end; await sleep(100)) {
    const now = await p.run(`document.documentElement.getAttribute("style") + JSON.stringify(document.documentElement.dataset)`);
    if (now !== was) { was = now; since = Date.now(); } else if (Date.now() - since >= 400) return;
  }
}

/** Reloads the launcher at Home, and waits until it is drawn in the look and layout given. */
async function reload(app, want) {
  await app.page.run(`window.__old = true; history.replaceState(null, "", location.pathname); 1`);
  await app.page.send("Page.reload", { ignoreCache: true });
  await until(() => app.page.run(`(() => { const r = document.documentElement.dataset;
    return !window.__old && document.readyState === "complete" && !document.getElementById("app").hidden && document.querySelectorAll("#games .h-card").length === 5
      && r.look === ${js(want.base)} && r.layout === ${js(want.layout)} && document.getElementById("to-${"settings"}").closest("nav").hidden === false; })()`), `the launcher draws ${want.base} in ${want.layout}`);
}
const keep = (app, rec) => app.page.run(`bridge.prefs.set("look", ${js(rec)}).then((r) => r.ok)`);
const kept = (app) => app.page.run(`bridge.prefs.get("look")`);

// In the page: what a place is, is drawn, and the way to it.
const P = `const $ = (id) => document.getElementById(id);
const drawn = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
const sideways = () => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth;`;

/** Goes to a place by the places' own link (or by More first, where the window puts it away). Answers what was seen. */
const goTo = (app, place) => app.page.run(`(() => { ${P}
  const a = $("to-${place}");
  let via = "list";
  if (!drawn(a)) { if (!drawn($("more"))) return { error: "neither the place nor More is drawn" }; $("more").click(); via = "More"; if (!drawn(a)) return { error: "More does not show it" }; }
  a.click();
  const sec = document.querySelector('[data-place="${place}"]');
  return { via, shown: !!sec && !sec.hidden && drawn(sec), room: $("room-h").textContent, hash: location.hash, sideways: sideways() };
})()`);

/** Every drawn text in the page (or under a selector) with its colour and the colour it sits on, worked out from the computed
 *  styles: backgrounds with alpha are laid over what is under them, opacity is applied. Answers the pairs under the bar
 *  (large text has its own bar), how many were measured, and how many could not be (text on a picture or a gradient).
 *  Text placed off the screen until it has focus (the skip link) is measured too, as it will look when it shows. */
const READ = (bar, large, under = "body") => `(async () => {
  // colours still on their way (a look painted, a hover) are read where they land
  await Promise.race([Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null))), new Promise((ok) => setTimeout(ok, 2000))]);
  const parse = (c) => {
    let m = /^rgba?\\(([^)]*)\\)/.exec(c);
    if (m) { const v = m[1].split(/[\\s,\\/]+/).filter(Boolean).map(parseFloat); return [v[0], v[1], v[2], v[3] ?? 1]; }
    m = /^color\\(srgb ([^)]*)\\)/.exec(c);
    if (m) { const v = m[1].split(/[\\s\\/]+/).filter(Boolean).map(parseFloat); return [v[0] * 255, v[1] * 255, v[2] * 255, v[3] ?? 1]; }
    return null;
  };
  const over = (top, bottom) => { const a = top[3]; return [0, 1, 2].map((i) => top[i] * a + bottom[i] * (1 - a)).concat(1); };
  const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const ratio = (a, b) => { const x = lum(a) + 0.05, y = lum(b) + 0.05; return Math.max(x, y) / Math.min(x, y); };
  const hex = (c) => "#" + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const ground = (e) => {
    const layers = [];
    for (let x = e; x; x = x.parentElement) {
      const s = getComputedStyle(x);
      if (s.backgroundImage !== "none") return null;
      const c = parse(s.backgroundColor);
      if (c && c[3] > 0) { layers.push(c); if (c[3] >= 1) break; }
    }
    let c = layers.length && layers.at(-1)[3] >= 1 ? layers.pop() : null;
    if (!c) return null;
    while (layers.length) c = over(layers.pop(), c);
    return c;
  };
  const alpha = (e) => { let a = 1; for (let x = e; x; x = x.parentElement) a *= parseFloat(getComputedStyle(x).opacity); return a; };
  const bad = [], seen = new Set();
  let measured = 0, unknown = 0;
  const walker = document.createTreeWalker(document.querySelector(${js(under)}), NodeFilter.SHOW_TEXT);
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const e = t.parentElement;
    if (!t.textContent.trim() || !e || seen.has(e)) continue;
    seen.add(e);
    if (e.closest("[aria-hidden=true], .lk-sample, .lk-sw, script, style, option") || e.closest(":disabled, [aria-disabled=true]")) continue;
    if (!e.getClientRects().length) continue;
    const s = getComputedStyle(e);
    if (s.visibility === "hidden" || s.clip === "rect(0px, 0px, 0px, 0px)" || s.clipPath === "inset(50%)" || (e.offsetWidth <= 1 && e.offsetHeight <= 1)) continue;
    const r = document.createRange(); r.selectNodeContents(t);
    const box = r.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    const bg = ground(e);
    let fg = parse(s.color);
    if (!bg || !fg) { unknown++; continue; }
    const a = alpha(e) * fg[3];
    fg = over([fg[0], fg[1], fg[2], a], bg);
    const size = parseFloat(s.fontSize), bold = parseInt(s.fontWeight, 10) >= 700, big = size >= 24 || (bold && size >= 18.66);
    const need = big ? ${large} : ${bar}, got = ratio(fg, bg);
    measured++;
    if (got < need - 0.005) bad.push({ text: t.textContent.trim().slice(0, 40), where: e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\\s+/).join(".") : ""), fg: hex(fg), bg: hex(bg), ratio: +got.toFixed(2), need });
  }
  return { measured, unknown, bad };
})()`;
const readable = async (app, bar, large, under) => app.page.run(READ(bar, large, under));
const badWords = (r) => r.bad.slice(0, 4).map((b) => `"${b.text}" (${b.where}) ${b.fg} on ${b.bg} is ${b.ratio} to 1, needs ${b.need}`).join("; ");

/** A record for a look on a ground, in a layout. */
const recordOf = (key, ground, layout, more = {}) => ({ ...presetRecord(key, ground, { layout }), ...more });

/* ---- point 1 ---- */
async function point1(exe, work, shots, only = null) {
  say("Point 1: every look in every layout, on both grounds");
  const app = await open(exe, path.join(work, "p1"));
  try {
    const t0 = Date.now(), seenVia = new Set();
    let n = 0, measured = 0, unknown = 0;
    for (const L of LOOKS.filter((x) => !only || only.has(x.key))) {
      for (const ground of ["dark", "light"]) {
        for (const [layout] of LAYOUTS) {
          const rec = recordOf(L.key, ground, layout);
          if (!(await keep(app, rec))) throw new Error(`FAILED: ${L.key} ${ground} ${layout} is not kept`);
          app.errors.length = 0;
          await reload(app, rec);
          const top = await app.page.run(`(() => { ${P} return { ground: document.documentElement.style.getPropertyValue("--ground"), sideways: sideways(), places: [...document.querySelectorAll("#place-list a[data-to]")].map((a) => a.dataset.to) }; })()`);
          if (top.ground !== rec.tokens.ground) throw new Error(`FAILED: ${L.key} ${ground} ${layout}: the root's ground is ${top.ground}, not ${rec.tokens.ground}`);
          if (!same(top.places, PLACES.map(([p]) => p))) throw new Error(`FAILED: ${L.key} ${ground} ${layout}: the places are ${top.places.join(", ")}`);
          if (top.sideways > 0) throw new Error(`FAILED: ${L.key} ${ground} ${layout}: Home scrolls sideways by ${top.sideways} px`);
          if (shots && layout === LAYOUTS[(LOOKS.indexOf(L) + (ground === "light" ? 2 : 0)) % LAYOUTS.length][0]) {
            const s = await app.page.send("Page.captureScreenshot", { format: "png" });
            writeFileSync(path.join(shots, `${L.key}-${ground}-${layout}.png`), Buffer.from(s.data, "base64"));
          }
          for (const [place, name] of PLACES) {
            const g = await goTo(app, place);
            if (g.error || !g.shown || g.room !== name) throw new Error(`FAILED: ${L.key} ${ground} ${layout}: ${place} is not reached (${g.error || `room "${g.room}", shown ${g.shown}`})`);
            if (g.sideways > 0) throw new Error(`FAILED: ${L.key} ${ground} ${layout}: ${place} scrolls sideways by ${g.sideways} px`);
            seenVia.add(g.via);
            if (place === "ai") await sleep(150); // the desk loads when first opened
            const r = await readable(app, 4.5, 3);
            measured += r.measured; unknown += r.unknown;
            if (r.bad.length) throw new Error(`FAILED: ${L.key} ${ground} ${layout}, ${place}: ${r.bad.length} text pairs under the bar: ${badWords(r)}`);
          }
          if (app.errors.length) throw new Error(`FAILED: ${L.key} ${ground} ${layout}: page errors: ${app.errors.slice(0, 3).join(" | ")}`);
          n++;
        }
      }
      say(`  ok: ${L.name}: 5 layouts on both grounds draw, every place reached, no error, no sideways scroll, text readable`);
    }
    check(n === (only ? only.size : LOOKS.length) * LAYOUTS.length * 2, `${n} looks, layouts and grounds in ${((Date.now() - t0) / 1000).toFixed(0)} s; ${n * PLACES.length} places reached (by ${[...seenVia].join(" and ")}); ${measured} text pairs measured, ${unknown} on pictures or gradients not measured`);

    say("  Settings' own controls, a few at a time:");
    const tries = [["chart", "light", "rail"], ["seal", "dark", "tabs"], ["dispatch", "system", "tiles"], ["cipher", "light", "ledger"], ["trunk", "dark", "split"]];
    for (const [key, ground, layout] of tries) {
      const g = await goTo(app, "settings");
      if (g.error) throw new Error(`FAILED: Settings is not reached: ${g.error}`);
      await app.page.run(`(() => { const c = (id) => document.getElementById(id).click(); c("lk-look-${key}"); c("lk-ground-${ground}"); c("lk-layout-${layout}"); })()`);
      const now = await app.page.run(`(() => { const r = document.documentElement.dataset; return { look: r.look, layout: r.layout, ground: document.documentElement.style.getPropertyValue("--ground") }; })()`);
      const side = ground === "system" ? (await app.page.run("matchMedia('(prefers-color-scheme: dark)').matches") ? "dark" : "light") : ground;
      const want = { tokens: lookOf(key)[side] };
      check(now.layout === layout, `${key} ${ground} ${layout}: the launcher takes the layout at once`);
      check(now.look === key && now.ground === want.tokens.ground, `${key} ${ground} ${layout}: the launcher takes the look at once (look ${now.look}, ground ${now.ground})`);
      const rec = await until(async () => { const r = await kept(app); return r?.base === key && r.ground === ground && r.layout === layout ? r : null; }, "the choice is kept through the bridge", 5000);
      await reload(app, rec);
      check(!app.errors.length, `${key} ${ground} ${layout}: kept, and drawn so after a reload`);
    }
  } finally { await app.stop(); }
}

/* ---- point 3 ---- */
async function point3(exe, work) {
  say("Point 3: build from one accent, break one colour, the warning, Fix");
  const app = await open(exe, path.join(work, "p3"));
  try {
    check((await goTo(app, "settings")).shown, "Settings opens");
    const S = `const $ = (id) => document.getElementById(id), look = $("look");
      const warn = look.querySelector(".lk-warn"), sum = $("lk-sum");`;
    const picked = await app.page.run(`(() => { ${S} const b = [...look.querySelectorAll(".lk-accent")].find((x) => x.textContent.trim() === "Woad"); b.click();
      return [...look.querySelectorAll(".lk-accent")].find((x) => x.textContent.trim() === "Woad").getAttribute("aria-pressed"); })()`);
    check(picked === "true", "the Woad accent is picked");
    const built = await app.page.run(`(() => { ${S} [...look.querySelectorAll("button")].find((x) => x.textContent === "Build the rest from one accent").click();
      return { sum: sum.textContent, warn: warn.hidden, accent: $("lk-x-accent").value, surface: $("lk-x-surface").value, status: look.querySelector(".lk-status").textContent }; })()`);
    check(built.warn && /^All 17 pairs pass/.test(built.sum) && /Every pair passes/.test(built.status), `the rest is built from ${built.accent}: ${built.sum}`);
    // break muted ink: the surface's own colour, typed into its hex field
    await app.page.run(`(() => { const x = document.getElementById("lk-x-muted"); x.focus(); x.select(); })()`);
    await app.page.send("Input.insertText", { text: built.surface });
    const broke = await app.page.run(`(() => { ${S} return { warn: warn.hidden, words: warn.textContent, sum: sum.textContent, fixes: [...look.querySelectorAll("tbody button")].map((b) => b.getAttribute("aria-label")) }; })()`);
    check(!broke.warn && /This theme is hard to read\. Muted ink on (ground|surface|raised) is \d+\.\d to 1\. It needs 4\.5 to 1\./.test(broke.words), `typing ${built.surface} for muted ink shows the warning in words: "${broke.words.replace(/^✕/, "").trim()}"`);
    check(broke.fixes.length >= 1 && /^\d+ of 17 pairs fail/.test(broke.sum), `${broke.sum} Each has a Fix (${broke.fixes.join(", ")})`);
    const standing = await app.page.run(`document.getElementById("lk-standing")?.textContent || ""`);
    check(/hard to read/.test(standing), "the launcher's standing warning shows it too");
    let presses = 0;
    for (; presses < 20; presses++) {
      const more = await app.page.run(`(() => { const b = document.querySelector("#look tbody button"); if (!b) return false; b.click(); return true; })()`);
      if (!more) break;
    }
    const fixed = await app.page.run(`(() => { ${S} return { warn: warn.hidden, sum: sum.textContent, muted: $("lk-x-muted").value, status: look.querySelector(".lk-status").textContent }; })()`);
    check(fixed.warn && /^All 17 pairs pass/.test(fixed.sum), `Fix pressed ${presses} time${presses === 1 ? "" : "s"}: the warning is gone, ${fixed.sum} (muted ink now ${fixed.muted})`);
    check(!(await app.page.run(`!!document.getElementById("lk-standing")`)), "the standing warning is gone");
    const rec = await until(async () => { const r = await kept(app); return r?.tokens.muted === fixed.muted ? r : null; }, "the mended look is kept", 5000);
    check(pairs(rec.tokens).every((p) => p.ok), "the kept record passes every pair");

    say("  The launcher's standing warning, from a failing record kept through the bridge:");
    const bad = recordOf("lamp", "dark", "rail", { name: "Too dim" });
    bad.tokens.muted = bad.tokens.surface;
    await keep(app, bad);
    await reload(app, bad);
    const words = await app.page.run(`document.getElementById("lk-standing")?.textContent || ""`);
    check(/^This theme is hard to read\. Muted ink on ground is \d+\.\d to 1\. It needs 4\.5 to 1\. 2 more pairs fail\.Fix it$/.test(words), `the launcher says: "${words.replace(/Fix it$/, "")}"`);
    await app.page.run(`[...document.querySelectorAll("#lk-standing button")].find((b) => b.textContent === "Fix it").click()`);
    check(!(await app.page.run(`!!document.getElementById("lk-standing")`)), "Fix it takes the warning away");
    const mended = await until(async () => { const r = await kept(app); return r && pairs(r.tokens).every((p) => p.ok) ? r : null; }, "the mended record is kept", 5000);
    await reload(app, mended);
    check(!(await app.page.run(`!!document.getElementById("lk-standing")`)) && !app.errors.length, "after a reload the launcher draws the mended look, with no warning and no error");
  } finally { await app.stop(); }
}

/* ---- point 4 ---- */
async function point4(exe, work) {
  say("Point 4: a theme exported, imported on a clean profile, the same record");
  const first = path.join(work, "p4a");
  let app = await open(exe, first);
  let made, file;
  try {
    check((await goTo(app, "settings")).shown, "Settings opens");
    await app.page.run(`(() => { const $ = (id) => document.getElementById(id); $("lk-look-copper").click(); $("lk-ground-light").click();
      [...document.querySelectorAll("#look .lk-accent")].find((x) => x.textContent.trim() === "Heather").click();
      [...document.querySelectorAll("#look button")].find((x) => x.textContent === "Build the rest from one accent").click();
      $("lk-layout-tiles").click(); $("lk-still").click(); })()`);
    made = await until(async () => { const r = await kept(app); return r?.layout === "tiles" && r.motion === "reduced" && r.base === "copper" ? r : null; }, "the look is kept", 5000);
    await app.page.run(`[...document.querySelectorAll("#look button")].find((x) => x.textContent === "Export this theme").click()`);
    const said = await until(() => app.page.run(`(() => { const t = document.querySelector("#look .lk-status").textContent; return /saved|could not/.test(t) ? t : ""; })()`), "the export answers", 10000);
    check(/The theme file is saved\./.test(said), `Export says: "${said}"`);
    const list = await app.page.run(`bridge.saves.list("theme")`);
    check(list.length === 1 && /^theme\/overture-look-[a-z0-9-]+\.json$/.test(list[0].id), `one theme save: ${list[0]?.id}`);
    file = path.join(first, "saves", "theme", `${list[0].name}.json`);
    check(existsSync(file), "it is on disk in the profile's saves");
  } finally { await app.stop(); }
  const exported = JSON.parse(readFileSync(file, "utf8"));
  check(same(exported, made), "the file holds exactly the record that was kept");
  const carried = path.join(work, "carried-theme.json");
  copyFileSync(file, carried);

  app = await open(exe, path.join(work, "p4b"));
  try {
    check(await kept(app) === null, "the clean profile has no look kept");
    check((await goTo(app, "settings")).shown, "Settings opens on the clean profile");
    const { result } = await app.page.send("Runtime.evaluate", { expression: `document.getElementById("lk-file")` });
    await app.page.send("DOM.enable");
    await app.page.send("DOM.setFileInputFiles", { files: [carried], objectId: result.objectId });
    const said = await until(() => app.page.run(`(() => { const t = document.querySelector("#look .lk-status").textContent; return /Imported|Not imported/.test(t) ? t : ""; })()`), "the import answers", 10000);
    check(/^Imported /.test(said), `Import says: "${said}"`);
    const got = await until(async () => { const r = await kept(app); return r ? r : null; }, "the imported look is kept", 5000);
    check(same(got, exported) && same(got, made), "the record kept on the clean profile is identical to the exported file and to the first profile's");
    await reload(app, got);
    const drawn = await app.page.run(`(() => { const r = document.documentElement; return { look: r.dataset.look, layout: r.dataset.layout, motion: r.dataset.motion, accent: r.style.getPropertyValue("--accent") }; })()`);
    check(drawn.look === made.base && drawn.layout === "tiles" && drawn.motion === "reduced" && drawn.accent === made.tokens.accent && !app.errors.length, `the clean profile draws it: ${drawn.look}, ${drawn.layout}, motion ${drawn.motion}, accent ${drawn.accent}`);
  } finally { await app.stop(); }
}

/* ---- point 6 ---- */
const PROD = `(async () => {
  const frames = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  let most = 0;
  const look = async () => { await frames(); most = Math.max(most, document.getAnimations().length); };
  for (const [p] of ${js(PLACES)}) {
    const a = document.getElementById("to-" + p);
    if (a.getClientRects().length) a.click(); await look();
    for (const b of [...document.querySelectorAll("#app .btn, #place-list a, #app a")].filter((x) => x.getClientRects().length).slice(0, 12)) { b.focus(); await look(); }
  }
  document.getElementById("to-home").click(); await look();
  return most;
})()`;
async function prod(app) {
  let most = await app.page.run(PROD);
  // the mouse, really: over the places and the first buttons, each a real hover
  const spots = await app.page.run(`[...document.querySelectorAll("#place-list a, #app .btn")].filter((x) => x.getClientRects().length).slice(0, 16).map((x) => { const r = x.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })`);
  for (const [x, y] of spots) {
    await app.page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    most = Math.max(most, await app.page.run("new Promise((ok) => requestAnimationFrame(() => ok(document.getAnimations().length)))"));
  }
  for (let i = 0; i < 12; i++) {
    await app.page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await app.page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    most = Math.max(most, await app.page.run("new Promise((ok) => requestAnimationFrame(() => ok(document.getAnimations().length)))"));
  }
  return most;
}
async function point6(exe, work) {
  say("Point 6: reduced motion and high contrast");
  const app = await open(exe, path.join(work, "p6"));
  try {
    // the system asks for nothing, so only the player's switch is tested
    await app.page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }, { name: "prefers-contrast", value: "no-preference" }] });
    const moving = await prod(app);
    say(`  with motion on, up to ${moving} animations or transitions ran at once (the probe sees them)`);
    check((await goTo(app, "settings")).shown, "Settings opens");
    await app.page.run(`document.getElementById("lk-still").click()`);
    check(await app.page.run(`document.documentElement.dataset.motion`) === "reduced", "Reduce motion stills the launcher at once");
    const rec = await until(async () => { const r = await kept(app); return r?.motion === "reduced" ? r : null; }, "reduced motion is kept", 5000);
    await reload(app, rec);
    const still = await prod(app);
    check(still === 0, `with Reduce motion on, document.getAnimations() stays empty through clicks, focus, hovering and Tab (${still})`);
    await keep(app, { ...rec, motion: "system" });
    await app.page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await reload(app, rec);
    check((await prod(app)) === 0, "with the system's reduced motion and the record following it, nothing runs either");
    await app.page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }, { name: "prefers-contrast", value: "no-preference" }] });

    check((await goTo(app, "settings")).shown, "Settings opens");
    await app.page.run(`document.getElementById("lk-hc").click()`);
    check(await app.page.run(`document.documentElement.dataset.contrast`) === "more", "High contrast raises the launcher at once");
    let hc = await until(async () => { const r = await kept(app); return r?.highContrast ? r : null; }, "high contrast is kept", 5000);
    const measure = async (what) => {
      let n = 0, unknown = 0;
      for (const [place] of PLACES) {
        await goTo(app, place);
        if (place === "ai") await sleep(150);
        const r = await readable(app, 7, 7);
        n += r.measured; unknown += r.unknown;
        if (r.bad.length) throw new Error(`FAILED: ${what}, ${place}: ${r.bad.length} text pairs under 7 to 1: ${badWords(r)}`);
      }
      return [n, unknown];
    };
    const [m0] = await measure("high contrast from Settings, before a reload");
    check(true, `from the switch: every place's ${m0} text pairs are 7 to 1 or better`);
    await reload(app, hc);
    let total = 0, unknown = 0;
    for (const L of LOOKS) {
      hc = recordOf(L.key, L.home, LAYOUTS[LOOKS.indexOf(L) % LAYOUTS.length][0], { highContrast: true });
      await keep(app, hc);
      await reload(app, hc);
      const [n, u] = await measure(`${L.key} ${L.home} with high contrast`);
      total += n; unknown += u;
    }
    check(!app.errors.length, `high contrast in all ${LOOKS.length} looks on their home ground, every place: ${total} text pairs, each 7 to 1 or better (${unknown} on pictures not measured)`);
    const sysMore = recordOf("parchment", "light", "split");
    await keep(app, sysMore);
    await app.page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-contrast", value: "more" }] });
    await reload(app, sysMore);
    const [n2] = await measure("the system's more contrast");
    check(await app.page.run(`document.documentElement.dataset.contrast`) === "more", `the system's own "more contrast" raises a look kept without it: ${n2} text pairs at 7 to 1`);
    await app.page.send("Emulation.setEmulatedMedia", { features: [] });
  } finally { await app.stop(); }
}

/* ---- point 7 ---- */
async function point7(exe, work, cap) {
  say("Point 7: two copies of the app, different looks and layouts, one live game");
  const lookA = recordOf("seal", "dark", "rail", { motion: "reduced" }), lookB = recordOf("harvest", "light", "ledger", { highContrast: true });
  let a = null, b = null;
  try {
    a = await open(exe, path.join(work, "p7a"), lookA);
    b = await open(exe, path.join(work, "p7b"), lookB);
    const drawn = async (x) => x.page.run(`(() => { const r = document.documentElement.dataset; return r.look + " " + r.layout + " " + r.ground; })()`);
    const [da, db] = [await drawn(a), await drawn(b)];
    check(da === "seal rail dark" && db === "harvest ledger light", `the first copy draws ${da}, the second ${db}`);
    const r = await live(a.page, b.page, null, cap, { names: ["first copy", "second copy"], makerPage: "overture://app/play/banners.html", checkStun: false });
    check(r.over, `the game was played to its end: ${r.moves} moves`);
    check(same(await kept(a), lookA) && same(await kept(b), lookB), "each copy still keeps its own look: the look is never in the game");
    say(`  ok: one state hash on both sides: ${r.fingerprint}`);
  } finally { await a?.stop(); await b?.stop(); }
}

/* ---- the window's ground ---- */
async function pointGround(exe, work) {
  say("The window's ground at start");
  const L = LOOKS.find((x) => x.key === "copper");
  const cases = [
    ["Winter Quarters on its light ground", recordOf("winter", "light", "tabs")],
    ["Copper, follow the system, its dark colours kept", { ...recordOf("copper", "dark", "tiles"), ground: "system" }],
    ["Copper, follow the system, its light colours kept", { ...recordOf("copper", "light", "tiles"), ground: "system" }],
  ];
  let i = 0;
  for (const [what, rec] of cases) {
    const app = await open(exe, path.join(work, `g${i++}`), rec);
    try {
      const dark = await app.page.run("matchMedia('(prefers-color-scheme: dark)').matches");
      const want = shellGround(rec, dark), painted = resolve(rec, { dark }).tokens.ground;
      const got = await windowGround({ page: { evaluate: (e) => app.page.run(e), call: async (m, p) => ({ result: await app.page.send(m, p) }) } });
      check(got === want && want === painted, `${what}, the system ${dark ? "dark" : "light"}: the window opens in ${got}, the ground the page paints`);
      if (rec.ground === "system" && (L.dark.ground === rec.tokens.ground) !== dark) check(want === LOOK_GROUNDS.copper[dark ? "dark" : "light"], "  its colours are for the other side, so the look's own ground for this side is used");
    } finally { await app.stop(); }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  const electron = arg("--electron"), prebuilt = arg("--build");
  if (!electron && !prebuilt) { console.error("needs --electron <Electron's dist folder>"); process.exit(2); }
  const only = new Set((arg("--only") ?? "1,3,4,6,7,ground").split(","));
  const cap = Number(arg("--moves") ?? 2000), shots = arg("--shots") ? path.resolve(arg("--shots")) : null;
  const work = path.resolve(arg("--work") ?? mkdtempSync(path.join(os.tmpdir(), "overture-launcher-exit-")));
  mkdirSync(work, { recursive: true });
  if (shots) mkdirSync(shots, { recursive: true });
  let failed = false;
  const t0 = Date.now();
  try {
    let exe;
    if (prebuilt) exe = path.join(path.resolve(prebuilt), `${NAME}.exe`);
    else {
      say("Building the app");
      execFileSync(process.execPath, [path.join(ROOT, "desktop", "tools", "build.mjs"), "--out", path.join(work, "build"), "--electron", path.resolve(electron)], { stdio: "ignore" });
      exe = path.join(work, "build", `${NAME}.exe`);
    }
    check(existsSync(exe), "a real build");
    if (only.has("ground")) await pointGround(exe, work);
    if (only.has("1")) await point1(exe, work, shots, arg("--looks") ? new Set(arg("--looks").split(",")) : null);
    if (only.has("3")) await point3(exe, work);
    if (only.has("4")) await point4(exe, work);
    if (only.has("6")) await point6(exe, work);
    if (only.has("7")) await point7(exe, work, cap);
    say(`All checks passed (${[...only].join(", ")}) in ${((Date.now() - t0) / 1000).toFixed(0)} s.`);
  } catch (err) {
    failed = true;
    console.error(err.message);
    try { writeFileSync(path.join(work, "failed.txt"), `${err.stack}\n`); } catch { /* the folder went */ }
    console.error(`Work folder kept: ${work}`);
    process.exitCode = 1;
  } finally {
    if (!failed) { try { rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch { say(`(left the work folder: ${work})`); } }
  }
}
