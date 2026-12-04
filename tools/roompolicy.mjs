// SPDX-License-Identifier: AGPL-3.0-or-later
// The room server's address in the table pages' rule (ruling 155). The address is set in one place, PLAY_ADDRESSES in
// site/config.js (name "worker"), empty until the owner deploys (server/worker/DEPLOY.md). Each table page that plays live
// (its connect-src names a STUN address) must list exactly that address and its socket form, or none while it is empty.
// node tools/roompolicy.mjs writes them; node tools/bundle.mjs runs it first; npm run check stops while a page is not current.
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { workerAddress, workerSources } from "../site/roomserver.js";

const here = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const RULE = /(<meta http-equiv="Content-Security-Policy" content="[^"]*?connect-src )([^;"]*)/;

/** The worker's address as site/config.js under root sets it, read as text (so any copy of the tree can be checked), or null. */
export function addressIn(root) {
  const config = existsSync(path.join(root, "site/config.js")) ? readFileSync(path.join(root, "site/config.js"), "utf8") : "";
  const list = config.split("PLAY_ADDRESSES")[1]?.split("];")[0] || "";
  const entry = [...list.matchAll(/\{([^}]*)\}/g)].map((e) => e[1]).find((e) => /name:\s*"worker"/.test(e)) || "";
  return workerAddress([{ name: "worker", address: entry.match(/address:\s*"([^"]*)"/)?.[1] || "" }]);
}
/** The connect-src a live page should have: its own sources less any room server, then the room server's (before STUN). */
export function wanted(sources, address) {
  const keep = sources.filter((v) => !/^(?:https?|wss?):\/\//.test(v)), at = keep.findIndex((v) => /^(?:stun|turns?):\/\//.test(v));
  const add = workerSources(address);
  return at < 0 ? [...keep, ...add] : [...keep.slice(0, at), ...add, ...keep.slice(at)];
}
/** Each live table page (in site/ and play/) whose rule does not list the room server's address as it is set: [{ file, text }]
 *  with the text it should have. A page is live when its connect-src names a STUN or TURN address. */
export function stale(root = here) {
  const address = addressIn(root), out = [];
  for (const dir of ["site", "play"]) {
    if (!existsSync(path.join(root, dir))) continue;
    for (const f of readdirSync(path.join(root, dir)).filter((n) => n.endsWith(".html"))) {
      const file = path.join(dir, f), text = readFileSync(path.join(root, file), "utf8"), m = text.match(RULE);
      if (!m) continue;
      const sources = m[2].trim().split(/\s+/).filter(Boolean);
      if (!sources.some((v) => /^(?:stun|turns?):\/\//.test(v))) continue;
      const want = wanted(sources, address).join(" ");
      if (want !== sources.join(" ")) out.push({ file: file.split(path.sep).join("/"), text: text.replace(RULE, (_, a) => a + want) });
    }
  }
  return out;
}
/** Write every stale page. Returns the files written. */
export function write(root = here) {
  const list = stale(root);
  for (const { file, text } of list) writeFileSync(path.join(root, file), text);
  return list.map((x) => x.file);
}

if (process.argv[1]?.endsWith("roompolicy.mjs")) {
  const done = write();
  const a = addressIn(here);
  console.log(done.length ? `Wrote the room server's address (${a || "none"}) into ${done.join(", ")}.` : `Every live table page lists the room server's address as set (${a || "none"}).`);
}
