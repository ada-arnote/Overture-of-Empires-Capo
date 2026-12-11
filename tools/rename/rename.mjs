// SPDX-License-Identifier: AGPL-3.0-or-later
// Renames names across the repository from a table you fill in: tools/rename/names.csv.
//
//   node tools/rename/rename.mjs            dry run: shows every match, changes nothing
//   node tools/rename/rename.mjs --write    makes the changes
//
// Each row of names.csv is  from,to . Rows with an empty "to" are reported but left alone,
// so the dry run doubles as a list of where every name is used. Matching is exact and
// case-sensitive, on whole words; add a row for each spelling you want changed
// (for example "Hedge and Highway" and "hedge and highway"). Longer names are replaced first.
//
// It works on files git tracks, and skips built output (play/, dist/, desktop/build/), the frozen rule copies (src/shelf/) and
// binary files. After --write, rebuild and check:
//   node tools/manifest.mjs --gen && node tools/bundle.mjs && npm run check
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const WRITE = process.argv.includes("--write");
const SKIP = [/^play\//, /^dist\//, /^desktop\/build\//, /^tools\/rename\//, /^node_modules\//, /^src\/shelf\//];
const TEXT = /\.(js|mjs|cjs|json|html|css|md|csv|txt|svg|yml|yaml)$/i;

function parseCsv(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith("#")) continue;
    const cells = []; let cell = ""; let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quoted) {
        if (c === '"' && line[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ",") { cells.push(cell); cell = ""; }
      else cell += c;
    }
    cells.push(cell);
    rows.push(cells.map((s) => s.trim()));
  }
  return rows;
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function pattern(name) {
  const start = /^\w/.test(name) ? "\\b" : "";
  const end = /\w$/.test(name) ? "\\b" : "";
  return new RegExp(start + escape(name) + end, "g");
}

const rows = parseCsv(readFileSync(join(HERE, "names.csv"), "utf8"));
if (rows[0]?.[0] === "from") rows.shift();
const names = rows.filter((r) => r[0]).map(([from, to = ""]) => ({ from, to, re: pattern(from) }))
  .sort((a, b) => b.from.length - a.from.length);

const files = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" })
  .split("\n").filter((f) => f && TEXT.test(f) && !SKIP.some((r) => r.test(f)));

const totals = new Map(names.map((n) => [n.from, 0]));
let changedFiles = 0;
for (const file of files) {
  const path = join(ROOT, file);
  const before = readFileSync(path, "utf8");
  let after = before;
  const hits = [];
  for (const n of names) {
    const count = (after.match(n.re) || []).length;
    if (!count) continue;
    totals.set(n.from, totals.get(n.from) + count);
    hits.push(`${n.from} x${count}${n.to ? ` -> ${n.to}` : " (no new name, left alone)"}`);
    if (n.to) after = after.replace(n.re, n.to);
  }
  if (!hits.length) continue;
  console.log(`${file}\n  ${hits.join("\n  ")}`);
  if (after !== before) {
    changedFiles++;
    if (WRITE) writeFileSync(path, after, "utf8");
  }
}

console.log("\nTotals:");
for (const n of names) console.log(`  ${n.from}: ${totals.get(n.from)}${n.to ? ` -> ${n.to}` : ""}`);
console.log(WRITE
  ? `\nChanged ${changedFiles} files. Now run: node tools/manifest.mjs --gen && node tools/bundle.mjs && npm run check`
  : `\nDry run: ${changedFiles} files would change. Add --write to make the changes.`);
