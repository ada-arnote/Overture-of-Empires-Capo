// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules shelf for garden: each older version, frozen (src/shelf/index.js). Made by node tools/manifest.mjs --freeze.
// Each version also carries what was frozen beside its rules, as game.frozen: its bot, which plays an old game against
// bots (site/table.js), and any other module of the game's own, such as inch's live engine (site/inchlive.js).
import { shelve } from "../../core/match.js";
import { garden as v1 } from "./v1/rules.js";
import { TIERS as v1_bot_TIERS, choose as v1_bot_choose, thinking as v1_bot_thinking, value as v1_bot_value } from "./v1/bot.js";

export const VERSIONS = shelve(v1);
Object.defineProperty(v1, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v1_bot_TIERS, choose: v1_bot_choose, thinking: v1_bot_thinking, value: v1_bot_value }) }) });
