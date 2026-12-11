// SPDX-License-Identifier: AGPL-3.0-or-later
// The garden game's models (early): five plants made in code with the geometry kit, each on a base in its gardener's enamel,
// and the pond meter's stone. Our own shapes. Each kind has its own outline, so colour is never the only sign:
// Reed tall spikes with seed heads, Fern a fan of fronds, Sedge a low tuft, Thistle a ball on a stem, Clover three round leaves.
// One cell's radius is 1; z is up. Looks only: no rule ever reads a model. Named "garden-" so they never take another game's place.
import { bake, lathe, move, prism } from "./kit.js";
import { SLOT } from "./style.js";

const c = (slot, shade = 128) => [SLOT[slot], shade, 0], TAU = Math.PI * 2, UP = Math.PI / 2;
/** The base every plant stands on: a low disc in the gardener's enamel (round for the first, eight-sided for the second, as on the flat board's round and square). */
const base = (o, sides) => lathe(o, [[0.36, 0], [0.37, 0.025], [0.36, 0.06], [0.31, 0.085], [0, 0.085]], sides, c("cloth"), 1, sides < 12, sides < 12 ? Math.PI / sides : 0);
/** A blade or frond: a long leaf outline, given thickness, stood up and leant outward. */
const blade = (o, len, w, x, y, turn, lean, col) => move(o, prism([], [[-w, 0], [w, 0], [w * 0.55, len * 0.6], [0, len], [-w * 0.55, len * 0.6]], -0.012, 0.012, col), x, y, 0.08, 1, turn, UP - lean);
const ball = (r, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [Math.max(0, Math.sin(a) * r), r - Math.cos(a) * r]; });

const PLANT = [
  // Reed: three tall stems with brown seed heads
  (o) => { for (const [x, y, h] of [[-0.11, 0.05, 0.62], [0.05, -0.07, 0.78], [0.13, 0.09, 0.55]]) { move(o, lathe([], [[0.032, 0], [0.024, h], [0, h + 0.16]], 6, c("leaf", 140)), x, y, 0.08); move(o, lathe([], [[0, 0], [0.065, 0.02], [0.065, 0.17], [0, 0.2]], 8, c("wood", 120)), x, y, 0.08 + h - 0.2); } return o; },
  // Fern: a fan of seven fronds
  (o) => { for (let i = 0; i < 7; i++) blade(o, 0.62 - Math.abs(i - 3) * 0.05, 0.07, 0, 0, (i / 7) * TAU, 0.55, c("pine", 132 + (i % 2) * 14)); return lathe(o, [[0.05, 0.08], [0, 0.2]], 6, c("pine", 110)); },
  // Sedge: a low tuft of many thin blades
  (o) => { for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU; blade(o, 0.26 + (i % 3) * 0.05, 0.03, Math.cos(a) * 0.1, Math.sin(a) * 0.1, a, 0.35 + (i % 2) * 0.25, c("field", 118 + (i % 3) * 10)); } return o; },
  // Thistle: a stem, two spiny leaves and a round head with a crown of spikes
  (o) => {
    lathe(o, [[0.03, 0.08], [0.025, 0.52], [0, 0.54]], 6, c("leaf", 120));
    blade(o, 0.28, 0.06, 0, 0, 0.4, 0.9, c("leaf", 112)); blade(o, 0.26, 0.06, 0, 0, 0.4 + Math.PI, 0.9, c("leaf", 112));
    move(o, lathe([], ball(0.12), 10, c("roof", 150)), 0, 0, 0.5);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; move(o, lathe([], [[0.022, 0], [0, 0.13]], 4, c("roof", 120), 0, true), Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0.7, 1, a, 0.35); }
    return o;
  },
  // Clover: three round leaves on short stems, flat to the ground
  (o) => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.3, x = Math.cos(a) * 0.15, y = Math.sin(a) * 0.15;
      move(o, lathe([], [[0.016, 0], [0.012, 0.16]], 4, c("leaf", 120)), x * 0.4, y * 0.4, 0.08);
      move(o, lathe([], [[0, 0], [0.14, 0.02], [0.13, 0.05], [0, 0.06]], 12, c("leaf", 150)), x, y, 0.22);
    }
    return lathe(o, [[0, 0.27], [0.04, 0.29], [0, 0.33]], 6, c("bone"));
  },
];

const made = new Map();
/** The garden's models for the mesh layer: garden-<seat>-<kind> for each plant on each gardener's base, and garden-stone. Made once. */
export function gardenModels() {
  if (made.size) return Object.fromEntries(made);
  for (const seat of [0, 1]) PLANT.forEach((f, k) => made.set(`garden-${seat}-${k}`, bake(f(base([], seat ? 8 : 18)))));
  // the Stone a gardener sets (rules 3): a low grey boulder of three stacked, flattened lumps; the Stake: a post with a cap, set on a plant
  made.set("garden-rock", bake(lathe(lathe([], [[0.3, 0], [0.34, 0.06], [0.27, 0.2], [0.12, 0.27], [0, 0.28]], 7, c("stone", 120), 1), [[0.18, 0.2], [0.2, 0.26], [0.1, 0.36], [0, 0.37]], 5, c("stone", 150), 1)));
  made.set("garden-stake", bake(lathe(lathe([], [[0.045, 0], [0.04, 0.9], [0, 0.96]], 6, c("wood", 130)), [[0.1, 0.62], [0.1, 0.68], [0, 0.7]], 6, c("gold", 140))));
  made.set("garden-stone", bake(lathe([], [[0.2, 0], [0.22, 0.04], [0.16, 0.11], [0, 0.13]], 12, c("cloth"), 1)));
  return Object.fromEntries(made);
}
