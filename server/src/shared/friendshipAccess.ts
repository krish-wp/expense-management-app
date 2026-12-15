import { prisma } from "./prisma.js";

export type FriendshipWithUsers = Awaited<ReturnType<typeof loadAcceptedFriendship>>;

/**
 * Load a friendship only if `me` is a participant and it is ACCEPTED.
 * Returns null otherwise — routes map null to 404.
 */
export async function loadAcceptedFriendship(friendshipId: string, me: string) {
  const friendship = await prisma.friendship.findUnique({
    where: { id: friendshipId },
    include: {
      user1: { select: { id: true, email: true, name: true } },
      user2: { select: { id: true, email: true, name: true } },
    },
  });

  if (!friendship) return null;
  if (friendship.user1Id !== me && friendship.user2Id !== me) return null;
  if (friendship.status !== "ACCEPTED") return null;

  return friendship;
}

export function friendOf(
  friendship: { user1: { id: string }; user2: { id: string } },
  me: string,
) {
  return friendship.user1.id === me ? friendship.user2 : friendship.user1;
}

/**
 * Load a friendship only if `me` is a participant.
 *
 * Returns { ok: false, reason: 'not-found' } when the row does not exist
 * (covers invalid IDs and already-deleted requests), and
 * { ok: false, reason: 'not-participant' } when `me` is not a member of the
 * connection. Routes map not-found → 404 and not-participant → 403.
 */
export type AccessResult =
  | { ok: true; friendship: FriendshipWithUsers }
  | { ok: false; reason: 'not-found' | 'not-participant' };

export async function loadFriendshipAccess(
  friendshipId: string,
  me: string,
): Promise<AccessResult> {
  const friendship = await prisma.friendship.findUnique({
    where: { id: friendshipId },
    include: {
      user1: { select: { id: true, email: true, name: true } },
      user2: { select: { id: true, email: true, name: true } },
    },
  });

  if (!friendship) return { ok: false, reason: 'not-found' };
  if (friendship.user1Id !== me && friendship.user2Id !== me) {
    return { ok: false, reason: 'not-participant' };
  }
  return { ok: true, friendship };
}
