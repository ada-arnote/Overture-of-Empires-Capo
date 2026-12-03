// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests for desktop/aibridge.js: the Capo bridge started by the app, with the real bridge (tools/capo-mcp.mjs) on
// 127.0.0.1. Run with: node --test "desktop/test/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { Agent, createServer, request } from "node:http";
import { createServer as netServer } from "node:net";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAibridge, PATHS } from "../aibridge.js";
import { loadTokens, makeBridge } from "../../tools/capo-mcp.mjs";

const SCRIPT = fileURLToPath(new URL("../../tools/capo-mcp.mjs", import.meta.url));
const freePort = () => new Promise((ok) => { const s = netServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
const canListen = (port) => new Promise((ok) => { const s = netServer(); s.once("error", () => ok(false)); s.listen(port, "127.0.0.1", () => s.close(() => ok(true))); });

async function fresh(t, more = {}) {
  const root = more.root || await mkdtemp(path.join(tmpdir(), "oe-aibridge-"));
  if (!more.root) t.after(() => rm(root, { recursive: true, force: true }));
  const seen = [];
  // The real bridge, with a look at each request it gets.
  const spy = (opts) => { const b = makeBridge(opts); return { ...b, http: (req, res) => { seen.push({ url: req.url, auth: req.headers.authorization || "" }); return b.http(req, res); } }; };
  const ab = createAibridge({ root, makeBridge: spy, loadTokens, createServer, fetch: globalThis.fetch, script: SCRIPT, runner: { command: "node", env: {} }, port: more.port ?? await freePort() });
  t.after(() => ab.stop());
  return { root, ab, seen };
}
const tokensOf = async (ab) => JSON.parse(await readFile(ab.tokensFile, "utf8"));
const mcp = (url, token, method, params) => fetch(url, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }).then((r) => r.json());

test("starts on a free port on this computer, with tokens in the data folder, and says how to connect", async (t) => {
  const port = await freePort(), { ab } = await fresh(t, { port });
  assert.deepEqual(ab.status(), { running: false });
  const got = await ab.start();
  assert.equal(got.port, port);
  assert.equal(got.shared, false);
  const tokens = await tokensOf(ab);
  assert.equal(got.connect.url, `http://127.0.0.1:${port}/mcp`);
  assert.equal(got.connect.token, tokens.client);
  assert.ok(!JSON.stringify(got).includes(tokens.page), "the page token is never shown");
  assert.deepEqual(got.connect.stdio.args, [SCRIPT, "--stdio", "--port", String(port), "--tokens-file", ab.tokensFile]);
  const st = ab.status();
  assert.equal(st.running, true);
  assert.equal(st.port, port);
  assert.deepEqual(await ab.start(), got, "a second start answers the running bridge");
  // The AI app's side works with the app token it was given.
  const init = await mcp(got.connect.url, got.connect.token, "initialize", { protocolVersion: "2025-06-18" });
  assert.equal(init.result.serverInfo.name, "capo-bridge");
});

test("a relayed call reaches the bridge with the page token added", async (t) => {
  const { ab, seen } = await fresh(t);
  await ab.start();
  const { page } = await tokensOf(ab);
  const hello = await ab.call("/capo/hello");
  assert.equal(hello.ok, true);
  assert.equal(hello.body.bridge, "capo-bridge");
  assert.deepEqual(seen.at(-1), { url: "/capo/hello", auth: `Bearer ${page}` });
  assert.equal((await ab.call("/capo/state", { state: { turn: 3 } })).status, 204);
});

test("a streamed ask: lines come back one at a time, and the AI app's reply reaches the page", async (t) => {
  const { ab } = await fresh(t);
  const { connect } = await ab.start();
  const lines = [];
  const asked = ab.call("/capo/ask", { kind: "turn", prompt: "Tell the next turn in one line." }, { onLine: (d) => { lines.push(d); return typeof d.text === "string"; } });
  while (!lines.length) await new Promise((r) => setTimeout(r, 20));
  const next = await mcp(connect.url, connect.token, "tools/call", { name: "capo_next", arguments: {} });
  assert.match(next.result.content[1].text, /next turn/);
  const reply = await mcp(connect.url, connect.token, "tools/call", { name: "capo_reply", arguments: { text: "Rain falls on the capital." } });
  assert.ok(!reply.result.isError);
  const end = await asked;
  assert.equal(end.ok, true);
  assert.equal(end.ended, "stopped");
  assert.deepEqual(lines.map((d) => d.at || d.text), ["waiting", "taken", "Rain falls on the capital."]);
});

test("a listen is stopped by its signal", async (t) => {
  const { ab } = await fresh(t);
  await ab.start();
  const stop = new AbortController(), got = [];
  const heard = ab.call("/capo/listen", null, { signal: stop.signal, onLine: (d) => { got.push(d); stop.abort(); } });
  const end = await heard;
  assert.deepEqual(got, [{ at: "ready" }]);
  assert.equal(end.ended, "stopped");
});

test("only the page's /capo/ paths, with their methods and bodies, are relayed", async (t) => {
  const { ab, seen } = await fresh(t);
  await ab.start();
  for (const p of ["/mcp", "/capo/../mcp", "/capo/nothing", "/capo/hello?x=1", "http://127.0.0.1/capo/hello", "", null, 5]) await assert.rejects(ab.call(p), /refused/, String(p));
  await assert.rejects(ab.call("/capo/hello", { a: 1 }), /refused/);
  await assert.rejects(ab.call("/capo/state"), /refused/);
  await assert.rejects(ab.call("/capo/state", [1]), /refused/);
  await assert.rejects(ab.call("/capo/state", { state: "x".repeat(700000) }), /refused/);
  assert.equal(seen.length, 0, "nothing reached the bridge");
  assert.deepEqual(Object.keys(PATHS).sort(), ["/capo/answer", "/capo/ask", "/capo/hello", "/capo/listen", "/capo/state"]);
});

test("stop frees the port and ends calls in flight; a call after stop says so", async (t) => {
  const { ab } = await fresh(t);
  const { port } = await ab.start();
  assert.equal(await canListen(port), false);
  const heard = ab.call("/capo/listen", null, { onLine: () => false });
  await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual(await ab.stop(), { ok: true });
  assert.ok((await heard).ok !== undefined);
  assert.equal(await canListen(port), true);
  assert.deepEqual(ab.status(), { running: false });
  assert.equal((await ab.call("/capo/hello")).ok, false);
});

test("a second start reuses the tokens and the port, also from a new app run", async (t) => {
  const { root, ab } = await fresh(t);
  const first = await ab.start();
  await ab.stop();
  const again = await ab.start();
  assert.equal(again.connect.token, first.connect.token);
  assert.equal(again.port, first.port);
  await ab.stop();
  const { ab: other } = await fresh(t, { root, port: await freePort() });
  const later = await other.start();
  assert.equal(later.connect.token, first.connect.token);
});

test("a port taken by something else: another free port, kept for next time", async (t) => {
  const port = await freePort(), squat = createServer((_q, s) => s.end("no")).listen(port, "127.0.0.1");
  t.after(() => squat.close());
  const { root, ab } = await fresh(t, { port });
  const got = await ab.start();
  assert.notEqual(got.port, port);
  assert.deepEqual(JSON.parse(await readFile(path.join(root, "aibridge.json"), "utf8")), { port: got.port });
});

test("a Capo bridge with our tokens already on the port is used, not stopped", async (t) => {
  const { root, ab } = await fresh(t);
  const first = await ab.start();
  const { ab: second } = await fresh(t, { root, port: first.port });
  const got = await second.start();
  assert.equal(got.shared, true);
  assert.equal(got.port, first.port);
  assert.equal((await second.call("/capo/hello")).body.bridge, "capo-bridge");
  await second.stop();
  assert.equal((await ab.call("/capo/hello")).ok, true, "the first bridge still runs");
});

test("stop closes every open connection at once: a kept-alive client, a listen it did not relay, an AI app waiting", async (t) => {
  const { ab } = await fresh(t);
  const { port, connect } = await ab.start();
  const { page } = await tokensOf(ab);
  const agent = new Agent({ keepAlive: true, keepAliveMsecs: 60000 });
  t.after(() => agent.destroy());
  const get = (p, keep) => new Promise((ok, no) => {
    const req = request({ host: "127.0.0.1", port, path: p, agent, headers: { Authorization: `Bearer ${page}` } }, (res) => {
      if (keep) { ok(res); return; }
      res.resume(); res.on("end", () => ok(res.statusCode));
    });
    req.on("error", no); req.end();
  });
  assert.equal(await get("/capo/hello"), 200); // its socket stays open, idle, in the agent
  const listen = await get("/capo/listen", true); // a stream the shell did not relay
  const ended = new Promise((ok) => { listen.on("close", ok); listen.on("error", ok); listen.resume(); });
  const waiting = mcp(connect.url, connect.token, "tools/call", { name: "capo_next", arguments: { wait: 50 } }).catch((e) => e);
  await new Promise((r) => setTimeout(r, 50));
  const t0 = Date.now();
  await ab.stop();
  await ended;
  await waiting;
  assert.ok(Date.now() - t0 < 1000, `stop took ${Date.now() - t0} ms`);
  assert.equal(await canListen(port), true);
});
