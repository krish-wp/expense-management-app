import { prisma } from "../../shared/prisma.js";
import { loadAcceptedFriendship } from "../../shared/friendshipAccess.js";
import { splitCustom, splitEqual } from "../../shared/money.js";

export type ServiceError = { status: 404; error: string };

export type FriendshipBalance = {
  friendshipId: string;
  /** >0: friend owes you. <0: you owe friend. */
  netPaise: number;
  youOwePaise: number;
  friendOwesPaise: number;
};

type ExpenseRow = {
  amountPaise: number;
  paidById: string;
  splitMode: "NONE" | "EQUAL" | "CUSTOM";
  otherSharePaise: number | null;
};
type SettlementRow = { amountPaise: number; fromUserId: string; toUserId: string };

/**
 * net > 0 → friend owes you.
 * NONE: non-payer owes the full amount to the payer.
 * EQUAL: each owes their share (remainder to payer).
 * CUSTOM: non-payer owes exactly otherSharePaise (validated non-null at write).
 * Settlement from→to: from reduces what from owes.
 */
export function computeNet(
  me: string,
  otherId: string,
  expenses: ExpenseRow[],
  settlements: SettlementRow[],
): number {
  let net = 0;

  for (const e of expenses) {
    if (e.splitMode === "NONE") {
      // Full amount: non-payer owes payer
      if (e.paidById === me) net += e.amountPaise;
      else if (e.paidById === otherId) net -= e.amountPaise;
    } else {
      const { otherShare } =
        e.splitMode === "CUSTOM"
          ? // Writes validate otherSharePaise is non-null for CUSTOM.
            splitCustom(e.amountPaise, e.otherSharePaise ?? 0)
          : splitEqual(e.amountPaise);
      // I paid → friend owes me their share; friend paid → I owe my share
      if (e.paidById === me) net += otherShare;
      else if (e.paidById === otherId) net -= otherShare;
    }
  }

  for (const s of settlements) {
    // I paid friend → my debt shrinks → net moves up toward/through 0
    if (s.fromUserId === me && s.toUserId === otherId) net += s.amountPaise;
    // Friend paid me → their debt shrinks → my receivable shrinks → net moves down
    else if (s.fromUserId === otherId && s.toUserId === me) net -= s.amountPaise;
  }

  return net;
}

async function loadLedger(friendshipId: string) {
  const [expenses, settlements] = await Promise.all([
    prisma.expense.findMany({
      where: { friendshipId },
      select: { amountPaise: true, paidById: true, splitMode: true, otherSharePaise: true },
    }),
    prisma.settlement.findMany({
      where: { friendshipId },
      select: { amountPaise: true, fromUserId: true, toUserId: true },
    }),
  ]);
  return { expenses, settlements };
}

export async function getFriendshipBalance(
  me: string,
  friendshipId: string,
): Promise<FriendshipBalance | ServiceError> {
  const friendship = await loadAcceptedFriendship(friendshipId, me);
  if (!friendship) return { status: 404, error: "Friendship not found" };

  const otherId = friendship.user1Id === me ? friendship.user2Id : friendship.user1Id;
  const { expenses, settlements } = await loadLedger(friendship.id);
  const netPaise = computeNet(me, otherId, expenses, settlements);

  return {
    friendshipId: friendship.id,
    netPaise,
    youOwePaise: netPaise < 0 ? -netPaise : 0,
    friendOwesPaise: netPaise > 0 ? netPaise : 0,
  };
}

export async function getAllBalances(
  me: string,
): Promise<{ balances: FriendshipBalance[] }> {
  const friendships = await prisma.friendship.findMany({
    where: {
      OR: [{ user1Id: me }, { user2Id: me }],
      status: "ACCEPTED",
    },
    select: { id: true, user1Id: true, user2Id: true },
  });

  if (friendships.length === 0) return { balances: [] };

  const ids = friendships.map((f) => f.id);
  const [expenses, settlements] = await Promise.all([
    prisma.expense.findMany({
      where: { friendshipId: { in: ids } },
      select: { friendshipId: true, amountPaise: true, paidById: true, splitMode: true, otherSharePaise: true },
    }),
    prisma.settlement.findMany({
      where: { friendshipId: { in: ids } },
      select: { friendshipId: true, amountPaise: true, fromUserId: true, toUserId: true },
    }),
  ]);

  const expensesByFriendship = new Map<string, ExpenseRow[]>();
  for (const expense of expenses) {
    const rows = expensesByFriendship.get(expense.friendshipId);
    if (rows) rows.push(expense);
    else expensesByFriendship.set(expense.friendshipId, [expense]);
  }

  const settlementsByFriendship = new Map<string, SettlementRow[]>();
  for (const settlement of settlements) {
    const rows = settlementsByFriendship.get(settlement.friendshipId);
    if (rows) rows.push(settlement);
    else settlementsByFriendship.set(settlement.friendshipId, [settlement]);
  }

  const balances = friendships.map((f) => {
    const otherId = f.user1Id === me ? f.user2Id : f.user1Id;
    const fExpenses = expensesByFriendship.get(f.id) ?? [];
    const fSettlements = settlementsByFriendship.get(f.id) ?? [];
    const netPaise = computeNet(me, otherId, fExpenses, fSettlements);
    return {
      friendshipId: f.id,
      netPaise,
      youOwePaise: netPaise < 0 ? -netPaise : 0,
      friendOwesPaise: netPaise > 0 ? netPaise : 0,
    };
  });

  return { balances };
}
