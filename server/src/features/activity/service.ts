import { prisma } from "../../shared/prisma.js";
import { loadAcceptedFriendship } from "../../shared/friendshipAccess.js";
import { serializeExpense, type SerializedExpense } from "../expenses/serializer.js";
import { serializeSettlement, type SerializedSettlement } from "../settlements/serializer.js";

export type ServiceError = { status: 400 | 404; error: string };

export type ActivityItem =
  | { kind: "expense"; at: string; expense: SerializedExpense }
  | { kind: "settlement"; at: string; settlement: SerializedSettlement };

export async function getActivity(
  me: string,
  friendshipId: string,
  options?: { cursor?: string; limit?: number },
): Promise<{ activity: ActivityItem[]; nextCursor: string | null } | ServiceError> {
  const friendship = await loadAcceptedFriendship(friendshipId, me);
  if (!friendship) return { status: 404, error: "Friendship not found" };

  const take = Math.min(Math.max(Number(options?.limit) || 50, 1), 100);
  let beforeDate: Date | undefined;
  if (options?.cursor) {
    beforeDate = new Date(options.cursor);
    if (Number.isNaN(beforeDate.getTime())) {
      return { status: 400, error: "Invalid cursor" };
    }
  }

  const timeFilter = beforeDate ? { createdAt: { lt: beforeDate } } : {};

  const [expenses, settlements] = await Promise.all([
    prisma.expense.findMany({
      where: { friendshipId: friendship.id, ...timeFilter },
      include: {
        paidBy: { select: { id: true, email: true, name: true } },
        addedBy: { select: { id: true, email: true, name: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: take + 1,
    }),
    prisma.settlement.findMany({
      where: { friendshipId: friendship.id, status: "CONFIRMED", ...timeFilter },
      include: {
        payer: { select: { id: true, email: true, name: true } },
        payee: { select: { id: true, email: true, name: true } },
        addedBy: { select: { id: true, email: true, name: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: take + 1,
    }),
  ]);

  const merged: ActivityItem[] = [
    ...expenses.map((e) => ({
      kind: "expense" as const,
      at: e.createdAt.toISOString(),
      expense: serializeExpense(e),
    })),
    ...settlements.map((s) => ({
      kind: "settlement" as const,
      at: s.createdAt.toISOString(),
      settlement: serializeSettlement(s),
    })),
  ].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));

  const hasNextPage = merged.length > take;
  const activity = hasNextPage ? merged.slice(0, take) : merged;
  const nextCursor = hasNextPage && activity.length > 0
    ? activity[activity.length - 1].at
    : null;

  return { activity, nextCursor };
}
