import { Prisma } from "@prisma/client";
import { prisma } from "../../shared/prisma.js";
import { loadFriendshipAccess } from "../../shared/friendshipAccess.js";
import { createNotification } from "../notifications/service.js";
import { removeFriendshipSubscriptions } from "../events/service.js";
import { orderedPair } from "./pair.js";
import { serializeFriendship, type SerializedFriendship } from "./serializer.js";

const friendshipInclude = {
  user1: { select: { id: true, email: true, name: true, upiId: true } },
  user2: { select: { id: true, email: true, name: true, upiId: true } },
} as const;

export type ListResult = { friendships: SerializedFriendship[] };

export type GetOneResult =
  | { status: 404; error: string }
  | { status: 200; friendship: SerializedFriendship };

export async function getOne(me: string, id: string): Promise<GetOneResult> {
  const friendship = await prisma.friendship.findUnique({
    where: { id },
    include: friendshipInclude,
  });

  if (!friendship || (friendship.user1Id !== me && friendship.user2Id !== me)) {
    return { status: 404, error: "Friendship not found" };
  }

  return { status: 200, friendship: serializeFriendship(friendship, me) };
}

export async function list(me: string, status?: string): Promise<ListResult> {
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

  return { friendships: rows.map((f) => serializeFriendship(f, me)) };
}

type SendResult =
  | { status: 400 | 404 | 409; error: string }
  | { status: 201; friendship: SerializedFriendship };

export async function sendRequest(
  me: string,
  target: { email: string } | { userId: string },
): Promise<SendResult> {
  const other =
    "email" in target
      ? await prisma.user.findUnique({ where: { email: target.email } })
      : await prisma.user.findUnique({ where: { id: target.userId } });
  if (!other) return { status: 404, error: "User not found" };
  if (other.id === me) return { status: 400, error: "Cannot connect with yourself" };

  const [user1Id, user2Id] = orderedPair(me, other.id);
  const existing = await prisma.friendship.findUnique({
    where: { user1Id_user2Id: { user1Id, user2Id } },
  });

  if (existing?.status === "ACCEPTED") {
    return { status: 409, error: "Already connected" };
  }
  if (existing?.status === "PENDING") {
    return { status: 409, error: "Request already pending" };
  }

  let friendship;
  if (existing) {
    friendship = await prisma.friendship.update({
      where: { id: existing.id },
      data: { status: "PENDING", requestedById: me },
      include: friendshipInclude,
    });
  } else {
    try {
      friendship = await prisma.friendship.create({
        data: { user1Id, user2Id, requestedById: me, status: "PENDING" },
        include: friendshipInclude,
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        // Another request created the row first — refetch and report the
        // current state instead of surfacing a 500.
        const reExisting = await prisma.friendship.findUnique({
          where: { user1Id_user2Id: { user1Id, user2Id } },
        });
        if (reExisting?.status === "ACCEPTED") {
          return { status: 409, error: "Already connected" };
        }
        if (reExisting?.status === "PENDING") {
          return { status: 409, error: "Request already pending" };
        }
        return { status: 409, error: "Friendship already exists" };
      }
      throw err;
    }
  }

  await createNotification({
    userId: other.id,
    actorId: me,
    type: "FRIEND_REQUEST",
    friendshipId: friendship.id,
  });

  return { status: 201, friendship: serializeFriendship(friendship, me) };
}

type RespondResult =
  | { status: 400 | 403 | 404 | 409; error: string }
  | { status: 200; friendship: SerializedFriendship };

export async function respond(
  me: string,
  id: string,
  action: "accept" | "reject",
): Promise<RespondResult> {
  const targetStatus = action === "accept" ? "ACCEPTED" : "REJECTED";

  // Atomic conditional update: only change status if still PENDING and the
  // caller is the recipient (not the sender). Prevents lost updates when two
  // responses race on the same pending request.
  const updateResult = await prisma.friendship.updateMany({
    where: {
      id,
      status: "PENDING",
      requestedById: { not: me },
      OR: [{ user1Id: me }, { user2Id: me }],
    },
    data: { status: targetStatus },
  });

  if (updateResult.count === 0) {
    const existing = await prisma.friendship.findUnique({
      where: { id },
      include: friendshipInclude,
    });

    if (!existing || (existing.user1Id !== me && existing.user2Id !== me)) {
      return { status: 404, error: "Friendship not found" };
    }
    if (existing.status !== "PENDING") {
      return { status: 409, error: "Friendship was already resolved" };
    }
    if (existing.requestedById === me) {
      return { status: 403, error: "Only the recipient can accept or reject" };
    }
    return { status: 404, error: "Friendship not found" };
  }

  const updated = await prisma.friendship.findUnique({
    where: { id },
    include: friendshipInclude,
  });
  if (!updated) {
    return { status: 404, error: "Friendship not found" };
  }

  if (action === "accept") {
    await createNotification({
      userId: updated.requestedById,
      actorId: me,
      type: "FRIEND_ACCEPTED",
      friendshipId: updated.id,
    });
  }

  return { status: 200, friendship: serializeFriendship(updated, me) };
}

type RemoveResult =
  | { status: 400 | 404; error: string }
  | { status: 200; ok: true };

/** Remove an accepted connection. Expenses and settlements cascade-delete with it. */
export async function removeFriendship(me: string, id: string): Promise<RemoveResult> {
  const friendship = await prisma.friendship.findUnique({ where: { id } });

  if (!friendship || (friendship.user1Id !== me && friendship.user2Id !== me)) {
    return { status: 404, error: "Friendship not found" };
  }
  if (friendship.status !== "ACCEPTED") {
    return { status: 400, error: "Only connected friends can be removed" };
  }

  await prisma.friendship.delete({ where: { id } });
  removeFriendshipSubscriptions(id);
  return { status: 200, ok: true };
}

type CancelResult =
  | { status: 403 | 404; error: string }
  | { status: 200; ok: true };

/**
 * Withdraw an outgoing pending friend request.
 * Only the request sender may cancel, and only while the request is still
 * PENDING. Non-participants get 403; senders of non-pending or missing
 * requests get 404 so request state is not leaked to callers.
 */
export async function cancelRequest(me: string, id: string): Promise<CancelResult> {
  const access = await loadFriendshipAccess(id, me);
  if (!access.ok) {
    if (access.reason === 'not-participant') {
      return { status: 403, error: "Forbidden" };
    }
    return { status: 404, error: "Friendship request not found" };
  }

  const friendship = access.friendship
  // Defensive: `ok: true` guarantees a row was found, but the type still
  // permits null. Treat an unexpected null as not found.
  if (!friendship) {
    return { status: 404, error: "Friendship request not found" }
  }

  if (friendship.requestedById !== me) {
    return { status: 403, error: "Only the sender can cancel this request" };
  }

  // Conditional delete: only remove if still PENDING. Prevents deleting an
  // accepted friendship if a concurrent accept raced ahead of this cancel.
  const deleteResult = await prisma.friendship.deleteMany({
    where: {
      id,
      status: "PENDING",
      requestedById: me,
    },
  });

  if (deleteResult.count === 0) {
    return { status: 404, error: "Friendship request not found" };
  }

  return { status: 200, ok: true };
}
