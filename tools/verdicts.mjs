// SPDX-License-Identifier: AGPL-3.0-or-later
// How the papers' verdicts on earlier answers fall over many games played by the rules alone (story rules 10, p68):
// node tools/verdicts.mjs [games] [turns]. Each game answers its cards by a choice drawn from its seed, on a small map.
import { closeTurn, newWorldGame } from "../src/story/turn.js";
import { answerCard, choicesOf } from "../src/story/events.js";
import { rulesCouncil } from "../src/story/lives.js";
import { seatsFor } from "../src/story/talk.js";
import { hash32 } from "../src/story/line.js";

const P = { "PER-1": { name: "Tacna", country: "PER" }, "PER-2": { name: "Lima", country: "PER" }, "PER-3": { name: "Cusco", country: "PER" }, "CHL-1": { name: "Arica", country: "CHL" }, "CHL-2": { name: "Iquique", country: "CHL" }, "BOL-1": { name: "La Paz", country: "BOL" }, "BOL-2": { name: "Oruro", country: "BOL" }, "BRA-1": { name: "Acre", country: "BRA" }, "BRA-2": { name: "Manaus", country: "BRA" } };
const NB = { "PER-1": ["PER-2", "CHL-1", "BOL-1", "BRA-1"], "PER-2": ["PER-1", "PER-3"], "PER-3": ["PER-2"], "CHL-1": ["PER-1", "CHL-2", "BOL-1"], "CHL-2": ["CHL-1"], "BOL-1": ["PER-1", "CHL-1", "BRA-1", "BOL-2"], "BOL-2": ["BOL-1"], "BRA-1": ["PER-1", "BOL-1", "BRA-2"], "BRA-2": ["BRA-1"] };
const NAMES = { PER: "Peru", CHL: "Chile", BOL: "Bolivia", BRA: "Brazil" }, MIGHT = { PER: 3, CHL: 4, BOL: 2, BRA: 6 };
const geoOf = (g) => {
  const owner = (id) => g.owners[id] || P[id].country;
  return { name: (c) => NAMES[c] || c, place: (id) => P[id], find: (s) => (P[s] ? s : null), owner, neighbours: (id) => NB[id], across: () => [], coastal: () => false, all: Object.keys(P), home: (c) => `${c}-2`,
    holds: (c) => Object.keys(P).filter((id) => owner(id) === c).length, known: (c) => !!NAMES[c], hasCoast: () => false, might: (c) => MIGHT[c] };
};
// turns of a month, the game's default length: since cards come by the calendar month (story rules 12), three-month
// turns bring a card nearly every turn, and the papers' window of two or three turns then reads mostly worked or backfired
const step = (g) => { const d = new Date(`${g.date}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); return { rules: true, moves: [], events: [], news: [], summary: "", dropped: [], stop: d.toISOString().slice(0, 10) }; };

/** The verdicts of `games` games of `turns` turns: { worked, backfired, mixed }. */
export function verdicts(games = 20, turns = 30) {
  const n = { worked: 0, backfired: 0, mixed: 0 };
  for (let i = 0; i < games; i++) {
    const g = { ...newWorldGame("PER", "nation", `verdicts ${i}`), treaties: [{ pair: "BRA|PER", kind: "trade", since: "2026-12-01" }] };
    g.council = { seats: rulesCouncil(g, seatsFor(g)), trusted: null, former: [] };
    for (let t = 0; t < turns && g.gauge?.PER?.s?.[0] !== 0; t++) {
      if (g.event) { const cs = choicesOf(g, geoOf(g)); if (cs.length) answerCard(g, cs[hash32(g.seed, `pick:${g.turn}`) % cs.length].k); }
      const e = closeTurn(g, step(g), geoOf(g), g.actions || []);
      if (e.after) n[e.after.v]++;
    }
  }
  return n;
}
if (process.argv[1]?.endsWith("verdicts.mjs")) {
  const n = verdicts(Number(process.argv[2]) || 20, Number(process.argv[3]) || 30), all = n.worked + n.backfired + n.mixed;
  console.log(`${all} verdicts: worked ${n.worked}, mixed ${n.mixed}, backfired ${n.backfired}`);
}
