// SPDX-License-Identifier: AGPL-3.0-or-later
// A first look at the world province map that Capo's story worlds will be played on.
import { loadWorld, worldMap } from "./worldmap.js";
import { BUILD, SOURCE_URL, VERSION } from "./config.js";
import { markPage } from "./earlymark.js";
import { guard } from "./guard.js";
import { known, say } from "./words.js";

const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };

async function start() {
  let world;
  // a fan world (ruling 188): world.html?world=<id> shows maps/worlds/<id>/, as listed in maps/worlds/index.json
  const fan = (new URLSearchParams(location.search).get("world") || "").replace(/[^a-z0-9-]/g, "");
  try { world = fan ? await loadWorld(`../maps/worlds/${fan}/world.json`) : await loadWorld("../maps/world.json", "../maps/disputes.json"); } catch (e) { $("note").textContent = `${e.message} It needs the web address, not a file opened by double-click.`; return; }
  $("note").remove();
  let chosen = null;
  const card = $("card");
  const count = new Map();
  for (const p of world.provinces.values()) count.set(p.country, (count.get(p.country) || 0) + 1);
  /** What this page is, until a province is chosen: the map Capo is played on, and how to look around it. */
  const intro = () => {
    const go = el("div", undefined, "go"), play = el("a", "Try Capo", "main"), shut = el("button", "Close", "quiet");
    play.href = "../play/game.html"; shut.type = "button"; shut.onclick = () => { card.style.display = "none"; $("find").focus(); };
    go.append(play, shut);
    card.replaceChildren(el("h2", world.fan ? world.fan.title : "The map Capo is played on"), el("p", world.fan ? `${Object.keys(world.countries).length} countries and lands, ${world.provinces.size.toLocaleString("en")} provinces. ${world.source}` : `${Object.keys(world.countries).length} countries and territories, ${world.provinces.size.toLocaleString("en")} provinces, drawn from Natural Earth.`), el("p", "Drag to move. Scroll or pinch to zoom. Choose a province to see its country and its neighbours, or find one by name."), go);
    card.style.display = "block";
  };
  const choose = (p) => {
    chosen = p?.id || null;
    if (!p) { card.style.display = "none"; return; }
    const near = el("div", undefined, "near");
    for (const id of world.neighbours.get(p.id)) { const n = world.provinces.get(id), b = el("button", n.name); b.type = "button"; b.onclick = () => { choose(n); map.show(n.id); }; near.append(b); }
    card.replaceChildren(el("h2", p.name), ...(p.disputes || []).map((a) => el("p", `${{ disputed: "Disputed", breakaway: "Breakaway", unsettled: "Unsettled" }[a.kind]}: ${a.name}. ${a.note}`)), el("p", `${world.countries[p.country] || p.country}${count.get(p.country) > 1 ? `, one of its ${count.get(p.country)} provinces` : ""}.`), el("p", near.children.length ? "Borders by land:" : "No land borders: reached by sea."), near);
    card.style.display = "block";
  };
  if (world.fan) { document.querySelector(".mapname").textContent = `Capo: ${world.fan.title}`; document.querySelector(".credit").firstChild.textContent = world.source; }
  await known();
  $("map").setAttribute("aria-label", say($("map").getAttribute("aria-label")));
  const map = worldMap($("map"), world, { owner: (id) => world.provinces.get(id).country, pick: choose, picked: () => chosen });
  $("in").onclick = () => map.zoomBy(1.6);
  $("out").onclick = () => map.zoomBy(1 / 1.6);
  $("home").onclick = () => { choose(null); map.reset(); intro(); };
  intro();
  const names = new Map();
  for (const p of world.provinces.values()) names.set(`${p.name}, ${world.countries[p.country] || p.country}`, p.id);
  for (const [code, name] of Object.entries(world.countries)) {
    const big = [...world.provinces.values()].filter((p) => p.country === code).sort((a, b) => (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]) - (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]))[0];
    if (big) names.set(name, big.id);
  }
  $("names").append(...[...names.keys()].sort().map((n) => { const o = document.createElement("option"); o.value = n; return o; }));
  $("find").addEventListener("change", (e) => { const id = names.get(e.target.value); if (id) { choose(world.provinces.get(id)); map.show(id); e.target.blur(); } });
}
guard();
// the credit line also names the build and links the source
{ const c = document.querySelector(".credit"), a = document.createElement("a"); a.href = SOURCE_URL; a.textContent = "source"; a.style.color = "inherit"; c.append(`. Version ${VERSION}, build ${BUILD}, `, a); markPage(document); }
start();
