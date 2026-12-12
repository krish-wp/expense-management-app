export type NotificationActor = { id: string; name: string };

export type SerializedNotification = {
  id: string;
  type: string;
  actor: NotificationActor;
  friendshipId: string | null;
  data: { title?: string; amountPaise?: number } | null;
  read: boolean;
  readAt: string | null;
  createdAt: string;
};

type NotificationRow = {
  id: string;
  type: string;
  friendshipId: string | null;
  data: unknown;
  readAt: Date | null;
  createdAt: Date;
  actor: NotificationActor;
};

export function serializeNotification(n: NotificationRow): SerializedNotification {
  const raw = n.data as { title?: unknown; amountPaise?: unknown } | null;
  return {
    id: n.id,
    type: n.type,
    actor: n.actor,
    friendshipId: n.friendshipId,
    data: raw
      ? {
          ...(typeof raw.title === "string" ? { title: raw.title } : {}),
          ...(typeof raw.amountPaise === "number"
            ? { amountPaise: raw.amountPaise }
            : {}),
        }
      : null,
    read: n.readAt !== null,
    readAt: n.readAt ? n.readAt.toISOString() : null,
    createdAt: n.createdAt.toISOString(),
  };
}
