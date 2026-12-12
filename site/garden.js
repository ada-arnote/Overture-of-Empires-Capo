// SPDX-License-Identifier: AGPL-3.0-or-later
// The garden game on the table (early): choose a plant from your pouch or one on the bed, then where it goes.
// Not on the front page or the list of games yet: reached only by its own address, play/garden.html.
// The board stands on the shared 3D layer where the device can draw it (site/garden3d.js), flat otherwise (site/gardenboard.js).
// A first game is taught by the coach (site/coach.js); Hint shows the hard bot's move for you and says why.
import { chance, seedState } from "../src/core/index.js";
import { KINDS, NONE, PLANTS, REACH, STONE, SWITCHES, boardOf, garden, hedgesOf, linksOf, meterOf, nameOf, pouchOf, scoreOf, shiftsFrom } from "../src/games/garden/rules.js";
import { choose, explain, thinking } from "../src/games/garden/bot.js";
import { BLOOMS, FOX, KNOT, MOON, NAMES as PIECES, RAFT, REACH as GREACH, ROCK, TOOLS, WHEEL, acrossOf, bloomsLeft, gridOf, harmoniesOf, pointName, quartersOf, trapped } from "../src/games/garden/grid.js";
import { hintBot } from "./oldrules.js";
import { $, NAMES, createTable, el, radio, toast } from "./table.js";
// skins hook: shown words in the current skin
import { skinned } from "./words.js";
import { plantMark } from "./gardenboard.js";
import { gardenTable } from "./garden3d.js";

let source = null, where = null; // source: "k2" a kind from the pouch, "c17" a plant on the bed; where: the aimed cell
let hints = { match: null, n: 0, at: -1, busy: false }; // hints taken in this game, counted and shown, never held against you
const legal = (T) => (T.ready() ? T.match.legal() : []);
const from = (m) => (m.do === "sow" || m.do === "plant" ? `k${m.kind}` : m.do === "shift" || m.do === "arrange" ? `c${m.from}` : m.do === "tool" ? `t${m.kind}` : m.do === "tools" ? `p${m.pick.join("")}` : m.do === "open" ? `o${m.kind}` : m.do); // Traditional's board: plant, arrange, a tool, the tools chosen, the opening // "stone" and "stake" are sources too: the pieces a free sow may be traded for
const over = (p, m) => (m.do === "shift" || m.do === "arrange") && p.owner[m.to] !== NONE; // a shift that ends on a rival plant
const options = (T) => legal(T).filter((m) => from(m) === source);
const verb = (p, m) => (m.do === "sow" ? `Sow ${PLANTS[m.kind]} at` : m.do === "stone" ? "Set the Stone at" : m.do === "stake" ? `Stake ${PLANTS[p.kind[m.to]]} at` : p.owner[m.to] !== NONE ? `${PLANTS[p.kind[m.from]]} captures` : `Shift ${PLANTS[p.kind[m.from]]} to`);
const next = (k, n) => PLANTS[(k + n + KINDS) % KINDS];
/** One kind's place on the wheel, in a sentence. */
const wheel = (k) => `${PLANTS[k]} is in harmony with ${next(k, 1)} and ${next(k, -1)}, captures ${next(k, 2)}, and is captured by ${next(k, -2)}.`;
/** A plant on the bed in words: whose, what, and where. */
const whatAt = (p, i) => (p.owner[i] === NONE ? (boardOf(p).pond[i] ? "Pond" : "Empty") : p.owner[i] === STONE ? "Stone" : `${NAMES[p.owner[i]]} ${PLANTS[p.kind[i]]}${p.stake.includes(i) ? " (staked)" : ""}`);

function tap(T, i) {
  if (!T.ready()) return;
  if (T.match.position.grid) return gridTap(T, i);
  const p = T.match.position, all = legal(T), go = source && options(T).find((m) => m.to === i);
  if (go) return T.play(go);
  if (p.owner[i] === p.seat && all.some((m) => from(m) === `c${i}`)) { source = source === `c${i}` ? null : `c${i}`; where = null; return T.refresh(); }
  if (p.owner[i] === p.seat) return toast(p.free ? "This is the free sow: choose a bloom from your pouch." : `That ${PLANTS[p.kind[i]]} has nowhere to shift.`);
  if (p.owner[i] === STONE) return toast("A Stone: nothing may be sown on it, or shift onto or across it, and no harmony runs across it.");
  if (p.owner[i] !== NONE) return toast(p.stake.includes(i) ? `${NAMES[p.owner[i]]}'s ${PLANTS[p.kind[i]]}, staked: it cannot be captured.` : `${NAMES[p.owner[i]]}'s ${PLANTS[p.kind[i]]}. ${next(p.kind[i], -2)} captures it.`);
  if (boardOf(p).pond[i]) return undefined;
  if (hedgesOf(p, 1 - p.seat)[i]) return toast(`That cell is under ${NAMES[1 - p.seat]}'s hedge: nothing of yours may be sown there or shift onto or across it.`);
  return toast(source?.[0] === "c" ? "A bloom shifts in a straight line through empty cells." : source === "stone" ? "Set the Stone on an empty cell that is not the pond." : p.rule.entry === "gates" ? "Sow on the corner cell of one of your gates." : p.rule.sowing === "rim" ? "Sow on an empty cell of the rim." : "Sow on an empty cell of your gates.");
}

/** The wheel as a small dial: the five kinds round it, the chosen one ringed, what it links with and what it overgrows marked, in the seat's colours. */
// takes the seat, not the page's table: the panel is drawn while createTable is still opening a kept game (#continue), before T is set
function dial(k, seat) {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "-60 -60 120 120"); svg.setAttribute("aria-hidden", "true"); svg.classList.add("dial");
  const at = (n) => { const a = (Math.PI / 180) * (72 * n - 90); return [40 * Math.cos(a), 40 * Math.sin(a)]; };
  for (let n = 0; n < KINDS; n++) {
    const [x, y] = at(n), [x2, y2] = at(n + 1), line = document.createElementNS(ns, "line");
    const near = k >= 0 && (n === k || (n + 1) % KINDS === k);
    Object.entries({ x1: x, y1: y, x2, y2, stroke: near ? "currentColor" : "rgba(127,127,127,.5)", "stroke-width": near ? 3 : 1.5 }).forEach(([a, v]) => line.setAttribute(a, String(v)));
    svg.append(line);
  }
  if (k >= 0) {
    const [x, y] = at(k), [x2, y2] = at(k + 2), arrow = document.createElementNS(ns, "line");
    Object.entries({ x1: x * 0.8, y1: y * 0.8, x2: x2 * 0.7, y2: y2 * 0.7, stroke: "currentColor", "stroke-width": 2, "stroke-dasharray": "4 3" }).forEach(([a, v]) => arrow.setAttribute(a, String(v)));
    svg.append(arrow);
  }
  for (let n = 0; n < KINDS; n++) { const [x, y] = at(n), m = plantMark(n, seat, x, y, n === k ? 0.62 : 0.5); svg.append(m); }
  return svg;
}

/** The hard bot's move for the gardener to move, read a little at a time so the page stays live. It is shown and chosen, never played for you. */
// rules shelf: in a game at an older version, that version's frozen bot hints, or nothing does when it had no hints
const hinter = (T) => hintBot(T.match.game, garden, { thinking, explain }, ["thinking", "explain"]);
function hint(T) {
  const B = !hints.busy && T.ready() && hinter(T);
  if (!B) return;
  const m0 = T.match, len = m0.list.length, p = m0.position, t = B.thinking(p, chance(seedState(`hint/${m0.seed}/${len}`)), "hard"), b = $("hint");
  if (hints.match !== m0) hints = { match: m0, n: 0, at: -1, busy: false };
  hints.busy = true; b.disabled = true; b.textContent = skinned("Thinking");
  const stop = () => { hints.busy = false; b.disabled = false; b.textContent = skinned("Hint"); };
  const run = () => {
    if (T.match !== m0 || m0.list.length !== len || !T.ready()) { stop(); return; }
    for (let k = 0; k < 3; k++) {
      const s = t.next();
      if (!s.done) continue;
      const m = s.value;
      stop();
      hints.n += 1; hints.at = len;
      if (!["swap", "skip", "pass"].includes(m.do)) { source = from(m); where = m.to === undefined ? null : keyOf(m); }
      T.refresh();
      toast(`Hint ${hints.n}: ${B.explain(p, m)}${m.do === "swap" ? " Press Swap sides." : m.do === "skip" ? " Press Let the free sow go." : m.do === "pass" ? "" : " Chosen: press the button to play it."}`);
      return;
    }
    setTimeout(run, 0);
  };
  setTimeout(run, 30);
}

// ---- Traditional's board (src/games/garden/grid.js, ruling 199): its own tap, panel, log and rules ----
const keyOf = (m) => (m.dest !== undefined ? `${m.to}>${m.dest}` : m.to); // a Raft on a bloom also says where the bloom goes
const toolsText = (pick) => pick.map((n, i) => (n ? `${n} ${PIECES[TOOLS[i]]}` : "")).filter(Boolean).join(", ");
const KNOWN = {
  [MOON]: `${PIECES[MOON]} (rare, moves 2): in harmony with every bloom on its lines, yours or your rival's (the harmony is the bloom's owner's). Only a rival ${PIECES[FOX]} running wild may capture it.`,
  [FOX]: `${PIECES[FOX]} (rare, moves 6): rival blooms on the eight points round it are trapped and may not move. While your ${PIECES[MOON]} blooms, it runs wild: it may capture any rival bloom, and any rival bloom may capture it.`,
  [ROCK]: `${PIECES[ROCK]}: no harmony stands on either of its two lines, and nothing passes it.`,
  [WHEEL]: `${PIECES[WHEEL]}: set on an empty point not beside a ${PIECES[ROCK]}, it turns the pieces on the eight points round it one point clockwise.`,
  [KNOT]: `${PIECES[KNOT]}: no piece on the eight points round it forms a harmony.`,
  [RAFT]: `${PIECES[RAFT]}: set on a blooming bloom, it takes that point and the bloom moves to a point beside it; set on a tool, both are taken away.`,
};
const known = (k) => (k < BLOOMS ? `${PIECES[k]} (${k < 3 ? "warm" : "pale"}, moves ${GREACH[k]}) is in harmony with ${PIECES[(k + 1) % 6]} and ${PIECES[(k + 5) % 6]}, and clashes with ${PIECES[(k + 3) % 6]}: it may capture a rival ${PIECES[(k + 3) % 6]}.` : KNOWN[k]);
function gridVerb(p, m) {
  const at = m.to !== undefined ? pointName(m.to) : "";
  if (m.do === "tools") return `Take ${toolsText(m.pick)}`;
  if (m.do === "open") return `Open with ${PIECES[m.kind]}`;
  if (m.do === "plant") return `Plant ${PIECES[m.kind]} at ${at}`;
  if (m.do === "arrange") return p.owner[m.to] !== NONE ? `${PIECES[p.kind[m.from]]} captures ${PIECES[p.kind[m.to]]} at ${at}` : `Move ${PIECES[p.kind[m.from]]} to ${at}`;
  if (m.kind === RAFT) return m.dest === undefined ? `Raft away the ${PIECES[p.kind[m.to]]} at ${at}` : `Raft the ${PIECES[p.kind[m.to]]} at ${at} to ${pointName(m.dest)}`;
  return `Set the ${PIECES[m.kind]} at ${at}`;
}
function gridTap(T, i) {
  const p = T.match.position, all = legal(T), here = source ? options(T).filter((m) => m.to === i) : [];
  if (here.length === 1) return T.play(here[0]);
  if (here.length) { where = keyOf(here[0]); return T.refresh(); }
  if (p.owner[i] === p.seat && all.some((m) => from(m) === `c${i}`)) { source = source === `c${i}` ? null : `c${i}`; where = null; return T.refresh(); }
  if (p.owner[i] !== NONE) return toast(`${NAMES[p.owner[i]]}'s ${PIECES[p.kind[i]]}${gridOf().gate[i] ? ", growing in a gate" : ""}${trapped(p, i) ? ", trapped" : ""}. ${known(p.kind[i])}`);
  return toast(gridOf().gate[i] ? "A gate: blooms are planted here. A bloom may pass through a gate but never stop on one." : "An empty point.");
}
function gridPanel(T) {
  const p = T.match.position, all = legal(T), s = p.seat, sources = [...new Set(all.filter((m) => m.do !== "skip" && m.do !== "pass").map(from))];
  if (source && !sources.includes(source)) source = null;
  if (!source && p.phase !== "play") source = sources[0] ?? null;
  const list = source ? options(T).sort((a, b) => over(p, b) - over(p, a) || (a.to ?? 0) - (b.to ?? 0) || (a.dest ?? 0) - (b.dest ?? 0)) : [], placed = list.filter((m) => m.to !== undefined);
  if (!placed.some((m) => keyOf(m) === where)) where = null;
  const say = p.phase === "tools" ? `Choose your four tools from two of each (the second gardener chooses first).` : p.phase === "opening" ? "Choose the opening bloom: each gardener's goes in the gate nearest them, and the first gardener moves first." : p.bonus ? "A new harmony earns a bonus: set a tool, plant a rare bloom in an open gate (or a bloom, if none of yours is in a gate), or let it go." : "Plant a bloom in an open gate, or move one of yours along the lines.";
  $("status").textContent = skinned(`${T.solo() ? "Your turn" : `${NAMES[s]}'s turn`}. ${say}`);
  $("sources").hidden = !sources.length;
  radio($("sources"), sources.map((v) => {
    if (v[0] === "p") return { value: v, label: toolsText([...v.slice(1)].map(Number)), note: "tools" };
    const n = Number(v.slice(1));
    if (v[0] === "o") return { value: v, label: PIECES[n], note: "opening bloom" };
    if (v[0] === "k") return { value: v, label: PIECES[n], note: `${p.reserve[s][n]} left` };
    if (v[0] === "t") return { value: v, label: PIECES[n], note: `${p.reserve[s][n]} in hand` };
    return { value: v, label: `${PIECES[p.kind[n]]} ${pointName(n)}`, note: `${all.filter((m) => from(m) === v).length} places` };
  }), source, (v) => { source = source === v ? null : v; where = null; T.refresh(); });
  $("wheres").hidden = !placed.length;
  radio($("wheres"), placed.map((m) => ({ value: keyOf(m), label: m.dest !== undefined ? `${pointName(m.to)} to ${pointName(m.dest)}` : pointName(m.to), note: over(p, m) ? `capture ${PIECES[p.kind[m.to]]}` : m.do === "tool" ? (m.kind === RAFT && m.dest === undefined ? `away with the ${PIECES[p.kind[m.to]]}` : "tool") : m.do })), where, (v) => { where = where === v ? null : v; T.refresh(); });
  const k = source?.[0] === "k" || source?.[0] === "t" || source?.[0] === "o" ? Number(source.slice(1)) : source?.[0] === "c" ? p.kind[Number(source.slice(1))] : -1;
  $("wheel").replaceChildren(el("span", k >= 0 ? known(k) : "Choose a piece to see what it is in harmony with and what it may capture."));
  const m = placed.length ? placed.find((x) => keyOf(x) === where) : list[0], only = all.length === 1 && all[0].do === "pass";
  $("do").disabled = !m && !only;
  $("do").textContent = skinned(only ? "Pass" : m ? gridVerb(p, m) : placed.length ? "Choose where, on the board or in the list" : "Choose a piece");
  $("do").onclick = () => { if (only) return T.play({ do: "pass" }); if (m && T.ready()) T.play(m); };
  $("end").hidden = !p.bonus;
  $("end").textContent = skinned("Let the bonus go");
  $("end").onclick = () => { if (T.ready() && p.bonus) T.play({ do: "skip" }); };
  if (hints.match !== T.match) hints = { match: T.match, n: 0, at: -1, busy: false };
  $("hint").hidden = !!T.link || only || !hinter(T);
  $("hint").textContent = skinned(hints.busy ? "Thinking" : hints.n ? `Hint (${hints.n})` : "Hint");
  $("hint").onclick = () => hint(T);
  T.board.light(placed.filter((x) => over(p, x)).map((x) => x.to), { ring: source?.[0] === "c" ? Number(source.slice(1)) : -1, aim: placed.find((x) => keyOf(x) === where)?.to ?? -1, dots: placed.filter((x) => !over(p, x)).map((x) => x.to) });
}
function gridLine(e, p) {
  const who = NAMES[e.seat], at = (i) => pointName(i);
  if (e.kind === "tools") return `${who} takes ${toolsText(e.pick)}.`;
  if (e.kind === "open") return `The game opens with ${PIECES[e.piece]} in both home gates.`;
  if (e.kind === "plant") return `${who} plants ${PIECES[e.piece]} at ${at(e.at)}.`;
  if (e.kind === "arrange") return `${who} moves ${PIECES[e.piece]} from ${at(e.from)} to ${at(e.at)}.`;
  if (e.kind === "capture") return `${who}'s ${PIECES[e.piece]} captures ${NAMES[e.was]}'s ${PIECES[e.lost]}.`;
  if (e.kind === "tool") return e.piece === RAFT && e.dest === undefined ? `${who} rafts away the piece at ${at(e.at)}.` : `${who} sets the ${PIECES[e.piece]} at ${at(e.at)}${e.dest !== undefined ? `, and the bloom there goes to ${at(e.dest)}` : ""}.`;
  if (e.kind === "harmony") return `${who} makes ${e.n === 1 ? "a new harmony" : `${e.n} new harmonies`}.`;
  if (e.kind === "bonus") return `${who} earns a bonus.`;
  if (e.kind === "skip") return `${who} lets the bonus go.`;
  if (e.kind === "pass") return `${who} cannot move and passes.`;
  if (e.kind === "ring") return `${who} closes a ring of harmonies round the centre.`;
  if (e.kind === "count") return `Harmonies across the midlines: ${e.across[0]} to ${e.across[1]}.`;
  return "";
}
const GRID_RULES = [
  "Traditional plays the most widely played fan rule set of this family one to one, under our own names and looks.",
  "The board is round, of 249 line crossings (points), 17 across. Pieces stand on points. The four points at the ends of the two midlines are gates. Round the centre point lie four gardens, two warm and two pale, each a triangle between the midlines and a diamond 7 steps from the centre. A point on a midline or on the diamond's edge belongs to every garden it touches.",
  `Each gardener has three each of six blooms on a circle of harmony: ${PIECES.slice(0, 3).join(", ")} (warm) and ${PIECES.slice(3, 6).join(", ")} (pale). Each moves the number of its petals: 3, 4 or 5. They also have one ${PIECES[MOON]} and one ${PIECES[FOX]}, and before play each chooses four tools from two each of ${TOOLS.map((k) => PIECES[k]).join(", ")}, the second gardener first.`,
  "The opening: the first gardener chooses a bloom; each gardener starts with that bloom in the gate nearest them. The first gardener moves first.",
  "A turn is one of two things. Plant: put a bloom from your reserve in an open gate. Or move one of your blooms up, down, left or right along the lines, turning as you like, through empty points only, up to its reach. A bloom may pass through an open gate but never stop on one, and a warm bloom may not stop wholly inside a pale garden, nor a pale one inside a warm garden. Tools never move.",
  "A bloom in a gate is growing; anywhere else it is blooming. Only blooming pieces form harmony, clash, or may be captured.",
  "Harmony: two of your blooming blooms side by side on the circle, on one line with nothing between them (an open gate counts as something between). Kinds three apart on the circle clash: no move may leave two clashing blooms, whoever's, on one line with nothing between.",
  "Capture: move a bloom onto a rival blooming bloom it clashes with. A captured piece leaves the game.",
  `The ${PIECES[MOON]} is in harmony with every bloom on its lines, whoever owns the bloom. The ${PIECES[FOX]} traps rival blooms on the eight points round it. While your ${PIECES[MOON]} blooms your ${PIECES[FOX]} runs wild: it may capture any rival bloom and any rival bloom may capture it. Otherwise, only a wild rival ${PIECES[FOX]} may capture a ${PIECES[MOON]} or a ${PIECES[FOX]}.`,
  `Bonus: a move that forms a new harmony earns one bonus: set a tool on an empty point (never a gate), plant the ${PIECES[MOON]} or ${PIECES[FOX]} in an open gate, or, with none of your blooms growing in a gate, plant a bloom. You may let it go.`,
  `Tools: the ${PIECES[ROCK]} cancels harmony along both its lines. The ${PIECES[WHEEL]} turns the eight points round it one point clockwise (not beside a ${PIECES[ROCK]}). The ${PIECES[KNOT]} cancels harmony for the pieces round it. The ${PIECES[RAFT]} moves a blooming bloom one point aside and takes its place, or takes a tool away with it. No tool may leave a clash or move a bloom into or out of a gate, off the board, or into the wrong garden.`,
  "Win by closing a chain of your harmonies right round the centre point, without touching it: a ring. If a move closes rings for both gardeners, they share the garden.",
  "The game also ends when a gardener plants their last bloom: whoever has more harmonies crossing a midline (between pieces in neighbouring quarters, neither on a midline) wins; equal counts share the garden.",
  "A move may not leave your rival with no move at all. A gardener who cannot move passes. Our addition: a game still going after 150 turns each is counted as if a last bloom had been planted.",
  "The first gardener stands on round bases, the second on square ones, and each piece has its own outline, so colour is never the only sign.",
  "Hint shows the hard bot's move for you and says why; hints are counted, never held against you. Against a bot, a move can always be taken back.",
  "Keys: Tab and arrows choose, Enter acts, E lets a bonus go, H asks for a hint, Escape lets go, U takes back.",
];

// ---- the lesson: a short guided game against the gentle bot (it overgrows nothing and lets rings be) ----
const pos = (T) => T.match.position, has = (ev, ...k) => ev.some((e) => k.includes(e.kind)), mid = (T) => boardOf(pos(T)).cells.findIndex(([q, r]) => q === 0 && r === 0);
const LESSON = {
  seed: "lesson 1", kinds: ["you", "gentle"],
  options: { style: "custom", size: 4, sowing: "rim", reach: 2, span: 10, bonus: "any", overgrow: "pouch", limit: 16, score: "points", swap: false, called: true, hedge: true, first: 0, tie: "shared", opening: "home" },
  steps: [
    { at: () => $("sources"), or: () => $("sources"), done: (T, ev) => has(ev, "sow"),
      say: "Sow your first bloom: choose a kind from your pouch, then an empty cell on the rim of the bed (the light dots), and press the button." },
    { at: () => $("wheel"), or: () => $("sources"), done: (T, ev) => has(ev, "link"),
      say: "Blooms are in harmony when they stand on one straight line with nothing between, and their kinds sit side by side on the wheel (the dial). Sow a kind that is in harmony with your first bloom, on a line with it." },
    { when: (T) => pos(T).free, at: () => $("sources"), or: () => $("sources"), done: (T, ev) => !has(ev, "free") && has(ev, "sow", "skip"), // the sow that earned it is not the free sow
      say: "A new harmony earns a free sow: sow one more bloom now, or let it go." },
    { at: () => $("status"), next: true,
      say: "Your harmony is a hedge: the bot may not sow between your linked blooms or shift across them. Only capturing a bloom at either end can break it." },
    { at: () => $("sources"), or: () => $("sources"), next: (T) => !legal(T).some((m) => m.do === "shift"), done: (T, ev) => has(ev, "shift"),
      say: (T) => `Shift: choose one of your blooms on the bed, then a cell up to ${pos(T).rule.reach} steps away in a straight line. ${legal(T).some((m) => m.do === "shift") ? "" : "None of yours can shift just now: press Next."}` },
    { at: () => $("wheel"), or: () => $("sources"), next: (T) => !legal(T).some((m) => m.do === "shift" && pos(T).owner[m.to] !== NONE), done: (T, ev) => has(ev, "overgrow"),
      say: (T) => `Each kind captures the kind two steps on round the wheel (the dashed arrow). Shift onto a rival bloom yours captures: it goes back to its pouch and you score 2. ${legal(T).some((m) => m.do === "shift" && pos(T).owner[m.to] !== NONE) ? "The ringed blooms can be captured now." : "Nothing can be captured just now: press Next."}` },
    { at: (T) => mid(T), or: () => $("land"), next: true,
      say: "The six stones in the pond show how far round each gardener's best chain reaches. Close a chain of harmonies right round the pond, a ring, and you win at once. The game says when either of you can close one in a move." },
    { at: () => $("round"), next: true,
      say: (T) => `If nobody closes a ring, after ${pos(T).rounds} turns each the points decide: 1 for each harmony standing and 2 for each bloom you captured. Hint shows a good move and why. That is the lesson; play on.` },
  ],
};

const T = createTable({
  game: garden, key: "garden", title: "Floral Harmony", won: "The garden is yours.", outOf: () => false, seats: [2], normal: 2,
  lengths: [[16, "Short"], [24, "Normal"], [32, "Long"]], quick: { style: "classic", rounds: 24 }, pace: () => 520, hard: true,
  unit: "Ring", landText: (c, goal) => `${c}/${goal}`, cellsOf: (p, s) => (p.grid ? quartersOf(p, s) : meterOf(p, s).parts), goalOf: (p) => (p.grid ? 4 : 6), landOf: (p) => (p.grid ? 8 : 12), // the ring: parts round the pond, or quarters round the centre on Traditional's board
  placeOf: (p, s) => (p.grid ? acrossOf(p, s) : scoreOf(p, s)), nameOf: (p, i) => (p.grid ? pointName(i) : nameOf(p, i)), choose, thinking, lesson: LESSON,
  roundText: (p) => (p.over ? null : p.grid ? (p.phase === "play" ? `Round ${p.round}` : "Setting up") : `Round ${p.round} of ${p.rounds}`),
  // our own game in its genre: its family is named in plain words only
  family: "Floral Harmony is our own abstract game for two: blooms on a wheel of kinds, linked along lines, and a ring round a pond. Early: a first playable version, so its rules, looks and name will change. The rules text, names and pictures are our own.",
  about: {
    classic: "Traditional: the fan rule set, one to one.\nA round board of 249 points with four gates and four gardens, warm and pale, round the centre. Six blooms on a circle of harmony, two rare blooms and four tools each. Plant in a gate or move along the lines; clashing blooms capture; a new harmony earns a bonus. Close a ring of harmonies round the centre, or lead the harmonies across the midlines when a last bloom is planted.",
    ours: "Capo: our own quick game.\nA bed of 61 cells. Sow on any empty rim cell, shift up to two cells, and close a ring round the pond. Any new harmony earns a free sow, and a harmony is a hedge your rival cannot sow into or cross. At the turn limit, 1 point a harmony standing and 2 for each bloom you captured. About ten to fifteen minutes.",
    custom: "Custom: your own rules.\nSet every rule yourself: the bed's size, where you sow and how the first bloom goes, how far a bloom shifts, how far a harmony reaches, the free sow, hedges, kinds facing each other, capture, a Stone and a Stake each, the turn limit, the count at the end (or when a pouch is empty), whether a ring wins, the swap, and whether a ring in one move is called out. The Capture game button sets a game of points and capture with no ring.",
  },
  switches: [
    { key: "size", label: "Bed", normal: SWITCHES.size.normal, values: [[4, "61 cells"], [5, "91 cells"]] },
    { key: "sowing", label: "Sow on", normal: SWITCHES.sowing.normal, values: [["beds", "Your gates"], ["rim", "Any rim cell"]] },
    { key: "reach", label: "A shift goes", normal: SWITCHES.reach.normal, values: SWITCHES.reach.values.map((v) => [v, v === "kind" ? `By kind (${REACH.join(", ")})` : `Up to ${v} cells`]) },
    { key: "opening", label: "The first bloom", normal: SWITCHES.opening.normal, values: [["any", "On any empty cell"], ["home", "Where you may sow"]] },
    { key: "entry", label: "Sow from", normal: SWITCHES.entry.normal, values: [["beds", "Your gates or the rim"], ["gates", "Only the corner cell of each gate"]] },
    { key: "pieces", label: "Pieces", normal: SWITCHES.pieces.normal, values: [[false, "Off"], [true, "A Stone and a Stake each"]] },
    { key: "facing", label: "Kinds that face", normal: SWITCHES.facing.normal, values: [[false, "Allowed"], [true, "Barred on one line"]] },
    { key: "ring", label: "A ring round the pond", normal: SWITCHES.ring.normal, values: [[true, "Wins"], [false, "Does not win"]] },
    { key: "end", label: "The count comes", normal: SWITCHES.end.normal, values: [["limit", "At the turn limit"], ["reserve", "Also when a pouch is empty"]] },
    { key: "span", label: "A harmony reaches", normal: SWITCHES.span.normal, values: SWITCHES.span.values.map((v) => [v, v >= 10 ? "Any length" : `Up to ${v} cells`]) },
    { key: "bonus", label: "Free sow on a new harmony", normal: SWITCHES.bonus.normal, values: [[true, "After a shift"], ["any", "After any move"], [false, "Off"]] },
    { key: "first", label: "At the count, the first gardener adds", normal: SWITCHES.first.normal, values: SWITCHES.first.values.map((v) => [v, String(v)]) },
    { key: "tie", label: "Equal counts", normal: SWITCHES.tie.normal, values: [["second", "Go to the second gardener"], ["shared", "Share the garden"]] },
    { key: "hedge", label: "Hedges", normal: SWITCHES.hedge.normal, values: [[false, "Off"], [true, "On: a harmony cannot be blocked"]] },
    { key: "overgrow", label: "A captured bloom", normal: SWITCHES.overgrow.normal, values: [["pouch", "Goes back to its pouch"], ["removed", "Is gone"], ["off", "No capturing"]] },
    { key: "limit", label: "Turns each", normal: SWITCHES.limit.normal, values: SWITCHES.limit.values.map((v) => [v, String(v)]) },
    { key: "score", label: "At the limit", normal: SWITCHES.score.normal, values: [["links", "Most harmonies"], ["points", "Points: harmonies and captures"]] },
    { key: "swap", label: "Swap after the first sow", normal: true, values: [[true, "On"], [false, "Off"]] },
    { key: "called", label: "Call a ring in one move", normal: true, values: [[true, "On"], [false, "Off"]] },
  ],
  // a first game is as Traditional goes: pieces are an expansion of it, and a switch of Custom
  expansions: [{ key: "pieces", label: "Pieces", note: "Each gardener holds one Stone and one Stake, each used once. When a move earns a free sow, you may set a Stone on an empty cell instead (nothing may be sown on it or shift across it, and it cuts any line), or a Stake on one of your blooms (it can never be captured)." }],
  expansionsFor: () => false, // Traditional plays the fan rule set whole (ruling 199): its tools are part of it, not an expansion
  presets: [{ label: "Capture game", note: "No ring wins: points for harmonies and captured blooms, a captured bloom is gone.", set: { ring: false, score: "points", overgrow: "removed" } }],
  stats: (p, s) => p.grid ? [["Harmonies", harmoniesOf(p, s).length], ["Across", acrossOf(p, s)], ["Blooms left", bloomsLeft(p, s)]] : [["Harmonies", linksOf(p, s).length], ["Pouch", pouchOf(p, s)], ...(p.rule.score === "points" ? [["Points", scoreOf(p, s)]] : [])],
  summary(T) {
    const r = T.match.result, p = T.match.position, why = String(r.why);
    if (p.grid) return `${r.winners.length > 1 ? `They ${why}` : `${why[0].toUpperCase()}${why.slice(1)}`}, in round ${p.round}. Harmonies across the midlines ${acrossOf(p, 0)} to ${acrossOf(p, 1)}.`;
    const count = `${p.rule.score === "points" ? "Points" : "Harmonies"} ${scoreOf(p, 0)} to ${scoreOf(p, 1)}${p.rule.first ? `, the first gardener's ${p.rule.first} added` : ""}`;
    return `${r.winners.length > 1 ? `They ${why}` : `${why[0].toUpperCase()}${why.slice(1)}`}, in round ${Math.min(p.round, p.rounds)}. ${count}.`;
  },
  line(e, p) {
    if (p.grid) return gridLine(e, p);
    const who = NAMES[e.seat], at = (i) => nameOf(p, i);
    if (e.kind === "sow") return `${who} sows ${PLANTS[e.plant]} at ${at(e.at)}.`;
    if (e.kind === "shift") return `${who} shifts ${PLANTS[e.plant]} from ${at(e.from)} to ${at(e.at)}.`;
    if (e.kind === "overgrow") return `${who}'s ${PLANTS[e.plant]} captures ${NAMES[e.was]}'s ${PLANTS[e.lost]}${e.back ? ", which goes back to its pouch" : ""}.`;
    if (e.kind === "stone") return `${who} sets the Stone at ${at(e.at)}.`;
    if (e.kind === "stake") return `${who} stakes ${PLANTS[e.plant]} at ${at(e.at)}.`;
    if (e.kind === "link") return `${who} makes ${e.n === 1 ? "a new harmony" : `${e.n} new harmonies`}.`;
    if (e.kind === "free") return `${who} earns a free sow.`;
    if (e.kind === "skip") return `${who} lets the free sow go.`;
    if (e.kind === "swap") return `${who} swaps sides and takes the first bloom.`;
    if (e.kind === "pass") return `${who} cannot move and passes.`;
    if (e.kind === "threat") return `${who} can close the ring.`;
    if (e.kind === "ring") return `${who} closes a ring round the pond.`;
    return "";
  },
  order: (events) => events.flatMap((e) => (["sow", "shift", "plant", "arrange", "tool"].includes(e.kind) ? [e.at] : [])),
  board: (T, stage) => gardenTable(T, stage, { tap: (i) => tap(T, i), can: (i) => T.match.position.owner[i] === T.match.turn || (!!source && options(T).some((m) => m.to === i)) }),
  panel(T) {
    if (T.match.position.grid) return gridPanel(T);
    const p = T.match.position, all = legal(T), s = p.seat, kinds = [...new Set(all.filter((m) => m.do === "sow").map((m) => m.kind))].sort((a, b) => a - b);
    const plants = [...new Set(all.filter((m) => m.do === "shift").map((m) => m.from))], bits = ["stone", "stake"].filter((x) => all.some((m) => m.do === x));
    const sources = [...kinds.map((k) => `k${k}`), ...bits, ...plants.map((c) => `c${c}`)];
    if (source && !sources.includes(source)) source = null;
    if (!source && kinds.length && !p.offer) source = `k${kinds[0]}`; // a plant from the pouch is ready in hand
    const list = source ? options(T).sort((a, b) => over(p, b) - over(p, a) || (nameOf(p, a.to) < nameOf(p, b.to) ? -1 : 1)) : []; // overgrowths first, then by name
    if (!list.some((m) => m.to === where)) where = null;
    const threat = p.rule.called ? [s, 1 - s].filter((x) => p.warned[x]) : [];
    const say = p.free ? (p.rule.pieces ? "A new harmony: sow one more bloom free, set your Stone or your Stake in its place, or let it go." : "A new harmony: sow one more bloom free, or let it go.") : p.done === 0 && p.rule.swap && p.rule.opening === "any" ? "Open: sow your first bloom on any empty cell. Your rival may then take it as their own." : p.done === 0 && p.rule.opening === "any" ? "Open: sow your first bloom on any empty cell." : p.offer ? `You may swap sides and take ${NAMES[1 - s]}'s first bloom as your own, or play on.` : "Sow a bloom from your pouch, or shift one of yours in a straight line.";
    $("status").textContent = skinned(`${T.solo() ? "Your turn" : `${NAMES[s]}'s turn`}. ${say}${threat.length ? ` ${threat.map((x) => (x === s ? "You can close the ring now!" : `${NAMES[x]} can close the ring next turn.`)).join(" ")}` : ""}`);
    $("sources").hidden = !sources.length;
    radio($("sources"), sources.map((v) => {
      if (v === "stone") return { value: v, label: "Stone", note: "on an empty cell" };
      if (v === "stake") return { value: v, label: "Stake", note: "on one of your blooms" };
      const c = Number(v.slice(1));
      if (v[0] === "k") return { value: v, label: PLANTS[c], note: `${p.pouch[s][c]} in pouch` };
      return { value: v, label: `${PLANTS[p.kind[c]]} ${nameOf(p, c)}`, note: `${shiftsFrom(p, c).length} places` };
    }), source, (v) => { source = source === v ? null : v; where = null; T.refresh(); });
    $("wheres").hidden = !list.length;
    radio($("wheres"), list.map((m) => ({ value: m.to, label: `${nameOf(p, m.to)}`, note: m.do === "stone" ? "stone" : m.do === "stake" ? "stake" : p.owner[m.to] !== NONE ? `capture ${PLANTS[p.kind[m.to]]}` : m.do === "sow" ? "sow" : "shift" })), where, (v) => { where = v; T.refresh(); });
    const k = source?.[0] === "k" ? Number(source.slice(1)) : source?.[0] === "c" ? p.kind[Number(source.slice(1))] : -1;
    $("wheel").replaceChildren(...(k >= 0 ? [dial(k, s), el("span", wheel(k))] : [dial(-1, s), el("span", "Choose a bloom to see what it is in harmony with and what it captures.")]));
    const m = list.find((x) => x.to === where), only = all.length === 1 && all[0].do === "pass";
    $("do").disabled = !m && !only;
    $("do").textContent = skinned(only ? "Pass" : m ? `${verb(p, m)} ${nameOf(p, m.to)}` : list.length ? "Choose where, on the bed or in the list" : "Choose a bloom");
    $("do").onclick = () => { if (only) return T.play({ do: "pass" }); const now = options(T).find((x) => x.to === where); if (now) T.play(now); };
    const extra = p.free ? { do: "skip" } : p.offer ? { do: "swap" } : null;
    $("end").hidden = !extra;
    $("end").textContent = skinned(p.free ? "Let the free sow go" : "Swap sides");
    $("end").onclick = () => { if (T.ready() && extra) T.play(extra); };
    if (hints.match !== T.match) hints = { match: T.match, n: 0, at: -1, busy: false };
    $("hint").hidden = !!T.link || only || !hinter(T);
    $("hint").textContent = skinned(hints.busy ? "Thinking" : hints.n ? `Hint (${hints.n})` : "Hint");
    $("hint").onclick = () => hint(T);
    T.board.light(list.filter((x) => over(p, x) || x.do === "stake").map((x) => x.to), { ring: source?.[0] === "c" ? Number(source.slice(1)) : -1, aim: where ?? -1, dots: list.filter((x) => !over(p, x) && x.do !== "stake").map((x) => x.to) });
  },
  listing: (T) => { const p = T.match.position; if (p.grid) return { head: ["Point", "What stands there"], rows: p.owner.map((o, i) => i).filter((i) => p.owner[i] !== NONE).map((i) => [pointName(i), `${NAMES[p.owner[i]]} ${PIECES[p.kind[i]]}${gridOf().gate[i] ? " (in a gate)" : ""}`]) }; return { head: ["Cell", "What grows there"], rows: boardOf(p).cells.map((_, i) => i).filter((i) => p.owner[i] !== NONE).map((i) => [nameOf(p, i), whatAt(p, i)]) }; },
  changed: () => { where = null; source = null; },
  keys(T, k, e) {
    if (k === "e" && !$("end").hidden) $("end").click();
    else if (k === "h" && !$("hint").hidden) hint(T);
    else if (k === "escape") { source = null; where = null; T.refresh(); } else if (k === "enter" && !(document.activeElement instanceof HTMLButtonElement && document.activeElement.id !== "do")) { e.preventDefault(); $("do").click(); }
  },
  rules: (classic, p) => {
    if (p ? p.grid : classic) return GRID_RULES; // Custom games are "classic" to the table too: only Traditional's board has these rules
    const r = p?.rule ?? garden.setup({ style: classic ? "classic" : "ours", rounds: 24 }).rule; // the rule set's own switches when no game is open
    return [
      "Two gardeners share a bed of hex cells round a pond. Nothing grows in the pond, and no line crosses it.",
      `Each gardener has a pouch of ${KINDS * 3} blooms: three each of ${PLANTS.join(", ")}. The five kinds stand on one wheel, shown in the move panel.`,
      "On the wheel, a kind is in harmony with the kinds either side of it, captures the kind two steps on, and is captured by the kind two steps back. Reed is in harmony with Fern and Clover and captures Sedge.",
      `A turn is one of two things. Sow: put a bloom from your pouch on an empty ${r.entry === "gates" ? "corner cell of one of your gates (a bloom of either side on it shuts it)" : r.sowing === "rim" ? "cell of the rim" : "cell of your gates (the edged cells at your three corners)"}. Or shift: move one of your blooms in a straight line through empty cells, ${r.reach === "kind" ? `as far as its kind goes (${PLANTS.map((n, k) => `${n} ${REACH[k]}`).join(", ")})` : `up to ${r.reach} cells`}.`,
      r.facing ? "Kinds that face: no move may leave two kinds that capture one another (whoever owns them) on one line with nothing between. A Stone, the pond or the edge counts as something between. A shift that ends by capturing is let off." : "",
      r.pieces ? "Pieces: each gardener holds one Stone and one Stake, each used once. When a move earns a free sow, you may set a Stone or a Stake instead. The Stone goes on an empty cell that is not the pond: it belongs to no one, stays, and nothing may be sown on it or shift onto or across it; it cuts any line, so no harmony runs across it. The Stake goes on one of your own blooms: it can never be captured, and moves with the bloom when it shifts." : "",
      r.overgrow === "off" ? "Capturing is off in this game: blooms never take each other." : `A shift may end on a rival bloom that yours captures. That bloom ${r.overgrow === "removed" ? "is gone" : "goes back to its owner's pouch"}.`,
      `Two of your blooms on one line, with nothing between them, of kinds in harmony, are linked: a line joins them on the bed.${r.span < 10 ? ` They must stand no more than ${r.span} cells apart.` : ""}`,
      r.hedge ? "A harmony is a hedge: your rival may not sow on the empty cells between your linked blooms, or shift onto or across them. Only capturing a bloom at either end breaks it." : "A rival bloom sown or shifted between two of your linked blooms cuts the harmony.",
      !r.bonus ? "There is no free sow in this game." : r.bonus === "any" ? "A move that makes a new harmony earns one free sow straight after (the free sow itself earns none). You may let it go." : "A shift that makes a new harmony earns one free sow straight after. You may let it go.",
      r.ring ? "Win by closing a chain of your harmonies right round the pond. The six stones in the pond show how far round each gardener's best chain reaches." : "Closing a ring round the pond does not win in this game; the count decides.",
      (r.score === "points" ? `Otherwise, after ${r.limit} turns each, count points: 1 for each of your harmonies standing and 2 for each bloom you captured. Equal points ${r.tie === "second" ? "go to the second gardener" : "share the garden"}.` : `Otherwise, after ${r.limit} turns each, the most harmonies standing wins. Equal harmonies ${r.tie === "second" ? "go to the second gardener" : "share the garden"}.`) + (r.first ? ` The first gardener adds ${r.first} to their count, as the second has the last move.` : ""),
      r.end === "reserve" ? "The count also comes as soon as a gardener ends a turn with an empty pouch." : "",
      r.opening === "home" ? "The opening: the first bloom goes where it may always go, on your own gates." : "",
      r.swap ? `The opening: ${r.opening === "home" ? "after the first bloom, " : "the first bloom of the game may be sown on any empty cell of the bed. Then "}the second gardener may swap sides: the bed turns a sixth so that bloom stands on their side, and it becomes theirs. The swap is not counted among the turns, and the first gardener moves next. So open with a bloom you would be content to play against.` : "There is no swap in this game.",
      r.called ? "When a gardener could close the ring with one move, the game says so to both." : "Rings in one move are not called out in this game.",
      "The first gardener stands on round bases, the second on square ones (eight-sided on the tilted board), and each kind has its own outline, so colour is never the only sign.",
      "Hint shows the hard bot's move for you and says why; hints are counted, never held against you. Against a bot, a move can always be taken back.",
      "Keys: Tab and arrows choose, Enter acts, E swaps or lets a free sow go, H asks for a hint, Escape lets go, U takes back.",
      "Early: this is a first playable version. Its rules, looks and name will change.",
    ].filter(Boolean);
  },
});
