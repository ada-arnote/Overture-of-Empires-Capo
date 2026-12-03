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
  "allowDown": true,
  "nextKey": "<public key, 64 hex>"
}
```

- `format`: 1.
- `channel`: lowercase letters, digits and `-`, up to 32. The app refuses a head for another channel.
- `version`, `minShell`: three whole numbers, `a.b.c`, compared number by number.
- `manifest`: the SHA-256 of the manifest's exact bytes.
- `allowDown` (optional): see Rollback.
- `nextKey` (optional): see Key rotation.

A head is refused if the signature matches no trusted key, if a field is missing or malformed, if it is for another channel, or if this shell is older than `minShell`.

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
- `current`: the pointer, JSON `{ version, previous, tries, bad }`.
- `keys.json`: public keys learned by rotation.

Install order:

1. Check the head (key, fields, channel, shell, rollback). Check the manifest against the head.
2. Stage every file into `versions/<v>.partial/`, checking each chunk as it is written. Remove any file the manifest does not list.
3. Hash every file again from disk.
4. Rename the folder to `versions/<v>/`.
5. Write `current` last, by writing a temp file and renaming it over the old one.

If anything fails before step 5, the old version is still current. The previous version is kept; older ones can be pruned.

## Failed starts

- The app calls `noteStart` as it starts and `noteGoodStart` once it is up.
- `noteStart` counts starts that never reached `noteGoodStart`. After two, `current` points back to the previous version, and the failed version is marked bad. A bad version is not installed again; a newer one is.

## Rollback

- A version number never goes down. A head older than the installed version is refused.
- The one exception: a head with `"allowDown": true`. It is signed like any head, so only the key holder can send one.
- The same version as the installed one is not an error; nothing is done.

## Key rotation

- A head may name `nextKey`. It is signed by a key already trusted, so the new key is vouched for by the old.
- Once that head is installed, the app adds `nextKey` to `keys.json` and trusts heads signed by it from then on.
- The shipped keys are never removed by the depot. To retire an old key, ship a shell without it.

## The owner's tool

```
node desktop/depot/tools/sign.mjs keys <private-key-path>
node desktop/depot/tools/sign.mjs manifest <folder> <version> <out.json>
node desktop/depot/tools/sign.mjs head <private-key-path> <manifest.json> <out-folder> --channel <name> --min-shell <a.b.c> [--allow-down] [--next-key <hex>]
```

None of them overwrite a file. `head` checks its own output before writing it.

Tests: `node --test "desktop/depot/test/*.test.mjs"`. They make throwaway keys in a temp folder.
