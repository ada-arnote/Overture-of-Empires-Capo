// SPDX-License-Identifier: AGPL-3.0-or-later
// Styles, as data. A style is a palette, a set of finishes, a lamp, a surface, a table to lie on and a named set of models:
// nothing in the grounds, the mesh layer or the recipes knows one style from another, so a new style is a new entry here
// (and, for sculpted sets, a pack of models to fetch), never new code. Packs are data; features are code, written once.
// A style never sets the camera, the rules, the seats' colours or the page's own bars and menus.
/** The palette's slots, by name. Recipes paint with these, never with a colour of their own. */
export const SLOT = { metal: 0, wood: 1, stone: 2, roof: 3, thatch: 4, wall: 5, pine: 6, leaf: 7, snow: 8, gold: 9, cloth: 10, hull: 11, dark: 12, field: 13, iron: 14, bone: 15 };

/** War table, the default and the root of the others: matte painted miniatures on a walnut table. Every key a style may set is here. */
const WAR = {
  name: "War table",
  set: "code", // which models: the ones made in code
  pack: "", // a sculpted set to fetch on top of them (a file in site/models/), or none
  sculpt: ["figures", "ships", "buildings"], // figures hook: which sorts of sculpted pieces it wears in 3D, fetched when first shown (src/map/figures.js); [] keeps to the code-made set
  models: {}, // one model in place of another, by name: { foot: "army" } stands a block where a soldier would be; "" stands nothing
  kit: { base: 1, cast: 0 }, // the recipes' own settings: how wide a piece's base is; cast 1: figures in plain metal, the owner's enamel on base, shield and flag
  scale: 1, // pieces larger or smaller
  outline: 0, // a dark line round every model, in screen points; 0 for none
  pal: [[142, 150, 162], [104, 76, 54], [146, 142, 134], [142, 70, 56], [190, 158, 92], [214, 204, 180], [44, 82, 62], [70, 112, 66], [238, 240, 240], [214, 176, 84], [232, 224, 202], [112, 80, 56], [40, 34, 32], [200, 170, 92], [74, 78, 86], [226, 220, 204]],
  // the finishes, by row: matte paint, the owner's enamel, metal, the ground's own colour. Each: how much the lamp adds, shine, how tight the shine is, rim light
  fin: [[0.62, 0.04, 12, 0.05], [0.6, 0.16, 28, 0.07], [0.5, 0.42, 20, 0.1], [0.62, 0.02, 10, 0.03]],
  sun: [-0.6, -0.8, 1.3], // where the lamp is: up and to the left, as on a drawn map
  amb: [0.54, 0.14, 0.7], // light with no lamp, more of it from above, and how dark a cast shadow is on a model
  tone: [0.92, 0.14], // the owner's colour as paint on a miniature: a little darker and greyer than on a screen
  glow: [0, 0], // the owner's colour as light: how strongly a piece's edges glow with it, and how much its body is dimmed to show the glow
  steps: 0, // the lamp in two soft bands, as on a toy (how soft the step is); 0 for smooth light
  grade: [1, 1, 1, 0], // the last word on every colour: a tint (r, g, b, 1 for none), and how much darker the corners are
  ground: 0.36, // how dark a cast shadow is on the ground
  // the ground: paper grain, how strongly heights are lit, how deep a tile's rim is cut, gloss on water and wet ink;
  // wash: every colour drawn toward one (r, g, b, how far); own: how much of that wash lies on owned land; hatch: slopes drawn as pen strokes;
  // ruled: water drawn with ruled lines; edge: how heavy the ink lines are; rim: the line between cells in a colour of its own (r, g, b, how strong);
  // wood: grain on every tile; contour: lit lines along the heights (r, g, b, how strong) every `spacing`; sea: the water drawn toward a colour (r, g, b, how far)
  surface: { grain: 1, relief: 1, bevel: 1, gloss: 1, wash: [0, 0, 0, 0], own: 0.7, hatch: 0, ruled: 0, edge: 1, rim: [0, 0, 0, 0], wood: 0, contour: [0, 0, 0, 0], spacing: 12, sea: [0, 0, 0, 0] },
  map: { tint: 0.56, relief: 1, wash: [0, 0, 0, 0] }, // Capo's world: how much of the owner's colour lies over the land's own, how strongly its heights are lit, and a wash as above
  // the cloth, the line round it, and the wood: how bright, how far toned to one colour (tone); grid: faint lines on the table
  table: { baize: [14, 27, 51], rule: [184, 196, 212], wood: [0.8, 0.35], tone: [77, 48, 31], grid: 0 },
  seats: "standard", // the seat colours this style shows until the player chooses (SEATS)
  // a game's own ground colours, by game and role ({ glass: { sea: rgb, goods: [rgb, ...] } }); a game keeps its own where none is given (groundOf).
  // A game's entry may also give its own table and surface (only the values it changes), laid over the style's on that game's board (wear)
  lands: {},
  // lamplight: what changes when the page is in its Lamplight theme (any of the keys above; tables and surfaces as a whole)
  lamp: { sun: [-0.9, -0.5, 0.9], amb: [0.46, 0.12, 0.78], grade: [1.05, 0.94, 0.8, 0.22] },
};
/** A style from another: only what differs is listed, and a table, surface or map lists only the values it changes. */
const from = (base, o) => Object.fromEntries(Object.entries({ ...base, ...o }).map(([k, v]) => [k, base[k] && o[k] && !Array.isArray(v) && typeof v === "object" && k !== "models" && k !== "lamp" && k !== "lands" ? { ...base[k], ...v } : v]));

export const STYLES = {
  war: WAR,
  // paper and ink: a survey chart on the desk, with stained blocks stamped with map symbols in place of figures
  campaign: from(WAR, {
    name: "Campaign map",
    models: { foot: "army", horse: "armour", gun: "guns", unit1: "army", unit2: "guns", unit3: "armour", unit4: "leader", hill: "", peak: "" },
    pal: [[120, 126, 138], [124, 96, 70], [150, 150, 150], [96, 104, 128], [176, 164, 132], [226, 226, 222], [72, 96, 92], [96, 116, 100], [240, 242, 244], [178, 160, 112], [228, 226, 218], [116, 96, 76], [27, 42, 68], [186, 176, 140], [70, 78, 96], [238, 236, 228]],
    fin: [[0.34, 0.02, 10, 0.02], [0.34, 0.04, 14, 0.03], [0.34, 0.1, 14, 0.04], [0.3, 0.02, 10, 0.02]],
    amb: [0.74, 0.1, 0.4], tone: [0.82, 0.3], ground: 0.2,
    surface: { grain: 1.7, relief: 0.4, bevel: 0.3, gloss: 0, wash: [233, 237, 242, 0.5], own: 0.3, hatch: 0.55, ruled: 0.3, edge: 1.25 },
    map: { tint: 0.4, relief: 0.75, wash: [233, 237, 242, 0.55] },
    table: { baize: [36, 52, 78], rule: [206, 214, 226], wood: [0.66, 0.6] },
    lamp: { amb: [0.66, 0.1, 0.45], grade: [1.02, 0.96, 0.86, 0.14] }, // a desk lamp on the chart
  }),
  // high clarity: flat, outlined, no texture, larger pieces; the same in lamplight, with no vignette
  clear: from(WAR, {
    name: "Clear",
    scale: 1.15, outline: 1.6,
    sculpt: ["ships", "buildings"], // figures hook: the code-made figures read more clearly at a glance than slender sculpted ones
    fin: [[0.3, 0, 10, 0], [0.3, 0, 10, 0], [0.3, 0.06, 12, 0], [0.3, 0, 10, 0]],
    amb: [0.82, 0.06, 0.25], tone: [1, 0], ground: 0.14,
    surface: { grain: 0, relief: 0.3, bevel: 0.7, gloss: 0, edge: 1.45 },
    map: { tint: 0.86, relief: 0.35 },
    table: { baize: [14, 18, 26], rule: [232, 238, 246], wood: [0.42, 0.9] },
    lamp: {},
  }),
  // turned and painted hardwood on routed wooden tiles, in a light oak tray lined with felt; soft two-step light
  toys: from(WAR, {
    name: "Wooden toys",
    kit: { base: 1.12, cast: 0 },
    pal: [[204, 168, 120], [182, 138, 92], [196, 186, 168], [196, 72, 56], [222, 186, 110], [244, 236, 218], [52, 132, 84], [92, 168, 84], [250, 250, 246], [236, 188, 64], [240, 232, 212], [176, 122, 72], [58, 44, 36], [226, 196, 104], [120, 108, 98], [246, 238, 222]],
    fin: [[0.66, 0.12, 18, 0.05], [0.62, 0.3, 30, 0.06], [0.62, 0.2, 18, 0.05], [0.64, 0.04, 10, 0.03]], // satin varnish; the bases are bare wood
    sun: [-0.5, -0.7, 1.5], amb: [0.66, 0.12, 0.55], tone: [1, 0.04], steps: 0.07, ground: 0.26,
    surface: { grain: 0.3, relief: 0.75, bevel: 1.5, gloss: 0.7, wash: [252, 236, 206, 0.12], own: 0.3, wood: 1, edge: 0.9, sea: [64, 132, 176, 0.4] }, // painted blue sea tiles
    map: { tint: 0.64, relief: 0.8, wash: [252, 236, 206, 0.12] },
    table: { baize: [44, 86, 64], rule: [222, 190, 140], wood: [1.3, 0.5], tone: [196, 152, 100] },
    lamp: { sun: [-0.8, -0.5, 1], amb: [0.56, 0.12, 0.65], grade: [1.06, 0.94, 0.8, 0.18] }, // warm room light
  }),
  // cast pewter on a cloisonne plate: silver wire between cells, deep blue glass for the sea, brass only as trim
  pewter: from(WAR, {
    name: "Pewter and brass",
    kit: { base: 1.3, cast: 1 }, // larger enamel bases, so an owner reads on every piece
    pal: [[160, 164, 170], [118, 120, 124], [150, 152, 156], [128, 130, 136], [142, 142, 140], [176, 178, 182], [104, 110, 112], [120, 128, 124], [214, 218, 222], [184, 152, 86], [228, 226, 218], [112, 114, 120], [46, 48, 54], [168, 164, 150], [86, 90, 98], [210, 210, 206]],
    fin: [[0.5, 0.36, 22, 0.16], [0.56, 0.4, 44, 0.08], [0.5, 0.5, 26, 0.16], [0.6, 0.06, 14, 0.04]], // satin metal everywhere; enamel glossier
    sun: [-0.55, -0.75, 1.2], amb: [0.5, 0.16, 0.72], tone: [0.96, 0], ground: 0.38,
    surface: { grain: 0.2, relief: 0.8, bevel: 1.2, gloss: 1.5, wash: [222, 224, 232, 0.2], own: 0, rim: [214, 220, 230, 0.9], edge: 1.1, sea: [16, 40, 118, 0.7] },
    map: { tint: 0.66, relief: 0.8, wash: [222, 224, 232, 0.2] },
    table: { baize: [26, 34, 70], rule: [206, 212, 222], wood: [0.5, 0.7], tone: [40, 32, 30] }, // a velvet surround
    lamp: { sun: [-0.85, -0.55, 0.95], amb: [0.42, 0.16, 0.8], grade: [1.03, 0.95, 0.86, 0.26] },
  }),
  // a situation room: dark glass, lit contours, acrylic blocks lit at the edges in the owner's colour. Nothing moves while the board is idle
  modern: from(WAR, {
    name: "Modern command",
    models: { foot: "army", horse: "armour", gun: "guns", unit1: "army", unit2: "guns", unit3: "armour", unit4: "leader", hill: "", peak: "" },
    pal: [[72, 80, 92], [62, 68, 78], [84, 92, 104], [70, 80, 96], [100, 104, 100], [140, 150, 164], [36, 64, 68], [42, 76, 74], [200, 214, 228], [210, 220, 230], [120, 130, 144], [52, 58, 68], [14, 16, 22], [80, 96, 90], [60, 66, 76], [226, 236, 246]],
    fin: [[0.44, 0.08, 18, 0.12], [0.36, 0.22, 36, 0.16], [0.44, 0.3, 24, 0.16], [0.4, 0.02, 10, 0.06]],
    amb: [0.34, 0.1, 0.6], tone: [0.8, 0.12], glow: [0.9, 0.3], ground: 0.3,
    surface: { grain: 0.25, relief: 0.6, bevel: 0.6, gloss: 0.5, wash: [22, 26, 34, 0.88], own: 0, edge: 0.9, rim: [92, 136, 176, 0.5], contour: [120, 196, 236, 0.6], spacing: 10, sea: [10, 42, 82, 0.72] },
    map: { tint: 0.7, relief: 0.7, wash: [14, 20, 32, 0.8] },
    table: { baize: [30, 36, 46], rule: [120, 170, 210], wood: [1, 0.94], tone: [44, 52, 64], grid: 0.5 }, // daylight: smoked glass
    seats: "safe",
    lamp: { amb: [0.24, 0.08, 0.66], grade: [0.94, 0.97, 1.04, 0.2], table: { baize: [12, 16, 22], rule: [100, 160, 204], wood: [1, 0.97], tone: [18, 22, 30], grid: 0.6 } }, // lamplight: darker glass
  }),
  // Traditional (the Traditional skin): each board in the look players of its genre know, drawn by our own code.
  // Plain flat hexes in the genre's usual colours, a blue sea, and simple painted wooden tokens: cubes, stacked discs, houses, castles, flags.
  // Only conventional colours and simple shapes; no art, names or marks of any published game. Looks only: rules, saves and replays never see it.
  traditional: from(WAR, {
    name: "Traditional",
    sculpt: [], // our simple code-made tokens only
    models: { foot: "cube", horse: "cubes", gun: "oblong", unit1: "stack1", unit2: "stack2", unit3: "stack3", unit4: "stack4", hall: "fortress", castle: "fortress", depot: "homestead", town: "manor", hut: "", sheep: "", hill: "", peak: "", army: "cube", armour: "cubes", guns: "oblong", leader: "banner" },
    pal: [[150, 150, 156], [176, 128, 78], [168, 164, 156], [176, 58, 44], [214, 178, 96], [240, 232, 214], [52, 120, 64], [86, 156, 72], [248, 248, 248], [232, 186, 52], [236, 228, 210], [150, 102, 60], [34, 30, 28], [222, 192, 90], [92, 94, 100], [244, 238, 224]],
    fin: [[0.5, 0.08, 14, 0.04], [0.48, 0.2, 26, 0.05], [0.48, 0.24, 20, 0.06], [0.46, 0.02, 10, 0.02]], // painted wood, a little satin; the ground flat
    sun: [-0.5, -0.7, 1.5], amb: [0.7, 0.1, 0.5], tone: [1, 0], ground: 0.22,
    surface: { grain: 0, relief: 0.3, bevel: 0.8, gloss: 0.3, own: 0, edge: 1.2, rim: [36, 32, 30, 0.35], sea: [46, 112, 188, 0.62] }, // flat printed hexes with a dark line between, a clear blue sea
    map: { tint: 0.8, relief: 0.4 },
    table: { baize: [30, 66, 112], rule: [226, 232, 240], wood: [0.6, 0.6], tone: [120, 84, 52] },
    lands: {
      // settle and trade: grain yellow, ore grey, brick red, lumber green for our four goods (Grain, Glass, Clay, Salt), matching the
      // Traditional words (src/skins/skins.js: glass ore, clay brick, salt lumber); desert sand for waste
      // glyphs: each good's symbol under those names (src/map/glyphs.js): the ear of wheat, a rock for ore, the bricks, a tree for lumber
      // Traditional's fifth good (ruling 175), wool: a light pasture green beside lumber's darker one, and the fleece's own symbol
      glass: { sea: [56, 120, 190], goods: [[236, 196, 58], [150, 152, 158], [198, 92, 60], [52, 128, 62], [146, 198, 92]], waste: [222, 202, 150], glyphs: [0, 4, 2, 5, 6] },
      // world conquest: each continent its own flat colour, on a pale blue sea
      banners: { sea: [126, 172, 214], continents: [[232, 204, 84], [124, 178, 92], [222, 138, 76], [164, 130, 192], [214, 112, 112], [176, 136, 96], [96, 170, 186], [200, 196, 96], [222, 150, 186], [140, 160, 210]] },
      // hex island war: plain green land, blue sea; fill: owned land in its owner's flat colour, not a rim (seat patterns stay over it)
      fable: { sea: [52, 112, 184], shallow: [84, 144, 204], land: [[118, 178, 82], [118, 178, 82], [118, 178, 82]], fill: 1 },
      // real-time territory: flat solid fills
      inch: { sea: [70, 130, 196], land: [[224, 224, 216], [224, 224, 216], [224, 224, 216]], hill: [176, 172, 160] },
      // secret orders: a classic printed map, pale cream land lightly tinted by its holder (tint: how much), a clear blue sea, on a dark blue cloth with a pale rule
      margins: { land: [[240, 230, 204], [232, 220, 190]], sea: [92, 156, 212], shore: [40, 82, 128], tint: 0.5, cloth: [34, 62, 104], rule: [214, 224, 238] },
      // tile laying: a sunny countryside, bright green fields, pale sandy roads, tan towns in brown walls, red roofs; the tiles on a plain
      // wooden board. pal: the tabletop's colours by name (src/map/tilemodels.js TILE_SLOT); flat: the flat board's (site/squareboard.js)
      tile: {
        pal: { meadow: [108, 164, 62], grass: [90, 146, 52], lane: [240, 230, 200], cobble: [190, 172, 140], plaster: [230, 208, 162], wall: [150, 118, 84], roof: [184, 62, 44], water: [66, 128, 180], stone: [204, 200, 190], pine: [40, 104, 48], trunk: [112, 80, 50], earth: [124, 98, 66] },
        flat: { meadow: [108, 164, 62], meadow2: [92, 148, 52], lane: [240, 230, 200], laneEdge: [150, 128, 92], town: [222, 192, 140], wall: [118, 86, 54], roof: [184, 62, 44], roof2: [148, 48, 34], well: [66, 128, 180], stone: [204, 200, 190] },
        table: { baize: [176, 138, 92], rule: [244, 232, 204], tone: [150, 104, 62] },
      },
      // stacking: a pale wooden board with thin dark ruled lines between the cells, on a darker wooden table
      stacking: { cells: [[222, 190, 138], [214, 181, 128], [228, 197, 146]], surface: { wood: 1, grain: 0, relief: 0.2, rim: [74, 48, 28, 0.8], edge: 0.8 }, table: { baize: [118, 82, 50], rule: [236, 220, 186], tone: [104, 68, 40] } },
      // garden: a pale wooden board with a darker bed, a clear blue-green pond and thin lines between the cells, on a deep red cloth
      garden: { soil: [[226, 196, 148], [218, 188, 138], [232, 203, 156]], bed: [196, 156, 104], water: [86, 150, 172], surface: { wood: 1, grain: 0, rim: [96, 64, 36, 0.55] }, table: { baize: [120, 40, 36], rule: [236, 214, 170], tone: [110, 72, 44] } },
    },
    lamp: { amb: [0.6, 0.1, 0.55], grade: [1.03, 0.97, 0.9, 0.12] },
  }),
};
/** Where the player's choice of style is kept, the same for every game. */
export const STYLE_KEY = "capo-style";
/** The style of a name, or the default. */
export const styleOf = (name) => STYLES[name] || STYLES.war;
/** A game's own ground colour in a style: the style's (lands[game][role]) if it gives one, else the game's own. Looks only. */
export const groundOf = (name, game, role, own) => styleOf(name).lands?.[game]?.[role] ?? own;
/** The styles a board that only takes a game's own colours can wear: the default and every style with an entry for that game (any entry, with no game). */
export const stylesFor = (game = "") => Object.entries(STYLES).filter(([k, v]) => k === "war" || (game ? v.lands?.[game] : Object.keys(v.lands || {}).length)).map(([k, v]) => [k, v.name]);
/** A style as it is worn: in daylight as written, in lamplight with its lamp's values over it; on a game's board, with that game's own table and surface over those. */
export const wear = (name, light = "day", pieces = null, game = "") => {
  const s = withPieces(styleOf(name), pieces), lit = light === "lamp" ? { ...s, ...s.lamp } : s, own = game ? s.lands?.[game] : null;
  const worn = own && (own.table || own.surface) ? { ...lit, table: { ...lit.table, ...own.table }, surface: { ...lit.surface, ...own.surface } } : lit;
  return cloth ? { ...worn, table: { ...worn.table, baize: cloth.baize, rule: cloth.rule } } : worn;
};
let cloth = null;
/** "Table cloth follows the look" (ruling 166 point 2, site/tablelook.js): the cloth and the rule round the board in the
 *  look's ground and line, as [r, g, b] each; null (the default) for the style's own. Nothing else on a board changes:
 *  land, water, models, finishes, lamp and seat colours stay the style pack's. */
export const clothOver = (c) => { cloth = c ? Object.freeze({ baize: Object.freeze([...c.baize]), rule: Object.freeze([...c.rule]) }) : null; };
/** A style with another piece set: "models" the default (War table's), "tokens" the Traditional pack's simple tokens; anything
 *  else keeps the style's own. Only which models stand on the board changes (a skin file's pieces field, src/skins/skins.js). */
export const withPieces = (s, pieces) => {
  const from = pieces === "models" ? STYLES.war : pieces === "tokens" ? STYLES.traditional : null;
  return from && from !== s ? { ...s, models: from.models, sculpt: from.sculpt } : s;
};

// Seat colours: a setting of their own, in every style and game (ruling 147). Standard keeps what each player chose to wear;
// the others put a tested set on the seats in order, and keep to it whatever was chosen. High contrast has a set for light boards
// and one for dark ones. Checked by the gate (tools/check.mjs): contrast on every style's board, colour vision, greyscale.
export const SEATS = {
  standard: { name: "Standard" },
  safe: { // Okabe and Ito's set; on a dark board their yellow takes the place of their dark blue
    name: "Colour-blind safe",
    light: [["Blue", [0, 114, 178]], ["Orange", [230, 159, 0]], ["Green", [0, 158, 115]], ["Purple", [204, 121, 167]], ["Vermilion", [213, 94, 0]], ["Sky", [86, 180, 233]]],
    dark: [["Sky", [86, 180, 233]], ["Orange", [230, 159, 0]], ["Green", [0, 158, 115]], ["Purple", [204, 121, 167]], ["Vermilion", [213, 94, 0]], ["Yellow", [240, 228, 66]]],
  },
  contrast: {
    name: "High contrast",
    light: [["Black", [0, 0, 0]], ["Blue", [46, 77, 163]], ["Red", [185, 59, 36]], ["Navy", [0, 33, 61]], ["Violet", [55, 25, 136]], ["Umber", [69, 64, 56]]],
    dark: [["White", [255, 255, 255]], ["Yellow", [255, 225, 29]], ["Blue", [82, 166, 255]], ["Red", [255, 0, 0]], ["Cyan", [7, 227, 200]], ["Pink", [202, 115, 175]]],
  },
};
/** Where the player's choice of seat colours is kept, the same for every game. */
export const SEATS_KEY = "capo-seats";
/** The land most boards lie on (the table games' paper and Banners' plain), as a style shows it: what seat colours must stand out from. */
export const LANDS = [[231, 217, 185], [222, 190, 150]];
const lum = (c) => c.reduce((s, v, i) => s + [0.2126, 0.7152, 0.0722][i] * ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), 0);
/** A colour as a style's ground shows it: drawn toward the wash, by `k` of the way (all of it for open land; owned land takes `own` of it). */
export const washed = (rgb, s, k = 1) => { const w = s.surface.wash; return rgb.map((v, i) => v + (w[i] - v) * w[3] * k); };
/** Is this style's board dark? Then seat colours must be light to stand out on it. */
export const darkBoard = (s) => lum(washed(LANDS[0], s)) < 0.18;
/** The seat colours in force: the set chosen, or the style's own until one is. */
export const seatSet = (chosen, style) => (SEATS[chosen] ? chosen : styleOf(style).seats);
/** The colours a seat set puts on seats 0 to 5, [name, rgb] each, for this style's board; null for Standard (each seat as chosen). */
export function seatsOf(chosen, style) { const s = styleOf(style), set = SEATS[seatSet(chosen, style)]; return set.light ? (darkBoard(s) && set.dark) || set.light : null; }
