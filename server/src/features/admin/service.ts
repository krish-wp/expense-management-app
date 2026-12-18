import { prisma } from "../../shared/prisma.js";
import { isValidCustomSplit } from "../../shared/money.js";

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
    orderBy: { createdAt: "desc" },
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
): Promise<ServiceResult<AdminUser>> {
  // Prevent self-demotion: actor cannot demote themselves if they are the last admin
  if (actorId === targetUserId && newRole !== "ADMIN") {
    const adminCount = await prisma.user.count({ where: { role: "ADMIN" } });
    if (adminCount <= 1) {
      return {
        status: 409,
        error: "Cannot demote the last admin",
      };
    }
  }

  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, email: true, name: true, phone: true, role: true, upiId: true, createdAt: true },
  });
  if (!target) {
    return { status: 404, error: "User not found" };
  }

  const updated = await prisma.user.update({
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
    },
  };
}
