// SPDX-License-Identifier: AGPL-3.0-or-later
// A copy of the website with the trim on (WEB_TRIM in site/config.js), to look at before a release. The repository's own
// site/config.js is never changed: the copy's is, and its play/ pages are built again from it.
// node tools/trim-preview.mjs --out <folder> [--serve] [--port 8080] [--check] [--browser path]
//   --serve  serve the copy with tools/serve.mjs (this computer only), until Ctrl+C.
//   --check  run the gate's tests against the copy, then tools/smoke.mjs --root <copy> --links: every page starts, and
//            Capo-set and desktop-tier links open as replays with the gate's line.
// The folder must be new or empty, and outside the repository. tools/freeze.mjs makes its website the same way.
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
/** What the website is: the folders tools/serve.mjs and the host serve, and the pages at the top. */
export const WEB = ["site", "play", "src", "maps", "shelf"];
export const TOP = ["index.html", "404.html", "LICENSE", "NOTICES.md", "CREDITS.csv"];

const git = (root, ...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" });
/** The repository's files, as paths with "/": those git keeps, as they are now on disk. */
export const tracked = (root) => git(root, "ls-files", "-z").split("\0").filter((f) => f && existsSync(path.join(root, f)));

/** True when inner is outer or inside it. */
export function inside(outer, inner) {
  const r = path.relative(path.resolve(outer), path.resolve(inner));
  return r === "" || (!r.startsWith("..") && !path.isAbsolute(r));
}

/** A folder to write into: new, or empty, and not in the repository. */
export function freshFolder(root, out) {
  if (inside(root, out)) throw new Error(`${out} is inside the repository; give a folder outside it`);
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} is not empty; give a new folder`);
  mkdirSync(out, { recursive: true });
}

/**
 * The changes a staged copy takes, as text in, text out. Each must apply, or the copy is not made.
 *   trim     WEB_TRIM in site/config.js set to this (true: on)
 *   version  VERSION in site/config.js (the beta's number)
 *   stamp    words put after each "Version ${VERSION}" the player reads: the footers, About, Home ("beta-1, frozen 2026-12-04")
 */
export function patchConfig(text, { trim, version, testSkins } = {}) {
  // skins hook: testSkins false drops the test skins (the Traditional words and look) from a public release copy
  if (testSkins !== undefined) {
    if ((text.match(/^export const SHOW_TEST_SKINS = (?:true|false);$/gm) || []).length !== 1) throw new Error("site/config.js: expected one SHOW_TEST_SKINS line");
    text = text.replace(/^export const SHOW_TEST_SKINS = (?:true|false);$/m, () => `export const SHOW_TEST_SKINS = ${!!testSkins};`);
  }
  if (trim !== undefined) {
    if ((text.match(/^export const WEB_TRIM = (?:true|false);$/gm) || []).length !== 1) throw new Error("site/config.js: expected one WEB_TRIM line");
    text = text.replace(/^export const WEB_TRIM = (?:true|false);$/m, () => `export const WEB_TRIM = ${!!trim};`);
  }
  if (version !== undefined) {
    if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?$/.test(version)) throw new Error(`${version} is not a version (like 0.12.0-beta.1)`);
    text = text.replace(/^export const VERSION = "[^"]*";$/m, () => `export const VERSION = "${version}";`);
    if (!text.includes(`export const VERSION = "${version}";`)) throw new Error("site/config.js: no VERSION line");
  }
  return text;
}
const SHOWN = /([Vv]ersion \$\{VERSION\})/g;
/** Puts the stamp after each shown "Version ${VERSION}" in one file's code; answers the text and how many it changed. */
export function patchShown(text, stamp) {
  if (!/^[\w ,.-]{1,60}$/.test(stamp)) throw new Error(`"${stamp}" is not a plain stamp`);
  let n = 0;
  return { text: text.replace(SHOWN, (m) => (n++, `${m} (${stamp})`)), n };
}

/** Stamp the code in a staged copy at dir. must: the files that have to take the stamp. Answers the files changed. */
export function stampFiles(dir, stamp, must) {
  const changed = [];
  for (const sub of ["site", "desktop"]) {
    if (!existsSync(path.join(dir, sub))) continue;
    for (const f of readdirSync(path.join(dir, sub))) {
      if (!f.endsWith(".js")) continue;
      const file = path.join(dir, sub, f), r = patchShown(readFileSync(file, "utf8"), stamp);
      if (r.n) { writeFileSync(file, r.text); changed.push(`${sub}/${f}`); }
    }
  }
  for (const f of must) if (!changed.includes(f)) throw new Error(`${f} does not show the version as "Version \${VERSION}" any more; the stamp would not show`);
  return changed;
}

/** Build play/ again in a staged copy at dir, from its own site/ (tools/bundle.mjs, run there and taken away after). */
export function rebuildPlay(root, dir) {
  const tools = path.join(dir, "tools"), tool = path.join(tools, "bundle.mjs"), hadTools = existsSync(tools);
  if (existsSync(tool) || existsSync(path.join(dir, "dist"))) throw new Error(`${dir} has tools/bundle.mjs or dist/ already`);
  mkdirSync(tools, { recursive: true });
  cpSync(path.join(root, "tools", "bundle.mjs"), tool);
  // the tools bundle.mjs imports from its own folder come with it (roompolicy.mjs writes the room server's address)
  const helpers = [...readFileSync(tool, "utf8").matchAll(/from "\.\/([\w.-]+\.mjs)"/g)].map((m) => m[1]);
  const copied = helpers.filter((h) => !existsSync(path.join(tools, h)));
  for (const h of copied) cpSync(path.join(root, "tools", h), path.join(tools, h));
  try {
    const r = spawnSync(process.execPath, [tool], { cwd: dir, encoding: "utf8" });
    if (r.status !== 0) throw new Error(`the pages could not be built: ${(r.stderr || r.stdout).trim().split("\n").slice(-3).join(" ")}`);
  } finally {
    if (hadTools) for (const f of [tool, ...copied.map((h) => path.join(tools, h))]) rmSync(f, { force: true });
    else rmSync(tools, { recursive: true, force: true }); // a desktop build keeps the tools its shell needs
    rmSync(path.join(dir, "dist"), { recursive: true, force: true });
  }
}

/**
 * Copy the website from root into out and change the copy only: the trim, and for a frozen beta the version and stamp.
 * Answers { out, files }: the copy's files, as paths with "/".
 */
export function stageWebsite(root, out, { trim = true, version, stamp } = {}) {
  freshFolder(root, out);
  const files = tracked(root).filter((f) => TOP.includes(f) || WEB.includes(f.split("/")[0]));
  for (const f of files) {
    mkdirSync(path.dirname(path.join(out, f)), { recursive: true });
    cpSync(path.join(root, f), path.join(out, f));
  }
  const config = path.join(out, "site", "config.js");
  writeFileSync(config, patchConfig(readFileSync(config, "utf8"), { trim, version }));
  if (stamp) stampFiles(out, stamp, ["site/footer.js", "site/main.js"]);
  rebuildPlay(root, out);
  return { out, files: listFiles(out) };
}

/** Every file under dir, as sorted paths with "/". */
export function listFiles(dir, at = "") {
  const out = [];
  for (const e of readdirSync(path.join(dir, at), { withFileTypes: true })) {
    const rel = at ? `${at}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...listFiles(dir, rel));
    else out.push(rel);
  }
  return out.sort();
}

/**
 * Links for the smoke test to open in a copy at root: what the gate should do with each there. Each is
 * { page, hash, refused, why }: page "play/<game>.html", hash "#t=...", refused true when it must open as a replay.
 * Capo-set links for the four website games, a Traditional link with an expansion on, a link naming a desktop-only
 * feature, an early game; and a plain Traditional link, which plays.
 */
export async function gateLinks(root) {
  const at = (f) => import(pathToFileURL(path.join(root, f)).href);
  const core = await at("src/core/index.js"), { gate, WHY } = await at("src/core/gate.js");
  const trim = /^export const WEB_TRIM = true;$/m.test(readFileSync(path.join(root, "site", "config.js"), "utf8"));
  const to64 = (b) => Buffer.from(b).toString("base64url");
  const make = async (id, options, needs = []) => {
    const game = (await at(`src/games/${id}/rules.js`))[id], m = core.createMatch(game, { options, seed: "freeze" }), seats = m.options.seats;
    const bytes = core.packGame(m, Array(seats).fill("normal"), Array.from({ length: seats }, (_, i) => [i, i]), needs);
    const name = Buffer.from("frozen"); // six bytes: the link's id
    const r = gate(trim ? "web" : "desktop", id, m.options, { needs, purpose: "link" });
    return { page: `play/${id}.html`, hash: `#t=${to64(Buffer.concat([Buffer.from([0]), name, Buffer.from(bytes)]))}`, refused: !r.ok, why: r.ok ? "" : WHY, what: `${id} ${JSON.stringify(options)}${needs.length ? ` needs ${needs}` : ""}` };
  };
  return [
    ...(await Promise.all(["banners", "fable", "glass", "inch"].map((id) => make(id, { style: "ours" })))),
    await make("banners", { style: "classic", forts: true }),
    await make("banners", { style: "classic" }, ["custom-map"]),
    await make("garden", { style: "classic" }),
    await make("fable", { style: "classic" }),
  ];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
  const has = (n) => process.argv.includes(n), outArg = arg("--out", null);
  if (!outArg) { console.log("Give a folder: node tools/trim-preview.mjs --out <folder> [--serve] [--check]"); process.exit(2); }
  const out = path.resolve(outArg), r = stageWebsite(ROOT, out, { trim: true });
  console.log(`The website with the trim on: ${r.files.length} files in ${out}. The repository's site/config.js is unchanged.`);
  let code = 0;
  if (has("--check")) {
    // the gate's tests, run in the copy (its own src/ and site/); the two that hold the trim off are the only ones left out
    mkdirSync(path.join(out, "test"), { recursive: true });
    for (const f of ["gate.test.mjs", "target.test.mjs", "openapp.test.mjs"]) cpSync(path.join(ROOT, "test", f), path.join(out, "test", f));
    const t = spawnSync(process.execPath, ["--test", "--test-skip-pattern=keeps everything", ...["gate", "target", "openapp"].map((f) => path.join("test", `${f}.test.mjs`))], { cwd: out, stdio: "inherit" });
    rmSync(path.join(out, "test"), { recursive: true, force: true });
    console.log(t.status === 0 ? "The gate's tests pass in the copy." : "The gate's tests FAIL in the copy.");
    const browser = arg("--browser", null);
    const s = spawnSync(process.execPath, [path.join(ROOT, "tools", "smoke.mjs"), "--root", out, "--links", ...(browser ? ["--browser", browser] : [])], { stdio: "inherit" });
    code = t.status || s.status ? 1 : 0;
  }
  if (has("--serve")) {
    const { makeServer } = await import("./serve.mjs"), port = Number(arg("--port", 8080));
    makeServer(out).listen(port, "127.0.0.1", () => console.log(`The trimmed copy: http://127.0.0.1:${port}/ (Ctrl+C to stop)`));
  } else process.exit(code);
}
