// SPDX-License-Identifier: AGPL-3.0-or-later
// The desktop app's title screen and its own title bar (the frameless window, desktop/main.js). The app only: the website's
// Home never calls this. The title shows once per launch (the session's own storage), then the launcher is as it was.
import { aboutLines } from "./gamekit.js";

const SEEN = "capo-title-seen";

/** Whether the title screen should show: once per launch, and never over a game that is reopening after a reload. */
export function wantsTitle(store, hash = "") {
  if (/^#play=/.test(hash)) return false;
  try { return store?.getItem(SEEN) !== "1"; } catch { return true; }
}

/** The title bar's height when the window is frameless (the native buttons sit in it), else 0. */
export function barHeight(nav = globalThis.navigator) {
  const o = nav?.windowControlsOverlay;
  return o?.visible ? Math.round(o.getTitlebarAreaRect().height) : 0;
}

/** The window's own bar: a place to drag and the app's name. The native buttons (minimise, maximise, close) are the system's. */
export function mountBar(doc) {
  const h = barHeight(doc.defaultView?.navigator);
  if (!h) return 0;
  const root = doc.documentElement;
  root.dataset.frame = "own";
  root.style.setProperty("--tb", `${h}px`);
  if (!doc.getElementById("appbar")) {
    const bar = doc.createElement("div"), name = doc.createElement("span");
    bar.id = "appbar"; bar.className = "appbar"; bar.setAttribute("aria-hidden", "true");
    name.textContent = "Overture of Empires";
    bar.append(name);
    doc.body.prepend(bar);
  }
  return h;
}

function aboutPanel(doc) {
  const a = aboutLines(), box = doc.createElement("div"), line = (t, c) => { const p = doc.createElement("p"); p.textContent = t; if (c) p.className = c; return p; };
  box.className = "ts-about"; box.hidden = true; box.id = "ts-about";
  const h = doc.createElement("h2"); h.textContent = "About"; box.append(h, line(a.title), line(`${a.version}  ·  ${a.build}`, "ts-ver"), line(a.by), line(a.licence), line(a.fine));
  if (a.source) { const p = doc.createElement("p"), l = doc.createElement("a"); l.href = a.source; l.textContent = "Source code"; p.append(l); box.append(p); }
  return box;
}

/** Puts the title over the page. play() runs when it is dismissed; focus goes to Play, then back to where it was. */
export function showTitle(doc, { store, play } = {}) {
  const was = doc.activeElement, root = doc.createElement("div");
  root.id = "title-screen"; root.className = "ts"; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-labelledby", "ts-h");
  const mark = doc.createElement("span"), h = doc.createElement("h1"), sub = doc.createElement("p"), acts = doc.createElement("div"), go = doc.createElement("button"), more = doc.createElement("button");
  mark.className = "ts-mark"; mark.setAttribute("aria-hidden", "true");
  h.id = "ts-h"; h.textContent = "Overture of Empires";
  sub.className = "ts-sub"; sub.textContent = "Strategy games for the table";
  acts.className = "ts-acts";
  go.type = "button"; go.className = "ts-go"; go.textContent = "Play";
  more.type = "button"; more.className = "ts-more"; more.textContent = "About and credits"; more.setAttribute("aria-expanded", "false"); more.setAttribute("aria-controls", "ts-about");
  const about = aboutPanel(doc);
  acts.append(go, more);
  root.append(mark, h, sub, acts, about);
  const done = () => {
    try { store?.setItem(SEEN, "1"); } catch { /* shown again next time */ }
    root.classList.add("out");
    setTimeout(() => root.remove(), 220);
    root.removeEventListener("keydown", keys);
    try { was?.focus?.({ preventScroll: true }); } catch { /* the page keeps its focus */ }
    play?.();
  };
  const toggle = () => { about.hidden = !about.hidden; more.setAttribute("aria-expanded", String(!about.hidden)); };
  const keys = (e) => { if (e.key === "Escape") { if (!about.hidden) { toggle(); e.preventDefault(); } else done(); } };
  go.addEventListener("click", done);
  more.addEventListener("click", toggle);
  root.addEventListener("keydown", keys);
  doc.body.append(root);
  go.focus();
  return { done, el: root };
}
