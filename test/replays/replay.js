// SPDX-License-Identifier: AGPL-3.0-or-later
// The replay corpus: short seeded bot games, one file each in this folder, made by `node tools/replays.mjs`.
// Each is played again from its seed, options and moves, and must end on the fingerprint it holds.
// The same module runs in Node (test/replays.test.mjs) and in a page (test/replays.html), so both must agree.
import { createMatch, fingerprint } from "../../src/core/index.js";
import { banners } from "../../src/games/banners/rules.js";
import { fable } from "../../src/games/fable/rules.js";
import { garden } from "../../src/games/garden/rules.js";
import { glass } from "../../src/games/glass/rules.js";
import { inch } from "../../src/games/inch/rules.js";
import { margins } from "../../src/games/margins/rules.js";
import { stacking } from "../../src/games/stacking/rules.js";
import { tile } from "../../src/games/tile/rules.js";

export const GAMES = { banners, fable, garden, glass, inch, margins, stacking, tile };
export const STYLES = ["classic", "ours"];
/** One fixture for each game and rule set: banners-classic.json and so on. */
export const NAMES = Object.keys(GAMES).flatMap((g) => STYLES.map((s) => `${g}-${s}`));

/** Play one fixture again. Returns { name, ok, end, why }: end is the fingerprint reached, or "" when the replay broke. */
export function replay(name, f) {
  const game = GAMES[f?.game], fail = (why, end = "") => ({ name, ok: false, end, why });
  if (!game) return fail(`no game called ${f?.game}`);
  if (game.version !== f.version) return fail(`rules version ${f.version} in the file, ${game.version} here`);
  let m;
  try {
    m = createMatch(game, { seed: f.seed, options: f.options, salts: f.salts || [] });
    for (const move of f.moves) m.play(move);
  } catch (e) { return fail(`move ${(m?.list.length ?? -1) + 1}: ${e.message}`); }
  const end = m.fingerprint();
  if (m.list.length !== f.moves.length) return fail("not every move was played", end);
  if ((m.turn === null) !== f.over) return fail(f.over ? "the game should be over" : "the game should not be over", end);
  return end === f.end ? { name, ok: true, end, why: "" } : fail(`ends on ${end}, not ${f.end}`, end);
}

/** Every result as one plain answer, the same shape on every machine: each name's fingerprint, and one over them all. */
export function answerOf(results) {
  const out = {};
  for (const r of results) out[r.name] = r.ok ? r.end : `FAIL ${r.why}`;
  out.all = fingerprint(out);
  return out;
}
