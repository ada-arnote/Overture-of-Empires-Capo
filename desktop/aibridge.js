// SPDX-License-Identifier: AGPL-3.0-or-later
// Overture of Empires, desktop shell: the Capo bridge (tools/capo-mcp.mjs) started by the app, so the player's own AI
// app can tell Capo's story with no terminal and no pasted page token.
// Plain Node, no Electron: main.js hands in the bridge's own makeBridge and loadTokens, Node's http and fetch.
// The bridge runs in this process, as an HTTP server on 127.0.0.1 only. Its tokens are kept in the app's data folder
// (capo-bridge.json, the bridge's own --tokens-file format), and the port it last used in aibridge.json.
// The page never sees the page token and never fetches the bridge: it asks the shell, and call() makes the request,
// adds the token, and allows only the /capo/ paths the page uses. Streamed answers come back a line at a time.
// The player gets connect: the MCP address with its app token, and a stdio command for apps that start the bridge.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { writeWhole } from "./files.js";

/** The page's paths on the bridge and their methods (site/aimore.js). Nothing else is relayed. */
export const PATHS = Object.freeze({ "/capo/hello": "GET", "/capo/ask": "POST", "/capo/listen": "GET", "/capo/state": "POST", "/capo/answer": "POST" });
export const MAX_BODY = 600000; // the bridge's own limit
export const PORT = 8125; // the bridge's usual port (src/story/bridge.js BRIDGE_PORT)

const refuse = (why) => { throw new Error(`refused: ${why}`); };
const portOk = (n) => Number.isInteger(n) && n >= 0 && n < 65536;

/**
 * o: root (absolute data folder), makeBridge and loadTokens (from tools/capo-mcp.mjs), createServer (node:http),
 * fetch, script (the path of tools/capo-mcp.mjs, for the stdio command), runner { command, env } (what runs that
 * script as Node: node, or the app itself with ELECTRON_RUN_AS_NODE=1), port (the port to try first; 0 for any), log.
 */
export function createAibridge(o) {
  if (typeof o.root !== "string" || !path.isAbsolute(o.root)) throw new Error("aibridge root must be an absolute path");
  const tokensFile = path.join(o.root, "capo-bridge.json"), portFile = path.join(o.root, "aibridge.json");
  const runner = o.runner || { command: process.execPath, env: {} }, prefer = portOk(o.port) ? o.port : PORT;
  let run = null, starting = null;
  const live = new Set(); // relayed calls in flight, stopped with the bridge

  async function remembered() {
    try { const n = JSON.parse(await readFile(portFile, "utf8")).port; return portOk(n) && n > 0 ? n : prefer; } catch { return prefer; }
  }
  const listen = (server, port) => new Promise((ok, no) => {
    const fail = (e) => { server.off("listening", done); no(e); }, done = () => { server.off("error", fail); ok(server.address().port); };
    server.once("error", fail); server.once("listening", done); server.listen(port, "127.0.0.1");
  });
  /** Is a Capo bridge with our tokens already on this port? (One the player's AI app started with our tokens file.) */
  async function ours(port, tokens) {
    try {
      const r = await o.fetch(`http://127.0.0.1:${port}/capo/hello`, { headers: { Authorization: `Bearer ${tokens.page}` }, signal: AbortSignal.timeout(2000) });
      return r.ok && (await r.json())?.bridge === "capo-bridge";
    } catch { return false; }
  }

  function connect() {
    const url = `http://127.0.0.1:${run.port}/mcp`, token = run.tokens.client;
    return {
      url, token, header: `Authorization: Bearer ${token}`,
      http: `claude mcp add --transport http capo ${url} --header "Authorization: Bearer ${token}"`,
      // An app that starts the bridge itself: it finds this one on the port and passes its calls on.
      stdio: { command: runner.command, args: [o.script, "--stdio", "--port", String(run.port), "--tokens-file", tokensFile], env: { ...runner.env } },
    };
  }
  const view = () => ({ port: run.port, shared: !run.owned, connect: connect() });

  /** Starts the bridge, or answers the running one: { port, shared, connect }. */
  async function start() {
    if (run) return view();
    if (starting) return starting;
    starting = (async () => {
      const tokens = o.loadTokens(tokensFile), want = await remembered();
      const bridge = o.makeBridge({ tokens, origins: [], log: o.log });
      let server = o.createServer(bridge.http), port, owned = true;
      try { port = await listen(server, want); }
      catch (e) {
        if (e.code !== "EADDRINUSE") throw e;
        if (want && await ours(want, tokens)) { bridge.close(); server = null; owned = false; port = want; }
        else { server = o.createServer(bridge.http); port = await listen(server, 0); } // taken by something else: any free port
      }
      run = { port, owned, tokens, bridge: owned ? bridge : null, server };
      if (owned && port !== want) await writeWhole(portFile, Buffer.from(JSON.stringify({ port }), "utf8")).catch(() => {});
      return view();
    })();
    try { return await starting; } finally { starting = null; }
  }

  /** Stops the bridge this app started, and every call relayed to it. A bridge it found running is left alone. */
  async function stop() {
    if (starting) await starting.catch(() => {});
    for (const c of live) c.abort();
    const r = run; run = null;
    if (r?.owned) {
      r.bridge.close();
      await new Promise((ok) => { r.server.close(() => ok()); r.server.closeAllConnections?.(); });
    }
    return { ok: true };
  }

  function status() { return run ? { running: true, ...view() } : { running: false }; }

  /**
   * One of the page's calls, made by the shell with the page token. at: a path in PATHS; body: an object, for POST.
   * Answers { ok, status, body } for a plain answer, or { ok, status, lines, ended } for a streamed one, whose lines go
   * to opts.onLine(obj) one at a time (onLine returns true to stop). opts.signal stops it too.
   */
  async function call(at, body, opts = {}) {
    if (typeof at !== "string" || !Object.hasOwn(PATHS, at)) refuse("not a bridge path the page uses");
    const method = PATHS[at];
    let text;
    if (method === "GET") { if (body != null) refuse("this path takes no body"); }
    else {
      if (!body || typeof body !== "object" || Array.isArray(body)) refuse("the body must be an object");
      text = JSON.stringify(body);
      if (Buffer.byteLength(text) > MAX_BODY) refuse("the body is too large");
    }
    if (!run) return { ok: false, status: 0, error: "The bridge is not running." };
    const r = run, ctl = new AbortController(), stopIt = () => ctl.abort(), onLine = typeof opts.onLine === "function" ? opts.onLine : null;
    if (opts.signal?.aborted) return { ok: false, status: 0, error: "Stopped." };
    opts.signal?.addEventListener("abort", stopIt, { once: true });
    live.add(ctl);
    let res = null, lines = 0;
    try {
      res = await o.fetch(`http://127.0.0.1:${r.port}${at}`, { method, body: text, signal: ctl.signal, cache: "no-store",
        headers: { Authorization: `Bearer ${r.tokens.page}`, ...(text && { "Content-Type": "application/json" }) } });
      if (!/ndjson/.test(res.headers.get("content-type") || "")) {
        const t = await res.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch { /* not JSON */ }
        return { ok: res.ok, status: res.status, body: j };
      }
      const reader = res.body.getReader(), dec = new TextDecoder();
      for (let buf = "", done = false; !done;) {
        const piece = await reader.read();
        done = piece.done; buf += dec.decode(piece.value, { stream: !done });
        const all = buf.split("\n"); buf = done ? "" : all.pop();
        for (const l of all) {
          let d; try { d = JSON.parse(l); } catch { continue; } // an empty line
          lines++;
          if (onLine && onLine(d) === true) { ctl.abort(); return { ok: true, status: res.status, lines, ended: "stopped" }; }
        }
      }
      return { ok: true, status: res.status, lines, ended: "done" };
    } catch {
      if (ctl.signal.aborted) return res ? { ok: true, status: res.status, lines, ended: "stopped" } : { ok: false, status: 0, error: "Stopped." };
      if (!r.owned && run === r) run = null; // the bridge we found has gone: start() starts our own
      return { ok: false, status: res?.status || 0, error: "The bridge did not answer." };
    } finally { live.delete(ctl); opts.signal?.removeEventListener("abort", stopIt); }
  }

  return Object.freeze({ start, stop, status, call, tokensFile });
}
