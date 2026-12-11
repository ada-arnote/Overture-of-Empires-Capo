// SPDX-License-Identifier: AGPL-3.0-or-later
// The tester's kit, in the launcher's For testers place (phase 5, "play and review"): Your play record (site/plays.js) with Save a
// report, the session log for a cold-player test (site/sessionlog.js: a switch, Save and Wipe; ruling 173), Tell us what
// happened (a feedback file), and For testers (how to install, what to try, what to send).
// Nothing here sends anything: a file is written through the bridge's save call (in the app, the saves folder's "report";
// on the website, a download), or the text is shown to copy. The player hands a file over by hand, if they choose.
// Help, Tell us what happened and Help, For testers open home.html at #feedback and #testers (desktop/menu.js).
import { VERSION } from "./config.js";
import { NINE, dayOf, finishedOf, readPlays } from "./plays.js";
import { readSession, sessionFile, sessionName, sessionText, switchSession, wipeSession } from "./sessionlog.js";

export const HOW_BAD = [["blocking", "Blocking", "I could not go on."], ["annoying", "Annoying", "I could go on, but it got in the way."], ["small", "Small", "A small thing."]];
export const MOST_TEXT = 2000;
/** Where the app keeps the files on Windows: its data folder, then saves, then report. */
export const REPORT_FOLDER = "%APPDATA%\\overture-of-empires\\saves\\report";
/** The hashes that open a part of the kit, and the heading each lands on. */
export const KIT_HASH = { "#plays": "kit-plays-h", "#session": "kit-session-h", "#feedback": "kit-feedback-h", "#testers": "kit-testers-h" };

/** The tester's guide, also in beta/TESTERS.md: [heading, lines]. */
export const GUIDE = [
  ["Install the beta", ["Unzip the folder you were sent anywhere you like, such as Documents.", "Open the folder and start Overture of Empires.exe. Nothing else is installed."]],
  ["The first-run warning", ["Windows warns you the first time, because the app is not signed with a paid certificate.", "Choose More info, then Run anyway. It does not ask again."]],
  ["What to try", ["Play each of the nine games to its end. A win and a loss both count, and the early games count too.", "In Capo, the story game, play until you meet an ambition or lose your country. You may play by the rules alone, or with an AI if you have one.", "Your play record, above, shows which games you have finished."]],
  ["When something goes wrong", ["Write it down in Tell us what happened, above, while you remember it. Help, Tell us what happened opens it too.", "Say what you were doing, what went wrong or felt off, and how bad it was."]],
  ["Send us the files", [`In the app, Save a report and Save the feedback file put a small file in the app's own folder. On Windows it is usually ${REPORT_FOLDER}: paste that into the address bar of a File Explorer window.`, "Send the files to the person who gave you the beta, by email or a message. Or copy the text the page shows and paste it in.", "The app sends nothing by itself. The files hold only what they show: no names, and nothing about your computer."]],
];

const el = (doc, tag, text, cls) => { const e = doc.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const two = (n) => String(n).padStart(2, "0");
const stamp = (now) => `${dayOf(now)}-${two(now.getHours())}${two(now.getMinutes())}`;
const nameOf = (k) => NINE.find(([x]) => x === k)?.[1] || k;
const cut = (t) => String(t ?? "").replace(/\r\n?/g, "\n").trim().slice(0, MOST_TEXT);

/** The play report: the record, how many of the nine are finished, and the player's own note, if any. */
export function reportOf(plays, note = "", now = new Date(), version = VERSION) {
  const done = finishedOf(plays);
  return { format: "overture-play-report", version: 1, app: version, made: dayOf(now), finished: done.filter(([, , n]) => n > 0).length, of: NINE.length,
    games: done.map(([game, , n]) => ({ game, finished: n })), plays, note: cut(note) };
}
/** The report's file name, without ".json". */
export const reportName = (now = new Date()) => `play-report-${stamp(now)}`;
/** The report as plain lines, to paste into a message. */
export function reportText(r) {
  return [`Overture of Empires ${r.app}, play report of ${r.made}.`, `Finished ${r.finished} of the ${r.of} games.`, "",
    ...r.plays.map((p) => `${p.date}  ${nameOf(p.game)}, ${p.ruleSet}, ${p.seats} seat${p.seats === 1 ? "" : "s"}: ${p.result}, ${p.moves} ${p.game === "game" ? "turns" : "moves"}, ${p.minutes} min, version ${p.version}.`),
    ...(r.note ? ["", `Note: ${r.note}`] : [])].join("\n");
}

/** What went wrong, checked: { ok: true, data } or { ok: false, field, why }. */
export function feedbackOf({ doing = "", wrong = "", how = "" } = {}, now = new Date(), version = VERSION, where = "desktop app") {
  if (!cut(wrong)) return { ok: false, field: "wrong", why: "Write what went wrong or felt off first." };
  if (!HOW_BAD.some(([k]) => k === how)) return { ok: false, field: "how", why: "Choose how bad it was first." };
  return { ok: true, data: { format: "overture-feedback", version: 1, app: version, on: where, made: dayOf(now), doing: cut(doing), wrong: cut(wrong), how } };
}
export const feedbackName = (now = new Date()) => `feedback-${stamp(now)}`;
export function feedbackText(f) {
  return [`Overture of Empires ${f.app}, ${f.on}, ${f.made}.`, `How bad: ${HOW_BAD.find(([k]) => k === f.how)[1]}.`, `What I was doing: ${f.doing || "(not said)"}`, `What went wrong: ${f.wrong}`].join("\n");
}

/** A labelled text box. */
function box(doc, id, label, hint, rows = 4) {
  const l = el(doc, "label"), t = el(doc, "textarea");
  l.setAttribute("for", id);
  l.append(el(doc, "span", label), ...(hint ? [el(doc, "span", hint, "l-note")] : []));
  Object.assign(t, { id, rows, maxLength: MOST_TEXT });
  t.setAttribute("spellcheck", "true");
  return [l, t];
}
/** Text to copy: a read-only box and Copy the text. say() tells what happened. */
function copyPart(doc, id, label, say) {
  const wrap = el(doc, "div", undefined, "l-kit-copy"), [l, t] = box(doc, id, label, "", 6), go = el(doc, "button", "Copy the text");
  t.readOnly = true; go.type = "button";
  go.addEventListener("click", async () => {
    try { await doc.defaultView.navigator.clipboard.writeText(t.value); say("Copied. Paste it into a message."); }
    catch { t.focus(); t.select?.(); say("The text is selected. Press Control and C to copy it."); }
  });
  wrap.hidden = true;
  wrap.append(l, t, go);
  return { wrap, show(text) { t.value = text; wrap.hidden = false; } };
}
const status = (doc) => { const p = el(doc, "p", "", "l-said"); p.setAttribute("role", "status"); p.setAttribute("aria-live", "polite"); return p; };

/** Your play record: how many of the nine, a plain table, a note and Save a report. */
async function playsPart(doc, host, o) {
  const plays = await readPlays({ b: o.b, store: o.store }), done = finishedOf(plays), n = done.filter(([, , c]) => c > 0).length, said = status(doc);
  const h = el(doc, "h3", "Your play record"), table = el(doc, "table"), head = el(doc, "tr"), cap = el(doc, "caption", "Each game, and its last finish", "vh");
  h.id = "kit-plays-h"; h.tabIndex = -1;
  head.append(...["Game", "Finished", "Last result", "Rule set", "Moves or turns", "Minutes", "Date"].map((t) => { const th = el(doc, "th", t); th.scope = "col"; return th; }));
  table.append(cap, head, ...done.map(([k, name, c]) => {
    const last = [...plays].reverse().find((p) => p.game === k && !p.lesson), tr = el(doc, "tr"), th = el(doc, "th", name);
    th.scope = "row";
    tr.append(th, el(doc, "td", c ? `${c} time${c === 1 ? "" : "s"}` : "Not yet"), ...(last ? [last.result, last.ruleSet, String(last.moves), String(last.minutes), last.date] : ["", "", "", "", ""]).map((t) => el(doc, "td", t)));
    return tr;
  }));
  const [nl, nt] = box(doc, "kit-note", "A note for the report (optional)", "Anything you want to say about the games. Leave out names and other private things.", 3);
  const go = el(doc, "button", o.app ? "Save a report" : "Save a report as a download"), copy = copyPart(doc, "kit-report-text", "The report as text", (t) => { said.textContent = t; });
  go.type = "button";
  go.addEventListener("click", async () => {
    const now = o.now?.() || new Date(), r = reportOf(await readPlays({ b: o.b, store: o.store }), nt.value, now), name = reportName(now);
    go.disabled = true;
    try {
      await o.b.saves.write("report", name, r);
      said.textContent = o.app ? `Saved as ${name}.json, in the app's folder for reports. For testers, below, says where that is.` : `Saved as ${name}.json in your downloads.`;
    } catch { said.textContent = "The report could not be saved. Its text is below to copy."; }
    finally { go.disabled = false; }
    copy.show(reportText(r));
  });
  host.append(h, el(doc, "p", `You have finished ${n} of the ${NINE.length} games.${plays.length ? "" : " Play one to its end and it shows here."}`),
    el(doc, "p", "A game counts when you play it to the end, won or lost. The record stays on this computer and is sent nowhere.", "l-note"), table, nl, nt, go, said, copy.wrap);
}

/** The session log for a test: off unless switched on here; Save it as a file, or Wipe it. Nothing is sent. */
async function sessionPart(doc, host, o) {
  const h = el(doc, "h3", "A session log, for a test"), said = status(doc), count = el(doc, "p"), l = el(doc, "label"), sw = el(doc, "input");
  h.id = "kit-session-h"; h.tabIndex = -1;
  Object.assign(sw, { type: "checkbox", id: "kit-session-on" });
  l.setAttribute("for", sw.id);
  l.append(sw, el(doc, "span", " Keep a session log for a test"));
  const tell = (r) => { sw.checked = r.on; count.textContent = `${r.on ? "On" : "Off"}. ${r.lines.length ? `${r.lines.length} line${r.lines.length === 1 ? "" : "s"} kept.` : "Nothing kept."}`; };
  tell(await readSession({ b: o.b, store: o.store }));
  sw.addEventListener("change", async () => {
    const ok = await switchSession(sw.checked, { b: o.b, store: o.store });
    said.textContent = !ok ? "The switch could not be kept on this computer." : sw.checked ? "On. It starts the next time Capo's page opens." : "Off. Nothing more is kept; the lines so far stay until you wipe them.";
    tell(await readSession({ b: o.b, store: o.store }));
  });
  const save = el(doc, "button", o.app ? "Save the session log as a file" : "Save the session log as a download"), wipe = el(doc, "button", "Wipe the session log");
  const copy = copyPart(doc, "kit-session-text", "The session log as text", (t) => { said.textContent = t; });
  save.type = wipe.type = "button";
  save.addEventListener("click", async () => {
    const now = o.now?.() || new Date(), f = sessionFile(await readSession({ b: o.b, store: o.store }), now), name = sessionName(now);
    save.disabled = true;
    try {
      await o.b.saves.write("report", name, f);
      said.textContent = o.app ? `Saved as ${name}.json, in the app's folder for reports.` : `Saved as ${name}.json in your downloads.`;
    } catch { said.textContent = "The log could not be saved. Its text is below to copy."; }
    finally { save.disabled = false; }
    copy.show(sessionText(f));
  });
  wipe.addEventListener("click", async () => {
    const ok = await wipeSession({ b: o.b, store: o.store });
    said.textContent = ok ? "Wiped. The log is empty." : "The log could not be wiped.";
    tell(await readSession({ b: o.b, store: o.store }));
  });
  host.append(h, el(doc, "p", "For a test the person who gave you the beta runs with you. Off unless you switch it on. It keeps, on this computer only, the seconds since Capo's page opened and the names of the screens and buttons used: never what you type, no names, nothing about your computer. Nothing is sent.", "l-note"),
    l, count, save, wipe, said, copy.wrap);
}

/** Tell us what happened: three questions, then a file (the app) or text to copy (the website). */
function feedbackPart(doc, host, o) {
  const h = el(doc, "h3", "Tell us what happened"), form = el(doc, "form"), said = status(doc);
  h.id = "kit-feedback-h"; h.tabIndex = -1;
  form.setAttribute("aria-labelledby", h.id);
  form.noValidate = true;
  const [dl, dt] = box(doc, "kit-doing", "What were you doing?", "For example: playing Shanty of the Shores against two bots, in the second round."), [wl, wt] = box(doc, "kit-wrong", "What went wrong, or felt off?", "Required. Plain words are best.");
  wt.setAttribute("aria-required", "true");
  const f = el(doc, "fieldset"), legend = el(doc, "legend", "How bad was it?");
  f.append(legend);
  for (const [k, word, note] of HOW_BAD) {
    const l = el(doc, "label"), i = el(doc, "input");
    Object.assign(i, { type: "radio", name: "kit-how", value: k });
    l.append(i, el(doc, "b", word), el(doc, "span", ` ${note}`, "l-note"));
    f.append(l);
  }
  const go = el(doc, "button", o.app ? "Save the feedback file" : "Make the text to copy"), copy = copyPart(doc, "kit-feedback-text", "Your feedback as text", (t) => { said.textContent = t; });
  go.type = "submit";
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const how = [...f.querySelectorAll("input")].find((i) => i.checked)?.value || "", now = o.now?.() || new Date();
    const r = feedbackOf({ doing: dt.value, wrong: wt.value, how }, now, VERSION, o.app ? "desktop app" : "website");
    wt.removeAttribute("aria-invalid"); f.removeAttribute("aria-invalid");
    if (!r.ok) {
      said.textContent = r.why;
      const at = r.field === "wrong" ? wt : f.querySelector("input");
      (r.field === "wrong" ? wt : f).setAttribute("aria-invalid", "true");
      at.focus();
      return;
    }
    if (o.app) {
      const name = feedbackName(now);
      go.disabled = true;
      try { await o.b.saves.write("report", name, r.data); said.textContent = `Thank you. Saved as ${name}.json, in the app's folder for reports. Send it when you send your report.`; }
      catch { said.textContent = "The file could not be saved. The text is below to copy."; }
      finally { go.disabled = false; }
    } else said.textContent = "Thank you. Copy the text below and send it to the person who asked you to test.";
    copy.show(feedbackText(r.data));
  });
  form.append(dl, dt, wl, wt, f, go);
  host.append(h, el(doc, "p", "Something broke, was hard to follow, or felt wrong? Tell us here. Nothing is sent: you hand the file over yourself.", "l-note"), form, said, copy.wrap);
}

/** For testers: the guide. */
function guidePart(doc, host) {
  const h = el(doc, "h3", "For testers");
  h.id = "kit-testers-h"; h.tabIndex = -1;
  host.append(h);
  for (const [head, lines] of GUIDE) host.append(el(doc, "h4", head), ...lines.map((t) => el(doc, "p", t)));
}

/**
 * Draws the kit into host. o: { b (the page's bridge), can (what info().can names), store, now() }. In the app (can names
 * saves.list) both files go in the app's folder for reports; on the website the report is a download and the feedback is
 * text to copy.
 */
export async function mountKit(doc, host, o = {}) {
  const can = Array.isArray(o.can) ? o.can : [], app = can.includes("saves.list");
  const parts = [["kit-plays", (s) => playsPart(doc, s, { ...o, app })], ["kit-session", (s) => sessionPart(doc, s, { ...o, app })], ["kit-feedback", (s) => feedbackPart(doc, s, { ...o, app })], ["kit-testers", (s) => guidePart(doc, s)]];
  const sections = [];
  for (const [id, fill] of parts) {
    const s = el(doc, "section", undefined, "l-kit");
    s.id = id; s.setAttribute("aria-labelledby", `${id}-h`);
    await fill(s);
    sections.push(s);
  }
  host.replaceChildren(...sections);
  return sections;
}

/** The heading a hash lands on (#feedback, #testers, #plays, #session), or null. */
export const kitTarget = (hash) => KIT_HASH[String(hash || "")] || null;
