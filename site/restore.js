// SPDX-License-Identifier: AGPL-3.0-or-later
// Go back to a round, in a table game against bots (plan phase 2: restore points for table games).
// A match is a seed and a list of moves, so any earlier point is rebuilt exactly by playing the first n moves again:
// the rules' dice follow from the moves, and a bot's dice from the seed and the number of moves (site/table.js next),
// so a game gone back to goes on exactly as a fresh replay of those moves would.
// The line left behind is kept as a branch, as Capo keeps its own (src/story/branches.js): at most 8; the oldest
// unpinned one is dropped to make room, and the player is told first. Switch between them; name them; pin them.
//   tree = { on: branch id, next: next id, list: [branch] }
//   branch = { id, name, pinned, at (when made or last left), and, set aside: moves, salts, round, line }
// The branch in hand has no moves of its own: they are the match's. In a save, a branch set aside keeps only the moves
// after those it shares with the line in hand (keep: how many it shares, tail: the rest), so a branch costs only what
// it played after it parted. A Concerto of Conquest game to the end is about 36 kB; eight whole lines would be under 300 kB.
// Not offered in live or link play (the other player has a say), nor in a game on the clock.
import { canon, createMatch, openSave as openCore } from "../src/core/index.js";

export const MOST = 8;
const MAX_MOVES = 20000, SALT = /^[0-9a-f]{8}$/;
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const clip = (s, n) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 3)}...` : t; };
const stamp = () => new Date().toISOString();
const fresh = (now = stamp()) => ({ on: 1, next: 2, list: [{ id: 1, name: "Branch 1", pinned: false, at: now }] });
const current = (t) => t.list.find((b) => b.id === t.on);

/** Each match's tree. A match without one has a single branch: a new game, or a save from before branches. */
const trees = new WeakMap();
export const treeFor = (m) => { if (!trees.has(m)) trees.set(m, fresh()); return trees.get(m); };
const attach = (m, t) => { trees.set(m, t); return m; };

/** The match after its first n moves, built again from the seed: the same position and the same dice a fresh replay has. */
export function rebuild(game, { seed, options }, moves, salts = []) {
  const m = createMatch(game, { seed, options, salts: salts.slice(0, moves.length) });
  for (const mv of moves) m.play(mv);
  return m;
}

/**
 * Where a game may go back to: the start of each round, at the first turn of a person here, before the moment in hand;
 * in a game without rounds, each of a person's turns. [{ n: moves before it, round, p: the position }], oldest first.
 */
export function pointsOf(m, kinds) {
  const out = [], seen = new Set(), last = m.list.length;
  let mine = 0, was = null;
  for (let n = 0; n < last; n++) {
    const p = m.at(n), seat = m.game.turn(p);
    if (seat === null || kinds[seat] !== "you") { was = null; continue; }
    const key = p.round ?? (was === seat ? null : ++mine);
    was = seat;
    if (key === null || seen.has(key)) continue;
    seen.add(key);
    out.push({ n, round: key, p });
  }
  return out;
}

/** Whether going back is offered here, and if not, the one line that says why ("" when nothing is said: a replay, the title). */
export function offered({ demo, watching, link, live, realtime, lesson, kinds }) {
  if (demo || watching || lesson || !kinds.includes("you")) return { ok: false, why: "" };
  if (link || live) return { ok: false, why: "Go back is not offered in a game with another person. They have a say too." };
  if (realtime) return { ok: false, why: "Go back is not offered in a game on the clock." };
  return { ok: true, why: "" };
}

/** The branch a new one would push out: null when there is room, false when every other branch is pinned. */
function pushedOut(t) {
  if (t.list.length < MOST) return null;
  const free = t.list.filter((b) => b.id !== t.on && !b.pinned).sort((a, b) => String(a.at).localeCompare(String(b.at)) || a.id - b.id);
  return free[0] || false;
}
/** What going back would cost: {why} when it cannot be done, {name} of the branch it would drop, or {} when nothing is lost. */
export function costOf(m) {
  const out = pushedOut(treeFor(m));
  return out === false ? { why: "All the other branches are pinned. Unpin one first." } : out ? { name: out.name } : {};
}

/** Set the branch in hand aside, holding the match as it was left. sum(p): the line said for it. */
function setAside(b, m, sum, now) {
  const salts = m.salts;
  Object.assign(b, { moves: m.list, ...(salts.some(Boolean) ? { salts } : {}), round: m.position.round ?? 0, line: clip(sum(m.position), 120), at: now });
}

/**
 * Go back to n moves into the match: {match, dropped} or {why}. The match in hand is kept as a branch; the new match
 * is on a new branch. `dropped` names a branch let go to keep eight. The match given is not changed.
 */
export function goBack(m, n, sum = () => "", now = stamp()) {
  if (!Number.isInteger(n) || n < 0 || n >= m.list.length) return { why: "There is no such point in this game." };
  const t = structuredClone(treeFor(m)), b = current(t), out = pushedOut(t);
  if (out === false) return { why: "All the other branches are pinned. Unpin one first." };
  setAside(b, m, sum, now);
  if (out) t.list = t.list.filter((x) => x !== out);
  const id = t.next++;
  t.list.push({ id, name: `Branch ${id}`, pinned: false, at: now });
  t.on = id;
  return { match: attach(rebuild(m.game, m, m.list.slice(0, n), m.salts), t), dropped: out ? out.name : "" };
}

/** Switch to another branch: {match} or {why}. The match in hand is kept as its branch. The match given is not changed. */
export function switchTo(m, id, sum = () => "", now = stamp()) {
  const t = structuredClone(treeFor(m)), b = current(t), to = t.list.find((x) => x.id === id);
  if (!to || to === b) return { why: "That branch is not there." };
  let made;
  try { made = rebuild(m.game, m, to.moves, to.salts || []); } catch { return { why: "That branch could not be read." }; }
  setAside(b, m, sum, now);
  for (const k of ["moves", "salts", "round", "line"]) delete to[k];
  to.at = now; t.on = id;
  return { match: attach(made, t) };
}
/** The name of the branch in hand. */
export const branchName = (m) => current(treeFor(m)).name;
/** Name a branch. An empty name keeps the old one. */
export function rename(m, id, name) { const b = treeFor(m).list.find((x) => x.id === id), n = clip(name, 40); if (b && n) b.name = n; }
/** Pin a branch, so it is never dropped to make room, or unpin it. */
export function pin(m, id, on) { const b = treeFor(m).list.find((x) => x.id === id); if (b) b.pinned = !!on; }
/** The branches, in the order they were made: [{id, name, pinned, on, round, line}]. sum(p) says the line in hand. */
export function rows(m, sum = () => "") {
  const t = treeFor(m);
  return t.list.map((b) => (b.id === t.on ? { id: b.id, name: b.name, pinned: b.pinned, on: true, round: m.position.round ?? 0, line: clip(sum(m.position), 120), moves: m.list.length } : { id: b.id, name: b.name, pinned: b.pinned, on: false, round: b.round, line: b.line, moves: b.moves.length }));
}

// ---- in a save ----
/** The tree as a save holds it, or undefined when there is nothing to keep but the one branch as it began. */
export function packTree(m) {
  const t = treeFor(m), only = t.list.length === 1 && !t.list[0].pinned && t.list[0].name === `Branch ${t.list[0].id}`;
  if (only) return undefined;
  const mine = m.list.map((x) => canon(x));
  return {
    on: t.on, next: t.next,
    list: t.list.map((b) => {
      const head = { id: b.id, name: b.name, pinned: b.pinned, at: b.at };
      if (b.id === t.on) return head;
      let keep = 0;
      while (keep < b.moves.length && keep < mine.length && canon(b.moves[keep]) === mine[keep]) keep++;
      return { ...head, round: b.round, line: b.line, keep, tail: b.moves.slice(keep), ...(b.salts ? { salts: b.salts } : {}) };
    }),
  };
}
/** A tree from a save, checked: its shape only. A branch's moves are checked by the rules when it is switched to. Else a fresh tree. */
export function readTree(v, m) {
  if (!isObj(v) || !Array.isArray(v.list)) return fresh();
  const list = [], seen = new Set(), base = m.list;
  for (const b of v.list) {
    if (!isObj(b) || !Number.isInteger(b.id) || b.id < 1 || b.id > 1e6 || seen.has(b.id)) continue;
    const head = { id: b.id, name: clip(b.name, 40) || `Branch ${b.id}`, pinned: b.pinned === true, at: typeof b.at === "string" ? b.at.slice(0, 30) : "" };
    if (b.id === v.on) { list.push(head); seen.add(b.id); continue; }
    if (!Number.isInteger(b.keep) || b.keep < 0 || b.keep > base.length || !Array.isArray(b.tail) || b.keep + b.tail.length > MAX_MOVES || !b.tail.every(isObj)) continue;
    const moves = [...base.slice(0, b.keep), ...b.tail];
    if (b.salts !== undefined && (!Array.isArray(b.salts) || b.salts.length !== moves.length || !b.salts.every((s) => s === "" || SALT.test(s)))) continue;
    list.push({ ...head, moves, ...(b.salts ? { salts: [...b.salts] } : {}), round: Number.isInteger(b.round) && b.round >= 0 ? b.round : 0, line: clip(b.line, 120) });
    seen.add(b.id);
  }
  if (!seen.has(v.on)) return fresh();
  // more than eight from a hand-made file: the branch in hand and the newest others
  const kept = list.length > MOST ? [list.find((b) => b.id === v.on), ...list.filter((b) => b.id !== v.on).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, MOST - 1)] : list;
  return { on: v.on, next: Math.max(Number.isInteger(v.next) ? Math.min(v.next, 1e6 + 1) : 0, ...kept.map((b) => b.id + 1)), list: kept.sort((a, b) => a.id - b.id) };
}
/** Give a match the tree a save kept for it (an old save: one branch). */
export const adopt = (m, v) => attach(m, readTree(v, m));
/** A save of the match, with its branches when it has more than the one it began with. */
export function saveWith(m, needs) {
  const text = m.save(needs), tree = packTree(m);
  return tree ? JSON.stringify({ ...JSON.parse(text), branches: tree }) : text;
}
/**
 * Open a saved game as src/core openSave does, and give it the branches the file kept. A file without them is passed
 * through untouched, so every refusal reads as before.
 */
export function openSave(text, games) {
  let f = null;
  try { f = typeof text === "string" && text.length < 8000000 && text.includes('"branches"') ? JSON.parse(text) : null; } catch { f = null; }
  if (!isObj(f) || !Object.hasOwn(f, "branches")) return openCore(text, games);
  const { branches, ...rest } = f, got = openCore(JSON.stringify(rest), games);
  adopt(got.match, branches);
  return got;
}

// ---- the sheet ----
/**
 * The Go back sheet's body. x: { el, m, kinds, sum(p), back(point), to(id), named(id, name), pinned(id, on) }.
 * Real lists of real buttons; each says in full what it does.
 */
export function restoreView(x) {
  const { el, m } = x, pts = pointsOf(m, x.kinds).reverse(), all = rows(m, x.sum), box = el("div", undefined, "stack restore");
  const back = el("ul", undefined, "restore-list"), list = el("ul", undefined, "restore-list");
  back.setAttribute("aria-label", "Rounds");
  back.append(...pts.map((pt) => {
    const li = el("li"), b = el("button", undefined, "quiet"), said = x.sum(pt.p);
    b.type = "button"; b.id = `back-${pt.n}`;
    b.append(el("span", `Round ${pt.round}`), el("small", said));
    b.setAttribute("aria-label", `Go back to round ${pt.round}. ${said}`);
    b.onclick = () => x.back(pt);
    li.append(b);
    return li;
  }));
  list.setAttribute("aria-label", "Branches");
  list.append(...all.map((b) => {
    const li = el("li", undefined, "restore-branch"), name = el("input", undefined, "field"), row = el("div", undefined, "go");
    Object.assign(name, { type: "text", value: b.name, maxLength: 40, id: `branch-name-${b.id}` });
    name.setAttribute("aria-label", `Name of ${b.name}`);
    name.onchange = () => x.named(b.id, name.value);
    const p = el("button", "Pin", "quiet");
    p.type = "button"; p.id = `branch-pin-${b.id}`;
    p.setAttribute("aria-pressed", String(b.pinned)); p.setAttribute("aria-label", `Pin ${b.name}`);
    p.onclick = () => x.pinned(b.id, !b.pinned);
    if (b.on) row.append(el("b", "Playing now"));
    else { const go = el("button", "Switch", "quiet"); go.type = "button"; go.id = `branch-go-${b.id}`; go.setAttribute("aria-label", `Switch to ${b.name}`); go.onclick = () => x.to(b.id); row.append(go); }
    row.append(p);
    li.append(name, el("p", `Round ${b.round}, ${b.moves} move${b.moves === 1 ? "" : "s"}.${b.line ? ` ${b.line}` : ""}`, "about"), row);
    return li;
  }));
  box.append(
    el("p", pts.length ? "Go back to the start of a round. The game you leave stays as a branch you can return to." : "Nothing to go back to yet. Each round you start can be gone back to."),
    ...(pts.length ? [back] : []),
    el("h3", `Branches (${all.length} of ${MOST})`),
    el("p", `Each branch is a line of play, kept with this game and in its save. At most ${MOST}: the oldest unpinned one is dropped, with a warning first.`, "about"),
    list,
  );
  return box;
}
