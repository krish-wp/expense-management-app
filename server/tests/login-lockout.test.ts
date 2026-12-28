import { randomBytes } from "crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { login } from "../src/features/auth/service.js";

process.env.DATABASE_URL =
  process.env.DATABASE_URL_TEST ??
  "postgresql://expense:expense@localhost:5432/expense_test?schema=public";

const prisma = new PrismaClient();

const PASSWORD = "correct-password-123";
const SUFFIX = Date.now().toString(36);

function uniqueEmail(base: string) {
  return base.replace("@", `${SUFFIX}@`);
}
function uniquePhone(base: string) {
  const first = "6789"[Math.floor(Math.random() * 4)];
  const buf = randomBytes(4);
  const val = buf.readUInt32BE(0) % 1_000_000_000;
  const rest = String(val).padStart(9, "0");
  return first + rest;
}

async function createLockedUser(email: string, phone: string) {
  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  return prisma.user.create({
    data: { email, phone, name: "Lockout User", passwordHash },
  });
}

async function cleanup(userId: string) {
  await prisma.user.delete({ where: { id: userId } });
}

const mockRes = () => ({ cookie() {} }) as unknown as Parameters<typeof login>[1];

test("login: wrong password increments failed attempts", async (t) => {
  const user = await createLockedUser(uniqueEmail("alice@example.com"), uniquePhone("9000000001"));
  t.after(async () => { await cleanup(user.id); });

  // 4 wrong passwords — should not lock yet (lock at 5).
  for (let i = 0; i < 4; i++) {
    const result = await login({ email: user.email, password: "wrong-password" }, mockRes());
    assert.equal((result as { status: number }).status, 401);
  }

  const updated = await prisma.user.findUnique({ where: { id: user.id }, select: { failedLoginAttempts: true } });
  assert.equal(updated?.failedLoginAttempts, 4);
  assert.ok(!updated?.lockUntil);
});

test("login: 5th wrong password locks account for 15 minutes", async (t) => {
  const user = await createLockedUser(uniqueEmail("bob@example.com"), uniquePhone("9000000002"));
  t.after(async () => { await cleanup(user.id); });

  // 5 wrong passwords → lock.
  for (let i = 0; i < 5; i++) {
    const result = await login({ email: user.email, password: "wrong-password" }, mockRes());
    assert.equal((result as { status: number }).status, 401);
  }

  const updated = await prisma.user.findUnique({
    where: { id: user.id },
    select: { failedLoginAttempts: true, lockUntil: true },
  });
  assert.equal(updated?.failedLoginAttempts, 5);
  assert.ok(updated?.lockUntil, "lockUntil should be set");
  assert.ok(updated!.lockUntil!.getTime() > Date.now(), "lockUntil should be in the future");

  // While locked, even correct password is rejected.
  const locked = await login({ email: user.email, password: PASSWORD }, mockRes());
  assert.equal((locked as { status: number }).status, 401);
  assert.equal((locked as { error: string }).error, "Account temporarily locked. Try again later.");
});

test("login: successful login resets failure counter", async (t) => {
  const user = await createLockedUser(uniqueEmail("carol@example.com"), uniquePhone("9000000003"));
  t.after(async () => { await cleanup(user.id); });

  // 2 wrong passwords.
  await login({ email: user.email, password: "wrong-1" }, mockRes());
  await login({ email: user.email, password: "wrong-2" }, mockRes());

  let updated = await prisma.user.findUnique({
    where: { id: user.id },
    select: { failedLoginAttempts: true },
  });
  assert.equal(updated?.failedLoginAttempts, 2);

  // Correct login → resets to 0.
  const result = await login({ email: user.email, password: PASSWORD }, mockRes());
  assert.equal((result as { status: number }).status, 200);

  updated = await prisma.user.findUnique({
    where: { id: user.id },
    select: { failedLoginAttempts: true, lockUntil: true },
  });
  assert.equal(updated?.failedLoginAttempts, 0);
  assert.equal(updated?.lockUntil, null);
});

test("login: non-existent email returns same 401 (no enumeration)", async (t) => {
  const result = await login({
    email: `nonexistent-${SUFFIX}@example.com`,
    password: "any-password",
  }, mockRes());
  assert.equal((result as { status: number }).status, 401);
  assert.equal((result as { error: string }).error, "Invalid email or password");
});
