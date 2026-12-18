import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import http from "http";
import { mutationLimiter } from "../src/shared/rateLimit.js";

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(mutationLimiter);
  app.post("/test", (_req, res) => {
    res.json({ ok: true });
  });
  return app;
}

test("mutationLimiter allows requests up to the limit then blocks", async () => {
  const app = createTestApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}`;

  // 30 requests should succeed
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${base}/test`, { method: "POST" });
    assert.equal(res.status, 200, `request ${i + 1} should be allowed`);
  }

  // 31st request should be rate limited (429)
  const res = await fetch(`${base}/test`, { method: "POST" });
  assert.equal(res.status, 429, "request 31 should be rate limited");
  const body = await res.json();
  assert.equal(body.error, "Too many requests, please try again later");

  // Rate limit headers should be present
  assert.ok(res.headers.has("ratelimit-limit"), "ratelimit-limit header should be present");
  assert.ok(res.headers.has("ratelimit-remaining"), "ratelimit-remaining header should be present");
  assert.ok(res.headers.has("retry-after"), "retry-after header should be present");

  await new Promise<void>((resolve) => server.close(resolve));
});

test("mutationLimiter: only POST is limited; GET passes through", async () => {
  const app = express();
  app.use(express.json());
  app.post("/test", mutationLimiter, (_req, res) => {
    res.json({ ok: true });
  });
  app.get("/test", (_req, res) => {
    res.json({ ok: true });
  });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}`;

  // GET should pass through (limiter only on POST)
  const getRes = await fetch(`${base}/test`, { method: "GET" });
  assert.equal(getRes.status, 200, "GET should not be rate limited");

  await new Promise<void>((resolve) => server.close(resolve));
});
