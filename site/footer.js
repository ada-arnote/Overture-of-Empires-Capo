// SPDX-License-Identifier: AGPL-3.0-or-later
import { BUILD, SOURCE_URL, VERSION } from "./config.js";
import { guard } from "./guard.js";
import { markPage } from "./earlymark.js";

/** Every page shows its version and where its source can be read. */
export function footer() {
  guard();
  // BUILD is a fingerprint of this page's own code (tools/bundle.mjs), so each game's page has its own; it is named so, not as a build
  document.getElementById("version").textContent = `Version ${VERSION}, page code ${BUILD}`;
  markPage(document); // "Early: still being polished", on a page under its bar, once MARK_EARLY is on
  const at = document.getElementById("source");
  if (!/^https:\/\//.test(SOURCE_URL)) { at.textContent = "Source code: the address is not set yet"; return; }
  const a = document.createElement("a");
  a.href = SOURCE_URL;
  a.textContent = "Source code";
  at.replaceChildren(a);
}
