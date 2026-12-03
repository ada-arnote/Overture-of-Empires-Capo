// SPDX-License-Identifier: AGPL-3.0-or-later
// The public keys the update check trusts (desktop/depot/FORMAT.md, Keys). An update never replaces this file:
// updates are staged under the app's data folder, never into the app itself.
//
// PLACEHOLDER: there is no real key here yet, so updates stay off.
// To turn them on, the owner runs, once:
//   node desktop/depot/tools/sign.mjs keys <a path outside the repository>
// keeps the private key it writes offline, and puts the public key it prints (64 hex characters) in the list below.
// Then sets CHANNEL_URL in desktop/updates.js to the channel's https address.
export const UPDATE_KEYS = Object.freeze([
  // "<64 hex characters: the owner's public key>",
]);
