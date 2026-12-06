// SPDX-License-Identifier: AGPL-3.0-or-later
// Scenarios on the fan worlds (ruling 188 (3); ruling 33 as amended: listed in every beta build). Each world has one start for
// each era of its research (docs/plans/fanworlds/<world>.md) and a start of your own. An era is a short table of powers:
//   [code, name, "bloc+bloc.1", tier, "leader and aims", temper, aim]
// A power whose code begins with X is a country the scenario founds (its code is new to the map) and holds its blocs (src/story/fanblocs.js,
// cut by tools/fanscen.mjs; "rain.1" is the bloc's second region); any other code is a country the map already has, which may take blocs too. Every other
// region stays the land of its own that the map drew (the fan lands, minor states: ruling 188 (7)). Fiction: no start is a claim about anything.
import { BLOCS } from "./fanblocs.js";
import { FANWORLDS } from "./fanworlds.js";
import { NARUTO } from "./fan-naruto.js";
import { ONEPIECE } from "./fan-one-piece.js";
import { HXH } from "./fan-hxh.js";

/** Strength tiers S to D (docs/plans/fanworlds/README.md) as a country's might, 1 to 10. */
export const TIER = { S: 9, A: 7, B: 5, C: 3, D: 2 };
/** The badge on a start that is not from the manga or the series' main story: films, novels and speculation. */
export const BEYOND = "Beyond the manga";
const COLOURS = ["#b5651d", "#7a9e3f", "#3f8f8a", "#8f5fa8", "#c2783c", "#5a7fb8", "#a8a13f", "#b8577a", "#4f9a6b", "#9a6a4f", "#6f6fc0", "#c9933a", "#4a9ab0", "#a85f5f"];
const colourOf = (code) => COLOURS[[...code].reduce((t, c) => t * 31 + c.charCodeAt(0), 7) % COLOURS.length];
const ids = (world, spec) => String(spec || "").split("+").filter(Boolean).flatMap((t) => { const [k, i] = t.split("."), b = BLOCS[world]?.[k] || []; return i === undefined ? b : b[Number(i)] ? [b[Number(i)]] : []; });

/** One era as a scenario on a fan world. */
export function fanScenario(world, e) {
  const owners = {}, lands = {}, might = {}, tempers = {}, lines = [];
  for (const [code, name, spec, tier, lead, temper, aim] of e.powers) {
    for (const id of ids(world, spec)) owners[id] = code;
    if (spec && code[0] === "X") lands[code] = { name, colour: colourOf(code), from: "", since: e.start };
    might[code] = TIER[tier] || 3; tempers[code] = [temper, aim];
    lines.push(`${name} (${tier}): ${lead}.`);
  }
  const facts = [{ text: `${FANWORLDS[world].title}: fiction in a fan-made world. Canon figures may die here by the rules. ${e.beyond ? "This start is from outside the main story." : ""}`.trim() }, ...(e.facts || []).map((text) => ({ text }))];
  for (let i = 0, row = ""; i <= lines.length; i++) { if (i < lines.length && (row + lines[i]).length < 380) { row += `${row ? " " : ""}${lines[i]}`; continue; } if (row) facts.push({ text: `Powers: ${row}` }); row = lines[i] || ""; }
  const pair = (p) => p.split("|").sort().join("|");
  return {
    kind: `fan-${world}`, v: 1, id: e.id, title: e.title, blurb: e.blurb, opening: e.opening, start: e.start, owners, lands, world: { map: world }, custom: null,
    wars: (e.war || []).map((p) => ({ pair: pair(p), since: e.start })), treaties: (e.pact || []).map((p) => ({ pair: pair(p), kind: "alliance", since: e.start })),
    rel: Object.fromEntries((e.rel || []).map(([p, n]) => [pair(p), n])), facts: facts.slice(0, 20), might, tempers, ...(e.beyond ? { tag: BEYOND } : {}),
  };
}

/** A world's starts: one for each era, then a start of your own, which opens on the blend of the eras the world's notes call for. */
function startsOf(world, eras, own) {
  const list = eras.map((e) => fanScenario(world, e));
  const blend = eras.find((e) => e.id === own.blend);
  return [...list, fanScenario(world, { ...blend, id: `${world}-own`, title: own.title, start: own.start || blend.start, blurb: own.blurb, opening: own.opening, beyond: false, facts: own.facts || [] })];
}

export const FANSCEN = [...startsOf("naruto", NARUTO.eras, NARUTO.own), ...startsOf("one-piece", ONEPIECE.eras, ONEPIECE.own), ...startsOf("hxh", HXH.eras, HXH.own)];
