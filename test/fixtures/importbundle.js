// SPDX-License-Identifier: AGPL-3.0-or-later
// An invented scenario bundle for the importer's tests and live check, made from our own map: every province of
// maps/world.json becomes one of "their" regions, in longitude and latitude, with a few owners changed.
// Portugal goes to Spain, six Belgian provinces to an invented Westmark. Nothing here comes from another game.
import { ourProvinces } from "../../src/import/flow.js";

/** True longitude and latitude from a point on our plane (the inverse of miller() in src/import/matcher.js). */
export function unmiller(x, y, w = 4000) {
  const ym = 2.3034125 - (y * 2 * Math.PI) / w;
  return [(x / w) * 360 - 180, ((Math.atan(Math.exp(ym / 1.25)) - Math.PI / 4) / 0.4) * 180 / Math.PI];
}
const r4 = (n) => Math.round(n * 1e4) / 1e4;

/** The bundle, as parsed JSON. world: maps/world.json as stored. o.geometry false leaves the map out (the stock world). */
export function inventedBundle(world, o = {}) {
  const belgium = world.provinces.filter((p) => p.country === "BEL").map((p) => p.id).sort().slice(0, 6);
  const ownerOf = (p) => (p.country === "PRT" ? "Spain" : belgium.includes(p.id) ? "Westmark" : world.countries[p.country]);
  const features = ourProvinces(world).map((p, i) => ({
    type: "Feature", properties: { id: `r-${p.id}`, owner: ownerOf(world.provinces[i]) },
    geometry: { type: "Polygon", coordinates: p.rings.map((ring) => [...ring, ring[0]].map(([x, y]) => unmiller(x, y, world.width).map(r4))) },
  }));
  return {
    schema: "sample-scenario-bundle/2", version: 2, mode: "full", exportedAt: "2026-11-30T12:00:00Z",
    license: { id: "CC-BY-4.0", name: "Creative Commons Attribution 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
    hubOrigin: { postId: 77, author: "R. Inventor", title: "The Westmark Question", bundleUrl: "https://example.org/westmark.json" },
    scenario: {
      name: "The Westmark Question", description: "A small kingdom on the Scheldt wakes up to find its neighbours counting its towns. ".repeat(6).trim(),
      music: { game: [{ id: "m1" }] },
      features: { espionage: true, worldDirection: { priorityRules: "Keep the story on the Low Countries.", scriptedEvents: "1910-08-01 Westmark calls a congress of the small states." } },
    },
    data: {
      game: { country: "Westmark", startDate: "1910-05-01" },
      world: {
        ownerSchema: 4, author: "R. Inventor",
        startingTimelineText: "Spain holds the whole of the western coast after the union of 1907. Westmark, a kingdom made at a conference, guards the river mouths. ".repeat(12).trim(),
        simulationRules: "Wars here move slowly. Kings matter more than parliaments.",
        polityOverrides: { Westmark: { name: "Westmark", color: "#7a4fb5", note: "A young kingdom with an old navy." } },
        relations: [{ a: "Spain", b: "France", score: -60 }, { a: "Westmark", b: "Netherlands", score: -90 }],
        agreements: [{ type: "Mutual Defence Treaty", parties: ["Spain", "France"] }, { type: "Non-Aggression Pact", parties: ["Westmark", "Germany"] }],
        wars: [{ a: "Westmark", b: "Netherlands" }],
        countryStats: { Spain: { militaryPower: 60 }, France: { militaryPower: 90 }, Westmark: { militaryPower: 10 }, Netherlands: { militaryPower: 30 } },
        units: [{ id: 1 }],
      },
    },
    assets: o.geometry === false ? { cover: { mode: "embedded" } } : { regionsGeojson: { mode: "embedded", data: { type: "FeatureCollection", features } }, cover: { mode: "embedded" } },
  };
}

/**
 * An invented stand-in for the other game's stock world map file, made from our own map: every province of
 * maps/world.json becomes one region with a made-up id ("FAK.<n>_1"), its owner our country's name, in longitude and
 * latitude. One sea region with no owner. Nothing here comes from another game or from any boundary set.
 */
export function inventedStockMap(world) {
  const features = ourProvinces(world).map((p, i) => ({
    type: "Feature", properties: { id: `FAK.${i}_1`, owner: world.countries[world.provinces[i].country], gid0: "FAK", name: `Fake ${i}`, typeId: "land" },
    geometry: { type: "Polygon", coordinates: p.rings.map((ring) => [...ring, ring[0]].map(([x, y]) => unmiller(x, y, world.width).map(r4))) },
  }));
  features.push({ type: "Feature", properties: { id: "SEA.1_1", owner: "", gid0: "SEA", name: "Open sea", typeId: "water" }, geometry: { type: "Polygon", coordinates: [[[-40, 0], [-30, 0], [-30, 10], [-40, 10], [-40, 0]]] } });
  return { type: "FeatureCollection", features };
}
