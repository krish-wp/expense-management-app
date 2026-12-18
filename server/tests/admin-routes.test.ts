import { randomBytes } from "node:crypto";
import test from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { AddressInfo } from "node:net";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { adminRouter } from "../src/features/admin/routes.js";
import { signToken } from "../src/shared/jwt.js";

process.env.DATABASE_URL =
  process.env.DATABASE_URL_TEST ??
  "postgresql://expense:expense@localhost:5432/expense_test?schema=public";

const prisma = new PrismaClient();

const PASSWORD = "test-password-12345";

// Cryptographically random 10-digit Indian mobile (starts with 6-9).
function uniquePhone(): string {
  const first = "6789"[Math.floor(Math.random() * 4)];
  const buf = randomBytes(4);
  const val = buf.readUInt32BE(0) % 1_000_000_000;
  return first + String(val).padStart(9, "0");
}

async function createAdmin() {
  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  return prisma.user.create({
    data: {
      email: `admin-routes-${randomBytes(6).toString("hex")}@example.com`,
      phone: uniquePhone(),
      name: "Admin Routes User",
      passwordHash,
      role: "ADMIN",
    },
  });
}

async function startAdminServer(t: TestContext): Promise<string> {
  const app = express();
  app.use(express.json());
  app.use("/admin", adminRouter);
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  const address = server.address() as AddressInfo;
  return `http://127.0.0.1:${address.port}/admin`;
}

test("admin mutation routes: 31 rapid DELETEs — first 30 → 404, 31st → 429; PATCH limited; GET unlimitted", async (t) => {
  const admin = await createAdmin();
  t.after(async () => {
    await prisma.user.deleteMany({ where: { id: admin.id } });
  });

  const base = await startAdminServer(t);
  const headers = { Authorization: `Bearer ${signToken(admin.id, admin.role)}` };
  const deleteUrl = `${base}/friendships/nonexistent-friendship-id`;

  // First 30 DELETEs reach the handler: the friendship does not exist → 404.
  for (let i = 1; i <= 30; i++) {
    const res = await fetch(deleteUrl, { method: "DELETE", headers });
    assert.equal(res.status, 404, `DELETE request ${i} should return 404`);
  }

  // The 31st is blocked before the handler by mutationLimiter.
  const blocked = await fetch(deleteUrl, { method: "DELETE", headers });
  assert.equal(blocked.status, 429, "DELETE request 31 should be rate limited");
  const body = await blocked.json();
  assert.equal(body.error, "Too many requests, please try again later");
  assert.ok(blocked.headers.has("ratelimit-limit"), "ratelimit-limit header should be present");
  assert.ok(blocked.headers.has("retry-after"), "retry-after header should be present");

  // PATCH shares the exhausted mutation budget.
  const blockedPatch = await fetch(`${base}/users/some-user-id/role`, {
    method: "PATCH",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ role: "USER" }),
  });
  assert.equal(blockedPatch.status, 429, "PATCH should be rate limited once the budget is spent");

  // GET routes stay unlimitted — read-only, client-cached.
  const stats = await fetch(`${base}/stats`, { headers });
  assert.equal(stats.status, 200, "GET /admin/stats should not be rate limited");
});
