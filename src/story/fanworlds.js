// SPDX-License-Identifier: AGPL-3.0-or-later
// The fan worlds (ruling 188; ruling 33 as amended: in every beta build): the licensed fan maps in maps/worlds/<id>/.
// A scenario set on one carries world: { map: "<id>" }. In a fan world the canon characters may die by the rules
// (ruling 188 (6)); ruling 184's guard (only invented people may die) holds for the real map. No author is named.

/** id -> { title, where (the line the story's prompts open with) }. */
export const FANWORLDS = {
  naruto: { title: "Naruto", where: "the world of Naruto, a fictional world of hidden villages. Its canon figures are fiction here and may die" },
  "one-piece": { title: "One Piece", where: "the world of One Piece, a fictional world of seas and pirates. Its canon figures are fiction here and may die" },
  hxh: { title: "Hunter x Hunter", where: "the world of Hunter x Hunter, a fictional world of Hunters and Nen. Its canon figures are fiction here and may die" },
};
/** True when a game or scenario is set on a fan world. */
export const isFan = (g) => typeof g?.world?.map === "string";
