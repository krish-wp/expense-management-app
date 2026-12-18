import test from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { AddressInfo } from "node:net";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { adminRouter } from "../src/features/admin/routes.js";
import { signToken } from "../src/shared/jwt.js";
import { requireAdmin, hasRole } from "../src/shared/roleAccess.js";

process.env.DATABASE_URL =
  process.env.DATABASE_URL_TEST ??
  "postgresql://expense:expense@localhost:5432/expense_test?schema=public";

const prisma = new PrismaClient();

const PASSWORD = "test-password-12345";

async function createUser(email: string, phone: string, name: string, role: "ADMIN" | "USER" = "USER") {
  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  return prisma.user.create({
    data: { email, phone, name, passwordHash, role },
  });
}

async function cleanup(users: string[]) {
  await prisma.user.deleteMany({
    where: { id: { in: users } },
  });
}

function mockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown = null;
  const res = {
    setHeader(name: string, value: string) {
      headers[name] = value;
      return res;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(data: unknown) {
      body = data;
      return res;
    },
    get headers() {
      return headers;
    },
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
    headersSent: false,
  } as unknown;
  return res as { statusCode: number; body: unknown; headers: Record<string, string>; headersSent: boolean };
}

function mockReq(userId: string | undefined) {
  return {
    headers: {},
    userId,
  } as unknown as Request;
}

test("hasRole: returns true only for exact role match", () => {
  assert.equal(hasRole("ADMIN", "ADMIN"), true);
  assert.equal(hasRole("USER", "ADMIN"), false);
  assert.equal(hasRole(undefined, "ADMIN"), false);
  assert.equal(hasRole("ADMIN", "USER"), false);
});

test("requireAdmin: missing userId returns 401", async () => {
  const res = mockRes();
  await requireAdmin(mockReq(undefined), res, () => {});
  assert.equal(res.statusCode, 401);
  assert.equal((res.body as { error: string }).error, "Unauthorized");
});

test("requireAdmin: non-existent user returns 401", async () => {
  const res = mockRes();
  await requireAdmin(mockReq("nonexistent-user-id"), res, () => {});
  assert.equal(res.statusCode, 401);
  assert.equal((res.body as { error: string }).error, "Unauthorized");
});

test("requireAdmin: regular USER role returns 403", async (t) => {
  const user = await createUser("admin-test@example.com", "9000000099", "Regular User", "USER");
  t.after(async () => { await cleanup([user.id]); });

  const res = mockRes();
  await requireAdmin(mockReq(user.id), res, () => {});
  assert.equal(res.statusCode, 403);
  assert.equal((res.body as { error: string }).error, "Forbidden: admin access required");
});

test("requireAdmin: ADMIN role returns 200 and calls next", async (t) => {
  const user = await createUser("admin-test2@example.com", "9000000098", "Admin User", "ADMIN");
  t.after(async () => { await cleanup([user.id]); });

  let nextCalled = false;
  const res = mockRes();
  await requireAdmin(mockReq(user.id), res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, 200);
});

test("requireAdmin: does not trust JWT role claim — DB lookup is authoritative", async (t) => {
  // Create a USER in the DB. Even if a forged JWT claims role=ADMIN,
  // requireAdmin looks up the DB and must return 403.
  const user = await createUser("admin-test3@example.com", "9000000097", "Db Lookup User", "USER");
  t.after(async () => { await cleanup([user.id]); });

  const res = mockRes();
  // The req only has userId (from JWT). requireAdmin ignores any role
  // that might be in the token and checks the DB.
  await requireAdmin(mockReq(user.id), res, () => {});
  assert.equal(res.statusCode, 403);
  assert.equal((res.body as { error: string }).error, "Forbidden: admin access required");
});

async function startAdminServer(t: TestContext): Promise<string> {
  const app = express();
  app.use("/admin", adminRouter);
  const server = app.listen(0);
  t.after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  const address = server.address() as AddressInfo;
  return `http://127.0.0.1:${address.port}/admin/stats`;
}

test("admin router: no token returns 401", async (t) => {
  const url = await startAdminServer(t);

  const response = await fetch(url);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "Unauthorized" });
});

test("admin router authenticates tokens and enforces the database role", async (t) => {
  const admin = await createUser(
    "admin-route-test@example.com",
    "9000000096",
    "Admin Route User",
    "ADMIN",
  );
  const regularUser = await createUser(
    "user-route-test@example.com",
    "9000000095",
    "Regular Route User",
  );
  t.after(async () => { await cleanup([admin.id, regularUser.id]); });

  const url = await startAdminServer(t);
  const adminResponse = await fetch(url, {
    headers: { Authorization: `Bearer ${signToken(admin.id, admin.role)}` },
  });
  const regularUserResponse = await fetch(url, {
    headers: { Authorization: `Bearer ${signToken(regularUser.id, regularUser.role)}` },
  });

  assert.equal(adminResponse.status, 200);
  assert.equal(regularUserResponse.status, 403);
});

test("admin router: forged JWT role=ADMIN for a DB USER returns 403 (DB lookup wins)", async (t) => {
  const user = await createUser(
    "admin-forged-role@example.com",
    "9000000094",
    "Forged Role User",
    "USER",
  );
  t.after(async () => { await cleanup([user.id]); });

  const url = await startAdminServer(t);
  // Sign a token that claims role=ADMIN while the database says USER.
  const forgedToken = signToken(user.id, "ADMIN");
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${forgedToken}` },
  });

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), {
    error: "Forbidden: admin access required",
  });
});
