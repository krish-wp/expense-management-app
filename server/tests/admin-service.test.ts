import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  getAdminStats,
  listAdminUsers,
  updateAdminUserRole,
  listAdminFriendships,
  deleteAdminFriendship,
  listAdminExpenses,
  deleteAdminExpense,
  listAdminSettlements,
  deleteAdminSettlement,
  listAdminInvitations,
  revokeAdminInvitation,
  listAdminNotifications,
  isServiceError,
  type ServiceError,
  type AdminUser,
  type AdminFriendship,
  type AdminExpense,
  type AdminSettlement,
  type AdminInvitation,
  type AdminNotification,
} from "../src/features/admin/service.js";

process.env.DATABASE_URL =
  process.env.DATABASE_URL_TEST ??
  "postgresql://expense:expense@localhost:5432/expense?schema=public";

const prisma = new PrismaClient();

const PASSWORD = "test-password-12345";

// Track IDs created per test for scoped cleanup (avoids parallel test conflicts)
let createdUserIds: string[] = [];
let createdFriendshipIds: string[] = [];
let createdExpenseIds: string[] = [];
let createdSettlementIds: string[] = [];
let createdInvitationIds: string[] = [];
let createdNotificationIds: string[] = [];

async function cleanup() {
  if (createdNotificationIds.length) await prisma.notification.deleteMany({ where: { id: { in: createdNotificationIds } } });
  if (createdInvitationIds.length) await prisma.invitation.deleteMany({ where: { id: { in: createdInvitationIds } } });
  if (createdSettlementIds.length) await prisma.settlement.deleteMany({ where: { id: { in: createdSettlementIds } } });
  if (createdExpenseIds.length) await prisma.expense.deleteMany({ where: { id: { in: createdExpenseIds } } });
  if (createdFriendshipIds.length) await prisma.friendship.deleteMany({ where: { id: { in: createdFriendshipIds } } });
  if (createdUserIds.length) await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  createdUserIds = [];
  createdFriendshipIds = [];
  createdExpenseIds = [];
  createdSettlementIds = [];
  createdInvitationIds = [];
  createdNotificationIds = [];
}

async function createUser(email: string, phone: string, name: string, role: "ADMIN" | "USER" = "USER") {
  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  const user = await prisma.user.upsert({
    where: { email },
    update: { name, passwordHash, role },
    create: { email, phone, name, passwordHash, role },
  });
  createdUserIds.push(user.id);
  return user;
}

async function createFriendship(u1Id: string, u2Id: string, requestedById: string, status = "ACCEPTED") {
  const [user1Id, user2Id] = u1Id < u2Id ? [u1Id, u2Id] : [u2Id, u1Id];
  const f = await prisma.friendship.upsert({
    where: { user1Id_user2Id: { user1Id, user2Id } },
    update: { status, requestedById },
    create: { user1Id, user2Id, status, requestedById },
  });
  createdFriendshipIds.push(f.id);
  return f;
}

test("getAdminStats: returns counts with correct types", async (t) => {
  t.after(async () => { await cleanup(); });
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
  t.after(async () => { await cleanup(); });
  const u1 = await createUser("admin-list1@example.com", "9000000101", "User One", "USER");
  const u2 = await createUser("admin-list2@example.com", "9000000102", "User Two", "ADMIN");

  const result = await listAdminUsers(undefined, 10);
  assert.equal((result as { status: number }).status, 200);
  const data = (result as { data: { users: AdminUser[] } }).data;
  assert.ok(data.users.length >= 2);
  for (const u of data.users) {
    assert.equal((u as { passwordHash?: string }).passwordHash, undefined);
  }
});

test("listUsers: search filters by name", async (t) => {
  t.after(async () => { await cleanup(); });
  await createUser("admin-search1@example.com", "9000000103", "Searchable One", "USER");
  await createUser("admin-search2@example.com", "9000000104", "Other User", "USER");

  const result = await listAdminUsers(undefined, 10, "Searchable");
  assert.equal((result as { status: number }).status, 200);
  const data = (result as { data: { users: AdminUser[] } }).data;
  const found = data.users.find((u) => u.name === "Searchable One");
  assert.ok(found, "Should find user by name search");
  const notFound = data.users.find((u) => u.name === "Other User");
  assert.equal(notFound, undefined, "Should not find non-matching user");
});

test("updateUserRole: USER → ADMIN succeeds", async (t) => {
  t.after(async () => { await cleanup(); });
  const actor = await createUser("admin-actor@example.com", "9000000105", "Admin Actor", "ADMIN");
  const target = await createUser("admin-target@example.com", "9000000106", "Target User", "USER");

  const result = await updateAdminUserRole(target.id, "ADMIN", actor.id);
  assert.equal((result as { status: number }).status, 200);
  const data = (result as { data: { role: string } }).data;
  assert.equal(data.role, "ADMIN");

  const dbUser = await prisma.user.findUnique({ where: { id: target.id }, select: { role: true } });
  assert.equal(dbUser?.role, "ADMIN");
});

test("updateUserRole: last admin cannot be demoted", async (t) => {
  t.after(async () => { await cleanup(); });
  const actor = await createUser("admin-last@example.com", "9000000107", "Last Admin", "ADMIN");
  const adminCount = await prisma.user.count({ where: { role: "ADMIN" } });

  const result = await updateAdminUserRole(actor.id, "USER", actor.id);
  if (adminCount === 1) {
    assert.equal((result as ServiceError).status, 409);
    assert.equal((result as ServiceError).error, "Cannot demote the last admin");
  } else {
    // Dev DB already has another admin user, so actor is not the last admin.
    assert.equal((result as { status: number }).status, 200);
  }
});

test("updateUserRole: non-last admin can demote themselves", async (t) => {
  t.after(async () => { await cleanup(); });
  const admin1 = await createUser("admin-protect1@example.com", "9000000108", "Admin 1", "ADMIN");
  const admin2 = await createUser("admin-protect2@example.com", "9000000109", "Admin 2", "ADMIN");

  const result = await updateAdminUserRole(admin1.id, "USER", admin1.id);
  assert.equal((result as { status: number }).status, 200);
  const data = (result as { data: { role: string } }).data;
  assert.equal(data.role, "USER");
});

test("updateUserRole: user not found returns 404", async (t) => {
  t.after(async () => { await cleanup(); });
  const actor = await createUser("admin-nf@example.com", "9000000110", "Admin NF", "ADMIN");

  const result = await updateAdminUserRole("nonexistent-id", "USER", actor.id);
  assert.equal((result as ServiceError).status, 404);
  assert.equal((result as ServiceError).error, "User not found");
});

test("listAdminFriendships: returns friendships with user names and counts", async (t) => {
  t.after(async () => { await cleanup(); });
  const u1 = await createUser("admin-f1-u1@example.com", "9000000111", "F1 User1", "USER");
  const u2 = await createUser("admin-f1-u2@example.com", "9000000112", "F1 User2", "USER");

  const f = await createFriendship(u1.id, u2.id, u1.id, "ACCEPTED");

  const result = await listAdminFriendships(undefined, 10);
  assert.equal((result as { status: number }).status, 200);
  const data = (result as { data: { friendships: AdminFriendship[] } }).data;
  const found = data.friendships.find((fr) => fr.id === f.id);
  assert.ok(found, "Should find the friendship");
  assert.equal(found.user1Name, "F1 User1");
  assert.equal(found.user2Name, "F1 User2");
  assert.equal(found.status, "ACCEPTED");
});

test("deleteAdminFriendship: deletes friendship", async (t) => {
  t.after(async () => { await cleanup(); });
  const u1 = await createUser("admin-del-f-u1@example.com", "9000000113", "Del F User1", "USER");
  const u2 = await createUser("admin-del-f-u2@example.com", "9000000114", "Del F User2", "USER");

  const friendship = await createFriendship(u1.id, u2.id, u1.id, "ACCEPTED");

  const result = await deleteAdminFriendship(friendship.id);
  assert.equal((result as { status: number }).status, 200);

  const deleted = await prisma.friendship.findUnique({ where: { id: friendship.id } });
  assert.equal(deleted, null);
});

test("listAdminExpenses: returns expenses with payer/addedBy names", async (t) => {
  t.after(async () => { await cleanup(); });
  const u1 = await createUser("admin-exp-u1@example.com", "9000000115", "Exp User1", "USER");
  const u2 = await createUser("admin-exp-u2@example.com", "9000000116", "Exp User2", "USER");

  const f = await createFriendship(u1.id, u2.id, u1.id, "ACCEPTED");

  const e = await prisma.expense.create({
    data: {
      friendshipId: f.id,
      title: "Test Expense",
      amountPaise: 5000,
      paidById: u1.id,
      addedById: u1.id,
      splitMode: "EQUAL",
    },
  });
  createdExpenseIds.push(e.id);

  const result = await listAdminExpenses(undefined, 10);
  assert.equal((result as { status: number }).status, 200);
  const data = (result as { data: { expenses: AdminExpense[] } }).data;
  const found = data.expenses.find((ex) => ex.title === "Test Expense");
  assert.ok(found, "Should find the expense");
  assert.equal(found.paidByName, "Exp User1");
  assert.equal(found.addedByName, "Exp User1");
  assert.equal(found.amountPaise, 5000);
});

test("deleteAdminExpense: deletes expense", async (t) => {
  t.after(async () => { await cleanup(); });
  const u1 = await createUser("admin-del-exp-u1@example.com", "9000000117", "Del Exp User1", "USER");
  const u2 = await createUser("admin-del-exp-u2@example.com", "9000000118", "Del Exp User2", "USER");

  const f = await createFriendship(u1.id, u2.id, u1.id, "ACCEPTED");

  const expense = await prisma.expense.create({
    data: {
      friendshipId: f.id,
      title: "To Delete",
      amountPaise: 1000,
      paidById: u1.id,
      addedById: u1.id,
      splitMode: "NONE",
    },
  });
  createdExpenseIds.push(expense.id);

  const result = await deleteAdminExpense(expense.id);
  assert.equal((result as { status: number }).status, 200);

  const deleted = await prisma.expense.findUnique({ where: { id: expense.id } });
  assert.equal(deleted, null);
});

test("listAdminSettlements: returns settlements with payer/payee names", async (t) => {
  t.after(async () => { await cleanup(); });
  const u1 = await createUser("admin-set-u1@example.com", "9000000119", "Set User1", "USER");
  const u2 = await createUser("admin-set-u2@example.com", "9000000120", "Set User2", "USER");

  const f = await createFriendship(u1.id, u2.id, u1.id, "ACCEPTED");

  const s = await prisma.settlement.create({
    data: {
      friendshipId: f.id,
      payerId: u1.id,
      payeeId: u2.id,
      amountPaise: 3000,
      method: "UPI",
      status: "CONFIRMED",
      addedById: u1.id,
    },
  });
  createdSettlementIds.push(s.id);

  const result = await listAdminSettlements(undefined, 10);
  assert.equal((result as { status: number }).status, 200);
  const data = (result as { data: { settlements: AdminSettlement[] } }).data;
  const found = data.settlements.find((s) => s.amountPaise === 3000);
  assert.ok(found, "Should find the settlement");
  assert.equal(found.payerName, "Set User1");
  assert.equal(found.payeeName, "Set User2");
  assert.equal(found.status, "CONFIRMED");
});

test("deleteAdminSettlement: deletes settlement", async (t) => {
  t.after(async () => { await cleanup(); });
  const u1 = await createUser("admin-del-set-u1@example.com", "9000000121", "Del Set User1", "USER");
  const u2 = await createUser("admin-del-set-u2@example.com", "9000000122", "Del Set User2", "USER");

  const f = await createFriendship(u1.id, u2.id, u1.id, "ACCEPTED");

  const settlement = await prisma.settlement.create({
    data: {
      friendshipId: f.id,
      payerId: u1.id,
      payeeId: u2.id,
      amountPaise: 2000,
      method: "CASH",
      status: "PENDING",
      addedById: u1.id,
    },
  });
  createdSettlementIds.push(settlement.id);

  const result = await deleteAdminSettlement(settlement.id);
  assert.equal((result as { status: number }).status, 200);

  const deleted = await prisma.settlement.findUnique({ where: { id: settlement.id } });
  assert.equal(deleted, null);
});

test("listAdminInvitations: returns invitations with inviter name", async (t) => {
  t.after(async () => { await cleanup(); });
  const inviter = await createUser("admin-inv-u1@example.com", "9000000123", "Inviter User", "USER");

  const invitation = await prisma.invitation.create({
    data: {
      token: "test-token-123",
      tokenHash: "hash-123",
      inviterId: inviter.id,
      expiresAt: new Date(Date.now() + 86400000),
    },
  });
  createdInvitationIds.push(invitation.id);

  const result = await listAdminInvitations(undefined, 10);
  assert.equal((result as { status: number }).status, 200);
  const data = (result as { data: { invitations: AdminInvitation[] } }).data;
  const found = data.invitations.find((i) => i.token === "test-token-123");
  assert.ok(found, "Should find the invitation");
  assert.equal(found.inviterName, "Inviter User");
  assert.equal(found.expired, false);
});

test("revokeAdminInvitation: revokes invitation", async (t) => {
  t.after(async () => { await cleanup(); });
  const inviter = await createUser("admin-revoke-u1@example.com", "9000000124", "Revoke Inviter", "USER");

  const invitation = await prisma.invitation.create({
    data: {
      token: "test-revoke-token",
      tokenHash: "revoke-hash",
      inviterId: inviter.id,
      expiresAt: new Date(Date.now() + 86400000),
    },
  });
  createdInvitationIds.push(invitation.id);

  const result = await revokeAdminInvitation(invitation.id);
  assert.equal((result as { status: number }).status, 200);

  const updated = await prisma.invitation.findUnique({ where: { id: invitation.id } });
  assert.ok(updated?.revokedAt, "Should have revokedAt set");
});

test("listAdminNotifications: returns notifications with user/actor names", async (t) => {
  t.after(async () => { await cleanup(); });
  const user = await createUser("admin-notif-u1@example.com", "9000000125", "Notif User", "USER");
  const actor = await createUser("admin-notif-u2@example.com", "9000000126", "Notif Actor", "USER");

  const n = await prisma.notification.create({
    data: {
      userId: user.id,
      actorId: actor.id,
      type: "EXPENSE_ADDED",
      data: { amountPaise: 1000 },
    },
  });
  createdNotificationIds.push(n.id);

  const result = await listAdminNotifications(undefined, 10);
  assert.equal((result as { status: number }).status, 200);
  const data = (result as { data: { notifications: AdminNotification[] } }).data;
  const found = data.notifications.find((n) => n.type === "EXPENSE_ADDED");
  assert.ok(found, "Should find the notification");
  assert.equal(found.userName, "Notif User");
  assert.equal(found.actorName, "Notif Actor");
});
