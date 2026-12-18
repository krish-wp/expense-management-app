import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { signup } from "../src/features/auth/service.js";

process.env.DATABASE_URL =
  process.env.DATABASE_URL_TEST ??
  "postgresql://expense:expense@localhost:5432/expense_test?schema=public";

const prisma = new PrismaClient();

const PASSWORD = "test-password-12345";
const SUFFIX = Date.now().toString(36);

function uniqueEmail(base: string) {
  return base.replace("@", `${SUFFIX}@`);
}
// Globally unique 10-digit Indian mobile (starts with 6-9) across all test
// files and parallel invocations.
if (!globalThis._yunoTestPhoneSeq) globalThis._yunoTestPhoneSeq = 0;
function uniquePhone(base: string) {
  globalThis._yunoTestPhoneSeq += 1;
  const first = "6789"[Date.now() % 4];
  const rest = String(globalThis._yunoTestPhoneSeq).padStart(9, "0").slice(-9);
  return first + rest;
}

// Clean up only the specific user created by this test.
async function cleanupUser(userId: string) {
  await prisma.user.delete({ where: { id: userId } });
}

async function createUser(email: string, phone: string, name: string) {
  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  return prisma.user.upsert({
    where: { email },
    update: { name, passwordHash },
    create: { email, phone, name, passwordHash },
  });
}

test("signup: generic 409 when email already registered (no enumeration)", async (t) => {
  const existing = await createUser(uniqueEmail("alice@example.com"), uniquePhone("9000000001"), "Alice");
  t.after(async () => { await cleanupUser(existing.id); });

  const result = await signup({
    email: existing.email,
    password: PASSWORD,
    name: "Alice",
    phone: uniquePhone("9000000002"),
  });

  assert.equal((result as { status: number }).status, 409);
  assert.equal((result as { error: string }).error, "Account already exists");
});

test("signup: generic 409 when phone already registered (no enumeration)", async (t) => {
  const existing = await createUser(uniqueEmail("bob@example.com"), uniquePhone("9000000002"), "Bob");
  t.after(async () => { await cleanupUser(existing.id); });

  const result = await signup({
    email: uniqueEmail("bob2@example.com"),
    password: PASSWORD,
    name: "Bob",
    phone: existing.phone,
  });

  assert.equal((result as { status: number }).status, 409);
  assert.equal((result as { error: string }).error, "Account already exists");
});

test("signup: same generic error body for email vs phone collision", async (t) => {
  const existing = await createUser(uniqueEmail("carol@example.com"), uniquePhone("9000000003"), "Carol");
  t.after(async () => { await cleanupUser(existing.id); });

  const byEmail = await signup({
    email: existing.email,
    password: PASSWORD,
    name: "Carol",
    phone: uniquePhone("9000000004"),
  });
  const byPhone = await signup({
    email: uniqueEmail("carol2@example.com"),
    password: PASSWORD,
    name: "Carol",
    phone: existing.phone,
  });

  assert.deepEqual(byEmail, byPhone);
});

test("signup: valid signup succeeds", async (t) => {
  const result = await signup({
    email: uniqueEmail("dave@example.com"),
    password: PASSWORD,
    name: "Dave",
    phone: uniquePhone("9000000004"),
  });

  assert.equal((result as { status: number }).status, 201);
  assert.ok((result as { token: string }).token);
  assert.equal((result as { user: { email: string } }).user.email, uniqueEmail("dave@example.com"));

  t.after(async () => {
    await cleanupUser((result as { user: { id: string } }).user.id);
  });
});
