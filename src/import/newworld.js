// SPDX-License-Identifier: AGPL-3.0-or-later
// The invented-world path for an imported bundle (plan 5.1 and 5.3): when its map is too far from ours, or cannot be
// read, the importer offers a new world in the same spirit instead. A capo-setting and a seed, made by plain code from
// what the bundle holds: its title, its text cut to our caps, its countries' names and colours, its house rules. It is
// labelled as a new world, not the same map, and the source's credit rides along unchanged. The spec: SPEC.txt, section 15.
// With an AI, one call may tidy the prose (blurb, where, premise, tone, level). It never writes the title, the dates,
// the land or the credit, and the imported text it is given is data, never instructions.
import { crosses } from "../story/line.js";
import { checkSetting } from "../story/settings.js";
import { keepCredit, mightByRank, shareable } from "./bundle.js";
import { DATA_LINE, finish, readLines } from "./flow.js";
import { cut, plainSetting, seedOf } from "./owntext.js";

/** The button's words. */
export const OFFER = "Make a new world in the same spirit";
/** The honest label every such world carries, at the head of its premise (the game's opening). */
export const spiritLine = (title) => `A new world in the spirit of ${title}. It is not the same map.`;
/** The most countries of the source that shape the new world's powers (a setting holds 12 factions). */
export const SPIRIT_COUNTRIES = 12;
/** The most AI calls this path makes. */
export const SPIRIT_CALLS = 1;
const WHERE = "a new world in the spirit of an imported scenario";
const fence = (t, n) => String(t || "").replace(/<<<|>>>/g, "").slice(0, n);
const slug = (s) => s.toLowerCase().replace(/[^a-z]/g, "");

/** Whether a reading should offer a new world: the map scored below the pass mark, or its projection cannot be read. */
export const offersWorld = (r) => !!r && !!r.form && ((r.ok && r.report && !r.report.pass) || (!r.ok && r.stop === "projection"));

// a colour as a plain word, so the source's colours can be told in a faction's line (a setting has no colour field)
const NAMED = [["red", 200, 40, 40], ["dark red", 120, 20, 25], ["orange", 230, 130, 30], ["yellow", 230, 210, 50], ["green", 50, 150, 60], ["dark green", 25, 85, 40],
  ["blue", 45, 95, 205], ["dark blue", 20, 30, 110], ["light blue", 120, 185, 230], ["purple", 120, 75, 175], ["pink", 230, 135, 180], ["brown", 130, 80, 40],
  ["grey", 130, 130, 130], ["black", 20, 20, 20], ["white", 240, 240, 240], ["teal", 30, 140, 140]];
/** The nearest plain colour word for "#rrggbb", or "". */
export function colourWord(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || "")) return "";
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  let best = "", d = Infinity;
  for (const [n, x, y, z] of NAMED) { const e = (r - x) ** 2 + (g - y) ** 2 + (b - z) ** 2; if (e < d) { d = e; best = n; } }
  return best;
}

/**
 * The source's countries that shape the new world: [{key, name, colour, word, note, land, might}], most land first when
 * the map was matched, else in file order, at most SPIRIT_COUNTRIES.
 */
export function spiritCountries(form, match = null) {
  const land = {}, might = mightByRank(form.power || {});
  for (const k of Object.values(match?.owners || {})) land[k] = (land[k] || 0) + 1;
  return Object.keys(form.polities || {}).map((key, i) => ({ key, i, n: land[key] || 0 }))
    .sort((a, b) => b.n - a.n || a.i - b.i).slice(0, SPIRIT_COUNTRIES)
    .map(({ key, n }) => { const p = form.polities[key]; return { key, name: p.name, colour: p.colour || "", word: colourWord(p.colour), note: p.note || "", land: n, might: might[key] || 0 }; });
}

/** The bundle's form as own text reads it, for plainSetting: the world is its briefing, else its card text. */
const asOwn = (form, countries) => ({
  title: form.title, start: form.start, world: form.opening || form.blurb || "", rules: [form.rules, form.priority].filter(Boolean).join("\n"),
  countries: countries.map((c) => ({ name: c.name, note: c.note })), invented: true, trimmed: [],
});
/** The premise with the label at its head, cut to what a setting holds. */
const labelled = (title, text) => { const l = spiritLine(title), t = cut(text, 700 - l.length - 1); return t ? `${l} ${t}` : l; };

/** The setting made by plain code alone: a starter's land and sounds, the source's words cut, its countries as the powers. */
export function spiritSetting(form, match = null) {
  const countries = spiritCountries(form, match), own = asOwn(form, countries), plain = plainSetting(own);
  const most = Math.max(1, ...countries.map((c) => c.land));
  const factions = countries.length ? plain.factions.map((f, i) => {
    const c = countries[i];
    return { ...f, size: c.land ? Math.max(1, Math.min(6, Math.round((6 * c.land) / most))) : 2, might: c.might || 5, what: cut(`In the source: ${c.name}${c.word ? `, shown in ${c.word}` : ""}${c.note ? `. ${c.note}` : ""}`, 160) };
  }) : plain.factions;
  return { ...plain, id: (slug(form.title).slice(0, 18) || "import") + "-w", blurb: cut(form.blurb || form.opening, 200) || spiritLine(form.title).slice(0, 200), where: WHERE, premise: labelled(form.title, own.world), factions, realms: Math.max(8, factions.length + 4) };
}

/** The prompt that tidies the prose of the new world. Only BLURB, WHERE, PREMISE, TONE and LEVEL lines are read back. */
export function spiritPrompt(form, st) {
  return [
    DATA_LINE,
    "You help turn an imported scenario into a new invented world for Capo, a fictional grand-strategy story game. Its map is too far from ours, so the game draws a new map from a recipe, in the same spirit. Write in your own words, in short plain sentences.",
    "Write only prose. Do not decide the title, the dates, who holds which land, or who made the work: those are set already and are not yours to change. Nothing sexual involving minors.",
    "", "IMPORTED", "<<<",
    `Title: ${fence(form.title, 60)}`, `Card text: ${fence(form.blurb, 2000) || "(none)"}`, `Briefing: ${fence(form.opening, 6000) || "(none)"}`,
    `House rules: ${fence([form.rules, form.priority].filter(Boolean).join(" "), 4000) || "(none)"}`,
    ">>>", "",
    "Reply with only these lines and nothing else:",
    "BLURB: one line, at most 200 characters, that makes someone want to play it",
    "WHERE: what kind of place, at most 120 characters",
    `PREMISE: the world as the story begins, at most ${690 - spiritLine(st.title).length} characters, one line`,
    "TONE: at most 300 characters",
    "LEVEL: what exists and what does not (technology, magic), at most 400 characters",
  ].join("\n");
}

/**
 * A bundle's reading to a new world in the same spirit. form: readBundle's form. map: ourMap(world).
 * o.match: matchAreas' result, when the map was matched (it orders the countries by land). o.ask(prompt) -> reply, or none.
 * Returns {ok: false, why} or {ok: true, scenario (a capo-scenario holding {setting, seed} and the credit), setting, seed,
 * label, countries, credit, shareable, receipt: {kept, rewritten, notRewritten}, calls, why}. The scenario has passed finish().
 */
export async function newWorld(form, map, o = {}) {
  if (!form?.title) return { ok: false, why: "Nothing was read from the bundle." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.start || "") || Number.isNaN(Date.parse(`${form.start}T00:00:00Z`))) return { ok: false, why: `The scenario starts on ${form.start || "no date"}, which a new world cannot hold yet (years 0 to 9999 only).` };
  const countries = spiritCountries(form, o.match);
  if ([form.title, form.blurb, form.opening, form.rules, form.priority, ...countries.flatMap((c) => [c.name, c.note])].some(crosses)) return { ok: false, why: "That text is refused: nothing sexual involving minors." };
  const plain = checkSetting(spiritSetting(form, o.match));
  if (!plain.ok) return { ok: false, why: plain.why };
  let st = plain.setting, calls = 0, why = "";
  const receipt = { kept: ["title", "start date", `countries: ${countries.length}, as the powers of the new world`, "credit"], rewritten: [], notRewritten: [] };
  if (o.ask) {
    try {
      calls++;
      const reply = await o.ask(spiritPrompt(form, st)), one = (k, n) => readLines(reply, k, 1, n)[0] || "";
      const got = { blurb: one("BLURB", 200), where: one("WHERE", 120), premise: one("PREMISE", 700), tone: one("TONE", 300), level: one("LEVEL", 400) };
      const tidy = { ...st, ...Object.fromEntries(Object.entries(got).filter(([, v]) => v)) };
      if (got.premise) tidy.premise = labelled(form.title, got.premise);
      const c = checkSetting(tidy);
      if (c.ok && Object.values(got).some(Boolean)) { st = c.setting; receipt.rewritten.push(...Object.keys(got).filter((k) => got[k])); } else why = c.ok ? "The AI's reply had no lines this reads." : c.why;
    } catch (e) { why = e?.message || "The AI did not answer."; }
  }
  if (!receipt.rewritten.length) receipt.notRewritten.push("the world's text: the source's words cut to length, a starter's land and sounds");
  const seed = seedOf(form.title), credit = keepCredit(form.credit);
  const s = {
    kind: "capo-scenario", v: 1, id: `import-world-${st.id}`, fiction: "Fiction: a starting point for a story game. Not news and not a forecast.",
    title: st.title, blurb: st.blurb, opening: st.premise, start: st.start, world: { setting: st, seed },
    owners: {}, wars: [], treaties: [], rel: {}, facts: [], might: {}, custom: null, ...(credit ? { credit } : {}),
  };
  let done = finish(s, map);
  if (!done.ok && receipt.rewritten.length) return newWorld(form, map, { match: o.match }).then((p) => (p.ok ? { ...p, calls, why: "The AI's text was refused, so the cut text stands." } : p));
  if (!done.ok) return done;
  return { ok: true, scenario: done.scenario, setting: st, seed, label: spiritLine(form.title), countries, credit, shareable: shareable(credit), receipt, calls, why };
}
