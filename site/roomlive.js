// SPDX-License-Identifier: AGPL-3.0-or-later
// Live play through a room (ruling 155; server/worker/): the same live exchange as a direct connection, carried by the room's
// relay instead of a WebRTC data channel. Tables by turns run src/core/session.js, real time runs src/core/lockstep.js; either
// way the greeting picks the newest rules version both copies hold, the state-hash checkpoints compare both games, and a split
// stops both sides and saves both records, exactly as over a direct connection. The room passes each message on whole, unread.
// Used by site/livelink.js and site/inchplay.js; the same in the desktop app, which lets its pages reach the room server only.
import { DEALT, Refusal } from "../src/core/index.js";

/** The largest relayed message read: a split carries both whole games. */
export const MOST = 900000;

/**
 * Whether a live session (src/core/session.js) may take a move now: joined, at the same move, and dealt. A table not yet begun is
 * dealt by both sides after the greeting; session.up() is already true while that deal is on its way, and a move asked for then
 * is thrown out by the deal ("the game was dealt again"). Over the room's relay the deal takes a round trip, so wait for this.
 * Kept here, not in session.js, so the engine and with it the games' rules hashes stay as they are.
 */
export const ready = (s) => s.up() && (s.match.list.length > 0 || String(s.match.seed).startsWith(DEALT));

/**
 * Join a live exchange to a room this browser holds a seat in. rooms: roomsAt(); peer: the other person's seat in the room.
 * live: { attach(send), receive(x), detach() }: a session or a lockstep, or the page's own wrapper of one.
 * on: { joined(), left(), closed(reason), broken(refusal) }, all optional.
 * The exchange is attached each time the other person is at the table (after a drop too: it says where it stands and catches up),
 * and detached when they go. Returns { close(), up }.
 */
export function relayLive(rooms, code, { peer, live, on = {} }) {
  let present = false, conn = null;
  const join = () => {
    if (present) return;
    present = true;
    live.attach((x) => conn.relay(peer, JSON.stringify(x)));
    on.joined?.();
  };
  const leave = () => {
    if (!present) return;
    present = false;
    live.detach();
    on.left?.();
  };
  const see = (here) => (Array.isArray(here) && here.includes(peer) ? join() : leave());
  conn = rooms.connect(code, {
    welcome: (m) => see(m.here),
    here: (m) => see(m.here),
    relay: (m) => {
      if (!present || m.from !== peer || typeof m.data !== "string" || m.data.length > MOST) return;
      let x;
      try { x = JSON.parse(m.data); } catch { return; }
      try { live.receive(x); } catch (e) { if (!(e instanceof Refusal)) throw e; on.broken?.(e); }
    },
    away: () => leave(),
    closed: (e) => { leave(); on.closed?.(e?.reason || "the room closed"); },
  });
  return {
    close() { present = false; conn.close(); },
    get up() { return present; },
  };
}
