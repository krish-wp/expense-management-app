import type { Response } from "express";

type Subscriber = {
  response: Response;
  friendshipIds: Set<string>;
  heartbeat: ReturnType<typeof setInterval>;
};

const subscribers = new Map<string, Set<Subscriber>>();

/** Replay buffer for Last-Event-ID reconnect sync. Keeps last N events per friendship. */
const EVENT_BUFFER_SIZE = 50;
type BufferedEvent = { id: string; message: string };
const eventBuffers = new Map<string, BufferedEvent[]>();
let eventCounter = 0;

function nextEventId(): string {
  return String(++eventCounter);
}

function bufferEvent(friendshipId: string, message: string) {
  let buffer = eventBuffers.get(friendshipId);
  if (!buffer) {
    buffer = [];
    eventBuffers.set(friendshipId, buffer);
  }
  buffer.push({ id: nextEventId(), message });
  if (buffer.length > EVENT_BUFFER_SIZE) buffer.shift();
}

/** Returns SSE messages for events published after `lastEventId` across the given friendships. */
export function getMissedEvents(
  friendshipIds: string[],
  lastEventId: string | null,
): string[] {
  if (lastEventId === null) return [];
  const lastNum = Number(lastEventId);
  if (!Number.isFinite(lastNum)) return [];
  const missed: string[] = [];
  for (const friendshipId of friendshipIds) {
    const buffer = eventBuffers.get(friendshipId);
    if (!buffer) continue;
    for (const { id, message } of buffer) {
      if (Number(id) > lastNum) missed.push(message);
    }
  }
  return missed;
}

function unsubscribe(subscriber: Subscriber) {
  clearInterval(subscriber.heartbeat);
  for (const friendshipId of subscriber.friendshipIds) {
    const listeners = subscribers.get(friendshipId);
    listeners?.delete(subscriber);
    if (listeners?.size === 0) subscribers.delete(friendshipId);
  }
  subscriber.friendshipIds.clear();
}

export function subscribeToFriendships(
  friendshipIds: string[],
  response: Response,
): () => void {
  const subscriber: Subscriber = {
    response,
    friendshipIds: new Set(friendshipIds),
    heartbeat: setInterval(() => {
      if (response.destroyed || response.writableEnded) {
        unsubscribe(subscriber);
        return;
      }
      try {
        response.write(": ping\n\n");
      } catch {
        unsubscribe(subscriber);
      }
    }, 25_000),
  };

  for (const friendshipId of subscriber.friendshipIds) {
    const listeners = subscribers.get(friendshipId) ?? new Set<Subscriber>();
    listeners.add(subscriber);
    subscribers.set(friendshipId, listeners);
  }

  return () => unsubscribe(subscriber);
}

export function publishFriendshipUpdate(friendshipId: string) {
  const listeners = subscribers.get(friendshipId);
  if (!listeners) return;

  const eventId = nextEventId();
  const message = `id: ${eventId}\nevent: friendship.updated\ndata: ${JSON.stringify({ friendshipId })}\n\n`;
  bufferEvent(friendshipId, message);

  for (const subscriber of listeners) {
    const { response } = subscriber;
    if (response.destroyed || response.writableEnded) {
      unsubscribe(subscriber);
      continue;
    }
    try {
      response.write(message);
    } catch {
      // The SSE connection is broken — stop sending to it.
      unsubscribe(subscriber);
    }
  }
}

export function removeFriendshipSubscriptions(friendshipId: string) {
  const listeners = subscribers.get(friendshipId);
  if (!listeners) return;

  const eventId = nextEventId();
  const message = `id: ${eventId}\nevent: friendship.removed\ndata: ${JSON.stringify({ friendshipId })}\n\n`;
  bufferEvent(friendshipId, message);

  for (const subscriber of [...listeners]) {
    const { response } = subscriber;
    if (!response.destroyed && !response.writableEnded) {
      try {
        response.write(message);
      } catch {
        // The SSE connection is broken — stop sending to it.
        unsubscribe(subscriber);
        continue;
      }
    }
    subscriber.friendshipIds.delete(friendshipId);
    listeners.delete(subscriber);
    if (subscriber.friendshipIds.size === 0) {
      unsubscribe(subscriber);
      response.end();
    }
  }
  subscribers.delete(friendshipId);
  eventBuffers.delete(friendshipId);
}

/** End every open SSE response and clear all heartbeat intervals. For graceful shutdown. */
export function closeAllSubscriptions() {
  const allSubscribers = new Set<Subscriber>();
  for (const listeners of subscribers.values()) {
    for (const s of listeners) allSubscribers.add(s);
  }
  for (const subscriber of allSubscribers) {
    clearInterval(subscriber.heartbeat);
    try {
      if (!subscriber.response.destroyed && !subscriber.response.writableEnded) {
        subscriber.response.end();
      }
    } catch {
      // Ignore — best-effort termination during shutdown.
    }
    unsubscribe(subscriber);
  }
  subscribers.clear();
}
