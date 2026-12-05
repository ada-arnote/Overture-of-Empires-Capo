// SPDX-License-Identifier: AGPL-3.0-or-later
// The era voice (plan 2.4, started in phase 1): what the no-AI story calls things in a world's era and setting.
// A profile is chosen from the scenario's year by the eras the map's models already use (src/map/figures.js:
// ancient, medieval, early, industrial, modern), or "fable" for an invented world. It gives the words for the
// council's seats and the "interior" seat after "your", for money and the state, the kind of news and four news
// sources by stance (as beats.js papers() gives today's four papers), a few street lines, and a list of words that
// must not appear in that era's text ("cartoonists" and "The National Gazette" have no place in 912).
// A scenario may override any part with a `voice` block of its own. Words only: nothing here is kept in state, so
// nothing here changes the story rules. Not yet read by the cards, the gazette or the prompt; that is phase 2.
import { hash32 } from "./line.js";
import { eraOf } from "../map/figures.js";

export const ERAS = ["ancient", "medieval", "early", "industrial", "modern", "fable"];

// news sources by stance, as papers() orders them: [close to the government, against it, for trade, foreign]
const PROFILES = {
  ancient: {
    seats: { war: "General", treasury: "Keeper of the stores", foreign: "Envoy", home: "Keeper of the peace", outsider: "Outside voice" }, home: "keeper of the peace",
    money: { purse: "the stores", state: "the royal stores", spend: "the levy" }, news: "the heralds",
    sources: [["the palace heralds", "the royal scribes", "the temple steps"], ["the street talk", "the poets' songs", "the grumbling at the wells"], ["the caravan masters", "the market talk", "the harbour talk"], ["the envoys' reports", "travellers' tales", "the talk of foreign traders"]],
    street: ["The price of grain is all anyone talks of at the market.", "The wells are crowded, and so is the gossip."],
    forbid: ["department", "budget", "cartoonist", "minister", "parliament", "railway", "radio", "newspaper", "gazette", "telegraph", "bank", "police", "election", "press", "factory"],
  },
  medieval: {
    seats: { war: "Marshal", treasury: "Treasurer", foreign: "Envoy", home: "Steward", outsider: "Outside voice" }, home: "steward",
    money: { purse: "the purse", state: "the treasury", spend: "the rolls" }, news: "the criers",
    sources: [["the court's criers", "the royal proclamations", "the chancery's letters"], ["the tavern talk", "the friars' sermons", "the songs of the road"], ["the merchants' guild", "the market cross", "the fair at the crossroads"], ["the envoys' letters", "pilgrims' tales", "the talk of foreign merchants"]],
    street: ["The talk at the market cross is of bread and weather.", "The taverns are full, and so are the rumours."],
    forbid: ["department", "budget", "cartoonist", "minister", "parliament", "railway", "radio", "newspaper", "gazette", "telegraph", "police", "election", "press", "factory", "bureaucra"],
  },
  early: {
    seats: { war: "Marshal", treasury: "Treasurer", foreign: "Envoy", home: "Chancellor", outsider: "Outside voice" }, home: "chancellor",
    money: { purse: "the purse", state: "the exchequer", spend: "the accounts" }, news: "the broadsheets",
    sources: [["the Court Gazette", "the Royal Intelligencer", "the Official Bulletin"], ["the pamphleteers", "the Free Broadsheet", "the coffee-house sheets"], ["the Merchants' Advertiser", "the Exchange Sheet", "the Shipping List"], ["the Foreign Letters", "the Packet News", "the Courier from Abroad"]],
    street: ["The coffee houses argue about it from morning to night.", "The broadsheets are sold out by noon."],
    forbid: ["cartoonist", "railway", "radio", "telegraph", "television", "airport", "internet", "budget office"],
  },
  industrial: {
    seats: { war: "Marshal", treasury: "Treasurer", foreign: "Envoy", home: "Interior", outsider: "Outside voice" }, home: "interior minister",
    money: { purse: "the treasury", state: "the treasury", spend: "the budget" }, news: "the papers",
    sources: [["the State Gazette", "the Official Journal", "the Government Herald"], ["the Daily Tribune", "the Evening Courier", "the Free Press"], ["the Commercial Ledger", "the Exchange", "the Merchant"], ["the Foreign Dispatch", "the Telegraph Abroad", "the World Observer"]],
    street: ["The papers are sold out by noon.", "The cafés talk of nothing else."],
    forbid: ["television", "internet", "airport", "social media", "satellite"],
  },
  modern: {
    seats: { war: "Marshal", treasury: "Treasurer", foreign: "Envoy", home: "Interior", outsider: "Outside voice" }, home: "interior minister",
    money: { purse: "the treasury", state: "the treasury", spend: "the budget" }, news: "the papers",
    sources: [["the National Gazette", "the State Herald", "the Official Journal"], ["the Free Press", "the Daily Tribune", "the Evening Courier"], ["the Exchange", "the Commercial Ledger", "the Merchant"], ["the Overseas Dispatch", "the Foreign Wire", "the World Observer"]],
    street: ["The cafés talk of nothing else.", "It is all over the evening news."],
    forbid: [],
  },
  // an invented world: no year to read, so words that fit any age before the machine
  fable: {
    seats: { war: "Marshal", treasury: "Treasurer", foreign: "Envoy", home: "Steward", outsider: "Outside voice" }, home: "steward",
    money: { purse: "the purse", state: "the treasury", spend: "the rolls" }, news: "the criers",
    sources: [["the court's criers", "the heralds", "the proclamations"], ["the tavern talk", "the wandering singers", "the talk on the road"], ["the merchants' hall", "the market talk", "the harbour talk"], ["the envoys' letters", "travellers' tales", "the talk of strangers"]],
    street: ["The market talks of nothing else.", "The taverns are full, and so are the rumours."],
    forbid: ["department", "budget", "cartoonist", "minister", "parliament", "railway", "radio", "newspaper", "telegraph", "police", "election", "factory"],
  },
};

const year = (date) => Number(String(date || "").slice(0, 4)) || 2026;

/**
 * The voice of a world: its era's profile, with a scenario's `voice` block over it. date: the game's date (YYYY-MM-DD);
 * invented: an invented world (the fable profile); over: a scenario's voice block, any of {seats, home, money, news,
 * sources, street, forbid}, where sources replaces only the stances it gives.
 */
export function voiceFor(date, { invented = false, over = null } = {}) {
  const era = invented ? "fable" : eraOf(year(date)), base = PROFILES[era];
  if (!over || typeof over !== "object") return { era, ...base };
  const sources = base.sources.map((list, i) => (Array.isArray(over.sources?.[i]) && over.sources[i].length ? over.sources[i].map(String) : list));
  return { era, ...base, ...over, seats: { ...base.seats, ...(over.seats || {}) }, money: { ...base.money, ...(over.money || {}) }, sources, forbid: Array.isArray(over.forbid) ? over.forbid.map(String) : base.forbid };
}

/** The four news sources of a game, by stance, drawn from the seed as papers() draws today's: [[name, stance] x4]. */
export function sourcesFor(seed, voice, foreignOf = "the country") {
  const stance = ["close to the government", "against the government", "for trade and a full treasury", `foreign, and wary of ${foreignOf}`];
  return voice.sources.map((list, i) => [list[hash32(seed, `paper:${i}`) % list.length], stance[i]]);
}

/** The words of a text a voice forbids, lower case, each once: [] when the text fits its era. */
export function outOfEra(voice, text) {
  const low = String(text || "").toLowerCase();
  return voice.forbid.filter((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(low));
}
