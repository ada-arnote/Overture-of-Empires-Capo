// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules shelf for banners: each older version, frozen (src/shelf/index.js). Made by node tools/manifest.mjs --freeze.
// Each version also carries what was frozen beside its rules, as game.frozen: its bot, which plays an old game against
// bots (site/table.js), and any other module of the game's own, such as inch's live engine (site/inchlive.js).
import { shelve } from "../../core/match.js";
import { banners as v14 } from "./v14/rules.js";
import { banners as v13 } from "./v13/rules.js";
import { banners as v12 } from "./v12/rules.js";
import { banners as v11 } from "./v11/rules.js";
import { banners as v10 } from "./v10/rules.js";
import { banners as v9 } from "./v9/rules.js";
import { banners as v8 } from "./v8/rules.js";
import { TIERS as v14_bot_TIERS, choose as v14_bot_choose, cool as v14_bot_cool, spared as v14_bot_spared, thinking as v14_bot_thinking, worth as v14_bot_worth } from "./v14/bot.js";
import { LEAD as v14_lead_LEAD, besideOf as v14_lead_besideOf, leaderOf as v14_lead_leaderOf } from "./v14/lead.js";
import { TIERS as v13_bot_TIERS, choose as v13_bot_choose, cool as v13_bot_cool, spared as v13_bot_spared, thinking as v13_bot_thinking, worth as v13_bot_worth } from "./v13/bot.js";
import { LEAD as v13_lead_LEAD, besideOf as v13_lead_besideOf, leaderOf as v13_lead_leaderOf } from "./v13/lead.js";
import { TIERS as v12_bot_TIERS, choose as v12_bot_choose, cool as v12_bot_cool, spared as v12_bot_spared, thinking as v12_bot_thinking, worth as v12_bot_worth } from "./v12/bot.js";
import { LEAD as v12_lead_LEAD, besideOf as v12_lead_besideOf, leaderOf as v12_lead_leaderOf } from "./v12/lead.js";
import { TIERS as v11_bot_TIERS, choose as v11_bot_choose, cool as v11_bot_cool, spared as v11_bot_spared, thinking as v11_bot_thinking, worth as v11_bot_worth } from "./v11/bot.js";
import { LEAD as v11_lead_LEAD, besideOf as v11_lead_besideOf, leaderOf as v11_lead_leaderOf } from "./v11/lead.js";
import { TIERS as v10_bot_TIERS, choose as v10_bot_choose, cool as v10_bot_cool, spared as v10_bot_spared, thinking as v10_bot_thinking, worth as v10_bot_worth } from "./v10/bot.js";
import { LEAD as v10_lead_LEAD, besideOf as v10_lead_besideOf, leaderOf as v10_lead_leaderOf } from "./v10/lead.js";
import { TIERS as v9_bot_TIERS, choose as v9_bot_choose, thinking as v9_bot_thinking, worth as v9_bot_worth } from "./v9/bot.js";
import { TIERS as v8_bot_TIERS, choose as v8_bot_choose, thinking as v8_bot_thinking, worth as v8_bot_worth } from "./v8/bot.js";

export const VERSIONS = shelve(v14, v13, v12, v11, v10, v9, v8);
Object.defineProperty(v14, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v14_bot_TIERS, choose: v14_bot_choose, cool: v14_bot_cool, spared: v14_bot_spared, thinking: v14_bot_thinking, worth: v14_bot_worth }), lead: Object.freeze({ LEAD: v14_lead_LEAD, besideOf: v14_lead_besideOf, leaderOf: v14_lead_leaderOf }) }) });
Object.defineProperty(v13, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v13_bot_TIERS, choose: v13_bot_choose, cool: v13_bot_cool, spared: v13_bot_spared, thinking: v13_bot_thinking, worth: v13_bot_worth }), lead: Object.freeze({ LEAD: v13_lead_LEAD, besideOf: v13_lead_besideOf, leaderOf: v13_lead_leaderOf }) }) });
Object.defineProperty(v12, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v12_bot_TIERS, choose: v12_bot_choose, cool: v12_bot_cool, spared: v12_bot_spared, thinking: v12_bot_thinking, worth: v12_bot_worth }), lead: Object.freeze({ LEAD: v12_lead_LEAD, besideOf: v12_lead_besideOf, leaderOf: v12_lead_leaderOf }) }) });
Object.defineProperty(v11, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v11_bot_TIERS, choose: v11_bot_choose, cool: v11_bot_cool, spared: v11_bot_spared, thinking: v11_bot_thinking, worth: v11_bot_worth }), lead: Object.freeze({ LEAD: v11_lead_LEAD, besideOf: v11_lead_besideOf, leaderOf: v11_lead_leaderOf }) }) });
Object.defineProperty(v10, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v10_bot_TIERS, choose: v10_bot_choose, cool: v10_bot_cool, spared: v10_bot_spared, thinking: v10_bot_thinking, worth: v10_bot_worth }), lead: Object.freeze({ LEAD: v10_lead_LEAD, besideOf: v10_lead_besideOf, leaderOf: v10_lead_leaderOf }) }) });
Object.defineProperty(v9, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v9_bot_TIERS, choose: v9_bot_choose, thinking: v9_bot_thinking, worth: v9_bot_worth }) }) });
Object.defineProperty(v8, "frozen", { value: Object.freeze({ bot: Object.freeze({ TIERS: v8_bot_TIERS, choose: v8_bot_choose, thinking: v8_bot_thinking, worth: v8_bot_worth }) }) });
