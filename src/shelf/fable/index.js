// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules shelf for fable: each older version, frozen (src/shelf/index.js). Made by node tools/manifest.mjs --freeze.
// Each version also carries what was frozen beside its rules, as game.frozen: its bot, which plays an old game against
// bots (site/table.js), and any other module of the game's own, such as inch's live engine (site/inchlive.js).
import { shelve } from "../../core/match.js";
import { fable as v8 } from "./v8/rules.js";
import { TIERS as v8_bot_TIERS, choose as v8_bot_choose, hopeless as v8_bot_hopeless, keen as v8_bot_keen, thinking as v8_bot_thinking, value as v8_bot_value } from "./v8/bot.js";

export const VERSIONS = shelve(v8);
Object.defineProperty(v8, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v8_bot_TIERS, choose: v8_bot_choose, hopeless: v8_bot_hopeless, keen: v8_bot_keen, thinking: v8_bot_thinking, value: v8_bot_value }) }) });
