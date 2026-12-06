// SPDX-License-Identifier: AGPL-3.0-or-later
// The fan-world scenarios (ruling 188 (3), ruling 33 as amended): each era loads, its owners cover every land region it names, every
// power holds land, a start from outside the main story carries the badge, the regions are named, no author is named, and in a
// fan world canon figures may die by the rules (ruling 188 (6)) while on the real map they may not (ruling 184).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FANSCEN, BEYOND } from "../src/story/fanscen.js";
import { FANWORLDS, isFan } from "../src/story/fanworlds.js";
import { PRESETS, KINDS } from "../src/story/presets.js";
import { checkScenario } from "../src/story/scenarios.js";
import { livesBeyond } from "../src/story/people.js";

const load = (id) => JSON.parse(readFileSync(new URL(`../maps/worlds/${id}/world.json`, import.meta.url), "utf8"));
const COUNTS = { naruto: 9, "one-piece": 8, hxh: 9 }; // the eras in the research, and a start of your own
const BEYOND_IDS = { naruto: ["naruto-7"], "one-piece": ["one-piece-1", "one-piece-7"], hxh: ["hxh-1", "hxh-8"] }; // films, novels and speculation
const worlds = Object.fromEntries(Object.keys(FANWORLDS).map((id) => [id, load(id)]));

for (const [id, n] of Object.entries(COUNTS)) {
  const w = worlds[id], list = FANSCEN.filter((s) => s.world.map === id);
  test(`${id}: ${n} starts, each loads on its map`, () => {
    assert.equal(list.length, n);
    const provinces = new Set(w.provinces.map((p) => p.id)), codes = new Set(Object.keys(w.countries));
    for (const s of list) {
      const r = checkScenario({ ...s, kind: "capo-scenario" }, (c) => codes.has(c), (p) => provinces.has(p));
      assert.ok(r.ok, `${s.id}: ${r.why}`);
      assert.equal(Object.keys(r.scenario.owners).length, Object.keys(s.owners).length, `${s.id}: every owner is kept`);
      assert.equal(Object.keys(r.scenario.lands || {}).length, Object.keys(s.lands).length, `${s.id}: every land is kept`);
      assert.ok(s.blurb.length <= 200 && s.opening.length <= 1000 && s.title.length <= 60, `${s.id}: the texts fit`);
      assert.ok(s.facts.every((f) => f.text.length <= 400));
      assert.ok(PRESETS.includes(s) && KINDS[s.kind], `${s.id}: listed under its world`);
    }
  });
  test(`${id}: owners cover every land region and every power holds land`, () => {
    const provinces = new Set(w.provinces.map((p) => p.id)), ownerOf = (s, p) => s.owners[p.id] || p.country;
    for (const s of list) {
      assert.ok(Object.keys(s.owners).every((p) => provinces.has(p)));
      for (const p of w.provinces) assert.ok(ownerOf(s, p), `${s.id}: ${p.id} has an owner`);
      const held = new Set(w.provinces.map((p) => ownerOf(s, p)));
      for (const c of Object.keys(s.might)) assert.ok(held.has(c), `${s.id}: ${c} holds no region`);
      for (const c of Object.keys(s.lands)) { assert.ok(!(c in w.countries), `${s.id}: ${c} is a code the map already uses`); assert.ok(held.has(c)); }
      for (const k of [...s.wars, ...s.treaties]) assert.ok(k.pair.split("|").every((c) => held.has(c)), `${s.id}: ${k.pair} are both powers`);
    }
  });
  test(`${id}: the badge marks the starts beyond the manga, and only those`, () => {
    assert.deepEqual(list.filter((s) => s.tag).map((s) => s.id), BEYOND_IDS[id]);
    assert.ok(list.filter((s) => s.tag).every((s) => s.tag === BEYOND));
  });
  test(`${id}: no region is unnamed and no author is named`, () => {
    assert.equal(w.provinces.filter((p) => /^Unnamed/.test(p.name)).length, 0);
    const all = JSON.stringify(list) + readFileSync(new URL(`../maps/worlds/${id}/world.json`, import.meta.url), "utf8").slice(0, 400);
    assert.ok(!/xads|madero|justrussian|deviantart|https?:/i.test(all));
  });
}

test("naruto: the great lands the map lacked are on its landmasses", () => {
  const w = worlds.naruto, by = new Map(w.provinces.map((p) => [p.id, p]));
  const at = (name) => w.provinces.find((p) => p.name === name).label;
  assert.ok(at("Land of Lightning")[0] > w.width * 0.55 && at("Land of Lightning")[1] < w.height * 0.5, "Lightning: north-east");
  assert.ok(at("Land of Water")[0] > w.width * 0.7 && at("Land of Water")[1] > w.height * 0.6, "Water: the eastern islands");
  assert.ok(at("Land of Wind")[0] < w.width * 0.35 && at("Land of Wind")[1] > w.height * 0.4, "Wind: the south-west desert");
  assert.ok(by.size === 455);
});

test("ruling 188 (6): canon figures may die in a fan world, and on the real map they may not", () => {
  const hash = (k) => [...k].reduce((t, c) => (t * 31 + c.charCodeAt(0)) >>> 0, 7);
  const make = (world) => ({ world, council: { seats: {} }, turn: 1, people: Array.from({ length: 60 }, (_, i) => ({ name: `Canon Person ${i}`, role: "elder", born: 1900, status: "alive", country: "AAA" })) });
  const fan = make({ map: "naruto" }), earth = make(undefined);
  assert.ok(isFan(fan) && !isFan(earth));
  livesBeyond(fan, "1985-01-01", "1995-01-01", hash); livesBeyond(earth, "1985-01-01", "1995-01-01", hash);
  assert.ok(fan.people.some((p) => p.status === "dead"), "a canon figure dies in a fan world");
  assert.ok(earth.people.every((p) => p.status !== "dead"), "none dies on the real map");
});
