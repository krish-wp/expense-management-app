import { prisma } from "../../shared/prisma.js";
import { loadAcceptedFriendship } from "../../shared/friendshipAccess.js";
import { serializeExpense, type SerializedExpense } from "../expenses/serializer.js";
import { serializeSettlement, type SerializedSettlement } from "../settlements/serializer.js";

export type ServiceError = { status: 404; error: string };

export type ActivityItem =
  | { kind: "expense"; at: string; expense: SerializedExpense }
  | { kind: "settlement"; at: string; settlement: SerializedSettlement };

export async function getActivity(
  me: string,
  friendshipId: string,
): Promise<{ activity: ActivityItem[] } | ServiceError> {
  const friendship = await loadAcceptedFriendship(friendshipId, me);
  if (!friendship) return { status: 404, error: "Friendship not found" };

  const [expenses, settlements] = await Promise.all([
    prisma.expense.findMany({
      where: { friendshipId: friendship.id },
      include: {
        paidBy: { select: { id: true, email: true, name: true } },
        addedBy: { select: { id: true, email: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.settlement.findMany({
      where: { friendshipId: friendship.id, status: "CONFIRMED" },
      include: {
        payer: { select: { id: true, email: true, name: true } },
        payee: { select: { id: true, email: true, name: true } },
        addedBy: { select: { id: true, email: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const activity: ActivityItem[] = [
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

  return { activity };
}
