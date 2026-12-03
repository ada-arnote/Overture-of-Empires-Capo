// SPDX-License-Identifier: AGPL-3.0-or-later
// The page's target, and what the table pages ask the gate (src/core/gate.js) about it.
// targetOf is the one place that reads WEB_TRIM. With it false, every page is "desktop", and nothing changes.
import { WEB_TRIM } from "./config.js";
import { bridge } from "./bridge.js";
import { WHY, gate } from "../src/core/gate.js";
import { CATALOGUE, TARGETS } from "../src/core/targets.js";

export { WHY } from "../src/core/gate.js";

/** "desktop" in the app; on the website "web" once WEB_TRIM is on, else "desktop". kind is bridge.info().kind. */
export function targetOf(kind, trim = WEB_TRIM) {
  return kind === "desktop" ? "desktop" : trim ? "web" : "desktop";
}

/** The page's target, from the bridge's answer. A bridge that does not answer counts as the website. */
export const pageTarget = (b = bridge) => Promise.resolve().then(() => b.info()).then((i) => targetOf(i?.kind), () => targetOf("web"));

/** The guess before the bridge answers: the app's shell puts globalThis.bridge in place before any page code runs. */
export const firstTarget = (host = globalThis) => targetOf(host.bridge ? "desktop" : "web");

/**
 * What a setup screen may offer, for one game on one target.
 *   set(style)        a rule set is offered ("coda", coming soon, is never played, so it stays as it is)
 *   expansion(key)    an expansion switch is offered
 *   choice(key)       a choice is offered: only open options can be outside a target
 *   none              the target offers nothing of this game
 */
export function offerOf(target, game) {
  const offer = TARGETS[target]?.games[game], all = CATALOGUE[game];
  if (!all) return { none: false, set: () => true, expansion: () => true, choice: () => true }; // a game the catalogue does not know: left alone
  return {
    none: !offer,
    set: (s) => s === "coda" || !!offer?.sets.includes(s),
    expansion: (k) => !all.expansions.includes(k) || !!offer?.expansions.includes(k),
    choice: (k) => !all.open.includes(k) || !!offer?.open.includes(k),
  };
}

/** May this table be played here? { ok: true }, or { ok: false, why } to open it as a replay to watch. */
export function judge(target, game, options, how) {
  const r = gate(target, game, options, how);
  return r.ok ? { ok: true } : { ok: false, why: r.why };
}

/** A link that has been read (unpackGame's { match, needs }): played, or watched as a replay. A link game kept here goes on. */
export const linkOpens = (target, game, { match, needs = [] }, kept = false, purpose = "join") =>
  judge(target, game, match.options, { needs, purpose: kept ? "continue" : purpose, mode: "link" });
