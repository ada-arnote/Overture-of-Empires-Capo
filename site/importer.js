// SPDX-License-Identifier: AGPL-3.0-or-later
// Import a scenario from another game: the story game's screen for it. The steps are plain code in src/import/flow.js;
// this page shows them. Pick a bundle file (.json, or a .zip holding one), see the receipt (what matched, what was kept,
// rewritten or dropped, and whose work it is), optionally have the player's AI rewrite the prose, edit the title and
// blurb, then save. Or write your own: a title, a date, a world, house rules and countries (src/import/owntext.js).
// The file is read in this page and sent nowhere. With an AI, only the prose goes to it.
import { FILE_MOST, finish, importBundle, ourMap, rewrite, rewriteParts } from "../src/import/flow.js";
import { bundleFromZip, isZip } from "../src/import/zip.js";
import { OWN, OWN_CALLS, ownText } from "../src/import/owntext.js";
import { creditLine, creditWhere } from "../src/story/scenarios.js";

let mapOnce = null;
/** Our map, as the matcher measures it: fetched and decoded once. */
const ourWorld = () => (mapOnce ||= fetch("../maps/world.json").then((r) => { if (!r.ok) throw new Error(`The map could not be loaded (${r.status}).`); return r.json(); }).then((w) => ourMap(w)).catch((e) => { mapOnce = null; throw e; }));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const names = (list) => (list.length ? list.join(", ") : "none");
const frame = () => new Promise((r) => setTimeout(r, 30)); // lets the page show "Reading" before the slow match
/** The keyboard to x a moment after a status line was written, so a screen reader says the line before the new place. */
const land = (x) => { if (!/^(BUTTON|INPUT|TEXTAREA|SELECT)$/.test(x.tagName)) x.tabIndex = -1; setTimeout(() => x.focus({ preventScroll: false }), 50); };
/** A disclosure's line, tall enough to press (44 px). */
const tall = (x) => { Object.assign(x.style, { minHeight: "44px", boxSizing: "border-box", paddingBlock: "10px", cursor: "pointer" }); return x; };

/**
 * The import screen. o: {el, button, toast, back(), save(scenario) -> Promise, ai: {ask(prompt) -> Promise<text>} or null}.
 * Returns the element to show.
 */
export function importView(o) {
  const { el, button } = o, box = el("div", undefined, "importer"), say = el("p", "", "note");
  say.setAttribute("role", "status");
  const file = el("input"); file.type = "file"; file.accept = ".json,.zip,application/json,application/zip"; file.hidden = true;
  file.setAttribute("aria-label", "Bundle file");
  const pick = button("Choose a bundle file", () => file.click(), "go"), backRow = el("div", undefined, "row");
  backRow.append(pick, button("Write your own", () => ownForm()), button("Back", o.back), file);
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
    let r;
    try { r = importBundle(raw, map); } catch { r = { ok: false, why: "That bundle could not be read." }; }
    if (!r.ok) { say.textContent = r.why; return; }
    say.textContent = `Read: ${r.scenario.title}. Check the receipt, then save.`;
    receipt(r, map);
  };

  /** The receipt: the report card, what came across, the credit, the AI step, and the title, blurb and Save. */
  function receipt(r, map) {
    const { report: c, match: m, receipt: got } = r, mapNames = map.countries;
    let s = r.scenario, calls = 0;
    const card = el("ul");
    const li = (t) => card.append(el("li", t));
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

    shown.replaceChildren(el("h3", "Report card"), card, verdict, ...(who ? [who] : []), el("h3", "What came across"), lists,
      el("h3", "Whose work it is"), credit, licence, aiBox, el("h3", "Title and blurb"), tl, title, bl, blurb, saveRow);
    land(shown.querySelector("h3")); // the keyboard and a screen reader land on the receipt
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
    const row = el("div", undefined, "row");
    row.append(button("Make the scenario", async () => {
      say.textContent = useAI.checked && o.ai ? `Asking your AI. This takes ${plural(OWN_CALLS, "call")} at most.` : "Making the scenario.";
      let map;
      try { map = await ourWorld(); } catch (e) { say.textContent = e.message; return; }
      const r = await ownText({ title: title.value, start: start.value, world: world.value, rules: rules.value, countries: countries.value, invented: inv.checked }, map, useAI.checked && o.ai ? (p) => o.ai.ask(p) : null);
      if (!r.ok) { say.textContent = r.why; return; }
      say.textContent = r.why ? `The AI stopped: ${r.why} Your text, cut to length, stands where it did not answer.` : `Made: ${r.scenario.title}. Check the receipt, then save.`;
      ownReceipt(r, map);
    }, "go"), button("Back", o.back));
    shown.replaceChildren(el("h3", "Your own text"), tl, title, dl, start, wl, world, rl, rules, cl, countries, il, ...(o.ai ? [al] : [el("p", "No AI is connected, so your text is cut to length and marked not rewritten. Countries are matched to ours by name.", "note")]), row);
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
  function saveBox(s, map) {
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
    return [el("h3", "Title and blurb"), tl, title, bl, blurb, saveRow];
  }
  return box;
}
