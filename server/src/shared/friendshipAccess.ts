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
