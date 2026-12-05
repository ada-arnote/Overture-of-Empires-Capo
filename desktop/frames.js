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
