// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules shelf for tile: each older version, frozen (src/shelf/index.js). Made by node tools/manifest.mjs --freeze.
// Each version also carries what was frozen beside its rules, as game.frozen: its bot, which plays an old game against
// bots (site/table.js), and any other module of the game's own, such as inch's live engine (site/inchlive.js).
import { shelve } from "../../core/match.js";
import { tile as v1 } from "./v1/rules.js";
import { TIERS as v1_bot_TIERS, choose as v1_bot_choose, thinking as v1_bot_thinking } from "./v1/bot.js";
import { KINDS as v1_tiles_KINDS, LANE as v1_tiles_LANE, LENGTHS as v1_tiles_LENGTHS, MEADOW as v1_tiles_MEADOW, MIX as v1_tiles_MIX, ORDER as v1_tiles_ORDER, ROTS as v1_tiles_ROTS, START as v1_tiles_START, TOWN as v1_tiles_TOWN, edgeOf as v1_tiles_edgeOf, featAt as v1_tiles_featAt } from "./v1/tiles.js";

export const VERSIONS = shelve(v1);
Object.defineProperty(v1, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v1_bot_TIERS, choose: v1_bot_choose, thinking: v1_bot_thinking }), tiles: Object.freeze({ KINDS: v1_tiles_KINDS, LANE: v1_tiles_LANE, LENGTHS: v1_tiles_LENGTHS, MEADOW: v1_tiles_MEADOW, MIX: v1_tiles_MIX, ORDER: v1_tiles_ORDER, ROTS: v1_tiles_ROTS, START: v1_tiles_START, TOWN: v1_tiles_TOWN, edgeOf: v1_tiles_edgeOf, featAt: v1_tiles_featAt }) }) });
