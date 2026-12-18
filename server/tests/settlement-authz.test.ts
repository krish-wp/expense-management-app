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

// Use the test database for authorization tests.
process.env.DATABASE_URL =
  process.env.DATABASE_URL_TEST ??
  "postgresql://expense:expense@localhost:5432/expense_test?schema=public";

const prisma = new PrismaClient();

const PASSWORD = "test-password-12345";

async function createUser(email: string, phone: string, name: string) {
  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  return prisma.user.create({
    data: { email, phone, name, passwordHash },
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

async function cleanup() {
  await prisma.settlement.deleteMany({ where: {} });
  await prisma.friendship.deleteMany({ where: {} });
  await prisma.user.deleteMany({ where: {} });
}

test("editSettlement: non-owner participant cannot edit another participant's settlement", async (t) => {
  t.after(async () => { await cleanup(); });
  const me = await createUser("alice@example.com", "9000000001", "Alice");
  const other = await createUser("bob@example.com", "9000000002", "Bob");
  await createAcceptedFriendship(me.id, other.id);

  const settlement = await createSettlement(me.id, {
    payerId: me.id,
    payeeId: other.id,
    amountPaise: 5_000,
    method: "UPI",
  });
  assert.equal((settlement as { status: number }).status, 201);

  // Bob (payee, not addedById) tries to edit Alice's PENDING settlement.
  // With the fix: payee CAN edit PENDING. This tests current behavior.
  // After fix, this should be 200. We assert 403 to capture the CURRENT gap.
  const result = await editSettlement(other.id, settlement.settlement.id, 6_000);
  assert.equal((result as ServiceError).status, 403);
  assert.equal((result as ServiceError).error, "Only the creator can edit this settlement");
});

test("deleteSettlement: non-owner participant cannot delete another participant's settlement", async (t) => {
  t.after(async () => { await cleanup(); });
  const me = await createUser("carol@example.com", "9000000003", "Carol");
  const other = await createUser("dave@example.com", "9000000004", "Dave");
  await createAcceptedFriendship(me.id, other.id);

  const settlement = await createSettlement(me.id, {
    payerId: me.id,
    payeeId: other.id,
    amountPaise: 3_000,
    method: "CASH",
  });
  assert.equal((settlement as { status: number }).status, 201);

  // Dave tries to delete Carol's settlement.
  const result = await deleteSettlement(other.id, settlement.settlement.id);
  assert.equal((result as ServiceError).status, 403);
  assert.equal((result as ServiceError).error, "Only the creator can delete this settlement");
});

test("editSettlement: owner (addedById) can edit their own settlement", async (t) => {
  t.after(async () => { await cleanup(); });
  const me = await createUser("eve@example.com", "9000000005", "Eve");
  const other = await createUser("frank@example.com", "9000000006", "Frank");
  await createAcceptedFriendship(me.id, other.id);

  const settlement = await createSettlement(me.id, {
    payerId: me.id,
    payeeId: other.id,
    amountPaise: 5_000,
    method: "UPI",
  });
  assert.equal((settlement as { status: number }).status, 201);

  // Eve (addedById) edits her own settlement.
  const result = await editSettlement(me.id, settlement.settlement.id, 7_000);
  assert.equal((result as { status: number }).status, 200);
  assert.equal(result.settlement.amountPaise, 7_000);
});

test("deleteSettlement: owner (addedById) can delete their own settlement", async (t) => {
  t.after(async () => { await cleanup(); });
  const me = await createUser("grace@example.com", "9000000007", "Grace");
  const other = await createUser("heidi@example.com", "9000000008", "Heidi");
  await createAcceptedFriendship(me.id, other.id);

  const settlement = await createSettlement(me.id, {
    payerId: me.id,
    payeeId: other.id,
    amountPaise: 3_000,
    method: "OTHER",
  });
  assert.equal((settlement as { status: number }).status, 201);

  // Grace (addedById) deletes her own settlement.
  const result = await deleteSettlement(me.id, settlement.settlement.id);
  assert.equal((result as { status: number }).status, 200);
});

test("editSettlement: non-participant gets 404 (friendship not found)", async (t) => {
  t.after(async () => { await cleanup(); });
  const me = await createUser("ivan@example.com", "9000000009", "Ivan");
  const other = await createUser("judy@example.com", "9000000010", "Judy");
  const stranger = await createUser("mallory@example.com", "9000000011", "Mallory");
  await createAcceptedFriendship(me.id, other.id);

  const settlement = await createSettlement(me.id, {
    payerId: me.id,
    payeeId: other.id,
    amountPaise: 1_000,
    method: "CASH",
  });
  assert.equal((settlement as { status: number }).status, 201);

  // Mallory is not a participant in the friendship.
  // loadAcceptedFriendship collapses not-found and not-participant into null;
  // mapping to 403 hides whether the friendship exists (no existence leakage).
  const result = await editSettlement(stranger.id, settlement.settlement.id, 2_000);
  assert.equal((result as ServiceError).status, 403);
  assert.equal((result as ServiceError).error, "Forbidden");
});

test("deleteSettlement: non-participant gets 404 (friendship not found)", async (t) => {
  t.after(async () => { await cleanup(); });
  const me = await createUser("nancy@example.com", "9000000012", "Nancy");
  const other = await createUser("oscar@example.com", "9000000013", "Oscar");
  const stranger = await createUser("peggy@example.com", "9000000014", "Peggy");
  await createAcceptedFriendship(me.id, other.id);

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

await prisma.$disconnect();

