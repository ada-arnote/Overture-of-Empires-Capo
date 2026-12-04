// SPDX-License-Identifier: AGPL-3.0-or-later
// The rules shelf for fable: each older version, frozen (src/shelf/index.js). Made by node tools/manifest.mjs --freeze.
import { shelve } from "../../core/match.js";
import { fable as v8 } from "./v8/rules.js";

export const VERSIONS = shelve(v8);
