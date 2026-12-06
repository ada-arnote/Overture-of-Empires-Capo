// SPDX-License-Identifier: AGPL-3.0-or-later
// End to end, before a release: every script in this folder, one after another, with one Electron.
// Not part of npm test. Run from the repository, with Electron's own files (nothing is downloaded):
//   node desktop/test/e2e/all.mjs --electron <Electron's dist folder> [--edge <msedge.exe>] [--only prefs,kill-save,...]
// The scripts: all-sets, capofix, capogrow, capostage, capowar, crossplay, depot-exit, import-trial, kill-save, prefs, update-start (in that order). --only
// runs some of them. --edge goes to crossplay. Each script builds its own copy of the app and starts it on its own
// profile with a free DevTools port between 20000 and 40000, so other runs on the machine do not get in the way.
// Each runs as its own Node process, with its output shown as it goes, in its own work folder inside one temp folder
// (overture-e2e-all-*). A script that passes has its folder deleted; a failed one's is kept, and the path is printed
// (as is a passed one's that could not be deleted).
// At the end: a table of script, result and time. Exits 1 if any script failed.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
export const SCRIPTS = Object.freeze(["all-sets", "capofix", "capogrow", "capostage", "capowar", "crossplay", "depot-exit", "import-trial", "kill-save", "prefs", "update-start"]);

/** Runs one script to its end; answers its exit code. */
function run(script, args) {
  return new Promise((ok) => {
    const child = spawn(process.execPath, [path.join(HERE, `${script}.mjs`), ...args], { cwd: ROOT, stdio: "inherit" });
    child.once("error", () => ok(-1));
    child.once("exit", (code, signal) => ok(code ?? (signal ? -1 : 0)));
  });
}

/** Deletes a work folder, trying for up to 20 seconds (a browser may hold its profile's files a little after it ends). */
function remove(dir) {
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 40, retryDelay: 500 }); return true; } catch { return false; }
}

const clock = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`; };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  const electron = arg("--electron");
  if (!electron) { console.error("needs --electron <Electron's dist folder>"); process.exit(2); }
  const only = arg("--only") ? arg("--only").split(",").map((s) => s.trim()).filter(Boolean) : SCRIPTS;
  const unknown = only.filter((s) => !SCRIPTS.includes(s));
  if (unknown.length) { console.error(`unknown script: ${unknown.join(", ")} (the scripts: ${SCRIPTS.join(", ")})`); process.exit(2); }
  const edge = arg("--edge");

  const top = mkdtempSync(path.join(os.tmpdir(), "overture-e2e-all-"));
  const rows = [];
  for (const script of SCRIPTS.filter((s) => only.includes(s))) {
    const work = path.join(top, script);
    mkdirSync(work, { recursive: true });
    const args = ["--electron", path.resolve(electron), "--work", work, ...(script === "crossplay" && edge ? ["--edge", edge] : [])];
    console.log(`\n== ${script} ==`);
    const began = Date.now();
    const code = await run(script, args);
    const pass = code === 0;
    const kept = pass ? !remove(work) : true;
    rows.push({ script, result: pass ? "pass" : `FAIL (exit ${code})`, time: clock(Date.now() - began), kept: kept ? work : "" });
  }

  const failed = rows.some((r) => r.result !== "pass");
  if (!rows.some((r) => r.kept)) remove(top);
  const w = { script: Math.max(6, ...rows.map((r) => r.script.length)), result: Math.max(6, ...rows.map((r) => r.result.length)) };
  console.log(`\n${"script".padEnd(w.script)}  ${"result".padEnd(w.result)}  time`);
  console.log(`${"-".repeat(w.script)}  ${"-".repeat(w.result)}  ${"-".repeat(7)}`);
  for (const r of rows) console.log(`${r.script.padEnd(w.script)}  ${r.result.padEnd(w.result)}  ${r.time}${r.kept ? `  (kept: ${r.kept})` : ""}`);
  console.log(failed ? `\n${rows.filter((r) => r.result !== "pass").length} of ${rows.length} failed.` : `\nAll ${rows.length} passed.`);
  process.exit(failed ? 1 : 0);
}
