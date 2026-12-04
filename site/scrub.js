// SPDX-License-Identifier: AGPL-3.0-or-later
// Anything shaped like an AI key, taken out of a text. Its own small module so a page that only needs this
// (site/carry.js, on every table game) does not carry the whole AI desk; site/ai.js gives it on as its own scrub().

/** A text with the key, and anything shaped like a key, taken out: for every message shown. */
export const scrub = (text, key = "") => (key.length > 3 ? String(text).split(key).join("[your key]") : String(text)).replace(/\b(?:sk|gsk|csk|xai|AIza)[-_A-Za-z0-9*.]{10,}/g, "[a key]");
