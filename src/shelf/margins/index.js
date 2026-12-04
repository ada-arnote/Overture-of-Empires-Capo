// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules shelf for margins: each older version, frozen (src/shelf/index.js). Made by node tools/manifest.mjs --freeze.
// Each version also carries what was frozen beside its rules, as game.frozen: its bot, which plays an old game against
// bots (site/table.js), and any other module of the game's own, such as inch's live engine (site/inchlive.js).
import { shelve } from "../../core/match.js";
import { margins as v2 } from "./v2/rules.js";
import { TIERS as v2_bot_TIERS, accepts as v2_bot_accepts, characterOf as v2_bot_characterOf, choose as v2_bot_choose, plan as v2_bot_plan, record as v2_bot_record, sheetOf as v2_bot_sheetOf, talkOf as v2_bot_talkOf, thinking as v2_bot_thinking, threats as v2_bot_threats, victimOf as v2_bot_victimOf } from "./v2/bot.js";

export const VERSIONS = shelve(v2);
Object.defineProperty(v2, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v2_bot_TIERS, accepts: v2_bot_accepts, characterOf: v2_bot_characterOf, choose: v2_bot_choose, plan: v2_bot_plan, record: v2_bot_record, sheetOf: v2_bot_sheetOf, talkOf: v2_bot_talkOf, thinking: v2_bot_thinking, threats: v2_bot_threats, victimOf: v2_bot_victimOf }) }) });
