import { prisma } from "../../shared/prisma.js";
import { publishFriendshipUpdate } from "../events/service.js";

export type ServiceError = { status: 400 | 403 | 404 | 409; error: string };
export type ServiceResult<T> = { status: 200; data: T } | ServiceError;

export function isServiceError<T>(
  r: { status: number } | ServiceResult<T>,
): r is ServiceError {
  return "error" in r;
}

/** Admin stats — counts only, no float math on money. */
export type AdminStats = {
  totalUsers: number;
  totalFriendships: number;
  friendshipsByStatus: { status: string; count: number }[];
  totalExpenses: number;
  activeExpenses: number;
  clearedExpenses: number;
  totalSettlements: number;
  settledSettlements: number;
  pendingSettlements: number;
  rejectedSettlements: number;
  totalInvitations: number;
  activeInvitations: number;
  expiredInvitations: number;
  revokedInvitations: number;
  totalNotifications: number;
  unreadNotifications: number;
};

export type AdminUser = {
  id: string;
  email: string;
  name: string;
  phone: string;
  role: string;
  upiId: string | null;
  createdAt: string;
};

export type AdminFriendship = {
  id: string;
  user1Id: string;
  user2Id: string;
  user1Name: string;
  user2Name: string;
  status: string;
  expenseCount: number;
  settlementCount: number;
};

export type AdminExpense = {
  id: string;
  friendshipId: string;
  title: string;
  amountPaise: number;
  paidById: string;
  paidByName: string;
  addedById: string;
  addedByName: string;
  splitMode: string;
  otherSharePaise: number | null;
  clearedAt: string | null;
  createdAt: string;
};

export type AdminSettlement = {
  id: string;
  friendshipId: string;
  payerId: string;
  payerName: string;
  payeeId: string;
  payeeName: string;
  amountPaise: number;
  method: string;
  status: string;
  clearedAt: string | null;
  createdAt: string;
};

export type AdminInvitation = {
  id: string;
  token: string;
  inviterId: string;
  inviterName: string;
  expiresAt: string;
  revokedAt: string | null;
  expired: boolean;
};

export type AdminNotification = {
  id: string;
  userId: string;
  userName: string;
  actorId: string;
  actorName: string;
  type: string;
  friendshipId: string | null;
  readAt: string | null;
  createdAt: string;
};

/** ── getStats ── */
export async function getAdminStats(): Promise<ServiceResult<AdminStats>> {
  const [
    totalUsers,
    totalFriendships,
    friendshipsByStatus,
    totalExpenses,
    activeExpenses,
    clearedExpenses,
    totalSettlements,
    settledSettlements,
    pendingSettlements,
    rejectedSettlements,
    totalInvitations,
    activeInvitations,
    expiredInvitations,
    revokedInvitations,
    totalNotifications,
    unreadNotifications,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.friendship.count(),
    prisma.friendship.groupBy({
      by: ["status"],
      _count: { status: true },
    }),
    prisma.expense.count(),
    prisma.expense.count({ where: { clearedAt: null } }),
    prisma.expense.count({ where: { clearedAt: { not: null } } }),
    prisma.settlement.count(),
    prisma.settlement.count({ where: { status: "CONFIRMED", clearedAt: null } }),
    prisma.settlement.count({ where: { status: "PENDING", clearedAt: null } }),
    prisma.settlement.count({ where: { status: "REJECTED", clearedAt: null } }),
    prisma.invitation.count(),
    prisma.invitation.count({
      where: { revokedAt: null, expiresAt: { gt: new Date() } },
    }),
    prisma.invitation.count({
      where: { revokedAt: null, expiresAt: { lte: new Date() } },
    }),
    prisma.invitation.count({ where: { revokedAt: { not: null } } }),
    prisma.notification.count(),
    prisma.notification.count({ where: { readAt: null } }),
  ]);

  return {
    status: 200,
    data: {
      totalUsers,
      totalFriendships,
      friendshipsByStatus: friendshipsByStatus.map((f) => ({
        status: f.status,
        count: f._count.status,
      })),
      totalExpenses,
      activeExpenses,
      clearedExpenses,
      totalSettlements,
      settledSettlements,
      pendingSettlements,
      rejectedSettlements,
      totalInvitations,
      activeInvitations,
      expiredInvitations,
      revokedInvitations,
      totalNotifications,
      unreadNotifications,
    },
  };
}

/** ── listUsers ── */
export type ListUsersResult = {
  users: AdminUser[];
  nextCursor: string | null;
};

export async function listAdminUsers(
  cursor?: string,
  limit = 50,
  search?: string,
): Promise<ServiceResult<ListUsersResult>> {
  const take = Math.min(Math.max(Number(limit) || 50, 1), 100);

  const where = search
    ? {
        OR: [
          { name: { contains: search, mode: "insensitive" as const } },
          { email: { contains: search, mode: "insensitive" as const } },
          { phone: { contains: search } },
        ],
      }
    : {};

  const rows = await prisma.user.findMany({
    where,
    select: {
      id: true,
      email: true,
      name: true,
      phone: true,
      role: true,
      upiId: true,
      createdAt: true,
    },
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
    data: {
      users: items.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        phone: u.phone,
        role: u.role,
        upiId: u.upiId,
        createdAt: u.createdAt.toISOString(),
      })),
      nextCursor,
    },
  };
}

/** ── updateUserRole ── */
export async function updateAdminUserRole(
  targetUserId: string,
  newRole: "ADMIN" | "USER",
  actorId: string,
): Promise<ServiceResult<AdminUser & { previousRole: string }>> {
  return prisma.$transaction(async (tx) => {
    // Lock all admin rows whenever demoting to USER so two admins cannot
    // concurrently demote each other and leave zero admins.
    if (newRole !== "ADMIN") {
      await tx.$queryRawUnsafe(`SELECT id FROM "User" WHERE role = 'ADMIN' FOR UPDATE`);
    }

    const target = await tx.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, email: true, name: true, phone: true, role: true, upiId: true, createdAt: true },
    });
    if (!target) {
      return { status: 404, error: "User not found" } as { status: 404; error: string };
    }

    if (target.role === "ADMIN" && newRole !== "ADMIN") {
      const adminCount = await tx.user.count({ where: { role: "ADMIN" } });
      if (adminCount <= 1) {
        return {
          status: 409,
          error: "Cannot demote the last admin",
        } as { status: 409; error: string };
      }
    }

    const updated = await tx.user.update({
      where: { id: targetUserId },
      data: { role: newRole },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        role: true,
        upiId: true,
        createdAt: true,
      },
    });

    return {
      status: 200,
      data: {
        id: updated.id,
        email: updated.email,
        name: updated.name,
        phone: updated.phone,
        role: updated.role,
        upiId: updated.upiId,
        createdAt: updated.createdAt.toISOString(),
        // Role the target held before this update — used for the audit trail.
        previousRole: target.role,
      },
    } as { status: 200; data: AdminUser & { previousRole: string } };
  });
}

/** ── listFriendships ── */
export type AdminFriendshipList = {
  friendships: AdminFriendship[];
  nextCursor: string | null;
};

export async function listAdminFriendships(
  cursor?: string,
  limit = 50,
  status?: string,
): Promise<ServiceResult<AdminFriendshipList>> {
  const take = Math.min(Math.max(Number(limit) || 50, 1), 100);

  const where = status ? { status: status as "PENDING" | "ACCEPTED" | "REJECTED" } : {};

  const rows = await prisma.friendship.findMany({
    where,
    include: {
      user1: { select: { id: true, name: true } },
      user2: { select: { id: true, name: true } },
      _count: { select: { expenses: true, settlements: true } },
    },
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
    data: {
      friendships: (items as Array<{
        id: string; user1Id: string; user2Id: string; status: string;
        user1: { name: string }; user2: { name: string };
        _count: { expenses: number; settlements: number };
      }>).map((f) => ({
        id: f.id,
        user1Id: f.user1Id,
        user2Id: f.user2Id,
        user1Name: f.user1.name,
        user2Name: f.user2.name,
        status: f.status,
        expenseCount: f._count.expenses,
        settlementCount: f._count.settlements,
      })),
      nextCursor,
    },
  };
}

/** ── deleteFriendship ── */
export async function deleteAdminFriendship(
  friendshipId: string,
): Promise<{ status: 200 } | ServiceError> {
  const existing = await prisma.friendship.findUnique({
    where: { id: friendshipId },
    select: { id: true },
  });
  if (!existing) {
    return { status: 404, error: "Friendship not found" };
  }

  await prisma.friendship.delete({ where: { id: friendshipId } });
  return { status: 200 };
}

/** ── listExpenses ── */
export type AdminExpenseList = {
  expenses: AdminExpense[];
  nextCursor: string | null;
};

export async function listAdminExpenses(
  cursor?: string,
  limit = 50,
  cleared?: "active" | "cleared",
): Promise<ServiceResult<AdminExpenseList>> {
  const take = Math.min(Math.max(Number(limit) || 50, 1), 100);

  const where = cleared === "active" ? { clearedAt: null }
    : cleared === "cleared" ? { clearedAt: { not: null } }
    : {};

  const rows = await prisma.expense.findMany({
    where,
    include: {
      paidBy: { select: { id: true, name: true } },
      addedBy: { select: { id: true, name: true } },
    },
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
    data: {
      expenses: items.map((e) => ({
        id: e.id,
        friendshipId: e.friendshipId,
        title: e.title,
        amountPaise: e.amountPaise,
        paidById: e.paidById,
        paidByName: e.paidBy.name,
        addedById: e.addedById,
        addedByName: e.addedBy.name,
        splitMode: e.splitMode,
        otherSharePaise: e.otherSharePaise,
        clearedAt: e.clearedAt?.toISOString() ?? null,
        createdAt: e.createdAt.toISOString(),
      })),
      nextCursor,
    },
  };
}

/** ── deleteExpense ── */
export async function deleteAdminExpense(
  expenseId: string,
): Promise<{ status: 200 } | ServiceError> {
  const existing = await prisma.expense.findUnique({
    where: { id: expenseId },
    select: { id: true, friendshipId: true },
  });
  if (!existing) {
    return { status: 404, error: "Expense not found" };
  }

  await prisma.expense.delete({ where: { id: expenseId } });
  publishFriendshipUpdate(existing.friendshipId);
  return { status: 200 };
}

/** ── listSettlements ── */
export type AdminSettlementList = {
  settlements: AdminSettlement[];
  nextCursor: string | null;
};

export async function listAdminSettlements(
  cursor?: string,
  limit = 50,
  status?: "PENDING" | "CONFIRMED" | "REJECTED",
): Promise<ServiceResult<AdminSettlementList>> {
  const take = Math.min(Math.max(Number(limit) || 50, 1), 100);

  const where = status ? { status } : {};

  const rows = await prisma.settlement.findMany({
    where,
    include: {
      payer: { select: { id: true, name: true } },
      payee: { select: { id: true, name: true } },
    },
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
    data: {
      settlements: items.map((s) => ({
        id: s.id,
        friendshipId: s.friendshipId,
        payerId: s.payerId,
        payerName: s.payer.name,
        payeeId: s.payeeId,
        payeeName: s.payee.name,
        amountPaise: s.amountPaise,
        method: s.method,
        status: s.status,
        clearedAt: s.clearedAt?.toISOString() ?? null,
        createdAt: s.createdAt.toISOString(),
      })),
      nextCursor,
    },
  };
}

/** ── deleteSettlement ── */
export async function deleteAdminSettlement(
  settlementId: string,
): Promise<{ status: 200 } | ServiceError> {
  const existing = await prisma.settlement.findUnique({
    where: { id: settlementId },
    select: { id: true, friendshipId: true },
  });
  if (!existing) {
    return { status: 404, error: "Settlement not found" };
  }

  await prisma.settlement.delete({ where: { id: settlementId } });
  publishFriendshipUpdate(existing.friendshipId);
  return { status: 200 };
}

/** ── listInvitations ── */
export type AdminInvitationList = {
  invitations: AdminInvitation[];
  nextCursor: string | null;
};

export async function listAdminInvitations(
  cursor?: string,
  limit = 50,
): Promise<ServiceResult<AdminInvitationList>> {
  const take = Math.min(Math.max(Number(limit) || 50, 1), 100);

  const rows = await prisma.invitation.findMany({
    include: {
      inviter: { select: { id: true, name: true } },
    },
    orderBy: { id: "desc" },
    ...(cursor ? { cursor: { id: cursor } } : {}),
    take: take + 1,
  });

  const now = new Date();
  const hasNextPage = rows.length > take;
  const items = hasNextPage ? rows.slice(0, -1) : rows;
  const nextCursor = hasNextPage && items.length > 0
    ? items[items.length - 1].id
    : null;

  return {
    status: 200,
    data: {
      invitations: items.map((i) => ({
        id: i.id,
        token: i.token,
        inviterId: i.inviterId,
        inviterName: i.inviter.name,
        expiresAt: i.expiresAt.toISOString(),
        revokedAt: i.revokedAt?.toISOString() ?? null,
        expired: i.revokedAt !== null || i.expiresAt <= now,
      })),
      nextCursor,
    },
  };
}

/** ── revokeInvitation ── */
export async function revokeAdminInvitation(
  invitationId: string,
): Promise<{ status: 200 } | ServiceError> {
  const existing = await prisma.invitation.findUnique({
    where: { id: invitationId },
    select: { id: true, revokedAt: true },
  });
  if (!existing) {
    return { status: 404, error: "Invitation not found" };
  }
  if (existing.revokedAt) {
    return { status: 409, error: "Invitation already revoked" };
  }

  await prisma.invitation.update({
    where: { id: invitationId },
    data: { revokedAt: new Date() },
  });
  return { status: 200 };
}

/** ── listNotifications ── */
export type AdminNotificationList = {
  notifications: AdminNotification[];
  nextCursor: string | null;
};

export async function listAdminNotifications(
  cursor?: string,
  limit = 50,
  read?: "read" | "unread",
): Promise<ServiceResult<AdminNotificationList>> {
  const take = Math.min(Math.max(Number(limit) || 50, 1), 100);

  const where = read === "read" ? { readAt: { not: null } }
    : read === "unread" ? { readAt: null }
    : {};

  const rows = await prisma.notification.findMany({
    where,
    include: {
      user: { select: { id: true, name: true } },
      actor: { select: { id: true, name: true } },
    },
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
    data: {
      notifications: items.map((n) => ({
        id: n.id,
        userId: n.userId,
        userName: n.user.name,
        actorId: n.actorId,
        actorName: n.actor.name,
        type: n.type,
        friendshipId: n.friendshipId,
        readAt: n.readAt?.toISOString() ?? null,
        createdAt: n.createdAt.toISOString(),
      })),
      nextCursor,
    },
  };
}

