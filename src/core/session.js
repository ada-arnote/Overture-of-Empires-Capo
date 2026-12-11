// SPDX-License-Identifier: AGPL-3.0-or-later
// A table played live between two browsers, over any channel that carries plain messages in order (site/livelink.js uses WebRTC).
// Both sides keep the whole game and check every move by the rules, so neither can send a move that is not allowed.
// Nobody can peek at the dice: before each move each side commits to a secret (sends only its hash). The mover sends the move
// with its secret, the other answers with its own, and that move's dice are mixed with both (the match's salts). A game dealt
// live gets its seed the same way, so neither side chooses the deal. Hidden things (cards in hand) are still in both browsers.
// Each side's greeting carries its rules hash for this game (line.js); different rules, or none (an older copy), stop before any move.
// It also lists every version of the game this copy holds (its own and the rules shelf's, src/shelf). A game begun on either side
// goes on in the version it was begun in; a table not yet begun runs the newest version both sides hold with the same hash, so a
// copy holding only an older version still plays one that holds both. An older copy sends one version: a list of one.
// A state hash in play: after every move each side sends the fingerprint of the game it reached, with the move's place; the other
// compares it with its own at the same place, even when it comes late. A difference stops both sides at once: each sends its whole
// game, and the page saves both for study (splitFile). An older copy sends no fingerprints, so nothing more is checked: it plays on.
import { canon } from "./canon.js";
import { sha256 } from "./digest.js";
import { heldOf, listOf, newestShared, rulesDiffer, rulesOf } from "./line.js";
import { Refusal, createMatch, readOptions, shelved } from "./match.js";

const V = 1, SECRET = /^[0-9a-f]{32}$/, HASH = /^[0-9a-f]{64}$/, MOST = 20000, KEEP = 64, BIG = 4000000;
const hex = (text) => sha256(new TextEncoder().encode(text));
/** The hash a side sends before its secret. */
export const commitOf = (r) => hex(`capo-live/${r}`);
/** The salt of move n, from both secrets. */
export const saltOf = (n, host, guest) => hex(canon(["capo-salt", n, host, guest])).slice(0, 8);
/** A seed dealt live starts with this, so a game is dealt once. */
export const DEALT = "live:";
export const seedOf = (host, guest) => DEALT + hex(canon(["capo-deal", host, guest])).slice(0, 24);
/** What a player is told when the two games part. */
export const SPLIT = "Your game and your friend's game no longer match, so it stopped here. Both records are saved.";
/** The file of a split, for the maker: this side's save, with where the games parted and the other side's record (its
 *  fingerprint there, and its whole save when it came). at: the move (turn play) or frame (real time) of the check. */
export function splitFile({ at, unit = "move", ours, theirs }) {
  const { save, ...mark } = ours;
  return canon({ ...JSON.parse(save), split: { at, unit, ours: mark, theirs: theirs ?? null } });
}

const isN = (n) => Number.isInteger(n) && n >= 0 && n <= MOST;
/** A table's options read under another version of its game: only what that version knows, and anything it lacks must stand at
 *  its normal value. Refuses otherwise. */
function carry(from, to, options) {
  const o = {};
  for (const [k, v] of Object.entries(options)) {
    if (Object.hasOwn(to.options, k)) o[k] = v;
    else if (canon(v) !== canon(from.options[k]?.normal)) throw new Refusal("option", `option "${k}" is not in version ${to.version}`);
  }
  return readOptions(to, o);
}
/** The moves of a game as places in the list of legal moves, as in a link. */
function places(m) {
  const again = createMatch(m.game, { options: m.options, seed: m.seed, salts: m.salts });
  return m.list.map((mv) => { const want = canon(mv), i = again.legal().findIndex((x) => canon(x) === want); again.play(mv); return i; });
}
function rebuild(game, options, seed, list, salts) {
  const m = createMatch(game, { options, seed, salts });
  for (const i of list) { const mv = m.legal()[i]; if (!mv) throw new Refusal("live", "a move that is not allowed"); m.play(mv); }
  return m;
}

/**
 * side: "host" or "guest". owns(seat, match): whether a seat is played from this side (the host plays its own seats and the bots).
 * secret(): 32 fresh hex digits. What the table is told:
 *   moved(move): a move from the other side is final, play it. dealt(seed): a game not yet begun gets a fresh seed.
 *   adopt(match): the other side is further on; take a copy of its game (this one stays the session's own). trouble(text, stop): something to say; stop ends live play.
 * rules(id): this copy's { version, hash } for a game (line.js; a test may give another). held(id): every version it holds, newest
 * first (heldOf; given rules, just that one). versions(id, version): the game object for a version held (the engine's shelf).
 * A table not yet begun that changes version is handed over as adopt(match), in the version both hold.
 * split(record): the two games parted (their fingerprints differ at a move): live play has stopped on both sides, no move is taken
 * any more, and record is { at, unit, ours: { f, save }, theirs: { f, save } or null } for splitFile. Told once, when the other
 * side's record has come or detach() gives up waiting for it. Without split, a difference is said through trouble, as before.
 * print(match): the fingerprint sent and compared (match.fingerprint; a test may give another).
 */
export function createSession({ side, owns, secret, moved, dealt, adopt, trouble, split = null, print = (x) => x.fingerprint(), rules = rulesOf, held = (id) => (rules === rulesOf ? heldOf(id) : [rules(id)].filter(Boolean)), versions = shelved }) {
  let m = null, send = null, synced = false, pending = null, sent = null, told = null, deal = null, parting = null;
  const mine = new Map(), theirs = new Map(), done = new Map(), asked = new Map(), prints = new Map(), theirPrints = new Map();
  const both = (a, b) => (side === "host" ? [a, b] : [b, a]);
  const stop = (text) => { trouble(text, true); s.detach(); };
  const at = () => m.list.length;
  /** This copy's { version, hash } for a game object: the current version's from rules, a shelf version's from the list held. */
  const ownOf = (g) => (g.version === rulesOf(g.id)?.version ? rules(g.id) : held(g.id).find((x) => x.version === g.version)) ?? null;

  function commit(n) {
    if (!send || !synced || at() !== n || m.turn === null) return;
    if (!mine.has(n)) { const r = secret(); mine.set(n, { r, c: commitOf(r) }); }
    send({ t: "commit", n, c: mine.get(n).c, f: prints.get(n) ?? print(m) });
  }
  function theirCommit(n) { // their commit for move n, once it is here
    if (theirs.has(n)) return Promise.resolve(theirs.get(n));
    return new Promise((resolve) => asked.set(n, resolve));
  }
  /** A move is final on this side: the table plays it with this salt. */
  function final(n, mv, salt) {
    done.set(n, { key: canon(mv), salt });
    for (const map of [done, mine, theirs]) for (const k of map.keys()) if (k < n - 8) map.delete(k);
    mark();
    commit(n + 1);
  }
  function inStep(n, c) {
    if (c.f !== (prints.get(n) ?? print(m))) { part(n, c.f); return false; }
    return true;
  }

  /** A checkpoint: the fingerprint this side reached at this move, kept a while and sent, then compared with theirs. */
  function mark() {
    const n = at();
    prints.set(n, print(m));
    for (const k of prints.keys()) if (k < n - KEEP) prints.delete(k);
    send?.({ t: "print", n, f: prints.get(n) });
    check(n);
  }
  function check(n) {
    if (!prints.has(n) || !theirPrints.has(n)) return;
    if (prints.get(n) !== theirPrints.get(n)) { part(n, theirPrints.get(n)); return; }
    theirPrints.delete(n);
  }
  /** The games parted at move n: no more moves; this side's whole game goes across, and both records are kept once theirs comes. */
  function part(n, f) {
    if (parting) return;
    if (!split) { stop("The two browsers see this game differently, so live play stopped. It goes on by links."); return; }
    parting = { at: n, ours: { f: prints.get(n) ?? (at() === n ? print(m) : null), now: at(), save: m.save() }, theirs: { f }, done: false };
    if (pending) { const p = pending; pending = null; p.reject(new Refusal("split", "the two games no longer match")); }
    send?.({ t: "split", n, f: parting.ours.f, save: parting.ours.save });
    if (parting.theirs.save !== undefined) parted();
  }
  function parted() {
    if (!parting || parting.done) return;
    parting.done = true;
    const { at: n, ours, theirs: t } = parting;
    s.detach();
    split({ at: n, unit: "move", ours, theirs: t.f === undefined && t.save === undefined ? null : t });
  }

  function hello(h) {
    if (h.v !== V) return stop("The other browser has a different version of the live table. Play goes on by links.");
    if (h.side === side) return stop("Both browsers think they made this game, so live play stopped.");
    if (h.game !== m.game.id) return stop("The other browser has a different game open, so live play stopped.");
    if (!Array.isArray(h.moves) || !Array.isArray(h.salts) || h.moves.length > MOST) return stop("The other browser has a different game open, so live play stopped.");
    // which version: the one a game was begun in, else the newest both hold
    const ours = held(m.game.id), own = ownOf(m.game), theirs = listOf(h), apart = () => rulesDiffer(own, { version: h.version, hash: h.rules }) || rulesDiffer({}, {});
    const fixed = at() ? m.game.version : h.moves.length ? h.version : null;
    const pick = fixed === null ? newestShared(ours, theirs) : newestShared(ours.filter((x) => x.version === fixed), theirs);
    if (!pick || (at() && h.moves.length && h.version !== m.game.version)) return stop(apart());
    let to = m.game, options = m.options;
    if (pick.version !== m.game.version) {
      to = versions(m.game.id, pick.version);
      if (!to || to.id !== m.game.id || to.version !== pick.version) return stop(apart());
      try { options = carry(m.game, to, m.options); } catch { return stop("This table's options are not in the version of the rules you both hold, so live play stopped."); }
    }
    // their options as they stand, or read the same way when they change version too
    // (an option the newer version added stands at its normal value, as carry reads it)
    const known = (o) => { const kept = Object.fromEntries(Object.entries(o || {}).filter(([k]) => Object.hasOwn(to.options, k))); try { return canon(readOptions(to, kept)); } catch { return canon(kept); } };
    if (h.version === pick.version ? canon(h.options) !== canon(options) : known(h.options) !== known(options)) return stop("The other browser has a different game open, so live play stopped.");
    if (to !== m.game) { m = createMatch(to, { options, seed: m.seed }); adopt(m); }
    let them;
    if (h.seed !== m.seed) { // only a game not begun: undealt on both sides is dealt now; dealt on one side is taken by the other
      const ours = m.seed.startsWith(DEALT), theirsDealt = String(h.seed).startsWith(DEALT);
      if (at() || h.moves.length || (ours && theirsDealt)) return stop("The two browsers have different games, so live play stopped.");
      synced = true;
      if (!ours && !theirsDealt) return dealing();
      if (ours) { mark(); commit(0); return undefined; }
      them = createMatch(m.game, { options: m.options, seed: h.seed });
    } else {
      try { them = rebuild(m.game, m.options, h.seed, h.moves, h.salts); } catch { return stop("The other browser sent a game the rules do not allow, so live play stopped."); }
    }
    const a = m.list.map((mv, i) => canon([mv, m.salts[i]])), b = them.list.map((mv, i) => canon([mv, them.salts[i]]));
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return stop("The two browsers tell this game differently, so live play stopped. It goes on by links.");
    if (b.length > a.length || them.seed !== m.seed) {
      // our own last move went out, they played it, and its answer was lost: their secret must match what they promised
      if (sent && b.length === sent.n + 1 && h.told?.n === sent.n && theirs.has(sent.n) && commitOf(h.told.r) !== theirs.get(sent.n).c) return stop("The other browser changed a secret it had promised, so live play stopped.");
      m = them;
      adopt(them);
    }
    sent = null;
    synced = true;
    if (!at() && !m.seed.startsWith(DEALT)) return dealing();
    mark();
    commit(at());
    return undefined;
  }
  function dealing() {
    if (!deal) { const r = secret(); deal = { r, c: commitOf(r) }; }
    send({ t: "deal", c: deal.c });
  }
  function dealt2(r) {
    const seed = seedOf(...both(deal.r, r));
    m = createMatch(m.game, { options: m.options, seed });
    mine.clear(); theirs.clear(); done.clear(); prints.clear(); theirPrints.clear();
    // a move asked for before the deal was for the game not yet dealt: it is not played
    if (pending) { const p = pending; pending = null; sent = null; p.reject(new Refusal("step", "the game was dealt again")); }
    dealt(seed);
    mark();
    commit(0);
  }

  const s = {
    /** The game the table holds now; a copy is kept here. */
    start(match) { m = createMatch(match.game, { options: match.options, seed: match.seed, salts: match.salts }); for (const mv of match.list) m.play(mv); },
    /** A channel is open: say where we stand. */
    attach(out) {
      if (parting) return;
      send = out; synced = false;
      prints.clear(); theirPrints.clear();
      const own = ownOf(m.game);
      send({ t: "hello", v: V, side, game: m.game.id, version: own?.version ?? m.game.version, rules: own?.hash ?? null, held: held(m.game.id), options: m.options, seed: m.seed, moves: places(m), salts: m.salts, told });
    },
    detach() {
      send = null; synced = false;
      if (pending) { const p = pending; pending = null; p.reject(new Refusal("down", "the live connection dropped")); }
      parted(); // parting: the other side's record did not come; this side's is kept alone
    },
    up: () => !!send && synced && !parting,
    /** Whether the games parted and this side waits for the other's record (the page gives up after a few seconds: detach()). */
    get parting() { return !!parting && !parting.done; },
    get parted() { return !!parting?.done; },
    /** Whether the table should wait for the other side to play this seat. */
    waits: (seat) => !!send && seat !== null && !owns(seat, m),
    /** The salt for move n. Ours: sent, and answered with their secret. Theirs: already final. */
    salt(mv, n) {
      const d = done.get(n);
      if (d && d.key === canon(mv)) return Promise.resolve(d.salt);
      if (parting) return Promise.reject(new Refusal("split", "the two games no longer match"));
      if (!s.up() || at() !== n || !owns(m.turn, m)) return Promise.reject(new Refusal("step", "the live table is not at that move"));
      const i = m.legal().findIndex((x) => canon(x) === canon(mv));
      if (i < 0) return Promise.reject(new Refusal("illegal", "that move is not allowed now"));
      return new Promise((resolve, reject) => {
        pending = { n, mv, resolve, reject };
        theirCommit(n).then(() => {
          if (pending?.n !== n || !send) return;
          if (!mine.has(n)) commit(n);
          sent = { n };
          send({ t: "move", n, i, r: mine.get(n).r });
        });
      });
    },
    receive(x) {
      if (!x || typeof x !== "object" || !send) return;
      if (x.t === "split" && isN(x.n) && (x.f === null || (typeof x.f === "string" && x.f.length <= 128)) && typeof x.save === "string" && x.save.length <= BIG) {
        if (!split) return; // an old copy's way: their stop closes the channel
        part(x.n, x.f);
        parting.theirs = { f: x.f, save: x.save };
        parted();
        return;
      }
      if (parting) return;
      if (x.t === "hello") { hello(x); return; }
      if (!synced) return;
      if (x.t === "deal" && HASH.test(x.c)) {
        if (deal?.theirs && deal.theirs !== x.c) trouble("The other browser started the deal again.", false);
        if (!deal) dealing();
        deal.theirs = x.c;
        send({ t: "open", r: deal.r });
      } else if (x.t === "open" && SECRET.test(x.r) && deal?.theirs) {
        if (commitOf(x.r) !== deal.theirs) return stop("The other browser changed a secret it had promised, so live play stopped.");
        dealt2(x.r);
      } else if (x.t === "commit" && isN(x.n) && HASH.test(x.c) && typeof x.f === "string") {
        const had = theirs.get(x.n);
        // a fresh secret for a roll already promised: a reload, or a try at a second roll. Said, so both know
        if (had && had.c !== x.c) trouble("The other browser drew a new secret for a roll it had already promised. That happens after a reload; done on purpose it would be a second try.", false);
        theirs.set(x.n, { c: x.c, f: x.f });
        // a commitment carries the fingerprint too (an older copy's only one): compared here, where it is
        if (x.n <= at() && x.n >= at() - KEEP && !theirPrints.has(x.n)) { theirPrints.set(x.n, x.f); check(x.n); }
        if (parting) return undefined;
        asked.get(x.n)?.(theirs.get(x.n)); asked.delete(x.n);
      } else if (x.t === "print" && isN(x.n) && typeof x.f === "string" && x.f.length <= 128) {
        if (x.n > at() + 8 || x.n < at() - KEEP) return undefined; // far off: nothing here to compare it with
        theirPrints.set(x.n, x.f);
        for (const k of theirPrints.keys()) if (k < at() - KEEP) theirPrints.delete(k);
        check(x.n);
      } else if (x.t === "move" && isN(x.n) && Number.isInteger(x.i) && SECRET.test(x.r)) {
        const n = x.n, c = theirs.get(n), me = mine.get(n);
        if (n !== at() || !c || !me || m.turn === null || owns(m.turn, m)) return stop("A move came out of turn, so live play stopped. It goes on by links.");
        if (commitOf(x.r) !== c.c) return stop("The other browser changed a secret it had promised, so live play stopped.");
        if (!inStep(n, c)) return undefined;
        const mv = m.legal()[x.i];
        if (!mv) return stop("The other browser sent a move the rules do not allow, so live play stopped.");
        send({ t: "reveal", n, r: me.r });
        told = { n, r: me.r };
        const salt = saltOf(n, ...both(me.r, x.r));
        m.play(mv, salt);
        final(n, mv, salt);
        moved(mv);
      } else if (x.t === "reveal" && isN(x.n) && SECRET.test(x.r) && pending?.n === x.n) {
        const n = x.n, c = theirs.get(n), p = pending;
        if (commitOf(x.r) !== c.c) return stop("The other browser changed a secret it had promised, so live play stopped.");
        if (!inStep(n, c)) return undefined;
        const salt = saltOf(n, ...both(mine.get(n).r, x.r));
        pending = null; sent = null;
        m.play(p.mv, salt);
        final(n, p.mv, salt);
        done.delete(n); // ours: the table plays it from here
        p.resolve(salt);
      }
      return undefined;
    },
    get match() { return m; },
  };
  return s;
}
