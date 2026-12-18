import type {
  AdminExpense,
  AdminFriendship,
  AdminInvitation,
  AdminNotification,
  AdminStats,
  AdminSettlement,
  AdminUser,
} from "./service.js";

export function serializeAdminStats(data: AdminStats): AdminStats {
  return data;
}

export function serializeAdminUser(data: AdminUser): AdminUser {
  return data;
}

export function serializeAdminFriendship(data: AdminFriendship): AdminFriendship {
  return data;
}

export function serializeAdminExpense(data: AdminExpense): AdminExpense {
  return data;
}

export function serializeAdminSettlement(data: AdminSettlement): AdminSettlement {
  return data;
}

export function serializeAdminInvitation(data: AdminInvitation): AdminInvitation {
  return data;
}

export function serializeAdminNotification(data: AdminNotification): AdminNotification {
  return data;
}
