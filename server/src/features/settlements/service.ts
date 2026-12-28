import { prisma } from "../../shared/prisma.js";
import { loadAcceptedFriendship } from "../../shared/friendshipAccess.js";
import { computeNet, computePendingTotals } from "../balances/service.js";
import { createNotification } from "../notifications/service.js";
import { publishFriendshipUpdate } from "../events/service.js";
import { orderedPair } from "../friendships/pair.js";
import { serializeSettlement, type SerializedSettlement, type SettlementRecord } from "./serializer.js";

const settlementInclude = {
  payer: { select: { id: true, email: true, name: true } },
  payee: { select: { id: true, email: true, name: true } },
  addedBy: { select: { id: true, email: true, name: true } },
} as const;

export type ServiceError = { status: 400 | 403 | 404 | 409; error: string };
export type SettlementResult = { status: 201; settlement: SerializedSettlement };
export type ListResult = {
  status: 200;
  settlements: SerializedSettlement[];
  nextCursor: string | null;
};
export type EditResult = { status: 200; settlement: SerializedSettlement };
export type DeleteResult = { status: 200 };
export type TransitionResult = { status: 200; settlement: SerializedSettlement };

export type CreateSettlementInput = {
  payerId: string;
  payeeId: string;
  amountPaise: number;
  method: "UPI" | "CASH" | "OTHER";
  upiRefId?: string | null;
  note?: string | null;
};

export function isServiceError(
  r: { status: number } | ServiceError,
): r is ServiceError {
  return "error" in r;
}

async function loadAcceptedFriendshipBetween(
  userA: string,
  userB: string,
) {
  const [user1Id, user2Id] = orderedPair(userA, userB);
  const friendship = await prisma.friendship.findUnique({
    where: { user1Id_user2Id: { user1Id, user2Id } },
  });
  return friendship?.status === "ACCEPTED" ? friendship : null;
}

export async function listSettlements(
  me: string,
  target: { friendId?: string; friendshipId?: string },
  cursor?: string,
  limit = 50,
): Promise<ListResult | ServiceError> {
  let friendshipId: string;

  if (target.friendId) {
    if (target.friendId === me) {
      return { status: 400, error: "friendId must be another user" };
    }
    const friendship = await loadAcceptedFriendshipBetween(me, target.friendId);
    if (!friendship) return { status: 404, error: "Friendship not found" };
    friendshipId = friendship.id;
  } else if (target.friendshipId) {
    const friendship = await loadAcceptedFriendship(target.friendshipId, me);
    if (!friendship) return { status: 404, error: "Friendship not found" };
    friendshipId = friendship.id;
  } else {
    return { status: 400, error: "friendId query required" };
  }

  const take = Math.min(Math.max(Number(limit) || 50, 1), 100);

  const rows = await prisma.settlement.findMany({
    where: { friendshipId, clearedAt: null },
    include: settlementInclude,
    // id is unique, so cursor pagination on id is stable (no skipped/duplicate
    // rows when createdAt ties).
    orderBy: { id: "desc" },
    ...(cursor ? { cursor: { id: cursor } } : {}),
    take: take + 1,
  });

  const hasNextPage = rows.length > take;
  const items = hasNextPage ? rows.slice(0, -1) : rows;
  const nextCursor = hasNextPage && items.length > 0
    ? items[items.length - 1].id
    : null;

  return {
    status: 200,
    settlements: (items as SettlementRecord[]).map(serializeSettlement),
    nextCursor,
  };
}

type SettleFullTxResult =
  | { settled: false }
  | { settled: true; amountPaise: number };

export async function settleFull(
  me: string,
  friendshipId: string,
): Promise<{ status: 200; netPaise: number } | ServiceError> {
  const friendship = await loadAcceptedFriendship(friendshipId, me);
  if (!friendship) return { status: 404, error: "Friendship not found" };

  const other = friendship.user1Id === me ? friendship.user2Id : friendship.user1Id;

  const txResult = await prisma.$transaction<SettleFullTxResult>(async (tx) => {
    // Lock the friendship row for the whole transaction. createSettlement
    // takes the same lock first, so all balance-mutating operations for a
    // friendship are serialized. A concurrent settleFull blocks here until
    // this one commits, then recomputes the balance and sees net 0.
    await tx.$queryRawUnsafe(
      `SELECT id FROM "Friendship" WHERE id = $1 FOR UPDATE`,
      friendship.id,
    );

    // Recompute inside the lock: the balance may have changed (or already
    // been settled) since the request started.
    const expenses = await tx.expense.findMany({
      where: { friendshipId: friendship.id },
      select: { amountPaise: true, paidById: true, splitMode: true, otherSharePaise: true },
    });
    const settlements = await tx.settlement.findMany({
      where: { friendshipId: friendship.id },
      select: { amountPaise: true, payerId: true, payeeId: true, status: true },
    });

    const netPaise = computeNet(me, other, expenses, settlements);

    if (netPaise === 0) {
      return { settled: false };
    }

    const amountPaise = Math.abs(netPaise);
    const payerId = netPaise > 0 ? other : me;
    const payeeId = netPaise > 0 ? me : other;
    const clearedAt = new Date();

    await tx.expense.updateMany({
      where: { friendshipId: friendship.id, clearedAt: null },
      data: { clearedAt },
    });
    await tx.settlement.updateMany({
      where: { friendshipId: friendship.id, clearedAt: null, status: "CONFIRMED" },
      data: { clearedAt },
    });
    await tx.settlement.updateMany({
      where: { friendshipId: friendship.id, clearedAt: null, status: "PENDING" },
      data: { status: "REJECTED" },
    });
    await tx.settlement.create({
      data: {
        friendshipId: friendship.id,
        payerId,
        payeeId,
        amountPaise,
        method: "OTHER",
        status: "CONFIRMED",
        addedById: me,
        clearedAt,
        confirmedAt: clearedAt,
      },
    });
    return { settled: true, amountPaise };
  });

  if (!txResult.settled) {
    return { status: 200, netPaise: 0 };
  }

  publishFriendshipUpdate(friendship.id);

  await createNotification({
    userId: other,
    actorId: me,
    type: "SETTLEMENT_RECORDED",
    friendshipId: friendship.id,
    data: { amountPaise: txResult.amountPaise },
  });

  return { status: 200, netPaise: 0 };
}

export async function createSettlement(
  me: string,
  input: CreateSettlementInput,
): Promise<SettlementResult | ServiceError> {
  const upiRefId = input.upiRefId?.trim() ? input.upiRefId.trim() : null;
  const note = input.note?.trim() ? input.note.trim() : null;

  const result = await prisma.$transaction(async (tx) => {
    if (input.payerId === input.payeeId) {
      return { status: 400 as const, error: "payerId and payeeId must be different" };
    }
    if (me !== input.payerId && me !== input.payeeId) {
      return { status: 403 as const, error: "You must be the payer or payee" };
    }

    const [user1Id, user2Id] = orderedPair(input.payerId, input.payeeId);
    const friendship = await tx.friendship.findUnique({
      where: { user1Id_user2Id: { user1Id, user2Id } },
    });
    if (!friendship || friendship.status !== "ACCEPTED") {
      return { status: 403 as const, error: "Settlement requires an accepted friendship" };
    }

    // Lock the friendship row so concurrent createSettlement calls for the same
    // friendship are serialized. Prevents two requests from both reading the same
    // remainingOwed and each creating a settlement that overpays the debt.
    await tx.$queryRawUnsafe(
      `SELECT id FROM "Friendship" WHERE id = $1 FOR UPDATE`,
      friendship.id
    );

    // Balance cap: a settlement cannot exceed what the payer currently owes
    // the payee (confirmed debt plus pending claims the payer already made).
    const expenses = await tx.expense.findMany({
      where: { friendshipId: friendship.id },
      select: { amountPaise: true, paidById: true, splitMode: true, otherSharePaise: true },
    });
    const existingSettlements = await tx.settlement.findMany({
      where: { friendshipId: friendship.id },
      select: { amountPaise: true, payerId: true, payeeId: true, status: true },
    });

    const netFromPayer = computeNet(input.payerId, input.payeeId, expenses, existingSettlements);
    const pending = computePendingTotals(input.payerId, input.payeeId, existingSettlements);
    const confirmedOwed = netFromPayer < 0 ? -netFromPayer : 0;
    const remainingOwed = Math.max(0, confirmedOwed - pending.pendingToPayPaise);

    if (remainingOwed <= 0) {
      return {
        status: 400 as const,
        error: "No outstanding balance to settle",
      };
    }
    if (input.amountPaise > remainingOwed) {
      return {
        status: 400 as const,
        error: `Amount cannot exceed outstanding balance of ₹${(remainingOwed / 100).toFixed(2)}`,
      };
    }

    const isPayee = me === input.payeeId;
    const settlement = await tx.settlement.create({
      data: {
        friendshipId: friendship.id,
        payerId: input.payerId,
        payeeId: input.payeeId,
        amountPaise: input.amountPaise,
        method: input.method,
        status: isPayee ? "CONFIRMED" : "PENDING",
        upiRefId,
        note,
        addedById: me,
        confirmedAt: isPayee ? new Date() : null,
      },
      include: settlementInclude,
    });

    return { status: 201 as const, settlement };
  });

  if (isServiceError(result)) return result;

  publishFriendshipUpdate(result.settlement.friendshipId);
  const otherId = input.payerId === me ? input.payeeId : input.payerId;
  await createNotification({
    userId: otherId,
    actorId: me,
    type: "SETTLEMENT_RECORDED",
    friendshipId: result.settlement.friendshipId,
    data: { amountPaise: input.amountPaise },
  });

  return { status: 201, settlement: serializeSettlement(result.settlement) };
}

async function transitionPending(
  me: string,
  settlementId: string,
  action: "confirm" | "reject",
): Promise<TransitionResult | ServiceError> {
  const result = await prisma.$transaction(async (tx) => {
    const initial = await tx.settlement.findUnique({
      where: { id: settlementId },
      select: { id: true, friendshipId: true, payeeId: true, status: true, clearedAt: true },
    });
    if (!initial || initial.clearedAt) {
      return { status: 404 as const, error: "Settlement not found" };
    }
    if (initial.payeeId !== me) {
      return {
        status: 403 as const,
        error: action === "confirm"
          ? "Only the payee can confirm this settlement"
          : "Only the payee can reject this settlement",
      };
    }
    if (initial.status !== "PENDING") {
      return {
        status: 409 as const,
        error: initial.status === "CONFIRMED"
          ? "Settlement is already confirmed"
          : "Settlement is already rejected",
      };
    }

    // Serialize against settleFull, createSettlement, editSettlement, and
    // concurrent confirm/reject on the same friendship.
    await tx.$queryRawUnsafe(
      `SELECT id FROM "Friendship" WHERE id = $1 FOR UPDATE`,
      initial.friendshipId,
    );

    const existing = await tx.settlement.findUnique({
      where: { id: settlementId },
      select: {
        id: true,
        friendshipId: true,
        payerId: true,
        payeeId: true,
        amountPaise: true,
        status: true,
        clearedAt: true,
      },
    });
    if (!existing || existing.clearedAt) {
      return { status: 404 as const, error: "Settlement not found" };
    }
    if (existing.status !== "PENDING") {
      return {
        status: 409 as const,
        error: existing.status === "CONFIRMED"
          ? "Settlement is already confirmed"
          : "Settlement is already rejected",
      };
    }

    if (action === "confirm") {
      const expenses = await tx.expense.findMany({
        where: { friendshipId: existing.friendshipId },
        select: { amountPaise: true, paidById: true, splitMode: true, otherSharePaise: true },
      });
      const existingSettlements = await tx.settlement.findMany({
        where: { friendshipId: existing.friendshipId },
        select: { amountPaise: true, payerId: true, payeeId: true, status: true },
      });
      const netFromPayer = computeNet(
        existing.payerId,
        existing.payeeId,
        expenses,
        existingSettlements,
      );
      const confirmedOwed = netFromPayer < 0 ? -netFromPayer : 0;
      if (confirmedOwed <= 0) {
        return { status: 400 as const, error: "No outstanding balance to settle" };
      }
      if (existing.amountPaise > confirmedOwed) {
        return {
          status: 400 as const,
          error: `Amount cannot exceed outstanding balance of ₹${(confirmedOwed / 100).toFixed(2)}`,
        };
      }
    }

    const updatedCount = await tx.settlement.updateMany({
      where: { id: settlementId, payeeId: me, status: "PENDING", clearedAt: null },
      data: action === "confirm"
        ? { status: "CONFIRMED", confirmedAt: new Date() }
        : { status: "REJECTED" },
    });
    if (updatedCount.count === 0) {
      return { status: 409 as const, error: "Settlement is no longer pending" };
    }

    const updated = await tx.settlement.findUniqueOrThrow({
      where: { id: settlementId },
      include: settlementInclude,
    });
    return { status: 200 as const, settlement: updated };
  });

  if (isServiceError(result)) return result;
  publishFriendshipUpdate(result.settlement.friendshipId);
  return { status: 200, settlement: serializeSettlement(result.settlement) };
}

export function confirmSettlement(
  me: string,
  settlementId: string,
): Promise<TransitionResult | ServiceError> {
  return transitionPending(me, settlementId, "confirm");
}

export function rejectSettlement(
  me: string,
  settlementId: string,
): Promise<TransitionResult | ServiceError> {
  return transitionPending(me, settlementId, "reject");
}

export async function editSettlement(
  me: string,
  settlementId: string,
  amountPaise: number,
): Promise<EditResult | ServiceError> {
  const result = await prisma.$transaction(async (tx) => {
    const initial = await tx.settlement.findUnique({
      where: { id: settlementId },
      select: { id: true, friendshipId: true, addedById: true, clearedAt: true, status: true },
    });
    if (!initial || initial.clearedAt) {
      return { status: 404 as const, error: "Settlement not found" };
    }
    if (initial.status !== "PENDING") {
      return { status: 409 as const, error: "Only pending settlements can be edited" };
    }

    const friendship = await tx.friendship.findUnique({
      where: { id: initial.friendshipId },
    });
    if (
      !friendship ||
      friendship.status !== "ACCEPTED" ||
      (friendship.user1Id !== me && friendship.user2Id !== me)
    ) {
      return { status: 403 as const, error: "Forbidden" };
    }

    // Only the creator (addedById) may edit a settlement.
    if (initial.addedById !== me) {
      return { status: 403 as const, error: "Only the creator can edit this settlement" };
    }

    // Serialize against createSettlement / settleFull / concurrent edits on the
    // same friendship so the balance cap check cannot be bypassed.
    await tx.$queryRawUnsafe(
      `SELECT id FROM "Friendship" WHERE id = $1 FOR UPDATE`,
      friendship.id,
    );

    const settlement = await tx.settlement.findUnique({
      where: { id: settlementId },
      select: {
        id: true,
        friendshipId: true,
        payerId: true,
        payeeId: true,
        addedById: true,
        clearedAt: true,
        status: true,
      },
    });
    if (!settlement || settlement.clearedAt) {
      return { status: 404 as const, error: "Settlement not found" };
    }
    if (settlement.status !== "PENDING") {
      return { status: 409 as const, error: "Settlement was modified by another user. Please reload." };
    }

    const expenses = await tx.expense.findMany({
      where: { friendshipId: friendship.id },
      select: { amountPaise: true, paidById: true, splitMode: true, otherSharePaise: true },
    });
    const existingSettlements = await tx.settlement.findMany({
      where: { friendshipId: friendship.id },
      select: { id: true, amountPaise: true, payerId: true, payeeId: true, status: true },
    });

    const netFromPayer = computeNet(
      settlement.payerId,
      settlement.payeeId,
      expenses,
      existingSettlements,
    );
    const otherSettlements = existingSettlements.filter((s) => s.id !== settlement.id);
    const pending = computePendingTotals(
      settlement.payerId,
      settlement.payeeId,
      otherSettlements,
    );
    const confirmedOwed = netFromPayer < 0 ? -netFromPayer : 0;
    const remainingOwed = Math.max(0, confirmedOwed - pending.pendingToPayPaise);

    if (remainingOwed <= 0) {
      return { status: 400 as const, error: "No outstanding balance to settle" };
    }
    if (amountPaise > remainingOwed) {
      return {
        status: 400 as const,
        error: `Amount cannot exceed outstanding balance of ₹${(remainingOwed / 100).toFixed(2)}`,
      };
    }

    // Conditional update: only change if still PENDING, not cleared, and owned.
    const updateResult = await tx.settlement.updateMany({
      where: {
        id: settlementId,
        status: "PENDING",
        clearedAt: null,
        addedById: me,
      },
      data: { amountPaise },
    });

    if (updateResult.count === 0) {
      return { status: 409 as const, error: "Settlement was modified by another user. Please reload." };
    }

    const updated = await tx.settlement.findUnique({
      where: { id: settlementId },
      include: settlementInclude,
    });
    if (!updated) {
      return { status: 404 as const, error: "Settlement not found" };
    }

    return { status: 200 as const, settlement: updated };
  });

  if (isServiceError(result)) return result;

  publishFriendshipUpdate(result.settlement.friendshipId);
  return { status: 200, settlement: serializeSettlement(result.settlement) };
}

export async function deleteSettlement(
  me: string,
  settlementId: string,
): Promise<DeleteResult | ServiceError> {
  const settlement = await prisma.settlement.findUnique({
    where: { id: settlementId },
    select: { id: true, friendshipId: true, addedById: true, clearedAt: true, status: true },
  });
  if (!settlement || settlement.clearedAt) {
    return { status: 404, error: "Settlement not found" };
  }
  if (settlement.status !== "PENDING") {
    return { status: 409, error: "Only pending settlements can be deleted" };
  }

  const friendship = await loadAcceptedFriendship(settlement.friendshipId, me);
  if (!friendship) return { status: 403, error: "Forbidden" };

  // Only the creator (addedById) may delete a settlement.
  if (settlement.addedById !== me) {
    return { status: 403, error: "Only the creator can delete this settlement" };
  }

  // Conditional delete: only remove if still PENDING and not cleared.
  const deleteResult = await prisma.settlement.deleteMany({
    where: {
      id: settlementId,
      status: "PENDING",
      clearedAt: null,
      addedById: me,
    },
  });

  if (deleteResult.count === 0) {
    return { status: 409, error: "Settlement was modified by another user. Please reload." };
  }

  publishFriendshipUpdate(friendship.id);

  return { status: 200 };
}
