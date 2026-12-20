import { randomBytes } from "crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  createSettlement,
  type ServiceError,
} from "../src/features/settlements/service.js";

process.env.DATABASE_URL =
  process.env.DATABASE_URL_TEST ??
  "postgresql://expense:expense@localhost:5432/expense_test?schema=public";

const prisma = new PrismaClient();

const PASSWORD = "test-password-12345";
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

async function cleanupIds(ids: { userIds: string[]; friendshipIds: string[]; expenseIds: string[] }) {
  await prisma.settlement.deleteMany({
    where: { OR: ids.friendshipIds.map((fid) => ({ friendshipId: fid })) },
  });
  await prisma.expense.deleteMany({
    where: { id: { in: ids.expenseIds } },
  });
  await prisma.friendship.deleteMany({
    where: { id: { in: ids.friendshipIds } },
  });
  await prisma.user.deleteMany({
    where: { id: { in: ids.userIds } },
  });
}

test("createSettlement: rejects amount exceeding outstanding balance", async (t) => {
  const me = await createUser(uniqueEmail("alice@example.com"), uniquePhone("9000000001"), "Alice");
  const other = await createUser(uniqueEmail("bob@example.com"), uniquePhone("9000000002"), "Bob");
  const friendship = await createAcceptedFriendship(me.id, other.id);

  // Alice paid ₹1000 (EQUAL) → Bob owes ₹500 to Alice.
  const expense = await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Dinner",
      amountPaise: 1000,
      paidById: me.id,
      addedById: me.id,
      splitMode: "EQUAL",
    },
  });

  t.after(async () => {
    await cleanupIds({
      userIds: [me.id, other.id],
      friendshipIds: [friendship.id],
      expenseIds: [expense.id],
    });
  });

  // Bob tries to settle ₹600 — more than the ₹500 he owes → rejected.
  const result = await createSettlement(other.id, {
    payerId: other.id,
    payeeId: me.id,
    amountPaise: 600,
    method: "UPI",
  });
  assert.equal((result as ServiceError).status, 400);
  assert.equal(
    (result as ServiceError).error,
    "Amount cannot exceed outstanding balance of ₹5.00",
  );

  // Bob settles ₹500 — exactly what he owes → accepted.
  const ok = await createSettlement(other.id, {
    payerId: other.id,
    payeeId: me.id,
    amountPaise: 500,
    method: "UPI",
  });
  assert.equal((ok as { status: number }).status, 201);

  // After settlement, balance is zero — another settlement should be rejected.
  const again = await createSettlement(other.id, {
    payerId: other.id,
    payeeId: me.id,
    amountPaise: 100,
    method: "CASH",
  });
  assert.equal((again as ServiceError).status, 400);
  assert.equal(
    (again as ServiceError).error,
    "No outstanding balance to settle",
  );
});

test("createSettlement: allows partial settlement up to outstanding balance", async (t) => {
  const me = await createUser(uniqueEmail("carol@example.com"), uniquePhone("9000000003"), "Carol");
  const other = await createUser(uniqueEmail("dave@example.com"), uniquePhone("9000000004"), "Dave");
  const friendship = await createAcceptedFriendship(me.id, other.id);

  // Carol paid ₹2000 (EQUAL) → Dave owes ₹1000 to Carol.
  const expense = await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Lunch",
      amountPaise: 2000,
      paidById: me.id,
      addedById: me.id,
      splitMode: "EQUAL",
    },
  });

  t.after(async () => {
    await cleanupIds({
      userIds: [me.id, other.id],
      friendshipIds: [friendship.id],
      expenseIds: [expense.id],
    });
  });

  // Dave pays ₹300 (partial) → accepted.
  const partial = await createSettlement(other.id, {
    payerId: other.id,
    payeeId: me.id,
    amountPaise: 300,
    method: "CASH",
  });
  assert.equal((partial as { status: number }).status, 201);

  // Dave pays another ₹700 (remaining) → accepted, balance zero.
  const remaining = await createSettlement(other.id, {
    payerId: other.id,
    payeeId: me.id,
    amountPaise: 700,
    method: "CASH",
  });
  assert.equal((remaining as { status: number }).status, 201);

  // No balance left → rejected.
  const over = await createSettlement(other.id, {
    payerId: other.id,
    payeeId: me.id,
    amountPaise: 1,
    method: "CASH",
  });
  assert.equal((over as ServiceError).status, 400);
});
