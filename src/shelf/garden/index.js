// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules shelf for garden: each older version, frozen (src/shelf/index.js). Made by node tools/manifest.mjs --freeze.
// Each version also carries what was frozen beside its rules, as game.frozen: its bot, which plays an old game against
// bots (site/table.js), and any other module of the game's own, such as inch's live engine (site/inchlive.js).
import { shelve } from "../../core/match.js";
import { garden as v3 } from "./v3/rules.js";
import { garden as v2 } from "./v2/rules.js";
import { garden as v1 } from "./v1/rules.js";
import { BOOK as v3_bot_BOOK, TIERS as v3_bot_TIERS, choose as v3_bot_choose, explain as v3_bot_explain, gapOf as v3_bot_gapOf, hint as v3_bot_hint, openingOf as v3_bot_openingOf, thinking as v3_bot_thinking, value as v3_bot_value } from "./v3/bot.js";
import { BOOK as v2_bot_BOOK, TIERS as v2_bot_TIERS, choose as v2_bot_choose, explain as v2_bot_explain, gapOf as v2_bot_gapOf, hint as v2_bot_hint, openingOf as v2_bot_openingOf, thinking as v2_bot_thinking, value as v2_bot_value } from "./v2/bot.js";
import { TIERS as v1_bot_TIERS, choose as v1_bot_choose, thinking as v1_bot_thinking, value as v1_bot_value } from "./v1/bot.js";

export const VERSIONS = shelve(v3, v2, v1);
Object.defineProperty(v3, "frozen", { value: Object.freeze({ bot: Object.freeze({ BOOK: v3_bot_BOOK, TIERS: v3_bot_TIERS, choose: v3_bot_choose, explain: v3_bot_explain, gapOf: v3_bot_gapOf, hint: v3_bot_hint, openingOf: v3_bot_openingOf, thinking: v3_bot_thinking, value: v3_bot_value }) }) });
Object.defineProperty(v2, "frozen", { value: Object.freeze({ bot: Object.freeze({ BOOK: v2_bot_BOOK, TIERS: v2_bot_TIERS, choose: v2_bot_choose, explain: v2_bot_explain, gapOf: v2_bot_gapOf, hint: v2_bot_hint, openingOf: v2_bot_openingOf, thinking: v2_bot_thinking, value: v2_bot_value }) }) });
Object.defineProperty(v1, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v1_bot_TIERS, choose: v1_bot_choose, thinking: v1_bot_thinking, value: v1_bot_value }) }) });
