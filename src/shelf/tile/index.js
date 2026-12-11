// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules shelf for tile: each older version, frozen (src/shelf/index.js). Made by node tools/manifest.mjs --freeze.
// Each version also carries what was frozen beside its rules, as game.frozen: its bot, which plays an old game against
// bots (site/table.js), and any other module of the game's own, such as inch's live engine (site/inchlive.js).
import { shelve } from "../../core/match.js";
import { tile as v3 } from "./v3/rules.js";
import { tile as v1 } from "./v1/rules.js";
import { TIERS as v3_bot_TIERS, choose as v3_bot_choose, explain as v3_bot_explain, thinking as v3_bot_thinking } from "./v3/bot.js";
import { leftOf as v3_hints_leftOf, meadows as v3_hints_meadows, openCells as v3_hints_openCells, stuck as v3_hints_stuck, touching as v3_hints_touching, traps as v3_hints_traps } from "./v3/hints.js";
import { KINDS as v3_tiles_KINDS, LANE as v3_tiles_LANE, LENGTHS as v3_tiles_LENGTHS, MEADOW as v3_tiles_MEADOW, MIX as v3_tiles_MIX, ORDER as v3_tiles_ORDER, ROTS as v3_tiles_ROTS, START as v3_tiles_START, TOWN as v3_tiles_TOWN, edgeOf as v3_tiles_edgeOf, featAt as v3_tiles_featAt } from "./v3/tiles.js";
import { TIERS as v1_bot_TIERS, choose as v1_bot_choose, thinking as v1_bot_thinking } from "./v1/bot.js";
import { KINDS as v1_tiles_KINDS, LANE as v1_tiles_LANE, LENGTHS as v1_tiles_LENGTHS, MEADOW as v1_tiles_MEADOW, MIX as v1_tiles_MIX, ORDER as v1_tiles_ORDER, ROTS as v1_tiles_ROTS, START as v1_tiles_START, TOWN as v1_tiles_TOWN, edgeOf as v1_tiles_edgeOf, featAt as v1_tiles_featAt } from "./v1/tiles.js";

export const VERSIONS = shelve(v3, v1);
Object.defineProperty(v3, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v3_bot_TIERS, choose: v3_bot_choose, explain: v3_bot_explain, thinking: v3_bot_thinking }), hints: Object.freeze({ leftOf: v3_hints_leftOf, meadows: v3_hints_meadows, openCells: v3_hints_openCells, stuck: v3_hints_stuck, touching: v3_hints_touching, traps: v3_hints_traps }), tiles: Object.freeze({ KINDS: v3_tiles_KINDS, LANE: v3_tiles_LANE, LENGTHS: v3_tiles_LENGTHS, MEADOW: v3_tiles_MEADOW, MIX: v3_tiles_MIX, ORDER: v3_tiles_ORDER, ROTS: v3_tiles_ROTS, START: v3_tiles_START, TOWN: v3_tiles_TOWN, edgeOf: v3_tiles_edgeOf, featAt: v3_tiles_featAt }) }) });
Object.defineProperty(v1, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v1_bot_TIERS, choose: v1_bot_choose, thinking: v1_bot_thinking }), tiles: Object.freeze({ KINDS: v1_tiles_KINDS, LANE: v1_tiles_LANE, LENGTHS: v1_tiles_LENGTHS, MEADOW: v1_tiles_MEADOW, MIX: v1_tiles_MIX, ORDER: v1_tiles_ORDER, ROTS: v1_tiles_ROTS, START: v1_tiles_START, TOWN: v1_tiles_TOWN, edgeOf: v1_tiles_edgeOf, featAt: v1_tiles_featAt }) }) });
