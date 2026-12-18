import type { Request, Response } from "express";
import { z } from "zod";
import { badRequest, notFound } from "../../shared/errors.js";
import {
  deleteAdminExpense,
  deleteAdminFriendship,
  deleteAdminSettlement,
  getAdminStats,
  listAdminExpenses,
  listAdminFriendships,
  listAdminInvitations,
  listAdminNotifications,
  listAdminSettlements,
  listAdminUsers,
  revokeAdminInvitation,
  updateAdminUserRole,
  isServiceError,
} from "./service.js";
import {
  serializeAdminExpense,
  serializeAdminFriendship,
  serializeAdminInvitation,
  serializeAdminNotification,
  serializeAdminSettlement,
  serializeAdminStats,
  serializeAdminUser,
} from "./serializer.js";
import { logAdminAction } from "./audit.js";

function actorIdOf(req: Request): string | null {
  return (req as { userId?: string }).userId ?? null;
}

const listQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.string().regex(/^\d+$/).optional(),
  search: z.string().max(200).optional(),
});

const statusQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.string().regex(/^\d+$/).optional(),
  status: z.enum(["PENDING", "ACCEPTED", "REJECTED"]).optional(),
});

const clearedQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.string().regex(/^\d+$/).optional(),
  cleared: z.enum(["active", "cleared"]).optional(),
});

const readQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.string().regex(/^\d+$/).optional(),
  read: z.enum(["read", "unread"]).optional(),
});

const roleParamSchema = z.object({
  id: z.string().min(1),
});

const roleBodySchema = z.object({
  role: z.enum(["ADMIN", "USER"]),
});

export async function statsHandler(req: Request, res: Response) {
  const result = await getAdminStats();
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json(serializeAdminStats(result.data));
}

export async function listUsersHandler(req: Request, res: Response) {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    badRequest(res, "Invalid query parameters");
    return;
  }
  const result = await listAdminUsers(
    parsed.data.cursor,
    parsed.data.limit ? Number(parsed.data.limit) : undefined,
    parsed.data.search,
  );
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({
    users: result.data.users.map(serializeAdminUser),
    nextCursor: result.data.nextCursor,
  });
}

export async function updateUserRoleHandler(req: Request, res: Response) {
  const parsed = roleParamSchema.safeParse(req.params);
  if (!parsed.success) {
    badRequest(res, "Invalid user id");
    return;
  }
  const body = roleBodySchema.safeParse(req.body);
  if (!body.success) {
    badRequest(res, "role must be ADMIN or USER");
    return;
  }
  // actorId comes from requireAdmin middleware (set on req.userId)
  const actorId = actorIdOf(req);
  if (!actorId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const result = await updateAdminUserRole(parsed.data.id, body.data.role, actorId);
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  const { previousRole, ...user } = result.data;
  logAdminAction(actorId, "user.role_change", parsed.data.id, {
    from: previousRole,
    to: user.role,
  });
  res.json(serializeAdminUser(user));
}

export async function listFriendshipsHandler(req: Request, res: Response) {
  const parsed = statusQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    badRequest(res, "Invalid query parameters");
    return;
  }
  const result = await listAdminFriendships(
    parsed.data.cursor,
    parsed.data.limit ? Number(parsed.data.limit) : undefined,
    parsed.data.status,
  );
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({
    friendships: result.data.friendships.map(serializeAdminFriendship),
    nextCursor: result.data.nextCursor,
  });
}

export async function deleteFriendshipHandler(req: Request, res: Response) {
  const parsed = roleParamSchema.safeParse(req.params);
  if (!parsed.success) {
    badRequest(res, "Invalid friendship id");
    return;
  }
  const actorId = actorIdOf(req);
  if (!actorId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const result = await deleteAdminFriendship(parsed.data.id);
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  logAdminAction(actorId, "friendship.delete", parsed.data.id);
  res.json({ ok: true });
}

export async function listExpensesHandler(req: Request, res: Response) {
  const parsed = clearedQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    badRequest(res, "Invalid query parameters");
    return;
  }
  const result = await listAdminExpenses(
    parsed.data.cursor,
    parsed.data.limit ? Number(parsed.data.limit) : undefined,
    parsed.data.cleared,
  );
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({
    expenses: result.data.expenses.map(serializeAdminExpense),
    nextCursor: result.data.nextCursor,
  });
}

export async function deleteExpenseHandler(req: Request, res: Response) {
  const parsed = roleParamSchema.safeParse(req.params);
  if (!parsed.success) {
    badRequest(res, "Invalid expense id");
    return;
  }
  const actorId = actorIdOf(req);
  if (!actorId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const result = await deleteAdminExpense(parsed.data.id);
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  logAdminAction(actorId, "expense.delete", parsed.data.id);
  res.json({ ok: true });
}

export async function listSettlementsHandler(req: Request, res: Response) {
  const parsed = z
    .object({
      cursor: z.string().optional(),
      limit: z.string().regex(/^\d+$/).optional(),
      status: z.enum(["PENDING", "CONFIRMED", "REJECTED"]).optional(),
    })
    .safeParse(req.query);
  if (!parsed.success) {
    badRequest(res, "Invalid query parameters");
    return;
  }
  const result = await listAdminSettlements(
    parsed.data.cursor,
    parsed.data.limit ? Number(parsed.data.limit) : undefined,
    parsed.data.status,
  );
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({
    settlements: result.data.settlements.map(serializeAdminSettlement),
    nextCursor: result.data.nextCursor,
  });
}

export async function deleteSettlementHandler(req: Request, res: Response) {
  const parsed = roleParamSchema.safeParse(req.params);
  if (!parsed.success) {
    badRequest(res, "Invalid settlement id");
    return;
  }
  const actorId = actorIdOf(req);
  if (!actorId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const result = await deleteAdminSettlement(parsed.data.id);
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  logAdminAction(actorId, "settlement.delete", parsed.data.id);
  res.json({ ok: true });
}

export async function listInvitationsHandler(req: Request, res: Response) {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    badRequest(res, "Invalid query parameters");
    return;
  }
  const result = await listAdminInvitations(
    parsed.data.cursor,
    parsed.data.limit ? Number(parsed.data.limit) : undefined,
  );
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({
    invitations: result.data.invitations.map(serializeAdminInvitation),
    nextCursor: result.data.nextCursor,
  });
}

export async function revokeInvitationHandler(req: Request, res: Response) {
  const parsed = roleParamSchema.safeParse(req.params);
  if (!parsed.success) {
    badRequest(res, "Invalid invitation id");
    return;
  }
  const actorId = actorIdOf(req);
  if (!actorId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const result = await revokeAdminInvitation(parsed.data.id);
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  logAdminAction(actorId, "invitation.revoke", parsed.data.id);
  res.json({ ok: true });
}

export async function listNotificationsHandler(req: Request, res: Response) {
  const parsed = readQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    badRequest(res, "Invalid query parameters");
    return;
  }
  const result = await listAdminNotifications(
    parsed.data.cursor,
    parsed.data.limit ? Number(parsed.data.limit) : undefined,
    parsed.data.read,
  );
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({
    notifications: result.data.notifications.map(serializeAdminNotification),
    nextCursor: result.data.nextCursor,
  });
}
