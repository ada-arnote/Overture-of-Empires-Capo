// SPDX-License-Identifier: AGPL-3.0-or-later
// The tile page's move panel (site/tile.js) drawn in Node against a small fake page, once a position through a game with each
// add-on on and once with all of them: a slip in the page code (40faf6f named a local `el`, hiding the page's own el(), and the
// panel threw on every turn) fails here without a browser. The same fake page as test/gardenpage.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { createMatch } from "../src/core/index.js";
import { tile } from "../src/games/tile/rules.js";

// a canvas context that takes any call and any setting, for the tile pictures
const ctx = new Proxy(function () {}, { get: (t, k) => (k === "width" ? 0 : () => ctx), set: () => true, apply: () => ctx });
class E {
  constructor(tag) { Object.assign(this, { tagName: tag.toUpperCase(), kids: [], attrs: {}, style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, text: "", hidden: false, disabled: false, scrollLeft: 0, scrollTop: 0 }); }
  append(...x) { this.kids.push(...x); }
  appendChild(x) { this.kids.push(x); return x; }
  prepend(...x) { this.kids.unshift(...x); }
  before() {}
  after() {}
  remove() {}
  replaceChildren(...x) { this.kids = x; }
  set textContent(t) { this.text = String(t); this.kids = []; }
  get textContent() { return this.text + this.kids.map((k) => (typeof k === "string" ? k : k.textContent)).join(""); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener() {}
  focus() {}
  getContext() { return ctx; }
  contains() { return false; }
  querySelector() { return new E("div"); }
  querySelectorAll() { return []; }
  getBoundingClientRect() { return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 }; }
}
const ids = new Map();
globalThis.document = {
  activeElement: null,
  getElementById: (id) => { if (!ids.has(id)) ids.set(id, new E("div")); return ids.get(id); },
  createElement: (t) => new E(t),
  createElementNS: (ns, t) => new E(t),
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
};

// the page's ./table.js, as itself except createTable, which only hands back the page's hooks
const real = new URL("../site/table.js", import.meta.url).href;
const fake = `data:text/javascript,${encodeURIComponent(`export * from ${JSON.stringify(real)};
export function createTable(G) { globalThis.__tileHooks = G; return {}; }`)}`;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(spec, ctx, next) {
  if (spec === "./table.js" && ctx.parentURL?.endsWith("/site/tile.js")) return { url: ${JSON.stringify(fake)}, shortCircuit: true };
  return next(spec, ctx);
}`)}`);

const ADDONS = ["river", "abbey", "gardens", "river2", "taverns", "traders", "wyrm", "tower"];
const RUNS = [...ADDONS.map((a) => [a, { [a]: true }]), ["all the original's", Object.fromEntries(ADDONS.filter((a) => a !== "abbey").map((a) => [a, true]))]];

test("tile page: the move panel draws at every position with each add-on on, and with all of them", async () => {
  await import("../site/tile.js");
  const G = globalThis.__tileHooks;
  assert.ok(G && typeof G.panel === "function", "the page handed createTable its panel");
  for (const [name, on] of RUNS) {
    const match = createMatch(tile, { seed: `page ${name}`, options: { style: "classic", length: "short", ...on } });
    const T = { match, link: null, kinds: ["you", "bot"], ready: () => true, solo: () => true, refresh() { G.panel(T); }, play() {}, board: { light() {}, redraw() {} } };
    G.changed?.(T);
    let n = 0, seed = 7, hinted = 0;
    while (match.turn !== null && n < 400) {
      assert.doesNotThrow(() => G.panel(T), `${name}: the panel at move ${n}`);
      const all = match.legal();
      seed = (seed * 48271) % 2147483647;
      const m = all[seed % all.length];
      // now and then take the hint, which chooses a place, a turn and a piece and draws again: the panel's other half
      if (n % 5 === 0 && document.getElementById("hint").onclick) {
        assert.doesNotThrow(() => document.getElementById("hint").onclick(), `${name}: the panel with the hint's move chosen, move ${n}`);
        hinted += /^(Lay it|Move the wyrm)/.test(document.getElementById("do").textContent);
      }
      match.play(m);
      G.changed?.(T);
      n++;
    }
    assert.ok(n > 5 && hinted > 0, `${name}: a game was played (${n} moves) and a hinted move drawn (${hinted})`);
  }
});
