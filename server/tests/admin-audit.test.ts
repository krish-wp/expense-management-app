import { randomBytes } from "node:crypto";
import test from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  deleteExpenseHandler,
  deleteFriendshipHandler,
  deleteSettlementHandler,
  revokeInvitationHandler,
  updateUserRoleHandler,
} from "../src/features/admin/controller.js";
import { logAdminAction } from "../src/features/admin/audit.js";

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

function uniqueSuffix(): string {
  return randomBytes(6).toString("hex");
}

// Track IDs created per test for scoped cleanup (avoids parallel test conflicts)
let createdUserIds: string[] = [];
let createdFriendshipIds: string[] = [];
let createdExpenseIds: string[] = [];
let createdSettlementIds: string[] = [];
let createdInvitationIds: string[] = [];

async function cleanup() {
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
}

async function createUser(name: string, role: "ADMIN" | "USER" = "USER") {
  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  const user = await prisma.user.create({
    data: {
      email: `admin-audit-${uniqueSuffix()}@example.com`,
      phone: uniquePhone(),
      name,
      passwordHash,
      role,
    },
  });
  createdUserIds.push(user.id);
  return user;
}

async function createFriendship(u1Id: string, u2Id: string) {
  const [user1Id, user2Id] = u1Id < u2Id ? [u1Id, u2Id] : [u2Id, u1Id];
  const f = await prisma.friendship.create({
    data: { user1Id, user2Id, status: "ACCEPTED", requestedById: u1Id },
  });
  createdFriendshipIds.push(f.id);
  return f;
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

function mockReq(opts: {
  params?: Record<string, string>;
  body?: unknown;
  userId?: string;
} = {}) {
  return {
    query: {},
    params: opts.params ?? {},
    body: opts.body ?? {},
    headers: {},
    userId: opts.userId,
  } as unknown as Request;
}

type AuditEntry = {
  type?: string;
  actorId?: string;
  action?: string;
  targetId?: string;
  detail?: Record<string, unknown>;
  at?: string;
};

/** Replace console.info for the duration of a test; returns captured calls. */
function spyConsoleInfo(t: TestContext): string[] {
  const calls: string[] = [];
  const original = console.info;
  console.info = (...args: unknown[]) => {
    calls.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
  };
  t.after(() => {
    console.info = original;
  });
  return calls;
}

/** Keep only structured admin_action JSON lines from the captured calls. */
function auditEntries(calls: string[]): AuditEntry[] {
  const entries: AuditEntry[] = [];
  for (const line of calls) {
    try {
      const parsed = JSON.parse(line) as AuditEntry;
      if (parsed && parsed.type === "admin_action") entries.push(parsed);
    } catch {
      // non-JSON console output — not an audit entry
    }
  }
  return entries;
}

test("logAdminAction emits a structured admin_action JSON line", (t) => {
  const calls = spyConsoleInfo(t);

  logAdminAction("actor-123", "user.role_change", "target-456", { from: "USER", to: "ADMIN" });

  assert.equal(calls.length, 1, "logAdminAction should write exactly one line");
  const entry = JSON.parse(calls[0]) as AuditEntry;
  assert.equal(entry.type, "admin_action");
  assert.equal(entry.actorId, "actor-123");
  assert.equal(entry.action, "user.role_change");
  assert.equal(entry.targetId, "target-456");
  assert.deepEqual(entry.detail, { from: "USER", to: "ADMIN" });
  assert.ok(
    typeof entry.at === "string" && !Number.isNaN(Date.parse(entry.at)),
    "at should be an ISO timestamp",
  );
});

test("updateUserRoleHandler logs user.role_change with actor, target and from/to detail", async (t) => {
  t.after(async () => { await cleanup(); });
  const actor = await createUser("Audit Actor", "ADMIN");
  const target = await createUser("Audit Target", "USER");
  const calls = spyConsoleInfo(t);

  const res = mockRes();
  await updateUserRoleHandler(
    mockReq({ params: { id: target.id }, body: { role: "ADMIN" }, userId: actor.id }),
    res,
  );

  assert.equal(res.statusCode, 200);
  const entries = auditEntries(calls);
  assert.equal(entries.length, 1, `expected exactly one audit entry, got ${entries.length}`);
  const entry = entries[0];
  assert.equal(entry.type, "admin_action");
  assert.equal(entry.actorId, actor.id);
  assert.equal(entry.action, "user.role_change");
  assert.equal(entry.targetId, target.id);
  assert.deepEqual(entry.detail, { from: "USER", to: "ADMIN" });
  assert.ok(
    typeof entry.at === "string" && !Number.isNaN(Date.parse(entry.at)),
    "at should be an ISO timestamp",
  );
});

test("updateUserRoleHandler does not log an audit entry when the target user is missing", async (t) => {
  t.after(async () => { await cleanup(); });
  const actor = await createUser("Audit Actor Missing", "ADMIN");
  const calls = spyConsoleInfo(t);

  const res = mockRes();
  await updateUserRoleHandler(
    mockReq({ params: { id: "missing-user-id" }, body: { role: "USER" }, userId: actor.id }),
    res,
  );

  assert.equal(res.statusCode, 404);
  assert.equal(auditEntries(calls).length, 0, "failed mutations must not be audited");
});

test("deleteFriendshipHandler logs friendship.delete with actor and target", async (t) => {
  t.after(async () => { await cleanup(); });
  const u1 = await createUser("Audit F User1");
  const u2 = await createUser("Audit F User2");
  const friendship = await createFriendship(u1.id, u2.id);
  const calls = spyConsoleInfo(t);

  const res = mockRes();
  await deleteFriendshipHandler(mockReq({ params: { id: friendship.id }, userId: u1.id }), res);

  assert.equal(res.statusCode, 200);
  const entries = auditEntries(calls);
  assert.equal(entries.length, 1, `expected exactly one audit entry, got ${entries.length}`);
  assert.equal(entries[0].type, "admin_action");
  assert.equal(entries[0].actorId, u1.id);
  assert.equal(entries[0].action, "friendship.delete");
  assert.equal(entries[0].targetId, friendship.id);
});

test("deleteFriendshipHandler does not log an audit entry when the friendship is missing", async (t) => {
  t.after(async () => { await cleanup(); });
  const u1 = await createUser("Audit F Missing");
  const calls = spyConsoleInfo(t);

  const res = mockRes();
  await deleteFriendshipHandler(mockReq({ params: { id: "missing-friendship-id" }, userId: u1.id }), res);

  assert.equal(res.statusCode, 404);
  assert.equal(auditEntries(calls).length, 0, "failed mutations must not be audited");
});

test("deleteExpenseHandler logs expense.delete with actor and target", async (t) => {
  t.after(async () => { await cleanup(); });
  const u1 = await createUser("Audit E User1");
  const u2 = await createUser("Audit E User2");
  const friendship = await createFriendship(u1.id, u2.id);
  const expense = await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Audit Expense",
      amountPaise: 1500,
      paidById: u1.id,
      addedById: u1.id,
      splitMode: "EQUAL",
    },
  });
  createdExpenseIds.push(expense.id);
  const calls = spyConsoleInfo(t);

  const res = mockRes();
  await deleteExpenseHandler(mockReq({ params: { id: expense.id }, userId: u1.id }), res);

  assert.equal(res.statusCode, 200);
  const entries = auditEntries(calls);
  assert.equal(entries.length, 1, `expected exactly one audit entry, got ${entries.length}`);
  assert.equal(entries[0].type, "admin_action");
  assert.equal(entries[0].actorId, u1.id);
  assert.equal(entries[0].action, "expense.delete");
  assert.equal(entries[0].targetId, expense.id);
});

test("deleteSettlementHandler logs settlement.delete with actor and target", async (t) => {
  t.after(async () => { await cleanup(); });
  const u1 = await createUser("Audit S User1");
  const u2 = await createUser("Audit S User2");
  const friendship = await createFriendship(u1.id, u2.id);
  const settlement = await prisma.settlement.create({
    data: {
      friendshipId: friendship.id,
      payerId: u1.id,
      payeeId: u2.id,
      amountPaise: 2500,
      method: "UPI",
      status: "PENDING",
      addedById: u1.id,
    },
  });
  createdSettlementIds.push(settlement.id);
  const calls = spyConsoleInfo(t);

  const res = mockRes();
  await deleteSettlementHandler(mockReq({ params: { id: settlement.id }, userId: u1.id }), res);

  assert.equal(res.statusCode, 200);
  const entries = auditEntries(calls);
  assert.equal(entries.length, 1, `expected exactly one audit entry, got ${entries.length}`);
  assert.equal(entries[0].type, "admin_action");
  assert.equal(entries[0].actorId, u1.id);
  assert.equal(entries[0].action, "settlement.delete");
  assert.equal(entries[0].targetId, settlement.id);
});

test("revokeInvitationHandler logs invitation.revoke with actor and target", async (t) => {
  t.after(async () => { await cleanup(); });
  const inviter = await createUser("Audit Inviter");
  const token = `audit-token-${uniqueSuffix()}`;
  const invitation = await prisma.invitation.create({
    data: {
      token,
      tokenHash: `audit-hash-${uniqueSuffix()}`,
      inviterId: inviter.id,
      expiresAt: new Date(Date.now() + 86_400_000),
    },
  });
  createdInvitationIds.push(invitation.id);
  const calls = spyConsoleInfo(t);

  const res = mockRes();
  await revokeInvitationHandler(mockReq({ params: { id: invitation.id }, userId: inviter.id }), res);

  assert.equal(res.statusCode, 200);
  const entries = auditEntries(calls);
  assert.equal(entries.length, 1, `expected exactly one audit entry, got ${entries.length}`);
  assert.equal(entries[0].type, "admin_action");
  assert.equal(entries[0].actorId, inviter.id);
  assert.equal(entries[0].action, "invitation.revoke");
  assert.equal(entries[0].targetId, invitation.id);
});
