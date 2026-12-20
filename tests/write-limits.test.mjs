import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { forwardApi } from "../deploy/gateway/forward.mjs";

const hooks = registerHooks({
  resolve(name, context, next) {
    if (name !== "cloudflare:workers") return next(name, context);
    return { shortCircuit: true, url: "data:text/javascript,export class DurableObject {}" };
  },
});
const { MaiPickApi } = await import("../deploy/cloudflare/api.mjs");
hooks.deregister();

const small = 16 * 1024, large = 6 * 1024 * 1024;
function streamRequest(path, method, length, pull) {
  const headers = new Headers({ "content-type": "application/json", cookie: "mp_session=" + "a".repeat(43) });
  if (length !== null) headers.set("content-length", String(length));
  return new Request("https://example.org/api/" + path, {
    method, headers, duplex: "half", body: new ReadableStream({ pull }, { highWaterMark: 0 }),
  });
}

test("Cloudflare checks declared size and charges rejected writes before pulling any bytes", async t => {
  const counters = new DatabaseSync(":memory:");
  t.after(() => counters.close());
  const sql = { exec(query, ...args) {
    const rows = counters.prepare(query).all(...args);
    return { toArray: () => rows };
  } };
  const ctx = { storage: { sql } };
  const db = { prepare: () => ({ bind: () => ({ first: () => ({ id: "owner" }) }) }) };
  const api = new MaiPickApi(ctx);
  api.ctx = ctx;
  api.env = { DB: { withSession: () => db } };
  for (const [paths, limit, quota] of [
    [[["login", "POST"], ["register", "POST"], ["account", "DELETE"]], small, 12],
    [[["collection", "PUT"]], large, 30],
    [[["shares", "POST"]], large, 30],
  ]) {
    for (let i = 0; i < quota + paths.length; i++) {
      let pulls = 0;
      const request = streamRequest(...paths[i % paths.length], i < quota ? limit + 1 : 2, c => { pulls++; c.close(); });
      const response = await api.fetch(request);
      assert.equal(pulls, 0);
      assert.equal(response.status, i < quota ? 413 : 429);
      assert.deepEqual(await response.json(), { error: i < quota ? "清单太大。" : "请求过于频繁，请稍后再试。" });
    }
  }
});

test("gateway rejects oversized headers and bounds chunked uploads while streaming to origin", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls++;
    const bytes = await new Response(options.body).arrayBuffer();
    return Response.json(bytes.byteLength);
  });
  const send = req => forwardApi(req, "https://origin.example.org");
  let pulls = 0;
  const early = await send(streamRequest("login", "POST", small + 1, c => { pulls++; c.close(); }));
  assert.equal(early.status, 413);
  assert.equal(pulls + calls, 0);
  for (const size of [large, large + 1]) {
    const response = await send(streamRequest("collection", "PUT", null, c => {
      c.enqueue(new Uint8Array(large));
      if (size > large) c.enqueue(new Uint8Array(1));
      c.close();
    }));
    assert.equal(response.status, size === large ? 200 : 413);
    if (response.ok) assert.equal(await response.json(), large);
  }
});
