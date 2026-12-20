import { randomBytes } from "crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  createExpense,
  updateExpense,
  deleteExpense,
  type ServiceError,
} from "../src/features/expenses/service.js";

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

test("createExpense: EQUAL split gives remainder to payer", async (t) => {
  const me = await createUser(uniqueEmail("alice@example.com"), uniquePhone("9000000001"), "Alice");
  const other = await createUser(uniqueEmail("bob@example.com"), uniquePhone("9000000002"), "Bob");
  const friendship = await createAcceptedFriendship(me.id, other.id);

  t.after(async () => {
    await cleanupIds({
      userIds: [me.id, other.id],
      friendshipIds: [friendship.id],
      expenseIds: [],
    });
  });

  // ₹1001 EQUAL → friend owes ₹500, payer absorbs ₹1 extra.
  const result = await createExpense(me.id, {
    friendshipId: friendship.id,
    title: "Dinner",
    amountPaise: 1001,
    paidById: me.id,
    splitMode: "EQUAL",
  });
  assert.equal((result as { status: number }).status, 201);
  assert.equal(result.expense.otherSharePaise, null);
  assert.equal(result.expense.splitMode, "EQUAL");
  assert.equal(result.expense.amountPaise, 1001);
});

test("createExpense: CUSTOM split stores non-payer share", async (t) => {
  const me = await createUser(uniqueEmail("carol@example.com"), uniquePhone("9000000003"), "Carol");
  const other = await createUser(uniqueEmail("dave@example.com"), uniquePhone("9000000004"), "Dave");
  const friendship = await createAcceptedFriendship(me.id, other.id);

  t.after(async () => {
    await cleanupIds({
      userIds: [me.id, other.id],
      friendshipIds: [friendship.id],
      expenseIds: [],
    });
  });

  // ₹1000 CUSTOM, friend's share ₹300 → payer absorbs ₹700.
  const result = await createExpense(me.id, {
    friendshipId: friendship.id,
    title: "Cab",
    amountPaise: 1000,
    paidById: me.id,
    splitMode: "CUSTOM",
    otherSharePaise: 300,
  });
  assert.equal((result as { status: number }).status, 201);
  assert.equal(result.expense.otherSharePaise, 300);
  assert.equal(result.expense.splitMode, "CUSTOM");
});

test("createExpense: CUSTOM without share → 400", async (t) => {
  const me = await createUser(uniqueEmail("eve@example.com"), uniquePhone("9000000005"), "Eve");
  const other = await createUser(uniqueEmail("frank@example.com"), uniquePhone("9000000006"), "Frank");
  const friendship = await createAcceptedFriendship(me.id, other.id);

  t.after(async () => {
    await cleanupIds({
      userIds: [me.id, other.id],
      friendshipIds: [friendship.id],
      expenseIds: [],
    });
  });

  const result = await createExpense(me.id, {
    friendshipId: friendship.id,
    title: "No share",
    amountPaise: 1000,
    paidById: me.id,
    splitMode: "CUSTOM",
  });
  assert.equal((result as ServiceError).status, 400);
});

test("createExpense: CUSTOM share above total → 400", async (t) => {
  const me = await createUser(uniqueEmail("grace@example.com"), uniquePhone("9000000007"), "Grace");
  const other = await createUser(uniqueEmail("heidi@example.com"), uniquePhone("9000000008"), "Heidi");
  const friendship = await createAcceptedFriendship(me.id, other.id);

  t.after(async () => {
    await cleanupIds({
      userIds: [me.id, other.id],
      friendshipIds: [friendship.id],
      expenseIds: [],
    });
  });

  const result = await createExpense(me.id, {
    friendshipId: friendship.id,
    title: "Share too large",
    amountPaise: 1000,
    paidById: me.id,
    splitMode: "CUSTOM",
    otherSharePaise: 2000,
  });
  assert.equal((result as ServiceError).status, 400);
});

test("updateExpense: switching from CUSTOM to EQUAL clears otherSharePaise", async (t) => {
  const me = await createUser(uniqueEmail("ivan@example.com"), uniquePhone("9000000009"), "Ivan");
  const other = await createUser(uniqueEmail("judy@example.com"), uniquePhone("9000000010"), "Judy");
  const friendship = await createAcceptedFriendship(me.id, other.id);

  const expense = await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Custom expense",
      amountPaise: 1000,
      paidById: me.id,
      addedById: me.id,
      splitMode: "CUSTOM",
      otherSharePaise: 300,
    },
  });

  t.after(async () => {
    await cleanupIds({
      userIds: [me.id, other.id],
      friendshipIds: [friendship.id],
      expenseIds: [expense.id],
    });
  });

  const updated = await updateExpense(me.id, expense.id, {
    splitMode: "EQUAL",
  });
  assert.equal((updated as { status: number }).status, 200);
  assert.equal(updated.expense.splitMode, "EQUAL");
  assert.equal(updated.expense.otherSharePaise, null);
});

test("updateExpense: non-creator gets 403", async (t) => {
  const me = await createUser(uniqueEmail("mallory@example.com"), uniquePhone("9000000011"), "Mallory");
  const other = await createUser(uniqueEmail("nancy@example.com"), uniquePhone("9000000012"), "Nancy");
  const friendship = await createAcceptedFriendship(me.id, other.id);

  const expense = await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Mallory's expense",
      amountPaise: 500,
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

  // Nancy (not the creator) tries to edit Mallory's expense → 403.
  const result = await updateExpense(other.id, expense.id, {
    title: "Hacked",
  });
  assert.equal((result as ServiceError).status, 403);
});

test("deleteExpense: non-creator gets 403", async (t) => {
  const me = await createUser(uniqueEmail("oscar@example.com"), uniquePhone("9000000013"), "Oscar");
  const other = await createUser(uniqueEmail("peggy@example.com"), uniquePhone("9000000014"), "Peggy");
  const friendship = await createAcceptedFriendship(me.id, other.id);

  const expense = await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Oscar's expense",
      amountPaise: 500,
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

  const result = await deleteExpense(other.id, expense.id);
  assert.equal((result as ServiceError).status, 403);
});
