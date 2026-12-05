// SPDX-License-Identifier: AGPL-3.0-or-later
// Written orders for the land game, in the hobby's short notation (the convention is the hobby's, not one maker's):
// a unit letter, then three-letter abbreviations of our own province names. A for a unit on land (fleets come later).
//   A Amb H      hold            A Amb - Cad      move              A Amb S A Cad      support a hold
//   A Amb S A Cad - Elm          support a move  A Amb R Cad      retreat           A Amb D            disband
//   Build A Amb                  build
// Page words only: the rules never read this file.

/** Each of our province names (map.js NAMES), shortened to three letters; no two alike. */
export const ABBR = {
  Ambergate: "Amb", Ashcombe: "Ash", Brackwater: "Brk", Bramblehithe: "Bra", Caddon: "Cad", Carrowmere: "Car", Cindersand: "Cin", Copperleigh: "Cop",
  Dunholt: "Dun", Elmsford: "Elm", Fennick: "Fen", Gallowmere: "Gal", Glimmerstead: "Gli", Hallowfen: "Hal", Hartsend: "Har", Hollin: "Hol",
  Inkwell: "Ink", "Juniper Cross": "Jun", Kettleby: "Ket", "Lammas Reach": "Lam", Lowmarket: "Low", Marrowby: "Mar", Merriwick: "Mer", Nettlecombe: "Net",
  Oakhithe: "Oak", Pennyrigg: "Pen", Quillmoor: "Qui", Rookhollow: "Roo", Rushmere: "Rus", Saltcote: "Sal", Sealbrook: "Sea", Sorrelby: "Sor",
  Tallyford: "Tal", Thistlewade: "Thi", Tollmouth: "Tol", "Vellum Heath": "Vel", Waxholme: "Wax", Whistlecombe: "Whi", Wrenfold: "Wre", Yarnmouth: "Yar",
};
/** A province name's abbreviation. */
export const abbr = (name) => ABBR[name] || String(name).replace(/[^A-Za-z]/g, "").slice(0, 3);

/** An order in notation. name(i): a province's name (unskinned, so the abbreviations stay ours). */
export function notation(o, name) {
  const a = (i) => abbr(name(i)), u = `A ${a(o.at)}`;
  switch (o.kind) {
    case "hold": return `${u} H`;
    case "move": return `${u} - ${a(o.to)}`;
    case "support": return o.from === o.to ? `${u} S A ${a(o.from)}` : `${u} S A ${a(o.from)} - ${a(o.to)}`;
    case "retreat": return `${u} R ${a(o.to)}`;
    case "disband": return `${u} D`;
    case "build": return `Build ${u}`;
    default: return u;
  }
}
