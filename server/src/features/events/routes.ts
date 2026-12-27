import { Router, type Request, type Response } from "express";
import { prisma } from "../../shared/prisma.js";
import { userId, requireAuth } from "../../shared/http.js";
import { loadAcceptedFriendship } from "../../shared/friendshipAccess.js";
import {
  subscribeToFriendships,
  getMissedEvents,
} from "./service.js";

export const eventsRouter = Router();

eventsRouter.get("/", requireAuth, async (req: Request, res: Response) => {
  const me = userId(req);
  const requestedId = req.query.friendshipId;
  let friendshipIds: string[];

  if (typeof requestedId === "string" && requestedId.length > 0) {
    const friendship = await loadAcceptedFriendship(requestedId, me);
    if (!friendship) {
      res.status(404).json({ error: "Friendship not found" });
      return;
    }
    friendshipIds = [friendship.id];
  } else if (requestedId !== undefined) {
    res.status(400).json({ error: "Invalid friendshipId" });
    return;
  } else {
    const friendships = await prisma.friendship.findMany({
      where: {
        OR: [{ user1Id: me }, { user2Id: me }],
        status: "ACCEPTED",
      },
      select: { id: true },
    });
    friendshipIds = friendships.map((friendship) => friendship.id);
  }

  res.status(200).set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  res.write("retry: 3000\n\n");

  const lastEventId = (req.headers["last-event-id"] as string | undefined) ?? null;

  // Subscribe first so no new events are missed; then replay any events the
  // client missed while disconnected. Both are synchronous — no event can be
  // published between them on the single-threaded event loop.
  const unsubscribe = subscribeToFriendships(friendshipIds, res);
  for (const message of getMissedEvents(friendshipIds, lastEventId)) {
    res.write(message);
  }
  res.write("event: friendship.connected\ndata: {}\n\n");
  res.on("close", unsubscribe);
});
