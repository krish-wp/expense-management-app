import { prisma } from "../../shared/prisma.js";
import { serializeNotification, type SerializedNotification } from "./serializer.js";

const actorSelect = { select: { id: true, name: true } } as const;

const notificationInclude = { actor: actorSelect } as const;

export type NotificationType =
  | "FRIEND_REQUEST"
  | "FRIEND_ACCEPTED"
  | "EXPENSE_ADDED"
  | "SETTLEMENT_RECORDED";

export type ListResult = { notifications: SerializedNotification[] };
export type CountResult = { count: number };
export type ServiceError = { status: 404; error: string };
export type ReadResult = { status: 200; notification: SerializedNotification };
export type ReadAllResult = { status: 200; updated: number };
export type RemoveResult = { status: 200 } | { status: 404; error: string };

/** Create a notification. Never throws — a notification failure must not break the triggering action. */
export async function createNotification(input: {
  userId: string;
  actorId: string;
  type: NotificationType;
  friendshipId?: string;
  data?: { title?: string; amountPaise?: number };
}): Promise<void> {
  try {
    await prisma.notification.create({
      data: {
        userId: input.userId,
        actorId: input.actorId,
        type: input.type,
        friendshipId: input.friendshipId ?? null,
        data: input.data ?? undefined,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error(
      'Failed to create notification:',
      message,
      'userId=' + input.userId,
      'actorId=' + input.actorId,
      'type=' + input.type,
      'friendshipId=' + (input.friendshipId ?? 'null'),
    )
  }
}

export async function list(
  me: string,
  limit = 20,
): Promise<ListResult> {
  const rows = await prisma.notification.findMany({
    where: { userId: me },
    include: notificationInclude,
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(limit, 1), 50),
  });

  return { notifications: rows.map(serializeNotification) };
}

export async function unreadCount(me: string): Promise<CountResult> {
  const count = await prisma.notification.count({
    where: { userId: me, readAt: null },
  });
  return { count };
}

export async function markRead(
  me: string,
  id: string,
): Promise<ReadResult | ServiceError> {
  const existing = await prisma.notification.findFirst({
    where: { id, userId: me },
  });
  if (!existing) return { status: 404, error: "Notification not found" };

  const row = existing.readAt
    ? existing
    : await prisma.notification.update({
        where: { id },
        data: { readAt: new Date() },
      });

  const withActor = await prisma.notification.findUnique({
    where: { id: row.id },
    include: notificationInclude,
  });
  if (!withActor) return { status: 404, error: "Notification not found" };

  return { status: 200, notification: serializeNotification(withActor) };
}

export async function markAllRead(me: string): Promise<ReadAllResult> {
  const result = await prisma.notification.updateMany({
    where: { userId: me, readAt: null },
    data: { readAt: new Date() },
  });
  return { status: 200, updated: result.count };
}

export async function remove(me: string, id: string): Promise<RemoveResult> {
  const existing = await prisma.notification.findFirst({
    where: { id, userId: me },
  });
  if (!existing) return { status: 404, error: "Notification not found" };

  await prisma.notification.delete({ where: { id } });
  return { status: 200 };
}
