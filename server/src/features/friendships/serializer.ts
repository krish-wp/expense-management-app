export type FriendshipUser = {
  id: string;
  email: string;
  name: string;
  upiId: string | null;
};

export type SerializedFriendship = {
  id: string;
  status: string;
  requestedById: string;
  friend: FriendshipUser;
  direction: "outgoing" | "incoming" | null;
};

export function serializeFriendship(
  f: {
    id: string;
    status: string;
    requestedById: string;
    user1: FriendshipUser;
    user2: FriendshipUser;
  },
  viewerId: string,
): SerializedFriendship {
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
