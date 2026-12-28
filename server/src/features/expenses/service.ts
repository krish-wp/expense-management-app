import { prisma } from "../../shared/prisma.js";
import { loadAcceptedFriendship } from "../../shared/friendshipAccess.js";
import { isValidCustomSplit } from "../../shared/money.js";
import { createNotification } from "../notifications/service.js";
import { publishFriendshipUpdate } from "../events/service.js";
import { serializeExpense, type SerializedExpense } from "./serializer.js";

const expenseInclude = {
  paidBy: { select: { id: true, email: true, name: true } },
  addedBy: { select: { id: true, email: true, name: true } },
} as const;

export type ServiceError = { status: 400 | 403 | 404 | 409; error: string };
export type ExpenseResult = { status: 200 | 201; expense: SerializedExpense };
export type ListResult = {
  status: 200;
  expenses: SerializedExpense[];
  nextCursor: string | null;
};
export type DeleteResult = { status: 200 };

export function isServiceError(
  r: { status: number } | ServiceError,
): r is ServiceError {
  return "error" in r;
}

export async function listExpenses(
  me: string,
  friendshipId: string,
  cursor?: string,
  limit = 50,
): Promise<ListResult | ServiceError> {
  const friendship = await loadAcceptedFriendship(friendshipId, me);
  if (!friendship) return { status: 404, error: "Friendship not found" };

  const take = Math.min(Math.max(Number(limit) || 50, 1), 100);

  // Compound keyset cursor (`createdAt~id`) because createdAt is not unique —
  // avoids Prisma's cursor constraint error (Expense has no @@unique([createdAt, id])).
  let cursorFilter:
    | { OR: [{ createdAt: { lt: Date } }, { createdAt: Date; id: { lt: string } }] }
    | undefined;
  if (cursor) {
    const parts = cursor.split("~");
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return { status: 400, error: "Invalid cursor" };
    }
    const cursorDate = new Date(parts[0]);
    if (Number.isNaN(cursorDate.getTime())) {
      return { status: 400, error: "Invalid cursor" };
    }
    cursorFilter = {
      OR: [
        { createdAt: { lt: cursorDate } },
        { createdAt: cursorDate, id: { lt: parts[1] } },
      ],
    };
  }

  const rows = await prisma.expense.findMany({
    where: {
      friendshipId: friendship.id,
      clearedAt: null,
      ...(cursorFilter ? { AND: [cursorFilter] } : {}),
    },
    include: expenseInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1, // fetch one extra to detect next page
  });

  const hasNextPage = rows.length > take;
  const items = hasNextPage ? rows.slice(0, -1) : rows;
  const nextCursor = hasNextPage && items.length > 0
    ? `${items[items.length - 1].createdAt.toISOString()}~${items[items.length - 1].id}`
    : null;

  return {
    status: 200,
    expenses: items.map(serializeExpense),
    nextCursor,
  };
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
  if (!friendship || expense.clearedAt) {
    return { status: 404, error: "Expense not found" };
  }

  return { status: 200, expense: serializeExpense(expense) };
}

export async function createExpense(
  me: string,
  input: {
    friendshipId: string;
    title: string;
    amountPaise: number;
    paidById: string;
    splitMode: "NONE" | "EQUAL" | "CUSTOM";
    otherSharePaise?: number;
  },
): Promise<ExpenseResult | ServiceError> {
  const friendship = await loadAcceptedFriendship(input.friendshipId, me);
  if (!friendship) return { status: 404, error: "Friendship not found" };

  const participants = [friendship.user1Id, friendship.user2Id];
  if (!participants.includes(input.paidById)) {
    return { status: 400, error: "paidById must be a friendship participant" };
  }

  if (input.splitMode === "CUSTOM") {
    if (input.otherSharePaise === undefined) {
      return { status: 400, error: "otherSharePaise is required for a custom split" };
    }
    if (!isValidCustomSplit(input.amountPaise, input.otherSharePaise)) {
      return {
        status: 400,
        error: "otherSharePaise must be a whole paise amount between 0 and the expense total",
      };
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    // Lock the friendship row to serialize against settleFull() — without this,
    // a concurrent settleFull can clear a newly inserted expense without
    // including its amount in the balancing settlement.
    const locked = await tx.$queryRawUnsafe<{ id: string }[]>(
      `SELECT id FROM "Friendship" WHERE id = $1 FOR UPDATE`,
      friendship.id,
    );
    if (locked.length === 0) {
      return { status: 404 as const, error: "Friendship not found" };
    }

    const currentFriendship = await tx.friendship.findUnique({
      where: { id: friendship.id },
      select: { status: true, user1Id: true, user2Id: true },
    });
    if (
      !currentFriendship ||
      currentFriendship.status !== "ACCEPTED" ||
      (currentFriendship.user1Id !== me && currentFriendship.user2Id !== me)
    ) {
      return { status: 404 as const, error: "Friendship not found" };
    }

    const created = await tx.expense.create({
      data: {
        friendshipId: friendship.id,
        title: input.title,
        amountPaise: input.amountPaise,
        paidById: input.paidById,
        addedById: me,
        splitMode: input.splitMode,
        otherSharePaise: input.splitMode === "CUSTOM" ? input.otherSharePaise : null,
      },
      include: expenseInclude,
    });
    return { status: 201 as const, expense: created };
  });

  if (isServiceError(result)) return result;
  const { expense } = result;
  publishFriendshipUpdate(friendship.id);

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
    splitMode?: "NONE" | "EQUAL" | "CUSTOM";
    otherSharePaise?: number;
  },
): Promise<ExpenseResult | ServiceError> {
  const initial = await prisma.expense.findUnique({
    where: { id: expenseId },
    select: { id: true, friendshipId: true, clearedAt: true, addedById: true },
  });
  if (!initial) return { status: 404, error: "Expense not found" };

  const friendship = await loadAcceptedFriendship(initial.friendshipId, me);
  if (!friendship) return { status: 404, error: "Friendship not found" };
  if (initial.clearedAt) return { status: 404, error: "Expense not found" };

  if (initial.addedById !== me) {
    return { status: 403, error: "Only the creator can edit this expense" };
  }

  if (input.paidById) {
    const participants = [friendship.user1Id, friendship.user2Id];
    if (!participants.includes(input.paidById)) {
      return { status: 400, error: "paidById must be a friendship participant" };
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    // Lock the friendship row to serialize against settleFull() so cleared
    // expenses can never be mutated.
    await tx.$queryRawUnsafe(
      `SELECT id FROM "Friendship" WHERE id = $1 FOR UPDATE`,
      friendship.id,
    );

    const existing = await tx.expense.findUnique({
      where: { id: expenseId },
    });
    if (!existing || existing.clearedAt) {
      return { status: 404 as const, error: "Expense not found" };
    }
    if (existing.addedById !== me) {
      return { status: 403 as const, error: "Only the creator can edit this expense" };
    }

    // Effective post-update values — a custom split must stay valid after
    // the amount and/or split mode change.
    const splitMode = input.splitMode ?? existing.splitMode;
    const amountPaise = input.amountPaise ?? existing.amountPaise;
    const otherSharePaise = input.otherSharePaise ?? existing.otherSharePaise;

    if (splitMode === "CUSTOM") {
      if (otherSharePaise === undefined || otherSharePaise === null) {
        return { status: 400 as const, error: "otherSharePaise is required for a custom split" };
      }
      if (!isValidCustomSplit(amountPaise, otherSharePaise)) {
        return {
          status: 400 as const,
          error: "otherSharePaise must be a whole paise amount between 0 and the expense total",
        };
      }
    }

    const updateResult = await tx.expense.updateMany({
      where: {
        id: expenseId,
        updatedAt: existing.updatedAt,
        clearedAt: null,
        addedById: me,
      },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.amountPaise !== undefined ? { amountPaise: input.amountPaise } : {}),
        ...(input.paidById !== undefined ? { paidById: input.paidById } : {}),
        ...(input.splitMode !== undefined ? { splitMode: input.splitMode } : {}),
        otherSharePaise: splitMode === "CUSTOM" ? otherSharePaise : null,
      },
    });

    if (updateResult.count === 0) {
      return { status: 409 as const, error: "Expense was modified by another user. Please reload." };
    }

    const expense = await tx.expense.findUnique({
      where: { id: expenseId },
      include: expenseInclude,
    });
    if (!expense) {
      return { status: 404 as const, error: "Expense not found" };
    }
    return { status: 200 as const, expense };
  });

  if (isServiceError(result)) return result;
  publishFriendshipUpdate(friendship.id);

  return { status: 200, expense: serializeExpense(result.expense) };
}

export async function deleteExpense(
  me: string,
  expenseId: string,
): Promise<DeleteResult | ServiceError> {
  const initial = await prisma.expense.findUnique({
    where: { id: expenseId },
    select: { id: true, friendshipId: true, clearedAt: true, addedById: true },
  });
  if (!initial) return { status: 404, error: "Expense not found" };

  const friendship = await loadAcceptedFriendship(initial.friendshipId, me);
  if (!friendship) return { status: 404, error: "Friendship not found" };
  if (initial.clearedAt) return { status: 404, error: "Expense not found" };

  if (initial.addedById !== me) {
    return { status: 403, error: "Only the creator can delete this expense" };
  }

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRawUnsafe(
      `SELECT id FROM "Friendship" WHERE id = $1 FOR UPDATE`,
      friendship.id,
    );

    const deleteResult = await tx.expense.deleteMany({
      where: {
        id: expenseId,
        clearedAt: null,
        addedById: me,
      },
    });
    if (deleteResult.count === 0) {
      return { status: 404 as const, error: "Expense not found" };
    }
    return { status: 200 as const };
  });

  if (isServiceError(result)) return result;
  publishFriendshipUpdate(friendship.id);
  return { status: 200 };
}
