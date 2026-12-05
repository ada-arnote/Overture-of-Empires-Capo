// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules shelf for glass: each older version, frozen (src/shelf/index.js). Made by node tools/manifest.mjs --freeze.
// Each version also carries what was frozen beside its rules, as game.frozen: its bot, which plays an old game against
// bots (site/table.js), and any other module of the game's own, such as inch's live engine (site/inchlive.js).
import { shelve } from "../../core/match.js";
import { glass as v7 } from "./v7/rules.js";
import { glass as v6 } from "./v6/rules.js";
import { TIERS as v7_bot_TIERS, choose as v7_bot_choose, spotWorth as v7_bot_spotWorth, thinking as v7_bot_thinking, trial as v7_bot_trial, wants as v7_bot_wants } from "./v7/bot.js";
import { TIERS as v6_bot_TIERS, choose as v6_bot_choose, spotWorth as v6_bot_spotWorth, thinking as v6_bot_thinking, trial as v6_bot_trial, wants as v6_bot_wants } from "./v6/bot.js";

export const VERSIONS = shelve(v7, v6);
Object.defineProperty(v7, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v7_bot_TIERS, choose: v7_bot_choose, spotWorth: v7_bot_spotWorth, thinking: v7_bot_thinking, trial: v7_bot_trial, wants: v7_bot_wants }) }) });
Object.defineProperty(v6, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v6_bot_TIERS, choose: v6_bot_choose, spotWorth: v6_bot_spotWorth, thinking: v6_bot_thinking, trial: v6_bot_trial, wants: v6_bot_wants }) }) });
