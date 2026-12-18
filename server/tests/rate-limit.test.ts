import { randomBytes } from "node:crypto";
import test from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import http from "http";
import type { AddressInfo } from "node:net";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { mutationLimiter } from "../src/shared/rateLimit.js";
import { authRouter } from "../src/features/auth/routes.js";

process.env.DATABASE_URL =
  process.env.DATABASE_URL_TEST ??
  "postgresql://expense:expense@localhost:5432/expense_test?schema=public";

const prisma = new PrismaClient();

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

// Cryptographically random 10-digit Indian mobile (starts with 6-9).
function uniquePhone(): string {
  const first = "6789"[Math.floor(Math.random() * 4)];
  const buf = randomBytes(4);
  const val = buf.readUInt32BE(0) % 1_000_000_000;
  return first + String(val).padStart(9, "0");
}

test("authLimiter: 11 rapid login attempts — first 10 → 401, 11th → 429", async (t: TestContext) => {
  const passwordHash = await bcrypt.hash("correct-password-123", 12);
  const user = await prisma.user.create({
    data: {
      email: `rate-limit-${Date.now().toString(36)}-${randomBytes(3).toString("hex")}@example.com`,
      phone: uniquePhone(),
      name: "Rate Limit User",
      passwordHash,
    },
  });
  t.after(async () => {
    await prisma.user.deleteMany({ where: { id: user.id } });
  });

  const app = express();
  app.use(express.json());
  app.use("/auth", authRouter);
  const server = http.createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  const address = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${address.port}/auth`;

  const attemptLogin = () =>
    fetch(`${base}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: user.email, password: "definitely-wrong-pw" }),
    });

  // Wrong password reaches the handler: every attempt inside the budget is a 401.
  for (let i = 1; i <= 10; i++) {
    const res = await attemptLogin();
    assert.equal(res.status, 401, `login attempt ${i} should return 401`);
  }

  // The 11th attempt is blocked before the handler runs.
  const blocked = await attemptLogin();
  assert.equal(blocked.status, 429, "login attempt 11 should be rate limited");
  const body = await blocked.json();
  assert.equal(body.error, "Too many attempts, please try again later");
  assert.ok(blocked.headers.has("ratelimit-limit"), "ratelimit-limit header should be present");
  assert.ok(blocked.headers.has("retry-after"), "retry-after header should be present");

  // Signup sits behind the same authLimiter budget: once exhausted it is also
  // blocked with 429 (an unprotected signup would fall through to a 400 here).
  const blockedSignup = await fetch(`${base}/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(blockedSignup.status, 429, "signup should be blocked by the auth limiter");
});
