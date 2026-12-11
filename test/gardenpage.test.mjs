// SPDX-License-Identifier: AGPL-3.0-or-later
// The garden page (site/garden.js) as a kept game opens: Continue and #continue resume the game inside createTable, so the
// panel is drawn before `const T = createTable(...)` has its value. A hook that reads the page's T then throws
// "Cannot access 'T' before initialization" (tools/shots.mjs saw it while reopening the bots' saves). Here the real page
// code runs in Node against a small fake page, with a createTable that draws the panel before it returns, as resuming does.
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { createMatch } from "../src/core/index.js";
import { garden } from "../src/games/garden/rules.js";

// a small fake page: enough for the panel, the radio rows and the dial's SVG
class E {
  constructor(tag) { Object.assign(this, { tagName: tag.toUpperCase(), kids: [], attrs: {}, style: {}, text: "", hidden: false, disabled: false, scrollLeft: 0, scrollTop: 0, scrollWidth: 0, clientWidth: 0, scrollHeight: 0, clientHeight: 0 }); this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false }; }
  append(...x) { this.kids.push(...x); }
  appendChild(x) { this.kids.push(x); return x; }
  replaceChildren(...x) { this.kids = x; }
  set textContent(t) { this.text = String(t); this.kids = []; }
  get textContent() { return this.text + this.kids.map((k) => (typeof k === "string" ? k : k.textContent)).join(""); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener() {}
  contains() { return false; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  getBoundingClientRect() { return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 }; }
  all() { return [this, ...this.kids.flatMap((k) => (typeof k === "string" ? [] : k.all()))]; }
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

// the page's ./table.js, as itself except createTable: that resumes a kept game at once and draws the panel before returning
const real = new URL("../site/table.js", import.meta.url).href;
const fake = `data:text/javascript,${encodeURIComponent(`export * from ${JSON.stringify(real)};
export function createTable(G) {
  const T = globalThis.__gardenTable;
  T.G = G;
  G.panel(T); // as begin() does when Continue or #continue resumes inside createTable
  return T;
}`)}`;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(spec, ctx, next) {
  if (spec === "./table.js" && ctx.parentURL?.endsWith("/site/garden.js")) return { url: ${JSON.stringify(fake)}, shortCircuit: true };
  return next(spec, ctx);
}`)}`);

test("garden page: a kept game reopens with the panel drawn before createTable returns, the dial in the seat's colours", async () => {
  // a game a few moves in, the second gardener to move, so the dial's marks stand on the second's square bases
  const match = createMatch(garden, { seed: "page", options: { style: "ours", rounds: 24 } });
  while (match.list.length < 5 || match.position.seat !== 1) match.play(match.legal().find((m) => m.do === "sow") || match.legal()[0]);
  globalThis.__gardenTable = { match, link: null, ready: () => true, solo: () => true, refresh() {}, play() {}, board: { light() {} } };
  await import("../site/garden.js"); // threw "Cannot access 'T' before initialization" from the dial before the fix
  const T = globalThis.__gardenTable;
  assert.ok(T.G, "the page made its table");
  const wheel = document.getElementById("wheel"), svg = wheel.kids.find((k) => k.tagName === "SVG");
  assert.ok(svg, "the wheel's dial is drawn");
  assert.match(wheel.textContent, /is in harmony with .* captures .* is captured by/, "a plant is in hand, so the wheel says what it does");
  const bases = svg.kids.filter((k) => k.tagName === "G").map((g) => g.kids[0].tagName);
  assert.deepEqual(bases, ["RECT", "RECT", "RECT", "RECT", "RECT"], "the dial's five plants stand on the second gardener's square bases");
  assert.match(document.getElementById("status").textContent, /turn/);
});
