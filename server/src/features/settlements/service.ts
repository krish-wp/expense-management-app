import { prisma } from "../../shared/prisma.js";
import { loadAcceptedFriendship } from "../../shared/friendshipAccess.js";
import { createNotification } from "../notifications/service.js";
import { serializeSettlement, type SerializedSettlement } from "./serializer.js";

const settlementInclude = {
  fromUser: { select: { id: true, email: true, name: true } },
  toUser: { select: { id: true, email: true, name: true } },
  addedBy: { select: { id: true, email: true, name: true } },
} as const;

export type ServiceError = { status: 400 | 404; error: string };
export type SettlementResult = { status: 201; settlement: SerializedSettlement };
export type ListResult = { status: 200; settlements: SerializedSettlement[] };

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
    where: { friendshipId: friendship.id },
    include: settlementInclude,
    orderBy: { createdAt: "desc" },
  });

  return { status: 200, settlements: rows.map(serializeSettlement) };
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
