// SPDX-License-Identifier: AGPL-3.0-or-later
// One game being played. It keeps the options, the seed and the list of moves; everything else follows from them.
//
// A game is a plain object:
//   id, version          text
//   options              { name: { values: [...], normal } }   house rules, as plain data
//                        or { name: { check(value) -> true or false, normal } }   an open option, such as a campaign's marks:
//                        any value its check accepts; it is in a match's options only when it was given
//   setup(options, dice) the first position
//   turn(position)       the seat to move, or null when the game is over
//   moves(position)      every legal move for that seat, as plain data
//   apply(position, move, dice) -> { position, events }
//   result(position)     { winners: [seat], why } when over, else null
//   allows(position, move) optional: a quick yes or no, for games whose list of moves is long
//   draws(move)          optional: true when the move shows something hidden without throwing dice (a card from a
//                        deck shuffled at setup). Such a move counts as rolled, so take back stops at it.
import { readNeeds } from "./needs.js";
import { canon, deepFreeze } from "./canon.js";
import { fingerprint } from "./digest.js";
import { chance, seedState } from "./random.js";

export const FORMAT = 1;
const MAX_MOVES = 20000, MAX_FILE = 2000000;
const NEEDED = { setup: "function", turn: "function", moves: "function", apply: "function", result: "function", id: "string", version: "string", options: "object" };
const same = (a, b) => canon(a) === canon(b);

/** A refusal is a normal answer: bad move, bad file. Anything else that is thrown is a bug. */
export class Refusal extends Error {
  constructor(code, message) {
    super(message);
    this.name = "Refusal";
    this.code = code;
  }
}

export function checkGame(game) {
  for (const [k, type] of Object.entries(NEEDED)) if (typeof game?.[k] !== type) throw new TypeError(`game is missing ${k}`);
  if (!/^[a-z][a-z0-9-]{0,31}$/.test(game.id)) throw new TypeError("game id must be short lower-case text");
  for (const [k, o] of Object.entries(game.options)) {
    if (o.check ? typeof o.check !== "function" || !o.check(o.normal) : !Array.isArray(o.values) || !o.values.some((v) => same(v, o.normal))) throw new TypeError(`option ${k}: its normal value is not in its list`);
  }
  return game;
}

/** Fill in normal values and refuse anything unknown. */
export function readOptions(game, given = {}) {
  const out = {};
  for (const k of Object.keys(given)) if (!Object.hasOwn(game.options, k)) throw new Refusal("option", `unknown option "${k.slice(0, 40)}"`);
  for (const [k, o] of Object.entries(game.options)) {
    if (o.check) { // an open option: left out unless given, so every match without it keeps the options and fingerprint it had
      if (!Object.hasOwn(given, k)) continue;
      let v;
      try { v = JSON.parse(canon(given[k])); } catch { v = undefined; }
      if (v === undefined || !o.check(v)) throw new Refusal("option", `option "${k}" cannot have that value`);
      out[k] = v;
      continue;
    }
    const v = Object.hasOwn(given, k) ? given[k] : o.normal;
    const found = o.values.find((x) => { try { return same(x, v); } catch { return false; } });
    if (found === undefined) throw new Refusal("option", `option "${k}" cannot have that value`);
    out[k] = found;
  }
  return out;
}

/** A salt mixes fresh chance into one move's dice: eight hex digits that two players drew together (src/core/session.js). */
const SALT = /^[0-9a-f]{8}$/;

/** salts: for each move, a salt or "" (a game played live); a replay passes the same list and rolls the same dice. */
export function createMatch(game, { options = {}, seed = "", salts = [] } = {}) {
  checkGame(game);
  if (!Array.isArray(salts) || salts.length > MAX_MOVES || salts.some((s) => s !== "" && !SALT.test(s))) throw new Refusal("shape", "those salts are not right");
  const given = [...salts];
  const chosen = deepFreeze(readOptions(game, options)), theSeed = String(seed).slice(0, 200);
  const dice = chance(seedState(`${game.id}/${theSeed}`));
  const opening = deepFreeze(game.setup(chosen, dice));
  canon(opening); // a bad first position fails here, not ten moves later
  const steps = [{ position: opening, dice: dice.state, events: [] }], played = [], mixed = [];
  const now = () => steps[steps.length - 1];

  return {
    game, options: chosen, seed: theSeed,
    get position() { return now().position; },
    get events() { return now().events; },
    get turn() { return game.turn(now().position); },
    get result() { return game.result(now().position); },
    get list() { return played.map((m) => structuredClone(m)); },
    /** For each move, the salt its dice were mixed with, or "" (most moves: no salt, or no dice). */
    get salts() { return [...mixed]; },
    legal() { return this.turn === null ? [] : game.moves(now().position); },
    isLegal(move) { const want = canon(move); return this.legal().some((m) => canon(m) === want); },
    fingerprint: () => fingerprint([game.id, game.version, chosen, now().position, now().dice]),

    /** Play one move, or refuse it and change nothing. A salt, if any, mixes into this move's dice; else the one given at the start. */
    play(move, salt = given[played.length] || "") {
      if (this.turn === null) throw new Refusal("over", "the game is over");
      if (played.length >= MAX_MOVES) throw new Refusal("long", "the list of moves is full");
      let copy;
      try { copy = JSON.parse(canon(move)); } catch (e) { throw new Refusal("shape", `that is not a move: ${e.message}`); }
      if (game.allows ? !game.allows(now().position, copy) : !this.isLegal(copy)) throw new Refusal("illegal", `that move is not allowed now: ${canon(copy).slice(0, 120)}`);
      if (salt !== "" && !SALT.test(salt)) throw new Refusal("shape", "that salt is not right");
      const before = now().dice, start = salt ? seedState(`${before.join(".")}/${salt}`) : before;
      const d = chance(start), made = game.apply(now().position, copy, d), used = d.state.join() !== start.join();
      canon(made.position);
      canon(made.events || []);
      // a salt counts only where dice were thrown: a move without chance keeps the dice as they were, and no salt
      steps.push({ position: deepFreeze(made.position), dice: used ? d.state : before, events: deepFreeze(made.events || []) });
      played.push(deepFreeze(copy));
      mixed.push(used ? salt : "");
      return now().events;
    },
    /** Whether the last move rolled any dice, or drew something hidden (game.draws). In a game between people such a move is not taken back. */
    get rolled() { const n = steps.length; return n > 1 && (steps[n - 1].dice.join() !== steps[n - 2].dice.join() || !!game.draws?.(played[n - 2])); },
    /** Take back the last move. Playing it again rolls the same dice. */
    undo() {
      if (!played.length) return false;
      steps.pop();
      played.pop();
      mixed.pop();
      return true;
    },
    /** The position after the first n moves. */
    at(n) {
      if (!Number.isInteger(n) || n < 0 || n >= steps.length) throw new RangeError("no such moment");
      return steps[n].position;
    },
    /** needs: the desktop-only features the game uses (needs.js); left out of the file when there are none. */
    save(needs = []) {
      if (readNeeds(needs) === null) throw new TypeError("needs: up to 8 short lower-case names");
      return canon({ format: FORMAT, game: game.id, version: game.version, options: chosen, seed: theSeed, moves: played, ...(mixed.some(Boolean) ? { salts: mixed } : {}), ...(needs.length ? { needs } : {}), end: this.fingerprint() });
    },
  };
}

/**
 * A saved game stops making sense at one of its moves. What should happen?
 * "refuse" loses the whole file; "keep" opens the part before that move, with a warning.
 * @param {{code: string, index: number, total: number}} problem
 *   code is "illegal", "shape", "over" or "end" (the moves work but lead somewhere else)
 */
export function whenReplayFails(problem) {
  if (problem.code === "end") return "refuse"; // no single move is at fault, so no part can be trusted
  return problem.index > 0 ? "keep" : "refuse"; // with no good move there is nothing to keep
}

const FIELDS = ["end", "format", "game", "moves", "options", "seed", "version"];

// The rules shelf (src/shelf): older versions of a game that this copy can still play, each put here once when its frozen
// rules load. A save or link opens under the version it names, never converted; a version not here is refused.
const SHELF = new Map();
/** Put games on the shelf, each by its id and version. Returns them. */
export function shelve(...games) {
  for (const g of games) { checkGame(g); if (!SHELF.has(g.id)) SHELF.set(g.id, new Map()); SHELF.get(g.id).set(g.version, g); }
  return games;
}
/** A version of a game from the shelf, or null. */
export const shelved = (id, version) => SHELF.get(id)?.get(version) ?? null;
/** The game a file names: one given in that version, else that version from the shelf when the game is one given, else null. */
export const versionOf = (games, id, version) => games.find((g) => g.id === id && g.version === version) ?? (games.some((g) => g.id === id) ? shelved(id, version) : null);

/** Open a saved game by replaying every move. Returns { match, warning }. */
export function openSave(text, games) {
  const notASave = () => new Refusal("file", "that is not a saved game");
  if (typeof text !== "string" || text.length > MAX_FILE) throw new Refusal("file", "that file is too large or not text");
  let f;
  try { f = JSON.parse(text); } catch { throw notASave(); }
  if (!f || typeof f !== "object" || Array.isArray(f) || Object.keys(f).filter((k) => k !== "salts" && k !== "needs").sort().join() !== FIELDS.join()) throw notASave();
  if (f.needs !== undefined && !readNeeds(f.needs)) throw notASave();
  const needs = f.needs ?? []; // desktop-only features the game uses (needs.js); carried, judged only by the gate
  if (f.salts !== undefined && (!Array.isArray(f.salts) || !Array.isArray(f.moves) || f.salts.length !== f.moves.length || !f.salts.every((s) => s === "" || SALT.test(s)))) throw notASave();
  if (f.format !== FORMAT) throw new Refusal("format", "this save was made by a different version of these games");
  if (!Array.isArray(f.moves) || f.moves.length > MAX_MOVES || typeof f.seed !== "string" || typeof f.end !== "string") throw notASave();
  if (!f.options || typeof f.options !== "object" || Array.isArray(f.options)) throw notASave();
  const ours = games.find((g) => g.id === f.game), game = versionOf(games, f.game, f.version);
  if (!ours) throw new Refusal("game", "this copy does not have that game");
  if (!game) throw new Refusal("version", `this save needs version ${String(f.version).slice(0, 20)} of ${ours.id}; this copy has ${ours.version}`);

  const match = createMatch(game, { options: f.options, seed: f.seed, salts: f.salts || [] }), total = f.moves.length;
  const fail = (code, index, message) => {
    if (whenReplayFails({ code, index, total }) === "keep") return { match, needs, warning: `${message}. Kept ${index} of ${total} moves.` };
    throw new Refusal(code, message);
  };
  for (let i = 0; i < total; i++) {
    try { match.play(f.moves[i]); } catch (e) {
      if (!(e instanceof Refusal)) throw e;
      return fail(e.code, i, `move ${i + 1}: ${e.message}`);
    }
  }
  if (match.fingerprint() !== f.end) return fail("end", total, "the moves lead to a different position than the file says");
  return { match, needs, warning: "" };
}
