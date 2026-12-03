// SPDX-License-Identifier: AGPL-3.0-or-later
// The owner's depot tool: make a key pair, build a manifest from a folder, sign a head. FORMAT.md is the spec.
// The private key is written only where you say, never inside this repository, and never over a file.
//
//   node desktop/depot/tools/sign.mjs keys <private-key-path>
//       Writes a new Ed25519 private key (PEM) there and prints the public key (64 hex) to ship in the shell.
//   node desktop/depot/tools/sign.mjs manifest <folder> <version> <out.json>
//       Lists every file in the folder with its size, SHA-256 and 4 MB chunk hashes.
//   node desktop/depot/tools/sign.mjs head <private-key-path> <manifest.json> <out-folder>
//       --channel <name> --min-shell <a.b.c> [--days <n>] [--allow-down] [--next-key <hex>]
//       Writes head.json and head.json.sig (64 raw bytes) into the out folder. The head is issued now and
//       expires in --days days (30 by default, and at most 30). Sign a fresh head before the old one runs out.
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign } from "node:crypto";
import { open, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHUNK, FORMAT, LIFE, checkHead, isVersion, safePath, timeText } from "../verify.js";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

const inside = (dir, p) => {
  const rel = path.relative(dir, p);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
};

/** The raw public key, 64 hex characters, of a private or public key object. */
export const publicHex = (key) =>
  Buffer.from(createPublicKey(key).export({ format: "jwk" }).x, "base64url").toString("hex");

/**
 * Make a key pair. The private key goes to privatePath (refused inside the repository, or over a file).
 * Returns the public key as 64 hex characters.
 */
export async function makeKeys(privatePath) {
  const where = path.resolve(privatePath);
  if (inside(REPO, where)) throw new Error(`refusing to write a private key inside the repository: ${where}`);
  const { privateKey } = generateKeyPairSync("ed25519");
  const pem = privateKey.export({ format: "pem", type: "pkcs8" });
  await writeFile(where, pem, { flag: "wx", mode: 0o600 });
  return publicHex(privateKey);
}

async function walk(dir, base = "") {
  const out = [];
  const entries = await readdir(dir, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const d of entries) {
    const rel = base ? `${base}/${d.name}` : d.name;
    if (d.isDirectory()) out.push(...(await walk(path.join(dir, d.name), rel)));
    else if (d.isFile()) out.push(rel);
    else throw new Error(`${rel} is not a plain file or folder`);
  }
  return out;
}

/** Build the manifest bytes for every file in a folder. Refuses any path the depot would refuse. */
export async function buildManifest(folder, version) {
  if (!isVersion(version)) throw new Error(`version ${version} is not a.b.c`);
  const files = [];
  for (const rel of await walk(folder)) {
    const p = safePath(rel);
    if (!p.ok) throw new Error(p.why);
    const fh = await open(path.join(folder, ...rel.split("/")), "r");
    const whole = createHash("sha256");
    const chunks = [];
    let size = 0;
    try {
      const buf = Buffer.alloc(CHUNK);
      for (;;) {
        let got = 0;
        while (got < CHUNK) {
          const { bytesRead } = await fh.read(buf, got, CHUNK - got, size + got);
          if (bytesRead === 0) break;
          got += bytesRead;
        }
        if (got === 0) break;
        const piece = buf.subarray(0, got);
        whole.update(piece);
        chunks.push(createHash("sha256").update(piece).digest("hex"));
        size += got;
        if (got < CHUNK) break;
      }
    } finally {
      await fh.close();
    }
    files.push({ path: rel, size, sha256: whole.digest("hex"), chunks });
  }
  return Buffer.from(JSON.stringify({ format: FORMAT, version, chunkSize: CHUNK, files }, null, 2) + "\n");
}

/**
 * Build the head bytes for a manifest. fields: channel, minShell, allowDown?, nextKey?,
 * now? (issued time in milliseconds; this computer's clock if left out), days? (life in days; 30 if left out).
 */
export function makeHead(manifestBytes, fields) {
  const manifest = JSON.parse(Buffer.from(manifestBytes).toString("utf8"));
  const issued = Math.floor((fields.now ?? Date.now()) / 1000) * 1000;
  const life = fields.days === undefined ? LIFE : Number(fields.days) * 24 * 60 * 60 * 1000;
  const head = {
    format: FORMAT,
    channel: fields.channel,
    version: manifest.version,
    minShell: fields.minShell,
    manifest: createHash("sha256").update(manifestBytes).digest("hex"),
    issued: timeText(issued),
    expires: timeText(issued + life),
  };
  if (fields.allowDown) head.allowDown = true;
  if (fields.nextKey) head.nextKey = fields.nextKey;
  return Buffer.from(JSON.stringify(head, null, 2) + "\n");
}

/** Sign head bytes with a private key (PEM text or a KeyObject). Returns the 64-byte signature. */
export function signHead(headBytes, privateKey) {
  const key = typeof privateKey === "string" || Buffer.isBuffer(privateKey) ? createPrivateKey(privateKey) : privateKey;
  return sign(null, headBytes, key);
}

function flags(args) {
  const out = { _: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--allow-down") out.allowDown = true;
    else if (a === "--channel") out.channel = args[++i];
    else if (a === "--min-shell") out.minShell = args[++i];
    else if (a === "--next-key") out.nextKey = args[++i];
    else if (a === "--days") out.days = args[++i];
    else out._.push(a);
  }
  return out;
}

async function main(argv) {
  const [cmd, ...rest] = argv;
  const f = flags(rest);
  if (cmd === "keys" && f._.length === 1) {
    console.log(await makeKeys(f._[0]));
  } else if (cmd === "manifest" && f._.length === 3) {
    await writeFile(f._[2], await buildManifest(f._[0], f._[1]), { flag: "wx" });
    console.log(`wrote ${f._[2]}`);
  } else if (cmd === "head" && f._.length === 3) {
    const pem = await readFile(f._[0]);
    const manifestBytes = await readFile(f._[1]);
    const headBytes = makeHead(manifestBytes, f);
    const sig = signHead(headBytes, pem);
    const check = checkHead(headBytes, sig, [publicHex(createPrivateKey(pem))], { now: Date.now() });
    if (!check.ok) throw new Error(`the head would be refused: ${check.why}`);
    await writeFile(path.join(f._[2], "head.json"), headBytes, { flag: "wx" });
    await writeFile(path.join(f._[2], "head.json.sig"), sig, { flag: "wx" });
    console.log(`wrote head.json and head.json.sig for ${check.head.channel} ${check.head.version}`);
  } else {
    console.error("usage: sign.mjs keys <private-key-path>");
    console.error("       sign.mjs manifest <folder> <version> <out.json>");
    console.error("       sign.mjs head <private-key-path> <manifest.json> <out-folder> --channel <name> --min-shell <a.b.c> [--days <n>] [--allow-down] [--next-key <hex>]");
    process.exitCode = 2;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}
