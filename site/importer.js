// SPDX-License-Identifier: AGPL-3.0-or-later
// Import a scenario from another game: the story game's screen for it. The steps are plain code in src/import/flow.js;
// this page shows them. Pick a bundle file (.json, or a .zip holding one), see the receipt (what matched, what was kept,
// rewritten or dropped, and whose work it is), optionally have the player's AI rewrite the prose, edit the title and
// blurb, then save. Or write your own: a title, a date, a world, house rules and countries (src/import/owntext.js).
// A map too far from ours (or one we cannot read) is offered a new world in the same spirit (src/import/newworld.js).
// The file is read in this page and sent nowhere. With an AI, only the prose goes to it.
// A bundle with no map inside plays on the other game's stock world: the player may choose that map file from their own
// copy of the other game. It is read here for the one import, then let go: never saved in the scenario, never sent.
// Your own text is a draft until it is saved as a scenario: kept in this page's memory and in this browser's storage
// (DRAFT_KEY) as it is typed, so Back and closing the page lose nothing. Only Discard, asked first, throws it away.
import { FILE_MOST, STOCK_LINE, finish, importBundle, ourMap, rewrite, rewriteParts } from "../src/import/flow.js";
import { bundleFromZip, isZip } from "../src/import/zip.js";
import { OWN, OWN_CALLS, ownText } from "../src/import/owntext.js";
import { OFFER, SPIRIT_CALLS, newWorld, offersWorld } from "../src/import/newworld.js";
import { creditLine, creditWhere } from "../src/story/scenarios.js";

let mapOnce = null;
/** Said when the new-world offer appears. */
const OFFER_SAY = "You can make a new world in the same spirit instead.";
/** Our map, as the matcher measures it: fetched and decoded once. */
const ourWorld = () => (mapOnce ||= fetch("../maps/world.json").then((r) => { if (!r.ok) throw new Error(`The map could not be loaded (${r.status}).`); return r.json(); }).then((w) => ourMap(w)).catch((e) => { mapOnce = null; throw e; }));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const names = (list) => (list.length ? list.join(", ") : "none");
const frame = () => new Promise((r) => setTimeout(r, 30)); // lets the page show "Reading" before the slow match
/** The keyboard to x a moment after a status line was written, so a screen reader says the line before the new place. */
const land = (x) => { if (!/^(BUTTON|INPUT|TEXTAREA|SELECT)$/.test(x.tagName)) x.tabIndex = -1; setTimeout(() => x.focus({ preventScroll: false }), 50); };
/** A disclosure's line, tall enough to press (44 px). */
const tall = (x) => { Object.assign(x.style, { minHeight: "44px", boxSizing: "border-box", paddingBlock: "10px", cursor: "pointer" }); return x; };

/** Where an opened scenario came from, by its id: the words the story game's list of starts shows beside it. */
export function cameFrom(id) {
  const s = typeof id === "string" ? id : "";
  if (s.startsWith("shelf-")) return "From the community shelf";
  if (s.startsWith("own-")) return "Written by you";
  if (s.startsWith("import-")) return "Imported";
  return "From a file";
}

/** Your own text's draft: the form's fields, as typed. */
export const DRAFT_KEY = "capo-own-draft-1";
export const DRAFT_FIELDS = ["title", "start", "world", "rules", "countries"];
let held = null; // this page's memory of the draft, for the session
const own = () => { try { return globalThis.localStorage || null; } catch { return null; } };
/** A draft as it is kept, or null for one with nothing typed. Only known fields, only text, each cut to its field's length. */
export function cleanDraft(d) {
  if (!d || typeof d !== "object") return null;
  const most = { title: OWN.title, start: OWN.date, world: OWN.world, rules: OWN.rules, countries: OWN.list }, out = {};
  for (const k of DRAFT_FIELDS) out[k] = typeof d[k] === "string" ? d[k].slice(0, most[k] || 4000) : "";
  out.invented = d.invented === true;
  if (typeof d.ai === "boolean") out.ai = d.ai;
  return DRAFT_FIELDS.some((k) => out[k].trim()) ? out : null;
}
/** The draft: read, kept and dropped, in the page's memory and in store (localStorage). Storage that is off or full only loses
 *  the copy that outlives the page. */
export function drafts(store = own()) {
  return {
    read() {
      if (held) return held;
      try { held = cleanDraft(JSON.parse(store?.getItem(DRAFT_KEY) || "null")); } catch { held = null; }
      return held;
    },
    keep(d) {
      held = cleanDraft(d);
      try { if (held) store?.setItem(DRAFT_KEY, JSON.stringify(held)); else store?.removeItem(DRAFT_KEY); } catch { /* kept for this session only */ }
      return held;
    },
    drop() { held = null; try { store?.removeItem(DRAFT_KEY); } catch { /* nothing kept to drop */ } },
  };
}

/**
 * The import screen. o: {el, button, toast, back(), save(scenario) -> Promise, ai: {ask(prompt) -> Promise<text>} or null}.
 * Returns the element to show.
 */
export function importView(o) {
  const draft = o.drafts || drafts();
  /** Back to the first screen: a draft stays, and the page says so. */
  const leave = () => { if (draft.read()) o.toast?.("Your text is kept as a draft."); o.back(); };
  const { el, button } = o, box = el("div", undefined, "importer"), say = el("p", "", "note");
  say.setAttribute("role", "status");
  const file = el("input"); file.type = "file"; file.accept = ".json,.zip,application/json,application/zip"; file.hidden = true;
  file.setAttribute("aria-label", "Bundle file");
  const pick = button("Choose a bundle file", () => file.click(), "go"), backRow = el("div", undefined, "row");
  backRow.append(pick, button(draft.read() ? "Go on with your draft" : "Write your own", () => ownForm()), button("Back", leave), file);
  const shown = el("div");
  box.append(el("h2", "Import a scenario from another game"),
    el("p", "Choose a scenario bundle saved by another game, as a .json file or a .zip holding one. The file is read here and sent nowhere.", "note"),
    el("p", "Or write your own: a title, a start date, the world, your house rules and a list of countries. This reads no other game's files.", "note"),
    backRow, say, shown);

  file.onchange = async () => {
    const f = file.files[0]; file.value = "";
    if (!f) return;
    shown.replaceChildren();
    if (f.size > FILE_MOST) { say.textContent = "That file is too big to read."; return; }
    say.textContent = "Reading the bundle and matching its map to ours. This can take a few seconds.";
    let raw, map;
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (isZip(bytes) || /\.zip$/i.test(f.name)) {
      let z;
      try { z = await bundleFromZip(bytes); } catch { z = { ok: false, why: "That zip could not be read." }; }
      if (!z.ok) { say.textContent = z.why; return; }
      raw = z.raw;
    } else {
      try { raw = JSON.parse(new TextDecoder().decode(bytes)); } catch { say.textContent = "That file is not JSON, so it is not a bundle this importer reads."; return; }
    }
    try { map = await ourWorld(); } catch (e) { say.textContent = e.message; return; }
    await frame();
    run(raw, map, null);
  };

  /** Import the read bundle, with the stock world map when the player gave one; on no map, offer to choose it. */
  function run(raw, map, stock) {
    let r;
    try { r = importBundle(raw, map, stock); } catch { r = { ok: false, why: "That bundle could not be read." }; }
    if (!r.ok) {
      if (offersWorld(r)) { say.textContent = `${r.why} ${OFFER_SAY}`; shown.replaceChildren(...offerBox(r, map)); return; }
      say.textContent = r.why;
      if (r.stop === "no-map" || r.stop === "stock") stockPicker(raw, map);
      return;
    }
    say.textContent = `Read: ${r.scenario.title}. ${offersWorld(r) ? `This map is too far from ours. ${OFFER_SAY}` : "Check the receipt, then save."}`;
    receipt(r, map);
  }

  /** The second file: the other game's world map, from the player's own copy. Read here, used once, not kept. */
  function stockPicker(raw, map) {
    const world = el("input"); world.type = "file"; world.accept = ".geojson,.json,application/geo+json,application/json"; world.hidden = true;
    world.setAttribute("aria-label", "The other game's world map file");
    const go = button("Choose the other game's world map file (regions.geojson)", () => world.click(), "go");
    world.onchange = async () => {
      const f = world.files[0]; world.value = "";
      if (!f) return;
      if (f.size > FILE_MOST) { say.textContent = "That world map file is too big to read."; return; }
      say.textContent = "Reading the world map and matching it to ours. This can take a few seconds.";
      let stock;
      try { stock = JSON.parse(new TextDecoder().decode(new Uint8Array(await f.arrayBuffer()))); } catch { say.textContent = "That file is not JSON, so it is not the other game's world map."; return; }
      await frame();
      run(raw, map, stock);
      stock = null; // let go of the file: only the scenario made from it stays
    };
    const row = el("div", undefined, "row");
    row.append(go, world);
    shown.replaceChildren(el("h3", "The world map"),
      el("p", "This bundle uses the other game's own world map, which we do not ship. If you have the other game, its world map is a file named regions.geojson in your copy of it.", "note"),
      el("p", "The file is read here for this import only. It is sent nowhere, and it is not kept in the scenario.", "note"), row);
    land(go);
  }

  /** The receipt: the report card, what came across, the credit, the AI step, and the title, blurb and Save. */
  function receipt(r, map) {
    const { report: c, match: m, receipt: got } = r, mapNames = map.countries;
    let s = r.scenario, calls = 0;
    const card = el("ul");
    const li = (t) => card.append(el("li", t));
    if (r.form.stock) li(STOCK_LINE);
    li(`Provinces matched: ${m.matched} of ${m.provinces}.`);
    li(`Split between owners: ${m.split}. Each goes to the larger owner, and the split is kept as a dispute.`);
    if (m.unmatched.length) li(`Not matched: ${m.unmatched.length}. They are too small to measure on our map, or no region covers them. They keep our map's owner.`);
    li(`Countries of its own: ${names(c.custom)}.`);
    // owners of theirs that won no province: ours keep any land left unmatched, so only theirs are dropped
    li(`Countries dropped, with no land after matching: ${names([...new Set([...c.dropped, ...m.dropped.filter((o) => !Object.hasOwn(mapNames, r.form.codeOf[o] || ""))])])}.`);
    if (s.alt?.gone?.length) li(`Our countries no longer on the map: ${names(s.alt.gone.map((g) => mapNames[g] || g))}.`);
    li(`Score: ${c.score} in 100.`);
    const verdict = el("p", c.says, "note");
    if (!c.pass) verdict.prepend(el("b", "This map is too far from ours. "));
    const offer = offersWorld(r) ? offerBox(r, map, () => receipt(r, map)) : [];
    const who = c.player ? el("p", `In the source you played ${s.alt?.lands?.[c.player]?.name || mapNames[c.player] || c.player}. Choose any country when you start.`, "note") : null;

    const lists = el("div");
    const list = (title, items, open = false) => {
      if (!items.length) { lists.append(el("p", `${title}: none.`)); return; } // nothing to open, so a plain line
      const d = el("details"), u = el("ul");
      d.open = open; d.append(tall(el("summary", `${title}: ${items.length}`)));
      for (const t of items) u.append(el("li", t));
      d.append(u);
      lists.append(d);
    };
    const drawLists = (rewritten = [], kept = null) => {
      lists.replaceChildren();
      list("Kept", got.kept);
      list(rewritten.length ? "Rewritten by your AI" : "Waiting for a rewrite", rewritten.length ? rewritten : got.rewrite.map((t) => `${t}: cut to length, not rewritten`), true);
      if (kept?.length) list("Not rewritten", kept.map((t) => `${t}: cut to length, not rewritten`), true);
      list("Dropped", got.dropped);
      list("Trimmed", got.trimmed);
    };
    drawLists();

    const credit = el("p", s.credit ? [creditLine(s.credit), creditWhere(s.credit)].filter(Boolean).join(" ") + (creditWhere(s.credit) ? "." : "") : "The bundle names no author or licence.", "note");
    const licence = el("p", c.shareable ? "Its licence lets you share it on the community shelf, with this credit." : "It has no open licence: it is for your own use only.", "note");

    // the AI step: prose only, at most two calls, counted
    const aiBox = el("div"), parts = rewriteParts(r.form), most = (parts.card ? 1 : 0) + (parts.facts.length ? 1 : 0);
    const drawAI = () => {
      aiBox.replaceChildren(el("h3", "The text"));
      if (!most) { aiBox.append(el("p", "There is no prose to rewrite.", "note")); return; }
      if (!o.ai) { aiBox.append(el("p", "No AI is connected, so the blurb, opening and house rules are cut to length and marked not rewritten. Connect an AI in the Game menu to rewrite them.", "note")); return; }
      if (calls) { aiBox.append(el("p", `Your AI was asked ${plural(calls, "time")}.`, "note")); return; }
      const go = button("Rewrite the text with your AI", async () => {
        if (go.getAttribute("aria-disabled") === "true") return; // asked already: kept in place, so the keyboard stays on it
        go.setAttribute("aria-disabled", "true"); say.textContent = `Asking your AI. This takes ${plural(most, "call")} at most.`;
        const out = await rewrite(s, r.form, map, (p) => o.ai.ask(p));
        calls = out.calls;
        if (out.ok) { s = out.scenario; title.value = s.title; blurb.value = s.blurb; }
        drawLists(out.rewritten, out.kept);
        say.textContent = out.ok ? (out.why ? `The AI stopped: ${out.why} The cut text stands where it did not answer.` : "Rewritten. Check the text, then save.") : `The rewrite was refused: ${out.why} The cut text stands.`;
        drawAI();
        land(aiBox.querySelector("button") || aiBox.lastChild); // the button went with the old box: the new line has the keyboard
      });
      aiBox.append(el("p", `Your AI can rewrite the blurb, the opening and the house rules in its own words. That is ${plural(most, "call")} at most. Only the text goes to it, never who holds what, the dates or the credit.`, "note"), go);
    };
    drawAI();

    // the title and blurb, the player's to edit; then Save
    const title = el("input", undefined, "plain"), blurb = el("textarea", undefined, "plain");
    Object.assign(title, { type: "text", maxLength: 60, value: s.title, id: "import-title" });
    Object.assign(blurb, { maxLength: 200, rows: 3, value: s.blurb, id: "import-blurb" });
    const tl = el("label", "Title"), bl = el("label", "Blurb, up to 200 characters");
    tl.htmlFor = "import-title"; bl.htmlFor = "import-blurb";
    const saveRow = el("div", undefined, "row");
    saveRow.append(button("Save the scenario", async () => {
      const t = title.value.replace(/\s+/g, " ").trim();
      if (!needTitle(t, title)) return;
      const done = finish({ ...s, title: t, blurb: blurb.value.replace(/\s+/g, " ").trim() }, map);
      if (!done.ok) { say.textContent = done.why; return; }
      say.textContent = "Saving.";
      await o.save(done.scenario);
    }, "go"), button("Back", o.back));

    shown.replaceChildren(el("h3", "Report card"), card, verdict, ...offer, ...(who ? [who] : []), el("h3", "What came across"), lists,
      el("h3", "Whose work it is"), credit, licence, aiBox, el("h3", "Title and blurb"), tl, title, bl, blurb, saveRow);
    land(shown.querySelector("h3")); // the keyboard and a screen reader land on the receipt
  }
  // ---- a new world in the same spirit: the offer when the map is too far from ours, or cannot be read (src/import/newworld.js) ----
  /** The offer beside the verdict: a line and the button. back: how to come back to where the offer was. */
  function offerBox(r, map, back = () => { shown.replaceChildren(...offerBox(r, map)); land(shown.querySelector("button")); }) {
    const go = button(OFFER, async () => {
      if (go.getAttribute("aria-disabled") === "true") return;
      go.setAttribute("aria-disabled", "true"); say.textContent = "Making the new world.";
      const w = await newWorld(r.form, map, { match: r.match });
      go.removeAttribute("aria-disabled");
      if (!w.ok) { say.textContent = w.why; return; }
      say.textContent = `Made: ${w.scenario.title}, a new world. Check what it holds, then save.`;
      worldView(w, r, map, back);
    }, "go");
    return [el("p", "You can make a new world in the same spirit instead: a new map drawn from a recipe and a seed, with this scenario's title, text, countries and credit. It is not the same map.", "note"), go];
  }
  /** What the new world holds, the AI's tidy, and Save: like your own text's receipt. */
  function worldView(w, r, map, back) {
    const s = w.scenario, st = w.setting, u = el("ul"), lists = el("div");
    u.append(el("li", w.label), el("li", `Drawn from a recipe with the seed ${w.seed}. The same seed always makes the same world.`),
      el("li", `Where: ${st.where}. ${plural(st.realms, "country", "countries")} on ${st.isles > 10 ? "many islands" : st.blobs.length > 1 ? "two lands" : "one continent"}.`));
    const cs = el("ul");
    for (const c of w.countries) cs.append(el("li", `${c.name}${c.word ? ` (${c.word})` : ""}: one of the powers, with a made name.`));
    if (!w.countries.length) cs.append(el("li", "The source names no countries, so a starter's powers stand."));
    const list = (t, items) => { if (!items.length) return; const d = el("details"), x = el("ul"); d.open = true; d.append(tall(el("summary", `${t}: ${items.length}`))); for (const i of items) x.append(el("li", i)); d.append(x); lists.append(d); };
    list("Kept", w.receipt.kept); list("Rewritten by your AI", w.receipt.rewritten); list("Not rewritten", w.receipt.notRewritten.map((t) => `${t}: cut to length, not rewritten`));
    const credit = el("p", w.credit ? [creditLine(w.credit), creditWhere(w.credit)].filter(Boolean).join(" ") + (creditWhere(w.credit) ? "." : "") : "The bundle names no author or licence.", "note");
    const licence = el("p", w.shareable ? "Its licence lets you share it on the community shelf, with this credit." : "It has no open licence: it is for your own use only.", "note");
    const aiBox = el("div");
    if (o.ai && !w.calls) {
      const go = button("Tidy the text with your AI", async () => {
        if (go.getAttribute("aria-disabled") === "true") return;
        go.setAttribute("aria-disabled", "true"); say.textContent = `Asking your AI. This takes ${plural(SPIRIT_CALLS, "call")} at most.`;
        const n = await newWorld(r.form, map, { match: r.match, ask: (p) => o.ai.ask(p) });
        if (!n.ok) { go.removeAttribute("aria-disabled"); say.textContent = n.why; return; }
        say.textContent = n.why ? `The AI stopped: ${n.why} The cut text stands.` : "Tidied. Check the text, then save.";
        worldView(n, r, map, back);
      });
      aiBox.append(el("p", `Your AI can tidy the blurb and the world's text in its own words. That is ${plural(SPIRIT_CALLS, "call")}. Only the text goes to it, never the land, the dates or the credit.`, "note"), go);
    } else aiBox.append(el("p", w.calls ? `Your AI was asked ${plural(w.calls, "time")}.` : "No AI is connected, so the text is cut to length and marked not rewritten.", "note"));
    shown.replaceChildren(el("h3", "A new world in the same spirit"), u, el("h3", "Its powers"), cs, el("h3", "What came across"), lists, el("h3", "Whose work it is"), credit, licence, aiBox,
      ...saveBox(s, map, ["Back", back]));
    land(shown.querySelector("h3"));
  }
  /** An empty title: the field is marked and points at the line that says why. True when there is a title. */
  function needTitle(t, title) {
    say.id ||= "import-say";
    if (t) { title.removeAttribute("aria-invalid"); title.removeAttribute("aria-describedby"); return true; }
    say.textContent = "Give the scenario a title.";
    title.setAttribute("aria-invalid", "true"); title.setAttribute("aria-describedby", say.id);
    title.focus();
    return false;
  }
  // ---- your own text: the form, then a receipt like the bundle's ----
  const field = (label, id, tag, n, hint) => {
    const l = el("label", label), f = el(tag, undefined, "plain");
    l.htmlFor = id; Object.assign(f, { id, maxLength: n }); if (tag === "textarea") f.rows = 4; else f.type = "text";
    if (hint) f.placeholder = hint;
    return [l, f];
  };
  function ownForm() {
    const [tl, title] = field("Title", "own-title", "input", OWN.title, "The Long Peace");
    const [dl, start] = field("Start date", "own-start", "input", OWN.date, "1 March 1914");
    const [wl, world] = field("The world as the story begins", "own-world", "textarea", OWN.world);
    const [rl, rules] = field("House rules, one to a line", "own-rules", "textarea", OWN.rules);
    const [cl, countries] = field("Countries, one to a line: Name: a note. Write Name = one of ours to rename one of our countries.", "own-countries", "textarea", OWN.list, "France: tired of war\nAlbion = United Kingdom: proud and broke");
    const inv = el("input"), il = el("label");
    inv.type = "checkbox"; inv.id = "own-invented"; il.htmlFor = "own-invented"; il.append(inv, " The world is invented, not ours");
    const useAI = el("input"), al = el("label");
    useAI.type = "checkbox"; useAI.id = "own-ai"; useAI.checked = !!o.ai; al.htmlFor = "own-ai"; al.append(useAI, ` Let your AI shape it (${OWN_CALLS} calls at most)`);
    // the draft: put back as it was left, and kept as it is typed
    const fields = { title, start, world, rules, countries }, was = draft.read();
    if (was) { for (const k of DRAFT_FIELDS) fields[k].value = was[k]; inv.checked = was.invented; if (o.ai && typeof was.ai === "boolean") useAI.checked = was.ai; }
    const typed = () => ({ ...Object.fromEntries(DRAFT_FIELDS.map((k) => [k, fields[k].value])), invented: inv.checked, ai: useAI.checked });
    const keepNow = () => { draft.keep(typed()); drop.hidden = !draft.read(); };
    for (const f of [...Object.values(fields), inv, useAI]) { f.addEventListener("input", keepNow); f.addEventListener("change", keepNow); }
    const row = el("div", undefined, "row"), drop = button("Discard the draft", () => sureDrop(), "plain"), sure = el("div", undefined, "row");
    drop.hidden = !was;
    sure.hidden = true;
    /** Discard asks first, in the page: the text cannot be brought back. */
    const sureDrop = () => {
      const yes = button("Discard it", () => { draft.drop(); for (const k of DRAFT_FIELDS) fields[k].value = ""; inv.checked = false; sure.hidden = true; drop.hidden = true; say.textContent = "The draft is gone."; title.focus(); }, "go");
      const no = button("Keep it", () => { sure.hidden = true; drop.focus(); });
      const ask = el("p", "Discard your text? It cannot be brought back.");
      ask.setAttribute("role", "alert");
      sure.onkeydown = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); no.click(); } }; // Escape keeps it
      sure.replaceChildren(ask, yes, no); sure.hidden = false; no.focus();
    };
    row.append(button("Make the scenario", async () => {
      keepNow();
      say.textContent = useAI.checked && o.ai ? `Asking your AI. This takes ${plural(OWN_CALLS, "call")} at most.` : "Making the scenario.";
      let map;
      try { map = await ourWorld(); } catch (e) { say.textContent = e.message; return; }
      const r = await ownText({ title: title.value, start: start.value, world: world.value, rules: rules.value, countries: countries.value, invented: inv.checked }, map, useAI.checked && o.ai ? (p) => o.ai.ask(p) : null);
      if (!r.ok) { say.textContent = r.why; return; }
      say.textContent = r.why ? `The AI stopped: ${r.why} Your text, cut to length, stands where it did not answer.` : `Made: ${r.scenario.title}. Check the receipt, then save.`;
      ownReceipt(r, map);
    }, "go"), button("Back", () => { keepNow(); leave(); }), drop);
    shown.replaceChildren(el("h3", "Your own text"), el("p", "What you type is kept as a draft until you save the scenario.", "note"), tl, title, dl, start, wl, world, rl, rules, cl, countries, il, ...(o.ai ? [al] : [el("p", "No AI is connected, so your text is cut to length and marked not rewritten. Countries are matched to ours by name.", "note")]), row, sure);
    title.focus();
  }
  function ownReceipt(r, map) {
    const s = r.scenario, u = el("ul"), lists = el("div");
    if (r.kind === "world") u.append(el("li", `An invented world, drawn from its recipe with the seed ${s.world.seed}. Its countries are made on the map; your list shaped them.`));
    else for (const c of r.countries) u.append(el("li", c.how === "ours" ? `${c.name}: ours.` : c.how === "renamed" ? `${c.name}: our ${map.countries[c.code]}, renamed (from ${c.by}).` : `${c.name}: not on our map, so it holds no land. It is kept as a fact.`));
    if (r.kind === "map" && !r.countries.length) u.append(el("li", "No countries listed: the map stands as it is."));
    const list = (t, items) => { if (!items.length) return; const d = el("details"), x = el("ul"); d.open = true; d.append(tall(el("summary", `${t}: ${items.length}`))); for (const i of items) x.append(el("li", i)); d.append(x); lists.append(d); };
    list("Kept", r.receipt.kept); list("Rewritten by your AI", r.receipt.rewritten); list("Not rewritten", r.receipt.notRewritten.map((t) => `${t}: cut to length, not rewritten`)); list("Trimmed", r.receipt.trimmed);
    const asked = el("p", r.calls ? `Your AI was asked ${plural(r.calls, "time")}.` : "No AI was asked.", "note");
    shown.replaceChildren(el("h3", "Countries"), u, el("h3", "What came across"), lists, asked, el("p", "It is your own work: yours to share.", "note"), ...saveBox(s, map));
    land(shown.querySelector("h3"));
  }
  /** The title and blurb, the player's to edit, and Save: the last gate is finish() again. */
  function saveBox(s, map, back = null) {
    const title = el("input", undefined, "plain"), blurb = el("textarea", undefined, "plain");
    Object.assign(title, { type: "text", maxLength: 60, value: s.title, id: "import-title" });
    Object.assign(blurb, { maxLength: 200, rows: 3, value: s.blurb, id: "import-blurb" });
    const tl = el("label", "Title"), bl = el("label", "Blurb, up to 200 characters");
    tl.htmlFor = "import-title"; bl.htmlFor = "import-blurb";
    const saveRow = el("div", undefined, "row");
    saveRow.append(button("Save the scenario", async () => {
      const t = title.value.replace(/\s+/g, " ").trim();
      if (!needTitle(t, title)) return;
      const done = finish({ ...s, title: t, blurb: blurb.value.replace(/\s+/g, " ").trim() }, map);
      if (!done.ok) { say.textContent = done.why; return; }
      say.textContent = "Saving.";
      await o.save(done.scenario);
      if (!back) draft.drop(); // saved as a scenario: the draft has done its work
    }, "go"), back ? button(...back) : button("Back to your text", () => ownForm()));
    return [el("h3", "Title and blurb"), tl, title, bl, blurb, saveRow];
  }
  return box;
}
