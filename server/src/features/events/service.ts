import type { Response } from "express";

type Subscriber = {
  response: Response;
  friendshipIds: Set<string>;
  heartbeat: ReturnType<typeof setInterval>;
};

const subscribers = new Map<string, Set<Subscriber>>();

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
      response.write(": keep-alive\n\n");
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

  const message = `event: friendship.updated\ndata: ${JSON.stringify({ friendshipId })}\n\n`;
  for (const subscriber of listeners) {
    const { response } = subscriber;
    if (response.destroyed || response.writableEnded) {
      unsubscribe(subscriber);
      continue;
    }
    response.write(message);
  }
}

export function removeFriendshipSubscriptions(friendshipId: string) {
  const listeners = subscribers.get(friendshipId);
  if (!listeners) return;

  const message = `event: friendship.removed\ndata: ${JSON.stringify({ friendshipId })}\n\n`;
  for (const subscriber of [...listeners]) {
    const { response } = subscriber;
    if (!response.destroyed && !response.writableEnded) {
      response.write(message);
    }
    subscriber.friendshipIds.delete(friendshipId);
    listeners.delete(subscriber);
    if (subscriber.friendshipIds.size === 0) {
      unsubscribe(subscriber);
      response.end();
    }
  }
  subscribers.delete(friendshipId);
}
