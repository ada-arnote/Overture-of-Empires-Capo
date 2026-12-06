// SPDX-License-Identifier: AGPL-3.0-or-later
// The app's own saves, listed where a page opens a saved file. In the desktop app (the bridge can list saves) a page's
// "open" first shows that kind's saves, newest first, each with Open and Remove, and "Open a file from elsewhere", which
// is the file picker as before. On the website the bridge cannot list, so "open" is the file picker at once, as before.
import { bridge } from "./bridge.js";

const known = new WeakMap(); // bridge -> true, false, or the promise of the answer

/** Whether this bridge can list saves. Once known it is a plain true or false, so a press on the web opens the picker
 *  at once, inside the press, as browsers ask. */
export function listable(b = bridge) {
  if (known.has(b)) return known.get(b);
  const p = Promise.resolve().then(() => b.info()).then((i) => !!i?.can?.includes("saves.list"), () => false).then((v) => { known.set(b, v); return v; });
  known.set(b, p);
  return p;
}
listable(); // asked when the page loads

export const sizeWords = (n) => (n < 1024 ? `${n} bytes` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
export const whenWords = (ms) => new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
/** What saves.read gave back when it could not read: { error } and nothing else. */
const failed = (r) => !r || typeof r !== "object" || (!Array.isArray(r) && typeof r.error === "string" && Object.keys(r).length === 1);
const WHY = { "not found": "This save is no longer there." };

/**
 * The list, as an element for the page's own dialog.
 * o: { kind, open(data, entry) -> maybe a sentence to show on that row, elsewhere(), only(entry) -> keep it?, label(entry) -> the
 *   words to show for it in place of its file name (Capo: "Poland, turn 17"), b, doc, env }
 */
export async function savesList(o) {
  const b = o.b || bridge, doc = o.doc || globalThis.document, env = o.env || globalThis;
  const el = (tag, text, cls) => { const e = doc.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  const button = (text, on, cls = "quiet") => { const x = el("button", text, cls); x.type = "button"; x.onclick = on; x.style.minHeight = "44px"; return x; };
  let all;
  try { all = (await b.saves.list(o.kind)).filter((e) => !o.only || o.only(e)); } catch { all = null; }
  const box = el("div", undefined, "stack"), head = el("p"), said = el("p"), ul = el("ul");
  said.setAttribute("role", "status");
  ul.setAttribute("aria-label", "Saves in the app");
  Object.assign(ul.style, { listStyle: "none", padding: "0", margin: "0", display: "grid", gap: "8px" });
  const other = button("Open a file from elsewhere", () => o.elsewhere());
  const count = () => { head.textContent = all === null ? "The app's saves could not be listed." : ul.children.length ? "Saves in the app, newest first." : "No saves here in the app yet."; };
  for (const e of all || []) {
    const words = o.label?.(e) || e.name, li = el("li"), name = el("b", words), about = el("span", `${whenWords(e.when)}, ${sizeWords(e.size)}.`), note = el("span"), row = el("div");
    Object.assign(li.style, { display: "grid", gap: "4px" });
    Object.assign(row.style, { display: "flex", flexWrap: "wrap", gap: "8px" });
    note.setAttribute("role", "status");
    const show = (t) => { note.textContent = t || ""; };
    const go = button("Open", async () => {
      let r;
      try { r = await b.saves.read(e.id); } catch { r = null; }
      if (failed(r)) return show(WHY[r?.error] || "This save is damaged.");
      show("");
      const back = await o.open(r, e);
      if (typeof back === "string") show(back);
    }, "main");
    go.setAttribute("aria-label", `Open ${words}`);
    // Remove asks for a second press, as Concede does in fable.js: a few seconds, and any other press or key puts it back
    // the name holds what the button shows, armed or not; putting it back is said, so it never changes in silence
    let armed = false, stop = () => {};
    const unarm = () => { armed = false; gone.textContent = "Remove"; gone.setAttribute("aria-label", `Remove ${words}`); };
    const gone = button("Remove", async () => {
      if (!armed) {
        armed = true; gone.textContent = "Remove: press again"; gone.setAttribute("aria-label", `Remove: press again, ${words}`); show("Press Remove again to move this save to the app's bin.");
        const off = (ev) => { if (ev?.target === gone) return; stop(); if (armed) { unarm(); show("Not removed."); } };
        const t = env.setTimeout(off, 4000);
        stop = () => { env.clearTimeout?.(t); for (const k of ["pointerdown", "keydown", "wheel"]) env.removeEventListener?.(k, off, true); };
        for (const k of ["pointerdown", "keydown", "wheel"]) env.addEventListener?.(k, off, true);
        return;
      }
      stop(); armed = false;
      let r;
      try { r = await b.saves.remove(e.id); } catch { r = null; }
      if (!r?.ok && r?.error !== "not found") { unarm(); return show("Not removed: the app refused it."); }
      const next = li.nextSibling || li.previousSibling;
      li.remove();
      count();
      said.textContent = `${words} moved to the app's bin.`;
      (next?.querySelector?.("button") || other).focus();
    }, "quiet danger");
    unarm();
    row.append(go, gone);
    li.append(name, about, row, note);
    ul.append(li);
  }
  count();
  box.append(head, ul, said, other);
  return box;
}

/**
 * A page's "open a saved file": the app's list when the bridge can list, else o.elsewhere() at once.
 * o: savesList's, and show(element) -> a function that closes what show opened (or nothing, for a list shown in place).
 * The list is closed before o.open runs, so a sentence o.open gives back shows only on a list shown in place.
 */
export function pickSave(o) {
  const b = o.b || bridge, can = listable(b);
  const go = async (yes) => {
    if (!yes) return o.elsewhere();
    let shut = null;
    const view = await savesList({
      ...o, b,
      open: (data, e) => { shut?.(); return o.open(data, e); }, // closed first: what opens may open a dialog of its own
      elsewhere: () => { shut?.(); o.elsewhere(); },
    });
    shut = o.show(view) || null;
    return view;
  };
  return typeof can === "boolean" ? go(can) : can.then(go);
}

// ---- the game a page keeps, resumed from its address: "#continue" (site/home.js's Continue, in the app) ----
// No data comes with it. The page resumes its kept game the way its own Continue button does, or shows its title page.

export const CONTINUE = "#continue";

/**
 * Takes "#continue" off the page's address and calls resume(), the page's own Continue. Any other hash is left alone.
 * o: { resume(), loc, hist }. Answers what resume() answered, or null when the hash was not "#continue".
 */
export function continueHanded(o) {
  const loc = o.loc || globalThis.location, hist = o.hist || globalThis.history;
  if (loc?.hash !== CONTINUE) return null;
  hist.replaceState(null, "", loc.pathname + loc.search);
  return o.resume();
}

// ---- a save handed to a page in its address: "#open=<kind>/<file>.json" (site/home.js's Continue, in the app) ----
// Only an id comes in the address, never data. The shell checks the id again (desktop/saves.js parseId).

/** A save id as the shell makes it: a kind, then a file of letters, digits and dashes. Nothing is decoded first. */
export const SAVE_ID = /^(table|story|campaign|ledger|scenario)\/([A-Za-z0-9-]{1,64})\.json$/;
const HANDED = "#open=";
/** How each kind of save opens, on the pages that load the module that opens it: kind -> { only(entry), open(data, entry) }. */
export const ways = new Map();
export const wayIn = (kind, way) => { ways.set(kind, way); };

/** The save a page is handed, as { id, kind, name }, or null: an id of a kind this page opens, that its only() keeps. */
export function handed(hash, opens) {
  if (typeof hash !== "string" || !hash.startsWith(HANDED)) return null;
  const id = hash.slice(HANDED.length), m = SAVE_ID.exec(id), way = m && opens.get(m[1]);
  if (!way) return null;
  const e = { id, kind: m[1], name: m[2] };
  return !way.only || way.only(e) ? e : null;
}

/**
 * Opens the save handed in the page's address, in the app only (it can list and read saves), the way the page's own
 * list opens it. The hash is taken off the address once read, so a reload does not open it again. On the web the hash
 * is left alone and nothing opens.
 * o: { opens: Map of kind -> way (default: ways), say(sentence), b, loc, hist }. Answers what it did:
 * "none", "web", "refused", "failed" or "opened".
 */
export async function openHanded(o) {
  const b = o.b || bridge, loc = o.loc || globalThis.location, hist = o.hist || globalThis.history, hash = loc?.hash || "";
  if (!hash.startsWith(HANDED)) return "none";
  let can = [];
  try { can = (await b.info())?.can || []; } catch { /* no app to ask */ }
  if (!can.includes("saves.read") || !can.includes("saves.list")) return "web";
  if (loc.hash === hash) hist.replaceState(null, "", loc.pathname + loc.search);
  const e = handed(hash, o.opens || ways);
  if (!e) { o.say("That save does not open here."); return "refused"; }
  let r;
  try { r = await b.saves.read(e.id); } catch { r = null; }
  if (failed(r)) { o.say(WHY[r?.error] || "This save is damaged."); return "failed"; }
  const back = await (o.opens || ways).get(e.kind).open(r, e);
  if (typeof back === "string") o.say(back);
  return "opened";
}
