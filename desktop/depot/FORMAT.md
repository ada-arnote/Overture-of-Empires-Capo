<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
# The depot format, version 1

The desktop app gets asset packs and updates through the depot: download, check, switch. This is the spec. The code is `verify.js` (checks), `stage.js` (disk) and `tools/sign.mjs` (the owner's tool). The depot has no Electron import and sends nothing home.

## Keys

- Heads are signed with Ed25519. The owner keeps the private key offline.
- A public key is its raw 32 bytes, written as 64 lowercase hex characters.
- The shell ships its public keys in the one file an update never replaces. The depot only reads them.
- `node desktop/depot/tools/sign.mjs keys <path>` makes a pair. It writes the private key only to the path given, never inside the repository, never over a file. It prints the public key.

## The head

A channel has one current head: `head.json` and `head.json.sig`. The signature is 64 raw bytes, over the exact bytes of `head.json`.

```json
{
  "format": 1,
  "channel": "stable",
  "version": "1.4.0",
  "minShell": "0.2.0",
  "manifest": "<SHA-256 of manifest.json, 64 hex>",
  "issued": "2026-12-03T10:00:00Z",
  "expires": "2027-01-02T10:00:00Z",
  "allowDown": true,
  "nextKey": "<public key, 64 hex>"
}
```

- `format`: 1.
- `channel`: lowercase letters, digits and `-`, up to 32. The app refuses a head for another channel.
- `version`, `minShell`: three whole numbers, `a.b.c`, compared number by number.
- `manifest`: the SHA-256 of the manifest's exact bytes.
- `issued`, `expires`: UTC times, written exactly as above (whole seconds, `Z`). See Expiry.
- `allowDown` (optional): see Rollback.
- `nextKey` (optional): see Key rotation.

A head is refused if the signature matches no trusted key, if a field is missing or malformed, if it is for another channel, if this shell is older than `minShell`, if it has expired, or if it was issued before the newest head already accepted.

## Expiry

A mirror could keep serving an old head and hold updates back without anyone seeing. So every head expires.

- A head lives at most 30 days: `expires` is after `issued`, and at most 30 days after it. The tool signs heads for 30 days unless told fewer.
- The owner signs a fresh head for each channel before the old one runs out, even when nothing changed. The same version with a fresh head installs nothing; it only renews.
- A head is refused once the time reaches `expires`. A head whose `issued` is more than a day ahead of this computer's clock is refused too.
- A head is refused if its `issued` is older than the newest head already accepted. That time is kept in `current` as `issued`. A rollback by failed starts keeps it.
- `verify.js` reads no clock. `checkHead` takes the time as `now`, and the last accepted time as `lastIssued`. `install` passes this computer's clock unless given `now`.
- When only an expired head is to be had, the app keeps running the installed version. It says updates could not be checked, and when the head it found expired. It never blocks play, and it never removes or disables what is installed. It tries again on the next check.


## The manifest

```json
{
  "format": 1,
  "version": "1.4.0",
  "chunkSize": 4194304,
  "files": [
    { "path": "pack/big.bin", "size": 9000000, "sha256": "<64 hex>", "chunks": ["<64 hex>", "<64 hex>", "<64 hex>"] }
  ]
}
```

- `version` must equal the head's.
- `chunkSize` is 4 MiB (4,194,304 bytes) in format 1. No other size is accepted.
- Each file is cut into chunks of `chunkSize` bytes; the last may be shorter. An empty file has no chunks. `chunks[i]` is the SHA-256 of chunk i; `sha256` is the SHA-256 of the whole file.
- The app keeps a chunk it already has, takes an unchanged chunk from the installed version, and fetches only the rest. A download that stops resumes where it stopped.
- No path may appear twice, letter case ignored. No file may sit under another file's name (`a` and `a/b`).

## Paths

A path names a file under the version folder. It must be:

- relative, with `/` between parts; no backslash, no leading `/`;
- free of drive letters and of `:` anywhere;
- free of `.` and `..` parts and of empty parts (`a//b`);
- free of dotfiles and dot folders (no part starts with `.`);
- free of control characters and of `< > " | ? *`;
- free of Windows device names (`con`, `nul`, `aux`, `prn`, `com1`, `lpt1`, with or without an extension);
- free of parts ending in a dot or a space;
- in Unicode NFC form, and at most 240 characters.

## On disk

Under the depot's root folder:

- `versions/<v>.partial/`: a version being staged. Kept when staging stops, so the next try resumes.
- `versions/<v>/`: a staged and checked version. Its `.depot/` holds the head, signature and manifest it came with.
- `current`: the pointer, JSON `{ version, previous, tries, bad, issued }`.
- `keys.json`: rotation records, `{ "rotations": [{ "head": "<base64>", "sig": "<base64>" }] }`. See Key rotation.
- `install.lock`: there while an install runs. See One install at a time.

Install order:

1. Take the lock. Check the head (key, fields, channel, shell, expiry, issued, rollback). Check the manifest against the head.
2. Stage every file into `versions/<v>.partial/`, checking each chunk as it is written. Remove any file the manifest does not list.
3. Hash every file again from disk.
4. Rename the folder to `versions/<v>/`.
5. Write `current` last, by writing a temp file and renaming it over the old one.
6. Let go of the lock, whatever happened.

If anything fails before step 5, the old version is still current. The previous version is kept; older ones can be pruned.

## One install at a time

- `install` first creates `install.lock`, only if it is not there. It holds `{ pid, time, token }`.
- If the lock is there, the install is refused with "another install is running", and nothing else is done.
- A lock is stale if it is older than an hour, or if its process is gone, or if it cannot be read and is more than five seconds old. A stale lock is removed and taken, once.
- The lock is removed when the install ends, in a `finally`, but only if its token is still ours.

## Failed starts

- The app calls `noteStart` as it starts, before it chooses what to serve, and `noteGoodStart` after a good start.
- A good start is the app's first page (`START`, `site/home.html`) loading whole from the installed version: that page served from the version, and no file refused for not matching its manifest by the time it has loaded. Other pages are not part of it.
- `current.tries` counts this version's starts that never reached `noteGoodStart`. A good start sets it back to 0.
- A version gets two starts. If neither is good, the third start falls back: the failed version is added to `bad`, and `current` points to the previous version if it is still on disk, with `tries` 1 (this start counts as its first).
- With no earlier version, `current` becomes `{ version: null, previous: null, tries: 0, bad, issued }`, and the shipped copy is served. `issued` is kept, so an older head is still refused. The app says: "The update to version X did not start twice, so the app went back to its own copy."
- A bad version is not installed again; a newer one is.
- The end-to-end check, run before a release: `node desktop/test/e2e/update-start.mjs --electron <Electron's dist folder>`.

## Rollback

- A version number never goes down. A head older than the installed version is refused.
- The one exception: a head with `"allowDown": true`. It is signed like any head, so only the key holder can send one.
- The same version as the installed one is not an error; nothing is done.

## Key rotation

- A head may name `nextKey`. It is signed by a key already trusted, so the new key is vouched for by the old.
- Once that head is installed, the app adds the head and its signature to `keys.json` as a rotation record. It never stores a bare key.
- Each time `keys.json` is read, every record is checked again: its signature must match a shipped key, or a key that another good record vouched for. So a chain of rotations leads back to a shipped key. Expiry does not matter here: a key vouched for stays vouched for.
- A bare key, a record that does not check, or a record whose chain does not reach a shipped key is ignored. Writing to `keys.json` cannot add a key; only the owner's signature can.
- The shipped keys are never removed by the depot. To retire an old key, ship a shell without it.

## Asset packs

A pack is data the pages load: images, models, sounds. It uses this format as it is, with these rules on top. The code is `desktop/packs.js`.

- A pack has an id: lowercase letters, digits and `-`, up to 24, starting with a letter or digit.
- Each pack has its own channel, named `pack-<id>`. A head for another channel is refused, so a pack cannot pass for another, or for an update.
- A pack's channel is the folder `<id>/` under the packs address, laid out as the update channel is: `head.json`, `head.json.sig`, `manifest.json`, `chunks/<sha256>`.
- Pack heads are signed by the same keys as updates. A pack head may not name `nextKey`; keys change only through updates.
- A pack holds only these kinds of file: `.png`, `.webp`, `.jpg` (images), `.ogg`, `.mp3` (sounds), `.glb`, `.bin` (models), `.txt` (licence texts). No code, pages, styles or SVG.
- A pack holds 1 to 4,096 files. One file is at most 64 MiB, the whole pack at most 512 MiB.
- On disk, under the depot's root: `packs/<id>/` is the pack's own root, with its `current`, `install.lock` and its versions straight inside it: `packs/<id>/<v>/` and `packs/<id>/<v>.partial/`. Packs never sit in `versions/`, and game versions never sit in `packs/`.
- Install is the same as for updates: check the head and manifest, stage and check every chunk, hash every file, rename, write `current` last. Failed starts do not apply to packs.
- The app serves an installed pack's files at `overture://app/packs/<id>/<path>`, and nothing else under that path. Each read is checked against the pack's manifest (size and SHA-256); a file that does not match is not served.
- Removing a pack renames its folder away first, then deletes it.
- Packs download only when the packs address and a key are set (`PACKS_URL` in `desktop/packs.js`, `desktop/keys/update-keys.js`). Installed packs still load without the address.
- The packs the app offers are listed in the app itself, an id and a name each (`PACK_LIST` in `desktop/packs.js`). Their version and size come from each pack's signed head and manifest, checked as for an install; nothing is installed until the player asks.
- For tests: `node desktop/tools/build.mjs --pack <folder> --id <id> --out <out>` signs a test pack with a throwaway key. The end-to-end check: `node desktop/test/e2e/depot-exit.mjs --electron <Electron's dist folder>`.

## The owner's tool

```
node desktop/depot/tools/sign.mjs keys <private-key-path>
node desktop/depot/tools/sign.mjs manifest <folder> <version> <out.json>
node desktop/depot/tools/sign.mjs head <private-key-path> <manifest.json> <out-folder> --channel <name> --min-shell <a.b.c> [--days <n>] [--allow-down] [--next-key <hex>]
```

`head` signs a head issued now, expiring in `--days` days (30 if left out, 30 at most).

None of them overwrite a file. `head` checks its own output before writing it.

Tests: `node --test "desktop/depot/test/*.test.mjs"`. They make throwaway keys in a temp folder.
