// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules shelf for tile: each older version, frozen (src/shelf/index.js). Made by node tools/manifest.mjs --freeze.
import { shelve } from "../../core/match.js";
import { tile as v1 } from "./v1/rules.js";

export const VERSIONS = shelve(v1);
