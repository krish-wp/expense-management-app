import { prisma } from "../../shared/prisma.js";
import { loadAcceptedFriendship } from "../../shared/friendshipAccess.js";
import { createNotification } from "../notifications/service.js";
import { serializeExpense, type SerializedExpense } from "./serializer.js";

const expenseInclude = {
  paidBy: { select: { id: true, email: true, name: true } },
  addedBy: { select: { id: true, email: true, name: true } },
} as const;

export type ServiceError = { status: 400 | 403 | 404; error: string };
export type ExpenseResult = { status: 200 | 201; expense: SerializedExpense };
export type ListResult = { status: 200; expenses: SerializedExpense[] };
export type DeleteResult = { status: 200 };

export function isServiceError(
  r: { status: number } | ServiceError,
): r is ServiceError {
  return "error" in r;
}

export async function listExpenses(
  me: string,
  friendshipId: string,
): Promise<ListResult | ServiceError> {
  const friendship = await loadAcceptedFriendship(friendshipId, me);
  if (!friendship) return { status: 404, error: "Friendship not found" };

  const rows = await prisma.expense.findMany({
    where: { friendshipId: friendship.id },
    include: expenseInclude,
    orderBy: { createdAt: "desc" },
  });

  return { status: 200, expenses: rows.map(serializeExpense) };
}

export async function getExpense(
  me: string,
  expenseId: string,
): Promise<ExpenseResult | ServiceError> {
  const expense = await prisma.expense.findUnique({
    where: { id: expenseId },
    include: expenseInclude,
  });
  if (!expense) return { status: 404, error: "Expense not found" };

  const friendship = await loadAcceptedFriendship(expense.friendshipId, me);
  if (!friendship) return { status: 404, error: "Expense not found" };

  return { status: 200, expense: serializeExpense(expense) };
}

export async function createExpense(
  me: string,
  input: {
    friendshipId: string;
    title: string;
    amountPaise: number;
    paidById: string;
    splitMode: "NONE" | "EQUAL";
  },
): Promise<ExpenseResult | ServiceError> {
  const friendship = await loadAcceptedFriendship(input.friendshipId, me);
  if (!friendship) return { status: 404, error: "Friendship not found" };

  const participants = [friendship.user1Id, friendship.user2Id];
  if (!participants.includes(input.paidById)) {
    return { status: 400, error: "paidById must be a friendship participant" };
  }

  const expense = await prisma.expense.create({
    data: {
      friendshipId: friendship.id,
      title: input.title,
      amountPaise: input.amountPaise,
      paidById: input.paidById,
      addedById: me,
      splitMode: input.splitMode,
    },
    include: expenseInclude,
  });

  const other = participants.find((p) => p !== me);
  if (other) {
    await createNotification({
      userId: other,
      actorId: me,
      type: "EXPENSE_ADDED",
      friendshipId: friendship.id,
      data: { title: input.title, amountPaise: input.amountPaise },
    });
  }

  return { status: 201, expense: serializeExpense(expense) };
}

export async function updateExpense(
  me: string,
  expenseId: string,
  input: {
    title?: string;
    amountPaise?: number;
    paidById?: string;
    splitMode?: "NONE" | "EQUAL";
  },
): Promise<ExpenseResult | ServiceError> {
  const existing = await prisma.expense.findUnique({
    where: { id: expenseId },
    include: { friendship: true },
  });
  if (!existing) return { status: 404, error: "Expense not found" };

  const friendship = await loadAcceptedFriendship(existing.friendshipId, me);
  if (!friendship) return { status: 404, error: "Friendship not found" };

  if (existing.addedById !== me) {
    return { status: 403, error: "Only the creator can edit this expense" };
  }

  if (input.paidById) {
    const participants = [friendship.user1Id, friendship.user2Id];
    if (!participants.includes(input.paidById)) {
      return { status: 400, error: "paidById must be a friendship participant" };
    }
  }

  const expense = await prisma.expense.update({
    where: { id: expenseId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.amountPaise !== undefined ? { amountPaise: input.amountPaise } : {}),
      ...(input.paidById !== undefined ? { paidById: input.paidById } : {}),
      ...(input.splitMode !== undefined ? { splitMode: input.splitMode } : {}),
    },
    include: expenseInclude,
  });

  return { status: 200, expense: serializeExpense(expense) };
}

export async function deleteExpense(
  me: string,
  expenseId: string,
): Promise<DeleteResult | ServiceError> {
  const existing = await prisma.expense.findUnique({ where: { id: expenseId } });
  if (!existing) return { status: 404, error: "Expense not found" };

  const friendship = await loadAcceptedFriendship(existing.friendshipId, me);
  if (!friendship) return { status: 404, error: "Friendship not found" };

  if (existing.addedById !== me) {
    return { status: 403, error: "Only the creator can delete this expense" };
  }

  await prisma.expense.delete({ where: { id: expenseId } });
  return { status: 200 };
}
