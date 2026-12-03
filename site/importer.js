// SPDX-License-Identifier: AGPL-3.0-or-later
// Import a scenario from another game: the story game's screen for it. The steps are plain code in src/import/flow.js;
// this page shows them. Pick a bundle file, see the receipt (what matched, what was kept, rewritten or dropped, and
// whose work it is), optionally have the player's AI rewrite the prose, edit the title and blurb, then save.
// The file is read in this page and sent nowhere. With an AI, only the prose goes to it.
import { FILE_MOST, finish, importBundle, ourMap, rewrite, rewriteParts } from "../src/import/flow.js";
import { creditLine, creditWhere } from "../src/story/scenarios.js";

let mapOnce = null;
/** Our map, as the matcher measures it: fetched and decoded once. */
const ourWorld = () => (mapOnce ||= fetch("../maps/world.json").then((r) => { if (!r.ok) throw new Error(`The map could not be loaded (${r.status}).`); return r.json(); }).then((w) => ourMap(w)).catch((e) => { mapOnce = null; throw e; }));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const names = (list) => (list.length ? list.join(", ") : "none");
const frame = () => new Promise((r) => setTimeout(r, 30)); // lets the page show "Reading" before the slow match

/**
 * The import screen. o: {el, button, toast, back(), save(scenario) -> Promise, ai: {ask(prompt) -> Promise<text>} or null}.
 * Returns the element to show.
 */
export function importView(o) {
  const { el, button } = o, box = el("div", undefined, "importer"), say = el("p", "", "note");
  say.setAttribute("role", "status");
  const file = el("input"); file.type = "file"; file.accept = ".json,application/json"; file.hidden = true;
  file.setAttribute("aria-label", "Bundle file");
  const pick = button("Choose a bundle file", () => file.click(), "go"), backRow = el("div", undefined, "row");
  backRow.append(pick, button("Back", o.back), file);
  const shown = el("div");
  box.append(el("h2", "Import a scenario from another game"),
    el("p", "Choose a scenario bundle saved by another game, as a .json file. Zip files come later. The file is read here and sent nowhere.", "note"),
    backRow, say, shown);

  file.onchange = async () => {
    const f = file.files[0]; file.value = "";
    if (!f) return;
    shown.replaceChildren();
    if (f.size > FILE_MOST) { say.textContent = "That file is too big to read."; return; }
    say.textContent = "Reading the bundle and matching its map to ours. This can take a few seconds.";
    let raw, map;
    try { raw = JSON.parse(await f.text()); } catch { say.textContent = "That file is not JSON, so it is not a bundle this importer reads."; return; }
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
      const d = el("details"), u = el("ul");
      d.open = open; d.append(el("summary", `${title}: ${items.length}`));
      for (const t of items) u.append(el("li", t));
      if (items.length) d.append(u);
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
        go.disabled = true; say.textContent = `Asking your AI. This takes ${plural(most, "call")} at most.`;
        const out = await rewrite(s, r.form, map, (p) => o.ai.ask(p));
        calls = out.calls;
        if (out.ok) { s = out.scenario; title.value = s.title; blurb.value = s.blurb; }
        drawLists(out.rewritten, out.kept);
        say.textContent = out.ok ? (out.why ? `The AI stopped: ${out.why} The cut text stands where it did not answer.` : "Rewritten. Check the text, then save.") : `The rewrite was refused: ${out.why} The cut text stands.`;
        drawAI();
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
      if (!t) { say.textContent = "Give the scenario a title."; title.focus(); return; }
      const done = finish({ ...s, title: t, blurb: blurb.value.replace(/\s+/g, " ").trim() }, map);
      if (!done.ok) { say.textContent = done.why; return; }
      say.textContent = "Saving.";
      await o.save(done.scenario);
    }, "go"), button("Back", o.back));

    shown.replaceChildren(el("h3", "Report card"), card, verdict, ...(who ? [who] : []), el("h3", "What came across"), lists,
      el("h3", "Whose work it is"), credit, licence, aiBox, el("h3", "Title and blurb"), tl, title, bl, blurb, saveRow);
    const head = shown.querySelector("h3"); head.tabIndex = -1; head.focus({ preventScroll: false }); // the keyboard and a screen reader land on the receipt
  }
  return box;
}
