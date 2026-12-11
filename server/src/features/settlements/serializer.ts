export type SettlementUser = { id: string; email: string; name: string };

export type SettlementRecord = {
  id: string;
  friendshipId: string;
  fromUserId: string;
  toUserId: string;
  amountPaise: number;
  addedById: string;
  createdAt: Date;
  fromUser: SettlementUser;
  toUser: SettlementUser;
  addedBy: SettlementUser;
};

export type SerializedSettlement = {
  id: string;
  friendshipId: string;
  fromUser: SettlementUser;
  toUser: SettlementUser;
  amountPaise: number;
  addedBy: SettlementUser;
  createdAt: string;
};

export function serializeSettlement(s: SettlementRecord): SerializedSettlement {
  return {
    id: s.id,
    friendshipId: s.friendshipId,
    fromUser: s.fromUser,
    toUser: s.toUser,
    amountPaise: s.amountPaise,
    addedBy: s.addedBy,
    createdAt: s.createdAt.toISOString(),
  };
}
