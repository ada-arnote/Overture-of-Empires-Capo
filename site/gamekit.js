// SPDX-License-Identifier: AGPL-3.0-or-later
// The game kit's script (p149; site/gamekit.css). In the desktop app, on a page that asks for it, it marks the root data-kit, which
// is all the kit's rules wait for; it then gives the page tooltips (a title becomes a plate that follows the pointer or the focus)
// and an About sheet, where the version, the source and the licence went when they left the title screen's footer.
// The website never gets the mark, so none of this runs there. The plain parts are tested in Node (test/gamekit.test.mjs).
import { BUILD, SOURCE_URL, VERSION } from "./config.js";

/** Is this the desktop app? Its shell hands a page a bridge that keeps settings; a browser has none. */
export const inApp = (host = globalThis) => !!host.bridge?.prefs;

/** The About sheet's lines: the program, the version, who made it, the licence and where the source is. No page is touched. */
export function aboutLines(name = "Overture of Empires") {
  return {
    title: name, version: `Version ${VERSION}`, build: `Page code ${BUILD}`, by: "Made by Arnote Studios.",
    licence: "Free software under the GNU Affero General Public License, version 3 or later. It comes with no warranty.",
    source: /^https:\/\//.test(SOURCE_URL) ? SOURCE_URL : "",
    fine: "Not affiliated with or endorsed by the makers of any game it is inspired by. Our own rules text, names, maps and art. Credits for the type, icons, maps and models are in the app's About window (Help, About).",
  };
}

/** Where a tooltip plate goes: above its target, centred, kept inside the window; below it when there is no room above. */
export function tipSpot(r, w, h, vw, vh, gap = 10) {
  const under = r.top - h - gap < 4;
  let x = r.left + r.width / 2 - w / 2;
  x = Math.max(6, Math.min(vw - w - 6, x));
  const y = under ? Math.min(vh - h - 6, r.bottom + gap) : r.top - h - gap;
  return { x: Math.round(x), y: Math.round(y), under, arrow: Math.round(r.left + r.width / 2 - x) };
}

/**
 * Starts the kit. o.sheet(title, node, closeLabel) shows a sheet (table.js); o.doc and o.host are the page and window.
 * Answers { on, about } or null when this is not the app. about() opens the About sheet.
 */
export function startKit({ doc = globalThis.document, host = globalThis, sheet, force = false } = {}) {
  if (!doc || !(force || inApp(host))) return null;
  const root = doc.documentElement;
  root.dataset.kit = "";
  root.dataset.app = "";

  // ---- tooltips: [data-tip], and every title in the page turned into one so the system's yellow box never shows
  const tip = doc.createElement("div");
  tip.id = "kit-tip"; tip.setAttribute("role", "presentation");
  doc.body.append(tip);
  let timer = 0, at = null;
  const hide = () => { clearTimeout(timer); at = null; tip.classList.remove("on"); };
  const show = (e) => {
    if (!e?.isConnected) return;
    const words = e.dataset.tip;
    if (!words) return;
    tip.textContent = words; tip.style.maxWidth = "260px";
    const s = tipSpot(e.getBoundingClientRect(), tip.offsetWidth, tip.offsetHeight, host.innerWidth, host.innerHeight);
    tip.style.left = `${s.x}px`; tip.style.top = `${s.y}px`; tip.style.setProperty("--ax", `${s.arrow}px`);
    tip.classList.toggle("under", s.under); tip.classList.add("on");
  };
  const target = (n) => n?.closest?.("[data-tip]") || null;
  const mine = (e) => { const t = target(e.target); if (!t || t === at) return; at = t; clearTimeout(timer); timer = setTimeout(() => show(t), 380); };
  doc.addEventListener("pointerover", mine);
  doc.addEventListener("pointerout", (e) => { if (!e.relatedTarget || !target(e.relatedTarget) || target(e.relatedTarget) !== at) hide(); });
  doc.addEventListener("focusin", (e) => { const t = target(e.target); if (t && e.target.matches?.(":focus-visible")) { at = t; show(t); } });
  doc.addEventListener("focusout", hide);
  doc.addEventListener("pointerdown", hide);
  doc.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
  /** A title becomes a tooltip: the words stay for a screen reader as the name when the control has no other. */
  const take = (e) => {
    const t = e.getAttribute?.("title");
    if (!t) return;
    e.dataset.tip = t; e.removeAttribute("title");
    if (!e.hasAttribute("aria-label") && !e.textContent.trim() && !e.hasAttribute("aria-labelledby")) e.setAttribute("aria-label", t);
  };
  const sweep = (n) => { if (n.nodeType !== 1) return; take(n); n.querySelectorAll?.("[title]").forEach(take); };
  sweep(root);
  new MutationObserver((list) => { for (const m of list) { if (m.type === "attributes") take(m.target); else m.addedNodes.forEach(sweep); } })
    .observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["title"] });

  // ---- the About sheet
  function about() {
    const a = aboutLines(), box = doc.createElement("div");
    box.className = "k-about";
    const add = (tag, text, cls) => { const n = doc.createElement(tag); n.textContent = text; if (cls) n.className = cls; box.append(n); return n; };
    add("h3", a.title);
    add("p", `${a.version} · ${a.build}`, "k-ver");
    add("p", a.by);
    add("p", a.licence);
    if (a.source) { const p = doc.createElement("p"), l = doc.createElement("a"); l.href = a.source; l.textContent = "Source code"; p.append(l); box.append(p); }
    add("p", a.fine, "k-fine");
    sheet?.("About", box, "Close");
  }
  // a button for it at the end of the title screen's column, where the footer's links used to be
  const links = doc.querySelector(".title .links");
  if (links && sheet && !links.querySelector("[data-kit-about]")) {
    const b = doc.createElement("button");
    b.type = "button"; b.className = "text"; b.dataset.kitAbout = ""; b.textContent = "About";
    b.addEventListener("click", about);
    links.append(b);
  }
  return { on: true, about, hide };
}
