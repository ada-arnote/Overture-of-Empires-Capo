// SPDX-License-Identifier: AGPL-3.0-or-later
// Written orders for the land game, in the hobby's short notation (the convention is the hobby's, not one maker's):
// a unit letter, then three-letter abbreviations of our own province names. A for an army, F for a fleet.
//   A Amb H      hold            A Amb - Cad      move              A Amb S A Cad      support a hold
//   A Amb S A Cad - Elm          support a move  A Amb R Cad      retreat           A Amb D            disband
//   Build A Amb                  build             F InB C A Amb - Sal  convoy
//   F Dee - Amb (InB)            a fleet landing on a headland's coast, where it could land on either (rules 7)
// Page words only: the rules never read this file.

/** Each of our province names (map.js NAMES), shortened to three letters; no two alike. */
export const ABBR = {
  Ambergate: "Amb", Ashcombe: "Ash", Brackwater: "Brk", Bramblehithe: "Bra", Caddon: "Cad", Carrowmere: "Car", Cindersand: "Cin", Copperleigh: "Cop",
  Dunholt: "Dun", Elmsford: "Elm", Fennick: "Fen", Gallowmere: "Gal", Glimmerstead: "Gli", Hallowfen: "Hal", Hartsend: "Har", Hollin: "Hol",
  Inkwell: "Ink", "Juniper Cross": "Jun", Kettleby: "Ket", "Lammas Reach": "Lam", Lowmarket: "Low", Marrowby: "Mar", Merriwick: "Mer", Nettlecombe: "Net",
  Oakhithe: "Oak", Pennyrigg: "Pen", Quillmoor: "Qui", Rookhollow: "Roo", Rushmere: "Rus", Saltcote: "Sal", Sealbrook: "Sea", Sorrelby: "Sor",
  Barrowdene: "Bar", Candlewick: "Can", "Dovecote Hill": "Dov", Emberfield: "Emb", Foxhollow: "Fox", Gorsebeck: "Gor", Hazelmere: "Haz", Ivoryhythe: "Ivo",
  Kestrelby: "Kes", "Larkspur Down": "Lar", Mossgate: "Mos", "Nightjar Fen": "Nig", Orchardine: "Orc", "Plumtree Hollow": "Plu", Ravensgill: "Rav", Slatebrook: "Sla",
  "Ink Bay": "InB", "Wax Bay": "WaB", "Quill Bay": "QuB", "Vellum Bay": "VeB", "Ribbon Bay": "RiB", "Parchment Bay": "PaB", "Signet Bay": "SiB", "the Deep Water": "Dee",
  Tallyford: "Tal", Thistlewade: "Thi", Tollmouth: "Tol", "Vellum Heath": "Vel", Waxholme: "Wax", Whistlecombe: "Whi", Wrenfold: "Wre", Yarnmouth: "Yar",
};
/** A province name's abbreviation. */
export const abbr = (name) => ABBR[name] || String(name).replace(/[^A-Za-z]/g, "").slice(0, 3);

/** An order in notation. name(i): a province's name (unskinned, so the abbreviations stay ours); fleetAt(i): is a fleet there (o.fleet marks the ordering unit). */
export function notation(o, name, fleetAt = () => false) {
  const a = (i) => abbr(name(i)), l = (i) => (fleetAt(i) ? "F" : "A"), u = `${o.fleet || fleetAt(o.at) ? "F" : "A"} ${a(o.at)}`, c = o.coast >= 0 && o.kind !== "build" ? ` (${a(o.coast)})` : ""; // a named coast: the bay it lands from
  switch (o.kind) {
    case "hold": return `${u} H`;
    case "move": return `${u} - ${a(o.to)}${c}`;
    case "support": return o.from === o.to ? `${u} S ${l(o.from)} ${a(o.from)}` : `${u} S ${l(o.from)} ${a(o.from)} - ${a(o.to)}`;
    case "convoy": return `${u} C A ${a(o.from)} - ${a(o.to)}`;
    case "retreat": return `${u} R ${a(o.to)}${c}`;
    case "disband": return `${u} D`;
    case "build": return `Build ${o.fleet ? "F" : "A"} ${a(o.at)}`;
    default: return u;
  }
}
