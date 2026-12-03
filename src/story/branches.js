// SPDX-License-Identifier: AGPL-3.0-or-later
// Restore points and branches (plan phase 4, deeper Capo). Rules only: no page, no AI.
// The game keeps a restore point at the start of every turn: the last 20 turns, older ones thinned to every 5th.
// Going back to a point starts a new branch and keeps the line left behind as a branch to return to. At most 8
// branches; when a ninth would be made, the oldest unpinned one is dropped, and the player is told first.
// Everything lives in the game itself, as g.tree, so one save (a file, the browser, the app) holds it all.
// Size, measured on the real map: a whole game is about 50 kB after 120 turns played by the rules, its log
// alone half of that, and a told turn is several times bigger. Forty whole copies a branch, eight branches,
// would not fit a save (2 MB in the app, 5 MB a site in a browser). So a point is stored as what changed
// since the point before it; the first point of a chain is whole. Branches made by going back share the
// points they have in common, so a branch costs only what it played after the turn it left from.
//   tree = { on: branch id, next: next branch id, seq: last point id, list: [branch], pool: { id: point } }
//   branch = { id, name, pinned, at (when last left or made), pts: [point ids, oldest first],
//              and, for a branch set aside: tip (the game as it was left, as a change from its last point), turn, date, head }
//   point = { turn, date, up: the point before it or null, k: the whole game | p: a change from `up` }

export const MOST = 8, RECENT = 20, EVERY = 5;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const clip = (s, n) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 3)}...` : t; };
const stamp = () => new Date().toISOString();
const SKIP = new Set(["__proto__", "constructor", "prototype"]);

// ---- what changed: a small JSON patch, made and applied here ----
/**
 * The change that turns `a` into `b`, or undefined when they are the same. Objects change key by key, arrays by
 * runs kept from the old one (a log that grows and drops its oldest turn costs only its new turn); anything
 * else is given whole: {n: value}.
 */
export function diff(a, b) {
  if (a === b || JSON.stringify(a) === JSON.stringify(b)) return undefined;
  if (isObj(a) && isObj(b)) {
    const o = {}, x = [];
    for (const k of Object.keys(b)) { if (!Object.hasOwn(a, k)) o[k] = { n: b[k] }; else { const d = diff(a[k], b[k]); if (d) o[k] = d; } }
    for (const k of Object.keys(a)) if (!Object.hasOwn(b, k)) x.push(k);
    return x.length ? { o, x } : { o };
  }
  if (Array.isArray(a) && Array.isArray(b)) return { r: runs(a, b) };
  return { n: b };
}
function runs(a, b) {
  const sa = a.map((v) => JSON.stringify(v)), sb = b.map((v) => JSON.stringify(v)), at = new Map(), out = [];
  sa.forEach((s, i) => { if (!at.has(s)) at.set(s, []); at.get(s).push(i); });
  let i = 0, next = 0;
  while (i < b.length) {
    let best = -1, len = 0;
    for (const j of at.get(sb[i]) || []) {
      let l = 0;
      while (i + l < b.length && j + l < a.length && sa[j + l] === sb[i + l]) l++;
      if (l > len || (l === len && j === next)) { best = j; len = l; }
    }
    if (len) { out.push([best, len]); i += len; next = best + len; continue; }
    const was = a[next], now = b[i];
    out.push(next < a.length && ((isObj(was) && isObj(now)) || (Array.isArray(was) && Array.isArray(now))) ? { i: next, p: diff(was, now) } : { n: now });
    next++; i++;
  }
  return out;
}
/** `a` with the change `p` made. Parts that did not change are shared with `a`; copy before changing the result. Throws on a malformed change. */
export function patch(a, p) {
  if (p === undefined) return a;
  if (!isObj(p)) throw new Error("not a change");
  if (Object.hasOwn(p, "n")) return p.n;
  if (isObj(p.o)) {
    if (!isObj(a)) throw new Error("not a change");
    const out = { ...a };
    for (const [k, d] of Object.entries(p.o)) if (!SKIP.has(k)) out[k] = patch(a[k], d);
    for (const k of Array.isArray(p.x) ? p.x : []) if (typeof k === "string") delete out[k];
    return out;
  }
  if (Array.isArray(p.r)) {
    if (!Array.isArray(a)) throw new Error("not a change");
    const out = [];
    for (const op of p.r) {
      if (Array.isArray(op)) { const [j, l] = op; if (!Number.isInteger(j) || !Number.isInteger(l) || j < 0 || l < 1 || j + l > a.length) throw new Error("not a change"); for (let k = j; k < j + l; k++) out.push(a[k]); }
      else if (isObj(op) && Object.hasOwn(op, "n")) out.push(op.n);
      else if (isObj(op) && Number.isInteger(op.i) && op.i >= 0 && op.i < a.length) out.push(patch(a[op.i], op.p));
      else throw new Error("not a change");
    }
    return out;
  }
  throw new Error("not a change");
}

// ---- the tree ----
/** The game without its tree, as a save holds it. */
export const bare = (g) => { const { tree, ...rest } = g; void tree; return JSON.parse(JSON.stringify(rest)); };
const fresh = (now = "") => ({ on: 1, next: 2, seq: 0, list: [{ id: 1, name: "Branch 1", pinned: false, at: now, pts: [] }], pool: {} });
/** The game's tree, made (one branch, no points) when the game has none: a game from before branches. */
export const treeOf = (g, now = stamp()) => (g.tree ||= fresh(now));
const current = (t) => t.list.find((b) => b.id === t.on);
/** The games a branch's points stand for, oldest first. The parts are shared: read them, or copy them. */
function states(t, b) {
  const out = [];
  let s;
  for (const id of b.pts) { const p = t.pool[id]; s = p.k ? p.k : patch(s, p.p); out.push(s); }
  return out;
}
/** Points no branch uses are let go. */
function sweep(t) {
  const used = new Set(t.list.flatMap((b) => b.pts));
  for (const id of Object.keys(t.pool)) if (!used.has(Number(id))) delete t.pool[id];
}
/**
 * Keep only the points of branch b that are in `keep`. A point after one let go is stored again as a change from
 * the point now before it (or whole, when it is now first); a point another branch shares is copied, never changed.
 */
function keepOnly(t, b, keep) {
  const st = states(t, b), pts = [], at = [];
  let gone = 0;
  b.pts.forEach((id, i) => {
    if (!keep.has(id)) { gone++; return; }
    const p = t.pool[id], prev = pts.length ? pts[pts.length - 1] : null;
    if (p.up === prev) { pts.push(id); at.push(i); return; }
    const made = { turn: p.turn, date: p.date, up: prev, ...(prev === null ? { k: st[i] } : { p: diff(st[at[at.length - 1]], st[i]) || { o: {} } }) };
    const shared = t.list.some((x) => x !== b && x.pts.includes(id)), nid = shared ? ++t.seq : id;
    t.pool[nid] = made; pts.push(nid); at.push(i);
  });
  b.pts = pts;
  return gone;
}
/** A point every other branch uses stays; this branch keeps its last 20 turns and every 5th turn before them. */
function thin(t, b, turn) {
  const keep = new Set(t.list.filter((x) => x !== b).flatMap((x) => x.pts));
  for (const id of b.pts) { const p = t.pool[id]; if (p.turn > turn - RECENT || (p.turn - 1) % EVERY === 0) keep.add(id); }
  return keepOnly(t, b, keep);
}

/** Keep a restore point for the turn now beginning. A turn played again replaces the points from it on. Changes g.tree. */
export function markTurn(g, now = stamp()) {
  const t = treeOf(g, now), b = current(t), s = bare(g);
  b.pts = b.pts.filter((id) => t.pool[id].turn < g.turn);
  const prev = b.pts.length ? b.pts[b.pts.length - 1] : null, base = prev === null ? null : states(t, b).at(-1);
  const id = ++t.seq;
  t.pool[id] = { turn: g.turn, date: g.date, up: prev, ...(prev === null ? { k: s } : { p: diff(base, s) || { o: {} } }) };
  b.pts.push(id);
  thin(t, b, g.turn);
  sweep(t);
  return g;
}

/** The last headline of a game: the newest turn's first paper, or how the turn was summed up. */
export const headOf = (g) => { const last = g.log?.[g.log.length - 1]; return clip(last?.news?.[0]?.headline || last?.summary || g.opening || "", 120); };
/** Set the branch in hand aside, holding the game `g` as it was left. */
function setAside(t, b, g, now) {
  const s = bare(g), st = states(t, b);
  b.tip = st.length ? { p: diff(st.at(-1), s) || { o: {} } } : { k: s };
  Object.assign(b, { turn: g.turn, date: g.date, head: headOf(g), at: now });
}
/** The branch a new one would push out: null when there is room, false when every other branch is pinned. */
function pushedOut(t) {
  if (t.list.length < MOST) return null;
  const free = t.list.filter((b) => b.id !== t.on && !b.pinned).sort((a, b) => String(a.at).localeCompare(String(b.at)) || a.id - b.id);
  return free[0] || false;
}
/** What going back would cost: {name} of the branch to be dropped, {why} when it cannot be done, or {} when nothing is lost. */
export function goBackCost(g) {
  const t = g.tree || fresh(), out = pushedOut(t);
  return out === false ? { why: "All the other branches are pinned. Unpin one first." } : out ? { name: out.name } : {};
}

/**
 * The restore points of the branch in hand, up to the turn the game is on, newest first: [{turn, date}]. The last
 * 20 turns, and every 5th before them; a point kept only because another branch shares it is not offered.
 */
export const pointsOf = (g) => {
  const t = g.tree || fresh();
  return current(t).pts.map((id) => t.pool[id]).filter((p) => p.turn <= g.turn && (p.turn > g.turn - RECENT || (p.turn - 1) % EVERY === 0)).map((p) => ({ turn: p.turn, date: p.date })).reverse();
};

/**
 * Go back to the start of turn `turn`: {game, dropped} or {why}. The game in hand is kept as a branch; the new
 * game is on a new branch from that point. `dropped` names a branch let go to keep eight. g is not changed.
 */
export function goBack(g, turn, now = stamp()) {
  const t = structuredClone(treeOf(g, now)), b = current(t), i = b.pts.findIndex((id) => t.pool[id].turn === turn && t.pool[id].turn <= g.turn);
  if (i < 0) return { why: "There is no restore point for that turn." };
  const out = pushedOut(t);
  if (out === false) return { why: "All the other branches are pinned. Unpin one first." };
  const s = states(t, b)[i];
  setAside(t, b, g, now);
  if (out) t.list = t.list.filter((x) => x !== out);
  const id = t.next++;
  t.list.push({ id, name: `Branch ${id}`, pinned: false, at: now, pts: b.pts.slice(0, i + 1) });
  t.on = id;
  sweep(t);
  return { game: { ...structuredClone(s), tree: t }, dropped: out ? out.name : "" };
}
/** Switch to another branch: {game} or {why}. The game in hand is kept as its branch. g is not changed. */
export function switchTo(g, id, now = stamp()) {
  const t = structuredClone(treeOf(g, now)), b = current(t), to = t.list.find((x) => x.id === id);
  if (!to || to === b) return { why: "That branch is not there." };
  let s;
  try { s = to.tip.k || patch(states(t, to).at(-1), to.tip.p); } catch { return { why: "That branch could not be read." }; }
  setAside(t, b, g, now);
  for (const k of ["tip", "turn", "date", "head"]) delete to[k];
  to.at = now; t.on = id;
  return { game: { ...structuredClone(s), tree: t } };
}
/** Name a branch. An empty name keeps the old one. Changes g.tree. */
export function rename(g, id, name) { const b = treeOf(g).list.find((x) => x.id === id), n = clip(name, 40); if (b && n) b.name = n; return g; }
/** Pin a branch, so it is never dropped to make room, or unpin it. Changes g.tree. */
export function pinBranch(g, id, on) { const b = treeOf(g).list.find((x) => x.id === id); if (b) b.pinned = !!on; return g; }
/** The branches, in the order they were made: [{id, name, pinned, on, turn, date, head}]. */
export function branchRows(g) {
  const t = g.tree || fresh();
  return t.list.map((b) => (b.id === t.on ? { id: b.id, name: b.name, pinned: b.pinned, on: true, turn: g.turn, date: g.date, head: headOf(g) } : { id: b.id, name: b.name, pinned: b.pinned, on: false, turn: b.turn, date: b.date, head: b.head }));
}

/**
 * Make the tree smaller when the browser runs short of room (src/story/keep.js). Step 1: each branch keeps its
 * last 5 points and every 10th turn before them; step 2: only its last. Returns how many points were let go.
 */
export function trimTree(g, step) {
  const t = g.tree;
  if (!t) return 0;
  const keep = new Set();
  for (const b of t.list) b.pts.forEach((id, i) => { const p = t.pool[id]; if (i === b.pts.length - 1 || (step < 2 && (i >= b.pts.length - 5 || (p.turn - 1) % 10 === 0))) keep.add(id); });
  const before = Object.keys(t.pool).length;
  for (const b of t.list) {
    // a set-aside branch's tip is a change from its last point, which is always kept
    keepOnly(t, b, keep);
  }
  sweep(t);
  return Math.max(0, before - Object.keys(t.pool).length);
}

/** A tree from a save, checked: its shape only. A game a point stands for is checked as a save is when it is used. */
export function keepTree(v) {
  if (!isObj(v) || !Array.isArray(v.list) || !isObj(v.pool)) return undefined;
  const pool = {};
  for (const [id, p] of Object.entries(v.pool)) {
    if (/^[1-9]\d{0,8}$/.test(id) && isObj(p) && Number.isInteger(p.turn) && p.turn >= 1 && DATE.test(p.date || "") && (p.up === null || Number.isInteger(p.up)) && (isObj(p.k) || isObj(p.p)))
      pool[id] = { turn: p.turn, date: p.date, up: p.up, ...(isObj(p.k) ? { k: p.k } : { p: p.p }) };
  }
  const chain = (pts) => Array.isArray(pts) && pts.every((id, i) => Number.isInteger(id) && pool[id] && (i ? pool[id].up === pts[i - 1] && pool[id].turn > pool[pts[i - 1]].turn : pool[id].up === null && !!pool[id].k));
  const seen = new Set(), list = [];
  for (const b of v.list) {
    if (!isObj(b) || !Number.isInteger(b.id) || b.id < 1 || seen.has(b.id)) continue;
    const pts = chain(b.pts) ? b.pts : [], on = b.id === v.on;
    const base = { id: b.id, name: clip(b.name, 40) || `Branch ${b.id}`, pinned: b.pinned === true, at: typeof b.at === "string" ? b.at.slice(0, 30) : "", pts };
    if (on) { list.push(base); seen.add(b.id); continue; }
    const tip = isObj(b.tip) && (isObj(b.tip.k) ? { k: b.tip.k } : isObj(b.tip.p) && pts.length ? { p: b.tip.p } : null);
    if (!tip || !Number.isInteger(b.turn) || b.turn < 1 || !DATE.test(b.date || "")) continue;
    list.push({ ...base, tip, turn: b.turn, date: b.date, head: clip(b.head, 120) });
    seen.add(b.id);
  }
  if (!seen.has(v.on)) return undefined;
  // more than eight from a hand-made file: the branch in hand and the newest others
  const kept = list.length > MOST ? [list.find((b) => b.id === v.on), ...list.filter((b) => b.id !== v.on).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, MOST - 1)] : list;
  const used = new Set(kept.flatMap((b) => b.pts));
  for (const id of Object.keys(pool)) if (!used.has(Number(id))) delete pool[id];
  const top = Math.max(0, ...Object.keys(pool).map(Number));
  return { on: v.on, next: Math.max(Number.isInteger(v.next) ? v.next : 0, ...kept.map((b) => b.id + 1)), seq: Math.max(Number.isInteger(v.seq) ? v.seq : 0, top), list: kept.sort((a, b) => a.id - b.id), pool };
}
