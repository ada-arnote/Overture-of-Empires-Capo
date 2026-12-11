// SPDX-License-Identifier: AGPL-3.0-or-later
// Now playing (ruling 166.5; docs/plans/unified-ui.md, B1): the launcher's stage, in the desktop app only. A game's page runs in
// one frame in home.html's #now, made once per game and never moved (moving a frame reloads it). On the stage it fills the
// window under a slim bar; Menus (the bar, Alt+Home, or All games in the game) hides it at its size, with visibility, so the
// game's layout and canvas are untouched, and docks a card where the layout puts it (site/stage.css). Every place opens while
// it runs; Return, the card or Alt+Home again, brings it back with the focus where it was.
// One game is on at a time: opening another asks whether to go back to the first or save and close it.
// A turn game waits by itself. A game alone on a clock is told "hidden" and stops its clock; a live game with a friend runs on,
// and the card says so and offers the pause both players see. The game's side is site/stagelink.js; the messages are window
// messages on the app's own origin, from a fixed list. The shell's rules for frames are desktop/frames.js.
// The website never runs this: home.js starts it only in the app.

export const LOAD_MIN = 700, LOAD_MAX = 20000; // the loading screen: shown at least this long, given up on after this long (ms)
export const STAGE_KEY = "capo-stage"; // this window's game on the stage (sessionStorage), so a reload opens it again
/** The frame's sandbox: scripts and its own origin (its saves and storage), its downloads and its outside links (the shell
 *  sends those to the system browser). Never the top page's navigation. */
export const FRAME_SANDBOX = "allow-scripts allow-same-origin allow-downloads allow-popups";
export const FRAME_ALLOW = "clipboard-write";
const FROM = ["ready", "state", "menus", "closed"];
/** How long Save and close waits for the game to say it has kept itself. */
export const CLOSE_MS = 1500;

/** The game a link opens on the stage: { key, url } for a page of play/ on this origin, or null for any other link. */
export function stagePage(href, base) {
  let u, b;
  try { u = new URL(href, base); b = new URL(base); } catch { return null; }
  const m = /^\/play\/([a-z]{1,20})\.html$/.exec(u.pathname);
  return u.protocol === b.protocol && u.host === b.host && m ? { key: m[1], url: u.href } : null; // by scheme and host: the app's scheme is its own
}
/** Where a game reopens after a reload: its own Continue (the story game resumes by itself). */
export const resumeUrl = (key, base) => new URL(`../play/${key}.html${key === "game" ? "" : "#continue"}`, base).href;
/** The launcher's address while a game is on the stage ("#play=banners"; plan 6.2), and the game an address names, or null. */
export const playHash = (key) => `#play=${key}`;
export const playOf = (hash) => { const m = /^#?play=([a-z]{1,20})$/.exec(String(hash || "")); return m ? m[1] : null; };

/** A message from the stage's frame, if it is one the launcher takes. */
export const fromStage = (d) => (d && typeof d === "object" && FROM.includes(d.stage) ? d : null);

/**
 * The card's words for how a game stands: { line, flag, pause } (pause: the words of the shared Pause, or "").
 * st is the game's last state message ({ line, turn, live, clock, paused, over }); nothing yet reads "In progress".
 */
export function cardWords(st = {}) {
  const line = typeof st.line === "string" && st.line.trim() ? st.line.trim() : "In progress.";
  if (st.over) return { line, flag: "The game is over.", pause: "" };
  if (st.live && st.clock) return { line, flag: st.paused ? "Live. Paused for you both." : "Live. The clock is running.", pause: st.paused ? "Start the clock" : "Pause for you both" };
  if (st.live) return { line, flag: "Live with a friend. The game goes on while you are here.", pause: "" };
  // a solo clock: held in the menus unless the player set it to run on (p123); a game that sends no paused flag is held
  if (st.clock) return { line, flag: st.paused === false ? "The clock runs while you are in the menus." : "Paused while you are in the menus.", pause: "" };
  if (st.turn) return { line, flag: "Your turn.", pause: "" };
  return { line, flag: "", pause: "" };
}
/** What is said once in the launcher when a hidden game's state changes, or "". */
export function newsOf(was = {}, st = {}, name = "The game") {
  if (st.over && !was.over) return `${name}: the game is over.`;
  if (st.turn && !was.turn) return `${name}: your turn.`;
  if (st.live && st.clock && st.paused !== !!was.paused && was.line !== undefined) return st.paused ? `${name}: paused for you both.` : `${name}: the clock runs again.`;
  return "";
}

/**
 * The stage over home.html's #now. o.gameName(key) and o.shotOf(key) name and picture a game; o.room() is where the keyboard
 * lands in the menus; o.say(words) speaks once; o.store keeps the game for a reload (sessionStorage); o.onMenus() and o.onClose()
 * hear the menus opening and a game closed (Home reads Continue again); o.look is the kept look record (site/looks.js), sent to
 * each page the frame loads and again whenever the look changes (site/tablelook.js paints the game in it); o.later stands in for
 * setTimeout; o.hist is history.
 * The address: on the stage the launcher's hash is "#play=<key>"; in the menus it is the place's own again. A new game adds
 * one entry to the history, so Back from the game shows the menus and Forward brings it back; every other change replaces the
 * entry. A reload at "#play=<key>" opens that game again at its Continue.
 */
export function createStage(doc, o = {}) {
  const $ = (id) => doc.getElementById(id), win = doc.defaultView, root = doc.documentElement, now = $("now"), stage = $("now-stage");
  const later = o.later || ((f, ms) => setTimeout(f, ms)), name = (k) => o.gameName?.(k) || "The game";
  let frame = null, game = null, mode = null, st = {}, closing = null, look = o.look ?? null;
  let away = null, push = false; // the place's address to go back to in the menus; whether the next address is a new entry
  // Nothing is sent to the frame until its page says ready: a message to its first, empty document makes the engine give the
  // game's page a new window, which the shell's preload never reaches, and the game would have no bridge.
  let ready = false;

  /** The rest of the page, which the keyboard and a screen reader leave alone while the game is on the stage. */
  const others = () => [...doc.body.children].filter((e) => e !== now && !["toasts", "l-status"].includes(e.id) && e.tagName !== "SCRIPT" && e.tagName !== "DIALOG");
  function setMode(m) {
    mode = m;
    if (m) root.dataset.now = m; else delete root.dataset.now;
    now.hidden = !m;
    $("now-card").hidden = m !== "menus";
    stage.setAttribute("aria-hidden", String(m !== "stage"));
    for (const e of others()) e.inert = m === "stage";
    tell(m === "stage" ? "shown" : m === "menus" ? "hidden" : "");
    // the window's title names what is in front: the game on the stage, else the launcher's room (beta-2 cold review, launcher 11)
    const room = o.room?.()?.textContent?.trim();
    if (m === "stage" && game) doc.title = `${name(game)} · Overture of Empires`; else if (room) doc.title = `${room} · Overture of Empires`;
    address();
    draw();
  }
  /** The launcher's address for what is in front: "#play=<key>" on the stage, else the place's own. */
  function address() {
    const h = win.location?.hash || "";
    let want = h;
    if (mode === "stage" && game) { if (!playOf(h)) away = h; want = playHash(game); } else if (playOf(h)) want = away || "#home";
    const add = push;
    push = false;
    if (want === h || !o.hist) return;
    try { if (add) o.hist.pushState(null, "", want); else o.hist.replaceState(null, "", want); } catch { /* a page with no history to write */ }
  }
  /** A message to the game's page, on this origin only. */
  function tell(kind) { if (kind && ready && frame?.contentWindow) frame.contentWindow.postMessage({ stage: kind }, win.location.origin); }
  /** tablelook hook: the look record to the game's page, which paints its table in it (site/tablelook.js). */
  function paint() { if (look && ready && frame?.contentWindow) frame.contentWindow.postMessage({ type: "look", record: look }, win.location.origin); }

  function draw() {
    for (const a of doc.querySelectorAll("#rail a[data-game]")) a.toggleAttribute("data-now", a.dataset.game === game);
    if (!game) return;
    const n = name(game), w = cardWords(st);
    $("now-title").textContent = n;
    $("now-game").textContent = n;
    $("now-line").textContent = w.line;
    $("now-flag").textContent = w.flag;
    $("now-flag").hidden = !w.flag;
    $("now-pause").hidden = !w.pause;
    $("now-pause").textContent = w.pause || "Pause";
    for (const b of ["now-back", "now-close"]) { let v = $(b).querySelector(".vh"); if (!v) { v = doc.createElement("span"); v.className = "vh"; $(b).append(v); } v.textContent = `: ${n}`; }
    const pic = o.shotOf?.(game), box = $("now-pic"), src = pic?.icon ? `icon:${pic.icon.g}` : pic?.src;
    if (pic && (box.dataset.key !== game || box.dataset.src !== src)) { // a new map, a new picture
      let img;
      if (pic.icon) { // a game's icon (site/gameicons.js): its layers, painted by site/gameicons.css
        img = doc.createElement("span");
        img.className = "g-icon"; img.dataset.g = pic.icon.g; img.setAttribute("aria-hidden", "true");
        for (const n of pic.icon.layers) { const i = doc.createElement("i"); i.className = `g-l${n}`; img.append(i); }
      } else {
        img = doc.createElement("img");
        for (const k of ["src", "width", "height"]) img.setAttribute(k, pic[k]);
        img.setAttribute("alt", ""); img.setAttribute("decoding", "async");
      }
      box.replaceChildren(img);
      box.dataset.key = game; box.dataset.src = src;
    } else if (!pic) { box.replaceChildren(); delete box.dataset.key; delete box.dataset.src; }
    if (frame) frame.title = `Now playing: ${n}`;
  }

  /** The loading screen: the game's name over a slow bar, drawn at once while its page loads. It goes when the page says ready
   *  (kept up for LOAD_MIN so it never flashes), or after LOAD_MAX if that never comes, and it is never in the way of the keyboard. */
  let veil = null, veilAt = 0;
  function loading(k) {
    unveil(true);
    veil = doc.createElement("div");
    veil.className = "now-loading";
    veil.setAttribute("role", "status");
    const inner = doc.createElement("div"), mark = doc.createElement("span"), label = doc.createElement("p"), line = doc.createElement("p"), bar = doc.createElement("span");
    inner.className = "now-loading-in"; mark.className = "now-loading-mark"; label.className = "now-loading-name"; line.className = "now-loading-line"; bar.className = "now-loading-bar";
    mark.setAttribute("aria-hidden", "true"); bar.setAttribute("aria-hidden", "true"); bar.append(doc.createElement("i"));
    label.textContent = name(k); line.textContent = "Setting the table";
    inner.append(mark, label, line, bar); veil.append(inner);
    veilAt = Date.now();
    stage.append(veil);
    later(() => unveil(), LOAD_MAX);
  }
  function unveil(now = false) {
    const v = veil;
    if (!v) return;
    veil = null;
    if (now) { v.remove(); return; }
    const wait = Math.max(0, LOAD_MIN - (Date.now() - veilAt));
    later(() => { v.classList.add("done"); later(() => v.remove(), 400); }, wait);
  }

  /** Puts a game on the stage: a new frame, once. A game the player opens is a new entry in the history; one reopened is not. */
  function start(p, again = false) {
    game = p.key; st = {}; ready = false; push = !again;
    frame = doc.createElement("iframe");
    frame.className = "now-frame";
    frame.setAttribute("sandbox", FRAME_SANDBOX);
    frame.setAttribute("allow", FRAME_ALLOW);
    frame.title = `Now playing: ${name(game)}`;
    frame.src = p.url;
    // a page that has loaded is told where it stands, as its own "ready" also asks (whichever comes first)
    frame.addEventListener("load", () => { if (frame?.contentWindow?.location.href === "about:blank") return; ready = true; tell(mode === "stage" ? "shown" : "hidden"); paint(); });
    stage.append(frame);
    loading(game);
    try { o.store?.setItem(STAGE_KEY, game); } catch { /* a reload starts at the launcher */ }
    setMode("stage");
    frame.focus();
    o.say?.(`${name(game)} is on. Menus, or Alt and Home, opens the launcher while it runs.`);
  }
  /** Back to the game, the focus where it was in it. */
  function back() {
    if (!game) return;
    setMode("stage");
    frame.focus();
    try { frame.contentWindow.focus(); } catch { /* the frame keeps its own focus */ }
  }
  /** The launcher's menus, with the game hidden and docked. */
  function menus() {
    if (mode !== "stage") return;
    setMode("menus");
    o.onMenus?.();
    o.room?.()?.focus();
    o.say?.(`${name(game)} is in Now playing. ${cardWords(st).flag || "Return brings it back."}`);
  }
  /** Save and close: the game is asked to keep itself; once it says so, or after CLOSE_MS, its frame goes. */
  function close() {
    if (!game) return Promise.resolve();
    if (closing) return closing.done;
    const n = name(game);
    let end;
    closing = { done: new Promise((ok) => { end = ok; }), end: () => end() };
    tell("close");
    later(() => closing?.end(), CLOSE_MS);
    return closing.done.then(() => {
      closing = null;
      frame?.remove();
      unveil(true);
      frame = null; game = null; st = {};
      try { o.store?.removeItem(STAGE_KEY); } catch { /* nothing kept */ }
      setMode(null);
      o.room?.()?.focus();
      o.say?.(`${n} is saved and closed. Continue has it.`);
      o.onClose?.();
    });
  }
  /** One game at a time: another asks first. Answers once the choice is made. again: the address already names it. */
  function ask(p, again = false) {
    const d = doc.createElement("dialog"), h = doc.createElement("h2"), say = doc.createElement("p"), row = doc.createElement("p");
    const keep = doc.createElement("button"), shut = doc.createElement("button"), n = name(game), m = name(p.key);
    d.className = "now-ask"; d.setAttribute("aria-labelledby", "now-ask-h"); h.id = "now-ask-h";
    h.textContent = `${n} is still on`;
    say.textContent = `Keep it and go back, or save and close it and open ${m}?`;
    keep.type = shut.type = "button";
    keep.className = "btn"; keep.textContent = `Go back to ${n}`;
    shut.className = "btn ghost"; shut.textContent = `Save and close it, open ${m}`;
    row.className = "now-acts"; row.append(keep, shut);
    d.append(h, say, row);
    doc.body.append(d);
    return new Promise((done) => {
      const end = (choice) => { d.close(); d.remove(); done(choice); };
      keep.addEventListener("click", () => { end("keep"); back(); });
      shut.addEventListener("click", () => { end("close"); close().then(() => start(p, again)); });
      d.addEventListener("cancel", (e) => { e.preventDefault(); end("stay"); address(); });
      d.showModal();
      keep.focus();
    });
  }
  /** Opens a link's game on the stage. Answers true when the link was the stage's (the caller stops it), else false. */
  function open(href) {
    const p = stagePage(href, win.location.href);
    if (!p) return false;
    if (!game) start(p);
    else if (p.key === game && !/#(open=|t=|lesson|shelf)/.test(p.url)) back();
    else ask(p);
    return true;
  }
  /** After a reload: the game that was on opens again at its Continue. hash is the address the launcher loaded at; a game it
   *  names ("#play=<key>") is the one, else the one this window kept. */
  function resume(hash = "") {
    if (game) return false; // a game opened while the launcher was still starting stays the one game
    let key = playOf(hash);
    if (!key) { try { key = o.store?.getItem(STAGE_KEY); } catch { key = null; } }
    if (!key || !/^[a-z]{1,20}$/.test(key) || !o.gameName?.(key)) return false;
    start({ key, url: resumeUrl(key, win.location.href) }, true);
    o.say?.(`${name(key)} opened again where it was kept.`);
    return true;
  }
  /** Alt+Home (the shell's Game, Home) and the in-page key: the game and the menus in turn. Answers false with no game on. */
  function toggle() { if (!game) return false; if (mode === "stage") menus(); else back(); return true; }

  win.addEventListener("message", (e) => {
    if (!frame || e.source !== frame.contentWindow || e.origin !== win.location.origin) return;
    const d = fromStage(e.data);
    if (!d) return;
    if (d.stage === "ready") {
      ready = true;
      unveil();
      // a page in the frame went to another game's page (Play again, a lesson): the card follows it
      const p = stagePage(frame.contentWindow.location.href, win.location.href);
      if (p && p.key !== game && o.gameName?.(p.key)) { game = p.key; st = {}; try { o.store?.setItem(STAGE_KEY, game); } catch { /* kept for this visit */ } address(); }
      tell(mode === "stage" ? "shown" : "hidden");
      paint();
      draw();
    } else if (d.stage === "state") {
      const was = st;
      st = { line: String(d.line || "").slice(0, 160), turn: !!d.turn, live: !!d.live, clock: !!d.clock, paused: d.paused === false ? false : d.paused === true ? true : undefined, over: !!d.over };
      const news = mode === "menus" ? newsOf(was, st, name(game)) : "";
      if (news) o.say?.(news);
      draw();
    } else if (d.stage === "menus") menus();
    else if (d.stage === "closed") closing?.end();
  });
  win.addEventListener("overture-menus", () => toggle());
  // Back and Forward: an address without the game shows the menus, the game's own brings it back, another game's asks first
  win.addEventListener("hashchange", () => {
    const k = playOf(win.location.hash);
    if (!k) { if (mode === "stage") menus(); return; }
    if (k === game) { if (mode !== "stage") back(); return; }
    if (!o.gameName?.(k)) return;
    const p = { key: k, url: resumeUrl(k, win.location.href) };
    if (!game) start(p, true); else ask(p, true);
  });
  // tablelook hook: a look changed in Settings (or the welcome toast) repaints the game on the stage
  win.addEventListener("overture-look", (e) => { if (e.detail && typeof e.detail === "object") { look = e.detail; paint(); } });
  $("now-menus").addEventListener("click", menus);
  $("now-back").addEventListener("click", back);
  $("now-close").addEventListener("click", () => { close(); });
  $("now-pause").addEventListener("click", () => tell("pause"));

  return { open, back, menus, close, resume, toggle, redraw: draw, get game() { return game; }, get mode() { return mode; }, get frame() { return frame; } };
}
