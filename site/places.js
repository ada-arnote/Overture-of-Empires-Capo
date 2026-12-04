// SPDX-License-Identifier: AGPL-3.0-or-later
// The launcher's own places beyond Continue and the library (site/launcher.js), each built from a screen that exists:
//   AI desk            Capo's AI panel (site/ai.js aiPanel, with the desk of site/aimore.js), loaded when first opened.
//   Packs and updates  About's update check and Install update (site/about.js updateBox), the render tier every game
//                      shares (site/render.js), and the asset packs the shell has (bridge packs.status).
//   Settings           site/settings.js's settingsView when it is there; else the layout alone, kept in this app's storage.
// Each call to the shell is made only when info().can names it. Everything is built from elements and text.
import { updateBox } from "./about.js";
import { kept, keepTier, tierItems } from "./render.js";
import { TIER_KEY } from "../src/map/tier.js";
import { LAYOUTS } from "./launcher.js";

const el = (doc, tag, text, cls) => { const e = doc.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
let ids = 0;
const uid = (k) => `${k}-${++ids}`;

/** A group of radio buttons: [value, label, note?] each; on(value) when one is chosen. */
export function radios(doc, legend, name, items, value, on) {
  const f = el(doc, "fieldset", undefined, "l-choices");
  f.append(el(doc, "legend", legend));
  for (const [v, label, note] of items) {
    const l = el(doc, "label"), i = el(doc, "input"), t = el(doc, "span");
    Object.assign(i, { type: "radio", name, value: v, checked: v === value });
    i.addEventListener("change", () => { if (i.checked) on(v); });
    t.append(el(doc, "b", label), ...(note ? [el(doc, "span", ` ${note}`, "l-note")] : []));
    l.append(i, t);
    f.append(l);
  }
  return f;
}

/** The AI desk: Capo's own panel, as Capo's Game menu shows it. say(text) tells what a button did. */
export async function mountDesk(doc, host, load = () => import("./ai.js")) {
  const said = el(doc, "p", "", "l-said");
  said.setAttribute("role", "status");
  try {
    const { aiPanel, loadRoute } = await load();
    host.replaceChildren(aiPanel(loadRoute(), (text) => { said.textContent = text; }), said);
  } catch {
    const a = el(doc, "a", "Open Capo");
    a.href = "../play/game.html";
    host.replaceChildren(el(doc, "p", "The AI desk could not open here. It is also in Capo, in the Game menu, under How Capo reaches an AI."), a);
  }
}

/** Packs and updates: the version, the update check, the render tier and the asset packs. */
export async function mountPacks(doc, b, can, version) {
  const $ = (id) => doc.getElementById(id), has = (c) => can.includes(c);
  $("version").textContent = `This is version ${version} of Overture of Empires.`;
  // the update: About's words and its Install update
  const upd = $("upd");
  let st = null;
  if (has("update.status") && b.update?.status) { try { st = await b.update.status(); } catch { st = null; } }
  const u = updateBox(st);
  upd.replaceChildren(el(doc, "p", u ? u.words : "No update to tell of. The app checks as it starts."));
  if (u?.install && has("update.apply") && b.update?.apply) {
    const go = el(doc, "button", "Install update", "btn small");
    go.type = "button";
    go.addEventListener("click", async () => {
      go.disabled = true;
      const r = await b.update.apply().catch(() => null), line = el(doc, "p", r?.why || "The update was not installed.");
      line.tabIndex = -1; upd.replaceChildren(line); line.focus(); // the button goes, so the keyboard lands on what happened
    });
    upd.append(go);
  }
  // the render tier: one choice for every game's board
  const store = kept(), now = store.get(TIER_KEY) || "", said = el(doc, "p", "", "l-said");
  said.setAttribute("role", "status");
  const notes = { flat: "Flat colours, the lightest on the computer.", standard: "The board as it always was.", high: "The app's finer board. A game steps down on its own if this computer is too slow." };
  $("tier").replaceChildren(
    radios(doc, "Render quality for every game's board", uid("tier"), [["", "Let each game choose", "From what this computer can do."], ...tierItems("desktop").map(([k, n]) => [k, n, notes[k]])], now, (v) => { keepTier(store, v); said.textContent = v ? "Kept. Games open at this quality from now on." : "Kept. Each game chooses again."; }),
    said);
  // the packs
  const list = $("pack-list");
  if (!has("packs.status") || !b.packs?.status) { list.replaceChildren(el(doc, "p", "This copy of the app has no asset packs.")); return; }
  let p = null;
  try { p = await b.packs.status(); } catch { p = null; }
  if (!p) { list.replaceChildren(el(doc, "p", "The asset packs could not be listed.")); return; }
  const out = [];
  if (p.off) out.push(el(doc, "p", "Asset packs are switched off in this copy of the app."));
  const packs = Array.isArray(p.packs) ? p.packs : [];
  if (!packs.length) out.push(el(doc, "p", "No asset packs are installed."));
  else {
    const ul = el(doc, "ul", undefined, "h-facts");
    for (const k of packs) ul.append(el(doc, "li", k.why || `${k.id}, version ${k.version}, ${k.files} file${k.files === 1 ? "" : "s"}.`));
    out.push(ul);
  }
  list.replaceChildren(...out);
}

/**
 * Settings: site/settings.js's view when there is one, told to call setLayout on a change. Without it, the layout alone.
 * load() gives the module or null.
 */
export async function mountSettings(doc, host, { layout, setLayout, load = () => import("./settings.js").catch(() => null) }) {
  let m = null;
  try { m = await load(); } catch { m = null; }
  if (m?.settingsView) {
    try {
      // each change is told to the page's startLook (an "overture-look" event, as openSettings does), so the launcher is
      // repainted in it at once and its standing warning follows it, not only after the next start
      const win = doc.defaultView;
      m.settingsView(host, { onChange: (rec) => {
        const name = typeof rec === "string" ? rec : rec?.layout;
        if (name) setLayout(name);
        if (rec && typeof rec === "object" && win?.CustomEvent) { try { win.dispatchEvent(new win.CustomEvent("overture-look", { detail: rec })); } catch { /* nothing listens */ } }
      } });
      return "looks";
    } catch { /* fall back to the layout alone */ }
  }
  const said = el(doc, "p", "", "l-said");
  said.setAttribute("role", "status");
  host.replaceChildren(el(doc, "h3", "Layout"),
    radios(doc, "How the places are laid out", uid("layout"), LAYOUTS, layout(), (v) => { setLayout(v); said.textContent = `${LAYOUTS.find(([k]) => k === v)[1]}. The places and their order stay the same.`; }),
    said);
  return "layout";
}
