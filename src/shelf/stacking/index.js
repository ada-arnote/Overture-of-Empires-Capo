// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules shelf for stacking: each older version, frozen (src/shelf/index.js). Made by node tools/manifest.mjs --freeze.
import { shelve } from "../../core/match.js";
import { stacking as v3 } from "./v3/rules.js";

export const VERSIONS = shelve(v3);
