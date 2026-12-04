// SPDX-License-Identifier: AGPL-3.0-or-later
// The launcher shell: the desktop app's Home (site/home.html) as places, in five layouts (docs/plans/launcher-ui.md,
// sections 2 and 6; ruling 164). The places are one document in one order in every layout: Home, Continue, Library,
// Shelf, AI desk, Packs and updates, Settings, For testers, Coda. For testers holds the tester's kit (site/kit.js), which
// was once at the foot of Settings (cold review beta-1, S4). A layout is launcher.css plus the keyboard model here:
//   rail    Side Rail: Up and Down along the rail, Enter or Right goes into the room.
//   tabs    Banner Row: a tab list with one tab stop; Left, Right, Home and End change the place.
//   tiles   Trunk of Tiles: each group of tiles is one grid; the arrows move four ways, Home and End along a row.
//   split   Split Desk (the default, ruling 164.3): Continue and the library as two regions, F6 between them, and on
//           arrival the keyboard is on the first Continue.
//   ledger  Quartermaster's Ledger: the lists are tables; Up and Down by row, typing filters, a detail pane beside.
//   hall    Hall and Rooms (ruling 167.4): a rail of the games, the places as a list, the room, and the side panel At the
//           table. F6 steps through the four; Up and Down along the rail and the list, as in Side Rail.
//   grid    Gallery Wall (ruling 167.4): the games as a list beside the places, the library as a grid of covers that moves
//           four ways as Trunk of Tiles does, and a detail pane for the chosen cover. Choosing fills the pane and is said in
//           the status region; Enter plays. Where the pane is not drawn (a small window) a cover opens its page instead.
// The rail of games (#rail) and the side panel (#table) are in the document for every layout and hidden where unused.
// The shared parts (docs/plans/launcher-themes.md 4.7) are here too: say() speaks once in the status region, and toast()
// shows word from elsewhere without taking the keyboard. Status marks and row actions are drawn by launcher.css.
// Only roles, tab stops and the ledger's own row order (a sort the player asks for) change with the layout: no element
// is moved, so the reading order is the same in all five. The website never runs any of this.
// A game's own page (site/gamepage.js) is not a place of its own: it is the Library's, at "#game=<key>", so the places
// keep their order (ruling 164) and the Library stays marked while it shows. Escape or Back to the library goes back to
// the game's card. A move between places fades in (data-enter, site/launcher.css), never with motion reduced.

export const PLACES = [["home", "Home"], ["continue", "Continue"], ["library", "Library"], ["shelf", "Shelf"], ["ai", "AI desk"], ["packs", "Packs and updates"], ["settings", "Settings"], ["testers", "For testers"], ["coda", "Coda (later)"]];
export const LAYOUTS = [
  ["rail", "Side Rail", "Every place down the left, the room on the right."],
  ["tabs", "Banner Row", "The places as tabs across the top."],
  ["tiles", "Trunk of Tiles", "Large tiles, Continue the largest."],
  ["split", "Split Desk", "Continue on the left, the library on the right."],
  ["ledger", "Quartermaster's Ledger", "Compact tables with a detail pane. Typing filters them."],
  ["hall", "Hall and Rooms", "A rail of games, the places as a list, and At the table beside the room."],
  ["grid", "Gallery Wall", "The library as a wall of covers, with the chosen game beside it."],
];
/** The layouts that draw the rail of games, and the one that draws the side panel. */
const RAILED = ["hall", "grid"], PANELLED = ["hall"];
/** The layouts whose places are one tab stop walked with Up and Down. */
const ALONG = ["rail", "hall", "grid"];
export const DEFAULT_LAYOUT = "split";
/** Where the layout is kept when site/looks.js is not there to keep it. */
export const LAYOUT_KEY = "capo-launcher-layout";
/** The places Home shows together. */
const TOGETHER = ["home", "continue", "library"];
/** The lists that become grids (tiles) or tables (ledger), with the ledger's column names. */
export const LISTS = {
  going: ["Game", "Where it stands", "Open"],
  saves: ["Game", "Where it stands", "Open"],
  games: ["Name", "Kind", "About", "State", "Open"],
  early: ["Name", "About"],
};
const COLS = { Name: "name", Game: "name", Kind: "kind", About: "about", State: "state", "Where it stands": "state", Open: "open" };

export const layoutOf = (name) => (LAYOUTS.some(([k]) => k === name) ? name : DEFAULT_LAYOUT);
/** The game page's section, and the game a hash names ("#game=banners"), or null. */
export const GAME = "game";
export const gameOf = (hash) => { const m = /^#?game=([a-z]{1,20})$/.exec(String(hash || "")); return m ? m[1] : null; };
export const placeOf = (hash) => { const k = String(hash || "").replace(/^#/, ""); return PLACES.some(([p]) => p === k) ? k : null; };
export const nameOf = (place) => PLACES.find(([p]) => p === place)?.[1] || "Home";
/** Whether a place's section shows while view is the current place. */
export const shows = (view, place) => view === place || (view === "home" && TOGETHER.includes(place));

/** One step along a list of n: the next index for key, or -1 when the key is not the list's. Wraps at the ends. */
export function along(n, i, key, prev = ["ArrowUp"], next = ["ArrowDown"]) {
  if (!n) return -1;
  if (prev.includes(key)) return (Math.max(i, 0) - 1 + n) % n;
  if (next.includes(key)) return (i + 1) % n;
  if (key === "Home") return 0;
  if (key === "End") return n - 1;
  return -1;
}

/** One step in a grid of boxes ({x, y, w, h}, in reading order): Left and Right by one, Up and Down to the nearest box in
 *  the row above or below, Home and End along the row. -1 for a key the grid does not take; i itself at an edge. */
export function gridMove(boxes, i, key) {
  const b = boxes[i];
  if (!b) return -1;
  const mid = (x) => x.y + x.h / 2, row = (x) => Math.abs(mid(x) - mid(b)) < Math.min(x.h, b.h) / 2;
  if (key === "ArrowLeft") return Math.max(0, i - 1);
  if (key === "ArrowRight") return Math.min(boxes.length - 1, i + 1);
  if (key === "Home" || key === "End") { const same = boxes.map((x, j) => (row(x) ? j : -1)).filter((j) => j >= 0); return key === "Home" ? same[0] : same[same.length - 1]; }
  if (key !== "ArrowUp" && key !== "ArrowDown") return -1;
  const down = key === "ArrowDown", there = boxes.map((x, j) => [x, j]).filter(([x]) => (down ? mid(x) > b.y + b.h : mid(x) < b.y));
  if (!there.length) return i;
  const near = Math.min(...there.map(([x]) => Math.abs(mid(x) - mid(b)))), line = there.filter(([x]) => Math.abs(mid(x) - mid(b)) - near < 1);
  const cx = b.x + b.w / 2;
  return line.sort(([p], [q]) => Math.abs(p.x + p.w / 2 - cx) - Math.abs(q.x + q.w / 2 - cx))[0][1];
}

/** The ledger's filter: every word typed is somewhere in the row, in any case. */
export const matches = (text, q) => String(q || "").toLowerCase().split(/\s+/).filter(Boolean).every((w) => String(text).toLowerCase().includes(w));
/** A key that types a letter, a digit or a sign. */
export const typing = (e) => typeof e.key === "string" && e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.altKey && !e.metaKey;
/** The region F6 moves to, of n, from i (-1: in none). */
export const nextRegion = (n, i, back = false) => (i < 0 ? (back ? n - 1 : 0) : (i + (back ? -1 : 1) + n) % n);

const FOCUSABLE = "a[href], button, input, select, textarea, [tabindex]";
/** The lists Gallery Wall draws as covers. */
const GALLERY = ["games", "early"];

/** The page's one status region for the shared parts: made once, empty, so a screen reader reads what is put in later. */
export function statusBox(doc) {
  let box = doc.getElementById("l-status");
  if (!box) { box = doc.createElement("p"); box.id = "l-status"; box.className = "vh"; box.setAttribute("role", "status"); doc.body.append(box); }
  return box;
}
/** Says words once in the status region (the same words again are said again). */
export function say(doc, words) {
  const box = statusBox(doc);
  box.textContent = "";
  box.textContent = String(words);
  return box;
}
/** How long a toast that needs no answer stays, in milliseconds. */
export const TOAST_MS = 6000;
/**
 * A toast: word from elsewhere (a hidden game, an update, a mended theme), bottom right, or bottom left where the side
 * panel shows (launcher.css). It never takes the keyboard. Its words go to the status region once. One with an action
 * (o.label and o.act) or o.wait stays until it is answered or put away; any other goes after TOAST_MS. Answers
 * { el, close }. o.later(fn, ms) stands in for setTimeout.
 */
export function toast(doc, words, o = {}) {
  let region = doc.getElementById("toasts");
  if (!region) { region = doc.createElement("div"); region.id = "toasts"; region.className = "l-toasts"; doc.body.append(region); }
  const el = doc.createElement("div"), p = doc.createElement("p"), later = o.later || ((f, ms) => setTimeout(f, ms));
  el.className = "l-toast";
  if (o.mark) el.dataset.mark = o.mark;
  p.textContent = String(words);
  el.append(p);
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    if (typeof el.remove === "function") el.remove(); else el.parentElement?.replaceChildren(...el.parentElement.children.filter((x) => x !== el));
  };
  if (o.label && typeof o.act === "function") {
    const b = doc.createElement("button");
    b.type = "button"; b.className = "btn ghost small"; b.textContent = o.label;
    b.addEventListener("click", () => { close(); o.act(); });
    el.append(b);
  }
  const stays = o.wait || (o.label && o.act);
  if (stays) {
    const x = doc.createElement("button");
    x.type = "button"; x.className = "l-toast-x"; x.textContent = "Put away";
    x.addEventListener("click", close);
    el.append(x);
  } else later(close, o.ms ?? TOAST_MS);
  region.append(el);
  say(doc, words);
  return { el, close };
}
let active = null;
/** For the Settings place and site/settings.js: change the layout of the launcher on this page. */
export function setLayout(name) { return active ? active.setLayout(name) : layoutOf(name); }

/**
 * The shell over home.html's places. o.store keeps the layout when looks.js does not; o.hist is history (replaceState);
 * o.box(el) gives an element's box for the tiles' grid (getBoundingClientRect by default); o.onPlace(place, game) hears
 * each move, before the keyboard lands; o.gameName(key) names a game for its page, and is null for a game there is not.
 */
export function createShell(doc, o = {}) {
  const $ = (id) => doc.getElementById(id), root = doc.documentElement, nav = $("places"), list = $("place-list"), more = $("more"), app = $("app"), room = $("room-h"), filter = $("filter");
  const box = o.box || ((e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const rail = $("rail"), side = $("table");
  const railLinks = () => (rail ? [...rail.querySelectorAll("a[data-game]")] : []);
  const links = () => [...list.querySelectorAll("a[data-to]")], linkOf = (p) => $(`to-${p}`), sections = () => [...app.querySelectorAll("[data-place]")];
  const shown = (e) => { for (let x = e; x && x !== doc; x = x.parentElement) if (x.hidden) return false; return true; };
  const drawn = (e) => shown(e) && (!e.getClientRects || e.getClientRects().length > 0); // not put away by the stylesheet (a small window's bar)
  const rows = (ul) => [...ul.children].filter((li) => !li.hasAttribute("data-head"));
  const firstIn = (e) => [...e.querySelectorAll(FOCUSABLE)].find((x) => shown(x) && x.tabIndex >= 0 && !x.disabled);
  let layout = null, view = "home", game = null, sorts = {};
  /** The place the list marks: the Library while a game's page shows. */
  const at = () => (view === GAME ? "library" : view), at_ = at, title = () => (view === GAME ? o.gameName?.(game) || "Game" : nameOf(view));

  function setLayout(name) {
    const was = layout;
    layout = layoutOf(name);
    root.dataset.layout = layout;
    try { o.store?.setItem(LAYOUT_KEY, layout); } catch { /* kept for this visit only */ }
    if (was === "ledger" && layout !== "ledger") { filter.value = ""; runFilter(); }
    if (was === "grid" && layout !== "grid") { $("detail").hidden = true; delete $("detail").dataset.game; }
    more.textContent = layout === "tabs" ? "Places" : "More";
    close();
    dress();
    return layout;
  }

  /** Roles and tab stops for the layout, and the view: safe to run again after a list is filled anew. */
  function dress() {
    const tabs = layout === "tabs";
    if (tabs) { list.setAttribute("role", "tablist"); list.setAttribute("aria-label", "Places"); } else { list.removeAttribute("role"); list.removeAttribute("aria-label"); }
    for (const li of list.children) if (tabs) li.setAttribute("role", "presentation"); else li.removeAttribute("role");
    for (const a of links()) {
      if (tabs) { a.setAttribute("role", "tab"); a.setAttribute("aria-controls", "app"); } else { a.removeAttribute("role"); a.removeAttribute("aria-controls"); a.removeAttribute("aria-selected"); }
    }
    if (tabs) app.setAttribute("role", "tabpanel"); else { app.removeAttribute("role"); app.removeAttribute("aria-labelledby"); }
    for (const [id, cols] of Object.entries(LISTS)) {
      const ul = $(id);
      if (layout === "ledger") table(ul, cols); else untable(ul);
      rove(rows(ul).map((li) => li.querySelector("a")).filter(Boolean), layout === "tiles" || layout === "ledger" || layout === "grid");
    }
    $("find").hidden = layout !== "ledger";
    if (rail) { rail.hidden = !RAILED.includes(layout); rove(railLinks(), true); }
    if (side) side.hidden = !PANELLED.includes(layout);
    if (layout !== "ledger" && layout !== "grid") $("detail").hidden = true;
    if (layout === "grid") { const was = chosen(); delete $("detail").dataset.game; choose(was || covers()[0], { quiet: true }); }
    draw();
  }

  /** One tab stop over items (the first, or the one that had it), or every item its own stop again. */
  function rove(items, one, keep = items.find((a) => a.tabIndex === 0 && a.hasAttribute("tabindex"))) {
    for (const a of items) if (one) a.tabIndex = a === (keep || items.find(shown) || items[0]) ? 0 : -1; else a.removeAttribute("tabindex");
  }

  function draw() {
    for (const s of sections()) s.hidden = !shows(view, s.dataset.place);
    app.dataset.view = view;
    room.textContent = title();
    doc.title = `${title()} · Overture of Empires`;
    for (const a of links()) {
      const here = a.dataset.to === at();
      if (layout === "tabs") { a.setAttribute("aria-selected", String(here)); a.removeAttribute("aria-current"); } else if (here) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    }
    if (layout === "tabs") app.setAttribute("aria-labelledby", `to-${at()}`);
    for (const a of railLinks()) if (view === GAME && a.dataset.game === game) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    stop();
  }
  /** The places' one tab stop: on the place shown, or the first place drawn when a small window's bar puts it away. */
  function stop() { const here = linkOf(at()); rove(links(), layout !== "split" && layout !== "ledger", drawn(here) ? here : links().find(drawn)); }

  /** Goes to a place, or to a game's page (place GAME and o.game). focus: "room" (the place's heading), "tab" (its place
   *  in the list) or none. */
  function go(place, { focus = "room", game: g = null } = {}) {
    const page = place === GAME && g && (!o.gameName || o.gameName(g));
    view = page ? GAME : placeOf(place) || "home";
    game = page ? g : null;
    if (focus !== "tab") close(); // a small window's Places menu stays open while the arrows go along it
    o.onPlace?.(view, game);
    draw();
    enter();
    try { o.hist?.replaceState(null, "", view === GAME ? `#game=${game}` : `#${view}`); } catch { /* a page with no history to write */ }
    if (focus === "room") room.focus();
    else if (focus === "tab") linkOf(at()).focus();
    return view;
  }
  /** The room fades in anew (site/launcher.css; nothing with motion reduced). */
  function enter() { delete app.dataset.enter; void app.offsetWidth; app.dataset.enter = ""; }
  /** From a game's page back to the Library, the keyboard on that game's card. */
  function back() {
    const g = game;
    go("library", { focus: null });
    const card = ["games", "early"].flatMap((id) => [...$(id).querySelectorAll("a")]).find((a) => gameOf(a.getAttribute("href")) === g);
    if (card) card.focus(); else room.focus();
  }

  function open() { nav.dataset.open = ""; more.setAttribute("aria-expanded", "true"); }
  function close() { delete nav.dataset.open; more.setAttribute("aria-expanded", "false"); }
  more.addEventListener("click", () => { if (more.getAttribute("aria-expanded") === "true") close(); else { open(); (linkOf(at()) || links()[0]).focus(); } });
  // in the room: a game's card opens its page, and a link with data-go (Home's tiles, Back to the library) goes to a place
  // and the same in At the table
  const inRoom = (e) => {
    const a = e.target.closest?.("a[href]");
    if (!a || e.defaultPrevented) return;
    const g = gameOf(a.getAttribute("href")), to = a.dataset.go;
    if (g) { e.preventDefault(); go(GAME, { game: g }); }
    else if (to === "library" && view === GAME) { e.preventDefault(); back(); }
    else if (to && placeOf(to)) { e.preventDefault(); go(to); }
  };
  app.addEventListener("click", inRoom);
  side?.addEventListener("click", inRoom);

  list.addEventListener("click", (e) => {
    const a = e.target.closest?.("a[data-to]");
    if (!a) return;
    e.preventDefault();
    go(a.dataset.to, { focus: layout === "tabs" && !nav.hasAttribute("data-open") ? "tab" : "room" });
  });
  list.addEventListener("keydown", (e) => {
    const all = links().filter(drawn), a = e.target.closest?.("a[data-to]"), i = all.indexOf(a);
    if (i < 0) return;
    if (e.key === "Escape" && nav.hasAttribute("data-open")) { e.preventDefault(); close(); more.focus(); return; }
    if (ALONG.includes(layout)) {
      if (e.key === "ArrowRight") { e.preventDefault(); go(a.dataset.to); return; }
      const j = along(all.length, i, e.key);
      if (j >= 0) { e.preventDefault(); rove(all, true, all[j]); all[j].focus(); }
    } else if (layout === "tabs") {
      const j = along(all.length, i, e.key, ["ArrowLeft"], ["ArrowRight"]);
      if (j >= 0) { e.preventDefault(); go(all[j].dataset.to, { focus: "tab" }); all[j].scrollIntoView?.({ block: "nearest", inline: "nearest" }); }
      else if (e.key === " ") { e.preventDefault(); go(a.dataset.to, { focus: "tab" }); }
    } else if (layout === "tiles") grid(e, all, i);
  });

  /** The tiles' arrow keys over items, one of which has focus. */
  function grid(e, items, i) {
    const j = gridMove(items.map(box), i, e.key);
    if (j < 0) return;
    e.preventDefault();
    rove(items, true, items[j]);
    items[j].focus();
  }

  // the lists: a grid in tiles, a table in the ledger
  for (const id of Object.keys(LISTS)) {
    const ul = $(id);
    ul.addEventListener("keydown", (e) => {
      const items = rows(ul).filter(drawn).map((li) => li.querySelector("a")).filter(Boolean), i = items.indexOf(e.target);
      if (i < 0) return;
      if (layout === "grid" && e.key === "Enter" && covers().includes(e.target) && drawn($("detail"))) { e.preventDefault(); return play(e.target); }
      if (layout === "tiles" || layout === "grid") return grid(e, items, i);
      if (layout !== "ledger") return;
      if (typing(e)) { e.preventDefault(); filter.focus(); filter.value += e.key; runFilter(); return; }
      const j = along(items.length, i, e.key);
      if (j < 0 || (e.key === "ArrowUp" && i === 0) || (e.key === "ArrowDown" && i === items.length - 1)) { if (j >= 0) e.preventDefault(); return; }
      e.preventDefault(); rove(items, true, items[j]); items[j].focus();
    });
    ul.addEventListener("focusin", (e) => { if (layout === "ledger") detail(e.target.closest?.("li")); else if (layout === "grid" && covers().includes(e.target)) choose(e.target); });
  }
  // Gallery Wall: a click on a cover chooses it while the pane is drawn, and a second click (or Enter) plays
  for (const id of GALLERY) $(id).addEventListener("click", (e) => {
    const a = e.target.closest?.("li")?.querySelector("a");
    if (layout !== "grid" || !a || !covers().includes(a) || !drawn($("detail"))) return;
    e.preventDefault();
    if (e.detail > 1 || $("detail").dataset.game === keyOf(a)) return play(a);
    rove(covers().filter((x) => x.closest("ul") === a.closest("ul")), true, a);
    a.focus();
    choose(a);
  });

  /** The rail of games: Up and Down along it, Enter opens a game's page. */
  rail?.addEventListener("keydown", (e) => {
    const all = railLinks().filter(drawn), i = all.indexOf(e.target);
    if (i < 0) return;
    const j = along(all.length, i, e.key);
    if (j >= 0) { e.preventDefault(); rove(all, true, all[j]); all[j].focus(); }
  });
  rail?.addEventListener("click", (e) => {
    const a = e.target.closest?.("a[data-game]");
    if (!a) return;
    e.preventDefault();
    rove(railLinks(), true, a);
    go(GAME, { game: a.dataset.game });
  });

  /** Gallery Wall's covers: the way into each listed and early game, in reading order. */
  function covers() { return GALLERY.flatMap((id) => rows($(id)).filter(shown).map((li) => li.querySelector("a")).filter(Boolean)); }
  const keyOf = (a) => a.closest("li")?.dataset.key || gameOf(a.getAttribute("href")) || "";
  const chosen = () => covers().find((a) => keyOf(a) === $("detail").dataset.game);
  /** Plays the cover's game: the pane's Play is followed, as a click would follow it. */
  function play(a) { if ($("detail").dataset.game !== keyOf(a)) choose(a, { quiet: true }); $("detail-body").querySelector("a.btn")?.click(); }
  /** Fills the pane with a cover's game: its picture, name, kind, what it is, where it stands, Play and its page. */
  function choose(a, { quiet = false } = {}) {
    const li = a?.closest("li");
    if (!li) return;
    const key = keyOf(a), pane = $("detail"), body = $("detail-body"), out = [], cell = (c) => (li.querySelector(`[data-cell=${c}]`)?.textContent || "").trim();
    for (const x of covers()) x.closest("li").toggleAttribute?.("data-chosen", x === a);
    if (pane.dataset.game === key && !pane.hidden) return;
    const img = li.querySelector("img");
    if (img) { const p = doc.createElement("img"); for (const k of ["src", "width", "height"]) p.setAttribute(k, img.getAttribute(k) || ""); p.setAttribute("alt", ""); p.className = "l-pane-pic"; out.push(p); }
    const name = cell("name").replace(/ \(early\)$/, ""), h = doc.createElement("h3");
    h.textContent = name; out.push(h);
    for (const c of ["kind", "about", "state"]) if (cell(c)) { const p = doc.createElement("p"); p.textContent = cell(c); p.className = `l-pane-${c}`; out.push(p); }
    const acts = doc.createElement("p"), go1 = doc.createElement("a"), page = doc.createElement("a");
    acts.className = "l-pane-acts";
    go1.className = "btn"; go1.href = li.dataset.play || a.getAttribute("href"); go1.textContent = li.dataset.verb || "Play";
    page.className = "btn ghost"; page.href = `#game=${key}`; page.textContent = "Game page";
    for (const x of [go1, page]) { const v = doc.createElement("span"); v.className = "vh"; v.textContent = `: ${name}`; x.append(v); }
    acts.append(go1, page); out.push(acts);
    body.replaceChildren(...out);
    pane.dataset.game = key;
    pane.hidden = false;
    if (!quiet) say(doc, `${name}${cell("kind") ? `, ${cell("kind")}` : ""}. ${cell("state") || "Enter plays."}`);
  }
  filter.addEventListener("input", runFilter);
  filter.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown") return;
    const first = Object.keys(LISTS).map($).filter(shown).flatMap((ul) => rows(ul).filter(shown)).map((li) => li.querySelector("a")).find(Boolean);
    if (first) { e.preventDefault(); first.focus(); }
  });

  function runFilter() {
    const q = filter.value;
    let all = 0, seen = 0;
    for (const id of Object.keys(LISTS)) for (const li of rows($(id))) { all++; li.hidden = !matches(li.textContent, q); if (!li.hidden) seen++; }
    $("found").textContent = q.trim() ? `${seen} of ${all} shown.` : "";
  }

  /** A list as a table: a header row, row and cell roles, and a sort on the name. Done once a list; undone by untable. */
  function table(ul, cols) {
    ul.setAttribute("role", "table");
    ul.classList.add("l-table");
    let head = [...ul.children].find((li) => li.hasAttribute("data-head"));
    if (!head) {
      head = doc.createElement("li");
      head.setAttribute("data-head", "");
      head.className = "l-head";
      for (const c of cols) {
        const th = doc.createElement("span");
        th.setAttribute("role", "columnheader");
        th.setAttribute("data-col", COLS[c]);
        if (COLS[c] === "name") {
          const b = doc.createElement("button");
          b.type = "button"; b.className = "l-sort"; b.textContent = c;
          b.addEventListener("click", () => sort(ul, th));
          th.append(b);
        } else th.textContent = c;
        head.append(th);
      }
      ul.prepend(head);
    }
    head.setAttribute("role", "row");
    head.hidden = false;
    for (const li of rows(ul)) {
      li.setAttribute("role", "row");
      for (const w of li.querySelectorAll("[data-wrap]")) w.setAttribute("role", "none");
      for (const c of li.querySelectorAll("[data-cell]")) c.setAttribute("role", c.dataset.cell === "name" ? "rowheader" : "cell");
    }
  }
  function untable(ul) {
    ul.removeAttribute("role");
    ul.classList.remove("l-table");
    const head = [...ul.children].find((li) => li.hasAttribute("data-head"));
    if (head) head.hidden = true;
    if (sorts[ul.id]) { for (const li of sorts[ul.id].order) if (li.parentElement === ul) ul.append(li); delete sorts[ul.id]; head?.querySelector("[aria-sort]")?.removeAttribute("aria-sort"); }
    for (const li of rows(ul)) {
      li.removeAttribute("role");
      for (const w of li.querySelectorAll("[data-wrap]")) w.removeAttribute("role");
      for (const c of li.querySelectorAll("[data-cell]")) c.removeAttribute("role");
    }
  }
  /** Name: A to Z, then Z to A, then as listed. */
  function sort(ul, th) {
    const s = (sorts[ul.id] ??= { order: rows(ul), by: "none" });
    s.by = { none: "ascending", ascending: "descending", descending: "none" }[s.by];
    const key = (li) => (li.querySelector("[data-cell=name]")?.textContent || "").trim();
    const order = s.by === "none" ? s.order : [...s.order].sort((a, b) => key(a).localeCompare(key(b)) * (s.by === "ascending" ? 1 : -1));
    for (const li of order) ul.append(li);
    if (s.by === "none") { th.removeAttribute("aria-sort"); delete sorts[ul.id]; } else th.setAttribute("aria-sort", s.by);
  }

  /** The ledger's detail pane: the row in hand, said again with room to read, and its way in. */
  function detail(li) {
    const pane = $("detail"), body = $("detail-body");
    if (!li || li.hasAttribute("data-head")) return;
    const name = li.querySelector("[data-cell=name]"), link = li.querySelector("a"), out = [];
    const h = doc.createElement("h3"); h.textContent = (name?.textContent || "").trim(); out.push(h);
    for (const c of li.querySelectorAll("[data-cell]")) if (!["name", "open"].includes(c.dataset.cell) && c.textContent.trim()) { const p = doc.createElement("p"); p.textContent = c.textContent.trim(); out.push(p); }
    if (link) { const a = doc.createElement("a"); a.className = "btn small"; a.href = link.getAttribute("href"); a.textContent = link.textContent; out.push(a); }
    body.replaceChildren(...out);
    pane.hidden = false;
  }

  // Escape on a game's page: back to its card (not from a field, where Escape is the field's own)
  doc.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || view !== GAME || e.defaultPrevented || /^(input|select|textarea)$/i.test(e.target?.tagName || "")) return;
    e.preventDefault();
    back();
  });
  // F6 in Hall and Rooms: the rail of games, the places, the room and At the table, each as it is drawn
  doc.addEventListener("keydown", (e) => {
    if (e.key !== "F6" || layout !== "hall") return;
    const regions = [rail, nav, $("main"), side].filter((r) => r && drawn(r)), at = regions.findIndex((r) => r.contains(doc.activeElement));
    const r = regions[nextRegion(regions.length, at, e.shiftKey)];
    e.preventDefault();
    if (r === rail) (railLinks().find((a) => a.tabIndex === 0) || railLinks()[0])?.focus();
    else if (r === nav) (drawn(linkOf(at_())) ? linkOf(at_()) : links().find(drawn))?.focus();
    else if (r === side) (side.querySelector("h2") || firstIn(side))?.focus();
    else room.focus();
  });
  // F6 in Split Desk: the places, then each region of the room that shows
  doc.addEventListener("keydown", (e) => {
    if (e.key !== "F6" || layout !== "split") return;
    const regions = [nav, ...sections().filter((s) => !s.hidden)], at = regions.findIndex((r) => r.contains(doc.activeElement));
    const r = regions[nextRegion(regions.length, at, e.shiftKey)];
    e.preventDefault();
    (r === nav ? linkOf(view) : firstIn(r) || r.querySelector("h2")).focus();
  });

  nav.hidden = false;
  doc.defaultView?.addEventListener("resize", () => { if (layout) stop(); });
  active = { setLayout };
  return {
    setLayout, go, dress,
    get layout() { return layout; },
    get place() { return view; },
    get game() { return game; },
    /** On arrival: Split Desk puts the keyboard on the first Continue, so Enter resumes. */
    arrive() { if (layout === "split" && view === "home") { const a = ["going", "saves"].map($).filter(shown).map((ul) => rows(ul)[0]?.querySelector("a")).find(Boolean); if (a) a.focus(); } },
  };
}
