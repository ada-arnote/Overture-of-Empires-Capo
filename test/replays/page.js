// SPDX-License-Identifier: AGPL-3.0-or-later
// test/replays.html: replays every fixture here, prints pass or fail and each fingerprint, and posts the answer to
// /answer when a runner is listening (node tools/browsers.mjs --replays). Opened by hand, the page alone shows it.
const out = document.getElementById("out");
let answer, lines = [];
try {
  const { NAMES, answerOf, replay } = await import("./replay.js");
  const results = [];
  for (const name of NAMES) {
    let r;
    try { r = replay(name, await (await fetch(new URL(`${name}.json`, import.meta.url))).json()); } catch (e) { r = { name, ok: false, end: "", why: String(e) }; }
    results.push(r);
    lines.push(`${r.ok ? "pass" : "FAIL"}  ${name.padEnd(17)} ${r.end || "-"}${r.why ? "  " + r.why : ""}`);
  }
  answer = { ...answerOf(results), agent: navigator.userAgent };
  const failed = results.filter((r) => !r.ok).length;
  lines.push("", `${results.length - failed} of ${results.length} pass. All: ${answer.all}`, navigator.userAgent);
} catch (e) {
  answer = { error: String(e) };
  lines.push(String(e));
}
out.textContent = lines.join("\n");
try { await fetch("/answer", { method: "POST", body: JSON.stringify(answer) }); } catch { /* opened by hand */ }
