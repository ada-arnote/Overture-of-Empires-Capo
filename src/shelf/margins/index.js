// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules shelf for margins: each older version, frozen (src/shelf/index.js). Made by node tools/manifest.mjs --freeze.
// Each version also carries what was frozen beside its rules, as game.frozen: its bot, which plays an old game against
// bots (site/table.js), and any other module of the game's own, such as inch's live engine (site/inchlive.js).
import { shelve } from "../../core/match.js";
import { margins as v5 } from "./v5/rules.js";
import { margins as v4 } from "./v4/rules.js";
import { margins as v3 } from "./v3/rules.js";
import { margins as v2 } from "./v2/rules.js";
import { STILL as v5_bot_STILL, TIERS as v5_bot_TIERS, TIRED as v5_bot_TIRED, accepts as v5_bot_accepts, characterOf as v5_bot_characterOf, choose as v5_bot_choose, plan as v5_bot_plan, planUnits as v5_bot_planUnits, record as v5_bot_record, sheetOf as v5_bot_sheetOf, talkOf as v5_bot_talkOf, thinking as v5_bot_thinking, threats as v5_bot_threats, victimOf as v5_bot_victimOf, wantsDraw as v5_bot_wantsDraw } from "./v5/bot.js";
import { TIERS as v4_bot_TIERS, accepts as v4_bot_accepts, characterOf as v4_bot_characterOf, choose as v4_bot_choose, plan as v4_bot_plan, planUnits as v4_bot_planUnits, record as v4_bot_record, sheetOf as v4_bot_sheetOf, talkOf as v4_bot_talkOf, thinking as v4_bot_thinking, threats as v4_bot_threats, victimOf as v4_bot_victimOf } from "./v4/bot.js";
import { TIERS as v3_bot_TIERS, accepts as v3_bot_accepts, characterOf as v3_bot_characterOf, choose as v3_bot_choose, plan as v3_bot_plan, record as v3_bot_record, sheetOf as v3_bot_sheetOf, talkOf as v3_bot_talkOf, thinking as v3_bot_thinking, threats as v3_bot_threats, victimOf as v3_bot_victimOf } from "./v3/bot.js";
import { TIERS as v2_bot_TIERS, accepts as v2_bot_accepts, characterOf as v2_bot_characterOf, choose as v2_bot_choose, plan as v2_bot_plan, record as v2_bot_record, sheetOf as v2_bot_sheetOf, talkOf as v2_bot_talkOf, thinking as v2_bot_thinking, threats as v2_bot_threats, victimOf as v2_bot_victimOf } from "./v2/bot.js";

export const VERSIONS = shelve(v5, v4, v3, v2);
Object.defineProperty(v5, "frozen", { value: Object.freeze({ bot: Object.freeze({ STILL: v5_bot_STILL, TIERS: v5_bot_TIERS, TIRED: v5_bot_TIRED, accepts: v5_bot_accepts, characterOf: v5_bot_characterOf, choose: v5_bot_choose, plan: v5_bot_plan, planUnits: v5_bot_planUnits, record: v5_bot_record, sheetOf: v5_bot_sheetOf, talkOf: v5_bot_talkOf, thinking: v5_bot_thinking, threats: v5_bot_threats, victimOf: v5_bot_victimOf, wantsDraw: v5_bot_wantsDraw }) }) });
Object.defineProperty(v4, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v4_bot_TIERS, accepts: v4_bot_accepts, characterOf: v4_bot_characterOf, choose: v4_bot_choose, plan: v4_bot_plan, planUnits: v4_bot_planUnits, record: v4_bot_record, sheetOf: v4_bot_sheetOf, talkOf: v4_bot_talkOf, thinking: v4_bot_thinking, threats: v4_bot_threats, victimOf: v4_bot_victimOf }) }) });
Object.defineProperty(v3, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v3_bot_TIERS, accepts: v3_bot_accepts, characterOf: v3_bot_characterOf, choose: v3_bot_choose, plan: v3_bot_plan, record: v3_bot_record, sheetOf: v3_bot_sheetOf, talkOf: v3_bot_talkOf, thinking: v3_bot_thinking, threats: v3_bot_threats, victimOf: v3_bot_victimOf }) }) });
Object.defineProperty(v2, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v2_bot_TIERS, accepts: v2_bot_accepts, characterOf: v2_bot_characterOf, choose: v2_bot_choose, plan: v2_bot_plan, record: v2_bot_record, sheetOf: v2_bot_sheetOf, talkOf: v2_bot_talkOf, thinking: v2_bot_thinking, threats: v2_bot_threats, victimOf: v2_bot_victimOf }) }) });
