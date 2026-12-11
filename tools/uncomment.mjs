// SPDX-License-Identifier: AGPL-3.0-or-later
// Takes the comments out of a script, leaving its code and its line count alone. tools/bundle.mjs uses it on the frozen
// rules versions (src/shelf/<game>/v<N>/): their comments are as they were when frozen, working names and all, and a
// player's page has no need of them. The frozen files themselves keep every byte (src/shelf/frozen.json).
// Strings, template literals and regular expressions are read whole, so a "//" inside one is not taken for a comment.

// after one of these, a "/" begins a regular expression; after anything else it divides
const BEFORE_REGEX = new Set("(,=:[!&|?{};+-*%<>~^".split(""));
const WORDS_BEFORE_REGEX = new Set(["return", "typeof", "case", "of", "in", "yield", "await", "void", "delete", "throw", "new", "else", "do"]);

/** The script with its comments taken out. A comment's own line breaks stay, so line numbers still match; the licence line stays. */
export function uncomment(src) {
  let out = "", i = 0;
  const braces = []; // for each template literal we are inside a ${...} of, how many braces are open in that ${...}
  const regexHere = () => {
    const t = out.trimEnd();
    if (!t) return true;
    if (BEFORE_REGEX.has(t.at(-1))) return true;
    const w = t.match(/[\w$]+$/);
    return !!w && WORDS_BEFORE_REGEX.has(w[0]);
  };
  const template = () => { // from just after a backtick, or a ${...}'s closing brace, to the closing backtick or the next ${
    for (; i < src.length; i++) {
      const c = src[i];
      out += c;
      if (c === "\\") { out += src[++i] ?? ""; continue; }
      if (c === "`") { i++; return; }
      if (c === "$" && src[i + 1] === "{") { out += "{"; i += 2; braces.push(0); return; }
    }
  };
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    if (c === "/" && d === "/") {
      const e = src.indexOf("\n", i), end = e < 0 ? src.length : e, text = src.slice(i, end);
      if (/^\/\/ SPDX-License-Identifier:/.test(text)) out += text;
      else out = out.replace(/[ \t]+$/, "");
      i = end;
      continue;
    }
    if (c === "/" && d === "*") {
      const e = src.indexOf("*/", i + 2), end = e < 0 ? src.length : e + 2;
      out = out.replace(/[ \t]+$/, "") + src.slice(i, end).replace(/[^\n]/g, "");
      if (!/\n/.test(src.slice(i, end)) && /[\w$]$/.test(out) && /^[\w$]/.test(src[end] ?? "")) out += " "; // a/**/b stays two words
      i = end;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== c && src[j] !== "\n") j += src[j] === "\\" ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (c === "`") { out += c; i++; template(); continue; }
    if (braces.length && c === "{") { braces[braces.length - 1]++; out += c; i++; continue; }
    if (braces.length && c === "}") {
      if (braces.at(-1) === 0) { braces.pop(); out += c; i++; template(); continue; }
      braces[braces.length - 1]--;
      out += c; i++;
      continue;
    }
    if (c === "/" && regexHere()) {
      let j = i + 1, inClass = false;
      for (; j < src.length && src[j] !== "\n"; j++) {
        if (src[j] === "\\") { j++; continue; }
        if (src[j] === "[") inClass = true;
        else if (src[j] === "]") inClass = false;
        else if (src[j] === "/" && !inClass) break;
      }
      out += src.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}
