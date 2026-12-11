// SPDX-License-Identifier: AGPL-3.0-or-later
// Destiny's cast (ruling 186; hero-mode.md H2; ruling 190: the cast may leave). A mentor, a rival and a traitor, drawn
// by the rules from the council and the world's rivals when an act opens, and written to the story record (ruling
// 172: g.people, as remember() keeps it) as named roles. Rules only: the seeds are hash32(seed, label), and an AI is
// told the cast but never picks or changes it.
//   mentor   opens with the rise: the seated adviser who holds the player in most favour;
//   rival    opens with the rival's act: the country at war with the player, else a neighbour with no treaty;
//   traitor  opens with the ordeal: the seated adviser in least favour (never the mentor).
// If a named person leaves (dies, retires, is dismissed) or a rival holds no land, the next in line takes the role
// and the receipt says so; with none in line the role is `lost`, and the lost-mentor and lost-rival cards play.
import { hash32 } from "./line.js";
import { nameFor } from "./names.js";
import { factsFor, remember } from "./events.js";

export const ROLES = ["mentor", "rival", "traitor"];
// the act that opens each role
export const OPENS = { rise: "mentor", rival: "rival", ordeal: "traitor" };

const seatsOf = (g) => Object.entries(g.council?.seats || {}).filter(([, m]) => m).sort(([a], [b]) => (a < b ? -1 : 1));
const seeded = (g, label, list) => list[hash32(g.seed, label) % list.length];

/** One seat for a role: the best (or worst) in favour, ties by seed, never one of `not`. Returns {seat, name} or null. */
function seatFor(g, role, not, label) {
  const list = seatsOf(g).filter(([k]) => !not.includes(k));
  if (!list.length) return null;
  const mark = role === "traitor" ? Math.min(...list.map(([, m]) => m.favour || 0)) : Math.max(...list.map(([, m]) => m.favour || 0));
  const ties = list.filter(([, m]) => (m.favour || 0) === mark), [seat, m] = seeded(g, `${label}:${role}`, ties);
  return { seat, name: m.name };
}
/** The rival country: a foe at war first, else a neighbour with no treaty (events.js factsFor), never one already in the cast. */
function rivalFor(g, geo) {
  const x = factsFor(g, geo), code = x.foe || x.rival;
  return code && geo.holds(code) ? { code, name: geo.name(code) } : null;
}
const written = (g, role, who, geo, to) => {
  const d = g.destiny, me = g.player;
  if (role === "rival") remember(g, { name: who.figure, role: `rival of ${d.hero.name}`, country: who.code, line: `Destiny: the rival of ${d.hero.name}, for ${geo.name(who.code)}` });
  else remember(g, { name: who.name, role: `${role} to ${d.hero.name}`, country: me, line: `Destiny: the ${role} to ${d.hero.name}, since ${to}` });
};
const hold = (g, role, who, geo, to, why) => {
  const d = g.destiny, was = d.cast[role];
  d.cast[role] = role === "rival" ? { ...who, figure: nameFor(g.seed, who.code, `destiny:rival:${who.code}:${d.heirs}`), since: to } : { ...who, since: to };
  delete d.lost[role];
  written(g, role, d.cast[role], geo, to);
  return { ok: true, country: g.player, text: `Destiny: ${was ? `the ${role} ${was.figure || was.name} ${why}; ` : ""}${role === "rival" ? `${geo.name(who.code)}, led by ${d.cast.rival.figure}, is now the rival` : `${who.name} is now the ${role}`}`, destiny: { cast: role }, parts: [[`the ${role}`, 1], ["drawn by the seed and the state", 0]] };
};

/** The cast an act opens (settleDestiny, when the act changes): the lines to add to the receipt. */
export function openCast(g, geo, act, to) {
  const d = g.destiny, role = OPENS[act] || (act === "comeback" && !d.cast.mentor ? "mentor" : ""), out = [];
  if (!role || d.cast[role]) return out;
  const not = [...(role === "mentor" ? [d.cast.traitor?.seat] : []), ...(role === "traitor" ? [d.cast.mentor?.seat] : [])].filter(Boolean);
  const who = role === "rival" ? rivalFor(g, geo) : seatFor(g, role, not, `destiny:cast:${act}:${d.heirs}`);
  if (who) out.push(hold(g, role, who, geo, to, ""));
  else d.lost[role] = to;
  return out;
}

/** Each turn: has a named person left? The next in line takes the role, or the role is lost (the `lost` card plays). */
export function keepCast(g, geo, to) {
  const d = g.destiny, out = [];
  for (const role of ROLES) {
    const was = d.cast[role];
    if (!was) continue;
    if (role === "rival") {
      if (geo.holds(was.code)) continue;
      const next = rivalFor(g, geo);
      if (next && next.code !== was.code) out.push(hold(g, role, next, geo, to, "has fallen from the map"));
      else if (!d.lost.rival) { d.lost.rival = to; out.push({ ok: true, country: g.player, text: `Destiny: the rival ${was.figure} has fallen from the map, and no new rival stands; the story plays on without one for now`, destiny: { lost: "rival" }, parts: [["the rival", 0]] }); }
      continue;
    }
    const here = g.council?.seats?.[was.seat];
    if (here && here.name === was.name) continue;
    const not = ROLES.filter((r) => r !== role && d.cast[r]?.seat).map((r) => d.cast[r].seat);
    const next = seatFor(g, role, [...not, was.seat], `destiny:cast:next:${role}:${to}`);
    if (next) out.push(hold(g, role, next, geo, to, "has left the council"));
    else if (!d.lost[role]) { d.lost[role] = to; out.push({ ok: true, country: g.player, text: `Destiny: the ${role} ${was.name} has left the council, and no one stands in the place; the ${role} is lost`, destiny: { lost: role }, parts: [[`the ${role}`, 0]] }); }
  }
  return out;
}

/** The cast for a card: its slots point at the named people, so {person} is the mentor and {person2} the traitor. */
export function castSlots(g, c, x) {
  const d = g.destiny, y = { ...x };
  for (const [slot, role] of Object.entries(c.cast || {})) {
    const who = d?.cast?.[role];
    if (!who) return null;
    if (role === "rival") y[slot] = who.code;
    else if (g.council?.seats?.[who.seat]?.name === who.name) y[slot] = who.seat;
    else return null;
  }
  return y;
}

/** The words for a prompt or the Game sheet: "mentor Ana Ruiz (treasury), rival Chile (Pablo Rojas), traitor ...". */
export const castLine = (d, geo) => ROLES.filter((r) => d.cast[r]).map((r) => (r === "rival" ? `rival ${geo?.name?.(d.cast[r].code) || d.cast[r].code} (${d.cast[r].figure})` : `${r} ${d.cast[r].name}`)).join(", ") || "none yet";
