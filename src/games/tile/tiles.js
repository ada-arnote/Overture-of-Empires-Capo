// SPDX-License-Identifier: AGPL-3.0-or-later
// The tiles of Masonry Melody (working name): our own kinds and our own mix, as plain data.
// A tile's edges go clockwise from the top: 0 north, 1 east, 2 south, 3 west. Each edge has three ports, clockwise:
// 3e, 3e + 1 (the middle) and 3e + 2. A town takes all three ports of an edge; a lane takes the middle, with meadow
// either side. Meadow halves, clockwise from the top left: 0 north-west, 1 north-east, 2 east-north, 3 east-south,
// 4 south-east, 5 south-west, 6 west-south, 7 west-north.
// Towns come first on a tile, then lanes, then meadows, then a well (or an orchard), then a river: a feature is known by
// its place in that list. A river takes the middle of an edge, like a lane, but no one may stand in it and it scores nothing.

export const MEADOW = 0, LANE = 1, TOWN = 2, RIVER = 3;

/** [name, how many in the full mix of 76, what is on it]. A lane listed with one edge ends in the middle of the tile:
 *  at a well, at a town's gate (gate: the town it runs into), or where lanes meet. market: the town holds a market. */
const RAW = [
  ["Chapel in a field", 5, { well: 1, meadow: [[0, 1, 2, 3, 4, 5, 6, 7]] }],
  ["Road to a chapel", 2, { well: 1, lane: [[2]], meadow: [[0, 1, 2, 3, 4, 5, 6, 7]] }],
  ["Straight road", 9, { lane: [[0, 2]], meadow: [[1, 2, 3, 4], [5, 6, 7, 0]] }],
  ["Bending road", 10, { lane: [[2, 3]], meadow: [[5, 6], [7, 0, 1, 2, 3, 4]] }],
  ["Three roads meet", 5, { lane: [[1], [2], [3]], meadow: [[7, 0, 1, 2], [3, 4], [5, 6]] }],
  ["Four roads meet", 1, { lane: [[0], [1], [2], [3]], meadow: [[1, 2], [3, 4], [5, 6], [7, 0]] }],
  ["Town edge", 6, { town: [[0]], meadow: [[2, 3, 4, 5, 6, 7]] }],
  ["Town edge and road", 4, { town: [[0]], lane: [[1, 3]], meadow: [[2, 7], [3, 4, 5, 6]] }],
  ["Town edge, road bending east", 3, { town: [[0]], lane: [[1, 2]], meadow: [[3, 4], [2, 5, 6, 7]] }],
  ["Town edge, road bending west", 3, { town: [[0]], lane: [[2, 3]], meadow: [[5, 6], [2, 3, 4, 7]] }],
  ["Town gate", 2, { town: [[0]], lane: [[2]], gate: [0], meadow: [[2, 3, 4], [5, 6, 7]] }],
  ["Two town edges, facing", 3, { town: [[0], [2]], meadow: [[2, 3, 6, 7]] }],
  ["Two town edges, at a corner", 2, { town: [[0], [1]], meadow: [[4, 5, 6, 7]] }],
  ["Town corner", 3, { town: [[0, 3]], meadow: [[2, 3, 4, 5]] }],
  ["Town corner with a banner", 2, { town: [[0, 3]], market: 1, meadow: [[2, 3, 4, 5]] }],
  ["Town corner and road", 3, { town: [[0, 3]], lane: [[1, 2]], meadow: [[3, 4], [2, 5]] }],
  ["Town corner and road, with a banner", 2, { town: [[0, 3]], market: 1, lane: [[1, 2]], meadow: [[3, 4], [2, 5]] }],
  ["Town across", 1, { town: [[1, 3]], meadow: [[0, 1], [4, 5]] }],
  ["Town across, with a banner", 2, { town: [[1, 3]], market: 1, meadow: [[0, 1], [4, 5]] }],
  ["Town on three sides", 3, { town: [[0, 1, 3]], meadow: [[4, 5]] }],
  ["Town on three sides, with a banner", 1, { town: [[0, 1, 3]], market: 1, meadow: [[4, 5]] }],
  ["Town on three sides, with a gate", 1, { town: [[0, 1, 3]], lane: [[2]], gate: [0], meadow: [[4], [5]] }],
  ["Town on three sides, with a gate and a banner", 2, { town: [[0, 1, 3]], market: 1, lane: [[2]], gate: [0], meadow: [[4], [5]] }],
  ["Walled town with a banner", 1, { town: [[0, 1, 2, 3]], market: 1 }],
  // added in rules version 4 for the original mix; none in ours. Kinds are only ever added at the end, so a kind's number stays put.
  ["Town edge, three roads meet", 0, { town: [[0]], lane: [[1], [2], [3]], meadow: [[2, 7], [3, 4], [5, 6]] }],
];
/** The river (rules version 4, an option): its source starts the countryside, the rest are laid first, the pond last. */
const RIVER_RAW = [
  ["River's source", 1, { river: [[2]], meadow: [[0, 1, 2, 3, 4, 5, 6, 7]] }],
  ["Straight river", 2, { river: [[0, 2]], meadow: [[1, 2, 3, 4], [5, 6, 7, 0]] }],
  ["Bending river", 2, { river: [[2, 3]], meadow: [[5, 6], [7, 0, 1, 2, 3, 4]] }],
  ["River under a road", 1, { lane: [[1, 3]], river: [[0, 2]], meadow: [[1, 2], [3, 4], [5, 6], [7, 0]] }],
  ["River by a town", 1, { town: [[1]], river: [[0, 2]], meadow: [[1, 4], [5, 6, 7, 0]] }],
  ["River between two towns", 1, { town: [[1], [3]], river: [[0, 2]], meadow: [[1, 4], [5, 0]] }],
  ["River bend by a town corner", 1, { town: [[0, 1]], river: [[2, 3]], meadow: [[5, 6], [4, 7]] }],
  ["River by a road to a chapel", 1, { well: 1, lane: [[1]], river: [[0, 2]], meadow: [[1, 2, 3, 4], [5, 6, 7, 0]] }],
  ["River bend and road bend", 1, { lane: [[0, 1]], river: [[2, 3]], meadow: [[1, 2], [3, 4, 7, 0], [5, 6]] }],
  ["Pond", 1, { river: [[0]], meadow: [[0, 1, 2, 3, 4, 5, 6, 7]] }],
];
/** The orchards (rules version 4, an option): with it on, these many of each plain kind have an orchard in a meadow. */
const ORCHARDS = { "Straight road": 2, "Bending road": 2, "Town edge": 2, "Two town edges, facing": 1, "Town corner": 1 };
for (const [name, n] of Object.entries(ORCHARDS)) { const [, , d] = RAW.find((x) => x[0] === name); RAW.push([`${name}, with an orchard`, 0, { ...d, orchard: 1 }]); }
for (const [name, , d] of RIVER_RAW) RAW.push([name, 0, d]);
/** The gardens (rules version 5, Traditional's keeper add-on): the original box's own eight tiles with a garden, one each
 *  of these kinds, drawn as our orchards. The three kinds our orchards never used get their orchard version here, at the end. */
const GARDENS = { "Town edge": 1, "Two town edges, facing": 1, "Two town edges, at a corner": 1, "Town corner with a banner": 1, "Town corner": 1, "Town on three sides": 1, "Straight road": 1, "Bending road": 1 };
for (const name of Object.keys(GARDENS)) if (!RAW.some((x) => x[0] === `${name}, with an orchard`)) { const [, , d] = RAW.find((x) => x[0] === name); RAW.push([`${name}, with an orchard`, 0, { ...d, orchard: 1 }]); }
/** The second river (rules version 5, an option): its spring is the first river's source; its fork splits it in two, and
 *  each branch ends in a pond, the pond under the smoking hill last of all. Our own drawings of the original's twelve. */
const RIVER2_RAW = [
  ["River's source", 1, null],
  ["River fork", 1, { river: [[1, 2, 3]], meadow: [[7, 0, 1, 2], [3, 4], [5, 6]] }],
  ["Pond below a town", 1, { town: [[0]], river: [[2]], meadow: [[2, 3, 4, 5, 6, 7]] }],
  ["River bend by a town corner, with a banner", 1, { town: [[0, 1]], market: 1, river: [[2, 3]], meadow: [[5, 6], [4, 7]] }],
  ["River below a town, a road over a bridge to its gate", 1, { town: [[0]], lane: [[2]], gate: [0], river: [[1, 3]], meadow: [[7], [2], [3, 4], [5, 6]] }],
  ["Bending river", 1, null],
  ["River under a town", 1, { town: [[0, 2]], river: [[1, 3]], meadow: [[7], [2], [3], [6]] }],
  ["River bend by a herd of pigs", 1, { river: [[2, 3]], meadow: [[7, 0, 1, 2, 3, 4], [5, 6]], herd: 1 }],
  ["River by a chapel", 1, { well: 1, river: [[1, 3]], meadow: [[7, 0, 1, 2], [3, 4, 5, 6]] }],
  ["River bend below a road bend", 1, { lane: [[0, 1]], river: [[2, 3]], meadow: [[1, 2], [3, 4, 7, 0], [5, 6]] }],
  ["River under a road, an inn by a pool", 1, { lane: [[0, 2]], river: [[1, 3]], inn: [0], meadow: [[7, 0], [1, 2], [3, 4], [5, 6]] }],
  ["Pond under a smoking hill", 1, { river: [[2]], hill: 1, meadow: [[0, 1, 2, 3, 4, 5, 6, 7]] }],
];
for (const [name, , d] of RIVER2_RAW) if (d) RAW.push([name, 0, d]);
/** Taverns and great halls (an option, Traditional only): the original's eighteen tiles, as our own drawings. A tavern on a
 *  road doubles it when finished and leaves it worth nothing if not; a great hall does the same, a little more, for a town.
 *  Two of the eighteen are kinds of the box already. A field with no edge (the first) touches every town on its tile. */
const TAVERNS_RAW = [
  ["Four town edges around a field", 1, { town: [[0], [1], [2], [3]], meadow: [[]] }],
  ["Walled town with a great hall", 2, { town: [[0, 1, 2, 3]], hall: 1 }],
  ["Three town edges", 1, { town: [[0], [1], [2]], meadow: [[6, 7]] }],
  ["Town edge and a town corner with a banner", 1, { town: [[0], [1, 2]], market: [1], meadow: [[6, 7]] }],
  ["Town corner, road to its gate, with a tavern", 1, { town: [[0, 1]], lane: [[3]], gate: [0], inn: [0], meadow: [[7], [4, 5, 6]] }],
  ["Town corner, road to its gate", 1, { town: [[0, 1]], lane: [[2]], gate: [0], meadow: [[4], [5, 6, 7]] }],
  ["Town corner with a banner, road bending, with a tavern", 1, { town: [[0, 1]], market: 1, lane: [[2, 3]], inn: [0], meadow: [[5, 6], [4, 7]] }],
  ["Town across", 1, null],
  ["Town gate", 1, null],
  ["Town edge, road bending, with a tavern", 1, { town: [[0]], lane: [[2, 3]], inn: [0], meadow: [[5, 6], [2, 3, 4, 7]] }],
  ["Town across with a banner, roads to its gates", 1, { town: [[0, 2]], market: 1, lane: [[3], [1]], gate: [0, 0], meadow: [[7], [6], [2], [3]] }],
  ["Bending road with a tavern", 1, { lane: [[2, 3]], inn: [0], meadow: [[5, 6], [7, 0, 1, 2, 3, 4]] }],
  ["Roads to a chapel", 1, { well: 1, lane: [[3], [1]], meadow: [[7, 0, 1, 2], [3, 4, 5, 6]] }],
  ["Straight road with a tavern", 1, { lane: [[1, 3]], inn: [0], meadow: [[7, 0, 1, 2], [3, 4, 5, 6]] }],
  ["Three roads meet, with a tavern", 1, { lane: [[3], [1], [2]], inn: [1], meadow: [[7, 0, 1, 2], [3, 4], [5, 6]] }],
  ["Two road bends", 1, { lane: [[0, 3], [1, 2]], meadow: [[7, 0], [3, 4], [1, 2, 5, 6]] }],
  ["Two town edges, roads meeting between them", 1, { town: [[0], [2]], lane: [[3], [1]], meadow: [[7], [2], [6], [3]] }],
];
for (const [name, , d] of TAVERNS_RAW) if (d) RAW.push([name, 0, d]);
/** Traders and masons (rules version 5, off by default): the original's second expansion, 24 tiles, one to one in
 *  their edges, roads and fields, drawn our way. Twenty towns carry goods (ware: [which, the town feature]): 9 wine,
 *  6 wheat and 5 wool. Two fields lie inside rings of town edges and touch no edge; two tiles carry a road over a
 *  bridge (the roads pass, they do not meet), and one a pigsty, which is only a drawing. */
export const WARES = ["wine", "wheat", "wool"];
const TRADERS_RAW = [
  ["Town corner and two town edges around a field, with wool", 1, { town: [[0, 3], [1], [2]], ware: [2, 0], meadow: [[]] }],
  ["Two town corners around a field, with wine", 1, { town: [[0, 3], [1, 2]], ware: [0, 0], meadow: [[]] }],
  ["Town across, with wine", 2, { town: [[1, 3]], ware: [0, 0], meadow: [[0, 1], [4, 5]] }],
  ["Town across, with wool", 1, { town: [[1, 3]], ware: [2, 0], meadow: [[0, 1], [4, 5]] }],
  ["Town on three sides, with wheat", 1, { town: [[0, 1, 3]], ware: [1, 0], meadow: [[4, 5]] }],
  ["Town edge and a town corner, road to the corner, with wheat", 1, { town: [[0], [1, 2]], lane: [[3]], gate: [1], ware: [1, 1], meadow: [[7], [6]] }],
  ["Town edge and a town corner, road to the corner, with wool", 1, { town: [[0], [1, 2]], lane: [[3]], gate: [1], ware: [2, 1], meadow: [[7], [6]] }],
  ["Town on three sides, road to its gate, with wine", 1, { town: [[0, 1, 3]], lane: [[2]], gate: [0], ware: [0, 0], meadow: [[4], [5]] }],
  ["Town corner, with wine", 1, { town: [[0, 3]], ware: [0, 0], meadow: [[2, 3, 4, 5]] }],
  ["Town corner, with wheat", 1, { town: [[0, 3]], ware: [1, 0], meadow: [[2, 3, 4, 5]] }],
  ["Town corner, road to its gate, with wheat", 2, { town: [[0, 1]], lane: [[3]], gate: [0], ware: [1, 0], meadow: [[7], [4, 5, 6]] }],
  ["Town corner, road to its far gate, with wool", 1, { town: [[0, 1]], lane: [[2]], gate: [0], ware: [2, 0], meadow: [[4], [5, 6, 7]] }],
  ["Town corner, two roads to its gates, with wine", 2, { town: [[0, 1]], lane: [[3], [2]], gate: [0, 0], ware: [0, 0], meadow: [[7], [5, 6], [4]] }],
  ["Town corner, two roads to its gates, with wool", 1, { town: [[0, 1]], lane: [[3], [2]], gate: [0, 0], ware: [2, 0], meadow: [[7], [5, 6], [4]] }],
  ["Town across, road to its gate, with wheat", 1, { town: [[0, 2]], lane: [[3]], gate: [0], ware: [1, 0], meadow: [[7], [6], [2, 3]] }],
  ["Town across, road to its gate, with wine", 1, { town: [[0, 2]], lane: [[3]], gate: [0], ware: [0, 0], meadow: [[7], [6], [2, 3]] }],
  ["Town edge, its road under a bridge, a road over it to a house", 1, { town: [[0]], lane: [[2], [3]], gate: [0], bridge: 1, meadow: [[7], [5, 6], [2, 3, 4]] }],
  ["Town across, roads to both gates, with wine", 1, { town: [[0, 2]], lane: [[3], [1]], gate: [0, 0], ware: [0, 0], meadow: [[7], [6], [2], [3]] }],
  ["Town edge, road bending to its gate, by a pigsty", 1, { town: [[0]], lane: [[1]], gate: [0], sty: 1, meadow: [[2], [3, 4, 5, 6, 7]] }],
  ["Three roads to a chapel", 1, { well: 1, lane: [[3], [1], [2]], meadow: [[7, 0, 1, 2], [3, 4], [5, 6]] }],
  ["Two roads crossing on a bridge", 1, { lane: [[0, 2], [3, 1]], bridge: 1, meadow: [[7, 0], [1, 2], [3, 4], [5, 6]] }],
];
for (const [name, , d] of TRADERS_RAW) RAW.push([name, 0, d]);
/** The lady and the wyrm (rules version 5, an option): the original's thirty tiles, ours drawn. A smoking hill calls the
 *  wyrm to it; a wyrm on a tile sends it hunting; a stone ring lets a steward go to any tile laid; a lady may send a
 *  steward home from the town her tile joins (lady: which of the tile's towns). The chapel in a town (well: 2) stands in
 *  the town, not in a field. */
const WYRM_RAW = [
  ["Two town corners around a field, a lady in one", 1, { town: [[0, 3], [1, 2]], market: [1], lady: 0, meadow: [[]] }],
  ["Town on three sides, a lady", 1, { town: [[0, 1, 3]], lady: 0, meadow: [[4, 5]] }],
  ["Town on three sides, with a banner, a stone ring", 1, { town: [[0, 1, 3]], market: 1, ring: 1, meadow: [[4, 5]] }],
  ["Town on three sides round a chapel, a wyrm", 1, { town: [[0, 1, 3]], well: 2, wyrm: 1, meadow: [[4, 5]] }],
  ["Town corner, a lady", 2, { town: [[0, 3]], lady: 0, meadow: [[2, 3, 4, 5]] }],
  ["Town corner, a wyrm", 1, { town: [[0, 3]], wyrm: 1, meadow: [[2, 3, 4, 5]] }],
  ["Two town edges at a corner, a smoking hill", 1, { town: [[0], [1]], hill: 1, meadow: [[4, 5, 6, 7]] }],
  ["Town corner and road, a lady", 1, { town: [[0, 3]], lane: [[1, 2]], lady: 0, meadow: [[3, 4], [2, 5]] }],
  ["Town corner and road, a stone ring", 1, { town: [[0, 3]], lane: [[1, 2]], ring: 1, meadow: [[3, 4], [2, 5]] }],
  ["Town across, with a banner, a wyrm", 1, { town: [[1, 3]], market: 1, wyrm: 1, meadow: [[0, 1], [4, 5]] }],
  ["Town edge, a wyrm", 1, { town: [[0]], wyrm: 1, meadow: [[2, 3, 4, 5, 6, 7]] }],
  ["Town edge, a smoking hill", 1, { town: [[0]], hill: 1, meadow: [[2, 3, 4, 5, 6, 7]] }],
  ["Town edge, road bending west, a wyrm", 1, { town: [[0]], lane: [[2, 3]], wyrm: 1, meadow: [[5, 6], [2, 3, 4, 7]] }],
  ["Town edge, road bending west, a stone ring", 1, { town: [[0]], lane: [[2, 3]], ring: 1, meadow: [[5, 6], [2, 3, 4, 7]] }],
  ["Town across, roads to both gates, a wyrm", 1, { town: [[0, 2]], lane: [[3], [1]], gate: [0, 0], wyrm: 1, meadow: [[7], [6], [2], [3]] }],
  ["Town edge, road bending east, a wyrm", 1, { town: [[0]], lane: [[1, 2]], wyrm: 1, meadow: [[3, 4], [2, 5, 6, 7]] }],
  ["Town edge, road bending east, a stone ring", 1, { town: [[0]], lane: [[1, 2]], ring: 1, meadow: [[3, 4], [2, 5, 6, 7]] }],
  ["Town edge, three roads meet, a lady", 1, { town: [[0]], lane: [[1], [2], [3]], lady: 0, meadow: [[2, 7], [3, 4], [5, 6]] }],
  ["Smoking hill in a field", 1, { hill: 1, meadow: [[0, 1, 2, 3, 4, 5, 6, 7]] }],
  ["Road to a smoking hill", 1, { lane: [[2]], hill: 1, meadow: [[0, 1, 2, 3, 4, 5, 6, 7]] }],
  ["Bending road, a wyrm", 2, { lane: [[2, 3]], wyrm: 1, meadow: [[5, 6], [7, 0, 1, 2, 3, 4]] }],
  ["Bending road, a smoking hill", 1, { lane: [[2, 3]], hill: 1, meadow: [[5, 6], [7, 0, 1, 2, 3, 4]] }],
  ["Straight road, a wyrm", 1, { lane: [[0, 2]], wyrm: 1, meadow: [[1, 2, 3, 4], [5, 6, 7, 0]] }],
  ["Straight road, a smoking hill", 1, { lane: [[0, 2]], hill: 1, meadow: [[1, 2, 3, 4], [5, 6, 7, 0]] }],
  ["Three roads to a chapel, a wyrm", 1, { well: 1, lane: [[3], [1], [2]], wyrm: 1, meadow: [[7, 0, 1, 2], [3, 4], [5, 6]] }],
  ["Three roads meet, a wyrm", 1, { lane: [[1], [2], [3]], wyrm: 1, meadow: [[7, 0, 1, 2], [3, 4], [5, 6]] }],
  ["Three roads meet, a stone ring", 1, { lane: [[1], [2], [3]], ring: 1, meadow: [[7, 0, 1, 2], [3, 4], [5, 6]] }],
  ["Two bending roads, a stone ring", 1, { lane: [[0, 3], [1, 2]], ring: 1, meadow: [[7, 0], [1, 2, 5, 6], [3, 4]] }],
];
for (const [name, , d] of WYRM_RAW) RAW.push([name, 0, d]);
/** The towers (rules version 5, an option): the original's eighteen tiles, each with a tower's footing (tower: 1); ours
 *  drawn. The footing is not a feature: nothing scores it, and a steward stands on it only on top of a finished tower. */
const TOWER_RAW = [
  ["Town on three sides facing a town edge, with a banner, a tower", 1, { town: [[0, 1, 3], [2]], market: [0], tower: 1, meadow: [[]] }],
  ["Town on three sides, with a gate, a tower", 2, { town: [[0, 1, 3]], lane: [[2]], gate: [0], tower: 1, meadow: [[4], [5]] }],
  ["Town corner, a tower", 1, { town: [[0, 3]], tower: 1, meadow: [[2, 3, 4, 5]] }],
  ["Two town edges at a corner, a tower", 1, { town: [[0], [1]], tower: 1, meadow: [[4, 5, 6, 7]] }],
  ["Town edge, a tower", 2, { town: [[0]], tower: 1, meadow: [[2, 3, 4, 5, 6, 7]] }],
  ["Town edge, a road to a tower", 1, { town: [[0]], lane: [[2]], tower: 1, meadow: [[2, 3, 4, 5, 6, 7]] }],
  ["Town edge, road bending west, a tower", 1, { town: [[0]], lane: [[2, 3]], tower: 1, meadow: [[5, 6], [2, 3, 4, 7]] }],
  ["Two town edges facing, a road between, a tower", 2, { town: [[0], [2]], lane: [[1, 3]], tower: 1, meadow: [[2, 7], [3, 6]] }],
  ["Town edge and road, a tower", 1, { town: [[0]], lane: [[1, 3]], tower: 1, meadow: [[2, 7], [3, 4, 5, 6]] }],
  ["A tower in a field", 1, { tower: 1, meadow: [[0, 1, 2, 3, 4, 5, 6, 7]] }],
  ["Chapel in a field, a tower", 1, { well: 1, tower: 1, meadow: [[0, 1, 2, 3, 4, 5, 6, 7]] }],
  ["Two roads to a tower", 1, { lane: [[2], [3]], tower: 1, meadow: [[5, 6], [7, 0, 1, 2, 3, 4]] }],
  ["Three roads to a tower", 1, { lane: [[0], [1], [3]], tower: 1, meadow: [[1, 2], [3, 4, 5, 6], [7, 0]] }],
  ["Two bending roads, a tower", 1, { lane: [[0, 3], [1, 2]], tower: 1, meadow: [[7, 0], [1, 2, 5, 6], [3, 4]] }],
  ["Four roads to a tower", 1, { lane: [[0], [1], [2], [3]], tower: 1, meadow: [[1, 2], [3, 4], [5, 6], [7, 0]] }],
];
for (const [name, , d] of TOWER_RAW) RAW.push([name, 0, d]);
/** The reeves and carts (rules version 5, an option): the original's twelve tiles, one of each, ours drawn. A town may
 *  hold two banners (market: 2); touch: a field that meets a town where our edge rule cannot see it ([field, town], each
 *  counted among the tile's fields and towns). The fountain square is not drawn: each seat has one, laid instead of a
 *  tile into a hole closed on all four sides. */
const REEVE_RAW = [
  ["Walled town with two banners", 1, { town: [[0, 1, 2, 3]], market: 2 }],
  ["Two towns crossing, with a banner", 1, { town: [[0, 2], [3, 1]], market: [0], meadow: [[], []] }],
  ["Town edge with a banner and a town across", 1, { town: [[0], [3, 1]], market: [0], meadow: [[], [4, 5]], touch: [[1, 0]] }],
  ["Two town edges at a corner, a road to each", 1, { town: [[0], [3]], lane: [[1], [2]], gate: [0, 1], meadow: [[2], [5], [3, 4]], touch: [[2, 0], [2, 1]] }],
  ["Town edge with a banner, three fields", 1, { town: [[3]], market: [0], meadow: [[0, 1], [2, 3], [4, 5]], touch: [[1, 0]] }],
  ["Town edge, a road to its gate", 1, { town: [[0]], lane: [[3]], gate: [0], meadow: [[7], [2, 3, 4, 5, 6]] }],
  ["Town edge, road bending east, meeting the town", 1, { town: [[0]], lane: [[1, 2]], meadow: [[3, 4], [2], [5, 6, 7]] }],
  ["Town edge, road bending west, meeting the town", 1, { town: [[0]], lane: [[3, 2]], meadow: [[5, 6], [7], [2, 3, 4]] }],
  ["Town across with a banner, a road under it", 1, { town: [[3, 1]], market: [0], lane: [[0, 2]], meadow: [[4, 5], [0], [1]] }],
  ["Road to a house", 1, { lane: [[2]], meadow: [[0, 1, 2, 3, 4, 5, 6, 7]] }],
  ["A road of three arms", 1, { lane: [[0, 3, 1]], meadow: [[7, 0], [1, 2], [3, 4, 5, 6]] }],
  ["Four roads to a chapel", 1, { well: 1, lane: [[0], [3], [2], [1]], meadow: [[7, 0], [1, 2], [3, 4], [5, 6]] }],
];
for (const [name, , d] of REEVE_RAW) RAW.push([name, 0, d]);
RAW.push(["Fountain square", 0, { fount: 1 }]);
/** The crown and the bandit (rules version 5, an option): the original's five tiles, one of each, ours drawn. One of them
 *  is a kind the reeves already brought (a town edge with a road to its gate). */
const CROWN_RAW = [
  ["Town edge and a chapel", 1, { town: [[0]], well: 1, meadow: [[2, 3, 4, 5, 6, 7]] }],
  ["Town edge, a road to its gate", 1, null],
  ["Town edge, a road to its gate, a road bending", 1, { town: [[0]], lane: [[3], [1, 2]], gate: [0], meadow: [[7], [2, 5, 6], [3, 4]] }],
  ["Town corner, two roads to its gate", 1, { town: [[0, 3]], lane: [[2], [1]], gate: [0, 0], meadow: [[5], [4], [3], [2]], touch: [[1, 0], [2, 0]] }],
  ["Two towns crossing", 1, { town: [[0, 2], [3, 1]], meadow: [[], []] }],
];
for (const [name, , d] of CROWN_RAW) if (d) RAW.push([name, 0, d]);
/** The walled city (rules version 5, an option): the original's twelve tiles, laid together in place of the start tile,
 *  four across and three down, each at its place in the block and never turned. Its outer edges carry three fields, two
 *  road ends and two town edges; the walls inside are no feature at all (no port), and every field on it touches the city
 *  itself, one finished town (city) that no steward can enter. Ours drawn. */
const COUNT_RAW = [
  [-2, -1, { lane: [[3]], meadow: [[7, 0, 1, 2], [6, 5]] }], [-1, -1, { meadow: [[7, 0, 1, 2]] }], [0, -1, { meadow: [[7, 0, 1, 2]] }], [1, -1, { lane: [[0]], meadow: [[7, 0], [1, 2, 3, 4]] }],
  [-2, 0, { meadow: [[5, 6, 7, 0]] }], [-1, 0, {}], [0, 0, {}], [1, 0, { meadow: [[1, 2, 3, 4]] }],
  [-2, 1, { town: [[2]], meadow: [[6, 7, 0, 3]] }], [-1, 1, { meadow: [[3, 4, 5, 6]] }], [0, 1, { lane: [[2]], meadow: [[3, 4], [5, 6]] }], [1, 1, { town: [[1]], meadow: [[1, 4, 5, 6]] }],
];
COUNT_RAW.forEach(([, , d], i) => RAW.push([`Walled city, part ${i + 1}`, 0, { ...d, ...(d.meadow ? { city: 1 } : {}), block: 1 }]));
/** Causeways, manors and fairs (rules version 5, an option): the original's twelve tiles (its first printing), ours drawn.
 *  Eight carry a fair, two of them one kind; one town edge with a road to its gate may never become a manor. */
const FAIR_RAW = [
  ["Walled town with a fair", 2, { town: [[0, 1, 2, 3]], fair: 1 }],
  ["Three towns, a road to the east one's gate", 1, { town: [[3], [0], [1]], lane: [[2]], gate: [2], meadow: [[4], [5]], touch: [[1, 1], [1, 2]] }],
  ["Town across with a fair", 1, { town: [[3, 1]], meadow: [[0, 1], [4, 5]], fair: 1 }],
  ["Town edge, a road to its gate, three fields", 1, { town: [[3]], lane: [[1]], gate: [0], meadow: [[0, 1], [2], [3, 4, 5]], touch: [[1, 0], [2, 0]], nocastle: 1 }],
  ["Town edge, a road ending, a fair", 1, { town: [[0]], lane: [[2]], meadow: [[2, 3, 4, 5, 6, 7]], fair: 1 }],
  ["A fair in a field", 1, { meadow: [[0, 1, 2, 3, 4, 5, 6, 7]], fair: 1 }],
  ["Chapel in a town across", 1, { town: [[3, 1]], well: 2, meadow: [[0, 1], [4, 5]] }],
  ["Chapel by a straight road", 1, { lane: [[3, 1]], well: 1, meadow: [[7, 0, 1, 2], [3, 4, 5, 6]] }],
  ["A road ending at a tavern, a fair", 1, { lane: [[2]], inn: [0], meadow: [[0, 1, 2, 3, 4, 5, 6, 7]], fair: 1 }],
  ["Two roads ending at a fair", 1, { lane: [[0], [2]], meadow: [[5, 6, 7, 0], [1, 2, 3, 4]], fair: 1 }],
  ["Two roads ending at a fair, a tavern", 1, { lane: [[0], [2]], inn: [1], meadow: [[5, 6, 7, 0], [1, 2, 3, 4]], fair: 1 }],
];
for (const [name, , d] of FAIR_RAW) RAW.push([name, 0, d]);
/** A causeway carries a road over a tile from one field edge to the facing one: every kind with two facing field edges
 *  has a version with one laid across them (span 0 north to south, 1 east to west), never in a bag, put in place of the
 *  plain tile when a causeway is built on it. Its road is the kind's last feature, so the others keep their numbers. */
const SPAN_FROM = RAW.length;
RAW.slice(0, SPAN_FROM).forEach(([name, , d]) => {
  if (d.fount || d.block || d.river) return;
  const e = [0, 1, 2, 3].map((i) => (d.town || []).some((t) => t.includes(i)) || (d.lane || []).some((l) => l.includes(i)));
  for (const a of [0, 1]) if (!e[a] && !e[a + 2]) RAW.push([`${name}, ${a ? "bridged east to west" : "bridged north to south"}`, 0, { ...d, span: a + 1 }]);
});
/** Besieged towns (rules version 5, an option): the original's four siege tiles, one each, plain town kinds with a siege
 *  on the town. A town with a siege in it scores less when finished, nothing when not, and twice in fields. */
const SIEGE_RAW = [
  ["Town edge under siege", 1, { town: [[0]], meadow: [[2, 3, 4, 5, 6, 7]], siege: 1 }],
  ["Town edge and road, under siege", 1, { town: [[0]], lane: [[1, 3]], meadow: [[2, 7], [3, 4, 5, 6]], siege: 1 }],
  ["Town corner under siege", 1, { town: [[0, 3]], meadow: [[2, 3, 4, 5]], siege: 1 }],
  ["Town corner and road, under siege", 1, { town: [[0, 3]], lane: [[1, 2]], meadow: [[3, 4], [2, 5]], siege: 1 }],
];
for (const [name, , d] of SIEGE_RAW) RAW.push([name, 0, d]);
SIEGE_RAW.forEach(([name, , d]) => { // their causeway versions, after them
  const e = [0, 1, 2, 3].map((i) => (d.town || []).some((t) => t.includes(i)) || (d.lane || []).some((l) => l.includes(i)));
  for (const a of [0, 1]) if (!e[a] && !e[a + 2]) RAW.push([`${name}, ${a ? "bridged east to west" : "bridged north to south"}`, 0, { ...d, span: a + 1 }]);
});
/** Hermitages (rules version 5, an option): the original's five hermitage tiles, one each. A hermitage is a chapel in all
 *  but name (well: 1, hermit: 1): it scores as one, and a seat's steward on one challenges a steward on a chapel beside it. */
const HERMIT_RAW = [
  ["Hermitage in a field", 1, { well: 1, hermit: 1, meadow: [[0, 1, 2, 3, 4, 5, 6, 7]] }],
  ["Town edge and a hermitage", 1, { town: [[0]], well: 1, hermit: 1, meadow: [[2, 3, 4, 5, 6, 7]] }],
  ["Road to a hermitage", 1, { well: 1, hermit: 1, lane: [[2]], meadow: [[0, 1, 2, 3, 4, 5, 6, 7]] }],
  ["Town edge and a road to a hermitage", 1, { town: [[0]], well: 1, hermit: 1, lane: [[2]], meadow: [[2, 3, 4, 5, 6, 7]] }],
  ["Roads to a hermitage", 1, { well: 1, hermit: 1, lane: [[0], [2]], meadow: [[5, 6, 7, 0], [1, 2, 3, 4]] }],
];
for (const [name, , d] of HERMIT_RAW) RAW.push([name, 0, d]);
HERMIT_RAW.forEach(([name, , d]) => { // their causeway versions, after them
  const e = [0, 1, 2, 3].map((i) => (d.town || []).some((t) => t.includes(i)) || (d.lane || []).some((l) => l.includes(i)));
  for (const a of [0, 1]) if (!e[a] && !e[a + 2]) RAW.push([`${name}, ${a ? "bridged east to west" : "bridged north to south"}`, 0, { ...d, span: a + 1 }]);
});
/** Lake boats (rules version 5, an option): the original's eight lake tiles, three with a town edge. Every road on one
 *  ends at the lake in the middle; a boat joins two of those roads into one, chosen when the tile is laid and movable
 *  later (lake: 1). No causeway versions: none has two facing field edges. */
const LAKE_RAW = [
  ["Town edge, three roads to a lake", 3, { town: [[0]], lane: [[1], [2], [3]], meadow: [[2, 7], [3, 4], [5, 6]], lake: 1 }],
  ["Three roads to a lake", 4, { lane: [[1], [2], [3]], meadow: [[7, 0, 1, 2], [3, 4], [5, 6]], lake: 1 }],
  ["Four roads to a lake", 1, { lane: [[0], [1], [2], [3]], meadow: [[1, 2], [3, 4], [5, 6], [7, 0]], lake: 1 }],
];
for (const [name, , d] of LAKE_RAW) RAW.push([name, 0, d]);
/** Knolls and flocks (rules version 5, an option): the original's eighteen tiles. Eight stand on a knoll (knoll: 1: a
 *  tile laid there buries the next tile of the bag, and a steward on it breaks ties), eight carry vines (vine: 1: a
 *  finished chapel beside them scores 3 more each), two hold a chapel. split: an edge whose two halves are separate
 *  fields, so its middle joins nothing. */
const FLOCK_RAW = [
  ["Town edge, the field split, with vines", 2, { town: [[0]], meadow: [[7, 6, 5], [2, 3, 4]], vine: 1, split: [2] }],
  ["Two towns, one at a corner, with vines", 2, { town: [[0, 3], [1]], meadow: [[4, 5]], vine: 1 }],
  ["Town corner, on a knoll", 1, { town: [[0, 3]], meadow: [[4, 5, 2, 3]], knoll: 1 }],
  ["Two town edges at a corner, on a knoll", 1, { town: [[0], [3]], meadow: [[2, 3, 4, 5]], knoll: 1 }],
  ["Town corner, with vines", 1, { town: [[0, 3]], meadow: [[4, 5, 2, 3]], vine: 1 }],
  ["Two town edges, facing, on a knoll", 1, { town: [[0], [2]], meadow: [[6, 7], [2, 3]], knoll: 1 }],
  ["Two town edges, facing, with vines", 1, { town: [[3], [1]], meadow: [[0, 1], [4, 5]], vine: 1 }],
  ["Town edge and a road's end, on a knoll", 1, { town: [[0]], lane: [[2]], meadow: [[7, 6, 5], [2, 3, 4]], knoll: 1 }],
  ["Town edge, a road bending east to south, on a knoll", 1, { town: [[0]], lane: [[1, 2]], meadow: [[2, 6, 7, 5], [3, 4]], knoll: 1 }],
  ["Town edge, a road bending east to south, and a chapel", 1, { well: 1, town: [[0]], lane: [[1, 2]], meadow: [[2, 6, 7, 5], [3, 4]] }],
  ["A road to a chapel, and a road bending north to east", 1, { well: 1, lane: [[2], [0, 1]], meadow: [[3, 4, 5, 6, 7, 0], [1, 2]] }],
  ["Two town edges and a road's end, with vines", 1, { town: [[0], [3]], lane: [[2]], meadow: [[5], [2, 3, 4]], touch: [[0, 0]], vine: 1 }],
  ["Two road ends, facing, on a knoll", 1, { lane: [[0], [2]], meadow: [[1, 2, 3, 4], [5, 6, 7, 0]], knoll: 1 }],
  ["Two road ends at a corner, on a knoll", 1, { lane: [[3], [2]], meadow: [[7, 0, 1, 2, 3, 4], [5, 6]], knoll: 1 }],
  ["Town edge, a road bending south to west, on a knoll", 1, { town: [[0]], lane: [[2, 3]], meadow: [[7, 2, 3, 4], [6, 5]], knoll: 1 }],
  ["Three roads meet, with vines", 1, { lane: [[3, 1], [2]], meadow: [[7, 0, 1, 2], [3, 4, 5, 6]], vine: 1 }],
];
for (const [name, , d] of FLOCK_RAW) RAW.push([name, 0, d]);
/** Fairs and tumblers (rules version 5, an option): the original's twenty tiles. Twelve hold a pavilion (tent: 1), eight
 *  a tumblers' green (tumble: 1); the roads on them end at it. */
const TENT_RAW = [
  ["A tumblers' green", 1, { meadow: [[0, 1, 2, 3, 4, 5, 6, 7]], tumble: 1 }],
  ["A road's end at a tumblers' green", 1, { lane: [[2]], meadow: [[0, 1, 2, 3, 4, 5, 6, 7]], tumble: 1 }],
  ["Two road ends at a corner, at a tumblers' green", 3, { lane: [[2], [3]], meadow: [[0, 1, 2, 3, 4, 7], [5, 6]], tumble: 1 }],
  ["Two road ends, facing, at a tumblers' green", 2, { lane: [[0], [2]], meadow: [[1, 2, 3, 4], [5, 6, 7, 0]], tumble: 1 }],
  ["Three road ends at a tumblers' green", 1, { lane: [[0], [1], [2]], meadow: [[5, 6, 7, 0], [1, 2], [3, 4]], tumble: 1 }],
  ["A road's end at a pavilion", 1, { lane: [[2]], meadow: [[0, 1, 2, 3, 4, 5, 6, 7]], tent: 1 }],
  ["Two road ends at a corner, at a pavilion", 1, { lane: [[1], [2]], meadow: [[0, 1, 2, 5, 6, 7], [3, 4]], tent: 1 }],
  ["Two road ends, facing, at a pavilion", 1, { lane: [[3], [1]], meadow: [[0, 1, 2, 7], [3, 4, 5, 6]], tent: 1 }],
  ["Three road ends at a pavilion", 1, { lane: [[2], [3], [1]], meadow: [[0, 1, 2, 7], [5, 6], [3, 4]], tent: 1 }],
  ["Town edge and a pavilion", 1, { town: [[0]], meadow: [[2, 3, 4, 5, 6, 7]], tent: 1 }],
  ["Town edge, a road's end from the west, and a pavilion", 1, { town: [[0]], lane: [[3]], meadow: [[7], [2, 3, 4, 5, 6]], tent: 1 }],
  ["Town edge, a road's end from the south, and a pavilion", 2, { town: [[0]], lane: [[2]], meadow: [[5, 6, 7], [2, 3, 4]], tent: 1 }],
  ["Town edge, two road ends, and a pavilion", 1, { town: [[0]], lane: [[3], [1]], meadow: [[2], [7], [3, 4, 5, 6]], tent: 1 }],
  ["Two town edges, facing, and a pavilion", 1, { town: [[0], [2]], meadow: [[6, 7], [2, 3]], tent: 1 }],
  ["Two town edges at a corner, a road's end, and a pavilion", 1, { town: [[0], [1]], lane: [[2]], meadow: [[4], [5, 6, 7]], tent: 1 }],
  ["Town corner, two road ends, and a pavilion", 1, { town: [[0, 3]], lane: [[1], [2]], meadow: [[2], [3, 4], [5]], tent: 1 }],
];
for (const [name, , d] of TENT_RAW) RAW.push([name, 0, d]);
/** The original mix (Traditional): the 72 tiles of the base game, the start tile among them, kind by kind, as a list of
 *  counts (its edge patterns, banners, chapels and start tile; the drawings stay ours). Plain kinds by road: 2 chapels on a
 *  road, 4 in a field, 8 straight, 9 bending, 4 three-way, 1 four-way. Town kinds: 1 walled with a banner, 4 town edges
 *  with a road (the start tile is one), 5 town edges, 3 each with a road bending either way, 3 with three roads meeting,
 *  3 facing pairs and 2 corner pairs of town edges, town corners 3 plain, 2 with a banner, 3 with a road and 2 with a road
 *  and a banner, towns across 1 plain and 2 with a banner, towns on three sides 3 plain, 1 with a banner, 1 with a road
 *  and 2 with a road and a banner. No town gates. */
const ORIGINAL = {
  "Chapel in a field": 4, "Road to a chapel": 2, "Straight road": 8, "Bending road": 9, "Three roads meet": 4, "Four roads meet": 1,
  "Town edge": 5, "Town edge and road": 4, "Town edge, road bending east": 3, "Town edge, road bending west": 3, "Town gate": 0,
  "Two town edges, facing": 3, "Two town edges, at a corner": 2, "Town corner": 3, "Town corner with a banner": 2,
  "Town corner and road": 3, "Town corner and road, with a banner": 2, "Town across": 1, "Town across, with a banner": 2,
  "Town on three sides": 3, "Town on three sides, with a banner": 1, "Town on three sides, with a gate": 1,
  "Town on three sides, with a gate and a banner": 2, "Walled town with a banner": 1, "Town edge, three roads meet": 3,
};

/** A half of a meadow edge, as a port. */
const portOf = (h) => (h >> 1) * 3 + (h & 1 ? 2 : 0);

function compile([name, count, d]) {
  // the fountain square: one well, every port its own, joined to nothing (shape and touching skip it)
  if (d.fount) return { name, count, edge: [MEADOW, MEADOW, MEADOW, MEADOW], port: Array(12).fill(0), feats: [{ kind: "well" }], ports: [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]], fount: 1 };
  const feats = [], port = Array(12).fill(-1), edge = [MEADOW, MEADOW, MEADOW, MEADOW];
  for (const edges of d.town || []) {
    const f = feats.length;
    feats.push({ kind: "town", edges, market: Array.isArray(d.market) ? (d.market.includes(f) ? 1 : 0) : f === 0 ? +d.market || 0 : 0, ...(d.hall && f === 0 ? { hall: 1 } : {}), ...(d.ware && d.ware[1] === f ? { ware: d.ware[0] } : {}) });
    for (const e of edges) { edge[e] = TOWN; for (let q = 0; q < 3; q++) port[e * 3 + q] = f; }
  }
  const city = d.city ? feats.push({ kind: "town", edges: [], market: 0, city: 1 }) - 1 : -1; // the walled city: one finished town, no port
  (d.lane || []).forEach((edges, i) => {
    const f = feats.length;
    feats.push({ kind: "lane", edges, gate: d.gate?.[i] ?? -1, ...(d.inn?.includes(i) ? { inn: 1 } : {}) });
    for (const e of edges) { edge[e] = LANE; port[e * 3 + 1] = f; }
  });
  for (const halves of d.meadow || []) {
    const f = feats.length;
    feats.push({ kind: "meadow", halves, towns: [], well: 0, ...(d.herd && !feats.some((G) => G.kind === "meadow") ? { herd: 1 } : {}) });
    for (const h of halves) port[portOf(h)] = f;
  }
  for (let e = 0; e < 4; e++) if (edge[e] === MEADOW) port[e * 3 + 1] = d.split?.includes(e) ? -1 : port[e * 3]; // the middle of a meadow edge: the meadow either side of it
  if (d.well) { feats.push({ kind: "well" }); if (d.well === 1) feats.find((F) => F.kind === "meadow").well = 1; } // the well stands in the tile's meadow (2: in its town)
  if (d.orchard) feats.push({ kind: "orchard" }); // scores as a well does, but a meadow does not count it
  (d.river || []).forEach((edges) => {
    const f = feats.length;
    feats.push({ kind: "river", edges });
    for (const e of edges) { edge[e] = RIVER; port[e * 3 + 1] = f; }
  });
  if (d.span) { const a = d.span - 1, f = feats.push({ kind: "lane", edges: [a, a + 2], gate: -1, span: 1 }) - 1; for (const e of [a, a + 2]) { edge[e] = LANE; port[e * 3 + 1] = f; } } // a causeway, last
  // which towns each meadow touches: a town port next to one of its ports, going round the edge of the tile
  feats.forEach((F, f) => {
    if (F.kind !== "meadow") return;
    for (let i = 0; i < 12; i++) if (port[i] === f) for (const j of [(i + 1) % 12, (i + 11) % 12]) { const g = port[j]; if (g >= 0 && feats[g].kind === "town" && !F.towns.includes(g)) F.towns.push(g); }
    if (!F.halves.length) feats.forEach((G, g) => { if (G.kind === "town") F.towns.push(g); }); // a field with no edge: ringed by the tile's towns
    const m = feats.filter((G) => G.kind === "meadow").indexOf(F);
    for (const [a, t] of d.touch || []) if (a === m && !F.towns.includes(t)) F.towns.push(t);
    if (city >= 0) F.towns.push(city);
    F.towns.sort((a, b) => a - b);
  });
  const ports = feats.map((_, f) => port.flatMap((g, i) => (g === f ? [i] : [])));
  return { name, count, edge, port, feats, ports, ...(d.hill ? { hill: 1 } : {}), ...(d.vine ? { vine: 1 } : {}), ...(d.knoll ? { knoll: 1 } : {}), ...(d.split ? { split: d.split } : {}), ...(d.tent ? { tent: 1 } : {}), ...(d.tumble ? { tumble: 1 } : {}), ...(d.bridge ? { bridge: 1 } : {}), ...(d.sty ? { sty: 1 } : {}), ...(d.wyrm ? { wyrm: 1 } : {}), ...(d.ring ? { ring: 1 } : {}), ...(d.lady !== undefined ? { lady: d.lady } : {}), ...(d.tower ? { tower: 1 } : {}), ...(d.block ? { block: 1 } : {}), ...(d.fair ? { fair: 1 } : {}), ...(d.nocastle ? { nocastle: 1 } : {}), ...(d.siege ? { siege: 1 } : {}), ...(d.hermit ? { hermit: 1 } : {}), ...(d.lake ? { lake: 1 } : {}), ...(d.span ? { span: d.span } : {}) };
}

export const KINDS = RAW.map(compile);
/** The tile that starts every countryside, laid before the first turn: a plain straight lane (rules version 2). */
export const START = KINDS.findIndex((K) => K.name === "Straight road");
/** The two mixes: how many of each kind, and the tile each starts from. The original starts from a town edge and lane. */
export const MIXES = {
  ours: { counts: KINDS.map((K) => K.count), start: START },
  original: { counts: KINDS.map((K) => ORIGINAL[K.name] ?? 0), start: KINDS.findIndex((K) => K.name === "Town edge and road") },
};
/** Each kind's turns that differ: a straight lane turned twice is the same tile, so it is offered once. */
export const ROTS = KINDS.map((K) => {
  const seen = [], out = [];
  for (let r = 0; r < 4; r++) {
    const names = new Map(), sig = Array.from({ length: 12 }, (_, i) => { const f = K.port[(i - 3 * r + 12) % 12]; if (!names.has(f)) names.set(f, names.size); return `${names.get(f)}${K.feats[f]?.kind[0] ?? "-"}`; }).join();
    if (!seen.includes(sig)) { seen.push(sig); out.push(r); }
  }
  return out;
});

/** What a kind turned r times has on edge e. */
export const edgeOf = (k, r, e) => KINDS[k].edge[(e - r + 4) % 4];
/** The feature on port i of a kind turned r times. */
export const featAt = (k, r, i) => KINDS[k].port[(i - 3 * r + 12) % 12];

/** The river tiles by name; the orchard version of each plain kind that has one. */
export const RIVER_KINDS = RIVER_RAW.map(([name, n]) => [KINDS.findIndex((K) => K.name === name), n]);
/** The second river's tiles: its spring, its fork, the rest, its two ponds (the one under the smoking hill last). */
export const RIVER2_KINDS = RIVER2_RAW.map(([name, n]) => [KINDS.findIndex((K) => K.name === name), n]);
/** Taverns and great halls: how many of each kind the add-on puts in the box. */
export const TAVERN_KINDS = TAVERNS_RAW.map(([name, n]) => [KINDS.findIndex((K) => K.name === name), n]);
/** Traders and masons: how many of each kind the add-on puts in the box. */
export const TRADER_KINDS = TRADERS_RAW.map(([name, n]) => [KINDS.findIndex((K) => K.name === name), n]);
/** A mix's counts with the traders' tiles added. */
export const WYRM_KINDS = WYRM_RAW.map(([name, n]) => [KINDS.findIndex((K) => K.name === name), n]);
/** The towers' tiles, and a mix's counts with them added. */
export const TOWER_KINDS = TOWER_RAW.map(([name, n]) => [KINDS.findIndex((K) => K.name === name), n]);
/** The reeves' tiles, a mix's counts with them added, and the fountain square's kind. */
export const REEVE_KINDS = REEVE_RAW.map(([name, n]) => [KINDS.findIndex((K) => K.name === name), n]);
export const withReeves = (counts) => { const c = [...counts]; for (const [k, n] of REEVE_KINDS) c[k] += n; return c; };
export const FOUNT = KINDS.findIndex((K) => K.fount);
/** The crown and the bandit's tiles, and a mix's counts with them added. */
/** The walled city's twelve kinds, each with its place in the block: [kind, x, y]. */
export const COUNT_KINDS = COUNT_RAW.map(([x, y], i) => [KINDS.findIndex((K) => K.name === `Walled city, part ${i + 1}`), x, y]);
export const CROWN_KINDS = CROWN_RAW.map(([name, n]) => [KINDS.findIndex((K) => K.name === name), n]);
export const withCrown = (counts) => { const c = [...counts]; for (const [k, n] of CROWN_KINDS) c[k] += n; return c; };
export const withTowers = (counts) => { const c = [...counts]; for (const [k, n] of TOWER_KINDS) c[k] += n; return c; };
export const withWyrm = (counts) => { const c = [...counts]; for (const [k, n] of WYRM_KINDS) c[k] += n; return c; };
export const withTraders = (counts) => { const c = [...counts]; for (const [k, n] of TRADER_KINDS) c[k] += n; return c; };
export const FAIR_KINDS = FAIR_RAW.map(([name, n]) => [KINDS.findIndex((K) => K.name === name), n]);
export const withFairs = (counts) => { const c = [...counts]; for (const [k, n] of FAIR_KINDS) c[k] += n; return c; };
/** The besieged towns' four tiles, and a mix's counts with them added. */
export const SIEGE_KINDS = SIEGE_RAW.map(([name, n]) => [KINDS.findIndex((K) => K.name === name), n]);
export const withSieges = (counts) => { const c = [...counts]; for (const [k, n] of SIEGE_KINDS) c[k] += n; return c; };
/** The hermitages' five tiles, and a mix's counts with them added. */
export const HERMIT_KINDS = HERMIT_RAW.map(([name, n]) => [KINDS.findIndex((K) => K.name === name), n]);
export const LAKE_KINDS = LAKE_RAW.map(([name, n]) => [KINDS.findIndex((K) => K.name === name), n]);
export const withLakes = (counts) => { const c = [...counts]; for (const [k, n] of LAKE_KINDS) c[k] += n; return c; };
export const FLOCK_KINDS = FLOCK_RAW.map(([name, n]) => [KINDS.findIndex((K) => K.name === name), n]);
/** A mix's counts with the knolls and flocks tiles added. */
export const withFlocks = (counts) => { const c = [...counts]; for (const [k, n] of FLOCK_KINDS) c[k] += n; return c; };
export const TENT_KINDS = TENT_RAW.map(([name, n]) => [KINDS.findIndex((K) => K.name === name), n]);
/** A mix's counts with the fairs and tumblers tiles added. */
export const withTents = (counts) => { const c = [...counts]; for (const [k, n] of TENT_KINDS) c[k] += n; return c; };
/** Lake boats: for a lake kind, each pair of its roads a boat may join, as [feature, feature]; null for any other kind. */
export const PAIRS = KINDS.map((K) => {
  if (!K.lake) return null;
  const lanes = K.feats.flatMap((F, f) => (F.kind === "lane" ? [f] : [])), out = [];
  for (let i = 0; i < lanes.length; i++) for (let j = i + 1; j < lanes.length; j++) out.push([lanes[i], lanes[j]]);
  return out;
});
export const withHermits = (counts) => { const c = [...counts]; for (const [k, n] of HERMIT_KINDS) c[k] += n; return c; };
/** Each kind's causeway versions, [north to south, east to west] (-1 where it can take none), and each version's plain kind. */
export const SPANS = KINDS.map(() => [-1, -1]);
export const BASE = KINDS.map((_, k) => k);
KINDS.forEach((K, v) => { if (!K.span) return; const k = KINDS.findIndex((P) => P.name === K.name.replace(/, bridged (north to south|east to west)$/, "")); SPANS[k][K.span - 1] = v; BASE[v] = k; });
/** A mix's counts with the taverns and great halls added. */
export const withTaverns = (counts) => { const c = [...counts]; for (const [k, n] of TAVERN_KINDS) c[k] += n; return c; };
const variants = (list) => Object.fromEntries(Object.entries(list).map(([name, n]) => [KINDS.findIndex((K) => K.name === name), [KINDS.findIndex((K) => K.name === `${name}, with an orchard`), n]]));
export const ORCHARD_OF = variants(ORCHARDS);
export const GARDEN_OF = variants(GARDENS);
const turnInto = (counts, of) => { const c = [...counts]; for (const [k, [o, n]] of Object.entries(of)) { const m = Math.min(n, c[k]); c[k] -= m; c[o] += m; } return c; };
/** A mix's counts with the orchards in: that many of each plain kind turned into its orchard version. */
export const withOrchards = (counts) => turnInto(counts, ORCHARD_OF);
/** A mix's counts with the original's gardens in (rules version 5): one each of eight kinds turned into its orchard version. */
export const withGardens = (counts) => turnInto(counts, GARDEN_OF);
/** A mix in an order that keeps every share even along it, so a shorter bag has nearly the same mix. */
export function evenOrder(counts) {
  const all = counts.reduce((a, b) => a + b, 0), out = [], used = counts.map(() => 0);
  for (let n = 1; n <= all; n++) {
    let best = -1;
    counts.forEach((c, k) => { if (used[k] < c && (best < 0 || c * n - used[k] * all > counts[best] * n - used[best] * all)) best = k; });
    used[best]++;
    out.push(best);
  }
  return out;
}
for (const M of Object.values(MIXES)) { M.size = M.counts.reduce((a, b) => a + b, 0); M.order = evenOrder(M.counts); }
/** Our full mix and its even order. */
export const MIX = MIXES.ours.size;
export const ORDER = MIXES.ours.order;
/** How many tiles a bag holds, by length and by the number of seats (2 to 5): always whole rounds, so every seat lays as many. */
export const LENGTHS = { short: [36, 45, 52, 55], normal: [48, 60, 76, 75], long: [64, 75, 88, 90] };
/** "full" (rules version 4): the whole box but its start tile, at every number of seats, as the original plays; not whole rounds. */
export const fullOf = (mix) => MIXES[mix].size - 1;
