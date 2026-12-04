// SPDX-License-Identifier: AGPL-3.0-or-later
// Look and layout: the launcher's settings place (docs/plans/launcher-ui.md section 3.2, ruling 164). The player picks a
// look, a ground, a ready accent or any of the eleven colours, sees every pair's contrast as they go, mends a failing pair
// with one press, raises contrast, stills motion, picks a layout, and exports or imports a theme file. A failing theme may be
// kept, with a standing warning (ruling 164.4). This place always draws in the Clear look, on the chosen ground, so the way
// back stays readable; beside it a small launcher drawn in the chosen colours shows the look as it is picked (cold review
// beta-1, S3).
// It is shown only in the desktop app; the website keeps its one look and never shows it.
import { ACCENTS, LAYOUTS, LOOKS, NAMES, THEME_MAX, TOKENS, applyLook, check, fixAll, fixPair, fromAccent, loadLook, lookOf, normalise, pairWords, presetRecord, readTheme, saveLook, sheet, system, writeTheme } from "./looks.js";
import { makeBridge } from "./bridge.js";
// skins hook: Words and look for every game at once (src/skins/skins.js, the one kept capo-skin choice). Shown only while test
// skins are on (site/words.js: the app's test build, or the website's test flag), so a player never meets a test skin.
import { currentSkin, setSkin, skinsShown, testSkins } from "../src/skins/skins.js";
import { known } from "./words.js";
// skins hook: Make my own words, the skin file editor (site/skinedit.js), shown with the test skins
import { skinEditor, syncSkins } from "./skinedit.js";

const HEX = /^#[0-9a-f]{6}$/i;
/** The colours shown under each look's name. */
const STRIP = ["ground", "surface", "ink", "accent", "focus"];

/** Builds one element: el(doc, tag, attributes, ...children), children being elements or text. Text is always text. */
function el(doc, tag, attrs = {}, ...kids) {
  const e = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v === true ? "" : String(v));
  for (const k of kids) if (k !== null && k !== undefined && k !== false) e.append(typeof k === "string" ? doc.createTextNode(k) : k);
  return e;
}
const swatch = (doc, hex) => { const s = el(doc, "span", { class: "lk-sw", "aria-hidden": "true" }); s.style.setProperty("background", hex); return s; };

/** The preview: a small launcher in the chosen look and layout, made of plain boxes and words, read as one picture. */
function previewOf(doc, picture) {
  const box = el(doc, "div", { class: "lk-preview", role: "img" });
  const pic = picture ? el(doc, "img", { src: picture, alt: "", width: "160", height: "100" }) : null;
  const hero = el(doc, "div", { class: "lk-pv-hero" }, el(doc, "div", { class: "lk-pv-pic" }, pic),
    el(doc, "div", { class: "lk-pv-says" }, el(doc, "span", { class: "lk-pv-eye" }, "Last played"), el(doc, "span", { class: "lk-pv-h" }, "Capo"),
      el(doc, "span", { class: "lk-pv-p" }, "Poland, turn 12."), el(doc, "span", { class: "lk-pv-btn" }, "Continue")));
  const card = (name, says) => el(doc, "div", { class: "lk-pv-card" }, el(doc, "span", { class: "lk-pv-name" }, name), el(doc, "span", { class: "lk-pv-p" }, says), el(doc, "span", { class: "lk-pv-ghost" }, "Play"));
  box.append(
    el(doc, "div", { class: "lk-pv-top" }, el(doc, "span", { class: "lk-pv-mark" }), "Overture of Empires"),
    el(doc, "div", { class: "lk-pv-body" },
      el(doc, "div", { class: "lk-pv-nav" }, el(doc, "span", { class: "lk-pv-here" }, "Home"), el(doc, "span", {}, "Continue"), el(doc, "span", {}, "Library")),
      el(doc, "div", { class: "lk-pv-room" }, hero, el(doc, "div", { class: "lk-pv-cards" }, card("Brass and Banners", "Take the world map."), card("The Island Fable", "A hex island war.")),
        el(doc, "span", { class: "lk-pv-focus" }, "Focus"))));
  return box;
}

/** The ground a record draws on now: light or dark. */
const groundNow = (rec, sys) => (rec.ground === "system" ? (sys.dark ? "dark" : "light") : rec.ground);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "look";

/**
 * Draws the settings place into host. opts: { onChange(record), record, bridge (the page's bridge, for the theme file),
 * shell (the shell's bridge, for prefs; globalThis.bridge by default), sys (what the system asks), delay (ms before a change
 * is kept) }. Answers { state(), flush() }: state() is the record now, flush() keeps any change still waiting.
 */
export function settingsView(host, opts = {}) {
  const doc = host.ownerDocument || globalThis.document, onChange = opts.onChange || (() => {}), delay = opts.delay ?? 300;
  const sys = opts.sys || system(doc?.defaultView || globalThis), shell = opts.shell === undefined ? globalThis.bridge : opts.shell;
  let b = opts.bridge || null;
  const bridge = () => (b ||= makeBridge());
  const given = normalise(opts.record);
  let rec = given.ok ? given.record : presetRecord("tent", "dark", { layout: "split" });
  let timer = null, waiting = null;

  // this place draws in Clear, on the chosen ground, whatever look the player picks; raised with the rest when high contrast
  // is on. The preview beside it draws in the look itself. Its own sheets are added here, so the launcher's Settings place is
  // styled as the dialog is.
  sheet(doc, "looks.css");
  sheet(doc, "settings.css");
  const preview = previewOf(doc, opts.picture);
  const clear = () => {
    applyLook(presetRecord("clear", groundNow(rec, sys), { highContrast: rec.highContrast }), host, sys);
    applyLook(rec, preview, sys);
    preview.setAttribute("aria-label", `Preview: ${rec.name}, ${groundNow(rec, sys)} ground, ${(LAYOUTS.find(([k]) => k === rec.layout) || LAYOUTS[3])[1]}.`);
  };
  clear();
  host.setAttribute("class", `${host.getAttribute?.("class") || ""} lk-set`.trim());

  const status = el(doc, "p", { class: "lk-status", role: "status", "aria-live": "polite" });
  const say = (w) => { status.textContent = w; };
  const warn = el(doc, "div", { class: "lk-warn", hidden: true });
  const warnText = el(doc, "p", {}), fixEvery = el(doc, "button", { type: "button", class: "lk-btn" }, "Fix every failing pair");
  warn.append(el(doc, "span", { class: "lk-mark", "aria-hidden": "true" }, "✕"), warnText, fixEvery);

  // the look: sixteen, each with its name, its spirit and a strip of its colours
  const lookSet = el(doc, "fieldset", { class: "lk-looks" }, el(doc, "legend", {}, "Look"));
  const strips = [];
  const lookRadios = LOOKS.map((L) => {
    const r = el(doc, "input", { type: "radio", name: "lk-look", value: L.key, id: `lk-look-${L.key}` });
    const sws = STRIP.map((k) => swatch(doc, L[L.home][k])), strip = el(doc, "span", { class: "lk-strip", "aria-hidden": "true" }, ...sws);
    strips.push([L, sws]);
    lookSet.append(el(doc, "label", { for: `lk-look-${L.key}`, class: "lk-look" }, r, el(doc, "span", { class: "lk-look-name" }, L.name), el(doc, "span", { class: "lk-look-says" }, L.spirit), strip));
    r.addEventListener("change", () => { if (r.checked) pickLook(L.key); });
    return r;
  });

  // the ground
  const groundSet = el(doc, "fieldset", { class: "lk-row" }, el(doc, "legend", {}, "Ground"));
  const groundRadios = [["dark", "Dark"], ["light", "Light"], ["system", "Follow the system"]].map(([k, n]) => {
    const r = el(doc, "input", { type: "radio", name: "lk-ground", value: k, id: `lk-ground-${k}` });
    groundSet.append(el(doc, "label", { for: `lk-ground-${k}`, class: "lk-choice" }, r, n));
    r.addEventListener("change", () => { if (r.checked) pickGround(k); });
    return r;
  });
  groundSet.append(el(doc, "p", { class: "lk-note" }, "Every look has a dark and a light ground. The colours under each look follow the ground you pick."));

  // the ready accents, each a whole set already checked
  const accentSet = el(doc, "fieldset", { class: "lk-accents" }, el(doc, "legend", {}, "Ready accents"), el(doc, "p", { class: "lk-note" }, "Each one is checked: every pair passes. Picking one starts again from the look's own colours."));
  const accentRow = el(doc, "div", { class: "lk-accent-row" });
  accentSet.append(accentRow);

  // the eleven colours
  const colourSet = el(doc, "fieldset", { class: "lk-colours" }, el(doc, "legend", {}, "Colours"));
  const pickers = {}, hexes = {};
  for (const k of TOKENS) {
    const pick = el(doc, "input", { type: "color", id: `lk-c-${k}`, "aria-label": `${NAMES[k]}, colour picker` });
    const hex = el(doc, "input", { type: "text", id: `lk-x-${k}`, maxlength: 7, spellcheck: "false", autocomplete: "off", inputmode: "text", "aria-describedby": "lk-hex-help" });
    colourSet.append(el(doc, "div", { class: "lk-colour" }, el(doc, "label", { for: `lk-x-${k}` }, NAMES[k]), pick, hex));
    pick.addEventListener("input", () => setColour(k, pick.value));
    hex.addEventListener("input", () => {
      const v = hex.value.trim(), ok = HEX.test(v);
      hex.setAttribute("aria-invalid", String(!ok));
      if (ok) setColour(k, v.toLowerCase());
    });
    // a field left holding something that is not a colour goes back to the colour in use, and says so
    hex.addEventListener("blur", () => {
      if (hex.getAttribute("aria-invalid") !== "true") return;
      hex.setAttribute("aria-invalid", "false");
      hex.value = rec.tokens[k];
      say(`Not a colour. ${NAMES[k]} stays ${rec.tokens[k]}.`);
    });
    pickers[k] = pick; hexes[k] = hex;
  }
  colourSet.append(el(doc, "p", { class: "lk-note", id: "lk-hex-help" }, "Six-digit hex, such as #1b2c43."));
  const buildBtn = el(doc, "button", { type: "button", class: "lk-btn" }, "Build the rest from one accent");
  colourSet.append(el(doc, "p", { class: "lk-note" }, "Pick the accent above, then build: the rest is made from its hue and always passes."), buildBtn);

  // the live contrast table
  const body = el(doc, "tbody", {});
  const sum = el(doc, "p", { class: "lk-sum", id: "lk-sum" });
  const table = el(doc, "table", { class: "lk-pairs", "aria-describedby": "lk-sum" },
    el(doc, "caption", {}, "Contrast, pair by pair"),
    el(doc, "thead", {}, el(doc, "tr", {}, ...["Pair", "Ratio", "Needs", "Result", "Mend"].map((h) => el(doc, "th", { scope: "col" }, h)))), body);
  const fixAllBtn = el(doc, "button", { type: "button", class: "lk-btn" }, "Fix every failing pair");

  // contrast and motion
  const hc = el(doc, "input", { type: "checkbox", id: "lk-hc" }), still = el(doc, "input", { type: "checkbox", id: "lk-still" });
  const access = el(doc, "fieldset", { class: "lk-row" }, el(doc, "legend", {}, "Reading and motion"),
    el(doc, "label", { for: "lk-hc", class: "lk-choice" }, hc, "High contrast: text 7 to 1, focus 4.5 to 1"),
    el(doc, "label", { for: "lk-still", class: "lk-choice" }, still, "Reduce motion"),
    el(doc, "p", { class: "lk-note" }, "The system's own settings for contrast and motion are always honoured."));

  const parts = {}, links = {}, anchors = {}, heads = {}; // p68: the place's parts and their links in the index, made below
  // skins hook: the words and look of every table game, a test choice; it waits for the test flag (opts.skinsReady, else words.js known())
  const skinSet = el(doc, "fieldset", { class: "lk-row lk-skins", hidden: true }, el(doc, "legend", {}, "Words and look"));
  const skinsNote = el(doc, "p", { class: "lk-note" }, "For testing. It changes the words and the board look in every game, and nothing else: the rules, saves, links and replays stay the same.");
  let editor = null;
  const drawSkins = () => {
    const shown = skinsShown();
    skinSet.hidden = shown.length < 2;
    // p68: the part and its place in the index are there only with the test skins
    if (parts.words) parts.words.hidden = links.words.hidden = skinSet.hidden;
    if (skinSet.hidden) return;
    if (!editor && testSkins()) editor = skinEditor(doc, { bridge: bridge(), btn: "lk-btn", onSaved: () => drawSkins() });
    const labels = shown.map((s) => {
      const r = el(doc, "input", { type: "radio", name: "lk-skin", value: s.id, id: `lk-skin-${s.id}` });
      r.checked = currentSkin().id === s.id;
      r.addEventListener("change", () => { if (r.checked && setSkin(s.id)) say(`${s.name}. Every game now uses these words and its look.`); });
      return el(doc, "label", { for: `lk-skin-${s.id}`, class: "lk-choice" }, r, s.name);
    });
    skinSet.replaceChildren(skinSet.firstChild, ...labels, skinsNote, ...(editor ? [editor] : []));
  };
  drawSkins();
  // the app's kept skin files are read in once the test flag is known, so a skin made last time is offered again
  Promise.resolve().then(() => (opts.skinsReady || known)()).then(() => (testSkins() ? syncSkins(bridge()) : 0)).then(drawSkins, () => {});

  // the layout
  const layoutSet = el(doc, "fieldset", { class: "lk-row" }, el(doc, "legend", {}, "Layout"));
  const layoutRadios = LAYOUTS.map(([k, n]) => {
    const r = el(doc, "input", { type: "radio", name: "lk-layout", value: k, id: `lk-layout-${k}` });
    layoutSet.append(el(doc, "label", { for: `lk-layout-${k}`, class: "lk-choice" }, r, n));
    r.addEventListener("change", () => { if (r.checked) change({ ...rec, layout: k }, `${n}. The places and their order stay the same.`); });
    return r;
  });

  // the theme file, and the way back
  const exportBtn = el(doc, "button", { type: "button", class: "lk-btn" }, "Export this theme");
  const file = el(doc, "input", { type: "file", id: "lk-file", accept: ".json,application/json" });
  const out = el(doc, "textarea", { class: "lk-out", readonly: true, rows: 6, "aria-label": "Theme file text", hidden: true });
  const resetBtn = el(doc, "button", { type: "button", class: "lk-btn" }, "Back to the preset");
  const files = el(doc, "fieldset", { class: "lk-row" }, el(doc, "legend", {}, "Theme file"),
    exportBtn, el(doc, "label", { for: "lk-file", class: "lk-file" }, "Import a theme file", file), out);

  // p68: the place in five parts under a sticky index, so it is not one long scroll. A link moves the focus to its part's
  // heading, so Tab goes on from there; the index draws in Clear with the rest. opts.sound: the launcher's Sounds box, moved in.
  const part = (key, name, ...kids) => {
    const h = el(doc, "h3", { id: `lk-h-${key}`, class: "lk-part-h", tabindex: "-1" }, name);
    parts[key] = el(doc, "section", { class: "lk-part", id: `lk-part-${key}`, "aria-labelledby": `lk-h-${key}` }, h, ...kids); heads[key] = h;
    const a = el(doc, "a", { href: `#lk-part-${key}`, class: "lk-to" }, name);
    a.addEventListener("click", (ev) => { ev?.preventDefault?.(); goTo(key); }); // never the page's address: the launcher reads it
    links[key] = el(doc, "li", {}, a); anchors[key] = a;
    return parts[key];
  };
  const win = doc.defaultView || globalThis, smooth = () => !(rec.motion === "reduced" || win.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  let chosenAt = 0;
  const here = (key) => { for (const [k, a] of Object.entries(anchors)) a.setAttribute("aria-current", String(k === key)); };
  function goTo(key) {
    const sec = parts[key];
    sec.scrollIntoView?.({ block: "start", behavior: smooth() ? "smooth" : "auto" });
    heads[key].focus?.({ preventScroll: true });
    here(key); chosenAt = Date.now(); // the part chosen stays marked while the scroll to it plays out

  }
  const sections = [
    part("look", "Look", lookSet, groundSet),
    part("layout", "Layout", layoutSet),
    part("colours", "Colours", accentSet, colourSet, el(doc, "section", { class: "lk-check", "aria-label": "Contrast" }, table, sum, fixAllBtn), files, el(doc, "p", {}, resetBtn)),
    part("words", "Words and look", skinSet),
    part("motion", "Sound and motion", access, ...(opts.sound ? [opts.sound] : [])),
  ];
  const index = el(doc, "nav", { class: "lk-index", "aria-label": "Parts of Settings" }, el(doc, "ul", {}, ...Object.values(links)));
  here("look");
  // the part in view is marked in the index as the page (or the box it is in) scrolls: the last part whose top has
  // reached the index's foot, else the first; the last part once the end is in sight
  let ticking = false;
  const read = () => { ticking = false; if (!host.isConnected || Date.now() - chosenAt < 1000) return; const foot = index.getBoundingClientRect().bottom + 40, shown = sections.filter((sec) => !sec.hidden), end = shown.at(-1).getBoundingClientRect().bottom <= win.innerHeight + 2, at = end ? shown.at(-1) : shown.filter((sec) => sec.getBoundingClientRect().top <= foot).pop() || shown[0]; here(at.id.slice(8)); };
  doc.addEventListener?.("scroll", () => { if (!ticking) { ticking = true; win.requestAnimationFrame(read); } }, { capture: true, passive: true });
  host.replaceChildren(warn, preview, el(doc, "div", { class: "lk-edit" }, index, ...sections, status));
  drawSkins();

  /* ---- changes ---- */
  let told = false;
  function keep() {
    clearTimeout(timer);
    timer = null;
    waiting = saveLook(rec, shell).then((ok) => {
      if (!ok && !told) { told = true; say(`${status.textContent} This app cannot keep your look yet: it lasts until the window closes.`.trim()); }
      return ok;
    });
    return waiting;
  }
  let touched = false; // a change made before the kept record has been read wins over it
  function change(next, words) {
    const was = warnText.textContent;
    touched = true;
    rec = next;
    paint();
    onChange(rec);
    clearTimeout(timer);
    if (delay > 0) timer = setTimeout(keep, delay); else keep();
    // a pair that breaks is said, not only drawn: the warning's words join the status line when they change
    const now = warnText.textContent, told = now && now !== was ? now : "";
    if (words || told) say([words, told].filter(Boolean).join(" "));
  }
  const lifted = (t) => (rec.highContrast ? fixAll(t, { hc: true }) : t);
  function pickLook(key) {
    const g = groundNow(rec, sys), next = presetRecord(key, g, { layout: rec.layout, motion: rec.motion, highContrast: rec.highContrast });
    next.ground = rec.ground;
    next.tokens = lifted(next.tokens);
    change(next, `${lookOf(key).name}.`);
  }
  function pickGround(k) {
    const g = k === "system" ? (sys.dark ? "dark" : "light") : k, L = lookOf(rec.base);
    change({ ...rec, ground: k, name: L.name, tokens: lifted({ ...L[g] }) });
  }
  function setColour(k, v) { change({ ...rec, name: "My look", tokens: { ...rec.tokens, [k]: v } }); }
  const failing = () => check(rec.tokens, { hc: rec.highContrast }).filter((p) => !p.ok);
  function mendAll() {
    const n = failing().length;
    change({ ...rec, name: "My look", tokens: fixAll(rec.tokens, { hc: rec.highContrast }) }, n ? `Mended ${n === 1 ? "1 pair" : `${n} pairs`}. Every pair passes.` : "Every pair already passes.");
  }

  fixEvery.addEventListener("click", mendAll);
  fixAllBtn.addEventListener("click", mendAll);
  buildBtn.addEventListener("click", () => change({ ...rec, name: "My look", tokens: lifted(fromAccent(rec.tokens.accent, groundNow(rec, sys))) }, "Built from the accent. Every pair passes."));
  hc.addEventListener("change", () => change({ ...rec, highContrast: hc.checked, tokens: hc.checked ? fixAll(rec.tokens, { hc: true }) : rec.tokens }, hc.checked ? "High contrast is on." : "High contrast is off. Back to the preset gives the look's own colours."));
  still.addEventListener("change", () => change({ ...rec, motion: still.checked ? "reduced" : "system" }, still.checked ? "Motion is reduced." : "Motion follows the system."));
  resetBtn.addEventListener("click", () => {
    const L = lookOf(rec.base), g = groundNow(rec, sys);
    change({ ...rec, name: L.name, tokens: lifted({ ...L[g] }) }, `Back to ${L.name}'s own colours.`);
  });
  exportBtn.addEventListener("click", async () => {
    const text = writeTheme(rec);
    out.hidden = true;
    try {
      const r = await bridge().saves.write("theme", `overture-look-${slug(rec.name)}`, JSON.parse(text));
      say(r ? "The theme file is saved." : "Not saved.");
    } catch {
      out.value = text; out.hidden = false;
      say("The app could not save the theme file. Its text is below: copy it into a file ending in .json.");
    }
  });
  file.addEventListener("change", async () => {
    const f = file.files?.[0];
    if (!f) return;
    if (f.size > THEME_MAX) { say("That file is too large to be a theme. A theme is at most 2 KB."); file.value = ""; return; }
    let text = "";
    try { text = await f.text(); } catch { say("That file could not be read."); return; }
    file.value = "";
    const got = readTheme(text);
    if (!got.ok) { say(`Not imported. ${got.why}`); return; }
    const n = check(got.record.tokens, { hc: got.record.highContrast }).filter((p) => !p.ok).length;
    change(got.record, `Imported ${got.record.name}. ${n ? `${n === 1 ? "1 pair fails" : `${n} pairs fail`} the contrast check; Fix mends them.` : "Every pair passes."}`);
  });

  /* ---- drawing ---- */
  function paint() {
    const g = groundNow(rec, sys);
    clear();
    for (const r of lookRadios) r.checked = r.value === rec.base;
    for (const [L, sws] of strips) STRIP.forEach((k, i) => sws[i].style.setProperty("background", L[g][k])); // each look's colours on the ground picked
    for (const r of groundRadios) r.checked = r.value === rec.ground;
    for (const r of layoutRadios) r.checked = r.value === rec.layout;
    hc.checked = rec.highContrast;
    still.checked = rec.motion === "reduced";
    accentRow.replaceChildren(...ACCENTS(rec.base, g).map((a) => {
      const btn = el(doc, "button", { type: "button", class: "lk-accent", "aria-pressed": String(rec.tokens.accent === a.accent) }, swatch(doc, a.accent), a.name);
      btn.addEventListener("click", () => change({ ...rec, name: `${lookOf(rec.base).name}, ${a.name}`, tokens: lifted({ ...a.tokens }) }, `${a.name} accent.`));
      return btn;
    }));
    for (const k of TOKENS) {
      pickers[k].value = rec.tokens[k];
      if (doc.activeElement !== hexes[k]) hexes[k].value = rec.tokens[k];
    }
    const rows = check(rec.tokens, { hc: rec.highContrast });
    body.replaceChildren(...rows.map((p) => {
      const sample = el(doc, "span", { class: "lk-sample", "aria-hidden": "true" }, "Aa");
      sample.style.setProperty("color", rec.tokens[p.a]);
      sample.style.setProperty("background", rec.tokens[p.b]);
      const mend = el(doc, "td", {});
      if (!p.ok) {
        const fix = el(doc, "button", { type: "button", class: "lk-btn lk-sm", "aria-label": `Fix ${NAMES[p.a].toLowerCase()} on ${NAMES[p.b].toLowerCase()}` }, "Fix");
        fix.addEventListener("click", () => { change({ ...rec, name: "My look", tokens: fixPair(rec.tokens, p.a, p.b, { hc: rec.highContrast }) }, `Mended: ${NAMES[p.a].toLowerCase()} on ${NAMES[p.b].toLowerCase()}.`); fixAllBtn.focus?.(); });
        mend.append(fix);
      }
      return el(doc, "tr", { class: p.ok ? "lk-ok" : "lk-no" },
        el(doc, "th", { scope: "row" }, sample, `${NAMES[p.a]} on ${NAMES[p.b].toLowerCase()}`),
        el(doc, "td", {}, `${p.ratio.toFixed(2)} to 1`), el(doc, "td", {}, `${p.need} to 1`),
        el(doc, "td", { class: "lk-res" }, p.ok ? "✓ Pass" : "✕ Fail"), mend);
    }));
    const bad = rows.filter((p) => !p.ok);
    sum.textContent = bad.length ? `${bad.length} of ${rows.length} pairs fail.` : `All ${rows.length} pairs pass${rec.highContrast ? " at the high-contrast bar" : ""}.`;
    warn.hidden = !bad.length;
    warnText.textContent = bad.length ? `This theme is hard to read. ${pairWords(bad[0])}${bad.length > 1 ? ` ${bad.length - 1} more ${bad.length === 2 ? "pair fails" : "pairs fail"}.` : ""} You may keep it; Fix mends it.` : "";
  }
  paint();
  if (!opts.record && shell) loadLook(shell).then((r) => { if (!touched) { rec = r; paint(); } });
  return {
    state: () => rec,
    flush: () => (timer ? keep() : waiting || Promise.resolve(false)),
  };
}

/** Opens Look and layout in a dialog over the page. Each change is painted on the page at once and told to the page's
 *  startLook (an "overture-look" event), so the standing warning and the system's changes follow it. */
export async function openSettings(doc = globalThis.document, shell = globalThis.bridge) {
  sheet(doc, "looks.css");
  sheet(doc, "settings.css");
  let dlg = doc.getElementById("lk-dialog");
  if (!dlg) {
    dlg = el(doc, "dialog", { id: "lk-dialog", class: "lk-dialog", "aria-labelledby": "lk-title" });
    const close = el(doc, "button", { type: "button", class: "lk-btn" }, "Close");
    const place = el(doc, "div", {});
    dlg.append(el(doc, "header", { class: "lk-head" }, el(doc, "h2", { id: "lk-title" }, "Look and layout"), close),
      el(doc, "p", { class: "lk-note" }, "These settings always draw in the Clear look, so they stay readable whatever you choose."), place);
    close.addEventListener("click", () => dlg.close());
    doc.body.append(dlg);
    const win = doc.defaultView || globalThis, sys = system(win), record = await loadLook(shell);
    applyLook(presetRecord("clear", sys.dark ? "dark" : "light"), dlg, sys);
    settingsView(place, { record, shell, onChange: (r) => {
      applyLook(r);
      try { win.dispatchEvent(new win.CustomEvent("overture-look", { detail: r })); } catch { /* nothing listens */ }
    } });
  }
  dlg.showModal();
  return dlg;
}
