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

/** The update in words: About's, or plainly off when this copy has no update address or key. */
export function updateWords(st) {
  if (st && typeof st === "object" && st.off) {
    const note = typeof st.why === "string" ? st.why.replace(/Updates are off\..*$/, "").trim() : "";
    return `${note ? `${note} ` : ""}Updates are off until this copy has an update address and a signing key.`;
  }
  return updateBox(st)?.words || "No update to tell of. The app checks as it starts.";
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
  upd.replaceChildren(el(doc, "p", updateWords(st)));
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
  await packsPlace(doc, $("pack-list"), b, can);
}

const MB = 1024 * 1024;
/** A size in words: "8.4 MB", "120 MB", "12 KB". */
export function sizeWords(n) {
  if (!(n > 0)) return "size not known";
  if (n >= MB) return `${(n / MB).toFixed(n >= 100 * MB ? 0 : 1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

/** Why a pack was not installed, in one plain sentence. The shell's own words are shown after it, smaller. */
export function refusalWords(name, why) {
  const w = String(why || "");
  if (/damaged|SHA-256|not whole/i.test(w)) return `${name} arrived damaged, so nothing was installed. Try again later.`;
  if (/signature|trusted key|next key/i.test(w)) return `${name} is not signed with this app's key, so nothing was installed.`;
  if (/expired|issued/i.test(w)) return `The channel's copy of ${name} is out of date, so nothing was installed. Try again later.`;
  if (/could not be read|fetch|network|HTTP|ECONN|ENOTFOUND|timed out|404/i.test(w)) return `The pack channel could not be reached, so nothing was installed. Try again later.`;
  return `${name} was not installed.`;
}

/** Why the channel's offer of a pack could not be read, in one plain sentence. Nothing was tried yet. */
export function offerWords(name, why) {
  const w = String(why || "");
  if (/signature|trusted key/i.test(w)) return `The channel's copy of ${name} is not signed with this app's key.`;
  if (/expired|issued/i.test(w)) return `The channel's copy of ${name} is out of date. Try again later.`;
  if (/refused/i.test(w)) return `The channel's copy of ${name} is refused.`;
  return `The pack channel could not be reached for ${name}. Try again later.`;
}

/**
 * The pack rows from packs.status(): each pack the channel offers, then installed packs it does not offer.
 * Each { id, name, offer (version, size) or null, have (installed version, size) or null, why (a refusal or ""), broken
 * (on this computer but refused when checked, so it can only be removed) }.
 */
export function packRows(st) {
  const installed = Array.isArray(st?.packs) ? st.packs.filter((k) => typeof k?.id === "string") : [];
  const offered = Array.isArray(st?.offered) && !st.off ? st.offered.filter((k) => typeof k?.id === "string") : [];
  const brokenOf = (k) => !!k && !k.version && / is not used: /.test(String(k.why || "")); // on disk, but refused when checked
  const haveOf = (k) => (k?.version ? { version: String(k.version), size: Number(k.size) || 0 } : null);
  const rows = offered.map((o) => {
    const i = installed.find((k) => k.id === o.id);
    return { id: o.id, name: String(o.name || o.id), offer: o.version ? { version: String(o.version), size: Number(o.size) || 0 } : null, have: haveOf(i), why: String(i?.why || o.why || ""), broken: brokenOf(i) };
  });
  for (const i of installed) if (!rows.some((r) => r.id === i.id)) rows.push({ id: i.id, name: i.id, offer: null, have: haveOf(i), why: String(i.why || ""), broken: brokenOf(i) });
  return rows;
}

/** One line of what a pack is: installed or not, its version and size. */
export function packFacts(r) {
  const { have, offer } = r;
  if (have && offer && offer.version !== have.version) return `Installed: version ${have.version}. Version ${offer.version} is offered, ${sizeWords(offer.size)}.`;
  if (have) return `Installed: version ${have.version}, ${sizeWords(have.size)}.`;
  if (offer) return `Not installed. Version ${offer.version}, ${sizeWords(offer.size)}.`;
  return "Not installed.";
}

/**
 * The asset packs, each with Download (progress in words and a bar) and Remove (asked first, in the page). Progress is
 * told to the polite status line every 10 percent, not every step. When downloads are off, one line says why, and no
 * Download button is drawn. A finished change lands the keyboard on what happened, if the keyboard was there.
 */
async function packsPlace(doc, list, b, can) {
  const has = (c) => can.includes(c), p = b.packs;
  if (!has("packs.status") || !p?.status) { list.replaceChildren(el(doc, "p", "This copy of the app has no asset packs.")); return; }
  const canGet = has("packs.get") && !!p.get, canRemove = has("packs.remove") && !!p.remove;
  const intro = el(doc, "p", ""), ul = el(doc, "ul", undefined, "l-packs"), note = el(doc, "p", "", "l-said"), said = el(doc, "p", "", "vh");
  note.tabIndex = -1;
  said.setAttribute("role", "status");
  let st = null, rows = [];
  const busy = new Map(), done = new Map(); // id -> { step, bytes, total, tenth }; id -> { words, detail }
  let asking = null;
  const tell = (t) => { said.textContent = ""; said.textContent = t; };
  async function load() {
    try { st = await p.status(); } catch { st = null; }
    rows = st ? packRows(st) : [];
  }
  const nameOf = (id) => rows.find((r) => r.id === id)?.name || id;

  function button(k, text, label, cls, on) {
    const x = el(doc, "button", text, cls);
    x.type = "button";
    x.dataset.k = k;
    if (label !== text) x.setAttribute("aria-label", label);
    x.addEventListener("click", on);
    return x;
  }
  function progressWords(name, g) {
    if (g.step === "check") return `Checking every file of ${name}.`;
    if (g.step === "download" && g.total > 0) return `Downloading ${name}: ${sizeWords(g.bytes)} of ${sizeWords(g.total)}, ${Math.floor((100 * g.bytes) / g.total)} percent.`;
    return `Asking the channel for ${name}.`;
  }
  function row(r) {
    const li = el(doc, "li", undefined, "l-pack"), h = el(doc, "h4", r.name), hid = `pack-${r.id}-h`;
    h.id = hid; h.tabIndex = -1; // somewhere for the keyboard to land when a change takes its button away
    li.setAttribute("aria-labelledby", hid);
    li.dataset.pack = r.id;
    li.append(h, el(doc, "p", packFacts(r)));
    const g = busy.get(r.id), d = done.get(r.id);
    if (g) {
      const words = el(doc, "p", progressWords(r.name, g), "l-pack-now"), bar = el(doc, "progress");
      words.tabIndex = -1; words.dataset.k = "now";
      bar.setAttribute("aria-label", `Download of ${r.name}`);
      if (g.total > 0) { bar.setAttribute("max", String(g.total)); bar.setAttribute("value", String(g.bytes)); }
      g.words = words; g.bar = bar;
      li.append(words, bar);
      return li;
    }
    if (d) { const line = el(doc, "p", d.words, "l-pack-said"); line.tabIndex = -1; line.dataset.k = "said"; li.append(line); if (d.detail) li.append(el(doc, "p", d.detail, "l-note")); }
    else if (r.why) {
      const lead = r.broken ? `${r.name} is on this computer but is not used: it did not pass its check.`
        : /^The channel/.test(r.why) ? offerWords(r.name, r.why) : refusalWords(r.name, r.why);
      li.append(el(doc, "p", lead, "l-pack-why"), el(doc, "p", r.why, "l-note"));
    }
    if (asking === r.id) {
      const q = el(doc, "p", `Remove ${r.name}? Its files leave this computer. You can download it again later.`), qid = `pack-${r.id}-ask`;
      q.id = qid;
      const box = el(doc, "div", undefined, "l-pack-do l-pack-ask");
      box.setAttribute("role", "group");
      box.setAttribute("aria-labelledby", qid);
      box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); keep(r.id); } });
      box.append(button("yes", "Yes, remove", `Yes, remove ${r.name}`, "btn small", () => removeNow(r.id)), button("keep", "Keep it", `Keep ${r.name}`, "btn small ghost", () => keep(r.id)));
      li.append(q, box);
      return li;
    }
    const acts = [];
    if (canGet && !st.off && r.offer && (!r.have || r.have.version !== r.offer.version)) {
      const text = r.have ? `Download version ${r.offer.version}` : "Download";
      acts.push(button("get", text, `${text} of ${r.name}`.replace(/^Download of /, "Download "), "btn small", () => download(r.id)));
    }
    if (canRemove && (r.have || r.broken)) acts.push(button("remove", "Remove", `Remove ${r.name}`, "btn small ghost", () => ask(r.id)));
    if (acts.length) { const box = el(doc, "div", undefined, "l-pack-do"); box.append(...acts); li.append(box); }
    return li;
  }
  /** Draw the rows again. at: where the keyboard goes after, [id, part] in that pack's row; left out, it stays put. */
  function draw(at = null) {
    const a = doc.activeElement, from = a && a !== note && ul.contains(a) ? a.closest("li") : null;
    if (!at && from) at = [from.dataset.pack, a.dataset.k];
    const off = !!st?.off;
    intro.textContent = !st ? "The asset packs could not be listed."
      : off ? "Pack downloads are off until this copy has a pack address and a signing key."
      : rows.length ? "" : "The pack channel offers no packs yet.";
    intro.hidden = !intro.textContent;
    if (off && !rows.length) intro.textContent += " No asset packs are installed.";
    ul.replaceChildren(...rows.map(row));
    ul.hidden = !rows.length;
    if (at) {
      const li = [...ul.children].find((x) => x.dataset.pack === at[0]), t = li && at[1] && li.querySelector(`[data-k=${at[1]}]`);
      if (t) t.focus(); else if (note.textContent) note.focus(); else li?.querySelector("h4")?.focus();
    }
  }
  /** After a change: was the keyboard on this pack's row, or lost because its button went? Then it goes to what happened. */
  const inRow = (id) => { const a = doc.activeElement; return !a || a === doc.body || a === note || (a.closest?.("li")?.dataset.pack === id); };

  async function download(id) {
    const name = nameOf(id), g = { step: "head", bytes: 0, total: 0, tenth: 0 };
    busy.set(id, g); done.delete(id); note.textContent = "";
    draw([id, "now"]);
    tell(`Downloading ${name}.`);
    let r = null;
    try {
      r = await p.get(id, { onProgress: (e) => {
        if (!e || e.id !== id || !busy.has(id)) return;
        g.step = e.step; g.bytes = Number(e.bytes) || 0; g.total = Number(e.total) || 0;
        if (g.words) g.words.textContent = progressWords(name, g);
        if (g.bar && g.total > 0) { g.bar.setAttribute("max", String(g.total)); g.bar.setAttribute("value", String(g.bytes)); }
        if (e.step === "download" && g.total > 0) {
          const tenth = Math.floor((10 * g.bytes) / g.total);
          if (tenth > g.tenth && tenth < 10) { g.tenth = tenth; tell(`${name}: ${tenth * 10} percent.`); }
        } else if (e.step === "check") tell(`Checking every file of ${name}.`);
      } });
    } catch (err) { r = { ok: false, why: String(err?.message || err) }; }
    const here = inRow(id);
    busy.delete(id);
    const words = r?.ok ? `${name} version ${r.version || ""} is installed.`.replace(" version  is", " is") : refusalWords(name, r?.why);
    done.set(id, { words, detail: r?.ok ? "" : String(r?.why || "") });
    await load();
    draw(here ? [id, "said"] : null);
    if (!here) tell(words);
  }
  function ask(id) { asking = id; note.textContent = ""; draw([id, "keep"]); }
  function keep(id) { asking = null; draw([id, "remove"]); tell(`${nameOf(id)} is kept.`); }
  async function removeNow(id) {
    if (busy.has(id) || asking !== id) return; // asked once, removed once
    const name = nameOf(id);
    asking = null; done.delete(id);
    let r = null;
    try { r = await p.remove(id); } catch (err) { r = { ok: false, why: String(err?.message || err) }; }
    const words = r?.ok ? `${name} is removed.` : `${name} was not removed. ${r?.why || ""}`.trim();
    done.set(id, { words, detail: "" });
    await load();
    if (!rows.some((x) => x.id === id)) { note.textContent = words; done.delete(id); }
    draw([id, "said"]);
  }

  await load();
  list.replaceChildren(intro, ul, note, said);
  draw();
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
      const win = doc.defaultView;
      // p68: the Sounds box goes into Settings' own "Sound and motion" part, under its index
      m.settingsView(host, { picture: "shots/capo.webp", sound: doc.getElementById?.("sound") || null, onChange: (rec) => {
        const name = typeof rec === "string" ? rec : rec?.layout;
        if (name) setLayout(name);
        // the look, told to the page's startLook (site/looks.js), which paints it and keeps the standing warning in step
        if (rec && typeof rec === "object") try { win?.dispatchEvent(new win.CustomEvent("overture-look", { detail: rec })); } catch { /* nothing listens */ }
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

/**
 * Settings, Sounds: the launcher's own click and hover sounds, off unless turned on (site/launchsound.js). They play at
 * the games' volume, which the line under them says. o: { on, set(on), volume, play() }.
 */
export function mountSound(doc, host, o) {
  const said = el(doc, "p", "", "l-said");
  said.setAttribute("role", "status");
  host.replaceChildren(el(doc, "h3", "Sounds"),
    radios(doc, "Sounds in the launcher", uid("sound"), [["off", "Off", "No sound here."], ["on", "On", "A soft tick on a press, and a fainter one on a hover."]], o.on ? "on" : "off", (v) => {
      o.set(v === "on");
      said.textContent = v === "on" ? (o.volume ? "On. They play at the games' volume." : "On, but the games' volume is at 0. Raise it in a game's Settings.") : "Off.";
      if (v === "on") o.play?.();
    }),
    el(doc, "p", `They play at the games' volume, now ${o.volume} of 100. A game's Settings change it.`, "l-note"),
    said);
}
