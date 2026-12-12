// SPDX-License-Identifier: AGPL-3.0-or-later
// The bots for Masonry Melody. Each lays every tile it may in every place and way and scores the outcome: points
// now, what its stewards stand to gain from the features they lead, and what the best rival gains against it. The easy
// bot (and the lesson's gentle one) adds a little chance and looks only at itself. The hard bot also counts the tiles
// left that fit each gap a feature still needs, so it knows which features can be finished, leaves no steward in a
// feature that cannot, and spoils rivals' features when it can. Whole numbers, so every device plays the same move.
// explain() says in one sentence why a move was played. Reeves and carts: a granary counts its end score among the
// hopes, and a reeve or a cart sent out costs a little, like a steward. The crown and the bandit count what they would
// score now among their holders' hopes. The walled city's choices are rules of thumb (city()): a steward goes in
// whenever it may, the provost goes where rivals have most, and stewards come out only to lead what they join.
import { FOUNT, KINDS, edgeOf } from "./tiles.js";
import { GRANARY, NONE, QUARTERS, RANSOM, fits, inQuarter, regions, tile, tileAt, worth } from "./rules.js";
import { leftOf, openCells, touching } from "./hints.js";

const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];

export const TIERS = ["random", "easy", "normal", "hard"];

/** What each seat's stewards stand to gain from the features they lead, at one a tile, in tenths. */
function hopes(p) {
  const R = regions(p), out = Array(p.seats).fill(0), late = p.bag.length < 3 * p.seats;
  for (const [root, counts] of R.men) {
    const i = R.info.get(root), top = Math.max(...counts);
    if (!top) continue;
    const w = i.kind === "meadow" ? worth(R, i) * 10 : (late ? worth(R, i, p.rule.rest) : worth(R, i, "done")) * (i.open <= 1 ? 8 : i.open <= 3 ? 6 : 4);
    counts.forEach((n, s) => { if (n === top) out[s] += w; });
  }
  return granaryHopes(p, R, out);
}
/** Each granary's end score, in tenths, added to its seat's hopes. */
function granaryHopes(p, R, out) {
  for (const [t, f, s] of p.barns || []) out[s] += GRANARY * 10 * R.info.get(R.find(t * 16 + f)).towns.filter((tw) => R.info.get(tw).open === 0).length;
  // the crown and the bandit: what each would score now for its holder
  if (p.crown) p.crown.forEach((c, w) => { if (c) out[c[0]] += 10 * [...R.info.values()].filter((i) => i.kind === (w ? "lane" : "town") && i.open === 0).length; });
  return out;
}

/**
 * The hard bot's hopes: a feature's chance to be finished is read from the gaps it needs and how many tiles left fit
 * each (in hundredths), so a feature no tile can finish is worth only its end score, and one with easy gaps nearly its
 * full worth. Meadows grow with the towns beside them while tiles are left. In tenths, like hopes(). memo: how many
 * tiles left fit a gap, by the tiles left and the four edges round the gap, shared over one move's thinking.
 */
function hopesHard(p, memo = new Map()) {
  const R = regions(p), out = Array(p.seats).fill(0), left = leftOf(p), total = left.reduce((a, b) => a + b, 0), lk = left.join();
  /** How many tiles left fit an empty cell, or -1 when it touches nothing yet (a corner round a well). */
  const fitting = (x, y) => {
    if (!touching(p.laid, x, y)) return -1;
    const sig = `${lk}|${DX.map((dx, e) => { const o = tileAt(p, x + dx, y + DY[e]); return o < 0 ? 9 : edgeOf(p.laid[o][2], p.laid[o][3], (e + 2) % 4); }).join("")}`;
    let n = memo.get(sig);
    if (n === undefined) { n = 0; left.forEach((c, k) => { if (c > 0 && [0, 1, 2, 3].some((r) => fits(p.laid, x, y, k, r))) n += c; }); memo.set(sig, n); }
    return n;
  };
  for (const [root, counts] of R.men) {
    const i = R.info.get(root), top = Math.max(...counts);
    if (!top) continue;
    let w;
    if (i.kind === "meadow") w = worth(R, i) * 10 + Math.min(30, (i.towns.length - i.towns.filter((t) => R.info.get(t).open === 0).length) * Math.min(10, total));
    else {
      const rest = worth(R, i, p.rule.rest) * 10, done = worth(R, i, "done") * 10, cells = openCells(p.laid, R, root);
      // the same test as the trap warning (hints.js stuck): too many gaps, or a gap beside the countryside no tile left fits
      let chance = cells.length > total ? 0 : 100;
      for (const [x, y] of cells) {
        if (!chance) break;
        const n = fitting(x, y);
        chance = n < 0 ? Math.floor((chance * 85) / 100) : n === 0 ? 0 : Math.floor((chance * Math.min(100, Math.floor((300 * n) / Math.max(1, total)) + 25)) / 100);
      }
      // the fewer turns left, the less time to fill the gaps
      chance = Math.floor((chance * Math.min(100, 40 + 15 * Math.ceil(total / p.seats))) / 100);
      w = rest + Math.floor(((done - rest) * chance) / 100);
    }
    counts.forEach((n, s) => { if (n === top) out[s] += w; });
  }
  return granaryHopes(p, R, out);
}

/** How much a seat likes a move's outcome: its own gain against the best rival's, in tenths of a point. */
function value(p, now, then, after, s, tier) {
  const gain = (o) => (after.score[o] - p.score[o]) * 10 + ((then[o] - now[o]) * (tier === "hard" ? 8 : 5)) / 10;
  let rival = 0;
  for (let o = 0; o < p.seats; o++) if (o !== s) rival = Math.max(rival, gain(o));
  return Math.round(gain(s) * 10 - (tier === "easy" ? 0 : rival * (tier === "hard" ? 7 : 6)));
}

/** Towers: what pieces held and tower pieces spent are worth to seat s, in the units of value(). A prisoner may be
 *  ransomed for 3 and keeps a rival a piece short; a piece of its own held costs it as much; a tower piece is spent for good. */
function held(p, after, s) {
  if (!p.tall) return 0;
  const mine = (q) => q.jail[s].length, lost = (q) => q.jail.reduce((a, j, o) => a + (o === s ? 0 : j.filter(([x]) => x === s).length), 0);
  return (mine(after) - mine(p)) * 150 - (lost(after) - lost(p)) * 250 - (p.stones[s] - after.stones[s]) * 40 - (after.tops.length > p.tops.length && after.tops.at(-1)[1] === s ? 250 : 0);
}

/** The walled city's choices. Join a finished feature with just enough stewards to lead it (or share the lead) when
 *  it pays 3 or more; go in with a steward to the citadel (or the forge, when the provost is in the citadel), sending the provost to
 *  the quarter where rivals have most; at the end, send a steward out where it gains the most, or stop. */
function city(p, all) {
  const s = p.seat, w = p.ward, R = regions(p);
  const lead = (t, f, n) => { const root = R.find(t * 16 + f), c = [...(R.men.get(root) || Array(p.seats).fill(0))], before = c[s], top = (x) => Math.max(...x.filter((_, o) => o !== s)); c[s] = before + n; return [c[s] >= top(c) && c[s] > 0, before >= top(c) && before > 0, R.info.get(root)]; };
  if (w.step === "join") {
    const [[, t, f]] = w.list;
    for (const m of all) { const [leads, already, i] = lead(t, f, m.join); if (already) return all[0]; if (leads) return worth(R, i, "done") >= 3 ? m : all[0]; }
    return all[0];
  }
  if (w.step === "enter") {
    if (all.length === 1) return all[0];
    const go = p.city.at === 0 ? 1 : 0, rivals = [0, 1, 2, 3].map((q) => (q === go ? -1 : p.city.men.filter(([o, x]) => o !== s && x === q).length));
    const to = rivals.indexOf(Math.max(...rivals)), count = rivals[to] > 0 ? to : p.city.at === go ? (go + 1) % 4 : p.city.at;
    return all.find((m) => m.enter === go && m.count === count) ?? all[0];
  }
  let best = all[0], top = 0;
  for (const m of all) {
    if (!m.land) continue;
    const [q, t, f] = m.land, [leads, already, i] = lead(t, f, 1);
    const v = leads && !already ? worth(R, i, i.kind === "meadow" ? "done" : p.rule.rest) : 0;
    if (v > top) { top = v; best = m; }
  }
  return best;
}

/** What a tile is worth at a fair, as a rule of thumb: its town edges, a banner, two for a chapel, one to lay at all. */
const fairWorth = (k) => 1 + KINDS[k].feats.reduce((a, F) => a + (F.kind === "town" ? F.edges.length + (F.market ? 1 : 0) : F.kind === "well" ? 2 : 0), 0);
/** The fair: choose the best tile and bid half its worth; raise by one while under half the worth; buy at up to half. */
function bazaar(p, all) {
  const a = p.sale, half = (k) => Math.floor(fairWorth(k) / 2);
  if (a.step === "pick") { const buy = a.tiles.reduce((b, k, i) => (k >= 0 && (b < 0 || fairWorth(k) > fairWorth(a.tiles[b])) ? i : b), -1); return all.find((m) => m.buy === buy && m.bid === Math.min(half(a.tiles[buy]), 20)) ?? all[0]; }
  const h = half(a.tiles[a.offer]);
  if (a.step === "raise") return a.bid + 1 <= h ? all.find((m) => m.raise === a.bid + 1) ?? all[0] : all[0];
  return a.bid <= h ? all[0] : all[1];
}
/** Out of a town under siege: the piece in the town furthest from finished, once it has two open edges or the bag runs low. */
function fleeing(p, all) {
  const R = regions(p), open = (n) => { const [t, f] = p.men[n]; return R.info.get(R.find(t * 16 + f)).open; };
  const best = p.flee.list.reduce((a, n) => (a < 0 || open(n) > open(a) ? n : a), -1);
  return open(best) >= 2 || p.bag.length < p.seats * 2 ? all.find((m) => m.flee === best) : all[0];
}
/** The shade: onto the free feature nearest finished (a chapel counts its empty cells), a field only near the end; else home. */
function shading(p, all) {
  const R = regions(p), left = (m) => { const [t, f] = m.shade, i = R.info.get(R.find(t * 16 + f));
    return i.kind === "meadow" ? (p.bag.length < p.seats * 4 ? 3 : -1) : i.kind === "town" || i.kind === "lane" || i.kind === "well" ? 10 - i.open : -1; };
  const best = all.filter((m) => m.shade).reduce((a, m) => (!a || left(m) > left(a) ? m : a), null);
  return best && left(best) > 0 ? best : all[0];
}
export function* thinking(p, dice, tier = "normal") {
  if (tier === "gentle") tier = "easy";
  const s = p.seat, hard = tier === "hard";
  let all = tile.moves(p);
  if (tier === "random") return dice.pick(all);
  if (p.ward) return city(p, all);
  if (p.hold) return all[p.bag.length >= p.seats * 3 ? 0 : 1]; // a manor while there is time for things to finish round it
  if (p.sale && p.sale.step !== "lay") return bazaar(p, all);
  if (p.wisp) return shading(p, all);
  if (p.drove) return herding(p, all);
  if (p.flee) return fleeing(p, all);
  // the sprite: weigh it only by the seat's steward in the biggest unfinished feature (a field counts its tiles too)
  if (all.some((m) => m.sprite)) {
    const R0 = regions(p), size = ([t, f]) => { const i = R0.info.get(R0.find(t * 16 + f)); return i.tiles * 4 + i.markets * 4 + (i.open > 0 || i.kind === "meadow" ? 1 : 0); };
    const best = all.filter((m) => m.sprite).reduce((a, m) => (!a || size(m.sprite) > size(a) ? m.sprite : a), null);
    all = all.filter((m) => !m.sprite || (m.sprite[0] === best[0] && m.sprite[1] === best[1]));
  }
  // through a stone ring: one tile of each far feature is enough to weigh (which tile only matters to the wyrm)
  if (all.some((m) => m.far >= 0)) {
    const R0 = regions(p), seen = new Set();
    all = all.filter((m) => { if (!(m.far >= 0)) return true; const key = `${m.pick},${m.at},${m.rot},${m.elder},${m.keeper},${R0.find(m.far * 16 + m.put)}`; if (seen.has(key)) return false; seen.add(key); return true; });
  }
  // towers: buy a piece back only when short of stewards; weigh tower pieces and tops only at the best bare placement
  // (or on the new tile's own footing), after the rest
  let later = [];
  if (p.tall && !p.grab) {
    const pay = all.filter((m) => m.ransom !== undefined);
    if (pay.length && p.home[s] <= 1) return pay.find((m) => m.piece === 1) ?? pay[0];
    all = all.filter((m) => m.ransom === undefined);
    later = all.filter((m) => m.tower >= 0 || m.top >= 0);
    all = all.filter((m) => !(m.tower >= 0 || m.top >= 0));
  }
  const memo = new Map(), hope = hard ? (q) => hopesHard(q, memo) : hopes, now = hope(p);
  /** The worth of where a move leads; a tower raised in reach of someone is worth its best capture. */
  const judge = (after) => {
    if (after.drove && after.seat === s) return judge(tile.apply(after, { herd: "home" }).position); // judged as brought home: the bag is not peeked at
    if ((after.grab || after.raft) && after.seat === s) return Math.max(...tile.moves(after).map((c) => judge(tile.apply(after, c).position)));
    return value(p, now, hope(after), after, s, tier) + held(p, after, s);
  };
  let best = null, top = -Infinity, n = 0, bare = null, low = -Infinity;
  const place = (m) => `${m.pick},${m.at},${m.rot}`;
  for (let pass = 0; pass < 2; pass++) for (const m of pass ? later.filter((x) => bare && (place(x) === place(bare) || x.tower === p.laid.length)) : all) {
    const after = tile.apply(p, m).position;
    let v = judge(after);
    if (!pass && m.put === NONE && !m.sprite && !m.oust && !m.back && !(m.barn >= 0) && m.pick !== NONE && v > low) { low = v; bare = m; }
    // a steward is a piece that may not come back: worth sending only for a feature that pays for it
    if (m.sprite && p.men.every(([t, f, o]) => o !== s || !p.sprite || t !== p.sprite[0] || f !== p.sprite[1])) v += 200; // the sprite by a steward of its own
    if (m.shepherd >= 0) v += 150; // the herder out: sheep to come
    if (m.tumbler >= 0) v += 10 * (p.stacks[m.tumbler]?.length || 0) - 40; // a tumbler: 5 at the latest, more on a stack near full
    if (m.show) v -= 20; // the showman: one of a kind
    if (m.barn >= 0) v -= 80; // a granary is spent for good
    if (m.pick === NONE && p.row.length) v -= 40; // the square is worth keeping for a hole that needs it
    if (m.put !== undefined && m.put !== NONE) {
      const F = KINDS[m.far >= 0 ? p.laid[m.far][2] : after.laid[p.laid.length][2]].feats[m.put], back = after.home[s] > p.home[s] - 1;
      if (m.mayor || m.cart) { if (!(m.mayor ? after.mayor : after.cart)[s]) v -= 50; } // the reeve or the cart: one of a kind, but not the last steward
      else if (!back) v -= (F.kind === "meadow" ? 120 : 60) + (p.home[s] <= 2 ? 150 : 0) + (F.kind === "meadow" && p.bag.length > p.total / (hard ? 3 : 2) ? 100 : 0);
    }
    if (tier === "easy") v += dice.below(60);
    if (v > top) { top = v; best = m; }
    if (++n % 24 === 0) yield;
  }
  return best;
}
/** Knolls and flocks: bring the flock home once the wolf's chance of taking it outweighs what one more sheep would add. */
function herding(p, all) {
  const sum = p.herd[p.seat][2].reduce((a, b) => a + b, 0), left = p.fold.length, wolves = p.fold.filter((n) => !n).length, sheep = p.fold.reduce((a, b) => a + b, 0) / Math.max(1, left - wolves), w = wolves / left;
  const pick = w * sum > (1 - w) * sheep ? "home" : "grow";
  return all.find((m) => m.herd === pick);
}
export function choose(p, dice, tier) {
  const t = thinking(p, dice, tier);
  for (;;) { const s = t.next(); if (s.done) return s.value; }
}

/** Each feature kind in the words a player reads (ruling 194). */
const WORD = { lane: "road", town: "town", meadow: "field", well: "chapel", orchard: "orchard", river: "river" };
const A = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/**
 * Why a move was played, in one plain sentence about its outcome: what it scored, the feature its steward joined, a
 * feature it shared or took by joining, or that it only found the tile a place. names: the seats' names; you: said to
 * the player whose move it is ("This finishes your road") rather than about a bot ("It finishes its road").
 */
export function explain(p, m, names, you = false) {
  const text = reason(p, m, names);
  return you ? text.replace(/^It /, "This ").replace(/\bits\b/g, "your") : text;
}
const PIECE = ["steward", "elder", "keeper"];
function reason(p, m, names) {
  if (m.ransom !== undefined) return `It pays ${names[m.ransom]} ${A(RANSOM, "point")} to have its ${PIECE[m.piece]} back.`;
  if (m.flee !== undefined) return m.flee >= 0 ? "It takes a piece out of a town under siege: finished it would score little, and unfinished nothing." : "It leaves its pieces where they are.";
  if (m.manor !== undefined) return m.manor ? "It makes the small town a manor: nothing now, but later it scores the best feature finished beside it." : "It scores the small town rather than make it a manor.";
  if (m.buy !== undefined) return `It chooses a tile at the fair and bids ${A(m.bid, "point")}.`;
  if (m.raise !== undefined) return m.raise ? `It raises the bid to ${A(m.raise, "point")}.` : "It lets the bid stand.";
  if (m.keep !== undefined) { const a = p.sale; return m.keep ? `It buys the tile, paying ${names[a.high]} ${A(a.bid, "point")}.` : `It sells the tile to ${names[a.high]} for ${A(a.bid, "point")}.`; }
  const s = p.seat, { position: q, events } = tile.apply(p, m), mine = events.filter((e) => e.kind === "score" && e.seats.includes(s) && e.when === "now");
  const others = events.filter((e) => e.kind === "score" && e.when === "now" && !e.seats.includes(s));
  const t = q.laid.length - 1, R = regions(q), before = regions(p);
  if (m.step !== undefined) {
    const ev = events.find((e) => e.kind === "step"), lost = ev.eaten.filter(([o]) => o !== s).length, own = ev.eaten.length - lost;
    return lost ? `It sends ${A(lost, "piece")} of the others home${own ? `, and ${own} of its own` : ""}.` : own ? `Every way costs it something; this way only ${A(own, "piece")}.` : "It eats nothing, and keeps the wyrm off its own pieces.";
  }
  if (m.roll !== undefined) return m.roll ? `Its cart rolls on to a ${WORD[events[0].what]} with no one in it.` : "Its cart comes home: nothing joined to it is worth the ride.";
  if (m.herd !== undefined) return m.herd === "home" ? "It brings the flock home: the next draw could be the wolf." : "It grows the flock, chancing the wolf.";
  if (m.shepherd >= 0) return "It sends its herder to a field, to raise a flock.";
  if (m.tumbler >= 0) return "It sends a tumbler to a green, to stand in a stack of three.";
  if (m.cheer >= 0) return "It brings a full stack of tumblers down: 5 each to their players.";
  if (m.show) return "It sends its showman out, who scores more beside the fair.";
  if (m.skip) return "It keeps its fountain square: no hole left is worth it.";
  if (m.barn >= 0) return `It builds a granary: ${A(GRANARY, "point")} for each finished town of the field at the end${mine.length ? ", and the field's stewards score now" : ""}.`;
  if (m.capture !== undefined) {
    const ev = events.find((e) => e.kind === "capture");
    if (!ev) return "The tower takes no one: everyone in reach is better left where they are.";
    return ev.of === s ? `The tower takes back its own ${PIECE[ev.piece]}, to use again.` : `The tower takes ${names[ev.of]}'s ${PIECE[ev.piece]}${ev.top ? " off the top of a tower" : ""}, to hold until it is bought back or swapped.`;
  }
  if (m.tower >= 0) return `It raises a tower to ${events.find((e) => e.kind === "tower").h}${q.grab ? ", in reach of a piece to take" : ""}.`;
  if (m.top >= 0) return "It finishes a tower with a steward on top, so no one can raise it again.";
  if (m.oust) return `The lady sends ${names[p.men.find(([t, f]) => t === m.oust[0] && f === m.oust[1])[2]]}'s steward home.`;
  if (m.sprite && !mine.length) return "It moves the sprite to its own steward: 1 a turn, 3 more when that feature scores, and safe from the wyrm.";
  if (mine.length) {
    const best = mine.reduce((a, e) => (e.points > a.points ? e : a)), shared = best.seats.length > 1 ? `, shared with ${best.seats.filter((x) => x !== s).map((x) => names[x]).join(" and ")}` : "";
    return `It finishes a ${WORD[best.what]} for ${A(best.points, "point")}${shared}, and its steward comes home.`;
  }
  // a feature this tile joined with stewards of more than one seat in it, the mover's among them
  for (const [root, counts] of R.men) {
    if (!counts[s] || counts.every((c, o) => o === s || !c)) continue;
    const parts = new Set(q.men.filter(([tt, f]) => tt < t && R.find(tt * 16 + f) === root).map(([tt, f]) => before.find(tt * 16 + f)));
    if (parts.size < 2 && !(m.put >= 0 && R.find(t * 16 + m.put) === root)) continue;
    const top = Math.max(...counts), i = R.info.get(root), rivals = counts.flatMap((c, o) => (o !== s && c ? [names[o]] : [])).join(" and ");
    return counts[s] === top && counts.filter((c) => c === top).length === 1 ? `It joins its ${WORD[i.kind]} to ${rivals}'s and takes the lead in it.` : `It joins its ${WORD[i.kind]} to ${rivals}'s to share it.`;
  }
  if (m.mayor || m.cart) {
    const i = R.info.get(R.find((m.far >= 0 ? m.far : t) * 16 + m.put));
    return m.mayor ? `It sends its reeve to a town with ${A(i.markets, "banner")}: it counts as many stewards.` : `It sends its cart to a ${WORD[i.kind]}; when that scores, the cart may roll on to the next.`;
  }
  if (m.pick === NONE) return "It lays its fountain square in a hole closed on every side.";
  if (m.mason) return `It sends its mason to the ${WORD[KINDS[q.laid[t][2]].feats[m.put].kind]} it holds: each tile that grows it brings a second tile.`;
  if (m.hog) return "It sends its hog to the field it holds: 1 more for each finished town, if it scores the field.";
  if (m.put >= 0) {
    const i = R.info.get(R.find(t * 16 + m.put));
    if (i.kind === "meadow") return `It sends a steward to a field worth ${A(worth(R, i), "point")} now, to hold it to the end.`;
    if (i.kind === "well") return `It sends a steward to a chapel with ${i.tiles} of 9 tiles round it.`;
    return `It claims a ${WORD[i.kind]} of ${A(i.tiles, "tile")} with ${A(i.open, "open edge")}, worth ${A(worth(R, i, "done"), "point")} when finished.`;
  }
  if (others.length) return `It finishes ${others.map((e) => `${e.seats.map((x) => names[x]).join(" and ")}'s ${WORD[e.what]}`).join(" and ")}, because nothing better fitted.`;
  // grew one of its own features?
  for (const [root, counts] of R.men) if (counts[s] && R.info.get(root).cells.includes(t)) return `It grows its ${WORD[R.info.get(root).kind]} to ${A(R.info.get(root).tiles, "tile")}.`;
  return "It keeps its stewards for a better tile and lays this one where it spoils least.";
}
