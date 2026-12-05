// SPDX-License-Identifier: AGPL-3.0-or-later
// The story record's shared reader (plan 2.3, ruling 183 (3)): a line is read clause by clause, so a word that clears a
// line clears it only where it stands. people.js (dead names) and promises.js (war between pact partners) use the
// clauses; the third check, "states", is here: a narrator's line that tells a war as ended or a treaty as signed
// between two named countries, or held land as annexed, when the record says otherwise and no MOVE in the reply
// proposes it.
// Matching stays on codes, names the game holds and fixed word lists, never on meaning (coda-ledger.md section 4).

/** A line split into clauses: at full stops, question and exclamation marks, semicolons, and "but" or "yet". */
export const clausesOf = (text) => String(text || "").split(/[.!?;]+\s*|,?\s+\b(?:but|yet)\b\s+/i).map((s) => s.trim()).filter(Boolean);

/** The acting verbs: a dead name as the subject of one of these, with no memorial word between, is told as acting. */
export const ACTING = /^(?:say|says|said|saying|order|orders|ordered|ordering|sign|signs|signed|signing|lead|leads|led|leading|meet|meets|met|meeting|announce|announces|announced|announcing|declare|declares|declared|tell|tells|told|speak|speaks|spoke|visit|visits|visited|call|calls|called|demand|demands|demanded|promise|promises|promised|vow|vows|vowed|urge|urges|urged|warn|warns|warned|argue|argues|argued|insist|insists|insisted|write|writes|wrote|command|commands|commanded|address|addresses|addressed|travel|travels|travelled|traveled|arrive|arrives|arrived|decide|decides|decided|approve|approves|approved|reply|replies|replied|answer|answers|answered|deny|denies|denied|refuse|refuses|refused|accept|accepts|accepted|propose|proposes|proposed|plan|plans|planned|send|sends|sent|appoint|appoints|appointed|praise|praises|praised|blame|blames|blamed|negotiate|negotiates|negotiated)$/i;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// plan 2.3, from the two hundred good lines: "had warned" tells the past before the past, and "would have approved" a
// thing that did not happen. Neither tells the dead as acting now, so a word of these ends the look for an acting verb.
const TOLD = /^(?:had|would|could|might|should)$/i;
/**
 * Whether every mention of a name in a clause is not its subject: a possessive ("Ana Ruiz's office") or after "of"
 * ("the papers of Ana Ruiz"). A clause that names the dead only so is about what they left, not what they do.
 */
export function onlyObject(clause, name) {
  const re = new RegExp(`(^|[^\\p{L}])${esc(String(name).toLowerCase())}(?![\\p{L}])`, "gu"), low = clause.toLowerCase();
  let any = false;
  for (let m; (m = re.exec(low));) {
    any = true;
    const before = low.slice(0, m.index + m[1].length), after = low.slice(m.index + m[0].length);
    if (!/^['’]s\b/.test(after) && !/\bof\s+(?:the\s+)?$/.test(before)) return false;
  }
  return any;
}
/**
 * Whether, in one clause, a name is the subject of an acting verb: an acting word within the next three words after
 * the name, with no memorial word and no comma between. memory is the memorial-word test for one word.
 */
export function actsIn(clause, name, memory) {
  const re = new RegExp(`(^|[^\\p{L}])${esc(String(name).toLowerCase())}(?![\\p{L}])`, "gu"), low = clause.toLowerCase();
  for (let m; (m = re.exec(low));) {
    const after = low.slice(m.index + m[0].length);
    if (/^\s*[,(\u2014\u2013-]/.test(after) || /^['\u2019]s\b/.test(after)) continue; // an apposition ("Ana Ruiz, the late minister, ...") or a possessive ("Ana Ruiz's budget") is not the subject
    for (const w of after.split(/\s+/).filter(Boolean).slice(0, 3)) {
      const word = w.replace(/[^\p{L}']/gu, "");
      if (memory(word) || TOLD.test(word)) break;
      if (ACTING.test(word)) return true;
    }
  }
  return false;
}

// ---- check 3, "states" ----
const NOT = /\b(not|no|never|nor|neither|without|den(?:y|ies|ied)|refus\w*|rul\w* out|rumou?r\w*|fear\w*|hope\w*|would|could|might|may|talk(?:s|ed|ing)? (?:of|about)|consider\w*|propos\w*|offer\w*|seek\w*|sought|ask\w*|plan\w*|if|unless|whether|call\w* for|urg\w*)\b|n't\b/i;
const ENDED = /\b(made peace|make peace|makes peace|signed (?:an? |the )?(?:peace|armistice|ceasefire|cease-fire)|(?:peace|armistice|ceasefire|cease-fire) (?:was |is )?(?:signed|agreed|concluded)|end(?:s|ed)? (?:the|their|its) war|ending the war|war\b[^.;,]{0,40}\b(?:is|was) (?:over|at an end))\b/i;
const SIGNED = /\b(sign(?:s|ed)?|conclude[sd]?|seal(?:s|ed)?|form(?:s|ed)?)\s+(?:a|an|the|their)?\s*(?:new\s+|formal\s+|mutual\s+)?(treaty|alliance|defen[cs]e pact|defen[cs]e treaty|trade (?:treaty|deal|agreement)|pact)\b/i;
// held land told as annexed (story rules 13: a taken province is held, not owned, until peace)
const ANNEX = /\b(annex(?:es|ed|ing)?|annexation|incorporat(?:es|ed|ing)\b[^.;,]{0,40}\binto|(?:made|makes|making) (?:it |them )?(?:a |an )?(?:formal |lawful )?part of|absorb(?:s|ed|ing)?)\b/i;
const pairOf = (a, b) => [a, b].sort().join("|");
/**
 * The land the record holds but does not own, as [id, holder, owner]: g.held by province id, each [holder, month] or
 * { holder } (story rules 13, plan 1.2). The owner is the province's owner in g.owners, else the code it was born to.
 * A game under older rules has no g.held, and its captures are annexed at once: nothing is held, nothing is checked.
 */
export function heldOf(g) {
  const out = [];
  for (const [id, v] of Object.entries(g?.held && typeof g.held === "object" ? g.held : {})) {
    const holder = Array.isArray(v) ? v[0] : v && typeof v === "object" ? v.holder : v, owner = (g.owners || {})[id] || String(id).split("-")[0];
    if (typeof holder === "string" && holder && holder !== owner) out.push([id, holder, owner]);
  }
  return out;
}
/** Whether a clause names a country: its code, or its name at the start of a word (so "Chilean" names Chile). */
export function namesIn(s, c, nameOf) {
  if (new RegExp(`\\b${esc(c)}\\b`).test(s)) return true;
  const n = nameOf ? String(nameOf(c) || "") : "";
  if (n.length < 3 || n === c) return false;
  return new RegExp(`(^|[^\\p{L}])${esc(n.toLowerCase())}${n.length >= 4 ? "" : "(?![\\p{L}])"}`, "u").test(s.toLowerCase());
}
/** The countries the record may speak of: the player, those at war, in treaties and in pacts. */
const partiesOf = (g, text) => [...new Set([g.player, ...(g.wars || []).flatMap((w) => w.pair.split("|")), ...(g.treaties || []).flatMap((t) => t.pair.split("|")), ...(g.pacts || []).flatMap((p) => [p.a, p.b]),
  ...Object.keys(g.might || {}), ...Object.values(g.owners || {}), ...(String(text).match(/\b[A-Z]{3}\b/g) || [])].filter((c) => typeof c === "string" && /^[A-Z][A-Z0-9]{1,5}$/.test(c)))];

/**
 * Why a narrator's line tells a state the record does not hold, or "" when it does not. text is the line, at the
 * country an EVENT line is placed in ("" for a SUMMARY), moves the reply's MOVE lines as read, nameOf(code) a name.
 * Two states are read: a war told as ended (made peace, an armistice signed, the war over) between two countries the
 * record holds at war, with no PEACE move between them; and a treaty told as signed between two countries with no
 * treaty and no pact between them, and no TREATY or PACT move. A clause with a word that makes it a hope, a fear,
 * talk, an offer or a denial passes, and so does one that names a third country of the record. A third state (plan
 * 1.2's risk): held land told as annexed (annexes, incorporated into, made part of) when the clause names the holder
 * and the owner or the province (by id, or by its name from placeOf(id)), and no PEACE move between them is in the
 * reply. o.annex false leaves that one out (an IF line tells a capture, which story rules 13 make a holding).
 */
export function statesIn(g, text, at, moves = [], nameOf = null, placeOf = null, o = {}) {
  const parties = partiesOf(g, text), nm = (c) => (nameOf && nameOf(c)) || c, held = o.annex === false ? [] : heldOf(g);
  const moved = (a, b, verbs) => moves.some((m) => verbs.includes(m.verb) && ((m.country === a && m.target === b) || (m.country === b && m.target === a)));
  const placeIn = (clause, id) => new RegExp(`\\b${esc(id)}\\b`, "i").test(clause) || (() => { const n = String((placeOf && placeOf(id)) || ""); return n.length >= 4 && new RegExp(`(^|[^\\p{L}])${esc(n.toLowerCase())}(?![\\p{L}])`, "u").test(clause.toLowerCase()); })();
  for (const clause of clausesOf(text)) {
    if (NOT.test(clause)) continue;
    // held land told as annexed: the holder named (or the line placed in it) with the owner or the province itself
    if (held.length && ANNEX.test(clause)) for (const [id, holder, owner] of held) {
      if (!(at === holder || namesIn(clause, holder, nameOf))) continue;
      if (!(namesIn(clause, owner, nameOf) || placeIn(clause, id))) continue;
      if (moved(holder, owner, ["PEACE"])) continue;
      return `it says ${nm(holder)} annexed land of ${nm(owner)} it only holds; the rules have made no peace, and no move proposes one`;
    }
    const ended = ENDED.test(clause), signed = SIGNED.test(clause);
    if (!ended && !signed) continue;
    const named = parties.filter((c) => c === at || namesIn(clause, c, nameOf));
    if (named.length !== 2) continue; // a third country makes it another matter; one alone says nothing of a pair
    const [a, b] = named, k = pairOf(a, b);
    if (ended && (g.wars || []).some((w) => w.pair === k) && !moved(a, b, ["PEACE"])) return `it says the war between ${nm(a)} and ${nm(b)} is over; the rules hold it open, and no move proposes peace`;
    if (signed && !(g.wars || []).some((w) => w.pair === k) && !(g.treaties || []).some((t) => t.pair === k) && !(g.pacts || []).some((p) => pairOf(p.a, p.b) === k) && !moved(a, b, ["TREATY", "PACT"])) return `it says ${nm(a)} and ${nm(b)} signed a treaty; the rules hold none between them, and no move proposes one`;
  }
  return "";
}
