import { prisma } from "../../shared/prisma.js";
import { loadAcceptedFriendship } from "../../shared/friendshipAccess.js";
import { computeNet } from "../balances/service.js";
import { createNotification } from "../notifications/service.js";
import { publishFriendshipUpdate } from "../events/service.js";
import { serializeSettlement, type SerializedSettlement } from "./serializer.js";

const settlementInclude = {
  fromUser: { select: { id: true, email: true, name: true } },
  toUser: { select: { id: true, email: true, name: true } },
  addedBy: { select: { id: true, email: true, name: true } },
} as const;

export type ServiceError = { status: 400 | 403 | 404; error: string };
export type SettlementResult = { status: 201; settlement: SerializedSettlement };
export type ListResult = { status: 200; settlements: SerializedSettlement[] };
export type EditResult = { status: 200; settlement: SerializedSettlement };
export type DeleteResult = { status: 200 };

export function isServiceError(
  r: { status: number } | ServiceError,
): r is ServiceError {
  return "error" in r;
}

export async function listSettlements(
  me: string,
  friendshipId: string,
): Promise<ListResult | ServiceError> {
  const friendship = await loadAcceptedFriendship(friendshipId, me);
  if (!friendship) return { status: 404, error: "Friendship not found" };

  const rows = await prisma.settlement.findMany({
    where: { friendshipId: friendship.id, clearedAt: null },
    include: settlementInclude,
    orderBy: { createdAt: "desc" },
  });

  return { status: 200, settlements: rows.map(serializeSettlement) };
}

export async function settleFull(
  me: string,
  friendshipId: string,
): Promise<{ status: 200; netPaise: number } | ServiceError> {
  const friendship = await loadAcceptedFriendship(friendshipId, me);
  if (!friendship) return { status: 404, error: "Friendship not found" };

  const other = friendship.user1Id === me ? friendship.user2Id : friendship.user1Id;

  const expenses = await prisma.expense.findMany({
    where: { friendshipId: friendship.id },
    select: { amountPaise: true, paidById: true, splitMode: true, otherSharePaise: true },
  });
  const settlements = await prisma.settlement.findMany({
    where: { friendshipId: friendship.id },
    select: { amountPaise: true, fromUserId: true, toUserId: true },
  });

  const netPaise = computeNet(
    me,
    other,
    expenses as unknown as { amountPaise: number; paidById: string; splitMode: "NONE" | "EQUAL" | "CUSTOM"; otherSharePaise: number | null }[],
    settlements as unknown as { amountPaise: number; fromUserId: string; toUserId: string }[],
  );

  if (netPaise === 0) {
    return { status: 200, netPaise: 0 };
  }

  // Close the active ledger and record the balance as a settlement from the
  // debtor to the creditor. Rows stay in the database so Activity keeps the
  // full history, but clearedAt hides them from the friend's active list.
  const amountPaise = Math.abs(netPaise);
  const fromUserId = netPaise > 0 ? other : me;
  const toUserId = netPaise > 0 ? me : other;
  const clearedAt = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.expense.updateMany({
      where: { friendshipId: friendship.id, clearedAt: null },
      data: { clearedAt },
    });
    await tx.settlement.updateMany({
      where: { friendshipId: friendship.id, clearedAt: null },
      data: { clearedAt },
    });
    await tx.settlement.create({
      data: {
        friendshipId: friendship.id,
        fromUserId,
        toUserId,
        amountPaise,
        addedById: me,
        clearedAt,
      },
    });
  });
  publishFriendshipUpdate(friendship.id);

  await createNotification({
    userId: other,
    actorId: me,
    type: "SETTLEMENT_RECORDED",
    friendshipId: friendship.id,
    data: { amountPaise },
  });

  return { status: 200, netPaise: 0 };
}

export async function createSettlement(
  me: string,
  input: { friendshipId: string; fromUserId: string; toUserId: string; amountPaise: number },
): Promise<SettlementResult | ServiceError> {
  const friendship = await loadAcceptedFriendship(input.friendshipId, me);
  if (!friendship) return { status: 404, error: "Friendship not found" };

  const participants = [friendship.user1Id, friendship.user2Id];
  const validPair =
    participants.includes(input.fromUserId) &&
    participants.includes(input.toUserId) &&
    input.fromUserId !== input.toUserId;
  if (!validPair) {
    return { status: 400, error: "fromUserId and toUserId must be the two participants" };
  }

  const settlement = await prisma.settlement.create({
    data: {
      friendshipId: friendship.id,
      fromUserId: input.fromUserId,
      toUserId: input.toUserId,
      amountPaise: input.amountPaise,
      addedById: me,
    },
    include: settlementInclude,
  });
  publishFriendshipUpdate(friendship.id);

  const other = participants.find((p) => p !== me);
  if (other) {
    await createNotification({
      userId: other,
      actorId: me,
      type: "SETTLEMENT_RECORDED",
      friendshipId: friendship.id,
      data: { amountPaise: input.amountPaise },
    });
  }

  return { status: 201, settlement: serializeSettlement(settlement) };
}

export async function editSettlement(
  me: string,
  settlementId: string,
  amountPaise: number,
): Promise<EditResult | ServiceError> {
  const settlement = await prisma.settlement.findUnique({
    where: { id: settlementId },
    select: { id: true, friendshipId: true, clearedAt: true },
  });
  if (!settlement || settlement.clearedAt) {
    return { status: 404, error: "Settlement not found" };
  }

  const friendship = await loadAcceptedFriendship(settlement.friendshipId, me);
  if (!friendship) return { status: 403, error: "Forbidden" };

  const updated = await prisma.settlement.update({
    where: { id: settlementId },
    data: { amountPaise },
    include: settlementInclude,
  });
  publishFriendshipUpdate(friendship.id);

  return { status: 200, settlement: serializeSettlement(updated) };
}

export async function deleteSettlement(
  me: string,
  settlementId: string,
): Promise<DeleteResult | ServiceError> {
  const settlement = await prisma.settlement.findUnique({
    where: { id: settlementId },
    select: { id: true, friendshipId: true, clearedAt: true },
  });
  if (!settlement || settlement.clearedAt) {
    return { status: 404, error: "Settlement not found" };
  }

  const friendship = await loadAcceptedFriendship(settlement.friendshipId, me);
  if (!friendship) return { status: 403, error: "Forbidden" };

  await prisma.settlement.delete({ where: { id: settlementId } });
  publishFriendshipUpdate(friendship.id);

  return { status: 200 };
}
