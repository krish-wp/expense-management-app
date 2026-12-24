import { randomBytes } from "crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  createSettlement,
  settleFull,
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

async function cleanupIds(ids: {
  userIds: string[];
  friendshipIds: string[];
  expenseIds: string[];
}) {
  await prisma.settlement.deleteMany({
    where: { OR: ids.friendshipIds.map((fid) => ({ friendshipId: fid })) },
  });
  await prisma.expense.deleteMany({ where: { id: { in: ids.expenseIds } } });
  await prisma.friendship.deleteMany({ where: { id: { in: ids.friendshipIds } } });
  await prisma.user.deleteMany({ where: { id: { in: ids.userIds } } });
}

/**
 * P0: settleFull double-settlement race.
 * Two concurrent settleFull calls must result in exactly one net settlement.
 */
test("settleFull: concurrent calls produce exactly one settlement", async (t) => {
  const me = await createUser(
    uniqueEmail("alice@example.com"),
    uniquePhone("9000000001"),
    "Alice"
  );
  const other = await createUser(
    uniqueEmail("bob@example.com"),
    uniquePhone("9000000002"),
    "Bob"
  );
  const friendship = await createAcceptedFriendship(me.id, other.id);

  // Alice paid ₹10000 EQUAL → Bob owes ₹5000 to Alice.
  const expense = await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Dinner",
      amountPaise: 10_000,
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

  // Fire two settleFull calls concurrently.
  const results = await Promise.all([
    settleFull(me.id, friendship.id),
    settleFull(other.id, friendship.id),
  ]);

  // settleFull is idempotent: whoever loses the lock race recomputes the
  // balance after the winner commits, sees net 0, and also reports 200/0.
  // The real double-settlement guard is the DB assertion below.
  const settledCount = results.filter(
    (r) => "status" in r && r.status === 200 && "netPaise" in r && r.netPaise === 0
  ).length;

  assert.equal(
    settledCount,
    2,
    `Both concurrent settleFull calls should report a settled ledger (200/0), got ${settledCount}`
  );

  // Verify only one net settlement exists in the DB.
  const netSettlements = await prisma.settlement.count({
    where: {
      friendshipId: friendship.id,
      status: "CONFIRMED",
      method: "OTHER",
      clearedAt: { not: null },
    },
  });
  assert.equal(netSettlements, 1, "Exactly one confirmed net settlement should exist");

  // Verify balance is zero for both users.
  const balMe = await prisma.$queryRawUnsafe<{ net: number }[]>(
    `SELECT 
      COALESCE(SUM(CASE WHEN e."paidById" = $1 THEN 
        CASE e."splitMode" 
          WHEN 'NONE' THEN e."amountPaise"
          WHEN 'EQUAL' THEN e."amountPaise" / 2
          WHEN 'CUSTOM' THEN COALESCE(e."otherSharePaise", 0)
        END
        ELSE -CASE e."splitMode"
          WHEN 'NONE' THEN e."amountPaise"
          WHEN 'EQUAL' THEN e."amountPaise" / 2
          WHEN 'CUSTOM' THEN e."amountPaise" - COALESCE(e."otherSharePaise", 0)
        END
      END), 0) +
      COALESCE(SUM(CASE WHEN s."payerId" = $1 AND s."status" = 'CONFIRMED' THEN s."amountPaise" ELSE 0 END), 0) -
      COALESCE(SUM(CASE WHEN s."payeeId" = $1 AND s."status" = 'CONFIRMED' THEN s."amountPaise" ELSE 0 END), 0) as net
    FROM "Expense" e
    FULL JOIN "Settlement" s ON e."friendshipId" = s."friendshipId"
    WHERE e."friendshipId" = $2 OR s."friendshipId" = $2`,
    me.id,
    friendship.id
  );
  assert.equal(
    Number(balMe[0]?.net),
    0,
    "Balance should be zero after settleFull"
  );
});

/**
 * P0: createSettlement balance-cap race.
 * Two concurrent settlements for the full outstanding amount must not both succeed.
 */
test("createSettlement: concurrent over-payment rejected", async (t) => {
  const me = await createUser(
    uniqueEmail("carol@example.com"),
    uniquePhone("9000000003"),
    "Carol"
  );
  const other = await createUser(
    uniqueEmail("dave@example.com"),
    uniquePhone("9000000004"),
    "Dave"
  );
  const friendship = await createAcceptedFriendship(me.id, other.id);

  // Carol paid ₹10000 EQUAL → Dave owes ₹5000 to Carol.
  const expense = await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Lunch",
      amountPaise: 10_000,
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

  // Both try to settle the full ₹5000 concurrently.
  const results = await Promise.all([
    createSettlement(other.id, {
      payerId: other.id,
      payeeId: me.id,
      amountPaise: 5_000,
      method: "UPI",
    }),
    createSettlement(other.id, {
      payerId: other.id,
      payeeId: me.id,
      amountPaise: 5_000,
      method: "CASH",
    }),
  ]);

  const successes = results.filter(
    (r) => "status" in r && r.status === 201
  ).length;
  const failures = results.filter(
    (r) => "status" in r && r.status === 400
  ).length;

  assert.equal(
    successes,
    1,
    `Expected exactly 1 successful settlement, got ${successes}`
  );
  assert.equal(
    failures,
    1,
    `Expected exactly 1 rejected settlement, got ${failures}`
  );

  // Verify total live settlements = ₹5000, not ₹10000. Payer-initiated
  // settlements are PENDING until the payee confirms, so count both.
  const live = await prisma.settlement.aggregate({
    where: {
      friendshipId: friendship.id,
      status: { in: ["PENDING", "CONFIRMED"] },
    },
    _sum: { amountPaise: true },
  });
  assert.equal(
    live._sum.amountPaise,
    5_000,
    "Total settlements must equal the outstanding balance"
  );
});

/**
 * P1: createSettlement with amount exactly equal to remaining balance succeeds.
 */
test("createSettlement: amount equal to outstanding balance succeeds", async (t) => {
  const me = await createUser(
    uniqueEmail("eve@example.com"),
    uniquePhone("9000000005"),
    "Eve"
  );
  const other = await createUser(
    uniqueEmail("frank@example.com"),
    uniquePhone("9000000006"),
    "Frank"
  );
  const friendship = await createAcceptedFriendship(me.id, other.id);

  const expense = await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Dinner",
      amountPaise: 10_000,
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

  // Bob owes exactly ₹5000. Settling ₹5000 should succeed.
  const result = await createSettlement(other.id, {
    payerId: other.id,
    payeeId: me.id,
    amountPaise: 5_000,
    method: "UPI",
  });
  assert.equal((result as { status: number }).status, 201);

  // Balance is now zero; another settlement should be rejected.
  const again = await createSettlement(other.id, {
    payerId: other.id,
    payeeId: me.id,
    amountPaise: 1,
    method: "CASH",
  });
  assert.equal((again as ServiceError).status, 400);
  assert.equal(
    (again as ServiceError).error,
    "No outstanding balance to settle"
  );
});

/**
 * P1: settleFull with zero net balance returns early without creating settlement.
 */
test("settleFull: zero net balance returns 200 with netPaise 0", async (t) => {
  const me = await createUser(
    uniqueEmail("grace@example.com"),
    uniquePhone("9000000007"),
    "Grace"
  );
  const other = await createUser(
    uniqueEmail("heidi@example.com"),
    uniquePhone("9000000008"),
    "Heidi"
  );
  const friendship = await createAcceptedFriendship(me.id, other.id);

  // Equal expenses paid by each → net zero.
  await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Alice paid",
      amountPaise: 4_000,
      paidById: me.id,
      addedById: me.id,
      splitMode: "EQUAL",
    },
  });
  await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Bob paid",
      amountPaise: 4_000,
      paidById: other.id,
      addedById: other.id,
      splitMode: "EQUAL",
    },
  });

  t.after(async () => {
    await prisma.expense.deleteMany({ where: { friendshipId: friendship.id } });
    await prisma.friendship.delete({ where: { id: friendship.id } });
    await prisma.user.deleteMany({
      where: { id: { in: [me.id, other.id] } },
    });
  });

  const result = await settleFull(me.id, friendship.id);
  assert.equal((result as { status: number }).status, 200);
  assert.equal((result as { netPaise: number }).netPaise, 0);

  // No net settlement should have been created.
  const netCount = await prisma.settlement.count({
    where: { friendshipId: friendship.id, method: "OTHER" },
  });
  assert.equal(netCount, 0, "No net settlement should be created when net is zero");
});

/**
 * P1: settleFull clears all active expenses and settlements.
 */
test("settleFull: clears active expenses and settlements", async (t) => {
  const me = await createUser(
    uniqueEmail("ivan@example.com"),
    uniquePhone("9000000009"),
    "Ivan"
  );
  const other = await createUser(
    uniqueEmail("judy@example.com"),
    uniquePhone("9000000010"),
    "Judy"
  );
  const friendship = await createAcceptedFriendship(me.id, other.id);

  // Alice paid ₹10000 EQUAL → Bob owes ₹5000.
  const expense = await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: "Dinner",
      amountPaise: 10_000,
      paidById: me.id,
      addedById: me.id,
      splitMode: "EQUAL",
    },
  });

  // Bob creates a pending settlement of ₹2000.
  const pending = await prisma.settlement.create({
    data: {
      friendshipId: friendship.id,
      payerId: other.id,
      payeeId: me.id,
      amountPaise: 2_000,
      method: "CASH",
      status: "PENDING",
      addedById: other.id,
    },
  });

  t.after(async () => {
    await cleanupIds({
      userIds: [me.id, other.id],
      friendshipIds: [friendship.id],
      expenseIds: [expense.id],
    });
  });

  const result = await settleFull(me.id, friendship.id);
  assert.equal((result as { status: number }).status, 200);

  // All active expenses should be cleared.
  const activeExpenses = await prisma.expense.count({
    where: { friendshipId: friendship.id, clearedAt: null },
  });
  assert.equal(activeExpenses, 0, "All expenses should be cleared");

  // The pending settlement should be rejected.
  const updatedPending = await prisma.settlement.findUnique({
    where: { id: pending.id },
  });
  assert.equal(updatedPending?.status, "REJECTED", "Pending settlement should be rejected");

  // No active confirmed settlements remain.
  const activeConfirmed = await prisma.settlement.count({
    where: { friendshipId: friendship.id, status: "CONFIRMED", clearedAt: null },
  });
  assert.equal(activeConfirmed, 0, "No active confirmed settlements should remain");
});
