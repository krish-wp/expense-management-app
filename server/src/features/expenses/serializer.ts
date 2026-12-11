export type ExpenseUser = { id: string; email: string; name: string };

export type ExpenseRecord = {
  id: string;
  friendshipId: string;
  title: string;
  amountPaise: number;
  paidById: string;
  addedById: string;
  createdAt: Date;
  updatedAt: Date;
  paidBy: ExpenseUser;
  addedBy: ExpenseUser;
};

export type SerializedExpense = {
  id: string;
  friendshipId: string;
  title: string;
  amountPaise: number;
  paidBy: ExpenseUser;
  addedBy: ExpenseUser;
  createdAt: string;
  updatedAt: string;
};

export function serializeExpense(e: ExpenseRecord): SerializedExpense {
  return {
    id: e.id,
    friendshipId: e.friendshipId,
    title: e.title,
    amountPaise: e.amountPaise,
    paidBy: e.paidBy,
    addedBy: e.addedBy,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  };
}
