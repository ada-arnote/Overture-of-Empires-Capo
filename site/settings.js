// SPDX-License-Identifier: AGPL-3.0-or-later
// Look and layout: the launcher's settings place (docs/plans/launcher-ui.md section 3.2, ruling 164; the themes plan,
// docs/plans/launcher-themes.md sections 5 and 6, ruling 167). The player picks a theme (the five, then Classic, then three
// My theme slots), a preset, a surface tone, an accent (the theme's own, a ready one, or any colour, with its contrast read
// out and the nearest readable colour offered first), density, corners, text size, the side panel, the game icons (emblems or line art), or any of the eleven
// colours, sees every pair's contrast as they go, mends a failing pair
// with one press, raises contrast, stills motion, picks a layout, and exports or imports a theme file. A failing theme may be
// kept, with a standing warning (ruling 164.4). This place always draws in the Clear look, on the chosen ground, so the way
// back stays readable; beside it a small launcher drawn in the chosen colours shows the look as it is picked (cold review
// beta-1, S3).
// It is shown only in the desktop app; the website keeps its one look and never shows it.
import { ACCENTS, GROUPS, LATER_LAYOUTS, LAYOUTS, NAMES, SLOTS, THEME_MAX, TOKENS, accentReadout, applyLook, check, defaultRecord, ratio, fixAll, fixPair, fromAccent, loadLook, loadMyLooks, lookGroup, lookOf, normalise, pairWords, presetOf, presetRecord, readTheme, saveLook, saveMyLooks, sheet, system, tonesOf, withAccent, writeTheme } from "./looks.js";
import { makeBridge } from "./bridge.js";
// "Table cloth follows the look" (ruling 166 point 2, unified-ui.md 3.5): the one switch, kept where every game reads it
import { CLOTHS, CLOTH_KEY, clothChosen } from "./tablelook.js";
// skins hook: Words and look for every game at once (src/skins/skins.js, the one kept capo-skin choice). Shown only while test
// skins are on (site/words.js: the app's test build, or the website's test flag), so a player never meets a test skin.
import { currentSkin, setSkin, skinsShown, testSkins } from "../src/skins/skins.js";
import { known } from "./words.js";
// skins hook: Make my own words, the skin file editor (site/skinedit.js), shown with the test skins
import { skinEditor, syncSkins } from "./skinedit.js";

const HEX = /^#[0-9a-f]{6}$/i;
const ratio2 = (a, b) => ratio(a, b).toFixed(1);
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
      el(doc, "div", { class: "lk-pv-room" }, hero, el(doc, "div", { class: "lk-pv-cards" }, card("Concerto of Conquest", "Take the world map."), card("Shanty of the Shores", "A hex island war.")),
        el(doc, "span", { class: "lk-pv-focus" }, "Focus"))));
  return box;
}

/** The tone a record draws on now: dark, dim or light. */
const groundNow = (rec, sys) => (rec.ground === "system" ? (sys.dark ? "dark" : "light") : rec.ground);
/** The choices of the new controls (plan 5.1), as [value, words]. */
const TONE_CHOICES = [["dark", "Dark"], ["dim", "Dim"], ["light", "Light"], ["system", "Follow the system"]];
const DENSITY_CHOICES = [["cozy", "Cozy"], ["compact", "Compact"]];
const RADIUS_CHOICES = [["look", "The theme's own"], ["square", "Square"], ["slight", "Slight"], ["soft", "Soft"], ["round", "Round"]];
const SCALE_CHOICES = [[100, "100%"], [110, "110%"], [125, "125%"], [150, "150%"]];
const PANEL_CHOICES = [["show", "Show"], ["hide", "Hide"]];
const ICON_CHOICES = [["emblem", "Emblems"], ["line", "Line art"]];
/** A slot's name: what the shell takes (desktop/prefs.js): letters, digits, spaces and simple punctuation, 40 at most. */
const slotName = (s, i) => (String(s || "").replace(/[^\p{L}\p{M}\p{N} '’.,!?&()_-]/gu, "").trim().slice(0, 40) || `My theme ${i + 1}`);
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
  let rec = given.ok ? given.record : defaultRecord();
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
    preview.setAttribute("aria-label", `Preview: ${rec.name}, ${groundNow(rec, sys)} tone, ${(LAYOUTS.find(([k]) => k === rec.layout) || LAYOUTS[0])[1]}.`);
  };
  clear();
  host.setAttribute("class", `${host.getAttribute?.("class") || ""} lk-set`.trim());

  const status = el(doc, "p", { class: "lk-status", role: "status", "aria-live": "polite" });
  const say = (w) => { status.textContent = w; };
  const warn = el(doc, "div", { class: "lk-warn", hidden: true });
  const warnText = el(doc, "p", {}), fixEvery = el(doc, "button", { type: "button", class: "lk-btn" }, "Fix every failing pair");
  warn.append(el(doc, "span", { class: "lk-mark", "aria-hidden": "true" }, "✕"), warnText, fixEvery);

  /** A row of radio choices: [value, words]; pick(value) on a change. Answers the radios. */
  const choiceRow = (set, name, choices, pick) => choices.map(([k, n]) => {
    const r = el(doc, "input", { type: "radio", name, value: k, id: `${name}-${k}` });
    set.append(el(doc, "label", { for: `${name}-${k}`, class: "lk-choice" }, r, n));
    r.addEventListener("change", () => { if (r.checked) pick(k, n); });
    return r;
  });

  // the theme: the five first, then Classic (folded unless the look is a Classic one), then the three My theme slots
  const lookSet = el(doc, "fieldset", { class: "lk-looks" }, el(doc, "legend", {}, "Theme"));
  const strips = [], groups = {};
  const lookRadios = [];
  for (const [g, gname] of GROUPS) {
    const box = g === "classic" ? el(doc, "details", { class: "lk-group lk-classic" }, el(doc, "summary", {}, gname)) : el(doc, "div", { class: "lk-group", role: "group", "aria-label": gname }, el(doc, "p", { class: "lk-group-h", "aria-hidden": "true" }, gname));
    groups[g] = box;
    for (const L of lookGroup(g)) {
      const r = el(doc, "input", { type: "radio", name: "lk-look", value: L.key, id: `lk-look-${L.key}` });
      const sws = STRIP.map((k) => swatch(doc, L[L.home][k])), strip = el(doc, "span", { class: "lk-strip", "aria-hidden": "true" }, ...sws);
      strips.push([L, sws]);
      box.append(el(doc, "label", { for: `lk-look-${L.key}`, class: "lk-look" }, r, el(doc, "span", { class: "lk-look-name" }, L.name), el(doc, "span", { class: "lk-look-says" }, L.spirit), strip));
      r.addEventListener("change", () => { if (r.checked) pickLook(L.key); });
      lookRadios.push(r);
    }
    lookSet.append(box);
  }
  if (lookOf(rec.base).group === "classic") groups.classic.setAttribute("open", ""); // open when the kept look is Classic

  // My themes: three slots, each a whole record, kept through prefs as "mylooks"
  let slots = Array.from({ length: SLOTS }, () => null);
  const slotSet = el(doc, "fieldset", { class: "lk-slots" }, el(doc, "legend", {}, "My themes"));
  const slotNameBox = el(doc, "input", { type: "text", id: "lk-slot-name", maxlength: 40, autocomplete: "off", spellcheck: "false" });
  slotSet.append(el(doc, "p", { class: "lk-choice" }, el(doc, "label", { for: "lk-slot-name" }, "Name to keep it under"), slotNameBox));
  const slotRows = el(doc, "div", { class: "lk-slot-rows" });
  slotSet.append(slotRows, el(doc, "p", { class: "lk-note" }, "A slot keeps the whole look: theme, tone, colours, layout and sizes. It also exports as a theme file."));

  // presets for this theme: each fills the controls below; it is not a mode
  const presetSet = el(doc, "fieldset", { class: "lk-presets" }, el(doc, "legend", {}, "Presets for this theme"));
  const presetRow = el(doc, "div", { class: "lk-preset-row" }), presetNote = el(doc, "p", { class: "lk-note" });
  presetSet.append(presetRow, presetNote);

  // the surface tone
  const groundSet = el(doc, "fieldset", { class: "lk-row" }, el(doc, "legend", {}, "Surface tone"));
  const groundRadios = choiceRow(groundSet, "lk-ground", TONE_CHOICES, (k) => pickGround(k));
  groundSet.append(el(doc, "p", { class: "lk-note" }, "Every theme has a dark and a light set, and Dim between them. The colours follow the tone you pick."));
  // the table's cloth (unified-ui.md 3.5): off by default; on, every game's cloth and the rule round it take this theme's ground and line
  const clothSet = el(doc, "fieldset", { class: "lk-row" }, el(doc, "legend", {}, "Table cloth"));
  const clothRadios = choiceRow(clothSet, "lk-cloth", CLOTHS, (k) => {
    try { const st = (doc.defaultView || globalThis).localStorage; if (k === "look") st.setItem(CLOTH_KEY, "look"); else st.removeItem(CLOTH_KEY); } catch { /* storage refused: the games keep their style's cloth */ }
    say(k === "look" ? "The table cloth follows the theme in every game." : "Each game's table cloth is its board style's own.");
  });
  clothSet.append(el(doc, "p", { class: "lk-note" }, "Only the cloth and the line round it change. The board, its pieces and the seat colours keep their style."));

  // size and shape: density, corners, text size, the side panel (plan 5.1)
  const densitySet = el(doc, "fieldset", { class: "lk-row" }, el(doc, "legend", {}, "Density"));
  const densityRadios = choiceRow(densitySet, "lk-density", DENSITY_CHOICES, (k, n) => change({ ...rec, density: k }, `${n}.${k === "compact" && sys.coarse ? " On a touch screen the launcher stays cozy." : ""}`));
  densitySet.append(el(doc, "p", { class: "lk-note" }, "Compact fits more rows in view. Main buttons stay full size, and on a touch screen the launcher stays cozy."));
  const radiusSet = el(doc, "fieldset", { class: "lk-row" }, el(doc, "legend", {}, "Corners"));
  const radiusRadios = choiceRow(radiusSet, "lk-radius", RADIUS_CHOICES, (k, n) => change({ ...rec, radius: k }, `Corners: ${n.toLowerCase()}.`));
  const scaleSet = el(doc, "fieldset", { class: "lk-row" }, el(doc, "legend", {}, "Text size"));
  const scaleRadios = choiceRow(scaleSet, "lk-scale", SCALE_CHOICES, (k, n) => change({ ...rec, scale: k }, `Text size ${n}.`));
  const panelSet = el(doc, "fieldset", { class: "lk-row" }, el(doc, "legend", {}, "Side panel, At the table"));
  const panelRadios = choiceRow(panelSet, "lk-panel", PANEL_CHOICES, (k) => change({ ...rec, panel: k }, k === "show" ? "The side panel shows where the layout has one." : "The side panel is hidden."));
  // the games' icons (ruling 187, site/gameicons.css): emblems or line art, both painted in the theme's colours
  const iconSet = el(doc, "fieldset", { class: "lk-row" }, el(doc, "legend", {}, "Game icons"));
  const iconRadios = choiceRow(iconSet, "lk-icons", ICON_CHOICES, (k, n) => change({ ...rec, icons: k }, `Game icons: ${n.toLowerCase()}.`));
  iconSet.append(el(doc, "p", { class: "lk-note" }, "Two drawings of each game's icon. Both take the theme's colours."));

  // the ready accents, each a whole set already checked
  const accentSet = el(doc, "fieldset", { class: "lk-accents" }, el(doc, "legend", {}, "Accent"), el(doc, "p", { class: "lk-note" }, "The theme's own, a ready accent (each checked: every pair passes), or any colour. Picking one starts again from the theme's own colours."));
  const ownAccent = el(doc, "button", { type: "button", class: "lk-accent-own" });
  const accentRow = el(doc, "div", { class: "lk-accent-row" });
  const any = el(doc, "input", { type: "color", id: "lk-any" });
  // the readout: the asked-for colour against the three grounds, in words, live; the nearest readable colour offered first
  const readout = el(doc, "p", { class: "lk-readout", id: "lk-readout" });
  const useNear = el(doc, "button", { type: "button", class: "lk-btn", hidden: true }), keepMine = el(doc, "button", { type: "button", class: "lk-btn", hidden: true }, "Keep mine anyway");
  accentSet.append(ownAccent, accentRow, el(doc, "p", { class: "lk-choice" }, el(doc, "label", { for: "lk-any" }, "Any colour"), any), readout, el(doc, "p", {}, useNear, " ", keepMine));
  let asked = null; // the colour last asked for under Any colour, before any mending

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
    el(doc, "label", { for: "lk-hc", class: "lk-choice" }, hc, "More contrast: text 7 to 1, focus 4.5 to 1"),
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
  const layoutLegend = el(doc, "legend", {}, "Layout"), layoutSet = el(doc, "fieldset", { class: "lk-row lk-layouts" }, layoutLegend);
  const layoutLabels = new Map();
  const layoutRadios = LAYOUTS.map(([k, n]) => {
    const later = LATER_LAYOUTS[k], r = el(doc, "input", { type: "radio", name: "lk-layout", value: k, id: `lk-layout-${k}`, ...(later && { disabled: true, "aria-describedby": `lk-later-${k}` }) });
    // a layout not built yet is shown greyed, with its reason, never as a choice that does nothing
    layoutLabels.set(k, el(doc, "label", { for: `lk-layout-${k}`, class: later ? "lk-choice lk-later" : "lk-choice" }, r, later ? el(doc, "span", {}, n, el(doc, "span", { class: "lk-later-why", id: `lk-later-${k}` }, later)) : n));
    r.addEventListener("change", () => { if (r.checked) change({ ...rec, layout: k }, `${n}. The places and their order stay the same.`); });
    return r;
  });
  const layoutNote = el(doc, "p", { class: "lk-note" });
  /** The theme's own layouts first, marked, then the rest in their order. */
  const orderLayouts = () => {
    const mine = lookOf(rec.base).lay.filter((k) => layoutLabels.has(k)), rest = LAYOUTS.map(([k]) => k).filter((k) => !mine.includes(k));
    layoutSet.replaceChildren(layoutLegend, ...[...mine, ...rest].map((k) => layoutLabels.get(k)), layoutNote);
    layoutNote.textContent = `${lookOf(rec.base).name}'s own: ${mine.map((k) => LAYOUTS.find(([x]) => x === k)[1]).join(", ")}. Any theme may use any layout.`;
  };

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
    part("look", "Look", lookSet, slotSet, presetSet, groundSet, clothSet),
    part("layout", "Layout", layoutSet, densitySet, radiusSet, scaleSet, panelSet, iconSet),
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
  /** What a new theme or preset keeps from the record now: the layout and the player's own settings. */
  const kept = () => ({ layout: rec.layout, motion: rec.motion, highContrast: rec.highContrast, density: rec.density, radius: rec.radius, scale: rec.scale, panel: rec.panel, icons: rec.icons });
  function pickLook(key) {
    const g = groundNow(rec, sys), next = presetRecord(key, g, kept());
    next.ground = rec.ground;
    next.tokens = lifted(next.tokens);
    asked = null;
    // the tone is the player's and is kept; a theme made for another tone says so, and where to change it (beta-2 review, launcher 10)
    const home = lookOf(key).home, toneName = (t) => TONE_CHOICES.find(([x]) => x === t)?.[1] || t;
    change(next, `${lookOf(key).name}.${rec.ground !== "system" && home && (home === "light") !== (g === "light") ? ` It is made for the ${toneName(home).toLowerCase()} tone; Surface tone, ${toneName(home)}, shows it as made.` : ""}`);
  }
  function pickGround(k) {
    const g = k === "system" ? (sys.dark ? "dark" : "light") : k, L = lookOf(rec.base);
    asked = null;
    change({ ...rec, ground: k, name: L.name, tokens: lifted({ ...tonesOf(L, g) }) }, `${TONE_CHOICES.find(([x]) => x === k)[1]}.`);
  }
  function pickPreset(i) {
    const L = lookOf(rec.base), p = L.presets[i], next = presetOf(L.key, i, { layout: rec.layout, motion: rec.motion, highContrast: rec.highContrast, panel: rec.panel, icons: rec.icons });
    next.tokens = lifted(next.tokens);
    asked = null;
    change(next, `${p.name}: ${TONE_CHOICES.find(([x]) => x === p.tone)[1].toLowerCase()}, ${p.density}${p.radius !== "look" ? `, ${p.radius} corners` : ""}${p.scale !== 100 ? `, text ${p.scale}%` : ""}.`);
  }
  /** The accent: as asked when keep is true, else the nearest readable colour of the same hue; black or white on it. */
  function pickAccent(hex, keep) {
    asked = hex;
    const r = accentReadout(rec.tokens, hex), t = withAccent(rec.tokens, hex, { keep });
    change({ ...rec, name: "My look", tokens: keep ? t : lifted(t) }, keep || r.ok ? `Accent ${t.accent}.` : `Accent ${hex} is hard to read here. Using the nearest readable colour, ${r.nearest}.`);
  }
  /** My theme slot i: keep the record now under the name given, or use the one kept there. */
  async function keepSlot(i) {
    const name = slotName(slotNameBox.value, i), next = slots.slice();
    next[i] = { ...rec, name };
    const ok = await saveMyLooks(next, shell);
    slots = next;
    drawSlots();
    say(ok ? `Kept as My theme ${i + 1}: ${name}.` : `Kept as My theme ${i + 1} until the window closes: this app cannot keep it.`);
  }
  function useSlot(i) {
    const n = normalise(slots[i]);
    if (!n.ok) return;
    asked = null;
    change(n.record, `My theme ${i + 1}: ${n.record.name}.`);
  }
  function setColour(k, v) { change({ ...rec, name: "My look", tokens: { ...rec.tokens, [k]: v } }); }
  const failing = () => check(rec.tokens, { hc: rec.highContrast }).filter((p) => !p.ok);
  function mendAll() {
    const n = failing().length;
    change({ ...rec, name: "My look", tokens: fixAll(rec.tokens, { hc: rec.highContrast }) }, n ? `Mended ${n === 1 ? "1 pair" : `${n} pairs`}. Every pair passes.` : "Every pair already passes.");
  }

  ownAccent.addEventListener("click", () => {
    const own = tonesOf(lookOf(rec.base), groundNow(rec, sys));
    asked = null;
    change({ ...rec, name: lookOf(rec.base).name, tokens: lifted({ ...rec.tokens, accent: own.accent, accentInk: own.accentInk }) }, "The theme's own accent.");
  });
  any.addEventListener("input", () => { if (HEX.test(any.value)) pickAccent(any.value.toLowerCase(), false); });
  useNear.addEventListener("click", () => { if (asked) pickAccent(asked, false); });
  keepMine.addEventListener("click", () => { if (asked) pickAccent(asked, true); });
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
  function drawSlots() {
    slotRows.replaceChildren(...slots.map((s, i) => {
      const use = el(doc, "button", { type: "button", class: "lk-btn lk-sm", disabled: !s, "aria-label": s ? `Use My theme ${i + 1}, ${s.name}` : `My theme ${i + 1} is empty` }, "Use");
      const put = el(doc, "button", { type: "button", class: "lk-btn lk-sm", "aria-label": `Keep this look as My theme ${i + 1}` }, s ? "Replace" : "Keep here");
      use.addEventListener("click", () => useSlot(i));
      put.addEventListener("click", () => keepSlot(i));
      return el(doc, "div", { class: "lk-slot" }, el(doc, "span", { class: "lk-slot-name" }, `My theme ${i + 1}: ${s ? s.name : "empty"}`), use, put);
    }));
  }
  const tick = (radios, v) => { for (const r of radios) r.checked = String(r.value) === String(v); };
  function paint() {
    const g = groundNow(rec, sys), L = lookOf(rec.base);
    clear();
    tick(lookRadios, rec.base);
    for (const [K, sws] of strips) STRIP.forEach((k, i) => sws[i].style.setProperty("background", tonesOf(K, g)[k])); // each look's colours on the tone picked
    tick(groundRadios, rec.ground);
    orderLayouts();
    tick(layoutRadios, rec.layout);
    tick(densityRadios, rec.density); tick(radiusRadios, rec.radius); tick(scaleRadios, rec.scale); tick(panelRadios, rec.panel); tick(iconRadios, rec.icons); tick(clothRadios, clothChosen(doc.defaultView || globalThis));
    presetRow.replaceChildren(...L.presets.map((p, i) => {
      const btn = el(doc, "button", { type: "button", class: "lk-btn lk-preset" }, p.name);
      btn.addEventListener("click", () => pickPreset(i));
      return btn;
    }));
    presetSet.hidden = !L.presets.length;
    presetNote.textContent = L.presets.length ? "A preset fills the controls: tone, accent, density, corners and text size. My themes keep what you make." : "";
    // the accent: the theme's own, the ready row, and the readout for the colour asked for
    const own = tonesOf(L, g);
    ownAccent.replaceChildren(swatch(doc, own.accent), "The theme's own");
    ownAccent.setAttribute("aria-pressed", String(rec.tokens.accent === own.accent));
    any.value = asked || rec.tokens.accent;
    const ro = accentReadout(rec.tokens, asked || rec.tokens.accent);
    readout.textContent = `Accent ${ro.asked} on ${ro.ratios.map(([k, r]) => `${NAMES[k].toLowerCase()} ${r.toFixed(1)}`).join(", ")} to 1. Text on it: ${ro.ink === "#ffffff" ? "white" : "black"}, ${ratio2(ro.ink, ro.asked)} to 1.` +
      (ro.ok ? " Every pair passes." : ` ${ro.bad.length === 1 ? "One pair is" : `${ro.bad.length} pairs are`} under 4.5 to 1. The nearest readable colour of the same hue is ${ro.nearest}.`);
    // the two answers show while the colour asked for fails: the nearest first, then the player's own
    const choosing = !!asked && !ro.ok;
    useNear.hidden = keepMine.hidden = !choosing;
    if (choosing) {
      useNear.textContent = `Use ${ro.nearest}`;
      useNear.setAttribute("aria-pressed", String(rec.tokens.accent !== asked));
      keepMine.setAttribute("aria-pressed", String(rec.tokens.accent === asked));
    }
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
  drawSlots();
  if (!opts.record && shell) loadLook(shell).then((r) => { if (!touched) { rec = r; if (lookOf(rec.base).group === "classic") groups.classic.setAttribute("open", ""); paint(); } });
  if (shell) loadMyLooks(shell).then((s) => { slots = s; drawSlots(); }, () => {});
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
