import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  getAdminStats,
  listAdminUsers,
  updateAdminUserRole,
  isServiceError,
  type ServiceError,
} from "../src/features/admin/service.js";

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

test("getAdminStats: returns counts with correct types", async (t) => {
  t.after(async () => { await cleanup([]); }); // no users created here
  const result = await getAdminStats();
  assert.equal((result as { status: number }).status, 200);
  const data = (result as { data: { totalUsers: number } }).data;
  assert.equal(typeof data.totalUsers, "number");
  assert.equal(typeof data.totalFriendships, "number");
  assert.equal(typeof data.totalExpenses, "number");
  assert.equal(typeof data.totalSettlements, "number");
  assert.equal(typeof data.totalInvitations, "number");
  assert.equal(typeof data.totalNotifications, "number");
  assert.ok(Array.isArray(data.friendshipsByStatus));
});

test("listUsers: returns users without passwordHash, with pagination", async (t) => {
  const u1 = await createUser("admin-list1@example.com", "9000000101", "User One", "USER");
  const u2 = await createUser("admin-list2@example.com", "9000000102", "User Two", "ADMIN");
  t.after(async () => { await cleanup([u1.id, u2.id]); });

  const result = await listAdminUsers(undefined, 10);
  assert.equal((result as { status: number }).status, 200);
  const data = (result as { data: { users: typeof import("../src/features/admin/service").AdminUser[] } }).data;
  assert.ok(data.users.length >= 2);
  // No passwordHash should be present
  for (const u of data.users) {
    assert.equal((u as { passwordHash?: string }).passwordHash, undefined);
  }
});

test("listUsers: search filters by name", async (t) => {
  const u1 = await createUser("admin-search1@example.com", "9000000103", "Searchable One", "USER");
  const u2 = await createUser("admin-search2@example.com", "9000000104", "Other User", "USER");
  t.after(async () => { await cleanup([u1.id, u2.id]); });

  const result = await listAdminUsers(undefined, 10, "Searchable");
  assert.equal((result as { status: number }).status, 200);
  const data = (result as { data: { users: typeof import("../src/features/admin/service").AdminUser[] } }).data;
  const found = data.users.find((u) => u.name === "Searchable One");
  assert.ok(found, "Should find user by name search");
  const notFound = data.users.find((u) => u.name === "Other User");
  assert.equal(notFound, undefined, "Should not find non-matching user");
});

test("updateUserRole: USER → ADMIN succeeds", async (t) => {
  const actor = await createUser("admin-actor@example.com", "9000000105", "Admin Actor", "ADMIN");
  const target = await createUser("admin-target@example.com", "9000000106", "Target User", "USER");
  t.after(async () => { await cleanup([actor.id, target.id]); });

  const result = await updateAdminUserRole(target.id, "ADMIN", actor.id);
  assert.equal((result as { status: number }).status, 200);
  const data = (result as { data: { role: string } }).data;
  assert.equal(data.role, "ADMIN");

  // Verify in DB
  const dbUser = await prisma.user.findUnique({ where: { id: target.id }, select: { role: true } });
  assert.equal(dbUser?.role, "ADMIN");
});

test("updateUserRole: last admin cannot be demoted", async (t) => {
  const actor = await createUser("admin-last@example.com", "9000000107", "Last Admin", "ADMIN");
  t.after(async () => { await cleanup([actor.id]); });

  const result = await updateAdminUserRole(actor.id, "USER", actor.id);
  assert.equal((result as ServiceError).status, 409);
  assert.equal((result as ServiceError).error, "Cannot demote the last admin");
});

test("updateUserRole: non-ADMIN can demote themselves (not last admin)", async (t) => {
  const admin1 = await createUser("admin-protect1@example.com", "9000000108", "Admin 1", "ADMIN");
  const admin2 = await createUser("admin-protect2@example.com", "9000000109", "Admin 2", "ADMIN");
  t.after(async () => { await cleanup([admin1.id, admin2.id]); });

  // admin1 demotes themselves — admin2 still exists, so OK
  const result = await updateAdminUserRole(admin1.id, "USER", admin1.id);
  assert.equal((result as { status: number }).status, 200);
  const data = (result as { data: { role: string } }).data;
  assert.equal(data.role, "USER");
});

test("updateUserRole: user not found returns 404", async (t) => {
  const actor = await createUser("admin-nf@example.com", "9000000110", "Admin NF", "ADMIN");
  t.after(async () => { await cleanup([actor.id]); });

  const result = await updateAdminUserRole("nonexistent-id", "USER", actor.id);
  assert.equal((result as ServiceError).status, 404);
  assert.equal((result as ServiceError).error, "User not found");
});
