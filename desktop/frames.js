// SPDX-License-Identifier: AGPL-3.0-or-later
// Overture of Empires, desktop shell: the rules for frames, for the launcher's stage (ruling 166.6; docs/plans/unified-ui.md,
// B1, and the spike's findings in docs/plans/unified-ui-spike.md). Plain Node, no Electron, so it is tested in Node.
// The launcher's page (site/home.html), and no other, holds one frame, and only of the app's own pages:
//   - frameAllowed: the shell's will-frame-navigate rule. A frame loads only an app page, as a direct child of a top-level
//     launcher, and never the launcher itself. A frame in a game page, a frame in a frame or a frame of anything else stops.
//   - pageHeaders: every page the app serves refuses to be framed by anything but the app (frame-ancestors is ignored in a
//     page's own meta rule, so the shell sends it; it and the page's rule both apply).
//   - asker: a streamed answer goes to the frame that asked, and stops when that frame navigates or goes.

export const FRAME_ANCESTORS = "frame-ancestors 'self'";

const bare = (u) => String(u || "").split("#")[0].split("?")[0];

/**
 * May a frame load url? parent is the frame's parent ({ url, parent }), or null for a top-level page. start is the launcher's
 * address; fromApp(url) says whether an address is the app's own.
 */
export function frameAllowed(url, parent, start, fromApp) {
  if (!parent || parent.parent || !fromApp(url)) return false;
  return bare(parent.url) === start && bare(url) !== start;
}

/** The headers of one served file: a page also refuses to be framed by anything but the app. */
export function pageHeaders(type) {
  return { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store", ...(String(type).startsWith("text/html") && { "Content-Security-Policy": FRAME_ANCESTORS }) };
}

/**
 * Where a streamed answer goes, and when its asker has gone. e is the IPC event (e.sender, the window's web contents;
 * e.senderFrame, the frame that asked). drop() stops the call. Answers { send(channel, ...args), done() }: send reaches
 * the asking frame only, and drops the call once that frame is gone; done() takes the watchers away.
 * The call is dropped when the window goes, when its top page navigates (which takes every frame with it), or when the
 * asking frame navigates. The preload also cancels its own open asks on pagehide, which covers a removed frame at once.
 */
export function asker(e, drop) {
  const wc = e.sender, frame = e.senderFrame;
  let dropped = false;
  const stop = () => { if (!dropped) { dropped = true; drop(); } };
  if (!frame) { stop(); return { send: () => {}, done: () => {} }; }
  const pid = frame.processId, rid = frame.routingId, gone = () => frame.isDestroyed?.() || frame.detached;
  const nav = (_ev, _url, _code, _text, _main, fpid, frid) => { if (fpid === pid && frid === rid) stop(); };
  wc.once("destroyed", stop); wc.on("did-navigate", stop); wc.on("did-frame-navigate", nav);
  return {
    send: (ch, ...a) => { if (dropped) return; if (wc.isDestroyed() || gone()) { stop(); return; } frame.send(ch, ...a); },
    done: () => { if (!wc.isDestroyed()) { wc.off("destroyed", stop); wc.off("did-navigate", stop); wc.off("did-frame-navigate", nav); } },
  };
}

// The shell's own trips to a page (an "Open in the desktop app" link, Help's Tell us what happened and For testers, About's
// Credits, a link out of the Help window) and Now playing (plan 6.5 and 6.7). Loaded over the launcher, any of them would end the
// game on its stage. So on the launcher the shell asks the page instead:
//   - "hash": the launcher itself, at a place (#feedback, #testers) or at Home: the stage goes to its menus, and the hash is set,
//     so home.js's own hashchange opens the place. Nothing reloads.
//   - "stage": a game's page: handed to the launcher as a link, so the stage opens it, or asks first when another game is on.
//   - "ask": any other page, with a game on the stage: the shell asks before it leaves the launcher.
//   - "load": as before: not on the launcher, or no game on.

const PLAY = /^\/play\/[a-z]{1,20}\.html$/;

/** The game page on the launcher's stage, or null. top is the window's main frame ({ url, frames }). */
export function stageOn(top, start, fromApp) {
  if (!top || bare(top.url) !== start) return null;
  const f = (top.frames || []).find((x) => fromApp(x?.url) && bare(x.url) !== start);
  return f ? f.url : null;
}

/** How the shell takes a trip to target (an app address) from the page at current: "hash", "stage", "ask" or "load". */
export function goTo(current, target, start, on) {
  if (bare(current) !== start) return "load";
  if (bare(target) === start) return "hash";
  let path = "";
  try { path = new URL(target).pathname; } catch { return "load"; }
  if (PLAY.test(path)) return "stage";
  return on ? "ask" : "load";
}

/** The script the shell runs in the launcher's page for a "hash" or "stage" trip. The address goes in as a JSON string. */
export function stageScript(kind, target) {
  if (kind === "hash") {
    const h = new URL(target).hash;
    // Game, Home's own event: with a game on the stage it shows the menus; with no game it opens Home (home.js); in the menus it
    // would bring the game back, so it is not sent then. With a place to open, it is sent only to leave the stage.
    if (!h) return `(() => { if (document.documentElement.dataset.now !== "menus") dispatchEvent(new Event("overture-menus")); })()`;
    return `(() => { if (document.documentElement.dataset.now === "stage") dispatchEvent(new Event("overture-menus")); const h = ${JSON.stringify(h)};`
      + ` if (location.hash === h) dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = h; })()`;
  }
  if (kind === "stage") {
    // a plain click on a link, which home.js hands to the stage (stage.open); a page that is not the stage's then loads as a link
    return `(() => { const a = document.createElement("a"); a.href = ${JSON.stringify(target)}; a.hidden = true; document.body.append(a); a.click(); a.remove(); })()`;
  }
  throw new Error(`no script for ${kind}`);
}
