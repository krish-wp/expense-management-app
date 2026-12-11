import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma.js";
import { requireAuth, userId } from "../auth/middleware.js";
import { orderedPair } from "./pair.js";

const emailSchema = z.string().email().transform((e) => e.trim().toLowerCase());

const friendshipInclude = {
  user1: { select: { id: true, email: true, name: true } },
  user2: { select: { id: true, email: true, name: true } },
} as const;

function serializeFriendship(
  f: {
    id: string;
    status: string;
    requestedById: string;
    user1: { id: string; email: string; name: string };
    user2: { id: string; email: string; name: string };
  },
  viewerId: string,
) {
  const friend = f.user1.id === viewerId ? f.user2 : f.user1;
  return {
    id: f.id,
    status: f.status,
    requestedById: f.requestedById,
    friend,
    direction:
      f.status === "PENDING"
        ? f.requestedById === viewerId
          ? "outgoing"
          : "incoming"
        : null,
  };
}

export const usersRouter = Router();
export const friendshipsRouter = Router();

usersRouter.use(requireAuth);
friendshipsRouter.use(requireAuth);

usersRouter.get("/search", async (req, res) => {
  const parsed = emailSchema.safeParse(req.query.email);
  if (!parsed.success) {
    res.status(400).json({ error: "Valid email query required" });
    return;
  }

  const me = userId(req);
  const user = await prisma.user.findUnique({
    where: { email: parsed.data },
    select: { id: true, email: true, name: true },
  });

  if (!user || user.id === me) {
    res.json({ user: null });
    return;
  }

  res.json({ user });
});

friendshipsRouter.get("/", async (req, res) => {
  const me = userId(req);
  const status = typeof req.query.status === "string" ? req.query.status : undefined;

  const rows = await prisma.friendship.findMany({
    where: {
      OR: [{ user1Id: me }, { user2Id: me }],
      ...(status === "PENDING" || status === "ACCEPTED" || status === "REJECTED"
        ? { status }
        : { status: { in: ["PENDING", "ACCEPTED"] } }),
    },
    include: friendshipInclude,
    orderBy: { updatedAt: "desc" },
  });

  res.json({
    friendships: rows.map((f) => serializeFriendship(f, me)),
  });
});

friendshipsRouter.post("/", async (req, res) => {
  const parsed = emailSchema.safeParse(req.body?.email);
  if (!parsed.success) {
    res.status(400).json({ error: "Valid email required" });
    return;
  }

  const me = userId(req);
  const other = await prisma.user.findUnique({ where: { email: parsed.data } });
  if (!other) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  if (other.id === me) {
    res.status(400).json({ error: "Cannot connect with yourself" });
    return;
  }

  const [user1Id, user2Id] = orderedPair(me, other.id);
  const existing = await prisma.friendship.findUnique({
    where: { user1Id_user2Id: { user1Id, user2Id } },
  });

  if (existing?.status === "ACCEPTED") {
    res.status(409).json({ error: "Already connected" });
    return;
  }
  if (existing?.status === "PENDING") {
    res.status(409).json({ error: "Request already pending" });
    return;
  }

  const friendship = existing
    ? await prisma.friendship.update({
        where: { id: existing.id },
        data: { status: "PENDING", requestedById: me },
        include: friendshipInclude,
      })
    : await prisma.friendship.create({
        data: { user1Id, user2Id, requestedById: me, status: "PENDING" },
        include: friendshipInclude,
      });

  res.status(201).json({ friendship: serializeFriendship(friendship, me) });
});

friendshipsRouter.patch("/:id", async (req, res) => {
  const action = z.enum(["accept", "reject"]).safeParse(req.body?.action);
  if (!action.success) {
    res.status(400).json({ error: 'action must be "accept" or "reject"' });
    return;
  }

  const me = userId(req);
  const id = String(req.params.id)
  const friendship = await prisma.friendship.findUnique({
    where: { id },
    include: friendshipInclude,
  });

  if (!friendship || (friendship.user1Id !== me && friendship.user2Id !== me)) {
    res.status(404).json({ error: "Friendship not found" });
    return;
  }
  if (friendship.status !== "PENDING") {
    res.status(400).json({ error: "Friendship is not pending" });
    return;
  }
  if (friendship.requestedById === me) {
    res.status(403).json({ error: "Only the recipient can accept or reject" });
    return;
  }

  const updated = await prisma.friendship.update({
    where: { id: friendship.id },
    data: { status: action.data === "accept" ? "ACCEPTED" : "REJECTED" },
    include: friendshipInclude,
  });

  res.json({ friendship: serializeFriendship(updated, me) });
});
