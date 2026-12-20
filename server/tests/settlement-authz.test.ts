import { randomBytes } from "crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  editSettlement,
  deleteSettlement,
  createSettlement,
  type ServiceError,
} from "../src/features/settlements/service.js";

process.env.DATABASE_URL =
  process.env.DATABASE_URL_TEST ??
  "postgresql://expense:expense@localhost:5432/expense_test?schema=public";

const prisma = new PrismaClient();

const PASSWORD = "test-password-12345";

// Unique suffix per test invocation to avoid unique-constraint collisions
// when node:test runs tests in parallel.
const SUFFIX = Date.now().toString(36);

function uniqueEmail(base: string) {
  return base.replace("@", `${SUFFIX}@`);
}
// Cryptographically random 10-digit Indian mobile (starts with 6-9).
// Collision probability ~1/100M per pair — negligible for tests.
function uniquePhone(base: string) {
  const first = "6789"[Math.floor(Math.random() * 4)];
  const buf = randomBytes(4);
  const val = buf.readUInt32BE(0) % 1_000_000_000;
  const rest = String(val).padStart(9, "0");
  return first + rest;
}

async function createUser(email: string, phone: string, name: string) {
  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  return prisma.user.upsert({
    where: { email },
    update: { name, passwordHash },
    create: { email, phone, name, passwordHash },
  });
}

async function createAcceptedFriendship(userAId: string, userBId: string) {
  const [user1Id, user2Id] = userAId < userBId ? [userAId, userBId] : [userBId, userAId];
  return prisma.friendship.upsert({
    where: { user1Id_user2Id: { user1Id, user2Id } },
    update: { status: "ACCEPTED", requestedById: userAId },
    create: { user1Id, user2Id, status: "ACCEPTED", requestedById: userAId },
  });
}

// Clean up only the specific records created by this test.
async function cleanupIds(ids: { userIds: string[]; friendshipIds: string[]; expenseIds?: string[] }) {
  await prisma.settlement.deleteMany({
    where: { OR: ids.friendshipIds.map((fid) => ({ friendshipId: fid })) },
  });
  await prisma.expense.deleteMany({
    where: { id: { in: ids.expenseIds ?? [] } },
  });
  await prisma.friendship.deleteMany({
    where: { id: { in: ids.friendshipIds } },
  });
  await prisma.user.deleteMany({
    where: { id: { in: ids.userIds } },
  });
}

test("editSettlement: non-owner participant cannot edit another participant's settlement", async (t) => {
  const me = await createUser(uniqueEmail("alice@example.com"), uniquePhone("9000000001"), "Alice");
  const other = await createUser(uniqueEmail("bob@example.com"), uniquePhone("9000000002"), "Bob");
  const friendship = await createAcceptedFriendship(me.id, other.id);
  // Other paid ₹10000 EQUAL → me owes other ₹5000
  const expense = await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Dinner",
      amountPaise: 10_000,
      paidById: other.id,
      addedById: other.id,
      splitMode: "EQUAL",
    },
  });

  t.after(async () => {
    await cleanupIds({ userIds: [me.id, other.id], friendshipIds: [friendship.id], expenseIds: [expense.id] });
  });

  const settlement = await createSettlement(me.id, {
    payerId: me.id,
    payeeId: other.id,
    amountPaise: 5_000,
    method: "UPI",
  });
  assert.equal((settlement as { status: number }).status, 201);

  const result = await editSettlement(other.id, settlement.settlement.id, 6_000);
  assert.equal((result as ServiceError).status, 403);
  assert.equal((result as ServiceError).error, "Only the creator can edit this settlement");
});

test("deleteSettlement: non-owner participant cannot delete another participant's settlement", async (t) => {
  const me = await createUser(uniqueEmail("carol@example.com"), uniquePhone("9000000003"), "Carol");
  const other = await createUser(uniqueEmail("dave@example.com"), uniquePhone("9000000004"), "Dave");
  const friendship = await createAcceptedFriendship(me.id, other.id);
  const expense = await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Lunch",
      amountPaise: 6_000,
      paidById: other.id,
      addedById: other.id,
      splitMode: "EQUAL",
    },
  });

  t.after(async () => {
    await cleanupIds({ userIds: [me.id, other.id], friendshipIds: [friendship.id], expenseIds: [expense.id] });
  });

  const settlement = await createSettlement(me.id, {
    payerId: me.id,
    payeeId: other.id,
    amountPaise: 3_000,
    method: "CASH",
  });
  assert.equal((settlement as { status: number }).status, 201);

  const result = await deleteSettlement(other.id, settlement.settlement.id);
  assert.equal((result as ServiceError).status, 403);
  assert.equal((result as ServiceError).error, "Only the creator can delete this settlement");
});

test("editSettlement: owner (addedById) can edit their own settlement", async (t) => {
  const me = await createUser(uniqueEmail("eve@example.com"), uniquePhone("9000000005"), "Eve");
  const other = await createUser(uniqueEmail("frank@example.com"), uniquePhone("9000000006"), "Frank");
  const friendship = await createAcceptedFriendship(me.id, other.id);
  const expense = await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Dinner",
      amountPaise: 10_000,
      paidById: other.id,
      addedById: other.id,
      splitMode: "EQUAL",
    },
  });

  t.after(async () => {
    await cleanupIds({ userIds: [me.id, other.id], friendshipIds: [friendship.id], expenseIds: [expense.id] });
  });

  const settlement = await createSettlement(me.id, {
    payerId: me.id,
    payeeId: other.id,
    amountPaise: 5_000,
    method: "UPI",
  });
  assert.equal((settlement as { status: number }).status, 201);

  const result = await editSettlement(me.id, settlement.settlement.id, 7_000);
  assert.equal((result as { status: number }).status, 200);
  assert.equal(result.settlement.amountPaise, 7_000);
});

test("deleteSettlement: owner (addedById) can delete their own settlement", async (t) => {
  const me = await createUser(uniqueEmail("grace@example.com"), uniquePhone("9000000007"), "Grace");
  const other = await createUser(uniqueEmail("heidi@example.com"), uniquePhone("9000000008"), "Heidi");
  const friendship = await createAcceptedFriendship(me.id, other.id);
  const expense = await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Lunch",
      amountPaise: 6_000,
      paidById: other.id,
      addedById: other.id,
      splitMode: "EQUAL",
    },
  });

  t.after(async () => {
    await cleanupIds({ userIds: [me.id, other.id], friendshipIds: [friendship.id], expenseIds: [expense.id] });
  });

  const settlement = await createSettlement(me.id, {
    payerId: me.id,
    payeeId: other.id,
    amountPaise: 3_000,
    method: "OTHER",
  });
  assert.equal((settlement as { status: number }).status, 201);

  const result = await deleteSettlement(me.id, settlement.settlement.id);
  assert.equal((result as { status: number }).status, 200);
});

test("editSettlement: non-participant gets 403 (no existence leakage)", async (t) => {
  const me = await createUser(uniqueEmail("ivan@example.com"), uniquePhone("9000000009"), "Ivan");
  const other = await createUser(uniqueEmail("judy@example.com"), uniquePhone("9000000010"), "Judy");
  const stranger = await createUser(uniqueEmail("mallory@example.com"), uniquePhone("9000000011"), "Mallory");
  const friendship = await createAcceptedFriendship(me.id, other.id);
  const expense = await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Dinner",
      amountPaise: 2_000,
      paidById: other.id,
      addedById: other.id,
      splitMode: "EQUAL",
    },
  });

  t.after(async () => {
    await cleanupIds({
      userIds: [me.id, other.id, stranger.id],
      friendshipIds: [friendship.id],
      expenseIds: [expense.id],
    });
  });

  const settlement = await createSettlement(me.id, {
    payerId: me.id,
    payeeId: other.id,
    amountPaise: 1_000,
    method: "CASH",
  });
  assert.equal((settlement as { status: number }).status, 201);

  const result = await editSettlement(stranger.id, settlement.settlement.id, 2_000);
  assert.equal((result as ServiceError).status, 403);
  assert.equal((result as ServiceError).error, "Forbidden");
});

test("deleteSettlement: non-participant gets 403 (no existence leakage)", async (t) => {
  const me = await createUser(uniqueEmail("nancy@example.com"), uniquePhone("9000000012"), "Nancy");
  const other = await createUser(uniqueEmail("oscar@example.com"), uniquePhone("9000000013"), "Oscar");
  const stranger = await createUser(uniqueEmail("peggy@example.com"), uniquePhone("9000000014"), "Peggy");
  const friendship = await createAcceptedFriendship(me.id, other.id);
  const expense = await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Lunch",
      amountPaise: 2_000,
      paidById: other.id,
      addedById: other.id,
      splitMode: "EQUAL",
    },
  });

  t.after(async () => {
    await cleanupIds({
      userIds: [me.id, other.id, stranger.id],
      friendshipIds: [friendship.id],
      expenseIds: [expense.id],
    });
  });

  const settlement = await createSettlement(me.id, {
    payerId: me.id,
    payeeId: other.id,
    amountPaise: 1_000,
    method: "OTHER",
  });
  assert.equal((settlement as { status: number }).status, 201);

  const result = await deleteSettlement(stranger.id, settlement.settlement.id);
  assert.equal((result as ServiceError).status, 403);
  assert.equal((result as ServiceError).error, "Forbidden");
});
