// SPDX-License-Identifier: AGPL-3.0-or-later
// A country's answer by the rules, in plain words for the player (beta-1 review: "relations neutral 0: 0, needing 0").
// The rules give an answer as a sum of parts, [label, value]; the sum stays in `why`, for the Ledger's Why and the AI.
// Here the parts become reasons for and against, with names for codes and no numbers but small counts in words:
// "Ukraine would refuse a defence treaty: relations are only cool, and Poland already gives three pledges."
// Nothing here decides anything.

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** A small count in words: 3 gives "three"; past ten, the figure. */
export const count = (n) => WORDS[n] ?? String(n);
/** "a", "a and b", "a, b and c". */
export const listWords = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/**
 * One part of an answer as a reason, or "" when it says nothing to the player. asker: the country that asks (named);
 * name(code) names a country. Unknown labels pass through with any code named.
 */
export function reason(label, n, asker, name) {
  const named = (t) => String(t).replace(/\b[A-Z]{3}\b/g, (c) => name(c) || c);
  let m;
  if ((m = /^relations (\w+)$/.exec(label))) return n < 0 ? `relations are ${m[1]}` : n > 0 ? `relations are ${m[1]}` : "";
  if ((m = /^might (\d+) against (\d+)$/.exec(label))) return n > 0 ? `${asker} is the stronger` : n < 0 ? `${asker} is the weaker` : "";
  if ((m = /^weary of war (\d+) of (\d+)$/.exec(label))) return Number(m[1]) >= Number(m[2]) ? "it is worn out by the war" : "it is growing weary of the war";
  if ((m = /^it is (\d+) ahead and keeps what it took$/.exec(label))) return "it is ahead, and would keep what it took";
  if ((m = /^it is (\d+) behind and losing land$/.exec(label))) return "it is losing land";
  if ((m = /^(\d+) pledges already given$/.exec(label))) return `${asker} already gives ${count(Number(m[1]))} pledges of defence`;
  if ((m = /^a treaty with its enemy ([A-Z]{3})$/.exec(label))) return `${asker} is bound by treaty to ${name(m[1])}, its enemy`;
  if ((m = /^a war with its partner ([A-Z]{3})$/.exec(label))) return `${asker} is at war with ${name(m[1])}, its partner`;
  if ((m = /^a treaty ended in (\d{4})$/.exec(label))) return `${asker} broke a treaty in ${m[1]}, and is remembered for it`;
  if (label === "a much stronger partner") return `${asker} is much the stronger`;
  if (label === "a much weaker partner") return `${asker} is much the weaker`;
  if (label === "a shared enemy") return "they share an enemy";
  if (label === "the ink still wet on their last treaty") return "their last treaty is not a year old";
  if (label === "another war to fight") return "it has another war to fight";
  if ((m = /^(in revolt|shaken) at home$/.exec(label))) return `it is ${m[1]} at home`;
  if ((m = /^its treasury (\w+)$/.exec(label))) return `its treasury is ${m[1]}`;
  if ((m = /^(.+) beside both and stronger than both$/.exec(label))) return `they both fear ${m[1]}`;
  return named(label);
}

/**
 * An answer in a sentence. ans: { ok, parts }; who: the country answering (named); what: what is asked ("a trade treaty",
 * "peace", or with verb a deed: "pay a yearly tribute"); asker: the country asking (named); name(code) names a country; none: what a
 * refusal with no reason against says; short leaves out what is asked, for a line beside the order itself.
 */
export function answerWords(ans, { who, what, asker, name = (c) => c, verb = false, none = "it has no reason yet to say yes", short = false }) {
  const parts = ans?.parts || [], pros = [], cons = [];
  for (const [label, n] of parts) { const r = reason(label, n, asker, name); if (r) (n >= 0 ? pros : cons).push(r); }
  const rel = parts.find(([l]) => /^relations /.test(l));
  if (rel && !rel[1]) (ans.ok ? pros : cons).push(ans.ok ? `relations are ${rel[0].slice(10)}, and that is enough` : `relations are only ${rel[0].slice(10)}`);
  if (short) what = ""; // beside the order itself, what is asked goes without saying: "Chile would agree: relations are warm."
  if (ans?.ok) return `${cap(who)} would agree${what ? ` to ${what}` : ""}${pros.length ? `: ${listWords(pros)}` : ""}${cons.length ? `, though ${listWords(cons)}` : ""}.`;
  return `${cap(who)} would refuse${what ? ` ${verb ? "to " : ""}${what}` : ""}${cons.length ? `: ${listWords(cons)}` : `: ${none}`}${pros.length ? `, though ${listWords(pros)}` : ""}.`;
}

/** An order's text as the player reads it: the codes the AI needs taken out. "Propose a trade treaty to Chile (CHL)." gives "Propose a trade treaty to Chile." */
export const shownText = (t) => String(t || "").replace(/ \((?:[A-Z]{3}|[A-Z]{3}-\d+)\)/g, "");
