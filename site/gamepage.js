// SPDX-License-Identifier: AGPL-3.0-or-later
// A game's own page in the launcher (site/home.js, under the Library): its pictures, a pitch, how it plays in three lines,
// its rule sets and expansions at a glance, your record in it, and Continue, New game and Lesson. Early games say so.
// Only the project's own screenshots are shown (site/shots/, made by tools/shots.mjs); a game with none gets a plain plate with its name.
// Each page is a tree of [tag, attributes, ...children] that home.js builds into elements, so text is never markup.
import { iconTree } from "./gameicons.js";

/** What each page says, by page key. rules and extras are the names the game's own setup uses. */
export const ABOUT = {
  banners: {
    pitch: "Muster, attack and raise your banner over the map. Forty-two provinces in six lands for the classic game, fifty-seven in ten for our own, and cards to hand in when the moment comes.",
    how: ["Each turn brings new armies for the land you hold. Place them.", "Attack a neighbour with dice. Win, and you move in.", "Hold 80 per cent of the land to win, or score the most in ten rounds."],
    players: "2 to 6, bots or friends", rules: ["Traditional", "Capo, our own", "Custom"], extras: ["Forts", "Leaders", "Capitals", "Secret goals", "Seasons"], lesson: true,
    more: [["../play/banners.html", "Legacy campaigns (early): choose Campaign in the setup."]],
  },
  fable: {
    pitch: "Villages, purses and upkeep on a hex island. Cut a rival's land in two and watch the far half starve.",
    how: ["Each village keeps a purse. Spend it on units and forts.", "Step onto a rival's hex to take it. Land cut off from its village is lost.", "Units cost wages each turn. A village that cannot pay loses them."],
    players: "2 to 6, bots or friends", rules: ["Traditional", "Capo, our own", "Custom"], extras: ["Farms", "Boats", "Gales"], lesson: true,
    pics: [["table.webp", 800, 500, "Close in on Shanty of the Shores's table: knights, village halls with flags, and pawns on raised hexes in six colours."]],
  },
  glass: {
    pitch: "Roll for goods, build, strike a bargain, and race to the points before the raider comes.",
    how: ["Roll the dice. Each hex with that number pays its goods.", "Spend goods on routes, depots and towns. Trade with the bank or the table.", "A 7 brings the raider. The first to the points wins."],
    players: "2 to 6, bots or friends", rules: ["Traditional", "Capo, our own", "Custom"], extras: ["Ships", "Harbours", "Seasons"], lesson: true,
  },
  inch: {
    pitch: "A land-grab in real time among up to fifty nations. Or The Ink Dries: two minutes on a page that dries from its edges.",
    how: ["Your strength grows with your land.", "Send a share of it at a neighbour with the slider, and watch the border creep.", "Hold the most land when the clock runs out, or take it all."],
    players: "Up to 50 nations, you and bots", rules: ["Traditional", "Capo: The Ink Dries", "Custom"], extras: ["Cities", "Boats"], lesson: true,
  },
  game: {
    pitch: "Lead any country in the world today. You write what you do, an AI you bring tells the story, and the rules decide wars, borders and treaties. Or play by the rules alone.",
    how: ["Write your orders in plain words, or give them from a province's card.", "See the odds before you order, and a receipt after that says why.", "Meet an ambition to win. Lose your country, and the game ends."],
    players: "One player. For adults: war, politics and real public figures", rules: ["With an AI you bring", "By the rules alone"], extras: ["Scenarios and other worlds", "Your own scenarios"], lesson: false,
    more: [["../play/game.html#import", "Import a scenario, or write your own."]],
  },
  margins: {
    kind: "Promises and secret orders",
    pitch: "Make promises, then everyone writes orders at once. No dice. A ledger marks every promise kept or broken.",
    how: ["Before each season, make promises and bargain.", "Then everyone writes an order for every province, in secret.", "All are shown at once. Hold the most ports to win."],
    players: "3 to 5, bots or friends", rules: ["Traditional", "Capo, our own"], extras: [], lesson: true,
  },
  stacking: {
    kind: "Stacking stones, for two",
    pitch: "Stack stones up to three high. Only the top stone acts, and taller towers strike further.",
    how: ["Move a stone, or climb onto another.", "Only the top stone of a tower acts.", "Trap the rival Commander to win."],
    players: "2, you and a bot or a friend", rules: ["Traditional", "Capo, the quick set", "Custom"], extras: ["Puzzles"], lesson: true,
  },
  tile: {
    kind: "Lay tiles, grow the land",
    pitch: "Lay tiles to grow roads, towns and fields, and see what a tile scores before you place it.",
    how: ["Draw a tile and lay it so every edge matches.", "Send a steward to a road, a town, a field or a chapel.", "Finished roads and towns score at once. The most points wins."],
    players: "2 to 5, bots or friends", rules: ["Traditional", "Capo, our own", "Custom"], extras: [], lesson: true,
  },
  garden: {
    kind: "Harmonies round a pond, for two",
    pitch: "Two gardeners share a bed around a pond. Set blooms that grow well together in harmony and close a ring to win.",
    how: ["Sow a bloom, or shift one a few cells.", "Blooms side by side on the wheel make a harmony.", "Close a ring round the pond to win, or have the most harmonies at the end."],
    players: "2, you and a bot or a friend", rules: ["Traditional", "Capo, our own", "Custom"], extras: [], lesson: true,
  },
};

const h = (tag, attrs, ...kids) => [tag, attrs || {}, ...kids.filter((k) => k !== null && k !== undefined && k !== false)];
const RULES = { classic: "Traditional", ours: "Capo", custom: "Custom" };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const day = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || "")); return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : ""; };
const times = (n) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

/** Your record in one game, in words, from the play record's lines (site/plays.js). Lessons are left out. */
export function recordWords(plays, key) {
  const mine = (plays || []).filter((p) => p && p.game === key && !p.lesson);
  if (!mine.length) return ["No finished game yet.", "Play one to its end, won or lost, and it counts here."];
  const won = mine.filter((p) => p.result === "won").length, lost = mine.filter((p) => p.result === "lost").length, tie = mine.length - won - lost;
  const last = mine[mine.length - 1], rule = RULES[last.ruleSet] || last.ruleSet;
  const parts = [`won ${won}`, `lost ${lost}`, ...(tie ? [`tied ${tie}`] : [])].join(", ");
  const when = day(last.date);
  return [`Finished ${times(mine.length)}: ${parts}.`, `Last: ${last.result === "tie" ? "a tie" : last.result}${rule ? `, ${rule}` : ""}${last.minutes ? `, ${last.minutes} minutes` : ""}${when ? `, on ${when}` : ""}.`];
}

/**
 * The page for one game. g: { key, name, kind?, shot?, alt?, shots?, early? }. o: { now (its game in progress, from home.js going),
 * save (its newest save, from home.js where), plays (the play record), pageOf(key), icon (its icon, site/gameicons.js iconOf,
 * shown beside its kind once imported) }.
 */
export function gamePage(g, o = {}) {
  const a = ABOUT[g.key] || { pitch: g.says || "", how: [], players: "", rules: [], extras: [], lesson: false };
  const page = o.pageOf ? o.pageOf(g.key) : `../play/${g.key}.html`, now = o.now, save = !now && o.save;
  const start = save && save.kind === "scenario";
  const pics = [...(g.shots || (g.shot ? [[g.shot[0], g.shot[1], g.shot[2], g.alt]] : [])), ...(a.pics || [])].slice(0, 5);
  // the strip: the game's screenshots, the first large and the rest beside it (two, or up to four in two rows); a game with
  // one picture shows two closer views of it beside
  const strip = pics.length
    ? h("div", { class: `gp-strip${pics.length === 2 ? " gp-two" : pics.length > 3 ? " gp-many" : ""}` }, ...pics.map(([f, w, hh, alt], i) => h("figure", { class: `gp-shot${i ? "" : " gp-big"}` }, h("img", { src: `shots/${f}`, width: String(w), height: String(hh), alt, decoding: "async" }))),
      ...(pics.length === 1 ? ["gp-near1", "gp-near2"].map((c) => h("figure", { class: `gp-shot ${c}`, "aria-hidden": "true" }, h("img", { src: `shots/${pics[0][0]}`, width: String(pics[0][1]), height: String(pics[0][2]), alt: "", decoding: "async" }))) : []))
    : h("div", { class: "gp-strip gp-plain" }, h("div", { class: "gp-plate", "aria-hidden": "true" }, h("span", {}, g.name)));
  const acts = [];
  if (now) acts.push(h("a", { class: "btn", href: now.page }, "Continue", h("span", { class: "vh" }, `: ${g.name}`)));
  else if (save) acts.push(h("a", { class: "btn", href: save.page }, start ? "Start" : "Continue", h("span", { class: "vh" }, `: ${g.name}`)));
  if (!(now && g.key === "game")) acts.push(h("a", { class: now || save ? "btn ghost" : "btn", href: page }, "New game", h("span", { class: "vh" }, `: ${g.name}`)));
  if (a.lesson) acts.push(h("a", { class: "btn ghost", href: `${page}#lesson` }, "Lesson", h("span", { class: "vh" }, `: ${g.name}`)));
  const where = now ? now.line : save ? `${save.words || ""}` : "";
  const facts = [["Players", a.players], ["Rule sets", a.rules.join(", ")], ["Expansions", a.extras.length ? a.extras.join(", ") : "None yet"], ["Lesson", a.lesson ? "A short guided game" : "None: the game opens with a short tour"]].filter(([, v]) => v);
  const [rec1, rec2] = recordWords(o.plays, g.key);
  return h("article", { class: `gp g-${g.key}${g.early ? " gp-is-early" : ""}` },
    h("p", { class: "gp-back" }, h("a", { href: "#library", "data-go": "library" }, "Back to the library")),
    strip,
    h("div", { class: "gp-main" },
      h("div", { class: "gp-text" },
        h("p", { class: "kind" }, o.icon ? iconTree(o.icon, "", "gp-icon") : null, g.kind || a.kind || "A game", g.early ? h("span", { class: "gp-early" }, "Early") : null),
        h("p", { class: "gp-pitch" }, a.pitch),
        g.early ? h("p", { class: "gp-note" }, "This game is early. You can play it to the end, but its rules and looks may still change.") : null,
        h("h3", {}, "How it plays"),
        h("ol", { class: "gp-how" }, ...a.how.map((t) => h("li", {}, t))),
        ...(a.more || []).map(([href, t]) => h("p", { class: "gp-more" }, h("a", { href }, t)))),
      h("div", { class: "gp-side" },
        where ? h("p", { class: "gp-where" }, where) : null,
        h("div", { class: "gp-acts" }, ...acts),
        h("h3", {}, "At a glance"),
        h("dl", { class: "gp-facts" }, ...facts.flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)])),
        h("h3", {}, "Your record"),
        h("p", { class: "gp-rec" }, rec1, " ", h("span", { class: "l-note" }, rec2)))));
}
